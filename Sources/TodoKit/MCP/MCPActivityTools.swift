import Fluent
import Vapor

/// Batch 4 (docs/MCP-PARITAET.md): comments, activity, attachments. Same domain code as REST
/// (`CommentService`, `ProjectCommentService`, `ActivityFeedService`, `AttachmentService`, `WorkflowService`).
extension MCPController {
    /// Raw bytes of an inline preview. base64 grows it by 4/3, so the answer stays below about 60 KB: MCP clients
    /// reject larger tool answers (a 168 KB answer was refused). There is no image scaler on the server (no ImageIO
    /// on Linux, no image dependency); bigger images are fetched with get_attachment_download.
    static let inlinePreviewBytes = 45_000

    static let activityTools: [Tool] = [
        Tool(name: "update_comment", scope: "comments:write",
             description: "Edit the text of one of your own agent messages on a task (not messages written by people). Needs the current comment version (see list_comments).",
             properties: ["taskID": Schema.uuid("Task id."), "commentID": Schema.uuid("Comment id."),
                          "version": Schema.integer("Current comment version.", min: 1),
                          "body": Schema.string("New message text (Markdown, up to 10000 characters).")],
             required: ["taskID", "commentID", "version", "body"]),
        Tool(name: "react_to_comment", scope: "comments:write",
             description: "Put a small reaction on a chat message instead of replying: received (arrived), forwarded (passed on; note says to whom, required), working (on it) or done. A pure receipt is a reaction, never a message. Setting the same reaction again only updates its note.",
             properties: ["commentID": Schema.uuid("Message (comment) id, see list_comments."),
                          "reaction": Schema.string("What the reaction says.", values: ReactionKind.allCases.map(\.rawValue)),
                          "note": Schema.string("Short text shown on hover; for forwarded: to whom (up to 200 characters).", maxLength: 200),
                          "agentName": Schema.string("Optional name shown next to your reaction (up to 100 characters).", maxLength: 100)],
             required: ["commentID", "reaction"]),
        Tool(name: "delete_comment", scope: "comments:write",
             description: "Delete a task comment (the author, or a project manager for foreign comments)." + confirmationNote,
             properties: ["taskID": Schema.uuid("Task id."), "commentID": Schema.uuid("Comment id."),
                          "version": Schema.integer("Optional current comment version.", min: 1)],
             required: ["taskID", "commentID"]),
        Tool(name: "list_project_comments", scope: "projects:read",
             description: "List the comments of a project (not of its tasks) in chronological order, the newest ones when limit cuts the list.",
             properties: ["projectID": Schema.uuid("Project id (must be in this connection's grant)."),
                          "limit": Schema.integer("Maximum number of comments (default 100).", min: 1, max: 200)],
             required: ["projectID"]),
        Tool(name: "list_chat_threads", scope: "projects:read",
             description: "List the conversations of the project's chat tab: the project chat first, then the card conversations (cards with comments or open questions), newest first. Each has key (project or task:<id>), title, lastMessage, unread (messages of others since the account last read it), openQuestions, openQuestionForMe and canWrite. Mention people in messages as @[Name](user:<id>) and cards as #[Title](task:<id>).",
             properties: ["projectID": Schema.uuid("Project id (must be in this connection's grant)."),
                          "unreadOnly": Schema.boolean("Only conversations with unread messages (the project chat is always listed).")],
             required: ["projectID"]),
        Tool(name: "add_project_comment", scope: "comments:write",
             description: "Post a message in the project chat (needs edit rights; cards take comments from comment rights on). Markdown, up to 10000 characters.",
             properties: ["projectID": Schema.uuid("Project id."), "body": Schema.string("Comment text."),
                          "idempotencyKey": Schema.string("Optional retry key (visible ASCII, up to 200 characters). The same key and text returns the original comment.", maxLength: 200)],
             required: ["projectID", "body"]),
        Tool(name: "update_project_comment", scope: "comments:write",
             description: "Edit your own project comment using its current version.",
             properties: ["projectID": Schema.uuid("Project id."), "commentID": Schema.uuid("Comment id."),
                          "version": Schema.integer("Current comment version.", min: 1), "body": Schema.string("New text.")],
             required: ["projectID", "commentID", "version", "body"]),
        Tool(name: "delete_project_comment", scope: "comments:write",
             description: "Delete a project comment (the author, or a project manager for foreign comments)." + confirmationNote,
             properties: ["projectID": Schema.uuid("Project id."), "commentID": Schema.uuid("Comment id."),
                          "version": Schema.integer("Optional current comment version.", min: 1)],
             required: ["projectID", "commentID"]),
        Tool(name: "list_activity", scope: "tasks:read",
             description: "Activity feed (newest first) over task and project events, limited to projects this connection lists and you can read. Each item has kind, actor, project, task and time, plus via (app|web|mcp: the channel of the write; for mcp also viaName and viaConnectionID; omitted for older entries). The actor can be the person even for agent work: use via to tell them apart. Page with nextCursor passed as before.",
             properties: ["projectID": Schema.uuid("Optional: only this project (must be in the grant)."),
                          "limit": Schema.integer("Items per page (default 50).", min: 1, max: 100),
                          "before": Schema.string("nextCursor of the previous page.", maxLength: 100)]),
        Tool(name: "read_attachment", scope: "attachments:read",
             description: "Read one completed attachment: metadata, build info (buildID, label, platform) if it is a build screenshot and, with preview=true, the image itself as base64 only if it is tiny (up to 45000 bytes; PDFs have no preview). Larger images return previewOmitted 'preview_unavailable' with a hint: use get_attachment_download and the plugin script fetch-attachment.sh, then Read the local file.",
             properties: ["id": Schema.uuid("Attachment id."),
                          "preview": Schema.boolean("Also return the image as base64 when it is small enough (default false).")],
             required: ["id"]),
        Tool(name: "get_attachment_download", scope: "attachments:read",
             description: "Get a short-lived (5 minutes) signed download URL for ONE completed attachment (any size up to the instance limit). The URL needs no login and works only for this file, only with GET and only until expiresAt. Never post it on the board. Download it with the plugin script (claude-plugin/scripts/fetch-attachment.sh <url> [dir]) and Read the local file to look at a screenshot.",
             properties: ["id": Schema.uuid("Attachment id.")], required: ["id"]),
        Tool(name: "register_build", scope: "attachments:write",
             description: "Register an already completed attachment (for example uploaded with begin_task_upload) as a build screenshot with buildID, label and platform. Idempotent per attachment (a call with a new status updates it).",
             properties: ["attachmentID": Schema.uuid("Completed attachment id."),
                          "buildID": Schema.string("Identifier of the build, 1 to 100 characters.", maxLength: 100),
                          "label": Schema.string("Optional caption.", maxLength: 200),
                          "platform": Schema.string("Optional platform such as ios, macos, web.", maxLength: 50),
                          "status": Schema.string("Optional build status: building, succeeded or failed. Calling again with another status updates it; calling without status keeps it.", values: ["building", "succeeded", "failed"]),
                          "commit": Schema.string("Optional commit hash, 7 to 40 lowercase hex characters.", maxLength: 40)],
             required: ["attachmentID", "buildID"]),
        Tool(name: "begin_task_upload", scope: "attachments:write",
             description: "Start an upload with an explicit role: reference (material for the work), progress (intermediate result) or result (final result). Same flow as begin_attachment (PUT the bytes to uploadURL with the bearer token), then call complete_task_upload. For build screenshots use begin_attachment or register_build afterwards.",
             properties: ["taskID": Schema.uuid("Task id."),
                          "filename": Schema.string("File name without path separators.", maxLength: 200),
                          "role": Schema.string("Upload role.", values: ["reference", "progress", "result"]),
                          "mediaType": Schema.string("MIME type.", values: ["image/png", "image/jpeg", "image/webp", "application/pdf", "application/octet-stream"]),
                          "size": Schema.integer("Exact size in bytes.", min: 1),
                          "checksum": Schema.string("SHA-256 as 64 lowercase hex characters.")],
             required: ["taskID", "filename", "role", "mediaType", "size", "checksum"]),
        Tool(name: "complete_task_upload", scope: "attachments:write",
             description: "Finish an upload started with begin_task_upload after the PUT succeeded; verifies size, type and checksum and makes the file visible.",
             properties: ["attachmentID": Schema.uuid("attachmentID returned by begin_task_upload.")], required: ["attachmentID"]),
        Tool(name: "delete_attachment", scope: "attachments:write",
             description: "Delete a completed attachment (and its build entry)." + confirmationNote,
             properties: ["attachmentID": Schema.uuid("Attachment id.")], required: ["attachmentID"]),
        Tool(name: "delete_attachments", scope: "attachments:write",
             description: "Ask to delete several attachments at once with one reason. Use this instead of repeated delete_attachment calls: the person sees one entry per task and decides it with one tap (or picks single files). Nothing runs immediately: the call returns confirmation_required with actionRequestIDs (one per attachment, same order). Either every id is accepted or nothing is requested. Wait with wait_for_events / get_action_request, do not call it again.",
             properties: ["attachmentIDs": Schema.stringArray("Attachment ids (1 to 200).", maxItems: 200),
                          "reason": Schema.string("Why they can go, one or two sentences in German; the person reads it.", maxLength: 500)],
             required: ["attachmentIDs", "reason"]),
        Tool(name: "mark_attachment_superseded", scope: "attachments:write",
             description: "Mark an attachment as superseded by a newer file (or valid again with superseded=false). The app shows superseded files greyed out and folded away. Use this instead of uploading copies named UEBERHOLT-…; attach the valid file directly to the review. Reversible, no confirmation needed. Needs edit rights on the task.",
             properties: ["attachmentID": Schema.uuid("Attachment id."),
                          "superseded": Schema.boolean("true (default) marks it superseded, false makes it valid again.")],
             required: ["attachmentID"]),
    ]

