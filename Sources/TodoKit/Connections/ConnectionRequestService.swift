import Fluent
import Vapor

/// Card 5DE65616 (ADR 0032 addendum 3.12.2026): a connection with the person's brain mandate asks for a (new) sign-in of a
/// service, the person confirms it with one tap (confirmation request `connect_service`, ADR 0026), and only then the
/// connection is renewed or created. The service collects its tokens with the device code it got through the brain
/// (`/oauth/token`, grant type `urn:ietf:params:oauth:grant-type:device_code`, RFC 8628 polling answers).
///
/// No duplicates: a request names the connection (`grantID`) or its name; a live connection of the person with that name, or
/// one ended by replay detection, is renewed in place (same grant id, project list extended, scopes extended, old tokens of
/// that connection deleted so a stale copy is a plain `invalid_grant` and never a replay revocation). Only without such a
/// connection a new one is created. Several connections with the name are `connection_ambiguous` until the duplicates are
/// gone (`revoke_connection`).
enum ConnectionRequestService {
    static let tool = "connect_service"
    static let deviceGrantType = "urn:ietf:params:oauth:grant-type:device_code"
    /// After the tap the service has this long to collect its tokens.
    static let collectWindow: TimeInterval = 3600
    /// Recommended polling interval for the service (RFC 8628 `interval`).
    static let interval = 5

    struct Prepared {
        let authority: BrainAuthority
        /// nil: a new connection is created.
        let target: OAuthGrant?
        let name: String
        let scopes: [String]
        let adds: [UUID]
        /// Keys of what the answer reaches beyond the asking connection (`excessAccess`).
        let excess: Set<String>
    }

    /// Validates the shape of a request. Returns the cleaned name (nil when a grant id is given and no name).
    private static func shape(name rawName: String?, scopes: [String]?, adds: [UUID]) throws -> (name: String?, scopes: [String]) {
        let name: String?
        if let rawName {
            guard let clean = ConnectionNames.clean(rawName) else { throw Abort(.badRequest, reason: "invalid_name") }
            name = clean
        } else { name = nil }
        let scopes = Array(Set(scopes ?? [])).sorted()
        guard scopes.allSatisfy(OAuthController.scopes.contains) else { throw Abort(.badRequest, reason: "invalid_scope") }
        guard adds.count <= MandatedConnectionService.maxProjectsPerCall else { throw Abort(.badRequest, reason: "invalid_projects") }
        return (name, scopes)
    }

    /// Connections found by name for a renewal: the person's own, same resource, alive or ended by replay detection.
    private static func renewable(_ g: OAuthGrant) -> Bool { !g.revoked || g.revokedReason == OAuthRevocation.replay.rawValue }
    /// Named by id, a connection the brain revoked may be renewed too (it is the brain's own decision, not the person's).
    private static func renewableByID(_ g: OAuthGrant) -> Bool { renewable(g) || g.revokedReason == OAuthRevocation.brain.rawValue }

    /// The person's connection with this name (case-insensitive), other than the caller. Several: `connection_ambiguous`.
    private static func match(name: String, userID: UUID, caller: UUID, resource: String, on db: any Database) async throws -> OAuthGrant? {
        let grants = try await OAuthGrant.query(on: db).filter(\.$userID == userID).filter(\.$resource == resource).all()
            .filter { $0.id != caller && renewable($0) }
        let clients = try await ConnectionService.clientNames(grants, on: db)
        let key = name.lowercased()
        let hits = grants.filter { ConnectionNames.display($0, clientName: clients[$0.clientID]).lowercased() == key }
        guard hits.count <= 1 else { throw Abort(.conflict, reason: "connection_ambiguous") }
        return hits.first
    }

