import _CryptoExtras
import Foundation
import XCTVapor
@testable import TodoKit

/// Card 2A06456E: excludes and path mappings from PhpStorm's `.idea/deployment.xml`, pasted or read from the repository, and the
/// PhpStorm meaning of `/x` (file or folder x with everything in it). The fixture is invented (web/e2e/fixtures), no customer data.
extension DeployTargetTests {
    static var phpStormXML: String {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("web/e2e/fixtures/phpstorm-deployment.xml")
        return (try? String(contentsOf: url, encoding: .utf8)) ?? ""
    }

    // MARK: Rule (pure)

    func testAnAnchoredPatternWithoutWildcardsAlsoMatchesTheFolderOfThatName() throws {
        let rules = try DeployRules(includes: [], excludes: ["/_archiv", "/public/robots.txt", "/css/*.css"], mappings: [], defaultExcludes: false)
        XCTAssertTrue(rules.isExcluded("_archiv"))
        XCTAssertTrue(rules.isExcluded("_archiv/2019/alt.html"))
        XCTAssertFalse(rules.isExcluded("_archiv2/neu.html"))
        XCTAssertFalse(rules.isExcluded("src/_archiv/alt.html"), "anchored at the repo root")
        XCTAssertTrue(rules.isExcluded("public/robots.txt"))
        XCTAssertTrue(rules.isExcluded("css/a.css"))
        XCTAssertFalse(rules.isExcluded("css/sub/a.css"), "a pattern with a wildcard keeps its meaning")
    }

    // MARK: Parser (pure)

    func testPhpStormDeploymentGivesExcludesMappingsAndBasePathOfTheChosenServer() throws {
        let file = try DeployPhpStorm.parse(Data(Self.phpStormXML.utf8))
        XCTAssertEqual(file.servers.map(\.name), ["Beispiel Prod", "Beispiel Test"])
        XCTAssertEqual(file.defaultServer, "Beispiel Test")

        let test = try XCTUnwrap(file.servers.first { $0.name == "Beispiel Test" }).imported()
        XCTAssertEqual(test.basePath, "test/htdocs")
        XCTAssertEqual(test.mappings, [DeployMapping(local: "public", remote: ""), DeployMapping(local: "build/assets", remote: "assets")])
        XCTAssertEqual(test.excludes, ["/public/_archiv", "/public/robots.txt", "/server", "/public/uploads"])
        XCTAssertEqual(test.skipped, ["/anderswo/log"])

        let prod = try XCTUnwrap(file.servers.first { $0.name == "Beispiel Prod" }).imported()
        XCTAssertEqual(prod.basePath, "www")
        XCTAssertEqual(prod.mappings, [], "the project folder onto the base path is the default")
        XCTAssertEqual(prod.excludes, [])
    }

    func testPhpStormDeploymentRefusesWhatIsNoDeploymentFile() {
        for text in ["kein xml", "<project version=\"4\"><component name=\"Other\"/></project>",
                     "<?xml version=\"1.0\"?><!DOCTYPE p [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><project>&x;</project>"] {
            XCTAssertThrowsError(try DeployPhpStorm.parse(Data(text.utf8)), text) { error in
                XCTAssertEqual((error as? any AbortError)?.reason, "deploy_phpstorm_invalid", text)
            }
        }
    }

    // MARK: REST

    private static let phpStormKey = try! _RSA.Signing.PrivateKey(keySize: .bits2048)