    func callActivity(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database, settings: AppSettings) async throws -> JSONValue {
        guard let tool = Self.activityTools.first(where: { $0.name == name }), grant.scopes.contains(tool.scope) else { throw Abort(.forbidden, reason: "insufficient_scope") }
        let a = a.isNull ? JSONValue.object([:]) : a
        guard case .object(let args) = a, Set(args.keys).isSubset(of: Set(tool.properties.keys)), tool.required.allSatisfy({ args[$0] != nil && !a[$0].isNull }) else { throw Abort(.badRequest, reason: "invalid_arguments") }
        let grantID = try grant.requireID()
        let actor: (type: ActivityActorType, id: UUID) = (.integration, grantID)
        func version(required: Bool = true) throws -> Int? {
            let v = try intArgument(a["version"], reason: "invalid_version")
            guard v.map({ $0 > 0 }) ?? !required else { throw Abort(.badRequest, reason: "invalid_version") }
            return v
        }
        func limit(_ fallback: Int, max: Int) throws -> Int {
            let value = try intArgument(a["limit"], reason: "invalid_limit") ?? fallback
            guard (1...max).contains(value) else { throw Abort(.badRequest, reason: "invalid_limit") }
            return value
        }
        func confirm(_ values: [String: String]) async throws -> JSONValue {
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let r = try await ActionRequestService.create(tool: name, args: values, user: user, grant: grant, label: label, on: db)
            throw ConfirmationRequired(requestID: try r.requireID())
        }
        func pending(_ values: [String: String]) async throws -> [String: String] {
            var values = values
            if let v = try version(required: false) { values["version"] = String(v) }
            return values
        }
        let projects = grant.effectiveProjects
        let taskScope: @Sendable (TodoTask) throws -> Void = { t in guard projects.contains(t.projectID) else { throw Abort(.notFound) } }

        switch name {
        case "update_comment":
            let taskID = try uuid(a["taskID"])
            let dto = try await CommentService.edit(taskID: taskID, commentID: uuid(a["commentID"]), user: user, body: requiredString(a, "body"),
                version: version()!, actor: actor, agentOnly: true, scope: taskScope, on: db)
            return try .encoded(await named(dto, db: db))
        case "react_to_comment":
            guard let comment = try await TaskComment.find(uuid(a["commentID"]), on: db) else { throw Abort(.notFound, reason: "comment_not_found") }
            let reactions = try await ReactionService.react(taskID: comment.taskID, commentID: comment.requireID(), user: user,
                kind: ReactionService.kind(a["reaction"].string), note: optionalString(a, "note"), actor: actor,
                agentLabel: optionalString(a, "agentName"), scope: taskScope, on: db)
            return try .encoded(reactions)
        case "delete_comment":
            let taskID = try uuid(a["taskID"])
            _ = try await task(taskID, user: user, grant: grant, db: db, role: .comment)
            // An agent may only ask to delete its own comments; decision comments are never deletable (checked again on execution).
            let commentID = try uuid(a["commentID"])
            guard let existing = try await TaskComment.find(commentID, on: db), existing.taskID == taskID else { throw Abort(.notFound) }
            try await CommentService.ensureMutable(existing, integrationGrant: grant.requireID(), on: db)
            return try await confirm(pending(["taskID": taskID.uuidString, "commentID": commentID.uuidString]))
        case "list_project_comments":
            let id = try uuid(a["projectID"])
            let count = try limit(100, max: 200)
            _ = try await project(id, user: user, grant: grant, db: db)
            return try .encoded(Array(try await ProjectCommentService(user: user, db: db).list(id).suffix(count)))
        case "list_chat_threads":
            let id = try uuid(a["projectID"])
            _ = try await project(id, user: user, grant: grant, db: db)
            return try .encoded(await ChatService(user: user, db: db).threads(id, unreadOnly: optionalBool(a, "unreadOnly") ?? false))
        case "add_project_comment":
            let id = try uuid(a["projectID"])
            if !a["idempotencyKey"].isNull && a["idempotencyKey"].string == nil { throw Abort(.badRequest, reason: "invalid_idempotency_key") }
            _ = try await project(id, user: user, grant: grant, db: db, role: .edit)
            return try .encoded(await ProjectCommentService(user: user, db: db).create(id, body: requiredString(a, "body"), idempotencyKey: a["idempotencyKey"].string, actor: actor))
        case "update_project_comment":
            let id = try uuid(a["projectID"])
            _ = try await project(id, user: user, grant: grant, db: db, role: .comment)
            return try .encoded(await ProjectCommentService(user: user, db: db).edit(id, commentID: uuid(a["commentID"]), body: requiredString(a, "body"), version: version()!, actor: actor))
        case "delete_project_comment":
            let id = try uuid(a["projectID"])
            _ = try await project(id, user: user, grant: grant, db: db, role: .comment)
            return try await confirm(pending(["projectID": id.uuidString, "commentID": uuid(a["commentID"]).uuidString]))
        case "list_activity":
            let count = try limit(50, max: 100)
            let projectID = try optionalUUID(a, "projectID")
            return try .encoded(await ActivityFeedService(user: user, db: db, allowedProjects: Set(projects))
                .page(projectID: projectID, limit: count, before: try optionalString(a, "before")))
        case "read_attachment":
            guard let att = try await Attachment.find(uuid(a["id"]), on: db), att.status == "complete" else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db)
            var result: [String: JSONValue] = ["attachment": try .encoded(AttachmentDTO(att))]
            let attID = try att.requireID()
            if let build = try await BuildArtifact.query(on: db).filter(\.$attachmentID == attID).first() {
                result["build"] = try .encoded(WorkflowService.buildDTO(build, attachment: AttachmentDTO(att)))
            }
            if try optionalBool(a, "preview") == true {
                if !att.mediaType.hasPrefix("image/") { result["previewOmitted"] = .string("not_an_image") }
                else if att.size > Self.inlinePreviewBytes {
                    result["previewOmitted"] = .string("preview_unavailable")
                    result["hint"] = .string("Too large for an inline answer. Call get_attachment_download, run claude-plugin/scripts/fetch-attachment.sh <url> <dir>, then Read the file.")
                }
                else {
                    let service = AttachmentService(settings: settings)
                    let data = try await service.store(for: att).get(key: att.objectKey, db: db)
                    try service.validate(data, for: att)
                    // Recheck after storage I/O, exactly like the REST preview.
                    _ = try await task(att.taskID, user: user, grant: grant, db: db)
                    result["preview"] = .object(["mediaType": .string(att.mediaType), "dataBase64": .string(data.base64EncodedString())])
                }
            }
            return .object(result)
        case "get_attachment_download":
            guard let att = try await Attachment.find(uuid(a["id"]), on: db), att.status == "complete" else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db)
            let link = AttachmentLink.path(for: try att.requireID(), key: try await AttachmentLink.resolveKey(db: db))
            return .object(["id": .string(try att.requireID().uuidString), "filename": .string(att.filename),
                            "mediaType": .string(att.mediaType), "size": .number(Double(att.size)),
                            "url": .string(settings.oauthIssuer + link.path), "expiresAt": try .encoded(link.expiresAt)])
        case "register_build":
            let body = RegisterBuildRequest(attachmentID: try uuid(a["attachmentID"]), buildID: try requiredString(a, "buildID"),
                label: try optionalString(a, "label"), platform: try optionalString(a, "platform"),
                status: try optionalString(a, "status"), commit: try optionalString(a, "commit"))
            return try .encoded(await workflowService(user: user, grant: grant, db: db, settings: settings)
                .registerBuild(body, actor: await self.actor(grant: grant, db: db)))
        case "begin_task_upload":
            let taskID = try uuid(a["taskID"])
            guard let size = try intArgument(a["size"], reason: "invalid_size") else { throw Abort(.badRequest, reason: "invalid_size") }
            _ = try await task(taskID, user: user, grant: grant, db: db, role: .edit)
            let capability = try await AttachmentService(settings: settings).begin(
                BeginAttachment(taskID: taskID, filename: requiredString(a, "filename"), role: requiredString(a, "role"),
                                mediaType: requiredString(a, "mediaType"), size: size, checksum: requiredString(a, "checksum")), user: user, db: db)
            return .object(["attachmentID": .string(capability.attachmentID.uuidString),
                "uploadURL": .string(settings.oauthIssuer + capability.uploadURL), "method": .string("PUT"),
                "token": .string(capability.token), "expiresAt": try .encoded(capability.expiresAt)])
        case "complete_task_upload":
            // Only uploads this account started on an allowed task.
            guard let att = try await Attachment.find(uuid(a["attachmentID"]), on: db), att.ownerID == (try user.requireID()) else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db, role: .edit)
            return try .encoded(await AttachmentService(settings: settings).complete(att.requireID(), user: user, db: db))
        case "delete_attachment":
            let id = try uuid(a["attachmentID"])
            guard let att = try await Attachment.find(id, on: db), att.status == "complete" else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db, role: .edit)
            return try await confirm(["attachmentID": id.uuidString])
        case "delete_attachments":
            guard case .array(let raw) = a["attachmentIDs"], (1...200).contains(raw.count) else { throw Abort(.badRequest, reason: "invalid_attachmentIDs") }
            var ids: [UUID] = []
            for value in raw {
                let id = try uuid(value)
                if !ids.contains(id) { ids.append(id) }
            }
            let reason = (a["reason"].string ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard (1...500).contains(reason.count) else { throw Abort(.badRequest, reason: "invalid_reason") }
            let label = try await OAuthClient.find(grant.clientID, on: db)?.name
            let wanted = ids
            // One transaction: an id the connection may not delete leaves no request behind.
            let requests = try await db.transaction { tx in
                var made: [UUID] = []
                for id in wanted {
                    guard let att = try await Attachment.find(id, on: tx), att.status == "complete" else { throw Abort(.notFound) }
                    _ = try await task(att.taskID, user: user, grant: grant, db: tx, role: .edit)
                    let args = ["attachmentID": id.uuidString, "reason": reason]
                    let request = try await ActionRequestService.create(tool: "delete_attachment", args: args, user: user, grant: grant, label: label, on: tx)
                    made.append(try request.requireID())
                }
                return made
            }
            throw ConfirmationRequired(requestID: requests[0], allIDs: requests)
        case "mark_attachment_superseded":
            let id = try uuid(a["attachmentID"])
            let superseded: Bool
            switch a["superseded"] {
            case .null: superseded = true
            case .bool(let value): superseded = value
            default: throw Abort(.badRequest, reason: "invalid_superseded")
            }
            // MCP grants are limited to consented projects: check the task through the grant first (foreign = not_found).
            guard let att = try await Attachment.find(id, on: db), att.status == "complete", att.hasTask else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db, role: .edit)
            return try .encoded(await AttachmentService.setSuperseded(id, superseded: superseded, user: user, db: db))
        default: throw Abort(.badRequest, reason: "unknown_tool")
        }
    }

    private func named(_ dto: CommentDTO, db: any Database) async throws -> CommentDTO {
        var dto = dto
        dto.authorName = try await displayNames([dto.authorID], on: db)[dto.authorID]
        return dto
    }
}

