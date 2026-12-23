import Fluent
import XCTVapor
@testable import TodoKit

/// Card 484EFAA9, follow-up of the device test of 23.12.: noises must not stop the voice, an interruption without words goes on
/// where it stopped, nothing is handed to the brain without a yes, the lookup answers from the real state.
final class RealtimeDeviceTestFollowUpTests: XCTestCase {
    private let clock = TestClock()

    private func run(prepare: (AgentFixture) async throws -> Void = { _ in },
                     _ body: (AgentFixture, RealtimeConversation, Wire) async throws -> Void) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        f.app.app.speechConfig = config
        do {
            try await prepare(f)
            let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
            let id = try XCTUnwrap(UUID(uuidString: started.body?["id"] as? String ?? ""), "\(started.status)")
            let wire = Wire()
            let session = RealtimeConversation(conversationID: id, owner: f.user, db: f.app.app.db, speech: config,
                                               localOnly: { f.app.app.settings.voiceLocalOnlyProjects }, realtime: RealtimeConfig(),
                                               sendClient: { wire.toClient($0) }, sendUpstream: { wire.toUpstream($0) },
                                               now: { [clock] in clock.now })
            await session.open()
            try await body(f, session, wire)
        } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func send(_ s: RealtimeConversation, _ o: [String: Any]) async {
        await s.fromUpstream(String(decoding: try! JSONSerialization.data(withJSONObject: o), as: UTF8.self))
    }

    /// Microphone audio of the phone in 100 ms chunks: a voice-like 220 Hz tone (or quiet) as PCM16 24 kHz mono.
    private func mic(_ s: RealtimeConversation, ms: Int, amplitude: Double = 6000) async {
        for chunk in 0..<(ms / 20) {
            var data = Data()
            for i in 0..<480 {
                let v = Int16(sin(2 * Double.pi * 220 * Double(chunk * 480 + i) / 24000) * amplitude).littleEndian
                withUnsafeBytes(of: v) { data.append(contentsOf: $0) }
            }
            await s.fromClient("{\"type\":\"audio\",\"audio\":\"\(data.base64EncodedString())\"}")
        }
    }

    private func started(_ s: RealtimeConversation, _ item: String) async {
        await send(s, ["type": "input_audio_buffer.speech_started", "item_id": item])
    }
    private func stopped(_ s: RealtimeConversation, _ item: String, _ transcript: String) async {
        await send(s, ["type": "input_audio_buffer.speech_stopped", "item_id": item])
        await send(s, ["type": "conversation.item.input_audio_transcription.completed", "item_id": item, "transcript": transcript])
    }
    private func say(_ s: RealtimeConversation, _ transcript: String) async {
        let item = UUID().uuidString
        await started(s, item)
        await stopped(s, item, transcript)
    }

    /// The assistant is speaking `text`: three seconds of voice are on the phone.
    private func speaking(_ s: RealtimeConversation, item: String = "a1", _ text: String = "Offen sind drei Karten. Die erste ist der Umbau der Startseite.") async {
        await send(s, ["type": "response.created", "response": ["id": item]])
        await send(s, ["type": "response.output_audio_transcript.delta", "response_id": item, "item_id": item, "delta": text])
        await send(s, ["type": "response.output_audio.delta", "response_id": item, "item_id": item,
                       "delta": Data(count: 144_000).base64EncodedString()])
    }

    private func tool(_ s: RealtimeConversation, _ wire: Wire, _ name: String, _ args: [String: Any] = [:]) async -> [String: Any] {
        let id = UUID().uuidString
        let a = String(decoding: try! JSONSerialization.data(withJSONObject: args), as: UTF8.self)
        await send(s, ["type": "response.function_call_arguments.done", "call_id": id, "name": name, "arguments": a])
        let item = wire.upstream("conversation.item.create").compactMap { $0["item"] as? [String: Any] }
            .last { $0["call_id"] as? String == id }
        return Wire.parse(item?["output"] as? String ?? "")
    }

