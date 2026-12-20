import Foundation
import XCTVapor
@testable import TodoKit

/// Card F62DE324: asking for a higher role from the project chat notifies whoever manages the project. REST request →
/// push worker → APNs transport (mocked at the wire only).
final class RoleRequestPushTests: XCTestCase {
    private struct Fx {
        let t: TestApp; let mock: MockAPNs; let sender: APNsSender
        let owner: PushTests.Account, manager: PushTests.Account, editor: PushTests.Account, asker: PushTests.Account
        let project: String
        var worker: PushWorker { PushWorker(app: t.app, sender: sender, interval: 0) }
    }

    private let ownerToken = String(repeating: "01", count: 32), managerToken = String(repeating: "02", count: 32)
    private let editorToken = String(repeating: "03", count: 32), askerToken = String(repeating: "04", count: 32)

    private func fixture(ownerLocale: String = "de-DE") async throws -> Fx {
        let t = try await TestApp.make()
        let owner = try await PushTests.account(t, "Olga"), manager = try await PushTests.account(t, "Mara")
        let editor = try await PushTests.account(t, "Emil"), asker = try await PushTests.account(t, "Vaty")
        let cfg = PushTests.config()
        t.app.settings.apns = cfg
        let mock = MockAPNs()
        let sender = try APNsSender(config: cfg, transport: mock)
        let p = try await t.json(.POST, "/v1/projects", ["name": "Website-Relaunch"], token: owner.token)
        let pid = try XCTUnwrap(p.body?["id"] as? String)
        let f = Fx(t: t, mock: mock, sender: sender, owner: owner, manager: manager, editor: editor, asker: asker, project: pid)
        try await grant(f, manager, "manage")
        try await grant(f, editor, "edit")
        try await grant(f, asker, "read")
        for (a, token, locale) in [(owner, ownerToken, ownerLocale), (manager, managerToken, "de-DE"), (editor, editorToken, "de-DE"), (asker, askerToken, "de-DE")] {
            let r = try await t.json(.POST, "/v1/push/devices", ["token": token, "platform": "ios", "bundleId": "de.linolaske.todo",
                "appVersion": "1.0", "environment": "sandbox", "locale": locale], token: a.token)
            XCTAssertTrue([.ok, .created].contains(r.status), "\(r.body ?? [:])")
        }
        return f
    }

    private func grant(_ f: Fx, _ who: PushTests.Account, _ role: String) async throws {
        let g = try await f.t.json(.PUT, "/v1/projects/\(f.project)/grants", ["principalType": "person", "principalID": who.id.uuidString, "role": role], token: f.owner.token)
        XCTAssertEqual(g.status, .ok, "\(g.body ?? [:])")
    }

