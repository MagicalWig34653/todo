#if canImport(FoundationXML)
import FoundationXML
#endif
import Foundation
import Vapor

// Card 2A06456E, contracts/deploy.yaml 1.8.0: excludes and path mappings from PhpStorm's `.idea/deployment.xml`. Only paths are
// read; host, user and passwords live elsewhere in PhpStorm (webServers.xml, keychain) and are never asked for.

enum DeployPhpStorm {
    static let maxBytes = 1_000_000
    static let projectDir = "$PROJECT_DIR$"

    struct Mapping: Sendable, Equatable { let deploy: String; let local: String }
    struct Exclude: Sendable, Equatable { let local: Bool; let path: String }

    /// One entry under PhpStorm's deployment servers, as written in the file.
    struct Server: Sendable, Equatable {
        let name: String
        var mappings: [Mapping] = []
        var excludes: [Exclude] = []

        /// What Todolino takes over: base path, mappings relative to it, excludes as anchored repo patterns. `skipped` names the
        /// excludes that no mapping covers (or that are no plain path), so the person sees them instead of losing them silently.
        func imported() -> Imported {
            func local(_ path: String) -> String? {
                guard path == DeployPhpStorm.projectDir || path.hasPrefix(DeployPhpStorm.projectDir + "/") else { return nil }
                let rest = DeployPath.trimmed(String(path.dropFirst(DeployPhpStorm.projectDir.count + (path == DeployPhpStorm.projectDir ? 0 : 1))))
                return DeployPath.isSafeRelative(rest, max: DeployLimits.maxPath) ? rest : nil
            }
            func remote(_ path: String) -> String? {
                var p = DeployPath.trimmed(path)
                while p.hasPrefix("/") { p.removeFirst() }
                return DeployPath.isSafeRelative(p, max: DeployLimits.maxPath) ? p : nil
            }
            let usable = mappings.compactMap { m in local(m.local).flatMap { l in remote(m.deploy).map { (local: l, deploy: $0) } } }
            // The shortest server path is the base; the other mappings must lie below it.
            let base = usable.min { DeployPath.segments($0.deploy).count < DeployPath.segments($1.deploy).count }?.deploy ?? ""
            var out: [DeployMapping] = []
            for m in usable {
                let rel: String
                if m.deploy == base { rel = "" } else if base.isEmpty { rel = m.deploy }
                else if m.deploy.hasPrefix(base + "/") { rel = String(m.deploy.dropFirst(base.count + 1)) } else { continue }
                guard !out.contains(where: { $0.local == m.local || $0.remote == rel }) else { continue }
                out.append(DeployMapping(local: m.local, remote: rel))
            }
            if out == [DeployMapping(local: "", remote: "")] { out = [] }
            let rules = try? DeployRules(includes: [], excludes: [], mappings: out, defaultExcludes: false)

            var excludes: [String] = [], skipped: [String] = []
            func below(_ path: String) -> String? {
                if base.isEmpty { return path }
                return path.hasPrefix(base + "/") ? String(path.dropFirst(base.count + 1)) : nil
            }
            for e in self.excludes {
                let repo = e.local ? local(e.path) : remote(e.path).flatMap(below).flatMap { rules?.repoPath(forServer: $0) }
                // A name with glob characters would mean more than the one path PhpStorm excludes.
                guard let repo, !repo.isEmpty, !repo.contains(where: { "*?[".contains($0) }) else {
                    let shown = e.local ? String(e.path.dropFirst(e.path.hasPrefix(DeployPhpStorm.projectDir) ? DeployPhpStorm.projectDir.count : 0)) : e.path
                    if !skipped.contains(shown) { skipped.append(shown) }
                    continue
                }
                let pattern = "/" + repo
                if !excludes.contains(pattern) { excludes.append(pattern) }
            }
            return Imported(basePath: base, mappings: out, excludes: excludes, skipped: skipped)
        }
    }

    struct Imported: Sendable, Equatable {
        let basePath: String
        let mappings: [DeployMapping]
        let excludes: [String]
        let skipped: [String]
    }

    struct File: Sendable, Equatable {
        let servers: [Server]
        /// The server PhpStorm uses by default (`serverName`), when it is one of the listed ones.
        let defaultServer: String?
    }

    static func invalid() -> Abort { Abort(.badRequest, reason: "deploy_phpstorm_invalid") }

    static func parse(_ data: Data) throws -> File {
        guard !data.isEmpty, data.count <= maxBytes else { throw invalid() }
        // No document type: entities could read local files or grow without limit.
        let text = String(decoding: data, as: UTF8.self).uppercased()
        guard !text.contains("<!DOCTYPE"), !text.contains("<!ENTITY") else { throw invalid() }
        let reader = Reader()
        let parser = XMLParser(data: data)
        parser.shouldResolveExternalEntities = false
        parser.delegate = reader
        guard parser.parse(), reader.found else { throw invalid() }
        let names = Set(reader.servers.map(\.name))
        return File(servers: reader.servers, defaultServer: reader.defaultServer.flatMap { names.contains($0) ? $0 : nil })
    }

