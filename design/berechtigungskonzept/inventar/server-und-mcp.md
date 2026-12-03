# Inventar Berechtigungen und Sichtbarkeit (Server, REST und MCP)

Stand: Repository-Worktree t3-b605f6df, Branch t3/berechtigungskonzept-plaetze-review. Nur lesend aus Code, Verträgen und ADRs erhoben. Pfade relativ zu `Sources/TodoKit/`, sofern nicht anders angegeben. Zeilennummern sind Fundstellen zum Zeitpunkt der Erhebung. "unsicher" heißt: nicht vollständig im Code nachverfolgt.

Allgemeine Fehlerbilder (gelten für alle Tabellen):
- Fehlende Rolle oder unsichtbares Projekt ergibt 404 (PWA: `error.not_found`). Zu niedrige Rolle ergibt 403 (`Abort(.forbidden)`, Text nur "Forbidden", PWA: `error.forbidden`). Fundstelle: `Sharing/EffectiveAccess.swift:53-58`, `web/src/lib/errors.ts`.
- `EffectiveVisibility.canStartAgent` ist konstant `false` (`Sharing/EffectiveAccess.swift:50`). `canTransferOwnership` und `canDelete` sind gleich `owner` (Zeilen 23-51).
- REST akzeptiert nur Personen-Sitzungen (`Auth/AuthSupport.swift:59-68`), OAuth-Token ergeben dort 401. `/mcp` akzeptiert nur OAuth-Token (`MCP/MCPController.swift:26-33`).
- MCP-Fehler kommen als Text im Tool-Ergebnis: 404 wird zu "not_found", 403 zum Reason-Text (`MCP/MCPController.swift:96-100`).

## 1. Nur das eigene Konto

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund laut Code/ADR | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 1.1 | Plätze (Seats) lesen und melden, REST `/v1/seats` PUT/GET | Jeder andere als das Konto selbst; OAuth-Token | Schnappschuss je Konto, kein Projektbezug, keine Freigabe an Dritte. OAuth ergibt 401. Zu häufig: 429 (rateLimited) | ADR 0047: Kontodaten, kein Projektbezug | `Seats/SeatsService.swift:154-166` | Vorsicht des ersten Schritts, öffnungsfähig (Freigabe an Team nicht vorgesehen) |
| 1.2 | Plätze per MCP: `report_seats`, `get_seats` | Andere Konten; Verbindungen ohne Scope `tasks:write` bzw. `tasks:read` | Scope-Fehler `insufficient_scope`. 1 Schreibvorgang je 5 s, höchstens 24 Plätze, sonst Fehlertext | ADR 0047 | `Seats/SeatsService.swift`, MCP-Tool-Registry (unsicher, genaue Zeile nicht erfasst) | fachlich nötig (Missbrauchsschutz), Scope `tasks:write` ist grob |
| 1.3 | Kosten/Usage lesen und Einstellungen (Preise, Schwellen), REST | Andere Konten; OAuth-Token | Nur Sitzung. Fremde Daten gar nicht adressierbar | ADR 0038: Zeilen, Preise, Schwellen gehören dem Konto | `Usage/UsageSettings.swift` (unsicher, Zeile nicht erfasst) | Vorsicht des ersten Schritts, öffnungsfähig |
| 1.4 | Kosten melden per MCP `report_usage` | Verbindungen ohne passenden Scope | Meldung möglich, Lesen/Einstellungen per MCP nicht. Höchstens 20 000 Zeilen | ADR 0038 | ADR 0038; Tool in MCP-Registry (Zeile nicht erfasst) | unklar (warum kein Lesen per MCP, kein Grund dokumentiert) |
| 1.5 | Session-Status schreiben (REST und MCP) | Wer am Projekt weniger als `edit` hat | Alle Rechtefehler werden zu 404, keine Erklärung | ADR 0034 | `SessionStatus/SessionStatusService.swift:38,69` | unklar (404 statt 403 verschleiert den Grund) |
| 1.6 | Session-Status lesen, Übersicht "Jetzt" | Nicht lesbare Projekte | Einträge fehlen einfach (versteckt, leer) | ADR 0034 | `SessionStatus/SessionStatusService.swift` | fachlich nötig |
| 1.7 | Kanal #brain (Brain-Verbindung) und aufgabenlose Anhänge | Alle außer dem Besitzer | Fremde Nachrichten und Anhänge: 404. Anhang muss dem Konto gehören | ADR 0030/0046 | `Channels/ChannelService.swift:244`, `Attachments/AttachmentService.swift:64-71` | fachlich nötig (persönlicher Kanal) |
| 1.8 | Webhook (ausgehende Benachrichtigung) | OAuth/MCP komplett (kein Lesen, kein Schreiben der URL) | Nur Sitzung, 1 pro Person, nur https auf 443, strenge SSRF-Prüfung | ADR 0035 | `Webhook/WebhookService.swift:231-240` | fachlich nötig (SSRF, Geheimnis); Einschränkung auf eine pro Person öffnungsfähig |
| 1.9 | Benachrichtigungs-Einstellungen, Push-Präferenzen | Andere Konten | Nur eigene; MCP `get_notification_prefs`/`update_notification_prefs` | persönliche Einstellung | unsicher, Zeile nicht erfasst | fachlich nötig |
| 1.10 | `update_settings` per MCP | Verbindungen mit Scope fehlt | Nur Aussehen änderbar, alles andere nicht per MCP | MCP-PARITAET.md "Bewusst nicht über MCP" | `MCP/MCPAccountTools.swift:53-86` | unklar |
| 1.11 | Favoriten und Projektanzeige | Andere Konten | Pro Konto, nicht teilbar | persönliche Ansicht | unsicher | fachlich nötig |
| 1.12 | Labels und Filter (kontoweit, privat) | Andere Konten und Teams | Nicht mit Team teilbar; Löschen per MCP nur per Bestätigungsanfrage | ADR 0026 (Löschen), privat laut Modell | `ActionRequests/ActionRequestService.swift:76-143` | Vorsicht des ersten Schritts, öffnungsfähig (geteilte Filter fehlen) |
| 1.13 | Datenexport und Selbst-Anonymisierung `/v1/me/export`, `/v1/me/anonymize` | Andere Konten, OAuth | Nur Sitzung | Datenschutz | `Maintenance/AccountLock.swift:174-180` | fachlich nötig |
| 1.14 | Systemstatus `/v1/system-status`, MCP `get_system_status` | unsicher, Sichtbarkeitsregel nicht vollständig geprüft | unsicher | unsicher | unsicher | unsicher |

