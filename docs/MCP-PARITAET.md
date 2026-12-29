# MCP-Parität mit der PWA

Stand 2.11.2026, Lückenanalyse (Codex gpt-6.1-sol, statisch). Ziel: Der MCP kann so gut wie alles, was die PWA kann. Es gelten immer zusätzlich die aktuelle Rolle des Kontos und die Projektliste der Verbindung. Große oder unumkehrbare Aktionen (Klasse C) laufen über Bestätigungsanfragen in der PWA (siehe ADR „Bestätigungsanfragen“).

## Risikoklassen

| Klasse | Bedeutung | Ablauf |
| --- | --- | --- |
| A | harmlos, umkehrbar | direkt |
| B | größere Wirkung, umkehrbar | direkt, serverseitiger Aktivitätseintrag, kurze Wirkungserklärung |
| C | groß oder unumkehrbar (Löschen, Eigentümerwechsel, Freigaben entziehen, Verbindungen, Admin) | Bestätigungsanfrage, Ausführung erst nach Bestätigung in der PWA |

## Stand

48 MCP-Tools decken Aufgabenarbeit, Agentenkommunikation und Projektkontext ab. Es fehlen vor allem: Planung (Fälligkeit, Priorität, Wiederholung, Erinnerungen, Abhängigkeiten, Meilensteine), Suche, Labels und Filter, Freigaben und Teams, Projekt verschieben und löschen, Aufgabe löschen, Kommentare ändern, Projektkommentare, Aktivität, Spalten-Details, persönliche Einstellungen, Agentenjobs starten/stoppen.

## Befunde für die Umsetzung

- **Fachparität zuerst:** `create_task`/`update_task` im MCP (MCPController.swift) mutieren direkt, REST nutzt die gemeinsamen Planungsdienste. Dadurch fehlen im MCP Aktivität, Wiederholungsfolge und das Bereinigen von Abhängigkeiten, Meilensteinen und Unteraufgaben beim Projektwechsel. Erst angleichen, dann neue Tools.
- **Klasse C fehlt technisch:** `delete_column` verlangt nur textlich eine Rückfrage. Nötig ist ein serverseitiger Antrag, gebunden an Operation, Objekt, Version, Nutzer und Ablauf.
- **Ausnahme zu entscheiden:** `create_project` ergänzt das neue Projekt in den Grant der Verbindung. Das ist eine begrenzte Ausnahme vom Verbot, eigene Reichweite zu erweitern (Entscheidung am Board).
- **Vertragsdrift:** `contracts/oauth-mcp.yaml` listet nur einen Teil der Tools und lässt `projects:write`/`attachments:write` bei den Scopes aus; `docs/agent-manual.md` ist vollständig. Verträge nachziehen.

## Bewusst nicht über MCP

- Passkeys, Anmeldung, Recovery: menschliche Identitätswege.
- Verbindungen und Grants erweitern, neue Runner-Bindungen: nur PWA/OAuth-Consent.
- Server-Einstellungen mit Geheimnissen und Zielkonfiguration.
- Konto sperren und anonymisieren: bleibt in der PWA (ein C-Antrag wäre möglich, bringt hier wenig).
- Runner-API (`/runner/*`) bleibt getrennt (Gerätetoken, Lease).

## Bau-Stapel

| Nr. | Inhalt (Toolnamen sind Vorschläge) | Klasse | Aufwand |
| --- | --- | --- | --- |
| 1 | CRUD und Bestätigungsbasis: `move_project`, `request_project_deletion`, `request_task_deletion`, `get_confirmation`; `create_task`/`update_task` an den Fachkern angleichen | A/B/C | groß |
| 2 | Planung: `get_task_planning`, `update_task_planning`, `list_planned_tasks`, `set_dependencies`, `list_milestones`, `create_milestone`, `assign_milestone`, `update_criterion` | A/B | groß |
| 3 | Suche, Labels, Filter: `search_tasks`, `list_labels`, `create_label`, `update_label`, `set_task_labels`, `list_filters`, `create_filter`, `update_filter`, `run_filter` | A (Löschen C) | mittel |
| 4 | Kommentare, Dateien: `update_comment`, `list_project_comments`, `add_project_comment`, `list_activity`, `read_attachment`, `register_build` | A (Löschen C) | mittel |
| 5 | Zusammenarbeit: `list_project_grants`, `get_project_visibility`, `set_project_grant`, `list_teams`, `list_team_members`, `create_team`, `invite_team_member`, `request_grant_revocation`, `request_owner_transfer` | A/B/C | groß |
| 6 | Board, persönlicher Zustand: `update_column`, `apply_column_template`, `reorder_tasks`, `set_project_position`, `set_project_favorite`, Einstellungen je Projekt; `delete_column` absichern | A/B/C | mittel |
| 7 | Workflow, Runner: `list_reviews`, `list_progress_notes`, `list_agent_jobs`, `list_runner_devices`, `start_agent_job`, `stop_agent_job` (nur bestehende Bindungen) | A/B | mittel |
| 8 | Einstellungen, Admin lesend: `get_preferences`, `update_preferences`, Benachrichtigungen, `get_connection`, `list_admin_users`, `get_server_health`, `list_settings_audit` (redigiert, eigene Scopes) | A/B | mittel |

Neue Scopes (Vorschlag): `preferences:*`, `labels:*`, `filters:*`, `sharing:*`, `teams:*`, `agents:write`, `notifications:*`, `connections:read`, `account:*`, `admin:read`. Jeder neue Scope erscheint auf der Zustimmungsseite verständlich.

## Plugin, Prompts, Handbuch, Hooks

- Skill `todolino`: Intent-zu-Tool-Matrix; fehlende Berechtigung führt zur Zustimmung in der PWA.
- Skills `setup`/`sync`: Planungsfelder, stabile Importschlüssel, Vorschau größerer Änderungen.
- Prompts (`MCPPrompts.swift`): z. B. `plan_project`, `triage_tasks`, `review_changes`.
- Handbuch: Rollen-/Scope-/Grant-Matrix, A/B/C, ausgeschlossene Operationen; Ablauf „Antrag, Bestätigung in der PWA, Ergebnis lesen“; Chatantwort, `ask_question` oder ein Parameter `confirmed:true` ersetzen die Bestätigung nicht; Konflikte (neu lesen, Wirkung prüfen, dann wiederholen).
- Hooks: erfolgreiche neue Tools und offene Bestätigungen berücksichtigen, ohne selbst zu autorisieren; reine Lese-Aufträge von der Board-Schreibpflicht ausnehmen.
- Eingebettetes Handbuch und Verträge synchron halten.

## Umgesetzt: Stapel 1 (CRUD-Parität)

Stand 2.11.2026, Code in `Sources/TodoKit/MCP/MCPProjectTools.swift`, Tests `MCPProjectToolsTests`. Alle Tools prüfen Scope, Grant-Projektliste und die aktuelle Rolle; nicht erreichbar = `not_found`. Handbuch noch nicht nachgezogen (macht die Hauptsession): der Test `testManualDocumentsEveryRegisteredToolAndEveryFieldIsDescribed` schlägt bis dahin für die vier neuen Tools fehl.

| Tool | Scope | Klasse | Parameter | Fehlercodes |
| --- | --- | --- | --- | --- |
| `create_task` (erweitert) | tasks:write | A | `projectID`, `title`, optional `description`, `columnID` (Done-Spalte legt erledigt an), `dueDate` (ISO 8601 oder `YYYY-MM-DD`, UTC), `priority` 0..3 | `invalid_title`, `invalid_priority`, `invalid_due_date`, `not_found` |
| `update_task` (umgestellt) | tasks:write | A | wie bisher | `version_conflict`, `invalid_status`, `invalid_title`, `not_found` |
| `move_project` | projects:write | B | `projectID`, `version`, `parentID` (UUID oder null = oberste Ebene) | `version_conflict`, `project_cycle`, `invalid_version`, `invalid_parentID`, `not_found`, `forbidden` |
| `set_project_position` | projects:write | A | `projectID`, `afterProjectID` (Geschwister oder null = zuerst); persönliche Reihenfolge | `invalid_after_project`, `invalid_afterProjectID`, `not_found` |
| `update_criterion` | tasks:write | A | `criterionID`, `text`, optional `version` | `invalid_text`, `version_conflict`, `invalid_version`, `not_found` |
| `delete_criterion` | tasks:write | C | `criterionID`, optional `version` | `confirmation_required`, `version_conflict`, `not_found` |
| `delete_column` (abgesichert) | tasks:write | C | `id`, optional `version`, `moveTo` (Spalten-ID oder `none`) | `confirmation_required`, `invalid_move_to`, `version_conflict`, `not_found` |

- `create_task`/`update_task` laufen über `PlanningOperations.createTask` bzw. `PlanningService.update` (dieselben Dienste wie `POST/PATCH /v1/tasks`): Aktivität (`task.created`, `task.updated`, `task.status_changed`, `task.moved`), Sync-Einträge, Spalten-Abgleich, Wiederholungsfolge beim Erledigen, Bereinigen von Abhängigkeiten, Meilensteinen und Unteraufgaben-Verknüpfungen beim Projektwechsel. Antwortformat unverändert (`TaskDTO`). `dueDate`/`priority` werden nach dem Anlegen über `PlanningService.put` gesetzt (eine Transaktion). Das Zielprojekt eines Wechsels muss im Grant liegen. Aktivität nennt wie REST die Person als Akteurin.
- `move_project` nutzt `PlanningOperations.updateProject` (Zyklenschutz, `manage` an Quelle und Ziel). Antwort `{id, name, version, parentID}`.
- `set_project_position` nutzt `ProjectStateService.position` (wie `PUT /v1/projects/{id}/position`, ohne Elternwechsel; dafür `move_project`). Antwort `{id, version, position}`.
- `delete_column` und `delete_criterion` legen nur eine Bestätigungsanfrage an (ADR 0026, Aktionen `delete_column`/`delete_criterion` in `ConfirmableActions`; Auswirkung `targetType` column bzw. criterion). Beim Bestätigen laufen `ColumnService.delete` (Aufgaben ziehen um) bzw. das Löschen mit Aktivität `criterion.deleted`. Beispiel: `delete_column {id, moveTo: "none"}` gibt `confirmation_required` mit `actionRequestID` zurück; Ergebnis über `get_action_request`.
- Papierkorb (ADR 0054): `delete_task` legt nach Bestätigung in den Papierkorb; `list_trash` (tasks:read) und `restore_task` (tasks:write, `taskID`), nur Projekte der Verbindung.
- Namensabweichung zum Plan: `request_project_deletion`/`request_task_deletion` bleiben bei den bestehenden `delete_project`/`delete_task`.

