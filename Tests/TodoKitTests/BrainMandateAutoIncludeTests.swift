import Fluent
import XCTVapor
@testable import TodoKit

/// Card 23CF1A21 (ADR 0032 addendum 11.12.2026): a new project joins the mandates of its owner that switched
/// "automatisch aufnehmen" on, however it was created, and the audit names the reason. Excluded projects (and everything below
/// a project the mandate does not cover) stay out; the switch is the person's alone (REST session, no MCP way).
final class BrainMandateAutoIncludeTests: XCTestCase {
    typealias Reply = (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)
    struct Env { let f: OAuthFixture; let brain: String; let brainGrant: UUID; let p1: UUID; let p2: UUID }
    static let scopes = CommandCenterTests.scopes + " projects:write"

    private func run(_ body: (Env) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        let t = try await f.tokens(scope: Self.scopes)
        let first = try await OAuthGrant.query(on: f.test.app.db).first()
        let grant = try XCTUnwrap(first?.id)
        let e = Env(f: f, brain: t.access, brainGrant: grant, p1: try f.project.requireID(), p2: try f.other.requireID())
        do { try await body(e) } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func rest(_ e: Env, _ m: HTTPMethod, _ path: String, _ body: [String: Any]? = nil) async throws -> Reply {
        try await e.f.test.json(m, path, body, token: e.f.session)
    }

    @discardableResult
    private func mandate(_ e: Env, projects: [UUID], auto: Bool? = nil, rule: [String: Any]? = nil) async throws -> [String: Any] {
        var body: [String: Any] = ["grantID": e.brainGrant.uuidString, "projectIDs": projects.map(\.uuidString)]
        if let auto { body["autoIncludeNewProjects"] = auto }
        if let rule { body["selection"] = rule }
        let r = try await rest(e, .PUT, "/v1/settings/brain-mandate", body)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return r.body ?? [:]
    }

    private func current(_ e: Env) async throws -> [String: Any] {
        let r = try await rest(e, .GET, "/v1/settings/brain-mandate")
        return try XCTUnwrap((r.body?["mandates"] as? [[String: Any]])?.first)
    }

    private func explicit(_ e: Env) async throws -> Set<UUID> {
        Set(((try await current(e))["explicitProjectIDs"] as? [String] ?? []).compactMap(UUID.init(uuidString:)))
    }

    private func newProject(_ e: Env, _ name: String, parent: UUID? = nil) async throws -> UUID {
        var body: [String: Any] = ["name": name]
        if let parent { body["parentID"] = parent.uuidString }
        let r = try await rest(e, .POST, "/v1/projects", body)
        XCTAssertTrue(r.status == .ok || r.status == .created, "\(r.status) \(r.body ?? [:])")
        return try XCTUnwrap((r.body?["id"] as? String).flatMap(UUID.init(uuidString:)))
    }

    private func mcpCreate(_ e: Env, _ name: String, parent: UUID? = nil) async throws -> UUID {
        var args: [String: Any] = ["name": name]
        if let parent { args["parentID"] = parent.uuidString }
        let r = try await e.f.rpc("tools/call", ["name": "create_project", "arguments": args], access: e.brain)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], "\(r.body ?? [:])")
        XCTAssertNotEqual(result["isError"] as? Bool, true, "\(result)")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
        return try XCTUnwrap(((json["project"] as? [String: Any])?["id"] as? String).flatMap(UUID.init(uuidString:)))
    }

    private func autoAudit(_ e: Env) async throws -> [[String: Any]] {
        let r = try await rest(e, .GET, "/v1/settings/brain-mandate/audit")
        return (r.body?["items"] as? [[String: Any]] ?? []).filter { $0["kind"] as? String == "mandate.project_auto_added" }
    }

    func testDefaultIsOffAndStaysUntouchedByOlderClients() async throws {
        try await run { e in
            let body = try await mandate(e, projects: [e.p1])
            XCTAssertEqual(body["autoIncludeNewProjects"] as? Bool, false)
            let made = try await newProject(e, "Neu")
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(made))
            let on = try await mandate(e, projects: [e.p1], auto: true)
            XCTAssertEqual(on["autoIncludeNewProjects"] as? Bool, true)
            // A request without the key (older client) keeps the switch as it is.
            let kept = try await mandate(e, projects: [e.p1])
            XCTAssertEqual(kept["autoIncludeNewProjects"] as? Bool, true)
        }
    }

    func testNewProjectCreatedByThePersonJoinsWithReasonInTheAudit() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let made = try await newProject(e, "Neu per PWA")
            let projects = try await explicit(e)
            XCTAssertEqual(projects, [e.p1, made])
            let rows = try await autoAudit(e)
            XCTAssertEqual(rows.count, 1)
            XCTAssertEqual((rows.first?["projectID"] as? String)?.lowercased(), made.uuidString.lowercased())
            XCTAssertEqual((rows.first?["grantID"] as? String)?.lowercased(), e.brainGrant.uuidString.lowercased())
            XCTAssertTrue((rows.first?["quote"] as? String ?? "").lowercased().contains("automatisch"), "\(rows)")
            // Befund 5 (Abnahme f-dfa0a4ec): the person created it in the app, so the protocol names the person, not the connection.
            let quote = rows.first?["quote"] as? String ?? ""
            XCTAssertTrue(quote.contains("von dir in der App angelegt"), quote)
            XCTAssertFalse(quote.contains("Verbindung"), quote)
        }
    }

    func testProjectCreatedViaMCPJoinsEvenInAllExceptMode() async throws {
        try await run { e in
            try await mandate(e, projects: [], auto: true, rule: ["mode": "all_except"])
            let made = try await mcpCreate(e, "Vom Agenten")
            let projects = try await explicit(e)
            XCTAssertTrue(projects.contains(made))
            let rows = try await autoAudit(e)
            XCTAssertEqual(rows.count, 1)
            XCTAssertTrue((rows.first?["quote"] as? String ?? "").contains("von einem Agenten per MCP angelegt"), "\(rows)")
            // Reachable by the mandate now (resolved list).
            let list = ((try await current(e))["projectIDs"] as? [String] ?? []).compactMap(UUID.init(uuidString:))
            XCTAssertTrue(list.contains(made))
        }
    }

    func testSwitchOffMeansNoInclusionAndNoAudit() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            try await mandate(e, projects: [e.p1], auto: false)
            let a = try await newProject(e, "A"); let b = try await mcpCreate(e, "B")
            let projects = try await explicit(e)
            XCTAssertTrue(projects.isDisjoint(with: [a, b]))
            let rows = try await autoAudit(e)
            XCTAssertTrue(rows.isEmpty)
        }
    }

    func testRevokedMandateTakesNothing() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let gone = try await rest(e, .DELETE, "/v1/settings/brain-mandate/\(e.brainGrant)")
            XCTAssertEqual(gone.status, .noContent)
            let made = try await newProject(e, "Nach Widerruf")
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(made))
            let rows = try await autoAudit(e)
            XCTAssertTrue(rows.isEmpty)
        }
    }

    func testExcludedProjectsAndEverythingBelowStayOut() async throws {
        try await run { e in
            // p2 plays "Kubus-Org"/"FISI", privat plays "Privat": both excluded by the person.
            let privat = try await newProject(e, "Privat")
            try await mandate(e, projects: [e.p1], auto: true, rule: ["mode": "all_except", "excludedProjectIDs": [e.p2.uuidString, privat.uuidString]])
            let belowExcluded = try await newProject(e, "Unter FISI", parent: e.p2)
            let belowPrivat = try await newProject(e, "Unter Privat", parent: privat)
            let belowCovered = try await newProject(e, "Unter Abgedecktem", parent: e.p1)
            let root = try await newProject(e, "Wurzel")
            let projects = try await explicit(e)
            XCTAssertTrue(projects.isDisjoint(with: [belowExcluded, belowPrivat]), "\(projects)")
            XCTAssertTrue(projects.isSuperset(of: [belowCovered, root]), "\(projects)")
            let rows = try await autoAudit(e)
            XCTAssertEqual(rows.count, 2)
        }
    }

    func testProjectBelowAnUncoveredProjectStaysOutInSelectedMode() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let below = try await newProject(e, "Unter nicht Aufgenommenem", parent: e.p2)
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(below))
            let rows = try await autoAudit(e)
            XCTAssertTrue(rows.isEmpty)
        }
    }

    func testFullMandateRefusesWithOneProtocolRowPerDay() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let found = try await BrainMandate.query(on: e.f.test.app.db).first()
            let row = try XCTUnwrap(found)
            // Fill the list up to the limit with the person's own (deleted-free) ids: the limit counts entries, not readability.
            row.explicitProjects = [e.p1] + (1..<BrainMandateLimits.maxProjects).map { _ in UUID() }
            try await row.save(on: e.f.test.app.db)
            let a = try await newProject(e, "Zu viel 1"); let b = try await newProject(e, "Zu viel 2")
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(a) || projects.contains(b))
            let rows = (try await rest(e, .GET, "/v1/settings/brain-mandate/audit")).body?["items"] as? [[String: Any]] ?? []
            XCTAssertEqual(rows.filter { $0["kind"] as? String == "mandate.project_auto_skipped" }.count, 1)
            XCTAssertTrue(rows.filter { $0["kind"] as? String == "mandate.project_auto_added" }.isEmpty)
        }
    }

    func testProjectOfAnotherOwnerNeverJoins() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let other = User(displayName: "Other", isAdmin: false); try await other.save(on: e.f.test.app.db)
            let theirs = try await PlanningOperations.createProject(user: other, db: e.f.test.app.db, body: CreateProjectRequest(name: "Fremd", parentID: nil, description: nil, color: nil))
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(try theirs.requireID()))
        }
    }

    func testDeselectedProjectDoesNotComeBackAndNoMCPWayChangesTheSwitch() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1], auto: true)
            let made = try await newProject(e, "Wieder raus")
            try await mandate(e, projects: [e.p1])
            let projects = try await explicit(e)
            XCTAssertFalse(projects.contains(made))
            // The OAuth token cannot write the settings (session only), nor is there an MCP tool for it.
            let viaToken = try await e.f.test.json(.PUT, "/v1/settings/brain-mandate",
                ["grantID": e.brainGrant.uuidString, "projectIDs": [e.p1.uuidString], "autoIncludeNewProjects": false], token: e.brain)
            XCTAssertTrue([.unauthorized, .forbidden].contains(viaToken.status), "\(viaToken.status)")
            let tools = try await e.f.rpc("tools/list", [:], access: e.brain)
            let names = ((tools.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]] ?? []).compactMap { $0["name"] as? String }
            XCTAssertFalse(names.contains { $0.contains("mandate") || $0.contains("auto_include") }, "\(names)")
            // An MCP-made project cannot flip it on either: still off after a fresh mandate without the key.
            try await mandate(e, projects: [e.p1], auto: false)
            let c = try await mcpCreate(e, "Agent")
            let again = try await explicit(e)
            XCTAssertFalse(again.contains(c))
        }
    }

    func testBackfilledColumnMigratesExistingMandatesAsOff() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1])
            let found = try await BrainMandate.query(on: e.f.test.app.db).first()
            let row = try XCTUnwrap(found)
            XCTAssertFalse(row.autoIncludeNewProjects)
        }
    }
}
