import Crypto
import Fluent
import Vapor

// Business rules of T2 conversations (card 47829A7A, concept at Apple repo 4b6854e; first stage "Fragen klären per Gespräch"). Every query filters on the account; a
// foreign conversation is a 404. Nothing here stores or logs what the person says.

struct StartConversationRequest: Content {
    var client: String?
    var appVersion: String?
    var network: String?
    /// Card 18ADA170: a conversation about exactly this question or review (button on the card) instead of the whole agenda.
    var focus: Focus?
    /// Card 77FD6EFF: the answered call this conversation belongs to; the brain then knows why it called. String, so that
    /// a malformed id is a 404 like a foreign one instead of dropping the whole body.
    var callID: String?

    struct Focus: Content, Equatable {
        let kind: String
        let id: UUID
    }
}

struct ConversationUsage: Content, Equatable {
    let usedCents: Int
    let limitCents: Int
    /// From 80 % of the monthly limit (scene 04, like A3402FAD).
    let warning: Bool
    let reached: Bool
    /// "1,20 € von 5 €" with protected spaces (concept 3.10).
    let label: String
}

struct ConversationDTO: Content {
    let id: UUID
    let state: String
    /// `openai` (the one route of the first stage) | `text` (Z8)
    let route: String
    var usage: ConversationUsage?
    /// Counts of the agenda fixed at the start.
    var agenda: AgendaCounts?
    /// WebSocket of the OpenAI route on this server.
    var streamPath: String?
    /// Fixed hint for persons with local-only projects on the OpenAI route (scene 02, proposal).
    let localOnlyNotice: Bool
    var localOnlyNoticeText: String?
    /// Deprecated aliases: installed Apple apps still read the old names.
    let kubusNotice: Bool
    var kubusNoticeText: String?
}

struct EndConversationRequest: Content { var reason: String? }

struct TurnRequest: Content {
    let nr: Int
    var kind: String?
    var speechMs: Int?
    var pauseMs: Int?
    var immediateToneMs: Int?
    var answerTextMs: Int?
    var answerToneMs: Int?
    var answerDurationMs: Int?
    var interrupted: Bool?
    var interruptedIn: String?
    var stopMs: Int?
    var queued: Bool?
    var gaps: Int?
    var error: String?
}

struct TurnDTO: Content {
    let nr: Int
    let firstToneMs: Int?
    /// Target "2-3 s" read as at most 3 s for a single exchange (assumption A13: the immediate answer counts).
    let withinTarget: Bool?
}

struct VoiceGrantRequest: Content {
    let principalType: String
    let principalID: UUID
    var monthlyLimitCents: Int?
}

struct VoiceGrantDTO: Content {
    let id: UUID
    let principalType: String
    let principalID: UUID
    let principalName: String
    let monthlyLimitCents: Int?
}

struct VoiceGrantList: Content { let grants: [VoiceGrantDTO] }

struct VoiceConversationSettingsDTO: Content {
    let allowed: Bool
    let usage: ConversationUsage?
    /// Who raises the limit; nil when the person manages it.
    let limitManagedBy: String?
    /// The server has the OpenAI key (without it a start answers `no_route`).
    let routeConfigured: Bool
    /// A Mac runner with the capability `sprache` beat within the last 90 s: the Brain reads the answers soon (card 18ADA170).
    let brainReachable: Bool
}

enum ConversationService {
    static let retention: TimeInterval = 90 * 86400

    static let limitStatus = "Monatslimit für OpenAI erreicht. Weiter mit Text."

    // MARK: Right "Sprache nutzen"