## Umgesetzt: Stapel 2

Planung nutzt `tasks:read` zum Lesen, `tasks:write` zum Schreiben (keine neuen Scopes). Zusätzlich gelten explizite Grant-Projektliste und aktuelle Rolle Lesen/Bearbeiten. Nicht erreichbare Objekte liefern `not_found`. Bestehende `get_task`/`list_tasks` unverändert. Gemeinsamer Fachpfad: `PlanningService` (`PlanningToolService.swift` extrahiert REST-Listen, Meilensteine und Entfernen von Abhängigkeiten); keine Modelländerungen im MCP-Tool.

| Tool | Scope | Klasse | Parameter und Ergebnis |
| --- | --- | --- | --- |
| `get_task_planning` | tasks:read | A | `taskID`; REST PlanningTaskDTO mit task, dueAt, plannedAt, priority, position, recurrence, reminders |
| `update_task_planning` | tasks:write | A | `taskID, version?, dueDate?, dueTime?, dueAt?, plannedAt?, plannedMinutes?, plannedAllDay?, priority?, recurrence?, reminders?`; PlanningTaskDTO; `autoStart` wird abgelehnt (`invalid_arguments`, Entscheidung ADR 0033) |
| `list_schedule` | tasks:read | A | `from, to, projectID?, limit?`; wie REST `GET /v1/planning/schedule`: Fenster höchstens 62 Tage, Limit 500, nur Projekte im Grant, `ScheduleResponse` |
| `list_planned_tasks` | tasks:read | A | `view: today|upcoming|up_next, projectID?, limit?`; REST-Sortierung/Filter, UTC-Tagesgrenze |
| `set_dependencies` | tasks:write | B | `taskID, blockedBy: UUID[]` (max. 100, keine Duplikate); ersetzt atomar, leere Liste entfernt alle, Zyklenschutz |
| `list_dependencies` | tasks:read | A | `taskID, limit?`; TaskDTO-Liste, nur sichtbare Blocker im Grant |
| `remove_dependency` | tasks:write | B | `taskID, otherTaskID`; entfernt genau eine Abhängigkeit, idempotent |
| `list_milestones` | tasks:read | A | `projectID, limit?`; REST PlanningMilestoneDTO-Liste mit begrenzten, erlaubten Mitgliedsaufgaben |
| `create_milestone` | tasks:write | A | `projectID, title, dueDate?`; PlanningMilestone |
| `assign_milestone`, `unassign_milestone` | tasks:write | A | `taskID, milestoneID`; beide Projekte im Grant, Meilenstein muss im Projekt oder Vorfahren liegen |
| `delete_milestone` | tasks:write | C | `milestoneID`; `confirmation_required` mit actionRequestID, kein direktes Löschen; Aufgaben bleiben |

Listen: Vorgabe 50, Grenze 200 (`list_milestones` auch für Aufgaben je Meilenstein). Beide Seiten einer schreibenden Verknüpfung müssen im Grant sein; `set_dependencies` lehnt auch das implizite Entfernen eines vorhandenen Blockers außerhalb des Grants ab. Klasse B schreibt Aktivität über denselben Dienst wie REST (neu `task.dependency_added/removed`), Live-Middleware bleibt aktiv.

Planung ist ein Patch: fehlende Felder bleiben erhalten; null löscht dueDate/dueAt/plannedAt/recurrence, `reminders: []` leert Erinnerungen. `dueDate: YYYY-MM-DD`, `dueTime: HH:mm` in UTC; ohne Uhrzeit Mitternacht, Uhrzeit allein nutzt vorhandenen Tag. Alternativ REST-Felder `dueAt`, `plannedAt` als ISO 8601 (dueAt nicht mit dueDate/dueTime mischen). Wiederholung wie REST: `{frequency: daily|weekly|monthly, interval: 1..1000, timeZone: IANA, until?: ISO8601}`; braucht Fälligkeit oder Planung. Höchstens 100 ISO-Erinnerungen, Priorität 0..3. Mit `version` prüft und erhöht der bestehende Sync-Fachpfad die Task-Version; ohne Version gelten die bisherigen REST-Semantiken (kein Versionssprung). Abhängigkeiten und Meilensteine besitzen im REST keine Version und akzeptieren deshalb keine erfundene Optimistic-Concurrency-Option.

Beispiele: `update_task_planning {"taskID":"…","version":1,"dueDate":"2026-11-03","dueTime":"12:30","priority":3}`; `set_dependencies {"taskID":"…","blockedBy":["…"]}`; `delete_milestone {"milestoneID":"…"}` erstellt nur eine Bestätigungsanfrage. Fehler: `insufficient_scope`, `not_found`, `version_conflict`, `invalid_arguments`, `invalid_id`, `invalid_date`, `invalid_version`, `invalid_priority`, `invalid_recurrence`, `recurrence_requires_date`, `invalid_reminders`, `invalid_dependencies`, `dependency_cycle`, `invalid_view`, `invalid_limit`, `invalid_title`, sonst REST-Rechte-/Validierungsfehler. Keine Namenskollisionen, keine Migration.
## Umgesetzt: Stapel 3

Elf Tools, alle in `MCPDiscoveryTools.swift`. Fachpfad: `DiscoveryService`, gemeinsam mit REST; keine direkten Modellmutationen im MCP. `query` bei Filtern ist Suchtext oder REST-Kriterien `{q?, projectID?, labelID?, status?}`. Labels/Filter sind private Kontometadaten und dürfen kontoweit gelesen/gepflegt werden; Aufgabeninhalte kommen ausschließlich aus aktuell lesbaren Grant-Projekten. Bestehende Verbindungen bekommen die neuen Scopes nicht automatisch.

| Tool | Scope | Klasse | Parameter / Ergebnis |
| --- | --- | --- | --- |
| `search_tasks` | tasks:read | A | `query, projectID?, status?, limit?` → DiscoveryPage nur mit Aufgaben |
| `list_labels` | labels:read | A | keine → höchstens 100 eigene Labels |
| `create_label` | labels:write | A | `name, color?` → Label mit Version |
| `update_label` | labels:write | A | `labelID, version, name?, color?` → Label |
| `set_task_labels` | labels:write | A | `taskID, labelIDs[]` (höchstens 100) → `{ok:true}`; ersetzt nur eigene Zuordnungen |
| `delete_label` | labels:write | C | `labelID, version?` → Bestätigungsanfrage |
| `list_filters` | filters:read | A | keine → höchstens 100 eigene Filter |
| `create_filter` | filters:write | A | `name, query` → Filter mit REST-`criteria` und Version |
| `update_filter` | filters:write | A | `filterID, version, name?, query?` → Filter |
| `run_filter` | filters:read + tasks:read | A | `filterID, limit?` → DiscoveryPage nur mit Aufgaben |
| `delete_filter` | filters:write | C | `filterID, version?` → Bestätigungsanfrage |

Beispiele: `search_tasks {"query":"Anmeldung","limit":20}`, `create_label {"name":"Wichtig","color":"#ff0000"}`, `create_filter {"name":"Offen","query":{"status":"open"}}`, `set_task_labels {"taskID":"<UUID>","labelIDs":[]}`. Namen getrimmt 1–200 Zeichen, Farbe `#RRGGBB`, Suchtext höchstens 500 Zeichen, Limit 1–100 (Standard 50). Suchergebnisse werden vor dem Limit auf Grant-Projekte begrenzt; Label-Verknüpfungen erweitern die Reichweite nicht. Gespeicherte Filter mit explizitem Projekt außerhalb des Grants liefern `not_found`.

Fehler: `insufficient_scope`, `not_found` (auch fremde Labels/Filter und entzogene Leserechte), `version_conflict`, `invalid_arguments`, `invalid_name`, `invalid_color`, `invalid_query`, `invalid_limit`, `invalid_version`; sonst REST-Validierungsfehler als Tool-Fehler. C-Tools liefern `confirmation_required` mit `actionRequestID`, führen noch nichts aus und prüfen Eigentum/Version erneut bei Bestätigung. Optionales Label-`color` ist additiv in REST und Sync, Migration `AddDiscoveryLabelColor` vor Serve ausführen. Die PWA zeigt für neue Aktionsarten den vorhandenen generischen Bestätigungstext und die serverseitige Zusammenfassung. Kein Toolname kollidiert; Handbuch-/Plugin-Update macht die Hauptsession.

## Umgesetzt: Stapel 5 (Teilen und Teams)

Stand 2.11.2026, Code `Sources/TodoKit/MCP/MCPSharingTools.swift`, Tests `MCPSharingToolsTests`. Gemeinsamer Fachpfad `SharingOperations` (auch von `SharingController` genutzt): Rechteprüfung, Principal-Validierung, Sperre des Rechte-Graphen und Sync-Einträge der Sichtbarkeit wie bei REST. Alle Tools prüfen Scope, Projektliste der Verbindung und die aktuelle Rolle; nicht erreichbar = `not_found`, fehlende Rolle = `Forbidden`.

Neue Scopes (bestehende Verbindungen bekommen sie nicht automatisch, Zustimmungsseite und `scope.*` in de.ts ergänzt): `sharing:read`, `sharing:write`, `teams:read`, `teams:write`.

