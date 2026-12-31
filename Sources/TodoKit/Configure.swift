import Fluent
import FluentMySQLDriver
import FluentSQLiteDriver
import Vapor

/// Database settings read from the environment. Defaults target the local dev stack.
public struct DatabaseSettings: Sendable {
    public enum Driver: String, Sendable { case mariadb, sqlite }

    public var driver: Driver
    public var host: String
    public var port: Int
    public var name: String
    public var user: String
    public var password: String
    /// Upper bound of database connections per replica (`DB_CONNECTIONS`). Replicas times this value must stay below the
    /// database's `max_connections` (MariaDB default 151).
    public var connections: Int = DatabaseSettings.defaultConnections

    public static let defaultConnections = 32

    /// Fluent pools per event loop; every loop gets at least one connection.
    public static func connectionsPerEventLoop(total: Int, eventLoops: Int) -> Int {
        max(1, total / max(1, eventLoops))
    }

    public static func fromEnvironment(
        get: (String) -> String? = { Environment.get($0) }
    ) throws -> DatabaseSettings {
        DatabaseSettings(
            driver: Driver(rawValue: try RuntimeEnvironment.value("DATABASE_DRIVER", get: get) ?? "mariadb") ?? .mariadb,
            host: try RuntimeEnvironment.value("DB_HOST", get: get) ?? "127.0.0.1",
            port: try RuntimeEnvironment.value("DB_PORT", get: get).flatMap(Int.init) ?? 23306,
            name: try RuntimeEnvironment.value("DB_NAME", get: get) ?? "todo",
            user: try RuntimeEnvironment.value("DB_USER", get: get) ?? "todo",
            password: try RuntimeEnvironment.value("DB_PASSWORD", get: get) ?? "",
            connections: try RuntimeEnvironment.value("DB_CONNECTIONS", get: get).flatMap(Int.init).map { max(1, $0) }
                ?? defaultConnections
        )
    }
}

public func configure(_ app: Application) async throws {
    configureContent()
    try configureDatabase(app, settings: .fromEnvironment())
    configureMigrations(app)
    // Environment first, then settings stored by administrators (ADR 0025); replicas poll for later changes.
    let runtime = SettingsRuntime(app: app, keyRing: try .fromEnvironment(get: { Environment.get($0) }))
    app.settingsRuntime = runtime
    try await runtime.bootstrap()
    app.lifecycle.use(runtime)
    if app.environment == .production, app.settings.oauthIssuerIsLoopback {
        app.logger.warning("OAuth/MCP issuer is \(app.settings.oauthIssuer): MCP clients cannot connect. Set OAUTH_ISSUER (or RP_ORIGIN) to the public https URL.")
    }
    try routes(app)
    configureMaintenanceScheduler(app)
    try configurePushWorker(app)
    try configureMailWorker(app)
    configureWebhookWorker(app)
}

public func configureDatabase(_ app: Application, settings: DatabaseSettings) throws {
    switch settings.driver {
    case .sqlite:
        // Bounded lock waits and write-locking transactions: see SQLiteWriteLocking.swift.
        let stock: DatabaseConfigurationFactory = settings.name.isEmpty ? .sqlite(.memory) : .sqlite(.file(settings.name))
        app.databases.use(DatabaseConfigurationFactory { WriteLockingSQLiteConfiguration(base: stock.make()) }, as: .sqlite)
    case .mariadb:
        app.databases.use(
            .mysql(
                hostname: settings.host, port: settings.port,
                username: settings.user, password: settings.password,
                database: settings.name, tlsConfiguration: nil,
                maxConnectionsPerEventLoop: DatabaseSettings.connectionsPerEventLoop(
                    total: settings.connections, eventLoops: System.coreCount)
            ), as: .mysql)
    }
    // Change log hooks apply to every save/delete of projects and tasks, whichever route performs it.
    // Channel of a write (ADR 0046), stamped on new cards and activity events before anything else sees them.
    app.databases.middleware.use(ChannelStampMiddleware<TodoTask>())
    app.databases.middleware.use(ChannelStampMiddleware<ActivityEvent>())
    app.databases.middleware.use(ChannelStampMiddleware<ProjectActivityEvent>())
    app.databases.middleware.use(DoneTaskModeMiddleware())
    app.databases.middleware.use(SyncProjectMiddleware())
    app.databases.middleware.use(SyncTaskMiddleware())
    app.databases.middleware.use(SyncColumnMiddleware())
    app.databases.middleware.use(SyncLabelMiddleware())
    app.databases.middleware.use(SyncLabelLinkMiddleware())
    registerLiveMiddleware(app)
    // Outgoing webhook (ADR 0035): person actions bundle into the delivery buffer inside the writer's transaction.
    app.databases.middleware.use(WebhookTriggerMiddleware())
}

