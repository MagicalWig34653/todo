import Fluent
import Vapor

/// Deploy targets for agents (ADR 0039, contracts/deploy.yaml, phase 1a): list, connection test and read-only compare. Agents see
/// a target like their person does, never its password or key (ADR 0055); there is no tool to create or change a target (persons only, REST).
extension MCPController {
    /// Single sections for pull_server_changes and open_server_changes_pr (card 491F9845).
    private static let deployBlocks: JSONValue = .object([
        "type": .string("array"), "minItems": .number(1), "maxItems": .number(Double(DeployPullLimits.maxFindings)),
        "description": .string("Take only these sections of changed text files into the repository file, the rest of it stays. Without files only. path = server path; repoSHA/serverSHA = SHA-256 of both sides as read; start (0-based) and count are line ranges of the two sides, not overlapping, several per file allowed. Without paths only the files named here; with paths each of them must be listed, other paths are taken whole. A side that changed since: deploy_plan_stale; ranges that do not fit: deploy_selection_invalid."),
        "items": .object(["type": .string("object"), "additionalProperties": .bool(false),
                          "required": .strings(["path", "repoSHA", "serverSHA", "repoStart", "repoCount", "serverStart", "serverCount"]),
                          "properties": .object([
                              "path": Schema.string("Server path relative to the base path.", maxLength: DeployLimits.maxRepoPath),
                              "repoSHA": Schema.string("SHA-256 of the repository file.", maxLength: 64),
                              "serverSHA": Schema.string("SHA-256 of the server file.", maxLength: 64),
                              "repoStart": Schema.integer("First repository line, from 0.", min: 0),
                              "repoCount": Schema.integer("Repository lines replaced.", min: 0),
                              "serverStart": Schema.integer("First server line, from 0.", min: 0),
                              "serverCount": Schema.integer("Server lines taken.", min: 0),
                          ])]),
    ])

