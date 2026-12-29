import Crypto
import Fluent
import Foundation
import Vapor

// ADR 0044/0045, contracts/deploy.yaml: upload to a deploy target. Plan -> request -> approval by a person -> run with backup;
// the way back is a plan of its own. Agents plan and ask; only a person session with the manage role starts a run, and a run
// on a production target only when that approval says so (`confirmProd`).

// MARK: - DTOs (no field ever carries host, user, path of the base directory or a credential)

struct DeployPlanFileRequest: Decodable {
    var path: String
    var size: Int
    var sha256: String
    /// Base64 of the file; only needed for files the plan has to upload.
    var content: String?
}

struct DeployPlanRequest: Decodable {
    /// Manifest of the caller with the content to upload; without it the repository is read from GitHub.
    var files: [DeployPlanFileRequest]?
    /// With `files`: a free label of that state. Without: branch or commit to upload (default branch).
    var ref: String?
    /// Only without `files`.
    var repository: String?
    var note: String?
    var taskIDs: [UUID]?
    /// Card EABB035C (sync view): upload only these server paths of the repository state (default: every differing file).
    var only: [String]?
    /// Server paths to delete: files only on the server, inside the target's rules, each chosen by the person.
    var deletes: [String]?
    var partial: [DeployPartialUpload]?
}

struct DeployNoteRequest: Content { var note: String? = nil }
/// Card 6F74579B: an optional reason; it becomes the person's comment on the plan's cards.
struct DeployRejectRequest: Content { var reason: String? = nil }
struct DeployApproveRequest: Content {
    var overrideDrift: Bool? = nil
    /// Production targets only: the person confirms that this run writes to production.
    var confirmProd: Bool? = nil
}

struct DeployPlanFileDTO: Content {
    let path: String
    let serverPath: String
    let action: String
    let reason: String
    let oldSize: Int?
    let newSize: Int?
    /// Card DE32C0E7: the server change of a closed server pull request is in this state; the pull request that brought it (0: not known).
    var takenOverIn: Int? = nil
}

struct DeployBlockerDTO: Content {
    let path: String
    let serverPath: String
    let reason: String
    let overridable: Bool
    /// `server_newer`: when the server file changed (ISO 8601).
    var serverModified: String?
    /// The pull request that already holds exactly this server state (abnahme f-84961703 R2, B1): merge it, then propose anew;
    /// pulling the same state again is refused (`deploy_pull_already_open`).
    var pullRequest: DeployPullRequestRef?
    /// Card DE32C0E7: that pull request was closed without being merged and this plan does not hold its change.
    var closedPullRequest: DeployPullRequestRef? = nil
}

struct DeployPlanDTO: Content {
    let id: UUID
    let targetID: UUID
    let targetName: String
    /// `test` or `prod`, as the target is now: a production run needs `confirmProd`.
    let stage: String
    let kind: String
    let state: String
    let ref: String?
    let commitTitle: String?
    let note: String?
    let sourcePlanID: UUID?
    let taskIDs: [UUID]
    let createdAt: Date
    let createdBy: String?
    let requestedAt: Date?
    let requestedBy: String?
    let ownProposal: Bool
    let decidedAt: Date?
    let decidedBy: String?
    let finishedAt: Date?
    let expiresAt: Date
    let overrideDrift: Bool
    let summary: DeployPlanSummary
    let files: [DeployPlanFileDTO]
    let blockers: [DeployBlockerDTO]
    let findings: [DeployPullFinding]
    let blocked: Bool
    let overridable: Bool
    let written: [String]
    let code: String?
    let healthStatus: Int?
    let failedHealthURL: String?
    let failedPath: String?
    let failedStep: String?
    let failedFolder: String?
    /// `false`: the server refuses to set the modification time (chtimes); the uploaded files carry the upload time. `nil`: no upload.
    let timeKept: Bool?
    let canRollback: Bool
    /// Where the files come from, when the server read them from GitHub itself.
    let source: DeploySourceDTO?
    /// `superseded`: the newer plan of the same target that replaced this one (card 6D52838B).
    var supersededBy: UUID? = nil
    /// Only in the answer of a request: the older open plans of the target this request superseded.
    var replaced: [UUID]? = nil
}

struct DeployPlansResponse: Content { let items: [DeployPlanDTO] }

struct DeployPlanResult: Content {
    let ok: Bool
    let code: String?
    /// `deploy_plan_content_missing`: repo paths whose content the next call has to send.
    let missing: [String]?
    let plan: DeployPlanDTO?
    static func failure(_ code: String, missing: [String]? = nil) -> DeployPlanResult { DeployPlanResult(ok: false, code: code, missing: missing, plan: nil) }
}

/// Card 6F74579B: a plan that waits for a person who may decide it (state `requested`, not expired). Nothing about the server
/// itself (host, path, user) and no file list: the full plan is one click away.
struct WaitingDeployDTO: Content {
    struct Card: Content { let taskID: UUID; let title: String }
    let planID: UUID
    let targetID: UUID
    let targetName: String
    let stage: String
    let kind: String
    let projectID: UUID
    let projectName: String
    let ref: String?
    /// `ref` is only what the caller of the plan named (files sent by an agent), not a state read from GitHub.
    let refClaimed: Bool
    let commitTitle: String?
    let upload: Int
    let delete: Int
    /// Locked by a server change or an unknown state: only the full plan can decide about it.
    let blocked: Bool
    let note: String?
    let requestedAt: Date?
    let requestedBy: String?
    let ownProposal: Bool
    let expiresAt: Date
    let cards: [Card]

    /// Compact MCP answers: every free text cut.
    func shortened(_ clip: (String) -> String) -> WaitingDeployDTO {
        WaitingDeployDTO(planID: planID, targetID: targetID, targetName: clip(targetName), stage: stage, kind: kind, projectID: projectID,
            projectName: clip(projectName), ref: ref.map(clip), refClaimed: refClaimed, commitTitle: commitTitle.map(clip), upload: upload, delete: delete, blocked: blocked,
            note: note.map(clip), requestedAt: requestedAt, requestedBy: requestedBy.map(clip), ownProposal: ownProposal, expiresAt: expiresAt,
            cards: cards.map { Card(taskID: $0.taskID, title: clip($0.title)) })
    }
}

// MARK: - Service

struct DeployUploadService: Sendable {
    let app: Application
    let user: User
    /// Name of the agent connection when the call comes over MCP.
    var label: String? = nil
    var db: any Database { app.db }
    private var targets: DeployService { DeployService(app: app, user: user) }

    private func blobs() throws -> DeployBlobStore { DeployBlobStore(ring: try app.requireSettingsRuntime().keyRing) }

    static func digest(_ parts: [String]) -> String {
        DeployService.sha256(Data((try? JSONEncoder().encode(parts)) ?? Data()))
    }
    static func endpointDigest(_ t: DeployTarget) -> String { digest([t.protocolName, t.host, String(t.port), t.username, t.basePath]) }
    static func targetDigest(_ t: DeployTarget) -> String {
        let fields = [endpointDigest(t), t.stage, t.rules, t.hostKeyType ?? "", t.hostKeyBase64 ?? "", t.tlsCertificate ?? ""]
        return digest(fields + (t.healthURL.map { [$0] } ?? []))
    }

    // MARK: Reading plans

    /// The plan and its target, with the rights on the target's project checked.
    func plan(_ id: UUID, role: ProjectRole) async throws -> (plan: DeployPlan, target: DeployTarget) {
        guard let plan = try await DeployPlan.find(id, on: db) else { throw Abort(.notFound) }
        return (plan, try await targets.target(plan.targetID, role: role))
    }