## 2. Nur Eigentümer (nicht "Verwalten")

Bei Personeneigentum ist Eigentümer die Person, bei Teameigentum die Teamadministration. `manage` genügt nicht.

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund laut Code/ADR | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 2.1 | Projekt löschen | `manage`-Inhaber, Bearbeiter | 403 "Forbidden"; bei Unterprojekten fremden Eigentums 409 `subtree_ownership_required`. MCP: nur Bestätigungsanfrage | ADR 0005/0026, `canDelete` = owner | `Planning/PlanningController.swift:232-244` | fachlich nötig (Löschen), Meldung unklar |
| 2.2 | Aufgabe löschen | Bearbeiter (`edit`), `manage` | 403 "Forbidden", obwohl `edit` reicht. MCP: Bestätigungsanfrage | BERECHTIGUNGEN.md nennt es als offene Lücke, Vorschlag Löschrecht für `edit` | `Planning/PlanningController.swift:327-337` | Vorsicht des ersten Schritts, öffnungsfähig |
| 2.3 | Eigentum übertragen | `manage`-Inhaber | 403; Zielteam nur als Teamadmin; Läufe werden abgebrochen (`revokeRunnerAccess`) | ADR 0005 | `Sharing/SharingController.swift:181-198`, `Agents/AgentService.swift:80-110` | fachlich nötig |
| 2.4 | Agentenlauf starten, stoppen (`startAgent`) | Alle außer Eigentümer/Teamadmin | 403 "Forbidden". Teammitglieder und `manage` können Läufe auf ihrem Projekt nicht auslösen | `canStartAgent` konstant false, Sperre über Eigentümer | `Agents/AgentService.swift:4-11` | Vorsicht des ersten Schritts, öffnungsfähig |
| 2.5 | Agenten-Jobliste und Detail | `manage`, `edit`, `read` | Projekte ohne `canTransferOwnership` werden aus der Liste gefiltert (leer), Detail 403/404 | wie 2.4 | `Agents/AgentController.swift:140-194` | Vorsicht des ersten Schritts, öffnungsfähig |
| 2.6 | Repository an Projekt binden/lösen | Alle außer Eigentümer; fremde Geräte | 403 bzw. 404 bei fremdem Gerät | `startAgent` plus eigenes Gerät | `Agents/AgentController.swift:229-270` | unklar |
| 2.7 | Pipeline-Ausführung starten | Alle außer Eigentümer | 403 (Fehlerpfad in der Prüfung), Anzeige "darf starten" ist `false` | gleiche Sperre | `Pipeline/PipelineExecution.swift:48,444` | Vorsicht des ersten Schritts, öffnungsfähig |
| 2.8 | Auto-Start freischalten | Verbindungen (OAuth); Konto ohne Freigabe | `session_required`; `auto_start_disabled_for_account` | Sicherheit (Selbstermächtigung) | `PlanningExt/AutoStartService.swift:37,151`, `Agents/AgentService.swift:397` | fachlich nötig |
| 2.9 | Scheduler/geplante Läufe | Läufe ohne Verbindung | 409 `scheduler_requires_connection` | unsicher, Hintergrund nicht gelesen | `Agents/AgentService.swift:365` | unsicher |
| 2.10 | Runner-gestützte Frage beantworten, Review entscheiden | Alle außer Eigentümer/Teamadmin | 403; auch benannte Zuständige und `edit`/`comment`-Inhaber können nicht | Aufruf geht über `humanJob`, also `startAgent` | `Agents/AgentService.swift:436,469-483` | unklar (widerspricht ADR 0043, siehe 8.7) |

## 3. Nur Server-Administration

