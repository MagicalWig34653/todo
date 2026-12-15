import Foundation
import XCTVapor
@testable import TodoKit

/// Card 3B419B1C: the false alarm went unnoticed because the dependency check had only seen made-up PHP. This runs the
/// compare of the Deploy tab over a real project checkout on this machine, read only, and is skipped where there is none
/// (CI, other machines). Nothing of that project is copied into this repository. `DEPLOY_REAL_PROJECT` names another checkout.
extension DeployTargetTests {
    private static var realProject: URL {
        URL(fileURLWithPath: ProcessInfo.processInfo.environment["DEPLOY_REAL_PROJECT"]
            ?? NSHomeDirectory() + "/Development/PhpstormProjects/Kubus")
    }

    /// The committed paths; only PHP and the PhpStorm deployment file are read, nothing else matters to the check.
    private static func trackedFiles(_ root: URL) throws -> [String: Data] {
        let git = Process()
        git.executableURL = URL(fileURLWithPath: "/usr/bin/env")
        git.arguments = ["git", "-C", root.path, "ls-files", "-z"]
        let out = Pipe()
        git.standardOutput = out
        try git.run()
        let listing = out.fileHandleForReading.readDataToEndOfFile()
        git.waitUntilExit()
        var files: [String: Data] = [:]
        for path in String(decoding: listing, as: UTF8.self).split(separator: "\0").map(String.init) {
            files[path] = path.lowercased().hasSuffix(".php") ? (try? Data(contentsOf: root.appendingPathComponent(path))) : Data()
        }
        return files
    }

    func testRealProjectCompareLocksNoUploadForAFileItCannotBring() async throws {
        let root = Self.realProject
        try XCTSkipUnless(FileManager.default.fileExists(atPath: root.appendingPathComponent(".git").path), "no checkout at \(root.path)")
        let files = try Self.trackedFiles(root)
        let xml = try Data(contentsOf: root.appendingPathComponent(DeployPhpStorm.repositoryPath))
        let parsed = try DeployPhpStorm.parse(xml)
        // No rules at all, and the rules of every server PhpStorm knows, as "Aus PhpStorm übernehmen" would store them.
        var variants: [(String, DeployRulesDTO)] = [("ohne eigene Regeln", DeployRulesDTO())]
        for server in parsed.servers {
            let imported = server.imported()
            variants.append((server.name, DeployRulesDTO(excludes: imported.excludes, mappings: imported.mappings)))
        }
        for (name, dto) in variants {
            let rules = try dto.rules()
            let repo = files.mapValues { FakeGitHub.File(data: $0) }
            let body: Obj = ["excludes": dto.excludes, "mappings": dto.mappings.map { ["local": $0.local, "remote": $0.remote] }]
            try await sourceFixture(repo, rules: body) { f, _, id in
                // An empty server: every prerequisite is missing there, so the answer names all of them.
                f.transport.files = [:]
                let r = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/compare", ["inspectDependencies": true], token: f.session)
                XCTAssertEqual(r.status, .ok)
                XCTAssertNil(r.body?["dependencyInspectionIncomplete"], name)
                let rows = try XCTUnwrap(r.body?["files"] as? [Obj], "\(r.body ?? [:])")
                let offered = Set(rows.filter { $0["status"] as? String == "new" }.compactMap { $0["serverPath"] as? String })
                var messages: [String] = []
                for row in rows {
                    guard let path = row["serverPath"] as? String, let required = row["requiredUploads"] as? [String] else { continue }
                    for needed in required {
                        messages.append("  \(path) -> \(needed)")
                        XCTAssertTrue(offered.contains(needed), "\(name): \(path) locks the upload for \(needed), which no upload can bring")
                    }
                }
                // For the report: unguarded requires of files no upload brings, which the check therefore keeps quiet about.
                var quiet: [String] = []
                for row in rows {
                    guard let path = row["serverPath"] as? String, path.hasSuffix(".php"), let repoPath = rules.repoPath(forServer: path),
                          let data = files[repoPath] else { continue }
                    for candidates in DeployPHPDependencies.requiredPaths(in: DeployUploadFile(path: path, data: data))
                    where !candidates.contains(where: offered.contains) {
                        quiet.append("  \(path) -> \(candidates[0])")
                    }
                }
                print("REAL \(name): \(rows.count) Dateien, Meldungen bei leerem Server (\(messages.count)):\n\(messages.sorted().joined(separator: "\n"))")
                print("REAL \(name): unbedingt verlangt, aber von keinem Upload lieferbar (\(quiet.count)):\n\(quiet.sorted().joined(separator: "\n"))")
            }
        }
    }
}
