import Fluent
import Vapor

struct MCPController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        // 8 MiB: base64 screenshots of add_attachment (raw limit 5 MiB, ADR 0014).
        routes.on(.POST, "mcp", body: .collect(maxSize: "8mb"), use: handle)
        // Card 29C9D538: the voice profile for Dots (MCPDotTools.swift).
        routes.post("mcp", "dot", use: handle)
        routes.get("mcp", "dot") { req -> HTTPStatus in
            try Self.validateOrigin(req)
            return .methodNotAllowed
        }
        routes.get("mcp") { req -> HTTPStatus in
            try Self.validateOrigin(req)
            return .methodNotAllowed
        }
    }
    static let versions = ["2025-03-26", "2025-06-18", "2025-11-25"]
    /// Returned in the `initialize` result (MCP `instructions`).
    static let instructions = "Todo project management for agents. FIRST call the tool get_manual (or read the resource todo://manual) and follow it: it explains the board workflow, conventions and every tool. Then call find_project_by_repository for the repository you work in (or list_projects), get_project_structure for the project and obey its agent brief. Communicate with the user only through the board: post_progress, ask_question, add_attachment, request_review. Keep Todolino current: at the end of a session post progress and call record_sync. Prompts setup_project, sync_project and session_start guide onboarding and reconciliation."
    /// Hosted MCP clients that may call from their own backend with their web origin (card D59716DA). Whether ChatGPT
    /// sends `Origin: https://chatgpt.com` is not documented by OpenAI and not proven by live logs; see docs/STATUS.md.
    /// They never hold a browser session here; the bearer token is checked as usual.
    static let clientOrigins: Set<String> = ["https://chatgpt.com", "https://chat.openai.com"]
    /// DNS-rebinding guard: any other browser origin is refused.
    static func validateOrigin(_ req: Request) throws {
        if let origin = req.headers.first(name: .origin), !clientOrigins.contains(origin),
           origin != req.application.settings.relyingPartyOrigin && origin != req.application.settings.oauthIssuer { throw Abort(.forbidden) }
    }
    @Sendable func handle(_ req: Request) async throws -> Response {
        // Everything an MCP connection does counts as agent work for the outgoing webhook (ADR 0035), even where the shared
        // write path records the person as actor. Must happen before the first `req.db`.
        // Not for the Dot profile: what is saved there is the person's own spoken decision, and agents have to hear of it.
        let isDot = req.url.path.hasSuffix("/mcp/dot")
        if !isDot { WebhookAgentContext.mark(req) }
        RequestChannel.mark(req, .mcp)
        try Self.validateOrigin(req)
        guard let raw = req.headers.bearerAuthorization?.token,
              let secret = try await OAuthSecret.query(on: req.db).filter(\.$hash == AuthSupport.hash(raw)).first(),
              secret.kind == "access", secret.expiresAt > Date(), let gid = secret.grantID,
              let grant = try await OAuthGrant.find(gid, on: req.db), !grant.revoked,
              grant.resource == (isDot ? req.application.settings.dotResource : req.application.settings.oauthResource),
              try await RunMCPToken.isLive(grant, on: req.db),
              let user = try await User.find(grant.userID, on: req.db), !user.isLocked else {
            return Response(status: .unauthorized, headers: ["WWW-Authenticate": "Bearer resource_metadata=\"\(req.application.settings.oauthIssuer)/.well-known/oauth-protected-resource/mcp\(isDot ? "/dot" : "")\", scope=\"\((isDot ? DotProfile.scopes : OAuthController.scopes).joined(separator: " "))\""])
        }
        RequestChannel.markConnection(req, grantID: gid)
        await ConnectionService.touch(grant, db: req.db)
        // ADR 0037: what this connection reaches is resolved once per request (explicit list, groups, "all except", the
        // person's read right); every tool reads `effectiveProjects`.
        try await grant.resolveProjects(on: req.db)
        if let version = req.headers.first(name: "MCP-Protocol-Version"), !Self.versions.contains(version) { throw Abort(.badRequest, reason: "unsupported_protocol_version") }
        let body: JSONValue
        do { body = try req.content.decode(JSONValue.self) }
        catch { return try await rpcError(id: .null, code: -32700, message: "Parse error").encodeResponse(for: req) }
        let id = body["id"]
        guard case .object(let fields) = body, body["jsonrpc"] == .string("2.0"), let method = body["method"].string,
              fields["id"] == nil || id.string != nil || { if case .number = id { return true }; return false }() else {
            return try await rpcError(id: .null, code: -32600, message: "Invalid request").encodeResponse(for: req)
        }
        if fields["id"] == nil {
            return Response(status: .accepted)
        }
        if isDot { return try await handleDot(method: method, id: id, body: body, user: user, grant: grant, req: req) }
        let result: JSONValue
        switch method {
        case "initialize":
            let requested = body["params"]["protocolVersion"].string ?? ""
            result = .object(["protocolVersion": .string(Self.versions.contains(requested) ? requested : "2025-11-25"),
                "capabilities": .object(["tools": .object(["listChanged": .bool(false)]),
                    "prompts": .object(["listChanged": .bool(false)]),
                    "resources": .object(["listChanged": .bool(false), "subscribe": .bool(false)])]),
                "serverInfo": .object(["name": .string("Todolino"), "version": .string("1.1")]),
                "instructions": .string(Self.instructions)])
        case "ping": result = .object([:])
        case "tools/list": result = .object(["tools": .array(Self.tools.filter { ($0.scope.isEmpty || grant.scopes.contains($0.scope)) && RunMCPToken.allows($0.name, for: grant) }.map(\.definition))])
        case "prompts/list": result = .object(["prompts": MCPPrompts.list])
        case "prompts/get":
            guard let name = body["params"]["name"].string else { return try await rpcError(id: id, code: -32602, message: "Missing prompt name").encodeResponse(for: req) }
            guard let prompt = MCPPrompts.get(name, arguments: body["params"]["arguments"], origin: req.application.settings.oauthIssuer) else {
                return try await rpcError(id: id, code: -32602, message: "Unknown prompt or invalid arguments").encodeResponse(for: req)
            }
            result = prompt
        case "resources/list": result = .object(["resources": Self.resources])
        case "resources/templates/list": result = .object(["resourceTemplates": Self.resourceTemplates])
        case "resources/read":
            guard let uri = body["params"]["uri"].string else { return try await rpcError(id: id, code: -32602, message: "Missing uri").encodeResponse(for: req) }
            do { result = try await readResource(uri: uri, user: user, grant: grant, db: req.db, settings: req.application.settings) }
            catch let error as any AbortError {
                return try await rpcError(id: id, code: error.status == .notFound ? -32002 : -32603, message: error.status == .notFound ? "Resource not found" : error.reason).encodeResponse(for: req)
            }
        case "tools/call":
            guard let name = body["params"]["name"].string, let tool = Self.tools.first(where: { $0.name == name }) else {
                return try await rpcError(id: id, code: -32602, message: "Unknown tool").encodeResponse(for: req)
            }
            do {
                guard tool.scope.isEmpty || grant.scopes.contains(tool.scope), RunMCPToken.allows(name, for: grant) else { throw Abort(.forbidden, reason: "insufficient_scope") }
                let value = name == "wait_for_events"
                    ? try await waitForEvents(body["params"]["arguments"], req: req, user: user, grant: grant)
                    : try await call(name, arguments: body["params"]["arguments"], user: user, grant: grant, db: req.db, settings: req.application.settings, app: req.application)
                result = .object(["content": .array(try Self.content(of: value, tool: name)), "isError": .bool(false)])
            } catch let pending as ConfirmationRequired {
                var answer: [String: JSONValue] = [
                    "error": .string("confirmation_required"), "actionRequestID": .string(pending.requestID.uuidString), "state": .string("pending"),
                    "message": .string("Wartet auf Bestätigung des Nutzers in Todolino. Mit wait_for_events oder get_action_request auf das Ergebnis warten, nicht erneut auslösen.")]
                if let all = pending.allIDs { answer["actionRequestIDs"] = .strings(all.map(\.uuidString)) }
                let text = String(decoding: try JSONEncoder().encode(JSONValue.object(answer)), as: UTF8.self)
                result = .object(["content": .array([.object(["type": .string("text"), "text": .string(text)])]), "isError": .bool(true)])
            } catch {
                // ADR 0028 and 0056: a denied project/task the person can read is noted for them, and the agent learns that only this
                // connection lacks it. Everything else, and everything for a run token, stays `not_found`.
                var released: Bool?
                if let abort = error as? any AbortError, abort.status == .notFound || (abort.status == .forbidden && abort.reason != "insufficient_scope") {
                    released = await ConnectionService.noteDenied(arguments: body["params"]["arguments"], grant: grant, user: user, db: req.db)
                }
                // A refusal with its own sentence (agent start) stays one text. Otherwise the reason code is first and a second
                // text says in plain words what is missing and who can change it.
                let explained = error as? ExplainedRefusal
                var message = explained.map { "\($0.reason): \($0.sentence)" }
                    ?? (error as? any AbortError).map { $0.status == .notFound ? "not_found" : $0.reason } ?? "invalid_arguments"
                var sentence = explained == nil ? (error as? any AbortError).flatMap { Denial.sentence(for: $0) } : nil
                if message == "insufficient_scope" { sentence = Denial.missingScope(tool.scope) }
                if let noticed = released, message == "not_found", grant.runID == nil {
                    message = try Self.notReleased(noticeSent: noticed); sentence = Denial.projectNotShared
                }
                result = .object(["content": .array(([message] + [sentence].compactMap { $0 }).map { JSONValue.object(["type": .string("text"), "text": .string($0)]) }), "isError": .bool(true)])
            }
        default: return try await rpcError(id: id, code: -32601, message: "Method not found").encodeResponse(for: req)
        }
        return try await JSONValue.object(["jsonrpc": .string("2.0"), "id": id, "result": result]).encodeResponse(for: req)
    }
    /// Card BBD9F607: names neither the project nor why it is missing from the selection.
    static func notReleased(noticeSent: Bool) throws -> String {
        let text = noticeSent ? "Für diese Verbindung nicht freigegeben, Hinweis an die Person ist gestellt."
            : "Für diese Verbindung nicht freigegeben. Freigeben kann es die Person in Todolino unter Einstellungen, Verbundene Apps."
        let encoder = JSONEncoder(); encoder.outputFormatting = .sortedKeys
        return String(decoding: try encoder.encode(JSONValue.object(["error": .string("project_not_released"),
            "noticeSent": .bool(noticeSent), "message": .string(text)])), as: UTF8.self)
    }
    func rpcError(id: JSONValue, code: Double, message: String) -> JSONValue {
        .object(["jsonrpc": .string("2.0"), "id": id, "error": .object(["code": .number(code), "message": .string(message)])])
    }
    struct Tool {
        let name: String; let scope: String; let description: String
        let properties: [String: JSONValue]; let required: [String]
        var germanTitle: String? = nil; var readOnly: Bool? = nil
        init(name: String, scope: String, description: String, properties: [String: JSONValue] = [:], required: [String] = [],
             germanTitle: String? = nil, readOnly: Bool? = nil) {
            self.germanTitle = germanTitle; self.readOnly = readOnly
            self.name = name; self.scope = scope; self.description = description; self.properties = properties; self.required = required
        }
        /// Read-only = cannot change state (OpenAI: dots use only read-only tools in the background). Name-based on purpose:
        /// every `get_`/`list_`/`read_`/`search_`/`wait_` tool only reads; a test pins that no mutating prefix is marked read-only.
        static let readOnlyPrefixes = ["get_", "list_", "read_", "search_", "wait_"]
        static let readOnlyExtras: Set<String> = ["find_project_by_repository", "compare_deploy_target", "run_filter"]
        static let destructivePrefixes = ["delete_", "revoke_", "remove_", "withdraw_", "unbind_", "unassign_", "stop_", "release_"]
        var isReadOnly: Bool { readOnly ?? (Self.readOnlyPrefixes.contains(where: name.hasPrefix) || Self.readOnlyExtras.contains(name)) }
        var isDestructive: Bool { !isReadOnly && Self.destructivePrefixes.contains(where: name.hasPrefix) }
        /// Human title from the name: `list_open_questions` → "List open questions".
        var title: String { if let germanTitle { return germanTitle }; let words = name.split(separator: "_").joined(separator: " "); return words.prefix(1).uppercased() + words.dropFirst() }
        var annotations: JSONValue {
            .object(["title": .string(title), "readOnlyHint": .bool(isReadOnly), "destructiveHint": .bool(isDestructive), "openWorldHint": .bool(false)])
        }
        var definition: JSONValue { .object(["name": .string(name), "title": .string(title), "description": .string(description), "annotations": annotations,
            "inputSchema": .object(["type": .string("object"), "properties": .object(properties), "required": .strings(required), "additionalProperties": .bool(false)])]) }
    }
    /// All tools: the planning core (below) plus the command-center/workflow tools (`MCPWorkflowTools.swift`).
    static let tools: [Tool] = coreTools + workflowTools + syncTools + eventTools + actionTools + projectTools + planningTools + discoveryTools + sharingTools + activityTools + boardTools + accountTools + runTools + channelTools + liveSessionTools + connectionTools + deletionTools + pipelineTools + usageTools + deployTools + assignmentTools + seatsTools + machineTools + runningTools + callTools + voiceTools + avatarTools + taskModeTools
    /// Task access = the grant lists the task's project AND the user's current role suffices (REST rules).
    func task(_ id: UUID, user: User, grant: OAuthGrant, db: any Database, role: ProjectRole = .read) async throws -> TodoTask {
        let task = try await ProjectAccess(user: user, db: db).task(id, role: role)
        _ = try await project(task.projectID, user: user, grant: grant, db: db, role: role)
        return task
    }
    /// Effective rights = explicitly granted project IDs AND the user's current effective role (incl. teams).
    func project(_ id: UUID, user: User, grant: OAuthGrant, db: any Database, role: ProjectRole = .read) async throws -> Project {
        guard grant.effectiveProjects.contains(id) else { throw Abort(.notFound) }
        return try await ProjectAccess(user: user, db: db).project(id, role: role)
    }
    func uuid(_ value: JSONValue) throws -> UUID {
        guard let s = value.string, let id = UUID(uuidString: s) else { throw Abort(.badRequest, reason: "invalid_id") }; return id
    }
    func call(_ name: String, arguments a: JSONValue, user: User, grant: OAuthGrant, db: any Database, settings: AppSettings, app: Application? = nil) async throws -> JSONValue {
        let a: JSONValue = a.isNull ? .object([:]) : a
        guard case .object(let args) = a, let tool = Self.tools.first(where: { $0.name == name }),
              Set(args.keys).isSubset(of: Set(tool.properties.keys)), tool.required.allSatisfy({ args[$0] != nil }) else { throw Abort(.badRequest, reason: "invalid_arguments") }
        if Self.planningTools.contains(where: { $0.name == name }) {
            return try await callPlanning(name, a, user: user, grant: grant, db: db)
        }
        if Self.discoveryTools.contains(where: { $0.name == name }) {
            return try await callDiscovery(name, a, user: user, grant: grant, db: db)
        }
        if Self.sharingTools.contains(where: { $0.name == name }) {
            return try await callSharing(name, a, user: user, grant: grant, db: db)
        }
        if Self.avatarTools.contains(where: { $0.name == name }) {
            return try await callAvatar(name, a, user: user, grant: grant, db: db)
        }
        if Self.accountTools.contains(where: { $0.name == name }) {
            return try await callAccount(name, a, user: user, grant: grant, db: db, settings: settings)
        }
        if Self.voiceTools.contains(where: { $0.name == name }) {
            guard let app else { throw Abort(.internalServerError) }
            return try await callVoice(name, a, user: user, grant: grant, db: db, app: app)
        }
        if Self.usageTools.contains(where: { $0.name == name }) {
            return try await callUsage(a, user: user, grant: grant, db: db)
        }
        if Self.assignmentTools.contains(where: { $0.name == name }) {
            return try await callAssignment(name, a, user: user, grant: grant, db: db, settings: settings)
        }
        if Self.deployTools.contains(where: { $0.name == name }) {
            guard let app else { throw Abort(.internalServerError) }
            return try await callDeploy(name, a, user: user, grant: grant, db: db, app: app)
        }
        if Self.deletionTools.contains(where: { $0.name == name }) {
            return try await callDeletion(name, a, user: user, grant: grant, db: db)
        }
        if Self.connectionTools.contains(where: { $0.name == name }) {
            return try await callConnection(name, a, user: user, grant: grant, db: db, issuer: settings.oauthIssuer)
        }
        if Self.pipelineTools.contains(where: { $0.name == name }) {
            return try await callPipeline(name, a, user: user, grant: grant, db: db)
        }
        if Self.callTools.contains(where: { $0.name == name }) {
            return try await callCalls(name, a, user: user, settings: settings, app: app, db: db)
        }
        if Self.machineTools.contains(where: { $0.name == name }) {
            return try await callMachines(name, a, user: user, grant: grant, db: db)
        }
        if Self.runningTools.contains(where: { $0.name == name }) {
            return try await callRunning(user: user, grant: grant, db: db)
        }
        if Self.seatsTools.contains(where: { $0.name == name }) {
            return try await callSeats(name, a, user: user, grant: grant, db: db)
        }
        if Self.liveSessionTools.contains(where: { $0.name == name }) {
            return try await callLiveSession(name, a, user: user, grant: grant, db: db)
        }
        if Self.channelTools.contains(where: { $0.name == name }) {
            return try await callChannel(name, a, user: user, db: db)
        }
        if Self.boardTools.contains(where: { $0.name == name }) {
            return try await callBoardTools(name, a, user: user, grant: grant, db: db)
        }
        if Self.runTools.contains(where: { $0.name == name }) {
            return try await callRunTools(name, a, user: user, grant: grant, db: db, settings: settings)
        }
        if Self.activityTools.contains(where: { $0.name == name }) {
            return try await callActivity(name, a, user: user, grant: grant, db: db, settings: settings)
        }
        switch name {
        case "list_projects":
            let places = try await ProjectPriorityService(user: user, db: db).entries(only: Set(grant.effectiveProjects))
            var result: [JSONValue] = []
            for id in grant.effectiveProjects {
                do {
                    let p = try await project(id, user: user, grant: grant, db: db)
                    // Filled step by step: one large literal is too much for the type checker on Linux.
                    var fields: [String: JSONValue] = ["id": .string(try p.requireID().uuidString), "name": .string(p.name),
                        "version": .number(Double(p.version))]
                    fields["description"] = p.details.map { .string($0) } ?? .null
                    fields["color"] = p.color.map { .string($0) } ?? .null
                    fields["parentID"] = p.parentID.flatMap { grant.effectiveProjects.contains($0) ? .string($0.uuidString) : nil } ?? .null
                    let place = places[id]
                    fields["priorityGroup"] = place.map { .string($0.group.rawValue) } ?? .null
                    fields["priorityRank"] = place.map { .number(Double($0.rank)) } ?? .null
                    fields["priorityInherited"] = place.map { .bool($0.inherited) } ?? .null
                    result.append(.object(fields))
                }
                catch let e as any AbortError where e.status == .notFound { continue }
            }
            return .array(result)
        case "list_tasks":
            let id = try uuid(a["projectID"])
            _ = try await project(id, user: user, grant: grant, db: db)
            return try .encoded(await PlanningController.taskList(user: user, db: db, projectID: id,
                overdue: optionalBool(a, "overdue") ?? false, orphaned: optionalBool(a, "orphaned")))
        case "get_task":
            let task = try await ProjectAccess(user: user, db: db).task(uuid(a["id"]))
            _ = try await project(task.projectID, user: user, grant: grant, db: db)
            return try .encoded(TaskDTO(task))
        case "create_task": return try await callCreateTask(a, user: user, grant: grant, db: db)
        case "update_task": return try await callUpdateTask(a, user: user, grant: grant, db: db)
        case "get_task_modes", "set_task_mode", "report_zerg":
            return try await callTaskMode(name, a, user: user, grant: grant, db: db)
        case "list_comments":
            let task = try await task(uuid(a["taskID"]), user: user, grant: grant, db: db)
            var query = try TaskComment.query(on: db).filter(\.$taskID == task.requireID())
            // Chat per card: questionID/reviewID select one card's messages, thread=task only the task's own chat.
            if let q = try optionalUUID(a, "questionID") { query = query.filter(\.$questionID == q) }
            else if let r = try optionalUUID(a, "reviewID") { query = query.filter(\.$reviewID == r) }
            else if let thread = try optionalString(a, "thread") {
                guard thread == "task" else { throw Abort(.badRequest, reason: "invalid_thread") }
                query = query.filter(\.$questionID == .null).filter(\.$reviewID == .null)
            }
            if let kind = try optionalString(a, "authorKind") {
                switch kind {
                case "person": query = query.group(.or) { $0.filter(\.$authorKind == "person").filter(\.$authorKind == .null) }
                case "agent": query = query.filter(\.$authorKind == "agent")
                default: throw Abort(.badRequest, reason: "invalid_author_kind")
                }
            }
            if let since = try optionalString(a, "since") {
                guard let date = ISO8601DateFormatter().date(from: since) else { throw Abort(.badRequest, reason: "invalid_since") }
                query = query.filter(\.$createdAt > date)
            }
            let comments = try await query.sort(\.$createdAt).sort(\.$id).all()
            let names = try await displayNames(comments.map(\.authorID), on: db)
            var out = try await ReactionService.decorate(ChatAssistant.decorate(AttachmentChat.decorate(comments.map { var c = try CommentDTO($0); c.authorName = names[$0.authorID]; return c }, on: db), on: db), on: db)
            // Files that no chat entry announces (agent uploads, older uploads): one trailing hint, task-wide reads only.
            let inCard = try optionalUUID(a, "questionID") != nil || optionalUUID(a, "reviewID") != nil
            if !inCard, try optionalString(a, "since") == nil, try optionalString(a, "authorKind") != "agent",
               let note = try await AttachmentChat.unannounced(taskID: task.requireID(), on: db) { out.append(note) }
            return try .encoded(out)
        case "add_comment":
            guard let body = a["body"].string else { throw Abort(.badRequest, reason: "invalid_arguments") }
            let taskID = try uuid(a["taskID"])
            if !a["idempotencyKey"].isNull && a["idempotencyKey"].string == nil { throw Abort(.badRequest, reason: "invalid_idempotency_key") }
            let projects = grant.effectiveProjects, grantID = try grant.requireID()
            // Same service as REST; the grant's project list is checked again on the locked task.
            let target = CommentService.Target(questionID: try optionalUUID(a, "questionID"), reviewID: try optionalUUID(a, "reviewID"))
            let dto = try await CommentService.create(taskID: taskID, user: user, body: body, idempotencyKey: a["idempotencyKey"].string,
                actor: (.integration, grantID), target: target, agentLabel: try optionalString(a, "agentName"), scope: { t in guard projects.contains(t.projectID) else { throw Abort(.notFound) } }, on: db)
            return try .encoded(dto)
        case "get_progress":
            let task = try await task(uuid(a["taskID"]), user: user, grant: grant, db: db)
            // Runs are visible from the read role on, exactly like GET /v1/agents/jobs/:id. The session on the Mac is of use
            // only to whoever controls the run: the person who started it and the project owner.
            let access = ProjectAccess(user: user, db: db)
            let mayStart = try await PipelineExecution.canStart(user, projectID: task.projectID, on: db)
            let ownsAll = try await access.ownsProject(access.project(task.projectID))
            let taskID = try task.requireID()
            var jobs: [JSONValue] = []
            for job in try await AgentJob.query(on: db).filter(\.$taskID == taskID).filter(\.$projectID == task.projectID).sort(\.$id).all() {
                let controls = mayStart && (ownsAll || job.requestedBy == user.id)
                var runs: [AgentRunDTO] = []
                for run in try await AgentRun.query(on: db).filter(\.$jobID == job.requireID()).sort(\.$id).all() {
                    runs.append(try await AgentRunDTO(run, job: job, on: db))
                }
                jobs.append(.object(["job": try .encoded(AgentJobDTO(job).forReaders()), "runs": try .encoded(runs.map { RunProgress($0, withSession: controls) })]))
            }
            return .array(jobs)
        case "list_attachments":
            let task = try await task(uuid(a["taskID"]), user: user, grant: grant, db: db)
            let items = try await Attachment.query(on: db).filter(\.$taskID == task.requireID()).filter(\.$status == "complete").sort(\.$id).all()
            return try .encoded(items.map(AttachmentDTO.init))
        case "get_attachment":
            // Metadata only: file content is never embedded; download stays a separate authenticated REST call.
            guard let att = try await Attachment.find(uuid(a["id"]), on: db), att.status == "complete" else { throw Abort(.notFound) }
            _ = try await task(att.taskID, user: user, grant: grant, db: db)
            return try .encoded(AttachmentDTO(att))
        case "list_columns":
            // Board view of one granted project (same service as GET /v1/projects/{id}/board).
            let id = try uuid(a["projectID"])
            _ = try await project(id, user: user, grant: grant, db: db)
            return try .encoded(try await ColumnService(user: user, db: db).board(id))
        case "move_task_to_column":
            let id = try uuid(a["id"])
            guard let version = try intArgument(a["version"], reason: "invalid_arguments") else { throw Abort(.badRequest, reason: "invalid_arguments") }
            var columnID: UUID?
            if !a["columnID"].isNull { columnID = try uuid(a["columnID"]) }
            var index: Int?
            index = try intArgument(a["index"], reason: "invalid_index")
            let request = MoveTaskRequest(version: version, columnID: columnID, index: index)
            return try await db.transaction { db in
                try await lockSharingGraph(on: db)
                let t = try await ProjectAccess(user: user, db: db).task(id)
                _ = try await project(t.projectID, user: user, grant: grant, db: db, role: .edit)
                return try .encoded(try await ColumnService(user: user, db: db).move(id, request, integrationGrant: grant.requireID()))
            }
        case "create_column":
            let projectID = try uuid(a["projectID"])
            guard let name = a["name"].string else { throw Abort(.badRequest, reason: "invalid_name") }
            let color: String?
            if a["color"].isNull { color = nil } else { guard let c = a["color"].string else { throw Abort(.badRequest, reason: "invalid_color") }; color = c }
            let isDone: Bool?
            if a["isDone"].isNull { isDone = nil } else { guard case .bool(let b) = a["isDone"] else { throw Abort(.badRequest, reason: "invalid_arguments") }; isDone = b }
            let index = try intArgument(a["index"], reason: "invalid_index")
            return try await db.transaction { db in
                try await lockSharingGraph(on: db)
                _ = try await project(projectID, user: user, grant: grant, db: db, role: .edit)
                let column = try await ColumnService(user: user, db: db).create(projectID,
                    CreateColumnRequest(name: name, color: color, isDone: isDone, index: index))
                return try .encoded(ColumnDTO(column))
            }
        case "rename_column":
            let id = try uuid(a["id"])
            guard let version = try intArgument(a["version"], reason: "invalid_arguments"), let name = a["name"].string else {
                throw Abort(.badRequest, reason: "invalid_arguments")
            }
            return try await db.transaction { db in
                try await lockSharingGraph(on: db)
                try await grantedColumn(id, user: user, grant: grant, db: db)
                let column = try await ColumnService(user: user, db: db).update(id,
                    UpdateColumnRequest(version: version, name: name, color: nil, isDone: nil, index: nil))
                return try .encoded(ColumnDTO(column))
            }
        case "delete_column": return try await callDeleteColumn(a, user: user, grant: grant, db: db)
        default: return try await callWorkflow(name, a, user: user, grant: grant, db: db, settings: settings)
        }
    }

    /// Optional integer argument: absent/null = nil, anything but a whole number is rejected.
    func intArgument(_ value: JSONValue, reason: String) throws -> Int? {
        if value.isNull { return nil }
        guard case .number(let n) = value, n.isFinite, n == n.rounded(), abs(n) < 1e9 else { throw Abort(.badRequest, reason: reason) }
        return Int(n)
    }

    /// The column's project must be in the grant and editable by the user (404 otherwise).
    func grantedColumn(_ id: UUID, user: User, grant: OAuthGrant, db: any Database) async throws {
        guard let column = try await ProjectColumn.find(id, on: db) else { throw Abort(.notFound) }
        _ = try await project(column.projectID, user: user, grant: grant, db: db, role: .edit)
    }
}

/// Run view for MCP: lease state and the persisted checkpoint, without repeating the job.
private struct RunProgress: Content {
    struct Checkpoint: Content { let contextRevision: Int; let sessionReference: String?; let nextStep: String }
    let id: UUID; let generation: Int; let leaseUntil: Date; let endedAt: Date?; let checkpoint: Checkpoint?
    init(_ r: AgentRunDTO, withSession: Bool) {
        id = r.id; generation = r.generation; leaseUntil = r.leaseUntil; endedAt = r.endedAt
        checkpoint = r.checkpoint.map {
            Checkpoint(contextRevision: $0.contextRevision, sessionReference: withSession ? $0.sessionReference : nil,
                       nextStep: SecretFilter.redactLong($0.nextStep))
        }
    }
}
