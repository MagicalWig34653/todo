import Fluent
import Foundation
import Vapor

// ADR 0042, contracts/deploy.yaml 1.2.0: the files a pull delivers become one commit on a NEW branch `server/*` and a pull request,
// written through the GitHub App (GitHubApp.swift). The server of the target is only read.

enum DeployPublishLimits {
    /// Files in one commit; bounds the tree reads and the work of one run.
    static let maxFiles = 500
    /// Binary files need one API call each (GitHub limits creating requests); the rest waits for the next run.
    static let maxBinaries = 50
    static let maxBranchSuffix = 20
    /// GitHub refuses pull request bodies above 65536 characters.
    static let maxBody = 60_000
}

struct DeployPublishRequest: Decodable {
    /// Manifest of the caller; without it the repository is read from GitHub at `baseCommit`.
    var files: [DeployManifestEntry]?
    /// Commit of the default branch the caller's repository state comes from (default: the head). The new branch starts at the last
    /// uploaded state of the files when that is older, so nothing that was never uploaded is set back. Needed with `files`.
    var baseCommit: String?
    var paths: [String]?
    var maxBytes: Int?
    var eol: String?
    /// Own branch name below `server/` (default: `server/<ziel>-JJJJ-MM-TT`).
    var branch: String?
    /// `owner/repo`, needed only when the operator allows several for the project.
    var repository: String?
    /// Single sections of changed files, see `DeployPullRequest.blocks`; only without `files`.
    var blocks: [DeployPartialUpload]?
}

struct DeployPublishFile: Content, Equatable { let path: String; let serverPath: String; let status: String; let size: Int; let sha256: String }
struct DeployPullRequestRef: Content, Equatable { let number: Int; let url: String }

struct DeployPublishResult: Content {
    var ok = false
    var code: String?
    var repository: String?
    var branch: String?
    var baseBranch: String?
    var baseCommit: String?
    var commit: String?
    var pullRequest: DeployPullRequestRef?
    var summary: DeployPullSummary?
    var files: [DeployPublishFile]?
    var findings: [DeployPullFinding]?
    var findingsTotal: Int?
    var remaining: [String]?
    var remainingTotal: Int?
}

/// Files that tell a build system what to run. The pushed branch may start a pipeline before anybody looked at it, so the write
/// path never carries such a file (`.github` and `.gitlab*` are already refused by the pull). Build scripts of the project itself
/// cannot be told apart: CI on `server/**` must not get secrets (docs/GITHUB-APP-EINRICHTUNG.md).
enum DeployPipelinePath {
    private static let directories: Set<String> = [".circleci", ".forgejo", ".gitea", ".woodpecker", ".buildkite", ".semaphore"]
    private static let names: Set<String> = ["jenkinsfile", ".woodpecker.yml", ".woodpecker.yaml", "azure-pipelines.yml", "azure-pipelines.yaml",
                                             "bitbucket-pipelines.yml", ".travis.yml", ".drone.yml", ".cirrus.yml", "appveyor.yml", ".appveyor.yml",
                                             "cloudbuild.yml", "cloudbuild.yaml"]
    static func matches(_ path: String) -> Bool {
        let parts = path.lowercased().split(separator: "/").map(String.init)
        return parts.contains { directories.contains($0) } || names.contains(parts.last ?? "")
    }
}

extension DeployService {
    /// `@name` would notify people, `#1` and `GH-1` would link or close issues: a zero width space takes that away. File names come
    /// from the server of the target and are not trusted.
    private static func quiet(_ text: String) -> String {
        text.replacingOccurrences(of: "@", with: "@\u{200B}").replacingOccurrences(of: "#", with: "#\u{200B}")
            .replacingOccurrences(of: "(?i)gh-(?=[0-9])", with: "$0\u{200B}", options: .regularExpression)
    }

