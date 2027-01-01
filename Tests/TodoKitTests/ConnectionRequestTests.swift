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
            XCTAssertTrue(summary.contains("Es entsteht keine neue Verbindung"), summary)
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

            // Until the service collects, its old sign-in keeps working and the app says it waits (finding 4, round 1).
            let stillOld = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(stillOld.status, .ok, "the old sign-in must work until the service collects the new one")
            let waiting = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual((waiting["sign_in"] as? [String: Any])?["state"] as? String, "waiting", "\(waiting)")
            let tokens = try await poll(e, device: device, client: client)
            XCTAssertEqual(tokens.status, .ok, "\(tokens.body ?? [:])")
            let access = try XCTUnwrap(tokens.body?["access_token"] as? String)
            XCTAssertNotNil(tokens.body?["refresh_token"] as? String)
            // Collected: the old tokens end now (without revoking the connection); the app says the service signed in.
            let old = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(old.status, .unauthorized)
            let collected = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual((collected["sign_in"] as? [String: Any])?["state"] as? String, "collected", "\(collected)")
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
            XCTAssertTrue(summary.contains("die neue Verbindung „Chat-Wächter“ anlegen"), summary)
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

    /// V2 (Lino 4.12.: „Keine Sperrliste, du streichst im Antrag“): the card lists the requested projects; the person drops
    /// some before the tap and the connection gets only the rest. The decided request names only what was granted.
    func testThePersonStrikesProjectsInTheRequestBeforeTheTap() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Chat-Wächter", "scopes": ["projects:read", "tasks:read"],
                                          "addProjectIDs": [e.p1.uuidString, e.p2.uuidString]])
            XCTAssertFalse(r.isError, r.text)
            let id = try XCTUnwrap(r.json?["actionRequestID"] as? String)
            let cards = try await pending(e)
            let card = try XCTUnwrap(cards.first)
            let listed = try XCTUnwrap((card["impact"] as? [String: Any])?["projects"] as? [[String: Any]], "\(card)")
            XCTAssertEqual(Set(listed.compactMap { $0["id"] as? String }), [e.p1.uuidString, e.p2.uuidString])
            let struckName = try XCTUnwrap(listed.first { $0["id"] as? String == e.p2.uuidString }?["name"] as? String)

            // Only projects of the request can be struck.
            let stranger = try await e.f.test.json(.POST, "/v1/action-requests/\(id)/confirm", ["dropProjectIDs": [UUID().uuidString]], token: e.f.session)
            XCTAssertEqual(stranger.status, .badRequest)
            XCTAssertEqual(stranger.body?["reason"] as? String, "invalid_projects", "\(stranger.body ?? [:])")
            let stillOpen = try await pending(e)
            XCTAssertEqual(stillOpen.count, 1, "a refused strike leaves the request open")

            let done = try await e.f.test.json(.POST, "/v1/action-requests/\(id)/confirm", ["dropProjectIDs": [e.p2.uuidString]], token: e.f.session)
            XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
            XCTAssertEqual((done.body?["result"] as? [String: Any])?["code"] as? String, "connection_created")
            let summary = try XCTUnwrap(done.body?["summary"] as? String)
            let consequence = try XCTUnwrap(summary.components(separatedBy: "Begründung").first)
            XCTAssertFalse(consequence.contains(struckName), summary)
            XCTAssertEqual(((done.body?["impact"] as? [String: Any])?["projects"] as? [[String: Any]])?.count, 1)
            let grants = try await grantsOfPerson(e)
            let created = try XCTUnwrap(grants.first { $0.name == "Chat-Wächter" })
            XCTAssertEqual(created.explicitProjects, [e.p1])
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
            XCTAssertEqual(gone.revokedReason, "brain")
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

    // MARK: Nachforderung f-97ce0d65 round 1

    private func grantJSON(_ e: Env, _ id: UUID) async throws -> [String: Any] {
        let r = try await e.f.test.json(.GET, "/oauth/grants", token: e.f.session)
        XCTAssertEqual(r.status, .ok)
        return try XCTUnwrap((r.list ?? []).first { $0["id"] as? String == id.uuidString }, "grant \(id) missing")
    }

    private func undo(_ e: Env, _ auditID: String) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await e.f.test.json(.POST, "/v1/settings/brain-mandate/audit/\(auditID)/undo", token: e.f.session)
        return (r.status, r.body)
    }

    /// S3 and S1: removing only takes rights away, so the brain may remove projects outside its mandate; it sees them in
    /// list_connections (`otherProjects`). Adding stays limited to the mandate.
    func testBrainRemovesAProjectOutsideItsMandateAndSeesIt() async throws {
        try await run { e in
            let w = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            w.explicitProjects = [e.p1, e.p2]; try await w.save(on: e.f.test.app.db)
            try await mandate(e, projects: [e.p1])
            let listed = try await call(e, e.brain, "list_connections", [:])
            XCTAssertFalse(listed.isError, listed.text)
            let rows = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(listed.text.utf8)) as? [[String: Any]])
            let watcher = try XCTUnwrap(rows.first { $0["grantID"] as? String == e.watcherGrant.uuidString })
            XCTAssertEqual((watcher["projects"] as? [[String: Any]])?.compactMap { $0["id"] as? String }, [e.p1.uuidString])
            XCTAssertEqual((watcher["otherProjects"] as? [[String: Any]])?.compactMap { $0["id"] as? String }, [e.p2.uuidString], listed.text)

            let addOutside = try await call(e, e.brain, "set_connection_projects", ["grantID": e.watcherGrant.uuidString,
                "addProjectIDs": [e.p2.uuidString], "quote": "Lino: gib dem Wächter Excluded"])
            XCTAssertEqual(addOutside.text, "outside_brain_mandate")
            let removed = try await call(e, e.brain, "set_connection_projects", ["grantID": e.watcherGrant.uuidString,
                "removeProjectIDs": [e.p2.uuidString], "quote": "Lino: nimm Kubus-Org aus dem Wächter"])
            XCTAssertFalse(removed.isError, removed.text)
            XCTAssertEqual(removed.json?["removed"] as? [String], [e.p2.uuidString])
            let after = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            let v1 = try await after.resolveProjects(on: e.f.test.app.db).contains(e.p2)
            XCTAssertFalse(v1)
            let v2 = try await audit(e).first { $0["kind"] as? String == "connection.project_removed" }
            let row = try XCTUnwrap(v2)
            XCTAssertEqual(row["quote"] as? String, "Lino: nimm Kubus-Org aus dem Wächter")
            XCTAssertEqual(row["subjectName"] as? String, "Wächter (Mac)")
            XCTAssertEqual(row["projectName"] as? String, "Excluded")
            XCTAssertEqual(row["undoable"] as? Bool, true)

            // Undo puts the project back (the person can read it), once.
            let back = try await undo(e, try XCTUnwrap(row["id"] as? String))
            XCTAssertEqual(back.status, .ok, "\(back.body ?? [:])")
            let restored = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            let v3 = try await restored.resolveProjects(on: e.f.test.app.db).contains(e.p2)
            XCTAssertTrue(v3)
            let twice = try await undo(e, try XCTUnwrap(row["id"] as? String))
            XCTAssertEqual(twice.status, .conflict)
            XCTAssertEqual(twice.body?["reason"] as? String, "already_undone")
            let v4 = try await audit(e).first { $0["kind"] as? String == "connection.project_removed" }
            let marked = try XCTUnwrap(v4)
            XCTAssertNotNil(marked["undoneAt"] as? String)
            XCTAssertEqual(marked["undoable"] as? Bool, false)
        }
    }

    /// Finding 1: a revocation by the brain is marked as such, shows who, when and the quote, and can be restored.
    func testRevocationByTheBrainIsVisibleAndCanBeRestored() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await call(e, e.brain, "revoke_connection", ["grantID": e.watcherGrant.uuidString, "quote": "Lino: räum die Dubletten auf"])
            XCTAssertFalse(r.isError, r.text)
            let gone = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(gone.status, .unauthorized)
            let g = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual(g["revoked_reason"] as? String, "brain")
            XCTAssertNotNil(g["revoked_at"] as? String)
            let info = try XCTUnwrap(g["brain_revocation"] as? [String: Any], "\(g)")
            XCTAssertEqual(info["quote"] as? String, "Lino: räum die Dubletten auf")
            XCTAssertEqual(info["undoable"] as? Bool, true)
            XCTAssertFalse((info["by_name"] as? String ?? "").isEmpty)
            let v5 = try await audit(e).first { $0["kind"] as? String == "connection.revoked" }
            let row = try XCTUnwrap(v5)
            XCTAssertEqual(row["subjectName"] as? String, "Wächter (Mac)")
            XCTAssertTrue(row["projectName"] is NSNull || row["projectName"] == nil, "\(row)")
            XCTAssertEqual(row["id"] as? String, info["audit_id"] as? String)

            let back = try await undo(e, try XCTUnwrap(info["audit_id"] as? String))
            XCTAssertEqual(back.status, .ok, "\(back.body ?? [:])")
            let ok = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(ok.status, .ok, "the service's sign-in works again after restoring")
            let restored = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual(restored["revoked"] as? Bool, false)

            // A connection the person revoked herself is not restorable through the brain's protocol.
            let w = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            w.revoke(.person); try await w.save(on: e.f.test.app.db)
            let again = try await call(e, e.brain, "revoke_connection", ["grantID": e.watcherGrant.uuidString, "quote": "nochmal"])
            XCTAssertFalse(again.isError, again.text)
            let still = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            XCTAssertEqual(still.revokedReason, "person", "the person's own revocation stays hers")
            let v6 = try await audit(e).first { $0["kind"] as? String == "connection.revoked" && $0["undoneAt"] is NSNull }
            let second = try XCTUnwrap(v6)
            XCTAssertEqual(second["undoable"] as? Bool, false)
        }
    }

    /// Finding 5: a renewal shows what changed and can be undone (added projects and rights go away, the sign-in stays).
    func testRenewalShowsTheChangeAndCanBeUndone() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString], "scopes": ["tasks:write"]])
            XCTAssertFalse(r.isError, r.text)
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            let g = try await grantJSON(e, e.watcherGrant)
            let change = try XCTUnwrap(g["brain_change"] as? [String: Any], "\(g)")
            XCTAssertEqual(change["kind"] as? String, "connection.renewed")
            XCTAssertEqual(change["added_project_ids"] as? [String], [e.p2.uuidString])
            XCTAssertEqual(change["added_scopes"] as? [String], ["tasks:write"])
            XCTAssertEqual(change["undoable"] as? Bool, true)
            let v7 = try await audit(e).first { $0["kind"] as? String == "connection.renewed" }
            let row = try XCTUnwrap(v7)
            XCTAssertEqual(row["addedScopes"] as? [String], ["tasks:write"])

            let back = try await undo(e, try XCTUnwrap(change["audit_id"] as? String))
            XCTAssertEqual(back.status, .ok, "\(back.body ?? [:])")
            let after = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            let v8 = try await after.resolveProjects(on: e.f.test.app.db).contains(e.p2)
            XCTAssertFalse(v8)
            XCTAssertFalse(after.scopes.contains("tasks:write"))
            XCTAssertTrue(after.scopes.contains("tasks:read"))
            XCTAssertFalse(after.revoked)
            let cleared = try await grantJSON(e, e.watcherGrant)
            XCTAssertTrue(cleared["brain_change"] is NSNull || cleared["brain_change"] == nil, "\(cleared)")
        }
    }

    /// Finding 4: when the service never collects, the old sign-in keeps working and the app says so.
    func testMissedCollectionKeepsTheOldSignIn() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)"])
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            for s in try await OAuthSecret.query(on: e.f.test.app.db).filter(\.$kind == "device").all() {
                s.expiresAt = Date().addingTimeInterval(-60); try await s.save(on: e.f.test.app.db)
            }
            let g = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual((g["sign_in"] as? [String: Any])?["state"] as? String, "missed", "\(g)")
            let ok = try await e.f.rpc("tools/list", access: e.watcher)
            XCTAssertEqual(ok.status, .ok)
        }
    }

    /// Round 2 finding 3: the card reads as in chapter 8.4, and a failure names the project the brain has no mandate for any more.
    func testRequestAndFailureTextsNameConnectionAndProject() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            let cards = try await pending(e)
            let summary = try XCTUnwrap(cards.first?["summary"] as? String)
            let p2Name = try unwrap(try await Project.find(e.p2, on: e.f.test.app.db)).name
            XCTAssertTrue(summary.hasPrefix("Das Brain möchte „Wächter (Mac)“ neu anmelden und \(p2Name) hinzufügen. Es entsteht keine neue Verbindung."), summary)
            try await mandate(e, projects: [e.p1])
            let failed = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            XCTAssertEqual(failed?["state"] as? String, "failed", "\(failed ?? [:])")
            let result = try XCTUnwrap(failed?["result"] as? [String: Any])
            XCTAssertEqual(result["code"] as? String, "outside_brain_mandate")
            XCTAssertEqual(result["projectNames"] as? [String], [p2Name])
        }
    }

    /// Round 3 nit 6: one right reads singular and quoted, several are listed with „und“, in the case the sentence needs.
    func testRightsReadAsNamesInTheRequestText() {
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["attachments:read"], dative: false), "das Recht „Anhänge lesen“")
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["attachments:read"], dative: true), "dem Recht „Anhänge lesen“")
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["projects:read", "tasks:read", "attachments:read"], dative: false),
                       "die Rechte „Deine Projekte lesen“, „Aufgaben, Spalten und Planung lesen“ und „Anhänge lesen“")
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["projects:read", "tasks:read"], dative: true), "den Rechten „Deine Projekte lesen“ und „Aufgaben, Spalten und Planung lesen“")
        // R5 finding 1: the order of the connection row and the protocol (OAuthController.scopes), whatever order is passed.
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["comments:write", "tasks:read"], dative: true), "den Rechten „Aufgaben, Spalten und Planung lesen“ und „Kommentare und Rückfragen schreiben“")
        XCTAssertEqual(ConnectionRequestService.rightsPhrase(["x:y", "attachments:read", "projects:read"], dative: false), "die Rechte „Deine Projekte lesen“, „Anhänge lesen“ und „x:y“")
    }

    /// Round 2 finding 3: a rejected request stands in the protocol with name and quote; it changes nothing, so nothing to undo.
    func testARejectedRequestIsInTheProtocol() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "reject")
            let found = try await audit(e).first { $0["kind"] as? String == "connection.request_rejected" }
            let row = try XCTUnwrap(found)
            XCTAssertEqual(row["subjectName"] as? String, "Wächter (Mac)")
            XCTAssertEqual(row["quote"] as? String, "Lino: melde den Wächter neu an und gib ihm Excluded frei")
            XCTAssertEqual(row["undoable"] as? Bool, false)
            XCTAssertNil(row["addedScopes"] as? [String])
            XCTAssertNil(row["undoUntil"] as? String)
        }
    }

    /// Round 2 findings 2 and 4: every connection carries its creation date (two same-name connections can be told apart)
    /// and every undoable change says until when it can be undone.
    func testCreationDateAndUndoDeadlineAreVisible() async throws {
        try await run { e in
            try await mandate(e)
            let g = try await grantJSON(e, e.watcherGrant)
            XCTAssertNotNil(g["created_at"] as? String, "\(g)")
            _ = try await call(e, e.brain, "revoke_connection", ["grantID": e.watcherGrant.uuidString, "quote": "Lino: räum auf"])
            let revoked = try await grantJSON(e, e.watcherGrant)
            let info = try XCTUnwrap(revoked["brain_revocation"] as? [String: Any])
            let until = try XCTUnwrap((info["undo_until"] as? String).flatMap { ISO8601DateFormatter().date(from: $0) }, "\(info)")
            XCTAssertEqual(until.timeIntervalSinceNow, BrainConnectionUndo.window, accuracy: 120)
            let found = try await audit(e).first { $0["kind"] as? String == "connection.revoked" }
            let row = try XCTUnwrap(found)
            XCTAssertNotNil(row["subjectCreatedAt"], "\(row)")
            XCTAssertNotNil(row["undoUntil"], "\(row)")
        }
    }

    /// Round 2 finding 3: after the service collected its new sign-in the connection says so ("Dienst angemeldet um …").
    func testCollectedSignInIsShown() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            _ = try await decide(e, try XCTUnwrap(r.json?["actionRequestID"] as? String), "confirm")
            let waiting = try await grantJSON(e, e.watcherGrant)
            XCTAssertEqual((waiting["sign_in"] as? [String: Any])?["state"] as? String, "waiting")
            XCTAssertNotNil((waiting["sign_in"] as? [String: Any])?["confirmed_at"] as? String)
            let tokens = try await poll(e, device: try XCTUnwrap(r.json?["deviceCode"] as? String), client: try XCTUnwrap(r.json?["clientID"] as? String))
            XCTAssertEqual(tokens.status, .ok, "\(tokens.body ?? [:])")
            let g = try await grantJSON(e, e.watcherGrant)
            let signIn = try XCTUnwrap(g["sign_in"] as? [String: Any], "\(g)")
            XCTAssertEqual(signIn["state"] as? String, "collected")
            XCTAssertNotNil(signIn["at"] as? String)
            XCTAssertNotNil(g["brain_change"] as? [String: Any], "the change box stays, so the person sees what is new")
        }
    }

    func testUndoRules() async throws {
        try await run { e in
            let unknown = try await undo(e, UUID().uuidString)
            XCTAssertEqual(unknown.status, .notFound)
            let noSession = try await e.f.test.json(.POST, "/v1/settings/brain-mandate/audit/\(UUID().uuidString)/undo")
            XCTAssertEqual(noSession.status, .unauthorized)
        }
    }

    /// Finding 6: the Apple push of a sign-in request names the connection.
    func testPushTextNamesTheConnection() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)"])
            let request = try unwrap(try await ActionRequest.find(UUID(uuidString: try XCTUnwrap(r.json?["actionRequestID"] as? String)), on: e.f.test.app.db))
            let text = PushDelivery.confirmationText(request, german: true)
            XCTAssertEqual(text.title, "Verbindung anmelden")
            XCTAssertTrue(text.body.contains("„Wächter (Mac)“ neu anmelden"), text.body)
        }
    }

    // MARK: Card DD631E39: a stronger connection needs a warning and the person's own tap

    /// Asks, reads the warning on the confirmation card, and checks that nothing can be collected before the tap.
    private func warned(_ e: Env, _ args: [String: Any]) async throws -> (lines: [String], id: String, device: String, client: String, summary: String) {
        let r = try await request(e, args)
        let body = try XCTUnwrap(r.json, r.text)
        let id = try XCTUnwrap(body["actionRequestID"] as? String, r.text)
        let device = try XCTUnwrap(body["deviceCode"] as? String), client = try XCTUnwrap(body["clientID"] as? String)
        let before = try await poll(e, device: device, client: client)
        XCTAssertEqual(before.body?["error"] as? String, "authorization_pending")
        let cards = try await pending(e)
        let card = try XCTUnwrap(cards.first)
        let lines = try XCTUnwrap((card["impact"] as? [String: Any])?["excess"] as? [String], "\(card)")
        let summary = try XCTUnwrap(card["summary"] as? String)
        XCTAssertTrue(summary.hasPrefix("Achtung, mehr Zugriff als das Brain selbst: "), summary)
        // The asking connection gets the plain sentence only.
        XCTAssertFalse((body["summary"] as? String ?? "Achtung").contains("Achtung"), r.text)
        for tool in ["get_action_request", "list_action_requests"] {
            let arguments: [String: Any] = tool == "get_action_request" ? ["id": id] : [:]
            let answer = try await call(e, e.brain, tool, arguments)
            XCTAssertFalse(answer.text.contains("Achtung"), answer.text)
            XCTAssertFalse(answer.text.contains("excess"), answer.text)
        }
        return (lines, id, device, client, summary)
    }

    func testRenewalOfAStrongerConnectionWarnsAndNeedsTheTap() async throws {
        try await run { e in
            try await mandate(e)
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            watcher.scopes = ["projects:read", "tasks:read", "admin:write"]; try await watcher.save(on: e.f.test.app.db)
            let w = try await warned(e, ["name": "Wächter (Mac)"])
            XCTAssertEqual(w.lines.count, 1, "\(w.lines)")
            XCTAssertTrue(w.lines[0].hasPrefix("Rechte: "), w.lines[0])
            let done = try await decide(e, w.id, "confirm")
            XCTAssertEqual(done?["state"] as? String, "executed", "\(done ?? [:])")
            let collected = try await poll(e, device: w.device, client: w.client)
            XCTAssertEqual(collected.status, .ok, "\(collected.body ?? [:])")
        }
    }

    func testRejectedStrongerConnectionGivesNoAccess() async throws {
        try await run { e in
            try await mandate(e)
            // Only a server admin may be asked for administration at all (ADR 0056).
            let person = try unwrap(try await User.find(e.f.user.requireID(), on: e.f.test.app.db))
            person.isAdmin = true; try await person.save(on: e.f.test.app.db)
            let w = try await warned(e, ["name": "Helper", "scopes": ["tasks:read", "admin:write"], "addProjectIDs": [e.p1.uuidString]])
            _ = try await decide(e, w.id, "reject")
            let collected = try await poll(e, device: w.device, client: w.client)
            XCTAssertEqual(collected.body?["error"] as? String, "access_denied")
        }
    }

    func testRenewalOfAConnectionWithMoreProjectsNamesThemToThePersonOnly() async throws {
        try await run { e in
            try await mandate(e, projects: [e.p1])
            let brain = try unwrap(try await OAuthGrant.find(e.brainGrant, on: e.f.test.app.db))
            brain.explicitProjects = [e.p1]; try await brain.save(on: e.f.test.app.db)
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            watcher.explicitProjects = [e.p1, e.p2]; try await watcher.save(on: e.f.test.app.db)
            let name = try unwrap(try await Project.find(e.p2, on: e.f.test.app.db)).name
            // A quote of its own: the default one names the other project, and the agent may read its own quote.
            let w = try await warned(e, ["grantID": e.watcherGrant.uuidString, "quote": "Lino: melde den Wächter neu an"])
            XCTAssertEqual(w.lines, ["Projekte: \(name)"])
            XCTAssertTrue(w.summary.contains(name), w.summary)
            let agent = try await call(e, e.brain, "get_action_request", ["id": w.id])
            XCTAssertFalse(agent.text.contains(name), agent.text)
            let done = try await decide(e, w.id, "confirm")
            XCTAssertEqual(done?["state"] as? String, "executed", "\(done ?? [:])")
        }
    }

    /// Card BBD9F607: a tick for sub-projects grows on its own, so the person is told before the asking connection gets the code.
    func testRenewalOfAConnectionWithSubprojectsWarns() async throws {
        try await run { e in
            try await mandate(e)
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            let brain = try unwrap(try await OAuthGrant.find(e.brainGrant, on: e.f.test.app.db))
            watcher.explicitProjects = [e.p1]; try await watcher.save(on: e.f.test.app.db)
            brain.explicitProjects = [e.p1]; try await brain.save(on: e.f.test.app.db)
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.p1]; rule.subtreesDecided = true
            try await ProjectSelectionResolver(userID: watcher.userID, db: e.f.test.app.db).store(rule, of: e.watcherGrant)
            let w = try await warned(e, ["name": "Wächter (Mac)"])
            XCTAssertEqual(w.lines, ["Künftige Projekte: die Auswahl wächst von selbst"])
        }
    }

    /// Security review: adding a deselected project opens its branch again; the card names the sub-projects that come with it.
    func testAddingADeselectedProjectNamesWhatComesWithIt() async throws {
        try await run { e in
            let db = e.f.test.app.db
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: db)), brain = try unwrap(try await OAuthGrant.find(e.brainGrant, on: db))
            let out = Project(ownerID: watcher.userID, parentID: e.p1, name: "Abgewählt"); try await out.save(on: db)
            let outID = try out.requireID()
            let below = Project(ownerID: watcher.userID, parentID: outID, name: "Darunter"); try await below.save(on: db)
            try await mandate(e, projects: [e.p1, outID])
            var rule = SelectionRule(); rule.subtreeProjectIDs = [e.p1]; rule.subtreesDecided = true; rule.excludedProjectIDs = [outID]
            for grant in [watcher, brain] {
                grant.explicitProjects = [e.p1]; try await grant.save(on: db)
                try await ProjectSelectionResolver(userID: grant.userID, db: db).store(rule, of: grant.requireID())
            }
            let w = try await warned(e, ["name": "Wächter (Mac)", "addProjectIDs": [outID.uuidString]])
            XCTAssertEqual(w.lines, ["Projekte: Darunter", "Künftige Projekte: die Auswahl wächst von selbst"])
            // What was shown is what is executed: the service can collect its tokens afterwards.
            let done = try await decide(e, w.id, "confirm")
            XCTAssertEqual(done?["state"] as? String, "executed", "\(done ?? [:])")
            let collected = try await poll(e, device: w.device, client: w.client)
            XCTAssertEqual(collected.status, .ok, "\(collected.body ?? [:])")
        }
    }

    /// Security review: striking a project only narrows the request, so it must not end as `access_changed`.
    func testStrikingADeselectedProjectOfAGrowingSelectionStillWorks() async throws {
        try await run { e in
            let db = e.f.test.app.db
            try await mandate(e)
            for (id, excluded) in [(e.watcherGrant, [e.p2]), (e.brainGrant, [])] {
                let grant = try unwrap(try await OAuthGrant.find(id, on: db))
                var rule = SelectionRule(); rule.mode = SelectionRule.allExcept; rule.excludedProjectIDs = excluded
                try await ProjectSelectionResolver(userID: grant.userID, db: db).store(rule, of: id)
            }
            let r = try await request(e, ["name": "Wächter (Mac)", "addProjectIDs": [e.p2.uuidString]])
            let body = try XCTUnwrap(r.json, r.text)
            let id = try XCTUnwrap(body["actionRequestID"] as? String, r.text)
            let done = try await e.f.test.json(.POST, "/v1/action-requests/\(id)/confirm", ["dropProjectIDs": [e.p2.uuidString]], token: e.f.session)
            XCTAssertEqual(done.body?["state"] as? String, "executed", "\(done.body ?? [:])")
            let collected = try await poll(e, device: try XCTUnwrap(body["deviceCode"] as? String), client: try XCTUnwrap(body["clientID"] as? String))
            XCTAssertEqual(collected.status, .ok, "\(collected.body ?? [:])")
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: db))
            let reached = try await watcher.resolveProjects(on: db)
            XCTAssertFalse(reached.contains(e.p2))
        }
    }

    func testTargetWidenedBeforeTheTapIsNotExecuted() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)"])
            let body = try XCTUnwrap(r.json, r.text)
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            watcher.scopes = ["tasks:read", "admin:write"]; try await watcher.save(on: e.f.test.app.db)
            let done = try await decide(e, try XCTUnwrap(body["actionRequestID"] as? String), "confirm")
            XCTAssertEqual(done?["state"] as? String, "failed", "\(done ?? [:])")
            XCTAssertEqual((done?["result"] as? [String: Any])?["code"] as? String, "access_changed")
            let collected = try await poll(e, device: try XCTUnwrap(body["deviceCode"] as? String), client: try XCTUnwrap(body["clientID"] as? String))
            XCTAssertEqual(collected.body?["error"] as? String, "access_denied")
        }
    }

    func testTargetWidenedAfterTheTapCannotBeCollected() async throws {
        try await run { e in
            try await mandate(e)
            let r = try await request(e, ["name": "Wächter (Mac)"])
            let body = try XCTUnwrap(r.json, r.text)
            let device = try XCTUnwrap(body["deviceCode"] as? String), client = try XCTUnwrap(body["clientID"] as? String)
            _ = try await decide(e, try XCTUnwrap(body["actionRequestID"] as? String), "confirm")
            let watcher = try unwrap(try await OAuthGrant.find(e.watcherGrant, on: e.f.test.app.db))
            watcher.scopes = ["tasks:read", "admin:write"]; try await watcher.save(on: e.f.test.app.db)
            let collected = try await poll(e, device: device, client: client)
            XCTAssertEqual(collected.status, .badRequest)
            XCTAssertEqual(collected.body?["error"] as? String, "access_denied")
        }
    }
}