    /// Administrators always; others with a grant for themselves or for a team they belong to (accepted). Returns the
    /// person's own limit when one is set.
    static func right(_ user: User, db: any Database) async throws -> (allowed: Bool, limitCents: Int?, grantedBy: UUID?) {
        let id = try user.requireID()
        if let own = try await VoiceGrant.query(on: db).filter(\.$principalType == "person").filter(\.$principalID == id).first() {
            return (true, own.monthlyLimitCents, own.grantedBy)
        }
        if user.isAdmin { return (true, nil, nil) }
        let teams = try await TeamMembership.query(on: db).filter(\.$userID == id).filter(\.$accepted == true).all().map(\.teamID)
        if !teams.isEmpty, let team = try await VoiceGrant.query(on: db).filter(\.$principalType == "team").filter(\.$principalID ~~ teams).first() {
            return (true, nil, team.grantedBy)
        }
        return (false, nil, nil)
    }

    static func limitCents(_ user: User, config: SpeechConfig, db: any Database) async throws -> Int {
        try await right(user, db: db).limitCents ?? config.monthlyLimitCents
    }

    static func usedMicroEUR(owner: UUID, db: any Database, now: Date = Date()) async throws -> Int {
        try await VoiceSpeechUsage.query(on: db).filter(\.$ownerID == owner).filter(\.$month == SpeechService.month(now)).first()?.costMicroEUR ?? 0
    }

    static func euro(_ cents: Int) -> String {
        cents % 100 == 0 ? "\(cents / 100)\u{00A0}€" : String(format: "%d,%02d\u{00A0}€", cents / 100, cents % 100)
    }

    static func usage(_ user: User, config: SpeechConfig, db: any Database) async throws -> ConversationUsage {
        let used = try await usedMicroEUR(owner: user.requireID(), db: db) / 10_000
        let limit = try await limitCents(user, config: config, db: db)
        return ConversationUsage(usedCents: used, limitCents: limit, warning: limit > 0 && used * 100 >= limit * 80,
                                 reached: used >= limit, label: "\(euro(used)) von \(euro(limit))")
    }

    /// The sentence that names who raises the limit (concept 1.5 "Wer hebt die Grenze?").
    static func limitReachedSentence(_ user: User, db: any Database) async throws -> String {
        if let manager = try await limitManager(user, db: db) {
            return "Dein Monatslimit für OpenAI ist erreicht. \(manager) kann es anheben. Schreib mir bis dahin."
        }
        return "Dein Monatslimit für OpenAI ist erreicht. Du kannst es auf dem Server anheben."
    }

    /// nil when the person manages the limit (administrator without a person grant from someone else).
    static func limitManager(_ user: User, db: any Database) async throws -> String? {
        let r = try await right(user, db: db)
        if let by = r.grantedBy, by != (try user.requireID()), let granter = try await User.find(by, on: db) { return granter.displayName }
        if user.isAdmin { return nil }
        return try await User.query(on: db).filter(\.$isAdmin == true).first()?.displayName
    }

    /// Who adds the missing OpenAI key: the person themself as administrator, otherwise an administrator by name.
    static func missingKeySentence(_ user: User, db: any Database) async throws -> String {
        if user.isAdmin { return "Du kannst ihn auf dem Server als Secret todo_openai_key hinterlegen. Schreiben kannst du dem Brain jederzeit." }
        let admin = try await User.query(on: db).filter(\.$isAdmin == true).first()?.displayName ?? "Die Verwaltung"
        return "\(admin) kann ihn auf dem Server hinterlegen. Schreiben kannst du dem Brain jederzeit."
    }

    static func hasKubusProjects(_ user: User, db: any Database, localOnly configured: Set<UUID>) async throws -> Bool {
        return try await Project.query(on: db).filter(\.$ownerID == user.requireID()).all()
            .contains { VoicePrivacy.isBlockedName($0.name) || configured.contains($0.id ?? UUID()) }
    }

    // MARK: Start

    /// Why no conversation is possible: the server has no key, or the person's monthly limit is reached (text only).
    enum NoRouteCase: String, Sendable {
        case openAINotConfigured = "openai_not_configured"
        case limitReached = "limit_reached"
        var title: String { self == .limitReached ? "Monatslimit erreicht" : "Auf dem Server fehlt der OpenAI-Schlüssel" }
    }
    struct NoRoute: Error { let c: NoRouteCase }
    struct NotAllowed: Error {}

