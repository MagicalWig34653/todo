import Fluent
import Vapor
import WebAuthn

struct CapabilitiesResponse: Content {
    let passkey: Bool
    let password: Bool
    let bootstrapOpen: Bool
    /// Additive (ADR 0022); absent on older servers or when LIVE_REFRESH_ENABLED=false.
    var liveRefresh: LiveRefreshCapability? = nil
    /// Additive (ADR 0023): `GET /v1/feed` ("Für dich") exists.
    var feed: Bool = true
    /// Additive (ADR 0025): name of this instance (`branding.instanceName`).
    var instanceName: String? = nil
}

struct RegisterBeginRequest: Content {
    let token: String
    let displayName: String
}

/// Registration options as emitted by the WebAuthn library plus `authenticatorSelection`.
/// Login runs without a username, so new credentials must be discoverable (resident).
struct DiscoverableCreationOptions: Codable, Sendable {
    let base: PublicKeyCredentialCreationOptions

    private enum ExtraKeys: String, CodingKey { case authenticatorSelection }
    private struct Selection: Codable {
        let residentKey = "required"
        let requireResidentKey = true
        let userVerification = "preferred"
        private enum CodingKeys: String, CodingKey { case residentKey, requireResidentKey, userVerification }
        init() {}
        init(from decoder: any Decoder) throws { self.init() }
    }

    init(_ base: PublicKeyCredentialCreationOptions) { self.base = base }
    init(from decoder: any Decoder) throws { base = try PublicKeyCredentialCreationOptions(from: decoder) }
    func encode(to encoder: any Encoder) throws {
        try base.encode(to: encoder)
        var extra = encoder.container(keyedBy: ExtraKeys.self)
        try extra.encode(Selection(), forKey: .authenticatorSelection)
    }
}

struct RegisterBeginResponse: Content {
    let challengeID: UUID
    let options: DiscoverableCreationOptions
    init(challengeID: UUID, options: PublicKeyCredentialCreationOptions) {
        self.challengeID = challengeID
        self.options = DiscoverableCreationOptions(options)
    }
}

struct RegisterFinishRequest: Content {
    let challengeID: UUID
    let credential: RegistrationCredential
    let passkeyName: String?
}

struct LoginBeginResponse: Content {
    let challengeID: UUID
    let options: PublicKeyCredentialRequestOptions
}

struct LoginFinishRequest: Content {
    let challengeID: UUID
    let credential: AuthenticationCredential
}

struct PasswordLoginRequest: Content {
    let username: String
    let password: String
}

struct SetPasswordRequest: Content {
    let username: String
    let password: String
    /// Required once the account has a password; the first password is set without it.
    var currentPassword: String? = nil
}

struct InvitationResponse: Content {
    let id: UUID
    let token: String
    let expiresAt: Date
}

/// One row of the administrators' invitation list. The token itself is never stored, so it cannot be shown again.
struct InvitationSummary: Content {
    let id: UUID
    let status: String
    let expiresAt: Date
    let usedAt: Date?
    let createdBy: UUID
    let createdByName: String
}

struct AuthController: RouteCollection {
    func boot(routes: any RoutesBuilder) throws {
        let v1 = routes.grouped("v1")
        v1.get("capabilities", use: capabilities)
        let auth = v1.grouped("auth")
        auth.post("register", "begin", use: registerBegin)
        auth.post("register", "finish", use: registerFinish)
        auth.post("login", "begin", use: loginBegin)
        auth.post("login", "finish", use: loginFinish)
        auth.post("password", "login", use: passwordLogin)
        auth.post("logout", use: logout)
        v1.get("me", use: me)
        v1.post("me", "password", use: setPassword)
        v1.post("invitations", use: createInvitation)
        v1.get("invitations", use: listInvitations)
        v1.delete("invitations", ":id", use: withdrawInvitation)
    }

    private func webAuthn(_ req: Request) -> WebAuthnManager {
        let s = req.application.settings
        return WebAuthnManager(configuration: .init(
            relyingPartyID: s.relyingPartyID, relyingPartyName: s.relyingPartyName,
            relyingPartyOrigin: s.relyingPartyOrigin))
    }

    private func bootstrapOpen(_ db: any Database) async throws -> Bool {
        try await User.query(on: db).count() == 0
    }

    @Sendable func capabilities(_ req: Request) async throws -> CapabilitiesResponse {
        CapabilitiesResponse(
            passkey: true, password: req.application.settings.passwordLoginEnabled,
            bootstrapOpen: try await bootstrapOpen(req.db) && req.application.settings.bootstrapToken != nil,
            liveRefresh: LiveController.capability(req.application.liveSettings),
            instanceName: req.application.settings.instanceName)
    }

