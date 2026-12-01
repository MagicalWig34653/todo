import Fluent
import XCTVapor
@testable import TodoKit

/// ADR 0046: every activity entry and every card says through which channel it came: `web` (browser cookie session),
/// `app` (bearer session) or `mcp` (with the connection). The person stays the actor; old rows have no channel.
final class ActivityChannelTests: XCTestCase {
    private func items(_ f: WebhookFixture, _ access: String, project: String) async throws -> [[String: Any]] {
        let r = try await f.mcp(access, "list_activity", ["projectID": project, "limit": 100])
        XCTAssertFalse(r.isError, r.text)
        return try XCTUnwrap(r.json?["items"] as? [[String: Any]])
    }

    private func card(_ f: WebhookFixture, _ access: String, _ id: String) async throws -> [String: Any] {
        let r = try await f.mcp(access, "get_task", ["id": id])
        XCTAssertFalse(r.isError, r.text)
        return try XCTUnwrap(r.json)
    }

    private func entry(_ items: [[String: Any]], _ task: String, _ kind: String, file: StaticString = #filePath, line: UInt = #line) throws -> [String: Any] {
        try XCTUnwrap(items.first { ($0["taskID"] as? String) == task && ($0["kind"] as? String) == kind }, "no \(kind) for \(task)", file: file, line: line)
    }

    func testMCPCreateAndUpdateCarryTheMCPChannelAndConnectionName() async throws {
        try await withWebhook { f in
            let access = try await f.mcpToken()
            let project = try f.o.project.requireID().uuidString
            let created = try await f.mcp(access, "create_task", ["projectID": project, "title": "From the agent"])
            XCTAssertFalse(created.isError, created.text)
            let id = try XCTUnwrap(created.json?["id"] as? String)
            XCTAssertEqual(created.json?["createdVia"] as? String, "mcp")
            let updated = try await f.mcp(access, "update_task", ["id": id, "version": 1, "title": "Renamed by the agent"])
            XCTAssertFalse(updated.isError, updated.text)

            let grants = try await OAuthGrant.query(on: f.app.db).all()
            let grant = try XCTUnwrap(grants.first)
            XCTAssertEqual(grants.count, 1)
            let task = try await card(f, access, id)
            XCTAssertEqual(task["createdVia"] as? String, "mcp")
            XCTAssertEqual(task["createdViaName"] as? String, "Test Client")
            XCTAssertEqual(task["createdViaConnectionID"] as? String, try grant.requireID().uuidString)

            let feed = try await items(f, access, project: project)
            for kind in ["task.created", "task.updated"] {
                let item = try entry(feed, id, kind)
                XCTAssertEqual(item["via"] as? String, "mcp", kind)
                XCTAssertEqual(item["viaName"] as? String, "Test Client", kind)
                XCTAssertEqual(item["viaConnectionID"] as? String, try grant.requireID().uuidString, kind)
            }
            // The channel is additive: who is recorded as actor stays as it was (create_task books the person).
            let creation = try entry(feed, id, "task.created")
            XCTAssertEqual(creation["actorType"] as? String, "Person")
            XCTAssertEqual(creation["actorID"] as? String, f.userID.uuidString)
            // The command center card (overview in the PWA) carries it as well.
            let center = try await f.test.json(.GET, "/v1/command-center?projectID=\(project)", token: f.session)
            let lanes = try XCTUnwrap(center.body?["lanes"] as? [[String: Any]], "\(center.body ?? [:])")
            let cards = lanes.flatMap { ($0["cards"] as? [[String: Any]]) ?? [] }.compactMap { $0["task"] as? [String: Any] }
            let own = try XCTUnwrap(cards.first { ($0["id"] as? String) == id }, "\(center.body ?? [:])")
            XCTAssertEqual(own["createdVia"] as? String, "mcp")
            XCTAssertEqual(own["createdViaName"] as? String, "Test Client")
            // The timeline of the card says the same.
            let timeline = try await f.test.json(.GET, "/v1/tasks/\(id)/activity", token: f.session)
            let events = try XCTUnwrap(timeline.body?["items"] as? [[String: Any]])
            XCTAssertEqual(events.count, 2)
            XCTAssertEqual(events.compactMap { $0["via"] as? String }, ["mcp", "mcp"])
            XCTAssertEqual(events.first?["viaName"] as? String, "Test Client")
        }
    }

    func testRenamedConnectionNameAndProjectActivity() async throws {
        try await withWebhook { f in
            let access = try await f.mcpToken()
            let grants = try await OAuthGrant.query(on: f.app.db).all()
            let grant = try XCTUnwrap(grants.first)
            grant.name = "Brain on the Mac"
            try await grant.save(on: f.app.db)
            let project = try f.o.project.requireID().uuidString
            let comment = try await f.mcp(access, "add_project_comment", ["projectID": project, "body": "Note"])
            XCTAssertFalse(comment.isError, comment.text)
            let feed = try await items(f, access, project: project)
            let item = try XCTUnwrap(feed.first { ($0["source"] as? String) == "project" })
            XCTAssertEqual(item["via"] as? String, "mcp")
            XCTAssertEqual(item["viaName"] as? String, "Brain on the Mac")
        }
    }

