import Fluent
import XCTVapor
@testable import TodoKit

/// Conversation API of T2 (card 47829A7A, concept T2 at 4b6854e): right "Sprache nutzen", route choice by heartbeat, the
/// question when the Mac fails (scene 03), text only at the limit, and the measurement protocol. Real HTTP like the apps.
final class VoiceConversationTests: XCTestCase {
    private func run(admin: Bool = true, _ configure: (inout SpeechConfig) -> Void = { _ in },
                     _ body: (AgentFixture) async throws -> Void) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = admin
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        configure(&config)
        f.app.app.speechConfig = config
        do { try await body(f) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func person(_ f: AgentFixture, _ name: String) async throws -> (user: User, token: String) {
        let user = User(displayName: name, isAdmin: false)
        try await user.save(on: f.app.app.db)
        let token = AuthSupport.randomToken()
        try await UserSession(userID: user.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600)).save(on: f.app.app.db)
        return (user, token)
    }

    private func macOnline(_ f: AgentFixture) async throws {
        let hb = try await f.app.json(.POST, "/v1/runner/voice/heartbeat",
                                      ["capabilities": ["sprache"], "endpoints": ["192.168.1.20:7443", "100.64.0.7:7443"]], token: f.runner)
        XCTAssertEqual(hb.status, .ok, "\(hb.body ?? [:])")
    }