    private func ask(_ f: Fx, _ role: String) async throws {
        let r = try await f.t.json(.POST, "/v1/projects/\(f.project)/chat/role-request", ["role": role], token: f.asker.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    private func recipients(_ f: Fx) -> [String] { f.mock.requests.map(\.deviceToken).sorted() }

    private func payload(_ r: APNsRequest) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: r.body) as? [String: Any])
    }

    private func alert(_ r: APNsRequest) throws -> [String: String] {
        let aps = try XCTUnwrap(try payload(r)["aps"] as? [String: Any])
        return try XCTUnwrap(aps["alert"] as? [String: String])
    }

    private func enqueueOnly(_ f: Fx) async throws -> Int {
        let candidates = try await Candidate.load(on: f.t.app.db)
        return try await PushTriggers(db: f.t.app.db, candidates: candidates, since: Date().addingTimeInterval(-3600), now: Date()).run()
    }

    func testAskReachesWhoeverManagesAndNobodyElse() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        try await ask(f, "comment")
        let report = try await f.worker.tick()
        XCTAssertEqual(report.sent, 2)
        XCTAssertEqual(recipients(f), [ownerToken, managerToken], "not the asker, not a member without the manage right")

        // Asking for the same role again changes nothing; asking for a higher one is news.
        try await ask(f, "comment")
        let same = try await f.worker.tick()
        XCTAssertEqual(same.enqueued, 0)
        try await ask(f, "edit")
        let higher = try await f.worker.tick()
        XCTAssertEqual(higher.sent, 2)
    }

    /// Card 7BB1167B: the app finds the request a tapped notification is about by the id in the open list.
    func testOpenListCarriesTheSubjectOfTheNotification() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        try await ask(f, "comment")
        _ = try await f.worker.tick()
        let subject = try XCTUnwrap(try payload(try XCTUnwrap(f.mock.requests.first))["subjectID"] as? String)
        let list = try await f.t.app.testable().sendRequest(.GET, "/v1/me/role-requests", headers: ["Authorization": "Bearer \(f.manager.token)"])
        let rows = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(list.body.readableBytesView)) as? [[String: Any]])
        XCTAssertEqual(rows.compactMap { $0["id"] as? String }, [subject])
    }

    func testTextNamesWhoProjectAndRoleAndTheTapOpensTheProject() async throws {
        let f = try await fixture(ownerLocale: "en-US"); defer { Task { await f.t.shutdown() } }
        for a in [f.owner, f.manager] {
            let on = try await f.t.json(.POST, "/v1/me/push-prefs", ["showContent": true], token: a.token)
            XCTAssertEqual(on.status, .ok)
        }
        try await ask(f, "edit")
        _ = try await f.worker.tick()
        let german = try XCTUnwrap(f.mock.requests.first { $0.deviceToken == managerToken })
        XCTAssertEqual(try alert(german), ["title": "Rollenanfrage: Website-Relaunch",
                                           "body": "Vaty fragt im Projekt „Website-Relaunch“ die Rolle „Bearbeiten“ an."])
        let english = try XCTUnwrap(f.mock.requests.first { $0.deviceToken == ownerToken })
        XCTAssertEqual(try alert(english), ["title": "Role request: Website-Relaunch",
                                            "body": "Vaty asks for the “Edit” role in the project “Website-Relaunch”."])
        // Tap target: the installed app opens the project (kind `comment` without a task), where the shares are changed.
        let root = try payload(german)
        XCTAssertEqual(root["kind"] as? String, "comment")
        XCTAssertEqual(root["projectID"] as? String, f.project.uppercased())
        XCTAssertNil(root["taskID"])
        let row = try await RoleRequest.query(on: f.t.app.db).first()
        XCTAssertEqual(root["subjectID"] as? String, row?.id?.uuidString)
        XCTAssertEqual((root["aps"] as? [String: Any])?["category"] as? String, "TODO_ROLE_REQUEST")
    }

    /// Without „Inhalte anzeigen“ (the default) nothing about who, where or which role leaves the server as text.
    func testWithoutShowContentTheTextOnlySaysThatARequestWaits() async throws {
        let f = try await fixture(ownerLocale: "en-US"); defer { Task { await f.t.shutdown() } }
        try await ask(f, "edit")
        _ = try await f.worker.tick()
        XCTAssertEqual(recipients(f), [ownerToken, managerToken])
        let german = try XCTUnwrap(f.mock.requests.first { $0.deviceToken == managerToken })
        XCTAssertEqual(try alert(german), ["title": "Eine Rollenanfrage wartet auf dich", "body": ""])
        let english = try XCTUnwrap(f.mock.requests.first { $0.deviceToken == ownerToken })
        XCTAssertEqual(try alert(english), ["title": "A role request is waiting for you", "body": ""])
        XCTAssertEqual(try payload(german)["projectID"] as? String, f.project.uppercased(), "the tap still opens the project")
    }

    func testSettingsOfThePersonApply() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let off = try await f.t.json(.POST, "/v1/me/push-prefs", ["categories": ["confirmations": false]], token: f.owner.token)
        XCTAssertEqual(off.status, .ok)
        try await ask(f, "comment")
        _ = try await f.worker.tick()
        XCTAssertEqual(recipients(f), [managerToken])
    }

    func testAnsweredOrNoLongerManagedAsksAreNotSent() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        // Granted between queueing and sending.
        try await ask(f, "comment")
        let queued = try await enqueueOnly(f)
        XCTAssertEqual(queued, 2)
        try await grant(f, f.asker, "comment")
        let granted = try await f.worker.tick()
        XCTAssertEqual(granted.skipped, 2)

        // Declined between queueing and sending.
        try await ask(f, "edit")
        _ = try await enqueueOnly(f)
        let declined = try await f.t.json(.DELETE, "/v1/projects/\(f.project)/role-requests/\(f.asker.id.uuidString)", token: f.owner.token)
        XCTAssertEqual(declined.status, .noContent)
        let after = try await f.worker.tick()
        XCTAssertEqual(after.skipped, 2)

        // The manage right is gone before sending: only the owner still hears it.
        try await ask(f, "edit")
        _ = try await enqueueOnly(f)
        try await grant(f, f.manager, "edit")
        let lost = try await f.worker.tick()
        XCTAssertEqual(lost.sent, 1)
        XCTAssertEqual(lost.skipped, 1)
        XCTAssertEqual(recipients(f), [ownerToken])
    }
}
