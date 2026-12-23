import Foundation

/// Decides from the microphone audio that passes through the proxy whether somebody is really talking (card 484EFAA9, device
/// test of 23.12.): the detection of the provider also reports coughs, key clicks and "mhm". Only sound that lasts stops the
/// running voice before its words are known; shorter words ("Stopp") stop it with their transcript.
struct BargeInGate {
    /// 20 ms of PCM16 24 kHz mono.
    private static let window = 960
    /// RMS of a voiced window, about -30 dBFS (same level as the detector of the app).
    static let level = 983.0
    /// Longer than a cough, a click or "mhm" (200 to 280 ms).
    static let sustainedMs = 320
    /// Pauses between syllables do not end a run.
    private static let gapMs = 200

    private var rest = Data()
    private var voicedMs = 0
    private var quietMs = 0

    var sustained: Bool { voicedMs >= Self.sustainedMs }

    mutating func feed(_ pcm: Data) {
        rest.append(pcm)
        while rest.count >= Self.window {
            var sum = 0.0
            rest.prefix(Self.window).withUnsafeBytes { raw in
                for i in 0..<(Self.window / 2) {
                    let v = Double(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self)))
                    sum += v * v
                }
            }
            rest = Data(rest.dropFirst(Self.window))
            if (sum / Double(Self.window / 2)).squareRoot() >= Self.level {
                voicedMs += 20
                quietMs = 0
            } else {
                quietMs += 20
                if quietMs > Self.gapMs { voicedMs = 0 }
            }
        }
    }
}
