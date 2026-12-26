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
            XCTAssertEqual(old["recommendation"] as? String, "Ja")
            XCTAssertEqual(old["options"] as? [String], ["Ja", "Nein"])
            XCTAssertEqual(old["tapOnly"] as? Bool, false)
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
}
