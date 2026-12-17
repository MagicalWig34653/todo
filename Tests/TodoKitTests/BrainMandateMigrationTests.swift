import Fluent
import FluentSQL
import SQLKit
import XCTVapor
@testable import TodoKit

/// ADR 0032 addendum: `brain_mandates` is unique on (user_id, grant_id) instead of user_id alone. The existing mandate must
/// survive the migration unchanged. The test brings the schema back to the old state (`revert`), inserts a mandate there and
/// migrates forward again.
final class BrainMandateMigrationTests: XCTestCase {
    /// A row of the old schema (without `auto_include`), like the one a deployed database holds.
    private func insertOld(user: UUID, grant: UUID, projects: [UUID], created: Date = Date(), revoked: Date? = nil, on db: any Database) async throws -> UUID {
        let id = UUID()
        let sql = try XCTUnwrap(db as? any SQLDatabase)
        let json = String(data: try JSONEncoder().encode(projects), encoding: .utf8) ?? "[]"
        try await sql.raw("INSERT INTO brain_mandates (id, user_id, grant_id, projects, created_at, updated_at, revoked_at) VALUES (\(bind: id), \(bind: user), \(bind: grant), \(bind: json), \(bind: created), \(bind: created), \(bind: revoked))").run()
        return id
    }

    private func grant(_ user: User, client: OAuthClient, name: String, on db: any Database) async throws -> OAuthGrant {
        let g = OAuthGrant(userID: try user.requireID(), clientID: try client.requireID(), resource: "r", scopes: [], projects: [], name: name)
        try await g.save(on: db)
        return g
    }

    func testMigrationKeepsTheExistingMandateAndAllowsOnePerGrant() async throws {
        let test = try await TestApp.make()
        defer { Task { await test.shutdown() } }
        let db = test.app.db
        let user = User(displayName: "Lino", isAdmin: true); try await user.save(on: db)
        let client = OAuthClient(name: "Client", redirects: []); try await client.save(on: db)
        let a = try await grant(user, client: client, name: "A", on: db), b = try await grant(user, client: client, name: "B", on: db)
        let project = UUID()

        // Old state: unique(user_id). A second mandate for the same person is rejected.
        // Card 23CF1A21: the older state has no `auto_include` column either (SQLite rebuilds the table without it).
        // Card 0843D13A: and no `allow_deletions` column (reverted first, it was added last).
        try await AddBrainMandateAllowDeletions().revert(on: db)
        try await AddBrainMandateAutoInclude().revert(on: db)
        try await BrainMandateGrantUnique().revert(on: db)
        let created = Date(timeIntervalSince1970: 1_700_000_000)
        let oldID = try await insertOld(user: try user.requireID(), grant: try a.requireID(), projects: [project], created: created, on: db)
        do {
            _ = try await insertOld(user: try user.requireID(), grant: try b.requireID(), projects: [project], on: db)
            XCTFail("the old schema allows one mandate per person")
        } catch {}

        // New state: the mandate is unchanged, a second connection may hold its own, the same connection not twice.
        try await BrainMandateGrantUnique().prepare(on: db)
        try await AddBrainMandateAutoInclude().prepare(on: db)
        try await AddBrainMandateAllowDeletions().prepare(on: db)
        let rows = try await BrainMandate.query(on: db).all()
        XCTAssertEqual(rows.count, 1)
        let kept = try XCTUnwrap(rows.first)
        XCTAssertEqual(kept.id, oldID)
        XCTAssertEqual(kept.userID, try user.requireID())
        XCTAssertEqual(kept.grantID, try a.requireID())
        XCTAssertEqual(kept.explicitProjects, [project])
        XCTAssertNil(kept.revokedAt)
        XCTAssertFalse(kept.allowDeletionRequests, "an existing mandate stays off until the person turns the switch on")
        XCTAssertEqual(kept.createdAt.timeIntervalSince1970, created.timeIntervalSince1970, accuracy: 1)
        try await BrainMandate(userID: try user.requireID(), grantID: try b.requireID(), projects: [project]).save(on: db)
        try await assertEqual(try await BrainMandate.query(on: db).count(), 2)
        do {
            try await BrainMandate(userID: try user.requireID(), grantID: try a.requireID(), projects: [project]).save(on: db)
            XCTFail("one mandate per connection")
        } catch {}
        // Deleting the person still removes the mandates (foreign keys survived the rebuild).
        try await user.delete(on: db)
        try await assertEqual(try await BrainMandate.query(on: db).count(), 0)
    }

    func testMigrationRunsAgainstARevokedMandateToo() async throws {
        let test = try await TestApp.make()
        defer { Task { await test.shutdown() } }
        let db = test.app.db
        let user = User(displayName: "Lino", isAdmin: true); try await user.save(on: db)
        let client = OAuthClient(name: "Client", redirects: []); try await client.save(on: db)
        let a = try await grant(user, client: client, name: "A", on: db)
        // Card 23CF1A21: the older state has no `auto_include` column either (SQLite rebuilds the table without it).
        // Card 0843D13A: and no `allow_deletions` column (reverted first, it was added last).
        try await AddBrainMandateAllowDeletions().revert(on: db)
        try await AddBrainMandateAutoInclude().revert(on: db)
        try await BrainMandateGrantUnique().revert(on: db)
        let projects = [UUID(), UUID()]
        _ = try await insertOld(user: try user.requireID(), grant: try a.requireID(), projects: projects, revoked: Date(), on: db)
        try await BrainMandateGrantUnique().prepare(on: db)
        try await AddBrainMandateAutoInclude().prepare(on: db)
        try await AddBrainMandateAllowDeletions().prepare(on: db)
        let first = try await BrainMandate.query(on: db).first()
        let kept = try XCTUnwrap(first)
        XCTAssertNotNil(kept.revokedAt)
        XCTAssertEqual(kept.explicitProjects, projects)
    }
}
