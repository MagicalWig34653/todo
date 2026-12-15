import Fluent
import SQLKit
import Vapor

/// Background worker of the push outbox. Every replica runs one; a lease row in `maintenance_leases` (same table
/// and take-over rules as the cleanup scheduler, ADR 0019) lets exactly one of them work per interval. Per run:
/// 1. find new triggers (due reminders, open questions, pending reviews, comments) and enqueue them, deduplicated
///    by `(user_id, dedupe_key)`;
/// 2. send due outbox rows with retry/backoff;
/// 3. purge old finished rows.
/// Nothing here runs in the request path.
final class PushWorker: LifecycleHandler, @unchecked Sendable {
    static let jobName = "push-worker"

    struct Report: Equatable, Sendable {
        var enqueued = 0, sent = 0, skipped = 0, failed = 0, retried = 0, revokedDevices = 0, purged = 0
    }
    enum Outcome: Equatable, Sendable {
        case skipped
        case ran(Report)
        case failed(String)
    }

    let app: Application
    /// Tests inject a sender; in production the sender comes from `app.apnsSender` (hot-reloaded settings, ADR 0025).
    private let fixedSender: APNsSender?
    var sender: APNsSender? { fixedSender ?? app.apnsSender }
    /// Minimum seconds between two runs across all replicas.
    let interval: TimeInterval
    let leaseDuration: TimeInterval
    /// Triggers older than this are not announced any more (limits the burst after downtime or first activation).
    let lookback: TimeInterval
    let holder = UUID().uuidString
    private let lock = NSLock()
    private var task: Task<Void, Never>?

    init(app: Application, sender: APNsSender? = nil, interval: TimeInterval = 15, leaseDuration: TimeInterval = 120,
         lookback: TimeInterval = 6 * 3600) {
        self.app = app; self.fixedSender = sender; self.interval = interval; self.leaseDuration = leaseDuration; self.lookback = lookback
    }

    // MARK: Lifecycle

    func didBoot(_ application: Application) throws {
        guard CleanupScheduler.isServing(arguments: application.environment.arguments) else { return }
        start()
    }

    func shutdown(_ application: Application) {
        lock.lock(); let t = task; task = nil; lock.unlock()
        t?.cancel()
    }

