import Fluent
import Foundation
import XCTVapor
@testable import TodoKit

/// Profile pictures (card B03E21B4, contract docs/PROFILBILD-API.md): processing, who may see them, only your own.
final class ProfilePictureTests: AttachmentTestBase {
    private struct Reply {
        var status: HTTPStatus = .ok
        var headers = HTTPHeaders()
        var body = Data()
        var json: [String: Any] { (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:] }
    }

    private func send(_ t: TestApp, _ method: HTTPMethod, _ path: String, token: String?, json: [String: String]? = nil,
                      ifNoneMatch: String? = nil) async throws -> Reply {
        var reply = Reply()
        try await t.app.test(method, path, beforeRequest: { req in
            if let token { req.headers.bearerAuthorization = .init(token: token) }
            if let ifNoneMatch { req.headers.replaceOrAdd(name: .ifNoneMatch, value: ifNoneMatch) }
            if let json { try req.content.encode(json, as: .json) }
        }, afterResponse: { res async in
            reply = Reply(status: res.status, headers: res.headers, body: Data(res.body.readableBytesView))
        })
        return reply
    }

    private func upload(_ t: TestApp, _ data: Data, token: String?) async throws -> Reply {
        try await send(t, .PUT, "/v1/me/avatar", token: token, json: ["data": data.base64EncodedString()])
    }

    private func versions(_ t: TestApp, _ token: String) async throws -> [String: String] {
        let reply = try await send(t, .GET, "/v1/avatars", token: token)
        XCTAssertEqual(reply.status, .ok)
        return try XCTUnwrap(reply.json["avatars"] as? [String: String])
    }

    private func photo(width: Int = 600, height: Int = 400) -> Data { AttachmentCachingTests.picture(width: width, height: height) }

    private func jpegSize(_ data: Data) -> [Int]? {
        let bytes = [UInt8](data)
        var i = 2
        while i + 8 < bytes.count, bytes[i] == 0xff {
            let length = Int(bytes[i + 2]) << 8 | Int(bytes[i + 3])
            if bytes[i + 1] == 0xc0 { return [Int(bytes[i + 7]) << 8 | Int(bytes[i + 8]), Int(bytes[i + 5]) << 8 | Int(bytes[i + 6])] }
            i += 2 + length
        }
        return nil
    }

