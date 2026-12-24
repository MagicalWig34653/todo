import CThumbnail
import Fluent
import Foundation
import libwebp
import NIOPosix
import SQLKit
import Vapor

/// Small preview of an image attachment (card 0192C7E4). One row per attachment, removed with it. Empty `bytes`
/// records that no preview can be made (unreadable or unsupported file), so it is not tried again.
final class AttachmentThumbnail: Model, @unchecked Sendable {
    static let schema = "attachment_thumbnails"
    /// The attachment id.
    @ID(custom: "attachment_id", generatedBy: .user) var id: UUID?
    @Field(key: "bytes") var bytes: Data
    init() {}
    init(attachmentID: UUID, bytes: Data) { self.id = attachmentID; self.bytes = bytes }
}

struct CreateAttachmentThumbnails: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(AttachmentThumbnail.schema)
            .field("attachment_id", .uuid, .identifier(auto: false), .references(Attachment.schema, "id", onDelete: .cascade))
            // LONGBLOB on MariaDB; SQLite treats it as BLOB.
            .field("bytes", .sql(unsafeRaw: "LONGBLOB"), .required)
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(AttachmentThumbnail.schema).delete() }
}

enum ThumbnailRenderer {
    static let maxWidth: Int32 = 480
    static let maxHeight: Int32 = 960
    /// 40 megapixels (about 160 MB decoded); larger pictures keep their original as preview.
    static let maxPixels: Int32 = 40_000_000
    /// PNG, JPEG and WebP get a preview; PDF keeps its original.
    static let mediaTypes: Set<String> = ["image/png", "image/jpeg", "image/webp"]

    static func render(_ data: Data) -> Data? {
        if data.starts(with: Data("RIFF".utf8)) { return renderWebP(data) }
        let orientation = exifOrientation(data)
        return data.withUnsafeBytes { raw -> Data? in
            guard let base = raw.bindMemory(to: UInt8.self).baseAddress, raw.count <= Int(Int32.max) else { return nil }
            var out: UnsafeMutablePointer<UInt8>?
            var length: Int32 = 0
            guard todo_thumbnail_jpeg(base, Int32(raw.count), maxWidth, maxHeight, maxPixels, orientation, &out, &length) == 1,
                  let out else { return nil }
            defer { todo_thumbnail_free(out) }
            return Data(bytes: out, count: Int(length))
        }
    }

    /// libwebp decodes to RGBA, the rest is the same as for the other formats. Animations are refused by the decoder.
    private static func renderWebP(_ data: Data) -> Data? {
        data.withUnsafeBytes { raw -> Data? in
            guard let base = raw.bindMemory(to: UInt8.self).baseAddress else { return nil }
            var width: Int32 = 0, height: Int32 = 0
            guard WebPGetInfo(base, raw.count, &width, &height) != 0, width > 0, height > 0,
                  Int(width) * Int(height) <= Int(maxPixels),
                  let pixels = WebPDecodeRGBA(base, raw.count, &width, &height) else { return nil }
            defer { WebPFree(pixels) }
            var out: UnsafeMutablePointer<UInt8>?
            var length: Int32 = 0
            guard todo_thumbnail_jpeg_rgba(pixels, width, height, maxWidth, maxHeight, 1, &out, &length) == 1,
                  let out else { return nil }
            defer { todo_thumbnail_free(out) }
            return Data(bytes: out, count: Int(length))
        }
    }

    /// Profile picture: centred square of at most `size`, re-encoded without any metadata. Nil when unreadable.
    static func renderSquare(_ data: Data, size: Int32) -> Data? {
        data.withUnsafeBytes { raw -> Data? in
            guard let base = raw.bindMemory(to: UInt8.self).baseAddress, raw.count <= Int(Int32.max) else { return nil }
            var out: UnsafeMutablePointer<UInt8>?
            var length: Int32 = 0
            if data.starts(with: Data("RIFF".utf8)) {
                var width: Int32 = 0, height: Int32 = 0
                guard WebPGetInfo(base, raw.count, &width, &height) != 0, width > 0, height > 0,
                      Int(width) * Int(height) <= Int(maxPixels),
                      let pixels = WebPDecodeRGBA(base, raw.count, &width, &height) else { return nil }
                defer { WebPFree(pixels) }
                guard todo_square_jpeg_rgba(pixels, width, height, size, 1, &out, &length) == 1 else { return nil }
            } else {
                guard todo_square_jpeg(base, Int32(raw.count), size, maxPixels, exifOrientation(data), &out, &length) == 1
                else { return nil }
            }
            guard let out else { return nil }
            defer { todo_thumbnail_free(out) }
            return Data(bytes: out, count: Int(length))
        }
    }

