import Fluent
import Vapor

/// Card E0BAE513 / 5E80AD8D: pending deletion requests of one connection and kind, made close in time (gap at most
/// `window`), are one entry for the person, whatever the card.
/// Computed on read, so requests made one by one (before or without `delete_attachments`) are bundled as well. Each
/// request keeps its own row, rights check and result.
struct DeletionBundleDTO: Content {
    /// `attachmentID`/`mediaType` only for attachments, so the clients can show what would be deleted.
    struct Item: Content { let id: UUID; let name: String; let createdAt: Date?; let attachmentID: UUID?; let mediaType: String?; let taskID: UUID; let taskTitle: String }
    let key: String
    let tool: String
    let projectID: UUID
    let projectName: String
    let taskID: UUID
    let taskTitle: String
    /// How many cards the entries belong to (card 5E80AD8D: one bundle across cards); `taskID`/`taskTitle` name the newest.
    let taskCount: Int
    let agentLabel: String?
    /// The reason(s) the agent gave; nil for single requests without one.
    let reason: String?
    let count: Int
    let createdAt: Date?
    let expiresAt: Date
    let items: [Item]
}

enum DeletionBundles {
    /// Two requests of one connection and kind belong together while the gap between neighbours is at most this long.
    static let window: TimeInterval = 10 * 60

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

        // `all` is newest first; a gap above `window` to the previous request of the same connection and kind opens a new bundle.
        var groups: [String: [(request: ActionRequest, taskID: UUID, name: String)]] = [:]
        var order: [String] = []
        var open: [String: (key: String, last: Date)] = [:]
        for r in all {
            guard let id = target(r), let hit = found[id] else { continue }
            let base = "\(r.grantID?.uuidString ?? "-")|\(r.tool)", at = r.createdAt ?? now
            let key: String
            if let o = open[base], o.last.timeIntervalSince(at) <= window { key = o.key } else { key = "\(base)|\(r.id?.uuidString ?? "")" }
            open[base] = (key, at)
            if groups[key] == nil { order.append(key) }
            groups[key, default: []].append((r, hit.taskID, hit.name))
        }

        let access = ProjectAccess(user: user, db: db)
        var bundles: [DeletionBundleDTO] = []
        var bundled = Set<UUID>()
        var tasks: [UUID: (task: TodoTask, project: Project)?] = [:]
        func reach(_ id: UUID) async -> (task: TodoTask, project: Project)? {
            if let known = tasks[id] { return known }
            var found: (task: TodoTask, project: Project)?
            if let task = try? await access.task(id), let project = try? await access.project(task.projectID) { found = (task, project) }
            tasks[id] = .some(found)
            return found
        }
        for key in order {
            // Entries on cards that are no longer readable stay single (confirming them reports why).
            var rows: [(request: ActionRequest, taskID: UUID, name: String)] = []
            for row in groups[key] ?? [] where await reach(row.taskID) != nil { rows.append(row) }
            guard rows.count > 1, let first = rows.first, let lead = await reach(first.taskID) else { continue }
            let reasons = rows.compactMap { $0.request.args["reason"] }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
            var items: [DeletionBundleDTO.Item] = []
            for r in rows {
                let t = target(r.request)
                items.append(DeletionBundleDTO.Item(id: try r.request.requireID(), name: r.name, createdAt: r.request.createdAt,
                                                    attachmentID: t.flatMap { media[$0] == nil ? nil : $0 }, mediaType: t.flatMap { media[$0] },
                                                    taskID: r.taskID, taskTitle: await reach(r.taskID)?.task.title ?? ""))
            }
            let cards = Set(rows.map(\.taskID)).count
            var projectNames: [String] = []
            for r in rows { if let n = await reach(r.taskID)?.project.name, !projectNames.contains(n) { projectNames.append(n) } }
            bundled.formUnion(items.map(\.id))
            bundles.append(DeletionBundleDTO(
                key: key, tool: first.request.tool, projectID: lead.task.projectID, projectName: projectNames.joined(separator: ", "),
                taskID: first.taskID, taskTitle: lead.task.title, taskCount: cards, agentLabel: first.request.agentLabel,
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
