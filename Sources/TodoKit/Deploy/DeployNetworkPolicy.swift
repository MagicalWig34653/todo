import Foundation
import NIOCore
import Vapor

/// Which addresses a deploy target may use (ADR 0039, addenda "Interne Ziele" and "Sperren nur bei echtem Schaden"). Public and
/// internal addresses (10/8, 172.16/12, 192.168/16, 100.64/10, fc00::/7) are open to every account, no release, no administrator.
/// Loopback, link-local, cloud metadata and reserved ranges are never allowed: a project member could otherwise reach Todolino or
/// its database through a target. The server's own addresses are refused too, unless its operator sets `DEPLOY_ALLOW_OWN_SERVER=true`
/// (sites on the same host as Todolino, abnahme f-6b118920). The outgoing webhook keeps its own list (`WebhookTarget`); nothing
/// here opens it. `security.deployPrivateTargets` (release list of the earlier rule) is still accepted and has no effect.
enum DeployAddressClass: Equatable, Sendable { case open, internalAddress, forbidden }

/// The reason codes of a refused target.
enum DeployRefusal {
    /// Never allowed, nobody can open them; each names its reason (abnahme f-6b118920, Runde 2): loopback (127/8, 0/8, ::1, ::),
    /// cloud metadata, link-local (169.254/16, fe80::/10) and everything else that is reserved (`blocked`: multicast, documentation
    /// and test ranges, IPv6 forms that hide an IPv4 address).
    static let loopback = "deploy_target_loopback"
    static let metadata = "deploy_target_metadata"
    static let linkLocal = "deploy_target_link_local"
    static let blocked = "deploy_target_blocked"
    /// The name does not resolve (often a typo). No lock: the person fixes the host.
    static let unresolvable = "deploy_target_unresolvable"
    /// An address of the Todolino server itself. Its operator can open these with `DEPLOY_ALLOW_OWN_SERVER=true` (abnahme f-6b118920).
    static let ownServer = "deploy_target_own_server"
    /// No longer given (internal addresses are open); kept so that clients and stored plans of older versions still read.
    static let notAllowed = "deploy_target_not_allowed"
    static let codes: Set<String> = [loopback, metadata, linkLocal, blocked, unresolvable, ownServer, notAllowed]
    /// For a name with several refused addresses: what nobody can open before what the operator could open.
    static let order = [metadata, loopback, linkLocal, blocked, ownServer]
}

struct DeployNetwork: Sendable, Equatable {
    let bytes: [UInt8]
    let prefix: Int

    func contains(_ address: [UInt8]) -> Bool {
        guard address.count == bytes.count else { return false }
        return (0..<prefix).allSatisfy { bit in (address[bit / 8] ^ bytes[bit / 8]) & (0x80 >> (bit % 8)) == 0 }
    }

    /// `address` or `address/prefix`; nil when it is neither.
    static func parse(_ text: String) -> DeployNetwork? {
        let parts = text.split(separator: "/", omittingEmptySubsequences: false)
        guard parts.count <= 2, let bytes = DeployNetworkPolicy.octets(String(parts[0])) else { return nil }
        guard parts.count == 2 else { return DeployNetwork(bytes: bytes, prefix: bytes.count * 8) }
        guard !parts[1].isEmpty, parts[1].allSatisfy({ $0.isASCII && $0.isNumber }), let prefix = Int(parts[1]),
              prefix <= bytes.count * 8 else { return nil }
        return DeployNetwork(bytes: bytes, prefix: prefix)
    }
}

/// An entry of the allow list that is neither a host name nor a private address or network.
struct DeployPrivateEntryInvalid: Error, Sendable { let entry: String }

/// The parsed allow list.
struct DeployPrivateTargets: Sendable, Equatable {
    var hosts: Set<String> = []
    var networks: [DeployNetwork] = []

    /// The only ranges an entry can open. Everything else is public (needs no release) or never allowed.
    static let openable: [DeployNetwork] = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "fc00::/7"]
        .map { DeployNetwork.parse($0)! }

    init() {}

    /// Comma-separated host names, addresses and CIDR networks.
    init(parsing list: String) throws {
        for raw in list.split(separator: ",") {
            let entry = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if entry.isEmpty { continue }
            if let network = DeployNetwork.parse(entry) {
                guard Self.openable.contains(where: { network.prefix >= $0.prefix && $0.contains(network.bytes) }) else {
                    throw DeployPrivateEntryInvalid(entry: entry)
                }
                networks.append(network)
            } else {
                guard Self.isHostName(entry) else { throw DeployPrivateEntryInvalid(entry: entry) }
                hosts.insert(Self.bare(entry))
            }
        }
    }

    private static func bare(_ host: String) -> String { host.hasSuffix(".") ? String(host.dropLast()) : host }

    private static func isHostName(_ s: String) -> Bool {
        let name = bare(s)
        guard !name.isEmpty, name.utf8.count <= 253, name != "localhost", !name.hasSuffix(".localhost"),
              !name.allSatisfy({ $0.isNumber || $0 == "." }) else { return false }
        return name.split(separator: ".", omittingEmptySubsequences: false).allSatisfy { label in
            !label.isEmpty && label.count <= 63 && !label.hasPrefix("-") && !label.hasSuffix("-")
                && label.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
        }
    }

    /// Released by its name as written in the target, or by the address it stands for.
    func releases(host: String, address: [UInt8]) -> Bool {
        hosts.contains(Self.bare(host.lowercased())) || networks.contains { $0.contains(address) }
    }
}