    func start(initialDelay: TimeInterval? = nil) {
        lock.lock(); defer { lock.unlock() }
        guard task == nil else { return }
        let delay = initialDelay ?? Double.random(in: 5...15)
        let period = max(1, interval / 2)
        task = Task.detached { [self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            while !Task.isCancelled {
                _ = await runIfDue()
                try? await Task.sleep(nanoseconds: UInt64(period * Double.random(in: 0.9...1.1) * 1_000_000_000))
            }
        }
    }

    // MARK: One run

    func runIfDue() async -> Outcome {
        // Push may be switched on and off at runtime; while it is off nothing is enqueued or sent.
        guard sender != nil, let sql = app.db as? any SQLDatabase else { return .skipped }
        do { guard try await acquire(sql) else { return .skipped } }
        catch {
            app.logger.warning("push worker: lease check failed")
            return .failed("lease")
        }
        do {
            let report = try await tick(keepLease: { [self] in await renew(sql) })
            try await finish(sql, status: "ok", message: "enqueued \(report.enqueued), sent \(report.sent)")
            return .ran(report)
        } catch {
            // Error text of database/transport layers may contain identifiers; log only the type.
            app.logger.error("push worker: run failed (\(type(of: error)))")
            try? await finish(sql, status: "error", message: String(describing: type(of: error)))
            return .failed(String(describing: type(of: error)))
        }
    }

    func tick(now: Date = Date(), keepLease: (@Sendable () async -> Bool)? = nil) async throws -> Report {
        var report = Report()
        let db = app.db
        let candidates = try await Candidate.load(on: db)
        if !candidates.isEmpty {
            report.enqueued += try await PushTriggers(db: db, candidates: candidates, since: now.addingTimeInterval(-lookback), now: now).run()
        }
        guard let sender else { return report }
        let delivery = PushDelivery(db: db, sender: sender, clock: { now })
        let due = try await PushOutbox.query(on: db).filter(\.$state == "pending").filter(\.$nextAttemptAt <= now)
            .sort(\.$dueAt).sort(\.$id).limit(50).all()
        for row in due {
            if let keepLease, !(await keepLease()) { break }
            let result: PushDelivery.Result
            do { result = try await delivery.deliver(row) } catch {
                result = .init(state: row.attempts + 1 < PushDelivery.maxAttempts ? "pending" : "failed", error: "internal_error",
                               retryAfter: PushDelivery.backoff(attempt: row.attempts + 1))
            }
            row.attempts += 1; row.state = result.state; row.lastError = result.error
            if let after = result.retryAfter { row.nextAttemptAt = now.addingTimeInterval(after * Double.random(in: 0.9...1.1)) }
            try await row.save(on: db)
            report.revokedDevices += result.revoked
            switch result.state {
            case "sent": report.sent += 1
            case "pending": report.retried += 1
            case "failed":
                report.failed += 1
                app.logger.error("push worker: delivery failed category=\(row.category) reason=\(result.error ?? "unknown")")
            default: report.skipped += 1
            }
        }
        report.purged = try await purge(now: now)
        return report
    }

    /// Finished rows are kept for three days (they carry the dedupe keys), revoked devices for 30 days.
    private func purge(now: Date) async throws -> Int {
        let db = app.db
        let old = try await PushOutbox.query(on: db).filter(\.$state != "pending").filter(\.$createdAt < now.addingTimeInterval(-3 * 86_400)).count()
        if old > 0 {
            try await PushOutbox.query(on: db).filter(\.$state != "pending").filter(\.$createdAt < now.addingTimeInterval(-3 * 86_400)).delete()
        }
        try await PushDevice.query(on: db).filter(\.$revokedAt < now.addingTimeInterval(-30 * 86_400)).delete()
        try await VoIPDevice.query(on: db).filter(\.$revokedAt < now.addingTimeInterval(-30 * 86_400)).delete()
        return old
    }

    // MARK: Lease (same pattern as CleanupScheduler)

    private func databaseNow(_ sql: any SQLDatabase) async throws -> Int64 {
        let query = sql.dialect.name == "sqlite" ? "SELECT CAST(strftime('%s', 'now') AS INTEGER) AS t" : "SELECT UNIX_TIMESTAMP() AS t"
        guard let row = try await sql.raw(SQLQueryString(query)).first() else { throw Abort(.internalServerError) }
        return try row.decode(column: "t", as: Int64.self)
    }

    private func acquire(_ sql: any SQLDatabase) async throws -> Bool {
        if try await sql.raw("SELECT 1 AS x FROM maintenance_leases WHERE name = \(bind: Self.jobName)").first() == nil {
            let verb = sql.dialect.name == "sqlite" ? "INSERT OR IGNORE" : "INSERT IGNORE"
            try await sql.raw("""
                \(unsafeRaw: verb) INTO maintenance_leases (id, name, holder, expires_at, last_run_at, last_status, last_message)
                VALUES (\(bind: UUID()), \(bind: Self.jobName), '', 0, 0, 'never', '')
                """).run()
        }
        let now = try await databaseNow(sql)
        let due = now - Int64(interval)
        let until = now + Int64(leaseDuration)
        try await sql.raw("""
            UPDATE maintenance_leases SET holder = \(bind: holder), expires_at = \(bind: until)
            WHERE name = \(bind: Self.jobName) AND expires_at < \(bind: now) AND last_run_at <= \(bind: due)
            """).run()
        let row = try await sql.raw("SELECT holder FROM maintenance_leases WHERE name = \(bind: Self.jobName)").first()
        return try row?.decode(column: "holder", as: String.self) == holder
    }

    /// Extends the lease while this holder still owns it. False once another replica took it over, in which case
    /// the run must stop before it touches any further row.
    private func renew(_ sql: any SQLDatabase) async -> Bool {
        do {
            let until = try await databaseNow(sql) + Int64(leaseDuration)
            try await sql.raw("UPDATE maintenance_leases SET expires_at = \(bind: until) WHERE name = \(bind: Self.jobName) AND holder = \(bind: holder)").run()
            let row = try await sql.raw("SELECT holder FROM maintenance_leases WHERE name = \(bind: Self.jobName)").first()
            return try row?.decode(column: "holder", as: String.self) == holder
        } catch { return false }
    }

    private func finish(_ sql: any SQLDatabase, status: String, message: String) async throws {
        let now = try await databaseNow(sql)
        try await sql.raw("""
            UPDATE maintenance_leases SET holder = '', expires_at = 0, last_run_at = \(bind: now), last_status = \(bind: status),
            last_message = \(bind: message) WHERE name = \(bind: Self.jobName) AND holder = \(bind: holder)
            """).run()
    }
}

/// An account that has at least one active device, with its settings.
struct Candidate: Sendable {
    let user: User
    let prefs: PushPrefsDTO
    var id: UUID { user.id! }

