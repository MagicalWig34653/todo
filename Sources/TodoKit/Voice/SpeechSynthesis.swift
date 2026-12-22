import AsyncHTTPClient
import Fluent
import Foundation
import NIOCore
import NIOHTTP1
import NIOPosix
import Vapor

// Server side OpenAI speech output (card E0D21E27, ADR 0030 Nachtrag T1-5). Lino 04.12.2026 (question 7C8589C6): the server
// calls OpenAI itself with its one key, the Mac counts nothing. Rules:
//   - only the server's own answer is spoken (stored at `/transcript`), never text sent by a client;
//   - a local-only answer (`VoicePrivacy`) never leaves the server;
//   - cost is counted per person and calendar month (Europe/Berlin) against a limit (S1 of card 3906D275: 5 EUR), booked
//     before the call and given back when no audio came;
//   - the key comes from the environment only and appears in no answer and no log.

struct SpeechConfig: Sendable, Equatable {
    var apiKey: String?
    /// Per person and month.
    var monthlyLimitCents = 500
    /// Price estimate used for counting (OpenAI bills in dollars; the limit is in euros, fixed rate: assumption A12).
    var usdPerMillionCharacters = 15.0
    var eurPerUSD = 0.92
    var model = "gpt-4o-mini-tts"
    var voice = "alloy"
    var baseURL = "https://api.openai.com"

    struct Invalid: Error, CustomStringConvertible {
        let name: String
        var description: String { "invalid value of \(name)" }
    }

    static func fromEnvironment(get: (String) -> String?) throws -> SpeechConfig {
        var c = SpeechConfig()
        func value(_ name: String) -> String? {
            let v = get(name)?.trimmingCharacters(in: .whitespacesAndNewlines)
            return v?.isEmpty == false ? v : nil
        }
        c.apiKey = try RuntimeEnvironment.value("OPENAI_API_KEY", get: get)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.flatMap { $0.isEmpty ? nil : $0 }
        if let raw = value("TODO_TTS_MONTHLY_LIMIT_CENTS") {
            guard let n = Int(raw), (0...1_000_000).contains(n) else { throw Invalid(name: "TODO_TTS_MONTHLY_LIMIT_CENTS") }
            c.monthlyLimitCents = n
        }
        func positive(_ name: String, _ fallback: Double) throws -> Double {
            guard let raw = value(name) else { return fallback }
            guard let n = Double(raw), n > 0, n <= 10_000 else { throw Invalid(name: name) }
            return n
        }
        c.usdPerMillionCharacters = try positive("TODO_TTS_USD_PER_MILLION_CHARS", c.usdPerMillionCharacters)
        c.eurPerUSD = try positive("TODO_TTS_EUR_PER_USD", c.eurPerUSD)
        c.model = value("TODO_TTS_MODEL") ?? c.model
        c.voice = value("TODO_TTS_VOICE") ?? c.voice
        if var base = value("TODO_OPENAI_BASE_URL") {
            while base.hasSuffix("/") { base.removeLast() }
            // The key travels with every request: HTTPS, or plain HTTP to this host only (tests).
            let url = URLComponents(string: base)
            let loopback = ["127.0.0.1", "localhost", "::1", "[::1]"].contains(url?.host?.lowercased() ?? "")
            guard url?.host?.isEmpty == false, url?.scheme == "https" || (url?.scheme == "http" && loopback) else {
                throw Invalid(name: "TODO_OPENAI_BASE_URL")
            }
            c.baseURL = base
        }
        return c
    }

    /// Micro euro of `characters` (USD per million characters is micro USD per character), rounded up.
    func costMicroEUR(_ characters: Int) -> Int { Int((Double(characters) * usdPerMillionCharacters * eurPerUSD).rounded(.up)) }
    var limitMicroEUR: Int { monthlyLimitCents * 10_000 }
}

protocol SpeechTransport: Sendable {
    func post(url: String, apiKey: String, body: Data) async throws -> (status: Int, body: Data)
}

/// AsyncHTTPClient: no redirects (the key must not travel), bounded time and answer size.
struct HTTPSpeechTransport: SpeechTransport {
    /// 24 kHz 16-bit mono for a little over 120 s, the longest reply audio the server accepts.
    static let maxAnswer = 6 * 1024 * 1024

