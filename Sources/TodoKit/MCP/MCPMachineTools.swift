import Fluent
import Vapor

/// Machine view (card 4DB2D02B, docs/MACHINES.md). Writing needs its own scope `machines:write`, so that a connection that may
/// only work on tasks cannot claim what a machine does. Same service as `GET /v1/machines`.
extension MCPController {
    static let machineTools: [Tool] = [
        Tool(name: "report_machines", scope: "machines:write",
             description: "Report measurements of the machines of this account (each call replaces the named machines, others stay; at most one write per machine per 5 seconds, 429 rate_limited). machines: [{key (lower case, digits, '-', e.g. mac, github, vm132), name?, kind? laptop|server|cloud, cpuPercent? 0-100, memoryUsedGB?, memoryTotalGB?, diskFreeGB?, diskTotalGB?, slotsUsed?, slotsTotal?, capabilities? (up to 20 words such as xcode, docker), note?}]; send only what you measured, the rest stays unknown. remove: [key] forgets a machine. At most 20 machines. Anything unreadable is 400 invalid_machines and writes nothing. Values older than 15 minutes are no longer shown. Which task runs on which machine comes from report_seats (seats[].machine, queue[].machine). Answer: like get_machines; a connection without tasks:read only gets {written, removed}.",
             properties: ["machines": .object(["type": .string("array"), "description": .string("Machines to replace, one object per machine as described above."), "maxItems": .number(Double(MachineService.maxMachines)),
                                               "items": .object(["type": .string("object")])]),
                          "remove": .object(["type": .string("array"), "description": .string("Keys of machines to forget."), "maxItems": .number(Double(MachineService.maxMachines)),
                                             "items": .object(["type": .string("string")])])]),
        Tool(name: "get_machines", scope: "tasks:read",
             description: "Read the machines of this account as the person sees them: {serverTime, doneToday (tasks done since UTC midnight in the projects you may read), machines:[{key, name, kind, reportedAt?, stale, cpuPercent?, memoryUsedGB?, memoryTotalGB?, diskFreeGB?, diskTotalGB?, slotsUsed?, slotsTotal?, capabilities, note?, warning? disk_low}]}. A missing value is unknown (never reported, or the report is older than 15 minutes).",
             properties: [:]),
    ]

    func callMachines(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database) async throws -> JSONValue {
        let service = MachineService(user: user, db: db, allowedProjects: Set(grant.effectiveProjects))
        switch name {
        case "report_machines":
            let response = try await service.report(a)
            if grant.scopes.contains("tasks:read") { return try .encoded(response) }
            // A connection that may only report learns nothing about the account: just what it wrote.
            let (entries, removed) = try MachineService.validate(a)
            return .object(["written": .array(entries.map { .string($0.0) }), "removed": .array(removed.sorted().map { .string($0) })])
        case "get_machines": return try .encoded(try await service.read())
        default: throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }
}
