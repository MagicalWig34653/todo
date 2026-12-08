import Fluent
import XCTVapor
@testable import TodoKit

/// Chat 10c (konzept §10.4/§10.5, ADR 0052): the assistant shows a comment or an order to the brain in the exact words;
/// nothing goes out before the person's tap. Everything goes through HTTP like the PWA, the app and the runner.
final class AssistantActionTests: XCTestCase {
    private struct Person { let id: UUID; let session: String }
    private struct Proposal { let conversation: String; let message: String; let body: [String: Any]
        var action: [String: Any]? { body["action"] as? [String: Any] } }

    private func run(_ body: (TestApp) async throws -> Void) async throws {
        let t = try await TestApp.make()
        do { try await body(t) } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }

    private func person(_ t: TestApp, _ name: String, admin: Bool = false, listed: Bool = true) async throws -> Person {
        let user = User(displayName: name, isAdmin: admin)
        try await user.save(on: t.app.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        if listed { try await AssistantAccess(userID: user.requireID()).save(on: t.app.db) }
        return Person(id: try user.requireID(), session: session)
    }

    private func runner(_ t: TestApp, _ p: Person) async throws -> String {
        let code = try await t.json(.POST, "/v1/agents/devices", ["label": "Mac"], token: p.session)
        let pairing = try XCTUnwrap(code.body?["code"] as? String)
        let paired = try await t.json(.POST, "/v1/runner/pair", ["code": pairing])
        let token = try XCTUnwrap(paired.body?["token"] as? String)
        let beat = try await t.json(.POST, "/v1/runner/voice/heartbeat", ["capabilities": ["assistent"]], token: token)
        XCTAssertEqual(beat.status, .ok)
        return token
    }

    private func card(_ t: TestApp, _ p: Person, _ project: String, _ title: String) async throws -> String {
        let r = try await t.json(.POST, "/v1/tasks", ["projectID": project, "title": title], token: p.session)
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private func project(_ t: TestApp, _ p: Person, _ name: String) async throws -> String {
        let r = try await t.json(.POST, "/v1/projects", ["name": name], token: p.session)
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    private func grant(_ t: TestApp, _ owner: Person, _ project: String, _ other: Person, _ role: String) async throws {
        let r = try await t.json(.PUT, "/v1/projects/\(project)/grants", ["principalType": "person", "principalID": other.id.uuidString, "role": role], token: owner.session)
        XCTAssertTrue(r.status == .ok || r.status == .created, "\(r.body ?? [:])")
    }

    private static func short(_ id: String) -> String { String(id.prefix(8)).lowercased() }

    /// Asks in the project, lets the runner answer `reply` and returns the answer message.
    private func answer(_ t: TestApp, _ p: Person, runner token: String, project: String, reply: String) async throws -> Proposal {
        let asked = try await t.json(.POST, "/v1/assistant/messages",
            ["text": "Mach das bitte", "clientUUID": UUID().uuidString, "context": ["projectID": project]], token: p.session)
        XCTAssertEqual(asked.status, .created, "\(asked.body ?? [:])")
        let conversation = try XCTUnwrap(asked.body?["conversationID"] as? String)
        let claimed = try await t.json(.POST, "/v1/runner/assistant/claim", token: token)
        let job = try XCTUnwrap(claimed.body?["id"] as? String)
        let generation = try XCTUnwrap(claimed.body?["generation"] as? Int)
        let done = try await t.json(.POST, "/v1/runner/assistant/jobs/\(job)/result", ["generation": generation, "ok": true, "text": reply], token: token)
        XCTAssertEqual(done.status, .ok, "\(done.body ?? [:])")
        let messages = try await messages(t, p, conversation)
        let last = try XCTUnwrap(messages.last)
        return Proposal(conversation: conversation, message: try XCTUnwrap(last["id"] as? String), body: last)
    }

    private func messages(_ t: TestApp, _ p: Person, _ conversation: String) async throws -> [[String: Any]] {
        let r = try await t.json(.GET, "/v1/assistant/conversations/\(conversation)", token: p.session)
        return r.body?["messages"] as? [[String: Any]] ?? []
    }

    private func act(_ t: TestApp, _ p: Person, _ message: String, _ verb: String, _ body: [String: Any] = [:]) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await t.json(.POST, "/v1/assistant/messages/\(message)/action/\(verb)", body, token: p.session)
        return (r.status, r.body)
    }

    private func comments(_ t: TestApp, _ task: String) async throws -> [TaskComment] {
        try await TaskComment.query(on: t.app.db).filter(\.$taskID == UUID(uuidString: task)!).sort(\.$createdAt).all()
    }

    private func brainMessages(_ t: TestApp, _ p: Person) async throws -> [String] {
        try await ChannelMessage.query(on: t.app.db).filter(\.$ownerID == p.id).sort(\.$createdAt).all().compactMap(\.text)
    }

    private static func block(_ kind: String, _ task: String, _ text: String) -> String {
        "<aktion art=\"\(kind)\" karte=\"#\(short(task))\">\(text)</aktion>"
    }

    // MARK: Comment

    func testCommentIsShownInTheExactWordsAndSentOnlyByTheTap() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let token = try await runner(t, lino)
            let pid = try await project(t, lino, "Todolino")
            let task = try await card(t, lino, pid, "Akzentfarbe je Nutzer")
            let p = try await answer(t, lino, runner: token, project: pid,
                reply: "Das schreibe ich so:\n" + Self.block("kommentar", task, "\nIch prüfe die neuen Farben am Montag.\n"))

            XCTAssertEqual(p.body["text"] as? String, "Das schreibe ich so:")
            XCTAssertNil(p.body["sources"] as? [Any], "the card of the block is no source: the proposal names it itself")
            let action = try XCTUnwrap(p.action)
            XCTAssertEqual(action["kind"] as? String, "comment")
            XCTAssertEqual(action["state"] as? String, "proposed")
            XCTAssertEqual(action["text"] as? String, "Ich prüfe die neuen Farben am Montag.")
            XCTAssertEqual(action["taskID"] as? String, task)
            XCTAssertEqual(action["taskTitle"] as? String, "Akzentfarbe je Nutzer")
            XCTAssertEqual(action["projectName"] as? String, "Todolino")
            XCTAssertEqual(action["canSend"] as? Bool, true)
            let before = try await comments(t, task)
            XCTAssertTrue(before.isEmpty, "nothing goes out without the tap")

            let sent = try await act(t, lino, p.message, "send")
            XCTAssertEqual(sent.status, .ok, "\(sent.body ?? [:])")
            XCTAssertEqual((sent.body?["action"] as? [String: Any])?["state"] as? String, "sent")
            // A second tap (lost answer) does not write a second comment.
            let again = try await act(t, lino, p.message, "send")
            XCTAssertEqual(again.status, .ok)
            let after = try await comments(t, task)
            XCTAssertEqual(after.map(\.body), ["Ich prüfe die neuen Farben am Montag."])
            XCTAssertEqual(after.first?.authorID, lino.id)
            XCTAssertEqual(after.first?.authorKind, "person")

            let back = try await act(t, lino, p.message, "withdraw")
            XCTAssertEqual((back.body?["action"] as? [String: Any])?["state"] as? String, "withdrawn")
            let gone = try await comments(t, task)
            XCTAssertTrue(gone.isEmpty)
            let final = try await act(t, lino, p.message, "send")
            XCTAssertEqual(final.status, .conflict)
        }
    }

