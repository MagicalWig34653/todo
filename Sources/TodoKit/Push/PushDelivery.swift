import Fluent
import Vapor

/// A notification ready for the wire (content depends on the device locale and the account's content setting).
struct PushMessage: Equatable, Sendable {
    var title: String
    var body: String
    var kind: String
    var taskID: UUID?
    var projectID: UUID?
    var subjectID: UUID?
    var badge: Int?
    var threadID: String?
    var category: String
    var priority: Int
    var ttl: TimeInterval
    /// Path in the PWA for exactly this entry (no host); only deploys have one so far.
    var url: String? = nil
    /// Gets through a Focus (`interruption-level: time-sensitive`); a muted phone stays silent. Security alarms only.
    var timeSensitive = false

    func payload() throws -> Data {
        var aps: [String: Any] = ["alert": ["title": title, "body": body], "sound": "default", "mutable-content": 1, "category": category]
        if kind == "question" || kind == "review" { aps["content-available"] = 1 }
        if timeSensitive { aps["interruption-level"] = "time-sensitive" }
        if let badge { aps["badge"] = badge }
        if let threadID { aps["thread-id"] = threadID }
        // Deep-link fields for the app (userInfo): identifiers only.
        var root: [String: Any] = ["aps": aps, "kind": kind]
        if let taskID { root["taskID"] = taskID.uuidString }
        if let projectID { root["projectID"] = projectID.uuidString }
        if let subjectID { root["subjectID"] = subjectID.uuidString }
        if let url { root["url"] = url }
        return try JSONSerialization.data(withJSONObject: root, options: [.sortedKeys])
    }
}

enum PushContent {

    static func isGerman(_ locale: String?) -> Bool { (locale ?? "de").lowercased().hasPrefix("de") }

    /// Text for the notification. Without `showContent` it is generic: task titles and prompts reach Apple's
    /// servers and the lock screen only when the account opted in (ADR 0021).
    static func message(for event: PushEvent, category: String, task: TodoTask, detail: String?, showContent: Bool,
                        locale: String?, badge: Int?, alarm: Bool = false, timeSensitive: Bool = false) -> PushMessage {
        let de = isGerman(locale)
        let title: String, body: String, cat: String, priority: Int, ttl: TimeInterval
        let name = task.title.shortened(80, singleLine: true)
        switch event.kind {
        case "reminder":
            (cat, priority, ttl) = ("TODO_REMINDER", 10, 12 * 3600)
            title = showContent ? name : (de ? "Erinnerung" : "Reminder")
            body = showContent ? (de ? "Erinnerung" : "Reminder") : (de ? "Eine Aufgabe ist fällig." : "A task is due.")
        case "question":
            (cat, priority, ttl) = ("TODO_QUESTION", 10, 24 * 3600)
            title = showContent ? (de ? "Rückfrage: " : "Question: ") + name : (de ? "Rückfrage vom Agenten" : "Question from the agent")
            body = showContent ? (detail ?? "").shortened(160, singleLine: true) : (de ? "Eine Aufgabe wartet auf deine Antwort." : "A task is waiting for your answer.")
        case "assignment":
            // Fixed text; with the content opt-in the card title, never anything else of the card.
            (cat, priority, ttl) = ("TODO_ASSIGNMENT", 10, 24 * 3600)
            title = showContent ? name : (de ? "Neue Zuständigkeit" : "New assignment")
            body = showContent ? (de ? "Dir zugewiesen" : "Assigned to you")
                : (de ? "Dir wurde eine Karte zugewiesen." : "A card was assigned to you.")
        case "plan":
            // Never the text of the plan: it may be long and sensitive. With the content opt-in the card title is shown.
            (cat, priority, ttl) = ("TODO_PLAN", 10, 24 * 3600)
            title = showContent ? "Plan: " + name : (de ? "Plan wartet auf Freigabe" : "Plan waiting for approval")
            body = de ? "Ein Plan wartet auf deine Freigabe." : "A plan is waiting for your approval."
        case "review":
            (cat, priority, ttl) = ("TODO_REVIEW", 10, 24 * 3600)
            title = showContent ? "Review: " + name : (de ? "Review bereit" : "Review ready")
            body = showContent ? (detail ?? "").shortened(160, singleLine: true) : (de ? "Ein Ergebnis wartet auf deine Prüfung." : "A result is waiting for your review.")
        case "mention":
            (cat, priority, ttl) = ("TODO_MENTION", 10, 24 * 3600)
            title = showContent ? (de ? "Erwähnt: " : "Mentioned: ") + name : (de ? "Du wurdest erwähnt" : "You were mentioned")
            body = de ? "In einer Karte hat dich jemand erwähnt." : "Somebody mentioned you on a card."
        default:
            (cat, priority, ttl) = ("TODO_COMMENT", 5, 12 * 3600)
            title = showContent ? (de ? "Kommentar: " : "Comment: ") + name : (de ? "Neuer Kommentar" : "New comment")
            body = showContent ? (de ? "Neuer Kommentar" : "New comment") : (de ? "Zu einer Aufgabe gibt es einen neuen Kommentar." : "A task has a new comment.")
        }
        // Card comments and mentions are one conversation per card (the Chat tab); everything else stacks per project.
        let thread = ["comment", "mention"].contains(event.kind) ? "task:\(event.taskID.uuidString)" : event.projectID.uuidString
        // A security alarm says so in the title; the text follows the content setting like any question.
        let alarmWord = de ? "Sicherheitsalarm" : "Security alarm"
        let shownTitle = alarm ? (showContent ? "\(alarmWord): \(name)" : alarmWord) : title
        return PushMessage(title: shownTitle, body: body.isEmpty ? shownTitle : body, kind: event.kind, taskID: event.taskID,
                           projectID: event.projectID, subjectID: event.subjectID, badge: badge,
                           threadID: thread, category: cat, priority: priority, ttl: ttl, timeSensitive: timeSensitive)
    }