    static func load(on db: any Database) async throws -> [Candidate] {
        let ids = Set(try await PushDevice.query(on: db).filter(\.$revokedAt == nil).all(\.$userID))
        guard !ids.isEmpty else { return [] }
        var result: [Candidate] = []
        for user in try await User.query(on: db).filter(\.$id ~~ Array(ids)).all() {
            result.append(Candidate(user: user, prefs: try await PushService.prefs(of: user.requireID(), on: db)))
        }
        return result
    }
}

/// Project choices read once per project (and run) for all accounts that can receive something.
actor NotifyPolicyCache {
    private var byProject: [UUID: [UUID: NotifyPolicy]] = [:]

    func policy(user: UUID, project: UUID, users: [UUID], db: any Database) async throws -> NotifyPolicy? {
        if let known = byProject[project] { return known[user] }
        let loaded = try await ProjectNotifyStore.policies(users: users, project: project, on: db)
        byProject[project] = loaded
        return loaded[user]
    }
}

/// Finds trigger events and writes outbox rows. Rights and responsibility (ADR 0043) are checked per recipient; the same
/// check is repeated when sending.
struct PushTriggers: Sendable {
    let db: any Database
    let candidates: [Candidate]
    let since: Date
    let now: Date

    func enabled(_ category: PushCategory) -> [Candidate] { candidates.filter { $0.prefs.categories[category.rawValue] == true } }

    /// Choices per project and account, read once per project and run (ADR 0053).
    private let choices = NotifyPolicyCache()

    /// The project choice that applies to this account (own or inherited); nil = the account settings decide.
    func policy(_ c: Candidate, _ projectID: UUID) async throws -> NotifyPolicy? {
        try await choices.policy(user: c.id, project: projectID, users: candidates.map(\.id), db: db)
    }

    /// Whether this account hears about a message of the category in the project: its project choice, else its account
    /// switch as before. `direct`: a question, review or plan is named for this person; `byAgent`: an agent wrote the comment.
    func allowed(_ c: Candidate, _ category: PushCategory, project: UUID, direct: Bool = true, byAgent: Bool = false) async throws -> Bool {
        if let policy = try await policy(c, project) { return policy.allows(NotifyKey(category), direct: direct, byAgent: byAgent) }
        return c.prefs.categories[category.rawValue] == true
    }

    /// An item handed to somebody later gets its own key per person: that person hears about it even if the account was
    /// told about the item before, and handing it back and forth announces it only once to each.
    static func key(_ base: String, assignedAt: Date?, to assignee: UUID?) -> String {
        guard assignedAt != nil, let assignee else { return base }
        return "\(base):to:\(assignee)"
    }

    func canRead(_ user: User, _ taskID: UUID, role: ProjectRole) async -> TodoTask? {
        try? await ProjectAccess(user: user, db: db).task(taskID, role: role)
    }

    /// Inserts the row unless the dedupe key exists for this account; returns whether it was new. With `revive`, a row that
    /// was dropped unsent because the item concerned somebody else at that moment is queued again.
    func enqueue(_ userID: UUID, _ category: PushCategory, _ event: PushEvent, key: String, revive: Bool = false) async throws -> Bool {
        try await enqueueRaw(userID, category, String(decoding: try JSONEncoder().encode(event), as: UTF8.self), key: key, revive: revive)
    }