    private func count(_ wire: Wire, _ type: String) -> Int { wire.upstream(type).count }

    // MARK: Detection

    func testTheDetectionIsSetAgainstNoise() async throws {
        try await run { _, _, wire in
            let session = try XCTUnwrap(wire.upstream("session.update").first?["session"] as? [String: Any])
            let input = try XCTUnwrap((session["audio"] as? [String: Any])?["input"] as? [String: Any])
            XCTAssertEqual((input["noise_reduction"] as? [String: Any])?["type"] as? String, "far_field")
            let detection = try XCTUnwrap(input["turn_detection"] as? [String: Any])
            XCTAssertEqual(detection["type"] as? String, "server_vad")
            XCTAssertGreaterThan(detection["threshold"] as? Double ?? 0, 0.5)
            XCTAssertGreaterThanOrEqual(detection["silence_duration_ms"] as? Int ?? 0, 700)
            XCTAssertEqual(detection["interrupt_response"] as? Bool, false, "the server decides what interrupts")
            XCTAssertEqual(detection["create_response"] as? Bool, false, "no answer to a noise")
        }
    }

    func testShortSoundsDoNotStopTheAnswer() async throws {
        // Length of the sound and what the transcription makes of it: keyboard click, cough, "mhm", quiet loudspeaker echo.
        let sounds: [(ms: Int, amplitude: Double, transcript: String)] =
            [(40, 12000, ""), (260, 9000, ""), (240, 5000, "Mhm."), (900, 500, "")]
        for sound in sounds {
            try await run { _, s, wire in
                await speaking(s)
                await started(s, "n1")
                await mic(s, ms: sound.ms, amplitude: sound.amplitude)
                await mic(s, ms: 800, amplitude: 0)
                await stopped(s, "n1", sound.transcript)
                XCTAssertEqual(count(wire, "response.cancel"), 0, "\(sound)")
                XCTAssertTrue(wire.client("stop").isEmpty, "\(sound)")
                XCTAssertEqual(count(wire, "response.create"), 0, "no answer to a noise \(sound)")
                XCTAssertEqual(wire.upstream("conversation.item.delete").first?["item_id"] as? String, "n1", "\(sound)")
                let state = await s.state
                XCTAssertEqual(state, .z5, "\(sound)")
            }
        }
    }

    func testTalkingOverTheAnswerStopsItAtOnce() async throws {
        try await run { _, s, wire in
            await speaking(s)
            clock.pass(1)
            await started(s, "u1")
            await mic(s, ms: 400)
            XCTAssertEqual(count(wire, "response.cancel"), 1, "before any transcript")
            XCTAssertEqual(wire.client("stop").count, 1)
            await mic(s, ms: 800)
            XCTAssertEqual(count(wire, "response.cancel"), 1)
            await stopped(s, "u1", "Nein, ich meine die andere Karte.")
            XCTAssertEqual(count(wire, "response.create"), 1, "the words get their answer")
        }
    }

    /// "Stopp", "Halt" are as short as a "mhm": the words decide.
    func testAShortWordStopsTheAnswerWithItsTranscript() async throws {
        try await run { _, s, wire in
            await speaking(s)
            await started(s, "u1")
            await mic(s, ms: 200)
            XCTAssertTrue(wire.client("stop").isEmpty)
            await stopped(s, "u1", "Halt, warte.")
            XCTAssertEqual(wire.client("stop").count, 1)
            XCTAssertEqual(count(wire, "response.cancel"), 1)
            XCTAssertEqual(count(wire, "response.create"), 1)
        }
    }

    func testTheEchoOfTheOwnWordsIsNoInterruption() async throws {
        try await run { _, s, wire in
            await speaking(s)
            await started(s, "e1")
            await mic(s, ms: 200)
            await stopped(s, "e1", "die erste ist der Umbau")
            XCTAssertTrue(wire.client("stop").isEmpty)
            XCTAssertEqual(count(wire, "response.create"), 0)
        }
    }

    // MARK: Lasting noise and the loudspeaker (acceptance of 23.12.)

