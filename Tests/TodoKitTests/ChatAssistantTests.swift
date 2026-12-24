import Fluent
import XCTVapor
@testable import TodoKit

/// Fake Anthropic API: records request bodies, answers from a queue (no network, no key).
private final class FakeAnthropic: AnthropicTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var queue: [AnthropicHTTPResponse]
    private var sent: [[String: Any]] = []
    init(_ responses: [AnthropicHTTPResponse]) { queue = responses }
    /// Simulated API latency (the window in which the Mac watcher could pick the message up).
    var delayNanoseconds: UInt64 = 0

    func messages(_ body: Data, config: AnthropicConfig) async throws -> AnthropicHTTPResponse {
        if delayNanoseconds > 0 { try await Task.sleep(nanoseconds: delayNanoseconds) }
        return next(body)
    }
    private func next(_ body: Data) -> AnthropicHTTPResponse {
        lock.lock(); defer { lock.unlock() }
        sent.append((try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:])
        guard !queue.isEmpty else { return AnthropicHTTPResponse(status: 500, body: Data("{}".utf8)) }
        return queue.removeFirst()
    }
    var requests: [[String: Any]] { lock.lock(); defer { lock.unlock() }; return sent }

    /// A Messages API answer whose text block carries the structured output.
    static func reply(model: String, art: String, text: String = "", stop: String = "end_turn",
                      input: Int = 120, output: Int = 30, cacheWrite: Int = 0, cacheRead: Int = 900) -> AnthropicHTTPResponse {
        let inner = (try? JSONSerialization.data(withJSONObject: ["art": art, "text": text])).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
        let usage: [String: Any] = ["input_tokens": input, "output_tokens": output,
                                    "cache_creation_input_tokens": cacheWrite, "cache_read_input_tokens": cacheRead]
        let content: [[String: Any]] = [["type": "text", "text": inner]]
        let object: [String: Any] = ["id": "msg_test", "type": "message", "role": "assistant", "model": model,
                                     "content": content, "stop_reason": stop, "usage": usage]
        let data = (try? JSONSerialization.data(withJSONObject: object)) ?? Data()
        return AnthropicHTTPResponse(status: 200, body: data)
    }
}

private struct AssistantFixture {
    let test: TestApp
    let userID: UUID
    let token: String
    let projectID: UUID
    let taskID: UUID
    var app: Application { test.app }
}

final class ChatAssistantTests: XCTestCase, @unchecked Sendable {
    private func fixture(key: Bool = true, released: Bool = true, responses: [AnthropicHTTPResponse] = []) async throws -> (AssistantFixture, FakeAnthropic) {
        let test = try await TestApp.make()
        let user = User(displayName: "Lino", isAdmin: true)
        try await user.save(on: test.app.db)
        let userID = try user.requireID()
        let token = UUID().uuidString
        try await UserSession(userID: userID, tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: test.app.db)
        let project = Project(ownerID: userID, parentID: nil, name: "Todolino")
        try await project.save(on: test.app.db)
        let projectID = try project.requireID()
        let task = TodoTask(ownerID: userID, projectID: projectID, title: "Login-Seite")
        task.details = "Passkey-Anmeldung auf der Login-Seite."
        try await task.save(on: test.app.db)
        let fake = FakeAnthropic(responses)
        if key { test.app.anthropic = AnthropicConfig(apiKey: "test-key", baseURL: "https://api.anthropic.com") }
        test.app.anthropicTransport = fake
        if released { test.app.settings.assistantProjects = [projectID] }
        return (AssistantFixture(test: test, userID: userID, token: token, projectID: projectID, taskID: try task.requireID()), fake)
    }

    /// A message of the person, written like the PWA does (REST, no agent label).
    private func personMessage(_ f: AssistantFixture, _ body: String, target: CommentService.Target = .init()) async throws -> UUID {
        let user = try await XCTUnwrapAsync(await User.find(f.userID, on: f.app.db))
        return try await CommentService.create(taskID: f.taskID, user: user, body: body, idempotencyKey: nil, target: target, on: f.app.db).id
    }

    private func XCTUnwrapAsync<T>(_ value: T?) async throws -> T { try XCTUnwrap(value) }

    private func comments(_ f: AssistantFixture) async throws -> [TaskComment] {
        try await TaskComment.query(on: f.app.db).filter(\.$taskID == f.taskID).sort(\.$createdAt).all()
    }

    // MARK: Switched off