    func enqueueRaw(_ userID: UUID, _ category: PushCategory, _ payload: String, key: String, revive: Bool = false) async throws -> Bool {
        if let known = try await PushOutbox.query(on: db).filter(\.$userID == userID).filter(\.$dedupeKey == key).first() {
            guard revive, known.state == "skipped", known.lastError == "no_longer_relevant" else { return false }
            known.state = "pending"; known.attempts = 0; known.lastError = nil; known.nextAttemptAt = now; known.dueAt = now
            // The item may have moved to another project in between.
            known.payload = payload
            try await known.save(on: db)
            return true
        }
        let row = PushOutbox()
        row.userID = userID; row.category = category.rawValue; row.dedupeKey = key
        row.payload = payload
        row.dueAt = now; row.state = "pending"; row.attempts = 0; row.nextAttemptAt = now
        do { try await row.save(on: db) } catch {
            // Lost a race with another writer on the unique key: that counts as already enqueued.
            if try await PushOutbox.query(on: db).filter(\.$userID == userID).filter(\.$dedupeKey == key).count() > 0 { return false }
            throw error
        }
        return true
    }

    func run() async throws -> Int {
        try await reminders() + assignments() + questions() + reviews() + plans() + comments() + projectChat() + roleRequests() + confirmations() + assistant() + dailyBriefs()
    }

    /// Assistant (§10.7, §10.10): an open access request reaches the administrators, its result the person, and an answer
    /// that took longer than 20 seconds its asker.
    private func assistant() async throws -> Int {
        let who = enabled(.assistant)
        guard !who.isEmpty else { return 0 }
        var count = 0
        func send(_ userID: UUID, _ event: String, _ subject: UUID, key: String) async throws {
            let payload = String(decoding: try JSONEncoder().encode(PushAssistantEvent(event: event, subjectID: subject)), as: UTF8.self)
            if try await enqueueRaw(userID, .assistant, payload, key: key) { count += 1 }
        }
        for r in try await AssistantAccessRequest.query(on: db).group(.or, { $0.filter(\.$createdAt >= since).filter(\.$decidedAt >= since) })
            .limit(200).all() {
            guard let rid = r.id else { continue }
            if let decided = r.decidedAt {
                guard decided >= since, who.contains(where: { $0.id == r.userID }) else { continue }
                try await send(r.userID, "decision", rid, key: "assistant:decision:\(rid):\(Int(decided.timeIntervalSince1970))")
            } else {
                for admin in who where admin.user.isAdmin { try await send(admin.id, "request", rid, key: "assistant:request:\(rid)") }
            }
        }
        for job in try await AssistantJob.query(on: db).filter(\.$state == "done").filter(\.$endedAt >= since).limit(200).all() {
            guard let jid = job.id, let ended = job.endedAt, ended.timeIntervalSince(job.createdAt) > 20,
                  who.contains(where: { $0.id == job.userID }) else { continue }
            try await send(job.userID, "answer", jid, key: "assistant:answer:\(jid)")
        }
        return count
    }

    private func reminders() async throws -> Int {
        guard !candidates.isEmpty, let sql = db as? any SQLDatabase else { return 0 }
        let ids = try await sql.raw("""
            SELECT p.id AS id FROM task_planning p JOIN tasks t ON t.id = p.id
            WHERE t.status <> 'done' AND p.reminders IS NOT NULL AND p.reminders <> '[]' LIMIT 5000
            """).all().map { try $0.decode(column: "id", as: UUID.self) }
        var count = 0
        let resolver = ResponsibilityResolver(db: db)
        for chunk in ids.chunked(into: 200) {
            for planning in try await TaskPlanning.query(on: db).filter(\.$id ~~ chunk).all() {
                let due = planning.reminders.filter { $0 <= now && $0 > since }
                guard !due.isEmpty, let taskID = planning.id, let task = try await TodoTask.find(taskID, on: db) else { continue }
                let recipient = try await resolver.reminderRecipient(task)
                guard let owner = candidates.first(where: { $0.id == recipient }),
                      await canRead(owner.user, taskID, role: .read) != nil,
                      try await allowed(owner, .reminders, project: task.projectID) else { continue }
                for at in due {
                    let secs = Int(at.timeIntervalSince1970.rounded(.down))
                    let event = PushEvent(kind: "reminder", taskID: taskID, projectID: task.projectID, subjectID: nil, at: secs)
                    if try await enqueue(owner.id, .reminders, event, key: "reminder:\(taskID):\(secs)") { count += 1 }
                }
            }
        }
        return count
    }

