import Crypto
import Fluent
import Vapor

struct AssistantClaimDTO: Content {
    let id: UUID
    let generation: Int
    let leaseUntil: Date
    let prompt: String
    let model: String?
    let maxChars: Int
}

struct AssistantJobHeartbeatDTO: Content {
    let leaseUntil: Date
    let cancelled: Bool
}

struct AssistantResultBody: Content {
    let generation: Int
    let ok: Bool
    let text: String?
    /// `limit` (usage limit reached) | `failed`
    let code: String?
    let retryAt: Date?
}

struct AssistantJobAck: Content {
    let id: UUID
    let state: String
}

/// Queue of questions for the runners (ADR 0051, same rules as voice jobs, ADR 0030): a runner answers its own account, a
/// released one (§10.6) everybody on the list; one live job per account, claims serialized on the account row, lease 60 s, generation fencing, expiry after 24 hours.
enum AssistantQueue {
    static let lease: TimeInterval = 60
    /// Without a `retryAt` from the runner a used-up subscription is tried again after this long.
    static let defaultLimitWait: TimeInterval = 900
    static let maxLimitWait: TimeInterval = 86_400

    // MARK: Which runner answers whom

    /// Devices that may answer: released by their owner, who must still be an administrator on the list.
    private static func released(db: any Database) async throws -> [RunnerDevice] {
        let ids = try await AssistantSharedRunner.query(on: db).all(\.$deviceID)
        guard !ids.isEmpty else { return [] }
        var result: [RunnerDevice] = []
        for device in try await RunnerDevice.query(on: db).filter(\.$id ~~ ids).filter(\.$revokedAt == nil).all() {
            guard let owner = try await User.find(device.ownerID, on: db), owner.isAdmin, !owner.isLocked,
                  try await AssistantChatService.isAvailable(owner, db: db) else { continue }
            result.append(device)
        }
        return result
    }

    /// The accounts whose questions this device answers: its owner, and for a released device everybody on the list.
    static func served(by device: RunnerDevice, db: any Database) async throws -> [UUID] {
        let id = try device.requireID()
        guard try await released(db: db).contains(where: { $0.id == id }) else { return [device.ownerID] }
        return Array(Set(try await AssistantAccess.query(on: db).all(\.$userID) + [device.ownerID]))
    }

    /// Runners for the assistant that answer this account: its own ones, and released ones when it is on the list.
    private static func runners(answering userID: UUID, db: any Database) async throws -> [RunnerDevice] {
        var devices = try await RunnerDevice.query(on: db).filter(\.$ownerID == userID).filter(\.$revokedAt == nil).all()
        if try await AssistantAccess.query(on: db).filter(\.$userID == userID).count() > 0 {
            devices += try await released(db: db)
        }
        return devices.filter { $0.tokenHash != nil && $0.effectiveCapabilities.contains(VoiceCapabilities.assistant) }
    }

    /// Same freshness as voice: the runner beats every 30 s.
    static func reachable(owner: UUID, db: any Database, now: Date = Date()) async throws -> Bool {
        try await runners(answering: owner, db: db).contains { ($0.lastSeenAt ?? .distantPast) >= now.addingTimeInterval(-VoiceService.freshness) }
    }

    /// Paired for this account at all, online or not.
    static func paired(owner: UUID, db: any Database) async throws -> Bool {
        try await !runners(answering: owner, db: db).isEmpty
    }

    // MARK: Expiry

    /// Questions older than 24 hours end as failed (`connection`). Idempotent; each job is re-read under its row lock.
    /// `owner` nil sweeps all accounts (worker).
    @discardableResult
    static func expireDue(owner: UUID?, db: any Database, now: Date = Date()) async throws -> Int {
        var query = AssistantJob.query(on: db).filter(\.$state ~~ ["queued", "claimed"]).filter(\.$expiresAt <= now)
        if let owner { query = query.filter(\.$userID == owner) }
        var count = 0
        for id in try await query.field(\.$id).all().map({ try $0.requireID() }) {
            let did = try await db.transaction { tx -> Bool in
                try await lockRow(table: AssistantJob.schema, id: id, on: tx)
                guard let job = try await AssistantJob.find(id, on: tx), !job.isEnded, job.expiresAt <= now else { return false }
                job.state = "expired"; job.errorCode = "expired"; job.leaseUntil = nil; job.endedAt = now
                try await job.save(on: tx)
                return true
            }
            if did { count += 1 }
        }
        return count
    }

    // MARK: Claim

