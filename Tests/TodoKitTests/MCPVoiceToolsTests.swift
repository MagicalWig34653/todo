import Fluent
import XCTVapor
@testable import TodoKit

/// Card 1645237C: the local-only voice projects over MCP, the same setting as in the administration.
final class MCPVoiceToolsTests: XCTestCase {
    private struct Called { let isError: Bool; let text: String; let json: [String: Any]? }
    private static let both = "projects:read admin:read admin:write"

    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any] = [:], _ access: String) async throws -> Called {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, text: text,
                      json: (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any])
    }

    private func fixture(scope: String = MCPVoiceToolsTests.both, admin: Bool = true, _ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            if admin { f.user.isAdmin = true; try await f.user.save(on: f.test.app.db) }
            let t = try await f.tokens(scope: scope); try await run(f, t.access)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func selected(_ c: Called, _ id: UUID) throws -> Bool {
        let projects = try XCTUnwrap(c.json?["projects"] as? [[String: Any]], c.text)
        return try XCTUnwrap(projects.first { $0["id"] as? String == id.uuidString }?["selected"] as? Bool)
    }

    func testAddingIsImmediateAndReleasingNeedsThePerson() async throws {
        try await fixture { f, access in
            let id = try f.project.requireID(), args: [String: Any] = ["projectID": id.uuidString, "localOnly": true]
            let added = try await self.call(f, "set_voice_local_only_project", args, access)
            XCTAssertFalse(added.isError, added.text)
            XCTAssertTrue(try self.selected(added, id))
            XCTAssertEqual(f.test.app.settings.voiceLocalOnlyProjects, [id], "in effect without a restart")

            let release = try await self.call(f, "set_voice_local_only_project", ["projectID": id.uuidString, "localOnly": false], access)
            XCTAssertEqual(release.json?["error"] as? String, "confirmation_required", release.text)
            let still = try await self.call(f, "list_voice_local_only_projects", [:], access)
            XCTAssertTrue(try self.selected(still, id), "nothing released before the person confirms")

            let request = try XCTUnwrap(release.json?["actionRequestID"] as? String)
            let confirmed = try await f.test.json(.POST, "/v1/action-requests/\(request)/confirm", token: f.session)
            XCTAssertEqual(confirmed.status, .ok)
            let after = try await self.call(f, "list_voice_local_only_projects", [:], access)
            XCTAssertFalse(try self.selected(after, id))
        }
    }

    func testOnlyProjectsOfTheConnectionAreNamed() async throws {
        try await fixture { f, access in
            let other = try f.other.requireID()
            try await VoiceLocalOnly.store(other, localOnly: true, admin: f.user, on: f.test.app.db)
            let list = try await self.call(f, "list_voice_local_only_projects", [:], access)
            XCTAssertFalse(list.text.contains(other.uuidString), list.text)
            XCTAssertEqual(list.json?["otherSelected"] as? Int, 1)
            let denied = try await self.call(f, "set_voice_local_only_project", ["projectID": other.uuidString, "localOnly": true], access)
            XCTAssertTrue(denied.isError, denied.text)
        }
    }

    func testScopeAndAdministratorRightAreRequired() async throws {
        try await fixture(scope: "projects:read admin:read account:write") { f, access in
            let r = try await self.call(f, "set_voice_local_only_project", ["projectID": f.project.requireID().uuidString, "localOnly": true], access)
            XCTAssertEqual(r.text, "insufficient_scope")
        }
        try await fixture(admin: false) { f, access in
            for (name, args) in [("list_voice_local_only_projects", [String: Any]()),
                                 ("set_voice_local_only_project", ["projectID": try f.project.requireID().uuidString, "localOnly": true])] {
                let r = try await self.call(f, name, args, access)
                XCTAssertTrue(r.isError, r.text)
                XCTAssertFalse(r.text.contains("projects\""), r.text)
            }
        }
    }
}
