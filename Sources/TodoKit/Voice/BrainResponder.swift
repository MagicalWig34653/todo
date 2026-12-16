import Fluent
import Vapor

// Answer logic of the brain for spoken requests (ADR 0030 step 5, T1 minimum).
//
// The transcript of a recording is classified with fixed word rules (no model, no network):
//   refused   a class C action (delete, transfer, revoke a share, deploy, ...): never run from speech. The answer sends the
//             person to the app. No confirmation request is created either: speech has no connection (grant), and a
//             mis-heard name must not even prepare a deletion (ADR 0030 risks: wrong transcripts, foreign speakers).
//   status    "wie steht es": answered by the server from the command center and the open questions.
//   forwarded everything else: stays in the channel as `voice_in` with its transcript for the brain session
//             (`list_channel_messages`); the person gets a short receipt.
// Transcripts and reply texts are user data: nothing here logs them.
//
// Cloud voice (Lino 03.12.2026: OpenAI speech output allowed, Kubus patient data never): every answer says whether the runner
// may hand its text to a cloud voice (`cloudVoice`). The fixed texts may; a status answer only when none of its content lines
// comes from a local-only project (see `VoicePrivacy`). The runner treats a missing field as "no".

enum BrainIntent: String, Codable, Sendable {
    case status, refused, forwarded
}

struct BrainReply: Content, Equatable {
    let intent: String
    let replyText: String
    /// Whether this text may be spoken by a cloud voice (contracts/voice.yaml 1.4.0).
    let cloudVoice: Bool
}

/// Projects whose content never goes to a cloud voice: every project whose own name or the name of one of its parent
/// projects contains "kubus" (case and accents ignored), every project listed in `TODO_VOICE_LOCAL_ONLY_PROJECTS`
/// (comma separated ids) and all their subprojects. Content without a known project counts as local only (fail closed).
enum VoicePrivacy {
    static let blockedTerms = ["kubus"]
    static let configKey = "TODO_VOICE_LOCAL_ONLY_PROJECTS"

    static func configuredIDs() -> Set<UUID> {
        Set((Environment.get(configKey) ?? "").split(separator: ",").compactMap { UUID(uuidString: $0.trimmingCharacters(in: .whitespaces)) })
    }

    static func isBlockedName(_ name: String) -> Bool {
        let folded = name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil)
        return blockedTerms.contains { folded.contains($0) }
    }

    /// Free text without a project reference (the reason of a call): local only when it says "kubus" or names a local-only
    /// project the person sees, word for word.
    static func namesLocalOnly(_ text: String, user: User, db: any Database) async throws -> Bool {
        if isBlockedName(text) { return true }
        let words = " " + BrainResponder.words(text).joined(separator: " ") + " "
        for project in try await ProjectAccess(user: user, db: db).visibleProjects() {
            let name = BrainResponder.words(project.name).joined(separator: " ")
            if !name.isEmpty, words.contains(" \(name) "), try await anyLocalOnly([project.requireID()], db: db) { return true }
        }
        return false
    }

    /// True when any of `projectIDs` (nil = content without a project) is local only.
    static func anyLocalOnly(_ projectIDs: [UUID?], db: any Database) async throws -> Bool {
        let configured = configuredIDs()
        var cache: [UUID: Project] = [:]
        for case let id in projectIDs {
            guard var current = id else { return true }
            var depth = 0
            while true {
                if configured.contains(current) { return true }
                let project: Project
                if let hit = cache[current] { project = hit } else {
                    guard let found = try await Project.find(current, on: db) else { return true }
                    cache[current] = found; project = found
                }
                if isBlockedName(project.name) { return true }
                guard let parent = project.parentID, depth < 64 else { break }
                current = parent; depth += 1
            }
        }
        return false
    }
}

enum BrainResponder {
    static let maxText = ChannelService.maxText

    static let refusedText = "Das führe ich nicht per Sprache aus. Löschen, Übertragen, Freigaben entziehen und Deployen bestätigst du selbst in der App."
    static let forwardedText = "Verstanden, ich habe es an das Brain weitergegeben. Die Antwort kommt hier im Kanal."