    func post(url: String, apiKey: String, body: Data) async throws -> (status: Int, body: Data) {
        var configuration = HTTPClient.Configuration()
        configuration.redirectConfiguration = .disallow
        configuration.timeout = .init(connect: .seconds(5), read: .seconds(30))
        let client = HTTPClient(eventLoopGroupProvider: .shared(MultiThreadedEventLoopGroup.singleton), configuration: configuration)
        do {
            var request = HTTPClientRequest(url: url)
            request.method = .POST
            request.headers.add(name: "Authorization", value: "Bearer \(apiKey)")
            request.headers.add(name: "Content-Type", value: "application/json")
            request.body = .bytes(ByteBuffer(bytes: body))
            let response = try await client.execute(request, timeout: .seconds(40))
            let answer = try await response.body.collect(upTo: Self.maxAnswer)
            try await client.shutdown()
            return (Int(response.status.code), Data(answer.readableBytesView))
        } catch {
            try? await client.shutdown()
            throw error
        }
    }
}

extension Application {
    private struct SpeechConfigKey: StorageKey { typealias Value = SpeechConfig }
    private struct SpeechTransportKey: StorageKey { typealias Value = any SpeechTransport }

    /// Set once by `configureVoice` from the environment; values stored in the PWA apply on top and at once (ADR 0025).
    var speechConfig: SpeechConfig {
        get {
            var c = storage[SpeechConfigKey.self] ?? SpeechConfig()
            let stored = settings
            c.monthlyLimitCents = stored.voiceMonthlyLimitCents ?? c.monthlyLimitCents
            c.model = stored.voiceModel ?? c.model
            c.voice = stored.voiceName ?? c.voice
            return c
        }
        set { storage[SpeechConfigKey.self] = newValue }
    }
    var speechTransport: any SpeechTransport {
        get { storage[SpeechTransportKey.self] ?? HTTPSpeechTransport() }
        set { storage[SpeechTransportKey.self] = newValue }
    }
}

/// Cost of the OpenAI voice per person and calendar month.
final class VoiceSpeechUsage: Model, @unchecked Sendable {
    static let schema = "voice_speech_usage"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    /// `yyyy-MM`, Europe/Berlin.
    @Field(key: "month") var month: String
    @Field(key: "characters") var characters: Int
    @Field(key: "cost_micro_eur") var costMicroEUR: Int
    init() {}
}

struct AddVoiceSpeech: AsyncMigration {
    func prepare(on db: any Database) async throws {
        // TEXT: the spoken answer has up to 1200 characters (VARCHAR(255) would cut or refuse it on MariaDB).
        try await db.schema(VoiceJob.schema).field("speech_text", .custom("TEXT")).update()
        try await db.schema(VoiceSpeechUsage.schema).id()
            .field("owner_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("month", .string, .required)
            .field("characters", .int64, .required)
            .field("cost_micro_eur", .int64, .required)
            .unique(on: "owner_id", "month")
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(VoiceSpeechUsage.schema).delete()
        try await db.schema(VoiceJob.schema).deleteField("speech_text").update()
    }
}

enum SpeechService {
    /// Same length and hint as the runner's local voice (`VoiceWorker.spokenText`): about 90 s, inside the 120 s audio limit.
    static let maxSpokenCharacters = 1200
    static let restInChannelHint = "Den Rest findest du im Kanal."
    static let sampleRate = 24_000

    static func spokenText(_ reply: String) -> String {
        guard reply.count > maxSpokenCharacters else { return reply }
        let room = maxSpokenCharacters - restInChannelHint.count - 1
        let head = String(reply.prefix(room))
        var cut = head
        if let end = head.lastIndex(where: { ".!?…\n".contains($0) }), head.distance(from: head.startIndex, to: end) >= room / 2 {
            cut = String(head[...end])
        } else if let space = head.lastIndex(of: " ") {
            cut = String(head[..<space])
        }
        return cut.trimmingCharacters(in: .whitespacesAndNewlines) + " " + restInChannelHint
    }

    /// What `/transcript` stores on the job: the spoken form, or empty when this answer must stay local.
    static func storedText(_ reply: BrainReply) -> String {
        reply.cloudVoice && !VoicePrivacy.isBlockedName(reply.replyText) ? spokenText(reply.replyText) : ""
    }

    static func month(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Berlin")!
        let parts = calendar.dateComponents([.year, .month], from: date)
        return String(format: "%04d-%02d", parts.year ?? 0, parts.month ?? 0)
    }