    private func pcm(_ samples: [Double]) -> Data {
        var data = Data(capacity: samples.count * 2)
        for s in samples { withUnsafeBytes(of: Int16(max(-32768, min(32767, s))).littleEndian) { data.append(contentsOf: $0) } }
        return data
    }

    /// White noise (xorshift, the same every run): key clicks and coughs have no pitch.
    private func noise(ms: Int, seed: inout UInt64) -> [Double] {
        (0..<(ms * 24)).map { _ in
            seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17
            return Double(Int(seed % 28_000) - 14_000)
        }
    }

    private func silence(ms: Int) -> [Double] { Array(repeating: 0, count: ms * 24) }

    private func stops(_ mic: [Double], voice: [Double] = []) -> Bool {
        var gate = BargeInGate()
        gate.played(pcm(voice))
        let data = pcm(mic)
        for start in stride(from: 0, to: data.count, by: 4800) {
            gate.feed(data.subdata(in: start..<min(start + 4800, data.count)))
            if gate.sustained { return true }
        }
        return false
    }

    func testTypingAndCoughingForLongDoNotStopTheAnswer() {
        var seed: UInt64 = 7
        for rate in [5, 6, 8] {
            for click in [15, 40] {
                var typing = [Double]()
                for _ in 0..<(rate * 5) {
                    typing += noise(ms: click, seed: &seed)
                    typing += silence(ms: 1000 / rate - click)
                }
                XCTAssertFalse(stops(typing), "\(rate) keys a second, \(click) ms each")
            }
        }
        for ms in [450, 800] {
            var cough = noise(ms: ms, seed: &seed)
            cough += silence(ms: 500)
            XCTAssertFalse(stops(cough), "cough of \(ms) ms")
        }
        var double = noise(ms: 250, seed: &seed)
        double += silence(ms: 150)
        double += noise(ms: 250, seed: &seed)
        XCTAssertFalse(stops(double), "double cough")
    }

    /// A voice-like 180 Hz tone whose loudness changes like syllables.
    private func voice(seconds: Int, seed: UInt64) -> [Double] {
        var state = seed
        let levels = (0..<(seconds * 10)).map { _ -> Double in
            state ^= state << 13; state ^= state >> 7; state ^= state << 17
            return 2000 + Double(state % 12_000)
        }
        var samples = [Double]()
        for i in 0..<(seconds * 24_000) {
            let phase: Double = 2.0 * Double.pi * 180.0 * Double(i) / 24_000.0
            samples.append(sin(phase) * levels[i / 2400])
        }
        return samples
    }

    func testTheLoudspeakerEchoDoesNotStopTheAnswerButTalkingOverItDoes() {
        let sent = voice(seconds: 6, seed: 11)
        for gain in [0.32, 0.2] {
            var echo = silence(ms: 180)
            for v in sent { echo.append(v * gain) }
            XCTAssertFalse(stops(echo, voice: sent), "echo at \(gain)")
            XCTAssertTrue(stops(echo), "the same sound without a running answer is somebody talking")
        }
        var mixed = silence(ms: 180)
        for v in sent { mixed.append(v * 0.2) }
        for (i, v) in voice(seconds: 2, seed: 99).enumerated() { mixed[48_000 + i] += v }
        XCTAssertTrue(stops(mixed, voice: sent))
    }