| Tool | Scope | Klasse | Parameter / Wirkung |
| --- | --- | --- | --- |
| `list_project_grants` | sharing:read | A | `projectID`, optional `includeInherited`; Freigaben mit Namen, ab Rolle read ([ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md)) |
| `list_project_connections` | sharing:read | A | `projectID`; Verbindungen, die das Projekt erreichen: Name, Person, Rolle; ab Rolle read |
| `get_project_visibility` | sharing:read | A | `projectID`, optional `userID` (dann manage nötig); wirksame Rolle, Eigentümer, Vererbung, Startrecht (`agentStart`, `canStartAgent`) |
| `set_agent_start_right` | sharing:write | B / C | `projectID`, `agentStart` owner\|manage\|edit, optional `version`; nur Eigentümer; enger direkt, erweitern Bestätigungsanfrage; PWA: „Teilen“, Abschnitt „Agenten starten“ |
| `set_project_grant` | sharing:write | B / C | `projectID`, `principalType` person\|team, `principalID`, `role` read\|comment\|edit\|manage; direkt nur für eigene Teams und Bekannte (Eigentümer, vorhandene Freigabe-Empfänger, Mitglieder eigener Teams) mit Rolle bis edit und wenn alle Unterprojekte im Grant liegen, sonst Bestätigungsanfrage |
| `revoke_project_grant` | sharing:write | C | `projectID`, `grantID`, optional `version` (Projekt); immer Bestätigungsanfrage |
| `list_teams` | teams:read | A | eigene Teams mit `isAdmin`, `founderID` |
| `list_team_members` | teams:read | A | `teamID`; Mitglieder mit Name, `isAdmin`, `accepted` |
| `create_team` | teams:write | A | `name`; Gründer und Admin, gewährt keinen Zugriff |
| `invite_team_member` | teams:write | B / C | `teamID`, `userID`, `isAdmin`; Einladung direkt (Person muss annehmen), `isAdmin:true` als Bestätigungsanfrage |

- Eigentümerwechsel bleibt `transfer_project_owner` (Stapel 1, Klasse C, Scope projects:write); kein zweites Tool.
- Die Verbindung selbst wächst nie: `grant.projects` und Scopes bleiben unverändert. Weil eine Freigabe an Unterprojekte vererbt wird, führt ein Unterprojekt außerhalb des Grants zur Bestätigungsanfrage. Bestätigung führt den REST-Pfad mit den aktuellen Rechten des Kontos aus (`describe` prüft erneut), Ergebniscodes `grant_set`, `grant_revoked`, `invited`.
- Beispiele: `set_project_grant {"projectID":"…","principalType":"team","principalID":"…","role":"edit"}`, `revoke_project_grant {"projectID":"…","grantID":"…"}`, `invite_team_member {"teamID":"…","userID":"…"}`.
- Fehlercodes: `insufficient_scope`, `not_found`, `Forbidden`, `invalid_role`, `invalid_principal`, `invalid_name`, `invalid_version`, `invalid_projectID`, `account_disabled`, `team_founder_required`, `confirmation_required`, `version_conflict` (bei Bestätigung).
- Offen: Handbuch (`docs/agent-manual.md`, `AgentManualContent.swift`) und Version werden von der Hauptsession einmal nachgezogen; der Test `testManualDocumentsEveryRegisteredToolAndEveryFieldIsDescribed` schlägt bis dahin für die acht Tools fehl.

## Umgesetzt: Stapel 4

Zwölf Tools in `MCPActivityTools.swift`, keine neuen Scopes, keine Migration. Fachpfad wie REST: `CommentService` (neu `edit`/`delete`, nun auch von den REST-Routen genutzt), `ProjectCommentService` (optionaler `actor`), `ActivityFeedService` (neu `allowedProjects`), `AttachmentService`, `WorkflowService.registerBuild`. Jedes Tool prüft Scope, Grant-Projektliste (bei Objekten über Aufgabe oder Anhang) und aktuelle Rolle; nicht erreichbar = `not_found`. Aktivität nennt die Verbindung (`integration`) als Akteurin.

| Tool | Scope | Klasse | Parameter / Ergebnis |
| --- | --- | --- | --- |
| `react_to_comment` | comments:write | A | `commentID, reaction, note?, agentName?`; Reaktion statt Antwort (Karte 8727B0D2); `forwarded` braucht `note` |
| `update_comment` | comments:write | A | `taskID, commentID, version, body`; nur eigene Agentennachrichten (Texte von Personen: `not_agent_comment`); CommentDTO |
| `delete_comment` | comments:write | C | `taskID, commentID, version?`; Bestätigungsanfrage (Autor oder manage) |
| `list_chat_threads` | projects:read | A | `projectID, unreadOnly?`; Gesprächsliste wie `GET /v1/projects/{id}/chat/threads` |
| `list_project_comments` | projects:read | A | `projectID, limit?` (1..200, Standard 100, die neuesten); ProjectCommentDTO-Liste |
| `add_project_comment` | comments:write | A | `projectID, body, idempotencyKey?`; Rolle edit nötig (seit Chat-Reiter, ADR 0050) |
| `update_project_comment` | comments:write | A | `projectID, commentID, version, body`; nur eigene Kommentare |
| `delete_project_comment` | comments:write | C | `projectID, commentID, version?`; Bestätigungsanfrage |
| `list_activity` | tasks:read | A | `projectID?, limit?` (1..100, Standard 50), `before?` (nextCursor); Aufgaben- und Projektereignisse, nur Grant-Projekte, die das Konto lesen darf |
| `read_attachment` | attachments:read | A | `id, preview?`; `{attachment, build?, preview?: {mediaType, dataBase64}, previewOmitted?}`; Vorschau nur winzige Bilder bis 45000 Byte (`not_an_image`, `preview_unavailable` mit `hint`; siehe Abschnitt Anhänge für Agenten) |
| `register_build` | attachments:write | A | `attachmentID, buildID, label?, platform?, status?, commit?`; macht einen fertigen Anhang zum Build-Screenshot, idempotent, `build.added` einmal; neuer `status` aktualisiert und erzeugt `build.status_changed` (Migration `AddBuildStatusCommit`, additiv) |
| `begin_task_upload` | attachments:write | A | `taskID, filename, role (reference\|progress\|result), mediaType, size, checksum`; wie `begin_attachment`, aber mit wählbarer Rolle, ohne Build-Eintrag |
| `complete_task_upload` | attachments:write | A | `attachmentID`; nur eigene Uploads auf erlaubter Aufgabe |
| `delete_attachment` | attachments:write | C | `attachmentID`; Bestätigungsanfrage; Bestätigen blendet die Datei und ihren Build-Eintrag aus (Status `deleted`, Aktivität `attachment.deleted`), `cleanup-uploads` entfernt die Bytes |
| `delete_attachments` | attachments:write | C | `attachmentIDs` (1–200), `reason` (Pflicht, ≤ 500); je Anhang eine Bestätigungsanfrage, alle oder keine; „Für dich“ zeigt sie je Karte gebündelt. |
| `mark_attachment_superseded` | attachments:write | A | `attachmentID`, `superseded?` (Standard true); umkehrbar, gleiche Regel wie `POST /v1/attachments/{id}/superseded` (Bearbeitungsrecht an der Aufgabe, fremd = 404); Karte 6E62CE6E |

Beispiele: `update_comment {"taskID":"…","commentID":"…","version":1,"body":"neu"}`; `list_activity {"limit":20}`; `read_attachment {"id":"…","preview":true}`; `delete_attachment {"attachmentID":"…"}` gibt `confirmation_required` mit `actionRequestID` zurück.

Fehler: `insufficient_scope`, `not_found`, `version_conflict`, `invalid_arguments`, `invalid_version`, `invalid_limit`, `invalid_id`, `invalid_text`, `invalid_cursor`, `invalid_idempotency_key`, `idempotency_conflict`, `not_comment_author`, `not_agent_comment`, `invalid_attachment`, `invalid_size`, `invalid_build_id`, `confirmation_required`. Entscheidung: Agenten dürfen mit `update_comment` keine Texte von Personen ändern, obwohl dasselbe Konto sie geschrieben hat (REST erlaubt dem Konto das). Handbuch und Version macht die Hauptsession.

## Umgesetzt: Stapel 6 (Board und persönlicher Zustand)

Sieben Tools in `MCPBoardTools.swift`, Tests `MCPBoardToolsTests` (11). Keine neuen Scopes, keine Migration. Fachpfad wie REST: `ColumnService`, `ProjectStateService`, `PlanningService.reorderBoard` (aus `PUT /v1/board/reorder` extrahiert, REST nutzt es jetzt auch). Scope, Grant-Projektliste und aktuelle Rolle werden geprüft; nicht erreichbar = `not_found`. Schon vorhanden aus Stapel 1: `set_project_position` und `delete_column` (Klasse C, Bestätigungsanfrage, per Test erneut belegt); `rename_column` bleibt.

| Tool | Scope | Klasse | Parameter / Ergebnis |
| --- | --- | --- | --- |
| `update_column` | tasks:write | A | `id, version, name?, color? ("" entfernt), isDone?, index?` (mind. ein Feld); ColumnDTO |
| `apply_column_template` | tasks:write | B | `projectID, source` (`status`, `agent_workflow` oder Projekt-ID im Grant); nur für Projekte ohne Spalten (`columns_exist`), Aufgaben werden nach Status eingeordnet; Spaltenliste |
| `reorder_tasks` | tasks:write | A | `projectID, status, taskIDs[]` (alle Aufgaben des Status genau einmal, höchstens 1000); `{ok, count}` |
| `list_favorites` | projects:read | A | keine; `[{projectID, position}]`, nur Projekte im Grant |
| `set_project_favorite` | projects:write | A | `projectID, favorite, index?` (index nur mit favorite=true); Favoritenliste |
| `get_project_prefs` | projects:read | A | `projectID`; view, sort, grouping, showCompleted, mode, modeSource, isFavorite, revision |
| `update_project_prefs` | projects:write | A | `projectID, revision, view?, sort?, grouping?, showCompleted?, mode?`; gleicher strenger Decoder wie REST |

