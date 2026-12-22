import Fluent
import XCTVapor
@testable import TodoKit

/// Chat tab (contracts/chat.yaml, ADR 0050): thread list, read marker, unread counters, prefs, writing rights of the
/// project chat and the push rules for mentions.
/// Takes values, not autoclosures: `try await` is not allowed inside XCTAssert arguments.
fileprivate func eq<T: Equatable>(_ a: T, _ b: T, _ message: String = "", line: UInt = #line) { XCTAssertEqual(a, b, message, line: line) }

final class ChatTests: XCTestCase {
    struct Account { let id: UUID; let token: String }

    private func account(_ t: TestApp, _ name: String) async throws -> Account {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: t.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        return Account(id: try user.requireID(), token: token)
    }

    private func project(_ t: TestApp, _ a: Account, _ name: String = "Chat project") async throws -> String {
        let r = try await t.json(.POST, "/v1/projects", ["name": name], token: a.token)
        XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private func task(_ t: TestApp, _ a: Account, _ pid: String, _ title: String = "Card") async throws -> String {
        let r = try await t.json(.POST, "/v1/tasks", ["projectID": pid, "title": title], token: a.token)
        XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private func grant(_ t: TestApp, _ owner: Account, _ pid: String, _ who: Account, _ role: String) async throws {
        let r = try await t.json(.PUT, "/v1/projects/\(pid)/grants", ["principalType": "person", "principalID": who.id.uuidString, "role": role], token: owner.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
    }

    @discardableResult private func say(_ t: TestApp, _ a: Account, project pid: String, _ body: String) async throws -> HTTPStatus {
        try await t.json(.POST, "/v1/projects/\(pid)/comments", ["body": body], token: a.token).status
    }

    @discardableResult private func say(_ t: TestApp, _ a: Account, task tid: String, _ body: String) async throws -> HTTPStatus {
        try await t.json(.POST, "/v1/tasks/\(tid)/comments", ["body": body], token: a.token).status
    }

    private func threads(_ t: TestApp, _ a: Account, _ pid: String, unreadOnly: Bool = false) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await t.json(.GET, "/v1/projects/\(pid)/chat/threads\(unreadOnly ? "?unreadOnly=true" : "")", token: a.token)
        return (r.status, r.body)
    }

    private func item(_ items: [[String: Any]], _ i: Int) -> [String: Any] { i < items.count ? items[i] : [:] }
    private func list(_ body: [String: Any]?) -> [[String: Any]] { body?["threads"] as? [[String: Any]] ?? [] }

    // MARK: Thread list

    func testThreadListOrderUnreadOwnMessagesAndQuestions() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), guest = try await account(t, "Gina"), outsider = try await account(t, "Otto")
        let pid = try await project(t, owner)
        try await grant(t, owner, pid, guest, "comment")
        let empty = try await threads(t, guest, pid)
        XCTAssertEqual(empty.status, .ok)
        // The project chat is always first, even when empty.
        XCTAssertEqual(list(empty.body).count, 1)
        XCTAssertEqual(item(list(empty.body), 0)["key"] as? String, "project")
        XCTAssertEqual(item(list(empty.body), 0)["kind"] as? String, "project")
        XCTAssertEqual(item(list(empty.body), 0)["title"] as? String, "Chat project")
        XCTAssertEqual(item(list(empty.body), 0)["unread"] as? Int, 0)

        let older = try await task(t, owner, pid, "Older card"), newer = try await task(t, owner, pid, "Newer card")
        _ = try await task(t, owner, pid, "Silent card")
        try await say(t, owner, task: older, "first")
        try await Task.sleep(nanoseconds: 1_100_000_000)
        try await say(t, owner, task: newer, "second")
        try await say(t, owner, task: newer, "third")
        try await say(t, owner, project: pid, "hello team")

        var r = try await threads(t, guest, pid)
        var items = list(r.body)
        XCTAssertEqual(items.map { $0["title"] as? String }, ["Chat project", "Newer card", "Older card"], "silent cards are no conversations")
        XCTAssertEqual(items.map { $0["unread"] as? Int }, [1, 2, 1])
        XCTAssertEqual(r.body?["unreadTotal"] as? Int, 4)
        XCTAssertEqual(r.body?["role"] as? String, "comment")
        XCTAssertEqual(r.body?["canWriteProjectChat"] as? Bool, false)
        XCTAssertEqual(r.body?["canWriteCards"] as? Bool, true)
        XCTAssertEqual(item(items, 0)["canWrite"] as? Bool, false)
        XCTAssertEqual(item(items, 1)["canWrite"] as? Bool, true)
        let last = item(items, 1)["lastMessage"] as? [String: Any]
        XCTAssertEqual(last?["body"] as? String, "third")
        XCTAssertEqual(last?["authorName"] as? String, "Olga")
        XCTAssertNotNil(item(items, 1)["taskID"] as? String)
        XCTAssertEqual(item(items, 1)["key"] as? String, "task:\(newer)")

        // Own messages never count.
        r = try await threads(t, owner, pid)
        XCTAssertEqual(r.body?["unreadTotal"] as? Int, 0)

        // unreadOnly keeps the project chat and drops quiet cards.
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/task:\(older)/read", token: guest.token).status, .noContent)
        r = try await threads(t, guest, pid, unreadOnly: true)
        items = list(r.body)
        XCTAssertEqual(items.map { $0["key"] as? String }, ["project", "task:\(newer)"])

        // Open question: a thread without comments; addressed to nobody means for everybody.
        let quiet = try await task(t, owner, pid, "Question card")
        let q = TaskQuestion()
        q.taskID = UUID(uuidString: quiet)!; q.askedByType = .integration; q.askedByID = UUID(); q.prompt = "Which one?"
        q.options = []; q.blocking = false; q.state = "open"; q.version = 1
        try await q.save(on: t.app.db)
        let other = TaskQuestion()
        other.taskID = UUID(uuidString: quiet)!; other.askedByType = .integration; other.askedByID = UUID(); other.prompt = "Answered"
        other.options = []; other.blocking = false; other.state = "answered"; other.version = 1
        try await other.save(on: t.app.db)
        r = try await threads(t, guest, pid)
        let card = try XCTUnwrap(list(r.body).first { $0["key"] as? String == "task:\(quiet)" })
        XCTAssertEqual(card["openQuestions"] as? Int, 1)
        XCTAssertEqual(card["openQuestionForMe"] as? Bool, true)
        q.assigneeID = owner.id; try await q.save(on: t.app.db)
        r = try await threads(t, guest, pid)
        XCTAssertEqual(list(r.body).first { $0["key"] as? String == "task:\(quiet)" }?["openQuestionForMe"] as? Bool, false)
        r = try await threads(t, owner, pid)
        XCTAssertEqual(list(r.body).first { $0["key"] as? String == "task:\(quiet)" }?["openQuestionForMe"] as? Bool, true)

        // Invisible projects are 404.
        eq(try await threads(t, outsider, pid).status, .notFound)
    }

    func testReadMarkerAndBaselineAndKeyValidation() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), guest = try await account(t, "Gina")
        let pid = try await project(t, owner), other = try await project(t, owner, "Other")
        try await grant(t, owner, pid, guest, "read")
        let tid = try await task(t, owner, pid)
        let foreign = try await task(t, owner, other)
        try await say(t, owner, project: pid, "one")
        try await say(t, owner, task: tid, "two")
        eq(try await threads(t, guest, pid).body?["unreadTotal"] as? Int, 2)

        let read = try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/project/read", token: guest.token)
        XCTAssertEqual(read.status, .noContent)
        eq(try await threads(t, guest, pid).body?["unreadTotal"] as? Int, 1)
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/task:\(tid)/read", token: guest.token).status, .noContent)
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/task:\(tid)/read", token: guest.token).status, .noContent, "idempotent")
        eq(try await threads(t, guest, pid).body?["unreadTotal"] as? Int, 0)
        // The marker is private: the owner's view is not touched, and new messages count again.
        try await Task.sleep(nanoseconds: 1_100_000_000)
        try await say(t, owner, task: tid, "three")
        eq(try await threads(t, guest, pid).body?["unreadTotal"] as? Int, 1)

        // Unknown key, other project's card, invisible project.
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/nonsense/read", token: guest.token).status, .notFound)
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/task:\(foreign)/read", token: guest.token).status, .notFound)
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/task:\(UUID())/read", token: guest.token).status, .notFound)
        let stranger = try await account(t, "Sam")
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/threads/project/read", token: stranger.token).status, .notFound)

        // Baseline: messages from before the roll-out are not new, newer ones are.
        let found = try await ChatBaseline.query(on: t.app.db).first()
        let baseline = try XCTUnwrap(found)
        baseline.at = Date().addingTimeInterval(3600)
        try await baseline.save(on: t.app.db)
        let late = try await account(t, "Late")
        try await grant(t, owner, pid, late, "read")
        eq(try await threads(t, late, pid).body?["unreadTotal"] as? Int, 0)
    }

    // MARK: Unread overview

    func testUnreadOverviewCountsVisibleProjectsAndForYou() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), me = try await account(t, "Mia"), outsider = try await account(t, "Otto")
        let shared = try await project(t, owner, "Shared"), hidden = try await project(t, owner, "Hidden")
        try await grant(t, owner, shared, me, "edit")
        let mentioned = try await task(t, owner, shared, "Mention card"), mine = try await task(t, owner, shared, "My card"),
            joined = try await task(t, owner, shared, "Joined card"), noise = try await task(t, owner, shared, "Noise card")
        let hiddenTask = try await task(t, owner, hidden, "Secret card")
        // Mia is responsible for "My card" and commented on "Joined card".
        if let row = try await TodoTask.find(UUID(uuidString: mine), on: t.app.db) { row.assigneeID = me.id; try await row.save(on: t.app.db) }
        try await say(t, me, task: joined, "my own remark")
        try await Task.sleep(nanoseconds: 1_100_000_000)
        try await say(t, owner, task: mentioned, "ping @[Mia](user:\(me.id.uuidString)) please look")
        try await say(t, owner, task: mine, "update on your card")
        try await say(t, owner, task: joined, "reply to you")
        try await say(t, owner, task: noise, "unrelated")
        try await say(t, owner, project: shared, "project note")
        try await say(t, owner, project: shared, "@[Mia](user:\(me.id.uuidString)) project mention")
        try await say(t, owner, task: hiddenTask, "secret")
        try await say(t, owner, project: hidden, "secret chat")

        let r = try await t.json(.GET, "/v1/me/chat/unread", token: me.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        XCTAssertEqual(r.body?["total"] as? Int, 6)
        let projects = r.body?["projects"] as? [[String: Any]] ?? []
        XCTAssertEqual(projects.count, 1, "hidden projects are not counted")
        XCTAssertEqual(projects.first?["projectID"] as? String, shared)
        XCTAssertEqual(projects.first?["unread"] as? Int, 6)
        let forYou = r.body?["forYou"] as? [[String: Any]] ?? []
        let reasons = Dictionary(uniqueKeysWithValues: forYou.map { ($0["key"] as? String ?? "", $0["reason"] as? String ?? "") })
        XCTAssertEqual(reasons, ["task:\(mentioned)": "mention", "task:\(mine)": "reply", "task:\(joined)": "reply", "project": "mention"])
        XCTAssertEqual(forYou.first { $0["key"] as? String == "project" }?["projectName"] as? String, "Shared")
        XCTAssertEqual(forYou.first { $0["key"] as? String == "project" }?["unread"] as? Int, 2)

        // Reading drops the conversation from the list.
        _ = try await t.json(.POST, "/v1/projects/\(shared)/chat/threads/task:\(mentioned)/read", token: me.token)
        let after = try await t.json(.GET, "/v1/me/chat/unread", token: me.token)
        XCTAssertEqual(after.body?["total"] as? Int, 5)
        XCTAssertFalse((after.body?["forYou"] as? [[String: Any]] ?? []).contains { $0["key"] as? String == "task:\(mentioned)" })
        let none = try await t.json(.GET, "/v1/me/chat/unread", token: outsider.token)
        XCTAssertEqual(none.body?["total"] as? Int, 0)
    }

    // MARK: Prefs

    func testPrefsDefaultToggleAndRights() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), reader = try await account(t, "Rita"), outsider = try await account(t, "Otto")
        let pid = try await project(t, owner)
        try await grant(t, owner, pid, reader, "read")
        var r = try await t.json(.GET, "/v1/projects/\(pid)/chat/prefs", token: reader.token)
        XCTAssertEqual(r.body?["notifyProjectChat"] as? Bool, false)
        r = try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", ["notifyProjectChat": true], token: reader.token)
        XCTAssertEqual(r.status, .ok); XCTAssertEqual(r.body?["notifyProjectChat"] as? Bool, true)
        eq(try await t.json(.GET, "/v1/projects/\(pid)/chat/prefs", token: reader.token).body?["notifyProjectChat"] as? Bool, true)
        eq(try await t.json(.GET, "/v1/projects/\(pid)/chat/prefs", token: owner.token).body?["notifyProjectChat"] as? Bool, false, "private per account")
        eq(try await threads(t, reader, pid).body?["notifyProjectChat"] as? Bool, true)
        r = try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", ["notifyProjectChat": false], token: reader.token)
        XCTAssertEqual(r.body?["notifyProjectChat"] as? Bool, false)
        eq(try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", ["notifyProjectChat": true], token: outsider.token).status, .notFound)
        eq(try await t.json(.GET, "/v1/projects/\(pid)/chat/prefs", token: outsider.token).status, .notFound)
        eq(try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", [:], token: reader.token).status, .badRequest)
    }

    // MARK: Rights of the project chat

    func testProjectChatWritingNeedsEditCardsNeedComment() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), editor = try await account(t, "Eva"), commenter = try await account(t, "Cem"), reader = try await account(t, "Rita")
        let pid = try await project(t, owner)
        try await grant(t, owner, pid, editor, "edit"); try await grant(t, owner, pid, commenter, "comment"); try await grant(t, owner, pid, reader, "read")
        let tid = try await task(t, owner, pid)
        eq(try await say(t, editor, project: pid, "ok"), .created)
        eq(try await say(t, commenter, project: pid, "no"), .forbidden)
        eq(try await say(t, reader, project: pid, "no"), .forbidden)
        // Cards stay open for comment rights.
        eq(try await say(t, commenter, task: tid, "card ok"), .created)
        eq(try await say(t, reader, task: tid, "card no"), .forbidden)
        let asEditor = try await threads(t, editor, pid)
        XCTAssertEqual(asEditor.body?["canWriteProjectChat"] as? Bool, true)
        eq(try await threads(t, reader, pid).body?["canWriteCards"] as? Bool, false)
    }

    // MARK: Mentions

    func testMentionTokenParsing() {
        let a = UUID(), b = UUID()
        XCTAssertEqual(ChatMentions.userIDs(in: "hi @[Ann](user:\(a.uuidString)) and @[B](user:\(b.uuidString.lowercased()))"), [a, b])
        XCTAssertEqual(ChatMentions.userIDs(in: "#[Card](task:\(a.uuidString)) is not a person"), [])
        XCTAssertEqual(ChatMentions.userIDs(in: "@[Broken](user:not-a-uuid) @Ann"), [])
    }
}

