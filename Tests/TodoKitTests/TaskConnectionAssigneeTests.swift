import Fluent
import XCTVapor
@testable import TodoKit

/// A card can be handed to an agent connection of its project (card D784060E: review card for server changes goes to the
/// project's agent connection). The connection then finds it in `list_for_me`; a person decides the merge.
final class TaskConnectionAssigneeTests: XCTestCase {
    private func with(_ body: (OAuthFixture, String, UUID) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            let row = try await OAuthGrant.query(on: f.test.app.db).first()
            let grant = try XCTUnwrap(row?.id)
            try await body(f, access, grant)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func card(_ f: OAuthFixture, in project: Project, _ title: String) async throws -> String {
        let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: title)
        try await task.save(on: f.test.app.db)
        return try task.requireID().uuidString
    }

    private func forMe(_ f: OAuthFixture, _ access: String) async throws -> [String] {
        let r = try await f.rpc("tools/call", ["name": "list_for_me", "arguments": ["projectID": try f.project.requireID().uuidString]], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], text)
        return (json["tasks"] as? [[String: Any]] ?? []).compactMap { ($0["id"] as? String)?.uppercased() }
    }

    func testPersonHandsCardToProjectConnectionAndOnlyThatConnectionSeesItForMe() async throws {
        try await with { f, access, grant in
            let review = try await card(f, in: f.project, "Server-Änderungen prüfen: Test"), other = try await card(f, in: f.project, "Other")
            let set = try await f.test.json(.PUT, "/v1/tasks/\(review)/assignee-connection", ["connectionID": grant.uuidString], token: f.session)
            XCTAssertEqual(set.status, .ok, String(describing: set.body))
            XCTAssertEqual((set.body?["assigneeConnectionID"] as? String)?.uppercased(), grant.uuidString)
            XCTAssertEqual(set.body?["assigneeConnectionName"] as? String, "Test Client")

            let context = try await f.test.json(.GET, "/v1/tasks/\(review)/context", token: f.session)
            let task = try XCTUnwrap(context.body?["task"] as? [String: Any], String(describing: context.body))
            XCTAssertEqual((task["assigneeConnectionID"] as? String)?.uppercased(), grant.uuidString)
            XCTAssertEqual(task["assigneeConnectionName"] as? String, "Test Client")

            let mine = try await forMe(f, access)
            XCTAssertEqual(mine, [review], "the connection finds exactly the card handed to it")
            XCTAssertFalse(mine.contains(other))
            let activity = try await ActivityEvent.query(on: f.test.app.db).filter(\.$kind == "task.connection_assigned").count()
            XCTAssertEqual(activity, 1)

            let cleared = try await f.test.json(.PUT, "/v1/tasks/\(review)/assignee-connection", ["connectionID": NSNull()], token: f.session)
            XCTAssertEqual(cleared.status, .ok)
            XCTAssertNil(cleared.body?["assigneeConnectionID"])
            XCTAssertNil(cleared.body?["assigneeConnectionName"])
            let none = try await forMe(f, access)
            XCTAssertEqual(none, [])
        }
    }

    /// Card D1F44114: the handover names one connection only; the list (ADR 0055) shows an editor name and person, not the rights.
    func testAnEditorGetsOnlyTheConnectionTheReviewCardGoesTo() async throws {
        try await with { f, access, grant in
            func session(_ role: ProjectRole) async throws -> String {
                let person = User(displayName: role.rawValue, isAdmin: false)
                try await person.save(on: f.test.app.db)
                let token = AuthSupport.randomToken()
                try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
                try await ProjectGrant(projectID: try f.project.requireID(), principalType: "person", principalID: person.requireID(), role: role).save(on: f.test.app.db)
                return token
            }
            let path = "/v1/projects/\(try f.project.requireID())/handover-connection"
            let editor = try await session(.edit)
            let list = try await f.test.json(.GET, "/v1/projects/\(try f.project.requireID())/connections", token: editor)
            XCTAssertEqual(list.status, .ok)
            XCTAssertEqual(list.list?.first?["scopes"] as? [String], [])

            let found = try await f.test.json(.GET, path, token: editor)
            XCTAssertEqual(found.status, .ok, String(describing: found.body))
            let connection = try XCTUnwrap(found.body?["connection"] as? [String: Any], String(describing: found.body))
            XCTAssertEqual((connection["grantID"] as? String)?.uppercased(), grant.uuidString)
            XCTAssertEqual(connection["name"] as? String, "Test Client")
            XCTAssertEqual(Set(connection.keys), ["grantID", "name"], "nothing about the owner or the rights")

            let reader = try await f.test.json(.GET, path, token: try await session(.read))
            XCTAssertEqual(reader.status, .forbidden)

            // No connection that may work on cards: empty, not an error.
            try await OAuthGrant.query(on: f.test.app.db).set(\.$revoked, to: true).update()
            let none = try await f.test.json(.GET, path, token: editor)
            XCTAssertEqual(none.status, .ok)
            XCTAssertNil(none.body?["connection"] as? [String: Any])
        }
    }

    func testTheReviewCardGoesToTheMostRecentlyUsedConnectionThatMayWorkOnCards() {
        func connection(_ name: String, _ scopes: [String], _ used: TimeInterval?) -> ConnectionDTO {
            ConnectionDTO(grantID: UUID(), name: name, clientName: nil, ownerID: UUID(), ownerName: "Owner", isOwn: true, role: .manage,
                          scopes: scopes, lastUsedAt: used.map { Date(timeIntervalSince1970: $0) })
        }
        let old = connection("Codex", ["tasks:write"], 100), recent = connection("Claude", ["tasks:write"], 200)
        let reader = connection("Reader", ["tasks:read"], 300), never = connection("Never", ["tasks:write"], nil)
        XCTAssertEqual(ConnectionService.handover([old, reader, recent, never])?.name, "Claude")
        XCTAssertEqual(ConnectionService.handover([never])?.name, "Never")
        XCTAssertNil(ConnectionService.handover([reader]))
        XCTAssertNil(ConnectionService.handover([]))
    }

    func testOnlyConnectionsOfTheProjectAndAnExplicitKeyAreAccepted() async throws {
        try await with { f, access, grant in
            // The grant lists only f.project: a card elsewhere cannot go to it.
            let foreign = try await card(f, in: f.other, "Elsewhere")
            let outside = try await f.test.json(.PUT, "/v1/tasks/\(foreign)/assignee-connection", ["connectionID": grant.uuidString], token: f.session)
            XCTAssertEqual(outside.status, .badRequest)
            XCTAssertEqual(outside.body?["reason"] as? String, "invalid_connection")

            let mine = try await card(f, in: f.project, "Mine")
            let unknown = try await f.test.json(.PUT, "/v1/tasks/\(mine)/assignee-connection", ["connectionID": UUID().uuidString], token: f.session)
            XCTAssertEqual(unknown.status, .badRequest)
            XCTAssertEqual(unknown.body?["reason"] as? String, "invalid_connection")
            let missing = try await f.test.json(.PUT, "/v1/tasks/\(mine)/assignee-connection", [String: Any](), token: f.session)
            XCTAssertEqual(missing.status, .badRequest)
            XCTAssertEqual(missing.body?["reason"] as? String, "connection_required")

            // A revoked connection is no longer a participant.
            try await OAuthGrant.query(on: f.test.app.db).filter(\.$id == grant).set(\.$revoked, to: true).update()
            let revoked = try await f.test.json(.PUT, "/v1/tasks/\(mine)/assignee-connection", ["connectionID": grant.uuidString], token: f.session)
            XCTAssertEqual(revoked.status, .badRequest)
            _ = access
        }
    }

    func testReaderCannotHandCardToConnection() async throws {
        try await with { f, _, grant in
            let mine = try await card(f, in: f.project, "Mine")
            let reader = User(displayName: "Reader", isAdmin: false); try await reader.save(on: f.test.app.db)
            try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: reader.requireID(), role: .read).save(on: f.test.app.db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: reader.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
            let denied = try await f.test.json(.PUT, "/v1/tasks/\(mine)/assignee-connection", ["connectionID": grant.uuidString], token: token)
            XCTAssertEqual(denied.status, .forbidden)
        }
    }
}