    func testUploadStoresASmallSquareWithoutMetadataAndCachesByVersion() async throws {
        let (t, alice, _, _, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        // A JPEG with an EXIF block that carries a place of recording.
        let plain = [UInt8](try XCTUnwrap(ThumbnailRenderer.render(photo())))
        let exif = Array("Exif\0\0SECRET-GPS-PLACE".utf8)
        let segment: [UInt8] = [0xff, 0xe1, UInt8((exif.count + 2) >> 8), UInt8((exif.count + 2) & 255)] + exif
        let tagged = Data(Array(plain.prefix(2)) + segment + Array(plain.dropFirst(2)))

        let put = try await upload(t, tagged, token: a)
        XCTAssertEqual(put.status, .ok, String(decoding: put.body, as: UTF8.self))
        let version = try XCTUnwrap(put.json["version"] as? String)
        XCTAssertEqual(version.count, 16)
        let id = try alice.requireID().uuidString
        let map = try await versions(t, a)
        XCTAssertEqual(map, [id: version])

        let image = try await send(t, .GET, "/v1/users/\(id)/avatar?v=\(version)", token: a)
        XCTAssertEqual(image.status, .ok)
        XCTAssertEqual(image.headers.first(name: .contentType), "image/jpeg")
        XCTAssertEqual(jpegSize(image.body), [256, 256])
        XCTAssertNil(image.body.range(of: Data("SECRET-GPS".utf8)))
        XCTAssertNil(image.body.range(of: Data("Exif".utf8)))
        XCTAssertEqual(image.headers.first(name: .cacheControl), "private, max-age=31536000, immutable")
        XCTAssertEqual(image.headers.first(name: .eTag), "\"\(version)\"")
        let stale = try await send(t, .GET, "/v1/users/\(id)/avatar?v=old", token: a)
        XCTAssertEqual(stale.headers.first(name: .cacheControl), "private, no-cache")
        let cached = try await send(t, .GET, "/v1/users/\(id)/avatar", token: a, ifNoneMatch: "\"\(version)\"")
        XCTAssertEqual(cached.status, .notModified)

        // A small picture is not enlarged; a new one gets a new version and moves the live token.
        let before = try await LiveToken.current(on: t.app.db).token
        let second = try await upload(t, photo(width: 90, height: 120), token: a)
        XCTAssertNotEqual(second.json["version"] as? String, version)
        let after = try await LiveToken.current(on: t.app.db).token
        XCTAssertNotEqual(before, after)
        let small = try await send(t, .GET, "/v1/users/\(id)/avatar", token: a)
        XCTAssertEqual(jpegSize(small.body), [90, 90])

        let removed = try await send(t, .DELETE, "/v1/me/avatar", token: a, json: [:])
        XCTAssertEqual(removed.status, .noContent)
        let gone = try await send(t, .GET, "/v1/users/\(id)/avatar", token: a)
        XCTAssertEqual(gone.status, .notFound)
        let empty = try await versions(t, a)
        XCTAssertEqual(empty, [:])
        let twice = try await send(t, .DELETE, "/v1/me/avatar", token: a, json: [:])
        XCTAssertEqual(twice.status, .noContent)
    }

    func testWrongTypeSizeAndContentAreRefused() async throws {
        let (t, _, _, _, a, _) = try await fixture()
        defer { Task { await t.shutdown() } }
        let svg = Data("<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>".utf8)
        let refusedSVG = try await upload(t, svg, token: a)
        XCTAssertEqual(refusedSVG.status, .unsupportedMediaType)
        XCTAssertEqual(refusedSVG.json["reason"] as? String, "unsupported_image")
        let gif = try await upload(t, Data("GIF89a......".utf8), token: a)
        XCTAssertEqual(gif.status, .unsupportedMediaType)
        let broken = try await upload(t, Data([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]), token: a)
        XCTAssertEqual(broken.status, .unprocessableEntity)
        let large = try await upload(t, photo(width: 1600, height: 1200), token: a)
        XCTAssertEqual(large.status, .payloadTooLarge)
        XCTAssertEqual(large.json["reason"] as? String, "image_too_large")
        let text = try await send(t, .PUT, "/v1/me/avatar", token: a, json: ["data": "no base64 !"])
        XCTAssertEqual(text.status, .badRequest)
        let anonymous = try await upload(t, photo(), token: nil)
        XCTAssertEqual(anonymous.status, .unauthorized)
        let map = try await versions(t, a)
        XCTAssertEqual(map, [:])
    }

    func testOnlyPeopleSharingAProjectOrTeamSeeAPicture() async throws {
        let (t, alice, bob, task, a, b) = try await fixture()
        defer { Task { await t.shutdown() } }
        let id = try alice.requireID().uuidString
        _ = try await upload(t, photo(), token: a)
        let path = "/v1/users/\(id)/avatar"

        // Forbidden: signed in, but nothing shared. Same answer as "no picture".
        let strangerImage = try await send(t, .GET, path, token: b)
        XCTAssertEqual(strangerImage.status, .notFound)
        XCTAssertEqual(strangerImage.json["reason"] as? String, "avatar_not_found")
        let strangerMap = try await versions(t, b)
        XCTAssertEqual(strangerMap, [:])
        let anonymous = try await send(t, .GET, path, token: nil)
        XCTAssertEqual(anonymous.status, .unauthorized)
        let anonymousMap = try await send(t, .GET, "/v1/avatars", token: nil)
        XCTAssertEqual(anonymousMap.status, .unauthorized)

        // A pending team invitation is not a shared team yet.
        let team = Team(name: "Crew", founderID: try alice.requireID())
        try await team.save(on: t.app.db)
        try await TeamMembership(teamID: team.requireID(), userID: alice.requireID(), isAdmin: true, accepted: true).save(on: t.app.db)
        let invitation = TeamMembership(teamID: try team.requireID(), userID: try bob.requireID(), isAdmin: false, accepted: false)
        try await invitation.save(on: t.app.db)
        let pending = try await send(t, .GET, path, token: b)
        XCTAssertEqual(pending.status, .notFound)
        invitation.accepted = true
        try await invitation.save(on: t.app.db)
        let teamMate = try await send(t, .GET, path, token: b)
        XCTAssertEqual(teamMate.status, .ok)
        try await invitation.delete(on: t.app.db)

        // A shared project.
        let project = try await XCTUnwrapAsync(try await TodoTask.find(task, on: t.app.db)).projectID
        let grant = ProjectGrant(projectID: project, principalType: "person", principalID: try bob.requireID(), role: .read)
        try await grant.save(on: t.app.db)
        let reader = try await send(t, .GET, path, token: b)
        XCTAssertEqual(reader.status, .ok)
        let readerMap = try await versions(t, b)
        XCTAssertEqual(Array(readerMap.keys), [id])
        try await grant.delete(on: t.app.db)
        let revoked = try await send(t, .GET, path, token: b)
        XCTAssertEqual(revoked.status, .notFound)

        // Administrators see it (account management).
        bob.isAdmin = true
        try await bob.save(on: t.app.db)
        let admin = try await send(t, .GET, path, token: b)
        XCTAssertEqual(admin.status, .ok)
    }

    func testNobodyCanChangeSomeoneElsesPicture() async throws {
        let (t, alice, bob, _, a, b) = try await fixture()
        defer { Task { await t.shutdown() } }
        bob.isAdmin = true
        try await bob.save(on: t.app.db)
        let version = try await upload(t, photo(), token: a).json["version"] as? String
        let id = try alice.requireID().uuidString
        let put = try await send(t, .PUT, "/v1/users/\(id)/avatar", token: b, json: ["data": photo(width: 10, height: 10).base64EncodedString()])
        XCTAssertEqual(put.status, .notFound)
        let delete = try await send(t, .DELETE, "/v1/users/\(id)/avatar", token: b, json: [:])
        XCTAssertEqual(delete.status, .notFound)
        _ = try await send(t, .DELETE, "/v1/me/avatar", token: b, json: [:])
        let map = try await versions(t, a)
        XCTAssertEqual(map[id], version)
    }

    func testAnonymizingAndDeletingTheAccountRemoveThePicture() async throws {
        let (t, alice, bob, _, a, b) = try await fixture()
        defer { Task { await t.shutdown() } }
        _ = try await upload(t, photo(), token: a)
        _ = try await upload(t, photo(), token: b)
        let admin = User(displayName: "Admin", isAdmin: true)
        try await admin.save(on: t.app.db)
        try await AccountLock.apply(.anonymize, userID: try bob.requireID(), actor: admin, allowSelf: false, on: t.app.db)
        try await AccountDeletion.delete(userID: try alice.requireID(), on: t.app.db)
        let rows = try await UserAvatar.query(on: t.app.db).count()
        XCTAssertEqual(rows, 0)
    }

    private func XCTUnwrapAsync<T>(_ value: T?) async throws -> T { try XCTUnwrap(value) }
}

final class MCPProfilePictureTests: XCTestCase {
    private func call(_ f: OAuthFixture, _ name: String, _ args: [String: Any], _ access: String) async throws -> (isError: Bool, content: [[String: Any]]) {
        let r = try await f.rpc("tools/call", ["name": name, "arguments": args], access: access)
        let result = try XCTUnwrap(r.body?["result"] as? [String: Any], String(describing: r.body))
        return (result["isError"] as? Bool ?? false, try XCTUnwrap(result["content"] as? [[String: Any]]))
    }

