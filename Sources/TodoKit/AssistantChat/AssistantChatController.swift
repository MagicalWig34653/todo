import Fluent
import Vapor

struct AssistantRequestedDTO: Content { let requested: Bool }

struct AssistantAdminAccount: Content {
    let userID: UUID
    let name: String
}

struct AssistantAdminRequest: Content {
    let id: UUID
    let userID: UUID
    let name: String
    let createdAt: Date?
}

/// A runner of the signed-in administrator that can answer the assistant; `shared` = released for the whole list.
struct AssistantAdminRunner: Content {
    let deviceID: UUID
    let name: String
    let online: Bool
    let shared: Bool
}

struct AssistantAdminOverview: Content {
    let accounts: [AssistantAdminAccount]
    let requests: [AssistantAdminRequest]
    let runners: [AssistantAdminRunner]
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
        me.put("route", use: chooseRoute)
        me.post("access-requests", use: requestAccess)
        me.get("conversations", use: conversations)
        me.get("conversations", ":id", use: conversation)
        me.delete("conversations", ":id", use: deleteConversation)
        me.post("messages", use: ask)
        me.post("messages", ":id", "withdraw", use: withdraw)
        me.post("messages", ":id", "retry", use: retry)
        me.post("messages", ":id", "action", "send", use: sendAction)
        me.post("messages", ":id", "action", "target", use: retargetAction)
        me.post("messages", ":id", "action", "discard", use: discardAction)
        me.post("messages", ":id", "action", "withdraw", use: withdrawAction)

        let admin = v1.grouped("admin", "assistant-access")
        admin.get(use: overview)
        admin.put("accounts", ":id", use: grant)
        admin.delete("accounts", ":id", use: revoke)
        admin.post("requests", ":id", "decide", use: decide)
        admin.put("runners", ":id", use: release)
        admin.delete("runners", ":id", use: unrelease)

        let api = v1.grouped("admin", "assistant", "api-accounts")
        api.get(use: apiAccounts)
        api.put(":id", use: allowAPI)
        api.delete(":id", use: denyAPI)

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

    @Sendable func status(_ req: Request) async throws -> AssistantStatusDTO {
        try await service(req).status(pushEnabled: req.application.apnsSender != nil,
                                      projectID: req.query[UUID.self, at: "projectID"], app: req.application)
    }

    @Sendable func requestAccess(_ req: Request) async throws -> AssistantRequestedDTO {
        try await service(req).requestAccess()
        return AssistantRequestedDTO(requested: true)
    }

    @Sendable func conversations(_ req: Request) async throws -> [AssistantConversationSummary] { try await service(req).conversations() }

    @Sendable func conversation(_ req: Request) async throws -> AssistantConversationDetail {
        let service = try await service(req)
        let detail = try await service.conversation(id(req))
        try await AssistantRoute.resume(userID: service.user.requireID(), app: req.application)
        return detail
    }

    @Sendable func deleteConversation(_ req: Request) async throws -> HTTPStatus {
        try await service(req).deleteConversation(id(req))
        return .noContent
    }

    @Sendable func ask(_ req: Request) async throws -> Response {
        let service = try await service(req)
        let answer = try await service.ask(decode(AssistantAskBody.self, req), app: req.application)
        let response = try await answer.encodeResponse(for: req)
        response.status = .created
        return response
    }

