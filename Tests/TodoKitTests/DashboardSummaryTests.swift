import Fluent
import Vapor
import XCTest
@testable import TodoKit

/// `summary.dashboard` of the command center (card 6D4BB1C9): numbers of the overview widgets, same answer for REST and MCP.
final class DashboardSummaryTests: XCTestCase {
    private static let scopes = "projects:read tasks:read tasks:write"

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], access: String) async throws -> [String: Any] {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        XCTAssertNotEqual(result["isError"] as? Bool, true, text)
        return (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any] ?? [:]
    }

    private func dashboard(_ body: [String: Any]?) -> [String: Any]? {
        (body?["summary"] as? [String: Any])?["dashboard"] as? [String: Any]
    }

    private func day(_ offset: Int) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withFullDate]
        return formatter.string(from: Date().addingTimeInterval(Double(offset) * 86_400))
    }

    func testDashboardCountsVisibleWorkAndMatchesOverMCP() async throws {
        let f = try await OAuthFixture.make()
        do {
            let pid = try f.project.requireID().uuidString
            let token = try await f.tokens(scope: Self.scopes).access
            // A due time late in the day keeps "Today" from counting as overdue while the test runs.
            func create(_ title: String, due: Int? = nil, at time: String? = nil) async throws -> String {
                let task = try await call(f, "create_task", ["projectID": pid, "title": title], access: token)
                let id = try XCTUnwrap(task["id"] as? String)
                if let due {
                    var planning: [String: Any] = ["taskID": id, "dueDate": day(due)]
                    if let time { planning["dueTime"] = time }
                    _ = try await call(f, "update_task_planning", planning, access: token)
                }
                return id
            }
            let late = try await create("Late", due: -3)
            _ = try await create("Today", due: 0, at: "23:59")
            _ = try await create("Far", due: 30)
            _ = try await create("No date")
            let finished = try await create("Finished", due: -5)
            let stored = try await TodoTask.find(UUID(uuidString: finished), on: f.test.app.db)
            let version = try XCTUnwrap(stored).version
            _ = try await call(f, "update_task", ["id": finished, "version": version, "status": "done"], access: token)
            _ = try await call(f, "claim_task", ["taskID": late, "agentName": "agent-a"], access: token)
            let milestone = try await call(f, "create_milestone", ["projectID": pid, "title": "Beta", "dueDate": day(10)], access: token)
            let milestoneID = try XCTUnwrap(milestone["id"] as? String)
            _ = try await call(f, "assign_milestone", ["taskID": late, "milestoneID": milestoneID], access: token)
            _ = try await call(f, "assign_milestone", ["taskID": finished, "milestoneID": milestoneID], access: token)
            // Invisible to the connection: the second project is outside the grant.
            try await TodoTask(ownerID: try f.user.requireID(), projectID: try f.other.requireID(), title: "Secret", details: "").save(on: f.test.app.db)

            let without = try await f.test.json(.GET, "/v1/command-center", token: f.session)
            XCTAssertNil(dashboard(without.body), "opt-in only")

            let rest = try await f.test.json(.GET, "/v1/command-center?dashboard=true&timeZone=UTC", token: f.session)
            let own = try XCTUnwrap(dashboard(rest.body))
            XCTAssertEqual(own["open"] as? Int, 5, "the person also sees the second project")
            XCTAssertEqual((own["projects"] as? [[String: Any]])?.count, 2)

            let mcp = try await call(f, "get_command_center", ["dashboard": true, "timeZone": "UTC", "scope": "account"], access: token)
            let data = try XCTUnwrap(dashboard(mcp))
            XCTAssertEqual(data["open"] as? Int, 4)
            let history = try XCTUnwrap(data["donePerDay"] as? [Int])
            XCTAssertEqual(history.count, 365)
            XCTAssertEqual(history.last, 1, "finished today")
            XCTAssertEqual(history.reduce(0, +), 1)
            let lateHistory = try XCTUnwrap(data["latePerDay"] as? [Int])
            XCTAssertEqual(lateHistory.last, 1, "finished today, due five days ago")
            XCTAssertEqual(lateHistory.reduce(0, +), 1)
            let planned = try XCTUnwrap(data["plannedPerDay"] as? [Int])
            XCTAssertEqual(planned.count, 63)
            XCTAssertEqual(planned[29], 1, "due in 30 days")
            XCTAssertEqual(planned.reduce(0, +), 1, "today, overdue and undated are not planned")
            XCTAssertEqual(data["inProgress"] as? Int, 1)
            XCTAssertEqual(data["done"] as? Int, 1)
            XCTAssertEqual(data["overdue"] as? Int, 1)
            XCTAssertEqual((data["nextOpen"] as? [[String: Any]])?.compactMap { $0["title"] as? String }, ["Late", "Today"])
            let projects = try XCTUnwrap(data["projects"] as? [[String: Any]])
            XCTAssertEqual(projects.count, 1)
            XCTAssertEqual(projects.first?["done"] as? Int, 1)
            XCTAssertEqual(projects.first?["total"] as? Int, 5)
            XCTAssertEqual(projects.first?["onSchedule"] as? Bool, false)
            XCTAssertEqual(projects.first?["daysLate"] as? Int, 3)
            let week = try XCTUnwrap(data["dueThisWeek"] as? [String: Any])
            XCTAssertEqual(week["total"] as? Int, 2)
            XCTAssertEqual((week["tasks"] as? [[String: Any]])?.first?["overdue"] as? Bool, true)
            let next = try XCTUnwrap(data["nextMilestone"] as? [String: Any])
            XCTAssertEqual(next["title"] as? String, "Beta")
            XCTAssertEqual(next["done"] as? Int, 1)
            XCTAssertEqual(next["total"] as? Int, 2)
            XCTAssertEqual(next["daysLeft"] as? Int, 10)

            let badZone = try await f.test.json(.GET, "/v1/command-center?dashboard=true&timeZone=Mars", token: f.session)
            XCTAssertEqual(badZone.status, .badRequest)
        } catch { try await f.test.shutdown(); throw error }
        try await f.test.shutdown()
    }
}
