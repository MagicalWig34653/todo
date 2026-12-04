import Fluent
import XCTVapor
@testable import TodoKit

/// Queue of the seats page (card 15E7AF83 part 2, contracts/seats.yaml 1.2.0, Lino's choice A "Rangliste" and 1BB8EFC2):
/// the Brain reports `queue`, the owner wishes "start now" (instant seat) or "move to the front" (priority 1 stays in front),
/// the Brain reads the wishes with get_seats. Members see a filtered queue (C10D41E1, chapter seats).
final class SeatsQueueTests: XCTestCase {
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
    private func wish(_ f: OAuthFixture, _ id: String, _ action: String, token: String? = nil) async throws -> Reply {
        try await f.test.json(.POST, "/v1/seats/queue/\(id)/wish", ["action": action], token: token ?? f.session)
    }
    private func queue(_ f: OAuthFixture, token: String? = nil) async throws -> [[String: Any]] {
        let r = try await f.test.json(.GET, "/v1/seats", token: token ?? f.session)
        XCTAssertEqual(r.status, .ok, String(describing: r.body))
        let snap = try XCTUnwrap(r.body?["snapshot"] as? [String: Any], String(describing: r.body))
        return try XCTUnwrap(snap["queue"] as? [[String: Any]], String(describing: snap))
    }
    /// The server keeps one write per 5 s; tests move the last report back instead of waiting.
    private func backdate(_ f: OAuthFixture) async throws {
        for row in try await SeatSnapshot.query(on: f.test.app.db).all() {
            row.updatedAt = row.updatedAt.addingTimeInterval(-10); try await row.save(on: f.test.app.db)
        }
    }
    private func entry(_ id: String, _ type: String = "folge", _ extra: [String: Any] = [:]) -> [String: Any] {
        ["id": id, "type": type, "kind": "claude", "card": "Karte \(id)", "reason": "Grund \(id)"].merging(extra) { $1 }
    }
    private func report(instant: String? = "free", _ queue: [[String: Any]]) -> [String: Any] {
        var seats: [[String: Any]] = [["id": "claude-1", "kind": "claude", "state": "running"]]
        if let instant { seats.append(["id": "sofort", "kind": "instant", "state": instant]) }
        return ["seats": seats, "queue": queue]
    }
    private func ids(_ q: [[String: Any]]) -> [String] { q.compactMap { $0["id"] as? String } }

    func testQueueRoundTripKeepsFieldsAndOrdersByRank() async throws {
        try await fixture { f, _ in
            let pid = UUID().uuidString, tid = UUID().uuidString
            let body = report([
                entry("f-c", "folge", ["rank": 3]),
                entry("f-a", "folge", ["rank": 1, "priority": 1, "priorityLabel": "Kubus", "model": "Sonnet 5.5", "deadline": "2026-12-04T21:30:00Z",
                                       "project": "Kubus Website", "projectID": pid, "taskID": tid, "since": "2026-12-04T06:00:00Z", "konto": 2, "tags": ["f-a"]]),
                entry("f-b", "folge", ["rank": 2, "priority": 2]),
                entry("f-w", "wartet", ["reason": "Deine Antwort auf eine Rückfrage fehlt."]),
                entry("f-p", "pruefung"),
                entry("f-t", "rechenlauf"),
            ])
            let saved = try await put(f, body)
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            let q = try await queue(f)
            XCTAssertEqual(ids(q), ["f-a", "f-b", "f-c", "f-w", "f-t", "f-p"], "folge by rank, then wartet, rechenlauf, pruefung in reported order")
            let a = q[0]
            XCTAssertEqual(a["priority"] as? Int, 1)
            XCTAssertEqual(a["priorityLabel"] as? String, "Kubus")
            XCTAssertEqual(a["model"] as? String, "Sonnet 5.5")
            XCTAssertEqual(a["deadline"] as? String, "2026-12-04T21:30:00Z")
            XCTAssertEqual(a["projectID"] as? String, pid)
            XCTAssertEqual(a["taskID"] as? String, tid)
            XCTAssertEqual(a["konto"] as? Int, 2)
            XCTAssertEqual(a["reason"] as? String, "Grund f-a")
            XCTAssertNil(a["wish"])
            XCTAssertEqual(q[3]["reason"] as? String, "Deine Antwort auf eine Rückfrage fehlt.")
        }
    }