    static let assignmentPageSize = 200

    /// Being made responsible for a card (category `assignments`, default off): only the new person, never for taking the
    /// card oneself, at most once per person and card while the outbox row lives (see `purge`). The newest `task.assigned`
    /// event of a card tells who set the current person; a connection is not that person, so an agent handing work to its
    /// owner is announced.
    private func assignments() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let resolver = ResponsibilityResolver(db: db)
        let recipients = candidates.map { Optional($0.id) }
        var seen = Set<UUID>()
        var offset = 0
        // Only open cards of possible recipients, read to the end page by page: events that concern nobody here, or cards
        // announced earlier, must not push an assignment out of a fixed window. Events shifting between two pages are
        // caught by `seen` or by the next run.
        while true {
            let page = try await ActivityEvent.query(on: db)
                .join(TodoTask.self, on: \ActivityEvent.$taskID == \TodoTask.$id)
                .filter(\.$kind == "task.assigned").filter(\.$createdAt >= since)
                .filter(TodoTask.self, \.$assigneeID ~~ recipients).filter(TodoTask.self, \.$status != "done")
                .sort(\.$createdAt, .descending).sort(\.$id, .descending)
                .range(offset..<(offset + Self.assignmentPageSize)).all()
            let newest = try page.filter { seen.insert($0.taskID).inserted }.map { (event: $0, task: try $0.joined(TodoTask.self)) }
            try await resolver.load(projects: Set(newest.map(\.task.projectID)))
            for (e, task) in newest {
                guard let assignee = task.assigneeID, !(e.actorType == .person && e.actorID == assignee),
                      let c = candidates.first(where: { $0.id == assignee }),
                      try await resolver.isAssignable(assignee, to: .task, projectID: task.projectID),
                      try await allowed(c, .assignments, project: task.projectID) else { continue }
                let event = PushEvent(kind: "assignment", taskID: e.taskID, projectID: task.projectID, subjectID: nil, at: nil)
                if try await enqueue(c.id, .assignments, event, key: "assignment:\(e.taskID):to:\(assignee)", revive: true) { count += 1 }
            }
            guard page.count == Self.assignmentPageSize else { return count }
            offset += Self.assignmentPageSize
        }
    }