    /// The oldest claimable job of the accounts the device serves, nil when there is none. Claimable: queued and not
    /// waiting for a limit, or claimed with a lapsed lease (take-over: generation + 1). One live job per account.
    /// The prompt is always built with the rights of the asking account.
    static func claim(device: RunnerDevice, db: any Database) async throws -> AssistantClaimDTO? {
        let owner = device.ownerID
        let deviceID = try device.requireID()
        try await expireDue(owner: nil, db: db)
        // Discover the lock set outside the transaction so it does not open a snapshot before the locks.
        let accountsToLock = Set(try await served(by: device, db: db))
        return try await db.transaction { tx -> AssistantClaimDTO? in
            // Claims lock accounts in the same order, then lock the device before any snapshot read. Otherwise a
            // concurrent heartbeat can change runner_devices before we write lastSeenAt (MariaDB error 1020).
            for id in accountsToLock.sorted(by: { $0.uuidString < $1.uuidString }) { try await lockRow(table: User.schema, id: id, on: tx) }
            guard let current = try await lockedFirst(RunnerDevice.self, column: "id", equals: deviceID, on: tx), current.revokedAt == nil,
                  let holder = try await User.find(owner, on: tx), !holder.isLocked else { throw Abort(.unauthorized) }
            guard current.effectiveCapabilities.contains(VoiceCapabilities.assistant) else { return nil }
            // Recheck the sharing scope after locking. Newly added accounts can be picked up on the next poll.
            let accounts = try await served(by: current, db: tx).filter(accountsToLock.contains)
            let now = Date()
            current.lastSeenAt = now
            try await current.save(on: tx)

            func claimable(_ j: AssistantJob) -> Bool {
                guard j.expiresAt > now, (j.notBefore ?? .distantPast) <= now else { return false }
                return j.state == "queued" || (j.state == "claimed" && (j.leaseUntil ?? .distantPast) <= now)
            }
            let open = try await AssistantJob.query(on: tx).filter(\.$userID ~~ accounts).filter(\.$state ~~ ["queued", "claimed"])
                .filter(\.$route == AssistantRouteName.runner)
                .sort(\.$createdAt).sort(\.$id).all()
            for next in open where claimable(next) {
                guard let user = try await User.find(next.userID, on: tx), !user.isLocked,
                      try await AssistantChatService.isAvailable(user, db: tx) else { continue }
                let live = try await AssistantJob.query(on: tx).filter(\.$userID == next.userID).filter(\.$state == "claimed")
                    .filter(\.$route == AssistantRouteName.runner)
                    .filter(\.$leaseUntil > now).count()
                guard live == 0 else { continue }
                let id = try next.requireID()
                try await lockRow(table: AssistantJob.schema, id: id, on: tx)
                guard let job = try await AssistantJob.find(id, on: tx), claimable(job),
                      let question = try await AssistantMessage.find(job.messageID, on: tx) else { continue }
                let built = try await AssistantPrompt.build(user: user, job: job, question: question, db: tx)
                job.state = "claimed"; job.deviceID = try current.requireID(); job.generation += 1
                job.leaseUntil = now.addingTimeInterval(lease); job.notBefore = nil
                job.progress = built.progress
                job.candidatesJSON = (try? JSONEncoder().encode(built.candidates)).flatMap { String(data: $0, encoding: .utf8) }
                try await job.save(on: tx)
                return AssistantClaimDTO(id: id, generation: job.generation, leaseUntil: job.leaseUntil ?? now, prompt: built.prompt,
                                         model: nil, maxChars: AssistantChatService.maxText)
            }
            return nil
        }
    }

    // MARK: Holder checks

    /// Loads a job for its holder. Another account sees 404; an ended job is 410 `job_ended`; a stale generation is 409
    /// (also for a former holder); any other device is 404; a lapsed lease is 410 `lease_lost`. Caller holds the row lock.
    static func holderJob(id: UUID, device: RunnerDevice, generation: Int, db: any Database, now: Date = Date()) async throws -> AssistantJob {
        let accounts = try await served(by: device, db: db)
        guard let job = try await AssistantJob.find(id, on: db), accounts.contains(job.userID) else { throw Abort(.notFound) }
        if job.isEnded { throw Abort(.gone, reason: "job_ended") }
        guard job.generation == generation else { throw Abort(.conflict, reason: "stale_generation") }
        guard job.deviceID == device.id else { throw Abort(.notFound) }
        guard let lease = job.leaseUntil, lease > now, job.expiresAt > now else { throw Abort(.gone, reason: "lease_lost") }
        return job
    }

    static func heartbeat(device: RunnerDevice, id: UUID, generation: Int, db: any Database) async throws -> AssistantJobHeartbeatDTO {
        try await expireDue(owner: nil, db: db)
        return try await db.transaction { tx in
            try await lockRow(table: AssistantJob.schema, id: id, on: tx)
            // The person withdrew the question: only the holder is told, so that the runner stops `claude`.
            if let job = try await AssistantJob.find(id, on: tx), job.state == "cancelled",
               job.generation == generation, job.deviceID == device.id {
                return AssistantJobHeartbeatDTO(leaseUntil: Date(), cancelled: true)
            }
            let job = try await holderJob(id: id, device: device, generation: generation, db: tx)
            job.leaseUntil = Date().addingTimeInterval(lease)
            try await job.save(on: tx)
            return AssistantJobHeartbeatDTO(leaseUntil: job.leaseUntil ?? Date(), cancelled: false)
        }
    }

