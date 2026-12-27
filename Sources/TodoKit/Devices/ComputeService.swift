import Fluent
import Vapor

struct DeviceJobDTO: Content {
    let id: UUID
    let projectID: UUID?
    /// Absent for projects the reader may not see.
    let projectName: String?
    let kind: String
    let recipe: String?
    let commit: String?
    let directory: String?
    let state: String
    let outcome: String?
    let exitCode: Int?
    let seconds: Int?
    let createdAt: String
    let startedAt: String?
    let finishedAt: String?
    /// Only in the device detail; secrets are already filtered.
    var output: String?
}

struct DeviceDTO: Content {
    let id: UUID
    let name: String
    /// `waiting` (code not used yet), `expired`, `online`, `offline`, `paused`, `removing`, `removed`, `revoked`
    let state: String
    let paused: Bool
    /// Only while paused: `requested`, `confirmed` (the device has it and, after a stop, nothing runs) or `unreachable`.
    let control: String?
    let lastSeenAt: String?
    let codeExpiresAt: String?
    let limits: DeviceLimits?
    /// What was chosen on the device: nothing above it is possible from here.
    let chosen: DeviceLimits?
    let cores: Int?
    let memoryGB: Int?
    let diskUsedBytes: Int?
    /// Name of the system and how much of the machine the jobs use right now, as the device reports them.
    let os: String?
    let cpuPercent: Int?
    let ramPercent: Int?
    let recipes: [String]
    let running: [DeviceJobDTO]
    /// Projects the reader may see that may use this device, out of `projectCount`.
    let allowedProjects: Int
    let projectCount: Int
    /// `passed`, `failed`, ... of the check queued when the device was added; absent until it ran.
    let selfCheck: String?
    let removedCounted: Int?
    let removedLeft: [String]
}

struct DeviceProjectDTO: Content {
    let projectID: UUID
    let name: String
    /// Without a public repository there is nothing to test or build.
    let repository: String?
    let tests: Bool
    let builds: Bool
}

struct DeviceListResponse: Content {
    let devices: [DeviceDTO]
    /// Every project the reader may see, all off: the choice offered before a device exists.
    let projects: [DeviceProjectDTO]
}

struct DeviceDetailResponse: Content {
    let device: DeviceDTO
    let projects: [DeviceProjectDTO]
    let newTests: Bool
    let newBuilds: Bool
    let jobs: [DeviceJobDTO]
}

struct DeviceCodeResponse: Content {
    let deviceID: UUID
    /// Shown once; usable once, ten minutes.
    let code: String
    let command: String
    let expiresAt: String
}

struct DeviceProjectChoice: Content {
    let projectID: UUID
    var tests: Bool?
    var builds: Bool?
}

struct AddDeviceRequest: Content {
    var name: String?
    var limits: DeviceLimits
    var projects: [DeviceProjectChoice]?
    var newTests: Bool?
    var newBuilds: Bool?
}

struct DeviceProjectsRequest: Content {
    var projects: [DeviceProjectChoice]?
    var newTests: Bool?
    var newBuilds: Bool?
}

struct DeviceChangeRequest: Content {
    var name: String?
    var paused: Bool?
    var limits: DeviceLimits?
}

struct DeviceJobRequest: Content {
    let projectID: UUID
    let recipe: String
    /// Without it the device takes the newest state of the default branch.
    var commit: String?
    var directory: String?
}

/// Shared by the web (administrator session) and MCP (scope `devices:write`, administrator).
struct ComputeService: Sendable {
    static let codeLifetime: TimeInterval = 600
    static let offlineAfter: TimeInterval = 60
    static let maxDevices = 50

    let user: User
    let db: any Database
    /// Over MCP: the projects the connection may reach.
    var allowed: Set<UUID>? = nil

    private var now: Date { ChannelService.now() }

    private func visibleProjects() async throws -> [Project] {
        var projects = try await ProjectAccess(user: user, db: db).visibleProjects()
        if let allowed { projects = projects.filter { allowed.contains($0.id!) } }
        return projects.sorted { ($0.name.lowercased(), $0.id!.uuidString) < ($1.name.lowercased(), $1.id!.uuidString) }
    }

