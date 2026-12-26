import Fluent
import XCTVapor
@testable import TodoKit

/// Choice between runner and API for the sidebar assistant (card 152C59C9, contracts/assistant-chat.yaml).
final class AssistantRouteTests: XCTestCase, @unchecked Sendable {
    private final class FakeAPI: AnthropicTransport, @unchecked Sendable {
        private let lock = NSLock()
        private var seen: [String] = []
        var bodies: [String] { lock.withLock { seen } }
        func messages(_ body: Data, config: AnthropicConfig) async throws -> AnthropicHTTPResponse {
            lock.withLock { seen.append(String(decoding: body, as: UTF8.self)) }
            let reply: [String: Any] = ["stop_reason": "end_turn", "content": [["type": "text", "text": "Antwort über die API."]],
                                        "usage": ["input_tokens": 1000, "output_tokens": 100]]
            return AnthropicHTTPResponse(status: 200, body: try JSONSerialization.data(withJSONObject: reply))
        }
    }

    private struct Person { let id: UUID; let session: String }

    private func person(_ t: TestApp, _ name: String, api: Bool = true) async throws -> Person {
        let user = User(displayName: name, isAdmin: true)
        try await user.save(on: t.app.db)
        let id = try user.requireID(), session = AuthSupport.randomToken()
        try await UserSession(userID: id, tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        try await AssistantAccess(userID: id).save(on: t.app.db)
        if api { try await AssistantAPIAccess(userID: id).save(on: t.app.db) }
        return Person(id: id, session: session)
    }

    private func run(_ body: (TestApp, FakeAPI) async throws -> Void) async throws {
        let t = try await TestApp.make()
        let fake = FakeAPI()
        t.app.anthropic = AnthropicConfig(apiKey: "test-key", baseURL: "https://api.anthropic.com")
        t.app.anthropicTransport = fake
        do { try await body(t, fake) } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    private func project(_ t: TestApp, _ p: Person, _ name: String, card: String) async throws -> UUID {
        let r = try await t.json(.POST, "/v1/projects", ["name": name], token: p.session)
        let id = try XCTUnwrap(r.body?["id"] as? String)
        _ = try await t.json(.POST, "/v1/tasks", ["projectID": id, "title": card], token: p.session)
        return try XCTUnwrap(UUID(uuidString: id))
    }

    private func ask(_ t: TestApp, _ p: Person, _ text: String, route: String? = nil, project: UUID? = nil) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        var body: [String: Any] = ["text": text, "clientUUID": UUID().uuidString]
        if let route { body["route"] = route }
        if let project { body["context"] = ["projectID": project.uuidString] }
        let r = try await t.json(.POST, "/v1/assistant/messages", body, token: p.session)
        return (r.status, r.body)
    }

    private func messages(_ t: TestApp, _ p: Person, _ conversation: String, count: Int) async throws -> [[String: Any]] {
        var list: [[String: Any]] = []
        for _ in 0..<200 {
            let r = try await t.json(.GET, "/v1/assistant/conversations/\(conversation)", token: p.session)
            list = r.body?["messages"] as? [[String: Any]] ?? []
            if list.count >= count { break }
            try await Task.sleep(nanoseconds: 20_000_000)
        }
        return list
    }

    private func apiReason(_ t: TestApp, _ p: Person, project: UUID? = nil) async throws -> String? {
        let r = try await t.json(.GET, "/v1/assistant/status" + (project.map { "?projectID=\($0.uuidString)" } ?? ""), token: p.session)
        let api = try XCTUnwrap(r.body?["api"] as? [String: Any], "\(r.body ?? [:])")
        return api["reason"] as? String
    }

    func testChoiceIsStoredPerAccountAndStartsWithRunner() async throws {
        try await run { t, _ in
            let lino = try await person(t, "Lino"), other = try await person(t, "Vaty")
            let before = try await t.json(.GET, "/v1/assistant/status", token: lino.session)
            XCTAssertEqual(before.body?["route"] as? String, "runner")
            let put = try await t.json(.PUT, "/v1/assistant/route", ["route": "api"], token: lino.session)
            XCTAssertEqual(put.status, .ok, "\(put.body ?? [:])")
            let after = try await t.json(.GET, "/v1/assistant/status", token: lino.session)
            XCTAssertEqual(after.body?["route"] as? String, "api")
            let untouched = try await t.json(.GET, "/v1/assistant/status", token: other.session)
            XCTAssertEqual(untouched.body?["route"] as? String, "runner")
            let bad = try await t.json(.PUT, "/v1/assistant/route", ["route": "cloud"], token: lino.session)
            XCTAssertEqual(bad.status, .badRequest)
        }
    }

    func testAPIAnswersWithoutRunnerAndSaysItsRoute() async throws {
        try await run { t, fake in
            let p = try await person(t, "Lino")
            let id = try await project(t, p, "Frei", card: "Passkey bauen")
            t.app.settings.assistantProjects = [id]
            _ = try await t.json(.PUT, "/v1/assistant/route", ["route": "api"], token: p.session)
            let sent = try await ask(t, p, "Was steht an?", project: id)
            XCTAssertEqual(sent.status, .created, "\(sent.body ?? [:])")
            let conversation = try XCTUnwrap(sent.body?["conversationID"] as? String)
            let list = try await messages(t, p, conversation, count: 2)
            XCTAssertEqual(list.map { $0["route"] as? String }, ["api", "api"])
            XCTAssertEqual(list.last?["text"] as? String, "Antwort über die API.")
            XCTAssertEqual(fake.bodies.count, 1)
            let cost = try await ChatAssistant.monthCostMicroUSD(db: t.app.db)
            XCTAssertGreaterThan(cost, 0)
        }
    }

    func testRunnerDoesNotTakeAPIQuestionsAndAPIQuestionsStayOffTheRunnerRoute() async throws {
        try await run { t, fake in
            let p = try await person(t, "Lino")
            let sent = try await ask(t, p, "Hallo?")
            XCTAssertEqual(sent.status, .created)
            XCTAssertEqual((sent.body?["message"] as? [String: Any])?["route"] as? String, "runner")
            // Runner away: the question waits, nothing goes to the API.
            XCTAssertEqual((sent.body?["message"] as? [String: Any])?["waitReason"] as? String, "runner_offline")
            XCTAssertTrue(fake.bodies.isEmpty)
        }
    }

    func testUnavailableAPIIsRefusedWithItsReason() async throws {
        try await run { t, fake in
            let p = try await person(t, "Lino"), none = try await person(t, "Vaty", api: false)
            let released = try await project(t, p, "Frei", card: "A")
            let closed = try await project(t, p, "Zu", card: "B")
            func refused(_ who: Person, _ project: UUID?, _ reason: String, line: UInt = #line) async throws {
                let shown = try await apiReason(t, who, project: project)
                XCTAssertEqual(shown, reason, line: line)
                let r = try await ask(t, who, "Frage", route: "api", project: project)
                XCTAssertEqual(r.status, .conflict, line: line)
                XCTAssertEqual(r.body?["reason"] as? String, "api_\(reason)", line: line)
            }
            try await refused(p, nil, "project_not_released")
            t.app.settings.assistantProjects = [released]
            try await refused(p, closed, "project_not_released")
            try await refused(none, nil, "no_account_right")
            t.app.settings.assistantMonthlyLimitUSD = 0
            try await refused(p, released, "limit_reached")
            t.app.settings.assistantMonthlyLimitUSD = 200
            t.app.anthropic = nil
            try await refused(p, released, "no_key")
            XCTAssertTrue(fake.bodies.isEmpty)
        }
    }

    /// Month spend and limit reach only accounts that may use the API.
    func testStatusNamesSpendAndLimitOnlyToAllowedAccounts() async throws {
        try await run { t, _ in
            let p = try await person(t, "Lino"), none = try await person(t, "Vaty", api: false)
            t.app.settings.assistantMonthlyLimitUSD = 25
            let own = try await t.json(.GET, "/v1/assistant/status", token: p.session)
            let api = try XCTUnwrap(own.body?["api"] as? [String: Any], "\(own.body ?? [:])")
            XCTAssertEqual(api["limitUSD"] as? Int, 25)
            XCTAssertEqual(api["spentUSD"] as? Double, 0)
            let other = try await t.json(.GET, "/v1/assistant/status", token: none.session)
            let closed = try XCTUnwrap(other.body?["api"] as? [String: Any], "\(other.body ?? [:])")
            XCTAssertNil(closed["limitUSD"])
            XCTAssertNil(closed["spentUSD"])
        }
    }

    /// Only the release switch decides what reaches the API, also for questions across projects.
    func testQuestionAcrossProjectsSendsOnlyReleasedProjects() async throws {
        try await run { t, fake in
            let p = try await person(t, "Lino")
            let released = try await project(t, p, "Freigegebenes Projekt", card: "Sichtbare Karte")
            _ = try await project(t, p, "Geheimes Projekt", card: "Verborgene Karte")
            t.app.settings.assistantProjects = [released]
            let sent = try await ask(t, p, "Was ist überall offen?", route: "api")
            XCTAssertEqual(sent.status, .created, "\(sent.body ?? [:])")
            _ = try await messages(t, p, try XCTUnwrap(sent.body?["conversationID"] as? String), count: 2)
            let body = try XCTUnwrap(fake.bodies.first)
            XCTAssertTrue(body.contains("Sichtbare Karte"))
            XCTAssertFalse(body.contains("Verborgene Karte"))
            XCTAssertFalse(body.contains("Geheimes Projekt"))
        }
    }

    func testAPIAccountsAreSetByAdministratorsOnly() async throws {
        try await run { t, _ in
            let admin = try await person(t, "Lino")
            let user = User(displayName: "Otto", isAdmin: false)
            try await user.save(on: t.app.db)
            let id = try user.requireID(), session = AuthSupport.randomToken()
            try await UserSession(userID: id, tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
            let denied = try await t.json(.PUT, "/v1/admin/assistant/api-accounts/\(id)", [:], token: session)
            XCTAssertEqual(denied.status, .forbidden)
            let put = try await t.json(.PUT, "/v1/admin/assistant/api-accounts/\(id)", [:], token: admin.session)
            XCTAssertEqual(put.status, .noContent)
            let list = try await t.json(.GET, "/v1/admin/assistant/api-accounts", token: admin.session)
            XCTAssertEqual(Set(list.body?["userIDs"] as? [String] ?? []), [admin.id.uuidString, id.uuidString])
            let del = try await t.json(.DELETE, "/v1/admin/assistant/api-accounts/\(id)", token: admin.session)
            XCTAssertEqual(del.status, .noContent)
        }
    }
}
