import AVFoundation
import UIKit

/// The sleep timer after the screen locks. iOS silences the page then, so the same nature loop plays here:
/// silently while the page is on screen, aloud when it is not, fading out over the last minute.
final class SleepSound {
    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private var end: Date?
    private var tick: Timer?
    private var level: Float = 0
    private var loud = false
    private var playing: URL?

    /// a loop is ready to take over, so the phone may lock itself
    var carries: Bool { end != nil && playing != nil }

    init() {
        engine.attach(player)
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(interrupted), name: AVAudioSession.interruptionNotification, object: nil)
        center.addObserver(self, selector: #selector(changed), name: .AVAudioEngineConfigurationChange, object: engine)
    }

    func set(seconds: Double, file: URL?, length: Double, volume: Float) {
        guard seconds > 0 else { return stop() }
        end = Date().addingTimeInterval(seconds)
        level = volume
        if tick == nil {
            let t = Timer(timeInterval: 0.5, repeats: true) { [weak self] _ in self?.step() }
            RunLoop.main.add(t, forMode: .common)
            tick = t
        }
        guard let file, length > 0 else { return silence() } // no nature sound is chosen: nothing to go on with
        if playing != file { play(file, length) } else { resume() }
        step()
    }

    func appHidden() { loud = true; resume(); step() }
    func appShown() { loud = false; step() }

    private func play(_ url: URL, _ length: Double) {
        silence()
        do {
            let file = try AVAudioFile(forReading: url), format = file.processingFormat, rate = format.sampleRate
            // the file carries a little more than the loop on either side: the same cut as in sound.js
            let first = AVAudioFramePosition(0.12 * rate), count = min(AVAudioFrameCount(length * rate), AVAudioFrameCount(max(0, file.length - first)))
            guard count > 0, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: count) else { return }
            file.framePosition = first
            try file.read(into: buffer, frameCount: count)
            engine.connect(player, to: engine.mainMixerNode, format: format)
            player.volume = 0
            player.scheduleBuffer(buffer, at: nil, options: .loops)
            playing = url
            resume()
        } catch { print("[SleepSound] \(error)") }
    }

    private func resume() {
        guard playing != nil, end != nil else { return }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: loud ? [] : [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true)
            if !engine.isRunning { try engine.start() }
            player.play()
        } catch { print("[SleepSound] resume: \(error)") }
    }

    private func step() {
        guard let end else { return }
        let left = end.timeIntervalSinceNow
        if left <= 0 { return stop() }
        let want = loud ? level * Float(min(1, left / 60)) : 0
        player.volume += (want - player.volume) * 0.35 // no jumps
    }

    private func silence() {
        player.stop()
        engine.stop()
        playing = nil
    }

    private func stop() {
        end = nil
        tick?.invalidate()
        tick = nil
        silence()
    }

    @objc private func interrupted(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
        DispatchQueue.main.async { self.resume() }
    }

    @objc private func changed() { DispatchQueue.main.async { self.resume() } } // headphones came or went
}