extension ChatTests {
    // MARK: Role request (Nachforderung B3, concept 10.3)

    func testRoleRequestReaderAsksForCommentAndEdit() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), reader = try await account(t, "Rita"), outsider = try await account(t, "Otto")
        let pid = try await project(t, owner)
        try await grant(t, owner, pid, reader, "read")
        let url = "/v1/projects/\(pid)/chat/role-request"
        var r = try await t.json(.GET, url, token: reader.token)
        XCTAssertEqual(r.status, .ok); XCTAssertNil(r.body?["role"] as? String, "no request yet")
        r = try await t.json(.POST, url, ["role": "comment"], token: reader.token)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])"); XCTAssertEqual(r.body?["role"] as? String, "comment")
        // Asking again for a higher role replaces the request; the same twice stays one.
        r = try await t.json(.POST, url, ["role": "edit"], token: reader.token)
        XCTAssertEqual(r.body?["role"] as? String, "edit")
        r = try await t.json(.POST, url, ["role": "edit"], token: reader.token)
        XCTAssertEqual(r.status, .ok)
        eq(try await RoleRequest.query(on: t.app.db).count(), 1)
        eq(try await t.json(.GET, url, token: reader.token).body?["role"] as? String, "edit")
        eq(try await threads(t, reader, pid).body?["roleRequest"] as? String, "edit", "the list carries the open request")
        // The owner sees it in the project activity (nobody has to guess who asked).
        let feed = try await t.json(.GET, "/v1/activity?projectID=\(pid)", token: owner.token)
        let items = feed.body?["items"] as? [[String: Any]] ?? []
        XCTAssertTrue(items.contains { $0["kind"] as? String == "role.requested" && ($0["actorID"] as? String)?.lowercased() == reader.id.uuidString.lowercased() }, "\(items)")
        // Rejected: nothing to ask for, wrong value, no access.
        eq(try await t.json(.POST, url, ["role": "manage"], token: reader.token).status, .badRequest)
        eq(try await t.json(.POST, url, ["role": "read"], token: reader.token).status, .badRequest)
        eq(try await t.json(.POST, url, ["role": "comment"], token: outsider.token).status, .notFound)
        eq(try await t.json(.GET, url, token: outsider.token).status, .notFound)
        // Once the role is granted the request is answered: it no longer shows and asking for it again is refused.
        try await grant(t, owner, pid, reader, "edit")
        let answered = try await t.json(.GET, url, token: reader.token)
        XCTAssertNil(answered.body?["role"] as? String)
        eq(try await t.json(.POST, url, ["role": "edit"], token: reader.token).status, .conflict)
        eq(try await t.json(.POST, url, ["role": "comment"], token: reader.token).status, .conflict)
    }

    /// N1: whoever manages the project finds the request under "Für dich" and can decline it; others never see it.
    func testManagerSeesOpenRoleRequestsAndCanDecline() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), reader = try await account(t, "Rita"), other = try await account(t, "Paul")
        let pid = try await project(t, owner)
        try await grant(t, owner, pid, reader, "read")
        try await grant(t, owner, pid, other, "edit")
        eq(try await t.json(.GET, "/v1/me/role-requests", token: owner.token).list?.count, 0)
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/role-request", ["role": "edit"], token: reader.token).status, .ok)
        let list = try await t.json(.GET, "/v1/me/role-requests", token: owner.token).list ?? []
        eq(list.count, 1)
        // R1: the open request counts in the command-center summary of the manager only, and goes away with the answer.
        func pending(_ a: Account) async throws -> Int? {
            let cc = try await t.json(.GET, "/v1/command-center", token: a.token)
            return (cc.body?["summary"] as? [String: Any])?["pendingRoleRequests"] as? Int
        }
        let counted = try await pending(owner), notCounted = try await pending(reader)
        eq(counted, 1, "the manager is told"); eq(notCounted, 0, "the asking person is not")
        eq(list.first?["role"] as? String, "edit"); eq(list.first?["userName"] as? String, "Rita")
        XCTAssertNotNil(list.first?["projectName"] as? String)
        eq(try await t.json(.GET, "/v1/me/role-requests", token: other.token).list?.count, 0, "an editor does not manage the project")
        eq(try await t.json(.DELETE, "/v1/projects/\(pid)/role-requests/\(reader.id.uuidString)", token: other.token).status, .forbidden)
        eq(try await t.json(.DELETE, "/v1/projects/\(pid)/role-requests/\(reader.id.uuidString)", token: owner.token).status, .noContent)
        eq(try await t.json(.GET, "/v1/me/role-requests", token: owner.token).list?.count, 0)
        // Granted in the meantime: the request is answered by itself.
        eq(try await t.json(.POST, "/v1/projects/\(pid)/chat/role-request", ["role": "edit"], token: reader.token).status, .ok)
        try await grant(t, owner, pid, reader, "edit")
        eq(try await t.json(.GET, "/v1/me/role-requests", token: owner.token).list?.count, 0)
        let after = try await pending(owner)
        eq(after, 0, "answered by the grant")
    }

    func testPrefsCarryMentionsAndRepliesPerProject() async throws {
        let t = try await TestApp.make(); defer { Task { await t.shutdown() } }
        let owner = try await account(t, "Olga"), guest = try await account(t, "Gina")
        let pid = try await project(t, owner), other = try await project(t, owner, "Other")
        try await grant(t, owner, pid, guest, "comment"); try await grant(t, owner, other, guest, "comment")
        var r = try await t.json(.GET, "/v1/projects/\(pid)/chat/prefs", token: guest.token)
        eq(r.body?["notifyMentions"] as? Bool, true); eq(r.body?["notifyReplies"] as? Bool, true); eq(r.body?["notifyProjectChat"] as? Bool, false)
        r = try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", ["notifyMentions": false], token: guest.token)
        eq(r.status, .ok, "\(r.body ?? [:])")
        eq(r.body?["notifyMentions"] as? Bool, false); eq(r.body?["notifyReplies"] as? Bool, true, "a partial body leaves the rest alone")
        eq(try await t.json(.GET, "/v1/projects/\(other)/chat/prefs", token: guest.token).body?["notifyMentions"] as? Bool, true, "per project")
        eq(try await threads(t, guest, pid).body?["notifyMentions"] as? Bool, false)
        r = try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", ["notifyProjectChat": true, "notifyReplies": false], token: guest.token)
        eq(r.body?["notifyProjectChat"] as? Bool, true); eq(r.body?["notifyReplies"] as? Bool, false); eq(r.body?["notifyMentions"] as? Bool, false)
        eq(try await t.json(.PUT, "/v1/projects/\(pid)/chat/prefs", [String: Bool](), token: guest.token).status, .badRequest)
    }
}