    static let deployTools: [Tool] = [
        Tool(name: "list_deploy_targets", scope: "projects:read",
             description: "List the deploy targets (SFTP, FTP, FTPS servers) of a project: {targets: [{id, name, stage, protocol, host, port, basePath, username, hostKeyConfirmed, healthCheckCount, maxConnections?}]}. With zero HTTP checks a person can still approve a transfer; Todolino verifies the written files and skips HTTP checks. Passwords and keys are never shown. Targets are created and changed only by persons in the PWA; the one exception is set_deploy_target_connections.",
             properties: ["projectID": Schema.uuid("Project whose targets to list; must be in your grant.")], required: ["projectID"]),
        Tool(name: "test_deploy_target", scope: "projects:write",
             description: "Connection test of a deploy target with its stored credentials (needs edit rights on the project). Answer {ok, code?, files?}: files = number of files below the base path. Codes: deploy_host_key_unconfirmed (a person must confirm the SFTP host key first), deploy_host_key_mismatch, deploy_tls_untrusted, deploy_auth_failed, deploy_too_many_connections (the server refuses another connection; see set_deploy_target_connections), deploy_base_path_missing, deploy_unreachable, deploy_read_denied, deploy_write_denied, deploy_folder_denied, deploy_rename_denied, deploy_time_denied, deploy_delete_denied (the server refused that step; tell the person, the hoster must allow it), deploy_target_loopback, deploy_target_metadata, deploy_target_link_local, deploy_target_blocked (reserved ranges) (never allowed, the code names the reason; nobody can open it), deploy_target_unresolvable (the host name does not resolve, usually a typo; ask the person to check the host), deploy_target_own_server (an address of the Todolino server itself; only its operator can open it with DEPLOY_ALLOW_OWN_SERVER=true), deploy_transport_unavailable, deploy_failed. The answer also carries read, write, delete, step (login, read, write or delete) and timeKept. Writes a small probe file and removes it again.",
             properties: ["targetID": Schema.uuid("Deploy target id from list_deploy_targets.")], required: ["targetID"]),
        Tool(name: "set_deploy_target_connections", scope: "projects:write",
             description: "Set how many connections Todolino opens at the same time to an FTP or FTPS deploy target (needs manage rights on the project), for hosters that refuse more (code deploy_too_many_connections). maxConnections 1 to 32; leave it out to remove the limit. Nothing else of the target changes; read it in list_deploy_targets.",
             properties: ["targetID": Schema.uuid("Deploy target id from list_deploy_targets."),
                          "maxConnections": Schema.integer("Most connections at the same time, 1 to 32; absent = no limit.", min: 1)],
             required: ["targetID"]),
        Tool(name: "compare_deploy_target", scope: "projects:read",
             description: "Read-only compare of a deploy target with a repo state. Without files the server reads the repository from GitHub (the one a person mapped to the project, read only): ref = branch or commit, default the default branch; the answer then has source: {repository, ref, commit, defaultBranch, onDefaultBranch}. Alternative without GitHub App or for a local state: send files as manifest (path, size, sha256 of every repo file, paths relative to the repo root). The server applies the target's rules (includes, excludes, default excludes, path mappings), lists the server and downloads only files whose status depends on the content. Answer {ok, code?, summary: {same, new, changed, serverOnly, unverified}, files: [{path, serverPath, status, repoSize?, serverSize?}]}; status same | new (only in the repo) | changed | serverOnly | unverified (too large to download). held (secret_name, blocked_path, secret_content) marks a file that is never uploaded: leave it out of plan_deploy; secret_content is only known with the repo state from GitHub. Text files up to 2 MB compare without CRLF/LF differences. Never uploads or deletes anything. GitHub codes: deploy_github_not_configured (then send files), deploy_github_config_invalid, deploy_github_repository_not_allowed, deploy_github_repository_required (name one with repository), deploy_github_branch_missing, deploy_github_commit_missing, deploy_github_commit_foreign (on no branch of this repository), deploy_github_ref_invalid, deploy_github_repository_too_large, and the access codes of open_server_changes_pr.",
             properties: [
                "targetID": Schema.uuid("Deploy target id from list_deploy_targets."),
                "files": .object(["type": .string("array"), "maxItems": .number(Double(DeployLimits.maxManifest)),
                                  "description": .string("Optional repo manifest instead of GitHub: every file of the repo state to compare, as {path, size, sha256}. Paths relative, '/'-separated, without '..'."),
                                  "items": .object(["type": .string("object"), "additionalProperties": .bool(false), "required": .strings(["path", "size", "sha256"]),
                                                    "properties": .object([
                                                        "path": Schema.string("Repo-relative path.", maxLength: DeployLimits.maxRepoPath),
                                                        "size": Schema.integer("Size in bytes.", min: 0),
                                                        "sha256": Schema.string("SHA-256 of the file content, 64 hex characters.", maxLength: 64),
                                                    ])])]),
                "ref": Schema.string("Only without files: branch or commit id to compare with (default: the default branch).", maxLength: DeployGitLimits.maxRefName),
                "repository": Schema.string("Only without files: owner/repo, needed when several are allowed for the project.", maxLength: 140),
             ], required: ["targetID"]),
        Tool(name: "pull_server_changes", scope: "projects:read",
             description: "Pull the changes someone made directly on the server of a deploy target, read only (needs edit rights on the project). Without files the repo state is read from GitHub at baseCommit (use source.commit of compare_deploy_target; default: head of the default branch), the answer names baseCommit and repository, and changed files keep the line endings of the repository. Alternatively send the manifest of your repo state like compare_deploy_target (path, size, sha256 per file; optional eol per file: lf (default), crlf or keep = the line endings the file has in your repo). Answer {ok, code?, branch, commitMessage, startCommits, summary: {changed, serverOnly, onlyInRepo, same, withheld, unverified}, files: [{path, serverPath, status: changed|serverOnly, eol, encoding: utf-8|base64, content, size, sha256}], findings: [{path, serverPath, reason}], findingsTotal, remaining: [repo paths]}. Content comes with the line endings of the repo. Files that look like secrets (.env, *.pem, keys, config files with passwords), live in .git/.github, match the target's exclude rules or are too large are NEVER delivered, only named in findings (reasons secret_name, blocked_path, secret_content, excluded, too_large, unreadable). The answer is limited to maxBytes (default 256 kB, at most 16 MB; one file is always delivered); `remaining` lists the repo paths not yet delivered: call again with paths = remaining. To make the branch: never start at the head of the default branch, start at the common base (git merge-base) of your state and the startCommits (last uploaded to the target; of all pages together), so that commits which were never uploaded are not set back: git switch -c <branch> <start>, write every file at its path (base64 content decoded), commit with commitMessage (group by purpose and improve the message; the author is the person who changed the server) or save the answer as JSON and run scripts/deploy-pull-apply.py REPO < answer.json. This tool writes nothing to GitHub and nothing to the server; if the server has a GitHub App configured, open_server_changes_pr opens the pull request itself.",
             properties: [
                "targetID": Schema.uuid("Deploy target id from list_deploy_targets."),
                "files": .object(["type": .string("array"), "maxItems": .number(Double(DeployLimits.maxManifest)),
                                  "description": .string("Optional repo manifest instead of GitHub: every file of the repo state to compare with, as {path, size, sha256, eol?}. Paths relative, '/'-separated, without '..'."),
                                  "items": .object(["type": .string("object"), "additionalProperties": .bool(false), "required": .strings(["path", "size", "sha256"]),
                                                    "properties": .object([
                                                        "path": Schema.string("Repo-relative path.", maxLength: DeployLimits.maxRepoPath),
                                                        "size": Schema.integer("Size in bytes.", min: 0),
                                                        "sha256": Schema.string("SHA-256 of the file content, 64 hex characters.", maxLength: 64),
                                                        "eol": Schema.string("Line endings in the repo: lf (default), crlf or keep.", maxLength: 4),
                                                    ])])]),
                "blocks": Self.deployBlocks,
                "paths": .object(["type": .string("array"), "maxItems": .number(Double(DeployPullLimits.maxSelection)),
                                  "description": .string("Only these repo paths (for example the `remaining` of the last answer)."),
                                  "items": .object(["type": .string("string"), "maxLength": .number(Double(DeployLimits.maxRepoPath))])]),
                "maxBytes": Schema.integer("Budget of the answer in bytes of delivered content, 1 to 16777216 (default 262144).", min: 1),
                "eol": Schema.string("Line endings for files that are not in the repo state: lf (default) or keep.", maxLength: 4),
                "baseCommit": Schema.string("Only without files: full commit id the answer is based on (default: head of the default branch).", maxLength: 64),
                "repository": Schema.string("Only without files: owner/repo, needed when several are allowed for the project.", maxLength: 140),
             ], required: ["targetID"]),
        Tool(name: "open_server_changes_pr", scope: "projects:write",
             description: "Let Todolino open a pull request with the changes made directly on the server of a deploy target (needs edit rights on the project; the server is only read). The files are the same as pull_server_changes delivers (same secret protection); except pipeline definitions (Jenkinsfile, .circleci/ …); at most 500 per run, the rest is in remaining. They become one commit on a NEW branch server/<ziel>-JJJJ-MM-TT on top of the state last uploaded for these files (never the head of the default branch when an upload is known, so newer changes there are not undone; the answer names that commit as baseCommit) and a pull request to the default branch, written through the GitHub App of the operator, into a repository a person mapped to the project in the PWA (or the operator allowed). GitHub rights and project rights of that person are checked on every call. Never main or any ref outside server/ (deploy_branch_forbidden), no existing branch is moved (a taken name gets -2, -3 …), nothing is merged. The baseCommit you send only names the compared state: without files the repo state is read from GitHub there (use source.commit of compare_deploy_target; default: head of the default branch). Alternatively send the manifest of the repo state at baseCommit, then baseCommit is required. baseCommit must be a commit of the default branch. Answer {ok, code?, repository, branch, baseBranch, baseCommit, commit, pullRequest: {number, url}, summary, files: [{path, serverPath, status, size, sha256}], findings, findingsTotal, remaining, remainingTotal}. Codes: deploy_github_not_configured (switched off: use pull_server_changes and make the branch yourself), deploy_github_config_invalid, deploy_github_repository_not_allowed, deploy_github_repository_required, deploy_github_repository_public (only private repositories), deploy_github_assignment_revoked (the person who mapped the repository can no longer manage the project), deploy_github_installation_removed, deploy_github_installation_suspended, deploy_github_repository_removed (no longer selected in the installation), deploy_github_repository_changed, deploy_github_repository_access_lost (a person has to map it again in the PWA), deploy_github_base_unknown, deploy_pull_nothing, deploy_github_auth_failed, deploy_github_forbidden, deploy_github_not_found, deploy_github_unavailable, deploy_github_failed, deploy_github_branch_exists, deploy_github_pr_failed (branch and commit exist), deploy_pull_already_open (exactly this server state is already in the open pull request named in pullRequest; compare_deploy_target marks such files with pullRequest), and the codes of test_deploy_target.",
             properties: [
                "targetID": Schema.uuid("Deploy target id from list_deploy_targets."),
                "files": .object(["type": .string("array"), "maxItems": .number(Double(DeployLimits.maxManifest)),
                                  "description": .string("Optional manifest of the repo state at baseCommit instead of GitHub, every file as {path, size, sha256, eol?}. Paths relative, '/'-separated, without '..'."),
                                  "items": .object(["type": .string("object"), "additionalProperties": .bool(false), "required": .strings(["path", "size", "sha256"]),
                                                    "properties": .object([
                                                        "path": Schema.string("Repo-relative path.", maxLength: DeployLimits.maxRepoPath),
                                                        "size": Schema.integer("Size in bytes.", min: 0),
                                                        "sha256": Schema.string("SHA-256 of the file content, 64 hex characters.", maxLength: 64),
                                                        "eol": Schema.string("Line endings in the repo: lf (default), crlf or keep.", maxLength: 4),
                                                    ])])]),
                "baseCommit": Schema.string("Full commit id of the default branch you compared; required with files (the state they describe). The new branch starts at the last uploaded state.", maxLength: 64),
                "blocks": Self.deployBlocks,
                "paths": .object(["type": .string("array"), "maxItems": .number(Double(DeployPullLimits.maxSelection)),
                                  "description": .string("Only these repo paths (for example the `remaining` of the last answer)."),
                                  "items": .object(["type": .string("string"), "maxLength": .number(Double(DeployLimits.maxRepoPath))])]),
                "maxBytes": Schema.integer("Budget of delivered content in bytes, 1 to 16777216 (default 4194304).", min: 1),
                "eol": Schema.string("Line endings for files that are not in the repo state: lf (default) or keep.", maxLength: 4),
                "branch": Schema.string("Own branch name server/<a-z, 0-9, -> (default server/<ziel>-JJJJ-MM-TT).", maxLength: GitHubBranch.maxName),
                "repository": Schema.string("owner/repo, only needed when several are allowed for the project.", maxLength: 140),
             ], required: ["targetID"]),
        Tool(name: "plan_deploy", scope: "projects:write",
             description: "Plan an upload of a repo state to a deploy target, test or prod (needs edit rights on the project; the server is only read). Without files the server takes the state from GitHub: ref = branch or commit (default: the default branch; use source.commit of compare_deploy_target to upload exactly what you compared), it fetches only the files it uploads and the plan names that commit as ref. Alternatively send the manifest of your state (path, size, sha256 of every file); for the files to upload also content (base64). First call with files and without content: answer {ok: false, code: deploy_plan_content_missing, missing: [repo paths]}; call again with content for those. Answer {ok, code?, missing?, plan?: {id, state: planned, files: [{path, serverPath, action, reason, oldSize?, newSize?}], blockers: [{path, serverPath, reason, overridable}], blocked, overridable, summary: {upload, delete, unchanged, serverOnly, blocked, skipped}, findings, expiresAt}}. A plan writes nothing. It is locked (blockers) when the server holds changes Todolino did not make: pull them first (pull_server_changes), merge, plan again. Only a person can override a lock. Excluded files and files named like secrets are never uploaded; nothing is deleted. At most 5000 files, 8 MB per file, 16 MB per plan (MCP request body limit applies); a run works in passes of at most 500 files and removes folders it emptied; A run on a production target (stage prod) is only started by a person who confirms production in the app; plain FTP production targets are refused (deploy_prod_unencrypted). A plan expires after 24 hours. One proposal per target: a new plan supersedes the older plans of the same target that are only planned (state superseded with supersededBy); a requested one stays until the next request_deploy.",
             properties: [
                "targetID": Schema.uuid("Deploy target id from list_deploy_targets."),
                "files": .object(["type": .string("array"), "maxItems": .number(Double(DeployLimits.maxManifest)),
                                  "description": .string("Optional manifest of the repo state to upload instead of GitHub, every file as {path, size, sha256, content?}. Paths relative, '/'-separated, without '..'."),
                                  "items": .object(["type": .string("object"), "additionalProperties": .bool(false), "required": .strings(["path", "size", "sha256"]),
                                                    "properties": .object([
                                                        "path": Schema.string("Repo-relative path.", maxLength: DeployLimits.maxRepoPath),
                                                        "size": Schema.integer("Size in bytes.", min: 0),
                                                        "sha256": Schema.string("SHA-256 of the file content, 64 hex characters.", maxLength: 64),
                                                        "content": Schema.string("Base64 of the file; only for files the plan uploads.", maxLength: DeployUploadLimits.maxFile / 3 * 4 + 4),
                                                    ])])]),
                "ref": Schema.string("Without files: branch or commit id to upload. With files: which state this is, for example the commit id.", maxLength: DeployGitLimits.maxRefName),
                "repository": Schema.string("Only without files: owner/repo, needed when several are allowed for the project.", maxLength: 140),
                "note": Schema.string("Short note for the person who decides.", maxLength: DeployUploadLimits.maxNote),
                "taskIDs": .object(["type": .string("array"), "maxItems": .number(Double(DeployUploadLimits.maxTaskIDs)),
                                    "description": .string("Cards of the target's project that this upload belongs to."),
                                    "items": .object(["type": .string("string"), "maxLength": .number(36)])]),
             ], required: ["targetID"]),
        Tool(name: "request_deploy", scope: "projects:write",
             description: "Ask a person to approve a plan (needs edit rights). The request appears in the PWA at the deploy target; only a signed-in person with edit rights (role Bearbeiten) approves and starts it, there is no tool that uploads. One proposal per target: the request supersedes every older open plan (planned or requested) of the same target (state superseded with supersededBy); you need not withdraw it yourself. Answer: the plan with state requested and replaced (ids of the plans it superseded). Then ask_question or request_review on the card if the person should hear about it, and read the outcome with get_deploy. Errors: deploy_plan_superseded (a newer plan or request replaced this plan), deploy_plan_decided, deploy_plan_expired.",
             properties: ["planID": Schema.uuid("Plan id from plan_deploy."), "note": Schema.string("Short note for the person who decides.", maxLength: DeployUploadLimits.maxNote)],
             required: ["planID"]),
        Tool(name: "get_deploy", scope: "projects:read",
             description: "One plan or run with its state (planned | requested | rejected | expired | superseded | running | succeeded | failed; superseded names supersededBy), files, blockers (a server_changed blocker names pullRequest {number, url} when exactly that server state already sits in an open pull request: merge it, then plan again instead of pulling once more), written files, code and canRollback (pass planID), or the latest 50 of a target (pass targetID): {items: [...]}. Never host, user, path of the base directory or credentials.",
             properties: ["planID": Schema.uuid("Plan id."), "targetID": Schema.uuid("Deploy target id, to list its plans.")]),
        Tool(name: "plan_deploy_rollback", scope: "projects:write",
             description: "Plan the way back of the latest run of a target (needs edit rights): files the run overwrote come back from the backup, files it created are removed. Like every plan it writes nothing; request it with request_deploy, a person approves. Answer {ok, code?, plan?}. Errors: deploy_rollback_not_latest, deploy_rollback_nothing_written (the run wrote nothing), deploy_backup_missing (backups of the last 5 runs are kept), deploy_plan_stale (the target was changed), deploy_target_busy, deploy_planning_busy (try again later).",
             properties: ["planID": Schema.uuid("The run to undo (canRollback true).")], required: ["planID"]),
    ]

