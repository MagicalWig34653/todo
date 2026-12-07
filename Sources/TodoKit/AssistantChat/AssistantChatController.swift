import Fluent
import Vapor

struct AssistantRequestedDTO: Content { let requested: Bool }

struct AssistantAdminAccount: Content {
    let userID: UUID
    let name: String
    let viaAdmin: Bool
}

struct AssistantAdminRequest: Content {
    let id: UUID
    let userID: UUID
    let name: String
    let createdAt: Date?
}

struct AssistantAdminOverview: Content {
    let accounts: [AssistantAdminAccount]
    let requests: [AssistantAdminRequest]
}

struct AssistantDecideBody: Content { let approve: Bool }
struct AssistantDecision: Content { let approved: Bool; let userID: UUID }

/// Assistant endpoints. Contract: `contracts/assistant-chat.yaml`; decision: ADR 0051. The person's routes need a session,
/// the runner's a device token; nothing here logs questions, answers or prompts.
struct AssistantChatController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        let me = v1.grouped("assistant")
        me.get("status", use: status)
        me.post("access-requests", use: requestAccess)
        me.get("conversations", use: conversations)
        me.get("conversations", ":id", use: conversation)
        me.delete("conversations", ":id", use: deleteConversation)
        me.post("messages", use: ask)
        me.post("messages", ":id", "withdraw", use: withdraw)
        me.post("messages", ":id", "retry", use: retry)

        let admin = v1.grouped("admin", "assistant-access")
        admin.get(use: overview)
        admin.put("accounts", ":id", use: grant)
        admin.delete("accounts", ":id", use: revoke)
        admin.post("requests", ":id", "decide", use: decide)

        let runner = v1.grouped("runner", "assistant")
        runner.post("claim", use: claim)
        runner.post("jobs", ":id", "heartbeat", use: jobHeartbeat)
        runner.post("jobs", ":id", "result", use: result)
    }

    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }

    private func service(_ req: Request) async throws -> AssistantChatService { AssistantChatService(user: try await req.requireUser(), db: req.db) }

    private func decode<T: Content>(_ type: T.Type, _ req: Request) throws -> T {
        do { return try req.content.decode(type) } catch { throw Abort(.badRequest, reason: "invalid_request") }
    }

    // MARK: Person

    @Sendable func status(_ req: Request) async throws -> AssistantStatusDTO { try await service(req).status() }

    @Sendable func requestAccess(_ req: Request) async throws -> AssistantRequestedDTO {
        try await service(req).requestAccess()
        return AssistantRequestedDTO(requested: true)
    }

    @Sendable func conversations(_ req: Request) async throws -> [AssistantConversationSummary] { try await service(req).conversations() }

    @Sendable func conversation(_ req: Request) async throws -> AssistantConversationDetail { try await service(req).conversation(id(req)) }

    @Sendable func deleteConversation(_ req: Request) async throws -> HTTPStatus {
        try await service(req).deleteConversation(id(req))
        return .noContent
    }

    @Sendable func ask(_ req: Request) async throws -> Response {
        let service = try await service(req)
        let answer = try await service.ask(decode(AssistantAskBody.self, req))
        let response = try await answer.encodeResponse(for: req)
        response.status = .created
        return response
    }

    @Sendable func withdraw(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).withdraw(id(req)) }

    @Sendable func retry(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).retry(id(req)) }

    // MARK: Administration

    @Sendable func overview(_ req: Request) async throws -> AssistantAdminOverview {
        _ = try await req.requireAdmin()
        let db = req.db
        let entries = try await AssistantAccess.query(on: db).all(\.$userID)
        let admins = try await User.query(on: db).filter(\.$isAdmin == true).all()
        let adminIDs = Set(try admins.map { try $0.requireID() })
        let requests = try await AssistantAccessRequest.query(on: db).sort(\.$createdAt).sort(\.$id).all()
        let ids = Array(Set(entries).union(adminIDs))
        let names = try await displayNames(ids + requests.map(\.userID), on: db)
        let accounts = ids.map { AssistantAdminAccount(userID: $0, name: names[$0] ?? "", viaAdmin: adminIDs.contains($0)) }
            .sorted { ($0.name.lowercased(), $0.userID.uuidString) < ($1.name.lowercased(), $1.userID.uuidString) }
        return AssistantAdminOverview(
            accounts: accounts,
            requests: try requests.map { AssistantAdminRequest(id: try $0.requireID(), userID: $0.userID, name: names[$0.userID] ?? "", createdAt: $0.createdAt) })
    }

    /// Adds the account to the list (idempotent) and settles its open request.
    @Sendable func grant(_ req: Request) async throws -> AssistantAdminAccount {
        _ = try await req.requireAdmin()
        let userID = try id(req)
        guard let target = try await User.find(userID, on: req.db) else { throw Abort(.notFound) }
        try await Self.allow(userID, on: req.db)
        return AssistantAdminAccount(userID: userID, name: target.displayName, viaAdmin: target.isAdmin)
    }

    private static func allow(_ userID: UUID, on db: any Database) async throws {
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: userID, on: tx)
            if try await AssistantAccess.query(on: tx).filter(\.$userID == userID).count() == 0 { try await AssistantAccess(userID: userID).save(on: tx) }
            try await AssistantAccessRequest.query(on: tx).filter(\.$userID == userID).delete()
        }
    }

    @Sendable func revoke(_ req: Request) async throws -> HTTPStatus {
        _ = try await req.requireAdmin()
        try await AssistantAccess.query(on: req.db).filter(\.$userID == id(req)).delete()
        return .noContent
    }

    @Sendable func decide(_ req: Request) async throws -> AssistantDecision {
        _ = try await req.requireAdmin()
        let body = try decode(AssistantDecideBody.self, req)
        guard let request = try await AssistantAccessRequest.find(id(req), on: req.db) else { throw Abort(.notFound) }
        let userID = request.userID
        if body.approve {
            try await Self.allow(userID, on: req.db)
        } else {
            try await request.delete(on: req.db)
        }
        return AssistantDecision(approved: body.approve, userID: userID)
    }

    // MARK: Runner

    /// Paired, not revoked device of an account that is not locked.
    private func device(_ req: Request) async throws -> RunnerDevice {
        guard let token = req.headers.bearerAuthorization?.token,
              let device = try await RunnerDevice.query(on: req.db).filter(\.$tokenHash == AuthSupport.hash(token)).first(),
              device.revokedAt == nil, let owner = try await User.find(device.ownerID, on: req.db), !owner.isLocked
        else { throw Abort(.unauthorized) }
        return device
    }

    /// 204 when there is nothing to claim.
    @Sendable func claim(_ req: Request) async throws -> Response {
        guard let job = try await AssistantQueue.claim(device: device(req), db: req.db) else { return Response(status: .noContent) }
        return try await job.encodeResponse(for: req)
    }

    @Sendable func jobHeartbeat(_ req: Request) async throws -> AssistantJobHeartbeatDTO {
        let device = try await device(req)
        struct Body: Content { let generation: Int }
        return try await AssistantQueue.heartbeat(device: device, id: id(req), generation: decode(Body.self, req).generation, db: req.db)
    }

    @Sendable func result(_ req: Request) async throws -> AssistantJobAck {
        let device = try await device(req)
        return try await AssistantQueue.result(device: device, id: id(req), body: decode(AssistantResultBody.self, req), db: req.db)
    }
}
