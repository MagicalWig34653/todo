import Fluent
import XCTVapor
@testable import TodoKit

/// Card 1D81916E: monthly limit, model and voice of the OpenAI voice are server settings (ADR 0025). A variable in the
/// environment still wins and locks; an invalid one switches the voice off as before and never stops the server.
final class VoiceSettingsTests: XCTestCase {
    private struct Fixture {
        let t: TestApp
        let admin: MailTests.Account
        let runtime: SettingsRuntime
    }

    /// Like `configureVoice` and `SettingsRuntime.bootstrap` at startup, with `env` as the process environment.
    private func fixture(env: [String: String] = [:]) async throws -> Fixture {
        let t = try await TestApp.make()
        var all = env
        all["SETTINGS_ENCRYPTION_KEY"] = String(repeating: "ab", count: 32)
        let snapshot = all
        let rt = SettingsRuntime(app: t.app, env: { snapshot[$0] }, keyRing: try .fromEnvironment(get: { snapshot[$0] }))
        t.app.settingsRuntime = rt
        t.app.speechConfig = (try? SpeechConfig.fromEnvironment(get: { snapshot[$0] })) ?? SpeechConfig()
        try await rt.bootstrap()
        return Fixture(t: t, admin: try await MailTests.account(t, "Root", admin: true), runtime: rt)
    }

    private func put(_ f: Fixture, _ key: String, _ value: Any, version: Int = 0) async throws -> (status: HTTPStatus, body: [String: Any]?) {
        let r = try await f.t.json(.PUT, "/v1/admin/settings/\(key)", ["value": value, "version": version], token: f.admin.token)
        return (r.status, r.body)
    }

    private func setting(_ f: Fixture, _ key: String) async throws -> [String: Any] {
        let r = try await f.t.json(.GET, "/v1/admin/settings", token: f.admin.token)
        return ((r.body?["settings"] as? [[String: Any]]) ?? []).first { $0["key"] as? String == key } ?? [:]
    }

    private func serverLimit(_ f: Fixture) async throws -> Int? {
        let r = try await f.t.json(.GET, "/v1/me/voice-conversation", token: f.admin.token)
        return (r.body?["usage"] as? [String: Any])?["limitCents"] as? Int
    }

    func testValuesStoredInThePWAApplyToTheServerAtOnceAndCanBeReset() async throws {
        let f = try await fixture(env: ["OPENAI_API_KEY": "sk-env"]); defer { Task { await f.t.shutdown() } }
        XCTAssertEqual(f.t.app.speechConfig.monthlyLimitCents, 500)

        for (key, value) in [("voice.monthlyLimitCents", 1200 as Any), ("voice.ttsModel", "tts-1"), ("voice.ttsVoice", "nova")] {
            let r = try await put(f, key, value)
            XCTAssertEqual(r.status, .ok, "\(key): \(r.body ?? [:])")
        }
        XCTAssertEqual(f.t.app.speechConfig.monthlyLimitCents, 1200)
        XCTAssertEqual(f.t.app.speechConfig.model, "tts-1")
        XCTAssertEqual(f.t.app.speechConfig.voice, "nova")
        XCTAssertEqual(f.t.app.speechConfig.apiKey, "sk-env")
        let limit = try await serverLimit(f)
        XCTAssertEqual(limit, 1200)

        for key in ["voice.monthlyLimitCents", "voice.ttsModel", "voice.ttsVoice"] {
            let r = try await f.t.json(.DELETE, "/v1/admin/settings/\(key)", token: f.admin.token)
            XCTAssertEqual(r.status, .ok, "\(key): \(r.body ?? [:])")
        }
        XCTAssertEqual(f.t.app.speechConfig.monthlyLimitCents, 500)
        XCTAssertEqual(f.t.app.speechConfig.model, "gpt-4o-mini-tts")
        XCTAssertEqual(f.t.app.speechConfig.voice, "alloy")
    }

    func testEnvironmentLocksAndWinsOverAStoredValue() async throws {
        let f = try await fixture(env: ["TODO_TTS_VOICE": "a-newer-voice", "TODO_TTS_MONTHLY_LIMIT_CENTS": "250"])
        defer { Task { await f.t.shutdown() } }
        // A value saved before the operator set the variable stays in the database and has no effect.
        let row = ServerSetting()
        row.settingKey = "voice.monthlyLimitCents"; row.value = "9000"; row.secret = false; row.version = 1; row.updatedAt = Date()
        try await row.save(on: f.t.app.db)
        await f.runtime.refresh(force: true)

        XCTAssertEqual(f.t.app.speechConfig.monthlyLimitCents, 250)
        XCTAssertEqual(f.t.app.speechConfig.voice, "a-newer-voice")
        let voice = try await setting(f, "voice.ttsVoice")
        XCTAssertEqual(voice["locked"] as? Bool, true)
        XCTAssertEqual(voice["origin"] as? String, "env")
        XCTAssertEqual(voice["value"] as? String, "a-newer-voice")
        let locked = try await put(f, "voice.monthlyLimitCents", 100, version: 1)
        XCTAssertEqual(locked.status, .conflict)
        XCTAssertEqual(locked.body?["reason"] as? String, "setting_locked")
    }

