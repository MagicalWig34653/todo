import Fluent
import XCTVapor
@testable import TodoKit

/// Seats for team members (card EF38C247, ADR 0049, contracts/seats.yaml 1.1.0): test list of section 3.7 of the concept.
/// "Lino" (owner) reports seats; "Vaty" is a member of Lino's team LAB. The server filters; checks run on the raw answer.
final class SeatsSharingTests: XCTestCase {
    private typealias Reply = (status: HTTPStatus, body: [String: Any]?, list: [[String: Any]]?, cookie: String?)

    private struct Person { let user: User; let token: String; var id: UUID { user.id! } }
    private struct World {
        let f: OAuthFixture
        let lino: Person, vaty: Person
        let lab: Team
        /// Readable for Vaty (Lino shares it), with a card.
        let shared: Project, sharedTask: TodoTask
        /// Not readable for Vaty.
        let secret: Project, secretTask: TodoTask
        var db: any Database { f.test.app.db }
        // Plain strings: no `try` inside dictionary literals (the Linux compiler crashes on that).
        var sharedID: String { shared.id!.uuidString }
        var sharedTaskID: String { sharedTask.id!.uuidString }
        var secretID: String { secret.id!.uuidString }
        var secretTaskID: String { secretTask.id!.uuidString }
        var labID: String { lab.id!.uuidString }
    }

    private func person(_ f: OAuthFixture, _ name: String) async throws -> Person {
        let u = User(displayName: name, isAdmin: false); try await u.save(on: f.test.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: try u.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.test.app.db)
        return Person(user: u, token: token)
    }

