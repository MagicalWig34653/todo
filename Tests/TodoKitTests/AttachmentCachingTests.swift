import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Small preview images and private revalidation caching (card 0192C7E4).
final class AttachmentCachingTests: AttachmentTestBase {
    /// A valid, uncompressed RGB PNG (stored deflate blocks), so the test needs no image library.
    static func picture(width: Int, height: Int) -> Data {
        var raw = [UInt8]()
        raw.reserveCapacity(height * (1 + width * 3))
        for y in 0..<height {
            raw.append(0)
            for x in 0..<width { raw.append(UInt8(x % 256)); raw.append(UInt8(y % 256)); raw.append(120) }
        }
        var deflate: [UInt8] = [0x78, 0x01]
        var offset = 0
        while offset < raw.count {
            let length = min(65535, raw.count - offset)
            deflate.append(offset + length == raw.count ? 1 : 0)
            deflate += [UInt8(length & 255), UInt8(length >> 8), UInt8(~length & 255), UInt8((~length >> 8) & 255)]
            deflate += raw[offset..<(offset + length)]
            offset += length
        }
        var a: UInt32 = 1, b: UInt32 = 0
        for byte in raw { a = (a + UInt32(byte)) % 65521; b = (b + a) % 65521 }
        func be(_ value: UInt32) -> [UInt8] { [24, 16, 8, 0].map { UInt8((value >> $0) & 255) } }
        deflate += be(b << 16 | a)
        func chunk(_ type: String, _ data: [UInt8]) -> [UInt8] {
            let body = Array(type.utf8) + data
            var crc: UInt32 = 0xffff_ffff
            for byte in body {
                crc ^= UInt32(byte)
                for _ in 0..<8 { crc = crc & 1 == 1 ? (crc >> 1) ^ 0xedb8_8320 : crc >> 1 }
            }
            return be(UInt32(data.count)) + body + be(crc ^ 0xffff_ffff)
        }
        let header = be(UInt32(width)) + be(UInt32(height)) + [8, 2, 0, 0, 0]
        return Data([137, 80, 78, 71, 13, 10, 26, 10] + chunk("IHDR", header) + chunk("IDAT", deflate) + chunk("IEND", []))
    }

    private struct Reply {
        var status: HTTPStatus = .ok
        var headers = HTTPHeaders()
        var body = Data()
    }

    private func get(_ t: TestApp, _ path: String, token: String?, ifNoneMatch: String? = nil) async throws -> Reply {
        var reply = Reply()
        try await t.app.test(.GET, path, beforeRequest: { req in
            if let token { req.headers.bearerAuthorization = .init(token: token) }
            if let ifNoneMatch { req.headers.replaceOrAdd(name: .ifNoneMatch, value: ifNoneMatch) }
        }, afterResponse: { res async in
            reply = Reply(status: res.status, headers: res.headers, body: Data(res.body.readableBytesView))
        })
        return reply
    }

    private func store(_ t: TestApp, _ owner: User, _ task: UUID, _ data: Data, media: String = "image/png") async throws -> UUID {
        let service = service()
        let cap = try await service.begin(input(task, data: data, media: media), user: owner, db: t.app.db)
        try await service.upload(cap.attachmentID, token: cap.token, data: data, db: t.app.db)
        _ = try await service.complete(cap.attachmentID, user: owner, db: t.app.db)
        return cap.attachmentID
    }

    /// Width and height of a baseline JPEG (first SOF0 marker).
    private func jpegSize(_ data: Data) -> (width: Int, height: Int)? {
        let bytes = [UInt8](data)
        var i = 2
        while i + 8 < bytes.count, bytes[i] == 0xff {
            let length = Int(bytes[i + 2]) << 8 | Int(bytes[i + 3])
            if bytes[i + 1] == 0xc0 { return (Int(bytes[i + 7]) << 8 | Int(bytes[i + 8]), Int(bytes[i + 5]) << 8 | Int(bytes[i + 6])) }
            i += 2 + length
        }
        return nil
    }