extension ConfirmableActions {
    static let activityActions: [ConfirmableAction] = [deleteTaskComment, deleteProjectComment, deleteAttachment]

    private static func uuidArg(_ args: [String: String], _ key: String) throws -> UUID {
        guard let raw = args[key], let id = UUID(uuidString: raw) else { throw Abort(.badRequest, reason: "invalid_\(key)") }
        return id
    }

    static let deleteTaskComment = ConfirmableAction(tool: "delete_comment", describe: { args, user, db in
        let taskID = try uuidArg(args, "taskID"), commentID = try uuidArg(args, "commentID")
        let task = try await ProjectAccess(user: user, db: db).task(taskID, role: .comment)
        guard let c = try await TaskComment.find(commentID, on: db), c.taskID == taskID else { throw Abort(.notFound) }
        try await CommentService.ensureMutable(c, integrationGrant: nil, on: db)
        if c.authorID != (try user.requireID()) {
            do { _ = try await ProjectAccess(user: user, db: db).task(taskID, role: .manage) } catch { throw Abort(.forbidden, reason: "not_comment_author") }
        }
        if let v = args["version"].flatMap(Int.init), v != c.version { throw Abort(.conflict, reason: "version_conflict") }
        return .init(summary: "Kommentar in der Aufgabe „\(task.title)“ löschen", impact: ActionImpact(targetType: "comment", targetID: commentID, targetName: task.title, destructive: true), projectIDs: [task.projectID])
    }, execute: { args, user, db in
        try await CommentService.delete(taskID: try uuidArg(args, "taskID"), commentID: try uuidArg(args, "commentID"), user: user, version: args["version"].flatMap(Int.init), on: db)
        return "deleted"
    }, requiredScope: "comments:write")

