import Fluent
import XCTVapor
@testable import TodoKit

/// Seats overview (card 2E48429F, contracts/seats.yaml): one snapshot per account, REST and MCP share one service.
final class SeatsTests: XCTestCase {
    private let secret = "ghp_1234567890abcdefghijklmnopqrstuvwxyzAB"
    private typealias Reply = (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)

    private struct Called { let isError: Bool; let text: String; let json: Any? }
    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> Called {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return Called(isError: result["isError"] as? Bool ?? false, text: text, json: try? JSONSerialization.jsonObject(with: Data(text.utf8)))
    }
    private func fixture(_ scope: String = "projects:read tasks:read tasks:write", _ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: scope); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
    private func seat(_ id: String = "claude-1", kind: String = "claude", state: String = "running", _ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": id, "kind": kind, "state": state].merging(extra) { $1 }
    }
    private func backdate(_ f: OAuthFixture, seconds: TimeInterval) async throws {
        for row in try await SeatSnapshot.query(on: f.test.app.db).all() {
            row.updatedAt = row.updatedAt.addingTimeInterval(-seconds); try await row.save(on: f.test.app.db)
        }
    }
    private func put(_ f: OAuthFixture, _ body: [String: Any], token: String? = nil) async throws -> Reply {
        try await f.test.json(.PUT, "/v1/seats", body, token: token ?? f.session)
    }
    private func get(_ f: OAuthFixture, token: String? = nil) async throws -> Reply {
        try await f.test.json(.GET, "/v1/seats", token: token ?? f.session)
    }
    private func snapshot(_ f: OAuthFixture) async throws -> [String: Any] {
        let r = try await get(f)
        return try XCTUnwrap(r.body?["snapshot"] as? [String: Any])
    }

    func testToolsRegisteredWithScopes() {
        XCTAssertEqual(MCPController.tools.first { $0.name == "report_seats" }?.scope, "tasks:write")
        XCTAssertEqual(MCPController.tools.first { $0.name == "get_seats" }?.scope, "tasks:read")
    }

