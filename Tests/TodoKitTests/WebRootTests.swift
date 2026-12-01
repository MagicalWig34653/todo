import XCTVapor
@testable import TodoKit

final class WebRootTests: XCTestCase {
    private var dir: String!

    override func setUpWithError() throws {
        dir = NSTemporaryDirectory() + "webroot-\(UUID().uuidString)"
        let fm = FileManager.default
        try fm.createDirectory(atPath: dir + "/_app/immutable/chunks", withIntermediateDirectories: true)
        try "<!doctype html><title>PWA</title>".write(toFile: dir + "/index.html", atomically: true, encoding: .utf8)
        try "console.log(1)".write(toFile: dir + "/_app/immutable/chunks/a.js", atomically: true, encoding: .utf8)
        try "sw".write(toFile: dir + "/service-worker.js", atomically: true, encoding: .utf8)
        try "{}".write(toFile: dir + "/manifest.webmanifest", atomically: true, encoding: .utf8)
        try "secret".write(toFile: dir + "/../\((dir as NSString).lastPathComponent)-secret.txt", atomically: true, encoding: .utf8)
        try ".hidden".write(toFile: dir + "/.env", atomically: true, encoding: .utf8)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(atPath: dir)
        try? FileManager.default.removeItem(atPath: dir + "-secret.txt")
    }

    private func makeApp(webRoot: String?, ids: [String] = ["T.de.x.todo"]) async throws -> Application {
        let app = try await Application.make(.testing)
        try configureDatabase(app, settings: .testScratch)
        app.settings = AppSettings(appleAppIDs: ids, webRoot: webRoot)
        try routes(app)
        return app
    }

    private let html: HTTPHeaders = ["Accept": "text/html,application/xhtml+xml"]

    func testHTMLCannotBeFramedAndAllFilesAreNosniff() async throws {
        let app = try await makeApp(webRoot: dir)
        for path in ["/", "/inbox", "/consent", "/index.html"] {
            try await app.test(.GET, path, headers: html) { res async in
                XCTAssertEqual(res.status, .ok, path)
                XCTAssertEqual(res.headers.first(name: "Content-Security-Policy"), "frame-ancestors 'none'", path)
                XCTAssertEqual(res.headers.first(name: "X-Frame-Options"), "DENY", path)
                XCTAssertEqual(res.headers.first(name: "X-Content-Type-Options"), "nosniff", path)
                XCTAssertEqual(res.headers.first(name: "Referrer-Policy"), "same-origin", path)
            }
        }
        try await app.test(.GET, "/manifest.webmanifest") { res async in
            XCTAssertEqual(res.headers.first(name: "X-Content-Type-Options"), "nosniff")
            XCTAssertNil(res.headers.first(name: "X-Frame-Options"))
        }
        try await app.asyncShutdown()
    }

    func testIndexSymlinkOutsideTheRootIsNotServed() async throws {
        let outside = dir + "-secret.txt"
        try FileManager.default.removeItem(atPath: dir + "/index.html")
        try FileManager.default.createSymbolicLink(atPath: dir + "/index.html", withDestinationPath: outside)
        // Startup: the root has no usable index, so only the API is served.
        let app = try await makeApp(webRoot: dir)
        for path in ["/", "/inbox", "/index.html"] {
            try await app.test(.GET, path, headers: html) { res async in
                XCTAssertEqual(res.status, .notFound, path)
                XCTAssertFalse(String(buffer: res.body).contains("secret"), path)
            }
        }
        try await app.asyncShutdown()
        // A symlink swapped in while running is caught per request as well.
        try FileManager.default.removeItem(atPath: dir + "/index.html")
        try "<title>PWA</title>".write(toFile: dir + "/index.html", atomically: true, encoding: .utf8)
        let live = try await makeApp(webRoot: dir)
        try FileManager.default.removeItem(atPath: dir + "/index.html")
        try FileManager.default.createSymbolicLink(atPath: dir + "/index.html", withDestinationPath: outside)
        for path in ["/", "/inbox"] {
            try await live.test(.GET, path, headers: html) { res async in
                XCTAssertFalse(String(buffer: res.body).contains("secret"), path)
                XCTAssertNotEqual(res.status, .ok, path)
            }
        }
        try await live.asyncShutdown()
    }

