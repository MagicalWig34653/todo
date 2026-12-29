import Fluent
import Vapor

// Compute devices (card 6C6FC1E0, ADR 0057, docs/LINUX-GERAETE.md): machines of the whole instance that run fixed test and
// build jobs. Own tables on purpose: a device token from here never reaches the Mac runner routes, and no account owns a device.

final class ComputeDevice: Model, @unchecked Sendable {
    static let schema = "compute_devices"
    @ID(key: .id) var id: UUID?
    @Field(key: "name") var name: String
    /// The administrator who added it; only for the record, the device belongs to the instance.
    @Field(key: "created_by") var createdBy: UUID
    @Field(key: "created_at") var createdAt: Date
    @OptionalField(key: "code_hash") var codeHash: String?
    @OptionalField(key: "code_expires_at") var codeExpiresAt: Date?
    @OptionalField(key: "token_hash") var tokenHash: String?
    @OptionalField(key: "revoked_at") var revokedAt: Date?
    @Field(key: "paused") var paused: Bool
    /// Emergency stop: the running job is ended with the next heartbeat.
    @Field(key: "stopping") var stopping: Bool
    /// `finish` (let the running job end) or `now`; set while the removal is on its way.
    @OptionalField(key: "removal") var removal: String?
    @OptionalField(key: "removed_at") var removedAt: Date?
    @OptionalField(key: "removed_counted") var removedCounted: Int?
    /// Comma separated kinds of parts the device could not remove.
    @OptionalField(key: "removed_left") var removedLeft: String?
    /// Lower limits wished by an administrator (JSON of `DeviceLimits`).
    @OptionalField(key: "wish") var wish: String?
    /// Last heartbeat (JSON of `DeviceReport`).
    @OptionalField(key: "report") var report: String?
    @OptionalField(key: "last_seen_at") var lastSeenAt: Date?
    @Field(key: "new_tests") var newTests: Bool
    @Field(key: "new_builds") var newBuilds: Bool
    /// From when on `newTests`/`newBuilds` count, and who set them (only projects that person may see).
    @OptionalField(key: "new_since") var newSince: Date?
    @OptionalField(key: "new_by") var newBy: UUID?
    init() {}
    init(name: String, createdBy: UUID, codeHash: String, codeExpiresAt: Date, now: Date) {
        self.name = name; self.createdBy = createdBy; self.createdAt = now
        self.codeHash = codeHash; self.codeExpiresAt = codeExpiresAt
        paused = false; stopping = false; newTests = false; newBuilds = false
    }
}

final class ComputeGrant: Model, @unchecked Sendable {
    static let schema = "compute_grants"
    @ID(key: .id) var id: UUID?
    @Field(key: "device_id") var deviceID: UUID
    @Field(key: "project_id") var projectID: UUID
    @Field(key: "tests") var tests: Bool
    @Field(key: "builds") var builds: Bool
    init() {}
    init(deviceID: UUID, projectID: UUID, tests: Bool, builds: Bool) {
        self.deviceID = deviceID; self.projectID = projectID; self.tests = tests; self.builds = builds
    }
}

final class ComputeJob: Model, @unchecked Sendable {
    static let schema = "compute_jobs"
    @ID(key: .id) var id: UUID?
    /// Only set for the self check of one device; other jobs go to any permitted device.
    @OptionalField(key: "target_id") var targetID: UUID?
    @OptionalField(key: "leased_to") var leasedTo: UUID?
    @OptionalField(key: "lease_until") var leaseUntil: Date?
    @OptionalField(key: "project_id") var projectID: UUID?
    @Field(key: "kind") var kind: String
    @OptionalField(key: "recipe") var recipe: String?
    @OptionalField(key: "clone_url") var cloneURL: String?
    @OptionalField(key: "commit_sha") var commit: String?
    @OptionalField(key: "directory") var directory: String?
    /// `queued`, `running` or `done`
    @Field(key: "state") var state: String
    @OptionalField(key: "outcome") var outcome: String?
    @OptionalField(key: "exit_code") var exitCode: Int?
    @OptionalField(key: "output") var output: String?
    @OptionalField(key: "seconds") var seconds: Int?
    @Field(key: "attempts") var attempts: Int
    @Field(key: "created_at") var createdAt: Date
    @OptionalField(key: "started_at") var startedAt: Date?
    @OptionalField(key: "finished_at") var finishedAt: Date?
    init() {}
    init(kind: String, now: Date) {
        self.kind = kind; state = "queued"; attempts = 0; createdAt = now
    }
}

