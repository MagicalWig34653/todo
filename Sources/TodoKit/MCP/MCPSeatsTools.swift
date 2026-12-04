import Fluent
import Vapor

/// Seats overview (card 2E48429F, contracts/seats.yaml). Same service as REST (`SeatsService`). The own snapshot belongs to
/// the account (the OAuth scope is the gate); seats shared by team members are filtered to the connection's projects (ADR 0049).
extension MCPController {
    static let seatsTools: [Tool] = [
        Tool(name: "report_seats", scope: "tasks:write",
             description: "Report the state of your work seats as ONE snapshot per account (every call overwrites the previous one; at most one write per 5 seconds, 429 rate_limited). Used by the orchestrator so the person sees on the Seats page who works on what. Never report job texts, paths or transcripts. Texts are single line, shortened and masked ([gefiltert]). Limits: at most 24 seats with unique ids, at most 4 tags per seat; anything else is 400 invalid_seats. Optional queue (orders without a seat, at most 24): the PWA shows it as numbered tiles; the person can wish 'startNow' (instant seat) or 'moveFirst' (front, behind waiting priority-1 entries), which you read back with get_seats (queue[].wish). A wish ends when the entry is no longer reported with type folge. Situation picture (1.3.0): per seat activity (one sentence), verdict {kind working|waiting|stuck|idle, text?, since?} and waitingFor {person, personID?, kind question|review|deploy|deleteConfirm|chat|other, refID?, since?, text?}; header.idleWithWork {free, ready, reason} when seats lie free although cards are ready; queue[].reviewer (who checks a pruefung entry); optional orders = the person's orders to you (at most 50). 1.4.0: verdict may come as {code arbeitet|wartet_berechtigt|wartet_grundlos|haengt, text, since} (stored as kind), per seat history (last 5 steps 'HH:MM step', up to 80 each), header.verdicts {working, waiting, stuck, free, freeDespiteReadyWork}; verdict, history and header.verdicts are dropped when unreadable, the report still lands. Without orders, queue entries with priorityLabel 'Lino-Auftrag' become orders. Any other malformed new field rejects the whole report (400 invalid_seats); a server before 1.3.0 answers orders with invalid_arguments, then retry without it. Answer {updatedAt, stale:false, header, seats, queue, orders}.",
             properties: ["header": .object(["type": .string("object"), "description": .string("Optional summary: ampel (gruen|gelb|rot), freeForBrain (number), codexUsedPct and codexAllowedPct (0 to 100), nextReset (ISO 8601), note (one sentence, up to 200 characters), hiddenRunning/hiddenFree/hiddenBlocked (0 to 1000: seats left out of the 24 tiles, still counted), idleWithWork {free, ready (0 to 1000), reason (up to 200)}, verdicts {working, waiting, stuck, free, freeDespiteReadyWork} (0 to 1000). All fields optional.")]),
                          "seats": .object(["type": .string("array"), "maxItems": .number(Double(SeatsService.maxSeats)),
                                            "description": .string("The seats: {id (1 to 60, unique), kind claude|codex|instant, state running|free|blocked, blockReason?, project?, projectID?, card?, taskID?, job?, since?, deadline?, lastSign? (date of the last life sign), tags? (up to 4), activity? (up to 160), verdict?, waitingFor?, history? (up to 5 strings)}. Dates are ISO 8601."),
                                            "items": .object(["type": .string("object")])]),
                          "queue": .object(["type": .string("array"), "maxItems": .number(Double(SeatsService.maxQueue)),
                                            "description": .string("Optional queue: {id (1 to 60, unique), type folge|wartet|rechenlauf|pruefung, kind? claude|codex, card? (title), reason? (plain text, up to 200), project?, projectID?, taskID?, since?, deadline?, konto? (0 to 1000), tags? (up to 4), rank? (0 to 10000, your order), priority? (1 to 3, 1 = Vorrang such as Kubus), priorityLabel? (up to 40, e.g. 'Kubus'), model? (up to 60, planned model), reviewer? (up to 60, who checks a pruefung entry)}. folge = waits for a seat, wartet = waits on the person, rechenlauf = waits on a test run, pruefung = done, you check it."),
                                            "items": .object(["type": .string("object")])]),
                          "orders": .object(["type": .string("array"), "maxItems": .number(Double(SeatsService.maxOrders)),
                                             "description": .string("Optional: the person's orders to you (HITL): {id (1 to 60, unique), number? (1 to 100000), text (one sentence, up to 200), status open|assigned|done|question, deadline?, createdAt?, doneAt?, job? (your order id, e.g. f-1a2b3c4d), card? (title), taskID?, projectID?, question? (what you ask back, up to 200)}. The PWA shows overdue ones first and in red."),
                                             "items": .object(["type": .string("object")])])],
             required: ["seats"]),
        Tool(name: "get_seats", scope: "tasks:read",
             description: "Read your last seats snapshot and the seats team members share with you: {serverTime, snapshot:{updatedAt, stale, header, seats, queue, orders}|null, visibleTo:[{teamID, teamName, memberCount, visible, isDefault}], shared:[{ownerID, ownerName, teamID, teamName, updatedAt, stale, counts:{total, free, running, blocked}, seats:[{id, kind, state, blockCategory?, otherProject, project?, projectID?, card?, taskID?, since?, deadline?, lastSign?}]}]}. queue is sorted by the server (rank, then the person's moveFirst wishes; priority 1 stays in front; then wartet, rechenlauf, pruefung) and carries wish startNow|moveFirst with wishedAt where the person wished something: start that entry on the instant seat, or hand it the next free seat. Shared blocks carry queue:[{position, type, otherProject, priority?, project?, projectID?, card?, taskID?, deadline?}] and checking (number of finished entries). snapshot is null while nothing was reported; stale is true when it is older than 15 minutes (set by the server). Shared seats show project and card only for projects you and this connection may read, otherwise otherProject is true; blockCategory is weeklyGoal|timeWindow|machineLoad|disk|other.",
             properties: [:]),
    ]

    func callSeats(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let service = SeatsService(user: user, db: db, allowedProjects: Set(grant.effectiveProjects))
        switch name {
        case "report_seats": return try .encoded(try await service.report(a))
        case "get_seats": return try .encoded(try await service.read())
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }
}