    func testPhpStormImportFromPastedTextIsAPreviewAndKeepsTheTargetUnchanged() async throws {
        try await fixture { f in
            let made = try await f.created(["protocol": "ftps", "port": 21, "rules": ["excludes": ["*.log"]]])
            let id = try XCTUnwrap(made["id"] as? String)
            let r = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": Self.phpStormXML], token: f.session)
            XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
            let body = try XCTUnwrap(r.body)
            XCTAssertEqual(body["ok"] as? Bool, true, "\(body)")
            XCTAssertEqual(body["servers"] as? [String], ["Beispiel Prod", "Beispiel Test"])
            XCTAssertEqual(body["server"] as? String, "Beispiel Test")
            XCTAssertEqual(body["basePath"] as? String, "test/htdocs")
            XCTAssertEqual(body["skipped"] as? [String], ["/anderswo/log"])
            let rules = try XCTUnwrap(body["rules"] as? Obj)
            XCTAssertEqual(rules["excludes"] as? [String], ["*.log", "/public/_archiv", "/public/robots.txt", "/server", "/public/uploads"])
            XCTAssertEqual((rules["mappings"] as? [Obj])?.count, 2)
            XCTAssertNil(body["newlyExcluded"], "no repository, no file list to compare")

            let prod = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": Self.phpStormXML, "server": "Beispiel Prod"], token: f.session)
            XCTAssertEqual(prod.body?["basePath"] as? String, "www")
            let missing = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": Self.phpStormXML, "server": "Gibt es nicht"], token: f.session)
            XCTAssertEqual(missing.body?["code"] as? String, "deploy_phpstorm_server_missing", "\(missing.body ?? [:])")
            let broken = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": "kein xml"], token: f.session)
            XCTAssertEqual(broken.body?["code"] as? String, "deploy_phpstorm_invalid", "\(broken.body ?? [:])")

            // Only a preview: the target still has its own rules.
            let after = try await f.test.json(.GET, "/v1/deploy-targets/\(id)", token: f.session)
            XCTAssertEqual((after.body?["rules"] as? Obj)?["excludes"] as? [String], ["*.log"])

            // Only who manages the project reads the settings: edit rights and agent tokens are refused.
            let person = User(displayName: "Editor", isAdmin: false)
            try await person.save(on: f.app.db)
            let editorSession = AuthSupport.randomToken()
            try await UserSession(userID: person.requireID(), tokenHash: AuthSupport.hash(editorSession),
                                  expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.db)
            let grant = try await f.test.json(.PUT, "/v1/projects/\(f.projectID)/grants",
                                              ["principalType": "person", "principalID": try person.requireID().uuidString, "role": "edit"], token: f.session)
            XCTAssertEqual(grant.status, .ok)
            let asEditor = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": Self.phpStormXML], token: editorSession)
            XCTAssertEqual(asEditor.status, .forbidden, "\(asEditor.body ?? [:])")
            let both = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["xml": Self.phpStormXML, "fromRepository": true], token: f.session)
            XCTAssertEqual(both.status, .badRequest)
        }
    }

    func testPhpStormImportReadsTheRepositoryAndNamesWhatIsNoLongerUploaded() async throws {
        try await fixture { f in
            let repo: [String: FakeGitHub.File] = [
                ".idea/deployment.xml": .init(Self.phpStormXML), "public/index.php": .init("start\n"), "public/robots.txt": .init("User-agent: *\n"),
                "public/_archiv/alt.html": .init("alt\n"), "server/cron.php": .init("cron\n"), "build/assets/app.css": .init("a{}\n"),
            ]
            let github = FakeGitHub(publicKey: Self.phpStormKey.publicKey, files: repo)
            let env = ["GITHUB_APP_ID": "424242", "GITHUB_APP_INSTALLATION_ID": "777", "GITHUB_APP_PRIVATE_KEY": Self.phpStormKey.pemRepresentation,
                       "GITHUB_APP_REPOSITORIES": "\(f.projectID)=acme/site"]
            f.app.githubApp = GitHubAppSetup.fromEnvironment { env[$0] }
            f.app.githubTransport = github
            let made = try await f.created(["protocol": "ftps", "port": 21])
            let id = try XCTUnwrap(made["id"] as? String)
            let r = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["fromRepository": true], token: f.session)
            let body = try XCTUnwrap(r.body)
            XCTAssertEqual(body["ok"] as? Bool, true, "\(body)")
            XCTAssertEqual(body["server"] as? String, "Beispiel Test")
            let source = try XCTUnwrap(body["source"] as? Obj, "\(body)")
            XCTAssertEqual(source["repository"] as? String, "acme/site")
            let newly = try XCTUnwrap(body["newlyExcluded"] as? Obj, "\(body)")
            XCTAssertEqual(newly["count"] as? Int, 3)
            XCTAssertEqual(newly["paths"] as? [String], ["public/_archiv/alt.html", "public/robots.txt", "server/cron.php"])
            XCTAssertEqual(github.requests.filter { $0.method != "GET" }.count, 1, "read only: the token and GETs")
            XCTAssertEqual(f.transport.connections.count, 0, "the target server is not touched")

            let gone = FakeGitHub(publicKey: Self.phpStormKey.publicKey, files: ["public/index.php": .init("start\n")])
            f.app.githubTransport = gone
            let none = try await f.test.json(.POST, "/v1/deploy-targets/\(id)/phpstorm", ["fromRepository": true], token: f.session)
            XCTAssertEqual(none.body?["code"] as? String, "deploy_phpstorm_missing", "\(none.body ?? [:])")
        }
    }
}