    private func world(_ run: (World) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let db = f.test.app.db
            let lino = try await person(f, "Lino"), vaty = try await person(f, "Vaty")
            let lab = Team(name: "LAB", founderID: lino.id); try await lab.save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: lino.id, isAdmin: true, accepted: true).save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: vaty.id, isAdmin: false, accepted: true).save(on: db)
            let shared = Project(ownerID: lino.id, parentID: nil, name: "Kubus Website"); try await shared.save(on: db)
            let sharedTask = TodoTask(ownerID: lino.id, projectID: try shared.requireID(), title: "Startseite: Team-Bereich"); try await sharedTask.save(on: db)
            try await ProjectGrant(projectID: shared.requireID(), principalType: "person", principalID: vaty.id, role: .read).save(on: db)
            let secret = Project(ownerID: lino.id, parentID: nil, name: "Formular-Backend"); try await secret.save(on: db)
            let secretTask = TodoTask(ownerID: lino.id, projectID: try secret.requireID(), title: "Vorwarnung im Plan-Schritt"); try await secretTask.save(on: db)
            try await run(World(f: f, lino: lino, vaty: vaty, lab: lab, shared: shared, sharedTask: sharedTask, secret: secret, secretTask: secretTask))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func put(_ w: World, _ p: Person, _ body: [String: Any]) async throws -> Reply {
        try await w.f.test.json(.PUT, "/v1/seats", body, token: p.token)
    }
    private func get(_ w: World, _ p: Person) async throws -> Reply {
        try await w.f.test.json(.GET, "/v1/seats", token: p.token)
    }
    /// The raw body text, to prove that nothing leaks anywhere in the answer.
    private func raw(_ w: World, _ p: Person) async throws -> String {
        var text = ""
        try await w.f.test.app.test(.GET, "/v1/seats", beforeRequest: { req in req.headers.bearerAuthorization = .init(token: p.token) },
                                    afterResponse: { res async in text = res.body.string })
        return text
    }
    private func shared(_ w: World, _ p: Person) async throws -> [[String: Any]] {
        let r = try await get(w, p)
        XCTAssertEqual(r.status, .ok, String(describing: r.body))
        return try XCTUnwrap(r.body?["shared"] as? [[String: Any]], String(describing: r.body))
    }
    private func sharedSeats(_ w: World, _ p: Person) async throws -> [[String: Any]] {
        let list = try await shared(w, p)
        XCTAssertEqual(list.count, 1, String(describing: list))
        return try XCTUnwrap(list.first?["seats"] as? [[String: Any]])
    }
    private func visibility(_ w: World, _ p: Person, team: UUID, _ visible: Bool) async throws -> Reply {
        let body: [String: Any] = ["teamID": team.uuidString, "visible": visible]
        return try await w.f.test.json(.PUT, "/v1/seats/visibility", body, token: p.token)
    }

    private func linoReport(_ w: World) throws -> [String: Any] {
        [
            "header": ["ampel": "gelb", "freeForBrain": 1.52, "codexUsedPct": 34, "note": "nur noch Kubus-Aufträge"],
            "seats": [
                ["id": "claude-1", "kind": "claude", "state": "running", "project": "Brain-Text Projekt", "projectID": w.sharedID,
                 "card": "Brain-Text Karte", "taskID": w.sharedTaskID, "job": "job-4711 Startseite", "tags": ["Kubus-Vorrang"],
                 "since": "2026-12-03T08:00:00Z", "deadline": "2026-12-04T12:52:00Z", "lastSign": "2026-12-03T08:30:00Z"],
                ["id": "claude-2", "kind": "claude", "state": "running", "project": "Formular-Backend", "projectID": w.secretID,
                 "card": "Vorwarnung im Plan-Schritt", "taskID": w.secretTaskID, "job": "job-4712 Plan-Schritt", "tags": ["Geheim-Marke"],
                 "since": "2026-12-03T07:00:00Z", "deadline": "2026-12-04T16:52:00Z", "lastSign": "2026-12-03T08:25:00Z"],
                ["id": "claude-3", "kind": "claude", "state": "free"],
                ["id": "claude-4", "kind": "claude", "state": "blocked", "blockReason": "Wochenziel"],
                ["id": "codex-1", "kind": "codex", "state": "free"],
                ["id": "sofort", "kind": "instant", "state": "running", "project": "Sofort-Projekt", "job": "Hand"],
            ],
        ]
    }

    // MARK: Owner

    func testOwnerSeesEverythingAsBeforePlusVisibleTo() async throws {
        try await world { w in
            let r0 = try await put(w, w.lino, try linoReport(w))
            XCTAssertEqual(r0.status, .ok, String(describing: r0.body))
            let r = try await get(w, w.lino)
            let snap = try XCTUnwrap(r.body?["snapshot"] as? [String: Any])
            let seats = try XCTUnwrap(snap["seats"] as? [[String: Any]])
            XCTAssertEqual(seats.count, 6)
            XCTAssertEqual(seats[0]["job"] as? String, "job-4711 Startseite")
            XCTAssertEqual(seats[0]["project"] as? String, "Brain-Text Projekt")
            XCTAssertEqual((snap["header"] as? [String: Any])?["ampel"] as? String, "gelb")
            // Own seats are not repeated in "shared".
            XCTAssertEqual((r.body?["shared"] as? [[String: Any]])?.count, 0)
            let vis = try XCTUnwrap(r.body?["visibleTo"] as? [[String: Any]])
            XCTAssertEqual(vis.count, 1)
            XCTAssertEqual(vis[0]["teamName"] as? String, "LAB")
            XCTAssertEqual(vis[0]["memberCount"] as? Int, 1)
            XCTAssertEqual(vis[0]["visible"] as? Bool, true, "P1: a team the owner manages sees the seats by default")
            XCTAssertEqual(vis[0]["isDefault"] as? Bool, true)
        }
    }

    func testVisibleToIsEmptyWithoutOwnSnapshot() async throws {
        try await world { w in
            let r = try await get(w, w.lino)
            XCTAssertTrue(r.body?["snapshot"] is NSNull)
            XCTAssertEqual((r.body?["visibleTo"] as? [[String: Any]])?.count, 0)
        }
    }

    // MARK: Member with read right

    func testMemberWithReadRightSeesProjectAndCardFromTheDatabase() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            let list = try await shared(w, w.vaty)
            XCTAssertEqual(list.count, 1)
            let block = list[0]
            XCTAssertEqual(block["ownerName"] as? String, "Lino")
            XCTAssertEqual(block["ownerID"] as? String, w.lino.id.uuidString)
            XCTAssertEqual(block["teamName"] as? String, "LAB")
            XCTAssertEqual(block["stale"] as? Bool, false)
            XCTAssertNotNil(block["updatedAt"] as? String)
            XCTAssertNil(block["header"], "P3: no header for members")
            let counts = try XCTUnwrap(block["counts"] as? [String: Any])
            // The instant seat is not shared: 5 seats, 2 free, 2 running, 1 blocked.
            XCTAssertEqual(counts["total"] as? Int, 5); XCTAssertEqual(counts["free"] as? Int, 2)
            XCTAssertEqual(counts["running"] as? Int, 2); XCTAssertEqual(counts["blocked"] as? Int, 1)

            let seats = try XCTUnwrap(block["seats"] as? [[String: Any]])
            XCTAssertEqual(seats.map { $0["id"] as? String }, ["claude-1", "claude-2", "claude-3", "claude-4", "codex-1"])
            let one = seats[0]
            XCTAssertEqual(one["otherProject"] as? Bool, false)
            XCTAssertEqual(one["project"] as? String, "Kubus Website", "name from Todolino, not the Brain text")
            XCTAssertEqual(one["projectID"] as? String, w.sharedID)
            XCTAssertEqual(one["card"] as? String, "Startseite: Team-Bereich")
            XCTAssertEqual(one["taskID"] as? String, w.sharedTaskID)
            XCTAssertEqual(one["since"] as? String, "2026-12-03T08:00:00Z")
            XCTAssertEqual(one["deadline"] as? String, "2026-12-04T12:52:00Z")
            XCTAssertEqual(one["lastSign"] as? String, "2026-12-03T08:30:00Z")
            XCTAssertNil(one["job"]); XCTAssertNil(one["tags"]); XCTAssertNil(one["blockReason"])
            // Lino 4.12. 14:25 (card 42EBA1D0): a readable project shows what runs; the sentence comes as `activity`.
            XCTAssertEqual(one["activity"] as? String, "job-4711 Startseite")
            XCTAssertEqual(seats[3]["blockCategory"] as? String, "weeklyGoal")
            XCTAssertNil(seats[3]["blockReason"])
            XCTAssertEqual(seats[2]["otherProject"] as? Bool, false, "a free seat is not another project")

            let text = try await raw(w, w.vaty)
            for leak in ["Brain-Text", "Kubus-Vorrang", "nur noch Kubus", "ampel", "Sofort-Projekt", "sofort", "Hand"] {
                XCTAssertFalse(text.contains(leak), "leaked \(leak): \(text)")
            }
        }
    }

    /// Abnahme f-4db85d4a R4 A1: the seats the Brain reports only as a number reach members as numbers, so their seat line matches the
    /// owner's (26 seats, 24 busy), without anything about the projects behind them.
    func testMemberGetsTheSeatsWithoutTileAsNumbersOnly() async throws {
        try await world { w in
            var report = try linoReport(w)
            report["header"] = ["note": "Belegt 24", "hiddenRunning": 19, "hiddenFree": 0, "hiddenBlocked": 2]
            _ = try await put(w, w.lino, report)
            let list = try await shared(w, w.vaty)
            let block = try XCTUnwrap(list.first)
            let counts = try XCTUnwrap(block["counts"] as? [String: Any])
            XCTAssertEqual(counts["total"] as? Int, 5, "total, free, running, blocked stay the tiles")
            XCTAssertEqual(counts["running"] as? Int, 2)
            XCTAssertEqual(counts["hiddenRunning"] as? Int, 19)
            XCTAssertEqual(counts["hiddenBlocked"] as? Int, 2)
            XCTAssertNil(counts["hiddenFree"], "zero is left out")
            XCTAssertNil(block["header"])
            let text = try await raw(w, w.vaty)
            XCTAssertFalse(text.contains("Belegt 24"), "the note stays the owner's: \(text)")

            // One report per 5 s: move the first one back so the second is taken.
            for row in try await SeatSnapshot.query(on: w.db).all() { row.updatedAt = row.updatedAt.addingTimeInterval(-10); try await row.save(on: w.db) }
            let second = try await put(w, w.lino, try linoReport(w))
            XCTAssertEqual(second.status, .ok, String(describing: second.body))
            let again = try await shared(w, w.vaty)
            let plain = try XCTUnwrap(again.first?["counts"] as? [String: Any])
            XCTAssertNil(plain["hiddenRunning"]); XCTAssertNil(plain["hiddenBlocked"])
        }
    }

    func testBlockReasonBecomesOneOfSixFixedWords() async throws {
        try await world { w in
            let reasons = ["Wochenziel": "weeklyGoal", "5-h-Fenster": "timeWindow", "Maschine belastet": "machineLoad", "Platte": "disk", "Codex-Wochenkontingent bis jetzt verbraucht": "quota", "Kontingent gedeckelt": "quota", "Kubus bis 14 Uhr": "other"]
            let ordered = reasons.keys.sorted()
            let seats: [[String: Any]] = ordered.enumerated().map { i, reason in ["id": "claude-\(i + 1)", "kind": "claude", "state": "blocked", "blockReason": reason] }
                + [["id": "claude-9", "kind": "claude", "state": "blocked"]]
            _ = try await put(w, w.lino, ["seats": seats])
            let got = try await sharedSeats(w, w.vaty)
            for (i, reason) in ordered.enumerated() {
                XCTAssertEqual(got[i]["blockCategory"] as? String, reasons[reason], reason)
            }
            XCTAssertEqual(got[ordered.count]["blockCategory"] as? String, "other", "blocked without reason")
            let text = try await raw(w, w.vaty)
            for reason in ordered { XCTAssertFalse(text.contains(reason), reason) }
        }
    }

    func testSeatNameOnlyInTheFormKindNumber() async throws {
        try await world { w in
            _ = try await put(w, w.lino, ["seats": [
                ["id": "claude-2", "kind": "claude", "state": "free"],
                ["id": "kubus-1", "kind": "claude", "state": "free"],
                ["id": "codex-1", "kind": "codex", "state": "free"],
                ["id": "claude-1", "kind": "codex", "state": "free"],
                ["id": "Claude-3 extra", "kind": "claude", "state": "free"],
            ]])
            let got = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(got.map { $0["id"] as? String }, ["claude-2", "Platz 2", "codex-1", "Platz 4", "Platz 5"])
        }
    }

    // MARK: Member without read right

    func testMemberWithoutReadRightSeesNothingOfTheProject() async throws {
        try await world { w in
            _ = try await put(w, w.lino, ["seats": [
                ["id": "kubus-fix", "kind": "claude", "state": "blocked", "blockReason": "Kubus bis 14 Uhr", "project": "Formular-Backend",
                 "projectID": w.secretID, "card": "Vorwarnung", "taskID": w.secretTaskID,
                 "job": "job-4712 Plan-Schritt", "tags": ["Geheim-Marke"], "since": "2026-12-03T07:00:00Z", "deadline": "2026-12-04T16:52:00Z", "lastSign": "2026-12-03T08:25:00Z"],
                ["id": "claude-2", "kind": "claude", "state": "running", "projectID": w.secretID,
                 "taskID": w.secretTaskID, "since": "2026-12-03T07:00:00Z"],
            ]])
            let got = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(got[0]["id"] as? String, "Platz 1")
            XCTAssertEqual(got[0]["blockCategory"] as? String, "other")
            XCTAssertEqual(got[0]["otherProject"] as? Bool, true)
            XCTAssertEqual(got[1]["id"] as? String, "claude-2")
            XCTAssertEqual(got[1]["otherProject"] as? Bool, true)
            for seat in got { for key in ["project", "projectID", "card", "taskID", "since", "deadline", "lastSign", "job", "tags", "blockReason"] { XCTAssertNil(seat[key], key) } }
            let text = try await raw(w, w.vaty)
            let leaks = ["Formular-Backend", "Vorwarnung", "job-4712", "Geheim-Marke", "kubus", "Kubus", "14 Uhr", w.secretID, w.secretTaskID, "2026-12-03T07:00:00Z"]
            for leak in leaks {
                XCTAssertFalse(text.contains(leak), "leaked \(leak): \(text)")
            }
        }
    }

    func testSeatWithoutProjectIDIsAnonymousEvenWithAReadableName() async throws {
        try await world { w in
            _ = try await put(w, w.lino, ["seats": [["id": "claude-1", "kind": "claude", "state": "running", "project": "Kubus Website",
                                                     "card": "Startseite", "taskID": w.sharedTaskID]]])
            let got = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(got[0]["otherProject"] as? Bool, true)
            XCTAssertNil(got[0]["project"]); XCTAssertNil(got[0]["taskID"]); XCTAssertNil(got[0]["card"])
        }
    }

    func testCardOfAnotherProjectIsDropped() async throws {
        try await world { w in
            // Readable project, but the task belongs to the secret project: the card title must not leak.
            _ = try await put(w, w.lino, ["seats": [["id": "claude-1", "kind": "claude", "state": "running",
                                                     "projectID": w.sharedID, "taskID": w.secretTaskID]]])
            let got = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(got[0]["project"] as? String, "Kubus Website")
            XCTAssertNil(got[0]["card"]); XCTAssertNil(got[0]["taskID"])
            let text = try await raw(w, w.vaty)
            XCTAssertFalse(text.contains("Vorwarnung"))
        }
    }

    func testRevokedReadRightIsAnonymousOnTheNextQuery() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            let before = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(before[0]["project"] as? String, "Kubus Website")
            try await ProjectGrant.query(on: w.db).filter(\.$principalID == w.vaty.id).delete()
            let after = try await sharedSeats(w, w.vaty)
            XCTAssertEqual(after[0]["otherProject"] as? Bool, true)
            XCTAssertNil(after[0]["project"])
        }
    }

    // MARK: Who sees the seats at all

    func testTeamSwitchedOffShowsNothingAndOnAgain() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            let off = try await visibility(w, w.lino, team: try w.lab.requireID(), false)
            XCTAssertEqual(off.status, .ok, String(describing: off.body))
            let list = try XCTUnwrap(off.body?["visibleTo"] as? [[String: Any]])
            XCTAssertEqual(list.first?["visible"] as? Bool, false)
            XCTAssertEqual(list.first?["isDefault"] as? Bool, false)
            let none = try await shared(w, w.vaty)
            XCTAssertEqual(none.count, 0)
            _ = try await visibility(w, w.lino, team: try w.lab.requireID(), true)
            let again = try await shared(w, w.vaty)
            XCTAssertEqual(again.count, 1)
        }
    }

    func testTeamTheOwnerDoesNotManageIsOffUntilSwitchedOn() async throws {
        try await world { w in
            let club = Team(name: "Verein", founderID: w.vaty.id); try await club.save(on: w.db)
            try await TeamMembership(teamID: club.requireID(), userID: w.vaty.id, isAdmin: true, accepted: true).save(on: w.db)
            try await TeamMembership(teamID: club.requireID(), userID: w.lino.id, isAdmin: false, accepted: true).save(on: w.db)
            // Lab off: Vaty sees Lino's seats only if Lino switches the club on.
            _ = try await visibility(w, w.lino, team: try w.lab.requireID(), false)
            _ = try await put(w, w.lino, try linoReport(w))
            let r = try await get(w, w.lino)
            let vis = try XCTUnwrap(r.body?["visibleTo"] as? [[String: Any]])
            XCTAssertEqual(vis.map { $0["teamName"] as? String }, ["LAB", "Verein"])
            XCTAssertEqual(vis[1]["visible"] as? Bool, false); XCTAssertEqual(vis[1]["isDefault"] as? Bool, true)
            let hidden = try await shared(w, w.vaty)
            XCTAssertEqual(hidden.count, 0)
            _ = try await visibility(w, w.lino, team: try club.requireID(), true)
            let shown = try await shared(w, w.vaty)
            XCTAssertEqual(shown.first?["teamName"] as? String, "Verein")
        }
    }

    func testOpenInvitationAndLeftTeamSeeNothing() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            let membership = try await TeamMembership.query(on: w.db).filter(\.$userID == w.vaty.id).first()
            membership!.accepted = false; try await membership!.save(on: w.db)
            let invited = try await shared(w, w.vaty)
            XCTAssertEqual(invited.count, 0)
            try await membership!.delete(on: w.db)
            let left = try await shared(w, w.vaty)
            XCTAssertEqual(left.count, 0)
        }
    }

    func testOwnerWithOpenInvitationDoesNotShare() async throws {
        try await world { w in
            let other = try await person(w.f, "Gast")
            let t = Team(name: "Fremd", founderID: other.id); try await t.save(on: w.db)
            try await TeamMembership(teamID: t.requireID(), userID: other.id, isAdmin: true, accepted: true).save(on: w.db)
            try await TeamMembership(teamID: t.requireID(), userID: w.lino.id, isAdmin: true, accepted: false).save(on: w.db)
            _ = try await put(w, w.lino, try linoReport(w))
            let r = try await get(w, other)
            XCTAssertEqual((r.body?["shared"] as? [[String: Any]])?.count, 0)
            let vis = try await visibility(w, w.lino, team: try t.requireID(), true)
            XCTAssertEqual(vis.status, .notFound)
        }
    }

    func testStrangerGetsTheEmptyAnswerAsToday() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            let stranger = try await person(w.f, "Fremd")
            let r = try await get(w, stranger)
            XCTAssertEqual(r.status, .ok)
            XCTAssertTrue(r.body?["snapshot"] is NSNull)
            XCTAssertEqual((r.body?["shared"] as? [[String: Any]])?.count, 0)
            XCTAssertEqual((r.body?["visibleTo"] as? [[String: Any]])?.count, 0)
            let text = try await raw(w, stranger)
            XCTAssertFalse(text.contains("Lino")); XCTAssertFalse(text.contains("claude"))
            // Switching a foreign team is not possible either.
            let denied = try await visibility(w, stranger, team: try w.lab.requireID(), true)
            XCTAssertEqual(denied.status, .notFound)
        }
    }

    func testVisibilityValidatesTheBody() async throws {
        try await world { w in
            let bodies: [[String: Any]] = [[:], ["teamID": "nope", "visible": true], ["teamID": w.labID], ["teamID": w.labID, "visible": "ja"]]
            for body in bodies {
                let r = try await w.f.test.json(.PUT, "/v1/seats/visibility", body, token: w.lino.token)
                XCTAssertEqual(r.status, .badRequest, String(describing: body))
            }
            let anonBody: [String: Any] = ["teamID": w.labID, "visible": true]
            let anon = try await w.f.test.json(.PUT, "/v1/seats/visibility", anonBody)
            XCTAssertEqual(anon.status, .unauthorized)
        }
    }

    func testMemberWhoReportsOwnSeatsGetsOwnAboveShared() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            _ = try await put(w, w.vaty, ["seats": [["id": "claude-1", "kind": "claude", "state": "free"]]])
            let r = try await get(w, w.vaty)
            XCTAssertEqual(((r.body?["snapshot"] as? [String: Any])?["seats"] as? [[String: Any]])?.count, 1)
            XCTAssertEqual((r.body?["shared"] as? [[String: Any]])?.first?["ownerName"] as? String, "Lino")
            // And Lino sees Vaty's seats? Vaty does not manage LAB: off by default.
            let lino = try await get(w, w.lino)
            XCTAssertEqual((lino.body?["shared"] as? [[String: Any]])?.count, 0)
        }
    }

    func testStaleSharedSnapshot() async throws {
        try await world { w in
            _ = try await put(w, w.lino, try linoReport(w))
            for row in try await SeatSnapshot.query(on: w.db).all() { row.updatedAt = row.updatedAt.addingTimeInterval(-16 * 60); try await row.save(on: w.db) }
            let list = try await shared(w, w.vaty)
            XCTAssertEqual(list.first?["stale"] as? Bool, true)
        }
    }

    // MARK: Live and MCP

    func testVisibilityChangeAndReportChangeTheLiveToken() async throws {
        try await world { w in
            let t0 = try await LiveToken.current(on: w.db).token
            _ = try await visibility(w, w.lino, team: try w.lab.requireID(), false)
            let t1 = try await LiveToken.current(on: w.db).token
            XCTAssertNotEqual(t0, t1)
            _ = try await put(w, w.lino, try linoReport(w))
            let t2 = try await LiveToken.current(on: w.db).token
            XCTAssertNotEqual(t1, t2)
        }
    }

    func testMCPConnectionSeesOnlyItsAllowedProjects() async throws {
        // The fixture's user holds a connection limited to "Allowed"; it also reads "Excluded" (own project).
        let f = try await OAuthFixture.make()
        do {
            let db = f.test.app.db
            let access = try await f.tokens().access
            let lino = try await person(f, "Lino")
            let lab = Team(name: "LAB", founderID: lino.id); try await lab.save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: lino.id, isAdmin: true, accepted: true).save(on: db)
            try await TeamMembership(teamID: lab.requireID(), userID: f.user.requireID(), accepted: true).save(on: db)
            let allowedID = try f.project.requireID().uuidString, excludedID = try f.other.requireID().uuidString
            let report: [String: Any] = ["seats": [
                ["id": "claude-1", "kind": "claude", "state": "running", "projectID": allowedID],
                ["id": "claude-2", "kind": "claude", "state": "running", "projectID": excludedID],
            ]]
            let r = try await f.test.json(.PUT, "/v1/seats", report, token: lino.token)
            XCTAssertEqual(r.status, .ok, String(describing: r.body))

            // REST (the person): both projects readable.
            let rest = try await f.test.json(.GET, "/v1/seats", token: f.session)
            let restSeats = try XCTUnwrap(((rest.body?["shared"] as? [[String: Any]])?.first?["seats"]) as? [[String: Any]])
            XCTAssertEqual(restSeats.map { $0["project"] as? String }, ["Allowed", "Excluded"])

            // MCP (the connection): only the allowed project.
            let call = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: access)
            let result = try XCTUnwrap(call.body?["result"] as? [String: Any], String(describing: call.body))
            let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
            let json = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
            let seats = try XCTUnwrap(((json["shared"] as? [[String: Any]])?.first?["seats"]) as? [[String: Any]], text)
            XCTAssertEqual(seats[0]["project"] as? String, "Allowed")
            XCTAssertEqual(seats[1]["otherProject"] as? Bool, true)
            XCTAssertFalse(text.contains("Excluded"))
            XCTAssertFalse(text.contains(excludedID))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
}

