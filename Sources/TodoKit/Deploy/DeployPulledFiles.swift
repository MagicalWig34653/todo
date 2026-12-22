import Fluent
import Foundation
import Vapor

// Card D784060E (abnahme R2, Befund 2): which server file state already lies in which pull request. Compare marks such files
// ("Im Pull Request #N" survives a reload) and a second pull of the same state is refused while that pull request is open, so a
// second click does not make a second branch, pull request and review card.

final class DeployPulledFile: Model, @unchecked Sendable {
    static let schema = "deploy_pulled_files"
    @ID(key: .id) var id: UUID?
    @Field(key: "target_id") var targetID: UUID
    @Field(key: "server_path") var serverPath: String
    /// SHA-256 of what the pull delivered (after the line ending policy): the same server state gives the same value.
    @Field(key: "sha256") var sha256: String
    /// Size and modification time from the server listing at the pull: compare tells "unchanged since" without reading the file.
    @Field(key: "server_size") var serverSize: Int
    @OptionalField(key: "server_modified") var serverModified: String?
    @Field(key: "repository") var repository: String
    @Field(key: "branch") var branch: String
    @Field(key: "number") var number: Int
    @Field(key: "url") var url: String
    @Timestamp(key: "created_at", on: .create) var createdAt: Date?
    init() {}
}

struct CreateDeployPulledFiles: AsyncMigration {
    func prepare(on db: any Database) async throws {
        try await db.schema(DeployPulledFile.schema).id()
            .field("target_id", .uuid, .required, .references(DeployTarget.schema, "id", onDelete: .cascade))
            .field("server_path", .string, .required)
            .field("sha256", .string, .required)
            .field("server_size", .int, .required)
            .field("server_modified", .string)
            .field("repository", .string, .required)
            .field("branch", .string, .required)
            .field("number", .int, .required)
            .field("url", .string, .required)
            .field("created_at", .datetime)
            .unique(on: "target_id", "server_path")
            .create()
    }
    func revert(on db: any Database) async throws { try await db.schema(DeployPulledFile.schema).delete() }
}

