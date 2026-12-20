import Fluent
import Vapor

// "Fragen klären per Gespräch" (card 47829A7A, Lino 4.12. 15:20, docs/telefon-t2/FRAGEN-PER-GESPRAECH.md): the agenda of open
// questions and pending reviews, read out with options and a recommendation, answered only after the person confirmed the
// repeated proposal, saved like answer_question / decide_review with the note "per Telefon". The REST paths and the tools of
// the Realtime assistant call the same functions.

struct AgendaCounts: Content, Equatable {
    let total: Int
    let open: Int
    let localOnlySkipped: Int
}

struct AgendaOption: Content, Equatable {
    /// A, B, C, ...
    let key: String
    let label: String
}

struct AgendaItemDTO: Content {
    /// `question` | `review`
    let kind: String
    let id: UUID
    let position: Int
    let total: Int
    let status: String
    let blocking: Bool
    let project: String
    let task: String
    /// Question text or review summary.
    let text: String
    let options: [AgendaOption]
    /// Key of the recommended option; nil when there is none.
    let recommended: String?
}

struct AgendaDTO: Content {
    let items: [AgendaItemDTO]
    let total: Int
    let open: Int
    let localOnlySkipped: Int
}

struct AgendaDetailsDTO: Content {
    let kind: String
    let id: UUID
    let project: String
    let task: String
    let text: String
    /// Description of the card, cut to 1000 characters.
    let details: String
    /// Last three comments of the item's thread, oldest first, each cut to 300 characters.
    let comments: [String]
}

struct ProposeRequest: Content {
    var option: String?
    var text: String?
}

struct ProposalDTO: Content {
    let kind: String
    let id: UUID
    let status: String
    /// The sentence the assistant repeats before saving ("Also A, Entschlacken, richtig?").
    let confirm: String
}

struct SavedDTO: Content {
    let kind: String
    let id: UUID
    let status: String
    let answer: String
}

enum AgendaService {
    static let changesLabel = "Änderungen anfordern"
    static let acceptLabel = "Annehmen"

    private static func letter(_ i: Int) -> String { String(Character(Unicode.Scalar(UInt8(65 + min(i, 25))))) }

    // MARK: Fixing the agenda at the start

    private struct Candidate {
        let kind: String
        let id: UUID
        let blocking: Bool
        let project: String
        let projectID: UUID
        let createdAt: Date
        let taskTitle: String
    }

    /// Everything open for the person, split into what OpenAI may hear and what stays local-only (Kubus).
    private static func candidates(user: User, db: any Database, localOnly configured: Set<UUID>) async throws -> (kept: [Candidate], localOnly: [Candidate]) {
        let workflow = WorkflowService(user: user, db: db)
        var list: [Candidate] = []
        for q in try await workflow.questions(projectID: nil, taskID: nil, state: "open", limit: 200) {
            guard let projectID = q.projectID else { continue }
            list.append(Candidate(kind: "question", id: q.id, blocking: q.blocking, project: q.projectName ?? "", projectID: projectID,
                                  createdAt: q.createdAt ?? .distantPast, taskTitle: q.taskTitle ?? ""))
        }
        for r in try await workflow.reviews(projectID: nil, state: "pending", limit: 200) {
            guard let projectID = r.projectID else { continue }
            list.append(Candidate(kind: "review", id: r.id, blocking: false, project: r.projectName ?? "", projectID: projectID,
                                  createdAt: r.createdAt ?? .distantPast, taskTitle: r.taskTitle ?? ""))
        }
        var kept: [Candidate] = []
        var localOnly: [Candidate] = []
        for item in list {
            if try await VoicePrivacy.anyLocalOnly([item.projectID], db: db, configured: configured) { localOnly.append(item) } else { kept.append(item) }
        }
        return (kept, localOnly)
    }