    /// Runs whose server went away are closed as `deploy_interrupted`; their writes stay undoable.
    private func closeInterrupted(_ targetID: UUID, on db: any Database) async throws {
        let running = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$state == "running").all()
        for p in running where (p.lockUntil ?? .distantPast) <= Date() {
            let id = try p.requireID(), now = Date()
            // Conditional: a run that renewed its lease or finished in the meantime stays as it is.
            try await DeployPlan.query(on: db).filter(\.$id == id).filter(\.$state == "running").filter(\.$lockUntil <= now)
                .set(\.$state, to: "failed").set(\.$code, to: "deploy_interrupted").set(\.$finishedAt, to: now).update()
            guard let after = try await DeployPlan.find(id, on: db), after.code == "deploy_interrupted" else { continue }
            try await DeployBlobStore.delete(plan: id, role: "content", on: db)
            if !after.wrote { try await DeployBlobStore.delete(plan: id, role: "backup", on: db) }
        }
    }

    /// Renews the lease while this process works on the run: only a run whose process is gone expires.
    private func keepAlive(_ planID: UUID) -> Task<Void, Never> {
        let db = db, lease = app.deployLease
        return Task {
            while !Task.isCancelled {
                do { try await Task.sleep(nanoseconds: UInt64(lease / 3 * 1_000_000_000)) } catch { return }
                try? await DeployPlan.query(on: db).filter(\.$id == planID).filter(\.$state == "running")
                    .set(\.$lockUntil, to: Date().addingTimeInterval(lease)).update()
            }
        }
    }

    private func latestRun(_ targetID: UUID, wroteOnly: Bool = false, on db: any Database) async throws -> DeployPlan? {
        var query = DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$runNumber > 0)
        if wroteOnly { query = query.filter(\.$wrote == true) }
        return try await query.sort(\.$runNumber, .descending).first()
    }

    func rolledBackHealthPaths(_ targetID: UUID, endpoint: String, commit: String) async throws -> Set<String> {
        guard let latest = try await latestRun(targetID, wroteOnly: true, on: db), latest.kind == "rollback",
              latest.state == "succeeded", let id = latest.sourcePlanID,
              let original = try await DeployPlan.find(id, on: db), original.ref == commit,
              let originalData = try? original.planData(), originalData.endpointDigest == endpoint, originalData.failedStep == "health"
        else { return [] }
        return Set(originalData.written)
    }

    /// What Todolino knows about the server from the latest finished run at this endpoint (before `run`, if given).
    func knowledge(_ targetID: UUID, endpoint: String, before run: Int? = nil) async throws -> [String: DeployManifestState] {
        var query = DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$runNumber > 0).filter(\.$manifest != nil)
        if let run { query = query.filter(\.$runNumber < run) }
        for p in try await query.sort(\.$runNumber, .descending).limit(20).all() {
            if let text = p.manifest, let m = try? JSONDecoder().decode(DeployStoredManifest.self, from: Data(text.utf8)), m.endpoint == endpoint {
                return m.files
            }
        }
        return [:]
    }

    /// The commit each server path was last uploaded from, and the commit of the newest upload of all. Runs that were rolled back
    /// do not count, nor do files that only went up in sections. An older commit is always safe as the start of a pull request.
    func uploadedCommits(_ targetID: UUID, endpoint: String) async throws -> (byPath: [String: String], latest: String?) {
        let runs = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$runNumber > 0).filter(\.$wrote == true)
            .sort(\.$runNumber, .descending).limit(200).all()
        var undone = Set<UUID>(), written: [String: String] = [:], seen: [String: String] = [:], latest: String?
        // Newest first: a rollback is met before the run it took back, and a taken-back rollback takes nothing back.
        for run in runs where !undone.contains(try run.requireID()) {
            if run.kind == "rollback" {
                if let source = run.sourcePlanID { undone.insert(source) }
                continue
            }
            guard let ref = run.ref, GitHubRepoClient.isObjectID(ref), let data = try? run.planData(), data.endpointDigest == endpoint else { continue }
            latest = latest ?? ref
            let partial = Set(data.partialPaths ?? [])
            for path in data.written where !partial.contains(path) && written[path] == nil { written[path] = ref }
            // Never written because the server already held it: the oldest run that knew the file.
            if let text = run.manifest, let stored = try? JSONDecoder().decode(DeployStoredManifest.self, from: Data(text.utf8)) {
                for path in stored.files.keys where !partial.contains(path) { seen[path] = ref }
            }
        }
        return (seen.merging(written) { _, last in last }, latest)
    }

    static let waitingLimit = 100

    /// The waiting plans of these projects for `user`: only projects with the deploy right (role "edit", as in `approve`), oldest
    /// request first. The sharing graph is read only when something waits at all. One list for every surface.
    static func waiting(user: User, on db: any Database, projects: [UUID: Project], now: Date = Date()) async throws -> [WaitingDeployDTO] {
        guard !projects.isEmpty else { return [] }
        let found = try await DeployPlan.query(on: db).join(DeployTarget.self, on: \DeployPlan.$targetID == \DeployTarget.$id)
            .filter(\.$state == "requested").filter(\.$expiresAt > now)
            .filter(DeployTarget.self, \.$projectID ~~ Array(projects.keys))
            .sort(\.$requestedAt).sort(\.$id).limit(Self.waitingLimit).all()
        guard !found.isEmpty else { return [] }
        let (snapshot, ordered) = try await SharingAccess(user: user, db: db).snapshot()
        let deployable = Set(try ordered.filter { (try snapshot.visibility($0).role?.rank ?? -1) >= ProjectRole.edit.rank }.compactMap(\.id))
        let rows = try found.map { (plan: $0, target: try $0.joined(DeployTarget.self)) }.filter { deployable.contains($0.target.projectID) }
        guard !rows.isEmpty else { return [] }
        let data = try rows.map { try $0.plan.planData() }
        let cards = Dictionary(uniqueKeysWithValues: try await TodoTask.query(on: db).filter(\.$id ~~ Array(Set(data.flatMap(\.taskIDs)))).all()
            .compactMap { task in task.id.map { ($0, task) } })
        let names = try await displayNames(Array(Set(rows.compactMap(\.plan.requestedBy))), on: db)
        let me = try user.requireID()
        return try zip(rows, data).map { row, data in
            let p = row.plan, t = row.target
            return WaitingDeployDTO(planID: try p.requireID(), targetID: p.targetID, targetName: t.name, stage: t.stage, kind: p.kind,
                projectID: t.projectID, projectName: projects[t.projectID]?.name ?? "", ref: p.ref,
                refClaimed: p.ref != nil && data.github == nil && p.kind != "rollback", commitTitle: data.commitTitle,
                upload: data.summary.upload, delete: data.summary.delete, blocked: !data.blockers.isEmpty, note: p.note,
                requestedAt: p.requestedAt, requestedBy: p.requestedLabel ?? p.requestedBy.flatMap { names[$0] },
                ownProposal: p.createdBy == me && p.createdLabel == nil && p.requestedLabel == nil && (p.requestedBy == nil || p.requestedBy == me),
                expiresAt: p.expiresAt,
                // A card that moved to another project since the plan was made is not named.
                cards: data.taskIDs.compactMap { id in cards[id].flatMap { $0.projectID == t.projectID ? .init(taskID: id, title: $0.title) : nil } })
        }
    }

    private static func isExpired(_ p: DeployPlan) -> Bool { ["planned", "requested"].contains(p.state) && p.expiresAt <= Date() }

    func dto(_ p: DeployPlan, target: DeployTarget, latestWriting: Int? = nil) async throws -> DeployPlanDTO {
        let data = try p.planData()
        let latest: Int
        if let latestWriting { latest = latestWriting } else { latest = try await latestRun(p.targetID, wroteOnly: true, on: db)?.runNumber ?? 0 }
        func name(_ id: UUID?, _ label: String?) async throws -> String? {
            if let label { return label }
            guard let id else { return nil }
            return try await User.find(id, on: db)?.displayName
        }
        let pulled = try await pulledBlockers(p, data, projectID: target.projectID)
        var out = DeployPlanDTO(
            id: try p.requireID(), targetID: p.targetID, targetName: target.name, stage: target.stage, kind: p.kind,
            state: Self.isExpired(p) ? "expired" : p.state, ref: p.ref, commitTitle: data.commitTitle,
            note: p.note, sourcePlanID: p.sourcePlanID, taskIDs: data.taskIDs,
            createdAt: p.createdAt, createdBy: try await name(p.createdBy, p.createdLabel),
            requestedAt: p.requestedAt, requestedBy: try await name(p.requestedBy, p.requestedLabel),
            ownProposal: p.createdBy == user.id && p.createdLabel == nil
                && p.requestedLabel == nil && (p.requestedBy == nil || p.requestedBy == user.id),
            decidedAt: p.decidedAt, decidedBy: try await name(p.decidedBy, nil), finishedAt: p.finishedAt, expiresAt: p.expiresAt,
            overrideDrift: p.overrideDrift, summary: data.summary,
            files: data.items.map { DeployPlanFileDTO(path: $0.path, serverPath: $0.serverPath, action: $0.action, reason: $0.reason,
                                                      oldSize: $0.baseSize, newSize: $0.newSize, takenOverIn: $0.takenOverIn) },
            blockers: data.blockers.prefix(DeployUploadLimits.maxListed).map {
                DeployBlockerDTO(path: $0.path, serverPath: $0.serverPath, reason: $0.reason, overridable: $0.overridable, serverModified: $0.serverModified,
                                 pullRequest: pulled.open[$0.serverPath], closedPullRequest: pulled.closed[$0.serverPath]) },
            findings: Array(data.findings.prefix(DeployUploadLimits.maxListed)),
            blocked: !data.blockers.isEmpty, overridable: !data.blockers.isEmpty && data.blockers.allSatisfy(\.overridable),
            written: data.written, code: p.code, healthStatus: data.healthStatus, failedHealthURL: label == nil ? data.failedHealthURL : nil,
            failedPath: data.failedPath, failedStep: data.failedStep, failedFolder: data.failedFolder, timeKept: data.timeKept,
            // Nothing written, nothing to take back (card A6B8A6E0).
            canRollback: p.wrote && !data.written.isEmpty && ["succeeded", "failed"].contains(p.state) && p.runNumber == latest,
            source: data.github)
        out.supersededBy = p.supersededBy
        return out
    }

    /// Server paths of an open locked plan whose observed server state was pulled into a pull request of the plan's repository:
    /// still open (waiting) or closed without being merged.
    private func pulledBlockers(_ p: DeployPlan, _ data: DeployPlanData, projectID: UUID) async throws
        -> (open: [String: DeployPullRequestRef], closed: [String: DeployPullRequestRef]) {
        let changed = data.blockers.filter { $0.reason == "server_changed" }
        guard ["planned", "requested"].contains(p.state), !changed.isEmpty, let repository = data.github?.repository else { return ([:], [:]) }
        let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == p.targetID).filter(\.$serverPath ~~ changed.map(\.serverPath)).all()
        let held = Dictionary(changed.map { ($0.serverPath, $0.pulledSha ?? data.observed[$0.serverPath]) }, uniquingKeysWith: { a, _ in a })
        let matching = rows.filter { $0.repository.lowercased() == repository.lowercased() && held[$0.serverPath] == $0.sha256 }
        // Only a request that is still open is waiting (abnahme f-84961703 R3, N1); a closed one is named as closed.
        let states = await targets.pullStates(Set(matching.map(\.number)), projectID: projectID, repository: repository)
        var waiting: [String: DeployPullRequestRef] = [:], closed: [String: DeployPullRequestRef] = [:]
        for row in matching {
            let ref = DeployPullRequestRef(number: row.number, url: row.url)
            switch states[row.number] {
            case "open": waiting[row.serverPath] = ref
            case "closed": closed[row.serverPath] = ref   // merged: nothing to say, "Neu vorschlagen" is the way on
            default: break
            }
        }
        return (waiting, closed)
    }

    func get(_ id: UUID) async throws -> DeployPlanDTO {
        let found = try await plan(id, role: .read)
        try await closeInterrupted(found.plan.targetID, on: db)
        return try await dto(try await DeployPlan.find(id, on: db) ?? found.plan, target: found.target)
    }

    func list(targetID: UUID, limit: Int = 50) async throws -> [DeployPlanDTO] {
        let t = try await targets.target(targetID, role: .read)
        try await closeInterrupted(targetID, on: db)
        let plans = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).sort(\.$createdAt, .descending).sort(\.$id)
            .limit(limit).all()
        let latest = try await latestRun(targetID, wroteOnly: true, on: db)?.runNumber ?? 0
        var out: [DeployPlanDTO] = []
        for p in plans { out.append(try await dto(p, target: t, latestWriting: latest)) }
        return out
    }

    // MARK: Planning

    /// Production is only written over an encrypted connection: plain FTP would send the password and the files readable.
    private func requireWritable(_ t: DeployTarget) throws {
        guard t.stage != "prod" || t.protocolName != DeployProtocol.ftp.rawValue else { throw Abort(.badRequest, reason: "deploy_prod_unencrypted") }
    }

    private func expireOverdue(_ targetID: UUID) async throws {
        let open = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$state ~~ ["planned", "requested"]).all()
        for p in open where Self.isExpired(p) { try await expire(try p.requireID()) }
    }

    /// Conditional, so a decision taken at the same moment is never overwritten.
    private func expire(_ planID: UUID) async throws {
        try await DeployPlan.query(on: db).filter(\.$id == planID).filter(\.$state ~~ ["planned", "requested"]).filter(\.$expiresAt <= Date())
            .set(\.$state, to: "expired").update()
        guard try await DeployPlan.find(planID, on: db)?.state == "expired" else { return }
        try await DeployBlobStore.delete(plan: planID, role: "content", on: db)
    }

    private func prune(_ targetID: UUID) async throws {
        let old = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$runNumber == 0)
            .filter(\.$state ~~ ["rejected", "expired", "superseded", "failed"]).sort(\.$createdAt, .descending).offset(DeployUploadLimits.keptClosed).limit(100).all()
        for p in old {
            let id = try p.requireID()
            try await DeployBlob.query(on: db).filter(\.$planID == id).delete()
            try await p.delete(on: db)
        }
    }

    /// Only a few plans are read from servers at once; further calls are told to come back.
    private func withPlanningSlot<T: Sendable>(_ body: () async throws -> T) async throws -> T {
        guard await DeployPlanningSlots.shared.take() else { throw Abort(.conflict, reason: "deploy_planning_busy") }
        do {
            let result = try await body()
            await DeployPlanningSlots.shared.give()
            return result
        } catch {
            await DeployPlanningSlots.shared.give()
            throw error
        }
    }

    private static func text(_ s: String?, max: Int, reason: String) throws -> String? {
        guard let s else { return nil }
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard t.count <= max, !t.unicodeScalars.contains(where: { $0.value < 0x20 && $0 != "\n" && $0 != "\t" }) else {
            throw Abort(.badRequest, reason: reason)
        }
        return t.isEmpty ? nil : t
    }

    private static func requireFits(_ items: [DeployPlanItem]) throws {
        let uploads = items.filter { $0.action == "upload" }
        // Every size is checked on its own before the sum: a server may name any size.
        guard items.count <= DeployUploadLimits.maxPlanFiles, uploads.allSatisfy({ ($0.newSize ?? 0) <= DeployUploadLimits.maxFile }),
              uploads.reduce(0, { $0 + ($1.newSize ?? 0) }) <= DeployUploadLimits.maxContent,
              items.allSatisfy({ ($0.baseSize ?? 0) <= DeployUploadLimits.maxBackup }),
              items.reduce(0, { $0 + ($1.baseSize ?? 0) }) <= DeployUploadLimits.maxPlanBackup else {
            throw Abort(.badRequest, reason: "deploy_plan_too_large")
        }
    }

    /// Symlinks on the way to any file the plan would write become blockers nobody can override.
    private func addLinkBlockers(_ out: inout DeployPlanOutcome, _ conn: DeployConnection) async throws {
        guard !out.items.isEmpty else { return }
        let linked = try await app.deployTransport.linkedPaths(conn, paths: out.items.map(\.serverPath))
        for item in out.items where linked.contains(item.serverPath) {
            out.blockers.removeAll { $0.serverPath == item.serverPath }
            out.blockers.append(DeployBlocker(path: item.path, serverPath: item.serverPath, reason: "symlink"))
        }
    }

    private func store(_ t: DeployTarget, kind: String, outcome: DeployPlanOutcome, contents: [Int: Data], baseRun: Int,
                       source: UUID? = nil, ref: String? = nil, note: String? = nil, taskIDs: [UUID] = [],
                       github: DeploySourceDTO? = nil, commitTitle: String? = nil, partialPaths: [String]? = nil) async throws -> DeployPlan {
        var summary = outcome.summary
        summary.blocked = outcome.blockers.count
        let data = DeployPlanData(items: outcome.items, blockers: outcome.blockers, findings: Array(outcome.findings.prefix(DeployUploadLimits.maxListed)),
                                  summary: summary, observed: outcome.observed, manifest: outcome.manifest,
                                  targetDigest: Self.targetDigest(t), endpointDigest: Self.endpointDigest(t), baseRun: baseRun, taskIDs: taskIDs,
                                  partialPaths: partialPaths, github: github, commitTitle: commitTitle)
        let p = DeployPlan()
        p.id = UUID(); p.targetID = try t.requireID(); p.kind = kind; p.state = "planned"; p.sourcePlanID = source; p.ref = ref; p.note = note
        try p.setData(data)
        p.runNumber = 0; p.wrote = false; p.overrideDrift = false
        p.createdBy = try user.requireID(); p.createdLabel = label; p.createdAt = Date()
        p.expiresAt = p.createdAt.addingTimeInterval(DeployUploadLimits.lifetime)
        let store = try blobs()
        let targetID = p.targetID
        try await db.transaction { tx in
            // Under the target's lock: parallel calls read from the server for a while.
            try await lockRow(table: DeployTarget.schema, id: targetID, on: tx)
            try await p.create(on: tx)
            // Card 378144D4: the new plan replaces the older ones that are only planned; a requested one waits for the next request.
            let planned = try await DeployPlan.query(on: tx).filter(\.$targetID == targetID).filter(\.$state == "planned")
                .filter(\.$id != p.requireID()).all()
            try await Self.supersede(planned, by: try p.requireID(), on: tx)
            for (index, bytes) in contents {
                try await store.put(bytes, plan: try p.requireID(), role: "content", item: index, serverPath: outcome.items[index].serverPath, on: tx)
            }
        }
        try await prune(targetID)
        app.logger.info("deploy plan created", metadata: ["target": .string(p.targetID.uuidString), "plan": .string(p.id!.uuidString),
                                                          "files": .stringConvertible(outcome.items.count), "blocked": .stringConvertible(outcome.blockers.count)])
        return p
    }

    func createPlan(targetID: UUID, _ request: DeployPlanRequest) async throws -> DeployPlanResult {
        let t = try await targets.target(targetID, role: .edit)
        try requireWritable(t)
        guard request.files == nil || request.repository == nil else { throw Abort(.badRequest, reason: "deploy_source_ambiguous") }
        let repo = try request.files.map { try DeployService.validManifest($0.map { DeployManifestEntry(path: $0.path, size: $0.size, sha256: $0.sha256) }) }
        let ref = repo == nil ? nil : try Self.text(request.ref, max: DeployUploadLimits.maxRef, reason: "deploy_plan_invalid")
        let note = try Self.text(request.note, max: DeployUploadLimits.maxNote, reason: "deploy_plan_invalid")
        let taskIDs = request.taskIDs ?? []
        guard taskIDs.count <= DeployUploadLimits.maxTaskIDs else { throw Abort(.badRequest, reason: "deploy_task_invalid") }
        for id in taskIDs {
            guard let task = try await TodoTask.find(id, on: db), task.projectID == t.projectID else { throw Abort(.badRequest, reason: "deploy_task_invalid") }
        }
        let rules = try DeployRulesDTO.decode(t.rules).rules()
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else { return .failure("deploy_host_key_unconfirmed") }
        try await expireOverdue(targetID)
        try await closeInterrupted(targetID, on: db)
        return try await withPlanningSlot { try await readAndStore(t, targetID: targetID, request: request, repo: repo, rules: rules,
                                                                     ref: ref, note: note, taskIDs: taskIDs) }
    }

    private func readAndStore(_ t: DeployTarget, targetID: UUID, request: DeployPlanRequest, repo manifest: [String: DeployManifestEntry]?,
                              rules: DeployRules, ref: String?, note: String?, taskIDs: [UUID]) async throws -> DeployPlanResult {
        do {
            let source = manifest == nil ? try await targets.githubSource(t, repository: request.repository, ref: request.ref) : nil
            let conn = try targets.connection(t, address: try await targets.connectAddress(t))
            let baseRun = try await latestRun(targetID, on: db)?.runNumber ?? 0
            var selected = DeployPlanner.wanted(repo: manifest ?? source?.files ?? [:], rules: rules)
            // Files that are excluded today are no longer managed, even if an earlier run wrote them.
            let last = try await knowledge(targetID, endpoint: Self.endpointDigest(t)).filter { serverPath, known in
                selected.files[serverPath] != nil || rules.repoPath(forServer: serverPath).map { !rules.isExcluded($0) && rules.serverPath(forRepo: $0) == serverPath } == true
            }
            let listed = try await app.deployTransport.list(conn)
            let deletes = try Self.chosenDeletes(request.deletes ?? [], listed: listed, repo: selected.files, rules: rules)
            if let only = request.only {
                guard Set(only).count == only.count, only.allSatisfy({ selected.files[$0] != nil }), !(only.isEmpty && deletes.isEmpty) else {
                    throw Abort(.badRequest, reason: "deploy_selection_invalid")
                }
                selected.files = selected.files.filter { only.contains($0.key) }
            }
            let relevant = Array(Set(selected.files.keys).union(last.keys).union(deletes))
            guard relevant.count <= DeployLimits.maxManifest else { throw Abort(.badRequest, reason: "deploy_plan_too_large") }
            let (states, onServer) = try await DeployPlanner.states(of: relevant, listed: listed) { try await app.deployTransport.read(conn, paths: $0) }
            // Content by repo path: sent by the caller, or fetched from GitHub for the files that differ.
            var sent: [String: String] = [:]
            if let source {
                sent = try await fetch(&selected.files, from: source.client, server: onServer)
            } else {
                for f in request.files ?? [] { if let c = f.content { sent[f.path] = c } }
            }
            if let partial = request.partial {
                guard source != nil, let only = request.only, partial.count <= only.count,
                      Set(partial.map(\.path)).count == partial.count else {
                    throw Abort(.badRequest, reason: "deploy_selection_invalid")
                }
                for selection in partial {
                    guard only.contains(selection.path), let file = selected.files[selection.path],
                          let encoded = sent[file.path], let repo = Data(base64Encoded: encoded),
                          let server = onServer[selection.path] else {
                        throw Abort(.conflict, reason: "deploy_plan_stale")
                    }
                    let bytes = try selection.apply(repo: repo, server: server)
                    selected.files[selection.path] = (
                        file.path, DeployManifestEntry(path: file.path, size: bytes.count, sha256: DeployService.sha256(bytes))
                    )
                    sent[file.path] = bytes.base64EncodedString()
                }
            }
            var modified: [String: Date] = [:]
            for f in listed { if let date = f.modified { modified[f.path] = date } }
            // A chosen selection checks only what it touches; the rest of Todolino's knowledge stays as it is.
            let checked = request.only == nil ? last : last.filter { selected.files[$0.key] != nil || deletes.contains($0.key) }
            var since: [String: Date] = [:]
            if let source, let head = source.committedAt {
                let unknown = selected.files.compactMap { serverPath, file -> (serverPath: String, repoPath: String, modified: Date)? in
                    guard checked[serverPath] == nil, let date = modified[serverPath], let state = states[serverPath],
                          state.sha256 != file.entry.sha256, state.normalized != file.entry.sha256 else { return nil }
                    return (serverPath, file.path, date)
                }
                since = await DeployHistory.fileDates(unknown, client: source.client, commit: source.info.commit, head: head)
            }
            var out = DeployPlanner.upload(wanted: selected.files, last: checked, states: states, modified: modified, since: since)
            // Card 6D52838B: a locked file whose server content is a version from the history of the commit is known.
            if let source {
                let locked = DeployHistory.candidates(out.blockers, contents: onServer)
                var known = await DeployHistory.known(locked, client: source.client, commit: source.info.commit)
                // Card DE32C0E7: a closed or merged server pull request whose change this commit holds locks nothing any more.
                let pulled = await targets.pulledOutcome(try t.requireID(), projectID: t.projectID, repository: source.info.repository,
                                                         commit: source.info.commit, uploaded: last, files: locked)
                known.formUnion(pulled.takenIn.keys)
                if !known.isEmpty {
                    out = DeployPlanner.upload(wanted: selected.files, last: checked, states: states, modified: modified,
                                               since: since, inHistory: known)
                }
                for i in out.blockers.indices { out.blockers[i].pulledSha = pulled.held[out.blockers[i].serverPath] }
                for i in out.items.indices { out.items[i].takenOverIn = pulled.takenIn[out.items[i].serverPath] }
            }
            if request.only != nil { out.manifest = last.filter { checked[$0.key] == nil }.merging(out.manifest) { _, new in new } }
            DeployPlanner.delete(deletes, states: states, rules: rules, into: &out)
            out.findings = selected.findings
            out.summary.skipped = selected.findings.count
            out.summary.serverOnly = listed.filter { f in
                guard DeployPath.isSafeRelative(f.path, allowEmpty: false), !DeployPlanner.isTemporary(f.path), selected.files[f.path] == nil,
                      !deletes.contains(f.path),
                      last[f.path] == nil, let repoPath = rules.repoPath(forServer: f.path), rules.serverPath(forRepo: repoPath) == f.path else { return false }
                return !rules.isExcluded(repoPath)
            }.count
            try Self.requireFits(out.items)
            try await addLinkBlockers(&out, conn)

            // Content: only what the plan uploads, checked against the manifest.
            var contents: [Int: Data] = [:]
            var missing: [String] = []
            var kept: [DeployPlanItem] = []
            for item in out.items {
                if item.action == "delete" { kept.append(item); continue }
                guard let encoded = sent[item.path] else { missing.append(item.path); continue }
                guard let bytes = Data(base64Encoded: encoded), bytes.count == item.newSize, DeployService.sha256(bytes) == item.newSha else {
                    throw Abort(.badRequest, reason: "deploy_plan_content_invalid")
                }
                // Content like a secret never goes up; it is named, like in a pull.
                if DeploySecretGuard.containsSecret(path: item.serverPath, data: bytes) || DeploySecretGuard.containsSecret(path: item.path, data: bytes) {
                    out.findings.append(DeployPullFinding(path: item.path, serverPath: item.serverPath, reason: "secret_content"))
                    out.blockers.removeAll { $0.serverPath == item.serverPath }
                    continue
                }
                contents[kept.count] = bytes
                kept.append(item)
            }
            guard missing.isEmpty else { return .failure("deploy_plan_content_missing", missing: missing.sorted()) }
            out.items = kept
            out.summary.upload = kept.filter { $0.action == "upload" }.count
            out.summary.skipped = out.findings.count
            let p = try await store(t, kind: "upload", outcome: out, contents: contents, baseRun: baseRun, ref: source?.info.commit ?? ref,
                                    note: note, taskIDs: taskIDs, github: source?.info, commitTitle: source?.commitTitle,
                                    partialPaths: request.partial?.map(\.path))
            return DeployPlanResult(ok: true, code: nil, missing: nil, plan: try await dto(p, target: t))
        } catch let e as GitHubError {
            targets.logGitHub(t, e)
            return .failure(e.code)
        } catch let e as DeployTransportError {
            return .failure(targets.failure(t, e.code, "plan"))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) {
            return .failure(targets.failure(t, e.reason, "plan"))
        }
    }

    /// The deletes a person chose in the sync view: each a file listed on the server, only there (not in the repository state),
    /// inside the target's rules and not named like a secret. Anything else refuses the whole plan.
    static func chosenDeletes(_ paths: [String], listed: [DeployRemoteFile], repo: [String: (path: String, entry: DeployManifestEntry)],
                              rules: DeployRules) throws -> [String] {
        let onServer = Set(listed.map(\.path))
        guard Set(paths).count == paths.count, paths.count <= DeployUploadLimits.maxPlanFiles else { throw Abort(.badRequest, reason: "deploy_selection_invalid") }
        for p in paths {
            guard DeployPath.isSafeRelative(p, allowEmpty: false), onServer.contains(p), repo[p] == nil, !DeployPlanner.isTemporary(p),
                  let repoPath = rules.repoPath(forServer: p), rules.serverPath(forRepo: repoPath) == p, !rules.isExcluded(repoPath),
                  DeploySecretGuard.pathReason(p) == nil, DeploySecretGuard.pathReason(repoPath) == nil else {
                throw Abort(.badRequest, reason: "deploy_selection_invalid")
            }
        }
        return paths.sorted()
    }

    /// Gives the files of a GitHub state their SHA-256: a server file that already is the repo file (in either line ending) stands
    /// for it; every other one is downloaded, after the limits of a plan were checked on the sizes of the tree. Returns the
    /// downloaded content (base64) by repo path.
    private func fetch(_ wanted: inout [String: (path: String, entry: DeployManifestEntry)], from client: GitHubRepoClient,
                       server: [String: Data]) async throws -> [String: String] {
        var differing: [(serverPath: String, path: String, entry: DeployManifestEntry)] = []
        for (serverPath, (path, entry)) in wanted {
            if let data = server[serverPath], entry.matchesIgnoringLineEndings(data) {
                wanted[serverPath] = (path, DeployManifestEntry(path: path, size: data.count, sha256: DeployService.sha256(data)))
            } else {
                differing.append((serverPath, path, entry))
            }
        }
        guard differing.count <= DeployUploadLimits.maxPlanFiles, differing.allSatisfy({ $0.entry.size <= DeployUploadLimits.maxFile }),
              differing.reduce(0, { $0 + $1.entry.size }) <= DeployUploadLimits.maxContent else {
            throw Abort(.badRequest, reason: "deploy_plan_too_large")
        }
        var sent: [String: String] = [:]
        for file in differing.sorted(by: { $0.path < $1.path }) {
            guard let id = file.entry.gitBlob else { continue }
            let data = try await client.blob(id)
            guard data.count == file.entry.size else { throw GitHubError(code: "deploy_github_failed", operation: "blob-read") }
            wanted[file.serverPath] = (file.path, DeployManifestEntry(path: file.path, size: data.count, sha256: DeployService.sha256(data)))
            sent[file.path] = data.base64EncodedString()
        }
        return sent
    }

    func rollback(planID: UUID) async throws -> DeployPlanResult {
        let (source, t) = try await plan(planID, role: .edit)
        try requireWritable(t)
        let targetID = try t.requireID()
        try await closeInterrupted(targetID, on: db)
        guard let current = try await DeployPlan.find(planID, on: db) else { throw Abort(.notFound) }
        guard current.state != "running" else { throw Abort(.conflict, reason: "deploy_target_busy") }
        guard current.wrote, try await latestRun(targetID, wroteOnly: true, on: db)?.runNumber == current.runNumber else {
            throw Abort(.conflict, reason: "deploy_rollback_not_latest")
        }
        let sourceData = try current.planData()
        guard !sourceData.written.isEmpty else { throw Abort(.conflict, reason: "deploy_rollback_nothing_written") }
        let endpoint = Self.endpointDigest(t)
        guard sourceData.endpointDigest == endpoint else { throw Abort(.conflict, reason: "deploy_plan_stale") }
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else { return .failure("deploy_host_key_unconfirmed") }
        try await expireOverdue(targetID)
        return try await withPlanningSlot { try await readAndStoreRollback(source, current: current, t, targetID: targetID, data: sourceData, endpoint: endpoint) }
    }

    private func readAndStoreRollback(_ source: DeployPlan, current: DeployPlan, _ t: DeployTarget, targetID: UUID, data sourceData: DeployPlanData,
                                      endpoint: String) async throws -> DeployPlanResult {
        let planID = try source.requireID()
        do {
            let conn = try targets.connection(t, address: try await targets.connectAddress(t))
            let baseRun = try await latestRun(targetID, on: db)?.runNumber ?? 0
            let known = try await knowledge(targetID, endpoint: endpoint)
            let previous = try await knowledge(targetID, endpoint: endpoint, before: current.runNumber)
            let listed = try await app.deployTransport.list(conn)
            let states = try await DeployPlanner.states(of: sourceData.items.map(\.serverPath), listed: listed) {
                try await app.deployTransport.read(conn, paths: $0) }.states
            var (out, backups) = DeployPlanner.rollback(source: sourceData.items, written: Set(sourceData.written), known: known, previous: previous, states: states)
            // The same bound as for an upload on what the run has to back up (the restored content itself comes from a backup).
            guard out.items.allSatisfy({ ($0.baseSize ?? 0) <= DeployUploadLimits.maxBackup }),
                  out.items.reduce(0, { $0 + ($1.baseSize ?? 0) }) <= DeployUploadLimits.maxPlanBackup else { throw Abort(.badRequest, reason: "deploy_plan_too_large") }
            try await addLinkBlockers(&out, conn)
            var contents: [Int: Data] = [:]
            let store = try blobs()
            for (index, item) in out.items.enumerated() where item.action == "upload" {
                let from = backups[index]
                guard let bytes = try await store.get(plan: planID, role: "backup", item: from, serverPath: item.serverPath, on: db),
                      DeployService.sha256(bytes) == item.newSha else { throw Abort(.conflict, reason: "deploy_backup_missing") }
                contents[index] = bytes
            }
            let p = try await self.store(t, kind: "rollback", outcome: out, contents: contents, baseRun: baseRun,
                                         source: planID, ref: source.ref, commitTitle: sourceData.commitTitle)
            return DeployPlanResult(ok: true, code: nil, missing: nil, plan: try await dto(p, target: t))
        } catch let e as DeployTransportError {
            return .failure(targets.failure(t, e.code, "rollback"))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) {
            return .failure(targets.failure(t, e.reason, "rollback"))
        }
    }

    // MARK: Request, reject

    /// Loads the plan inside the transaction and holds the target's lock, so two decisions cannot cross.
    private func locked<T: Sendable>(_ planID: UUID, targetID: UUID, _ body: @escaping @Sendable (DeployPlan, any Database) async throws -> T) async throws -> T {
        try await db.transaction { tx in
            try await lockRow(table: DeployTarget.schema, id: targetID, on: tx)
            guard let p = try await DeployPlan.find(planID, on: tx) else { throw Abort(.notFound) }
            return try await body(p, tx)
        }
    }

    /// One proposal per target: the replaced plans are closed and their content is dropped.
    private static func supersede(_ plans: [DeployPlan], by planID: UUID, on db: any Database) async throws {
        for p in plans {
            p.state = "superseded"; p.supersededBy = planID; p.decidedAt = Date()
            try await p.save(on: db)
            try await DeployBlobStore.delete(plan: try p.requireID(), role: "content", on: db)
        }
    }

    private func requireNotExpired(_ p: DeployPlan) async throws {
        guard Self.isExpired(p) || p.state == "expired" else { return }
        if p.state != "expired" { try await expire(try p.requireID()) }
        throw Abort(.gone, reason: "deploy_plan_expired")
    }

    func request(planID: UUID, note: String?) async throws -> DeployPlanDTO {
        let (found, t) = try await plan(planID, role: .edit)
        let note = try Self.text(note, max: DeployUploadLimits.maxNote, reason: "deploy_plan_invalid")
        try await requireNotExpired(found)
        let userID = try user.requireID(), label = label
        let (p, replaced): (DeployPlan, [UUID]) = try await locked(planID, targetID: found.targetID) { p, tx in
            switch p.state {
            case "requested": return (p, [])
            case "planned":
                p.state = "requested"; p.requestedBy = userID; p.requestedLabel = label; p.requestedAt = Date()
                if let note { p.note = note }
                try await p.save(on: tx)
                // Card 6D52838B: one proposal per target. The older open ones are replaced by this request; newer ones stay.
                let older = try await DeployPlan.query(on: tx).filter(\.$targetID == p.targetID).filter(\.$state ~~ ["planned", "requested"])
                    .filter(\.$createdAt < p.createdAt).filter(\.$id != planID).all()
                try await Self.supersede(older, by: planID, on: tx)
                return (p, try older.map { try $0.requireID() })
            case "superseded": throw Abort(.conflict, reason: "deploy_plan_superseded")
            default: throw Abort(.conflict, reason: "deploy_plan_decided")
            }
        }
        app.logger.info("deploy requested", metadata: ["plan": .string(planID.uuidString), "superseded": .stringConvertible(replaced.count)])
        var out = try await dto(p, target: t)
        if !replaced.isEmpty { out.replaced = replaced }
        return out
    }

    /// `reason` (card 6F74579B): only the rejection that really happens writes it, in the same transaction, as the person's
    /// comment on every card of the plan.
    func reject(planID: UUID, reason: String? = nil) async throws -> DeployPlanDTO {
        let (found, t) = try await plan(planID, role: .edit)
        let reason = try Self.text(reason, max: DeployUploadLimits.maxNote, reason: "deploy_plan_invalid")
        let user = user, targetName = t.name, projectID = t.projectID
        let userID = try user.requireID()
        let p = try await locked(planID, targetID: found.targetID) { p, tx in
            switch p.state {
            case "rejected", "superseded": return p
            case "planned", "requested":
                p.state = "rejected"; p.decidedBy = userID; p.decidedAt = Date()
                try await p.save(on: tx)
                try await DeployBlobStore.delete(plan: planID, role: "content", on: tx)
                if let reason {
                    for taskID in Set(try p.planData().taskIDs) {
                        guard try await TodoTask.find(taskID, on: tx)?.projectID == projectID else { continue }
                        _ = try await CommentService.create(taskID: taskID, user: user, body: "Deploy auf „\(targetName)“ abgelehnt: \(reason)",
                                                            idempotencyKey: "deploy-reject-\(planID.uuidString)", on: tx)
                    }
                }
                return p
            default: throw Abort(.conflict, reason: "deploy_plan_decided")
            }
        }
        return try await dto(p, target: t)
    }

    // MARK: Run

    /// The approval of a person: checks that the plan still describes this target, takes the target's lock and runs.
    /// The deploy right is the project role "edit" (Lino 2.12.: Vaty deploys without managing the project, ADR 0039 addendum
    /// "Deploy-Recht"). Targets, credentials and the host key stay with "manage".
    func approve(planID: UUID, overrideDrift: Bool, confirmProd: Bool = false) async throws -> DeployPlanDTO {
        let (found, t) = try await plan(planID, role: .edit)
        try await requireNotExpired(found)
        let targetID = try t.requireID(), userID = try user.requireID()
        try await closeInterrupted(targetID, on: db)
        let lease = app.deployLease
        let claimed: DeployPlan = try await locked(planID, targetID: targetID) { p, tx in
            switch p.state {
            case "requested": break
            case "planned": throw Abort(.conflict, reason: "deploy_plan_not_requested")
            case "superseded": throw Abort(.conflict, reason: "deploy_plan_superseded")
            default: throw Abort(.conflict, reason: "deploy_plan_decided")
            }
            guard !Self.isExpired(p) else { throw Abort(.gone, reason: "deploy_plan_expired") }
            let data = try p.planData()
            // The target as it is now, read under the lock.
            guard let target = try await DeployTarget.find(targetID, on: tx),
                  Self.targetDigest(target) == data.targetDigest else { throw Abort(.conflict, reason: "deploy_plan_stale") }
            // Every production run, every time, also the way back: an approval that does not say "production" decides nothing.
            guard target.stage != "prod" || confirmProd else { throw Abort(.conflict, reason: "deploy_prod_confirm_required") }
            guard data.blockers.isEmpty || (overrideDrift && data.blockers.allSatisfy(\.overridable)) else {
                throw Abort(.conflict, reason: "deploy_plan_blocked")
            }
            let others = try await DeployPlan.query(on: tx).filter(\.$targetID == targetID).filter(\.$state == "running").count()
            guard others == 0 else { throw Abort(.conflict, reason: "deploy_target_busy") }
            // Another run since the plan was made: what the plan knows about the server is out of date.
            let latest = try await DeployPlan.query(on: tx).filter(\.$targetID == targetID).filter(\.$runNumber > 0)
                .sort(\.$runNumber, .descending).first()?.runNumber ?? 0
            guard latest == data.baseRun else { throw Abort(.conflict, reason: "deploy_plan_stale") }
            p.state = "running"; p.decidedBy = userID; p.decidedAt = Date(); p.overrideDrift = overrideDrift && !data.blockers.isEmpty
            p.lockUntil = Date().addingTimeInterval(lease)
            try await p.save(on: tx)
            return p
        }
        app.logger.info("deploy run started", metadata: ["target": .string(targetID.uuidString), "plan": .string(planID.uuidString),
                                                         "override": .stringConvertible(claimed.overrideDrift)])
        try await run(claimed, target: targetID)
        guard let done = try await DeployPlan.find(planID, on: db), let target = try await DeployTarget.find(targetID, on: db) else { throw Abort(.notFound) }
        return try await dto(done, target: target)
    }

    /// Re-reads the server, backs up what will change, writes, verifies. Every outcome is recorded on the plan.
    private func run(_ p: DeployPlan, target targetID: UUID) async throws {
        let planID = try p.requireID()
        var data = try p.planData()
        var applied: [DeployPlanItem] = []
        var verified = false
        var listedAfter: [String: DeployRemoteFile] = [:]
        var code: String?
        var connection: DeployConnection?
        var stage = "login"
        let alive = keepAlive(planID)
        defer { alive.cancel() }
        do {
            guard let t = try await DeployTarget.find(targetID, on: db), Self.targetDigest(t) == data.targetDigest else {
                throw DeployTransportError(code: "deploy_plan_stale")
            }
            let conn = try targets.connection(t, address: try await targets.connectAddress(t))
            connection = conn
            // 1. The server must still be what the person saw in the plan.
            let listed = try await app.deployTransport.list(conn)
            stage = "read"
            let now = try await DeployPlanner.states(of: Array(data.observed.keys), listed: listed) { try await app.deployTransport.read(conn, paths: $0) }
            guard data.observed.allSatisfy({ path, sha in (now.states[path] ?? .missing).sha256 == sha }) else {
                throw DeployTransportError(code: "deploy_plan_stale")
            }
            if !data.items.isEmpty, try await !app.deployTransport.linkedPaths(conn, paths: data.items.map(\.serverPath)).isEmpty {
                throw DeployTransportError(code: "deploy_symlink_in_path")
            }
            // 2. Content to upload, then the backup of everything that changes. Nothing is written before both are complete.
            let store = try blobs()
            stage = "backup"
            var uploads: [DeployUploadFile] = []
            for (index, item) in data.items.enumerated() {
                if item.action == "upload" {
                    guard let bytes = try await store.get(plan: planID, role: "content", item: index, serverPath: item.serverPath, on: db),
                          DeployService.sha256(bytes) == item.newSha else { throw DeployTransportError(code: "deploy_content_unreadable") }
                    uploads.append(DeployUploadFile(path: item.serverPath, data: bytes))
                }
                if let base = item.baseSha {
                    guard let old = now.contents[item.serverPath], DeployService.sha256(old) == base else { throw DeployTransportError(code: "deploy_plan_stale") }
                    try await store.put(old, plan: planID, role: "backup", item: index, serverPath: item.serverPath, on: db)
                }
            }
            let deletes = data.items.filter { $0.action == "delete" }.map(\.serverPath)
            stage = "dependencies"
            let available = Set(listed.map(\.path)).subtracting(deletes)
            let rules = try DeployRulesDTO.decode(t.rules).rules()
            let waves = try DeployPHPDependencies.waves(uploads, existing: available, keptOut: rules.keepsOut)
            let items = Dictionary(uniqueKeysWithValues: data.items.map { ($0.serverPath, $0) })
            // 3. From here on the run counts as writing (also if the server goes down).
            // Only while the run still holds its target: one closed as interrupted writes nothing. The plan row stays locked until
            // the commit, so closing it cannot slip in between the check and the record that this run writes.
            let writes = !data.items.isEmpty, baseRun = data.baseRun, lease = app.deployLease
            let number = try await db.transaction { tx -> Int in
                try await lockRow(table: DeployTarget.schema, id: targetID, on: tx)
                try await lockRow(table: DeployPlan.schema, id: planID, on: tx)
                let held = try await DeployPlan.query(on: tx).filter(\.$id == planID).filter(\.$state == "running").count()
                let latest = try await DeployPlan.query(on: tx).filter(\.$targetID == targetID).filter(\.$runNumber > 0)
                    .sort(\.$runNumber, .descending).first()?.runNumber ?? 0
                guard held == 1, latest == baseRun else { throw DeployRunSuperseded() }
                try await DeployPlan.query(on: tx).filter(\.$id == planID).set(\.$runNumber, to: latest + 1).set(\.$wrote, to: writes)
                    .set(\.$lockUntil, to: Date().addingTimeInterval(lease)).update()
                return latest + 1
            }
            // Taken over only after the commit: a run that never got this far is not recorded as writing.
            p.runNumber = number
            p.wrote = writes
            var failure: DeployTransportError?
            stage = "write"
            // Card 95F4A4B2: passes of bounded size; what a pass finished stays on the plan, also if a later one breaks off.
            var done: [String] = []
            func record(_ paths: [String]) async throws {
                done += paths
                data.written = done.sorted()
                applied = paths.compactMap { items[$0] } + applied
                guard done.count < data.items.count else { return }
                try await saveProgress(planID, data)
            }
            func backupSize(_ path: String) -> Int { items[path]?.baseSize ?? 0 }
            do {
                for (index, wave) in waves.enumerated() {
                    let files = Dictionary(wave.map { ($0.path, $0) }) { first, _ in first }
                    for pass in DeployPasses.split(wave.map(\.path), size: backupSize) {
                        // A server that refuses chtimes is no failure; the note stays on the plan (Abnahme f-a5b894fb).
                        let result = try await app.deployTransport.upload(conn, files: pass.compactMap { files[$0] })
                        if !result.timeKept { data.timeKept = false } else if data.timeKept == nil { data.timeKept = true }
                        try await record(pass)
                    }
                    if index < waves.count - 1 {
                        let prerequisites = wave.compactMap { items[$0.path] }
                        guard try await verify(prerequisites, conn).applied.count == prerequisites.count else {
                            throw DeployTransportError(code: "deploy_verify_failed")
                        }
                    }
                }
                // Its own step: a refused delete names the file of this run, not a write (abnahme f-6b118920, Runde 2).
                if !deletes.isEmpty {
                    stage = "delete"
                    for pass in DeployPasses.split(deletes, size: backupSize) {
                        try await app.deployTransport.delete(conn, paths: pass)
                        try await record(pass)
                    }
                }
            } catch let e as DeployTransportError { failure = e }
            if failure != nil { try? await removeLeftovers(of: uploads.map(\.path), conn) }
            // 4. What is really on the server now.
            if failure == nil { stage = "verify" }
            (applied, listedAfter) = try await verify(data.items, conn)
            verified = true
            // Only what is really gone leaves an empty folder behind. A folder that stays is no failure of the run.
            let gone = applied.filter { $0.action == "delete" }.map(\.serverPath)
            if !gone.isEmpty, try await removesEmptyFolders(p) {
                do { try await app.deployTransport.removeEmptyFolders(conn, folders: DeployPasses.folders(of: gone)) }
                catch { app.logger.notice("deploy empty folders kept", metadata: ["plan": .string(planID.uuidString)]) }
            }
            if let failure { throw failure }
            guard applied.count == data.items.count else { throw DeployTransportError(code: "deploy_verify_failed") }
            if writes, !t.healthURLs.isEmpty {
                stage = "health"
                // Check every configured route, even when one has already failed.
                var failed: DeployTransportError?
                for url in t.healthURLs {
                    let status = try? await targets.healthCheck(t, url: url)
                    if let status, (200..<300).contains(status) {
                        if failed == nil { data.healthStatus = status }
                    } else if failed == nil {
                        data.healthStatus = status
                        data.failedHealthURL = url
                        failed = DeployTransportError(code: status == nil ? "deploy_health_unreachable" : "deploy_health_status")
                    }
                }
                if let failed { throw failed }
            }
        } catch is DeployRunSuperseded {
            code = "deploy_interrupted"
        } catch let e as DeployTransportError {
            code = e.code
            data.failedStep = DeployStep.of(e.code, during: stage)
            if e.code == "deploy_dependency_missing" || e.code == "deploy_delete_denied" { data.failedPath = e.path }
            data.failedFolder = e.path.map(DeployStep.folder(of:))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) || e.reason == "encryption_key_missing" {
            code = e.reason
        } catch {
            app.logger.error("deploy run failed (\(type(of: error)))", metadata: ["plan": .string(planID.uuidString)])
            code = "deploy_failed"
        }
        // Without a check of the server the finished passes stand.
        if code != nil, p.wrote, !verified, let connection, let again = try? await verify(data.items, connection) { (applied, listedAfter) = again }

        alive.cancel()
        await alive.value
        // Closed as interrupted before it wrote anything: that record stays, whatever failed here afterwards.
        if !p.wrote, try await DeployPlan.query(on: db).filter(\.$id == planID).filter(\.$state == "running").count() == 0 {
            try await DeployBlobStore.delete(plan: planID, role: "content", on: db)
            try await DeployBlobStore.delete(plan: planID, role: "backup", on: db)
            return
        }
        // 5. Record: state, what was written, and what Todolino now knows about the server.
        data.written = applied.map(\.serverPath).sorted()
        var files = data.manifest
        // What the server really holds now (size and modification time as it reports them, also when it refused to set the time)
        // is stored with the hash: later drift is measured against that.
        for item in applied {
            guard var after = item.after else { files[item.serverPath] = nil; continue }
            if let listed = listedAfter[item.serverPath] { after.size = listed.size; after.modified = listed.modified.map(DeployManifestState.stamp) }
            files[item.serverPath] = after
        }
        try p.setData(data)
        p.state = code == nil ? "succeeded" : "failed"; p.code = code; p.finishedAt = Date(); p.lockUntil = nil
        if p.runNumber > 0 {
            p.manifest = String(decoding: try JSONEncoder().encode(DeployStoredManifest(endpoint: data.endpointDigest, files: files)), as: UTF8.self)
        }
        try await p.save(on: db)
        try await DeployBlobStore.delete(plan: planID, role: "content", on: db)
        // A run that never started to write keeps no backup.
        if !p.wrote { try await DeployBlobStore.delete(plan: planID, role: "backup", on: db) }
        try await pruneBackups(targetID)
        app.logger.info("deploy run finished", metadata: ["plan": .string(planID.uuidString), "state": .string(p.state),
                                                          "code": .string(code ?? "-"), "written": .stringConvertible(applied.count)])
    }

    /// What a running plan has finished so far; the person watching reads it from the plan.
    private func saveProgress(_ planID: UUID, _ data: DeployPlanData) async throws {
        let json = String(decoding: try JSONEncoder().encode(data), as: UTF8.self)
        try await DeployPlan.query(on: db).filter(\.$id == planID).filter(\.$state == "running").set(\.$data, to: json).update()
    }

    /// Emptied folders go after deletes a person chose, not when an upload is taken back: the folder may have been there, empty,
    /// before the upload.
    private func removesEmptyFolders(_ p: DeployPlan) async throws -> Bool {
        guard p.kind == "rollback" else { return true }
        guard let source = p.sourcePlanID else { return false }
        return try await DeployPlan.find(source, on: db)?.kind == "rollback"
    }

    /// Half files of this run that a broken upload left under their temporary names (in the web root they could be fetched).
    private func removeLeftovers(of paths: [String], _ conn: DeployConnection) async throws {
        let left = try await app.deployTransport.list(conn).map(\.path).filter { file in
            DeployPlanner.isTemporary(file) && paths.contains { DeployPlanner.isLeftover(file, of: $0) }
        }
        if !left.isEmpty { try await app.deployTransport.delete(conn, paths: left) }
    }

    /// The items whose file on the server is now what the plan wanted.
    private func verify(_ items: [DeployPlanItem], _ conn: DeployConnection) async throws -> (applied: [DeployPlanItem], listed: [String: DeployRemoteFile]) {
        guard !items.isEmpty else { return ([], [:]) }
        let listed = try await app.deployTransport.list(conn)
        let states = try await DeployPlanner.states(of: items.map(\.serverPath), listed: listed) { try await app.deployTransport.read(conn, paths: $0) }.states
        return (items.filter { (states[$0.serverPath] ?? .missing).sha256 == ($0.newSha ?? "") }, Dictionary(listed.map { ($0.path, $0) }) { first, _ in first })
    }

    private func pruneBackups(_ targetID: UUID) async throws {
        let old = try await DeployPlan.query(on: db).filter(\.$targetID == targetID).filter(\.$wrote == true)
            .sort(\.$runNumber, .descending).offset(DeployUploadLimits.keptBackups).limit(20).all()
        for p in old { try await DeployBlobStore.delete(plan: try p.requireID(), role: "backup", on: db) }
    }
}