    func testReportWithoutQueueGivesAnEmptyQueue() async throws {
        try await fixture { f, _ in
            let saved = try await put(f, ["seats": [["id": "claude-1", "kind": "claude", "state": "free"]]])
            XCTAssertEqual(saved.status, .ok)
            let q = try await queue(f)
            XCTAssertEqual(q.count, 0)
        }
    }

    func testQueueValidation() async throws {
        try await fixture { f, _ in
            let bad: [[[String: Any]]] = [
                [entry("x", "unbekannt")],
                [entry("x"), entry("x")],
                [entry("x", "folge", ["priority": 0])],
                [entry("x", "folge", ["priority": 4])],
                [entry("x", "folge", ["rank": -1])],
                [entry("x", "folge", ["model": String(repeating: "m", count: 61)])],
                [entry("x", "folge", ["kind": "instant"])],
                [["type": "folge"]],
                (0...24).map { entry("e\($0)") },
            ]
            for queue in bad {
                let r = try await put(f, report(queue))
                XCTAssertEqual(r.status, .badRequest, "\(queue.first ?? [:])")
            }
            let notArray = try await put(f, ["seats": [], "queue": "f-1"])
            XCTAssertEqual(notArray.status, .badRequest)
        }
    }

    func testMoveFirstGoesToNumberOneWithoutPriorityOne() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "running", [entry("f-a", "folge", ["rank": 1]), entry("f-b", "folge", ["rank": 2]), entry("f-c", "folge", ["rank": 3])]))
            let r = try await wish(f, "f-c", "moveFirst")
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
            let q = try await queue(f)
            XCTAssertEqual(ids(q), ["f-c", "f-a", "f-b"])
            XCTAssertEqual(q[0]["wish"] as? String, "moveFirst")
            XCTAssertNotNil(q[0]["wishedAt"] as? String)
        }
    }

    /// Lino's choice 1BB8EFC2: the priority-1 project stays in front, the card comes directly behind it ("Auf Nr. 2 setzen").
    func testMoveFirstStaysBehindPriorityOne() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "running", [
                entry("f-k", "folge", ["rank": 1, "priority": 1, "priorityLabel": "Kubus"]),
                entry("f-b", "folge", ["rank": 2, "priority": 2]),
                entry("f-c", "folge", ["rank": 3, "priority": 3]),
            ]))
            let r = try await wish(f, "f-c", "moveFirst")
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
            let afterFirst = try await queue(f)
            XCTAssertEqual(ids(afterFirst), ["f-k", "f-c", "f-b"])
            // A second wish goes in front of the first one, still behind priority 1.
            _ = try await wish(f, "f-b", "moveFirst")
            let afterSecond = try await queue(f)
            XCTAssertEqual(ids(afterSecond), ["f-k", "f-b", "f-c"])
        }
    }

    func testStartNowOnFreeInstantSeatThenBusy() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "free", [entry("f-a", "folge", ["rank": 1]), entry("f-b", "folge", ["rank": 2])]))
            let first = try await wish(f, "f-b", "startNow")
            XCTAssertEqual(first.status, .ok, String(describing: first.body))
            let q = try await queue(f)
            XCTAssertEqual(q.first { $0["id"] as? String == "f-b" }?["wish"] as? String, "startNow")
            // The instant seat is promised now: a second start is refused, moving to the front still works.
            let second = try await wish(f, "f-a", "startNow")
            XCTAssertEqual(second.status, .conflict)
            XCTAssertEqual(second.body?["reason"] as? String, "instant_busy")
        }
    }

    func testStartNowRefusedWhileInstantSeatRuns() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "running", [entry("f-a")]))
            let r = try await wish(f, "f-a", "startNow")
            XCTAssertEqual(r.status, .conflict)
            XCTAssertEqual(r.body?["reason"] as? String, "instant_busy")
        }
    }

    /// The orchestrator does not report an instant seat yet: the wish goes to the Brain, which decides where it starts.
    func testStartNowWithoutReportedInstantSeatIsAWishToTheBrain() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: nil, [entry("f-a")]))
            let r = try await wish(f, "f-a", "startNow")
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
        }
    }

    func testOnlyEntriesWaitingForASeatCanBeWished() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report([entry("f-w", "wartet"), entry("f-p", "pruefung"), entry("f-t", "rechenlauf")]))
            for id in ["f-w", "f-p", "f-t"] {
                let r = try await wish(f, id, "moveFirst")
                XCTAssertEqual(r.status, .conflict, id)
                XCTAssertEqual(r.body?["reason"] as? String, "not_startable", id)
            }
            let unknown = try await wish(f, "f-x", "moveFirst")
            XCTAssertEqual(unknown.status, .notFound)
            let badAction = try await wish(f, "f-w", "jump")
            XCTAssertEqual(badAction.status, .badRequest)
        }
    }

    func testNextReportDropsWishesOfEntriesThatLeftTheQueue() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "running", [entry("f-a", "folge", ["rank": 1]), entry("f-b", "folge", ["rank": 2])]))
            _ = try await wish(f, "f-b", "moveFirst")
            try await backdate(f)
            // f-b started: the Brain no longer reports it; the wish is gone with it.
            _ = try await put(f, report(instant: "running", [entry("f-a", "folge", ["rank": 1])]))
            try await backdate(f)
            _ = try await put(f, report(instant: "running", [entry("f-a", "folge", ["rank": 1]), entry("f-b", "folge", ["rank": 2])]))
            let q = try await queue(f)
            XCTAssertEqual(ids(q), ["f-a", "f-b"])
            XCTAssertNil(q[1]["wish"])
            let left = try await SeatWish.query(on: f.test.app.db).count()
            XCTAssertEqual(left, 0)
        }
    }

    func testWishChangesTheLiveToken() async throws {
        try await fixture { f, _ in
            _ = try await put(f, report(instant: "running", [entry("f-a")]))
            let before = try await LiveToken.current(on: f.test.app.db).token
            _ = try await wish(f, "f-a", "moveFirst")
            let after = try await LiveToken.current(on: f.test.app.db).token
            XCTAssertNotEqual(before, after)
        }
    }

    func testWishRequiresLoginAndAnOwnSnapshot() async throws {
        try await fixture { f, _ in
            let anonymous = try await f.test.json(.POST, "/v1/seats/queue/f-a/wish", ["action": "moveFirst"], token: nil)
            XCTAssertEqual(anonymous.status, .unauthorized)
            let none = try await wish(f, "f-a", "moveFirst")
            XCTAssertEqual(none.status, .notFound)
        }
    }

    /// The orchestrator reads the wishes with get_seats (MCP) and reports the queue with report_seats.
    func testMCPReportQueueAndReadWishes() async throws {
        try await fixture { f, access in
            let args: [String: Any] = report(instant: "running", [entry("f-a", "folge", ["rank": 1]), entry("f-b", "folge", ["rank": 2])])
            let put = try await f.rpc("tools/call", ["name": "report_seats", "arguments": args], access: access)
            let putResult = try XCTUnwrap(put.body?["result"] as? [String: Any], String(describing: put.body))
            XCTAssertNotEqual(putResult["isError"] as? Bool, true, String(describing: putResult))
            _ = try await wish(f, "f-b", "moveFirst")
            let get = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: access)
            let result = try XCTUnwrap(get.body?["result"] as? [String: Any])
            let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
            let json = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
            let q = try XCTUnwrap((json["snapshot"] as? [String: Any])?["queue"] as? [[String: Any]])
            XCTAssertEqual(ids(q), ["f-b", "f-a"])
            XCTAssertEqual(q[0]["wish"] as? String, "moveFirst")
            let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "report_seats" })
            XCTAssertTrue(tool.description.contains("queue"))
        }
    }

    // MARK: Members (C10D41E1, chapter seats; ADR 0049)

    private struct Member { let token: String; let readable: Project; let readableTask: TodoTask; let secret: Project; let secretTask: TodoTask }
    private func member(_ f: OAuthFixture) async throws -> Member {
        let db = f.test.app.db
        let lino = f.user
        let vaty = User(displayName: "Vaty", isAdmin: false); try await vaty.save(on: db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: try vaty.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
        let lab = Team(name: "LAB", founderID: try lino.requireID()); try await lab.save(on: db)
        try await TeamMembership(teamID: lab.requireID(), userID: lino.requireID(), isAdmin: true, accepted: true).save(on: db)
        try await TeamMembership(teamID: lab.requireID(), userID: vaty.requireID(), isAdmin: false, accepted: true).save(on: db)
        let readable = Project(ownerID: try lino.requireID(), parentID: nil, name: "Kubus Website"); try await readable.save(on: db)
        let readableTask = TodoTask(ownerID: try lino.requireID(), projectID: try readable.requireID(), title: "Impressum: neue Adresse"); try await readableTask.save(on: db)
        try await ProjectGrant(projectID: readable.requireID(), principalType: "person", principalID: vaty.requireID(), role: .read).save(on: db)
        let secret = Project(ownerID: try lino.requireID(), parentID: nil, name: "Formular-Backend"); try await secret.save(on: db)
        let secretTask = TodoTask(ownerID: try lino.requireID(), projectID: try secret.requireID(), title: "Schlüssel rotieren"); try await secretTask.save(on: db)
        return Member(token: token, readable: readable, readableTask: readableTask, secret: secret, secretTask: secretTask)
    }

    func testMemberSeesAFilteredQueueAndChecksOnlyAsANumber() async throws {
        try await fixture { f, _ in
            let m = try await member(f)
            let readableID = m.readable.id!.uuidString, readableTaskID = m.readableTask.id!.uuidString
            let secretID = m.secret.id!.uuidString, secretTaskID = m.secretTask.id!.uuidString
            let saved = try await put(f, report(instant: "running", [
                entry("f-a", "folge", ["rank": 1, "priority": 1, "priorityLabel": "Kubus", "model": "Geheimes Modell", "project": "Brain-Projektname",
                                       "projectID": readableID, "taskID": readableTaskID, "card": "Brain-Kartentitel", "deadline": "2026-12-04T21:30:00Z",
                                       "reason": "Brain-Grundtext", "konto": 3, "tags": ["Geheim-Marke"]]),
                entry("f-b", "folge", ["rank": 2, "projectID": secretID, "taskID": secretTaskID, "project": "Formular-Backend", "card": "Schlüssel rotieren"]),
                entry("f-w", "wartet", ["reason": "Deine Antwort fehlt (Brain-Text)"]),
                entry("f-p1", "pruefung"), entry("f-p2", "pruefung"),
            ]))
            XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
            _ = try await wish(f, "f-b", "moveFirst")

            var raw = ""
            try await f.test.app.test(.GET, "/v1/seats", beforeRequest: { req in req.headers.bearerAuthorization = .init(token: m.token) },
                                      afterResponse: { res async in raw = res.body.string })
            for leak in ["Geheimes Modell", "Brain-Projektname", "Brain-Kartentitel", "Brain-Grundtext", "Brain-Text", "Geheim-Marke", "Schlüssel rotieren",
                         "Formular-Backend", "f-a", "f-b", "f-w", "f-p1", "wish", "konto", "model", "reason", "Kubus\""] {
                XCTAssertFalse(raw.contains(leak), "leaks \(leak): \(raw)")
            }
            let body = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])
            let block = try XCTUnwrap((body["shared"] as? [[String: Any]])?.first)
            XCTAssertEqual(block["checking"] as? Int, 2)
            let q = try XCTUnwrap(block["queue"] as? [[String: Any]])
            XCTAssertEqual(q.count, 3)
            // Lino's wish already counts: f-b is behind priority 1, so the member sees the same order.
            XCTAssertEqual(q.map { $0["position"] as? Int }, [1, 2, 3])
            XCTAssertEqual(q.map { $0["type"] as? String }, ["folge", "folge", "wartet"])
            XCTAssertEqual(q[0]["priority"] as? Int, 1)
            XCTAssertEqual(q[0]["project"] as? String, "Kubus Website")
            XCTAssertEqual(q[0]["card"] as? String, "Impressum: neue Adresse")
            XCTAssertEqual(q[0]["taskID"] as? String, readableTaskID)
            XCTAssertEqual(q[0]["deadline"] as? String, "2026-12-04T21:30:00Z")
            XCTAssertEqual(q[0]["otherProject"] as? Bool, false)
            XCTAssertEqual(q[1]["otherProject"] as? Bool, true)
            XCTAssertNil(q[1]["project"]); XCTAssertNil(q[1]["card"]); XCTAssertNil(q[1]["taskID"])

            // A member cannot wish anything for Lino's queue.
            let r = try await wish(f, "f-a", "startNow", token: m.token)
            XCTAssertEqual(r.status, .notFound)
        }
    }
}