Persönliche Einstellungen (Favoriten, Anzeige) sind kontoweit privat und erweitern keine Reichweite; Favoriten außerhalb des Grants erscheinen in der Verbindung nicht. Optimistic Concurrency: Spalten über `version` (`version_conflict`), Anzeige-Einstellungen über `revision` (`revision_conflict`), Reihenfolge über `board_changed`.

Beispiele: `update_column {"id":"…","version":1,"name":"Review","color":"#ff0000"}`, `apply_column_template {"projectID":"…","source":"agent_workflow"}`, `reorder_tasks {"projectID":"…","status":"open","taskIDs":["…","…"]}`, `set_project_favorite {"projectID":"…","favorite":true,"index":0}`, `update_project_prefs {"projectID":"…","revision":0,"view":"board"}`.

Fehler: `insufficient_scope`, `not_found`, `version_conflict`, `revision_conflict`, `board_changed`, `columns_exist`, `invalid_arguments`, `invalid_version`, `invalid_index`, `invalid_color`, `invalid_isDone`, `invalid_source`, `invalid_status`, `invalid_taskIDs`, `invalid_favorite`, `invalid_view|sort|grouping|mode|showCompleted`, `revision_required`, `empty_project_prefs`, `invalid_project_prefs`. Handbuch und Version macht die Hauptsession; der Test `testManualDocumentsEveryRegisteredToolAndEveryFieldIsDescribed` schlägt bis dahin für die sieben Tools fehl.
## Reviews: Sammelfreigabe und Brain-Empfehlung (14.11.2026, Karte 9791E2C3)

- `POST /v1/reviews/decisions` (bis 50 Reviews, gemeinsame Notiz, Teilergebnis je Review, Vertrag `contracts/command-center.yaml` 1.5.0) gibt es bewusst nur für REST/PWA, kein MCP-Werkzeug und kein neuer Scope. Gründe: (1) Die Sammelfreigabe ist eine Menschenentscheidung ("ich habe die Liste gesehen"); Agenten sollen nicht in Masse entscheiden, `decide_review` bleibt die Einzelentscheidung (verweigert eigene Anfragen, `cannot_decide_own_review`). (2) Ein Massenwerkzeug würde die Wirkung eines Agenten, der sich über eine Verbindung als Reviewer ausgibt, vervielfachen. (3) Rechte und Fachpfad sind identisch: jede Review läuft durch `WorkflowService.decideReview`; `decideReviews` (Datei `ReviewBatch.swift`) prüft nur Sichtbarkeit und Zustand vorab und übersetzt Fehler in Ergebniscodes.
- `brainRecommended` ist abgeleitet (keine Spalte, keine Migration): Kommentar im Chat der Review mit `authorKind=agent` und `authorLabel` "brain". Er erscheint in `GET /v1/reviews`, `list_reviews` und `list_pending_reviews` (additives Feld, nur in Listen). Der Filter `?brainRecommended=true|false` ist nur REST; ein MCP-Filterargument fehlt bewusst, Agenten filtern das Feld selbst. Darauf baut die Vollmacht-Karte 11DA4A38 auf: "Brain empfohlen" ist der einzige Maßstab für eine spätere automatische Freigabe, die Empfehlung bleibt als Kommentar nachvollziehbar. **Seit 1.29.0 (ADR 0032):** das Label allein genügt nicht mehr; der Marker hängt am Kommentar der Verbindung mit aktivem Brain-Mandat für das Projekt der Karte (Urheber aus der Aktivität `comment.created`).

## Review-Undo (ADR 0027)

Bewusst nur REST/PWA (`POST /v1/tasks/{id}/review/undo`). Agenten brauchen kein Undo: sie dürfen die eigene Review nicht entscheiden, und ein Agent-Eingriff nach der Personen-Entscheidung (Fortschritt, Frage, Claim) schließt das Rückgängigmachen aus (`already_acted_on`). Kein neues Tool, kein neuer Scope.


## Pipeline je Karte, Stufe 1 (25.11.2026, Handbuch 1.43.0, Karte 74EC341D)

Vertrag `contracts/pipeline.yaml` 1.0.0, Code `Sources/TodoKit/Pipeline/` und `MCP/MCPPipelineTools.swift`, Tests `PipelineTests`, E2E `scripts/pipeline-e2e.sh`. REST und MCP rufen dieselben Methoden in `WorkflowService` auf.

| Tool | Scope | Klasse | REST | Fehlercodes |
| --- | --- | --- | --- | --- |
| `get_task_pipeline` | tasks:read | A | `GET /v1/tasks/{id}/pipeline` | |
| `set_task_plan` | tasks:write | B | `PUT /v1/tasks/{id}/plan` | `invalid_plan`, `plan_changed`, `invalid_agent_name` |
| `decide_plan` | tasks:write | B | `POST /v1/tasks/{id}/plan/decision` | `invalid_decision`, `invalid_comment`, `comment_required`, `invalid_version`, `no_plan`, `plan_changed`, `plan_not_pending`, `cannot_decide_own_plan`, `brain_mandate_required`, `outside_brain_mandate`, `quote_required`, `invalid_quote` |
| `set_pipeline_step` | tasks:write | A | `PUT /v1/tasks/{id}/pipeline/steps/{step}` | `invalid_step`, `invalid_state`, `step_managed`, `plan_not_approved`, `invalid_note`, `invalid_agent_name` |

Unterschied zwischen den Wegen: `quote` gibt es nur über MCP (Personen entscheiden per REST ohne Zitat). `wait_for_events` meldet die Hinweisarten `plan` und `pipeline`. Runner-Ausführung ist nicht Teil der Stufen 1 und 2.

## Pipeline je Karte, Stufe 2 (25.11.2026, Handbuch 1.44.0, Karte B926E7D8)

Vertrag `contracts/pipeline.yaml` 1.1.0, `oauth-mcp.yaml` 1.9.0, Code `Sources/TodoKit/Pipeline/PipelineSettings.swift`, `PipelineService.swift`, `MCP/MCPPipelineTools.swift`, Tests `PipelineStage2Tests`, `PipelineStage2NotificationTests`, E2E `scripts/pipeline-e2e.sh`. `set_pipeline_step` nimmt zusätzlich `planVersion` (`plan_changed`, `invalid_plan_version`, `step_disabled`); `get_task_pipeline` liefert zusätzlich `settings`, `fixRounds`, `waitingApproval`, je Schritt `enabled`, `planVersion`, `role`.

| Tool | Scope | Klasse | REST | Fehlercodes |
| --- | --- | --- | --- | --- |
| `get_pipeline_settings` | projects:read | A | `GET /v1/projects/{id}/pipeline-settings` | |
| `update_pipeline_settings` | projects:write | B | `PATCH /v1/projects/{id}/pipeline-settings` | `invalid_pipeline_settings`, `invalid_model`, `invalid_effort`, `revision_conflict`, `brain_mandate_required`, `outside_brain_mandate`, `quote_required`, `invalid_quote` |
| `retry_pipeline_step` | tasks:write | A | `POST /v1/tasks/{id}/pipeline/steps/{step}/retry` | `invalid_step`, `step_managed`, `invalid_plan_version`, `invalid_note`, `plan_changed`, `step_disabled`, `step_not_failed`, `plan_not_approved`, `fix_rounds_exhausted` |
| `start_pipeline_execution` | runs:write | B | `POST /v1/tasks/{id}/pipeline/execution` | `execution_id_conflict`, `execution_active`, `nothing_to_run`, `invalid_execution_id` |

Unterschied zwischen den Wegen: `update_pipeline_settings` verlangt über MCP die Brain-Vollmacht der Verbindung für das Projekt und ein Zitat (Protokoll `pipeline.settings`), das Recht `manage` der Person gilt zusätzlich; REST ist Personen mit `manage` vorbehalten und braucht weder Vollmacht noch Zitat. Beide rufen `WorkflowService.updatePipelineSettings` auf (gleiche Validierung, Revision, Verlauf).

## Wiederholungsregeln (25.11.2026, Handbuch 1.42.0, Karte 21CF716D)

- `update_task_planning.recurrence` und `get_task_planning` tragen optional `weekdays` (Array 1 bis 7, nur `weekly`), `basis` (`due`|`completion`) und `monthDay` (1 bis 31, nur `monthly`); gleiche Fachregel und Validierung wie REST `PUT /v1/planning/tasks/{id}` und Sync `task.planning` (`RecurrenceRule.validate`, `invalid_recurrence`). Kein neues Werkzeug, kein neuer Scope. `null` für ein neues Feld gilt als nicht gesetzt; ohne die Felder bleibt die Antwort byte-gleich.

## Offene Reviews beim Erledigen und Rückzug (25.11.2026, Handbuch 1.41.0, Karte 6515CAFA)

- `withdraw_review` (`taskID`, `note?`; Scope `tasks:write`, Klasse B; ReviewDTO) gibt es nur über MCP: Nur die anfragende Verbindung zieht ihre eigene offene Review zurück (`state` `withdrawn`, `decidedBy` leer, Aktivität `review.withdrawn`; Karte in `in_review` zurück nach `in_progress`/"In Arbeit", sonst unverändert). Fehler `no_pending_review` (409), `not_review_requester` (403, auch für Runner-Reviews), `invalid_note`, `not_found` außerhalb des Grants. Keine Vollmacht, kein Zitat: ein Rückzug ist keine Entscheidung. Kein REST-Pendant, weil REST nur die Person kennt und diese entscheidet (`/review/decision`) oder die Karte erledigt (Review wird automatisch zurückgezogen).
- `move_task_to_column` in eine Erledigt-Spalte folgt `update_task`: fremde offene Review `brain_mandate_required` (nichts ändert sich), eigene wird zurückgezogen, Buchung auf die Verbindung. REST/PWA und das von der Person bestätigte `delete_column` bleiben wie bisher.
- `import_plan` mit Status `done`: Person und eigene Review: erledigt, Review zurückgezogen. Verbindung mit fremder offener Review (Person, andere Verbindung, Runner): Status bleibt, übriger Import wird angewendet, `changes` enthält `status_skipped_open_review` (allein kein `updated`). Runner-Reviews werden nie automatisch zurückgezogen.

