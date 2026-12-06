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
    /// "@" mentions of me in this project (chat and cards) and replies in my card conversations; both on by default (Nachforderung f-5270e5cd).
    @Field(key: "notify_mentions") var notifyMentions: Bool
    @Field(key: "notify_replies") var notifyReplies: Bool
    /// When the flag was last written: switching on does not announce messages from before.
    @Field(key: "changed_at") var changedAt: Date
    init() {}
    init(userID: UUID, projectID: UUID, notifyProjectChat: Bool = false, notifyMentions: Bool = true, notifyReplies: Bool = true) {
        self.userID = userID; self.projectID = projectID; self.notifyProjectChat = notifyProjectChat
        self.notifyMentions = notifyMentions; self.notifyReplies = notifyReplies; changedAt = Date()
    }
}

/// Open request of a person for a higher role in a project (concept 10.3): at most one per person and project.
/// It is answered by granting the role (the row then no longer counts); there is no separate approval screen.
final class RoleRequest: Model, @unchecked Sendable {
    static let schema = "chat_role_requests"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "role") var role: String
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(userID: UUID, projectID: UUID, role: ProjectRole) { self.userID = userID; self.projectID = projectID; self.role = role.rawValue }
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

/// Switches for @ and replies per project, and the role requests (Nachforderung f-5270e5cd, ADR 0050 Nachtrag).
struct AddChatPrefsAndRoleRequests: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ChatPref.schema).field("notify_mentions", .bool, .required, .sql(.default(true))).update()
        try await db.schema(ChatPref.schema).field("notify_replies", .bool, .required, .sql(.default(true))).update()
        try await db.schema(RoleRequest.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("role", .string, .required)
            .field("created_at", .datetime)
            .unique(on: "user_id", "project_id")
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(RoleRequest.schema).delete()
        try await db.schema(ChatPref.schema).deleteField("notify_replies").update()
        try await db.schema(ChatPref.schema).deleteField("notify_mentions").update()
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
    app.migrations.add(AddChatPrefsAndRoleRequests())
}