    /// Can this person talk at all? Throws `NotAllowed` or `NoRoute`. Shared by the conversation start and by calls (card
    /// 08E93117: nothing rings when no conversation could follow).
    static func requireAvailable(_ user: User, config: SpeechConfig, db: any Database) async throws {
        guard try await right(user, db: db).allowed else { throw NotAllowed() }
        guard config.apiKey != nil else { throw NoRoute(c: .openAINotConfigured) }
        guard !(try await usage(user, config: config, db: db).reached) else { throw NoRoute(c: .limitReached) }
    }

    /// The one route of the first stage: OpenAI Realtime from the server (docs/telefon-t2/FRAGEN-PER-GESPRAECH.md). The agenda
    /// is fixed here, in speaking order, without local-only (Kubus) entries.
    static func start(_ user: User, body: StartConversationRequest, config: SpeechConfig, db: any Database,
                      localOnly: Set<UUID>, now: Date = Date()) async throws -> ConversationDTO {
        try await requireAvailable(user, config: config, db: db)
        let c = VoiceConversation()
        c.callID = try await ownCall(body.callID, user: user, db: db)
        c.ownerID = try user.requireID(); c.route = "openai"; c.startedAt = now; c.localOnlySkipped = 0
        c.client = clip(body.client, 20); c.appVersion = clip(body.appVersion, 40); c.network = clip(body.network, 20)
        c.secondsOpenAI = 0; c.turns = 0; c.interruptions = 0
        c.gaps = 0; c.gapsMs = 0; c.reconnects = 0; c.costOpenAIMicroEUR = 0; c.warningShown = false
        // Z0 -> Z1 (route is being chosen) -> Z2 (route chosen): the start answer already carries the route.
        c.state = ConversationState.z0.next(.start)!.next(.routeChosen)!.rawValue
        try await c.save(on: db)
        do { try await AgendaService.fix(c, user: user, db: db, focus: body.focus, localOnly: localOnly) } catch { try? await c.delete(on: db); throw error }
        c.connectMs = Int(Date().timeIntervalSince(now) * 1000)
        try await c.save(on: db)
        return try await dto(c, user: user, config: config, db: db, localOnly: localOnly)
    }

    /// nil without a call; 404 unless it is an own one.
    private static func ownCall(_ raw: String?, user: User, db: any Database) async throws -> UUID? {
        guard let raw else { return nil }
        guard let id = UUID(uuidString: raw), let call = try await Call.find(id, on: db), call.calleeID == (try user.requireID())
        else { throw Abort(.notFound) }
        return id
    }

    private static func clip(_ s: String?, _ n: Int) -> String? { s.map { String($0.prefix(n)) } }

    static func dto(_ c: VoiceConversation, user: User, config: SpeechConfig, db: any Database,
                    localOnly: Set<UUID>) async throws -> ConversationDTO {
        let id = try c.requireID()
        let notice = try await hasKubusProjects(user, db: db, localOnly: localOnly)
        return ConversationDTO(id: id, state: c.state, route: c.conversationState == .z8 ? "text" : c.route,
                               usage: try await usage(user, config: config, db: db),
                               agenda: try await AgendaService.counts(c, db: db),
                               streamPath: c.conversationState.isEnded ? nil : "/v1/voice/conversations/\(id)/stream",
                               localOnlyNotice: notice, localOnlyNoticeText: notice ? "Über OpenAI bitte keine Patientendaten nennen." : nil,
                               kubusNotice: notice, kubusNoticeText: notice ? "Über OpenAI bitte keine Patientendaten nennen." : nil)
    }