    /// The shared check of request and confirmation, inside the caller's transaction: target rules first (they do not depend on
    /// a mandate), then mandate, projects inside it and quote (`lockedBrainAuthority`).
    static func prepare(userID: UUID, caller: UUID, target targetID: UUID?, name: String, scopes: [String], adds: [UUID], quote: String?,
                        struck: [UUID] = [], on tx: any Database) async throws -> Prepared {
        let (authority, locked) = try await lockedBrainAuthority(userID: userID, grantID: caller, projectIDs: adds, quote: quote,
            alsoLocking: targetID.map { [$0] } ?? [], afterLock: { locked in
                guard let targetID else { return }
                guard let t = locked[targetID], t.userID == userID, t.runID == nil else { throw Abort(.notFound) }
                guard renewableByID(t) else { throw Abort(.conflict, reason: "grant_revoked") }
            }, on: tx)
        let target = targetID.flatMap { locked[$0] }
        if target == nil {
            // A new connection needs something to reach, unless it may create projects itself.
            guard !scopes.isEmpty else { throw Abort(.badRequest, reason: "invalid_scope") }
            guard !adds.isEmpty || scopes.contains("projects:write") else { throw Abort(.badRequest, reason: "projects_required") }
        }
        guard let own = locked[caller] else { throw Abort(.forbidden, reason: "brain_mandate_required") }
        let excess = try await excessAccess(caller: own, mandate: authority, target: target, scopes: scopes, adds: adds, struck: struck, on: tx)
        return Prepared(authority: authority, target: target, name: name, scopes: scopes, adds: adds, excess: excess)
    }

    /// The asking connection receives the device code, so whatever the code can be exchanged for beyond what that connection
    /// (and its mandate) holds already is listed here; the person is warned about exactly these keys (`args["excess"]`) and
    /// nothing else may be executed or collected. Another resource is never allowed.
    /// `struck`: requested projects the person took out; the key of the rule stays the same with and without them, before and after the tap.
    private static func excessAccess(caller: OAuthGrant, mandate: BrainAuthority, target: OAuthGrant?, scopes: [String], adds: [UUID],
                                     struck: [UUID], on tx: any Database) async throws -> Set<String> {
        var excess = Set(Set(scopes).union(target?.scopes ?? []).subtracting(caller.scopes).map { "scope:" + $0 })
        let reach = Set(try await caller.resolveProjects(on: tx, locking: true)).union(mandate.mandateProjects)
        excess.formUnion(Set(adds).subtracting(reach).map { "project:" + $0.uuidString })
        guard let target else { return excess }
        guard target.resource == caller.resource else { throw Abort(.forbidden, reason: "exceeds_own_access") }
        excess.formUnion(Set(try await target.resolveProjects(on: tx, locking: true)).subtracting(reach).map { "project:" + $0.uuidString })
        var resolver = ProjectSelectionResolver(userID: target.userID, db: tx, locking: true)
        // Adding a deselected project lifts its exclusion; below a tick its present sub-projects come with it, and later ones.
        var after = try await resolver.rule(of: target.requireID())
        after?.excludedProjectIDs.removeAll(where: adds.contains)
        if !adds.isEmpty {
            let projects = try await resolver.resolve(explicit: Array(Set(target.explicitProjects).union(adds)), rule: after)
            excess.formUnion(Set(projects).subtracting(reach).map { "project:" + $0.uuidString })
        }
        // A rule that can grow later ("all except", groups, ticks for sub-projects) is only fine when the caller follows the very same rule.
        // Compared as it was asked for: a project the person struck stays excluded, which only narrows it.
        after?.excludedProjectIDs.removeAll(where: struck.contains)
        if let rule = after, rule.canGrow, try await resolver.rule(of: caller.requireID()) != rule {
            let parts = [rule.groupIDs, rule.excludedProjectIDs, rule.excludedGroupIDs, rule.subtreeProjectIDs].map { $0.map(\.uuidString).sorted().joined(separator: ",") }
            excess.insert("rule:" + AuthSupport.hash(([rule.mode, String(rule.subtreesDecided)] + parts).joined(separator: "|")))
        }
        if let other = try await lockedMandate(userID: target.userID, grantID: target.requireID(), on: tx), other.revokedAt == nil,
           let otherID = other.id {
            let covered = try await resolver.resolve(explicit: other.explicitProjects, rule: try await resolver.rule(of: otherID))
            excess.formUnion(Set(covered).subtracting(mandate.mandateProjects).map { "mandate:" + $0.uuidString })
            if other.allowDeletionRequests && !mandate.allowDeletionRequests { excess.insert("deletions") }
        }
        return excess
    }

