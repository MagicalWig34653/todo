import Fluent
import Vapor

// Free questions in a conversation (concept 046BF783: "Lagefrage"): the assistant may be asked about the board at any time,
// not only about the entries of the agenda. Same rights as the app; local-only projects (`VoicePrivacy`) do not exist here,
// because every result goes to OpenAI.

/// What a voice says about one card (conversation and Dot).
enum CardLookup {
    static let status = ["open": "offen", "in_progress": "in Arbeit", "in_review": "wartet auf Review", "done": "erledigt"]

    static func describe(_ task: TodoTask, project: String, db: any Database) async throws -> [String: JSONValue] {
        let id = try task.requireID()
        let questions = try await TaskQuestion.query(on: db).filter(\.$taskID == id).filter(\.$state == "open").limit(3).all()
        var out: [String: JSONValue] = [
            "id": .string(id.uuidString), "titel": .string(MCPController.short(task.title, 80)),
            "projekt": .string(MCPController.short(project, 60)), "status": .string(status[task.status] ?? task.status),
            "offeneFragen": .strings(questions.map { MCPController.short($0.prompt, 200) })]
        if let review = try await TaskReview.query(on: db).filter(\.$taskID == id).filter(\.$state == "pending").first() {
            out["review"] = .string(MCPController.short(review.summary, 200))
        }
        if let note = try await TaskProgressNote.query(on: db).filter(\.$taskID == id).sort(\.$createdAt, .descending).first() {
            out["zuletzt"] = .string(MCPController.short(note.note, 300))
        }
        return out
    }
}

enum FreeQuestions {
    private static let filler: Set<String> = ["wie", "steht", "stehts", "es", "um", "die", "der", "das", "den", "dem", "stand",
        "von", "vom", "bei", "in", "im", "mit", "an", "am", "und", "was", "ist", "zu", "zum", "zur", "macht", "karte", "karten",
        "projekt", "aufgabe"]

    /// Without a query: the Lage. With one: the card or project it names.
    static func lookUp(_ query: String?, user: User, db: any Database) async throws -> [String: JSONValue] {
        let asked = BrainResponder.words(query ?? "")
        guard !asked.isEmpty else {
            return ["status": .string(try await BrainResponder.statusText(user: user, db: db, cloudOnly: true).text)]
        }
        var names: [UUID: String] = [:]
        for project in try await ProjectAccess(user: user, db: db).visibleProjects() {
            let id = try project.requireID()
            if try await !VoicePrivacy.anyLocalOnly([id], db: db) { names[id] = project.name }
        }
        let tasks = try await TodoTask.query(on: db).filter(\.$projectID ~~ Array(names.keys))
            .sort(\.$updatedAt, .descending).limit(2000).all()
        func card(_ task: TodoTask) async throws -> [String: JSONValue] {
            ["card": .object(try await CardLookup.describe(task, project: names[task.projectID] ?? "", db: db))]
        }
        if let exact = tasks.first(where: { BrainResponder.words($0.title) == asked }) { return try await card(exact) }

        let wanted = asked.filter { !filler.contains($0) }
        guard !wanted.isEmpty else { return ["error": .string("not_found")] }
        func found(_ word: String, in words: [String]) -> Bool {
            words.contains { word.count < 3 ? $0 == word : $0.contains(word) }
        }
        if let (id, name) = names.sorted(by: { $0.value.count < $1.value.count })
            .first(where: { entry in wanted.allSatisfy { found($0, in: BrainResponder.words(entry.value)) } }) {
            let own = tasks.filter { $0.projectID == id }
            func titles(_ state: String) -> JSONValue {
                .strings(own.filter { $0.status == state }.prefix(5).map { MCPController.short($0.title, 80) })
            }
            return ["project": .object([
                "name": .string(MCPController.short(name, 60)),
                "offen": .number(Double(own.filter { $0.status == "open" }.count)),
                "inArbeit": titles("in_progress"), "wartetAufReview": titles("in_review"),
                "erledigt": .number(Double(own.filter { $0.status == "done" }.count))])]
        }
        let hits = tasks.filter { task in
            let title = BrainResponder.words(task.title)
            let all = title + BrainResponder.words(names[task.projectID] ?? "")
            return wanted.allSatisfy { found($0, in: all) } && wanted.contains { found($0, in: title) }
        }
        guard let first = hits.first else { return ["error": .string("not_found")] }
        if hits.count == 1 { return try await card(first) }
        return ["matches": .array(hits.prefix(5).map {
            .object(["titel": .string(MCPController.short($0.title, 80)), "projekt": .string(MCPController.short(names[$0.projectID] ?? "", 60)),
                     "status": .string(CardLookup.status[$0.status] ?? $0.status)])
        })]
    }
}