    // MARK: Classification

    /// Lowercase words, umlauts spelled out (`Löschen` and `loeschen` match the same stem). Composes decomposed umlauts
    /// and drops invisible format characters (soft hyphen, zero width space) first, so that they cannot split a word.
    static func words(_ text: String) -> [String] {
        let visible = String(String.UnicodeScalarView(text.unicodeScalars.filter { $0.properties.generalCategory != .format }))
        var folded = visible.precomposedStringWithCanonicalMapping.lowercased()
        for (from, to) in [("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")] { folded = folded.replacingOccurrences(of: from, with: to) }
        return folded.split(whereSeparator: { !$0.isLetter && !$0.isNumber }).map(String.init)
    }

    /// Stems of class C actions (docs/MCP-PARITAET.md): deleting, transferring ownership, revoking shares, deploying.
    private static let classCStems = ["loesch", "entfern", "deploy", "uebertrag", "uebergib", "uebergeb", "entzieh", "entzog",
                                      "widerruf", "veroeffentlich", "zerstoer", "vernicht", "ausroll", "ausliefer", "delete",
                                      "remove", "erase", "revoke", "transfer", "publish"]

    /// Wishes made of two parts: every word group needs one word that starts with one of its stems.
    private static let classCPairs: [[[String]]] = [
        [["freigabe"], ["beend", "aufheb", "hebe", "zurueck", "zieh", "kuendig", "sperr"]],
        [["wirf", "werf", "schmeiss"], ["weg"]],
        [["live"], ["schalt", "stell", "bring"]],
    ]

    /// Whether a text asks for a class C action (also used by the Dot voice profile).
    static func isCritical(_ text: String) -> Bool { isClassC(words(text)) }
    private static func isClassC(_ words: [String]) -> Bool {
        func has(_ stems: [String]) -> Bool { words.contains { word in stems.contains { word.hasPrefix($0) } } }
        return has(classCStems) || classCPairs.contains { $0.allSatisfy(has) }
    }

    private static func contains(_ words: [String], _ phrase: [String]) -> Bool {
        guard !phrase.isEmpty, words.count >= phrase.count else { return false }
        for start in 0...(words.count - phrase.count) where zip(words[start...], phrase).allSatisfy({ $0.0 == $0.1 }) { return true }
        return false
    }

    static func classify(_ text: String) -> BrainIntent {
        let w = words(text)
        // Class C wins over everything else, also in a sentence that starts with a status question.
        if isClassC(w) { return .refused }
        let phrases = [["wie", "steht"], ["wie", "stehts"], ["was", "steht", "an"], ["was", "ist", "los"], ["was", "gibt", "es", "neues"]]
        if phrases.contains(where: { contains(w, $0) }) { return .status }
        // A single word like "Status" asks for it only in a short sentence; inside a longer order it goes to the brain.
        if w.count <= 5, w.contains(where: { ["lage", "ueberblick", "status", "lagebericht", "zusammenfassung"].contains($0) }) { return .status }
        if zip(w, w.dropFirst()).contains(where: { $0.0.hasPrefix("offen") && $0.1.hasPrefix("frage") }) { return .status }
        return .forwarded
    }

    // MARK: Reply

    static func reply(to transcript: String, user: User, db: any Database) async throws -> BrainReply {
        switch classify(transcript) {
        case .refused: return BrainReply(intent: BrainIntent.refused.rawValue, replyText: refusedText, cloudVoice: true)
        case .forwarded: return BrainReply(intent: BrainIntent.forwarded.rawValue, replyText: forwardedText, cloudVoice: true)
        case .status:
            let status = try await statusText(user: user, db: db)
            return BrainReply(intent: BrainIntent.status.rawValue, replyText: status.text, cloudVoice: status.cloudVoice)
        }
    }

    private static func plural(_ n: Int, _ one: String, _ many: String) -> String { "\(n) \(n == 1 ? one : many)" }

