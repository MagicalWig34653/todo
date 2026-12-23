import Foundation
import Vapor

// ADR 0041, contracts/deploy.yaml 1.1.0: pulling server changes. Read only on the server; the answer carries the files, the
// branch name and a commit message. With this route branch and commit are made by the person or the agent in their own checkout
// (scripts/deploy-pull-apply.py); the pull request through the GitHub App is DeployPublish.swift (ADR 0042).

enum DeployPullLimits {
    /// Per file delivered in one answer; larger files are named as findings (`too_large`).
    static let maxFile = 8 * 1024 * 1024
    static let maxBytesCeiling = 16 * 1024 * 1024
    static let defaultBytesREST = 4 * 1024 * 1024
    static let defaultBytesMCP = 256 * 1024
    static let maxSelection = 5_000
    static let maxFindings = 500
    /// Repo read from GitHub: per answer so many files and so many bytes of repository files (loaded to learn their line endings).
    static let maxGitHubFiles = 500
    static let maxGitHubBytes = 64 * 1024 * 1024
}

struct DeployPullRequest: Decodable {
    /// Manifest of the caller; without it the repository is read from GitHub.
    var files: [DeployManifestEntry]?
    var paths: [String]?
    var maxBytes: Int?
    var eol: String?
    /// Only without `files`: the commit the answer is based on (default: head of the default branch).
    var baseCommit: String?
    var repository: String?
    /// Single sections (card 491F9845): only these parts of these files; line ranges of the snapshots of `POST .../diff`.
    var blocks: [DeployPartialUpload]?
}

struct DeployPullFile: Content, Equatable {
    /// Repo path.
    let path: String
    /// Path relative to the base path of the target.
    let serverPath: String
    /// `changed` | `serverOnly`
    let status: String
    /// Line ending policy applied: `lf` | `crlf` | `keep`, or `binary` (bytes untouched).
    let eol: String
    /// `utf-8` (content is text) | `base64`
    let encoding: String
    let content: String
    let size: Int
    let sha256: String
}

struct DeployPullFinding: Content, Equatable {
    let path: String
    let serverPath: String
    /// `secret_name` | `blocked_path` | `secret_content` | `excluded` | `too_large` | `unreadable` | `unverified`
    let reason: String
}

struct DeployPullSummary: Content, Equatable {
    var changed = 0, serverOnly = 0, onlyInRepo = 0, same = 0, withheld = 0, unverified = 0
}

struct DeployPullResult: Content {
    let ok: Bool
    let code: String?
    let branch: String?
    let commitMessage: String?
    let summary: DeployPullSummary?
    let files: [DeployPullFile]?
    let findings: [DeployPullFinding]?
    let findingsTotal: Int?
    let remaining: [String]?
    /// Number of repo paths not delivered yet; `remaining` holds at most 5000 of them.
    let remainingTotal: Int?
    /// The repository state when the manifest was read from GitHub.
    var baseCommit: String? = nil
    var repository: String? = nil
    /// Card C9EAE63B: the commits last uploaded for these files; whoever makes the branch starts at their common base, not at the head.
    var startCommits: [String] = []

    static func failure(_ code: String) -> DeployPullResult {
        DeployPullResult(ok: false, code: code, branch: nil, commitMessage: nil, summary: nil, files: nil, findings: nil, findingsTotal: nil, remaining: nil, remainingTotal: nil)
    }
}

enum DeployEOL {
    static func isBinary(_ data: Data) -> Bool { data.prefix(8000).contains(0) }

    /// CRLF -> LF; a lone CR stays.
    static func toLF(_ data: Data) -> Data {
        guard data.contains(0x0d) else { return data }
        var out = Data(capacity: data.count)
        var previousCR = false
        for b in data {
            if previousCR, b != 0x0a { out.append(0x0d) }
            previousCR = b == 0x0d
            if !previousCR { out.append(b) }
        }
        if previousCR { out.append(0x0d) }
        return out
    }

    /// Every line ending CRLF (after `toLF`).
    static func toCRLF(_ data: Data) -> Data {
        let lf = toLF(data)
        guard lf.contains(0x0a) else { return lf }
        var out = Data(capacity: lf.count + lf.count / 20)
        for b in lf { if b == 0x0a { out.append(0x0d) }; out.append(b) }
        return out
    }

    static func apply(_ policy: String, to data: Data) -> Data {
        isBinary(data) ? data : (policy == "crlf" ? toCRLF(data) : policy == "lf" ? toLF(data) : data)
    }
}

