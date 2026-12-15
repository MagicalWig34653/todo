import Crypto
import Fluent
import XCTVapor
@testable import TodoKit

/// Card D59716DA: ChatGPT as MCP client. Replays the whole flow with the requests ChatGPT sends
/// (OpenAI Apps SDK "Authentication"): dynamic client registration with the stable redirect URI,
/// `resource` on authorize and token, PKCE S256, a form-encoded token request. MCP calls carry
/// `Origin: https://chatgpt.com`: hosted chat clients may send it (formal-logos PR #2045); OpenAI documents no Origin,
/// so the test covers the case that broke the connection if it happens (cause not proven by live logs).
final class ChatGPTConnectorTests: XCTestCase {
    static let redirect = "https://chatgpt.com/connector_platform_oauth_redirect"
    static let origin = "https://chatgpt.com"
    let verifier = String(repeating: "c", count: 64)
    var challenge: String {
        Data(SHA256.hash(data: Data(verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    struct Reply { let status: HTTPStatus; let headers: HTTPHeaders; let text: String
        var json: [String: Any]? { try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] } }

    func send(_ t: TestApp, _ method: HTTPMethod, _ path: String, headers: HTTPHeaders = [:], body: String? = nil) async throws -> Reply {
        try await Self.send(t, method, path, headers: headers, body: body)
    }
    /// Static, because a test case class cannot be instantiated on Linux (shared with `DotProfileTests`).
    static func send(_ t: TestApp, _ method: HTTPMethod, _ path: String, headers: HTTPHeaders = [:], body: String? = nil) async throws -> Reply {
        var out = Reply(status: .ok, headers: [:], text: "")
        try await t.app.test(method, path, beforeRequest: { req in
            for (k, v) in headers { req.headers.replaceOrAdd(name: k, value: v) }
            if let body { req.body = ByteBuffer(string: body) }
        }, afterResponse: { res async in out = Reply(status: res.status, headers: res.headers, text: String(decoding: res.body.readableBytesView, as: UTF8.self)) })
        return out
    }
    static func form(_ items: [(String, String)]) -> String {
        var allowed = CharacterSet.alphanumerics; allowed.insert(charactersIn: "-._~")
        return items.map { "\($0.0)=\($0.1.addingPercentEncoding(withAllowedCharacters: allowed)!)" }.joined(separator: "&")
    }
    static func mcpHeaders(_ token: String?, version: String? = nil) -> HTTPHeaders {
        var h: HTTPHeaders = ["Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Origin": origin,
                              "User-Agent": "openai-mcp/1.0.0"]
        if let token { h.replaceOrAdd(name: "Authorization", value: "Bearer \(token)") }
        if let version { h.replaceOrAdd(name: "MCP-Protocol-Version", value: version) }
        return h
    }

    struct Flow { let t: TestApp; let session: String; let chosen: Project; let other: Project; let clientID: String }
    func start() async throws -> Flow {
        let t = try await TestApp.make(issuer: "https://todo.example")
        let u = User(displayName: "ChatGPT User", isAdmin: false); try await u.save(on: t.app.db)
        let session = AuthSupport.randomToken()
        try await UserSession(userID: u.requireID(), tokenHash: AuthSupport.hash(session), expiresAt: Date().addingTimeInterval(3600)).save(on: t.app.db)
        let chosen = Project(ownerID: try u.requireID(), parentID: nil, name: "Für ChatGPT"); try await chosen.save(on: t.app.db)
        let other = Project(ownerID: try u.requireID(), parentID: nil, name: "Kunde (nicht freigegeben)"); try await other.save(on: t.app.db)
        // 1. Discovery as ChatGPT does it: unauthenticated MCP call from OpenAI's backend → 401 with resource metadata.
        let probe = try await send(t, .POST, "/mcp", headers: Self.mcpHeaders(nil), body: #"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"openai-mcp","version":"1.0.0"}}}"#)
        XCTAssertEqual(probe.status, .unauthorized, "probe: \(probe.text)")
        XCTAssertTrue(probe.headers.first(name: "WWW-Authenticate")?.contains("resource_metadata=\"https://todo.example/.well-known/oauth-protected-resource/mcp\"") == true)
        let prm = try await send(t, .GET, "/.well-known/oauth-protected-resource/mcp")
        XCTAssertEqual(prm.json?["resource"] as? String, "https://todo.example/mcp")
        let asm = try await send(t, .GET, "/.well-known/oauth-authorization-server")
        XCTAssertEqual(asm.json?["issuer"] as? String, "https://todo.example")
        // 2. Dynamic client registration (no CIMD offered) with the stable redirect (iss parameter is supported).
        let reg = try await send(t, .POST, "/oauth/register", headers: ["Content-Type": "application/json"],
            body: #"{"client_name":"ChatGPT","redirect_uris":["https://chatgpt.com/connector_platform_oauth_redirect"],"grant_types":["authorization_code","refresh_token"],"response_types":["code"],"token_endpoint_auth_method":"none"}"#)
        XCTAssertEqual(reg.status, .created, reg.text)
        return Flow(t: t, session: session, chosen: chosen, other: other, clientID: try XCTUnwrap(reg.json?["client_id"] as? String))
    }
    /// Authorize (all advertised scopes, `resource`), the person approves one project; returns the code.
    func approve(_ f: Flow, projects: [UUID]) async throws -> String {
        var url = URLComponents(); url.path = "/oauth/authorize"
        url.queryItems = [("response_type", "code"), ("client_id", f.clientID), ("redirect_uri", Self.redirect),
            ("scope", OAuthController.scopes.joined(separator: " ")), ("state", "chatgpt-state"), ("resource", "https://todo.example/mcp"),
            ("code_challenge", challenge), ("code_challenge_method", "S256")].map { URLQueryItem(name: $0.0, value: $0.1) }
        let auth = try await f.t.json(.GET, url.string!, token: f.session)
        XCTAssertEqual(auth.status, .ok)
        let consent = try await f.t.json(.POST, "/oauth/consent", ["consent_token": try XCTUnwrap(auth.body?["consent_token"]), "approve": true,
            "project_ids": projects.map(\.uuidString)], token: f.session)
        XCTAssertEqual(consent.status, .ok)
        let items = URLComponents(string: try XCTUnwrap(consent.body?["redirect_uri"] as? String))!.queryItems!
        XCTAssertEqual(items.first { $0.name == "iss" }?.value, "https://todo.example")
        XCTAssertEqual(items.first { $0.name == "state" }?.value, "chatgpt-state")
        return try XCTUnwrap(items.first { $0.name == "code" }?.value)
    }

    /// The whole flow ChatGPT runs after "Verbinden": token (form-encoded), initialize, initialized, tools/list, a tool call.
    func testChatGPTFlowFromRegistrationToToolCall() async throws {
        let f = try await start()
        do {
            let code = try await approve(f, projects: [try f.chosen.requireID()])
            let token = try await send(f.t, .POST, "/oauth/token", headers: ["Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"],
                body: Self.form([("grant_type", "authorization_code"), ("code", code), ("redirect_uri", Self.redirect), ("code_verifier", verifier),
                                 ("client_id", f.clientID), ("resource", "https://todo.example/mcp")]))
            XCTAssertEqual(token.status, .ok, "token: \(token.text)")
            let access = try XCTUnwrap(token.json?["access_token"] as? String)
            let initialize = try await send(f.t, .POST, "/mcp", headers: Self.mcpHeaders(access),
                body: #"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"openai-mcp","version":"1.0.0"}}}"#)
            XCTAssertEqual(initialize.status, .ok, "initialize: \(initialize.text)")
            XCTAssertEqual((initialize.json?["result"] as? [String: Any])?["protocolVersion"] as? String, "2025-06-18")
            let initialized = try await send(f.t, .POST, "/mcp", headers: Self.mcpHeaders(access, version: "2025-06-18"),
                body: #"{"jsonrpc":"2.0","method":"notifications/initialized"}"#)
            XCTAssertEqual(initialized.status, .accepted, "initialized: \(initialized.text)")
            let list = try await send(f.t, .POST, "/mcp", headers: Self.mcpHeaders(access, version: "2025-06-18"),
                body: #"{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}"#)
            XCTAssertEqual(list.status, .ok, "tools/list: \(list.text)")
            let tools = ((list.json?["result"] as? [String: Any])?["tools"] as? [[String: Any]]) ?? []
            XCTAssertTrue(tools.contains { $0["name"] as? String == "list_projects" })
            // The connection reaches exactly the approved project (normal grant behaviour).
            let projects = try await send(f.t, .POST, "/mcp", headers: Self.mcpHeaders(access, version: "2025-06-18"),
                body: #"{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_projects","arguments":{}}}"#)
            let text = try XCTUnwrap((((projects.json?["result"] as? [String: Any])?["content"] as? [[String: Any]])?.first)?["text"] as? String)
            XCTAssertTrue(text.contains("Für ChatGPT"))
            XCTAssertFalse(text.contains("Kunde (nicht freigegeben)"))
            // The SSE stream ChatGPT may open: 405 is the allowed answer of a server without server-initiated messages.
            let stream = try await send(f.t, .GET, "/mcp", headers: Self.mcpHeaders(access, version: "2025-06-18"))
            XCTAssertEqual(stream.status, .methodNotAllowed)
            // Refresh, form-encoded, as ChatGPT renews the 15-minute token.
            let refreshed = try await send(f.t, .POST, "/oauth/token", headers: ["Content-Type": "application/x-www-form-urlencoded"],
                body: Self.form([("grant_type", "refresh_token"), ("refresh_token", try XCTUnwrap(token.json?["refresh_token"] as? String)),
                                 ("client_id", f.clientID), ("resource", "https://todo.example/mcp")]))
            XCTAssertEqual(refreshed.status, .ok, "refresh: \(refreshed.text)")
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    /// Clients that send the public client's id as HTTP Basic (`client_secret_basic` with an empty secret) instead of in the form.
    func testTokenAcceptsClientIDAsHTTPBasic() async throws {
        let f = try await start()
        do {
            let code = try await approve(f, projects: [try f.chosen.requireID()])
            let basic = Data("\(f.clientID):".utf8).base64EncodedString()
            let token = try await send(f.t, .POST, "/oauth/token", headers: ["Content-Type": "application/x-www-form-urlencoded", "Authorization": "Basic \(basic)"],
                body: Self.form([("grant_type", "authorization_code"), ("code", code), ("redirect_uri", Self.redirect), ("code_verifier", verifier),
                                 ("resource", "https://todo.example/mcp")]))
            XCTAssertEqual(token.status, .ok, "token: \(token.text)")
            XCTAssertNotNil(token.json?["access_token"])
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    /// A browser page on a foreign origin must still be refused (DNS rebinding): only known MCP client origins pass.
    func testForeignBrowserOriginStaysRefused() async throws {
        let f = try await start()
        do {
            var h = Self.mcpHeaders(nil); h.replaceOrAdd(name: "Origin", value: "https://evil.example")
            let r = try await send(f.t, .POST, "/mcp", headers: h, body: #"{"jsonrpc":"2.0","id":0,"method":"ping"}"#)
            XCTAssertEqual(r.status, .forbidden)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }
}