    @Sendable func withdraw(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).withdraw(id(req)) }

    @Sendable func retry(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).retry(id(req), app: req.application) }

    @Sendable func sendAction(_ req: Request) async throws -> AssistantMessageDTO {
        let body = req.body.data == nil ? nil : try decode(AssistantActionSendBody.self, req)
        let sent = try await service(req).sendAction(id(req), text: body?.text)
        // ADR 0049: a comment is answered like any other; an order belongs to the brain and is never answered by the server.
        if sent.kind == "comment", let comment = sent.newComment { await ChatAssistant.schedule(commentID: comment, app: req.application) }
        return sent.message
    }

    @Sendable func retargetAction(_ req: Request) async throws -> AssistantMessageDTO {
        try await service(req).retargetAction(id(req), taskID: decode(AssistantActionTargetBody.self, req).taskID)
    }

    @Sendable func discardAction(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).discardAction(id(req)) }

    @Sendable func withdrawAction(_ req: Request) async throws -> AssistantMessageDTO { try await service(req).withdrawAction(id(req)) }

    @Sendable func chooseRoute(_ req: Request) async throws -> AssistantRouteBody {
        let service = try await service(req)
        try await service.requireAvailable()
        let route = try AssistantRouteName.valid(decode(AssistantRouteBody.self, req).route)
        try await AssistantRoute.store(route, of: service.user.requireID(), on: req.db)
        return AssistantRouteBody(route: route)
    }

    // MARK: Administration

    @Sendable func apiAccounts(_ req: Request) async throws -> AssistantAPIAccounts {
        _ = try await req.requireAdmin()
        return AssistantAPIAccounts(userIDs: try await AssistantAPIAccess.query(on: req.db).all(\.$userID))
    }

    @Sendable func allowAPI(_ req: Request) async throws -> HTTPStatus {
        _ = try await req.requireAdmin()
        let userID = try id(req)
        guard try await User.find(userID, on: req.db) != nil else { throw Abort(.notFound) }
        try await req.db.transaction { tx in
            try await lockRow(table: User.schema, id: userID, on: tx)
            if try await AssistantAPIAccess.query(on: tx).filter(\.$userID == userID).count() == 0 { try await AssistantAPIAccess(userID: userID).save(on: tx) }
        }
        return .noContent
    }

    @Sendable func denyAPI(_ req: Request) async throws -> HTTPStatus {
        _ = try await req.requireAdmin()
        try await AssistantAPIAccess.query(on: req.db).filter(\.$userID == id(req)).delete()
        return .noContent
    }


    @Sendable func overview(_ req: Request) async throws -> AssistantAdminOverview {
        let me = try await req.requireAdmin().requireID()
        let db = req.db
        let shared = Set(try await AssistantSharedRunner.query(on: db).all(\.$deviceID))
        let fresh = Date().addingTimeInterval(-VoiceService.freshness)
        let runners = try await Self.ownRunners(me, on: db).map { device in
            let id = try device.requireID()
            return AssistantAdminRunner(deviceID: id, name: device.label, online: (device.lastSeenAt ?? .distantPast) >= fresh,
                                        shared: shared.contains(id))
        }
        let ids = try await AssistantAccess.query(on: db).all(\.$userID)
        let requests = try await AssistantAccessRequest.query(on: db).filter(\.$decidedAt == nil).sort(\.$createdAt).sort(\.$id).all()
        let names = try await displayNames(ids + requests.map(\.userID), on: db)
        let accounts = ids.map { AssistantAdminAccount(userID: $0, name: names[$0] ?? "") }
            .sorted { ($0.name.lowercased(), $0.userID.uuidString) < ($1.name.lowercased(), $1.userID.uuidString) }
        return AssistantAdminOverview(
            accounts: accounts,
            requests: try requests.map { AssistantAdminRequest(id: try $0.requireID(), userID: $0.userID, name: names[$0.userID] ?? "", createdAt: $0.createdAt) },
            runners: runners)
    }

    private static func ownRunners(_ userID: UUID, on db: any Database) async throws -> [RunnerDevice] {
        try await RunnerDevice.query(on: db).filter(\.$ownerID == userID).filter(\.$revokedAt == nil).sort(\.$label).sort(\.$id).all()
            .filter { $0.tokenHash != nil && $0.effectiveCapabilities.contains(VoiceCapabilities.assistant) }
    }

    /// §10.6: an administrator on the list releases one of their own runners for everybody on the list.
    @Sendable func release(_ req: Request) async throws -> AssistantAdminRunner {
        let admin = try await req.requireAdmin()
        guard try await AssistantChatService.isAvailable(admin, db: req.db) else { throw Abort(.forbidden, reason: "assistant_not_available") }
        let deviceID = try id(req)
        guard let device = try await Self.ownRunners(admin.requireID(), on: req.db).first(where: { $0.id == deviceID }) else { throw Abort(.notFound) }
        if try await AssistantSharedRunner.query(on: req.db).filter(\.$deviceID == deviceID).count() == 0 {
            try await AssistantSharedRunner(deviceID: deviceID).save(on: req.db)
        }
        return AssistantAdminRunner(deviceID: deviceID, name: device.label,
                                    online: (device.lastSeenAt ?? .distantPast) >= Date().addingTimeInterval(-VoiceService.freshness), shared: true)
    }

    @Sendable func unrelease(_ req: Request) async throws -> HTTPStatus {
        let me = try await req.requireAdmin().requireID()
        let deviceID = try id(req)
        guard try await RunnerDevice.query(on: req.db).filter(\.$id == deviceID).filter(\.$ownerID == me).count() > 0 else { throw Abort(.notFound) }
        try await AssistantSharedRunner.query(on: req.db).filter(\.$deviceID == deviceID).delete()
        return .noContent
    }

    /// Adds the account to the list (idempotent) and settles its open request.
    @Sendable func grant(_ req: Request) async throws -> AssistantAdminAccount {
        _ = try await req.requireAdmin()
        let userID = try id(req)
        guard let target = try await User.find(userID, on: req.db) else { throw Abort(.notFound) }
        try await Self.allow(userID, on: req.db)
        return AssistantAdminAccount(userID: userID, name: target.displayName)
    }

    private static func allow(_ userID: UUID, on db: any Database) async throws {
        try await db.transaction { tx in
            try await lockRow(table: User.schema, id: userID, on: tx)
            if try await AssistantAccess.query(on: tx).filter(\.$userID == userID).count() == 0 { try await AssistantAccess(userID: userID).save(on: tx) }
            if let request = try await AssistantAccessRequest.query(on: tx).filter(\.$userID == userID).first(), request.approved != true {
                request.approved = true
                request.decidedAt = Date()
                try await request.save(on: tx)
            }
        }
    }

    @Sendable func revoke(_ req: Request) async throws -> HTTPStatus {
        _ = try await req.requireAdmin()
        let userID = try id(req)
        try await AssistantAccess.query(on: req.db).filter(\.$userID == userID).delete()
        // Taken off the list: the person may ask again.
        try await AssistantAccessRequest.query(on: req.db).filter(\.$userID == userID).delete()
        return .noContent
    }

    @Sendable func decide(_ req: Request) async throws -> AssistantDecision {
        _ = try await req.requireAdmin()
        let body = try decode(AssistantDecideBody.self, req)
        guard let request = try await AssistantAccessRequest.find(id(req), on: req.db), request.decidedAt == nil else { throw Abort(.notFound) }
        let userID = request.userID
        if body.approve {
            try await Self.allow(userID, on: req.db)
        } else {
            request.approved = false
            request.decidedAt = Date()
            try await request.save(on: req.db)
        }
        return AssistantDecision(approved: body.approve, userID: userID)
    }

    // MARK: Runner

    private func device(_ req: Request) async throws -> RunnerDevice { try await RunnerDevice.authenticated(req) }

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
