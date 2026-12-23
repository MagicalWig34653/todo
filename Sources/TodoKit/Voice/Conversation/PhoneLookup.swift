import Fluent
import Vapor

/// What the voice of a conversation may know about the board (card 484EFAA9): the real state (blockers, open questions,
/// reviews), finished cards only when asked for, what a project is for and where it stands, a card in a few plain words.
/// Local-only projects do not exist here, because every result goes to OpenAI.
struct PhoneLookup {
    let db: any Database
    private let names: [UUID: String]
    private let projects: [Project]
    private let tasks: [TodoTask]
    private let blockedReason: [UUID: String]
    private let prerequisites: [UUID: [UUID]]
    private let questions: [TaskQuestion]
    private let reviews: [TaskReview]

    private static let filler: Set<String> = ["wie", "steht", "stehts", "es", "um", "die", "der", "das", "den", "dem", "stand",
        "von", "vom", "bei", "in", "im", "mit", "an", "am", "und", "was", "ist", "zu", "zum", "zur", "macht", "karte", "karten",
        "projekt", "projekte", "aufgabe", "aufgaben", "gerade", "bitte", "mir", "mich", "gibt", "welche", "sind", "wird", "wurde",
        "wurden", "zuletzt", "erledigt", "erledigte", "erledigten", "fertig", "fertige", "abgeschlossen", "geschafft",
        "blockiert", "blockierte", "blockierten", "blocker", "haengt", "haengen", "wartet", "warten", "stockt", "klemmt", "auf"]
    private static let waitingStems = ["blockier", "blocker", "haeng", "wartet", "warten", "stockt", "klemm"]
    private static let doneStems = ["erledigt", "fertig", "abgeschlossen", "geschafft", "zuletzt"]

    static func lookUp(_ query: String?, said: String?, user: User, db: any Database, localOnly: Set<UUID>) async throws -> [String: Any] {
        try await load(user: user, db: db, localOnly: localOnly).answer(query ?? "", said: said ?? "")
    }

    private static func load(user: User, db: any Database, localOnly: Set<UUID>) async throws -> PhoneLookup {
        var names: [UUID: String] = [:]
        var projects: [Project] = []
        for project in try await ProjectAccess(user: user, db: db).visibleProjects() {
            let id = try project.requireID()
            if try await !VoicePrivacy.anyLocalOnly([id], db: db, configured: localOnly) { names[id] = project.name; projects.append(project) }
        }
        let tasks = try await TodoTask.query(on: db).filter(\.$projectID ~~ Array(names.keys))
            .sort(\.$updatedAt, .descending).limit(2000).all()
        let ids = tasks.compactMap(\.id)
        var blocked: [UUID: String] = [:]
        var prerequisites: [UUID: [UUID]] = [:]
        var questions: [TaskQuestion] = []
        var reviews: [TaskReview] = []
        for chunk in ids.chunked(into: 500) {
            for w in try await TaskWorkflow.query(on: db).filter(\.$id ~~ chunk).all() {
                if let id = w.id, let reason = w.blockedReason, !reason.isEmpty { blocked[id] = reason }
            }
            for edge in try await PlanningDependency.query(on: db).filter(\.$taskID ~~ chunk).all() {
                prerequisites[edge.taskID, default: []].append(edge.prerequisiteID)
            }
            questions += try await TaskQuestion.query(on: db).filter(\.$taskID ~~ chunk).filter(\.$state == "open").all()
            reviews += try await TaskReview.query(on: db).filter(\.$taskID ~~ chunk).filter(\.$state == "pending").all()
        }
        return PhoneLookup(db: db, names: names, projects: projects, tasks: tasks, blockedReason: blocked,
                           prerequisites: prerequisites, questions: questions, reviews: reviews)
    }

    private func has(_ stems: [String], _ words: [String]) -> Bool {
        words.contains { w in stems.contains { w.hasPrefix($0) } }
    }

    private func found(_ word: String, in words: [String]) -> Bool {
        words.contains { w in word.count < 3 ? w == word : w.contains(word) || RealtimeConversation.sameStem(w, word) }
    }

