import Fluent
import Vapor

struct DeviceHeartbeatResponse: Content {
    var paused: Bool?
    var command: String?
    var limits: DeviceLimits?
    var cancelJobIDs: [UUID]?
}

/// Exactly the fields of contracts/device-node.yaml: the device rejects a job with anything else.
struct DeviceJobOffer: Content {
    let id: UUID
    let kind: String
    var recipe: String? = nil
    var cloneURL: String? = nil
    var commit: String? = nil
    var directory: String? = nil
}

struct DeviceClaimRequest: Content { let recipes: [String] }

struct DeviceResultRequest: Content {
    let outcome: String
    let output: String
    var exitCode: Int?
    var seconds: Int?
}

struct DeviceRemovedRequest: Content {
    let counted: Int
    let left: [String]
}

struct ComputeController: RouteCollection {
    static let leaseSeconds: TimeInterval = 60
    static let maxAttempts = 5
    static let outputBytes = 64 * 1024
    static let serverPlaceholder = "__TODOLINO_SERVER__"

    func boot(routes: any RoutesBuilder) throws {
        let devices = routes.grouped("v1", "devices")
        devices.get(use: list)
        devices.post(use: add)
        devices.post("stop", use: stopAll)
        devices.post("jobs", use: queue)
        devices.get(":id", use: detail)
        devices.put(":id", use: change)
        devices.delete(":id", use: remove)
        devices.put(":id", "projects", use: setProjects)
        let node = routes.grouped("v1", "node")
        node.post("heartbeat", use: heartbeat)
        node.post("jobs", "claim", use: claim)
        // 64 KiB of output can be several times that as JSON.
        node.on(.POST, "jobs", ":id", "result", body: .collect(maxSize: "1mb"), use: result)
        node.post("removed", use: removed)
        routes.get("node", use: installer)
    }

    // MARK: Administrators