    func testBrowserAndAppSessionsAreWebAndApp() async throws {
        try await withWebhook { f in
            let access = try await f.mcpToken()
            let project = try f.o.project.requireID().uuidString
            // The Apple app presents its session as bearer token, the PWA as cookie.
            let fromApp = try await f.test.json(.POST, "/v1/tasks", ["projectID": project, "title": "App card"], token: f.session)
            XCTAssertEqual(fromApp.status, .created, "\(fromApp.body ?? [:])")
            let appID = try XCTUnwrap(fromApp.body?["id"] as? String)
            XCTAssertEqual(fromApp.body?["createdVia"] as? String, "app")
            let fromWeb = try await f.test.json(.POST, "/v1/tasks", ["projectID": project, "title": "Web card"], cookie: f.session)
            XCTAssertEqual(fromWeb.status, .created, "\(fromWeb.body ?? [:])")
            let webID = try XCTUnwrap(fromWeb.body?["id"] as? String)
            XCTAssertEqual(fromWeb.body?["createdVia"] as? String, "web")
            XCTAssertNil(fromWeb.body?["createdViaName"])
            // A later change through another channel is stamped on the event; the card keeps where it came from.
            let changed = try await f.test.json(.PATCH, "/v1/tasks/\(appID)", ["version": 1, "status": "in_progress"], cookie: f.session)
            XCTAssertEqual(changed.status, .ok, "\(changed.body ?? [:])")
            XCTAssertEqual(changed.body?["createdVia"] as? String, "app")
            let renamed = try await f.mcp(access, "update_task", ["id": webID, "version": 1, "title": "Web card, agent edit"])
            XCTAssertFalse(renamed.isError, renamed.text)

            let appCard = try await card(f, access, appID), webCard = try await card(f, access, webID)
            XCTAssertEqual(appCard["createdVia"] as? String, "app")
            XCTAssertEqual(webCard["createdVia"] as? String, "web")
            XCTAssertNil(appCard["createdViaName"]); XCTAssertNil(appCard["createdViaConnectionID"])
            let feed = try await items(f, access, project: project)
            XCTAssertEqual(try entry(feed, appID, "task.created")["via"] as? String, "app")
            XCTAssertEqual(try entry(feed, appID, "task.status_changed")["via"] as? String, "web")
            XCTAssertEqual(try entry(feed, webID, "task.created")["via"] as? String, "web")
            XCTAssertEqual(try entry(feed, webID, "task.updated")["via"] as? String, "mcp")
            XCTAssertNil(try entry(feed, webID, "task.created")["viaName"])
            // The board list (PWA and app) carries the field as well.
            let list = try await f.test.json(.GET, "/v1/tasks?projectID=\(project)", cookie: f.session)
            let rows = try XCTUnwrap(list.list ?? list.body?["items"] as? [[String: Any]])
            XCTAssertEqual(rows.first { ($0["id"] as? String) == webID }?["createdVia"] as? String, "web")
        }
    }

    func testRowsWithoutChannelStayReadable() async throws {
        try await withWebhook { f in
            let access = try await f.mcpToken()
            let project = try f.o.project.requireID().uuidString
            // Written outside a request, like every row from before this change.
            let task = TodoTask(ownerID: f.userID, projectID: try f.o.project.requireID(), title: "Old card")
            try await task.save(on: f.app.db)
            let id = try task.requireID().uuidString
            try await recordActivity(taskID: try task.requireID(), authorizedUserID: f.userID, actorType: .person, actorID: f.userID,
                                     kind: "task.created", on: f.app.db)
            let read = try await card(f, access, id)
            XCTAssertEqual(read["title"] as? String, "Old card")
            XCTAssertNil(read["createdVia"] as? String)
            let item = try entry(try await items(f, access, project: project), id, "task.created")
            XCTAssertNil(item["via"] as? String)
            XCTAssertNil(item["viaName"] as? String)
        }
    }

    func testWebhookPayloadNamesThePersonChannels() async throws {
        try await withWebhook { f in
            try await f.configure(["signingSecret": WebhookFixture.secretSigning])
            let access = try await f.mcpToken()
            let project = try f.o.project.requireID().uuidString
            for (title, cookie) in [("App", false), ("Web", true)] {
                let r = try await f.test.json(.POST, "/v1/tasks", ["projectID": project, "title": title],
                                              token: cookie ? nil : f.session, cookie: cookie ? f.session : nil)
                XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
            }
            // Agent work still never wakes the webhook, so `mcp` cannot appear in it (ADR 0035).
            let agent = try await f.mcp(access, "create_task", ["projectID": project, "title": "Agent"])
            XCTAssertFalse(agent.isError, agent.text)
            try await f.makeDue()
            let report = try await f.worker().tick(now: Date())
            XCTAssertEqual(report.sent, 1)
            let request = try XCTUnwrap(f.transport.requests.first)
            let object = try XCTUnwrap(try JSONSerialization.jsonObject(with: request.body) as? [String: Any])
            XCTAssertEqual(object["anzahl"] as? Int, 2)
            XCTAssertEqual(object["kinds"] as? [String], ["task.created"])
            XCTAssertEqual(object["via"] as? [String], ["app", "web"])
        }
    }
}
