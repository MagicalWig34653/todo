import Fluent
import XCTVapor
@testable import TodoKit

/// Card 8D7100AF: the decision stack (GET /v1/decision-stack, MCP get_decision_stack). Invented data only.
final class DecisionStackTests: XCTestCase {
    private struct World {
        let f: OAuthFixture
        let other: User
        let otherSession: String
        var db: any Database { f.test.app.db }
    }

    private func world() async throws -> World {
        let f = try await OAuthFixture.make()
        let db = f.test.app.db
        let other = User(displayName: "Other", isAdmin: false)
        try await other.save(on: db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: other.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
        return World(f: f, other: other, otherSession: session)
    }

    private func task(_ w: World, _ title: String, in project: Project? = nil, owner: User? = nil) async throws -> TodoTask {
        let owner = owner ?? w.f.user
        let t = TodoTask(ownerID: try owner.requireID(), projectID: try (project ?? w.f.project).requireID(), title: title)
        try await t.save(on: w.db)
        return t
    }

    private func question(_ w: World, _ task: TodoTask, _ prompt: String, options: [String] = [], at minutesAgo: Double = 0,
                          blocking: Bool = true, asker: UUID = UUID()) async throws -> TaskQuestion {
        let q = TaskQuestion()
        q.taskID = try task.requireID(); q.askedByType = .integration; q.askedByID = asker; q.askedByLabel = "agent-a"
        q.prompt = prompt; q.options = options; q.blocking = blocking; q.state = "open"; q.version = 1
        try await q.save(on: w.db)
        try await TaskQuestion.query(on: w.db).filter(\.$id == q.requireID()).set(\.$createdAt, to: Date().addingTimeInterval(-60 * minutesAgo)).update()
        return q
    }

    private func review(_ w: World, _ task: TodoTask, _ summary: String, at minutesAgo: Double = 0, reviewer: UUID? = nil,
                        asker: UUID = UUID()) async throws -> TaskReview {
        let r = TaskReview()
        r.taskID = try task.requireID(); r.state = "pending"; r.requestedByType = .integration; r.requestedByID = asker
        r.requestedByLabel = "agent-b"; r.summary = summary; r.reviewerID = reviewer; r.version = 1
        try await r.save(on: w.db)
        try await TaskReview.query(on: w.db).filter(\.$id == r.requireID()).set(\.$createdAt, to: Date().addingTimeInterval(-60 * minutesAgo)).update()
        return r
    }

    private func stack(_ w: World, _ query: String = "", as session: String? = nil) async throws -> (status: HTTPStatus, items: [[String: Any]], total: Int) {
        let r = try await w.f.test.json(.GET, "/v1/decision-stack" + query, token: session ?? w.f.session)
        return (r.status, r.body?["items"] as? [[String: Any]] ?? [], r.body?["total"] as? Int ?? -1)
    }

    /// Asks through the real endpoints, so the mark travels the way an agent sends it.
    private func ask(_ w: World, _ task: TodoTask, _ body: [String: Any]) async throws -> HTTPStatus {
        try await w.f.test.json(.POST, "/v1/tasks/\(try task.requireID())/questions", body, token: w.f.session).status
    }

    private func titles(_ items: [[String: Any]]) -> [String] { items.compactMap { $0["title"] as? String } }

    func testNewestFirstWithRecommendationWaitingAgentsAndTapOnly() async throws {
        let w = try await world()
        do {
            let anon = try await w.f.test.json(.GET, "/v1/decision-stack")
            XCTAssertEqual(anon.status, .unauthorized)
            let badID = try await stack(w, "?projectID=nope")
            XCTAssertEqual(badID.status, .badRequest)
            let empty = try await stack(w)
            XCTAssertEqual(empty.status, .ok)
            XCTAssertEqual(empty.total, 0)

            let shared = try await task(w, "Shared task")
            _ = try await question(w, shared, "Old but blocking?", options: ["Ja", "Nein"], at: 30)
            _ = try await review(w, shared, "Middle review", at: 20)
            _ = try await question(w, try await task(w, "Third"), "Soll ich den Ordner löschen?", options: ["Ja", "Nein"], at: 10)
            _ = try await question(w, try await task(w, "Fourth"), "Newest, not blocking", at: 1, blocking: false)

            let r = try await stack(w)
            XCTAssertEqual(titles(r.items), ["Newest, not blocking", "Soll ich den Ordner löschen?", "Middle review", "Old but blocking?"])
            XCTAssertEqual(r.total, 4)
            let old = r.items[3], delete = r.items[1], middle = r.items[2]
            XCTAssertTrue(old["recommendation"] is NSNull || old["recommendation"] == nil, "nobody recommended anything")
            XCTAssertEqual(old["options"] as? [String], ["Ja", "Nein"])
            XCTAssertEqual(old["tapOnly"] as? Bool, true, "not marked harmless")
            XCTAssertEqual(old["waitingAgents"] as? Int, 2, "a blocking question and a review of two agents on one task")
            XCTAssertEqual(delete["tapOnly"] as? Bool, true)
            XCTAssertEqual(r.items[0]["waitingAgents"] as? Int, 0)
            XCTAssertEqual(middle["kind"] as? String, "review")
            XCTAssertNotNil(middle["reviewID"])
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }

    func testTapOnlyWords() {
        for text in ["Ordner löschen?", "Jetzt hochladen?", "Upload the build?", "Das kostet 20 €", "Delete the branch?",
                     "Kosten von 5 EUR freigeben?", "Release veröffentlichen?", "Abonnement kaufen?", "Server deploy now?", "Push to TestFlight?"] {
            XCTAssertTrue(TapOnlyRule.applies(to: [text]), text)
        }
        for text in ["Welche Farbe?", "Europa oder Asien?", "About page: payload format?", "Ja", "Nein", "Soll die Liste kürzer werden?"] {
            XCTAssertFalse(TapOnlyRule.applies(to: [text]), text)
        }
    }

    func testRightsProjectFilterAndForeignProjects() async throws {
        let w = try await world()
        do {
            let foreign = Project(ownerID: try w.other.requireID(), parentID: nil, name: "Foreign")
            try await foreign.save(on: w.db)
            let sub = Project(ownerID: try w.f.user.requireID(), parentID: try w.f.project.requireID(), name: "Sub")
            try await sub.save(on: w.db)
            let second = Project(ownerID: try w.f.user.requireID(), parentID: nil, name: "Second")
            try await second.save(on: w.db)
            let secret = try await task(w, "Secret", in: foreign, owner: w.other)
            _ = try await question(w, secret, "Secret question", at: 4)
            _ = try await review(w, secret, "Secret review", at: 3)
            _ = try await question(w, try await task(w, "A"), "Own", at: 2)
            _ = try await question(w, try await task(w, "B", in: sub), "In sub", at: 1)
            _ = try await question(w, try await task(w, "C", in: second), "In second", at: 0)

            var mine = try await stack(w)
            XCTAssertEqual(titles(mine.items), ["In second", "In sub", "Own"])
            let scoped = try await stack(w, "?projectID=\(try w.f.project.requireID())")
            XCTAssertEqual(titles(scoped.items), ["In sub", "Own"])
            XCTAssertEqual(scoped.total, 2)
            let hidden = try await stack(w, "?projectID=\(try foreign.requireID())")
            XCTAssertEqual(hidden.status, .notFound)

            // A reader neither answers nor decides; "comment" answers, "edit" also decides.
            let grant = ProjectGrant(projectID: try foreign.requireID(), principalType: "person", principalID: try w.f.user.requireID(), role: .read)
            try await grant.save(on: w.db)
            mine = try await stack(w)
            XCTAssertFalse(titles(mine.items).contains { $0.hasPrefix("Secret") })
            grant.role = .comment; try await grant.save(on: w.db)
            mine = try await stack(w)
            XCTAssertTrue(titles(mine.items).contains("Secret question"))
            XCTAssertFalse(titles(mine.items).contains("Secret review"))
            grant.role = .edit; try await grant.save(on: w.db)
            mine = try await stack(w)
            XCTAssertTrue(titles(mine.items).contains("Secret review"))
            // A named reviewer keeps the review.
            try await TaskReview.query(on: w.db).set(\.$reviewerID, to: try w.other.requireID()).update()
            mine = try await stack(w)
            XCTAssertFalse(titles(mine.items).contains("Secret review"))
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }

    func testPicturesComeFromTheNamedFilesElseTheLatestBuildOfTheSameTask() async throws {
        let w = try await world()
        do {
            let t = try await task(w, "Screens")
            let elsewhere = try await task(w, "Elsewhere")
            func picture(_ task: TodoTask, _ build: String?, type: String = "image/png") async throws -> Attachment {
                let a = Attachment()
                a.taskID = try task.requireID(); a.ownerID = try w.f.user.requireID(); a.filename = "\(build ?? "file").png"; a.role = "result"
                a.mediaType = type; a.size = 3; a.checksum = "x"; a.status = "complete"; a.objectKey = UUID().uuidString
                try await a.save(on: w.db)
                if let build {
                    let art = BuildArtifact()
                    art.attachmentID = try a.requireID(); art.taskID = a.taskID; art.buildID = build; art.createdByType = .person; art.createdByID = a.ownerID
                    try await art.save(on: w.db)
                }
                return a
            }
            let shot = try await picture(t, "b1")
            _ = try await question(w, t, "With build?", at: 5)
            let named = try await picture(t, nil)
            let foreign = try await picture(elsewhere, nil)
            let review = try await review(w, t, "With named files", at: 1)
            review.attachmentIDs = [try foreign.requireID(), try named.requireID()]
            try await review.save(on: w.db)

            let items = try await stack(w).items
            func ids(_ item: [String: Any]) -> [String] { (item["images"] as? [[String: Any]] ?? []).compactMap { $0["attachmentID"] as? String } }
            XCTAssertEqual(ids(items[0]), [try named.requireID().uuidString], "only files of the own task")
            XCTAssertEqual(ids(items[1]), [try shot.requireID().uuidString])
            let url = ((items[1]["images"] as? [[String: Any]])?.first)?["previewURL"] as? String
            XCTAssertEqual(url, "/v1/attachments/\(try shot.requireID().uuidString)/preview")
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }

    func testMCPReturnsTheSameItemsWithinTheGrant() async throws {
        let w = try await world()
        do {
            let t = try await w.f.tokens(scope: "projects:read tasks:read tasks:write")
            let outside = Project(ownerID: try w.f.user.requireID(), parentID: nil, name: "Outside the grant")
            try await outside.save(on: w.db)
            _ = try await question(w, try await task(w, "A"), "Older", at: 5)
            _ = try await question(w, try await task(w, "B"), "Newer", at: 1)
            _ = try await question(w, try await task(w, "C", in: outside), "Not granted", at: 0)

            func call(_ arguments: [String: Any]) async throws -> [String: Any] {
                let r = try await w.f.rpc("tools/call", ["name": "get_decision_stack", "arguments": arguments], access: t.access)
                let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
                let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
                return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], text)
            }
            let all = try await call([:])
            XCTAssertEqual((all["items"] as? [[String: Any]])?.compactMap { $0["title"] as? String }, ["Newer", "Older"])
            XCTAssertEqual(all["total"] as? Int, 2)
            XCTAssertNotNil(all["hint"])
            let scoped = try await call(["projectID": try w.f.project.requireID().uuidString])
            XCTAssertEqual((scoped["currentProject"] as? [String: Any])?["name"] as? String, w.f.project.name)
            XCTAssertNil(scoped["hint"])
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }

    /// Finding B1: the four sentences the word list missed, unmarked and wrongly marked harmless.
    func testSwipeNeedsTheHarmlessMarkAndTheWordsStillVeto() async throws {
        let w = try await world()
        do {
            let risky = ["Das Werkzeug kostet 12 Dollar im Monat. Nehmen?", "Soll ich die Bilder heute hochzuladen versuchen?",
                         "Soll ich das Abo für den Dienst abschließen?", "Darf ich die alte Datenbank überschreiben?"]
            for (n, prompt) in risky.enumerated() {
                let unmarked = try await ask(w, try await task(w, "U\(n)"), ["prompt": prompt, "options": ["Ja", "Nein"]])
                XCTAssertEqual(unmarked, .created)
                let marked = try await ask(w, try await task(w, "M\(n)"), ["prompt": prompt + " (markiert)", "options": ["Ja", "Nein"], "harmless": true])
                XCTAssertEqual(marked, .created)
            }
            _ = try await ask(w, try await task(w, "Plain"), ["prompt": "Runde Ecken?", "options": ["Ja", "Nein"]])
            _ = try await ask(w, try await task(w, "Marked"), ["prompt": "Größere Schrift?", "options": ["Ja", "Nein"], "harmless": true, "recommendation": "Nein"])
            let bad = try await ask(w, try await task(w, "Bad"), ["prompt": "Farbe?", "options": ["Rot", "Blau"], "recommendation": "Grün"])
            XCTAssertEqual(bad, .unprocessableEntity)

            let items = try await stack(w).items
            func item(_ title: String) throws -> [String: Any] { try XCTUnwrap(items.first { $0["title"] as? String == title }, title) }
            for prompt in risky {
                let plain = try item(prompt), marked = try item(prompt + " (markiert)")
                XCTAssertEqual(plain["tapOnly"] as? Bool, true, prompt)
                XCTAssertEqual(marked["tapOnly"] as? Bool, true, prompt)
            }
            let plain = try item("Runde Ecken?"), marked = try item("Größere Schrift?")
            XCTAssertEqual(plain["tapOnly"] as? Bool, true)
            XCTAssertEqual(marked["tapOnly"] as? Bool, false)
            XCTAssertEqual(marked["recommendation"] as? String, "Nein")

            // A review is marked the same way, and asking again without the mark takes it away.
            let t = try await task(w, "Review")
            func request(_ summary: String, harmless: Bool?) async throws {
                var body: [String: Any] = ["summary": summary]
                if let harmless { body["harmless"] = harmless }
                let r = try await w.f.test.json(.POST, "/v1/tasks/\(try t.requireID())/review", body, token: w.f.session)
                XCTAssertTrue([.ok, .created].contains(r.status), String(describing: r.body))
            }
            try await request("Neue Startseite ansehen", harmless: true)
            let first = try await stack(w).items.first { $0["title"] as? String == "Neue Startseite ansehen" }
            XCTAssertEqual(first?["tapOnly"] as? Bool, false)
            try await request("Neue Startseite ansehen, zweite Fassung", harmless: nil)
            let second = try await stack(w).items.first { $0["title"] as? String == "Neue Startseite ansehen, zweite Fassung" }
            XCTAssertEqual(second?["tapOnly"] as? Bool, true)
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }

    /// Finding B12: requests decided with their own buttons show in the project stack; a connection sees only its own.
    func testRequestsOfTheProjectAndOfTheConnection() async throws {
        let w = try await world()
        do {
            let tokens = try await w.f.tokens(scope: "projects:read tasks:read tasks:write projects:write")
            let t = try await task(w, "Old card")
            let other = Project(ownerID: try w.f.user.requireID(), parentID: nil, name: "Other project")
            try await other.save(on: w.db)
            let elsewhere = try await task(w, "Elsewhere", in: other)
            func call(_ name: String, _ arguments: [String: Any]) async throws -> String {
                let r = try await w.f.rpc("tools/call", ["name": name, "arguments": arguments], access: tokens.access)
                let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
                return (result["content"] as? [[String: Any]])?.first?["text"] as? String ?? ""
            }
            _ = try await call("delete_task", ["taskID": try t.requireID().uuidString, "version": t.version])

            func requests(_ query: String) async throws -> [String: Any] {
                let r = try await w.f.test.json(.GET, "/v1/decision-stack" + query, token: w.f.session)
                XCTAssertEqual(r.status, .ok)
                return r.body ?? [:]
            }
            let scoped = try await requests("?projectID=\(try w.f.project.requireID())")
            XCTAssertEqual((scoped["confirmations"] as? [[String: Any]])?.count, 1)
            let elsewhereStack = try await requests("?projectID=\(try other.requireID())")
            XCTAssertEqual((elsewhereStack["confirmations"] as? [[String: Any]])?.count ?? 0, 0)
            XCTAssertNotNil(elsewhere.id)

            let own = try await call("get_decision_stack", [:])
            let parsed = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(own.utf8)) as? [String: Any])
            XCTAssertEqual((parsed["requests"] as? [[String: Any]])?.count, 1, own)

            // Another connection's request is the person's to see, not this connection's.
            let found = try await ActionRequest.query(on: w.db).first()
            let row = try XCTUnwrap(found)
            row.grantID = UUID(); try await row.save(on: w.db)
            let after = try await call("get_decision_stack", [:])
            let parsedAfter = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(after.utf8)) as? [String: Any])
            XCTAssertEqual((parsedAfter["requests"] as? [[String: Any]])?.count ?? 0, 0, after)
        } catch { await w.f.test.shutdown(); throw error }
        await w.f.test.shutdown()
    }
}