// MARK: Instant seat (card 0812C8D9, contracts/seats.yaml 1.3.0): the owner hands one card to it by hand.

extension SeatsSharingTests {
    private func assign(_ w: World, _ p: Person, _ taskID: String) async throws -> Reply {
        let body: [String: Any] = ["taskID": taskID]
        return try await w.f.test.json(.PUT, "/v1/seats/instant", body, token: p.token)
    }
    private var freeSeat: [String: Any] { ["seats": [["id": "sofort", "kind": "instant", "state": "free"]]] }
    private func instant(_ w: World, _ p: Person) async throws -> [String: Any]? {
        let r = try await get(w, p)
        XCTAssertTrue(r.body?.keys.contains("instant") ?? false, "instant is always present, null while nothing is assigned")
        return r.body?["instant"] as? [String: Any]
    }

    func testOwnerAssignsReplacesAndWithdrawsTheInstantSeat() async throws {
        try await world { w in
            _ = try await put(w, w.lino, freeSeat)
            let before = try await instant(w, w.lino)
            XCTAssertNil(before)

            let r = try await assign(w, w.lino, w.sharedTaskID)
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
            let one = try await instant(w, w.lino)
            XCTAssertEqual(one?["taskID"] as? String, w.sharedTaskID)
            XCTAssertEqual(one?["projectID"] as? String, w.sharedID)
            XCTAssertEqual(one?["projectName"] as? String, "Kubus Website")
            XCTAssertEqual(one?["title"] as? String, "Startseite: Team-Bereich")
            XCTAssertNotNil(one?["assignedAt"] as? String)

            // One seat: a second card replaces the first.
            let again = try await assign(w, w.lino, w.secretTaskID)
            XCTAssertEqual(again.status, .ok, String(describing: again.body))
            let two = try await instant(w, w.lino)
            XCTAssertEqual(two?["taskID"] as? String, w.secretTaskID)

            // The member sees neither the card nor the assignment (ADR 0049).
            let members = try await instant(w, w.vaty)
            XCTAssertNil(members)
            let text = try await raw(w, w.vaty)
            XCTAssertFalse(text.contains("Vorwarnung"))
            XCTAssertFalse(text.contains(w.secretTaskID))

            let gone = try await w.f.test.json(.DELETE, "/v1/seats/instant", token: w.lino.token)
            XCTAssertEqual(gone.status, .ok, String(describing: gone.body))
            let after = try await instant(w, w.lino)
            XCTAssertNil(after)
        }
    }