    static let deleteProjectComment = ConfirmableAction(tool: "delete_project_comment", describe: { args, user, db in
        let projectID = try uuidArg(args, "projectID"), commentID = try uuidArg(args, "commentID")
        let access = ProjectAccess(user: user, db: db)
        let project = try await access.project(projectID, role: .comment)
        guard let c = try await ProjectComment.find(commentID, on: db), c.projectID == projectID else { throw Abort(.notFound) }
        if c.authorID != (try user.requireID()) {
            do { _ = try await access.project(projectID, role: .manage) } catch { throw Abort(.forbidden, reason: "not_comment_author") }
        }
        if let v = args["version"].flatMap(Int.init), v != c.version { throw Abort(.conflict, reason: "version_conflict") }
        return .init(summary: "Kommentar im Projekt „\(project.name)“ löschen", impact: ActionImpact(targetType: "comment", targetID: commentID, targetName: project.name, destructive: true), projectIDs: [projectID])
    }, execute: { args, user, db in
        // The request is bound to the version at creation time only when one was given.
        let projectID = try uuidArg(args, "projectID"), commentID = try uuidArg(args, "commentID")
        var version = args["version"].flatMap(Int.init)
        if version == nil { version = try await ProjectComment.find(commentID, on: db)?.version }
        guard let version else { throw Abort(.notFound) }
        try await ProjectCommentService(user: user, db: db).delete(projectID, commentID: commentID, version: version)
        return "deleted"
    }, requiredScope: "comments:write")