    /// First public-looking repository of each project; the device clones without any login.
    static func cloneURLs(of projects: [UUID], on db: any Database) async throws -> [UUID: (key: String, url: String)] {
        var result: [UUID: (String, String)] = [:]
        for row in try await ProjectRepositoryBinding.query(on: db).filter(\.$projectID ~~ projects).sort(\.$repoKey).all() {
            guard result[row.projectID] == nil,
                  row.repoKey.range(of: #"^[a-z0-9][a-z0-9.-]*(/[a-z0-9_][a-z0-9._-]*)+\z"#, options: .regularExpression) != nil,
                  row.repoKey.split(separator: "/")[0].contains(".")
            else { continue }
            result[row.projectID] = (row.repoKey, "https://\(row.repoKey).git")
        }
        return result
    }

    private func device(_ id: UUID, on db: any Database) async throws -> ComputeDevice {
        guard let device = try await ComputeDevice.find(id, on: db) else { throw Abort(.notFound) }
        return device
    }

    // MARK: Read

    func list() async throws -> DeviceListResponse {
        let projects = try await visibleProjects()
        let repos = try await Self.cloneURLs(of: projects.map { $0.id! }, on: db)
        let devices = try await ComputeDevice.query(on: db).sort(\.$createdAt).sort(\.$id).all()
        var result: [DeviceDTO] = []
        for device in devices { result.append(try await dto(device, projects: projects)) }
        return DeviceListResponse(devices: result, projects: projects.map {
            DeviceProjectDTO(projectID: $0.id!, name: $0.name, repository: repos[$0.id!]?.key, tests: false, builds: false)
        })
    }

    func detail(_ id: UUID) async throws -> DeviceDetailResponse {
        let device = try await device(id, on: db)
        let projects = try await visibleProjects()
        let repos = try await Self.cloneURLs(of: projects.map { $0.id! }, on: db)
        let grants = try await Self.grants(device, projects: projects, on: db)
        let jobs = try await ComputeJob.query(on: db).group(.or) { $0.filter(\.$leasedTo == id).filter(\.$targetID == id) }
            .sort(\.$createdAt, .descending).limit(20).all()
        // Started but not taken yet: shown on every device that may take it.
        let waiting = try await ComputeJob.query(on: db).filter(\.$state == "queued").filter(\.$targetID == .null)
            .sort(\.$createdAt, .descending).limit(20).all().filter { job in
                guard let grant = job.projectID.flatMap({ grants[$0] }) else { return false }
                return job.kind == "build" ? grant.builds : grant.tests
            }
        let names = Dictionary(projects.map { ($0.id!, $0.name) }, uniquingKeysWith: { a, _ in a })
        return DeviceDetailResponse(
            device: try await dto(device, projects: projects),
            projects: projects.map {
                let grant = grants[$0.id!]
                return DeviceProjectDTO(projectID: $0.id!, name: $0.name, repository: repos[$0.id!]?.key,
                                        tests: grant?.tests ?? false, builds: grant?.builds ?? false)
            },
            newTests: device.newTests, newBuilds: device.newBuilds,
            jobs: (waiting + jobs.filter { $0.state != "queued" }).map { Self.jobDTO($0, names: names, output: true) })
    }

    private static func jobDTO(_ job: ComputeJob, names: [UUID: String], output: Bool = false) -> DeviceJobDTO {
        let name = job.projectID.flatMap { names[$0] }
        let visible = job.projectID == nil || name != nil
        return DeviceJobDTO(id: job.id!, projectID: visible ? job.projectID : nil, projectName: name, kind: job.kind,
                            recipe: job.recipe, commit: visible ? job.commit : nil, directory: visible ? job.directory : nil,
                            state: job.state, outcome: job.outcome, exitCode: job.exitCode, seconds: job.seconds,
                            createdAt: LiveSessionService.iso(job.createdAt), startedAt: job.startedAt.map(LiveSessionService.iso), finishedAt: job.finishedAt.map(LiveSessionService.iso),
                            output: output && visible ? job.output : nil)
    }

    /// Effective choice per project: the stored row, else the "new projects" switch for projects added after it was set.
    static func grants(_ device: ComputeDevice, projects: [Project], on db: any Database) async throws -> [UUID: (tests: Bool, builds: Bool)] {
        var result: [UUID: (tests: Bool, builds: Bool)] = [:]
        if let since = device.newSince, device.newTests || device.newBuilds, let by = device.newBy,
           let setter = try await User.find(by, on: db), setter.isAdmin, !setter.isLocked {
            let theirs = Set(try await ProjectAccess(user: setter, db: db).visibleProjects().map { $0.id! })
            for project in projects where theirs.contains(project.id!) && (project.createdAt ?? .distantPast) >= since {
                result[project.id!] = (device.newTests, device.newBuilds)
            }
        }
        let ids = Set(projects.map { $0.id! })
        for row in try await ComputeGrant.query(on: db).filter(\.$deviceID == device.id!).all() where ids.contains(row.projectID) {
            result[row.projectID] = (row.tests, row.builds)
        }
        return result
    }

    private func state(_ device: ComputeDevice) -> String {
        if device.removedAt != nil { return "removed" }
        if device.revokedAt != nil { return "revoked" }
        if device.tokenHash == nil { return (device.codeExpiresAt ?? .distantPast) > now ? "waiting" : "expired" }
        if device.removal != nil { return "removing" }
        if device.paused { return "paused" }
        return now.timeIntervalSince(device.lastSeenAt ?? .distantPast) > Self.offlineAfter ? "offline" : "online"
    }

    private func control(_ device: ComputeDevice, report: DeviceReport?) -> String? {
        guard device.paused, device.tokenHash != nil, device.removal == nil, device.removedAt == nil, device.revokedAt == nil else {
            return nil
        }
        if now.timeIntervalSince(device.lastSeenAt ?? .distantPast) > Self.offlineAfter { return "unreachable" }
        return report?.paused == true && !device.stopping ? "confirmed" : "requested"
    }

    /// A new pause is not confirmed by what the device reported before it.
    private static func pause(_ device: ComputeDevice) throws {
        if !device.paused, var report = device.report.flatMap({ try? JSONDecoder().decode(DeviceReport.self, from: Data($0.utf8)) }) {
            report.paused = nil
            device.report = String(decoding: try JSONEncoder().encode(report), as: UTF8.self)
        }
        device.paused = true
    }

    private func dto(_ device: ComputeDevice, projects: [Project]) async throws -> DeviceDTO {
        let id = device.id!
        let report = device.report.flatMap { try? JSONDecoder().decode(DeviceReport.self, from: Data($0.utf8)) }
        let names = Dictionary(projects.map { ($0.id!, $0.name) }, uniquingKeysWith: { a, _ in a })
        let running = try await ComputeJob.query(on: db).filter(\.$leasedTo == id).filter(\.$state == "running").sort(\.$createdAt).all()
        let check = try await ComputeJob.query(on: db).filter(\.$targetID == id).filter(\.$kind == "selfcheck").first()
        let grants = try await Self.grants(device, projects: projects, on: db)
        return DeviceDTO(
            id: id, name: device.name, state: state(device), paused: device.paused, control: control(device, report: report),
            lastSeenAt: device.lastSeenAt.map(LiveSessionService.iso),
            codeExpiresAt: device.tokenHash == nil ? device.codeExpiresAt.map(LiveSessionService.iso) : nil,
            limits: report?.limits, chosen: report.map { $0.chosen ?? $0.limits }, cores: report?.cores, memoryGB: report?.memoryGB,
            diskUsedBytes: report?.diskUsedBytes, os: report?.os, cpuPercent: report?.cpuPercent, ramPercent: report?.ramPercent, recipes: report?.recipes ?? [],
            running: running.map { Self.jobDTO($0, names: names) },
            allowedProjects: grants.values.filter { $0.tests || $0.builds }.count, projectCount: projects.count,
            selfCheck: check?.outcome, removedCounted: device.removedCounted,
            removedLeft: device.removedLeft?.split(separator: ",").map(String.init) ?? [])
    }

    // MARK: Write

    func add(_ request: AddDeviceRequest, origin: String) async throws -> DeviceCodeResponse {
        let limits = try request.limits.validated()
        let count = try await ComputeDevice.query(on: db).count()
        guard count < Self.maxDevices else { throw Abort(.conflict, reason: "too_many_devices") }
        let name = try AgentService.text(request.name?.isEmpty == false ? request.name! : "Linux-Gerät \(count + 1)", max: 60)
        let code = Self.newCode()
        let expires = now.addingTimeInterval(Self.codeLifetime)
        let device = ComputeDevice(name: name, createdBy: try user.requireID(), codeHash: AuthSupport.hash(code), codeExpiresAt: expires, now: now)
        // The choice is checked before anything is written.
        let choices = try await checked(request.projects ?? [])
        try await db.transaction { tx in
            try await device.save(on: tx)
            var service = self
            service = ComputeService(user: service.user, db: tx, allowed: service.allowed)
            try await service.apply(DeviceProjectsRequest(projects: choices, newTests: request.newTests, newBuilds: request.newBuilds), to: device)
            let check = ComputeJob(kind: "selfcheck", now: service.now)
            check.targetID = device.id
            try await check.save(on: tx)
        }
        // The code is typed on the device, so it stays out of command lines, shell history and process lists.
        let command = "curl -fsS \(origin)/node | sh -s -- --cpu \(limits.cpu) --ram \(limits.ram) --disk \(limits.disk) --when \(limits.when)"
        return DeviceCodeResponse(deviceID: device.id!, code: code, command: command, expiresAt: LiveSessionService.iso(expires))
    }

    /// 80 bit, without look-alikes, never starting with "-" (it is a command line argument).
    static func newCode() -> String {
        let alphabet = Array("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
        var random = SystemRandomNumberGenerator()
        return (0..<4).map { _ in String((0..<4).map { _ in alphabet.randomElement(using: &random)! }) }.joined(separator: "-")
    }

    private func checked(_ choices: [DeviceProjectChoice]) async throws -> [DeviceProjectChoice] {
        let visible = Set(try await visibleProjects().map { $0.id! })
        guard choices.allSatisfy({ visible.contains($0.projectID) }), Set(choices.map(\.projectID)).count == choices.count else {
            throw Abort(.notFound)
        }
        return choices
    }

    func setProjects(_ id: UUID, _ request: DeviceProjectsRequest) async throws -> DeviceDetailResponse {
        let choices = try await checked(request.projects ?? [])
        try await db.transaction { tx in
            try await lockRow(table: ComputeDevice.schema, id: id, on: tx)
            let service = ComputeService(user: user, db: tx, allowed: allowed)
            try await service.apply(DeviceProjectsRequest(projects: choices, newTests: request.newTests, newBuilds: request.newBuilds),
                                    to: try await service.device(id, on: tx))
        }
        return try await detail(id)
    }

    private func apply(_ request: DeviceProjectsRequest, to device: ComputeDevice) async throws {
        let deviceID = device.id!
        if request.newTests != nil || request.newBuilds != nil {
            // Projects the old switch already covered keep what they have.
            let all = try await Project.query(on: db).all()
            let current = try await Self.grants(device, projects: all, on: db)
            let stored = Set(try await ComputeGrant.query(on: db).filter(\.$deviceID == deviceID).all().map(\.projectID))
            for (projectID, grant) in current where !stored.contains(projectID) {
                try await ComputeGrant(deviceID: deviceID, projectID: projectID, tests: grant.tests, builds: grant.builds).save(on: db)
            }
            device.newTests = request.newTests ?? device.newTests
            device.newBuilds = request.newBuilds ?? device.newBuilds
            device.newSince = now
            device.newBy = try user.requireID()
            try await device.save(on: db)
        }
        let projects = try await visibleProjects()
        let effective = try await Self.grants(device, projects: projects, on: db)
        for choice in request.projects ?? [] {
            let row = try await ComputeGrant.query(on: db).filter(\.$deviceID == deviceID).filter(\.$projectID == choice.projectID).first()
                ?? ComputeGrant(deviceID: deviceID, projectID: choice.projectID,
                                tests: effective[choice.projectID]?.tests ?? false, builds: effective[choice.projectID]?.builds ?? false)
            row.tests = choice.tests ?? row.tests
            row.builds = choice.builds ?? row.builds
            try await row.save(on: db)
        }
    }

    func change(_ id: UUID, _ request: DeviceChangeRequest) async throws -> DeviceDetailResponse {
        let limits = try request.limits?.validated()
        try await db.transaction { tx in
            try await lockRow(table: ComputeDevice.schema, id: id, on: tx)
            let device = try await device(id, on: tx)
            guard device.removal == nil, device.removedAt == nil, device.revokedAt == nil else {
                throw Abort(.conflict, reason: "device_removed")
            }
            if let name = request.name { device.name = try AgentService.text(name, max: 60) }
            if let paused = request.paused {
                if paused {
                    try Self.pause(device)
                } else {
                    device.paused = false
                    device.stopping = false
                }
            }
            if let limits { device.wish = String(decoding: try JSONEncoder().encode(limits), as: UTF8.self) }
            try await device.save(on: tx)
        }
        return try await detail(id)
    }

    /// `finish` or `now`: the device removes itself. `revoke`: the access ends at once. A device that does not answer loses
    /// the access at once in every case. Called again on a removed or revoked device, the entry disappears.
    func remove(_ id: UUID, running: String) async throws -> DeviceListResponse {
        guard ["finish", "now", "revoke"].contains(running) else { throw Abort(.badRequest, reason: "invalid_arguments") }
        try await restartingOnConflict { try await db.transaction { tx in
            try await lockRow(table: ComputeDevice.schema, id: id, on: tx)
            let device = try await device(id, on: tx)
            let gone = device.removedAt != nil || device.revokedAt != nil
            if gone || device.tokenHash == nil {
                try await ComputeJob.query(on: tx).filter(\.$targetID == id).delete()
                try await ComputeGrant.query(on: tx).filter(\.$deviceID == id).delete()
                try await device.delete(on: tx)
                return
            }
            let offline = now.timeIntervalSince(device.lastSeenAt ?? .distantPast) > Self.offlineAfter
            if offline || running == "revoke" {
                device.revokedAt = now
                device.tokenHash = nil
                try await Self.requeue(of: id, on: tx)
            } else {
                device.removal = running
            }
            try await device.save(on: tx)
        } }
        return try await list()
    }

    /// Emergency stop for every device: nothing new starts, running jobs end and go back into the queue.
    func stopAll() async throws -> DeviceListResponse {
        for device in try await ComputeDevice.query(on: db).filter(\.$removedAt == nil).filter(\.$revokedAt == nil).all() {
            try Self.pause(device)
            device.stopping = true
            try await device.save(on: db)
        }
        return try await list()
    }

    func queue(_ request: DeviceJobRequest) async throws -> DeviceJobDTO {
        if let allowed, !allowed.contains(request.projectID) { throw Abort(.notFound) }
        let project = try await ProjectAccess(user: user, db: db).project(request.projectID, role: .edit)
        let directory = request.directory ?? ""
        guard ComputeRecipes.all.contains(request.recipe),
              request.commit.map({ $0.range(of: #"^[0-9a-f]{40}\z"#, options: .regularExpression) != nil }) ?? true,
              directory.count <= 200,
              directory.range(of: #"^([A-Za-z0-9_][A-Za-z0-9._-]*(/[A-Za-z0-9_][A-Za-z0-9._-]*)*)?\z"#, options: .regularExpression) != nil
        else { throw Abort(.badRequest, reason: "invalid_arguments") }
        guard let repository = try await Self.cloneURLs(of: [request.projectID], on: db)[request.projectID] else {
            throw Abort(.conflict, reason: "no_repository")
        }
        let job = ComputeJob(kind: ComputeRecipes.kind(of: request.recipe), now: now)
        job.projectID = request.projectID
        job.recipe = request.recipe
        job.cloneURL = repository.url
        job.commit = request.commit
        job.directory = directory
        try await job.save(on: db)
        return Self.jobDTO(job, names: [request.projectID: project.name])
    }

    static func requeue(of deviceID: UUID, on db: any Database) async throws {
        for job in try await ComputeJob.query(on: db).filter(\.$leasedTo == deviceID).filter(\.$state == "running").all() {
            job.state = "queued"
            job.leasedTo = nil
            job.leaseUntil = nil
            try await job.save(on: db)
        }
    }
}