    /// WAV audio of the job's stored answer. Errors: 503 `speech_not_configured`, 409 `transcript_required`,
    /// 403 `speech_local_only`, 429 `speech_limit_reached`, 502 `speech_key_invalid` | `speech_unreachable` | `speech_failed`,
    /// and the holder rules of every job call.
    static func speak(device: RunnerDevice, id: UUID, generation: Int, config: SpeechConfig, transport: any SpeechTransport,
                      db: any Database, logger: Logger, now: Date = Date()) async throws -> Data {
        try await VoiceService.expireDue(owner: device.ownerID, db: db)
        let text = try await db.transaction { tx -> String? in
            try await lockRow(table: VoiceJob.schema, id: id, on: tx)
            let job = try await VoiceService.holderJob(id: id, device: device, generation: generation, db: tx)
            guard let user = try await User.find(job.ownerID, on: tx), !user.isLocked else { throw Abort(.unauthorized) }
            return job.speechText
        }
        guard let text else { throw Abort(.conflict, reason: "transcript_required") }
        guard !text.isEmpty else { throw Abort(.forbidden, reason: "speech_local_only") }
        guard let key = config.apiKey else { throw Abort(.serviceUnavailable, reason: "speech_not_configured") }

        let owner = device.ownerID, month = month(now), characters = text.count, cost = config.costMicroEUR(text.count)
        try await book(owner: owner, month: month, characters: characters, cost: cost, limit: config.limitMicroEUR, db: db)
        do {
            return try await synthesize(text, key: key, config: config, transport: transport, logger: logger)
        } catch {
            // No audio, nothing to pay.
            try await book(owner: owner, month: month, characters: -characters, cost: -cost, limit: nil, db: db)
            throw error
        }
    }

    /// Books under the account row lock, so that parallel calls (several replicas) cannot pass the limit together.
    /// Also used by the realtime conversations (T2): one counter and one limit per person for all OpenAI use.
    static func book(owner: UUID, month: String, characters: Int, cost: Int, limit: Int?, db: any Database) async throws {
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: owner, on: tx)
            let row: VoiceSpeechUsage
            if let found = try await VoiceSpeechUsage.query(on: tx).filter(\.$ownerID == owner).filter(\.$month == month).first() {
                row = found
            } else {
                row = VoiceSpeechUsage()
                row.ownerID = owner; row.month = month; row.characters = 0; row.costMicroEUR = 0
            }
            if let limit, row.costMicroEUR + cost > limit { throw Abort(.tooManyRequests, reason: "speech_limit_reached") }
            row.characters = max(0, row.characters + characters)
            row.costMicroEUR = max(0, row.costMicroEUR + cost)
            try await row.save(on: tx)
        }
    }

    private static func synthesize(_ text: String, key: String, config: SpeechConfig, transport: any SpeechTransport,
                                   logger: Logger) async throws -> Data {
        let body = try JSONEncoder().encode(["model": config.model, "voice": config.voice, "input": text, "response_format": "pcm"])
        let answer: (status: Int, body: Data)
        do { answer = try await transport.post(url: config.baseURL + "/v1/audio/speech", apiKey: key, body: body) }
        catch {
            logger.warning("speech: OpenAI not reachable (\(type(of: error)))")
            throw Abort(.badGateway, reason: "speech_unreachable")
        }
        // Status codes only: the provider's error body may quote the request.
        switch answer.status {
        case 200:
            guard answer.body.count >= 2 else { throw Abort(.badGateway, reason: "speech_failed") }
            return wav(pcm: answer.body)
        case 401, 403:
            logger.error("speech: OpenAI rejects the server key (HTTP \(answer.status))")
            throw Abort(.badGateway, reason: "speech_key_invalid")
        case 500...599:
            logger.warning("speech: OpenAI not reachable (HTTP \(answer.status))")
            throw Abort(.badGateway, reason: "speech_unreachable")
        default:
            logger.warning("speech: OpenAI refused the request (HTTP \(answer.status))")
            throw Abort(.badGateway, reason: "speech_failed")
        }
    }

    /// `response_format: pcm` is 24 kHz, 16-bit little-endian, mono; the header makes it a playable WAV.
    static func wav(pcm: Data) -> Data {
        let size = pcm.count - pcm.count % 2
        var out = Data("RIFF".utf8)
        func put32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { out.append(contentsOf: $0) } }
        func put16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { out.append(contentsOf: $0) } }
        put32(36 + size); out.append(Data("WAVEfmt ".utf8))
        put32(16); put16(1); put16(1); put32(sampleRate); put32(sampleRate * 2); put16(2); put16(16)
        out.append(Data("data".utf8)); put32(size); out.append(pcm.prefix(size))
        return out
    }
}