    static func testMessage(locale: String?) -> PushMessage {
        let de = isGerman(locale)
        return PushMessage(title: "Todolino", body: de ? "Testbenachrichtigung: Push funktioniert." : "Test notification: push works.",
                           kind: "test", taskID: nil, projectID: nil, subjectID: nil, badge: nil, threadID: nil,
                           category: "TODO_TEST", priority: 5, ttl: 300)
    }
}

/// Sends one outbox row. Rights and object state are checked again here (not only at enqueue time): a revoked
/// share, a deleted task, an answered question or a decided review turns the row into `skipped`.
struct PushDelivery: Sendable {
    static let maxAttempts = 6

    struct Result: Equatable, Sendable {
        var state: String
        var error: String?
        var retryAfter: TimeInterval?
        var revoked = 0
        var delivered = 0
    }

    let db: any Database
    let sender: APNsSender
    /// Injectable clock (tests, worker tick).
    var clock: @Sendable () -> Date = { Date() }

    static func backoff(attempt: Int) -> TimeInterval { min(3600, 30 * pow(2, Double(max(0, attempt - 1)))) }

    static func requiredRole(_ kind: String) -> ProjectRole {
        switch kind {
        case "question": return .comment
        case "review", "plan": return .edit
        default: return .read
        }
    }

