import Fluent
import XCTVapor
@testable import TodoKit

/// First stage of T2 (card 47829A7A, Lino 4.12. 15:20, comment 74CB3535): "Fragen klären per Gespräch" over the one route
/// OpenAI Realtime from the server. Agenda order, options with recommendation, saving only after confirmation with the note
/// "per Telefon", "später", summary in #brain, Kubus only on the local route, the right "Sprache nutzen" (also Vaty) and the
/// measurement protocol. Real HTTP like the apps (docs/telefon-t2/FRAGEN-PER-GESPRAECH.md).
final class VoiceConversationTests: XCTestCase {
    private func run(admin: Bool = true, key: Bool = true, _ body: (AgentFixture) async throws -> Void) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = admin
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = key ? "sk-server-test" : nil
        f.app.app.speechConfig = config
        do { try await body(f) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func person(_ f: AgentFixture, _ name: String) async throws -> (user: User, token: String) {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: f.app.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.app.db)
        return (user, token)
    }

    private func start(_ f: AgentFixture, token: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let r = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone", "appVersion": "1.0", "network": "wlan"],
                                     token: token ?? f.human)
        return (r.status, r.body ?? [:])
    }

    private func startedID(_ f: AgentFixture) async throws -> String {
        let s = try await start(f)
        return try XCTUnwrap(s.body["id"] as? String, "\(s.status) \(s.body)")
    }

    private func spend(_ f: AgentFixture, cents: Int) async throws {
        let row = VoiceSpeechUsage()
        row.ownerID = try f.user.requireID(); row.month = SpeechService.month(Date()); row.characters = 0
        row.costMicroEUR = cents * 10_000
        try await row.save(on: f.app.app.db)
    }

    private func task(_ f: AgentFixture, project: String, title: String) async throws -> String {
        let p = try await f.app.json(.POST, "/v1/projects", ["name": project], token: f.human)
        let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": try XCTUnwrap(p.body?["id"] as? String), "title": title], token: f.human)
        return try XCTUnwrap(t.body?["id"] as? String)
    }

    @discardableResult
    private func ask(_ f: AgentFixture, _ task: String, _ prompt: String, options: [String] = [], blocking: Bool = false) async throws -> String {
        var body: [String: Any] = ["prompt": prompt, "blocking": blocking]
        if !options.isEmpty { body["options"] = options }
        let q = try await f.app.json(.POST, "/v1/tasks/\(task)/questions", body, token: f.human)
        return try XCTUnwrap(q.body?["id"] as? String, "\(q.status) \(q.body ?? [:])")
    }

    // MARK: Start, the one route

    func testStartTakesOpenAIRealtimeFromTheServerWithUsageAndAgenda() async throws {
        try await run { f in
            try await spend(f, cents: 120)
            let t = try await task(f, project: "Todolino", title: "Plakette")
            try await ask(f, t, "Welche Variante?", options: ["A Plakette", "B Leiste"], blocking: true)
            let s = try await start(f)
            XCTAssertEqual(s.status, .created, "\(s.body)")
            XCTAssertEqual(s.body["route"] as? String, "openai")
            XCTAssertEqual(s.body["state"] as? String, "Z2")
            let id = try XCTUnwrap(s.body["id"] as? String)
            XCTAssertEqual(s.body["streamPath"] as? String, "/v1/voice/conversations/\(id)/stream")
            let usage = try XCTUnwrap(s.body["usage"] as? [String: Any])
            XCTAssertEqual(usage["usedCents"] as? Int, 120)
            XCTAssertEqual(usage["limitCents"] as? Int, 500)
            XCTAssertEqual(usage["label"] as? String, "1,20\u{00A0}€ von 5\u{00A0}€")
            let agenda = try XCTUnwrap(s.body["agenda"] as? [String: Any])
            XCTAssertEqual(agenda["total"] as? Int, 1)
            XCTAssertEqual(agenda["localOnlySkipped"] as? Int, 0)
        }
    }

    func testNoKeyOrLimitReachedMeansTextOnly() async throws {
        try await run(key: false) { f in
            let s = try await start(f)
            XCTAssertEqual(s.status, .conflict)
            XCTAssertEqual(s.body["reason"] as? String, "no_route")
            XCTAssertEqual(s.body["case"] as? String, "openai_not_configured")
            XCTAssertEqual(s.body["title"] as? String, "Auf dem Server fehlt der OpenAI-Schlüssel", "names the cause")
            XCTAssertEqual(s.body["text"] as? String,
                           "Du kannst ihn auf dem Server als Secret todo_openai_key hinterlegen. Schreiben kannst du dem Brain jederzeit.",
                           "names who adds the key")
        }
        try await run { f in
            try await spend(f, cents: 500)
            let s = try await start(f)
            XCTAssertEqual(s.status, .conflict)
            XCTAssertEqual(s.body["case"] as? String, "limit_reached")
            XCTAssertEqual(s.body["title"] as? String, "Monatslimit erreicht")
            XCTAssertEqual(s.body["text"] as? String, "Dein Monatslimit für OpenAI ist erreicht. Du kannst es auf dem Server anheben.")
        }
    }

    // MARK: Agenda

    func testAgendaBlockingFirstThenByProjectWithOptionsAndRecommendationKubusFiltered() async throws {
        try await run { f in
            let b = try await task(f, project: "B-Projekt", title: "Karte B")
            let z = try await task(f, project: "Z-Projekt", title: "Karte Z")
            let a = try await task(f, project: "A-Projekt", title: "Karte A")
            let k = try await task(f, project: "Kubus Praxis", title: "Karte K")
            try await ask(f, b, "Frage B")
            try await ask(f, z, "Frage Z", options: ["Entschlacken", "Behalten (Empfehlung)"], blocking: true)
            try await ask(f, a, "Frage A")
            _ = try await f.app.json(.POST, "/v1/tasks/\(a)/review", ["summary": "Review A"], token: f.human)
            try await ask(f, k, "Frage Kubus", blocking: true)

            let id = try await startedID(f)
            let r = try await f.app.json(.GET, "/v1/voice/conversations/\(id)/agenda", token: f.human)
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            let items = try XCTUnwrap(r.body?["items"] as? [[String: Any]])
            XCTAssertEqual(items.map { $0["text"] as? String }, ["Frage Z", "Frage A", "Review A", "Frage B"])
            XCTAssertEqual(r.body?["localOnlySkipped"] as? Int, 1, "Kubus only on the local route")
            let first = items[0]
            XCTAssertEqual(first["kind"] as? String, "question")
            XCTAssertEqual(first["blocking"] as? Bool, true)
            XCTAssertEqual(first["project"] as? String, "Z-Projekt")
            XCTAssertEqual(first["task"] as? String, "Karte Z")
            XCTAssertEqual((first["options"] as? [[String: Any]])?.map { $0["key"] as? String }, ["A", "B"])
            XCTAssertEqual(first["recommended"] as? String, "B")
            let review = items[2]
            XCTAssertEqual(review["kind"] as? String, "review")
            XCTAssertEqual((review["options"] as? [[String: Any]])?.map { $0["label"] as? String }, ["Annehmen", "Änderungen anfordern"])
            XCTAssertEqual(review["status"] as? String, "open")
        }
    }

    func testAnswerIsSavedOnlyAfterConfirmationWithThePhoneNote() async throws {
        try await run { f in
            let t = try await task(f, project: "Todolino", title: "Aufräumen")
            let q = try await ask(f, t, "Wie weiter?", options: ["Entschlacken", "Behalten"], blocking: true)
            let id = try await startedID(f)
            let base = "/v1/voice/conversations/\(id)/agenda/question/\(q)"

            let early = try await f.app.json(.POST, "\(base)/confirm", token: f.human)
            XCTAssertEqual(early.status, .conflict)
            XCTAssertEqual(early.body?["reason"] as? String, "no_proposal")

            let proposed = try await f.app.json(.POST, "\(base)/propose", ["option": "A"], token: f.human)
            XCTAssertEqual(proposed.status, .ok, "\(proposed.body ?? [:])")
            XCTAssertEqual(proposed.body?["confirm"] as? String, "Also A, Entschlacken, richtig?")
            let notYet = try await TaskQuestion.find(UUID(uuidString: q), on: f.app.app.db)
            XCTAssertEqual(notYet?.state, "open", "nothing is saved before the yes")

            let saved = try await f.app.json(.POST, "\(base)/confirm", token: f.human)
            XCTAssertEqual(saved.status, .ok, "\(saved.body ?? [:])")
            let answered = try await TaskQuestion.find(UUID(uuidString: q), on: f.app.app.db)
            XCTAssertEqual(answered?.state, "answered")
            XCTAssertEqual(answered?.answer, "Entschlacken")
            XCTAssertEqual(answered?.answeredVia, "telefon")
            let comments = try await TaskComment.query(on: f.app.app.db).filter(\.$questionID == UUID(uuidString: q)).all().map(\.body)
            XCTAssertEqual(comments, ["Per Telefon beantwortet: Entschlacken"])
        }
    }

    func testFreeTextAndReviewDecisionAndLaterAndSummary() async throws {
        try await run { f in
            let t = try await task(f, project: "Todolino", title: "Logo")
            let q = try await ask(f, t, "Welche Farbe?", options: ["Rot", "Blau"])
            let r = try await f.app.json(.POST, "/v1/tasks/\(t)/review", ["summary": "Logo fertig"], token: f.human)
            let reviewID = try XCTUnwrap(r.body?["id"] as? String)
            let t2 = try await task(f, project: "Todolino", title: "Impressum")
            let q2 = try await ask(f, t2, "Wer prüft?")
            let id = try await startedID(f)
            let a = "/v1/voice/conversations/\(id)/agenda"

            let free = try await f.app.json(.POST, "\(a)/question/\(q)/propose", ["text": "Grün wie die Wiese"], token: f.human)
            XCTAssertEqual(free.body?["confirm"] as? String, "Also: „Grün wie die Wiese“, richtig?")
            do { let v = try await f.app.json(.POST, "\(a)/question/\(q)/confirm", token: f.human).status; XCTAssertEqual(v, .ok) }
            do { let v = try await TaskQuestion.find(UUID(uuidString: q), on: f.app.app.db)?.answer; XCTAssertEqual(v, "Grün wie die Wiese") }

            let change = try await f.app.json(.POST, "\(a)/review/\(reviewID)/propose", ["option": "B", "text": "bitte kleiner"], token: f.human)
            XCTAssertEqual(change.body?["confirm"] as? String, "Also B, Änderungen anfordern: „bitte kleiner“, richtig?")
            do { let v = try await f.app.json(.POST, "\(a)/review/\(reviewID)/confirm", token: f.human).status; XCTAssertEqual(v, .ok) }
            let review = try await TaskReview.find(UUID(uuidString: reviewID), on: f.app.app.db)
            XCTAssertEqual(review?.state, "changes_requested")
            XCTAssertEqual(review?.decisionNote, "Per Telefon: bitte kleiner")

            let later = try await f.app.json(.POST, "\(a)/question/\(q2)/later", token: f.human)
            XCTAssertEqual(later.status, .ok)
            let agenda = try await f.app.json(.GET, a, token: f.human)
            XCTAssertEqual((agenda.body?["items"] as? [[String: Any]])?.compactMap { $0["status"] as? String }, ["answered", "answered", "later"])

            let details = try await f.app.json(.GET, "\(a)/question/\(q2)", token: f.human)
            XCTAssertEqual(details.status, .ok)
            XCTAssertEqual(details.body?["task"] as? String, "Impressum")

            _ = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)
            let texts = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "text").all().compactMap(\.text)
            let summary = try XCTUnwrap(texts.first { $0.hasPrefix("Fragen per Telefon:") }, "\(texts)")
            XCTAssertTrue(summary.hasPrefix("Fragen per Telefon: 2 beantwortet, 1 auf später, 0 offen."), summary)
            XCTAssertTrue(summary.contains("- Logo: Grün wie die Wiese"), summary)
            XCTAssertTrue(summary.contains("- Logo (Review): Änderungen anfordern"), summary)
            XCTAssertTrue(summary.contains("- Impressum: später"), summary)

            // An ended conversation stays as it was: "later" no longer changes it.
            do { let v = try await f.app.json(.POST, "\(a)/question/\(q2)/later", token: f.human).status; XCTAssertEqual(v, .conflict) }
            let after = try await f.app.json(.GET, a, token: f.human)
            XCTAssertEqual((after.body?["items"] as? [[String: Any]])?.compactMap { $0["status"] as? String }, ["answered", "answered", "later"])
        }
    }

    func testOtherPeoplesItemsAndConversationsStayHidden() async throws {
        try await run { f in
            let t = try await task(f, project: "Privat", title: "Geheim")
            let q = try await ask(f, t, "Nur für mich?")
            let vaty = try await person(f, "Vaty")
            _ = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "person", "principalID": try vaty.user.requireID().uuidString], token: f.human)
            let vs = try await start(f, token: vaty.token)
            XCTAssertEqual((vs.body["agenda"] as? [String: Any])?["total"] as? Int, 0, "Vaty hears only what he may see")
            let vid = try XCTUnwrap(vs.body["id"] as? String)
            let foreign = try await f.app.json(.POST, "/v1/voice/conversations/\(vid)/agenda/question/\(q)/propose", ["option": "A"], token: vaty.token)
            XCTAssertEqual(foreign.status, .notFound)
            let ownerConv = try await startedID(f)
            do { let v = try await f.app.json(.GET, "/v1/voice/conversations/\(ownerConv)", token: vaty.token).status; XCTAssertEqual(v, .notFound) }
        }
    }

    // MARK: Right "Sprache nutzen" (permission concept 6.3)

    func testRightForPersonsIncludingVatyWithOwnLimit() async throws {
        try await run { f in
            let vaty = try await person(f, "Vaty")
            let denied = try await start(f, token: vaty.token)
            XCTAssertEqual(denied.status, .forbidden)
            XCTAssertEqual(denied.body["reason"] as? String, "voice_not_allowed")
            XCTAssertEqual(denied.body["title"] as? String, "Gespräche sind für dich nicht freigeschaltet")
            XCTAssertEqual(denied.body["text"] as? String, "Owner kann Gespräche für dich freischalten. Schreiben kannst du dem Brain jederzeit.")
            let me = try await f.app.json(.GET, "/v1/me/voice-conversation", token: vaty.token)
            XCTAssertEqual(me.body?["allowed"] as? Bool, false)
            XCTAssertNil(me.body?["usage"], "no usage without the right")

            let byVaty = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "person", "principalID": try vaty.user.requireID().uuidString],
                                              token: vaty.token)
            XCTAssertEqual(byVaty.status, .forbidden)
            let grant = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "person",
                "principalID": try vaty.user.requireID().uuidString, "monthlyLimitCents": 300], token: f.human)
            XCTAssertEqual(grant.status, .ok, "\(grant.body ?? [:])")
            let allowed = try await start(f, token: vaty.token)
            XCTAssertEqual(allowed.status, .created, "\(allowed.body)")
            XCTAssertEqual((allowed.body["usage"] as? [String: Any])?["limitCents"] as? Int, 300, "limit per person (S1)")
            let settings = try await f.app.json(.GET, "/v1/me/voice-conversation", token: vaty.token)
            XCTAssertEqual(settings.body?["limitManagedBy"] as? String, "Owner")
            let usage = try XCTUnwrap(settings.body?["usage"] as? [String: Any])
            XCTAssertEqual(usage["usedCents"] as? Int, 0)
            XCTAssertEqual(usage["limitCents"] as? Int, 300)
            XCTAssertEqual(usage["reached"] as? Bool, false)
            XCTAssertEqual(usage["label"] as? String, "0\u{00A0}€ von 3\u{00A0}€")

            let grantID = try XCTUnwrap(grant.body?["id"] as? String)
            do { let v = try await f.app.json(.DELETE, "/v1/voice/grants/\(grantID)", token: f.human).status; XCTAssertEqual(v, .noContent) }
            do { let v = try await start(f, token: vaty.token).status; XCTAssertEqual(v, .forbidden) }
        }
    }

    /// Card 18ADA170 (entry "Mit dem Brain sprechen"): the card with an open question starts a conversation about exactly that question.
    func testFocusedStartKeepsOnlyTheChosenQuestion() async throws {
        try await run { f in
            let a = try await task(f, project: "A-Projekt", title: "Karte A")
            let z = try await task(f, project: "Z-Projekt", title: "Karte Z")
            try await ask(f, a, "Frage A")
            let wanted = try await ask(f, z, "Frage Z")
            let r = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "pwa", "focus": ["kind": "question", "id": wanted]], token: f.human)
            XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
            XCTAssertEqual((r.body?["agenda"] as? [String: Any])?["total"] as? Int, 1)
            let id = try XCTUnwrap(r.body?["id"] as? String)
            let agenda = try await f.app.json(.GET, "/v1/voice/conversations/\(id)/agenda", token: f.human)
            XCTAssertEqual((agenda.body?["items"] as? [[String: Any]])?.map { $0["text"] as? String }, ["Frage Z"])
            // A question that does not exist (or is not visible) is not silently replaced by the full agenda.
            let missing = try await f.app.json(.POST, "/v1/voice/conversations",
                                               ["focus": ["kind": "question", "id": UUID().uuidString]], token: f.human)
            XCTAssertEqual(missing.status, .notFound)
        }
    }

    /// Card 18ADA170: the entry shows why it cannot start (no right, limit, no key) and whether the Mac can read the answers.
    func testSettingsTellTheEntryWhatItNeeds() async throws {
        try await run(key: false) { f in
            let me = try await f.app.json(.GET, "/v1/me/voice-conversation", token: f.human)
            XCTAssertEqual(me.body?["allowed"] as? Bool, true)
            XCTAssertEqual(me.body?["routeConfigured"] as? Bool, false, "no OpenAI key on the server")
            XCTAssertEqual(me.body?["brainReachable"] as? Bool, false, "no Mac runner with the capability sprache")
        }
        try await run { f in
            let me = try await f.app.json(.GET, "/v1/me/voice-conversation", token: f.human)
            XCTAssertEqual(me.body?["routeConfigured"] as? Bool, true)
        }
    }

    func testTeamGrantIsOffByDefaultAndOneClickTurnsItOn() async throws {
        try await run { f in
            let member = try await person(f, "Mitglied")
            let team = Team(name: "LAB", founderID: try f.user.requireID())
            try await team.save(on: f.app.app.db)
            try await TeamMembership(teamID: team.requireID(), userID: member.user.requireID(), accepted: true).save(on: f.app.app.db)
            do { let v = try await start(f, token: member.token).status; XCTAssertEqual(v, .forbidden, "S2: off for team LAB until switched on") }
            let on = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "team", "principalID": try team.requireID().uuidString],
                                          token: f.human)
            XCTAssertEqual(on.status, .ok, "\(on.body ?? [:])")
            do { let v = try await start(f, token: member.token).status; XCTAssertEqual(v, .created) }
            let list = try await f.app.json(.GET, "/v1/voice/grants", token: f.human)
            XCTAssertEqual((list.body?["grants"] as? [[String: Any]])?.first?["principalName"] as? String, "LAB")
        }
    }

    func testKubusNoticeForPersonsWithKubusProjects() async throws {
        try await run { f in
            let plain = try await start(f)
            XCTAssertEqual(plain.body["localOnlyNotice"] as? Bool, false)
            XCTAssertNil(plain.body["localOnlyNoticeText"])
            XCTAssertEqual(plain.body["kubusNotice"] as? Bool, false) // alias for installed apps
            _ = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus Praxis"], token: f.human)
            let s = try await start(f)
            XCTAssertEqual(s.body["localOnlyNotice"] as? Bool, true)
            XCTAssertEqual(s.body["localOnlyNoticeText"] as? String, "Über OpenAI bitte keine Patientendaten nennen.")
            XCTAssertEqual(s.body["kubusNotice"] as? Bool, true) // alias for installed apps
            XCTAssertEqual(s.body["kubusNoticeText"] as? String, "Über OpenAI bitte keine Patientendaten nennen.")
        }
    }

    // MARK: Protocol (DoD 4)

    func testTurnTimesAreStoredWithoutContentAndExportedAsCSV() async throws {
        try await run { f in
            let id = try await startedID(f)
            let turn = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/turns", ["nr": 1, "kind": "lagefrage",
                "speechMs": 2500, "pauseMs": 600, "immediateToneMs": 1500, "answerTextMs": 2100, "answerToneMs": 3300,
                "answerDurationMs": 4000, "interrupted": false], token: f.human)
            XCTAssertEqual(turn.status, .ok, "\(turn.body ?? [:])")
            XCTAssertEqual(turn.body?["firstToneMs"] as? Int, 1500, "the smaller of immediate and answer tone")
            XCTAssertEqual(turn.body?["withinTarget"] as? Bool, true, "target 2-3 s")
            _ = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)

            let csv = try await f.app.rawReply(.GET, "/v1/voice/metrics/turns.csv", body: Data(), token: f.human)
            XCTAssertEqual(csv.status, .ok)
            let lines = csv.text.split(separator: "\n")
            XCTAssertEqual(lines.first, "gespraech_id,nr,weg,art,sprechdauer_ms,pause_erkennung_ms,sofort_ton_ms,antwort_text_ms,antwort_ton_ms,erster_ton_ms,antwort_dauer_ms,unterbrochen,unterbrochen_in,stopp_ms,eingereiht,aussetzer_anzahl,fehler,server_erster_ton_ms")
            XCTAssertTrue(lines.dropFirst().first?.hasPrefix("\(id),1,openai,lagefrage,2500,600,1500,2100,3300,1500,4000,nein") == true, "\(lines)")
            let conv = try await f.app.rawReply(.GET, "/v1/voice/metrics/conversations.csv", body: Data(), token: f.human)
            XCTAssertTrue(conv.text.hasPrefix("gespraech_id,nutzer,geraet,netz,weg_wahl,weg_start,mac,start,ende,dauer_s,verbindungsaufbau_ms,"), conv.text)
            XCTAssertTrue(conv.text.contains(",person,"), "ende_grund")
            let other = try await person(f, "Vaty")
            let theirs = try await f.app.rawReply(.GET, "/v1/voice/metrics/turns.csv", body: Data(), token: other.token)
            XCTAssertEqual(theirs.text.split(separator: "\n").count, 1, "own rows only; the administrator (who pays) sees all")
        }
    }

    func testEndIsIdempotentAndWritesTheHeader() async throws {
        try await run { f in
            let id = try await startedID(f)
            let end = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)
            XCTAssertEqual(end.body?["state"] as? String, "Z11")
            do { let v = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human).status; XCTAssertEqual(v, .ok) }
            let header = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertEqual(header.filter { $0.hasPrefix("Gespräch · ") && $0.contains("OpenAI") }.count, 1, "\(header)")
        }
    }
}