Alle über `requireAdmin` (`Auth/AuthSupport.swift:108-112`): bares 403 "Forbidden", keine Erklärung.

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 3.1 | Server-Einstellungen `/v1/admin/settings` (Übersicht, Audit, Test, Ändern, Löschen) | Nicht-Administratoren | 403. Schlüssel: Branding, Passwort-Login, Mail, Push, Anhänge, Wartung, Live, Limits, Outbound-Schutz, Apple-IDs | Betrieb | `ServerSettings/SettingsController.swift:123-483`, `SettingsRegistry.swift:63-161` | fachlich nötig |
| 3.2 | Servergesundheit `/v1/admin/health` | Nicht-Administratoren | 403 | Betrieb | `ServerSettings/SettingsController.swift` | fachlich nötig |
| 3.3 | Nutzerliste `/v1/admin/users` | Nicht-Administratoren | 403 | Datenschutz; BERECHTIGUNGEN.md nennt Nutzerliste als bewusst offen | `Maintenance/AccountLock.swift:174-180` | fachlich nötig |
| 3.4 | Admin-Recht vergeben/entziehen `PUT users/{id}/admin` | Nicht-Administratoren; letzter Admin | 403; 409 `last_admin_required`, `cannot_lock_self` | Aussperrschutz | `Maintenance/AccountLock.swift` | fachlich nötig |
| 3.5 | Konten sperren, entsperren, anonymisieren | Nicht-Administratoren | 403 | Betrieb | `Maintenance/AccountLock.swift:174-180` | fachlich nötig |
| 3.6 | Projekte eines Kontos ansehen und übertragen | Nicht-Administratoren | 403 | Konto-Aufräumen | `Maintenance/ProjectTransfer.swift:138-161` | fachlich nötig |
| 3.7 | Alle Teams `GET /v1/admin/teams` | Nicht-Administratoren | 403 | Betrieb | `Maintenance/` (unsicher, Datei nicht gesichert) | fachlich nötig |
| 3.8 | Recovery-Code ausstellen | Nicht-Administratoren | 403 | Konto-Wiederherstellung | `Identity/IdentityController.swift:167` | fachlich nötig |
| 3.9 | Einladungen und Registrierung (Auth-Controller) | Nicht-Administratoren (vermutlich) | unsicher | unsicher | `Auth/AuthController.swift:312,322,335` (nicht geprüft) | unsicher |
| 3.10 | MCP `list_users`, `list_invitations` | Nicht-Administratoren; Scope `admin:read` wird jedem angeboten | Tool-Antwort "forbidden" nach Zustimmung; nur lesend | Administrationsdaten | `MCP/MCPAccountTools.swift:32-41`, `OAuth/ConsentPage.swift:14-39` | unklar (Scope wird angeboten, der nutzlos ist) |