    private func start(_ f: AgentFixture, token: String? = nil) async throws -> (status: HTTPStatus, body: [String: Any]) {
        let r = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone", "appVersion": "1.0", "network": "wlan"],
                                     token: token ?? f.human)
        return (r.status, r.body ?? [:])
    }

    private func events(_ f: AgentFixture, _ id: String, token: String? = nil) async throws -> [[String: Any]] {
        let r = try await f.app.json(.GET, "/v1/voice/conversations/\(id)/events?after=0", token: token ?? f.human)
        XCTAssertEqual(r.status, .ok, "\(r.body ?? [:])")
        return r.body?["events"] as? [[String: Any]] ?? []
    }

    private func spend(_ f: AgentFixture, cents: Int, user: UUID? = nil) async throws {
        let row = VoiceSpeechUsage()
        row.ownerID = try user ?? f.user.requireID(); row.month = SpeechService.month(Date()); row.characters = 0
        row.costMicroEUR = cents * 10_000
        try await row.save(on: f.app.app.db)
    }

    // MARK: DoD 1, route choice

    func testFreshHeartbeatChoosesTheMacWithDirectEndpointsAndATicketOnlyThatMacAccepts() async throws {
        try await run { f in
            try await macOnline(f)
            let s = try await start(f)
            XCTAssertEqual(s.status, .created, "\(s.body)")
            XCTAssertEqual(s.body["route"] as? String, "local")
            XCTAssertEqual(s.body["state"] as? String, "Z2")
            let local = try XCTUnwrap(s.body["local"] as? [String: Any])
            XCTAssertEqual(local["deviceID"] as? String, f.deviceID)
            XCTAssertEqual(local["deviceLabel"] as? String, "Mac")
            XCTAssertEqual(local["endpoints"] as? [String], ["192.168.1.20:7443", "100.64.0.7:7443"])
            let ticket = try XCTUnwrap(local["ticket"] as? String)
            let id = try XCTUnwrap(s.body["id"] as? String)

            // The Mac checks the ticket the phone shows it (direct LAN/Tailscale connection).
            let ok = try await f.app.json(.POST, "/v1/runner/voice/conversations/\(id)/ticket", ["ticket": ticket], token: f.runner)
            XCTAssertEqual(ok.status, .ok, "\(ok.body ?? [:])")
            XCTAssertEqual(ok.body?["ownerID"] as? String, try f.user.requireID().uuidString)
            let wrong = try await f.app.json(.POST, "/v1/runner/voice/conversations/\(id)/ticket", ["ticket": "nope"], token: f.runner)
            XCTAssertEqual(wrong.status, .forbidden)
            // The Mac is busy now: a second conversation does not get it.
            let second = try await start(f)
            XCTAssertEqual(second.body["route"] as? String, "openai")
        }
    }

    func testWithoutMacTheServerTakesOpenAIAndShowsTheUsage() async throws {
        try await run { f in
            try await spend(f, cents: 120)
            let s = try await start(f)
            XCTAssertEqual(s.status, .created, "\(s.body)")
            XCTAssertEqual(s.body["route"] as? String, "openai")
            XCTAssertNil(s.body["local"])
            let usage = try XCTUnwrap(s.body["usage"] as? [String: Any])
            XCTAssertEqual(usage["usedCents"] as? Int, 120)
            XCTAssertEqual(usage["limitCents"] as? Int, 500)
            XCTAssertEqual(usage["warning"] as? Bool, false)
            XCTAssertEqual(s.body["streamPath"] as? String, "/v1/voice/conversations/\(s.body["id"] as! String)/stream")
        }
    }

    func testKubusNoticeOnlyForPersonsWithKubusProjectsOnTheOpenAIRoute() async throws {
        try await run { f in
            let plain = try await start(f)
            XCTAssertEqual(plain.body["kubusNotice"] as? Bool, false)
            XCTAssertNil(plain.body["kubusNoticeText"])
            _ = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus Praxis"], token: f.human)
            let s = try await start(f)
            XCTAssertEqual(s.body["route"] as? String, "openai", "Kubus is no reason for the local route (E34C6945)")
            XCTAssertEqual(s.body["kubusNotice"] as? Bool, true)
            XCTAssertEqual(s.body["kubusNoticeText"] as? String, "Über OpenAI bitte keine Patientendaten nennen.")
        }
    }

    func testStaleHeartbeatDoesNotCount() async throws {
        try await run { f in
            try await macOnline(f)
            let device = try await RunnerDevice.find(UUID(uuidString: f.deviceID), on: f.app.app.db)!
            device.lastSeenAt = Date().addingTimeInterval(-120)
            try await device.save(on: f.app.app.db)
            let s = try await start(f)
            XCTAssertEqual(s.body["route"] as? String, "openai")
        }
    }

    func testLimitReachedWithoutMacMeansTextOnlyWithSceneSixCaseA() async throws {
        try await run { f in
            try await spend(f, cents: 500)
            let s = try await start(f)
            XCTAssertEqual(s.status, .conflict)
            XCTAssertEqual(s.body["reason"] as? String, "no_route")
            XCTAssertEqual(s.body["case"] as? String, "mac_off_and_limit")
            XCTAssertEqual(s.body["title"] as? String, "Gerade kein Gespräch möglich")
        }
    }

    func testLimitReachedButMacOnlineStartsLocal() async throws {
        try await run { f in
            try await spend(f, cents: 500)
            try await macOnline(f)
            let s = try await start(f)
            XCTAssertEqual(s.body["route"] as? String, "local")
        }
    }

    func testFixedRouteOnAMacThatIsOffIsSceneSixCaseB() async throws {
        try await run { f in
            let put = try await f.app.json(.PUT, "/v1/me/voice-conversation/route", ["route": "mac", "deviceID": f.deviceID], token: f.human)
            XCTAssertEqual(put.status, .ok, "\(put.body ?? [:])")
            let s = try await start(f)
            XCTAssertEqual(s.status, .conflict)
            XCTAssertEqual(s.body["case"] as? String, "fixed_mac_off")
        }
    }

    func testMacLostAsksAndYesSwitchesToOpenAI() async throws {
        try await run { f in
            try await spend(f, cents: 120)
            try await macOnline(f)
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            let lost = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/mac-lost", token: f.human)
            XCTAssertEqual(lost.status, .ok, "\(lost.body ?? [:])")
            XCTAssertEqual(lost.body?["state"] as? String, "Z7")
            let question = try XCTUnwrap(try await events(f, id).last)
            XCTAssertEqual(question["kind"] as? String, "route_question")
            XCTAssertEqual(question["text"] as? String, "Dein Mac ist weg. Über OpenAI weiter?")
            XCTAssertEqual(question["detail"] as? String, "Kostet Geld. Diesen Monat 1,20\u{00A0}€ von 5\u{00A0}€.")
            XCTAssertEqual(question["buttons"] as? [String], ["Über OpenAI weiter", "Mit Text weiter"])

            let yes = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/route-answer", ["accept": true, "via": "voice"], token: f.human)
            XCTAssertEqual(yes.status, .ok, "\(yes.body ?? [:])")
            XCTAssertEqual(yes.body?["route"] as? String, "openai")
            XCTAssertEqual(yes.body?["state"] as? String, "Z2", "back to the state before")
            let switched = try XCTUnwrap(try await events(f, id).last)
            XCTAssertEqual(switched["kind"] as? String, "route_switched")
            XCTAssertEqual(switched["text"] as? String, "Gut, ich spreche über OpenAI weiter.")
            let channel = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertTrue(channel.contains { $0.hasPrefix("Ab ") && $0.hasSuffix(" über OpenAI. Dein Mac war nicht erreichbar.") }, "\(channel)")
            let c = try await VoiceConversation.find(UUID(uuidString: id), on: f.app.app.db)!
            XCTAssertEqual(c.questionAnswer, "ja")
            XCTAssertEqual(c.routeSwitches, 1)
            XCTAssertEqual(c.routeSwitchReason, "mac_weg")
        }
    }

    func testMacLostNoOrTimeoutEndsWithText() async throws {
        try await run { f in
            try await macOnline(f)
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            _ = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/mac-lost", token: f.human)
            let no = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/route-answer", ["accept": false, "via": "button"], token: f.human)
            XCTAssertEqual(no.body?["state"] as? String, "Z8")
            XCTAssertEqual(try await events(f, id).last?["text"] as? String, "Dann schreib mir weiter.")

            // Second conversation: no answer within 10 s.
            try await macOnline(f)
            let id2 = try XCTUnwrap(try await start(f).body["id"] as? String)
            _ = try await f.app.json(.POST, "/v1/voice/conversations/\(id2)/mac-lost", token: f.human)
            let c = try await VoiceConversation.find(UUID(uuidString: id2), on: f.app.app.db)!
            c.questionAt = Date().addingTimeInterval(-11)
            try await c.save(on: f.app.app.db)
            let state = try await f.app.json(.GET, "/v1/voice/conversations/\(id2)", token: f.human)
            XCTAssertEqual(state.body?["state"] as? String, "Z8")
            let again = try await VoiceConversation.find(UUID(uuidString: id2), on: f.app.app.db)!
            XCTAssertEqual(again.questionAnswer, "keine")
        }
    }

    func testServerNoticesASilentMacByItsConversationHeartbeat() async throws {
        try await run { f in
            try await macOnline(f)
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            let beat = try await f.app.json(.POST, "/v1/runner/voice/conversations/\(id)/heartbeat", ["state": "Z2"], token: f.runner)
            XCTAssertEqual(beat.status, .ok, "\(beat.body ?? [:])")
            let c = try await VoiceConversation.find(UUID(uuidString: id), on: f.app.app.db)!
            c.macBeatAt = Date().addingTimeInterval(-16)
            try await c.save(on: f.app.app.db)
            XCTAssertEqual(try await events(f, id).last?["kind"] as? String, "route_question")
        }
    }

    func testMacLostOnAFixedMacOrAtTheLimitNeverAsks() async throws {
        try await run { f in
            try await macOnline(f)
            _ = try await f.app.json(.PUT, "/v1/me/voice-conversation/route", ["route": "mac", "deviceID": f.deviceID], token: f.human)
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            let lost = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/mac-lost", token: f.human)
            XCTAssertEqual(lost.body?["state"] as? String, "Z8")
            XCTAssertEqual(try await events(f, id).last?["text"] as? String, "Dein Mac ist nicht mehr erreichbar. Schreib mir weiter.")

            _ = try await f.app.json(.PUT, "/v1/me/voice-conversation/route", ["route": "auto"], token: f.human)
            try await spend(f, cents: 500)
            try await macOnline(f)
            let id2 = try XCTUnwrap(try await start(f).body["id"] as? String)
            let lost2 = try await f.app.json(.POST, "/v1/voice/conversations/\(id2)/mac-lost", token: f.human)
            XCTAssertEqual(lost2.body?["state"] as? String, "Z8")
            XCTAssertEqual(try await events(f, id2).last?["text"] as? String,
                           "Dein Mac ist nicht erreichbar, und die Monatsgrenze für OpenAI ist erreicht. Schreib mir weiter.")
        }
    }

    // MARK: DoD 5, right for all users

    func testRightSprecheNutzenForPersonsAndTeamsIncludingVaty() async throws {
        try await run { f in
            let vaty = try await person(f, "Vaty")
            let denied = try await start(f, token: vaty.token)
            XCTAssertEqual(denied.status, .forbidden)
            XCTAssertEqual(denied.body["reason"] as? String, "voice_not_allowed")
            XCTAssertEqual(denied.body["title"] as? String, "Gespräche sind für dich nicht freigeschaltet")
            let me = try await f.app.json(.GET, "/v1/me/voice-conversation", token: vaty.token)
            XCTAssertEqual(me.body?["allowed"] as? Bool, false)

            // Only who pays the server key (administrator) grants.
            let byVaty = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "person", "principalID": try vaty.user.requireID().uuidString],
                                              token: vaty.token)
            XCTAssertEqual(byVaty.status, .forbidden)
            let grant = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "person",
                "principalID": try vaty.user.requireID().uuidString, "monthlyLimitCents": 300], token: f.human)
            XCTAssertEqual(grant.status, .ok, "\(grant.body ?? [:])")
            let allowed = try await start(f, token: vaty.token)
            XCTAssertEqual(allowed.status, .created, "\(allowed.body)")
            XCTAssertEqual((allowed.body["usage"] as? [String: Any])?["limitCents"] as? Int, 300, "limit per person (S1)")
            // Vaty never gets the owner's Mac (card 8 not built: only own Macs).
            XCTAssertEqual(allowed.body["route"] as? String, "openai")
            // Vaty does not see the owner's conversations.
            let ownerConv = try XCTUnwrap(try await start(f).body["id"] as? String)
            let foreign = try await f.app.json(.GET, "/v1/voice/conversations/\(ownerConv)", token: vaty.token)
            XCTAssertEqual(foreign.status, .notFound)

            let grantID = try XCTUnwrap(grant.body?["id"] as? String)
            let revoke = try await f.app.json(.DELETE, "/v1/voice/grants/\(grantID)", token: f.human)
            XCTAssertEqual(revoke.status, .noContent)
            XCTAssertEqual(try await start(f, token: vaty.token).status, .forbidden)
        }
    }

    func testTeamGrantIsOffByDefaultAndOneClickTurnsItOn() async throws {
        try await run { f in
            let member = try await person(f, "Mitglied")
            let team = Team(name: "LAB", founderID: try f.user.requireID())
            try await team.save(on: f.app.app.db)
            try await TeamMembership(teamID: team.requireID(), userID: member.user.requireID(), accepted: true).save(on: f.app.app.db)
            XCTAssertEqual(try await start(f, token: member.token).status, .forbidden, "S2: off for team LAB until switched on")
            let on = try await f.app.json(.PUT, "/v1/voice/grants", ["principalType": "team", "principalID": try team.requireID().uuidString],
                                          token: f.human)
            XCTAssertEqual(on.status, .ok, "\(on.body ?? [:])")
            XCTAssertEqual(try await start(f, token: member.token).status, .created)
            let list = try await f.app.json(.GET, "/v1/voice/grants", token: f.human)
            XCTAssertEqual((list.body?["grants"] as? [[String: Any]])?.first?["principalName"] as? String, "LAB")
        }
    }

    // MARK: DoD 4, protocol

    func testTurnTimesAreStoredWithoutContentAndExportedAsCSV() async throws {
        try await run { f in
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            let turn = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/turns", ["nr": 1, "kind": "lagefrage",
                "speechMs": 2500, "pauseMs": 600, "immediateToneMs": 1500, "answerTextMs": 2100, "answerToneMs": 3300,
                "answerDurationMs": 4000, "interrupted": false], token: f.human)
            XCTAssertEqual(turn.status, .ok, "\(turn.body ?? [:])")
            XCTAssertEqual(turn.body?["firstToneMs"] as? Int, 1500, "the smaller of immediate and answer tone")
            XCTAssertEqual(turn.body?["withinTarget"] as? Bool, true, "target 2-3 s")
            _ = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)

            let csv = try await f.app.rawReply(.GET, "/v1/voice/metrics/turns.csv", body: Data(), token: f.human)
            XCTAssertEqual(csv.status, .ok)
            let lines = csv.text.split(separator: "\n")
            XCTAssertEqual(lines.first, "gespraech_id,nr,weg,art,sprechdauer_ms,pause_erkennung_ms,sofort_ton_ms,antwort_text_ms,antwort_ton_ms,erster_ton_ms,antwort_dauer_ms,unterbrochen,unterbrochen_in,stopp_ms,eingereiht,aussetzer_anzahl,fehler,server_erster_ton_ms")
            XCTAssertTrue(lines.dropFirst().first?.hasPrefix("\(id),1,openai,lagefrage,2500,600,1500,2100,3300,1500,4000,nein") == true, "\(lines)")
            let conv = try await f.app.rawReply(.GET, "/v1/voice/metrics/conversations.csv", body: Data(), token: f.human)
            XCTAssertTrue(conv.text.hasPrefix("gespraech_id,nutzer,geraet,netz,weg_wahl,weg_start,mac,start,ende,dauer_s,verbindungsaufbau_ms,"), conv.text)
            XCTAssertTrue(conv.text.contains(",person,"), "ende_grund")

            // Someone else sees only own rows; the administrator (who pays) sees all.
            let other = try await person(f, "Vaty")
            let theirs = try await f.app.rawReply(.GET, "/v1/voice/metrics/turns.csv", body: Data(), token: other.token)
            XCTAssertEqual(theirs.text.split(separator: "\n").count, 1)
        }
    }

    func testStateIsReadableAndEndIsIdempotent() async throws {
        try await run { f in
            let id = try XCTUnwrap(try await start(f).body["id"] as? String)
            let end = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)
            XCTAssertEqual(end.body?["state"] as? String, "Z11")
            let again = try await f.app.json(.POST, "/v1/voice/conversations/\(id)/end", ["reason": "person"], token: f.human)
            XCTAssertEqual(again.status, .ok)
            let header = try await ChannelMessage.query(on: f.app.app.db).filter(\.$kind == "status").all().compactMap(\.text)
            XCTAssertTrue(header.contains { $0.hasPrefix("Gespräch · ") && $0.contains("OpenAI") }, "\(header)")
        }
    }
}
