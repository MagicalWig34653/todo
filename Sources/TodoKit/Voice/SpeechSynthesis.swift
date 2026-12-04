import Foundation
import Vapor

// Server side OpenAI speech output (card E0D21E27, Lino 04.12.2026). Placeholder: types only, no behaviour yet.

struct SpeechConfig: Sendable, Equatable {
    var apiKey: String?
    var monthlyLimitCents = 500
    var usdPerMillionCharacters = 15.0
    var eurPerUSD = 0.92
    var model = "gpt-4o-mini-tts"
    var voice = "alloy"
    var baseURL = "https://api.openai.com"

    static func fromEnvironment(get: (String) -> String?) throws -> SpeechConfig { SpeechConfig() }
}

protocol SpeechTransport: Sendable {
    func post(url: String, apiKey: String, body: Data) async throws -> (status: Int, body: Data)
}

extension Application {
    private struct SpeechConfigKey: StorageKey { typealias Value = SpeechConfig }
    private struct SpeechTransportKey: StorageKey { typealias Value = any SpeechTransport }
    var speechConfig: SpeechConfig {
        get { storage[SpeechConfigKey.self] ?? SpeechConfig() }
        set { storage[SpeechConfigKey.self] = newValue }
    }
    var speechTransport: (any SpeechTransport)? {
        get { storage[SpeechTransportKey.self] }
        set { storage[SpeechTransportKey.self] = newValue }
    }
}

import Fluent

final class VoiceSpeechUsage: Model, @unchecked Sendable {
    static let schema = "voice_speech_usage"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "month") var month: String
    @Field(key: "characters") var characters: Int
    @Field(key: "cost_micro_eur") var costMicroEUR: Int
    init() {}
}

enum SpeechService {
    static func spokenText(_ reply: String) -> String { "" }
    static func month(_ date: Date) -> String { "" }
}
