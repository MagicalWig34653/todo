import Fluent
import SQLKit
import Vapor

/// `/health/live` and `/health/ready` return only `status`; the optional blocks are filled for `GET /v1/admin/health`.
struct HealthResponse: Content {
    let status: String
    /// Informational only (periodic cleanup); never influences readiness.
    var maintenance: MaintenanceStatus? = nil
    /// Informational only: whether APNs push is configured and its default environment.
    var push: PushStatus? = nil
    /// Informational only: whether outgoing mail is configured.
    var mail: MailStatus? = nil
}

public func routes(_ app: Application) throws {
    // Vapor's default collected body is 16 kB. Text fields allow up to 10 000 characters, which is 17 kB to 40 kB of UTF-8
    // (umlauts 2 bytes, emoji 4 bytes; bug DA09D11A: a valid long comment failed with 413). 256 kB covers the worst case
    // including JSON escapes; uploads and MCP (8 MB) set their own limits.
    app.routes.defaultMaxBodySize = "256kb"
    // Registered after the databases (configureDatabase runs first): on shutdown, requests end before the databases close.
    app.installShutdownDrain()
    // Outermost: compression choice, list validators, duration header and log line (card 0192C7E4).
    app.http.server.configuration.responseCompression = .enabledForCompressibleTypes
    app.middleware.use(ResponseDeliveryMiddleware())
    app.middleware.use(SessionCookieRenewalMiddleware())
    app.middleware.use(DenialMiddleware())
    try app.register(collection: OAuthController())
    try app.register(collection: AuthController())
    try registerIdentity(app)
    try app.register(collection: AvatarController())
    try registerPreferences(app)
    try app.register(collection: PlanningController())
    try app.register(collection: TaskModeController())
    try app.register(collection: CollaborationController())
    try app.register(collection: AssistantController())

    try app.register(collection: PlanningExtController())

    try app.register(collection: DiscoveryController())
    try app.register(collection: SharingController())
    try app.register(collection: DirectoryController())
    try app.register(collection: AgentController())
    try app.register(collection: VoiceController())
    try app.register(collection: ConversationController())
    try app.register(collection: AttachmentController(maxBytes: app.settings.attachmentMaxBytes))
    try app.register(collection: ColumnController())
    try app.register(collection: SyncController())
    try app.register(collection: ProjectStateController())
    try app.register(collection: ChatController())
    try app.register(collection: AssistantChatController())
    try app.register(collection: CommandCenterController())
    try app.register(collection: AssignmentController())
    try app.register(collection: ProjectSyncController())
    try app.register(collection: PushController())
    try app.register(collection: ProjectNotifyController())
    try app.register(collection: CallController())
    try app.register(collection: CallSettingsController())
    try app.register(collection: MailController())
    try app.register(collection: SettingsController())
    try app.register(collection: VoiceLocalOnlyController())
    try app.register(collection: BrainMandateController())
    try app.register(collection: WebhookController())
    try app.register(collection: DeployController())
    try app.register(collection: DeployUploadController())
    try app.register(collection: GitHubConnectController())
    try app.register(collection: AccountLockController())
    try app.register(collection: ProjectTransferController())
    try app.register(collection: LiveController())
    try app.register(collection: FeedController())
    try app.register(collection: DecisionStackController())
    try app.register(collection: ActionRequestController())
    try app.register(collection: ConnectionController())
    try app.register(collection: ProjectGroupController())
    try app.register(collection: SystemStatusController())
    try app.register(collection: ChannelController())
    try app.register(collection: LiveSessionController())
    try app.register(collection: SessionStatusController())
    try app.register(collection: SeatsController())
    try app.register(collection: MachinesController())
    try app.register(collection: RunningWorkController())
    try app.register(collection: PipelineController())
    try app.register(collection: UsageController())
    // Apple app-site-association for passkeys in native apps: public, no redirect, JSON.
    for path in [[".well-known", "apple-app-site-association"], ["apple-app-site-association"]] {
        app.get(path.map { PathComponent(stringLiteral: $0) }) { req async throws -> Response in
            let ids = req.application.settings.appleAppIDs
            guard !ids.isEmpty else { throw Abort(.notFound) }
            let body = try JSONSerialization.data(
                withJSONObject: ["webcredentials": ["apps": ids]], options: [.sortedKeys])
            var headers = HTTPHeaders()
            headers.contentType = .json
            return Response(status: .ok, headers: headers, body: .init(data: body))
        }
    }
    // Liveness: process is up. No dependencies checked.
    app.get("health", "live") { _ in HealthResponse(status: "ok") }

    // Readiness: database reachable, so a replica may receive traffic.
    app.get("health", "ready") { req async throws -> HealthResponse in
        do {
            if let sql = req.db as? any SQLDatabase {
                _ = try await sql.raw("SELECT 1").all()
            }
            // Anonymous callers (load balancers, probes) learn nothing but readiness; details: GET /v1/admin/health.
            return HealthResponse(status: "ok")
        } catch {
            throw Abort(.serviceUnavailable, reason: "database unavailable")
        }
    }
    // Last: the PWA only answers what no real route handled (see WebRootMiddleware).
    app.registerWebRoot()
}