    // MARK: Registration (bootstrap or invitation)

    @Sendable func registerBegin(_ req: Request) async throws -> RegisterBeginResponse {
        let body = try req.content.decode(RegisterBeginRequest.self)
        let name = try boundedText(body.displayName, max: 100, reason: "invalid_display_name")

        var invitationID: UUID?
        if try await bootstrapOpen(req.db) {
            guard let expected = req.application.settings.bootstrapToken,
                AuthSupport.constantTimeEquals(body.token, expected)
            else { throw Abort(.forbidden, reason: "invalid_token") }
        } else {
            guard let invitation = try await Invitation.query(on: req.db)
                .filter(\.$tokenHash == AuthSupport.hash(body.token)).first(),
                invitation.usedAt == nil, invitation.expiresAt > Date()
            else { throw Abort(.forbidden, reason: "invalid_token") }
            invitationID = invitation.id
        }

        let userID = UUID()
        let options = webAuthn(req).beginRegistration(
            user: .init(id: Array(userID.uuidString.utf8), name: name, displayName: name))
        let challenge = AuthChallenge(
            kind: "registration", challenge: options.challenge.base64URLEncodedString().asString(),
            userID: userID, displayName: name, invitationID: invitationID,
            expiresAt: Date().addingTimeInterval(req.application.settings.challengeLifetime))
        try await challenge.save(on: req.db)
        return RegisterBeginResponse(challengeID: try challenge.requireID(), options: options)
    }

    /// Loads and consumes a challenge in one transaction so it can be used exactly once, on any replica.
    private func consumeChallenge(_ id: UUID, kind: String, on db: any Database) async throws -> AuthChallenge {
        try await lockRow(table: AuthChallenge.schema, id: id, on: db)
        guard let challenge = try await AuthChallenge.find(id, on: db),
            challenge.kind == kind
        else { throw Abort(.badRequest, reason: "invalid_challenge") }
        try await challenge.delete(on: db)
        guard challenge.expiresAt > Date() else { throw Abort(.badRequest, reason: "challenge_expired") }
        return challenge
    }

    @Sendable func registerFinish(_ req: Request) async throws -> Response {
        let body = try req.content.decode(RegisterFinishRequest.self)
        let manager = webAuthn(req)
        let user = try await req.db.transaction { db -> User in
            let challenge = try await self.consumeChallenge(body.challengeID, kind: "registration", on: db)
            guard let userID = challenge.userID, let name = challenge.displayName,
                let bytes = URLEncodedBase64(challenge.challenge).decodedBytes
            else { throw Abort(.badRequest, reason: "invalid_challenge") }

            let rawID = body.credential.rawID.base64URLEncodedString().asString()
            let credential: Credential
            do {
                credential = try await manager.finishRegistration(
                    challenge: bytes, credentialCreationData: body.credential
                ) { _ in
                    try await PasskeyCredential.query(on: db).filter(\.$credentialID == rawID).count() == 0
                }
            } catch {
                throw Abort(.badRequest, reason: "registration_failed")
            }

            let first = try await User.query(on: db).count() == 0
            let user = User(displayName: name, isAdmin: first)
            user.id = userID
            if first { user.bootstrapSlot = 1 }
            if let invitationID = challenge.invitationID {
                // Same row lock as withdrawInvitation: exactly one of redeem/withdraw/second redeem wins.
                try await lockRow(table: Invitation.schema, id: invitationID, on: db)
                guard let invitation = try await Invitation.find(invitationID, on: db),
                    invitation.usedAt == nil, invitation.expiresAt > Date()
                else { throw Abort(.forbidden, reason: "invalid_token") }
                invitation.usedAt = Date()
                try await invitation.save(on: db)
            } else if !first {
                throw Abort(.forbidden, reason: "invalid_token")
            }
            do { try await user.save(on: db) } catch { throw Abort(.conflict, reason: "bootstrap_closed") }
            // The assistant is a list (Verwaltung); on a fresh installation the first account starts it, like the migration does.
            if first { try await AssistantAccess(userID: userID).save(on: db) }
            try await PasskeyCredential(
                userID: userID, credentialID: body.credential.rawID.base64URLEncodedString().asString(),
                publicKey: credential.publicKey.base64URLEncodedString().asString(),
                signCount: Int(credential.signCount), name: body.passkeyName ?? "Passkey"
            ).save(on: db)
            return user
        }
        return try await req.startSession(for: user, on: req.db)
    }

    // MARK: Login

