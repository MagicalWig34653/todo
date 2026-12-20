import Fluent
import XCTVapor
@testable import TodoKit

/// Answer logic of the brain for spoken requests (ADR 0030 step 5, T1 minimum). Real HTTP like the app and the runner:
/// the runner sends the transcript, the server answers a status request from the command center and the open questions,
/// never runs a class C action from speech and leaves every other request for the brain session in the channel.
final class VoiceBrainReplyTests: XCTestCase {
    private let audio = AudioFixtures.m4a(duration: 4000)

    private func run(_ f: AgentFixture, _ body: () async throws -> Void) async throws {
        do { try await body() } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func uploadMemo(_ f: AgentFixture) async throws -> String {
        let b = try await f.app.json(.POST, "/v1/attachments/begin", ["filename": "memo.m4a", "role": "voice", "mediaType": "audio/mp4",
            "size": audio.count, "checksum": AttachmentChecksum.sha256(audio)], token: f.human)
        let body = try XCTUnwrap(b.body, "\(b.status)")
        let id = try XCTUnwrap(body["attachmentID"] as? String)
        try await f.app.app.test(.PUT, try XCTUnwrap(body["uploadURL"] as? String), beforeRequest: { req in
            req.headers.bearerAuthorization = .init(token: body["token"] as! String)
            req.body = ByteBuffer(data: audio)
        }, afterResponse: { res async in XCTAssertEqual(res.status, .noContent) })
        let done = try await f.app.json(.POST, "/v1/attachments/\(id)/complete", token: f.human)
        XCTAssertEqual(done.status, .ok)
        return id
    }

    /// The person speaks, the runner claims the job. Returns the job id (generation 1).
    private func spokenJob(_ f: AgentFixture) async throws -> String {
        let hb = try await f.app.json(.POST, "/v1/runner/voice/heartbeat", ["capabilities": ["sprache"]], token: f.runner)
        XCTAssertEqual(hb.status, .ok)
        let memo = try await uploadMemo(f)
        let said = try await f.app.json(.POST, "/v1/channels/brain/messages", ["kind": "voice_in", "attachmentID": memo,
            "clientUUID": UUID().uuidString], token: f.human)
        XCTAssertEqual(said.status, .created)
        let claimed = try await f.app.json(.POST, "/v1/runner/voice/claim", token: f.runner)
        XCTAssertEqual(claimed.status, .ok, "\(claimed.body ?? [:])")
        return try XCTUnwrap(claimed.body?["id"] as? String)
    }

    private func transcript(_ f: AgentFixture, _ job: String, _ text: String, generation: Int = 1, token: String? = nil)
        async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/transcript", ["generation": generation, "transcript": text],
                                     token: token ?? f.runner)
        return (r.status, r.body)
    }

    private func messages(_ f: AgentFixture) async throws -> [[String: Any]] {
        let r = try await f.app.json(.GET, "/v1/channels/brain/messages?limit=100", token: f.human)
        XCTAssertEqual(r.status, .ok)
        return (r.body?["items"] as? [[String: Any]] ?? []).reversed()
    }

    private func task(_ f: AgentFixture, _ title: String) async throws -> String {
        let r = try await f.app.json(.POST, "/v1/tasks", ["projectID": f.projectID, "title": title], token: f.human)
        return try XCTUnwrap(r.body?["id"] as? String, "\(r.status)")
    }

    // MARK: Status request

    func testStatusRequestIsAnsweredFromCommandCenterAndOpenQuestions() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let login = try await task(f, "Login bauen")
            let asked = try await f.app.json(.POST, "/v1/tasks/\(login)/questions", ["prompt": "Passkey oder Passwort zuerst?",
                "options": ["Passkey", "Passwort"], "blocking": true], token: f.human)
            XCTAssertTrue([.ok, .created].contains(asked.status), "\(asked.body ?? [:])")
            let design = try await task(f, "Startseite entwerfen")
            let review = try await f.app.json(.POST, "/v1/tasks/\(design)/review", ["summary": "Entwurf der Startseite fertig"], token: f.human)
            XCTAssertTrue([.ok, .created].contains(review.status), "\(review.body ?? [:])")
            let cc = try await f.app.json(.GET, "/v1/command-center", token: f.human)
            let summary = try XCTUnwrap(cc.body?["summary"] as? [String: Any])
            XCTAssertEqual(summary["openQuestions"] as? Int, 1)
            XCTAssertEqual(summary["pendingReviews"] as? Int, 1)

            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Wie steht es?")
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["intent"] as? String, "status")
            let text = try XCTUnwrap(r.body?["replyText"] as? String)
            XCTAssertLessThanOrEqual(text.count, 4000)
            for part in ["1 offene Frage", "1 Review", "Passkey oder Passwort zuerst?", "Login bauen", "Entwurf der Startseite fertig",
                         "Startseite entwerfen"] {
                XCTAssertTrue(text.contains(part), "missing \(part) in: \(text)")
            }

            // The transcript is in the channel at once (voice_in text), before the runner sends its result.
            let early = try await messages(f)
            XCTAssertEqual(early.map { $0["kind"] as? String }, ["voice_in"])
            XCTAssertEqual(early.first?["text"] as? String, "Wie steht es?")

            // A runner without TTS sends only the transcript: the server writes its answer as text into the channel.
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "Wie steht es?"],
                                            token: f.runner)
            XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
            XCTAssertEqual(done.body?["state"] as? String, "done")
            let list = try await messages(f)
            XCTAssertEqual(list.map { $0["kind"] as? String }, ["voice_in", "text"])
            XCTAssertEqual(list[1]["author"] as? String, "agent")
            let answer = try XCTUnwrap(list[1]["text"] as? String)
            XCTAssertTrue(answer.contains("Passkey oder Passwort zuerst?"), answer)
            XCTAssertLessThanOrEqual(answer.count, 4000)
            // Repeating that result changes nothing.
            let again = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "Wie steht es?"],
                                             token: f.runner)
            XCTAssertEqual(again.status, .ok)
            let count = try await messages(f).count
            XCTAssertEqual(count, 2)
        }
    }

    func testStatusReplyNeverExceeds4000Characters() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let long = String(repeating: "Sehr lange Frage mit vielen Worten. ", count: 25)
            for i in 0..<25 {
                let id = try await task(f, "Aufgabe \(i) mit einem langen Titel, damit die Lage wirklich viel Text hat")
                let asked = try await f.app.json(.POST, "/v1/tasks/\(id)/questions", ["prompt": "\(i): \(long)"], token: f.human)
                XCTAssertTrue([.ok, .created].contains(asked.status), "\(asked.status)")
            }
            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Was ist die Lage?")
            XCTAssertEqual(r.body?["intent"] as? String, "status")
            let text = try XCTUnwrap(r.body?["replyText"] as? String)
            XCTAssertLessThanOrEqual(text.count, 4000)
            XCTAssertGreaterThan(text.count, 1000, "the answer uses the room it has")
            XCTAssertTrue(text.contains("25 offene Fragen"), text)
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "Was ist die Lage?"],
                                            token: f.runner)
            XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
            let all = try await messages(f)
            let answer = try XCTUnwrap(all.last?["text"] as? String)
            XCTAssertLessThanOrEqual(answer.count, 4000)
        }
    }

    // MARK: Cloud voice (Lino 03.12.2026: Kubus patient data never goes to OpenAI)

    private func project(_ f: AgentFixture, _ name: String, parent: String? = nil) async throws -> String {
        var body: [String: Any] = ["name": name]
        if let parent { body["parentID"] = parent }
        let r = try await f.app.json(.POST, "/v1/projects", body, token: f.human)
        return try XCTUnwrap(r.body?["id"] as? String, "\(r.status) \(r.body ?? [:])")
    }

    private func task(_ f: AgentFixture, _ title: String, in projectID: String) async throws -> String {
        let r = try await f.app.json(.POST, "/v1/tasks", ["projectID": projectID, "title": title], token: f.human)
        return try XCTUnwrap(r.body?["id"] as? String, "\(r.status)")
    }

    /// The runner may use the cloud voice only when the server says so. A status answer with content from a project below
    /// "Kubus …" (or a configured local-only project) is marked local only, even when the text never says "Kubus":
    /// a review without project name, a question whose long task title pushes the project name out, a subproject "newsletter".
    func testStatusWithKubusContentIsMarkedLocalOnlyEvenWithoutTheWord() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let kubus = try await project(f, "Kubus Website")
            let newsletter = try await project(f, "newsletter", parent: kubus)
            let mail = try await task(f, "Versand vorbereiten", in: newsletter)
            let review = try await f.app.json(.POST, "/v1/tasks/\(mail)/review", ["summary": "Empfängerliste für Frau Meier geprüft"], token: f.human)
            XCTAssertTrue([.ok, .created].contains(review.status), "\(review.body ?? [:])")
            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Wie steht es?")
            XCTAssertEqual(r.body?["intent"] as? String, "status")
            let text = try XCTUnwrap(r.body?["replyText"] as? String)
            XCTAssertTrue(text.contains("Frau Meier"), text)
            XCTAssertEqual(r.body?["cloudVoice"] as? Bool, false, text)
        }
    }

    func testLongTaskTitleCannotHideTheKubusProjectOfAQuestion() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let kubus = try await project(f, "KUBUS")
            let long = try await task(f, String(repeating: "Sehr langer Titel einer Aufgabe ", count: 6), in: kubus)
            let asked = try await f.app.json(.POST, "/v1/tasks/\(long)/questions", ["prompt": "Darf die Liste raus?"], token: f.human)
            XCTAssertTrue([.ok, .created].contains(asked.status), "\(asked.status)")
            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Wie steht es?")
            XCTAssertFalse((r.body?["replyText"] as? String ?? "").lowercased().contains("kubus"), "the project name is clipped away")
            XCTAssertEqual(r.body?["cloudVoice"] as? Bool, false)
        }
    }

    func testConfiguredLocalOnlyProjectAndItsSubprojectsStayLocal() async throws {
        let f = try await AgentFixture.make()
        let praxis = try await project(f, "Praxis")
        try await run(f) {
            try await settingsRuntime(f, env: ["TODO_VOICE_LOCAL_ONLY_PROJECTS": "00000000-0000-0000-0000-000000000001, \(praxis.lowercased())"])
            try await askAbout(f, parent: praxis)
            let cloudVoice = try await statusUsesCloudVoice(f)
            XCTAssertFalse(cloudVoice)
        }
    }

    // MARK: Local-only projects chosen by an administrator (card 1645237C)

    private static let settingPath = "/v1/admin/settings/voice.localOnlyProjects"

    /// Like the startup of the server: the settings runtime with `env` as the process environment.
    private func settingsRuntime(_ f: AgentFixture, env: [String: String] = [:]) async throws {
        var all = env
        all["SETTINGS_ENCRYPTION_KEY"] = String(repeating: "ab", count: 32)
        let snapshot = all
        let runtime = SettingsRuntime(app: f.app.app, env: { snapshot[$0] }, keyRing: try .fromEnvironment(get: { snapshot[$0] }))
        f.app.app.settingsRuntime = runtime
        try await runtime.bootstrap()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
    }

    private func askAbout(_ f: AgentFixture, parent: String) async throws {
        let sub = try await project(f, "Termine", parent: parent)
        let id = try await task(f, "Erinnerungen", in: sub)
        let asked = try await f.app.json(.POST, "/v1/tasks/\(id)/questions", ["prompt": "SMS oder Mail?"], token: f.human)
        XCTAssertTrue([.ok, .created].contains(asked.status), "\(asked.status)")
    }

    private func statusUsesCloudVoice(_ f: AgentFixture) async throws -> Bool {
        let job = try await spokenJob(f)
        let r = try await transcript(f, job, "Wie steht es?")
        let cloudVoice = try XCTUnwrap(r.body?["cloudVoice"] as? Bool, "\(r.body ?? [:])")
        let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "Wie steht es?"], token: f.runner)
        XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
        return cloudVoice
    }

    private func pickerProjects(_ f: AgentFixture) async throws -> [String: [String: Any]] {
        let r = try await f.app.json(.GET, "/v1/admin/voice/local-only-projects", token: f.human)
        let rows = try XCTUnwrap(r.body?["projects"] as? [[String: Any]], "\(r.status) \(r.body ?? [:])")
        return Dictionary(uniqueKeysWithValues: rows.map { (($0["id"] as? String ?? "").lowercased(), $0) })
    }

    func testAChosenProjectStaysLocalWithoutRestartAndCanBeReleasedAgain() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            try await settingsRuntime(f)
            let praxis = try await project(f, "Praxis")
            try await askAbout(f, parent: praxis)
            let before = try await statusUsesCloudVoice(f)
            XCTAssertTrue(before)

            let saved = try await f.app.json(.PUT, Self.settingPath, ["value": praxis, "version": 0], token: f.human)
            XCTAssertEqual(saved.status, .ok, "\(saved.body ?? [:])")
            let chosen = try await statusUsesCloudVoice(f)
            XCTAssertFalse(chosen, "the running server applies the choice")
            let picked = try await pickerProjects(f)[praxis.lowercased()]
            XCTAssertEqual(picked?["selected"] as? Bool, true)
            XCTAssertEqual(picked?["always"] as? Bool, false)

            let reset = try await f.app.json(.DELETE, Self.settingPath, token: f.human)
            XCTAssertEqual(reset.status, .ok, "\(reset.body ?? [:])")
            let released = try await statusUsesCloudVoice(f)
            XCTAssertTrue(released)
        }
    }

    func testTheEnvironmentVariableLocksTheChoice() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let praxis = try await project(f, "Praxis")
            try await settingsRuntime(f, env: ["TODO_VOICE_LOCAL_ONLY_PROJECTS": praxis])
            let r = try await f.app.json(.PUT, Self.settingPath, ["value": praxis, "version": 0], token: f.human)
            XCTAssertEqual(r.status, .conflict)
            XCTAssertEqual(r.body?["reason"] as? String, "setting_locked")
            let list = try await f.app.json(.GET, "/v1/admin/voice/local-only-projects", token: f.human)
            XCTAssertEqual(list.body?["locked"] as? Bool, true)
            let picked = try await pickerProjects(f)[praxis.lowercased()]
            XCTAssertEqual(picked?["selected"] as? Bool, true)
        }
    }

    func testKubusProjectsStayLocalWhateverIsChosen() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            try await settingsRuntime(f)
            let kubus = try await project(f, "Kubus Website")
            let other = try await project(f, "Garten")
            try await askAbout(f, parent: kubus)
            let saved = try await f.app.json(.PUT, Self.settingPath, ["value": other, "version": 0], token: f.human)
            XCTAssertEqual(saved.status, .ok, "\(saved.body ?? [:])")
            let cloudVoice = try await statusUsesCloudVoice(f)
            XCTAssertFalse(cloudVoice)
            let rows = try await pickerProjects(f)
            XCTAssertEqual(rows[kubus.lowercased()]?["always"] as? Bool, true)
            XCTAssertEqual(rows[other.lowercased()]?["always"] as? Bool, false)
        }
    }

    func testOnlyProjectIDsAreStoredAndOnlyAdministratorsSeeTheList() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            try await settingsRuntime(f)
            let typo = try await f.app.json(.PUT, Self.settingPath, ["value": "Praxis", "version": 0], token: f.human)
            XCTAssertEqual(typo.status, .unprocessableEntity, "\(typo.body ?? [:])")
            f.user.isAdmin = false
            try await f.user.save(on: f.app.app.db)
            let r = try await f.app.json(.GET, "/v1/admin/voice/local-only-projects", token: f.human)
            XCTAssertEqual(r.status, .forbidden)
        }
    }

    func testOrdinaryStatusRefusalAndReceiptMayUseTheCloudVoice() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let id = try await task(f, "Login bauen")
            let asked = try await f.app.json(.POST, "/v1/tasks/\(id)/questions", ["prompt": "Passkey zuerst?"], token: f.human)
            XCTAssertTrue([.ok, .created].contains(asked.status), "\(asked.status)")
            let job = try await spokenJob(f)
            let status = try await transcript(f, job, "Wie steht es?")
            XCTAssertEqual(status.body?["intent"] as? String, "status")
            XCTAssertEqual(status.body?["cloudVoice"] as? Bool, true)
            let refused = try await transcript(f, job, "Lösche Projekt Garten")
            XCTAssertEqual(refused.body?["cloudVoice"] as? Bool, true)
            let forwarded = try await transcript(f, job, "Schreib Tom, dass ich später komme")
            XCTAssertEqual(forwarded.body?["intent"] as? String, "forwarded")
            XCTAssertEqual(forwarded.body?["cloudVoice"] as? Bool, true)
        }
    }

    func testReviewLinesNameTheirProject() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let garten = try await project(f, "Garten")
            let id = try await task(f, "Beet planen", in: garten)
            let review = try await f.app.json(.POST, "/v1/tasks/\(id)/review", ["summary": "Plan fertig"], token: f.human)
            XCTAssertTrue([.ok, .created].contains(review.status), "\(review.status)")
            let job = try await spokenJob(f)
            let answer = try await transcript(f, job, "Wie steht es?")
            let text = try XCTUnwrap(answer.body?["replyText"] as? String)
            XCTAssertTrue(text.contains("- Plan fertig (Beet planen, Garten)"), text)
        }
    }

    // MARK: Class C protection

    func testDeleteCommandNeverActsAndCreatesAtMostAConfirmationRequest() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Lösche Projekt Project")
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["intent"] as? String, "refused")
            let text = try XCTUnwrap(r.body?["replyText"] as? String)
            XCTAssertTrue(text.contains("App"), text)
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "transcript": "Lösche Projekt Project"],
                                            token: f.runner)
            XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")

            // Nothing happened: project and task are still there, at most a pending confirmation request exists.
            let project = try await Project.find(UUID(uuidString: f.projectID), on: f.app.app.db)
            XCTAssertNotNil(project, "the project still exists")
            let task = try await TodoTask.find(UUID(uuidString: f.taskID), on: f.app.app.db)
            XCTAssertNotNil(task, "the task still exists")
            let requests = try await ActionRequest.query(on: f.app.app.db).all()
            XCTAssertLessThanOrEqual(requests.count, 1)
            XCTAssertTrue(requests.allSatisfy { $0.state == "pending" }, "\(requests.map(\.state))")
            let list = try await messages(f)
            XCTAssertEqual(list.map { $0["kind"] as? String }, ["voice_in", "text"])
            XCTAssertEqual(list[1]["text"] as? String, text)
        }
    }

    func testClassCWordsWinOverStatusAndOrdinaryRequestsGoToTheBrain() {
        for phrase in ["Lösche Projekt Garten", "loesche die Aufgabe Einkauf", "Entferne alle erledigten Aufgaben",
                       "Bitte deploye den Server", "Übertrage das Projekt an Anna", "Entzieh Tom die Freigabe",
                       "Wie steht es, und lösch danach das Projekt"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .refused, phrase)
        }
        for phrase in ["Wie steht es?", "wie stehts", "Was ist die Lage", "Gib mir einen Überblick", "Welche offenen Fragen gibt es?",
                       "Status bitte", "Was steht an?"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .status, phrase)
        }
        for phrase in ["Plane morgen den Einkauf", "Erinnere mich an die Anlage", "Schreib eine Vorlage für den Bericht"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .forwarded, phrase)
        }
    }

    /// Review findings: other spellings of a class C wish, invisible or decomposed characters in a transcript, and words
    /// like "Status" inside an order.
    func testClassCRulesSurviveSpellingAndStatusWordsInsideOrdersAreNotAStatusRequest() {
        for phrase in ["lo\u{0308}sche das Projekt", "lö\u{00AD}sche das Projekt", "lö\u{200B}sche das Projekt",
                       "Übergib das Projekt an Anna", "Wirf das Projekt Garten weg", "Widerrufe die Freigabe für Tom",
                       "Beende die Freigabe für Tom", "Hebe die Freigabe für Tom auf", "Zieh die Freigabe zurück",
                       "Schalte die neue Version live", "Bitte ausliefern", "Publish the page", "Erase the project"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .refused, phrase.debugDescription)
        }
        for phrase in ["Setze den Status von der Einkaufsliste auf erledigt", "Schreib eine Zusammenfassung vom Meeting mit Anna",
                       "Notiere zur Lage am Zaun dass Farbe fehlt", "Teile Anna die Freigabe mit", "Kaufe Kilopreise vergleichen"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .forwarded, phrase)
        }
        for phrase in ["Gib mir den Status", "Wie ist die Lage", "Kurze Zusammenfassung bitte"] {
            XCTAssertEqual(BrainResponder.classify(phrase), .status, phrase)
        }
    }

    func testResultWithoutTranscriptAndWithoutAnswerStaysRefused() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let job = try await spokenJob(f)
            let r = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1], token: f.runner)
            XCTAssertEqual(r.status, .badRequest, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["reason"] as? String, "result_required")
            let count = try await messages(f).count
            XCTAssertEqual(count, 1)
        }
    }

    /// Card 8727B0D2: the server's receipt for a request handed to the brain is a mark on the spoken message, no extra message.
    func testReceiptForTheBrainIsAReactionNotAMessage() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let job = try await spokenJob(f)
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result",
                                            ["generation": 1, "transcript": "Plane morgen den Einkauf"], token: f.runner)
            XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
            let list = try await messages(f)
            XCTAssertEqual(list.count, 1, "no 'Verstanden …' message from the server")
            XCTAssertEqual(list.first?["text"] as? String, "Plane morgen den Einkauf")
            let marks = try XCTUnwrap(list.first?["reactions"] as? [[String: Any]])
            XCTAssertEqual(marks.first?["kind"] as? String, "forwarded")
            XCTAssertEqual(marks.first?["actorKind"] as? String, "server")
            XCTAssertEqual(marks.first?["note"] as? String, "Brain")
        }
    }

    /// The brain session reads transcripts over MCP: the tool tells it that speech never justifies a class C action.
    func testChannelToolWarnsThatSpeechNeverRunsClassCActions() throws {
        let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "list_channel_messages" })
        XCTAssertTrue(tool.description.contains("voice_in"), tool.description)
        XCTAssertTrue(tool.description.contains("never run a class C action"), tool.description)
    }

    // MARK: Requests for the brain session

    func testOtherRequestWaitsInTheChannelForTheBrainSession() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let job = try await spokenJob(f)
            let r = try await transcript(f, job, "Plane morgen den Einkauf")
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["intent"] as? String, "forwarded")
            let text = try XCTUnwrap(r.body?["replyText"] as? String)
            XCTAssertFalse(text.isEmpty)
            let list = try await messages(f)
            XCTAssertEqual(list.first?["text"] as? String, "Plane morgen den Einkauf")
            XCTAssertEqual(list.first?["author"] as? String, "person")
        }
    }

    // MARK: Fencing

    func testTranscriptCallIsFencedLikeTheOtherHolderCalls() async throws {
        let f = try await AgentFixture.make()
        try await run(f) {
            let job = try await spokenJob(f)
            let empty = try await transcript(f, job, "   ")
            XCTAssertEqual(empty.status, .badRequest)
            let tooLong = try await transcript(f, job, String(repeating: "a", count: 4001))
            XCTAssertEqual(tooLong.status, .badRequest)
            let stale = try await transcript(f, job, "Wie steht es?", generation: 7)
            XCTAssertEqual(stale.status, .conflict)
            XCTAssertNil(stale.body?["replyText"])

            // Another account's runner sees nothing.
            let u = User(displayName: "Stranger", isAdmin: false)
            try await u.save(on: f.app.app.db)
            let session = AuthSupport.randomToken()
            try await UserSession(userID: u.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.app.db)
            let p = try await f.app.json(.POST, "/v1/agents/devices", ["label": "Other Mac"], token: session)
            let paired = try await f.app.json(.POST, "/v1/runner/pair", ["code": try XCTUnwrap(p.body?["code"] as? String)])
            let foreign = try await transcript(f, job, "Wie steht es?", token: try XCTUnwrap(paired.body?["token"] as? String))
            XCTAssertEqual(foreign.status, .notFound)
            XCTAssertNil(foreign.body?["replyText"])
            let unchanged = try await messages(f)
            XCTAssertTrue(unchanged.first?["text"] is NSNull || unchanged.first?["text"] == nil, "no transcript stored by refused calls")

            let ok = try await transcript(f, job, "Wie steht es?")
            XCTAssertEqual(ok.status, .ok)
            let done = try await f.app.json(.POST, "/v1/runner/voice/jobs/\(job)/result", ["generation": 1, "replyText": "Gut."], token: f.runner)
            XCTAssertEqual(done.status, .ok)
            let late = try await transcript(f, job, "Wie steht es?")
            XCTAssertEqual(late.status, .gone)
        }
    }
}