    /// EXIF orientation (1...8) of a JPEG; 1 for everything else. Phone photos are usually stored turned.
    static func exifOrientation(_ data: Data) -> Int32 {
        let b = [UInt8](data.prefix(256 * 1024))
        guard b.count > 4, b[0] == 0xff, b[1] == 0xd8 else { return 1 }
        var i = 2
        while i + 4 <= b.count, b[i] == 0xff, b[i + 1] != 0xda {
            let length = Int(b[i + 2]) << 8 | Int(b[i + 3])
            let start = i + 4, end = min(b.count, i + 2 + length)
            if b[i + 1] == 0xe1, end - start > 14, Array(b[start..<start + 6]) == Array("Exif\0\0".utf8) {
                let tiff = start + 6
                let little = b[tiff] == 0x49
                func u16(_ at: Int) -> Int { little ? Int(b[at]) | Int(b[at + 1]) << 8 : Int(b[at]) << 8 | Int(b[at + 1]) }
                func u32(_ at: Int) -> Int { little ? u16(at) | u16(at + 2) << 16 : u16(at) << 16 | u16(at + 2) }
                let directory = tiff + u32(tiff + 4)
                guard directory >= tiff, directory + 2 <= end else { return 1 }
                for entry in 0..<u16(directory) {
                    let at = directory + 2 + entry * 12
                    guard at + 12 <= end else { return 1 }
                    if u16(at) == 0x0112 {
                        let value = u16(at + 8)
                        return (1...8).contains(value) ? Int32(value) : 1
                    }
                }
                return 1
            }
            i += 2 + length
        }
        return 1
    }
}

/// Decoding is CPU and memory heavy: at most two pictures at a time per replica, off the event loop.
private actor RenderSlots {
    static let shared = RenderSlots()
    private var free = 2
    private var waiting: [CheckedContinuation<Void, Never>] = []
    func acquire() async {
        if free > 0 { free -= 1; return }
        await withCheckedContinuation { waiting.append($0) }
    }
    func release() {
        if waiting.isEmpty { free += 1 } else { waiting.removeFirst().resume() }
    }
}

enum ThumbnailStore {
    /// The stored preview, created now if missing. nil = show the original. Never throws for a picture that
    /// cannot be rendered; the caller has already checked the permission.
    static func thumbnail(for a: Attachment, service: AttachmentService, db: any Database) async throws -> Data? {
        guard ThumbnailRenderer.mediaTypes.contains(a.mediaType) else { return nil }
        let id = try a.requireID()
        if let row = try await AttachmentThumbnail.find(id, on: db) { return row.bytes.isEmpty ? nil : row.bytes }
        let original = try await service.store(for: a).get(key: a.objectKey, db: db)
        try service.validate(original, for: a)
        // Recorded as "not possible" before decoding: should a file ever take the process down, it is not tried again
        // after the restart. Another request or replica may have been first.
        let row = AttachmentThumbnail(attachmentID: id, bytes: Data())
        do { try await row.create(on: db) }
        catch {
            guard let other = try await AttachmentThumbnail.find(id, on: db) else { return nil }
            return other.bytes.isEmpty ? nil : other.bytes
        }
        await RenderSlots.shared.acquire()
        let rendered: Data?
        do { rendered = try await NIOThreadPool.singleton.runIfActive { ThumbnailRenderer.render(original) } }
        catch {
            // The pool is shutting down: nothing was learnt about this file.
            await RenderSlots.shared.release()
            try? await row.delete(on: db)
            return nil
        }
        await RenderSlots.shared.release()
        // A preview that is not smaller than the file is not worth a second copy.
        guard let bytes = rendered, bytes.count < original.count else { return nil }
        row.bytes = bytes
        try await row.update(on: db)
        return bytes
    }

    /// Creates previews for completed images that have none (files from before this feature). Returns how many
    /// attachments were handled.
    /// A file that cannot be read now (storage unreachable, content lost) stays without a row and is returned in
    /// `failed`, so the caller can leave it out until the next start.
    @discardableResult
    static func backfill(settings: AppSettings, db: any Database, limit: Int, failed: inout Set<UUID>) async throws -> Int {
        let query = Attachment.query(on: db)
            .filter(\.$status == "complete")
            .filter(\.$mediaType ~~ Array(ThumbnailRenderer.mediaTypes))
            .filter(.sql(embed: "NOT EXISTS (SELECT 1 FROM attachment_thumbnails t WHERE t.attachment_id = attachments.id)"))
        if !failed.isEmpty { query.filter(\.$id !~ Array(failed)) }
        let missing = try await query.sort(\.$createdAt, .descending).limit(limit).all()
        let service = AttachmentService(settings: settings)
        for attachment in missing {
            do { _ = try await thumbnail(for: attachment, service: service, db: db) }
            catch { failed.insert(try attachment.requireID()) }
        }
        return missing.count
    }
}

/// Runs `ThumbnailStore.backfill` once after the start of `serve`, in small steps so requests keep their turn.
final class ThumbnailBackfill: LifecycleHandler, @unchecked Sendable {
    private let lock = NSLock()
    private var task: Task<Void, Never>?

    func didBoot(_ app: Application) throws {
        guard CleanupScheduler.isServing(arguments: app.environment.arguments), app.environment != .testing else { return }
        let work = Task.detached {
            try? await Task.sleep(nanoseconds: 30_000_000_000)
            var failed = Set<UUID>()
            // Many failures mean the storage is away; the next start tries again.
            while !Task.isCancelled, failed.count < 50 {
                do {
                    let handled = try await ThumbnailStore.backfill(settings: app.settings, db: app.db, limit: 5, failed: &failed)
                    if handled == 0 { return }
                    try await Task.sleep(nanoseconds: 500_000_000)
                } catch {
                    if !Task.isCancelled { app.logger.warning("thumbnail backfill stopped: \(String(reflecting: type(of: error)))") }
                    return
                }
            }
        }
        lock.lock(); task = work; lock.unlock()
    }

    func shutdownAsync(_ app: Application) async {
        let work = lock.withLock { let t = task; task = nil; return t }
        work?.cancel()
        await work?.value
    }
}