    private static func clip(_ text: String, _ limit: Int) -> String {
        let flat = text.split(whereSeparator: { $0.isNewline || $0 == "\t" }).joined(separator: " ")
            .trimmingCharacters(in: .whitespaces)
        guard flat.count > limit else { return flat }
        return String(flat.prefix(limit - 1)).trimmingCharacters(in: .whitespaces) + "…"
    }

    /// Plain text without Markdown (it is also spoken). Account scope, the rights of the person: the same services as
    /// the app, nothing is read around the sharing rules. Always at most `maxText` characters. `cloudVoice` is false as soon
    /// as a line in the text comes from a local-only project (`VoicePrivacy`); the headline (counts only) never blocks.
    /// `cloudOnly` leaves such lines out instead (the conversation hands the text to OpenAI).
    static func statusText(user: User, db: any Database, cloudOnly: Bool = false) async throws -> (text: String, cloudVoice: Bool) {
        var query = CommandCenterQuery()
        query.updatesLimit = 1
        let center = try await CommandCenterService(user: user, db: db).build(query)
        let s = center.summary
        let workflow = WorkflowService(user: user, db: db)
        let questions = try await workflow.questions(projectID: nil, taskID: nil, state: "open", limit: 10)
        let reviews = try await workflow.reviews(projectID: nil, state: "pending", limit: 10)
        let running = center.lanes?.first { $0.key == "running" }?.cards ?? []

        var head = "Lage: \(plural(s.running, "Aufgabe läuft", "Aufgaben laufen")), \(plural(s.openQuestions, "offene Frage", "offene Fragen")), "
            + "\(plural(s.pendingReviews, "Review wartet", "Reviews warten"))"
        if s.pendingConfirmations > 0 { head += ", \(plural(s.pendingConfirmations, "Bestätigungsanfrage", "Bestätigungsanfragen")) in der App" }
        if s.blocked > 0 { head += ", \(s.blocked) blockiert" }
        if s.overdue > 0 { head += ", \(s.overdue) überfällig" }
        head += "."

        var local: Set<UUID?> = []
        if cloudOnly {
            for id in Set(questions.map(\.projectID) as [UUID?] + reviews.map(\.projectID) + running.map(\.project.id))
            where try await VoicePrivacy.anyLocalOnly([id], db: db) { local.insert(id) }
        }
        var sections: [(lines: [String], projects: [UUID?])] = [([head], [])]
        func section(_ title: String, total: Int, lines all: [(String, UUID?)]) {
            let lines = all.filter { !local.contains($0.1) }
            guard !lines.isEmpty else { return }
            var block = [title] + lines.map(\.0)
            if total > lines.count { block.append("… und \(total - lines.count) weitere") }
            sections.append((block, lines.map(\.1)))
        }
        section("Offene Fragen:", total: s.openQuestions, lines: questions.map { q in
            let place = [q.taskTitle, q.projectName].compactMap { $0 }.joined(separator: ", ")
            return ("- \(clip(q.prompt, 200))" + (place.isEmpty ? "" : " (\(clip(place, 100)))"), q.projectID)
        })
        section("Reviews:", total: s.pendingReviews, lines: reviews.map { r in
            let place = [r.taskTitle, r.projectName].compactMap { $0 }.joined(separator: ", ")
            return ("- \(clip(r.summary, 200))" + (place.isEmpty ? "" : " (\(clip(place, 100)))"), r.projectID)
        })
        section("Läuft gerade:", total: s.running, lines: running.prefix(5).map {
            ("- \(clip($0.task.title, 120)) (\(clip($0.project.name, 80)))", Optional($0.project.id))
        })

        // Whole sections only; the first one (the headline) always fits.
        var text = ""
        var spokenProjects: [UUID?] = []
        for block in sections {
            let part = block.lines.joined(separator: "\n")
            let joined = text.isEmpty ? part : text + "\n\n" + part
            if joined.count > maxText { break }
            text = joined
            spokenProjects += block.projects
        }
        let localOnly = try await VoicePrivacy.anyLocalOnly(spokenProjects, db: db)
        return (String(text.prefix(maxText)), !localOnly)
    }
}