    private func answer(_ query: String, said: String) async throws -> [String: Any] {
        let asked = BrainResponder.words(query)
        let heard = BrainResponder.words(said)
        let wantsDone = has(Self.doneStems, asked) || has(Self.doneStems, heard)
        // A card named by its whole title is asked for explicitly, finished or not.
        if !asked.isEmpty, let exact = tasks.first(where: { BrainResponder.words($0.title) == asked }) {
            let described = try await card(exact)
            return ["card": described]
        }
        let wanted = asked.filter { !Self.filler.contains($0) }
        let named = wanted.isEmpty ? nil : projects.sorted { $0.name.count < $1.name.count }
            .first { p in wanted.allSatisfy { found($0, in: BrainResponder.words(p.name)) } }
        if has(Self.waitingStems, asked) || (asked.isEmpty && has(Self.waitingStems, heard)) {
            if wanted.isEmpty || named != nil { return ["waiting": waiting(in: named.map(tree) ?? Set(names.keys))] }
        }
        if wanted.isEmpty {
            if wantsDone { return ["erledigt": titles(tasks.filter { $0.status == "done" }, 8, withProject: true)] }
            var lage = waiting(in: Set(names.keys))
            lage["laufend"] = titles(tasks.filter { $0.status == "in_progress" }, 5, withProject: true)
            return ["lage": lage]
        }
        if let named { return ["project": project(named, wantsDone: wantsDone)] }

        func matches(_ pool: [TodoTask], deep: Bool) -> [TodoTask] {
            pool.filter { task in
                let title = BrainResponder.words(task.title)
                let all = title + BrainResponder.words(names[task.projectID] ?? "") + (deep ? BrainResponder.words(task.details) : [])
                return wanted.allSatisfy { found($0, in: all) } && (deep || wanted.contains { found($0, in: title) })
            }
        }
        let open = tasks.filter { $0.status != "done" }
        let pool = wantsDone ? tasks : open
        // Title first, then what the card says, then finished cards (named by the person, and marked as finished).
        var hits = matches(pool, deep: false)
        if hits.isEmpty { hits = matches(pool, deep: true) }
        if hits.isEmpty { hits = matches(tasks, deep: false) }
        if hits.count == 1 {
            let described = try await card(hits[0])
            return ["card": described]
        }
        if !hits.isEmpty {
            return ["matches": hits.prefix(5).map { t in
                ["titel": name(t), "projekt": projectName(t.projectID), "status": CardLookup.status[t.status] ?? t.status] }]
        }
        // By meaning: the assistant picks from the open cards.
        return ["error": "not_found", "kandidaten": open.prefix(30).map { t in
            ["titel": name(t), "projekt": projectName(t.projectID), "kurz": PhoneText.spoken(t.details, limit: 100)] }]
    }

    private func name(_ t: TodoTask) -> String { PhoneText.spoken(t.title, limit: 80) }
    private func projectName(_ id: UUID) -> String { PhoneText.spoken(names[id] ?? "", limit: 60) }

    private func titles(_ list: [TodoTask], _ limit: Int, withProject: Bool = false) -> [String] {
        list.prefix(limit).map { withProject ? "\(name($0)) (\(projectName($0.projectID)))" : name($0) }
    }

    /// The reason a card cannot go on: its own note, or a prerequisite that is not finished.
    private func blocker(_ task: TodoTask) -> String? {
        guard task.status != "done", let id = task.id else { return nil }
        if let reason = blockedReason[id] { return PhoneText.spoken(reason, limit: 200) }
        let open = (prerequisites[id] ?? []).compactMap { pre in tasks.first { $0.id == pre && $0.status != "done" } }
        return open.isEmpty ? nil : "wartet auf „" + open.prefix(2).map(name).joined(separator: "“ und „") + "“"
    }

    /// Blockers, open questions and pending reviews of unfinished cards.
    private func waiting(in projectIDs: Set<UUID>) -> [String: Any] {
        let open = tasks.filter { $0.status != "done" && projectIDs.contains($0.projectID) }
        let byID = Dictionary(uniqueKeysWithValues: open.compactMap { t in t.id.map { ($0, t) } })
        let blocked: [[String: String]] = open.compactMap { t in
            blocker(t).map { ["karte": name(t), "projekt": projectName(t.projectID), "grund": $0] }
        }
        let asked: [[String: String]] = questions.compactMap { q in
            byID[q.taskID].map { ["karte": name($0), "projekt": projectName($0.projectID), "frage": PhoneText.spoken(q.prompt, limit: 200)] }
        }
        let pending: [[String: String]] = reviews.compactMap { r in
            byID[r.taskID].map { ["karte": name($0), "projekt": projectName($0.projectID), "review": PhoneText.spoken(r.summary, limit: 200)] }
        }
        return ["blockiert": Array(blocked.prefix(8)), "anzahlBlockiert": blocked.count,
                "offeneFragen": Array(asked.prefix(8)), "anzahlOffeneFragen": asked.count,
                "reviews": Array(pending.prefix(8)), "anzahlReviews": pending.count]
    }

    /// The project and everything nested in it.
    private func tree(_ root: Project) -> Set<UUID> {
        var ids: Set<UUID> = root.id.map { [$0] } ?? []
        var grew = true
        while grew {
            grew = false
            for p in projects { if let id = p.id, let parent = p.parentID, ids.contains(parent), ids.insert(id).inserted { grew = true } }
        }
        return ids
    }

    private func project(_ p: Project, wantsDone: Bool) -> [String: Any] {
        let ids = tree(p)
        let own = tasks.filter { ids.contains($0.projectID) }
        let next = own.filter { $0.status == "open" && blocker($0) == nil }
            .sorted { $0.boardPosition < $1.boardPosition }
        return ["name": PhoneText.spoken(p.name, limit: 60), "zweck": PhoneText.spoken(p.details ?? "", limit: 300),
                "zuletztFertig": titles(own.filter { $0.status == "done" }, wantsDone ? 10 : 3),
                "laufend": titles(own.filter { $0.status == "in_progress" }, 5),
                "naechstes": titles(next, 5), "offen": own.filter { $0.status == "open" }.count,
                "wartetAufDich": waiting(in: ids)]
    }

    private func card(_ task: TodoTask) async throws -> [String: Any] {
        let described = try await CardLookup.describe(task, project: names[task.projectID] ?? "", db: db)
        let data = try JSONEncoder().encode(described)
        var out = (try JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        out["id"] = nil
        out["kurz"] = PhoneText.spoken(task.details, limit: 300)
        if let reason = blocker(task) { out["blockiert"] = reason }
        return PhoneText.spoken(out) as? [String: Any] ?? [:]
    }
}