    @Sendable func loginBegin(_ req: Request) async throws -> LoginBeginResponse {
        let options = webAuthn(req).beginAuthentication()
        let challenge = AuthChallenge(
            kind: "authentication", challenge: options.challenge.base64URLEncodedString().asString(),
            userID: nil, displayName: nil, invitationID: nil,
            expiresAt: Date().addingTimeInterval(req.application.settings.challengeLifetime))
        try await challenge.save(on: req.db)
        return LoginBeginResponse(challengeID: try challenge.requireID(), options: options)
    }

    @Sendable func loginFinish(_ req: Request) async throws -> Response {
        let body = try req.content.decode(LoginFinishRequest.self)
        let challenge = try await req.db.transaction { db in
            try await self.consumeChallenge(body.challengeID, kind: "authentication", on: db)
        }
        guard let expected = URLEncodedBase64(challenge.challenge).decodedBytes,
            let stored = try await PasskeyCredential.query(on: req.db)
                .filter(\.$credentialID == body.credential.rawID.base64URLEncodedString().asString()).first(),
            stored.revokedAt == nil,
            let publicKey = URLEncodedBase64(stored.publicKey).decodedBytes,
            let user = try await User.find(stored.$user.id, on: req.db)
        else { throw Abort(.unauthorized, reason: "login_failed") }

        let verified: VerifiedAuthentication
        do {
            verified = try webAuthn(req).finishAuthentication(
                credential: body.credential, expectedChallenge: expected, credentialPublicKey: publicKey,
                credentialCurrentSignCount: UInt32(stored.signCount))
        } catch {
            throw Abort(.unauthorized, reason: "login_failed")
        }
        if user.isLocked { throw Abort(.forbidden, reason: "account_disabled") }
        let userID = try user.requireID()
        let keyID = try stored.requireID()
        // Under the account lock, so a revocation that ran meanwhile cannot leave this session behind.
        return try await req.db.transaction { db in
            try await lockRow(table: User.schema, id: userID, on: db)
            guard let key = try await PasskeyCredential.find(keyID, on: db), key.revokedAt == nil,
                  let user = try await User.find(userID, on: db) else { throw Abort(.unauthorized, reason: "login_failed") }
            if user.isLocked { throw Abort(.forbidden, reason: "account_disabled") }
            key.signCount = Int(verified.newSignCount)
            try await key.save(on: db)
            return try await req.startSession(for: user, on: db)
        }
    }

    @Sendable func logout(_ req: Request) async throws -> Response {
        // Same CSRF rule as every other cookie-authenticated unsafe request (JSON content type, matching Origin).
        if req.sessionPresentedByCookieOnly { try req.checkSameOrigin() }
        if let token = req.sessionTokenPresented {
            try await UserSession.query(on: req.db).filter(\.$tokenHash == AuthSupport.hash(token)).delete()
        }
        let response = Response(status: .noContent)
        // Attachments the browser kept for this account must not outlive the session.
        response.headers.replaceOrAdd(name: "Clear-Site-Data", value: "\"cache\"")
        response.cookies[AuthSupport.cookieName] = HTTPCookies.Value(
            string: "", expires: Date(timeIntervalSince1970: 0), maxAge: 0, path: "/",
            isSecure: req.application.settings.secureCookies, isHTTPOnly: true, sameSite: .strict)
        return response
    }

    @Sendable func me(_ req: Request) async throws -> UserDTO {
        try UserDTO(try await req.requireUser())
    }

    // MARK: Optional password login (secondary, server-controlled)

    private func requirePasswordEnabled(_ req: Request) throws {
        guard req.application.settings.passwordLoginEnabled else {
            throw Abort(.forbidden, reason: "password_login_disabled")
        }
    }

    @Sendable func passwordLogin(_ req: Request) async throws -> Response {
        try requirePasswordEnabled(req)
        let body = try req.content.decode(PasswordLoginRequest.self)
        guard let user = try await User.query(on: req.db).filter(\.$username == body.username.lowercased()).first(),
            let hash = user.passwordHash, (try? Bcrypt.verify(body.password, created: hash)) == true
        else { throw Abort(.unauthorized, reason: "login_failed") }
        if user.isLocked { throw Abort(.forbidden, reason: "account_disabled") }
        let userID = try user.requireID()
        // Under the account lock, so a password change that ran meanwhile cannot leave this session behind.
        return try await req.db.transaction { db in
            try await lockRow(table: User.schema, id: userID, on: db)
            guard let current = try await User.find(userID, on: db), current.passwordHash == hash
            else { throw Abort(.unauthorized, reason: "login_failed") }
            if current.isLocked { throw Abort(.forbidden, reason: "account_disabled") }
            return try await req.startSession(for: current, on: db)
        }
    }

