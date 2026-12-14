import Fluent
import XCTVapor
@testable import TodoKit

/// Card A2D9D40E (ADR 0094): notifications are chosen per project (Alles, Nur was mich betrifft, Stumm, Angepasst), children
/// inherit, and the choice counts when a trigger is queued and again when the row is sent. Two real people (Vaty and Olga),
/// an agent over MCP (a connection of the project owner), the real database of the test run (SQLite, MariaDB with
/// `TODO_TEST_MARIADB=1`), the APNs transport mocked at the wire only.
final class ProjectNotifyTests: XCTestCase {
    private struct Fx {
        let o: OAuthFixture
        let mock: MockAPNs
        let sender: APNsSender
        let vaty: PushTests.Account, olga: PushTests.Account
        let access: String
        let project: String, task: String
        var t: TestApp { o.test }
        var worker: PushWorker { PushWorker(app: t.app, sender: sender, interval: 0) }
    }

    private let vatyToken = String(repeating: "0a", count: 32), olgaToken = String(repeating: "0b", count: 32)

    private func fixture() async throws -> Fx {
        let o = try await OAuthFixture.make()
        let t = o.test
        let vaty = try await PushTests.account(t, "Vaty"), olga = try await PushTests.account(t, "Olga")
        let cfg = PushTests.config()
        t.app.settings.apns = cfg
        let mock = MockAPNs()
        let sender = try APNsSender(config: cfg, transport: mock)
        let pid = try o.project.requireID().uuidString
        for a in [vaty, olga] {
            let g = try await t.json(.PUT, "/v1/projects/\(pid)/grants", ["principalType": "person", "principalID": a.id.uuidString, "role": "edit"], token: o.session)
            XCTAssertEqual(g.status, .ok, "\(g.body ?? [:])")
        }
        for (a, token) in [(vaty, vatyToken), (olga, olgaToken)] {
            let r = try await t.json(.POST, "/v1/push/devices", ["token": token, "platform": "ios", "bundleId": "de.linolaske.todo",
                "appVersion": "1.0", "environment": "sandbox", "locale": "de-DE"], token: a.token)
            XCTAssertTrue([.ok, .created].contains(r.status), "\(r.body ?? [:])")
        }
        let task = TodoTask(ownerID: try o.user.requireID(), projectID: try o.project.requireID(), title: "Landing page")
        try await task.save(on: t.app.db)
        let access = try await o.tokens(scope: "projects:read tasks:read tasks:write comments:write").access
        let f = Fx(o: o, mock: mock, sender: sender, vaty: vaty, olga: olga, access: access, project: pid, task: try task.requireID().uuidString)
        // Vaty wrote on the card before: for the account settings he is a participant, so agent comments reach him.
        let c = try await t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "I look at this"], token: vaty.token)
        XCTAssertEqual(c.status, .created, "\(c.body ?? [:])")
        _ = try await f.worker.tick()
        return f
    }

    private func tool(_ f: Fx, _ name: String, _ args: [String: Any]) async throws -> [String: Any]? {
        let r = try await f.o.rpc("tools/call", ["name": name, "arguments": args], access: f.access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        XCTAssertNotEqual(result["isError"] as? Bool, true, text)
        return (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any]
    }

    private func choose(_ f: Fx, _ who: PushTests.Account, _ project: String, _ body: [String: Any]) async throws -> [String: Any] {
        let r = try await f.t.json(.PUT, "/v1/projects/\(project)/notifications", body, token: who.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return r.body ?? [:]
    }

    /// Runs the worker and returns every device that was sent to by this run.
    private func runAll(_ f: Fx) async throws -> [String] {
        let before = f.mock.requests.count
        _ = try await f.worker.tick()
        return f.mock.requests.dropFirst(before).map(\.deviceToken).sorted()
    }

    /// The same, only Vaty's device (Olga has her own settings and is not the subject of most checks).
    private func run(_ f: Fx) async throws -> [String] {
        let all = try await runAll(f)
        return all.filter { $0 == vatyToken }
    }

    private func agentComment(_ f: Fx, _ text: String = "Status: done") async throws {
        _ = try await tool(f, "add_comment", ["taskID": f.task, "body": text])
    }

    private func askVaty(_ f: Fx, assignee: String? = nil) async throws {
        var args: [String: Any] = ["taskID": f.task, "prompt": "Which colour?"]
        if let assignee { args["assigneeID"] = assignee }
        _ = try await tool(f, "ask_question", args)
    }

    // MARK: Without a choice everything stays as before

    func testWithoutAChoiceNothingChanges() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let one = try await f.t.json(.GET, "/v1/projects/\(f.project)/notifications", token: f.vaty.token)
        XCTAssertEqual(one.status, .ok)
        XCTAssertNil(one.body?["own"] as? [String: Any]); XCTAssertNil(one.body?["effective"] as? [String: Any])

        try await agentComment(f)
        let got = try await run(f)
        XCTAssertEqual(got, [vatyToken], "an agent comment reaches the person who wrote on the card, as before")
    }

    // MARK: Mine

    func testMineIgnoresStrangersAgentCommentButAQuestionForMeComes() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let set = try await choose(f, f.vaty, f.project, ["mode": "mine"])
        XCTAssertEqual((set["own"] as? [String: Any])?["mode"] as? String, "mine")

        try await agentComment(f)
        let none = try await run(f)
        XCTAssertEqual(none, [], "an agent comment is not about me")

        // A question without a named person goes to everybody with the right: not "mine".
        try await askVaty(f)
        let open = try await runAll(f)
        XCTAssertEqual(open, [olgaToken], "a question for everybody is not addressed to Vaty; Olga, without a choice, still hears it")

        try await askVaty(f, assignee: f.vaty.id.uuidString)
        let named = try await runAll(f)
        XCTAssertEqual(named, [vatyToken], "a question named for Vaty arrives, and only for him")
    }

    // MARK: Muted

    func testMutedSendsNothingButTheCardsStayComplete() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])
        try await askVaty(f, assignee: f.vaty.id.uuidString)
        try await agentComment(f)
        let mention = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "Hi @[Vaty](user:\(f.vaty.id.uuidString))"], token: f.olga.token)
        XCTAssertEqual(mention.status, .created, "\(mention.body ?? [:])")
        let none = try await run(f)
        XCTAssertEqual(none, [], "muted: nothing at all, not even an @ mention or a question for me")

        // "Für dich" and the card itself stay complete.
        let forMe = try await f.t.json(.GET, "/v1/for-me", token: f.vaty.token)
        XCTAssertEqual(forMe.status, .ok)
        XCTAssertEqual((forMe.body?["questions"] as? [[String: Any]])?.count, 1, "\(forMe.body ?? [:])")
    }

    func testTheChoiceIsCheckedAgainWhenSending() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        try await agentComment(f)
        // Queue without sending (no sender), then mute, then send.
        let candidates = try await Candidate.load(on: f.t.app.db)
        let queued = try await PushTriggers(db: f.t.app.db, candidates: candidates, since: Date().addingTimeInterval(-3600), now: Date()).run()
        XCTAssertEqual(queued, 1)
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])
        let before = f.mock.requests.count
        let report = try await f.worker.tick()
        XCTAssertEqual(report.sent, 0)
        XCTAssertEqual(report.skipped, 1)
        XCTAssertEqual(f.mock.requests.count, before)
    }

    // MARK: Angepasst

    func testCustomHasItsOwnSwitchForAgentComments() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let set = try await choose(f, f.vaty, f.project, ["mode": "custom", "agentComments": false])
        let own = try XCTUnwrap(set["own"] as? [String: Any])
        XCTAssertEqual(own["agentComments"] as? Bool, false)
        XCTAssertEqual((own["categories"] as? [String: Bool])?["comments"], true, "starts from what applied before")

        try await agentComment(f)
        let agent = try await run(f)
        XCTAssertEqual(agent, [], "agent comments are off")

        let person = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "Looks fine"], token: f.olga.token)
        XCTAssertEqual(person.status, .created)
        let people = try await run(f)
        XCTAssertEqual(people, [vatyToken], "comments of people still arrive")

        _ = try await choose(f, f.vaty, f.project, ["mode": "custom", "agentComments": true, "categories": ["comments": false]])
        try await agentComment(f, "Third")
        let off = try await run(f)
        XCTAssertEqual(off, [], "comments off")
    }

    func testAllTurnsOnWhatTheAccountHadOff() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        // The account switch `assignments` is off by default; "Alles" for the project means everything of this project.
        _ = try await choose(f, f.vaty, f.project, ["mode": "all"])
        let assign = try await f.t.json(.PUT, "/v1/tasks/\(f.task)/assignee", ["assigneeID": f.vaty.id.uuidString], token: f.olga.token)
        XCTAssertEqual(assign.status, .ok, "\(assign.body ?? [:])")
        let got = try await run(f)
        XCTAssertEqual(got, [vatyToken])
    }

    // MARK: Inheritance

    func testSubprojectsInheritAndCanBeChangedOnTheirOwn() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let child = try await f.t.json(.POST, "/v1/projects", ["name": "Sub", "parentID": f.project], token: f.o.session)
        let cid = try XCTUnwrap(child.body?["id"] as? String)
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])

        let inherited = try await f.t.json(.GET, "/v1/projects/\(cid)/notifications", token: f.vaty.token)
        XCTAssertNil(inherited.body?["own"] as? [String: Any])
        XCTAssertEqual((inherited.body?["effective"] as? [String: Any])?["mode"] as? String, "muted")
        XCTAssertEqual((inherited.body?["inheritedFrom"] as? [String: Any])?["name"] as? String, "Allowed")

        // Own choice in the child beats the parent's.
        let own = try await choose(f, f.vaty, cid, ["mode": "mine"])
        XCTAssertEqual((own["effective"] as? [String: Any])?["mode"] as? String, "mine")
        XCTAssertNil(own["inheritedFrom"] as? [String: Any])

        // Reset: back to the parent's.
        let reset = try await f.t.json(.DELETE, "/v1/projects/\(cid)/notifications", token: f.vaty.token)
        XCTAssertEqual(reset.status, .ok)
        XCTAssertEqual((reset.body?["effective"] as? [String: Any])?["mode"] as? String, "muted")

        // The list of all projects shows the same.
        let all = try await f.t.json(.GET, "/v1/me/project-notifications", token: f.vaty.token)
        let list = try XCTUnwrap(all.body?["projects"] as? [[String: Any]])
        XCTAssertEqual(list.count, 2)
        let row = try XCTUnwrap(list.first { ($0["projectID"] as? String)?.lowercased() == cid.lowercased() })
        XCTAssertEqual((row["effective"] as? [String: Any])?["mode"] as? String, "muted")
        XCTAssertEqual(row["parentID"] as? String, f.project.uppercased())
    }

    func testAChoiceInTheParentSilencesAMessageInTheChild() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let child = try await f.t.json(.POST, "/v1/projects", ["name": "Sub", "parentID": f.project], token: f.o.session)
        let cid = try XCTUnwrap(child.body?["id"] as? String)
        let g = try await f.t.json(.PUT, "/v1/projects/\(cid)/grants", ["principalType": "person", "principalID": f.vaty.id.uuidString, "role": "edit"], token: f.o.session)
        XCTAssertEqual(g.status, .ok, "\(g.body ?? [:])")
        let card = try await f.t.json(.POST, "/v1/tasks", ["projectID": cid, "title": "Child card"], token: f.o.session)
        let childTask = try XCTUnwrap(card.body?["id"] as? String)
        _ = try await f.t.json(.POST, "/v1/tasks/\(childTask)/comments", ["body": "I am in"], token: f.vaty.token)
        _ = try await f.worker.tick()
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])
        // (The connection of the test only reaches the parent project, so a person writes here.)
        let note = try await f.t.json(.POST, "/v1/tasks/\(childTask)/comments", ["body": "news from the team"], token: f.olga.token)
        XCTAssertEqual(note.status, .created, "\(note.body ?? [:])")
        let none = try await run(f)
        XCTAssertEqual(none, [])
    }

    // MARK: Rights and the old chat switches

    func testEveryPersonOnlyChangesHerOwnChoiceAndNeedsAccess() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])
        let olga = try await f.t.json(.GET, "/v1/projects/\(f.project)/notifications", token: f.olga.token)
        XCTAssertNil(olga.body?["own"] as? [String: Any], "Olga does not see Vaty's choice")
        let stranger = try await PushTests.account(f.t, "Nobody")
        let denied = try await f.t.json(.PUT, "/v1/projects/\(f.project)/notifications", ["mode": "muted"], token: stranger.token)
        XCTAssertEqual(denied.status, .notFound)
        let bad = try await f.t.json(.PUT, "/v1/projects/\(f.project)/notifications", ["mode": "loud"], token: f.vaty.token)
        XCTAssertEqual(bad.status, .badRequest)
        let key = try await f.t.json(.PUT, "/v1/projects/\(f.project)/notifications", ["mode": "custom", "categories": ["nope": true]], token: f.vaty.token)
        XCTAssertEqual(key.status, .badRequest)
    }

    func testTheOldChatSwitchesAreAViewOfTheChoice() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let start = try await f.t.json(.GET, "/v1/projects/\(f.project)/chat/prefs", token: f.vaty.token)
        XCTAssertEqual(start.body?["notifyProjectChat"] as? Bool, false)
        XCTAssertEqual(start.body?["notifyMentions"] as? Bool, true)
        let put = try await f.t.json(.PUT, "/v1/projects/\(f.project)/chat/prefs", ["notifyProjectChat": true], token: f.vaty.token)
        XCTAssertEqual(put.status, .ok)
        XCTAssertEqual(put.body?["notifyProjectChat"] as? Bool, true)
        let one = try await f.t.json(.GET, "/v1/projects/\(f.project)/notifications", token: f.vaty.token)
        let own = try XCTUnwrap(one.body?["own"] as? [String: Any])
        XCTAssertEqual(own["mode"] as? String, "custom")
        XCTAssertEqual((own["categories"] as? [String: Bool])?["project_chat"], true)
        _ = try await choose(f, f.vaty, f.project, ["mode": "muted"])
        let muted = try await f.t.json(.GET, "/v1/projects/\(f.project)/chat/prefs", token: f.vaty.token)
        XCTAssertEqual(muted.body?["notifyProjectChat"] as? Bool, false)
        XCTAssertEqual(muted.body?["notifyMentions"] as? Bool, false)
    }
}
