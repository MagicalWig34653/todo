import Fluent
import SQLKit
import Vapor

// Data of T2 conversations (card 47829A7A). No content: no wording, no project names, no card titles (concept 4.1, ADR 0030).
// Answers are saved on the questions and reviews themselves; the tables here hold state, agenda order, times and cost. A proposal
// waits in `voice_agenda_steps` only until the person confirms it.

/// Right "Sprache nutzen" (permission concept 6.3, card 9): an account release of level "nutzen" from the person who pays the
/// server key (administrator) to a person or a team. Administrators always may. No row for a team: off (S2, team LAB).
final class VoiceGrant: Model, @unchecked Sendable {
    static let schema = "voice_grants"
    @ID(key: .id) var id: UUID?
    /// `person` | `team`
    @Field(key: "principal_type") var principalType: String
    @Field(key: "principal_id") var principalID: UUID
    /// Monthly limit for this person (S1, "je Person änderbar"); nil = server default `TODO_TTS_MONTHLY_LIMIT_CENTS`.
    @OptionalField(key: "monthly_limit_cents") var monthlyLimitCents: Int?
    @Field(key: "granted_by") var grantedBy: UUID
    @Field(key: "created_at") var createdAt: Date
    init() {}
}

/// One conversation (concept 4.2: one row per conversation, kept 90 days, assumption A10).
final class VoiceConversation: Model, @unchecked Sendable {
    static let schema = "voice_conversations"
    @ID(key: .id) var id: UUID?
    @Field(key: "owner_id") var ownerID: UUID
    @Field(key: "state") var state: String
    @OptionalField(key: "state_before") var stateBefore: String?
    /// `openai` (the one route of the first stage; `local` follows).
    @Field(key: "route") var route: String
    /// Agenda entries of local-only projects (Kubus) left out on the OpenAI route.
    @Field(key: "local_only_skipped") var localOnlySkipped: Int
    @OptionalField(key: "call_id") var callID: UUID?
    /// Since when the phone's socket is gone (Z10).
    @OptionalField(key: "lost_at") var lostAt: Date?
    @OptionalField(key: "client") var client: String?
    @OptionalField(key: "app_version") var appVersion: String?
    @OptionalField(key: "network") var network: String?
    @Field(key: "started_at") var startedAt: Date
    @OptionalField(key: "ended_at") var endedAt: Date?
    @OptionalField(key: "end_reason") var endReason: String?
    @OptionalField(key: "connect_ms") var connectMs: Int?
    @Field(key: "seconds_openai") var secondsOpenAI: Int
    @Field(key: "turns") var turns: Int
    @Field(key: "interruptions") var interruptions: Int
    @Field(key: "gaps") var gaps: Int
    @Field(key: "gaps_ms") var gapsMs: Int
    @Field(key: "reconnects") var reconnects: Int
    @Field(key: "cost_openai_micro_eur") var costOpenAIMicroEUR: Int
    @OptionalField(key: "usage_after_cents") var usageAfterCents: Int?
    @Field(key: "warning_shown") var warningShown: Bool
    init() {}

    var conversationState: ConversationState { ConversationState(rawValue: state) ?? .z11 }
}

/// One entry of the agenda of a conversation ("Fragen klären per Gespräch"): an open question or a pending review the person
/// may answer, fixed at the start in speaking order. The proposal is kept only until the person confirms it.
final class VoiceAgendaStep: Model, @unchecked Sendable {
    static let schema = "voice_agenda_steps"
    @ID(key: .id) var id: UUID?
    @Field(key: "conversation_id") var conversationID: UUID
    @Field(key: "position") var position: Int
    /// `question` | `review`
    @Field(key: "kind") var kind: String
    @Field(key: "item_id") var itemID: UUID
    /// `open` | `proposed` | `answered` | `later`
    @Field(key: "status") var status: String
    /// Letter of the proposed option (A, B, ...), nil for free text only.
    @OptionalField(key: "proposal_option") var proposalOption: String?
    @OptionalField(key: "proposal_text") var proposalText: String?
    init() {}
}

