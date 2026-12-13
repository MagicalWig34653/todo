import Fluent
import XCTVapor
@testable import TodoKit

/// Right half of the pipeline (card 76496935, contracts/seats.yaml 1.8.0): the orchestrator reports station, change times, rework,
/// stuck entries, versions, deployments and station jams in the same report; the server stores and returns them without
/// recomputing anything.
final class SeatsPipelineTests: XCTestCase {
    private func fixture(_ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: "projects:read tasks:read tasks:write"); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func putThenRead(_ f: OAuthFixture, _ body: [String: Any]) async throws -> [String: Any] {
        let saved = try await f.test.json(.PUT, "/v1/seats", body, token: f.session)
        XCTAssertEqual(saved.status, .ok, String(describing: saved.body))
        let read = try await f.test.json(.GET, "/v1/seats", token: f.session)
        return try XCTUnwrap(read.body?["snapshot"] as? [String: Any], String(describing: read.body))
    }

    /// Compare as canonical JSON: what was reported is what comes back.
    private func json(_ value: Any?) -> String {
        guard let value, let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) else { return "missing" }
        return String(decoding: data, as: UTF8.self)
    }

    private func report(task: String) -> [String: Any] {
        let trail: [[String: Any]] = [
            ["station": "work", "at": "2026-12-12T10:00:00Z"],
            ["station": "test", "at": "2026-12-12T11:00:00Z"],
            ["station": "review", "at": "2026-12-12T11:20:00Z", "result": "passed"],
        ]
        let rework: [String: Any] = ["round": 2, "from": "review", "reason": "Bild am Handy abgeschnitten", "at": "2026-12-12T09:00:00Z"]
        let station: [String: Any] = ["id": "review", "state": "running", "since": "2026-12-12T11:20:00Z", "round": 2, "reason": "Prüfer vergleicht mit der Karte"]
        let stuck: [String: Any] = ["since": "2026-12-12T08:00:00Z", "reason": "Einbau wartet auf grüne CI"]
        let published: [String: Any] = ["version": "1.4.0", "state": "published", "since": "2026-12-11T18:00:00Z",
                                        "cards": [["card": "Push am Handy", "mergedAt": "2026-12-11T16:00:00Z"]], "moreCards": 3]
        let pending: [String: Any] = ["version": "1.5.0", "state": "draft", "since": "2026-12-12T07:00:00Z", "cards": [["card": "Suche", "taskID": task]]]
        let release: [String: Any] = ["project": "Todolino", "published": published, "pending": pending, "stuck": stuck]
        let next: [String: Any] = ["person": "Lino", "personID": task, "text": "Update einspielen"]
        let deployment: [String: Any] = ["project": "Todolino", "target": "NAS", "version": "1.3.0", "since": "2026-12-10T08:00:00Z",
                                         "pendingVersion": "1.4.0", "next": next, "stuck": stuck]
        let jam: [String: Any] = ["station": "release", "since": "2026-12-05T08:00:00Z", "reason": "Entwurf seit 7 Tagen offen", "project": "Todolino"]
        return [
            "seats": [["id": "claude-1", "kind": "claude", "state": "running", "card": "Nacharbeit", "trail": trail, "rework": rework]],
            "queue": [["id": "f-1", "type": "pruefung", "card": "Fertig", "station": station, "trail": trail, "rework": rework, "stuck": stuck]],
            "releases": [release], "deployments": [deployment], "jams": [jam],
        ]
    }

    func testReportedPipelineComesBackUnchanged() async throws {
        try await fixture { f, _ in
            let task = UUID().uuidString
            let body = report(task: task)
            let snap = try await putThenRead(f, body)
            for key in ["releases", "deployments", "jams"] { XCTAssertEqual(json(snap[key]), json(body[key]), key) }
            let seat = try XCTUnwrap((snap["seats"] as? [[String: Any]])?.first)
            let sentSeat = try XCTUnwrap((body["seats"] as? [[String: Any]])?.first)
            for key in ["trail", "rework"] { XCTAssertEqual(json(seat[key]), json(sentSeat[key]), "seat \(key)") }
            let entry = try XCTUnwrap((snap["queue"] as? [[String: Any]])?.first)
            let sent = try XCTUnwrap((body["queue"] as? [[String: Any]])?.first)
            for key in ["station", "trail", "rework", "stuck"] { XCTAssertEqual(json(entry[key]), json(sent[key]), "entry \(key)") }
        }
    }

    /// Without a report the keys are absent ("Noch keine Meldung"); an empty list means reported and empty.
    func testAbsentAndEmptyStayDifferent() async throws {
        try await fixture { f, _ in
            let none = try await putThenRead(f, ["seats": []])
            for key in ["releases", "deployments", "jams"] { XCTAssertNil(none[key], key) }
            for row in try await SeatSnapshot.query(on: f.test.app.db).all() {
                row.updatedAt = row.updatedAt.addingTimeInterval(-10); try await row.save(on: f.test.app.db)
            }
            let empty = try await putThenRead(f, ["seats": [], "releases": [], "deployments": [], "jams": []])
            for key in ["releases", "deployments", "jams"] { XCTAssertEqual((empty[key] as? [Any])?.count, 0, key) }
        }
    }

    /// An unreadable new value only drops itself; the report lands (a refused report would freeze the page).
    func testUnreadableValuesAreDropped() async throws {
        try await fixture { f, _ in
            let snap = try await putThenRead(f, [
                "seats": [["id": "claude-1", "kind": "claude", "state": "running", "rework": ["reason": "ohne Runde"], "trail": "nein"]],
                "queue": [["id": "f-1", "type": "pruefung", "card": "Bleibt",
                           "station": ["id": "mars", "state": "running"], "stuck": ["since": "gestern"],
                           "trail": [["station": "test", "at": "2026-12-12T11:00:00Z"], ["station": "test"], 7]]],
                "releases": [["project": "Todolino", "published": ["version": 3], "pending": ["cards": [["taskID": "x"], ["card": "Gut"]]]], ["published": [:]]],
                "deployments": "keine Liste",
                "jams": [["station": "release"], ["station": "use", "reason": "Gut"]],
            ])
            let seat = try XCTUnwrap((snap["seats"] as? [[String: Any]])?.first)
            XCTAssertNil(seat["rework"]); XCTAssertNil(seat["trail"])
            let entry = try XCTUnwrap((snap["queue"] as? [[String: Any]])?.first)
            XCTAssertEqual(entry["card"] as? String, "Bleibt")
            XCTAssertNil(entry["station"]); XCTAssertNil(entry["stuck"])
            XCTAssertEqual((entry["trail"] as? [Any])?.count, 1)
            let releases = try XCTUnwrap(snap["releases"] as? [[String: Any]])
            XCTAssertEqual(releases.count, 1, "an entry without project is left out")
            XCTAssertNil((releases[0]["published"] as? [String: Any])?["version"])
            XCTAssertEqual(json((releases[0]["pending"] as? [String: Any])?["cards"]), json([["card": "Gut"]]))
            XCTAssertNil(snap["deployments"])
            XCTAssertEqual((snap["jams"] as? [[String: Any]])?.compactMap { $0["station"] as? String }, ["use"])
        }
    }

    func testTextsAreFilteredAndListsCapped() async throws {
        try await fixture { f, _ in
            let secret = "ghp_1234567890abcdefghijklmnopqrstuvwxyzAB"
            let snap = try await putThenRead(f, [
                "seats": [],
                "releases": (0..<30).map { ["project": "P\($0)", "pending": ["cards": (0..<25).map { ["card": "K\($0)"] }]] as [String: Any] },
                "jams": [["station": "merge", "reason": "Token\n\(secret)"]],
            ])
            let releases = try XCTUnwrap(snap["releases"] as? [[String: Any]])
            XCTAssertEqual(releases.count, 24)
            XCTAssertEqual(((releases[0]["pending"] as? [String: Any])?["cards"] as? [Any])?.count, 20)
            let reason = try XCTUnwrap((snap["jams"] as? [[String: Any]])?.first?["reason"] as? String)
            XCTAssertFalse(reason.contains("ghp_"), reason); XCTAssertFalse(reason.contains("\n"))
        }
    }

    /// Like seats (1.5.0): a readable task shows its Todolino title in a release package.
    func testReleaseCardsShowTheTaskTitle() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let project = Project(ownerID: try f.user.requireID(), parentID: nil, name: "Todolino"); try await project.save(on: db)
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Suche über alle Projekte"); try await task.save(on: db)
            let id = try task.requireID().uuidString
            let snap = try await putThenRead(f, ["seats": [], "releases": [["project": "Todolino", "published": ["cards": [["card": "1234ABCD", "taskID": id]]]]]])
            let cards = (((snap["releases"] as? [[String: Any]])?.first?["published"] as? [String: Any])?["cards"]) as? [[String: Any]]
            XCTAssertEqual(cards?.first?["card"] as? String, "Suche über alle Projekte")
        }
    }

    func testMCPReportsAndReadsThePipeline() async throws {
        try await fixture { f, access in
            let tool = try XCTUnwrap(MCPController.tools.first { $0.name == "report_seats" })
            for word in ["releases", "deployments", "jams", "station", "rework"] { XCTAssertTrue(tool.description.contains(word), word) }
            let put = try await f.rpc("tools/call", ["name": "report_seats", "arguments": report(task: UUID().uuidString)], access: access)
            let result = try XCTUnwrap(put.body?["result"] as? [String: Any], String(describing: put.body))
            XCTAssertNotEqual(result["isError"] as? Bool, true, String(describing: result))
            let get = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: access)
            let text = try XCTUnwrap(((get.body?["result"] as? [String: Any])?["content"] as? [[String: Any]])?.first?["text"] as? String)
            let body = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
            let snap = try XCTUnwrap(body["snapshot"] as? [String: Any])
            XCTAssertEqual((snap["releases"] as? [Any])?.count, 1)
            XCTAssertEqual((snap["deployments"] as? [Any])?.count, 1)
            XCTAssertEqual((snap["jams"] as? [Any])?.count, 1)
        }
    }
    /// ADR 0049: team members see none of the new fields (stage 3 brings their own view).
    func testMembersSeeNothingOfThePipeline() async throws {
        try await fixture { f, _ in
            let db = f.test.app.db
            let member = User(displayName: "Vaty", isAdmin: false); try await member.save(on: db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: try member.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
            let team = Team(name: "LAB", founderID: try f.user.requireID()); try await team.save(on: db)
            try await TeamMembership(teamID: team.requireID(), userID: f.user.requireID(), isAdmin: true, accepted: true).save(on: db)
            try await TeamMembership(teamID: team.requireID(), userID: member.requireID(), isAdmin: false, accepted: true).save(on: db)
            _ = try await putThenRead(f, report(task: UUID().uuidString))
            let seen = try await f.test.json(.GET, "/v1/seats", token: token)
            let shared = json(seen.body?["shared"])
            XCTAssertTrue(shared.contains("claude-1"), shared)
            for leak in ["rework", "trail", "releases", "deployments", "jams", "station", "stuck", "NAS", "abgeschnitten", "Entwurf"] {
                XCTAssertFalse(shared.contains(leak), "leaks \(leak): \(shared)")
            }
        }
    }
}