    private func service(_ req: Request) async throws -> ComputeService {
        ComputeService(user: try await req.requireAdmin(), db: req.db)
    }
    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        return id
    }

    @Sendable func list(_ req: Request) async throws -> DeviceListResponse { try await service(req).list() }
    @Sendable func detail(_ req: Request) async throws -> DeviceDetailResponse { try await service(req).detail(id(req)) }
    @Sendable func add(_ req: Request) async throws -> DeviceCodeResponse {
        let service = try await service(req)
        return try await service.add(req.content.decode(AddDeviceRequest.self), origin: req.application.settings.relyingPartyOrigin)
    }
    @Sendable func change(_ req: Request) async throws -> DeviceDetailResponse {
        let service = try await service(req)
        return try await service.change(id(req), req.content.decode(DeviceChangeRequest.self))
    }
    @Sendable func setProjects(_ req: Request) async throws -> DeviceDetailResponse {
        let service = try await service(req)
        return try await service.setProjects(id(req), req.content.decode(DeviceProjectsRequest.self))
    }
    @Sendable func remove(_ req: Request) async throws -> DeviceListResponse {
        try await service(req).remove(id(req), running: req.query[String.self, at: "running"] ?? "finish")
    }
    @Sendable func stopAll(_ req: Request) async throws -> DeviceListResponse { try await service(req).stopAll() }
    @Sendable func queue(_ req: Request) async throws -> DeviceJobDTO {
        let service = try await service(req)
        return try await service.queue(req.content.decode(DeviceJobRequest.self))
    }

    // MARK: Devices

    /// The device behind the bearer token; 401 once it was revoked or has removed itself.
    private func node(_ req: Request) async throws -> ComputeDevice {
        guard let token = req.headers.bearerAuthorization?.token,
              let device = try await ComputeDevice.query(on: req.db).filter(\.$tokenHash == AuthSupport.hash(token)).first(),
              device.revokedAt == nil, device.removedAt == nil
        else { throw Abort(.unauthorized) }
        return device
    }

    /// Redeems a device code (called by `POST /v1/runner/pair`); nil if the code is none of ours.
    static func pair(code: String, on db: any Database) async throws -> DeviceTokenResponse? {
        guard let found = try await ComputeDevice.query(on: db).filter(\.$codeHash == AuthSupport.hash(code)).first() else { return nil }
        return try await db.transaction { tx in
            try await lockRow(table: ComputeDevice.schema, id: found.id!, on: tx)
            guard let device = try await ComputeDevice.find(found.id!, on: tx), device.tokenHash == nil, device.revokedAt == nil,
                  (device.codeExpiresAt ?? .distantPast) > Date() else { throw Abort(.unauthorized) }
            let token = AuthSupport.randomToken()
            device.tokenHash = AuthSupport.hash(token)
            device.codeHash = nil
            device.codeExpiresAt = nil
            try await device.save(on: tx)
            return DeviceTokenResponse(deviceID: device.id!, token: token)
        }
    }

    @Sendable func heartbeat(_ req: Request) async throws -> DeviceHeartbeatResponse {
        let caller = try await node(req)
        var decoded = try req.content.decode(DeviceReport.self)
        guard decoded.version.count <= 20, decoded.runningJobIDs.count <= 4, decoded.recipes.count <= 50,
              decoded.diskUsedBytes >= 0, decoded.cores.map((1...4096).contains) ?? true,
              decoded.memoryGB.map((0...1_000_000).contains) ?? true,
              decoded.os.map({ $0.count <= 100 }) ?? true,
              decoded.cpuPercent.map((0...100).contains) ?? true, decoded.ramPercent.map((0...100).contains) ?? true,
              (try? decoded.limits.validated()) != nil, decoded.chosen.map({ (try? $0.validated()) != nil }) ?? true else { throw Abort(.badRequest, reason: "invalid_report") }
        decoded.recipes = decoded.recipes.filter(ComputeRecipes.all.contains)
        let report = decoded
        let stored = String(decoding: try JSONEncoder().encode(report), as: UTF8.self)
        return try await restartingOnConflict { try await req.db.transaction { db in
            try await lockRow(table: ComputeDevice.schema, id: caller.id!, on: db)
            guard let device = try await ComputeDevice.find(caller.id!, on: db), device.revokedAt == nil, device.removedAt == nil else {
                throw Abort(.unauthorized)
            }
            let now = ChannelService.now()
            device.report = stored
            device.lastSeenAt = now

            var cancel: [UUID] = []
            for jobID in report.runningJobIDs {
                guard let job = try await ComputeJob.find(jobID, on: db), job.state == "running", job.leasedTo == device.id,
                      try await Self.permitted(job, device: device, on: db) else {
                    cancel.append(jobID)
                    continue
                }
                job.leaseUntil = now.addingTimeInterval(Self.leaseSeconds)
                try await job.save(on: db)
            }
            var answer = DeviceHeartbeatResponse()
            if !cancel.isEmpty { answer.cancelJobIDs = cancel }
            if let wish = device.wish { answer.limits = try? JSONDecoder().decode(DeviceLimits.self, from: Data(wish.utf8)) }
            if device.paused || device.removal != nil { answer.paused = true }
            if let removal = device.removal {
                let busy = try await ComputeJob.query(on: db).filter(\.$leasedTo == device.id).filter(\.$state == "running")
                    .filter(\.$leaseUntil > now).count()
                if removal == "now" || (report.runningJobIDs.isEmpty && busy == 0) { answer.command = "remove" }
            } else if device.stopping {
                if report.runningJobIDs.isEmpty { device.stopping = false } else { answer.command = "stopJobs" }
            }
            try await device.save(on: db)
            return answer
        } }
    }

    /// Whether the project choice still allows this job on this device.
    private static func permitted(_ job: ComputeJob, device: ComputeDevice, on db: any Database) async throws -> Bool {
        if job.targetID != nil { return job.targetID == device.id }
        guard let projectID = job.projectID, let project = try await Project.find(projectID, on: db),
              let grant = try await ComputeService.grants(device, projects: [project], on: db)[projectID] else { return false }
        return job.kind == "build" ? grant.builds : grant.tests
    }

    @Sendable func claim(_ req: Request) async throws -> Response {
        let caller = try await node(req)
        let recipes = Set(try req.content.decode(DeviceClaimRequest.self).recipes)
        let offer: DeviceJobOffer? = try await restartingOnConflict { try await req.db.transaction { db in
            try await lockRow(table: ComputeDevice.schema, id: caller.id!, on: db)
            guard let device = try await ComputeDevice.find(caller.id!, on: db), device.revokedAt == nil, device.removedAt == nil else {
                throw Abort(.unauthorized)
            }
            guard !device.paused, !device.stopping, device.removal == nil else { return nil }
            let now = ChannelService.now()
            let open = try await ComputeJob.query(on: db).filter(\.$state != "done").sort(\.$createdAt).sort(\.$id).all()
            for candidate in open where candidate.state == "queued" || (candidate.leaseUntil ?? now) < now {
                guard candidate.recipe.map(recipes.contains) ?? true,
                      try await Self.permitted(candidate, device: device, on: db) else { continue }
                // Two devices may look at the same job: lock it and look again.
                try await lockRow(table: ComputeJob.schema, id: candidate.id!, on: db)
                guard let job = try await ComputeJob.find(candidate.id!, on: db),
                      job.state == "queued" || (job.state == "running" && (job.leaseUntil ?? now) < now) else { continue }
                guard job.attempts < Self.maxAttempts else {
                    job.state = "done"; job.outcome = "failed"; job.finishedAt = now
                    job.output = "Nicht zu Ende gekommen: mehrmals begonnen und liegen geblieben."
                    try await job.save(on: db)
                    continue
                }
                job.state = "running"
                job.leasedTo = device.id
                job.leaseUntil = now.addingTimeInterval(Self.leaseSeconds)
                job.attempts += 1
                job.startedAt = now
                try await job.save(on: db)
                if job.kind == "selfcheck" { return DeviceJobOffer(id: job.id!, kind: job.kind) }
                return DeviceJobOffer(id: job.id!, kind: job.kind, recipe: job.recipe, cloneURL: job.cloneURL,
                                      commit: job.commit, directory: job.directory)
            }
            return nil
        } }
        guard let offer else { return Response(status: .noContent) }
        return try await offer.encodeResponse(for: req)
    }

    @Sendable func result(_ req: Request) async throws -> HTTPStatus {
        let caller = try await node(req)
        guard let jobID = req.parameters.get("id", as: UUID.self) else { throw Abort(.badRequest) }
        let body = try req.content.decode(DeviceResultRequest.self)
        guard ["passed", "failed", "timedOut", "requeued", "rejected"].contains(body.outcome) else {
            throw Abort(.badRequest, reason: "invalid_outcome")
        }
        // Foreign text: only the end is kept, and secrets never reach the database.
        let tail = String(decoding: Array(body.output.utf8.suffix(Self.outputBytes)), as: UTF8.self)
        let output = SecretFilter.redactLong(tail)
        try await restartingOnConflict { try await req.db.transaction { db in
            try await lockRow(table: ComputeJob.schema, id: jobID, on: db)
            guard let job = try await ComputeJob.find(jobID, on: db), job.leasedTo == caller.id else {
                throw Abort(.conflict, reason: "job_not_leased")
            }
            // Sent again because the answer got lost: already stored.
            if job.state == "done" { return }
            guard job.state == "running" else { throw Abort(.conflict, reason: "job_not_leased") }
            job.leaseUntil = nil
            if body.outcome == "requeued" {
                job.state = "queued"
                job.leasedTo = nil
                // Given back on purpose, not lost.
                job.attempts = max(0, job.attempts - 1)
            } else {
                job.state = "done"
                job.outcome = body.outcome
                job.exitCode = body.exitCode
                job.output = output
                job.seconds = body.seconds
                job.finishedAt = ChannelService.now()
            }
            try await job.save(on: db)
        } }
        return .noContent
    }

    @Sendable func removed(_ req: Request) async throws -> HTTPStatus {
        let caller = try await node(req)
        let body = try req.content.decode(DeviceRemovedRequest.self)
        let kinds: Set<String> = ["dir", "file", "user", "mount", "service"]
        guard (0...1000).contains(body.counted), body.left.count <= min(100, body.counted), body.left.allSatisfy(kinds.contains) else {
            throw Abort(.badRequest, reason: "invalid_report")
        }
        try await req.db.transaction { db in
            try await lockRow(table: ComputeDevice.schema, id: caller.id!, on: db)
            guard let device = try await ComputeDevice.find(caller.id!, on: db) else { throw Abort(.unauthorized) }
            device.removedAt = ChannelService.now()
            device.removedCounted = body.counted
            device.removedLeft = body.left.isEmpty ? nil : body.left.sorted().joined(separator: ",")
            device.tokenHash = nil
            device.removal = nil
            try await ComputeService.requeue(of: device.id!, on: db)
            try await device.save(on: db)
        }
        return .noContent
    }

    /// The one-command installer (linux-node/build-installer.sh), with the public address of this server filled in.
    @Sendable func installer(_ req: Request) async throws -> Response {
        let settings = req.application.settings
        guard let script = try? String(contentsOfFile: settings.nodeInstallerFile, encoding: .utf8) else { throw Abort(.notFound) }
        return Response(status: .ok, headers: ["Content-Type": "text/x-shellscript; charset=utf-8", "Cache-Control": "no-store"],
                        body: .init(string: script.replacingOccurrences(of: Self.serverPlaceholder, with: settings.relyingPartyOrigin)))
    }
}
