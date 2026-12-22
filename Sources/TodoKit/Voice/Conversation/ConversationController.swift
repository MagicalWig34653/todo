import Fluent
import Vapor

/// T2 conversation API, first stage "Fragen klären per Gespräch" (contracts/voice.yaml 1.6.0, card 47829A7A): apps with the
/// person's session, grants for administrators, and the WebSocket of the OpenAI route.
struct ConversationController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let c = routes.grouped("v1", "voice", "conversations")
        c.post(use: start)
        c.get(":id", use: show)
        c.get(":id", "agenda", use: agenda)
        c.get(":id", "agenda", ":kind", ":item", use: details)
        c.post(":id", "agenda", ":kind", ":item", "propose", use: propose)
        c.post(":id", "agenda", ":kind", ":item", "confirm", use: confirm)
        c.post(":id", "agenda", ":kind", ":item", "later", use: later)
        c.post(":id", "end", use: end)
        c.post(":id", "turns", use: turn)
        c.webSocket(":id", "stream", maxFrameSize: .init(integerLiteral: WebSocketRealtimeUpstream.maxFrame),
                    shouldUpgrade: { req in req.eventLoop.makeFutureWithTask { try await self.shouldUpgrade(req) } },
                    onUpgrade: { req, ws in
                        // Synchronous on the event loop, before the first frame is read: Vapor's async variant starts the
                        // handler in a Task, and a frame the phone sends right after connecting could arrive before onText.
                        let inbox = Inbox()
                        ws.onText { _, text in await inbox.receive(text) }
                        Task { await self.stream(req, ws, inbox: inbox) }
                    })
        let m = routes.grouped("v1", "voice", "metrics")
        m.get("turns.csv", use: turnsCSV)
        m.get("conversations.csv", use: conversationsCSV)
        let g = routes.grouped("v1", "voice", "grants")
        g.get(use: grants)
        g.put(use: putGrant)
        g.delete(":id", use: deleteGrant)
        let me = routes.grouped("v1", "me", "voice-conversation")
        me.get(use: settings)
    }

    private func id(_ req: Request) throws -> UUID {
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.notFound) }
        return id
    }

    private func decode<T: Content>(_ type: T.Type, _ req: Request) throws -> T {
        do { return try req.content.decode(type) } catch { throw Abort(.badRequest, reason: "invalid_request") }
    }

    private func load(_ req: Request) async throws -> (User, VoiceConversation) {
        let user = try await req.requireUser()
        return (user, try await ConversationService.load(id(req), user: user, db: req.db,
                                                       localOnly: req.application.settings.voiceLocalOnlyProjects))
    }

    private func item(_ req: Request) throws -> (String, UUID) {
        guard let kind = req.parameters.get("kind"), let item = req.parameters.get("item", as: UUID.self) else { throw Abort(.notFound) }
        return (kind, item)
    }

    /// 201 with route, usage and agenda; 403 `voice_not_allowed`; 409 `no_route` (no key, or the monthly limit is reached).
    @Sendable func start(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        let body = (try? req.content.decode(StartConversationRequest.self)) ?? StartConversationRequest()
        do {
            let dto = try await ConversationService.start(user, body: body, config: req.application.speechConfig, db: req.db,
                                                          localOnly: req.application.settings.voiceLocalOnlyProjects)
            return try await dto.encodeResponse(status: .created, for: req)
        } catch is ConversationService.NotAllowed {
            let manager = try await ConversationService.limitManager(user, db: req.db) ?? "Die Verwaltung"
            return try await refusal(.forbidden, ["error": true, "reason": "voice_not_allowed",
                "title": "Gespräche sind für dich nicht freigeschaltet",
                "text": "\(manager) kann Gespräche für dich freischalten. Schreiben kannst du dem Brain jederzeit."], req)
        } catch let e as ConversationService.NoRoute {
            let text: String
            if e.c == .openAINotConfigured { text = try await ConversationService.missingKeySentence(user, db: req.db) }
            else { text = try await ConversationService.limitReachedSentence(user, db: req.db) }
            return try await refusal(.conflict, ["error": true, "reason": "no_route", "case": e.c.rawValue, "title": e.c.title, "text": text], req)
        }
    }

    private func refusal(_ status: HTTPStatus, _ body: [String: Any], _ req: Request) async throws -> Response {
        var headers = HTTPHeaders()
        headers.contentType = .json
        return Response(status: status, headers: headers, body: .init(data: try JSONSerialization.data(withJSONObject: body)))
    }

    @Sendable func show(_ req: Request) async throws -> ConversationDTO {
        let (user, c) = try await load(req)
        return try await ConversationService.dto(c, user: user, config: req.application.speechConfig, db: req.db,
                                                 localOnly: req.application.settings.voiceLocalOnlyProjects)
    }

    @Sendable func agenda(_ req: Request) async throws -> AgendaDTO {
        let (user, c) = try await load(req)
        return try await AgendaService.agenda(c, user: user, db: req.db)
    }

    @Sendable func details(_ req: Request) async throws -> AgendaDetailsDTO {
        let (user, c) = try await load(req)
        let (kind, item) = try item(req)
        return try await AgendaService.details(c, kind: kind, id: item, user: user, db: req.db)
    }

    @Sendable func propose(_ req: Request) async throws -> ProposalDTO {
        let (user, c) = try await load(req)
        let (kind, item) = try item(req)
        return try await AgendaService.propose(c, kind: kind, id: item, body: try decode(ProposeRequest.self, req), user: user, db: req.db)
    }

    @Sendable func confirm(_ req: Request) async throws -> SavedDTO {
        let (user, c) = try await load(req)
        let (kind, item) = try item(req)
        return try await AgendaService.confirm(c, kind: kind, id: item, user: user, db: req.db)
    }

    @Sendable func later(_ req: Request) async throws -> SavedDTO {
        let (_, c) = try await load(req)
        let (kind, item) = try item(req)
        return try await AgendaService.later(c, kind: kind, id: item, db: req.db)
    }

    @Sendable func end(_ req: Request) async throws -> ConversationDTO {
        let (user, c) = try await load(req)
        let body = (try? req.content.decode(EndConversationRequest.self)) ?? EndConversationRequest()
        let reasons = ["person", "stille", "verbindung", "grenze", "hoechstdauer", "fehler"]
        try await ConversationService.finish(c, state: .z11, reason: reasons.contains(body.reason ?? "") ? body.reason! : "person",
                                             user: user, db: req.db,
                                             localOnly: req.application.settings.voiceLocalOnlyProjects)
        return try await ConversationService.dto(c, user: user, config: req.application.speechConfig, db: req.db,
                                                 localOnly: req.application.settings.voiceLocalOnlyProjects)
    }

    @Sendable func turn(_ req: Request) async throws -> TurnDTO {
        let (_, c) = try await load(req)
        let t = try await ConversationService.addTurn(c, try decode(TurnRequest.self, req), db: req.db)
        return TurnDTO(nr: t.nr, firstToneMs: t.firstToneMs, withinTarget: t.firstToneMs.map { $0 <= 3000 })
    }

    private func range(_ req: Request) -> (Date?, Date?) {
        let f = ISO8601DateFormatter()
        return (req.query[String.self, at: "from"].flatMap(f.date(from:)), req.query[String.self, at: "to"].flatMap(f.date(from:)))
    }

    private func csv(_ text: String) -> Response {
        var headers = HTTPHeaders()
        headers.replaceOrAdd(name: .contentType, value: "text/csv; charset=utf-8")
        headers.replaceOrAdd(name: .cacheControl, value: "private, no-store")
        return Response(status: .ok, headers: headers, body: .init(string: text))
    }

    @Sendable func turnsCSV(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        let (from, to) = range(req)
        return csv(try await ConversationService.turnsCSV(user, from: from, to: to, db: req.db))
    }

    @Sendable func conversationsCSV(_ req: Request) async throws -> Response {
        let user = try await req.requireUser()
        let (from, to) = range(req)
        return csv(try await ConversationService.conversationsCSV(user, from: from, to: to, db: req.db))
    }

    @Sendable func grants(_ req: Request) async throws -> VoiceGrantList {
        let user = try await req.requireUser()
        guard user.isAdmin else { throw Abort(.forbidden, reason: "admin_required") }
        return VoiceGrantList(grants: try await ConversationService.grants(db: req.db))
    }

    @Sendable func putGrant(_ req: Request) async throws -> VoiceGrantDTO {
        try await ConversationService.putGrant(try decode(VoiceGrantRequest.self, req), by: req.requireUser(), db: req.db)
    }

    @Sendable func deleteGrant(_ req: Request) async throws -> HTTPStatus {
        try await ConversationService.deleteGrant(id(req), by: req.requireUser(), db: req.db)
        return .noContent
    }

    @Sendable func settings(_ req: Request) async throws -> VoiceConversationSettingsDTO {
        try await ConversationService.settings(req.requireUser(), config: req.application.speechConfig, db: req.db)
    }

    // MARK: WebSocket of the OpenAI route

    /// Only the owner's session, only an open conversation on the OpenAI route, only with a configured key.
    @Sendable func shouldUpgrade(_ req: Request) async throws -> HTTPHeaders? {
        let (_, c) = try await load(req)
        guard c.route == "openai", c.conversationState.isRunning || c.conversationState == .z10,
              req.application.speechConfig.apiKey != nil else { return nil }
        return [:]
    }

    /// `inbox` already receives the phone's frames (registered at the upgrade); they wait there while the conversation loads.
    @Sendable func stream(_ req: Request, _ ws: WebSocket, inbox: Inbox) async {
        guard let loaded = try? await load(req), let key = req.application.speechConfig.apiKey, let id = loaded.1.id else {
            try? await ws.close(); return
        }
        let (user, c) = loaded
        let app = req.application
        let db = req.db
        // Back from Z10 within 10 s: the state before (concept 1.2).
        if c.conversationState == .z10 {
            c.state = (ConversationState.z10.resume(.networkBack, before: ConversationState(rawValue: c.stateBefore ?? "") ?? .z2) ?? .z2).rawValue
            c.reconnects += 1; c.lostAt = nil
            try? await c.save(on: db)
        }
        let ended = EndFlag()
        // Upstream messages wait in the session until OpenAI is connected and the session is set up (`open`).
        let session = RealtimeConversation(conversationID: id, owner: user, db: db, speech: app.speechConfig,
            localOnly: { app.settings.voiceLocalOnlyProjects }, realtime: app.realtimeConfig, sendClient: { text in try? await ws.send(text) }, sendUpstream: nil)
        await inbox.attach(session)
        let link: RealtimeLink
        do {
            link = try await app.realtimeUpstream.connect(url: app.realtimeConfig.url(base: app.speechConfig.baseURL), apiKey: key,
                onText: { text in await session.fromUpstream(text) },
                onClose: { if !ended.isSet { try? await ws.close() } })
        } catch {
            req.logger.warning("realtime: OpenAI not reachable (\(type(of: error)))")
            await session.finish(.z11, reason: "fehler")
            try? await ws.close()
            return
        }
        let ticker = Task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                await session.tick()
                if await session.ended { try? await ws.close(); break }
            }
        }
        ws.onClose.whenComplete { _ in
            Task {
                ended.set()
                ticker.cancel()
                await session.connectionLost()
                await link.close()
            }
        }
        await session.setUpstream(link.send)
        await session.open()
    }
}

/// Phone messages before the session exists wait here and go to the session in order once it is attached.
actor Inbox {
    private var session: RealtimeConversation?
    private var waiting: [String] = []
    func receive(_ text: String) async {
        if let session { await session.fromClient(text) } else if waiting.count < 500 { waiting.append(text) }
    }
    func attach(_ s: RealtimeConversation) async {
        session = s
        let list = waiting; waiting = []
        for text in list { await s.fromClient(text) }
    }
}

final class EndFlag: @unchecked Sendable {
    private let lock = NSLock()
    private var value = false
    var isSet: Bool { lock.withLock { value } }
    func set() { lock.withLock { value = true } }
}

func configureVoiceConversations(_ app: Application) {
    app.migrations.add(CreateVoiceConversations())
    app.migrations.add(AddVoiceConversationCall())
    do { app.realtimeConfig = try RealtimeConfig.fromEnvironment(get: { Environment.get($0) }, eurPerUSD: app.speechConfig.eurPerUSD) }
    catch {
        app.logger.error("OpenAI realtime prices are invalid, defaults apply: \(error)")
        app.realtimeConfig = RealtimeConfig(eurPerUSD: app.speechConfig.eurPerUSD)
    }
}