    func testSmallPreviewIsAScaledJPEGAndTheOriginalStaysAvailable() async throws {
        let (t, alice, _, task, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        let original = Self.picture(width: 1280, height: 800)
        let id = try await store(t, alice, task, original)

        let small = try await get(t, "/v1/attachments/\(id)/preview?size=small", token: a)
        XCTAssertEqual(small.status, .ok)
        XCTAssertEqual(small.headers.first(name: .contentType), "image/jpeg")
        XCTAssertLessThan(small.body.count, original.count / 20)
        let size = try XCTUnwrap(jpegSize(small.body))
        XCTAssertEqual(size.width, 480)
        XCTAssertEqual(size.height, 300)

        for path in ["preview", "download"] {
            let full = try await get(t, "/v1/attachments/\(id)/\(path)", token: a)
            XCTAssertEqual(full.body, original)
        }
    }

    func testRevalidationNeedsThePermissionEveryTime() async throws {
        let (t, alice, bob, task, a, b) = try await fixture()
        defer { Task { await t.shutdown() } }
        let id = try await store(t, alice, task, Self.picture(width: 600, height: 400))
        let storedTask = try await TodoTask.find(task, on: t.app.db)
        let project = try XCTUnwrap(storedTask).projectID
        let grant = ProjectGrant(projectID: project, principalType: "person", principalID: try bob.requireID(), role: .read)
        try await grant.save(on: t.app.db)

        for path in ["preview?size=small", "preview", "download"] {
            let url = "/v1/attachments/\(id)/\(path)"
            let first = try await get(t, url, token: b)
            XCTAssertEqual(first.status, .ok)
            XCTAssertEqual(first.headers.first(name: .cacheControl), "private, no-cache", path)
            let tag = try XCTUnwrap(first.headers.first(name: .eTag), path)
            let again = try await get(t, url, token: b, ifNoneMatch: tag)
            XCTAssertEqual(again.status, .notModified, path)
            XCTAssertTrue(again.body.isEmpty)
            let anonymous = try await get(t, url, token: nil, ifNoneMatch: tag)
            XCTAssertEqual(anonymous.status, .unauthorized)
        }
        let small = try await get(t, "/v1/attachments/\(id)/preview?size=small", token: a)
        let full = try await get(t, "/v1/attachments/\(id)/preview", token: a)
        XCTAssertNotEqual(small.headers.first(name: .eTag), full.headers.first(name: .eTag))

        // A validator must never outlive the permission.
        try await grant.delete(on: t.app.db)
        let revoked = try await get(t, "/v1/attachments/\(id)/preview?size=small", token: b,
                                    ifNoneMatch: small.headers.first(name: .eTag))
        XCTAssertEqual(revoked.status, .notFound)
    }

    func testMissingPreviewIsCreatedInTheBackgroundAndRemovedWithTheAttachment() async throws {
        let (t, alice, _, task, _, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        let id = try await store(t, alice, task, Self.picture(width: 900, height: 900))
        // A row from before small previews existed.
        try await AttachmentThumbnail.query(on: t.app.db).delete()
        var failed = Set<UUID>()
        let created = try await ThumbnailStore.backfill(settings: t.app.settings, db: t.app.db, limit: 10, failed: &failed)
        XCTAssertEqual(created, 1)
        let stored = try await AttachmentThumbnail.find(id, on: t.app.db)
        XCTAssertFalse(try XCTUnwrap(stored).bytes.isEmpty)
        let again = try await ThumbnailStore.backfill(settings: t.app.settings, db: t.app.db, limit: 10, failed: &failed)
        XCTAssertEqual(again, 0)

        let attachment = try await Attachment.find(id, on: t.app.db)
        try await XCTUnwrap(attachment).delete(on: t.app.db)
        let left = try await AttachmentThumbnail.query(on: t.app.db).count()
        XCTAssertEqual(left, 0)
    }

    func testLogoutDropsWhatTheBrowserKept() async throws {
        let (t, _, _, _, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        try await t.app.test(.POST, "/v1/auth/logout", beforeRequest: { req in
            req.headers.bearerAuthorization = .init(token: a)
            req.headers.contentType = .json
        }, afterResponse: { res async in
            XCTAssertEqual(res.status, .noContent)
            XCTAssertEqual(res.headers.first(name: "Clear-Site-Data"), "\"cache\"")
        })
    }

    func testUnreadablePictureFallsBackToTheOriginal() async throws {
        let (t, alice, _, task, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        // Magic bytes are right, the content is not: the preview answers with the stored file instead of failing.
        let broken = Data([137, 80, 78, 71, 13, 10, 26, 10] + Array(repeating: 7, count: 64))
        let id = try await store(t, alice, task, broken)
        let small = try await get(t, "/v1/attachments/\(id)/preview?size=small", token: a)
        XCTAssertEqual(small.status, .ok)
        XCTAssertEqual(small.body, broken)
    }

    func testWebPGetsAPreviewToo() throws {
        // 600 x 400, one colour, lossless (cwebp).
        let webp = try XCTUnwrap(Data(base64Encoded: "UklGRi4AAABXRUJQVlA4TCIAAAAvV8JjAAdQjyLXo/8BAUnS//2BEf3P+M9//vOf//zn/zUB"))
        let preview = [UInt8](try XCTUnwrap(ThumbnailRenderer.render(webp)))
        XCTAssertEqual(Array(preview.prefix(2)), [0xff, 0xd8])
        // Size in the JPEG frame header: height, then width.
        let frame = try XCTUnwrap(preview.indices.dropLast(9).first { preview[$0] == 0xff && preview[$0 + 1] == 0xc0 })
        XCTAssertEqual(Int(preview[frame + 5]) << 8 | Int(preview[frame + 6]), 320)
        XCTAssertEqual(Int(preview[frame + 7]) << 8 | Int(preview[frame + 8]), 480)
        XCTAssertTrue(ThumbnailRenderer.mediaTypes.contains("image/webp"))
        XCTAssertNil(ThumbnailRenderer.render(Data("RIFF1234WEBP".utf8)))
    }

    func testHostilePicturesAreNotDecoded() {
        // More pixels than allowed, and more scans than any real JPEG has.
        var bomb = [UInt8](Self.picture(width: 10, height: 10))
        XCTAssertNotNil(ThumbnailRenderer.render(Data(bomb)))
        bomb[16..<24] = [0, 0, 0x4e, 0x20, 0, 0, 0x4e, 0x20]  // 20000 x 20000
        XCTAssertNil(ThumbnailRenderer.render(Data(bomb)))
        let scans = Data([0xff, 0xd8] + Array(repeating: [UInt8](arrayLiteral: 0xff, 0xda), count: 200).flatMap { $0 })
        XCTAssertNil(ThumbnailRenderer.render(scans))
    }

    func testLargeFilesAreReadInChunksAndListsCarryNoContent() async throws {
        let (t, alice, _, task, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        // Larger than one stored chunk.
        let original = Self.picture(width: 900, height: 900)
        XCTAssertGreaterThan(original.count, AttachmentLimits.chunkBytes)
        let id = try await store(t, alice, task, original)
        let rows = try await AttachmentBlob.query(on: t.app.db).filter(\.$attachmentID == id).count()
        XCTAssertGreaterThan(rows, 1)
        let download = try await get(t, "/v1/attachments/\(id)/download", token: a)
        XCTAssertEqual(download.body, original)
        let list = try await get(t, "/v1/tasks/\(task)/attachments", token: a)
        XCTAssertLessThan(list.body.count, 1000)
    }
}
