import Fluent
import XCTVapor
@testable import TodoKit

/// Telefon T3, card 77FD6EFF: the app starts the conversation after "Annehmen" with the `callID`; the brain then knows why it
/// called. Only an own call (404 otherwise); a reason that names a local-only (Kubus) project never reaches OpenAI.
final class VoiceCallBindingTests: XCTestCase {
    private func run(_ body: (AgentFixture) async throws -> Void) async throws {
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig()
        config.apiKey = "sk-server-test"
        f.app.app.speechConfig = config
        f.app.app.callQuietHours.startMinute = 0
        f.app.app.callQuietHours.endMinute = 0
        do { try await body(f) } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }

    private func ring(_ f: AgentFixture, reason: String?) async throws -> String {
        var body: [String: Any] = [:]
        if let reason { body["reason"] = reason }
        let r = try await f.app.json(.POST, "/v1/calls", body, token: f.human)
        return try XCTUnwrap(r.body?["id"] as? String, "\(r.status) \(r.body ?? [:])")
    }

    private func start(_ f: AgentFixture, callID: String, token: String? = nil) async throws -> (status: HTTPStatus, id: UUID?) {
        let r = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone", "callID": callID], token: token ?? f.human)
        return (r.status, UUID(uuidString: r.body?["id"] as? String ?? ""))
    }

    /// What OpenAI receives: the instructions of `session.update`.
    private func instructions(_ f: AgentFixture, conversation: UUID) async throws -> String {
        let wire = Wire()
        let s = RealtimeConversation(conversationID: conversation, owner: f.user, db: f.app.app.db, speech: f.app.app.speechConfig,
                                     localOnly: { f.app.app.settings.voiceLocalOnlyProjects },
                                     realtime: RealtimeConfig(), sendClient: { wire.toClient($0) }, sendUpstream: { wire.toUpstream($0) })
        await s.open()
        let session = (wire.upstream("session.update").first?["session"] as? [String: Any])?["instructions"] as? String
        return try XCTUnwrap(session)
    }

    func testTheReasonOfTheOwnCallIsPartOfTheInstructions() async throws {
        try await run { f in
            let call = try await ring(f, reason: "Freigabe für den Deploy nötig")
            let started = try await start(f, callID: call)
            XCTAssertEqual(started.status, .created)
            let text = try await instructions(f, conversation: try XCTUnwrap(started.id))
            XCTAssertTrue(text.contains("„Freigabe für den Deploy nötig“"), text)
        }
    }

    func testForeignUnknownAndMalformedCallIDsAreNotFoundAndStartNothing() async throws {
        try await run { f in
            let call = try await ring(f, reason: "Nur für mich")
            let other = User(displayName: "Vaty", isAdmin: true)
            try await other.save(on: f.app.app.db)
            let token = AuthSupport.randomToken()
            try await UserSession(userID: other.requireID(), tokenHash: AuthSupport.hash(token), expiresAt: Date().addingTimeInterval(3600))
                .save(on: f.app.app.db)
            let foreign = try await start(f, callID: call, token: token)
            XCTAssertEqual(foreign.status, .notFound)
            let unknown = try await start(f, callID: UUID().uuidString)
            XCTAssertEqual(unknown.status, .notFound)
            let malformed = try await start(f, callID: "nope")
            XCTAssertEqual(malformed.status, .notFound)
            let count = try await VoiceConversation.query(on: f.app.app.db).count()
            XCTAssertEqual(count, 0)
        }
    }

    func testAReasonThatNamesALocalOnlyProjectNeverReachesOpenAI() async throws {
        try await run { f in
            let parent = try await f.app.json(.POST, "/v1/projects", ["name": "Kubus"], token: f.human)
            let parentID = try XCTUnwrap(parent.body?["id"] as? String)
            _ = try await f.app.json(.POST, "/v1/projects", ["name": "Praxis Portal", "parentID": parentID], token: f.human)
            for reason in ["Kubus: Export klemmt", "Frage zum Praxis-Portal"] {
                let call = try await ring(f, reason: reason)
                let started = try await start(f, callID: call)
                XCTAssertEqual(started.status, .created)
                let text = try await instructions(f, conversation: try XCTUnwrap(started.id))
                XCTAssertFalse(text.contains("Export klemmt"), text)
                XCTAssertFalse(text.contains("Praxis"), text)
                XCTAssertTrue(text.contains("Den Grund darfst du hier nicht nennen"), text)
                _ = try await f.app.json(.POST, "/v1/calls/\(call)/outcome", ["status": "answered"], token: f.human)
            }
        }
    }

    func testWithoutACallOrAReasonTheInstructionsStayAsBefore() async throws {
        try await run { f in
            let plain = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "iphone"], token: f.human)
            let a = try await instructions(f, conversation: try XCTUnwrap(UUID(uuidString: plain.body?["id"] as? String ?? "")))
            XCTAssertEqual(a, RealtimeConversation.instructions)
            let call = try await ring(f, reason: nil)
            let started = try await start(f, callID: call)
            let b = try await instructions(f, conversation: try XCTUnwrap(started.id))
            XCTAssertEqual(b, RealtimeConversation.instructions)
        }
    }
}
