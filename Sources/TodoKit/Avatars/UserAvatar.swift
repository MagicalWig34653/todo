import Fluent
import Foundation

/// The profile picture of a person (card B03E21B4): one small JPEG per account. `version` is derived from the bytes,
/// so clients can cache the picture until the version in `GET /v1/avatars` changes.
final class UserAvatar: Model, @unchecked Sendable {
    static let schema = "user_avatars"
    /// The user id.
    @ID(custom: "user_id", generatedBy: .user) var id: UUID?
    @Field(key: "bytes") var bytes: Data
    @Field(key: "version") var version: String
    init() {}
    init(userID: UUID, bytes: Data, version: String) { self.id = userID; self.bytes = bytes; self.version = version }
}

/// Reads versions without loading the picture bytes.
final class UserAvatarVersion: Model, @unchecked Sendable {
    static let schema = UserAvatar.schema
    @ID(custom: "user_id", generatedBy: .user) var id: UUID?
    @Field(key: "version") var version: String
    init() {}
}

struct CreateUserAvatars: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(UserAvatar.schema)
            .field("user_id", .uuid, .identifier(auto: false), .references(User.schema, "id", onDelete: .cascade))
            // LONGBLOB on MariaDB; SQLite treats it as BLOB.
            .field("bytes", .sql(unsafeRaw: "LONGBLOB"), .required)
            .field("version", .string, .required)
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(UserAvatar.schema).delete() }
}
