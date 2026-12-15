import Fluent
import Vapor

final class Attachment: Model, @unchecked Sendable {
    static let schema = "attachments"
    @ID(key: .id) var id: UUID?
    // Deliberately retained after task deletion so cleanup can still delete the object.
    // Voice memos of channel #brain have no task (ADR 0030): they carry `Attachment.noTask`, an all-zero UUID that no
    // task can have. The column stays NOT NULL (SQLite cannot relax it without rebuilding the table) and has no foreign key.
    @Field(key: "task_id") var taskID: UUID
    static let noTask = UUID(uuid: (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
    var hasTask: Bool { taskID != Self.noTask }
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "filename") var filename: String
    @Field(key: "role") var role: String
    @Field(key: "media_type") var mediaType: String
    @Field(key: "size") var size: Int
    @Field(key: "checksum") var checksum: String
    @Field(key: "status") var status: String
    @Field(key: "object_key") var objectKey: String
    /// `AttachmentStorageKind` raw value; legacy rows (created before the column existed) are `s3`.
    @Field(key: "storage") var storage: String
    /// Set for attachments created since ADR 0030 step 3 (nil on older rows); used to age out unreferenced voice memos.
    @OptionalField(key: "created_at") var createdAt: Date?
    /// Set when the file was marked superseded (card 6E62CE6E); nil = valid.
    @OptionalField(key: "superseded_at") var supersededAt: Date?
    init() { storage = AttachmentStorageKind.database.rawValue }
}

/// One chunk of an attachment stored in the database. Kept apart from `attachments` so that metadata
/// queries never touch blob pages.
final class AttachmentBlob: Model, @unchecked Sendable {
    static let schema = "attachment_blobs"
    @ID(key: .id) var id: UUID?
    @Field(key: "attachment_id") var attachmentID: UUID
    @Field(key: "chunk_index") var chunkIndex: Int
    @Field(key: "bytes") var bytes: Data
    init() {}
}

final class UploadSession: Model, @unchecked Sendable {
    static let schema = "attachment_upload_sessions"
    @ID(key: .id) var id: UUID?
    @Field(key: "attachment_id") var attachmentID: UUID
    @Field(key: "token_hash") var tokenHash: String
    @Field(key: "expires_at") var expiresAt: Date
    @Field(key: "uploaded") var uploaded: Bool
    init() {}
}

struct AttachmentDTO: Content {
    let id: UUID
    /// Absent for voice memos of channel #brain (no task).
    let taskID: UUID?
    let filename: String
    let role: String
    let mediaType: String
    let size: Int
    let checksum: String
    let status: String
    /// Upload time; nil on rows from before the column existed.
    let createdAt: Date?
    /// nil = valid; set = superseded by a newer file.
    let supersededAt: Date?
    init(_ a: Attachment) throws {
        id = try a.requireID(); taskID = a.hasTask ? a.taskID : nil; filename = a.filename
        role = a.role; mediaType = a.mediaType; size = a.size
        checksum = a.checksum; status = a.status
        createdAt = a.createdAt; supersededAt = a.supersededAt
    }
}
