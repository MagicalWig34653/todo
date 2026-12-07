import Fluent
import Vapor

// Card 29C9D538: the slim voice profile for Dots (docs/dot/ANBINDUNG.md L8/L9). `/mcp/dot` is its own OAuth resource, so a
// Dot token never reaches the full tool set. Six German tools with short answers; everything is read and written through
// the existing services with the existing rights (connection projects AND the person's current role). Writes are two
// steps: a proposal, then `ja_speichern` with the person's own yes, saved as the person's decision with "per Dot".
// Deleting, deploying, sharing and running agents have no tool here.

enum DotProfile {
    static let scopes = ["tasks:read", "tasks:write"]
    static let proposalKind = "dot_proposal"
    static let proposalLifetime: TimeInterval = 600
    static let maxEntries = 5
    static let instructions = "Todolino per Sprache. Antworte kurz auf Deutsch. Zum Speichern erst das passende Werkzeug aufrufen, die Rückfrage wörtlich vorlesen und ja_speichern erst nach einem ausdrücklichen Ja der Person aufrufen. Löschen, Deployen, Freigaben und Agentenläufe gibt es hier nicht; dafür auf die App verweisen."

    private static func tool(_ name: String, _ title: String, readOnly: Bool, _ description: String,
                             _ properties: [String: JSONValue] = [:], required: [String] = []) -> MCPController.Tool {
        MCPController.Tool(name: name, scope: readOnly ? "tasks:read" : "tasks:write", description: description,
                           properties: properties, required: required, germanTitle: title, readOnly: readOnly)
    }

    static let tools: [MCPController.Tool] = [
        tool("was_ist_offen", "Was ist offen?", readOnly: true,
             "Offene Fragen und wartende Reviews der Person, blockierende zuerst, höchstens fünf, mit Antwortbuchstaben."),
        tool("karte_stand", "Stand einer Karte", readOnly: true,
             "Wie steht eine Karte? Status, offene Fragen, Review und letzter Fortschritt.",
             ["karte": Schema.string("Titel oder Teil davon, oder die ID der Karte.", maxLength: 200)], required: ["karte"]),
        tool("frage_beantworten", "Frage beantworten", readOnly: false,
             "Antwort auf eine offene Frage vorbereiten. Speichert noch nichts; liefert die Rückfrage zum Vorlesen.",
             ["id": Schema.uuid("ID der Frage aus was_ist_offen."), "option": Schema.string("Antwortbuchstabe, z. B. A."),
              "antwort": Schema.string("Eigene Antwort der Person, wenn keine Option passt.")], required: ["id"]),
        tool("review_entscheiden", "Review entscheiden", readOnly: false,
             "Entscheidung zu einem Review vorbereiten. Speichert noch nichts; liefert die Rückfrage zum Vorlesen.",
             ["id": Schema.uuid("ID des Reviews aus was_ist_offen."), "option": Schema.string("Antwortbuchstabe: annehmen oder Änderungen anfordern."),
              "notiz": Schema.string("Optionale Anmerkung der Person.")], required: ["id", "option"]),
        tool("karte_anlegen", "Karte anlegen", readOnly: false,
             "Neue Karte vorbereiten. Speichert noch nichts; liefert die Rückfrage zum Vorlesen.",
             ["projekt": Schema.string("Name oder ID des Projekts."), "titel": Schema.string("Kurzer Titel.", maxLength: 200),
              "beschreibung": Schema.string("Optional ein paar Sätze.")], required: ["projekt", "titel"]),
        tool("ja_speichern", "Nach Ja speichern", readOnly: false,
             "Speichert einen Vorschlag. Nur aufrufen, nachdem die Person die Rückfrage gehört und ausdrücklich Ja gesagt hat.",
             ["vorschlag": Schema.string("Wert vorschlag aus dem vorbereitenden Werkzeug."),
              "antwort_der_person": Schema.string("Wörtlich, was die Person auf die Rückfrage gesagt hat.")],
             required: ["vorschlag", "antwort_der_person"]),
    ]