    // MARK: Result

    static func digest(_ body: AssistantResultBody, text: String?) -> String {
        let parts = [body.ok ? "1" : "0", text ?? "", body.code ?? "", body.retryAt.map { String(Int($0.timeIntervalSince1970)) } ?? ""]
        return AttachmentChecksum.sha256(Data(parts.joined(separator: "\u{1F}").utf8))
    }

    /// Stores the answer of either way with its sources and proposal. Caller holds the job row lock.
    static func store(answer text: String, of job: AssistantJob, candidates: [AssistantCandidate], route: String, on tx: any Database) async throws {
        let now = Date()
        let split = AssistantActionBlock.split(text, candidates: candidates)
        // From the visible text only: the card named in the action block is shown by the proposal itself.
        let sources = AssistantPrompt.sources(in: split.text, candidates: candidates)
        let answer = AssistantMessage()
        answer.conversationID = job.conversationID; answer.userID = job.userID; answer.role = "assistant"; answer.route = route
        answer.text = AssistantPrompt.readable(split.text, candidates: candidates)
        if let p = split.proposal {
            var project: Project?
            if let id = p.card.projectID { project = try await Project.find(id, on: tx) }
            answer.action = AssistantAction(kind: p.kind, state: "proposed", text: AssistantPrompt.readable(p.text, candidates: candidates),
                                            taskID: p.card.id, taskTitle: p.card.title, projectID: p.card.projectID, projectName: project?.name)
        }
        answer.createdAt = now
        if !sources.isEmpty { answer.sourcesJSON = (try? JSONEncoder().encode(sources)).flatMap { String(data: $0, encoding: .utf8) } }
        try await answer.save(on: tx)
        if let conversation = try await AssistantConversation.find(job.conversationID, on: tx) {
            conversation.updatedAt = now
            try await conversation.save(on: tx)
        }
    }

    static func result(device: RunnerDevice, id: UUID, body: AssistantResultBody, db: any Database) async throws -> AssistantJobAck {
        let text: String?
        if body.ok {
            let t = (body.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !t.isEmpty, t.count <= AssistantChatService.maxText else { throw Abort(.badRequest, reason: "invalid_text") }
            text = t
        } else {
            guard body.code == "limit" || body.code == "failed" else { throw Abort(.badRequest, reason: "invalid_code") }
            text = nil
        }
        try await expireDue(owner: nil, db: db)
        let hash = digest(body, text: text)
        guard let initial = try await AssistantJob.find(id, on: db) else { throw Abort(.notFound) }
        return try await db.transaction { tx in
            // An answer references the asking account, which may belong to a different person than the device.
            try await lockReferencedUser(initial.userID, on: tx)
            try await lockRow(table: AssistantJob.schema, id: id, on: tx)
            // The runner repeats a result it did not see arrive.
            if let job = try await AssistantJob.find(id, on: tx), job.deviceID == device.id,
               job.generation == body.generation, job.resultHash == hash {
                return AssistantJobAck(id: id, state: job.state)
            }
            let job = try await holderJob(id: id, device: device, generation: body.generation, db: tx)
            guard let user = try await User.find(job.userID, on: tx), !user.isLocked else {
                // A locked own account means the device token is no good; somebody else's is just not ours any more.
                throw Abort(job.userID == device.ownerID ? .unauthorized : .notFound)
            }
            let now = Date()
            if body.ok, let text {
                let candidates = job.candidatesJSON.flatMap { $0.data(using: .utf8) }
                    .flatMap { try? JSONDecoder().decode([AssistantCandidate].self, from: $0) } ?? []
                try await store(answer: text, of: job, candidates: candidates, route: AssistantRouteName.runner, on: tx)
                job.state = "done"; job.leaseUntil = nil; job.endedAt = now
            } else if body.code == "limit" {
                // Back into the queue; handed out again after `retryAt` (generation + 1 on that claim).
                let wait = min(max(body.retryAt?.timeIntervalSince(now) ?? defaultLimitWait, 1), maxLimitWait)
                job.state = "queued"; job.leaseUntil = nil; job.progress = nil
                job.notBefore = now.addingTimeInterval(wait)
            } else {
                job.state = "failed"; job.errorCode = "runner_failed"; job.leaseUntil = nil; job.endedAt = now
            }
            job.resultHash = hash
            try await job.save(on: tx)
            return AssistantJobAck(id: id, state: job.state)
        }
    }
}
