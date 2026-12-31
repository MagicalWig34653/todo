import Fluent
import Vapor

/// A refusal that says what is missing, why and who can change it (permission concept 5.2). The status and the reason code
/// stay as before; the German sentence is added for people and agents. No rights change here.
struct Denial: AbortError {
    let sentence: String
    var reason: String = "Forbidden"
    var status: HTTPResponseStatus { .forbidden }

    /// Sentences for the reason codes thrown with `.forbidden`; a test fails when a new code has none.
    static let reasonSentences: [String: String] = [
        "assistant_not_available": "Der Assistent ist für dein Konto nicht freigeschaltet. Ändern kann das die Server-Verwaltung.",
        "zerg_holder_only": "Zerg startet, ändert und beendet nur, wer das Kontingent dafür bereitstellt.",
        "zerg_needs_person": "Zerg startet nur der Mensch selbst in Todolino, nie ein Agent.",
        "cannot_answer_own_question": "Wer eine Rückfrage gestellt hat, beantwortet sie nicht selbst. Das macht eine andere Person im Projekt.",
        "cannot_decide_own_plan": "Wer einen Plan vorgelegt hat, entscheidet ihn nicht selbst. Das macht eine andere Person mit Bearbeiten im Projekt.",
        "cannot_decide_own_review": "Wer ein Review angefragt hat, entscheidet es nicht selbst. Das macht eine andere Person mit Bearbeiten im Projekt.",
        "cannot_review_own_decision": "Wer eine Entscheidung getroffen hat, prüft sie nicht selbst. Das macht eine andere Person mit Bearbeiten im Projekt.",
        "decision_comment_immutable": "Dieser Kommentar hält eine Entscheidung fest. Niemand kann ihn ändern oder löschen.",
        "move_widens_access": "Durch das Verschieben bekäme eine verbundene App Zugriff auf weitere Projekte. Verschieben kannst du es selbst in Todolino.",
        "not_agent_comment": "Geändert werden kann hier nur ein Kommentar eines Agenten. Diesen ändert die Person, die ihn geschrieben hat.",
        "not_asker_or_assignee": "Zurückziehen kann die Rückfrage nur, wer sie gestellt hat oder an wen sie gerichtet ist.",
        "not_comment_author": "Ändern oder löschen kann diesen Kommentar nur, wer ihn geschrieben hat.",
        "not_review_requester": "Zurückziehen oder umleiten kann das Review nur, wer es angefragt hat.",
        "not_the_reviewer": "Das Review ist für eine bestimmte Person. Entscheiden oder weitergeben kann nur sie oder wer das Projekt verwaltet.",
        "admin_required": "Das ändert nur die Server-Verwaltung, also wer Todolino betreibt.",
        "forbidden": "Das ändert nur die Server-Verwaltung, also wer Todolino betreibt.",
        "auto_start_disabled_for_account": "Der automatische Start ist für das Konto ausgeschaltet. Einschalten kann ihn die Person selbst in Todolino unter „Einstellungen“.",
        "brain_mandate_required": "Über die Prüfung einer anderen Verbindung entscheidet die Person selbst, oder eine Verbindung, der sie dafür eine Vollmacht gegeben hat.",
        "open_review_or_question": "Auf dieser Karte ist noch eine Prüfung oder Rückfrage offen. Erst muss sie entschieden oder beantwortet werden.",
        "cannot_change_own_connection": "Eine Verbindung kann ihre eigenen Rechte nicht ändern. Das kann nur die Person, die sie verbunden hat, in Todolino unter „Einstellungen“.",
        "cannot_decide_own_request": "Über den eigenen Löschantrag entscheidet man nicht selbst. Das übernimmt die Person in Todolino.",
        "deletion_requests_not_allowed": "Über Löschanträge darf diese Verbindung nicht entscheiden. Erlauben kann das die Person, die sie verbunden hat, in Todolino unter „Einstellungen“.",
        "exceeds_own_access": "Eine Verbindung kann nicht mehr Zugriff vergeben, als sie selbst hat. Ändern kann das die Person, die sie verbunden hat, in Todolino unter „Einstellungen“.",
        "not_a_deletion": "Die Vollmacht gilt nur für Löschanträge. Über diese Anfrage entscheidet die Person in Todolino.",
        "outside_brain_mandate": "Für dieses Projekt gilt die Vollmacht nicht. Erweitern kann sie die Person, die die Verbindung eingerichtet hat, in Todolino unter „Einstellungen“.",
        "capability_missing": "Diesem Gerät fehlt die Freigabe für Sprache. Ändern kann das die Person, die das Gerät verbunden hat, in Todolino unter „Einstellungen“.",
        "deploy_github_repository_not_allowed": "Dieses Repository lässt sich hier nicht zuordnen: Es muss zu deinem GitHub-Konto gehören und dort für Todolino freigegeben sein. Freigeben kannst du es in den Einstellungen bei GitHub.",
        "github_installation_not_yours": "Diese GitHub-Verbindung gehört nicht zu deinem GitHub-Konto. Verbinden kann sie nur, wem sie bei GitHub gehört.",
        "nur_in_der_app": "Das lässt sich nur in Todolino selbst entscheiden, nicht per Sprache oder Verbindung.",
        "password_login_disabled": "Die Anmeldung mit Passwort ist ausgeschaltet. Melde dich mit deinem Passkey an. Einschalten kann das, wer Todolino betreibt.",
        "wrong_password": "Das alte Passwort stimmt nicht. Gib dein bisheriges Passwort ein.",
        "scheduler_requires_connection": "Der automatische Start läuft nur über eine dafür eingerichtete Verbindung. Einrichten kann sie die Person selbst in Todolino unter „Einstellungen“.",
        "session_required": "Das geht nur, wenn du selbst in Todolino angemeldet bist, nicht über eine Verbindung oder ein Gerät.",
        "speech_local_only": "Für dieses Projekt wird Sprache nur auf dem eigenen Gerät verarbeitet. Ändern kann das, wer die Spracheinstellungen verwaltet.",
        "insufficient_scope": "Dieser Verbindung fehlt ein Recht. Ändern kann das die Person, die sie verbunden hat: in Todolino unter „Einstellungen“.",
    ]
    /// `.forbidden` codes that are about signing in, not about a permission; they keep their own texts.
    static let notAPermissionMatter: Set<String> = ["invalid_token", "account_disabled", "origin_not_allowed"]

