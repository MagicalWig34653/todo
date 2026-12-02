import Foundation
import Vapor

enum DeployHealthCheck {
    static func host(_ url: URL) -> String? {
        url.host.map { $0.trimmingCharacters(in: CharacterSet(charactersIn: "[]")) }
    }

    static func url(_ value: String, allowHTTP: Bool) throws -> URL {
        let invalid = Abort(.badRequest, reason: "deploy_health_url_invalid")
        guard value.utf8.count <= 1024, !value.contains(where: { $0.isWhitespace || $0.isNewline }),
              let parts = URLComponents(string: value), let url = parts.url,

              parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
              let name = host(url), (try? DeployService.validHost(name)) != nil,
              parts.port.map({ (1...65535).contains($0) }) ?? true else { throw invalid }
        let localTestAddress = ["127.0.0.1", "::1", "localhost"].contains(name)
        guard parts.scheme == "https" || (allowHTTP && parts.scheme == "http" && localTestAddress) else { throw invalid }
        // Reject non-canonical numeric hosts, which curl can interpret without doing a name lookup.
        let labels = name.lowercased().split(separator: ".")
        if labels.allSatisfy({ $0.allSatisfy(\.isNumber) || $0.hasPrefix("0x") }) || name.contains(":") {
            guard DeployNetworkPolicy.octets(name) != nil else { throw invalid }
        }
        return url
    }

    /// Keep the URL's host for TLS validation and connect only to the address vetted by DeployNetworkPolicy.
    /// No credentials, proxies, redirects, URL globbing or response content are used.
    static func status(_ url: URL, address: String) async throws -> Int {
        guard let curl = RcloneDeployTransport.binary("DEPLOY_CURL", "curl") else {
            throw DeployTransportError(code: "deploy_health_unreachable")
        }
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("deploy-health-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? FileManager.default.removeItem(at: directory) }
        let port = url.port ?? (url.scheme == "https" ? 443 : 80)
        let pinned = address.contains(":") ? "[\(address)]" : address
        let connection = ["--connect-to", "::\(pinned):\(port)"]
        let result = try await RcloneDeployTransport.run(curl, ["--disable", "--silent", "--show-error", "--globoff",
            "--noproxy", "*", "--proto", "=http,https", "--max-time", "8", "--output", "/dev/null", "--write-out", "%{http_code}"]
            + connection + ["--url", url.absoluteString], dir: directory, timeout: 10)
        guard result.status == 0, let status = Int(String(decoding: result.stdout, as: UTF8.self)), (100...599).contains(status) else {
            throw DeployTransportError(code: "deploy_health_unreachable")
        }
        return status
    }
}
