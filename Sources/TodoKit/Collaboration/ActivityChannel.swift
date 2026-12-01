import Fluent
import Vapor

/// ADR 0046: the channel a write came through, next to (never instead of) the actor. `web` = browser cookie session,
/// `app` = bearer session (the native apps), `mcp` = an agent connection. Writes outside such a request (background jobs,
/// runner) have none, like every row from before this change.
enum ActivityChannel: String, Sendable { case app, web, mcp }

/// Carried on the request logger like `WebhookAgentContext`: every `req.db` and transaction handle derives from it. Only
/// a fixed word and the connection id travel there, never the connection name (logger metadata ends up in log lines).
enum RequestChannel {
    private static let key = "todolino.via"
    private static let connectionKey = "todolino.via_connection"
    /// `mcp` is final: nothing later in an MCP request turns it into a person session.
    static func mark(_ req: Request, _ channel: ActivityChannel) {
        guard req.logger[metadataKey: key] != .string(ActivityChannel.mcp.rawValue) else { return }
        req.logger[metadataKey: key] = .string(channel.rawValue)
    }
    static func markConnection(_ req: Request, grantID: UUID) { req.logger[metadataKey: connectionKey] = .string(grantID.uuidString) }

    static func channel(of db: any Database) -> ActivityChannel? {
        guard case .string(let raw)? = db.logger[metadataKey: key] else { return nil }
        return ActivityChannel(rawValue: raw)
    }
    static func connectionID(of db: any Database) -> UUID? {
        guard case .string(let raw)? = db.logger[metadataKey: connectionKey] else { return nil }
        return UUID(uuidString: raw)
    }
}

protocol ChannelStamped: Model {
    func stamp(via: String, connectionID: UUID?, name: String?)
}
extension ActivityEvent: ChannelStamped {
    func stamp(via: String, connectionID: UUID?, name: String?) { self.via = via; viaConnectionID = connectionID; viaName = name }
}
extension ProjectActivityEvent: ChannelStamped {
    func stamp(via: String, connectionID: UUID?, name: String?) { self.via = via; viaConnectionID = connectionID; viaName = name }
}
extension TodoTask: ChannelStamped {
    func stamp(via: String, connectionID: UUID?, name: String?) { createdVia = via; createdViaConnectionID = connectionID; createdViaName = name }
}

/// Stamps new rows centrally, so no write path has to remember it. The connection name is a snapshot: it stays readable
/// after the connection was renamed or removed.
struct ChannelStampMiddleware<M: ChannelStamped>: AsyncModelMiddleware {
    func create(model: M, on db: any Database, next: any AnyAsyncModelResponder) async throws {
        if let channel = RequestChannel.channel(of: db) {
            let connectionID = RequestChannel.connectionID(of: db)
            var name: String?
            if let connectionID, let grant = try await OAuthGrant.find(connectionID, on: db) {
                let client = grant.name == nil ? try await OAuthClient.find(grant.clientID, on: db) : nil
                name = ConnectionNames.display(grant, clientName: client?.name)
            }
            model.stamp(via: channel.rawValue, connectionID: connectionID, name: name)
        }
        try await next.create(model, on: db)
    }
}

/// ADR 0046, additive and nullable. Registered before the sync backfill, which reads tasks through the model.
/// One ALTER per column (SQLite cannot add several at once).
struct AddActivityChannel: AsyncMigration {
    private static let columns: [(String, [(FieldKey, DatabaseSchema.DataType)])] = [
        (ActivityEvent.schema, [("via", .string), ("via_connection_id", .uuid), ("via_name", .string)]),
        (TodoTask.schema, [("created_via", .string), ("created_via_connection_id", .uuid), ("created_via_name", .string)]),
    ]
    func prepare(on db: any Database) async throws {
        for (table, fields) in Self.columns {
            for (name, type) in fields { try await db.schema(table).field(name, type).update() }
        }
    }
    func revert(on db: any Database) async throws {
        for (table, fields) in Self.columns {
            for (name, _) in fields { try await db.schema(table).deleteField(name).update() }
        }
    }
}

/// Same columns for project events; their table is created later than the task tables.
struct AddProjectActivityChannel: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ProjectActivityEvent.schema).field("via", .string).update()
        try await db.schema(ProjectActivityEvent.schema).field("via_connection_id", .uuid).update()
        try await db.schema(ProjectActivityEvent.schema).field("via_name", .string).update()
    }
    func revert(on db: any Database) async throws {
        for name: FieldKey in ["via", "via_connection_id", "via_name"] {
            try await db.schema(ProjectActivityEvent.schema).deleteField(name).update()
        }
    }
}
