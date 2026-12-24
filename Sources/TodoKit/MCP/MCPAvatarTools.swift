import Fluent
import Vapor

/// Profile pictures for agents (card B03E21B4): same rules as REST, others additionally only within the projects
/// this connection was granted.
extension MCPController {
    static let avatarTools: [Tool] = [
        Tool(name: "get_profile_picture", scope: "account:read",
             description: "Read a profile picture as image content plus {userID, version}. Without userID your own. Another person only when you share a project granted to this connection. not_found when there is no picture or you may not see it. People only: agents and teams have none.",
             properties: ["userID": Schema.string("Account id of the person; omit for your own.", maxLength: 36)]),
        Tool(name: "set_profile_picture", scope: "account:write",
             description: "Set your own profile picture. data is a base64 JPEG, PNG or WebP of at most 5 MiB; send it already cropped to a square (other shapes are cut centred). The server stores at most 256x256 without metadata. SVG is refused. Returns {version}.",
             // Above the largest allowed picture, so that the size check answers with image_too_large.
             properties: ["data": Schema.string("Base64 of the image file.", maxLength: 7_200_000)],
             required: ["data"]),
        Tool(name: "remove_profile_picture", scope: "account:write",
             description: "Remove your own profile picture; your initials are shown again."),
    ]

    func callAvatar(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let userID = try user.requireID()
        switch name {
        case "get_profile_picture":
            let id = a["userID"].isNull ? userID : try uuid(a["userID"])
            if id != userID {
                var mine = Set<UUID>()
                for project in try await ProjectAccess(user: user, db: db).visibleProjects() {
                    let projectID = try project.requireID()
                    if grant.effectiveProjects.contains(projectID) { mine.insert(projectID) }
                }
                guard try await AvatarService.sharing([id], projects: mine, on: db).contains(id) else { throw Abort(.notFound) }
            }
            guard let row = try await UserAvatar.find(id, on: db) else { throw Abort(.notFound) }
            return .object(["userID": .string(id.uuidString), "version": .string(row.version), "data": .string(row.bytes.base64EncodedString())])
        case "set_profile_picture":
            guard let data = a["data"].string else { throw Abort(.badRequest, reason: "invalid_arguments") }
            return .object(["version": .string(try await AvatarService.store(base64: data, for: userID, on: db))])
        case "remove_profile_picture":
            try await AvatarService.remove(userID, on: db)
            return .object(["removed": .bool(true)])
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }

    /// Tool results are JSON text; a profile picture is an MCP image block followed by its JSON.
    static func content(of value: JSONValue, tool: String) throws -> [JSONValue] {
        var value = value
        var blocks: [JSONValue] = []
        if tool == "get_profile_picture", case .object(var fields) = value, let data = fields.removeValue(forKey: "data") {
            blocks.append(.object(["type": .string("image"), "data": data, "mimeType": .string("image/jpeg")]))
            value = .object(fields)
        }
        let text = String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
        return blocks + [.object(["type": .string("text"), "text": .string(text)])]
    }
}