    /// nil when the event must no longer be delivered.
    func resolve(_ event: PushEvent, user: User, policy: NotifyPolicy? = nil) async throws -> (task: TodoTask, detail: String?)? {
        guard let task = try? await ProjectAccess(user: user, db: db).task(event.taskID, role: Self.requiredRole(event.kind)),
              task.projectID == event.projectID || event.kind == "reminder" else { return nil }
        // Responsibility may have changed since the row was queued (ADR 0043).
        let resolver = ResponsibilityResolver(db: db)
        let userID = try user.requireID()
        func concerns(_ audience: Audience) async throws -> Bool {
            try await resolver.concerns(audience, userID: userID, projectID: task.projectID)
        }
        switch event.kind {
        case "assignment":
            guard task.status != "done", task.assigneeID == userID, policy?.allows(.assignments) ?? true,
                  try await resolver.isAssignable(userID, to: .task, projectID: task.projectID) else { return nil }
            return (task, nil)
        case "reminder":
            guard task.status != "done", policy?.allows(.reminders) ?? true, try await resolver.reminderRecipient(task) == userID,
                  let p = try await TaskPlanning.find(event.taskID, on: db),
                  p.reminders.contains(where: { Int($0.timeIntervalSince1970.rounded(.down)) == event.at }) else { return nil }
            return (task, nil)
        case "question":
            guard let id = event.subjectID, let q = try await TaskQuestion.find(id, on: db), q.state == "open" else { return nil }
            let audience = try await resolver.audience(of: q, task: task)
            guard try await concerns(audience), policy?.allows(.agentQuestions, direct: audience == .only(userID)) ?? true else { return nil }
            return (task, q.prompt)
        case "review":
            guard let id = event.subjectID, let r = try await TaskReview.find(id, on: db), r.state == "pending" else { return nil }
            let audience = try await resolver.audience(of: r, task: task)
            guard try await concerns(audience), policy?.allows(.agentReviews, direct: audience == .only(userID)) ?? true else { return nil }
            return (task, r.summary)
        case "plan":
            // Decided, replaced by a newer version or switched off in the meantime: nothing to announce any more.
            guard let id = event.subjectID, let plan = try await TaskPlan.find(id, on: db), plan.taskID == task.id, plan.state == PlanState.proposed,
                  plan.version == event.version, try await PipelineSettingsStore.values(task.projectID, on: db).announcesWaitingPlans else { return nil }
            let audience = try await resolver.audience(of: plan, task: task)
            guard try await concerns(audience), policy?.allows(.agentReviews, direct: audience == .only(userID)) ?? true else { return nil }
            return (task, nil)
        case "comment":
            var byAgent = false
            if let id = event.subjectID, let comment = try await TaskComment.find(id, on: db) { byAgent = comment.authorKind == "agent" }
            guard policy?.allows(.comments, byAgent: byAgent) ?? true else { return nil }
            return (task, nil)
        case "mention":
            guard let id = event.subjectID, try await TaskComment.find(id, on: db) != nil, policy?.allows(.mentions) ?? true else { return nil }
            return (task, nil)
        default:
            return nil
        }
    }

    /// Whether the event is a security alarm, and whether it is time-sensitive: only a question asked by a
    /// connection of the recipient, so nobody else's agent can break through a Focus (same rule as calls).
    private func alarmMark(for event: PushEvent, recipient: UUID) async throws -> (marked: Bool, timeSensitive: Bool) {
        guard event.kind == "question", let id = event.subjectID, let q = try await TaskQuestion.find(id, on: db), q.alarm == true
        else { return (false, false) }
        guard q.askedByType == .integration else { return (true, false) }
        return (true, try await OAuthGrant.find(q.askedByID, on: db)?.userID == recipient)
    }

    func badge(for user: User) async -> Int? {
        let service = WorkflowService(user: user, db: db)
        guard let q = try? await service.questions(projectID: nil, taskID: nil, state: "open", limit: 100),
              let r = try? await service.reviews(projectID: nil, state: "pending", limit: 100) else { return nil }
        let c = (try? await DeletionBundles.entryCount(user: user, on: db)) ?? 0
        let mine = (try? await concerning(user, questions: q.map(\.id), reviews: r.map(\.id))) ?? q.count + r.count
        return mine + c
    }

    /// Of the listed open items, those that are not somebody else's responsibility.
    private func concerning(_ user: User, questions: [UUID], reviews: [UUID]) async throws -> Int {
        let resolver = ResponsibilityResolver(db: db)
        let userID = try user.requireID()
        var tasks: [UUID: TodoTask] = [:]
        func task(_ id: UUID) async throws -> TodoTask? {
            if let known = tasks[id] { return known }
            let found = try await TodoTask.find(id, on: db)
            tasks[id] = found
            return found
        }
        var count = 0
        for q in questions.isEmpty ? [] : try await TaskQuestion.query(on: db).filter(\.$id ~~ questions).all() {
            guard let t = try await task(q.taskID) else { continue }
            if try await resolver.concerns(resolver.audience(of: q, task: t), userID: userID, projectID: t.projectID) { count += 1 }
        }
        for r in reviews.isEmpty ? [] : try await TaskReview.query(on: db).filter(\.$id ~~ reviews).all() {
            guard let t = try await task(r.taskID) else { continue }
            if try await resolver.concerns(resolver.audience(of: r, task: t), userID: userID, projectID: t.projectID) { count += 1 }
        }
        return count
    }

