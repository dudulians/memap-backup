import UIKit
import Capacitor
import CoreHaptics
import Speech
import AVFoundation
import CloudKit
import AdServices
import StoreKit
import FacebookCore
import DeclaredAgeRange

// Meta (Facebook / Instagram) ads: the SDK tells Meta only that the app was installed and
// opened, so Meta counts the installs its ads bring and finds people like them. Her
// decision, Dec 9 2026 («я все-таки хочу код для меты»). Kept small on purpose:
// - no advertising id and no "Allow tracking" window (FacebookAdvertiserIDCollectionEnabled
//   false in Info.plist, and again here);
// - no screen titles or screen layouts (FBSDKAutoLogMetaDataEnabled /
//   FBSDKAutoLogProductImprovementEnabled false), no custom events: nothing about anyone's days;
// - no purchases: with automatic logging on, the SDK watches StoreKit and sends every MeMap Plus purchase with its price
//   by itself (it is on for our app on Meta's side too, checked Dec 26 2026). The privacy policy says "installed" and
//   "opened" only, so automatic logging is off, in Info.plist as well, and those two are sent by hand (activateApp);
// - SDK 18.0.3, pinned in codemagic.yaml: 18.1.0-19.0.1 ship an arm64e slice that can stop
//   the app launching on iOS 17/18 after an App Store update (facebook-ios-sdk #3997).
// Starts only when Info.plist holds a real client token, so a build without one sends nothing.
// Starts only when MeMapAge (below) says it may: the SDK does nothing at all before start().
@MainActor
enum MeMapMeta {
    private static var opening: NSObjectProtocol?

    static func start(_ application: UIApplication, _ launchOptions: [UIApplication.LaunchOptionsKey: Any]?) {
        guard opening == nil else { return }
        guard let token = Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") as? String,
              token.count > 8, !token.hasPrefix("FILL") else { return }
        Settings.shared.isAdvertiserIDCollectionEnabled = false
        Settings.shared.isAutoLogAppEventsEnabled = false
        _ = ApplicationDelegate.shared.application(application, didFinishLaunchingWithOptions: launchOptions)
        // the install (once) and each opening
        opening = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            AppEvents.shared.activateApp()
        }
        // on a first start Apple's answer about the age can come when the app is already on the screen: that opening counts too
        if application.applicationState == .active {
            AppEvents.shared.activateApp()
        }
    }

    /// Apple has just said this person is under 18: nothing more goes to Meta, what was waiting to go stays here.
    static func stop() {
        guard let observer = opening else { return }
        NotificationCenter.default.removeObserver(observer)
        opening = nil
        AppEvents.shared.flushBehavior = .explicitOnly
    }
}

// MARK: - Age signal
//
// Some places make every app ask the phone which age group its owner is in: California from Jan 1 2027 (Digital Age
// Assurance Act, Civil Code 1798.500-1798.505, AB 1043 as amended by AB 1856), Texas since June 4 2026 (SB 2420) and
// others Apple adds. Apple knows the age (the Apple Account, confirmed by a parent for a minor) and gives only a group.
//
// WHEN IT ASKS: only where Apple says a law applies to this person (isEligibleForAgeFeatures, or a required
// "declaredAgeRangeRequired"). Everywhere else nothing is asked: California forbids asking where no law requires it
// (1798.501(e)). Once on every cold start, so a birthday or a law that has just begun is noticed. MeMap shows nothing of
// its own and never suggests changing the age. In a few places (Brazil) Apple may show its own question first.
// WHAT IT CHANGES: under 18, or no answer yet where a law applies, nothing is sent to Mixpanel, Sentry or Meta
// (src/lib/ageSignal.ts holds the first two). The app itself is the same for everyone.
// WHAT IS KEPT: one word on this phone, may the app send statistics: "yes" (no such law here), "asked" (there is one, and
// Apple's answer allows it) or "no". The age group is never kept, never handed to JavaScript, never sent anywhere.
// OLDER iPHONES: before iOS 26.2 there is nothing to ask, the answer is "yes" at once and the app starts as it always did.
@MainActor
enum MeMapAge {
    private static let key = "memapMaySend"
    private static var asking: Task<Bool, Never>?

    /// What is known before Apple has answered this time: "yes", "no" or "wait" (never answered yet).
    static var known: String {
        guard #available(iOS 26.2, *) else { return "yes" }
        guard let last = saved else { return "wait" }
        return last == "no" ? "no" : "yes"
    }