    /// Open questions and pending reviews the person sees (same services as the app), blocking first, then by project name,
    /// then oldest first. Local-only (Kubus) entries are left out on the OpenAI route and only counted.
    static func fix(_ c: VoiceConversation, user: User, db: any Database, focus: StartConversationRequest.Focus? = nil,
                    localOnly configured: Set<UUID>) async throws {
        let all = try await candidates(user: user, db: db, localOnly: configured)
        var kept = all.kept
        var skipped = all.localOnly.count
        if let focus {
            // One question or review only; an item the person does not see is not replaced by the full agenda.
            let isLocalOnly = all.localOnly.contains { $0.kind == focus.kind && $0.id == focus.id }
            kept = kept.filter { $0.kind == focus.kind && $0.id == focus.id }
            if kept.isEmpty && !isLocalOnly { throw Abort(.notFound) }
            skipped = isLocalOnly ? 1 : 0
        }
        kept.sort { a, b in
            if a.blocking != b.blocking { return a.blocking }
            let byName = a.project.localizedCaseInsensitiveCompare(b.project)
            if byName != .orderedSame { return byName == .orderedAscending }
            if a.createdAt != b.createdAt { return a.createdAt < b.createdAt }
            return a.kind < b.kind
        }
        let conversationID = try c.requireID()
        for (i, item) in kept.enumerated() {
            let step = VoiceAgendaStep()
            step.conversationID = conversationID; step.position = i + 1; step.kind = item.kind; step.itemID = item.id; step.status = "open"
            try await step.save(on: db)
        }
        c.localOnlySkipped = skipped
    }

    static func steps(_ c: VoiceConversation, db: any Database) async throws -> [VoiceAgendaStep] {
        try await VoiceAgendaStep.query(on: db).filter(\.$conversationID == c.requireID()).sort(\.$position).all()
    }

    static func counts(_ c: VoiceConversation, db: any Database) async throws -> AgendaCounts {
        let all = try await steps(c, db: db)
        return AgendaCounts(total: all.count, open: all.filter { $0.status == "open" || $0.status == "proposed" }.count,
                            localOnlySkipped: c.localOnlySkipped)
    }

    // MARK: Reading

    struct Loaded {
        let task: TodoTask
        let project: String
        let text: String
        let blocking: Bool
        let options: [AgendaOption]
        let recommended: String?
        /// Question options as stored (the answer must be one of them) or review variant IDs; nil for "Änderungen anfordern".
        let values: [String?]
    }

    /// The item as the person may see it now. 404 when it is gone or no longer visible.
    private static func load(_ step: VoiceAgendaStep, user: User, db: any Database) async throws -> Loaded {
        try await load(kind: step.kind, itemID: step.itemID, user: user, db: db)
    }

    static func load(kind: String, itemID: UUID, user: User, db: any Database) async throws -> Loaded {
        let access = ProjectAccess(user: user, db: db)
        if kind == "question" {
            guard let q = try await TaskQuestion.find(itemID, on: db) else { throw Abort(.notFound) }
            let task = try await access.task(q.taskID, role: .read)
            let project = try await Project.find(task.projectID, on: db)?.name ?? ""
            let options = q.options.enumerated().map { AgendaOption(key: letter($0.offset), label: $0.element) }
            let recommended = options.first { $0.label.localizedCaseInsensitiveContains("Empfehlung") }?.key ?? options.first?.key
            return Loaded(task: task, project: project, text: q.prompt, blocking: q.blocking, options: options,
                          recommended: recommended, values: q.options)
        }
        guard let r = try await TaskReview.find(itemID, on: db) else { throw Abort(.notFound) }
        let task = try await access.task(r.taskID, role: .read)
        let project = try await Project.find(task.projectID, on: db)?.name ?? ""
        let variants = r.variants ?? []
        let labels = (variants.isEmpty ? [acceptLabel] : variants.map(\.label)) + [changesLabel]
        let values: [String?] = (variants.isEmpty ? [nil] : variants.map { Optional($0.id) }) + [nil]
        let brain = try await ReviewBrain.reviewIDs(taskIDs: [r.taskID], userID: user.requireID(), on: db).contains(itemID)
        return Loaded(task: task, project: project, text: r.summary, blocking: false,
                      options: labels.enumerated().map { AgendaOption(key: letter($0.offset), label: $0.element) },
                      recommended: brain ? "A" : nil, values: values)
    }