## Umgesetzt: Stapel 8 (Einstellungen, Benachrichtigungen, Verbindung, Admin lesend)

Stand 3.11.2026, Code `Sources/TodoKit/MCP/MCPAccountTools.swift`, Tests `MCPAccountToolsTests`. Neue Scopes `account:read`, `account:write`, `admin:read` (Registry, Discovery, Zustimmungsseite, `scope.*` in de.ts); bestehende Verbindungen bekommen sie nicht automatisch. Handbuch noch nicht nachgezogen (Hauptsession; der Handbuch-Test schlägt bis dahin für die sieben neuen Tools fehl).

| Tool | Scope | Klasse | Parameter | Fehlercodes |
| --- | --- | --- | --- | --- |
| `get_settings` | account:read | A | keine; Antwort wie `GET /v1/me/preferences` | |
| `update_settings` | account:write | A | `revision` (Pflicht, aus `get_settings`), optional `colorScheme`, `accent`, `accentCustomHex` (oder null), `glow`, `dashboardWidgets` (ganze Liste `{id, visible, size}`, Layout der Übersicht, Karte 6D4BB1C9), `railGauge` (day, agents, load: Anzeige der Geräteleiste, Karte A7041CE6); teilweise Änderung | `version_conflict`, `invalid_revision`, `invalid_preferences` |
| `get_notification_prefs` | account:read | A | keine; Push-Kategorien, `showContent`, `badge` | |
| `update_notification_prefs` | account:write | A | optional `categories` (Name zu Bool), `showContent`, `badge` | `invalid_category`, `invalid_categories`, `invalid_arguments` |
| `get_connection` | keiner | A | keine; `{client, name, scopes, projects:[{id,name}], brainMandate:{active, projectIDs}, refreshExpiresAt}`, nie Tokens; `brainMandate` nur lesend (1.29.0) | |
| `get_profile_picture` | account:read | A | optional `userID`; Bildblock (JPEG) plus `{userID, version}`; fremde Person nur mit gemeinsamem, dieser Verbindung freigegebenem Projekt | `not_found` |
| `set_profile_picture` | account:write | A | `data` (Base64, JPEG/PNG/WebP, höchstens 5 MiB); nur das eigene | `unsupported_image`, `image_too_large`, `invalid_image`, `invalid_data` |
| `remove_profile_picture` | account:write | A | keine; nur das eigene | |
| `list_users` | admin:read | A | optional `limit` 1..500; nur Administratoren | `forbidden`, `invalid_limit` |
| `list_invitations` | admin:read | A | keine; Status open/used/expired, nie Codes; nur Administratoren | `forbidden` |

- `update_settings` nutzt `PreferencesController.save` (dieselbe Validierung und Transaktion wie `PUT /v1/me/preferences`); die REST-Route hat keine Revisionsprüfung, das Tool prüft `revision` zusätzlich (409 `version_conflict`). Benachrichtigungen laufen über `PushService.update`.
- Nicht umgesetzt: `list_notifications`, `mark_notification_read` (es gibt keinen gespeicherten Benachrichtigungs-Posteingang; der Feed "Für dich" ist abgeleitet, Push nur ein Zustellweg), `get_server_health`, `list_settings_audit` (Server-Einstellungen und Audit bleiben bewusst in der PWA). Geheimnisse, Passwörter, Passkeys, E-Mail-Adressen werden nie ausgegeben.

## Umgesetzt: Projekte nur lokal fürs Sprechen (20.12.2026, Karte 1645237C)

Code `Sources/TodoKit/MCP/MCPVoiceTools.swift`, Tests `MCPVoiceToolsTests`. Neuer Scope `admin:write` (bestehende Verbindungen neu verbinden).

| Tool | Scope | Klasse | Parameter | Fehlercodes |
| --- | --- | --- | --- | --- |
| `list_voice_local_only_projects` | admin:read | A | keine | `forbidden` |
| `set_voice_local_only_project` | admin:write | A (schützen), C (freigeben) | `projectID`, `localOnly` | `forbidden`, `setting_locked`, `confirmation_required` |

## Umgesetzt: Stapel 7 (Workflow und Runner)

Sechs Tools in `MCPRunTools.swift`, Tests `MCPRunToolsTests` (12). Fachpfad wie REST: `WorkflowService.reviews`, `AgentController.jobPage`/`devices` (aus den REST-Routen extrahiert, REST nutzt sie weiter), `AgentService.release`/`humanTransition`. Neue Scopes `runs:read` und `runs:write` (Registry, Zustimmungsseite, `scope.*` in de.ts, Vertrag; bestehende Verbindungen bekommen sie nicht automatisch). Runner-Ausführung ist Eigentümerrecht (`startAgent`); Pairing und neue Bindungen bleiben in der PWA.

| Tool | Scope | Klasse | Parameter / Ergebnis |
| --- | --- | --- | --- |
| `list_reviews` | tasks:read | A | `projectID?, status? (pending, accepted, changes_requested, withdrawn, all; Standard all), limit? (1-200, 50)`; ReviewDTO inkl. entschiedener, nur Projekte im Grant |
| `list_progress_notes` | tasks:read | A | `taskID, limit? (1-100, 50)`; neueste zuerst |
| `list_agent_jobs` | runs:read | A | `projectID?, status?, limit? (1-100)`; `{items, nextCursor}`, alle lesbaren Projekte im Grant (ADR 0055) |
| `list_runner_devices` | runs:read | A | keine; eigene Geräte (label, paired, revokedAt, activeRunCount, capabilities, disabledCapabilities, lastSeenAt), Bindungen nur zu Projekten im Grant, keine Tokens/Codes |
| `start_agent_job` | runs:write | B | `taskID, deviceID?, mode? (clarify, implement), scope?, version?, releaseID? (UUID, Idempotenz, `release_id_conflict`), origin? (manual, scheduler)`; legt über eine bestehende Bindung einen queued-Job an. `origin: scheduler` nur mit Kontoschalter und Karten-Erlaubnis (Handbuch 1.32.0) |
| `stop_agent_job` | runs:write | A | `jobID`; Zustand wird cancelled (Slot bleibt bis zur Bestätigung des Runners belegt) |
| `revoke_runner_binding` | runs:write | A | `bindingID`; eine Bindung des eigenen Geräts widerrufen (offene Aufträge cancelled, keine neuen Aufträge, Gerät und andere Bindungen bleiben; REST `DELETE /v1/agents/bindings/{id}`, Karte 54374037) |

Beispiele: `list_reviews {"status":"accepted","limit":10}`, `start_agent_job {"taskID":"…","deviceID":"…","version":3}`, `stop_agent_job {"jobID":"…"}`.

Fehler: `insufficient_scope`, `not_found` (Projekt/Aufgabe/Job außerhalb Grant oder nicht Eigentümer), `invalid_status`, `invalid_limit`, `invalid_mode`, `invalid_version`, `invalid_arguments`, `no_binding` (keine nutzbare Bindung), `device_required` (mehrere Geräte, deviceID fehlt), `version_conflict` (veraltete Aufgabenversion), `task_revision_changed`, Konflikt beim Stopp eines beendeten Jobs. Handbuch und Version macht die Hauptsession; `testManualDocumentsEveryRegisteredToolAndEveryFieldIsDescribed` schlägt bis dahin für die sechs Tools fehl.

## Anhänge für Agenten sehen (3.11.2026)

Anlass: ein Screenshot an einer Aufgabe war für den Agenten unsichtbar (Anhang hängt an der Aufgabe, `list_comments` kannte ihn nicht, `read_attachment` mit `preview` lieferte bis 1 MiB Base64 und sprengte das Ausgabelimit des Clients).