    private static var saved: String? { UserDefaults.standard.string(forKey: key) }

    /// May the app send statistics, crash reports and the opening to Meta? Asks Apple once per start, never throws.
    static func maySend() async -> Bool {
        guard #available(iOS 26.2, *) else { return true }
        if let running = asking { return await running.value }
        let task = Task { await ask() }
        asking = task
        return await task.value
    }

    @available(iOS 26.2, *)
    private static func ask() async -> Bool {
        let before = saved
        guard let applies = await lawApplies() else {
            // Apple could not say whether a law applies: as last time, and asked again at the next start
            return before != "no"
        }
        // no law here: as always, except for someone Apple has already called under 18 (that stays known after a move)
        guard applies else {
            if before == "no" { return false }
            UserDefaults.standard.set("yes", forKey: key)
            return true
        }
        guard let adult = await isAdult() else {
            // a law applies and there is no answer: only someone Apple has answered for before goes on as last time.
            // For anyone else nothing is sent, and the next start waits for the answer first.
            if before == "yes" { UserDefaults.standard.removeObject(forKey: key) }
            return before == "asked"
        }
        UserDefaults.standard.set(adult ? "asked" : "no", forKey: key)
        return adult
    }

    @available(iOS 26.2, *)
    private static func lawApplies() async -> Bool? {
        do {
            if try await AgeRangeService.shared.isEligibleForAgeFeatures { return true }
            if #available(iOS 26.4, *) {
                let required = try? await AgeRangeService.shared.requiredRegulatoryFeatures
                return required?.contains(.declaredAgeRangeRequired) ?? false
            }
            return false
        } catch {
            print("[MeMapAge] eligibility failed: \(error)")
            return nil
        }
    }

    /// nil: no answer (declined, no internet, no Apple Account).
    @available(iOS 26.2, *)
    private static func isAdult() async -> Bool? {
        guard let screen = await visibleScreen() else { return nil }
        do {
            // the four groups of the Californian law: under 13, 13-15, 16-17, 18 and over
            let response = try await AgeRangeService.shared.requestAgeRange(ageGates: 13, 16, 18, in: screen)
            switch response {
            case .sharing(let range):
                if range.lowerBound == nil && range.upperBound == nil { return nil }
                return (range.lowerBound ?? 0) >= 18
            case .declinedSharing:
                return nil
            @unknown default:
                return nil
            }
        } catch {
            print("[MeMapAge] age range failed: \(error)")
            return nil
        }
    }

    /// Apple's own window, where it shows one, needs a screen to stand on: up to ten seconds for the app to be in front.
    private static func visibleScreen() async -> UIViewController? {
        for _ in 0..<50 {
            for scene in UIApplication.shared.connectedScenes where scene.activationState == .foregroundActive {
                if let window = (scene as? UIWindowScene)?.windows.first(where: { $0.isKeyWindow }),
                   let root = window.rootViewController {
                    return root.presentedViewController ?? root
                }
            }
            try? await Task.sleep(nanoseconds: 200_000_000)
        }
        return nil
    }
}