    /// The warning lines for the person, one per kind of access.
    private static func warningLines(_ excess: Set<String>, access: ProjectAccess) async -> [String] {
        func values(_ kind: String) -> [String] { excess.filter { $0.hasPrefix(kind) }.map { String($0.dropFirst(kind.count)) } }
        func names(_ kind: String) async -> String {
            var names: [String] = []
            for id in values(kind).compactMap(UUID.init(uuidString:)) {
                names.append((try? await access.project(id))?.name.replacingOccurrences(of: "\n", with: " ") ?? "unbekanntes Projekt")
            }
            return names.sorted().joined(separator: ", ")
        }
        var lines: [String] = []
        let rank = { (s: String) in OAuthController.scopes.firstIndex(of: s) ?? OAuthController.scopes.count }
        let rights = values("scope:").sorted { (rank($0), $0) < (rank($1), $1) }
            .map { s in "„\(ConsentPage.catalog.first { $0.scope == s }?.label ?? s)“" }
        if !rights.isEmpty { lines.append("Rechte: " + rights.joined(separator: ", ")) }
        let projects = await names("project:")
        if !projects.isEmpty { lines.append("Projekte: " + projects) }
        if !values("rule:").isEmpty { lines.append("Künftige Projekte: die Auswahl wächst von selbst") }
        let mandated = await names("mandate:")
        if !mandated.isEmpty { lines.append("Eigene Brain-Vollmacht für: " + mandated) }
        if excess.contains("deletions") { lines.append("Darf Löschanträge selbst bestätigen") }
        return lines
    }

    private static func withinShown(_ excess: Set<String>, _ args: [String: String]) -> Bool {
        excess.isSubset(of: list(args["excess"]))
    }

    /// MCP `request_connection`: stores the confirmation request and the pending device code. Nothing changes before the tap.
    static func request(user: User, caller: OAuthGrant, grantID: UUID?, name rawName: String?, scopes rawScopes: [String]?, adds: [UUID],
                        quote: String?, issuer: String, db: any Database) async throws -> JSONValue {
        let userID = try user.requireID(), callerID = try caller.requireID()
        let (cleanName, scopes) = try shape(name: rawName, scopes: rawScopes, adds: adds)
        // Server administration is only offered to administrators (ADR 0056).
        guard user.isAdmin || !scopes.contains(where: { $0.hasPrefix("admin:") }) else { throw Abort(.badRequest, reason: "invalid_scope") }
        if grantID == nil, cleanName == nil { throw Abort(.badRequest, reason: "invalid_name") }
        if grantID == callerID { throw Abort(.forbidden, reason: "cannot_change_own_connection") }
        // Without an id the name decides (plain read; the transaction locks and checks the row again).
        var found = grantID
        if found == nil, let cleanName {
            found = try await match(name: cleanName, userID: userID, caller: callerID, resource: caller.resource, on: db)?.requireID()
        }
        let targetID = found
        let device = AuthSupport.randomToken()
        return try await db.transaction { tx in
            let prepared = try await prepare(userID: userID, caller: callerID, target: targetID, name: cleanName ?? "", scopes: scopes,
                                              adds: adds, quote: quote, on: tx)
            let clients = try await ConnectionService.clientNames(prepared.target.map { [$0] } ?? [], on: tx)
            let name = prepared.target.map { ConnectionNames.display($0, clientName: clients[$0.clientID]) } ?? prepared.name
            if prepared.target == nil, let cleanName,
               try await match(name: cleanName, userID: userID, caller: callerID, resource: caller.resource, on: tx) != nil {
                // A connection with the name appeared meanwhile: ask again instead of creating a duplicate.
                throw Abort(.conflict, reason: "connection_ambiguous")
            }
            // The service signs in with the connection's own client; a new connection gets a client of its own (no
            // redirect: it never runs a browser sign-in).
            let clientID: UUID
            if let target = prepared.target { clientID = target.clientID } else {
                let client = OAuthClient(name: name, redirects: [])
                try await client.save(on: tx)
                clientID = try client.requireID()
            }
            // One open request per caller and connection: an earlier one (and its device code) ends.
            let key = try prepared.target?.requireID().uuidString ?? "name:" + name.lowercased()
            for open in try await ActionRequest.query(on: tx).filter(\.$grantID == callerID).filter(\.$tool == tool)
                .filter(\.$state == "pending").all() where open.args["key"] == key {
                open.state = "expired"; try await open.save(on: tx)
            }
            var args: [String: String] = ["requester": callerID.uuidString, "key": key, "name": name, "clientID": clientID.uuidString,
                                          "scopes": prepared.scopes.joined(separator: " "),
                                          "projectIDs": prepared.adds.map(\.uuidString).joined(separator: ","),
                                          "quote": prepared.authority.quote, "deviceHash": AuthSupport.hash(device),
                                          "excess": prepared.excess.sorted().joined(separator: " ")]
            if let target = prepared.target { args["grantID"] = try target.requireID().uuidString }
            let description = try await describe(args, user: user, on: tx)
            let r = ActionRequest()
            r.userID = userID; r.grantID = callerID
            r.agentLabel = ConnectionNames.display(caller, clientName: try await OAuthClient.find(caller.clientID, on: tx)?.name)
            r.tool = tool; r.args = args
            r.fingerprint = ActionRequestService.fingerprint(grantID: callerID, tool: tool, args: args.filter { $0.key != "deviceHash" })
            r.summary = description.summary; r.impact = description.impact; r.state = "pending"
            r.expiresAt = Date().addingTimeInterval(ActionRequest.lifetime)
            try await r.save(on: tx)
            // The device code waits here; its payload is the request it belongs to.
            let pending = OAuthSecret(raw: device, kind: "device_pending", payload: try r.requireID().uuidString, lifetime: ActionRequest.lifetime)
            try await pending.save(on: tx)
            var out: [String: JSONValue] = [
                "actionRequestID": .string(try r.requireID().uuidString), "state": .string("pending"),
                "mode": .string(prepared.target == nil ? "create" : "renew"), "name": .string(name),
                "clientID": .string(clientID.uuidString), "deviceCode": .string(device),
                "grantType": .string(deviceGrantType), "tokenEndpoint": .string(issuer + "/oauth/token"),
                "interval": .number(Double(interval)), "expiresIn": .number(ActionRequest.lifetime),
                "summary": .string(description.impact.agentSummary ?? description.summary)]
            if let target = prepared.target { out["grantID"] = .string(try target.requireID().uuidString) }
            return .object(out)
        }
    }