    func testIndexAtRootWithNoCache() async throws {
        let app = try await makeApp(webRoot: dir)
        try await app.test(.GET, "/") { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .contentType), "text/html; charset=utf-8")
            XCTAssertEqual(res.headers.first(name: .cacheControl), "no-cache")
            XCTAssertTrue(String(buffer: res.body).contains("<title>PWA</title>"))
        }
        try await app.test(.HEAD, "/", headers: html) { res async in XCTAssertEqual(res.status, .ok) }
        try await app.asyncShutdown()
    }

    func testImmutableAssetAndNoCacheFiles() async throws {
        let app = try await makeApp(webRoot: dir)
        try await app.test(.GET, "/_app/immutable/chunks/a.js") { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .contentType), "text/javascript; charset=utf-8")
            XCTAssertEqual(res.headers.first(name: .cacheControl), "public, max-age=31536000, immutable")
            XCTAssertEqual(String(buffer: res.body), "console.log(1)")
        }
        try await app.test(.GET, "/service-worker.js") { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .cacheControl), "no-cache")
        }
        try await app.test(.GET, "/manifest.webmanifest") { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .contentType), "application/manifest+json; charset=utf-8")
            XCTAssertEqual(res.headers.first(name: .cacheControl), "no-cache")
        }
        try await app.test(.GET, "/_app/immutable/missing.js", headers: html) { res async in
            XCTAssertEqual(res.status, .notFound)
        }
        try await app.asyncShutdown()
    }

    /// Card E6895483: the build ships Brotli and gzip copies (adapter-static `precompress`); the server hands them out to
    /// browsers that accept them, so the phone downloads about a third of the JavaScript.
    func testPrecompressedFilesAreServedWhenAccepted() async throws {
        try "BROTLI".write(toFile: dir + "/_app/immutable/chunks/a.js.br", atomically: true, encoding: .utf8)
        try "GZIP".write(toFile: dir + "/_app/immutable/chunks/a.js.gz", atomically: true, encoding: .utf8)
        try "HTMLGZ".write(toFile: dir + "/index.html.gz", atomically: true, encoding: .utf8)
        let app = try await makeApp(webRoot: dir)
        let path = "/_app/immutable/chunks/a.js"
        try await app.test(.GET, path, headers: ["Accept-Encoding": "gzip, deflate, br, zstd"]) { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .contentEncoding), "br")
            XCTAssertEqual(res.headers.first(name: .contentType), "text/javascript; charset=utf-8")
            XCTAssertEqual(res.headers.first(name: .cacheControl), "public, max-age=31536000, immutable")
            XCTAssertEqual(res.headers.first(name: .vary), "Accept-Encoding")
            XCTAssertEqual(String(buffer: res.body), "BROTLI")
        }
        try await app.test(.GET, path, headers: ["Accept-Encoding": "gzip, br;q=0"]) { res async in
            XCTAssertEqual(res.headers.first(name: .contentEncoding), "gzip")
            XCTAssertEqual(String(buffer: res.body), "GZIP")
        }
        try await app.test(.GET, path) { res async in
            XCTAssertNil(res.headers.first(name: .contentEncoding))
            XCTAssertEqual(res.headers.first(name: .vary), "Accept-Encoding")
            XCTAssertEqual(String(buffer: res.body), "console.log(1)")
        }
        // The SPA fallback (a deep link) gets the compressed index too, still as HTML that must not be framed.
        var headers = html
        headers.add(name: "Accept-Encoding", value: "gzip")
        try await app.test(.GET, "/project/abc", headers: headers) { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertEqual(res.headers.first(name: .contentEncoding), "gzip")
            XCTAssertEqual(res.headers.first(name: .contentType), "text/html; charset=utf-8")
            XCTAssertEqual(res.headers.first(name: "X-Frame-Options"), "DENY")
            XCTAssertEqual(String(buffer: res.body), "HTMLGZ")
        }
        try await app.asyncShutdown()
    }

    func testSPAFallbackOnlyForHTMLNavigation() async throws {
        let app = try await makeApp(webRoot: dir)
        try await app.test(.GET, "/inbox", headers: html) { res async in
            XCTAssertEqual(res.status, .ok)
            XCTAssertTrue(String(buffer: res.body).contains("<title>PWA</title>"))
            XCTAssertEqual(res.headers.first(name: .cacheControl), "no-cache")
        }
        try await app.test(.GET, "/projects/abc/tasks/1", headers: html) { res async in XCTAssertEqual(res.status, .ok) }
        try await app.test(.GET, "/inbox", headers: ["Accept": "application/json"]) { res async in
            XCTAssertEqual(res.status, .notFound)
        }
        try await app.test(.POST, "/inbox", headers: html) { res async in XCTAssertEqual(res.status, .notFound) }
        try await app.asyncShutdown()
    }

    func testAPIPathsKeepJSONNotFound() async throws {
        let app = try await makeApp(webRoot: dir)
        for path in ["/v1/nope", "/oauth/nope", "/mcp", "/.well-known/nope", "/health/nope", "/docs/x", "/v1"] {
            try await app.test(.GET, path, headers: html) { res async in
                XCTAssertTrue([.notFound, .methodNotAllowed].contains(res.status), "\(path) \(res.status)")
                XCTAssertNotEqual(res.headers.first(name: .contentType), "text/html; charset=utf-8", path)
            }
        }
        try await app.test(.GET, "/v1/nope", headers: html) { res async in
            XCTAssertEqual(res.headers.contentType, .json)
            XCTAssertTrue(String(buffer: res.body).contains("\"error\":true"))
        }
        try await app.asyncShutdown()
    }

    func testTraversalAndDotFilesAreRefused() async throws {
        let app = try await makeApp(webRoot: dir)
        let name = (dir as NSString).lastPathComponent
        for path in ["/..%2f\(name)-secret.txt", "/%2e%2e/\(name)-secret.txt", "/_app/%2e%2e/%2e%2e/\(name)-secret.txt",
                     "/..%5c..%5cetc", "/a%00b", "/.env", "/%2eenv"] {
            try await app.test(.GET, path) { res async in
                XCTAssertTrue([.notFound, .badRequest].contains(res.status), "\(path) \(res.status)")
                XCTAssertFalse(String(buffer: res.body).contains("secret"), path)
            }
        }
        try await app.asyncShutdown()
    }

    func testAASAAndWellKnownNotShadowed() async throws {
        let app = try await makeApp(webRoot: dir)
        for path in ["/.well-known/apple-app-site-association", "/apple-app-site-association"] {
            try await app.test(.GET, path, headers: html) { res async in
                XCTAssertEqual(res.status, .ok)
                XCTAssertEqual(res.headers.contentType, .json)
                XCTAssertEqual(String(buffer: res.body), #"{"webcredentials":{"apps":["T.de.x.todo"]}}"#)
            }
        }
        try await app.test(.GET, "/health/live") { res async in XCTAssertEqual(res.status, .ok) }
        try await app.asyncShutdown()
        // AASA unset: stays a 404, not the SPA shell.
        let bare = try await makeApp(webRoot: dir, ids: [])
        try await bare.test(.GET, "/.well-known/apple-app-site-association", headers: html) { res async in
            XCTAssertEqual(res.status, .notFound)
            XCTAssertNotEqual(res.headers.first(name: .contentType), "text/html; charset=utf-8")
        }
        try await bare.asyncShutdown()
    }

    func testWithoutWebRootBehavesAsAPIOnly() async throws {
        for root in [nil, "/nonexistent-\(UUID().uuidString)"] {
            let app = try await makeApp(webRoot: root)
            try await app.test(.GET, "/", headers: html) { res async in XCTAssertEqual(res.status, .notFound) }
            try await app.test(.GET, "/inbox", headers: html) { res async in XCTAssertEqual(res.status, .notFound) }
            try await app.asyncShutdown()
        }
    }

    func testWebRootEnvironment() throws {
        XCTAssertEqual(try AppSettings.fromEnvironment(get: { _ in nil }).webRoot, "/srv/web")
        XCTAssertEqual(try AppSettings.fromEnvironment(get: { $0 == "WEB_ROOT" ? "/x" : nil }).webRoot, "/x")
    }
}