    static func sentence(for error: any AbortError) -> String? {
        if let explained = error as? ExplainedRefusal { return explained.sentence }
        guard error.status == .forbidden else { return nil }
        if let denial = error as? Denial { return denial.sentence }
        if notAPermissionMatter.contains(error.reason) { return nil }
        return reasonSentences[error.reason] ?? "Das darfst du hier nicht. Ändern kann das, wer das Projekt oder den Server verwaltet."
    }

    static func connectionPerson(_ where_: String) -> String {
        "Ändern kann das die Person, die sie verbunden hat: in Todolino unter \(where_)."
    }
    static func missingScope(_ scope: String) -> String {
        "Dieser Verbindung fehlt das Recht „\(scope)“. " + connectionPerson("„Einstellungen“")
    }
    static let projectNotShared = "Dieses Projekt ist für diese Verbindung nicht freigegeben. " + connectionPerson("„Für dich“ oder „Einstellungen“")

    static func label(_ role: ProjectRole) -> String {
        switch role {
        case .read: "Lesen"
        case .comment: "Kommentieren"
        case .edit: "Bearbeiten"
        case .manage: "Verwalten"
        }
    }

    private static func owner(of project: Project, on db: any Database) async throws -> (isTeam: Bool, name: String?) {
        let row = try await ProjectSharing.query(on: db).filter(\.$projectID == project.requireID()).first()
        let id = row?.ownerID ?? project.ownerID
        if row?.ownerType == "team" { return (true, try await Team.find(id, on: db)?.name) }
        return (false, try await User.find(id, on: db)?.displayName)
    }

    private static func manager(of project: Project, on db: any Database) async throws -> String {
        let owner = try await owner(of: project, on: db)
        guard let name = owner.name, !name.isEmpty else { return "der Eigentümer des Projekts" }
        return owner.isTeam ? "die Administration des Teams „\(name)“" : name
    }

    /// Upper-cases a phrase such as "die Administration …" that opens a sentence.
    private static func opening(_ phrase: String) -> String { phrase.prefix(1).uppercased() + phrase.dropFirst() }

    static func missingRole(_ need: ProjectRole, have: ProjectRole, project: Project, on db: any Database) async throws -> Denial {
        let who = opening(try await manager(of: project, on: db))
        return Denial(sentence: "Dafür brauchst du \(label(need)). Du hast \(label(have)). \(who) verwaltet das Projekt.")
    }

    static func ownerOnlyDeletion(_ project: Project, on db: any Database) async throws -> Denial {
        Denial(sentence: "Löschen und übertragen kann nur \(try await manager(of: project, on: db)) (Eigentümer).")
    }

    static func teamAdminOnly(_ team: Team, on db: any Database) async throws -> Denial {
        let ids = try await TeamMembership.query(on: db).filter(\.$teamID == team.requireID())
            .filter(\.$isAdmin == true).filter(\.$accepted == true).all().map(\.userID)
        let names = try await User.query(on: db).filter(\.$id ~~ ids).all().map(\.displayName).sorted().joined(separator: ", ")
        return Denial(sentence: "Das ändert nur die Administration des Teams „\(team.name)“: \(names).")
    }

    static func serverAdminOnly(on db: any Database) async throws -> Denial {
        let names = try await User.query(on: db).filter(\.$isAdmin == true).all().map(\.displayName).sorted().joined(separator: ", ")
        return Denial(sentence: "Dieser Bereich gehört zur Server-Verwaltung. Admin ist \(names).")
    }
}

/// Adds the sentence to every 403 answer; all other errors stay with Vapor's error middleware.
struct DenialMiddleware: AsyncMiddleware {
    private struct Body: Content {
        var error = true
        let reason: String
        let sentence: String
    }

    func respond(to request: Request, chainingTo next: any AsyncResponder) async throws -> Response {
        do { return try await next.respond(to: request) }
        catch let error as any AbortError {
            guard let sentence = Denial.sentence(for: error) else { throw error }
            request.logger.notice("request denied: \(error.reason)")
            let response = Response(status: error.status, headers: error.headers)
            try response.content.encode(Body(reason: error.reason, sentence: sentence), as: .json)
            return response
        }
    }
}