extension DeployService {
    /// Remembers the files of a newly opened pull request (one row per server path, the newest wins).
    func rememberPulled(_ targetID: UUID, files: [DeployPullFile], listed: [DeployRemoteFile], repository: String, branch: String,
                        pull: DeployPullRequestRef) async throws {
        let byPath = Dictionary(listed.map { ($0.path, $0) }, uniquingKeysWith: { a, _ in a })
        let iso = ISO8601DateFormatter()
        let modified = byPath.compactMapValues { $0.modified.map(iso.string(from:)) }
        try await db.transaction { db in
            try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$serverPath ~~ files.map(\.serverPath)).delete()
            for file in files {
                let row = DeployPulledFile()
                row.targetID = targetID
                row.serverPath = file.serverPath
                row.sha256 = file.sha256
                row.serverSize = byPath[file.serverPath]?.size ?? file.size
                row.serverModified = modified[file.serverPath]
                row.repository = repository
                row.branch = branch
                row.number = pull.number
                row.url = pull.url
                try await row.save(on: db)
            }
        }
    }

    /// The open pull request that already holds exactly this state of every delivered file, if there is one. A closed pull request
    /// (merged or not) no longer counts and the pull goes ahead; its rows stay, they explain the server state to later plans.
    func openPullHolding(_ targetID: UUID, files: [DeployPullFile], repository: String, client: GitHubRepoClient) async throws -> DeployPullRequestRef? {
        guard !files.isEmpty else { return nil }
        let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$serverPath ~~ files.map(\.serverPath)).all()
        let byPath = Dictionary(rows.map { ($0.serverPath, $0) }, uniquingKeysWith: { a, _ in a })
        let held = files.allSatisfy { file in
            guard let row = byPath[file.serverPath] else { return false }
            return row.sha256 == file.sha256 && row.repository.lowercased() == repository.lowercased()
        }
        guard held else { return nil }
        for number in Set(rows.map(\.number)).sorted() where try await client.pullRequestIsOpen(number) {
            return rows.first { $0.number == number }.map { DeployPullRequestRef(number: $0.number, url: $0.url) }
        }
        return nil
    }

    /// `open` | `merged` | `closed` per number. When GitHub cannot be asked, every number counts as open: the lock then names the
    /// request as before.
    func pullStates(_ numbers: Set<Int>, projectID: UUID, repository: String) async -> [Int: String] {
        guard !numbers.isEmpty else { return [:] }
        do {
            let client = try await pullClient(projectID: projectID, repository: repository)
            var states: [Int: String] = [:]
            for number in numbers.sorted() {
                let pull = try await client.pull(number)
                states[number] = pull.state == "open" ? "open" : pull.merged == true ? "merged" : "closed"
            }
            return states
        } catch { return Dictionary(uniqueKeysWithValues: numbers.map { ($0, "open") }) }
    }

    private func pullClient(projectID: UUID, repository: String) async throws -> GitHubRepoClient {
        let config = try githubConfig()
        let route = try githubRoute(try await githubRoutes(projectID, config: config), wanted: repository)
        return try await githubOpen(route, config: config, projectID: projectID, readOnly: true, pulls: true).client
    }

    /// Card DE32C0E7: what became of the pull requests that hold these server files. `held`: the hash under which a file was pulled
    /// (the pull may have converted line endings). `takenIn`: closed or merged, and the planned commit holds the change, so the
    /// file is no lock; the value is the pull request that brought it there (0: not known). Whatever GitHub does not answer
    /// stays locked.
    /// `uploaded`: what Todolino last put on the server, by server path. The server change counts from there; without it from the
    /// base of the pull request, which holds newer repository changes too and so only ever locks more.
    func pulledOutcome(_ targetID: UUID, projectID: UUID, repository: String, commit: String, uploaded: [String: DeployManifestState],
                       files: [(serverPath: String, repoPath: String, data: Data)]) async -> (held: [String: String], takenIn: [String: Int]) {
        var held: [String: String] = [:], takenIn: [String: Int] = [:]
        do {
            let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$serverPath ~~ files.map(\.serverPath)).all()
            var matched: [(file: (serverPath: String, repoPath: String, data: Data), number: Int)] = []
            for file in files {
                let hashes = Self.lineEndingHashes(file.data)
                guard let row = rows.first(where: { $0.serverPath == file.serverPath && $0.repository.lowercased() == repository.lowercased()
                    && hashes.contains($0.sha256) }) else { continue }
                held[file.serverPath] = row.sha256
                matched.append((file, row.number))
            }
            guard !matched.isEmpty else { return (held, takenIn) }
            let client = try await pullClient(projectID: projectID, repository: repository)
            for (file, number) in matched.prefix(DeployHistory.compareFiles) {
                let pull = try await client.pull(number)
                guard pull.state != "open" else { continue }
                func content(at ref: String) async throws -> Data? {
                    do { return try await client.blobID(of: file.repoPath, at: ref).asyncMap { try await client.blob($0) } }
                    catch let e as GitHubError where e.status == 404 { return nil }
                }
                var base: Data?
                if let known = uploaded[file.serverPath]?.sha256, !Self.lineEndingHashes(file.data).contains(known) {
                    for version in try await client.history(of: file.repoPath, at: pull.base.sha, limit: DeployHistory.versionsPerFile) {
                        if let data = try await content(at: version), Self.lineEndingHashes(data).contains(known) { base = data; break }
                    }
                }
                if base == nil { base = try await content(at: pull.base.sha) ?? Data() }
                guard let planned = try await content(at: commit), DeployTakeover.holds(server: file.data, base: base!, planned: planned) else { continue }
                // The oldest commit of the unbroken run that holds the change brought it.
                var brought = commit
                for older in try await client.history(of: file.repoPath, at: commit, limit: DeployHistory.versionsPerFile) {
                    guard let then = try await content(at: older), DeployTakeover.holds(server: file.data, base: base!, planned: then) else { break }
                    brought = older
                }
                takenIn[file.serverPath] = (try? await client.pullRequest(holding: brought)) ?? 0
            }
        } catch {
            app.logger.warning("deploy: pulled outcome unknown: \(String(describing: type(of: error)))")
        }
        return (held, takenIn)
    }

    /// The bytes as they are, with LF and with CRLF line endings.
    static func lineEndingHashes(_ data: Data) -> [String] {
        guard let lf = normalized(data) else { return [sha256(data)] }
        return [sha256(data), sha256(lf), sha256(DeployEOL.toCRLF(lf))]
    }

    /// Marks compare rows whose server state is unchanged since a pull (same size, same modification time when the server tells)
    /// into a pull request that is still open.
    func markPulled(_ targetID: UUID, projectID: UUID, files: inout [DeployCompareFile]) async throws {
        let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).all()
        guard !rows.isEmpty else { return }
        var states: [String: [Int: String]] = [:]
        for (repository, group) in Dictionary(grouping: rows, by: \.repository) {
            states[repository] = await pullStates(Set(group.map(\.number)), projectID: projectID, repository: repository)
        }
        let byPath = Dictionary(rows.map { ($0.serverPath, $0) }, uniquingKeysWith: { a, _ in a })
        for i in files.indices where files[i].status != "same" {
            guard let row = byPath[files[i].serverPath], files[i].serverSize == row.serverSize, states[row.repository]?[row.number] == "open",
                  row.serverModified == nil || row.serverModified == files[i].serverModified else { continue }
            files[i].pullRequest = DeployPullRequestRef(number: row.number, url: row.url)
        }
    }
}

