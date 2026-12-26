import Fluent
import XCTVapor
@testable import TodoKit

/// One test per rejection reason: every refusal names what is missing and who can change it (card 5FB995A1).
final class DenialSentenceTests: XCTestCase {
    private typealias Person = (id: UUID, token: String)

    private func account(_ t: TestApp, _ name: String, admin: Bool = false) async throws -> Person {
        let user = User(displayName: name, isAdmin: admin)
        try await user.save(on: t.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token),
            expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        return (try user.requireID(), token)
    }

    private func world(_ body: (TestApp, _ owner: Person, _ guest: Person, _ project: String) async throws -> Void) async throws {
        let t = try await TestApp.make()
        do {
            let owner = try await account(t, "Lino"), guest = try await account(t, "Vaty")
            let created = try await t.json(.POST, "/v1/projects", ["name": "Website"], token: owner.token)
            let pid = try XCTUnwrap(created.body?["id"] as? String)
            _ = try await t.json(.PUT, "/v1/projects/\(pid)/grants",
                ["principalType": "person", "principalID": guest.id.uuidString, "role": "read"], token: owner.token)
            try await body(t, owner, guest, pid)
        } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    func testMissingRoleNamesNeededRoleOwnRoleAndManager() async throws {
        try await world { t, _, guest, pid in
            let r = try await t.json(.POST, "/v1/tasks", ["projectID": pid, "title": "Denied"], token: guest.token)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.body?["error"] as? Bool, true)
            XCTAssertNotNil(r.body?["reason"] as? String)
            XCTAssertEqual(r.body?["sentence"] as? String, "Dafür brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.")
        }
    }

    func testOwnerOnlyDeleteNamesTheOwner() async throws {
        try await world { t, _, guest, pid in
            let r = try await t.json(.DELETE, "/v1/projects/\(pid)", token: guest.token)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.body?["sentence"] as? String, "Löschen und übertragen kann nur Lino (Eigentümer).")
        }
    }

    func testTeamAdminOnlyNamesTheAdministration() async throws {
        try await world { t, owner, guest, _ in
            let team = try await t.json(.POST, "/v1/teams", ["name": "LAB"], token: owner.token)
            let tid = try XCTUnwrap(team.body?["id"] as? String)
            _ = try await t.json(.PUT, "/v1/teams/\(tid)/members", ["userID": guest.id.uuidString, "isAdmin": false], token: owner.token)
            _ = try await t.json(.POST, "/v1/teams/\(tid)/accept", token: guest.token)
            let third = try await account(t, "Kim")
            let r = try await t.json(.PUT, "/v1/teams/\(tid)/members", ["userID": third.id.uuidString, "isAdmin": false], token: guest.token)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.body?["sentence"] as? String, "Das ändert nur die Administration des Teams „LAB“: Lino.")
        }
    }

    func testAgentStartNamesTheOwner() async throws {
        try await world { t, _, guest, pid in
            let r = try await t.json(.POST, "/v1/agents/bindings",
                ["projectID": pid, "deviceID": UUID().uuidString, "repositoryKey": UUID().uuidString, "label": "repo"], token: guest.token)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.body?["sentence"] as? String, "Agenten starten darf hier nur Lino. Ändern kann das Lino im Projekt unter „Teilen“.")
        }
    }

    func testServerAdministrationNamesTheAdmin() async throws {
        try await world { t, _, guest, _ in
            _ = try await account(t, "Kim", admin: true)
            let r = try await t.json(.GET, "/v1/admin/users", token: guest.token)
            XCTAssertEqual(r.status, .forbidden)
            XCTAssertEqual(r.body?["sentence"] as? String, "Dieser Bereich gehört zur Server-Verwaltung. Admin ist Kim.")
        }
    }

    func testEveryNamedReasonHasASentenceWithoutCodes() {
        for reason in Denial.reasonSentences.keys {
            let sentence = Denial.sentence(for: Abort(.forbidden, reason: reason))
            XCTAssertNotNil(sentence, reason)
            XCTAssertFalse(sentence?.contains("_") ?? true, reason)
            XCTAssertFalse(sentence?.contains("Forbidden") ?? true, reason)
        }
        XCTAssertNotNil(Denial.sentence(for: Abort(.forbidden)))
        XCTAssertNil(Denial.sentence(for: Abort(.forbidden, reason: "invalid_token")))
        XCTAssertNil(Denial.sentence(for: Abort(.notFound)))
    }

    /// Every `.forbidden` reason code thrown anywhere in the sources must have a sentence (or be listed as no permission matter).
    func testNoForbiddenReasonInTheSourcesIsWithoutASentence() throws {
        let sources = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("Sources/TodoKit")
        let pattern = try NSRegularExpression(pattern: "\\.forbidden, reason: \"([a-z_]+)\"")
        var found = Set<String>()
        for case let file as URL in try XCTUnwrap(FileManager.default.enumerator(at: sources, includingPropertiesForKeys: nil)) where file.pathExtension == "swift" {
            let text = try String(contentsOf: file, encoding: .utf8)
            for match in pattern.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
                found.insert(String(text[Range(match.range(at: 1), in: text)!]))
            }
        }
        XCTAssertFalse(found.isEmpty)
        XCTAssertEqual(found.subtracting(Denial.reasonSentences.keys).subtracting(Denial.notAPermissionMatter).sorted(), [])
    }
}