    func callDeploy(_ name: String, _ a: JSONValue, user: User, grant: OAuthGrant, db: any Database, app: Application) async throws -> JSONValue {
        let service = DeployService(app: app, user: user)
        switch name {
        case "list_deploy_targets":
            let projectID = try uuid(a["projectID"])
            _ = try await project(projectID, user: user, grant: grant, db: db)
            let targets = try await service.list(projectID: projectID).map(DeployTargetSummary.init)
            return try .encoded(["targets": targets])
        case "test_deploy_target":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            let r = try await service.test(try t.requireID(), forPerson: false)
            var out: [String: JSONValue] = ["ok": .bool(r.ok)]
            if let code = r.code { out["code"] = .string(code) }
            if let files = r.files { out["files"] = .number(Double(files)) }
            return .object(out)
        case "set_deploy_target_connections":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            let value = a["maxConnections"].isNull ? nil : try Self.deployRequest(DeployConnectionLimitRequest.self, a).maxConnections
            return try .encoded(DeployTargetSummary(try await service.setMaxConnections(try t.requireID(), value)))
        case "compare_deploy_target":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            return try .encoded(try await service.compare(try t.requireID(), request: try Self.deployRequest(DeployCompareRequest.self, a)))
        case "pull_server_changes":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            let request = try Self.deployRequest(DeployPullRequest.self, a)
            return try .encoded(try await service.pull(try t.requireID(), request: request, defaultBytes: DeployPullLimits.defaultBytesMCP))
        case "open_server_changes_pr":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            return try .encoded(try await service.openPullRequest(try t.requireID(), request: try Self.deployRequest(DeployPublishRequest.self, a)))
        case "plan_deploy":
            let t = try await deployTarget(a, service: service, user: user, grant: grant, db: db)
            let request = try Self.deployRequest(DeployPlanRequest.self, a)
            return try .encoded(try await uploads(user: user, grant: grant, app: app).createPlan(targetID: try t.requireID(), request))
        case "request_deploy":
            let planID = try await deployPlan(a["planID"], role: .edit, user: user, grant: grant, db: db)
            return try .encoded(try await uploads(user: user, grant: grant, app: app).request(planID: planID, note: a["note"].string))
        case "get_deploy":
            let service = try await uploads(user: user, grant: grant, app: app)
            if !a["planID"].isNull {
                return try .encoded(try await service.get(try await deployPlan(a["planID"], role: .read, user: user, grant: grant, db: db)))
            }
            let t = try await deployTarget(a, service: DeployService(app: app, user: user), user: user, grant: grant, db: db, role: .read)
            return try .encoded(DeployPlansResponse(items: try await service.list(targetID: try t.requireID())))
        case "plan_deploy_rollback":
            let planID = try await deployPlan(a["planID"], role: .edit, user: user, grant: grant, db: db)
            return try .encoded(try await uploads(user: user, grant: grant, app: app).rollback(planID: planID))
        default:
            throw Abort(.badRequest, reason: "invalid_arguments")
        }
    }

