import Fluent
import XCTVapor
@testable import TodoKit

/// Card 5DE65616 (ADR 0032 addendum 3.12.2026): a connection with a brain mandate asks for a new sign-in of a service
/// (`request_connection`); the person confirms with one tap in the app (confirmation request, ADR 0026) and only then the
/// connection is renewed (same grant, no duplicate) or created. The service fetches its tokens with the device code
/// (RFC 8628 grant type). `revoke_connection` ends duplicates. Everything runs through `/mcp`, REST and `/oauth/token`.
final class ConnectionRequestTests: XCTestCase {
    struct Env {
        let f: OAuthFixture
        let brain: String, watcher: String
        let brainGrant: UUID, watcherGrant: UUID
        let p1: UUID, p2: UUID
        let strangerGrant: UUID
    }

    private static let scopes = "projects:read projects:write tasks:read tasks:write comments:write"
    private static let deviceGrant = "urn:ietf:params:oauth:grant-type:device_code"

    private func env() async throws -> Env {
        let f = try await OAuthFixture.make()
        let b = try await f.tokens(scope: Self.scopes)
        let gB = try unwrap(try await OAuthGrant.query(on: f.test.app.db).first())
        let w = try await f.tokens(scope: "projects:read tasks:read")
        let gW = try unwrap(try await OAuthGrant.query(on: f.test.app.db).filter(\.$id != gB.requireID()).first())
        gW.name = "Wächter (Mac)"; try await gW.save(on: f.test.app.db)
        let stranger = User(displayName: "Stranger", isAdmin: false); try await stranger.save(on: f.test.app.db)
        let foreign = OAuthGrant(userID: try stranger.requireID(), clientID: gB.clientID, resource: gB.resource, scopes: ["projects:read"],
                                 projects: [], name: "Wächter (Mac)")
        try await foreign.save(on: f.test.app.db)
        return Env(f: f, brain: b.access, watcher: w.access, brainGrant: try gB.requireID(), watcherGrant: try gW.requireID(),
                   p1: try f.project.requireID(), p2: try f.other.requireID(), strangerGrant: try foreign.requireID())
    }