/// Card 95F4A4B2: how a long plan is cut into passes, and which folders its deletes may have emptied.
enum DeployPasses {
    static func split(_ paths: [String], size: (String) -> Int) -> [[String]] {
        var passes: [[String]] = [], pass: [String] = [], bytes = 0
        for path in paths {
            let next = size(path)
            if !pass.isEmpty, pass.count == DeployUploadLimits.maxFiles || bytes + next > DeployUploadLimits.maxBackup {
                passes.append(pass)
                pass = []
                bytes = 0
            }
            pass.append(path)
            bytes += next
        }
        return pass.isEmpty ? passes : passes + [pass]
    }

    /// Every folder above the paths, deepest first; never the base folder.
    static func folders(of paths: [String]) -> [String] {
        var folders = Set<String>()
        for path in paths {
            var parts = path.split(separator: "/").dropLast()
            while !parts.isEmpty {
                folders.insert(parts.joined(separator: "/"))
                parts = parts.dropLast()
            }
        }
        func depth(_ folder: String) -> Int { folder.split(separator: "/").count }
        return folders.sorted { depth($0) != depth($1) ? depth($0) > depth($1) : $0 < $1 }
    }
}

/// The run lost its target (closed as interrupted) before it wrote anything.
private struct DeployRunSuperseded: Error {}