    /// The commit message as an indented code block, so that nothing in a file name is read as Markdown.
    private static func pullRequestBody(_ message: String, remaining: Int) -> String {
        var body = "", cut = false
        for line in message.split(separator: "\n", omittingEmptySubsequences: false) {
            if body.utf8.count + line.utf8.count > DeployPublishLimits.maxBody { cut = true; break }
            body += "    \(line)\n"
        }
        if cut { body += "    … gekürzt, alle Dateien stehen im Commit.\n" }
        if remaining > 0 { body += "\n\(remaining) weitere Dateien passten nicht in diesen Lauf (Feld `remaining`); sie folgen mit dem nächsten.\n" }
        return body + "\nErstellt von Todolino über die GitHub-App.\n"
    }

    /// Splits the delivered files into tree changes against the base commit. Left out: files that are already like that in the base
    /// (nothing to commit), pipeline definitions and paths where the repository has a symlink, a submodule or a directory/file
    /// clash (`blocked_path`). Repository names are matched byte by byte, as git does (Swift strings treat NFC and NFD as equal).
    private static func changes(_ outcome: inout DeployPullOutcome, root: String, client: GitHubRepoClient) async throws -> [GitHubTreeChange] {
        var cache: [String: [Data: GitHubTreeEntry]] = [:]
        func entries(_ sha: String) async throws -> [Data: GitHubTreeEntry] {
            if let known = cache[sha] { return known }
            let list = Dictionary(try await client.entries(ofTree: sha).map { (Data($0.path.utf8), $0) }, uniquingKeysWith: { a, _ in a })
            cache[sha] = list
            return list
        }
        var kept: [DeployPullFile] = [], changes: [GitHubTreeChange] = [], overflow: [String] = [], binaries = 0
        files: for file in outcome.files {
            func blocked() {
                outcome.summary.withheld += 1
                outcome.findings.append(DeployPullFinding(path: file.path, serverPath: file.serverPath, reason: "blocked_path"))
            }
            // Second line of defence in front of the write: the pull already refuses these.
            guard DeployPath.isSafeRelative(file.path, allowEmpty: false), DeploySecretGuard.pathReason(file.path) == nil,
                  !DeployPipelinePath.matches(file.path),
                  let data = file.encoding == "base64" ? Data(base64Encoded: file.content) : Data(file.content.utf8) else { blocked(); continue }
            var tree = root, existing: GitHubTreeEntry?
            let parts = file.path.split(separator: "/").map(String.init)
            for (index, part) in parts.enumerated() {
                guard let entry = try await entries(tree)[Data(part.utf8)] else { break }
                if index < parts.count - 1 {
                    guard entry.type == "tree" else { blocked(); continue files }
                    tree = entry.sha
                } else {
                    guard entry.type == "blob", entry.mode == "100644" || entry.mode == "100755" else { blocked(); continue files }
                    existing = entry
                }
            }
            if existing?.sha == GitHubRepoClient.blobID(data) { continue }
            if kept.count == DeployPublishLimits.maxFiles { overflow.append(file.path); continue }
            var change = GitHubTreeChange(path: file.path, mode: existing?.mode ?? "100644")
            if file.encoding == "utf-8" {
                change.content = file.content
            } else {
                if binaries == DeployPublishLimits.maxBinaries { overflow.append(file.path); continue }
                binaries += 1
                change.sha = GitHubRepoClient.blobID(data)   // created right before the tree, see `openPullRequest`
            }
            kept.append(file)
            changes.append(change)
        }
        outcome.files = kept
        outcome.remainingTotal += overflow.count
        outcome.remaining = Array((overflow + outcome.remaining).prefix(DeployPullLimits.maxSelection))
        return changes
    }

    /// The uploaded commits that count for these files (`serverPaths` nil = all files).
    static func uploadedRefs(_ uploaded: (byPath: [String: String], latest: String?), serverPaths: Set<String>?) -> Set<String> {
        guard let serverPaths else { return Set(uploaded.byPath.values).union(uploaded.latest.map { [$0] } ?? []) }
        return Set(serverPaths.compactMap { uploaded.byPath[$0] ?? uploaded.latest })
    }

