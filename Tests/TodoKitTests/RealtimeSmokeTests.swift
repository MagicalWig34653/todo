import Fluent
import XCTVapor
@testable import TodoKit

/// Smoke against the real OpenAI Realtime service (card 47829A7A, acceptance finding 3). Runs only with
/// `TODO_REALTIME_SMOKE=1` and `OPENAI_API_KEY` in the environment; never in CI. Prints a protocol without content:
/// event types, states and token counts only (no audio, no transcripts, no instructions).
///
///     TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests
final class RealtimeSmokeTests: XCTestCase {
    func testHandshakeSessionToneToolCallAndCostAgainstOpenAI() async throws {
        let env = ProcessInfo.processInfo.environment
        guard env["TODO_REALTIME_SMOKE"] == "1", let key = env["OPENAI_API_KEY"], !key.isEmpty else {
            throw XCTSkip("set TODO_REALTIME_SMOKE=1 and OPENAI_API_KEY to talk to OpenAI")
        }
        let f = try await AgentFixture.make()
        f.user.isAdmin = true
        try await f.user.save(on: f.app.app.db)
        var config = SpeechConfig(); config.apiKey = key
        f.app.app.speechConfig = config
        do {
            let p = try await f.app.json(.POST, "/v1/projects", ["name": "Smoke"], token: f.human)
            let t = try await f.app.json(.POST, "/v1/tasks", ["projectID": try XCTUnwrap(p.body?["id"] as? String), "title": "Smoke"], token: f.human)
            _ = try await f.app.json(.POST, "/v1/tasks/\(try XCTUnwrap(t.body?["id"] as? String))/questions",
                                     ["prompt": "Test?", "options": ["A", "B"]], token: f.human)
            let started = try await f.app.json(.POST, "/v1/voice/conversations", ["client": "smoke"], token: f.human)
            let id = try XCTUnwrap(UUID(uuidString: started.body?["id"] as? String ?? ""), "\(started.status)")
            let phone = Wire()
            let upstreamTypes = Wire()
            let session = RealtimeConversation(conversationID: id, owner: f.user, db: f.app.app.db, speech: config,
                realtime: RealtimeConfig(), sendClient: { phone.toClient($0) }, sendUpstream: nil)
            let link = try await WebSocketRealtimeUpstream().connect(url: RealtimeConfig().url(base: config.baseURL), apiKey: key,
                onText: { text in upstreamTypes.toUpstream(text); await session.fromUpstream(text) }, onClose: {})
            await session.setUpstream(link.send)
            await session.open()
            // One second of silence, then the opening response (greeting plus next_item) has to come back.
            let silence = Data(count: 48_000).base64EncodedString()
            await session.fromClient("{\"type\":\"audio\",\"audio\":\"\(silence)\"}")
            let deadline = Date().addingTimeInterval(30)
            while Date() < deadline, upstreamTypes.upstream("response.done").count < 2 {
                try await Task.sleep(nanoseconds: 250_000_000)
            }
            await link.close()
            var seen: [String: Int] = [:]
            for e in upstreamTypes.upstream { seen[e["type"] as? String ?? "?", default: 0] += 1 }
            let rows = try await VoiceSpeechUsage.query(on: f.app.app.db).all()
            print("SMOKE events:", seen.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " "))
            print("SMOKE phone:", Set(phone.client.compactMap { $0["type"] as? String }).sorted().joined(separator: " "))
            print("SMOKE booked micro EUR:", rows.map(\.costMicroEUR))
            XCTAssertNil(seen["error"], "OpenAI reported an error (codes only on the phone: \(phone.client("error").compactMap { $0["code"] }))")
            XCTAssertNotNil(seen["session.updated"], "session.update accepted")
            XCTAssertNotNil(seen["response.output_audio.delta"], "tone back")
            XCTAssertNotNil(seen["response.function_call_arguments.done"], "tool call (next_item)")
            XCTAssertFalse(rows.isEmpty, "cost booked")
        } catch { await f.app.shutdown(); throw error }
        await f.app.shutdown()
    }
}