/// Push rules of the chat (category `mentions`, replies in own card conversations, project chat opt-in).
final class ChatPushTests: XCTestCase {
    private struct Fx {
        let t: TestApp; let mock: MockAPNs; let sender: APNsSender
        let owner: ChatTests.Account, guest: ChatTests.Account, outsider: ChatTests.Account
        let project: String, task: String
        var worker: PushWorker { PushWorker(app: t.app, sender: sender, interval: 0) }
    }

    private func account(_ t: TestApp, _ name: String) async throws -> ChatTests.Account {
        let a = try await PushTests.account(t, name)
        return ChatTests.Account(id: a.id, token: a.token)
    }

    private func fixture() async throws -> Fx {
        let t = try await TestApp.make()
        let owner = try await account(t, "Owner"), guest = try await account(t, "Guest"), outsider = try await account(t, "Outsider")
        let cfg = PushTests.config()
        t.app.settings.apns = cfg
        let mock = MockAPNs()
        let sender = try APNsSender(config: cfg, transport: mock)
        let p = try await t.json(.POST, "/v1/projects", ["name": "Secret project"], token: owner.token)
        let pid = try XCTUnwrap(p.body?["id"] as? String)
        let task = try await t.json(.POST, "/v1/tasks", ["projectID": pid, "title": "Quarterly tax filing"], token: owner.token)
        let g = try await t.json(.PUT, "/v1/projects/\(pid)/grants", ["principalType": "person", "principalID": guest.id.uuidString, "role": "edit"], token: owner.token)
        XCTAssertEqual(g.status, .ok)
        for (a, byte) in [(owner, "01"), (guest, "02"), (outsider, "03")] {
            let r = try await t.json(.POST, "/v1/push/devices", ["token": String(repeating: byte, count: 32), "platform": "ios", "bundleId": "de.linolaske.todo",
                "appVersion": "1.0", "environment": "sandbox", "locale": "de-DE"], token: a.token)
            XCTAssertTrue([.ok, .created].contains(r.status), "\(r.body ?? [:])")
        }
        return Fx(t: t, mock: mock, sender: sender, owner: owner, guest: guest, outsider: outsider, project: pid, task: try XCTUnwrap(task.body?["id"] as? String))
    }