    private static func list(_ raw: String?) -> [String] { (raw ?? "").split(whereSeparator: { $0 == " " || $0 == "," }).map(String.init) }

    private static func prepare(_ args: [String: String], user: User, on tx: any Database) async throws -> Prepared {
        guard let caller = args["requester"].flatMap(UUID.init(uuidString:)) else { throw Abort(.badRequest, reason: "invalid_request") }
        return try await prepare(userID: try user.requireID(), caller: caller, target: args["grantID"].flatMap(UUID.init(uuidString:)),
                                 name: args["name"] ?? "", scopes: list(args["scopes"]), adds: list(args["projectIDs"]).compactMap(UUID.init(uuidString:)),
                                 quote: args["quote"], struck: list(args["droppedProjectIDs"]).compactMap(UUID.init(uuidString:)), on: tx)
    }

    /// Round 3 nit 6: the rights as quoted names, singular or plural, accusative („das Recht …“) or dative („dem Recht …“).
    static func rightsPhrase(_ scopes: [String], dative: Bool) -> String {
        // R5 finding 1: the order of the connection row and the protocol (OAuthController.scopes; unknown ones last).
        let rank = { (s: String) in OAuthController.scopes.firstIndex(of: s) ?? OAuthController.scopes.count }
        let ordered = scopes.enumerated().sorted { (rank($0.element), $0.offset) < (rank($1.element), $1.offset) }.map(\.element)
        let names = ordered.map { s in "„\(ConsentPage.catalog.first { $0.scope == s }?.label ?? s)“" }
        let list = names.count > 1 ? names.dropLast().joined(separator: ", ") + " und " + names[names.count - 1] : names.joined()
        let article = names.count == 1 ? (dative ? "dem Recht" : "das Recht") : (dative ? "den Rechten" : "die Rechte")
        return "\(article) \(list)"
    }

