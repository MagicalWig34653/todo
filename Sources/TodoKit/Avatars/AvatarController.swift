import Fluent
import Vapor

struct AvatarList: Content { let avatars: [String: String] }
struct AvatarUpload: Content { let data: String }
struct AvatarVersion: Content { let version: String }

/// Profile pictures (card B03E21B4). Writing exists only below `/v1/me`: nobody changes someone else's picture.
struct AvatarController: RouteCollection {
    /// Base64 of the largest allowed picture plus the JSON around it.
    private static let maxBody = (AvatarService.maxBytes + 2) / 3 * 4 + 1024
    private let slots = UploadSlots(limit: 2)

    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("avatars", use: list)
        v1.get("users", ":id", "avatar", use: image)
        v1.on(.PUT, "me", "avatar", body: .stream, use: upload)
        v1.delete("me", "avatar", use: remove)
    }

    @Sendable func list(_ req: Request) async throws -> AvatarList {
        let user = try await req.requireUser()
        let versions = try await AvatarService.versions(for: user, on: req.db)
        return AvatarList(avatars: Dictionary(uniqueKeysWithValues: versions.map { ($0.key.uuidString, $0.value) }))
    }

    @Sendable func image(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        // One answer for "no picture" and "not allowed": the route must not tell who exists.
        let missing = Abort(.notFound, reason: "avatar_not_found")
        guard let id = req.parameters.get("id", as: UUID.self),
              try await AvatarService.visible([id], to: user, on: req.db).contains(id),
              let row = try await UserAvatar.find(id, on: req.db) else { throw missing }
        let etag = "\"\(row.version)\""
        var headers = HTTPHeaders()
        headers.replaceOrAdd(name: .eTag, value: etag)
        headers.replaceOrAdd(name: .cacheControl, value: req.query[String.self, at: "v"] == row.version
            ? "private, max-age=31536000, immutable" : "private, no-cache")
        if req.headers.first(name: .ifNoneMatch) == etag { return Response(status: .notModified, headers: headers) }
        headers.contentType = .jpeg
        headers.replaceOrAdd(name: "X-Content-Type-Options", value: "nosniff")
        return Response(status: .ok, headers: headers, body: .init(data: row.bytes))
    }

    @Sendable func upload(_ req: Request) async throws -> AvatarVersion {
        // Person first: nothing of the body is buffered for anonymous or cross-origin callers.
        let id = try await req.requireUser().requireID()
        guard await slots.acquire(id) else { throw Abort(.tooManyRequests, reason: "too_many_parallel_uploads") }
        do {
            if let length = req.headers.first(name: .contentLength).flatMap(Int.init), length > Self.maxBody {
                throw Abort(.payloadTooLarge, reason: "image_too_large")
            }
            let buffer = try await req.body.collect(max: Self.maxBody).get()
            let input = try JSONDecoder().decode(AvatarUpload.self, from: Data(buffer?.readableBytesView ?? ByteBuffer().readableBytesView))
            let version = try await AvatarService.store(base64: input.data, for: id, on: req.db)
            await slots.release(id)
            return AvatarVersion(version: version)
        } catch is DecodingError {
            await slots.release(id)
            throw Abort(.badRequest, reason: "invalid_data")
        } catch {
            await slots.release(id)
            throw error
        }
    }

    @Sendable func remove(_ req: Request) async throws -> HTTPStatus {
        let user = try await req.requireUser()
        try await AvatarService.remove(user.requireID(), on: req.db)
        return .noContent
    }
}