// UIScene start (Dec 9 2026). Apps built with the iOS 27 SDK (Xcode 27) must use scenes or
// iOS won't launch them (Apple TN3187; build #74 on Xcode 27.2 died at launch on every phone),
// and from April 2027 uploads need that SDK (ITMS-90725 on every upload since 2.0.2).
// This is Capacitor 8.5's own template SceneDelegate, kept in this file so the Xcode project
// needs no new file entry. The window and the bridge are made here, so Info.plist has no
// UISceneStoryboardFile (with it iOS would build a second, unused bridge from Main.storyboard,
// as Capacitor's 8.5 update guide warns).
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)

        // may Meta be told about this opening? (MeMapAge: at once on older iPhones, after Apple's answer on new ones)
        Task { @MainActor in
            if await MeMapAge.maySend() {
                MeMapMeta.start(UIApplication.shared, nil)
            } else {
                MeMapMeta.stop()
            }
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // the first start on a new iPhone waits for Apple's answer about the age (SceneDelegate above)
        if MeMapAge.known == "yes" {
            MeMapMeta.start(application, launchOptions)
        }
        return true
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

// MARK: - CoreHaptics plugin
//
// Custom Capacitor plugin that drives iOS Core Haptics directly. We
// reach for this instead of @capacitor/haptics' UIImpactFeedbackGenerator
// path because, on the user's device, that path silently fell back to
// the legacy AudioServicesPlaySystemSound buzzer (the "vibrate" call
// in our test) instead of triggering Taptic Engine. Games like
// Fishdom feel premium because they use Core Haptics; this plugin
// gives us the same access.
//
// Lives in AppDelegate.swift (rather than a separate file) so we don't
// have to register a new Swift source in App.xcodeproj/project.pbxproj
// — that's a brittle manual edit when there's no Mac to drive Xcode.
// AppDelegate.swift is already in the build sources phase, so Swift
// classes appended to its file are picked up automatically.
//
// The class conforms to CAPBridgedPlugin (Capacitor 7+ pattern) which
// declares its JS-visible methods inline; no Objective-C bridge file
// needed.

@objc(CoreHapticsPlugin)
public class CoreHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CoreHapticsPlugin"
    public let jsName = "CoreHaptics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "swipe", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "medium", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "success", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "warning", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "error", returnType: CAPPluginReturnNone),
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnNone),
    ]

    private var engine: CHHapticEngine?

    private var supports: Bool {
        return CHHapticEngine.capabilitiesForHardware().supportsHaptics
    }

    public override func load() {
        guard supports else { return }
        do {
            engine = try CHHapticEngine()
            // vibration on its own, not tied to the app's sound: it went quiet everywhere while the
            // microphone (dictation) held the sound, and came back later (her note, Nov 12 2026)
            engine?.playsHapticsOnly = true
            // Restart automatically if iOS stops the engine for us
            // (audio session changes, app going to background, etc.).
            engine?.stoppedHandler = { [weak self] _ in
                self?.startEngine()
            }
            engine?.resetHandler = { [weak self] in
                self?.startEngine()
            }
            try engine?.start()
        } catch {
            print("[CoreHaptics] init failed: \(error)")
        }
    }

    private func startEngine() {
        guard let engine = engine else { return }
        do {
            try engine.start()
        } catch {
            print("[CoreHaptics] start failed: \(error)")
        }
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": supports])
    }

    // Any short pattern from JS (Nov 2026: "разные вибрации везде"):
    // events = [{ t: seconds, i: intensity 0..1, s: sharpness 0..1 }],
    // at most 16. JS builds pop / burst / sparkle / drum roll from it.
    @objc func play(_ call: CAPPluginCall) {
        let raw = call.getArray("events", JSObject.self) ?? []
        let events = raw.prefix(16).map { e in
            transientEvent(at: number(e["t"], 0), intensity: Float(number(e["i"], 0.5)), sharpness: Float(number(e["s"], 0.5)))
        }
        if !events.isEmpty { playPattern(Array(events)) }
        call.resolve()
    }

    private func number(_ v: JSValue?, _ fallback: Double) -> Double {
        if let n = v as? NSNumber { return n.doubleValue }
        if let d = v as? Double { return d }
        if let i = v as? Int { return Double(i) }
        return fallback
    }

    // --- Single-pulse shapes -----------------------------------------
    // intensity = how strong (0..1)
    // sharpness = how "crisp" / sudden (0..1) — low feels muted, high feels tap-like

    @objc func swipe(_ call: CAPPluginCall) {
        // Soft, low-sharpness pulse for swipe commit. Feels like a
        // smooth click rather than a jolt.
        playTransient(intensity: 0.45, sharpness: 0.4)
        call.resolve()
    }

    @objc func tap(_ call: CAPPluginCall) {
        // Crisp selection tick — for buttons, toggles, segmented controls.
        playTransient(intensity: 0.35, sharpness: 0.7)
        call.resolve()
    }

    @objc func medium(_ call: CAPPluginCall) {
        // Stronger thump — used as the "this matters" feedback (e.g.
        // committing a yes/no card swipe).
        playTransient(intensity: 0.7, sharpness: 0.55)
        call.resolve()
    }

    // --- Multi-pulse patterns ----------------------------------------

    @objc func success(_ call: CAPPluginCall) {
        let events = [
            transientEvent(at: 0.0, intensity: 0.5, sharpness: 0.55),
            transientEvent(at: 0.10, intensity: 0.8, sharpness: 0.7),
        ]
        playPattern(events)
        call.resolve()
    }

    @objc func warning(_ call: CAPPluginCall) {
        let events = [
            transientEvent(at: 0.0, intensity: 0.6, sharpness: 0.4),
            transientEvent(at: 0.16, intensity: 0.7, sharpness: 0.5),
        ]
        playPattern(events)
        call.resolve()
    }

    @objc func error(_ call: CAPPluginCall) {
        // Three sharp jabs — unmistakably "something went wrong".
        let events = [
            transientEvent(at: 0.0, intensity: 0.7, sharpness: 0.7),
            transientEvent(at: 0.08, intensity: 0.7, sharpness: 0.7),
            transientEvent(at: 0.16, intensity: 0.7, sharpness: 0.7),
        ]
        playPattern(events)
        call.resolve()
    }

    // --- Helpers ------------------------------------------------------

    private func transientEvent(at relativeTime: TimeInterval, intensity: Float, sharpness: Float) -> CHHapticEvent {
        return CHHapticEvent(
            eventType: .hapticTransient,
            parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: intensity),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: sharpness),
            ],
            relativeTime: relativeTime
        )
    }

    private func playTransient(intensity: Float, sharpness: Float) {
        playPattern([transientEvent(at: 0, intensity: intensity, sharpness: sharpness)])
    }

    private func playPattern(_ events: [CHHapticEvent]) {
        guard supports, let engine = engine else { return }
        do {
            // Re-start defensively — if iOS stopped the engine while we
            // weren't looking, makePlayer would throw.
            try engine.start()
            let pattern = try CHHapticPattern(events: events, parameters: [])
            let player = try engine.makePlayer(with: pattern)
            try player.start(atTime: 0)
        } catch {
            print("[CoreHaptics] play failed: \(error)")
        }
    }
}

