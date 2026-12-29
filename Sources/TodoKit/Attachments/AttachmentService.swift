import Fluent
import Vapor

struct BeginAttachment: Content {
    /// Optional only for role `voice` (channel #brain memo, no task); every other role needs a task.
    let taskID: UUID?
    let filename: String
    let role: String
    let mediaType: String
    let size: Int
    let checksum: String
}
struct UploadCapability: Content {
    let attachmentID: UUID
    let uploadURL: String
    let token: String
    let expiresAt: Date
}

struct AttachmentService: Sendable {
    static let lifetime: TimeInterval = 900
    let maxBytes: Int
    /// Where new uploads go. Existing rows are read from the store recorded on the row.
    let writeKind: AttachmentStorageKind
    /// Test seam: replaces the store for a kind (for example an in-memory stand-in for S3).
    private let overrides: [AttachmentStorageKind: any AttachmentStore]

    /// S3 connection from the effective settings (environment or PWA); nil falls back to the environment.
    private let s3: S3Config?

    init(settings: AppSettings) {
        self.init(writeKind: settings.attachmentStorage, maxBytes: settings.attachmentMaxBytes, s3: settings.s3)
    }
    init(writeKind: AttachmentStorageKind = .database, maxBytes: Int = AttachmentLimits.defaultMaxBytes,
         overrides: [AttachmentStorageKind: any AttachmentStore] = [:], s3: S3Config? = nil) {
        self.writeKind = writeKind; self.maxBytes = maxBytes; self.overrides = overrides; self.s3 = s3
    }

    /// S3 is resolved lazily from the effective settings (S3_* or PWA) so a database-only deployment never needs it.
    func store(_ kind: AttachmentStorageKind) throws -> any AttachmentStore {
        if let custom = overrides[kind] { return custom }
        switch kind {
        case .database: return DatabaseStore()
        case .s3:
            if let s3 { return S3Store(config: s3, maxBytes: maxBytes) }
            return try S3Store.fromEnvironment(maxBytes: maxBytes)
        }
    }
    func store(for a: Attachment) throws -> any AttachmentStore {
        guard let kind = AttachmentStorageKind(rawValue: a.storage) else { throw Abort(.badGateway, reason: "attachment_storage_failed") }
        return try store(kind)
    }

    static let anyFileType = "application/octet-stream"

    static func mediaType(_ data: Data) -> String? {
        let b = Array(data.prefix(12))
        if b.starts(with: [137,80,78,71,13,10,26,10]) { return "image/png" }
        if b.starts(with: [255,216,255]) { return "image/jpeg" }
        if b.count >= 12, b.prefix(4) == Array("RIFF".utf8)[...], b[8..<12] == Array("WEBP".utf8)[...] { return "image/webp" }
        if b.starts(with: Array("%PDF-".utf8)) { return "application/pdf" }
        return AudioContainer.mediaType(b)
    }

    /// Reading needs `.read`; creating, uploading, completing and aborting need `.edit`.
    static func authorize(_ a: Attachment, user: User, db: any Database, role: ProjectRole = .read) async throws {
        // Task-less voice memos belong to the account alone: no project, team or sharing rule applies.
        if !a.hasTask {
            guard a.ownerID == user.id else { throw Abort(.notFound) }
            return
        }
        _ = try await ProjectAccess(user: user, db: db).task(a.taskID, role: role)
    }

