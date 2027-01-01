import Fluent
import XCTVapor
@testable import TodoKit

/// Card E0F78191: every card has a mode (normal | fast | zerg). Only the holder of the agent quota (the oldest
/// administrator) may start or end Zerg, only as a person (never over MCP); there is one Zerg card at most.
final class TaskModeTests: XCTestCase {
    private struct Env {
        let f: OAuthFixture
        let first: String
        let second: String
        let access: String
        var db: any Database { f.test.app.db }
    }
    private struct Person { let session: String; let access: String }
    private struct Called { let isError: Bool; let text: String; let json: [String: Any]; let list: [[String: Any]] }

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            f.user.isAdmin = true
            try await f.user.save(on: f.test.app.db)
            var ids: [String] = []
            for title in ["First card", "Second card"] {
                let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: title)
                try await task.save(on: f.test.app.db)
                ids.append(try task.requireID().uuidString)
            }
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            try await body(Env(f: f, first: ids[0], second: ids[1], access: access))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    /// A second person with a role in the project.
    private func member(_ e: Env, role: ProjectRole) async throws -> Person {
        let user = User(displayName: "Member", isAdmin: true)
        try await user.save(on: e.db)
        let id = try user.requireID()
        try await ProjectGrant(projectID: e.f.project.requireID(), principalType: "person", principalID: id, role: role).save(on: e.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: id, tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: e.db)
        let own = OAuthFixture(test: e.f.test, user: user, session: session, project: e.f.project, other: e.f.other, clientID: e.f.clientID)
        return Person(session: session, access: try await own.tokens(scope: "projects:read tasks:read tasks:write").access)
    }

    private func put(_ e: Env, _ task: String, _ mode: String, session: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let r = try await e.f.test.json(.PUT, "/v1/tasks/\(task)/mode", ["mode": mode], token: session ?? e.f.session)
        return (r.status, r.body ?? [:])
    }

    private func read(_ e: Env, _ task: String, session: String? = nil) async throws -> [String: Any] {
        let r = try await e.f.test.json(.GET, "/v1/tasks/\(task)/mode", token: session ?? e.f.session)
        XCTAssertEqual(r.status, .ok)
        return r.body ?? [:]
    }

    private func call(_ e: Env, _ name: String, _ args: [String: Any], access: String? = nil) async throws -> Called {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: access ?? e.access)
        guard let result = r.body?["result"] as? [String: Any] else { return Called(isError: true, text: "\(r.body ?? [:])", json: [:], list: []) }
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let parsed = try? JSONSerialization.jsonObject(with: Data(text.utf8))
        return Called(isError: result["isError"] as? Bool ?? false, text: text,
                      json: parsed as? [String: Any] ?? [:], list: parsed as? [[String: Any]] ?? [])
    }

    func testEditorSetsFastAndReadOnlyMayNot() async throws {
        try await run { e in
            let editor = try await member(e, role: .edit)
            let viewer = try await member(e, role: .read)
            let set = try await put(e, e.first, "fast", session: editor.session)
            XCTAssertEqual(set.status, .ok, "\(set.body)")
            XCTAssertEqual(set.body["mode"] as? String, "fast")
            let refused = try await put(e, e.first, "normal", session: viewer.session)
            XCTAssertEqual(refused.status, .forbidden, "\(refused.body)")
            let seen = try await read(e, e.first, session: viewer.session)
            XCTAssertEqual(seen["mode"] as? String, "fast")
            XCTAssertEqual(seen["canChange"] as? Bool, false)
            XCTAssertEqual(seen["canZerg"] as? Bool, false)
        }
    }

    func testOnlyTheQuotaHolderStartsAndEndsZerg() async throws {
        try await run { e in
            let other = try await member(e, role: .manage)
            let refused = try await put(e, e.first, "zerg", session: other.session)
            XCTAssertEqual(refused.status, .forbidden, "\(refused.body)")
            XCTAssertEqual(refused.body["reason"] as? String, "zerg_holder_only")
            let started = try await put(e, e.first, "zerg")
            XCTAssertEqual(started.status, .ok, "\(started.body)")
            XCTAssertEqual(started.body["mode"] as? String, "zerg")
            XCTAssertEqual(started.body["canZerg"] as? Bool, true)
            for mode in ["normal", "fast"] {
                let ended = try await put(e, e.first, mode, session: other.session)
                XCTAssertEqual(ended.status, .forbidden, mode)
                XCTAssertEqual(ended.body["reason"] as? String, "zerg_holder_only")
            }
            let ended = try await put(e, e.first, "normal")
            XCTAssertEqual(ended.body["mode"] as? String, "normal", "\(ended.body)")
        }
    }

    func testMCPNeverStartsZergButReadsSetsAndEnds() async throws {
        try await run { e in
            let fast = try await call(e, "set_task_mode", ["id": e.first, "mode": "fast"])
            XCTAssertFalse(fast.isError, fast.text)
            XCTAssertEqual(fast.json["mode"] as? String, "fast")
            let refused = try await call(e, "set_task_mode", ["id": e.first, "mode": "zerg"])
            XCTAssertTrue(refused.isError)
            XCTAssertTrue(refused.text.contains("zerg_needs_person"), refused.text)
            _ = try await put(e, e.second, "zerg")
            let task = try await call(e, "get_task", ["id": e.second])
            XCTAssertEqual(task.json["mode"] as? String, "zerg", task.text)
            let queue = try await call(e, "get_task_modes", [:])
            XCTAssertEqual(queue.list.map { $0["mode"] as? String }, ["zerg", "fast"], queue.text)
            let ended = try await call(e, "set_task_mode", ["id": e.second, "mode": "normal"])
            XCTAssertFalse(ended.isError, ended.text)
            let after = try await call(e, "get_task", ["id": e.second])
            XCTAssertNil(after.json["mode"], after.text)
        }
    }

    func testStartingASecondZergMovesTheFirstToFast() async throws {
        try await run { e in
            let started = try await put(e, e.first, "zerg")
            XCTAssertNil(started.body["movedToFast"])
            // The person learns which card lost its place (acceptance finding 6).
            let moved = try await put(e, e.second, "zerg")
            XCTAssertEqual((moved.body["movedToFast"] as? [String: Any])?["title"] as? String, "First card")
            let first = try await read(e, e.first)
            let second = try await read(e, e.second)
            XCTAssertEqual(first["mode"] as? String, "fast")
            XCTAssertEqual(second["mode"] as? String, "zerg")
        }
    }

    func testReportShowsOnlyWhatWasReportedAndOnlyFromTheHolder() async throws {
        try await run { e in
            let early = try await call(e, "report_zerg", ["id": e.first, "agents": 3])
            XCTAssertTrue(early.text.contains("not_zerg"), early.text)
            _ = try await put(e, e.first, "zerg")
            let quiet = try await read(e, e.first)
            XCTAssertNil((quiet["zerg"] as? [String: Any])?["agents"], "\(quiet)")
            let other = try await member(e, role: .manage)
            let foreign = try await call(e, "report_zerg", ["id": e.first, "agents": 3], access: other.access)
            XCTAssertTrue(foreign.text.contains("zerg_holder_only"), foreign.text)
            let tooMany = try await call(e, "report_zerg", ["id": e.first, "agents": 11])
            XCTAssertTrue(tooMany.isError, tooMany.text)
            let empty = try await call(e, "report_zerg", ["id": e.first])
            XCTAssertTrue(empty.isError, empty.text)
            let reported = try await call(e, "report_zerg", ["id": e.first, "agents": 7, "quotaPercent": 12])
            XCTAssertFalse(reported.isError, reported.text)
            let shown = try await read(e, e.first)
            let zerg = try XCTUnwrap(shown["zerg"] as? [String: Any])
            XCTAssertEqual(zerg["agents"] as? Int, 7)
            XCTAssertEqual(zerg["quotaPercent"] as? Int, 12)
            XCTAssertNotNil(zerg["reportedAt"])
            // Ending forgets the numbers: a later Zerg starts without any.
            _ = try await put(e, e.first, "normal")
            _ = try await put(e, e.first, "zerg")
            let again = try await read(e, e.first)
            XCTAssertNil((again["zerg"] as? [String: Any])?["agents"], "\(again)")
        }
    }

    func testDoneAndDeletedCardsDoNotKeepTheirMode() async throws {
        try await run { e in
            _ = try await put(e, e.first, "zerg")
            let found = try await TodoTask.find(UUID(uuidString: e.first), on: e.db)
            let task = try XCTUnwrap(found)
            task.status = "done"
            try await task.save(on: e.db)
            let done = try await read(e, e.first)
            XCTAssertEqual(done["mode"] as? String, "normal")
            let refused = try await put(e, e.first, "fast")
            XCTAssertEqual(refused.status, .conflict, "\(refused.body)")
            // A deleted Zerg card must not come back as a second one.
            task.status = "open"
            try await task.save(on: e.db)
            _ = try await put(e, e.first, "zerg")
            let trashed = try await e.f.test.json(.DELETE, "/v1/tasks/\(e.first)", token: e.f.session)
            XCTAssertEqual(trashed.status, .noContent)
            _ = try await put(e, e.second, "zerg")
            let restored = try await e.f.test.json(.POST, "/v1/tasks/\(e.first)/restore", token: e.f.session)
            XCTAssertEqual(restored.status, .ok)
            let back = try await read(e, e.first)
            XCTAssertEqual(back["mode"] as? String, "fast")
        }
    }
}
