import Vapor

struct DecisionStackController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        routes.grouped("v1").get("decision-stack", use: list)
    }

    @Sendable func list(_ req: Request) async throws -> DecisionStackResponse {
        let user = try await req.requireUser()
        var projectID: UUID?
        if let raw = req.query[String.self, at: "projectID"] {
            guard let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_projectID") }
            projectID = id
        }
        return try await DecisionStackService(user: user, db: req.db).stack(projectID: projectID)
    }
}