    func testInvalidVariableKeepsTheServerRunningWithTheVoiceOff() async throws {
        let f = try await fixture(env: ["OPENAI_API_KEY": "sk-env", "TODO_TTS_MONTHLY_LIMIT_CENTS": "viel"])
        defer { Task { await f.t.shutdown() } }
        XCTAssertNil(f.t.app.speechConfig.apiKey)
        XCTAssertNil(f.runtime.lastError)
        let limit = try await setting(f, "voice.monthlyLimitCents")
        XCTAssertEqual(limit["locked"] as? Bool, true)
        // Other settings still work: the voice variable is not a startup error.
        let other = try await put(f, "limits.loginLimit", 70)
        XCTAssertEqual(other.status, .ok, "\(other.body ?? [:])")
    }

    func testVoiceThatTheModelCannotSpeakIsRefusedWhenSaved() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let marin = try await put(f, "voice.ttsVoice", "marin")
        XCTAssertEqual(marin.status, .ok, "\(marin.body ?? [:])")
        let old = try await put(f, "voice.ttsModel", "tts-1")
        XCTAssertEqual(old.status, .unprocessableEntity)
        XCTAssertEqual(old.body?["reason"] as? String, "setting_dependency")
        XCTAssertTrue((old.body?["message"] as? String ?? "").contains("marin"), "\(old.body ?? [:])")
        let nova = try await put(f, "voice.ttsVoice", "nova", version: 1)
        XCTAssertEqual(nova.status, .ok)
        let now = try await put(f, "voice.ttsModel", "tts-1")
        XCTAssertEqual(now.status, .ok)
        let back = try await put(f, "voice.ttsVoice", "cedar", version: 2)
        XCTAssertEqual(back.status, .unprocessableEntity)
    }

    /// The page shows and takes the limit in euros; the API, the database and the variable stay in cents.
    func testTheLimitSaysThatItIsAnAmountInCent() async throws {
        let f = try await fixture(); defer { Task { await f.t.shutdown() } }
        let limit = try await setting(f, "voice.monthlyLimitCents")
        XCTAssertEqual(limit["unit"] as? String, "cent")
        XCTAssertEqual(limit["label"] as? String, "Monatslimit je Person (Euro)")
        XCTAssertFalse((limit["help"] as? String ?? "Cent").contains("Cent"))
        let voice = try await setting(f, "voice.ttsVoice")
        XCTAssertNil(voice["unit"])
    }

    /// The error names only what can still be changed: a value set by the environment cannot.
    func testTheRefusalDoesNotAdviseChangingALockedValue() async throws {
        let model = try await fixture(env: ["TODO_TTS_MODEL": "tts-1"]); defer { Task { await model.t.shutdown() } }
        let voice = try await put(model, "voice.ttsVoice", "marin")
        XCTAssertEqual(voice.body?["message"] as? String, "Das Modell tts-1 kennt die Stimme marin nicht. Bitte eine andere Stimme wählen.")
        let spoken = try await fixture(env: ["TODO_TTS_VOICE": "marin"]); defer { Task { await spoken.t.shutdown() } }
        let other = try await put(spoken, "voice.ttsModel", "tts-1")
        XCTAssertEqual(other.body?["message"] as? String, "Das Modell tts-1 kennt die Stimme marin nicht. Bitte ein anderes Modell wählen.")
    }

    func testOverviewSaysWhetherAKeyExistsWithoutShowingIt() async throws {
        for (env, expected) in [([:], false), (["OPENAI_API_KEY": "sk-env"], true)] as [([String: String], Bool)] {
            let f = try await fixture(env: env)
            let r = try await f.t.json(.GET, "/v1/admin/settings", token: f.admin.token)
            let key = ((r.body?["fixed"] as? [[String: Any]]) ?? []).first { $0["name"] as? String == "OPENAI_API_KEY" }
            XCTAssertEqual(key?["isSet"] as? Bool, expected)
            XCTAssertNil(key?["value"] as? String)
            await f.t.shutdown()
        }
    }
}
