import Crypto
import Fluent
import XCTVapor
@testable import TodoKit

/// Security alarms (card 6B3F41C9): an agent marks a question as an alarm over MCP, and a phone that opted in gets it
/// as a critical alert, but only from a connection of the person who is being rung.
final class SecurityAlarmTests: XCTestCase {
    private struct World {
        let f: OAuthFixture
        let mock: MockAPNs
        let sender: APNsSender
        let access: String
        let task: String
        /// Session tokens for the REST calls of the two people.
        let me: (id: UUID, session: String)
        let other: (id: UUID, session: String)
    }

    private func with(_ body: (World) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do {
            let db = f.test.app.db
            var config = APNsConfig()
            config.enabled = true
            config.keyPEM = P256.Signing.PrivateKey().pemRepresentation
            config.keyID = "ABCDE12345"; config.teamID = "TEAMID1234"
            config.topics = ["de.linolaske.todo"]
            f.test.app.settings.apns = config
            let mock = MockAPNs()
            let second = User(displayName: "Second", isAdmin: false)
            try await second.save(on: db)
            try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: second.requireID(), role: .edit).save(on: db)
            func session(_ user: User) async throws -> (id: UUID, session: String) {
                let token = AuthSupport.randomToken()
                try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: db)
                return (try user.requireID(), token)
            }
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Watch")
            try await task.save(on: db)
            let access = try await f.tokens(scope: "projects:read tasks:read tasks:write").access
            try await body(World(f: f, mock: mock, sender: try APNsSender(config: config, transport: mock), access: access,
                                 task: try task.requireID().uuidString, me: try await session(f.user), other: try await session(second)))
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    private func register(_ w: World, _ session: String, token: String, critical: Bool?) async throws {
        var body: [String: Any] = ["token": String(repeating: token, count: 32), "platform": "ios", "bundleId": "de.linolaske.todo",
                                   "environment": "sandbox", "locale": "de-DE"]
        if let critical { body["criticalAlerts"] = critical }
        let r = try await w.f.test.json(.POST, "/v1/push/devices", body, token: session)
        XCTAssertTrue([.ok, .created].contains(r.status), "\(r.status) \(r.body ?? [:])")
        XCTAssertEqual(r.body?["criticalAlerts"] as? Bool, critical ?? false)
    }

    private func mcp(_ w: World, _ name: String, _ args: [String: Any]) async throws -> [String: Any] {
        let r = try await w.f.rpc("tools/call", ["name": name, "arguments": args], access: w.access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        XCTAssertNotEqual(result["isError"] as? Bool, true, text)
        return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], text)
    }

    /// Runs one worker pass and returns the question pushes it sent, keyed by the first byte pair of the device token.
    private func sent(_ w: World) async throws -> [String: [String: Any]] {
        let before = w.mock.requests.count
        _ = try await PushWorker(app: w.f.test.app, sender: w.sender, interval: 0).tick()
        var out: [String: [String: Any]] = [:]
        for request in w.mock.requests.dropFirst(before) {
            out[String(request.deviceToken.prefix(2))] = try XCTUnwrap(try JSONSerialization.jsonObject(with: request.body) as? [String: Any])
        }
        return out
    }

    private func aps(_ payload: [String: Any]?) -> [String: Any] { payload?["aps"] as? [String: Any] ?? [:] }
    private func title(_ payload: [String: Any]?) -> String? { (aps(payload)["alert"] as? [String: Any])?["title"] as? String }

    func testAlarmIsStoredAndVisibleToAgents() async throws {
        try await with { w in
            let asked = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "New sign-in. Was that you?", "alarm": true])
            XCTAssertEqual(asked["alarm"] as? Bool, true)
            let projectID = try w.f.project.requireID().uuidString
            let listed = try await mcp(w, "list_open_questions", ["projectID": projectID])
            XCTAssertEqual((listed["items"] as? [[String: Any]])?.first?["alarm"] as? Bool, true, "\(listed)")
            let overview = try await mcp(w, "get_overview_now", ["compact": true])
            let waiting = (overview["now"] as? [String: Any])?["waiting"] as? [[String: Any]]
            XCTAssertEqual(waiting?.first?["alarm"] as? Bool, true, "\(overview)")
            let plain = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "Which colour?"])
            XCTAssertEqual(plain["alarm"] as? Bool, false)
        }
    }

    func testOwnAlarmIsCriticalOnlyOnOptedInPhones() async throws {
        try await with { w in
            try await register(w, w.me.session, token: "aa", critical: true)
            try await register(w, w.me.session, token: "bb", critical: nil)
            _ = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "New sign-in. Was that you?", "alarm": true,
                                                  "assigneeID": w.me.id.uuidString])
            let pushes = try await sent(w)
            let critical = aps(pushes["aa"]), normal = aps(pushes["bb"])
            XCTAssertEqual(critical["interruption-level"] as? String, "critical")
            let sound = critical["sound"] as? [String: Any]
            XCTAssertEqual(sound?["critical"] as? Int, 1)
            XCTAssertEqual(sound?["name"] as? String, "default")
            XCTAssertEqual(normal["sound"] as? String, "default")
            XCTAssertNil(normal["interruption-level"])
            XCTAssertEqual(title(pushes["aa"]), "Sicherheitsalarm")
            XCTAssertEqual(title(pushes["bb"]), "Sicherheitsalarm")
        }
    }

    func testOrdinaryQuestionsStayOrdinaryOnOptedInPhones() async throws {
        try await with { w in
            try await register(w, w.me.session, token: "aa", critical: true)
            _ = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "Which colour?", "assigneeID": w.me.id.uuidString])
            let pushes = try await sent(w)
            XCTAssertEqual(aps(pushes["aa"])["sound"] as? String, "default")
            XCTAssertNil(aps(pushes["aa"])["interruption-level"])
            XCTAssertEqual(title(pushes["aa"]), "Rückfrage vom Agenten")
        }
    }

    func testAnotherPersonsAgentCannotRingThroughMute() async throws {
        try await with { w in
            try await register(w, w.other.session, token: "cc", critical: true)
            _ = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "Alarm for you", "alarm": true,
                                                  "assigneeID": w.other.id.uuidString])
            let pushes = try await sent(w)
            XCTAssertEqual(title(pushes["cc"]), "Sicherheitsalarm")
            XCTAssertEqual(aps(pushes["cc"])["sound"] as? String, "default")
            XCTAssertNil(aps(pushes["cc"])["interruption-level"])
        }
    }

    /// Switching the toggle off in the app registers again with `false`.
    func testOptOutEndsCriticalDelivery() async throws {
        try await with { w in
            try await register(w, w.me.session, token: "aa", critical: true)
            try await register(w, w.me.session, token: "aa", critical: false)
            _ = try await mcp(w, "ask_question", ["taskID": w.task, "prompt": "New sign-in?", "alarm": true, "assigneeID": w.me.id.uuidString])
            let pushes = try await sent(w)
            XCTAssertNil(aps(pushes["aa"])["interruption-level"])
        }
    }
}
