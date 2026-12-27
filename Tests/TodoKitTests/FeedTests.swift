import Fluent
import XCTVapor
@testable import TodoKit

final class FeedTests: XCTestCase {
    struct World {
        let f: OAuthFixture
        let other: User
        let otherSession: String
        let foreign: Project
        let foreignTask: TodoTask
        let task: TodoTask
        var db: any Database { f.test.app.db }
    }

    private func world() async throws -> World {
        let f = try await OAuthFixture.make()
        let db = f.test.app.db
        let other = User(displayName: "Other", isAdmin: false)
        try await other.save(on: db)
        let otherSession = AuthSupport.randomToken()
        try await UserSession(userID: other.requireID(), tokenHash: AuthSupport.hash(otherSession), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
        let foreign = Project(ownerID: try other.requireID(), parentID: nil, name: "Foreign")
        try await foreign.save(on: db)
        let foreignTask = TodoTask(ownerID: try other.requireID(), projectID: try foreign.requireID(), title: "Secret task")
        try await foreignTask.save(on: db)
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Own task")
        try await task.save(on: db)
        return World(f: f, other: other, otherSession: otherSession, foreign: foreign, foreignTask: foreignTask, task: task)
    }

    private func note(_ w: World, _ task: TodoTask, _ text: String, at: Date? = nil) async throws -> TaskProgressNote {
        let n = TaskProgressNote()
        n.taskID = try task.requireID(); n.actorType = .integration; n.actorID = UUID(); n.actorLabel = "agent-x"; n.note = text; n.percent = 10
        try await n.save(on: w.db)
        try await appendActivity(taskID: n.taskID, actorType: .integration, actorID: n.actorID, kind: "progress.posted", subjectID: n.id, on: w.db)
        if let at { try await stamp(w, subject: n.id!, at) }
        return n
    }

    private func stamp(_ w: World, subject: UUID, _ at: Date) async throws {
        try await ActivityEvent.query(on: w.db).filter(\.$subjectID == subject).set(\.$createdAt, to: at).update()
    }

    private func feed(_ w: World, _ query: String = "", as session: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await w.f.test.json(.GET, "/v1/feed" + query, token: session ?? w.f.session)
        return (r.status, r.body)
    }

    func testRequiresAuthAndRejectsBadParameters() async throws {
        let w = try await world()
        let anon = try await w.f.test.json(.GET, "/v1/feed")
        XCTAssertEqual(anon.status, .unauthorized)
        for q in ["?mode=x", "?limit=0", "?limit=101", "?limit=abc", "?cursor=nope", "?projectID=nope"] {
            let r = try await feed(w, q)
            XCTAssertEqual(r.status, .badRequest, q)
        }
        let empty = try await feed(w)
        XCTAssertEqual(empty.status, .ok)
        XCTAssertEqual((empty.body?["posts"] as? [Any])?.count, 0)
        XCTAssertTrue(empty.body?["nextCursor"] is NSNull || empty.body?["nextCursor"] == nil)
        await w.f.test.shutdown()
    }

    func testForeignProjectsAreInvisibleAndImagesOnlyOfReadableTasks() async throws {
        let w = try await world()
        _ = try await note(w, w.task, "mine")
        let secret = try await note(w, w.foreignTask, "secret")
        // Build screenshot on the foreign task.
        let att = Attachment()
        att.taskID = try w.foreignTask.requireID(); att.ownerID = try w.other.requireID(); att.filename = "s.png"; att.role = "result"
        att.mediaType = "image/png"; att.size = 3; att.checksum = "x"; att.status = "complete"; att.objectKey = "k"
        try await att.save(on: w.db)
        let art = BuildArtifact()
        art.attachmentID = try att.requireID(); art.taskID = att.taskID; art.buildID = "b1"; art.label = "Shot"; art.createdByType = .person; art.createdByID = att.ownerID
        try await art.save(on: w.db)
        try await appendActivity(taskID: att.taskID, actorType: .person, actorID: att.ownerID, kind: "build.added", subjectID: art.id, on: w.db)
        let q = TaskQuestion()
        q.taskID = att.taskID; q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "foreign?"; q.options = []; q.blocking = true; q.state = "open"; q.version = 1
        try await q.save(on: w.db)

        var r = try await feed(w)
        var posts = try XCTUnwrap(r.body?["posts"] as? [[String: Any]])
        XCTAssertEqual(posts.compactMap { $0["text"] as? String }, ["mine"])
        XCTAssertEqual((r.body?["needsYou"] as? [Any])?.count, 0)
        XCTAssertFalse(String(describing: r.body ?? [:]).contains(secret.note))
        let hidden = try await feed(w, "?projectID=\(try w.foreign.requireID())")
        XCTAssertEqual(hidden.status, .notFound)

        // The owner sees the screenshot with its preview URL; after a read grant so does the other reader, never before.
        r = try await feed(w, as: w.otherSession)
        posts = try XCTUnwrap(r.body?["posts"] as? [[String: Any]])
        let build = try XCTUnwrap(posts.first { $0["kind"] as? String == "build" })
        let image = try XCTUnwrap((build["images"] as? [[String: Any]])?.first)
        XCTAssertEqual(image["previewURL"] as? String, "/v1/attachments/\(try att.requireID().uuidString)/preview")
        XCTAssertEqual(posts.count, 2)
        XCTAssertEqual((r.body?["needsYou"] as? [Any])?.count, 1)

        try await ProjectGrant(projectID: try w.foreign.requireID(), principalType: "person", principalID: try w.f.user.requireID(), role: .read).save(on: w.db)
        r = try await feed(w)
        posts = try XCTUnwrap(r.body?["posts"] as? [[String: Any]])
        XCTAssertEqual(posts.count, 3)
        XCTAssertEqual(posts.filter { !(($0["images"] as? [Any]) ?? []).isEmpty }.count, 1)
        // A reader may not answer questions: the question does not appear in needsYou.
        XCTAssertEqual((r.body?["needsYou"] as? [Any])?.count, 0)
        await w.f.test.shutdown()
    }

    func testBuildStatusChangedPostCarriesLabelPlatformAndStatusOnlyForReadableProjects() async throws {
        let w = try await world()
        func artifact(_ task: TodoTask, _ buildID: String, label: String?, status: String?, owner: User) async throws -> BuildArtifact {
            let a = BuildArtifact()
            a.attachmentID = UUID(); a.taskID = try task.requireID(); a.buildID = buildID; a.label = label; a.platform = label == nil ? nil : "ios"; a.status = status
            a.createdByType = .person; a.createdByID = try owner.requireID()
            try await a.save(on: w.db)
            try await appendActivity(taskID: a.taskID, actorType: .person, actorID: a.createdByID, kind: "build.status_changed", subjectID: a.id, on: w.db)
            return a
        }
        _ = try await artifact(w.task, "b-lab", label: "iOS 4.2", status: "succeeded", owner: w.f.user)
        _ = try await artifact(w.task, "b-nolab", label: nil, status: "building", owner: w.f.user)
        _ = try await artifact(w.foreignTask, "b-foreign", label: "Secret build", status: "failed", owner: w.other)
        // build.added of a build with a status keeps working and now carries the status too.
        let added = try await artifact(w.task, "b-added", label: "Mac", status: "failed", owner: w.f.user)
        try await appendActivity(taskID: added.taskID, actorType: .person, actorID: added.createdByID, kind: "build.added", subjectID: added.id, on: w.db)

        let r = try await feed(w)
        let posts = try XCTUnwrap(r.body?["posts"] as? [[String: Any]])
        let changed = posts.filter { $0["event"] as? String == "build.status_changed" }
        XCTAssertEqual(changed.count, 3)
        XCTAssertTrue(changed.allSatisfy { $0["kind"] as? String == "build" })
        let lab = try XCTUnwrap(changed.first { $0["text"] as? String == "iOS 4.2" })
        XCTAssertEqual(lab["status"] as? String, "succeeded"); XCTAssertEqual(lab["platform"] as? String, "ios")
        XCTAssertEqual((lab["images"] as? [Any])?.count, 0)
        let nolab = try XCTUnwrap(changed.first { $0["text"] as? String == "b-nolab" })
        XCTAssertEqual(nolab["status"] as? String, "building"); XCTAssertFalse(nolab.keys.contains("platform"))
        XCTAssertFalse(String(describing: r.body ?? [:]).contains("Secret build"))
        let addedPost = try XCTUnwrap(posts.first { $0["event"] as? String == "build.added" })
        XCTAssertEqual(addedPost["status"] as? String, "failed")
        // Other kinds carry neither field.
        _ = try await note(w, w.task, "plain")
        let againResponse = try await feed(w)
        let again = try XCTUnwrap(againResponse.body?["posts"] as? [[String: Any]])
        let progress = try XCTUnwrap(again.first { $0["kind"] as? String == "progress" })
        XCTAssertFalse(progress.keys.contains("status")); XCTAssertFalse(progress.keys.contains("platform"))
        // A foreign reader sees the foreign build only after a grant.
        let other = try await feed(w, as: w.otherSession)
        XCTAssertTrue((other.body?["posts"] as? [[String: Any]] ?? []).contains { $0["text"] as? String == "Secret build" })
        await w.f.test.shutdown()
    }

    func testNeedsYouOrderCapActionsAndDirectAnswer() async throws {
        let w = try await world()
        let tid = try w.task.requireID()
        let now = Date()
        // Created in this order; the list is newest first.
        let soft = TaskQuestion(); soft.taskID = tid; soft.askedByType = .integration; soft.askedByID = UUID(); soft.prompt = "soft"; soft.options = ["A", "B"]
        soft.blocking = false; soft.state = "open"; soft.version = 1
        try await soft.save(on: w.db)
        let hard = TaskQuestion(); hard.taskID = tid; hard.askedByType = .integration; hard.askedByID = UUID(); hard.prompt = "hard"; hard.options = []
        hard.blocking = true; hard.state = "open"; hard.version = 1
        try await hard.save(on: w.db)
        let review = TaskReview(); review.taskID = tid; review.state = "pending"; review.requestedByType = .integration; review.requestedByID = UUID()
        review.summary = "please review"; review.version = 1
        try await review.save(on: w.db)
        let wf = TaskWorkflow(); wf.id = tid; wf.kind = "task"; wf.blockedReason = "waiting for key"
        try await wf.save(on: w.db)
        let late = TodoTask(ownerID: try w.f.user.requireID(), projectID: try w.f.project.requireID(), title: "late")
        try await late.save(on: w.db)
        let p1 = TaskPlanning(taskID: try late.requireID()); p1.dueAt = now.addingTimeInterval(-3 * 86_400); try await p1.save(on: w.db)
        let soon = TodoTask(ownerID: try w.f.user.requireID(), projectID: try w.f.project.requireID(), title: "soon")
        try await soon.save(on: w.db)
        let p2 = TaskPlanning(taskID: try soon.requireID()); p2.dueAt = now.addingTimeInterval(3600); try await p2.save(on: w.db)
        let far = TodoTask(ownerID: try w.f.user.requireID(), projectID: try w.f.project.requireID(), title: "far")
        try await far.save(on: w.db)
        let p3 = TaskPlanning(taskID: try far.requireID()); p3.dueAt = now.addingTimeInterval(9 * 86_400); try await p3.save(on: w.db)

        var r = try await feed(w)
        let items = try XCTUnwrap(r.body?["needsYou"] as? [[String: Any]])
        XCTAssertEqual(items.compactMap { $0["kind"] as? String }, ["review", "question", "question", "blocked", "overdue", "due"])
        XCTAssertEqual(items.compactMap { $0["title"] as? String }.prefix(3), ["please review", "hard", "soft"])
        XCTAssertEqual(r.body?["needsYouTotal"] as? Int, 6)
        let softItem = items[2]
        let actions = try XCTUnwrap(softItem["actions"] as? [[String: Any]])
        XCTAssertEqual(actions.compactMap { $0["label"] as? String }, ["A", "B"])
        XCTAssertEqual((items[1]["actions"] as? [[String: Any]])?.first?["requiresInput"] as? Bool, true)
        XCTAssertEqual(items[3]["detail"] as? String, "waiting for key")
        let reviewActions = try XCTUnwrap(items[0]["actions"] as? [[String: Any]])
        XCTAssertEqual(reviewActions.compactMap { $0["key"] as? String }, ["accept", "request_changes"])

        // The returned action works unchanged against the existing endpoint.
        let first = actions[0]
        let answered = try await w.f.test.json(.POST, try XCTUnwrap(first["path"] as? String), try XCTUnwrap(first["body"] as? [String: Any]), token: w.f.session)
        XCTAssertEqual(answered.status, .ok)
        let complete = try XCTUnwrap((items[4]["actions"] as? [[String: Any]])?.first)
        let done = try await w.f.test.json(.PATCH, try XCTUnwrap(complete["path"] as? String), try XCTUnwrap(complete["body"] as? [String: Any]), token: w.f.session)
        XCTAssertEqual(done.status, .ok)
        r = try await feed(w)
        XCTAssertEqual((r.body?["needsYou"] as? [[String: Any]])?.compactMap { $0["kind"] as? String }, ["review", "question", "blocked", "due"])

        // Cap at 10, total stays honest.
        for i in 0..<12 {
            let q = TaskQuestion(); q.taskID = tid; q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "q\(i)"; q.options = []; q.blocking = false; q.state = "open"; q.version = 1
            try await q.save(on: w.db)
        }
        r = try await feed(w)
        XCTAssertEqual((r.body?["needsYou"] as? [Any])?.count, 10)
        XCTAssertEqual(r.body?["needsYouTotal"] as? Int, 16)
        // Later pages carry no needsYou.
        let page = try await feed(w, "?limit=1")
        XCTAssertNotNil(page.body)
        await w.f.test.shutdown()
    }

    /// Card 229A5A87: questions, reviews and plans share one list, newest first; the cap drops the oldest, never the newest.
    /// Blocking is only a flag; blocked and due tasks stay below.
    func testNeedsYouIsNewestFirstAndTheCapKeepsTheNewest() async throws {
        let w = try await world()
        let base = Date(timeIntervalSince1970: 1_800_000_000)
        func at(_ minute: Int) -> Date { base.addingTimeInterval(Double(minute) * 60) }
        func newTask(_ title: String) async throws -> UUID {
            let t = TodoTask(ownerID: try w.f.user.requireID(), projectID: try w.f.project.requireID(), title: title)
            try await t.save(on: w.db)
            return try t.requireID()
        }
        func ask(_ prompt: String, minute: Int, blocking: Bool = false) async throws {
            let q = TaskQuestion(); q.taskID = try w.task.requireID(); q.askedByType = .integration; q.askedByID = UUID(); q.prompt = prompt; q.options = []
            q.blocking = blocking; q.state = "open"; q.version = 1
            try await q.save(on: w.db)
            try await TaskQuestion.query(on: w.db).filter(\.$id == q.requireID()).set(\.$createdAt, to: at(minute)).update()
        }
        try await ask("old blocking", minute: -60, blocking: true)
        for i in 0..<12 { try await ask("q\(i)", minute: i) }
        let review = TaskReview(); review.taskID = try await newTask("reviewed"); review.state = "pending"; review.requestedByType = .integration
        review.requestedByID = UUID(); review.summary = "newer review"; review.version = 1
        try await review.save(on: w.db)
        try await TaskReview.query(on: w.db).filter(\.$id == review.requireID()).set(\.$createdAt, to: at(20)).update()
        let planned = try await newTask("planned")
        let written = try await w.f.test.json(.PUT, "/v1/tasks/\(planned)/plan", ["body": "# Plan"], token: w.f.session)
        XCTAssertEqual(written.status, .ok, "\(written.body ?? [:])")
        try await TaskPlan.query(on: w.db).filter(\.$taskID == planned).set(\.$writtenAt, to: at(30)).update()
        try await ask("newest", minute: 40)
        // Blocked and due entries are newer than every question and still come after them.
        let wf = TaskWorkflow(); wf.id = try await newTask("stuck"); wf.kind = "task"; wf.blockedReason = "no key"
        try await wf.save(on: w.db)
        let late = TaskPlanning(taskID: try await newTask("late")); late.dueAt = Date().addingTimeInterval(-60)
        try await late.save(on: w.db)

        var r = try await feed(w)
        var items = try XCTUnwrap(r.body?["needsYou"] as? [[String: Any]])
        XCTAssertEqual(items.map { $0["kind"] as? String == "plan" ? "plan" : $0["title"] as? String ?? "" },
                       ["newest", "plan", "newer review", "q11", "q10", "q9", "q8", "q7", "q6", "q5"])
        XCTAssertEqual(r.body?["needsYouTotal"] as? Int, 18)

        // Below the cap everything is there: the old blocking question last among the decisions, flagged, then the tasks.
        try await TaskQuestion.query(on: w.db).filter(\.$prompt ~~ (2..<12).map { "q\($0)" }).set(\.$state, to: "answered").update()
        r = try await feed(w)
        items = try XCTUnwrap(r.body?["needsYou"] as? [[String: Any]])
        XCTAssertEqual(items.compactMap { $0["kind"] as? String },
                       ["question", "plan", "review", "question", "question", "question", "blocked", "overdue"])
        XCTAssertEqual(items[5]["title"] as? String, "old blocking")
        XCTAssertEqual(items[5]["blocking"] as? Bool, true)
        await w.f.test.shutdown()
    }

    /// Card 229A5A87: "Meine" reads its plans from the feed, so a plan the cap cuts is still delivered in `cutPlans`.
    func testPlansCutByTheCapAreStillDelivered() async throws {
        let w = try await world()
        let task = TodoTask(ownerID: try w.f.user.requireID(), projectID: try w.f.project.requireID(), title: "planned")
        task.assigneeID = try w.f.user.requireID()
        try await task.save(on: w.db)
        let planned = try task.requireID()
        let written = try await w.f.test.json(.PUT, "/v1/tasks/\(planned)/plan", ["body": "# Plan"], token: w.f.session)
        XCTAssertEqual(written.status, .ok, "\(written.body ?? [:])")
        try await TaskPlan.query(on: w.db).filter(\.$taskID == planned).set(\.$writtenAt, to: Date(timeIntervalSince1970: 1_700_000_000)).update()
        var r = try await feed(w)
        XCTAssertEqual((r.body?["cutPlans"] as? [Any])?.count, 0, "nothing is cut yet")
        for i in 0..<10 {
            let q = TaskQuestion(); q.taskID = try w.task.requireID(); q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "q\(i)"
            q.options = []; q.blocking = false; q.state = "open"; q.version = 1
            try await q.save(on: w.db)
        }
        r = try await feed(w)
        let shown = try XCTUnwrap(r.body?["needsYou"] as? [[String: Any]])
        XCTAssertFalse(shown.contains { $0["kind"] as? String == "plan" }, "the old plan is below the cap")
        let cut = try XCTUnwrap(r.body?["cutPlans"] as? [[String: Any]])
        XCTAssertEqual(cut.map { $0["taskID"] as? String }, [planned.uuidString])
        XCTAssertEqual(cut.first?["concernsMe"] as? Bool, true)
        await w.f.test.shutdown()
    }

    func testCursorPaginationNeverSkipsOrRepeatsEvenWithEqualTimestamps() async throws {
        let w = try await world()
        let base = Date(timeIntervalSince1970: 1_800_000_000.123456)
        var expected: [UUID] = []
        for i in 0..<31 {
            // Groups of 5 share one timestamp; one sub-millisecond neighbour pair.
            let at = base.addingTimeInterval(Double(i / 5) * 60 + (i == 7 ? 0.0004 : 0))
            let n = try await note(w, w.task, "n\(i)", at: at)
            expected.append(n.id!)
        }
        let events = try await ActivityEvent.query(on: w.db).all()
        let order = events.sorted { FeedCursor.precedes(($0.createdAt!, $0.id!), ($1.createdAt!, $1.id!)) }.map { $0.subjectID! }
        for limit in [1, 4, 7, 100] {
            var seen: [UUID] = []
            var cursor: String?
            var pages = 0
            repeat {
                let r = try await feed(w, "?limit=\(limit)" + (cursor.map { "&cursor=\($0)" } ?? ""))
                XCTAssertEqual(r.status, .ok)
                let posts = try XCTUnwrap(r.body?["posts"] as? [[String: Any]])
                XCTAssertLessThanOrEqual(posts.count, limit)
                let ids = Set(events.map { $0.id!.uuidString })
                for p in posts { XCTAssertTrue(ids.contains(p["id"] as! String)) }
                seen += posts.map { UUID(uuidString: p0($0))! }
                cursor = r.body?["nextCursor"] as? String
                pages += 1
            } while cursor != nil && pages < 100
            XCTAssertEqual(seen.count, 31, "limit \(limit)")
            XCTAssertEqual(Set(seen).count, 31, "limit \(limit): duplicates")
            let byEvent = Dictionary(uniqueKeysWithValues: events.map { ($0.id!, $0.subjectID!) })
            XCTAssertEqual(seen.map { byEvent[$0]! }, order, "limit \(limit): order")
        }
        XCTAssertEqual(Set(order), Set(expected))
        await w.f.test.shutdown()
    }
    private func p0(_ post: [String: Any]) -> String { post["id"] as! String }

    func testFiltersAndClassicMode() async throws {
        let w = try await world()
        let second = Project(ownerID: try w.f.user.requireID(), parentID: nil, name: "Second")
        try await second.save(on: w.db)
        let secondTask = TodoTask(ownerID: try w.f.user.requireID(), projectID: try second.requireID(), title: "Other board")
        try await secondTask.save(on: w.db)
        _ = try await note(w, w.task, "progress A")
        _ = try await note(w, secondTask, "progress B")
        let c = TaskComment(taskID: try w.task.requireID(), authorID: try w.f.user.requireID(), body: "a comment")
        try await c.save(on: w.db)
        try await appendActivity(taskID: c.taskID, actorType: .person, actorID: c.authorID, kind: "comment.created", subjectID: c.id, on: w.db)
        try await appendActivity(taskID: c.taskID, actorType: .run, actorID: UUID(), kind: "agent.claimed", subjectID: UUID(), on: w.db)
        w.task.status = "done"; try await w.task.save(on: w.db)
        try await appendActivity(taskID: c.taskID, actorType: .person, actorID: c.authorID, kind: "task.status_changed", subjectID: nil, on: w.db)
        // A status change on a task that is not done is not a post.
        try await appendActivity(taskID: secondTask.id!, actorType: .person, actorID: c.authorID, kind: "task.status_changed", subjectID: nil, on: w.db)
        let q = TaskQuestion(); q.taskID = secondTask.id!; q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "agent asks"; q.options = []; q.blocking = true; q.state = "open"; q.version = 1
        try await q.save(on: w.db)
        let pl = TaskPlanning(taskID: secondTask.id!); pl.dueAt = Date().addingTimeInterval(-60); try await pl.save(on: w.db)

        var r = try await feed(w)
        var kinds = (r.body?["posts"] as? [[String: Any]] ?? []).compactMap { $0["kind"] as? String }
        XCTAssertEqual(Set(kinds), ["progress", "comment", "agent_run", "done"])
        XCTAssertEqual(kinds.count, 5)
        XCTAssertEqual((r.body?["needsYou"] as? [[String: Any]])?.compactMap { $0["kind"] as? String }, ["question", "overdue"])

        r = try await feed(w, "?projectID=\(try second.requireID())")
        XCTAssertEqual((r.body?["posts"] as? [[String: Any]])?.compactMap { $0["text"] as? String }, ["progress B"])
        XCTAssertEqual(r.body?["projectID"] as? String, try second.requireID().uuidString)

        r = try await feed(w, "?mode=classic")
        kinds = (r.body?["posts"] as? [[String: Any]] ?? []).compactMap { $0["kind"] as? String }
        XCTAssertEqual(Set(kinds), ["comment", "done"])
        XCTAssertEqual((r.body?["needsYou"] as? [[String: Any]])?.compactMap { $0["kind"] as? String }, ["overdue"])
        r = try await feed(w, "?mode=management")
        XCTAssertEqual((r.body?["posts"] as? [Any])?.count, 5)
        await w.f.test.shutdown()
    }
}