    func begin(_ input: BeginAttachment, user: User, db: any Database) async throws -> UploadCapability {
        // Voice memos (ADR 0030): audio only as role `voice` and only M4A/WAV; the role is not open to other types.
        if input.mediaType.hasPrefix("audio/") {
            guard VoiceLimits.mediaTypes.contains(input.mediaType) else { throw Abort(.unsupportedMediaType, reason: "unsupported_audio_type") }
            guard input.role == "voice" else { throw Abort(.badRequest, reason: "invalid_attachment") }
            guard input.size <= min(VoiceLimits.maxBytes, maxBytes) else { throw Abort(.payloadTooLarge, reason: "voice_too_large") }
        }
        guard input.taskID != nil || input.role == "voice" else { throw Abort(.badRequest, reason: "invalid_attachment") }
        guard input.size > 0, input.size <= maxBytes,
              ["reference", "progress", "result"].contains(input.role) || (input.role == "voice" && VoiceLimits.mediaTypes.contains(input.mediaType)),
              ["image/png", "image/jpeg", "image/webp", "application/pdf", Self.anyFileType].contains(input.mediaType) || VoiceLimits.mediaTypes.contains(input.mediaType),
              input.checksum.count == 64, input.checksum.allSatisfy({ "0123456789abcdef".contains($0) }),
              !input.filename.isEmpty, input.filename.utf8.count <= 200,
              !input.filename.unicodeScalars.contains(where: { CharacterSet.controlCharacters.contains($0) }),
              !input.filename.contains("/"), !input.filename.contains("\\")
        else { throw Abort(.badRequest, reason: "invalid_attachment") }
        _ = try store(writeKind)  // 503 attachment_storage_unconfigured before any row exists
        // Cheap early refusal; the authoritative check repeats under the account lock below.
        if input.taskID == nil { try await Self.checkLooseVoiceLimit(owner: try user.requireID(), db: db) }
        let a = Attachment()
        a.id = UUID(); a.storage = writeKind.rawValue; a.taskID = input.taskID ?? Attachment.noTask; a.ownerID = try user.requireID()
        a.filename = input.filename; a.role = input.role; a.mediaType = input.mediaType
        a.size = input.size; a.checksum = input.checksum; a.status = "pending"; a.createdAt = Date()
        a.objectKey = "attachments/\(try a.requireID().uuidString.lowercased())"
        let token = AuthSupport.randomToken()
        let session = UploadSession()
        session.attachmentID = try a.requireID(); session.tokenHash = AuthSupport.hash(token)
        session.expiresAt = Date().addingTimeInterval(Self.lifetime); session.uploaded = false
        try await db.transaction { db in
            try await Self.authorize(a, user: user, db: db, role: .edit)
            if input.taskID == nil {
                // Serialize concurrent begins of one account so the limit holds right before the insert.
                try await lockRow(table: User.schema, id: try user.requireID(), on: db)
                try await Self.checkLooseVoiceLimit(owner: try user.requireID(), db: db)
            }
            try await a.create(on: db); try await session.create(on: db)
        }
        return UploadCapability(attachmentID: try a.requireID(), uploadURL: "/v1/attachments/\(try a.requireID())/upload", token: token, expiresAt: session.expiresAt)
    }

    /// Task-less voice attachments nobody references yet (not in a channel message, not a job's recording or reply).
    static let maxLooseVoice = 10
    /// Unreferenced task-less voice attachments older than this are removed by `cleanup` (full retention: ADR 0030 step 7).
    static let looseVoiceLifetime: TimeInterval = 24 * 3600

    static func looseVoiceAttachments(owner: UUID, db: any Database) async throws -> [Attachment] {
        let candidates = try await Attachment.query(on: db).filter(\.$ownerID == owner).filter(\.$taskID == Attachment.noTask)
            .filter(\.$role == "voice").filter(\.$status ~~ ["pending", "complete"]).all()
        return try await unreferenced(candidates, db: db)
    }

    static func unreferenced(_ candidates: [Attachment], db: any Database) async throws -> [Attachment] {
        guard !candidates.isEmpty else { return [] }
        let ids = try candidates.map { try $0.requireID() }
        var used = Set<UUID>()
        for m in try await ChannelMessage.query(on: db).filter(\.$attachmentID ~~ ids).all() { if let id = m.attachmentID { used.insert(id) } }
        for j in try await VoiceJob.query(on: db).group(.or, { $0.filter(\.$attachmentID ~~ ids).filter(\.$replyAttachmentID ~~ ids) }).all() {
            used.insert(j.attachmentID); if let r = j.replyAttachmentID { used.insert(r) }
        }
        return try candidates.filter { !used.contains(try $0.requireID()) }
    }

    static func checkLooseVoiceLimit(owner: UUID, db: any Database) async throws {
        guard try await looseVoiceAttachments(owner: owner, db: db).count >= maxLooseVoice else { return }
        throw Abort(.tooManyRequests, reason: "too_many_voice_attachments")
    }

    func validate(_ data: Data, for a: Attachment) throws {
        guard data.count == a.size, data.count <= maxBytes else { throw Abort(.unprocessableEntity, reason: "attachment_size_mismatch") }
        // Any other file (card 2ED1127F) has no magic bytes to hold it to; it is only ever served as a download.
        guard a.mediaType == Self.anyFileType || Self.mediaType(data) == a.mediaType else { throw Abort(.unsupportedMediaType, reason: "attachment_media_mismatch") }
        if a.role == "voice" {
            guard data.count <= VoiceLimits.maxBytes else { throw Abort(.payloadTooLarge, reason: "voice_too_large") }
            // Duration comes from the container, never from the client.
            guard let d = try? AudioContainer.duration(data, mediaType: a.mediaType) else { throw Abort(.unprocessableEntity, reason: "voice_unreadable") }
            guard !d.exceeds(seconds: VoiceLimits.maxSeconds) else { throw Abort(.unprocessableEntity, reason: "voice_too_long") }
        }
        guard AttachmentChecksum.sha256(data) == a.checksum else { throw Abort(.unprocessableEntity, reason: "attachment_checksum_mismatch") }
    }

    /// Cheap pre-check done before the request body is read. Same conditions as `upload`, without locking or writing;
    /// returns the owning account for per-account limits. Any failure is a uniform 404.
    func checkUploadCapability(_ id: UUID, token: String, db: any Database) async throws -> UUID {
        guard let a = try await Attachment.find(id, on: db), a.status == "pending",
              let session = try await UploadSession.query(on: db).filter(\.$attachmentID == id).first(),
              session.expiresAt > Date(), !session.uploaded,
              AuthSupport.constantTimeEquals(session.tokenHash, AuthSupport.hash(token))
        else { throw Abort(.notFound) }
        return a.ownerID
    }