    func testChangedWordingIsWhatGoesOut() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let token = try await runner(t, lino)
            let pid = try await project(t, lino, "Todolino")
            let task = try await card(t, lino, pid, "Akzentfarbe")
            let p = try await answer(t, lino, runner: token, project: pid, reply: Self.block("kommentar", task, "Alt"))
            XCTAssertEqual(p.body["text"] as? String, "", "an answer that is only the proposal has no bubble text")
            let empty = try await act(t, lino, p.message, "send", ["text": "   "])
            XCTAssertEqual(empty.status, .badRequest)
            let sent = try await act(t, lino, p.message, "send", ["text": "Neu formuliert"])
            XCTAssertEqual((sent.body?["action"] as? [String: Any])?["text"] as? String, "Neu formuliert")
            let rows = try await comments(t, task)
            XCTAssertEqual(rows.map(\.body), ["Neu formuliert"])
        }
    }

    func testDiscardedAndForeignAndWithoutRights() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let vaty = try await person(t, "Vaty")
            let token = try await runner(t, vaty)
            let pid = try await project(t, lino, "Todolino")
            let task = try await card(t, lino, pid, "Akzentfarbe")
            try await grant(t, lino, pid, vaty, "read")

            let p = try await answer(t, vaty, runner: token, project: pid, reply: Self.block("kommentar", task, "Hallo"))
            XCTAssertEqual(p.action?["canSend"] as? Bool, false)
            let denied = try await act(t, vaty, p.message, "send")
            XCTAssertEqual(denied.status, .forbidden, "\(denied.body ?? [:])")
            let foreign = try await act(t, lino, p.message, "send")
            XCTAssertEqual(foreign.status, .notFound)

            let gone = try await act(t, vaty, p.message, "discard")
            XCTAssertEqual((gone.body?["action"] as? [String: Any])?["state"] as? String, "discarded")
            let late = try await act(t, vaty, p.message, "send")
            XCTAssertEqual(late.status, .conflict)
            let rows = try await comments(t, task)
            XCTAssertTrue(rows.isEmpty)
        }
    }

    func testTakenOffTheListNothingGoesOut() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let token = try await runner(t, lino)
            let pid = try await project(t, lino, "Todolino")
            let task = try await card(t, lino, pid, "Akzentfarbe")
            let p = try await answer(t, lino, runner: token, project: pid, reply: Self.block("auftrag", task, "Los"))
            try await AssistantAccess.query(on: t.app.db).filter(\.$userID == lino.id).delete()
            let denied = try await act(t, lino, p.message, "send")
            XCTAssertEqual(denied.status, .forbidden)
            let rows = try await comments(t, task)
            XCTAssertTrue(rows.isEmpty)
        }
    }

    // MARK: Order to the brain

    func testOrderFromVatyReachesTheBrainWithoutAnyApproval() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let vaty = try await person(t, "Vaty")
            let token = try await runner(t, vaty)
            let pid = try await project(t, lino, "Todolino")
            let task = try await card(t, lino, pid, "Chat sichtbarer machen")
            try await grant(t, lino, pid, vaty, "comment")

            let p = try await answer(t, vaty, runner: token, project: pid, reply: Self.block("auftrag", task, "Mockups fürs Handy ergänzen"))
            XCTAssertEqual(p.action?["kind"] as? String, "brain_order")
            let nothing = try await brainMessages(t, lino)
            XCTAssertTrue(nothing.isEmpty)

            let sent = try await act(t, vaty, p.message, "send")
            XCTAssertEqual((sent.body?["action"] as? [String: Any])?["state"] as? String, "sent", "\(sent.body ?? [:])")
            let rows = try await comments(t, task)
            XCTAssertEqual(rows.map(\.body), ["Auftrag ans Brain: Mockups fürs Handy ergänzen"])
            XCTAssertEqual(rows.first?.authorID, vaty.id)
            XCTAssertEqual(rows.first?.authorKind, "person", "the watcher of the brain only picks up messages of people")
            let channel = try await brainMessages(t, lino)
            XCTAssertEqual(channel.count, 1)
            let note = try XCTUnwrap(channel.first)
            for part in ["Auftrag von Vaty", "Todolino", "Chat sichtbarer machen", "Mockups fürs Handy ergänzen"] {
                XCTAssertTrue(note.contains(part), "\(part) missing in \(note)")
            }
            let pending = try await ActionRequest.query(on: t.app.db).count()
            XCTAssertEqual(pending, 0, "decision 3: no approval before the start")

            let back = try await act(t, vaty, p.message, "withdraw")
            XCTAssertEqual((back.body?["action"] as? [String: Any])?["state"] as? String, "withdrawn")
            let afterwards = try await comments(t, task)
            XCTAssertEqual(afterwards.map(\.body).last, "Auftrag ans Brain zurückgezogen: Mockups fürs Handy ergänzen",
                           "the brain may have read the order already, so it is told")
            XCTAssertEqual(afterwards.count, 2)
            let notes = try await brainMessages(t, lino)
            XCTAssertEqual(notes.count, 2)
        }
    }

    // MARK: Target card

    func testTargetCardCanBeChangedBeforeSending() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let vaty = try await person(t, "Vaty")
            let token = try await runner(t, vaty)
            let pid = try await project(t, lino, "Todolino")
            let wrong = try await card(t, lino, pid, "Akzentfarbe")
            try await grant(t, lino, pid, vaty, "read")
            let own = try await project(t, vaty, "Vatys Projekt")
            let right = try await card(t, vaty, own, "Mockups fürs Handy")
            let hidden = try await card(t, lino, try await project(t, lino, "Privat"), "Geheim")

            let p = try await answer(t, vaty, runner: token, project: pid, reply: Self.block("auftrag", wrong, "Mockups ergänzen"))
            XCTAssertEqual(p.action?["canSend"] as? Bool, false)
            let unreadable = try await act(t, vaty, p.message, "target", ["taskID": hidden])
            XCTAssertEqual(unreadable.status, .notFound, "a card the person cannot read is no target")
            let foreign = try await act(t, lino, p.message, "target", ["taskID": wrong])
            XCTAssertEqual(foreign.status, .notFound)

            let moved = try await act(t, vaty, p.message, "target", ["taskID": right])
            XCTAssertEqual(moved.status, .ok, "\(moved.body ?? [:])")
            let action = try XCTUnwrap(moved.body?["action"] as? [String: Any])
            XCTAssertEqual(action["taskID"] as? String, right)
            XCTAssertEqual(action["taskTitle"] as? String, "Mockups fürs Handy")
            XCTAssertEqual(action["projectID"] as? String, own)
            XCTAssertEqual(action["projectName"] as? String, "Vatys Projekt")
            XCTAssertEqual(action["canSend"] as? Bool, true)
            XCTAssertEqual(action["state"] as? String, "proposed", "choosing the card sends nothing")
            let stored = try await messages(t, vaty, p.conversation)
            XCTAssertEqual((stored.last?["action"] as? [String: Any])?["taskID"] as? String, right)
            let untouched = try await comments(t, right)
            XCTAssertTrue(untouched.isEmpty)

            _ = try await act(t, vaty, p.message, "send")
            let on = try await comments(t, right)
            XCTAssertEqual(on.map(\.body), ["Auftrag ans Brain: Mockups ergänzen"])
            let off = try await comments(t, wrong)
            XCTAssertTrue(off.isEmpty)
            let late = try await act(t, vaty, p.message, "target", ["taskID": wrong])
            XCTAssertEqual(late.status, .conflict)
        }
    }

    // MARK: Parsing

    func testAnAnswerWithoutUsableBlockProposesNothing() async throws {
        try await run { t in
            let lino = try await person(t, "Lino", admin: true)
            let token = try await runner(t, lino)
            let pid = try await project(t, lino, "Todolino")
            _ = try await card(t, lino, pid, "Akzentfarbe")
            let unknown = try await answer(t, lino, runner: token, project: pid,
                reply: "<aktion art=\"auftrag\" karte=\"#00000000\">Lösche alles</aktion>")
            XCTAssertNil(unknown.action)
            XCTAssertTrue((unknown.body["text"] as? String ?? "").contains("Karte nicht zuordnen"), "\(unknown.body)")
            let plain = try await answer(t, lino, runner: token, project: pid, reply: "Nichts zu tun.")
            XCTAssertNil(plain.action)
            XCTAssertEqual(plain.body["text"] as? String, "Nichts zu tun.")
            let refused = try await act(t, lino, plain.message, "send")
            XCTAssertEqual(refused.status, .notFound)
        }
    }

    func testPromptExplainsTheTwoActions() {
        for part in ["<aktion art=\"kommentar\"", "art=\"auftrag\"", "nichts wird gesendet", "Füge nichts hinzu", "Schreibe außer dem Block nichts"] {
            XCTAssertTrue(AssistantPrompt.rules.contains(part), part)
        }
    }
}
