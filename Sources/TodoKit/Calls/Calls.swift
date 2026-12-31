import Fluent
import Vapor

// Telefon T3, server part (card 385ECBD5, contracts/calls.yaml): the brain rings the person's iPhone over PushKit (CallKit on
// the device) and every call ends up in a call log (answered, declined, missed).

// MARK: - Models

/// A PushKit token. Kept apart from `PushDevice` on purpose: alert pushes must never reach a VoIP token (Apple answers
/// `DeviceTokenNotForTopic`) and a VoIP push must never reach an alert token. Like `PushDevice`, the token is never returned.
final class VoIPDevice: Model, @unchecked Sendable {
    static let schema = "voip_devices"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "token") var token: String
    @Field(key: "token_hash") var tokenHash: String
    /// `sandbox` | `production`
    @Field(key: "environment") var environment: String
    /// App bundle ID; the push goes to topic `<bundle_id>.voip`.
    @Field(key: "bundle_id") var bundleID: String
    @OptionalField(key: "app_version") var appVersion: String?
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    @Field(key: "last_seen_at") var lastSeenAt: Date
    @OptionalField(key: "revoked_at") var revokedAt: Date?
    /// The session that registered the token.
    @OptionalField(key: "session_id") var sessionID: UUID?
    init() {}
}

/// One incoming call for the account `callee_id` (the call log).
final class Call: Model, @unchecked Sendable {
    static let schema = "calls"
    @ID(key: .id) var id: UUID?
    @Field(key: "callee_id") var calleeID: UUID
    /// Shown by CallKit as the caller, e.g. "Brain".
    @Field(key: "caller_name") var callerName: String
    /// Why the brain calls; filtered, single line. Never sent over APNs.
    @OptionalField(key: "reason") var reason: String?
    /// `ringing` | `answered` | `declined` | `missed`
    @Field(key: "status") var status: String
    @Field(key: "started_at") var startedAt: Date
    /// When the call left `ringing`.
    @OptionalField(key: "outcome_at") var outcomeAt: Date?
    /// VoIP devices APNs accepted the push for.
    @Field(key: "delivered_devices") var deliveredDevices: Int
    init() {}
}

struct CreateCallSchema: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(VoIPDevice.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("token", .string, .required).field("token_hash", .string, .required)
            .field("environment", .string, .required).field("bundle_id", .string, .required).field("app_version", .string)
            .field("created_at", .datetime).field("last_seen_at", .datetime, .required).field("revoked_at", .datetime)
            .unique(on: "token_hash").create()
        try await db.schema(Call.schema).id()
            .field("callee_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("caller_name", .string, .required).field("reason", .string).field("status", .string, .required)
            .field("started_at", .datetime, .required).field("outcome_at", .datetime)
            .field("delivered_devices", .int, .required)
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(Call.schema).delete()
        try await db.schema(VoIPDevice.schema).delete()
    }
}

// MARK: - DTOs

struct VoIPDeviceDTO: Content, Equatable {
    let id: UUID
    let environment: String
    let bundleId: String
    let appVersion: String?
    let createdAt: Date?
    let lastSeenAt: Date
    init(_ d: VoIPDevice) throws {
        id = try d.requireID(); environment = d.environment; bundleId = d.bundleID; appVersion = d.appVersion
        createdAt = d.createdAt; lastSeenAt = d.lastSeenAt
    }
}

struct RegisterVoIPDeviceRequest: Content {
    var token: String
    var environment: String?
    var bundleId: String
    var appVersion: String?
}

struct CallDTO: Content, Equatable {
    let id: UUID
    let status: String
    let callerName: String
    let reason: String?
    let startedAt: Date
    let outcomeAt: Date?
    let deliveredDevices: Int
    init(_ c: Call) throws {
        id = try c.requireID(); status = c.status; callerName = c.callerName; reason = c.reason
        startedAt = c.startedAt; outcomeAt = c.outcomeAt; deliveredDevices = c.deliveredDevices
    }
}

