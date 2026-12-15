import Fluent
import Vapor

/// Card E0BAE513: pending deletion requests of one connection for the same card and kind are one entry for the person.
/// Computed on read, so requests made one by one (before or without `delete_attachments`) are bundled as well. Each
/// request keeps its own row, rights check and result.
struct DeletionBundleDTO: Content {
    /// `attachmentID`/`mediaType` only for attachments, so the clients can show what would be deleted.
    struct Item: Content { let id: UUID; let name: String; let createdAt: Date?; let attachmentID: UUID?; let mediaType: String? }
    let key: String
    let tool: String
    let projectID: UUID
    let projectName: String
    let taskID: UUID
    let taskTitle: String
    let agentLabel: String?
    /// The reason(s) the agent gave; nil for single requests without one.
    let reason: String?
    let count: Int
    let createdAt: Date?
    let expiresAt: Date
    let items: [Item]
}

enum DeletionBundles {
    /// Tool → the argument naming the deleted item.
    static let tools = ["delete_attachment": "attachmentID", "delete_comment": "commentID", "delete_criterion": "criterionID"]

    /// Every pending request of the account split into bundles (two or more) and the others, both newest first.
    /// A request whose target is gone or no longer readable stays single (confirming it reports why).
    static func split(user: User, on db: any Database) async throws -> (bundles: [DeletionBundleDTO], singles: [ActionRequest]) {
        let uid = try user.requireID(), now = Date()
        let all = try await ActionRequest.query(on: db).filter(\.$userID == uid).filter(\.$state == "pending").filter(\.$expiresAt > now)
            .sort(\.$createdAt, .descending).sort(\.$id).all()
        func target(_ r: ActionRequest) -> UUID? { tools[r.tool].flatMap { r.args[$0] }.flatMap(UUID.init(uuidString:)) }
        func targets(_ tool: String) -> [UUID] { all.filter { $0.tool == tool }.compactMap(target) }

        var found: [UUID: (taskID: UUID, name: String)] = [:]
        var media: [UUID: String] = [:]
        for a in try await Attachment.query(on: db).filter(\.$id ~~ targets("delete_attachment")).all() {
            if let id = a.id { found[id] = (a.taskID, a.filename); media[id] = a.mediaType }
        }
        for c in try await TaskComment.query(on: db).filter(\.$id ~~ targets("delete_comment")).all() {
            if let id = c.id { found[id] = (c.taskID, excerpt(c.body)) }
        }
        for c in try await AcceptanceCriterion.query(on: db).filter(\.$id ~~ targets("delete_criterion")).all() {
            if let id = c.id { found[id] = (c.taskID, excerpt(c.text)) }
        }

        var groups: [String: [(request: ActionRequest, taskID: UUID, name: String)]] = [:]
        var order: [String] = []
        for r in all {
            guard let id = target(r), let hit = found[id] else { continue }
            let key = "\(r.grantID?.uuidString ?? "-")|\(hit.taskID.uuidString)|\(r.tool)"
            if groups[key] == nil { order.append(key) }
            groups[key, default: []].append((r, hit.taskID, hit.name))
        }

        let access = ProjectAccess(user: user, db: db)
        var bundles: [DeletionBundleDTO] = []
        var bundled = Set<UUID>()
        for key in order {
            guard let rows = groups[key], rows.count > 1, let first = rows.first,
                  let task = try? await access.task(first.taskID), let project = try? await access.project(task.projectID) else { continue }
            let reasons = rows.compactMap { $0.request.args["reason"] }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            let items = try rows.map { DeletionBundleDTO.Item(id: try $0.request.requireID(), name: $0.name, createdAt: $0.request.createdAt,
                                                                       attachmentID: target($0.request).flatMap { media[$0] == nil ? nil : $0 },
                                                                       mediaType: target($0.request).flatMap { media[$0] }) }
            bundled.formUnion(items.map(\.id))
            bundles.append(DeletionBundleDTO(
                key: key, tool: first.request.tool, projectID: task.projectID, projectName: project.name,
                taskID: first.taskID, taskTitle: task.title, agentLabel: first.request.agentLabel,
                reason: reasons.isEmpty ? nil : reasons.joined(separator: "\n"), count: items.count,
                createdAt: first.request.createdAt, expiresAt: rows.map(\.request.expiresAt).min() ?? first.request.expiresAt, items: items))
        }
        return (bundles, all.filter { !bundled.contains($0.id ?? UUID()) })
    }

    /// The card a pending deletion request is about; nil when its target is gone.
    static func task(of r: ActionRequest, on db: any Database) async throws -> TodoTask? {
        guard let id = tools[r.tool].flatMap({ r.args[$0] }).flatMap(UUID.init(uuidString:)) else { return nil }
        let taskID: UUID? = switch r.tool {
        case "delete_attachment": try await Attachment.find(id, on: db)?.taskID
        case "delete_comment": try await TaskComment.find(id, on: db)?.taskID
        default: try await AcceptanceCriterion.find(id, on: db)?.taskID
        }
        guard let taskID else { return nil }
        return try await TodoTask.find(taskID, on: db)
    }

    /// What the badges count: a bundle is one entry.
    static func entryCount(user: User, on db: any Database) async throws -> Int {
        let parts = try await split(user: user, on: db)
        return parts.bundles.count + parts.singles.count
    }

    private static func excerpt(_ text: String) -> String {
        let line = text.split(whereSeparator: \.isNewline).joined(separator: " ")
        return line.count > 80 ? String(line.prefix(79)) + "…" : line
    }
}
