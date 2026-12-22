import Fluent
import Vapor

/// What a reaction says (card 8727B0D2): a pure receipt is a reaction on the message, not a reply.
enum ReactionKind: String, CaseIterable, Sendable {
    case received, forwarded, working, done
    /// `forwarded` says to whom: the note is required there.
    var needsNote: Bool { self == .forwarded }
}

enum ReactionTarget: String, Sendable { case comment, channelMessage = "channel_message" }

/// A small mark on a chat message (comment of a task, question or review; message of the brain channel).
final class CommentReaction: Model, @unchecked Sendable {
    static let schema = "comment_reactions"
    @ID(key: .id) var id: UUID?
    @Field(key: "target_kind") var targetKind: String
    @Field(key: "target_id") var targetID: UUID
    @OptionalField(key: "task_id") var taskID: UUID?
    @Field(key: "kind") var kind: String
    /// `person`, `agent` or `server`. `actor_id` is the user, the OAuth grant of the agent, or the nil UUID for the server.
    @Field(key: "actor_kind") var actorKind: String
    @Field(key: "actor_id") var actorID: UUID
    @OptionalField(key: "actor_label") var actorLabel: String?
    @OptionalField(key: "note") var note: String?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(target: ReactionTarget, targetID: UUID, kind: ReactionKind, actorKind: String, actorID: UUID, label: String?, note: String?, taskID: UUID? = nil) {
        self.taskID = taskID; targetKind = target.rawValue; self.targetID = targetID; self.kind = kind.rawValue
        self.actorKind = actorKind; self.actorID = actorID; actorLabel = label; self.note = note
    }
}

extension CommentReaction: LiveTaskScoped { var liveTaskID: UUID? { taskID } }

struct ReactionDTO: Content, Equatable {
    let kind: String
    let actorKind: String
    /// The user id, for people only.
    var actorID: UUID?
    var actorName: String?
    let note: String?
    let createdAt: Date?
}

struct AddCommentReactions: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(CommentReaction.schema).id()
            .field("target_kind", .string, .required).field("target_id", .uuid, .required).field("task_id", .uuid)
            .field("kind", .string, .required).field("actor_kind", .string, .required).field("actor_id", .uuid, .required)
            .field("actor_label", .string).field("note", .string).field("created_at", .datetime)
            .unique(on: "target_kind", "target_id", "actor_kind", "actor_id", "kind").create()
    }
    func revert(on db: any Database) async throws { try await db.schema(CommentReaction.schema).delete() }
}

enum ReactionService {
    static let maxNote = 200
    static let serverActor = UUID(uuid: (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))

    static func kind(_ raw: String?) throws -> ReactionKind {
        guard let raw, let kind = ReactionKind(rawValue: raw) else { throw Abort(.badRequest, reason: "invalid_reaction") }
        return kind
    }

    /// Sets (or updates the note of) one reaction of one actor. Needs comment rights on the task; one reaction per actor and kind.
    static func react(
        taskID: UUID, commentID: UUID, user: User, kind: ReactionKind, note rawNote: String?,
        actor: (type: ActivityActorType, id: UUID)? = nil, agentLabel: String? = nil,
        scope: @escaping @Sendable (TodoTask) throws -> Void = { _ in }, on database: any Database
    ) async throws -> [ReactionDTO] {
        try scope(try await ProjectAccess(user: user, db: database).task(taskID, role: .comment))
        let note = try rawNote.map { try boundedText($0, max: maxNote, reason: "invalid_note") }
        if kind.needsNote, note == nil { throw Abort(.badRequest, reason: "note_required") }
        let label = try agentLabel.map { try boundedText($0, max: 100, reason: "invalid_agent_name") }
        return try await database.transaction { db in
            try await lockRow(table: TodoTask.schema, id: taskID, on: db)
            try scope(try await ProjectAccess(user: user, db: db).task(taskID, role: .comment))
            guard let c = try await TaskComment.find(commentID, on: db), c.taskID == taskID else { throw Abort(.notFound, reason: "comment_not_found") }
            let isAgent = (actor?.type ?? .person) != .person
            let actorID = try isAgent ? (actor?.id ?? user.requireID()) : user.requireID()
            try await upsert(target: .comment, id: commentID, taskID: taskID, kind: kind, actorKind: isAgent ? "agent" : "person", actorID: actorID,
                             label: isAgent ? label : nil, note: note, on: db)
            _ = c
            return try await list(target: .comment, ids: [commentID], on: db)[commentID] ?? []
        }
    }

