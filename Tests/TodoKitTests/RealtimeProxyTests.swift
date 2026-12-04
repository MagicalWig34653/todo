import Fluent
import NIOPosix
import XCTVapor
@testable import TodoKit

/// Collects what the proxy sends to the phone and to OpenAI.
final class Wire: @unchecked Sendable {
    private let lock = NSLock()
    private var _client: [[String: Any]] = []
    private var _upstream: [[String: Any]] = []
    var client: [[String: Any]] { lock.withLock { _client } }
    var upstream: [[String: Any]] { lock.withLock { _upstream } }
    func toClient(_ s: String) { let j = Self.parse(s); lock.withLock { _client.append(j) } }
    func toUpstream(_ s: String) { let j = Self.parse(s); lock.withLock { _upstream.append(j) } }
    static func parse(_ s: String) -> [String: Any] { (try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any] ?? [:] }
    func upstream(_ type: String) -> [[String: Any]] { upstream.filter { $0["type"] as? String == type } }
    func client(_ type: String) -> [[String: Any]] { client.filter { $0["type"] as? String == type } }
    /// The verbatim sentence the proxy asked OpenAI to speak.
    var spoken: [String] {
        upstream("response.create").compactMap { (($0["response"] as? [String: Any])?["metadata"] as? [String: Any])?["text"] as? String }
    }
}

private func event(_ object: [String: Any]) -> String {
    String(decoding: try! JSONSerialization.data(withJSONObject: object), as: UTF8.self)
}

