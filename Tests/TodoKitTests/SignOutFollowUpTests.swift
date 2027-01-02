import Fluent
import XCTVapor
@testable import TodoKit

/// What a session leaves behind when it ends: its phone gets nothing any more, open pairing codes die with a changed
/// credential, and a password is only changed by someone who knows the old one.
final class SignOutFollowUpTests: XCTestCase {
    private static let password = ["username": "alice", "password": "correct horse battery"]
    private static let newPassword = [
        "username": "alice", "password": "battery staple horse", "currentPassword": "correct horse battery",
    ]
    private static let phoneToken = String(repeating: "ab", count: 32)
    private static let browserToken = String(repeating: "cd", count: 32)

    private struct Fixture {
        let t: TestApp
        let mock: MockAPNs
        let sender: APNsSender
        let browser: String
        let phone: String
        let userID: String
        let key: VirtualAuthenticator
    }

    /// One account, signed in twice: in the browser and on a phone that registered for push and for calls.
    private static func make() async throws -> Fixture {
        let t = try await TestApp.make(password: true)
        // Calls are refused during quiet hours, so the run must not depend on the time of day.
        t.app.callQuietHours.now = { CallTests.berlin(14, 0) }
        let cfg = PushTests.config()
        t.app.settings.apns = cfg
        let mock = MockAPNs()
        let sender = try APNsSender(config: cfg, transport: mock)
        t.app.apnsSender = sender
        let a = try await t.register(token: "bootstrap-secret", name: "Alice")
        let set = try await t.json(.POST, "/v1/me/password", password, token: a.session)
        XCTAssertEqual(set.status, .noContent)
        let login = try await t.login(a.key)
        let phone = try XCTUnwrap(login.token)
        try await register(t, session: phone, token: phoneToken)
        try await CallTests.allowVoice(t.app)
        return Fixture(t: t, mock: mock, sender: sender, browser: a.session, phone: phone, userID: a.userID, key: a.key)
    }

    private static func register(_ t: TestApp, session: String, token: String) async throws {
        for path in ["/v1/push/devices", "/v1/push/voip-devices"] {
            var body = ["token": token, "bundleId": "de.linolaske.todo", "environment": "sandbox"]
            if path == "/v1/push/devices" { body["platform"] = "ios" }
            let r = try await t.json(.POST, path, body, token: session)
            XCTAssertTrue([.ok, .created].contains(r.status), "\(path) \(r.status) \(r.body ?? [:])")
        }
    }

