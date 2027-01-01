import Crypto
import Fluent
import Vapor

// MARK: - DTOs (persons only; no field ever carries a password, key or passphrase)

struct DeployHostKeyDTO: Content, Equatable {
    let confirmed: Bool
    let type: String?
    let fingerprint: String?
}

struct DeployTargetDTO: Content {
    let id: UUID
    let projectID: UUID
    let name: String
    let stage: String
    let `protocol`: String
    let host: String
    let port: Int
    let basePath: String
    let username: String
    /// `password` | `key`
    let authMethod: String
    let hostKey: DeployHostKeyDTO
    let tlsCertificatePinned: Bool
    let maxConnections: Int?
    let healthURL: String?
    let healthURLs: [String]
    let reviewCardOnFetch: Bool
    let rules: DeployRulesDTO
    let effectiveExcludes: [String]
    let createdAt: Date
    let updatedAt: Date

    init(_ t: DeployTarget) throws {
        id = try t.requireID(); projectID = t.projectID; name = t.name; stage = t.stage; self.protocol = t.protocolName
        host = t.host; port = t.port; basePath = t.basePath; username = t.username; authMethod = t.authMethod
        hostKey = DeployHostKeyDTO(confirmed: t.hostKey != nil, type: t.hostKeyType, fingerprint: t.hostKey?.fingerprint)
        tlsCertificatePinned = t.tlsCertificate != nil
        maxConnections = t.maxConnections
        healthURLs = t.healthURLs
        healthURL = healthURLs.first
        reviewCardOnFetch = t.reviewCardOnFetch ?? true
        rules = DeployRulesDTO.decode(t.rules)
        effectiveExcludes = (try? rules.rules().effectiveExcludes) ?? rules.excludes
        createdAt = t.createdAt; updatedAt = t.updatedAt
    }
}

struct DeployTargetsResponse: Content { let items: [DeployTargetDTO] }

/// Agents (MCP): the target as its person sees it (ADR 0055), so host, port, path and user, and the number of HTTP checks. The
/// password and the key never leave the server, for nobody; how the target signs in is left out as well.
struct DeployTargetSummary: Content, Equatable {
    let id: UUID
    let name: String
    let stage: String
    let `protocol`: String
    let host: String
    let port: Int
    let basePath: String
    let username: String
    let hostKeyConfirmed: Bool
    let healthCheckCount: Int
    let maxConnections: Int?
    init(_ t: DeployTarget) throws {
        id = try t.requireID(); name = t.name; stage = t.stage; self.protocol = t.protocolName
        host = t.host; port = t.port; basePath = t.basePath; username = t.username; hostKeyConfirmed = t.hostKey != nil
        healthCheckCount = t.healthURLs.count
        maxConnections = t.maxConnections
    }
}

struct DeployOfferedHostKey: Content, Equatable { let type: String; let fingerprint: String }

/// Result of a connection test. `code` only when `ok` is false; `offeredHostKey` only for persons (REST) and only when the
/// host key is still unconfirmed.
struct DeployTestResult: Content {
    let ok: Bool
    let code: String?
    let files: Int?
    let offeredHostKey: DeployOfferedHostKey?
    /// Card A6B8A6E0: reading (log in and list) and writing (a probe file, removed again) apart; `nil` before the host key is confirmed.
    var read: Bool? = nil
    var write: Bool? = nil
    /// Abnahme f-6b118920, Runde 2: removing the probe file again, apart from writing it. `false` with `write` true: the server lets
    /// this login create and overwrite files but not delete them. `nil` when it was not tried.
    var delete: Bool? = nil
    /// The step that failed (`login`, `read`, `write`, `delete`) and, for a refused write, the folder (`""` = base path).
    var step: String? = nil
    var failedFolder: String? = nil
    /// Abnahme f-a5b894fb: `false` when the server refuses to set the modification time (chtimes). Uploads work anyway; the files then
    /// carry the upload time. `nil` when it was not tried.
    var timeKept: Bool? = nil
}

struct DeployCompareFile: Content, Equatable {
    /// Repo path (for `serverOnly`: where the file would live in the repo after the mappings).
    let path: String
    /// Path relative to the base path of the target.
    let serverPath: String
    /// `same` | `new` | `changed` | `serverOnly` | `unverified`
    let status: String
    let repoSize: Int?
    let serverSize: Int?
    /// Date of the last Git commit that changed the file in the pinned source history.
    var repoModified: String? = nil
    /// When the server file last changed (ISO 8601), when the server says (card EABB035C).
    var serverModified: String? = nil
    /// `secret_name` | `blocked_path` | `secret_content`: never uploaded, fetched, shown or deleted (card EABB035C).
    var held: String? = nil
    /// The upload safety assessment of a differing file, before it is selected in the project tab.
    var uploadState: String? = nil
    var requiredUploads: [String]? = nil
    var wasRolledBack: Bool? = nil
    /// The open pull request that holds this server state already (card D784060E): no second pull from the list.
    var pullRequest: DeployPullRequestRef? = nil
    /// Card DE32C0E7: the server change of a closed server pull request is in the compared commit (0: request not known).
    var takenOverIn: Int? = nil
}

extension DeployCompareFile {
    static func heldReason(repo: String, server: String) -> String? {
        if DeployPlanner.isTemporary(repo) || DeployPlanner.isTemporary(server) { return "blocked_path" }
        return DeploySecretGuard.pathReason(server) ?? DeploySecretGuard.pathReason(repo)
    }
}

/// Verdicts by git blob id: the same content is downloaded and scanned once, however often it is compared.
actor DeploySecretVerdicts {
    static let shared = DeploySecretVerdicts()
    private var known: [String: Bool] = [:]
    func verdict(_ key: String) -> Bool? { known[key] }
    func keep(_ secret: Bool, for key: String) {
        if known.count >= 20_000 { known.removeAll() }
        known[key] = secret
    }
}

