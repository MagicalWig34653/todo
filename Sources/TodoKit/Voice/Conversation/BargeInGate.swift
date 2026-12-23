import Foundation

/// Decides from the microphone audio that passes through the proxy whether somebody is really talking (card 484EFAA9, device
/// test of 23.12.): the detection of the provider also reports coughs, key clicks, "mhm" and the loudspeaker. Only lasting
/// voiced sound (it has a pitch, unlike a click or a cough) that is not the echo of the running answer stops the voice before
/// its words are known; shorter words ("Stopp") stop it with their transcript.
struct BargeInGate {
    /// 20 ms of PCM16 24 kHz mono.
    private static let window = 960
    /// RMS of a loud window, about -30 dBFS (same level as the detector of the app).
    static let level = 983.0
    /// Voiced sound this long is somebody talking; "mhm" and "hm" are shorter.
    static let sustainedMs = 320
    /// Consonants and the pauses between syllables do not end a run.
    private static let gapMs = 200
    /// Normalized autocorrelation from which a sound has a pitch; noise stays around 0.2.
    private static let pitched = 0.5
    /// Echo: the loudness of the last windows follows the voice that was sent, delayed and quieter.
    private static let echoWindows = 30
    private static let maxEchoDelay = 75
    private static let echoCorrelation = 0.9
    private static let echoGain = 0.7

    private var rest = Data()
    private var previous: [Double] = []
    private var voicedMs = 0
    private var quietMs = 0
    /// Loudness per window of the microphone and of the sent voice, both on the timeline of the microphone.
    private var heard: [Double] = []
    private var sent: [Double] = []
    private var sentRest = Data()

    var sustained: Bool { voicedMs >= Self.sustainedMs }

    /// Voice on its way to the phone's loudspeaker; the phone plays the chunks one after the other.
    mutating func played(_ pcm: Data) {
        if sent.count < heard.count { sent += Array(repeating: 0, count: heard.count - sent.count) }
        sentRest.append(pcm)
        while sentRest.count >= Self.window {
            sent.append(Self.rms(Self.samples(sentRest.prefix(Self.window))))
            sentRest = Data(sentRest.dropFirst(Self.window))
        }
    }

    /// The phone dropped its playback.
    mutating func dropped() {
        if sent.count > heard.count { sent.removeSubrange(heard.count...) }
        sentRest = Data()
    }

    mutating func feed(_ pcm: Data) {
        rest.append(pcm)
        while rest.count >= Self.window {
            let samples = Self.samples(rest.prefix(Self.window))
            rest = Data(rest.dropFirst(Self.window))
            let loudness = Self.rms(samples)
            heard.append(loudness)
            // 8 kHz is enough for a pitch of 60 to 400 Hz.
            var low = [Double]()
            for i in stride(from: 0, to: samples.count, by: 3) {
                let sum: Double = samples[i] + samples[i + 1] + samples[i + 2]
                low.append(sum / 3.0)
            }
            if loudness >= Self.level, Self.hasPitch(previous + low), !isEcho() {
                voicedMs += 20
                quietMs = 0
            } else {
                quietMs += 20
                if quietMs > Self.gapMs { voicedMs = 0 }
            }
            previous = low
        }
    }

    private func isEcho() -> Bool {
        let n = min(Self.echoWindows, heard.count)
        let mic = Array(heard.suffix(n))
        let start = heard.count - n
        let micMean = mic.reduce(0, +) / Double(n)
        for delay in 0...Self.maxEchoDelay {
            let voice = (0..<n).map { i -> Double in
                let at = start + i - delay
                return at >= 0 && at < sent.count ? sent[at] : 0
            }
            let mean = voice.reduce(0, +) / Double(n)
            guard mean > 0, micMean <= Self.echoGain * mean else { continue }
            var both = 0.0, a = 0.0, b = 0.0
            for i in 0..<n {
                let x = mic[i] - micMean, y = voice[i] - mean
                both += x * y; a += x * x; b += y * y
            }
            if a > 0, b > 0, both / (a * b).squareRoot() >= Self.echoCorrelation { return true }
        }
        return false
    }

    private static func hasPitch(_ x: [Double]) -> Bool {
        // Lags of 400 down to 60 Hz at 8 kHz.
        for lag in 20...133 where x.count > lag {
            var both = 0.0, a = 0.0, b = 0.0
            for i in lag..<x.count {
                both += x[i] * x[i - lag]; a += x[i] * x[i]; b += x[i - lag] * x[i - lag]
            }
            if a > 0, b > 0, both / (a * b).squareRoot() >= Self.pitched { return true }
        }
        return false
    }

    private static func rms(_ x: [Double]) -> Double { (x.reduce(0) { $0 + $1 * $1 } / Double(x.count)).squareRoot() }

    private static func samples(_ pcm: Data) -> [Double] {
        pcm.withUnsafeBytes { raw in
            (0..<(raw.count / 2)).map { Double(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: $0 * 2, as: Int16.self))) }
        }
    }
}
