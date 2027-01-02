import Fluent
import XCTVapor
@testable import TodoKit

/// A changed password and a revoked passkey end every other session of the account; the own one stays.
final class SessionRevocationTests: XCTestCase {
    private static let password = ["username": "alice", "password": "correct horse battery"]
    private static let newPassword = [
        "username": "alice", "password": "battery staple horse", "currentPassword": "correct horse battery",
    ]

    private static func addKey(_ t: TestApp, token: String) async throws -> (id: String, key: VirtualAuthenticator) {
        let begin = try await t.json(.POST, "/v1/me/passkeys/begin", token: token)
        let challenge = (begin.body!["options"] as! [String: Any])["challenge"] as! String
        let key = VirtualAuthenticator()
        let finish = try await t.json(.POST, "/v1/me/passkeys/finish", [
            "challengeID": begin.body!["challengeID"]!, "credential": key.registrationResponse(challenge: challenge),
            "passkeyName": "Laptop",
        ], token: token)
        XCTAssertEqual(finish.status, .noContent)
        let keys = try await t.json(.GET, "/v1/me/passkeys", token: token).list!
        return (keys.first { $0["name"] as? String == "Laptop" }!["id"] as! String, key)
    }

    private static func status(_ t: TestApp, token: String) async throws -> HTTPStatus {
        try await t.json(.GET, "/v1/me", token: token).status
    }