// MARK: - Speech dictation plugin
//
// Her ask (Nov 2 2026): tap the mic in a note and just speak; no
// "use the keyboard's microphone" hint. Plain speech-to-text with
// SFSpeechRecognizer, on the device whenever the language allows it.
// No AI, nothing stored: the words go straight into the note's text.
// Same pattern as CoreHapticsPlugin above (class in this file, name
// injected into packageClassList by codemagic.yaml after cap sync).
// JS side: src/lib/speech.ts.

@objc(SpeechDictationPlugin)
public class SpeechDictationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SpeechDictationPlugin"
    public let jsName = "SpeechDictation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAccess", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let audioEngine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var tapInstalled = false

    @objc func isAvailable(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "en-US"
        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: lang))
        call.resolve(["available": recognizer?.isAvailable ?? false])
    }

    // Asks for speech recognition, then the microphone (two system prompts
    // the first time; afterwards it just answers).
    @objc func requestAccess(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else {
                DispatchQueue.main.async { call.resolve(["granted": false]) }
                return
            }
            AVAudioSession.sharedInstance().requestRecordPermission { ok in
                DispatchQueue.main.async { call.resolve(["granted": ok]) }
            }
        }
    }

    // Listens until stop(); sends the words so far as "partial" events
    // ({ text }) and "end" when it stops by itself.
    @objc func start(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "en-US"
        DispatchQueue.main.async {
            self.finish()
            guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: lang)), recognizer.isAvailable else {
                call.reject("unavailable")
                return
            }
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.record, mode: .measurement, options: .duckOthers)
                try session.setActive(true, options: .notifyOthersOnDeactivation)

                let req = SFSpeechAudioBufferRecognitionRequest()
                req.shouldReportPartialResults = true
                if recognizer.supportsOnDeviceRecognition {
                    req.requiresOnDeviceRecognition = true
                }
                let input = self.audioEngine.inputNode
                let format = input.outputFormat(forBus: 0)
                guard format.sampleRate > 0 else {
                    self.finish()
                    call.reject("no microphone")
                    return
                }
                input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                    req.append(buffer)
                }
                self.tapInstalled = true
                self.request = req
                self.audioEngine.prepare()
                try self.audioEngine.start()

                self.task = recognizer.recognitionTask(with: req) { [weak self] result, error in
                    if let result = result {
                        self?.notifyListeners("partial", data: ["text": result.bestTranscription.formattedString])
                    }
                    if error != nil || (result?.isFinal ?? false) {
                        DispatchQueue.main.async {
                            self?.finish()
                            self?.notifyListeners("end", data: [:])
                        }
                    }
                }
                call.resolve()
            } catch {
                self.finish()
                call.reject("start failed")
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finish()
            call.resolve()
        }
    }

    private func finish() {
        if audioEngine.isRunning {
            audioEngine.stop()
        }
        if tapInstalled {
            audioEngine.inputNode.removeTap(onBus: 0)
            tapInstalled = false
        }
        request?.endAudio()
        task?.finish()
        request = nil
        task = nil
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        // back to the app's normal sound: left on "record", the bubbles stayed silent after speaking a thought
        try? session.setCategory(.ambient, mode: .default, options: [])
    }
}

