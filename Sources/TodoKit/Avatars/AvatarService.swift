import Crypto
import Fluent
import Foundation
import NIOPosix
import Vapor

/// Domain rules of profile pictures, shared by REST and MCP (contract: docs/PROFILBILD-API.md).
enum AvatarService {
    static let maxBytes = 5 * 1024 * 1024
    static let size: Int32 = 256
    static let mediaTypes: Set<String> = ["image/jpeg", "image/png", "image/webp"]

    /// Decodes the base64 upload, checks size and type by content, and re-encodes it. Returns the new version.
    static func store(base64: String, for userID: UUID, on db: any Database) async throws -> String {
        // Length first: nothing is decoded for an upload that cannot fit anyway.
        guard base64.utf8.count <= (maxBytes + 2) / 3 * 4 else { throw Abort(.payloadTooLarge, reason: "image_too_large") }
        guard let data = Data(base64Encoded: base64), !data.isEmpty else { throw Abort(.badRequest, reason: "invalid_data") }
        return try await store(data, for: userID, on: db)
    }

    static func store(_ data: Data, for userID: UUID, on db: any Database) async throws -> String {
        guard data.count <= maxBytes else { throw Abort(.payloadTooLarge, reason: "image_too_large") }
        guard let type = AttachmentService.mediaType(data), mediaTypes.contains(type) else {
            throw Abort(.unsupportedMediaType, reason: "unsupported_image")
        }
        let target = size
        let rendered = try await NIOThreadPool.singleton.runIfActive { ThumbnailRenderer.renderSquare(data, size: target) }
        guard let bytes = rendered else { throw Abort(.unprocessableEntity, reason: "invalid_image") }
        let version = String(SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined().prefix(16))
        if let row = try await UserAvatar.find(userID, on: db) {
            row.bytes = bytes
            row.version = version
            try await row.save(on: db)
        } else {
            try await UserAvatar(userID: userID, bytes: bytes, version: version).create(on: db)
        }
        return version
    }

    static func remove(_ userID: UUID, on db: any Database) async throws {
        // Through the model: the live token has to move.
        try await UserAvatar.find(userID, on: db)?.delete(on: db)
    }

    /// Versions of all pictures the person may see.
    static func versions(for viewer: User, on db: any Database) async throws -> [UUID: String] {
        let all = Dictionary(uniqueKeysWithValues: try await UserAvatarVersion.query(on: db).all().map { (try $0.requireID(), $0.version) })
        let visible = try await visible(Set(all.keys), to: viewer, on: db)
        return all.filter { visible.contains($0.key) }
    }

    /// Which of these people's pictures the viewer may see: the own one, those of accepted co-members of a team,
    /// of people with access to a shared project, and every picture for administrators.
    static func visible(_ owners: Set<UUID>, to viewer: User, on db: any Database) async throws -> Set<UUID> {
        if viewer.isAdmin { return owners }
        let uid = try viewer.requireID()
        var result = owners.intersection([uid])
        var open = owners.subtracting(result)
        guard !open.isEmpty else { return result }
        let teamIDs = try await SharingAccess(user: viewer, db: db).memberships().map(\.teamID)
        if !teamIDs.isEmpty {
            let mates = try await TeamMembership.query(on: db).filter(\.$teamID ~~ teamIDs).filter(\.$accepted == true)
                .filter(\.$userID ~~ open).all().map(\.userID)
            result.formUnion(mates)
            open.subtract(mates)
        }
        guard !open.isEmpty else { return result }
        let mine = Set(try await ProjectAccess(user: viewer, db: db).visibleProjects().compactMap(\.id))
        result.formUnion(try await sharing(open, projects: mine, on: db))
        return result
    }

    /// Those of `owners` who can read at least one of `projects`.
    static func sharing(_ owners: Set<UUID>, projects: Set<UUID>, on db: any Database) async throws -> Set<UUID> {
        guard !owners.isEmpty, !projects.isEmpty else { return [] }
        var result = Set<UUID>()
        // One bounded snapshot per person with a picture, not one check per project.
        for user in try await User.query(on: db).filter(\.$id ~~ owners).all() {
            let (snapshot, ordered) = try await SharingAccess(user: user, db: db).snapshot()
            for project in ordered where projects.contains(try project.requireID()) {
                if try snapshot.visibility(project).role != nil { result.insert(try user.requireID()); break }
            }
        }
        return result
    }
}
