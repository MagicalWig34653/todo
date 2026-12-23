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
    /// can retry without it. `verdict` and `history` are the exception (1.4.0, Abnahme B1): they only decorate a seat, so a bad
    /// value drops that decoration instead of the whole report (testVerdictAndHistoryAreLenient).
    func testValidationOfNewFields() async throws {
        try await fixture { f, _ in
            let bad: [[String: Any]] = [
                ["seats": [runningSeat(["activity": String(repeating: "x", count: 161)])]],
                ["seats": [runningSeat(["waitingFor": ["kind": "question"]])]],
                ["seats": [runningSeat(["waitingFor": ["person": "Lino", "kind": "kaffee"]])]],
                ["seats": [runningSeat(["waitingFor": ["person": "Lino", "kind": "review", "refID": "keine-uuid"]])]],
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

    /// Members see seats filtered (ADR 0049): seats outside the projects they may read carry no activity, verdict or waiting person;
    /// orders, idle reason and reviewer never reach them (readable projects: testMemberSeesTheSituationOfReadableProjectsOnly).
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

    // MARK: 1.4.0 – what the orchestrator really sends (Abnahme f-4db85d4a B1, B2, B4; tools/seats.py since 1a78928d)

    /// A report in the exact form of `tools/seats.py --trocken` (4.12. 23:40, texts shortened): `verdict.code` in German,
    /// `history`, `header.verdicts`/`flow`, the sentence in `job`, Lino's orders as queue entries "Lino-Auftrag L-…".
    private func orchestratorReport(task: String) -> [String: Any] {
        [
            "header": ["ampel": "gruen", "freeForBrain": 3.5, "hiddenRunning": 19, "hiddenFree": 0,
                       "verdicts": ["working": 25, "waiting": 14, "stuck": 1, "free": 2, "freeDespiteReadyWork": 2],
                       "flow": ["occupied": 42, "working": 11, "windowHours": 3, "finishedPerHour": 3.33],
                       "note": "2 Plätze frei trotz bereiter Arbeit · Stand Wächter-Melder 23:40 · arbeitet 25, wartet 14, hängt 1, frei 2"],
            "seats": [
                ["id": "claude-1", "state": "running", "kind": "claude", "job": "Zug beendet 22:44, wartet auf die nächste Nachricht",
                 "lastSign": "2026-12-04T21:44:11Z", "verdict": ["code": "wartet_berechtigt", "text": "wartet: Rechenlauf", "since": "2026-12-04T22:05:09Z"],
                 "history": ["22:41 CI grün", "22:43 Commit", "22:43 Push"], "tags": ["f-7b3c1ef3", "wartet: Rechenlauf", "Wartet auf langen Lauf"],
                 "since": "2026-12-04T12:52:23Z", "project": "Todolino", "card": String(task.prefix(8)), "taskID": task],
                ["id": "Newsletter", "state": "running", "kind": "claude", "job": "Testlauf im Hintergrund läuft seit 77 min, Zug beendet 22:57",
                 "lastSign": "2026-12-04T21:57:04Z", "verdict": ["code": "arbeitet", "text": "arbeitet", "since": "2026-12-04T22:05:09Z"],
                 "history": ["20:46 Hintergrund-Task fertig", "22:11 Tests grün", "22:12 Push", "22:12 Tests grün", "22:12 Testlauf gestartet"],
                 "tags": ["f-f9acd280", "arbeitet"], "since": "2026-12-04T19:36:26Z", "project": "Newsletter"],
                ["id": "Konto #5 (extra)", "state": "running", "kind": "claude", "job": "führt Befehle aus (zuletzt 23:40)", "lastSign": "2026-12-04T20:40:11Z",
                 "verdict": ["code": "haengt", "text": "hängt seit 21:40", "since": "2026-12-04T22:05:09Z"], "history": NSNull()],
                ["id": "claude-4", "state": "running", "kind": "claude", "verdict": ["code": "wartet_grundlos", "text": "wartet grundlos"]],
                ["id": "claude-5", "state": "free", "kind": "claude"],
            ],
            "queue": [
                ["id": "L-3b04", "type": "wartet", "kind": "claude", "card": "Lino-Auftrag L-3b04", "priority": 1, "priorityLabel": "Lino-Auftrag",
                 "reason": "HITL 15:20: Fragen per Telefon klären, erster Ausbau · vergeben: f-7b3c1ef3 neu ausgerichtet (t3_thread_send)",
                 "tags": ["vergeben"], "since": "2026-12-04T14:19:57Z", "deadline": "2026-12-04T16:19:57Z"],
                ["id": "L-9a01", "type": "wartet", "kind": "claude", "card": "Lino-Auftrag L-9a01", "priority": 1, "priorityLabel": "Lino-Auftrag",
                 "reason": "HITL 18:10: Newsletter-Deploy wie Todolino · wartet auf Linos Antwort, Frage 7F3A2B1C-0D", "tags": ["wartet auf Linos Antwort"],
                 "since": "2026-12-04T17:10:00Z"],
                ["id": "L-77ee", "type": "wartet", "kind": "claude", "card": "Lino-Auftrag L-77ee", "priority": 1, "priorityLabel": "Lino-Auftrag",
                 "reason": "HITL 19:00: Plätze-Seite hell prüfen · überfällig seit 40 min, ohne Beleg", "tags": ["überfällig seit 40 min"],
                 "since": "2026-12-04T19:00:00Z", "deadline": "2026-12-04T21:00:00Z"],
                ["id": "f-p", "type": "pruefung", "card": "Fertig", "since": "2026-12-04T11:30:00Z"],
            ],
        ]
    }

    /// Card 7BBD6482 (B14): "wartet" carries when the wait began. The evaluation time stays dropped.
    func testWaitingVerdictKeepsWhenTheWaitBegan() async throws {
        try await fixture { f, _ in
            func report(_ id: String, _ extra: [String: Any]) -> [String: Any] {
                runningSeat(["id": id, "verdict": ["code": "wartet_berechtigt", "text": "wartet: Prüfung", "since": "2026-12-23T19:00:00Z"].merging(extra) { $1 }])
            }
            let saved = try await put(f, ["seats": [report("a", ["waitingSince": "2026-12-23T17:30:00Z"]), report("b", [:]),
                                                    report("c", ["waitingSince": "gestern"])]])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let verdicts = try XCTUnwrap(snap["seats"] as? [[String: Any]]).map { $0["verdict"] as? [String: Any] }
            XCTAssertEqual(verdicts[0]?["since"] as? String, "2026-12-23T17:30:00Z")
            XCTAssertNil(verdicts[1]?["since"] as? String)
            XCTAssertNil(verdicts[2]?["since"] as? String)
            XCTAssertEqual(verdicts[2]?["kind"] as? String, "waiting")
        }
    }

    /// B1: the running reporter's form is accepted (no invalid_seats) and normalised: code → kind, the marker text is not doubled,
    /// the evaluation time is not taken as "hängt seit"; history and header.verdicts are kept.
    func testOrchestratorReportAsSentIsAcceptedAndNormalised() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, orchestratorReport(task: UUID().uuidString))
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            let v0 = try XCTUnwrap(seats[0]["verdict"] as? [String: Any], String(describing: seats[0]))
            XCTAssertEqual(v0["kind"] as? String, "waiting")
            XCTAssertEqual(v0["text"] as? String, "Rechenlauf", "„wartet auf Rechenlauf“, not „wartet auf wartet: Rechenlauf“")
            XCTAssertNil(v0["code"])
            XCTAssertEqual((seats[1]["verdict"] as? [String: Any])?["kind"] as? String, "working")
            XCTAssertNil((seats[1]["verdict"] as? [String: Any])?["text"])
            let stuck = try XCTUnwrap(seats[2]["verdict"] as? [String: Any])
            XCTAssertEqual(stuck["kind"] as? String, "stuck")
            XCTAssertNil(stuck["since"], "the evaluation time is not when it got stuck; the PWA takes lastSign")
            XCTAssertEqual((seats[3]["verdict"] as? [String: Any])?["kind"] as? String, "idle")
            XCTAssertEqual(seats[0]["history"] as? [String], ["22:41 CI grün", "22:43 Commit", "22:43 Push"])
            XCTAssertEqual((seats[1]["history"] as? [String])?.count, 5)
            XCTAssertNil(seats[2]["history"])
            XCTAssertEqual(seats[0]["job"] as? String, "Zug beendet 22:44, wartet auf die nächste Nachricht")
            let verdicts = try XCTUnwrap((snap["header"] as? [String: Any])?["verdicts"] as? [String: Any])
            XCTAssertEqual(verdicts["working"] as? Int, 25); XCTAssertEqual(verdicts["waiting"] as? Int, 14)
            XCTAssertEqual(verdicts["stuck"] as? Int, 1); XCTAssertEqual(verdicts["free"] as? Int, 2)
            XCTAssertEqual(verdicts["freeDespiteReadyWork"] as? Int, 2)
        }
    }

    /// B4: as long as the orchestrator sends Lino's orders as queue entries ("Lino-Auftrag L-…"), the server turns them into
    /// `orders` (status from the reason) and takes them out of the queue, so they show once, in „Deine Aufträge ans Brain“.
    func testLinoOrdersInTheQueueBecomeOrders() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, orchestratorReport(task: UUID().uuidString))
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            XCTAssertEqual((snap["queue"] as? [[String: Any]])?.map { $0["id"] as? String }, ["f-p"])
            let orders = try XCTUnwrap(snap["orders"] as? [[String: Any]])
            XCTAssertEqual(orders.map { $0["id"] as? String }, ["L-3b04", "L-9a01", "L-77ee"])
            XCTAssertEqual(orders[0]["status"] as? String, "assigned")
            XCTAssertEqual(orders[0]["job"] as? String, "f-7b3c1ef3")
            XCTAssertEqual(orders[0]["text"] as? String, "HITL 15:20: Fragen per Telefon klären, erster Ausbau")
            XCTAssertEqual(orders[0]["createdAt"] as? String, "2026-12-04T14:19:57Z")
            XCTAssertEqual(orders[0]["deadline"] as? String, "2026-12-04T16:19:57Z")
            XCTAssertEqual(orders[1]["status"] as? String, "question")
            XCTAssertEqual(orders[2]["status"] as? String, "open")
            XCTAssertEqual(orders[2]["text"] as? String, "HITL 19:00: Plätze-Seite hell prüfen")

            // A real `orders` list wins; the queue then stays as reported.
            try await backdate(f)
            var both = orchestratorReport(task: UUID().uuidString); both["orders"] = [order("H-1")]
            let again = try await put(f, both)
            XCTAssertEqual(again.status, .ok, String(describing: again.body))
            let snap2 = try await snapshot(f)
            XCTAssertEqual((snap2["orders"] as? [[String: Any]])?.map { $0["id"] as? String }, ["H-1"])
            XCTAssertEqual((snap2["queue"] as? [[String: Any]])?.count, 4)
        }
    }

    /// `verdict` and `history` only decorate a seat: an unknown code, a wrong type or a bad date drops the decoration, the report
    /// still lands (Abnahme B1: a refused report freezes the page, and the reporter only retries on invalid_arguments).
    func testVerdictAndHistoryAreLenient() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, ["seats": [
                runningSeat(["verdict": ["kind": "schlaeft"]]),
                runningSeat(["id": "claude-2", "verdict": "working", "history": "kein Array"]),
                runningSeat(["id": "claude-3", "verdict": ["kind": "stuck", "since": "gestern"], "history": (1...7).map { "2\($0):00 Schritt \($0)" }]),
                runningSeat(["id": "claude-4", "verdict": ["code": "pausiert"], "history": [1, "22:00 ok", String(repeating: "x", count: 200)]]),
            ], "header": ["verdicts": ["working": -1]]])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats.count, 4)
            XCTAssertNil(seats[0]["verdict"]); XCTAssertNil(seats[1]["verdict"]); XCTAssertNil(seats[1]["history"])
            XCTAssertEqual((seats[2]["verdict"] as? [String: Any])?["kind"] as? String, "stuck")
            XCTAssertNil((seats[2]["verdict"] as? [String: Any])?["since"])
            XCTAssertEqual(seats[2]["history"] as? [String], (3...7).map { "2\($0):00 Schritt \($0)" }, "the last five steps")
            XCTAssertNil(seats[3]["verdict"])
            let h3 = try XCTUnwrap(seats[3]["history"] as? [String])
            XCTAssertEqual(h3.first, "22:00 ok")
            XCTAssertLessThanOrEqual(h3.last?.count ?? 0, 80)
            XCTAssertNil((snap["header"] as? [String: Any])?["verdicts"])
        }
    }

    /// Lino 4.12. 14:25: Vaty (member) sees the full situation for projects he may read (sentence, verdict, history, whom it
    /// waits for); a project he may not read stays „belegt“ without any text. Orders, idle reason and reviewer stay with the owner.
    func testMemberSeesTheSituationOfReadableProjectsOnly() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let owner = try f.user.requireID()
            let vaty = User(displayName: "Vaty", isAdmin: false); try await vaty.save(on: db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: try vaty.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
            let lab = Team(name: "LAB", founderID: owner); try await lab.save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: owner, isAdmin: true, accepted: true).save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: vaty.requireID(), isAdmin: false, accepted: true).save(on: db)
            let open = Project(ownerID: owner, parentID: nil, name: "Todolino"); try await open.save(on: db)
            try await ProjectGrant(projectID: open.requireID(), principalType: "person", principalID: vaty.requireID(), role: .read).save(on: db)
            let closed = Project(ownerID: owner, parentID: nil, name: "Geheimprojekt"); try await closed.save(on: db)
            let openID = try open.requireID().uuidString, closedID = try closed.requireID().uuidString
            let saved = try await put(f, [
                "header": ["idleWithWork": ["free": 1, "ready": 2, "reason": "Wochenziel-Bremse"]],
                "seats": [
                    runningSeat(["projectID": openID, "job": "Testlauf läuft seit 25 min", "lastSign": "2026-12-04T13:16:00Z",
                                 "verdict": ["code": "wartet_berechtigt", "text": "wartet: Prüfung"], "history": ["13:10 Tests grün", "13:16 Push"],
                                 "waitingFor": ["person": "Lino", "kind": "review"]]),
                    runningSeat(["id": "claude-2", "projectID": closedID, "job": "Geheimer Satz", "activity": "Geheime Tätigkeit",
                                 "verdict": ["kind": "stuck", "text": "Geheimgrund"], "history": ["13:00 Geheimschritt"],
                                 "waitingFor": ["person": "Lino", "kind": "question", "text": "Geheimfrage"]]),
                ],
                "queue": [["id": "f-p", "type": "pruefung", "reviewer": "Abnahme-Agent"]],
                "orders": [order("H-1")],
            ])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            var raw = ""
            try await f.test.app.test(.GET, "/v1/seats", beforeRequest: { req in req.headers.bearerAuthorization = .init(token: token) },
                                      afterResponse: { res async in raw = res.body.string })
            let body = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
            let seats = try XCTUnwrap(((body["shared"] as? [[String: Any]])?.first?["seats"]) as? [[String: Any]], raw)
            XCTAssertEqual(seats[0]["activity"] as? String, "Testlauf läuft seit 25 min", "the sentence the orchestrator writes into job")
            XCTAssertEqual(seats[0]["lastSign"] as? String, "2026-12-04T13:16:00Z")
            XCTAssertEqual((seats[0]["verdict"] as? [String: Any])?["kind"] as? String, "waiting")
            XCTAssertEqual((seats[0]["verdict"] as? [String: Any])?["text"] as? String, "Prüfung")
            XCTAssertEqual(seats[0]["history"] as? [String], ["13:10 Tests grün", "13:16 Push"])
            XCTAssertEqual((seats[0]["waitingFor"] as? [String: Any])?["person"] as? String, "Lino")
            XCTAssertEqual(seats[1]["otherProject"] as? Bool, true)
            for key in ["activity", "verdict", "history", "waitingFor", "lastSign"] { XCTAssertNil(seats[1][key], key) }
            for leak in ["Geheim", "orders", "idleWithWork", "Wochenziel-Bremse", "reviewer", "Abnahme-Agent", "Auftrag H-"] {
                XCTAssertFalse(raw.contains(leak), "leaks \(leak): \(raw)")
            }
        }
    }

    /// The orchestrator names the card by its short id; the owner reads the card's title where he may read the task.
    func testCardShortIDBecomesTheTitle() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let project = Project(ownerID: try f.user.requireID(), parentID: nil, name: "Todolino"); try await project.save(on: db)
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Plätze-Seite als Lagebild"); try await task.save(on: db)
            let taskID = try task.requireID().uuidString
            let saved = try await put(f, ["seats": [
                runningSeat(["card": String(taskID.prefix(8)), "taskID": taskID]),
                runningSeat(["id": "claude-2", "card": "1234ABCD", "taskID": UUID().uuidString]),
            ]])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats[0]["card"] as? String, "Plätze-Seite als Lagebild")
            XCTAssertEqual(seats[1]["card"] as? String, "1234ABCD", "unknown task: as reported")
        }
    }

    /// Abnahme R2 N3: an order "vergeben: f-…" carries the card that job works on (the seat or queue entry with that f-ID in the same
    /// report); "Frage 7F3A2B1C-0D" becomes the question's text and a jump to it, if the reader may read its project.
    func testOrdersFromTheQueueCarryCardAndQuestion() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let project = Project(ownerID: try f.user.requireID(), parentID: nil, name: "Todolino"); try await project.save(on: db)
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Fragen per Telefon klären"); try await task.save(on: db)
            let taskID = try task.requireID().uuidString
            let q = TaskQuestion(); q.taskID = try task.requireID(); q.askedByType = .integration; q.askedByID = UUID()
            q.prompt = "Newsletter wie Todolino deployen?"; q.options = []; q.blocking = true; q.state = "open"; q.version = 1
            try await q.save(on: db)
            let questionID = try q.requireID().uuidString
            var report = orchestratorReport(task: taskID)
            var queue = try XCTUnwrap(report["queue"] as? [[String: Any]])
            queue[1]["reason"] = "HITL 18:10: Newsletter-Deploy wie Todolino · wartet auf Linos Antwort, Frage \(questionID.prefix(11).lowercased())"
            queue[2]["reason"] = "HITL 19:00: Plätze-Seite hell prüfen · wartet auf Linos Antwort, Frage 0000AAAA-00"
            report["queue"] = queue
            let saved = try await put(f, report)
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let snap = try await snapshot(f)
            let orders = try XCTUnwrap(snap["orders"] as? [[String: Any]])
            XCTAssertEqual(orders[0]["job"] as? String, "f-7b3c1ef3")
            XCTAssertEqual(orders[0]["taskID"] as? String, taskID, "card of the seat working on f-7b3c1ef3")
            XCTAssertEqual(orders[0]["card"] as? String, "Fragen per Telefon klären")
            XCTAssertEqual(orders[1]["status"] as? String, "question")
            XCTAssertEqual(orders[1]["questionID"] as? String, questionID)
            XCTAssertEqual(orders[1]["question"] as? String, "Newsletter wie Todolino deployen?")
            XCTAssertEqual(orders[1]["taskID"] as? String, taskID)
            XCTAssertEqual(orders[1]["card"] as? String, "Fragen per Telefon klären")
            XCTAssertEqual(orders[2]["status"] as? String, "question")
            XCTAssertNil(orders[2]["questionID"], "unknown question: no jump")
            XCTAssertEqual(orders[2]["question"] as? String, "Frage 0000AAAA-00", "unknown question: the Brain's words stay")
        }
    }

    /// Agreed with the orchestrator side (05.12.): it sends `idleWithWork` whenever seats lie free despite ready work, without `reason`
    /// when the round named none. That must not refuse the report; an unreadable `idleWithWork` is dropped like the other decorations.
    func testIdleWithWorkWithoutReasonIsKeptAndBadOnesAreDropped() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, ["header": ["idleWithWork": ["free": 1, "ready": 2]], "seats": [runningSeat()]])
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let first = try await snapshot(f)
            let idle = try XCTUnwrap((first["header"] as? [String: Any])?["idleWithWork"] as? [String: Any])
            XCTAssertEqual(idle["free"] as? Int, 1)
            XCTAssertEqual(idle["ready"] as? Int, 2)
            XCTAssertNil(idle["reason"])
            for bad: Any in [["free": -1, "ready": 2, "reason": "x"], 3, ["free": 1, "ready": 2, "reason": 7]] {
                try await backdate(f)
                let r = try await put(f, ["header": ["idleWithWork": bad], "seats": [runningSeat()]])
                XCTAssertEqual(r.status, .ok, String(describing: bad))
                let again = try await snapshot(f)
                XCTAssertNil((again["header"] as? [String: Any])?["idleWithWork"], String(describing: bad))
            }
        }
    }
}
