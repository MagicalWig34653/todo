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
                localOnly: { f.app.app.settings.voiceLocalOnlyProjects }, realtime: RealtimeConfig(), sendClient: { phone.toClient($0) }, sendUpstream: nil)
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
            // A real spoken sentence (OpenAI speech, PCM 24 kHz) shows whether speech_started carries the item_id that the
            // consent rule relies on, and whether the transcript names the same item. Only ids are compared, never printed.
            let tts = try await f.app.app.client.post(URI(string: config.baseURL + "/v1/audio/speech")) { req in
                req.headers.bearerAuthorization = .init(token: key)
                try req.content.encode(["model": "gpt-4o-mini-tts", "voice": "alloy", "input": "Ja, genau.", "response_format": "pcm"])
            }
            let pcm = tts.body.map { Data(buffer: $0) } ?? Data()
            XCTAssertEqual(tts.status, .ok, "speech for the spoken test sentence")
            for start in stride(from: 0, to: pcm.count, by: 4_800) {
                let chunk = pcm.subdata(in: start..<min(start + 4_800, pcm.count)).base64EncodedString()
                await session.fromClient("{\"type\":\"audio\",\"audio\":\"\(chunk)\"}")
            }
            for _ in 0..<15 { await session.fromClient("{\"type\":\"audio\",\"audio\":\"\(Data(count: 4_800).base64EncodedString())\"}") }
            let heard = Date().addingTimeInterval(20)
            while Date() < heard, upstreamTypes.upstream("conversation.item.input_audio_transcription.completed").isEmpty {
                try await Task.sleep(nanoseconds: 250_000_000)
            }
            let startedIDs = upstreamTypes.upstream("input_audio_buffer.speech_started").map { $0["item_id"] as? String ?? "" }
            let transcriptIDs = Set(upstreamTypes.upstream("conversation.item.input_audio_transcription.completed").compactMap { $0["item_id"] as? String })
            let withID = startedIDs.filter { !$0.isEmpty }
            print("SMOKE speech_started:", startedIDs.count, "davon mit item_id:", withID.count,
                  "Transkript-Items gleich:", !withID.isEmpty && transcriptIDs.isSubset(of: Set(withID)))
            XCTAssertFalse(startedIDs.isEmpty, "the spoken sentence was detected")
            XCTAssertEqual(withID.count, startedIDs.count, "speech_started carries item_id")
            XCTAssertFalse(transcriptIDs.isEmpty, "the sentence was transcribed")
            XCTAssertTrue(transcriptIDs.isSubset(of: Set(withID)), "transcripts name the items of speech_started")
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
