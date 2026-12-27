import SwiftUI
import WebKit
import Photos
import CoreMotion

/// The whole game is one page inside the app (Web/Shimmer.html). This file shows it and gives it what a page
/// can't have on an iPhone: vibration, files, Photos, tilt and a sound that goes on after the screen locks.
struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Bridge { Bridge() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        config.preferences.isTextInteractionEnabled = false
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "shimmer")
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        web.navigationDelegate = context.coordinator
        context.coordinator.start(web)
        return web
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}

final class Bridge: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    private weak var web: WKWebView?
    private let haptics = Haptics()
    private let night = SleepSound()
    private let saves = Saves()
    private let motion = CMMotionManager()
    private var crashed = false
    private var painting = false
    private var lastTilt = (0.0, 0.0)

    static var folder: URL { Bundle.main.bundleURL.appendingPathComponent("Web", isDirectory: true) }

    func start(_ view: WKWebView) {
        web = view
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(hidden), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(shown), name: UIApplication.willEnterForegroundNotification, object: nil)
        open()
    }

    private func open() {
        web?.loadFileURL(Self.folder.appendingPathComponent("Shimmer.html"), allowingReadAccessTo: Self.folder)
    }

    // iOS threw the page out of memory: open it again, and the page returns to the same picture
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        crashed = true
        haptics.hum(intensity: 0, sharpness: 0, end: true)
        open()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    @objc private func hidden() {
        haptics.stop()
        tilt(false)
        night.appHidden()
        // the page saves the drawing as it goes away: give that a moment
        var task = UIBackgroundTaskIdentifier.invalid
        let end = {
            guard task != .invalid else { return }
            UIApplication.shared.endBackgroundTask(task)
            task = .invalid
        }
        task = UIApplication.shared.beginBackgroundTask(expirationHandler: end)
        DispatchQueue.main.asyncAfter(deadline: .now() + 4, execute: end)
    }

    @objc private func shown() {
        haptics.start()
        night.appShown()
        tilt(painting)
        wake()
    }

    // the screen stays on over a picture, but when the sleep timer has a sound to go on with, the phone may lock itself
    private func wake() {
        UIApplication.shared.isIdleTimerDisabled = painting && !night.carries
    }

    // MARK: messages from the page (native.js)

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard let m = message.body as? [String: Any], let op = m["op"] as? String else { return reply(nil, "bad message") }
        func number(_ key: String) -> Double { (m[key] as? NSNumber)?.doubleValue ?? 0 }
        switch op {
        case "feel":
            haptics.hum(intensity: Float(number("i")), sharpness: Float(number("s")), end: m["end"] != nil)
        case "tap":
            haptics.tap(intensity: Float(number("i")), sharpness: Float(number("s")))
        case "figure":
            haptics.figure((m["e"] as? [[String: Any]] ?? []).map { e in
                func n(_ key: String) -> Double { (e[key] as? NSNumber)?.doubleValue ?? 0 }
                return Haptics.Beat(time: n("t"), intensity: Float(n("i")), sharpness: Float(n("s")), length: n("d"))
            })
        case "load":
            let was = crashed
            crashed = false
            return saves.all { reply(["saves": $0, "crashed": was] as [String: Any], nil) }
        case "save":
            if let key = m["k"] as? String { saves.write(key, m["v"] as? String) }
        case "sound":
            let url = Self.nature(m["k"] as? String ?? "")
            DispatchQueue.global(qos: .userInitiated).async {
                let text = url.flatMap { try? Data(contentsOf: $0) }?.base64EncodedString()
                DispatchQueue.main.async { reply(text, nil) }
            }
            return
        case "sleep":
            night.set(seconds: number("s"), file: Self.nature(m["k"] as? String ?? ""), length: number("n"), volume: Float(number("v")))
            wake()
        case "awake":
            painting = (m["on"] as? NSNumber)?.boolValue ?? false
            tilt(painting)
            wake()
        case "photo":
            guard let text = m["b64"] as? String, let data = Data(base64Encoded: text) else { return reply(false, nil) }
            return photo(data) { reply($0, nil) }
        case "ready":
            #if targetEnvironment(simulator)
            check()
            #endif
        default:
            return reply(nil, "unknown message")
        }
        reply(true, nil)
    }

    static func nature(_ name: String) -> URL? {
        guard !name.isEmpty, name.allSatisfy({ $0.isASCII && $0.isLetter }) else { return nil }
        let url = folder.appendingPathComponent(name + ".mp3")
        return FileManager.default.fileExists(atPath: url.path) ? url : nil
    }

    private func photo(_ data: Data, done: @escaping (Bool) -> Void) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else { return DispatchQueue.main.async { done(false) } }
            PHPhotoLibrary.shared().performChanges({
                PHAssetCreationRequest.forAsset().addResource(with: .photo, data: data, options: nil)
            }, completionHandler: { ok, _ in DispatchQueue.main.async { done(ok) } })
        }
    }

    // MARK: tilt, in the same degrees as a browser gives them

    private func tilt(_ on: Bool) {
        guard motion.isDeviceMotionAvailable else { return }
        if !on { return motion.stopDeviceMotionUpdates() }
        if motion.isDeviceMotionActive { return }
        motion.deviceMotionUpdateInterval = 1.0 / 24
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let g = data?.gravity else { return }
            let gamma = asin(max(-1, min(1, g.x))) * 180 / .pi, beta = atan2(-g.y, -g.z) * 180 / .pi
            if abs(gamma - self.lastTilt.0) + abs(beta - self.lastTilt.1) < 0.4 { return }
            self.lastTilt = (gamma, beta)
            self.web?.evaluateJavaScript("shimmerTilt(\(gamma),\(beta))", completionHandler: nil)
        }
    }

    #if targetEnvironment(simulator)
    // build check: runs the script from SHIMMER_CHECK in the page and leaves the answer in a file
    private func check() {
        guard let js = ProcessInfo.processInfo.environment["SHIMMER_CHECK"] else { return }
        web?.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { result in
            let text: String
            switch result {
            case .success(let value): text = "\(value)"
            case .failure(let error): text = "FAILED \(error)"
            }
            try? text.write(to: FileManager.default.temporaryDirectory.appendingPathComponent("check.txt"), atomically: true, encoding: .utf8)
        }
    }
    #endif
}

/// Drawings and settings: one small file per key in Application Support, included in the phone's backup
final class Saves {
    private let queue = DispatchQueue(label: "shimmer.saves", qos: .userInitiated)
    private let folder: URL

    init() {
        folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Saves", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }

    private func file(_ key: String) -> URL? {
        guard !key.isEmpty, key.count < 80, key.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }) else { return nil }
        return folder.appendingPathComponent(key + ".txt")
    }

    func write(_ key: String, _ value: String?) {
        guard let url = file(key) else { return }
        queue.async {
            do {
                if let value { try Data(value.utf8).write(to: url, options: .atomic) } else if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
            } catch { print("[Saves] \(key): \(error)") }
        }
    }

    func all(_ done: @escaping ([String: String]) -> Void) {
        queue.async { [folder] in
            var out: [String: String] = [:]
            for url in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where url.pathExtension == "txt" {
                out[url.deletingPathExtension().lastPathComponent] = try? String(contentsOf: url, encoding: .utf8)
            }
            DispatchQueue.main.async { done(out) }
        }
    }
}