// MARK: - Accessibility plugin
//
// Her ask (Nov 15 2026): the colour-blind mode turns on by itself when iOS Settings → Accessibility → Display & Text
// Size → "Differentiate Without Color" is on (the App Store's "Differentiate Without Color Alone" label). Same pattern
// as CoreHapticsPlugin above (class in this file, name injected into packageClassList by codemagic.yaml after cap sync).
// JS side: src/lib/colorBlind.ts.

@objc(A11yPlugin)
public class A11yPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "A11yPlugin"
    public let jsName = "A11y"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "differentiateWithoutColor", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    public override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(settingChanged), name: UIAccessibility.differentiateWithoutColorDidChangeNotification, object: nil)
    }

    @objc func settingChanged() {
        notifyListeners("change", data: ["on": UIAccessibility.shouldDifferentiateWithoutColor])
    }

    @objc func differentiateWithoutColor(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["on": UIAccessibility.shouldDifferentiateWithoutColor])
        }
    }

    // MeMap's own page in iPhone Settings, where Notifications can be switched back on after the phone said no
    // (v202, Dec 13 2026). JS side: openPhoneSettings in src/lib/notifications.ts.
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("no settings url")
                return
            }
            UIApplication.shared.open(url, options: [:]) { opened in
                if opened { call.resolve() } else { call.reject("not opened") }
            }
        }
    }
}

// MARK: - iCloud sync plugin
//
// Her decision (Dec 2 2026): her days live in her own iCloud too, like other iPhone apps: no account, nothing to type.
// A new phone signed into the same Apple ID gets everything back; an iPhone and an iPad stay in step.
//
// CloudKit PRIVATE database of container iCloud.com.uliana.memap: only her Apple ID can read it, we never see it, and it
// works without iCloud Drive switched on. One record ("memap-main", type "MeMapData") holds one JSON document in an
// asset field "data" (assets have no 1 MB limit). All merging happens in JS (src/lib/sync/engine.ts); this side only
// reads and writes that one document:
//   status() → { state: "available" | "noAccount" | "restricted" | "unavailable" | "unknown", account?, error? }
//   load()   → { exists: false } | { exists: true, data } | { exists: true, unreadable: true }
//   save({ data }) → { ok: true } | { ok: false, conflict: true }
// save replaces exactly the copy load returned (its change tag, .ifServerRecordUnchanged): if another device saved in
// between, nothing is written and JS loads, merges and saves again.
// Same pattern as CoreHapticsPlugin above (class in this file, name injected into packageClassList by codemagic.yaml).
// Needs App.entitlements (iCloud: CloudKit + the container); codemagic.yaml stops the build if the signed app lacks it.