    /// The conversation of this person; Z10 longer than 10 s ends it. 404 when foreign.
    static func load(_ id: UUID, user: User, db: any Database, localOnly: Set<UUID>, now: Date = Date()) async throws -> VoiceConversation {
        guard let c = try await VoiceConversation.find(id, on: db), c.ownerID == (try user.requireID()) else { throw Abort(.notFound) }
        if c.conversationState == .z10, let lost = c.lostAt, now.timeIntervalSince(lost) >= 10 {
            try await finish(c, state: .z11, reason: "verbindung", user: user, db: db, localOnly: localOnly, now: now,
                             status: "Das Gespräch wurde getrennt. Offene Fragen bleiben offen.")
        }
        return c
    }

    private static func accrue(_ c: VoiceConversation, until now: Date) {
        c.secondsOpenAI = max(0, Int(now.timeIntervalSince(c.startedAt).rounded()))
    }

    /// Ends the conversation (Z8 text only, Z11 ended): the summary of the agenda and the header line in #brain (concept 2.1).
    static func finish(_ c: VoiceConversation, state: ConversationState, reason: String, user: User, db: any Database,
                       localOnly: Set<UUID>, now: Date = Date(), status: String? = nil) async throws {
        guard !c.conversationState.isEnded else { return }
        accrue(c, until: now)
        c.state = state.rawValue; c.endedAt = now; c.endReason = reason
        c.usageAfterCents = try await usedMicroEUR(owner: c.ownerID, db: db, now: now) / 10_000
        try await c.save(on: db)
        let channel = ChannelService(user: user, db: db)
        if let status { try await channel.appendBrainMessage(kind: "status", text: status) }
        if let summary = try await AgendaService.summary(c, user: user, db: db, localOnly: localOnly) {
            try await channel.appendBrainMessage(kind: "text", text: summary)
        }
        let minutes = max(1, Int((now.timeIntervalSince(c.startedAt) / 60).rounded()))
        try await channel.appendBrainMessage(kind: "status",
            text: "Gespräch · \(minutes) Min. · OpenAI · " + euro((c.costOpenAIMicroEUR + 9_999) / 10_000))
    }

    // MARK: Turns and export (DoD 4)

    static func addTurn(_ c: VoiceConversation, _ body: TurnRequest, db: any Database) async throws -> VoiceTurn {
        guard (1...10_000).contains(body.nr) else { throw Abort(.badRequest, reason: "invalid_turn") }
        func ms(_ v: Int?) throws -> Int? {
            guard let v else { return nil }
            guard (0...3_600_000).contains(v) else { throw Abort(.badRequest, reason: "invalid_turn") }
            return v
        }
        let kinds = ["lagefrage", "auftrag", "antwort", "abgelehnt", "abgebrochen", "unverstanden"]
        if let k = body.kind, !kinds.contains(k) { throw Abort(.badRequest, reason: "invalid_turn") }
        if let i = body.interruptedIn, !["sofort", "warten", "antwort"].contains(i) { throw Abort(.badRequest, reason: "invalid_turn") }
        let id = try c.requireID()
        let t = try await VoiceTurn.query(on: db).filter(\.$conversationID == id).filter(\.$nr == body.nr).first() ?? {
            let n = VoiceTurn()
            n.conversationID = id; n.nr = body.nr; n.route = c.route; n.kind = body.kind ?? "unverstanden"
            n.interrupted = false; n.queued = false; n.gaps = 0; n.createdAt = Date()
            return n
        }()
        if let k = body.kind { t.kind = k }
        t.speechMs = try ms(body.speechMs) ?? t.speechMs
        t.pauseMs = try ms(body.pauseMs) ?? t.pauseMs
        t.immediateToneMs = try ms(body.immediateToneMs) ?? t.immediateToneMs
        t.answerTextMs = try ms(body.answerTextMs) ?? t.answerTextMs
        t.answerToneMs = try ms(body.answerToneMs) ?? t.answerToneMs
        t.answerDurationMs = try ms(body.answerDurationMs) ?? t.answerDurationMs
        t.stopMs = try ms(body.stopMs) ?? t.stopMs
        t.firstToneMs = [t.immediateToneMs, t.answerToneMs].compactMap { $0 }.min()
        if let v = body.interrupted { t.interrupted = v }
        if let v = body.interruptedIn { t.interruptedIn = v }
        if let v = body.queued { t.queued = v }
        if let v = body.gaps { t.gaps = max(0, min(v, 10_000)) }
        if let e = body.error {
            guard e.count <= 40, e.unicodeScalars.allSatisfy({ ("a"..."z").contains($0) || $0 == "_" }) else { throw Abort(.badRequest, reason: "invalid_turn") }
            t.error = e
        }
        try await t.save(on: db)
        c.turns = max(c.turns, body.nr)
        try await c.save(on: db)
        return t
    }