struct DeployPullOutcome {
    var droppedFindings = 0
    var remainingTotal = 0
    var summary = DeployPullSummary()
    var files: [DeployPullFile] = []
    var findings: [DeployPullFinding] = []
    var remaining: [String] = []
    /// Repo paths of which only single sections were taken.
    var partial: Set<String> = []
}

extension DeployService {
    static func validPull(_ r: DeployPullRequest, defaultBytes: Int) throws -> (maxBytes: Int, eol: String, selection: Set<String>?) {
        let maxBytes = r.maxBytes ?? defaultBytes
        let eol = r.eol ?? "lf"
        guard (1...DeployPullLimits.maxBytesCeiling).contains(maxBytes), ["lf", "keep"].contains(eol) else {
            throw Abort(.badRequest, reason: "deploy_pull_invalid")
        }
        var selection: Set<String>?
        if let paths = r.paths {
            guard paths.count <= DeployPullLimits.maxSelection, paths.allSatisfy({ DeployPath.isSafeRelative($0, allowEmpty: false) }) else {
                throw Abort(.badRequest, reason: "deploy_pull_invalid")
            }
            selection = Set(paths)
        }
        return (maxBytes, eol, selection)
    }

    /// Sections by server path and the selection that goes with them: without `paths` the files of the sections, otherwise every
    /// section file must be among `paths` (the others are taken whole). Sections need the repository bytes, so no `files`.
    static func validBlocks(_ blocks: [DeployPartialUpload]?, rules: DeployRules, selection: Set<String>?,
                            hasManifest: Bool) throws -> (blocks: [String: [DeployPartialUpload]], selection: Set<String>?) {
        guard let blocks else { return ([:], selection) }
        guard !blocks.isEmpty, blocks.count <= DeployPullLimits.maxFindings, !hasManifest else {
            throw Abort(.badRequest, reason: "deploy_selection_invalid")
        }
        let grouped = Dictionary(grouping: blocks, by: \.path)
        var paths = Set<String>()
        for server in grouped.keys {
            guard DeployPath.isSafeRelative(server, allowEmpty: false), let repo = rules.repoPath(forServer: server),
                  rules.serverPath(forRepo: repo) == server, selection?.contains(repo) ?? true else {
                throw Abort(.badRequest, reason: "deploy_selection_invalid")
            }
            paths.insert(repo)
        }
        return (grouped, selection ?? paths)
    }