    private func questions() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let resolver = ResponsibilityResolver(db: db)
        let recent = try await TaskQuestion.query(on: db).filter(\.$state == "open")
            .group(.or) { $0.filter(\.$createdAt >= since).filter(\.$assignedAt >= since) }.limit(200).all()
        for q in recent {
            guard let qid = q.id, let task = try await TodoTask.find(q.taskID, on: db), let taskID = task.id else { continue }
            let audience = try await resolver.audience(of: q, task: task)
            for c in candidates where !(q.askedByType == .person && q.askedByID == c.id) {
                guard await canRead(c.user, taskID, role: .comment) != nil,
                      try await resolver.concerns(audience, userID: c.id, projectID: task.projectID),
                      try await allowed(c, .agentQuestions, project: task.projectID, direct: audience == .only(c.id)) else { continue }
                let event = PushEvent(kind: "question", taskID: taskID, projectID: task.projectID, subjectID: qid, at: nil)
                if try await enqueue(c.id, .agentQuestions, event, key: Self.key("question:\(qid)", assignedAt: q.assignedAt, to: q.assigneeID), revive: true) { count += 1 }
            }
        }
        return count
    }

    private func reviews() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let resolver = ResponsibilityResolver(db: db)
        let recent = try await TaskReview.query(on: db).filter(\.$state == "pending")
            .group(.or) { $0.filter(\.$createdAt >= since).filter(\.$assignedAt >= since) }.limit(200).all()
        for r in recent {
            guard let rid = r.id, let task = try await TodoTask.find(r.taskID, on: db), let taskID = task.id else { continue }
            // The responsible person is the only recipient; otherwise everybody who may decide (edit rights).
            let audience = try await resolver.audience(of: r, task: task)
            for c in candidates {
                if r.requestedByType == .person && r.requestedByID == c.id { continue }
                guard await canRead(c.user, taskID, role: .edit) != nil,
                      try await resolver.concerns(audience, userID: c.id, projectID: task.projectID),
                      try await allowed(c, .agentReviews, project: task.projectID, direct: audience == .only(c.id)) else { continue }
                let event = PushEvent(kind: "review", taskID: taskID, projectID: task.projectID, subjectID: rid, at: nil)
                if try await enqueue(c.id, .agentReviews, event, key: Self.key("review:\(rid)", assignedAt: r.assignedAt, to: r.reviewerID), revive: true) { count += 1 }
            }
        }
        return count
    }

    /// Plans waiting for approval (pipeline stage 2), category `agent_reviews`: everybody who may decide them (edit rights) in a
    /// project with an approval step that notifies, except the person who wrote the plan. One row per plan version.
    private func plans() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let waiting = try await TaskPlan.query(on: db).filter(\.$state == PlanState.proposed).filter(\.$writtenAt >= since).limit(200).all()
        let resolver = ResponsibilityResolver(db: db)
        for p in waiting {
            guard let planID = p.id, let task = try await TodoTask.find(p.taskID, on: db), let taskID = task.id,
                  try await PipelineSettingsStore.values(task.projectID, on: db).announcesWaitingPlans else { continue }
            let audience = try await resolver.audience(of: p, task: task)
            for c in candidates where !(p.authorType == .person && p.authorID == c.id) {
                guard await canRead(c.user, taskID, role: .edit) != nil,
                      try await resolver.concerns(audience, userID: c.id, projectID: task.projectID),
                      try await allowed(c, .agentReviews, project: task.projectID, direct: audience == .only(c.id)) else { continue }
                let event = PushEvent(kind: "plan", taskID: taskID, projectID: task.projectID, subjectID: planID, at: nil, version: p.version)
                if try await enqueue(c.id, .agentReviews, event, key: "plan:\(planID):\(p.version)") { count += 1 }
            }
        }
        return count
    }

    /// Opt-in daily brief (category `daily_brief`, default off): one row per account and UTC day, from the chosen hour on.
    /// Within the lookback only, so switching it on in the afternoon does not push a morning report. The payload is
    /// the day; the line (counts only) is computed when sending, after the same checks as every other category.
    private func dailyBriefs() async throws -> Int {
        let who = enabled(.dailyBrief)
        guard !who.isEmpty else { return 0 }
        let day = PushDailyBriefEvent.day(of: now)
        let payload = String(decoding: try JSONEncoder().encode(PushDailyBriefEvent(day: day)), as: UTF8.self)
        var count = 0
        for c in who {
            let scheduled = PushDailyBriefEvent.startOfDay(now).addingTimeInterval(Double(c.prefs.dailyBriefHour) * 3600)
            guard now >= scheduled, scheduled > since else { continue }
            if try await enqueueRaw(c.id, .dailyBrief, payload, key: "daily_brief:\(day)") { count += 1 }
        }
        return count
    }

    /// Open confirmation requests (ADR 0026) reach the account that must decide. The payload carries only the request id.
    private func confirmations() async throws -> Int {
        let who = enabled(.confirmations)
        guard !who.isEmpty else { return 0 }
        var count = 0
        for r in try await ActionRequest.query(on: db).filter(\.$state == "pending").filter(\.$createdAt >= since).filter(\.$expiresAt > now).limit(200).all() {
            guard let rid = r.id, let c = who.first(where: { $0.id == r.userID }) else { continue }
            let payload = String(decoding: try JSONEncoder().encode(PushConfirmationEvent(subjectID: rid)), as: UTF8.self)
            // Deletions of one connection announce once per hour, not once per file (card E0BAE513).
            let key = DeletionBundles.tools[r.tool] == nil ? "confirmation:\(rid)"
                : "confirmation:delete:\(r.grantID?.uuidString ?? "-"):\(r.tool):\(Int((r.createdAt ?? now).timeIntervalSince1970) / 3600)"
            if try await enqueueRaw(c.id, .confirmations, payload, key: key) { count += 1 }
        }
        return count
    }

    /// New card comments: people named with `@[Name](user:<id>)` (category `mentions`), then the task owner and everybody who
    /// commented on the task before (category `comments`). Never the author; a named person is told once, by the mention.
    private func comments() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let recent = try await ActivityEvent.query(on: db).filter(\.$kind == "comment.created").filter(\.$createdAt >= max(since, now.addingTimeInterval(-3600)))
            .limit(100).all()
        for e in recent {
            guard let commentID = e.subjectID, let task = try await TodoTask.find(e.taskID, on: db), let taskID = task.id else { continue }
            func isAuthor(_ c: Candidate) -> Bool { e.actorType == .person && e.actorID == c.id }
            var told = Set<UUID>()
            let comment = try await TaskComment.find(commentID, on: db)
            let mentioned = comment.map { ChatMentions.userIDs(in: $0.body) } ?? []
            let byAgent = comment?.authorKind == "agent"
            for c in candidates where mentioned.contains(c.id) && !isAuthor(c) {
                guard await canRead(c.user, taskID, role: .read) != nil,
                      try await allowed(c, .mentions, project: task.projectID) else { continue }
                told.insert(c.id)
                let event = PushEvent(kind: "mention", taskID: taskID, projectID: task.projectID, subjectID: commentID, at: nil)
                if try await enqueue(c.id, .mentions, event, key: "mention:\(commentID)") { count += 1 }
            }
            var participants: Set<UUID> = [task.ownerID]
            for prior in try await ActivityEvent.query(on: db).filter(\.$taskID == taskID).filter(\.$kind == "comment.created")
                .filter(\.$actorType == .person).all() { participants.insert(prior.actorID) }
            for c in candidates where participants.contains(c.id) && !isAuthor(c) && !told.contains(c.id) {
                guard await canRead(c.user, taskID, role: .read) != nil,
                      try await allowed(c, .comments, project: task.projectID, byAgent: byAgent) else { continue }
                let event = PushEvent(kind: "comment", taskID: taskID, projectID: task.projectID, subjectID: commentID, at: nil)
                if try await enqueue(c.id, .comments, event, key: "comment:\(commentID)") { count += 1 }
            }
        }
        return count
    }

    /// New project chat messages: named people always (category `mentions`), everybody else only when they switched the
    /// project chat on in `chat_prefs` (category `comments`). Never the author, never without read rights.
    private func projectChat() async throws -> Int {
        guard !candidates.isEmpty else { return 0 }
        var count = 0
        let recent = try await ProjectActivityEvent.query(on: db).filter(\.$kind == "comment.created")
            .filter(\.$createdAt >= max(since, now.addingTimeInterval(-3600))).limit(100).all()
        for e in recent {
            guard let commentID = e.subjectID, let comment = try await ProjectComment.find(commentID, on: db) else { continue }
            let projectID = e.projectID
            func isAuthor(_ c: Candidate) -> Bool { e.actorType == .person && e.actorID == c.id }
            func mayRead(_ c: Candidate) async -> Bool { (try? await ProjectAccess(user: c.user, db: db).project(projectID, role: .read)) != nil }
            let mentioned = ChatMentions.userIDs(in: comment.body)
            var told = Set<UUID>()
            for c in candidates where mentioned.contains(c.id) && !isAuthor(c) {
                guard try await allowed(c, .mentions, project: projectID), await mayRead(c) else { continue }
                told.insert(c.id)
                let payload = String(decoding: try JSONEncoder().encode(PushChatEvent(projectID: projectID, subjectID: commentID, mention: true)), as: UTF8.self)
                if try await enqueueRaw(c.id, .mentions, payload, key: "mention:\(commentID)") { count += 1 }
            }
            // Switching the project chat on does not announce the messages written before.
            for c in candidates where !isAuthor(c) && !told.contains(c.id) {
                guard let choice = try await policy(c, projectID), choice.allows(.projectChat), (e.createdAt ?? now) >= choice.changedAt else { continue }
                guard await mayRead(c) else { continue }
                let payload = String(decoding: try JSONEncoder().encode(PushChatEvent(projectID: projectID, subjectID: commentID, mention: false)), as: UTF8.self)
                if try await enqueueRaw(c.id, .comments, payload, key: "chat:\(commentID)") { count += 1 }
            }
        }
        return count
    }

    /// A role asked for in the project chat reaches whoever manages the project (category `confirmations`), never the
    /// asking person. Triggered by the `role.requested` event, so changing the asked role is announced again.
    private func roleRequests() async throws -> Int {
        let who = enabled(.confirmations)
        guard !who.isEmpty else { return 0 }
        var count = 0
        let recent = try await ProjectActivityEvent.query(on: db).filter(\.$kind == "role.requested")
            .filter(\.$createdAt >= since).sort(\.$createdAt, .descending).limit(100).all()
        for e in recent {
            guard let project = try await Project.find(e.projectID, on: db),
                  let ask = try await RoleRequest.query(on: db).filter(\.$userID == e.actorID).filter(\.$projectID == e.projectID).first() else { continue }
            let askID = try ask.requireID()
            let payload = String(decoding: try JSONEncoder().encode(PushRoleEvent(projectID: e.projectID, subjectID: askID, role: ask.role)), as: UTF8.self)
            for c in who where c.id != ask.userID {
                guard try await ChatService.manages(c.user, project, on: db) else { continue }
                if try await policy(c, e.projectID)?.mode == .muted { continue }
                if try await enqueueRaw(c.id, .confirmations, payload, key: "role_request:\(askID):\(ask.role)") { count += 1 }
            }
        }
        return count
    }
}