    func testPasswordChangeEndsEveryOtherSessionAndKeepsTheOwnOne() async throws {
        let t = try await TestApp.make(password: true)
        let replica = try await t.replica()
        defer { Task { await t.shutdown(); await replica.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let set = try await t.json(.POST, "/v1/me/password", Self.password, token: a.session)
        XCTAssertEqual(set.status, .noContent)
        let passkeyLogin = try await t.login(a.key)
        let other = try XCTUnwrap(passkeyLogin.token)
        let passwordLogin = try await replica.json(.POST, "/v1/auth/password/login", Self.password)
        let third = try XCTUnwrap(passwordLogin.body?["token"] as? String)
        let invitation = try await t.json(.POST, "/v1/invitations", token: a.session)
        let bob = try await t.register(token: invitation.body!["token"] as! String, name: "Bob")

        // The browser presents its session as cookie.
        var changed = HTTPStatus.ok
        try await t.app.test(.POST, "/v1/me/password", beforeRequest: { req in
            req.headers.cookie = [AuthSupport.cookieName: .init(string: a.session)]
            req.headers.contentType = .json
            req.body = ByteBuffer(data: try JSONSerialization.data(withJSONObject: Self.newPassword))
        }, afterResponse: { res async in changed = res.status })
        XCTAssertEqual(changed, .noContent)

        let own = try await Self.status(t, token: a.session)
        XCTAssertEqual(own, .ok)
        let second = try await Self.status(replica, token: other)
        XCTAssertEqual(second, .unauthorized)
        let thirdAfter = try await Self.status(t, token: third)
        XCTAssertEqual(thirdAfter, .unauthorized)
        let foreign = try await Self.status(t, token: bob.session)
        XCTAssertEqual(foreign, .ok)
    }

    func testPasskeyRevocationEndsEveryOtherSessionAndKeepsTheOwnOne() async throws {
        let t = try await TestApp.make()
        let replica = try await t.replica()
        defer { Task { await t.shutdown(); await replica.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let added = try await Self.addKey(t, token: a.session)
        let lost = try await replica.login(added.key)
        let other = try XCTUnwrap(lost.token)
        let invitation = try await t.json(.POST, "/v1/invitations", token: a.session)
        let bob = try await t.register(token: invitation.body!["token"] as! String, name: "Bob")

        let revoked = try await t.json(.DELETE, "/v1/me/passkeys/\(added.id)", token: a.session)
        XCTAssertEqual(revoked.status, .noContent)

        let own = try await Self.status(t, token: a.session)
        XCTAssertEqual(own, .ok)
        let second = try await Self.status(replica, token: other)
        XCTAssertEqual(second, .unauthorized)
        let foreign = try await Self.status(t, token: bob.session)
        XCTAssertEqual(foreign, .ok)

        // Repeating the revocation changes nothing, so it ends no session either.
        let again = try await t.login(a.key)
        let fresh = try XCTUnwrap(again.token)
        let repeated = try await t.json(.DELETE, "/v1/me/passkeys/\(added.id)", token: a.session)
        XCTAssertEqual(repeated.status, .noContent)
        let kept = try await Self.status(t, token: fresh)
        XCTAssertEqual(kept, .ok)
    }

    func testRejectedChangesKeepEverySession() async throws {
        let t = try await TestApp.make(password: true)
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let login = try await t.login(a.key)
        let other = try XCTUnwrap(login.token)
        let short = try await t.json(.POST, "/v1/me/password", ["username": "alice", "password": "short"], token: a.session)
        XCTAssertEqual(short.status, .badRequest)
        let keyID = try await t.json(.GET, "/v1/me/passkeys", token: a.session).list!.first!["id"] as! String
        let lastKey = try await t.json(.DELETE, "/v1/me/passkeys/\(keyID)", token: a.session)
        XCTAssertEqual(lastKey.status, .conflict)
        let unknown = try await t.json(.DELETE, "/v1/me/passkeys/\(UUID())", token: a.session)
        XCTAssertEqual(unknown.status, .notFound)
        let kept = try await Self.status(t, token: other)
        XCTAssertEqual(kept, .ok)
    }

    /// Connections are granted one by one and do not hang on a password or passkey; the person ends them there.
    func testOAuthConnectionsStayAfterPasswordChange() async throws {
        let t = try await TestApp.make(password: true)
        defer { Task { await t.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let client = OAuthClient(name: "Client", redirects: ["https://client.example/callback"])
        try await client.save(on: t.app.db)
        let grant = OAuthGrant(userID: UUID(uuidString: a.userID)!, clientID: try client.requireID(),
                               resource: "r", scopes: ["projects:read"], projects: [])
        try await grant.save(on: t.app.db)
        let set = try await t.json(.POST, "/v1/me/password", Self.password, token: a.session)
        XCTAssertEqual(set.status, .noContent)
        let after = try await OAuthGrant.find(grant.id, on: t.app.db)
        XCTAssertEqual(after?.revoked, false)
    }

    /// A sign-in that checked the old password while the change was still open must not create a session afterwards.
    func testPasswordSignInOvertakenByAChangeIsRefused() async throws {
        let t = try await TestApp.make(password: true)
        // The sign-in runs on a second instance with its own connections, so it reads while the change is still open.
        let replica = try await t.replica()
        defer { Task { await t.shutdown(); await replica.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let set = try await t.json(.POST, "/v1/me/password", Self.password, token: a.session)
        XCTAssertEqual(set.status, .noContent)
        let userID = UUID(uuidString: a.userID)!
        let data = try JSONSerialization.data(withJSONObject: Self.password)
        let newHash = try Bcrypt.hash("battery staple horse")
        let signIn = try await t.app.db.transaction { db -> Task<HTTPStatus, any Error> in
            try await User.query(on: db).filter(\.$id == userID).set(\.$passwordHash, to: newHash).update()
            let signIn = Task { try await replica.rawStatus(.POST, "/v1/auth/password/login", body: data) }
            try await Task.sleep(for: .seconds(2))
            return signIn
        }
        let status = try await signIn.value
        XCTAssertEqual(status, .unauthorized)
    }

    /// MariaDB only: on SQLite the challenge write already queues the whole sign-in behind the revocation.
    func testPasskeySignInOvertakenByARevocationIsRefused() async throws {
        try XCTSkipUnless(TestApp.useMariaDB, "requires isolated MariaDB via TODO_TEST_DB")
        let t = try await TestApp.make()
        let replica = try await t.replica()
        defer { Task { await t.shutdown(); await replica.shutdown() } }
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let added = try await Self.addKey(t, token: a.session)
        let begin = try await t.json(.POST, "/v1/auth/login/begin")
        let challenge = (begin.body!["options"] as! [String: Any])["challenge"] as! String
        let data = try JSONSerialization.data(withJSONObject: [
            "challengeID": begin.body!["challengeID"]!, "credential": try added.key.assertion(challenge: challenge),
        ])
        let userID = UUID(uuidString: a.userID)!
        let keyID = UUID(uuidString: added.id)!
        let signIn = try await t.app.db.transaction { db -> Task<HTTPStatus, any Error> in
            try await lockRow(table: User.schema, id: userID, on: db)
            try await PasskeyCredential.query(on: db).filter(\.$id == keyID).set(\.$revokedAt, to: Date()).update()
            let signIn = Task { try await replica.rawStatus(.POST, "/v1/auth/login/finish", body: data) }
            try await Task.sleep(for: .seconds(2))
            return signIn
        }
        let status = try await signIn.value
        XCTAssertEqual(status, .unauthorized)
    }
}