    /// Sentences for the error codes, so the Dot can say something useful.
    static let sentences = [
        "kein_ausdrueckliches_ja": "Nicht gespeichert: Frag noch einmal nach, gespeichert wird nur nach einem klaren Ja.",
        "vorschlag_abgelaufen": "Der Vorschlag gilt nicht mehr. Bereite ihn neu vor.",
        "nur_in_der_app": "Das geht nicht per Sprache. Bitte in der Todolino-App entscheiden.",
    ]

    /// An explicit yes and nothing else: any other word ("aber", "nicht", a new wish) means no.
    static func isYes(_ text: String) -> Bool {
        let yes: Set<String> = ["ja", "jawohl", "jo", "genau", "richtig", "passt", "stimmt", "okay", "ok", "speichern"]
        let filler: Set<String> = ["bitte", "gerne", "gern", "speicher", "das", "so", "mach", "ist", "klar"]
        let words = BrainResponder.words(text)
        return words.contains(where: yes.contains) && words.allSatisfy { yes.contains($0) || filler.contains($0) }
    }
}

/// What `ja_speichern` will do; stored hashed, bound to the connection, single use (`OAuthSecret`, like consent requests).
struct DotProposal: Codable {
    var kind: String // question | review | card
    var itemID: UUID?
    var option: String?
    var text: String?
    var projectID: UUID?
    var title: String?
}

final class DotCall: Model, @unchecked Sendable {
    static let schema = "dot_calls"
    @ID(key: .id) var id: UUID?
    @Field(key: "user_id") var userID: UUID
    @Field(key: "grant_id") var grantID: UUID
    @Field(key: "tool") var tool: String
    @Field(key: "outcome") var outcome: String
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
    init(userID: UUID, grantID: UUID, tool: String, outcome: String) {
        self.userID = userID; self.grantID = grantID; self.tool = tool; self.outcome = outcome
    }
}

struct DotCallDTO: Content {
    let tool: String
    let outcome: String
    let at: Date?
}

struct CreateDotCalls: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(DotCall.schema).id()
            .field("user_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("grant_id", .uuid, .required, .references("oauth_grants", "id", onDelete: .cascade))
            .field("tool", .string, .required)
            .field("outcome", .string, .required)
            .field("created_at", .datetime)
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(DotCall.schema).delete() }
}

extension MCPController {
    /// The JSON-RPC methods of `/mcp/dot`; authentication and rights are resolved by `handle` as for `/mcp`.
    func handleDot(method: String, id: JSONValue, body: JSONValue, user: User, grant: OAuthGrant, req: Request) async throws -> Response {
        let result: JSONValue
        switch method {
        case "initialize":
            let requested = body["params"]["protocolVersion"].string ?? ""
            result = .object(["protocolVersion": .string(Self.versions.contains(requested) ? requested : "2025-11-25"),
                "capabilities": .object(["tools": .object(["listChanged": .bool(false)])]),
                "serverInfo": .object(["name": .string("Todolino Sprache"), "version": .string("1.0")]),
                "instructions": .string(DotProfile.instructions)])
        case "ping": result = .object([:])
        case "tools/list": result = .object(["tools": .array(DotProfile.tools.filter { grant.scopes.contains($0.scope) }.map(\.definition))])
        case "tools/call":
            let name = body["params"]["name"].string ?? ""
            func log(_ outcome: String) async throws {
                try await DotCall(userID: user.requireID(), grantID: grant.requireID(), tool: String(name.prefix(64)), outcome: outcome).save(on: req.db)
            }
            guard let tool = DotProfile.tools.first(where: { $0.name == name }) else {
                try await log("unknown_tool")
                return try await rpcError(id: id, code: -32602, message: "Unknown tool").encodeResponse(for: req)
            }
            do {
                guard grant.scopes.contains(tool.scope) else { throw Abort(.forbidden, reason: "insufficient_scope") }
                let arguments = body["params"]["arguments"].isNull ? .object([:]) : body["params"]["arguments"]
                guard case .object(let args) = arguments, Set(args.keys).isSubset(of: Set(tool.properties.keys)),
                      args.values.allSatisfy({ $0.string != nil }), tool.required.allSatisfy({ args[$0] != nil }) else {
                    throw Abort(.badRequest, reason: "invalid_arguments")
                }
                let value = try await callDot(name, arguments, user: user, grant: grant, req: req)
                try await log("ok")
                result = Self.dotContent(String(decoding: try JSONEncoder().encode(value), as: UTF8.self), isError: false)
            } catch {
                let code = (error as? any AbortError).map { $0.status == .notFound ? "not_found" : $0.reason } ?? "invalid_arguments"
                try await log(String(code.prefix(64)))
                let message = (error as? any AbortError).flatMap { $0.status == .notFound ? nil : DotProfile.sentences[$0.reason] }
                let detail = (error as? DotNoProject).map { "projekt_nicht_gefunden: Möglich sind \($0.names.joined(separator: ", "))." }
                result = Self.dotContent(detail ?? message.map { "\(code): \($0)" } ?? code, isError: true)
            }
        default: return try await rpcError(id: id, code: -32601, message: "Method not found").encodeResponse(for: req)
        }
        return try await JSONValue.object(["jsonrpc": .string("2.0"), "id": id, "result": result]).encodeResponse(for: req)
    }