## 4. Deploy (Stand "Variante A", contracts/deploy.yaml 1.13.0, ADR 0039/0044/0045)

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 4.1 | Ziel anlegen, ändern, löschen | Alles unter `manage` | 403 | contracts/deploy.yaml Rechte, ADR 0039 | `Deploy/DeployService.swift:285-312` | Vorsicht des ersten Schritts, öffnungsfähig (Bearbeiter dürfen Deploy ausführen, aber nicht Ziele pflegen) |
| 4.2 | Host-Schlüssel bestätigen | Unter `manage` | 403 | Sicherheit (Vertrauensanker) | `Deploy/DeployService.swift:394` | fachlich nötig |
| 4.3 | PhpStorm-Vorschau, GitHub-Repository zuordnen | Unter `manage` | 403; zusätzlich `deploy_github_assignment_revoked`, `github_installation_not_yours` | Kopplung an Kontodaten | `Deploy/DeployPhpStorm.swift:169`, `Deploy/GitHubConnect.swift:391,468` | fachlich nötig (Installation gehört dem Konto) |
| 4.4 | Verbindungstest, Abgleich, Diff, Holen, Pull-Request, Plan, Beantragen, Freigeben, Ablehnen, Rückweg | Unter `edit` | 403; Lesen braucht `read` | Variante A | `Deploy/DeployService.swift:424,469`, `DeployUpload.swift:358,523,598,618,640`, `DeployPull.swift:287`, `DeploySource.swift:243`, `DeployDiff.swift:53`, `DeployPublish.swift:139` | fachlich nötig (Rolle folgt Modell) |
| 4.5 | Zielangaben sehen (REST) | Nichts unter `read` | `DeployTargetDTO` zeigt Host, Port, Pfad, Benutzer ab `read`, nie Geheimnisse | ADR 0039 | `Deploy/DeployService.swift:13-63` | unklar (Host und Benutzer sind schon für Leser sichtbar) |
| 4.6 | Deploy per MCP: sichtbare Felder | Verbindungen | Nur id, name, stage, protocol, hostKeyConfirmed, healthCheckCount; nie Host, Port, Pfad, Benutzer | ADR 0044 (unsicher, genaue Begründung nicht gelesen) | `MCP/MCPDeployTools.swift:125-181` | unklar |
| 4.7 | Deploy per MCP: Freigeben, Ziel anlegen | Alle Verbindungen | Tool existiert nicht; Freigeben nur per REST mit Sitzung | Menschliche Freigabe | `MCP/MCPDeployTools.swift` | fachlich nötig |
| 4.8 | Deploy REST | OAuth-Token | 401 | Zwei Auth-Wege | `Deploy/DeployUpload.swift:875+` | fachlich nötig |
| 4.9 | Zielnetz | Loopback, Link-Local, Metadaten, reservierte Bereiche, Todolino-Serveradressen, unbekannte Namen | `deploy_target_blocked`. Öffentliche und interne Adressen für alle Konten offen | SSRF-Schutz, ADR 0045 | `Deploy/DeployService.swift` (Zielprüfung, Zeile nicht erfasst), contracts/deploy.yaml | fachlich nötig |
| 4.10 | Prod-Deploy | Anfragen ohne `confirmProd:true` | 409 `deploy_prod_confirm_required` | Schutz vor Versehen | contracts/deploy.yaml | fachlich nötig |
| 4.11 | Klartext-FTP für Prod | Jeder | 400 `deploy_prod_unencrypted` | Geheimnisse im Klartext | contracts/deploy.yaml | fachlich nötig |
| 4.12 | MCP `test_deploy_target` | Hat Scope `projects:read`, schreibt aber eine Probedatei auf den Server | Scope zu schwach für die Wirkung | Karte A6B8A6E0 (Schreibtest) | `MCP/MCPDeployTools.swift` | unklar (Scope-Unstimmigkeit) |
| 4.13 | Einstellung `security.deployPrivateTargets` | wirkungslos seit 1.13.0 | Einstellung bleibt in Registry sichtbar | Variante A | `ServerSettings/SettingsRegistry.swift:63-161` | unsicher (Altlast) |
| 4.14 | Eigene Pläne freigeben | Keine Sperre gefunden | Plan trägt `ownProposal` nur als Information | ADR 0039 | `Deploy/DeployUpload.swift` | unsicher (keine Selbstfreigabe-Sperre gesehen) |
| 4.15 | Dateien und Geheimnisse | Dateien aus `defaultExcludes` | Aus Plänen ausgeschlossen | Geheimnisschutz | `Deploy/DeploySource.swift` (unsicher, Zeile) | fachlich nötig |