    static func agenda(_ c: VoiceConversation, user: User, db: any Database) async throws -> AgendaDTO {
        let all = try await steps(c, db: db)
        var items: [AgendaItemDTO] = []
        for step in all {
            // An item that disappeared or became invisible since the start is left out.
            guard let l = try? await load(step, user: user, db: db) else { continue }
            items.append(item(step, l, total: all.count))
        }
        let counts = try await counts(c, db: db)
        return AgendaDTO(items: items, total: counts.total, open: counts.open, localOnlySkipped: counts.localOnlySkipped)
    }

    private static func item(_ step: VoiceAgendaStep, _ l: Loaded, total: Int) -> AgendaItemDTO {
        AgendaItemDTO(kind: step.kind, id: step.itemID, position: step.position, total: total, status: step.status,
                      blocking: l.blocking, project: l.project, task: l.task.title, text: l.text, options: l.options,
                      recommended: l.recommended)
    }

    /// The next open entry after `after` (position), else the first open one; nil when nothing is open.
    static func next(_ c: VoiceConversation, after: Int? = nil, user: User, db: any Database) async throws -> AgendaItemDTO? {
        let all = try await steps(c, db: db)
        let open = all.filter { $0.status == "open" || $0.status == "proposed" }
        let ordered = open.filter { $0.position > (after ?? 0) } + open.filter { $0.position <= (after ?? 0) }
        for step in ordered {
            if let l = try? await load(step, user: user, db: db) { return item(step, l, total: all.count) }
        }
        return nil
    }

    private static func step(_ c: VoiceConversation, kind: String, id: UUID, db: any Database) async throws -> VoiceAgendaStep {
        guard ["question", "review"].contains(kind),
              let s = try await VoiceAgendaStep.query(on: db).filter(\.$conversationID == c.requireID()).filter(\.$kind == kind)
                .filter(\.$itemID == id).first() else { throw Abort(.notFound) }
        return s
    }

    static func details(_ c: VoiceConversation, kind: String, id: UUID, user: User, db: any Database) async throws -> AgendaDetailsDTO {
        let s = try await step(c, kind: kind, id: id, db: db)
        let l = try await load(s, user: user, db: db)
        let taskID = try l.task.requireID()
        var q = TaskComment.query(on: db).filter(\.$taskID == taskID)
        q = kind == "question" ? q.filter(\.$questionID == id) : q.filter(\.$reviewID == id)
        let comments = try await q.sort(\.$createdAt, .descending).limit(3).all().reversed().map { String($0.body.prefix(300)) }
        return AgendaDetailsDTO(kind: kind, id: id, project: l.project, task: l.task.title, text: l.text,
                                details: String(l.task.details.prefix(1000)), comments: comments)
    }

    // MARK: Propose, confirm, later

    private static func spoken(_ label: String) -> String {
        label.replacingOccurrences(of: " (Empfehlung)", with: "").replacingOccurrences(of: "(Empfehlung)", with: "")
            .trimmingCharacters(in: .whitespaces)
    }

    /// A checked proposal: the chosen option, the free text to store and the sentence to repeat before saving.
    static func choice(kind: String, loaded l: Loaded, option rawOption: String?, text rawText: String?) throws
        -> (option: AgendaOption?, text: String?, confirm: String) {
        let option = rawOption.map { $0.trimmingCharacters(in: .whitespaces).uppercased() }.flatMap { $0.isEmpty ? nil : $0 }
        let text = rawText.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.flatMap { $0.isEmpty ? nil : $0 }
        if let text, text.count > WorkflowLimits.maxText { throw Abort(.badRequest, reason: "invalid_proposal") }
        var chosen: AgendaOption?
        if let option {
            guard let o = l.options.first(where: { $0.key == option }) else { throw Abort(.badRequest, reason: "invalid_option") }
            chosen = o
        }
        let confirm: String
        switch (chosen, text) {
        case let (o?, t?) where kind == "review": confirm = "Also \(o.key), \(spoken(o.label)): „\(t)“, richtig?"
        case let (o?, _): confirm = "Also \(o.key), \(spoken(o.label)), richtig?"
        case (nil, let t?) where kind == "question": confirm = "Also: „\(t)“, richtig?"
        default: throw Abort(.badRequest, reason: "invalid_proposal")
        }
        return (chosen, kind == "question" && chosen != nil ? nil : text, confirm)
    }