    /// Fixed text, no content (ADR 0026): the request itself is read in the app after sign-in.
    /// Card 5DE65616: a sign-in request of the brain names the connection, so the person knows what waits without opening the app.
    static func confirmationText(_ request: ActionRequest, german de: Bool) -> (title: String, body: String) {
        if request.tool == ConnectionRequestService.tool, let name = request.args["name"], !name.isEmpty {
            let renew = request.args["grantID"] != nil, warned = request.impact.excess?.isEmpty == false
            return de ? ("Verbindung anmelden", (warned ? "Achtung, mehr Zugriff als das Brain. " : "")
                            + (renew ? "Das Brain möchte „\(name)“ neu anmelden. Tippe zum Bestätigen oder Ablehnen."
                                     : "Das Brain möchte die Verbindung „\(name)“ anlegen. Tippe zum Bestätigen oder Ablehnen."))
                      : ("Connection sign-in", (warned ? "Warning, more access than the brain has. " : "")
                            + (renew ? "The brain wants to sign in “\(name)” again. Tap to confirm or reject."
                                     : "The brain wants to create the connection “\(name)”. Tap to confirm or reject."))
        }
        return de ? ("Bestätigung nötig", "Ein Agent wartet auf deine Bestätigung.") : ("Confirmation needed", "An agent is waiting for your confirmation.")
    }

    private func deliverConfirmation(_ row: PushOutbox, user: User, prefs: PushPrefsDTO) async throws -> Result {
        guard let data = row.payload.data(using: .utf8), let event = try? JSONDecoder().decode(PushConfirmationEvent.self, from: data) else {
            return Result(state: "failed", error: "invalid_payload")
        }
        guard let request = try await ActionRequest.find(event.subjectID, on: db), request.userID == row.userID,
              request.state == "pending", request.expiresAt > Date() else { return Result(state: "skipped", error: "no_longer_relevant") }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let badge = prefs.badge ? await badge(for: user) : nil
        return try await fanOut(row, to: devices) { device in
            let de = PushContent.isGerman(device.locale)
            let text = Self.confirmationText(request, german: de)
            return PushMessage(title: text.title, body: text.body,
                kind: "action_request", taskID: nil, projectID: nil, subjectID: event.subjectID, badge: badge, threadID: nil,
                category: "TODO_CONFIRMATION", priority: 10, ttl: 24 * 3600)
        }
    }

    /// The daily brief line holds counts only (no titles, no project names), so it is sent whatever `showContent` says.
    /// A row of an earlier day is dropped instead of reporting stale numbers.
    private func deliverDailyBrief(_ row: PushOutbox, user: User, prefs: PushPrefsDTO) async throws -> Result {
        guard let data = row.payload.data(using: .utf8), let event = try? JSONDecoder().decode(PushDailyBriefEvent.self, from: data) else {
            return Result(state: "failed", error: "invalid_payload")
        }
        let now = clock()
        guard event.day == PushDailyBriefEvent.day(of: now) else { return Result(state: "skipped", error: "no_longer_relevant") }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let line = try await DailyBriefService(user: user, db: db, clock: clock).build(format: "line").line
        let badge = prefs.badge ? await badge(for: user) : nil
        return try await fanOut(row, to: devices) { device in
            let de = PushContent.isGerman(device.locale)
            return PushMessage(title: de ? "Tagesbericht" : "Daily brief", body: line, kind: "daily_brief", taskID: nil, projectID: nil,
                subjectID: nil, badge: badge, threadID: nil, category: "TODO_DAILY_BRIEF", priority: 5, ttl: 12 * 3600)
        }
    }