## 5. MCP und OAuth-Verbindungen

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 5.1 | `tools/list` nach Scope | Tools außerhalb der Scopes | Tools erscheinen gar nicht (versteckt) | OAuth-Scopes (23) | `MCP/MCPController.swift:62` | fachlich nötig |
| 5.2 | Tool-Aufruf ohne Scope | Verbindung | Fehler `insufficient_scope` | wie 5.1 | `MCP/MCPController.swift:83` | fachlich nötig |
| 5.3 | Projekt nicht in zugelassener Auswahl | Verbindung | Antwort "not_found", identisch zu "gibt es nicht"; Person sieht nur Hinweis "Zugriff erlauben" unter "Für dich" | ADR 0037, 0028 | `MCP/MCPController.swift:96-100,127-130`, `Connections/ConnectionService.swift:141-175` | unklar (Agent erfährt keinen Grund) |
| 5.4 | Keine Vererbung auf Unterprojekte | Verbindung bei neuen und bestehenden Unterprojekten | not_found, bis ausdrücklich zugelassen | ADR 0037, laut ADR vorläufig | `OAuth/OAuthController.swift:197,356`, ADR 0037 | Vorsicht des ersten Schritts, öffnungsfähig |
| 5.5 | "Alle außer" und "eigene Projekte" | Teamprojekte | "Eigene Projekte" zählen nur Personeneigentum | ADR 0037 (vorläufig) | ADR 0037 | Vorsicht des ersten Schritts, öffnungsfähig |
| 5.6 | Per `create_project` angelegte Projekte | Verbindung | Fallen nicht automatisch in die Auswahl | ADR 0037 (vorläufig) | ADR 0037 | Vorsicht des ersten Schritts, öffnungsfähig |
| 5.7 | Effektive Rolle der Verbindung | n. a. | Schnittmenge aus Scope, Auswahl und Rolle der Person; keine Rollenobergrenze je Verbindung und Projekt | ADR 0028 (offen) | `MCP/MCPController.swift:127-130` | unklar |
| 5.8 | Klasse-C-Aktionen: `delete_project`, `delete_task`, `transfer_project_owner`, `delete_column`, `delete_criterion`, `delete_milestone`, `delete_label`, `delete_filter`, `delete_comment`, `delete_project_comment`, `delete_attachment`, `revoke_project_grant` | Verbindung kann sie nicht selbst ausführen | Ergebnis ist eine Bestätigungsanfrage, 7 Tage gültig; Person bestätigt per `POST /v1/action-requests/{id}/confirm` | ADR 0026, MCP-PARITAET.md | `ActionRequests/ActionRequestService.swift:76-143` | fachlich nötig (Löschen/Übertragen); bei Spalten, Kriterien, Labels Vorsicht, öffnungsfähig |
| 5.9 | `set_project_grant` | Verbindung bei `manage`, fremder Person oder Unterprojekt außerhalb der Auswahl | Bestätigungsanfrage statt Ausführung | ADR 0026 | `MCP/MCPSharingTools.swift:20-115,248-281` | fachlich nötig |
| 5.10 | `invite_team_member` mit Admin-Recht | Verbindung | Bestätigungsanfrage | ADR 0026 | `MCP/MCPSharingTools.swift:304-309` | fachlich nötig |
| 5.11 | `decide_review` und `review_decision` fremder Reviews | Verbindung ohne Brain-Vollmacht | `brain_mandate_required`; außerhalb: `outside_brain_mandate`; Zitat: `quote_required`/`invalid_quote`; eigene Anfrage: `cannot_decide_own_review` | ADR 0032, 0037 | `Connections/BrainAuthority.swift:48-79` | fachlich nötig |
| 5.12 | `answer_question` fremder Fragen | Verbindung ohne Vollmacht | `brain_mandate_required`, `cannot_answer_own_question` | ADR 0032 | `Workflow/WorkflowService.swift:333-376` (Pfad unsicher: `CommandCenter/WorkflowService.swift`) | fachlich nötig |
| 5.13 | `decide_plan` | Verbindung ohne Vollmacht oder eigene Pläne | `cannot_decide_own_plan`, Vollmachtfehler | ADR 0032 | `Pipeline/PipelineService.swift:111` | fachlich nötig |
| 5.14 | Brain-Vollmacht setzen/ändern | Alle Verbindungen (auch die eigene) | Nur Person per Sitzung; `cannot_change_own_connection` | Selbstermächtigung verhindern | `Connections/MandatedConnectionService.swift:39,81` | fachlich nötig |
| 5.15 | Nicht per MCP: Passkeys, Webhook, Gruppen, Vollmachten, Sammelfreigabe `POST /v1/reviews/decisions`, Review-Undo (`already_acted_on`), Deploy freigeben, Admin-Einstellungen | Verbindung | Tool existiert nicht | MCP-PARITAET.md "Bewusst nicht über MCP" | `docs/MCP-PARITAET.md` | gemischt: Passkeys, Admin fachlich nötig; Gruppen, Undo, Webhook-Lesen unklar |
| 5.16 | Scope `admin:read` | Nicht-Administratoren | Wird jedem angeboten, Tools lehnen mit "forbidden" ab | ConsentPage Gruppe "critical" | `OAuth/ConsentPage.swift:14-39`, `MCP/MCPAccountTools.swift:41` | unklar |
| 5.17 | Zugriff erlauben (Hinweis) | Agent | Antwort bleibt byteweise gleich, nur die Person sieht Hinweis | ADR 0028 | `Connections/ConnectionService.swift:141-175` | fachlich nötig, aber stumm für Agent |
| 5.18 | Nachlauffenster Refresh-Token | Wiederverwendete Refresh-Token | Verbindung wird bei Replay widerrufen; Nach ADR 0040 keine Frist, Obergrenze 50, Refresh-Token 90 Tage | ADR 0036, geändert durch 0040 | ADR 0036/0040 (Code-Zeile nicht erfasst) | fachlich nötig |
| 5.19 | Übernahme von Projekten und Vollmacht beim Neuverbinden | Verbindung | Nur Person auf Zustimmungsseite; `takeover_ambiguous`, `takeover_changed` | ADR 0036/0040 | `OAuth/OAuthController.swift` | fachlich nötig |
| 5.20 | Projektauswahl leer | Verbindung | `projects_required` | ADR 0037 | `OAuth/OAuthController.swift:18-21,197,356` | fachlich nötig |
| 5.21 | Origin-Prüfung `/mcp` und Browser-Anfragen | Fremde Origins | `origin_not_allowed` | CSRF-Schutz | `MCP/MCPController.swift:16-19`, `Auth/AuthSupport.swift:114-120` | fachlich nötig |
| 5.22 | Verbindung zu Projekt hinzufügen/entfernen | Verbindung (fremd) | Hinzufügen nur Besitzer der Verbindung mit Lesen am Projekt; Entfernen Besitzer oder `manage`; Liste braucht `manage` | ADR 0028 | `Connections/ConnectionService.swift:100-137,227-245` | Vorsicht des ersten Schritts, öffnungsfähig |
| 5.23 | Fremder Zustimmungsvorgang | Andere Personen | 404 | Vorgangsschutz | `OAuth/OAuthController.swift:186` | fachlich nötig |