    func testInstantSeatRefusesWhatCannotBeStarted() async throws {
        try await world { w in
            let early = try await assign(w, w.lino, w.sharedTaskID)
            XCTAssertEqual(early.status, .conflict, "no seats reported yet: nobody would start the card")
            _ = try await put(w, w.lino, freeSeat)
            _ = try await put(w, w.vaty, ["seats": [["id": "sofort", "kind": "instant", "state": "free"]]])

            // Vaty reads the shared project but may not change it; the secret card does not exist for them.
            let readOnly = try await assign(w, w.vaty, w.sharedTaskID)
            XCTAssertEqual(readOnly.status, .forbidden)
            let hidden = try await assign(w, w.vaty, w.secretTaskID)
            XCTAssertEqual(hidden.status, .notFound)
            let bad = try await assign(w, w.lino, "kein-uuid")
            XCTAssertEqual(bad.status, .badRequest)

            w.sharedTask.status = "done"
            try await w.sharedTask.save(on: w.db)
            let done = try await assign(w, w.lino, w.sharedTaskID)
            XCTAssertEqual(done.status, .conflict)
        }
    }

    func testInstantAssignmentEndsWhenTheSeatReportsTheCardOrTheCardIsDone() async throws {
        try await world { w in
            _ = try await put(w, w.lino, freeSeat)
            _ = try await assign(w, w.lino, w.sharedTaskID)
            // Outside the write rate limit.
            let row = try await SeatSnapshot.query(on: w.db).filter(\.$userID == w.lino.id).first()
            row?.updatedAt = Date().addingTimeInterval(-60)
            try await row?.save(on: w.db)
            let running: [String: Any] = ["id": "sofort", "kind": "instant", "state": "running", "taskID": w.sharedTaskID]
            let started = try await put(w, w.lino, ["seats": [running]])
            XCTAssertEqual(started.status, .ok, String(describing: started.body))
            let consumed = try await instant(w, w.lino)
            XCTAssertNil(consumed, "the seat reports the card as running: the request is fulfilled")

            _ = try await assign(w, w.lino, w.secretTaskID)
            w.secretTask.status = "done"
            try await w.secretTask.save(on: w.db)
            let finished = try await instant(w, w.lino)
            XCTAssertNil(finished)
        }
    }

