import Fluent
import Vapor

// Chat 10c (konzept §10.4/§10.5, ADR 0052): a comment on a card or an order to the brain. The model only proposes (a block in
// its answer); the server keeps it with the answer, and only the person's tap writes it, through the same `CommentService`
// and the same rights as writing in the card.

/// Stored as JSON on the answer message.
struct AssistantAction: Content, Equatable {
    /// `comment` | `brain_order`
    var kind: String
    /// `proposed` -> `sent` -> `withdrawn`, or `proposed` -> `discarded`.
    var state: String
    var text: String
    var taskID: UUID
    var taskTitle: String
    var projectID: UUID?
    var projectName: String?
    var commentID: UUID?
}

struct AssistantActionDTO: Content {
    let kind: String
    let state: String
    let text: String
    let taskID: UUID
    let taskTitle: String
    let projectID: UUID?
    let projectName: String?
    /// The person may write on the card right now.
    var canSend: Bool

    init(_ a: AssistantAction, canSend: Bool = false) {
        kind = a.kind; state = a.state; text = a.text; taskID = a.taskID; taskTitle = a.taskTitle
        projectID = a.projectID; projectName = a.projectName; self.canSend = canSend
    }
}

struct AssistantActionSendBody: Content { var text: String? }
struct AssistantActionTargetBody: Content { let taskID: UUID }

extension AssistantMessage {
    var action: AssistantAction? {
        get { actionJSON.flatMap { $0.data(using: .utf8) }.flatMap { try? JSONDecoder().decode(AssistantAction.self, from: $0) } }
        set { actionJSON = newValue.flatMap { try? JSONEncoder().encode($0) }.flatMap { String(data: $0, encoding: .utf8) } }
    }
}

/// The block of an answer: `<aktion art="kommentar|auftrag" karte="#<short id>">wording</aktion>`.
enum AssistantActionBlock {
    static let unknownCard = "Ich konnte die Karte nicht zuordnen. Verknüpfe sie mit # und frag noch einmal."
    static let orderPrefix = "Auftrag ans Brain: "
    static let withdrawnPrefix = "Auftrag ans Brain zurückgezogen: "

    /// Removes every block from the answer; the first one naming a card of the context becomes the proposal.
    static func split(_ answer: String, candidates: [AssistantCandidate]) -> (text: String, proposal: (kind: String, card: AssistantCandidate, text: String)?) {
        // An unclosed block is removed to the end and proposes nothing.
        let pattern = "<aktion\\b([^>]*)>(.*?)(</aktion>|\\z)"
        guard let regex = try? NSRegularExpression(pattern: pattern, options: [.dotMatchesLineSeparators]) else { return (answer, nil) }
        let matches = regex.matches(in: answer, range: NSRange(answer.startIndex..., in: answer))
        guard !matches.isEmpty else { return (answer, nil) }
        func part(_ m: NSTextCheckingResult, _ i: Int) -> String { Range(m.range(at: i), in: answer).map { String(answer[$0]) } ?? "" }
        func attribute(_ name: String, _ attributes: String) -> String? {
            guard let r = attributes.range(of: "\(name)=\"[^\"]*\"", options: .regularExpression) else { return nil }
            return String(attributes[r].dropFirst(name.count + 2).dropLast())
        }
        var proposal: (String, AssistantCandidate, String)?
        var rest = answer
        for m in matches {
            rest = rest.replacingOccurrences(of: part(m, 0), with: "")
            let attributes = part(m, 1), wording = part(m, 2).trimmingCharacters(in: .whitespacesAndNewlines)
            let kind: String? = switch attribute("art", attributes) {
            case "kommentar": "comment"
            case "auftrag": "brain_order"
            default: nil
            }
            let short = (attribute("karte", attributes) ?? "").replacingOccurrences(of: "#", with: "").lowercased()
            if proposal == nil, let kind, !wording.isEmpty, !part(m, 3).isEmpty,
               let card = candidates.first(where: { $0.kind == "task" && $0.short == short }) {
                proposal = (kind, card, String(wording.prefix(AssistantChatService.maxText)))
            }
        }
        rest = rest.trimmingCharacters(in: .whitespacesAndNewlines)
        if proposal == nil { rest = rest.isEmpty ? unknownCard : rest + "\n\n" + unknownCard }
        return (rest, proposal)
    }
}

extension AssistantChatService {
    /// Own answer with a proposal; anything else is a 404. Caller holds the message row lock.
    private func proposal(_ id: UUID, on tx: any Database) async throws -> (AssistantMessage, AssistantAction) {
        try await lockRow(table: AssistantMessage.schema, id: id, on: tx)
        guard let message = try await AssistantMessage.find(id, on: tx), message.userID == (try user.requireID()),
              let action = message.action else { throw Abort(.notFound) }
        return (message, action)
    }

    private func answerDTO(_ message: AssistantMessage, db: any Database) async throws -> AssistantMessageDTO {
        try await withRights(Self.dto(message, job: nil, reachable: false, now: Date()), db: db)
    }

    /// `canSend` is what the central check says at this moment.
    func withRights(_ dto: AssistantMessageDTO, db: any Database) async throws -> AssistantMessageDTO {
        guard var action = dto.action else { return dto }
        do {
            _ = try await ProjectAccess(user: user, db: db).task(action.taskID, role: .comment)
            action.canSend = true
        } catch is any AbortError { action.canSend = false }
        var out = dto
        out.action = action
        return out
    }