    /// The upload service with the name of this connection, so the person sees who planned and asked.
    private func uploads(user: User, grant: OAuthGrant, app: Application) async throws -> DeployUploadService {
        let client = try await OAuthClient.find(grant.clientID, on: app.db)?.name
        return DeployUploadService(app: app, user: user, label: ConnectionNames.display(grant, clientName: client))
    }

    /// A plan is only reachable through a target whose project is in the grant.
    private func deployPlan(_ value: JSONValue, role: ProjectRole, user: User, grant: OAuthGrant, db: any Database) async throws -> UUID {
        let id = try uuid(value)
        guard let plan = try await DeployPlan.find(id, on: db), let t = try await DeployTarget.find(plan.targetID, on: db) else { throw Abort(.notFound) }
        _ = try await project(t.projectID, user: user, grant: grant, db: db, role: role)
        return id
    }

    /// The arguments without `targetID` as the request body of the REST route.
    private static func deployRequest<T: Decodable>(_ type: T.Type, _ a: JSONValue) throws -> T {
        var object: [String: JSONValue] = [:]
        if case .object(let o) = a { object = o }
        object["targetID"] = nil
        do { return try JSONDecoder().decode(T.self, from: JSONEncoder().encode(JSONValue.object(object))) }
        catch { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
    }

    /// The target's project must be in the grant and the person needs edit rights there; otherwise 404 like everywhere.
    private func deployTarget(_ a: JSONValue, service: DeployService, user: User, grant: OAuthGrant, db: any Database,
                              role: ProjectRole = .edit) async throws -> DeployTarget {
        guard let t = try await DeployTarget.find(try uuid(a["targetID"]), on: db) else { throw Abort(.notFound) }
        _ = try await project(t.projectID, user: user, grant: grant, db: db, role: role)
        return t
    }
}