    /// Pure pull: the server listing against the repo manifest, after rules and mappings. Files named as secrets, in blocked
    /// paths or excluded are never read; files that may only differ in line endings are read to find out; what is left
    /// (changed or only on the server) is read within the byte budget, checked for secret content and delivered with the line
    /// endings of the repo. `repoEOL` tells them for a repo read from GitHub, where no manifest names them.
    static func pull(repo: [String: DeployManifestEntry], server listed: [DeployRemoteFile], rules: DeployRules, selection: Set<String>?,
                     maxBytes: Int, defaultEOL: String, repoEOL: ((DeployManifestEntry) async throws -> String)? = nil,
                     blocks: [String: [DeployPartialUpload]] = [:], repoBytes repoData: ((DeployManifestEntry) async throws -> Data)? = nil,
                     read: ([String]) async throws -> [String: Data]) async throws -> DeployPullOutcome {
        var wanted: [String: (repoPath: String, entry: DeployManifestEntry)] = [:]
        for (path, entry) in repo where !rules.isExcluded(path) {
            if let s = rules.serverPath(forRepo: path), rules.repoPath(forServer: s) == path { wanted[s] = (path, entry) }
        }
        var onServer: [String: Int] = [:]
        for f in listed where DeployPath.isSafeRelative(f.path, allowEmpty: false) { onServer[f.path] = f.size }

        var out = DeployPullOutcome()
        out.summary.onlyInRepo = wanted.filter { onServer[$0.key] == nil && (selection?.contains($0.value.repoPath) ?? true) }.count

        struct Candidate { let repoPath: String; let serverPath: String; let size: Int; let entry: DeployManifestEntry? }
        var candidates: [Candidate] = []
        func finding(_ repoPath: String, _ serverPath: String, _ reason: String, withheld: Bool = true) {
            if withheld { out.summary.withheld += 1 }
            if out.findings.count < DeployPullLimits.maxFindings { out.findings.append(DeployPullFinding(path: repoPath, serverPath: serverPath, reason: reason)) }
            else { out.droppedFindings += 1 }
        }
        for (serverPath, size) in onServer.sorted(by: { $0.key < $1.key }) {
            guard let repoPath = rules.repoPath(forServer: serverPath), rules.serverPath(forRepo: repoPath) == serverPath else { continue }
            if let s = selection, !s.contains(repoPath) { continue }
            if let reason = DeploySecretGuard.pathReason(serverPath) ?? DeploySecretGuard.pathReason(repoPath) { finding(repoPath, serverPath, reason); continue }
            if rules.isExcluded(repoPath) { finding(repoPath, serverPath, "excluded"); continue }
            candidates.append(Candidate(repoPath: repoPath, serverPath: serverPath, size: size, entry: wanted[serverPath]?.entry))
        }
        candidates.sort { $0.repoPath < $1.repoPath }
        // Sections exist only in a file that is on both sides.
        guard blocks.keys.allSatisfy({ path in onServer[path] != nil && wanted[path] != nil }) else {
            throw Abort(.badRequest, reason: "deploy_selection_invalid")
        }

        func policy(_ c: Candidate) -> String { c.entry?.eol ?? defaultEOL }
        func isSame(_ data: Data, _ c: Candidate) -> Bool {
            guard let entry = c.entry else { return false }
            if entry.gitBlob != nil { return entry.matchesIgnoringLineEndings(data) }
            return entry.matches(data) || entry.matches(DeployEOL.apply(policy(c), to: data))
        }

        // 1. Files that may only differ in line endings are read to tell "same" from "changed".
        var verify: [String] = []
        var readBudget = DeployLimits.maxReadTotal
        var unverified = Set<String>()
        for c in candidates {
            guard let entry = c.entry else { continue }
            let maybeEqual = c.size == entry.size || (c.size <= DeployLimits.textCompareBytes && entry.size <= c.size * 2 + 2 && c.size <= entry.size * 2 + 2)
            guard maybeEqual else { continue }
            if c.size > DeployLimits.maxReadFile || c.size > readBudget { unverified.insert(c.serverPath); continue }
            readBudget -= c.size
            verify.append(c.serverPath)
        }
        var contents = verify.isEmpty ? [:] : try await read(verify)

        var pending: [Candidate] = []
        for c in candidates {
            if unverified.contains(c.serverPath) { out.summary.unverified += 1; finding(c.repoPath, c.serverPath, "unverified", withheld: false); continue }
            if verify.contains(c.serverPath) {
                guard let data = contents[c.serverPath] else { finding(c.repoPath, c.serverPath, "unreadable", withheld: false); continue }
                if isSame(data, c) { out.summary.same += 1; contents[c.serverPath] = nil; continue }
            }
            if c.entry == nil { out.summary.serverOnly += 1 } else { out.summary.changed += 1 }
            pending.append(c)
        }

        // 2. Within the budget: too large files are named, the rest of the list waits for the next call.
        var accepted: [Candidate] = []
        var used = 0, repoBytes = 0, stopped = false
        for c in pending {
            if c.size > DeployPullLimits.maxFile { finding(c.repoPath, c.serverPath, "too_large", withheld: false); continue }
            if stopped { out.remainingTotal += 1; if out.remaining.count < DeployPullLimits.maxSelection { out.remaining.append(c.repoPath) }; continue }
            // The repository file is downloaded too when its line endings have to be learned from GitHub.
            let fromRepo = repoEOL == nil ? 0 : c.entry.map { $0.size <= DeployPullLimits.maxFile ? $0.size : 0 } ?? 0
            let full = repoEOL != nil && (accepted.count >= DeployPullLimits.maxGitHubFiles || repoBytes + fromRepo > DeployPullLimits.maxGitHubBytes)
            if !accepted.isEmpty, used + c.size > maxBytes || full { stopped = true; out.remainingTotal += 1; out.remaining.append(c.repoPath); continue }
            used += c.size
            repoBytes += fromRepo
            accepted.append(c)
        }
        let missing = accepted.map(\.serverPath).filter { contents[$0] == nil }
        if !missing.isEmpty { for (k, v) in try await read(missing) { contents[k] = v } }

        // 3. Secret content check, line endings, encoding.
        for c in accepted {
            guard let data = contents[c.serverPath] else { finding(c.repoPath, c.serverPath, "unreadable", withheld: false); continue }
            if data.count > DeployPullLimits.maxFile { finding(c.repoPath, c.serverPath, "too_large", withheld: false); continue }
            if DeploySecretGuard.containsSecret(path: c.repoPath, data: data) { finding(c.repoPath, c.serverPath, "secret_content"); continue }
            let binary = DeployEOL.isBinary(data)
            var applied = policy(c)
            if !binary, let repoEOL, let entry = c.entry { applied = try await repoEOL(entry) }
            let result: Data
            if let sections = blocks[c.serverPath] {
                guard let entry = c.entry, let repoData else { throw Abort(.badRequest, reason: "deploy_selection_invalid") }
                let repository = try await repoData(entry)
                result = try DeployPartialUpload.pull(sections, repo: repository, server: data)
                // The result holds repository lines too.
                if DeploySecretGuard.containsSecret(path: c.repoPath, data: result) { finding(c.repoPath, c.serverPath, "secret_content"); continue }
                applied = "keep"
                out.partial.insert(c.repoPath)
            } else {
                result = DeployEOL.apply(applied, to: data)
            }
            // Text goes as a JSON string. A leading BOM would be lost in some JSON readers (Foundation drops it), so such a file
            // travels as base64, like any file that is not valid UTF-8.
            let text = binary || result.starts(with: [0xef, 0xbb, 0xbf]) || String(data: result, encoding: .utf8) == nil ? nil : String(decoding: result, as: UTF8.self)
            out.files.append(DeployPullFile(path: c.repoPath, serverPath: c.serverPath, status: c.entry == nil ? "serverOnly" : "changed",
                                            eol: binary ? "binary" : applied, encoding: text == nil ? "base64" : "utf-8",
                                            content: text ?? result.base64EncodedString(), size: result.count, sha256: sha256(result)))
        }
        return out
    }

