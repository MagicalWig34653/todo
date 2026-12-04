import Fluent
import XCTVapor
@testable import TodoKit

/// Seats page as a situation picture (card 42EBA1D0, Lino 4.12. 14:15; card 382D5679 "wartet auf Lino/Vaty"; contracts/seats.yaml 1.3.0):
/// per seat the activity in one sentence, the verdict and whom it waits for; in the header the free seats despite ready cards;
/// Lino's orders to the Brain; who checks a finished order. Members see none of it (ADR 0049).
final class SeatsSituationTests: XCTestCase {
    private typealias Reply = (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)

    private func fixture(_ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: "projects:read tasks:read tasks:write"); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
    private func put(_ f: OAuthFixture, _ body: [String: Any], token: String? = nil) async throws -> Reply {
        try await f.test.json(.PUT, "/v1/seats", body, token: token ?? f.session)
    }
    private func snapshot(_ f: OAuthFixture) async throws -> [String: Any] {
        let r = try await f.test.json(.GET, "/v1/seats", token: f.session)
        XCTAssertEqual(r.status, .ok, String(describing: r.body))
        return try XCTUnwrap(r.body?["snapshot"] as? [String: Any], String(describing: r.body))
    }
    private func backdate(_ f: OAuthFixture) async throws {
        for row in try await SeatSnapshot.query(on: f.test.app.db).all() {
            row.updatedAt = row.updatedAt.addingTimeInterval(-10); try await row.save(on: f.test.app.db)
        }
    }

    private let lino = UUID().uuidString
    private let question = UUID().uuidString
    private func runningSeat(_ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": "claude-1", "kind": "claude", "state": "running", "card": "Plätze als Lagebild", "since": "2026-12-04T13:10:00Z"].merging(extra) { $1 }
    }
    private func order(_ id: String, _ status: String = "open", _ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": id, "text": "Auftrag \(id)", "status": status].merging(extra) { $1 }
    }
    private func fullReport() -> [String: Any] {
        let task = UUID().uuidString
        return [
            "header": ["note": "Stand", "idleWithWork": ["free": 2, "ready": 3, "reason": "Wochenziel-Bremse: nur 1,2 Konten frei"]],
            "seats": [
                runningSeat(["activity": "Schreibt die Server-Tests für das Lagebild.", "verdict": ["kind": "working", "since": "2026-12-04T13:12:00Z"]]),
                runningSeat(["id": "claude-2", "activity": "Hat eine Rückfrage gestellt.",
                             "verdict": ["kind": "waiting", "text": "Lino", "since": "2026-12-04T12:40:00Z"],
                             "waitingFor": ["person": "Lino", "personID": lino, "kind": "question", "refID": question, "since": "2026-12-04T12:40:00Z",
                                            "text": "Welche Farbe für überfällige Aufträge?"]]),
                runningSeat(["id": "claude-3", "verdict": ["kind": "stuck", "text": "kein Lebenszeichen", "since": "2026-12-04T11:00:00Z"]]),
                runningSeat(["id": "claude-4", "verdict": ["kind": "idle"]]),
                ["id": "claude-5", "kind": "claude", "state": "free"],
            ],
            "queue": [["id": "f-p", "type": "pruefung", "card": "Fertig", "since": "2026-12-04T11:30:00Z", "reviewer": "Abnahme-Agent"]],
            "orders": [
                order("H-7", "assigned", ["number": 7, "deadline": "2026-12-04T20:13:00Z", "createdAt": "2026-12-04T13:15:00Z", "job": "f-4db85d4a",
                                          "card": "Plätze als Lagebild", "taskID": task]),
                order("H-6", "question", ["number": 6, "question": "Soll die Seite auch am Handy oben stehen?"]),
                order("H-5", "done", ["number": 5, "doneAt": "2026-12-04T12:00:00Z"]),
                order("H-4"),
            ],
        ]
    }