    /// Project chat message (`PushChatEvent`): rights, the comment and (without a mention) the opt-in are checked again.
    /// Text without the content opt-in is generic; with it the project name, never the message.
    private func deliverChat(_ row: PushOutbox, event: PushChatEvent, user: User, prefs: PushPrefsDTO, policy: NotifyPolicy?) async throws -> Result {
        guard let project = try? await ProjectAccess(user: user, db: db).project(event.projectID, role: .read),
              try await ProjectComment.find(event.subjectID, on: db) != nil else { return Result(state: "skipped", error: "no_longer_relevant") }
        // A mention needs no opt-in; the rest of the chat only comes with the project chat switched on in the project choice.
        guard event.mention ? (policy?.allows(.mentions) ?? true) : (policy?.allows(.projectChat) ?? false) else {
            return Result(state: "skipped", error: "no_longer_relevant")
        }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let badge = prefs.badge ? await badge(for: user) : nil
        return try await fanOut(row, to: devices) { device in
            let de = PushContent.isGerman(device.locale)
            let name = project.name.shortened(80, singleLine: true)
            let title = event.mention ? (prefs.showContent ? (de ? "Erwähnt: " : "Mentioned: ") + name : (de ? "Du wurdest erwähnt" : "You were mentioned"))
                : (prefs.showContent ? (de ? "Projekt-Chat: " : "Project chat: ") + name : (de ? "Neue Nachricht im Projekt-Chat" : "New project chat message"))
            let text = event.mention ? (de ? "Im Projekt-Chat hat dich jemand erwähnt." : "Somebody mentioned you in the project chat.")
                : (de ? "Im Projekt-Chat gibt es eine neue Nachricht." : "The project chat has a new message.")
            return PushMessage(title: title, body: text, kind: "chat", taskID: nil, projectID: event.projectID, subjectID: event.subjectID,
                badge: badge, threadID: "chat:\(event.projectID.uuidString)", category: "TODO_CHAT", priority: event.mention ? 10 : 5, ttl: 12 * 3600)
        }
    }

    /// Sends one row to every device of the account: dead tokens are revoked, transient failures retried with backoff.
    private func fanOut(_ row: PushOutbox, to devices: [PushDevice], message: (PushDevice) -> PushMessage) async throws -> Result {
        var result = Result(state: "sent")
        var retry: String?, permanent: String?
        for device in devices {
            let message = message(device)
            let outcome = await sender.send(to: device, payload: try message.payload(), priority: message.priority,
                                            ttl: message.ttl, collapseKey: row.dedupeKey)
            switch outcome {
            case .delivered: result.delivered += 1
            case .revoke: device.revokedAt = Date(); try await device.save(on: db); result.revoked += 1
            case .retry(let why): retry = why
            case .permanent(let why): permanent = why
            }
        }
        if let retry, row.attempts + 1 < Self.maxAttempts {
            return Result(state: "pending", error: retry, retryAfter: Self.backoff(attempt: row.attempts + 1), revoked: result.revoked, delivered: result.delivered)
        }
        if let why = retry ?? permanent, result.delivered == 0 { result.state = "failed"; result.error = why }
        else if result.delivered == 0 { result.state = "skipped"; result.error = "all_devices_revoked" }
        return result
    }

    /// Fixed texts: no question, no answer, no name unless the account opted into content.
    private func deliverAssistant(_ row: PushOutbox, event: PushAssistantEvent, user: User, prefs: PushPrefsDTO) async throws -> Result {
        let gone = Result(state: "skipped", error: "no_longer_relevant")
        var name: String?, approved = false, thread: String?
        switch event.event {
        case "answer":
            guard let job = try await AssistantJob.find(event.subjectID, on: db), job.userID == row.userID,
                  try await AssistantChatService.isAvailable(user, db: db) else { return gone }
            thread = job.conversationID.uuidString
        case "request":
            guard user.isAdmin, let request = try await AssistantAccessRequest.find(event.subjectID, on: db), request.decidedAt == nil
            else { return gone }
            name = try await User.find(request.userID, on: db)?.displayName
        case "decision":
            guard let request = try await AssistantAccessRequest.find(event.subjectID, on: db), request.userID == row.userID,
                  let result = request.approved else { return gone }
            approved = result
        default:
            return Result(state: "failed", error: "invalid_payload")
        }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let badge = prefs.badge ? await badge(for: user) : nil
        return try await fanOut(row, to: devices) { device in
            let de = PushContent.isGerman(device.locale)
            let who = prefs.showContent ? name.map { $0.shortened(60, singleLine: true) } : nil
            let text: (title: String, body: String)
            switch event.event {
            case "answer": text = de ? ("Assistent", "Deine Antwort ist da.") : ("Assistant", "Your answer is ready.")
            case "request": text = de ? ("Assistent angefragt", "\(who ?? "Jemand") möchte den Assistenten nutzen.")
                : ("Assistant requested", "\(who ?? "Somebody") wants to use the assistant.")
            default:
                text = approved ? (de ? ("Assistent", "Du hast jetzt den Assistenten.") : ("Assistant", "You now have the assistant."))
                    : (de ? ("Assistent", "Lino hat die Anfrage abgelehnt.") : ("Assistant", "Lino declined the request."))
            }
            return PushMessage(title: text.title, body: text.body, kind: "assistant", taskID: nil, projectID: nil,
                subjectID: event.subjectID, badge: badge, threadID: thread, category: "TODO_ASSISTANT", priority: 10, ttl: 24 * 3600)
        }
    }