struct DeployCompareSummary: Content, Equatable {
    var same = 0, new = 0, changed = 0, serverOnly = 0, unverified = 0
}

struct DeployCompareResult: Content {
    let ok: Bool
    let code: String?
    let summary: DeployCompareSummary?
    var files: [DeployCompareFile]?
    /// The repository state when the manifest was read from GitHub.
    var source: DeploySourceDTO? = nil
    var excludedCount: Int? = nil
    var excludedPaths: [String]? = nil
    var dependencyInspectionIncomplete: Bool? = nil
}

struct DeployManifestEntry: Content {
    let path: String
    let size: Int
    let sha256: String
    /// Line endings of this file in the repo (pull): `lf` (default) | `crlf` | `keep`. Ignored by compare.
    var eol: String? = nil
    /// Git blob id of a file read from GitHub (then `sha256` is empty); `validManifest` drops it from a caller's manifest.
    var gitBlob: String? = nil
}

/// Either a manifest of the caller (`files`) or a state of a repository on GitHub (`ref`: branch or commit, default branch).
struct DeployCompareRequest: Content {
    var files: [DeployManifestEntry]?
    var ref: String?
    var repository: String?
    var inspectDependencies: Bool? = nil
}
struct DeployHostKeyRequest: Content { let fingerprint: String }

/// Absent = unchanged, `null` = remove, value = set (only for the optional secrets and the certificate).
enum DeployChange<T: Sendable>: Sendable { case keep, clear, set(T) }

struct DeployConnectionLimitRequest: Decodable { let maxConnections: Int }

struct DeployTargetRequest: Decodable {
    var name: String?
    var stage: String?
    var protocolName: String?
    var host: String?
    var port: Int?
    var basePath: String?
    var username: String?
    var password: DeployChange<String> = .keep
    var privateKey: DeployChange<String> = .keep
    var privateKeyPassphrase: DeployChange<String> = .keep
    var tlsCertificate: DeployChange<String> = .keep
    var healthURL: DeployChange<String> = .keep
    var reviewCardOnFetch: Bool?
    var healthURLs: [String]?
    var rules: DeployRulesDTO?
    var maxConnections: DeployChange<Int> = .keep

    private enum Keys: String, CodingKey {
        case name, stage, `protocol`, host, port, basePath, username, password, privateKey, privateKeyPassphrase, tlsCertificate, healthURL, healthURLs, reviewCardOnFetch, rules, maxConnections
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: Keys.self)
        func change(_ key: Keys) throws -> DeployChange<String> {
            guard c.contains(key) else { return .keep }
            if try c.decodeNil(forKey: key) { return .clear }
            return .set(try c.decode(String.self, forKey: key))
        }
        name = try c.decodeIfPresent(String.self, forKey: .name)
        stage = try c.decodeIfPresent(String.self, forKey: .stage)
        protocolName = try c.decodeIfPresent(String.self, forKey: .protocol)
        host = try c.decodeIfPresent(String.self, forKey: .host)
        port = try c.decodeIfPresent(Int.self, forKey: .port)
        basePath = try c.decodeIfPresent(String.self, forKey: .basePath)
        username = try c.decodeIfPresent(String.self, forKey: .username)
        password = try change(.password); privateKey = try change(.privateKey)
        privateKeyPassphrase = try change(.privateKeyPassphrase); tlsCertificate = try change(.tlsCertificate)
        healthURL = try change(.healthURL)
        healthURLs = try c.decodeIfPresent([String].self, forKey: .healthURLs)
        reviewCardOnFetch = try c.decodeIfPresent(Bool.self, forKey: .reviewCardOnFetch)
        rules = try c.decodeIfPresent(DeployRulesDTO.self, forKey: .rules)
        if c.contains(.maxConnections) {
            maxConnections = try c.decodeNil(forKey: .maxConnections) ? .clear : .set(try c.decode(Int.self, forKey: .maxConnections))
        }
    }
}

// MARK: - Service

/// Rules shared by REST and MCP. Managing targets needs a person session and the `manage` role; the connection test and the
/// compare need `edit`; listing needs `read`. MCP additionally checks the grant (see `MCPDeployTools`).
struct DeployService: Sendable {
    let app: Application
    let user: User
    var db: any Database { app.db }

    private func access() -> ProjectAccess { ProjectAccess(user: user, db: db) }

    func target(_ id: UUID, role: ProjectRole) async throws -> DeployTarget {
        guard let t = try await DeployTarget.find(id, on: db) else { throw Abort(.notFound) }
        _ = try await access().project(t.projectID, role: role)
        return t
    }

    func list(projectID: UUID) async throws -> [DeployTarget] {
        _ = try await access().project(projectID, role: .read)
        return try await DeployTarget.query(on: db).filter(\.$projectID == projectID).sort(\.$name).sort(\.$id).all()
    }

    // MARK: Validation