actor DeployPlanningSlots {
    static let shared = DeployPlanningSlots()
    private var used = 0
    func take() -> Bool {
        guard used < DeployUploadLimits.concurrentPlanning else { return false }
        used += 1
        return true
    }
    func give() { used -= 1 }
}

extension Application {
    private struct DeployLeaseKey: StorageKey { typealias Value = TimeInterval }
    /// How long a run holds its target without a sign of life (tests shorten it).
    var deployLease: TimeInterval {
        get { storage[DeployLeaseKey.self] ?? DeployUploadLimits.lease }
        set { storage[DeployLeaseKey.self] = newValue }
    }
}

// MARK: - REST (person sessions only: `requireUser` rejects OAuth access tokens)

struct DeployUploadController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let t = routes.grouped("v1", "deploy-targets", ":targetID", "plans")
        // Manifest plus the content of the files to upload (base64 of at most DeployUploadLimits.maxContent).
        t.on(.POST, body: .collect(maxSize: "32mb"), use: create)
        t.get(use: list)
        let p = routes.grouped("v1", "deploy-plans", ":planID")
        p.get(use: get)
        p.post("request", use: request)
        p.post("approve", use: approve)
        p.post("reject", use: reject)
        p.post("rollback", use: rollback)
    }

    private func service(_ req: Request) async throws -> DeployUploadService { DeployUploadService(app: req.application, user: try await req.requireUser()) }
    private func id(_ req: Request, _ name: String) throws -> UUID {
        guard let id = req.parameters.get(name, as: UUID.self) else { throw Abort(.notFound) }
        return id
    }

    @Sendable func create(_ req: Request) async throws -> DeployPlanResult {
        // The session is checked before the large body is decoded.
        let s = try await service(req)
        let body: DeployPlanRequest
        do { body = try req.content.decode(DeployPlanRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
        return try await s.createPlan(targetID: try id(req, "targetID"), body)
    }
    @Sendable func list(_ req: Request) async throws -> DeployPlansResponse {
        DeployPlansResponse(items: try await service(req).list(targetID: try id(req, "targetID")))
    }
    @Sendable func get(_ req: Request) async throws -> DeployPlanDTO { try await service(req).get(try id(req, "planID")) }
    @Sendable func request(_ req: Request) async throws -> DeployPlanDTO {
        let s = try await service(req)
        return try await s.request(planID: try id(req, "planID"), note: try req.content.decode(DeployNoteRequest.self).note)
    }
    @Sendable func approve(_ req: Request) async throws -> DeployPlanDTO {
        let s = try await service(req)
        let body = try req.content.decode(DeployApproveRequest.self)
        return try await s.approve(planID: try id(req, "planID"), overrideDrift: body.overrideDrift ?? false, confirmProd: body.confirmProd ?? false)
    }
    @Sendable func reject(_ req: Request) async throws -> DeployPlanDTO {
        let s = try await service(req)
        // The body is optional: older clients send none.
        var reason: String?
        if (req.body.data?.readableBytes ?? 0) > 0 {
            do { reason = try req.content.decode(DeployRejectRequest.self).reason } catch { throw Abort(.badRequest, reason: "deploy_plan_invalid") }
        }
        return try await s.reject(planID: try id(req, "planID"), reason: reason)
    }
    @Sendable func rollback(_ req: Request) async throws -> DeployPlanResult { try await service(req).rollback(planID: try id(req, "planID")) }
}