    func testRoundTripAndEmptyGet() async throws {
        try await fixture { f, _ in
            let empty = try await get(f)
            XCTAssertEqual(empty.status, .ok)
            XCTAssertNotNil(empty.body?["serverTime"])
            XCTAssertTrue(empty.body?["snapshot"] is NSNull, String(describing: empty.body))

            let pid = UUID().uuidString, tid = UUID().uuidString
            let body: [String: Any] = [
                "header": ["ampel": "gelb", "freeForBrain": 1.52, "codexUsedPct": 40, "codexAllowedPct": 55.5, "nextReset": "2026-12-03T05:00:00Z", "note": "Wochenziel-Bremse",
                           "hiddenRunning": 8, "hiddenFree": 0, "hiddenBlocked": 1],
                "seats": [
                    seat("claude-1", ["project": "Todolino", "projectID": pid, "card": "Plaetze", "taskID": tid, "job": "job-7",
                                      "since": "2026-12-02T08:00:00Z", "deadline": "2026-12-02T12:00:00Z", "lastSign": "2026-12-02T08:30:00.250Z", "tags": ["Kubus-Vorrang"]]),
                    seat("codex-1", kind: "codex", state: "blocked", ["blockReason": "Wochenziel"]),
                    seat("sofort", kind: "instant", state: "free"),
                ],
            ]
            let saved = try await put(f, body)
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            XCTAssertEqual(saved.body?["stale"] as? Bool, false)
            XCTAssertNotNil(saved.body?["updatedAt"])
            let snap = try await snapshot(f)
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats.map { $0["id"] as? String }, ["claude-1", "codex-1", "sofort"])
            XCTAssertEqual(seats[0]["project"] as? String, "Todolino")
            XCTAssertEqual(seats[0]["projectID"] as? String, pid)
            XCTAssertEqual(seats[0]["tags"] as? [String], ["Kubus-Vorrang"])
            XCTAssertEqual(seats[1]["blockReason"] as? String, "Wochenziel")
            let header = try XCTUnwrap(snap["header"] as? [String: Any])
            XCTAssertEqual(header["ampel"] as? String, "gelb")
            XCTAssertEqual(header["freeForBrain"] as? Double, 1.52)
            XCTAssertEqual(header["codexAllowedPct"] as? Double, 55.5)
            XCTAssertEqual(header["hiddenRunning"] as? Int, 8)
            XCTAssertEqual(header["hiddenBlocked"] as? Int, 1)
            XCTAssertEqual(snap["stale"] as? Bool, false)
        }
    }

    func testUpsertOverwritesAndHeaderIsOptional() async throws {
        try await fixture { f, _ in
            let a = try await put(f, ["seats": [seat("a"), seat("b")]])
            XCTAssertEqual(a.status, .ok, String(describing: a.body))
            try await backdate(f, seconds: 6)
            let b = try await put(f, ["seats": [seat("c", kind: "codex", state: "free")]])
            XCTAssertEqual(b.status, .ok, String(describing: b.body))
            let rows = try await SeatSnapshot.query(on: f.test.app.db).count()
            XCTAssertEqual(rows, 1)
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["seats"] as? [[String: Any]])?.map { $0["id"] as? String }, ["c"])
            XCTAssertNotNil(snap["header"] as? [String: Any])
        }
    }

    func testValidationRejectsWithInvalidSeats() async throws {
        try await fixture { f, _ in
            let bad: [[String: Any]] = [
                [:],
                ["seats": "x"],
                ["seats": (0..<501).map { seat("s\($0)") }],
                ["seats": [seat("a"), seat("a")]],
                ["seats": [seat("")]],
                ["seats": [seat(String(repeating: "x", count: 61))]],
                ["seats": [seat(kind: "gpt")]],
                ["seats": [seat(state: "sleeping")]],
                ["seats": [["id": "a", "kind": "claude"]]],
                ["seats": [seat("a", ["tags": ["1", "2", "3", "4", "5"]])]],
                ["seats": [seat("a", ["tags": [String(repeating: "t", count: 41)]])]],
                ["seats": [seat("a", ["blockReason": String(repeating: "r", count: 161)])]],
                ["seats": [seat("a", ["project": String(repeating: "p", count: 121)])]],
                ["seats": [seat("a", ["card": String(repeating: "c", count: 201)])]],
                ["seats": [seat("a", ["job": String(repeating: "j", count: 161)])]],
                ["seats": [seat("a", ["projectID": "nope"])]],
                ["seats": [seat("a", ["since": "gestern"])]],
                ["header": ["ampel": "blau"], "seats": []],
                ["header": ["codexUsedPct": 101], "seats": []],
                ["header": ["codexAllowedPct": -1], "seats": []],
                ["header": ["note": String(repeating: "n", count: 201)], "seats": []],
                ["header": ["nextReset": "bald"], "seats": []],
                ["header": ["hiddenRunning": -1], "seats": []],
                ["header": ["hiddenFree": 1.5], "seats": []],
                ["header": ["hiddenBlocked": 1001], "seats": []],
            ]
            for (index, body) in bad.enumerated() {
                let r = try await put(f, body)
                XCTAssertEqual(r.status, .badRequest, "case \(index): \(String(describing: r.body))")
                XCTAssertTrue(String(describing: r.body).contains("invalid_seats"), "case \(index): \(String(describing: r.body))")
            }
            let none = try await SeatSnapshot.query(on: f.test.app.db).count()
            XCTAssertEqual(none, 0)
            // The limits themselves are fine: 24 seats, 4 tags, 0 and 100 percent.
            let ok = try await put(f, ["header": ["codexUsedPct": 0, "codexAllowedPct": 100], "seats": (0..<24).map { seat("s\($0)", ["tags": ["1", "2", "3", "4"]]) }])
            XCTAssertEqual(ok.status, .ok, String(describing: ok.body))
        }
    }

    /// Card 7BBD6482: every seat of the Brain gets a figure, so the report has no 24-seat limit. 60 seats with full texts are more than
    /// 64 KB: MariaDB's TEXT column would not take them.
    func testEverySeatBeyond24IsStored() async throws {
        try await fixture { f, _ in
            let text = String(repeating: "x", count: 160)
            let seats = (0..<60).map { seat("s\($0)", ["job": text, "activity": text, "blockReason": text, "card": text,
                                                       "history": Array(repeating: String(repeating: "h", count: 80), count: 5)]) }
            let saved = try await put(f, ["seats": seats])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["seats"] as? [[String: Any]])?.count, 60)
            let row = try await SeatSnapshot.query(on: f.test.app.db).first()
            XCTAssertGreaterThan(row?.payload.utf8.count ?? 0, 65_535)
        }
    }

    func testTextsAreFilteredFlattenedAndTruncated() async throws {
        try await fixture { f, _ in
            let long = String(repeating: "a", count: 150) + "\n" + String(repeating: "b", count: 40)
            let r = try await put(f, ["header": ["note": "Token \(secret)\nzweite Zeile"],
                                      "seats": [seat("a", ["card": "Karte \(secret)", "job": "x\n\ty", "blockReason": "Grund  mit   Luecken", "tags": ["Kubus-Vorrang"]]),
                                                seat("b", ["card": long])]])
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
            let snap = try await snapshot(f)
            let text = String(describing: snap)
            XCTAssertFalse(text.contains(secret))
            XCTAssertTrue(text.contains("[gefiltert]"))
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats[0]["job"] as? String, "x y")
            XCTAssertEqual(seats[0]["blockReason"] as? String, "Grund mit Luecken")
            XCTAssertFalse(((snap["header"] as? [String: Any])?["note"] as? String ?? "").contains("\n"))
            XCTAssertLessThanOrEqual((seats[1]["card"] as? String)?.count ?? 999, 200)
            // The stored payload is filtered too.
            let stored = try await SeatSnapshot.query(on: f.test.app.db).first()
            XCTAssertFalse(try XCTUnwrap(stored).payload.contains(secret))
        }
    }

    func testRateLimitOneWritePerFiveSeconds() async throws {
        try await fixture { f, _ in
            let first = try await put(f, ["seats": [seat()]])
            XCTAssertEqual(first.status, .ok)
            var status: HTTPStatus?, retry: String?
            try await f.test.app.test(.PUT, "/v1/seats", beforeRequest: { req in
                req.headers.bearerAuthorization = .init(token: f.session)
                req.headers.contentType = .json
                req.body = ByteBuffer(string: #"{"seats":[]}"#)
            }, afterResponse: { res async in status = res.status; retry = res.headers.first(name: "Retry-After") })
            XCTAssertEqual(status, .tooManyRequests)
            XCTAssertEqual(retry, "5")
            // The rejected write changed nothing.
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["seats"] as? [[String: Any]])?.count, 1)
            try await backdate(f, seconds: 6)
            let later = try await put(f, ["seats": []])
            XCTAssertEqual(later.status, .ok, String(describing: later.body))
        }
    }

    func testInvalidBodyDoesNotConsumeTheRateWindow() async throws {
        try await fixture { f, _ in
            let bad = try await put(f, ["seats": [seat(kind: "x")]])
            XCTAssertEqual(bad.status, .badRequest)
            let ok = try await put(f, ["seats": [seat()]])
            XCTAssertEqual(ok.status, .ok)
        }
    }

    func testStaleAfterFifteenMinutes() async throws {
        try await fixture { f, _ in
            _ = try await put(f, ["seats": [seat()]])
            try await backdate(f, seconds: 14 * 60)
            let fresh = try await snapshot(f)
            XCTAssertEqual(fresh["stale"] as? Bool, false)
            try await backdate(f, seconds: 2 * 60)
            let old = try await snapshot(f)
            XCTAssertEqual(old["stale"] as? Bool, true)
        }
    }

    func testOtherAccountSeesNothingAndHasItsOwnSnapshot() async throws {
        try await fixture { f, _ in
            _ = try await put(f, ["seats": [seat("mine")]])
            let db = f.test.app.db
            let stranger = User(displayName: "S", isAdmin: false); try await stranger.save(on: db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: try stranger.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
            let theirs = try await get(f, token: token)
            XCTAssertEqual(theirs.status, .ok)
            XCTAssertTrue(theirs.body?["snapshot"] is NSNull, String(describing: theirs.body))
            let own = try await put(f, ["seats": [seat("theirs")]], token: token)
            XCTAssertEqual(own.status, .ok, String(describing: own.body))
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["seats"] as? [[String: Any]])?.map { $0["id"] as? String }, ["mine"])
            let count = try await SeatSnapshot.query(on: db).count()
            XCTAssertEqual(count, 2)
        }
    }

    func testRequiresLogin() async throws {
        try await fixture { f, _ in
            let g = try await f.test.json(.GET, "/v1/seats")
            XCTAssertEqual(g.status, .unauthorized)
            let p = try await f.test.json(.PUT, "/v1/seats", ["seats": []])
            XCTAssertEqual(p.status, .unauthorized)
        }
    }

    func testMCPReportAndGetWithScopes() async throws {
        try await fixture { f, access in
            let none = try await call(f, "get_seats", [:], access)
            XCTAssertFalse(none.isError, none.text)
            XCTAssertTrue((none.json as? [String: Any])?["snapshot"] is NSNull, none.text)

            let saved = try await call(f, "report_seats", ["header": ["ampel": "rot", "note": secret], "seats": [seat(), seat("codex-1", kind: "codex", state: "free")]], access)
            XCTAssertFalse(saved.isError, saved.text)
            XCTAssertFalse(saved.text.contains(secret))
            let again = try await call(f, "report_seats", ["seats": []], access)
            XCTAssertTrue(again.isError); XCTAssertTrue(again.text.contains("rate_limited"), again.text)
            let invalid = try await call(f, "report_seats", ["seats": [seat(state: "x")]], access)
            XCTAssertTrue(invalid.isError); XCTAssertTrue(invalid.text.contains("invalid_seats"), invalid.text)

            let read = try await call(f, "get_seats", [:], access)
            let snap = try XCTUnwrap((read.json as? [String: Any])?["snapshot"] as? [String: Any], read.text)
            XCTAssertEqual((snap["seats"] as? [[String: Any]])?.count, 2)
            XCTAssertEqual((snap["header"] as? [String: Any])?["ampel"] as? String, "rot")
            // REST reads what MCP wrote.
            let viaRest = try await snapshot(f)
            XCTAssertEqual((viaRest["seats"] as? [[String: Any]])?.count, 2)

            let readOnly = try await f.tokens(scope: "projects:read tasks:read")
            let denied = try await call(f, "report_seats", ["seats": []], readOnly.access)
            XCTAssertTrue(denied.isError, denied.text)
            let allowed = try await call(f, "get_seats", [:], readOnly.access)
            XCTAssertFalse(allowed.isError, allowed.text)
            let noRead = try await f.tokens(scope: "projects:read")
            let deniedRead = try await call(f, "get_seats", [:], noRead.access)
            XCTAssertTrue(deniedRead.isError, deniedRead.text)
        }
    }

    func testMCPWithoutValidTokenIs401() async throws {
        try await fixture { f, _ in
            let r = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: "invalid")
            XCTAssertEqual(r.status, .unauthorized)
        }
    }

    func testReportChangesTheLiveToken() async throws {
        try await fixture { f, _ in
            let before = try await LiveToken.current(on: f.test.app.db).token
            _ = try await put(f, ["seats": [seat()]])
            let after = try await LiveToken.current(on: f.test.app.db).token
            XCTAssertNotEqual(before, after)
        }
    }
}
