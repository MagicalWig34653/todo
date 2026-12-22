import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// Card 6E62CE6E: an attachment can be marked superseded (column, REST, MCP) instead of uploading "UEBERHOLT-" copies,
/// and every attachment reports its upload time.
final class AttachmentSupersededTests: XCTestCase {
    private func fixture(_ run: (OAuthFixture) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { try await run(f) } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func makeAttachment(_ f: OAuthFixture, name: String = "plan-r2.pdf", created: Date? = Date()) async throws -> (task: UUID, attachment: UUID) {
        let t = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Task", details: "")
        try await t.save(on: f.test.app.db)
        let a = Attachment()
        a.taskID = try t.requireID(); a.ownerID = try f.user.requireID(); a.filename = name; a.role = "result"
        a.mediaType = "application/pdf"; a.size = 10; a.checksum = String(repeating: "0", count: 64); a.status = "complete"
        a.objectKey = "k-\(UUID().uuidString)"; a.createdAt = created
        try await a.save(on: f.test.app.db)
        return (try t.requireID(), try a.requireID())
    }

    private func mcp(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> (isError: Bool, object: [String: Any]?, list: [[String: Any]]?, text: String) {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let json = try? JSONSerialization.jsonObject(with: Data(text.utf8))
        return (result["isError"] as? Bool ?? false, json as? [String: Any], json as? [[String: Any]], text)
    }

    func testMigrationAddsNullableColumnAndKeepsRowsValid() async throws {
        try await fixture { f in
            let (_, id) = try await makeAttachment(f, created: nil)
            let sql = try XCTUnwrap(f.test.app.db as? any SQLDatabase)
            let rows = try await sql.raw("SELECT superseded_at FROM attachments WHERE id = \(bind: id)").all()
            XCTAssertEqual(rows.count, 1)
            XCTAssertTrue(try rows[0].decodeNil(column: "superseded_at"))
            let row = try await Attachment.find(id, on: f.test.app.db)
            XCTAssertNil(row?.supersededAt)
        }
    }

    func testRESTMarksAndClearsSupersededAndListsUploadTime() async throws {
        try await fixture { f in
            let created = Date(timeIntervalSince1970: 1_796_000_000)
            let (task, id) = try await makeAttachment(f, created: created)
            let before = try await f.test.json(.GET, "/v1/tasks/\(task)/attachments", token: f.session)
            XCTAssertEqual(before.status, .ok)
            let item = try XCTUnwrap(before.list?.first)
            XCTAssertEqual(item["createdAt"] as? String, "2026-11-30T00:53:20Z")
            XCTAssertNil(item["supersededAt"] as? String)

            let marked = try await f.test.json(.POST, "/v1/attachments/\(id)/superseded", ["superseded": true], token: f.session)
            XCTAssertEqual(marked.status, .ok, String(describing: marked.body))
            XCTAssertNotNil(marked.body?["supersededAt"] as? String)
            let listed = try await f.test.json(.GET, "/v1/tasks/\(task)/attachments", token: f.session)
            XCTAssertNotNil(listed.list?.first?["supersededAt"] as? String)

            let cleared = try await f.test.json(.POST, "/v1/attachments/\(id)/superseded", ["superseded": false], token: f.session)
            XCTAssertEqual(cleared.status, .ok)
            XCTAssertNil(cleared.body?["supersededAt"] as? String)

            let bad = try await f.test.json(.POST, "/v1/attachments/\(id)/superseded", ["superseded": "yes"], token: f.session)
            XCTAssertEqual(bad.status, .badRequest)
            let unknown = try await f.test.json(.POST, "/v1/attachments/\(UUID())/superseded", ["superseded": true], token: f.session)
            XCTAssertEqual(unknown.status, .notFound)
            let anonymous = try await f.test.json(.POST, "/v1/attachments/\(id)/superseded", ["superseded": true])
            XCTAssertEqual(anonymous.status, .unauthorized)

            // A person without access to the project does not even learn that the attachment exists.
            let stranger = User(displayName: "Stranger", isAdmin: false); try await stranger.save(on: f.test.app.db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: stranger.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
            let foreign = try await f.test.json(.POST, "/v1/attachments/\(id)/superseded", ["superseded": true], token: token)
            XCTAssertEqual(foreign.status, .notFound)
            let row = try await Attachment.find(id, on: f.test.app.db)
            XCTAssertNil(row?.supersededAt)
        }
    }

    func testMCPToolMarksSupersededForAgents() async throws {
        try await fixture { f in
            let (task, id) = try await makeAttachment(f)
            XCTAssertTrue(MCPController.tools.contains { $0.name == "mark_attachment_superseded" && $0.scope == "attachments:write" })
            let readOnly = try await f.tokens(scope: "projects:read tasks:read attachments:read")
            let denied = try await mcp(f, "mark_attachment_superseded", ["attachmentID": id.uuidString], readOnly.access)
            XCTAssertEqual(denied.text, "insufficient_scope")

            let access = try await f.tokens(scope: "projects:read tasks:read attachments:read attachments:write").access
            let marked = try await mcp(f, "mark_attachment_superseded", ["attachmentID": id.uuidString], access)
            XCTAssertFalse(marked.isError, marked.text)
            XCTAssertNotNil(marked.object?["supersededAt"] as? String)
            let listed = try await mcp(f, "list_attachments", ["taskID": task.uuidString], access)
            XCTAssertNotNil(listed.list?.first?["supersededAt"] as? String)
            XCTAssertNotNil(listed.list?.first?["createdAt"] as? String)

            let back = try await mcp(f, "mark_attachment_superseded", ["attachmentID": id.uuidString, "superseded": false], access)
            XCTAssertFalse(back.isError, back.text)
            XCTAssertNil(back.object?["supersededAt"] as? String)
            let missing = try await mcp(f, "mark_attachment_superseded", ["attachmentID": UUID().uuidString], access)
            XCTAssertEqual(missing.text, "not_found")
            let invalid = try await mcp(f, "mark_attachment_superseded", ["attachmentID": id.uuidString, "superseded": "yes"], access)
            XCTAssertTrue(invalid.isError)
        }
    }
}