    static let turnColumns = "gespraech_id,nr,weg,art,sprechdauer_ms,pause_erkennung_ms,sofort_ton_ms,antwort_text_ms,antwort_ton_ms,erster_ton_ms,antwort_dauer_ms,unterbrochen,unterbrochen_in,stopp_ms,eingereiht,aussetzer_anzahl,fehler,server_erster_ton_ms"
    static let conversationColumns = "gespraech_id,nutzer,geraet,netz,weg_wahl,weg_start,mac,start,ende,dauer_s,verbindungsaufbau_ms,dauer_mac_s,dauer_openai_s,wortwechsel_anzahl,unterbrechungen_anzahl,weg_wechsel_anzahl,weg_wechsel_grund,rueckfrage_antwort,rueckfrage_ms,aussetzer_anzahl,aussetzer_ms,neu_verbunden_anzahl,ende_grund,kosten_openai_cent,kosten_sofort_cent,kosten_quelle,grenze_stand_cent,warnung_gezeigt"

    /// Own conversations; all for an administrator (who pays, concept 2.2/A7). Numbers and fixed codes only.
    static func visible(_ user: User, from: Date?, to: Date?, db: any Database) async throws -> [VoiceConversation] {
        var q = VoiceConversation.query(on: db)
        if !user.isAdmin { q = q.filter(\.$ownerID == (try user.requireID())) }
        if let from { q = q.filter(\.$startedAt >= from) }
        if let to { q = q.filter(\.$startedAt < to) }
        return try await q.sort(\.$startedAt).all()
    }

    static func turnsCSV(_ user: User, from: Date?, to: Date?, db: any Database) async throws -> String {
        let convs = try await visible(user, from: from, to: to, db: db)
        var lines = [turnColumns]
        let ids = try convs.map { try $0.requireID() }
        guard !ids.isEmpty else { return lines.joined(separator: "\n") + "\n" }
        let turns = try await VoiceTurn.query(on: db).filter(\.$conversationID ~~ ids).sort(\.$createdAt).sort(\.$nr).all()
        func n(_ v: Int?) -> String { v.map(String.init) ?? "" }
        for t in turns {
            lines.append([t.conversationID.uuidString, "\(t.nr)", t.route, t.kind, n(t.speechMs), n(t.pauseMs), n(t.immediateToneMs),
                          n(t.answerTextMs), n(t.answerToneMs), n(t.firstToneMs), n(t.answerDurationMs), t.interrupted ? "ja" : "nein",
                          t.interruptedIn ?? "", n(t.stopMs), t.queued ? "ja" : "nein", "\(t.gaps)", t.error ?? "", n(t.serverFirstAudioMs)]
                .joined(separator: ","))
        }
        return lines.joined(separator: "\n") + "\n"
    }