    private func tokens(_ f: Fx) -> [String] { f.mock.requests.map(\.deviceToken) }

    func testMentionInCardCommentReachesMentionedReaderOnlyOnce() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        // Guest has no comment category; only the mention counts. Owner mentions themselves and the guest.
        let body = "see @[Guest](user:\(f.guest.id.uuidString)) and @[Me](user:\(f.owner.id.uuidString))"
        let c = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": body], token: f.owner.token)
        XCTAssertEqual(c.status, .created, "\(c.body ?? [:])")
        let report = try await f.worker.tick()
        XCTAssertEqual(report.enqueued, 1, "guest is told once (mention wins over reply), the author never")
        XCTAssertEqual(report.sent, 1)
        XCTAssertEqual(tokens(f), [String(repeating: "02", count: 32)])
        let sent = String(decoding: (f.mock.requests.first?.body ?? Data()), as: UTF8.self)
        XCTAssertTrue(sent.contains("mention"))
        XCTAssertFalse(sent.contains("Quarterly"), "no card title without the content opt-in")
        let again = try await f.worker.tick()
        XCTAssertEqual(again.enqueued, 0)
    }

    func testMentionOfSomebodyWithoutReadRightsSendsNothing() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "psst @[Outsider](user:\(f.outsider.id.uuidString))"], token: f.owner.token)
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "psst @[Outsider](user:\(f.outsider.id.uuidString))"], token: f.owner.token)
        let report = try await f.worker.tick()
        XCTAssertEqual(report.enqueued, 0)
        XCTAssertTrue(f.mock.requests.isEmpty)
        // The category can be switched off.
        _ = try await f.t.json(.POST, "/v1/me/push-prefs", ["categories": ["mentions": false]], token: f.guest.token)
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "@[Guest](user:\(f.guest.id.uuidString)) hi"], token: f.owner.token)
        let off = try await f.worker.tick()
        XCTAssertEqual(off.enqueued, 0, "mentions switched off and the guest took no part in the card")
        XCTAssertTrue(f.mock.requests.isEmpty)
    }

    func testRepliesInOwnCardConversationAreOnByDefaultAndSwitchable() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let defaults = try await f.t.json(.GET, "/v1/me/push-prefs", token: f.owner.token)
        XCTAssertEqual((defaults.body?["categories"] as? [String: Bool])?["comments"], true)
        XCTAssertEqual((defaults.body?["categories"] as? [String: Bool])?["mentions"], true)
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "reply"], token: f.guest.token)
        let report = try await f.worker.tick()
        XCTAssertEqual(report.sent, 1)
        XCTAssertEqual(tokens(f), [String(repeating: "01", count: 32)], "the card owner hears the guest, not the author")
    }

    func testProjectChatNotifiesOnlyMentionedOrOptedIn() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        // Plain message: nobody opted in, nobody is told.
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "plain"], token: f.owner.token)
        var report = try await f.worker.tick()
        XCTAssertEqual(report.enqueued, 0)
        // A mention reaches the guest without opt-in; the outsider (no rights) never.
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "ping @[Guest](user:\(f.guest.id.uuidString))"], token: f.owner.token)
        report = try await f.worker.tick()
        XCTAssertEqual(report.sent, 1)
        XCTAssertEqual(tokens(f), [String(repeating: "02", count: 32)])
        // Opt-in: the guest now hears every message of the others; the author never hears their own.
        let opt = try await f.t.json(.PUT, "/v1/projects/\(f.project)/chat/prefs", ["notifyProjectChat": true], token: f.guest.token)
        XCTAssertEqual(opt.status, .ok)
        try await Task.sleep(nanoseconds: 1_100_000_000)
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "second plain"], token: f.owner.token)
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "from guest"], token: f.guest.token)
        report = try await f.worker.tick()
        XCTAssertEqual(report.sent, 1, "only the owner's message reaches the guest; the guest's own does not")
        XCTAssertEqual(tokens(f).last, String(repeating: "02", count: 32))
        XCTAssertEqual(tokens(f).count, 2)
        XCTAssertFalse(String(decoding: (f.mock.requests.dropFirst().first?.body ?? Data()), as: UTF8.self).contains("second plain"), "text stays on the server")
    }

    func testMentionsSwitchedOffForTheProjectSendNothingButOtherProjectsStillDo() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let off = try await f.t.json(.PUT, "/v1/projects/\(f.project)/chat/prefs", ["notifyMentions": false], token: f.guest.token)
        XCTAssertEqual(off.status, .ok, "\(off.body ?? [:])")
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "ping @[Guest](user:\(f.guest.id.uuidString))"], token: f.owner.token)
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "@[Guest](user:\(f.guest.id.uuidString)) hi"], token: f.owner.token)
        let report = try await f.worker.tick()
        XCTAssertEqual(report.enqueued, 0, "mentions are off for this project, in the project chat and at its cards")
        XCTAssertTrue(f.mock.requests.isEmpty)
        // Switched on again: the next mention arrives.
        _ = try await f.t.json(.PUT, "/v1/projects/\(f.project)/chat/prefs", ["notifyMentions": true], token: f.guest.token)
        _ = try await f.t.json(.POST, "/v1/projects/\(f.project)/comments", ["body": "again @[Guest](user:\(f.guest.id.uuidString))"], token: f.owner.token)
        let on = try await f.worker.tick()
        XCTAssertGreaterThan(on.sent, 0, "the worker window still holds the muted ones; what counts is that mentions flow again")
        XCTAssertEqual(tokens(f).last, String(repeating: "02", count: 32))
    }

    func testRepliesSwitchedOffForTheProjectSendNothing() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let off = try await f.t.json(.PUT, "/v1/projects/\(f.project)/chat/prefs", ["notifyReplies": false], token: f.owner.token)
        XCTAssertEqual(off.status, .ok, "\(off.body ?? [:])")
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "reply"], token: f.guest.token)
        let report = try await f.worker.tick()
        XCTAssertEqual(report.enqueued, 0, "the card owner switched replies off for this project")
        XCTAssertTrue(f.mock.requests.isEmpty)
        // Mentions are a separate switch: still on, so a mention gets through.
        _ = try await f.t.json(.POST, "/v1/tasks/\(f.task)/comments", ["body": "@[Owner](user:\(f.owner.id.uuidString)) look"], token: f.guest.token)
        let m = try await f.worker.tick()
        XCTAssertEqual(m.sent, 1)
    }
}