    static func dotContent(_ text: String, isError: Bool) -> JSONValue {
        .object(["content": .array([.object(["type": .string("text"), "text": .string(text)])]), "isError": .bool(isError)])
    }

    private func callDot(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, req: Request) async throws -> JSONValue {
        let db = req.db
        switch name {
        case "was_ist_offen": return try await dotOpen(user: user, grant: grant, db: db)
        case "karte_stand": return try await dotCard(a["karte"].string ?? "", user: user, grant: grant, db: db)
        case "frage_beantworten":
            return try await dotPropose("question", uuid(a["id"]), option: a["option"].string, text: a["antwort"].string, user: user, grant: grant, db: db)
        case "review_entscheiden":
            return try await dotPropose("review", uuid(a["id"]), option: a["option"].string, text: a["notiz"].string, user: user, grant: grant, db: db)
        case "karte_anlegen":
            return try await dotProposeCard(project: a["projekt"].string ?? "", title: a["titel"].string ?? "",
                                            details: a["beschreibung"].string, user: user, grant: grant, db: db)
        case "ja_speichern":
            return try await dotConfirm(a["vorschlag"].string ?? "", answer: a["antwort_der_person"].string ?? "", user: user, grant: grant, db: db)
        default: throw Abort(.notFound)
        }
    }

    // MARK: Reading

    private func dotOpen(user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let workflow = WorkflowService(user: user, db: db, allowedProjects: Set(grant.effectiveProjects))
        var open: [(kind: String, id: UUID, blocking: Bool, at: Date)] = []
        for q in try await workflow.questions(projectID: nil, taskID: nil, state: "open", limit: 200) {
            open.append(("question", q.id, q.blocking, q.createdAt ?? .distantPast))
        }
        for r in try await workflow.reviews(projectID: nil, state: "pending", limit: 200) {
            open.append(("review", r.id, false, r.createdAt ?? .distantPast))
        }
        open.sort { $0.blocking != $1.blocking ? $0.blocking : $0.at < $1.at }
        var entries: [JSONValue] = []
        for item in open.prefix(DotProfile.maxEntries) {
            let l = try await AgendaService.load(kind: item.kind, itemID: item.id, user: user, db: db)
            var entry: [String: JSONValue] = [
                "art": .string(item.kind == "question" ? "frage" : "review"), "id": .string(item.id.uuidString),
                "projekt": .string(Self.short(l.project, 60)), "karte": .string(Self.short(l.task.title, 80)),
                "text": .string(Self.short(l.text, 200)), "optionen": .strings(l.options.map { "\($0.key): \(Self.short($0.label, 80))" }),
                "blockiert": .bool(item.blocking)]
            if let r = l.recommended { entry["empfehlung"] = .string(r) }
            entries.append(.object(entry))
        }
        return .object(["anzahl": .number(Double(open.count)), "eintraege": .array(entries),
                        "weitere": .number(Double(open.count - entries.count))])
    }

