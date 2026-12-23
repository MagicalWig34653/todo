import SQLKit
import MySQLNIO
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

/// The time of the proxy in a test: how much of the voice was heard follows from it.
final class TestClock: @unchecked Sendable {
    private let lock = NSLock()
    private var _now = Date()
    var now: Date { lock.withLock { _now } }
    func pass(_ seconds: Double) { lock.withLock { _now += seconds } }
}

/// Realtime proxy to OpenAI, first stage "Fragen klären per Gespräch" (card 47829A7A): the server keeps the key, executes the
/// agenda tools (save only after the confirmation), the buttons "Weiter", "Später", "Erklär genauer", stops the voice on
/// barge-in, counts the cost per person (T1-5 counter), refuses class C and never hands Kubus entries to OpenAI.
final class RealtimeProxyTests: XCTestCase {
    private let clock = TestClock()

    private func run(prepare: (AgentFixture) async throws -> Void = { _ in },
                     _ body: (AgentFixture, RealtimeConversation, Wire) async throws -> Void,
                     configure: (inout SpeechConfig) -> Void = { _ in }) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        configure(&config)
        f.app.app.speechConfig = config
        do { try await prepare(f) } catch { await f.app.shutdown(); throw error }
        let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
        let id = try XCTUnwrap(UUID(uuidString: started.body?["id"] as? String ?? ""), "\(started.status) \(started.body ?? [:])")
        let wire = Wire()
        let session = RealtimeConversation(conversationID: id, owner: f.user, db: f.app.app.db, speech: config,
                                           localOnly: { f.app.app.settings.voiceLocalOnlyProjects }, realtime: RealtimeConfig(), sendClient: { wire.toClient($0) }, sendUpstream: { wire.toUpstream($0) },
                                           now: { [clock] in clock.now })
        do { try await body(f, session, wire) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func say(_ s: RealtimeConversation, _ transcript: String, item: String = UUID().uuidString) async {
        await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": item]))
        await s.fromUpstream(event(["type": "input_audio_buffer.speech_stopped", "item_id": item]))
        await s.fromUpstream(event(["type": "conversation.item.input_audio_transcription.completed", "item_id": item, "transcript": transcript]))
    }

    /// Somebody talks over the voice: the provider reports sound and the phone's audio stays loud for 400 ms.
    private func talkOver(_ s: RealtimeConversation, item: String = UUID().uuidString) async {
        await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": item]))
        for level: Int16 in [8000, 0] {
            var pcm = Data(capacity: 19_200)
            for i in 0..<9600 { withUnsafeBytes(of: (i % 2 == 0 ? level : -level).littleEndian) { pcm.append(contentsOf: $0) } }
            await s.fromClient(event(["type": "audio", "audio": pcm.base64EncodedString()]))
        }
    }

    private func answerAudio(_ s: RealtimeConversation, response: String = "r1", inputAudio: Int = 1000, outputAudio: Int = 2000) async {
        await s.fromUpstream(event(["type": "response.created", "response": ["id": response]]))
        await s.fromUpstream(event(["type": "response.audio.delta", "response_id": response, "delta": "AAAA"]))
        await s.fromUpstream(event(["type": "response.done", "response": ["id": response, "status": "completed", "usage": [
            "input_token_details": ["audio_tokens": inputAudio, "text_tokens": 100, "cached_tokens": 0],
            "output_token_details": ["audio_tokens": outputAudio, "text_tokens": 50]]]]))
    }

    private func call(_ s: RealtimeConversation, _ name: String, _ args: [String: Any] = [:], id: String = UUID().uuidString) async {
        let a = String(decoding: try! JSONSerialization.data(withJSONObject: args), as: UTF8.self)
        await s.fromUpstream(event(["type": "response.function_call_arguments.done", "call_id": id, "name": name, "arguments": a]))
    }

    /// Output the proxy handed back to OpenAI for a tool call.
    private func output(_ wire: Wire, _ id: String) -> [String: Any] {
        let item = wire.upstream("conversation.item.create").compactMap { $0["item"] as? [String: Any] }
            .last { $0["type"] as? String == "function_call_output" && $0["call_id"] as? String == id }
        return Wire.parse(item?["output"] as? String ?? "")
    }

    private func question(_ f: AgentFixture, project: String, prompt: String, options: [String]) async throws -> UUID {
        let p = try await f.app.json(.POST, "/v1/projects", ["name": project], token: f.human)
        let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": try XCTUnwrap(p.body?["id"] as? String), "title": "Karte \(project)"], token: f.human)
        let q = try await f.app.json(.POST, "/v1/tasks/\(try XCTUnwrap(t.body?["id"] as? String))/questions",
                                     ["prompt": prompt, "options": options], token: f.human)
        return try XCTUnwrap(UUID(uuidString: q.body?["id"] as? String ?? ""))
    }

    /// Card 05A931DF: several hits name their project shortened, like every other answer of the lookup.
    func testLookUpMatchesShortenALongProjectName() async throws {
        let long = String(repeating: "Langname ", count: 9) + "Ende"
        try await run(prepare: { f in
            let p = try await f.app.json(.POST, "/v1/projects", ["name": long], token: f.human)
            let projectID = try XCTUnwrap(p.body?["id"] as? String)
            for title in ["Zebra eins", "Zebra zwei"] {
                _ = try await f.app.json(.POST, "/v1/tasks", ["projectID": projectID, "title": title], token: f.human)
            }
        }) { _, s, wire in
            await s.open()
            await say(s, "Was ist mit Zebra?")
            await call(s, "look_up", ["query": "Zebra"], id: "m1")
            let matches = try XCTUnwrap(output(wire, "m1")["matches"] as? [[String: Any]], "\(output(wire, "m1"))")
            XCTAssertEqual(matches.map { $0["projekt"] as? String }, Array(repeating: long.shortened(60), count: 2))
        }
    }

    /// Card 46BB1215: a booking that fails is not swallowed; it is logged with the amount and the answer goes on.
    func testAFailedCostBookingIsLoggedAndTheAnswerGoesOn() async throws {
        let capture = LogCapture()
        try await run(prepare: { f in
            f.app.app.logger = Logger(label: "realtime-booking-test") { _ in CaptureLogHandler(capture: capture) }
            let db = f.app.app.db
            if let mysql = db as? any MySQLDatabase {
                _ = try await mysql.simpleQuery("CREATE TRIGGER broken BEFORE INSERT ON voice_speech_usage FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'broken booking'").get()
            } else {
                let sql = try XCTUnwrap(db as? any SQLDatabase)
                try await sql.raw("CREATE TRIGGER broken BEFORE INSERT ON voice_speech_usage BEGIN SELECT RAISE(ABORT, 'broken booking'); END").run()
            }
        }) { f, s, wire in
            await s.open()
            await answerAudio(s)
            let micro = RealtimeConfig().costMicroEUR(audioIn: 1000, textIn: 100, cachedIn: 0, audioOut: 2000, textOut: 50)
            let booked = try await VoiceSpeechUsage.query(on: f.app.app.db).count()
            XCTAssertEqual(booked, 0, "the booking did fail")
            XCTAssertTrue(capture.lines.contains { $0.hasPrefix("warning ") && $0.contains("cost not booked") && $0.contains("\(micro)") },
                          "\(capture.lines)")
            let conversation = try await VoiceConversation.query(on: f.app.app.db).first()
            XCTAssertEqual(conversation?.costOpenAIMicroEUR, micro, "the answer is still processed")
            XCTAssertNotNil(wire.client("usage").last, "the phone still gets the usage")
        }
    }

    func testSessionUsesTheAgendaToolsAndAudioIsRelayed() async throws {
        try await run { _, s, wire in
            await s.open()
            let update = try XCTUnwrap(wire.upstream("session.update").first?["session"] as? [String: Any])
            // GA interface (the beta shape is switched off at OpenAI).
            XCTAssertEqual(update["type"] as? String, "realtime")
            XCTAssertEqual(update["output_modalities"] as? [String], ["audio"])
            let audio = try XCTUnwrap(update["audio"] as? [String: Any])
            let input = try XCTUnwrap(audio["input"] as? [String: Any])
            let format = try XCTUnwrap(input["format"] as? [String: Any])
            XCTAssertEqual(format["type"] as? String, "audio/pcm")
            XCTAssertEqual(format["rate"] as? Int, 24000)
            XCTAssertEqual((input["transcription"] as? [String: Any])?["language"] as? String, "de")
            let detection = try XCTUnwrap(input["turn_detection"] as? [String: Any])
            XCTAssertEqual(detection["create_response"] as? Bool, false, "the server asks for a reply after understandable words")
            XCTAssertEqual(detection["interrupt_response"] as? Bool, false, "the server decides about barge-in")
            XCTAssertEqual((audio["output"] as? [String: Any])?["voice"] as? String, "marin")
            XCTAssertNil(update["modalities"], "no beta field")
            let tools = (update["tools"] as? [[String: Any]])?.compactMap { $0["name"] as? String }
            XCTAssertEqual(tools, ["next_item", "explain_item", "propose_answer", "confirm_answer", "later_item", "look_up", "hand_to_brain", "confirm_handover", "undo_handover",
                                   "end_conversation"])
            XCTAssertTrue((update["instructions"] as? String)?.contains("Erst nach einem klaren Ja") == true)
            XCTAssertTrue(wire.upstream("response.create").isEmpty, "the person speaks first")
            XCTAssertEqual(wire.client("state").last?["state"] as? String, "Z2")
            await s.fromClient(event(["type": "audio", "audio": "AQID"]))
            XCTAssertEqual(wire.upstream("input_audio_buffer.append").first?["audio"] as? String, "AQID")
            await s.fromUpstream(event(["type": "response.audio.delta", "response_id": "x", "delta": "BBBB"]))
            XCTAssertEqual(wire.client("audio").last?["audio"] as? String, "BBBB")
        }
    }

    func testToolsWalkTheAgendaAndSaveOnlyAfterTheConfirmation() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Wie weiter?", options: ["Entschlacken", "Behalten"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "c1")
            XCTAssertEqual(output(wire, "c1")["text"] as? String, "Wie weiter?")
            XCTAssertEqual(output(wire, "c1")["recommended"] as? String, "A")
            let item = try XCTUnwrap(wire.client("item").last)
            XCTAssertEqual(item["project"] as? String, "Todolino")
            XCTAssertEqual(item["position"] as? Int, 1)
            let qid = try XCTUnwrap(UUID(uuidString: item["id"] as? String ?? ""))

            await call(s, "confirm_answer", id: "c0")
            XCTAssertEqual(output(wire, "c0")["error"] as? String, "no_proposal", "nothing is saved without a proposal")

            await call(s, "propose_answer", ["option": "A"], id: "c2")
            XCTAssertEqual(output(wire, "c2")["confirm"] as? String, "Also A, Entschlacken, richtig?")
            XCTAssertEqual(wire.client("proposed").last?["confirm"] as? String, "Also A, Entschlacken, richtig?")
            do { let v = try await TaskQuestion.find(qid, on: f.app.app.db)?.state; XCTAssertEqual(v, "open") }
            let creates = wire.upstream("response.create").count
            await answerAudio(s)
            XCTAssertEqual(wire.upstream("response.create").count, creates + 1, "the assistant goes on after the tool result")

            // The assistant alone cannot confirm: only a yes of the person after the proposal counts.
            await call(s, "confirm_answer", id: "c2a")
            XCTAssertEqual(output(wire, "c2a")["error"] as? String, "no_consent")
            await say(s, "Nein, warte")
            await call(s, "confirm_answer", id: "c2b")
            XCTAssertEqual(output(wire, "c2b")["error"] as? String, "no_consent")
            do { let v = try await TaskQuestion.find(qid, on: f.app.app.db)?.state; XCTAssertEqual(v, "open") }
            await say(s, "Ja, genau")
            await call(s, "confirm_answer", id: "c3")
            XCTAssertEqual(output(wire, "c3")["saved"] as? Bool, true)
            XCTAssertEqual(wire.client("saved").last?["answer"] as? String, "Entschlacken")
            let q = try await TaskQuestion.find(qid, on: f.app.app.db)
            XCTAssertEqual(q?.state, "answered")
            XCTAssertEqual(q?.answeredVia, "telefon")

            await call(s, "next_item", id: "c4")
            XCTAssertEqual(output(wire, "c4")["done"] as? Bool, true)
            await call(s, "end_conversation", id: "c5")
            await answerAudio(s, response: "r2")
            do { let v = await s.state; XCTAssertEqual(v, .z11) }
            XCTAssertTrue((wire.client("summary").last?["text"] as? String)?.hasPrefix("Fragen per Telefon: 1 beantwortet") == true)
        }
    }

    func testConsentCountsOnlySpeechThatStartsAfterTheRepetition() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Wie weiter?", options: ["Entschlacken", "Behalten"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "n1")
            // The person says "Ja, nimm A" before the repetition; its transcript only arrives after propose_answer.
            await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": "early"]))
            await s.fromUpstream(event(["type": "input_audio_buffer.speech_stopped", "item_id": "early"]))
            await call(s, "propose_answer", ["option": "A"], id: "p1")
            await s.fromUpstream(event(["type": "conversation.item.input_audio_transcription.completed", "item_id": "early", "transcript": "Ja, nimm A"]))
            await call(s, "confirm_answer", id: "x1")
            XCTAssertEqual(output(wire, "x1")["error"] as? String, "no_consent", "a late transcript from before the repetition is no yes")

            // "Okay, erklär genauer" asks for more; it is no yes.
            await say(s, "Okay, erklär genauer")
            await call(s, "confirm_answer", id: "x2")
            XCTAssertEqual(output(wire, "x2")["error"] as? String, "no_consent")

            // A real yes whose transcript arrives just after the tool call still counts ("Ja, warum nicht" is a yes).
            await s.fromUpstream(event(["type": "input_audio_buffer.speech_started", "item_id": "yes"]))
            await s.fromUpstream(event(["type": "input_audio_buffer.speech_stopped", "item_id": "yes"]))
            let confirmEvent = event(["type": "response.function_call_arguments.done", "call_id": "x3", "name": "confirm_answer", "arguments": "{}"])
            let confirm = Task { await s.fromUpstream(confirmEvent) }
            try await Task.sleep(nanoseconds: 200_000_000)
            await s.fromUpstream(event(["type": "conversation.item.input_audio_transcription.completed", "item_id": "yes", "transcript": "Ja, warum nicht"]))
            await confirm.value
            XCTAssertEqual(output(wire, "x3")["saved"] as? Bool, true, "\(output(wire, "x3"))")
            do { let v = try await TaskQuestion.query(on: f.app.app.db).first()?.state; XCTAssertEqual(v, "answered") }
        }
    }

    func testRefusalsThatStartWithAYesWordAreNoConsent() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Wie weiter?", options: ["Entschlacken", "Behalten"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "n1")
            await call(s, "propose_answer", ["option": "A"], id: "p1")
            let refusals = ["Stimmt nicht", "Passt nicht", "Ja, nee", "Okay, nee, B", "Richtig wäre B", "Genau das nicht", "Ja, aber B",
                            "Ja, nein", "Klar nicht",
                            // Round 4: counter-proposals by option name or ordinal, abort sentences, the question back.
                            "Okay, doch Behalten", "Ja, die zweite", "Richtig, die andere", "Okay, vergiss es", "Ok, überspring das",
                            "Genau umgekehrt", "Sicher?"]
            for (i, phrase) in refusals.enumerated() {
                await say(s, phrase)
                await call(s, "confirm_answer", id: "r\(i)")
                let result = output(wire, "r\(i)")["error"] as? String
                print("Ablehnung „\(phrase)“ → \(result ?? "gespeichert")")
                XCTAssertEqual(result, "no_consent", "„\(phrase)“ is no yes")
            }
            do { let v = try await TaskQuestion.query(on: f.app.app.db).first()?.state; XCTAssertEqual(v, "open") }
            await say(s, "Mach das")
            await call(s, "confirm_answer", id: "ok")
            XCTAssertEqual(output(wire, "ok")["saved"] as? Bool, true, "„Mach das“ is a yes")
        }
    }

    func testCounterProposalsAbortsAndQuestionsAreNoYes() {
        let options = ["A": "Entschlacken", "B": "Behalten"]
        func consent(_ text: String) -> Bool? { RealtimeConversation.consent(text: text, proposed: "A", options: options) }
        for phrase in ["Ja", "Ja, die erste", "Ja, Entschlacken", "Warum nicht?", "Genau so", "Mach das"] {
            XCTAssertEqual(consent(phrase), true, phrase)
        }
        for phrase in ["Okay, doch Behalten", "Ja, die zweite", "Richtig, die andere", "Okay, vergiss es", "Ok, überspring das",
                       "Genau umgekehrt", "Sicher?", "Ja?", "Okay, später"] {
            XCTAssertNotEqual(consent(phrase), true, phrase)
        }
    }

    /// Round 5, finding 1: another option called like a yes word („Ja“ in a Ja/Nein question) must not block the yes, and a
    /// refused confirmation tells the assistant which sentence works.
    func testYesConfirmsWhenAnotherOptionIsCalledYes() async throws {
        let options = ["A": "Ja", "B": "Nein"]
        for (proposed, phrase) in [("B", "Ja"), ("B", "Ja genau"), ("B", "Ja, Nein"), ("A", "Ja"), ("A", "Ja, ja")] {
            let r = RealtimeConversation.consent(text: phrase, proposed: proposed, options: options)
            print("Ja/Nein-Frage, Vorschlag \(proposed), „\(phrase)“ → \(r.map(String.init(describing:)) ?? "nil")")
            XCTAssertEqual(r, true, "\(proposed): \(phrase)")
        }
        XCTAssertEqual(RealtimeConversation.consent(text: "Nein", proposed: "B", options: options) == true, false)
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Soll das so bleiben?", options: ["Ja", "Nein"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "n1")
            await call(s, "propose_answer", ["option": "B"], id: "p1")
            await say(s, "Hm")
            await call(s, "confirm_answer", id: "c1")
            XCTAssertEqual(output(wire, "c1")["error"] as? String, "no_consent")
            let hint = output(wire, "c1")["say"] as? String ?? ""
            print("no_consent sagt: \(hint)")
            XCTAssertTrue(hint.contains("„Ja, speichern“"), hint)
            await say(s, "Ja")
            await call(s, "confirm_answer", id: "c2")
            XCTAssertEqual(output(wire, "c2")["saved"] as? Bool, true, "\(output(wire, "c2"))")
            let answer = try await TaskQuestion.query(on: f.app.app.db).first()?.answer
            XCTAssertEqual(answer, "Nein")
        }
    }

    /// Round 7: „die Empfehlung“ means the entry's recommendation field (what the assistant names), also when the option text
    /// says „(empfohlen: …)“ or nothing: after another proposal it is no yes.
    func testReferenceToTheRecommendationUsesTheRecommendationField() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Wie testen?",
                                        options: ["Sprachnachricht (empfohlen: echter Weg)", "Testauftrag gegen live"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "n1")
            XCTAssertEqual(output(wire, "n1")["recommended"] as? String, "A", "\(output(wire, "n1"))")
            await call(s, "propose_answer", ["option": "B"], id: "p1")
            await say(s, "Okay, nimm die Empfehlung")
            await call(s, "confirm_answer", id: "c1")
            let result = output(wire, "c1")["error"] as? String
            print("Vorschlag B, Empfehlung A, „Okay, nimm die Empfehlung“ → \(result ?? "gespeichert")")
            XCTAssertEqual(result, "no_consent")
            let state = try await TaskQuestion.query(on: f.app.app.db).first()?.state
            XCTAssertEqual(state, "open")
        }
    }

    /// Round 7: the recommendation field decides what „die Empfehlung“ means (Brain reviews, „(empfohlen: …)“, unmarked).
    func testReferenceToTheRecommendationFollowsTheField() {
        let probe = ["A": "Lino schickt eine Sprachnachricht am iPhone (empfohlen: echter Weg, kein Eingriff durch Agenten)",
                     "B": "Session legt mit dem lokalen Runner einen Testauftrag gegen live an (kostet OpenAI)",
                     "C": "Smoke zurückstellen, bis #35 live ist"]
        let review = ["A": "Annehmen", "B": "Änderungen anfordern"]
        let plain = ["A": "Freitag", "B": "Montag"]
        let cases: [([String: String], String?, String, String, Bool)] = [
            (probe, "A", "C", "Okay, nimm die Empfehlung", false), (probe, "A", "B", "Ja, dann doch die Empfehlung", false),
            (probe, "A", "A", "Ja, die Empfehlung", true), (probe, "A", "C", "Ja", true),
            (review, "A", "B", "Okay, nimm die Empfehlung", false), (review, "A", "A", "Ja, wie empfohlen", true),
            (plain, "A", "B", "Okay, nimm die Empfehlung", false), (plain, nil, "A", "Okay, nimm die Empfehlung", false),
            (plain, nil, "A", "Ja", true),
        ]
        for (options, recommended, proposed, phrase, yes) in cases {
            let r = RealtimeConversation.consent(text: phrase, proposed: proposed, options: options, recommended: recommended)
            print("Empfehlung \(recommended ?? "keine"), Vorschlag \(proposed) „\(phrase)“ → \(r == true ? "Ja" : "kein Ja")")
            XCTAssertEqual(r == true, yes, "\(recommended ?? "-") \(proposed): \(phrase)")
        }
    }

    /// Round 5, finding 2: counter-proposals by name with realistic option texts (recommended option, several words, bent
    /// forms, review options) and hesitations are no yes; the proposed option's own words still are.
    func testCounterProposalsWithRealisticOptionTexts() {
        let smoke = ["A": "A) Du gibst den Schlüssel einmalig über die Geheimnis-Karte, die Session lässt den Smoke lokal laufen (Empfehlung)",
                     "B": "B) Du lässt ihn selbst laufen: TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests",
                     "C": "C) Smoke erst nach deinem Deploy auf dem Server"]
        let keep = ["A": "Entschlacken", "B": "Behalten (Empfehlung)"]
        let review = ["A": "Annehmen", "B": "Änderungen anfordern"]
        let negated = ["A": "Nicht verschieben", "B": "Verschieben"]
        let cases: [([String: String], String, String, Bool)] = [
            (keep, "A", "Okay, doch Behalten", false), (keep, "A", "Ja, Behalten", false), (keep, "A", "Ja, behalte es", false),
            (keep, "A", "Genau das Gegenteil", false), (keep, "A", "Okay, ich überleg noch", false), (keep, "A", "Ja, vielleicht", false),
            (keep, "A", "Ja", true), (keep, "A", "Ja, Entschlacken", true), (keep, "B", "Ja, behalten", true),
            (keep, "B", "Ja, wie beim ersten Mal", true), (keep, "B", "Ja, die erste", false), (keep, "A", "Ja, die erste", true),
            (smoke, "A", "Ok, erst nach dem Deploy", false), (smoke, "A", "Okay, ich mach das selbst", false),
            (smoke, "A", "Ja, mach das", true), (smoke, "A", "Ja, lokal laufen lassen", true),
            (smoke, "C", "Ja, nach dem Deploy", true), (smoke, "C", "Okay, über die Karte", false),
            (review, "A", "Okay, Änderungen", false), (review, "A", "Ja, annehmen", true),
            (review, "B", "Ja, Änderungen anfordern", true), (review, "B", "Okay, annehmen", false),
            (negated, "A", "Ja, nicht verschieben", true), (negated, "A", "Ja, verschieben", false),
            // Round 6: a reference to the recommendation, option words under five letters, numbers as words.
            (keep, "A", "Okay, nimm die Empfehlung", false), (keep, "A", "Ja, dann doch die Empfehlung", false),
            (keep, "B", "Ja, die Empfehlung", true), (keep, "A", "Ja, speichern", true),
            (["A": "Mit Tests", "B": "Ohne Tests"], "A", "Okay, ohne", false), (["A": "Mit Tests", "B": "Ohne Tests"], "A", "Ja, mit Tests", true),
            (["A": "Version 2", "B": "Version 3"], "A", "Ja, drei", false), (["A": "Version 2", "B": "Version 3"], "A", "Ja, Version 3", false),
            (["A": "Version 2", "B": "Version 3"], "A", "Ja, Version zwei", true), (["A": "Version 2", "B": "Version 3"], "A", "Ja", true),
            (["A": "Schnell und günstig", "B": "Gründlich und teuer"], "A", "Okay, teuer", false),
            (["A": "Freitag", "B": "Montag (Empfehlung)"], "A", "Okay, dann Montag", false),
            (["A": "Server", "B": "Lokal"], "A", "Ja, lokal", false), (["A": "Server", "B": "Lokal"], "A", "Ja, mach das so", true),
            (smoke, "C", "Ja, mach du das", true), (smoke, "A", "Ja, nach Plan", true),
            (["A": "Ja", "B": "Nein"], "B", "Nein, ja", false), (["A": "Ja", "B": "Nein"], "B", "Ja, Nein", true),
        ]
        for (options, proposed, phrase, yes) in cases {
            let r = RealtimeConversation.consent(text: phrase, proposed: proposed, options: options)
            print("Vorschlag \(proposed) (\(options[proposed] ?? "")) „\(phrase)“ → \(r == true ? "Ja" : "kein Ja")")
            XCTAssertEqual(r == true, yes, "\(proposed): \(phrase)")
        }
    }

    func testCommonYesPhrasesAndRefusals() {
        for phrase in ["Ja", "Klar", "Jo", "Gerne", "Gern", "Mach das", "Ja, warum nicht", "Ja genau", "Okay", "Ja, A", "Einverstanden"] {
            XCTAssertEqual(RealtimeConversation.consent(BrainResponder.words(phrase), proposed: "A"), true, phrase)
        }
        for phrase in ["Stimmt nicht", "Ja, nee", "Genau das nicht", "Nein", "Ja, nein"] {
            XCTAssertEqual(RealtimeConversation.consent(BrainResponder.words(phrase), proposed: "A"), false, phrase)
        }
        for phrase in ["Ja, aber B", "Richtig wäre B", "Okay, erklär genauer", "Moment", "Lieber B", "Ja, B"] {
            XCTAssertNotEqual(RealtimeConversation.consent(BrainResponder.words(phrase), proposed: "A"), true, phrase)
        }
    }

    func testButtonsNextLaterAndExplain() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "A-Projekt", prompt: "Frage eins", options: [])
            _ = try await self.question(f, project: "B-Projekt", prompt: "Frage zwei", options: [])
        }) { f, s, wire in
            await s.open()
            await s.fromClient(event(["type": "control", "action": "next"]))
            XCTAssertEqual(wire.client("item").last?["text"] as? String, "Frage eins")
            await s.fromClient(event(["type": "control", "action": "later"]))
            XCTAssertEqual(wire.client("later").count, 1)
            XCTAssertEqual(wire.client("item").last?["text"] as? String, "Frage zwei")
            await s.fromClient(event(["type": "control", "action": "explain"]))
            let told = wire.upstream("conversation.item.create").compactMap { (($0["item"] as? [String: Any])?["content"] as? [[String: Any]])?.first?["text"] as? String }
            XCTAssertTrue(told.last?.contains("„Erklär genauer“") == true, "\(told)")
            XCTAssertTrue(told.last?.contains("Karte B-Projekt") == true, "\(told)")
            let steps = try await VoiceAgendaStep.query(on: f.app.app.db).sort(\.$position).all().map(\.status)
            XCTAssertEqual(steps, ["later", "open"])
        }
    }

    func testCostIsBookedPerPersonAndTheFirstToneIsMeasured() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Nimm A")
            do { let v = await s.state; XCTAssertEqual(v, .z3) }
            await answerAudio(s)
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
            // gpt-realtime-mini default prices: 10 USD/M audio in, 20 USD/M audio out, 0.6/2.4 USD/M text, at 0.92 EUR/USD.
            let micro = RealtimeConfig().costMicroEUR(audioIn: 1000, textIn: 100, cachedIn: 0, audioOut: 2000, textOut: 50)
            let audioUSD: Double = 1000 * 10.0 + 2000 * 20.0
            let textUSD: Double = 100 * 0.6 + 50 * 2.4
            let expected = ((audioUSD + textUSD) * 0.92).rounded(.up)
            XCTAssertEqual(micro, Int(expected))
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).all()
            XCTAssertEqual(rows.map(\.costMicroEUR), [micro], "one counter with T1-5")
            XCTAssertEqual(wire.client("usage").last?["usedCents"] as? Int, micro / 10_000)
            let turn = try await VoiceTurn.query(on: f.app.app.db).first()
            XCTAssertEqual(turn?.kind, "antwort")
            XCTAssertNotNil(turn?.serverFirstAudioMs, "first tone measured on the server")
            let spoken = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "voice_in").count()
            XCTAssertEqual(spoken, 0, "no audio and no transcript of the person is stored")
        }
    }

    func testBargeInStopsTheVoiceImmediately() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "r1"]]))
            await s.fromUpstream(event(["type": "response.audio.delta", "response_id": "r1", "delta": "AAAA"]))
            do { let v = await s.state; XCTAssertEqual(v, .z5) }
            let stopsBefore = wire.client("stop").count   // speech in Z2 already told the phone to stop (below)
            await talkOver(s, item: "i2")
            XCTAssertEqual(wire.upstream("response.cancel").count, 1)
            XCTAssertEqual(wire.client("stop").count - stopsBefore, 1, "the phone drops its playback buffer")
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
            XCTAssertTrue(wire.client("state").map { $0["state"] as? String }.contains("Z6"))
            let turn = try await VoiceTurn.query(on: f.app.app.db).first()
            XCTAssertEqual(turn?.interrupted, true)
            XCTAssertEqual(turn?.interruptedIn, "antwort")
            let c = try await VoiceConversation.find(s.conversationID, on: f.app.app.db)
            XCTAssertEqual(c?.interruptions, 1)
        }
    }

    /// Abnahme f-d3f79340 B1: Z2 means „generated“, not „heard“. The phone may still hold seconds of voice, so speech in Z2
    /// tells it to drop its playback as well (nothing to cancel upstream, no interruption to count).
    func testSpeakingAfterTheAnswerIsGeneratedStillTellsThePhoneToStop() async throws {
        try await run { f, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await answerAudio(s)
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
            let stopsBefore = wire.client("stop").count   // the first sentence was spoken in Z2 as well
            await talkOver(s, item: "i3")
            XCTAssertEqual(wire.client("stop").count - stopsBefore, 1, "the phone drops what it still plays")
            XCTAssertEqual(wire.upstream("response.cancel").count, 0, "nothing runs upstream")
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
            let c = try await VoiceConversation.find(s.conversationID, on: f.app.app.db)
            XCTAssertEqual(c?.interruptions, 0, "not an interruption of a running answer")
        }
    }

    // MARK: Barge-in: OpenAI keeps only what was heard (card A7BD2F61)

    private func created(_ s: RealtimeConversation) async { await s.fromUpstream(event(["type": "response.created", "response": [String: Any]()])) }
    private func done(_ s: RealtimeConversation) async { await s.fromUpstream(event(["type": "response.done", "response": [String: Any]()])) }
    /// One chunk of the voice, `ms` of silence: PCM16 24 kHz mono = 48 bytes per ms.
    private func voice(_ s: RealtimeConversation, _ item: String, ms: Int) async {
        await s.fromUpstream(event(["type": "response.output_audio.delta", "item_id": item, "content_index": 0,
                                    "delta": Data(count: ms * 48).base64EncodedString()]))
    }
    /// `item_id/content_index/audio_end_ms` of every conversation.item.truncate sent to OpenAI.
    private func cuts(_ wire: Wire) -> [String] {
        wire.upstream("conversation.item.truncate").map {
            "\($0["item_id"] as? String ?? "?")/\($0["content_index"] as? Int ?? -1)/\($0["audio_end_ms"] as? Int ?? -1)"
        }
    }

    func testBargeInTellsOpenAIHowMuchOfTheAnswerWasHeard() async throws {
        try await run { _, s, wire in
            await s.open()
            await talkOver(s)
            XCTAssertEqual(cuts(wire), [], "no answer, nothing to cut")
            await say(s, "Nimm A")
            await created(s)
            await voice(s, "m1", ms: 2000)
            clock.pass(0.5)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/500"])
            let types = wire.upstream.compactMap { $0["type"] as? String }
            XCTAssertLessThan(try XCTUnwrap(types.lastIndex(of: "response.cancel")), try XCTUnwrap(types.lastIndex(of: "conversation.item.truncate")))
            // A chunk that was still on its way neither reaches the phone nor moves the cut.
            let played = wire.client("audio").count
            await voice(s, "m1", ms: 1000)
            XCTAssertEqual(wire.client("audio").count, played, "late chunk of the cut answer")
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/500"], "cut once")
        }
    }

    /// Z2: the answer is generated, the phone still plays it.
    func testBargeInInZ2CutsWhatThePhoneStillHolds() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await created(s)
            await voice(s, "m1", ms: 2000)
            await done(s)
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
            clock.pass(0.8)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/800"])
            await created(s)
            await voice(s, "m2", ms: 1000)
            await done(s)
            clock.pass(5)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/800"], "heard to the end: nothing to cut")
        }
    }

    /// The pause while the phone waits for the next chunk is not heard voice, and the cut is never longer than what was sent.
    func testTheCutNeverExceedsTheVoiceSent() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await created(s)
            await voice(s, "m1", ms: 1000)
            clock.pass(10)
            await voice(s, "m1", ms: 1000)
            clock.pass(0.5)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/1500"])
            await created(s)
            await voice(s, "m2", ms: 1000)
            clock.pass(10)
            await talkOver(s)
            XCTAssertEqual(cuts(wire).last, "m2/0/1000", "still running: all that was sent, not more")
        }
    }

    func testEveryAnswerStillQueuedOnThePhoneIsCut() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await created(s)
            await voice(s, "m1", ms: 2000)
            await done(s)
            await created(s)
            await voice(s, "m2", ms: 1000)
            clock.pass(0.5)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/500", "m2/0/0"])
        }
    }

    func testButtonsCutTheRunningAnswerFixedSentencesAreNeverCut() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await created(s)
            await voice(s, "m1", ms: 2000)
            clock.pass(0.3)
            await s.fromClient(event(["type": "control", "action": "next"]))
            XCTAssertEqual(cuts(wire), ["m1/0/300"])
            await done(s)
            // A sentence of the server is outside the conversation ("conversation": "none"): OpenAI has no item to cut.
            await say(s, "Lösche das Projekt Garten")
            await created(s)
            await voice(s, "fixed", ms: 2000)
            await talkOver(s)
            XCTAssertEqual(cuts(wire), ["m1/0/300"])
        }
    }

    /// The "response.done" of a cancelled answer arrives after the server has asked for its sentence: still no item to cut.
    func testAFixedSentenceAfterACancelledAnswerIsNeverCut() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await created(s)
            await say(s, "Lösche das Projekt Garten")
            await done(s)
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "n1", "metadata": ["text": wire.spoken.last ?? ""]]]))
            await s.fromUpstream(event(["type": "response.output_audio.delta", "response_id": "n1", "item_id": "fixed", "content_index": 0,
                                        "delta": Data(count: 48_000).base64EncodedString()]))
            await talkOver(s)
            XCTAssertEqual(cuts(wire), [])
        }
    }

    func testClassCIsRefusedBySpeech() async throws {
        try await run { f, s, wire in
            await s.open()
            await answerAudio(s, response: "r0")
            await say(s, "Lösche das Projekt Garten")
            XCTAssertEqual(wire.spoken.last, "Das mache ich nicht per Sprache. Du findest es in der Karte.", "sentence of concept 6.3")
            let turn = try await VoiceTurn.query(on: f.app.app.db).first()
            XCTAssertEqual(turn?.kind, "abgelehnt")
            await answerAudio(s)
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
        }
    }

    // MARK: Free conversation (concept 046BF783: Lagefrage and Auftrag ans Brain, not only the agenda)

    func testFreeQuestionsAreAnsweredFromTheBoard() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Todolino", prompt: "Welche Farbe?", options: ["Blau", "Rot"])
            _ = try await self.question(f, project: "Kubus Praxis", prompt: "Termin verschieben?", options: ["Ja", "Nein"])
        }) { f, s, wire in
            await s.open()
            let instructions = (wire.upstream("session.update").first?["session"] as? [String: Any])?["instructions"] as? String ?? ""
            XCTAssertTrue(instructions.contains("look_up"), "the assistant may be asked anything at any time")
            XCTAssertTrue(instructions.contains("hand_to_brain"))
            XCTAssertFalse(instructions.contains("Ist nichts mehr offen oder"), "an empty agenda does not end the call")
            await answerAudio(s)

            // "Welche Karten warten auf mich?"
            await say(s, "Welche Karten warten auf mich?")
            await call(s, "look_up", id: "l1")
            let status = String(describing: try XCTUnwrap(output(wire, "l1")["waiting"], "\(output(wire, "l1"))"))
            XCTAssertTrue(status.contains("Welche Farbe?"), status)
            XCTAssertFalse(status.contains("Termin verschieben"), "Kubus lines never go to OpenAI")
            await answerAudio(s)
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "a"]]))
            await s.fromUpstream(event(["type": "response.output_audio_transcript.done", "transcript": "Auf dich wartet eine Frage zur Farbe."]))
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, "Auf dich wartet eine Frage zur Farbe.", "Z5: the answer is also text")
            await s.fromUpstream(event(["type": "response.done", "response": ["id": "a", "status": "completed"]]))

            // "Wie steht es um die Karte Todolino?"
            await say(s, "Wie steht die Karte in Todolino?")
            await call(s, "look_up", ["query": "Karte Todolino"], id: "l2")
            let card = try XCTUnwrap(output(wire, "l2")["card"] as? [String: Any], "\(output(wire, "l2"))")
            XCTAssertEqual(card["titel"] as? String, "Karte Todolino")
            XCTAssertEqual(card["status"] as? String, "offen")
            XCTAssertEqual(card["offeneFragen"] as? [String], ["Welche Farbe?"])

            await call(s, "look_up", ["query": "Kubus Praxis"], id: "l3")
            XCTAssertEqual(output(wire, "l3")["error"] as? String, "not_found", "local only projects do not exist for OpenAI")
            XCTAssertFalse(wire.upstream.map { String(describing: $0) }.joined().contains("Termin verschieben"))

            let channel = try await ChannelMessage.query(on: f.app.app.db).all().compactMap(\.text)
            XCTAssertTrue(channel.contains { $0.contains("Welche Karten warten auf mich?") && $0.contains("Auf dich wartet eine Frage zur Farbe.") },
                          "the full answer stays as text in #brain: \(channel)")
            let kinds = try await VoiceTurn.query(on: f.app.app.db).all().map(\.kind)
            XCTAssertTrue(kinds.contains("lagefrage"), "\(kinds)")
        }
    }

    /// OpenAI events are handled concurrently: "response.done" can overtake a tool that is still looking something up.
    func testTheAnswerIsRequestedEvenWhenTheResponseEndsBeforeTheTool() async throws {
        try await run { _, s, wire in
            await s.open()
            await answerAudio(s)
            await say(s, "Wie steht es?")
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "t"]]))
            await s.fromUpstream(event(["type": "response.done", "response": ["id": "t", "status": "completed"]]))
            let before = wire.upstream("response.create").count
            await call(s, "look_up", id: "late")
            XCTAssertEqual(wire.upstream("response.create").count, before + 1, "without it the call stays silent")
        }
    }

    /// Concept Z1 → Z2: a short tone, then the person speaks first. No question is read out unasked (abnahme B1).
    func testAfterConnectingTheCallListens() async throws {
        try await run { _, s, wire in
            await s.open()
            XCTAssertTrue(wire.upstream("response.create").isEmpty, "the voice must not start talking")
            XCTAssertEqual(wire.client("audio").count, 1, "short tone")
            XCTAssertEqual(wire.client("state").last?["state"] as? String, "Z2")
            XCTAssertTrue(wire.client("item").isEmpty)
        }
    }

    /// The screen shows what was asked next to the answer, also for the two fixed sentences (concept Z5).
    func testTheScreenShowsTheQuestionWithTheAnswer() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await call(s, "look_up", id: "a1")
            await s.fromUpstream(event(["type": "response.output_audio_transcript.done", "transcript": "Nichts wartet auf dich."]))
            XCTAssertEqual(wire.client("answer").last?["question"] as? String, "Wie steht es?")
            await say(s, "Leg eine Karte an: Impressum prüfen.")
            await call(s, "hand_to_brain", ["text": "Karte anlegen: Impressum prüfen"], id: "a2")
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, "Soll ich dem Brain sagen: „Karte anlegen: Impressum prüfen“?")
            await say(s, "Ja")
            await call(s, "confirm_handover", id: "a2y")
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, RealtimeConversation.forwardedText)
            XCTAssertEqual(wire.client("answer").last?["question"] as? String, "Leg eine Karte an: Impressum prüfen.")
            await say(s, "Deploye den Server.")
            await call(s, "hand_to_brain", ["text": "Server deployen"], id: "a3")
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, RealtimeConversation.refusedText)
        }
    }

    func testOrdersAreHandedToTheBrain() async throws {
        try await run { f, s, wire in
            await s.open()
            await answerAudio(s)
            await call(s, "hand_to_brain", ["text": "Ohne Satz der Person"], id: "o0")
            XCTAssertEqual(output(wire, "o0")["error"] as? String, "nothing_said")
            await say(s, "Leg eine Karte an: Impressum prüfen.")
            await call(s, "hand_to_brain", ["text": "Karte anlegen: Impressum prüfen"], id: "o1")
            XCTAssertEqual(output(wire, "o1")["say"] as? String, "Soll ich dem Brain sagen: „Karte anlegen: Impressum prüfen“?")
            await call(s, "hand_to_brain", ["text": "Karte anlegen: Impressum prüfen"], id: "o2")
            XCTAssertEqual(output(wire, "o2")["error"] as? String, "nothing_said", "one sentence, one order")
            await say(s, "Ja")
            await call(s, "confirm_handover", id: "o1y")
            XCTAssertEqual(output(wire, "o1y")["say"] as? String, "Verstanden, ich gebe das ans Brain.")
            let messages = try await ChannelMessage.query(on: f.app.app.db).filter(\.$author == "person").all()
            XCTAssertEqual(messages.map(\.text), ["Per Telefon: Karte anlegen: Impressum prüfen\n(gesagt: „Leg eine Karte an: Impressum prüfen.“)"])
            await say(s, "Und dann noch das Alte.")
            await call(s, "hand_to_brain", ["text": "Altes Projekt löschen"], id: "o3")
            XCTAssertEqual(output(wire, "o3")["error"] as? String, "refused")
            XCTAssertEqual(output(wire, "o3")["say"] as? String, RealtimeConversation.refusedText)
            let count = try await ChannelMessage.query(on: f.app.app.db).filter(\.$author == "person").count()
            XCTAssertEqual(count, 1, "class C is never handed on")
            let kinds = try await VoiceTurn.query(on: f.app.app.db).all().map(\.kind)
            XCTAssertTrue(kinds.contains("auftrag"), "\(kinds)")
        }
    }

    func testKubusEntriesNeverReachOpenAI() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Kubus Praxis", prompt: "Termin verschieben?", options: ["Ja", "Nein"])
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "k1")
            XCTAssertEqual(output(wire, "k1")["done"] as? Bool, true)
            XCTAssertEqual(output(wire, "k1")["localOnlySkipped"] as? Int, 1, "the assistant can say that local-only entries wait")
            XCTAssertEqual(output(wire, "k1")["say"] as? String,
                           "1 Eintrag aus einem Nur-lokal-Projekt lese ich über OpenAI nicht vor. Du findest ihn in Todolino an der Karte.",
                           "fixed sentence that names a way that exists")
            XCTAssertTrue((wire.upstream("session.update").first.map { String(describing: $0) } ?? "").contains("das Feld say"))
            XCTAssertFalse(wire.upstream.map { String(describing: $0) }.joined().contains("Termin verschieben"))
            // A second Kubus question arrives during the call: count and list of the summary come from the same moment.
            _ = try await self.question(f, project: "Kubus Labor", prompt: "Probe holen?", options: ["Ja", "Nein"])
            // Round 5, nit 4: the spoken count is the count of now, like the summary.
            await call(s, "next_item", id: "k3")
            XCTAssertEqual(output(wire, "k3")["say"] as? String,
                           "2 Einträge aus Nur-lokal-Projekten lese ich über OpenAI nicht vor. Du findest sie in Todolino an den Karten.")
            await call(s, "end_conversation", id: "k2")
            await answerAudio(s)
            let summary = try XCTUnwrap(wire.client("summary").last?["text"] as? String)
            XCTAssertEqual(summary, "Fragen per Telefon: 0 beantwortet, 0 auf später, 2 offen.\n2 Einträge aus Nur-lokal-Projekten warten in Todolino.")
        }
    }

    func testEntriesOfAChosenProjectAreNotCalledKubus() async throws {
        try await run(prepare: { f in
            _ = try await self.question(f, project: "Steuer", prompt: "Frist halten?", options: ["Ja", "Nein"])
            let chosen = try await Project.query(on: f.app.app.db).filter(\.$name == "Steuer").first()
            f.app.app.settings.voiceLocalOnlyProjects = [try XCTUnwrap(chosen?.id)]
        }) { f, s, wire in
            await s.open()
            await call(s, "next_item", id: "c1")
            XCTAssertEqual(output(wire, "c1")["say"] as? String,
                           "1 Eintrag aus einem Nur-lokal-Projekt lese ich über OpenAI nicht vor. Du findest ihn in Todolino an der Karte.")
            await call(s, "end_conversation", id: "c2")
            await answerAudio(s)
            let summary = try XCTUnwrap(wire.client("summary").last?["text"] as? String)
            XCTAssertEqual(summary, "Fragen per Telefon: 0 beantwortet, 0 auf später, 1 offen.\n1 Eintrag aus einem Nur-lokal-Projekt wartet in Todolino.")
        }
    }

    func testStopWordCancelsTheRunningAnswer() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await s.fromUpstream(event(["type": "response.created", "response": ["id": "r1"]]))
            await say(s, "Stopp")
            XCTAssertGreaterThanOrEqual(wire.upstream("response.cancel").count, 1)
            do { let v = await s.state; XCTAssertEqual(v, .z2) }
        }
    }

    // MARK: Cancelling the running answer (card BE3D7421)

    /// The cancelled answer still had a tool result to go on with. "Weiter" replaces it: one new response, and no second one
    /// when the "response.done" of the cancelled answer arrives.
    func testNextDuringAnAnswerAfterAToolCallAsksForOneResponse() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await created(s)
            await call(s, "look_up", id: "l1")
            let before = wire.upstream("response.create").count
            await s.fromClient(event(["type": "control", "action": "next"]))
            await done(s)  // the cancelled answer
            await created(s)
            await done(s)  // the answer to "Weiter"
            XCTAssertEqual(wire.upstream("response.create").count - before, 1)
        }
    }

    /// The tool of the replaced answer is still running (here it waits for a transcript) when "Weiter" is pressed.
    func testNextWhileTheToolStillRunsAsksForOneResponse() async throws {
        try await run { _, s, wire in
            await s.open()
            await talkOver(s)  // its transcript is missing, so the tool waits for it
            await created(s)
            let toolCall = event(["type": "response.function_call_arguments.done", "call_id": "l1", "name": "look_up", "arguments": "{}"])
            let tool = Task { await s.fromUpstream(toolCall) }
            try await Task.sleep(nanoseconds: 500_000_000)
            let before = wire.upstream("response.create").count
            await s.fromClient(event(["type": "control", "action": "next"]))
            XCTAssertTrue(output(wire, "l1").isEmpty, "the tool is still running")
            await done(s)  // the cancelled answer
            await tool.value
            await created(s)
            await done(s)  // the answer to "Weiter"
            XCTAssertFalse(output(wire, "l1").isEmpty, "its result still reaches OpenAI")
            XCTAssertEqual(wire.upstream("response.create").count - before, 1)
        }
    }

    /// The words of the person get their own reply: the tool result of the interrupted answer asks for nothing more.
    func testBargeInAfterAToolCallAsksForNoResponse() async throws {
        try await run { _, s, wire in
            await s.open()
            await say(s, "Wie steht es?")
            await created(s)
            await call(s, "look_up", id: "l1")
            let before = wire.upstream("response.create").count
            await talkOver(s)
            await done(s)  // the cancelled answer
            XCTAssertEqual(wire.upstream("response.create").count - before, 0)
        }
    }

    func testLimitReachedEndsWithTextAfterTheRunningAnswer() async throws {
        try await run({ f, s, wire in
            await s.open()
            await say(s, "Nimm A")
            await answerAudio(s, inputAudio: 20_000, outputAudio: 40_000)  // about 0.75 EUR, over the 0.10 EUR limit
            XCTAssertEqual(wire.spoken.last, "Dein Monatslimit für OpenAI ist erreicht. Du kannst es auf dem Server anheben.")
            await answerAudio(s, response: "r2")
            do { let v = await s.state; XCTAssertEqual(v, .z8) }
            XCTAssertEqual(wire.client("ended").last?["reason"] as? String, "grenze")
            let status = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertTrue(status.contains("Monatslimit für OpenAI erreicht. Weiter mit Text."), "\(status)")
            // Nothing more goes to OpenAI.
            let before = wire.upstream("response.create").count
            await s.fromClient(event(["type": "control", "action": "next"]))
            XCTAssertEqual(wire.upstream("response.create").count, before)
        }, configure: { $0.monthlyLimitCents = 10 })
    }

    /// The limit sentence is on its way (the phone plays it, state Z5) when the person cuts in: card CDC7222D.
    private func limitSentencePlaying(_ s: RealtimeConversation, _ wire: Wire) async {
        await s.open()
        await say(s, "Nimm A")
        await answerAudio(s, inputAudio: 20_000, outputAudio: 40_000)  // over the 0.10 EUR limit
        XCTAssertEqual(wire.spoken.last, "Dein Monatslimit für OpenAI ist erreicht. Du kannst es auf dem Server anheben.")
        await s.fromUpstream(event(["type": "response.created", "response": ["id": "limit", "metadata": ["text": "limit"]]]))
        await s.fromUpstream(event(["type": "response.output_audio.delta", "response_id": "limit", "item_id": "limit-item", "content_index": 0,
                                    "delta": Data(count: 4800).base64EncodedString()]))
        do { let v = await s.state; XCTAssertEqual(v, .z5, "the limit sentence is heard") }
    }

    private func assertEndedAtTheLimit(_ f: AgentFixture, _ s: RealtimeConversation, _ wire: Wire, _ before: Int,
                                       file: StaticString = #filePath, line: UInt = #line) async throws {
        do { let v = await s.state; XCTAssertEqual(v, .z8, "the conversation ends at the limit", file: file, line: line) }
        XCTAssertEqual(wire.client("ended").last?["reason"] as? String, "grenze", file: file, line: line)
        let status = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
        XCTAssertTrue(status.contains("Monatslimit für OpenAI erreicht. Weiter mit Text."), "\(status)", file: file, line: line)
        // The cancelled sentence is over; nothing more is asked of OpenAI, not even by the late "response.done".
        await done(s)
        XCTAssertEqual(wire.upstream("response.create").count, before, file: file, line: line)
    }

    func testPersonCuttingInOnTheLimitSentenceStillEndsAtTheLimit() async throws {
        try await run({ f, s, wire in
            await limitSentencePlaying(s, wire)
            let before = wire.upstream("response.create").count
            await talkOver(s)
            try await assertEndedAtTheLimit(f, s, wire, before)
        }, configure: { $0.monthlyLimitCents = 10 })
    }

    func testButtonDuringTheLimitSentenceStillEndsAtTheLimit() async throws {
        try await run({ f, s, wire in
            await limitSentencePlaying(s, wire)
            let before = wire.upstream("response.create").count
            await s.fromClient(event(["type": "control", "action": "next"]))
            try await assertEndedAtTheLimit(f, s, wire, before)
        }, configure: { $0.monthlyLimitCents = 10 })
    }

    func testStopWordDuringTheLimitSentenceStillEndsAtTheLimit() async throws {
        try await run({ f, s, wire in
            await limitSentencePlaying(s, wire)
            let before = wire.upstream("response.create").count
            await say(s, "Stopp")
            try await assertEndedAtTheLimit(f, s, wire, before)
        }, configure: { $0.monthlyLimitCents = 10 })
    }

    func testWarningAt80PercentIsSpokenOncePerConversation() async throws {
        try await run(prepare: { f in
            let row = VoiceSpeechUsage()
            row.ownerID = try f.user.requireID(); row.month = SpeechService.month(Date()); row.characters = 0; row.costMicroEUR = 4_100_000
            try await row.save(on: f.app.app.db)
        }) { _, s, wire in
            await s.open()
            XCTAssertEqual(wire.spoken.first, "Kurzer Hinweis: Dein Monatslimit für OpenAI ist fast erreicht.")
            XCTAssertEqual(wire.client("usage").last?["warning"] as? Bool, true)
            await answerAudio(s)
            await say(s, "Nimm A")
            await answerAudio(s, response: "r2")
            await answerAudio(s, response: "r3")
            XCTAssertEqual(wire.spoken.filter { $0.hasPrefix("Kurzer Hinweis") }.count, 1)
        }
    }

    // MARK: E2E over real sockets: phone -> server WebSocket -> stand-in for api.openai.com (WebSocket on loopback)

    /// The real server on loopback with a stand-in for api.openai.com; `body` gets the URL of one conversation's stream.
    private func overSockets(openAI handler: @escaping @Sendable (Request, WebSocket) -> Void,
                             _ body: (AgentFixture, String) async throws -> Void) async throws {
        let openAI = try await Application.make(.testing)
        openAI.webSocket("v1", "realtime", onUpgrade: handler)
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
            try await body(f, "ws://127.0.0.1:\(port)\(path)")
        } catch { await f.app.app.server.shutdown(); await f.app.shutdown(); await openAI.server.shutdown(); try? await openAI.asyncShutdown(); throw error }
        await f.app.app.server.shutdown()
        await f.app.shutdown()
        await openAI.server.shutdown()
        try await openAI.asyncShutdown()
    }

    func testEndToEndOverRealWebSocketsWithTheKeyFromTheEnvironmentOnly() async throws {
        // Stand-in for OpenAI Realtime: records the handshake headers and answers like the real service.
        let seen = Wire()
        let headers = HeaderBox()
        try await overSockets(openAI: { req, ws in
            headers.set(req.headers.first(name: .authorization), req.url.string)
            // Like the GA service: the beta header closes the socket (beta_api_shape_disabled).
            if req.headers.first(name: "OpenAI-Beta") != nil { ws.close(code: .unknown(4000), promise: nil); return }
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
        }) { f, url in
            let phone = Wire()
            let done = expectation(description: "audio and usage reached the phone")
            done.assertForOverFulfill = false
            var h = HTTPHeaders(); h.bearerAuthorization = .init(token: f.human)
            try await WebSocket.connect(to: url, headers: h, on: MultiThreadedEventLoopGroup.singleton) { ws in
                ws.onText { ws, text in
                    phone.toClient(text)
                    // The second usage message follows the booking of the answer.
                    if phone.client("audio").count >= 2, phone.client("usage").count >= 2 { done.fulfill(); ws.close(promise: nil) }
                }
                ws.send(event(["type": "audio", "audio": "AQID"]))
            }.get()
            await fulfillment(of: [done], timeout: 10)
            XCTAssertEqual(headers.authorization, "Bearer sk-env-only", "the one server key, from the environment")
            XCTAssertTrue(headers.query?.contains("model=gpt-realtime-mini") == true, "\(headers.query ?? "nil")")
            XCTAssertEqual(phone.client("audio").last?["audio"] as? String, "UklGRg==")
            XCTAssertFalse(phone.client.map { String(describing: $0) }.joined().contains("sk-env-only"), "the key never reaches the phone")
            // Audio and usage can reach the phone via the greeting before the phone's append arrives upstream.
            for _ in 0..<50 where seen.upstream("input_audio_buffer.append").isEmpty { try await Task.sleep(nanoseconds: 100_000_000) }
            XCTAssertEqual(seen.upstream("input_audio_buffer.append").first?["audio"] as? String, "AQID")
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).all()
            XCTAssertEqual(rows.count, 1)
        }
    }

    /// The stand-in holds its first answer open after a tool call, the phone presses "Weiter" (card BE3D7421).
    func testEndToEndNextDuringAnAnswerAfterAToolCall() async throws {
        let seen = Wire()
        try await overSockets(openAI: { _, ws in
            ws.onText { ws, text in
                seen.toUpstream(text)
                let type = Wire.parse(text)["type"] as? String
                if type == "response.cancel" { ws.send(event(["type": "response.done", "response": ["id": "r1", "status": "cancelled"]])) }
                guard type == "response.create" else { return }
                let n = seen.upstream("response.create").count
                ws.send(event(["type": "response.created", "response": ["id": "r\(n)"]]))
                if n == 1 {
                    ws.send(event(["type": "response.function_call_arguments.done", "call_id": "l1", "name": "look_up", "arguments": "{}"]))
                } else {
                    ws.send(event(["type": "response.done", "response": ["id": "r\(n)", "status": "completed"]]))
                }
            }
        }) { f, url in
            let phone = SocketBox()
            var h = HTTPHeaders(); h.bearerAuthorization = .init(token: f.human)
            try await WebSocket.connect(to: url, headers: h, on: MultiThreadedEventLoopGroup.singleton) { phone.set($0) }.get()
            func wait(_ done: () -> Bool) async throws {
                for _ in 0..<100 where !done() { try await Task.sleep(nanoseconds: 100_000_000) }
            }
            func press() async throws {
                let socket = try XCTUnwrap(phone.get())
                try await socket.send(event(["type": "control", "action": "next"]))
            }
            try await wait { phone.get() != nil }  // the upgrade handler may run after `connect` returns
            try await press()
            try await wait { !seen.upstream("conversation.item.create").filter { ($0["item"] as? [String: Any])?["call_id"] != nil }.isEmpty }
            try await Task.sleep(nanoseconds: 300_000_000)  // the server notes right after sending that it goes on
            try await press()
            try await wait { seen.upstream("response.create").count >= 2 }
            try await Task.sleep(nanoseconds: 1_000_000_000)  // time for one too many
            XCTAssertEqual(seen.upstream("response.cancel").count, 1)
            XCTAssertEqual(seen.upstream("response.create").count, 2, "one for each press")
            try await phone.get()?.close()
        }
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
            // A refused upgrade may leave the client future open: wait a moment and check that no socket was opened.
            let opened = EndFlag()
            let attempt: EventLoopFuture<Void> = WebSocket.connect(to: "ws://127.0.0.1:\(port)\(path)", headers: h, on: MultiThreadedEventLoopGroup.singleton) { ws in
                opened.set(); ws.close(promise: nil)
            }
            try await Task.sleep(nanoseconds: 2_000_000_000)
            XCTAssertFalse(opened.isSet, "upgrade must be refused without the owner's session")
            _ = attempt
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