    /// Where the person spoke: stored as `answeredVia` and named in the note ("Per Telefon", "Per Dot").
    enum SpokenChannel: String { case telefon, dot
        var name: String { self == .telefon ? "Telefon" : "Dot" }
    }

    /// Saves the person's confirmed answer or decision like answer_question / decide_review.
    static func save(kind: String, itemID: UUID, loaded l: Loaded, option: String?, text: String?, channel: SpokenChannel,
                     user: User, db: any Database) async throws -> String {
        let index = option.flatMap { key in l.options.firstIndex { $0.key == key } }
        let actor = WorkflowActor(type: .person, id: try user.requireID(), label: nil, via: channel.rawValue)
        let workflow = WorkflowService(user: user, db: db)
        if kind == "question" {
            let value: String
            if let index, let stored = l.values[index] { value = stored } else if let t = text { value = t }
            else { throw Abort(.conflict, reason: "no_proposal") }
            _ = try await workflow.answer(itemID, value: value, actor: actor, freeText: index == nil)
            _ = try await CommentService.create(taskID: l.task.requireID(), user: user, body: "Per \(channel.name) beantwortet: \(value)",
                                                idempotencyKey: nil, target: .init(questionID: itemID), on: db)
            return value
        }
        guard let index else { throw Abort(.conflict, reason: "no_proposal") }
        let changes = index == l.options.count - 1
        let note = text.map { "Per \(channel.name): \($0)" } ?? "Per \(channel.name)"
        _ = try await workflow.decideReview(l.task.requireID(), decision: changes ? "request_changes" : "accept", note: note,
                                            variantID: changes ? nil : l.values[index], actor: actor, expectedReviewID: itemID)
        return spoken(l.options[index].label)
    }

    /// Remembers the proposal; nothing is saved. The answer is the sentence to repeat.
    static func propose(_ c: VoiceConversation, kind: String, id: UUID, body: ProposeRequest, user: User, db: any Database) async throws -> ProposalDTO {
        guard !c.conversationState.isEnded else { throw Abort(.conflict, reason: "conversation_ended") }
        let s = try await step(c, kind: kind, id: id, db: db)
        guard s.status == "open" || s.status == "proposed" else { throw Abort(.conflict, reason: "item_done") }
        let l = try await load(s, user: user, db: db)
        let choice = try choice(kind: kind, loaded: l, option: body.option, text: body.text)
        s.status = "proposed"; s.proposalOption = choice.option?.key; s.proposalText = choice.text
        try await s.save(on: db)
        return ProposalDTO(kind: kind, id: id, status: s.status, confirm: choice.confirm)
    }

    /// Number of open local-only entries right now (the spoken sentence and the summary use the same moment).
    static func localOnlyCount(user: User, db: any Database, localOnly: Set<UUID>) async throws -> Int {
        try await candidates(user: user, db: db, localOnly: localOnly).localOnly.count
    }

    /// Fixed sentence for entries from local-only projects (chosen ones and Kubus), which never go to OpenAI: they are answered in Todolino on the card.
    static func localOnlySentence(_ n: Int) -> String {
        n == 1 ? "1 Eintrag aus einem Nur-lokal-Projekt lese ich über OpenAI nicht vor. Welche Karte das ist, steht in der Zusammenfassung im Brain."
               : "\(n) Einträge aus Nur-lokal-Projekten lese ich über OpenAI nicht vor. Welche Karten das sind, steht in der Zusammenfassung im Brain."
    }

