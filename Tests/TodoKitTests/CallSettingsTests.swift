import Fluent
import SQLKit
import XCTVapor
@testable import TodoKit

/// Night's rest for calls as a per-account setting (card A9A5A6F2, contracts/calls.yaml): `/v1/me/call-settings` for the
/// person's session only; `start_call` (REST and MCP) follows the values of the account that would ring.
final class CallSettingsTests: XCTestCase {
    private static let path = "/v1/me/call-settings"

    private func run(_ body: (TestApp, PushTests.Account, PushTests.Account) async throws -> Void) async throws {
        let t = try await TestApp.make()
        do {
            let owner = try await PushTests.account(t, "Owner"), guest = try await PushTests.account(t, "Guest")
            t.app.callQuietHours.now = { CallTests.berlin(14, 0) }
            try await CallTests.allowVoice(t.app)
            try await body(t, owner, guest)
        } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    private func put(_ t: TestApp, _ start: String, _ end: String, token: String) async throws {
        let r = try await t.json(.PUT, Self.path, ["quietStart": start, "quietEnd": end], token: token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    /// Without a VoIP device a permitted call is recorded as missed at once, so it never blocks the next one.
    private func rings(_ t: TestApp, hour: Int, minute: Int, summer: Bool = false, token: String,
                       file: StaticString = #filePath, line: UInt = #line) async throws -> Bool {
        t.app.callQuietHours.now = { CallTests.berlin(hour, minute, summer: summer) }
        let r = try await t.json(.POST, "/v1/calls", ["reason": "Frage"], token: token)
        if r.status == .created { return true }
        XCTAssertEqual(r.status, .conflict, "\(r.body ?? [:])", file: file, line: line)
        XCTAssertEqual(r.body?["reason"] as? String, "quiet_hours", file: file, line: line)
        return false
    }

    func testDefaultsApplyWhileNothingIsStored() async throws {
        try await run { t, owner, _ in
            let r = try await t.json(.GET, Self.path, token: owner.token)
            XCTAssertEqual(r.status, .ok)
            XCTAssertEqual(r.body?["quietStart"] as? String, "22:00")
            XCTAssertEqual(r.body?["quietEnd"] as? String, "07:00")
            XCTAssertEqual(r.body?["timeZone"] as? String, "Europe/Berlin")
            XCTAssertTrue(r.body?["updatedAt"] is NSNull, "the key is present and null: \(r.body ?? [:])")
            let night = try await rings(t, hour: 22, minute: 0, token: owner.token)
            XCTAssertFalse(night)
            let morning = try await rings(t, hour: 7, minute: 0, token: owner.token)
            XCTAssertTrue(morning)
        }
    }

    func testOwnWindowAcrossMidnightIsStoredAndFollowedWithoutLeakingToOtherAccounts() async throws {
        try await run { t, owner, guest in
            let saved = try await t.json(.PUT, Self.path, ["quietStart": "23:30", "quietEnd": "05:15"], token: owner.token)
            XCTAssertEqual(saved.status, .ok, "\(saved.body ?? [:])")
            XCTAssertEqual(saved.body?["quietStart"] as? String, "23:30")
            XCTAssertEqual(saved.body?["quietEnd"] as? String, "05:15")
            XCTAssertEqual(saved.body?["timeZone"] as? String, "Europe/Berlin")
            XCTAssertNotNil(saved.body?["updatedAt"] as? String)
            let read = try await t.json(.GET, Self.path, token: owner.token)
            XCTAssertEqual(read.body?["quietStart"] as? String, "23:30")
            XCTAssertEqual(read.body?["quietEnd"] as? String, "05:15")

            for summer in [false, true] {
                for (hour, minute, expected) in [(22, 0, true), (23, 29, true), (23, 30, false), (0, 0, false), (5, 14, false), (5, 15, true)] {
                    let rang = try await rings(t, hour: hour, minute: minute, summer: summer, token: owner.token)
                    XCTAssertEqual(rang, expected, "\(hour):\(minute) summer=\(summer)")
                }
            }

            let other = try await t.json(.GET, Self.path, token: guest.token)
            XCTAssertEqual(other.body?["quietStart"] as? String, "22:00", "the other account keeps the default")
            XCTAssertTrue(other.body?["updatedAt"] is NSNull)
            let guestAt22 = try await rings(t, hour: 22, minute: 0, token: guest.token)
            XCTAssertFalse(guestAt22)
            let guestAt6 = try await rings(t, hour: 6, minute: 0, token: guest.token)
            XCTAssertFalse(guestAt6)
        }
    }

    func testOwnWindowWithinADayIsStartInclusiveAndEndExclusive() async throws {
        try await run { t, owner, _ in
            try await put(t, "12:00", "13:00", token: owner.token)
            // A second write replaces the values (one row per account).
            try await put(t, "13:00", "15:30", token: owner.token)
            for (hour, minute, expected) in [(12, 59, true), (13, 0, false), (15, 29, false), (15, 30, true), (23, 0, true), (3, 0, true)] {
                let rang = try await rings(t, hour: hour, minute: minute, token: owner.token)
                XCTAssertEqual(rang, expected, "\(hour):\(minute)")
            }
        }
    }

    func testInvalidQuietHoursAreRejectedAndNothingIsStored() async throws {
        try await run { t, owner, _ in
            let bad: [[String: Any]] = [
                [:], ["quietStart": "22:00"], ["quietEnd": "07:00"],
                ["quietStart": "24:00", "quietEnd": "07:00"], ["quietStart": "22:00", "quietEnd": "07:60"],
                ["quietStart": "7:00", "quietEnd": "08:00"], ["quietStart": "22:00 ", "quietEnd": "07:00"],
                ["quietStart": "22:00\n", "quietEnd": "07:00"], ["quietStart": "22.00", "quietEnd": "07:00"],
                ["quietStart": "-1:00", "quietEnd": "07:00"], ["quietStart": 22, "quietEnd": 7],
                ["quietStart": NSNull(), "quietEnd": "07:00"], ["quietStart": "08:00", "quietEnd": "08:00"],
            ]
            for body in bad {
                let r = try await t.json(.PUT, Self.path, body, token: owner.token)
                XCTAssertEqual(r.status, .badRequest, "\(body)")
                XCTAssertEqual(r.body?["reason"] as? String, "invalid_quiet_hours", "\(body)")
            }
            let empty = try await t.json(.PUT, Self.path, token: owner.token)
            XCTAssertEqual(empty.status, .badRequest)
            XCTAssertEqual(empty.body?["reason"] as? String, "invalid_quiet_hours")
            let after = try await t.json(.GET, Self.path, token: owner.token)
            XCTAssertTrue(after.body?["updatedAt"] is NSNull, "\(after.body ?? [:])")
            try await put(t, "00:00", "23:59", token: owner.token)
        }
    }

    func testMCPStartCallFollowsTheSettingAndNoMCPPathChangesIt() async throws {
        let o = try await OAuthFixture.make()
        do {
            o.test.app.callQuietHours.now = { CallTests.berlin(14, 0) }
            try await CallTests.allowVoice(o.test.app)
            try await put(o.test, "13:00", "15:00", token: o.session)
            let tokens = try await o.tokens(scope: "projects:read tasks:read tasks:write account:read account:write")

            for (method, body) in [(HTTPMethod.GET, nil), (.PUT, ["quietStart": "00:00", "quietEnd": "00:01"] as [String: Any]?)] {
                let r = try await o.test.json(method, Self.path, body, token: tokens.access)
                XCTAssertEqual(r.status, .forbidden, "\(method) \(r.body ?? [:])")
                XCTAssertEqual(r.body?["reason"] as? String, "session_required", "\(method)")
            }
            let anonymous = try await o.test.json(.GET, Self.path)
            XCTAssertEqual(anonymous.status, .unauthorized)

            let list = try await o.rpc("tools/list", access: tokens.access)
            let tools = (list.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]] ?? []
            XCTAssertFalse(tools.isEmpty)
            for tool in tools {
                let properties = (tool["inputSchema"] as? [String: Any])?["properties"] as? [String: Any] ?? [:]
                XCTAssertTrue(Set(properties.keys).isDisjoint(with: ["quietStart", "quietEnd", "quietHours"]), "\(tool["name"] ?? "")")
            }
            let viaTool = try await o.rpc("tools/call", ["name": "update_settings", "arguments": ["revision": 0, "quietStart": "00:00", "quietEnd": "00:01"]], access: tokens.access)
            XCTAssertEqual((viaTool.body?["result"] as? [String: Any])?["isError"] as? Bool, true, "\(viaTool.body ?? [:])")
            let viaDocument = try await o.test.json(.PUT, "/v1/me/preferences", [
                "version": 1, "appearance": ["colorScheme": "dark", "accent": "blue", "glow": "off"], "quietStart": "00:00",
            ], token: o.session)
            XCTAssertEqual(viaDocument.status, .badRequest)

            let night = try await o.rpc("tools/call", ["name": "start_call", "arguments": ["reason": "Mittags"]], access: tokens.access)
            let refused = try XCTUnwrap(night.body?["result"] as? [String: Any])
            XCTAssertEqual(refused["isError"] as? Bool, true, "\(refused)")
            XCTAssertEqual((refused["content"] as? [[String: Any]])?.first?["text"] as? String, "quiet_hours")

            o.test.app.callQuietHours.now = { CallTests.berlin(23, 30) }
            let late = try await o.rpc("tools/call", ["name": "start_call", "arguments": ["reason": "Spät"]], access: tokens.access)
            _ = try CallTests.toolResult(late.body)

            let kept = try await o.test.json(.GET, Self.path, token: o.session)
            XCTAssertEqual(kept.body?["quietStart"] as? String, "13:00")
            XCTAssertEqual(kept.body?["quietEnd"] as? String, "15:00")
        } catch { await o.test.shutdown(); throw error }
        await o.test.shutdown()
    }

    func testRunnerTokenCannotReadOrChangeTheSetting() async throws {
        let f = try await AgentFixture.make()
        do {
            for (method, body) in [(HTTPMethod.GET, nil), (.PUT, ["quietStart": "00:00", "quietEnd": "00:01"] as [String: Any]?)] {
                let r = try await f.app.json(method, Self.path, body, token: f.runner)
                XCTAssertEqual(r.status, .forbidden, "\(method) \(r.body ?? [:])")
                XCTAssertEqual(r.body?["reason"] as? String, "session_required", "\(method)")
            }
            let kept = try await f.app.json(.GET, Self.path, token: f.human)
            XCTAssertEqual(kept.body?["quietStart"] as? String, "22:00")
        } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    func testExportIncludesTheSetting() async throws {
        try await run { t, owner, guest in
            try await put(t, "21:00", "08:30", token: owner.token)
            let export = try await t.json(.GET, "/v1/me/export", token: owner.token)
            XCTAssertEqual(export.status, .ok)
            let own = try XCTUnwrap(export.body?["callSettings"] as? [String: Any], "callSettings missing")
            XCTAssertEqual(own["quietStart"] as? String, "21:00")
            XCTAssertEqual(own["quietEnd"] as? String, "08:30")
            XCTAssertEqual(own["timeZone"] as? String, "Europe/Berlin")
            XCTAssertNotNil(own["updatedAt"] as? String)
            let other = try await t.json(.GET, "/v1/me/export", token: guest.token)
            let untouched = try XCTUnwrap(other.body?["callSettings"] as? [String: Any], "callSettings missing")
            XCTAssertEqual(untouched["quietStart"] as? String, "22:00")
            XCTAssertTrue(untouched["updatedAt"] is NSNull)
        }
    }

    func testAnonymizingDeletesTheStoredSettingOfThatAccountOnly() async throws {
        try await run { t, owner, guest in
            try await put(t, "21:00", "08:00", token: owner.token)
            try await put(t, "20:00", "09:00", token: guest.token)
            let admin = User(displayName: "Admin", isAdmin: true); try await admin.save(on: t.app.db)
            try await AccountLock.apply(.anonymize, userID: owner.id, actor: admin, allowSelf: false, on: t.app.db)
            let sql = try XCTUnwrap(t.app.db as? any SQLDatabase)
            let rows = try await sql.raw("SELECT quiet_start FROM call_settings").all()
            XCTAssertEqual(rows.count, 1, "only the anonymized account loses its row")
            let kept = try await t.json(.GET, Self.path, token: guest.token)
            XCTAssertEqual(kept.body?["quietStart"] as? String, "20:00")
        }
    }
}