    private func unwrap<T>(_ value: T?, file: StaticString = #filePath, line: UInt = #line) throws -> T { try XCTUnwrap(value, file: file, line: line) }

    private func run(_ body: (Env) async throws -> Void) async throws {
        let e = try await env()
        do { try await body(e) } catch { await e.f.test.shutdown(); throw error }
        await e.f.test.shutdown()
    }

    private func call(_ e: Env, _ token: String, _ name: String, _ args: [String: Any]) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        let r = try await e.f.rpc("tools/call", ["name": name, "arguments": args], access: token)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], "no result for \(name): \(r.body ?? [:])")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return (result["isError"] as? Bool ?? false, text, try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
    }

    private func mandate(_ e: Env, projects: [UUID]? = nil) async throws {
        let r = try await e.f.test.json(.PUT, "/v1/settings/brain-mandate",
            ["grantID": e.brainGrant.uuidString, "projectIDs": (projects ?? [e.p1, e.p2]).map(\.uuidString)], token: e.f.session)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func request(_ e: Env, _ args: [String: Any], token: String? = nil) async throws -> (isError: Bool, text: String, json: [String: Any]?) {
        var a = args
        if a["quote"] == nil { a["quote"] = "Lino: melde den Wächter neu an und gib ihm Excluded frei" }
        return try await call(e, token ?? e.brain, "request_connection", a)
    }

    private func poll(_ e: Env, device: String, client: String) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await e.f.test.json(.POST, "/oauth/token", ["grant_type": Self.deviceGrant, "client_id": client, "device_code": device,
                                                                "resource": e.f.test.settings.oauthResource])
        return (r.status, r.body)
    }

    private func pending(_ e: Env) async throws -> [[String: Any]] {
        let r = try await e.f.test.json(.GET, "/v1/action-requests?state=pending", token: e.f.session)
        XCTAssertEqual(r.status, .ok)
        return (r.list ?? []).filter { $0["tool"] as? String == "connect_service" }
    }

    private func decide(_ e: Env, _ id: String, _ kind: String) async throws -> [String: Any]? {
        let r = try await e.f.test.json(.POST, "/v1/action-requests/\(id)/\(kind)", token: e.f.session)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return r.body
    }

    private func grantsOfPerson(_ e: Env) async throws -> [OAuthGrant] {
        try await OAuthGrant.query(on: e.f.test.app.db).filter(\.$userID == e.f.user.requireID()).all()
    }

    private func audit(_ e: Env) async throws -> [[String: Any]] {
        let r = try await e.f.test.json(.GET, "/v1/settings/brain-mandate/audit", token: e.f.session)
        return r.body?["items"] as? [[String: Any]] ?? []
    }

    // MARK: Renew without a duplicate

    func testRenewByNameKeepsTheConnectionAndAddsTheProjectAfterTheTap() async throws {
        try await run { e in
            try await mandate(e)
            let before = try await grantsOfPerson(e).count
            let r = try await request(e, ["name": "wächter (mac)", "addProjectIDs": [e.p2.uuidString]])
            XCTAssertFalse(r.isError, r.text)
            let body = try XCTUnwrap(r.json)
            XCTAssertEqual(body["mode"] as? String, "renew")
            XCTAssertEqual(body["grantID"] as? String, e.watcherGrant.uuidString)
            XCTAssertEqual(body["state"] as? String, "pending")
            XCTAssertEqual(body["grantType"] as? String, Self.deviceGrant)
            let device = try XCTUnwrap(body["deviceCode"] as? String), client = try XCTUnwrap(body["clientID"] as? String)
            let requestID = try XCTUnwrap(body["actionRequestID"] as? String)

            // Nothing happens before the tap: the service waits, the old connection still works with its old projects.
            let early = try await poll(e, device: device, client: client)
            XCTAssertEqual(early.status, .badRequest)
            XCTAssertEqual(early.body?["error"] as? String, "authorization_pending")
            let current = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertFalse(current.explicitProjects.contains(e.p2))

            // The person sees one confirmation card that names the connection, the new project and that it is no new one.
            let cards = try await pending(e)
            XCTAssertEqual(cards.count, 1)
            let summary = try XCTUnwrap(cards.first?["summary"] as? String)
            XCTAssertTrue(summary.contains("Wächter (Mac)"), summary)
            XCTAssertTrue(summary.contains("Excluded"), summary)
            XCTAssertTrue(summary.contains("keine neue Verbindung"), summary)
            XCTAssertEqual((cards.first?["impact"] as? [String: Any])?["targetType"] as? String, "connection")

            let done = try await decide(e, requestID, "confirm")
            XCTAssertEqual(done?["state"] as? String, "executed", "\(done ?? [:])")
            XCTAssertEqual((done?["result"] as? [String: Any])?["code"] as? String, "connection_renewed")

            // Same connection, one more project, no new row.
            let countAfter = try await grantsOfPerson(e).count
            XCTAssertEqual(countAfter, before)
            let renewed = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertTrue(renewed.explicitProjects.contains(e.p2))
            XCTAssertTrue(renewed.explicitProjects.contains(e.p1))
            XCTAssertFalse(renewed.revoked)

            // The old tokens of the service are gone (without revoking the connection); the device code gives new ones once.
            let old = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(old.status, .unauthorized)
            let tokens = try await poll(e, device: device, client: client)
            XCTAssertEqual(tokens.status, .ok, "\(tokens.body ?? [:])")
            let access = try XCTUnwrap(tokens.body?["access_token"] as? String)
            XCTAssertNotNil(tokens.body?["refresh_token"] as? String)
            let projects = try await call(e, access, "list_projects", [:])
            XCTAssertTrue(projects.text.contains(e.p2.uuidString), projects.text)
            let again = try await poll(e, device: device, client: client)
            XCTAssertEqual(again.body?["error"] as? String, "invalid_grant")
            let afterPoll = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertFalse(afterPoll.revoked, "a second poll must not revoke")

            let rows = try await audit(e).filter { $0["kind"] as? String == "connection.renewed" }
            XCTAssertEqual(rows.count, 1)
            XCTAssertEqual(rows.first?["quote"] as? String, "Lino: melde den Wächter neu an und gib ihm Excluded frei")
            XCTAssertEqual(rows.first?["subjectID"] as? String, e.watcherGrant.uuidString)
        }
    }

    func testRenewRevivesAConnectionEndedByReplayDetection() async throws {
        try await run { e in
            try await mandate(e)
            let w = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            w.revoke(.replay); try await w.save(on: e.f.test.app.db)
            let r = try await request(e, ["grantID": e.watcherGrant.uuidString])
            XCTAssertFalse(r.isError, r.text)
            XCTAssertEqual(r.json?["mode"] as? String, "renew")
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            let tokens = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(tokens.status, .ok, "\(tokens.body ?? [:])")
            let revived = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertFalse(revived.revoked)
            XCTAssertNil(revived.revokedReason)
        }
    }

    func testANewConnectionIsCreatedOnlyWhenNoneHasTheName() async throws {
        try await run { e in
            try await mandate(e)
            let before = try await grantsOfPerson(e).count
            let r = try await request(e, ["name": "Chat-Wächter", "scopes": ["projects:read", "tasks:read"], "addProjectIDs": [e.p1.uuidString]])
            XCTAssertFalse(r.isError, r.text)
            XCTAssertEqual(r.json?["mode"] as? String, "create")
            XCTAssertNil(r.json?["grantID"] as? String)
            let summary = try unwrap(try await pending(e).first?["summary"] as? String)
            XCTAssertTrue(summary.contains("Neue Verbindung"), summary)
            let done = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            XCTAssertEqual((done?["result"] as? [String: Any])?["code"] as? String, "connection_created")
            let grants = try await grantsOfPerson(e)
            XCTAssertEqual(grants.count, before + 1)
            let created = try XCTUnwrap(grants.first { $0.name == "Chat-Wächter" })
            XCTAssertEqual(Set(created.scopes), ["projects:read", "tasks:read"])
            XCTAssertEqual(created.explicitProjects, [e.p1])
            let tokens = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(tokens.status, .ok, "\(tokens.body ?? [:])")

            // Asking again under the same name renews that connection instead of adding a second one.
            let second = try await request(e, ["name": "Chat-Wächter"])
            XCTAssertEqual(second.json?["mode"] as? String, "renew", second.text)
            XCTAssertEqual(second.json?["grantID"] as? String, try created.requireID().uuidString)
        }
    }

    func testRejectedRequestGivesNoTokensAndChangesNothing() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            let rejected = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "reject")
            XCTAssertEqual(rejected?["state"] as? String, "rejected")
            let denied = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(denied.body?["error"] as? String, "access_denied")
            let current = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertFalse(current.explicitProjects.contains(e.p2))
            let ok = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(ok.status, .ok, "the old connection keeps working")
        }
    }

    func testARepeatedRequestReplacesTheOpenOne() async throws {
        try await run { e in
            try await mandate(e)
            let first = try await request(e, ["name": "Wächter (Mac)"])
            let second = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            XCTAssertNotEqual(first.json?["actionRequestID"] as? String, second.json?["actionRequestID"] as? String)
            let cards = try await pending(e)
            XCTAssertEqual(cards.compactMap { $0["id"] as? String }, [try XCTUnwrap(second.json?["actionRequestID"] as? String)])
            let stale = try await poll(e, device: try XCTUnwrap(first.json?["deviceCode"] as? String), client: try XCTUnwrap(first.json?["clientID"] as? String))
            XCTAssertEqual(stale.body?["error"] as? String, "expired_token")
        }
    }

    // MARK: Rules

    func testDuplicatesByNameMustBeResolvedFirst() async throws {
        try await run { e in
            try await mandate(e)
            let w = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            let twin = OAuthGrant(userID: w.userID, clientID: w.clientID, resource: w.resource, scopes: w.scopes, projects: [e.p1], name: "Wächter (Mac)")
            try await twin.save(on: e.f.test.app.db)
            let ambiguous = try await request(e, ["name": "Wächter (Mac)"])
            XCTAssertTrue(ambiguous.isError)
            XCTAssertEqual(ambiguous.text, "connection_ambiguous")

            // The brain ends the duplicate itself (audited), then the request finds exactly one.
            let revoked = try await call(e, e.brain, "revoke_connection", ["grantID": try twin.requireID().uuidString, "quote": "Lino: räum die Dubletten auf"])
            XCTAssertFalse(revoked.isError, revoked.text)
            let gone = try unwrap(try await OAuthGrant.find(twin.requireID(), on: e.f.test.app.db))
            XCTAssertTrue(gone.revoked)
            XCTAssertEqual(gone.revokedReason, "person")
            let revokedRows = try await audit(e).filter { $0["kind"] as? String == "connection.revoked" }
            XCTAssertEqual(revokedRows.count, 1)
            let ok = try await request(e, ["name": "Wächter (Mac)"])
            XCTAssertEqual(ok.json?["grantID"] as? String, e.watcherGrant.uuidString, ok.text)
        }
    }

    func testRequestRules() async throws {
        try await run { e in
            let none = try await request(e, ["name": "Wächter (Mac)"])
            XCTAssertEqual(none.text, "brain_mandate_required")
            try await mandate(e, projects: [e.p1])
            let outside = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            XCTAssertEqual(outside.text, "outside_brain_mandate")
            let noQuote = try await call(e, e.brain, "request_connection", ["name": "Wächter (Mac)", "quote": "  "])
            XCTAssertEqual(noQuote.text, "quote_required")
            let own = try await request(e, ["grantID": e.brainGrant.uuidString])
            XCTAssertEqual(own.text, "cannot_change_own_connection")
            let foreign = try await request(e, ["grantID": e.strangerGrant.uuidString])
            XCTAssertEqual(foreign.text, "not_found")
            let badScope = try await request(e, ["name": "Neu", "scopes": ["root"], "addProjectIDs": [e.p1.uuidString]])
            XCTAssertEqual(badScope.text, "invalid_scope")
            let noName = try await request(e, [:])
            XCTAssertEqual(noName.text, "invalid_name")
            let w = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            w.revoke(.person); try await w.save(on: e.f.test.app.db)
            let byPerson = try await request(e, ["grantID": e.watcherGrant.uuidString])
            XCTAssertEqual(byPerson.text, "grant_revoked")
            // A connection the person revoked never counts as a match by name: a new one is proposed.
            let fresh = try await request(e, ["name": "Wächter (Mac)", "scopes": ["projects:read"], "addProjectIDs": [e.p1.uuidString]])
            XCTAssertEqual(fresh.json?["mode"] as? String, "create", fresh.text)
            let ownRevoke = try await call(e, e.brain, "revoke_connection", ["grantID": e.brainGrant.uuidString, "quote": "weg"])
            XCTAssertEqual(ownRevoke.text, "cannot_change_own_connection")
        }
    }

    func testMandateRevokedBeforeTheTapFailsTheRequest() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            _ = try await e.f.test.json(.DELETE, "/v1/settings/brain-mandate", token: e.f.session)
            let done = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            XCTAssertEqual(done?["state"] as? String, "failed")
            XCTAssertEqual((done?["result"] as? [String: Any])?["code"] as? String, "brain_mandate_required")
            let denied = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(denied.body?["error"] as? String, "access_denied")
            let current = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertFalse(current.explicitProjects.contains(e.p2))
        }
    }

    func testDeviceCodeNeedsTheRightClient() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)"])
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            let wrong = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: UUID().uuidString)
            XCTAssertEqual(wrong.body?["error"] as? String, "invalid_grant")
            let unknown = try await poll(e, device: "nope", client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(unknown.body?["error"] as? String, "invalid_grant")
            let right = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(right.status, .ok, "\(right.body ?? [:])")
        }
    }
}
