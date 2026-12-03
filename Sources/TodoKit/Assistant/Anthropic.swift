import AsyncHTTPClient
import Foundation
import NIOCore
import NIOFoundationCompat
import NIOHTTP1
import Vapor

// Anthropic Messages API over plain HTTPS (ADR 0049). There is no official Anthropic SDK for Swift, so the server sends the
// documented JSON itself. The key comes only from the environment or a Docker secret (`ANTHROPIC_API_KEY_FILE`); it is never
// stored in the database, shown in the PWA or written to a log.

struct AnthropicConfig: Sendable, Equatable {
    let apiKey: String
    /// Without trailing slash. `https://api.anthropic.com` unless a test double is named.
    let baseURL: String

    /// nil = no usable key: the chat assistant stays off and everything works as before.
    static func fromEnvironment(get: (String) -> String?) -> AnthropicConfig? {
        let raw = (try? RuntimeEnvironment.value("ANTHROPIC_API_KEY", get: get)) ?? nil
        guard let key = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !key.isEmpty, key.count <= 500 else { return nil }
        let base = get("ANTHROPIC_BASE_URL").flatMap { $0.isEmpty ? nil : $0 } ?? "https://api.anthropic.com"
        guard let url = validBaseURL(base) else { return nil }
        return AnthropicConfig(apiKey: key, baseURL: url)
    }

    /// HTTPS only; plain HTTP just to the own machine (the API double in tests and E2E).
    static func validBaseURL(_ s: String) -> String? {
        guard let c = URLComponents(string: s), let scheme = c.scheme, let host = c.host, !host.isEmpty,
              c.user == nil, c.password == nil, c.query == nil, c.fragment == nil,
              scheme == "https" || (scheme == "http" && ["127.0.0.1", "localhost"].contains(host)) else { return nil }
        var out = s
        while out.hasSuffix("/") { out.removeLast() }
        return out
    }
}

struct AnthropicHTTPResponse: Sendable {
    let status: Int
    let body: Data
}

protocol AnthropicTransport: Sendable {
    /// POST /v1/messages with a ready JSON body.
    func messages(_ body: Data, config: AnthropicConfig) async throws -> AnthropicHTTPResponse
}

enum AnthropicRequest {
    static let version = "2023-06-01"
    static func url(_ config: AnthropicConfig) -> String { config.baseURL + "/v1/messages" }
    static func headers(_ config: AnthropicConfig) -> [(String, String)] {
        [("x-api-key", config.apiKey), ("anthropic-version", version), ("content-type", "application/json")]
    }
}

struct HTTPAnthropicTransport: AnthropicTransport {
    static let maxAnswer = 1 << 20

    func messages(_ body: Data, config: AnthropicConfig) async throws -> AnthropicHTTPResponse {
        var configuration = HTTPClient.Configuration()
        configuration.redirectConfiguration = .disallow
        configuration.timeout = .init(connect: .seconds(10), read: .seconds(90))
        let client = HTTPClient(eventLoopGroupProvider: .shared(MultiThreadedEventLoopGroup.singleton), configuration: configuration)
        do {
            var request = HTTPClientRequest(url: AnthropicRequest.url(config))
            request.method = .POST
            for (name, value) in AnthropicRequest.headers(config) { request.headers.add(name: name, value: value) }
            request.body = .bytes(ByteBuffer(data: body))
            let response = try await client.execute(request, timeout: .seconds(90))
            let answer = try await response.body.collect(upTo: Self.maxAnswer)
            try await client.shutdown()
            return AnthropicHTTPResponse(status: Int(response.status.code), body: Data(answer.readableBytesView))
        } catch {
            try? await client.shutdown()
            throw error
        }
    }
}

extension Application {
    private struct AnthropicConfigKey: StorageKey { typealias Value = AnthropicConfig }
    private struct AnthropicTransportKey: StorageKey { typealias Value = any AnthropicTransport }

    /// Set once at startup from the environment; nil = chat assistant off.
    var anthropic: AnthropicConfig? {
        get { storage[AnthropicConfigKey.self] }
        set { storage[AnthropicConfigKey.self] = newValue }
    }
    var anthropicTransport: any AnthropicTransport {
        get { storage[AnthropicTransportKey.self] ?? HTTPAnthropicTransport() }
        set { storage[AnthropicTransportKey.self] = newValue }
    }
}