// MARK: - Wiring and admin command

func configurePushWorker(_ app: Application) throws {
    let cfg = app.settings.apns
    // The worker always exists: push can be enabled later in the PWA and then needs no restart.
    if cfg.enabled {
        app.apnsSender = try APNsSender.configured(cfg, client: app.client)
        app.logger.info("push enabled (APNs \(cfg.environment.rawValue) default, topics \(cfg.topics.joined(separator: ",")))")
    } else {
        app.logger.info("push disabled (enable it in the PWA settings or with APNS_ENABLED=true)")
    }
    app.lifecycle.use(PushWorker(app: app))
}

struct PushTestCommand: AsyncCommand {
    struct Signature: CommandSignature {
        @Argument(name: "account-id") var accountID: String
        @Flag(name: "yes", help: "Confirm that a test notification is sent to the devices of this account.")
        var yes: Bool
    }
    let help = "Send a generic test notification to all active devices of an account (needs APNS_ENABLED=true)."
    func run(using context: CommandContext, signature: Signature) async throws {
        guard let id = UUID(uuidString: signature.accountID) else { throw Abort(.badRequest, reason: "invalid_account_id") }
        guard context.isConfirmed(signature.yes) else { throw Abort(.badRequest, reason: "confirmation_required: pass --yes") }
        let app = context.application
        guard let sender = app.apnsSender else { throw Abort(.badRequest, reason: "push_disabled: set APNS_ENABLED=true and the APNS_* variables") }
        let devices = try await PushDevice.query(on: app.db).filter(\.$userID == id).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { throw Abort(.notFound, reason: "no_active_devices: the account has not registered a device") }
        for d in devices {
            let message = PushContent.testMessage(locale: d.locale)
            let outcome = await sender.send(to: d, payload: try message.payload(), priority: message.priority, ttl: message.ttl, collapseKey: nil)
            if case .revoke = outcome { d.revokedAt = Date(); try await d.save(on: app.db) }
            context.console.print("device \(d.id!) (\(d.platform), \(d.environment), \(d.bundleID)): \(outcome)")
        }
    }
}
