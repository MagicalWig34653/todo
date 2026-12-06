import Fluent
import Vapor

/// Per-account read marker of one conversation (`project` or `task:<uuid>`). Private to the account (ADR 0050).
final class ChatRead: Model, @unchecked Sendable {
    static let schema = "chat_reads"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "thread_key") var threadKey: String
    @Field(key: "last_read_at") var lastReadAt: Date
    init() {}
    init(userID: UUID, projectID: UUID, threadKey: String, lastReadAt: Date) {
        self.userID = userID; self.projectID = projectID; self.threadKey = threadKey; self.lastReadAt = lastReadAt
    }
}

/// Per-account, per-project chat settings. Absent row = defaults (project chat notifications off).
final class ChatPref: Model, @unchecked Sendable {
    static let schema = "chat_prefs"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "notify_project_chat") var notifyProjectChat: Bool
    /// When the flag was last written: switching on does not announce messages from before.
    @Field(key: "changed_at") var changedAt: Date
    init() {}
    init(userID: UUID, projectID: UUID, notifyProjectChat: Bool) {
        self.userID = userID; self.projectID = projectID; self.notifyProjectChat = notifyProjectChat; changedAt = Date()
    }
}

/// One row: the moment the chat tables were created. Messages older than this are never "new" without a read marker,
/// so rolling the feature out does not turn the whole history into unread counters.
final class ChatBaseline: Model, @unchecked Sendable {
    static let schema = "chat_baseline"
    @ID(key: .id) var id: UUID?
    @Field(key: "at") var at: Date
    init() {}
    init(at: Date) { self.at = at }
}

struct CreateChat: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ChatRead.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("thread_key", .string, .required)
            .field("last_read_at", .datetime, .required)
            .unique(on: "user_id", "project_id", "thread_key")
            .create()
        try await db.schema(ChatPref.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("notify_project_chat", .bool, .required, .sql(.default(false)))
            .field("changed_at", .datetime, .required)
            .unique(on: "user_id", "project_id")
            .create()
        try await db.schema(ChatBaseline.schema).id().field("at", .datetime, .required).create()
        try await ChatBaseline(at: Date()).save(on: db)
    }
    func revert(on db: any Database) async throws {
        for table in [ChatBaseline.schema, ChatPref.schema, ChatRead.schema] { try await db.schema(table).delete() }
    }
}

/// Mention tokens in message text: `@[Name](user:<uuid>)` (contracts/chat.yaml). The text stays readable for agents.
enum ChatMentions {
    private static let pattern = try! NSRegularExpression(
        pattern: #"@\[[^\]\n]*\]\(user:([0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12})\)"#)

    static func userIDs(in text: String) -> Set<UUID> {
        let range = NSRange(text.startIndex..., in: text)
        var result = Set<UUID>()
        for match in pattern.matches(in: text, range: range) {
            if let r = Range(match.range(at: 1), in: text), let id = UUID(uuidString: String(text[r])) { result.insert(id) }
        }
        return result
    }
}

func configureChat(_ app: Application) {
    app.migrations.add(CreateChat())
}