    /// Bytes of a repository file as GitHub stores it (for single sections).
    static func blobBytes(of client: GitHubRepoClient) -> (DeployManifestEntry) async throws -> Data {
        { entry in
            guard let id = entry.gitBlob, entry.size <= DeployDiff.maxBytes else { throw Abort(.badRequest, reason: "deploy_selection_invalid") }
            return try await client.blob(id)
        }
    }

    /// Line endings of a file as GitHub stores it.
    static func lineEndings(of client: GitHubRepoClient) -> (DeployManifestEntry) async throws -> String {
        { entry in
            guard let id = entry.gitBlob, entry.size <= DeployPullLimits.maxFile else { return "lf" }
            let data = try await client.blob(id)
            return !DeployEOL.isBinary(data) && data.range(of: Data("\r\n".utf8)) != nil ? "crlf" : "lf"
        }
    }

    static func branchName(target: String, now: Date = Date()) -> String {
        var slug = ""
        for ch in target.lowercased() {
            switch ch {
            case "ä": slug += "ae"
            case "ö": slug += "oe"
            case "ü": slug += "ue"
            case "ß": slug += "ss"
            case "a"..."z", "0"..."9": slug.append(ch)
            default: if slug.last != "-" { slug.append("-") }
            }
        }
        slug = String(slug.trimmingCharacters(in: CharacterSet(charactersIn: "-")).prefix(40)).trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return "server/\(slug.isEmpty ? "ziel" : slug)-\(day(now))"
    }

