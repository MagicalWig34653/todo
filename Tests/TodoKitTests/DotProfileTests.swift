import Crypto
import Fluent
import XCTVapor
@testable import TodoKit

/// Card 29C9D538: the slim voice profile for Dots at `/mcp/dot`. Every test runs the real OAuth flow ChatGPT runs
/// (registration, consent with project choice, PKCE token for the resource `<issuer>/mcp/dot`) and real MCP requests.
final class DotProfileTests: XCTestCase {
    static let issuer = "https://todo.example"
    static let dot = "https://todo.example/mcp/dot"
    let verifier = String(repeating: "d", count: 64)

    struct Person { let user: User; let session: String }
    struct World {
        let t: TestApp; let anna: Person; let ben: Person
        let garden: Project; let hidden: Project; let bens: Project
        let task: TodoTask; let question: UUID; let review: UUID; let reviewTask: TodoTask
    }
    struct Dot { let w: World; let token: String }

    func person(_ t: TestApp, _ name: String) async throws -> Person {
        let u = User(displayName: name, isAdmin: false); try await u.save(on: t.app.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: u.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        return Person(user: u, session: session)
    }
    func project(_ t: TestApp, _ owner: Person, _ name: String) async throws -> Project {
        let p = Project(ownerID: try owner.user.requireID(), parentID: nil, name: name); try await p.save(on: t.app.db); return p
    }
    func task(_ t: TestApp, _ owner: Person, _ p: Project, _ title: String) async throws -> TodoTask {
        let x = TodoTask(ownerID: try owner.user.requireID(), projectID: try p.requireID(), title: title); try await x.save(on: t.app.db); return x
    }
    func ask(_ t: TestApp, _ owner: Person, _ task: TodoTask, _ prompt: String, _ options: [String]) async throws -> UUID {
        let actor = WorkflowActor(type: .person, id: try owner.user.requireID(), label: nil, via: "web")
        return try await WorkflowService(user: owner.user, db: t.app.db).ask(task.requireID(),
            AskQuestionRequest(prompt: prompt, options: options, blocking: true, agentName: nil, idempotencyKey: nil), actor: actor).id
    }
    func requestReview(_ t: TestApp, _ owner: Person, _ task: TodoTask, _ summary: String) async throws -> UUID {
        let actor = WorkflowActor(type: .person, id: try owner.user.requireID(), label: nil, via: "web")
        return try await WorkflowService(user: owner.user, db: t.app.db).requestReview(task.requireID(),
            RequestReviewRequest(summary: summary, reviewerID: nil, agentName: nil), actor: actor).id
    }

    func world() async throws -> World {
        let t = try await TestApp.make(issuer: Self.issuer)
        let anna = try await person(t, "Anna"), ben = try await person(t, "Ben")
        let garden = try await project(t, anna, "Garten"), hidden = try await project(t, anna, "Geheim")
        let bens = try await project(t, ben, "Bens Haus")
        let card = try await task(t, anna, garden, "Zaun streichen")
        let question = try await ask(t, anna, card, "Welche Farbe?", ["Grün", "Braun (Empfehlung)"])
        let reviewTask = try await task(t, anna, garden, "Beet planen")
        let review = try await requestReview(t, anna, reviewTask, "Plan für das Beet ist fertig.")
        return World(t: t, anna: anna, ben: ben, garden: garden, hidden: hidden, bens: bens,
                     task: card, question: question, review: review, reviewTask: reviewTask)
    }

    // MARK: HTTP

    func send(_ t: TestApp, _ method: HTTPMethod, _ path: String, headers: HTTPHeaders = [:], body: String? = nil) async throws -> ChatGPTConnectorTests.Reply {
        try await ChatGPTConnectorTests.send(t, method, path, headers: headers, body: body)
    }

    /// The flow ChatGPT runs for the server URL `…/mcp/dot`.
    func connect(_ t: TestApp, _ who: Person, projects: [Project], resource: String = DotProfileTests.dot) async throws -> (token: String, scopes: [String]) {
        let redirect = ChatGPTConnectorTests.redirect
        let reg = try await send(t, .POST, "/oauth/register", headers: ["Content-Type": "application/json"],
            body: #"{"client_name":"ChatGPT","redirect_uris":["https://chatgpt.com/connector_platform_oauth_redirect"],"token_endpoint_auth_method":"none"}"#)
        let client = try XCTUnwrap(reg.json?["client_id"] as? String, reg.text)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        var url = URLComponents(); url.path = "/oauth/authorize"
        url.queryItems = [("response_type", "code"), ("client_id", client), ("redirect_uri", redirect),
            ("scope", OAuthController.scopes.joined(separator: " ")), ("state", "s"), ("resource", resource),
            ("code_challenge", challenge), ("code_challenge_method", "S256")].map { URLQueryItem(name: $0.0, value: $0.1) }
        let auth = try await t.json(.GET, url.string!, token: who.session)
        XCTAssertEqual(auth.status, .ok)
        // No `try` inside the dictionary literal: the Linux compiler crashes on it.
        let consentToken = try XCTUnwrap(auth.body?["consent_token"])
        let ids = projects.map { $0.id!.uuidString }
        let approval: [String: Any] = ["consent_token": consentToken, "approve": true, "project_ids": ids]
        let consent = try await t.json(.POST, "/oauth/consent", approval, token: who.session)
        XCTAssertEqual(consent.status, .ok)
        let items = URLComponents(string: try XCTUnwrap(consent.body?["redirect_uri"] as? String))!.queryItems!
        let code = try XCTUnwrap(items.first { $0.name == "code" }?.value)
        let token = try await send(t, .POST, "/oauth/token", headers: ["Content-Type": "application/x-www-form-urlencoded"],
            body: ChatGPTConnectorTests.form([("grant_type", "authorization_code"), ("code", code), ("redirect_uri", redirect),
                                              ("code_verifier", verifier), ("client_id", client), ("resource", resource)]))
        XCTAssertEqual(token.status, .ok, token.text)
        let scope = try XCTUnwrap(token.json?["scope"] as? String, token.text)
        return (try XCTUnwrap(token.json?["access_token"] as? String), scope.split(separator: " ").map(String.init))
    }

    func rpc(_ t: TestApp, _ token: String?, _ method: String, _ params: [String: Any] = [:], path: String = "/mcp/dot") async throws -> ChatGPTConnectorTests.Reply {
        let body = try JSONSerialization.data(withJSONObject: ["jsonrpc": "2.0", "id": 1, "method": method, "params": params])
        return try await send(t, .POST, path, headers: ChatGPTConnectorTests.mcpHeaders(token), body: String(decoding: body, as: UTF8.self))
    }
    /// A tool call; returns the error flag, the text and the decoded JSON answer.
    func call(_ d: Dot, _ name: String, _ args: [String: Any] = [:]) async throws -> (isError: Bool, text: String, json: [String: Any]) {
        let r = try await rpc(d.w.t, d.token, "tools/call", ["name": name, "arguments": args])
        let result = try XCTUnwrap(r.json?["result"] as? [String: Any], r.text)
        let text = try XCTUnwrap(((result["content"] as? [[String: Any]])?.first)?["text"] as? String)
        let json = (try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]) ?? [:]
        return (result["isError"] as? Bool ?? false, text, json)
    }

    func with(_ body: (Dot) async throws -> Void) async throws {
        let w = try await world()
        do {
            let c = try await connect(w.t, w.anna, projects: [w.garden])
            try await body(Dot(w: w, token: c.token))
        } catch { await w.t.shutdown(); throw error }
        await w.t.shutdown()
    }

    // MARK: Connection

    func testDotIsItsOwnResourceAndTokensDoNotCross() async throws {
        let w = try await world()
        do {
            let probe = try await rpc(w.t, nil, "initialize")
            XCTAssertEqual(probe.status, .unauthorized)
            XCTAssertTrue(probe.headers.first(name: "WWW-Authenticate")?.contains("\(Self.issuer)/.well-known/oauth-protected-resource/mcp/dot") == true, "\(probe.headers)")
            let prm = try await send(w.t, .GET, "/.well-known/oauth-protected-resource/mcp/dot")
            XCTAssertEqual(prm.json?["resource"] as? String, Self.dot)
            XCTAssertEqual(prm.json?["scopes_supported"] as? [String], ["tasks:read", "tasks:write"])
            let dot = try await connect(w.t, w.anna, projects: [w.garden])
            // ChatGPT asks for everything; a Dot connection only gets what its tools need.
            XCTAssertEqual(Set(dot.scopes), ["tasks:read", "tasks:write"])
            let full = try await connect(w.t, w.anna, projects: [w.garden], resource: Self.issuer + "/mcp")
            // The Dot token cannot reach the full tool set, and the normal token is not a Dot token.
            let a = try await rpc(w.t, dot.token, "tools/list", path: "/mcp")
            XCTAssertEqual(a.status, .unauthorized)
            let b = try await rpc(w.t, full.token, "tools/list")
            XCTAssertEqual(b.status, .unauthorized)
        } catch { await w.t.shutdown(); throw error }
        await w.t.shutdown()
    }

    func testFewGermanToolsWithHonestAnnotations() async throws {
        try await with { d in
            let initialize = try await rpc(d.w.t, d.token, "initialize", ["protocolVersion": "2025-06-18"])
            let instructions = (initialize.json?["result"] as? [String: Any])?["instructions"] as? String ?? ""
            XCTAssertTrue(instructions.contains("Ja"), instructions)
            let list = try await rpc(d.w.t, d.token, "tools/list")
            let tools = try XCTUnwrap((list.json?["result"] as? [String: Any])?["tools"] as? [[String: Any]])
            XCTAssertEqual(tools.compactMap { $0["name"] as? String },
                           ["was_ist_offen", "karte_stand", "frage_beantworten", "review_entscheiden", "karte_anlegen", "ja_speichern"])
            for tool in tools {
                let readOnly = (tool["annotations"] as? [String: Any])?["readOnlyHint"] as? Bool
                let name = tool["name"] as? String ?? ""
                // Proposing changes nothing a person sees, but it is not marked read-only: a Dot must not prepare writes in the background.
                XCTAssertEqual(readOnly, ["was_ist_offen", "karte_stand"].contains(name), name)
                XCTAssertFalse((tool["title"] as? String ?? "").isEmpty, name)
                XCTAssertTrue((tool["description"] as? String ?? "").count > 20, name)
            }
            XCTAssertLessThan(list.text.utf8.count, 5000, "a voice tool list has to stay small")
        }
    }

    // MARK: Reading

    func testWhatIsOpenAndCardStateAreShort() async throws {
        try await with { d in
            let open = try await call(d, "was_ist_offen")
            XCTAssertFalse(open.isError, open.text)
            XCTAssertEqual(open.json["anzahl"] as? Int, 2)
            let items = try XCTUnwrap(open.json["eintraege"] as? [[String: Any]])
            XCTAssertEqual(items[0]["art"] as? String, "frage")
            XCTAssertEqual(items[0]["optionen"] as? [String], ["A: Grün", "B: Braun (Empfehlung)"])
            XCTAssertEqual(items[0]["empfehlung"] as? String, "B")
            XCTAssertEqual(items[1]["optionen"] as? [String], ["A: Annehmen", "B: Änderungen anfordern"])
            let state = try await call(d, "karte_stand", ["karte": "zaun"])
            XCTAssertEqual(state.json["titel"] as? String, "Zaun streichen", state.text)
            XCTAssertEqual(state.json["projekt"] as? String, "Garten")
            XCTAssertEqual((state.json["offeneFragen"] as? [String])?.first, "Welche Farbe?")
            let byID = try await call(d, "karte_stand", ["karte": d.w.task.id!.uuidString])
            XCTAssertEqual(byID.json["titel"] as? String, "Zaun streichen", byID.text)
            // Long texts are cut; at most five entries are read out.
            for i in 1...8 {
                let t = try await task(d.w.t, d.w.anna, d.w.garden, "Karte \(i)")
                _ = try await ask(d.w.t, d.w.anna, t, String(repeating: "lang ", count: 300), ["x", "y"])
            }
            let many = try await call(d, "was_ist_offen")
            XCTAssertEqual((many.json["eintraege"] as? [[String: Any]])?.count, 5)
            XCTAssertEqual(many.json["weitere"] as? Int, 5)
            XCTAssertLessThan(many.text.utf8.count, 3500)
        }
    }

    // MARK: Writing only after "Ja"

    func testQuestionIsSavedOnlyAfterExplicitYesAndMarkedPerDot() async throws {
        try await with { d in
            let p = try await call(d, "frage_beantworten", ["id": d.w.question.uuidString, "option": "B"])
            XCTAssertFalse(p.isError, p.text)
            XCTAssertEqual(p.json["gespeichert"] as? Bool, false)
            XCTAssertEqual(p.json["rueckfrage"] as? String, "Also B, Braun, richtig?")
            let proposal = try XCTUnwrap(p.json["vorschlag"] as? String)
            var q = try await TaskQuestion.find(d.w.question, on: d.w.t.app.db)
            XCTAssertEqual(q?.state, "open", "a proposal must not save anything")
            for answer in ["nein", "vielleicht", "ja, aber nimm Grün", "", "mach mal"] {
                let r = try await call(d, "ja_speichern", ["vorschlag": proposal, "antwort_der_person": answer])
                XCTAssertTrue(r.isError, answer)
                XCTAssertTrue(r.text.contains("kein_ausdrueckliches_ja"), r.text)
            }
            q = try await TaskQuestion.find(d.w.question, on: d.w.t.app.db)
            XCTAssertEqual(q?.state, "open")
            let saved = try await call(d, "ja_speichern", ["vorschlag": proposal, "antwort_der_person": "Ja, bitte."])
            XCTAssertFalse(saved.isError, saved.text)
            XCTAssertEqual(saved.json["gespeichert"] as? Bool, true)
            q = try await TaskQuestion.find(d.w.question, on: d.w.t.app.db)
            XCTAssertEqual(q?.answer, "Braun (Empfehlung)")
            XCTAssertEqual(q?.answeredVia, "dot")
            let comments = try await TaskComment.query(on: d.w.t.app.db).filter(\.$questionID == d.w.question).all()
            XCTAssertEqual(comments.map(\.body), ["Per Dot beantwortet: Braun (Empfehlung)"])
            // One yes saves once.
            let again = try await call(d, "ja_speichern", ["vorschlag": proposal, "antwort_der_person": "ja"])
            XCTAssertTrue(again.isError)
            XCTAssertTrue(again.text.contains("vorschlag_abgelaufen"), again.text)
        }
    }

    func testReviewDecisionAndNewCardCarryPerDot() async throws {
        try await with { d in
            let p = try await call(d, "review_entscheiden", ["id": d.w.review.uuidString, "option": "B", "notiz": "Mehr Salat"])
            XCTAssertEqual(p.json["gespeichert"] as? Bool, false, p.text)
            var review = try await TaskReview.find(d.w.review, on: d.w.t.app.db)
            XCTAssertEqual(review?.state, "pending")
            _ = try await call(d, "ja_speichern", ["vorschlag": p.json["vorschlag"] as? String ?? "", "antwort_der_person": "ja"])
            review = try await TaskReview.find(d.w.review, on: d.w.t.app.db)
            XCTAssertEqual(review?.state, "changes_requested")
            XCTAssertEqual(review?.decisionNote, "Per Dot: Mehr Salat")

            let before = try await TodoTask.query(on: d.w.t.app.db).count()
            let card = try await call(d, "karte_anlegen", ["projekt": "garten", "titel": "Rasen mähen", "beschreibung": "Am Samstag"])
            XCTAssertEqual(card.json["rueckfrage"] as? String, "Neue Karte „Rasen mähen“ im Projekt Garten anlegen, richtig?", card.text)
            let proposed = try await TodoTask.query(on: d.w.t.app.db).count()
            XCTAssertEqual(proposed, before)
            let saved = try await call(d, "ja_speichern", ["vorschlag": card.json["vorschlag"] as? String ?? "", "antwort_der_person": "Genau"])
            XCTAssertFalse(saved.isError, saved.text)
            let made = try await TodoTask.query(on: d.w.t.app.db).filter(\.$title == "Rasen mähen").first()
            XCTAssertEqual(made?.projectID, d.w.garden.id)
            XCTAssertEqual(made?.details, "Am Samstag\n\nPer Dot angelegt.")
        }
    }

    // MARK: Locked by voice

    func testCriticalActionsAreLocked() async throws {
        try await with { d in
            for name in ["delete_task", "delete_project", "decide_review", "start_deployment", "set_share", "get_manual"] {
                let r = try await rpc(d.w.t, d.token, "tools/call", ["name": name, "arguments": [String: Any]()])
                XCTAssertNotNil(r.json?["error"], "\(name): \(r.text)")
            }
            let card = try await task(d.w.t, d.w.anna, d.w.garden, "Webseite")
            let deploy = try await ask(d.w.t, d.w.anna, card, "Soll ich jetzt deployen?", ["Ja", "Nein"])
            let r = try await call(d, "frage_beantworten", ["id": deploy.uuidString, "option": "A"])
            XCTAssertTrue(r.isError)
            XCTAssertTrue(r.text.contains("nur_in_der_app"), r.text)
            // Free text that orders something destructive is refused too.
            let free = try await call(d, "frage_beantworten", ["id": d.w.question.uuidString, "antwort": "Lösch das ganze Projekt"])
            XCTAssertTrue(free.text.contains("nur_in_der_app"), free.text)
            // A review that belongs to a running agent job moves that job: only in the app.
            let review = try await TaskReview.find(d.w.review, on: d.w.t.app.db)
            review?.agentJobID = UUID()
            try await review?.save(on: d.w.t.app.db)
            let run = try await call(d, "review_entscheiden", ["id": d.w.review.uuidString, "option": "A"])
            XCTAssertTrue(run.text.contains("nur_in_der_app"), run.text)
        }
    }

    // MARK: Per person

    func testEveryPersonReachesOnlyOwnProjectsAndRights() async throws {
        try await with { d in
            let t = d.w.t
            let secretCard = try await task(t, d.w.anna, d.w.hidden, "Überraschung")
            let secret = try await ask(t, d.w.anna, secretCard, "Torte?", ["ja", "nein"])
            let bensCard = try await task(t, d.w.ben, d.w.bens, "Dach decken")
            let bens = try await ask(t, d.w.ben, bensCard, "Ziegel?", ["rot", "grau"])
            let open = try await call(d, "was_ist_offen")
            XCTAssertFalse(open.text.contains("Torte") || open.text.contains("Ziegel"), open.text)
            for id in [secret, bens] {
                let r = try await call(d, "frage_beantworten", ["id": id.uuidString, "option": "A"])
                XCTAssertTrue(r.isError)
                XCTAssertTrue(r.text.contains("not_found"), r.text)
            }
            for card in [secretCard.id!.uuidString, bensCard.id!.uuidString, "Überraschung", "Dach"] {
                let r = try await call(d, "karte_stand", ["karte": card])
                XCTAssertTrue(r.isError, r.text)
            }
            let create = try await call(d, "karte_anlegen", ["projekt": "Bens Haus", "titel": "x"])
            XCTAssertTrue(create.isError)
            XCTAssertTrue(create.text.contains("Garten") && !create.text.contains("Geheim"), create.text)

            // Ben sees Anna's garden only as a reader: reading works, writing does not.
            try await ProjectGrant(projectID: d.w.garden.id!, principalType: "person", principalID: try d.w.ben.user.requireID(), role: .read).save(on: t.app.db)
            let c = try await connect(t, d.w.ben, projects: [d.w.garden])
            let ben = Dot(w: d.w, token: c.token)
            let seen = try await call(ben, "was_ist_offen")
            XCTAssertTrue(seen.text.contains("Welche Farbe?") && !seen.text.contains("Ziegel"), seen.text)
            for (tool, args) in [("frage_beantworten", ["id": d.w.question.uuidString, "option": "A"]),
                                 ("review_entscheiden", ["id": d.w.review.uuidString, "option": "A"]),
                                 ("karte_anlegen", ["projekt": "Garten", "titel": "x"])] {
                let r = try await call(ben, tool, args)
                XCTAssertTrue(r.isError, "\(tool): \(r.text)")
            }

            // A proposal belongs to the connection that made it.
            let p = try await call(d, "frage_beantworten", ["id": d.w.question.uuidString, "option": "A"])
            let stolen = try await call(ben, "ja_speichern", ["vorschlag": p.json["vorschlag"] as? String ?? "", "antwort_der_person": "ja"])
            XCTAssertTrue(stolen.text.contains("vorschlag_abgelaufen"), stolen.text)
        }
    }

    func testRightsAreCheckedAgainWhenSaving() async throws {
        try await with { d in
            let p = try await call(d, "frage_beantworten", ["id": d.w.question.uuidString, "option": "A"])
            // The project moves out of reach between proposal and yes.
            let grant = try await OAuthGrant.query(on: d.w.t.app.db).first()
            grant?.revoke(.person, now: Date())
            try await grant?.save(on: d.w.t.app.db)
            let r = try await rpc(d.w.t, d.token, "tools/call", ["name": "ja_speichern",
                "arguments": ["vorschlag": p.json["vorschlag"] as? String ?? "", "antwort_der_person": "ja"]])
            XCTAssertEqual(r.status, .unauthorized)
        }
    }

    // MARK: Log

    func testEveryCallIsLoggedAndOnlyThePersonReadsIt() async throws {
        try await with { d in
            _ = try await call(d, "was_ist_offen")
            _ = try await call(d, "karte_stand", ["karte": "gibt es nicht"])
            _ = try await rpc(d.w.t, d.token, "tools/call", ["name": "delete_task", "arguments": [String: Any]()])
            let p = try await call(d, "frage_beantworten", ["id": d.w.question.uuidString, "option": "A"])
            _ = try await call(d, "ja_speichern", ["vorschlag": p.json["vorschlag"] as? String ?? "", "antwort_der_person": "ja"])
            let found = try await OAuthGrant.query(on: d.w.t.app.db).first()
            let grant = try XCTUnwrap(found?.id)
            let path = "/oauth/grants/\(grant.uuidString)/calls"
            let mine = try await send(d.w.t, .GET, path, headers: ["Authorization": "Bearer \(d.w.anna.session)"])
            XCTAssertEqual(mine.status, .ok, mine.text)
            let rows = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(mine.text.utf8)) as? [[String: Any]])
            let lines = rows.map { "\($0["tool"] as? String ?? "") \($0["outcome"] as? String ?? "")" }.sorted()
            XCTAssertEqual(lines, ["delete_task unknown_tool", "frage_beantworten ok", "ja_speichern ok", "karte_stand not_found", "was_ist_offen ok"])
            let foreign = try await send(d.w.t, .GET, path, headers: ["Authorization": "Bearer \(d.w.ben.session)"])
            XCTAssertEqual(foreign.status, .notFound)
            let withToken = try await send(d.w.t, .GET, path, headers: ["Authorization": "Bearer \(d.token)"])
            XCTAssertNotEqual(withToken.status, .ok, "the Dot must not read its own log")
        }
    }

    func testCleanupDropsOldCallLogEntries() async throws {
        try await with { d in
            _ = try await call(d, "was_ist_offen")
            _ = try await call(d, "was_ist_offen")
            let db = d.w.t.app.db
            let old = try await DotCall.query(on: db).first()
            try await DotCall.query(on: db).filter(\.$id == old!.requireID()).set(\.$createdAt, to: Date().addingTimeInterval(-91 * 86_400)).update()
            _ = try await ExpiredCleanup().run(on: db)
            let left = try await DotCall.query(on: db).count()
            XCTAssertEqual(left, 1)
        }
    }
}