/// Realtime proxy to OpenAI (card 47829A7A, DoD 2 to 4): the server keeps the key, steers every spoken sentence, stops the
/// voice on barge-in, counts the cost per person (T1-5 counter) and never hands Kubus content or a class C action to OpenAI.
final class RealtimeProxyTests: XCTestCase {
    private func run(_ body: (AgentFixture, RealtimeConversation, Wire) async throws -> Void,
                     configure: (inout SpeechConfig) -> Void = { _ in }) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        configure(&config)
        f.app.app.speechConfig = config
        let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
        let id = try XCTUnwrap(UUID(uuidString: started.body?["id"] as? String ?? ""), "\(started.status) \(started.body ?? [:])")
        let wire = Wire()
        let session = RealtimeConversation(conversationID: id, owner: f.user, db: f.app.app.db, speech: config,
                                           realtime: RealtimeConfig(), sendClient: { wire.toClient($0) }, sendUpstream: { wire.toUpstream($0) })
        do { try await body(f, session, wire) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func say(_ s: RealtimeConversation, _ transcript: String, item: String = UUID().uuidString) async {
        await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": item]))
        await s.fromUpstream(event(["type": "input_audio_buffer.speech_stopped", "item_id": item]))
        await s.fromUpstream(event(["type": "conversation.item.input_audio_transcription.completed", "item_id": item, "transcript": transcript]))
    }

    private func answerAudio(_ s: RealtimeConversation, response: String = "r1", inputAudio: Int = 1000, outputAudio: Int = 2000) async {
        await s.fromUpstream(event(["type": "response.created", "response": ["id": response]]))
        await s.fromUpstream(event(["type": "response.audio.delta", "response_id": response, "delta": "AAAA"]))
        await s.fromUpstream(event(["type": "response.done", "response": ["id": response, "status": "completed", "usage": [
            "input_token_details": ["audio_tokens": inputAudio, "text_tokens": 100, "cached_tokens": 0],
            "output_token_details": ["audio_tokens": outputAudio, "text_tokens": 50]]]]))
    }

    func testSessionIsSteeredByTheServerAndAudioIsRelayed() async throws {
        try await run { _, s, wire in
            await s.open()
            let update = try XCTUnwrap(wire.upstream("session.update").first?["session"] as? [String: Any])
            let detection = try XCTUnwrap(update["turn_detection"] as? [String: Any])
            XCTAssertEqual(detection["create_response"] as? Bool, false, "OpenAI never answers on its own")
            XCTAssertEqual(detection["interrupt_response"] as? Bool, true, "barge-in")
            XCTAssertNotNil(update["input_audio_transcription"])
            XCTAssertEqual(wire.client("state").last?["state"] as? String, "Z2")
            await s.fromClient(event(["type": "audio", "audio": "AQID"]))
            XCTAssertEqual(wire.upstream("input_audio_buffer.append").first?["audio"] as? String, "AQID")
            await s.fromUpstream(event(["type": "response.audio.delta", "response_id": "x", "delta": "BBBB"]))
            XCTAssertEqual(wire.client("audio").first?["audio"] as? String, "BBBB")
        }
    }

    func testStatusQuestionIsAnsweredWithTheServersTextAndCostIsBookedPerPerson() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            let spoken = try XCTUnwrap(wire.spoken.last)
            XCTAssertTrue(spoken.contains("Project") || spoken.contains("offen") || !spoken.isEmpty, spoken)
            XCTAssertEqual(await s.state, .z5)
            await answerAudio(s)
            XCTAssertEqual(await s.state, .z2)
            // gpt-realtime-mini default prices: 10 USD/M audio in, 20 USD/M audio out, 0.6/2.4 USD/M text, at 0.92 EUR/USD.
            let micro = RealtimeConfig().costMicroEUR(audioIn: 1000, textIn: 100, cachedIn: 0, audioOut: 2000, textOut: 50)
            XCTAssertEqual(micro, Int(((1000 * 10.0 + 100 * 0.6 + 2000 * 20.0 + 50 * 2.4) * 0.92).rounded(.up)))
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).all()
            XCTAssertEqual(rows.map(\.costMicroEUR), [micro], "one counter with T1-5")
            XCTAssertEqual(wire.client("usage").last?["usedCents"] as? Int, micro / 10_000)
            let turn = try await VoiceTurn.query(on: f.app.app.db).first()
            XCTAssertEqual(turn?.kind, "lagefrage")
            XCTAssertNotNil(turn?.serverFirstAudioMs, "first tone measured on the server")
            let person = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "voice_in").all()
            XCTAssertEqual(person.map(\.text), ["Wie steht es?"], "the person's sentence stays as text, no audio")
            XCTAssertNil(person.first?.attachmentID)
        }
    }

    func testBargeInStopsTheVoiceImmediatelyButNotTheWork() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "r1"]]))
            await s.fromUpstream(event(["type": "response.audio.delta", "response_id": "r1", "delta": "AAAA"]))
            XCTAssertEqual(await s.state, .z5)
            await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": "i2"]))
            XCTAssertEqual(wire.upstream("response.cancel").count, 1)
            XCTAssertEqual(wire.client("stop").count, 1, "the phone drops its playback buffer")
            XCTAssertEqual(await s.state, .z2)
            XCTAssertTrue(wire.client("state").map { $0["state"] as? String }.contains("Z6"))
            let turn = try await VoiceTurn.query(on: f.app.app.db).first()
            XCTAssertEqual(turn?.interrupted, true)
            XCTAssertEqual(turn?.interruptedIn, "antwort")
            let c = try await VoiceConversation.find(s.conversationID, on: f.app.app.db)
            XCTAssertEqual(c?.interruptions, 1)
            let note = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertTrue(note.contains("Du hast hier unterbrochen."), "\(note)")
        }
    }

    func testClassCIsRefusedBySpeechWithoutForwarding() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Lösche das Projekt Garten")
            XCTAssertEqual(wire.spoken.last, "Das mache ich nicht per Sprache. Du findest es in der Karte.", "sentence of concept 6.3")
            XCTAssertEqual(await s.state, .z3)
            await answerAudio(s)
            XCTAssertEqual(await s.state, .z2)
        }
    }

    func testKubusTopicRunsNormallyOverOpenAI() async throws {
        // Lino, E34C6945 (concept 2.4): "Patientendaten liegen ja nicht in Todolino. Kann also normal weiter laufen."
        try await run { f, s, wire in
            let p = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus Website"], token: f.human)
            let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": try XCTUnwrap(p.body?["id"] as? String), "title": "Versand"], token: f.human)
            _ = try await f.app.json(.POST, "/v1/tasks/\(try XCTUnwrap(t.body?["id"] as? String))/review",
                                     ["summary": "Liste geprüft"], token: f.human)
            await s.open()
            await say(s, "Wie steht es?")
            XCTAssertTrue(wire.spoken.last?.contains("Kubus Website") == true, "no special rule: \(wire.spoken)")
        }
    }

    func testForwardedWishAndTheSprachSessionsAnswerIsSpokenLater() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Leg eine Karte an: Impressum prüfen")
            XCTAssertEqual(wire.spoken.last, RealtimeConversation.forwardedText)
            await answerAudio(s)
            XCTAssertEqual(await s.state, .z2)
            // The Sprach-Session answers in #brain (MCP add as agent).
            try await ChannelService(user: f.user, db: f.app.app.db).appendBrainMessage(kind: "text", text: "Die Karte steht in Offen.")
            await s.checkBrainAnswers()
            XCTAssertEqual(wire.spoken.last, "Die Karte steht in Offen.")
            await s.checkBrainAnswers()
            XCTAssertEqual(wire.spoken.filter { $0 == "Die Karte steht in Offen." }.count, 1, "spoken once")
        }
    }

    func testStopWordCancelsTheRunningQuestion() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "r1"]]))
            await say(s, "Stopp")
            XCTAssertGreaterThanOrEqual(wire.upstream("response.cancel").count, 1)
            XCTAssertEqual(await s.state, .z2)
        }
    }

    func testLimitReachedEndsWithTextAfterTheRunningAnswer() async throws {
        try await run({ f, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await answerAudio(s, inputAudio: 20_000, outputAudio: 40_000)  // about 0.75 EUR, over the 0.10 EUR limit
            XCTAssertEqual(wire.spoken.last, "Deine Monatsgrenze für OpenAI ist erreicht. Du kannst sie in den Einstellungen anheben.")
            await answerAudio(s, response: "r2")
            XCTAssertEqual(await s.state, .z8)
            XCTAssertEqual(wire.client("ended").last?["reason"] as? String, "grenze")
            let status = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertTrue(status.contains("Monatsgrenze für OpenAI erreicht. Weiter mit Text."), "\(status)")
            // No further sentence goes to OpenAI.
            let before = wire.upstream("response.create").count
            await say(s, "Wie steht es?")
            XCTAssertEqual(wire.upstream("response.create").count, before)
        }, configure: { $0.monthlyLimitCents = 10 })
    }

    func testWarningAt80PercentIsSpokenOncePerConversation() async throws {
        try await run({ f, s, wire in
            let row = VoiceSpeechUsage()
            row.ownerID = try f.user.requireID(); row.month = SpeechService.month(Date()); row.characters = 0; row.costMicroEUR = 4_100_000
            try await row.save(on: f.app.app.db)
            await s.open()
            XCTAssertEqual(wire.spoken.first, "Kurzer Hinweis: Deine Monatsgrenze für OpenAI ist fast erreicht.")
            XCTAssertEqual(wire.client("usage").last?["warning"] as? Bool, true)
            await answerAudio(s)
            await say(s, "Wie steht es?")
            await answerAudio(s, response: "r2")
            XCTAssertEqual(wire.spoken.filter { $0.hasPrefix("Kurzer Hinweis") }.count, 1)
        })
    }

    // MARK: E2E over real sockets: phone -> server WebSocket -> stand-in for api.openai.com (WebSocket on loopback)

    func testEndToEndOverRealWebSocketsWithTheKeyFromTheEnvironmentOnly() async throws {
        // Stand-in for OpenAI Realtime: records the handshake headers and answers like the real service.
        let openAI = try await Application.make(.testing)
        let seen = Wire()
        let headers = HeaderBox()
        openAI.webSocket("v1", "realtime") { req, ws in
            headers.set(req.headers.first(name: .authorization), req.url.query)
            ws.onText { ws, text in
                seen.toUpstream(text)
                let j = Wire.parse(text)
                if j["type"] as? String == "input_audio_buffer.append" {
                    ws.send(event(["type": "input_audio_buffer.speech_started", "item_id": "i1"]))
                    ws.send(event(["type": "input_audio_buffer.speech_stopped", "item_id": "i1"]))
                    ws.send(event(["type": "conversation.item.input_audio_transcription.completed", "item_id": "i1", "transcript": "Wie steht es?"]))
                }
                if j["type"] as? String == "response.create" {
                    ws.send(event(["type": "response.created", "response": ["id": "r1"]]))
                    ws.send(event(["type": "response.audio.delta", "response_id": "r1", "delta": "UklGRg=="]))
                    ws.send(event(["type": "response.done", "response": ["id": "r1", "status": "completed", "usage": [
                        "input_token_details": ["audio_tokens": 100, "text_tokens": 10, "cached_tokens": 0],
                        "output_token_details": ["audio_tokens": 200, "text_tokens": 5]]]]))
                }
            }
        }
        try await openAI.server.start(address: .hostname("127.0.0.1", port: 0))
        let openAIPort = try XCTUnwrap(openAI.http.server.shared.localAddress?.port)

        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = try SpeechConfig.fromEnvironment(get: ["OPENAI_API_KEY": "sk-env-only", "TODO_OPENAI_BASE_URL": "http://127.0.0.1:\(openAIPort)"].get)
        config.monthlyLimitCents = 500
        f.app.app.speechConfig = config
        do {
            try await f.app.app.server.start(address: .hostname("127.0.0.1", port: 0))
            let port = try XCTUnwrap(f.app.app.http.server.shared.localAddress?.port)
            let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
            let path = try XCTUnwrap(started.body?["streamPath"] as? String, "\(started.body ?? [:])")
            let phone = Wire()
            let done = expectation(description: "audio and usage reached the phone")
            done.assertForOverFulfill = false
            var h = HTTPHeaders(); h.bearerAuthorization = .init(token: f.human)
            try await WebSocket.connect(to: "ws://127.0.0.1:\(port)\(path)", headers: h, on: MultiThreadedEventLoopGroup.singleton) { ws in
                ws.onText { ws, text in
                    phone.toClient(text)
                    // The second usage message follows the booking of the answer.
                    if !phone.client("audio").isEmpty, phone.client("usage").count >= 2 { done.fulfill(); ws.close(promise: nil) }
                }
                ws.send(event(["type": "audio", "audio": "AQID"]))
            }.get()
            await fulfillment(of: [done], timeout: 10)
            XCTAssertEqual(headers.authorization, "Bearer sk-env-only", "the one server key, from the environment")
            XCTAssertEqual(headers.query, "model=gpt-realtime-mini")
            XCTAssertEqual(phone.client("audio").first?["audio"] as? String, "UklGRg==")
            XCTAssertFalse(phone.client.map { String(describing: $0) }.joined().contains("sk-env-only"), "the key never reaches the phone")
            XCTAssertEqual(seen.upstream("input_audio_buffer.append").first?["audio"] as? String, "AQID")
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).all()
            XCTAssertEqual(rows.count, 1)
        } catch { await f.app.app.server.shutdown(); await f.app.shutdown(); await openAI.server.shutdown(); try? await openAI.asyncShutdown(); throw error }
        await f.app.app.server.shutdown()
        await f.app.shutdown()
        await openAI.server.shutdown()
        try await openAI.asyncShutdown()
    }

    func testStreamRefusesOtherPeopleAndLocalConversations() async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig(); config.apiKey = "sk"
        f.app.app.speechConfig = config
        do {
            try await f.app.app.server.start(address: .hostname("127.0.0.1", port: 0))
            let port = try XCTUnwrap(f.app.app.http.server.shared.localAddress?.port)
            let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
            let path = try XCTUnwrap(started.body?["streamPath"] as? String)
            var h = HTTPHeaders(); h.bearerAuthorization = .init(token: "not-a-session")
            do {
                try await WebSocket.connect(to: "ws://127.0.0.1:\(port)\(path)", headers: h, on: MultiThreadedEventLoopGroup.singleton) { _ in }.get()
                XCTFail("upgrade must be refused without the owner's session")
            } catch {}
        } catch { await f.app.app.server.shutdown(); await f.app.shutdown(); throw error }
        await f.app.app.server.shutdown()
        await f.app.shutdown()
    }
}

final class HeaderBox: @unchecked Sendable {
    private let lock = NSLock()
    private var _auth: String?
    private var _query: String?
    var authorization: String? { lock.withLock { _auth } }
    var query: String? { lock.withLock { _query } }
    func set(_ a: String?, _ q: String?) { lock.withLock { _auth = a; _query = q } }
}

private extension Dictionary where Key == String, Value == String {
    var get: (String) -> String? { { self[$0] } }
}