    /// One thing on the instant seat: a start wished from the queue (card 15E7AF83) and a card by hand exclude each other.
    func testCardByHandAndQueueStartExcludeEachOther() async throws {
        try await world { w in
            let entry: [String: Any] = ["id": "f-1", "type": "folge", "rank": 1, "taskID": w.secretTaskID]
            let body: [String: Any] = ["seats": [["id": "sofort", "kind": "instant", "state": "free"]], "queue": [entry]]
            let reported = try await put(w, w.lino, body)
            XCTAssertEqual(reported.status, .ok, String(describing: reported.body))
            let wishBody: [String: Any] = ["action": "startNow"]

            _ = try await assign(w, w.lino, w.sharedTaskID)
            let wishAfterCard = try await w.f.test.json(.POST, "/v1/seats/queue/f-1/wish", wishBody, token: w.lino.token)
            XCTAssertEqual(wishAfterCard.status, .conflict)

            _ = try await w.f.test.json(.DELETE, "/v1/seats/instant", token: w.lino.token)
            let wished = try await w.f.test.json(.POST, "/v1/seats/queue/f-1/wish", wishBody, token: w.lino.token)
            XCTAssertEqual(wished.status, .ok, String(describing: wished.body))
            let cardAfterWish = try await assign(w, w.lino, w.sharedTaskID)
            XCTAssertEqual(cardAfterWish.status, .conflict)
        }
    }