    private static func day(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "Europe/Berlin"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    static func commitMessage(target: String, outcome: DeployPullOutcome, uploaded: String? = nil, unrecorded: [String] = [],
                              now: Date = Date()) -> String {
        let changed = outcome.files.filter { $0.status == "changed" }, added = outcome.files.filter { $0.status == "serverOnly" }
        func name(_ f: DeployPullFile) -> String { "- \(f.path)" + (outcome.partial.contains(f.path) ? " (einzelne Abschnitte)" : "") }
        var lines = ["Server-Änderungen von „\(target)“ geholt (\(day(now)), \(outcome.files.count) \(outcome.files.count == 1 ? "Datei" : "Dateien"))", ""]
        if !changed.isEmpty { lines += ["Auf dem Server geändert:"] + changed.map(name) + [""] }
        if !added.isEmpty { lines += ["Neu auf dem Server:"] + added.map { "- \($0.path)" } + [""] }
        let names: [String: String] = ["secret_name": "Dateiname wie ein Geheimnis", "blocked_path": "Pfad gesperrt", "secret_content": "Inhalt wie ein Geheimnis",
                                       "excluded": "ausgeschlossen", "too_large": "zu groß", "unreadable": "nicht lesbar", "unverified": "nicht prüfbar"]
        if !outcome.findings.isEmpty {
            lines.append("Nicht geholt:")
            lines += outcome.findings.prefix(20).map { "- \($0.path) (\(names[$0.reason] ?? $0.reason))" }
            if outcome.findings.count + outcome.droppedFindings > 20 { lines.append("- … und \(outcome.findings.count + outcome.droppedFindings - 20) weitere") }
            lines.append("")
        }
        if let uploaded { lines += ["Ausgangsstand: der zuletzt hochgeladene Stand \(uploaded.prefix(8)).", ""] }
        if !unrecorded.isEmpty {
            lines.append("Ohne bekannten Upload-Stand – vor dem Zusammenführen prüfen, ob neuere Änderungen zurückgesetzt würden:")
            lines += unrecorded.prefix(20).map { "- \($0)" }
            if unrecorded.count > 20 { lines.append("- … und \(unrecorded.count - 20) weitere") }
            lines.append("")
        }
        lines.append("Geholt mit Todolino (nur gelesen, auf dem Server wurde nichts geändert). Vor dem Zusammenführen prüfen und nach Zweck gruppieren.")
        return lines.joined(separator: "\n")
    }

    func pull(_ id: UUID, request: DeployPullRequest, defaultBytes: Int) async throws -> DeployPullResult {
        let t = try await target(id, role: .edit)
        guard request.files == nil || (request.baseCommit == nil && request.repository == nil) else { throw Abort(.badRequest, reason: "deploy_source_ambiguous") }
        let manifest = try request.files.map(Self.validManifest)
        let base = request.baseCommit?.lowercased()
        if let base, !GitHubRepoClient.isObjectID(base) { throw Abort(.badRequest, reason: "deploy_pull_invalid") }
        let options = try Self.validPull(request, defaultBytes: defaultBytes)
        let rules = try DeployRulesDTO.decode(t.rules).rules()
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else { return .failure("deploy_host_key_unconfirmed") }
        let sections = try Self.validBlocks(request.blocks, rules: rules, selection: options.selection, hasManifest: manifest != nil)
        do {
            let source = manifest == nil ? try await githubSource(t, repository: request.repository, ref: base) : nil
            let conn = try connection(t, address: try await connectAddress(t))
            let listed = try await app.deployTransport.list(conn)
            let outcome = try await Self.pull(repo: manifest ?? source?.files ?? [:], server: listed, rules: rules, selection: sections.selection,
                                              maxBytes: options.maxBytes, defaultEOL: options.eol,
                                              repoEOL: source.map { Self.lineEndings(of: $0.client) }, blocks: sections.blocks,
                                              repoBytes: source.map { Self.blobBytes(of: $0.client) }) { paths in
                try await app.deployTransport.read(conn, paths: paths)
            }
            let uploaded = try await DeployUploadService(app: app, user: user).uploadedCommits(id, endpoint: DeployUploadService.endpointDigest(t))
            let chosen = sections.selection.map { Set($0.compactMap { rules.serverPath(forRepo: $0) }) }
            let unrecorded = outcome.files.filter { $0.status == "changed" && uploaded.byPath[$0.serverPath] == nil }.map(\.path)
            app.logger.info("deploy pull ok", metadata: ["target": .string(id.uuidString), "files": .stringConvertible(outcome.files.count),
                                                         "withheld": .stringConvertible(outcome.summary.withheld)])
            return DeployPullResult(ok: true, code: nil, branch: Self.branchName(target: t.name), commitMessage: Self.commitMessage(target: t.name, outcome: outcome, unrecorded: unrecorded),
                                    summary: outcome.summary, files: outcome.files, findings: outcome.findings,
                                    findingsTotal: outcome.findings.count + outcome.droppedFindings, remaining: outcome.remaining, remainingTotal: outcome.remainingTotal,
                                    baseCommit: source?.info.commit, repository: source?.info.repository,
                                    startCommits: Self.uploadedRefs(uploaded, serverPaths: chosen).sorted())
        } catch let e as GitHubError {
            logGitHub(t, e)
            return .failure(e.code)
        } catch let e as DeployTransportError {
            return .failure(failure(t, e.code, "pull"))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) || DeployPartialUpload.codes.contains(e.reason) {
            return .failure(failure(t, e.reason, "pull"))
        }
    }
}

extension DeployController {
    @Sendable func pull(_ req: Request) async throws -> DeployPullResult {
        let s = DeployService(app: req.application, user: try await req.requireUser())
        let body: DeployPullRequest
        do { body = try req.content.decode(DeployPullRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
        guard let id = req.parameters.get("targetID", as: UUID.self) else { throw Abort(.notFound) }
        return try await s.pull(id, request: body, defaultBytes: DeployPullLimits.defaultBytesREST)
    }
}
