import XCTVapor
@testable import TodoKit

/// Card 51779C08 (Dot connection, docs/dot/ANBINDUNG.md L1-L3): OpenAI's "Build an MCP server" requires tool annotations
/// set to the real behaviour (dots only use read-only tools in the background), a title per tool, and protected-resource
/// metadata at the documented well-known path. Replays the ChatGPT flow end to end with the MCP wire requests.
extension ChatGPTConnectorTests {
    func testToolsListCarriesTitlesAndAnnotationsForDots() async throws {
        let f = try await start()
        do {
            let code = try await approve(f, projects: [try f.chosen.requireID()])
            let token = try await send(f.t, .POST, "/oauth/token", headers: ["Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"],
                body: Self.form([("grant_type", "authorization_code"), ("code", code), ("redirect_uri", Self.redirect), ("code_verifier", verifier),
                                 ("client_id", f.clientID), ("resource", "https://todo.example/mcp")]))
            let access = try XCTUnwrap(token.json?["access_token"] as? String)
            let list = try await send(f.t, .POST, "/mcp", headers: Self.mcpHeaders(access, version: "2025-06-18"),
                body: #"{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}"#)
            let tools = try XCTUnwrap(((list.json?["result"] as? [String: Any])?["tools"] as? [[String: Any]]))
            XCTAssertGreaterThan(tools.count, 100)
            var byName: [String: [String: Any]] = [:]
            for tool in tools {
                let name = try XCTUnwrap(tool["name"] as? String)
                byName[name] = tool
                XCTAssertFalse((tool["title"] as? String ?? "").isEmpty, "\(name): title missing")
                let a = try XCTUnwrap(tool["annotations"] as? [String: Any], "\(name): annotations missing")
                for key in ["readOnlyHint", "destructiveHint", "openWorldHint"] { XCTAssertNotNil(a[key] as? Bool, "\(name): \(key) missing") }
                XCTAssertEqual(a["openWorldHint"] as? Bool, false, "\(name): bounded private workspace")
                if a["readOnlyHint"] as? Bool == true { XCTAssertEqual(a["destructiveHint"] as? Bool, false, "\(name): read-only cannot be destructive") }
            }
            func hint(_ name: String, _ key: String) -> Bool? { (byName[name]?["annotations"] as? [String: Any])?[key] as? Bool }
            XCTAssertEqual(hint("list_projects", "readOnlyHint"), true)
            XCTAssertEqual(hint("get_command_center", "readOnlyHint"), true)
            XCTAssertEqual(hint("search_tasks", "readOnlyHint"), true)
            XCTAssertEqual(hint("post_progress", "readOnlyHint"), false)
            XCTAssertEqual(hint("create_task", "readOnlyHint"), false)
            XCTAssertEqual(hint("create_task", "destructiveHint"), false)
            XCTAssertEqual(hint("revoke_runner_binding", "destructiveHint"), true)
            // Mutating tools must never be advertised as read-only (dots may call read-only tools without asking).
            for name in byName.keys where ["create_", "update_", "set_", "delete_", "add_", "post_", "decide_", "revoke_", "start_", "move_"].contains(where: name.hasPrefix) {
                XCTAssertEqual(hint(name, "readOnlyHint"), false, "\(name) changes state")
            }
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testProtectedResourceMetadataAlsoAtRootWellKnownPath() async throws {
        let t = try await TestApp.make(issuer: "https://todo.example")
        do {
            let root = try await send(t, .GET, "/.well-known/oauth-protected-resource")
            XCTAssertEqual(root.status, .ok, root.text)
            XCTAssertEqual(root.json?["resource"] as? String, "https://todo.example/mcp")
            XCTAssertEqual(root.json?["authorization_servers"] as? [String], ["https://todo.example"])
        } catch { await t.shutdown(); throw error }
        await t.shutdown()
    }
}