    private func withFixture(scope: String, _ run: (OAuthFixture, String) async throws -> Void) async throws {
        let f = try await OAuthFixture.make()
        do { let t = try await f.tokens(scope: scope); try await run(f, t.access) }
        catch { await f.test.shutdown(); throw error }
        await f.test.shutdown()
    }

    func testSetGetAndRemoveWithTheSameRules() async throws {
        try await withFixture(scope: "account:read account:write") { f, access in
            let picture = AttachmentCachingTests.picture(width: 300, height: 300).base64EncodedString()
            let set = try await self.call(f, "set_profile_picture", ["data": picture], access)
            XCTAssertFalse(set.isError, "\(set.content)")
            let get = try await self.call(f, "get_profile_picture", [:], access)
            XCTAssertFalse(get.isError)
            XCTAssertEqual(get.content.first?["type"] as? String, "image")
            XCTAssertEqual(get.content.first?["mimeType"] as? String, "image/jpeg")
            XCTAssertNotNil(Data(base64Encoded: get.content.first?["data"] as? String ?? ""))
            XCTAssertTrue((get.content.last?["text"] as? String ?? "").contains("version"))

            let svg = try await self.call(f, "set_profile_picture", ["data": Data("<svg/>".utf8).base64EncodedString()], access)
            XCTAssertTrue(svg.isError)
            XCTAssertEqual(svg.content.first?["text"] as? String, "unsupported_image")

            // Forbidden: a person without a project granted to this connection, even with a picture.
            let stranger = User(displayName: "Stranger", isAdmin: false)
            try await stranger.save(on: f.test.app.db)
            _ = try await AvatarService.store(AttachmentCachingTests.picture(width: 50, height: 50), for: stranger.requireID(), on: f.test.app.db)
            let id = try stranger.requireID().uuidString
            let hidden = try await self.call(f, "get_profile_picture", ["userID": id], access)
            XCTAssertTrue(hidden.isError)
            XCTAssertEqual(hidden.content.first?["text"] as? String, "not_found")
            try await ProjectGrant(projectID: f.project.requireID(), principalType: "person", principalID: stranger.requireID(), role: .read).save(on: f.test.app.db)
            let shared = try await self.call(f, "get_profile_picture", ["userID": id], access)
            XCTAssertFalse(shared.isError, "\(shared.content)")

            let removed = try await self.call(f, "remove_profile_picture", [:], access)
            XCTAssertFalse(removed.isError)
            let none = try await self.call(f, "get_profile_picture", [:], access)
            XCTAssertTrue(none.isError)
        }
    }

    func testReadScopeAloneCannotChange() async throws {
        try await withFixture(scope: "account:read") { f, access in
            for name in ["set_profile_picture", "remove_profile_picture"] {
                let r = try await self.call(f, name, name == "set_profile_picture" ? ["data": "AA=="] : [:], access)
                XCTAssertTrue(r.isError)
                XCTAssertEqual(r.content.first?["text"] as? String, "insufficient_scope")
            }
        }
    }
}