/// One exchange (concept 4.3). App times are taken on the app's clock; `server_first_audio_ms` on the server's.
final class VoiceTurn: Model, @unchecked Sendable {
    static let schema = "voice_turns"
    @ID(key: .id) var id: UUID?
    @Field(key: "conversation_id") var conversationID: UUID
    @Field(key: "nr") var nr: Int
    @Field(key: "route") var route: String
    @Field(key: "kind") var kind: String
    @OptionalField(key: "speech_ms") var speechMs: Int?
    @OptionalField(key: "pause_ms") var pauseMs: Int?
    @OptionalField(key: "immediate_tone_ms") var immediateToneMs: Int?
    @OptionalField(key: "answer_text_ms") var answerTextMs: Int?
    @OptionalField(key: "answer_tone_ms") var answerToneMs: Int?
    @OptionalField(key: "first_tone_ms") var firstToneMs: Int?
    @OptionalField(key: "answer_duration_ms") var answerDurationMs: Int?
    @Field(key: "interrupted") var interrupted: Bool
    @OptionalField(key: "interrupted_in") var interruptedIn: String?
    @OptionalField(key: "stop_ms") var stopMs: Int?
    @Field(key: "queued") var queued: Bool
    @Field(key: "gaps") var gaps: Int
    @OptionalField(key: "error") var error: String?
    @OptionalField(key: "server_first_audio_ms") var serverFirstAudioMs: Int?
    @Field(key: "created_at") var createdAt: Date
    init() {}
}

struct CreateVoiceConversations: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(VoiceGrant.schema).id()
            .field("principal_type", .string, .required)
            .field("principal_id", .uuid, .required)
            .field("monthly_limit_cents", .int)
            .field("granted_by", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("created_at", .datetime, .required)
            .unique(on: "principal_type", "principal_id")
            .create()
        try await db.schema(VoiceConversation.schema).id()
            .field("owner_id", .uuid, .required, .references("users", "id", onDelete: .cascade))
            .field("state", .string, .required)
            .field("route", .string, .required)
            .field("local_only_skipped", .int, .required)
            .field("state_before", .string)
            .field("lost_at", .datetime)
            .field("client", .string)
            .field("app_version", .string)
            .field("network", .string)
            .field("started_at", .datetime, .required)
            .field("ended_at", .datetime)
            .field("end_reason", .string)
            .field("connect_ms", .int)
            .field("seconds_openai", .int, .required)
            .field("turns", .int, .required)
            .field("interruptions", .int, .required)
            .field("gaps", .int, .required)
            .field("gaps_ms", .int, .required)
            .field("reconnects", .int, .required)
            .field("cost_openai_micro_eur", .int64, .required)
            .field("usage_after_cents", .int)
            .field("warning_shown", .bool, .required)
            .create()
        try await db.schema(VoiceAgendaStep.schema).id()
            .field("conversation_id", .uuid, .required, .references(VoiceConversation.schema, "id", onDelete: .cascade))
            .field("position", .int, .required)
            .field("kind", .string, .required)
            .field("item_id", .uuid, .required)
            .field("status", .string, .required)
            .field("proposal_option", .string)
            .field("proposal_text", .custom("TEXT"))
            .unique(on: "conversation_id", "kind", "item_id")
            .create()
        try await db.schema(VoiceTurn.schema).id()
            .field("conversation_id", .uuid, .required, .references(VoiceConversation.schema, "id", onDelete: .cascade))
            .field("nr", .int, .required)
            .field("route", .string, .required)
            .field("kind", .string, .required)
            .field("speech_ms", .int).field("pause_ms", .int).field("immediate_tone_ms", .int)
            .field("answer_text_ms", .int).field("answer_tone_ms", .int).field("first_tone_ms", .int)
            .field("answer_duration_ms", .int)
            .field("interrupted", .bool, .required)
            .field("interrupted_in", .string)
            .field("stop_ms", .int)
            .field("queued", .bool, .required)
            .field("gaps", .int, .required)
            .field("error", .string)
            .field("server_first_audio_ms", .int)
            .field("created_at", .datetime, .required)
            .unique(on: "conversation_id", "nr")
            .create()
        if let sql = db as? any SQLDatabase {
            try await sql.raw("CREATE INDEX voice_conversation_owner_state ON voice_conversations (owner_id, state)").run()
            try await sql.raw("CREATE INDEX voice_conversation_started ON voice_conversations (started_at)").run()
        }
    }
    func revert(on db: any Database) async throws {
        try await db.schema(VoiceTurn.schema).delete()
        try await db.schema(VoiceAgendaStep.schema).delete()
        try await db.schema(VoiceConversation.schema).delete()
        try await db.schema(VoiceGrant.schema).delete()
    }
}

/// Card 77FD6EFF. No foreign key (SQLite cannot add one later); the proxy checks the owner again when it reads the call.
struct AddVoiceConversationCall: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(VoiceConversation.schema).field("call_id", .uuid).update()
    }
    func revert(on db: any Database) async throws {
        try await db.schema(VoiceConversation.schema).deleteField("call_id").update()
    }
}