    @Sendable func setPassword(_ req: Request) async throws -> HTTPStatus {
        try requirePasswordEnabled(req)
        let userID = try await req.requireUser().requireID()
        let body = try req.content.decode(SetPasswordRequest.self)
        let username = body.username.lowercased()
        guard username.count >= 3, username.count <= 64, body.password.count >= 12, body.password.count <= 256 else {
            throw Abort(.badRequest, reason: "invalid_credentials_format")
        }
        let oldHash = try await checkCurrentPassword(body.currentPassword, of: userID, req)
        let passwordHash = try Bcrypt.hash(body.password)
        try await req.db.transaction { db in
            try await lockRow(table: User.schema, id: userID, on: db)
            try await req.requireLiveSession(on: db)
            guard let user = try await User.find(userID, on: db) else { throw Abort(.unauthorized) }
            // Changed since it was checked: the answer is the same as for a wrong one.
            guard user.passwordHash == oldHash else { throw Abort(.forbidden, reason: "wrong_password") }
            if let other = try await User.query(on: db).filter(\.$username == username).first(), other.id != userID {
                throw Abort(.conflict, reason: "username_taken")
            }
            user.username = username
            user.passwordHash = passwordHash
            try await user.save(on: db)
            try await UserSession.endOthers(of: userID, keeping: req.sessionTokenPresented!, on: db)
            try await SessionLeftovers.silenceUnrecordedDevices(of: userID, on: db)
            try await SessionLeftovers.voidPairingCodes(of: userID, on: db)
        }
        return .noContent
    }

    /// Returns the stored hash the change may replace. 403 instead of 401, which clients read as "signed out".
    /// Attempts are limited per account, so a taken-over session cannot guess the password.
    private func checkCurrentPassword(_ current: String?, of userID: UUID, _ req: Request) async throws -> String? {
        guard let hash = try await User.find(userID, on: req.db)?.passwordHash else { return nil }
        let limits = req.application.identitySettings
        guard try await IdentityRateLimit.take(scope: "password-change", subject: "user:\(userID)", limit: limits.passwordLimit,
                                               window: limits.window, on: req.db) else {
            var headers = HTTPHeaders()
            headers.add(name: "Retry-After", value: String(limits.window))
            throw Abort(.tooManyRequests, headers: headers, reason: "identity_rate_limited")
        }
        guard let current, current.count <= 256, (try? Bcrypt.verify(current, created: hash)) == true
        else { throw Abort(.forbidden, reason: "wrong_password") }
        return hash
    }

    // MARK: Invitations

    @Sendable func createInvitation(_ req: Request) async throws -> InvitationResponse {
        let admin = try await req.requireAdmin()
        let token = AuthSupport.randomToken()
        let expires = Date().addingTimeInterval(7 * 24 * 3600)
        let invitation = Invitation(tokenHash: AuthSupport.hash(token), createdBy: try admin.requireID(), expiresAt: expires)
        try await invitation.save(on: req.db)
        return InvitationResponse(id: try invitation.requireID(), token: token, expiresAt: expires)
    }

    /// Open, used and expired invitations, newest expiry first. Expired and used rows disappear with the cleanup scheduler.
    @Sendable func listInvitations(_ req: Request) async throws -> [InvitationSummary] {
        _ = try await req.requireAdmin()
        let rows = try await Invitation.query(on: req.db).sort(\.$expiresAt, .descending).limit(200).all()
        let names = Dictionary(uniqueKeysWithValues: try await User.query(on: req.db).filter(\.$id ~~ Set(rows.map(\.createdBy))).all()
            .map { ($0.id!, $0.displayName) })
        let now = Date()
        return try rows.map {
            InvitationSummary(id: try $0.requireID(), status: $0.usedAt != nil ? "used" : ($0.expiresAt <= now ? "expired" : "open"),
                              expiresAt: $0.expiresAt, usedAt: $0.usedAt, createdBy: $0.createdBy, createdByName: names[$0.createdBy] ?? "")
        }
    }

    /// Withdraws an unused invitation; its code stops working at once. Used invitations stay as a record (409).
    @Sendable func withdrawInvitation(_ req: Request) async throws -> HTTPStatus {
        _ = try await req.requireAdmin()
        guard let id = req.parameters.get("id", as: UUID.self) else { throw Abort(.notFound) }
        // Check and delete under a row lock; registerFinish locks the same row before it consumes the invitation
        // (SELECT ... FOR UPDATE on MariaDB; SQLite serialises writers, so no lock statement there).
        try await req.db.transaction { db in
            try await lockRow(table: Invitation.schema, id: id, on: db)
            guard let inv = try await Invitation.find(id, on: db) else { throw Abort(.notFound) }
            guard inv.usedAt == nil else { throw Abort(.conflict, reason: "invitation_used") }
            try await inv.delete(on: db)
        }
        return .noContent
    }
}