    /// The text of the confirmation card; re-checks mandate and target, so a confirmation after a revoke fails.
    static func describe(_ args: [String: String], user: User, on tx: any Database) async throws -> ConfirmableAction.Description {
        let p = try await prepare(args, user: user, on: tx)
        let access = ProjectAccess(user: user, db: tx)
        var names: [String] = [], projects: [ImpactProject] = []
        for id in p.adds {
            let name = try await access.project(id).name
            names.append(name); projects.append(ImpactProject(id: id, name: name))
        }
        var text: String
        // Wording of chapter 8.4 (Berechtigungskonzept): consequence first, then whether a new connection comes into being.
        if let target = p.target {
            text = "Das Brain möchte „\(p.name)“ neu anmelden"
            let newScopes = p.scopes.filter { !target.scopes.contains($0) }
            if !names.isEmpty { text += " und \(names.joined(separator: ", ")) hinzufügen" }
            if !newScopes.isEmpty { text += (names.isEmpty ? " und" : " sowie") + " \(rightsPhrase(newScopes, dative: false)) erteilen" }
            text += ". Es entsteht keine neue Verbindung"
        } else {
            text = "Das Brain möchte die neue Verbindung „\(p.name)“ anlegen, mit \(rightsPhrase(p.scopes, dative: true))"
            if !names.isEmpty { text += " und den Projekten \(names.joined(separator: ", "))" }
        }
        text += ". Begründung (Zitat): „\(p.authority.quote)“"
        let targetID = try p.target?.requireID() ?? UUID(uuidString: args["clientID"] ?? "") ?? UUID()
        var impact = ActionImpact(targetType: "connection", targetID: targetID, targetName: p.name, destructive: false,
                                  projects: projects.isEmpty ? nil : projects)
        let warnings = await warningLines(p.excess, access: access)
        if !warnings.isEmpty {
            impact.excess = warnings
            impact.agentSummary = text
            // First line, so clients without the warning box and truncated previews show it too.
            text = "Achtung, mehr Zugriff als das Brain selbst: \(warnings.joined(separator: "; "))\n" + text
        }
        return .init(summary: text, impact: impact, projectIDs: [])
    }

    /// V2 (Lino 4.12.: „Keine Sperrliste, du streichst im Antrag“): the person drops requested projects with the tap. Only
    /// projects of the request (`invalid_projects`); the struck ones are kept in `droppedProjectIDs` for the record.
    static func strike(_ drop: [UUID], from args: inout [String: String]) throws {
        let requested = list(args["projectIDs"])
        let struck = Set(drop.map(\.uuidString))
        guard struck.isSubset(of: Set(requested)) else { throw Abort(.badRequest, reason: "invalid_projects") }
        args["projectIDs"] = requested.filter { !struck.contains($0) }.joined(separator: ",")
        args["droppedProjectIDs"] = requested.filter(struck.contains).joined(separator: ",")
    }

    /// Runs after the tap, inside the confirmation transaction (sharing graph locked).
    static func execute(_ args: [String: String], user: User, on tx: any Database) async throws -> String {
        let p = try await prepare(args, user: user, on: tx)
        // The target grew (or the asking connection shrank) since the card was written: the person did not see that.
        guard withinShown(p.excess, args) else { throw Abort(.conflict, reason: "access_changed") }
        let userID = try user.requireID(), now = Date()
        let access = ProjectAccess(user: user, db: tx)
        for id in p.adds { _ = try await access.project(id) }
        let grant: OAuthGrant
        let code: String
        var addedScopes: [String] = [], addedProjects: [UUID] = p.adds
        if let target = p.target {
            grant = target
            let wasRevoked = grant.revoked
            if grant.revoked { grant.revoked = false; grant.revokedReason = nil; grant.revokedAt = nil }
            addedScopes = p.scopes.filter { !grant.scopes.contains($0) }
            grant.scopes = Array(Set(grant.scopes).union(p.scopes)).sorted()
            try await grant.save(on: tx)
            addedProjects = []
            for id in p.adds where try await grant.include(id, on: tx) { addedProjects.append(id) }
            // A live connection keeps its old sign-in until the service collects the new one (`poll`), so a service that
            // never collects is not cut off. A revoked one starts clean: stale copies are unknown, never a replay revocation.
            let kinds = wasRevoked ? ["access", "refresh", "code", "device"] : ["code", "device"]
            try await OAuthSecret.query(on: tx).filter(\.$grantID == grant.requireID()).filter(\.$kind ~~ kinds).delete()
            code = "connection_renewed"
        } else {
            guard let clientID = args["clientID"].flatMap(UUID.init(uuidString:)), try await OAuthClient.find(clientID, on: tx) != nil,
                  let caller = try await OAuthGrant.find(p.authority.grantID, on: tx) else { throw Abort(.badRequest, reason: "invalid_request") }
            if try await match(name: p.name, userID: userID, caller: p.authority.grantID, resource: caller.resource, on: tx) != nil {
                throw Abort(.conflict, reason: "connection_exists")
            }
            grant = OAuthGrant(userID: userID, clientID: clientID, resource: caller.resource, scopes: p.scopes, projects: p.adds, name: p.name)
            try await grant.save(on: tx)
            addedScopes = p.scopes
            code = "connection_created"
        }
        let grantID = try grant.requireID()
        guard let hash = args["deviceHash"],
              let secret = try await OAuthSecret.query(on: tx).filter(\.$hash == hash).filter(\.$kind == "device_pending").first() else {
            throw Abort(.badRequest, reason: "invalid_request")
        }
        secret.kind = "device"; secret.grantID = grantID; secret.expiresAt = now.addingTimeInterval(collectWindow)
        try await secret.save(on: tx)
        // One audit row per newly added project; without one, a single row naming the connection where a project would stand.
        // `detail` keeps the added scopes so the person can undo the change.
        for projectID in addedProjects.isEmpty ? [grantID] : addedProjects {
            let row = BrainConnectionAudit()
            row.mandateID = p.authority.mandateID; row.userID = userID; row.grantID = p.authority.grantID; row.targetGrantID = grantID
            row.kind = code == "connection_renewed" ? "connection.renewed" : "connection.created"
            row.projectID = projectID; row.quote = p.authority.quote; row.createdAt = now
            row.detail = addedScopes.isEmpty ? nil : addedScopes.joined(separator: " ")
            try await row.save(on: tx)
        }
        return code
    }

