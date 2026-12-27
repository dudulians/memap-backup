import CoreHaptics

/// Vibration through Core Haptics: a hum that follows the finger, single grains and short figures.
/// Always used from the main thread.
final class Haptics {
    struct Beat { let time: Double; let intensity: Float; let sharpness: Float; let length: Double }

    private var engine: CHHapticEngine?
    private var humming: CHHapticAdvancedPatternPlayer?
    private var running = false

    init() {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        do {
            let e = try CHHapticEngine()
            e.playsHapticsOnly = true // on its own, not tied to the game's sound
            e.isAutoShutdownEnabled = false
            // iOS stops the engine for a call, in the background or when its service restarts
            e.stoppedHandler = { [weak self] _ in DispatchQueue.main.async { self?.running = false; self?.humming = nil } }
            e.resetHandler = { [weak self] in DispatchQueue.main.async { self?.running = false; self?.humming = nil; self?.start() } }
            engine = e
            start()
        } catch { print("[Haptics] \(error)") }
    }

    @discardableResult func start() -> Bool {
        guard let engine else { return false }
        if running { return true }
        do { try engine.start(); running = true } catch { print("[Haptics] start: \(error)") }
        return running
    }

    func stop() {
        try? humming?.stop(atTime: CHHapticTimeImmediate)
        humming = nil
        engine?.stop(completionHandler: nil)
        running = false
    }

    func hum(intensity: Float, sharpness: Float, end: Bool) {
        if end {
            try? humming?.stop(atTime: CHHapticTimeImmediate)
            humming = nil
            return
        }
        guard start(), let engine else { return }
        do {
            if humming == nil {
                let event = CHHapticEvent(eventType: .hapticContinuous, parameters: [
                    CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
                    CHHapticEventParameter(parameterID: .hapticSharpness, value: 0),
                ], relativeTime: 0, duration: 20)
                let player = try engine.makeAdvancedPlayer(with: CHHapticPattern(events: [event], parameters: []))
                player.loopEnabled = true
                player.loopEnd = 20
                try player.sendParameters(level(0, sharpness), atTime: CHHapticTimeImmediate)
                try player.start(atTime: CHHapticTimeImmediate)
                humming = player
            }
            try humming?.sendParameters(level(intensity, sharpness), atTime: CHHapticTimeImmediate)
        } catch {
            print("[Haptics] hum: \(error)")
            humming = nil
            running = false
        }
    }

    private func level(_ intensity: Float, _ sharpness: Float) -> [CHHapticDynamicParameter] {
        [CHHapticDynamicParameter(parameterID: .hapticIntensityControl, value: intensity, relativeTime: 0),
         CHHapticDynamicParameter(parameterID: .hapticSharpnessControl, value: sharpness, relativeTime: 0)]
    }

    func tap(intensity: Float, sharpness: Float) {
        figure([Beat(time: 0, intensity: intensity, sharpness: sharpness, length: 0)])
    }

    func figure(_ beats: [Beat]) {
        guard !beats.isEmpty, start(), let engine else { return }
        let events = beats.prefix(32).map { b -> CHHapticEvent in
            let p = [CHHapticEventParameter(parameterID: .hapticIntensity, value: b.intensity),
                     CHHapticEventParameter(parameterID: .hapticSharpness, value: b.sharpness)]
            return b.length > 0
                ? CHHapticEvent(eventType: .hapticContinuous, parameters: p, relativeTime: b.time, duration: b.length)
                : CHHapticEvent(eventType: .hapticTransient, parameters: p, relativeTime: b.time)
        }
        do {
            try engine.makePlayer(with: CHHapticPattern(events: Array(events), parameters: [])).start(atTime: CHHapticTimeImmediate)
        } catch {
            print("[Haptics] figure: \(error)")
            running = false
        }
    }
}
