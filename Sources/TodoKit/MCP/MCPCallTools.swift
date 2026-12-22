import Fluent
import Vapor

/// Telefon T3 (card 385ECBD5, contracts/calls.yaml): the brain rings its own person and reads the call log. Same service as
/// REST (`CallService`). The call belongs to the account, not to a project, so the OAuth scope is the gate.
extension MCPController {
    static let callTools: [Tool] = [
        Tool(name: "start_call", scope: "tasks:write",
             description: "Ring the person of this account on their iPhone (VoIP push, CallKit shows an incoming call). Only for decisions that need the person now; use ask_question otherwise. Never during the night's rest of the account (its own setting, default 22:00 to 07:00 Berlin time; only the person changes it, in the app): then the call is refused with quiet_hours and nothing rings; write the matter as text then (ask_question or the channel). It is also refused with voice_unavailable, and nothing rings, when the person could not hold the conversation (no right to use speech, no OpenAI key on the server, monthly limit reached): write text then too, retrying does not help. Rings only this account's own devices. Answer: the call {id, status ringing|missed, callerName, reason, startedAt, outcomeAt, deliveredDevices}. status missed with deliveredDevices 0 means no phone could be reached: fall back to text. Without an answer within 45 seconds the call becomes missed. One ringing call at a time (409 call_in_progress).",
             properties: ["reason": .object(["type": .string("string"), "maxLength": .number(Double(CallService.maxReason)),
                                             "description": .string("Why you call, one line (up to 200 characters, secrets are masked). Shown in the app and the call log, never sent over the push channel.")]),
                          "callerName": .object(["type": .string("string"), "maxLength": .number(Double(CallService.maxCallerName)),
                                                 "description": .string("Name CallKit shows as the caller (up to 60 characters), default 'Todolino'.")])]),
        Tool(name: "list_calls", scope: "tasks:read",
             description: "Read this account's call log, newest first: {items:[{id, status ringing|answered|declined|missed, callerName, reason, startedAt, outcomeAt, deliveredDevices}]}. A declined or missed call usually means: write the matter as text (ask_question or the channel).",
             properties: ["status": .object(["type": .string("string"), "enum": .array(["ringing", "answered", "declined", "missed"].map { .string($0) }),
                                             "description": .string("Only calls with this status.")]),
                          "limit": .object(["type": .string("integer"), "minimum": .number(1), "maximum": .number(200),
                                            "description": .string("Maximum number of calls (default 50).")])]),
    ]

    func callCalls(_ name: String, _ a: JSONValue, user: User, settings: AppSettings, app: Application?, db: any Database) async throws -> JSONValue {
        let service = CallService(user: user, db: db, settings: settings.apns, sender: app?.apnsSender,
                                  quietHours: app?.callQuietHours ?? QuietHours(), speech: app?.speechConfig ?? SpeechConfig())
        switch name {
        case "start_call":
            return try .encoded(try CallDTO(await service.start(StartCallRequest(reason: a["reason"].string, callerName: a["callerName"].string))))
        case "list_calls":
            let calls = try await service.list(status: a["status"].string, limit: try intArgument(a["limit"], reason: "invalid_limit"))
            return try .encoded(CallListDTO(items: try calls.map(CallDTO.init)))
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }
}