    private func dotCard(_ query: String, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let wanted = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !wanted.isEmpty else { throw Abort(.badRequest, reason: "invalid_arguments") }
        let found: TodoTask
        if let id = UUID(uuidString: wanted) {
            found = try await task(id, user: user, grant: grant, db: db)
        } else {
            let hits = try await TodoTask.query(on: db).filter(\.$projectID ~~ Array(grant.effectiveProjects))
                .filter(\.$title ~~ wanted).sort(\.$updatedAt, .descending).limit(DotProfile.maxEntries).all()
            guard let first = hits.first else { throw Abort(.notFound) }
            let exact = hits.filter { $0.title.caseInsensitiveCompare(wanted) == .orderedSame }
            if exact.count != 1, hits.count > 1 {
                var list: [JSONValue] = []
                for hit in hits {
                    let owner = try await project(hit.projectID, user: user, grant: grant, db: db)
                    list.append(.object(["id": .string(try hit.requireID().uuidString), "titel": .string(Self.short(hit.title, 80)),
                                         "projekt": .string(Self.short(owner.name, 60))]))
                }
                return .object(["treffer": .array(list)])
            }
            found = exact.first ?? first
        }
        let taskID = try found.requireID()
        let owner = try await project(found.projectID, user: user, grant: grant, db: db)
        let status = ["open": "offen", "in_progress": "in Arbeit", "in_review": "wartet auf Review", "done": "erledigt"]
        let questions = try await TaskQuestion.query(on: db).filter(\.$taskID == taskID).filter(\.$state == "open").limit(3).all()
        var out: [String: JSONValue] = [
            "id": .string(taskID.uuidString), "titel": .string(Self.short(found.title, 80)), "projekt": .string(Self.short(owner.name, 60)),
            "status": .string(status[found.status] ?? found.status), "offeneFragen": .strings(questions.map { Self.short($0.prompt, 200) })]
        if let review = try await TaskReview.query(on: db).filter(\.$taskID == taskID).filter(\.$state == "pending").first() {
            out["review"] = .string(Self.short(review.summary, 200))
        }
        if let note = try await TaskProgressNote.query(on: db).filter(\.$taskID == taskID).sort(\.$createdAt, .descending).first() {
            out["zuletzt"] = .string(Self.short(note.note, 300))
        }
        return .object(out)
    }

    static func short(_ text: String, _ max: Int) -> String { text.count <= max ? text : String(text.prefix(max - 1)) + "…" }

    // MARK: Propose

    private func dotPropose(_ kind: String, _ itemID: UUID, option raw: String?, text rawText: String?,
                            user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let l = try await AgendaService.load(kind: kind, itemID: itemID, user: user, db: db)
        // The same right the saving needs, checked before anything is read out (404 outside the connection's projects).
        _ = try await task(l.task.requireID(), user: user, grant: grant, db: db, role: kind == "question" ? .comment : .edit)
        let choice = try AgendaService.choice(kind: kind, loaded: l, option: raw, text: rawText)
        // Voice never releases anything dangerous: runner jobs move a Mac, and critical wishes belong to the app.
        let runner = kind == "question"
            ? try await TaskQuestion.find(itemID, on: db)?.agentQuestionID != nil
            : try await TaskReview.find(itemID, on: db)?.agentJobID != nil
        let said = [choice.option?.label, kind == "question" ? choice.text : nil, kind == "question" ? l.text : nil].compactMap { $0 }
        guard !runner, !said.contains(where: BrainResponder.isCritical) else { throw Abort(.forbidden, reason: "nur_in_der_app") }
        return try await dotStore(DotProposal(kind: kind, itemID: itemID, option: choice.option?.key, text: choice.text),
                                  confirm: choice.confirm, grant: grant, db: db)
    }

