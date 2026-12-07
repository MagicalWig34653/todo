import Fluent
import Vapor

/// Chat tab endpoints. Contract: `contracts/chat.yaml`; decisions: ADR 0050.
struct ChatController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("projects", ":id", "chat", "threads", use: threads)
        v1.post("projects", ":id", "chat", "threads", ":key", "read", use: markRead)
        v1.get("projects", ":id", "chat", "prefs", use: prefs)
        v1.put("projects", ":id", "chat", "prefs", use: setPrefs)
        v1.get("projects", ":id", "chat", "role-request", use: roleRequest)
        v1.post("projects", ":id", "chat", "role-request", use: requestRole)
        v1.get("me", "role-requests", use: roleAsks)
        v1.delete("projects", ":id", "role-requests", ":userID", use: declineRoleAsk)
        v1.get("me", "chat", "unread", use: unread)
    }

    private func param(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }

    private func service(_ req: Request) async throws -> ChatService { ChatService(user: try await req.requireUser(), db: req.db) }

    @Sendable func threads(_ req: Request) async throws -> ChatThreads {
        try await service(req).threads(param(req), unreadOnly: req.query[Bool.self, at: "unreadOnly"] ?? false)
    }

    @Sendable func markRead(_ req: Request) async throws -> HTTPStatus {
        guard let key = req.parameters.get("key") else { throw Abort(.badRequest) }
        try await service(req).markRead(param(req), key: key)
        return .noContent
    }

    @Sendable func prefs(_ req: Request) async throws -> ChatPrefsDTO { try await service(req).prefs(param(req)) }

    @Sendable func setPrefs(_ req: Request) async throws -> ChatPrefsDTO {
        let body: ChatPrefsPatch
        do { body = try req.content.decode(ChatPrefsPatch.self) } catch { throw Abort(.badRequest, reason: "invalid_chat_prefs") }
        return try await service(req).setPrefs(param(req), body)
    }

    @Sendable func roleRequest(_ req: Request) async throws -> RoleRequestDTO { try await service(req).roleRequest(param(req)) }

    @Sendable func requestRole(_ req: Request) async throws -> RoleRequestDTO {
        let body: RoleRequestBody
        do { body = try req.content.decode(RoleRequestBody.self) } catch { throw Abort(.badRequest, reason: "invalid_role_request") }
        return try await service(req).requestRole(param(req), role: body.role)
    }

    @Sendable func roleAsks(_ req: Request) async throws -> [RoleAskDTO] { try await service(req).roleAsksForMe() }

    @Sendable func declineRoleAsk(_ req: Request) async throws -> HTTPStatus {
        guard let uid = req.parameters.get("userID", as: UUID.self) else { throw Abort(.badRequest) }
        try await service(req).declineRoleAsk(param(req), userID: uid)
        return .noContent
    }

    @Sendable func unread(_ req: Request) async throws -> ChatUnread { try await service(req).unread() }
}