    /// Card 5DE65616 (Abnahme R2, Kapitel 8.5): a rejected request stands in the protocol as "Antrag … abgelehnt".
    /// Nothing changed, so there is nothing to undo; `detail` keeps the requested name (a new connection has no row yet).
    /// Names of the projects of a failed request the brain's mandate no longer covers (for "Das Brain hat für … keine
    /// Vollmacht mehr"); nil when there are none or the request is no connection request.
    static func uncoveredProjectNames(_ r: ActionRequest, user: User, on tx: any Database) async throws -> [String]? {
        guard r.tool == tool, let requester = r.args["requester"].flatMap(UUID.init(uuidString:)) else { return nil }
        let adds = list(r.args["projectIDs"]).compactMap(UUID.init(uuidString:))
        guard !adds.isEmpty else { return nil }
        var covered: Set<UUID> = []
        if let m = try await BrainMandate.query(on: tx).filter(\.$userID == r.userID).filter(\.$grantID == requester).first(),
           m.revokedAt == nil, let mandateID = m.id {
            var resolver = ProjectSelectionResolver(userID: r.userID, db: tx)
            covered = Set(try await resolver.resolve(explicit: m.explicitProjects, rule: try await resolver.rule(of: mandateID)))
        }
        let access = ProjectAccess(user: user, db: tx)
        var names: [String] = []
        for id in adds where !covered.contains(id) { if let p = try? await access.project(id) { names.append(p.name) } }
        return names.isEmpty ? nil : names
    }

    static func recordRejection(_ r: ActionRequest, on tx: any Database) async throws {
        guard r.tool == tool, let requester = r.args["requester"].flatMap(UUID.init(uuidString:)),
              let mandate = try await BrainMandate.query(on: tx).filter(\.$userID == r.userID).filter(\.$grantID == requester)
                  .sort(\.$createdAt, .descending).first(), let mandateID = mandate.id else { return }
        let target = r.args["grantID"].flatMap(UUID.init(uuidString:)) ?? requester
        let row = BrainConnectionAudit()
        row.mandateID = mandateID; row.userID = r.userID; row.grantID = requester; row.targetGrantID = target
        row.kind = "connection.request_rejected"; row.projectID = target; row.quote = r.args["quote"] ?? ""
        row.detail = r.args["name"]; row.createdAt = r.decidedAt ?? Date()
        try await row.save(on: tx)
    }

    static let action = ConfirmableAction(tool: tool,
        describe: { args, user, db in try await describe(args, user: user, on: db) },
        execute: { args, user, db in try await execute(args, user: user, on: db) },
        requiredScope: "projects:write")