    private final class Reader: NSObject, XMLParserDelegate {
        var found = false
        var defaultServer: String?
        var servers: [Server] = []
        private var depthInComponent = 0
        private var current: Server?

        func parser(_ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?,
                    attributes a: [String: String] = [:]) {
            if name == "component", a["name"] == "PublishConfigData" {
                found = true; depthInComponent = 1; defaultServer = a["serverName"]; return
            }
            guard depthInComponent > 0 else { return }
            depthInComponent += 1
            switch name {
            case "paths": if let n = a["name"], !n.isEmpty { current = Server(name: n) }
            case "mapping": if let d = a["deploy"], let l = a["local"] { current?.mappings.append(Mapping(deploy: d, local: l)) }
            case "excludedPath": if let p = a["path"] { current?.excludes.append(Exclude(local: a["local"] == "true", path: p)) }
            default: break
            }
        }

        func parser(_ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?) {
            guard depthInComponent > 0 else { return }
            depthInComponent -= 1
            if name == "paths", let s = current {
                if !servers.contains(where: { $0.name == s.name }) { servers.append(s) }
                current = nil
            }
        }
    }
}

struct DeployPhpStormRequest: Content {
    /// The pasted or uploaded file; or `fromRepository` to read `.idea/deployment.xml` of the project's repository.
    var xml: String?
    var fromRepository: Bool?
    var repository: String?
    var ref: String?
    /// The PhpStorm server entry; default: the one PhpStorm uses by default, else the first.
    var server: String?
}

struct DeployNewlyExcluded: Content, Equatable {
    let count: Int
    /// Repo files that the target's current rules upload and the imported ones no longer do (at most `DeployPhpStorm.maxListed`).
    let paths: [String]
}

/// A preview only: the target keeps its rules until the person saves the form with `rules` and `basePath`.
struct DeployPhpStormResult: Content {
    let ok: Bool
    var code: String?
    var servers: [String]?
    var server: String?
    var basePath: String?
    var skipped: [String]?
    /// The target's rules with the imported excludes added (existing ones first) and the imported mappings in place of the old.
    var rules: DeployRulesDTO?
    var newlyExcluded: DeployNewlyExcluded?
    var source: DeploySourceDTO?
}

extension DeployPhpStorm {
    static let repositoryPath = ".idea/deployment.xml"
    static let maxListed = 500
}

extension DeployService {
    func phpStorm(_ id: UUID, _ r: DeployPhpStormRequest) async throws -> DeployPhpStormResult {
        let t = try await target(id, role: .manage)
        guard (r.xml != nil) != (r.fromRepository == true) else { throw Abort(.badRequest, reason: "deploy_source_ambiguous") }
        func refused(_ code: String) -> DeployPhpStormResult { DeployPhpStormResult(ok: false, code: code) }
        do {
            var source: DeployGitSource?
            let data: Data
            if let xml = r.xml { data = Data(xml.utf8) } else {
                let s = try await githubSource(t, repository: r.repository, ref: r.ref)
                guard let entry = s.files[DeployPhpStorm.repositoryPath], let blob = entry.gitBlob else { return refused("deploy_phpstorm_missing") }
                guard entry.size <= DeployPhpStorm.maxBytes else { return refused("deploy_phpstorm_invalid") }
                data = try await s.client.blob(blob)
                source = s
            }
            let file = try DeployPhpStorm.parse(data)
            let name = r.server ?? file.defaultServer ?? file.servers.first?.name
            guard let server = file.servers.first(where: { $0.name == name }) else { return refused("deploy_phpstorm_server_missing") }
            let imported = server.imported()
            let current = DeployRulesDTO.decode(t.rules)
            var next = current
            for e in imported.excludes where !next.excludes.contains(e) { next.excludes.append(e) }
            next.mappings = imported.mappings
            let newRules = try next.rules()
            var newly: DeployNewlyExcluded?
            if let source {
                let before = Set(DeployPlanner.wanted(repo: source.files, rules: try current.rules()).files.values.map(\.path))
                let after = Set(DeployPlanner.wanted(repo: source.files, rules: newRules).files.values.map(\.path))
                let gone = before.subtracting(after).sorted()
                newly = DeployNewlyExcluded(count: gone.count, paths: Array(gone.prefix(DeployPhpStorm.maxListed)))
            }
            return DeployPhpStormResult(ok: true, servers: file.servers.map(\.name), server: server.name, basePath: imported.basePath,
                                        skipped: imported.skipped, rules: next, newlyExcluded: newly, source: source?.info)
        } catch let e as GitHubError {
            logGitHub(t, e)
            return refused(e.code)
        } catch let e as any AbortError where e.reason == "deploy_phpstorm_invalid" || e.reason == "deploy_rules_invalid" {
            return refused(e.reason)
        }
    }
}

extension DeployController {
    @Sendable func phpStorm(_ req: Request) async throws -> DeployPhpStormResult {
        let s = DeployService(app: req.application, user: try await req.requireUser())
        guard let id = req.parameters.get("targetID", as: UUID.self) else { throw Abort(.notFound) }
        let body: DeployPhpStormRequest
        do { body = try req.content.decode(DeployPhpStormRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_phpstorm_invalid") }
        return try await s.phpStorm(id, body)
    }
}