## 6. Runner/Geräte, Sprache und Telefon

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 6.1 | Geräteliste und Geräte | Alle außer pairendem Konto | `listDevices` zeigt nur eigene; fremde Geräte 404. Mehrere Macs möglich, aber jedes gehört einer Person | `RunnerDevice.ownerID` | `Agents/AgentController.swift:130-135` | Vorsicht des ersten Schritts, öffnungsfähig (Team-Runner fehlt) |
| 6.2 | Gerät an Projekt binden/freigeben | Nicht-Eigentümer des Projekts oder fremdes Gerät | 403 bzw. 404 | `startAgent` | `Agents/AgentController.swift:229-270` | unklar |
| 6.3 | Eigentümerwechsel | Laufende Aufträge | Werden abgebrochen | Zugriff auf neues Eigentum | `Agents/AgentService.swift:80-110` | fachlich nötig |
| 6.4 | Sprachfunktion ohne Fähigkeit "sprache" | Geräte ohne Fähigkeit | 403 `capability_missing`; Besitzer kann abschalten | ADR 0030 | `Voice/VoiceService.swift:206` | fachlich nötig |
| 6.5 | Sprachbefehle der Klasse C (löschen, übertragen, Freigabe entziehen, deployen) | Alle | Wird nie ausgeführt ("refused") | Feste Wortregeln | `Voice/BrainResponder.swift` | fachlich nötig (Sicherheit), Erklärung an Nutzer unsicher |
| 6.6 | Geräte-Token-Auth Sprache | Anfragen ohne Gerätetoken | `unauthorized` | ADR 0030 | `Voice/VoiceController.swift` | fachlich nötig |
| 6.7 | Aufgabenlose Sprachmemos | Alle außer Besitzer | 404 | persönlicher Kanal | `Attachments/AttachmentService.swift:64-71` | fachlich nötig |

## 7. Teams

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 7.1 | Mitglieder auflisten | Nicht-Mitglieder | 404 | Teamgeheimnis | `Sharing/SharingController.swift:84-91` | fachlich nötig |
| 7.2 | Mitglieder einladen | Teammitglieder ohne Admin | 403 | ADR 0005 | `Sharing/SharingController.swift:103-107` | Vorsicht des ersten Schritts, öffnungsfähig |
| 7.3 | Einladung nur an vorhandene Konto-IDs | Nicht registrierte Personen | Einladung unmöglich | BERECHTIGUNGEN.md: bewusst offen | `Sharing/SharingController.swift:94-109` | Vorsicht des ersten Schritts, öffnungsfähig |
| 7.4 | Mitglied entfernen | Nicht-Admins (fremde Mitglieder); Gründer | Eigener Austritt jederzeit; sonst 403; Gründer 409 `team_founder_required` | ADR 0005 | `Sharing/SharingController.swift:120-139` | fachlich nötig |
| 7.5 | Admin herabstufen, Team auflösen, Team umbenennen | alle | Keine Funktion vorhanden (unsicher, kein Endpunkt gefunden) | nicht dokumentiert | `Sharing/SharingController.swift:43-58` | unklar |
| 7.6 | Personensuche | Unbekannte Personen | Nur bekannte Personen (Teams, Eigentümer, bei `manage` Grantees); min. 2 Zeichen, max. 20 Treffer | Datenschutz | `Sharing/DirectoryController.swift:19-75` | Vorsicht des ersten Schritts, öffnungsfähig |
| 7.7 | Freigabe an Team | Freigebende, die nicht Mitglied sind | Fehler beim Anlegen | `validatePrincipal` | `Sharing/EffectiveAccess.swift:68-76` | unklar |
| 7.8 | Gesperrtes Konto als Empfänger | Gesperrte Personen | 409 `account_disabled` | Kontosperre | `Sharing/EffectiveAccess.swift:68-76`, `Identity/IdentityController.swift:197,214,223` | fachlich nötig |
| 7.9 | Teamprojekte: Mitglieder | Mitglieder ohne Freigabe | Nur `read`, Teamadmin ist Eigentümer, `canManageTeam` nur für Teameigentum | ADR 0005 | `Sharing/EffectiveAccess.swift:23-51` | Vorsicht des ersten Schritts, öffnungsfähig |
| 7.10 | Freigaben auflisten | Unter `manage` | 403 | ADR 0005 | `Sharing/SharingController.swift:141-149` | fachlich nötig |