    /// Saves the remembered proposal (only after the person's "Ja"), like answer_question / decide_review, with "per Telefon".
    static func confirm(_ c: VoiceConversation, kind: String, id: UUID, user: User, db: any Database) async throws -> SavedDTO {
        guard !c.conversationState.isEnded else { throw Abort(.conflict, reason: "conversation_ended") }
        let s = try await step(c, kind: kind, id: id, db: db)
        guard s.status == "proposed" else { throw Abort(.conflict, reason: s.status == "answered" ? "item_done" : "no_proposal") }
        let l = try await load(s, user: user, db: db)
        let answer = try await save(kind: kind, itemID: id, loaded: l, option: s.proposalOption, text: s.proposalText,
                                    channel: .telefon, user: user, db: db)
        s.status = "answered"; s.proposalOption = nil; s.proposalText = nil
        try await s.save(on: db)
        return SavedDTO(kind: kind, id: id, status: s.status, answer: answer)
    }

    /// "später": stays open on the board, not asked again in this conversation.
    static func later(_ c: VoiceConversation, kind: String, id: UUID, db: any Database) async throws -> SavedDTO {
        guard !c.conversationState.isEnded else { throw Abort(.conflict, reason: "conversation_ended") }
        let s = try await step(c, kind: kind, id: id, db: db)
        guard s.status != "answered" else { throw Abort(.conflict, reason: "item_done") }
        s.status = "later"; s.proposalOption = nil; s.proposalText = nil
        try await s.save(on: db)
        return SavedDTO(kind: kind, id: id, status: s.status, answer: "später")
    }

    // MARK: Summary

    /// "Fragen per Telefon: 2 beantwortet, 1 auf später, 0 offen." plus one line per touched entry; nil without an agenda.
    /// Local-only entries left out on this route count as open and are named (they wait for the local route).
    static func summary(_ c: VoiceConversation, user: User, db: any Database, localOnly: Set<UUID>) async throws -> String? {
        let all = try await steps(c, db: db)
        // Count and list of the local-only entries from the same moment (the end), not the count from the start.
        let localNow = try await candidates(user: user, db: db, localOnly: localOnly).localOnly
        let skipped = localNow.count
        guard !all.isEmpty || skipped > 0 else { return nil }
        let answered = all.filter { $0.status == "answered" }.count
        let later = all.filter { $0.status == "later" }.count
        let open = all.count - answered - later + skipped
        let source = skipped == 1 ? "einem Nur-lokal-Projekt" : "Nur-lokal-Projekten"
        let note = skipped > 0 ? " (davon \(skipped) aus \(source), in Todolino an der Karte zu beantworten)" : ""
        var lines = ["Fragen per Telefon: \(answered) beantwortet, \(later) auf später, \(open) offen\(note)."]
        for step in all where step.status == "answered" || step.status == "later" {
            let title: String
            let value: String
            if step.kind == "question" {
                guard let q = try await TaskQuestion.find(step.itemID, on: db), let t = try await TodoTask.find(q.taskID, on: db) else { continue }
                title = t.title
                value = step.status == "later" ? "später" : (q.answer ?? "")
            } else {
                guard let r = try await TaskReview.find(step.itemID, on: db), let t = try await TodoTask.find(r.taskID, on: db) else { continue }
                title = "\(t.title) (Review)"
                value = step.status == "later" ? "später" : (r.state == "accepted" ? acceptLabel : changesLabel)
            }
            lines.append("- \(title): \(String(value.prefix(200)))")
        }
        // The local-only cards by name: #brain stays on the server, only OpenAI never hears them.
        if skipped > 0 {
            for item in localNow {
                let title = item.kind == "review" ? "\(item.taskTitle) (Review, nur lokal)" : "\(item.taskTitle) (nur lokal)"
                lines.append("- \(title): in Todolino an der Karte beantworten")
            }
        }
        return lines.joined(separator: "\n")
    }
}