    /// Lock order is always attachment then upload session. Storage I/O finishes before releasing the lock;
    /// for the database store the blob rows commit in the same transaction as the session flag.
    func upload(_ id: UUID, token: String, data: Data, db: any Database) async throws {
        try await db.transaction { db in
            try await lockRow(table: Attachment.schema, id: id, on: db)
            guard let a = try await Attachment.find(id, on: db), a.status == "pending",
                  let session = try await UploadSession.query(on: db).filter(\.$attachmentID == id).first(),
                  session.expiresAt > Date(), !session.uploaded,
                  AuthSupport.constantTimeEquals(session.tokenHash, AuthSupport.hash(token)),
                  let user = try await User.find(a.ownerID, on: db)
            else { throw Abort(.notFound) }
            try await Self.authorize(a, user: user, db: db, role: .edit)
            try validate(data, for: a)
            try await store(for: a).put(key: a.objectKey, data: data, db: db)
            try await Self.authorize(a, user: user, db: db, role: .edit)
            session.uploaded = true
            try await session.update(on: db)
        }
    }

    func complete(_ id: UUID, user: User, db: any Database) async throws -> AttachmentDTO {
        let dto = try await finish(id, user: user, db: db)
        // The small preview is ready when the file first shows up; a failure here only delays it to the first view.
        if let a = try await Attachment.find(id, on: db) {
            _ = try? await ThumbnailStore.thumbnail(for: a, service: self, db: db)
        }
        return dto
    }

    private func finish(_ id: UUID, user: User, db: any Database) async throws -> AttachmentDTO {
        try await db.transaction { db in
            try await lockRow(table: Attachment.schema, id: id, on: db)
            guard let a = try await Attachment.find(id, on: db) else { throw Abort(.notFound) }
            try await Self.authorize(a, user: user, db: db, role: .edit)
            if a.status == "complete" { return try AttachmentDTO(a) }
            guard let session = try await UploadSession.query(on: db).filter(\.$attachmentID == id).first(),
                  session.expiresAt > Date(), session.uploaded else { throw Abort(.conflict, reason: "upload_incomplete_or_expired") }
            try validate(try await store(for: a).get(key: a.objectKey, db: db), for: a)
            try await Self.authorize(a, user: user, db: db, role: .edit)
            a.status = "complete"
            try await a.update(on: db)
            try await session.delete(on: db)
            return try AttachmentDTO(a)
        }
    }

    func abort(_ id: UUID, user: User, db: any Database) async throws {
        try await db.transaction { db in
            try await lockRow(table: Attachment.schema, id: id, on: db)
            guard let a = try await Attachment.find(id, on: db) else { throw Abort(.notFound) }
            try await Self.authorize(a, user: user, db: db, role: .edit)
            guard a.status == "pending" else { throw Abort(.conflict) }
            try await store(for: a).delete(key: a.objectKey, db: db)
            try await a.delete(on: db)
        }
    }

    /// Also removes objects orphaned by task/account deletion; failures retain metadata for retry.
    /// A failure for one attachment (for example an unconfigured S3) does not stop the others; the first
    /// error is rethrown after the sweep.
    @discardableResult func cleanup(db: any Database, now: Date = Date()) async throws -> Int {
        var removed = 0
        var firstError: (any Error)?
        for a in try await Attachment.query(on: db).all() {
            let id = try a.requireID()
            do {
                let didRemove = try await db.transaction { db -> Bool in
                    try await lockRow(table: Attachment.schema, id: id, on: db)
                    guard let current = try await Attachment.find(id, on: db) else { return false }
                    let session = try await UploadSession.query(on: db).filter(\.$attachmentID == id).first()
                    // Task-less voice memos are never orphaned by a task; their life cycle is the voice job's.
                    let task = current.hasTask
                        ? try await TodoTask.query(on: db).withDeleted().filter(\.$id == current.taskID).first() : nil
                    var orphaned = current.hasTask && task == nil
                    // Complete task-less voice memos that no message or job references and that are a day old.
                    if !current.hasTask, current.role == "voice", current.status == "complete", let at = current.createdAt,
                       at < now.addingTimeInterval(-Self.looseVoiceLifetime), try await Self.unreferenced([current], db: db).count == 1 {
                        orphaned = true
                    }
                    // "deleted" = removed through a confirmed delete_attachment request (no storage settings there).
                    guard orphaned || current.status == "deleted" || (current.status == "pending" && (session == nil || session!.expiresAt <= now)) else { return false }
                    try await store(for: current).delete(key: current.objectKey, db: db)
                    try await current.delete(on: db)
                    return true
                }
                if didRemove { removed += 1 }
            } catch { firstError = firstError ?? error }
        }
        if let firstError { throw firstError }
        return removed
    }
}