    private static func validName(_ s: String) throws -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, t.count <= DeployLimits.maxName, !t.unicodeScalars.contains(where: { $0.value < 0x20 }) else {
            throw Abort(.badRequest, reason: "deploy_name_invalid")
        }
        return t
    }

    static func validHost(_ s: String) throws -> String {
        let t = s.trimmingCharacters(in: .whitespaces).lowercased()
        let allowed = Set("abcdefghijklmnopqrstuvwxyz0123456789.-:")
        guard !t.isEmpty, t.utf8.count <= DeployLimits.maxHost, t.allSatisfy({ allowed.contains($0) }), !t.hasPrefix("-"), !t.hasPrefix(".")
        else { throw Abort(.badRequest, reason: "deploy_host_invalid") }
        return t
    }

    private static func validUsername(_ s: String) throws -> String {
        guard !s.isEmpty, s.utf8.count <= DeployLimits.maxUsername, !s.unicodeScalars.contains(where: { $0.value < 0x20 || $0.value == 0x7f }) else {
            throw Abort(.badRequest, reason: "deploy_username_invalid")
        }
        return s
    }

    private static func validSecret(_ s: String) throws -> String {
        guard !s.isEmpty, s.utf8.count <= DeployLimits.maxSecret else { throw Abort(.badRequest, reason: "deploy_credentials_required") }
        return s
    }

    /// Checks every address of the host against `DeployNetworkPolicy` (ADR 0039): at save time and again before every connection.
    /// Returns the first permitted address; when the connection goes by name (`byName`, FTPS) every address must be permitted.
    /// Internal addresses are open to every account (Abnahme f-a5b894fb, Lino 2.12. 22:20); only what nobody needs as a target
    /// is refused: loopback, link-local, cloud metadata, reserved ranges (`blocked`) and this server itself (`ownServer`, unless
    /// the operator set `DEPLOY_ALLOW_OWN_SERVER=true`).
    @discardableResult
    func checkHostAllowed(_ host: String, port: Int, byName: Bool) async throws -> String {
        if app.deployAllowPrivateHosts { return host }
        let literal = host.contains(":") || host.allSatisfy({ $0.isNumber || $0 == "." })
        let addresses: [String], own: [String]
        // A name without an address is no lock but most often a typo (abnahme f-6b118920, Runde 2).
        do { addresses = literal ? [host] : try await app.deployAddresses(of: host, port: port) }
        catch { throw Abort(.badRequest, reason: DeployRefusal.unresolvable) }
        guard !addresses.isEmpty else { throw Abort(.badRequest, reason: DeployRefusal.unresolvable) }
        // The operator opened the server's own addresses (DEPLOY_ALLOW_OWN_SERVER=true): they count like any other address. Without
        // the list of its own addresses nothing connects; that switch is then the way out, so the code is the operator's.
        do { own = app.deployAllowOwnServer ? [] : try await app.deployServerAddresses() }
        catch { throw Abort(.badRequest, reason: DeployRefusal.ownServer) }
        let ownBytes = Set(own.compactMap(DeployNetworkPolicy.octets))
        let refusals = addresses.map { DeployNetworkPolicy.refusal($0, own: ownBytes) }
        let permitted = zip(addresses, refusals).filter { $0.1 == nil }.map(\.0)
        // By name one forbidden address spoils the target.
        if let first = permitted.first, !byName || permitted.count == addresses.count { return first }
        // What nobody can open wins over what the operator could open.
        throw Abort(.badRequest, reason: DeployRefusal.order.first(where: { refusals.contains($0) }) ?? DeployRefusal.blocked)
    }

    /// Where the transport connects: SFTP and plain FTP use the checked address (no second name lookup by rclone or
    /// ssh-keyscan, no DNS rebinding); FTPS keeps the name because the certificate check needs it (ADR 0039, limit).
    func connectAddress(_ t: DeployTarget) async throws -> String {
        let byName = DeployProtocol(rawValue: t.protocolName)?.usesTLS == true
        let checked = try await checkHostAllowed(t.host, port: t.port, byName: byName)
        return byName ? t.host : checked
    }

    func healthCheck(_ t: DeployTarget, url value: String) async throws -> Int {
        let url = try DeployHealthCheck.url(value, allowHTTP: app.deployAllowPrivateHosts && t.stage == "test")
        guard let host = DeployHealthCheck.host(url) else { throw DeployTransportError(code: "deploy_health_unreachable") }
        let port = url.port ?? (url.scheme == "https" ? 443 : 80)
        let address = try await checkHostAllowed(host, port: port, byName: false)
        return try await app.deployTransport.healthCheck(url, address: address)
    }

    // MARK: Create, change, delete

    func create(projectID: UUID, _ r: DeployTargetRequest) async throws -> DeployTarget {
        _ = try await access().project(projectID, role: .manage)
        let t = DeployTarget()
        t.id = UUID(); t.projectID = projectID; t.createdBy = try user.requireID()
        t.createdAt = Date(); t.updatedAt = t.createdAt
        guard let name = r.name, let stage = r.stage, let proto = r.protocolName, let host = r.host, let username = r.username else {
            throw Abort(.badRequest, reason: r.name == nil ? "deploy_name_invalid" : r.protocolName == nil ? "deploy_protocol_invalid"
                        : r.host == nil ? "deploy_host_invalid" : r.username == nil ? "deploy_username_invalid" : "deploy_stage_invalid")
        }
        let count = try await DeployTarget.query(on: db).filter(\.$projectID == projectID).count()
        guard count < DeployLimits.maxTargetsPerProject else { throw Abort(.badRequest, reason: "deploy_target_limit") }
        try await apply(r, to: t, name: name, stage: stage, proto: proto, host: host, username: username, creating: true)
        try await t.create(on: db)
        app.logger.info("deploy target created", metadata: ["target": .string(t.id!.uuidString), "protocol": .string(t.protocolName)])
        return t
    }

    func update(_ id: UUID, _ r: DeployTargetRequest) async throws -> DeployTarget {
        let t = try await target(id, role: .manage)
        try await apply(r, to: t, name: r.name ?? t.name, stage: r.stage ?? t.stage, proto: r.protocolName ?? t.protocolName,
                        host: r.host ?? t.host, username: r.username ?? t.username, creating: false)
        t.updatedAt = Date()
        try await t.save(on: db)
        return t
    }

    func delete(_ id: UUID) async throws {
        let t = try await target(id, role: .manage)
        try await t.delete(on: db)
    }

    /// Validates everything first, then writes the fields. Host, port, protocol and user are locked to the stored credentials:
    /// changing one of them needs a new password or key in the same request, so a stored secret can never be sent elsewhere.
    private func apply(_ r: DeployTargetRequest, to t: DeployTarget, name: String, stage: String, proto: String, host: String,
                       username: String, creating: Bool) async throws {
        let name = try Self.validName(name)
        guard ["test", "prod"].contains(stage) else { throw Abort(.badRequest, reason: "deploy_stage_invalid") }
        guard let protocolValue = DeployProtocol(rawValue: proto) else { throw Abort(.badRequest, reason: "deploy_protocol_invalid") }
        let host = try Self.validHost(host)
        let port: Int
        if let p = r.port { port = p } else if creating || proto != t.protocolName { port = protocolValue.defaultPort } else { port = t.port }
        guard (1...65_535).contains(port) else { throw Abort(.badRequest, reason: "deploy_port_invalid") }
        let basePath = r.basePath ?? (creating ? "" : t.basePath)
        guard DeployPath.isSafeBase(basePath) else { throw Abort(.badRequest, reason: "deploy_base_path_invalid") }
        let username = try Self.validUsername(username)
        var rulesDTO = r.rules ?? (creating ? DeployRulesDTO() : DeployRulesDTO.decode(t.rules))
        let rules = try rulesDTO.rules()
        rulesDTO.mappings = rules.mappings

        var certificate = creating ? nil : t.tlsCertificate
        switch r.tlsCertificate {
        case .keep: break
        case .clear: certificate = nil
        case .set(let pem): certificate = try DeployCertificate.validate(pem)
        }
        if !protocolValue.usesTLS { certificate = nil }

        var maxConnections = creating ? nil : t.maxConnections
        switch r.maxConnections {
        case .keep: break
        case .clear: maxConnections = nil
        case .set(let value): maxConnections = try Self.validMaxConnections(value)
        }
        if protocolValue == .sftp { maxConnections = nil }

        var checks = creating ? [] : t.healthURLs
        switch r.healthURL {
        case .keep: break
        case .clear: checks = []
        case .set(let value): checks = [value]
        }
        if let configured = r.healthURLs { checks = configured }
        guard checks.count <= 8, Set(checks).count == checks.count else { throw Abort(.badRequest, reason: "deploy_health_url_invalid") }
        let addresses = try checks.map { try DeployHealthCheck.url($0, allowHTTP: app.deployAllowPrivateHosts && stage == "test").absoluteString }
        let healthURL = addresses.isEmpty ? nil : addresses.joined(separator: "\n")

        // Secrets: the new state of password / key.
        var secret = DeploySecret()
        var secretChanged = false
        if case .set(let p) = r.password { secret.password = try Self.validSecret(p); secretChanged = true }
        if case .set(let k) = r.privateKey {
            guard protocolValue == .sftp, k.contains("PRIVATE KEY-----") else { throw Abort(.badRequest, reason: "deploy_private_key_invalid") }
            secret.privateKey = try Self.validSecret(k); secretChanged = true
            if case .set(let pass) = r.privateKeyPassphrase { secret.passphrase = try Self.validSecret(pass) }
        }
        if secret.password != nil, secret.privateKey != nil { throw Abort(.badRequest, reason: "deploy_credentials_ambiguous") }
        // `null` cannot leave a target without credentials: only allowed while the other kind is set in the same request.
        if case .clear = r.password, secret.privateKey == nil { throw Abort(.badRequest, reason: "deploy_credentials_required") }
        if case .clear = r.privateKey, secret.password == nil { throw Abort(.badRequest, reason: "deploy_credentials_required") }
        if case .set = r.privateKeyPassphrase, secret.privateKey == nil { throw Abort(.badRequest, reason: "deploy_private_key_invalid") }
        let endpointChanged = !creating && (host != t.host || port != t.port || proto != t.protocolName || username != t.username)
        if creating || endpointChanged {
            guard secretChanged else { throw Abort(.badRequest, reason: "deploy_credentials_required") }
        }
        try await checkHostAllowed(host, port: port, byName: protocolValue.usesTLS)

        if secretChanged {
            let ring = try app.requireSettingsRuntime().keyRing
            let sealed = try ring.sealDeploy(secret, targetID: try t.requireID(),
                                             endpoint: SettingsKeyRing.deployEndpoint(protocolName: proto, host: host, port: port, username: username))
            t.secretCiphertext = sealed.blob; t.secretKeyID = sealed.keyID
            t.authMethod = secret.privateKey != nil ? "key" : "password"
        }
        if creating || host != t.host || port != t.port || proto != t.protocolName || protocolValue != .sftp {
            t.hostKeyType = nil; t.hostKeyBase64 = nil
        }
        t.name = name; t.stage = stage; t.protocolName = proto; t.host = host; t.port = port; t.basePath = basePath
        t.healthURL = healthURL
        t.maxConnections = maxConnections
        if let value = r.reviewCardOnFetch { t.reviewCardOnFetch = value }
        t.username = username; t.tlsCertificate = certificate; t.rules = try rulesDTO.encoded()
        t.savedBy = try user.requireID()
    }

    static func validMaxConnections(_ value: Int) throws -> Int {
        guard (1...DeployLimits.maxConnections).contains(value) else { throw Abort(.badRequest, reason: "deploy_max_connections_invalid") }
        return value
    }

    /// The connection limit alone (MCP): endpoint and secrets stay as they are. `nil` removes the limit.
    func setMaxConnections(_ id: UUID, _ value: Int?) async throws -> DeployTarget {
        let t = try await target(id, role: .manage)
        guard t.protocolName != DeployProtocol.sftp.rawValue else { throw Abort(.badRequest, reason: "deploy_protocol_invalid") }
        t.maxConnections = try value.map(Self.validMaxConnections)
        t.updatedAt = Date()
        try await t.save(on: db)
        app.logger.info("deploy connection limit set", metadata: ["target": .string(id.uuidString)])
        return t
    }

    // MARK: Host key

    /// The person confirms the fingerprint they were shown; the server scans again and pins the key only if it still matches.
    func confirmHostKey(_ id: UUID, fingerprint: String) async throws -> DeployTarget {
        let t = try await target(id, role: .manage)
        guard t.protocolName == DeployProtocol.sftp.rawValue else { throw Abort(.badRequest, reason: "deploy_protocol_invalid") }
        let address = try await connectAddress(t)
        let offered: DeployHostKey
        do { offered = try await app.deployTransport.scanHostKey(host: address, port: t.port) }
        catch let e as DeployTransportError { throw Abort(.badGateway, reason: e.code) }
        guard offered.fingerprint == fingerprint else { throw Abort(.conflict, reason: "deploy_host_key_changed") }
        t.hostKeyType = offered.type; t.hostKeyBase64 = offered.base64; t.updatedAt = Date(); t.savedBy = try user.requireID()
        try await t.save(on: db)
        app.logger.info("deploy host key confirmed", metadata: ["target": .string(id.uuidString)])
        return t
    }

    // MARK: Connection test and compare

    func connection(_ t: DeployTarget, address: String) throws -> DeployConnection {
        let endpoint = SettingsKeyRing.deployEndpoint(protocolName: t.protocolName, host: t.host, port: t.port, username: t.username)
        let secret = try app.requireSettingsRuntime().keyRing.openDeploy(t.secretCiphertext, keyID: t.secretKeyID, targetID: try t.requireID(), endpoint: endpoint)
        return DeployConnection(protocolName: t.protocolName, host: address, port: t.port, basePath: t.basePath, username: t.username,
                                password: secret.password, privateKey: secret.privateKey, passphrase: secret.passphrase,
                                hostKey: t.hostKey, tlsCertificate: t.tlsCertificate, maxConnections: t.maxConnections)
    }

    func failure(_ t: DeployTarget, _ code: String, _ action: String) -> String {
        app.logger.info("deploy \(action) failed", metadata: ["target": .string(t.id?.uuidString ?? "-"), "code": .string(code)])
        return code
    }

    /// Before the host key is confirmed nothing logs in: the answer carries the offered key for the person to confirm.
    func test(_ id: UUID, forPerson: Bool) async throws -> DeployTestResult {
        let t = try await target(id, role: .edit)
        do {
            let address = try await connectAddress(t)
            if t.protocolName == DeployProtocol.sftp.rawValue, t.hostKey == nil {
                let offered = try? await app.deployTransport.scanHostKey(host: address, port: t.port)
                return DeployTestResult(ok: false, code: offered == nil ? failure(t, "deploy_unreachable", "test") : "deploy_host_key_unconfirmed", files: nil,
                                        offeredHostKey: forPerson ? offered.map { DeployOfferedHostKey(type: $0.type, fingerprint: $0.fingerprint) } : nil)
            }
            let conn = try connection(t, address: address)
            let files = try await app.deployTransport.list(conn)
            // Card A6B8A6E0: reading alone proved nothing about uploads. A small file under the base path, removed right away.
            let probe = ".todolino-schreibtest-\(UUID().uuidString.prefix(8).lowercased()).txt"
            var timeKept = true
            do {
                timeKept = try await app.deployTransport.upload(conn, files: [DeployUploadFile(path: probe, data: Data("Todolino Schreibtest\n".utf8))]).timeKept
            } catch let e as DeployTransportError {
                return DeployTestResult(ok: false, code: failure(t, e.code, "test"), files: files.count, offeredHostKey: nil, read: true, write: false,
                                        step: DeployStep.of(e.code, during: "write"), failedFolder: e.path.map(DeployStep.folder(of:)))
            }
            // Writing worked; removing the probe again is its own step (abnahme f-6b118920, Runde 2).
            do {
                try await app.deployTransport.delete(conn, paths: [probe])
            } catch let e as DeployTransportError {
                return DeployTestResult(ok: false, code: failure(t, e.code, "test"), files: files.count, offeredHostKey: nil, read: true, write: true,
                                        delete: false, step: "delete", failedFolder: e.path.map(DeployStep.folder(of:)), timeKept: timeKept)
            }
            app.logger.info("deploy test ok", metadata: ["target": .string(id.uuidString)])
            return DeployTestResult(ok: true, code: nil, files: files.count, offeredHostKey: nil, read: true, write: true, delete: true, timeKept: timeKept)
        } catch let e as DeployTransportError {
            return DeployTestResult(ok: false, code: failure(t, e.code, "test"), files: nil, offeredHostKey: nil, read: false, write: false,
                                    step: DeployStep.of(e.code, during: "login"))
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) {
            return DeployTestResult(ok: false, code: failure(t, e.reason, "test"), files: nil, offeredHostKey: nil)
        }
    }

    static func validManifest(_ files: [DeployManifestEntry]) throws -> [String: DeployManifestEntry] {
        guard files.count <= DeployLimits.maxManifest else { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
        var out: [String: DeployManifestEntry] = [:]
        let hex = Set("0123456789abcdef")
        for f in files {
            let sha = f.sha256.lowercased()
            // The upper bound keeps every sum and factor of sizes below within Int.
            guard DeployPath.isSafeRelative(f.path, allowEmpty: false), f.size >= 0, f.size <= DeployLimits.maxFileSize, sha.count == 64, sha.allSatisfy({ hex.contains($0) }),
                  out[f.path] == nil, f.eol.map({ ["lf", "crlf", "keep"].contains($0) }) ?? true else { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
            out[f.path] = DeployManifestEntry(path: f.path, size: f.size, sha256: sha, eol: f.eol)
        }
        return out
    }

    func compare(_ id: UUID, request: DeployCompareRequest) async throws -> DeployCompareResult {
        let t = try await target(id, role: .edit)
        guard request.files == nil || (request.ref == nil && request.repository == nil) else { throw Abort(.badRequest, reason: "deploy_source_ambiguous") }
        let manifest = try request.files.map(Self.validManifest)
        let rules = try DeployRulesDTO.decode(t.rules).rules()
        guard t.protocolName != DeployProtocol.sftp.rawValue || t.hostKey != nil else {
            return DeployCompareResult(ok: false, code: "deploy_host_key_unconfirmed", summary: nil, files: nil)
        }
        do {
            // The repository first: the server is not asked while there is nothing to compare it with.
            let source = manifest == nil ? try await githubSource(t, repository: request.repository, ref: request.ref) : nil
            let conn = try connection(t, address: try await connectAddress(t))
            let listed = try await app.deployTransport.list(conn)
            let last = try await DeployUploadService(app: app, user: user).knowledge(id, endpoint: DeployUploadService.endpointDigest(t))
            var result = try await Self.compare(repo: manifest ?? source?.files ?? [:], server: listed, rules: rules,
                                               last: last) { paths in
                try await app.deployTransport.read(conn, paths: paths)
            }
            result.source = source?.info
            if let source, let head = source.committedAt, var files = result.files {
                // Card 2A06456E/FCA347CA: a file Todolino never wrote is old when the server copy is not newer than its last commit.
                let iso = ISO8601DateFormatter()
                let unknown = files.compactMap { f in
                    f.uploadState == "conflict" && f.serverSize != nil && f.held == nil && last[f.serverPath] == nil
                        ? f.serverModified.flatMap(iso.date(from:)).map { (serverPath: f.serverPath, repoPath: f.path, modified: $0) } : nil
                }
                let dates = await DeployHistory.fileDates(unknown, client: source.client, commit: source.info.commit, head: head)
                let old = Set(unknown.filter { file in dates[file.serverPath].map { file.modified <= $0 } ?? false }.map(\.serverPath))
                for i in files.indices where old.contains(files[i].serverPath) { files[i].uploadState = "older" }
                result.files = files
            }
            if let source, var files = result.files {
                // Card 6D52838B: a conflict whose server content is a version from the history of the commit is an old state.
                var budget = DeployHistory.compareBytes
                let conflicts = files.filter { $0.uploadState == "conflict" && $0.held == nil && $0.serverSize != nil }
                    .prefix(DeployHistory.compareFiles).filter { file in
                        guard let size = file.serverSize, size <= min(DeployLimits.maxReadFile, budget) else { return false }
                        budget -= size
                        return true
                    }
                if !conflicts.isEmpty {
                    let contents = try await app.deployTransport.read(conn, paths: conflicts.map(\.serverPath))
                    let read = conflicts.compactMap { f in contents[f.serverPath].map { (serverPath: f.serverPath, repoPath: f.path, data: $0) } }
                    let known = await DeployHistory.known(read, client: source.client, commit: source.info.commit)
                    // Card DE32C0E7: taken over from a closed server pull request is as good as known.
                    let pulled = await pulledOutcome(id, projectID: t.projectID, repository: source.info.repository, commit: source.info.commit, uploaded: last, files: read)
                    for i in files.indices where known.contains(files[i].serverPath) || pulled.takenIn[files[i].serverPath] != nil {
                        files[i].uploadState = "older"
                        files[i].takenOverIn = pulled.takenIn[files[i].serverPath]
                    }
                    result.files = files
                }
            }
            if let source, var files = result.files {
                try await Self.holdSecretContent(&files, source: source)
                result.files = files
            }
            if let source {
                let excluded = source.files.keys.filter { rules.isExcluded($0) }
                result.excludedCount = excluded.count
                result.excludedPaths = Array(excluded.sorted().prefix(12))
                if request.inspectDependencies == true {
                    let recovered = try await DeployUploadService(app: app, user: user)
                        .rolledBackHealthPaths(id, endpoint: DeployUploadService.endpointDigest(t), commit: source.info.commit)
                    let available = Set(listed.map(\.path))
                    var remainingBytes = 2 * 1024 * 1024
                    var remainingFiles = 100
                    var files = result.files ?? []
                    for i in files.indices where files[i].status != "same" && files[i].held == nil {
                        if recovered.contains(files[i].serverPath) { files[i].wasRolledBack = true }
                        guard files[i].serverPath.lowercased().hasSuffix(".php"),
                              let entry = source.files[files[i].path], let blob = entry.gitBlob else { continue }
                        guard remainingFiles > 0, entry.size <= min(remainingBytes, DeployDiff.maxBytes) else {
                            result.dependencyInspectionIncomplete = true
                            continue
                        }
                        remainingFiles -= 1
                        remainingBytes -= entry.size
                        try Task.checkCancellation()
                        guard let content = try? await source.client.blob(blob) else {
                            try Task.checkCancellation()
                            result.dependencyInspectionIncomplete = true
                            continue
                        }
                        let file = DeployUploadFile(path: files[i].serverPath, data: content)
                        let missing = DeployPHPDependencies.requiredPaths(in: file).compactMap { candidates in
                            candidates.contains(where: available.contains) || rules.keepsOut(candidates) ? nil : candidates.first
                        }
                        if !missing.isEmpty { files[i].requiredUploads = Array(Set(missing)).sorted() }
                    }
                    // Bound optional history requests. GitHub may also omit history for a path.
                    let dated = files.indices.filter { files[$0].status != "same" && files[$0].repoSize != nil && files[$0].held == nil }.prefix(24)
                    let client = source.client
                    let commit = source.info.commit
                    let dates = await withTaskGroup(of: (Int, String?).self) { group in
                        for i in dated {
                            let path = files[i].path
                            group.addTask { (i, try? await client.lastChange(of: path, at: commit)) }
                        }
                        var dates: [(Int, String?)] = []
                        for await date in group { dates.append(date) }
                        return dates
                    }
                    for (i, date) in dates { files[i].repoModified = date }
                    result.files = files
                }
            }
            if var files = result.files {
                try await markPulled(id, projectID: t.projectID, files: &files)
                result.files = files
            }
            app.logger.info("deploy compare ok", metadata: ["target": .string(id.uuidString), "files": .stringConvertible(result.files?.count ?? 0)])
            return result
        } catch let e as GitHubError {
            logGitHub(t, e)
            return DeployCompareResult(ok: false, code: e.code, summary: nil, files: nil)
        } catch let e as DeployTransportError {
            return DeployCompareResult(ok: false, code: failure(t, e.code, "compare"), summary: nil, files: nil)
        } catch let e as any AbortError where DeployRefusal.codes.contains(e.reason) {
            return DeployCompareResult(ok: false, code: failure(t, e.reason, "compare"), summary: nil, files: nil)
        }
    }

    /// Card FCA347CA: what the plan would drop for its content is already held in the compare. Same check, same bounds as a plan;
    /// a file beyond them or one GitHub does not answer for stays open and the plan names it.
    private static func holdSecretContent(_ files: inout [DeployCompareFile], source: DeployGitSource) async throws {
        var budget = DeployUploadLimits.maxContent
        var open: [(index: Int, blob: String, config: Bool)] = []
        for (i, file) in files.enumerated() where file.status != "same" && file.held == nil && open.count < DeployUploadLimits.maxPlanFiles {
            guard let entry = source.files[file.path], file.repoSize != nil, let blob = entry.gitBlob,
                  entry.size <= min(DeployUploadLimits.maxFile, budget) else { continue }
            budget -= entry.size
            open.append((i, blob, DeploySecretGuard.isConfigLike(file.serverPath) || DeploySecretGuard.isConfigLike(file.path)))
        }
        let client = source.client
        for start in stride(from: 0, to: open.count, by: 8) {
            try Task.checkCancellation()
            let held = await withTaskGroup(of: (Int, Bool).self) { group in
                for item in open[start..<min(start + 8, open.count)] {
                    let paths = (files[item.index].serverPath, files[item.index].path)
                    group.addTask {
                        let key = "\(item.blob) \(item.config)"
                        if let known = await DeploySecretVerdicts.shared.verdict(key) { return (item.index, known) }
                        guard let data = try? await client.blob(item.blob) else { return (item.index, false) }
                        let secret = DeploySecretGuard.containsSecret(path: paths.0, data: data) || DeploySecretGuard.containsSecret(path: paths.1, data: data)
                        await DeploySecretVerdicts.shared.keep(secret, for: key)
                        return (item.index, secret)
                    }
                }
                return await group.reduce(into: [Int]()) { if $1.1 { $0.append($1.0) } }
            }
            for i in held { files[i].held = "secret_content" }
        }
    }

    static func sha256(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }

    /// Without line ending differences: CRLF -> LF. Only for text (no NUL byte) up to `textCompareBytes`.
    static func normalized(_ data: Data) -> Data? {
        guard data.count <= DeployLimits.textCompareBytes, !data.contains(0) else { return nil }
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

    /// Pure compare: repo manifest against the server listing, after rules and mappings. Reads only files whose status
    /// depends on the content (equal size, or a server file that may only differ in line endings).
    static func compare(repo: [String: DeployManifestEntry], server listed: [DeployRemoteFile], rules: DeployRules,
                        last: [String: DeployManifestState] = [:],
                        read: ([String]) async throws -> [String: Data]) async throws -> DeployCompareResult {
        var wanted: [String: (repoPath: String, entry: DeployManifestEntry)] = [:]   // server path -> repo file
        for (path, entry) in repo where !rules.isExcluded(path) {
            // Overlapping mappings: only the repo file the server path maps back to counts (deterministic, ADR 0039).
            if let s = rules.serverPath(forRepo: path), rules.repoPath(forServer: s) == path { wanted[s] = (path, entry) }
        }
        var onServer: [String: Int] = [:], modified: [String: Date] = [:]
        let iso = ISO8601DateFormatter()
        for f in listed where DeployPath.isSafeRelative(f.path, allowEmpty: false) {
            onServer[f.path] = f.size
            if let date = f.modified { modified[f.path] = date }
        }

        var files: [DeployCompareFile] = []
        var toRead = Set<String>()
        var readBudget = DeployLimits.maxReadTotal
        var unverified = Set<String>()
        for (serverPath, (_, entry)) in wanted.sorted(by: { $0.key < $1.key }) {
            guard let size = onServer[serverPath] else { continue }
            // A file read from GitHub may be stored with CRLF: then the server copy can also be the smaller one.
            let mayBeEqual = size == entry.size || (size <= DeployLimits.textCompareBytes && size <= entry.size * 2 + 2
                && (size > entry.size || (entry.gitBlob != nil && entry.size <= size * 2 + 2)))
            guard mayBeEqual || last[serverPath] != nil else { continue }
            if size > DeployLimits.maxReadFile || size > readBudget { unverified.insert(serverPath); continue }
            readBudget -= size
            toRead.insert(serverPath)
        }
        let contents = toRead.isEmpty ? [:] : try await read(toRead.sorted())

        var summary = DeployCompareSummary()
        for (serverPath, (repoPath, entry)) in wanted {
            guard let size = onServer[serverPath] else {
                summary.new += 1
                files.append(DeployCompareFile(path: repoPath, serverPath: serverPath, status: "new", repoSize: entry.size, serverSize: nil,
                                               held: DeployCompareFile.heldReason(repo: repoPath, server: serverPath),
                                               uploadState: last[serverPath] == nil ? "new" : "conflict"))
                continue
            }
            var status = "changed"
            if unverified.contains(serverPath) {
                status = "unverified"
            } else if toRead.contains(serverPath) {
                if let data = contents[serverPath] {
                    if entry.matchesIgnoringLineEndings(data) { status = "same" }
                } else { status = "unverified" }
            }
            switch status {
            case "same": summary.same += 1
            case "unverified": summary.unverified += 1
            default: summary.changed += 1
            }
            let uploadState: String?
            switch status {
            case "same": uploadState = nil
            case "unverified": uploadState = "unverified"
            default:
                if let known = last[serverPath] {
                    uploadState = contents[serverPath].map(sha256) == known.sha256 ? "changed" : "conflict"
                } else {
                    uploadState = "conflict"
                }
            }
            files.append(DeployCompareFile(path: repoPath, serverPath: serverPath, status: status, repoSize: entry.size, serverSize: size,
                                           serverModified: modified[serverPath].map(iso.string(from:)),
                                           held: DeployCompareFile.heldReason(repo: repoPath, server: serverPath), uploadState: uploadState))
        }
        for (serverPath, size) in onServer where wanted[serverPath] == nil {
            // Only files the target would manage: inside a mapping, not excluded, and mapping back to the same server path.
            guard let repoPath = rules.repoPath(forServer: serverPath), !rules.isExcluded(repoPath),
                  rules.serverPath(forRepo: repoPath) == serverPath, repo[repoPath] == nil else { continue }
            summary.serverOnly += 1
            files.append(DeployCompareFile(path: repoPath, serverPath: serverPath, status: "serverOnly", repoSize: nil, serverSize: size,
                                           serverModified: modified[serverPath].map(iso.string(from:)), held: DeployCompareFile.heldReason(repo: repoPath, server: serverPath)))
        }
        files.sort { $0.path < $1.path }
        return DeployCompareResult(ok: true, code: nil, summary: summary, files: files)
    }
}

// MARK: - REST

struct DeployController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let p = routes.grouped("v1", "projects", ":id", "deploy-targets")
        p.get(use: list)
        p.post(use: create)
        let t = routes.grouped("v1", "deploy-targets", ":targetID")
        t.get(use: get)
        t.patch(use: update)
        t.delete(use: remove)
        t.post("host-key", use: hostKey)
        t.post("test", use: test)
        // Repositories and branches the compare can choose from (persons only).
        t.get("github", use: github)
        // Excludes and mappings from PhpStorm's .idea/deployment.xml (card 2A06456E): a preview, persons with manage only.
        t.on(.POST, "phpstorm", body: .collect(maxSize: "2mb"), use: phpStorm)
        t.post("diff", use: diff)
        // A whole repo manifest (up to DeployLimits.maxManifest entries, ~100 bytes each) is far above the default 256 kB body
        // limit; 16 MB holds 50 000 entries with paths of up to ~250 characters on average.
        t.on(.POST, "compare", body: .collect(maxSize: "16mb"), use: compare)
        // Pull (phase 2a, ADR 0041): same manifest, the answer carries file contents (up to 16 MB).
        t.on(.POST, "pull", body: .collect(maxSize: "16mb"), use: pull)
        // Pull request through the GitHub App (phase 2b, ADR 0042): same manifest.
        t.on(.POST, "pull-request", body: .collect(maxSize: "16mb"), use: pullRequest)
    }

    // `requireUser` accepts person sessions only: OAuth access tokens (MCP connections) are 401 here.
    private func service(_ req: Request) async throws -> DeployService { DeployService(app: req.application, user: try await req.requireUser()) }
    private func id(_ req: Request, _ name: String) throws -> UUID {
        guard let id = req.parameters.get(name, as: UUID.self) else { throw Abort(.notFound) }
        return id
    }

    @Sendable func list(_ req: Request) async throws -> DeployTargetsResponse {
        DeployTargetsResponse(items: try await service(req).list(projectID: try id(req, "id")).map(DeployTargetDTO.init))
    }
    @Sendable func create(_ req: Request) async throws -> Response {
        let s = try await service(req)
        let t = try await s.create(projectID: try id(req, "id"), try req.content.decode(DeployTargetRequest.self))
        return try await DeployTargetDTO(t).encodeResponse(status: .created, for: req)
    }
    @Sendable func get(_ req: Request) async throws -> DeployTargetDTO { try DeployTargetDTO(try await service(req).target(try id(req, "targetID"), role: .read)) }
    @Sendable func update(_ req: Request) async throws -> DeployTargetDTO {
        let s = try await service(req)
        return try DeployTargetDTO(try await s.update(try id(req, "targetID"), try req.content.decode(DeployTargetRequest.self)))
    }
    @Sendable func remove(_ req: Request) async throws -> HTTPStatus {
        try await service(req).delete(try id(req, "targetID"))
        return .noContent
    }
    @Sendable func hostKey(_ req: Request) async throws -> DeployTargetDTO {
        let s = try await service(req)
        return try DeployTargetDTO(try await s.confirmHostKey(try id(req, "targetID"), fingerprint: try req.content.decode(DeployHostKeyRequest.self).fingerprint))
    }
    @Sendable func test(_ req: Request) async throws -> DeployTestResult { try await service(req).test(try id(req, "targetID"), forPerson: true) }
    @Sendable func compare(_ req: Request) async throws -> DeployCompareResult {
        let s = try await service(req)
        let body: DeployCompareRequest
        do { body = try req.content.decode(DeployCompareRequest.self) } catch { throw Abort(.badRequest, reason: "deploy_manifest_invalid") }
        return try await s.compare(try id(req, "targetID"), request: body)
    }
}