    func testWithoutKeyNothingHappens() async throws {
        let (f, fake) = try await fixture(key: false, responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Hallo")])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Wie weit ist die Login-Seite?")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .skipped("disabled"))
        XCTAssertTrue(fake.requests.isEmpty)
        let all = try await comments(f)
        XCTAssertEqual(all.count, 1)
        let runs = try await AssistantRun.query(on: f.app.db).count()
        XCTAssertEqual(runs, 0)
    }

    func testProjectWithoutReleaseIsNeverSent() async throws {
        let (f, fake) = try await fixture(released: false, responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Hallo")])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Wie weit ist die Login-Seite?")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .skipped("project_not_released"))
        XCTAssertTrue(fake.requests.isEmpty, "no data of a project without release may leave the server")
        // No row, no state: the server promises nothing where it has no say (abnahme f-b9ea9a80 B9).
        let runs = try await AssistantRun.query(on: f.app.db).count()
        XCTAssertEqual(runs, 0)
    }

    func testAgentMessagesAreIgnored() async throws {
        let (f, fake) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Hallo")])
        defer { Task { await f.test.shutdown() } }
        let user = try await XCTUnwrapAsync(await User.find(f.userID, on: f.app.db))
        let dto = try await CommentService.create(taskID: f.taskID, user: user, body: "Fortschritt", idempotencyKey: nil,
                                                  actor: (.integration, UUID()), agentLabel: "Claude Code", on: f.app.db)
        let outcome = await ChatAssistant.handle(commentID: dto.id, app: f.app)
        XCTAssertEqual(outcome, .skipped("not_person"))
        XCTAssertTrue(fake.requests.isEmpty)
    }

    // MARK: Project status (card ED91263D)

    /// Behaves like the system prompt demands: without the project status in the input, "Wie läuft das Projekt?" on an
    /// empty card is not substantiated, so the model hands it over.
    private final class StatusFake: AnthropicTransport, @unchecked Sendable {
        private let lock = NSLock()
        private var seen: [String] = []
        var inputs: [String] { lock.lock(); defer { lock.unlock() }; return seen }
        private func record(_ input: String) { lock.lock(); seen.append(input); lock.unlock() }
        func messages(_ body: Data, config: AnthropicConfig) async throws -> AnthropicHTTPResponse {
            let object = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:]
            let input = (object["messages"] as? [[String: Any]])?.first?["content"] as? String ?? ""
            record(input)
            return input.contains("\"projektstand\"")
                ? FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Eine Karte läuft, eine Frage ist offen.")
                : FakeAnthropic.reply(model: "claude-haiku-5-5", art: "brain")
        }
    }

    private func emptyCard(_ f: AssistantFixture) async throws -> UUID {
        let card = TodoTask(ownerID: f.userID, projectID: f.projectID, title: "Leere Karte")
        try await card.save(on: f.app.db)
        return try card.requireID()
    }

    private func ask(_ f: AssistantFixture, card: UUID, author: UUID? = nil) async throws -> (AssistantOutcome, StatusFake) {
        let fake = StatusFake()
        f.app.anthropicTransport = fake
        let user = try await XCTUnwrapAsync(await User.find(f.userID, on: f.app.db))
        let id = try await CommentService.create(taskID: card, user: user, body: "Wie läuft das Projekt?", idempotencyKey: nil, on: f.app.db).id
        if let author {
            let comment = try await XCTUnwrapAsync(await TaskComment.find(id, on: f.app.db))
            comment.authorID = author
            try await comment.update(on: f.app.db)
        }
        return (await ChatAssistant.handle(commentID: id, app: f.app), fake)
    }

    private func seedStatus(_ f: AssistantFixture) async throws {
        let running = TodoTask(ownerID: f.userID, projectID: f.projectID, title: "Export als PDF", status: "in_progress")
        try await running.save(on: f.app.db)
        let done = TodoTask(ownerID: f.userID, projectID: f.projectID, title: "Alte Sache", status: "done")
        try await done.save(on: f.app.db)
        let note = TaskProgressNote()
        note.taskID = try running.requireID(); note.note = "Erste Seite wird erzeugt (abc1234f)."
        note.actorType = .run; note.actorID = UUID()
        try await note.save(on: f.app.db)
        let question = TaskQuestion()
        question.taskID = try running.requireID(); question.askedByType = .run; question.askedByID = UUID()
        question.prompt = "Hoch- oder Querformat?"; question.options = []; question.blocking = false
        question.state = "open"; question.version = 1
        try await question.save(on: f.app.db)

        let other = Project(ownerID: f.userID, parentID: f.projectID, name: "Geheimprojekt")
        try await other.save(on: f.app.db)
        let secret = TodoTask(ownerID: f.userID, projectID: try other.requireID(), title: "Kundenangebot Muster GmbH", status: "in_progress")
        try await secret.save(on: f.app.db)
    }

    func testHowIsTheProjectGoingOnAnEmptyCardIsAnsweredFromTheReleasedProjectOnly() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        try await seedStatus(f)
        let (outcome, fake) = try await ask(f, card: try await emptyCard(f))
        XCTAssertEqual(outcome, .answered(model: "claude-haiku-5-5"))
        let input = try XCTUnwrap(fake.inputs.first)
        for expected in ["Export als PDF", "Login-Seite", "Hoch- oder Querformat?", "Erste Seite wird erzeugt", "letzte_aktivitaet"] {
            XCTAssertTrue(input.contains(expected), "missing: \(expected)")
        }
        // Not released (even as a subproject): neither its name nor its cards leave the server.
        XCTAssertFalse(input.contains("Geheimprojekt"))
        XCTAssertFalse(input.contains("Kundenangebot"))
        // Commit ids in notes are not handed to the model, which could copy them into an answer the filter drops.
        XCTAssertFalse(input.contains("abc1234f"))
    }

    /// Abnahme f-bf2c2548, finding 1: the freshly created empty card one asks on is not project activity.
    func testTheNewEmptyCardAskedOnIsNeitherLastActivityNorCounted() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        let (_, fake) = try await ask(f, card: try await emptyCard(f))
        let status = try projectStatus(fake)
        XCTAssertEqual((status["anzahl_karten"] as? [String: Any])?["offen"] as? Int, 1)
        XCTAssertEqual(status["offen"] as? [String], ["Login-Seite"])
        let activity = try XCTUnwrap(status["letzte_aktivitaet"] as? [[String: Any]])
        XCTAssertEqual(activity.first?["karte"] as? String, "Login-Seite")
    }

    /// A card with content is real work of the project, also when the question is asked on it.
    func testTheCardAskedOnCountsWhenItHasContent() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        let (_, fake) = try await ask(f, card: f.taskID)
        XCTAssertEqual(try projectStatus(fake)["offen"] as? [String], ["Login-Seite"])
    }

    /// Abnahme f-bf2c2548, finding 2: links and paths leave the texts whole, not just their beginning.
    func testLinksAndPathsAreRemovedWholeFromTheProjectStatus() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        let title = "Siehe https://intern.example.com/frei?token=geheim123 und www.beispiel.de/kunde-77 und "
            + "/Users/anna/angebot ; ~/Notizen/plan.txt ; /etc/geheim.env ; docs/intern/vertrag.md "
            + "; intern.example.org/akte-9 ; [Akte](ablage-3) ; anna@example.com, und/oder später"
        // The title column holds 255 characters: MariaDB rejects more ("Data too long"), SQLite takes any length and hides it.
        XCTAssertLessThanOrEqual(title.count, 255, "title longer than the column")
        try await TodoTask(ownerID: f.userID, projectID: f.projectID, title: title, status: "in_progress").save(on: f.app.db)
        let (_, fake) = try await ask(f, card: f.taskID)
        let sent = try XCTUnwrap((try projectStatus(fake)["in_arbeit"] as? [String])?.first)
        for rest in ["intern.example", "geheim", "beispiel.de", "kunde-77", "anna", "angebot", "Notizen", "plan.txt", "/etc",
                     "vertrag", "akte-9", "ablage-3"] {
            XCTAssertFalse(sent.contains(rest), "left over: \(rest) in \(sent)")
        }
        XCTAssertTrue(sent.hasPrefix("Siehe … und … und"))
        XCTAssertTrue(sent.hasSuffix("und/oder später"))
    }

    /// Abnahme f-bf2c2548 round 2: notes and questions hold up to 4000 characters; without a space they must not stall.
    func testLongTextsWithoutSpacesAreScrubbedQuickly() {
        let texts = [
            "Punkte": String(repeating: ".", count: 4000),
            "JSON": String(String(repeating: "{\"a\":\"b.c\",\"d\":[1,2]},", count: 200).prefix(4000)),
            "Chinesisch": String(repeating: "项目进展顺利。", count: 572),
        ]
        for (name, text) in texts {
            let start = Date()
            _ = ChatAssistant.scrub(text, 500)
            XCTAssertLessThan(Date().timeIntervalSince(start), 1, name)
        }
    }

    /// The protection stays when the text is longer than what is searched.
    func testNoRestOfALinkSurvivesInLongTexts() {
        let shrinking = String(repeating: "https://intern.example.com/" + String(repeating: "a", count: 60) + " ", count: 8)
            + String(repeating: "x", count: 250) + " anna@example.com"
        let sent = ChatAssistant.scrub(shrinking, 500)
        XCTAssertFalse(sent.contains("anna"), sent)
        XCTAssertFalse(sent.contains("intern"), sent)
        XCTAssertEqual(ChatAssistant.scrub("Token Bearer abc123def456 gilt", 500), "Token … … gilt")
        XCTAssertEqual(ChatAssistant.scrub("(/etc) ../geheim\nfertig", 500), "… …\nfertig")
    }

    /// Abnahme f-bf2c2548, finding 1: a letter can carry any number of accents, so a limit in characters bounds nothing.
    func testStackedAccentsDoNotStallScrubOrFilter() {
        let text = String(repeating: "a" + String(repeating: "\u{301}", count: 120), count: 1000)
        XCTAssertEqual(text.count, 1000)
        var start = Date()
        _ = ChatAssistant.scrub(text, 500)
        XCTAssertLessThan(Date().timeIntervalSince(start), 1, "scrub")
        start = Date()
        XCTAssertFalse(ChatAssistant.isClean(text), "too long to search, so not passed on")
        XCTAssertLessThan(Date().timeIntervalSince(start), 1, "isClean")
    }

    /// The cut inside such a word leaves no half address behind.
    func testNoHalfAddressAtTheCutOfAnAccentedWord() {
        let accented = String(repeating: "a" + String(repeating: "\u{301}", count: 98), count: 10)
        let text = accented + "-anna@example.com"
        XCTAssertEqual(text.unicodeScalars.prefix(1000).count, 1000)
        let sent = ChatAssistant.scrub(text, 500)
        XCTAssertFalse(sent.contains("anna"), sent)
        XCTAssertEqual(ChatAssistant.scrub("https://intern.example.com/x " + text, 500), "… …")
    }

    /// Nit 4: dates are German local time, so a note shortly after midnight carries today's date.
    func testActivityDatesAreGermanLocalTime() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        let note = TaskProgressNote()
        note.taskID = f.taskID; note.note = "Nachts fertig."; note.actorType = .run; note.actorID = UUID()
        try await note.save(on: f.app.db)
        note.createdAt = ISO8601DateFormatter().date(from: "2030-01-05T23:30:00Z")
        try await note.update(on: f.app.db)
        let (_, fake) = try await ask(f, card: f.taskID)
        let activity = try XCTUnwrap(try projectStatus(fake)["letzte_aktivitaet"] as? [[String: Any]])
        XCTAssertEqual(activity.first?["datum"] as? String, "2030-01-06T00:30:00+01:00")
    }

    private func projectStatus(_ fake: StatusFake) throws -> [String: Any] {
        let input = try XCTUnwrap(fake.inputs.first)
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(input.utf8)) as? [String: Any])
        return try XCTUnwrap(object["projektstand"] as? [String: Any])
    }

    func testAskerWithoutAccessToTheProjectGetsNoProjectStatus() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        try await seedStatus(f)
        let stranger = User(displayName: "Fremd", isAdmin: false)
        try await stranger.save(on: f.app.db)
        let (outcome, fake) = try await ask(f, card: try await emptyCard(f), author: try stranger.requireID())
        XCTAssertEqual(outcome, .brain("model"))
        XCTAssertFalse(try XCTUnwrap(fake.inputs.first).contains("Export als PDF"))
    }

    func testStatusNamesTheReasonOfMessagesTheServerDidNotAnswer() async throws {
        let (f, _) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "brain")])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Bitte baue das um.")
        _ = await ChatAssistant.handle(commentID: id, app: f.app)
        let status = try await ChatAssistant.status(app: f.app, db: f.app.db)
        XCTAssertEqual(status.recentForwarded.map(\.reason), ["model"])
        XCTAssertEqual(status.recentForwarded.first?.project, "Todolino")
    }

    // MARK: Answers

    func testSimpleQuestionIsAnsweredWithHaikuAndCachedSystemPrompt() async throws {
        let (f, fake) = try await fixture(responses: [
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Die Login-Seite ist in Arbeit.", input: 200, output: 40, cacheWrite: 0, cacheRead: 1000),
        ])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Wie weit ist die Login-Seite?")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .answered(model: "claude-haiku-5-5"))

        let request = try XCTUnwrap(fake.requests.first)
        XCTAssertEqual(fake.requests.count, 1)
        XCTAssertEqual(request["model"] as? String, "claude-haiku-5-5")
        let system = try XCTUnwrap(request["system"] as? [[String: Any]])
        XCTAssertEqual((system.first?["cache_control"] as? [String: Any])?["type"] as? String, "ephemeral")
        XCTAssertEqual(system.first?["text"] as? String, ChatAssistant.systemPrompt)
        let format = try XCTUnwrap((request["output_config"] as? [String: Any])?["format"] as? [String: Any])
        XCTAssertEqual(format["type"] as? String, "json_schema")
        // The card context travels in the user turn, never in the cached system prompt.
        let messages = try XCTUnwrap(request["messages"] as? [[String: Any]])
        let user = try XCTUnwrap(messages.first?["content"] as? String)
        XCTAssertTrue(user.contains("Login-Seite"))
        XCTAssertTrue(user.contains("Wie weit ist die Login-Seite?"))

        let all = try await comments(f)
        XCTAssertEqual(all.count, 2)
        let reply = try XCTUnwrap(all.last)
        XCTAssertEqual(reply.body, "Die Login-Seite ist in Arbeit.")
        XCTAssertEqual(reply.authorKind, "agent")
        XCTAssertEqual(reply.authorLabel, ChatAssistant.agentLabel)
        XCTAssertNil(reply.questionID)

        let run = try await XCTUnwrapAsync(await AssistantRun.query(on: f.app.db).first())
        XCTAssertEqual(run.outcome, "answered")
        XCTAssertEqual(run.models, "claude-haiku-5-5")
        XCTAssertEqual(run.inputTokens, 200)
        XCTAssertEqual(run.cacheReadTokens, 1000)
        // Haiku 5.5: 200 × 0.1 + 40 × 0.5 + 1000 × 0.01 = 50 micro dollars per million → 50 µ$.
        XCTAssertEqual(run.costMicroUSD, 50)
        XCTAssertEqual(run.replyCommentID, reply.id)
    }

    func testHardQuestionGoesFromHaikuToSonnet() async throws {
        let (f, fake) = try await fixture(responses: [
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "schwierig"),
            FakeAnthropic.reply(model: "claude-sonnet-5-6", art: "antwort", text: "Der Passkey-Teil ist fertig, die Wiederherstellung fehlt noch."),
        ])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Warum dauert die Wiederherstellung länger als der Passkey-Teil?")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .answered(model: "claude-sonnet-5-6"))
        XCTAssertEqual(fake.requests.map { $0["model"] as? String }, ["claude-haiku-5-5", "claude-sonnet-5-6"])
        // Thinking counts toward max_tokens and cannot be turned off on Sonnet 5.6; 1024 would cut answers off.
        XCTAssertEqual(fake.requests.map { $0["max_tokens"] as? Int }, [4096, 4096])
        let all = try await comments(f)
        XCTAssertEqual(all.last?.body, "Der Passkey-Teil ist fertig, die Wiederherstellung fehlt noch.")
        let run = try await XCTUnwrapAsync(await AssistantRun.query(on: f.app.db).first())
        XCTAssertEqual(run.models, "claude-haiku-5-5,claude-sonnet-5-6")
        // Haiku 50 µ$ + Sonnet 5.6 (200 × 2 + 40 × 10 + 1000 × 0.1 = 900 µ$).
        XCTAssertEqual(run.costMicroUSD, 950)
    }

    func testAnswerGoesIntoTheSameQuestionChat() async throws {
        let (f, _) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Gern geschehen!")])
        defer { Task { await f.test.shutdown() } }
        let question = TaskQuestion()
        question.taskID = f.taskID; question.prompt = "A oder B?"; question.askedByID = f.userID
        question.askedByType = .person; question.state = "open"; question.blocking = false
        question.options = []; question.version = 1
        try await question.save(on: f.app.db)
        let id = try await personMessage(f, "Danke!", target: .init(questionID: question.id))
        _ = await ChatAssistant.handle(commentID: id, app: f.app)
        let reply = try await XCTUnwrapAsync(try await comments(f).last)
        XCTAssertEqual(reply.questionID, question.id)
        XCTAssertEqual(reply.authorKind, "agent")
    }

    // MARK: Hand over to the brain (stay silent, the Mac watcher and the brain take it as before)

    func testUnclearMessageStaysForTheBrain() async throws {
        let (f, _) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "brain")])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Bitte deploye das heute noch auf den Server.")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .brain("model"))
        let all = try await comments(f)
        XCTAssertEqual(all.count, 1, "no agent reply: the watcher must still see an unanswered message")
        let run = try await XCTUnwrapAsync(await AssistantRun.query(on: f.app.db).first())
        XCTAssertEqual(run.outcome, "brain")
    }

    func testUnsafeAnswerIsHeldBack() async throws {
        let (f, _) = try await fixture(responses: [
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Schau unter https://example.org/geheim nach."),
        ])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Wo steht das?")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .brain("filter"))
        let all = try await comments(f)
        XCTAssertEqual(all.count, 1)
    }

    func testAPIErrorAndRefusalGoToTheBrain() async throws {
        let (f, _) = try await fixture(responses: [
            AnthropicHTTPResponse(status: 529, body: Data(#"{"type":"error","error":{"type":"overloaded_error"}}"#.utf8)),
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "x", stop: "refusal"),
        ])
        defer { Task { await f.test.shutdown() } }
        let first = try await personMessage(f, "Frage eins")
        let a = await ChatAssistant.handle(commentID: first, app: f.app)
        XCTAssertEqual(a, .brain("api_error"))
        let second = try await personMessage(f, "Frage zwei")
        let b = await ChatAssistant.handle(commentID: second, app: f.app)
        XCTAssertEqual(b, .brain("refusal"))
        let all = try await comments(f)
        XCTAssertEqual(all.count, 2)
    }

    func testEachMessageIsHandledOnce() async throws {
        let (f, fake) = try await fixture(responses: [
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Eins"),
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Zwei"),
        ])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Hallo?")
        _ = await ChatAssistant.handle(commentID: id, app: f.app)
        let again = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(again, .skipped("already_handled"))
        XCTAssertEqual(fake.requests.count, 1)
    }

    // MARK: Monthly limit

    func testMonthlyLimitStopsCallsAndStatusWarnsAtEightyPercent() async throws {
        let (f, fake) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Hallo")])
        defer { Task { await f.test.shutdown() } }
        f.app.settings.assistantMonthlyLimitUSD = 10
        let spent = AssistantRun()
        spent.commentID = UUID(); spent.taskID = f.taskID; spent.projectID = f.projectID; spent.outcome = "answered"
        spent.models = "claude-sonnet-5-5"; spent.costMicroUSD = 8_500_000
        try await spent.save(on: f.app.db)

        let status = try await ChatAssistant.status(app: f.app, db: f.app.db)
        XCTAssertTrue(status.enabled)
        XCTAssertEqual(status.limitUSD, 10)
        XCTAssertEqual(status.costUSD, 8.5, accuracy: 0.0001)
        XCTAssertEqual(status.percent, 85)
        XCTAssertTrue(status.warning)
        XCTAssertFalse(status.limitReached)
        XCTAssertEqual(status.projectIDs, [f.projectID])

        let extra = AssistantRun()
        extra.commentID = UUID(); extra.taskID = f.taskID; extra.projectID = f.projectID; extra.outcome = "answered"
        extra.models = "claude-sonnet-5-5"; extra.costMicroUSD = 1_500_000
        try await extra.save(on: f.app.db)
        let id = try await personMessage(f, "Noch eine Frage")
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .brain("limit_reached"))
        XCTAssertTrue(fake.requests.isEmpty)
        let limited = try await AssistantRun.query(on: f.app.db).filter(\.$commentID == id).first()
        XCTAssertEqual(limited?.outcome, "brain")
        XCTAssertEqual(limited?.reason, "limit_reached")
        let marks = try await CommentReaction.query(on: f.app.db).filter(\.$targetID == id).all()
        XCTAssertEqual(marks.map(\.kind), ["forwarded"], "the hand-over at the limit is a reaction on the message")
        XCTAssertEqual(marks.first?.actorKind, "server")
        let after = try await ChatAssistant.status(app: f.app, db: f.app.db)
        XCTAssertTrue(after.limitReached)
        XCTAssertEqual(after.reason, "limit_reached")
    }

    func testRunsOfLastMonthDoNotCount() async throws {
        let (f, _) = try await fixture()
        defer { Task { await f.test.shutdown() } }
        let old = AssistantRun()
        old.commentID = UUID(); old.taskID = f.taskID; old.projectID = f.projectID; old.outcome = "answered"
        old.models = "claude-haiku-5-5"; old.costMicroUSD = 150_000_000
        try await old.save(on: f.app.db)
        old.createdAt = Calendar(identifier: .gregorian).date(byAdding: .month, value: -1, to: Date())
        try await old.update(on: f.app.db)
        let status = try await ChatAssistant.status(app: f.app, db: f.app.db)
        XCTAssertEqual(status.costUSD, 0, accuracy: 0.0001)
        XCTAssertFalse(status.warning)
    }

    // MARK: REST

    func testStatusEndpointIsAdminOnlyAndReportsMissingKey() async throws {
        let (f, _) = try await fixture(key: false)
        defer { Task { await f.test.shutdown() } }
        let status = try await f.test.json(.GET, "/v1/admin/assistant", token: f.token)
        XCTAssertEqual(status.status, .ok)
        XCTAssertEqual(status.body?["enabled"] as? Bool, false)
        XCTAssertEqual(status.body?["keyConfigured"] as? Bool, false)
        XCTAssertEqual(status.body?["reason"] as? String, "no_key")
        XCTAssertEqual(status.body?["limitUSD"] as? Int, 200)

        let other = User(displayName: "Gast", isAdmin: false)
        try await other.save(on: f.app.db)
        let otherToken = UUID().uuidString
        try await UserSession(userID: try other.requireID(), tokenHash: AuthSupport.hash(otherToken), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
        let denied = try await f.test.json(.GET, "/v1/admin/assistant", token: otherToken)
        XCTAssertEqual(denied.status, .forbidden)
    }

    func testRESTMessageIsAnsweredInTheBackground() async throws {
        let (f, _) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Ist angekommen.")])
        defer { Task { await f.test.shutdown() } }
        let created = try await f.test.json(.POST, "/v1/tasks/\(f.taskID)/comments", ["body": "Ist das angekommen?"], token: f.token)
        XCTAssertEqual(created.status, .created)
        var replies: [TaskComment] = []
        for _ in 0..<50 where replies.isEmpty {
            try await Task.sleep(nanoseconds: 100_000_000)
            replies = try await comments(f).filter { $0.authorKind == "agent" }
        }
        XCTAssertEqual(replies.first?.body, "Ist angekommen.")
    }

    // MARK: Configuration

    func testKeyComesFromTheSecretFileOnly() throws {
        let path = TestTemp.path("anthropic-key-\(UUID())")
        try "sk-ant-test-123\n".write(toFile: path, atomically: true, encoding: .utf8)
        defer { try? FileManager.default.removeItem(atPath: path) }
        let config = try XCTUnwrap(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY_FILE": path][$0] }))
        XCTAssertEqual(config.apiKey, "sk-ant-test-123")
        XCTAssertEqual(config.baseURL, "https://api.anthropic.com")
        XCTAssertNil(AnthropicConfig.fromEnvironment(get: { _ in nil }))
        XCTAssertNil(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY": "  "][$0] }))
        // Plain HTTP only to the own machine (the test double); the key never travels unencrypted elsewhere.
        XCTAssertNil(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY": "k", "ANTHROPIC_BASE_URL": "http://example.org"][$0] }))
        XCTAssertEqual(AnthropicConfig.fromEnvironment(get: { ["ANTHROPIC_API_KEY": "k", "ANTHROPIC_BASE_URL": "http://127.0.0.1:18089/"][$0] })?.baseURL,
                       "http://127.0.0.1:18089")
    }

    func testRequestHeadersCarryKeyAndVersion() throws {
        let headers = AnthropicRequest.headers(AnthropicConfig(apiKey: "k-1", baseURL: "https://api.anthropic.com"))
        XCTAssertEqual(headers.first { $0.0 == "x-api-key" }?.1, "k-1")
        XCTAssertEqual(headers.first { $0.0 == "anthropic-version" }?.1, "2023-06-01")
        XCTAssertEqual(AnthropicRequest.url(AnthropicConfig(apiKey: "k", baseURL: "https://api.anthropic.com")), "https://api.anthropic.com/v1/messages")
    }

    func testReleasedProjectsSettingAcceptsOnlyProjectIDs() throws {
        let good = UUID()
        let values = try SettingsResolver.resolve(env: { _ in nil }, stored: ["assistant.projects": good.uuidString])
        var settings = AppSettings()
        try settings.applyHot(values, strict: true)
        XCTAssertEqual(settings.assistantProjects, [good])
        XCTAssertEqual(settings.assistantMonthlyLimitUSD, 200)
        let bad = try SettingsResolver.resolve(env: { _ in nil }, stored: ["assistant.projects": "Kubus"])
        XCTAssertThrowsError(try settings.applyHot(bad, strict: true))
        let defaults = try SettingsResolver.resolve(env: { _ in nil }, stored: [:])
        var fresh = AppSettings()
        try fresh.applyHot(defaults, strict: true)
        XCTAssertEqual(fresh.assistantProjects, [], "no project is released by default (customer projects stay off)")
    }

    // MARK: Visible state and failures

    /// The chat shows what the server did with a message: answered, or left for the brain (card A3402FAD, image review).
    func testCommentListShowsWhatTheServerDidWithAMessage() async throws {
        let (f, _) = try await fixture(responses: [
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Die Login-Seite ist in Arbeit."),
            FakeAnthropic.reply(model: "claude-haiku-5-5", art: "brain"),
        ])
        defer { Task { await f.test.shutdown() } }
        let answered = try await personMessage(f, "Wie weit ist die Login-Seite?")
        _ = await ChatAssistant.handle(commentID: answered, app: f.app)
        let forwarded = try await personMessage(f, "Wer entscheidet über das Design?")
        _ = await ChatAssistant.handle(commentID: forwarded, app: f.app)
        let untouched = try await personMessage(f, "Noch eine Notiz")

        let reply = try await f.test.rawReply(.GET, "/v1/tasks/\(f.taskID)/comments", body: Data(), token: f.token)
        XCTAssertEqual(reply.status, .ok)
        let list = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(reply.text.utf8)) as? [[String: Any]])
        func state(_ id: UUID) -> String? { list.first { ($0["id"] as? String) == id.uuidString }?["assistantState"] as? String }
        XCTAssertEqual(state(answered), "answered")
        XCTAssertEqual(state(forwarded), "brain")
        // Card 8727B0D2: the hand-over is a small mark on the message (server reaction), not a hint text.
        func marks(_ id: UUID) -> [[String: Any]] { list.first { ($0["id"] as? String) == id.uuidString }?["reactions"] as? [[String: Any]] ?? [] }
        XCTAssertEqual(marks(forwarded).first?["kind"] as? String, "forwarded")
        XCTAssertEqual(marks(forwarded).first?["actorKind"] as? String, "server")
        XCTAssertEqual(marks(forwarded).first?["note"] as? String, "Brain")
        XCTAssertTrue(marks(answered).isEmpty, "an answered message gets no hand-over mark")
        XCTAssertNil(state(untouched), "a message the server never handled carries no state")
        let agentReply = try XCTUnwrap(list.first { ($0["authorKind"] as? String) == "agent" })
        XCTAssertNil(agentReply["assistantState"])
    }

    /// A failure after the claim still closes the run: counted tokens stay, the message stays for the brain.
    func testFailureAfterTheCallClosesTheRunForTheBrain() async throws {
        let (f, _) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Ist erledigt.", input: 300)])
        defer { Task { await f.test.shutdown() } }
        let id = try await personMessage(f, "Ist die Login-Seite fertig?")
        // The reply's idempotency key is already taken with another text: posting the answer fails after the API call.
        let owner = try await XCTUnwrapAsync(await User.find(f.userID, on: f.app.db))
        _ = try await CommentService.create(taskID: f.taskID, user: owner, body: "Anderer Text", idempotencyKey: "assistant-\(id.uuidString)", on: f.app.db)
        let outcome = await ChatAssistant.handle(commentID: id, app: f.app)
        XCTAssertEqual(outcome, .brain("error"))
        let found = try await AssistantRun.query(on: f.app.db).first()
        let run = try XCTUnwrap(found)
        XCTAssertEqual(run.outcome, "brain")
        XCTAssertEqual(run.reason, "error")
        XCTAssertEqual(run.inputTokens, 300)
    }

    // MARK: Nachforderung f-b9ea9a80 (B1, B3, B5)

    /// B3/B9: "brain" (the hand-over note) only in released projects, also at the limit; without release no state at all,
    /// because nobody may be there to answer (customer projects, conversations between people).
    func testForwardedStateOnlyInReleasedProjects() async throws {
        let (f, _) = try await fixture(released: false)
        defer { Task { await f.test.shutdown() } }
        let notReleased = try await personMessage(f, "Wie weit ist die Login-Seite?")
        _ = await ChatAssistant.handle(commentID: notReleased, app: f.app)
        f.app.settings.assistantProjects = [f.projectID]
        f.app.settings.assistantMonthlyLimitUSD = 1
        let spent = AssistantRun()
        spent.commentID = UUID(); spent.taskID = f.taskID; spent.projectID = f.projectID; spent.outcome = "answered"
        spent.models = "claude-haiku-5-5"; spent.costMicroUSD = 1_000_000
        try await spent.save(on: f.app.db)
        let atLimit = try await personMessage(f, "Und jetzt?")
        _ = await ChatAssistant.handle(commentID: atLimit, app: f.app)

        let reply = try await f.test.rawReply(.GET, "/v1/tasks/\(f.taskID)/comments", body: Data(), token: f.token)
        let list = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(reply.text.utf8)) as? [[String: Any]])
        func state(_ id: UUID) -> String? { list.first { ($0["id"] as? String) == id.uuidString }?["assistantState"] as? String }
        XCTAssertNil(state(notReleased))
        XCTAssertEqual(state(atLimit), "brain")
        let status = try await ChatAssistant.status(app: f.app, db: f.app.db)
        XCTAssertEqual(status.forwarded, 1)
    }

    /// B5: the server claims a message before the REST answer, so the Mac watcher sees "pending" at once and waits.
    func testRESTMessageIsPendingUntilTheServerDecided() async throws {
        let (f, fake) = try await fixture(responses: [FakeAnthropic.reply(model: "claude-haiku-5-5", art: "antwort", text: "Gleich.")])
        defer { Task { await f.test.shutdown() } }
        fake.delayNanoseconds = 1_500_000_000
        let created = try await f.test.json(.POST, "/v1/tasks/\(f.taskID)/comments", ["body": "Ist das angekommen?"], token: f.token)
        XCTAssertEqual(created.status, .created)
        XCTAssertEqual(created.body?["assistantState"] as? String, "pending")
        let id = try XCTUnwrap(created.body?["id"] as? String)
        let runs = try await AssistantRun.query(on: f.app.db).all()
        XCTAssertEqual(runs.map(\.commentID.uuidString), [id])
        var state: String?
        for _ in 0..<60 where state != "answered" {
            try await Task.sleep(nanoseconds: 100_000_000)
            let reply = try await f.test.rawReply(.GET, "/v1/tasks/\(f.taskID)/comments", body: Data(), token: f.token)
            let list = try JSONSerialization.jsonObject(with: Data(reply.text.utf8)) as? [[String: Any]] ?? []
            state = list.first { ($0["id"] as? String) == id }?["assistantState"] as? String
        }
        XCTAssertEqual(state, "answered")
    }

    /// B9: without release or without a key nothing changes (no state, no row): no promise of an answer.
    func testRESTMessageWithoutReleaseOrKeyIsUnchanged() async throws {
        let (f, _) = try await fixture(released: false)
        defer { Task { await f.test.shutdown() } }
        let created = try await f.test.json(.POST, "/v1/tasks/\(f.taskID)/comments", ["body": "Hallo?"], token: f.token)
        XCTAssertNil(created.body?["assistantState"])
        let none = try await AssistantRun.query(on: f.app.db).count()
        XCTAssertEqual(none, 0)

        let (g, _) = try await fixture(key: false)
        defer { Task { await g.test.shutdown() } }
        let plain = try await g.test.json(.POST, "/v1/tasks/\(g.taskID)/comments", ["body": "Hallo?"], token: g.token)
        XCTAssertNil(plain.body?["assistantState"])
        let rows = try await AssistantRun.query(on: g.app.db).count()
        XCTAssertEqual(rows, 0)
    }

    /// B5: the Mac watcher reads chats through MCP list_comments; it needs the same state to skip what the server handles.
    func testMCPListCommentsCarriesTheState() async throws {
        let f = try await OAuthFixture.make()
        do {
            let access = try await f.tokens(scope: "tasks:read").access
            let task = TodoTask(ownerID: try f.user.requireID(), projectID: try f.project.requireID(), title: "Karte", details: "")
            try await task.save(on: f.test.app.db)
            let message = try await CommentService.create(taskID: try task.requireID(), user: f.user, body: "Frage", idempotencyKey: nil, on: f.test.app.db)
            let run = AssistantRun()
            run.commentID = message.id; run.taskID = try task.requireID(); run.projectID = try f.project.requireID()
            try await run.save(on: f.test.app.db)
            let r = try await f.rpc("tools/call", ["name": "list_comments", "arguments": ["taskID": try task.requireID().uuidString, "authorKind": "person"]], access: access)
            let result = try XCTUnwrap(r.body?["result"] as? [String: Any])
            let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
            let list = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [[String: Any]])
            XCTAssertEqual(list.first?["assistantState"] as? String, "pending")
        } catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    /// B1: the status names the projects (with path and owner) and which of them are released, so nobody needs ids.
    func testStatusNamesTheProjectsAndTheReleasedOnes() async throws {
        let (f, _) = try await fixture(released: false)
        defer { Task { await f.test.shutdown() } }
        let customers = Project(ownerID: f.userID, parentID: nil, name: "Kunden")
        try await customers.save(on: f.app.db)
        let kubus = Project(ownerID: f.userID, parentID: try customers.requireID(), name: "Kubus")
        try await kubus.save(on: f.app.db)
        let gone = UUID()
        f.app.settings.assistantProjects = [f.projectID, gone]

        let reply = try await f.test.json(.GET, "/v1/admin/assistant", token: f.token)
        let projects = try XCTUnwrap(reply.body?["projects"] as? [[String: Any]])
        func entry(_ id: UUID) -> [String: Any]? { projects.first { ($0["id"] as? String) == id.uuidString } }
        XCTAssertEqual(entry(f.projectID)?["name"] as? String, "Todolino")
        XCTAssertEqual(entry(f.projectID)?["released"] as? Bool, true)
        XCTAssertEqual(entry(f.projectID)?["owner"] as? String, "Lino")
        let k = try XCTUnwrap(entry(try kubus.requireID()))
        XCTAssertEqual(k["path"] as? String, "Kunden › Kubus")
        XCTAssertEqual(k["released"] as? Bool, false)
        XCTAssertEqual(entry(gone)?["released"] as? Bool, true, "a released id without project stays visible")
        XCTAssertNil(entry(gone)?["name"] as? String)
        XCTAssertEqual(projects.filter { $0["released"] as? Bool == true }.count, 2)
    }
}