/// Card DE32C0E7: does `planned` hold what the server changed against `base` (the state the pull request started from)? Line
/// endings do not count. Cautious: every added line run has to stand in `planned` together with the line before it, and no line
/// the server removed may be there more often than on the server.
enum DeployTakeover {
    static func holds(server: Data, base: Data, planned: Data) -> Bool {
        func lines(_ data: Data) -> [Substring]? {
            DeployService.normalized(data).map { String(decoding: $0, as: UTF8.self).split(separator: "\n", omittingEmptySubsequences: false) }
        }
        guard let s = lines(server), let b = lines(base), let p = lines(planned) else { return false }
        func count(_ l: [Substring]) -> [Substring: Int] { l.reduce(into: [:]) { $0[$1, default: 0] += 1 } }
        let cs = count(s), cb = count(b), cp = count(p)
        for line in Set(cs.keys).union(cb.keys) {
            let server = cs[line] ?? 0, delta = server - (cb[line] ?? 0), now = cp[line] ?? 0
            if delta > 0 && now < server { return false }
            if delta < 0 && now > server { return false }
        }
        var added: [ClosedRange<Int>] = []
        for case let .insert(offset, _, _) in s.difference(from: b).insertions {
            if let last = added.last, last.upperBound + 1 == offset { added[added.count - 1] = last.lowerBound...offset }
            else { added.append(offset...offset) }
        }
        return added.allSatisfy { run in
            let needle = s[max(0, run.lowerBound - 1)...run.upperBound]
            return p.count >= needle.count && (0...(p.count - needle.count)).contains { p[$0..<($0 + needle.count)].elementsEqual(needle) }
        }
    }
}

extension Optional {
    fileprivate func asyncMap<T>(_ transform: (Wrapped) async throws -> T) async rethrows -> T? {
        if let self { return try await transform(self) }
        return nil
    }
}

extension GitHubRepoClient {
    struct PullState: Decodable { struct Base: Decodable { let sha: String }; let state: String; let merged: Bool?; let base: Base }

    /// Needs `pull_requests: read`.
    func pull(_ number: Int) async throws -> PullState {
        try await request(.GET, "/pulls/\(number)", operation: "pull-read", as: PullState.self)
    }

    /// `true` while the pull request is open.
    func pullRequestIsOpen(_ number: Int) async throws -> Bool { try await pull(number).state == "open" }

    /// The pull request a commit came with, if GitHub knows one.
    func pullRequest(holding commit: String) async throws -> Int? {
        struct Pull: Decodable { let number: Int }
        return try await request(.GET, "/commits/\(commit)/pulls", operation: "pull-read", as: [Pull].self).first?.number
    }
}
