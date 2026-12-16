import Fluent
import XCTVapor
@testable import TodoKit

/// Telefon T3, server part (card 385ECBD5): VoIP push tokens, ringing the callee's devices, call log.
/// Full request path: router, auth, database, APNs sender with a mocked transport.
final class CallTests: XCTestCase {
    struct Fixture {
        let t: TestApp
        let mock: MockAPNs
        let owner: PushTests.Account
        let guest: PushTests.Account
    }

    func fixture(sender: Bool = true) async throws -> Fixture {
        let t = try await TestApp.make()
        let owner = try await PushTests.account(t, "Owner"), guest = try await PushTests.account(t, "Guest")
        let cfg = PushTests.config()
        t.app.settings.apns = cfg
        t.app.callQuietHours.now = { Self.berlin(14, 0) }
        try await Self.allowVoice(t.app)
        let mock = MockAPNs()
        if sender { t.app.apnsSender = try APNsSender(config: cfg, transport: mock) }
        return Fixture(t: t, mock: mock, owner: owner, guest: guest)
    }

    /// A call needs a possible conversation (card 08E93117): server key, and everybody may speak (administrator).
    static func allowVoice(_ app: Application) async throws {
        var speech = SpeechConfig()
        speech.apiKey = "sk-server-test"
        app.speechConfig = speech
        for user in try await User.query(on: app.db).all() {
            user.isAdmin = true; try await user.save(on: app.db)
        }
    }

    @discardableResult
    func registerVoIP(_ f: Fixture, _ a: PushTests.Account, token: String = String(repeating: "cd", count: 32)) async throws -> String {
        let r = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": token, "bundleId": "de.linolaske.todo", "environment": "sandbox", "appVersion": "1.0"], token: a.token)
        XCTAssertTrue([.ok, .created].contains(r.status), "\(r.status) \(r.body ?? [:])")
        return try XCTUnwrap(r.body?["id"] as? String)
    }

    // MARK: Token registration