    private func dotProposeCard(project wanted: String, title raw: String, details: String?, user: User, grant: OAuthGrant,
                                db: any Database) async throws -> JSONValue {
        let title = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (1...200).contains(title.count), (details?.count ?? 0) <= 2000 else { throw Abort(.badRequest, reason: "invalid_arguments") }
        let all = try await Project.query(on: db).filter(\.$id ~~ Array(grant.effectiveProjects)).sort(\.$name).all()
        let name = wanted.trimmingCharacters(in: .whitespacesAndNewlines)
        let hits = all.filter { $0.id == UUID(uuidString: name) || $0.name.compare(name, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }
        guard hits.count == 1, let target = hits.first else { throw DotNoProject(names: all.prefix(20).map { Self.short($0.name, 60) }) }
        let projectID = try target.requireID()
        _ = try await project(projectID, user: user, grant: grant, db: db, role: .edit)
        let text = details?.trimmingCharacters(in: .whitespacesAndNewlines)
        return try await dotStore(DotProposal(kind: "card", text: text, projectID: projectID, title: title),
                                  confirm: "Neue Karte „\(title)“ im Projekt \(target.name) anlegen, richtig?", grant: grant, db: db)
    }

    private func dotStore(_ proposal: DotProposal, confirm: String, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let raw = AuthSupport.randomToken()
        try await OAuthSecret(raw: raw, kind: DotProfile.proposalKind, grantID: grant.requireID(),
                              payload: String(decoding: try JSONEncoder().encode(proposal), as: UTF8.self),
                              lifetime: DotProfile.proposalLifetime).save(on: db)
        return .object(["gespeichert": .bool(false), "rueckfrage": .string(confirm), "vorschlag": .string(raw)])
    }

    // MARK: Save after yes

    private func dotConfirm(_ raw: String, answer: String, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        guard let found = try await OAuthSecret.query(on: db).filter(\.$hash == AuthSupport.hash(raw)).first(),
              found.kind == DotProfile.proposalKind, try found.grantID == grant.requireID(),
              !found.consumed, found.expiresAt > Date() else { throw Abort(.conflict, reason: "vorschlag_abgelaufen") }
        guard DotProfile.isYes(answer) else { throw Abort(.conflict, reason: "kein_ausdrueckliches_ja") }
        let secretID = try found.requireID()
        // Used up before saving: two calls with the same yes must not save twice.
        let payload: String = try await db.transaction { tx in
            try await lockRow(table: OAuthSecret.schema, id: secretID, on: tx)
            guard let s = try await OAuthSecret.find(secretID, on: tx), !s.consumed else { throw Abort(.conflict, reason: "vorschlag_abgelaufen") }
            s.consumed = true; try await s.save(on: tx)
            return s.payload
        }
        let p = try JSONDecoder().decode(DotProposal.self, from: Data(payload.utf8))
        if p.kind == "card" {
            guard let projectID = p.projectID, let title = p.title else { throw Abort(.conflict, reason: "vorschlag_abgelaufen") }
            let details = [p.text, "Per Dot angelegt."].compactMap { $0?.isEmpty == false ? $0 : nil }.joined(separator: "\n\n")
            let made = try await callCreateTask(.object(["projectID": .string(projectID.uuidString), "title": .string(title),
                                                         "description": .string(details)]), user: user, grant: grant, db: db)
            return .object(["gespeichert": .bool(true), "id": made["id"], "karte": .string(title)])
        }
        guard let itemID = p.itemID else { throw Abort(.conflict, reason: "vorschlag_abgelaufen") }
        // Rights as of now: the project may have left the connection or the person's role may have shrunk.
        let l = try await AgendaService.load(kind: p.kind, itemID: itemID, user: user, db: db)
        _ = try await task(l.task.requireID(), user: user, grant: grant, db: db, role: p.kind == "question" ? .comment : .edit)
        let saved = try await AgendaService.save(kind: p.kind, itemID: itemID, loaded: l, option: p.option, text: p.text,
                                                 channel: .dot, user: user, db: db)
        return .object(["gespeichert": .bool(true), "antwort": .string(saved)])
    }
}

struct DotNoProject: Error { let names: [String] }