    /// MCP `revoke_connection`: ends another connection of the person (for example a duplicate) with the mandate and a quote.
    /// Revoking only takes rights away, so it needs no confirmation. Reason `brain`: never taken over by a sign-in, shown as
    /// "Vom Brain widerrufen" with the quote, and the person can restore it. An already revoked connection keeps its reason.
    static func revoke(user: User, caller: OAuthGrant, target targetID: UUID, quote: String?, db: any Database) async throws -> JSONValue {
        let userID = try user.requireID(), callerID = try caller.requireID()
        guard targetID != callerID else { throw Abort(.forbidden, reason: "cannot_change_own_connection") }
        return try await db.transaction { tx in
            let (authority, locked) = try await lockedBrainAuthority(userID: userID, grantID: callerID, projectIDs: [], quote: quote,
                alsoLocking: [targetID], afterLock: { locked in
                    guard let t = locked[targetID], t.userID == userID else { throw Abort(.notFound) }
                }, on: tx)
            guard let target = locked[targetID] else { throw Abort(.notFound) }
            let wasLive = !target.revoked
            if wasLive { target.revoke(.brain); try await target.save(on: tx) }
            let row = BrainConnectionAudit()
            row.mandateID = authority.mandateID; row.userID = userID; row.grantID = callerID; row.targetGrantID = targetID
            row.kind = "connection.revoked"; row.projectID = targetID; row.quote = authority.quote; row.createdAt = Date()
            try await row.save(on: tx)
            let client = try await OAuthClient.find(target.clientID, on: tx)?.name
            return .object(["grantID": .string(targetID.uuidString), "name": .string(ConnectionNames.display(target, clientName: client)),
                            "revoked": .bool(true), "wasLive": .bool(wasLive)])
        }
    }

    /// `/oauth/token` with the device grant type (RFC 8628 answers): `authorization_pending` until the tap, `access_denied` when
    /// rejected or failed, `expired_token` when the request ended, tokens once after the tap.
    enum Poll { case pending, denied, expired, invalid, tokens(JSONValue) }

    private static func collectable(_ target: OAuthGrant, requestID: String, on tx: any Database) async throws -> Bool {
        guard let rid = UUID(uuidString: requestID), let r = try await ActionRequest.find(rid, on: tx),
              let callerID = r.args["requester"].flatMap(UUID.init(uuidString:)),
              let caller = try await OAuthGrant.find(callerID, on: tx), !caller.revoked else { return false }
        do {
            let (authority, _) = try await lockedBrainAuthority(userID: r.userID, grantID: callerID, projectIDs: [],
                quote: r.args["quote"], on: tx)
            return withinShown(try await excessAccess(caller: caller, mandate: authority, target: target, scopes: [], adds: [],
                struck: list(r.args["droppedProjectIDs"]).compactMap(UUID.init(uuidString:)), on: tx), r.args)
        } catch is any AbortError { return false }
    }

    static func poll(deviceCode raw: String, clientID: UUID, on db: any Database) async throws -> Poll {
        guard let found = try await OAuthSecret.query(on: db).filter(\.$hash == AuthSupport.hash(raw)).first(),
              found.kind == "device_pending" || found.kind == "device" else { return .invalid }
        if found.kind == "device_pending" {
            guard let rid = UUID(uuidString: found.payload), let r = try await ActionRequest.find(rid, on: db),
                  r.args["clientID"] == clientID.uuidString else { return .invalid }
            switch r.state {
            case "pending", "confirmed": return r.expiresAt > Date() ? .pending : .expired
            case "rejected", "failed", "withdrawn": return .denied
            default: return .expired
            }
        }
        guard let gid = found.grantID else { return .invalid }
        return try await db.transaction { tx in
            try await lockRow(table: OAuthGrant.schema, id: gid, on: tx)
            guard let s = try await OAuthSecret.find(found.id, on: tx), s.kind == "device", !s.consumed,
                  let g = try await OAuthGrant.find(gid, on: tx), !g.revoked, g.clientID == clientID else { return .invalid }
            guard s.expiresAt > Date() else { return .expired }
            // The connection may have been widened since the tap: check again before the tokens leave.
            guard try await collectable(g, requestID: s.payload, on: tx) else { return .denied }
            s.consumed = true; s.consumedAt = Date(); try await s.save(on: tx)
            // The service collected its new sign-in: now the old one ends (unknown, never a replay revocation).
            try await OAuthSecret.query(on: tx).filter(\.$grantID == gid).filter(\.$kind ~~ ["access", "refresh"]).delete()
            let access = AuthSupport.randomToken(), refresh = AuthSupport.randomToken()
            try await OAuthSecret(raw: access, kind: "access", grantID: gid, lifetime: 900).save(on: tx)
            try await OAuthSecret(raw: refresh, kind: "refresh", grantID: gid, lifetime: OAuthRotation.refreshLifetime).save(on: tx)
            return .tokens(.object(["access_token": .string(access), "refresh_token": .string(refresh), "token_type": .string("Bearer"),
                                    "expires_in": .number(900), "scope": .string(g.scopes.joined(separator: " "))]))
        }
    }
}