@objc(ICloudSyncPlugin)
public class ICloudSyncPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ICloudSyncPlugin"
    public let jsName = "ICloudSync"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
    ]

    private static let containerId = "iCloud.com.uliana.memap"
    private static let recordType = "MeMapData"
    private static let recordName = "memap-main"
    private static let dataField = "data"

    private lazy var container: CKContainer = CKContainer(identifier: ICloudSyncPlugin.containerId)
    private let recordID = CKRecord.ID(recordName: ICloudSyncPlugin.recordName)
    // the record as last loaded or saved: saving it back carries its change tag
    private var known: CKRecord?
    private let lock = NSLock()

    private func setKnown(_ record: CKRecord?) {
        lock.lock()
        known = record
        lock.unlock()
    }

    private func getKnown() -> CKRecord? {
        lock.lock()
        defer { lock.unlock() }
        return known
    }

    private static func code(_ error: Error?) -> String {
        guard let error = error else { return "" }
        if let ck = error as? CKError { return "ck\(ck.code.rawValue)" }
        return "other"
    }

    @objc func status(_ call: CAPPluginCall) {
        container.accountStatus { accountStatus, error in
            var state = "unknown"
            switch accountStatus {
            case .available: state = "available"
            case .noAccount: state = "noAccount"
            case .restricted: state = "restricted"
            case .temporarilyUnavailable: state = "unavailable"
            case .couldNotDetermine: state = "unknown"
            @unknown default: state = "unknown"
            }
            if accountStatus != .available {
                call.resolve(["state": state, "error": ICloudSyncPlugin.code(error)])
                return
            }
            self.container.fetchUserRecordID { userID, userError in
                if let userID = userID {
                    call.resolve(["state": "available", "account": userID.recordName])
                    return
                }
                // iCloud switched off for MeMap in Settings comes back here as "not authenticated" / "permission"
                if let ck = userError as? CKError, ck.code == .notAuthenticated || ck.code == .permissionFailure {
                    call.resolve(["state": "noAccount", "error": ICloudSyncPlugin.code(userError)])
                    return
                }
                call.resolve(["state": "available", "account": "", "error": ICloudSyncPlugin.code(userError)])
            }
        }
    }

    @objc func load(_ call: CAPPluginCall) {
        container.privateCloudDatabase.fetch(withRecordID: recordID) { record, error in
            if let ck = error as? CKError, ck.code == .unknownItem {
                self.setKnown(nil)
                call.resolve(["exists": false])
                return
            }
            if let error = error {
                call.reject("load failed", ICloudSyncPlugin.code(error), error)
                return
            }
            guard let record = record else {
                self.setKnown(nil)
                call.resolve(["exists": false])
                return
            }
            self.setKnown(record)
            guard let asset = record[ICloudSyncPlugin.dataField] as? CKAsset,
                  let url = asset.fileURL,
                  let text = try? String(contentsOf: url, encoding: .utf8) else {
                // there is a copy but it can't be read: JS never overwrites it
                call.resolve(["exists": true, "unreadable": true])
                return
            }
            call.resolve(["exists": true, "data": text])
        }
    }

    @objc func save(_ call: CAPPluginCall) {
        guard let text = call.getString("data") else {
            call.reject("no data")
            return
        }
        let record = getKnown() ?? CKRecord(recordType: ICloudSyncPlugin.recordType, recordID: recordID)
        let fileURL = FileManager.default.temporaryDirectory.appendingPathComponent("memap-sync-\(UUID().uuidString).json")
        do {
            try text.write(to: fileURL, atomically: true, encoding: .utf8)
        } catch {
            call.reject("write failed", "file", error)
            return
        }
        record[ICloudSyncPlugin.dataField] = CKAsset(fileURL: fileURL)

        let operation = CKModifyRecordsOperation(recordsToSave: [record], recordIDsToDelete: nil)
        operation.savePolicy = .ifServerRecordUnchanged
        operation.qualityOfService = .userInitiated
        operation.modifyRecordsCompletionBlock = { saved, _, error in
            try? FileManager.default.removeItem(at: fileURL)
            if let error = error {
                var inner: Error = error
                if let ck = error as? CKError, ck.code == .partialFailure,
                   let one = ck.partialErrorsByItemID?[self.recordID] {
                    inner = one
                }
                if let ck = inner as? CKError, ck.code == .serverRecordChanged {
                    self.setKnown(nil)
                    call.resolve(["ok": false, "conflict": true])
                    return
                }
                call.reject("save failed", ICloudSyncPlugin.code(inner), inner)
                return
            }
            self.setKnown(saved?.first)
            call.resolve(["ok": true])
        }
        container.privateCloudDatabase.add(operation)
    }
}

// MARK: - Apple Ads attribution plugin
//
// Whether an Apple Ads advert led to this install, and if so which campaign, ad group and keyword (Dec 7 2026, the
// same piece as Atlas 1.1.2). AdServices hands the app a token that names nobody; the token is posted to Apple, and
// Apple answers {"attribution": false} or with the ids of the advert that was tapped. Both halves run here rather than
// in the WebView: Apple's endpoint sends no CORS headers, so a fetch from the page would be refused.
// Not the advertising identifier, not App Tracking Transparency (the app never links it and never shows its prompt),
// not an SDK: one call to Apple, made by the app itself.
// Only the HTTP status, the yes/no and the three ids leave this class. Apple's answer also carries the advertiser's org
// id, the ad id, the country and the conversion type; they are dropped here, so nothing downstream can send them on.
// Whether to ask at all, how often, and what to keep: src/lib/attribution.ts.
// Same pattern as CoreHapticsPlugin above (class in this file, name injected into packageClassList by codemagic.yaml).