    func testTheQuestionAboutTheBrainCanBeAnsweredByButton() async throws {
        try await run { f, s, wire in
            func sent() async throws -> Int { try await ChannelMessage.query(on: f.app.app.db).filter(\.$author == "person").count() }
            await say(s, "Sag dem Brain Bescheid.")
            _ = await tool(s, wire, "hand_to_brain", ["text": "Den Absturz ansehen"])
            XCTAssertEqual(wire.client("answer").last?["order"] as? Bool, true, "the phone shows the buttons")
            await send(s, ["type": "response.done", "response": [String: Any]()])
            await s.fromClient(#"{"type":"control","action":"reject_order"}"#)
            var count = try await sent()
            XCTAssertEqual(count, 0)
            XCTAssertEqual(wire.client("order_closed").count, 1)
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, RealtimeConversation.notForwardedText)

            await say(s, "Sag dem Brain trotzdem Bescheid.")
            _ = await tool(s, wire, "hand_to_brain", ["text": "Den Absturz ansehen"])
            await s.fromClient(#"{"type":"control","action":"confirm_order"}"#)
            count = try await sent()
            XCTAssertEqual(count, 1)
            XCTAssertEqual(wire.client("answer").last?["text"] as? String, RealtimeConversation.forwardedText)
            await s.fromClient(#"{"type":"control","action":"confirm_order"}"#)
            count = try await sent()
            XCTAssertEqual(count, 1, "once")
        }
    }

    // MARK: Going on

    func testAfterAnInterruptionWithoutWordsTheAnswerGoesOnWhereItStopped() async throws {
        try await run { f, s, wire in
            await speaking(s)
            clock.pass(1.5)
            await started(s, "n1")
            await mic(s, ms: 600)
            XCTAssertEqual(wire.client("stop").count, 1)
            await send(s, ["type": "response.done", "response": ["id": "a1", "status": "cancelled"]])
            await stopped(s, "n1", "")
            XCTAssertEqual(count(wire, "response.create"), 1)
            let note = wire.upstream("conversation.item.create").compactMap { $0["item"] as? [String: Any] }
                .first { $0["role"] as? String == "system" }
            let text = ((note?["content"] as? [[String: Any]])?.first?["text"] as? String) ?? ""
            XCTAssertTrue(text.contains("Offen sind drei Karten"), "what was already heard: \(text)")
            XCTAssertTrue(text.contains("Wiederhole nichts"), text)
            let notes = try await ChannelMessage.query(on: f.app.app.db).all().compactMap(\.text)
            XCTAssertFalse(notes.contains(RealtimeConversation.interruptedNote), "\(notes)")
        }
    }

    // MARK: Handing to the brain

    func testNothingGoesToTheBrainWithoutAYesAndItCanBeTakenBack() async throws {
        try await run { f, s, wire in
            func orders() async throws -> [String] {
                try await ChannelMessage.query(on: f.app.app.db).filter(\.$author == "person").sort(\.$createdAt).all().compactMap(\.text)
            }
            await say(s, "Dann klären wir mal den Absturz.")
            let asked = await tool(s, wire, "hand_to_brain", ["text": "Den Absturz ansehen"])
            XCTAssertEqual(asked["say"] as? String, "Soll ich dem Brain sagen: „Den Absturz ansehen“?")
            var sent = try await orders()
            XCTAssertEqual(sent, [], "asking sends nothing")
            let early = await tool(s, wire, "confirm_handover")
            XCTAssertEqual(early["error"] as? String, "no_consent", "the model alone cannot send")
            await say(s, "Nein, erklär mir das.")
            let refused = await tool(s, wire, "confirm_handover")
            XCTAssertNotNil(refused["error"])
            await say(s, "Ja.")
            let late = await tool(s, wire, "confirm_handover")
            XCTAssertNotNil(late["error"], "a yes after the no belongs to something else")
            sent = try await orders()
            XCTAssertEqual(sent, [])

            await say(s, "Sag dem Brain Bescheid.")
            _ = await tool(s, wire, "hand_to_brain", ["text": "Den Absturz ansehen"])
            await say(s, "Ja, mach das.")
            let handed = await tool(s, wire, "confirm_handover")
            XCTAssertEqual(handed["say"] as? String, RealtimeConversation.forwardedText)
            sent = try await orders()
            XCTAssertEqual(sent, ["Per Telefon: Den Absturz ansehen\n(gesagt: „Sag dem Brain Bescheid.“)"])

            await say(s, "Nimm das zurück.")
            let undone = await tool(s, wire, "undo_handover")
            XCTAssertEqual(undone["say"] as? String, "Zurückgenommen. Ich habe dem Brain Bescheid gesagt.")
            sent = try await orders()
            XCTAssertEqual(sent.last, "Per Telefon zurückgenommen, bitte nicht ausführen: Den Absturz ansehen")
            let again = await tool(s, wire, "undo_handover")
            XCTAssertNotNil(again["error"])
        }
    }

    // MARK: Lookup

    private func card(_ f: AgentFixture, _ project: String, _ title: String, status: String = "open", details: String = "",
                      question: String? = nil) async throws -> UUID {
        let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": project, "title": title, "description": details], token: f.human)
        let id = try XCTUnwrap(UUID(uuidString: t.body?["id"] as? String ?? ""), "\(t.status) \(t.body ?? [:])")
        if let question {
            _ = try await f.app.json(.POST, "/v1/tasks/\(id)/questions", ["prompt": question, "options": ["Ja", "Nein"]], token: f.human)
        }
        if status != "open" {
            let found = try await TodoTask.find(id, on: f.app.app.db)
            let task = try XCTUnwrap(found)
            task.status = status
            try await task.save(on: f.app.app.db)
        }
        return id
    }

    private func board(_ f: AgentFixture) async throws {
        let p = try await f.app.json(.POST, "/v1/projects", ["name": "Zahnrad", "description": "Werkstattplaner für kleine Betriebe."], token: f.human)
        let project = try XCTUnwrap(p.body?["id"] as? String)
        _ = try await card(f, project, "Blockiert-Anzeige im Board bauen", status: "done")
        _ = try await card(f, project, "Alte Frage", status: "done", question: "Alte Farbe?")
        let waiting = try await card(f, project, "Rechnungen als PDF (484EFAA9)", details: "## Ziel\nRechnungen sollen sich als **PDF** speichern lassen. Siehe PR #160, Commit e2e944fe.")
        let w = TaskWorkflow(taskID: waiting)
        w.blockedReason = "Briefpapier fehlt"
        try await w.save(on: f.app.app.db)
        _ = try await card(f, project, "Kalenderansicht", status: "in_progress")
        _ = try await card(f, project, "Anmeldung mit Passkey", question: "Welcher Name steht in der Mail?")
        let k = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus Praxis"], token: f.human)
        _ = try await card(f, try XCTUnwrap(k.body?["id"] as? String), "Geheimer Termin", question: "Patient verschieben?")
    }

    private func text(_ o: [String: Any]) -> String {
        String(decoding: (try? JSONSerialization.data(withJSONObject: o, options: [.sortedKeys])) ?? Data(), as: UTF8.self)
    }

    private func noCodes(_ s: String, file: StaticString = #filePath, line: UInt = #line) {
        for pattern in ["[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}", "484EFAA9", "e2e944fe", "#160"] {
            XCTAssertNil(s.range(of: pattern, options: .regularExpression), "\(pattern) in \(s)", file: file, line: line)
        }
        XCTAssertFalse(s.contains("Geheimer Termin") || s.contains("Patient") || s.contains("Kubus"), s, file: file, line: line)
    }

    func testWhatIsBlockedComesFromTheRealState() async throws {
        try await run(prepare: { try await self.board($0) }) { _, s, wire in
            await say(s, "Was ist gerade blockiert?")
            let out = text(await tool(s, wire, "look_up", ["query": "blockiert"]))
            XCTAssertTrue(out.contains("Briefpapier fehlt"), out)
            XCTAssertTrue(out.contains("Welcher Name steht in der Mail?"), out)
            XCTAssertFalse(out.contains("Blockiert-Anzeige"), "a finished card with the word in its title is not blocked: \(out)")
            XCTAssertFalse(out.contains("Alte Farbe"), out)
            noCodes(out)
            let status = text(await tool(s, wire, "look_up"))
            XCTAssertFalse(status.contains("Alte Farbe"), status)
            noCodes(status)
        }
    }

    func testAProjectAndACardAreExplained() async throws {
        try await run(prepare: { try await self.board($0) }) { _, s, wire in
            await say(s, "Wie steht es um Zahnrad?")
            let answer = await tool(s, wire, "look_up", ["query": "Zahnrad"])
            let project = try XCTUnwrap(answer["project"] as? [String: Any], text(answer))
            XCTAssertEqual(project["zweck"] as? String, "Werkstattplaner für kleine Betriebe.")
            XCTAssertEqual(project["laufend"] as? [String], ["Kalenderansicht"])
            XCTAssertTrue((project["zuletztFertig"] as? [String] ?? []).contains("Blockiert-Anzeige im Board bauen"), text(answer))
            XCTAssertTrue((project["naechstes"] as? [String] ?? []).contains("Anmeldung mit Passkey"), text(answer))
            XCTAssertTrue(text(project).contains("Welcher Name steht in der Mail?"), "what waits for the person")
            noCodes(text(answer))

            // Not a title word: found by what the card says.
            let card = await tool(s, wire, "look_up", ["query": "Rechnungen speichern"])
            let hit = try XCTUnwrap(card["card"] as? [String: Any], text(card))
            XCTAssertNil(hit["id"])
            let short = hit["kurz"] as? String ?? ""
            XCTAssertTrue(short.hasPrefix("Ziel Rechnungen sollen sich als PDF speichern lassen."), short)
            noCodes(text(card))

            // Nothing matches by word: the open cards, so the assistant can pick by meaning.
            let none = await tool(s, wire, "look_up", ["query": "Login ohne Kennwort"])
            XCTAssertEqual(none["error"] as? String, "not_found")
            XCTAssertTrue(text(none).contains("Anmeldung mit Passkey"), text(none))
            XCTAssertFalse(text(none).contains("Blockiert-Anzeige"), "finished cards only when asked")
            noCodes(text(none))

            await say(s, "Was wurde bei Zahnrad erledigt?")
            let done = text(await tool(s, wire, "look_up", ["query": "Zahnrad erledigt"]))
            XCTAssertTrue(done.contains("Blockiert-Anzeige"), done)
        }
    }

    // MARK: Summary

    func testTheSummaryOnlyCountsTheLocalOnlyEntries() async throws {
        try await run(prepare: { try await self.board($0) }) { f, s, wire in
            await s.finish(.z11, reason: "person")
            let summary = try XCTUnwrap(wire.client("summary").last?["text"] as? String)
            XCTAssertTrue(summary.contains("1 Eintrag aus einem Nur-lokal-Projekt wartet in Todolino."), summary)
            XCTAssertFalse(summary.contains("Geheimer Termin"), summary)
            XCTAssertFalse(summary.contains("(nur lokal)"), summary)
        }
    }

    // MARK: Measurement with recorded samples

    /// Before/after with own sound samples (raw PCM16 24 kHz mono in the folder `TODO_VOICE_SAMPLES`): does a sound that the
    /// provider's detection reports stop the running answer before its words are known? Before this change: always. Skipped in CI.
    func testMeasureRecordedSamples() async throws {
        guard let folder = ProcessInfo.processInfo.environment["TODO_VOICE_SAMPLES"] else { throw XCTSkip("set TODO_VOICE_SAMPLES") }
        for name in try FileManager.default.contentsOfDirectory(atPath: folder).filter({ $0.hasSuffix(".pcm") }).sorted() {
            let pcm = try Data(contentsOf: URL(fileURLWithPath: folder).appendingPathComponent(name))
            try await run { _, s, wire in
                await speaking(s)
                await started(s, "m1")
                var after = -1
                for start in stride(from: 0, to: pcm.count, by: 960) {
                    await s.fromClient("{\"type\":\"audio\",\"audio\":\"\(pcm.subdata(in: start..<min(start + 960, pcm.count)).base64EncodedString())\"}")
                    if after < 0, !wire.client("stop").isEmpty { after = (start + 960) / 48 }
                }
                print("SAMPLE \(name): \(pcm.count / 48) ms, stops the voice: \(after < 0 ? "no" : "after \(after) ms")")
            }
        }
    }
}
