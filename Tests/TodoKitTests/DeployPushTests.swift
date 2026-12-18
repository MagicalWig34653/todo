import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Card 44C2DC50: a requested deploy is pushed to everybody who may approve it, and once more when it still waits after
/// `PushTriggers.deployReminderDelay`. Whole backend over HTTP and MCP with the database; only Apple and the deploy server are
/// recording doubles.
extension DeployTargetTests {
    private struct PushWorld {
        let f: Fixture
        let mock: MockAPNs
        let sender: APNsSender
        let target: String
        let editor: PushTests.Account
        var worker: PushWorker { PushWorker(app: f.app, sender: sender, interval: 0) }
    }

    private func send(_ f: Fixture, _ method: HTTPMethod, _ path: String, _ body: Obj, token: String? = nil,
                      file: StaticString = #filePath, line: UInt = #line) async throws -> Obj {
        let r = try await f.test.json(method, path, body, token: token ?? f.session)
        XCTAssertTrue((200..<300).contains(r.status.code), "\(path): \(r.status) \(r.body ?? [:])", file: file, line: line)
        return r.body ?? [:]
    }

    /// An account with a registered device (token = 64 times `digit`) and, unless nil, a role in the project.
    private func member(_ f: Fixture, _ digit: String, role: String?) async throws -> PushTests.Account {
        let a = try await PushTests.account(f.test, "Person \(digit)")
        if let role {
            _ = try await send(f, .PUT, "/v1/projects/\(f.projectID)/grants", ["principalType": "person", "principalID": a.id.uuidString, "role": role])
        }
        try await device(f, digit, token: a.token)
        return a
    }

    private func device(_ f: Fixture, _ digit: String, token: String) async throws {
        _ = try await send(f, .POST, "/v1/push/devices", ["token": String(repeating: digit, count: 64), "platform": "ios",
                                                          "bundleId": "de.linolaske.todo", "locale": "de-DE"], token: token)
    }

    private func pushWorld(_ body: (PushWorld) async throws -> Void) async throws {
        try await fixture { f in
            var cfg = PushTests.config(); cfg.enabled = true
            f.app.settings.apns = cfg
            let mock = MockAPNs()
            let made = try await f.created(["protocol": "ftps", "port": 21])
            // The owner of the project requests; a second person may approve.
            try await device(f, "a", token: f.session)
            let editor = try await member(f, "b", role: "edit")
            try await body(PushWorld(f: f, mock: mock, sender: try APNsSender(config: cfg, transport: mock),
                                     target: try XCTUnwrap(made["id"] as? String), editor: editor))
        }
    }

    private func planned(_ w: PushWorld, _ text: String = "neu\n") async throws -> String {
        let r = try await send(w.f, .POST, "/v1/deploy-targets/\(w.target)/plans", ["files": [Self.upload("index.php", text)]])
        return try XCTUnwrap((r["plan"] as? Obj)?["id"] as? String, "\(r)")
    }

    @discardableResult
    private func requested(_ w: PushWorld, token: String? = nil) async throws -> String {
        let id = try await planned(w)
        _ = try await send(w.f, .POST, "/v1/deploy-plans/\(id)/request", [:], token: token)
        return id
    }

    /// Who got a notification since `mark`, as the digits of the device tokens.
    private func reached(_ w: PushWorld, since mark: Int = 0) -> [String] {
        w.mock.requests.dropFirst(mark).map { String($0.deviceToken.prefix(1)) }.sorted()
    }

    private func payloads(_ w: PushWorld, since mark: Int = 0) throws -> [Obj] {
        try w.mock.requests.dropFirst(mark).map { try XCTUnwrap(JSONSerialization.jsonObject(with: $0.body) as? Obj) }
    }

    private func later(_ hours: Double) -> Date { Date().addingTimeInterval(hours * 3600) }