struct CreateComputeDevices: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(ComputeDevice.schema).id()
            .field("name", .string, .required)
            .field("created_by", .uuid, .required)
            .field("created_at", .datetime, .required)
            .field("code_hash", .string)
            .field("code_expires_at", .datetime)
            .field("token_hash", .string)
            .field("revoked_at", .datetime)
            .field("paused", .bool, .required)
            .field("stopping", .bool, .required)
            .field("removal", .string)
            .field("removed_at", .datetime)
            .field("removed_counted", .int)
            .field("removed_left", .string)
            .field("wish", .sql(raw: "TEXT"))
            .field("report", .sql(raw: "TEXT"))
            .field("last_seen_at", .datetime)
            .field("new_tests", .bool, .required)
            .field("new_builds", .bool, .required)
            .field("new_since", .datetime)
            .field("new_by", .uuid)
            .create()
        try await db.schema(ComputeGrant.schema).id()
            .field("device_id", .uuid, .required, .references(ComputeDevice.schema, "id", onDelete: .cascade))
            .field("project_id", .uuid, .required, .references("projects", "id", onDelete: .cascade))
            .field("tests", .bool, .required)
            .field("builds", .bool, .required)
            .unique(on: "device_id", "project_id")
            .create()
        try await db.schema(ComputeJob.schema).id()
            .field("target_id", .uuid, .references(ComputeDevice.schema, "id", onDelete: .cascade))
            .field("leased_to", .uuid)
            .field("lease_until", .datetime)
            .field("project_id", .uuid, .references("projects", "id", onDelete: .cascade))
            .field("kind", .string, .required)
            .field("recipe", .string)
            .field("clone_url", .sql(raw: "TEXT"))
            .field("commit_sha", .string)
            .field("directory", .string)
            .field("state", .string, .required)
            .field("outcome", .string)
            .field("exit_code", .int)
            // The last 64 KiB of the job output; TEXT of MariaDB ends at 65535 bytes.
            .field("output", .sql(raw: "MEDIUMTEXT"))
            .field("seconds", .int)
            .field("attempts", .int, .required)
            .field("created_at", .datetime, .required)
            .field("started_at", .datetime)
            .field("finished_at", .datetime)
            .create()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(ComputeJob.schema).delete()
        try await db.schema(ComputeGrant.schema).delete()
        try await db.schema(ComputeDevice.schema).delete()
    }
}

struct DeviceLimits: Content, Equatable {
    var cpu: Int
    var ram: Int
    var disk: Int
    var when: String

    static let times = ["always", "night", "idle", "night-idle"]
    /// Same ranges as the device program.
    func validated() throws -> DeviceLimits {
        guard (10...90).contains(cpu), (10...90).contains(ram), (5...2000).contains(disk), Self.times.contains(when) else {
            throw Abort(.badRequest, reason: "invalid_limits")
        }
        return self
    }
}

struct DeviceReport: Content {
    var version: String
    var limits: DeviceLimits
    /// What was chosen on the device; `limits` is this lowered by the wish.
    var chosen: DeviceLimits?
    var recipes: [String]
    var runningJobIDs: [UUID]
    var diskUsedBytes: Int
    var cores: Int?
    var memoryGB: Int?
    /// Whether the device has applied a pause, so that it takes no new job.
    var paused: Bool?
    /// Name of the system, and the share of the whole machine that jobs use right now.
    var os: String?
    var cpuPercent: Int?
    var ramPercent: Int?
}

enum ComputeRecipes {
    static let all = ["python-unittest", "npm-test", "npm-build", "cargo-test", "cargo-build", "go-test", "go-build", "swift-test", "swift-build"]
    static func kind(of recipe: String) -> String { recipe == "npm-build" || recipe.hasSuffix("-build") ? "build" : "test" }
}
