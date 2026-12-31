import Fluent
import Vapor

/// What must not outlive a session or a credential: the push registrations of a phone and open pairing codes.

/// A push registration belongs to the session that made it and is only reached while that session lives.
/// Rows from before sessions were recorded have none; they stay reachable until a session is ended from elsewhere.
protocol SessionBoundDevice: Model where IDValue == UUID {
    var userID: UUID { get }
    var sessionID: UUID? { get }
    var revokedAt: Date? { get set }
    static var userIDPath: KeyPath<Self, FieldProperty<Self, UUID>> { get }
    static var revokedAtPath: KeyPath<Self, OptionalFieldProperty<Self, Date>> { get }
}

extension PushDevice: SessionBoundDevice {
    static var userIDPath: KeyPath<PushDevice, FieldProperty<PushDevice, UUID>> { \.$userID }
    static var revokedAtPath: KeyPath<PushDevice, OptionalFieldProperty<PushDevice, Date>> { \.$revokedAt }
}

extension VoIPDevice: SessionBoundDevice {
    static var userIDPath: KeyPath<VoIPDevice, FieldProperty<VoIPDevice, UUID>> { \.$userID }
    static var revokedAtPath: KeyPath<VoIPDevice, OptionalFieldProperty<VoIPDevice, Date>> { \.$revokedAt }
}

extension SessionBoundDevice {
    private static func unrevoked(of userID: UUID, on db: any Database) async throws -> [Self] {
        try await query(on: db).filter(userIDPath == userID).filter(revokedAtPath == nil).all()
    }

    /// The devices a notification or call may go to. Every send must take its devices from here.
    static func reachable(of userID: UUID, on db: any Database) async throws -> [Self] {
        let live = Set(try await UserSession.query(on: db).filter(\.$user.$id == userID).filter(\.$expiresAt > Date()).all()
            .map { try $0.requireID() })
        return try await unrevoked(of: userID, on: db)
            .filter { device in device.sessionID.map(live.contains) ?? true }
            .sorted { ($0.id?.uuidString ?? "") < ($1.id?.uuidString ?? "") }
    }

    /// The app registers again on its next start, so a signed-in phone comes back on its own.
    static func revokeUnrecorded(of userID: UUID, on db: any Database) async throws {
        for var device in try await unrevoked(of: userID, on: db) where device.sessionID == nil {
            device.revokedAt = Date()
            try await device.save(on: db)
        }
    }
}

enum SessionLeftovers {
    /// Call whenever a session is ended from somewhere else than the device that holds it.
    static func silenceUnrecordedDevices(of userID: UUID, on db: any Database) async throws {
        try await PushDevice.revokeUnrecorded(of: userID, on: db)
        try await VoIPDevice.revokeUnrecorded(of: userID, on: db)
    }

    /// Expires every unused pairing code of the account. Run inside the transaction that holds the account lock; the
    /// device row lock is the one `pair` takes, so a code is either redeemed before or refused afterwards.
    static func voidPairingCodes(of userID: UUID, on db: any Database) async throws {
        let unpaired = try await RunnerDevice.query(on: db).filter(\.$ownerID == userID).filter(\.$tokenHash == nil).all()
        for id in try unpaired.map({ try $0.requireID() }).sorted(by: { $0.uuidString < $1.uuidString }) {
            try await lockRow(table: RunnerDevice.schema, id: id, on: db)
            try await RunnerPairing.query(on: db).filter(\.$deviceID == id).filter(\.$usedAt == nil)
                .set(\.$expiresAt, to: Date()).update()
        }
    }
}

struct AddPushDeviceSession: AsyncMigration {
    func prepare(on db: any Database) async throws {
        for schema in [PushDevice.schema, VoIPDevice.schema] {
            try await db.schema(schema).field("session_id", .uuid).update()
        }
    }
    func revert(on db: any Database) async throws {
        for schema in [PushDevice.schema, VoIPDevice.schema] {
            try await db.schema(schema).deleteField("session_id").update()
        }
    }
}