struct CallListDTO: Content, Equatable { let items: [CallDTO] }

struct StartCallRequest: Content {
    var reason: String?
    var callerName: String?
}

struct CallOutcomeRequest: Content { var status: String }

/// What the app receives over PushKit: only the id and the caller name CallKit shows; the reason is read with the session.
struct VoIPCallPayload: Codable, Equatable { let callID: UUID; let callerName: String }

// MARK: - Quiet hours

/// Lino 3.12. (card 18C85554): the brain never calls during the night's rest. These are the defaults, 22:00 to 07:00 Berlin
/// wall-clock time (docs/ENTSCHEIDUNGEN.md); each account can set its own window (`CallSettings`). Start inclusive, end
/// exclusive, in minutes after midnight.
struct QuietHours: Sendable {
    var startMinute = 22 * 60
    var endMinute = 7 * 60
    var timeZone = TimeZone(identifier: "Europe/Berlin")!
    /// Tests pin the clock; production reads the system time.
    var now: @Sendable () -> Date = { Date() }

    func contains(_ date: Date) -> Bool {
        var calendar = Calendar(identifier: .gregorian); calendar.timeZone = timeZone
        let time = calendar.dateComponents([.hour, .minute], from: date)
        let minute = time.hour! * 60 + time.minute!
        return startMinute > endMinute ? (minute >= startMinute || minute < endMinute) : (minute >= startMinute && minute < endMinute)
    }

    var isActive: Bool { contains(now()) }
}

extension Application {
    private struct CallQuietHoursKey: StorageKey { typealias Value = QuietHours }
    var callQuietHours: QuietHours {
        get { storage[CallQuietHoursKey.self] ?? QuietHours() }
        set { storage[CallQuietHoursKey.self] = newValue }
    }
}

// MARK: - Service

/// Shared by REST and MCP. An account rings only its own devices: each person's brain (connection) calls that person
/// (card 18C85554 "Weg pro Nutzer"); calling other accounts is not part of this step.
struct CallService: Sendable {
    /// Without an answer within this time a ringing call counts as missed.
    static let ringTimeout: TimeInterval = 45
    static let maxReason = 200
    static let maxCallerName = 60
    static let defaultCallerName = "Todolino"
    static let outcomes: Set<String> = ["answered", "declined", "missed"]
    static let statuses: Set<String> = outcomes.union(["ringing"])

    let user: User
    let db: any Database
    let settings: APNsConfig
    let sender: APNsSender?
    let quietHours: QuietHours
    let speech: SpeechConfig

    // MARK: VoIP devices

    func register(_ body: RegisterVoIPDeviceRequest, sessionID: UUID?) async throws -> (device: VoIPDevice, created: Bool) {
        let token = try PushService.normalizedToken(body.token)
        let env = body.environment ?? settings.environment.rawValue
        guard APNsEnvironment(rawValue: env) != nil else { throw Abort(.badRequest, reason: "invalid_environment") }
        let bundle = try PushService.bundleID(body.bundleId, settings: settings)
        let version = try PushService.short(body.appVersion, max: 40, reason: "invalid_app_version")
        let userID = try user.requireID(), now = Date(), digest = PushService.hash(token)
        let existing = try await VoIPDevice.query(on: db).filter(\.$tokenHash == digest).first()
        let device = existing ?? VoIPDevice()
        // A token that moves to another account (new sign-in on the same phone) is reassigned.
        device.userID = userID; device.token = token; device.tokenHash = digest; device.environment = env
        device.bundleID = bundle; device.appVersion = version; device.lastSeenAt = now; device.revokedAt = nil
        device.sessionID = sessionID
        do { try await device.save(on: db) } catch {
            guard existing == nil, let winner = try await VoIPDevice.query(on: db).filter(\.$tokenHash == digest).first() else { throw error }
            winner.userID = userID; winner.lastSeenAt = now; winner.revokedAt = nil; winner.sessionID = sessionID
            try await winner.save(on: db)
            return (winner, false)
        }
        // Same cap as alert devices: stale tokens of reinstalled apps are revoked, least recently seen first.
        let active = try await devices().sorted { $0.lastSeenAt > $1.lastSeenAt }
        for old in active.dropFirst(PushService.maxActiveDevices) where old.id != device.id {
            old.revokedAt = now; try await old.save(on: db)
        }
        return (device, existing == nil)
    }