    func testBusyInstantSeatTakesNoCardByHand() async throws {
        try await world { w in
            _ = try await put(w, w.lino, ["seats": [["id": "sofort", "kind": "instant", "state": "running"]]])
            let r = try await assign(w, w.lino, w.sharedTaskID)
            XCTAssertEqual(r.status, .conflict)
        }
    }

    func testMCPGetSeatsCarriesTheAssignmentOnlyForAllowedProjects() async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens().access
            let r = try await f.test.json(.PUT, "/v1/seats", ["seats": [["id": "sofort", "kind": "instant", "state": "free"]]], token: f.session)
            XCTAssertEqual(r.status, .ok, String(describing: r.body))
            func seatsText(project: Project) async throws -> String {
                let task = TodoTask(ownerID: try f.user.requireID(), projectID: try project.requireID(), title: "Karte in \(project.name)")
                try await task.save(on: f.test.app.db)
            let id = try task.requireID().uuidString   // not inside the literal: the Linux compiler crashes on that
            let body: [String: Any] = ["taskID": id]
                let set = try await f.test.json(.PUT, "/v1/seats/instant", body, token: f.session)
                XCTAssertEqual(set.status, .ok, String(describing: set.body))
                let call = try await f.rpc("tools/call", ["name": "get_seats", "arguments": [:]], access: access)
                let result = try XCTUnwrap(call.body?["result"] as? [String: Any], String(describing: call.body))
                return try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
            }
            let allowed = try await seatsText(project: f.project)
            XCTAssertTrue(allowed.contains("Karte in Allowed"), allowed)
            let excluded = try await seatsText(project: f.other)
            XCTAssertFalse(excluded.contains("Karte in Excluded"), excluded)
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }
}