    /// Who asks for which role in which project, only with `showContent`; without it just that a request waits.
    static func roleRequestText(name: String, project: String, role: ProjectRole, showContent: Bool, german de: Bool) -> (title: String, body: String) {
        guard showContent else { return (de ? "Eine Rollenanfrage wartet auf dich" : "A role request is waiting for you", "") }
        let who = name.shortened(60, singleLine: true), where_ = project.shortened(80, singleLine: true)
        let asked = role == .edit ? (de ? "Bearbeiten" : "Edit") : (de ? "Kommentieren" : "Comment")
        return de ? ("Rollenanfrage: \(where_)", "\(who) fragt im Projekt „\(where_)“ die Rolle „\(asked)“ an.")
                  : ("Role request: \(where_)", "\(who) asks for the “\(asked)” role in the project “\(where_)”.")
    }

    /// Role request (`PushRoleEvent`): still open as announced, and the recipient still manages the project. The tap uses
    /// `kind: comment` without a task, which the app opens as the project (where the shares are changed).
    private func deliverRoleRequest(_ row: PushOutbox, event: PushRoleEvent, user: User, prefs: PushPrefsDTO) async throws -> Result {
        guard let ask = try await RoleRequest.find(event.subjectID, on: db), ask.role == event.role, let asked = ProjectRole(rawValue: ask.role),
              let project = try await Project.find(event.projectID, on: db),
              try await ChatService.manages(user, project, on: db),
              try await ChatService.isUnanswered(userID: ask.userID, asked: asked, project, on: db) else {
            return Result(state: "skipped", error: "no_longer_relevant")
        }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let name = try await displayNames([ask.userID], on: db)[ask.userID] ?? "?"
        let badge = prefs.badge ? await badge(for: user) : nil
        return try await fanOut(row, to: devices) { device in
            let text = Self.roleRequestText(name: name, project: project.name, role: asked,
                                            showContent: prefs.showContent, german: PushContent.isGerman(device.locale))
            return PushMessage(title: text.title, body: text.body, kind: "comment", taskID: nil, projectID: event.projectID,
                subjectID: event.subjectID, badge: badge, threadID: event.projectID.uuidString, category: "TODO_ROLE_REQUEST",
                priority: 10, ttl: 24 * 3600)
        }
    }

    /// A requested deploy (`PushDeployEvent`): still waiting, and the recipient may still approve it. Without the content
    /// opt-in no project or target is named. The tap uses `kind: comment` without a task, which the app opens as the project.
    private func deliverDeploy(_ row: PushOutbox, event: PushDeployEvent, user: User, prefs: PushPrefsDTO, policy: NotifyPolicy?) async throws -> Result {
        guard let plan = try await DeployPlan.find(event.subjectID, on: db), plan.state == "requested", plan.expiresAt > clock(),
              let target = try await DeployTarget.find(plan.targetID, on: db), target.projectID == event.projectID,
              let project = try? await ProjectAccess(user: user, db: db).project(event.projectID, role: .edit),
              policy?.allows(.agentReviews, direct: false) ?? true else { return Result(state: "skipped", error: "no_longer_relevant") }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let badge = prefs.badge ? await badge(for: user) : nil
        let late = event.kind == "deploy_reminder"
        return try await fanOut(row, to: devices) { device in
            let de = PushContent.isGerman(device.locale)
            var title = late ? (de ? "Deploy wartet noch" : "Deploy still waiting") : (de ? "Deploy wartet auf Freigabe" : "Deploy waiting for approval")
            var body = de ? "Ein Deploy wartet auf deine Freigabe." : "A deploy is waiting for your approval."
            if prefs.showContent {
                title += ": " + project.name.shortened(60, singleLine: true)
                body = "\(target.name.shortened(80, singleLine: true)) (\(target.stage == "prod" ? (de ? "Produktion" : "production") : "Test"))"
            }
            return PushMessage(title: title, body: body, kind: "comment", taskID: nil, projectID: event.projectID, subjectID: event.subjectID,
                badge: badge, threadID: event.projectID.uuidString, category: "TODO_DEPLOY", priority: 10, ttl: 12 * 3600,
                url: "/project/\(event.projectID.uuidString)/deploy?target=\(plan.targetID.uuidString)&plan=\(event.subjectID.uuidString)")
        }
    }

