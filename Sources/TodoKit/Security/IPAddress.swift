import Foundation

/// The one numeric address parser. It only parses; which addresses are refused stays with each rule set
/// (`OutboundGuard` for SMTP/S3, `WebhookTarget`, `DeployNetworkPolicy`; ADR 0025, 0045).
enum IPAddress {
    /// 4 or 16 bytes of an IPv4 or IPv6 literal, nil otherwise. A surrounding pair of square brackets and then a zone
    /// (`%en0`) are ignored.
    static func octets(_ ip: String) -> [UInt8]? {
        var host = ip
        if host.hasPrefix("["), host.hasSuffix("]") { host = String(host.dropFirst().dropLast()) }
        if let zone = host.firstIndex(of: "%") { host = String(host[..<zone]) }
        var v4 = in_addr()
        if inet_pton(AF_INET, host, &v4) == 1 { return withUnsafeBytes(of: &v4) { Array($0) } }
        var v6 = in6_addr()
        if inet_pton(AF_INET6, host, &v6) == 1 { return withUnsafeBytes(of: &v6) { Array($0) } }
        return nil
    }
}