    private func assertPhoneSilent(after end: (Fixture) async throws -> Void, file: StaticString = #filePath, line: UInt = #line) async throws {
        let f = try await Self.make()
        do {
            try await end(f)
            let reached = try await Self.reachedByCall(f)
            XCTAssertEqual(reached, [], "the signed-out phone must not ring", file: file, line: line)
            let alerts = try await Self.reachedByAlert(f)
            XCTAssertEqual(alerts, [], "the signed-out phone gets no notification", file: file, line: line)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    private static func reachedByCall(_ f: Fixture) async throws -> [String] {
        try await Call.query(on: f.t.app.db).delete()
        let before = f.mock.requests.count
        let call = try await f.t.json(.POST, "/v1/calls", ["reason": "Frage", "callerName": "Brain"], token: f.browser)
        XCTAssertEqual(call.status, .created, "\(call.body ?? [:])")
        return f.mock.requests.dropFirst(before).map(\.deviceToken)
    }

    /// The test notification goes to every device that would get a real one.
    private static func reachedByAlert(_ f: Fixture) async throws -> [String] {
        let before = f.mock.requests.count
        let test = try await f.t.json(.POST, "/v1/push/test", token: f.browser)
        XCTAssertEqual(test.status, .ok, "\(test.body ?? [:])")
        return f.mock.requests.dropFirst(before).map(\.deviceToken).sorted()
    }

    func testSignedInPhoneIsReached() async throws {
        let f = try await Self.make()
        let alert = try await Self.reachedByAlert(f)
        XCTAssertEqual(alert, [Self.phoneToken])
        let call = try await Self.reachedByCall(f)
        XCTAssertEqual(call, [Self.phoneToken])
        await f.t.shutdown()
    }

    func testPasswordChangeSilencesTheOtherPhone() async throws {
        try await assertPhoneSilent { f in
            let r = try await f.t.json(.POST, "/v1/me/password", Self.newPassword, token: f.browser)
            XCTAssertEqual(r.status, .noContent)
        }
    }

    func testSigningOutOnThePhoneSilencesIt() async throws {
        try await assertPhoneSilent { f in
            let r = try await f.t.json(.POST, "/v1/auth/logout", [:], token: f.phone)
            XCTAssertEqual(r.status, .noContent)
        }
    }

    func testEndingThePhoneSessionSilencesIt() async throws {
        try await assertPhoneSilent { f in
            let sessions = try await f.t.json(.GET, "/v1/me/sessions", token: f.phone).list!
            let own = try XCTUnwrap(sessions.first { $0["current"] as? Bool == true }?["id"] as? String)
            let r = try await f.t.json(.DELETE, "/v1/me/sessions/\(own)", token: f.browser)
            XCTAssertEqual(r.status, .noContent)
        }
    }

    func testEndingAllOtherSessionsSilencesThePhone() async throws {
        try await assertPhoneSilent { f in
            let r = try await f.t.json(.POST, "/v1/me/sessions/revoke-others", [:], token: f.browser)
            XCTAssertEqual(r.status, .noContent)
        }
    }

    func testExpiredPhoneSessionSilencesIt() async throws {
        try await assertPhoneSilent { f in
            try await UserSession.query(on: f.t.app.db).filter(\.$tokenHash == AuthSupport.hash(f.phone))
                .set(\.$expiresAt, to: Date().addingTimeInterval(-60)).update()
        }
    }

    /// A phone registered before sessions were recorded cannot be told apart, so it goes silent until the app registers again.
    func testPhoneWithoutRecordedSessionIsSilencedWithTheOthersAndReturnsOnRegistration() async throws {
        let f = try await Self.make()
        try await PushDevice.query(on: f.t.app.db).set(\.$sessionID, to: nil).update()
        try await VoIPDevice.query(on: f.t.app.db).set(\.$sessionID, to: nil).update()
        let before = try await Self.reachedByCall(f)
        XCTAssertEqual(before, [Self.phoneToken], "an upgrade alone silences nobody")
        let ended = try await f.t.json(.POST, "/v1/me/sessions/revoke-others", [:], token: f.browser)
        XCTAssertEqual(ended.status, .noContent)
        let silent = try await Self.reachedByCall(f)
        XCTAssertEqual(silent, [])
        let again = try await f.t.login(f.key)
        try await Self.register(f.t, session: try XCTUnwrap(again.token), token: Self.phoneToken)
        let back = try await Self.reachedByCall(f)
        XCTAssertEqual(back, [Self.phoneToken])
        await f.t.shutdown()
    }

    func testTheDeviceThatChangesThePasswordStaysReachable() async throws {
        let f = try await Self.make()
        let r = try await f.t.json(.POST, "/v1/me/password", Self.newPassword, token: f.phone)
        XCTAssertEqual(r.status, .noContent)
        let call = try await f.t.json(.POST, "/v1/calls", ["reason": "Frage", "callerName": "Brain"], token: f.phone)
        XCTAssertEqual(call.body?["deliveredDevices"] as? Int, 1)
        await f.t.shutdown()
    }

    /// A recovery replaces the lost passkey and ends every session, so the phone and open codes go with them.
    func testRecoverySilencesThePhoneAndVoidsOpenPairingCodes() async throws {
        let f = try await Self.make()
        let open = try await Self.pairingCode(f.t, session: f.browser)
        let issued = try await f.t.json(.POST, "/v1/identity/accounts/\(f.userID)/recovery", token: f.browser)
        let redeemed = try await f.t.json(.POST, "/v1/identity/recovery/redeem", ["code": issued.body!["token"]!])
        let token = try XCTUnwrap(redeemed.body?["token"] as? String)
        let begin = try await f.t.json(.POST, "/v1/identity/recovery/passkeys/begin", token: token)
        let challenge = (begin.body!["options"] as! [String: Any])["challenge"] as! String
        let key = VirtualAuthenticator()
        let done = try await f.t.json(.POST, "/v1/identity/recovery/passkeys/finish", [
            "challengeID": begin.body!["challengeID"]!, "credential": key.registrationResponse(challenge: challenge),
        ], token: token)
        XCTAssertEqual(done.status, .noContent)
        let late = try await f.t.json(.POST, "/v1/runner/pair", ["code": open])
        XCTAssertEqual(late.status, .unauthorized)
        let devices = try await PushDevice.reachable(of: UUID(uuidString: f.userID)!, on: f.t.app.db)
        XCTAssertTrue(devices.isEmpty)
        await f.t.shutdown()
    }

    // MARK: Old password

    func testChangingAPasswordNeedsTheOldOne() async throws {
        let f = try await Self.make()
        for body in [
            ["username": "alice", "password": "battery staple horse"],
            ["username": "alice", "password": "battery staple horse", "currentPassword": "wrong wrong wrong"],
        ] {
            let r = try await f.t.json(.POST, "/v1/me/password", body, token: f.browser)
            XCTAssertEqual(r.status, .forbidden, "\(body)")
            XCTAssertEqual(r.body?["reason"] as? String, "wrong_password")
        }
        // Nothing happened: the old password still signs in and the other session lives.
        let old = try await f.t.json(.POST, "/v1/auth/password/login", Self.password)
        XCTAssertEqual(old.status, .ok)
        let phone = try await f.t.json(.GET, "/v1/me", token: f.phone)
        XCTAssertEqual(phone.status, .ok)
        await f.t.shutdown()
    }

    func testGuessingTheOldPasswordIsLimited() async throws {
        let f = try await Self.make()
        let guess = ["username": "alice", "password": "battery staple horse", "currentPassword": "wrong wrong wrong"]
        var statuses: [HTTPStatus] = []
        for _ in 0..<11 { statuses.append(try await f.t.json(.POST, "/v1/me/password", guess, token: f.browser).status) }
        XCTAssertEqual(statuses.last, .tooManyRequests, "\(statuses)")
        await f.t.shutdown()
    }

    // MARK: Pairing codes

    private static func pairingCode(_ t: TestApp, session: String) async throws -> String {
        let r = try await t.json(.POST, "/v1/agents/devices", ["label": "Mac"], token: session)
        return try XCTUnwrap(r.body?["code"] as? String)
    }

    func testPasswordChangeVoidsAnOpenPairingCode() async throws {
        let f = try await Self.make()
        let paired = try await Self.pairingCode(f.t, session: f.browser)
        let done = try await f.t.json(.POST, "/v1/runner/pair", ["code": paired])
        XCTAssertEqual(done.status, .ok)
        let open = try await Self.pairingCode(f.t, session: f.phone)
        let changed = try await f.t.json(.POST, "/v1/me/password", Self.newPassword, token: f.browser)
        XCTAssertEqual(changed.status, .noContent)
        let late = try await f.t.json(.POST, "/v1/runner/pair", ["code": open])
        XCTAssertEqual(late.status, .unauthorized)
        // A computer that was already paired stays paired, and a new code works.
        let fresh = try await Self.pairingCode(f.t, session: f.browser)
        let again = try await f.t.json(.POST, "/v1/runner/pair", ["code": fresh])
        XCTAssertEqual(again.status, .ok)
        await f.t.shutdown()
    }

    func testPasskeyRevocationVoidsAnOpenPairingCode() async throws {
        let f = try await Self.make()
        let open = try await Self.pairingCode(f.t, session: f.browser)
        let key = try await f.t.json(.GET, "/v1/me/passkeys", token: f.browser).list!.first!["id"] as! String
        let revoked = try await f.t.json(.DELETE, "/v1/me/passkeys/\(key)", token: f.browser)
        XCTAssertEqual(revoked.status, .noContent)
        let late = try await f.t.json(.POST, "/v1/runner/pair", ["code": open])
        XCTAssertEqual(late.status, .unauthorized)
        await f.t.shutdown()
    }
}