## 8. Reviews, Fragen, Bestätigungsanfragen, Zuständigkeit

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 8.1 | Frage beantworten | Unter `comment`; Urheber der Frage | `cannot_answer_own_question` | ADR 0043 | `CommandCenter/WorkflowService.swift:333-376` | fachlich nötig |
| 8.2 | Review entscheiden | Unter `edit` | 403 | ADR 0043 | `CommandCenter/WorkflowService.swift:453-520` | fachlich nötig |
| 8.3 | Eigene Review entscheiden | Der Anfragende | `cannot_decide_own_review` | Vier-Augen | `CommandCenter/WorkflowService.swift:492` | fachlich nötig |
| 8.4 | Benannte Review | Alle außer benannter Person oder `manage` | `not_the_reviewer` | ADR 0043 | `CommandCenter/WorkflowService.swift:497` | fachlich nötig |
| 8.5 | Review zurückziehen | Alle außer Anfragendem | `not_review_requester` | ADR 0043 | `CommandCenter/WorkflowService.swift:579-627` | fachlich nötig |
| 8.6 | Zuweisen von Karte, Frage, Review | Unter `edit`; Empfänger ohne passende Rolle | 403; Empfänger muss Karte `read`, Frage `comment`, Review `edit` haben; höchstens eine Person | ADR 0043 | `Assignments/AssignmentService.swift:46-135` | fachlich nötig |
| 8.7 | Runner-gestützte Fragen/Reviews zuweisen | Alle | 409 `runner_item`; zusätzlich entscheidet nur Eigentümer (2.10) | ADR 0043, Widerspruch zu `humanJob` | `Assignments/AssignmentService.swift:62-135` | unklar |
| 8.8 | Push bei benannter Person | Andere Personen | Push nur an benannte Person | ADR 0043 | unsicher | fachlich nötig |
| 8.9 | Eigene Pläne entscheiden | Urheber (Verbindung) | `cannot_decide_own_plan` | Vier-Augen | `Pipeline/PipelineService.swift:111` | fachlich nötig |
| 8.10 | Bestätigungsanfragen bestätigen | Nicht Berechtigte | Fehlercodes forbidden, not_found, version_conflict, connection_revoked, insufficient_scope | ADR 0026 | `ActionRequests/ActionRequestService.swift:76-143` | fachlich nötig |
| 8.11 | Review-Undo, Sammelfreigabe | Verbindungen | Nicht per MCP; `already_acted_on` | MCP-PARITAET.md | `docs/MCP-PARITAET.md` | unklar |
| 8.12 | Eigene Entscheidung prüfen (Entscheidungsjournal) | Verbindung, die die Entscheidung selbst eingetragen hat | 403 `cannot_review_own_decision` | Vier-Augen | `CommandCenter/DecisionJournal.swift:160` | fachlich nötig |

## 9. Sonstiges

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert / Meldung | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 9.1 | Kommentar ändern/löschen | Alle außer Autor (Löschen auch `manage`) | `not_comment_author`; Entscheidungskommentare `decision_comment_immutable` | Nachvollziehbarkeit | `Collaboration/CommentService.swift:28,33,107-108,131` | fachlich nötig |
| 9.2 | Agenten ändern Personenkommentare | Verbindungen | `not_agent_comment` | Fremdbeitrag | `Collaboration/CommentService.swift:107-108` | fachlich nötig |
| 9.3 | Projektkommentare | Alle außer Autor | `not_comment_author` | gleiche Regel | `ProjectState/ProjectCommentService.swift:93,115` | fachlich nötig |
| 9.4 | Kommentare per MCP löschen | Alle außer Autor oder `manage` | Bestätigungsanfrage | ADR 0026 | `MCP/MCPActivityTools.swift:231,246` | fachlich nötig |
| 9.5 | Anhänge | Unter Lese-/Schreibrecht der Aufgabe; aufgabenlose Anhänge nur Besitzer | 404 | `authorize` | `Attachments/AttachmentService.swift:64-71` | fachlich nötig |
| 9.6 | Aufgabe verschieben auf fremdes Ziel | Verbindungen ohne Vollmacht | `brain_mandate_required` bei "foreign" | ADR 0032 | `PlanningExt/PlanningExtService.swift:178` | fachlich nötig |
| 9.7 | Verschieben bei offener Review/Frage | Alle | `open_review_or_question` | Konsistenz | `PlanningExt/PlanningExtService.swift:187` | unklar |
| 9.8 | Projekt anlegen/ändern/verschieben | Unter `manage` (auch am neuen Elternprojekt) | 403 | ADR 0005 | `Planning/PlanningController.swift:275,288,296` | Vorsicht des ersten Schritts, öffnungsfähig (Unterprojekt anlegen als `edit`) |
| 9.9 | Pipeline-Einstellungen | Unter `manage` | 403 | ADR 0043 | `Pipeline/PipelineSettings.swift:361` | fachlich nötig |
| 9.10 | Projektgruppen | OAuth/MCP; andere Konten | Nur Sitzung, nur eigene | ADR 0037 | unsicher, Zeile nicht erfasst | unklar |
| 9.11 | Aktivitätsfeed, Suche, Kalender | unsicher | Nur lesbare Projekte (Annahme, nicht im Detail geprüft) | unsicher | nicht geprüft | unsicher |

## 10. Externe KI-Anbindungen des Servers

| Nr. | Stelle | Wer ist ausgesperrt | Was passiert | Grund | Fundstelle | Einschätzung |
|---|---|---|---|---|---|---|
| 10.1 | OpenAI/Anthropic-API vom Server | n. a. | Keine Anbindung gefunden; grep in `Sources/` ergab nur einen Preiskommentar | n. a. | `Usage/UsageSettings.swift` (Kommentar) | n. a. |
| 10.2 | Sprache und Brain-Antworten | n. a. | Laufen lokal auf dem Mac-Runner bzw. mit festen Wortregeln, keine Daten gehen an eine externe KI | ADR 0030 | `Voice/BrainResponder.swift` | fachlich nötig |
| 10.3 | Kostenlimits | n. a. | Keine Server-Kosten, nur Usage-Auswertung mit kontoeigenen Preisen; keine Standardpreise für Codex | ADR 0038 | `Usage/UsageSettings.swift` | n. a. |
| 10.4 | Ausgehende Aufrufe (Webhook, Deploy) | Interne Ziele | Outbound-Schutz, Einstellung `security.outboundProtection` | ADR 0035, 0045 | `ServerSettings/SettingsRegistry.swift:63-161` | fachlich nötig |