/// Migrations are registered but never run on `serve`; run `App migrate --yes` once per deployment.
public func configureMigrations(_ app: Application) {
    app.migrations.add(CreateInitialSchema())
    // Right after the tasks table: every later backfill that reads tasks through the model filters on deleted_at.
    app.migrations.add(AddTaskTrash())
    // Early like the trash column: later migrations read cards through the model.
    app.migrations.add(AddTaskMode())
    app.migrations.add(CreateCollaborationSchema())

    app.migrations.add(CreateOAuthSchema())
    app.migrations.add(AddOAuthClientCreatedAt())
    app.migrations.add(AddOAuthReuseAndRevocation())
    app.migrations.add(AddOAuthGrantLineage())
    app.migrations.add(AddOAuthRotatedFromIndex())
    app.migrations.add(AddOAuthGrantRunID())
    configureConnections(app)
    configureIdentity(app)
    configurePreferences(app)
    app.migrations.add(CreatePlanningExtension())
    app.migrations.add(AddScheduleToTaskPlanning())
    app.migrations.add(AddAutoStartToTaskPlanning())
    app.migrations.add(CreateAutoStartAccount())
    // Before anything later that reads task_planning through the model (it now selects start_on).
    app.migrations.add(AddStartOnToTaskPlanning())

    app.migrations.add(CreateDiscoverySchema())
    // Before label backfills: the model now selects the optional color field.
    app.migrations.add(AddDiscoveryLabelColor())
    app.migrations.add(CreateSharingSchema())
    // Before anything later that reads sharing_projects through the model (it now selects agent_start).
    app.migrations.add(AddAgentStartRule())
    app.migrations.add(CreateAgentSchema())
    configureAttachments(app)
    configureMaintenance(app)
    // Before the sync backfill: that migration reads tasks through the model, which now includes column_id.
    app.migrations.add(CreateProjectColumns())
    app.migrations.add(AddTaskAssignee())
    app.migrations.add(AddActivityChannel())
    app.migrations.add(AddTaskAssigneeConnection())
    app.migrations.add(AddProjectDetails())
    app.migrations.add(CreateSyncSchema())
    app.migrations.add(AddSyncRetentionSchema())
    app.migrations.add(WidenLongTextColumns())
    configureProjectState(app)
    configureChat(app)
    app.migrations.add(AddProjectActivityChannel())
    configureCommandCenter(app)
    configureProjectSync(app)
    configurePush(app)
    // After chat and push: it folds `chat_prefs` into its own table and reads the account settings.
    configureProjectNotify(app)
    configureMail(app)
    configureServerSettings(app)
    app.migrations.add(WidenServerSettingsValue())
    configureLive(app)
    app.migrations.add(AddCommentThreads())
    app.migrations.add(AddCommentAttachment())
    app.migrations.add(AddCommentReactions())
    app.migrations.add(AddBuildStatusCommit())
    configureActionRequests(app)
    configureSystemStatus(app)
    configureChannels(app)
    configureVoice(app)
    configureVoiceConversations(app)
    configureLiveSessions(app)
    configureSessionStatuses(app)
    configureSeats(app)
    app.migrations.add(CreateMachineReports())
    configureWebhook(app)
    app.migrations.add(AddAccountLock())
    app.migrations.add(AddPerformanceIndexes())
    app.migrations.add(AddSignOfLifeIndexes())
    configurePipeline(app)
    configureUsage(app)
    configureAssistant(app)
    configureAssistantChat(app)
    configureDeploy(app)
    app.migrations.add(AddRunnerBindingRevokedAt())
    // Last: appends label upserts to the change log (needs the sync tables and the discovery tables).
    app.migrations.add(BackfillLabelSync())
    app.migrations.add(CreateDotCalls())
    app.migrations.add(CreateUserAvatars())
    app.migrations.add(AddSelectionSubtrees())
    app.migrations.add(AddPushDeviceSession())
}

public func configureContent() {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .iso8601
    // Same content, same bytes: the list validators hash the body, and dictionary order is otherwise random.
    encoder.outputFormatting = [.sortedKeys]
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    ContentConfiguration.global.use(encoder: encoder, for: .json)
    ContentConfiguration.global.use(decoder: decoder, for: .json)
}