    /// The project of a project-bound row (all payloads that name one) and the choice that applies in it.
    static func projectPolicy(_ row: PushOutbox, user: UUID, on db: any Database) async throws -> NotifyPolicy? {
        struct Ref: Decodable { var projectID: UUID? }
        guard let data = row.payload.data(using: .utf8), let project = (try? JSONDecoder().decode(Ref.self, from: data))?.projectID else { return nil }
        return try await ProjectNotifyStore.policy(user: user, project: project, on: db)
    }

    func deliver(_ row: PushOutbox) async throws -> Result {
        guard let user = try await User.find(row.userID, on: db) else { return Result(state: "skipped", error: "account_gone") }
        let prefs = try await PushService.prefs(of: row.userID, on: db)
        // The project choice (own or inherited) counts when sending as well, not only when queued. It stands in for the account
        // switch of the kinds a project can set; the other kinds (brief, confirmations, assistant) stay with the account.
        let policy = try await Self.projectPolicy(row, user: row.userID, on: db)
        if policy?.mode == .muted { return Result(state: "skipped", error: "muted") }
        let ownKinds: Set<String> = [PushCategory.confirmations.rawValue, PushCategory.dailyBrief.rawValue, PushCategory.assistant.rawValue,
                                     PushCategory.deployReminder.rawValue]
        guard (policy != nil && !ownKinds.contains(row.category)) || prefs.categories[row.category] == true else {
            return Result(state: "skipped", error: "category_disabled")
        }
        if row.category == PushCategory.dailyBrief.rawValue { return try await deliverDailyBrief(row, user: user, prefs: prefs) }
        if let data = row.payload.data(using: .utf8), let ask = try? JSONDecoder().decode(PushRoleEvent.self, from: data), ask.kind == "role_request" {
            return try await deliverRoleRequest(row, event: ask, user: user, prefs: prefs)
        }
        if row.category == PushCategory.confirmations.rawValue { return try await deliverConfirmation(row, user: user, prefs: prefs) }
        if row.category == PushCategory.assistant.rawValue {
            guard let data = row.payload.data(using: .utf8), let event = try? JSONDecoder().decode(PushAssistantEvent.self, from: data)
            else { return Result(state: "failed", error: "invalid_payload") }
            return try await deliverAssistant(row, event: event, user: user, prefs: prefs)
        }
        if let data = row.payload.data(using: .utf8), let deploy = try? JSONDecoder().decode(PushDeployEvent.self, from: data),
           ["deploy", "deploy_reminder"].contains(deploy.kind) {
            return try await deliverDeploy(row, event: deploy, user: user, prefs: prefs, policy: policy)
        }
        if let data = row.payload.data(using: .utf8), let chat = try? JSONDecoder().decode(PushChatEvent.self, from: data), chat.kind == "chat" {
            return try await deliverChat(row, event: chat, user: user, prefs: prefs, policy: policy)
        }
        guard let data = row.payload.data(using: .utf8), let event = try? JSONDecoder().decode(PushEvent.self, from: data) else {
            return Result(state: "failed", error: "invalid_payload")
        }
        guard let (task, detail) = try await resolve(event, user: user, policy: policy) else { return Result(state: "skipped", error: "no_longer_relevant") }
        let devices = try await PushDevice.query(on: db).filter(\.$userID == row.userID).filter(\.$revokedAt == nil).sort(\.$id).all()
        guard !devices.isEmpty else { return Result(state: "skipped", error: "no_device") }
        let badge = prefs.badge ? await badge(for: user) : nil
        let mark = try await alarmMark(for: event, recipient: row.userID)
        return try await fanOut(row, to: devices) { device in
            return PushContent.message(for: event, category: row.category, task: task, detail: detail,
                                              showContent: prefs.showContent, locale: device.locale, badge: badge,
                                              alarm: mark.marked, timeSensitive: mark.timeSensitive)
        }
    }
}
