import XCTVapor
@testable import TodoKit

final class PreferencesTests: XCTestCase {
    private func doc(scheme: String = "dark", accent: String = "teal", hex: Any = NSNull(), glow: String = "medium") -> [String: Any] {
        ["version": 1, "appearance": ["colorScheme": scheme, "accent": accent, "accentCustomHex": hex, "glow": glow] as [String: Any]]
    }

    func testDefaultsThenRoundTripWithRevision() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let first = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual(first.status, .ok)
        XCTAssertEqual(first.body?["revision"] as? Int, 0)
        XCTAssertNil(first.body?["updatedAt"] as? String)
        XCTAssertEqual((first.body?["appearance"] as? [String: Any])?["accent"] as? String, "orange")
        let put = try await t.json(.PUT, "/v1/me/preferences", doc(), token: a.session)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual(put.body?["revision"] as? Int, 1)
        let again = try await t.json(.PUT, "/v1/me/preferences", doc(scheme: "light", accent: "custom", hex: "#abcdef"), token: a.session)
        XCTAssertEqual(again.body?["revision"] as? Int, 2)
        let got = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        let ap = try XCTUnwrap(got.body?["appearance"] as? [String: Any])
        XCTAssertEqual(ap["colorScheme"] as? String, "light")
        XCTAssertEqual(ap["accentCustomHex"] as? String, "#ABCDEF")
        XCTAssertNotNil(got.body?["updatedAt"] as? String)
    }

    func testRailGaugeIsStoredKeptWhenOmittedAndValidated() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let first = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual((first.body?["rail"] as? [String: Any])?["gauge"] as? String, "day")
        var body = doc()
        body["rail"] = ["gauge": "agents"]
        let put = try await t.json(.PUT, "/v1/me/preferences", body, token: a.session)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual((put.body?["rail"] as? [String: Any])?["gauge"] as? String, "agents")
        let older = try await t.json(.PUT, "/v1/me/preferences", doc(scheme: "light"), token: a.session)
        XCTAssertEqual((older.body?["rail"] as? [String: Any])?["gauge"] as? String, "agents")
        for rail: Any in [["gauge": "cpu"], ["gauge": "day", "width": 1], [String: Any](), "agents"] {
            var bad = doc()
            bad["rail"] = rail
            let r = try await t.json(.PUT, "/v1/me/preferences", bad, token: a.session)
            XCTAssertEqual(r.status, .badRequest, "\(rail)")
        }
    }

    /// Card 2D66CC0A: "Für dich" shows the decision stack unless the account switched it off.
    func testDecisionStackIsOnByDefaultStoredAndKeptByOlderClients() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let first = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual((first.body?["forYou"] as? [String: Any])?["decisionStack"] as? Bool, true)
        var body = doc()
        body["forYou"] = ["decisionStack": false]
        let put = try await t.json(.PUT, "/v1/me/preferences", body, token: a.session)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual((put.body?["forYou"] as? [String: Any])?["decisionStack"] as? Bool, false)
        // An older app writes without the section: the choice stays.
        let older = try await t.json(.PUT, "/v1/me/preferences", doc(scheme: "light"), token: a.session)
        XCTAssertEqual(older.status, .ok)
        XCTAssertEqual((older.body?["forYou"] as? [String: Any])?["decisionStack"] as? Bool, false)
        for section: Any in [["decisionStack": "no"], ["decisionStack": true, "view": "list"], [String: Any](), "off"] {
            var bad = doc()
            bad["forYou"] = section
            let r = try await t.json(.PUT, "/v1/me/preferences", bad, token: a.session)
            XCTAssertEqual(r.status, .badRequest, "\(section)")
        }
    }

    func testCreamSchemeIsAccepted() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let put = try await t.json(.PUT, "/v1/me/preferences", doc(scheme: "cream"), token: a.session)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual((put.body?["appearance"] as? [String: Any])?["colorScheme"] as? String, "cream")
    }

    func testValidationRejectsBadDocuments() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        var bad: [[String: Any]] = [
            doc(scheme: "sepia"), doc(accent: "chartreuse"), doc(glow: "blinding"),
            doc(accent: "custom"), doc(accent: "teal", hex: "#112233"), doc(accent: "custom", hex: "red"),
            ["version": 3, "appearance": doc()["appearance"]!], ["version": 1], ["appearance": doc()["appearance"]!],
        ]
        var extra = doc(); extra["theme"] = "x"; bad.append(extra)
        var extraInner = doc(); var ap = extraInner["appearance"] as! [String: Any]; ap["density"] = "compact"; extraInner["appearance"] = ap; bad.append(extraInner)
        for (i, body) in bad.enumerated() {
            let r = try await t.json(.PUT, "/v1/me/preferences", body, token: a.session)
            XCTAssertEqual(r.status, .badRequest, "case \(i)")
        }
        let still = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual(still.body?["revision"] as? Int, 0)
    }

    func testIsolationPerAccountAndAuthRules() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let inv = try await t.json(.POST, "/v1/invitations", token: a.session)
        let b = try await t.register(token: inv.body!["token"] as! String, name: "Bob")
        _ = try await t.json(.PUT, "/v1/me/preferences", doc(), token: a.session)
        let other = try await t.json(.GET, "/v1/me/preferences", token: b.session)
        XCTAssertEqual(other.body?["revision"] as? Int, 0)
        XCTAssertEqual((other.body?["appearance"] as? [String: Any])?["colorScheme"] as? String, "system")
        let anon = try await t.json(.GET, "/v1/me/preferences")
        XCTAssertEqual(anon.status, .unauthorized)
        let anonPut = try await t.json(.PUT, "/v1/me/preferences", doc())
        XCTAssertEqual(anonPut.status, .unauthorized)
        let garbage = try await t.json(.PUT, "/v1/me/preferences", doc(), token: "nope")
        XCTAssertEqual(garbage.status, .unauthorized)
    }

    func testConcurrentWritesAcrossReplicasKeepConsistentRevision() async throws {
        try XCTSkipUnless(TestApp.useMariaDB, "needs row locks (MariaDB); SQLite serialises writers differently")
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let r = try await t.replica()
        defer { Task { await r.shutdown() } }
        let data = try JSONSerialization.data(withJSONObject: doc())
        let session = a.session
        let statuses = try await withThrowingTaskGroup(of: HTTPStatus.self) { group in
            for i in 0..<6 { let node = i % 2 == 0 ? t : r; group.addTask { try await node.rawStatus(.PUT, "/v1/me/preferences", body: data, token: session) } }
            return try await group.reduce(into: [HTTPStatus]()) { $0.append($1) }
        }
        XCTAssertTrue(statuses.allSatisfy { $0 == .ok }, "\(statuses)")
        let got = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual(got.body?["revision"] as? Int, 6)
    }

    func testMigrationOfStoredVersion() throws {
        let stored = #"{"version":1,"appearance":{"colorScheme":"dark","accent":"blue","glow":"off"}}"#
        let doc = try PreferencesDocument.migrated(version: 1, document: stored)
        XCTAssertEqual(doc.appearance.glow, "off")
        XCTAssertThrowsError(try PreferencesDocument.migrated(version: 99, document: stored))
    }

    // MARK: Dashboard widgets (card 6D4BB1C9)

    private let widgetIDs = ["greeting", "openTasks", "projects", "forYou", "nextDone", "dueThisWeek", "activity", "utilization", "flow"]

    private func dashboardDoc(_ widgets: [[String: Any]]) -> [String: Any] {
        var d = doc(); d["version"] = 2; d["dashboard"] = ["widgets": widgets]; return d
    }

    func testDashboardDefaultsRoundTripAndOldClientsKeepIt() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let first = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        let defaults = (first.body?["dashboard"] as? [String: Any])?["widgets"] as? [[String: Any]]
        XCTAssertEqual(defaults?.compactMap { $0["id"] as? String }, widgetIDs)
        XCTAssertTrue(defaults?.allSatisfy { $0["visible"] as? Bool == true } ?? false)
        XCTAssertEqual(defaults?.compactMap { $0["size"] as? String }, ["large", "large", "medium", "small", "small", "small", "small", "small", "large"], "same as the PWA")
        let mine: [[String: Any]] = [
            ["id": "flow", "visible": true, "size": "large"], ["id": "greeting", "visible": true, "size": "small"],
            ["id": "activity", "visible": false, "size": "medium"],
        ]
        let put = try await t.json(.PUT, "/v1/me/preferences", dashboardDoc(mine), token: a.session)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual(put.body?["revision"] as? Int, 1)
        // An older client that only knows the appearance part must not wipe the layout.
        let old = try await t.json(.PUT, "/v1/me/preferences", doc(scheme: "light"), token: a.session)
        XCTAssertEqual(old.status, .ok)
        let got = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        let widgets = (got.body?["dashboard"] as? [String: Any])?["widgets"] as? [[String: Any]]
        XCTAssertEqual(widgets?.compactMap { $0["id"] as? String }, ["flow", "greeting", "activity"])
        XCTAssertEqual(widgets?.last?["visible"] as? Bool, false)
        XCTAssertEqual((got.body?["appearance"] as? [String: Any])?["colorScheme"] as? String, "light")
    }

    func testDashboardValidationRejectsBadLayouts() async throws {
        let t = try await TestApp.make()
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let ok: [String: Any] = ["id": "flow", "visible": true, "size": "large"]
        let bad: [[[String: Any]]] = [
            [["id": "nope", "visible": true, "size": "small"]],
            [["id": "flow", "visible": true, "size": "huge"]],
            [["id": "flow", "visible": "yes", "size": "small"]],
            [ok, ok],
            [["id": "flow", "visible": true, "size": "small", "color": "red"]],
            (0..<17).map { _ in ok },
        ]
        for (i, widgets) in bad.enumerated() {
            let r = try await t.json(.PUT, "/v1/me/preferences", dashboardDoc(widgets), token: a.session)
            XCTAssertEqual(r.status, .badRequest, "case \(i)")
        }
        var extra = dashboardDoc([ok]); extra["dashboard"] = ["widgets": [ok], "columns": 3]
        let extraResponse = try await t.json(.PUT, "/v1/me/preferences", extra, token: a.session)
        XCTAssertEqual(extraResponse.status, .badRequest)
        let still = try await t.json(.GET, "/v1/me/preferences", token: a.session)
        XCTAssertEqual(still.body?["revision"] as? Int, 0)
    }

    func testMigrationOfVersionOneAddsDashboardDefaults() throws {
        let stored = #"{"version":1,"appearance":{"colorScheme":"dark","accent":"blue","glow":"off"}}"#
        let doc = try PreferencesDocument.migrated(version: 1, document: stored)
        XCTAssertNil(doc.dashboard)
        XCTAssertEqual(PreferencesDocument.currentVersion, 2)
        XCTAssertEqual(DashboardPreferences.defaults.widgets.map(\.id), widgetIDs)
    }
}