    /// Card E5A5DEC2: where the pull request starts. Never newer than what was uploaded: a server file that is merely older than
    /// `main` would otherwise set the newer changes of `main` back. `upload` = the upload commit that decided it.
    private func pullStart(wanted: String, uploaded: (byPath: [String: String], latest: String?), serverPaths: Set<String>?,
                           branch: String, client: GitHubRepoClient) async throws -> (base: String, upload: String?) {
        let refs = Self.uploadedRefs(uploaded, serverPaths: serverPaths)
        var base = wanted, upload: String?
        for ref in refs.sorted() where ref != base {
            // An upload from another branch or repository says nothing about this default branch.
            guard try await client.branch(branch, contains: ref) else { continue }
            let older = try await client.mergeBase(ref, base)
            if older != base { base = older; upload = older }
        }
        return (base, upload)
    }

    func openPullRequest(_ id: UUID, request: DeployPublishRequest) async throws -> DeployPublishResult {
        let t = try await target(id, role: .edit)
        if let branch = request.branch, !GitHubBranch.isAllowed(branch) { throw Abort(.badRequest, reason: "deploy_branch_forbidden") }
        let wantedBase = request.baseCommit?.lowercased()
        guard wantedBase.map(GitHubRepoClient.isObjectID) ?? (request.files == nil) else { throw Abort(.badRequest, reason: "deploy_pull_invalid") }
        let manifest = try request.files.map(Self.validManifest)
        let options = try Self.validPull(DeployPullRequest(files: [], paths: request.paths, maxBytes: request.maxBytes, eol: request.eol),
                                         defaultBytes: DeployPullLimits.defaultBytesREST)
        let rules = try DeployRulesDTO.decode(t.rules).rules()

        let sections = try Self.validBlocks(request.blocks, rules: rules, selection: options.selection, hasManifest: manifest != nil)

        func refused(_ code: String) -> DeployPublishResult { DeployPublishResult(code: failure(t, code, "pull-request")) }
        let config: GitHubAppConfig
        let route: DeployGitHubRoute
        do {
            config = try githubConfig()
            route = try githubRoute(try await githubRoutes(t.projectID, config: config), wanted: request.repository)
        } catch let e as GitHubError { return refused(e.code) }
        let repository = route.repository
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else { return refused("deploy_host_key_unconfirmed") }

        var result = DeployPublishResult(repository: repository)
        do {
            let (client, remote) = try await githubOpen(route, config: config, projectID: t.projectID, readOnly: false)
            // In a public repository whatever the secret heuristic misses would be published at once.
            guard remote.isPrivate else { return refused("deploy_github_repository_public") }
            let baseBranch = remote.defaultBranch
            let compared: String
            if let wantedBase {
                guard try await client.branch(baseBranch, contains: wantedBase) else { return refused("deploy_github_base_unknown") }
                compared = wantedBase
            } else {
                guard let head = try await client.head(ofBranch: baseBranch) else { return refused("deploy_github_branch_missing") }
                compared = head
            }
            let uploaded = try await DeployUploadService(app: app, user: user).uploadedCommits(id, endpoint: DeployUploadService.endpointDigest(t))
            let chosen = sections.selection.map { Set($0.compactMap { rules.serverPath(forRepo: $0) }) }
            let start = try await pullStart(wanted: compared, uploaded: uploaded, serverPaths: chosen, branch: baseBranch, client: client)
            let base = start.base
            let rootTree = try await client.tree(ofCommit: base)
            let fromGitHub = manifest == nil
            var repo: [String: DeployManifestEntry] = if let manifest { manifest } else { try await client.files(ofTree: rootTree) }
            // Sections address the files of the compared commit, not those of the start.
            if fromGitHub, !sections.blocks.isEmpty, compared != base {
                let then = try await client.files(ofTree: try await client.tree(ofCommit: compared))
                for serverPath in sections.blocks.keys {
                    if let path = rules.repoPath(forServer: serverPath) { repo[path] = then[path] }
                }
            }

            let conn = try connection(t, address: try await connectAddress(t))
            let listed = try await app.deployTransport.list(conn)
            var outcome = try await Self.pull(repo: repo, server: listed, rules: rules, selection: sections.selection, maxBytes: options.maxBytes,
                                              defaultEOL: options.eol, repoEOL: fromGitHub ? Self.lineEndings(of: client) : nil,
                                              blocks: sections.blocks, repoBytes: fromGitHub ? Self.blobBytes(of: client) : nil) { paths in
                try await app.deployTransport.read(conn, paths: paths)
            }
            let changes = try await Self.changes(&outcome, root: rootTree, client: client)
            result.summary = outcome.summary
            result.findings = outcome.findings
            result.findingsTotal = outcome.findings.count + outcome.droppedFindings
            result.remaining = outcome.remaining
            result.remainingTotal = outcome.remainingTotal
            guard !changes.isEmpty else { result.code = failure(t, "deploy_pull_nothing", "pull-request"); return result }
            // Card D784060E (abnahme R2): the same server state in a pull request that is still open is not pulled twice.
            if let open = try await openPullHolding(id, files: outcome.files, repository: repository, client: client) {
                result.pullRequest = open
                result.code = failure(t, "deploy_pull_already_open", "pull-request")
                return result
            }

            for (file, change) in zip(outcome.files, changes) where change.sha != nil {
                guard let data = Data(base64Encoded: file.content), try await client.createBlob(data) == change.sha else {
                    throw GitHubError(code: "deploy_github_failed", operation: "blob")
                }
            }
            let tree = try await client.createTree(base: rootTree, changes: changes)
            let unrecorded = outcome.files.filter { $0.status == "changed" && uploaded.byPath[$0.serverPath] == nil }.map(\.path)
            let message = Self.quiet(Self.commitMessage(target: t.name, outcome: outcome, uploaded: start.upload, unrecorded: unrecorded))
            let commit = try await client.createCommit(message: message, tree: tree, parent: base)
            let wanted = request.branch ?? Self.branchName(target: t.name)
            var branch: String?
            for n in 1...DeployPublishLimits.maxBranchSuffix {
                let suffix = n == 1 ? "" : "-\(n)"
                let name = String(wanted.prefix(GitHubBranch.maxName - suffix.count)) + suffix
                if try await client.createBranch(name, commit: commit) { branch = name; break }
            }
            guard let branch else { result.code = failure(t, "deploy_github_branch_exists", "pull-request"); return result }
            result.branch = branch
            result.baseBranch = baseBranch
            result.baseCommit = base
            result.commit = commit
            result.files = outcome.files.map { DeployPublishFile(path: $0.path, serverPath: $0.serverPath, status: $0.status, size: $0.size, sha256: $0.sha256) }
            do {
                let title = String(message.prefix { $0 != "\n" }.prefix(200))
                let pull = try await client.createPullRequest(head: branch, base: baseBranch, title: title,
                                                              body: Self.pullRequestBody(message, remaining: outcome.remainingTotal))
                result.pullRequest = DeployPullRequestRef(number: pull.number, url: pull.url)
            } catch let e as GitHubError {
                // The branch with the commit exists; the person can open the pull request by hand.
                logGitHub(t, e)
                result.code = failure(t, "deploy_github_pr_failed", "pull-request")
                return result
            }
            result.ok = true
            if let pull = result.pullRequest {
                try await rememberPulled(id, files: outcome.files, listed: listed, repository: repository, branch: branch, pull: pull)
            }
            app.logger.info("deploy pull request ok", metadata: ["target": .string(id.uuidString), "repository": .string(repository), "branch": .string(branch),
                                                                 "number": .stringConvertible(result.pullRequest?.number ?? 0),
                                                                 "files": .stringConvertible(outcome.files.count)])
            return result
        } catch let e as GitHubError {
            logGitHub(t, e)
            return refused(e.code)
        } catch let e as DeployTransportError {
            return refused(e.code)
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) || DeployPartialUpload.codes.contains(e.reason) {
            return refused(e.reason)
        }
    }
}

extension DeployController {
    @Sendable func pullRequest(_ req: Request) async throws -> DeployPublishResult {
        let s = DeployService(app: req.application, user: try await req.requireUser())
        let body: DeployPublishRequest
        do { body = try req.content.decode(DeployPublishRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
        guard let id = req.parameters.get("targetID", as: UUID.self) else { throw Abort(.notFound) }
        return try await s.openPullRequest(id, request: body)
    }
}