    func testARequestedDeployReachesEverybodyWhoMayApproveAndNobodyElse() async throws {
        try await pushWorld { w in
            _ = try await member(w.f, "c", role: "comment")
            _ = try await member(w.f, "d", role: "read")
            _ = try await member(w.f, "e", role: nil)
            _ = try await planned(w)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), [], "a plan nobody asked for yet is not announced")
            let plan = try await requested(w)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), ["b"], "not the person who requested, nobody without the deploy right")
            let p = try XCTUnwrap(try payloads(w).first)
            XCTAssertEqual(p["projectID"] as? String, w.f.projectID)
            XCTAssertEqual(p["subjectID"] as? String, plan)
            // The PWA route of exactly this plan (web/src/lib/routing.ts needs target and plan).
            let url = try XCTUnwrap(p["url"] as? String)
            let head = "/project/\(w.f.projectID)/deploy?target=", tail = "&plan=\(plan)"
            XCTAssertTrue(url.hasPrefix(head) && url.hasSuffix(tail), url)
            XCTAssertNotNil(UUID(uuidString: String(url.dropFirst(head.count).dropLast(tail.count))), url)
            // The Apple app opens the project for `comment` without a task (as for role requests).
            XCTAssertEqual(p["kind"] as? String, "comment")
            XCTAssertNil(p["taskID"])
            let aps = try XCTUnwrap(p["aps"] as? Obj)
            XCTAssertEqual((aps["alert"] as? Obj)?["title"] as? String, "Deploy wartet auf Freigabe")
            XCTAssertFalse(String(decoding: w.mock.requests[0].body, as: UTF8.self).contains("Kubus Test"), "no names without the opt-in")
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), ["b"], "once per plan")
        }
    }

    func testADeployAnAgentRequestedAlsoReachesTheOwnerOfTheConnectionWithContent() async throws {
        try await pushWorld { w in
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["showContent": true])
            let id = try await planned(w)
            let asked = try await w.f.mcp(try await w.f.o.tokens(scope: CommandCenterTests.scopes + " projects:write").access, "request_deploy", ["planID": id])
            XCTAssertFalse(asked.isError, asked.text)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), ["a", "b"])
            let mine = try XCTUnwrap(w.mock.requests.first { $0.deviceToken.hasPrefix("a") })
            let text = String(decoding: mine.body, as: UTF8.self)
            XCTAssertTrue(text.contains("Kubus Test"), text)
        }
    }

    func testTheNotificationSettingsAndTheStateOfThePlanStopIt() async throws {
        try await pushWorld { w in
            let muted = try await member(w.f, "c", role: "edit")
            _ = try await send(w.f, .PUT, "/v1/projects/\(w.f.projectID)/notifications", ["mode": "muted"], token: muted.token)
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["categories": ["agent_reviews": false]], token: w.editor.token)
            try await requested(w)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), [])
            // Decided before the worker ran: nothing left to announce.
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["categories": ["agent_reviews": true]], token: w.editor.token)
            let second = try await requested(w)
            _ = try await send(w.f, .POST, "/v1/deploy-plans/\(second)/reject", [:])
            var mark = w.mock.requests.count
            _ = try await w.worker.tick()
            XCTAssertFalse(try payloads(w, since: mark).contains { $0["subjectID"] as? String == second })
            // With the switch on again the next request arrives; the muted project stays quiet.
            mark = w.mock.requests.count
            try await requested(w)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w, since: mark), ["b"])
        }
    }

    func testTheReminderComesOnceAfterFourHoursCanBeSwitchedOffAndNotAfterADecision() async throws {
        try await pushWorld { w in
            let off = try await member(w.f, "c", role: "edit")
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["categories": ["deploy_reminder": false]], token: off.token)
            let plan = try await requested(w)
            _ = try await w.worker.tick()
            XCTAssertEqual(reached(w), ["b", "c"])
            var mark = w.mock.requests.count
            _ = try await w.worker.tick(now: later(3.9))
            XCTAssertEqual(reached(w, since: mark), [], "not before four hours")
            _ = try await w.worker.tick(now: later(4.1))
            XCTAssertEqual(reached(w, since: mark), ["b"], "switched off for c, the requester is not asked")
            let p = try XCTUnwrap(try payloads(w, since: mark).first)
            XCTAssertEqual(p["subjectID"] as? String, plan)
            XCTAssertEqual(((p["aps"] as? Obj)?["alert"] as? Obj)?["title"] as? String, "Deploy wartet noch")
            mark = w.mock.requests.count
            _ = try await w.worker.tick(now: later(8))
            XCTAssertEqual(reached(w, since: mark), [], "at most once per deploy")

            // The reminder depends on the notices about approvals: with them off it stays away, although it is switched on.
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["categories": ["agent_reviews": false]], token: w.editor.token)
            _ = try await requested(w)
            _ = try await w.worker.tick()
            mark = w.mock.requests.count
            _ = try await w.worker.tick(now: later(5))
            XCTAssertFalse(reached(w, since: mark).contains("b"))
            _ = try await send(w.f, .POST, "/v1/me/push-prefs", ["categories": ["agent_reviews": true]], token: w.editor.token)

            // Decided before the reminder is due: none.
            let second = try await requested(w)
            _ = try await w.worker.tick()
            _ = try await send(w.f, .POST, "/v1/deploy-plans/\(second)/reject", [:])
            mark = w.mock.requests.count
            _ = try await w.worker.tick(now: later(5))
            XCTAssertEqual(reached(w, since: mark), [])

            // Approved before the reminder is due: none either.
            let third = try await requested(w)
            _ = try await w.worker.tick()
            _ = try await send(w.f, .POST, "/v1/deploy-plans/\(third)/approve", ["overrideDrift": true])
            mark = w.mock.requests.count
            _ = try await w.worker.tick(now: later(5))
            XCTAssertEqual(reached(w, since: mark), [])
        }
    }
}