    /// The tap. Returns the answer; `newComment` is the card comment this call wrote (nil on a repeated tap).
    func sendAction(_ id: UUID, text: String?) async throws -> (message: AssistantMessageDTO, kind: String, newComment: UUID?) {
        try await requireAvailable()
        return try await db.transaction { tx in
            var (message, action) = try await proposal(id, on: tx)
            if action.state == "sent" { return (try await answerDTO(message, db: tx), action.kind, nil) }
            guard action.state == "proposed" else { throw Abort(.conflict, reason: "action_not_open") }
            let wording = (text ?? action.text).trimmingCharacters(in: .whitespacesAndNewlines)
            guard !wording.isEmpty, wording.count <= Self.maxText else { throw Abort(.badRequest, reason: "invalid_text") }
            let order = action.kind == "brain_order"
            let comment = try await CommentService.create(taskID: action.taskID, user: user,
                body: order ? AssistantActionBlock.orderPrefix + wording : wording, idempotencyKey: "assistant-\(id.uuidString)", on: tx)
            action.state = "sent"; action.text = wording; action.commentID = comment.id
            message.action = action
            try await message.save(on: tx)
            if order { try await tellBrain("Auftrag von \(user.displayName)", action, on: tx) }
            return (try await answerDTO(message, db: tx), action.kind, comment.id)
        }
    }

    /// "Andere Karte": the assistant chose the card, the person may correct it. Only a card they can read; nothing is sent.
    func retargetAction(_ id: UUID, taskID: UUID) async throws -> AssistantMessageDTO {
        try await requireAvailable()
        return try await db.transaction { tx in
            var (message, action) = try await proposal(id, on: tx)
            guard action.state == "proposed" else { throw Abort(.conflict, reason: "action_not_open") }
            let task: TodoTask
            do { task = try await ProjectAccess(user: user, db: tx).task(taskID) } catch is any AbortError { throw Abort(.notFound) }
            action.taskID = taskID
            action.taskTitle = task.title
            action.projectID = task.projectID
            action.projectName = try await Project.find(task.projectID, on: tx)?.name
            message.action = action
            try await message.save(on: tx)
            return try await answerDTO(message, db: tx)
        }
    }

    func discardAction(_ id: UUID) async throws -> AssistantMessageDTO {
        try await requireAvailable()
        return try await db.transaction { tx in
            var (message, action) = try await proposal(id, on: tx)
            if action.state != "discarded" {
                guard action.state == "proposed" else { throw Abort(.conflict, reason: "action_not_open") }
                action.state = "discarded"
                message.action = action
                try await message.save(on: tx)
            }
            return try await answerDTO(message, db: tx)
        }
    }

    /// A comment is deleted again; an order stays and gets a second line, because the brain may have read it already.
    func withdrawAction(_ id: UUID) async throws -> AssistantMessageDTO {
        try await requireAvailable()
        return try await db.transaction { tx in
            var (message, action) = try await proposal(id, on: tx)
            if action.state == "withdrawn" { return try await answerDTO(message, db: tx) }
            guard action.state == "sent" else { throw Abort(.conflict, reason: "action_not_open") }
            if action.kind == "brain_order" {
                _ = try await CommentService.create(taskID: action.taskID, user: user,
                    body: AssistantActionBlock.withdrawnPrefix + action.text, idempotencyKey: "assistant-withdraw-\(id.uuidString)", on: tx)
                try await tellBrain("\(user.displayName) zieht den Auftrag zurück", action, on: tx)
            } else if let commentID = action.commentID, try await TaskComment.find(commentID, on: tx) != nil {
                try await CommentService.delete(taskID: action.taskID, commentID: commentID, user: user, version: nil, on: tx)
            }
            action.state = "withdrawn"
            message.action = action
            try await message.save(on: tx)
            return try await answerDTO(message, db: tx)
        }
    }

    /// Channel #brain of whoever gave a brain mandate (ADR 0032), otherwise of the oldest administrator: sender, project, card.
    private func tellBrain(_ head: String, _ action: AssistantAction, on tx: any Database) async throws {
        var owners = Set(try await BrainMandate.query(on: tx).filter(\.$revokedAt == nil).all(\.$userID))
        if owners.isEmpty, let first = try await User.query(on: tx).filter(\.$isAdmin == true).sort(\.$createdAt).sort(\.$id).first() {
            owners = [try first.requireID()]
        }
        let place = [action.projectName.map { "Projekt \($0)" }, "Karte „\(action.taskTitle)“ (#\(AssistantCandidate.shortID(action.taskID)))"]
            .compactMap { $0 }.joined(separator: " · ")
        let note = String("Per Assistent · \(head)\n\(place)\n\(action.text)".prefix(ChannelService.maxText))
        for id in owners.sorted(by: { $0.uuidString < $1.uuidString }) {
            guard let owner = try await User.find(id, on: tx), !owner.isLocked else { continue }
            try await ChannelService(user: owner, db: tx).appendBrainMessage(kind: "text", text: note)
        }
    }
}

struct AddAssistantMessageAction: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(AssistantMessage.schema).field("action", .sql(unsafeRaw: "TEXT")).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(AssistantMessage.schema).deleteField("action").update()
    }
}