    func testVoIPTokenIsRegisteredSeparatelyFromAlertTokens() async throws {
        let f = try await fixture()
        do {
            let token = String(repeating: "cd", count: 32)
            let first = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": token, "bundleId": "de.linolaske.todo", "environment": "sandbox"], token: f.owner.token)
            XCTAssertEqual(first.status, .created)
            XCTAssertNil(first.body?["token"], "the token is a credential and never returned")
            XCTAssertEqual(first.body?["bundleId"] as? String, "de.linolaske.todo")
            let again = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": token.uppercased(), "bundleId": "de.linolaske.todo", "environment": "sandbox"], token: f.owner.token)
            XCTAssertEqual(again.status, .ok, "idempotent per token")
            XCTAssertEqual(again.body?["id"] as? String, first.body?["id"] as? String)

            let voip = try await f.t.json(.GET, "/v1/push/voip-devices", token: f.owner.token)
            XCTAssertEqual(voip.list?.count, 1)
            let alert = try await f.t.json(.GET, "/v1/push/devices", token: f.owner.token)
            XCTAssertEqual(alert.list?.count, 0, "VoIP tokens never show up as alert devices")
            let foreign = try await f.t.json(.GET, "/v1/push/voip-devices", token: f.guest.token)
            XCTAssertEqual(foreign.list?.count, 0)

            let bad = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": "nothex", "bundleId": "de.linolaske.todo"], token: f.owner.token)
            XCTAssertEqual(bad.status, .badRequest)
            let topic = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": token, "bundleId": "com.example.other"], token: f.owner.token)
            XCTAssertEqual(topic.status, .badRequest)
            let anonymous = try await f.t.json(.POST, "/v1/push/voip-devices", ["token": token, "bundleId": "de.linolaske.todo"])
            XCTAssertEqual(anonymous.status, .unauthorized)

            let id = try XCTUnwrap(first.body?["id"] as? String)
            let r1 = try await f.t.json(.DELETE, "/v1/push/voip-devices/\(id)", token: f.guest.token)
            XCTAssertEqual(r1.status, .notFound)
            let r2 = try await f.t.json(.DELETE, "/v1/push/voip-devices/\(id)", token: f.owner.token)
            XCTAssertEqual(r2.status, .noContent)
            let r3 = try await f.t.json(.GET, "/v1/push/voip-devices", token: f.owner.token)
            XCTAssertEqual(r3.list?.count, 0)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: Ringing

    func testStartingACallSendsAVoIPPushToTheCalleesVoIPDevicesOnly() async throws {
        let f = try await fixture()
        do {
            let alert = try await f.t.json(.POST, "/v1/push/devices", ["token": String(repeating: "ab", count: 32), "platform": "ios", "bundleId": "de.linolaske.todo", "environment": "sandbox"], token: f.owner.token)
            XCTAssertEqual(alert.status, .created)
            try await registerVoIP(f, f.owner)
            try await registerVoIP(f, f.guest, token: String(repeating: "ef", count: 32))

            let r = try await f.t.json(.POST, "/v1/calls", ["reason": "Freigabe für den Deploy nötig", "callerName": "Brain"], token: f.owner.token)
            XCTAssertEqual(r.status, .created, "\(r.body ?? [:])")
            XCTAssertEqual(r.body?["status"] as? String, "ringing")
            XCTAssertEqual(r.body?["deliveredDevices"] as? Int, 1)
            XCTAssertEqual(r.body?["callerName"] as? String, "Brain")
            let callID = try XCTUnwrap(r.body?["id"] as? String)

            XCTAssertEqual(f.mock.requests.count, 1, "only the caller's own VoIP device rings, never alert devices or other accounts")
            let push = try XCTUnwrap(f.mock.requests.first)
            XCTAssertEqual(push.pushType, "voip")
            XCTAssertEqual(push.topic, "de.linolaske.todo.voip")
            XCTAssertEqual(push.deviceToken, String(repeating: "cd", count: 32))
            XCTAssertEqual(push.priority, 10)
            XCTAssertEqual(push.expiration, 0, "a call is delivered now or never")
            let payload = try XCTUnwrap(try JSONSerialization.jsonObject(with: push.body) as? [String: Any])
            XCTAssertEqual(payload["callID"] as? String, callID)
            XCTAssertEqual(payload["callerName"] as? String, "Brain")
            XCTAssertFalse(String(decoding: push.body, as: UTF8.self).contains("Deploy"), "the reason stays off the push channel")

            let busy = try await f.t.json(.POST, "/v1/calls", ["reason": "Noch was"], token: f.owner.token)
            XCTAssertEqual(busy.status, .conflict)
            XCTAssertEqual(busy.body?["reason"] as? String, "call_in_progress")
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testCallWithoutReachableDeviceIsMissedAtOnceAndDeadTokensAreRevoked() async throws {
        let f = try await fixture()
        do {
            let none = try await f.t.json(.POST, "/v1/calls", ["reason": "Niemand da"], token: f.owner.token)
            XCTAssertEqual(none.status, .created)
            XCTAssertEqual(none.body?["status"] as? String, "missed")
            XCTAssertEqual(none.body?["deliveredDevices"] as? Int, 0)

            try await registerVoIP(f, f.owner)
            f.mock.handler = { _ in APNsResponse(status: 410, reason: "Unregistered") }
            let dead = try await f.t.json(.POST, "/v1/calls", ["reason": "Altes Telefon"], token: f.owner.token)
            XCTAssertEqual(dead.body?["status"] as? String, "missed")
            let r4 = try await f.t.json(.GET, "/v1/push/voip-devices", token: f.owner.token)
            XCTAssertEqual(r4.list?.count, 0, "rejected token revoked")
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testCallWhilePushIsDisabledIsMissed() async throws {
        let f = try await fixture(sender: false)
        do {
            try await registerVoIP(f, f.owner)
            let r = try await f.t.json(.POST, "/v1/calls", [:], token: f.owner.token)
            XCTAssertEqual(r.status, .created)
            XCTAssertEqual(r.body?["status"] as? String, "missed")
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: Call log

    func testCallLogStoresAnsweredDeclinedAndMissedCalls() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)

            let startA = try await f.t.json(.POST, "/v1/calls", ["reason": "Eins"], token: f.owner.token)
            let a = try XCTUnwrap(startA.body?["id"] as? String)
            let r5 = try await f.t.json(.POST, "/v1/calls/\(a)/outcome", ["status": "answered"], token: f.guest.token)
            XCTAssertEqual(r5.status, .notFound,
                           "only the callee reports the outcome")
            let answered = try await f.t.json(.POST, "/v1/calls/\(a)/outcome", ["status": "answered"], token: f.owner.token)
            XCTAssertEqual(answered.status, .ok)
            XCTAssertEqual(answered.body?["status"] as? String, "answered")
            XCTAssertNotNil(answered.body?["outcomeAt"] as? String)
            let repeated = try await f.t.json(.POST, "/v1/calls/\(a)/outcome", ["status": "answered"], token: f.owner.token)
            XCTAssertEqual(repeated.status, .ok, "same outcome twice is idempotent")
            let flip = try await f.t.json(.POST, "/v1/calls/\(a)/outcome", ["status": "declined"], token: f.owner.token)
            XCTAssertEqual(flip.status, .conflict)
            XCTAssertEqual(flip.body?["reason"] as? String, "call_not_ringing")
            let r6 = try await f.t.json(.POST, "/v1/calls/\(a)/outcome", ["status": "ringing"], token: f.owner.token)
            XCTAssertEqual(r6.status, .badRequest)

            let startB = try await f.t.json(.POST, "/v1/calls", ["reason": "Zwei"], token: f.owner.token)
            let b = try XCTUnwrap(startB.body?["id"] as? String)
            let r7 = try await f.t.json(.POST, "/v1/calls/\(b)/outcome", ["status": "declined"], token: f.owner.token)
            XCTAssertEqual(r7.body?["status"] as? String, "declined")

            // Nobody picks up: after the ring timeout the call counts as missed without any report from the device.
            let startC = try await f.t.json(.POST, "/v1/calls", ["reason": "Drei"], token: f.owner.token)
            let c = try XCTUnwrap(startC.body?["id"] as? String)
            let found = try await Call.find(UUID(uuidString: c), on: f.t.app.db)
            let row = try XCTUnwrap(found)
            row.startedAt = Date().addingTimeInterval(-(CallService.ringTimeout + 5)); try await row.save(on: f.t.app.db)
            // Distinct whole seconds, so the order does not depend on the datetime precision of the database (MariaDB).
            for (id, age) in [(a, 30.0), (b, 20.0)] {
                let call = try await Call.find(UUID(uuidString: id), on: f.t.app.db)
                call?.startedAt = Date().addingTimeInterval(-age); try await call?.save(on: f.t.app.db)
            }

            let log = try await f.t.json(.GET, "/v1/calls", token: f.owner.token)
            XCTAssertEqual(log.status, .ok)
            let items = try XCTUnwrap(log.body?["items"] as? [[String: Any]])
            XCTAssertEqual(items.map { $0["id"] as? String }, [b, a, c], "newest start first (c was moved back past the timeout)")
            XCTAssertEqual(items.map { $0["status"] as? String }, ["declined", "answered", "missed"])
            XCTAssertEqual(items.last?["reason"] as? String, "Drei")
            let r8 = try await f.t.json(.POST, "/v1/calls/\(c)/outcome", ["status": "answered"], token: f.owner.token)
            XCTAssertEqual(r8.status, .conflict,
                           "an expired call can no longer be answered")

            let missed = try await f.t.json(.GET, "/v1/calls?status=missed", token: f.owner.token)
            XCTAssertEqual((missed.body?["items"] as? [[String: Any]])?.count, 1)
            let r9 = try await f.t.json(.GET, "/v1/calls?status=nope", token: f.owner.token)
            XCTAssertEqual(r9.status, .badRequest)
            let foreignLog = try await f.t.json(.GET, "/v1/calls", token: f.guest.token)
            XCTAssertEqual((foreignLog.body?["items"] as? [[String: Any]])?.count, 0,
                           "other accounts never see the call log")
            let r10 = try await f.t.json(.GET, "/v1/calls")
            XCTAssertEqual(r10.status, .unauthorized)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testReasonIsFilteredAndLimited() async throws {
        let f = try await fixture()
        do {
            let r = try await f.t.json(.POST, "/v1/calls", ["reason": "Token ghp_abcdefghijklmnopqrstuvwxyz0123456789 prüfen\nbitte"], token: f.owner.token)
            XCTAssertEqual(r.status, .created)
            let reason = try XCTUnwrap(r.body?["reason"] as? String)
            XCTAssertFalse(reason.contains("ghp_"), reason)
            XCTAssertFalse(reason.contains("\n"))
            let r11 = try await f.t.json(.POST, "/v1/calls", ["reason": String(repeating: "x", count: 201)], token: f.owner.token)
            XCTAssertEqual(r11.status, .badRequest)
            let r12 = try await f.t.json(.POST, "/v1/calls", ["callerName": String(repeating: "x", count: 61)], token: f.owner.token)
            XCTAssertEqual(r12.status, .badRequest)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testLockedAccountLosesItsVoIPTokens() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            let admin = User(displayName: "Admin", isAdmin: true); try await admin.save(on: f.t.app.db)
            try await AccountLock.apply(.disable, userID: f.owner.id, actor: admin, allowSelf: false, on: f.t.app.db)
            let active = try await VoIPDevice.query(on: f.t.app.db).filter(\.$userID == f.owner.id).filter(\.$revokedAt == nil).count()
            XCTAssertEqual(active, 0)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: No ring without a possible conversation (card 08E93117)

    func testNoCallRingsWhenNoConversationIsPossible() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            let found = try await User.query(on: f.t.app.db).filter(\.$displayName == "Owner").first()
            let owner = try XCTUnwrap(found)
            func refused(_ why: String) async throws {
                let r = try await f.t.json(.POST, "/v1/calls", ["reason": "Frage"], token: f.owner.token)
                XCTAssertEqual(r.status, .conflict, why)
                XCTAssertEqual(r.body?["reason"] as? String, "voice_unavailable", why)
            }
            owner.isAdmin = false; try await owner.save(on: f.t.app.db)
            try await refused("no right to use speech")
            let grant = VoiceGrant()
            grant.principalType = "person"; grant.principalID = try owner.requireID(); grant.monthlyLimitCents = 0; grant.grantedBy = try owner.requireID(); grant.createdAt = Date()
            try await grant.save(on: f.t.app.db)
            try await refused("monthly limit reached")
            grant.monthlyLimitCents = 500; try await grant.save(on: f.t.app.db)
            f.t.app.speechConfig.apiKey = nil
            try await refused("no OpenAI key on the server")
            XCTAssertEqual(f.mock.requests.count, 0, "nothing rings")
            let log = try await f.t.json(.GET, "/v1/calls", token: f.owner.token)
            XCTAssertEqual((log.body?["items"] as? [Any])?.count, 0, "nothing is logged")

            f.t.app.speechConfig.apiKey = "sk-server-test"
            let r = try await f.t.json(.POST, "/v1/calls", ["reason": "Frage"], token: f.owner.token)
            XCTAssertEqual(r.status, .created, "with a grant and room left the call rings")
            XCTAssertEqual(f.mock.requests.count, 1)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: Quiet hours (Lino 3.12., card 18C85554: "nie in der Nachtruhe")

    /// A wall-clock time in Berlin on a fixed winter day (CET) and a fixed summer day (CEST).
    static func berlin(_ hour: Int, _ minute: Int, summer: Bool = false) -> Date {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Europe/Berlin")!
        return c.date(from: DateComponents(year: 2026, month: summer ? 7 : 12, day: summer ? 15 : 4, hour: hour, minute: minute))!
    }

    func testQuietHoursCoverTenAtNightToSevenInTheMorningBerlinTime() {
        let q = QuietHours()
        for summer in [false, true] {
            XCTAssertFalse(q.contains(Self.berlin(7, 0, summer: summer)))
            XCTAssertFalse(q.contains(Self.berlin(14, 0, summer: summer)))
            XCTAssertFalse(q.contains(Self.berlin(21, 59, summer: summer)))
            XCTAssertTrue(q.contains(Self.berlin(22, 0, summer: summer)))
            XCTAssertTrue(q.contains(Self.berlin(0, 30, summer: summer)))
            XCTAssertTrue(q.contains(Self.berlin(6, 59, summer: summer)))
        }
    }

    func testNoCallRingsDuringQuietHours() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            f.t.app.callQuietHours.now = { Self.berlin(23, 30) }
            let night = try await f.t.json(.POST, "/v1/calls", ["reason": "Nachts"], token: f.owner.token)
            XCTAssertEqual(night.status, .conflict)
            XCTAssertEqual(night.body?["reason"] as? String, "quiet_hours")
            XCTAssertEqual(f.mock.requests.count, 0, "no VoIP push during quiet hours")
            let log = try await f.t.json(.GET, "/v1/calls", token: f.owner.token)
            XCTAssertEqual((log.body?["items"] as? [[String: Any]])?.count, 0, "a refused call is not logged")

            f.t.app.callQuietHours.now = { Self.berlin(7, 0) }
            let morning = try await f.t.json(.POST, "/v1/calls", ["reason": "Morgens"], token: f.owner.token)
            XCTAssertEqual(morning.status, .created)
            XCTAssertEqual(f.mock.requests.count, 1)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: Single call, concurrency, anonymizing

    func testTheAppReadsOneCallWithItsReason() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            let start = try await f.t.json(.POST, "/v1/calls", ["reason": "Freigabe Deploy", "callerName": "Brain"], token: f.owner.token)
            let id = try XCTUnwrap(start.body?["id"] as? String)
            let one = try await f.t.json(.GET, "/v1/calls/\(id)", token: f.owner.token)
            XCTAssertEqual(one.status, .ok)
            XCTAssertEqual(one.body?["reason"] as? String, "Freigabe Deploy")
            XCTAssertEqual(one.body?["callerName"] as? String, "Brain")
            XCTAssertEqual(one.body?["status"] as? String, "ringing")
            let foreign = try await f.t.json(.GET, "/v1/calls/\(id)", token: f.guest.token)
            XCTAssertEqual(foreign.status, .notFound)
            let unknown = try await f.t.json(.GET, "/v1/calls/\(UUID().uuidString)", token: f.owner.token)
            XCTAssertEqual(unknown.status, .notFound)
            let anonymous = try await f.t.json(.GET, "/v1/calls/\(id)")
            XCTAssertEqual(anonymous.status, .unauthorized)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testConcurrentStartsRingOnlyOnce() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            async let one = f.t.json(.POST, "/v1/calls", ["reason": "A"], token: f.owner.token)
            async let two = f.t.json(.POST, "/v1/calls", ["reason": "B"], token: f.owner.token)
            let statuses = try await [one.status, two.status]
            XCTAssertEqual(statuses.filter { $0 == .created }.count, 1, "\(statuses)")
            XCTAssertEqual(statuses.filter { $0 == .conflict }.count, 1, "\(statuses)")
            let ringing = try await Call.query(on: f.t.app.db).filter(\.$calleeID == f.owner.id).filter(\.$status == "ringing").count()
            XCTAssertEqual(ringing, 1)
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    func testAnonymizingDeletesCallLogAndVoIPTokens() async throws {
        let f = try await fixture()
        do {
            try await registerVoIP(f, f.owner)
            try await registerVoIP(f, f.guest, token: String(repeating: "ef", count: 32))
            let r1 = try await f.t.json(.POST, "/v1/calls", ["reason": "Eins"], token: f.owner.token)
            XCTAssertEqual(r1.status, .created)
            let r2 = try await f.t.json(.POST, "/v1/calls", ["reason": "Gast"], token: f.guest.token)
            XCTAssertEqual(r2.status, .created)
            let admin = User(displayName: "Admin", isAdmin: true); try await admin.save(on: f.t.app.db)
            try await AccountLock.apply(.anonymize, userID: f.owner.id, actor: admin, allowSelf: false, on: f.t.app.db)
            let devices = try await VoIPDevice.query(on: f.t.app.db).filter(\.$userID == f.owner.id).count()
            XCTAssertEqual(devices, 0, "anonymizing deletes the VoIP tokens, not only revokes them")
            let calls = try await Call.query(on: f.t.app.db).filter(\.$calleeID == f.owner.id).count()
            XCTAssertEqual(calls, 0, "anonymizing deletes the call log")
            let guestDevices = try await VoIPDevice.query(on: f.t.app.db).filter(\.$userID == f.guest.id).count()
            XCTAssertEqual(guestDevices, 1, "other accounts keep their tokens")
            let guestCalls = try await Call.query(on: f.t.app.db).filter(\.$calleeID == f.guest.id).count()
            XCTAssertEqual(guestCalls, 1, "other accounts keep their call log")
        } catch { await f.t.shutdown(); throw error }
        await f.t.shutdown()
    }

    // MARK: MCP

    func testMCPStartsACallAndReadsTheCallLog() async throws {
        let o = try await OAuthFixture.make()
        do {
            let cfg = PushTests.config()
            o.test.app.settings.apns = cfg
            o.test.app.callQuietHours.now = { Self.berlin(14, 0) }
            try await Self.allowVoice(o.test.app)
            let mock = MockAPNs()
            o.test.app.apnsSender = try APNsSender(config: cfg, transport: mock)
            let session = o.session
            let reg = try await o.test.json(.POST, "/v1/push/voip-devices", ["token": String(repeating: "cd", count: 32), "bundleId": "de.linolaske.todo"], token: session)
            XCTAssertEqual(reg.status, .created)

            let tokens = try await o.tokens()
            let list = try await o.rpc("tools/list", access: tokens.access)
            let names = ((list.body?["result"] as? [String: Any])?["tools"] as? [[String: Any]])?.compactMap { $0["name"] as? String } ?? []
            XCTAssertTrue(names.contains("start_call")); XCTAssertTrue(names.contains("list_calls"))

            let start = try await o.rpc("tools/call", ["name": "start_call", "arguments": ["reason": "Entscheidung über der Schwelle", "callerName": "Brain"]], access: tokens.access)
            let started = try Self.toolResult(start.body)
            XCTAssertEqual(started["status"] as? String, "ringing")
            XCTAssertEqual(mock.requests.count, 1)

            let read = try await o.rpc("tools/call", ["name": "list_calls", "arguments": ["status": "ringing"]], access: tokens.access)
            let items = try XCTUnwrap(try Self.toolResult(read.body)["items"] as? [[String: Any]])
            XCTAssertEqual(items.map { $0["id"] as? String }, [started["id"] as? String])

            let readOnly = try await o.tokens(scope: "tasks:read")
            let denied = try await o.rpc("tools/call", ["name": "start_call", "arguments": [:]], access: readOnly.access)
            let deniedResult = try XCTUnwrap(denied.body?["result"] as? [String: Any])
            XCTAssertEqual(deniedResult["isError"] as? Bool, true)
            XCTAssertEqual((deniedResult["content"] as? [[String: Any]])?.first?["text"] as? String, "insufficient_scope")
            XCTAssertEqual(mock.requests.count, 1)

            _ = try await o.test.json(.POST, "/v1/calls/\(try XCTUnwrap(started["id"] as? String))/outcome", ["status": "answered"], token: session)
            o.test.app.callQuietHours.now = { Self.berlin(23, 30) }
            let night = try await o.rpc("tools/call", ["name": "start_call", "arguments": ["reason": "Nachts"]], access: tokens.access)
            let nightResult = try XCTUnwrap(night.body?["result"] as? [String: Any])
            XCTAssertEqual(nightResult["isError"] as? Bool, true)
            XCTAssertEqual((nightResult["content"] as? [[String: Any]])?.first?["text"] as? String, "quiet_hours")
            XCTAssertEqual(mock.requests.count, 1, "no push during quiet hours")
            o.test.app.callQuietHours.now = { Self.berlin(14, 0) }
            o.test.app.speechConfig.apiKey = nil
            let mute = try await o.rpc("tools/call", ["name": "start_call", "arguments": ["reason": "Ohne Sprache"]], access: tokens.access)
            let muteResult = try XCTUnwrap(mute.body?["result"] as? [String: Any])
            XCTAssertEqual(muteResult["isError"] as? Bool, true)
            XCTAssertEqual((muteResult["content"] as? [[String: Any]])?.first?["text"] as? String, "voice_unavailable")
            XCTAssertEqual(mock.requests.count, 1, "no push without a possible conversation")
        } catch { await o.test.shutdown(); throw error }
        await o.test.shutdown()
    }

    static func toolResult(_ body: [String: Any]?) throws -> [String: Any] {
        let result = try XCTUnwrap(body?["result"] as? [String: Any], "\(body ?? [:])")
        XCTAssertNotEqual(result["isError"] as? Bool, true, "\(result)")
        let text = try XCTUnwrap((result["content"] as? [[String: Any]])?.first?["text"] as? String)
        return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any])
    }
}
