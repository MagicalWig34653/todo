import Fluent
import XCTVapor
@testable import TodoKit

/// Machine view (card 4DB2D02B, docs/MACHINES.md): devices report over MCP, the PWA and agents read the same answer.
final class MachinesTests: XCTestCase {
    private static let writeScope = "projects:read tasks:read tasks:write machines:write"

    private struct Called { let isError: Bool; let text: String; let json: [String: Any]? }
    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> Called {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, text: text,
                      json: (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }
    private func fixture(_ scope: String = writeScope, _ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: scope); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
    private func view(_ f: OAuthFixture) async throws -> [String: Any] {
        let r = try await f.test.json(.GET, "/v1/machines", token: f.session)
        XCTAssertEqual(r.status, .ok, String(describing: r.body))
        return try XCTUnwrap(r.body)
    }
    private func machines(_ body: [String: Any]?) throws -> [[String: Any]] {
        try XCTUnwrap(body?["machines"] as? [[String: Any]], String(describing: body))
    }
    private func machine(_ body: [String: Any]?, _ key: String) throws -> [String: Any] {
        try XCTUnwrap(try machines(body).first { $0["key"] as? String == key }, "no machine \(key)")
    }
    private func backdate(_ f: OAuthFixture, seconds: TimeInterval) async throws {
        for row in try await MachineReport.query(on: f.test.app.db).all() {
            row.updatedAt = row.updatedAt.addingTimeInterval(-seconds); try await row.save(on: f.test.app.db)
        }
    }
    private let sample: [String: Any] = ["key": "vm133", "cpuPercent": 18, "memoryUsedGB": 2, "memoryTotalGB": 5,
                                         "diskFreeGB": 9, "diskTotalGB": 100, "capabilities": ["docker", "swift"]]

    func testToolsNeedTheirOwnWriteScope() {
        XCTAssertEqual(MCPController.tools.first { $0.name == "report_machines" }?.scope, "machines:write")
        XCTAssertEqual(MCPController.tools.first { $0.name == "get_machines" }?.scope, "tasks:read")
        XCTAssertTrue(OAuthController.scopes.contains("machines:write"))
        XCTAssertTrue(ConsentPage.catalog.contains { $0.scope == "machines:write" })
    }

    func testNothingUntilTheOrchestratorReportsThenFourUnknownMachines() async throws {
        try await fixture { f, access in
            let before = try await view(f)
            XCTAssertEqual(try machines(before).count, 0)
            let seats = try await call(f, "report_seats", ["seats": []], access)
            XCTAssertFalse(seats.isError, seats.text)
            let after = try await view(f)
            let list = try machines(after)
            XCTAssertEqual(list.map { $0["name"] as? String }, ["Mac", "GitHub", "VM132", "VM133"])
            for m in list {
                XCTAssertNil(m["reportedAt"])
                XCTAssertNil(m["cpuPercent"])
                XCTAssertNil(m["diskFreeGB"])
            }
        }
    }

    func testReportedValuesReachThePersonAndAgents() async throws {
        try await fixture { f, access in
            let saved = try await call(f, "report_machines", ["machines": [sample, ["key": "github", "slotsUsed": 5, "slotsTotal": 40]]], access)
            XCTAssertFalse(saved.isError, saved.text)
            let read = try await call(f, "get_machines", [:], access)
            for body in [try await view(f), try XCTUnwrap(read.json)] {
                let vm = try machine(body, "vm133")
                XCTAssertEqual(vm["cpuPercent"] as? Double, 18)
                XCTAssertEqual(vm["memoryTotalGB"] as? Double, 5)
                XCTAssertEqual(vm["diskFreeGB"] as? Double, 9)
                XCTAssertEqual(vm["capabilities"] as? [String], ["docker", "swift"])
                XCTAssertEqual(vm["warning"] as? String, "disk_low")
                XCTAssertEqual(vm["stale"] as? Bool, false)
                XCTAssertEqual(try machine(body, "github")["slotsTotal"] as? Int, 40)
                XCTAssertNil(try machine(body, "vm132")["cpuPercent"])
            }
        }
    }

    func testOldValuesBecomeUnknownAgain() async throws {
        try await fixture { f, access in
            _ = try await call(f, "report_machines", ["machines": [sample]], access)
            try await backdate(f, seconds: 16 * 60)
            let body = try await view(f)
            let vm = try machine(body, "vm133")
            XCTAssertEqual(vm["stale"] as? Bool, true)
            XCTAssertNotNil(vm["reportedAt"])
            XCTAssertNil(vm["cpuPercent"])
            XCTAssertNil(vm["warning"])
        }
    }

    func testOnlyAConnectionWithTheScopeMayWrite() async throws {
        try await fixture("projects:read tasks:read tasks:write") { f, access in
            let refused = try await call(f, "report_machines", ["machines": [sample]], access)
            XCTAssertTrue(refused.isError)
            XCTAssertEqual(refused.text, "insufficient_scope")
            let session = try await f.test.json(.PUT, "/v1/machines", ["machines": [sample]], token: f.session)
            XCTAssertNotEqual(session.status, .ok, "no write path through the browser session")
            let count = try await MachineReport.query(on: f.test.app.db).count()
            XCTAssertEqual(count, 0)
        }
    }

    func testAnotherAccountSeesNothing() async throws {
        try await fixture { f, access in
            _ = try await call(f, "report_machines", ["machines": [sample]], access)
            let other = User(displayName: "Other", isAdmin: true)
            try await other.save(on: f.test.app.db)
            let session = AuthSupport.randomToken()
            try await UserSession(userID: other.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
            let r = try await f.test.json(.GET, "/v1/machines", token: session)
            XCTAssertEqual(try machines(r.body).count, 0)
        }
    }

    func testUnreadableReportsWriteNothing() async throws {
        try await fixture { f, access in
            let bad: [[String: Any]] = [
                [:], ["machines": []], ["machines": [["name": "no key"]]], ["machines": [["key": "Bad Key"]]],
                ["machines": [["key": "a\n"]]], ["machines": [["key": "a", "cpuPercent": 101]]], ["machines": [["key": "a", "diskFreeGB": -1]]],
                ["machines": [["key": "a", "password": "x"]]], ["machines": [["key": "a"], ["key": "a"]]],
                ["machines": [sample, ["key": "a", "kind": "toaster"]]],
            ]
            for args in bad {
                let r = try await call(f, "report_machines", args, access)
                XCTAssertTrue(r.isError, "\(args)")
            }
            let count = try await MachineReport.query(on: f.test.app.db).count()
            XCTAssertEqual(count, 0)
        }
    }

    func testRateLimitPerMachineAndRemove() async throws {
        try await fixture { f, access in
            _ = try await call(f, "report_machines", ["machines": [["key": "a"]]], access)
            let again = try await call(f, "report_machines", ["machines": [["key": "a"]]], access)
            XCTAssertTrue(again.isError)
            XCTAssertEqual(again.text, "rate_limited")
            let other = try await call(f, "report_machines", ["machines": [["key": "b"]]], access)
            XCTAssertFalse(other.isError, other.text)
            let removed = try await call(f, "report_machines", ["remove": ["a"]], access)
            XCTAssertFalse(removed.isError, removed.text)
            XCTAssertNil(try machines(removed.json).first { $0["key"] as? String == "a" })
        }
    }

    func testAReportOnlyConnectionGetsNoReadingBack() async throws {
        try await fixture("projects:read machines:write") { f, access in
            let written = try await call(f, "report_machines", ["machines": [sample]], access)
            XCTAssertFalse(written.isError, written.text)
            XCTAssertNil(written.json?["machines"])
            XCTAssertNil(written.json?["doneToday"])
            XCTAssertEqual(written.json?["written"] as? [String], ["vm133"])
        }
    }

    func testParallelReportsKeepTheMachineLimit() async throws {
        try await fixture { f, _ in
            let found = try await User.query(on: f.test.app.db).first()
            let user = try XCTUnwrap(found)
            let db = f.test.app.db
            await withTaskGroup(of: Void.self) { group in
                for i in 0..<30 {
                    group.addTask {
                        let report = JSONValue.object(["machines": .array([.object(["key": .string("box-\(i)")])])])
                        _ = try? await MachineService(user: user, db: db).report(report)
                    }
                }
            }
            let count = try await MachineReport.query(on: db).count()
            XCTAssertLessThanOrEqual(count, MachineService.maxMachines)
        }
    }

    func testDoneTodayCountsFinishedTasks() async throws {
        try await fixture { f, access in
            let done = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Done", status: "done")
            let open = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Open")
            try await done.save(on: f.test.app.db); try await open.save(on: f.test.app.db)
            let body = try await view(f)
            XCTAssertEqual(body["doneToday"] as? Int, 1)
            let later = try await f.test.json(.GET, "/v1/machines?since=2999-01-01T00:00:00Z", token: f.session)
            XCTAssertEqual(later.body?["doneToday"] as? Int, 0)
        }
    }

    func testSeatsCarryTheMachine() async throws {
        try await fixture { f, access in
            let r = try await call(f, "report_seats", [
                "seats": [["id": "claude-1", "kind": "claude", "state": "running", "machine": "vm132"],
                          ["id": "claude-2", "kind": "claude", "state": "running", "machine": "Not A Key"]],
                "queue": [["id": "q1", "type": "rechenlauf", "machine": "github"]],
            ], access)
            XCTAssertFalse(r.isError, r.text)
            let got = try await f.test.json(.GET, "/v1/seats", token: f.session)
            let snap = try XCTUnwrap(got.body?["snapshot"] as? [String: Any])
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats[0]["machine"] as? String, "vm132")
            XCTAssertNil(seats[1]["machine"])
            XCTAssertEqual((snap["queue"] as? [[String: Any]])?.first?["machine"] as? String, "github")
        }
    }
}