    func devices() async throws -> [VoIPDevice] {
        try await VoIPDevice.reachable(of: user.requireID(), on: db)
            .sorted { ($0.createdAt ?? .distantPast) < ($1.createdAt ?? .distantPast) }
    }

    func revoke(_ id: UUID) async throws {
        guard let d = try await VoIPDevice.find(id, on: db), d.userID == (try user.requireID()), d.revokedAt == nil else { throw Abort(.notFound) }
        d.revokedAt = Date(); try await d.save(on: db)
    }

    // MARK: Calls

    /// Records the call and rings every active VoIP device of the account once (no retry: a late ring is useless).
    /// Nothing delivered (no device, push off, all tokens rejected) = `missed` at once, so the caller falls back to text.
    /// During quiet hours nothing rings and nothing is logged (409 `quiet_hours`): the caller writes text instead. The same
    /// holds when the person could not start the conversation at all (409 `voice_unavailable`).
    func start(_ body: StartCallRequest) async throws -> Call {
        let reason = try LiveSessionService.clean(body.reason, max: Self.maxReason, reason: "invalid_reason").map(Self.flat)
        let name = try LiveSessionService.clean(body.callerName, max: Self.maxCallerName, reason: "invalid_caller_name").map(Self.flat)
        let night = try await CallSettings.quietHours(userID: user.requireID(), base: quietHours, on: db)
        guard !night.isActive else { throw Abort(.conflict, reason: "quiet_hours") }
        do { try await ConversationService.requireAvailable(user, config: speech, db: db) }
        catch is ConversationService.NotAllowed { throw Abort(.conflict, reason: "voice_unavailable") }
        catch is ConversationService.NoRoute { throw Abort(.conflict, reason: "voice_unavailable") }
        let userID = try user.requireID(), now = Date()
        let call = Call()
        call.calleeID = userID; call.callerName = name ?? Self.defaultCallerName; call.reason = reason
        call.status = "ringing"; call.startedAt = now; call.deliveredDevices = 0
        // Check and insert under the account's row lock, so two concurrent starts cannot both ring (MariaDB; SQLite
        // serialises writers). The push itself runs after the commit: no network call inside the transaction.
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: userID, on: tx)
            try await expire(now: now, on: tx)
            if try await Call.query(on: tx).filter(\.$calleeID == userID).filter(\.$status == "ringing").count() > 0 {
                throw Abort(.conflict, reason: "call_in_progress")
            }
            try await call.save(on: tx)
        }

        var delivered = 0
        if let sender, settings.enabled {
            let payload = try JSONEncoder().encode(VoIPCallPayload(callID: try call.requireID(), callerName: call.callerName))
            for device in try await devices() {
                switch await sender.sendVoIP(to: device, payload: payload) {
                case .delivered: delivered += 1
                case .revoke: device.revokedAt = Date(); try await device.save(on: db)
                case .retry, .permanent: break
                }
            }
        }
        call.deliveredDevices = delivered
        if delivered == 0 { call.status = "missed"; call.outcomeAt = now }
        try await call.save(on: db)
        return call
    }

    func setOutcome(_ id: UUID, status: String) async throws -> Call {
        guard Self.outcomes.contains(status) else { throw Abort(.badRequest, reason: "invalid_status") }
        try await expire(now: Date())
        guard let call = try await Call.find(id, on: db), call.calleeID == (try user.requireID()) else { throw Abort(.notFound) }
        if call.status == status { return call }
        guard call.status == "ringing" else { throw Abort(.conflict, reason: "call_not_ringing") }
        call.status = status; call.outcomeAt = Date()
        try await call.save(on: db)
        return call
    }

    func get(_ id: UUID) async throws -> Call {
        try await expire(now: Date())
        guard let call = try await Call.find(id, on: db), call.calleeID == (try user.requireID()) else { throw Abort(.notFound) }
        return call
    }

    func list(status: String?, limit: Int?) async throws -> [Call] {
        if let status, !Self.statuses.contains(status) { throw Abort(.badRequest, reason: "invalid_status") }
        let limit = min(max(limit ?? 50, 1), 200)
        try await expire(now: Date())
        var query = Call.query(on: db).filter(\.$calleeID == (try user.requireID()))
        if let status { query = query.filter(\.$status == status) }
        return try await query.sort(\.$startedAt, .descending).sort(\.$id, .descending).limit(limit).all()
    }

    /// Ringing calls past the timeout become missed (lazily, on every read or write of the log).
    private func expire(now: Date) async throws { try await expire(now: now, on: db) }

    private func expire(now: Date, on db: any Database) async throws {
        let stale = try await Call.query(on: db).filter(\.$calleeID == user.requireID()).filter(\.$status == "ringing")
            .filter(\.$startedAt < now.addingTimeInterval(-Self.ringTimeout)).all()
        for call in stale {
            call.status = "missed"; call.outcomeAt = call.startedAt.addingTimeInterval(Self.ringTimeout)
            try await call.save(on: db)
        }
    }

    private static func flat(_ text: String) -> String {
        SecretFilter.redact(text).text.split(whereSeparator: { $0.isNewline || $0.isWhitespace }).joined(separator: " ")
    }
}