    func testSituationFieldsRoundTrip() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, fullReport())
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let header = try XCTUnwrap(snap["header"] as? [String: Any])
            let idle = try XCTUnwrap(header["idleWithWork"] as? [String: Any], String(describing: header))
            XCTAssertEqual(idle["free"] as? Int, 2)
            XCTAssertEqual(idle["ready"] as? Int, 3)
            XCTAssertEqual(idle["reason"] as? String, "Wochenziel-Bremse: nur 1,2 Konten frei")

            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats[0]["activity"] as? String, "Schreibt die Server-Tests für das Lagebild.")
            XCTAssertEqual((seats[0]["verdict"] as? [String: Any])?["kind"] as? String, "working")
            XCTAssertEqual((seats[0]["verdict"] as? [String: Any])?["since"] as? String, "2026-12-04T13:12:00Z")
            let waiting = try XCTUnwrap(seats[1]["waitingFor"] as? [String: Any])
            XCTAssertEqual(waiting["person"] as? String, "Lino")
            XCTAssertEqual(waiting["personID"] as? String, lino)
            XCTAssertEqual(waiting["kind"] as? String, "question")
            XCTAssertEqual(waiting["refID"] as? String, question)
            XCTAssertEqual(waiting["text"] as? String, "Welche Farbe für überfällige Aufträge?")
            XCTAssertEqual((seats[1]["verdict"] as? [String: Any])?["text"] as? String, "Lino")
            XCTAssertEqual((seats[2]["verdict"] as? [String: Any])?["kind"] as? String, "stuck")
            XCTAssertEqual((seats[3]["verdict"] as? [String: Any])?["kind"] as? String, "idle")
            XCTAssertNil(seats[4]["verdict"])

            let queue = try XCTUnwrap(snap["queue"] as? [[String: Any]])
            XCTAssertEqual(queue.first?["reviewer"] as? String, "Abnahme-Agent")

            let orders = try XCTUnwrap(snap["orders"] as? [[String: Any]], String(describing: snap))
            XCTAssertEqual(orders.compactMap { $0["id"] as? String }, ["H-7", "H-6", "H-5", "H-4"], "reported order; the PWA sorts")
            XCTAssertEqual(orders[0]["number"] as? Int, 7)
            XCTAssertEqual(orders[0]["status"] as? String, "assigned")
            XCTAssertEqual(orders[0]["job"] as? String, "f-4db85d4a")
            XCTAssertEqual(orders[0]["deadline"] as? String, "2026-12-04T20:13:00Z")
            XCTAssertEqual(orders[1]["question"] as? String, "Soll die Seite auch am Handy oben stehen?")
            XCTAssertEqual(orders[2]["doneAt"] as? String, "2026-12-04T12:00:00Z")
        }
    }

    /// Older Brains report none of the new fields: same answer as before, plus an empty `orders`.
    func testReportWithoutNewFieldsGivesEmptyOrders() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, ["seats": [runningSeat()]])
            XCTAssertEqual(saved.status, .ok)
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["orders"] as? [Any])?.count, 0)
            let seat = try XCTUnwrap((snap["seats"] as? [[String: Any]])?.first)
            XCTAssertNil(seat["verdict"]); XCTAssertNil(seat["waitingFor"]); XCTAssertNil(seat["activity"])
            XCTAssertNil((snap["header"] as? [String: Any])?["idleWithWork"])
        }
    }

    /// A snapshot stored by the previous server version (no orders key) still reads.
    func testStoredSnapshotFromBeforeStillReads() async throws {
        try await fixture { f, _ in
            let old = #"{"header":{"note":"alt"},"seats":[{"id":"claude-1","kind":"claude","state":"free"}],"queue":[]}"#
            try await SeatSnapshot(userID: try f.user.requireID(), payload: old, updatedAt: Date()).save(on: f.test.app.db)
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["orders"] as? [Any])?.count, 0)
            XCTAssertEqual((snap["header"] as? [String: Any])?["note"] as? String, "alt")
        }
    }

    /// Same rule as `queue`: a malformed new field rejects the whole report (400 invalid_seats, nothing written), so the Brain
    /// can retry without it.
    func testValidationOfNewFields() async throws {
        try await fixture { f, _ in
            let bad: [[String: Any]] = [
                ["seats": [runningSeat(["verdict": ["kind": "schlaeft"]])]],
                ["seats": [runningSeat(["verdict": "working"])]],
                ["seats": [runningSeat(["verdict": ["kind": "stuck", "since": "gestern"]])]],
                ["seats": [runningSeat(["activity": String(repeating: "x", count: 161)])]],
                ["seats": [runningSeat(["waitingFor": ["kind": "question"]])]],
                ["seats": [runningSeat(["waitingFor": ["person": "Lino", "kind": "kaffee"]])]],
                ["seats": [runningSeat(["waitingFor": ["person": "Lino", "kind": "review", "refID": "keine-uuid"]])]],
                ["header": ["idleWithWork": ["free": -1, "ready": 2, "reason": "x"]], "seats": []],
                ["header": ["idleWithWork": ["free": 1, "ready": 2]], "seats": []],
                ["header": ["idleWithWork": 3], "seats": []],
                ["seats": [], "orders": [order("H-1", "vielleicht")]],
                ["seats": [], "orders": [order("H-1"), order("H-1")]],
                ["seats": [], "orders": [["id": "H-1", "status": "open"]]],
                ["seats": [], "orders": [order("H-1", "open", ["number": 0])]],
                ["seats": [], "orders": [order("H-1", "open", ["taskID": "x"])]],
                ["seats": [], "orders": (0..<51).map { order("H-\($0)") }],
                ["seats": [], "orders": "keine Liste"],
                ["seats": [], "queue": [["id": "f-p", "type": "pruefung", "reviewer": String(repeating: "r", count: 61)]]],
            ]
            for body in bad {
                let r = try await put(f, body)
                XCTAssertEqual(r.status, .badRequest, String(describing: body))
                XCTAssertEqual(r.body?["reason"] as? String, "invalid_seats", String(describing: body))
            }
            let none = try await f.test.json(.GET, "/v1/seats", token: f.session)
            XCTAssertTrue(none.body?["snapshot"] is NSNull, "nothing written")
        }
    }

    func testTextsAreFilteredAndSingleLine() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, [
                "seats": [runningSeat(["activity": "Läuft\nmit  Token ghp_1234567890abcdefghijklmnopqrstuvwxyzAB"])],
                "orders": [order("H-1", "open", ["text": "Bitte\n\nprüfen"])],
            ])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let activity = try XCTUnwrap((snap["seats"] as? [[String: Any]])?.first?["activity"] as? String)
            XCTAssertFalse(activity.contains("ghp_"), activity)
            XCTAssertFalse(activity.contains("\n"))
            XCTAssertEqual((snap["orders"] as? [[String: Any]])?.first?["text"] as? String, "Bitte prüfen")
        }
    }

    /// Fallback rule over MCP: report_seats lists `orders` (an old server answers an unknown top-level key with invalid_arguments,
    /// the Brain then retries without it) and get_seats reads everything back.
    func testMCPAcceptsOrdersAndReadsThemBack() async throws {
        try await fixture { f, access in
            let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "report_seats" })
            XCTAssertTrue(tool.description.contains("orders"))
            XCTAssertTrue(tool.description.contains("verdict"))
            let put = try await f.rpc("tools/call", ["name": "report_seats", "arguments": fullReport()], access: access)
            let putResult = try XCTUnwrap(put.body?["result"] as? [String: Any], String(describing: put.body))
            XCTAssertNotEqual(putResult["isError"] as? Bool, true, String(describing: putResult))
            let get = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: access)
            let text = try XCTUnwrap(((get.body?["result"] as? [String: Any])?["content"] as? [[String: Any]])?.first?["text"] as? String)
            let json = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
            let snap = try XCTUnwrap(json["snapshot"] as? [String: Any])
            XCTAssertEqual((snap["orders"] as? [[String: Any]])?.count, 4)
            XCTAssertNotNil(((snap["header"] as? [String: Any])?["idleWithWork"]))
        }
    }

    /// Members see seats filtered (ADR 0049): no activity, verdict, waiting person, orders, idle reason or reviewer.
    func testMembersSeeNoneOfTheSituationTexts() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let vaty = User(displayName: "Vaty", isAdmin: false); try await vaty.save(on: db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: try vaty.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
            let lab = Team(name: "LAB", founderID: try f.user.requireID()); try await lab.save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: f.user.requireID(), isAdmin: true, accepted: true).save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: vaty.requireID(), isAdmin: false, accepted: true).save(on: db)
            let saved = try await put(f, fullReport())
            XCTAssertEqual(saved.status, .ok)
            var raw = ""
            try await f.test.app.test(.GET, "/v1/seats", beforeRequest: { req in req.headers.bearerAuthorization = .init(token: token) },
                                      afterResponse: { res async in raw = res.body.string })
            XCTAssertTrue(raw.contains("\"shared\":[{"), raw)
            for leak in ["activity", "verdict", "waitingFor", "orders", "idleWithWork", "reviewer", "Wochenziel-Bremse", "Abnahme-Agent",
                         "Rückfrage", "Auftrag H-", "f-4db85d4a", lino, question] {
                XCTAssertFalse(raw.contains(leak), "leaks \(leak): \(raw)")
            }
        }
    }
}
