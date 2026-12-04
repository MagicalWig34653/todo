import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// Stands in for api.openai.com: records every request, answers with `status` and PCM bytes, or throws.
final class FakeOpenAI: SpeechTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var _requests: [(url: String, key: String, body: [String: String])] = []
    var status = 200
    var unreachable = false
    var audio = Data(repeating: 1, count: 48_000)  // 1 s of 24 kHz 16-bit mono
    var requests: [(url: String, key: String, body: [String: String])] { lock.withLock { _requests } }

    func post(url: String, apiKey: String, body: Data) async throws -> (status: Int, body: Data) {
        let json = (try? JSONSerialization.jsonObject(with: body)) as? [String: String] ?? [:]
        lock.withLock { _requests.append((url, apiKey, json)) }
        if unreachable { throw URLError(.cannotConnectToHost) }
        return (status, status == 200 ? audio : Data(#"{"error":{"message":"no"}}"#.utf8))
    }
}

/// `POST /v1/runner/voice/jobs/{id}/speech` (card E0D21E27): the server speaks its own answer through OpenAI with its one key
/// and counts the cost per person and month. Real HTTP like the runner; only api.openai.com is replaced.
final class VoiceSpeechTests: XCTestCase {
    private let audio = AudioFixtures.m4a(duration: 4000)

    private func run(_ configure: (inout SpeechConfig) -> Void = { _ in },
                     _ body: (AgentFixture, FakeOpenAI) async throws -> Void) async throws {
        let f = try await AgentFixture.make()
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        configure(&config)
        let openAI = FakeOpenAI()
        f.app.app.speechConfig = config
        f.app.app.speechTransport = openAI
        do { try await body(f, openAI) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func claimedJob(_ f: AgentFixture) async throws -> String {
        let hb = try await f.app.json(.POST, "/v1/runner/voice/heartbeat", ["capabilities": ["sprache"]], token: f.runner)
        XCTAssertEqual(hb.status, .ok)
        let b = try await f.app.json(.POST, "/v1/attachments/begin", ["filename": "memo.m4a", "role": "voice", "mediaType": "audio/mp4",
            "size": audio.count, "checksum": AttachmentChecksum.sha256(audio)], token: f.human)
        let id = try XCTUnwrap(b.body?["attachmentID"] as? String, "\(b.status)")
        try await f.app.app.test(.PUT, try XCTUnwrap(b.body?["uploadURL"] as? String), beforeRequest: { req in
            req.headers.bearerAuthorization = .init(token: b.body!["token"] as! String)
            req.body = ByteBuffer(data: audio)
        }, afterResponse: { res async in XCTAssertEqual(res.status, .noContent) })
        _ = try await f.app.json(.POST, "/v1/attachments/\(id)/complete", token: f.human)
        let said = try await f.app.json(.POST, "/v1/channels/brain/messages", ["kind": "voice_in", "attachmentID": id,
            "clientUUID": UUID().uuidString], token: f.human)
        XCTAssertEqual(said.status, .created)
        let claimed = try await f.app.json(.POST, "/v1/runner/voice/claim", token: f.runner)
        return try XCTUnwrap(claimed.body?["id"] as? String, "\(claimed.status)")
    }

    @discardableResult
    private func transcript(_ f: AgentFixture, _ job: String, _ text: String) async throws -> String {
        let r = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/transcript", ["generation": 1, "transcript": text], token: f.runner)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["replyText"] as? String)
    }

    private func speech(_ f: AgentFixture, _ job: String, generation: Int = 1, token: String? = nil)
        async throws -> (status: HTTPStatus, reason: String?, type: String?, data: Data) {
        var out: (HTTPStatus, String?, String?, Data) = (.imATeapot, nil, nil, Data())
        try await f.app.app.test(.POST, "/v1/runner/voice/jobs/\(job)/speech", beforeRequest: { req in
            req.headers.bearerAuthorization = .init(token: token ?? f.runner)
            try req.content.encode(["generation": generation])
        }, afterResponse: { res async in
            let data = Data(res.body.readableBytesView)
            let reason = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["reason"] as? String
            out = (res.status, reason, res.headers.first(name: .contentType), data)
        })
        return out
    }

    private func used(_ f: AgentFixture, _ userID: UUID? = nil) async throws -> (characters: Int, cost: Int) {
        let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).filter(\.$ownerID == (userID ?? f.user.requireID())).all()
        return (rows.reduce(0) { $0 + $1.characters }, rows.reduce(0) { $0 + $1.costMicroEUR })
    }

    // MARK: Success

    func testServerSpeaksItsOwnReplyWithItsKeyAndBooksThePerson() async throws {
        try await run { f, openAI in
            let job = try await claimedJob(f)
            let reply = try await transcript(f, job, "Bitte plane morgen den Garten")
            let r = try await speech(f, job)
            XCTAssertEqual(r.status, .ok, r.reason ?? "")
            XCTAssertEqual(r.type, "audio/wav")
            XCTAssertEqual(r.data.count, 44 + openAI.audio.count)
            XCTAssertEqual(r.data.prefix(4), Data("RIFF".utf8))
            XCTAssertEqual(r.data.suffix(openAI.audio.count), openAI.audio)
            XCTAssertEqual(openAI.requests.count, 1)
            XCTAssertEqual(openAI.requests.first?.url, "https://api.openai.com/v1/audio/speech")
            XCTAssertEqual(openAI.requests.first?.key, "sk-server-test")
            XCTAssertEqual(openAI.requests.first?.body, ["model": "gpt-4o-mini-tts", "voice": "alloy", "input": reply, "response_format": "pcm"])
            let u = try await used(f)
            XCTAssertEqual(u.characters, reply.count)
            XCTAssertEqual(u.cost, Int((Double(reply.count) * 15 * 0.92).rounded(.up)))
            // A second answer adds to the same month.
            _ = try await speech(f, job)
            let twice = try await used(f)
            XCTAssertEqual(twice.characters, 2 * reply.count)
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).count()
            XCTAssertEqual(rows, 1)
        }
    }

    func testLongReplyIsShortenedAtASentenceEndWithTheChannelHint() async throws {
        XCTAssertEqual(SpeechService.spokenText("Kurz."), "Kurz.")
        let long = String(repeating: "Das ist ein Satz mit etwas Inhalt. ", count: 80)
        let spoken = SpeechService.spokenText(long)
        XCTAssertLessThanOrEqual(spoken.count, 1200)
        XCTAssertTrue(spoken.hasSuffix(". Den Rest findest du im Kanal."), spoken)
    }

    // MARK: Limit

    func testReachedMonthlyLimitAnswersClearlyAndCallsNothing() async throws {
        try await run({ $0.monthlyLimitCents = 0 }) { f, openAI in
            let job = try await claimedJob(f)
            try await transcript(f, job, "Bitte plane morgen den Garten")
            let r = try await speech(f, job)
            XCTAssertEqual(r.status, .tooManyRequests)
            XCTAssertEqual(r.reason, "speech_limit_reached")
            XCTAssertTrue(openAI.requests.isEmpty)
            let u = try await used(f)
            XCTAssertEqual(u.characters, 0)
        }
    }

    func testLimitCountsPerPersonAndPerMonth() async throws {
        // 1 cent = 10000 micro euro, about 724 characters: the short receipt fits several times, never beyond.
        try await run({ $0.monthlyLimitCents = 1 }) { f, openAI in
            let other = User(displayName: "Other", isAdmin: false)
            try await other.save(on: f.app.app.db)
            let usage = VoiceSpeechUsage()
            usage.ownerID = try other.requireID(); usage.month = SpeechService.month(Date()); usage.characters = 999; usage.costMicroEUR = 10_000
            try await usage.save(on: f.app.app.db)
            let old = VoiceSpeechUsage()
            old.ownerID = try f.user.requireID(); old.month = "2000-01"; old.characters = 999; old.costMicroEUR = 10_000
            try await old.save(on: f.app.app.db)

            let job = try await claimedJob(f)
            try await transcript(f, job, "Bitte plane morgen den Garten")
            let first = try await speech(f, job)
            XCTAssertEqual(first.status, .ok, "another person's full month and an old month do not block: \(first.reason ?? "")")
            var last = first
            for _ in 0..<20 where last.status == .ok { last = try await speech(f, job) }
            XCTAssertEqual(last.reason, "speech_limit_reached")
            let now = try await VoiceSpeechUsage.query(on: f.app.app.db).filter(\.$ownerID == f.user.requireID())
                .filter(\.$month == SpeechService.month(Date())).first()
            XCTAssertLessThanOrEqual(try XCTUnwrap(now).costMicroEUR, 10_000)
            let theirs = try await used(f, other.requireID())
            XCTAssertEqual(theirs.cost, 10_000)
        }
    }

    func testMonthFollowsEuropeBerlin() {
        let f = ISO8601DateFormatter()
        XCTAssertEqual(SpeechService.month(f.date(from: "2026-12-31T23:30:00Z")!), "2027-01")
        XCTAssertEqual(SpeechService.month(f.date(from: "2026-12-31T22:30:00Z")!), "2026-12")
    }

    // MARK: Key and provider

    func testWithoutKeyNothingIsCalledOrBooked() async throws {
        try await run({ $0.apiKey = nil }) { f, openAI in
            let job = try await claimedJob(f)
            try await transcript(f, job, "Bitte plane morgen den Garten")
            let r = try await speech(f, job)
            XCTAssertEqual(r.status, .serviceUnavailable)
            XCTAssertEqual(r.reason, "speech_not_configured")
            XCTAssertTrue(openAI.requests.isEmpty)
        }
    }

    private func failing(_ prepare: (FakeOpenAI) -> Void, reason: String) async throws {
        try await run { f, openAI in
            prepare(openAI)
            let job = try await claimedJob(f)
            try await transcript(f, job, "Bitte plane morgen den Garten")
            let r = try await speech(f, job)
            XCTAssertEqual(r.status, .badGateway)
            XCTAssertEqual(r.reason, reason)
            XCTAssertFalse(String(decoding: r.data, as: UTF8.self).contains("sk-server-test"))
            let u = try await used(f)
            XCTAssertEqual(u.characters, 0, "a call without audio is not counted")
            XCTAssertEqual(u.cost, 0)
        }
    }

    func testRejectedKeyAnswers502AndBooksNothing() async throws {
        try await failing({ $0.status = 401 }, reason: "speech_key_invalid")
        try await failing({ $0.status = 403 }, reason: "speech_key_invalid")
    }

    func testUnreachableOpenAIAnswers502AndBooksNothing() async throws {
        try await failing({ $0.unreachable = true }, reason: "speech_unreachable")
        try await failing({ $0.status = 503 }, reason: "speech_unreachable")
    }

    func testOtherProviderErrorsAndEmptyAudioAnswer502() async throws {
        try await failing({ $0.status = 429 }, reason: "speech_failed")
        try await failing({ $0.audio = Data() }, reason: "speech_failed")
    }

    // MARK: Privacy and holder rules

    func testLocalOnlyReplyNeverReachesOpenAI() async throws {
        try await run { f, openAI in
            let p = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus Website"], token: f.human)
            let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": try XCTUnwrap(p.body?["id"] as? String), "title": "Versand"], token: f.human)
            _ = try await f.app.json(.POST, "/v1/tasks/\(try XCTUnwrap(t.body?["id"] as? String))/review",
                                     ["summary": "Liste für Frau Meier geprüft"], token: f.human)
            let job = try await claimedJob(f)
            let reply = try await transcript(f, job, "Wie steht es?")
            XCTAssertTrue(reply.contains("Frau Meier"), reply)
            let r = try await speech(f, job)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.reason, "speech_local_only")
            XCTAssertTrue(openAI.requests.isEmpty)
        }
    }

    func testNeedsATranscriptTheHolderAndALiveJob() async throws {
        try await run { f, openAI in
            let job = try await claimedJob(f)
            let early = try await speech(f, job)
            XCTAssertEqual(early.status, .conflict)
            XCTAssertEqual(early.reason, "transcript_required")
            try await transcript(f, job, "Bitte plane morgen den Garten")
            let stale = try await speech(f, job, generation: 0)
            XCTAssertEqual(stale.reason, "stale_generation")
            let session = try await speech(f, job, token: f.human)
            XCTAssertEqual(session.status, .unauthorized)
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "x", "replyText": "y"], token: f.runner)
            XCTAssertEqual(done.status, .ok)
            let ended = try await speech(f, job)
            XCTAssertEqual(ended.status, .gone)
            XCTAssertTrue(openAI.requests.isEmpty)
            let stored = try await VoiceJob.find(UUID(uuidString: job), on: f.app.app.db)
            XCTAssertNil(stored?.speechText, "an ended job keeps no copy of the answer")
        }
    }

    func testExportContainsTheOwnSpeechCost() async throws {
        try await run { f, _ in
            let job = try await claimedJob(f)
            let reply = try await transcript(f, job, "Bitte plane morgen den Garten")
            _ = try await speech(f, job)
            let export = try await f.app.json(.GET, "/v1/me/export", token: f.human)
            let rows = try XCTUnwrap(export.body?["speechUsage"] as? [[String: Any]], "\(export.status)")
            XCTAssertEqual(rows.map { $0["characters"] as? Int }, [reply.count])
            XCTAssertEqual(rows.first?["month"] as? String, SpeechService.month(Date()))
        }
    }

    // MARK: Configuration

    func testConfigurationComesFromTheEnvironmentOnly() throws {
        let none = try SpeechConfig.fromEnvironment(get: { _ in nil })
        XCTAssertNil(none.apiKey)
        XCTAssertEqual(none.monthlyLimitCents, 500)
        let env = ["OPENAI_API_KEY": "sk-env", "TODO_TTS_MONTHLY_LIMIT_CENTS": "250", "TODO_TTS_VOICE": "nova",
                   "TODO_OPENAI_BASE_URL": "http://127.0.0.1:9999/"]
        let set = try SpeechConfig.fromEnvironment(get: { env[$0] })
        XCTAssertEqual(set.apiKey, "sk-env")
        XCTAssertEqual(set.monthlyLimitCents, 250)
        XCTAssertEqual(set.voice, "nova")
        XCTAssertEqual(set.baseURL, "http://127.0.0.1:9999")
        // The key never travels unencrypted to another host, and a typo never means "unlimited".
        for bad in [["TODO_OPENAI_BASE_URL": "http://example.org"], ["TODO_TTS_MONTHLY_LIMIT_CENTS": "viel"],
                    ["TODO_TTS_USD_PER_MILLION_CHARS": "0"], ["TODO_TTS_EUR_PER_USD": "-1"]] {
            XCTAssertThrowsError(try SpeechConfig.fromEnvironment(get: { bad[$0] }), "\(bad)")
        }
    }
}