    static func conversationsCSV(_ user: User, from: Date?, to: Date?, db: any Database) async throws -> String {
        let f = ISO8601DateFormatter()
        func n(_ v: Int?) -> String { v.map(String.init) ?? "" }
        var lines = [conversationColumns]
        for c in try await visible(user, from: from, to: to, db: db) {
            let duration = c.endedAt.map { Int($0.timeIntervalSince(c.startedAt).rounded()) }
            let device = [c.client, c.appVersion].compactMap { $0?.replacingOccurrences(of: ",", with: " ") }.joined(separator: " ")
            // The columns of concept 4.2 stay; route choice, Mac and route switch are fixed until the local route follows.
            lines.append([try c.requireID().uuidString, c.ownerID.uuidString, device, c.network ?? "", "openai", c.route,
                          "", f.string(from: c.startedAt),
                          c.endedAt.map(f.string) ?? "", n(duration), n(c.connectMs), "0", "\(c.secondsOpenAI)", "\(c.turns)",
                          "\(c.interruptions)", "0", "", "", "",
                          "\(c.gaps)", "\(c.gapsMs)", "\(c.reconnects)", c.endReason ?? "", "\((c.costOpenAIMicroEUR + 9_999) / 10_000)",
                          "0", "gemessen", n(c.usageAfterCents), c.warningShown ? "ja" : "nein"].joined(separator: ","))
        }
        return lines.joined(separator: "\n") + "\n"
    }

    /// Retention 90 days (assumption A10); idempotent, runs with the voice retention sweep.
    static func sweep(db: any Database, now: Date = Date()) async throws {
        try await VoiceConversation.query(on: db).filter(\.$startedAt < now.addingTimeInterval(-retention)).delete()
    }

    // MARK: Grants (administrator)

    static func grants(db: any Database) async throws -> [VoiceGrantDTO] {
        var out: [VoiceGrantDTO] = []
        for g in try await VoiceGrant.query(on: db).sort(\.$createdAt).all() {
            let name: String?
            if g.principalType == "team" { name = try await Team.find(g.principalID, on: db)?.name }
            else { name = try await User.find(g.principalID, on: db)?.displayName }
            out.append(VoiceGrantDTO(id: try g.requireID(), principalType: g.principalType, principalID: g.principalID,
                                     principalName: name ?? "", monthlyLimitCents: g.monthlyLimitCents))
        }
        return out
    }

    static func putGrant(_ body: VoiceGrantRequest, by admin: User, db: any Database) async throws -> VoiceGrantDTO {
        guard admin.isAdmin else { throw Abort(.forbidden, reason: "admin_required") }
        guard ["person", "team"].contains(body.principalType) else { throw Abort(.badRequest, reason: "invalid_principal") }
        if let l = body.monthlyLimitCents, !(0...1_000_000).contains(l) || body.principalType == "team" {
            throw Abort(.badRequest, reason: "invalid_limit")
        }
        let exists: Bool
        if body.principalType == "team" { exists = try await Team.find(body.principalID, on: db) != nil }
        else { exists = try await User.find(body.principalID, on: db) != nil }
        guard exists else { throw Abort(.notFound) }
        let g = try await VoiceGrant.query(on: db).filter(\.$principalType == body.principalType).filter(\.$principalID == body.principalID).first() ?? VoiceGrant()
        if g.id == nil { g.principalType = body.principalType; g.principalID = body.principalID; g.createdAt = Date() }
        g.monthlyLimitCents = body.monthlyLimitCents; g.grantedBy = try admin.requireID()
        try await g.save(on: db)
        return try await grants(db: db).first { $0.id == g.id }!
    }

    static func deleteGrant(_ id: UUID, by admin: User, db: any Database) async throws {
        guard admin.isAdmin else { throw Abort(.forbidden, reason: "admin_required") }
        guard let g = try await VoiceGrant.find(id, on: db) else { throw Abort(.notFound) }
        try await g.delete(on: db)
    }

    // MARK: Settings

    static func settings(_ user: User, config: SpeechConfig, db: any Database) async throws -> VoiceConversationSettingsDTO {
        let allowed = try await right(user, db: db).allowed
        return VoiceConversationSettingsDTO(allowed: allowed, usage: allowed ? try await usage(user, config: config, db: db) : nil,
                                            limitManagedBy: try await limitManager(user, db: db),
                                            routeConfigured: config.apiKey != nil,
                                            brainReachable: try await VoiceService.reachableDevice(owner: user.requireID(), db: db))
    }
}