enum DeployNetworkPolicy {
    /// Cloud metadata services that live inside the openable ranges: AWS (fd00:ec2::/32), Google (fd20:ce::254) and
    /// Alibaba (100.100.100.200).
    private static let metadata: [DeployNetwork] = ["fd00:ec2::/32", "fd20:ce::254", "100.100.100.200"].map { DeployNetwork.parse($0)! }

    static func classify(_ address: String, own: Set<[UInt8]>) -> DeployAddressClass {
        guard let bytes = octets(address), !own.contains(bytes), !metadata.contains(where: { $0.contains(bytes) }) else { return .forbidden }
        if DeployPrivateTargets.openable.contains(where: { $0.contains(bytes) }) { return .internalAddress }
        return WebhookTarget.isBlocked(address) ? .forbidden : .open
    }

    /// nil: any account may connect to `address`; otherwise the reason code. An address of the server that would otherwise be
    /// open is `ownServer`; what is forbidden anyway stays `blocked`.
    static func refusal(_ address: String, own: Set<[UInt8]>) -> String? {
        guard classify(address, own: own) == .forbidden else { return nil }
        return classify(address, own: []) == .forbidden ? fixedReason(address) : DeployRefusal.ownServer
    }

    /// Which fixed lock a forbidden address falls under. An IPv4-mapped address (::ffff:a.b.c.d) counts as the address it maps.
    static func fixedReason(_ address: String) -> String {
        guard var b = octets(address) else { return DeployRefusal.blocked }
        if b.count == 16, b[0..<10].allSatisfy({ $0 == 0 }), b[10] == 0xff, b[11] == 0xff {
            let v4 = Array(b[12...])
            // A mapped internal or public address is no loopback or link-local; it stays a reserved spelling.
            guard v4[0] == 127 || v4[0] == 0 || (v4[0] == 169 && v4[1] == 254) || metadata.contains(where: { $0.contains(v4) }) else { return DeployRefusal.blocked }
            b = v4
        }
        if metadata.contains(where: { $0.contains(b) }) || b == [169, 254, 169, 254] { return DeployRefusal.metadata }
        if b.count == 4 {
            if b[0] == 127 || b[0] == 0 { return DeployRefusal.loopback }
            if b[0] == 169, b[1] == 254 { return DeployRefusal.linkLocal }
        } else {
            if b[0..<15].allSatisfy({ $0 == 0 }), b[15] <= 1 { return DeployRefusal.loopback }
            if b[0] == 0xfe, (b[1] & 0xc0) == 0x80 { return DeployRefusal.linkLocal }
        }
        return DeployRefusal.blocked
    }

    static func octets(_ ip: String) -> [UInt8]? {
        var host = ip
        if let zone = host.firstIndex(of: "%") { host = String(host[..<zone]) }
        var v4 = in_addr()
        if inet_pton(AF_INET, host, &v4) == 1 { return withUnsafeBytes(of: &v4) { Array($0) } }
        var v6 = in6_addr()
        if inet_pton(AF_INET6, host, &v6) == 1 { return withUnsafeBytes(of: &v6) { Array($0) } }
        return nil
    }
}

struct SystemDeployResolver: DeployHostResolver {
    func addresses(host: String, port: Int) async throws -> [String] {
        let found = await OutboundGuard.addresses(host: host, port: port)
        guard !found.isEmpty else { throw OutboundUnresolvable() }
        return found
    }
}

extension Application {
    private struct DeployResolverKey: StorageKey { typealias Value = any DeployHostResolver }
    private struct DeployOwnKey: StorageKey { typealias Value = @Sendable () async -> [String] }

    var deployResolver: any DeployHostResolver {
        get { storage[DeployResolverKey.self] ?? SystemDeployResolver() }
        set { storage[DeployResolverKey.self] = newValue }
    }

    /// Tests only: replaces the detection of the server's own addresses.
    var deployOwnAddresses: (@Sendable () async -> [String])? {
        get { storage[DeployOwnKey.self] }
        set { storage[DeployOwnKey.self] = newValue }
    }

    func deployAddresses(of host: String, port: Int) async throws -> [String] {
        let resolver = deployResolver
        return try await WebhookResolution.bounded(timeout: webhookResolveTimeout) { try await resolver.addresses(host: host, port: port) }
    }

    /// The addresses of this server: every network interface, plus whatever its public names (RP_ORIGIN, OAUTH_ISSUER)
    /// resolve to. Throws when the interfaces cannot be read (then no connection is made).
    func deployServerAddresses() async throws -> [String] {
        if let provider = deployOwnAddresses { return await provider() }
        var own = try System.enumerateDevices().compactMap { $0.address?.ipAddress }
        let urls = [settings.relyingPartyOrigin, settings.oauthIssuer]
        for name in Set(urls.compactMap { URLComponents(string: $0)?.host }) {
            let bare = name.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
            if DeployNetworkPolicy.octets(bare) != nil { own.append(bare); continue }
            // A public name this server cannot resolve itself adds nothing; the interface addresses still count.
            own += (try? await deployAddresses(of: bare, port: 443)) ?? []
        }
        return own
    }
}
