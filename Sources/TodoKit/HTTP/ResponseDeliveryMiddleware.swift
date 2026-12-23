import Crypto
import Foundation
import Vapor

/// How answers leave the server (card 0192C7E4): compression choice, validators for JSON reads, duration header and
/// one log line per request without any content.
struct ResponseDeliveryMiddleware: AsyncMiddleware {
    func respond(to request: Request, chainingTo next: any AsyncResponder) async throws -> Response {
        let start = ContinuousClock.now
        let response: Response
        do { response = try await next.respond(to: request) }
        catch {
            log(request, status: (error as? any AbortError)?.status ?? .internalServerError, since: start)
            throw error
        }
        Self.addValidator(to: response, for: request)
        // Compressing secrets next to caller-chosen text can leak them (BREACH), so sign-in answers stay plain; files
        // that are already encoded must not be encoded twice.
        let path = request.url.path
        if path.hasPrefix("/oauth") || path.hasPrefix("/v1/auth") || response.headers.contains(name: .contentEncoding) {
            response.headers.responseCompression = .disable
        }
        let milliseconds = Self.milliseconds(since: start)
        response.headers.replaceOrAdd(name: "Server-Timing", value: "app;dur=\(milliseconds)")
        log(request, status: response.status, since: start)
        return response
    }

    /// JSON answers of `GET /v1/...` get an `ETag`; an unchanged one is answered with 304. The route has run by then,
    /// with its permission check, so a validator never widens access. Answers marked `no-store` are left alone.
    static func addValidator(to response: Response, for request: Request) {
        guard request.method == .GET, response.status == .ok,
              request.url.path.hasPrefix("/v1/"), !request.url.path.hasPrefix("/v1/auth"),
              response.headers.contentType?.subType == "json", !response.headers.contains(name: .eTag),
              !(response.headers.first(name: .cacheControl)?.contains("no-store") ?? false),
              let body = response.body.data else { return }
        // Weak: the bytes on the wire differ with compression.
        let tag = "W/\"" + SHA256.hash(data: body).prefix(16).map { String(format: "%02x", $0) }.joined() + "\""
        response.headers.replaceOrAdd(name: .eTag, value: tag)
        if !response.headers.contains(name: .cacheControl) { response.headers.replaceOrAdd(name: .cacheControl, value: "private, no-cache") }
        let wanted = String(tag.dropFirst(2))
        let known = request.headers.first(name: .ifNoneMatch)?.split(separator: ",").contains {
            var value = $0.trimmingCharacters(in: .whitespaces)
            if value.hasPrefix("W/") { value.removeFirst(2) }
            return value == wanted
        } ?? false
        if known {
            response.status = .notModified
            response.body = .empty
            response.headers.remove(name: .contentType)
        }
    }

    private static func milliseconds(since start: ContinuousClock.Instant) -> String {
        let parts = (ContinuousClock.now - start).components
        return String(format: "%.1f", Double(parts.seconds) * 1000 + Double(parts.attoseconds) / 1e15)
    }

    /// Method, route pattern (never the concrete path, query or body), status and duration.
    private func log(_ request: Request, status: HTTPStatus, since start: ContinuousClock.Instant) {
        guard let route = request.route else { return }
        let pattern = "/" + route.path.map(\.description).joined(separator: "/")
        guard !pattern.hasPrefix("/health") else { return }
        request.logger.info("request \(request.method.rawValue) \(pattern) \(status.code) \(Self.milliseconds(since: start))ms")
    }
}