@objc(MeMapAttributionPlugin)
public class MeMapAttributionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MeMapAttributionPlugin"
    public let jsName = "MeMapAttribution"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "lookup", returnType: CAPPluginReturnPromise)
    ]

    private static let endpoint = URL(string: "https://api-adservices.apple.com/api/v1/")!

    /// One token, one request, one answer. Never rejects: a failure is status 0.
    @objc func lookup(_ call: CAPPluginCall) {
        let token: String
        do {
            // fails on the simulator and when the framework has nothing to say
            token = try AAAttribution.attributionToken()
        } catch {
            call.resolve(["status": 0])
            return
        }

        var request = URLRequest(url: Self.endpoint)
        request.httpMethod = "POST"
        request.setValue("text/plain", forHTTPHeaderField: "Content-Type")
        request.httpBody = token.data(using: .utf8)
        request.timeoutInterval = 15

        URLSession.shared.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            var result: [String: Any] = ["status": status]

            if status == 200,
               let data = data,
               let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                if let attributed = json["attribution"] as? Bool {
                    result["attribution"] = attributed
                }
                for key in ["campaignId", "adGroupId", "keywordId"] {
                    // Int is 64-bit on every device iOS 15 runs on, and Capacitor passes it to JavaScript as a number
                    if let number = json[key] as? NSNumber {
                        result[key] = number.intValue
                    }
                }
            }

            call.resolve(result)
        }.resume()
    }
}

// MARK: - MeMap Plus plugin
//
// The subscription (her decisions, Dec 24-25 2026): one group with a year and a month, a free first month on both, set
// in App Store Connect. StoreKit 2 straight from the system, no other company's code; grown from Fortune Ball's
// one-purchase plugin. Nothing about anyone's days is here: the app only learns whether Plus is on, until when, the App
// Store country (Plus is not sold in the EU) and which build this Apple account downloaded first (whoever had MeMap
// before Plus keeps everything free). What is done with it: src/lib/plus.ts.
// Same pattern as CoreHapticsPlugin above (class in this file, name injected into packageClassList by codemagic.yaml).

