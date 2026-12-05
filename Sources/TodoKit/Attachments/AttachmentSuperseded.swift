import Fluent
import SQLKit
import Vapor

/// Additive (card 6E62CE6E). A completed attachment can be marked superseded: the PWA shows it greyed out and folded,
/// agents mark old files instead of uploading "UEBERHOLT-" copies. Existing rows stay valid (NULL).
struct AddAttachmentSuperseded: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(Attachment.schema).field("superseded_at", .datetime).update()
    }
    func revert(on db: any Database) async throws {
        // SQLite before 3.35 cannot drop a column; the nullable column is harmless there.
        if let sql = db as? any SQLDatabase, sql.dialect.name == "sqlite" { return }
        try await db.schema(Attachment.schema).deleteField("superseded_at").update()
    }
}

extension AttachmentService {
    /// Same rule for REST and MCP: only completed task attachments, edit right on the task; foreign or unknown files are 404.
    static func setSuperseded(_ id: UUID, superseded: Bool, user: User, db: any Database, now: Date = Date()) async throws -> AttachmentDTO {
        guard let a = try await Attachment.find(id, on: db), a.status == "complete", a.hasTask else { throw Abort(.notFound) }
        try await authorize(a, user: user, db: db, role: .edit)
        if superseded, a.supersededAt == nil { a.supersededAt = now }
        if !superseded { a.supersededAt = nil }
        try await a.save(on: db)
        return try AttachmentDTO(a)
    }
}