- Chat: `POST /v1/attachments/{id}/complete` nimmt optional `{questionID, reviewID}` (Thread; unbekannt = 404 vor dem Abschluss) und legt für Uploads von Personen einen Chat-Eintrag an (`comments.attachment_id`, Migration `AddCommentAttachment`, additiv). `CommentDTO` bekommt `kind` (`attachment`), `attachmentID`, `attachments:[{id, filename, mediaType, size}]` (nur abgeschlossene Anhänge). `list_comments` hängt am Ende einen synthetischen Eintrag `kind: attachments_note` an, wenn Anhänge keinen Chat-Eintrag haben (nur Aufgaben-weite Abfragen ohne `since`/`authorKind=agent`). Keine neuen Scopes.
- `read_attachment preview`: Server hat keinen Bildverkleinerer (kein ImageIO unter Linux, keine Bildbibliothek, keine neue Abhängigkeit). Inline nur bis 45000 Byte (Antwort unter ca. 60 KB), sonst `previewOmitted: preview_unavailable` plus `hint`.
- `get_attachment_download` (attachments:read, Klasse A, nur lesend): `{id, filename, mediaType, size, url, expiresAt}`. URL `/v1/attachments/{id}/download?exp=<unix>&sig=<hex>`, 5 Minuten, HMAC-SHA256 über `dl1|<id>|<exp>`; Schlüssel per HKDF aus `SETTINGS_ENCRYPTION_KEY`, sonst zufälliger Prozessschlüssel (Links sterben beim Neustart und gelten nicht über Replikas). Ohne Sitzung, nur GET, nur dieser Anhang, `Cache-Control: no-store`, `Content-Disposition: attachment`, `nosniff`, `Referrer-Policy: no-referrer`. Rechte werden bei der Ausgabe des Links geprüft (Lesen im Projekt und Grant), beim Abruf gilt die Signatur; ein in den fünf Minuten entzogenes Recht wirkt erst mit Ablauf. Gelöschte Anhänge: 404 (kein Replay).
- Sicherheit: manipulierte Signatur, anderes `exp`, fremde Anhangs-ID, abgelaufen, zu weit in der Zukunft, gelöscht und andere Methoden werden getestet (`AttachmentVisionTests`); fremde Projekte liefern `not_found` (`MCPActivityToolsTests`). Fehlschläge auf der signierten Route werden als schlichte Antwort zurückgegeben, nicht geworfen, damit Vapors Fehlerlog die URL samt Signatur nicht schreibt. Es gibt kein Anfrage-Logging. Der Router-404 für andere Methoden schreibt die URL weiterhin ins Log (nur bei Fehlbedienung, Link ist dann ohnehin kurzlebig).
- Plugin 1.6.0: `claude-plugin/scripts/fetch-attachment.sh <url> [dir]` (https oder http://localhost, genau Pfad `/v1/attachments/<uuid>/download?...`, keine Weiterleitungen, 25 MB, bereinigter Dateiname mit ID-Präfix im Zielordner, gibt den Pfad aus, nennt die URL nie in Fehlern).

## Verwaiste Ansprüche (1.18.0)

- Additiv: `get_command_center` liefert `summary.orphanedClaims` und je Karte `orphaned`/`lastSignOfLifeAt` und nimmt den Filter `orphaned` (REST `GET /v1/command-center?orphaned=`); `list_tasks` nimmt `orphaned` (REST `GET /v1/tasks?orphaned=`). Verwaist = Status `in_progress`, Anspruch gesetzt, jüngstes Lebenszeichen (Notiz, Kommentar, Aktivität, Runner-Event, mindestens `claimedAt`) strikt älter als 24 h. Nur Kennzeichnung, keine Freigabe. Gemeinsame Logik: `ClaimLiveness`, Rechte unverändert (nur lesbare Aufgaben).

## Aktuelles Projekt (1.16.0)

- Ein MCP-Login gilt für alle Projekte; der Server kennt das Arbeitsprojekt nicht (weder OAuth noch `initialize` tragen es). Kleinster Weg: `get_command_center`, `list_open_questions`, `list_pending_reviews` nehmen `projectID` (aus `.todolino.json`) und `scope` (`project` Standard, `account`). Mit `projectID`: Antwort trägt `currentProject {id, name}` und ist auf das Projekt samt Unterprojekten gefiltert; mit `scope=account` bleibt alles, Einträge anderer Projekte tragen `foreignProject: true` (Karten, Fragen, Reviews) und die Antwort ein `hint`. Ohne `projectID`: wie bisher, `currentProject: null` und `hint`. Unbekanntes/nicht sichtbares Projekt: `not_found`; `scope=project` ohne `projectID`: `project_required`.
- Formänderung: `list_open_questions` und `list_pending_reviews` antworten `{currentProject, hint?, items}` statt eines blanken Arrays (REST unverändert). `get_command_center` bleibt, mit zusätzlichen Feldern `currentProject`, `hint`, `foreignProject`. Umsetzung: `MCPProjectContext` (eine Sichtbarkeitsabfrage, keine Abfrage je Eintrag). Plugin-Hook und Skill übergeben die `projectID`.

- Startseite (Karte 6D4BB1C9): `get_command_center {dashboard: true, timeZone?}` liefert dieselben Zahlen wie `GET /v1/command-center?dashboard=true`; die Anordnung der Widgets liest `get_settings` und ändert `update_settings {dashboardWidgets}`. Kein eigenes Dashboard-Werkzeug, kein neuer Scope.

## Kompakte Antworten: get_command_center und list_open_questions

Nur MCP; REST und PWA unverändert. Neue Parameter, gleiche Schlüssel (rückwärtskompatibel):

- `compact` (Standard `true`; `false` = alte volle Antwort). `get_command_center` kompakt: Unteraufgaben und Builds je Karte leer (stattdessen `subtaskCount`, `buildCount`), keine Build-Gruppen, Texte gekürzt (Karte 200, Update 160, Frage 240 Zeichen), `laneLimit` 10, `updatesLimit` 5, Listenansicht `limit` 20, Sync-Einträge ohne Zusammenfassung; Antwort trägt `compact: true`. `list_open_questions` kompakt: ohne `askedByID`, `answeredBy`, `answeredVia`, `agentQuestionID`, `version`, Standardlimit 50.
- `fields` (kommagetrennt): nur diese Karten- bzw. Fragefelder (`task` bzw. `id` bleiben); unbekannte Namen: `invalid_fields`.
- `list_open_questions`: `status` = `open` (Standard) | `answered` | `all` (überschreibt `includeAnswered`; sonst `invalid_status`). Nur Fragen freigegebener Projekte; mit `projectID` nur dieses Projekt (und Unterprojekte).
- `get_command_center`: `lane`, `limit`, `laneLimit`, `updatesLimit`, `projectID` wie bisher.
- Messung (Testfixture, 6 Features mit je 2 Unteraufgaben, langen Notizen, 3 Fragen): `get_command_center` Standard 11011 Bytes gegenüber 21106 Bytes mit `compact:false` (rund 48 Prozent weniger); `MCPCompactTests` sichert Standard kleiner als voll. Die Plugin-Skripte (session-start.sh, stop.sh) parsen die Antworten nicht und bleiben unverändert; `includeAnswered:true` funktioniert weiter.

## Verbindungen als Beteiligte, Namen, Zugriffshinweise (ADR 0028)

- Keine neuen Tools oder Scopes. `get_connection` liefert zusätzlich `name` (Name der Verbindung, Standard Clientname).
- Verbindungen eines Projekts: REST `GET /v1/projects/{id}/connections` (`contracts/connections.yaml`), Teilen-Fenster der PWA und seit ADR 0055 `list_project_connections`.
- Zugriff außerhalb des Grants: jedes Tool antwortet unverändert `not_found`. Nebenbei legt der Server einen Hinweis für die Person an (nur wenn sie das Projekt lesen darf; gebündelt je Verbindung und Projekt, Zähler höchstens einmal je Minute). Der Agent erfährt davon nichts; das Handbuch rät, die Person zu bitten, den Zugriff in der App zu erlauben.

## Mehrere Repository-Bindungen je Projekt (1.17.0, ADR 0029)

- Neue Tools: `list_repository_bindings {projectID}` (`projects:read`, Klasse A, lesend) und `unbind_repository {projectID, repository}` (`tasks:write`, kein neuer Scope, kein Re-Consent). `bind_repository` mit `repository` legt eine weitere Bindung an (bis 10) und setzt den Verlauf nie zurück; `record_sync` und `get_sync_status` nehmen optional `repository`. Antworten: `get_sync_status` und `projects[].sync` zusätzlich `bindings`, `get_stale_projects` zusätzlich `staleBindings`. Fehlercodes: `repository_required` (mehrere Bindungen, kein `repository`), `too_many_bindings`, `repository_already_bound`, `not_bound`.
- REST-Gegenstück: `GET /v1/projects/{id}/bindings`, `DELETE /v1/projects/{id}/bindings?repository=` (`contracts/project-sync.yaml` 1.1.0). Gleiche Fachregeln in `ProjectSyncService`.
- `unbind_repository` liefert ein Feld `effect` (Text, was passiert ist: Bindung samt Sync-Verlauf entfernt, nicht wiederherstellbar). Ein Aktivitätseintrag entsteht nicht: es gibt keine Projekt-Aktivität (`ActivityFeedService` kennt nur Aufgabenereignisse). Das Lösen ist daher nur über `effect` und die Antwort nachvollziehbar, nicht im Feed. Die Klasse bleibt B ohne Bestätigungsanfrage; die Aktion ist nicht rückholbar, der Verlauf einer Bindung ist aber abgeleitete Statusinformation.
- Handbuch und Plugin: Handbuch 1.17.0 (`docs/agent-manual.md`, `AgentManualContent.swift` per `scripts/embed-agent-manual.sh`), Plugin 1.7.0 (Hooks und Skills geben `repository` aus `.todolino.json` an `get_sync_status` und `record_sync` weiter). Ältere Plugins ohne `repository` laufen bei Mehrfachbindung in `repository_required` (gewollt).

## Tagesbericht (1.19.0)

- Neues Tool `get_daily_brief {projectID?, since?, format?}` (`tasks:read`, Klasse A, lesend; REST `GET /v1/daily-brief`, `contracts/command-center.yaml` 1.3.0). Kein neuer Scope: es liest nur, was `get_command_center` (`tasks:read`) schon liefert (Fragen, Reviews, Ansprüche, Aufgaben) plus den Sync-Stand (`projects:read`, ebenfalls Teil des Command-Center-Ergebnisses). Rechte wie `get_command_center`: lesbare Projekte des Kontos, bei OAuth zusätzlich der Grant; Projekt außerhalb = `not_found`. Gleiche Fachregeln in `DailyBriefService` (`Sources/TodoKit/CommandCenter/DailyBrief.swift`), REST und MCP geben dieselbe Antwort.
- `format=full` (Standard) liefert `summary` und fünf Abschnitte nach Vorrang (`waiting`, `orphaned`, `stale`, `running`, `done`) mit exakter Anzahl, `truncated` und höchstens 5 Einträgen `{id, title, projectID, kind}`; `format=line` nur die eine deutsche Zeile (höchstens 200 Zeichen). Bestätigungsanfragen sind Konto-Daten und zählen nur ohne `projectID` und ohne Grant-Einschränkung (wie `summary.pendingConfirmations`), über MCP also nie.
- `since`: ISO-8601 oder `YYYY-MM-DD` (UTC), Standard Beginn von gestern in UTC. Konten haben keine Zeitzone-Einstellung, daher UTC. Erledigt = Status done und `updatedAt >= since` (Aufgaben tragen keinen eigenen Erledigt-Zeitpunkt; gleiche Näherung wie die Done-Spalte der Steuerzentrale). Fehler: `invalid_since` (400, auch Zukunft), `invalid_format`.
- Kompaktschicht (`MCPCompact`) wird nicht gebraucht: die Antwort ist von Natur aus klein (5 Einträge je Abschnitt, Titel auf 120 Zeichen gekürzt, Test: unter 5 KB bei 40 Aufgaben mit sehr langen Titeln); `format=line` ist die kleinste Form.
- Täglicher Push (optional): neue Kategorie `daily_brief` in den Push-Einstellungen (`categories`, Standard aus; kein Schema-Eingriff) und `dailyBriefHour` (0 bis 23, UTC, Standard 8; additive Spalte `push_prefs.daily_brief_hour`, Migration `AddPushDailyBriefHour`). REST `/v1/me/push-prefs` und MCP `update_notification_prefs`/`get_notification_prefs` (`account:write`/`account:read`, unverändert) tragen das Feld. Der vorhandene `PushWorker` (Outbox, APNs) stellt höchstens eine Zeile je Konto und UTC-Tag ein (Dedupe-Schlüssel `daily_brief:<Tag>`), frühestens ab der gewählten Stunde und nur innerhalb des Nachlauffensters (6 h), nie bei ausgeschalteter Kategorie, nur mit Gerät. Inhalt: nur die Zeile (Zähler, keine Titel), unabhängig von `showContent`; sie wird beim Senden für das eigene Konto berechnet. Handbuch 1.19.0.

## Kanal #brain (T1 Schritt 2, 13.11.2026, Handbuch 1.25.0)

Kontobezogener Kanal (ein Kanal `brain` je Konto, lazy angelegt); gleicher Fachpfad für REST und MCP: `ChannelService` (`Sources/TodoKit/Channels`), Werkzeuge in `MCPChannelTools.swift`, Tests `ChannelTests`. Vertrag `contracts/voice.yaml` 1.0.0.

| Tool | Scope | Klasse | Argumente → Ergebnis |
|---|---|---|---|
| `list_channel_messages` | channels:read | A | `limit? (1-100, 50), cursor?, since?` → `{items, nextCursor}`, neueste zuerst; REST `GET /v1/channels/brain/messages` |
| `post_channel_message` | channels:write | B | `kind? (text, voice_out, status), text?, attachmentID?, clientUUID?` → Nachricht (Autor `agent`); REST `POST` gleicher Pfad schreibt als Person (`text`, `voice_in`) |

- Sprachaufträge (ADR 0030, Schritt 3): bewusst ohne MCP-Werkzeug. Der Auftrag entsteht serverseitig aus der `voice_in`-Nachricht (`ChannelService.post` -> `VoiceService.enqueue`) und wird nur über die Runner-API `/v1/runner/voice/*` (Geräte-Token, `contracts/voice.yaml` 1.1.0) bearbeitet; die Besitzer-Umschaltung der Fähigkeiten (`PUT /v1/agents/devices/{id}/capabilities`) ist REST/PWA und Besitzersache (Sitzung), nicht MCP. Agenten sehen nur das Ergebnis im Kanal.
- Sprach-Datenschutz (ADR 0030, Schritt 7 Nachtrag, `contracts/voice.yaml` 1.2.0): `GET`/`PUT /v1/me/voice-privacy` (Einwilligung, Audio behalten) und `DELETE /v1/channels/brain/messages` („Sprachverlauf löschen“, Risikoklasse C) bewusst ohne MCP-Werkzeug: nur App/PWA mit Sitzung, Besitzersache. Fachpfad `ChannelService`/`VoiceRetention`, Tests `VoicePrivacySettingsTests`.
- Neue Scopes `channels:read`/`channels:write` (Consent-Gruppe „Brain-Kanal“). Bestehende Verbindungen behalten ihre Scopes; sie sehen die Tools erst nach neuer Zustimmung (kein Zwang zum Re-Consent).
- Arten je Seite: Person (REST/App) `text`, `voice_in`; Agent (MCP) `text`, `voice_out`, `status`. Ein Agent kann keine `voice_in`-Nachricht fälschen.
- Kein Projekt-Grant nötig: der Kanal gehört dem Konto. Fremde Anhänge (`attachmentID`) ergeben `not_found`.

## Live-Ansicht je Karte (13.11.2026, Handbuch 1.28.0, ADR 0031)

Gleicher Fachpfad für REST (Lesen) und MCP (Melden, Lesen): `LiveSessionService` (`Sources/TodoKit/LiveSession`), Werkzeuge in `MCPLiveSessionTools.swift`, Secrets-Filter `SecretFilter`, Tests `LiveSessionTests`, `SecretFilterTests`. Vertrag `contracts/live-session.yaml` 1.0.0, `contracts/oauth-mcp.yaml` 1.3.0. Keine neuen Scopes.

| Tool | Scope | Klasse | Argumente → Ergebnis |
|---|---|---|---|
| `report_session_step` | tasks:write | B | `taskID, step? (1-280), session? (80, main), model?, ended?, agentName?` → LiveSession; Rolle edit, Grant-Projekt nötig |
| `report_session_event` | tasks:write | B | `taskID, kind (tool, note, question, progress), text (1-280), session?, clientUUID?` → LiveEvent; idempotent über `clientUUID` |
| `get_task_live` | tasks:read | A | `taskID, limit? (1-200, 50), cursor?, since?` → `{taskID, serverTime, sessions, items, nextCursor}`; REST `GET /v1/tasks/{id}/live` |
| `report_session_status` | tasks:write | B | `projectID, sessionName (1-100), activity? (1-300, Pflicht ohne ended), ended?` → SessionStatus (Upsert); Rolle edit am Projekt, Projekt im Grant; höchstens 1 Schreibvorgang/10 s je Sitzung; REST `PUT /v1/projects/{id}/session-status` (ADR 0034). Handbuch 1.40.0 (additiv): `ended: true` löscht die Zeile (idempotent, ohne 10-s-Limit, gleiche Rechte), Antwort mit `ended: true` und leerem `activity` |
| `get_overview_now` | tasks:read | A | `compact?, limit? (1-50, 10)` → `{serverTime, now:{counts, running, waiting, recentlyDone, silent}, projects:[{projectID, projectName, lastActivityAt, runningTasks, sessions, agentJobs, builds, openQuestions, pendingReviews, recentActivity}]}`; nur lesbare Grant-Projekte; REST `GET /v1/overview/now`. Handbuch 1.33.0 (additiv, optional): `runningTasks[].percent` (Prozent der letzten Notiz mit Prozentwert), `builds[].commit` (buildID, wenn 7-40 Hex-Kleinbuchstaben); Handbuch 1.35.0 (additiv): `recentActivity[]` bei `build.added`/`build.status_changed` mit optional `label`, `platform`, `status`; Handbuch 1.40.0 (additiv): Block `now` über alle lesbaren Projekte, `compact=true` liefert nur `{serverTime, now}` mit Texten bis 140 Zeichen und je Liste höchstens `limit` Einträgen (REST `?compact=true&limit=N`, `invalid_limit` sonst); identische Antwortform in REST und MCP (ein Service) |
| `report_seats` | tasks:write | A | `header?, seats (max. 24), queue? (max. 24), orders? (max. 50)`; 1.3.0 je Platz `activity`, `verdict`, `waitingFor`, im Kopf `idleWithWork`, je Prüf-Eintrag `reviewer` (Handbuch 1.76.0) → Snapshot je Konto (Upsert, `contracts/seats.yaml`); höchstens ein Schreibvorgang je 5 s (`rate_limited`), `invalid_seats`; gehört dem eigenen Konto, kein Projektbezug; REST `PUT /v1/seats` |
| `get_seats` | tasks:read | A | `{serverTime, snapshot|null}`, `stale` nach 15 min, `queue` mit Linos Wünschen (`wish`), `orders` (Linos Aufträge ans Brain); REST `GET /v1/seats`, Wunsch nur in der PWA (`POST /v1/seats/queue/{id}/wish`) |
| `report_machines` | machines:write | B | `machines?, remove?` → wie `get_machines`; ein Schreibvorgang je Rechner und 5 s; `contracts/machines.yaml` |
| `get_machines` | tasks:read | A | `{serverTime, doneToday, machines}`; REST `GET /v1/machines` (Seite „Rechner“) |

- Bewusst kein REST-Schreibweg und kein Runner-Weg: gemeldet wird nur vom Agenten per MCP. Kein Transkript, keine Befehlsausgabe (Entscheidung Lino, Frage 5190C437).
- Rechte wie `post_progress` (edit) beim Melden und `get_task_context` (read) beim Lesen; Fremde/ohne Recht/außerhalb des Grants: 404.
- Filter beim Schreiben (Text, Session-Name, Modell, Label); Limits 60/min je Session, 120/min je Karte, 500 Ereignisse je Karte, 10 Sessions je Karte.
- Aufbewahrung: Cleanup löscht 3 Tage nach `done` (`tasks.updated_at`); Kaskaden auf Karte und Konto.
- `wait_for_events` zeigt die Live-Meldungen nicht als Hinweis (sonst weckt sich der meldende Agent selbst); das Live-Token (ADR 0022) ändert sich trotzdem, damit PWA/App neu laden.

## Geräte (Karte 6C6FC1E0, contracts/devices.yaml)

Gleicher Fachpfad für REST und MCP: `ComputeService`. Nur Administratoren, Scope `devices:write`, begrenzt auf die Projekte der Verbindung. Erreicht eine Verbindung nicht alle Projekte der Person, gehen nur Lesen, eigene Projekte zuteilen, Aufträge dafür, ein Gerät anhalten und Not-Aus; der Rest antwortet `connection_restricted` (REST mit Web-Sitzung kennt die Beschränkung nicht).

| Tool | Scope | Klasse | Argumente → Ergebnis |
|---|---|---|---|
| `list_compute_devices` | devices:write | A | `–`; REST in `contracts/devices.yaml` |
| `get_compute_device` | devices:write | A | `deviceID`; REST in `contracts/devices.yaml` |
| `add_compute_device` | devices:write | B | `limits, name?, projects?, newTests?, newBuilds?`; REST in `contracts/devices.yaml` |
| `set_compute_device_projects` | devices:write | B | `deviceID, projects?, newTests?, newBuilds?`; REST in `contracts/devices.yaml` |
| `update_compute_device` | devices:write | B | `deviceID, name?, paused?, limits?`; REST in `contracts/devices.yaml` |
| `remove_compute_device` | devices:write | B | `deviceID, running? (finish, now, revoke)`; REST in `contracts/devices.yaml` |
| `stop_compute_devices` | devices:write | B | `–`; REST in `contracts/devices.yaml` |
| `queue_compute_job` | devices:write | B | `projectID, recipe, commit?, directory?`; REST in `contracts/devices.yaml` |

## Sprachanhänge (T1 Schritt 1, 13.11.2026)

Rolle `voice` mit `audio/mp4` und `audio/wav` (Vertrag `contracts/attachments.yaml` 1.1.0) gibt es bewusst nur im REST-Anhangsweg für die App. Die MCP-Werkzeuge `begin_task_upload`/`add_attachment` bieten Rolle und Medientypen weiter nur wie bisher an (Schema-Enum unverändert); Agenten lesen Sprachanhänge später über den Kanal #brain (T1 Schritt 2). Fachregeln (Magic Bytes, 5 MiB, 120 s aus dem Container) liegen in `AttachmentService`, nicht im Controller.

## Ausgehender Webhook (ADR 0035, Handbuch 1.38.0): bewusst ohne MCP

Es gibt kein MCP-Werkzeug zum Lesen, Setzen oder Aendern des Webhooks und keinen MCP-Scope dafuer. Verwaltung nur per REST mit Personen-Sitzung (`/v1/settings/webhook*`, Vertrag `contracts/webhook.yaml`); OAuth-Tokens erhalten 401. Aktionen ueber MCP loesen den Webhook nie aus (der MCP-Endpunkt markiert den Request, Test `testActionsOfIntegrationsNeverWakeTheWebhook`). Gruende wie bei der Brain-Vollmacht: ein Agent darf sich keinen Weckruf einrichten oder umlenken.

## Brain-Vollmacht (ADR 0032, Handbuch 1.29.0, je Verbindung seit 1.37.0)

- Mandat verwalten gibt es bewusst nur als REST mit Personen-Sitzung (`GET/PUT/DELETE /v1/settings/brain-mandate`, `DELETE .../{grantID}`, `GET .../audit`, Vertrag `contracts/connections.yaml` 1.2.0; eine Vollmacht je Verbindung, Nachtrag 23.11.2026), kein MCP-Schreibwerkzeug und kein neuer Scope: Ein Agent darf sich keine Vollmacht geben. MCP kennt nur das lesende `get_connection.brainMandate`.
- `decide_review` und `answer_question` bekommen den Parameter `quote` (Pflicht) und verlangen das Mandat der aufrufenden Verbindung. Fachregeln liegen zentral in `WorkflowService` (`BrainAuthority.swift`), REST-Personen sind nicht betroffen. Neue Fehler: `brain_mandate_required`, `outside_brain_mandate`, `quote_required`, `invalid_quote`.
- Verhaltensänderung: Verbindungen ohne Mandat entscheiden fremde Reviews/Fragen nicht mehr.
- Löschanträge unter der Vollmacht (Handbuch 1.81.0, ADR 0032 Nachtrag 5.12.2026, Karte 0843D13A): `list_deletion_requests` (`tasks:read`, Klasse A) und `decide_deletion_requests` (`tasks:write`, Klasse B); REST-Gegenstück der Person ist `POST /v1/action-requests/decide`.
- Projektfreigaben eigener Verbindungen (Handbuch 1.39.0, ADR 0032 Nachtrag 24.11.2026, Karte E71B0FF1): `list_connections` (Scope `projects:read`, Klasse A) und `set_connection_projects` (Scope `projects:write`; nach Risiko Klasse C, läuft aber ohne Bestätigungsanfrage, weil Vollmacht plus Zitat die Bestätigung der Person ersetzen, wie bei `decide_review`) für eine Verbindung mit aktiver Vollmacht. Beide wirken nur auf Projekte der eigenen Vollmacht und auf andere Verbindungen derselben Person; Pflicht `quote`, Audit in `brain_connection_audits` (sichtbar in `GET /v1/settings/brain-mandate/audit`, kinds `connection.project_added|removed`), eigene Verbindung gesperrt, kein Weg zu Vollmachten. Fachregeln in `MandatedConnectionService` (REST-Pendants: `PUT/DELETE /v1/projects/{id}/connections`, Person-Sitzung, ohne Vollmacht und ohne Zitat), Prüfung über `lockedBrainAuthority`. Fehler: `cannot_change_own_connection`, `grant_revoked`, `invalid_projects`, dazu die bekannten Vollmachtfehler. Vertrag `contracts/connections.yaml` 1.3.0 (`x-mcp-tools`).
- Verbindungen mit Unterprojekten (Handbuch 1.118.0, ADR 0056, Karte BBD9F607): der Haken der Zustimmungsseite und der Verbindungsverwaltung steht Agenten als `includeSubprojects` in `set_connection_projects` zur Verfügung (fehlt = an für neu freigegebene Projekte); `list_connections` nennt den Stand. `move_project` lehnt mit `move_widens_access` ab, wenn eine Verbindung dadurch Projekte dazubekäme; die Person selbst darf verschieben. Vertrag `contracts/connections.yaml` 1.18.0.

- Projektgruppen (ADR 0037, Handbuch 1.49.0, Karte BEF08998): Gruppen, Mitgliedschaften und Auswahlregeln („gewählt“ mit Gruppen, „alle meine außer“) verwaltet nur die Person (`GET/POST /v1/project-groups`, `PATCH/DELETE /v1/project-groups/{id}`, `GET/PUT /v1/projects/{id}/groups`, `POST /v1/project-selection/preview`, Vertrag `contracts/connections.yaml` 1.8.0). Bewusst kein MCP-Schreibweg (sonst Rechteausweitung durch Agenten). MCP liest nur: `list_project_groups` (Scope `projects:read`, Klasse A, nur Gruppen und Projekte, die die Verbindung erreicht) und `get_connection` (`selection`, `brainMandate.mode/groups`).

## Kalender (17.11.2026, Handbuch 1.30.0, ADR 0033)

`list_schedule` (tasks:read, Klasse A) liest das Kalenderfenster wie REST `GET /v1/planning/schedule`; `update_task_planning` und `get_task_planning` tragen `plannedMinutes` und `plannedAllDay`. Bewusst ohne MCP-Entsprechung: `PATCH /v1/tasks/{id}/schedule` (Drag&Drop, Teilschreibweg; Agenten nutzen `update_task_planning`), `PUT /v1/tasks/{id}/auto-start` und `GET/PUT /v1/settings/auto-start` (Kontoschalter; nur Sitzung, OAuth/MCP-Token erhalten 403 `session_required`). `autoStart` in `update_task_planning` ergibt `invalid_arguments`.

## Wächter-Start (17.11.2026, Handbuch 1.32.0, ADR 0033 Stufe C)

`start_agent_job` erhält `releaseID` (UUID; gleicher Aufruf liefert den vorhandenen Job, abweichende Daten `release_id_conflict`) und `origin` (`manual` | `scheduler`). `origin: scheduler` ist der Wächter-Zugang (eigene Verbindung mit `tasks:read` und `runs:write`) und startet nur, wenn Kontoschalter "Automatische Starts erlauben" (Standard aus, REST `GET/PUT /v1/settings/auto-start`, nur Sitzung) und Karten-Erlaubnis `autoStart` (REST `PUT /v1/tasks/{id}/auto-start`, nur Sitzung und Projekteigentümer) gesetzt sind, die Karte nicht `done` und nicht blockiert ist (`auto_start_disabled_for_account`, `auto_start_not_enabled`, `task_done`, `task_blocked`). Der Server setzt nach der Übergabe `autoStartedAt` und löscht `autoStart` (Ein-Mal-Erlaubnis). Änderungen an Titel, Beschreibung, Projekt oder `plannedAt` löschen `autoStart`, ebenso eine Änderung von `plannedMinutes` durch jemand anderen als den Eigentümer in Person (auch MCP `update_task`/`update_task_planning`, Sync); Aktivität `agent.auto_start_revoked`. Es gibt keinen MCP-Weg, `autoStart` zu setzen. `get_system_status` liefert zusätzlich `autoStartAllowed`.

## Kosteneffizienz (Handbuch 1.50.0, ADR 0038, Karte 71FD73CF)

| Werkzeug | Scope | Klasse | Argumente |
| --- | --- | --- | --- |
| `report_usage` | tasks:write | A | `rows` (1 bis 500, `contracts/usage.yaml` UsageRow); gleiche Regeln und Antwort wie `POST /v1/usage` |

Bewusst ohne MCP: Zusammenfassung lesen (`GET /v1/usage/summary`) sowie Preise und Schwellen (`/v1/usage/settings`), beides nur mit Personen-Sitzung. `list_cost_findings` folgt in Phase 3.

## Zuständigkeit (28.11.2026, Handbuch 1.56.0, ADR 0043, Karte 8B4BAC2E)

| Werkzeug | Scope | Klasse | REST |
| --- | --- | --- | --- |
| `list_assignees` | tasks:write | A | `GET /v1/projects/{id}/assignees` |
| `set_assignee` | tasks:write | A | `PUT /v1/{tasks,questions,reviews}/{id}/assignee` |
| `list_for_me` | tasks:read | A | `GET /v1/for-me` |

`ask_question` und `request_review` nehmen `assigneeID` wie REST. Gleiche Fachregeln; zusätzlich gilt die Projektliste der Verbindung.