// MARK: - REST

struct CallController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.post("push", "voip-devices", use: register)
        v1.get("push", "voip-devices", use: devices)
        v1.delete("push", "voip-devices", ":id", use: revoke)
        v1.post("calls", use: start)
        v1.get("calls", use: list)
        v1.get("calls", ":id", use: get)
        v1.post("calls", ":id", "outcome", use: outcome)
    }

    static func service(_ req: Request) async throws -> CallService {
        CallService(user: try await req.requireUser(), db: req.db, settings: req.application.settings.apns, sender: req.application.apnsSender,
                    quietHours: req.application.callQuietHours, speech: req.application.speechConfig)
    }

    @Sendable func register(_ req: Request) async throws -> Response {
        let (device, created) = try await Self.service(req).register(req.content.decode(RegisterVoIPDeviceRequest.self),
                                                                      sessionID: req.currentSessionID())
        return try await VoIPDeviceDTO(device).encodeResponse(status: created ? .created : .ok, for: req)
    }
    @Sendable func devices(_ req: Request) async throws -> [VoIPDeviceDTO] {
        try await Self.service(req).devices().map(VoIPDeviceDTO.init)
    }
    @Sendable func revoke(_ req: Request) async throws -> HTTPStatus {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        try await Self.service(req).revoke(id)
        return .noContent
    }
    @Sendable func start(_ req: Request) async throws -> Response {
        let service = try await Self.service(req)
        let body = req.body.data == nil ? StartCallRequest() : try req.content.decode(StartCallRequest.self)
        return try await CallDTO(service.start(body)).encodeResponse(status: .created, for: req)
    }
    @Sendable func list(_ req: Request) async throws -> CallListDTO {
        let service = try await Self.service(req)
        let calls = try await service.list(status: req.query[String.self, at: "status"], limit: req.query[Int.self, at: "limit"])
        return CallListDTO(items: try calls.map(CallDTO.init))
    }
    /// The push carries no reason; the app reads it here with the session after `didReceiveIncomingPush`.
    @Sendable func get(_ req: Request) async throws -> CallDTO {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.notFound) }
        return try CallDTO(await Self.service(req).get(id))
    }
    @Sendable func outcome(_ req: Request) async throws -> CallDTO {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        let service = try await Self.service(req)
        return try CallDTO(await service.setOutcome(id, status: req.content.decode(CallOutcomeRequest.self).status))
    }
}
