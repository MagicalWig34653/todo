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
    /// (merged or not) no longer counts: then the rows are dropped and the pull goes ahead.
    func openPullHolding(_ targetID: UUID, files: [DeployPullFile], repository: String, client: GitHubRepoClient) async throws -> DeployPullRequestRef? {
        guard !files.isEmpty else { return nil }
        let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$serverPath ~~ files.map(\.serverPath)).all()
        let byPath = Dictionary(rows.map { ($0.serverPath, $0) }, uniquingKeysWith: { a, _ in a })
        let held = files.allSatisfy { file in
            guard let row = byPath[file.serverPath] else { return false }
            return row.sha256 == file.sha256 && row.repository.lowercased() == repository.lowercased()
        }
        guard held else { return nil }
        var open: DeployPullRequestRef?
        for number in Set(rows.map(\.number)).sorted() {
            if try await client.pullRequestIsOpen(number) {
                if open == nil, let row = rows.first(where: { $0.number == number }) { open = DeployPullRequestRef(number: row.number, url: row.url) }
            } else {
                try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$number == number).delete()
                return nil
            }
        }
        return open
    }

    /// The numbers among `numbers` that are still open. A merged or closed request is dropped from the memory of pulls. When GitHub
    /// cannot be asked, every number counts as open: the lock then names the request as before.
    func openPulls(_ numbers: Set<Int>, targetID: UUID, projectID: UUID, repository: String) async -> Set<Int> {
        guard !numbers.isEmpty else { return [] }
        do {
            let config = try githubConfig()
            let route = try githubRoute(try await githubRoutes(projectID, config: config), wanted: repository)
            let (client, _) = try await githubOpen(route, config: config, projectID: projectID, readOnly: true)
            var open = Set<Int>()
            for number in numbers.sorted() {
                if try await client.pullRequestIsOpen(number) { open.insert(number) }
                else { try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).filter(\.$number == number).delete() }
            }
            return open
        } catch { return numbers }
    }

    /// Marks compare rows whose server state is unchanged since a pull (same size, same modification time when the server tells).
    func markPulled(_ targetID: UUID, files: inout [DeployCompareFile]) async throws {
        let rows = try await DeployPulledFile.query(on: db).filter(\.$targetID == targetID).all()
        guard !rows.isEmpty else { return }
        let byPath = Dictionary(rows.map { ($0.serverPath, $0) }, uniquingKeysWith: { a, _ in a })
        for i in files.indices where files[i].status != "same" {
            guard let row = byPath[files[i].serverPath], files[i].serverSize == row.serverSize,
                  row.serverModified == nil || row.serverModified == files[i].serverModified else { continue }
            files[i].pullRequest = DeployPullRequestRef(number: row.number, url: row.url)
        }
    }
}

extension GitHubRepoClient {
    /// `true` while the pull request is open (needs `pull_requests: read`, which the write token of a pull request carries).
    func pullRequestIsOpen(_ number: Int) async throws -> Bool {
        struct Pull: Decodable { let state: String }
        return try await request(.GET, "/pulls/\(number)", operation: "pull-read", as: Pull.self).state == "open"
    }
}