Eintragszahlen: 1: 14, 2: 10, 3: 10, 4: 15, 5: 23, 6: 7, 7: 10, 8: 12, 9: 11, 10: 4 (zusammen 116).

## Auffälligkeiten (am ehesten "künstlich beschnitten" oder ohne Erklärung)

1. Agentenläufe (2.4, 2.5, 2.6, 2.7): `canStartAgent` ist konstant `false`, die Sperre hängt am Eigentum. `manage`-Inhaber und Teammitglieder bekommen nur ein bares 403 "Forbidden". `Sharing/EffectiveAccess.swift:50`.
2. Runner-gestützte Fragen und Reviews (2.10, 8.7): Nur Eigentümer entscheidet, obwohl ADR 0043 `comment`/`edit` nennt; Zuweisen ist mit `runner_item` gesperrt. `Agents/AgentService.swift:436,469-483`.
3. Aufgabe löschen (2.2): `edit` reicht nicht, zusätzlich Eigentum, bares 403. BERECHTIGUNGEN.md nennt es selbst als Lücke. `Planning/PlanningController.swift:327-337`.
4. Session-Status (1.5): Jeder Rechtefehler wird zu 404, keine Erklärung. `SessionStatus/SessionStatusService.swift:38,69`.
5. MCP-Sperre durch nicht zugelassene Projekte (5.3, 5.4): Antwort ist identisch zu "gibt es nicht", ohne Hinweis an den Agenten. Keine Vererbung auf Unterprojekte, neue Projekte fallen nicht in die Auswahl. `MCP/MCPController.swift:96-130`.
6. Scope `admin:read` (3.10, 5.16): Wird jedem angeboten, wirkt nur für Administratoren, sonst "forbidden". `OAuth/ConsentPage.swift:14-39`.
7. Deploy per MCP (4.6, 4.12): Verbindung sieht kein Host/Port/Pfad, der REST-Leser schon; `test_deploy_target` schreibt unter Scope `projects:read`. `MCP/MCPDeployTools.swift`.
8. Bares 403 "Forbidden" (alle `requireAdmin`-, `startAgent`-, `deleteTask`-Pfade): Die PWA zeigt nur `error.forbidden`, ohne Grund oder Weg zur Freigabe. `Auth/AuthSupport.swift:108-112`.
9. Geräte (6.1, 6.2): Runner-Geräte gehören einer Person; fremde sind 404; kein Team-Runner. `Agents/AgentController.swift:130-135`.
10. Freigabe an Team (7.7): Nur, wenn der Freigebende selbst Mitglied ist. `Sharing/EffectiveAccess.swift:68-76`.
11. Personensuche und Einladungen (7.3, 7.6): Nur bekannte Personen und vorhandene Konto-IDs. `Sharing/DirectoryController.swift:19-75`.
12. Teamverwaltung (7.5): Kein Auflösen, Umbenennen, Herabstufen gefunden (unsicher). `Sharing/SharingController.swift:43-58`.
13. Teamprojekte (7.9): Mitglieder nur `read`; kein feineres Modell (Gast, Nur-Status). `Sharing/EffectiveAccess.swift:23-51`.
14. "Eigene Projekte" bei "alle außer" (5.5): Teamprojekte zählen nicht. ADR 0037 (vorläufig).
15. Aufgabe verschieben bei offenen Reviews/Fragen (9.7): `open_review_or_question` ohne dokumentierten Grund. `PlanningExt/PlanningExtService.swift:187`.

## Was das Gesamtmodell heute NICHT kann

- Keine Zugriffsanfrage von Personen. Es gibt nur den Hinweis "Zugriff erlauben" für Verbindungen (ADR 0028). Fremde Projekte sind 404.
- Kein Ablaufdatum für Freigaben, keine Audit-Ereignisse der Rechteänderungen, keine Freigabelinks (BERECHTIGUNGEN.md, Lücken).
- Keine Freigabe von Kontodaten (Plätze, Kosten, Session-Status, Kanal) an Teams oder Personen.
- Keine Rollenobergrenze je Verbindung und Projekt (ADR 0028 offen).
- Keine feineren Rollen als read/comment/edit/manage (kein Gast, kein "nur Status ändern"); keine Instanzrollen; keine Untergruppen in Teams.
- Kein `canStartAgent` für Teamprojekte und keine Läufe durch Nicht-Eigentümer.
- Keine geteilten Runner oder Geräte; keine Mehrfach-Zuständigkeit (höchstens eine Person).
- Keine Einladung nicht registrierter Personen.
- Keine Vererbung von Verbindungsfreigaben auf Unterprojekte.
- Keine Selbst-Freigabe von Deploys wird geprüft (unsicher: Information `ownProposal`, keine Sperre gefunden).
- Kein MCP-Weg für Vollmacht, Webhook, Gruppen, Sammelfreigabe.
- Kein Weg, dass ein Agent den Grund einer Sperre erfährt, ohne dass die Person eingreift.