    static let deleteAttachment = ConfirmableAction(tool: "delete_attachment", describe: { args, user, db in
        let id = try uuidArg(args, "attachmentID")
        guard let att = try await Attachment.find(id, on: db), att.status == "complete" else { throw Abort(.notFound) }
        let task = try await ProjectAccess(user: user, db: db).task(att.taskID, role: .edit)
        return .init(summary: "Anhang „\(att.filename)“ der Aufgabe „\(task.title)“ löschen", impact: ActionImpact(targetType: "attachment", targetID: id, targetName: att.filename, destructive: true), projectIDs: [task.projectID])
    }, execute: { args, user, db in
        // Storage settings are not available here: the row is marked deleted (hidden everywhere) and `cleanup-uploads` removes the bytes.
        let id = try uuidArg(args, "attachmentID")
        try await lockRow(table: Attachment.schema, id: id, on: db)
        guard let att = try await Attachment.find(id, on: db), att.status == "complete" else { throw Abort(.notFound) }
        try await AttachmentService.authorize(att, user: user, db: db, role: .edit)
        try await BuildArtifact.query(on: db).filter(\.$attachmentID == id).delete()
        att.status = "deleted"
        try await att.save(on: db)
        try await appendLockedActivity(taskID: att.taskID, actorType: .person, actorID: try user.requireID(), kind: "attachment.deleted", subjectID: id, on: db)
        return "deleted"
    }, requiredScope: "attachments:write")
}