    /// Takes back one's own reaction (a person their own; an agent the one of its connection).
    static func remove(
        taskID: UUID, commentID: UUID, user: User, kind: ReactionKind, actor: (type: ActivityActorType, id: UUID)? = nil,
        scope: @escaping @Sendable (TodoTask) throws -> Void = { _ in }, on database: any Database
    ) async throws -> [ReactionDTO] {
        try scope(try await ProjectAccess(user: user, db: database).task(taskID, role: .comment))
        return try await database.transaction { db in
            try await lockRow(table: TodoTask.schema, id: taskID, on: db)
            try scope(try await ProjectAccess(user: user, db: db).task(taskID, role: .comment))
            guard let c = try await TaskComment.find(commentID, on: db), c.taskID == taskID else { throw Abort(.notFound, reason: "comment_not_found") }
            _ = c
            let isAgent = (actor?.type ?? .person) != .person
            let actorID = try isAgent ? (actor?.id ?? user.requireID()) : user.requireID()
            try await CommentReaction.query(on: db).filter(\.$targetKind == ReactionTarget.comment.rawValue).filter(\.$targetID == commentID)
                .filter(\.$actorKind == (isAgent ? "agent" : "person")).filter(\.$actorID == actorID).filter(\.$kind == kind.rawValue).delete()
            return try await list(target: .comment, ids: [commentID], on: db)[commentID] ?? []
        }
    }

    /// The server's own receipt (assistant hand-over, spoken request handed to the brain): a reaction instead of a message.
    static func serverReceipt(target: ReactionTarget, id: UUID, taskID: UUID? = nil, kind: ReactionKind, note: String, on db: any Database) async throws {
        try await upsert(target: target, id: id, taskID: taskID, kind: kind, actorKind: "server", actorID: serverActor, label: nil,
                         note: String(note.prefix(maxNote)), on: db)
    }

    private static func upsert(target: ReactionTarget, id: UUID, taskID: UUID? = nil, kind: ReactionKind, actorKind: String, actorID: UUID, label: String?,
                               note: String?, on db: any Database) async throws {
        if let existing = try await CommentReaction.query(on: db).filter(\.$targetKind == target.rawValue).filter(\.$targetID == id)
            .filter(\.$actorKind == actorKind).filter(\.$actorID == actorID).filter(\.$kind == kind.rawValue).first() {
            existing.note = note; existing.actorLabel = label
            try await existing.save(on: db)
        } else {
            try await CommentReaction(target: target, targetID: id, kind: kind, actorKind: actorKind, actorID: actorID, label: label, note: note, taskID: taskID).save(on: db)
        }
    }

    static func list(target: ReactionTarget, ids: [UUID], on db: any Database) async throws -> [UUID: [ReactionDTO]] {
        guard !ids.isEmpty else { return [:] }
        let rows = try await CommentReaction.query(on: db).filter(\.$targetKind == target.rawValue).filter(\.$targetID ~~ ids)
            .sort(\.$createdAt).sort(\.$id).all()
        let people = try await displayNames(rows.filter { $0.actorKind == "person" }.map(\.actorID), on: db)
        var out: [UUID: [ReactionDTO]] = [:]
        for r in rows {
            let name: String? = switch r.actorKind {
            case "person": people[r.actorID]
            case "agent": r.actorLabel
            default: nil
            }
            out[r.targetID, default: []].append(ReactionDTO(kind: r.kind, actorKind: r.actorKind, actorID: r.actorKind == "person" ? r.actorID : nil, actorName: name, note: r.note, createdAt: r.createdAt))
        }
        return out
    }

    /// Adds `reactions` to the comments that have some (the key stays out of the answer otherwise).
    static func decorate(_ comments: [CommentDTO], on db: any Database) async throws -> [CommentDTO] {
        let found = try await list(target: .comment, ids: comments.map(\.id), on: db)
        guard !found.isEmpty else { return comments }
        return comments.map { var c = $0; c.reactions = found[c.id]; return c }
    }

    /// Reactions disappear with their message.
    static func purge(target: ReactionTarget, ids: [UUID], on db: any Database) async throws {
        guard !ids.isEmpty else { return }
        try await CommentReaction.query(on: db).filter(\.$targetKind == target.rawValue).filter(\.$targetID ~~ ids).delete()
    }
}