@objc(MeMapPlusPlugin)
public class MeMapPlusPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MeMapPlusPlugin"
    public let jsName = "MeMapPlus"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise)
    ]

    /// The product ids created in App Store Connect; the same two in src/lib/plus.ts.
    private static let ids = ["com.uliana.memap.plus.year", "com.uliana.memap.plus.month"]

    private var updates: Task<Void, Never>?

    public override func load() {
        // A renewal, a refund, Ask to Buy: these come while the app is closed or open, not from its own button. Without
        // this listener they are never finished and StoreKit keeps sending them again.
        updates = Task.detached { [weak self] in
            for await update in StoreKit.Transaction.updates {
                if case .verified(let transaction) = update {
                    await transaction.finish()
                }
                self?.notifyListeners("changed", data: [:])
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    private static func isFreeTime(_ transaction: StoreKit.Transaction) -> Bool {
        if #available(iOS 17.2, *) {
            return transaction.offer?.type == .introductory
        }
        return transaction.offerType == .introductory
    }

    private static func name(of unit: StoreKit.Product.SubscriptionPeriod.Unit) -> String {
        switch unit {
        case .day: return "day"
        case .week: return "week"
        case .month: return "month"
        case .year: return "year"
        @unknown default: return ""
        }
    }

    /// Never rejects: with no answer from the App Store it says what the phone itself remembers.
    @objc func status(_ call: CAPPluginCall) {
        Task {
            var result: [String: Any] = ["active": false]

            // a subscription in its grace period is in this list too; an ended or refunded one is not
            for await entitlement in StoreKit.Transaction.currentEntitlements {
                guard case .verified(let transaction) = entitlement,
                      Self.ids.contains(transaction.productID),
                      transaction.revocationDate == nil else { continue }
                result["active"] = true
                result["id"] = transaction.productID
                result["trial"] = Self.isFreeTime(transaction)
                if let until = transaction.expirationDate {
                    result["until"] = until.timeIntervalSince1970 * 1000
                }
                if let product = try? await StoreKit.Product.products(for: [transaction.productID]).first,
                   let statuses = try? await product.subscription?.status {
                    for status in statuses {
                        if case .verified(let info) = status.renewalInfo {
                            result["renews"] = info.willAutoRenew
                            // another plan picked in the app or in Apple's window: it takes over when this time ends
                            if let next = info.autoRenewPreference { result["next"] = next }
                        }
                    }
                }
            }

            if let storefront = await StoreKit.Storefront.current {
                result["country"] = storefront.countryCode
            }

            if #available(iOS 16.0, *) {
                if let shared = try? await StoreKit.AppTransaction.shared, case .verified(let app) = shared {
                    result["sandbox"] = app.environment != .production
                    result["firstBuild"] = app.originalAppVersion
                }
            } else {
                result["sandbox"] = Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
            }

            call.resolve(result)
        }
    }

    /// The prices as the App Store writes them for this person, and the free time they can still have.
    @objc func products(_ call: CAPPluginCall) {
        Task {
            do {
                var out: [[String: Any]] = []
                for product in try await StoreKit.Product.products(for: Self.ids) {
                    var item: [String: Any] = [
                        "id": product.id,
                        "price": product.displayPrice,
                        "value": NSDecimalNumber(decimal: product.price).doubleValue
                    ]
                    if let subscription = product.subscription {
                        if subscription.subscriptionPeriod.unit == .year {
                            let month: Decimal = product.price / 12
                            item["perMonth"] = month.formatted(product.priceFormatStyle)
                        }
                        if let offer = subscription.introductoryOffer, offer.paymentMode == .freeTrial {
                            let canHaveIt = await subscription.isEligibleForIntroOffer
                            if canHaveIt {
                                item["trialUnit"] = Self.name(of: offer.period.unit)
                                item["trialCount"] = offer.period.value
                            }
                        }
                    }
                    out.append(item)
                }
                call.resolve(["products": out])
            } catch {
                print("[MeMapPlus] products failed: \(error)")
                call.reject("The App Store did not answer.")
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), Self.ids.contains(id) else {
            call.reject("Unknown product.")
            return
        }
        Task {
            do {
                guard let product = try await StoreKit.Product.products(for: [id]).first else {
                    call.reject("The product is not available in this store.")
                    return
                }
                switch try await product.purchase() {
                case .success(let verification):
                    if case .verified(let transaction) = verification {
                        await transaction.finish()
                        call.resolve(["done": true])
                    } else {
                        call.reject("The purchase could not be verified.")
                    }
                case .userCancelled:
                    call.resolve(["done": false, "cancelled": true])
                case .pending:
                    // Ask to Buy, or a payment method that needs a step elsewhere
                    call.resolve(["done": false, "pending": true])
                @unknown default:
                    call.resolve(["done": false])
                }
            } catch {
                print("[MeMapPlus] purchase failed: \(error)")
                call.reject("Purchase failed.")
            }
        }
    }

    /// The same Apple account on another phone.
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            try? await StoreKit.AppStore.sync()
            call.resolve()
        }
    }

    /// Apple's own page of this subscription, over the app: change it or cancel.
    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            if let scene = self.bridge?.viewController?.view.window?.windowScene {
                do {
                    try await StoreKit.AppStore.showManageSubscriptions(in: scene)
                    call.resolve()
                    return
                } catch {
                    print("[MeMapPlus] manage failed: \(error)")
                }
            }
            if let url = URL(string: "https://apps.apple.com/account/subscriptions") {
                await UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }
}

// MARK: - Age signal plugin
//
// Tells JavaScript one thing: may it send statistics and crash reports (MeMapAge, at the top of this file). Never the age
// group. Who listens: src/lib/ageSignal.ts.
// Same pattern as CoreHapticsPlugin above (class in this file, name injected into packageClassList by codemagic.yaml).

@objc(MeMapAgePlugin)
public class MeMapAgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MeMapAgePlugin"
    public let jsName = "MeMapAge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "known", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "answer", returnType: CAPPluginReturnPromise)
    ]

    /// At once: "yes", "no" or "wait".
    @objc func known(_ call: CAPPluginCall) {
        Task { @MainActor in
            call.resolve(["send": MeMapAge.known])
        }
    }

    /// Apple's answer for this start. Never rejects.
    @objc func answer(_ call: CAPPluginCall) {
        Task { @MainActor in
            let send = await MeMapAge.maySend()
            call.resolve(["send": send ? "yes" : "no"])
        }
    }
}
