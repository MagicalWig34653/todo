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
            "id": .string(id.uuidString), "titel": .string(task.title.shortened(80)),
            "projekt": .string(project.shortened(60)), "status": .string(status[task.status] ?? task.status),
            "offeneFragen": .strings(questions.map { $0.prompt.shortened(200) })]
        if let review = try await TaskReview.query(on: db).filter(\.$taskID == id).filter(\.$state == "pending").first() {
            out["review"] = .string(review.summary.shortened(200))
        }
        if let note = try await TaskProgressNote.query(on: db).filter(\.$taskID == id).sort(\.$createdAt, .descending).first() {
            out["zuletzt"] = .string(note.note.shortened(300))
        }
        return out
    }
}
