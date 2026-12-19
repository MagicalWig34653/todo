# Status

## 19.12.2026: Kartenpflege `0C5168EA` (f-3b3e3117; nur Belege, kein Code)

- Einzug „Weitere Ansichten“ ist auf main (`92572592`, PR #218); E2E-Test `navigation.spec.ts` („same left edge“). Auf main `76a10bc1` sind CI und E2E grün.
- Lokal gegen das Image `sha-76a10bc`: `scripts/e2e-ci.sh <image> navigation:chromium` 13/13; Kante bei 390 px 16/16, bei 1280 px 424/424 (hell und dunkel). Bilder: `docs/screenshots/0c5168ea/`.
- Die 8 `ansichten-*`-Bilder hängen an Karte `0C5168EA`. Offen (Brain, ohne Todolino-Anmeldung): Kommentar mit den überholten Anhang-IDs an `2759A4CB`.
- Kein TestFlight: nur PWA, keine Änderung an einer Apple-App.

## 19.12.2026: Gespeicherte Filter um Zuständigkeit, Meilenstein, Frist (`88FBA735`, f-7a560f15)

- REST, `contracts/discovery.yaml` 1.2.0, `oauth-mcp.yaml` 1.47.0, Handbuch 1.101.0, PWA (Überblick und Suche). Kein Deploy.
- Rot vor der Umsetzung: 3 Fehler in `DiscoveryTests`/`MCPDiscoveryToolsTests`, 2 in `web/tests/overviewFilter.test.ts`. Grün: 274 betroffene Swift-Tests (3 übersprungen), `scripts/web-check.sh overview-filter` (vitest 1500, Playwright 18/18). Volle Swift-Suite und MariaDB: CI.
- Offen: Apple-Apps speichern und wenden die drei Angaben noch nicht an.

## 18.12.2026: Pflege-Karten 3CBBE25C, 05A931DF, 5D150E0E (f-b4f4e99a)

- OAuth-Aufräumfrist fest 7 Tage (`OAUTH_UNUSED_CLIENT_DAYS` entfällt); `.env.example` verlangt keinen Dateipfad mehr.
- Text kürzen mit „…“ nur noch in `String.shortened(_:singleLine:)`.
- Keine Repo-Pfade in PWA-Texten; Telefon-Warnzeile nur in der Seitenleiste, Rückfragen zeigen den Knopf nur, wenn ein Gespräch möglich ist (Bilder `docs/screenshots/5d150e0e/`). Apple-App nutzt noch die alten Wortlaute.
- 19.12. (f-da677b54): origin/main eingemischt. Rot mit altem Produktcode: `OAuthRegistrationLimitTests` 2 Fehler, `ShortenedTextTests` 1 (15 Fundstellen), `scripts/test-secrets.sh` 67/68, `web/tests/i18nNoRepoPaths.test.ts` 1. Grün: test-secrets 68/68, vitest 1500, `scripts/web-check.sh phone-entry for-you`, betroffene Swift-Tests; Gesamtsuite in der CI.

## 19.12.2026 – Gemeinsame E2E-Helfer (`86A64122`, `A413EDC9`, f-65458dd1)

- `scripts/e2e_lib.py` bündelt HTTP, Prüfungen, OAuth/PKCE, MCP-Aufrufe und Testkonten. SQLite und MariaDB legen Konto und Sitzung in einer Transaktion an. Die Skripte für Dot und Onboarding behalten ihre eigenen OAuth-Prüfschritte, weil sie den offiziellen MCP-Client bzw. die Zustimmung ohne bestehendes Projekt testen.
- `scripts/test-e2e-account-fixtures.sh` läuft im CI-Job für Deploy-Skripte. Vor der Umstellung Exit 1 mit 23 Fundstellen, danach Exit 0. Die 20 Backend-E2E-Skripte aus CI liefen lokal grün, dazu `assignment`, `usage` und `session-lifetime` gegen eine eigene MariaDB. PWA-Prüfung mit 1499 Vitest-Tests und den drei Chromium-Spezifikationen der CI grün. Die beiden lokalen SFTP-/FTPS-E2E und der Pipeline-Runner mit Testprogramm liefen ebenfalls grün.
- `A413EDC9` nutzt den in `143a745c` eingeführten Abgleich. Die Probe mit `AgentManual.version = 1.101.0` ergab 1794 Tests, 42 übersprungen und genau einen Fehler in `AgentManualTests.testEmbeddedManualIsCurrent`. Anschließend wurde die Version zurückgestellt.

## 18.12.2026: Mockup „Wer antwortet?“ und Umschalter API / Runner (Karten `C7042994`, `152C59C9`, f-6d969fbc; nur Entwurf, kein Produktcode)

- `design/ux-konzept/chat-absender/`: zwölf Tafeln (PNG) und `wer-antwortet-r3.pdf`; PWA und Apple, hell und dunkel, Handy und Rechner. Bilder und Review mit sieben Fragen an Karte `C7042994`.
- Nachbesserung nach Abnahme (18.12.): Vorhersage im Review wie im Karten-Chat (jede neue Nachricht geht wieder zuerst an die API), „Projekt-Agent“ als Absender (Frage 7), Sicht eines Kontos ohne API-Recht, Karten-Chat mit nicht erreichbarem Runner.
- Geprüft: `render.mjs` ohne Befund (Kontrast ≥ 4,5:1, nichts abgeschnitten); Tafeln und PDF angesehen. Keine Produkttests nötig.
- Offen: Linos Antworten; danach Bau in PWA und Apple-Apps.
- Für den Bau: Der Server muss je Nachricht den Absenderweg (API, Runner, Brain) und vorab den voraussichtlichen Antwortenden liefern; heute nennt `list_comments` bei Agenten `authorName` „Lino“. Dazu nötig: Agenten melden ihre Art (Brain oder Projekt-Agent), und der Karten-Chat braucht die Meldung, ob der Runner erreichbar ist.

## 18.12.2026: Datei-Kacheln einer Review am Handy knapper (Karte `5E6CA66C`, f-9e948ef1; nur PWA, kein Deploy, keine Apple-App)

- Handy: vier Kacheln samt PDF, dann „Alle n Dateien zeigen“ (Block im Beispiel mit 11 Dateien 411 statt 922 px hoch); Upload-Zeit einmal oben, wenn alle gleich; Bilder ganz. Regel: `tileSpots`, `sharedUploadTime` in `web/src/lib/attachments.ts`.
- Tests zuerst rot, dann grün: `web/tests/reviewTiles.test.ts`, Block „file tiles“ in `web/e2e/review-attachments.spec.ts`.
- Offen: nichts am Code; Auslieferung mit Linos nächstem Server-Deploy.

## 18.12.2026: Push für wartende Deploys (Karte `44C2DC50`, f-f5df1704; Server und PWA, kein Deploy, keine Apple-App)

- Nachforderung Abnahme: Der Erinnerungs-Schalter steht eingerückt unter „Zur Prüfung und Freigabe“ und sagt, dass er davon abhängt; Schaltertest jetzt in `web/e2e/deploy-reminder.spec.ts` (läuft im E2E auf main, vorher nur `mail.spec.ts` von Hand). Lino hat 2285A601 am 18.12. beantwortet: wie gebaut; Tipp → Plan ist Folgekarte `5BD05C0D`.
- Nachtrag (Antwort Brain, Frage 2285A601 von Lino beantwortet, Folgekarte 5BD05C0D): die Push-Nutzlast trägt `url` = `/project/<id>/deploy?target=<Ziel>&plan=<Plan>`; Tipp → Plan in der Apple-App ist eine Folgekarte.
- Ein angefragter Deploy geht per APNs an alle mit Projektrecht `edit` (nicht an die Person, die selbst angefragt hat); nach 4 Stunden höchstens eine Erinnerung (`deploy_reminder`, in der PWA abschaltbar). `contracts/push.yaml` 1.7.0, keine Migration.
- Tipp: Die Apple-App öffnet das Projekt (`kind: comment` ohne Karte). Den Plan selbst öffnet sie erst mit einem eigenen App-Schritt; in der PWA führt „Für dich“ → „Zum Plan“ dorthin. Web-Push gibt es nicht (ADR 0021).
- Tests: `DeployPushTests` und Schalter in `web/e2e/mail.spec.ts` zuerst rot, dann grün; `swift test` 1794 Tests (sechs Teile parallel), vitest 1492, `svelte-check` 0 Fehler, `waiting-deploys.spec.ts` 7/7 gegen echten SFTP-Server.

## 17.12.2026: Wacklige E2E `overview-filter` und `answer-no-jump` (Karten `C611B0B3`, `7C6E41EA`, f-8ac176f2; nur Doku, kein Deploy)

- `overview-filter` („Filtern lädt nichts nach“): Ursache war die Zähler-Abfrage der Seitenleiste (`scope=account…limit=1`), die ein Live-Hinweis jederzeit auslöst (CI-Lauf `49729714353`, erster Versuch). Behoben seit `5e4b58b8` (#215).
- `answer-no-jump` („Review annehmen“ springt, CI-Lauf `50092695580`, Schritt 204 px in einem Bild): ein Neuladen während des Einklappens. Behoben seit `6ca9a13b`.
- Belege (Stand `d567e6f3`): je 13 Läufe lokal grün (PWA von `d567e6f3`, Backend `sha-9407e7b`); Linux je 20 Läufe grün: CI-Lauf `50175010992` (40/40).

## 17.12.2026: Kopfzeile am Handy und linke Kante in „Für dich“ (Karten `2759A4CB`, `0C5168EA`, f-125e322f; nur PWA, kein Deploy)

- Unter 640 px zeigt die Projekt-Kopfzeile nur einen Pfeil zum übergeordneten Projekt (sobald 32 px frei sind; Nachbesserung nach rotem E2E auf main bei 360 px unter Linux), keine abgeschnittenen Namen mehr (ENTSCHEIDUNGEN.md).
- „Weitere Ansichten“ beginnt an derselben linken Kante wie „Braucht dich“.
- Tests: zwei neue Fälle in `web/e2e/navigation.spec.ts`, zuerst rot (390 px: „Meine Projekte“ abgeschnitten; Kante 26 statt 16), dann `scripts/web-check.sh navigation for-you` grün, Vitest 1487/1487.
- Nachbesserung nach Abnahme f-125e322f (18.12.): B1 „Geteilt“ per E2E (Gastkonto, 320–1280 px; mit sichtbarem Label bei 320 px gegengeprobt rot) und beschrifteten Bildern (390 px hell/dunkel, Desktop mit „Mit mir geteilt“); B2/B3 markierte Vorher/Nachher-Bilder „Weitere Ansichten“; B4 die 78 Bilder unter `1e22d7e9-nachbesserung` zurückgesetzt. Bilder: `docs/screenshots/2759a4cb-nachbesserung/`.

## 17.12.2026: E2E lösen nie mailto:/tel:/sms: aus (Karte `999CD341`, f-7e3cf45f; nur Testcode, kein Deploy)

- Fixture `web/e2e/support/systemprotokolle.ts` für jeden Browser-Kontext; 138 E2E-Dateien importieren von dort; Wächter in vitest (`docs/entscheidungen.md`).
- Tests: Wächter und Probe zuerst rot (`b7de8bbf`), dann grün; vitest 1492 Tests; `regelwerk_pruefen.py` 0 Muss.
- Voller E2E-Lauf lokal gegen `sha-6ca9a13` (131 Einträge, 176 Läufe in Chromium/Firefox/WebKit) und `deploy-variant-a-e2e.sh` grün; `deploy-private` auf Apple Silicon nur mit `atmoz/sftp:latest` (das `alpine`-Abbild hat kein arm64 und sein sshd stirbt emuliert).

## 17.12.2026: Telefon – fehlgeschlagene Kostenbuchung im Log (Karte `46BB1215`, f-54051a7b; nur Server, kein Deploy)

- `RealtimeConversation` verschluckte den Fehler von `SpeechService.book` (`try?`); jetzt Warnung `realtime: cost not booked` mit Betrag, Gespräch und Fehlertyp. Die Antwort läuft weiter. Keine Vertrags- oder Migrationsfolge.
- Tests: `RealtimeProxyTests.testAFailedCostBookingIsLoggedAndTheAnswerGoesOn` zuerst rot, dann grün; `RealtimeProxyTests`, `RealtimeSmokeTests`, `VoiceSpeechTests`: 54 Tests, 0 Fehler (1 übersprungen).

## 17.12.2026: Kontosperre gilt auch an den Agenten-Runner-Routen (Karte `0549D080`, f-3662f547; nur Server, kein Deploy)

- Fehler: `AgentController.device` prüfte die Kontosperre nicht; ein gesperrtes Konto mit nicht widerrufenem Gerät bekam bei `GET /v1/runner/jobs` 200.
- `AgentController` und `PUT /v1/system-status` nutzen jetzt `RunnerDevice.authenticated`; es gibt keine zweite Geräteprüfung mehr. Keine Vertrags- oder Migrationsfolge.
- Reichweite: Die Sperre über die Oberfläche widerruft die Geräte ohnehin; betroffen war nur der Zustand „gesperrt, Gerät nicht widerrufen“.
- CI: erster Lauf rot in `overview-now-e2e`, weil `6F74579B` dem Block `now` das Feld `deploys` gab (dessen Läufe waren abgebrochen); Erwartung im Skript nachgezogen.
- Tests: `AgentTests.testRunnerOfLockedAccountIsRejected` zuerst rot (200 statt 401), dann grün; `SystemStatusTests.testDeviceOfLockedAccountIsRejected` hält das bisherige Verhalten fest. Volle Suite 1784 Tests, 0 Fehler (42 übersprungen). E2E: neuer Schritt in `scripts/pipeline-e2e.py` (mit altem Binary rot), dazu `pipeline-runner`, `voice-jobs`, `voice-brain` grün.

## 17.12.2026: Wartende Deploys sichtbar (Karte `6F74579B`, f-e2a81ec2; Server + PWA + Verträge, kein Deploy)

- Wartend = angefragter, nicht abgelaufener Deploy-Plan; sichtbar für alle mit Deploy-Recht. Block oben in „Für dich“, „Überblick“ und „Jetzt“, Zähler in Seitenleiste, Tableiste und Projektzeile, Link direkt zum Plan.
- Bestätigen (Prod mit zweiter Rückfrage, Knopf 800 ms gesperrt gegen Doppelklick) und Ablehnen (Grund wird Kommentar an die Karte) laufen über die vorhandenen `approve`/`reject`-Wege. Gesperrte Pläne nur ablehnen oder im Plan prüfen.
- Server additiv: `summary.waitingDeploys`, MCP `list_for_me.deploys` und `get_overview_now` `now.deploys` (nur mit `projects:read`); Verträge und Handbuch nachgezogen.
- Nebenbei: `scripts/fake-github-hub.py` schlägt den Rechnernamen nicht mehr nach (auf dem Mac 35 s bis zum Lauschen, `deploy-targets.spec` hing).
- Prüfung: zuerst rot (Swift 4 Tests/8 Fehler, Vitest fehlendes Modul), danach volle Swift-Suite exit 0, `npx vitest run` 1487/1487, `npm run check` 0 Fehler, `E2E_SPEC=e2e/waiting-deploys.spec.ts scripts/deploy-pwa-e2e.sh` 4/4 und `deploy-targets.spec.ts` 13/13 gegen echten SFTP-Server.
- Nachtrag Selbstabnahme (`938895b8`): Tastaturfokus bleibt beim Schrittwechsel in der Karte, 320 px ohne Querscrollen; neue `toBeFocused`-Prüfungen zuerst rot, dann E2E 4/4, Vitest 1487/1487, `npm run check` 0 Fehler.
- CI-Nachlauf: `overview-now-e2e.py` erwartete die Zähler ohne `deploys` (rot auf `9da817fe`); angepasst (`d5ef74d3`). `scripts/realtime-mock.py` schlägt den Rechnernamen nicht mehr nach (`phone-call`/`phone-entry` lokal rot). Danach alle Backend-E2E-Skripte der CI (20) und alle 134 Browser-Specs lokal grün.
- Grenzen: Die CI überspringt die neue Spec (kein SFTP-Container). Der Fall „Antwort beim Bestätigen verloren“ ist nur per Vitest belegt.
- Offen: Push/Erinnerung (`44C2DC50`), iOS (`92516C58`), Server-Deploy bei Lino. Bilder: `~/Development/orchestrator/runtime/nachweise/todolino-wartende-deploys/`; Zustände „leer“ und „ohne Recht“ (`waiting-deploys.spec.ts` 6/6) unter `…/todolino-wartende-deploys-leer/`.
- Abnahme „Needs changes“ abgearbeitet (nur PWA): Fehlertext ohne Schrittnamen mit Weg zum neuen Plan, Karte am Eintrag, „ohne Recht“ als Bildpaar, kürzere Einträge (bei 390 px bleibt der Inhalt darunter sichtbar), Satz und Link am gesperrten Plan, kein gelber Rahmen bei gewöhnlichen Test-Deploys. Neue Prüfungen zuerst rot; `waiting-deploys.spec.ts` 7/7 gegen echten SFTP-Server, Vitest 1490/1490, `npm run check` 0 Fehler, `deploy-targets.spec.ts` 13/13 (dort eine alte Zeitfalle behoben: der Zähler steht im Namen des Projekt-Knopfs), alle 134 Browser-Specs lokal grün. Auf Apple Silicon braucht der Lauf `E2E_SFTP_IMAGE=atmoz/sftp:latest`.
- E2E auf `fd096dd2` rot in `answer-no-jump` („Review annehmen“: Karte springt). Ursache lag schon vorher in `ForYouView`: ein Neuladen während des Einklappens entfernte die entschiedene Karte in einem Bild (lokal ohne unsere Änderung 10 von 15 Läufen rot). Fix: das Neuladen wartet auf `settle.collapsed()` (höchstens 0,4 s). Neuer Test hält die Liste gezielt zurück (rot 3/3, grün), danach 12 Läufe ohne Sprung. Überblick und Jetzt sind nicht geprüft.

## 17.12.2026: Entflechten und Aufräumen (Karten `7BA813D1` und `6F5DEB65`, f-b947a81f; kein Deploy)

- Je eine Funktion statt zwei Kopien: `RunnerDevice.authenticated` (Stimme, Assistenten-Chat), `validAPIBaseURL` (Anthropic, GitHub-App), `Project.subtree` (Aktionsanfragen, MCP-Freigaben). Verhalten unverändert.
- Neue Tests: gesperrtes Gerät an Stimme (`VoiceJobTests`) und Chat (`AssistantChatTests`; belegt rot, sobald die Sperre aus der gemeinsamen Funktion fällt), `SharedHelperTests` für Adresse und Teilbaum.
- Wächter `scripts/test-e2e-registered.sh` prüft auch `scripts/test-*.sh`: zuerst rot (Exit 1, vier Skripte ohne Workflow), dann grün. `test-placement.sh` und `test-image-smoke.sh` stehen in `ci.yml` (Job „Deploy scripts“), `test-deploy-servers.sh` und `test-mariadb.sh` mit Grund auf der Ausnahmeliste.
- Gelöscht: `setup_repositories.py`, `web/screenshots/capture.mjs` (nicht reparierbar ohne frischen Stack; Begründung im ADR vom 17.12.). Verweis in `docs/BERECHTIGUNGEN.md` angepasst.
- Stand: `80d29d24` auf `main`; volle Suite lokal 1782 Tests, 0 Fehler (42 übersprungen); CI `50033921523`, Docker publish `50033921509` und E2E `50039614384` grün.
- Offen, nicht angefasst: `AgentController.device` prüft die Kontosperre nicht (anderes Verhalten, eigene Entscheidung nötig).

## 17.12.2026: Telefon, Gespräch endet an der Grenze auch nach unterbrochenem Limit-Satz (Karte `CDC7222D`, f-283cab2a; nur Server, kein Deploy)

- Fehler: Dazwischenreden, ein Knopf oder „Stopp“ während des Limit-Satzes rief `cancelAnswer`, das `speaking` leerte; das `response.done` hatte keinen Zweck „Limit“ mehr, `limitHandled` war schon gesetzt, das Gespräch lief über der Grenze weiter.
- Fix (`RealtimeProxy.cancelAnswer`): Wird der Limit-Satz abgebrochen, beendet `cancelAnswer` das Gespräch selbst (Z8, Grund „grenze“, Status „Monatslimit … Weiter mit Text.“). Aufrufer prüfen danach `ended` (Dazwischenreden, Knöpfe, Stopp-Wort, Klasse C, Netzverlust); ein Knopf tut im Limit-Satz nichts.
- Tests: rot zuerst (3 neue Tests in `RealtimeProxyTests`: Dazwischenreden, Knopf, Stopp-Wort; Zustand blieb Z2, kein „ended“), dann grün.
- Offen, nicht geprüft und nicht angefasst: Der Auflege-Satz (`hangUp`, Stille oder Höchstdauer) wird bei Abbruch durch Knopf oder Dazwischenreden vermutlich genauso verworfen.

## 17.12.2026: Vollmacht: eigener Schalter „Löschanträge“, Standard aus (Karte `0843D13A`, f-95f70950; nur PWA und Server, kein Deploy)

- Stand vor der Arbeit gegen `origin/main` geprüft: Server (`MandatedDeletionService`), MCP-Werkzeuge und Handbuch 1.90.0 waren schon da; es fehlte der Schalter.
- Neu: Spalte `brain_mandates.allow_deletions` (Standard aus, auch bestehende Vollmachten; Migration `AddBrainMandateAllowDeletions`), `allowDeletionRequests` am DTO und bei `PUT /v1/settings/brain-mandate` (fehlt es, bleibt der Wert; nur Sitzung). `list_deletion_requests` und `decide_deletion_requests` antworten ohne Schalter mit 403 `deletion_requests_not_allowed` und ändern nichts (geprüft unter derselben Sperre wie die Vollmacht). Jede Änderung steht im Protokoll (`mandate.deletions_allowed|blocked`). Neuanmeldung mit Übernahme behält den Schalter.
- PWA: Schalter „Löschanträge“ unter „Neue Projekte automatisch aufnehmen“ je aktiver Vollmacht, speichert sofort, Hilfetext je Zustand, Screenreader-Name „Löschanträge für „{Verbindung}““, per Leertaste bedienbar.
- Verträge: `connections.yaml` 1.15.0, `oauth-mcp.yaml` 1.45.0, Handbuch 1.99.0; ADR 0032 Nachtrag 17.12. und `docs/entscheidungen.md`.
- **Folge für Lino:** Die Karte sagte „Vorgabe an“, der Auftrag „Standard aus“; umgesetzt ist aus. Eine schon erteilte Vollmacht entscheidet erst wieder Löschanträge, wenn der Schalter einmal eingeschaltet ist (Einstellungen › Agenten-Zugriff › Verbindungen & Vollmacht).
- Tests: rot zuerst (SQLite: `DeletionBundleMandateTests` 3 von 4 neuen Tests rot; Vitest 3 rot; E2E `brain-mandate-deletions` gegen die PWA von `origin/main` rot im Schritt (a)), dann grün: SQLite 118 Tests (Filter BrainMandate|DeletionBundle|OAuthTakeover|AgentManual|CommandCenterTests|ConnectionProjectsByMandate|ProjectGroupSecurity) 0 Fehler; MariaDB 12.3 (`TODO_TEST_DB`, `--no-parallel`, Wegwerf-DB) 68 Tests 0 Fehler; volle Suite SQLite parallel 1774 Tests, nur die zwei an `oauth-mcp` 1.44.0 festgenagelten Vertragstests rot (auf 1.45.0 angepasst, grün); vitest 1473; `svelte-check` 0 Fehler; E2E `brain-mandate-deletions` 4/4, `brain-mandate` 10/10, `brain-mandate-auto` 5/5, `mandate-relogin` 7/7 (Chromium).
- Bilder: `docs/screenshots/vollmacht-loeschantraege/` (390 und 1280 px, hell und dunkel, Schalter aus und an).

## 16.12.2026: Neuer Upload-Plan ersetzt ältere geplante (Karte `378144D4`, f-a4f85327; kein Deploy)

- Schon das Planen (PWA, `plan_deploy`, `plan_deploy_rollback`) setzt ältere nur geplante Pläne desselben Ziels auf `superseded` mit `supersededBy`; beantragte bleiben bis zum nächsten Beantragen (Brain, Variante B, `docs/entscheidungen.md`).
- `deploy_plan_limit` entfällt (höchstens ein geplanter und ein beantragter Plan je Ziel). `contracts/deploy.yaml` 1.22.0, `oauth-mcp.yaml` 1.44.0, Handbuch 1.98.0; keine Migration.
- Gemergt als `df1e50ec` (#210), CI auf `main` grün. E2E: der Deploy-Schritt wurde in der CI wegen roter Fremd-Specs übersprungen, lokal grün (siehe ARBEITSPLAN).

## 16.12.2026: Telefon, eine Stelle bricht die laufende Antwort ab (Karte `BE3D7421`, f-1b4cd7b7; nur Server, kein Deploy)

- Befund nachgestellt: „Weiter“ während einer Antwort nach einem Werkzeugaufruf ergab zwei `response.create`; nach dem Dazwischenreden kam eines zu viel.
- `RealtimeProxy.cancelAnswer` ist die eine Stelle für `response.cancel` (Knöpfe, Dazwischenreden, „Stopp“, abgelehnte Aktion, Verbindungsabbruch). Kein Vertrags- oder Schemawechsel.
- Ein Werkzeug, das beim Abbruch noch läuft, liefert sein Ergebnis an OpenAI, fordert aber keine Antwort mehr an; die Knöpfe brechen auch ab, wenn gerade nichts gesprochen wird (Funde des Gegenlesens).
- Belege: drei Proxy-Tests und ein E2E über echte Sockets vorher rot, danach `RealtimeProxyTests` 36/36, volle Suite (`swift test --parallel`, SQLite) 1770 ohne Fehlschlag.
- CI: Das Backend-Image kommt jetzt über `mirror.gcr.io` (gleicher Digest); der Docker-Hub-Login der GitHub-Runner schlug am 16.12. ab 21:21 bei jedem Pull fehl. `Docker publish` (Dockerfile) zieht weiter von Docker Hub.
- Offen (schon vorher so): Dazwischenreden oder ein Knopf während des gesprochenen Limit-Satzes beendet das Gespräch nicht an der Grenze.

## 16.12.2026: Fünf Listen-Verbesserungen in der PWA (Karte `1409132C`, f-aa9229ec; kein Deploy)

- Status am Handy unter, am Computer direkt hinter dem Titel; Hinweis auf den Eingang im leeren „Heute“; „Aufgaben“ in der Projektspalte; aktiver Menüpunkt im Dunkeln kräftiger.
- Belege: `web/e2e/list-polish.spec.ts` vorher rot (alle fünf), danach 7/7 grün.

## 16.12.2026: PWA, Rückfrage-Karte und Anmelden in klaren Worten (Karte `5F92BD16`, f-1c809bb0; kein Deploy)

- Antwortknöpfe mindestens 48 px hoch und über die Breite; „Für dich“ höchstens 720 px; Statuszeile „Gerade arbeitet kein Agent · 1 Frage wartet auf dich“; „Nur an mich / Ganzes Team“, „Jemand anderem geben“.
- Anmelden: Erklärzeile, größerer Passkey-Knopf, „Mit Wiederherstellungscode anmelden“; auch Server-Texte sagen „Wiederherstellungscode“ (`docs/ENTSCHEIDUNGEN.md`).
- Belege: `web/e2e/pwa-verstaendlich.spec.ts` gegen den alten Stand rot, jetzt 6 grün; vitest 1463; betroffene E2E grün (bei 200 % Schrift fand `question-overflow` den zu breiten Weitergabe-Knopf, behoben).
- Nachforderung der Abnahme: Läuft etwas, sagt die Statuszeile „Gerade arbeitet ein Agent“ / „Gerade arbeiten Agenten“ (vorher „n laufen gerade“); gemischtes Warten nennt jede Art („1 Frage und 2 Reviews warten auf dich“). E2E mit laufender Sitzung und wartender Frage.
- Runde 2 der Abnahme (Befund 1): Die Zeile sagte „Agent“, auch wenn eine Person eine Karte übernommen hatte. Der Server teilt `now.counts.running` jetzt in `runningPeople` und `runningAgents` (Vertrag `session-status.yaml` 1.6.0, additiv); die Zeile sagt „Gerade arbeitet eine Person“ / „arbeiten Personen“ / „arbeiten Agenten und Personen“. Eine laufende Karte ohne Übernahme oder ein Server ohne die Zähler bleibt neutral („Gerade arbeitet jemand“ / „arbeiten mehrere“), nie „Agent“.
- Offen: Die Apple-App sagt noch „Für mich“ und „Weitergeben“.

## 16.12.2026: Nachtruhe für Anrufe je Konto, Server und PWA (Karte `A9A5A6F2`, f-4cfe5e97; kein Deploy)

- `GET`/`PUT /v1/me/call-settings` (`contracts/calls.yaml` 1.3.0), nur Personensitzung, kein MCP-Werkzeug; Standard 22:00 bis 07:00 Berlin; additive Tabelle `call_settings` (Migration nötig). Gilt für `start_call` über REST und MCP.
- PWA: Einstellungen → Konto → Daten & Datenschutz, Panel „Nachtruhe für Anrufe“ unter den Sprachnachrichten.
- Entschieden (Lino 16.12.): nur Web, keine Einstellung in der iPhone-App.
- Beleg: PR #205 als `600b6c23` auf `main`; CI (Lauf 49832948785) und E2E (Lauf 49843393530, `call-quiet-hours` in Chromium 9/9) grün. MariaDB nicht eigens geprüft.

## 16.12.2026: E2E auf main, Wettlauf in `deploy-variant-a` behoben (Karte `12180897`; nur Test)

- `page.unroute` lief, während der Handler noch in `route.fetch()` steckte; das späte `fulfill` warf „Route is already handled“. Jetzt `page.unrouteAll({ behavior: 'wait' })`.
- Beleg: Wettlauf erzwungen rot (gleiche Meldung wie in den Läufen 49743463792 und 49762177143). Lokal mit gebauter PWA meist grün; gelegentlich meldet der emulierte SFTP-Testserver beim „Neu vorschlagen“ `deploy_unreachable` (nur lokal gesehen).

## 16.12.2026: Telefon, kein Klingeln ohne mögliches Gespräch (Karte `08E93117`, f-e5499c7a; PR #202, `d0e7c4e0`; kein Deploy)

- `start_call` und `POST /v1/calls` antworten `409 voice_unavailable` ohne Anruf und Push, wenn der Gesprächsstart scheitern würde (Recht, OpenAI-Schlüssel, Monatslimit): `ConversationService.requireAvailable`. Verträge `calls.yaml` 1.2.0, `oauth-mcp.yaml` 1.42.0, Handbuch 1.96.0.
- Belege: REST- und MCP-Test vorher rot, danach grün; `phone-entry` lokal 10/10; PR-CI grün.

## 16.12.2026: Telefon, Anruf an das Gespräch gebunden (Karte `77FD6EFF`, f-4f9ecc77; nur Server, kein Deploy)

- `POST /v1/voice/conversations` nimmt `callID` (`contracts/voice.yaml` 1.9.0, Migration `AddVoiceConversationCall`); die Stimme kennt den Anrufgrund, außer er nennt Kubus oder ein lokal-only-Projekt (`docs/entscheidungen.md`).
- Belege: `VoiceCallBindingTests` vorher 7 Fehlschläge, danach grün; `phone-entry` (neuer Fall mit OpenAI-Ersatz, nachts wegen der Ruhezeit übersprungen) und `phone-call` lokal grün.
- Offen: Die Apps müssen die `callID` nach „Annehmen“ mitgeben (Teil der Gesamtkarte `18C85554`); die PWA tut es nicht.

## 16.12.2026: Doku zu Chat und Assistent (Karte `870093AB`, f-1fce4058; nur Doku, kein Deploy)

- Neues Kapitel „Chat und Assistent“ in `docs/BERECHTIGUNGEN.md`, Abschnitt „Kartentexte gehen an Anthropic“ in `docs/PWA-DATENSCHUTZ.md`, jede Aussage am Code geprüft (Runner-Schalter in `todo-apple`).
- Abweichung von Konzept §10.8: „Konto sperren und anonymisieren“ löscht Assistenten-Gespräche nicht (`AccountLock.wipe`); nur das Löschen des Kontos. So dokumentiert, Code unverändert.
- Gespeicherte Antworten bleiben nach Rechteentzug im Gespräch und gehen bei Folgefragen als Verlauf mit. So dokumentiert, Code unverändert.

## 16.12.2026: Telefon, nach dem Dazwischenreden nur das Gehörte (Karte `A7BD2F61`, f-f181c2b9; PR #196, `574c63c5`, CI auf `main` grün; kein Deploy)

- `RealtimeProxy.dropVoice`: Überall, wo das Telefon die Wiedergabe verwirft (Dazwischenreden auch in Z2, Knöpfe, „Stopp“, Klasse C), geht an OpenAI `conversation.item.truncate` mit der ungefähr gehörten Länge je noch nicht zu Ende gehörter Antwort. Späte Tonstücke der gekürzten Antwort gehen nicht mehr ans Telefon. Kein Vertragswechsel.
- Belege: `swift test --filter RealtimeProxyTests` vorher 6 Tests rot, danach 32/32, volle Suite (`swift test --parallel`) grün; `phone-call` (OpenAI-Ersatz) vorher rot am neuen Schritt, danach 17/17.
- Lokal am Mac hängt `getUserMedia` im Playwright-Chromium 158 auch mit Test-Mikrofon („Verbinde …“): E2E lokal mit erzeugtem Ton statt Mikrofon gelaufen (nicht committet), CI nutzt das Test-Mikrofon.
- Offen: gegen den echten OpenAI-Dienst und am echten Gerät nicht gehört.

## 16.12.2026: Telefon, Realtime-Werte im Swarm (Karte `A7C6AAEB`, f-11a7bae5; kein Deploy)

- Auf `main` (PR #206, `37607daf`): CI auf PR und `main` grün, Docker publish grün; E2E auf `main` lief bei Redaktionsschluss noch.
- `stack.openai.yaml` reicht alle acht `TODO_REALTIME_*`-Werte durch; `settings.sh` kennt sie (`config-extra.tsv`), `.env.example` und `docs/KONFIGURATION.md` beschreiben sie. Leer: Standardwerte des Servers.
- Sie bleiben Umgebung; die PWA-Stimme (#195) gilt nur fürs Vorlesen, die Stimme am Telefon ist `TODO_REALTIME_VOICE`.
- Tests: `SettingsRegistryTSVTests.testOpenAIOverlayPassesEveryRealtimeVariable` zuerst rot (8 Fehler), dann grün; `docker stack config` zeigt die gesetzten Werte im Backend.

## 16.12.2026: Monatslimit der OpenAI-Stimme in Euro (Karte `1D81916E`, Nachforderung f-208958ab; kein Deploy)

- Auf `main` (PR #198, `a2d66435`): CI und Docker publish grün; E2E im zweiten Versuch grün (erster Versuch: `overview-filter` wacklig, Karte `C611B0B3`).
- Nachzug PR #201 (`bdd6b792`, geleertes Zahlenfeld): CI grün; E2E erst rot durch fremde Wackler, nach PR #204 (`39733f17`) alles grün.
- Verwaltung › Server › OpenAI-Stimme: „Monatslimit je Person (Euro)“, Eingabe „5“ oder „12,50“. `TODO_TTS_MONTHLY_LIMIT_CENTS`, API und Datenbank bleiben in Cent, bestehende Werte gelten unverändert. Deploy-Assistent zeigt „Cent“.
- Bei einer Fehleingabe (z. B. „fünf“) oder einem geleerten Zahlenfeld ist „Speichern“ deaktiviert; vorher meldete der Knopf „Gespeichert.“, ohne zu speichern (gilt für alle Zahlenfelder der Server-Einstellungen).
- `phone-call` ist mit dem Headless-Chromium dieses Macs rot („Verbinde …“), auch mit unveränderter PWA von `main`; mit Browser im Linux-Playwright-Container 17/17 grün.
- Telefon-Texte sagen ebenfalls „Monatslimit“. Bei gesperrtem Modell oder gesperrter Stimme rät die Fehlermeldung nur noch zu dem, was änderbar ist.
- Tests zuerst rot: 4 Unit-Tests, Playwright `voice-settings`, 2 `VoiceSettingsTests`, 1 `SettingsRegistryTSVTests`.

## 16.12.2026: OpenAI-Stimme in der PWA einstellen (Karte `1D81916E`, f-208958ab; kein Deploy)

- Verwaltung › Server › OpenAI-Stimme: Monatsgrenze je Person, Modell, Stimme; gesetzte Umgebungsvariable sperrt das Feld; ohne Server-Schlüssel steht ein Hinweis auf der Seite. Wirkt sofort.
- `OAUTH_UNUSED_CLIENT_DAYS` in `docs/KONFIGURATION.md` beschrieben.
- Tests: `web/e2e/voice-settings.spec.ts` (zuerst rot: Seite fehlte), `VoiceSettingsTests` (5, zuerst rot).
- Offen: Realtime-Modell und -Stimme der Telefon-Gespräche bleiben Umgebung.

## Geschlossene Server-PRs sperren den Upload nicht mehr still (15.12.2026, Karte DE32C0E7)

- Ursache: Lese-Token ohne `pull_requests: read`, jeder geholte PR galt für immer als offen.
- Übernommen: Datei ist frei, Plan und Vergleich nennen „Übernommen in #N“. Geschlossen ohne Übernahme: Sperre mit Hinweis. Offen: sperrt weiter, auch bei CRLF.
- Nur Server und PWA; wirkt erst nach Server-Deploy (Lino). Die Mac-/iPhone-App zeigt die neuen Hinweise nicht an.

## 15.12.2026: Lease der Hintergrund-Worker nur einmal (Karte `B0DC63E7`, f-a3a0f2fe; PR #194, `ca7a68b4`; CI, E2E, Docker publish grün; kein Deploy)

- `Maintenance/MaintenanceLease` ersetzt die vier Kopien von `acquire`/`renew`/`finish`/`databaseNow` (Webhook, Mail, Push, Cleanup). Verhalten unverändert, keine Migration, keine UI.
- Tests: `MaintenanceLeaseTests` (vier Worker, zwei Replikas) auf dem alten Code grün, `MaintenanceLeaseTypeTests` vorher rot (Typ fehlte).
- Voll auf SQLite: 1735 Tests, 1 Fehlschlag unter Last (`DeployTargetTests.testALongRunKeepsItsLease`, eigene Deploy-Lease), einzeln grün. MariaDB: alle Klassen, die Worker oder Lease berühren, 431 Tests, 0 Fehlschläge, 11 übersprungen; voller MariaDB-Lauf nicht ausgeführt (Laufzeit ca. 1,5 h unter Last).

## 15.12.2026: Validierung wieder grün, Testfehler in `ChatAssistantTests` (Karte `C3F47D8E`, f-2b601314; kein Deploy)

- Ursache: `testLinksAndPathsAreRemovedWholeFromTheProjectStatus` legte einen Kartentitel mit 285 Zeichen an, die Spalte fasst 255. SQLite (GitHub-CI) nimmt das an, MariaDB (`tools/validiere.py`) nicht („Data too long for column 'title'“). Kein Fehler im Produktcode.
- Fix 2ad2f99e: Titel gekürzt (alle Prüfwörter bleiben), der Test prüft die Länge selbst (unter SQLite rot bei 285, dann grün; unter MariaDB vorher rot, dann grün).
- Nachweise auf 2ad2f99e: GitHub CI, Pages, Docker publish, E2E grün; Validierung auf MariaDB 1729 Tests, 0 Fehlschläge, 21 übersprungen.

## 15.12.2026: Review-Varianten auch in der Apple-App (Karte `BE8064D1`, f-0e9a44c1; Branch `k4/review-varianten`, Apple `k4/review-pdf`; kein Deploy)

- Befund: Server und PWA standen seit 05.12. auf main; die Apple-App fehlte. Dort jetzt PDF-Kachel, „Ältere Anhänge (n)“, „Überholt (n)“, gleiche Dateien einmal (Entscheidung in `docs/ENTSCHEIDUNGEN.md`).
- Tests: Apple E2E `ReviewFilesServerE2E` gegen das lokale Backend (rot vorher, 2/2 grün), `AttachmentViewerUITests` 12/12, `swift test` TodoCore 852 (51 übersprungen) ohne Fehler; PWA `review-variant-pdf` 4/4 mit neuen Bildern 390/1280 hell/dunkel (`docs/screenshots/be8064d1/`), Server `ReviewSupersedeTests` 3/3.
- Offen: Mac-Unit-Tests der App starten lokal nicht (Testläufer verbindet sich nicht, zweimal; Build und build-for-testing grün). `ReviewVariantsServerE2E` scheitert auch ohne diese Änderung an der Rückgängig-Leiste (eigene Karte nötig).

## 15.12.2026: Mitteilungen je Projekt, „Erneut versuchen“ erreicht Kopf und Liste (Karte `B46A342F`, f-039cab3f, Abnahme-Befund 1)

- Der Knopf „Erneut versuchen“ las nur für den Dialog. Jetzt meldet das Lesen selbst (`load()` in `ProjectNotifyPicker.svelte`) jeden Stand an Kopf und Liste.
- Test: `project-notify` neu „finding 1“, rot auf 08e07e57 (Knopf „Stumm“ statt „Alles“), dann grün.

## 15.12.2026: Mitteilungen je Projekt, Stand nach Funkloch und zweitem Gerät (Karte `B46A342F`, f-039cab3f, Befund N2)

- Was der Dialog liest, steht auch im Knopf und in der Liste; Knopf, offener Dialog und Liste lesen beim Zurückkehren in den Tab neu (ADR 0053 Nachtrag 3). Nur Web; die Apple-App hat diese Wahl nicht, daher kein TestFlight-Build.
- Tests: `web/e2e/project-notify.spec.ts` neu „case A“ (Funkloch) und „case B“ (zweites Gerät), beide zuerst rot (Knopf „Stumm“ statt „Nur was mich betrifft“), danach Spec 12/12, vitest 1453, svelte-check 0 Fehler.
- Offen: kein Deploy.

## 14.12.2026: Mitteilungen je Projekt, Fehlerstand an Kopf und Liste (Karte `A2D9D40E`, f-f50f6e7e Runde 3, Befund N1)

- N1: Nach einem gescheiterten Speichern las der Dialog zwar den Serverstand, gab ihn aber nicht an den Chip im Projektkopf und die Marke in der Einstellungsliste weiter (`ProjectNotifyPicker.svelte`, Zweig `errored`). Jetzt meldet der Dialog den gelesenen Stand wie bei einem Erfolg (`announce`: `onchange` + `NOTIFY_CHANGED`), nur ohne „Gespeichert.“. Kann der Stand nicht gelesen werden, bleibt die Anzeige unverändert.
- Tests: `web/e2e/project-notify.spec.ts` neu je Fall (Antwort verloren: Kopf; zweiter von zwei Tipps scheitert: Marke der Liste), beide zuerst rot auf dem alten Picker (Kopf „Stumm“ statt „Nur was mich betrifft“; Marke „Stumm“ statt „Alles“), danach `project-notify` 10/10, `project-chat` 14/14, `cold-start-requests`, `overview-filter`, `notice-stability`, `live-refresh`, `sidebar-attention` grün, vitest 1453, svelte-check 0 Fehler. Bilder `docs/screenshots/mitteilungen-projekt-a2d9d40e/8a-*`, `8b-*` (390/1280, hell/dunkel).
- Offen: nichts zu N1; kein Deploy. Nächster Schritt: CI und E2E auf main nach dem Merge prüfen.

## Checkpoint 14.12.2026 – Eine Zählregel für offene Fragen/Reviews (`8250F06C`, f-a39097b3)
- Server: `CommandCenterService.build` zählt alle offenen Fragen/Reviews; `done` zieht offene Fragen zurück (`withdrawOpenQuestions`), Review-Rückgängig öffnet sie wieder. PWA: Tab-Zahl = `summary`, Frage-/Review-Liste ohne Ansichtsfilter. Apple: keine Änderung nötig (nimmt `summary`, Liste ungefiltert).
- Tests: `FinishedCardRequestsTests`, `web/e2e/open-counts.spec.ts` (Alterung nur mit `E2E_SQLITE`, setzt `scripts/web-check.sh`; in CI ungealtert).
- Offen: Liste der Altfälle (offene Fragen an erledigten Karten) an die Karte; kein Deploy.

## 14.12.2026: Mitteilungen je Projekt, Lesen im Hintergrund (Karte `A2D9D40E`, `overview-filter` auf main noch rot)

- E2E auf main (33440486, #175) war in `overview-filter` weiter rot (Anfrage `command-center` im Filterfenster), `notice-stability` grün. Der Wartende auf `deferredDone` hielt zwar nicht mehr den Start der anderen auf, aber die Anfrage selbst zählte als offen (`pending`) und verschob den Live-Abgleich. Jetzt liest der Chip als Hintergrundlesen (`api.projectNotify(id, { background: true })`, zählt nicht als offen); die Änderung an `workspace.svelte.ts` aus #175 ist zurückgenommen.
- Tests: vitest `api.test.ts` neu („a background read does not hold up whenQuiet…“, ohne die Änderung rot: 559 ms statt unter 200 ms), vitest 1452+1, svelte-check 0 Fehler; E2E lokal `overview-filter`, `notice-stability`, `cold-start-requests`, `project-notify` 8/8, `project-chat` 14/14, `live-refresh`, `sidebar-attention`, `board-single-fetch` grün. Der CI-Fehler ließ sich lokal auch unter CPU-Last nicht nachstellen (nur auf dem Stand von #174); Beleg ist der CI-Lauf auf main.

## 14.12.2026: Mitteilungen je Projekt, Lesen nach den aufgeschobenen Lesezugriffen (Karte `A2D9D40E`, E2E auf main wieder rot)

- Nach dem Kaltstart-Fix (#174) war E2E auf main (15497eb6) rot in `overview-filter` (Anfrage `command-center` im Filterfenster) und `notice-stability` (Labelkatalog): die Wahl-Anfrage des Chips verschob als zusätzlicher Wartender auf `api.whenQuiet()` den Start der übrigen aufgeschobenen Lesezugriffe. Jetzt wartet der Chip auf `workspace.deferredDone()` (neu: Versprechen von `loadDeferred`), liest also erst danach.
- Tests lokal: `overview-filter` auf dem alten Stand rot (1 Fehler), danach grün; `notice-stability`, `cold-start-requests`, `project-notify` 8/8, `project-chat` 14/14 und 14 weitere zeit-/anfragenabhängige Specs grün, vitest 1452, svelte-check 0 Fehler. Lehre: eine neue Anfrage im Projektkopf immer mit den Specs für Anfragezahl und Zeitfenster prüfen (`cold-start-requests`, `overview-filter`, `notice-stability`, `live-refresh`), nicht nur mit den eigenen.

## 14.12.2026: Mitteilungen je Projekt, Kaltstart-Budget (Karte `A2D9D40E`, E2E auf main rot)

- Der Chip „Mitteilungen“ im Projektkopf las `/v1/projects/{id}/notifications` vor dem ersten Inhalt: E2E `cold-start-requests` auf main (5e89e2cc) rot, 11 statt höchstens 10 Anfragen. Jetzt liest er nach `api.whenQuiet()` (wie Teams und Labels); das Spec prüft zusätzlich, dass die Wahl nicht vor dem ersten Inhalt, aber danach geladen wird.
- Tests: `cold-start-requests` zuerst rot (2 Fehler, 11 Anfragen), danach 3/3; `project-notify` 8/8, `project-chat` 14/14, vitest 1452, svelte-check 0 Fehler. Lehre: bei Änderungen am Projektkopf auch die Kaltstart-Spezifikation laufen lassen.

## 14.12.2026: Mitteilungen je Projekt, Nachforderung der Abnahme (Karte `A2D9D40E`, f-f50f6e7e Runde 2)

- Befunde B1 bis B11 einzeln abgearbeitet (ADR 0053 Nachtrag 1): B1 Taps beim Speichern gehen nicht mehr verloren (Warteschlange, Anzeige folgt sofort); B2 Einstellungsliste lädt nach jeder Änderung neu; B3 alter Chat-Schalter hebt Stumm und „Nur was mich betrifft“ nicht auf, „Alles“ wird „Angepasst“ mit allem an; B4 Migration gibt Unterprojekten ohne Wahl ihre alten Werte als eigene Zeile; B5 nach Speicherfehler zeigt der Dialog den Stand des Servers; B6 doppelter Auswahlblock im Chat-Reiter entfernt; B7 Bilder mit „Hier prüfen“, „Angepasst“ auch am Handy, Chat-Reiter, Liste nach Änderung am Eltern, Speicherfehler; B8 Knopf „Eigene Wahl entfernen“; B9 Stumm-Chip mit `warning-ink` (Kontrast); B10 „Gespeichert.“ sichtbar; B11 ADR-Verweis 0053.
- Tests: `ProjectNotifyTests` 13/13 (die zwei neuen zuerst rot: 9 Fehler auf dem alten Stand), E2E `project-notify` 8/8 (der Test zu B1 zuerst rot auf dem alten Picker) und `project-chat` 14/14, vitest 1452, svelte-check 0 Fehler.

## 14.12.2026: Mitteilungen je Projekt einstellen (Karte `A2D9D40E`, f-f50f6e7e, Wunsch von Vaty)

- Neu: je Konto und Projekt die Wahl **Alles · Nur was mich betrifft · Stumm · Angepasst** (Tabelle `project_notify_prefs`, `GET /v1/me/project-notifications`, `GET|PUT|DELETE /v1/projects/{id}/notifications`, Vertrag `contracts/project-notify.yaml`, ADR 0053). Unterprojekte erben von der nächsten Wahl nach oben und lassen sich einzeln ändern; ohne Wahl gilt wie bisher die Kontoeinstellung. „Für dich“ und die Karten bleiben bei Stumm vollständig.
- Prüfung beim Einreihen (`PushTriggers.allowed`) und beim Senden (`PushDelivery`, auch für die iPhone-App), beide über `NotifyPolicy.allows`. E-Mail-Ereignismeldungen gibt es nicht, dort nichts geändert.
- Die drei alten Chat-Schalter sind in die Wahl eingegangen (Migration `FoldChatPrefsIntoProjectNotify`: abweichende Zeilen werden „Angepasst“, `chat_prefs` entfällt). `GET/PUT /v1/projects/{id}/chat/prefs` bleibt als Sicht für die Apple-App.
- PWA: Knopf „Mitteilungen: …“ im Projektkopf (Dialog), dieselbe Wahl im Chat-Reiter und in Einstellungen › Darstellung & Mitteilungen › „Mitteilungen je Projekt“ (Baum aller Projekte, Zeile klappt auf). Bilder (390/1280, hell/dunkel): `docs/screenshots/mitteilungen-projekt-a2d9d40e/`.
- Entscheidung: „Alles“ und „Angepasst“ gehen vor dem Kontoschalter der Projektarten, sonst wäre „Nur was mich betrifft“ bei ausgeschalteten Kontozuweisungen wirkungslos; „Stumm“ stummt auch @-Erwähnungen und an die Person gerichtete Fragen. Tagesüberblick, Bestätigungen und Assistent bleiben auf Kontoebene.
- Tests: `ProjectNotifyTests` 10/10 mit zwei Personen und einem Agenten über MCP (zuerst 12 Fehler, `docs/belege/mitteilungen-projekt-rot.md`), verwandte Suiten 393 grün, vitest 1452, svelte-check 0 Fehler, E2E `project-notify` 5/5 und `project-chat` 14/14.
- Nicht möglich: die 7-Tage-Auswertung von Vatys Mitteilungen (kein Zugriff auf das Live-System, die Outbox wird nach 3 Tagen geleert). „Projekt ruhen lassen“ (`3C50337B`) und Deploy-Meldungen (`70A95700`, `6F74579B`) gibt es auf `main` noch nicht; sie müssen die Wahl beim Einbau beachten (ADR 0053).

## 14.12.2026: Deploy-Vorlage Env-Datei (Karte `7F49288E`, f-d3d4143b)

- Neu: eine Vorlage `.env.example` im Wurzelordner statt `deploy/swarm/stack.env.example`; echte Datei `.env` ebenda (Standard von `setup.sh`, `settings.sh`, `update.sh`). Alte `deploy/swarm/stack.env` wird weiter gelesen und mit Umzugsbefehl gemeldet. Aktiv nur Startwerte, keine festen Passwörter (Entwicklungswerte nur in `compose.yaml`). Details und Übernahmeliste: `docs/DEPLOY-SECRETS.md` „Env-Datei“, ADR in `docs/ENTSCHEIDUNGEN.md`.
- Kriterium Inventur: in `docs/DEPLOY-SECRETS.md` „Inventur“ (unverändert gültig) plus Vorlage-Umbau; Kriterium Startadresse: `GET /` liefert die PWA (`WebRootTests.testIndexAtRootWithNoCache`), `setup.sh` prüft es am Ende; keine Lücke.
- Tests lokal: `test-env-vorlage` 12/12 (zuerst 4/12, `docs/belege/env-vorlage-rot.md`), `test-settings` 272, `test-secrets` 62, `test-update`, `test-deploy-branch`, `test-secrets-tty` 32/32, `SettingsRegistryTSVTests` 5/5. Regelprüfung des Arbeitsbaums: ENV-ZAHL/ENV-ORT/FESTE-SCHLUESSEL weg.
- Offen: Abnahme im Wegwerf-Swarm mit neuem Pfad nicht neu gefahren (Skriptlogik unverändert, nur Standardpfad); Übernahme in die anderen Projekte je eigene Karte.

## 14.12.2026: Uhrzeit mit Datum in der PWA nur einmal (Karte `02D3A49C`, f-8f371734)

- Neu: `web/src/lib/clockTime.ts` (ersetzt `pipelineTime.ts`); Chat, Plätze, Pipeline, Live-Ansicht, OAuth-Fristen und Server-Assistent nutzen sie. Angezeigte Texte unverändert.
- Tests: `tests/clockTimeCallers.test.ts` (Texte je Ansicht, schon auf dem alten Stand grün) und `tests/clockTime.test.ts` (nur eine Definition, zuerst rot); vitest 1444/1444, svelte-check 0 Fehler.

## 14.12.2026: Überblick-Filter, Nachforderung der Abnahme f-14b393b3 (Karte `CAD98EE8`)

- Menü „Zuständig“: die Personenliste meldet Laden („Personen werden geladen …“ im Menü) und Scheitern (Zeile mit „Erneut versuchen“); `directory.stateOf` (`assignees.svelte.ts`) ist `null` für Konten ohne Zuweisungsrecht, die bekommen weiter keine Zeile.
- Listenansicht mit Filter zeigt nur noch „n Treffer“; „n Einträge“ steht nur ohne Filter.
- Link oder Filter mit gelöschtem Label oder Meilenstein: Menü zeigt „Nicht mehr vorhanden“, darunter „Das gewählte Label gibt es nicht mehr.“ mit „Filter entfernen“.
- Lade-/Fehlertext der Karten-Details nennt nur, was der Filter braucht („Daten für die Suche …“, „… die Zuständigkeit und die Suche …“).
- Handy: die fünf Menüs liegen hinter dem Knopf „Filter“ (Zahl der gesetzten Menüs am Knopf), Trefferzahl und „Alle zurücksetzen“ stehen direkt unter dem Suchfeld und damit auf dem ersten Bildschirm (390 × 844). Ab `sm` unverändert. Suchfeld-Platzhalter gekürzt („Titel, Beschreibung …“), damit er auf dem Handy nicht abgeschnitten ist.
- Tests: E2E `overview-filter.spec.ts` 16 (fünf neu, „Nachforderung 1“ bis „5“, zuerst rot), vitest 1424 (neu `assigneeState.test.ts`, `detailKinds`), svelte-check 0 Fehler.
- Nicht geändert (Nits der Abnahme, freiwillig): Löschen gespeicherter Filter ohne Rückfrage, Kontrast der Feldrahmen (gemeinsames Bauteil), 36 px Höhe der Felder auf dem Handy.

## 13.12.2026: Server-Assistent beantwortet „Wie läuft das Projekt?“ (Karte `ED91263D`, f-bf2c2548, PR #164)

- Ursache des „weitergegeben“ (aus Code und Testdaten): Die Eingabe enthielt nur die eine Karte, auf einer leeren Karte war nichts belegt (`reason` = `model`). Produktionsdaten nicht angesehen; ob dort derselbe Grund stand, zeigt `assistant_runs.reason`.
- Neu: Projektstand des freigegebenen Projekts im Kontext (ADR 0049), Verwaltung › Claude-API zeigt Grund der zuletzt nicht selbst beantworteten Nachrichten.
- Lokal: `swift test` 1705/1705, vitest 1406, svelte-check 0 Fehler, E2E `assistant-chat` 9/9 und `assistant-off` 2/2. Bilder: `docs/screenshots/assistent-projektstand-ed91263d/`.
- Abnahme „Needs changes“ behoben: neue leere Karte zählt nicht mit, Links und Pfade werden ganz entfernt, Daten in deutscher Zeit (`ChatAssistantTests` 31/31, erst rot); Bilder neu mit Prüfhinweis im Bild.
- Abnahme Runde 2 behoben: Entfernen von Links und Pfaden ist jetzt bei 4000 Zeichen ohne Leerzeichen schnell (vorher bis 247 s, jetzt Millisekunden; `ChatAssistantTests` 33/33).
- Abnahme Befund 1 (14.12.): 1000 Zeichen mit je 120 Akzenten liefen 227 s, weil die Grenze in Zeichen nichts begrenzt. Gesucht wird jetzt in Scalars (`ChatAssistantTests` 35/35, erst rot; `swift test` 1713/1713).
- Offen: Merge und Deploy. Die echte Modellantwort ist nur mit dem Testersatz geprüft, nie mit der echten Claude-API.

## 13.12.2026: PWA Überblick filtern wie in der App (Karte `CAD98EE8`, f-14b393b3)

- Neu in `web/`: Filterleiste über dem Überblick eines Projekts (Suche, Zuständig, Status, Label, Meilenstein, Frist, „Gespeichert“). Verhalten nach `docs/UEBERBLICK-FILTER.md` der Apple-App: UND über alle Dimensionen, Filtern nur über die geladenen Karten ohne neuen Abruf, Kanban zeigt nur Spalten mit Treffern.
- Die Command-Center-Karte kennt weder Zuständigen, Labels noch Beschreibung. Dafür lädt die PWA einmal je Projekt `listTasks(projectID, true)` (`overviewData.svelte.ts`), Meilensteine bei Bedarf; Karten, die fehlen, zeigen Ladetext, Fehlertext und „Erneut versuchen“ statt „Keine Karte passt“.
- Link: `?who=me|none|p:<id>|a:<name>&status&label&milestone&due&q` an `/project/<id>/overview` (`Route.overviewFilter`, `overviewFilters.svelte.ts`); übersteht Neuladen, neuen Tab, Kartenöffnen und Zurück. Je Projekt im Speicher gemerkt.
- Gespeicherte Filter: der Server kennt nur q, projectID, labelID, status (`/v1/filters`). Zuständig, Meilenstein und Frist werden beim Speichern ausdrücklich als „nicht mit gespeichert“ gesagt; Nachfolge Karte `88FBA735`. `list_filters`/`run_filter` und Karte `32FBEDCE` (Filtersprache) liefern für den Überblick nichts Nutzbares.
- Das Command Center holt mit Projektfilter jetzt `laneLimit` und `limit` 200 (Serverhöchstwert), damit die Treffer vollständig sind; „Mehr laden“ entfällt dann.
- Tests: vitest `tests/overviewFilter.test.ts` (15, zuerst rot), E2E `e2e/overview-filter.spec.ts` (11, gegen das echte Backend, kein `waitForTimeout`), volle vitest-Suite 1420 grün, svelte-check 0 Fehler. Verwandte Specs board-single-fetch, project-tabs, overview-pages, no-flicker, board-columns-width grün.
- Offen: Lino deployt die PWA. Kein Apple-Code geändert, also kein TestFlight-Build.

## 13.12.2026: E2E-Skripte in CI oder auf der Ausnahmeliste (Karte `55363CAD`, f-a770d79b)

- CI-Nachtrag: `onboarding-e2e.sh` hatte keinen Standardwert für `E2E_NATIVE` (leerer Befehl, Exit 127 nur in CI, lokal immer gesetzt); jetzt `.build/debug/App` wie bei den anderen Skripten.

- Alle 14 bisher ungelaufenen `scripts/*-e2e.sh` einmal lokal gelaufen (Mac arm64, App-Binary dieses Branches). Grün ohne Änderung: channel-brain, live-session, schedule, session-lifetime, voice-attachments, voice-jobs, pipeline-runner (46 ok, installierter `todo-runner`, Fake-claude), assistant-runner (38 ok, echter Runner und echte claude-CLI).
- Rot wegen veralteter Skripte, repariert und grün: onboarding (Bindungstabelle `project_repository_bindings`, kompakter Sync im Command Center), reviews-batch (Brain-Empfehlung braucht ein Mandat, jetzt echte OAuth-Verbindung), voice-brain (Weitergabe ans Brain ist eine Reaktion), deploy-upload (Produktion mit `confirmProd`), deploy (`deploy-github-e2e.py` änderte selbst den Serverstand). deploy und deploy-upload auf Apple Silicon nur mit `E2E_SFTP_IMAGE=atmoz/sftp:latest` (jetzt auch in `test-deploy-servers.sh`).
- deploy-pwa war rot: `web/e2e/deploy-targets.spec.ts` öffnete den Dialog, während die Projektseite noch ihren gespeicherten Reiter anwendete (der Deploy-Reiter stand dann statt des Dialogs), und kannte einen Knopfnamen („Abbrechen“ → `deploy-approval-cancel`) und eine Uhrzeit mit Leerraum am Ende nicht mehr. Auf Anweisung des Brains neu geschrieben statt gelöscht (`openTargets` öffnet wiederholt, bis der Dialog bleibt); jetzt 13 von 13 grün, Skript rc 0. Nichts gelöscht, kein Dubletten-Vergleich mit `deploy-tab.spec.ts`.
- Neun Skripte laufen jetzt im Backend-Job (`ci.yml`), auch unter Linux belegt (Ubuntu-Container mit dem Backend-Image, alle 9 grün). `shasum -a 256` durch `openssl dgst -sha256 -r` ersetzt (Linux). Wächter `scripts/test-e2e-registered.sh` zuerst rot (14 Skripte), dann grün; Ausnahmen in `scripts/e2e-ausnahmen.txt`.
- Offen: deploy, deploy-upload und deploy-pwa bräuchten einen Docker-Job in CI (Karte folgt, wenn Lino es will). Ob die Race „Dialog Deploy-Ziele öffnet, Projektseite wechselt darunter auf den Reiter Deploy“ auch eine Person trifft, ist nicht untersucht (nur im Test abgefangen).

## 12.12.2026 – Playwright-Wartezeiten (Karte `3A49755F`, f-cf6e78cf)

- Auftrag im Backend-/PWA-Repository auf `t3/auftrag-f-cf6e78cf` ab `6e9b83db`. Der Ausgangsstand enthält 166 feste Playwright-Warteaufrufe in `web/e2e` und 40 in `design/ux-konzept`. Die statische Prüfung schlägt daran wie erwartet fehl. Der PWA-Produktionsbuild ist grün.
- Übernommen sind das UX-Konzept mit 40 entfernten Aufrufen (`e6b93cb2`, sechs Konzeptprüfungen, zwölf Helferprüfungen), die Browser-Specs A–C (`b8c11e5b`, `e594d33e`, `d1fa7414`), D–M (`af9da167`) und N–Z (`aad90e5e`, `b138ac85`). Der Integrationsstand `ee2264ce` ersetzt insgesamt 135 von 166 festen Warteaufrufen in `web/e2e`. Die 31 verbleibenden Aufrufe sind begründet. Die Specs `pipeline-card-context`, `pipeline-layout` und `pipeline-stage-one` gehören zu f-a05c103b.
- Der Browser-Ausgangslauf läuft auf einem eingefrorenen Stand mit dem neu gebauten PWA-Bundle und dem ARM64-Linux-/SQLite-Backend `sha-235c313` (Port 29710, Realtime-Kontrolle 29711). Der isolierte SMTP-Ausgangslauf für Mail und Server-Einstellungen war mit elf Fällen grün. PWA-Typprüfung: 0 Fehler, eine bestehende Warnung. Vitest: 1393 bestanden. Die Rohlogs liegen in `/tmp/todolino-f-cf6e78cf.Ga4gk4`.
- Teilprüfungen: 19 Browserkombinationen A–C gegen das Test-Backend grün, D–M mit 58 bestandenen und 15 übersprungenen Fällen, N–Z mit 91 bestandenen und einer optional übersprungenen Bildprüfung. Der direkte TypeScript-Vergleich der Browser-Specs hat dieselben Diagnosen wie der Ausgangsstand. Für Layout und endliche Animation gibt es jetzt einen gemeinsamen Helfer. Der Schnellanlage-Test wählt sein Board als eigene Vorbedingung, nachdem der Ausgangslauf dort sporadisch die Listenansicht öffnete.
- Die unabhängige Diff-Sichtung hat drei Befunde geliefert. Firefox und WebKit warteten im Zwischenstand vergeblich auf die Änderungsmeldung, wenn der initiale Live-Handshake noch lief. Die Tests warten jetzt auf den ersten Long-Poll, bevor sie schreiben. Die mobile Schriftmessung setzt geladene Kartenfelder voraus. Die Verlaufsaufnahme wartet auf einen Aktivitätseintrag. Korrekturen `a37e3b62` und `a9d32f27`.
- Die Nachprüfung auf `a9d32f27` ist mit zehn Browserkombinationen grün (64 bestanden, zehn übersprungen). Die sechs Konzept-Specs liefen in Chromium, die Aufnahmen für Schritt 2 (Abnahme) und Schritt 3 mit den historischen PWA-Ständen `4e0668e1` und `854854aa`. Die Abnahmeaufnahmen treffen in der heutigen Navigation auf nicht mehr vorhandene Menüeinträge und wurden dort durch den Lauf mit passendem PWA-Stand ersetzt.
- Drei Befunde in Pipeline-Specs führten zu `3f055fe8`: vor dem Wechsel in den Überblick die Speicherung der Projektansicht abwarten, beim Fortsetzen die echte Antwort und den laufenden Zustand prüfen, für den noch ladenden Technik-Reiter die vorhandene Wartegrenze für Live-Daten verwenden. Zwölf gezielte Kombinationen waren mit 124 bestandenen und acht übersprungenen Fällen grün. Die durch `55905e90` (gespeicherte Wochentage) und `946c41f1` (geladener Anwendungsrahmen in WebKit) korrigierten Kombinationen werden bei Bedarf auf dem neuen Stand wiederholt.
- Der Ausgangslauf ist beendet: 165 Browserkombinationen, 1198 bestanden, drei fehlgeschlagen, acht wegen Serienabbruch nicht gelaufen und 57 übersprungen. Die Mail- und Einstellungs-Specs liefen in beiden Durchgängen mit je elf bestandenen Fällen. Die optionale Variantenaufnahme lief mit vier Fällen grün. Fünf Offline-Prüfungen der Betriebsskripte sind grün. Die Teil-Worktrees sind entfernt.
- Abschluss (f-483e1a1a): `origin/main` (`51e9cc95`) ist eingemerged, PR #158 ist offen, die PR-CI ist grün. Zwei volle E2E-Läufe auf dem Branch gegen das Image `sha-51e9cc9` (49016846782, 49016849295): je 164 von 165 grün, keine weiteren Ausfälle. Rot ist beide Male nur `pipeline-layout:chromium` (1280 px, die Pipeline-Kopfzeile bricht unter Linux um). Derselbe Fehler steht schon auf `main` (Lauf 49002686135) und gehört zu `B8B5E8F6`.
- Laufzeit des Spec-Schritts im E2E-Workflow: vorher auf `main` 47,2 bis 56,2 min (vier grüne Läufe 48969185866, 48974568862, 48980411255, 48988853416; Median 51,7), nachher 42,5 und 52,1 min (49016846782, 49016849295). Nicht langsamer; bei dieser Streuung kein gesicherter Gewinn.
- Nächster Schritt: Der Fix für `pipeline-layout` liegt in PR #159 (`bea365ae`). Nach dessen Merge und neuem Image zwei E2E-Läufe für #158 starten (`gh workflow run e2e.yml --ref <Branch> -f image-tag=sha-<main>`, vorher `origin/main` einmergen), bei Grün mergen.

## 12.12.2026: Pipeline Stufe 2, Server und PWA (`76496935`, f-f083e891)

- Branch `k1/pipeline-stufe2`, PR #159, kein Deploy. Vertrag `contracts/seats.yaml` 1.8.0 (`03ad73ae`, additiv: `station`, `trail`, `rework`, `stuck`, `releases`, `deployments`, `jams`), Server `5a568541`, PWA `bcea11d0` und Folgecommit.
- PWA: Tor an „Abnahme“, gestrichelter Rückweg mit „Nacharbeit · Runde N“, Stau je Station mit Grund, Versionen als Paket, „Läuft bei dir“ mit nächstem Schritt. Ohne Meldung weiter „Noch keine Meldung“, gemeldet und leer „Leer“.
- Lokal grün: svelte-check, 1399 Vitest-Fälle, `pipeline-stage-one`, gezielte Swift-Tests und `pipeline-stage-two` (Testlauf über den ganzen Weg: ein in der Test-Instanz angelegter Auftrag, die Meldungen schreibt der Test selbst; 390 px und 1280 px, hell und dunkel). Ein echter Auftrag aus dem Betrieb ist rechts noch nie erschienen, weil der Orchestrator die Felder nicht meldet. Volle Swift-Suite läuft in CI.
- 13.12.: Sammelt eine Version ohne Nummer, zeigt „Neu seit deinem Besuch“ „ohne Nummer“ statt der veröffentlichten (Abnahme-Befund 3, Vitest in `pipelineRight.test.ts`, E2E in `pipeline-stage-two`).
- Nacharbeit nach der Abnahme (12./13.12.): Stau auch an Bereit, Test und Abnahme gelb; Karten in einer Version zählen nicht als „nichts unterwegs“ und sind über die Suche auffindbar; Rückweg am Handy hinter „Im Einsatz“ mit eigener Randspur; die CI prüft die Pipeline jetzt im Browser.
- Offen: Der Orchestrator muss die neuen Felder melden (nicht Teil dieses Repos); bis dahin bleibt die rechte Hälfte grau. Mitgliedersicht ist Stufe 3.

## 13.12.2026: Deploy-Reiter dunkel und Flake „Für mich“ (Karten `2A6C8D83`, `C1A4A15C`)

- `2A6C8D83`: Farbfehler, Messung richtig. Im dunklen Modus stand `dark:text-destructive` auf `red-800` (2,89:1), jetzt weiß (8,36:1). Gilt auch für „synchronisieren“ auf Produktivzielen.
- `C1A4A15C`: Ursache war das verdrängte Nachladen; behoben auf main durch `c08b02ae` (ein Ladevorgang zur Zeit). Der Test hält das Nachladen jetzt fest: mit dem alten Ladestand 2/2 rot. PR #65 ist damit überholt.
- Nachforderung f-a17e4411: Nach dem Wiederherstellen stand „zurückgenommen“ und derselbe Schritt wurde erneut angeboten. Jetzt „wiederhergestellt“ und „Rückgängig“, im Verlauf entsprechend (`takesBack` in `lib/deploy.ts`). `deploy-variant-a` führt das Wiederherstellen samt Rückweg wirklich aus (vorher rot).
- Deploy-E2E auf dem Mac (Colima): `E2E_SFTP_IMAGE=atmoz/sftp:latest`.
- Offen: `assignment.spec.ts` „the shortcut "Jetzt" counts …“ (Zeile 280) lokal 1 von 20 rot, anderer Test, Ursache nicht untersucht.

## 12.12.2026: Telefon, Barge-in nach Z2 (Karte `484EFAA9`, Abnahme f-d3f79340 B1)

- Z2 heißt „Antwort erzeugt“, nicht „gehört“: Das Telefon kann noch Sekunden Ton im Puffer halten. Spricht die Person in Z2, schickt der Server jetzt `stop` an das Telefon (`RealtimeProxy.personSpeaks`, Fall `.z2`). Nichts wird bei OpenAI storniert und keine Unterbrechung gezählt. Die Apple-App stoppt zusätzlich selbst (todo-apple `95100db` und Nachforderung).
- Test `RealtimeProxyTests.testSpeakingAfterTheAnswerIsGeneratedStillTellsThePhoneToStop` zuerst rot (kein `stop`), dann grün; `testBargeInStopsTheVoiceImmediately` zählt `stop` relativ (Sprache in Z2 sendet nun auch eines). Vertrag `voice.yaml` unverändert (`stop` heißt weiter „Wiedergabe sofort verwerfen“).
- Die PWA verwirft bei `stop` bereits ihre Wiedergabe; ein eigenes Erkennen im Browser fehlt weiter. Kein Deploy.

## 12.12.2026: Pipeline Stufe 1, PWA (`B8B5E8F6`, f-a05c103b)

- Lino hat Frage `A52CA658` am 12.12. um 17:06 beantwortet: „Am Computer die Anordnung und Abstände an die Vorlage angleichen“. Review `D8FCC27E` Version 6 wurde mit „ist noch nicht perfekt“ zurückgegeben. Maßabgleich für den Computer mit Spalten, Rändern, Abständen und Kacheln gegen `bc352b6c`, je mit ganzer PWA in Hell und Dunkel. Eine unabhängige Abnahme mit Urteil „ja“ ist vor dem nächsten Review vereinbart. Der Worktree bleibt `t3/pipeline-stage-one-view`.
- Die erste Desktop-Fassung `252556d0` übernahm die Ränder, Innenabstände, Zeilenhöhen und Spalten des Prototyps. Drei Chromium-Specs waren grün. Die Bildabnahme fand bei 1280 px eine zu schmale Übersicht und den abgeschnittenen Suchhinweis. Kartenkommentar `E8CA282E` nennt die erwünschte Aufteilung deutlicher. Die Messergebnisse und der Rotlauf zur schmalen Desktop-Ansicht belegen beide Befunde.
- Neue Desktop-Anordnung: unter 1056 px Inhaltsbreite steht die Übersicht unter dem Diagramm, ab 1056 px beginnt sie auf Höhe der Legende. Der Arbeitskopf ist schlicht, der hängende Platz bleibt gelb. Einbau, Version und Im Einsatz beginnen an der Oberkante, und Brain-Aufträge stehen unter dem Diagramm. Die Zählkacheln nennen gemeldete Stationen, Bereit zeigt „Neu“ mit Abstand, und der Neu-Verlauf ergänzt vorhandene Tätigkeiten und Vormerkungen. Die Prüfung zur Aufteilung war zuerst rot. Nächster Schritt: Produktionsbuild, vollständige Vergleiche, unabhängige Abnahme der neuen Fassung und Gesamtlauf. Desktop-Review erst bei „ja“.
- Der gezielte Maßtest mit einem zusätzlichen Projekt machte den abgeschnittenen Suchhinweis reproduzierbar. Bei 124 px Feldbreite standen dem Platzhalter 80,2 von benötigten 86,2 px zur Verfügung. 140 px Mindestbreite und kompaktere Projektschalter beheben das bei 1280 px. Chromium bestätigt die Maße bei 1280 und 1600 px und die mobile Anordnung bei 390 und 320 px.
- Für Produktstand `c3639e1c` lautet die unabhängige Desktop-Abnahme „ja“. Lino hat Review `70F8309E` angenommen (Version 2). Der Maßabgleich und die vier Bilder zeigen beide vollständigen Gegenüberstellungen bei 1272 px Inhaltsbreite, die ganze PWA bei 1280 px in Hell und Dunkel sowie jeden Punkt aus Kommentar `E8CA282E`. Produktionsbuild, 1393 Unit-Tests, 171 lokale Browserkombinationen (1215 bestanden, 57 übersprungen) und die drei unabhängig gebauten Pipeline-Specs sind grün. Sechs zeitabhängige Fehler in vorhandenen Specs sowie der zunächst zu langsame Gast-Login aus dem unabhängigen Lauf waren im Nachlauf grün. GitHub-Prüfergebnisse des Integrationscommits stehen an Karte `B8B5E8F6`. Vertrags-, Migrations-, Backend- und Apple-Code bleiben gleich. Kein Produkt-Deploy.
- Integrationsstand aus `t3/pipeline-stage-one-view`, Produkt `96fc19fb` und Konzept `bc352b6c`. Das Review `D8FCC27E` Version 5 enthält vier vollständige PWA-Ansichten, zwei Vergleiche zur Vorlage und Platz 3 vor und nach dem Kartenwechsel. Die unabhängige Bildsichtung bestätigte die letzten Korrekturen. Der Textkontrast der Belegung bei Stau beträgt 6,20:1 in Hell und 5,70:1 in Dunkel.
- Verifikation für `96fc19fb`: 171 Browserkombinationen grün (1215 bestanden, 57 übersprungen), alle drei Pipeline-Specs zusätzlich unabhängig aus einem neuen Build grün. Produktionsbuild, 1393 Unit-Tests, Swift/SQLite (1692 Fälle, 42 übersprungen, 0 Fehler) und die Terminaltests des zugrunde liegenden `main`-Stands (32/32) sind grün. CI zum Integrationscommit wird an Karte `B8B5E8F6` dokumentiert. Keine Änderung an Verträgen, Migrationen, Backend oder Apple. Kein Produkt-Deploy.
- Review `D8FCC27E` Version 4 zeigte `cf5113fd`, 171 Browserkombinationen (1215 bestanden, 57 übersprungen) und die unabhängigen drei Pipeline-Specs waren grün. Die Bildsichtung bestätigte Platznummern, Bezugszeit und Schaltfläche. Sie fand noch die fehlende Platzbelegung, den fehlenden Hinweis „Brain“ bei Test und den umgebrochenen Neu-Punkt am Handy. Der Browser-Test war daran zuerst rot. Die Pipeline zeigt jetzt gemeldete Belegung im Arbeitskopf, das Brain bei Test und den Neu-Punkt in der Kachelecke. Die Plätze-Seite behält freie und gesperrte Plätze, Gründe und Kontingente. Der Wochenplan geht in der Browser-Fixture auf den tatsächlich freien Platz 3. Produktionsbuild, 1393 Unit-Tests und die drei Pipeline-Specs in Chromium sind grün.
- Letzte Bildsichtung von `176c87bd`: Die drei vorherigen Textkorrekturen sind bestätigt. Platznummern am Kreispfeil sind größer, „Neu seit deinem Besuch“ nennt die echte Bezugszeit, und „Alles als gesehen markieren“ passt am Computer einzeilig. Der Browser-Test war auf dem alten Build an allen drei Punkten rot. Im neuen Build sind drei Pipeline-Specs in Chromium grün, einschließlich Neuladen und alter Browserstände mit bereits gesehenen Karten. Der Produktionsbuild, svelte-check (eine bestehende Warnung) und 1393 Unit-Tests sind grün. Neue Aufnahmen und Gesamtlauf entstehen im Worktree-Branch `t3/pipeline-stage-one-view`.
- Review `D8FCC27E` Version 3 zeigt den vollständigen Ablauf zum Produktstand `176c87bd`: Vergleich zur Vorlage am Computer und Handy sowie die vollständige PWA in beiden Farbschemen. Produktionsbuild, 1393 PWA-Unit-Tests und der Browser-Gesamtlauf mit 171 Kombinationen (1215 bestanden, 57 übersprungen) sind grün. Der unabhängige Browserlauf bestätigt alle drei Pipeline-Specs am selben Commit mit frisch gebautem Backend.
- Bildsichtung von `96ece829`: Aufbau für Stufe 1 grundsätzlich passend. Korrigiert wurden Wortumbrüche in Bereit und an den Plätzen, der Abstand zur Wartezeit und der einzeilige Titel „Im Einsatz“ am Computer. Die Fortführung verwendet den bestehenden `main`-Stand `588f5bb3`; die dabei hinzugekommenen Terminaltests bestanden mit 32/32. Nächster Schritt: letzte Bildserie, Gesamtlauf und GitHub-CI.
- Bildsichtung von `234cd781`: Abweichungen bei Kriterienbalken, Zeiten, Abnahme-Markierung und Zeilenumbrüchen. Die Pipeline ergänzt jetzt zu bereits gemeldeten Karten die vorhandenen Kriterienzahlen und die Prüfung für das angemeldete Konto über den berechtigungsgeschützten Kartenkontext. Sie zeigt die gemeldete Wartezeit und Uhrzeit, markiert eine tatsächlich zugewiesene Abnahme und setzt Abstände und Wortumbrüche lesbarer. Der Rückweg gehört laut Kapitel 13 in Stufe 2. Die Browserprüfung für diesen Datenabgleich war auf `234cd781` am fehlenden Kriterienbalken rot. Vorheriger Gesamtlauf für `234cd781`: 168 Kombinationen grün mit isoliertem Nachlauf, unabhängiger Lauf für beide Pipeline-Specs grün. Nächster Schritt: Tests und vollständige Vergleichsbilder der ergänzten Fassung.
- Zweites Review `C9A40770` („Ist immer noch nicht perfekt“). Lino wünscht den eigenständigen Abgleich mit der Vorlage. Gegenüber `a767c75a` angeglichen: Kopfzeile und fünf Zahlenspalten, am Handy die Stauzeile und die drei nebeneinanderliegenden Platzkacheln mit gemeinsamer Leitung, Stationen als zusammengehörende Kästen, Abnahme-Raute, eine gemeinsame Übersicht und die Brain-Aufträge über dem Ablauf. Links echte Meldungen, rechts die drei grauen Stationen. Test und Abnahme zeigen den Stand als Zahl, die Karten stehen in ihren Details. Die als Hinweis stehen gelassene Frage `A52CA658` blockiert die Arbeit nicht.
- Layout-E2E auf `a767c75a` rot an drei untereinanderliegenden Plätzen bei 390 px, nach der Angleichung an 390 und 320 px in Chromium grün. Bestands-E2E „Wartet auf mich“ wieder grün (Name bleibt trotz sichtbarer Zahl stabil). Desktop und Handy werden mit vollständig sichtbarem Ablauf und Vergleich zur Vorlage neu aufgenommen. Nächster Schritt: vollständige Browserprüfung und erneutes Review.
- Nachforderung zu Review `A90E384E` vom 12.12. („Hier ist nur ein Bild was zur Hälfte die Zielansicht enthält. Der Rest trifft das Ziel nicht“). Erster Stand `235c313c` auf `origin/main`. Am Prototyp abgeglichen: verzweigte Linien statt einer flachen Reihe, der Projektfilter und die Kartensuche in der Übersicht, vollständige Aufnahmen am Computer und auf 390 px bis einschließlich der drei grauen Stationen.
- Nacharbeit im selben Branch: Bereit führt in belegte Plätze und sammelt die Wege vor Test, Karte bewegt sich auf der Verbindung. „Wartet“ ist neben den Arbeitsplätzen verortet, Aufträge ans Brain folgen unterhalb der Übersicht. Links bleiben echte Meldungen, Projektfilter und Suche lesen nur Meldungen des angemeldeten Kontos, Einbau/Version/Im Einsatz bleiben grau. Keine Vertrags- oder Datenbankänderung. Neuer Browser-Test lokal rot auf `235c313c` an der fehlenden Verzweigung; erste Chromium-Prüfung mit der verzweigten Ansicht grün. Nächster Schritt: vollständige Bilder und neue Prüfläufe abschließen, Nachforderung an der Karte belegen und erneut Review anfragen.
- Konzeptmerge `993c47a5` auf `origin/main`, Stand `bc352b6c`. Umsetzung im Worktree-Branch `t3/pipeline-stage-one-view`.
- Rotnachweis: `scripts/e2e-ci.sh … pipeline-stage-one:chromium` gegen den PWA-Build von `993c47a5` und Linux/SQLite-Backend `sha-cf2ea33`: 1 fehlgeschlagen, der Einstieg „Pipeline“ fehlt. Baseline-Build und 1393 Vitest-Fälle grün.
- Implementiert im selben Worktree: „Für dich → Pipeline“ mit Bereit, In Arbeit, Wartet, Test und Abnahme, rechts Einbau/Version/Im Einsatz mit „Noch keine Meldung“. Plätze des eigenen Kontos zeigen Kapazität, Kontingent, Teamfreigaben und Sofort-Platz. Schritte, Aufträge und Warteschlangen-Aktionen liegen in der Pipeline. Team-Mitglieder nutzen für fremde freigegebene Plätze weiter den bereits serverseitig gefilterten Plätze-Überblick.
- Browserbeleg: Pipeline-E2E gegen das unveränderte Linux/SQLite-Backend grün (Chromium). Durchlaufen wurden die Hin- und Rückwege, ein echter Live-Wechsel, „Neu“ und die Gesehen-Markierung, reduzierte Bewegung, Laden, Fehler, veraltete Meldung und getrennte Konten. Im Bestandstest wurden die Auftragsdetails von Plätze zur Pipeline umgehängt. PDF Seite 4 enthält neun Bewegungen samt Auslöser und reduzierter Darstellung, PDF bleibt bei sechs Seiten.
- Bilder: 15 Anhänge an Karte `B8B5E8F6`, darunter Vergleich mit `bc352b6c` für Desktop und 390 px, helle/dunkle Ansicht, alle Zustände und der Kartenwechsel. Die selbst gesichteten Bilder stammen aus der echten PWA mit Testdaten. Das Brain prüft die Bilder und `d4b33cf8` unabhängig.
- Lokale Abnahme für Produktstand `0ed140ef` mit endgültigem Test `d4b33cf8`: svelte-check 0 Fehler und 1 bestehende Warnung, Produktionsbuild und 1393 Vitest-Fälle grün. Swift/SQLite 1692 Fälle, 42 übersprungen, 0 Fehler. Browser 165 Kombinationen, einschließlich isolierter Nachläufe, mit 1209 erfolgreichen und 57 übersprungenen Fällen. Die Pipeline selbst ist in Chromium, Firefox und WebKit grün. Vorhandene Browser-Timingfehler verschwanden im Nachlauf, für die Telefon- und SFTP-Tests benötigte die lokale Umgebung einen eigenen Port beziehungsweise eine ARM64-Testfixture. Fünf Offline-Prüfungen der Betriebsskripte grün.
- Erste Integration `235c313c` auf `origin/main`, PWA, E2E, PDF und Checkpoint aus `t3/pipeline-stage-one-view`. Keine Vertrags-, Migrations-, Backend- oder Apple-Änderung. Die Ergebnisse von GitHub-CI und unabhängiger Abnahme werden an Karte `B8B5E8F6` dokumentiert. Kein Deploy.

## 12.12.2026: Deploy-Vorlage, ein Strg-D und ehrlicher Test (Karte `7F49288E`, Abnahme f-b508cfdb „Needs changes“)

- Befund 1: Ohne Schlussumbruch bewirkte ein Strg-D nichts (zeilenweise Terminaleingabe). `read_pem_input` liest im Terminal jetzt Zeichen für Zeichen (`-icanon`): die END-Zeile beendet sofort, sonst genau ein Strg-D. Hinweistexte in `settings.sh` und `setup.sh` angepasst.
- Befund 2: `scripts/test-secrets-tty.sh` schickt ohne Schlussumbruch keine Taste mehr, prüft das Secret vor dem nächsten Enter und hat einen eigenen Ein-Strg-D-Fall. Rot auf `c16a16da` (9/12), grün 12/12 mit 6 Versuchen je Fall; Log und Mitschrift (Abschnitte 6, 7) neu.
- Die Angaben „ein Strg-D genügt ist belegt“ im Eintrag darunter waren falsch.

## 12.12.2026: Konzept „Pipeline als Ablaufdiagramm“, Endfassung mit Prototyp (Karte `A7E53D50`, f-1232c185, vorher f-36cdba03)

- Ziel (Lino 12.12.): „mehr und detaillierteren Überblick“ für Lino und Vaty; Richtung A (parallele Plätze) ist gewählt, dazu Bewegung und besondere Funktionen. **Nur Konzept und Prototyp, kein App-Code.**
- Stand (Konzept-Branch `konzept/pipeline-ablaufdiagramm` bis `bc352b6c` für `main` übernommen, kein PR): `docs/konzepte/pipeline-ablaufdiagramm.md` auf Richtung A umgeschrieben; Prototyp `design/pipeline-ablaufdiagramm/prototyp/index.html` (eine Datei, offline, Sichten Lino/Vaty, drei Detailstufen, neun Bewegungen mit Vorführung, Zeitraffer, Karte verfolgen, hell/dunkel, 390 px, reduzierte Bewegung); PDF 6 Seiten; zwei GIFs; Bilder in `bilder/`.
- Prüfung: `sparsam node design/pipeline-ablaufdiagramm/pruefung.mjs`, erster Lauf 237 grün / 2 rot, Endstand 265 grün / 0 rot (Chromium). Die Skizzen der ersten Fassung (Varianten B, C) stehen nur noch in Commit 121cb74f.
- Abnahme f-36cdba03 („Needs changes“): alle zwölf Befunde behoben oder begründet, Tabelle Befund → Beleg in Kapitel 12 des Konzepts.
- Entschieden bzw. angenommen: Aufbau A (Lino). Als Annahme eingebaut und änderbar: Plätze behält nur die Kapazität, Strecke endet bei „Im Einsatz“, eigene Seite unter „Für dich“, zuerst nur ansehen. Die Entscheidung „Plätze-Seite als Lagebild“ (4.12.) gilt bis zum Bau weiter.
- Offen: Der Orchestrator muss für die rechte Hälfte Station, Version, Einsatz und Stau melden (Konzept Kapitel 10, additiv in `contracts/seats.yaml`). Im Prototyp nicht gebaut: Laden, Fehler, veraltet, Plätze-Seite. Nicht bedient: Safari, Firefox, Screenreader.
- Nachforderung Abnahme f-1232c185 (12.12., „Needs changes“, kein Blocker) umgesetzt: „In Arbeit“ wird bei hängendem Platz gelb und die Kachel „Hängt“ nennt die Stationen beim Namen; „warten“ aufgeschlüsselt (auf dich / auf anderes); Titel und Satz an den Plätzen ungekürzt; am Handy Zeile „Hängt an“ unter den Zahlen; PDF Seite 6 mit Tabelle der Zustände; Prüfzeile je Bild (Konzept Kapitel 12, Abschnitt „Bilder“), Thema in den Bildern Stau und reduzierte Bewegung markiert. Prüfung 299 grün / 0 rot. Begründet offen: die Strecke passt am Handy nicht auf einen Bildschirm.
- Freigabe Lino am 12.12. („Bombe, kann so gebaut werden“), Konzeptabnahme f-1232c185 Runde 2: ja. Nächster Schritt: Baustufe 1, Karte `B8B5E8F6` (PWA).

## 11.12.2026: Vollmacht nimmt neue Projekte automatisch auf (Karte `23CF1A21`, f-dfa0a4ec)

- Ziel: Linos „Ich will mich nicht immer neu anmelden“ (8.12.): neue Projekte, auch per `create_project` von Agenten angelegte, stehen ohne Zutun in der Vollmacht, wenn die Person es eingeschaltet hat. Nur Server und PWA; Apple-App unverändert.
- Stand (Branch `k1/vollmacht-auto-23cf1a21`, PR offen, **nicht gemergt**, Review bei Lino, kein Deploy): Schalter `brain_mandates.auto_include` (Standard aus), Aufnahme in `PlanningOperations.createProject` mit Ahnenprüfung, Protokoll `mandate.project_auto_added|skipped`, PWA-Schalter (Zeile und Erteilen-Formular), Neuanmeldung nimmt den Schalter mit. ADR 0032 Nachtrag 11.12.2026 mit Sicherheitsprüfung, `docs/entscheidungen.md`, Vertrag `connections` 1.14.0.
- Tests: `BrainMandateAutoIncludeTests` (11) und `OAuthTakeoverTests.testTakeoverKeepsTheSwitchForNewProjects` erst rot (SQLite: 9 von 9 Tests der ersten Fassung rot bzw. nicht kompilierbar, Takeover-Test mit entfernter Zeile rot), dann grün; MariaDB (`TODO_TEST_DB`, `--no-parallel`, Filter BrainMandate|ProjectGroup|ConnectionProjectsByMandate|OAuthTakeover): 105 Tests grün; vitest 1389; E2E `brain-mandate-auto` (5), `brain-mandate` (10), `mandate-relogin` (7), `project-groups` (9) grün. Bilder: `docs/screenshots/vollmacht-auto/` (390 px und Desktop, hell und dunkel).
- Offen/Grenzen: Der Grant der Verbindung bekommt neue Projekte weiterhin nicht von selbst (ADR 0037 Punkt 4). Die bestehende Vollmacht schaltet Lino einmal in der PWA ein.
- Nächster Schritt: Review durch Lino, nach Freigabe mergen (nicht durch den Agenten).

### Nachforderung Abnahme f-dfa0a4ec (12.12.2026, Auftrag f-b7a78d49)

- Befund 1, 6, 7 (Hilfetext): ein Satz je Zustand, `brainMandate.auto.on/.off`, `.hint` entfällt; Test `connectionsRound3.test.ts`, E2E (a)/(e).
- Befund 5 (Protokollakteur): Text nennt „von dir in der App“ / „von einem Agenten per MCP“, PWA zeigt „Vollmacht der Verbindung …“. Test erst rot (`BrainMandateAutoIncludeTests` 2 Fehler), dann grün; E2E (b).
- Befund 2 (MariaDB): Endstand auf MariaDB 12.3 (`TODO_TEST_DB=todo_test_fb7a78d49`, `--no-parallel`): `BrainMandateAutoIncludeTests|OAuthTakeoverTests|BrainMandateMigrationTests` 31/0; `BrainMandate|ProjectGroup|ConnectionProjectsByMandate` 94/0.
- Befund 3, 4, 8 (Bilder): neue Bilder in `docs/screenshots/vollmacht-auto/`, beschriftet mit Vorgeschichte und „Hier prüfen“ in `beschriftet/` (aus: 390 px und Desktop, hell und dunkel; Vorher/Nachher Hilfetext aus und an; Protokoll mit Person).
- Befund 9: ADR 0037 verweist auf den Nachtrag in ADR 0032 (dort Nachtrag 12.12.2026).
- Kein TestFlight-Build: nur Server und PWA geändert, die App ist unverändert (wie bisher bei reinen Serveränderungen).

## 12.12.2026: Deploy-Vorlage, Nachbesserung 3 (Karte `7F49288E`, f-b508cfdb, Abnahme f-30044b8f Runde 2 „Needs changes“)

- Befund 1 (Hoch): Der Schlüssel erschien beim Einfügen teilweise im Klartext, weil zwischen zwei `read -rs` das Terminal-Echo wieder an war. Neu: `read_pem_input` in `deploy/swarm/secrets.sh` schaltet das Echo für die ganze Eingabe aus (`stty -echo`, Trap stellt es bei Abbruch wieder her), gibt den Hinweis erst danach aus (sonst Rennen bei sofortigem Einfügen) und leert den Eingabepuffer. `settings.sh` (Menü) und `setup.sh` (`paste_pem`) nutzen dieselbe Funktion.
- Beleg: neuer Test `scripts/test-secrets-tty.sh` im echten Terminal (tmux 100x40, echtes `whiptail`, frisch erzeugter RSA-2048-Schlüssel, 27 Zeilen). Rot vorher (bis 30 sichtbare Zeilen, 1 von 9 ok), grün nachher: je Fall 6 von 6 Versuchen (schnell, langsam, stockend, mit Strg-D, ohne Schlussumbruch mit Strg-D bzw. Enter) ohne sichtbare Zeile im Bildschirm und Scrollback, Secret Byte für Byte gleich. Läufe: `docs/belege/deploy-secrets-tty-test.log`.
- Befund 2: Ohne Schlussumbruch geht die END-Zeile nicht mehr verloren; die END-Zeile beendet die Eingabe von selbst, ein Strg-D oder Enter genügt sonst (Hinweis steht in der Aufforderung).
- Befund 3: Mitschrift `docs/belege/deploy-secrets-menue-mitschrift.md` mit dem echten Schlüssel neu aufgenommen (Kopf, Abschnitte 5b, 6, 7); „nichts sichtbar“ steht nur dort, wo es gemessen ist.
- Befund 4: Hinweis nach dem DB-Passwort beim ersten Anlegen bei 100x40 vollständig („… Danach sofort anwenden.“): `text_height` in `settings.sh` rechnet den Umbruch an Wortgrenzen großzügiger; Test im tmux-Skript.
- Befund 5/6 (Nits): englische Restzeilen in `update.sh` deutsch (Tests angepasst); die Geheimnis-Liste bleibt nach einer Eingabe oder Ablehnung offen und steht auf dem bearbeiteten Eintrag (Zurück verlässt sie).
- Tests lokal grün: `test-secrets.sh` 62/62, `test-settings.sh` 272/0, `test-update.sh`, `test-secrets-tty.sh` 11/11. Rotation, Update, Rollback im Swarm unverändert (`swarm-deploy.sh` und `secret_apply` nicht angefasst).
- CI: neuer Schritt „Key paste in a real terminal“ (tmux, whiptail, 2 Versuche je Fall).

## 11.12.2026: Deploy-Vorlage, Nachbesserung 2 (Karte `7F49288E`, Abnahme f-30044b8f „Needs changes“)

- Befund 1 (Hoch): Menü „Geheimnis“ zeigte den eingefügten `.pem`/`.p8`-Schlüssel im Klartext → Einlesen mit `read -rs` (verdeckt), Rückmeldung nur „Eingabe erhalten (N Zeichen, nicht angezeigt)“; Tests in `scripts/test-settings.sh` (rot, dann grün).
- Befund 2: Mitschrift neu aufgenommen (Abschnitte 5–7, Kopf, Abschnitt 8) in `docs/belege/deploy-secrets-menue-mitschrift.md`; der Schlüsseltext erscheint nirgends.
- Befund 3: Hinweis nach der DB-Passworteingabe nennt, dass die laufende App ab `ALTER USER` bis zum Rollout ohne Datenbank ist; beides direkt nacheinander.
- Nits: „Nein“ beim Anwenden meldet „nichts ausgerollt“; Gegenprobe der Übernahmeliste auf die Deploy-Pfade und `b9a89ca4` begrenzt; `update.sh` Schritte und Schluss auf Deutsch.
- Rotation, Update, Fehlschlag, Rollback im Swarm unverändert (`swarm-deploy.sh`, `secret_apply` nicht angefasst), im Bericht der Abnahme belegt.

## 11.12.2026: Deploy-Vorlage nachgebessert (Karte `7F49288E`, f-30044b8f, Abnahme f-abb8aa1e „Needs changes“)

- Befund → Beleg:
  - Übernahmeliste ohne `scripts/swarm-deploy.sh` → `docs/DEPLOY-SECRETS.md` „Dateien für die Übernahme“ nach `git diff --name-only 1454d55d~1 HEAD` neu, `swarm-deploy.sh` genannt (3a02cd9d).
  - `setup.sh` fragte Pfad der `.p8` → fügt jetzt den Text ein (Strg-D); Antwortdatei `APNS_KEY`/`APNS_KEY_FILE`; Tests in `scripts/test-secrets.sh` (rot gegen den alten Stand, dann grün).
  - Menü „GitHubSchluessel“/`--secret-file` als zweiter Weg → gelöscht; ein Weg: Menü „Geheimnis“ oder `--secret KEY` (stdin). Tests in `scripts/test-settings.sh` (rot gegen den alten Stand, dann grün).
  - Gescheitertes Update ohne Ursache/Schritt → `scripts/swarm-deploy.sh` `migration_failed_report`; Test „failed migration“ in `scripts/test-update.sh` (erst rot).
  - „Geheimnis“ erst unter dem ersten Bild → erster Menüeintrag; Test „Geheimnis is the first entry“.
  - Mitschrift der Menüführung → `docs/belege/deploy-secrets-menue-mitschrift.md` (echtes whiptail im tmux, Docker-Attrappe).
  - Nits: „not ready yet“ vor „Done“ → eigener Hinweis; Regel 5 in der Doku ohne Zahlenrätsel.
  - Inventur und Startadresse in die Karte → Text steht in der Schlussmeldung (Todolino hier nicht angemeldet); Inhalt: `docs/DEPLOY-SECRETS.md` „Inventur“ und „Startadresse“.
- Tests lokal grün: `test-settings` 267/267, `test-secrets` 62/62, `test-update`, `test-deploy-branch`.
- Rollout/Rollback im echten Wegwerf-Swarm nachgeholt (Colima hatte wieder Platz): `docs/belege/deploy-secrets-wegwerf-swarm.md` „Nachlauf 11.12.2026“. CI auf 751048d2: CI, E2E, Pages, Deploy branch, Docker publish grün.

## 11.12.2026: E2E-Wackler `recurrence-rules:348`, `deletion-bundles:264`, `deploy-variant-a:17` (Karten `FA62133B`, `BDA44C1F`, `53A2C353`, f-16a0547d)

- `recurrence-rules` (Ursache gefunden, behoben): Läuft der Live-Refresh der Karte während eines Speicherns (`TaskPlanning.svelte`), übersprang die Antwort des Speicherns das Nachziehen der Merge-Basis (`my !== loadSeq`). Das nächste Speichern sah dann `Basis alt / lokal neu / Server neu`, meldete „zwischenzeitlich geändert“ und sendete nichts: der zweite Wochentag (Lauf 48030762520) bzw. der Monatstag ging verloren. Jetzt wird die gespeicherte Antwort in diesem Fall per `sync(saved)` eingemischt.
  - Nachgestellt: lokal gegen `sha-a9c607b` nach 7 bis 13 Läufen rot (Trace: nur zwei PUTs, Seite zeigt den Konflikttext). Neuer Test `a live refresh during a save does not turn the next weekday into a conflict` (hält das PUT vor dem Senden, löst per Fremdänderung den Refresh aus) ist ohne Fix rot und mit Fix grün; Spec danach 10× hintereinander 11/11 grün (vorher bis zu 1 Fehlschlag in 10), Vitest 1388, svelte-check 0 Fehler.
- `deletion-bundles:264` (schon behoben): Ursache war der Service Worker, der `page.route` umging (`4032add7`, 08.12. 19:47). Letzter roter Lauf 48096423040 davor; danach keiner. Lokal gegen `sha-a9c607b` 10× 5/5 grün.
- `deploy-variant-a:17` (schon behoben): Fixes `12a8886b` (Höhe des Knopfs nach Umschalten auf Handybreite) und `4104a676` (Reiterliste mit „Chat“), beide 06.12. Seitdem lief der Schritt „Deploy tab“ in 22 E2E-Läufen ohne Fehlschlag. Lokal auf dem Mac nicht zu schleifen: `atmoz/sftp` gibt es nur als amd64, dessen sshd bricht unter der Emulation ab (`prctl(PR_SET_SECCOMP)`), das Ziel meldet `deploy_unreachable`.
- Offen, nicht in diesen Karten: `autostart-setting:59` war am 11.12. 00:24 UTC einmal rot (Lauf 48677191432, im Wiederholungslauf grün).

## 11.12.2026: Assistenz-Chat mit Markdown, Karten einmal benannt, 7-Tage-Verlauf (Karte `E3B9995F`, f-fcc24891)

- PWA: Antworten des Assistenten laufen durch die vorhandene Darstellung `card/Markdown.svelte`; neu darin Kursiv, Links (nur http, https, mailto; `rel="noopener noreferrer"`), Tabellen und Überschriften bis Ebene 6. Das gilt damit auch für Kartenbeschreibung, Reviews, Rückfragen und das Handbuch. Eigene Nachrichten bleiben Text mit Chips.
- Server (`AssistantChatPrompt`): Befund „-: …“ kam aus dem Ersetzen der Kurz-IDs (gestrichen, sobald der Titel irgendwo in der Antwort stand, Projekte immer). Jetzt je Zeile genau ein Titel; die Regeln sagen dem Modell, dass die Kurz-ID als Titel erscheint. Neu im Kontext „Aktivität der letzten 7 Tage“ mit Datum (angelegt, Status, Fortschritt, Rückfragen, Reviews; je Karte/Projekt/Übersicht), nur aus den schon geprüften Projekten bzw. der Karte. Spaltenwechsel erscheinen nur, soweit sie den Status ändern (mehr wird nicht protokolliert).
- Keine API- oder Schemaänderung. Die Apple-App rendert Markdown getrennt (f-70026aa4). Wirksam nach Server-Deploy (Lino).
- Prüfungen: `swift test --filter 'AssistantChatTests|AssistantActionTests'` (rot 9 Fehler, grün 46/0), `web/tests/assistantMarkdown.test.ts` (rot 5/8, grün), `e2e/assistant.spec.ts` 21/0 mit Markdown-Fall (rot gegen alte PWA). Bilder: `docs/screenshots/assistent-markdown-e3b9995f/`.
- Aus der eigenen Abnahme nachgezogen: Zeilenumbrüche in Antworten bleiben erhalten (`375d6d35`), Links auf der Sprechblase im Dunkelmodus mindestens 4,5:1 (`a9c607b7`, vorher 4,37).
- Stand `a9c607b7`: CI, Docker publish und E2E (161 Läufe, Image `sha-a9c607b`) grün. Der E2E-Lauf auf `sha-bf96264` war nur an `autostart-setting:chromium` rot (Schalter nicht im Bild nach Sprung; lokal 3× grün, im nächsten Lauf grün).
- Offen (todo-apple, nicht hier): der Runner startet `claude` laut Kommentar an F5347950 ohne `--safe-mode` (ADR 0051).

## 10.12.2026: Deploy-Vorlage mit eingegebenen Geheimnissen (Karte `7F49288E`, f-abb8aa1e)

- Neu `deploy/swarm/secrets.sh`; `settings.sh --secret KEY` (stdin oder versteckte Eingabe) legt das Swarm-Secret selbst an, ein geänderter Wert rotiert unter neuem Namen (`_v2`, `_v3`). Das alte Secret fällt erst nach erfolgreichem Update weg, auch wenn ein Task es noch trägt (Wartezeit `SEC_RETIRE_WAIT`).
- `setup.sh` fragt keine Secret-Namen mehr, erzeugt Zufallsschlüssel selbst und prüft zuletzt `GET /` (200, HTML). Unvollständige Einrichtung: deutscher Klartext in `update.sh`, `settings.sh`, `setup.sh` und in den `${VAR:?}`-Texten der Stacks statt „parameter null“.
- `scripts/swarm-deploy.sh`: rotiertes Secret kommt vor der Migration in den Migrationsdienst (im Wegwerf-Swarm gefunden).
- Nachweise: `scripts/test-secrets.sh` 57/57 (rot vor, grün nach), test-settings 267/0, test-update, test-placement, test-deploy-branch grün; Wegwerf-Swarm (frisch, Passwort ändern, Update, Rollback, halbe Einrichtung): `docs/belege/deploy-secrets-wegwerf-swarm.md`. Inventar und Startadresse `/`: `docs/DEPLOY-SECRETS.md`; Entscheidung in `docs/ENTSCHEIDUNGEN.md`.
- Auf main (`3f6e3caf`). Offen: Server-Deploy und das Übernehmen in andere Projekte mit Deploy-Branch (Dateiliste in `docs/DEPLOY-SECRETS.md`) bleiben bei Lino.

## 10.12.2026: E2E an der Datumsgrenze (`F4DB7458`, f-e08991ac)

- Im [fehlgeschlagenen Lauf 48184897157](https://github.com/MagicalWig34653/todo/actions/runs/48184897157/job/147897219732) lief der Teststand `0ae60021` gegen das Produktimage `sha-daea83b`. Zwischen beiden Revisionen änderten sich nur Dokumentation und E2E-Tests.
- `nav-denksekunde`: Um 23:55 UTC lag die auf eine Stunde nach Teststart gesetzte Fälligkeit am Folgetag. Der Snapshot zeigte „Heute ist nichts fällig“. Lokal um 23:00 in `Asia/Tokyo` gegen dasselbe Image rot reproduziert. Die Testkarte ist jetzt überfällig und bleibt im Segment „Heute“ auch über Mitternacht sichtbar. Der Test prüft bei jedem Wechsel die Karte des Zielsegments bei weiterhin 400 ms API-Verzögerung und 250 ms Anzeige-Budget.
- `seats-team`: Um 00:06 UTC lag das 49 Minuten alte Lebenszeichen am Vortag. Der Browser zeigte „zuletzt aktiv 08.12., 23:17“, der Test erwartete nur eine Uhrzeit. Lokal mit einer Seats-Antwort für 00:06 Ortszeit rot reproduziert. Der E2E-Test setzt diese Zeit jetzt fest und prüft das Datum und die Uhrzeit des letzten Lebenszeichens.
- Gegenprobe gegen `sha-daea83b`: `nav-denksekunde` 8/8, `seats-team` 18/18. Unter Linux erschienen die beiden Segmente beim Wiederöffnen nach 10 bzw. 12 ms. Der veraltete Platzbericht wurde hell auf dem Desktop und dunkel auf dem Handy geprüft.
- Weitere lokale Prüfungen: Swift/SQLite 1.674 Tests, 39 übersprungen, 0 Fehler. Vitest 1.379 grün, PWA-Build und Svelte-Check grün (eine bestehende Warnung), drei Deploy-Skripttests und Browserlauf mit Wegwerf-SFTP/PHP grün. Alle 161 Kombinationen aus Spec und Browser unter Linux grün, sechs davon im Einzelwiederlauf einschließlich der separat gemeldeten Passkey-Suite.

## 08.12.2026: Assistent antwortet nicht trotz Runner (Karte `ECBA4F15`, f-3127f9a2)

- Ursache belegt: `~/.local/bin/todo-runner` war vom 05.12. 20:26, der Assistent-Worker kam erst mit todo-apple PR #49 (07.12.). Das Binary kannte „assistant“ nicht (0 Treffer), das Gerät meldete nur `sprache`. Ein Häkchen dafür gibt es nicht.
- Runner aus todo-apple `ae56f28` neu gebaut, fest signiert, installiert (`scripts/install-runner.sh`). Schlüsselbund-Freigabe am Mac erteilt; **der Assistent antwortet**: `runner.log` 08.12. 17:42:19Z „Assistent-Worker aktiv“, 17:42:22Z Auftrag `cc67d628` übernommen, 17:42:28Z `done`.
- PWA: Bei gekoppeltem, aber ungeeignetem Runner nennt der Assistent (auch Verwaltung › Assistent) Gerät, Fehlendes und Abhilfe. Aus der Geräteliste, ohne Server-Änderung. Bilder: `docs/screenshots/assistent-runner-ecba4f15/`.
- Prüfungen: vitest 1379/0, svelte-check 0 Fehler, E2E `assistant` 20/20 gegen Image `sha-d0859bc` (vorher rot mit „Noch kein Runner für dein Konto“). Backend unverändert.
- App (todo-apple PR #69, #71, #72): dieselbe Meldung; TodoCore 797/0, iPhone-Zustände hell/dunkel, Mac 108/0. Build 57 (0.1.1, `f7df9c1`) iOS und macOS in TestFlight: `VALID`, Gruppe „intern“, extern zuweisbar (keine externe Gruppe), „Was testen“ de-DE gesetzt.
- E2E auf `daea83b3` (Image `sha-daea83b`): 160 von 161 grün, rot nur `deletion-bundles` (Test aus `DCF70AB8`): der vorgetäuschte 500 wurde umgangen, der Aufruf lief echt durch. Testfix `serviceWorkers: 'block'`; CI-Gegenprobe gegen dasselbe Image: ohne Fix rot (Lauf 48134520888), mit Fix 5/5 grün (48134527681). Kein neuer Gesamtlauf (nur Testdatei, Merge mit `[skip ci]`). Daneben hing zweimal die Browser-Installation am langsamen Ubuntu-Spiegel.
- Offen: PWA-Meldung wirkt erst nach Server-Deploy (Lino). Nebenfund, Ursache unbelegt: der Live-Server antwortet dem Runner beim Auftrag-Holen (Sprache und Assistent) vereinzelt mit HTTP 500; der nächste Versuch klappt. Dafür braucht es die Server-Logs.

## 08.12.2026: Deploy-Reiter ohne Fehlalarm „Benötigt auf dem Server“ (Karte `3B419B1C`, f-b1e77d89)

- Bedingte Includes (`is_file`/`file_exists`/`is_readable`), `@include`, Ausschlüsse des Ziels und `*.local.php` sperren weder Abgleich noch Upload-Lauf (`DeployPHPDependencies`, `DeployRules.keepsOut`, `deploy.yaml` 1.21.0).
- Neu: `DeployRealProjectTests` prüft den Abgleich gegen den echten Kubus-Checkout (nur lesend, ohne Checkout übersprungen); `deploy-variant-a` hat den Formular-Fall mit echtem SFTP/PHP (alter Server rot, neuer grün).
- Kubus: keine Meldung mehr für eine Datei, die kein Upload bringt; die übrigen (leerer Server) sind echte Voraussetzungen.
- Nebenfund (eigene Karte): Bilderlauf von `deploy-variant-a` meldet dunkel 390 px 2,89:1 am Knopf „Wiederherstellen“, auch ohne diese Änderung.
- PR #148 gemergt (`d0859bc9`). Volle Suite 1673/0 (39 übersprungen), vitest 1371/0, CI grün. E2E auf main erst im 3. Versuch grün (Lauf 48051565475, 161 Läufe + Deploy-Reiter); Versuch 1 und 2 rot an fremden Wacklern (`recurrence-rules` FA62133B, `deletion-bundles` BDA44C1F).
- Image `ghcr.io/magicalwig34653/todo-backend:sha-d0859bc` (amd64 + arm64), Smoke beider Architekturen grün.
- `scripts/deploy-variant-a-e2e.sh` mit `E2E_IMAGE` läuft nur unter Linux (`--network host`); lokal auf dem Mac ohne `E2E_IMAGE` nutzen.
- **Server-Deploy nötig (Lino).**

## 08.12.2026: Chat 10c, Build 55 auf TestFlight, gemergt (Karte `94781A2B`, f-1367305d)

- TestFlight 0.1.1 (55), todo-apple `9acd6dc`: iOS und macOS `VALID`, Gruppe „intern“, „Was testen“ de-DE per `asc` gelesen. todo-apple PR #67 gemergt (`92e1f2d`); lokal TodoCore 782/0 (50 übersprungen), Mac 102/0.
- todo PR #142 mit main zusammengeführt (`63d8ef1a`): swift `--filter Assistant` 66/0, vitest 1369/0, `scripts/web-check.sh assistant` 19/19, `phone-call` 17/17.
- **Server-Deploy nötig (Lino):** Todolino-Server (Backend mit PWA) auf main mit PR #142 (Migration `AddAssistantMessageAction`, neuer Weg `…/action/target`). Erst dann gehen Kommentar und Auftrag aus der App. Runner unverändert.
- Nach dem Merge: CI und Docker publish auf main grün (`5143e22c`). E2E (Lauf 48030762520) 160 grün, 1 rot (`recurrence-rules` Zeile 354, nach zwei schnellen Wochentags-Klicks nur Montag gespeichert); derselbe Spec dreimal grün auf `sha-5143e22` (Lauf 48038919422). Nicht von Chat 10c berührt; Ursache offen.
- Offen: Start eines Auftrags durch das Brain (Orchestrator, Karte `D4A31014`), Gerätetest durch Lino.

## 08.12.2026: Chat 10c, Nachforderungen der Abnahme (Karte `94781A2B`, f-14e4c3aa)

- Neu in PWA und App: Zielkarte steht groß im Vorschlag, „Andere Karte“ ändert sie vor dem Senden (`POST /v1/assistant/messages/{id}/action/target`, ADR 0052); ohne Schreibrecht „… du darfst dort nicht schreiben“ mit „Rolle ‚Kommentieren‘ anfragen“; beim Ändern nur „Abbrechen“.
- Geprüft: `swift test --filter Assistant` 66/0, vitest 1369/0, `e2e/assistant.spec.ts` 19/19, CI auf `cf065f00` grün (Backend, Deploy-Skripte, PWA). App (`6e726c3`): TodoCore 782/0 (50 übersprungen), Mac 102/0, `testActions` iPhone hell/dunkel und iPad hell grün. Die volle Playwright-Suite lief nicht lokal.
- Offen: Dass das Brain einen Auftrag als Auftrag erkennt und sofort startet, ist nicht belegt; die Regel dafür liegt im Orchestrator (Brain). todo-apple hat keine App-CI. TestFlight-Build 54 enthält diese Korrekturen noch nicht; Build 55 (todo-apple `9acd6dc`, iOS und macOS) ist archiviert und **noch nicht hochgeladen**, am Upload-Tor fehlt nur `brain_gesehen` (`runtime/nachweise/todolino-apple{,-mac}-55.json`).
- Bilder: `~/Development/orchestrator/runtime/nachweise/todolino-apple-chat10c-r2/`.

## 08.12.2026: Chat 10c, Kommentar und Auftrag ans Brain aus dem Assistenten (`94781A2B`, f-14e4c3aa)

- Neu (Server und PWA, `k8/chat-10c`, ADR 0052, Handbuch 1.93.0): Der Assistent zeigt Kommentar oder Auftrag im Wortlaut; erst der Tipp sendet, mit den Rechten der Person. Auftrag = Kommentar `Auftrag ans Brain: …` an der Karte plus Notiz im Brain-Kanal, ohne Freigabeschritt. Ändern, Verwerfen, Zurückziehen, ohne Schreibrecht kein Sendeknopf. Migration `AddAssistantMessageAction`.
- Geprüft: `swift test` 1660 Tests, 0 Fehler (38 übersprungen); vitest 1369/1369 (nach Merge mit main); `e2e/assistant.spec.ts` 19/19; echter Runner + Claude + Chat-Wächter: `docs/belege/chat-10c-runner-e2e.md`. Bilder `docs/screenshots/chat-10c/`.
- Erst nach Linos Deploy prüfbar: Chat-Wächter am Live-Server (nur Projekte seiner Verbindung) und dass das Brain den Auftrag startet.
- App (todo-apple PR #67): dieselben Karten auf iPhone, iPad, Mac; TodoCore 781/0, Mac 102/0, `AssistantUITests` grün, Mac-Fensterlauf mit echtem Runner. Build 54 (0.1.1) iOS und macOS am 08.12. auf TestFlight (`VALID`, Gruppe „intern“), Nachweise `orchestrator/runtime/nachweise/todolino-apple{,-mac}-54.json`.

## 08.12.2026: Telefon freies Gespräch, Abnahme-Befunde B3 und B4 (Karte `691C652C`, f-f361a01b; nur Belege, kein Produktcode)

- B3: Der widersprüchliche Satz kam aus dem Nachbau im E2E. Neuer Satz passt zu „Zurück zur Frage“; Prüfung zuerst rot, `phone-call` 17/17, vitest 1364, svelte-check 0 Fehler. Bilder hell/dunkel, 390/1280 angesehen.
- B4: `scripts/belege-pdf.py` (neu): altes PDF rot (28 von 44 abgeschnitten), neues 44/44 vollständig.
- Belege unter `orchestrator/runtime/nachweise/`: `telefon-frei-691C652C/f-f361a01b-bilder.pdf`, `f-f361a01b-inventar.md`.
- Offen (Brain): PDF an die Karte, 6667BD3B als überholt markieren. B2 (TestFlight) war nicht Teil des Auftrags.

## 08.12.2026: HTTP 500 beim Sammel-Entscheiden von Löschanträgen (Karte `DCF70AB8`, f-fd837638; kein Deploy)

- **Ursache von Linos 500: nicht belegt.** Das Server-Log ist ungelesen (kein Zugang), und lokal erzeugt der alte Code in keinem realistischen Ablauf einen 500 (auch nicht: 150er-Bündel plus 5 weitere gleichzeitig, schreibende Agenten, Feed-Abrufe, 1 bzw. 2 Threads, MariaDB 12.3). Ob der Fix seinen Fall trifft, ist offen.
- Belegt am Code (nur mit eingebautem Datenbank-Fehler nachstellbar): `decide` fing je Eintrag nur HTTP-Fehler ab, ein Datenbankfehler machte den ganzen Stapel zu 500.
- Daneben belegt, aber **kein** 500: Schreibt ein Agent während des Bestätigens auf die Karte, brach MariaDB ab („Record has changed since last read“), der Antrag blieb mit HTTP 200 dauerhaft „failed“.
- Geändert: Konflikte wiederholen; übrige Fehler je Eintrag als `server_error` (bleibt offen); PWA nennt nach jedem Serverfehler Zahlen, der Rest bleibt dieselbe Bündelkarte. Kein App-Code, daher kein TestFlight.
- Belege: `docs/belege/dcf70ab8-loeschantraege-500.md`, Bilder `docs/screenshots/dcf70ab8/`.
- **Offen (Lino), vor dem nächsten Deploy**, auf dem Swarm-Manager, ungefiltert (die Datei kann persönliche Daten enthalten, nicht ins Repo):
  `docker service logs --timestamps --since 2026-12-08T06:10:00+01:00 todo_backend > ~/dcf70ab8-voll.log 2>&1; docker service ps --no-trunc todo_backend > ~/dcf70ab8-tasks.log 2>&1`
  (Stackname prüfen: `docker service ls`.) Fehlerstellen darin: `grep -n -i -E "warning|error|critical|fatal|action-requests" ~/dcf70ab8-voll.log`; ein Absturz steht in `dcf70ab8-tasks.log`.
- Erneuter Fehler ab dem nächsten Deploy: `docker service logs todo_backend 2>&1 | grep "action_requests.decide"` (`decide_item_failed` = ein Antrag, mit ID und Datenbankfehler; `decide_failed` = ganzer Aufruf 500). Fehlt beides trotz 500, kam der 500 nicht aus dem Endpunkt (Proxy oder anderer Aufruf).

## 08.12.2026: E2E „Server ohne OpenAI“ wackelfrei (Karte `18ADA170`, f-f987e4b3)

- Auf `432765c9` lokal 7 grün, 1 rot („Route is already handled“): der Abfang holte noch, während der Test ihn abbaute. Jetzt Antwort vorab, `phone-entry` 9/9. PR #141 ist gemergt.

## 08.12.2026: Nachforderung Telefon-Einstieg (Abnahme f-f987e4b3, Karte `18ADA170`; kein Deploy)

- B1: Bild `app-frage-zu-gespraech-*` zeigt Rückfrage und Gespräch derselben Frage nebeneinander; UI-Test prüft den Fragetext.
- B2: Bildzeilen gekürzt, PDF `docs/screenshots/18ada170/18ada170-bilder.pdf` (42 Seiten, Umbruch) selbst erzeugt und angesehen.
- B3: App nennt bei „Server ohne OpenAI“ nur diese Ursache (Todo-Apple PR #65, Test zuerst rot, PhoneEntry 8/8 hell und dunkel). B4: Web-Bild dazu, `phone-entry` 9/9.
- Offen (Brain): neues PDF an die Karte, AE52412F als überholt markieren.

## 08.12.2026: Telefon-Einstieg auch in der iPhone-App auf main, Bilder neu (Karte `18ADA170`, f-f987e4b3; kein Deploy, kein TestFlight)

- Befund: Der App-Einstieg fehlte auf dem App-main. Jetzt Todo-Apple PR #64 (`3549b95`); Details im STATUS des Apple-Repos.
- PWA auf `b8e4e7ce`: `scripts/web-check.sh phone-entry question-overflow phone-call` grün (8/8, 7/7, 16/16; vitest 1358).
- Bilder und Inventar: `docs/screenshots/18ada170/INVENTAR.md`. Offen (Brain): an die Karte hängen, alte Anhänge als überholt markieren.
- Lehre: „Ist auf main“ je Repository prüfen (PWA-PR gemergt heißt nicht App gemergt).

## 08.12.2026: Telefon, Abnahme f-728de967 behoben (Karte `691C652C`; kein Deploy)

- Nach dem Verbinden kurzer Ton und Zuhören; offene Fragen erst auf Wunsch. Antwort mit gehörtem Satz, auch bei Auftrag und Ablehnung; Fragekarte weicht der Antwort („Zurück zur Frage“). `voice.yaml` 1.8.0.
- Lokal: Sprach-Tests 57/57, vitest 1359, svelte-check 0 Fehler, E2E `phone-call` 17/17 und `phone-entry` 8/8.

## 12.12.2026: Erster Besuch „Für dich“ vorgeladen (Karte `0923C344`, f-09664d87, Branch `k1/pwa-denksekunde`; nur PWA, kein Deploy)

- Ursache (gemessen, Desktop 1280 px, API 400 ms verzögert): erster Besuch von „Für dich“ = zwei Round-Trips nacheinander (Feed + Zuständigkeiten, dann offene Fragen und Reviews). Netzwerk, nicht Bundle oder Render.
- Fix: `primeArea` (Sidebar: Zeigen/Fokus/Drücken, Handy-Tableiste: Drücken) startet alle vier Lesezugriffe über das vorhandene `api.prime`.
- Messung `scripts/web-check.sh nav-denksekunde` (Test „'Für dich' opened for the first time…“, Datei `PERF_OUT/nav-first-visit-*.json`): vorher (ohne Zeigen) 854 ms, nachher (nach Zeigen) 20 ms, kein Platzhalter. Zwischenstand mit nur zwei vorgeladenen Zugriffen: 430 ms (zweiter Round-Trip blieb) – daher die Erweiterung.
- Rot zuerst: `tests/areaPrime.test.ts` ohne Modul rot; E2E mit nur zwei Zugriffen rot (430 ≥ 250).
- Prüfungen lokal: vitest 1391/1391, `npm run check` 0 Fehler, Playwright nav-denksekunde 9/9, navigation, for-you, cold-start-requests grün.
- Grenze: Handy hat kein Zeigen; das Drücken liegt nur etwa 50–100 ms vor dem Klick, der Gewinn dort ist klein. Offen: kein TestFlight-Build (reine PWA, Apple-App unverändert).

## 08.12.2026: PWA ohne „Denksekunde“ beim Unterseitenwechsel (Karte `0923C344`, f-7d9f1d65, Branch `k5/pwa-denksekunde`; nur PWA, kein Deploy)

- Stand: ein gemeinsamer Zwischenstand (`web/src/lib/viewCache.ts`) für alle Unterseiten; Regeln in `ENTSCHEIDUNGEN.md`.
- Messweg: `scripts/web-check.sh nav-denksekunde` (lokales Backend, SQLite, Chromium ohne CPU-Drossel, jede API-Antwort 400 ms verzögert, Klick bis Inhalt je Frame; Werte in `PERF_OUT/nav-pages-<Breite>-<Label>.json`). „Wieder“ = zweiter Besuch, ms bei 390 / 1280 px, vorher = `origin/main`, beide mit `-g "px\)"` unter gleichen Bedingungen (im vollen Spec-Lauf wirkt die 4-fache CPU-Drossel des Handy-Tests weiter, dann nachher 9–42 ms):

| Unterseite | vorher | nachher | Ursache |
|---|---|---|---|
| Board (Überblick) | 10 / 11 | 7 / 10 | hatte schon einen Speicher; jetzt der gemeinsame |
| Fragen | 3 / 3 | 3 / 3 | wie Board |
| Reviews | 3 / 3 | 3 / 2 | wie Board |
| Jetzt | 439 / 497 | 21 / 22 | startete leer, wartete auf `overview/now` |
| Projekt | 431 / 480 | 6 / 5 | leerte Karten und Spalten bei jedem Öffnen |
| Karte | 426 / 471 | 9 / 10 | `data = null` bei jedem Öffnen |
| Für dich | 837 / 866 | 5 / 4 | startete leer, zwei Round-Trips nacheinander |
| Aktivität | 422 / 437 | 10 / 7 | Liste bei jedem Öffnen geleert |
| Plätze | 414 / 428 | 13 / 19 | startete leer |
| Kosten | 411 / 431 | 20 / 19 | startete leer |
| Brain | 415 / 1528 | 5 / 16 | startete leer |

- Erster Besuch unverändert rund 420–500 ms (ein Round-Trip). Projekte, Suche, Einstellungen waren schon unter 30 ms.
- Belege (390 px, hell/dunkel, API 600 ms verzögert, Bild rund 100 ms nach dem Tippen): `docs/belege/0923C344/` (Bildfolgen und Handy-Video).
- Prüfungen lokal 08.12.: `npm run check` 0 Fehler, vitest 1363 grün, alle 120 Playwright-Specs (Chromium, frisches Backend je Spec) grün; K3 vorher rot belegt (ohne Verfallen: „answered question came back“; ohne Verwerfen: gelöschte Karte blieb stehen).
- Offen: kein Deploy; kein TestFlight-Build (reine PWA-Änderung, die Apple-App ist unverändert).
- Rückschritt-Wächter: dieselbe Spec verlangt beim zweiten Besuch unter 250 ms ohne sichtbaren Platzhalter (Spielraum für CI; alles Netzabhängige braucht mindestens 400 ms).


## 08.12.2026: Telefon, Ereignisse von OpenAI der Reihe nach (Karte `691C652C`, f-728de967)

- E2E auf main war zweimal rot (`phone-call`: freie Antwort fehlte; Z10 blieb auf „Brain spricht“): `ws.onText` startete je Meldung eine eigene Task, sie überholten sich. Jetzt eine Warteschlange; nur Werkzeuge laufen daneben (sie warten ggf. auf ein späteres Transkript).
- Lokal: Sprach-Tests 55/55, `scripts/web-check.sh phone-call` 3× 16/16, `phone-entry` grün.

## 08.12.2026: Assistent PWA fragt vor „Gespräch löschen“ (Karte 9D693C74, f-eed136c9)

- Neu: Rückfrage in der Gesprächszeile (`AssistantHistory.svelte`); gelöscht wird erst nach „Gespräch löschen“. Kein Backend-, Vertrags- oder App-Change.
- Geprüft: `e2e/assistant.spec.ts` zuerst rot (Rückfrage fehlte), dann 15/15 gegen Backend-Image `sha-ddc2426` mit Datenbank (`E2E_WEB_ROOT=<Build> scripts/e2e-ci.sh <Image> assistant:chromium`); `npm test` 1358/1358, `npm run check` 0 Fehler.
- Bilder: `docs/screenshots/chat-10b/assistent-gespraech-loeschen-*`. Nächster Schritt: keiner; kein Deploy.

## 05.12.2026: Runner-Lauf bekommt ein kurzlebiges MCP-Token (Karte `C68A66E3`, Teil Server, f-3689c4c9, Branch `k5/runner-mcp-token`; kein Deploy)

- Der Claim eines Auftrags liefert einmalig `mcpToken` (Bearer für `/mcp`), gebunden an Lauf und Projekt; Details und Grenzen in `docs/ENTSCHEIDUNGEN.md` und `contracts/agents.yaml` (`Run.mcpToken`). Technik: verborgener `OAuthGrant` mit `run_id` (Migration `AddOAuthGrantRunID`), `RunMCPToken.isLive` prüft in `/mcp` jede Anfrage.
- Tests: `RunMCPTokenTests` (rot 19:02: 6 von 6 ohne Token; danach grün).
- 07.12. (f-7e46417d): `origin/main` (`c7e85274`) eingemergt. Konflikt `MCPController`: Ressourcenprüfung (voll oder Dot) aus main plus `RunMCPToken.isLive`; ein Lauf-Token gilt damit nicht an `/mcp/dot`. Migration `AddOAuthGrantRunID` bleibt an ihrer Stelle (nur neue Spalte an `oauth_grants`, unabhängig von den neuen Migrationen aus main); `contracts/agents.yaml` ohne Konflikt. Neu aus main: `revoke_runner_binding` (`runs:write`) erreicht damit auch ein Lauf-Token, nur für sein Projekt.
- 07.12. Tests auf dem Merge `2d276231`: volle Suite SQLite 1616 Tests, 38 übersprungen, 0 Fehler; MariaDB 12.3 (eigener Wegwerf-Container) 1616 Tests, 21 übersprungen, 0 Fehler. Läufe nach Testklassen in parallele Prozesse geteilt (ein Lauf am Stück passt nicht in 10 Minuten). Kein TestFlight: reine Serveränderung, nichts an der App.
- 07.12. main erneut eingemergt (Assistent-Chat u. a., Merge `4d9c27fd`, Konflikt nur STATUS): volle Suite auf MariaDB 1650 Tests, 21 übersprungen, 0 Fehler; SQLite läuft in der CI.
- 08.12. main erneut eingemergt (21 Commits, Konflikt nur STATUS, keine neuen Migrationen/OAuth-Änderungen): betroffene Testklassen (MCP, OAuth, Agent, Voice, Pipeline u. a.) 476 Tests auf SQLite (9 übersprungen) und MariaDB (1 übersprungen), 0 Fehler; Rest in der CI.
- **Offen / nächster Schritt:** Deploy macht Lino. Danach Runner-Teil im Apple-Repo (eigene Karte „Runner: MCP-Token je Lauf nutzen“): Token aus der Claim-Antwort in die MCP-Konfiguration des gestarteten Claude-Laufs schreiben (nur im Speicher/Temp, nicht dauerhaft), nach Laufende verwerfen.

## 08.12.2026: E2E auf main, Stand nach der Nacharbeit (f-4b881c5b)

- Lauf 47928745490 auf `9b4aeb10`: Specs des Auftrags grün; rot in beiden Versuchen `phone-call` („freie Frage“), im zweiten zusätzlich `navigation` (Zeitfehler im Test zwischen 23 und 24 Uhr UTC, behoben).
- Lauf 47950328483 auf `b8e4e7ce`: nur `seats-orchestrator` rot (kurz nach Mitternacht UTC erwartete der Test die Uhrzeit ohne Datum), behoben; `phone-call` lief durch.
- Offen: `phone-call` wackelt seit PR #134 (Karte 691C652C). Vermutung, nicht bewiesen: `RealtimeProxy.swift` verarbeitet OpenAI-Ereignisse je in eigenem Task, die Reihenfolge ist nicht garantiert.

## 07.12.2026: Nacharbeit E2E-Fix (Abnahme f-4b881c5b, Karte `18182C9A`)

- Kontoliste in der Verwaltung immer sortiert (`loadAdminUsers`), Handy-Kopfzeile bei 320 px/200 % einzeilig statt dreizeilig.
- Lokal (Linux-Chromium, Image `sha-ddc2426` + PWA-Build): 12 betroffene Specs grün, svelte-check 0 Fehler, vitest 1358.
- Offen: Projektseite bei 320 px/200 % scrollt weiter waagerecht (116 px, wie vor PR #122). `phone-call` wackelt auch auf unverändertem main (2 von 3 lokalen Läufen rot, wechselnde Tests).

## 07.12.2026: Telefon, freies Gespräch (Karte `691C652C`, f-728de967; kein Deploy)

- Im Gespräch kann man jetzt frei fragen („Wie steht es?“) und etwas ans Brain geben; Antwort erscheint als Text und in #brain. Ist/Soll und Vorschläge mit Kosten: `docs/telefon-t2/FREIES-GESPRAECH.md`. Vertrag `voice.yaml` 1.7.0.
- Beim echten Test gefunden und behoben: Überholt „response.done“ ein laufendes Werkzeug, forderte der Server die gesprochene Antwort nie an (Stille).
- Lokal: volle Suite 1618 Tests (36 übersprungen, 0 Fehler), danach Sprach-Tests 55/55 mit dem neuen Reihenfolge-Test; vitest 1358, svelte-check 0, E2E phone-call 16, phone-entry 8; App gegen echten lokalen Server (`scripts/smoke-telefon.sh`) grün.
- Offen: Server-Deploy (Lino), sonst ändert sich in der App nichts. Vollständiger Gesprächstext zum Aufklappen fehlt noch (eigene Karte). Nicht mit echtem OpenAI geprüft (Stand-in).

## 07.12.2026: Handbuch-Version nur noch an einer Stelle geprüft (Karte `507937F2`, f-edadc6dd; kein Deploy)

- `AgentManual.version` ist eine Konstante; Tests lesen sie, nur `testEmbeddedManualIsCurrent` gleicht sie mit `docs/agent-manual.md` ab. Neue Version: Kopfzeile, `scripts/embed-agent-manual.sh`, Konstante. Verhalten unverändert.
- Nachweis: PR #132, Merge `4c589d00`; lokal 1644 Tests (38 übersprungen, 0 Fehler), PR-CI grün. Der Lauf auf main zum Merge fehlte (Störung bei GitHub Actions), dieser Commit stößt ihn neu an.

## 07.12.2026: E2E auf main wieder grün (nach PR #122, Karte `18182C9A`, f-4b881c5b)

- Vier rote Chromium-Specs: `account-lock`, `assistant`, `question-overflow`, `voice-privacy`. Drei Produktfehler behoben, siehe entscheidungen.md.
- `assistant` ist nur unter Linux rot (klassischer Scrollbalken); lokal im Container `mcr.microsoft.com/playwright:v1.65.0-noble` nachgestellt.
- Lokal (Linux-Chromium-Container, Image `sha-f460274` + neuer PWA-Build): die vier Specs und 13 angrenzende grün (`assistant` 15/15), svelte-check 0 Fehler, vitest 1357.
- Gemergt mit PR #131 (`43acb3d`); E2E auf main grün: https://github.com/MagicalWig34653/todo/actions/runs/47887551280
- Offen: Projektseite bei 320 px und 200 % Schrift scrollt waagerecht (Kopfzeile und Reiter; auch ohne „Assistent“ 112 px, mit 288 px). Kein Test, eigene Karte.

## 07.12.2026: Chat 10b auf aktuellen main (nach PR #113), Kopfzeile geteilt (Karte `18182C9A`, f-958c4608)

- Merge ohne Verlust: Seitenleiste und Handy-Kopfzeile tragen „Assistent“ und „Mit dem Brain sprechen“; Kopfzeile siehe ENTSCHEIDUNGEN.md.
- Lokal: svelte-check 0 Fehler, vitest 1357, `assistant` 15/15, `phone-entry` 8/8, `phone-call` 15/15, `sidebar-attention` grün. 10b-Bilder neu erzeugt.
- B1 entschieden (Brain, 7B4DCABF, ENTSCHEIDUNGEN.md): Der Apple-Teil ist Karte F23E453D. Bis dahin ist §10.10 („Tipp öffnet das Gespräch“) nicht erfüllt.

## 07.12.2026: Chat 10b, Assistent in der Seitenleiste über den Runner (Karte `18182C9A`, Konzept `8085EBED` §10, f-958c4608, Branch `k6/chat-10b-pwa`, PR #122; kein Deploy)

- **Gebaut:** Server `Sources/TodoKit/AssistantChat` (Gespräche, Warteschlange mit Lease/Generation, Zugangsliste, Anfrage „Bei Lino anfragen“, Prompt-Bau mit den Rechten der fragenden Person, Ablauf nach 24 h), REST `/v1/assistant/*`, Verwaltung `/v1/admin/assistant-access`, Runner-API `/v1/runner/assistant/*`, Vertrag `contracts/assistant-chat.yaml`, ADR 0051. PWA: Umschalter in der Seitenleiste, rechte Spalte 380 px (Handy bildschirmfüllend), auch neben der offenen Karte, Zustände aus §10.12, Verwaltung unter Konten. Runner (todo-apple, PR #49, `9644f92`): `AssistantWorker`, Fähigkeit `assistent`, `claude --safe-mode --no-session-persistence`.
- **Zugang:** nur Einträge der Assistentenliste (Verwalter-Merkmal allein reicht nicht). Die Migration und eine neue Installation tragen den ersten Verwalter ein; Lino trägt Vaty ein.
- **Freigegebener Runner (§10.6):** Häkchen „Auch für die anderen Konten antworten“ (Verwaltung › Dein Runner). Er beantwortet dann alle Konten der Liste, jede Frage nur mit den Rechten der fragenden Person; auf dem Rechner bleibt nichts gespeichert.
- **Mitteilungen:** Push-Kategorie `assistant` (Anfrage an Verwalter, Entscheidung, Antwort nach mehr als 20 s); offene Anfragen stehen in „Für dich“.
- **Belege:** echter Ablauf mit echtem Runner und claude: `docs/belege/chat-10b-runner-e2e.md`; Bilder `docs/screenshots/chat-10b/` (hell/dunkel, Handy 390, Desktop 1280).
- **Tests (07.12.):** Swift alle 1625 durchgelaufen, 0 Fehler (in Teilläufen, weil ein Gesamtlauf das Zeitlimit sprengte; Vertragstest nach Versionssprung angepasst und erneut grün); vitest 1353; svelte-check 0 Fehler; E2E `assistant` 15, `project-chat` 14, `card-window` 8, `card-tabs` 11, `for-you` 3, `sidebar-attention` 6 (1 übersprungen); Runner 174.
- **Abweichungen vom Konzept:** kein Wechsel auf ein zweites Abo bei Auslastung; Mitteilung zur Antwort nur nach mehr als 20 s (nicht „App im Hintergrund“, kein Sprung ins Gespräch); `#` nur mit Projektbezug.
- **Offen:** Kein TestFlight: Die Änderung enthält keinen App-Code, und der Server ist nicht deployt. Das Limit-Format der claude-CLI ist nur an Textformen geprüft. Kommentieren und Aufträge ans Brain sind 10c.
- **Offen bis Karte F23E453D (Abnahme f-958c4608 B1, Brain-Entscheidung 7B4DCABF, Konzept §10.10):** Die Mitteilungen des Assistenten kommen als APNs in die Apple-App. Die App kennt weder Assistent noch Anfrage, ein Tipp öffnet sie nur allgemein; Antwort und Anfrage findet man bis dahin in der PWA (Seitenleiste „Assistent“, „Für dich“).
- **Nächster Schritt:** Abnahme, Merge PR #122 und todo-apple #49, Server-Deploy (Lino), danach neuen Runner auf Linos Mac installieren und freigeben.

## 07.12.2026: Nachtrag Telefon-Einstieg, Umbruch bei 200 % Schrift (Karte `18ADA170`, f-9d040173)

- PR #113 ist gemergt (`c7e85274`). Der E2E auf main war rot: `question-overflow` „For you: 200% font size“, der Knopftext an der Rückfrage wurde abgeschnitten.
- Fix: Knopftext bricht an Karten und in der Seitenleiste um (`PhoneEntryButton.svelte`). Lokal erst rot nachgestellt, dann `question-overflow` 7/7 und `phone-entry` 8/8.
- Lehre: Wer ein Bauteil auf „Für dich“ setzt, lässt vor dem Merge auch `question-overflow` laufen.

## 07.12.2026: Telefon-Einstieg auf aktuellen main, PR #113 (Karte `18ADA170`, f-9d040173; kein Deploy, kein TestFlight)

- main dreimal eingemergt (`63e8fa26`, `5a5f71d7`, `1822e32f`; zuletzt PR #124, `phone-entry` 8/8 und `phone-call` 15/15 danach grün). Konflikt `phoneCall.ts`: `PhoneFocus`/`entryState` von hier, Fehlerarten (`PhoneFailure`) von main.
- Merge-Bruch behoben: die neuen Fehler-Tests aus main klickten den entfallenen Knopf „Gespräch beginnen“; sie gehen jetzt über den Einstieg.
- Bilder (R1): `phone-entry` nimmt ein Bild nur mit sichtbarem Motiv auf und lehnt byte-gleiche ab (rot belegt an `entry-sidebar-macoffline-light-390.png`). Inventar: `docs/screenshots/18ada170/INVENTAR.md`.
- `scripts/web-check.sh`: `E2E_REALTIME_PORT` verschiebt die Ports des OpenAI-Stands-ins (18092 war von einem fremden Container belegt).
- N2: am Mac reicht der Hinweis (`docs/ENTSCHEIDUNGEN.md`), Mac-Gespräch ist Karte `1F4B74F6`.
- Voller `swift test` lief lokal nicht durch (Last bis 90, nach 20 min abgebrochen); die volle Suite belegt die PR-CI.

## 06.12.2026: Telefon, sichtbarer Einstieg „Mit dem Brain sprechen“ (Karte `18ADA170`, f-2fd85630, Branch `k2/telefon-0612-einstieg`; kein Deploy, kein TestFlight)

- Fertig: PWA-Einstieg (Seitenleiste, Kopfzeile, offene Rückfrage mit `focus`), Zustände nicht freigeschaltet / Server nicht eingerichtet / Grenze erreicht / Mac offline; Backend `focus`, `routeConfigured`, `brainReachable` (`contracts/voice.yaml`). App (Repo ~/Development/Xcode/todo, Worktree `k2-telefon-einstieg-app`): `PhoneEntry.swift`, Knopf über dem Tab-Balken, Knopf an Rückfragen.
- Nachweise: `swift test` 1575 Tests, 0 Fehler; vitest und svelte-check ohne Fehler; Playwright `phone-entry` 7/7 (erst rot gegen alten Build), `phone-call` 10/10 dreimal (Szene 06 an das neue Verhalten angepasst); TodoCore-Tests 0 Fehler; `PhoneEntryUITests` 6/6 auf iPhone 18 Pro iOS 27.0 (erst 3 rot: Tab-Balken verdeckte den Knopf, Hinweis-Label), hell und dunkel.
- Offen: Einstieg in der Mac-Seitenleiste (Gesprächsansicht gibt es nur auf iOS); echtes Gespräch ist Karte 484EFAA9; iOS-Verbindungsfehler AB95EE20 nicht Teil dieser Karte.

- Nachforderung (Abnahme Runde 1/2, 6.12. 20:40–21:10): PWA `f85a8f7b`: Knopf auch bei Freitext-Rückfragen in „Für dich“, „Mac offline“ in der Handy-Kopfzeile (bei 320 px nur Symbol), ein Knopf auf #brain, Zustandstexte wie in der App, 0-€-Grenze als Satz statt „0 € von 0 €“. App `ce1f9c5` (k2/telefon-0612-einstieg-app): Mac-Seitenleiste mit Eintrag und Erklärung (Gespräch dort noch nicht möglich), Frage-Knopf ohne Antwort-Optik, undurchsichtige Leiste, 0-€-Satz. Tests: phone-entry 8/8, vitest 1283, `PhoneEntryUITests` 7/7, Mac-Build grün.
- Offen: Bilder an der Karte (Todolino-Werkzeuge in dieser Sitzung nicht autorisiert; Brain hängt an); Playwright-Specs laufen nicht in der PR-CI (nur in e2e.yml gegen das Image); „zuerst rot“: Lauf gegen alten Build in dieser Sitzung (phone-entry rot), kein Protokoll abgelegt; flaky `phone-call` (Mikro-Chunks > 3) einmal in vier Läufen.
- Runde 3 (Restauftrag nach Rundengrenze, 6.12. 21:15–22:05), Befund → Commit/Beleg:
  - B1/S2 Mac-App → App `02879b4`: Eintrag „Mit dem Brain sprechen“ mit sichtbarem Hinweis „Am Mac noch nicht möglich …“ (Zwischenstand, Mac-Gespräch offen bei Lino); Bild `mac-window-e2e.sh` hell/dunkel.
  - B2/S3 Rückfragen ohne Vorschläge → PWA `f85a8f7b` (Für dich, Freitext), App `02879b4` (Braucht dich: jede Rückfrage); Live-UI-Test erst rot (Log `rot-app-live-frageknopf.log`), dann 8/8 hell und dunkel.
  - B3 Bilder an der Karte → nicht erledigt: Todolino in der Session nicht autorisiert; Inventar mit „Hier prüfen“ je Bild, Anhang „Brain“.
  - B4 Mac offline Handy-PWA → `f85a8f7b`/`2e8b52cc` (Zeile in der Kopfzeile; unter 360 px Warnpunkt plus Screenreader-Text, sichtbarer Text dort offen).
  - B5/B6 Wortlaut, „0 € von 0 €“ → `f85a8f7b`, App `ce1f9c5`.
  - B7 Leiste durchscheinend → App `ce1f9c5`. B8 Frage-Knopf wie Antwortoption → App `ce1f9c5`/`02879b4` (Umriss, Markenfarbe, Trennlinie).
  - B9 doppelter Knopf auf #brain → `f85a8f7b`. B11 „Tippen für Details“ → `2e8b52cc`. B12 PWA „nicht eingerichtet“ → kein neues Bild (App-Bild 10 vorhanden).
  - B10/S6 zuerst rot → PWA: neue Spec gegen Stand `fb1239a2` rot (Log `rot-phone-entry-alter-stand.log`, erster Test scheitert, Rest seriell nicht gelaufen); App: Live-Test rot vor dem Knopf in „Braucht dich“. Playwright läuft weiter nicht in der PR-CI (nur `e2e.yml`).
- Selbstabnahme am Stand `2e8b52cc`/`02879b4`: Bilder angesehen (PWA Für dich 390/1280 hell/dunkel, iPhone Live 01/05 hell/dunkel, Mac hell/dunkel). Offen: Bilder nicht an der Karte, Mac ohne Gespräch (Lino), iPad ungeprüft, unter 360 px „Mac offline“ nur als Punkt, Mac-Seitenleiste im Dunkelbild hell (bestehendes Verhalten, nicht diese Karte).

## 07.12.2026: Dot-Sprachprofil `/mcp/dot` (Karte `29C9D538`, Branch `k7/dot-sprachwerkzeuge`; kein Deploy)

- **Stand:** sechs deutsche Werkzeuge, Speichern erst nach Ja mit „per Dot“, kritische Aktionen gesperrt, Rechte je Person und Verbindung, Protokoll `dot_calls` (`MCPDotTools.swift`, Migration `CreateDotCalls`). PR #112 (Annotationen, `docs/dot/ANBINDUNG.md`) ist Grundlage.
- **Tests:** `DotProfileTests` zuerst rot, dann grün; `scripts/dot-e2e.sh` mit dem offiziellen MCP-Client (Python `mcp` 1.28.1), läuft im CI-Job Backend.
- **Offen (Karte `51779C08`):** öffentliche HTTPS-Adresse, Deploy, echter Durchlauf mit ChatGPT (DCR-Methode L11, Karte AAA3A830).

## 07.12.2026: Rollenanfrage-Mitteilung folgt „Inhalte anzeigen“ (Karte `F62DE324`, Branch `k7/rollen-push-inhalt`; kein Deploy)

- **Stand:** `roleRequestText` beachtet `showContent` (Frage B547FA58): aus = nur Titel „Eine Rollenanfrage wartet auf dich“. Empfänger, Kategorie und Tippziel unverändert; Apple-App unverändert (Karte `7BB1167B` liegt).
- **Tests:** `RoleRequestPushTests.testWithoutShowContentTheTextOnlySaysThatARequestWaits` zuerst rot (2 Fehlschläge), dann grün.

## 07.12.2026: Telefon, Abnahme f-1d429d18 (Karte `EC801178`, Branch `k8/telefon-0612-diagnose`; kein Deploy)

- PWA: Knöpfe wie die App („Erneut versuchen“, „Nachricht schreiben“), „Für den Betreiber: Code …“, Warnsymbol in Warnfarbe. E2E `phone-call` rot („Technik: Code 502“), dann 15/15.
- Selbstabnahme 7.12.: Bei „Nicht mehr angemeldet“ bot der Hauptknopf „Nachricht schreiben“ an, obwohl abgemeldet nichts geht; jetzt „Fertig“ (PWA und App). E2E rot, dann 15/15; vitest 1328.
- App: todo-apple PR #45 und #54 gemergt; Build 47 archiviert, **noch nicht hochgeladen** (Upload-Tor wartet auf die Bildsichtung des Brains). PR todo #126 (abgemeldet) gemergt.
- Offen bei Lino: Diagnose-Skript mit Sitzungstoken und Server-Deploy; die neuen PWA-Meldungen erscheinen live erst nach dem Deploy.

## 07.12.2026: Push an die Verwaltung bei Rollenanfrage (Karte `F62DE324`, Branch `k4/push-rollenanfragen`; kein Deploy)

- **Stand:** `PushTriggers.roleRequests` (Auslöser `role.requested`), `PushDelivery.deliverRoleRequest`; Empfänger mit Recht `manage` außer der anfragenden Person, Kategorie `confirmations`, Vertrag `push.yaml` 1.5.0, ADR 0021 Nachtrag. Die vier Kopien der Geräte-Sendeschleife sind jetzt eine (`fanOut`).
- **Tests:** `RoleRequestPushTests` zuerst rot (4 Tests, 11 Fehlschläge), dann grün. Swift-Suite lokal in Stücken (Zeitlimit, Maschinenlast): 1595 Tests grün oder übersprungen; `svelte-check` 0 Fehler, Vitest 1326.
- **Offen (Apple-Repo):** Die App zeigt in „Für dich“ keine Rollenkarte. Ein Tipp öffnet das Projekt; nächster Schritt dort: Karte in „Für dich“ und `TODO_ROLE_REQUEST` dorthin leiten. Die Schalterbeschriftung der App nennt Rollenanfragen noch nicht.

## 07.12.2026: Chat 10a Nachbesserung 4 (Karte `1E22D7E9`, Abnahme f-da2e60b0 Runde 3, Branch `k7/chat-10a-nachbesserung-3`; kein Deploy)

- **R4 eine Zahl auf „Für dich“:** die Zeile „Jetzt · n warten auf dich“ (`nowEntry`, `now.ts`) zählt die offene Rollenanfrage jetzt mit (`summary.pendingRoleRequests`), wie die Marke in Seitenleiste und Tableiste. Gleiche Zahl vor, mit und nach der Anfrage; Bilder `rollenanfrage-verwaltung-*` zeigen beide Zahlen (4 und 4). Nicht Teil dieses Schritts: Bestätigungen, Zugriffsanfragen und Pläne zählt nur die Marke (die Zeile weiter nicht). Die Aussage von Nachbesserung 3 „n warten auf dich zählen sie mit“ stimmt damit für Marke und Zeile.
- **R5 Vertrag:** `command-center.yaml` 1.17.0 nennt `pendingRoleRequests` bei `getCommandCenter` (summary), nicht mehr bei `getDailyBrief`; Änderungseintrag 1.17.0 ergänzt.
- **R6/R7:** Ausschnitt `karte-ohne-zugriff-*` ohne halbe Folgezeile (`shotMessage`: unten nur 2 px Rand); Kopf von `INVENTAR.md` auf Runde 3, Stand 3b9fe43a plus diese Änderung.
- **Tests (rot zuerst):** Vitest `now-block.test.ts` rot (4 erwartet, 3 erhalten), Swift `SidebarAttentionTests/testContractDescribesTheBreakdown` rot (3 Fehlschläge mit altem Vertrag), E2E `project-chat` rot (Jetzt-Zeile 2 statt 3 mit alter `now.ts`); danach Vitest 1326/1326, E2E `project-chat` 14/14, Swift grün.

## 07.12.2026: Chat 10a Nachbesserung 3 (Karte `1E22D7E9`, Abnahme f-da2e60b0 Runde 2, Branch `k7/chat-10a-nachbesserung-3`; kein Deploy)

- **R1 Rollenanfrage bemerkbar:** `summary.pendingRoleRequests` im Command-Center (`CommandCenterService`, nur Kontoebene wie `pendingAccessRequests`, zählt `ChatService.roleAsksForMe`), `attentionCount` zählt sie mit: Zahl am Eintrag „Für dich“ (Seitenleiste, Handy-Tableiste) und Label „n warten auf dich“ am selben Zeichen; nach „Rolle vergeben“/„Ablehnen“ lädt `ForYouView` die Zahl neu. Vertrag `command-center.yaml` 1.17.0.
- **Entscheidung „Mitteilung wie bei Zugriffsanfragen“:** Zugriffsanfragen haben keine Push-Mitteilung und keinen Glockeneintrag, nur Zahl, Label und Karte in „Für dich“; Rollenanfragen jetzt ebenso. Eine Push-Mitteilung an Verwalter bleibt ein eigener Schritt (Lino fragen).
- **R2 Scrollhinweis:** die Gesprächsliste (Desktop) zeigt am Rand mit weiteren Einträgen einen weichen Schatten (`.chat-scroll`, CSS-Scrollschatten, verschwindet, wenn alles passt).
- **R3 Bilder:** „Karte ohne Zugriff“ ist jetzt eine eigene Aufnahme der Nachricht mit dem Chip (`shotMessage`); keine zwei Bilder mehr bitgleich (md5 geprüft). Ersetzt: 4× karte-ohne-zugriff, 4× rollenanfrage-verwaltung, 32 Desktop-Bilder der Chat-Liste; Anhang „Brain“ in `INVENTAR.md`, die übrigen Anhang-IDs (vom Brain) unverändert.
- **S17:** Soll/Ist-Tabelle als Datei `runtime/abnahmen/f-da2e60b0-anhaenge/soll-ist.md` (Todolino war nicht angemeldet, kein `post_progress`).
- **Tests:** `testManagerSeesOpenRoleRequestsAndCanDecline` erst rot belegt (2 Fehlschläge ohne Backend-Änderung), dann grün; Vitest `oauth.test.ts`; E2E `project-chat` 14/14 (Zahl vor/mit/nach der Rollenanfrage).

## 07.12.2026 (2. Runde): Chat 10a Nachbesserung, Abnahme f-da2e60b0 (N1–N7; Branch `k7/chat-10a-nachbesserung-2`; kein Deploy)

- **Befund → Stelle:** N1 `GET /v1/me/role-requests` + `DELETE /v1/projects/:id/role-requests/:userID` (`ChatService.roleAsksForMe`), Karte „Rollenanfrage“ in „Für dich › Braucht dich“ (`chat/RoleAskCard.svelte`: „Rolle ‚x‘ vergeben“ über `putGrant`, „Ablehnen“), Protokolltext `activity.project.role.requested`, Satz an die Person korrigiert; N2 „n neu“ am Projekt ausgeschrieben, bei Zeilen mit Marke eine Summe statt zwei Teilen (`AttentionMark sum`), Eigentümer-Marke gibt Platz statt Projektname (`ProjectItem`); N3 `chat-offline-conversation` im Gespräch am Handy; N4 Bilder mit echten Projektnamen, ein Bild „Zähler am Reiter und an den Gesprächen“, Wortlaut der „Hier prüfen“-Zeilen am Bild geprüft; N5 `readerCount` in `ChatThreads` (alle Rollen); N6 „Gesendet“ direkt unter der eigenen Nachricht; N7 Schalter fest am Fuß der Spalte, die Liste scrollt darüber.
- **Neue Bilder (Nachforderung 5):** Rückfrage an dich, Karte ohne Zugriff, Karte erledigt, Rolle angefragt, Verwaltungssicht.
- **Tests:** `testManagerSeesOpenRoleRequestsAndCanDecline` (grün beim ersten Lauf, kein getrennter Rot-Lauf), E2E `project-chat` 14/14 und `sidebar-attention` grün, Vitest 1325, svelte-check 0 Fehler.
- **Offen:** keine Push-Mitteilung für Rollenanfragen. (Der Zähler in „Für dich“ kam in Nachbesserung 3.)

## 07.12.2026: Chat 10a Nachbesserung (Karte `1E22D7E9`, Abnahme f-5270e5cd, Branch `k7/chat-10a-pwa-nachbesserung`; kein Deploy)

- **Befund → Stelle:** B1 `questionForMe`/`questionHeadText` (`chat.ts`, nur `assigneeID == ich`); B2 `askedByType == Person` ohne „(Agent)“; B3 `POST/GET chat/role-request` (`ChatService.requestRole`, Tabelle `chat_role_requests`, Protokoll `role.requested`) und Knöpfe „Rolle ‚…‘ anfragen“ in `ChatConversation.svelte`; B4 `timeline`/`eventLine` (Ereigniszeilen aus `GET /v1/activity`) und `chatCardAccess.ts` („Karte ohne Zugriff“); B5 `chat_prefs.notify_mentions/notify_replies`, `PushWorker.muted`, drei Schalter in `ProjectChat.svelte`; B6 Bilder-Spezifikation legt jede Nachricht einmal in einem frischen Projekt an; B7 `AttentionMark` zeigt „Für dich“ als eine Summe, Projektzeile mit kompaktem „n neu“ neben einer Markierung; B8 `senderLine` (` · ` im Text); B9 Kopf „Alle n Personen mit Zugriff lesen mit“; B10 `ChatForYou` steht in „Braucht dich“ mit Erklärsatz.
- **Tests:** `ChatTests` (Rollenanfrage, Schalter) und `ChatPushTests` (@/Antworten je Projekt aus), Vitest `chat.test.ts`/`chatApi.test.ts` (zuerst rot: 8 und 2 Fehlschläge, dann grün), E2E `project-chat.spec.ts` und `sidebar-attention.spec.ts` mit echtem Backend.
- Vertrag `contracts/chat.yaml` 1.1.0, ADR 0050 Nachtrag, `docs/entscheidungen.md`.
- TestFlight entfällt (nur Backend und PWA; Apple-Quelltext nicht in diesem Repo, die Apple-Seite des Chats ist Baukarte 10b).
- Offen: keine Push-Mitteilung an Verwalter bei einer Rollenanfrage (sichtbar im Projektprotokoll).

## 06.12.2026: Agent zieht Anfragen zurück (Karte `5E80AD8D`, f-1e1b1ba0, Branch `k5/anfragen-zurueckziehen`; kein Deploy, keine Migration)

- **Zurückziehen:** MCP `withdraw_action_request {id}`: nur eigene Verbindung (fremde `not_found`), nur `pending` (sonst `not_pending`), danach `state=withdrawn`, nicht mehr in „Für dich“, Bündeln und Zähler; Bestätigen = 409. Die 49 `delete_attachment`-Anfragen der Brain-Verbindung sind damit zurückziehbar (nicht selbst zurückgezogen).
- **Sammelanfrage:** nicht neu gebaut, es gilt das Bündel aus Karte E0BAE513 (ein erster Entwurf wäre die zweite Lösung gewesen). Kartenübergreifendes Bündeln: Rückfrage an das Brain offen.
- Tests: `ActionRequestTests` (rot, dann grün), PWA kennt `withdrawn` (`forYou.ts`). Handbuch 1.92.0, Vertrag `action-requests.yaml` 1.4.0.
- Bilder: `docs/screenshots/anfragen-zurueckziehen/` (hell/dunkel, Desktop/Handy; E2E `action-request-withdraw.spec.ts`).
- TestFlight entfällt (nur Backend; Apple-Quelltext nicht in diesem Repo).
- Merge von origin/main (PR #114, Chat 10a): einziger Konflikt STATUS.md (beide Blöcke behalten); Handbuchversion kollidierte (beide 1.91.0), mein Eintrag jetzt 1.92.0. Lokal grün nach dem Merge: Swift ActionRequest/CommandCenter/ChatThread/Pipeline* 69, vitest 1316, E2E `action-request-withdraw` und `for-you` (Chromium, natives Backend).

## 06.12.2026: Reiter „Chat“ im Projekt (Karte `1E22D7E9`, Baukarte 10a PWA, Branch `k5/chat-10a-pwa`; kein Deploy)

- Gebaut: Reiter „Chat“ (Liste, Gelesen-Stand, #/@-Verweise, Rollen, „n neu“ in Seitenleiste, Projektliste, Tableiste und „Für dich“), Server `contracts/chat.yaml`, Mitteilungen bei @ und Antworten, Schalter je Projekt, MCP `list_chat_threads`, ADR 0050.
- Tests: Swift komplett 1584 (1 roter Test erwartete den alten Standardwert „Kommentar-Mitteilungen aus“, angepasst, dann grün); vitest 1316 grün; E2E mit echtem Backend `project-chat` 10/10, `passkey-flow` 21/21 und die Specs navigation, ui-nav, project-tabs, for-you, sidebar-attention, permissions, connection-requests, cold-start-requests grün.
- Bilder hell/dunkel, Handy 390 und Desktop 1280: `docs/screenshots/1e22d7e9/` (34 Dateien, vom E2E erzeugt).
- Offen: Knopf „Rolle anfragen“ (kein Anfrageweg im Server), Apple-App (Karte 9D7426AB), Assistent (10b/10c).

## 06.12.2026: Telefon, Soll/Ist und „Verbindung nicht möglich“ (Karten `EC801178`, `AB95EE20`, f-080b9ae2, Branch `k8/telefon-0612-diagnose`; kein Deploy, kein TestFlight)

- Stand: `docs/telefon-t2/SOLL-IST-0612.md` (13 Punkte), `docs/telefon-t2/DIAGNOSE-0612.md` (Ursache eingegrenzt, nicht live bewiesen), PWA zeigt je Fehlerart eigenen Text + Code, `scripts/telefon-diagnose.py`. App-Seite in `todo-apple`, Branch `k8/telefon-0612-diagnose-app`.
- Tests: vitest 1281 grün, E2E `phone-call` 13/13 grün (neue Fälle vorher rot), TodoCore siehe App-Repo.
- Offen: Live-Ursache braucht Linos Sitzung (PWA „Gespräch“ drücken oder Skript); Build 40 und Deploy nur mit Freigabe; `vite.config.ts` ohne `ws: true` im Dev-Proxy.

## 06.12.2026 Nachforderung f-080b9ae2 (Karten `EC801178`, `AB95EE20`, Branch `k8/telefon-0612-diagnose`; kein Deploy)

- **PWA:** 401 beim Start heißt „Nicht mehr angemeldet“ (ohne Neuversuch, wie die App); Titel je Fehlerart statt „Gespräch beendet“; Texte ohne Fachwörter (WebSocket, Proxy, Vorschaltung, Protokoll); „Noch einmal versuchen“ auf der Fehlerseite. Commits `c7aa6eae`, danach Fix und Bild „kein Netz“.
- **Diagnose:** Außenprobe ohne Token im Skript; Befund und Handlungsfolge für Lino in `docs/telefon-t2/DIAGNOSE-0612.md` (Live-Ursache weiter nicht bewiesen, braucht Linos Token).
- **Tests:** vitest 1281 grün; E2E `phone-call` 15/15 grün (neu: 401, kein Netz; Neuversuch).
- **App:** siehe Apple-Repo Branch `k8/telefon-0612-fehlertexte-app` (Fehlerblätter, Neuversuch auch nach abgebrochenem Gespräch).
- Nächster Schritt: Deploy-Entscheidung und Zoraxy-Prüfung bei Lino.

## 06.12.2026: „Denksekunde“ in den Aufgaben-Segmenten (Karte `0923C344`, f-a5984d69, Branch `k5/pwa-denksekunde`; nur PWA, kein Deploy)

- Ursache: `PlanningView` leerte beim Segmentwechsel die Liste und wartete einen Round-Trip (Platzhalter erst nach 150 ms sichtbar).
- Fix: `planningCache.ts` (letzte Antwort je Segment, beim Konto-Wechsel geleert), Anzeige sofort, frische Antwort im Hintergrund.
- Beleg: Messung Handy, API 400 ms spät: vorher 432 ms mit Platzhalter, nachher 7–9 ms ohne. vitest 1281/1281, svelte-check 0 Fehler, E2E nav-denksekunde, navigation, today-count, ui-lists, cold-start-requests, card-window, passkey-flow grün.
- Offen: Bei kalter Adresse (Neuladen) bleiben me → Daten hintereinander (je ein Round-Trip); nicht Teil dieser Karte.

## 06.12.2026: „Neu vorschlagen“ nach dem PR-Merge (Karte `5CBCED96`, Abnahme f-84961703 N1–N3, Branch `k5/deploy-neu-vorschlagen`; kein Deploy)

- **N1:** „Neu vorschlagen“ plant immer vom Standard-Branch (`reproposeRef`). `pulledBlockers` nennt einen PR nur, solange er bei GitHub offen ist; gemergt oder geschlossen: kein `pullRequest`, die Zeilen in `deploy_pulled_files` werden gelöscht (GitHub nicht erreichbar: Angabe bleibt).
- **N2:** Knopf heißt „Zusammengeführt? Neu vorschlagen“ und steht bei jeder Sperre mit Server-Änderung (auch nach dem Merge).
- **N3:** Bildunterschriften der neuen Bilder mit „Hier prüfen: …“ ohne interne Kürzel (beim Hochladen an die Karte).
- Tests: `testAMergedPullRequestIsNoLongerShownAsWaiting` (rot: `XCTAssertNil failed … pull/1`, dann grün), vitest `reproposeRef` (rot 1, dann grün; 1274 grün), E2E `deploy-variant-a.spec.ts` mit echtem Merge von PR #2 und Branch historie nach main (`scripts/fake-github-api.py` meldet gemergte PRs als closed) grün, neue Bilder `nach-merge-verlauf-*`.
- Lokal: Docker-VM-Platte voll (SFTP-Schreiben scheitert); E2E lief mit tmpfs-Volume. Fremde Docker-Daten nicht angefasst.

## 06.12.2026: UX-Schritt 6, Abnahme Runde 2 (Karte `CA6A7FE4`, f-23bb867c, Branch `k2/ux-s6-bilder-r2`; nur Bilder und Test, kein Deploy)

- N1 behoben: Die vier Bilder `vollmacht-einschalten-*` zeigen jetzt Verbindungsname, Schalter, Projektwahl und den Knopf „Vollmacht erteilen“ (höheres Fenster bei der Aufnahme, App unverändert).
- Test: `e2e/settings-pages.spec.ts` (`pictures`) prüft vor dem Bild, dass diese vier Elemente im Fenster liegen. `settings-pages` 20/20 grün lokal.
- Nits N2 bis N5 bewusst offen (freiwillig; N3 würde Bestätigungstext berühren).
- Die rote Validierung von 01:38 war ein Docker-Ausfall; Nachholen auf main liegt beim Brain.

## 05.12.2026: Sperre mit offenem Pull Request (Nachforderung f-84961703 Runde 3, Karte `6D52838B`, Branch `feat/deploy-sperre-pr-offen`; kein Deploy)

- **B1:** Ein Blocker `server_changed` eines offenen Plans nennt `pullRequest` {number, url}, wenn genau dieser Serverstand schon geholt wurde (gleicher SHA-256 wie beim Holen, gleiches Repo; `DeployUploadService.pulledBlockers`). Die Sperr-Box zeigt dann „Im Pull Request #N“ als Link statt „Als Pull Request holen“ und nennt den nächsten Schritt mit „wer“: zusammenführen auf GitHub (Schreibrecht im Repo), danach „Neu vorschlagen“ (Bearbeitungsrecht im Projekt). „Neu vorschlagen“ plant dieselben Dateien vom selben Branch (bei einem Commit: Standard-Branch), beantragt und ersetzt den alten Vorschlag. Die wartende Zeile lautet „Gesperrt: Server-Änderung liegt im Pull Request #N. Zusammenführen, dann neu vorschlagen“. Grenze: Hat das Holen die Zeilenenden umgestellt, fehlt `pullRequest`; dann nennt das Holen den offenen PR und die PWA merkt ihn sich für die Sitzung.
- **B2:** Die Dateiliste im Freigabedialog zeigt dieselben Chips wie der Verlauf. **B3:** „Nächster Unterschied“ erst ab zwei Unterschieden. **B4:** „Zurück“ heißt „Später entscheiden“, beim eigenen Vorschlag heißt „Abbrechen“ „Vorschlag zurückziehen“ (Entwurf bleibt „Abbrechen“). **B5:** „Repo“ und „Pull Request“ bleiben (GitHub-Begriffe der Zielgruppe, überall gleich verwendet; der Link öffnet den Pull Request).
- Rolle „Lesen“: Der Deploy-Reiter zeigt nur „Zum Vergleichen brauchst du das Recht „Bearbeiten““, keine Vorschläge und keine Sperre.
- Verträge `deploy.yaml` 1.20.0, `oauth-mcp.yaml` 1.39.0, Handbuch 1.89.0.
- Tests: `testALockedProposalNamesThePullRequestHoldingTheServerChange` (rot ohne Umsetzung: 3 Fehlschläge), vitest `deploy.test.ts` (rot: 2), E2E `deploy-variant-a.spec.ts` grün mit neuen Bildern: freigabe-pr-offen, verlauf-pr-offen, nach-merge-neu-vorgeschlagen, nach-merge-hochgeladen, ohne-bearbeitungsrecht.

## 06.12.2026: Schalter „Automatische Starts erlauben“ wieder in der PWA (Karte `4418B02D`, f-75211a7b, Branch `k8/autostart-schalter`; kein Deploy)

- Block oben unter Einstellungen › Agenten & Runner (`AutoStartAccount.svelte`); Hinweis an der Karte nennt den Ort und verlinkt ihn („Zum Schalter“).
- Tests: `scripts/web-check.sh autostart-setting` (rot zuerst: Schalter nicht gefunden). Bilder `docs/screenshots/autostart-schalter/`.

## 06.12.2026: Flackern, Nachprüfung 1: geöffnete Karte (Karte `82DC34E0`, f-2f32e840, Branch `t3/flackern-3`; nur PWA, kein Deploy)

- Befund 1 (hoch): In der geöffneten Karte klappte der Frage-/Review-Block nach dem Tippen zu; 1–2 s später kam an derselben Stelle der beantwortete Block (dazwischen zwei leere Chatfelder, kein „Rückgängig“). Jetzt `SettleSlot keep`: Die Bestätigung bleibt über dem Block, bis das Ergebnis ihn ersetzt. „Rückgängig“ steht in der Bestätigung (`extra`).
- Test: `e2e/card-detail-latency.spec.ts` verfolgt in der Karte zusätzlich die ganze Stelle (offener Block oder Ergebnisblock). Sie muss in jedem Bild gefüllt sein, die Bestätigung (bei Review mit „Rückgängig“) muss nach ≤ 1 s da sein.
- Befund 6: `settle` stempelt den Eintrag beim Tippen (`at`), nicht beim Zuklappen; vitest `settle.test.ts` (rot auf dem alten Stand).
- Befund 5: `design/flackern/bilder.spec.ts` hat eine eigene „Hier prüfen“-Zeile für vorher (`checkBefore`).
- Befund 2: neue Filmstreifen der geöffneten Karte `design/flackern/karte.spec.ts` → `design/flackern/<vorher|nachher>-karte-<frage|review>-<hell|dunkel>.png`. Die Video-Bildbögen an der Karte sind überholt.
- Befund 4: Der Schritt „Deploy tab against disposable SFTP and PHP servers“ war auf ea47ddbe und cc5078c6 rot, auf 99e1e25a ohne Änderung am Deploy grün (lastabhängig). Auf 99e1e25a ist stattdessen `assistant-chat.spec.ts:349` rot (Karte 8727B0D2, eigener Auftrag, nicht diese Karte).

## Nachtrag 14.12.2026 – Doppelte Helfer, Rest (Karte `090F504D`, f-583b8236; Branch `k6/parser-zusammenfuehren`, kein Deploy)

- Stand geprüft: IP-Parser, Tabellentest und Helfer sind seit `cb562a0c` (PR #55) auf main; seither keine neuen Doppel.
- Rest erledigt: `SettingsRuntime` nutzt `APNsSender.configured`; die sieben handgeschriebenen `stride`-Teillisten nutzen `chunked(into:)`. Reiner Umbau, Verhalten unverändert (deshalb kein eigener roter Test).
- Tests: gezielte Auswahl 318, 14 übersprungen, 0 Fehler. security-auditor (Sonnet): kein neuer Befund.
- Offen, vorbestehend, nicht geändert: Parser schneidet bei eingebettetem NUL ab und verwirft jede `%`-Zone ungeprüft; führende Nullen ungeprüft.

## Nachtrag 05.12.2026 (27): Telefon T2-U, PWA-Gesprächsbildschirm (Karte `C40D42B2`, f-c154d42a; Branch `t3/telefon-t2u-anzeige-pwa`, PR #42 auf PR #35, kein Deploy)

- Neu: Knopf „Gespräch“ im Kopf von #brain. Einwilligung einmal je Konto und Gerät. Gesprächsbildschirm Variante A: Kapsel mit Weg aus `route` und Verbrauch (`label` vom Server), ab 80 % orange mit Hinweis, an der Grenze Ende mit Text (Z8) und Zusammenfassung. Fragen-Karte mit Optionen, Empfehlung, Vorschlag und „Ja, speichern“ (REST `propose`/`confirm`), Weiter/Später/Erklär genauer über den WebSocket. Z0–Z11 aus `state`, Barge-in über `stop`, Z10 mit 10 s Wiederverbinden. Mikrofon PCM16 24 kHz. Texte wie Apple 48BD0E19.
- Code: `web/src/lib/phoneCall.ts` (reine Logik), `phoneAudio.ts`, `phoneSession.svelte.ts`, `components/PhoneCallView.svelte`, `i18n/de-phone.ts`; Token `--call` (Lila des Gesprächs).
- Tests: E2E `web/e2e/phone-call.spec.ts` (10 Tests, echtes Backend und PWA; OpenAI Realtime über den Stub `scripts/realtime-mock.py`, eingebunden in `web-check.sh` und `e2e-ci.sh`). Rot `e99f87c7` (neu `ba73748a`) gegen den PWA-Build ohne Umsetzung; grün 10/10 auf `88fb7505` (Lauf 05.12. ~03:50), Unit-Tests `tests/phoneCall.test.ts`, vitest 1154/1154, CI auf PR #42 grün.
- Zurückgestellt laut Entscheidung „Telefon T2, erster Ausbau“ (ENTSCHEIDUNGEN, PR #35): Weg lokal, Rückfrage bei Mac-Ausfall (Szene 03), Wechsel. Kein Serverereignis dafür; die Kapsel zeigt dann den Weg aus `route` an derselben Stelle.
- Offen: Abnahme, Merge nach PR #35, Deploy (Lino).

## 05.12.2026: Bildansicht mit Zoom, PDF-Varianten, Review-Dateien eindeutig (Karten `992DDF0D`, `BE8064D1`, f-c7fc2b1a; Branch `k5/bildansicht-zoom`, kein Deploy)

- **Bildansicht (992DDF0D):** Bilder öffnen überall (Karte, Review, Frage, Kommentare, Galerie) im FileViewer mit einem gemeinsamen Zoom-Bauteil `components/files/ZoomPane.svelte` + `lib/zoom.ts`. Start „Breite“ (nie über 100 % hinaus), feste Stufen Breite/100 %/200 %/Plus/Minus, Pinch und Doppeltipp (Touch-Events, `passive:false`), Tastatur `+ - 0`; nur das Bild zoomt (`touch-action: pan-x pan-y`, `overscroll-behavior: contain`), lange Bilder scrollen senkrecht. Schließen per Wisch nach unten, Esc, Knopf. Die Galerie nutzt den FileViewer statt Vollbild-API.
- **Wiederverwendung (Karte 98722EC1):** Die PDF-Ansicht kann `ZoomPane` übernehmen: `naturalWidth` = Seitenbreite bei 100 %, Inhalt zeichnet sich in der übergebenen `width`. Die PDF-Vorschau selbst ist nicht gebaut.
- **PDF-Varianten (BE8064D1):** `overview/VariantFile.svelte`: Bild oder PDF-Kachel mit Dateiname und Seitenzahl, Tippen öffnet im FileViewer; immer ein „Datei öffnen“-Link. Review/Variante-Anhänge gelten, `request_review` setzt Varianten-Anhänge gültig und markiert ältere Ergebnis-Anhänge der Karte als überholt (`superseded_at` aus Karte 6E62CE6E, `WorkflowService.supersedeOlderResults`); Rest unter „Ältere Anhänge (n)“; gleiche Prüfsumme wird einmal gezeigt. Handbuch 1.88.0, Vertrag command-center 1.16.0, ADR in `docs/ENTSCHEIDUNGEN.md`.
- **Tests:** E2E `image-viewer-zoom`, `review-variant-pdf` (rot zuerst, Nachweise siehe Lauf-Logs), Swift `ReviewSupersedeTests`, vitest `zoom.test.ts`. Stand dieses Eintrags: `npm run check` 0 Fehler, vitest grün; volle E2E- und `swift test`-Läufe laufen über validiere/sparsam (Maschine ausgelastet).
- **Nächste Schritte:** grüne Läufe nachtragen, Screenshots `docs/screenshots/992ddf0d/`, PR, CI prüfen.

## 05.12.2026: Reaktionen an Chat-Nachrichten statt Eingangsbestätigung (Karte `8727B0D2`, f-d91fc349, Branch `k5/chat-reaktionen`; kein Deploy)

- Neu: Tabelle `comment_reactions` (Migration `AddCommentReactions`, SQLite und MariaDB), Reaktionen `received`/`forwarded` (mit `note` = an wen, Pflicht)/`working`/`done` von Personen, Agenten und dem Server. REST `PUT/DELETE /v1/tasks/{id}/comments/{cid}/reactions/{art}`, MCP `react_to_comment {commentID, reaction, note?}`; `reactions` an der Kommentarliste (REST, `list_comments`) und an Kanalnachrichten. Verträge `collaboration.yaml` 1.2.0, `voice.yaml` 1.6.0, `oauth-mcp.yaml` 1.37.0; Handbuch 1.87.0 mit der Regel „reine Eingangsbestätigung ist eine Reaktion, keine Antwort“.
- Servereigene Quittungen sind Reaktionen: Übergabe des Assistenten (ADR 0049) setzt `forwarded` (Server, „Brain“) statt des Hinweistextes; die Sprachquittung „Verstanden, ich habe es an das Brain weitergegeben“ ist `forwarded` an der gesprochenen Nachricht statt einer Kanalnachricht (der Text bleibt die gesprochene Antwort). `assistantState` bleibt im Vertrag.
- PWA: `ReactionMarks.svelte` zeigt kleine Icons unten an der Nachricht (Karte, Frage, Review, Brain-Kanal) mit Tooltip; eigene Marken setzen und zurücknehmen. Der Hinweistext „Der Assistent hat das nicht selbst beantwortet …“ entfällt.
- Tests: Swift `CommentReactionTests` (rot: 5 Tests, 16 Fehlschläge), `ChatAssistantTests`, `VoiceBrainReplyTests` (rot: 18 Fehlschläge in 6 Tests), vitest `reactions.test.ts` (rot: Modul fehlt), E2E `comment-reactions.spec.ts`, `assistant-chat.spec.ts` angepasst. Entscheidung in `docs/ENTSCHEIDUNGEN.md`.
- Offen: (1) Apple-App zeigt die Marken noch nicht (Teilkarte im Board). (2) Der Mac-Wächter (`tools/chat_waechter.py` im Orchestrator) schreibt seine Quittung noch als Nachricht und sollte `react_to_comment` `working` nutzen.
## Nachtrag 05.12.2026: Flackern, Nachforderung (Karte `82DC34E0`, f-2f32e840; nur PWA, kein Deploy)

- **Was die Läufe zeigen** (lokal, langsames Netz, ein Nachladen läuft schon beim Tippen):
  - Review im Überblick freigeben: auf `sha-41968ca` Spur `[true, false, true, false]` (weg, wieder da, weg).
  - Frage im Überblick beantworten: auf `sha-ffb0279` dieselbe Spur; die Reiter-Zahl bleibt dabei auf 6 statt 5.
  - Frage weitergeben im Überblick: kein Zurückspringen. Auf main (`sha-a52a395`) steht aber etwa 5 s noch „Für Anna“.
    - Die frühere Spur `[false, true, false, true]` war ein Messfehler: Sie zählte „Ben“ in der offenen Auswahlliste mit. Die Spur liest jetzt nur die Zeile „Für …“.
  - „Für mich“ (beantworten, weitergeben): kein Flackern, die Ansicht übernimmt nur das neueste Laden. Weitergeben ließ die Karte dort aber über 7 s stehen.
  - Die Aussage im Review „alle drei Aktionen auf main rot“ war zu weit; richtig ist die Liste oben.
- **Fix:**
  - Die Zähler im Überblick ziehen ausgeblendete Einträge ab.
  - Weitergeben zeigt die neue Person sofort.
  - In „Für mich“ verlässt eine weitergegebene Karte die Liste sofort; das Laden läuft in einer Warteschlange.
  - Entscheidung in `docs/ENTSCHEIDUNGEN.md`.
- **Tests:** `web/e2e/no-flicker.spec.ts` mit 8 Fällen, neu Zählerprüfung (1,5 s) und Weitergeben im Überblick (Name in 1,5 s). Läufe mit `E2E_GREP` je Fall in frischer DB (`playwright.config.ts`).
  - Rot auf main: Weitergeben im Überblick („Für Anna Flacker“ statt „Ben Flacker“).
  - Grün mit Build: no-flicker 8/8, assignment 18/18, for-you 3/3, answer-no-jump 4/4, review-undo 4/4.
  - vitest 1235, svelte-check 0 Fehler.
- **HITL 18:20 auf dem Deploy `sha-24678a8` („noch da“, „Karte groß offen dauert ewig“), lokal mit diesem Image nachgestellt:**
  - Neue E2E `web/e2e/card-detail-latency.spec.ts`: Handy 390, jede Anfrage 300 ms später, echter Live-Kanal (`/v1/sync/wait`), Ben ändert direkt nach dem Tippen etwas.
    - Die Spec misst sechs Fälle: geöffnete Karte und Liste, je beantworten, weitergeben, freigeben.
    - Sie misst „Tippen → weg“, ob der Eintrag wiederkommt, ob „N warten auf dich“ in 1 s folgt und ob die Liste nach dem Schließen der Karte den Eintrag zeigt.
  - Rot auf `sha-24678a8`:
    - Geöffnete Karte: Frage weg nach 1,2–1,6 s, weitergeben 1,2–2,0 s, Review 0,9 s.
    - Nach dem Schließen zeigt die Liste dahinter den Eintrag noch bis 1 s. Das ist das „noch da“.
    - In der Liste geht ein Review weg und kommt wieder (`[true, false, true]`).
    - „warten auf dich“ bleibt alt.
  - Ursachen:
    - In der geöffneten Karte war nichts optimistisch. Frage und Review blieben stehen, bis POST, `GET question` und `GET context` nacheinander fertig waren (4 Rundreisen).
    - Listen hinter einem offenen Dialog laden nicht nach (`liveRefresh.busy`), und `settle` hielt erledigte Einträge nur 5 s ab dem Server-Ok. Nach dem Schließen zeigte die Liste den alten Stand, bis ihr aufgeschobenes Nachladen fertig war.
    - „N warten auf dich“ und die Reiter-Zahl kamen aus der Server-Zusammenfassung.
  - Fix:
    - Frage und Review in der geöffneten Karte stehen in einem `SettleSlot` und sind sofort weg.
    - `settle.release` startet die 5 s erst, wenn kein Dialog mehr offen ist.
    - `workspace.attention` zieht ab, was nach der Anfrage der Zahlen erledigt wurde (`settle.goneAfter`).
    - vitest `settle.test.ts` deckt beide Fälle ab.
  - Grün mit Build: alle sechs Fälle unter 0,3 s weg, Spur `[true, false]`, der Zähler folgt, die Liste nach dem Schließen ist leer.
  - Randbefund für `0923C344`: Einzelne Schreibzugriffe dauern in der E2E 5,5–6,5 s, wenn gleichzeitig geschrieben wird (SQLite `busy_timeout` 5 s). Der Deploy nutzt laut `compose.yaml` MariaDB. Die Oberfläche wartet nicht mehr darauf.
  - Video: `design/flackern/video-vorher.mp4` (`sha-24678a8`) und `video-nachher.mp4`, Handy 390. Skript `design/flackern/video.spec.ts`.
- **Bilder:** `design/flackern/<vorher|nachher>-<review|frage|weitergeben>-<hell|dunkel>.png`, Handy 390.
  - Je ein Bild vor dem Tippen, dann 0,5–9 s danach. Die Stelle vor dem Tippen ist rot gestrichelt, der Zähler steht unter jedem Bild.
  - Die alten Bilder `vorher-/nachher-hell|dunkel.png` sind entfernt.

## 06.12.2026 (Runde 4): PWA mobil – Labels mit langen Namen brachen nicht um, behoben (Karte `0127E0DD`, f-bca90721; Branch `fix/pwa-mobil-breite-r4`, kein Deploy)

- **Lücke der Messung:** Bisher zählte nur, was die Seite verbreitert. Text, der in einer Board- oder Übersichtsbahn über seine Karte hinauslief, war ausgenommen, und abgeschnittener Text in einer Box ebenso. Neue Messung „nicht umbrochen“ in `web/e2e/mobile-wide-card.spec.ts`: Jede Textzeile mit einer Kette ab 25 Zeichen ohne Leerzeichen darf über keine Box um sie hinauslaufen, bis zum nächsten gewollten Seitwärts-Scroller. Absichtlich mit „…“ oder line-clamp gekürzter Text zählt nicht.
- **Rot belegt (WebKit und Chromium):** Label-Chips brechen nicht um (`flex`/`inline-flex` ohne Umbruch). In der Suche („Labels verwalten“) wird die Seite 497 statt 375 px breit, auf dem Board läuft der Chip 214 px über die Karte.
- **Fix:** `max-w-full` und `[overflow-wrap:anywhere]` für die Chips in `SearchView`, `ProjectBoard`, `TaskLabels` und `QuickAdd`. `break-words` reicht nicht, weil es die Mindestbreite eines Flex-Elements nicht senkt.
- **Mehr Stellen mit Kette:** Frage- und Review-Chat, Fragetext, Label, Projektkommentar, Inline-Code.
- **CI:** `scripts/e2e-ci.sh` fährt `mobile-wide-card` jetzt in Chromium und WebKit (Firefox kann die iPhone-Emulation nicht).
- **Tests:** lokal 12/12 in WebKit und Chromium, 68 Messungen mit „nicht umbrochen: 0“. Neue Bildtests (nur mit `ZOOM_SHOTS`): Label vorher/nachher in Suche und Board, Deploy-Aktion je Datei vorher (12 px, Zoom) und nachher (16 px), jeweils markiert und mit „Hier prüfen“.

## 05.12.2026 (Runde 3): PWA mobil – lange Ketten ohne Leerzeichen (Karte `0127E0DD`, f-bca90721; Branch `fix/pwa-mobil-breite-r3`, nur Test, kein Deploy)

- **Linos Antwort auf Frage `1C9CF90B`:** „Lange Zeilen ohne Leerzeichen wurden nicht umbrochen.“
- **Nachgestellt:** `web/e2e/mobile-wide-card.spec.ts` legt eine 180-Zeichen-Kette ohne Leerzeichen (Prüfsumme + Dateiname) in Beschreibung, Liste, Kommentar, Fortschrittsnotiz, Kriterium, Unteraufgabe, Frageoptionen, Review-Text und Titel einer eigenen Karte. Gemessen bei 375 px (WebKit, Chromium, hell/dunkel): Kartenfenster (Übersicht, Verlauf, Technik), „Für dich“, Übersicht, Jetzt, Aktivität, Suche, Liste, Board, Deploy mit 335 Dateien. Überall `scrollWidth 375 / clientWidth 375`, keine zu breite Box. Derselbe Lauf auf dem Stand zur Meldezeit (`08b304c7`, vor dem 16-px-Fix) ist ebenfalls 375/375.
- **Ergebnis:** Kein Code-Fix nötig; die Ketten brechen schon um (`overflow-wrap: anywhere` in Kartentext, Chat und Notizen). Vorschauen in „Für dich“ kürzen nach wenigen Zeilen mit „…“. Die Ursache für das gemeldete Bild bleibt der iOS-Eingabezoom aus Runde 2 (live seit Build 17:56Z): Nach dem Antippen eines Feldes unter 16 px sieht man nur einen Ausschnitt; Zeilen wirken dann abgeschnitten statt umbrochen.
- **Belege:** Bildtest „long strings without break points wrap“ (nur mit `ZOOM_SHOTS=<dir>`), Bilder mit roter Markierung an der Karte.
- **Offen:** Bestätigung durch Lino auf dem echten iPhone.

## 05.12.2026: Einzelne Runner-Bindung widerrufen, Auftrag verlinkt die Karte (Karte `54374037`, f-f484c646; Branch `k6/runner-bindung`, kein Deploy)

- Server: `DELETE /v1/agents/bindings/{id}` und MCP `revoke_runner_binding` (runs:write) widerrufen eine Bindung eines eigenen Geräts. Offene Aufträge cancelled, Runs abgezäunt, Pipelines gestoppt (gemeinsame Routine `AgentService.withdraw` mit dem Besitzerwechsel). Bindung mit Verlauf bekommt `revoked_at` (Migration `AddRunnerBindingRevokedAt`), ohne Verlauf wird sie gelöscht; widerrufene Bindungen sind nicht mehr gelistet, nicht autorisiert, nicht freigebbar.
- `taskID` stand schon in der Runner-Auftragsliste (`AgentJobDTO`). PWA (Einstellungen › Agenten & Runner): Knopf „Bindung widerrufen“ mit Bestätigung je Bindung; Auftragstitel ist Link zur Karte (Kartenfenster, Deep-Link). Alter Hinweis „Bindungen lassen sich noch nicht widerrufen“ entfernt.
- Tests: `AgentBindingRevokeTests` (REST), `MCPRunToolsTests.testRevokeRunnerBindingEndsOnlyThatBinding`, vitest `agents.test.ts`, E2E `web/e2e/runner-binding.spec.ts`; Bilder `docs/screenshots/runner-bindung/` (390/1280, hell/dunkel). Handbuch 1.86.0, Verträge `agents.yaml`, `oauth-mcp.yaml`.

## 05.12.2026 (Runde 2): PWA mobil zu breit – Ursache iOS-Eingabezoom, behoben (Karte `0127E0DD`, f-bca90721; Branch `fix/pwa-mobil-breite-r2`, kein Deploy)

- **Messung je Ansicht** (375 px, iPhone-13-mini-Emulation, WebKit und Chromium, hell und dunkel; `web/e2e/mobile-wide-card.spec.ts`, Zeilen `MESSUNG` im Log): Kartenfenster beider Karten mit Übersicht, Verlauf und Technik; „Für dich“, Liste, Board; Deploy mit Vergleich (335 Dateien, lange Pfade), Diff (minifizierte Zeile, ca. 3000 Zeichen), Freigabe (335 Dateien) und Verlauf (Plan mit 335 Dateien, ausgeklappt). Überall `scrollWidth 375 / clientWidth 375`, keine zu breite Box. Die Messung zählt jetzt auch den eigenen Scroller des Kartenfensters; vorher übersah sie dort Überlauf.
- **Ursache, rot belegt:** Alle Eingabefelder hatten 12–15 px (Antwort, Kommentar, Notiz, Zuständig, Priorität, Dateisuche, Aktion je Datei). iOS Safari zoomt beim Antippen eines Feldes unter 16 px hinein und bleibt gezoomt. Die Seite ist dann breiter als der Bildschirm und wischt seitlich. Das betrifft „manche Karten“: die mit offener Frage oder Review (Antwortfeld).
- **Fix:** `web/src/routes/layout.css`, außerhalb der Layer: bei Breite unter 48rem oder Touch `input`/`textarea`/`select` mit `font-size: max(16px, 1rem)`. Mit 200 % Systemschrift wachsen die Felder mit. Folgefehler gleich mit behoben (rot belegt): Die Auswahl je Datei im Deploy-Abgleich (`max-w-[8.8rem]`) schnitt „→ Hochladen“ bei 16 px ab. Auf dem Telefon jetzt `max-w-[11rem]`; der Test misst abgeschnittenen Auswahltext in allen Ansichten.
- **Tests:** Neuer Test „every text field has at least 16 px“ (vorher rot, jetzt grün), Deploy-Test neu. Lokal grün: `mobile-wide-card` 10/10 (WebKit, Chromium), `deploy-tab` 24 grün + 2 übersprungen (beide), `question-overflow` 7/7 (Chromium; WebKit überspringt ihn wegen Passkey). Bildtest nur mit `ZOOM_SHOTS=<dir>`: Antwortfeld angetippt, roter Rahmen = was iOS nach dem Zoom noch zeigt.
- **Offen:** Frage `1C9CF90B` (wo Lino es sah) bleibt zur Bestätigung auf dem echten iPhone.

## 05.12.2026: ChatGPT als MCP-Client verbindet (Karte `D59716DA`, f-be638e80, Branch `k6/chatgpt-oauth`; kein Deploy)

- Ursache (nicht live belegt): Server-Logs und Datenbank des Live-Servers sind ohne Eingriff nicht lesbar (kein Zugang aus dieser Sitzung), OpenAI dokumentiert keine `Origin`-Header. Belegt ist nur der Kartenbefund: Grant 575C1152 „ChatGPT“ hat ein leeres `lastUsedAt`, also kam nach der Freigabe kein `/mcp`-Aufruf mit Token durch (`touch` läuft erst nach `validateOrigin` und Bearer-Prüfung). Zwei Kandidaten passen dazu, beide sind lokal nachgestellt und behoben:
  1. `Origin: https://chatgpt.com` an `/mcp` → `403` vor der Token-Prüfung. Quelle: moritzbrantner/formal-logos PR #2045 („hosted MCP clients (claude.ai, ChatGPT) send an `Origin` header … answered `403 origin not allowed`“, Fix: `https://chatgpt.com,https://chat.openai.com` zulassen). Gegenbeleg: Moonbot-Tech/MoonTerminal Issue #1433, dort trugen ChatGPTs Server-Aufrufe (`Python aiohttp`) kein `Origin`.
  2. Token-Anfrage mit `client_id` nur per HTTP-Basic → vorher `400`, weil `client_id` im Formular Pflicht war.
- Widerspruch „403 beim Erkennungsaufruf“ ↔ „Freigabeseite kam“: aufgelöst. ChatGPT findet die OAuth-Metadaten auch ohne `/mcp`: Laut OpenAI Apps SDK („Authentication“) und den Logs in #1433 fragt es `/.well-known/oauth-protected-resource` bzw. `/.well-known/oauth-authorization-server` direkt ab; diese Endpunkte prüfen kein `Origin`. Registrierung und Freigabe gehen also in jedem Fall, scheitern kann erst Token oder `/mcp` nach dem Token. Die frühere Aussage „ChatGPT ruft `/mcp` mit Origin, 403 schon beim Erkennungsaufruf“ war als Tatsache formuliert und ist zurückgenommen.
- Fix: Origins gehosteter Clients an `/mcp` (`MCPController.clientOrigins`: chatgpt.com, chat.openai.com; andere Browser-Origins weiter `403`), `client_id` am Token-Endpunkt auch per HTTP-Basic. Keine ChatGPT-eigene Projektpflicht (Lino 4.12. 14:50: „Kubus kann drinnen bleiben“); Freigabeseite unverändert. Vertrag `oauth-mcp.yaml` 1.38.0, Anleitung [CHATGPT-VERBINDEN.md](CHATGPT-VERBINDEN.md), Entscheidung in `ENTSCHEIDUNGEN.md`.
- Prüfung: Swift-Tests zuerst rot (Beleg `docs/belege/2026-12-05-chatgpt-rot.log`: 403 statt 401/200, Basic 400; am 06.12. mit den gemergten Tests gegen den Code vor dem Fix neu erzeugt, 3 Tests, 14 Fehlschläge), dann grün. E2E `chatgpt-connect` (Registrierung → Freigabe → Token → initialize → tools/list → list_projects) und `oauth-consent` über `scripts/web-check.sh`. Grüner CI-Lauf: siehe PR.
- Offen: Live-Bestätigung mit echtem ChatGPT nach Linos Deploy; erst dann ist klar, welcher der beiden Kandidaten es war.

## Nachtrag 05.12.2026: Abnahme Runde 4 zu Review-Anhängen (Karte `4667F414`, f-c08545c4; Branch `t3/review-anhaenge-4`, nur PWA, kein Deploy)

- **Bilder prüfen sich selbst:** `web/e2e/review-attachments.spec.ts` scrollt jede Szene so, dass das Versprochene ganz und unverdeckt im Bild ist, und prüft das vor der Aufnahme (Ecken per `elementFromPoint`, frei von Kopfleiste und unterer Navigation): PDF-Kachel in „Für dich“, „Seite 1 von 2“ in der PDF-Ansicht, PDF-Kachel der Übersichtskarte, Köpfe von Review und Liste.
- **Handy:** Die Review-Liste mit 11 Dateien passt nicht auf einen Bildschirm; sie steht in zwei Bildern (`liste-handy-*` Kopf, `liste-pdf-handy-*` PDF-Kachel mit „Alle 11 Dateien zeigen“).
- **Test „Erneut versuchen“:** PDF-Download schlägt einmal fehl, Fehlertext erscheint, „Erneut versuchen“ lädt beide Seiten (`pdf-page-label` „Seite 1 von 2“).
- **Nicht geändert:** PDF-Kachel wechselt beim Aufklappen die Position (Dokumente zuerst würde die vom Agenten genannte Reihenfolge umdrehen); PDF-Text am Handy klein (Zoom mit zwei Fingern).
- Lokal: review-attachments 11/11, card-window-acceptance 16/16 grün.

## 05.12.2026: Sperre auf dem Standardweg erklärt (Nachforderung f-84961703, Karte `6D52838B`, Branch `feat/deploy-sperre-standardweg`; nur PWA, kein Deploy)

- Abnahme „Needs changes“: Erklärung, Diff und „Als Pull Request holen“ standen nur im Verlauf. Neu ist `DeployLockBox.svelte`, eine gemeinsame Sperr-Box für die Verlaufskarte und den Freigabedialog. Im Dialog steht das Kästchen „Server-Änderung überschreiben“ in der Box (B1).
- Der Kasten „Vorschlag wartet auf Freigabe“ zeigt die Sperre in einer Zeile (`pendingLockText`, z. B. „Gesperrt: 1 Server-Änderung, steht nicht im Repo“) (B1).
- Die Empfehlung nennt den Weg zum Überschreiben dort, wo sie steht: im Dialog „unten … anhaken“, im Verlauf „„Vorschlag prüfen“ öffnen …“. Ohne Freigaberecht fehlt der Satz (B4).
- „Unterschied ansehen“ ist ein umrandeter Knopf mit Symbol und 44 px Höhe am Handy (B5).
- Einheitlich „Server-Änderung“: Titel, Sperrzeile, Chip und Kästchen; der Chip „Alter Stand“ heißt jetzt „Ersetzt alten Stand“ (B6).
- „Als Pull Request holen“ aus dem Dialog schließt ihn und zeigt das Ergebnis im Abgleich.
- E2E-Aufnahmen: Übergänge abgeschaltet, das Fenster wächst nur bis zur Inhaltshöhe, auch bei 1280 px (B2, B3, B8). Neue Zustände sind der Normalfall ohne Sperre, der Abgleich mit wartendem gesperrtem Vorschlag, der Freigabedialog (mit Diff) und der Zustand nach dem Pull Request (B7).

## 05.12.2026: Ein Vorschlag je Ziel, Sperre nur für Fremdes (Karte `6D52838B`, f-84961703, Branch `feat/deploy-vorschlaege-ersetzen`; kein Deploy)

- Wird ein Deploy-Vorschlag angefragt (`request_deploy`/REST), werden ältere offene Pläne desselben Ziels „überholt“ (`superseded`, `supersededBy`). Die Antwort nennt sie in `replaced`. Freigeben eines überholten Plans gibt 409 `deploy_plan_superseded`. Migration `AddDeployPlanSupersededBy`.
- Ist der Serverinhalt einer Datei eine Fassung aus dem Git-Verlauf des hochzuladenden Commits, sperrt `server_changed`/`unknown_server_state`/`server_newer` nicht mehr; Grund „older“. Das gilt für alte Stände ebenso wie für gepullte und gemergte Serveränderungen. Verglichen wird über die Git-Blob-ID (roh, LF, CRLF), höchstens 10 Fassungen je Datei und 60 GitHub-Aufrufe (`DeployHistory`). Antwortet GitHub nicht, bleibt die Sperre. Der Abgleich zeigt solche Dateien als „older“ statt „conflict“.
- PWA: Die Sperre erklärt in Alltagssprache, was anders ist, ob etwas verloren geht und was zu tun ist. Dazu kommen „Unterschied ansehen“ (Diff) und „Als Pull Request holen“. Ein überholter Vorschlag nennt seinen Nachfolger.
- Verträge `deploy.yaml` 1.19.0, `oauth-mcp.yaml` 1.35.0, Handbuch 1.84.0; Entscheidung in `docs/ENTSCHEIDUNGEN.md`.
- Tests: `DeployProposalTests` (rot 13:41: 13 Fehlschläge in 3 von 4), vitest `deploy.test.ts`, echte E2E am Ende von `deploy-variant-a.spec.ts` (SFTP-Container, GitHub-Stellvertreter mit Branch `historie`). `testOnlyOneRunPerTargetAtATime` fragt den zweiten Plan nun während des Laufs an, sonst wäre der erste überholt.
- Randbefund: `scripts/deploy-pwa-e2e.sh` (`deploy-targets.spec.ts`) ist seit dem Deploy-Reiter (`c1269a7e`, 2.12.) im ersten Test rot (`deploy-empty` fehlt) und läuft nicht in der CI. Nicht in dieser Runde behoben.

## Nachtrag 05.12.2026 – Anhang-Namen und „überholt“ (Karte `6E62CE6E` Punkte 2–4, f-3e38b50f; Branch `k6/anhang-namen-ueberholt`, kein Deploy)

- PWA-Anhänge: Name in der Mitte gekürzt (Revision und Endung sichtbar), bei Verwechslungsgefahr voll; Tooltip und Tippen zeigen den vollen Namen; „Hochgeladen TT.MM.JJJJ, HH:MM“.
- Überholt: Spalte `attachments.superseded_at` (Migration `AddAttachmentSuperseded`), REST `POST /v1/attachments/{id}/superseded`, MCP `mark_attachment_superseded`; Anhänge tragen `createdAt`/`supersededAt` (`attachments.yaml` 1.3.0, `oauth-mcp.yaml` 1.35.0, Handbuch 1.85.0, Plugin 1.9.0). PWA: Knopf „Als überholt markieren“/„Wieder gültig“, Gruppe „Überholt (n)“ eingeklappt und ausgegraut.
- Tests: `AttachmentSupersededTests` (Swift), `web/tests/attachmentNames.test.ts` (Vitest), `web/e2e/attachment-names.spec.ts` (11 ähnliche PDFs, Agent markiert per MCP, Person per PWA).
- Punkt 1 (Anhänge am Review) kam mit Karte 4667F414 (PR #58, gemergt); das Handbuch verweist im Abschnitt „Replacing a file“ auf `attachmentIDs`.
- Nach k1-Nachforderung (PR #74) gemergt: auch die Review-Kacheln (`ReviewFiles`, ab 3 Dateien) kürzen in der Mitte statt am Ende (Tooltip voller Name) und zeigen die Hochladezeit; Handbuch 1.85.0, weil main 1.83.0 und 1.85.0 belegt.
- Offen: Apple-App zeigt „überholt“ noch nicht (nur PWA beauftragt).

## Nachtrag 05.12.2026: Abnahme Runde 3 zu Review-Anhängen (Karte `4667F414`, f-c08545c4; Branch `t3/review-anhaenge-3`, nur PWA, kein Deploy)

- **B4:** Bei mehr als sechs Dateien bleibt ein PDF unter den übrigen als Kachel sichtbar; E2E „more than six files: a PDF … still shows as a tile“ (rot auf main `sha-040fc1e`, grün).
- **Kacheln:** Spalten richten sich nach der Breite des Kastens (Container-Abfrage), nicht nach dem Fenster; schmale Übersichtskarte zeigt zwei Spalten. Dateinamen brechen um (zwei Zeilen) statt abgeschnitten zu werden.
- **PDF-Ansicht:** „Erneut versuchen“ nach Ladefehler, sichtbare „Seite n von m“ unter jeder Seite.
- **Bilder neu:** viele-anhaenge (Zeile sichtbar), datei-chat (erste übrige Dateien), liste (mit PDF-Kachel), liste-alle, uebersichtskarte.

## Nachtrag 05.12.2026: Einträge flackern nicht mehr nach Aktionen (Karte `82DC34E0`, f-2f32e840; Branch `t3/flackern`, nur PWA, kein Deploy)

- **Ursache (zentral, drei Stellen im Datenfluss):**
  - `CommandCenter.refresh()` verwarf Aufrufe, solange schon ein Nachladen lief. Das Nachladen nach der Aktion fiel weg, `settle` gab den Eintrag frei, die alte Liste zeigte ihn wieder, erst die nächste Live-Aktualisierung nahm ihn weg.
  - Ein Lesezugriff, der vor oder während einer Schreibaktion startete, lieferte den alten Stand nach der Aktion aus.
  - `settle.release` gab den Eintrag sofort frei; kam eine ältere Antwort danach, war er kurz wieder da.
- **Fix:** `api.ts` liest geteilte GETs neu, wenn währenddessen geschrieben wurde (`freshRead`, höchstens 3 Versuche). `refresh()` merkt sich weitere Aufrufe und lädt danach noch einmal. `settle` hält erledigte Einträge 5 s versteckt (`HOLD_MS`); Rückgängig ruft `settle.forget`.
- **Tests:** `web/e2e/no-flicker.spec.ts` (langsames Netz, Bild-für-Bild-Spur „sichtbar ja/nein“, fünf Fälle: Review annehmen, Frage beantworten, Frage weitergeben in „Für mich“; Review annehmen und Frage beantworten im Projekt-Überblick mit laufendem Nachladen). `web/tests/freshRead.test.ts`, `web/tests/settle.test.ts`.
- **Rot auf main (lokal, Image `sha-41968ca`):** „handing a question over“ Spur `[true]` (blieb stehen); Überblick allein: „accepting a review while a refresh is loading“ Spur `[true, false, true, false]` (weg, wieder da, weg). **Grün mit Fix:** no-flicker 5/5, answer-no-jump 4/4, review-undo, assignment 18/18; vitest grün, svelte-check 0 Fehler.
- **Bilder:** `design/flackern/` (Filmstreifen Handy, hell/dunkel, vorher/nachher; Skript `design/flackern/bilder.spec.ts`).
- **Offen:** keine.

## 05.12.2026: PWA mobil zu breit, nicht nachstellbar (Karte `0127E0DD`, f-bca90721; nur Test, kein Fix)

- Neue E2E `web/e2e/mobile-wide-card.spec.ts`: iPhone-13-mini-Emulation (375 px, Touch), hell und dunkel, Chromium und WebKit. Geprüft werden Kartenfenster (Übersicht, Verlauf), „Für dich“, Projektliste und Board. Kein seitliches Scrollen, nichts ragt über den Rand, nichts wird abgeschnitten. Innen scrollende Leisten (Code, Reiter, Vorschaubilder, Board) sind erlaubt.
- Karten: ein Nachbau (lange URLs, SHA, Pfade, Codeblock, Tabelle, 1600-px-Bild) und der anonymisierte Rohtext der Kundenkarte `C13C4A58` (Fixture `web/e2e/fixtures/wide-card-c13c4a58.json`, Review mit sechs Bildern 390/955/1280 px).
- Ergebnis: 12/12 grün (WebKit 6, Chromium 6, vor und nach dem Anonymisieren). Der Fehler ist damit nicht nachgestellt; kein Fix auf Verdacht (Brain). Bleibt als Regressionstest.
- Offen: Linos Antwort auf Frage `1C9CF90B` (wo genau zu breit). Die Deploy-Ansicht (Plan mit 335 Dateien) ist ungeprüft.

## Nachtrag 05.12.2026: Nachforderung „Needs changes“ zu Review-Anhängen (Karte `4667F414`, f-c08545c4; Branch `t3/review-anhaenge-2`, nur PWA, kein Deploy)

- **B1 PDF ansehen:** Eine Ansicht in der App für alle Anhänge (`components/files/FileViewer.svelte`): Bild groß, PDF Seite für Seite (pdf.js `pdfjs-dist` 4.10.38, erst beim Öffnen geladen, liest über `/download`). Gilt an der Review, unter „Anhänge“ und im Karten-Chat; Escape schließt nur die Ansicht.
- **B5:** Jede Datei hat einen sichtbaren Knopf „Ansehen“ neben „Herunterladen“.
- **B3 Einklappen:** eine Zeile `components/files/FoldToggle.svelte` an beiden Stellen: „Übrige Anhänge der Karte (n)“ und „Übrige Dateien im Chat (n)“. Beide zählen nur Dateien, die die Review nicht nennt; Datei-Nachrichten mit genannten Dateien bleiben im Chat sichtbar.
- **Liste bleibt kurz:** Nennt eine Review mehr als zwei Dateien, zeigt `ReviewFiles` Kacheln (2/3/4 Spalten) statt großer Bilder.
- **B2/B4/B7 Bilder:** `docs/screenshots/4667f414/<szene>-<handy|computer>-<hell|dunkel>.png` für review, uebrige, liste, pdf, fuer-dich, viele-anhaenge (210 Anhänge), datei-chat. Erzeugt von `web/e2e/review-attachments.spec.ts`.
- **B6:** PR-Text #58 nennt jetzt Handbuch 1.82.0.

## Nachtrag 05.12.2026 (30): Plätze-Lagebild, Runde 5 nach Abnahme R4 f-4db85d4a (Karte `42EBA1D0`; Branch `plaetze-lagebild-5`; kein Deploy)

- A1: Mitglieder bekommen die Plätze, die das Brain nur als Zahl meldet, als Zahlen: `shared[].counts.hiddenRunning/-Free/-Blocked` (nur > 0; Vertrag seats 1.7.0, additiv; MCP-Beschreibung von get_seats ergänzt). Vatys Platzzeile = Linos bei derselben Meldung: „1 von 26 Plätzen frei · 24 belegt · 1 gesperrt · 19 davon ohne Kachel“ (7 Kacheln + 19). Keine Projekte, keine Notiz. Commit `8fda0a74`.
- Belege: Swift rot 2 Fehlschläge (alter Server), grün Seats/MCP 200 (0 Fehler); Vitest rot 1, grün 1241; svelte-check 0; E2E seats-team 18 (neu: Zeile mit hiddenRunning 19, 1 übersprungen), seats-orchestrator 9 (Vaty-Zeile), -situation 7, seats 14, -instant 8, -queue 9. 4 Vaty-Bilder an `42EBA1D0` (Build `8fda0a74`).
- Optional A2–A4 nicht angefasst; überholte Bilder (A5) und `tools/seats.py` übernimmt das Brain.

## Nachtrag 05.12.2026 (29): Plätze-Lagebild, Runde 4 nach Abnahme R3 f-4db85d4a (Karte `42EBA1D0`; Branch `plaetze-lagebild-4`; nur PWA, kein Deploy)

- N1: Platzzeile geht auf: „1 von 26 Plätzen frei · 24 belegt · 1 gesperrt · 19 davon ohne Kachel. 19 Plätze kommen nur als Zahl an, ohne Namen und Karte. Jeder Platz zählt einmal.“ „ohne Urteil des Brain“ entfällt; eine Kachel ohne Urteil heißt „ohne Einschätzung“. Gesperrte zählen jetzt in jeder Ansicht in der Zeile mit (auch Mitglieder), entgegen der früheren Auslassung aus `15E7AF83`. Commit `80a55a02`.
- N2: Ganzseitenbilder warten, bis die Seitenhöhe nach dem Laden stillsteht (vorher teils nur Fensterhöhe); neues Bild rote Zeile ohne Grund.
- N3: Fortschrittsnotiz korrigiert: Orchestrator-Seite (`idleWithWork.reason`, Notiz ohne Zählteile) ist auf Orchestrator-main `f4722f9c` noch NICHT umgesetzt; das übernimmt das Brain. Bis dahin zeigt die rote Zeile „Das Brain nennt keinen Grund.“
- N6 (Nit): unauflösbare Frage-Referenz zeigt „Die Frage dazu ist schon beantwortet oder für dich nicht sichtbar.“ statt Rohcode.
- Belege: Vitest rot 6 Fehlschläge, dann 1237 grün; svelte-check 0 Fehler; E2E seats-orchestrator 9, -situation 7, seats 14, -instant 8, -team 17 (1 übersprungen), -queue 9. 18 neue Bilder an `42EBA1D0` (Build `80a55a02`).
- Offen: N5 (Nit, schwarzer Streifen unter der Handy-Leiste im Ganzseitenbild) nicht angefasst; der angebotene Sofort-Platz zählt weiter nicht in der Zeile (frühere Entscheidung).

## Nachtrag 05.12.2026 (28): Plätze-Lagebild, Runde 3 nach Abnahme R2 f-4db85d4a (Karte `42EBA1D0`; Branch `plaetze-lagebild-3`, PR #57; kein Deploy)

- N1 Kopf eindeutig: jeder Platz zählt einmal nach seinem eigenen Urteil (Zeile „X von N frei · M belegt · davon K ohne Urteil des Brain. Jeder Platz zählt einmal.“), vier Zellen. Der Notiz-Teil „arbeitet/wartet/hängt/frei“ und „Belegt N, M arbeiten“ wird ausgefiltert (`brainNote`). Absprache mit dem Brain (Kommentar 791E3FDE, Antwort 05.12.): `idleWithWork {free, ready, reason}` nur bei freien Plätzen trotz Arbeit, `reason` darf fehlen; das Brain baut das in `tools/seats.py`. `header.verdicts` bleibt, wird nicht angezeigt. Commits `e0b5aa5b`, `75b400a2`, `57cb15ef`.
- N2 rote Zeile nennt `idleWithWork.reason`; ohne Grund „Das Brain nennt keinen Grund.“; `idleWithWork` ohne/leeren `reason` wird nicht mehr mit `invalid_seats` abgelehnt (Vertrag 1.6.0, Handbuch 1.83.0).
- N3 Auftrag „vergeben: f-…“ zeigt die Karte des Platzes/Eintrags mit dieser f-ID; „Frage XXXXXXXX-XX“ wird zur offenen Frage aufgelöst (`questionID`, Fragetext, „Frage beantworten“ öffnet sie). N5 „Kontingent“ als sechstes Sperrwort (`quota`).
- N4/N6: Handy-Ganzseitenbilder ohne verdeckende Leiste, jedes Bild mit „Hier prüfen: …“ (24 Anhänge an `42EBA1D0`, Build `57cb15ef`); Seitenleiste am Computer reicht bis unten.
- Belege: Rot lokal gebündelt (alte Serverdateien zurückgesetzt): 11 Fehlschläge; grün: Swift 265 (0 Fehler), echte Meldung 200, 24/24 Plätze, 21/21 Urteile; E2E seats-orchestrator 9, -situation 7, seats 14, -team 17, -queue 9, -instant 5; Vitest 1180; svelte-check 0 Fehler.

## Nachtrag 05.12.2026 (R3): Sofort-Platz nach dritter Abnahme (`0812C8D9`, f-1a854839; Branch `t3/k2-sofort-platz`; kein Deploy)

- Auswahl und Suche am Sofort-Platz: zuletzt geänderte Karte zuerst (`GET /v1/search?sort=recent`, `discovery.yaml` 1.1.0).
- Zustand heißt „Gewählt“ (Summenzeile „1 Karte gewählt“); „wartet“ bleibt Warteschlange und Prüfurteil. Bild „Mit Warteschlange“ mit belegtem Platz statt widersprüchlich freiem.
- Bilder neu, mit Build im Dateinamen (`docs/screenshots/sofort-platz/`); 58 ältere Anhänge an der Karte sind überholt (nicht gelöscht, Linos Entscheidung).
- Belege lokal: Suchtest erst rot, dann Swift 1503 (37 übersprungen, 0 Fehler); E2E seats-instant 9, seats 14, -situation 7, -team 17, -queue 9 (+1 übersprungen), -orchestrator 9; Vitest 1233; svelte-check 0 Fehler.
- Nach dem Einmischen von `main` (PR #83, Summenzeile) die sechs Plätze-Specs erneut grün (9, 14, 7, 17, 9 +1 übersprungen, 9), Vitest 1241; Bilder neu mit Build `343a62c2`.
- Offen beim Brain: `08F8989E` (der Orchestrator holt den Sofort-Platz noch nicht ab) und Bestätigung der Punkte „Offen vor dem Bau“.

## Nachtrag 05.12.2026 (R2): Sofort-Platz nach zweiter Abnahme (`0812C8D9`, f-1a854839; nur PWA und Texte)

- Der Sofort-Platz heißt mit Karte „Wartet auf Start“; „vergeben“ bleibt den Aufträgen ans Brain.
- Gesperrter freier Platz sagt, dass eine Wahl erst nach der Freigabe durch das Brain geht. Die Auswahl zeigt ohne Eingabe offene Karten.
- Die 8 Bilder des Builds `073d793f` an der Karte sind überholt (nicht gelöscht; Löschen entscheidet Lino).
- Offen beim Brain: `08F8989E`, Bestätigung der Punkte „Offen vor dem Bau“.

## 05.12.2026: Review nennt die anzusehenden Anhänge (Karte `4667F414`, f-c08545c4, Branch `k1/review-anhaenge`)

- `request_review` (MCP und REST) nimmt optional `attachmentIDs` (1 bis 20 fertige Anhänge derselben Karte, jeder Typ; sonst 422 `invalid_review_attachments`). Vertrag `command-center.yaml` 1.15.0, Handbuch 1.82.0, Migration `AddReviewAttachments`.
- PWA: die Review zeigt nur diese Dateien; die übrigen Anhänge der Karte sind unter „Übrige Anhänge der Karte (n)“ eingeklappt. Im Karten-Chat sind die reinen Datei-Nachrichten dann ebenfalls eingeklappt. Ohne Liste wie bisher. Apple-App unverändert.
- Tests: `ReviewAttachmentsTests` (rot: 23 Fehlschläge vor der Umsetzung), E2E `web/e2e/review-attachments.spec.ts`; Bilder `docs/screenshots/4667f414/`. Kein Deploy.

## Nachtrag 05.12.2026: Abnahme „Needs changes“ am Sofort-Platz (`0812C8D9`, f-1a854839; nur PWA und Texte)

- Die Kachel verspricht nichts mehr: Das Brain holt vergebene Karten noch nicht ab (Gegenstück `08F8989E` fehlt). Wer es baut, ändert `seats.instant.hint`/`.waiting` mit.
- Ein Wort „Vergeben“: Summenzeile „… · 0 belegt · 1 vergeben“, im Lagebild nicht gezählt.
- Ablehnung: eine Meldung mit Kartentitel; fehlgeschlagene Suche hat „Erneut versuchen“.
- Bilder am Stand nach PR #38 (Weg über „Für dich“ → „Mehr“) samt gesperrt, Suche läuft/fehlgeschlagen, Hinweis, nur lesbar: `docs/screenshots/sofort-platz/`.
- Grün: lokal Vitest, svelte-check, E2E `seats-instant` 8, `seats` 14, `-situation` 7, `-team` 17, `-queue`, `-orchestrator`; PR #60 gemergt (`e77ffa7e`), CI und E2E auf `main` grün.
- Randbefund: `seats.spec` ist mit `SEATS_REAL=1` rot (der Server ergänzt seit `seats.yaml` 1.5.0 den Kartentitel); CI läuft ohne die Variable.
- Offen: `08F8989E`; die selbst entschiedenen Punkte im ADR 0049 sind nicht bestätigt.

## Nachtrag 05.12.2026: Flake `cold-start-requests` (11 statt 10 Aufrufe) behoben (Karte `73582398`, f-f746f584; nur PWA, kein Deploy)

- **Ursache:** Kam die Antwort auf die Projekt-Einstellungen vor dem Aufbau der Projektseite an (langsames `/v1/projects`), las die Seite sie ein zweites Mal. Diese zweite Antwort startete den Lade-Effekt neu (`reload` las `display` mitverfolgt): `tasks` ein zweites Mal, solange `board` noch lief. 9 + 2 = 11.
- **Fix (`ProjectPage.svelte`):** `refreshPrefs(5_000)`; `reload` im Effekt mit `untrack` (Abhängigkeiten stehen dort ausdrücklich). Grenze unverändert 10.
- **Test:** `cold-start-requests.spec.ts`, „slow projects and board do not make the project page read anything twice“ (verzögert `/v1/projects` und `board`). Vorher rot (11 Aufrufe, Einstellungen 2×, gleiche Folge wie CI-Lauf `47326735858`), danach 20× grün, alle 40 Kaltstarts 9 Aufrufe.
- **Zweiter Test:** „a late second prefs read does not load the cards again“ (`/v1/projects` 5,5 s). Ohne `untrack` rot (`tasks` 3× statt 2×). Der Test mit erzwungener Reihenfolge prüft nur Doppellesungen: seine Verzögerungen reißen unter Last die 3-s-Kappe (1 von 20 Läufen, 16 Aufrufe ohne Dopplung). Die Grenze 10 bleibt im ursprünglichen Test.
- **Prüfung (05.12.):** Spec 20× grün (je 3 Tests); volle lokale Suite (`scripts/web-check.sh`, Chromium, natives Backend) OK: vitest 1180, alle Specs außer `mail`, `server-settings`, `review-variants-demo`, `deploy-variant-a`, `deploy-private`, `assistant-chat` (brauchen SMTP/Container). Gegenleser ohne Blocker.
- **Offen:** Öffnet jemand ein Projekt innerhalb von 5 s nach dem letzten Lesen der Einstellungen, kommt ein neu abgeleiteter Modus erst mit der Live-Aktualisierung.

## Nachtrag 04.12.2026 – Blöcke holen (Karte `491F9845`, Erwartung f-15fd813d; Branch `k1/bloecke-holen`, kein Deploy)

- Einzelne Abschnitte einer geänderten Server-Datei gehen per Pull Request ins Repo; der Rest der Repo-Datei bleibt Byte für Byte.
- REST `.../pull` und `.../pull-request`, MCP `pull_server_changes` und `open_server_changes_pr`: neues Feld `blocks` (`deploy.yaml` 1.18.0, `oauth-mcp.yaml` 1.34.0, Handbuch 1.81.0). Keine Migration.
- Wiederverwendet: Abschnittsadresse und Zeilen-Splicing des Teil-Uploads (`DeployPartialUpload`), nur in Gegenrichtung.
- PWA, Diff im Deploy-Reiter: „Diesen Abschnitt holen“; mehrere Abschnitte und ganze Dateien in einem Pull Request. Rückfrage, Commit-Nachricht und Prüfkarte nennen „einzelne Abschnitte“.
- Rot zuerst: Swift 3 Tests, 16 Fehlschläge; Vitest `deploy-branch` 1 Fehlschlag.
- Offen: Apple-App kann noch keine Abschnitte holen.

## Nachtrag 05.12.2026 – Doppelte Helfer je einmal (Karte `090F504D`, f-e53172a1; Branch `k2/helfer-zusammen`, kein Deploy)

- IP-Zerlegung nur noch in `Security/IPAddress.swift`; die drei Sperrregeln bleiben getrennt, Deploy lehnt `[…]` weiter ab.
- `boundedText`, `Array.chunked` (`SharedHelpers.swift`), `optionalString` (`MCP/JSONValue.swift`), `APNsSender.configured`. Verhalten unverändert.
- Tests: `SharedHelperTests` (vor der Umsetzung 27 Fehlschläge mit Stubs); `swift test` 1482, 37 übersprungen, 0 Fehler auf `cb562a0c`, der Merge von main danach läuft in der CI; security-auditor (Sonnet) ohne neuen Befund.
- Noch eine zweite APNs-Baustelle in `ServerSettings/SettingsRuntime.swift:130` (Datei gehört parallel PR #54), folgt nach dessen Merge.
- Offen, vorbestehend, nicht geändert: der Parser schneidet bei eingebettetem NUL ab und verwirft jede `%`-Zone ungeprüft; führende Nullen (macOS/glibc) ungeprüft.

## Nachtrag 04.12.2026 (27): Plätze-Lagebild, Nachforderung nach Abnahme f-4db85d4a (Block) (Karte `42EBA1D0`; Branch `plaetze-lagebild-2`; kein Deploy)

- Befunde → Commits (Branch `plaetze-lagebild-2` ab `8c963ba9`):
  - B1 (Server lehnt `verdict.code` ab) → `7bf311fd`: Alias code→kind, `verdict`/`history`/`header.verdicts` nachsichtig; Tests `94836f13` (`testOrchestratorReportAsSentIsAcceptedAndNormalised`, `testVerdictAndHistoryAreLenient`).
  - B2 (kein Verlauf, „vor N Min.“) → `7bf311fd` (`history`) und `6e239a44` (Verlauf aufklappbar, „zuletzt aktiv HH:MM“).
  - B3 (Vaty sieht nichts) → `7bf311fd`: `SharedSeat` mit `activity`, `verdict`, `history`, `waitingFor` bei lesbaren Projekten; Test `testMemberSeesTheSituationOfReadableProjectsOnly`, E2E `seats-orchestrator`.
  - B4/B8 (echte Felder kommen nicht an) → `7bf311fd` (Lino-Aufträge aus `queue` → `orders`, Kartentitel statt Kurz-ID) und `6e239a44` („gerade:“ aus `job`, Kopfzahlen aus `header.verdicts`, rote Zeile aus `freeDespiteReadyWork`).
  - B5 (Kontrast 3,99:1) → `6e239a44`: rote Zeile, „hängt“-Abzeichen und Zahl in `red-700`/`red-300` wie die überfälligen Fristen.
  - B6/B7 (Zählregel, Widerspruch) → `6e239a44`: Hinweis „mit „wartet grundlos““ sichtbar; Warteschlange „leer“ statt „Nichts wartet. Alle Aufträge haben einen Platz.“.
  - B9 (Kacheln nicht im ersten Blick) → `6e239a44`: Kacheln direkt unter dem Kopf, Aufträge darunter, Kopf verlinkt Überfällige.
  - B10 (Nachweise) → `446bb7e9`: E2E `seats-orchestrator` mit originalgetreuer Meldung, Bilder hell/dunkel, 390/1280, Handy ganz, Verlauf, Vaty, Leerzustände.
  - B11 → „1 erledigten Auftrag zeigen“. B12 (Ganzseitenbild) offen als Politur.
- Verträge: `contracts/seats.yaml` 1.5.0, Handbuch 1.80.0.
- Tests zuerst rot: Swift auf `94836f13` mit altem Server 8 Fehler (echte Meldung → `400 invalid_seats`), Vitest 10 rot.
- Grün nach Merge von main (05.12., `56598553` + Merge): Swift 263 (1 übersprungen, 0 Fehler), Vitest 1178, svelte-check 0 Fehler; E2E `seats-real-report` 1, `seats-orchestrator` 8, `seats-situation` 7, `seats` 14, `seats-team` 17 (1 übersprungen), `seats-queue` 9, `seats-instant` 5.
- Beleg B1: die echte Meldung von `tools/seats.py` (4.12. 23:40, unverändert) an eine Wegwerfinstanz: `PUT /v1/seats` 200, kein `invalid_seats`, 24/24 Plätze, 21/21 Urteile (`E2E_SEATS_REAL_REPORT=<datei>`, Spec `seats-real-report`).
- Offen für die Orchestrator-Seite: `orders` als eigene Liste senden (die Brücke über `queue` ist Übergang); „wartet grundlos“ in `header.verdicts` getrennt zählen.

## Nachtrag 05.12.2026: Nachforderung zu UX-Schritt 6 (`CA6A7FE4`, f-23bb867c; Branch `k2/ux-s6-nachforderung`; nur PWA, kein Deploy)

- „Agenten-Zugriff“ verbindungszentriert (Zeile je Verbindung, Schalter „Vollmacht“), Knöpfe in „Berechtigungen“ springen zum Abschnitt, eine Überschrift je Abschnitt, Konten am Handy lesbar, „Abmelden“ auf Konto, Fehlermeldungen nennen „Agenten-Zugriff“.
- Test zuerst rot: `7676390e` sowie einzeln lokal (Vollmacht ohne Projekt, Ladezustand, Speicherfehler in der Zeile, Fehlertext).
- Selbstabnahme: „Projekte: keine“ statt „–“, Pfad in Hilfe Schritt 4 (`0f9c3d0d`); Einstellungen zweispaltig erst ab 1024 px, damit bei 768 px nichts seitlich scrollt, Rückweg „Alle Einstellungen“ als volle Tippfläche (`2dee2a8f`). Je zuerst rot.
- Beobachtet: `connection-requests.spec.ts:404` einmal unter Last an der 5-s-Grenze rot, danach zweimal allein grün.
- Befunde, Bilder, Startanleitung, Sicherheitsprüfung: `design/ux-konzept/schritt-6/`.
- Nach dem Merge (`ce46f402`): `assistant-chat.spec.ts:301` war auf `main` seit `a1f6132a` wechselnd rot. Ursache aus Schritt 6: Nach einem Sprung zum Abschnitt zog eine Fenstergrößenänderung innerhalb von 5 s die Ansicht zurück. Eine Größenänderung beendet das Festhalten jetzt (Test in `settings-pages.spec.ts`, zuerst rot; Branch `k2/e2e-assistant-save`).

## Nachtrag 05.12.2026: UX-Umbau Schritt 6, Einstellungen in 10 Seiten (`CA6A7FE4`, Erwartung f-23bb867c; nur PWA, kein Deploy)

- Neu: 10 Einstellungsseiten mit Abschnitten und Sprungmarken, Seite „Agenten-Zugriff“; alte Adressen springen zum Abschnitt. Zuordnung [UX-EINSTELLUNGEN.md](UX-EINSTELLUNGEN.md), Entscheidung in ENTSCHEIDUNGEN.md.
- Code: `web/src/lib/settingsNav.ts` (einzige Quelle), `SettingsView.svelte`, `routing.ts` (Anker). Kein Server-, Vertrags- oder Migrationsanteil.
- Test zuerst rot: Commit `01b3542b` (`tests/settingsPages.test.ts`, `e2e/settings-pages.spec.ts`).
- Gegenlesen ohne offene Funde, Bilder und Abnahme: `design/ux-konzept/schritt-6/`. E2E lokal je betroffener Spec grün.
- Die damals offenen Punkte (doppelte Titel, „Teams verwalten“, verbindungszentrierte Ansicht) sind im Nachtrag darüber erledigt.

## Nachtrag 04.12.2026: Karte von Hand an den Sofort-Platz (`0812C8D9`, Erwartung f-1a854839; Backend + PWA, kein Deploy)

- Neu: Auf der Plätze-Ansicht „Karte wählen“ am Sofort-Platz (Suche, ohne Drag-and-drop), „Vergeben“ mit „Zurücknehmen“. Entscheidungen: ADR 0049, Ergänzung.
- Server: `PUT/DELETE /v1/seats/instant`, `instant` in `GET /v1/seats` und `get_seats` (`contracts/seats.yaml` 1.4.0, Migration `CreateSeatAssignments`, Handbuch 1.81.0).
- Mit der Warteschlange (`15E7AF83`): nie Wunsch `startNow` und Karte von Hand zugleich (`409 instant_busy`); der Kasten zeigt „Vergeben“.
- Test zuerst rot: Commit `aa677db2`.
- Nachgebessert aus der Selbstabnahme: Der Platz heißt auch beim Laufen „Dein Platz“; eine abgelehnte Karte verschwindet aus der Trefferliste (Tests `30d15201`; rot belegt nur der Unit-Test, die E2E-Rot-Probe brach schon beim Typ-Check ab).
- Gruen am 04.12. (Stand `3f27fafc`): `swift test` 1458 (37 uebersprungen, 0 Fehler, SQLite), vitest 1147, E2E `seats-instant` 5, `seats` 14, `seats-team` 17, `seats-queue` 9 (1 uebersprungen).
- Mit dem Lagebild (`42EBA1D0`) zusammengefuehrt: Zahlen folgen der Meldung des Brain, der nur angebotene Sofort-Platz zaehlt nicht mit; eine vergebene, noch nicht gestartete Karte zaehlt als „wartet“. Gruen am 05.12. (Stand `155998cc`): `swift test` 1465 bei `7abef8b6`, vitest 1159, E2E `seats-situation` 7, `seats-instant` 5; `seats`, `seats-team`, `seats-queue` zuletzt bei `7abef8b6`.
- Bilder (390 und 1280 px, hell und dunkel): `docs/screenshots/sofort-platz/`.
- Gemergt am 05.12.: PR #43, `d0e9478d`. Auf `main` gruen: CI, Docker publish, Pages; E2E 136 von 137 Laeufen, alle Seat-Specs gruen. Rot nur `today-count` (seit PR #38, Fix in PR #52, nicht Teil dieser Karte).
- Offen: Das Brain holt `instant` noch nicht ab (`08F8989E`); Server-Deploy bei Lino (neue Migration).

## Nachtrag 05.12.2026 (30): Rückgängig-Banner am Handy einzeilig, 30 s (Karte `4411DBA1`, f-71834481)

- `ReviewUndoToast` ist das einzige Rückgängig-Banner der PWA. Am Handy steht es einzeilig über der Tableiste und der Safe-Area: kurzer Text, „Rückgängig“, kein Countdown. Nach 30 s verschwindet es (`UNDO_BANNER_MS`, `bannerUntil`), nie später als das Server-Fenster. Das Kartenfenster behält „Rückgängig“ mit den 5 min des Servers (ENTSCHEIDUNGEN.md).
- Tests: `e2e/review-undo` (Handy einzeilig ohne Countdown über der Tableiste; nach 31 s weg) rot gegen `sha-41968ca`, beide Fälle einzeln belegt, mit dem Fix 4/4 grün. `review-variants` 15/15 (der Toast zeigt keinen Countdown mehr, das Kartenfenster weiter „noch 4:…“), `sidebar-attention` 6/6 (1 übersprungen), vitest 1182/1182 inkl. `tests/undoBanner.test.ts`.
- Bilder vorher/nachher (390/1280, hell/dunkel): `design/rueckgaengig-banner/`.

## Nachtrag 05.12.2026 (29): Abnahme Runde 2 zu UX-Schritt 3 (Karte `BF97A6C6`, f-c0fd8b89, „Needs changes“)

- **N2:** Am Handy zeigen leere „Projekte“ jetzt den beschrifteten Knopf „Projekt hinzufügen“ wie am Computer, der Hinweis steht nur einmal (`ProjectsView.svelte`, Commit `1ccbf6fd`). Test `e2e/projects-empty`: rot gegen `sha-073d793`, grün mit dem Fix (3/3), Erfolgsfall eingeschlossen (das neue Projekt öffnet sich).
- **N1:** Für das Bild „Fehler“ lädt die Seite jetzt frisch und wartet fest auf die Meldung; vorher fing das Feld „Handy, dunkel“ den Platzhalter ein. Alle vier Felder zeigen „Konnte nicht geladen werden.“ mit „Erneut versuchen“.
- **N5:** Alle Bilder sind auf dem Stand von main neu aufgenommen; „Heute“ zeigt die Unterzeile „Überfälliges zuerst, dann heute Fälliges.“.
- **N7:** Für „ohne Admin“ wächst das Fenster auf die Seitenhöhe, statt eine ganzseitige Aufnahme zu machen; die Tableiste steht unten.
- **Offen für spätere Schritte:** N3 (Kalender am Handy, B11), N4 (ein Team in den Einstellungen nicht vorgewählt), N6 (Kopfzeile Handy, Glocke → Schritt 4), N8 (Einstellungen doppelt → Schritt 6).
- **Werkzeug:** `scripts/e2e-ci.sh` nimmt mit `E2E_WEB_ROOT=web/build` einen lokalen PWA-Build in das veröffentlichte Backend-Image. So lässt sich die PWA ohne Swift-Build und ohne `sparsam`-Platz prüfen.

## Nachtrag 05.12.2026 (28): UX-Schritt 3 auf main, E2E-Nachzügler `today-count` (Karte `BF97A6C6`)

- **PR #38 gemergt** (Merge-Commit `b8e15375`; Freigabe Lino, Frage `BA8ECECA`). Auf main grün: CI (Backend, PWA, Deploy-Skripte), Pages und Docker publish (`:edge`, `sha-b8e1537`). Produktion ist nicht berührt, `update.sh` bleibt bei Lino.
- **E2E auf main rot (Lauf 47463729178), einziger Fehler `today-count.spec.ts`** (aus PR #48, Karte `DCFF6097`): Der Test öffnete das Handy-Menü „Menü“, das mit Schritt 3 weggefallen ist. Er liest den Zähler jetzt am Segment „Heute“ im Bereich „Aufgaben“; Reihenfolge und Inhalt der Liste sind unverändert.
- **Nachweis lokal gegen `sha-b8e1537`:** `scripts/e2e-ci.sh … today-count:chromium navigation:chromium` → 1/1 und 10/10 grün. Den roten Fall zeigt der E2E-Lauf auf main.
- **Lehre:** Wer die Navigation umbaut, sucht vor dem Merge in den Specs von main nach entfernten Bedienelementen (`grep "name: 'Menü'" web/e2e`), denn ci.yml führt die E2E-Specs nicht aus, sie laufen erst nach Docker publish auf main.

## Nachtrag 04.12.2026 (27): Abnahme-Nachforderung zu UX-Schritt 3 (Karte `BF97A6C6`, f-c0fd8b89, Urteil „Needs changes“)

- **origin/main eingemergt** (`9911c566`, Merge statt Rebase: der Branch liegt schon auf origin, kein Force-Push).
- **B1 „Heute“ mit Überfälligem:** kam parallel über Karte `DCFF6097` (PR #48) auf main: `includeOverdue=true`, nur die PWA sendet es, die native App bleibt beim Kalendertag. Beim zweiten Merge von main (`Merge origin/main` nach `2f7eac4d`) habe ich meine gleichwertige Serveränderung (`f23dde59`, Test `a116860c`) zugunsten dieser Fassung zurückgenommen; der E2E-Test `navigation` („Heute“ = Zahl, Überfälliges oben) bleibt.
- **B3:** ein Eintrag „Agenten & Runner“; `RunnerPage` entfernt, `/settings/runner` → `/settings/agents`.
- **B4:** Seite „Projekte“ am Computer ohne zweiten Baum (Zuletzt + Hinweis auf die Seitenleiste); leer genau ein Hinweis mit einem Knopf. Am Handy unverändert Zuletzt, Favoriten, Baum, Teams.
- **B5:** „Weitere Ansichten“ (Überblick, Aktivität, Plätze, Kosteneffizienz, Brain) als Liste unter „Braucht dich“; „Brain“ nur mit Vollmacht oder Nachrichten im Brain-Kanal.
- **B6:** Team-Zeile im Baum öffnet dieses Team (`workspace.focusTeamID`).
- **B7:** Name unten bzw. Avatar öffnet direkt die Einstellungen; das Konto-Popover ist weg. „Abmelden“ steht unten in der Einstellungsliste, Team-Einladungen als Zahl an „Teams“ und als Punkt am Avatar; Darstellung, Berechtigungen, Verwaltung und Hilfe waren schon Einträge.
- **Kleinigkeiten:** B9 Leerzustand mit „Aufgabe erstellen“, B10 Hinweis „Server nicht erreichbar“ mit „Schließen“ statt „Abbrechen“, B12 `<html lang="de">`, B13 Bildtexte. B11 (Kalender am Handy) offen, vorbestehend.
- **Umsetzung:** `f23dde59`; Bildskript/-texte `e81e936d`. Tests und Bilder: siehe Karte (letzte Notiz).

## Nachtrag 04.12.2026 (26): UX-Umbau Schritt 3 „Navigation + Aufgaben“ (Karte `BF97A6C6`, f-c0fd8b89; nur PWA, kein Deploy)

- **Was:** Hauptnavigation in Bereichen nach `design/ux-konzept/konzept.md` §2/§3/§7 Schritt 3 (Branch `t3/ux-umbau-schritt3-navigation-aufgaben`).
  - Bereiche Für dich · Aufgaben · Projekte · Suche: Seitenleiste am Computer, Tableiste am Handy, keine Schublade „Mehr“. Zeitleiste kommt mit Schritt 8 dazu (Brain-Entscheidung, Option a; Abweichung vom Auftrag „5 Bereiche“).
  - Aufgaben unter `/tasks…`: Segmente Heute · Anstehend · Als Nächstes · Eingang, Darstellung Liste | Kalender (`TasksView.svelte`).
  - Bereich Projekte (`/projects`, `ProjectsView.svelte`): Zuletzt (zuletzt geöffnete Projekte dieses Geräts), Favoriten, Baum, Teams; Baum und Dialog „Projekt anlegen“ in `ProjectSections.svelte` (auch in der Seitenleiste).
  - Überblick, Jetzt, Aktivität, Brain, Plätze, Kosteneffizienz bis Schritt 4 als Knöpfe auf „Für dich“ (`ForYouMore.svelte`).
  - Teams, Agenten und Hilfe (eigene Gruppe) in den Einstellungen; Team-Einladungen am Handy im Konto-Menü. Entfernt: `FiltersLabelsView`, `HelpView`, `HelpMenu`.
  - Alte Adressen leiten weiter (`lib/routing.ts`, Tests in `web/tests/navigation.test.ts`).
  - Aufgabenliste: Platzhalter beim Laden, „Konnte nicht geladen werden.“ mit „Erneut versuchen“ bei Fehler (vorher leer bzw. falsch „nichts fällig“). Segmente passen am Handy in 390 px.
- **Tests (nach Rebase auf main, HEAD `972e8539`):** Test zuerst rot (`54905a82`); `e2e/navigation.spec.ts` rot auf dem Build von `7bb11f0f` (keine Liste „Bereiche“), grün auf dem neuen. Vitest 85 Dateien / 1.152 grün, svelte-check 0 Fehler, swift test 1.452 / 0 Fehler (37 übersprungen). 24 betroffene E2E-Specs lokal (Chromium, natives Backend) grün nach Anpassung von drei Testwegen; `connection-requests` braucht ein frisches Backend-Binary (Swift-Änderung von main). CI auf PR #38 grün.
- **Klickwege und Bilder:** `design/ux-konzept/schritt-3/README.md` (Tabelle vorher/nachher), Bilder `vorher/`, `nachher/`, 16 Sammelbilder mit „Hier prüfen“.
- **Offen (erledigt mit Nachtrag 27):** Folgekarte `DCFF6097` (Zähler „Heute“ zählt Überfällige, die Liste nicht; vorbestehend). Leerzustand „Heute ist nichts fällig.“ ohne eigenen Knopf (vorbestehend, „+“ oben). `html lang="en"` in `web/src/app.html` (vorbestehend). Review durch Lino am Handy; kein Merge davor.
- **Entscheidungen:** `docs/ENTSCHEIDUNGEN.md` „UX-Umbau Schritt 3“.

## Nachtrag 04.12.2026 – „Heute“: Zähler und Liste gleich (Karte `DCFF6097`, f-7b56b823; Branch `k8/heute-zaehler`, kein Deploy)

- Ursache: Der PWA-Zähler (`counts.ts`) nahm Überfällige mit, `/v1/planning/today` nicht.
- Fix: Parameter `includeOverdue=true` (planning-ext 1.5.2), nur die PWA sendet ihn; siehe `docs/entscheidungen.md`.
- Tests: `web/e2e/today-count.spec.ts` (`scripts/web-check.sh today-count`), `PlanningExtTests.testTodayIncludesOverdueOnlyOnRequest`.

## Nachtrag 04.12.2026 – Telefon T3 Server, Nachforderung der Abnahme (f-035a0d1d; Branch `t3/telefon-t3-nachtruhe`, PR #46, kein Deploy)

- **Befunde der Abnahme `runtime/abnahmen/f-035a0d1d.md` (Orchestrator):**
  - N0 Nachtruhe: `start_call`/`POST /v1/calls` lehnt von 22 bis 7 Uhr Berliner Zeit mit `409 quiet_hours` ab, nichts angelegt, nichts gesendet. Tool-Text und Handbuch (1.78.0) nennen die Regel. Entscheidung in ENTSCHEIDUNGEN.
  - N1: `contracts/calls.yaml` 1.1.0 sagt, dass die App das Klingeln nach 45 s beendet und dann `missed` meldet.
  - N2: neu `GET /v1/calls/{id}`; so liest die App nach dem Push den Grund.
  - N3: Prüfen und Anlegen in einer Transaktion unter `lockRow` auf dem Konto.
  - N4: Test für das Anonymisieren (Anrufliste und VoIP-Tokens gelöscht, andere Konten unberührt).
  - N5: Recht zum Anrufen (`tasks:write`, auch bei Projektfreigabe) als Entscheidung festgehalten.
- **Prüfung:** Tests zuerst (`536975bf`), Belege für rot und grün siehe Arbeitsplan-Checkpoint. `oauth-mcp.yaml` 1.33.0.

## Nachtrag 04.12.2026 – Telefon T3, Server-Teil: VoIP-Push und Anrufliste (Karte `385ECBD5`, f-035a0d1d; Branch `t3/telefon-t3-server`, PR #41, kein Deploy)

- **Grundlage:** Konzept T2 (046BF783) und Karte 18C85554: T3 heißt „das Brain ruft an“, VoIP-Push → CallKit, Anrufliste. T2-U-Server (PR #35) ist nicht gemergt; gebaut nur gegen main.
- **Neu (`Sources/TodoKit/Calls/Calls.swift`, `MCP/MCPCallTools.swift`, `contracts/calls.yaml` 1.0.0):**
  - VoIP-Tokens in eigener Tabelle `voip_devices` (`/v1/push/voip-devices`), getrennt von den Alert-Tokens. Kontosperre widerruft sie, Anonymisieren löscht Tokens und Anrufliste, Aufräumjob löscht widerrufene nach 30 Tagen.
  - `POST /v1/calls` bzw. MCP `start_call`: klingelt auf den VoIP-Geräten des eigenen Kontos (`apns-push-type: voip`, Topic `<bundle>.voip`, Priorität 10, Ablauf 0). Push enthält nur `{callID, callerName}`, nie den Grund.
  - Anrufliste `calls`: `ringing` → `answered`/`declined` (App meldet über `POST /v1/calls/{id}/outcome`) oder `missed` (nach 45 s, oder sofort, wenn kein Gerät erreichbar war). `GET /v1/calls`, MCP `list_calls`.
  - Handbuch 1.77.0, `oauth-mcp.yaml` 1.32.0.
- **Prüfung:**
  - Tests zuerst (`6f3c437f`, `a94877f7`); roter Lauf CI 47414810815 (Kompilierfehler: `Call`, `CallService`, `VoIPDevice`, `pushType` fehlen).
  - Umsetzung `1035b59c`, Merge mit main `80528c5d` (Handbuch dadurch 1.77.0), Korrekturen `51b28056` (fehlendes `try`, nur Linux-Compiler) und `9ac4b878` (Testerwartungen: Reihenfolge nach Rückdatierung, `oauth-mcp.yaml` 1.32.0 in zwei Vertragstests).
  - Grün: CI 47429690911 auf `9ac4b878`, 1467 Tests, 0 Fehler (37 übersprungen), `CallTests` 8/8 (Linux, SQLite).
  - Lokal nicht gelaufen: `swift test` bekam zweimal in je über 50 min keinen sparsam-Platz (Maschine voll). MariaDB nicht geprüft; neue Spalten sind `VARCHAR(255)`, `reason` höchstens 200 Zeichen.
- **T2-U-Anschluss (Frage `686E9F8C`, gewählt 04.12. 21:06):** Die App startet nach „Annehmen“ das T2-U-Gespräch selbst und gibt die `callID` mit; die Server-Teile bleiben getrennt. Eine Verknüpfung `callID` ↔ Gesprächs-ID kann nach dem Merge von #35 additiv kommen.
- **Offen:** Die App-Seite (PushKit/CallKit) ist nicht Teil dieser Karte. Die Nachtruhe ist seit PR #46 im Server (Nachtrag oben).

## Nachtrag 04.12.2026 (26): Plätze-Seite als Lagebild (Karten `42EBA1D0` und `382D5679`, f-4db85d4a; Branch `plaetze-lagebild`, PR #39; kein Deploy)

- **Was:** Ein Blick auf die Plätze-Seite beantwortet „Was läuft, was hängt, was wartet auf mich, was hat das Brain liegen lassen?“ (Lino HITL 4.12. 14:15).
  - Server: `report_seats` nimmt je Platz `activity`, `verdict`, `waitingFor`, im Kopf `idleWithWork`, je Prüf-Eintrag `reviewer` und die Liste `orders` an (`contracts/seats.yaml` 1.3.0, Handbuch 1.78.0). Der Server reicht durch, rechnet nichts nach. Mitglieder sehen nichts davon.
  - PWA: Kopf mit arbeitet / wartet berechtigt / hängt / frei, rote Zeile bei freien Plätzen trotz bereiter Karten, Filter „Wartet auf mich (N)“; je Platz Urteil als Wort und Farbe, Tätigkeit, seit wann, „Wartet auf dich“ mit Sprung zu Frage/Review/Freigabe/Karte; Bereich „Deine Aufträge ans Brain“ (Überfällige oben, rot); Prüfer und seit wann, über 60 min gelb.
  - Code: `Sources/TodoKit/Seats/`, `web/src/lib/seatsSituation.ts`, `components/seats/SituationHead.svelte`, `BrainOrders.svelte`. Entscheidung in `docs/ENTSCHEIDUNGEN.md`.
  - Karte 382D5679 war nicht begonnen und ist hier mit erledigt.
- **Rückfallregel:** wie bei `queue`. Fehlerhafter Wert → 400 `invalid_seats`; ein alter Server lehnt `orders` per MCP ab (`invalid_arguments`) und übergeht die übrigen neuen Felder. Ältere Schnappschüsse liefern `orders: []`.
- **Prüfung:**
  - Tests zuerst (`1dae573b`): Vitest rot (Modul fehlt), dann grün; Swift 124 Tests grün (Seats*, `SeatsSituationTests` 7/7, Handbuch-Versionstests). Roter Swift-Lauf gegen die alten Quellen nach 2 h Wartezeit auf einen sparsam-Platz abgebrochen, nicht wiederholt.
  - Vitest 85 Dateien / 1153, `svelte-check` 0 Fehler.
  - E2E lokal: `seats` 14, `seats-queue` 9 (+1 übersprungen), `seats-team` 17; `seats-situation` fand einen Leerzeichen-Fehler (`708170ef`), Neulauf mit Bildern siehe Karte.
- **Offen:** Orchestrator-Seite (`seats.py`, `lino_auftraege.py`, HITL-Kind) meldet die Felder noch nicht; Feldnamen als Kommentar an Karte 42EBA1D0. Apple folgt später. UX-Schritt 4 bindet `SituationHead`/`BrainOrders` ein statt nachzubauen.

## Nachtrag 05.12.2026 – Zeitanzeige, Abnahme Runde 3 (Karte `330C57F8`, f-db3b4659; Branch `t3/zeitanzeige-r3`, kein Deploy)

- Anlass: Abnahme R2 (`runtime/abnahmen/f-db3b4659.md`) mit einem mittleren Befund und Nits. Lino hatte C0669DC8 schon angenommen, hat aber die Änderungen aus R2 noch nicht gesehen.
  - **Leerzeichen vor „·“:** Svelte kürzt Leerzeichen am Anfang eines `{#if}` weg, deshalb steht dort jetzt `{' · '}`. Betroffen sind 8 Stellen: CardDetailBody, ForYouView, CardReport, ProjectTransferDialog, DeployComparison (2×), QuestionAnswer und ReviewDecision (`354f2b4e`).
  - **Board-Karte:** Sie behält bewusst die Kurzform „geändert“. „zuletzt geändert gerade eben“ passt in schmalen Spalten nicht (E2E-Prüfung „nicht abgeschnitten“ war rot), die Begründung steht in `TaskTimes.svelte` (`197a2ac6`).
  - **Zeitangabe bricht nicht in sich um:** Am Handy stand „vor 2 / Std.“ auf zwei Zeilen, jetzt hat `<time>` `whitespace-nowrap` (Test `43574318`, Behebung `a57c5a3d`).
  - **Nachtrag Abnahme R3 (N2):** In `DeployComparison.svelte` standen noch zwei Trennpunkte ohne `{' · '}` (Zeilen 502, 770); behoben in `6451b301`. Der Wächtertest `web/tests/separatorSpacing.test.ts` (`7f62d567`, zuerst rot) prüft alle `.svelte`-Dateien.
  - **Bilder:** 14 neue Bilder „Runde 3“ aus einem gealterten Datensatz (Aufgabe vor 3 Tagen erstellt, vor 2 Std. geändert, Review vor 3 Std. angefragt, vor 2 Std. entschieden). Die 8 Bilder aus Runde 1 und die 14 aus Runde 2 sind zum Löschen beantragt (delete_attachment), die Bestätigung durch Lino steht aus. Bis dahin listet ein Kommentar an der Karte sie als überholt; Bildunterschriften lassen sich nachträglich nicht ändern.
- **Prüfung:** Tests zuerst (`8dc87f74`, `43574318`), E2E jeweils rot belegt. E2E `timestamps` grün auf `e058cd3f` (= `a57c5a3d` vor dem Rebase): Chromium, WebKit und mobile Safari je 8/8. vitest timestamps 14/14, svelte-check 0 Fehler.
- **Lehre:** Ein fremdes Wegwerf-Backend auf demselben Port lässt die E2E-Registrierung scheitern („Code ungültig“). Vor dem Start den Port prüfen.

## Nachtrag 04.12.2026 (spät) – Zeitanzeige, Abnahme Runde 2 (Karte `330C57F8`, f-db3b4659; Branch `t3/zeitanzeige-r2`, kein Deploy)

- Lino hat Review C0669DC8 angenommen; die Abnahme (`runtime/abnahmen/f-db3b4659.md`, Needs changes) ist trotzdem abgearbeitet:
  - **B3:** Bei Frage und Review heißen die Aufgabenzeiten in „Details“ jetzt „Aufgabe erstellt“ und „Aufgabe zuletzt geändert“.
  - **B4:** Am Handy steht „erstellt … · zuletzt geändert …“ direkt unter dem Kartentitel (`card-times-phone`), ohne „Weitere Felder“. In „Details“ sind diese Zeilen am Handy ausgeblendet, eine Stelle je Bildschirmgröße.
  - **B5:** Board-Karten zeigen „erstellt … · geändert …“ (`TaskTimes.svelte`, „geändert“ ab 1 s Abstand). In schmalen Spalten bricht „geändert …“ in eine zweite Zeile um, nichts wird abgeschnitten.
  - **B6:** Unterkarte 65124E26 „Apple: Zeitanzeige an PWA angleichen“ mit den App-Resten.
  - **B7:** Die Langdruck-Blase steht rechts neben der Zeit, ohne Platz darüber, sonst darunter.
  - **B8:** Die genaue Zeit endet auf MEZ/MESZ statt GMT+1/GMT+2 (`formatTimestamp`, aus dem Offset abgeleitet).
  - **B1, B2, B9:** neue Bilder mit gealterten Beispieldaten („Beispielprojekt“, Zeiten per SQLite zurückgesetzt), ohne inszenierte Entscheidungen, Markierung innen.
- **Prüfung:** Tests zuerst `2012bde0` (vor dem Rebase `725cbcb6`). vitest rot (4×), E2E auf `725cbcb6` rot (Tooltip „GMT+1“). Umsetzung `2f048488`, `93395117`; vitest 1165/1165 (nach Rebase), svelte-check 0 Fehler. E2E `timestamps` (8 Tests) Chromium, WebKit, mobile Safari je 8/8 grün (`7faf7eb3`). 14 Bilder an der Karte (Build `b9e723ae` = `93395117` vor Rebase).
- **Wegwerf-Instanz:** nicht dauerhaft gestartet (keine liegengelassenen Prozesse). Nachbau: natives Backend mit frischer SQLite und `WEB_ROOT=web/build` wie `scripts/web-check.sh`.

## Nachtrag 04.12.2026 – Zeitanzeige: Langdruck auf Touch (Karte `330C57F8`, Erwartung f-db3b4659; Branch `t3/pwa-erstelldatum-anzeigen`, kein Deploy)

- **Befund:** Anzeige, Server-Felder und E2E stehen seit `72b5a6f`/`b553518` auf main. Es fehlten zwei Dinge:
  - Der Langdruck aus der Karte: Das genaue Datum stand nur im `title`, und den zeigen Touch-Geräte nie.
  - Ein E2E für die Zeit an Fortschrittsnotizen.
- **Neu (`Timestamp.svelte`, gilt an jeder Zeitangabe):** Langdruck (500 ms, nur bei Touch) öffnet eine Blase (`role="tooltip"`) mit `dd.MM.yyyy, HH:mm:ss GMT+n` in Europe/Berlin.
  - Die Blase hängt am `body` und liegt im Sichtbereich (`placePanel`).
  - Sie schließt bei der nächsten Berührung, beim Scrollen oder nach 6 s.
  - Der Klick nach dem Langdruck wird verschluckt, die Karte öffnet sich also nicht. Kurzes Tippen öffnet sie weiter.
  - Mit Maus bleibt der Tooltip wie bisher.
- **Prüfung:** Test zuerst (`a9803d3e`), roter Lauf Chromium 6/7: Langdruck-Test „element not found“, Notiz-Zeit schon grün. Umsetzung `1847ef93`; svelte-check 0 Fehler, vitest 1116/1116. Danach grün: `timestamps` Chromium 7/7, WebKit 7/7 (natives Backend, frische SQLite).
- **Offen:** `now/NowWaitingList.svelte` zeigt im Tooltip die rohe ISO-Zeit statt Berliner Zeit. Nicht geändert, weil Bereich „Jetzt“ zum UX-Umbau gehört. Apple-Parität ist schon da (`c4541ba`, Langdruck vorhanden).

## Nachtrag 04.12.2026 – Retention-Tests auf MariaDB (Karte `622ED099`, Branch `t3/retention-tests-mariadb`; nur Prüfung, kein Code geändert)

- **Lauf:**
  - Eigene MariaDB 12.3.4: `COMPOSE_PROJECT_NAME=todo-retention-fdae44de4`, `DB_HOST_PORT=33406`, DB `todo_retention_test`.
  - Basis `origin/main` `7bb11f0f`; Aufruf mit `TODO_TEST_MARIADB=1 TODO_TEST_DB=todo_retention_test DB_PORT=33406 swift test --no-parallel --filter …`.
- **Ergebnis:** 19 Tests, 0 Fehler, 0 übersprungen.
  - `SyncRetentionTests` 8/8 und `SessionStatusCleanupTests` 2/2: 11,6 s.
  - `MCPExtensionTests` Cleanup 3/3 und `VoiceJobTests` Retention/Ablauf 6/6: 50 s.
- **Befunde:** keine Fehler, die nur unter MariaDB auftreten; deshalb kein Fix.
  - Die Logzeile „cleanup scheduler: Table sync_mutations doesn't exist“ ist gewollt: `testSchedulerLeaseExpiryTakeoverAndFailureIsolation` benennt die Tabelle um.
- **SQLite-Gesamtsuite** auf `7bb11f0f`: 1452 Tests, 37 übersprungen, 0 Fehler, 1703 s.
- **Hinweis für Filter:** Methoden mit `/` trennen (`VoiceJobTests/testRetention…`), nicht mit `.`; sonst trifft der Filter still keinen Test.

## Nachtrag 04.12.2026 (25): CI stabil, E2E-Flake, Pages, SQLite-Lock (Karten `EDE35954` und `92FA980D`, f-d9c8869a; nur Tests und Workflows, kein Deploy)

- **E2E auf main:** 41 von 130 Läufen rot (27.11. bis 4.12.). Die meisten waren echte Regressionen, die danach behoben wurden.
  - `sidebar-attention:496` war kein Flake: Linux zeichnet die n breiter, beide roten Läufe maßen `toNext: 1`. Behoben seit `0aa807e8`.
  - Als echte Flakes zählen Läufe, die auf demselben Commit rot und grün waren oder nach einem Rerun grün wurden:
    - `review-variants:167` 5×
    - `cold-start-requests` 2×
    - `assignment:340` 2×
    - Rest einzeln, teils `net::ERR_NETWORK_CHANGED` des Runners
- **review-variants:** Das älteste Review steht zuletzt, etwa 3.400 px unter einem 900 px hohen Fenster.
  - Chromium holt seine `loading="lazy"`-Bilder manchmal trotzdem, manchmal nie.
  - Beleg: unveränderter Spec 40× in CI (Run `47349899023`, Wegwerf-Branch `ci-stabil-red`): 12 rot. Die Anfrage startete nie (`currentSrc` leer), auch nach 20 s nicht geladen.
  - Ein erster Rot-Versuch mit 700-px-Fenster blieb 3/3 grün; daher die Schleife.
  - Fix: `imagesLoaded` scrollt jedes Bild zuerst ins Bild. Die Prüfung (vollständig geladen, mit Größe) bleibt.
  - Danach 20× grün (Run `47348467336`).
- **E2E-Schleifen:** `e2e.yml` hat die Dispatch-Eingabe `specs`, z. B. `gh workflow run e2e.yml -f image-tag=sha-… -f specs="review-variants:chromium review-variants:chromium"`.
- **Pages:** 15 von 100 Läufen rot.
  - „Found 0 artifact(s)“: deploy-pages fragte 0,4 s nach dem Upload im selben Job.
  - „Artifact count is 2“: Rerun, das Artefakt des alten Versuchs lag noch da.
  - Jetzt laufen Build und Deploy in getrennten Jobs; der Artefaktname trägt den Versuch und geht per Job-Output an den Deploy-Job.
- **pipeline-e2e:** Die `sqlite3`-CLI hatte keinen busy timeout und brach während Server-Schreibzugriffen mit Exit 5 ab. Jetzt wartet sie bis zu 5 s (`.timeout 5000`).
- **Offen:**
  - `cold-start-requests`: 11 statt höchstens 10 Aufrufe vor dem ersten Inhalt, ein doppelter Lesezugriff der App. Das braucht eine Produktänderung, nicht diesen Auftrag. (Behoben am 05.12.2026, Karte `73582398`.)
  - `assignment:340`: Der Hinweis nach einem fehlgeschlagenen „Für mich“ kam nicht innerhalb von 5 s. Die Ursache ist nicht belegt.

## Nachtrag 03.12.2026 – Claude-API Stufe 1, Chat-Antworten des Servers (Karte `A3402FAD`, Branch `t3/claude-api-chat-stufe1`; kein Deploy, kein echter API-Aufruf)

- **Was:** Der Server beantwortet Nachrichten von Personen im Karten-Chat selbst über die Anthropic-API.
  - Haiku 5.5, bei `art=schwierig` Sonnet 5.5.
  - Gecachter System-Prompt, festes JSON-Schema.
  - Die Antwort ist ein Agenten-Kommentar „Todolino-Assistent“ im selben Thread.
  - Unklares, API-Fehler, Ablehnung, Filtertreffer und Limit führen zu keiner Antwort; die Nachricht bleibt für das Brain bzw. den Mac-Wächter.
  - Code: `Sources/TodoKit/Assistant/`, Tabelle `assistant_runs`, ADR 0049.
- **Schlüssel:** nur `ANTHROPIC_API_KEY[_FILE]`; Swarm-Overlay `stack.anthropic.yaml` mit `ANTHROPIC_KEY_ENABLED=true`. Ohne Schlüssel ändert sich nichts. Den Schlüssel legt Lino an.
- **Datenschutz bis `C10D41E1`:**
  - Nur Projekte aus `assistant.projects` gehen an die API (Standard leer).
  - Kundenprojekte sind aus.
  - `record_decision` an der Karte.
- **Limit und Anzeige:**
  - `assistant.monthlyLimitUSD` (Standard 200 $). Ab 100 % stellt der Server keine Anfragen mehr.
  - PWA unter Verwaltung > Claude-API: Verbrauchsanzeige mit Balken, Warnung ab 80 %, Grund bei ausgeschalteter Funktion, darunter das generierte Formular.
  - Schnittstelle `GET /v1/admin/assistant` (`contracts/assistant.yaml`).
- **Prüfung:**
  - Tests zuerst rot (`56753df` Swift, `33b20af` Vitest), dann grün:
    - `ChatAssistantTests` 17/17 (`40411c4`)
    - Vitest 77 Dateien / 1006 Tests, `svelte-check` 0 (`47b0526`)
  - E2E gegen `scripts/anthropic-mock.py` (`bba8e43`):
    - `assistant-chat` 6/6: Antwort, unklar → Brain, schwierig → Sonnet, 80-%-Warnung
    - `assistant-off` 1/1
  - Bilder 390/1280 hell und dunkel an der Karte.
- **Bildsichtung des Brain (Needs changes auf `bba8e43`, umgesetzt, Freigabe auf `688957b`):**
  - Kasten heißt „Freigabe und Limit“, der Hilfetext nennt nur das Docker-Secret.
  - Ein leeres „Standard:“ wird ausgeblendet (`showsDefault`).
  - Die Antwort beginnt nicht mehr mit „Gern:“.
  - Neu: `assistantState` (`answered`/`brain`) an Personen-Nachrichten in der Kommentarliste; die PWA zeigt „An das Brain weitergegeben“.
  - Ein Lauf, der nach dem Claim scheitert, wird als `brain`/`error` abgeschlossen und bleibt nicht auf `pending`.
  - E2E prüft bei 390: „Speichern“ liegt über der Tab-Leiste; Chat am Ende mit sichtbarem, nicht verdecktem Eingabefeld (`4d34ca0f`).
  - Rot zuerst `7475461` (Swift 5 Fehler, Vitest 2), grün `688957b`.
  - Volle Suite: `swift test` 1353 (37 übersprungen, 0 Fehler), Vitest 77/1008, `svelte-check` 0, `assistant-chat` 6/6, `assistant-off` 1/1.
  - PR #15, CI grün auf `ee3622d4`.
  - Docker-Gegenprobe `scripts/e2e-ci.sh` (Mock-Container im Netz des Backends): `assistant-chat` 6/6, `assistant-off` 1/1.
    - Das Image wurde lokal mit Debug-Build gebaut.
    - Der Release-Build scheitert in der Docker-VM mit 4 GB am Speicher, auch mit `-j 1`.
    - Der Release-Lauf kommt erst auf main nach „Docker publish“.
- **Nachforderung f-b9ea9a80 (Abnahme „Needs changes“, Bericht `~/Development/orchestrator/runtime/abnahmen/f-b9ea9a80.md`):**
  - B1 Freigabe nach Namen: Kasten „Freigabe und Limit“ mit Projektliste (Pfad „Eltern › Kind“, „gehört …“, freigegebene zuerst, Häkchen), Zeile „Freigegeben: …“, Limit-Feld; keine UUIDs mehr auf der Seite. `GET /v1/admin/assistant` liefert `projects`. Ein Merkmal „Kundenprojekt“ gibt es im Datenmodell nicht (wäre Linos Entscheidung).
  - B3 Hinweis am Beitrag in allen Fällen: „Weitergegeben. Die Antwort kommt später hier im Chat.“ auch ohne Freigabe (`project_not_released`) und am Limit (`limit_reached`), beides ohne API-Aufruf; „Antwort kommt gleich …“ solange `pending`. Der Server legt `pending` vor der REST-Antwort an.
  - B4 Texte ohne Docker-Secret, Modell-IDs, „Brain“, Badge „Datenbank“ (generiertes Formular auf dieser Seite ersetzt); Modelle als „Claude Haiku 5.5“.
  - B5 Doppelte Antworten: traten auf, wenn der Mac-Wächter die Nachricht vor der Server-Antwort abholte (zwei Antworten untereinander). Jetzt `assistantState` auch in MCP `list_comments`; der Wächter überspringt `pending`/`answered` und prüft vor dem Posten erneut (Orchestrator-Branch `t3/chat-waechter-server-antwort`, `a9d8b4fc` rot, `ebeed0e2` grün, `test_chat_waechter` 60/60; Merge durch Brain).
  - B2 Bilder 390/1280 hell/dunkel: aus ohne Schlüssel, aus ohne Freigabe, Freigabe mit Namen, Verbrauch oben bei 390, Limit erreicht, Laden, Fehler, Karten-Chat mit Hinweis (nicht freigegeben, unklar, Limit).
  - Rot zuerst: `228fb052` (Swift, 13 Fehler in 7 Tests), `0b30f018` (Vitest, 3 Fehler); grün `fdea0a92`.
  - Prüfung nach Rebase auf origin/main: `swift test` 1358 (37 übersprungen, 0 Fehler); Vitest 77/1011; `svelte-check` 0; `assistant-chat` 7/7 (viermal grün; im allerersten Lauf einmal „database is locked“ in SQLite, danach nicht mehr); `assistant-off` 2/2 (neu: Laden und Fehler mit „Erneut laden“).
- **Abnahme f-b9ea9a80 Runde 2 (Needs changes auf `0f32529e`, umgesetzt):**
  - B9 Hinweis nur, wo wirklich jemand übernimmt: Ohne Freigabe fasst der Server Karten gar nicht an (keine Zeile, kein `assistantState`, kein Hinweis), weil dort oft niemand antwortet (gesperrte Kundenprojekte, Gespräche zwischen Personen). Der Hinweis „Weitergegeben …“ endet auch, wenn eine andere Person antwortet. Am Limit in freigegebenen Projekten bleibt er.
  - B10 Kontrast: Hinweise „Monatslimit erreicht“ und 80 % mit Text in Vordergrundfarbe auf getöntem Grund. Gerendert gemessen vorher hell 3,97:1 bzw. 4,49:1, jetzt ≥ 4,5:1 hell und dunkel (E2E `expectReadable`).
  - B13 Ganzseitige Bilder: Viewport so hoch wie die Seite, die feste Tab-Leiste liegt unter dem Inhalt.
  - B12 Wächter-Teil: Branch auf Orchestrator-main rebased (60/60), PR MagicalWig34653/orchestrator#1; im ADR als Bedingung vor dem Betrieb mit Schlüssel.
  - B11 Bilder an der Karte: braucht die Todolino-Anmeldung, die dieser Session fehlt; Bilder und „Hier prüfen“ liegen im Nachweis-Ordner des Orchestrators (`nachforderung-2/`), das Brain hängt sie an.
  - Neues E2E „people talk in a project without release“ (Lina und Ben im Projekt „Team E2E“).
- **Abnahme f-b9ea9a80 Runde 3 (Needs changes auf `95ed5b9f`, umgesetzt):**
  - B16 Keine Zusage, die niemand einlöst: Der Hinweis am Beitrag sagt nur „Der Assistent hat das nicht selbst beantwortet.“ bzw. „Der Assistent prüft die Nachricht …“. Die Zusage einer Antwort gibt der Empfänger selbst (Eingangsbestätigung des Mac-Wächters „… Die Antwort folgt hier im Chat.“). Der Text über der Freigabeliste nennt die Folge: „Nur Projekte anhaken, die deine Agenten betreuen: Was der Server nicht selbst beantwortet, bleibt sonst ohne Antwort. Kundenprojekte nicht anhaken.“ Server-Hilfe, Registry-TSV, ADR 0049 und KONFIGURATION angeglichen.
  - B15 „keine“ statt „keins“. B17 Bild „nicht freigegeben“ zeigt die Karte im Kundenprojekt Kunden › Kubus (`assistant-chat-not-released-*`).
  - B6 Einstellungsliste bei 1280: aktiver Eintrag scrollt ins Bild; die Liste hat unten Polster, weil sie vor dem Scrollen tiefer beginnt als ihre Haftposition (vorher war der letzte Eintrag nie erreichbar).
  - B7 Dateiauswahl der Anhänge mit eigenem Knopf „Datei auswählen“ statt „Choose File“.
  - Prüfung: Vitest 79/1026, `svelte-check` 0, E2E `assistant-chat` 8/8, `assistant-off` 2/2, `attachment-upload` 9/9.
- **Abnahme f-b9ea9a80 Runde 4 (Needs changes auf `9402ade4`, Nits umgesetzt; B11 Bilder an der Karte hat das Brain erledigt):**
  - N1 Ein Wort für dieselbe Sache: Verbrauchsanzeige „Selbst beantwortet“ / „Nicht selbst beantwortet“ statt „Beantwortet“ / „Weitergegeben“, Text oben und Server-Hilfe ohne „weitergegeben“ (in Projekten ohne Agenten wird nichts weitergegeben).
  - N2 Hinweis sagt, wie es weitergeht: „Der Assistent hat das nicht selbst beantwortet. Eine Person oder ein Agent übernimmt, das kann einige Minuten dauern.“ E2E bildet die Eingangsbestätigung des Mac-Wächters nach (echtes OAuth, MCP `add_comment` als „Chat-Wächter“, Text wie `EINGANG` in `tools/chat_waechter.py`); danach ist der Hinweis weg (Bilder `assistant-chat-watcher-*`).
  - Beobachtung für orchestrator#1: Die Eingangsbestätigung des Wächters sagt selbst „habe es weitergegeben“.
  - Prüfung: Vitest 79/1040, `svelte-check` 0, E2E `assistant-chat` 8/8, `assistant-off` 2/2.
- **Abnahme f-b9ea9a80 Runde 5 (Needs changes auf `1dab5ab1`, Bericht `runtime/abnahmen/f-b9ea9a80-runde4.md`, umgesetzt):**
  - B18 (Rückfall von B16): „Eine Person oder ein Agent übernimmt, das kann einige Minuten dauern.“ stimmte nicht, wenn der Mac aus ist. Neuer Hinweis: „Der Assistent hat das nicht selbst beantwortet. Die Nachricht wartet hier, bis jemand aus dem Projekt antwortet.“ Er sagt, wie es weitergeht, ohne Übernahme oder Zeit zuzusagen; ADR 0049 und KONFIGURATION angeglichen. Vitest prüft: keine Zeit, kein „übernimmt“, kein Absender im Hinweis.
  - B19: Die Wächter-Bestätigung (orchestrator#1 `61c623f4`, Test zuerst rot `6e703287`) lautet jetzt „Ein Agent hat die Nachricht übernommen. Die Antwort folgt hier im Chat.“: dritte Person, sagt wer übernimmt, kein „weitergegeben“. Das E2E prüft im Chat: „weiterge…“ 0-mal, keine Ich-Form.
  - B11/B20: alle Zustände neu aufgenommen (hell/dunkel, 390/1280), 56 Bilder als Build `f-b9ea9a80-r5` an der Karte (Titel beginnt mit „GÜLTIG R5 a507e9c0:“). Die 27 älteren Kartenbilder sind im Inventar und per Fortschrittsnotiz als überholt markiert; Titel und Build bestehender Anhänge kann der Server nicht ändern (`register_build` setzt nur Status und Commit). Inventar `runtime/nachweise/todolino-claude-api/nachforderung-5/INVENTAR.md` mit „Hier prüfen“ je Bild.
- **Offen:**
  - Merge von orchestrator#1 (Brain/Lino) vor dem Einrichten des Schlüssels.
  - B14 Merkmal „Kundenprojekt“ hängt an Linos Entscheidung C10D41E1.
  - Stufe 2 (Sofortbestätigung Sprache).
  - Schlüssel und Deploy bei Lino.
## Nachtrag 04.12.2026 (25): Telefon T2, Fragen klären per Gespräch, Server-Teil (Karte `47829A7A`, f-7b3c1ef3; Branch `t3/t2u-server`, PR #35, kein Deploy)

- **Deploy-Plan T1-5 + T2-U (ein Deploy):** `docs/telefon-t2/FRAGEN-PER-GESPRAECH.md`, Abschnitt „Deploy-Plan“ (Image, Secret, stack.env, Proxy-WebSocket ≥ 35 Min., update.sh, Smokes, Rückweg). Realtime-Smoke gegen echtes OpenAI noch offen (Frage 463CB8A9), sonst Schritt nach dem Deploy.
- Neuzuschnitt Lino 15:20 (Kommentar 74CB3535): erster Stand „Fragen klären per Gespräch“, nur Weg OpenAI Realtime vom Server. Wegwahl, Weg lokal, Rückfrage bei Mac-Ausfall zurückgestellt (Code entfernt).
- Neu: Start mit Tagesordnung (blockierend zuerst, dann Projekt, älteste; Kubus gefiltert), Optionen mit Empfehlung, `propose`/`confirm` (Speichern erst nach Ja, Vermerk „per Telefon“), `later`, Einzelheiten für „erklär genauer“, Zusammenfassung in #brain; Realtime-Proxy mit Werkzeugen und Knöpfen, Barge-in, Klasse C, Kosten und Grenze mit T1-5; Recht „Sprache nutzen“ (`voice_grants`); Messprotokoll CSV. Vertrag `voice.yaml` 1.6.0, Blatt `docs/telefon-t2/FRAGEN-PER-GESPRAECH.md`, ADR 0030 Nachtrag, ENTSCHEIDUNGEN.
- Tests zuerst rot: `806a1996` (alter Zuschnitt), `e7ece0d8` (neuer Zuschnitt, CI rot). Umsetzung `62f029cb`. Lokal kein sparsam-Platz; Nachweis über CI auf PR #35.
- Migration `CreateVoiceConversations` (additiv: `voice_grants`, `voice_conversations`, `voice_agenda_steps`, `voice_turns`).
- Offen: Deploy (Lino; Reverse-Proxy muss WebSocket-Upgrade für `/v1/voice/conversations/*/stream` durchlassen); App-Teil (Apple-Repo); echter OpenAI-Aufruf nicht geprüft (kein Schlüssel in der Session); Weg lokal als nächster Stand.

## Nachtrag 04.12.2026 (23): Telefon T1-5, OpenAI-Stimme vom Server (Karte `E0D21E27`, Erwartung f-af159cb8; Backend, kein Deploy)

- Neu: `POST /v1/runner/voice/jobs/{id}/speech` (WAV), Kosten je Person und Monat (`voice_speech_usage`, Grenze 5 EUR), Schlüssel nur aus der Umgebung, Export `speechUsage`, Overlay `stack.openai.yaml` (`OPENAI_TTS_ENABLED`). Vertrag `voice.yaml` 1.5.0, ADR 0030 Nachtrag T1-5, ENTSCHEIDUNGEN Nr. 17. Migration `AddVoiceSpeech` (additiv).
- Tests zuerst rot: `ff127752` (VoiceSpeechTests 12/12 rot). Gruen: volle Suite auf MariaDB 1410 (20 uebersprungen, 0 Fehler; eigener Container), auf SQLite 1410 mit 1 Fehler (config-extra.tsv ohne Grenzen), behoben in `ffe7df0f`; E2E Runner → Server → OpenAI-Stub (Apple `scripts/voice-live.sh`).
- Deploy (Lino): Secret `todo_openai_key` anlegen, `OPENAI_TTS_ENABLED=true`. Ohne Schlüssel antwortet der Endpunkt 503 und die Runner sprechen lokal. Alte Runner mit `--cloud-tts` laufen bis zum Update unverändert selbst gegen OpenAI.
- Offen: Grenze je Person und Recht „Sprache nutzen“ (4504D313); Verbrauchsanzeige in der App (Review 0E324BAB); echter OpenAI-Aufruf nicht geprüft (kein Schlüssel in der Session).

## Nachtrag 04.12.2026 (23): update.sh und Deploy-Sperre (Karte `2A623F30`, f-1ecc2a45; nur Skripte, kein Deploy)

- Anlass: Lino bestätigte nach langem Warten, danach brach `swarm-deploy.sh` mit „config todo_deployment-lock already exists“ ab. Der neue Tag stand da schon in `stack.env`.
- Ursache:
  - Die Sperre setzt nur `scripts/swarm-deploy.sh`. Es wird von `update.sh`, `setup.sh` und `settings.sh` („Anwenden“) aufgerufen.
  - Die Deploy-Funktion der App (`request_deploy`) lädt nur Dateien per rclone (SFTP/FTPS) hoch und berührt den Swarm nicht.
  - Also hielt ein paralleler oder abgebrochener Lauf die Sperre, oder sie war alt: absichtlich behalten bei unsicherer Migration, oder nach SIGKILL bzw. SSH-Abriss.
  - Wer genau, ist ohne Blick auf den Server nicht zu sagen. Ab jetzt nennt die Sperre ihren Halter.
- Neu: `deploy/swarm/lock.sh`, gemeinsam für `update.sh` und `swarm-deploy.sh`:
  - Die Sperre trägt Labels: Werkzeug, Rechner, Benutzer, PID, Tag und Token.
  - Meldung auf Deutsch: wer, seit wann (CreatedAt), Zustand, was tun.
  - Verwaist heißt: Keine Migration läuft, kein Rollout läuft, und der Halter ist weg. Entweder ist sein Prozess auf diesem Rechner beendet, oder die Sperre eines anderen oder unbekannten Rechners ist älter als 15 min (`LOCK_ORPHAN_AFTER`).
  - Bei einer fehlgeschlagenen letzten Migration gibt es keine Freigabe, nur den Prüfhinweis.
- `update.sh` (jetzt 6 Schritte):
  - Zeigt den Live-Tag.
  - Prüft die Sperre vor der Bestätigung. Eine verwaiste Sperre gibt es nur nach Eintippen von „freigeben“ frei, und zwar per ID, nie mit `--yes`.
  - Nimmt die Sperre nach der Bestätigung und prüft dann erneut: Env-Datei geändert? Tag inzwischen live? Nach mindestens 60 s Warten (`UPDATE_RECHECK_AFTER`): neuerer Tag?
  - Schreibt erst danach den Tag und übergibt die Sperre per `TODO_DEPLOY_LOCK_TOKEN` an `swarm-deploy.sh`.
  - Scheitert `swarm-deploy.sh` (oder ein Abbruch kommt dazwischen), spielt es `stack.env.bak` zurück.
  - Nennt die Env-Datei schon den Ziel-Tag, der Dienst läuft aber mit einem anderen (wie nach Linos Abbruch), wird trotzdem ausgerollt statt „Already on the newest tag“.
- `swarm-deploy.sh` übernimmt eine Sperre nur mit passendem Token. Ohne Token legt es selbst eine mit Labels an, wie bisher.
- `lock.sh` steht in der Dateiliste des Branches `deploy` (`deploy-branch.yml`).
- Tests:
  - Zuerst rot: 22 neue Fälle in `scripts/test-update.sh` (Docker-Attrappe mit Zustand, echtes `swarm-deploy.sh` für die Übergabe).
  - Danach grün: `test-update.sh` 37/37, auch mit macOS-bash 3.2. Außerdem `test-settings.sh`, `test-placement.sh`, `test-deploy-branch.sh`; letzterer ist ohne `lock.sh` in der Liste rot.
- Nicht geprüft: gegen einen echten Swarm. Lino führt `update.sh` selbst aus.


## Nachtrag 04.12.2026 (25): Server-Änderungen holen, Nachforderung nach Abnahme R4 (Karte `D784060E`, f-8295eda5; nur PWA, kein Deploy)

- Anlass: Abnahme R4 „Needs changes“ ohne Blocker.
- Fehlt GitHub und ist ein Konflikt offen: Der Kasten sagt zuerst, dass die Server-Änderung erhalten bleibt, solange die Datei auf „Wählen“ steht. „→ Server überschreiben“ wird als Verwerfen benannt (vorher gesichert), wie die Warnung im Reiter (`deploy.branch.githubOffConflicts`).
- „← Erneut holen“ bei noch offenem PR: Die Ablehnung des Servers erscheint als neutraler Hinweis (`role="status"`, Link auf den PR), nicht mehr als roter Fehler.
- Eine Zeile im PR zeigt „Geändert“ statt „Konflikt“. Der Hinweis zu „Erneut holen“ nennt „Pull Request #N“.
- Bilder: alle Bögen neu (Build dieses Commits), dazu „bereits offen“. Die Unterschrift zu „Nur Holen“ nennt nur, was im Bild ist.
- Tests: E2E `deploy-tab` mit Chromium, Firefox und WebKit je 22/22 (zuerst rot: `r4-e2e-rot.log`). Dazu vitest 1142/1142 und svelte-check ohne Fehler.

## Nachtrag 04.12.2026 (24): Server-Änderungen holen, Nachforderung nach Abnahme R3 (Karte `D784060E`, f-8295eda5; nur PWA, kein Deploy)

- Anlass: Abnahme R3 „Needs changes“ ohne Blocker (`orchestrator/runtime/abnahmen/f-8295eda5.md`).
- Kontrast (Befund 2 der Abnahme): Die rote Zeile im Fehlerkasten hatte hell 4,36:1 (gemessen). Jetzt `text-red-800`/`dark:text-red-300` wie die übrigen Fehlermeldungen. Der E2E-Kontrasttest misst ≥ 4,5:1 für beide Kästen.
- Geschlossener PR ohne Merge (Befund 3):
  - Eine vom Server markierte Zeile („Im Pull Request #N“, jetzt ein Link auf den PR) bietet „← Erneut holen“ an. Darunter steht, wann das nötig ist.
  - Ist der PR noch offen, lehnt der Server mit `deploy_pull_already_open` ab. Sonst entsteht ein neuer PR.
  - Was in derselben Ansicht gerade geholt wurde, wird erst nach dem nächsten Vergleich wieder angeboten.
- Alte Bilder (Befund 1): Löschen bleibt bei Lino (Brain, Nachforderung 3). Das Inventar nennt nur die gültigen Bilder; der Kartenkommentar markiert die übrigen als überholt.
- Nits:
  - Hinweis ohne „Spalte“, „← Holen“ bricht nicht um.
  - Scheitert auch der zweite Übergabeversuch, steht das da, mit dem Weg über „Zuständig“.
  - GitHub fehlt: Der Kasten sagt, wie der offene Konflikt bis dahin zu lösen ist.
  - Bilder „Ohne Verbindung“ in allen vier Varianten; Leserollen-Bogen mit größeren Handy-Hälften.
- Tests: E2E `deploy-tab` mit Chromium, Firefox und WebKit je 22/22 (zuerst rot: `r3-e2e-rot.log`, Hinweis, Kontrast 4,36 und PR-Link). Dazu vitest 1101/1101 und svelte-check ohne Fehler.

## Nachtrag 04.12.2026 (22): Server-Änderungen holen, Nachforderung nach Abnahme R2 (Karte `D784060E`, f-8295eda5; Backend + PWA + Vertrag, kein Deploy)

- Anlass: Abnahme R2 „Needs changes“ (`orchestrator/runtime/abnahmen/f-8295eda5.md`).
- Holen merkt sich der Server (Befund 2):
  - Neue Tabelle `deploy_pulled_files` (Migration `CreateDeployPulledFiles`, additiv). Je Ziel und Server-Pfad: Prüfsumme, Größe und Änderungszeit des geholten Stands sowie Repository, Branch, PR-Nummer und Adresse.
  - Der Vergleich liefert `pullRequest {number, url}` für Dateien, deren Server-Stand seitdem unverändert ist. Die PWA zeigt „Im Pull Request #N“ also auch nach dem Neuladen und bietet kein „← Holen“ an.
  - Ein zweites Holen desselben Stands bei offenem PR antwortet `deploy_pull_already_open` mit dem PR: kein zweiter Branch, kein zweiter PR, keine zweite Prüfkarte.
  - Ist der PR geschlossen, mit oder ohne Merge, oder hat sich die Datei auf dem Server geändert, nimmt der Server ein neues Holen an. Den PR-Status fragt er dabei mit dem ohnehin vorhandenen Schreib-Token ab; das Lese-Token bleibt `contents: read`.
  - Der Vergleich fragt GitHub nicht. Seit R3 bietet die markierte Zeile deshalb „← Erneut holen“ an (siehe Nachtrag 24).
  - Versionen: `deploy.yaml` 1.17.0, Handbuch 1.75.1, MCP-Beschreibung von `open_server_changes_pr`.
- GitHub-Fehler (Befund 3): Fehlt die GitHub-App, sagt der Text „bei Todolino selbst, nicht auf dem Deploy-Server“ und „Was tun: …“. Holen wird dann ausgeschaltet, ein neuer Versuch wird nicht angeboten. Dasselbe gilt für die anderen Einrichtungscodes.
- Nits:
  - Übergabe gescheitert: Knopf „Erneut an „…“ übergeben“.
  - Hinweis „mit ← Holen als Pull Request holen“ über der Liste.
  - Pfeil nach links beim Holen, beim Warten „Lege Branch an …“.
  - „hochladen“ in Rückfrage und Knopf.
  - Bei ausgeschaltetem Schalter: „Ohne Prüfkarte: …“.
  - Der Schalter steht im eigenen Abschnitt „Holen (Pull Request)“ und sagt, wer die Karte bekommt.
  - Kein „per MCP“ mehr; Fehler im Kasten.
  - Anderer Branch: Der Hinweis nennt den Standard-Branch und „Stand ändern“.
- Bilder: Alle 28 alten Bilder an der Karte sind im Chat als überholt gesammelt, mit Löschantrag; an der Karte hängen 15 neue Bögen dieses Stands.
- Tests:
  - Zuerst rot: Swift (2 Tests, 9 Fehlschläge) und E2E am alten PWA-Stand.
  - Grün: Swift `DeployTargetTests`, E2E `deploy-tab` 21/21 in Chromium, Firefox und WebKit (Neuladen, Einrichtungsfehler, erneute Übergabe, bereits offener PR), vitest, svelte-check 0.
  - Skript-Fakes (`fake-github-api.py`, `deploy-github-e2e.py`) kennen `GET /pulls/N` und den abgewiesenen zweiten Lauf.
## Nachtrag 04.12.2026 (21): Seitenleiste, Nachforderung nach Abnahme R5 (Karte `24F7DABC`, Erwartung f-0354720d; nur PWA, kein Deploy)

- Anlass: Abnahme R5 „Needs changes“ (`orchestrator/runtime/abnahmen/f-0354720d.md`).
- Volle geteilte Zeile, neue Rangfolge: Der Projektname wird nie mehr für die Aufgabenzahl gekürzt.
  - Zuerst weicht der Besitzername bis auf sein Symbol.
  - Danach weicht die Aufgabenzahl ganz (keine halbe Zahl). Ihr Text bleibt im Tooltip und beim Bildschirmleser.
  - Die Zeile misst dafür die natürlichen Breiten (`fitRow` in `ProjectItem.svelte`, ResizeObserver).
  - Belegt mit „Neubau Ost“ neben „Neubau West“ bei 1280 und 390.
- Handy-Menü im Fehlerzustand: „Neu laden“ ist unter `menu` (768 px) 44 × 44 px groß, am Desktop bleibt es ein Link.
- Prüfung:
  - Zuerst rot: `expectCrowdedRowFits` verlangt den ganzen Namen („Neubau Ost“ war gekürzt); „Neu laden“ im Menü war 16 px hoch.
  - Danach grün: `sidebar-attention` 7/7 (31 Bilder), `review-undo` 2/2, `passkey-flow` 21/21, `assignment` 18/18, Vitest 1101/1101, svelte-check 0 Fehler.
- Offen: Abnahme R6; Apple-App in Folgekarte `652BCAD4`; Server-Deploy bei Lino.

## Nachtrag 04.12.2026 (21): Löschanträge gebündelt (Karte `E0BAE513`, f-fcfb55d2; Backend + PWA + Verträge, Apple im eigenen Repo; kein Deploy)

- Umgesetzt: `DeletionBundles` (Bündel je Verbindung, Karte, Art, beim Lesen), `GET /v1/feed?bundled=true`, `POST /v1/action-requests/decide`, MCP `delete_attachments`, PWA `DeletionBundleCard`; ADR 0026 Nachtrag, ENTSCHEIDUNGEN, Verträge `action-requests.yaml` 1.4.0 / `feed.yaml` 1.4.0.
- Branch `k1/loeschantraege-buendeln` (Backend und Apple). Prüfstand: siehe nächsten Eintrag im Arbeitsplan.
- Offen: Frage an Lino (überholte Agenten-Anhänge ohne Bestätigung?), Bilder, TestFlight.

## Nachtrag 04.12.2026 (20): Server-Änderungen holen, Nachforderung nach Abnahme R1 (Karte `D784060E`, f-8295eda5; nur PWA, kein Deploy)

- Anlass: Abnahme R1 „Block“ (`orchestrator/runtime/abnahmen/f-8295eda5.md`).
- Kartenfenster: „Zuständig“ zeigt „Agent „…““ statt „Niemand“, wenn die Karte einer Verbindung übergeben ist. Die Zeile „Agent: Verbindung …“ erscheint nur noch, wenn zusätzlich eine Person zuständig ist.
- Kein stilles Hochladen:
  - Sind beim Holen noch Uploads vorausgewählt, fragt die PWA immer erst nach: „1 Änderung auf … hochladen und 1 Änderung als Pull Request holen?“.
  - Die Rückfrage listet beide Dateien. Knöpfe: Abbrechen, „Nur holen, nichts hochladen“ (verwirft den Plan) oder Freigeben.
  - Hauptknopf: nur Holen → „1 Änderung holen (Pull Request)“; gemischt → „… synchronisieren, … holen (Pull Request)“.
- Nach dem Holen:
  - Die Zeile zeigt „Im Pull Request #N“. Kein zweites „← Holen“, kein vorgewählter Upload, kein „ungelöster Konflikt“ mehr.
  - Die Meldung nennt die Datei: „Branch angelegt, Pull Request #12 mit about.php geöffnet.“
- Andere Branches: Statt einer fehlenden Option steht dort „Holen ist vom Standard-Branch aus möglich.“.
- Ohne Verbindung sagt der Hinweis, wo man sie einrichtet: „Teilen“ → „Verbundene Apps“.
- Blöcke: Folgekarte `491F9845` „Blöcke holen“ (Brain-Entscheidung 2FBD8612). Die alten Bilder vom 2.12. sind im Kartenchat als veraltet markiert.
- Tests:
  - Zuerst rot: E2E `deploy-tab`, Holen-Test scheitert an der Knopfbeschriftung.
  - Danach grün: `deploy-tab` 18/18 in Chromium, Firefox und WebKit. Darunter der Mischfall (nichts an `/approve`, ein `/reject`), der Schalter wird in der Ziel-Einstellung der PWA bedient, und der Hinweis auf anderen Branches.
  - vitest 1101/1101 (Testdaten neutral „Beispiel“), svelte-check 0 Fehler.
- Bilder in `docs/screenshots/deploy-reiter/`, jeweils 390/1280 px, hell und dunkel:
  - `holen-auswahl`, `nach-holen`, `karte-zustaendig`
  - `gemischt-auswahl`, `gemischt-rueckfrage`
  - `schalter-an`, `schalter-aus`, `ergebnis-schalter-aus`
  - `github-fehler`, `uebergabe-fehlgeschlagen`
  - `holen-pruefkarte-ohne-verbindung`
- Die alten Bilder `holen-pruefkarte-verbindung-*` und `pruefkarte-verbindung-*` sind entfernt.

## Nachtrag 04.12.2026 (19): Plätze-Ansicht, Warteschlange gebaut (Karte `15E7AF83` Teil 2, Auftrag f-875cbf10; Backend + PWA + Vertrag, kein Deploy)

- Grundlage: Linos Wahl A · Rangliste (0433591A) und 1BB8EFC2 („Auf Nr. 1 setzen“, Vorrang 1 bleibt vorn, dann „Auf Nr. 2 setzen“). Der Orchestrator-Teil (queue in `report_seats`) war fertig; der Zweig `k1/plaetze-kopf-zaehlung` (verborgene Plätze als Zahl, knappe Codex-Kachel) ist eingemischt.
- Server: `report_seats`/`PUT /v1/seats` nehmen `queue` (höchstens 24, Typen folge/wartet/rechenlauf/pruefung, rank, priority 1–3, priorityLabel, model, deadline …). `GET`/`get_seats` liefern die Reihenfolge der Vergabe: folge nach rank, dann Linos Vorzieh-Wünsche (hinter den führenden Vorrang-1-Einträgen), dann wartet, rechenlauf, pruefung. Neu `POST /v1/seats/queue/{id}/wish` mit `startNow|moveFirst` (Tabelle `seat_wishes`, 409 `instant_busy`/`not_startable`); Wünsche enden, wenn der Eintrag die Warteschlange verlässt. Mitglieder (C10D41E1, Kapitel Plätze) sehen nur Position, Typ, Priorität, Frist, Karte/Projekt nur bei Leserecht, Prüfungen als Zahl. Vertrag `seats.yaml` 1.2.0, Handbuch 1.75.0.
- PWA: rechts die Spalte „Warteschlange (n warten · n hängen fest)“ mit Kasten „Sofort-Platz“ (frei/belegt/startet gleich, Ziehziel), nummerierte Kacheln (Karten-ID als Link, Titel, Projekt, Frist, Prio mit Stern bei Vorrang 1, Modell, Wartegrund), Knopf „Sofort starten“ bzw. „Auf Nr. 1/2 setzen“, Erfolgsmeldung, Fehler mit „Erneut versuchen“. „Hängt fest“ (wartet auf dich, Test läuft) als Kacheln mit Klartext, „Fertig, Prüfung durch das Brain“ als kurze Liste. Handy: Warteschlange unter den Plätzen, Sprunglink „Zur Warteschlange (n)“. Zählzeile ohne „gesperrt“, „Nächster Reset“ ausgeblendet, wenn nicht gemeldet. Mitglieder: gleiche Kacheln ohne Knöpfe und Modell, Hinweis „Starten und Vorziehen kann nur Lino.“
- Entscheidung (record_decision): Meldet das Brain keinen Sofort-Platz, gilt er als frei; „Sofort starten“ ist dann ein Wunsch an das Brain.
- Tests: zuerst rot (Swift-Build ohne `SeatWish`, vitest ohne `seatsQueue`, E2E `seats-queue` ohne Warteschlange), dann Swift `SeatsQueueTests` 14/14, vitest 1092/1092, svelte-check 0, E2E `seats-queue` 10/10, `seats` 14/14, `seats-team` 17/17 (echtes Backend, über `schwer-sperre.py`).
- Offen (Orchestrator, nicht Teil dieser Karte): `tools/seats.py` meldet noch kein rank/priority/priorityLabel/model/deadline und keinen Sofort-Platz und liest `wish` noch nicht. Der Kopf bleibt vier Zellen statt der Kopfleiste aus dem Entwurf (Rückfrage im Review).

## Nachtrag 04.12.2026 (18): Prüfkarte für Server-Änderungen geht an die Agenten-Verbindung (Karte `D784060E`, Erwartung f-8295eda5; Backend + PWA, kein Deploy)

- Vorgefunden: „Holen“ in Branch/PR und Prüfkarte (Schalter am Ziel, Standard an) seit 2.12. gebaut; die Karte hatte keine Zuständigkeit (ADR 0042 Nachtrag). Offen war „zugewiesen an die Agenten-Verbindung des Projekts“.
- Neu (Server): Karten können einer Verbindung des Projekts übergeben werden: `tasks.assignee_connection_id`/`_name` (Migration `AddTaskAssigneeConnection`, additiv), `PUT /v1/tasks/{id}/assignee-connection {connectionID|null}` (edit; nur Verbindungen aus `GET /v1/projects/{id}/connections`, sonst `invalid_connection`; ohne Schlüssel `connection_required`), Aktivität `task.connection_assigned`. MCP `list_for_me` der Verbindung listet diese Karten. `assignments.yaml` 1.2.0, `oauth-mcp.yaml` 1.31.0, Handbuch 1.74.0.
- Neu (PWA): Nach dem Holen übergibt die PWA die Prüfkarte der zuletzt genutzten Verbindung mit `tasks:write` und sagt es („Die Prüfkarte geht an die Verbindung „…“.“); ohne passende Verbindung bleibt die Karte offen (Text sagt es). Kartenfenster: „Agent: Verbindung „…““ unter „Zuständig“. Der Link „Prüfkarte ansehen“ öffnet jetzt das Kartenfenster (vorher änderte er nur die Adresse).
- Entscheidung (record_decision, rückrollbar über 666fd3eb): eigenes Feld statt Zuständigkeit (die kennt nur Konten), Auswahl der Verbindung automatisch.
- Tests zuerst rot: Swift `TaskConnectionAssigneeTests` (3 Tests, 16 Fehlschläge, e9aebb37), vitest `deploy-branch` (4 rot). Grün: Swift-Auswahl 17/17, vitest 1078/1078 (darunter „no credentials in card, branch or log“), svelte-check 0, E2E `deploy-tab` 16/16 in Chromium, Firefox, WebKit (echte OAuth-Verbindung, echtes `list_for_me`). Nachweise: `orchestrator/runtime/nachweise/todolino-d784060e/`.
- Bilder: `docs/screenshots/deploy-reiter/holen-pruefkarte-verbindung-*`, `pruefkarte-verbindung-*` (390/1280, hell/dunkel) und `holen-pruefkarte-ohne-verbindung-*` (ohne Verbindung), angesehen, fünf an der Karte. Voller `swift test`: 1396 Tests, 37 übersprungen, 1 Fehler (Vertragstest mit alter Versionsnummer, behoben in 7d3b339d, Nachlauf grün).
- Offen: Verbindung im Kartenfenster nicht änderbar (nur über REST); TestFlight entfällt, die Apple-App hat keinen Deploy-Reiter.

## Nachtrag 04.12.2026 (15): Seitenleiste, Nachforderung nach Abnahme R4 (Karte `24F7DABC`, Erwartung f-0354720d; nur PWA, kein Deploy)

- Anlass: Abnahme R4 „Needs changes“ (`orchestrator/runtime/abnahmen/f-0354720d.md`). Für die Session offen:
  - Zustand „viele“ (zwei- und dreistellige Zahlen) ohne Beleg; am Handy-Reiter liefe das Abzeichen in das Symbol von „Heute“.
  - Knopf „Neu laden“ nur 28 px groß.
  - Home-Leiste und Rückgängig-Hinweis im Fehlerzustand nicht geprüft.
- Große Zahlen (`capCount` in `sidebarAttention.ts`): Reiter und Projektzeilen zeigen höchstens „9+“, „Für dich“ höchstens „99+“. Tooltip, Bildschirmleser-Text und die Seite „Für dich“ nennen die genauen Zahlen. Die Aufgabenzahl zeigt höchstens „99+“. Teile am Reiter haben `px-0.5`.
- Volle geteilte Zeile:
  - Zuerst weicht der Besitzername bis auf sein Symbol; der Name steht im Tooltip.
  - Danach bekommt der Projektname „…“; er hat einen Tooltip.
  - Abzeichen und Aufgabenzahl bleiben immer ganz.
  - Schlimmster Fall (geteilt, blockierend und gemischt, 101 Aufgaben): „Neu…“ bei 1280, „Neub…“ bei 390.
- Handy, Fehlerzeile:
  - Die Zeile ist 44 px hoch, der Knopf „Neu laden“ 44 × 44 px.
  - `html` hat `--safe-bottom` (Home-Leiste) und `--tabbar-extra`, das die Fehlerzeile setzt.
  - Damit rechnen der untere Seitenabstand, der Rückgängig-Hinweis und die Review-Leiste. Dadurch verdeckt nichts mehr etwas.
- Prüfung:
  - Zuerst rot: Vitest `capCount` fehlte; E2E Knopf 28 px; „99+“ fehlte (zeigte „112“).
  - Danach grün: `sidebar-attention` 7/7 (neuer Fall „many waiting“ mit 12 blockierenden und 12 dezenten Fragen sowie 100 Reviews; Home-Leiste 34 px und Rückgängig-Hinweis im Fehlerzustand), 31 Bilder.
  - Weitere Specs: `review-undo` 2/2, `passkey-flow` 21/21, `plan-approval` 12/12, `assignment` 18/18.
  - Vitest 1073/1073, svelte-check 0 Fehler.
- Nach dem Merge (8c2df74e) war E2E 47293853071 rot: Unter Linux zeichnet Chromium die Zahlen etwa 2,5 px breiter als unter macOS. Dadurch blieb zwischen „⚠9+ 9+“ am Handy-Reiter und dem Heute-Symbol nur 1 px (lokal 3,5 px).
  - Der Test verlangt jetzt mindestens 4 px Abstand; lokal war er damit zuerst rot.
  - Das kleine Abzeichen ist schmaler: 2 px Abstand zum Symbol, 1 px zwischen den Teilen, das Achteck direkt an der Zahl.
  - Lokal bleiben jetzt 7,5 px Abstand.
- Offen: Abnahme R5; Apple-App in Folgekarte `652BCAD4`; Server-Deploy bei Lino.
## Nachtrag 04.12.2026 (16): Plätze für Team-Mitglieder, Nachforderung 3 nach Abnahme R3 (Karte `EF38C247`, Erwartung f-2cf9e148; nur PWA, kein Deploy)

- Anlass: Abnahme R3 „Needs changes“ (`orchestrator/runtime/abnahmen/f-2cf9e148.md`).
- M1: Schlägt das Nachladen fehl, solange die Meldung frisch ist, fehlt das grüne „Live“; oben bleiben „Letzte Meldung …“ und der Warnsatz. Neue E2E „Vaty: a failed refresh keeps the data and drops "Live"“ mit Bildern `vaty-aktualisierung-fehlgeschlagen-1280-hell.png` und `-390-dunkel.png`.
- N1: Die Ansicht „Jetzt“ sagt wie die Plätze-Seite immer „Live“ (`now.liveAuto` entfernt). N2: Bei „veraltet“ steht die Zeit nur noch im gelben Hinweis, nicht zusätzlich oben. N3: Leertext ohne „Agenten“: „Hier erscheinen Plätze, sobald in deinem Konto welche belegt sind oder jemand aus deinen Teams seine Plätze mit dir teilt.“
- Tests: zuerst rot (baf0731f: vitest 2/38; E2E rot bei Zeit doppelt, Leertext und „Live“ bei fehlgeschlagener Aktualisierung), dann vitest 1056/1056, svelte-check 0 Fehler, E2E `seats-team` 17/17, `seats` 13/13, `now` 15/15. Playwright über `schwer-sperre.py`.
- Offen: In der Ansicht „Jetzt“ bleibt „Live“ bei fehlgeschlagenem Nachladen stehen (nicht Teil der Nachforderung).

## Nachtrag 04.12.2026 (15): Plätze für Team-Mitglieder, Nachforderung 2 nach Abnahme R2 (Karte `EF38C247`, Erwartung f-2cf9e148; nur PWA, kein Deploy)

- Anlass: Abnahme R2 „Needs changes“ (`orchestrator/runtime/abnahmen/f-2cf9e148.md`).
- H1: Die Zählzeile zählt wieder alle gezeigten Kacheln, auch den Sofort-Platz. Lino liest wieder „3 von 6“ wie vor `EF38C247`, Vaty „2 von 5“, weil Mitglieder den Sofort-Platz nie bekommen. Ersetzt die Entscheidung aus Nachforderung 1. Die E2E prüft die Zählzeile gegen die Kacheln (`countsMatchTiles`).
- M1/N2: Kein grünes „Live“ mehr, wenn die Meldung veraltet ist (eigene oder geteilte). Das Abzeichen heißt immer „Live“; „Automatisch aktualisiert“ ist entfallen.
- M2: Im Veraltet-Fall der E2E sind auch „seit“ und „Lebenszeichen“ gealtert; die Bilder sind neu aufgenommen.
- N1: „Karte „…“ öffnen“ statt „Karte öffnen: …“. N3: Desktop-Bilder warten auf die fertige Seitenleiste. N4: Der Knopf „Ändern“ vergrößert auf dem Handy den Zeilenabstand nicht mehr (Trefferfläche 44 px bleibt). N5: Der Leertext nennt auch eigene Agenten.
- Tests: zuerst rot (vitest 3/37, E2E rot bei Leertext, Link-Name, „Live“ bei veraltet und Zählzeile), dann vitest 1055/1055, svelte-check 0 Fehler, E2E `seats-team` 16/16 und `seats` 13/13.
- Offen: „Letzte Meldung vor … Min.“ steht im Veraltet-Fall oben und fett im Hinweis (gewollt doppelt, keine Abweichung).

## Nachtrag 03.12.2026: Nachforderung f-131cbb00 zu Schritt 7 (Karte `7CF265B4`; nur Server, kein Deploy)

- B1 (K3): MCP `update_milestone` (Titel/Datum, Zuordnungen bleiben) und `get_timeline` (bis 400 Tage, `unscheduled: true` für „Ohne Termin“), nur Grant-Projekte.
- B2: offener Balken (nur Beginn, nicht erledigt) liegt in jedem Fenster ab dem Beginntag; erledigte Karten enden am Beginntag.
- B3: `GET /v1/planning/timeline/unscheduled?projectID|groupID&limit&cursor` mit genau den Karten aus `unscheduledCount` (`total` = Zahl).
- Nits: `canEdit` je Meilenstein (N2), Punkt-Karten bekommen `lateDays` ab dem Fälligkeitstag (N3), Vertrag nennt den Weg zu Vorgängern außerhalb der Zeilen (N1), Migrationstest prüft bestehende Zeilenwerte nach dem Upgrade (N4).
- Verträge: `planning-ext.yaml` 1.5.0, `oauth-mcp.yaml` 1.30.0, Handbuch 1.73.0.
- Tests zuerst rot (Commit „Specify open bars …“: 10 Fehlschläge in 23 Tests), Protokolle unter `~/Development/orchestrator/runtime/nachweise/todolino-ux-s7/`.
- Auf main: 6463391c (rot), b9e33b66 (Umsetzung), 4d54b96d (Doku/Verträge); MariaDB-Lauf 23/23 in `runde2-mariadb.log`, nach Rebase SQLite 32/32 (`TimelineTests`, `MCPPlanningToolsTests`).
- Runde 3 (Abnahme, B1): Handbuch 1.73.0 nannte `plannedAt` ohne Fälligkeit fälschlich offenen Balken; jetzt überall gleich: nur `startOn` ist offen, `plannedAt` endet mit dem Termin, Beginn nach Ende reicht von Ende bis Beginn (Test hält das fest). N3: 1.71.0-Eintrag verweist auf 1.73.0.
- Runde 4 (Abnahme Runde 3, B1): `after_due` jetzt für jeden Beginn nach dem Balkenende, auch ohne `dueAt` (Ende des Termins), `lateDays` = Beginn − Ende; Code, Vertrag 1.5.1, Handbuch 1.73.1 und ADR gleich. Test zuerst rot (`runde4-rot.log`), dann 94/94 (`runde4-gruen.log`). N1: Versionen erhöht.

## Nachtrag 04.12.2026 (14): Seitenleiste, Nachforderung nach Abnahme R3 (Karte `24F7DABC`, Erwartung f-0354720d; nur PWA, kein Deploy)

- Anlass: Abnahme R2 nach Merge (`orchestrator/runtime/abnahmen/f-0354720d.md`, Nachforderung R3): zwei Nits, ein fehlender CI-Beleg, Bild „Alles beantwortet“ und Folgekarte für die App.
- Aufgabenzahl: graue Zahl hat jetzt ein Listen-Symbol (`ListTodo`, `data-icon=tasks`); in geteilten Zeilen kleinerer Abstand (`gap-1.5`), damit der Besitzername nicht abgekürzt wird.
- Handy, nicht aktuell: über der Reiterleiste eine Zeile „Zahlen nicht aktuell · Neu laden“ (`attention-stale-tab`), ohne Menü sichtbar; Knopf lädt nach, die Zeile verschwindet.
- Bild „Alles beantwortet“ (1280 hell/dunkel) aus dem E2E nach dem Beantworten der letzten Frage.
- CI-Beleg R2: E2E-Lauf 47217440281 grün auf ee409e47 (enthält 81ff8c99), CI 47216187940.
- Folgekarte Apple-App: `652BCAD4` (Kartentext von `24F7DABC` nennt PWA und App; App dort zurückgestellt).
- Prüfung: E2E zuerst rot (Symbol und Handy-Zeile fehlten), dann `sidebar-attention` 6/6, `assignment`/`connections`/`passkey-flow` 21/21, Vitest 1026/1026, svelte-check 0.
- Offen: Abnahme R3; Server-Deploy bei Lino.
## Nachtrag 04.12.2026 (18): Brain verwaltet Verbindungen, Nachforderung nach Abnahme R5 (Karte `5DE65616`, f-97ce0d65; kein Deploy)

- Befund 1 (K1, ein Recht mit zwei Namen): Die PWA-Namen der Rechte (`scope.*` in `de.ts`) sind jetzt die des Antrags (`ConsentPage.catalog`). Gilt für Antrag, Ergebnis, Verbindungszeile, Protokoll und Freigaben.
  - vitest `scopeLabels` liest den Swift-Katalog und vergleicht jedes Recht; vorher rot (5 von 23).
  - Weil Namen Kommas enthalten („Aufgaben, Spalten und Planung lesen“), stehen sie wie im Antrag in Anführungszeichen, der letzte mit „und“ (`quoteList`/`scopeList`).
  - Der Antrag nennt die Rechte in derselben Reihenfolge wie Zeile und Protokoll (`OAuthController.scopes`, vorher alphabetisch); Swift-Test erst rot.
- Befund 2: „Rückgängig“ an einer neu angelegten Verbindung heißt „Rückgängig: Verbindung widerrufen“. Es fragt erst nach („Neue Verbindung „…“ widerrufen? … Wiederherstellen lässt sie sich danach nicht …“), im Kasten und im Protokoll. „Abbrechen“ hat den Fokus und gibt ihn an den Knopf zurück. Gilt nur für `connection.created`; die anderen Arten wirken sofort und lassen sich wiederherstellen. vitest erst rot; E2E-Test „undoing a new connection …“ mit Bildern 11–11f.
- Befund 3: Das Protokollbild am Desktop ist jetzt der Abschnitt „Protokoll“ selbst (Elementbild), ohne Formular darüber.
- Befund 4: Orchestrator `93116377` (`deploy/NEUER-RECHNER.md:12` ohne „Browser-Zustimmung“). Eigener Fund mit demselben Text: `921e6e40` (`tools/neuer-rechner.sh`).
- Befund 5: Die Bildunterschrift auf S. 7 verweist nicht mehr auf Bild 10b. Kapitel 8.1/8.4/8.5 nennen den neuen Knopf und die Rückfrage; das PDF hat 8 Seiten.
- Kleinigkeiten:
  - Die Legende heißt „Diese Projekte kommen dazu. …“ und stimmt damit auch bei einer Neuanmeldung.
  - Die Haken-Zeilen sind am Handy 44 px hoch (E2E misst nach).
  - Bild 3d wird erst nach dem Verschwinden des „Für dich“-Zeichens aufgenommen.
- Lino hat das Review BCA0B902 am 4.12. um 13:10 angenommen, noch ohne die Rückfrage. Abnahme R6 (Needs changes) verlangt deshalb die Belege an der Karte und ein neues Review mit dem Bild der Rückfrage. Dazu kommen die Nits: Die Rückfrage nennt keine „Tokens“ mehr, und das neue Bild 11c2 zeigt die widerrufene Verbindung in der Liste.
- CI 47340067914 und E2E 47343185468 auf 93174eaa grün: connection-requests Chromium 12, Firefox 11, WebKit 11; passkey-flow 21.
- Prüfung: vitest 1127, Swift alle Tests (Exit 0), svelte-check 0 Fehler, E2E connection-requests Chromium 12 (mit dem echten Skript über `E2E_ORCHESTRATOR`).

## Nachtrag 04.12.2026 (17): Brain verwaltet Verbindungen, Linos Antworten V1–V4 umgesetzt (Karte `5DE65616`, f-97ce0d65; kein Deploy)

- Linos Antworten vom 4.12., 07:15: V1 „Kein Web-Push, Abzeichen reicht“, V2 „Keine Sperrliste, du streichst im Antrag“, V3 „Ja: Skripte beantragen über das Brain“, V4 „30 Tage wie beim Papierkorb“.
- V1 und V4: nichts zu bauen. Es gibt keine Web-Push-Karte, und die 30 Tage waren schon gebaut.
- V2, Streichen im Antrag:
  - `ActionImpact.projects` nennt die beantragten Projekte (`action-requests.yaml` 1.3.0).
  - `POST /action-requests/{id}/confirm` nimmt `dropProjectIDs` an. Erlaubt ist das nur bei `connect_service` und nur für beantragte Projekte, sonst gibt es 400 `invalid_projects` bzw. `cannot_drop_projects`.
  - Die PWA zeigt je Projekt einen Haken, „Die Verbindung bekommt „X“ nicht.“ und nach dem Tipp „Von dir gestrichen: „X““. Die Namen werden beim Tipp festgehalten, weil der Antrag danach nur noch die behaltenen Projekte nennt; in WebKit/Firefox fehlte der Satz sonst.
  - Swift-Test `testThePersonStrikesProjectsInTheRequestBeforeTheTap` rot→grün; vitest `connectionStrike` nach dem Code geschrieben; neuer E2E-Test mit den Bildern 3c/3d.
- V3: Die Skripte im Orchestrator (Commit `3513bc01`, `tools/todolino_mcp.py`) öffnen keinen Browser mehr. Sie geben dem Brain den `request_connection`-Antrag und holen die Anmeldung per `--abholen` ab. Eine kaputte Anmeldung wird unter demselben Namen erneuert.
- Kapitel 8 auf „Stand Runde 5“: 8.4 mit Streichen, 8.6 mit den Entscheidungen; das PDF hat 8 Seiten.
- Nach Abnahme R4 (Befunde 1, 4–9): Der E2E-Test „a setup script asks through the brain …“ deckt den ganzen Weg einer neuen Verbindung ab:
  - Antrag mit zwei Haken, Streichen, Bestätigt, vom Dienst abgeholt, „Verbindung angelegt“ im Protokoll.
  - Danach ein zweiter Antrag mit demselben Namen: `renew`, keine zweite Verbindung.
  - Mit `E2E_ORCHESTRATOR=<Orchestrator-Checkout>` läuft das echte `tools/todolino_mcp.py` (`--einrichten-chat`, `--abholen --chat`) mit HOME im Temp-Ordner; in CI wird dieselbe Anfrage literal gestellt.
  - Bilder 3b, 3e, 3f, 3g. Protokollbilder beginnen an der Überschrift „Protokoll“.
- Eigener Fund beim Ansehen von 3e: Eine Verbindung, die das Brain gerade angelegt hat, trug „Vom Brain geändert am …“. Bei `connection.created` steht jetzt „Vom Brain angelegt am …“, wie im Protokoll („Verbindung angelegt“). Der E2E prüft das; gegen den alten Build war er rot. Kapitel 8.4 nennt es.
- Prüfung:
  - Swift (Filter): 125 Tests, 0 Fehler; vitest 1080; svelte-check 0 Fehler.
  - E2E connection-requests (lokal über `tools/sparsam`, mit dem echten Skript): Chromium 11, WebKit 10, Firefox 10.
  - E2E brain-mandate 10, connections 5, mandate-relogin 7, action-requests 2.
- Offen: Abnahme R5; Frage 84B62AAC (alte Anhänge); Server-Deploy bei Lino.

## Nachtrag 04.12.2026 (16): Brain verwaltet Verbindungen, Nachforderung nach Abnahme R3 (Karte `5DE65616`, f-97ce0d65; kein Deploy)

- Anlass: Abnahme R3 „Needs changes“ ohne Blocker (`orchestrator/runtime/abnahmen/f-97ce0d65.md`).
- Rechte im Antragstext als Namen in „…“, Einzahl/Mehrzahl: „… neu anmelden und das Recht „Anhänge lesen“ erteilen“ (`ConnectionRequestService.rightsPhrase`, Swift-Test rot→grün).
- Überzählige Dublette: Marke „Vermutlich überzählig“ steht in der Grundzeile, die Knöpfe bleiben am Desktop in einer Zeile. Nie genutzt: „Diese wurde noch nie genutzt, die andere zuletzt am …“ (`surplusReasonKey`, vitest rot→grün).
- Fehlgeschlagenes Rückgängig/Wiederherstellen: nur noch „Erneut versuchen“, Fokus springt dorthin, „möglich bis …“ bleibt (Verbundene Apps und Protokoll).
- E2E-Testdaten widerspruchsfrei: Zwilling wird nach dem Wiederherstellen nicht mehr benutzt (bleibt „Noch nie genutzt“); verpasste Abholung nutzt die echte Bestätigungszeit und die Frist eine Stunde danach. Protokollbild am Desktop ohne Ganzseitenaufnahme.
- Prüfung: vitest 1072, svelte-check 0, Swift 124 (0 Fehler), E2E connection-requests Chromium 10/WebKit 9/Firefox 9, brain-mandate 10, connections 5, mandate-relogin 7, action-requests 2.
- Offen: V1–V4 (Fragen C316D5E1, 63564342, F412FE38, 6B72921B) warten auf Lino; S5b/S6/S9 erst danach oder auf eigener Karte mit Linos Zustimmung.

## Nachtrag 04.12.2026 (15): Brain verwaltet Verbindungen, Nachforderung nach Abnahme R2 (Karte `5DE65616`, Erwartung f-97ce0d65; Backend + PWA + Verträge + Kapitel 8, kein Deploy)

- Anlass: Abnahme R2 „Nachbesserung“ (`orchestrator/runtime/abnahmen/f-97ce0d65.md`).
- Dubletten: Behalten wird die zuletzt genutzte; hat keine gearbeitet, die neueste. Nur die behaltene trägt den Satz. Die andere bekommt „Vermutlich überzählig“ mit Grund. Jeder Eintrag zeigt „Angelegt am …“ mit Sekunden (`oauth_grants.created_at`, Migration `AddOAuthGrantCreatedAt`).
- Texte nach 8.4/8.5:
  - „Dienst angemeldet um …“ und „Neu dabei:“.
  - Der Hinweis nennt „Anmeldung erlauben“.
  - Antrag: „… neu anmelden und X hinzufügen. Es entsteht keine neue Verbindung.“
  - Fehler nennt das Projekt ohne Vollmacht (`result.projectNames`).
  - Bei Ablehnung: „An „X“ hat sich nichts geändert.“
- Protokoll:
  - eigene Art „Antrag abgelehnt“ (`connection.request_rejected`)
  - „bestätigt von dir um …“
  - „ausgeführt von der Verbindung „Brain““
  - gleichnamige Verbindungen mit „angelegt am …“
  - Rückgängig/Wiederherstellen mit „möglich bis …“ (30 Tage, V4 vorläufig)
- Rückmeldung grün direkt am Eintrag, mit Fokus. Die drei Knöpfe bleiben am Desktop in einer Zeile.
- Verträge: `connections.yaml` 1.12.0, `action-requests.yaml` 1.2.0.
- Wegwerf-Instanz für Tastatur und Fokus: `scripts/verbindungen-wegwerf.sh`. Startet ein frisches Backend mit allen Zuständen und einem offenen Antrag, öffnet Chromium sichtbar; Ctrl+C löscht alles.
- Tests: Swift 145 (Verbindungen) grün nach rot; vitest 1068; svelte-check 0; E2E `connection-requests` Chromium/WebKit/Firefox.
- Offen: V1–V3 (Fragen C316D5E1, 63564342, F412FE38), V4 (6B72921B); Review an Lino.

## Nachtrag 03.12.2026 (12): Brain verwaltet Verbindungen, Nachforderung nach Abnahme R1 (Karte `5DE65616`, Erwartung f-97ce0d65; Backend + PWA + Verträge + Konzeptkapitel, kein Deploy)

- Anlass: Abnahme R1 „Block“ (`orchestrator/runtime/abnahmen/f-97ce0d65-runde1.md`), Hauptpunkte S3 (Projekte außerhalb der Vollmacht entfernen) und S1 (`list_connections` zeigt den Rest), fehlende Zustandsbilder.
- Server: Entfernen auch außerhalb der Vollmacht, `otherProjects` in `list_connections` und `set_connection_projects`; `revoke_connection` mit Grund `brain`; Rückgängig `POST /v1/settings/brain-mandate/audit/{id}/undo` (Wiederherstellen, Projekt zurück, Erneuerung zurücknehmen, angelegte Verbindung widerrufen); alte Anmeldung gilt bis zur Abholung; `GET /oauth/grants` mit `brain_revocation`, `sign_in`, `brain_change`, `revoked_at`; Protokoll mit Verbindungs- und Projektnamen, `addedScopes`, `undoneAt`, `undoable`; Migration `AddBrainConnectionAuditUndo` (additiv); Apple-Push nennt die Verbindung. Vertrag `connections.yaml` 1.11.0, ADR 0032 Nachtrag 3.12. abends.
- PWA: „Vom Brain widerrufen“ mit Zitat und „Wiederherstellen“ sichtbar in der Liste, Kasten „Vom Brain geändert“ mit Neu/Entfernt/Rechte, Zitat und „Rückgängig“, Marke „neu“ an Projekten, Anmeldestatus des Dienstes, Erklärung zu „Doppelt“ als Text und „Vermutlich überzählig“, Überschrift „Entschieden“ nach dem Tipp, Erfolg grün mit Symbol, Zitat als eigene Zeile, Fehltexte mit nächstem Schritt, Protokoll mit eigenen Arten und Rückgängig, Abzeichen der Tab-Leiste neben dem Symbol.
- Konzept: Kapitel 8 „Verbindungen durch das Brain verwalten“ (`design/berechtigungskonzept/teile/80-verbindungen-brain.html`, PDF `kapitel-verbindungen.pdf`, 6 Seiten, Fragen V1–V4 an Lino).
- Bilder: `docs/screenshots/verbindungsantrag/` 1-dubletten bis 10-protokoll, Desktop und 390 px, hell und dunkel (E2E `connection-requests.spec.ts`).
- Prüfung R2: Swift `ConnectionProjectsByMandateTests`/`ConnectionRequestTests`/`BrainMandate*` 70 Tests grün (alte Erwartungen „unsichtbar“/„Entfernen verweigert“ an S1/S3 angepasst, Migrationstest führt `AddBrainConnectionAuditUndo` mit), vitest 1049 grün, svelte-check 0 Fehler, E2E `connection-requests` Chromium 10/10 (neu: Bild 4b-abholfrist-abgelaufen; Name bricht bei 390 px nicht mehr mitten im Wort).
- CI: erster Push 2290c77f auf Linux rot (Rückgängig fand die Zeilen einer Änderung per exaktem Datumsvergleich nicht), Fix 116b2801 (Zeitfenster, angeklickte Zeile immer dabei; Bildtest Abholfrist nur Chromium). Auf main bdae8bdc: CI 47233035847 grün, E2E 47236425312 grün (Chromium/Firefox/WebKit), Pages grün. Kein Deploy.
- Offen (Fragen an Lino im Kapitel): Web-Push in der PWA (V1), Vorbelegung nach Portfolio/Sperrliste (V2), Einrichtungs-/Anmeldeskripte auf `request_connection` umstellen (V3), Frist Wiederherstellen (V4). Review an Lino und Anhänge an der Karte: Session ohne Todolino-Anmeldung, das Brain hängt an.

## Nachtrag 03.12.2026 (13): Telefon T1-4 Nachforderung R1, Kubus-Sperre strukturell (Karte `044F3620`, Abnahme f-034eb903 Runde 1)

- Befund B1: Die OpenAI-Sperre hing am Wort „kubus“ im Antworttext; eine Lage-Antwort mit Kubus-Inhalt ohne das Wort wäre an OpenAI gegangen.
- Umgesetzt: `/v1/runner/voice/jobs/{id}/transcript` liefert `cloudVoice` (`contracts/voice.yaml` 1.4.0). `false`, sobald eine gesprochene Zeile aus einem lokal-only-Projekt stammt (Projekt- oder Elternname enthält „kubus“, oder Projekt/Elternprojekt in `TODO_VOICE_LOCAL_ONLY_PROJECTS`; ohne Projekt fail-closed). Review-Zeilen nennen jetzt ihr Projekt. ADR 0030 Nachtrag R1, `BETRIEB.md` (Umgebungsvariable; für Produktion die ID von Kubus Website setzen).
- Runner (Apple-Repo, Branch `t3/voice-r1`): OpenAI nur bei `cloudVoice: true`, gekürzte Sprachfassung (1200 Zeichen + „Den Rest findest du im Kanal.“), OpenAI-kompatible HTTP-Erkennung, Zeiten je Schritt im Log.
- Prüfung: `VoiceBrainReplyTests` zuerst rot (`36d6e547`: 14 Tests, 5 rot), danach 14/14 grün.
- Offen: `TODO_VOICE_LOCAL_ONLY_PROJECTS` in Produktion setzen (Deploy bei Lino); Sprachkosten in Todolino sichtbar machen (`usage.yaml` kennt nur Tokens).

## Nachtrag 03.12.2026 (12): Seitenleiste, Nachforderung nach Abnahme R2 (Karte `24F7DABC`, Erwartung f-0354720d; nur PWA, kein Deploy)

- Anlass: Abnahme R2 „Needs changes“ (`orchestrator/runtime/abnahmen/f-0354720d-runde2.md`): im Zustand „nicht aktuell“ waren die Abzeichen mit `opacity-50` abgeblasst (Zahlen 2,2 bis 2,9 : 1); dazu Nits (graue Aufgabenzahl unbeschriftet, Reiter-Abzeichen berührt das Symbol, 10-px-Warnsymbol, Mischsymbol liest sich als „Chat“, Wort „Hinweise“ vage, am Handy kein Fehlerhinweis).
- Neu: kein Abblassen mehr. Nicht aktuell zeigt ein Wolke-durchgestrichen-Symbol in voller Farbe an „Für dich“ (Seitenleiste) und links neben dem Reiter-Symbol am Handy; die Projektzeilen behalten ihre Breite (geteilte Zeile muss passen), ihr zugänglicher Name endet auf „(nicht aktuell)“. Zeile unter „Für dich“: „Zahlen nicht aktuell · Neu laden“ (Tooltip: „Offene Fragen und Reviews konnten nicht nachgeladen werden“), am Handy im Menü. Gemischt: Fragezeichen- und Klemmbrett-Symbol nebeneinander statt zwei Sprechblasen. Reiter-Abzeichen 3 px neben dem Symbol, 18 px hoch, Warnsymbol 12 px. Graue Aufgabenzahl mit Tooltip und Bildschirmleser-Text „N offene Aufgaben“.
- Kontrast gemessen im Browser (E2E `markContrasts`, Canvas löst oklch auf), nicht aktuell, hell/dunkel: rot 4,77/6,89, dezent 4,95/5,28, „Für dich“ gefüllt 5,17/5,17, Symbol 6,01 bis 7,97; Deckkraft überall 1.
- Prüfung: zuerst rot gegen den alten Code (`opacity 0.5` am Abzeichen; Mischsymbol und Aufgabenzahl fehlten), danach `sidebar-attention` 6/6 mit 21 Bildern; Vitest 1014/1014; svelte-check 0.
- review-variants rot auf main (f3d759a0, 9a273c16) kommt nicht von dieser Karte: Reiter „Aktivität“ hieß inzwischen „Verlauf“ (behoben in 95c482cc) und Variantenbilder; die Spec berührt die Seitenleiste nicht.
- Offen: Abnahme R3; Swift-App laut Lino 1.12. zurückgestellt; Server-Deploy bei Lino.

## Nachtrag 03.12.2026 (10): Plätze für Team-Mitglieder (Karte `EF38C247`, Erwartung f-2cf9e148; Backend + PWA + Vertrag, kein Deploy)

- Grundlage: Berechtigungskonzept `C10D41E1` Kapitel 3 (P1 bis P3, Präzisierung P2), ADR 0049 (ersetzt in ADR 0047 „nur dort lesbar“).
- Server: `GET /v1/seats`/MCP `get_seats` liefern additiv `visibleTo` (Eigentümer) und `shared` (Mitglieder). Filter im Server: Projekt und Karte nur bei Leserecht (Namen aus der DB, Karte nur wenn sie zum Projekt gehört), sonst `otherProject`; Sperrgrund nur als festes Wort `blockCategory`; Platzname nur `<Art>-<Nummer>`, sonst „Platz n“; kein Kopf, Auftrag, Marken, Sofort-Platz. MCP zusätzlich nur erlaubte Projekte der Verbindung. `PUT /v1/seats/visibility`, Tabelle `seat_visibility` (Migration `CreateSeatVisibility`, ungeprüft auf MariaDB außer CI). `contracts/seats.yaml` 1.1.0, Handbuch 1.71.0.
- PWA: Zählzeile „2 von 5 Plätzen frei · 2 belegt · 1 gesperrt“ für alle, „Sichtbar für: Team … · Ändern“ (Popover mit Schalter je Team), Abschnitt „Plätze von Lino · du siehst sie als Mitglied von Team LAB.“, Kachel „Anderes Projekt“, Leerzustand „Noch keine Plätze“.
- Tests: `SeatsSharingTests` 19 Fälle nach Testliste 3.7 (zuerst 19/19 rot, dann grün), `SeatsTests` 13 grün, vitest 1025 grün, svelte-check 0 Fehler, E2E `seats-team.spec.ts` (zwei echte Konten) und `seats.spec.ts`.
- Offen: Knopf „Zugriff anfragen“ (zweite Stufe), Karten 2/3 des Konzepts, Apple-Oberfläche, Hilfe-Seite erwähnt die Team-Sichtbarkeit noch nicht.

## Nachtrag 03.12.2026 (11): Seitenleiste, Nachforderung nach Abnahme R1 (Karte `24F7DABC`, Erwartung f-0354720d; nur PWA, kein Deploy)

- Anlass: Abnahme R1 „Needs changes“ (`orchestrator/runtime/abnahmen/f-0354720d.md`): rote Zahl im gemischten Projekt las sich als „alle blockierend“; kein Beleg für geteilte Projekte; Politur (Review-Symbol, „Für dich“ unterscheidbar, Reiter-Symbol verdeckt, stiller Altstand nach Ladefehler).
- Neu: `AttentionMark` zeigt zwei Teile: rot mit Warnsymbol nur die blockierenden, daneben dezent der Rest mit Symbol je Art (Sprechblase Fragen, Klemmbrett Reviews wie auf den Review-Karten, zwei Sprechblasen gemischt); `markParts` in `sidebarAttention.ts`, `Mark.reviews` neu. „Für dich“ und Reiter: Rest gefüllt ohne Symbol (zählt auch Pläne, Bestätigungen, Zugriffsanfragen). Reiter-Abzeichen steht neben dem Symbol, auch dort mit Warnsymbol. `workspace.attentionStale`: schlägt das Nachladen fehl, sind die Abzeichen blass und unter „Für dich“ steht „Hinweise nicht aktuell · Neu laden“.
- Geteilte Zeile („Mit mir geteilt“, Besitzername): Name wurde um 6 px abgekürzt; Abzeichen-Teile `px-1` statt `px-1.5`, kein Extra-Abstand hinter dem Namen. E2E prüft bei 1280 und 390, hell und dunkel: eine Zeile, Reihenfolge Name, Abzeichen, Aufgabenzahl, nichts abgekürzt oder überlappt.
- Prüfung: zuerst rot (Vitest `sidebarAttention.test.ts` 4 Fehler: `reviews` fehlt, `markParts` fehlt; E2E `sidebar-attention` rot an `data-count`). Danach grün: `sidebar-attention` 6/6 (inkl. Bilder), `assignment` 18/18, `connections` 5/5, `passkey-flow` 21/21 (ein Lauf davor rot im Schnellanlegen-Test, nicht berührt); Vitest 1014/1014; svelte-check 0.
- Bilder: 14 Bilder neu in `~/Development/orchestrator/runtime/nachweise/todolino-seitenleiste-markierung/` (`BILDER.md`, `INVENTAR.md`).
- Offen: Abnahme R2; Swift-App laut Lino 1.12. zurückgestellt; Server-Deploy bei Lino.

## Nachtrag 03.12.2026 (10): Plätze-Ansicht, Warteschlange rechts: Gestaltungsvorschläge (Karte `15E7AF83`, Erwartung f-266f6c13; nur Gestaltung, nichts gebaut)

- Drei Varianten (A Spalte rechts, B Liste und Spalte, C drei Spalten), je hell und dunkel in 390 und 1280 px, dazu ein Bild mit den Zuständen (leer, Laden, Fehler, Mitglied). Vergleich und Empfehlung A: `design/plaetze-warteschlange/vergleich.md`, Bilder in `design/plaetze-warteschlange/bilder/`, Erzeugung mit `node design/plaetze-warteschlange/aufnahme.mjs`.
- Gemeinsam: Kopfleiste statt vier Kacheln (Reset nur, wenn gemeldet), knappe Codex-Kachel, Klartext statt `frist_ueber`/`folge`, Sofort-Platz als Ziel (Ziehen plus Knopf „Sofort starten“), am Handy unter den Plätzen; Mitglieder-Sicht nach Berechtigungskonzept Kap. 3.
- Offen: Linos Wahl der Variante (Frage an `15E7AF83`). Danach Bau in der PWA (Vertrag `queue`, Klartext-Zuordnung in `seats.ts`, E2E). Der Orchestrator-Teil f-079be8dc ist getrennt.
- Todolino-Werkzeuge waren in dieser Session nicht angemeldet; Board-Texte stehen in der Rückmeldung an das Brain.
## Checkpoint 03.12.2026 – UX-Umbau Schritt 7: Zeitleiste, Daten (Karte `7CF265B4`, Erwartung f-131cbb00; nur Server, kein Deploy)

- Neu: optionales Kalenderdatum `start_on` (`task_planning.start_on`, Migration `AddStartOnToTaskPlanning`, Text `YYYY-MM-DD`); PUT, `PATCH /v1/tasks/{id}/schedule` und MCP `update_task_planning` schreiben es nur, wenn der Schlüssel gesendet wird. `planned_at` unverändert (Kalender, automatischer Start). Wiederholungen verschieben `start_on` mit.
- Neu: `GET /v1/planning/timeline?from&to&projectID|groupID&timeZone&limit&cursor` mit Beginn, Ende, Fortschritt, Meilensteinen, Kanten nur der Seite und Konflikten `after_due`, `prerequisite_open`, `prerequisite_later` samt `lateDays`; Fenster höchstens 400 Tage, seitenweise. `PATCH /v1/planning/milestones/{id}` (Titel, Datum).
- Zeitzonenregel (ADR `Sources/TodoKit/PlanningExt/ADR.md`, Nachtrag 03.12.): Datum ohne Uhrzeit hat keine Zeitzone; Zeitpunkte werden auf ihren Kalendertag in `timeZone` (Standard UTC) abgebildet.
- Verträge: `planning-ext.yaml` 1.4.0, `oauth-mcp.yaml` 1.29.0, Handbuch 1.71.0. Keine PWA-Oberfläche (Schritt 8).
- Tests zuerst rot (Commit `4061b5a4` „Specify start_on …“: Kompilierfehler, nach Modellfeld 52 Fehlschläge in 20 Tests), dann grün: `TimelineTests` (8) und `MCPPlanningToolsTests` (13). MariaDB (eigene Wegwerf-Instanz 13.1.2): `TimelineTests` 8/8 grün inkl. Migrationstest, dazu `MCPPlanningToolsTests`, `PlanningExtTests`, `ScheduleTests` 41/41 (Instanz danach entfernt). Volle Swift-Suite (SQLite) nach Rebase: 1.355 Fälle, 37 übersprungen, 0 Fehler. GitHub-CI grün (Lauf 47192568981 auf `f3d759a0`, enthält `1dd3b2f8`).
- Offen: Sync (`task.planning`, Feed) trägt `startOn` noch nicht (Apple braucht es erst mit der Zeitleiste); kein MCP-Werkzeug für Zeitleiste und Meilenstein-Ändern.

## Nachtrag 04.12.2026 – Schritt 2 „Ein Kartenfenster“: Nachforderung nach Runde 4 (M1, M2; nur PWA, kein Deploy)

- M1: Ohne Bearbeitungsrecht sind die Kreise der Unteraufgaben gesperrt (`disabled`); unter der Liste steht „Dafür brauchst du die Rolle Bearbeiten.“, der Satz ist auch ihre Beschreibung für Screenreader (`CardSubtasks` mit `readOnlyReason`). Test R4-M1 zuerst rot auf `206da12c` (`f22f7120`), Umsetzung `6c0ee97b`; `card-window-acceptance.spec.ts` 16/16 grün.
- N2: gesperrte Häkchen zeigen `cursor-not-allowed`. N4: Bild `ohne-recht-projektmanagement` ohne Anschnitt (mittig gescrollt). N1/N3 nicht geändert.
- M2: 22 Sammelbilder neu, jedes mit Kopfzeile „Gültiger Stand: Runde 5, Code 6c0ee97b“; neues Bild `ohne-recht-unteraufgaben`. Kartenhinweis C9DE61B1 nennt jetzt die gültigen Bilder; Review mit dem aktuellen Stand gestellt.

## Nachtrag 04.12.2026 – Schritt 2 „Ein Kartenfenster“: Nachforderung nach Runde 3 (M1–M3; nur PWA, kein Deploy)

- M1: Ohne Kommentarrecht zeigt das leere Gespräch „Noch keine Nachrichten.“ statt „… Schreib die erste.“ (`card.chat.emptyRead`, `comments-empty`).
- M2: Ohne Bearbeitungsrecht gibt es bei Abhängigkeiten kein „Entfernen“ und kein Auswahlfeld, beim Meilenstein kein „×“ und keine Auswahl (`TaskDependencies`/`TaskMilestone` mit `readonly`).
- M3: Review `C5481296` (Runde 2, Bilder von Build 5383b896) ist zurückgezogen; ein neues folgt erst nach der Abnahme.
- Commits: `3364bfbb` (Tests R3-M1/R3-M2), `36b47d3b` (Umsetzung, Bilder-Skript mit Leserolle bei Projektmanagement). Vitest 1.071 und svelte-check grün.
- Selbst gefunden (gleiche Art wie M2, hier M4): Leser bekamen bei Abnahmekriterien Eingabefeld, „Kriterium hinzufügen“, „×“ und ein bedienbares Häkchen; jetzt nur lesend (`TaskCriteria` mit `readonly`). Commits `52a5e3eb` (Test, rot auf `36b47d3b`), `206da12c`.
- Nachweis (Brain 04.12.: Playwright in laufender Session nur über `schwer-sperre.py`, Swap 85 %): R3-M1 und R3-M2 rot gegen den Build vor `36b47d3b`, R3-M4 rot gegen `36b47d3b`; danach `card-window-acceptance.spec.ts` 15/15 grün. Bilder neu, 21 Sammelbilder (neu `ohne-recht-projektmanagement`, Text zu `ohne-recht-anhaenge` für M1).

## Nachtrag 04.12.2026 – Schritt 2 „Ein Kartenfenster“: Abnahme-Runde 3 (Karte `5D791330`, Bericht `abnahmen/f-a117e8e4.md`, B1–B9; nur PWA, kein Deploy)

- B1: Status steht unter dem Titel neben der Kartennummer (`card-status-head`, farbiger Punkt, für Screenreader „Status: …“) und ändert sich dort sofort nach der Wahl im Menü, am Computer und am Handy ohne Scrollen.
- B4: Ohne Bearbeitungsrecht zeigt die Seitenspalte oben den Grund (Schloss, „Dafür brauchst du die Rolle Bearbeiten.“), keine „+“/„×“, Priorität ausgegraut, kein automatischer Start; Anhänge ohne Hochladen mit Grund, Gespräch ohne Nachrichtenfeld mit „… Rolle Kommentieren.“ (`TaskPlanning`, `TaskLabels`, `TaskAttachments`, `CardConversation`/`TaskComments` mit `readonly`/`readOnlyReason`).
- B5: Am Handy stehen nur Zuständig, Datum und Priorität oben; Projekt, Etiketten, Erinnerungen, Wiederholung, automatischer Start, Abhängigkeiten und Details liegen hinter „Weitere Felder: Projekt, Etiketten, Erinnerungen …“. Damit passen Beschreibung und Reiter auf den ersten Bildschirm (390 × 844).
- B6: Der Schalter heißt „Zum geplanten Start automatisch beginnen“, Erklärung „Ein Agent auf deinem Mac beginnt die Karte dann von selbst.“; kein „Wächter“ mehr, und er liegt am Handy hinter „Weitere Felder“.
- B2/B3: alle Bilder neu (`abnahme-bilder.spec.ts`, jetzt auch Verlauf, Anstehend, Rolle „Lesen“ mit Seitenspalte und Anhängen), 20 Sammelbilder unter `design/ux-konzept/schritt-2/sammelbilder/` mit „Hier prüfen“; `BILDER.md` neu. Bilder gehen nur ans Brain (Inventar); die Bilder an der Karte von vor Runde 3 sind veraltet und nicht mehr Teil des Reviews.
- Nits: B8 Testname „oldest first“ (`card-tabs.spec.ts`), B9 Bildtext „karte-laden“ ohne „Wird geladen …“. B7 („Jemand“ als Autor der Notizen) ist vorbestehend und nicht geändert.
- Prüfung: `card-window-acceptance.spec.ts` um drei Tests erweitert, zuerst rot (Commit `38aa5d28`), danach 12/12 grün; Vitest 1.054, svelte-check 0 Fehler; 22 betroffene Browser-Specs grün.
- Commits auf main: `38aa5d28` (rot), `08f0f0d7` (Umsetzung), dazu der Bilder-Commit. Fremd und nicht angefasst: `connection-requests`/`ConnectionRequestTests` (Karte 5DE65616, f-97ce0d65).

## Nachtrag 04.12.2026 – Schritt 2 „Ein Kartenfenster“: Abnahme-Nacharbeit (Karte `5D791330`, Bericht `abnahmen/f-a117e8e4.md`, B1–B11; nur PWA, kein Deploy)

- B1: Kartenfenster, Zeile und Board nutzen ein gemeinsames Menü `TaskMenuItems.svelte` (Link, Projekt öffnen, hoch/runter und Spalten nur auf dem Board, Status, Verschieben, Löschen); im Kartenfenster lässt sich der Status jetzt setzen.
- B2: Am Handy steht die Seitenspalte (Zuständig, Datum, Priorität …) direkt unter dem Titel (Flex-`order`, `max-md:contents`); K2 am Handy ohne Scrollen.
- B4: Statuseinträge mit `aria-pressed` und Haken. B5: Häkchen-Rand `border-muted-foreground` (≥ 3:1 hell und dunkel, im E2E berechnet). B8: Status-Hinweis als Text mit Punkt statt Badge.
- B6: Fortschrittsnotizen nur im Verlauf (älteste zuerst, Hinweis korrigiert); Übersicht zeigt „Letzte Meldung“ mit „Alle N im Verlauf“.
- B7: Knopf „Datei hochladen …“ statt Browser-Dateifeld, Wahl lädt sofort hoch, „Art“ mit einem Satz erklärt.
- B9: Ohne Bearbeitungsrecht steht der Grund sichtbar oben im Menü; Status, Verschieben und Löschen bleiben sichtbar und ausgegraut.
- B3/B10: Bilder mit `design/ux-konzept/schritt-2/abnahme-bilder.spec.ts` (Handy mit `hasTouch`/`isMobile`, „⋯“ angetippt), 15 Sammelbilder mit Zeile „Hier prüfen“ an der Karte (Build `5383b896`); E2E B10 prüft `opacity: 1` auf Touch.
- B11: Klickwege 1, 2b, 3 jetzt vorher/nachher gemessen (Überblick zeigt nur Projekte in der Ansicht „Projektmanagement“; das Skript stellt sie für 2b/3 um); Tabelle in `schritt-2/README.md` und als post_progress.
- Prüfung: neue Spec `web/e2e/card-window-acceptance.spec.ts` (9 Tests) zuerst rot auf dem alten Build (8 von 9 rot, B10 schon grün, weil das Verhalten bereits stimmte), danach 9/9 grün; Vitest 1.026, svelte-check 0 Fehler; 36 betroffene Browser-Specs grün (`answer-no-jump` und `card-tabs` je einmal unter Last rot, einzeln grün).
- Commits auf main: `daa0218e` (rot), `449d0401`, `59b56b2e`, `5383b896`. Nachbesserung: E2E-CI `47224266377` zeigte `plan-approval` mobil in allen drei Browsern rot (Reiterleiste 20 px unter dem Rand, weil der Handy-Scrollbereich jetzt `pt-5` hat); die Reiterleiste klebt am Handy jetzt bei `-top-5`, lokal `plan-approval`, `card-tabs`, `card-detail`, `card-window-acceptance` grün.
- Fremd und nicht angefasst: Swift `ConnectionRequestTests` (Brain-Vollmacht, Karte 5DE65616) auf `2290c77f` rot.

## Checkpoint 03.12.2026 – UX-Umbau Schritt 2 „Ein Kartenfenster“ (Karte `5D791330`, Erwartung f-a117e8e4; nur PWA, kein Deploy)

- Das Aufgabenfenster (`TaskDetail`, „Details“ in Listen, `?task=` der Projektseite) ist im Kartenfenster aufgegangen. Planung, Etiketten, Erinnerungen, Wiederholung und Abhängigkeiten speichern sofort in der Seitenspalte. Die Seitenspalte übernimmt Änderungen anderer live, auch bei offenem Fenster.
- `?task=<id>`, `/task/<id>` und `/aufgabe/<id>` werden zu `?card=task:<id>`. Alte Reiter: `activity`/`report` führen zu `history`, `pipeline`/`changes`/`tests` zu `tech`.
- Reiter Übersicht · Verlauf (Bericht und Ereignisse) · Technik (Pipeline und Live, nur mit Daten oder als aktueller Reiter).
- Zeilen (Projektliste, Heute/Anstehend/Als Nächstes, Eingang) zeigen Häkchen, Titel und einen Statushinweis bei „In Arbeit“/„In Prüfung“. Dazu kommt ein Menü „⋯“ (`TaskMenu.svelte`, auch auf dem Board), das auch per Rechtsklick und langem Druck aufgeht: Öffnen, Link, Status, Verschieben, Löschen mit Rückfrage. Neue Bausteine `TaskLine.svelte` und `TaskMenu.svelte`. `TaskDetail.svelte` und `TaskRow.svelte` sind entfernt.
- Klickwege (`design/ux-konzept/ist/klickwege.spec.ts`, K1–K6) und Bilder vorher/nachher stehen in `design/ux-konzept/schritt-2/README.md`. Status setzen kostet einen Klick mehr (1 → 2), Titel und Fälligkeit brauchen kein Scrollen mehr, je Zeile gibt es 2 statt 5 Bedienelemente.
- Prüfung:
  - Zuerst rot: Vitest mit 10 Fehlern; `card-window.spec.ts` auf dem alten Build.
  - Danach grün: Vitest mit 1.002 Tests, svelte-check mit 0 Fehlern, die neue Spec `card-window` (8 Tests) und die angepassten Browser-Specs gegen das native Backend.
  - In `card-tabs` und `card-detail` warten zwei Speicher-Prüfungen jetzt auf den Server statt mit ihm zu wetteifern.
  - Fehler gefunden und behoben: Titel und Beschreibung, kurz nacheinander gespeichert, meldeten „Zwischenzeitlich geändert“. `InlineEdit.svelte` speichert sie jetzt nacheinander.
- Auf main: `76414be6` und `95c482cc` (`review-variants` öffnet die Aktivität über „Verlauf“). Lokal: `swift test` 1.346 Tests (37 übersprungen, 0 Fehler). CI `47202269042` und E2E `47202551089` auf `ecc92b3e` grün.
- Offen: Schritt 3 (Navigation) gibt es nur auf Auftrag. Die E2E-Specs `seats`, `pipeline-retry`, `pipeline-execution` und `answer-no-jump` waren auf main schon vorher rot.

## Nachtrag 03.12.2026: Konzept Berechtigungen und Sichtbarkeit (Karte `C10D41E1`, Erwartung f-6f70df6f; nur Doku, nichts umgebaut)

- Anlass: Lino 2.12. („Warum sieht Vaty die Plätze nicht? … Überall ein Schloss ist nicht geil, alles offen auch nicht“) und 3.12. (Plätze-Sichtbarkeit gehört ins Konzept).
- Ergebnis unter `design/berechtigungskonzept/`: Quelle `teile/*.html` (Kurzfassung, Leitlinie, Rollenmodell, Plätze, Bestandsaufnahme, Zugriff-Seite, Fälle, Reihenfolge, Anhang), Rohlisten `inventar/*.md` (189 Stellen aus Code, Verträgen, ADRs), Bilder `bilder/`, PDFs `kapitel-plaetze.pdf` und `konzept.pdf`. Bauen: `python3 anhang.py`, dann `PW_ROOT=<web mit node_modules> node render.mjs [plaetze]`.
- Kern: vier Sperrgründe (fremder Inhalt, Geld/Kontingent, Geheimnisse, Unumkehrbares), Konto-Freigabe „sehen/nutzen“ neben der Projekt-Freigabe, Bausteine „Wer hat Zugriff“, „Sperre mit Satz“, „Zugriff anfragen“, Seite „Zugriff“ mit „Ansehen als“. 14 Entscheidungen für Lino (P1–P3, G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1), je mit Empfehlung.
- Kapitel Plätze: Teil-Review `0868A127` auf Karte `EF38C247` (PDF und vier Bilder aus Linos und Vatys Sicht), von Lino am 3.12. 11:45 ohne Notiz angenommen; P1–P3 gelten wie empfohlen. Die Vorschlagsbilder stammen aus Wegwerf-Prototypen auf eigenen Branches (nicht gemergt, nicht für die Umsetzung gedacht).
- Befund, der Doku betrifft: `docs/BERECHTIGUNGEN.md` sagt, der Reiter „Verwaltung“ sei für Nicht-Administratoren sichtbar und fehlende Rechte würden „erklärt, nicht versteckt“. Laut Code ist die Gruppe ausgeblendet, und viele Erklärungen stehen nur im Tooltip (Anhang N1, P3–P12). Berichtigung erst mit der Umsetzung (Karte „Klartext statt Forbidden“).
- Abnahme-Agent (Sonnet, unabhängig) urteilte zuerst „nein“, nach der Einarbeitung „ja“ (zweite Prüfung auf 713d136, vier Hinweise danach behoben); eingearbeitet: Sperrgrund und Platzname der Plätze sind freier Brain-Text und gehen an Mitglieder nur als festes Wort bzw. geprüfter Name (Präzisierung zu P2, Kapitel 3.4/3.5, Test 3); jede der 189 Anhang-Nummern hat eine Urteilszeile (69 Zeilen: 11 öffnen, 26 erklären, 27 bleiben, 5 keine Sperre); neue Entscheidung G2 (Verbindungen ab Lesen sichtbar, Host/Pfad für Agenten); Papierkorb als neue Funktion ausgewiesen (Karte 3 Größe L).
- Nachforderung der Brain-Abnahme (Bericht `~/Development/orchestrator/runtime/abnahmen/f-6f70df6f.md`, „Needs changes“ ohne Blocker) eingearbeitet: Kapitel 5 mit 17 Mockup-Bildern statt Text-Skizzen (Quelle `design/berechtigungskonzept/mockups/aufnahme.mjs`, 13 Szenen je Handy/1280 und hell/dunkel unter `bilder/zugriff/`); Kapitel 4 mit 62 Bildern der echten App, 54 von 73 Oberflächen-Stellen mit Bild, 19 mit Grund in der Anhang-Spalte „Bild“; Anhang-Nummern mit Vorsatz UI-/API-; ein Knopfname „Zugriff anfragen“; Urteil „keine Sperre“ getrennt (64 Sperren: 11 öffnen, 26 erklären, 27 bleiben; 5 keine Sperre); P3 ein Wortlaut. Prüfskript `design/berechtigungskonzept/zaehle.py`. Neuer Befund aus den Bildern: Am Board, bei Reviews, Rückfragen, Briefing und beim Binden eines Geräts sehen gesperrte Knöpfe benutzbar aus, der Fehler kommt erst nach dem Klick. Das Spec für die Aufnahmen liegt auf Branch `worktree-agent-ae2a0609935067cb0` (`28c5a2d`, nicht gemergt).
- Zweite Nachforderung der Brain-Abnahme eingearbeitet (3.12.): Galerie 4.11 zeigt Ausschnitte mit rotem Rahmen statt ganzer Seiten (`bilder/inventar/ausschnitt/`), zwei je Zeile. Apple-App im Simulator über den Test-Lauf des Apple-Projekts aufgenommen (UI-M1 bis UI-M5, Bild 4.28 bis 4.30), Kalender-Sperre UI-P15 als Bild 4.31. Kapitel 4 hat jetzt 66 Bilder; 60 von 73 Oberflächen-Stellen mit Bild, 13 mit Grund (UI-M6: braucht OAuth-Anfrage einer verbundenen App; UI-M7: braucht GitHub-App und Zielserver). Befunde aus dem Simulator, abweichend vom Code-Befund: Die Apple-App sperrt Pipeline-Entscheidungen nicht (Fehler nach Antippen mit falschem Grund „Token“), das Teilen-Fenster ist voll bedienbar und zeigt bei Ablehnung keine Meldung, „Zuständig“ reagiert stumm nicht. Web: Kalender sperrt sichtbar („nur lesbar“), die Karte dahinter nicht. Das T3-Gerätewerkzeug `agent-device` war nicht nutzbar („Remote daemon RPC protocol is incompatible“, laufender Daemon 0.21.36, verlangt 0.21.41). PDF 88 Seiten.
- Dritte Nachforderung (3.12., `3419f28`): UI-T4 mit Bild der geerbten Freigabe, UI-D4 im Anhang berichtigt. Gültiges Review ist `8FBCEEB2` (ersetzt `433071C2`).
- Linos Rückmeldung 3.12. 14:38: Kurzfassung mit höchstens 10 Seiten und alle Entscheidungen als Rückfragen in Todolino. Erledigt mit `13721cb`: `kapitel-lino.pdf` (9 Seiten) und 13 Rückfragen an Karte `C10D41E1`. Merke für künftige Konzepte: Lino liest eine Kurzfassung, Entscheidungen laufen als einzelne Rückfragen; die lange Fassung ist für Agenten.
- 3.12. nachmittags: Lino hat alle 13 Rückfragen wie empfohlen beantwortet und das Review `41EB6EFE` zur Kurzfassung angenommen. Damit sind alle vierzehn Entscheidungen (P1–P3, G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1) gefallen und mit `636ff45` in der langen Fassung als „Entschieden 3.12.“ eingetragen (`konzept.pdf`, 88 Seiten; an der Karte als `berechtigungskonzept-636ff45.pdf`). Weiterhin nichts umgebaut.
- Offen: Linos elf übrige Entscheidungen (G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1); danach Umsetzungskarten in der Reihenfolge aus Kapitel 7 (zuerst `EF38C247` mit Folge-ADR 0049 zu ADR 0047).

## Nachtrag 03.12.2026 (9): Konzept „Chat sichtbarer machen“ (Karte `8085EBED`, Erwartung f-c0b57a81; nur Konzept, nichts gebaut)

- Anlass (Lino 3.12. 19:40): Chat soll präsenter werden; zu prüfen waren ein persönlicher Assistent in der Seitenleiste und ein Reiter „Chat“ je Projekt.
- Ergebnis: `design/ux-konzept/konzept.md` §10 (Varianten A–D, Empfehlung C „ein Chat-Kern, zwei Einstiege“, Abgrenzung Assistent/Brain/Agenten, Laufzeit Mac oder Online-Dienst mit Rückfall, Kontingent je Konto, Rechte und Datenschutz, gemeinsame Basis mit Telefon T2, Mitteilungen, Apple und Web, Zustände und Wortlaut, fehlende Bausteine) und Schritte 10a–10d in §7 (13–17 Agententage).
- Bilder: `design/ux-konzept/chat/png/` (14 Ansichten × Handy 390/Computer 1280 × hell/dunkel = 56, dazu Variantentafel hell/dunkel), Quelle `chat/mockups.html`, neu rendern aus `web/` mit `node ../design/ux-konzept/chat/render.mjs` (prüft Kontrast und Überlauf: 0 Befunde; baut auch `chat/kurzfassung.pdf`, 9 Seiten).
- Prüfung: `node --test design/ux-konzept/check.test.mjs` zuerst rot (Bilder, PDF, §10 fehlten), danach 6/6 grün. Kein Produktcode, keine Verträge, keine Migration, kein Deploy.
- Offen: Die Todolino-Verbindung war nicht angemeldet. Acht Rückfragen, Review-Text, Fortschritt und Selbstabnahme stehen in `design/ux-konzept/chat/kartentexte.md`, die Anhangsliste in `chat/inventar.md`; das Brain trägt sie an Karte `8085EBED` ein. Bezüge: Karte `A3402FAD` (Claude-API), Berechtigungskonzept `C10D41E1` (neues Kapitel „Chat und Assistent“).
- Nächstes: Linos Antworten auf die acht Fragen; erst danach Schritt 10a (Reiter „Chat“) als eigene Karte mit Vertrag `contracts/chat.yaml` und ADR „Chat-Kern und Assistent“.

**Runde 2 (Abnahme „Needs changes“, Commit `3c102dc2`, weiter nur Konzept):** Neues außerhalb des Projekts entschieden und gezeigt
(„n neu“ am Projekt in Seitenleiste und Projektliste, Summe am Handy-Reiter „Projekte“, Abschnitt „Neue Nachrichten an dich“ in
„Für dich“; §3 und §10.10 angeglichen). Apple-Bilder für iPhone, iPad und Mac (Entwürfe, keine Aufnahmen). Rückfrage eines Agenten
im Kartengespräch als eigener Kasten mit „An der Karte beantworten“. Mac aus: erst die Wahl (warten oder online), dann die Antwort,
dazu Einstellung „Wenn mein Mac aus ist“. Frühere Assistenten-Gespräche über „Gespräche“; der Assistent ist in der Seitenleiste
ein Umschalter, markiert bleibt nur der Ort. Fehler „Nicht gesendet“ und „Keine Verbindung“ getrennt. Prüfung: 84 Bilder,
Render-Skript 0 Befunde, `node --test design/ux-konzept/check.test.mjs` 6 von 6 grün, PDF 10 Seiten. Offen: Die acht Fragen, das
Review und die Anhänge trägt das Brain an Karte `8085EBED` ein (keine Todolino-Anmeldung in der Sitzung; Texte in
`design/ux-konzept/chat/kartentexte.md`, Bilderliste in `chat/inventar.md`); Handybilder im PDF bleiben klein. Nächster Schritt:
Linos Antworten abwarten, dann 10a (Reiter „Chat“).

**Fassung 3 (zweite Abnahme „Needs changes“, weiter nur Konzept):** Linos Entscheidungen aus dem Kartenchat (Kommentar `EA8FE21C`,
3.12., 20:54) sind eingearbeitet und ersetzen frühere Empfehlungen dieses Abschnitts: Der Assistent läuft **nur über den Runner**
mit den Claude-Abos (Ultra und Pro-Konten), kein Online-Dienst, bei Ausfall Hinweis „Runner nicht erreichbar“; **vorerst keine
Begrenzung** (kein Kontingent, keine Freischaltung, Vaty nutzt voll); Befugnisse **Karten kommentieren und Aufträge ans Brain**,
erweiterbar; chatten darf, wer die Rolle **„Bearbeiten“** hat. Schritte jetzt 10a (Reiter), 10b (Assistent über den Runner), 10c
(kommentieren und Aufträge ans Brain), 10d nur nach neuer Entscheidung; 10–13 Agententage. Offene Fragen von acht auf fünf gekürzt.
Alle gültigen Dateien enden auf `-r3` (`chat/kurzfassung-r3.pdf`, `chat/png/*-r3.png`); die Dateinamen weiter oben in diesem
Abschnitt ohne `-r3` gibt es nicht mehr. Prüfung: 84 Bilder, Render-Skript 0 Befunde, `check.test.mjs` 6 von 6 grün, PDF 10 Seiten.
Annahmen der Sitzung (im Konzept markiert): ein Runner bedient alle Konten; eine Frage wartet, bis der Runner wieder da ist;
Kommentar und Auftrag gehen erst nach einem Tipp hinaus. Der Wortlaut von `EA8FE21C` stammt aus dem Abnahmebericht, die Sitzung war
nicht bei Todolino angemeldet. Offen: Fragen, Review und Anhänge trägt das Brain an Karte `8085EBED` ein; alte Anhänge dort sind
überholt. Nächster Schritt: Linos Antworten abwarten, dann 10a.

**Fassung 4 (dritte Abnahme „Needs changes, kein Blocker“, weiter nur Konzept):** Linos Satz „Vaty zahlt Ultra und darf ihn voll
nutzen; keine weiteren Nutzer“ ist jetzt vollständig eingearbeitet: Den Assistenten haben nur Lino und Vaty; eine dritte Person
sieht „Der Assistent ist vorerst nur für Lino und Vaty da.“ (Bild `assistent-nicht-frei-*-r4.png`). Die Schreibrolle „Bearbeiten“
im Projekt-Chat ist als **Auslegung** gekennzeichnet, nicht als entschieden: Sie nähme der Rolle „Kommentieren“ das heutige Recht
auf Projekt-Kommentare. Offene Fragen jetzt sieben (neu: späterer Zugang weiterer Personen, Schreibrolle im Projekt-Chat), fertig
formuliert in `design/ux-konzept/chat/kartentexte.md`. Gültige Dateien: `chat/kurzfassung-r4.pdf`, `assistent-nicht-frei-*-r4.png`,
übrige Bilder `-r3` (unverändert). Prüfung: Render-Skript 0 Befunde, `check.test.mjs` 6 von 6 grün, PDF 10 Seiten. Offen: Fragen,
Review und neue Anhänge trägt das Brain an Karte `8085EBED` ein. Nächster Schritt: Linos Antworten abwarten, dann 10a.

**Fassung 5 (04.12.2026): alle Rückfragen beantwortet, Konzept abgeschlossen, weiter nichts gebaut.** Lino hat die sieben Fragen an
Karte `8085EBED` beantwortet; sie stehen als entschieden in `design/ux-konzept/konzept.md` §10.0: (1) Variante C, Reiter zuerst;
(2) der Reiter „Chat“ ersetzt Kopfknopf, Panel-Abschnitt und Kommentar-Dialog, die alte Adresse leitet um; (3) alle Aufträge ans
Brain starten sofort, auch von Vaty, das Brain fragt nur bei Unklarheit zurück; (4) Kunden- und andere Projekte werden nicht
unterschieden, kein Schalter je Projekt; (5) Mitteilungen nur bei Erwähnung mit @ und Antworten in eigenen Kartengesprächen,
Projekt-Chat je Projekt zuschaltbar; (6) weitere Konten für den Assistenten trägt Lino in der Verwaltung ein; (7) Projekt-Chat ab
Rolle „Bearbeiten“, an einzelnen Karten schreibt „Kommentieren“ weiter. Punkte 3 und 4 weichen von der früheren Empfehlung ab und
ersetzen die entsprechenden Sätze weiter oben. Gültige Kurzfassung: `chat/kurzfassung-r5.pdf` (10 Seiten); Bilder unverändert.
Prüfung: Render-Skript 0 Befunde, `check.test.mjs` 6 von 6 grün. Nächster Schritt: 10a (Reiter „Chat“), sobald beauftragt.

**Fassung 6 (04.12.2026): Abnahme Runde 5 eingearbeitet, weiter nichts gebaut.** Die Rolle „Kommentieren“ ist jetzt eindeutig
geregelt (`konzept.md` §10.3, Tabelle): im Projekt-Chat mitlesen, in Gesprächen an Karten schreiben wie heute, auch im Reiter
„Chat“. Acht neue Bilder `chat/png/projekt-chat-kommentieren-{karte,projekt}-*-r6.png`, Kurzfassung `chat/kurzfassung-r6.pdf`
(10 Seiten, ersetzt r5). Außerdem: Linos Zitat zur Rolle „Bearbeiten“ ungekürzt, Ablauf nach „Bei Lino anfragen“ als Vorschlag
beschrieben (§10.7), zwei Textfehler bereinigt. Geprüft: Render-Prüfung 0 Befunde, `node --test design/ux-konzept/check.test.mjs`
6 von 6. Offen (freiwillige Nits der Abnahme): siehe `chat/kartentexte.md`, Befundtabelle Fassung 5. Nächster Schritt
unverändert: 10a, sobald beauftragt.

**Fassung 7 (04.12.2026): Abnahme Runde 6 eingearbeitet, weiter nichts gebaut.** Neue Regel in `konzept.md` §10.3 (aus dem
heutigen Stand abgeleitet, nicht von Lino entschieden): Eine offene Rückfrage sieht jede Rolle; beantworten kann, wer
„Kommentieren“ oder mehr hat; „nur mitlesen“ steht an jedem Gespräch ohne Schreibrecht. 16 Bilder `-r7`
(`projekt-chat-kommentieren-*`, `projekt-chat-nur-lesen*`, neu `projekt-chat-nur-lesen-karte`), Kurzfassung
`chat/kurzfassung-r7.pdf` (10 Seiten, ersetzt r6). Alle 17 Dateien hängen an Karte `8085EBED` (Build `f-c0b57a81-r7`). An der
Karte gelten 97 Dateien (`chat/inventar.md`), 112 sind überholt (`chat/ueberholte-anhaenge.md`); die Löschung ist im
Kartenkommentar E21246DA bei Lino beantragt, gelöscht ist nichts. Geprüft: Render-Prüfung 0 Befunde,
`node --test design/ux-konzept/check.test.mjs` 6 von 6. Nächster Schritt unverändert: 10a, sobald beauftragt.

## Nachtrag 03.12.2026 (8): Telefon T1-4 Runner-Sprach-Worker (Karte `044F3620`, Erwartung f-034eb903; nur Doku hier, Code im Apple-Repo)

- Umsetzung im Apple-Repo (`TodoRunner`, PR magicalwig34653/todo-apple#5 und #6 (CI-Fix: AVSpeech-Timeout-Wettlauf), gemergt; `voice-live.sh` 4/4 grün in Loopback-Sandbox inkl. echter WhisperKit-Transkription): Runner ruft `/v1/runner/voice/jobs/{id}/transcript` vor der Sprachausgabe, spricht die Serverantwort; optionale OpenAI-Stimme mit Monatsdeckel, Sperrbegriff `kubus` und lokalem Rückfall (Lino 03.12.); whisper.cpp-Rückfall; Doku Loopback/API-Key in `docs/RUNNER-SPRACHE.md` (Apple).
- Hier: ADR 0030 Nachtrag Schritt 4 (beantwortet offene Frage 5, hält die TTS-Lockerung fest), `PLAN-TELEFON-T1.md` Schritt 4 umgesetzt. Keine Server- oder Vertragsänderung (`contracts/voice.yaml` 1.3.0 unverändert).
- Nächstes: T2 (Echtzeit-Gespräch) und T3 (CallKit + VoIP-Push) als eigene Karten; Schritt 6 (App) offen.

## Nachtrag 03.12.2026 (7): Brain verwaltet Verbindungen, Neuanmeldung mit einem Tipp (Karte `5DE65616`; Backend + PWA + Verträge, kein Deploy, kein TestFlight)

- Anlass (Lino 3.12.): Einrichtungs- und Anmeldeskripte legten doppelte Verbindungen an („Wächter (Mac)“ zweimal), für eine fehlende Freigabe (Newsletter) musste Lino sich neu im Browser anmelden.
- Umgesetzt: MCP `revoke_connection` (Dublette sofort beenden, Zitat, Protokoll `connection.revoked`) und `request_connection` (Bestätigungsanfrage `connect_service`: gleichnamige Verbindung erneuern statt verdoppeln, sonst neue anlegen; Projekte nur aus der Vollmacht). Lino bestätigt mit einem Tipp (Push, Für dich, Verbundene Apps); danach holt der Dienst seine Tokens per Gerätecode (`/oauth/token`, RFC 8628). Erneuern: gleiche Grant-ID, Scopes und Projekte vereinigt, alte Tokens gelöscht, Replay-Widerruf aufgehoben; von Lino widerrufene Verbindungen bleiben widerrufen. Mehrdeutiger Name: `connection_ambiguous`.
- PWA: „Verbundene Apps“ zeigt „Wartet auf deine Bestätigung“ mit der Karte (Ergebnis bleibt nach dem Tipp sichtbar) und markiert gleichnamige Verbindungen mit „Doppelt“. Rechte heißen deutsch (auch in der Server-Zusammenfassung).
- Verträge: `connections.yaml` 1.10.0, `oauth-mcp.yaml` 1.28.0, `action-requests.yaml` 1.1.0, Handbuch 1.70.0, ADR 0032 Nachtrag 3.12.2026, `BRAIN-VERBINDUNG.md` Abschnitt 6.
- Prüfung: zuerst rot (`ConnectionRequestTests` 9 von 9 ohne Implementierung, Vitest `connectionRequests.test.ts`), danach grün: `ConnectionRequestTests` 9/9, `swift test` gesamt, Vitest 1006/1006, `svelte-check` 0 Fehler, E2E `connection-requests.spec.ts` Chromium, WebKit und Firefox je 4/4, in CI in allen drei Browsern (echtes Backend, echte MCP-Aufrufe, Gerätecode-Abholung).
- Bilder: `docs/screenshots/verbindungsantrag/` (1-dubletten, 2-antrag, 2-antrag-390, 3-erneuert; je hell/dunkel).
- Bildsichtung Brain (Needs changes) umgesetzt: widerrufene Verbindungen stehen nur noch eingeklappt unter „1 widerrufene Verbindung anzeigen“ (Replay-Fälle bleiben sichtbar, sie bieten einen Schritt), Hinweis sagt „Diese Anmeldung passiert erst nach deinem Tipp“ (das Beenden der Dublette ist ein eigener, sofort wirksamer Schritt), Rechte in fester Reihenfolge, „Läuft ab“ verschwindet nach der Entscheidung; Vitest 7/7 der Datei, E2E Chromium/WebKit/Firefox je 4/4.
- Offen: Projekte außerhalb der Vollmacht entfernen und in `list_connections` zeigen, Vorschläge aus Portfolio/Sperrliste, eigene Rückgängig-Schaltfläche (heute: Projekte ändern oder widerrufen), Kapitel im Berechtigungskonzept `C10D41E1`.

## Nachtrag 03.12.2026 (6): Seitenleiste markiert offene Fragen und Reviews (Karte `24F7DABC`, Erwartung f-0354720d; Backend + PWA + Vertrag, kein Deploy)

- Anlass: Lino 3.12.: „Falls ein Review oder Fragen offen sind soll in der Seitenleiste das gekennzeichnet werden. Auch stärker wenn es was blockierendes ist.“
- Server: `summary.concerningByProject [{projectID, questions, reviews, blocking}]` in `GET /v1/command-center` (Vertrag `command-center.yaml` 1.14.0). Gleiche Regel wie `concerningQuestions/-Reviews` (ADR 0043: für das Konto benannt oder für niemanden, Recht und Sperre geprüft); `blocking` = Fragen mit `blocking=true`. Nur bei Anfragen einer Person; bei Verbindungen (MCP) fehlt das Feld, Handbuch unverändert.
- PWA: `AttentionMark` an jeder Projektzeile (eingeklappte Eltern zählen ihre Unterprojekte mit), an „Für dich“ (Gesamtzahl) und am Handy-Reiter „Für dich“; „Überblick“ zeigt nach der Bildsichtung keine Zahl mehr (war dieselbe Zahl doppelt). Blockierend: rot mit Warnsymbol und eigenem Text für Tooltip und Screenreader („3 offen, davon 1 blockierend“); sonst dezent umrandet mit Sprechblase. Aktualisierung über die bestehende Live-Aktualisierung (`workspace.refreshLive`), im E2E nach Beantworten unter 4 s.
- Entscheidungen (sonst Lino gefragt): Reviews haben kein Blockier-Merkmal und zählen dezent; Fragen sind ohne Angabe blockierend (bestehender Standard `blocking ?? true`); Pläne, Bestätigungen und Zugriffsanfragen bleiben nur in der Zahl bei „Für dich“, nicht an Projekten.
- Prüfung: zuerst rot (`SidebarAttentionTests`: `concerningByProject missing`, Vertrag 1.13.0; Vitest `sidebarAttention.test.ts`: Modul fehlt), danach grün. Swift: `SidebarAttentionTests`, `AssignmentViewDataTests`, `PipelineStage2Tests` 28/28. Vitest 1005/1005, svelte-check 0 Fehler. E2E `sidebar-attention` 4/4 (Markierung, Beantworten → sofort dezent bzw. weg, fremdes Projekt zählt nicht, eingeklappter Elternteil), `assignment` 18/18 (im ersten Lauf unter Last einmal rot in der „Für mich“-Vorauswahl, im zweiten Lauf grün).
- Kontrast (aus Farbwerten berechnet): blockierend hell 4,76, dunkel 6,88; dezent hell 6,41, dunkel 8,43.
- Bilder: `~/Development/orchestrator/runtime/nachweise/todolino-seitenleiste-markierung/` mit `BILDER.md`.
- Nach der Bildsichtung des Brains (03.12.): Zahl an „Überblick“ entfernt, Text „n offen, davon m blockierend“, 6 px Abstand zur grauen Aufgabenzahl. E2E zuerst rot (Name „3, davon blockierend: 1“), danach grün (`sidebar-attention` 3/3, `assignment` 18/18); Vitest 1006/1006, svelte-check 0; Bilder neu aufgenommen.
- E2E auf `main` nach #17 rot: `passkey-flow` erwartete „Überblick 4“, `connections` „Für dich 2“ (die Zahl ist jetzt ein Abzeichen mit eigenem Text). Behoben; dabei „Für dich“ und Handy-Reiter mit eigenem Text „n warten auf dich, davon m blockierend“, weil dort auch Pläne, Bestätigungen und Zugriffsanfragen zählen. Rot zuerst (`sidebar-attention`), danach `sidebar-attention` 3/3, `assignment` 18/18, `connections` 5/5, `passkey-flow` 21/21 (zwei Läufe davor bei Last 50–70 an anderen Stellen rot, Favoriten bzw. Projekt-Reiter).
- Offen: native App (Todolino Apple) als Folgekarte; Server-Deploy bei Lino.

## Nachtrag 03.12.2026 (5): update.sh zeigt vor dem Update, was neu ist (Karte `1A69D7DF`, Erwartung f-b9ec0d6d; Betriebsskripte + CI, kein Deploy, kein Image-Push von Hand)

- `deploy/swarm/update.sh` zeigt vor der Bestätigung, auch bei `--dry-run`, „Was ist neu (<laufend> -> <neu>):“ mit den Stichpunkten zwischen laufender und neuer Revision; ohne Liste „keine Änderungsliste im Image“, das Update läuft weiter. Anzeige in `deploy/swarm/changes.sh` (neu, im Deploy-Branch gelistet), Registry-Zugriff `image_config_of`/`revision_in_config` in `lib.sh`.
- CI: `docker-publish.yml` erzeugt die Liste mit `scripts/image-changes.sh --label` (neu; Checkout mit Tiefe 250) und legt sie als Label `org.todolino.changes` (gzip + base64, rund 17 KB) ins Image. Kein GitHub-Token auf dem Server; Label anonym aus der öffentlichen Registry.
- Entscheidung (eigene, Routine): Label statt Datei im Image, weil nur so `--dry-run` ohne `docker pull` und ohne Docker auskommt; Stichpunkte aus `Neu:`-Zeilen im Commit-Text (Regel in `AGENTS.md`), sonst Betreffzeile.
- Prüfung: `scripts/test-update.sh` zuerst 10 FAIL (nur die 4 alten Fälle grün), danach 15/15 grün; jetzt im CI-Job „Deploy scripts“. `scripts/test-deploy-branch.sh` und `scripts/test-settings.sh` grün.
- Offen: Ein Echtlauf gegen GHCR geht erst, wenn das erste Image mit Label gebaut ist (nach dem Merge); Server-Update bei Lino.

## Nachtrag 03.12.2026 (4): Anhänge, Download nach complete_attachment (Karte `A0C2F574`, Erwartung f-ace7f7db; nur Test + Doku, kein Deploy)

- Anlass: Karte „Anhänge: Download liefert 404 nach complete_attachment“. Ursache war ein Link-Schlüssel je Prozess (Link einer Replik war auf der anderen ein 404); behoben in `c9d2a8c` (18.11., gemeinsamer Schlüssel in `server_settings`), bisher nur mit einem Schlüssel-Test belegt.
- Neu: Ende-zu-Ende-Regressionstest `MCPActivityToolsTests.testUploadedAttachmentOpensThroughSignedDownloadLink` über echten HTTP-Server: MCP `begin_attachment` bzw. `begin_task_upload` → `PUT` auf die zurückgegebene `uploadURL` → `complete_attachment` bzw. `complete_task_upload` → `get_attachment_download` → `GET` der URL ohne Sitzung (200, gleiche Bytes, `image/png`), zusätzlich auf einer zweiten App-Instanz an derselben Datenbank.
- Befund: auf `main` (`885befe`) nicht mehr reproduzierbar, Test sofort grün (kein Rot möglich, da der Fix schon drin ist). Grenze: beide Instanzen laufen in einem Prozess und teilen den Schlüssel-Cache; den echten Mehrprozess-Fall deckt weiter `AttachmentVisionTests.testSignedLinkKeyIsSharedAcrossReplicas` (`useCache: false`).
- Prüfung: neuer Test grün (SQLite und MariaDB mit eigener Datenbank, zusammen mit beiden `testSignedLink*`); volle Suite SQLite 1335 Tests, 37 übersprungen, 0 Fehler (erster Lauf bei Load ~140 nach 60 min abgebrochen mit 1058 bestanden/0 Fehler, Rest 242 Tests, 2 übersprungen, 0 Fehler im zweiten Lauf).
- Commit `f25e52a` auf `main`. CI-Lauf auf `f25e52a` durch spätere Pushes abgebrochen (Concurrency); CI `47163903547` auf `0bdee3e` (enthält `f25e52a`) grün, Backend 1335 Tests, 37 übersprungen, 0 Fehler; E2E `47162493909`, Docker publish, Pages auf `f25e52a` grün.
- Nächster Schritt: keiner; Karte `A0C2F574` mit diesem Beleg schließen.

## Checkpoint 03.12.2026 – Drei Korrekturen am Deploy-Reiter

- Wiederherstellen zeigt den kurzen Commit-Hash und den bei GitHub-Uploads gespeicherten Titel. Bei eigenen Aktionen entfällt die Angabe zur planenden Person. Alte Pläne mit Commit-ID und ohne Titel zeigen den kurzen Hash. Der Rückweg nutzt seine Sicherung auch ohne GitHub. Vertrag Deploy 1.16.0, ADR 0048, keine Datenbankmigration.
- Verlauf und Abgleich verwenden dieselben Chips und Dateischriften. „Dateien“ steht in normaler Schreibweise und „Vorschlag prüfen“ ist in beiden Ansichten umrandet.
- Der Ladebalken zählt abgeschlossene Schritte. Während „Schritt 2 von 2“ zeigt er 1 von 2 und wechselt erst mit dem Ergebnis zur Dateiliste.
- Rot belegt mit Vitest und mit dem echten Browserablauf gegen Wegwerf-SFTP und PHP für alle drei Kartenpunkte. Regressionstests im Git-Verlauf vor der Umsetzung. Der Wiederherstellen-Test prüft auch den Titel ohne Commit-Nachrichtentext sowie das Ausblenden der Angabe bei der eigenen Aktion.
- Lokal grün: vollständige Swift-Suite (1.334 Fälle in vier Gruppen, 37 übersprungen, 0 Fehler), Svelte-Check ohne Fehler oder Warnungen, 1.002 Vitest-Tests, `scripts/web-check.sh deploy-tab deploy-targets`, alle 13 Chromium-Tests mit echten SFTP-/FTPS-Zielen und der vollständige Ablauf `scripts/deploy-variant-a-e2e.sh`. Vier gezielte MariaDB-Tests zu GitHub-Plänen und Rückwegen grün.
- Vier gesichtete Bilder je Karte in 390 und 1280 Pixeln, jeweils hell und dunkel. Die Test- und Bildnachweise liegen im Orchestrator unter `runtime/nachweise/todolino-deploy-reiter-nits/`. Kein Server-Deploy.
- Unabhängige Nachabnahme mit Urteil „ja“. Tastaturweg, Accessibility-Tree und 200 Prozent Browserzoom geprüft. Der einzige Konsoleneintrag kam vom Favicon des lokalen GitHub-Testservers.

## Nachtrag 03.12.2026 (3): Abnahme-Nachforderung f-6b118920, Runde 2 (Karte `E3A96243`; Backend + PWA + Verträge, kein Deploy, kein TestFlight)

- Anlass: Abnahme Runde 2 auf `e4ad286` „Needs changes, kein Blocker“ (Bericht `~/Development/orchestrator/runtime/abnahmen/f-6b118920.md`).
- (1) Löschen verweigert nennt die echte Ursache: Der Verbindungstest trennt Schreiben und Löschen (`write: true`, `delete: false`, `step: delete`), die PWA zeigt „Beim Löschen: Löschen ist nicht erlaubt … Die Probedatei des Verbindungstests … liegt noch im Basispfad“ und „Lesen: geht · Schreiben: geht · Löschen: geht nicht“. Ein Lauf meldet `failedStep: delete` und `failedPath`; die PWA sagt „„designer.html“ liegt weiter auf dem Server.“ statt von der Probedatei zu sprechen (`DeployService.swift`, `DeployUpload.swift`, `web/src/lib/deploy.ts`).
- (2) Sperren je Grund: `deploy_target_loopback`, `deploy_target_metadata`, `deploy_target_link_local`, `deploy_target_blocked` (nur reservierte Bereiche), dazu `deploy_target_unresolvable` (Name nicht auflösbar, eigene Meldung mit Tippfehler-Hinweis, keine Sperre). Mehrere Gründe eines Namens: metadata, loopback, link_local, blocked, own_server (`DeployNetworkPolicy.swift`). Die PWA stellt „Host „…“: “ vor jede Adressmeldung.
- (3) Bilder: Abgleich nach „1 Änderung … synchronisiert“ liest den Abgleich neu und zeigt `kontakt.php` unter „Gleich“ (Mock in `deploy-tab.spec.ts` korrigiert; die App las schon neu, nur der Mock lieferte den alten Stand). Sperrbilder zeigen den Host. Je Bild eine Zeile „Hier prüfen: …“ in `~/Development/orchestrator/runtime/nachweise/todolino-deploy-sperren-nachforderung/runde-2/BILDER.md`.
- Befund 5: `remove /…` allein ist kein verweigertes Löschen mehr (rclone räumt so eine Zwischendatei nach gescheitertem Anlegen auf); nur `Couldn't delete`. Befund 6: Ergebnis zählt „gelöscht“ getrennt von „geschrieben“ (`doneText`), „Rückweg geplant“ verschwindet, sobald kein Rückweg mehr offen ist; „1 Datei wurde trotzdem/bereits geändert“ statt „1 Dateien wurden …“ (`changedAnywayText`).
- Verträge: `contracts/deploy.yaml` 1.15.0, `oauth-mcp.yaml` (Notiz), Handbuch 1.69.0, ADR 0039 Nachtrag (3), `KONFIGURATION.md`, `scripts/deploy-e2e.py` (Loopback-Code).
- Prüfung: zuerst rot (Swift 49 Fehler in Deploy-Tests, Vitest 4 bzw. 1 Fehler), danach grün: `swift test` 1334 (37 übersprungen, 0 Fehler); echte SFTP/FTPS-Server `scripts/test-deploy-servers.sh` 158 Tests, ein Fehler in der eigenen neuen Erwartung (index.php lag schon mit gleichem Inhalt), korrigiert, `DeployServerTests` 11/11; Vitest 76 Dateien / 999 Tests; `svelte-check` 0; `deploy-tab.spec` 17/17; `deploy-private.spec` 3/3 (+1 übersprungen) gegen das native Backend mit eigener Adresse 192.168.0.127. Echte PWA-E2E `scripts/deploy-pwa-e2e.sh` 13/13 (SFTP/FTPS-Container, kein Geheimnis im Backend-Log). `scripts/deploy-e2e.sh` 129 ok / 0 FAIL; dabei zwei ältere, nicht von dieser Runde verursachte Skriptfehler nachgezogen (`healthCheckCount` in der Agentenliste seit `1c62140`, `committedAt` in der Quelle seit `2a401e8`).
- CI auf `0e88f92` grün: CI `47114475340`, Docker publish `47114475345`, Pages `47114475357`, E2E `47116877756` (im ersten Versuch).
- Bilder: 180 Stück (deploy-tab 102, deploy-private 20, echt-pwa 58), je Bild eine Zeile in `BILDER.md` (Pfad siehe oben).

## Nachtrag 03.12.2026 (2): Abnahme-Nachforderung f-6b118920 (Karte `E3A96243`; Backend + PWA + Verträge, kein Deploy, kein TestFlight)

- Anlass: Abnahme „Needs changes“ mit drei Punkten; Kern erfüllt, kein Rückbau.
- (1) Löschen verweigert: eigener Code `deploy_delete_denied` mit Klartext („Löschen ist nicht erlaubt …“, Probedatei des Verbindungstests bleibt liegen). Erkannt an rclones „Couldn't delete …“ (gemessen gegen atmoz/sftp mit `internal-sftp -P remove`); `RcloneDeployTransport.delete` meldet einen allgemeinen Schreibfehler ebenfalls als Löschfehler. Vierter Testlogin `keinloeschen` in `scripts/test-deploy-servers.sh`.
- (2) Weg aus der Sperre: zwei Codes. `deploy_target_blocked` (Loopback, Link-Local, Metadaten, reserviert, nicht auflösbar) sagt jetzt ehrlich „Niemand kann diese Sperre aufheben, auch nicht der Betrieb“. Neu `deploy_target_own_server` für Adressen des Todolino-Servers selbst: der Betrieb öffnet sie mit `DEPLOY_ALLOW_OWN_SERVER=true` (wirkt auch in Produktion; Swarm `config-extra.tsv`, `config-help.tsv`, `stack*.yaml`, `stack.env.example`, KONFIGURATION.md). ADR 0039 Nachtrag (2), `deploy.yaml` 1.14.0, Handbuch 1.68.0. `deploy_time_denied` nennt die Wiederholung nur noch für SFTP.
- (3) Bilder 390/1280 hell/dunkel: Abgleich, Verlauf und Verbindungstest mit Änderungszeit-Hinweis, Nur-Ansicht-Kasten mit Deploy-Recht, Bearbeiter mit „Synchronisieren“/„Prüfen“, Löschen verweigert (Verbindungstest und Lauf, echt und gemockt), beide Sperrmeldungen. Ablage: Orchestrator `runtime/nachweise/todolino-deploy-sperren-nachforderung/`.
- Testcode: `deploy-private.spec.ts` wartete beim Bild ohne Fehlerkasten bis zum Timeout auf `deploy-form-error`; jetzt nur `querySelector`. `E2E_OWN_SERVER_HOST` (in `scripts/e2e-ci.sh` die Container-Adresse) prüft die Sperre der eigenen Adresse im echten Backend.
- Oberfläche: Der Knopf „Wiederherstellung des zurückgenommenen Stands planen“ im Verlauf lief bei 390 px über den Rand (409 px, neues Bild mit Überlaufprüfung zeigte es); er bricht jetzt um.
- Prüfung: zuerst rot (Swift `DeployChtimesTests` 3 Fehler, `DeployPrivateTargetTests` ohne Schalter nicht übersetzbar, Vitest 2 Fehler, PWA-E2E Überlauf 409 > 390), danach grün: `swift test` 1334 (37 übersprungen; zwei Tests mit fester Handbuchversion 1.67.0 nachgezogen und einzeln grün), Deploy mit echten Servern 158, Vitest 997, `svelte-check` 0, `scripts/test-settings.sh` 264, `scripts/deploy-pwa-e2e.sh` 13/13, `deploy-tab` 17/17, `deploy-private` 3 (1 übersprungen, eigene Adresse über `E2E_OWN_SERVER_HOST`); Bilder hell/dunkel angesehen.
- CI auf `c6a2497` grün: CI `47092970891`, Docker publish `47092971058`, Pages, Deploy branch; E2E `47095290407` (darin `deploy-private` 4/4 mit der eigenen Container-Adresse) im zweiten Versuch grün, im ersten rot nur `pipeline-overview` in WebKit (Hinweis „Plan geändert“ nicht gefunden, nicht vom Deploy berührt, wiederholt grün).
- Offen für Lino: Soll die eigene Adresse ab Werk gesperrt bleiben (jetzt: ja, Betrieb kann sie öffnen)?

## Nachtrag 03.12.2026: Deploy ohne künstliche Sperren und ohne chtimes-Abbruch (Karte `E3A96243`, Erwartung f-6b118920; Backend + PWA + Verträge, kein Deploy, kein TestFlight)

- Anlass: Abnahme f-a5b894fb (Needs changes): Upload scheiterte an einem Hoster ohne chtimes, Meldung „Kein Schreibrecht“; Vaty (Bearbeiten) konnte nicht freigeben; interne Ziele nur für Administratoren.
- Umgesetzt: (1) SFTP wiederholt eine Datei ohne Änderungszeit, `timeKept: false` in Plan und Verbindungstest; (2) Drift gegen den gespeicherten Serverstand (Hash, Größe, Server-Zeit); (3) Deploy-Recht = Rolle „Bearbeiten“ (Freigeben, Hochladen, Holen, Löschen, Rückweg), Ziel/Zugangsdaten/Host-Schlüssel bleiben „Verwalten“; (4) interne Adressen für alle Konten, Loopback/Link-Local/Metadaten/Todolino-Server gesperrt mit Klartext (was, warum, wer); (5) Codes `deploy_folder_denied`, `deploy_rename_denied`, `deploy_time_denied`. ADR 0039 Nachtrag, `contracts/deploy.yaml` 1.13.0, Handbuch 1.67.0.
- Auf die Variante A (`origin/main` `1a546c3`) zusammengeführt: Deploy-Recht in `DeployComparison`, Freigabeseite und Verlauf (`canDeploy`), „Einstellungen“ und Ziele bleiben `canManage`; Änderungszeit-Hinweis in Ergebnis und Verlauf; PHP-Wellen melden `timeKept`; Prüfadressen nutzen dieselbe Netzregel (interne Adressen offen).
- Prüfung: neue Tests zuerst rot (auf dem Stand vor Variante A: ohne Wiederholung schlug der echte SFTP-Test fehl; PWA-E2E gegen die alte PWA), nach der Zusammenführung grün: `swift test` 1331 (36 übersprungen, 0 Fehler), Deploy mit echten Servern 155, Vitest 997, `svelte-check` 0, `scripts/deploy-pwa-e2e.sh` 12/12 (Bearbeiter-Konto, chtimes-Sperre `keinezeit`), `scripts/deploy-variant-a-e2e.sh` 1/1, `deploy-tab` 16 (1 übersprungen), `deploy-private` 3 (1 übersprungen); hell/dunkel angesehen.
- Testcode: `shotPlans` in `deploy-targets.spec.ts` ergänzt (seit Variante A aufgerufen, aber nicht definiert; fiel nur mit `E2E_SHOTS` auf).
- CI auf `00c7fa7` grün: CI `47025331714` (Backend 1331, 36 übersprungen; die Tests mit echten SFTP/FTPS-Servern liefen lokal), Docker publish `47025331772`, E2E `47027056584`, Deploy branch `47025331779`, Pages `47025331728`.
- Offen: Die Einstellung `security.deployPrivateTargets` wirkt nicht mehr (Entscheidung Lino: entfernen oder als Sperrliste neu bauen); Sperren-Durchsicht als Liste auf der Karte, nichts weiter entfernt.

## Nachtrag 02.12.2026 – Deploy-Reiter Variante A auf main (Karte `E3A96243`, Erwartung f-a5b894fb; kein Deploy)

- Abnahme f-3dd20bdc: „Urteil: ja“. Branch `codex/todolino-deploy-variant-a` (`c1269a7`) lag linear auf `origin/main` (`6870216`), Fast-Forward nach `main`.
- Beim Gesamtlauf der PWA-E2E waren `menus-and-modes` (3 Browser) und `project-tabs` rot: Der Deploy-Reiter ist jetzt immer da, die Reiterleiste fehlt daher im klassischen Modus nicht mehr. Die Specs prüfen jetzt, dass dort der Reiter „Überblick“ fehlt (`project-tab-overview`), nicht die ganze Leiste. Danach grün (menus-and-modes 11/11 in Chromium, Firefox, WebKit; project-tabs 1/1).
- Lokal grün: `svelte-check` 0 Fehler, Vitest 76 Dateien / 995 Tests, volle Swift-Suite (SQLite) 1317 Tests, 35 übersprungen, 0 Fehler; PWA-E2E (gesamte Liste aus `scripts/e2e-ci.sh`, gegen das native Debug-Backend mit gebauter PWA, weil der Docker-Build in der 3,8-GB-VM am Speicher scheiterte) außer den zwei angepassten Specs grün. `deploy-private` braucht eine vom Host erreichbare SFTP-Adresse im Docker-Netz und lief lokal nicht; das deckt die CI mit dem Image ab.
- Folgekarten für die drei Nits der Abnahme: `C87498A4` (voller Commit-Hash bei „Wiederherstellen“), `8BA4DF22` (Verlauf optisch wie Abgleich), `D59D1C73` (Ladebalken bei Schritt 2 von 2).
- E2E-Lauf 46952482127 auf `2127615` (1 von 123 rot): `deploy-tab` in Firefox, `page.reload: NS_ERROR_FAILURE` im Kontrast-Test, lokal 1 von 5 Läufen nachgestellt. Er lud als einziger neu, bevor der Vergleich da war; mit Warten auf die drei Zeilen 15/15 in Firefox und je 1× Chromium/WebKit grün. Nur Testcode, Oberfläche unverändert.
- **Echter Fehler gefunden (nur das Linux-Image):** Das Laufzeit-Image hatte kein `tzdata`. `DateFormatter` mit `TimeZone("Europe/Berlin")` beendet dort den Prozess (Exit 133, `DeployPull.day`, ausgelöst bei „Holen als Pull Request“; dieselbe Zeitzone nutzen die Mail-Vorlagen). Auf dem Mac und in `swift test` unsichtbar, weil dort Zeitzonen vorhanden sind. Belegt: Minimalprogramm im Image Absturz mit Zeitzone, ohne sie nicht; nach `tzdata` im Image läuft `scripts/deploy-variant-a-e2e.sh` gegen das Image grün (CI-Schritt „Deploy tab against disposable SFTP and PHP servers“ war vorher rot). Fix: `tzdata` im Dockerfile. Der CI-Schritt lief erstmals durch, weil die früheren Läufe schon vorher an anderen Specs endeten.
- **Lehre:** Neue immer sichtbare Oberfläche (hier der Reiter) gegen die gesamte E2E-Liste laufen lassen, nicht nur gegen die eigenen Specs; zwei ältere Specs hatten „keine Reiterleiste im klassischen Modus“ festgeschrieben. Der Docker-Build gleichzeitig mit `swift test` läuft in der VM in den Speicher; nacheinander starten oder nativ testen.

## Nachtrag 02.12.2026 – Deploy-Reiter nach der zweiten Abnahme

- Lino hat „Synchronisieren“, die eigene Prod-Freigabeseite mit rotem Knopf und die im Ziel abschaltbare, voreingestellte Prüfkarte beim Holen bestätigt.
- Wartende Vorschläge stehen mit Anzahl im Abgleich. Der Verlauf zeigt Details und führt zur selben Freigabeseite. Eigene Entwürfe bleiben bis zur Bestätigung ungefragt und lassen sich mit „Abbrechen“ verwerfen. „Ablehnen“ gilt für Vorschläge anderer Personen oder Agenten.
- Bei einer fehlgeschlagenen Seitenprüfung führt „Seite öffnen“ zur betroffenen Adresse. Löschen und Wiederherstellen haben einen roten Bestätigungsknopf mit weißer Schrift. Auf schmalen Bildschirmen bleiben Summe und Hauptaktion beim Scrollen erreichbar. Die Summe nennt ausgewählte Dateien außerhalb der sichtbaren Liste und übersprungene Dateien.
- REST ergänzt `ownProposal` am Plan. Die Kennzeichnung unterscheidet den Antrag der Person vom Antrag ihrer Agenten-Verbindung. Das Datenbankschema bleibt gleich.
- Die Nachweise stehen im Orchestrator unter `runtime/nachweise/todolino-deploy-variant-a/nachforderung-2/`. Branch `codex/todolino-deploy-variant-a`. Prüfung und Integration liegen bei der Hauptsession.

## Nachtrag 02.12.2026 – Deploy-Reiter, Variante A nach der ersten Abnahme

- Der Reiter führt beim ersten Aufruf zur Zieleinrichtung. Ziele ohne Prüfadresse unterstützen Übertragungen und weisen auf die ausbleibende Seitenprüfung hin. Der Reiter zeigt den Zeitpunkt des letzten Vergleichs, Fortschritt, Abbruch und einen Handlungsweg bei Verbindungsfehlern. Freigabe, Ablehnung und Rückweg liegen im Reiter unter „Uploads“.
- Die Tabelle markiert fehlende PHP-Dateien vor der Übertragung, zeigt Ausschlüsse und das Git-Änderungsdatum im Rahmen der Vorschau. Die übrigen Dateien zeigen das Datum des verglichenen Git-Stands. Der Dateiname öffnet den Diff mit Plus und Minus, CSS-Regelansicht und einem auswählbaren Textabschnitt je Datei. Der Plan prüft die Prüfsummen beider Fassungen und sichert vor dem Schreiben.
- Der Dienst berücksichtigt statisch auflösbare `include`- und `require`-Formen auch aus Unterordnern und prüft bis zu acht HTTPS-Adressen. HTTP-Fehler nennen betroffene Seite, geschriebene Dateien, Sicherung und Rückweg. Der zurückgenommene fehlerhafte Stand bleibt zunächst abgewählt. Vertrag Deploy 1.12.0 und ADR 0048, bestehendes Schema.
- Prüfungen: vier Pflichtfälle mit gesicherten Rotläufen, zusätzlich Erststart und mehrstufige PHP-Abhängigkeiten. Swift meldete 1.317 Tests mit 35 Übersprüngen und 0 Fehlern. Sechs gezielte MariaDB-Tests, 997 Vitest-Tests, Svelte-Check und Produktions-Build waren grün. Browserprüfungen in Chromium, Firefox und WebKit, zehn SFTP-/FTPS-Regressionen und der Browserlauf gegen Wegwerf-SFTP und PHP waren grün. Die Belege liegen unter `runtime/nachweise/todolino-deploy-variant-a/nachforderung/` im Orchestrator.
- Offen für die Sichtung: „übertragen“, rote Prod-Freigabe auf eigener Seite und vorausgewählte Prüfkarte beim Holen. Die Nachprüfung und Übernahme liegen bei der Hauptsession. Branch `codex/todolino-deploy-variant-a`.

## Nachtrag 02.12.2026: Deploy-Reiter, Variante A, erste Umsetzung

- PWA: Bei eingerichteten Zielen vergleicht der Projekt-Reiter beim Öffnen. Lokal, Aktion und Server stehen am Desktop nebeneinander und am Handy in derselben Zeile untereinander. Filter zeigen ihre Anzahl, Dateiauswahl öffnet den Diff darunter. Der eine Hauptknopf führt die ausgewählten Aktionen aus. Konflikte sind sichtbar und vorerst abgewählt. Überschreiben und Löschen erfordern eine sichtbare Bestätigung, Prod eine eigene Freigabe mit rotem Knopf. Die Zielverwaltung enthält Verbindung, Prüfadresse, Prüfkarte und Verlauf.
- Backend: Neue Dateien werden übernommen. Statisch erkennbare PHP-Abhängigkeiten werden vor den Verbrauchern geschrieben und geprüft. Fehlende Voraussetzungen stoppen vor dem ersten Schreiben. Nach der Dateiüberprüfung prüft Todolino eine im Ziel hinterlegte HTTPS-Seite. HTTP 500 erscheint mit Status und Rückweg. Der Rückweg wird ebenfalls geprüft. Zwei additive Migrationen und Vertrag Deploy 1.11.0, siehe ADR 0048.
- Red/Green: Browser-Test für die neue Datei im Reiter zuerst rot wegen fehlender Aktion. Swift-Tests `testUploadsPHPDependenciesBeforeConsumers`, `testMissingPHPDependencyStopsBeforeWriting` und `testHealthCheckFailureKeepsRollbackAvailable` zuerst rot (8 Assertions), danach grün. `scripts/deploy-variant-a-e2e.sh` prüft die vier Fälle mit isoliertem SFTP, laufendem PHP und einer lokalen GitHub-Testinstanz. Chromium, Firefox und WebKit prüfen außerdem die Auswahl, die Prod-Freigabe, Holen und die sechs Größen-/Farbschema-Kombinationen.
- Bedienvorgaben aus dem Konzept bis zur Entscheidung: „übertragen“, eigene Prod-Freigabe, Prüfkarte beim Holen voreingestellt. Der Testlauf berührt ausschließlich Wegwerf-Ziele. Einzelne Diff-Blöcke und CSS-Regeln sind spätere Schritte. Die Umsetzung folgt Linos Festlegung auf die PWA.

## Nachtrag 02.12.2026: Server-Änderungen per Branch ins Repo holen (Karte `D784060E`, Erwartung f-1076e761; nur PWA + Handbuch, kein Deploy)

- Vorgefunden: `POST /v1/deploy-targets/{id}/pull-request` und MCP `open_server_changes_pr` (ADR 0042) legen schon Branch `server/*` und PR an; der Dialog „Sync“ hatte „holen“, der Deploy-Reiter (`E3A96243`) war nur Ansicht. Kein neuer Backend-Weg nötig.
- Umgesetzt (PWA): Im Reiter Deploy (nur mit Recht „Bearbeiten“) Auswahlfeld bei Dateien „verschieden“ und „nur auf dem Server“ (neue, gleiche und gesperrte Dateien nicht wählbar), „Alle auswählen“, Knopf „In Branch holen“, Schalter „Prüfkarte für einen Agenten anlegen“ (Standard an). Ergebnis: Branchname, Link zum Pull Request, Link zur Prüfkarte; gewählte Dateien werden nicht ein zweites Mal geholt; Fehler von GitHub erscheinen als Text ohne Karte. Neu: `web/src/lib/deployBranch.ts` (Auswahl, Kartenentwurf, Ablauf), `DeploySync.svelte` (Prop `branch`), `DeployTab.svelte` (`canEdit`).
- Prüfkarte: „Server-Änderungen prüfen: <Ziel>“ über `POST /v1/tasks` mit PR-Link, Branch, Dateiliste (höchstens 20), Prüfliste (Code ansehen, Tests, Konflikte mit main melden), „Merge entscheidet die Person“. Nur Name und Stufe des Ziels, nie Host, Benutzer, Pfad oder Zugangsdaten. Scheitert nur die Karte, bleibt der PR und die Oberfläche sagt es.
- Entscheidung (Annahme, `record_decision`, ADR 0042 Nachtrag): Die Karte hat keine Zuständigkeit; zuweisbar sind nur Konten (ADR 0043), kein Verbindungs-Modell. Ein Agent übernimmt sie mit `claim_task`. Vorgabe „zugewiesen an die Agenten-Verbindung“ damit nicht erfüllt, Entscheidung bei Lino.
- Handbuch 1.66.0 (Agentenablauf für die Prüfkarte), `oauth-mcp.yaml` nur Vermerk; keine Vertragsänderung, keine Migration.
- Tests zuerst rot: vitest `deploy-branch` (Modul fehlte), E2E `deploy-tab` (1 rot, 14 nicht gelaufen), Swift `AgentManualTests` (5 Fehler). Grün: vitest 76 Dateien, 997 Tests; svelte-check 0; `deploy-tab` 19/19 in Chromium, Firefox und WebKit gegen echtes Backend (GitHub-Antwort `pull-request` per `fetchMock` simuliert, Karte und Projekt echt, Anfrage-Körper mitgeschrieben); voller `swift test` einmal: 1310 Tests, 35 übersprungen, 2 Fehler (zwei Tests mit fester Handbuchversion 1.65.0), danach behoben und die betroffenen Tests (Handbuch, Pipeline, Chat) 9/9 grün. Nicht gelaufen: MariaDB (keine Schemaänderung).
- Bilder: `docs/screenshots/deploy-reiter/branch-auswahl-*` und `branch-ergebnis-*` (hell/dunkel 320/390/1280), alle zwölf angesehen und an der Karte. `liste-*` und `vergleich-*` neu erzeugt (Auswahlfelder sichtbar).
- Testlehre: Ein Bild zeigte das zuletzt gewählte Feld halbleer (Einblenden läuft noch); der Test wartet jetzt auf Animationen. Firefox brach zweimal mit `NS_BINDING_ABORTED` ab, weil der Test neu lud, bevor die Seite fertig war; jetzt erst die Liste abwarten, dann neu laden (3 von 3 grün).
- CI zu `79c3c95`: CI (Backend, PWA), Docker publish, Pages grün; E2E `deploy-tab` 19/19 in allen drei Browsern, aber `now-redesign` in WebKit rot (zwei Karten einer Reihe 20 px versetzt gemessen, zwei getrennte `boundingBox`-Abfragen während einer späten Layoutverschiebung; Seite unberührt). Fix `4d809bd`: beide Kästen in einem Schritt messen und abwarten; lokal Chromium, Firefox, WebKit grün.
- Nächster Schritt: Review von Lino (Aussehen, Prüfkarte ohne Zuständigkeit); danach Teil-Upload je Änderungsblock.
- **Lehre:** Suche nach vorhandenen Wegen zuerst (Backend war fertig, es fehlte nur die Oberfläche) sparte den ganzen Backend-Teil; Versionsnummern des Handbuchs stehen in sechs Tests, beim nächsten Mal `grep` darauf vor dem Volllauf, sonst kostet jeder Rest einen zweiten Lauf.

## Nachtrag 02.12.2026: Plätze-Übersicht, erster Schritt (Karte `2E48429F`, Erwartung f-ab7c14ce; nur PWA + additive Schnittstelle, kein Deploy, kein TestFlight)

- Vorgefunden: Das Brain kennt Plätze nur als Zähler (`brain-status`: `plaetze.grenze/belegt/frei`, `codex`, Kontingent) und als Wächter-Meldungen je Auftrag (`report_session_status`); Zeilen je Platz fehlten. Entscheidung: ADR 0047, ein Schnappschuss je Konto.
- Umgesetzt (Backend): `PUT/GET /v1/seats`, MCP `report_seats` (tasks:write) und `get_seats` (tasks:read), Tabelle `seat_snapshots` (eine Zeile je Konto), Validierung (höchstens 24 Plätze, eindeutige ids, Enums, Längen, `invalid_seats`), Secrets-Filter, 1 Schreibvorgang je 5 s, `stale` nach 15 min vom Server, nur für das eigene Konto, Live-Token ändert sich je Meldung. Vertrag `contracts/seats.yaml` 1.0.0, `oauth-mcp.yaml` 1.27.0, Handbuch 1.65.0, `docs/MCP-PARITAET.md`.
- Umgesetzt (PWA): Ansicht „Plätze“ (Sidebar unter „Jetzt“, Pfad `/seats`), nur lesend: Kopf mit Kontingent-Ampel, frei für das Brain, Codex (verbraucht/erlaubt), nächster Reset, Hinweis; Kacheln je Platz in Gruppen Claude, Codex, Sofort; belegt (Projekt, Karte als Link, Auftrag, seit, Frist, Lebenszeichen, Marken wie „Kubus-Vorrang“), frei, gesperrt mit Grund; Leerzustand, „Letzte Meldung vor …“, Fehler mit Wiederholen. Statusfarben immer mit Text und Symbol.
- Tests zuerst rot: `SeatsTests` (Kompilierfehler `SeatSnapshot` fehlte, dann 2 Fehler in den eigenen Tests), `web/tests/seats.test.ts` (seats.ts fehlte). Grün: `SeatsTests` 13/13; vitest 75 Dateien, 988 Tests; svelte-check 0; `seats.spec.ts` 12/12 in Chromium, Firefox und WebKit mit Double, dann mit echtem PUT/GET gegen lokal gebautes Image (`SEATS_REAL=1`) 12/12 in allen drei; `ui-nav`, `overview-pages`, `now-redesign` grün.
- Bilder: `docs/screenshots/plaetze-uebersicht/` (Übersicht hell/dunkel 320/390/1280, außerdem veraltet und leer hell), alle sechs Übersichtsbilder angesehen.
- Nicht Teil: Drag-and-drop (Zuweisen, Verschieben, Zurückziehen), Sofort-Platz als Ziel, Meldung durch das Brain (Gegenstück Vibecoding-Karte), Apple, Animation als GIF. Ein Platz mit `kind: instant` wird schon angezeigt.
- Grenzen: Migration auf Linux/MariaDB nur über die CI geprüft. Der Eintrag „Plätze“ ist immer sichtbar, auch ohne Schnappschuss. `freeForBrain` zeigt bis zu 2 Nachkommastellen.
- Nächster Schritt: Das Brain meldet per Wächter `report_seats` (Orchestrator-Karte); danach Drag-and-drop als Ereignis an das Brain, dann Sofort-Platz.
- **Lehre:** Der Feldvertrag vorab (`seats.yaml`) ließ Backend und PWA parallel in getrennten Worktrees laufen; die PWA-Tests gegen ein Double fanden die Form, der echte Lauf gegen das lokal gebaute Image bestätigte sie ohne Nacharbeit. Das Backend-Agent brauchte 41 min, der volle `swift test` weitere Zeit: Backend-Teil künftig kleiner schneiden.

## Nachtrag 02.12.2026: Deploy als dritter Reiter, erster Schritt (Karte `E3A96243`, Erwartung f-251142c2; nur PWA, kein Upload, kein Deploy)

- Vorgefunden: Backend und PWA hatten schon Ziele, `compare` (GitHub gegen Server), `diff` (eine Datei nebeneinander), Pläne und Holen (`DeploySync.svelte`, `DeployDiffPanel.svelte`), nur im Dialog „Deploy-Ziele“. Backend/Vertrag bleiben unverändert (`contracts/deploy.yaml`).
- Umgesetzt (PWA): Reiter „Deploy“ neben „Aufgaben“ und „Überblick“ (`ProjectPage.svelte`, `deploy/DeployTab.svelte`), nur sichtbar, wenn das Projekt mindestens ein Ziel hat (auch im Modus Klassisch: Aufgaben + Deploy). Ziel wählen (bei einem Ziel fest), Vergleich startet von selbst, Dateiliste mit Status (geändert/neu/nur Server), Klick öffnet den Vergleich nebeneinander. Route `/project/<id>/deploy` (ohne Ziel öffnet sie wie bisher den Dialog). „Ziele und Uploads“ im Reiter öffnet den bisherigen Dialog; nach dem Schließen wird die Zielliste neu gelesen. Die Zielliste wird erst nach dem ersten Inhalt geladen (Kaltstart-Regel aus `2DAB7BBE`). Der Reiter wird nie als zuletzt gewählter Reiter gemerkt.
- Nur Ansicht: `DeploySync` mit `canManage=false`, `embedded`, `autoCompare`; kein Hochladen, Holen oder Löschen, keine Pläne, keine Zugangsdaten im Browser.
- Test zuerst rot (`e2e/deploy-tab.spec.ts`: 1. Lauf rot, kein Reiter), dann grün in Chromium, Firefox und WebKit (je 10 Tests; Antworten von GitHub/compare/diff per `support/fetchMock`, weil `page.route` WebKit-Anfragen nicht zuverlässig sieht): ohne Ziel kein Reiter, mit Ziel dritter Reiter, Liste, Detail, Klassisch-Modus, Route/Reload, 320/390/1280 px hell und dunkel ohne Seitenüberlauf. Bilder: `docs/screenshots/deploy-reiter/` (Liste und Vergleich je Breite, hell/dunkel). `scripts/e2e-ci.sh`: `deploy-tab` in der Drei-Browser-Liste.
- E2E auf `a566e22` war rot (Lauf 46789541784, Versuch 1: `now-redesign` webkit, `motion-evidence` chromium). Lokal reproduziert (3 von 4 bzw. 4 von 6 rot). Ursachen: (1) WebKit meldet vom Browser abgebrochene Abrufe beim Seitenwechsel als pageerror; seit `2DAB7BBE` laufen Teams, Labels, Filter und Live-Handshake später und sind beim nächsten `goto` noch unterwegs. (2) `motion-evidence`: `unroute` während eine verzögerte Anfrage noch im Handler hing. Behoben nur in den Tests (`e2e/support/pageErrors.ts` ignoriert genau diese Meldung kurz nach einer Navigation, `unrouteAll({behavior:'wait'})`); danach 8 von 8 bzw. 6 von 6 grün. Commit `18792da`.
- Offen (nächste Schritte, kleine Schnitte): Teil-Upload (Änderungsblock übernehmen, Pfeil je Block, Vorschau der zusammengesetzten Datei; braucht Backend `plan` mit Zusammensetzen), Upload aus dem Reiter (Freigaberegeln ADR 0045 unverändert), Dateibaum-Aktionen im Reiter, Einplanung im Bedienkonzept `03BA5012`. Aussehen entscheidet Lino (Review mit Bildern).

## Nachtrag 02.12.2026: Kaltstart schlanker (Karte `2DAB7BBE`, Erwartung f-2b3292a1; nur PWA, kein Deploy)

- Befund: Direktlink auf `/project/<id>/list` löste 15 API-Aufrufe aus, bevor der erste Karteninhalt zu sehen war (20 insgesamt mit 40 Karten).
- Umsetzung: Teams, Einladungen, Labels, Filter, Badge (command-center) und der Live-Handshake (capabilities, sync/wait) starten erst, wenn keine Anfrage mehr offen ist (`api.whenQuiet`, `workspace.loadDeferred`); `prime()` liest nur noch projects, project-prefs, preferences. Ein früher `sync/head`-Aufruf (`liveRefresh.primeBaseline`) hält das Basistoken, damit Änderungen vor dem späten Handshake nachgeholt werden. Quick-Add wartet per `workspace.ensureMeta()` auf die Labels; das Board fragt Label-Namen immer mit. Die Jetzt-Ansicht folgt dem späten Handshake über `liveRefresh.onMode`.
- Test zuerst rot (`e2e/cold-start-requests.spec.ts`: 15 Aufrufe vor dem Inhalt, davon 7 aufschiebbare), dann grün. Messung vorher → nachher: 15 → 9 (10 Grenze) Aufrufe vor dem ersten Inhalt; gesamt nach Leerlauf unverändert (16), weil nachgeladen statt gestrichen. `perf-measure` (40 Karten): Handy hell LCP 5344 → 2728 ms, Desktop hell 344 → 172 ms, übrige Werte im Rauschen.
- Gefunden durch die volle Suite: `ui-lists` (Änderung zwischen Laden und spätem Basistoken ging verloren) und `now` (Live-Badge las den Modus nur beim Laden). Beide behoben, Vitest-Fälle ergänzt.
- Nicht gemacht (Idee 2): gebündelter Start-Endpoint, braucht Vertragsversion.
- Nachweis: svelte-check, Vitest 969, volle Playwright-Suite lokal (Chromium), CI/E2E/Docker publish auf `a2ce708` grün.

## Nachtrag 01.12.2026: Handy-CLS beim Öffnen einer langen Liste (Karte `FB89211B`, Folgeschritt, Erwartung f-6555bd6d; nur PWA)

- Ursache (per `layout-shift`-Quellen gemessen, 390 px, 4x CPU, 1,6 Mbit/s): Die Schnell-Hinzufügen-Zeile stand unter dem Skelett (y = 458 px) und sprang aus dem Bild, sobald die 40 Karten das Skelett ersetzten: 0,039 von 0,040. Der Rest (0,0006 und ein Leerzustand auf „Für dich“, 0,007) ist vernachlässigbar.
- Umsetzung (`TaskPanel.svelte`): die Zeile „Neue Aufgabe, Enter zum Anlegen“ erscheint erst, wenn die Karten geladen sind oder das Laden gescheitert ist.
- Test zuerst rot (`e2e/cls-list-load.spec.ts`: 40 Karten, `/v1/tasks` 1,5 s verzögert, Handy-Fenster; CLS 0,0392 gegen Grenze 0,01), dann grün. Chromium only (layout-shift).
- Messung vorher/nachher (`perf-measure`, Handy gedrosselt): CLS 0,040 → 0,0006 (hell) und 0 (dunkel); Desktop 0 → 0. Läufe mit alter Backend-Binary (ohne Kompression) und Maschinenlast 200+ sind für LCP/INP nicht vergleichbar, die Werte aus E6895483 Schritt 2 bleiben gültig.
- Kaltstart-Anfragen (20 API-Aufrufe): nicht angefasst, siehe offene Punkte (inzwischen Karte `2DAB7BBE`, erledigt am 02.12.2026).

## Nachtrag 01.12.2026: Board bei ca. 960 px ohne abgeschnittene Spalte (Karte `FB89211B`, Erwartung f-6555bd6d; nur PWA, kein Deploy)

- Ursache: Spalten waren ab 768 px fest 288 px breit (`menu:w-72`, `shrink-0`). Bei 960 px bleiben neben der Seitenleiste (288 px) nur etwa 590 px, drei Spalten plus „Spalte hinzufügen“ brauchten über 1200 px, die dritte Spalte „In Prüfung“ lief aus dem Fenster.
- Umsetzung (`ProjectBoard.svelte`): ab 768 px dürfen Spalten und der Slot „Spalte hinzufügen“ schrumpfen (`menu:shrink`, Mindestbreite 160 px bzw. 36 px, Spaltenabstand 12 px, ab `xl` 16 px). Unter 1280 px zeigt der Slot nur das „+“ (Beschriftung als `aria-label`/Tooltip), der Platzhalter „Aufgabe hinzufügen“ kürzt mit Auslassung. Bei 960 px sind die drei Spalten voll sichtbar, die Karten brechen den Titel um, nichts ist abgeschnitten. Unter etwa 900 px (bei 768 px) reicht der Platz für drei Spalten nicht; dort scrollt das Board wie bisher seitlich, die letzte Spalte lässt sich vollständig heranholen (Test).
- Test zuerst rot (`e2e/board-columns-width.spec.ts`, 960 px: Spalte „In Prüfung“ rechts bei 1216 px bei Fensterbreite 960, danach grün): 960, 1024, 1280, 1536 px hell und dunkel (Spalten im Fenster, Mindestbreite, Slot „Spalte hinzufügen“, kein seitliches Scrollen der Seite, Karten im Fenster) plus 768 px (Scroll bis zur letzten Spalte).
- Nachbesserung nach rotem CI-E2E (Lauf 46759793426, `board-columns-width`: Seitenüberlauf 7 px bei 960 px auf dem Linux-Runner, lokal ≤1; Mindestbreite 176 px ließ nur ca. 8 px Reserve): Mindestbreite auf 160 px, neue Prüfung „Reserve ≥ 40 px“ (Slot-Breite über Minimum); lokal mit 176 px wäre die Reserve 8 px.
- Läufe: Playwright Chromium, Firefox und WebKit je 6/6 grün; svelte-check 0 Fehler; Vitest 966 grün; alle 77 Playwright-Specs (Chromium, je eigene Datenbank) grün bis auf `card-detail` (Erinnerung im Kartenfenster, 1x unter Volllast rot, danach einzeln 2x 15/15 grün: Flake, bereits zuvor einmal beobachtet). Swift unverändert seit 113f3e0.
- Offen: Handy-CLS (0,040) und die 20 API-Anfragen beim Kaltstart (Folgeschritte dieses Auftrags, siehe unten, falls bearbeitet); Abstimmung mit dem Bedienkonzept 03BA5012 nicht nötig (nur Breite der Spalten, keine Bedienung geändert).

## Nachtrag 01.12.2026: Skelette, ruhige Animationen und Tempo (Karte `E6895483`, Schritt 2, Erwartung f-a1d754af; nur PWA, kein Deploy)

- **Abstimmung:** Bedienkonzept `03BA5012` (PR #12, nur Konzept) wird nicht vorweggenommen: keine neuen Bedienelemente, nur Bewegung, Platzhalter und Auslieferung bestehender Oberflächen.
- **Skelette:** `CardSkeleton.svelte` (Zeilen in Kartengröße für die Liste, drei Spalten für das Board) und die bestehenden Platzhalter (`project-loading`, `view-loading`) bleiben 150 ms unsichtbar (`.skeleton-wait` in `layout.css`, gilt auch mit reduzierter Bewegung), reservieren aber schon den Platz; die Karten ersetzen sie ohne Sprung. Die Liste zeigt vorher gar nichts, das Board erst nach dem Laden.
- **Animationen (150–250 ms, nur Deckkraft und wenige Pixel):** Dialog (Hintergrund 150 ms, Fenster 200 ms), Inhaltswechsel Liste/Board/Graph/Überblick im Projekt (`.motion-view`, 200 ms), „Details“ in der Liste klappt per `slide` auf/zu, Karten im Board gleiten (`animate:flip`) und blenden in der Zielspalte ein. Svelte-Übergänge nutzen `motionMs()` (0 bei `prefers-reduced-motion`), CSS-Klassen schalten sich per Media Query ab, die globale Regel kürzt den Rest auf 0,01 ms.
- **Größte Bremse:** Der Server lieferte die PWA unkomprimiert (1,24 MB JavaScript beim Öffnen). Jetzt baut `adapter-static` mit `precompress` Brotli- und gzip-Kopien, `WebRootMiddleware` liefert die beste vom Browser akzeptierte Kopie (`Content-Encoding`, `Vary: Accept-Encoding`, ursprünglicher Content-Type und Cache-Control, auch für den SPA-Fallback). Ältere Builds ohne Kopien funktionieren unverändert.
- **Messung** (`e2e/perf-measure.spec.ts`, gebaute PWA, 40 Karten, Chromium; Handy = 390 px, 4× CPU-Drosselung, 1,6 Mbit/s, 150 ms Latenz; hell und dunkel gleich, weil die Farbe nichts am Laden ändert):

  | | vorher | nachher |
  |---|---|---|
  | Handy LCP | 6,71 s | 2,83 s |
  | JavaScript übertragen (39 Dateien) | 1236 KB | 302 KB |
  | Desktop LCP | 0,11–0,16 s | 0,11 s |
  | Desktop CLS | 0,024 | 0 |
  | Handy CLS | 0,040 | 0,040 (offen) |
  | INP Desktop / Handy | 48 / 88–104 ms | 40 / 88–96 ms |
  | Anfragen kalt (API / gesamt) | 20 / 62 | 20 / 62 |
  | Projekt aus der Seitenleiste öffnen (API) | 4 | 4 |

- **Tests:** rot `9a1217e` (kein Platzhalter beim langsamen Laden, Dialog 0 ms) und `764ec4a` (Skelett blieb nach einem Ladefehler endlos stehen, selbst gefunden) und `WebRootTests.testPrecompressedFilesAreServedWhenAccepted` (8 Fehler, kein `Content-Encoding`); grün `91e7e2d`: `e2e/motion-loading.spec.ts` 5/5 (Skelett verschwindet auch bei Ladefehler in Liste und Board, Platzhalter erst nach ~150 ms in Kartengröße, kein Flackern bei schneller Antwort, Dialog/Reiterwechsel/Details/Spaltenwechsel 150–250 ms, mit `prefers-reduced-motion` ≤ 1 ms), WebRootTests 11/11. Verwandte Specs (answer-no-jump, for-you, project-tabs, menus-and-modes, card-detail, task-move, ui-nav, ui-lists, assignment, review-undo, notice-stability, board-single-fetch) und Vitest grün; `card-detail` 320 px war in einem gleichzeitig belasteten Lauf einmal rot, danach einzeln und in der ganzen Spec 15/15 grün (Lastflake, kein Befund). Befehl: `scripts/web-check.sh motion-loading`.
- **Offen:** Handy-CLS 0,040 (Quelle nicht eingegrenzt, nicht durch diese Änderung verursacht); 20 API-Anfragen beim Kaltstart (Workspace lädt Projekte, Labels, Zähler u. a. getrennt); Vorladen beim Hover und Code-Splitting je Reiter nicht gebaut (nach der Kompression sind es nur noch 302 KB JavaScript; die Anfragezahl ist der nächste Hebel). Nachweise: Orchestrator `runtime/nachweise/todolino-e6895483/schritt2/`.
- **Lehre:** Erst messen, dann bauen: die größte Bremse war keine Animation, sondern fehlende Kompression im Server; Messungen immer gegen die gebaute PWA und mit gedrosseltem Handy-Profil.

## Nachtrag 01.12.2026: Prüfbefehl für Web-Änderungen aus sauberem Checkout (Karte `E6895483`, Erwartung f-29448c3d; nur Testwerkzeug, kein Deploy)

- **Befund (unabhängige Validierung von `d5f8868` rot, Abbruch in `e2e/support/session.ts:54`):** Der Prüfbefehl startete kein Backend (`ECONNREFUSED 127.0.0.1:28080`) und lief ohne `--project` in allen 5 Browser-Projekten (Erstkonto nur einmal anlegbar). Kein Produktfehler; CI-E2E für `d5f8868` war grün.
- **Zweiter Befund:** Auch mit Backend ist ein Lauf gegen `vite dev` wackelig: Vite lädt offene Seiten kurz nach dem Start neu (`page reload .svelte-kit/generated/dev/app-manifest.js`), Abbruch je nach Zeitpunkt bei der Anmeldung (`session.ts:54`) oder in der Bewegungsmessung (`__tops` weg).
- **Befehl:** `scripts/web-check.sh answer-no-jump` (neu): `npm ci`, `check`, Vitest, Build, `swift build`, je Spec ein eigenes natives Backend mit leerer SQLite, das die gebaute PWA ausliefert (`WEB_ROOT`, wie Produktion/CI).
- **Tests:** rot mit dem alten Befehl (5 failed, 15 nicht gelaufen) und gegen `vite dev` mit Backend 2 von 3 Läufen; grün aus leerem Zustand (ohne `node_modules`, `.svelte-kit`, `.build`): svelte-check 0, vitest 963/963, `answer-no-jump` 3× 4/4, `for-you` 3/3.
- **Lehre:** Ein E2E-Prüfbefehl muss Backend, frische Datenbank und die gebaute PWA selbst mitbringen; sonst ist er nur auf dem Rechner grün, auf dem zufällig ein Stack läuft.

## Nachtrag 01.12.2026: Gewählten Reiter je Projekt im Browser merken

- Die PWA speichert den letzten Klick auf „Aufgaben“ oder „Überblick“ im Browserspeicher je Server, Konto und Projekt. Beim Öffnen ohne Unterpfad wird der Reiter nach dem Laden des Projektmodus ausgewählt. Ein Direktlink gilt für den aktuellen Besuch. Bei einem fehlenden oder ungültigen Eintrag, gesperrtem Speicher oder im klassischen Modus öffnet die Aufgabenansicht. Die Listen-/Board-Auswahl bleibt Teil der vorhandenen Anzeigeeinstellungen.
- Die Änderung liegt in `web/src/lib/projectTabs.ts`, `ProjectPage.svelte` und `Workspace.svelte`. Sie benötigt keine API-Änderung oder Datenbankmigration.
- Rot auf `b19a139` beim Rückwechsel zum ersten Projekt. Grün auf `92e1a84`: `project-tabs.spec.ts` in Chromium und WebKit, `menus-and-modes` 11, `overview-pages` 1 und `card-detail` 15 in Chromium. Getestet mit der gebauten PWA und einem lokalen SQLite-Backend (Image `sha-995ab04`). Screenshots hell und dunkel wurden angesehen und an die Karte gehängt.
- `npm run check` ohne Fehler oder Warnungen, `npm test` mit 966 bestandenen Tests, `npm run build` erfolgreich, jeweils in `web/`. Nachweise im Orchestrator unter `runtime/nachweise/todolino-a7018af0/`. Offener Schritt der Hauptsession: PR und GitHub-CI, Merge auf `main`.

## Nachtrag 01.12.2026: Karten ohne Springen beim Beantworten (Karte `E6895483`, Schritt 1, Erwartung f-29448c3d; nur PWA, kein Deploy)

- **Stand:** Beim Beantworten einer Frage oder Entscheiden eines Reviews zeigt die Karte sofort die Bestätigung („Beantwortet: „Ja““, „Freigegeben“, „Änderungen angefordert“, „Gewählt: …“, „Erledigt: …“). Nach 200 ms klappt sie in 200 ms weich ein (Höhe, Deckkraft, Abstand), die Karten darunter gleiten nach. Der Server bestätigt im Hintergrund. Bei einem Fehler kommt die Karte mit Eingaben zurück und die Meldung bleibt stehen. `prefers-reduced-motion`: kein Gleiten, die Bestätigung bleibt. Neue Feed-Einträge gleiten ein, statt den Feed auf einmal zu verschieben.
- **Wo:** „Für dich“ (Alle und Für mich: Fragen, Reviews, Pläne, Aktionen), Kommandozentrale (Fragen, Reviews). Kartenfenster und Karten-Raster der Kommandozentrale noch ohne diese Anzeige.
- **Code:** `web/src/lib/settle.svelte.ts` (Zustand je Schlüssel `question:`/`review:`/`need:`, Zeiten, Zurücknahme), `web/src/lib/components/SettleSlot.svelte` (Einklappen über `grid-template-rows`, gibt den Listenabstand mit zurück, Bestätigung als `role=status`). Nebenbefund behoben: In „Für dich/Alle“ verschwand eine Frage nach einer abgelehnten Antwort trotzdem, und das Neuladen löschte die Fehlermeldung.
- **Entscheidung:** Einklappen statt FLIP/View Transitions. Grund: Die Karte verschwindet nur aus der eigenen Liste; Einklappen bewegt auch Inhalte unter der Liste (Feed) gleichmäßig und braucht keine Positionsmessung. FLIP für Umsortieren beim Neuladen kommt mit Schritt 2.
- **Messung** (Chromium, 1280×900, gebaute PWA über `vite preview`, Antwort des Servers um 600 ms verzögert, je 3 Läufe gleich):

| | Sprung der Karte darunter (größter Schritt je Bild) | CLS (ohne Eingabe-Fenster) | Verschiebung gesamt |
|---|---|---|---|
| Frage vorher | 242 px in einem Bild | 0,0688 | 0,0688 |
| Frage nachher | 33 px (242 px über ~12 Bilder) | 0 | 0,0381 |
| Review vorher | 192 px in einem Bild | 0,0586 | 0,0586 |
| Review nachher | 26 px | 0,0145 | 0,0481 |

  Die verbleibende CLS beim Review kommt von den neuen Feed-Einträgen („Aufgabe erledigt“) nach dem Neuladen, nicht von den Karten; sie gleiten jetzt ein (kein Sprung sichtbar), zählen aber als Verschiebung.
- **Tests:** rot `4d84bc3` (`web/e2e/answer-no-jump.spec.ts`: keine Bestätigung nach dem Tippen), grün `524959f`: `answer-no-jump` 4/4 (Frage, Review, Zurücknahme bei Serverfehler, reduzierte Bewegung), dreimal hintereinander; vitest 963/963 (neu `tests/settle.test.ts` 4); `svelte-check` 0 Fehler. Verwandte Specs gegen die gebaute PWA (Chromium, je frisches Backend) grün: `for-you` 3, `freetext-review` 5, `review-note-lock` 9 (1 nur mit `E2E_SHOT_DIR`), `review-undo` 2, `reviews-bulk` 9, `review-variants` 15, `review-withdraw` 3, `review-note-multiline` 6, `question-overflow` 7, `notice-stability` 2, `assignment` 18, `overview-pages` 1, `now` 15.
- **Nachweise** (`runtime/nachweise/todolino-e6895483/` im Orchestrator): `rot-e2e.log`, `gruen-e2e-*.log`, Messläufe `vorher-mess-*.log`/`nachher-mess-*.log` mit den Mess-Specs (`zz-measure.spec.ts`, `zz-video.spec.ts`, nicht im Repo), GIFs `vorher-hell/-dunkel.gif`, `nachher-hell/-dunkel.gif`, Filmstreifen und Bestätigungsbilder hell und dunkel (angesehen; auch an der Karte).
- **Lokaler Testaufbau:** Backend-Image `sha-995ab04` im eigenen Container (Port 28091, `RP_ORIGIN=http://localhost:25174`), PWA gebaut und mit `BACKEND_URL=… npx vite preview --port 25174` bereitgestellt. Gegen `vite dev` riss die Abhängigkeits-Optimierung Seiten mitten im Test neu auf (Anmeldung und Messung brachen ab).
- **Offen für Schritt 2:** Skelette, allgemeine Animationen (Reiter, Dialoge, Spaltenwechsel), Tempo-Messung (LCP/INP, Bundle, Anfragen), FLIP beim Umsortieren, Bestätigung im Kartenfenster und im Karten-Raster der Kommandozentrale, Feed-Einträge ohne CLS. Mit dem Bedienkonzept `03BA5012` vereinbar: Die Änderung sitzt in den Listen-Bausteinen, nicht in der Navigation.
- **Lehre:** Messungen und Videos gegen die gebaute PWA fahren, nicht gegen `vite dev`. Ohne Serververzögerung war die CLS schon vorher 0 (Sprung innerhalb von 500 ms nach dem Tippen), erst mit realistischer Verzögerung zeigt sie den Unterschied.

## Nachtrag 01.12.2026: Neues Projekt für Brain und Wächter freigeben (`72C56880`, Erwartung f-c22d3ed1; kein Deploy)

- **Stand (nur PWA, kein Vertrag, keine Migration):** Der Dialog „Projekt hinzufügen“ zeigt „Freigeben für“ mit einem Haken je eigener, nicht widerrufener Verbindung.
  - Beim ersten Mal sind nur Verbindungen mit aktiver Brain-Vollmacht angehakt (kein Recht ohne Zutun). Danach gilt die letzte Wahl dieses Browsers; eine neue Anmeldung (neue ID) startet wieder mit dem Standard.
  - „Projekt anlegen“ trägt das Projekt in die angehakten Verbindungen ein und bei angehaktem Brain auch in seine Vollmacht (Gruppenregel bleibt). „Alle meine Projekte außer …“ ist als „bekommt neue Projekte automatisch“ markiert.
  - Brain und Wächter: beim ersten Mal ein Haken (Wächter) und „Projekt anlegen“, danach kein Haken mehr.
  - Gelöschte oder entzogene Projekte in einer Vollmacht fallen beim Speichern heraus (der Server lehnt sie sonst mit 404 ab).
  - Bestehende Projekte: weiter über „Verbindungen mit Zugriff“ im Projekt und Einstellungen → Brain-Vollmacht.
- **Dateien:** `web/src/lib/newProjectAccess.ts`, `web/src/lib/components/NewProjectAccess.svelte`, `Sidebar.svelte`.
- **Nachweise:**
  - rot: `7d4e977` (vitest `newProjectAccess` 7 rot; E2E `new-project-access` ohne Haken); danach rot→grün für gelöschtes Projekt in der Vollmacht (`PUT /v1/settings/brain-mandate` 404) und für die neu angemeldete Verbindung (vitest)
  - grün (lokal, natives Backend, SQLite): `npm run check` 0 Fehler, 959 Unit-Tests, Build; `new-project-access` 4/4 (Chromium 5 Läufe, WebKit 1), `project-groups` 9/9, `menus-and-modes` 11/11, `brain-mandate` 10/10, `passkey-flow` 21/21
  - Bilder: `docs/screenshots/projekt-freigeben/dialog-hell.png`, `-dunkel.png`
- **Offen:** `live-refresh` wackelt lokal gegen Vite, auch ohne diese Änderung (alter Stand 1 von 6 Läufen rot, Zeile „kein Neuladen“). Swift-App legt Projekte noch ohne diese Auswahl an.
- **Lehre:** Eine Vollmacht lässt sich nur speichern, wenn alle genannten Projekte noch lesbar sind; jeder neue Schreibweg muss das filtern, und der E2E-Test braucht dafür ein gelöschtes Projekt als Altstand.

## Nachtrag 01.12.2026 (Nacht): Kanal je Aktivität und Karte (`D2C92F5A`, ADR 0046, Erwartung f-3cb5488b; kein Deploy)

- **Stand:** Jedes neue Ereignis und jede neue Karte trägt `via` (`web` = Cookie-Sitzung, `app` = Bearer-Sitzung, `mcp` = OAuth-Verbindung mit ID und Namen). Die Person bleibt Akteur. Altdaten, Jobs und Runner: Feld fehlt.
- **Ausgeliefert:** `list_activity`, `/v1/activity`, Karten-Verlauf, jedes Aufgabenobjekt (`createdVia…`), Kommandozentrale, Push-Webhook (`via`: `app`/`web`).
- **PWA:** Agenten-Symbol bei `mcp` an der Karte (Liste, Board, Planung, Überblick, Kartenfenster mit „Angelegt über“) und am Aktivitätseintrag.
- **Verträge:** `collaboration.yaml` 1.1.0, `project-state.yaml` 1.1.0, `webhook.yaml` 1.2.0, `command-center.yaml` 1.13.0, `oauth-mcp.yaml` 1.25.0, Handbuch 1.64.0.
- **Migrationen:** `AddActivityChannel`, `AddProjectActivityChannel` (additive, leere Spalten); vor `serve` `App migrate --yes`.
- **Nachweise** (`runtime/nachweise/todolino-d2c92f5a/` im Orchestrator):
  - rot: `b8020e0` (`ActivityChannelTests`, `rot-ActivityChannelTests.log`), `8b898fd` (`web/e2e/activity-via.spec.ts`, `rot-e2e.log`)
  - grün: volle Swift-Suite auf `76268f1` 1295 Tests, 35 übersprungen, 0 Fehler; MariaDB (Dev-Container) 60 Tests der betroffenen Klassen, 0 Fehler
  - Web: `svelte-check` 0 Fehler, 948 Unit-Tests, Build; `activity-via` 3/3; verwandte Specs `card-detail`, `card-tabs`, `overview-pages`, `task-move`, `readability`, `short-id`, `timestamps`, `assignment`, `pipeline-overview` grün
  - Bilder vorher/nachher hell und dunkel: `vorher-nachher-hell.png`, `-dunkel.png` (auch an der Karte)
- **Offen:** Swift-Oberfläche zeigt den Kanal noch nicht. `ui-lists` (erster Test) wackelt lokal gegen Vite, auch mit unveränderter PWA von `main` (3 von 6 Läufen rot; Zweig 4 von 10); nicht Teil dieser Karte.
- **Lehre:** Bilder nach dem Farbschemawechsel erst nach Ende der Übergänge machen (sonst weiße Flächen im Dunkelbild). `card-detail` verlangt Port 25173. Browser-Specs nicht neben einem Swift-Testlauf starten (falsche rote Läufe).

## Nachtrag 30.11.2026 (Nacht): E2E-Abnahme Deploy (Karte `682BB5C2`, Punkt 6, Erwartung f-9ad78e5c; kein Deploy, kein echter Server)

`scripts/deploy-pwa-e2e.sh`: PWA im Browser gegen eigene SFTP- und FTPS-Container und den GitHub-Ersatz, 10/10 (`runtime/nachweise/todolino-682bb5c2-abnahme/pwa-e2e.log`). Alle Daten sind erfunden.

| Abnahmepunkt | Test in `web/e2e/deploy-targets.spec.ts` |
|---|---|
| Ausschlüsse aus der `deployment.xml` des Repos, ohne Abtippen | „upload with one button, then sync like PhpStorm“ (übernimmt sie in der Oberfläche und lädt danach hoch) |
| SFTP mit getrennten Rechten | „SFTP server without write permission“ (Benutzer `lesen`) |
| FTPS und Produktion | „FTPS server: production uploads only after a person confirms it“ |
| Altstand auf dem Server | „first upload over files PhpStorm put there locks only what changed after the commit“ |
| Holen, Löschen, Rücknahme | „sync like PhpStorm“ und „overrides the lock, uploads, rejects and takes it back“ |
| Hell, dunkel, Telefonbreite | Bilder je Schritt über `E2E_SHOTS` |

- **Grenzen:** Der Lauf braucht Container und läuft nicht in der GitHub-CI (dort übersprungen). Swift-App: eigene UI-Suite im Apple-Repository. Kein Lauf gegen einen echten Kundenserver.
- **Lehre zu den Testlücken:** Warum fehlten diese Fälle?
  - Die Test-Server hatten nur einen Benutzer mit allen Rechten; ein fehlendes Schreibrecht konnte kein Test sehen.
  - Der Test-Server war beim Start leer oder passte zum Manifest. Der Normalfall bei Lino ist ein Server mit Altstand aus PhpStorm.
  - Tests folgten den Phasen der Umsetzung (API, Plan, Freigabe), nicht dem Ablauf einer Person. Dass es keinen Knopf zum Hochladen gab, fiel deshalb nicht auf.
  - Ausschlüsse wurden in Tests direkt gesetzt; niemand musste sie abtippen oder aus PhpStorm übernehmen.
  - Ab jetzt: Abnahme als durchgehender Ablauf in der Oberfläche, mit Rechten und Altstand wie beim echten Ziel.

## Nachtrag 30.11.2026 (Nacht): Produktion mit Pflicht-Freigabe (Teil 4 von `682BB5C2`, ADR 0045, Erwartung f-9ad78e5c; kein Deploy)

- **Prod läuft denselben Weg wie Test** (Plan, Antrag, Sperren, Sicherung, Rückweg). Die Freigabe muss `confirmProd` nennen, bei jedem Lauf und beim Rückweg; sonst `deploy_prod_confirm_required` ohne Schreibzugriff. Freigeben kann nur eine Personen-Sitzung mit „Verwalten“; Agenten planen und beantragen.
- **Nur verschlüsselt:** Prod über plain FTP wird beim Planen und beim Rückweg abgelehnt (`deploy_prod_unencrypted`).
- **PWA:** Knopf „Auf Prod hochladen“; „Jetzt hochladen“ öffnet erst „Das ist Produktion“ mit Ziel und Zahlen, dann „Ja, auf Prod hochladen/löschen/zurücknehmen“.
- **Verträge:** `deploy.yaml` 1.10.0, `oauth-mcp.yaml` 1.24.0, Handbuch 1.63.0; keine Migration.
- **Swift:** folgt im Apple-Repository.
- **Prüfungen** (Nachweise im Orchestrator unter `runtime/nachweise/todolino-682bb5c2-prod/`):
  - Zuerst rot: Backend 2 Tests, 4 Fehlschläge (`backend-rot.log`); echter FTPS-Test (`ftps-rot.log`); vitest 4 Fehlschläge (`pwa-vitest-rot.log`).
  - Backend gesamt mit Test-Servern: 1290 Tests, 26 übersprungen, 6 Fehlschläge (`backend-gruen.log`): veraltete Versionsnummern in Tests, während des Laufs geänderte Dokumente und ein Fehler im neuen FTPS-Test (las eine Datei in einem Ordner, den es noch nicht gab). Behoben; betroffene Klassen 181/181 (`backend-nachlauf.log`), Test-Server-Klasse 9/9 (`ftps-gruen.log`). Der volle Lauf läuft zusätzlich in der CI des PR.
  - PWA: vitest 946/946, svelte-check 0, Playwright `deploy-targets` 10/10 gegen echten SFTP und FTPS (`pwa-e2e.log`); Bilder hell, dunkel und mobil in `bilder/` angesehen.
- **Lehre:** Ein Testlauf zählt nur, wenn währenddessen niemand Dateien ändert, die die Tests lesen. Dokumente und Verträge erst fertig schreiben, dann laufen lassen.
- **Weiter:** Teil 5 (Automatik, Review-Folge, Push, Konzept §8.4/8.5/8.9), E2E-Abnahme, TestFlight.

## Nachtrag 30.11.2026 (Nacht): Upload-Knopf und Sync-Ansicht (Karte `EABB035C`, Teil 3 von `682BB5C2`, Erwartung f-9ad78e5c; kein Deploy)

- **Ein Knopf:** Am Test-Ziel plant „Auf Test hochladen“ alle Unterschiede zum Standard-Branch. Die Vorschau startet mit „Jetzt hochladen“. Gelöscht wird dabei nichts.
- **Sync-Ansicht wie PhpStorms „Diff Between“:** Repo links, Server rechts, Aktion je Datei und Ordner (hochladen, holen, löschen, überspringen), Filter, Umschalter nur lokal/verschieden/gleich/nur Server, Diff nebeneinander mit LF/CRLF, Zahl der Unterschiede und Sprung zum nächsten.
  - „Ausgewählte synchronisieren“: Geholtes wird ein Pull Request; Hochladen und Löschen werden ein beantragter Plan.
  - Löschen braucht den Klick je Datei oder Ordner. `terminanfrage.css` und `bewerbung-dialog.css` bleiben, solange niemand sie wählt.
  - Dateien, die wie ein Geheimnis aussehen, sind als „gesperrt“ markiert.
  - „Vergleichen nach“ Inhalt (Server-Vergleich) oder Größe. Klick oder Leertaste wechselt die Aktion, Enter synchronisiert die Auswahl.
  - Spalten: links Name und Größe, rechts Datum, Größe, Name. Links gibt es kein Datum je Datei (GitHub nennt keins); der Kopf zeigt das Commit-Datum (`source.committedAt`).
  - Offen: Karten-Zuordnung (`taskIDs`) hat in der Sync-Ansicht keine Bedienung (laut Karte optional).
- **Backend (Vertrag 1.9.0, ADR 0044 Nachtrag):** `only`, `deletes`, `POST .../diff`, `serverModified`, `held`.
- **Prod:** noch kein Knopf; er kommt mit der Pflicht-Freigabe (nächster Teil).
- **Swift:** siehe Apple-Repository.
- **Prüfungen:**
  - Backend zuerst rot (`backend-rot.log`, `backend-held-rot.log`), dann 131 Deploy-Tests grün, 8 übersprungen (brauchen Test-Server).
  - PWA zuerst rot (`pwa-vitest-rot.log`, `pwa-vitest-rot2.log`; Commit-Datum `backend-date-rot.log`), dann vitest 944/944, svelte-check 0.
  - Playwright `deploy-targets` gegen echten SFTP und den GitHub-Ersatz: 9/9, darunter Hochladen mit einem Knopf, Diff, Holen, Löschen und Rücknahme (`pwa-e2e.log`).
  - Bilder hell, dunkel und mobil unter `runtime/nachweise/todolino-eabb035c/` im Orchestrator angesehen.
- **Lehre:** Der Abgleich zeigte Dateien, die ein Plan nie nimmt. Eine Auswahl daraus wäre als ungültig abgelehnt worden. Was eine Oberfläche zur Auswahl anbietet, muss der Server selbst als wählbar oder gesperrt kennzeichnen. Eine Vorlage Punkt für Punkt abhaken, bevor der PR aufgeht: „Vergleichen nach“, Enter und die Spalten fielen erst danach auf.

## Nachtrag 30.11.2026 (spät): Ausschlüsse aus PhpStorm, `/x` trifft Ordner, Erstupload ohne unnötige Sperren (Karte `2A06456E`, Teil 2 von `682BB5C2`, Erwartung f-9ad78e5c; kein Deploy)

- **`/x` (ADR 0039 Nachtrag):** Ein verankertes Muster ohne `*`, `?` und ohne abschließendes `/` trifft die Datei oder den Ordner `x` samt Inhalt, wie ein Ausschluss in PhpStorm.
- **Aus PhpStorm übernehmen (Vertrag 1.8.0):** `POST /v1/deploy-targets/{id}/phpstorm` liest `.idea/deployment.xml` als eingefügten Text, als Datei oder aus dem GitHub-Repository des Projekts. Die Antwort ist nur eine Vorschau: Server-Einträge, Ausschlüsse (lokal als `/pfad`, entfernte über die Zuordnung), Zuordnungen, Basispfad, Übersprungenes und, aus dem Repo, „N Dateien würden nicht mehr hochgeladen“. Gelesen werden nur Pfade. DOCTYPE und Entitäten werden abgelehnt (XXE), die Grenze liegt bei 1 MB, nötig ist das Recht manage. Das Ziel ändert sich erst beim Speichern des Formulars. In der PWA steht der Knopf „Aus PhpStorm übernehmen“ im Zielformular. In Swift lassen sich die Ausschlüsse ansehen und bearbeiten (Apple `82b1837`); das Übernehmen aus PhpStorm gibt es dort nur in der Web-App.
- **Erstupload (Entscheidung 4FCDD4B9):** Ein Plan aus GitHub vergleicht eine unbekannte, abweichende Serverdatei über ihr Änderungsdatum (rclone `lsjson` mit ModTime) mit dem Commit-Datum (`committer.date`).
  - Nicht neuer: alter Stand, Grund `older`, keine Sperre.
  - Neuer: Sperre `server_newer` mit Datum. In der PWA hebt ein Klick „Ist mein alter Stand, überschreiben“ sie auf.
  - Ohne Datum oder bei Dateien vom Aufrufer gilt wie bisher `unknown_server_state`.
  - Was Todolino selbst geschrieben hat, misst weiter am eigenen Wissen.
- **Prüfungen:**
  - Backend: DeployTargetTests 100/100, DeployFirstUploadTests 4/4.
  - PWA: vitest 931/931, svelte-check 0.
  - Playwright `deploy-targets` gegen echten SFTP und den GitHub-Ersatz: 8/8 (`pwa-e2e-erstupload.log`). Zwei Läufe davor scheiterten unter Maschinenlast an Wartezeiten: einmal beim Vergleich per Branch, einmal bei der Passkey-Anmeldung. Die Wartezeit der Anmeldung steht jetzt bei 15 s statt 5 s.
  - Datum der Sperre mit vierstelligem Jahr (vorher „01.01.99“, wie 1999 lesbar).
  - Swift: TodoCore 593/593, UI DeployCompareUITests 8/8 hell und dunkel.
  - Bilder im Orchestrator unter `runtime/nachweise/todolino-2a06456e/` angesehen.
- **Lehre (Testlücken):** Die Testserver kannten kein Änderungsdatum. Das Transport-Double lieferte keines, rclone lief mit `--no-modtime`, und der GitHub-Ersatz gab kein Commit-Datum zurück. Ein „Erstupload nach PhpStorm“ ließ sich deshalb nur als pauschale Sperre testen. Jetzt liefern Double, rclone und beide GitHub-Ersatze Datumsangaben, und der E2E legt die Serverdateien mit `touch -d` alt bzw. neu an.
- **Weiter:** Teil 3 (EABB035C): Upload-Knopf, Sync-Ansicht mit Aktion je Datei (hochladen, löschen, überspringen) und Diff in PWA und Swift. Backend und Vertrag 1.9.0 sind lokal fertig (diff, only, deletes, serverModified).

## Nachtrag 30.11.2026 (Abend): Fehlendes Schreibrecht ist kein Anmeldefehler (Karte `A6B8A6E0`, Teil 1 von `682BB5C2`, Erwartung f-9ad78e5c; kein Deploy)

- **Anlass:** Plan 2D45B9DE auf „WH26 Test“ endete mit `deploy_auth_failed` und leerem `written`, obwohl Verbindungstest, Abgleich und Plan mit denselben Zugangsdaten gingen. Ursache: rclone meldet „Permission denied“ beim Anlegen/Umbenennen, `classify` machte daraus pauschal `deploy_auth_failed`; der Verbindungstest las nur.
- **Backend (Vertrag `contracts/deploy.yaml` 1.7.0):** „Permission denied“ wird `deploy_write_denied` (Schreiben, Ordner anlegen, Umbenennen, Löschen) oder `deploy_read_denied` (Lesen); Anmeldefehler bleiben `deploy_auth_failed`. Verbindungstest schreibt `.todolino-schreibtest-<zufall>.txt` in den Basispfad und löscht sie sofort; Antwort `read`/`write` getrennt, `step` (login/read/write), `failedFolder`. Ein Lauf speichert `failedStep` (login/read/backup/write/verify) und `failedFolder` (nur aus den eigenen Pfaden, nie aus der Werkzeugausgabe). Hat ein Lauf nichts geschrieben, gibt es kein „Zurücknehmen“ (`canRollback` false, rollback 409 `deploy_rollback_nothing_written`).
- **PWA:** Fehler nennt Schritt und Ordner („Beim Schreiben: Kein Schreibrecht. … Betroffener Ordner: css“), Verbindungstest zeigt „Lesen: geht · Schreiben: geht nicht“. **Swift-App** (Apple `bf633b3`): Abgleich kennt beide neuen Codes; Verbindungstest und Uploads gibt es dort noch nicht (kommen mit EABB035C).
- **Prüfungen:** Backend 1272 Tests, 0 Fehler; echte Server (`scripts/test-deploy-servers.sh`, neuer SFTP-Login `lesen` ohne Schreibrecht im eigenen Container) 8/8; `deploy-e2e.sh` und `deploy-upload-e2e.sh` grün; PWA vitest 926/926, svelte-check 0, Playwright `deploy-targets` 5/5 gegen echten SFTP; TodoCore 589/589. Bilder hell/dunkel/mobil angesehen (Nachweis im Orchestrator `runtime/nachweise/todolino-a6b8a6e0/`).
- **Lehre (warum die Tests das nicht fanden):** Die Testserver hatten nur einen SFTP-Benutzer mit vollen Rechten, der Fake-Transport kannte nur pauschale Fehler, und der Verbindungstest prüfte nur Lesen. Ein Fehlerbild „liest, darf aber nicht schreiben“ war in keinem Test darstellbar; Fehlertexte wurden ohne Wissen um den Vorgang (lesen oder schreiben) eingeordnet. Jetzt gibt es den rechtlosen Login in Testservern und Fake, und `deploy-e2e.sh` vergleicht Dateien statt Ordnerzeiten (die Schreibprobe ändert die Ordnerzeit bewusst).
- **Weiter:** Teil 2 von `682BB5C2`: einfacher Erstupload ohne unnötige Sperren, Ausschlüsse/Zuordnung aus `.idea/deployment.xml`, `/x` trifft auch Ordner (2A06456E).

## Nachtrag 30.11.2026: Review-Annahme bei Freitext gesperrt; „Meine Projekte“ im iPhone-Tab (Karten `05B87E9E`, `3694F5FE`, Erwartung f-d6de9c1c; nur Oberfläche, Server-API unverändert, kein Deploy)

- **PWA (`c672ec2`, PR #3, rot `f1ce9f0`):** Steht im Review-Feld nach Trim Text, sind „Annehmen“, „Wählen“ (Varianten), Sammel-„Annehmen“ und „Annehmen“ in „Für dich“ ausgegraut, gesperrt und mit Hinweis versehen; Guard auch in den Handlern, Cmd+Enter fordert nur Änderungen an. Regeln in `web/src/lib/reviewNoteLock.ts`. Tests: vitest 924/924, svelte-check 0, Playwright `review-note-lock` 10/10 plus Review-, Für-dich-, Jetzt- und Karten-Specs grün (Chromium); CI grün (Backend-Job hing beim ersten Lauf 3 h ohne Ausgabe in „Account deletion E2E“, Lauf 46424406915 abgebrochen und neu gestartet, dann grün). Bilder `docs/screenshots/review-freitext/` hell/dunkel angesehen.
- **Swift-App:** Apple-Repository `ed13a06` (PR #2): gleiches Verhalten iPhone/iPad/Mac (`TodoCore/ReviewNote.allows`), „Abbrechen“ verwirft den Text. 3694F5FE: „Meine Projekte“ im iPhone-Tab nicht mehr einklappbar (Tipp auf die Überschrift klappte zu, Pfeil öffnete „Neues Projekt“). Volle iPhone-UI-Suite 155 Tests, 0 Fehler. PWA nicht betroffen (`Sidebar.svelte`).
- **TestFlight:** 0.1.1 (36) iOS und macOS aus Apple `90a9464`, VALID, Gruppe intern, extern zuweisbar (nichts eingereicht), „Was testen“ de-DE. Nummer 35 versehentlich verbraucht (`build-number.sh next` reserviert sofort).
- **Grenzen:** Sperre gilt je Feld (Text in der Listenkarte sperrt das geöffnete Kartenfenster nicht); Review-Chat sperrt nicht; Server nimmt „annehmen + Notiz“ weiter an.
- **Offen:** iPad-Seitenleiste hat denselben Pfeil neben Plus (eigene Karte empfohlen); bei größter Schrift verdecken Kommentarfeld und Tastatur die Karte; Gerätetest (Lino). Nächste Karte: `682BB5C2` (Deploy nachbessern).

## Nachtrag 30.11.2026: Bild-Anhänge am iPhone zoomen und in Fotos sichern (Karte `54B1B960`, Erwartung f-80ef534f; nur Apple-Repository, kein Server-Code, kein Deploy)

- **Neu (iOS/iPadOS):** Bild-Anhänge öffnen in einer eigenen Ansicht: Aufziehen, Doppeltipp, Verschieben, Zurücksetzen; „In Fotos sichern“ mit Berechtigung nur zum Hinzufügen; gesichert/kein Zugriff/fehlgeschlagen/abgebrochen sichtbar, jede Anzeige verschwindet. PDF wie bisher. Anlass: TestFlight-Rückmeldung 29.11.
- **Swift-App:** Apple-Repository `5ac83c4` (App-Code `15145b1`), TestFlight 0.1.1 (34) nur iOS (VALID, Gruppe intern, nichts extern eingereicht). Danach Test-Fix `cc2e1b8`, Doku `f4e350f`.
- **Prüfungen:** TodoCore 585 Tests, 0 Fehler; AttachmentViewerUITests 12/12 gegen echtes lokales Backend, hell/dunkel angesehen; volle iPhone-UI-Suite 137 Tests, 81 bestanden, 55 übersprungen, 1 rot (`RecurrenceUITests`, Ursache im Test: blindes Wischen am LazyVGrid nach Schriftwechsel; per A/B App-Layout gleich; Test robust gemacht, 3×3 grün). Einzelheiten im Apple-Status.
- **Grenzen:** kein Gerätetest, kein iPad-Lauf; Mac unverändert.

## Nachtrag 30.11.2026: Deploy-Abgleich gegen GitHub (Karte `A291CAB7`, Erwartung f-bb96927e; kein Deploy)

- **Neu:** Ohne `files` liest der Server das Repository selbst über die GitHub-App (nur Lesen): Abgleich, Holen, Pull Request und Upload-Plan, Branch oder Commit, Vorgabe Standard-Branch; der geprüfte Commit ist die Basis. PWA und Swift-App ohne Ordnerwahl; REST und MCP behalten `files` als Ausweichweg. Feste Fehlercodes mit Text (App nicht eingerichtet, Repository nicht zugeordnet, Branch fehlt). Regeln und Begründung: ADR 0041/0042, Nachtrag 29./30.11. Verträge `deploy.yaml` 1.6.0, `oauth-mcp.yaml` 1.23.0, Handbuch 1.62.0; keine Migration.
- **Gegenlesen** (security-auditor): behoben in `ca4e4b4` (Absturz bei riesiger Manifestgröße; Holen aus GitHub ohne Deckel; Freigabe zeigte Herkunft nicht; Aufrufer-Stand nicht als ungeprüft erkennbar). Offen als Restrisiko: keine eigene Ratengrenze für die GitHub-Leseanfragen.
- **Commits:** rot `be98077` (16 Tests, 135 Fehlschläge), Server `37f00ef`; PWA rot `b4b8314` (4 von 15), PWA `0066606`; Gegenlesen rot und `ca4e4b4`; PWA-E2E Herkunft `dd11671`.
- **Prüfungen:** volle Suite gegen echte SFTP/FTP/FTPS-Server 1266 Tests, 26 übersprungen, 0 Fehler; vitest 913/913, `svelte-check` 0 Fehler; `deploy-pwa-e2e` 4/4, `deploy-e2e` 128 ok, `deploy-upload-e2e` 94 ok, `github-e2e` API 65 ok und PWA 6/6.
- **Gemergt:** PR #2, `main` = `d01730c` (Fast-Forward). CI `46330407220`, Docker publish `46330407146`, E2E `46331632709`, Pages `46330407129` grün. Brain-Validierung `d01730c` grün (SQLite): 1266 Tests, 33 übersprungen.
- **Swift-App:** Apple-Repository `3adde7a`, TestFlight 0.1.1 (33) iOS und macOS (VALID, Gruppe intern, nichts extern eingereicht). Volle iPhone-UI-Suite in zwei Läufen: 137 Tests, 84 bestanden, 53 übersprungen; `RecurrenceUITests/testRecurrenceScreenshotsLightAndDark` erst im zweiten Lauf grün (Einzelheiten im Apple-Status).
- **Grenzen:** nur gegen nachgestelltes GitHub über echten Git-Repositorys geprüft, nie gegen github.com. Wirkt erst nach Server-Deploy (Lino) und mit eingerichteter GitHub-App.

## Nachtrag 29.11.2026 (spät): Interne Server als Deploy-Ziel (Karte `209CC3F7`, Erwartung f-b51ce706; kein Deploy)

- **Neu:** Server-Administratoren geben interne Hosts/Netze frei (PWA „Einstellungen → Verwaltung → Sicherheit & interne Ziele“, `DEPLOY_PRIVATE_TARGETS`, auch in `deploy/swarm` und `settings.sh`). Nur Administratoren dürfen diese Ziele nutzen, geprüft beim Speichern und vor jeder Verbindung; Loopback, Link-Local, Metadaten und eigene Adressen immer gesperrt. Webhook-Sperrliste unverändert. Regeln: ADR 0039, Nachtrag.
- **Gegenlesen** (security-auditor): geschlossen: Admin-Test konnte intern mit der Konfiguration eines anderen Kontos verbinden (`deploy_targets.saved_by`), GCP-IPv6-Metadaten. Widerlegt: FTP-PASV-Umlenkung (`rclone` ignoriert die Adresse; Prüfung in `scripts/test-deploy-servers.sh`). Offen: FTPS-Rebinding zwischen Prüfung und Verbindung (wie bisher).
- **Commits:** rot `9e9c52d` (11 Tests, 102 Fehlschläge), Umsetzung `45bc464` (Gegenlesen-Tests vorher rot: 12 Tests, 9 Fehlschläge).
- **Prüfungen:** Deploy-Tests 95/95 gegen echte SFTP/FTP/FTPS-Server; `deploy-e2e`, `deploy-upload-e2e` (94 ok), `deploy-pwa-e2e` 4/4; neue Browser-E2E `deploy-private` 6/6 (echte SFTP-Verbindung auf private Adresse) und `settings-hub` gegen lokales Image; vitest 911, `svelte-check` 0 Fehler; `test-settings.sh` 264/0. Volle Swift-Suite: 1251 Tests, 33 übersprungen, 0 Fehler; MariaDB (Deploy und Einstellungen) 111 Tests grün.
- **Bilder** hell/dunkel angesehen: `docs/screenshots/deploy-intern/`.
- **Gemergt:** PR #1, `main` = `98c424e` (Fast-Forward). CI `46316569540`, Docker publish `46316569737`, E2E `46317691053` (`deploy-private` 6/6 gegen das veröffentlichte Image), Pages `46316569517`, Deploy-Branch `46316569589` grün. Brain-Validierung `98c424e` grün: volle Suite auf MariaDB, 1251 Tests, 16 übersprungen. Apple-Repository `474bfe3`.
- **Offen:** Server-Deploy (Lino), danach `intern.brandt-vk.de` freigeben und Ziel anlegen. Swift-App zeigt die Liste nur an. Nebenbefund: `INSTANCE_NAME`, `LIVE_*`, `IDENTITY_*`, `OUTBOUND_TARGET_PROTECTION` stehen in keinem Stack-`environment` (gleiche Fehlerklasse, nicht Teil dieser Karte).

## Nachtrag 29.11.2026 (Vormittag): Webhook-Zeittest unter Last (Karte `1CC1B3A5`, Erwartung f-5eec1463; kein Deploy)

- **Ursache:** `testTenSlowTargetsAreNotServedOneAfterTheOther` verlangte unter 2,0 s Wanduhr; mit gedrosseltem Testprozess 5 von 5 rot (2,01 bis 2,04 s). Kein Produktfehler.
- **Jetzt:** Das Test-Doppel antwortet erst, wenn 8 Zustellungen gleichzeitig unterwegs sind; unter derselben Drosselung 8 von 8 grün, mit nacheinander bedienten Zielen rot. Nur zwei Testdateien geändert.
- **Prüfungen:** `swift test` 1239 Tests, 33 übersprungen, 0 Fehler. Einzelheiten: `docs/belege/1CC1B3A5-webhook-zeittest.md`.
- **CI** auf `ca34caa` grün: CI `46241368098` (2. Anlauf; der 1. scheiterte nach grüner Linux-Suite an `apt-get`, archive.ubuntu.com nicht erreichbar), Docker publish `46241368096`, E2E `46242483348`, Pages `46241368073`. Brain-Validierung grün (1239, 33 übersprungen).

## Nachtrag 29.11.2026 (Nacht): Karten in ein anderes Projekt verschieben (Karte `B48A82D3`, Erwartung f-2bb6148a; kein Deploy)

- **Vorher:** Server konnte den Projektwechsel schon (`PATCH /v1/tasks/{id}`, MCP `update_task`), die PWA nicht. Lücken: Unteraufgaben blieben zurück; eine Karte mit offenem Runner-Auftrag ließ sich verschieben und hing dann fest.
- **Jetzt:** PWA-Kartenmenü „Verschieben nach …“ (nur Ziele mit Bearbeiten), Unteraufgaben ziehen mit (`withSubtasks`), 409 `agent_work_open`, Konflikt und Ablehnung sichtbar. Regeln: `docs/BERECHTIGUNGEN.md`, Abschnitt „Karte in ein anderes Projekt verschieben“; Verträge `openapi.yaml`, `oauth-mcp.yaml` 1.21.0, Handbuch 1.60.0. Keine Migration.
- **Mitgefunden:** Die Projektseite löschte beim Nachladen die Fehlermeldung einer Aktion in der offenen Karte (behoben).
- **Commits:** Server `b55a5f4` (rot: 9 Tests, 19 Fehler), PWA `2293d80` (rot: `task-move.spec.ts` ohne Menüpunkt, `taskMove.test.ts` 2 von 3), Gegenlesen `5e7b63d` (security-auditor: 0 hoch, 2 mittel, 2 niedrig; rot: 2 Tests, 12 Fehler).
- **Prüfungen:** `swift test` 1239 Tests, 33 übersprungen, 0 Fehler; MariaDB (betroffene Suiten) 87 Tests grün; vitest 910; `svelte-check` 0 Fehler; E2E `task-move` 4/4 in Chromium, Firefox, WebKit gegen echtes Backend; 15 weitere Karten-Specs grün (`card-detail` gegen die gebaute PWA, mit Vite-Proxy scheitert lokal nur dessen OAuth-Schritt).
- **Bilder** hell/dunkel, 1280 und 320 px, angesehen: `docs/screenshots/karte-verschieben/`.
- **CI** auf `e87169e` grün: CI `46222280456`, Docker publish `46222280565` (Tag `sha-e87169e`), E2E `46222386388`. Davor rot und behoben: Absturz des Linux-Compilers an neuen Tests (`24fdec1`), Firefox-Wettlauf in `project-groups` (`e87169e`).
- **Offen:** nur Karten (Projektkommentare, Meilensteine, Etikett-Definitionen, Spalten, Filter, Deploy-Ziele bleiben beim Projekt; Projekte selbst verschiebt die Seitenleiste schon); keine Mehrfachauswahl; Apple-Apps (Folgenotiz auf der Karte); niedriger Befund Sperrreihenfolge `decideReview` bei Runner-Reviews gegen Runner-Kommandos (bestand vorher, `WorkflowService.swift`); Server-Deploy (Lino).

## Nachtrag 29.11.2026: Zuständigkeit Teil 2, iOS (Karte `E9300901`, Erwartung f-304ec284; Apple-Repository, kein Server-Code, kein Deploy)

- iOS-Abschnitt von `docs/PLAN-ZUSTAENDIGKEIT-TEIL-2.md` gebaut: „Für mich“ in „Für dich“, Feld „Zuständig“, „Weitergeben“, Push-Tipp öffnet die Karte, Schalter „Zuweisungen“. Gegen lokalen Server `5474554` mit zwei Konten geprüft (hell/dunkel 9/9).
- TestFlight 0.1.1 (30) iOS und macOS (Apple `67ec6a5`), `VALID`, Gruppe intern. Belege: Apple-Repository `docs/STATUS.md`, `docs/TESTFLIGHT.md`.
- Offen: Server-Deploy (Lino; vorher blendet die App die Zuständigkeit aus), Gerätetest, Kommentar-Erwähnung, Review mit Folge.

## Nachtrag 28.11.2026 (Nachmittag): Deploy-Ziele Phase 3 „Upload Test“ (Karte `354ADE12`, ADR 0044) und Absturz beim Beenden (Karte `395200D3`); Erwartung f-5866c672; kein Deploy, kein echter Server

- **Upload (nur Test-Ziele):** Plan → Antrag → Freigabe durch eine Person mit `manage` → Lauf mit verschlüsselter Sicherung und Nachprüfung; Rückweg als eigener Plan. Drift-Sperre gegen den letzten bekannten Stand. MCP `plan_deploy`, `request_deploy`, `get_deploy`, `plan_deploy_rollback` (kein Freigabe-Werkzeug). PWA: je Ziel „Uploads“ (Antrag, Dateien, Sperre mit ausdrücklichem Überschreiben, Ablehnen, Zurücknehmen). Vertrag `deploy.yaml` 1.4.0, `oauth-mcp.yaml` 1.20.0, Handbuch 1.59.0. Migrationen `CreateDeployPlans`, `CreateDeployBlobs` (nur neue Tabellen).
- **Absturz beim Beenden (`395200D3`):** Offene Long-Polls und die HTTP-Verbindungen werden vor den Datenbanken beendet (`DrainRequestsOnShutdown`). Rot `58c4cf8` (zweimal mit der Meldung aus der Karte), grün `57b4f8b`; `scripts/shutdown-e2e.sh` alt 9 ok / 9 Fehler, neu 18/0, in CI.
- **Lücken aus `354ADE12` (GitHub-App):** bestanden beide noch; `settings.sh --secret-file` (und Menü) legt Schlüssel und Client-Secret als Swarm-Secret an, `setup.sh` behält alle `GITHUB_APP_*`-Werte (`d1bc8f9`, `scripts/test-settings.sh` 258/0).
- **Commits Upload:** rot `15a236c`, grün `45b3c33`, E2E und Transport `1a65a8c` (macOS zerlegte Umlaute in rclone-Argumenten: Dateilisten statt Argumente), PWA `90a5f62`.
- **Sicherheits-Gegenlesen** (eigener Prüf-Agent, nur lesend, Diff `d1bc8f9..1a65a8c`): 1 hoch, 5 mittel, 7 niedrig; Fixes `753a987`.

  | Befund | Stand |
  | --- | --- |
  | H1 hoch: „..“ in Unicode-Graphemen versteckt, Schreiben außerhalb des Zwischenordners (nur neuer, nie veröffentlichter Code) | behoben: Segmente nach Bytes, verschmolzene „/“ abgelehnt, zweite Prüfung beim Ablegen |
  | M1 Frist ohne Nachprüfung, zwei Läufe möglich | behoben: Herzschlag, Prüfung unter Sperre vor dem Schreiben, bedingter Abschluss |
  | M2 Inhalte nicht auf Geheimnisse geprüft | behoben: `secret_content`, wird nicht hochgeladen |
  | M3 Rückweg konnte fremde Datei löschen | behoben: löscht nur nachweislich Angelegtes, sonst Sperre |
  | M4 Speicher/DB unbegrenzt | behoben: Limit unter Sperre, 2 Planungen gleichzeitig, 20 alte Pläne |
  | M5 versteckte FTP-Links | behoben: `LIST -a`, fremdes Format sperrt Schreiben. Betraf auch das Lesen aus Phase 2 auf `main` (am echten Server rot belegt) |
  | niedrig: Ablauf ohne Sperre, Reste temporärer Dateien, verwaiste Inhalte, Unicode-Vergleich der Links | behoben |
  | niedrig: gleicher Hash wird bekannter Stand; Fenster zwischen Prüfen und Schreiben; keine Sperre über zwei Ziele mit gleichem Pfad | bewusst offen, ADR 0044 „Entscheidung 4“ und „Restrisiko“ |

- **Nachprüfung der Fixes** (zweiter Prüf-Agent, nur lesend, `753a987` und `90a5f62`): 0 hoch, 0 mittel, 6 niedrig. Behoben: N1 Planzeile vor dem Schreiben gesperrt (ohne eigenen Test, das Rennen braucht zwei MariaDB-Replikate), N2 teilweise (eigener Code `deploy_planning_busy`; zwei sehr langsame Ziele können weiter beide Plätze belegen, ADR „Restrisiko“), N3 Sicherungsgrenze auch beim Rückweg und nur ein geplanter Rückweg je Lauf, N4 Reste langer Dateinamen (rclone kürzt den Namen, am lokalen rclone 1.76 beobachtet), N5 leere FTP-Liste ausdrücklich abgelehnt, N6 PWA gibt nur Beantragtes und eigene Rückwege frei. Rot: 6 Swift-Fehlschläge, 2 vitest; grün: Deploy 76/0, Servertests 7/0, Upload-E2E 94/0, vitest 907/907, `npm run check` 0, Browser-E2E 4/4.
- **Tests:** Swift-Suite SQLite 1226 Tests, 33 übersprungen, 0 Fehler (588 s); MariaDB 12.3 (eigener Container, Filter `Deploy|ShutdownDrain`, mit echten SFTP-/FTPS-Containern) 83 Tests, 0 Fehler; `scripts/deploy-upload-e2e.sh` 94/0 (echte SFTP-/FTPS-Container, REST und MCP), `scripts/deploy-e2e.sh` 108/0; PWA vitest 906/906, `npm run check` 0 Fehler, `scripts/deploy-pwa-e2e.sh` 4/4. Sicherheits-Fixes rot belegt (9 Tests mit 30 Fehlschlägen, FTPS-Servertest 5), PWA rot (vitest 4, Browser-E2E 1).
- **Danach:** volle Swift-Suite SQLite auf `7b61967` 1228 Tests, 33 übersprungen, 0 Fehler (613 s); seither nur Playwright-Specs und Doku geändert.
- **GitHub auf `ab8e2b1` grün:** CI 46162230798, Docker publish 46162230825, E2E 46162365524 (Playwright gegen das veröffentlichte Image). Vorher je ein Fehlschlag von 101 Läufen in drei verschiedenen, vom Deploy unabhängigen Specs (`plan-approval` WebKit, `review-note-multiline`, `costs`); alle drei Tests behoben (`71bfeb0`, `ab8e2b1`; bei `plan-approval` und `costs` Wettlauf erzwungen nachgestellt, bei `review-note-multiline` nicht). Nebenbefund: Die Kostenansicht verwirft Eingaben, die während eines laufenden Speicherns gemacht werden (nicht geändert).
- **Bilder** hell/dunkel, Desktop/Handy, angesehen: `docs/screenshots/deploy-ziele/uploads-*`.
- **Grenzen:** Nur gegen eigene SFTP-/FTPS-Container, nie gegen einen echten Server. Produktion wird abgelehnt (Phase 4). Planen aus der PWA gibt es nicht (Agent oder REST). Kein „Review mit Folge“, kein Auto-Modus, kein Push beim Antrag. Restrisiken in ADR 0044.
- **Nächster Schritt:** Probelauf mit einem echten Test-Server (Lino richtet Ziel ein, nach Deploy durch Lino); danach Antrag als Review mit Folge, dann Phase 4.

## Nachtrag 28.11.2026 (Mittag): GitHub-Anbindung für alle Nutzer – eine Betreiber-App, Installation pro Person (Karte `E51E8B8C`, ADR 0042 Nachtrag; kein Deploy, keine echte App angelegt)

- **Was:** Der Betreiber legt einmal die App „Any account“ an (App-ID, Client-ID/-Secret, privater Schlüssel als Docker-Secret). Jede Person verbindet in der PWA (Einstellungen › GitHub) ihre eigene Installation und ordnet je Projekt ein Repository zu (Deploy-Ziele). Rückweg `/github/setup` und `/github/callback` mit einmaligem `state` (Hash, 10 min, an die Person gebunden, Einmalverbrauch) und Nutzer-OAuth der App: die Installations-ID aus der Adresse gilt nur, wenn GitHub sie für genau diese Person nennt; Nutzer-Token werden nicht gespeichert.
- **Rechte bei jeder Nutzung** (kein Webhook): zuordnende Person nicht gesperrt und weiter `manage` am Projekt; Installation vorhanden und nicht ausgesetzt; Repository weiter ausgewählt, dieselbe Repo-ID, Schreibrecht desselben GitHub-Kontos. Sonst `deploy_github_*` mit klarem Text. Agenten sehen nur IDs. Schranken des Schreibwegs unverändert: nur `server/*`, nur private Repos, keine Pipeline-Dateien, nie main.
- **Übergang:** `GITHUB_APP_INSTALLATION_ID` + `GITHUB_APP_REPOSITORIES` gelten weiter (Quelle „operator“); nennen beide Wege dasselbe Repository, zählt es einmal (Betreiber zuerst).
- **Entschieden (eigene Entscheidungen, mit Begründung im ADR-Nachtrag):** Rechte hängen am GitHub-Konto der zuordnenden Person; Prüfung bei jeder Nutzung statt Webhook; Betreiber-Eintrag zuerst bei Duplikat; Zuordnungen sind für alle mit `edit` am Projekt nutzbar.
- **Betrieb/Doku:** Overlay `deploy/swarm/stack.github.yaml`, `config-extra.tsv`/`config-help.tsv`, `settings.sh`, `stack.env.example`; `docs/GITHUB-APP-EINRICHTUNG.md` neu in Betreiber und Nutzer geteilt; `docs/KONFIGURATION.md`; Vertrag `deploy.yaml` 1.3.0; Handbuch 1.58.0.
- **Commits:** rot `9ed0d4d` (Server, 11 Tests), `af29ccc` (Setup in einem Schritt, GitHub-Ausfall, Duplikat), `bd5ed01` (PWA vitest); grün `6278f6e` (Server-Umsetzung zusammen mit E2E, Fake-GitHub für mehrere Nutzer, CI-Schritt), `33ecd57` (PWA), `31395ef` (Betrieb, Anleitung, ADR, Vertrag, Browser-E2E mit Bildern). Gegenlesen (security-auditor: 0 hoch, 0 mittel, 9 niedrig; Auswertung im ADR-Nachtrag Punkt 7): rot `a5b4e93`, grün `9e1e792`.
- **Tests:** Swift-Suite SQLite auf `9e1e792` 1202 Tests, 33 übersprungen, 0 Fehler (597 s); MariaDB 12.3 (eigener Container, Deploy-/GitHub-Suiten) 63 Tests, 0 Fehler; PWA vitest 902/902, `npm run check` 0 Fehler; `scripts/github-e2e.sh api` (auf `9e1e792` 0 Fehler) (zwei Personen, je eigene Installation, keine sieht oder nutzt die der anderen; Pull Requests über echten SFTP-Server) und Browser-E2E `web/e2e/github-connect.spec.ts` 6/6 (Chromium); `scripts/test-settings.sh` 220/0.
- **GitHub-CI auf `997dc73` (Stand mit allen Commits dieser Karte):** CI (Lauf 46135422064), Docker publish (46135422092) und E2E (46136447823) grün. Hinweis: Ein Commit-Text mit dem Wortlaut „skip ci“ in eckigen Klammern überspringt den ganzen Push, auch wenn er nur zitiert wird.
- **Bilder:** `docs/screenshots/github-pro-nutzer/` (12 PNG, hell/dunkel, Desktop und Handy) angesehen.
- **Grenzen:** Nur gegen nachgestelltes GitHub geprüft (`fake-github-api.py`, `fake-github-hub.py`); das App-Manifest und der echte OAuth-Ablauf sind gegen das echte GitHub ungeprüft. Keine echte App angelegt (Lino/Brain nach Anleitung), kein Deploy.
- **Nächster Schritt:** Echte App „Any account“ nach `docs/GITHUB-APP-EINRICHTUNG.md` anlegen, Secrets in Swarm einspielen, Overlay mitnehmen (Lino); danach Probelauf mit zwei echten Konten.

## Nachtrag 28.11.2026 (Vormittag): Zuständigkeit Teil 2 – PWA und kleine Server-Ergänzungen (Karte `E9300901`, Erwartung f-c250ed51; kein Deploy, iOS offen)

- **PWA:** Feld „Zuständig“ in der Karte und im Entwurf „Aufgabe erstellen“; bei Frage und Review „Für <Name>“ und „Weitergeben“; eine auf jemand anderen benannte Review zeigt „Entscheidet: <Name>“ ohne Entscheidungsknöpfe (außer mit `manage`), in der Sammelentscheidung nicht wählbar. „Für dich › Braucht dich“ mit „Für mich“ (Standard, wenn nicht leer; Quelle `/v1/for-me` plus wartende Pläne eigener Karten) und „Alle“. Namenskürzel an Karten in Liste und Board (ohne Namensrecht ein Personen-Zeichen), Filter „Meine“ im Anzeige-Menü. Navigationszähler und Zeile „Jetzt“ zählen nur Eigenes und nicht Zugewiesenes. Der Schalter „Zuweisungen“ bestand schon.
- **Server (additiv, keine Migration):** `assigneeName` für alle mit Leserecht (nur bei Zugriff und nicht gesperrt; REST, über MCP nur `get_command_center`), `/v1/feed` `concernsMe`/`assigneeID`/`assigneeName` (`concernsMe` nutzt die PWA nur für Pläne), Summary `concerningQuestions/Reviews/Plans`, Mitteilung beim Zuweisen einer Karte (`kind: assignment`, Kategorie `assignments`, Standard aus, nie bei Selbstzuweisung). Verträge `assignments.yaml` 1.1.0, `push.yaml` 1.4.0, `feed.yaml` 1.3.0, `command-center.yaml` 1.12.0, Handbuch 1.57.0, ADR 0043 ergänzt.
- **Entschieden nach Empfehlung im Plan** (Frage `DF09FF47`, von Lino am 28.11. bestätigt: „Beides so lassen“): „Für mich“ nur Zugewiesenes, eine Person je Review; Push an mehrere Zuständige eines Deploy-Ziels erst mit „Review mit Folge“.
- **Commits:** Server rot `292a636`, grün `ddda899`; Gegenlesen (security-auditor: 0 hoch, 1 mittel N+1, 4 niedrig) rot `fe13a30`, grün `b87ec47` (Abfragen je Steuerzentrale 183 → 42). PWA rot `283e0ca`, grün `ea7d8d1` (`1952530`, Bilder `cd419a8`); Gegenlesen (verifier: 0 hoch, 1 mittel, 5 niedrig) rot `1a8b2ac`, grün `6de2263`.
- **Tests:** Volle Suite auf `b87ec47` (letzter Server-Commit): SQLite 1186 Tests, 33 übersprungen, 0 Fehler (604 s); MariaDB 12.3 (eigener Container) 1186 Tests, 16 übersprungen, 0 Fehler (2103 s). PWA `npm run check` 0 Fehler, vitest 894/894. `scripts/assignment-e2e.sh` SQLite 65/65, MariaDB 65/65. Lokale Browser-E2E (Chromium) auf dem Endstand: 64 von 67 Specs grün (ohne `mail`, `server-settings`, `review-variants-demo`, die Sonderaufbauten brauchen). `action-requests`, `card-detail`, `connections` erwarten fest Port 25173 und liefen dort (22/22); davon `card-detail` 15/15, auch Titel/Beschreibung.
- **E2E mit zwei Konten** `web/e2e/assignment.spec.ts` (Eigentum, Bearbeiten, dazu eine Leserin): 18/18 Chromium gegen den neuen Server; dazu now 15/15, for-you 3/3, card-draft 6/6, ui-lists 4/4, menus-and-modes 11/11. Rot belegt gegen das alte Backend (`283e0ca`).
- **Bilder** vorher/nachher, hell/dunkel, Desktop/Handy, angesehen: `docs/screenshots/zustaendigkeit/`.
- GitHub auf `4d63115` grün: CI 46125565403 (Swift 1186 Tests, 33 übersprungen, 0 Fehler; Assignment-E2E 65/65), Docker publish 46125565418, Pages 46125565443, E2E 46126500762 (Playwright gegen das veröffentlichte Image, 100 Läufe OK, mit `assignment`).
- **Grenzen:** „Jetzt“, Überblick und „Alle“ zeigen weiter alles (Plan; „nur meine“ mit Konzept Schritt 4). „Für mich“ nutzt die Kartenkomponenten (Knopf „Freigeben“), „Alle“ die Feed-Karten („Annehmen“). Eine auf andere benannte Review steht nicht im Feed „Für dich“ (bisheriges Verhalten), nur in Karte und Überblick. Pläne erscheinen unter „Für mich“ nur, wenn sie unter den höchstens 10 Feed-Einträgen sind. Filter „Meine“ wird nicht gespeichert. Leserinnen sehen an offenen Fragen weiter Antwortknöpfe und zählen sie mit (schon vorher so). Push nie gegen echtes APNs; Apps kennen `kind: assignment` noch nicht. Zuweisungs-Mitteilung: „einmal je Person und Karte“ gilt 3 Tage (Outbox).
- **Nebenbefund (nicht neu untersucht):** Beim Beenden des Servers mit offenem `/v1/sync/wait` steht `Fluent/FluentProvider.swift:24: Fatal error` im Log (alle E2E-Läufe, letzte Zeile); Karte `395200D3`.
- **Nebenbei (Weckruf Brain 28.11.):** Linos Antwort auf `CE1DAD7D` (GitHub-App nach Phase 2b, möglichst per `settings.sh`) steht auf Karte `354ADE12` samt Lücken: Swarm-Secret für den Schlüssel noch von Hand, `setup.sh` kennt die Werte nicht. Kein Auftrag daraus.
- **Offen:** iOS (Apple-Session, Karte `E9300901` bleibt offen), Kommentar-Erwähnung, Review mit Folge (`x-draft`), Server-Deploy (Lino).
- **Lehre:** Neue Zähler gleich an allen Stellen derselben Zahl prüfen (Zeile „Jetzt“ widersprach der Navigation, erst auf den Bildern gesehen). Server und PWA parallel gegen einen vorab festgelegten Feldvertrag hat getragen.

## Nachtrag 28.11.2026 (05:30): Zuständigkeit Teil 1 – Server, Verträge, MCP (Karte `8B4BAC2E`, Erwartung f-3c2d9f32; keine Oberfläche, kein Deploy)

- **Neu:** Je Karte, offener Frage und Review höchstens eine zuständige Person (`assigneeID`; bei Reviews dasselbe Feld wie `reviewerID`). Zuweisbar nur mit Zugriff aufs Projekt: Karte `read`, Frage `comment`, Review `edit`; sonst 400 `invalid_assignee` (fremd, unbekannt, gesperrt gleich). Zuweisen verlangt `edit`. REST `PUT /v1/{tasks,questions,reviews}/{id}/assignee`, `GET /v1/projects/{id}/assignees`, `GET /v1/for-me`; MCP `list_assignees`, `set_assignee`, `list_for_me`, `assigneeID` bei `ask_question`/`request_review`. Agenten sehen von Personen nur ID, Name, zuweisbare Arten, `isMe`.
- **Regeln (ADR 0043):** Wirkung wird bei jedem Lesen und vor dem Versand berechnet (Entzug, Sperre, Rollenwechsel brauchen kein Aufräumen). Fragen, Reviews, Pläne und Erinnerungen ohne eigene Person folgen der Person der Karte. Push nur an die Zuständige; ohne Zuständigkeit unverändert. Benannte Review: nur diese Person oder `manage` lenkt um, eine Verbindung nur bei eigener Anfrage, erneutes Anfragen behält die Person. Projektwechsel entfernt die Person, wenn sie das Ziel nicht sieht; Wiederholung übernimmt sie; Kontolöschung entfernt alles.
- **Verhaltensänderungen:** Reviewer braucht `edit` statt `read`. Mit `edit` sieht man Namen aller Personen mit Zugriff (vorher nur `manage`). Erinnerungen einer zugewiesenen Karte gehen an deren Person statt an den Ersteller. Alle drei als Entscheidungen im Journal.
- **Entwurf im Vertrag (`x-draft`):** Erwähnung und Zuweisung in Kommentaren, Reviews mit angekündigter Folge (Deploy-Konzept §8.9).
- Migrationen `AddTaskAssignee`, `AddQuestionAndReviewAssignment` (additiv, 3 Indizes). Verträge `assignments.yaml` 1.0.0, `oauth-mcp.yaml` 1.19.0, `command-center.yaml` 1.11.0, `push.yaml` 1.3.0, Handbuch 1.56.0. Code `Sources/TodoKit/Assignments/`, `MCP/MCPAssignmentTools.swift`, `Push/PushWorker.swift`, `Push/PushDelivery.swift`.
- **Tests:** rot `412b936` (24 Tests, 19 rot; grün nur Prüfungen des heutigen Verhaltens), grün `f312400`. Gegenlesen (security-auditor, Sonnet: 0 hoch, 2 mittel, 1 niedrig) rot belegt (`testConnectionCannotLiftTheNamedReviewerOfAForeignRequest`, `testRepeatedReassignmentNotifiesEachPersonOnce`, `testResubmittingAReviewKeepsTheNamedPerson`), grün `ad9c69e`. 36 Zuständigkeitstests.
- Volle Suite auf `ad9c69e`: SQLite 1165 Tests, 33 übersprungen, 0 Fehler; MariaDB 12.3 (eigener Container) 1165 Tests, 16 übersprungen, 0 Fehler. PWA `npm run check` 0 Fehler, vitest 868/868.
- **E2E gegen echten Server** `scripts/assignment-e2e.sh` (in CI): Agent weist per MCP mit echtem OAuth-Token zu, `/v1/for-me` und `list_for_me` liefern es nur dieser Person, Entzug leert es; SQLite 38/38, MariaDB 38/38.
- **Upgrade-Probe MariaDB:** Datenbank mit Image `edge` (`43a96bf`) migriert und befüllt, dann neues Binary: Daten erhalten, neue Spalten leer, alter `reviewer_id` bleibt, 3 Indizes, zweites `migrate` „No new migrations“.
- **Grenzen:** Die benannte Review bindet nur das Entscheiden; Erledigen, Verschieben in ein eigenes Projekt und Zurückziehen/Neuanfragen umgehen sie wie schon vorher (ADR 0043 „Grenzen“). Push gegen echtes APNs nicht geprüft (Testdouble). Karte zuweisen löst keine eigene Mitteilung aus.
- GitHub auf `8b58f1b` grün: CI 46107631275 (inkl. Schritt „Assignment E2E“), Docker publish 46107631279, Pages 46107631307, E2E 46108536807.
- **Teil 2** (PWA/iOS): `docs/PLAN-ZUSTAENDIGKEIT-TEIL-2.md`, Karte `E9300901`.
- **Lehre:** Gegenlesen fand zwei echte Lücken (Agent hebt Bindung ohne Vollmacht auf, Push-Flut), die eigene Tests nicht abdeckten; den ersten vollen Lauf deshalb abgebrochen, statt ihn doppelt laufen zu lassen. Der MariaDB-Gesamtlauf dauert ~28 Minuten: früh starten.

## Nachtrag 28.11.2026 (03:20): Deploy-Ziele Phase 2b – Pull Request über eine GitHub-App (Karte `354ADE12`, Erwartung f-0a71f409; keine App angelegt, kein echter PR, kein Deploy)

- **Neu:** `POST /v1/deploy-targets/{id}/pull-request` (Person, `edit`) und MCP `open_server_changes_pr` (`projects:write`, `edit`) legen die Dateien des Holens als einen Commit in einem **neuen** Branch `server/<ziel>-JJJJ-MM-TT` an und öffnen einen PR gegen den Standard-Branch. Manifest plus `baseCommit` (Commit des Standard-Branches) kommen vom Aufrufer. ADR 0042, `contracts/deploy.yaml` 1.2.0, `oauth-mcp.yaml` 1.18.0, Handbuch 1.55.0. Keine Migration, keine neuen Scopes.
- **Nie main oder andere Branches:** Namen nur `server/` + `a–z0–9-`, geprüft in der Anfrage (400 `deploy_branch_forbidden`, vor jedem Aufruf) und im GitHub-Client; es gibt nur Lesen und Anlegen (kein Verschieben, Löschen, Mergen). Belegter Name: `-2` … `-20`.
- **Konfiguration** nur Umgebung/Docker-Secret (`GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY[_FILE]`, `GITHUB_APP_REPOSITORIES=<Projekt-ID>=owner/repo`); ohne sie `deploy_github_not_configured`, halb konfiguriert `deploy_github_config_invalid` (Warnung nennt nur Variablennamen). Token je Installation und Lauf, auf das eine Repository und `contents`/`pull_requests: write` beschränkt. Schlüssel, JWT und Token nie in Antwort oder Log; GitHub-Fehlertexte werden nicht weitergegeben.
- **Schutz:** Betreiber-Freigabe je Projekt, nur private Repos, keine Pipeline-Dateien, keine Symlinks/Submodule/Konflikte im Repo, `@`, `#1`, `GH-1` entschärft, höchstens 500 Dateien (50 binär) je Lauf.
- **Anleitung für Lino:** `docs/GITHUB-APP-EINRICHTUNG.md` (Rechte, Schlüssel, Installations-ID, Rulesets, CI für `server/**` ohne Secrets, Swarm). Swarm: Overlay `deploy/swarm/stack.github.yaml` (`GITHUB_APP_ENABLED=true`, Secret `todo_github_app_key`), `settings.sh` prüft die Werte.
- Code: `Sources/TodoKit/Deploy/GitHubApp.swift`, `DeployPublish.swift`, `MCP/MCPDeployTools.swift`; `swift-crypto`-Ziel `_CryptoExtras` (RS256).
- **Tests:** rot `d77701d` (`DeployTargetTests` 32, 109 Fehler; E2E bricht bei `pull-request` mit 404 ab), grün `cac5e86`. Gegenlesen (security-auditor, Sonnet, kein Blocker; 1 hoch: CI-Dateien, 2 mittel: öffentliche Repos, fehlende Grenzen) rot `3422092` (36, 14 Fehler), grün `49ce8ee` (36/36). E2E `scripts/deploy-e2e.sh` (natives Backend, SQLite, echte SFTP-/FTPS-Container, `scripts/fake-github-api.py` mit JWT-Prüfung über einem echten Git-Repository): 108 ok, 0 Fehler: geänderte Serverdatei → Branch, genau ein Commit auf `main`, PR; `main`, `feature/*`, `server/../main` abgelehnt ohne Aufruf; alle Refs außerhalb `server/` unverändert; Server nur gelesen. `scripts/test-settings.sh` 217/0, `test-placement.sh` und `test-deploy-branch.sh` grün.
- Volle Suite auf `9d1332f`: `swift test` (SQLite) 1136 Tests, 33 übersprungen, 0 Fehler (520 s); der Lauf auf `348c748` hatte 2 Fehler (Tests erwarteten noch `oauth-mcp.yaml` 1.17.0, behoben `9d1332f`). E2E auf `9d1332f` erneut 108 ok, 0 Fehler.
- GitHub auf `43a96bf` (Code `9d1332f`) grün: CI 46098168595 (Swift 1136 Tests, 33 übersprungen, 0 Fehler), Docker publish 46098168545, Pages 46098168548, Deploy branch 46098168556, E2E 46099313626 (Playwright gegen das veröffentlichte Image). `scripts/deploy-e2e.sh` läuft nicht in GitHub CI (braucht die SFTP-/FTP-Container), nur lokal.
- **Lehre:** Neue Vertragsversion immer in allen Tests suchen (`grep` auf die alte `oauth-mcp`-Version, nicht nur auf die Handbuch-Version): das kostete einen zweiten vollen Testlauf. Gegenlesen mit „fremder Server, fremder Aufrufer“ fand die CI-Datei-Lücke, die die eigenen Tests nicht hatten: beim Schreiben nach außen die Folgen beim Empfänger gleich als Testfall mitdenken.
- **Grenzen:** Nie gegen github.com geprüft (erst mit Linos App möglich). Kein Zusammenfassen mit offenem PR, keine Rate-Begrenzung je Projekt, Beschränkung auf `server/*` liegt im Server (Rulesets als zweite Schranke). MariaDB nicht gelaufen (kein DB-Code).
- **Offen:** Lino legt die App an (Frage `CE1DAD7D`), Server-Deploy (Lino). Phase 2: tägliche Drift-Karte mit Qualifizierung (Manifest serverseitig aus GitHub), GitHub-Konto als Commit-Autor (8.10), PWA-Knopf; danach Phase 3 Hochladen.

## Nachtrag 28.11.2026 (02:00): „Aufgabe erstellen“ öffnet die volle Karte als Entwurf, PWA (Karte `A42C423B`, Erwartung f-d6f857ca; kein Deploy)

- **Neu:** Der Hauptknopf „Aufgabe erstellen“ (Seitenleiste oben links, Testkennung `create-task-open`; am Telefon das „+“ `fab`) öffnet das große Kartenfenster als Entwurf: Titel, Beschreibung (Markdown, Reiter „Vorschau“), Projekt (das offene Projekt vorgewählt, sonst „Eingang“), Spalte (erste echte Spalte vorgewählt, nur bei Projekten mit eigenen Spalten), Priorität, Fälligkeit (Datum, lokale Mitternacht), Etiketten, Anhänge (PNG, JPEG, WebP, PDF; vor dem Anlegen nur gemerkt).
- **Anlegen** speichert die Aufgabe, danach Planung, Etiketten und Dateien (Best Effort, Hinweis bei Teilfehlern); das Fenster bleibt offen und zeigt die gespeicherte Karte mit eigener URL `?card=task:<id>`. Schlägt schon das Anlegen fehl, bleiben alle Eingaben stehen. **Abbrechen**, Esc, „×“ oder Klick auf den Hintergrund verwerfen den Entwurf; vor „Anlegen“ geht keine Anfrage an den Server.
- **Schnell-Anlegen bleibt:** Taste `q` öffnet weiter den Schnell-Dialog, Enter in der Eingabezeile der Liste/Spalte legt direkt an. Kürzelhilfe und Knopf-Tooltip nennen das.
- Code: `web/src/lib/cardDetail.svelte.ts` (`drafting`, `openDraft`, `created`), `web/src/lib/cardDraft.ts` (`createDraftTask`), `web/src/lib/components/card/CardDraft.svelte`, Einbindung in `CardDetailDialog.svelte`, `Sidebar.svelte`, `Workspace.svelte`. Kein Backend, keine Migration. Abgestimmt in `design/ux-konzept/konzept.md` (Ergänzung unter der Klicktabelle).
- **Nicht enthalten:** Zuständigkeit (Karte `8B4BAC2E` gibt es in der PWA noch nicht), iOS (eigener Folgeschritt), Neuanlegen von Etiketten im Entwurf (geht danach in der Karte).
- Tests: E2E `web/e2e/card-draft.spec.ts` (6 Tests: Entwurf hell/dunkel mit Speichern und API-Prüfung, Abbrechen hell/dunkel ohne Rest, Telefon-„+“, Schnell-Anlegen per Enter und `q`). Rot gegen Backend-Image `sha-da4983b` (Knopf öffnet kein Kartenfenster), Schnell-Anlegen-Test schon vorher grün; danach 6/6 grün.
- Bilder hell/dunkel (angesehen): `docs/screenshots/karte-anlegen/` (1 vor Klick, 2 Entwurf offen, 3 nach Anlegen, 4 nach Abbrechen).
- Commits: rot `a3c8c24` (nur der Test; ohne Umsetzung 1 rot, 5 nicht gelaufen), grün `46ede20`. Lokal grün außerdem: `svelte-check` 0 Fehler, vitest 868/868, E2E readability, menus-and-modes, now-redesign, ui-lists, passkey-flow (21).
- GitHub auf `46ede20` grün: CI 46088459386, Docker publish 46088459388, Pages 46088459323, E2E 46088599398 (99 Läufe, `card-draft` 6/6).
- Hinweis: `card-detail.spec.ts` „title and description edit inline“ scheitert lokal am Mac auch auf unverändertem `main` (Strg+Enter speichert dort nicht); auf Linux (CI) grün. Nicht Teil dieser Karte.

## Nachtrag 27.11.2026 (23:40): Deploy-Ziele Phase 2a – Holen von Server-Änderungen (Karte `354ADE12`, Erwartung f-a9d3e135; kein Deploy)

- **Neu:** `POST /v1/deploy-targets/{id}/pull` (Person, `edit`) und MCP `pull_server_changes` liefern die Dateien, die auf dem Server geändert wurden oder nur dort liegen, mit den Zeilenenden des Repos (Manifest-Eintrag `eol`: `lf`, `crlf`, `keep`; Binärdateien unberührt), dazu Branch-Name `server/<ziel>-JJJJ-MM-TT` und eine Commit-Nachricht. ADR 0041, `contracts/deploy.yaml` 1.1.0, `oauth-mcp.yaml` 1.17.0, Handbuch 1.54.0. Keine Migration, keine neuen Scopes.
- **Geheimnisse und Ausschlüsse werden nie geliefert**, nur als `findings` genannt (`secret_name`, `blocked_path`, `secret_content`, `excluded`, `too_large`, `unreadable`, `unverified`). Namen, gesperrte Pfade (`.git`, `.github`) und Ausschlüsse werden nicht einmal heruntergeladen; der Inhalt wird vor der Auslieferung geprüft (`DeploySecretGuard`: private Schlüssel, Token-Formate, Zugangsdaten in URLs, `PDO`/`mysqli_connect`, Zuweisungen von Passwort/Schlüssel/Token in Konfigurationsdateien, `env('X','fallback')`). Heuristik: lieber zu viel zurückhalten; Restrisiko in ADR 0041.
- **Käfig:** SFTP listet und liest keine Symlinks. FTP/FTPS listen sie wie Dateien und folgen ihnen beim Laden; deshalb wird vor jedem Lesen jedes Verzeichnis auf dem Weg per `curl` LIST geprüft (Stapel über eine Verbindung, Link-Namen mit „ -> “ konservativ). Das Image bekommt das Paket `curl` (`DEPLOY_CURL_PATH`). Zugangsdaten nie in Antwort, Log oder Kommandozeile.
- **Budget:** `maxBytes` (REST 4 MB, MCP 256 kB, höchstens 16 MB), `remaining` (höchstens 5000, `remainingTotal`) für den nächsten Aufruf mit `paths`.
- **Branch und Commit entstehen beim Aufrufer.** Der Server hat keinen GitHub-Zugang. `scripts/deploy-pull-apply.py REPO < antwort.json` legt Branch und einen Commit an (sauberer Baum, nur Pfade im Repo, kein `.git`, keine Symlinks, keine von git ignorierten Pfade, Rückbau bei Abbruch, `-2` bei vorhandenem Branch, `--author`, `--base`).
- **Entscheidung Lino (27.11. 23:36, Frage 845A8C49):** GitHub-Zugang des Servers = Schreibzugriff über eine GitHub-App (Branches `server/*` und PRs; kein Schreibrecht auf `main`). Anlegen der App und der Schlüssel macht Lino; nichts gebaut, nichts hinterlegt. Der Schreibweg kommt in Phase 2b (ADR 0041, „Nicht Teil von 2a").
- **Tests:** rot `24731d3` (Swift 25 Tests, 96 Fehler; E2E bricht bei `pull` ab), grün `8b1029c`; Gegenlesen (Verifier, Sonnet, kein Blocker, 3 hohe Befunde am FTP-Link-Check, mittlere im Geheimnis-Schutz und Hilfsskript) rot `cdeaeb9`, grün `2d37d1c`. `DeployTargetTests` 22/22, mit Containern `scripts/test-deploy-servers.sh` 29/29 (echter SFTP, FTPS mit festem Zertifikat, FTP; Käfig bei FTP mit Link auf eine Datei gleicher Länge). E2E `scripts/deploy-e2e.sh` (natives Backend, SQLite, echte Container, REST und MCP mit OAuth-Token): 68 ok, 0 Fehler: Drift kommt mit LF an, `.env`, `.git/config`, `inc/config.php` nur als Befund, in einem lokalen Test-Repo entsteht der Branch mit einem Commit (Autor, Nachricht, nur Drift-Dateien), Server nach test, compare und pull byte-gleich (Namen, Größen, Zeiten, Prüfsummen).
- **Offen für Phase 2:** tägliche Abgleich und Karte „Server-Änderungen <Ziel> <Datum>“ mit Qualifizierung (8.6; braucht den GitHub-Zugang), GitHub-Konto der Person als Commit-Autor (8.10), PWA-Knopf „Holen“ und Diff je Datei, Hochladen (Phase 3). MariaDB nicht gelaufen (keine Migration, kein DB-Code).
- Volle Suite auf `2d37d1c`: `swift test` (SQLite) 1122 Tests, 33 übersprungen, 0 Fehler (472 s); vorher auf `8b1029c` 1118/33/0 (556 s). GitHub auf `da4983b` (Code `2d37d1c`) grün: CI 46077898788, Docker publish 46077898801 (Image mit `curl`), E2E 46079131017 (Playwright gegen das veröffentlichte Image). Pages lief nicht (Pfadfilter, keine Seitenänderung).

## Nachtrag 27.11.2026 (20:00): Deploy-Ziele Phase 1b – PWA-Ziele und Sync-Ansicht nur lesen (Karte `354ADE12`, Erwartung f-118a82fe; kein Deploy)

- PWA: Projektmenü (⋯) → „Deploy-Ziele“ (Dialog, Route `/project/<id>/deploy`). Liste mit Stufe, Protokoll, `benutzer@host:port/pfad`, Host-Schlüssel-Stand; FTP-Ziele tragen das rote Abzeichen „unverschlüsselt“. Anlegen/Bearbeiten/Löschen nur mit `manage` (Formular: Name, Stufe, Protokoll, Host, Port mit Vorgabe je Protokoll, Basispfad, Benutzer, Passwort oder SSH-Schlüssel, FTPS-Zertifikat, Regeln als Zeilen, Zuordnung `repo -> server`, Vorgabe-Ausschlüsse). Bei FTP erscheint eine rote Warnung im Formular.
- Zugangsdaten nur schreibend: Die Felder bleiben beim Bearbeiten leer („Gespeichert …“), nach dem Speichern werden sie geleert. PATCH sendet nur Geändertes; wer Host, Port, Protokoll oder Benutzer ändert, bekommt ohne neues Geheimnis die feste Meldung zu `deploy_credentials_required`. Fehler kommen nur über feste deutsche Texte je Code (`web/src/lib/i18n/de-deploy.ts`), nie über Servertext.
- Host-Schlüssel: „Verbindung testen“ zeigt bei unbestätigtem SFTP Typ und SHA256-Fingerabdruck; „Fingerabdruck bestätigen“ ruft `POST …/host-key` (der Server liest erneut). Danach meldet der Test „Verbindung ok: N Dateien im Basispfad.“
- Sync-Ansicht (nur lesen, Konzept 8.2 ohne Aktionen): Die Person wählt den Repo-Ordner (`webkitdirectory`). Der Browser bildet SHA-256 je Datei (`crypto.subtle`, `.git` und `node_modules` übersprungen, höchstens 50 000), nur Pfad, Größe und Prüfsumme gehen an `POST …/compare`. Ergebnis als Zahlen je Status und Dateibaum entlang der Server-Pfade (Ordner mit Zählern, Filter „Nur Unterschiede“). Keine Knöpfe zum Hochladen, Holen oder Löschen.
- **Entscheidung (Agent):** Das Manifest kommt in 1b aus dem lokalen Ordner im Browser, nicht aus der Repository-Bindung. Das Backend hat noch keinen Git-Zugriff (Konzept 6: Deploy-Key, folgt mit Phase 2/3). Ein Diff je Datei fehlt noch, weil `compare` keine Inhalte liefert.
- Code: `web/src/lib/deploy.ts` (Typen, Formular ↔ Body, Manifest, Baum), `web/src/lib/components/deploy/DeployTargets.svelte`, `DeploySync.svelte`, API-Methoden in `api.ts`. Keine Migration.
- Gegenlesen (Verifier, Sonnet) mit einem Blocker: `POST …/compare` hatte die allgemeine Body-Grenze von 256 kB, also 413 ab etwa 2.000 Dateien (Fehler aus Phase 1a). Rot `fd75ffd` (Swift mit echtem HTTP-Server: 50 000 Einträge, 413; E2E mit 3.000 vendor-Dateien), grün: Route mit 16 MB (`DeployService.swift`), Vertrag `deploy.yaml` 1.0.1. Weitere Befunde behoben: Lesefehler beim Hashen (Datei seit Auswahl geändert) hängt nicht mehr, sondern meldet „Ordner neu wählen“; leerer Ordner und Liste über 16 MB mit festem Text; Baum ohne falsche `tree`-Rollen, eindeutige Schlüssel (Datei und Ordner gleichen Namens), Ordner mit mehr als 50 Dateien starten zugeklappt; Abbrechen leert die Geheimnis-Felder; Port nur n; Wechsel der Anmeldeart oder neue Passphrase nur mit neuem Geheimnis; „Zertifikat entfernen“ für FTPS; E2E prüft die gesendeten Bodies (PATCH nur `name`/`rules`, Manifest ohne `node_modules`) und wartet vor der Prüfung der Bestätigung.
- Tests: E2E `web/e2e/deploy-targets.spec.ts` rot `02b2ea2` (1 Fehler, Menüpunkt fehlt; 2 nicht gelaufen), grün `b855ae7` und nach dem Gegenlesen erneut mit `scripts/deploy-pwa-e2e.sh` (natives Backend, frische SQLite, `DEPLOY_ALLOW_PRIVATE_HOSTS=1`, echte SFTP-/FTPS-Container): 3/3, kein Passwort im Backend-Log. Test 1 legt Ziele an, bearbeitet und löscht sie (echtes Backend), Test 2 simuliert die Serverantworten für Host-Schlüssel und Abgleich, Test 3 läuft gegen den echten SFTP-Server (Fingerabdruck, Test, Abgleich: gleich trotz CRLF, geändert, neu, nur Server; `.env`, `node_modules` und Symlinks fehlen). In GitHub-CI laufen Test 1 und 2, Test 3 wird ohne Container übersprungen. Vitest 868/868 (neu `tests/deploy.test.ts` 8), Swift `DeployTargetTests` 11/11, `npm run check` 0/0, Build ok. Nachbar-Specs gegen frisches Backend: menus-and-modes 11, pipeline-settings 15, project-groups 9 grün.
- Bilder hell/dunkel (angesehen): `docs/screenshots/deploy-ziele/` (Zielliste, Formular mit FTP-Warnung, Sync-Ansicht Desktop und 390 px).
- Grenzen: Nur Chromium geprüft (der Ordner-Upload per `webkitdirectory` geht auch in Firefox/Safari, ist dort aber nicht getestet). Kein Diff je Datei, kein CSS-Regel-Diff. Ohne Bindung an einen Repo-Stand vergleicht die Ansicht genau den gewählten Ordner.
- Volle Suite auf `e0390f0`: `swift test` (SQLite) 1109 Tests, 31 übersprungen, 0 Fehler (514 s). MariaDB nicht lokal gelaufen (Backend-Änderung nur an der Body-Grenze einer Route, keine Migration); Brain-Validierung offen.
- GitHub auf `e0390f0` grün: CI 46054587554 (1109 Tests, 31 übersprungen, 0 Fehler), Docker publish 46054587355, Pages 46054587360, E2E 46056101765 (98 Läufe; `deploy-targets` 2 grün, 1 übersprungen ohne Container).
- Nächster Schritt: Phase 2 (Holen als PR, tägliche Drift-Karte), dafür Git-Zugriff des Servers auf die Repository-Bindung (Manifest serverseitig).

## Nachtrag 27.11.2026 (Abend): Anmeldungen laufen nicht mehr ab (Karte `FFF3C6AB`, Erwartung f-90b0a231; kein Deploy)

- **Befund** `docs/belege/befund-anmeldungen-fff3c6ab.md` (Client-Protokolle, keine Server-Logs): 26.11. 21:35 UTC `invalid_grant`, danach löschte Claude Code die gemeinsame Anmeldung. Am Code belegt: Eine verlorene Rotation widerrief die Verbindung nach 300 s bzw. ab der 6. Wiederholung. Dass genau das am 26.11. passierte, ist wahrscheinlich, nicht bewiesen (offen bleibt `successor_used`; entscheidet die Log-Zeile `oauth.replay_revoked` mit `reason`). PWA/App-Sitzungen endeten fest 30 Tage nach der Anmeldung.
- **ADR 0040:** verbrauchtes Refresh-Token ohne Zeitgrenze, solange kein Nachfolger benutzt wurde, höchstens 50 Wiederholungen; Refresh 90 Tage; PWA/App-Sitzungen gleitend, 90 Tage ohne Nutzung (höchstens ein Schreibzugriff je Tag, Cookie wird mitgeführt, nicht auf `/v1/sync/wait`). Replay-Erkennung und Widerruf von Hand unverändert. Keine Migration, keine Client-Änderung (PWA und App `7f478be` prüfen selbst keinen Ablauf).
- Verträge `oauth-mcp.yaml` 1.16.0, `openapi.yaml` (SessionCookie), Handbuch 1.53.0.
- Tests: rot `d2878d5` (27 Tests, 64 Fehler), grün `e038719` (Filter Anmeldung/OAuth/MCP: 310 Tests, 10 übersprungen, 0 Fehler). Gegenlesen (security-auditor, Sonnet): nichts Kritisches/Hohes; behoben: spätes Cookie der Live-Abfrage und 500 bei gescheiterter Verlängerung (je Test, vorher rot), Doku.
- Volle Suiten auf `e038719`: SQLite 1108 Tests, 31 übersprungen, 0 Fehler (910 s); MariaDB 12.3 (eigener Container, entfernt) 1108, 14 übersprungen, 0 Fehler (3541 s).
- E2E `scripts/session-lifetime-e2e.sh`: alter Stand (Image `sha-1c85aa9`) 11 Fehler, neu SQLite und MariaDB je 0 Fehler.
- Offen: Server-Deploy (Lino, ohne Migration; erst dann wirksam). Passwortwechsel und Passkey-Widerruf beenden keine Sitzungen (alt, durch das Gleiten gewichtiger; eigene Karte vorschlagen). Seltene Rennen bei Kontosperre/Anmeldung (alt).

## Nachtrag 27.11.2026 (15:15): Deploy-Ziele Phase 1a – Ziele, Zugangsdaten, Verbindungstest, Abgleich nur lesen (Karte `354ADE12`, Erwartung f-59a9e0c9; kein Deploy)

- Grundlage: Orchestrator `docs/konzept-deploy-sftp.md` (Abschnitt 8 vor 1–7), Reihenfolge 8.8 Punkt 1. Nicht enthalten (folgt als 1b): PWA-Ziele und Sync-Ansicht; danach Holen, Hochladen.
- **ADR 0039** (`c11501e`): Transport über **rclone** (SFTP, FTP, FTPS explizit/implizit) plus `ssh-keyscan` für den Host-Schlüssel. Belegt im Container: Host-Schlüssel-Pin über known_hosts + `host_key_algorithms`, FTPS-Zertifikat als einziger Vertrauensanker (`--ca-cert`), `skip_links`. Zugangsdaten nur in einer 0600-Konfigurationsdatei im eigenen 0700-Ordner je Lauf (danach gelöscht), Passwort per `rclone obscure -` über stdin; rclone-Ausgaben gehen nie in Antworten/Logs.
- Backend `Sources/TodoKit/Deploy/`: Tabelle `deploy_targets` (Migration `CreateDeployTargets`, additiv; `App migrate --yes` vor `serve`), Protokoll `sftp|ftp|ftps|ftps-implicit`, Host, Port, Basispfad, Host-Schlüssel-Pin, FTPS-Zertifikat, Regeln (Ein-/Ausschlüsse als Globs, Vorgabe-Ausschlüsse, Pfadzuordnung Repo -> Server). Geheimnis AES-256-GCM mit `SETTINGS_ENCRYPTION_KEY`, Zusatzdaten = Ziel-ID + Protokoll/Host/Port/Benutzer (Endpunkt-Bindung).
- REST nur Personen (`requireUser`): `GET/POST /v1/projects/{id}/deploy-targets` (read/manage), `GET/PATCH/DELETE /v1/deploy-targets/{id}`, `POST …/host-key` (Bestätigung, erneut gescannt), `POST …/test`, `POST …/compare` (edit). MCP (Agenten, `projects:read`, Projekt im Grant): `list_deploy_targets` (nur id, name, stage, protocol, hostKeyConfirmed), `test_deploy_target`, `compare_deploy_target` (Manifest path/size/sha256 vom Aufrufer; Status same/new/changed/serverOnly/unverified; CRLF/LF-tolerant bis 2 MB). Kein Werkzeug zum Anlegen/Ändern.
- Verträge: neu `contracts/deploy.yaml` 1.0.0, `oauth-mcp.yaml` 1.15.0, Handbuch 1.52.0. Dockerfile: rclone 1.76.0 (offizielle Release-Datei, SHA-256 je Architektur) und `openssh-client`; Hinweis in `licenses/THIRD-PARTY-NOTICES.md`.
- Private/Loopback-Ziele standardmäßig gesperrt (wie Webhook), `DEPLOY_ALLOW_PRIVATE_HOSTS=1` für Tests/eigenes Netz. Weitere Variablen: `DEPLOY_RCLONE_PATH`, `DEPLOY_SSH_KEYSCAN_PATH`.
- Tests: rot `1666ff2` (DeployTargetTests 8 Tests/56 Fehler, DeployServerTests 5/10), grün `82c750f` (13/13). Echte Server: `scripts/test-deploy-servers.sh` startet `atmoz/sftp` (amd64, auf Apple Silicon emuliert) und das eigene pure-ftpd-TLS-Image `scripts/deploy-test-servers/pure-ftpd` (stilliard/pure-ftpd ist nur amd64 und startet unter Rosetta nicht), füllt beide, setzt `PerSourcePenalties no` (OpenSSH 10 sperrt sonst nach den absichtlich falschen Anmeldungen). Geprüft: Host-Schlüssel bestätigen, falscher Schlüssel = `deploy_host_key_mismatch`, Symlinks im Basispfad (nach außen, auf /etc) weder gelistet noch gelesen, `..` im Basispfad abgelehnt, FTPS mit gepinntem Zertifikat ok, falsches/kein Zertifikat = `deploy_tls_untrusted`, falsches Passwort = `deploy_auth_failed`, kein Geheimnis in Antworten und Logs (Trace-Level), keine Temp-Dateien übrig.
- Gegenlesen (Verifier, Sonnet): kein Blocker, 3 wichtige Befunde (DNS-Rebinding, Endpunkt-Bindung im Wettlauf, FTP-Symlinks), 5 kleine. Rot `01bc04a` (2 Tests, 50 Fehler), grün `034f8d6`: Endpunkt-Bindung des Geheimnisses, SFTP/FTP verbinden zur geprüften Adresse, `null`-Zugangsdaten abgelehnt, `/` als Wurzel, CR im Schlüssel, deterministische Zuordnung, Set. FTP-Symlinks als Grenze in ADR/Vertrag (Schutz = chroot des Servers).
- Volle Suiten auf `5ffbceb`: SQLite (mit laufenden SFTP-/FTPS-Containern) 1095 Tests, 26 übersprungen, 0 Fehler (826 s); MariaDB 12.3 (eigener Container `todo-354-mariadb`, samt Volume entfernt, `--no-parallel`) 1095 Tests, 14 übersprungen (9 wie bisher + 5 Container-Tests), 0 Fehler (2183 s). Ein erster SQLite-Lauf auf `82c750f` war mit 8 Fehlern rot (alte Handbuch-/Vertragsversionen in fünf Tests), behoben in `034f8d6`.
- E2E `scripts/deploy-e2e.sh` (`eeff1e9`, nach der Umsetzung geschrieben, kein eigener roter Lauf): natives Binary, `migrate` zweimal, echte SFTP-/FTPS-Server, REST und MCP mit echtem OAuth-Token; SQLite und MariaDB je 0 Fehler (34 Prüfungen, u. a. Fingerabdruck gleich `ssh-keygen`, Server nach Test/Abgleich unverändert, kein Geheimnis in Antworten, Log und Datenbank, keine Temp-Ordner).
- Linux vorab: Typprüfung von `RcloneDeployTransport.swift` samt Typen mit `swift:6.2-noble` ok, rclone-Stufe des Dockerfiles für amd64 und arm64 gebaut (v1.76.0), `ssh-keyscan` auf `ubuntu:noble` ok. Der volle Linux-Build läuft in CI.
- GitHub auf `1c85aa9` grün: CI 46021112677 (Linux, 1095 Tests, 31 übersprungen, 0 Fehler), Docker publish 46021112729, Pages 46021112548, E2E 46022940609.
- Linux-Smoke mit dem veröffentlichten Image `ghcr.io/magicalwig34653/todo-backend:sha-1c85aa9` (arm64, frische SQLite, eigene SFTP-/FTPS-Container im selben Netz, Nutzer `todo`, rclone 1.76.0): 14 Prüfungen ok (Host-Schlüssel, Verbindungstest, Abgleich, Symlinks, falsches Passwort, keine Temp-Ordner, kein Passwort im Log). amd64-Lauf des Transports nicht geprüft.
- Offen: `settings rotate-key` verschlüsselt Deploy- (wie Webhook-)Geheimnisse noch nicht neu (`docs/KONFIGURATION.md`); keine Ratenbegrenzung für Test/Abgleich; Brain-Validierung; Board-Einträge aus `docs/belege/kartentexte-f-59a9e0c9.md`; Deploy (Lino).
- Brain-Validierung: Der Commit enthält eine Migration, `validiere.py` nimmt also den MariaDB-Befehl; die Suite allein braucht lokal rund 36 Minuten (`testlimit_min` 60).
- Grenzen: FTPS-DNS-Rebinding (Zertifikat braucht den Namen); FTP-Symlinks; Container-Tests nicht in GitHub CI (lokal per Skript, wie MariaDB); `atmoz/sftp` nur amd64.
- Nächster Schritt **1b**: PWA – Ziele anlegen/bearbeiten (inkl. Host-Schlüssel-Bestätigung, FTP-Warnung „unverschlüsselt“) und Sync-Ansicht nur lesen (Dateibaum mit Status), Manifest des Repo-Stands aus dem Browser bzw. über die Repository-Bindung.

## Nachtrag 27.11.2026 (10:15): Telefon T1 Schritt 5 „Antwortlogik Brain (Text)“ (Karte `580E4644`, Erwartung f-3999655d; kein Deploy)

- Umgesetzt (Backend, ADR 0030 Nachtrag Schritt 5, Plan `docs/PLAN-TELEFON-T1.md` Schritt 5 markiert): `POST /v1/runner/voice/jobs/{id}/transcript` (Runner, Geräte-Token, Generation) setzt das Transkript sofort als Text der `voice_in`-Nachricht und liefert `{intent, replyText}`. `BrainResponder` (feste Wortregeln, kein Modell): `status` („wie steht es“, Lage, Überblick, offene Fragen) = Klartext aus Command Center und offenen Fragen, Reviews, laufenden Aufgaben, höchstens 4000 Zeichen; `refused` = Klasse C (löschen, entfernen, übertragen, Freigabe entziehen, deployen) wird per Sprache nie ausgeführt und hat Vorrang vor einer Lage-Frage im selben Satz; `forwarded` = alles andere bleibt für die Brain-Session im Kanal (`list_channel_messages`), Empfangsbestätigung an die Person. Meldet der Runner das Ergebnis ohne Antworttext und ohne Antwortaudio, schreibt der Server dieselbe Antwort als `text`-Nachricht.
- **Entscheidung:** Klasse C erzeugt gar keine Bestätigungsanfrage (Plan: „höchstens eine“). Sprache hat keine Verbindung (`grant`), und ein falsch verstandener Name soll keine Löschung vorbereiten. Begründung und Vorgabe für später im ADR.
- Rot zuerst: `048ab31` (`VoiceBrainReplyTests`, 6 Tests, 30 Fehler: 404 statt Funktion, Wortregeln als Stub). Grün: `a048e80` (6/6). E2E `scripts/voice-brain-e2e.sh` (native Backend, frische SQLite, zwei Konten, simulierter Runner mit echtem Gerätetoken, echte M4A, MCP mit echtem OAuth-Token): 24 ok, kein Transkript und kein Antworttext im Backend-Log.
- Gegenlesen (Verifier, Sonnet): kein Blocker, 3 wichtige Befunde (Wortliste umgehbar; Brain-Session liest abgelehnte Befehle im Kanal; neues Verhalten von `result`). Rot `0dc735c` (16 Fehler), grün `2c205ad`: NFC und unsichtbare Zeichen, mehr Wortlaute, „Status“ nur in kurzen Sätzen, Serverantwort vor der Zeilensperre, Hinweis in `list_channel_messages` und Handbuch 1.51.0 („ein Transkript rechtfertigt nie eine Klasse-C-Aktion“), Test für `result_required`.
- Tests auf `2c205ad`: SQLite voll 1080, 26 übersprungen, 0 Fehler. MariaDB 12.3.3 (eigener Container `todo-t15-mariadb`, Port 24771, samt Volume entfernt; wie `scripts/test-mariadb.sh`, `--no-parallel`, in zwei Teilen wegen der Frist: Klassen 1–79 mit 603, Klassen 80–130 mit 477) zusammen 1080, 9 übersprungen, 0 Fehler. E2E `voice-brain` 25, `voice-jobs` 88, `channel-brain` 46, `voice-attachments` 29 ok.
- GitHub auf `9044b17` grün: CI 45984479852, Docker publish 45984480210, Pages 45984479862, E2E 45986522964.
- Vertrag `contracts/voice.yaml` 1.3.0, Handbuch 1.51.0. Keine Migration, keine neuen MCP-Werkzeuge oder Scopes.
- Grenzen: Wortregeln statt Sprachverständnis (ungewöhnliche Lage-Fragen gehen als `forwarded` an die Brain-Session); die Klasse-C-Sperrliste ist bewusst weit, aber umgehbar (der Server führt aus Sprache ohnehin nichts aus; die Brain-Session muss selbst ablehnen). Ein eigener Zustand „von der Brain-Session beantwortet“ je Nachricht fehlt; erkennbar ist eine offene Anfrage daran, dass nach der `voice_in`-Nachricht nur die Empfangsbestätigung des Servers folgt. Kein Live-Refresh/Push (Schritt 6, App). Schritt 4 (Runner-Repo) und 6 (App) bleiben offen; der Runner muss `/transcript` vor der Sprachausgabe aufrufen.
- Nächster Schritt: Schritt 6 (App) und Schritt 4 (Runner-Sprach-Worker, anderes Repo) als eigene Aufträge.

## Nachtrag 27.11.2026 (09:00): Unsteter MariaDB-Test `ColumnTests.testConcurrentMovesAndColumnCreationAcrossReplicas` (Karte `7619514B`, Erwartung f-4ea38d66; kein Deploy)

- Nicht nachstellbar: 250 von 250 Einzelläufen grün (5 Worker gleichzeitig, eigene MariaDB `todo-flake` Port 24761, unter iPhone-UI-Suite und FB-Validierung), dazu zwei volle MariaDB-Suiten je 1071 Tests, 9 übersprungen, 0 Fehler. InnoDB: 0 Deadlocks, 6516 Sperrwartezeiten, längste 943 ms.
- Code: alle drei Schreibpfade (Verschieben, Spalte anlegen, Aufgabe anlegen) nehmen zuerst die Sharing-Graph-Sperre; keine Lücke für 500 oder doppelte Positionen erkennbar. Kein Fix auf Verdacht.
- Test meldet beim nächsten Rot alle Statuscodes plus Status und Antworttext jeder unerwarteten Antwort (`TestApp.rawReply`); Prüfaussagen unverändert. Nachweis mit vorübergehend falscher Erwartung im Beleg.
- Commit `587906f`; GitHub grün: CI 45961897404, Docker publish 45961897370, Pages 45961897408, E2E 45963280667. Lokal `swift test` (SQLite) 1071, 26 übersprungen, 0 Fehler. Beleg: `docs/belege/7619514B-mariadb-column-flake.md`. Container und Volume `todo-flake` entfernt, keine Worktrees.
- Nächster Schritt: Beim nächsten Rot den Antworttext lesen; 500 mit MySQL 1213/1205 = Produktfrage (Retry), sonst Testfrage.

## Nachtrag 27.11.2026 (04:40): Dependabot @sveltejs/kit, adapter-static, yaml (Karte `9608B355`; kein Deploy)

- web: `@sveltejs/kit` 3.1.0 -> 3.4.1, `@sveltejs/adapter-static` 4.0.0 -> 4.0.1; docs-site: `yaml` 2.8.1 -> 2.9.1. Alerts #1, #2, #4, #5, #6, #7.
- `npm audit` vorher: web 2 (1 hoch, 1 mittel), docs-site 1 (mittel); nachher je 0. check 0/0, vitest 860/860, build ok; docs-site `dist/` bytegleich.
- Playwright Chromium gegen natives Backend (frische SQLite je Spec) mit Kit 3.4.1: passkey-flow 21, live-wait-reload 1, live-refresh 1, now 15, overview-pages 1, costs 9, menus-and-modes 11, card-detail 15 grün. Hinweis: `card-detail` braucht auf anderem Port `E2E_BASE_URL` (ORIGIN steht sonst auf 25173). Der erste Lauf gegen ein frisch gestartetes Vite scheitert auf `main` und auf dem Branch gleich (Vite lädt beim ersten Kompilieren neu), der zweite ist 15/15.
- Commit `a115ec8`, Beleg `docs/belege/9608B355-dependabot-sveltekit.md`.

## Nachtrag 27.11.2026 (04:10): 429 auf `/v1/sync/wait` bei schnellem Seitenwechsel behoben (Karte `A1A4690B`, Erwartung f-0caacb34; kein Deploy)

- Ursache (belegt): Jede volle Seitenladung bricht den laufenden Long-Poll im Browser ab. Vapor meldet dem Handler den Verbindungsabbruch nicht, der Server hielt die Anfrage bis zum Timeout (bis 25 s) als Wartende und zählte sie gegen das Limit 8 je Konto. Die 9. Ladung binnen 25 s bekam 429. Kein Fehler im SPA-Wechsel per `pushState` (Workspace bleibt montiert); betroffen sind Neuladen, volle Navigation und Sichtbarkeitswechsel.
- Fix: optionaler Query-Parameter `client` (8 bis 64 Zeichen `A-Za-z0-9_-`). Je (Konto, client) höchstens eine Wartende, die neuere beendet die ältere sofort (`retryAfter:2`, `changed` je nach Token, neuer Wake `.superseded`). PWA hält den Schlüssel je Tab in `sessionStorage` (`liveClientId` in `web/src/lib/liveRefresh.ts`). Ohne `client` (Apple-App, MCP `wait_for_events`) unverändert. Vertrag `contracts/live-refresh.yaml` 1.1.0, ADR 0022 (Nachtrag mit verworfenen Alternativen).
- Rot: `6347e5d` (Swift, echter HTTP-Server: "expected 0 registered waiters, have 1"), E2E `web/e2e/live-wait-reload.spec.ts` rot gegen natives Backend (12 Ladungen: `[429, 429, 429, 429]`), vitest 4 von 25 rot. Grün: `6f9da77`.
- Tests grün: `swift test` (SQLite) ohne Fehler; vitest 860/860; `npm run check` 0/0; build ok. Playwright Chromium gegen natives Backend, frische SQLite je Spec: live-wait-reload 1/1, live-refresh 1/1, card-live 7 (1 übersprungen), now 15/15, passkey-flow 21/21, overview-pages 1/1. Beleg: `docs/belege/A1A4690B-sync-wait-429.md`.
- CI-Nacharbeit: Der Disconnect-Test nutzte `URLSession`, auf Linux fehlt das ohne FoundationNetworking. Umgestellt auf einen rohen NIO-Client (`69d5e42`). Danach Wettlauf auf Linux: Eine verspätete ältere Anfrage ersetzte die neueste. Jetzt wartet jede Runde auf die Registrierung im Hub (`LiveHub.registrations`, `bca9775`). Ohne Fix ist der Test rot, mit Fix 3x grün.
- E2E-Lauf 45932941121 rot: `mandate-relogin` Firefox („goto interrupted“ durch die noch laufende OAuth-Callback-Weiterleitung, nicht durch diese Änderung). `allow()` wartet jetzt auf die Fehlerseite unter der Callback-URL (`cd0efc3`); lokal Firefox 3x, Chromium, WebKit grün, Laufzeit unverändert.
- Gegenlesen (Verifier, Sonnet): kein Blocker, 1 wichtiger Befund: ersetzte/heruntergefahrene Wartende meldete `changed:false` trotz neuem Token (Änderung konnte verloren gehen; beim Herunterfahren schon vorher). Rot mit 2 Fehlern, danach behoben; zusätzlich Test „gleicher client-Schlüssel anderes Konto ersetzt nichts“. Grenze (mehr als 8 verwaiste Tabs oder blockierter Speicher) im ADR 0022.
- GitHub auf `c0df373` grün: CI 45939914442, Docker publish 45939914526, Pages 45939914448, E2E 45941121925 (97 Läufe OK, darin `live-wait-reload` gegen das veröffentlichte Image). Dependabot-Alerts #1 bis #7 stehen auf `fixed`. Dieser Doku-Nachtrag ist mit `[skip ci]` gepusht.
- Offen: Brain-Validierung, Board-Einträge, Deploy (Lino). Keine laufenden Prozesse oder Worktrees aus diesem Auftrag.
- Todolino-MCP nicht angemeldet: kein `post_progress`/`record_sync`; Kartentexte in `docs/belege/kartentexte-f-0caacb34.md`.

## Nachtrag 27.11.2026 (02:25): Seite „Kosteneffizienz“, Phase 1 und 2 (Karte `71FD73CF`, Erwartung f-3a7cf456; kein Deploy)

- Server: Tabellen `usage_daily` und `usage_settings` (additive Migration `CreateUsage`), `POST /v1/usage` und MCP `report_usage` (idempotent je Konto, Tag, Sitzung, Modell; Scope `tasks:write`; nur Zähler), `GET /v1/usage/summary`, `GET/PUT /v1/usage/settings` (Preise, Schwellen). Höchstens 20 000 Zeilen je Konto. ADR 0038.
- Vertrag für den Sammler (Selbstverbesserung): **`contracts/usage.yaml`**.
- Web: `/costs` mit Urteil, acht bewerteten Kacheln, Diagrammen, Top-Sitzungen, Preisen/Schwellen und Leerzustand. Bilder und Beschreibung: `design/kosteneffizienz/`.
- Commits: Vertrag `1df3880`; Server rot `0998399` (26 Tests, 357 Fehler), grün `8207241`; Web rot `9d26eb2`, grün `bfa1ebc`/`bf1a8a6`; Gegenlesen (kein Blocker, 4 Befunde) rot `9c14f9b`, grün `28cc743`; danach nur Testtechnik in `costs.spec.ts` und Doku.
- Tests (Stand `28cc743`): MariaDB 12.3 (eigener Wegwerf-Container, samt Volume entfernt) volle Suite 1066, 9 übersprungen, 0 Fehler. SQLite 1066, 26 übersprungen, 1 Fehler: `WebhookSecurityReviewTests.testTenSlowTargetsAreNotServedOneAfterTheOther` (Zeitmessung 3,7 s statt < 2 s unter gedrosselter Last; einzeln 3× grün, Webhook-Code unverändert, im MariaDB-Lauf grün). `scripts/usage-e2e.sh` SQLite und MariaDB je 56 ok. web: check 0 Fehler, build ok, vitest 857/857.
- Playwright gegen natives Backend, frische SQLite je Lauf: alle Specs außer mail, server-settings, review-variants-demo (wie CI): 429 bestanden, 3 übersprungen, 1 rot (`costs` WebKit, Netzfehler ließ sich dort nicht per `page.route` erzeugen). Nach Korrektur `costs.spec.ts` 8 Läufe × 9 in Chromium, Firefox, WebKit grün.
- Gepusht `0ea9549` (Code identisch mit `28cc743`, danach nur Test, Bilder, Doku); GitHub grün: CI 45922043703, Docker publish 45922043661, Pages 45922043676, E2E 45923174478.
- Todolino-MCP nicht angemeldet: kein `post_progress`/`record_sync`. Fertige Kartentexte: `design/kosteneffizienz/kartentexte.md`.
- Deploy (Lino): `App migrate --yes` vor `serve`.
- Offen: Sammler `tools/kosten.py` (Orchestrator) samt Abgleich ±10 % mit T3; Preise für Codex/GPT trägt das Konto ein; Haiku-Staffel über 100k nicht abgebildet; Phase 3 (Befunde, `list_cost_findings`), Apple; Nebenbefunde in ADR 0038.

## Nachtrag 26.11.2026 (23:25): UX-Umbau Schritt 1 „Lesbarkeit“ in der PWA (Karte `8B820AA8`; kein Deploy)

- Umgesetzt (nur `web/`): „Für dich“ zeigt Fragen/Reviews/Neuigkeiten als kurze Vorschau ohne Markdown-Zeichen (`previewParts`, Überschrift max. 2 Zeilen, Rest max. 3); Frage im Kartenfenster/Überblick über die sichere Markdown-Teilmenge; Erklärtexte einen Satz, Rest hinter „Mehr erfahren“ (`Explainer.svelte`, alle `PageHeader`-Beschreibungen, Graph, Brain-Vollmacht mit neuem Kurzsatz); Kartenfenster zeigt nur Reiter mit Daten (`visibleTabs`, Deep-Link-Reiter bleibt); Plus-Knopf auf dem Handy in der Kopfzeile, Hilfe dort nur im Kontomenü. Details, Bilder, Klickwege: `design/ux-konzept/schritt-1/README.md`.
- Tests: rot `7141539` (Vitest: Modul fehlte; Playwright `readability.spec.ts`: `need-title` fehlte; Zusatztest Kartenfenster-Markdown vor dem Fix rot). Grün: vitest 823/823, `npm run check` 0 Fehler, build ok; Playwright Chromium alle 59 Specs je mit frischer SQLite gegen natives Backend (ohne mail, server-settings, review-variants-demo wie CI) grün, nach Anpassung von card-tabs, plan-approval, now-redesign, brain-mandate, settings-hub, menus-and-modes an das neue Verhalten.
- Bilder vorher/nachher (hell/dunkel, 1280 × 800 / 390 × 844) unter `design/ux-konzept/schritt-1/`, angesehen. Klickwege neu gemessen: Klickzahlen unverändert, Handy-Karten kürzer.
- Gepusht `381784c`; GitHub grün: CI 45903847940, E2E 45904018992 (95 Läufe), Docker publish 45903847945, Pages 45903848034. (E2E auf `0d2bb78` war rot: enthielt den roten Test `7141539`, dazu einmal `plan-approval:webkit`; auf `381784c` grün.)
- Todolino-MCP in dieser Sitzung nicht angemeldet: kein `post_progress`/`record_sync` möglich. Fertige Kartentexte (auch Beleg für `0E5CCA05`): `design/ux-konzept/schritt-1/kartentexte.md`.
- Nächster Schritt: Schritt 2 „Ein Kartenfenster“ erst nach Auftrag.

## Nachtrag 26.11.2026 (23:10): Icon D im Apple-Repo eingebaut, TestFlight 0.1.1 (25) wartet auf das Upload-Tor (Karte `950D1506`)

- Apple-Repo `origin/main` `7ec1154`: `App/Icon/AppIcon.icon` = unveränderte Kopie von `design/icon/Todo.icon`; iOS, macOS und watchOS binden es ein, alte Petrol-Quellen gelöscht. Prüfung `scripts/check-icon.py` (rot `ec48a48`, grün `9985be3`), `actool` ohne Icon-Warnung, Ersatzbilder für Systeme vor 26 erzeugt.
- Archive 0.1.1 (25) für iOS und macOS liegen mit Nachweis im Orchestrator; Upload erst nach Freigabe durch das Brain. Enthält auch B6D004D4.
- Nicht geprüft: Icon-Composer-Oberfläche (Übergabe Punkt 2), echte Geräte; die Watch-App wird mit dem iOS-Build nicht ausgeliefert. Einzelheiten: Apple `docs/STATUS.md`.
- Nachtrag 23:20: Nach Freigabe durch das Brain hochgeladen; 0.1.1 (25) iOS und macOS `VALID`, interne Gruppe „ich“, „Was testen“ gesetzt (Apple `f95fcbc`, `docs/TESTFLIGHT.md`). Offen: Gerätetest (Lino).
- Hinweis zum Push 23:01: Mit dem Doku-Commit `0d2bb78` ging versehentlich der damals nur lokale Commit `7141539` (rote Tests, Karte `8B820AA8`) mit auf `origin/main`; deshalb CI/E2E auf `0d2bb78` nicht grün, ab `381784c` wieder grün. Kein Force-Push, kein Revert. Vor Pushes aus dem geteilten Checkout `git log origin/main..HEAD` prüfen.

## Nachtrag 26.11.2026 (20:30): UX-Konzept PWA mit Zeitleiste liegt vor (Karte `607DB96E`; nur Konzept, kein Umbau, kein Push)

- Branch `t3/ux-konzept-pwa-zeitleiste` ab `d429788`, alles unter `design/ux-konzept/`: `ist-aufnahme.md` (+ `ist/`), `konzept.md`, `wireframes/` (32 PNGs), `tafel.png`. Nichts unter `Sources/` oder `web/src` geändert.
- Empfehlung: 5 Bereiche, ein Kartenfenster, Seiten zusammenlegen, Zeitleiste mit neuem Feld „Beginn“ (`start_on`) und Lese-Endpunkt; 9 Schritte, geschätzt 25–32 Agententage.
- Prüfung: `node --test design/ux-konzept/check.test.mjs` rot (4 von 5 rot) vor den Wireframes, danach 5/5; `wireframes/render.mjs` (aus `web/`) meldet 0 Überlauf-/Kontrastbefunde. Ist-Aufnahme lokal gegen natives Backend (Binary des Hauptrepos vom 26.11. 18:47), frische SQLite, Chromium.
- Offen: 3 Entscheidungen für Lino (`konzept.md` §8); „nachher“-Klickzahlen nicht gemessen; kein echtes Gerät.
- Nächster Schritt: Review durch Lino (stellt die Hauptsession), dann Schritt 1.

## Nachtrag 26.11.2026 (19:35): Security-Review Projektgruppen abgeschlossen (Karte `0E5CCA05`; kein Deploy)

- Gegenlesen durch frische Instanz (`4a3f2ec`): kein Blocker. Befunde 1–3 behoben (rot `0381873`, grün `2728179`, Merge `da95daf`), 4/5 und Restrisiken in ADR 0037 (Nachtrag). Wichtigster: fremd übertragene Projekte fallen nicht mehr unter „alle außer“/Vollmacht. `connections.yaml` 1.9.0, keine neue Migration.
- GitHub `da95daf` grün: CI 45864380701, E2E 45866091058, Docker publish 45864380657, Pages 45864380580.
- Brain-Validierung `da95daf` (voller MariaDB-Lauf): erster Lauf rot (1 von 1039, `ColumnTests.testConcurrentMovesAndColumnCreationAcrossReplicas`), zweiter Lauf grün (1039, 9 übersprungen, 0 Fehler). Nicht nachgestellt (50 Einzelläufe plus vorlaufende Klassen grün), getesteter Code seit `cf4237e` unverändert, Ursache nicht belegt → Folgekarte.
- Deploy-Stand jetzt `sha-da95daf` statt `sha-4a3f2ec` (Lino).

## Nachtrag 26.11.2026 (18:10): Security-Befunde Projektgruppen behoben (Karte 0E5CCA05; kein Push, kein Deploy)

- Branch `t3/projektgruppen-security-fixes` ab `main` `1d95172`: Review-Tests `c5a56a4` (Cherry-Pick von `5f7df48`), rot `0381873`, grün `2728179`, Bilder/Checkpoint danach. Details und Begründung: ADR 0037 „Nachtrag 26.11.2026“.
- Befund 1: Von einer anderen Person angelegte und übertragene Projekte fallen nicht mehr automatisch unter „alle außer“ (Verbindung und Brain-Vollmacht); Erkennung über `projects.owner_id` (Anlegende), deckt alle Übertragungswege ab. Vorschau und Hinweistexte (PWA, Zustimmungsseite) nennen sie. Bestand: früher übertragene Projekte fallen heraus (enger).
- Befund 2: Einzelentfernen scheitert nie an der Grenze 500 und räumt gelöschte Projekte aus der Ausschlussliste; Speichern prüft gegen `max(500, bisherige Anzahl)`, Vorschau ohne Grenze. Grenze für Tests senkbar (Test 100 s → 0,3 s).
- Befund 3: Teilen-Fenster lädt Verbindungen und Regeln nur von Personen mit Leserecht (`ConnectionService.candidateGrants`).
- Verträge: `connections.yaml` 1.9.0; Agenten-Handbuch unverändert (MCP-Verhalten gleich, Menge höchstens enger).
- Rot: Review-Tests rc 1 (2 Fehler, 101,9 s); mit neuen Tests rc 1 (5 Tests, 8 Fehler). Grün: Filter 5/5; volle `swift test` (SQLite) 1039 Tests, 26 übersprungen, 0 Fehler, rc 0; MariaDB 12.3 (Wegwerf-Container, samt Volume entfernt) `ProjectGroup|Connection|BrainMandate|OAuth|Sharing` 177 Tests, 2 übersprungen, 0 Fehler, rc 0; web: check 0 Fehler, vitest 812/812, build rc 0; Playwright `project-groups` 9/9 in Chromium, Firefox, WebKit (natives Backend, frische SQLite, Produktions-Build); Bilder `vollmacht-alle-ausser` hell/dunkel angesehen.
- Restrisiken (ADR): Kontolöschung der anlegenden Person macht ein übertragenes Projekt zum eigenen; MariaDB 1020 bei gleichzeitigem Löschen schlägt geschlossen fehl.
- Nicht geprüft: CI, Docker/Linux, volle MariaDB-Suite, übrige E2E-Specs, Apple-App.
- Nächster Schritt: Prüfung und Merge durch die Hauptsession; Review/Deploy bei Lino.

## Nachtrag 26.11.2026 (14:35): BEF08998 komplett in `main`, CI grün, Review offen (kein Deploy)

- Projektgruppen (Teil 3) gemergt und gepusht: `4a3f2ec` (Dateistand identisch mit geprüftem Branchstand `d803ff4`: swift 1034 Tests, 26 übersprungen, 0 Fehler; MariaDB gezielt 214/0; vitest 812/812; check/build ok; E2E `project-groups` je 9/9 und `mandate-relogin` je 7/7 in Chromium, Firefox, WebKit).
- GitHub auf `4a3f2ec` grün: CI 45824905814, Docker publish 45824906488, Pages 45824905842, E2E 45826888179 („E2E OK (94 runs)“). Vorher `31835d1` ebenfalls grün.
- Review an Lino: `F402CFD8` (ersetzt `B1662D78`). Empfehlung: Deploy `sha-4a3f2ec` erst nach eigener Sicherheitsprüfung von Teil 3 (nicht beauftragt). Teil 1+2 wurden geprüft, Befunde behoben.
- Offen: Sicherheitsprüfung Teil 3; Restrisiko MariaDB-Bereichssperre auf Gruppenmitgliedern (ADR 0037); ein unsteter WebKit-Lauf in `brain-mandate` (lokal, Ursache nicht belegt); echter Claude-Code-Client; Apple-Karte `80738AEA`; Audit-Lücke Wiederholung/Replay-Widerruf (nur Server-Log).
- Deploy (Lino): `App migrate --yes` vor `serve`, alte und neue Instanz nicht gleichzeitig, Brain-Vollmacht einmal neu erteilen; Rückschritt auf ein altes Image ignoriert Gruppenregeln und Ausschlüsse.

## Nachtrag 26.11.2026 (13:55): Projektgruppen, Teil 3 mit `main` (31835d1) zusammengeführt (Karte BEF08998; kein Push, kein Deploy)

- Branch `t3/projektgruppen-vollmacht-verbindungen`: Umsetzung `28a89b1` bis `78aaa26`; Merge `4b03e8c`; Übernahme mit Regeln `b039742` (rot), `3068b9a` (grün); MariaDB-Sperren (rot, dann `56dd0f0` grün); Bilder `c8c6d26`. Versionen: `connections.yaml` 1.8.0, `oauth-mcp.yaml` 1.13.0, Handbuch 1.49.0.
- Neu: Projektgruppen mit Auswahl „gewählt“ oder „alle meine außer“ für Brain-Vollmacht, Verbindungen und Zustimmungsseite (ADR 0037; Migration `CreateProjectGroups`, additiv, `App migrate --yes` vor `serve`; Rückfall-Vorbehalt in der ADR).
- Übernahme mit Regel: Mit Mandatsregel wird jedes Projekt der alten Vollmacht, das nicht bestätigt wurde, in der neuen Regel ausgeschlossen. Angehakt sind nur ausdrücklich genannte Projekte (`takeover.explicit_project_ids`); wird ein übernommenes Projekt abgehakt, das die Regel auch bringt, wird es ausgeschlossen. Die Seite nennt vor dem Klick, was aus der Vollmacht fällt. 7-Tage-Frist, Standardnamen-Regel und die Protokollzeile ohne gemeinsames Projekt gelten auch mit Regeln (Tests).
- Folge: Gruppen einer Mandatsregel werden nicht in die neue Verbindung vorausgewählt (die Verbindung wird nie von selbst breiter). Wählt die Person sie nicht, fallen deren Projekte aus der Vollmacht. Offen für Lino: stattdessen vorauswählen?
- MariaDB: Die Token-Transaktion wurde durch Teil 3 nicht geändert und löst keine Gruppen auf. Sperrende Abfragen per EXPLAIN und Gegenprobe geprüft: Beim Gruppenändern lief die Vollmacht-Sperre bei ungleicher Verteilung über den ganzen Primärschlüssel (fremde Zeilen gesperrt), behoben. Rest: Die Bereichssperre auf Gruppenmitglieder (Index auf `group_id`) kann wie jede InnoDB-Bereichssperre benachbarte Einfügungen kurz aufhalten; ein Deadlock zwischen Konten ist theoretisch möglich, nicht beobachtet.
- Vorläufig, Lino entscheidet im Review (ADR 0037): von Agenten angelegte Projekte fallen nicht automatisch unter „alle außer“; Teamprojekte zählen nicht als eigene.
- Grün nach dem Merge: `npm run check` 0/0, vitest 812/812, `npm run build` rc 0; Playwright gegen natives Backend mit frischer SQLite: `project-groups` 9/9 und `mandate-relogin` 7/7 in Chromium, Firefox, WebKit.
- Swift auf dem Endstand: volle Suite (SQLite) 1034 Tests, 26 übersprungen, 0 Fehler, rc 0; MariaDB 12.3 (Wegwerf-Container, samt Daten entfernt) `ProjectGroup*|OAuth*|ConnectionTests|BrainMandate*|ConnectionProjectsByMandate|ActionRequest*|Pipeline*|MCPSync*` 214 Tests, 0 Fehler, rc 0.
- Rot belegt: Übernahme mit Regeln 2 Tests/4 Fehler; Browser: `project-groups` gegen die zusammengeführte alte Seite rc 1 (Gruppenmitglied angehakt); MariaDB-Sperrtest rc 1 (Lock wait timeout).
- Nicht geprüft: Docker-Image/Linux, CI, volle MariaDB-Suite, übrige E2E-Specs nach dem Merge, echter MCP-Client, Apple-App (Karte `80738AEA`).
- Nächster Schritt: Prüfung und Merge nach `main` durch die Hauptsession, Review stellt die Hauptsession; Deploy bei Lino.

## Nachtrag 26.11.2026 (13:30): BEF08998 Teil 1, 2 und Review-Korrekturen in `main`, Push; Teil 3 in Arbeit

- Merges `dc842e3` (Teil 1+2) und `af0b174` (Security-Korrekturen). Auf `af0b174`: volle `swift test` (SQLite) 1011 Tests, 24 übersprungen, 0 Fehler; `npm run check` 0/0; vitest 799/799; `npm run build` rc 0.
- Folgearbeit aus dem Review: `oauth.refresh_repeated`/`oauth.replay_revoked` stehen nur im Server-Log (nicht in der Audit-Tabelle); Audit-Zeile einer Übernahme ohne gemeinsames Projekt trägt die alte Verbindung als `projectID`; `isOwnRequest` kennt die Vorgängerkette nicht (restriktiv).
- Deploy (Lino): `App migrate --yes` vor `serve`, alte und neue Instanz nicht gleichzeitig; die am 26.11. widerrufene Brain-Verbindung braucht die Vollmacht einmal neu.
- Nächster Schritt: CI zum Push prüfen; Teil 3 (Projektgruppen) auf `t3/projektgruppen-vollmacht-verbindungen` fertigstellen, zusammenführen, Review an Lino.

## Nachtrag 26.11.2026 (13:15): Security-Review zu BEF08998 behoben (kein Push, kein Deploy)

- Branch `t3/oauth-rotation-security-fixes` ab `dc842e3`: rot `70bf96f`, grün `2d3d895`, `0aab3cd`. Details: ADR 0036, Nachtrag.
- Behoben: Geschwister-Entwertung nur noch zeilenweise per Primärschlüssel plus Index `rotated_from` (vorher Deadlock 1213/1020 zwischen fremden Verbindungen); Übernahme nur 7 Tage ab Widerruf, kein Namenstreffer bei `MCP Client`/leer; Vollmacht folgt der bestätigten Projektauswahl, Zustimmungstext vollständig; Log `oauth.refresh_repeated`/`oauth.replay_revoked`, Audit auch ohne gemeinsames Projekt, höchstens 5 Wiederholungen.
- Migration neu: `AddOAuthRotatedFromIndex` (idempotent). Altstand `cf4237e` (echtes Image) → neu auf MariaDB 12.3: Spalten und Index vorhanden. Handbuch 1.48.0, `oauth-mcp.yaml` 1.12.0, `connections.yaml` 1.7.0.
- Rot: SQLite 7 Tests mit 30 Fehlern; MariaDB Nebenläufigkeit 500er. Grün: volle `swift test` (SQLite) 1011 Tests, 24 übersprungen, 8 Fehler allein aus veralteten Versionserwartungen in 5 Tests; nach Anpassung diese gezielt plus `ChatThreadTests` 8 Tests, 0 Fehler (volle Suite nicht wiederholt); MariaDB `OAuth|BrainMandate|Connection|MariaDB|Migration` 151 Tests, 1 übersprungen, 0 Fehler, nach `0aab3cd` gezielt 23/0; `npm run check` 0/0, vitest 799/799, build rc 0; Playwright `mandate-relogin` 7/7 Chromium, Firefox, WebKit; Bilder neu (5 angesehen).
- Nicht geprüft: volle MariaDB-Suite, Docker-Image/Linux, SQLite-Upgrade mit altem Image, Apple-App, echter MCP-Client.
- Nächster Schritt: Hauptsession prüft und führt zusammen (Konfliktstelle Projektgruppen: `OAuthTakeover`), Deploy ohne Überlappung alter und neuer Instanzen.

## Nachtrag 26.11.2026 (08:30): Neuanmeldung ohne erneute Projektauswahl, Teil 1 und 2 (Karte BEF08998; kein Push, kein Deploy)

- Branch `t3/oauth-replay-vollmacht-reauth`: Teil 1 `90f3d00` (rot), `a3e7941` (grün); Teil 2 `36482d7`, `1277d22` (rot), `6438a98` (grün), `be7f09d` (E2E und Bilder). Teil 3 (Projektgruppen) nicht begonnen.
- Ursache (lokale MCP-Logs `todolino-brain`, 26.11. UTC): 06:44:13 `Token persist failed: storage write failed` nach erfolgreicher Rotation, 06:45:07 altes Refresh-Token erneut → `invalid_grant`; der Server widerrief die ganze Verbindung. Das Setzen der Vollmacht hat nichts ausgelöst. Offen: warum das Speichern scheiterte; Server-Logs nicht eingesehen.
- Neu (ADR 0036): 300 s Nachlauffenster für das zuletzt rotierte Refresh-Token (nur solange kein Nachfolger benutzt wurde, sonst weiter Gesamtwiderruf); Widerrufsgrund `revoked_reason`; die Zustimmungsseite bietet Übernahme von Projekten und Vollmacht an (`takeover_grant_id`); PWA-Hinweise; eigene Anfragen der Vorgänger bleiben gesperrt. `oauth-mcp.yaml` 1.11.0, `connections.yaml` 1.6.0, Handbuch 1.47.0.
- Migrationen `AddOAuthReuseAndRevocation`, `AddOAuthGrantLineage` (additiv; `App migrate --yes` vor `serve`). Altbestand: schon widerrufene Verbindungen (auch die Brain-Verbindung vom 26.11.) haben keine Ursache und werden nie angeboten; dort Vollmacht einmal neu erteilen.
- Rot: `OAuthRefreshReuseTests` 9/9 mit Fehlern (Kern: 400 statt 200), MariaDB-Nebenläufigkeit 5 Fehler; `OAuthTakeoverTests` 16 Tests, 13 rot; vitest `mandateTakeover` 5 von 6 rot. Die E2E-Spec entstand nach der Umsetzung (kein Rotlauf).
- Grün: volle `swift test` (SQLite) 1003 Tests, 23 übersprungen, 0 Fehler (danach nur Namenssortierung auf der Zustimmungsseite, gezielt 35 Tests, 1 übersprungen, 0 Fehler); MariaDB 12.3 (eigener Wegwerf-Container, beendet) `OAuth*|ConnectionTests|BrainMandate|ConnectionProjectsByMandate|PipelineTests` 123 Tests, 0 Fehler; `npm run check` 0/0, vitest 792/792, `npm run build` rc 0; Playwright gegen natives Backend mit frischer SQLite: `mandate-relogin` 7/7 in Chromium, Firefox, WebKit, Nachbarn `brain-mandate` 10/10, `oauth-consent` 8/8 (Chromium, WebKit), `connections` 5/5.
- Bilder hell/dunkel Desktop/mobil: `docs/screenshots/vollmacht-neuanmeldung/` (Stichprobe angesehen).
- Nicht geprüft: Docker-Image/Linux, volle MariaDB-Suite, echter Claude-Code-Client gegen den neuen Stand, Apple-App.
- Nächster Schritt: Prüfung/Merge durch die Hauptsession (CI, E2E), Review stellt die Hauptsession; Deploy bei Lino; danach Teil 3 (Projektgruppen, Anknüpfpunkt `OAuthTakeover.find`/`handOver`).

## Nachtrag 26.11.2026 (08:05): Icon D „Bausteine“ fertig und in der PWA eingebaut (Karte 75EAE344; Apple-Einbau und Deploy offen)

- Lino hat D per Kommentar am 26.11. 07:46 gewählt („Wenn keine neuen Ideen dazu kommen dann D“). Branch `t3/icon-entwurf-d-bausteine`: `945e26a` (Prüfungen, rot), `cedf26a` (grün). Kein Push, kein Deploy, Apple-Repo unverändert.
- Blöcke 200 statt 180 px, `maskable` mit Motivradius 38 %, eigenes 16er-Pixel-Favicon (4-px-Blöcke, 1-px-Lücken). Quelle: `design/icon/` samt `Todo.icon`; alte Petrol-Dateien entfernt. Tafel: `design/icon/tafel-d-final.png`.
- PWA: `web/static` neu aus `web/scripts/build-icons.mjs`; Icon-URLs mit `?v=2`; Favicon-SVG nicht mehr im Manifest; Svelte-Logo (`web/src/lib/assets/favicon.svg`, im Layout verlinkt) entfernt.
- Rot: `npx vitest run tests/icons.test.ts` rc 1 (7 von 10 rot); `scripts/e2e-ci.sh <Image mit altem Web-Build> app-icons:chromium,firefox,webkit` rc 1 (je 5/5 rot).
- Grün: `npm run check` 0 Fehler/0 Warnungen; `npx vitest run` 792/792; `npm run build` rc 0; `e2e-ci.sh … app-icons:chromium,firefox,webkit icons:chromium` rc 0 (15/15 und 3/3); Archivtest `node --test design/icon/entwuerfe-2026-11/check.test.mjs` 25/25.
- E2E-Image lokal: Backend `sha-9f0ca19` (Backend-Quellen hier unverändert) mit diesem Web-Build. Nach dem roten Lauf wurde nur die Dunkel-Prüfung umgestellt (sichtbares `<img>` statt losgelöstes `Image()`, das in Firefox/WebKit das Schema nicht kennt).
- Apple-Ansichten mit `ictool` 27.2 aus `Todo.icon` (Default, Dark, ClearDark, ClearLight, TintedDark, TintedLight, macOS, watchOS) in `design/icon/png/`: Quelle zum Bug `950D1506` damit behoben, im Apple-Repo erst nach Einbau (`design/icon/UEBERGABE-APPLE.md`; `Todo-watchOS` hat noch gar kein Icon).
- Nicht geprüft: `actool`-Build, Icon-Composer-Oberfläche, echte Geräte, Symbolwechsel an installierter PWA, echte Browser-Tabs, MariaDB (keine Backendänderung).
- Außerdem: Review `DD3CC99D` zu `B0CF5F73` wurde am 25.11. angenommen.

## Nachtrag 26.11.2026: Vier neue App-Icon-Entwürfe liegen vor (Karte 75EAE344; Wahl offen, nichts eingebaut)

- Branch `t3/app-icon-entwuerfe`, `18f7251` (Tests rot), `55f46b0` (Entwürfe, grün). Kein Push, kein Deploy; `design/icon/Todo.icon`, `web/static` und Apple-Repo unverändert.
- `design/icon/entwuerfe-2026-11/`: A Nest, B Schwung, C Duett, D Bausteine; je `.icon`, Ebenen-SVG, PWA-Dateien, `tafel.png`, dazu `uebersicht.png`. Empfehlung C; Stärken, Schwächen und Einbau-Schritte in der `README.md` dort.
- Rot: `node --test design/icon/entwuerfe-2026-11/check.test.mjs` rc 1 (0/25). Grün: derselbe Befehl rc 0 (25/25) nach `node design/icon/entwuerfe-2026-11/render.mjs`.
- Apple-Ansichten mit `ictool` 27.2 (iOS Default/Dark/ClearDark/TintedDark, macOS, watchOS). Nicht geprüft: Icon-Composer-Oberfläche, Xcode-Build, Geräte, Favicon-Dunkelmodus im Browser, Markenrecherche.
- Befund am heutigen Icon (`design/icon/Todo.icon`, Apple `App/Icon/AppIcon.icon`): im `ictool`-Rendering (iOS hell und dunkel) liegt die hintere Karte vorn, der Haken ist verdeckt, die eigenen Dunkel-Farben greifen nicht. Nicht geändert; `actool`-Build nicht geprüft.
- Nächster Schritt: Hauptsession stellt das Review; Lino wählt A bis D; danach Einbau in Apple und PWA.

## Nachtrag 25.11.2026 (21:46): Leitstand auf `main`, CI grün, Review angefragt (Karte B0CF5F73)

- `main` und `origin/main`: Code `5e1b738` (Fast-Forward, Worktree entfernt, Branch bleibt). Davor auf `main` wiederholt: `npm run check` 0 Fehler, vitest 786/786, `npm run build` rc 0.
- Auf `5e1b738` grün: CI 45694267959, Docker publish 45694267956 (Image `sha-5e1b738`), Pages 45694268058, E2E 45694536986 („E2E OK (85 runs)“; `now-redesign` und `overview-pages` in Chromium, Firefox, WebKit). Damit sind die unten als offen genannten CI-Prüfungen erledigt.
- Review `DD3CC99D` mit Vorher-/Nachher-Bildern offen. Deploy `sha-5e1b738` (nur Image, keine Migration) bleibt bei Lino.

## Nachtrag 25.11.2026 (21:20): Seite „Jetzt“ als Leitstand neu gestaltet (Karte B0CF5F73; nur PWA; kein Push, kein Deploy)

- Anlass: Review von Lino („Die Jetzt-Seite vielleicht noch ansprechender designen“). Branch `t3/now-seite-leitstand-redesign`. Kein Backend-, Vertrags- oder Apple-Eingriff, keine neue Abhängigkeit, keine Migration.
- Entscheidung „Leitstand“: vier Zahlen-Kacheln mit Sprung zum Abschnitt; „Läuft gerade“ als Karten-Raster; „Wartet auf dich“ als eine Liste (zuerst 5, Vorschau ohne Markdown); Projekte mit Block standardmäßig zu (gespeicherte Wahl gilt weiter, alter Server: aktive offen); Builds je `buildID` und Plattform gruppiert; Ereignisse zuerst 5. Aufbau und Verhalten: `docs/PWA-JETZT.md`. `NowView.svelte` ist in `web/src/lib/components/now/` zerlegt.
- Commits: `33e6617` (Seed-Daten, Vorher-Bilder), `45145c0` (rot), `a7a436a` (Umsetzung), `775f5b1` (Textabstände, Bilder, WebKit).
- Rot (vor der Umsetzung): `npx vitest run tests/now-redesign.test.ts` rc 1 (Funktionen fehlten, 0 Tests liefen); Chromium `now-redesign` rc 1 (0 statt 4 Kacheln), `overview-pages` rc 1 (Build-Zeilen), `now` rc 1 (Projekt offen statt zu). Die Specs laufen seriell, belegt ist je nur der erste Fehler.
- Grün: `npm run check` 0 Fehler; `npx vitest run` 786/786 (60 Dateien); `npm run build` rc 0. Playwright gegen frisches SQLite-Backend mit Produktions-Build (`WEB_ROOT`): `now-redesign` 14 bestanden + 1 übersprungen (Bilder) je Chromium, Firefox, WebKit; `overview-pages` 1/1 je Browser; `now` 15/15, `build-status` 3/3, `for-you` 3/3 (Chromium). `now-redesign` steht in `scripts/e2e-ci.sh` (drei Browser).
- Tests nach dem Rot-Commit geändert: Fokus in `now-redesign.spec.ts` auf die Schaltfläche statt auf das Listenelement (Testfehler); `serviceWorkers: 'block'` (WebKit wendet sonst `page.route` nicht an); zwei Prüfungen zu Textabständen nachträglich ergänzt (Fehler in den Bildern gesehen, kein eigener Rot-Lauf). Alte Erwartungen angepasst, keine gestrichen: Projektzeilen zu statt offen (`now.spec.ts`), 7 gruppierte Build-Zeilen mit Dateizahl statt 15 (`overview-pages.spec.ts`), Projekt vor der Build-Prüfung öffnen (`build-status.spec.ts`).
- Bilder (gleiche Seed-Daten): `docs/screenshots/now-redesign/` (`vorher-*`, `nachher-*`, `nachher-offen-*`, 320 px); `docs/screenshots/jetzt/` neu aufgenommen.
- Nicht geprüft: CI auf Linux und `e2e-ci.sh` mit Docker-Image; übrige E2E-Specs und `swift test` (kein Backend-Code geändert; Backend-Binary aus dem Hauptcheckout, Stand 25.11. 15:40); automatische Kontrastmessung, Screenreader, echtes Telefon; Last mit 100 Einträgen je Liste.
- Offen: Der Server liefert je Projekt höchstens 5 Build-Dateien, die Dateizahl ist deshalb eine Untergrenze (Hinweis auf der Seite); Fragen/Reviews in den Projektabschnitten kürzt der Server bei 200 Zeichen ohne „…“.
- Nächster Schritt: Hauptsession prüft, führt nach `main` zusammen, pusht, prüft die CI und stellt das Review. Deploy bleibt bei Lino.

## Nachtrag 25.11.2026 (16:05): /now zeigte „500 Internal Error“ (Karte B0CF5F73, Auftrag f-078d4123; PWA und additiv Backend; kein Deploy)

- Ursache: kein Serverfehler (`GET /v1/overview/now` antwortet 200), sondern ein Absturz im Browser. `NowView.svelte` nutzte `buildID` als Schlüssel der Build-Liste; mehrere Screenshots eines Builds teilen die `buildID`. Svelte wirft dann `each_key_duplicate` (auch im Production-Build) und SvelteKit zeigt seine Seite „500 Internal Error“. Live-Daten (Abruf per MCP 25.11.): 7 Projekte mit wiederholter `buildID`. Der Schlüssel stammt vom 18.11. (`b3836ae`), nicht aus Pipeline Stufe 2/3; der Fehler hängt an den Daten.
- Fix: `projects[].builds[].id` (Id des Artefakts, additiv; `contracts/session-status.yaml` 1.5.0, Handbuch 1.46.0), Helfer `web/src/lib/keys.ts` (`uniqueKeys`, auch für alte Server ohne `id`); weitere wiederholbare Listenschlüssel behoben in `NowView` (Läuft, Ohne Lebenszeichen, Sitzungen), `QuickAdd`, `TaskPlanning` (Erinnerungen), `ProjectBoard` (Etiketten), `OptionButtons` und der Zustimmungsseite. Keine Migration.
- Tests rot: E2E `94693aa` (`overview-pages.spec.ts`, Chromium rc 1, „each_key_duplicate“/„500 Internal Error“ nur auf `/now`), REST `dad3732` (`swift test --filter OverviewNowDataTests`, rc 1), vitest `5680fe5` (`tests/keys.test.ts`, rc 1). Der REST-Test belegt nicht den Absturz (der Server lief fehlerfrei), sondern das fehlende eindeutige Feld; den Absturz belegt das E2E.
- Tests grün: `swift test` (SQLite) 974 Tests, 21 übersprungen, 0 Fehler (auf `a3799be`); `OverviewNowDataTests` auch gegen MariaDB (laut Worker); `npm run check` 0 Fehler, `npm test` 772/772, `npm run build` rc 0; `overview-pages.spec.ts` in Chromium, Firefox, WebKit (laut Worker). Bilder hell/dunkel 1280 und 390: `docs/screenshots/now-500/`.
- Testlücke, warum CI/E2E es nicht fanden: Jede Spec legt wenige, eindeutige Testdaten an (`build-status.spec.ts` zählt `build-0`, `build-1` hoch; nie zwei Screenshots eines Builds); REST-Tests prüfen nur JSON und rendern nichts; keine Spec verlangte „keine pageerror/5xx/Fehlerseite“ über alle Übersichtsseiten. Neu: `web/e2e/overview-pages.spec.ts` (in der CI-Liste) lädt `/now`, Überblick, Für dich, Aktivität, Projektseite, Aufgabenbaum, Kartendetail und Agenten mit realistischer, wiederholender Datenlage und verlangt genau das. Auf den anderen Seiten fiel mit diesen Daten nichts aus.
- Offen: Apple-App nutzt `buildID` als Listen-ID (Karte `21A79A08`); 429 auf `/v1/sync/wait` bei schnellem Seitenwechsel (Karte `A1A4690B`).
- Nächster Schritt: Deploy durch Lino (nur neues Image, keine neue Migration).

## Nachtrag 25.11.2026 (13:55): Pipeline Stufe 3, Ausführung über den Runner (Karte F5DD1C00; Backend, MCP, Runner, PWA; kein Deploy)

- Ziel und Umfang: Die Pipeline läuft über den Mac-Runner: Planer → Freigabe → Entwickler (setzt die Planer-Session fort) → Validierung als lokaler Befehl ohne Agent → Tester → Review → eigene Freigabe; Wiederholen nur des fehlgeschlagenen Schritts bis `maxFixRounds`; Kontingent-Bremse im Runner. Vertrag: `docs/PLAN-PIPELINE-STUFE-3.md` (mit „Klarstellung Backend“). Rein additiv: alte Clients und alte Runner laufen unverändert (ohne `?pipeline=1` sieht ein Runner keine Pipeline-Aufträge).
- Stand davor (`336c0a6`): Stufe 1/2 speicherten nur Status und Einstellungen, nichts startete. Lücken: Schrittausführung, Planer-Session fortsetzen, Validierung ohne Agent, Wiederholen mit Lauf, Kontingent-Bremse, Laufstatus in der PWA.
- Backend/MCP: Migration `CreatePipelineExecution` (Tabelle `task_pipeline_executions`, Spalten an `agent_jobs`/`runner_devices`; vor `serve` `App migrate --yes`); REST `POST /v1/tasks/{id}/pipeline/execution` (+ `/continue`, `/stop`), `GET .../pipeline` mit `execution`; Runner-API `?pipeline=1`, `hold`, `submit` mit `outcome`/`plan`; MCP `start_pipeline_execution`; Audit `execution_*` und Aktivität `pipeline.execution`. Verträge `pipeline.yaml` 1.2.0, `agents.yaml` 1.3.0, `oauth-mcp.yaml` 1.10.0, Handbuch 1.45.0.
- Rechte: Start, Fortsetzen und Stoppen nur mit dem Startrecht (Eigentümer); Bearbeitungsrecht reiht nie etwas ein, die Ausführung pausiert dann (`plan_needs_owner`, `task_changed`, `continue_required`). Keine automatische Wiederholung.
- Runner (Apple-Repo, `todo-apple` main `7f478be`): `todo-runner validation`/`budget` (Befehle nur lokal, argv ohne Shell, Ausgabe nur lokal 0600, an die Karte gehen Exit-Code und Dauer), Rollen mit Werkzeugen, `--model`/`--effort` mit Wertprüfung, Bremse sperrt bei Ampel rot, `allowed:false`, Fehler oder Zeitüberschreitung (fail closed), Validierung läuft trotzdem. `docs/RUNNER.md`.
- PWA: Pipeline-Tab, Abschnitt „Ausführung“ (Start, Status je Schritt mit Fortschritt und Bremse, Fortsetzen, Stoppen, Wiederholen); Bilder hell/dunkel, 1280 und 390: `docs/screenshots/pipeline-stufe-3/` (6 Zustände).
- Tests rot: Backend `c30ad33` (Tests mit Stub, Verhalten rot), PWA `ba2988c` (`npx vitest run tests/pipelineExecution.test.ts` rc 1), Runner Apple `e563827` (`swift test` rc 1, 96 Issues).
- Tests grün (Hauptcheckout, zusammengeführt `356bd37`): `swift test` (SQLite) 973 Tests, 21 übersprungen, 0 Fehler; `scripts/pipeline-e2e.sh` all checks passed (REST, MCP mit OAuth, Python spielt den Runner); `scripts/pipeline-runner-e2e.sh` (echter `todo-runner`, Fake-claude, echtes Backend; nur Mac) all checks passed; Runner `swift test` 120 Tests 0 Fehler; `npm run check` 0, `npm test` 767/767, `npm run build` rc 0. Browser-E2E `web/e2e/pipeline-execution.spec.ts` (in der CI-Liste, Chromium/Firefox/WebKit) läuft in `e2e.yml`. MariaDB: Pipeline-Tests (18 und 37) 0 Fehler laut Worker.
- Offen/Grenzen: Apple-App zeigt die Ausführung noch nicht (Folgekarte); „Änderungen“ am Schluss-Review setzt keine Schritte zurück; die Runner-E2E läuft nur auf dem Mac (Runner ist macOS-only); kein echter `claude`-Lauf (Fake-claude), echte Läufe und Kontingent-Skript erst nach Einrichtung durch Lino.
- Nächster Schritt: Deploy durch Lino (Migration vor `serve`), Runner neu bauen und `todo-runner validation`/`budget` einrichten.

## Nachtrag 25.11.2026 (11:30): Pipeline Stufe 2, Einstellungen je Projekt, Fix-Runden, Benachrichtigung (Karte B926E7D8; Backend, MCP, PWA; kein Deploy)

- Ziel und Umfang: Folge von Stufe 1. Nur Status und Einstellungen, keine Ausführung (Runner = Stufe 3, Karte F5DD1C00). Vertrag und Entscheidungen: `docs/PLAN-PIPELINE-STUFE-2.md` (mit „Klarstellung Backend“), ADR 0032 Nachtrag. Rein additiv, alte Clients und Aufrufe ohne neue Felder laufen unverändert.
- Backend/MCP: `Sources/TodoKit/Pipeline/PipelineSettings.swift`, Migrationen `CreateProjectPipelineSettings` (Einstellungen + Audit-Tabelle `project_pipeline_settings_events`) und `AddPlanVersionToPipelineSteps` (additiv; vor `serve` `App migrate --yes`). REST `GET/PATCH /v1/projects/{id}/pipeline-settings` (Lesen Leserecht, Schreiben `manage`, `revision`), `POST /v1/tasks/{id}/pipeline/steps/{step}/retry`; MCP `get_pipeline_settings`, `update_pipeline_settings` (Verbindungen nur mit Brain-Vollmacht und Zitat, Protokoll in `brain_connection_audits`), `retry_pipeline_step`, `set_pipeline_step` und `get_task_pipeline` erweitert. Schritte je Projekt an/aus (Planer aus = kein Plan-Gate, Freigabe aus = Plan sofort freigegeben von `system`, Arbeitsschritte aus = `step_disabled`), Modell/Effort je Rolle (planner, developer, tester, reviewer), `maxFixRounds` 0 bis 10 (gezählt je Planversion über `step_retried`), `set_pipeline_step` mit optionaler `planVersion` (`plan_changed`).
- Benachrichtigung bei wartender Freigabe: Feed `needsYou` kind `plan` mit Aktionen, Command Center `planWaiting`/`summary.plansWaiting`, `plan.*` in Updates und Feed-Posts, Push-Trigger `plan` (Kategorie `TODO_PLAN`, Einstellung `agent_reviews`, Nachprüfung vor dem Senden).
- Verträge/Handbuch: `pipeline.yaml` 1.1.0, `oauth-mcp.yaml` 1.9.0, `feed.yaml` 1.2.0, `command-center.yaml` 1.10.0, `connections.yaml` 1.5.0, `push.yaml` 1.2.0, Handbuch 1.44.0, `docs/MCP-PARITAET.md`.
- PWA: Dialog „Pipeline-Einstellungen“ im Projektmenü (Route `/project/<id>/pipeline`), Karten-Tab mit „Aus“, Modell/Effort je Rolle und „Wiederholen“ („Runde n von m“), „Für dich“ und Überblick mit Plan-Eintrag und Marker „Plan wartet auf Freigabe“, deutsche Meldungen für alle neuen Fehlercodes.
- Tests rot: Backend `fd2e158` (Build rc 1 wegen fehlender Migration; danach 27 neue Tests rot, 354 Fehlschläge, `swift test --filter PipelineStage2…` rc 1), PWA `8ff39ec` (`npx vitest run tests/pipelineStage2.test.ts tests/pipelineSettings.test.ts tests/pipelineOverview.test.ts` rc 1, 41 von 44 rot). Das erweiterte `pipeline-e2e` hat keinen eigenen Rot-Beleg (entstand mit der Umsetzung), die XCTest-Suiten sind der Beleg.
- Tests grün (zusammengeführter Stand, Hauptcheckout): `swift test` (SQLite) 954 Tests, 21 übersprungen, 0 Fehler; `scripts/pipeline-e2e.sh` 76 ok, 0 FAIL (REST, MCP mit echtem OAuth-Token, Migration); MariaDB 12.3 (Dev-Container, Wegwerf-Datenbank) 102 Tests `PipelineStage2*|PipelineTests|FeedTests|PushTests|CommandCenterTests|BrainMandate` 0 Fehler; `npm run check` 0 Fehler 0 Warnungen; `npm test` 733/733; `npm run build` rc 0. Playwright gegen das echte, frisch gebaute Backend: `pipeline-settings` Chromium 15/15, Firefox 13 (+2 Bildtests übersprungen), WebKit 13 (+2); `pipeline-retry` 15/15, 13, 13; `pipeline-overview` 12/12, 10, 10; Nachbarn Chromium `plan-approval` 12/12, `card-tabs` 11/11, `for-you` 3/3, `brain-mandate` 10/10, `recurrence-rules` 10/10.
- Bilder hell/dunkel, 1280 und 390: `docs/screenshots/pipeline-stufe-2/` (36 Dateien), Einstellungen, Nur-Lesen, Karte (Wiederholen, Aus, Rollen, erschöpft), Für dich, Überblick; angesehen, kein Überlauf, Kontrast ok (Ersatzschrift wegen verlinktem `node_modules`).
- Befunde der PWA-Phase 2 behoben: Fehlermeldung in „Für dich“ wurde vom Neuladen gelöscht, Fehlerrahmen blieb nach Korrektur, Verlauf zeigte „Effort Unbekannt“ für „Standard“, Markdown-Raute im Plan-Eintrag; WebKit-Mock über `fetch`-Hülle statt `page.route`.
- Offen/Grenzen: Push-Kategorie `TODO_PLAN` und der Feed-Eintrag `kind: "plan"` sind in der Apple-App nicht geprüft (Folgekarte Apple); Badge zählt wartende Pläne nicht; Einstellungsänderung löst keinen Live-Hinweis aus (Clients laden neu); nur SQLite für Playwright, kein mobile-safari-Projekt; keine Ausführung (Stufe 3).
- Nacharbeit nach den ersten CI-Läufen: Linux-Testfehler (JSON-Zahl im `AnyHashable`-Vergleich, `ccf9ee6`); Randfall behoben, dass ein wartender Plan nach Ausschalten der Freigabe hängen blieb (rot `207f90b`, `swift test --filter testSwitchingApprovalOff` rc 1, grün `87f37fd`); drei E2E-Testwettläufe behoben (`plan-approval` Firefox, `pipeline-retry` WebKit in `a896109`, `pipeline-overview` Firefox im Folgecommit). Auf `a896109`: `swift test` 955 Tests, 21 übersprungen, 0 Fehler; `pipeline-e2e.sh` 76 ok; CI 45603354483, Docker publish 45603354409 und Pages grün; E2E 45605034865 75 von 76 Läufen grün (rot nur der Firefox-Reload, danach behoben).
- Nächster Schritt: Deploy durch Lino (Migrationen vor `serve`), danach Stufe 3 (Runner) und Apple.

## Nachtrag 25.11.2026 (11:30): Apple-Teile von Wiederholungsregeln (A18F3FF7) und Plan-Freigabe/Pipeline (B6FC965A) in todo-apple main, kein TestFlight

- Wiederholungsregeln (Karte `A18F3FF7`): Apple-Teil in `todo-apple` main umgesetzt (`RecurrenceRule` mit `weekdays`, `basis`, `monthDay`; unbekannte Felder der Regel gehen beim Speichern unveraendert zurueck, Detail zeigt Wochentage, Stichtag, Basis). Vertrag `planning-ext` 1.3.0 unveraendert. Belege im Apple-STATUS (Nachtrag 25.11.2026 Wiederholungsregeln): `RecurrenceUITests` 3 von 3 gegen echtes Backend `39cba1a`, volle iOS-UI-Suite 70 Tests 0 rot, TodoCore 464 Tests. Kein TestFlight vor dem Backend-Deploy (alter Server speichert die Felder nicht). Damit ist die Grenze (4) im Eintrag vom 06:00 fuer neue Apple-Staende erledigt; alte Staende verlieren die Felder weiter.
- Plan-Freigabe und Pipeline-Status (Karte `B6FC965A`, Folge aus `74EC341D`): Apple-Oberflaeche gegen `contracts/pipeline.yaml` 1.0.0 (Stand `3cc3957`) in `todo-apple` main: Plan als Markdown, "Plan freigeben", "Aenderungen" (Kommentar Pflicht), Status je Schritt im Kartendetail; die Aktivitaetsarten `plan.written`, `plan.approved`, `plan.changes_requested`, `pipeline.step` heissen in Detail, Steuerzentrale und "Jetzt" nicht mehr roh. Vertrag unveraendert. Belege im Apple-STATUS (Nachtrag 25.11.2026 Plan-Freigabe): TodoCore 487 Tests 0 Fehler, `PipelineUITests` 5 von 5 gegen das echte Backend auf iPhone und iPad, Bilder `docs/screenshots/plan-freigabe-apple`. Vertrag inzwischen 1.1.0 (Stufe 2, additiv): die App liest die Zusatzfelder tolerant und zeigt sie nicht (Einstellungen je Projekt, Fix-Runden, Retry, `enabled`/`planVersion` je Schritt); ausgeschaltete Schritte erscheinen als "Uebersprungen". Damit entfaellt "Apple-Oberflaeche" aus den offenen Punkten von `74EC341D` fuer Anzeige und Entscheidung; nicht in der App: Plan schreiben, Schritt melden.
- Offen: Backend-Deploy durch Lino (Migration `CreateTaskPipeline`), danach TestFlight in eigenem Auftrag; Benachrichtigung bei wartender Freigabe weiter offen.

## Nachtrag 25.11.2026 (10:00): Plan-Freigabe und Pipeline-Status je Karte, Stufe 1 (Karte 74EC341D; Backend, MCP, PWA; kein Deploy)

- Ziel und Umfang (Linos Antwort 17.11.: „Egal hauptsache wird fertig“, damit Stufe 1 laut Plan-Notiz vom 14.11.): Plan an der Karte, „Plan freigeben“ (Kommentar optional) oder „Änderungen“ (Kommentar Pflicht), Status je Schritt Planer, Freigabe, Entwickler, Validierung, Tester, Review. Nicht enthalten: Runner-Ausführung (Stufe 3), Projekt-Einstellungen (Stufe 2), Apple-Oberfläche.
- Stand davor (`39cba1a`): nur der PWA-Tab „Pipeline“ mit Leerzustand.
- Backend: `Sources/TodoKit/Pipeline/`, Migration `CreateTaskPipeline` (additiv, drei Tabellen; vor `serve` `App migrate --yes`), REST `GET /v1/tasks/{id}/pipeline`, `PUT .../plan`, `POST .../plan/decision`, `PUT .../pipeline/steps/{step}`; MCP `get_task_pipeline`, `set_task_plan`, `decide_plan`, `set_pipeline_step`; Audit je Änderung plus Karten-Aktivität; Vertrag `pipeline.yaml` 1.0.0, `oauth-mcp.yaml` 1.8.0, `connections.yaml` 1.4.0, Handbuch 1.43.0, ADR 0032 Nachtrag.
- Rechte: Schreiben braucht Bearbeitungsrecht. Entscheiden: Personen; Verbindungen nur mit Brain-Vollmacht und Zitat, nie für den eigenen Plan. Folge: bereits erteilte Vollmachten gelten damit auch für Pläne (Texte der Vollmacht-Seite ergänzt).
- PWA: Pipeline-Tab mit Schrittliste, Plan, Freigabe-Knöpfen, Verlauf; Sanduhr am Tab, solange eine Freigabe wartet; wechselt die Planversion bei offener Karte, wird erst nach Bestätigung entschieden; Tab-Leiste haftet am Desktop wieder bündig (vorher schien Inhalt durch).
- Tests rot: Backend `2052cb9` (Filter `PipelineTests|AgentManualTests|ChatThreadTests|CommandCenterTests`, rc 1), PWA `725550a` (`npx vitest run tests/pipeline.test.ts`, rc 1); Befunde der Prüfung rot `8ae8046`, `4a820d0`, `deb893a` (rc 1, 39 Fehlschläge) und `df6e1b3` (vitest 14 rot, E2E rc 1).
- Tests grün auf dem zusammengeführten Stand: siehe „Gesamtlauf“ unten.
- Gesamtlauf auf `d16b69a` (25.11. 09:26 bis 09:43): `swift test` (SQLite) 927 Tests, 21 übersprungen, 0 Fehler; `scripts/pipeline-e2e.sh` 45 ok, 0 FAIL; Playwright gegen das echte Backend `plan-approval` je 12/12 in Chromium, Firefox, WebKit, `card-tabs` 11/11 und `brain-mandate` 10/10 (Chromium); `npm run check`, `npm run build` rc 0, `npm test` 661/661; MariaDB (Dev-Container, Wegwerf-Datenbank) `PipelineTests` 21/21, die neue Migration läuft dort also. Bilder hell/dunkel 1280 und 390 unter `docs/screenshots/plan-freigabe/`, angesehen.
- Offen/Grenzen: neue Aktivitätsarten erscheinen nicht in Überblick-Updates, Feed, Webhook oder Push (keine Benachrichtigung bei wartender Freigabe); `set_pipeline_step` ist nicht an eine Planversion gebunden; Secret-Filter erkennt Werte über etwa 1024 Zeichen an einer Schnittstelle nicht; ältere Apple-Stände zeigen die rohen Aktivitätsnamen (z. B. `plan.written`).
- Nächster Schritt: Deploy durch Lino (Migration), danach Stufe 2, Stufe 3 und Apple als Folgekarten.

## Nachtrag 25.11.2026 (06:00): Wiederholungsregeln mit Wochentagen, Basis Erledigung und Monatsstichtag (Karte 21CF716D; Backend und MCP, kein Deploy)

- Ziel: Die Wiederholungsregel kann `weekdays` (ISO 1 Montag bis 7 Sonntag, nur `weekly`), `basis` (`due` Standard | `completion`) und `monthDay` (1 bis 31, nur `monthly`). Rein additiv; PWA macht ein anderer Worker, Apple ist ausgenommen.
- Stand: `RecurrenceRule.successor(of:completedAt:)` (neu), `spawnNext(_:planning:completedAt:)` (Parameter `completedAt = Date()`, in Tests injizierbar). Regel ohne neue Felder und `basis: due` allein laufen unverändert über `next`. Mit `weekdays`/`monthDay`/`basis: completion`: Basis-Kalendertag in `timeZone` (Erledigungstag bzw. Fälligkeitstag), Wanduhrzeit der bisherigen Fälligkeit/Planung bleibt (auch über Sommerzeit), Wochentage: nächster größerer gewählter Tag derselben Mo-So-Woche, sonst kleinster gewählter Tag der Woche +interval; Stichtag: Zielmonat = Basismonat +interval, Tag = min(monthDay, Tage im Monat), kein Abdriften. Erinnerungen des Nachfolgers: hat die Regel mindestens eines der neuen Felder, um dieselbe Zeitdifferenz wie die Fälligkeit (sonst Planung) verschoben, sonst wie bisher `rule.next` je Erinnerung. `until` und `PlanningOccurrence`-Quittung unverändert.
- Validierung (`RecurrenceRule.validate`, gilt für REST PUT, Sync `task.planning`, MCP): 400 `invalid_recurrence` bei `weekdays` ohne `weekly`, `monthDay` ohne `monthly`, leerer oder doppelter Liste, Wert außerhalb 1...7 bzw. 1...31, `basis` nicht `due|completion`. MCP: `null` für ein neues Feld gilt wie nicht gesetzt, Nicht-Zahlen oder falsche Typen `invalid_recurrence`, unbekannte Schlüssel in `recurrence` weiterhin `invalid_recurrence`.
- JSON-Form (nil wird nicht ausgegeben, synthetisiertes Codable): `{"frequency":"weekly","interval":1,"timeZone":"Europe/Berlin","weekdays":[1,4],"basis":"completion"}`, `{"frequency":"monthly","interval":1,"timeZone":"UTC","monthDay":31}`; alte Regel unverändert `{"frequency":"weekly","interval":2,"timeZone":"Europe/Berlin","until":"..."}`. Lesen und Schreiben über `GET/PUT /v1/planning/tasks/{id}`, Sync-Feed und `task.planning`, `PATCH /v1/tasks/{id}/schedule` (Kalender-Drag behält die Regel), MCP `get_task_planning`/`update_task_planning`; ein neues `recurrence` ersetzt die ganze Regel.
- Vertrags-/Migrationsfolgen: `contracts/planning-ext.yaml` 1.3.0 (Schema `RecurrenceRule` mit Beispielen), `contracts/sync.yaml` 1.6.0, `contracts/oauth-mcp.yaml` 1.7.0, Handbuch 1.42.0 (Abschnitt "Recurrence rules", Änderungsvermerk, eingebettet per `scripts/embed-agent-manual.sh`; Versionstests `CommandCenterTests`, `ChatThreadTests` nachgezogen), `docs/MCP-PARITAET.md`. Keine Migration: `task_planning.recurrence` ist eine JSON-Spalte (`@OptionalField` mit Codable), neue Schlüssel brauchen kein Schema; belegt durch das E2E (zweites `migrate` ändert das Migrationsprotokoll nicht) und weil kein Migrationscode angefasst wurde.
- Tests rot (`bf62ca4`): `RecurrenceRulesAPITests` 11 Tests, 10 rot (69 Fehler, `swift test --filter RecurrenceRulesAPITests`, rc 1; der alte-Regel-Test blieb grün, wie gewollt); `RecurrenceRulesTests` rot durch Kompilierfehler (`successor`, `weekdays` fehlen; `--filter RecurrenceRulesTests`, rc 1); E2E `scripts/recurrence-rules-e2e.sh` gegen das alte Binary rc 1, 18 von 38 Prüfungen rot.
- Tests grün: `RecurrenceRules*` 38 Tests (27 Einheit, 11 REST/Sync/MCP), 0 Fehler; Nachbarn `PlanningExtTests|MCPPlanningToolsTests|ScheduleTests|SyncPlanningLabelTests|MCPProjectToolsTests|AutoStartTests|AgentManualTests|CommandCenterTests|ChatThreadTests|WebhookTriggerTests` zusammen 135 Tests, 2 übersprungen, 0 Fehler; volle `swift test` (SQLite) 903 Tests, 21 übersprungen, 0 Fehler; E2E `recurrence-rules-e2e.sh` 38 Prüfungen grün (REST, Sync, MCP mit echtem OAuth-Token, alte Regel unverändert), `schedule-e2e.sh` 24 grün. Neuer CI-Schritt "Recurrence rules E2E" im Job nach "Overview now E2E" (`.github/workflows/ci.yml`). MariaDB und Docker nicht gelaufen (kein Schema- oder Abfragewechsel).
- Abgedeckt in den Einheitentests: Mo+Do (Mo->Do->Mo, Do->Mo, interval 2, So-Randfall, Jahreswechsel), ab Erledigung (verspätet, daily/weekly/monthly, Monatsende), Stichtag 31 (Jan->Feb 28->Mär 31->Apr 30), 29/30 im Nicht-Schaltjahr und 2028, Stichtag 15 mit interval 2, Zeitzonen Europe/Berlin (Umstellung 29.03. und 25.10.2026), America/New_York, Pacific/Auckland (Kalendertag in der Zone, nicht UTC), UTC, Validierungsfehler, alte Regel byte-gleich (JSON und Ergebnis).
- Grenzen: (1) Bei `basis: completion` ohne Wochentage landen Fälligkeit und geplanter Start auf demselben Basis-Kalendertag (jeweils mit eigener Uhrzeit); lagen sie vorher an verschiedenen Tagen, geht dieser Abstand verloren (ebenso bei `weekdays`: beide werden unabhängig berechnet). (2) Wird eine bereits erledigte Karte nachträglich mit Regel versehen (`PUT planning` auf `done`), zählt `completion` ab diesem Zeitpunkt. (3) `import_plan` auf `done` erzeugt wie bisher keine Folgeaufgabe. (4) Alte Apple-Stände kennen die Felder nicht und verlieren sie, wenn sie eine Regel neu schreiben (`PUT` ersetzt die Regel vollständig); Folgekarte A18F3FF7 existiert. (5) Keine PWA-Oberfläche in diesem Schritt.
- Nächster Schritt: PWA-Worker baut die Oberfläche gegen die JSON-Form oben; danach Apple (A18F3FF7); Review und Merge durch die Hauptsession.

## Nachtrag 25.11.2026 (07:30): Wiederholungsregeln in der PWA, Phase 3: Tippen während des Speicherns (Karte 21CF716D; kein Deploy)

- Befund: CI-E2E 45554917308 (Image `sha-4ee0257`, Firefox) rot in `recurrence-rules` "from completion" (interval 1 statt 3 gespeichert). Ursache wie vermutet: Auswahl der Häufigkeit startet ein Speichern, der Wert wird getippt (nur `input`-Ereignis), die Antwort des laufenden Speicherns ruft `adopt(saved)` und setzt das Feld zurück; erst danach käme `change`. In Chromium löst Playwrights `fill` auch `change` aus, deshalb dort nie aufgefallen. Fix (main `30eebb3`, im Worktree gemergt): `saveOnce` merkt das Formular vor dem PUT und übernimmt die Antwort nur, wenn es unverändert ist, sonst werden nur `current`/`base` nachgezogen. Gilt für alle Felder und beide Formulare, da `save()` gemeinsam ist (Seitenleiste und Planungsformular, auch Intervall, Monatstag, Enddatum); getestet sind Intervall und Monatstag in der Seitenleiste, das Planungsformular und das Enddatum nur über denselben Code.
- Rot zuerst (ohne Fix, `git revert --no-commit HEAD`, danach `--abort`): neue Specs `a value typed while the previous save is in flight...` (Intervall) und `the day of the month typed while the frequency save is in flight...` in `recurrence-rules.spec.ts` halten die Antwort des Speicherns per `fetch`-Hülle in der Seite fest (`page.route` sieht diese Anfragen in WebKit nicht), tippen mit Tastenanschlägen ohne `change` und lassen die Antwort dann frei. Ohne Fix: Intervall-Test 9 von 9 Läufen rot (je 3 in Firefox, Chromium, WebKit, "Received: 1"), Monatstag-Test in Chromium und Firefox rot ("Received: ''"). Frühere, zeitabhängige Fassungen (`fill`, `page.route`) waren ohne Fix nur teilweise rot und wurden deshalb verworfen. Der 10-Läufe-Probelauf ohne Fix (Firefox, nur Spec von vorher) war 9 von 10 grün; der eine rote Lauf war der Nachfolger-Test (Nachfolgekarte nach 5 s nicht da), Ursache nicht geklärt und nicht wieder aufgetreten (30 Läufe danach grün).
- Grün mit Fix: `recurrence-rules` (jetzt 10 Tests) Firefox 10 von 10 Läufen, Chromium 3, WebKit 3 Läufe, alle 10/10 Tests grün (natives Backend aus main-Stand, frische SQLite je Lauf). `npm test` 620/620, `npm run check` 0 Fehler 0 Warnungen; Chromium `card-detail` 15/15, `passkey-flow` 21/21.
- Grenzen: Ein getippter Wert, dessen `change` nie kommt (Feld wird nie verlassen), wird erst beim nächsten Speichern gesendet; das war schon vorher so. CI-Bestätigung des Fixes steht aus (erst mit dem Push).

## Nachtrag 25.11.2026 (06:30): Wiederholungsregeln in der PWA, Phase 2 gegen das echte Backend (Karte 21CF716D; kein Deploy)

- Stand: `main` 3b777dc (Backend c460866 plus PWA) im Worktree gemergt, natives Backend daraus gebaut (`sparsam swift build --product App`, rc 0), je Lauf frische SQLite, Vite-Dev. Kein Produktcode-Fehler gefunden, kein Produktcode in Phase 2 geändert.
- E2E `recurrence-rules.spec.ts` (8 Tests, komplett inkl. Teil 2: Mo+Do speichern und nach Neuladen, ab Erledigung alle 3 Tage, Monatsstichtag 31 mit Hinweis, Erledigen und Nachfolgedatum, Tastatur): je Browser mehrfach frisch gelaufen, alle 8 von 8 grün: Chromium 3 Läufe (davon 2 mit Bildern), Firefox 3 Läufe, WebKit 3 Läufe. Nachfolger: Mo+Do auf Montag fällig -> Donnerstag derselben Woche; "alle 3 Tage ab Erledigung" bei vor 5 Tagen fälliger Karte -> heute plus 3 Tage; 31. vor kürzerem Monat -> letzter Tag dieses Monats (Datum aus dem heutigen Tag in der Browser-Zeitzone berechnet).
- Nachbarn Chromium (Backend aus diesem Stand): `card-detail` 15/15 (mit Port 25173 und `OAUTH_ISSUER`, sonst scheitert dort der OAuth-Test an der Umgebung, nicht am Produkt), `passkey-flow` 21/21, `calendar` 9/9. `npm test` 620/620, `npm run check` 0 Fehler 0 Warnungen.
- CI: `scripts/e2e-ci.sh` `MULTI` um `recurrence-rules` ergänzt (läuft nun in Chromium, Firefox, WebKit); nur Syntax geprüft (`sh -n`), der Workflow selbst ist erst mit dem Push belegt.
- Bilder (hell/dunkel, je 1280 px und 390 px), Spec schreibt sie nach `E2E_SHOTS`: `docs/screenshots/wiederholung/{wochentage-bearbeiten,wochentage-nach-neuladen,ab-erledigung-bearbeiten,monatstag-bearbeiten,nachfolger-monatstag}-{hell,dunkel}.png` und `...-390-{hell,dunkel}.png` (20 Dateien), angesehen: Wochentagsumschalter (Mo und Do blau gefüllt, übrige umrandet, Gruppe "Wochentage" mit Hinweis), Monatsfeld mit Hinweis "Monatsende gekürzt", Auswahl "Nächster Termin", Zusammenfassung ("Wöchentlich · Mo, Do", "Täglich · Alle … Tage 3 · ab Erledigung", "Monatlich · am 31. (Monatsende gekürzt)"); kein Überlauf, bei 390 px ein Spalte, Spec prüft `scrollWidth <= innerWidth`. Befund: die ersten Bilder schnitten das Formular unten ab (Seitenleiste scrollt im Fenster); die Spec rollt den Abschnitt jetzt vor jeder Aufnahme vollständig ins Bild. Unverändert und nicht Teil der Karte: das Datumsfeld "Wiederholen bis" zeigt den Platzhalter in Browser-Sprache (mm/dd/yyyy).
- Grenzen: nur SQLite (nicht MariaDB), nur Vite-Dev (nicht das gebaute Bundle/Image), mobile-Projekte nicht gelaufen; WebKit/Firefox-Nachbarn (card-detail, passkey-flow, calendar) nur in Chromium.

## Nachtrag 25.11.2026 (06:00): Wiederholungsregeln in der PWA, Phase 1 (Karte 21CF716D; kein Deploy)

- Ziel: Wochentage (mehrere), "Ab Erledigung" und Monatsstichtag in beiden Formularen (Karten-Seitenleiste, Planungsformular). Vertrag (additiv, parallel vom Backend-Worker umgesetzt, alle Felder optional): `weekdays` (ISO 1..7, nur weekly), `basis` (`due` Standard | `completion`), `monthDay` (1..31, nur monthly, Monatsende gekürzt). Nur `web/`.
- Umgesetzt: `web/src/lib/recurrence.ts` (reine Logik: Bereinigen, Verwerfen nicht passender Felder je Häufigkeit, `describeRecurrence`), `buildRecurrence(..., extras)` sendet neue Felder nur, wenn gesetzt und passend (nie leer/null, Standard `due` wird nicht gesendet), `planning-merge.ts` (Formular und Dreiwege-Abgleich kennen `weekdays`, `basis`, `monthDay`), neue Komponente `RecurrenceFields.svelte` (beide Formulare: 7 Umschalter Mo..So als `button` mit `aria-pressed`, Gruppe "Wochentage", Feld "Am n-ten Tag des Monats" mit Hinweis, Auswahl "Nächster Termin": Ab Fälligkeit / Ab Erledigung), Zusammenfassung in der Seitenleiste ("Wöchentlich · Mo, Do", "Monatlich · am 31. (Monatsende gekürzt)", "... · ab Erledigung"), alle Texte in `de.ts` (`planning.recurrence.*`). `TaskPlanning.save()` ist serialisiert (ein Speichern gleichzeitig, eine Änderung währenddessen löst genau ein weiteres Speichern aus), sonst meldete ein zweiter Wochentag kurz nach dem ersten einen Konflikt oder ging verloren. Kalender/`calendar.ts` berechnen keine Wiederholungen und blieben unverändert; Schnell-Hinzufügen bewusst weggelassen.
- Tests rot `ea82ac3`: `npx vitest run tests/recurrence.test.ts tests/planning-merge.test.ts` rc 1 (Modul `recurrence.ts` fehlt; 4 Tests in `planning-merge` rot). Grün `512f356`/`c82c2f9`: vitest 620/620 (53 Dateien), `npm run check` 0 Fehler 0 Warnungen. E2E `web/e2e/recurrence-rules.spec.ts` (8 Tests): Teil 1 (gesendete Anfragen, Tastatur, Verwerfen, alte Regel unverändert) 3/3 grün gegen das alte natives Backend (frische SQLite) in Chromium, Firefox, WebKit (mehrfach); `passkey-flow` (Wiederholungsformular, Merge) 21/21 Chromium. Teil 2 (Regel speichern/neu laden/Zusammenfassung, Nachfolgekarten mit Datum Mo+Do, ab Erledigung, 31. mit Monatsende, Bilder hell/dunkel) ist geschrieben, aber noch NICHT gelaufen: das alte Backend verwirft die neuen Felder (erster Test rot, Rest übersprungen).
- Grenzen: Listen-Chips ("Wiederholt sich") zeigen weiter nur, dass eine Regel existiert (die Listenantwort hat nur `hasRecurrence`); Details stehen in der Seitenleiste. Ein getippter, noch nicht bestätigter Wert (Zahlenfeld) wird wie schon beim Intervall überschrieben, wenn dazwischen ein Speichern der Server-Antwort zurückkommt.
- Nächster Schritt (Phase 2): Backend-Branch mergen, Backend bauen, `e2e/recurrence-rules.spec.ts` komplett in drei Browsern laufen lassen (`E2E_SHOTS=docs/screenshots/wiederholung`), Bilder prüfen, Doku nachziehen.

## Nachtrag 25.11.2026 (02:51): Offene Reviews erledigter Karten und Rückzug (Karte 6515CAFA; kein Deploy, kein TestFlight)

- Ziel: Eine erledigte Karte hinterlässt keine offene Review; die anfragende Verbindung kann ihre Review selbst zurückziehen; entschiedene Reviews bleiben unverändert.
- Schon da (`7a1261b`): Erledigen über `update_task`, REST, Spaltenwechsel und Sync zieht offene Reviews zurück. Gegenprobe ohne den Aufruf in `PlanningService.update`: `testSettingTaskDoneWithdrawsPendingReview` rot (rc 1, 4 Fehler), E2E Fall (i) und (ii) rot (rc 1); danach exakt wiederhergestellt.
- Lücken geschlossen: (A) `import_plan` auf `done` zieht die eigene (bzw. als Person jede) Review zurück; bei fremder oder Runner-Review bleibt der Status, Marker `status_skipped_open_review`. (B) MCP `move_task_to_column` reicht die Verbindung durch: fremde Review `brain_mandate_required` ohne Änderung, eigene wird auf die Verbindung gebucht. (C) neues MCP-Werkzeug `withdraw_review` (nur MCP, `no_pending_review`, `not_review_requester`; `in_review` zurück nach `in_progress`, sonst Karte unverändert). Handbuch 1.41.0, `contracts/command-center.yaml` 1.9.0, `docs/MCP-PARITAET.md`. Kein Schema, keine Migration, REST/PWA unverändert.
- Tests rot (`3d51896`): `ReviewWithdrawTests` 13 Tests, 11 rot (39 Meldungen); Playwright `review-withdraw` je 2 grün, 1 rot (Fall iii) in Chromium, Firefox, WebKit.
- Tests grün: gezielt 86 Swift-Tests (1 übersprungen) 0 Fehler; volle `swift test` 865 Tests, 21 übersprungen, 0 Fehler; MariaDB 12.3 gezielt `ReviewWithdraw|MCPProjectTools|BrainMandate` 44 Tests, 0 Fehler (volle MariaDB-Suite nicht gelaufen); `npm run check` 0 Fehler; vitest 601/601; `npm run build` ok; Playwright `review-withdraw` 3/3 in Chromium, Firefox und WebKit (je dreimal: Vite-Server einmal, gebaute PWA zweimal); Nachbarn in Chromium `card-detail` 15, `brain-mandate` 10, `review-undo` 2, `reviews-bulk` 9, `review-variants` 15, `review-note-multiline` 6, alle grün (dabei neu geschriebene Bilder dieser Specs verworfen). Natives Backend mit frischer SQLite je Lauf, nicht das Docker-Image.
- Bilder hell/dunkel angesehen: `docs/screenshots/review-rueckzug/{person-erledigt,agent-erledigt,agent-zurueckgezogen}-chromium-{hell,dunkel}.png`.
- Altlasten: Die 23 offenen Reviews vom 12.11. lassen sich nach dem Deploy mit `withdraw_review` schließen, aber nur mit derselben Verbindungsfreigabe (Grant), die sie angefragt hat; eine neu verbundene oder andere Verbindung erhält `not_review_requester` (dann entscheidet die Person oder öffnet und erledigt die Karte erneut).
- Offen (nicht Teil der Karte): `import_plan` auf `done` erzeugt wie bisher keine Folgeaufgabe wiederkehrender Aufgaben; die PWA beschriftet auch eine zurückgezogene Review mit „entschieden“; liegt neben der eigenen Review noch eine Runner-Review offen, geht die Karte beim Rückzug trotzdem nach `in_progress`.
- Gepusht: rot `3d51896`, grün `78cf5c8`, Doku `7f783d8`. CI auf `7f783d8` war rot, weil der Swift-6.2-Compiler unter Linux beim Typprüfen von `testSettingTheCardDoneLeavesDecidedReviewsUnchanged` abstürzte (Signal 11, `try await` in Collection-Literalen; kein Testfehler). Behoben in `68a5089` (Werte vorher in Variablen); lokal 13/13.
- CI auf `68a5089` grün: CI 45530707646, Docker publish 45530707620 (Image `ghcr.io/magicalwig34653/todo-backend:sha-68a5089`), E2E 45530845464 (`review-withdraw` in Chromium, Firefox, WebKit). Ein zweiter E2E-Lauf 45532196966 für denselben Stand war einmal rot (`review-note-multiline` Chromium, Setup: `project-tabs` nach Wechsel in die Verwaltungsansicht nicht sichtbar, vor jedem Review-Schritt; Flake aus der Karte DA09D11A, nicht aus dieser Änderung) und nach Wiederholung grün.
- Nächster Schritt: Lino deployt `sha-68a5089`; danach die Alt-Reviews mit `withdraw_review` schließen. Offener Hinweis: Flake im Setup von `review-note-multiline` beobachten, bei Wiederholung die Verwaltungsansicht dort robuster umschalten.

## Nachtrag 25.11.2026 (02:00): Kommentar/Notiz mit Aufzählung speicherbar (Karte DA09D11A, Auftrag f-2b2b7a8b; kein Deploy, kein TestFlight)

- Ursache (belegt): Nicht der Kartenchat, sondern das **Notizfeld des Reviews** („Notiz (nötig bei Änderungswunsch)“, sieht wie ein Chatfeld aus) schlug bei jedem Zeilenumbruch fehl: Das Backend prüfte die Notiz mit `WorkflowService.optionalLabel`, dem Prüfer für einzeilige Namen (Steuerzeichen verboten, Zeilenumbruch ist eines) → `400 invalid_note`. Dasselbe in der Sammelfreigabe (`ReviewBatch`) und bei der Notiz zu Journal-Entscheidungen (`DecisionJournal.reviewDecision`). Kartenchat und Review-Chat (`POST /v1/tasks/{id}/comments`) waren nie betroffen, deshalb blieben alle früheren Tests grün. Zweiter Teil: Nach dem Fehlschlag lädt die Karte neu, und dieser Reload (`CardDetailDialog`, `attempt(refreshLive)`) löschte die Fehlermeldung sofort; Lino sah nur „hat einfach nicht gespeichert“ (Text blieb im Feld). Gilt auch für 1.28.0 und main vor dem Fix.
- Fix: `WorkflowService.optionalNote` (Zeilenumbrüche und Tabs erlaubt, andere Steuerzeichen und über 4000 Zeichen weiter `invalid_note`) für Review-Entscheidung, Sammelentscheidung und Journal-Notiz; PWA: neue Meldung `error.invalid_note` (höchstens 4 000 Zeichen, Text bleibt im Feld) und `attemptLoad` (`notice.svelte.ts`) für alle Lade-Effekte und den Karten-Reload, damit sie die Meldung einer abgelehnten Aktion nicht mehr löschen; beim Wechsel zu einer anderen Karte wird die Meldung geleert (`CardDetailBody`). Vertrag `command-center.yaml` ergänzt (additiv, keine Versionsänderung nötig).
- Tests rot (vor dem Fix): `ReviewNoteMultilineTests` 4 Tests, 8 Fehler; vitest `says why a review note was refused` rot; Playwright `e2e/review-note-multiline.spec.ts` in Firefox: Notiz mit Aufzählung `400 {"reason":"invalid_note"}` (Review-Notiz, Freigabe mit Notiz, Sammelleiste), Meldung nach dem Fehlschlag nicht sichtbar. Tests grün (nach dem Fix): Swift 4/4, vitest 601/601, `npm run check` 0 Fehler, Playwright `review-note-multiline` 6/6 in Firefox, Chromium und WebKit (Kartenchat und Review-Chat als Person mit mehrzeiligem Markdown, Review-Notiz mit Änderungswunsch und Freigabe, Sammelleiste, abgelehnte Notiz mit sichtbarer Meldung); Nachbarspecs grün: `comment-compare` (3 Browser), `comment-multiline`, `comment-limits`, `freetext-review`, `card-detail`, `card-tabs`, `for-you`, `review-undo`, `review-variants`, `reviews-bulk`, `notice-stability`, `attachment-upload`, `question-overflow`. Volle `swift test`: 852 Tests, 21 übersprungen, 0 Fehler; MariaDB nicht gelaufen (kein Schema- oder Abfragewechsel). Spec läuft in `scripts/e2e-ci.sh` in allen drei Browsern (MULTI).
- Bilder hell/dunkel angesehen: `docs/screenshots/kommentar-notiz/{task-chat,review-chat,review-notiz,review-notiz-abgelehnt}-{hell,dunkel}.png`.
- Grenzen: Linos genauer Originaltext bleibt unbekannt; die Notiz mit Aufzählung ist als Ursache belegt (400 `invalid_note` lokal reproduziert), dass sein Fall genau dieses Feld war, ist die plausibelste Erklärung, nicht bewiesen. Live greift der Fix erst nach Linos Server-Deploy. Die Apple-App sendet die Notiz über denselben Endpunkt; ihr Client-Code wurde hier nicht geändert.
- Gepusht: rot `7c218f2`, grün `7c523d7`; CI, Pages, Docker publish (Image `ghcr.io/magicalwig34653/todo-backend:sha-7c523d7`) und E2E (Lauf 45522071204, 58 Läufe, neue Spec in allen drei Browsern) grün. Review an der Karte angefragt.
- Kein TestFlight: im Apple-Repo wurde nichts geändert, ein neuer Build enthielte den Fix nicht; er wirkt für die App über den Server-Deploy (gleicher Endpunkt). Als Entscheidung an der Karte protokolliert.
- Arbeitsweise: Abweichung von AGENTS.md, die Hauptsession hat selbst implementiert (kein Subagent).
- Nächster Schritt: Lino deployt `sha-7c523d7` und testet eine Review-Notiz mit „- “-Zeilen in Firefox. Bis dahin live ohne Zeilenumbruch schreiben.

## Nachtrag 24.11.2026 (21:00): "Jetzt" in 5 Sekunden (Karte 692891DF, Auftrag f-1a09a512; kein Deploy, kein TestFlight)

- Ziel: Backend + PWA der Ansicht "Jetzt": Läuft gerade (nur Lebenszeichen <= 30 min), Wartet auf dich, Zuletzt fertig (6 h), eingeklappt Ohne Lebenszeichen (n); MCP kompakt; Sitzungsstatus beenden (Kommentar 6E36DF6E).
- Umgesetzt: Vertrag `contracts/session-status.yaml` 1.4.0 (additives Feld `now`, `compact`/`limit`, `ended`), Backend (`OverviewNowService`, `SessionStatusService`, MCP `get_overview_now {compact, limit}` und `report_session_status {ended}`, Cleanup löscht Sitzungszeilen > 24 h), PWA (`NowView`, `NowEntry` auf "Für dich", `web/src/lib/now.ts`), ADR 0034 Nachtrag 24.11., Handbuch 1.40.0, `docs/PWA-JETZT.md`.
- Tests: Backend je Schritt rot (91641e5, ab1a476, 8692ea4, af8beb9) dann grün (c06e767, 4983fca, 3782ed2, f656bef); PWA rot b11a08d (19 von 20), grün 11bad02. Gesamt: `swift test` 839 Tests, 21 übersprungen, 0 Fehler; MariaDB 12.3 gezielt `OverviewNow|SessionStatus` 37 Tests grün (volle MariaDB-Suite nicht gelaufen); vitest 586 grün, `npm run check` 0 Fehler. E2E: `scripts/overview-now-e2e.sh` 56 Checks (REST + MCP, Zeitverschiebung für "ohne Lebenszeichen", `cleanup-expired`), Playwright `web/e2e/now.spec.ts` 15 Tests gegen das echte Backend (Chromium).
- Bilder hell/dunkel (Desktop und 375 px) angesehen: `docs/screenshots/jetzt/jetzt-block-{hell,dunkel,mobil-hell,mobil-dunkel}.png`, an der Karte angehängt.
- Grenzen: `doneAt` = `TodoTask.updatedAt` (spätere Bearbeitung rückt es vor); Block liest höchstens 1000 Karten in Arbeit und 500 Sitzungen; Playwright nur Chromium (virtueller Passkey).
- Offen / nächster Schritt: Apple-Teil (Sidebar-Eintrag "Jetzt", SwiftUI-Ansicht) als Folgekarte; Widget als Folgekarte (laut Karte).

## Nachtrag 24.11.2026 (18:25): settings.sh im Branch deploy (Karte 139D9CC6, Auftrag f-8c64dd0d; kein Server-Deploy)

- Ursache: Die feste Dateiliste in `.github/workflows/deploy-branch.yml` nannte `deploy/swarm/settings.sh` und `config-registry.tsv`, `config-extra.tsv`, `config-help.tsv` nicht, der Branch `deploy` hatte sie deshalb nie.
- Laufzeitdateien von `settings.sh` (aus `$SCRIPT_DIR/...` abgeleitet): `stack.env.example`, `placement.sh`, `update.sh` (mit `lib.sh`, `scripts/swarm-deploy.sh`) waren schon in der Liste, es fehlten nur `settings.sh` und die drei TSV.
- Umgesetzt: Dateiliste ergänzt, `deploy/branch/README.md` (Abschnitt Einstellungen), `docs/BETRIEB.md`, CI-Schritt `scripts/test-deploy-branch.sh` im Job "Deploy scripts". Test zuerst rot (8fb7315, 6 Befunde), danach grün (19 Checks, auch `settings.sh --help/--list/--info/--check` in einem Baum nur aus der Liste).
- Den Branch `deploy` ändert nur der Workflow.

## Nachtrag 24.11.2026 (13:30): SQLite "busy: database is locked" im E2E, HTTP 500 (Karte 3C2E7F9D; kein Deploy)

- Ziel: Die E2E-Läufe gegen das publizierte Image (SQLite) schlugen sporadisch mit HTTP 500 auf `POST /v1/tasks/<id>/comments` bzw. `/v1/attachments/<id>/complete` fehl, im Server-Log `busy: database is locked` (Läufe 45298835211 und 45300226759 auf `45d1b36`, 45291638604 auf `12027fd`; Specs comment-limits, task-graph, comment-compare). Auftrag war `PRAGMA busy_timeout` auf jeder Verbindung.
- Ursache (gegenüber dem Auftrag korrigiert, belegt): sqlite-nio setzt beim Öffnen einen eigenen Busy-Handler `{ _, _ in 1 }`, also "sofort wiederholen, nie aufgeben". Ein einfacher Schreibzugriff wartet deshalb schon heute auf eine fremde Schreibsperre (Probe: 407-426 ms bei 400 ms Sperre), aber unbegrenzt und ohne Schlafen (belegt eine Thread-Pool-Zeile je Wartenden; im Probelauf mit Sperrhalter im selben Test hing der Lauf ewig). Der 500er entsteht an anderer Stelle: Fluent beginnt Transaktionen mit einem aufgeschobenen `BEGIN TRANSACTION`. Liest die Transaktion zuerst und schreibt danach (`SELECT`, dann `INSERT`, wie die Kommentar- und Aktivitätspfade), hält sie beim Schreibwunsch eine Lesesperre; SQLite ruft dann nach Dokumentation keinen Busy-Handler auf (Deadlock-Vermeidung) und meldet sofort `SQLITE_BUSY`. Probe vor dem Fix: Transaktion auf Loop 1, 2, 8 und 12 scheiterte nach 2 ms mit `busy: database is locked`, der einfache Schreibzugriff daneben wartete 413-426 ms. `busy_timeout` allein hätte den 500er also nicht behoben.
- Umgesetzt (nur SQLite, MariaDB unverändert): `Sources/TodoKit/SQLiteWriteLocking.swift` mit `WriteLockingSQLiteConfiguration`/`WriteLockingSQLiteDriver`/`WriteLockingSQLiteDatabase`, eingehängt in `configureDatabase`. (1) Oberste Transaktionen beginnen mit `BEGIN IMMEDIATE TRANSACTION` (Schreibsperre sofort, wartet in der Warteschlange statt zu scheitern; verschachtelte `transaction`-Aufrufe treten wie im Standardtreiber der offenen bei; bei Fehler `ROLLBACK`, Fehler geht unverändert an den Aufrufer). (2) `PRAGMA busy_timeout = 5000` ersetzt den endlosen Handler durch einen schlafenden mit Grenze 5 s. Das Wrapper-Objekt reicht `Database`, `SQLDatabase` (48 Raw-SQL-Stellen) und `SQLiteDatabase` an die Standard-Datenbank durch. Keine Migration, kein Vertrag, kein WAL-Wechsel.
- Tests: rot 7a3f162 (`SQLiteBusyTimeoutTests`, 2 von 2 rot: `busy_timeout` ist auf allen 14 Loops 0 statt 5000; Transaktion mit Lesen vor Schreiben scheitert mit `busy: database is locked`), grün (zusätzlich Rollback/Verschachtelung/Raw-SQL durch den Wrapper): 3 von 3. Voller `swift test` (SQLite): 809 Tests, 21 übersprungen, 0 Fehler (256 s).
- Grenzen: (1) Das Pragma wird beim ersten `makeDatabase` je Event Loop auf die Pool-Verbindung gesetzt (Anfrage steht vorn in der Warteschlange); öffnet der Pool später eine Verbindung neu (nur nach `close`, SQLite-Fehler schließen nicht), fehlt es dort. (2) Jede Transaktion nimmt nun die Schreibsperre, auch reine Lese-Transaktionen; unter SQLite ohnehin ein einzelner Schreiber, nur mehr Warteschlange. (3) Nach 5 s Wartezeit bleibt `busy` ein 500 (vorher: Hängen). (4) Ein einfacher Schreibzugriff auf einer Verbindung, die schon eine Lese-Transaktion hält, kann weiter sofort scheitern; im Code nicht gefunden. (5) Lokal nicht belegt: der E2E-Lauf selbst; ein früher Testaufbau (einfacher Schreibzugriff, Task je Event Loop) lieferte auf 8 von 14 Loops Rückkehr ohne Wartezeit, in der Probe nicht reproduzierbar, Ursache offen; deshalb prüft der Test den Transaktionspfad, nicht den einfachen Schreibzugriff.
- Nächster Schritt: Commit pushen lassen, danach CI-E2E auf dem neuen Image beobachten (Specs comment-limits, task-graph, comment-compare in chromium/firefox/webkit); bleibt ein 500 `busy`, Thread-Pool-Auslastung und Webhook-/Mail-Worker-Schreibtransaktionen prüfen.

## Nachtrag 24.11.2026 (09:35): Test-Temp-Dateien räumen sich auf (Karte F49E0207; kein Deploy)

- Ziel: `swift test` ließ pro Test eine `todo-<UUID>.sqlite` (und `attachment-test-<UUID>.sqlite`, `sqlite-kit_memorydb-<pid>-<UUID>.sqlite3`) in TMPDIR liegen: 15.935 Dateien, TMPDIR 25 GB, ca. 8 GB/Tag (Platten-Analyse 24.11.).
- Ursache: `TestApp.sqliteFile` vergab pro `make()` einen neuen Pfad direkt in TMPDIR, `shutdown()` löschte nie; die vier Tests mit `.sqlite(.memory)` (Health, AASA, WebRoot, Agent) erzeugen über sqlite-kit unlöschbare Ersatzdateien in TMPDIR; der Aufräumversuch in `IdentityTests.setUp` löschte nur einen frisch erzeugten, nie vorhandenen Pfad.
- Umgesetzt (nur Tests, `Tests/TodoKitTests/TestSupport.swift`): `TestTemp` = ein Verzeichnis je Testprozess `todo-tests-<pid>-<UUID>` in TMPDIR, beim Prozessende (atexit) entfernt, inklusive eigener `sqlite-kit_memorydb-<pid>-*`; verwaiste Verzeichnisse und Memory-Dateien toter Prozesse werden beim nächsten Start gelöscht. `TestApp.shutdown()` löscht die eigene Datei samt -wal/-shm/-journal (Replikas besitzen nichts und lassen die geteilte Datei stehen). Die vier `.memory`-Tests nutzen `DatabaseSettings.testScratch`, `AttachmentTests` den Scratch-Pfad.
- Tests: rot 0035fa9 (`TestTempCleanupTests`, 3 von 3 rot: Datei bleibt in TMPDIR, Datei bleibt nach `shutdown`, Replika-Test); danach 5 Tests (zusätzlich Sweep verwaister Verzeichnisse, Memory-Dateien eigener Prozess weg und fremde bleiben, `testScratch`) grün. Voller `swift test` (SQLite): 806 Tests, 21 übersprungen, 0 Fehler (430 s); vor dem Lauf und danach Vergleich von `ls $TMPDIR`: keine neue `todo-*`, `attachment-test-*`, `sqlite-kit_memorydb-*` oder `todo-tests-*`-Datei.
- Altlasten und CI: 15.935 `todo-*.sqlite*` und 525 `attachment-test-*` (18,0 GiB) aus TMPDIR gelöscht; `df` Data-Volume frei 61,7 → 80,0 GiB, TMPDIR 24 → 6,0 GB. CI auf `8f7db3a`: CI und Docker publish grün; Pages rot durch GitHub (`deploy-pages`: "Deployment failed", Wiederholung "Multiple artifacts named github-pages"), nicht durch die Änderung (nur Tests). Karten 300B3A20, 3C2E7F9D, 28A587F6 sind mit Beleg als erledigt vorgeschlagen.
- Grenzen: nur SQLite-Pfad (MariaDB-Läufe nutzen keine Dateien); ein hart beendeter Lauf (SIGKILL) hinterlässt sein Verzeichnis bis zum nächsten Lauf. Die Produktivcode-Eigenheit von sqlite-kit (Memory-DB als Temp-Datei) bleibt unverändert.

## Nachtrag 24.11.2026 (07:30): PWA-Ansicht für den Kanal #brain (Karte T1-8 `15C4C9DD`; kein Deploy)

- Ziel (Plan Telefon T1, Schritt 8): Die PWA zeigt den eigenen Kanal #brain: Text, Sprachnachrichten mit Wiedergabe und sichtbarem Transkript, Hinweise des Brain, leerer Zustand, per Tastatur bedienbar. Aufnahme in der PWA ist nicht Teil dieses Schritts.
- Umgesetzt (nur PWA, keine Vertragsänderung): Route `/brain` (Sidebar „Mehr“ → „Brain“), `BrainView.svelte`, `BrainAudio.svelte` (echter Button, Enter/Leertaste, `<audio preload="none">` lädt erst beim Abspielen über `/v1/attachments/{id}/download` mit der Sitzung, immer nur eine Aufnahme gleichzeitig), `lib/brainChannel.ts` (älteste zuerst, Sprecher, Seiten zusammenführen), `api.brainMessages`, Live-Refresh über den zentralen Dienst, 50 je Seite mit „Ältere Nachrichten laden“, Fehlerzustand mit „Erneut versuchen“.
- Tests: rot zuerst (vitest `brainChannel.test.ts` Modul fehlte, `routing.test.ts` `/brain`; E2E `e2e/brain-channel.spec.ts` 1 rot, 4 nicht gelaufen), dann grün: vitest 566/566, `npm run check` 0 Fehler 0 Warnungen; E2E brain-channel 5/5 in chromium, firefox, webkit, mobile-safari (echtes Backend, frische SQLite; echte WAV-Aufnahme per Begin/PUT/Complete, `voice_in` mit Transkript, automatische Statusnachricht, Wiedergabe per Tastatur mit `currentTime > 0`, Seitenwechsel bei 55 Nachrichten, kein horizontaler Überlauf bei 390 px). Nachbar-Specs in Chromium grün: ui-nav 6, sidebar-rename 3, sidebar-diagnostics 2, settings-hub 11, passkey-flow 21, menus-and-modes 11.
- Hell/Dunkel: Screenshots 390 und 1280 px angesehen (E2E erzeugt sie nach `E2E_SHOTS`, wartet die Farbübergänge ab und prüft, dass der Hintergrund im Dunkelmodus wirklich wechselt).
- CI-Befund (E2E 45340435086 auf `81c42bc` rot: `webhook-settings` Chromium, Tab-Suche nach dem Adressfeld): Der neue Seitenleisteneintrag „Brain“ ist auf der Einstellungsseite (Mehr geöffnet) ein Tab-Stopp mehr, das Suchlimit von 60 reichte nicht mehr. Lokal reproduziert (rot mit, grün ohne Eintrag), Limit auf 120 angehoben, `webhook-settings` 14 grün, 1 übersprungen (der Test ohne DNS), danach neuer CI-Lauf. Lehre: neue Navigationseinträge lokal gegen alle Specs mit Tab-Zählung prüfen, nicht nur gegen die Nachbarn.
- Grenzen: `voice_out` (Antwort mit Audio) ist in der Spec nicht dabei, weil REST nur die Person schreiben lässt (Agent schreibt über MCP); die Darstellung nutzt denselben Pfad wie `voice_in`. Kein echtes Sprachgerät, kein Safari auf iOS. In der CI läuft `brain-channel` automatisch in Chromium; Firefox/WebKit-Läufe nur lokal belegt (Audio-Wiedergabe in Linux-Headless-WebKit/Firefox nicht geprüft, deshalb nicht in `MULTI`).

## Nachtrag 24.11.2026 (06:50): Karte FC0E18C9 „PWA: Menüs im Viewport, Schnell-Hinzufügen, Browser“: Rest geschlossen (kein Deploy)

- Belegt auf main: Menüs im Viewport und Schnell-Hinzufügen mit Parser seit `cb5ead7` (31.10., `floating.ts`, `QuickAdd.svelte`, vitest `floating`/`quickadd`, E2E `menus-and-modes`); Firefox und WebKit real seit `780b6d8`/`784c9b4`/`e1d8122` (Playwright 1.65.0, `docs/BROWSER-MATRIX.md`). Alle drei Unterkarten stehen auf done.
- Letzter Rest: `menus-and-modes` (Viewport-Menüs, Moduswechsel, Schnell-Hinzufügen, Routing) lief nur in Chromium (11 von 11 in Firefox, WebKit, mobile-safari übersprungen; eigener CDP-Passkey-Aufbau). Umgestellt auf `signedInPage` (`e2e/support/session.ts`), Spec läuft jetzt in allen vier Projekten; `scripts/e2e-ci.sh` führt sie in `MULTI` (Chromium, Firefox, WebKit).
- Rot/grün: Ausgangslage rot = 11 übersprungen je Nicht-Chromium-Projekt (Matrix). Nach der Umstellung kein Produktfehler: chromium 11/11, firefox 11/11, webkit 11/11, mobile-safari 11/11 (natives Backend, je Lauf frische SQLite, Vite-Dev). vitest 562 grün, `npm run check` 0 Fehler 0 Warnungen.
- Grenzen: Passkey-Ablauf weiter nur in Chromium (Sitzung wird übernommen); Linux-/Docker-Lauf der neuen `MULTI`-Einträge erst mit dem CI-Workflow `e2e.yml` nach dem Push belegt; keine echten Geräte, mobile-chrome nicht gelaufen.

## Nachtrag 24.11.2026 (03:50): Brain-Vollmacht: Projektfreigaben eigener Verbindungen per MCP (Karte E71B0FF1; kein Deploy)

- Ziel (Lino): Die Verbindung "Wächter (Mac)" sieht Formular Backend, CarbStock und GearFlow nicht und weckt das Brain dort nicht; „Du sollst die Freigabe selber erteilen können als Brain (über die Vollmacht)“.
- Umgesetzt: MCP `list_connections` (`projects:read`) und `set_connection_projects {grantID, addProjectIDs?, removeProjectIDs?, quote}` (`projects:write`) für eine Verbindung mit aktiver Vollmacht; Wirkung nur auf Projekte der eigenen Vollmacht und auf andere Verbindungen derselben Person. Fachlogik `Sources/TodoKit/Connections/MandatedConnectionService.swift`, Tools `Sources/TodoKit/MCP/MCPConnectionTools.swift`. `WorkflowService.brainAuthority` ruft jetzt die verallgemeinerte `lockedBrainAuthority` (mehrere Projekte, Ziel-Grants in aufsteigender Id-Reihenfolge unter `FOR UPDATE` nach dem Mandat). Prüfreihenfolge: Argumente, eigene Verbindung 403, fremd/unbekannt 404 (ununterscheidbar), widerrufen 409, keine Vollmacht 403, Projekt außerhalb 403 (nichts teilweise), Zitat 400, Leserechte 404, `projects_required`; idempotent.
- Audit: neue Tabelle `brain_connection_audits` (Migration `CreateBrainConnectionAudits`, additiv), eine Zeile je tatsächlich geänderten Projekts mit Zitat, handelnder und geänderter Verbindung, gleiche Transaktion. `GET /v1/settings/brain-mandate/audit` mischt beide Tabellen (`taskID` optional). PWA-Protokoll kennt die neuen kinds (`web/`, Anpassung ohne Testlauf, siehe Grenzen).
- Entscheidungen (ADR 0032, Nachtrag 24.11.): eigene Tabelle statt `task_id` nullable (SQLite kann Spalten nicht lockern, additiv ist sicherer); Mandat allein genügt (keine zusätzliche Schnittmenge mit der Grant-Liste des Brains); Ziel-Fehler vor Vollmachtsprüfung; keine Bestätigungsanfrage (Vollmacht plus Zitat ersetzen sie, wie `decide_review`).
- Tests: rot 95c4411 (23 von 23 laufenden Tests rot, "Unknown tool"; 1 MariaDB-Test auf SQLite übersprungen), grün 04812ab (`ConnectionProjectsByMandateTests` 24 SQLite, 25 MariaDB inkl. Deadlock-Test mit gegenläufigen Aufrufen und Migrations-Revert/Prepare). Volle Suite `swift test` (SQLite): 800 Tests, 21 übersprungen, 0 Fehler (342 s). MariaDB (`TODO_TEST_DB=todo_test_e71b0ff1`, `--no-parallel`, Filter BrainMandate|ConnectionProjectsByMandate|ConnectionTests|CommandCenterTests|MCPAccountToolsTests|ChatThreadTests): 74 Tests, 0 Fehler. E2E `scripts/connection-projects-e2e.sh` (echtes natives Backend, Scratch-SQLite, zwei Konten, OAuth-Token für Brain, Wächter und fremde Verbindung, 25 Prüfungen ok) als CI-Schritt "Connection projects E2E".
- Doku: ADR 0032 Nachtrag 24.11.2026 (Sicherheitsüberlegung, Angriffsfläche, offene Lücken), Handbuch 1.39.0 (docs/agent-manual.md + Embed, Versionstests angehoben), `docs/MCP-PARITAET.md`, `docs/BRAIN-VERBINDUNG.md` (Abschnitt 5: Wächter freigeben), `contracts/connections.yaml` 1.3.0 (`x-mcp-tools`, Audit-Kinds).
- Grenzen/offen: (1) Kein Eintrag in Aktivität/Feed mit Label „Brain im Auftrag von <Name>“: `activity_events.task_id` ist Pflicht, eine kartenlose Projektaktivität gibt es nicht (ADR: offene Lücke, Protokoll in den Einstellungen ist der Nachweis). (2) PWA-Anpassung (`BrainMandatePage.svelte`, `brainMandate.ts`, de-brain-mandate.ts, vitest `brainMandate.test.ts`) ist ohne `npm install` nicht gelaufen: weder vitest noch svelte-check noch Playwright geprüft; Lino/Hauptsession soll `cd web && npm test -- tests/brainMandate.test.ts && npm run check` ausführen. (3) E2E nur gegen SQLite; MariaDB über die Swift-Tests. (4) Kein Push, kein Deploy; nach dem Deploy `App migrate --yes` (neue Tabelle), und die Brain-Verbindung braucht die Scopes `projects:read` und `projects:write` (sonst einmal neu anmelden) und die Projekte in ihrer Vollmacht. (5) Das Todolino-Board war für diesen Agenten nicht erreichbar (keine Todolino-Werkzeuge im Katalog); `post_progress`/`record_sync` zu E71B0FF1 durch die Hauptsession.

## Nachtrag 24.11.2026 (01:35): Datenexport nur mit aktuellem Zugriff auf Kommentare (Karte 3C2E7F9D; kein Deploy)

- Ziel: `GET /v1/me/export` exportierte Aufgaben- und Projektkommentare nach Autor, ohne Zugriffsprüfung; wer den Zugriff auf ein Projekt verloren hat, bekam seine alten Kommentare dort weiter im Export (Fund beim Gegenlesen der Karte 5C41205D, Fix 571bf09 deckte nur Projekte und Aufgaben ab).
- Umgesetzt (`Sources/TodoKit/Maintenance/AccountLock.swift`): Kommentare werden nur exportiert, wenn ihr Projekt in `readable` liegt (dieselbe Menge wie bei Projekten und Aufgaben); Aufgabenkommentare über das Projekt der Aufgabe (in 500er-Blöcken nachgeschlagen), Projektkommentare direkt. Vertrag `contracts/admin-settings.yaml` ergänzt.
- Tests: rot 5a13b14 (`AccountLockTests.testExportOmitsCommentsWithoutCurrentAccess`: entzogenes Projekt, Aufgaben- und Projektkommentar standen im Export; Gegenprobe: Kommentare im geteilten Projekt bleiben). Bestehender Test `testExportContainsOnlyOwnDataAndNoSecrets` hatte den Fehler festgeschrieben (Kommentar auf Aufgabe im fremden Projekt ohne Freigabe wurde erwartet) und kommentiert jetzt auf einer eigenen Aufgabe. Grün im Folgecommit.
- Entscheidung: Wer ein Projekt nur noch lesen darf, exportiert seine Kommentare dort weiter (gleiche Regel wie Aufgaben: lesbar genügt); kein Zugriff heißt kein Export.

## Nachtrag 24.11.2026 (01:20): Betreiberbefehle mit --yes (Karte 300B3A20; kein Deploy)

- Ziel: `App settings rotate-key --yes` und `App push-test <konto> --yes` laufen wirklich (ConsoleKit verbraucht `--yes`/`-y` und setzt nur `console.confirmOverride`; das eigene `@Flag` sah nie `true`, beide Befehle brachen immer mit `confirmation_required` ab; laut KONFIGURATION.md war die Schluesselrotation so live nicht lauffaehig).
- Umgesetzt: `CommandContext.isConfirmed(_:)` (`Sources/TodoKit/Maintenance/CommandConfirmation.swift`, `flag || console.confirmOverride == true`) in `RotateSettingsKeyCommand`, `PushTestCommand` und `DeleteAccountCommand`. Ohne `--yes` bleibt es bei `confirmation_required` (auch mit `--no`).
- Tests: `OperatorCommandYesFlagTests` (4, laufen ueber `Console.run`, also den echten ConsoleKit-Weg): rot c2a8d57 (2 rot: rotate-key --yes, push-test --yes mit `confirmation_required`; 2 Gegenproben gruen), gruen im Folgecommit. E2E `scripts/operator-commands-e2e.sh` (echtes `App`-Binary, vier Pruefungen): ohne Fix bricht es bei `rotate-key --yes` ab, mit Fix 4/4 gruen; als CI-Schritt "Operator commands E2E (--yes)".
- Doku: KONFIGURATION.md und PUSH-EINRICHTUNG.md/BETRIEB.md nennen `--yes` bereits richtig, kein Aenderungsbedarf ausser dem Hinweis `-y` in KONFIGURATION.md.
- Grenze: `push-test` mit echtem Versand ist weiter nicht gegen Apple geprueft (Test nutzt MockAPNs; E2E endet absichtlich bei `push_disabled`).

## Nachtrag 24.11.2026 (00:20): Kontolöschung: fremde Unterprojekte und Team-Gründer (Karten BCA27B3D, 69439B31; kein Deploy)

- Ziel: `App delete-account` darf keine Unterprojekte anderer Konten mitlöschen und nicht an `sharing_teams.founder_id` scheitern (Funde aus dem Gegenlesen der Karte 5C41205D).
- Umgesetzt (`Sources/TodoKit/Maintenance/AccountDeletion.swift`): Vor dem Löschen eines Projekts hängt `liftSurvivors` alle bleibenden Kinder (auch über gelöschte Zwischenprojekte hinweg, mit eigenem Teilbaum, Version +1) auf das Elternprojekt des gelöschten; bei Kettenlöschung wandern sie in der nächsten Runde weiter, sonst auf die oberste Ebene. Teams mit dem Konto als Gründer: Gründerrolle an das erste akzeptierte Mitglied (Admins zuerst, dann Id), das Mitglied wird Admin; ohne weiteres akzeptiertes Mitglied wird das Team samt Grants entfernt, Projekte mit Team-Eigentum fallen auf den Ersteller zurück. Ausgabe nennt `teams`.
- Zusatzfund und Fix: ConsoleKit verbraucht `--yes`/`-y` selbst (setzt nur `console.confirmOverride`), das eigene `@Flag(name: "yes")` sah nie `true`; `delete-account --yes` brach daher immer mit `confirmation_required` ab. Jetzt `signature.yes || confirmOverride == true`. Gleicher Fehler bei `settings rotate-key` und `push-test`: behoben mit Karte 300B3A20 (siehe Abschnitt unten).
- Tests: rot 18b987d (SQLite: FOREIGN KEY constraint failed bzw. Unterprojekt fehlt; MariaDB: "Cannot delete or update a parent row" bzw. dasselbe), grün 6a2d62a (`AccountDeletionTests` 3/3 SQLite und MariaDB). E2E `scripts/account-deletion-e2e.sh` (echtes Backend, Scratch-SQLite, drei Konten, REST und echter `delete-account --yes`): 13 Prüfungen grün; ohne die beiden Fixes rot (Löschung bricht mit FOREIGN KEY ab). Als Schritt "Account deletion E2E" im CI-Job `backend`. `swift test` SQLite 770 Tests, 20 uebersprungen, 0 Fehler.
- Entscheidungen (am Board protokolliert): fremde Unterprojekte werden umgehängt statt übertragen; neuer Gründer wird immer Admin (ein Gründer ist nicht entfernbar und Admin); verwaiste Teams werden gelöscht.
- Grenzen: Der E2E laeuft nur gegen SQLite (MariaDB ueber die Swift-Tests); die CI-Variante im Linux-Container (apt-Pakete) ist erst mit dem Push belegt. Eine Selbstbedienungsroute zur Kontolöschung gibt es weiterhin nicht (bleibt offen in ARBEITSPLAN).

## Nachtrag 23.11.2026 (19:35): Ausgehender Webhook fuer Personenaktionen (Karte 06EB19A3; kein Deploy)

- Ziel: Todolino ruft serverseitig die von der Person hinterlegte https-Adresse auf, wenn die Person selbst handelt (Frage beantwortet, Review entschieden, Kommentar, Karte angelegt/verschoben/Status), fuer alle ihre Projekte ausser den ausgeschlossenen; Nutzlast nur `{event, anzahl, kinds}`. Damit kann der Waechter-Weckruf nach dem Deploy abgeschaltet werden.
- Umgesetzt: ADR 0035 (12cd57c); Server `Sources/TodoKit/Webhook` + Vertrag `contracts/webhook.yaml` 1.0.0 (da36fcb rot 51 von 60, 55f3bd3, 2697c0f); PWA Einstellungen -> Webhook (711da7d, Screenshots `docs/screenshots/webhook-einstellungen-{hell,dunkel,320}.png` angesehen); Handbuch 1.38.0 + MCP-Paritaet (49f13b0); Security-Review `docs/SECURITY-REVIEW-WEBHOOK.md` mit Behebung (0e1a3d5 rot 18 von 78, 46f66ee, b3fb178, 81743ab).
- Eckpunkte: nur REST mit Personen-Sitzung (kein MCP-Weg); Adresse und Signaturgeheimnis AES-GCM, nie ausgegeben, nur Maske; nur https, nur Port 443, SSRF-Schutz strict beim Speichern und bei jeder Zustellung, Adresse festgenagelt, keine Weiterleitungen, 10 s; Buendeln 60 s ohne Sperre; Backoff, Abschaltung nach 10 Fehlbuendeln; Protokoll, Test senden; Ausschlussliste.
- Tests (selbst nachgelaufen, main 81743ab): `swift test` SQLite 759 Tests, 20 uebersprungen, 0 Fehler; `TODO_TEST_DB=todo_test_wh4 swift test --no-parallel --filter Webhook` MariaDB 80/80; Worker meldet MariaDB-Gesamtsuite 759/0 Fehler; vitest 549, svelte-check siehe Karte. CI auf 711da7d: CI, Docker, E2E "OK (51 runs)" (webhook-settings 12/12); Pages rot = bekannter GitHub-Fehler.
- Nach dem Deploy: `App migrate --yes`, `SETTINGS_ENCRYPTION_KEY` muss gesetzt sein, dann in Einstellungen -> Webhook die T3-Adresse hinterlegen, "Test senden", danach den Waechter-Weckruf abschalten. Offen: echtes TLS gegen den echten Empfaenger erst live belegbar; ob T3 die Signatur prueft, unbekannt.

## Nachtrag 23.11.2026 (14:30): Brain-Vollmacht je Verbindung statt je Person (Karte 2280A2F1; kein Deploy)

- Ausloeser (Lino): Codex und das Brain sollen beide eine Vollmacht bekommen; bisher `unique(user_id)` in `brain_mandates`, also eine Vollmacht je Person.
- Umgesetzt: Migration `BrainMandateGrantUnique` (`unique(user_id, grant_id)`, bestehende Vollmacht bleibt; SQLite baut die Tabelle um, MariaDB legt den neuen Index vor dem Entfernen des alten an). REST: `GET` liefert `{mandates: [...]}`, `PUT` setzt je Verbindung, `DELETE /v1/settings/brain-mandate/{grantID}` widerruft eine, `DELETE` ohne Id widerruft alle. `brainAuthority` sperrt und prueft nur das Mandat der entscheidenden Verbindung (ADR 0032 unveraendert: eigene Reviews/Fragen gesperrt, Zeilensperre, Zitat, Audit). `brainRecommended` folgt allen Mandaten. PWA-Seite als Liste. Manual 1.37.0, Vertrag connections 1.2.0, ADR-Nachtrag, BRAIN-VERBINDUNG.md.
- Beleg rot vor Fix: Stub-Migration, 12 Fehlschlaege (Migrationstest, Zwei-Verbindungen-Tests, Widerruf je Grant, Listenform); PWA 5 vitest rot. Danach gruen: Mandate-Tests 78 (2 uebersprungen), Migrationstests 2/2, vitest 514, svelte-check 0 Fehler, Chromium-E2E `brain-mandate` 10/10, Screenshots in `docs/screenshots/brain-mandat/` (hell/dunkel, Desktop/Handy, neu `*-zwei-vollmachten.png`) angesehen.
- Korrektur (Brain-Validierung rot): Der MariaDB-Pfad der Migration scheiterte ("Can't DROP INDEX `uq:brain_mandates.user_id`"): Fluents MySQL-Treiber hasht Constraint-Namen, der Index heisst z. B. `3fc6f95c...`. Jetzt wird der echte Indexname per information_schema ermittelt, der neue Index zuerst angelegt, der alte danach entfernt; wiederholbar, auch revert. Beleg: `scripts/test-mariadb.sh` ganze Suite 677 gruen, 0 rot (vorher 598 Fehler); SQLite-Suite 659 gruen, 0 rot. Lehre: Migrationen immer auch gegen MariaDB pruefen.
- Grenzen: GitHub Actions kontoweit gesperrt, daher keine CI. Das Altfeld `mandate` im GET entfaellt (Apple-Repo nutzt es nicht, per grep belegt).
- Nach dem Deploy: `App migrate --yes`, dann in Einstellungen -> Brain-Vollmacht je Verbindung (Brain, Codex) eine Vollmacht mit eigener Projektliste erteilen; die bestehende bleibt.

## Nachtrag 23.11.2026 (10:50): Passkey-Haenger "invited person" belegt und behoben (Karte 188D611F; kein Deploy)

- Ursache (Testfehler, kein Produktfehler): "Teams" steht in der Hauptliste der Seitenleiste (nicht unter "Mehr") und traegt ein Badge mit den offenen Einladungen, der Name lautet dann "Teams 1". Der Locator `name: 'Teams', exact: true` aus 43a9aea fand ihn nur, solange die Einladung noch nicht geladen war. Die Diagnose zeigte es: `moreExpanded` wechselt, `targetCount=0`, Pfad /for-you.
- Beleg: 20 Linux-Laeufe passkey-flow (Image sha-43a9aea, `PW_CPUS=1`, Trace bei Fehler): 9 gruen, 11 rot; davon 5x genau dieser Schritt. Mit Fix (Regex `/^Teams( \d+)?$/`, wie `nav`): 12 Laeufe, 11 gruen, 0x dieser Schritt.
- Rest unter CPU=1: je ein anderer Test mit dem 5-s-Expect-Timeout (u. a. Test 7 einmal: der `PUT` der Meilenstein-Zuordnung dauerte 5125 ms laut Trace, danach lief die UI korrekt weiter; Last, keine Logik). Auf dem CI-Runner bisher 50/50 gruen. Keine Timeouts erhoeht, um nichts kuenstlich gruen zu machen.
- `passkey-flow` bleibt beratend bis mehrere Runner-Laeufe in Folge gruen sind.

## Nachtrag 23.11.2026 (spaeter): Diagnose fuer den Passkey-Haenger (Karte 188D611F; kein Deploy)

- Umgesetzt: `web/e2e/support/sidebarStep.ts` (`openViaMore`, `sidebarState`). Der Schritt "Mehr" -> "Teams" im Gast-Browser von `passkey-flow` nutzt ihn. Bei einem Fehlschlag nennt die Fehlermeldung je Versuch (letzte 5) und am Ende: Pfad (ids durch `:id` ersetzt, ohne Query), Viewport, Anzahl/`aria-expanded`/Enabled von "Mehr", Anzahl/Sichtbarkeit von "Teams", Zahl der Navigationen, offenen Dialoge, `aria-busy`-Elemente, `readyState`, Zeit seit Start. Nur Zahlen, Flags und Pfad: keine Texte, Namen, Tokens oder ids.
- Nachweis: neue Spec `sidebar-diagnostics.spec.ts` (Erfolgsfall; Fehlerfall mit absichtlich fehlendem Ziel: Felder in jedem Versuch vorhanden, kein Anzeigename, keine ids in der Meldung). 2/2 Laeufe gruen, `passkey-flow` lokal gruen, svelte-check 0 Fehler. Die Spec laeuft in der CI automatisch in Chromium mit.
- Erster Nutzen schon im Probelauf: im ersten Versuch war die Seitenleiste noch gar nicht gerendert (`moreCount=0 navs=0`, `readyState=complete`); der alte Code klickte dann bis zum Timeout auf ein nicht vorhandenes Element. Das ist ein plausibler Kandidat fuer den Haenger, aber kein Beweis: erst die naechste Fehlermeldung aus der CI bestaetigt oder widerlegt ihn.
- `passkey-flow` bleibt beratend (`ADVISORY` in `scripts/e2e-ci.sh`), bis es ueber mehrere CI-Laeufe in Folge gruen war oder die Ursache aus einer Fehlermeldung belegt ist. Keine Endlosschleife: kein weiterer Schleifenlauf noetig, die Diagnose wartet auf den naechsten natuerlichen Fehlschlag.

## Nachtrag 23.11.2026: card-detail-Race behoben, Passkey-Hänger nicht gefangen (Karte 188D611F; kein Deploy)

- Ausgangslage: E2E auf dem Runner fuer b613bbc rot (`card-detail`); meine Rueckstufung von `card-detail` auf "hart" am 22.11. war zu frueh (1 gruener Runner-Lauf reichte nicht, die Rate liegt unter Last bei etwa 1 von 3). VM-Platz vorher: 12,2 GB frei (von 58,9 GB), nichts geloescht; Linux-Logs/Traces unter `~/.cache/e2e-linux` (152 MB).
- Reproduktion: `PW_CPUS=1 scripts/e2e-linux.sh ... card-detail 12` (CPU-Drosselung bildet den langsameren Runner nach): 4 von 12 rot. Zwei Ursachen, beide per Trace belegt:
  1. Test `composer ...`: `isVisible()` auf `project-tabs` direkt nach `goto` ist eine Momentaufnahme; bis die Prefs geladen sind zeigt die App die Management-Ansicht und verlaesst sie danach fuer klassische Projekte wieder (3 von 4 Roten). Jetzt immer explizit umschalten.
  2. **App-Race** (Test `board and list`, 1 von 4): `GET /v1/me/project-prefs` bei 6803 ms, `PATCH` mit `view: board` bei 6804 ms, am Ende die Listenansicht. `reloadPrefs`/`refreshPrefs` uebernahmen die Antwort eines vor dem lokalen Schreiben gestarteten Lesens und ueberschrieben den optimistischen Wert (Server bearbeitet beides gleichzeitig). Fix in `workspace.svelte.ts`: Eintraege von Projekten, die nach Start des Lesens lokal geschrieben wurden, bleiben erhalten. Unit-Test `tests/prefsRace.test.ts` (ohne Fix rot, `list` statt `board`). Einschraenkung: der Unit-Test belegt den Mechanismus, die genaue Reihenfolge der zwei Lesevorgaenge aus dem Trace liess sich im E2E nicht deterministisch nachstellen (lokal laedt die Projektseite ihr zweites Lesen erst nach dem PATCH).
- Beleg: Linux-Container gegen Image b2d4129, CPU 1: `card-detail` 12/12 gruen (vorher 8/12); Runner-Lauf E2E b2d4129 "OK (49 runs)" ohne beratende Meldung; vitest 514 gruen, svelte-check 0 Fehler.
- **Passkey "invited person" (Auftrag): nicht gefangen.** Begrenzt: 14 Linux-Laeufe mit `PW_CPUS=1`, `--trace=retain-on-failure`, Zeitlimit 25 min, Image b613bbc: 14/14 gruen, keine Traces. Zusammen mit den frueheren Schleifen (ca. 2 Haenger in ca. 55 Linux-Laeufen ohne Drosselung) ist die Rate zu niedrig, um sie mit kleinem Budget zu fangen; Drosselung erhoeht sie nicht erkennbar. Keine Ursache behauptet. `passkey-flow` bleibt in `scripts/e2e-ci.sh` beratend. Naechster Schritt, falls gewuenscht: die Sidebar-Menue-Logik ("Mehr" -> "Teams") im Gast-Browser mit einem Diagnose-Log im Test (Zustand von `aria-expanded` und Sichtbarkeit vor jedem Versuch in die Fehlermeldung) laufen lassen, damit der naechste seltene Hänger in der CI-Ausgabe selbst Kontext liefert.

## Nachtrag 22.11.2026 (Nacht): Flakes unter Linux reproduziert und nach Ursache behoben (Karte 188D611F; kein Deploy)

- Docker-VM geprueft: 16,0 GB frei von 58,9 GB, 4 GB RAM, 2 CPUs; nichts geloescht. Neu: `scripts/e2e-linux.sh <image> <spec> <n> [logdir]` (offizielles Playwright-Image 1.65.0, Backend-Image daneben, frische DB je Lauf, feste Laufzahl, ein Log je Lauf, `PW_ARGS=--trace=retain-on-failure` fuer Traces). Hinweis: auf dem Mac ist das Linux/arm64, die CI ist amd64; Rendering/Scrollbalken wie CI, Zeitverhalten anders. Log-Ordner muss in die VM eingebunden sein (`~/.cache/e2e-linux`, `/private/tmp` ist nicht eingebunden).
- Ergebnis je Spec (Linux, Chromium, begrenzt): `card-detail` 0/8 gruen vorher, `calendar` 7/8 bzw. 9/14 und 6/8, `passkey-flow` 6/6 bis 15/20 mit je 1 bis 3 Rot, jedes Mal ein anderer Test.
- **card-detail 320 px** (deterministisch unter Linux): Das Fenster ist 305 px breit, weil `html { scrollbar-gutter: stable }` unter Linux 15 px fuer den klassischen Scrollbalken reserviert; `documentElement.clientWidth` zeigt trotzdem 320. Verhalten beabsichtigt, Test massstab war falsch (jetzt `body.clientWidth`). Meine fruehere Erklaerung ("Seite 305 px breit") war ungenau. Linux 3/3 gruen.
- **calendar "dragging from the sidebar"** (1 von 8 rot, 09:15 statt 09:00): Das Wochenraster scrollt nach dem Laden auf 07:00 und das ist unter Linux animiert (Trace: scrollTop 302 bis 340 waehrend des Drags); der Test misst das Ziel mitten in der Bewegung. Fix: `gridSettled()` wartet auf ruhige Scrollposition. Linux 14/14 gruen (vorher 5/14 rot mit Instrumentierung).
- **passkey-flow "planning form"**: `waitForResponse(url.includes('/v1/planning/tasks/'))` traf auch `.../dependencies` (gleiche Millisekunde) -> `stored.task` undefined. Matcher auf genau die Task-URL (2 Stellen).
- **passkey-flow "sidebar order"**: Test bricht `/v1/projects` und `/v1/sync/wait` per `route.abort()` ab; danach baut jeder fehlschlagende Refresh den Banner neu, der Klick auf "Abbrechen" findet nie ein stabiles Element (90 s). Fix: erst `unroute`, Klick tolerant.
- **Produktfehler (Ursache der Zyklus-Meldung aus der CI)**: Trace zeigt: 22 ms nach dem 422 laedt der Live-Refresh die Aufgabenliste neu, danach laufen die Lader des offenen Details (Labels, Kriterien, Anhaenge, Aktivitaet, Kommentare, Meilenstein) erneut, weil ihr Effekt `taskID={task.id}` ueber das Objekt `task` liest; jedes `attempt()` leert die globale Meldung. Gleiche Fehlerklasse wie der fruehere Fix (7 Komponenten); jetzt `$derived`-Schluessel in 6 weiteren Komponenten. Regressionstest `notice-stability.spec.ts` (ohne Fix rot: 2 Nachlader, mit Fix 0).
- **Offen / nicht belegt**: "invited person" haengt gelegentlich 90 s im Klick "Mehr" -> "Teams" im Gast-Browser (2 von ca. 40 Linux-Laeufen). Hypothese "Mehr schon offen" widerlegt (in 15 Diagnose-Laeufen immer zu). Schritt jetzt zustandsbasiert mit Wiederholung; 15/15 gruen, aber bei dieser Rate nicht beweiskraeftig.
- **Beleg mit den Komponenten-Fixes (Image sha-810e840)**: Linux-Container `notice-stability` 3/3, `card-detail` 4/4, `calendar` 8/8, `passkey-flow` 15/15 gruen; Runner-Lauf der CI (E2E, 49 Laeufe) gruen ohne beratende Meldung. Folge: `calendar` und `card-detail` zurueck aus der beratenden Stufe in `scripts/e2e-ci.sh` (hart); `passkey-flow` bleibt beratend wegen "invited person".
- (Vorgaengerhinweis) Die Linux-Laeufe davor liefen gegen das Bundle im Image b64438b (ohne Komponenten-Fixes); die Komponenten-Fixes werden mit dem naechsten Image und den CI-Laeufen belegt. Die Stufe "beratend" bleibt bis dahin unveraendert.

## Nachtrag 22.11.2026 (spaet): E2E-Abdeckung ausgeweitet, drei echte Fehler gefunden (Karten CB70D313, 188D611F; kein Deploy)

- Ziel: Die E2E-Suite soll komplett gegen das veroeffentlichte Image laufen (nicht nur die vier neuen Specs). Probelauf aller Specs einzeln in Chromium gegen `sha-9d93483` (frische DB je Spec): 32 von 34 gruen, danach alles mehrfach wiederholt.
- Gefunden und behoben (je mit Beweis, vorher rot, nachher gruen):
  - **Produktfehler Repository-/Sync-Detail:** `SyncDetail.svelte` setzte das Eingabefeld "veraltet nach (Tage)" bei jedem stillen Nachladen auf den Serverwert zurueck und loeschte eine gerade getippte Eingabe. Ausloeser war mein stilles Nachladen (5e609bd), der Effekt haengt jetzt am Zahlenwert (`serverDays`) statt am Objekt. Neuer Test in `repo-line-refresh.spec.ts` (rot: "9" wurde zu "3"). Erklaert den Restflake in `passkey-flow` "sync freshness chips" (4 von 25 Laeufen rot, nach dem Fix 0).
  - **Produktfehler Kalender:** `CalendarView.svelte` leerte die Versionstabelle, bevor das Neuladen fertig war; eine zweite Pfeiltaste in diesem Fenster sendete die alte Version (409, Karte bewegte sich nicht). Jetzt wird erst nach dem Laden geleert. Neuer deterministischer Test (Neuladen 2 s verzoegert; vorher rot) und `unrouteAll` im `afterAll` gegen "route.fetch: Test ended".
  - **Veraltete Specs:** `settings-hub` (festes 25/12 Karten, jetzt aus der Navigation gezaehlt, Brain-Vollmacht-Eintrag war dazugekommen), `question-overflow` (Zeitzeile mit `truncate` wurde als Ueberlauf gezaehlt), `passkey-flow` Timeout 30 s auf 90 s.
- Wiederholungen lokal (Chromium, frische DB je Lauf): `calendar` 20/20 gruen, `passkey-flow` 24/25 (der eine rote Lauf lief parallel zu svelte-check und vitest), `repo-line-refresh` 3/3. `svelte-check` 0 Fehler, `vitest` 512 gruen.
- `scripts/e2e-ci.sh` ohne Argumente: die fünf Mehrbrowser-Specs (Chromium, Firefox, WebKit; seit 24.11. mit menus-and-modes) plus `repo-line-stability` und jede weitere Spec in Chromium, automatisch aus `web/e2e/*.spec.ts` ermittelt (neue Specs laufen ohne Pflege mit). Nicht dabei: `mail`, `server-settings` (brauchen SMTP-Senke und Sonderkonfiguration), `review-variants-demo` (erzeugt nur Bilder). Workflow-Limit 60 min.
- Erster Lauf des erweiterten Workflows auf GitHub (60a7e41, 48 Laeufe): 43 gruen. Rot: vier Specs mit festem Screenshot-Pfad unter `/private/tmp/claude-501/...` (EACCES auf dem Runner; jetzt `os.tmpdir()`) und `question-overflow` (ein `svg` ragt unter Linux um 2 px aus der Karte bei 320 px und 200 % Schrift, auf dem Mac nicht nachstellbar; Diagnose im Fehlertext erweitert, Testausgaben je Lauf in eigenem Ordner, damit das Artefakt auch bei rotem Lauf Spuren enthaelt).
- Zweiter Lauf (4e1b07f, 48 Laeufe): 45 gruen, Artefakte mit `error-context.md` liegen jetzt vor. Befunde: (1) `question-overflow`: der Button "Karte oeffnen" in `QuestionAnswer.svelte` war bei 200 % Schrift breiter als sein Container, das Chevron-Icon ragte 2 px heraus (echter kleiner Layoutfehler, jetzt `min-w-0`/`truncate`/`shrink-0`); (2) `card-detail` 320 px: Unter Linux ist die Seite wegen des klassischen Scrollbalkens 305 px breit, der Test erwartete 318 bis 320 (jetzt relativ zu `clientWidth`); (3) `passkey-flow` "recurrence ... dependencies": die Zyklus-Meldung (`notice`, "Kreis") war nach 5 s nicht da, Seitenzustand zeigt "Keine Voraussetzungen" und "Putzen" noch gewaehlt. Hypothese (nicht bewiesen): jedes `attempt()` leert beim Start die globale Meldung, ein spaeter stiller Ladevorgang (Live-Hinweis nach der ersten Abhaengigkeit) kann sie wegwischen. Das ist genau der Flake von Karte 188D611F, bleibt offen.
- Dritter Lauf (8a6b859): 46 von 48 gruen; rot nur `calendar` (Ziehen aus der Seitenleiste landet unter Linux bei 09:15 statt 09:00) und `card-detail` ("board and list" Timeout, vorher ein anderer Test), also unter Linux wechselnde Tests. Ohne Linux-Browser lokal nicht eingrenzbar. Deshalb gibt es in `scripts/e2e-ci.sh` eine Stufe **beratend** (`ADVISORY`: `calendar`, `card-detail`, `passkey-flow`): sie laufen und werden gemeldet ("E2E ADVISORY ..."), lassen den Lauf aber nicht rot werden; alle anderen Specs bleiben hart. Aus der Liste nehmen, sobald eine Spec mehrfach in Folge auf dem Runner gruen war. Naechster Schritt dafuer: Linux-Reproduktion (Playwright-Container) oder Trace-Auswertung aus den Artefakten.
- Pages-Workflow 8a6b859 rot ("Found 0 artifact(s)" in `deploy-pages`, obwohl `upload-pages-artifact` das Artefakt angelegt hat; Neustart und `workflow_dispatch` genauso): GitHub-seitig, Workflow unveraendert und vorher gruen. Nicht Teil dieser Aenderung, spaeter erneut anstossen.
- Offen: Lauf fuer den Folgecommit abwarten, `question-overflow` anhand der Diagnose klaeren (echter Ueberlauf oder Schriftmasse); einmaliger Hänger in `passkey-flow` "labels, planning" (Kriterium-Checkbox erschien nicht) unter Last, nicht reproduziert. `mail`/`server-settings` in der CI braucht SMTP-Senke als Service (eigene Karte). Volle MariaDB-Suite (D434B3FD) bleibt separat (Docker-VM-Platz).

## Nachtrag 22.11.2026: Playwright-E2E in der CI (Karten D434B3FD, 330C57F8, A7865053, DA09D11A; kein Deploy)

- Luecke: Die Playwright-Specs liefen in keinem Workflow (`ci.yml` nannte es nur im Kommentar); auch die neuen Specs `timestamps`, `repo-line-refresh`, `comment-limits`, `comment-compare` waren nur lokal belegt.
- Pruefung Kosten/Abhaengigkeiten: Repo ist oeffentlich (Actions-Minuten frei). Backend-Job 14 min, Docker-Build amd64 10,5 min (Swift-Release-Build). Ein eigener Swift-Build nur fuer E2E haette weitere 10+ min gekostet und waere nicht das, was ausgeliefert wird. Die Specs brauchen je Spec/Browser eine frische Datenbank (Bootstrap-Konto einmalig) und das gebaute PWA-Bundle.
- Loesung: neuer Workflow `.github/workflows/e2e.yml` (Trigger `workflow_run` nach erfolgreichem "Docker publish" auf main, dazu `workflow_dispatch` mit Image-Tag). Er zieht das soeben gebaute Image `ghcr.io/<repo>-backend:sha-<commit>` (kein Extra-Build, getestet wird genau das Auslieferbare), installiert Playwright (Chromium, Firefox, WebKit, gepinnte 1.65.0) und startet `scripts/e2e-ci.sh`: je Spec und Browser ein neuer Container mit SQLite in `/tmp`, `migrate`, `serve --env production`, Health-Warten, `npx playwright test`, Container weg. Kuratierte Liste (alle belegt stabil): `timestamps`, `repo-line-refresh`, `comment-limits`, `comment-compare` in allen drei Browsern, `repo-line-stability` in Chromium = 13 Laeufe. Traces/Screenshots der Fehlschlaege werden als Artefakt (7 Tage) hochgeladen. Das Ergebnis ist kein Gate fuer das Image (es ist schon veroeffentlicht), ein roter Lauf heisst "dieses Tag nicht deployen".
- Nachweis lokal: gegen das veroeffentlichte Image `sha-5e609bd` (Produktions-Bundle, Docker auf dem Mac): alle 13 Laeufe gruen in 153 s (`scripts/e2e-ci.sh ghcr.io/magicalwig34653/todo-backend:sha-5e609bd`). Gegenprobe gegen `sha-9cf5470` (vor den Fixes): `timestamps` und `repo-line-refresh` rot, Skript Exit 1, Container danach entfernt. `actionlint` und `shellcheck` sauber. Die Specs laufen damit erstmals gegen das Produktions-Bundle, nicht nur gegen Vite-Dev.
- Nachweis auf GitHub (22.11.): manueller Lauf `workflow_dispatch` (image-tag `sha-5e609bd`) gruen, 13 Laeufe, Runner-Image-Revision im Log geprueft. Der automatische `workflow_run`-Lauf fuer 9e011e4 startete nach "Docker publish" von selbst und war rot: `comment-compare` in Firefox, "field not cleared" (Kommentar war gespeichert, das Feld wurde aber sofort nach der POST-Antwort gelesen, bevor die Oberflaeche es leerte; Test-Race, kein Produktfehler). Fix: `expect(field).toHaveValue('')` mit 5 s Wartezeit statt Einmal-Lesen (2 Stellen in `comment-compare.spec.ts`), lokal 3x Firefox gruen auf frischer DB. Der Lauf hat damit gleich seinen Wert gezeigt (flaky Spec auf langsamerem Runner gefunden).
- Grenzen: Der Workflow selbst ist nur ueber den Push belegbar (Ergebnis siehe Karte/naechster Nachtrag); `workflow_run` laeuft nur fuer main-Pushes, nicht fuer Pull Requests; amd64-Image im CI, lokal arm64; SQLite statt MariaDB (die MariaDB-/Mehrreplikat-Variante bleibt `scripts/e2e-stack/run.sh`, lokal); weitere Specs (card-detail, for-you, reviews-bulk u. a.) sind noch nicht in der Liste, weil nicht in allen Browsern einzeln belegt (Restflakes laut Karte 188D611F); Passkey-Specs laufen in Firefox/WebKit ueber die Chromium-Hilfssitzung (`support/session.ts`).

## Nachtrag 22.11.2026: Stilles Nachladen der Repository-Zeile (Karte `A7865053`, kein Deploy)

- Frage der Karte (Zeigt die Zeile nach einer Aenderung veraltete Daten?): **ja, belegt.** Die Zeile (`RepositoryLine`) las die Bindungen nur beim Mounten und beim Projektwechsel. Eine Bindung, die ein Agent, ein anderer Tab oder MCP anlegte, aenderte oder entfernte, erschien erst nach Neuladen. Zwei Ursachen: (1) Server: Bindungen (`ProjectRepositoryBinding`: binden, loesen, Schwelle, `record_sync`) schrieben als einzige Projektdaten keinen Live-Hinweis; das Live-Token blieb gleich, keine offene Ansicht wurde angestossen. (2) PWA: auch bei einem Hinweis lud die Zeile nichts nach.
- Fix: Server `registerLiveMiddleware` um `ProjectRepositoryBinding` ergaenzt (Hinweis in der Transaktion des Schreibers, wie bei Kommentaren). PWA: `RepositoryLine` abonniert den Live-Refresh (`startLiveRefresh`) und laedt still nach: kein Ladezustand, offene Formulare und Entwuerfe bleiben, ein Fehler behaelt die angezeigte Liste, nur eine geaenderte Antwort ersetzt die Daten, eine offene Loesen-Bestaetigung faellt weg, wenn die Bindung inzwischen weg ist. Der gesicherte Patch (`docs/patches/2026-11-12-refreshkey-uncommitted.patch`, `refreshKey` aus der Board-Zusammenfassung) ist damit **nicht noetig**: er haette nur bei einer Aenderung der flachen Zusammenfassung nachgeladen und haengt am selben fehlenden Hinweis. Datei bleibt als Vermerk liegen.
- Nachweis rot dann gruen: Swift `LiveRefreshTests.testTokenRisesForRepositoryBindingChanges` (binden, zweite Bindung, Schwelle, loesen) vorher rot (Token `l1.0.0` unveraendert, 4 Fehler), danach gruen. Neue Spec `web/e2e/repo-line-refresh.spec.ts` (4 Tests: Bindung woanders hinzugefuegt erscheint ohne Neuladen und ohne Ladezustand [MutationObserver zaehlt 0], woanders geloest verschwindet, offenes "Repository hinzufuegen"-Formular samt Text bleibt): vor dem Fix rot (1 statt 2 Zeilen nach 20 s), mit beiden Teilen Firefox, Chromium, WebKit je 4/4 gruen; Mutationsprobe: nur Server-Fix ohne PWA-Aenderung bleibt rot. Regression: `repo-line-stability.spec.ts` (Karte A9796ED2, CLS/Ladezustaende) Chromium und WebKit 2/2 gruen, `project-repository.spec.ts` Chromium 4/4 gruen (WebKit/Firefox ueberspringen wegen Passkey). Gates: `swift test` 652 bestanden, 20 uebersprungen, 0 Fehler; vitest 512/512; `npm run check` 0 Fehler.
- Nebenwirkung/Grenzen: `record_sync` loest jetzt wie jede Bindungsaenderung einen Live-Hinweis aus; offene Ansichten laden dann kurz nach (billig, nur geaenderte Daten ersetzen). Die Spec laeuft nicht in der CI (wie die anderen Playwright-Specs). Nicht geprueft: MariaDB-Lauf der Spec, mehrere Replikate, Firefox-Lauf der Regression `repo-line-stability`. Live greift der Server-Teil erst nach Linos Deploy; die PWA allein ohne den Server-Teil aendert nichts (Hinweis fehlt).

## Nachtrag 22.11.2026: Erstelldatum, Browser-E2E und Apple-Paritaet, Luecke im Server geschlossen (Karte `330C57F8`, kein Deploy)

- Abgleich: PWA-Anzeige (`72b5a6f`) war auf main, Browser-E2E und Apple-Paritaet offen; Zustaendigkeit lag bei der Hauptsession, kein Agent aktiv.
- **Befund (echter Fehler, vom Browsertest gefunden):** Die PWA liest `task.createdAt`/`updatedAt`, aber `TaskDTO` lieferte beides nie (nur Kommando-Zentrale-Karten, Fragen, Reviews, Kommentare hatten Zeiten). Die vitest-Tests der Zeit-Komponente nutzten erfundene Daten und blieben gruen; im echten Betrieb fehlten "erstellt" auf Board-Karten und im Task-Detail sowie "zuletzt geaendert" still (kein Fehler, nur leere Zeilen). Fix: `TaskDTO.createdAt`/`updatedAt` (additiv, optional; `contracts/openapi.yaml` Task). Wirkt auch auf Listen, Kontext, Unteraufgaben und MCP-Ausgaben von Aufgaben.
- Neu: `web/e2e/timestamps.spec.ts` (6 Tests: Aufgaben-Karte erstellt/zuletzt geaendert und Kommentarzeit, Frage gestellt/beantwortet, Review angefragt/entschieden, Board-Karte "erstellt" einzeilig, "Fuer dich" bei 320 px ohne Ueberlauf). Je `<time>`: `datetime` = exakter API-Zeitpunkt, relativer Text, Tooltip `dd.MM.yyyy, HH:mm:ss GMT+n` mit Berliner Wanduhr gegen den UTC-Zeitpunkt geprueft (unabhaengig von der Browserzone). Swift-Test `CollaborationTests.testTaskPayloadsCarryCreatedAndUpdatedAt` (Kontext und Liste).
- Rot dann gruen: Swift-Test vor dem Fix rot (`createdAt` fehlt), danach gruen; Spec vor dem Fix im Setup rot (API-Feld `task` fehlt), danach Firefox, Chromium, WebKit je 6/6 gruen (frisches natives Backend auf SQLite, Ports 28098/25198). Gates: `swift test` 651 bestanden, 20 uebersprungen, 0 Fehler; vitest 512/512; `npm run check` 0 Fehler.
- Apple (`todo-apple`, Branch `agent/apple-erstelldatum`, Details dort im STATUS): `TodoTask.createdAt/updatedAt`, `AuditTime.exact` (Berlin, gleiche Form wie PWA), `AuditTimeText` (relativ + genau per Tooltip, Langdruck, VoiceOver-Wert) an Karte, Frage, Review, Notiz, Kommentar; echter E2E gegen dieses Backend gruen.
- Offen/Grenzen: "beantwortet" zeigt die App nirgends (beantwortete Fragen werden dort nicht aufgelistet); Chromium/Firefox/WebKit-Desktop, kein echtes Geraet; Live greift erst nach Linos Deploy (Server noetig, sonst fehlen die Zeilen weiter); die Spec laeuft nicht in der CI (wie die anderen Playwright-Specs).

## Nachtrag 22.11.2026: Abgleich nach Linos Review-Annahmen (Board, Repos, CI), kein Deploy

- Angenommen (Board, 22.11. ca. 09:20): Glow-up W2 (Unterhaltung, Agentenstatus), W3 (Funktionsluecken), iOS-Absturz bei Benachrichtigung, Board einmal laden, Repository-Anzeige (A9796ED2, jetzt auf done gesetzt), Browser-Matrix. Review-Warteschlange leer, eine offene Frage (DA09D11A, wartet auf Lino).
- Repo-Stand: Hauptrepo main = origin/main `9cf5470`, CI, Pages und Docker publish gruen; Apple-main = origin/main `c7c7f66` (enthaelt glowup W2 bis W4, Review-Varianten, Rueckgaengig nach Neustart). Unmerged: Hauptrepo `agent/live-ansicht-backend` (Vorstufe, per Merge `506fcfd`/`4f85059` ersetzt, nicht loeschen ohne Lino), Apple `ui-audit` und `feature/*` (alt). Worktree `.claude/worktrees/agent-a7f11ed6c8a37aa9f` (Branch gemergt) hat uncommittete Aenderungen in STATUS.md und `repo-line-stability.spec.ts`: nicht angefasst, Lino/Brain entscheidet.
- Board bereinigt: verwaiste Claims auf Glow-up-Hauptkarte und W4 freigegeben. W4-Rest: reales macOS-Hauptfenster ansehen und Previews je Screen; danach neues Review.
- Bewusst nicht gemacht: TestFlight-Upload des aktuellen Apple-main (der Client setzt Server-Funktionen voraus, die live noch fehlen: Review-Varianten mit `undoUntil`, Live-Ansicht, Kalender; erst nach Linos Deploy), Server-Deploy, Branch-/Worktree-Loeschungen.
- Prioritaeten: (1) Linos Deploy des Standes ab `9cf5470` (Kommentarlimit-Fix, Review-Bug 7a1261b, Anhaenge-Fix); danach 23 Alt-Reviews bereinigen (6515CAFA) und TestFlight; (2) DA09D11A: Lino nach dem Deploy mit langem Aufzaehlungskommentar in Firefox gegenpruefen; (3) 330C57F8: Browser-E2E fuer die Erstelldatum-Anzeige und Apple-Paritaet; (4) W4-Rest; (5) A7865053 stilles Nachladen der Repository-Zeile.

## Nachtrag 22.11.2026: Kommentarfehler `DA09D11A`, zwei reproduzierte Fehlerbilder bei langen Texten behoben (Firefox, kein Deploy)

- Ausgangslage: Lino meldet Firefox, Kommentar "hat einfach nicht gespeichert", vermutlich viele Zeilenumbrueche/Aufzaehlungsstriche (Ergaenzung 22.11. ohne neue Fakten). Alle bisherigen Laeufe (Chromium, WebKit, Firefox 159, SQLite und MariaDB/nginx/HTTP2, Stand 1.28.0) waren gruen, aber keiner ging ueber 9 500 Zeichen: `comment-compare.spec.ts` endet dort, der Server erlaubt 10 000 (`CommentService.text`). Die Grenze wurde nie getestet.
- Reproduktion (neue Spec `web/e2e/comment-limits.spec.ts`, Firefox 159, echtes Formular, frisches natives Backend auf SQLite, vor dem Fix): (1) 10 001, 12 000 und 20 000 Zeichen: POST 400 `invalid_text`, die PWA zeigt nur "Etwas ist schiefgelaufen. Bitte versuche es erneut." (kein Hinweis auf das Limit), der Text bleibt im Feld, es wird nichts gespeichert. (2) **Serverfehler**: ein Kommentar mit genau 10 000 Zeichen aus Aufzaehlungszeilen mit Umlauten/Emoji (16 677 Byte JSON) wird mit 413 "Payload Too Large" abgelehnt, obwohl er innerhalb des Zeichenlimits liegt. Ursache: fuer REST ist kein Body-Limit gesetzt, es gilt Vapors Standard von 16 kB (nur MCP hat 8 MB). Umlaute zaehlen 2, Emoji 4 Byte; ASCII-Listen mit 10 000 Zeichen (rund 10,5 kB) trifft es nicht, deshalb war es mit den Testtexten unsichtbar. Der vorhandene Test `testMaximumLengthTextRoundTripsWithoutTruncation` schickt 20 000 Byte und blieb gruen, weil der In-Memory-Tester das Limit nicht erzwingt.
- Fix: `routes(_:)` setzt `app.routes.defaultMaxBodySize = "256kb"` (deckt 10 000 Zeichen im Worst Case mit JSON-Escapes; Uploads und MCP behalten eigene Limits). PWA: `describeError` kennt 413 und `invalid_text` mit eigenen deutschen Meldungen (`error.payload_too_large`, `error.invalid_text`: "Der Text ist leer oder zu lang. Kommentare duerfen hoechstens 10 000 Zeichen haben; dein Text steht noch im Feld.").
- Nachweis rot dann gruen: Swift-Test `CollaborationTests.testCommentWithinCharacterLimitIsNotRejectedForBodySize` (echter HTTP-Server `.running`, 17 kB Mehrbyte-Kommentar, 10 001 Zeichen = 400, 600 kB = 413) vor dem Fix 413 statt 201, danach gruen; vitest `etappe3.test.ts` (neuer Fall) vor dem Fix rot, danach gruen. Playwright `comment-limits.spec.ts` Firefox vorher Exit 1 (4 Abweichungen), nachher Firefox, Chromium, WebKit je 1/1 gruen; `comment-compare.spec.ts` Firefox 3/3 gruen (Regression). Gates: `swift test` 650 bestanden, 20 uebersprungen, 0 Fehler (die Zeile "no such table: sync_mutations" ist der bekannte Scheduler-Log nach Testende); vitest 512/512; `npm run check` 0 Fehler, 0 Warnungen.
- Grenzen / ehrlich: Dass Linos konkreter Kommentar ueber diese Grenzen ging, ist nicht belegt. Sein erster Text war laut Karte etwa 150 Zeichen lang und haette keines der beiden Fehlerbilder ausgeloest; die Karte bleibt offen, bis Lino bestaetigt (oder das Log eines fehlgeschlagenen POST zeigt 400 `invalid_text` bzw. 413). Der Hinweis "ein Fehler ist aufgetreten" passt zur generischen PWA-Meldung. Nicht geprueft: Firefox auf iOS/Android, Erweiterungen, Live-Proxy (Zoraxy) mit eigenem Body-Limit, MariaDB-Lauf der neuen Spec. Kein Zaehler am Eingabefeld und kein `maxlength` (haette beim Einfuegen still gekuerzt); das waere ein moeglicher naechster Schritt. Die Schwesterfelder (Kriterien, Projektkommentare) profitieren vom globalen Limit, sind aber nicht einzeln getestet.
- Deploy bleibt bei Lino: erst mit einem Image ab diesem Commit gilt der Fix live. Lehre: Grenzwerte des Servers (Zeichen und Bytes) gehoeren in jede Vergleichsmatrix; ein In-Memory-Test beweist keine Body-Limits.

## Nachtrag 20.11.2026 (Abend): Kommentarfehler `DA09D11A` im produktionsnahen Stack, Firefox, nicht reproduziert

- Auftrag (Lino): denselben E2E-Test ueber MariaDB und Proxy mit produktionsnaher Konfiguration, nur Testdaten, kein Live-Zugriff.
- Aufbau (`scripts/e2e-stack/`, neu): MariaDB 12.3 (utf8mb4_unicode_ci), 3 Replikate des veroeffentlichten Produktions-Images (`serve --env production`, PWA eingebaut, Migration vorher, wie `deploy/swarm/stack.yaml`), nginx davor (TLS selbstsigniert, HTTP/2, Round Robin, Timeouts 60 s, Body 16 MB, Puffer aus fuer `/v1/sync/wait`), `RP_ORIGIN=https://localhost:28111` (Secure-Cookies, SameSite=Strict, Origin-Pruefung `checkSameOrigin` aktiv). Start: `scripts/e2e-stack/run.sh <image-tag> [playwright-args]` (DB wird je Lauf neu angelegt, Stack danach entfernt). Live laeuft Zoraxy statt nginx und eine unbekannte MariaDB-Version; beides ist nur angenaehert. Teststuetze: `E2E_IGNORE_HTTPS_ERRORS=1` (Playwright-Config, `session.ts` reicht es an Helfer-Chromium und Zielbrowser).
- Ergebnis (`comment-compare.spec.ts`, unveraendert, 3 Tests = Karten-Chat 19 Faelle, Review-Chat 19 Faelle, Tastatureingabe 6 Faelle, Firefox 159): `sha-2722385` ueber HTTP (nginx, Port 28110) 3/3 gruen; `sha-2722385` ueber HTTPS/HTTP2 3/3 gruen (Wiederholung ueber `run.sh` ebenfalls, Exit 0); `sha-72b5a6f` (Stand des live laufenden Handbuchs 1.28.0, Image bestaetigt per `docker ps`) ueber HTTPS/HTTP2 3/3 gruen. Alle 44 Kommentar-POSTs je Lauf am Proxy 201, `Content-Type: application/json`, `Origin` = `RP_ORIGIN`, `Sec-Fetch-Site: same-origin`, groesster Body 9,6 KB; keine 4xx/5xx auf den Kommentarpfaden, keine Backend-Warnungen ausser dem erwarteten http-Issuer-Hinweis.
- Lesebefund: Der von Lino zitierte Text "ein Fehler ist aufgetreten" kommt weder in der PWA noch in der App vor. Die PWA zeigt: 403 "Dafuer fehlt dir die Berechtigung.", 429 "Zu viele Versuche...", 404, 422, 503, Netz "Der Server ist nicht erreichbar.", sonst (andere Status, Nicht-JSON-Antworten von Proxy/Edge, Fehler beim Verarbeiten der Antwort) "Etwas ist schiefgelaufen. Bitte versuche es erneut." Welche dieser Texte Lino sah, grenzt die Schicht ein (Berechtigung/Origin vs. Proxy/Edge vs. App).
- Nicht belegt / naechster fehlender Nachweis: (1) wortgenauer Text oder Screenshot der Meldung und Uhrzeit von Lino (grenzt die Schicht ein, ohne Live-Zugriff); (2) mit bestehender Freigabe: Zoraxy-/Backend-Log der fehlgeschlagenen `POST /v1/tasks/{id}/comments` (Status, Antwortkoerper, `X-Request-ID`); (3) Edge-Filter (Zoraxy, ggf. Cloudflare-WAF) auf Body-Muster als Hypothese, nicht lokal pruefbar; (4) Firefox-Version/Profil von Lino (Datenschutz-/Erweiterungs-Einstellungen), nicht gefragt. Ohne neue Angaben kein weiterer lokaler Test sinnvoll; die Karte bleibt offen.

## Nachtrag 20.11.2026: Firefox-Test zum Kommentarfehler, Karte `DA09D11A` (nicht reproduziert, keine Ursache)

- Auftrag: Lino hat Firefox als betroffenen Browser bestaetigt (moeglicherweise viele Zeilenumbrueche/Aufzaehlungsstriche). Gezielter Firefox-Lauf auf main d416bd1.
- Vorbereitung: `web/node_modules` stand noch auf Playwright 1.64.1 (Firefox `firefox-1555` startet auf diesem Mac nie, `Could not find profile folder`); `npm ci` nach der gepinnten Lockdatei (1.65.0) und `npx playwright install firefox` (`firefox-1572`, Firefox 159) – danach startet Firefox. Keine Aenderung an `package.json`/Lockdatei.
- Spec `web/e2e/comment-compare.spec.ts`: bestehende 19 Faelle je Karten- und Review-Chat (fill + Klick) plus neuer dritter Test mit Tastatureingabe (Tasten einzeln, Shift+Enter fuer Zeilenumbrueche, Senden per Enter, Ctrl/Cmd+Enter und Button; 12 und 60 Aufzaehlungsstriche, 40 Zeilen mit Leerzeilen, verschachtelte Striche mit Umlauten/Emoji). Pruefung je Fall: POST-Status, keine Fehlermeldung, kein Konsolenfehler, Feld geleert, Inhalt vor dem Senden gleich Soll, nach Neuladen ueber `GET /v1/tasks/{id}/comments` unveraendert gespeichert. Eine Race im Test behoben (Pruefung "kurzer Kommentar nach Neuladen" zaehlte sofort, bevor die Liste geladen war; nur mit dem Produktions-Bundle sichtbar).
- Ergebnis (frisches natives Backend, SQLite): Firefox 159 gegen Vite-Dev 3/3 gruen; gegen das Produktions-Bundle (`web/build`, vom Backend selbst ausgeliefert, gleicher Ursprung wie live) Firefox, Chromium und WebKit je 3/3 gruen, Exit 0. Alle Faelle gespeichert, kein Fehler, keine Konsolenmeldung.
- Nicht belegt: MariaDB statt SQLite, Reverse-Proxy/Traefik-Limits (Body-Groesse, Timeouts), Live-Version/Live-Daten, Firefox auf iOS/Android, Browser-Erweiterungen/Autofill, Konto mit Berechtigungsunterschieden. Der Fehler bleibt ohne Reproduktion; naechster Schritt: genauer Fehlertext/Zeitpunkt von Lino oder Live-Logs (Backend-Antwort und Proxy), sonst Test gegen MariaDB-Stack.

## Nachtrag 20.11.2026: BoringSSL-Altlizenz abgeloest, swift-nio-ssl 2.37.6 (Karte `72A0421F`, main 443d2e7, kein Deploy)

- Ausgangslage: swift-nio-ssl 2.37.5 bindet BoringSSL `817ab07e` mit OpenSSL-/SSLeay-Altlizenz ein. Lino hat Update und Lizenzvermerke freigegeben.
- Neu: `Package.resolved` swift-nio-ssl 2.37.6 (Rev `15e0b9e4`, BoringSSL `8eb25be6`, Apache-2.0), `Package.swift` Minimum 2.37.6; sonst keine Pin-Aenderung (swift-crypto bleibt 3.15.1, BoringSSL `0226f304`, Apache-2.0). `licenses/` mit dem BoringSSL-`LICENSE` (in beiden Revisionen byteidentisch), der fiat-crypto-Lizenz, den unveraenderten Upstream-`LICENSE.txt`/`NOTICE.txt` beider Pakete, `SOURCES.txt`, `SHA256SUMS` und `THIRD-PARTY-NOTICES.md` (erklaert u. a. den veralteten Verweis "ISC and OpenSSL" in der swift-nio-ssl-NOTICE). `scripts/check-third-party-notices.sh` prueft Pins, BoringSSL-Revisionen, Byteidentitaet der Upstream-Texte und Pruefsummen (CI-Schritt und Dockerfile-Build); Dockerfile legt `licenses/` nach `/usr/share/licenses/todo-app`.
- Nachweise: Skript rot bei altem Pin (2.37.5, Exit 1), gruen beim neuen (Exit 0), rot bei veraendertem Lizenztext. Voller `swift test` auf c6921d5: 669 Tests, 20 uebersprungen, 0 Fehler, Exit 0. CI auf 443d2e7 gruen (Backend inkl. Notices-Schritt, PWA), Docker publish gruen (amd64, arm64, merge).
- Image-Inhalt: `ghcr.io/magicalwig34653/todo-backend:sha-443d2e7` (= `edge`), je Architektur (arm64 `3e734c75d51c`, amd64 `460430cbb3aa`) enthaelt `/usr/share/licenses/todo-app/` mit neun Dateien; SHA-256 identisch zu `licenses/` (BoringSSL-LICENSE `827c8d8f...`).
- Zuordnung veroeffentlichter Images (147 Tags, Stand 20.11.): `sha-<commit>`-Tags bis einschliesslich `sha-e77338c` (145 Stueck) tragen swift-nio-ssl 2.37.5 (BoringSSL `817ab07e`, Altlizenz), ohne Lizenzverzeichnis; `edge` und `sha-443d2e7` tragen 2.37.6 mit Lizenzverzeichnis. Zuordnung ueber das Label `org.opencontainers.image.revision` und `Package.resolved` des jeweiligen Commits. Welches Tag live laeuft, ist hier nicht belegt (Deploy und Live-System bleiben bei Lino); wer ein Image mit 2.37.5 live hat, bekommt die Aenderung erst mit einem Wechsel auf ein Tag ab `sha-443d2e7`.
- Grenzen: Lizenztexte sind von boringssl.googlesource.com bei den gepinnten Revisionen geholt, nicht aus den Paketen (die Pakete enthalten keine LICENSE-Datei fuer BoringSSL); `THIRD-PARTY-NOTICES.md` deckt nur BoringSSL und die beiden Pakete ab, kein vollstaendiges Inventar aller Abhaengigkeiten; keine rechtliche Bewertung. Die Zeile "error ... no such table: sync_mutations" im Testlog ist ein Scheduler-Log nach Testende, kein Fehlschlag.

## Nachtrag 19.11.2026: Kommentarvergleich, Bug-Karte `DA09D11A` (nur Test, keine Ursache, nicht reproduziert)

- Auftrag: Kurze und mehrzeilige Texte mit Listenstrichen im normalen Kommentarformular vergleichen, Speichern und Neuladen pruefen, Rueckmeldung und tatsaechlich gespeicherten Kommentar belegen.
- Neu: `web/e2e/comment-compare.spec.ts` (je Browser 2 Tests, je 19 Texte): Karten-Chat und Review-Chat. Texte: kurz, 150 Zeichen einfach, drei Zeilen, "- "-Listen (ca. 150 und 72 Zeichen, 60 Zeilen, geschachtelt), "* ", "•", nummeriert, 30 Leerzeilen, nur Leerzeilen dazwischen, Zeilenumbrueche am Ende, CRLF, nur Striche, Markdown-Mix, Umlaute/Emoji, 2000 und 9091 Zeichen.
- Je Text geprueft: POST-Status, keine Fehlermeldung "Etwas ist schiefgelaufen", kein Konsolenfehler, Feld geleert; nach Neuladen ueber die API: der Text steht im richtigen Thread (Aufgabe bzw. `reviewID`) gespeichert (getrimmt, CRLF zu LF), und der kurze Kommentar wird nach dem Neuladen angezeigt.
- Ergebnis (main e65849a, frisches natives Backend auf SQLite, Ports 28096/25196, je Browser frische DB): Chromium 2/2 und WebKit 2/2 gruen, Exit 0, alle 19 Faelle je Chat "ok", 19 von 19 gespeichert. **Der Fehler ist auf main nicht reproduziert.** Eine Ursache wird nicht benannt.
- Nicht geprueft: Live-Stand 1.28.0 (der Fehler trat dort auf), Firefox, echtes iOS/macOS-Geraet, Apple-App, Projektkommentare, MCP `add_comment` (laut Karte geht derselbe Inhalt dort durch), Reverse-Proxy des Live-Systems.
- Naechster Schritt: dieselbe Spec gegen einen Build von v1.28.0 laufen lassen (Fehler dort vorhanden = auf main behoben, sonst Umgebung/Geraet) oder Lino nach Geraet und Fehltext fragen.
- Vergleich mit dem 1.28.0-Stand (20.11.2026): Es gibt keine Tags; als Stand "Handbuch 1.28.0" gilt `72b5a6f` (letzter Commit auf main vor dem Merge der Brain-Vollmacht, `manual-version: 1.28.0`). Natives Backend (`swift build --product App`) und PWA (Vite-Dev) aus einem Wegwerf-Worktree, dieselbe Spec, frische SQLite je Browser, Ports 28097/25197. Chromium 2/2 und WebKit 2/2 gruen, Exit 0, alle 19 Texte je Chat "ok" und nach Neuladen gespeichert. **Auch auf dem alten Stand nicht reproduziert.** Keine Ursache benannt.
- Grenzen: Der live ausgerollte Commit ist nicht belegt (nur Handbuchversion); Live laeuft mit gebautem PWA-Bundle und Reverse-Proxy (Vite-Dev hier), MariaDB (hier SQLite) und echten Geraeten (hier Chromium/WebKit-Desktop). Offen bleibt: Lino nach Geraet und genauem Fehltext fragen oder Live-Logs lesen (Lino).

## Nachtrag 19.11.2026: PWA-Seite "Brain-Vollmacht" (Karte `11DA4A38`, ADR 0032, Branch `agent/pwa-brain-mandat`, nicht gepusht)

- Neu (nur `web/` und Doku, kein Backend, keine neuen Endpunkte): Einstellungen, "Brain-Vollmacht" (`/settings/brain-mandate`, Gruppe "Verbundene Apps & Agenten"). Erklaerung (erlaubt/nicht erlaubt), aktueller Inhaber (Verbindungsname, Status aktiv/widerrufen/Verbindung selbst widerrufen, Projekte mit Namen, nicht lesbare als "Nicht mehr zugaenglich", erteilt/geaendert/zuletzt benutzt), Protokoll (Zitat, Anmerkung, Link zur Karte), Erteilen/Aendern (eigene nicht widerrufene Verbindung, explizite Projekte 1 bis 200 mit Suche, nichts vorausgewaehlt), Bestaetigungsdiff vor dem Ersetzen einer aktiven Vollmacht (Vorher/Nachher, hinzugekommen/entfallen/unveraendert, "verliert die Vollmacht sofort"), Widerruf mit Bestaetigung, Fehlertexte fuer 400/401/404/409, Fokusfuehrung, `aria-live`-Meldungen.
- Dateien: `web/src/lib/brainMandate.ts` (reine Logik), `components/settings/BrainMandatePage.svelte`, `i18n/de-brain-mandate.ts`, `api.ts` (additiv: `getBrainMandate`, `putBrainMandate`, `revokeBrainMandate`, `listBrainAudit`), `settingsNav.ts`, `SettingsView.svelte`; `e2e/support/oauth.ts` (connect/mcp aus `reviews-bulk.spec.ts` ausgelagert, Verhalten gleich), `e2e/brain-mandate.spec.ts`, `tests/brainMandate.test.ts`.
- Geprueft (frisches Scratch-Backend je Lauf, Ports 28090/25190): vitest-Test zuerst rot (Modul fehlte, Exit 1), dann `brainMandate.test.ts` gruen; `npm run check` 0 Fehler 0 Warnungen (Exit 0), `npm run build` Exit 0; `brain-mandate.spec.ts` Chromium 9/9 Exit 0, WebKit 9/9 Exit 0; `reviews-bulk.spec.ts` Chromium 9/9 Exit 0 (erster Lauf rot durch Anmelde-Timeout unter Last, Wiederholung gruen); `review-variants.spec.ts` Chromium 15/15 Exit 0. Voller vitest-Lauf unter Last: nur Zeit-Tests rot (`taskGraph.perf` unter gedrosselten Kernen, einzelne 5-s-Import-Timeouts), `brainMandate`, `accountSwitch`, `theme` einzeln gruen; erster Lauf ohne Last 511/511.
- Szenarien E2E: Leerzustand, Erteilen (2 echte OAuth-Verbindungen, 2 von 3 Projekten; REST und MCP `get_connection` bestaetigen), Projektumfang aendern mit Diff, Verbindungswechsel mit Diff (Abbrechen aendert nichts, alte Verbindung `active:false`, neue `true`), Widerruf (alter Token: `decide_review` -> `brain_mandate_required`), 409 `grant_revoked`, Mandat mit widerrufener Verbindung = wirkungslos, Tastatur, Labels.
- Bilder: `docs/screenshots/brain-mandat/` (20 PNG: Leerzustand, Auswahl, Bestaetigung, aktiv mit Protokoll, widerrufen; je Desktop 1280 und mobil 390, hell und dunkel). Der Modus wird vor jedem Bild belegt: Konto-Einstellung `colorScheme` per `PUT /v1/me/preferences` plus `emulateMedia`, dann Assertion `html.dark` passend zum Dateinamen (`-hell-`/`-dunkel-`) und gemalte Hintergrundluminanz hell > 0,8, dunkel < 0,2. Aufnahme ohne `fullPage` (der Shell-Rahmen wuerde sonst mittendrin eingeklebt).
- Grenzen: Firefox und mobile-Projekte nicht gelaufen. WebKit hat keine Tab-Stopps auf Checkboxen/Buttons, dort fokussiert die Spec das Ziel direkt (`tabTo`); die Tab-Reihenfolge ist damit nur in Chromium belegt. Kein Passkey-Step-up beim Erteilen (offen laut ADR 0032). Verbindungen werden aus `/oauth/grants` gelesen; Besitzer-/Rollenanzeige gibt es nicht. Das Protokoll zeigt bis zu 5 Eintraege, den Rest hinter "Weitere anzeigen".

## Nachtrag 19.11.2026: E2E Sammelfreigabe an Brain-Vollmacht angepasst (Karte `1649A82E`, Branch `agent/e2e-reviews-bulk-brain`, nicht gepusht)

- Nur `web/e2e/reviews-bulk.spec.ts` geaendert (kein Produktcode). Das Spec erzeugt die Empfehlung nicht mehr per SQLite-INSERT mit Label `brain`, sondern wie im Betrieb: zwei echte OAuth-Verbindungen (Client registrieren, Code + PKCE, Zustimmung mit Sitzung, Scopes `projects:read tasks:read tasks:write comments:write`), `PUT /v1/settings/brain-mandate` (Sitzung) fuer die erste Verbindung und das Projekt Sammelprojekt, danach echte MCP-Aufrufe `add_comment` (`reviewID`, `agentName: brain`) mit deren Token. Das Spec braucht keine Datenbankdatei mehr (`E2E_DB` entfaellt).
- Neuer Regressionstest: ein Kommentar mit bloßem Label `brain` von einer zweiten Verbindung ohne Mandat (Review 12) und ein Kommentar der Mandatsverbindung auf einem Review, das sie selbst angefordert hat (Review 13), liefern kein Badge und keinen Filter-Treffer; API `brainRecommended` nicht `true`, `?brainRecommended=true` nennt genau die drei echten Empfehlungen. Die Vorbedingung (Kommentare existieren im Review-Chat) wird mitgeprueft.
- Geprueft (frisches Scratch-Backend je Lauf, `.build/debug/App` des Hauptcheckouts): vorher Chromium Exit 1 (Test 3 „Vom Brain empfohlen“: 0 statt 3, 5 nicht gelaufen, 2 bestanden); nachher Chromium 9/9 Exit 0, WebKit 9/9 Exit 0; `review-variants.spec.ts` Chromium 15/15 Exit 0. Mutationsprobe: Fremdkommentar mit dem Token der Mandatsverbindung gesendet -> Test 3 rot (4 statt 3), danach zurueckgesetzt.
- Grenzen: Firefox und mobile-Projekte nicht gelaufen; vitest/`npm run check` nicht gelaufen (keine Aenderung an `src/`). Der Befund vom 18.11. (Spec rot seit 1.29.0) ist damit behoben.

## Nachtrag 21.11.2026: Apple „Rückgängig“ nach App-Neustart (Karte `1D9C8B0C`, Apple-Branch `agent/apple-undo-nach-neustart`, `c7c7f66`, am 21.11.2026 per Fast-Forward in Apple-`main` integriert und gepusht)

- Entscheidung Lino 21.11.: Die Apple-App bietet „Rückgängig“ nach Neustart bis zum serverseitigen Fristende erneut an. Damit ist die Folgerung „Angebot nur in der Sitzung“ aus dem E2E vom 20.11. (Apple `8ca7db7`) überholt.
- Umgesetzt (nur Apple, Backend und `contracts/` unverändert): Das Angebot wird beim Laden des Task-Kontexts aus `Review.undoUntil` des Servers wiederhergestellt (`ReviewUndo.restorableUntil`, `AppModel.restoreReviewUndo`). Einzige Zeitquelle ist der Server, nichts lokal gespeichert. Bedingung: Zustand accepted/changes_requested, keine Runner-Entscheidung, `decidedBy` = eigenes Konto (der Server liefert `undoUntil` auch für fremde Personen-Entscheidungen, Undo darf nur die entscheidende Person). Ein späteres Sitzungsangebot bleibt; nach Undo oder 409 wird in der Sitzung nicht erneut angeboten; Abmelden und Serverwechsel räumen das Angebot ab. Fristablauf und 409-Behandlung unverändert.
- Belegt (Apple-Worktree, Hauptsession hat Diff gelesen, `ReviewVariantsTests` selbst erneut gelaufen und zwei Bilder angesehen): vorher rot (4 Fehler bzw. E2E Exit 65), danach `ReviewVariantsTests` 26/26, voller TodoCore-Lauf 387 Tests, 37 übersprungen, 0 Fehler. E2E gegen natives Backend (SQLite, frische DB, iPhone-Simulator, ohne Fenster): (a) Wahl, App beenden, frischer Start innerhalb der Frist: Leiste mit „Rückgängig“ und Restzeit, Tap setzt den Server auf pending ohne Wahl; (b) Überschreitung (`decided_at` in der Scratch-DB um 400 s zurückgesetzt): Server ohne `undoUntil`, nach Neustart keine Leiste.
- Grenzen: Angebot nur über die geöffnete Karte, nicht schon beim Start auf „Für dich“; fremde und Runner-Entscheidungen nur per Unit-Test; nicht geprüft: iPad, Mac im Fenster, VoiceOver, Dunkel/Large Text der Leiste nach Neustart; Restzeit nutzt wie bisher die Geräteuhr gegen die Serverzeit.
- Integration 21.11.2026 (Lino hat das Review angenommen): Apple-`main` stand auf `8ca7db7` = `origin/main`, der Branch war reiner Fast-Forward (keine fremden Änderungen), Apple-`main` danach `c7c7f66`, `git push origin main` ohne Force (`8ca7db7..c7c7f66`). Vor dem Push erneut: `swift test` in TodoCore Exit 0, 387 Tests, 37 übersprungen, 0 Fehler; Todo-macOS und Todo-iOS (generischer Simulator, `CODE_SIGNING_ALLOWED=NO`) BUILD SUCCEEDED. Hinweis: das ungetrackte `Todo.xcodeproj` war veraltet (Build rot wegen `ReviewUndoOffer`/`ChosenVariantView`), `xcodegen generate` behob es. Kein Deploy, kein Upload, UI-Test (E2E) nicht erneut gelaufen (Nachweis siehe oben, Branch-Stand).
- Nächster Schritt: optional Angebot auch ohne geöffnete Karte.

## Nachtrag 18.11.2026: Review mit Variantenwahl, Stufe 2b PWA (Karte `1D9C8B0C`, Branch `agent/review-varianten-s2b`, nicht gepusht)

- Neu: Variante ohne Anhang = kompakte Karte ohne Bildfläche und ohne "Kein Bild" (`previewState` in `reviewVariants.ts`); nur ein nicht ladender Anhang (z. B. PDF, 415) zeigt eine kleine Fallback-Zeile mit Label (Liste, Detail, `ReviewChosenVariant`). Die Varianten einer Karte sind `role="group"` (Name "Wähle eine Variante") mit Roving-Fokus: ein Tabstopp (zuletzt fokussierte Variante), Pfeile rechts/unten und links/oben, Home/End, Enden stoppen (kein Umlauf, damit ein verirrtes Enter keine überraschende Variante wählt); Enter/Leertaste wählt wie bisher mit einem Tipp (`roveFocus`, vitest).
- Dunkelmodus gemessen (Chromium, `colorScheme: dark`, Kontrast per Canvas im Test): Mängel behoben: (1) Akzenttext "Variante A" nur 4,36:1 auf der Karte, weil `accentTokens` nur gegen die Seitenfläche (#09090b) rechnete; jetzt gegen die angehobene Fläche (#1c1c20), alle Presets prüft `theme.test.ts`; (2) Fokus der Wählen-Schaltfläche: der Akzent-Glow überschreibt den Ring der Primärschaltfläche, es blieb nur ein 24-%-Halo (Kontrast 1:1); die Schaltfläche nutzt jetzt `focus-visible:outline-solid` (5,2:1); (3) Undo-Toast auf dem Handy war auf halbe Breite gequetscht (Text brach je Wort) und überdeckte die untere Navigation. Beispielbilder: `docs/screenshots/review-variants/beispiele/` (README), Dunkelbilder der Pflichtsuite: `ergebnis/dunkel/`.
- Geprüft: siehe Abschnitt Ergebnis im Bericht; Beispielbilder erzeugt `e2e/review-variants-demo.spec.ts` (nur mit `DEMO_SHOTS=1`, nicht Teil der Pflichtsuite).
- Offen: der Standard-`Button` (Variante default) zeigt seinen Fokus überall nur als Glow-Halo (`layout.css` überschreibt den Ring, `outline-none`), App-weit zu prüfen; 3 Varianten stehen ab Containerbreite 36 rem in drei Spalten (vorher 42 rem); Dunkelbilder nur Chromium; Firefox nicht gelaufen.

## Nachtrag 18.11.2026: Review mit Variantenwahl, Stufe 2 PWA (Karte `1D9C8B0C`, Branch `agent/review-varianten-s2`, nicht gepusht)

- Neu: `reviewVariants.ts` (tolerantes Dekodieren, Anzeige-Regeln), Komponenten `ReviewVariants.svelte` (Karten mit Bild über die Anhang-Vorschau, Platzhalter bei fehlendem/nicht ladendem Bild, ein Tipp auf „Wählen“ nimmt mit `variantID` an, kein Zusatzdialog) und `ReviewChosenVariant.svelte`; eingebaut in `ReviewDecision` (Überblick/Liste, Board-Karte, Karten-Detail). „Freigeben“ entfällt bei Variantenreviews, Badge „Wahl nötig“. Rückgängig-Leiste und Toast nennen „Variante B gewählt: <Label>“; Aktivität nennt die Wahl nur am neuesten `review.accepted` (frühere wurden zurückgenommen). Sammelfreigabe: Variantenreviews nicht auswählbar, Hinweis „N Reviews mit Varianten brauchen eine Wahl“, `variant_required` als Einzelfehler.
- Frist: `REVIEW_UNDO_MINUTES = 5` in `reviewUndo.ts` ist die einzige PWA-Stelle (Hinweistext „Danach bleiben 5 Minuten zum Rückgängigmachen.“, Leiste startet bei 5:00); ein vitest-Test vergleicht sie mit `WorkflowLimits.reviewUndoWindow` in `WorkflowService.swift`.
- Geprüft: vitest 477 grün (neu `reviewVariants.test.ts`, 4 neue Fälle in `reviewBulk.test.ts`, vorher rot), `npm run check` 0 Fehler, `npm run build` ok. Playwright `e2e/review-variants.spec.ts` gegen das echte Backend (frische SQLite, `.build/debug/App` mit Stufe 1): Chromium, WebKit, mobile-safari, mobile-chrome je 10/10; vorher rot (ohne PWA-Umsetzung scheiterte der erste Test). `review-undo` 2/2.
- Befund (nicht von dieser Änderung): `e2e/reviews-bulk.spec.ts` scheitert im Test „Vom Brain empfohlen“ schon mit dem alten PWA-Stand, weil seit Backend 1.29.0 (Brain-Vollmacht) das bloße Label `brain` am Kommentar nicht mehr zählt; die Folgetests laufen im Serienmodus nicht. Mit einer temporären Kopie ohne Brain-Tests (nicht committet) laufen die übrigen 6 Tests in Chromium und WebKit grün. Spec muss an die Vollmacht angepasst werden (eigene Aufgabe).
- Ergebnisbilder: `docs/screenshots/review-variants/ergebnis/` (Überblick, Detail, nach Wahl mit Leiste, Sammelfreigabe, mobil, Tastaturfokus; WebKit-Varianten mit Präfix).
- Offen: Pfeiltasten zwischen Varianten nicht umgesetzt (Tab/Enter/Leertaste genügen); Safari braucht Option+Tab für Schaltflächen (Systemeinstellung); „Änderungen anfordern“ bleibt das Sendesymbol der Notiz (kein eigener Textbutton wie im Entwurf); Sammel-„Änderungen anfordern“ für Variantenreviews ist wegen der gesperrten Checkbox nicht möglich (nur einzeln); Bild vergrößern (Tipp aufs Bild) fehlt; nur hell, kein Dunkelmodus-Lauf; Firefox nicht gelaufen; App (Stufe 3) offen.

## Nachtrag 18.11.2026: PWA Build-Status und Commit (Karte `F6DF71C3`)

- Neu: `BuildStatusBadge.svelte` (Text plus Symbol: Baut, Erfolgreich, Fehlgeschlagen; ohne `status` keine Badge, Commit 7 Zeichen Monospace mit vollem Commit im `title`) auf der Seite „Jetzt“ und in der Bildergalerie des Kartendetails; Feed/Aktivität kennt `build.status_changed` als „Build-Status geändert“. Die Ruhig-Regel bleibt unverändert (ein fehlgeschlagener Build holt ein altes Projekt nicht aus „Ruhig“).
- Geprüft im Hauptcheckout: vitest 458, check 0 Fehler, build ok, Playwright build-status 3/3, now 8/8, short-id 7/7, calendar 8/8 (Chromium, echtes Backend). Screenshots `docs/screenshots/build-status/`.
- Offen: Feed-Text „Build <Label>: <Status>“ geht erst, wenn das Backend Label und Status im Ereignis mitliefert; Apple-Anzeige des Status; nur Chromium/hell.

## Nachtrag 18.11.2026: Seite „Jetzt“, PWA (Karte `F6DF71C3`, Layout A, nicht gepusht)

- Neu: Route `/now` (Seitenleiste neben Überblick), `web/src/lib/now.ts` (Gruppierung, Kennzahlen, Aufklapp-Zustand in `localStorage` `todo.nowExpanded` mit try/catch, Refetch-Bremse), `components/NowView.svelte`, `i18n/de-now.ts`, `api.overviewNow()` (`GET /v1/overview/now`, Typen `OverviewProject` u. a.).
- Zeile je Projekt als `details/summary` (Tastatur nativ), Kennzahlen als Text-Badges; aktive Projekte standardmäßig auf, „Ruhig (n Projekte ohne Aktivität in den letzten 24 Std.)“ zu. Ruhig = letzte Aktivität älter als 24 h und keine laufende Karte. Sektionen Läuft, Sessions (verwaist >30 Min. als Text), Wartet auf dich (öffnet Kartendetail), Builds, Ereignisse; leere entfallen. Leerzustand „Gerade passiert nichts“, Fehlertext mit „Erneut versuchen“.
- Live: zentraler Live-Refresh (`startLiveRefresh`); im Poll-Modus (alter Server) höchstens alle 30 s ein Refetch; Altersangaben aktualisieren sich lokal alle 30 s ohne Abruf.
- Grenzen: Der Vertrag liefert keinen Prozentwert und keinen Build-Status/Commit; die Fortschrittsleiste (`role=progressbar`) erscheint nur, wenn der Server ein optionales `percent` sendet (Backend ergänzen), Builds zeigen Label und Plattform. Ruhige Projekte mit offenen Punkten stehen unter „Ruhig“ (wie in der Skizze).
- Prüfung: vitest 449 grün (neu `tests/now.test.ts`, 12), `npm run build` ok, `e2e/now.spec.ts` 7 grün (Chromium, echtes Backend, SQLite; Ruhig-Projekt und verwaiste Session per Antwort-Umschreibung im Browser, da die API nichts rückdatieren kann). `npm run check` nicht im Worktree gelaufen. Screenshots: `docs/screenshots/jetzt/`.

## Nachtrag 17.11.2026: Kalender Stufe B, PWA (Karte `8CECAD24`, Branch `worktree-agent-a181db80f6998a4f7`, nicht gepusht)

- Neu: Route `/calendar` ("Kalender", Seitenleiste unter "Anstehend"), `CalendarView.svelte` (Woche/Monat, Europe/Berlin, Seitenleiste "Ohne Termin", Ziehen auf Zeitfenster/Ganztägig/zurück in die Seitenleiste, Einrasten 15 Minuten), `CalendarScheduleDialog.svelte` ("Start und Dauer"), Logik in `web/src/lib/calendar.ts` (Berlin-Zeit inkl. Sommerzeit-Lücke, Bereiche, Blocklayout, Drop-/Tastaturpläne, Konflikttexte, optimistisches Schreiben mit Rückgängig), API `schedule`, `unscheduled`, `scheduleTask` gegen `contracts/planning-ext.yaml` 1.1.0. Nur Karten mit `canEdit` und nicht erledigt sind ziehbar; 409 zeigt deutsche Meldung, rollt zurück und lädt neu; Tastatur: Pfeile 15 Minuten/Tag, Umschalt+Pfeil Dauer, Eingabe öffnet Dialog; `aria-live`. `Timestamp`/`formatTimestamp` für Fristen wiederverwendet. Kein Autostart-UI (Stufe C).
- Geprüft: vitest 402 grün (31 neu in `tests/calendar.test.ts`, zuerst rot belegt: Modul fehlte), `npm run build` ok, Playwright `e2e/calendar.spec.ts` Chromium 8/8 gegen echtes natives Backend (frische SQLite). `npm run check`: 0 Fehler in neuem Code, 1 Fehler `+layout.svelte` (`./$types` nicht gefunden) in diesem Worktree mit verlinktem `node_modules`; Ursache nicht auf main gegengeprüft. Screenshots `docs/screenshots/kalender/`.
- Offen: Ziehen am unteren Rand für die Dauer (Dauer geht per Umschalt+Pfeil und Dialog), Tag-Ansicht, Projektfilter, Blatt statt Seitenleiste auf dem Telefon, Firefox/WebKit-Lauf (Spec ist Chromium wegen Passkey), Zurück-in-Seitenleiste bei Wiederholung ohne Frist zeigt die Backend-Meldung `recurrence_requires_date`.

## Checkpoint 17.11.2026: Session-Status ohne Karte, Stufe 1 Backend (Karte `F6DF71C3`, Branch `worktree-agent-a413771e80bdac778`)

- Neu: Tabelle `session_statuses` (additiv, eindeutig user/project/session_name), MCP `report_session_status` und `get_overview_now`, REST `PUT /v1/projects/{id}/session-status` und `GET /v1/overview/now` (`SessionStatusService`, `OverviewNowService` in `Sources/TodoKit/SessionStatus`). Rate-Limit 1 Schreibvorgang/10 s je Sitzung, Secrets-Filter, Rechte wie `ProjectAccess` plus Grant. Live: Middleware + projektbezogener `wait_for_events`-Hinweis (`progress`, ohne `taskID`); `session_statuses` aus `taskHints` ausgenommen.
- Verträge/Doku: `contracts/session-status.yaml` 1.0.0, Handbuch 1.31.0 (eingebettet), `docs/MCP-PARITAET.md`, ADR 0034. Tests: `SessionStatusTests`.
- Offen: PWA/App-Anzeige, Plugin-Hook, Cleanup alter Zeilen, Absenderfilter für den Eigen-Hinweis (siehe ADR 0034).

## Checkpoint 17.11.2026: Zeitangaben in der PWA angebunden (Karte `330C57F8`)

- Implementiert auf `codex/erstelldatum`, Hauptrepo/PWA `web/`: Karten-Detail zeigt `createdAt` und `updatedAt` (statt jüngster Fortschrittsnotiz als Kartenzeit); Fragen zeigen gestellt/beantwortet, Reviews angefragt/entschieden jeweils getrennt. Bericht, Überblick und „Für dich“ (Bedarfskarten und Feed-Beiträge) nutzen dieselbe Anzeige; Fortschrittsnotizen, Updates und Aufgaben-/Projektkommentare erhalten semantische Zeitangaben. Projektboard, Planungsboard und Übersichtskarten reservieren eine einzeilige dezente Erstellzeit, auch bei älteren Antworten ohne Feld.
- Grundlage: Commit `4a9473e` (`Gemeinsame Zeitangaben mit Berliner Tooltip ergänzen`). `relativeWhen` bleibt der gemeinsame relative Formatter (abrunden; unter einer Minute „gerade eben“; ab sieben verstrichenen Tagen Berliner Datum). `Timestamp.svelte` rendert gültiges ISO-`datetime` und vollständigen Berliner Tooltip mit Datum, Sekunden und eindeutigem UTC-Offset bei Sommerzeitwechseln. Vorhandene deutsche Zeittexte wiederverwendet, neue Labels ausschließlich i18n. Fehlende optionale Kartenzeitfelder im TS-`Task` ergänzt; Question/Review-Felder waren vorhanden.
- Prüfstand: Unit-Testdatei `web/tests/timestamps.test.ts` mit 13 Fällen geschrieben: 59 s, 59 min, 23 h, 6 Tage und 7 Tage samt Übergängen, Berliner Datumsgrenze, Frühjahrs-/Herbst-Sommerzeitwechsel, Mitternacht/Sekunden, fehlende/ungültige und zukünftige Werte. Nur statische Quell-/Diffdurchsicht und `git diff --check` ausgeführt (grün); keine Build-, Server-, vitest-, Playwright-, Svelte-Check- oder sonstigen Testläufe, ausdrücklich von Lino untersagt. Unabhängiger read-only Verifier: zwei P2-Lücken in „Für dich“ gefunden und behoben (Bedarfskarten ohne Erstellzeit, Feed ohne gemeinsame Zeitkomponente), Nachprüfung ohne weitere blockierende Befunde; ebenfalls keine Tests ausgeführt. Keine Aussage über grüne Laufzeittests oder Browserlayout.
- Übergabe: Änderungen lokal auf diesem Branch, kein Merge/Push/Deploy; keine Backend-, Vertrags- oder Migrationsfolgen, Apple unverändert. Keine eigenen laufenden Jobs; allgemeines Prozessinventar durch Sandbox nicht verfügbar. Todolino-Connector fehlt weiterhin: claim/post_progress/request_review/record_sync nicht ausführbar, Karte nicht als erledigt markiert; Board-Abgleich und sichtbares Review offen.
- Nächster konkreter Schritt (Lino, sparsam, aus `web/`): `npm test -- tests/timestamps.test.ts tests/cardRef.test.ts tests/liveView.test.ts`, danach bei Bedarf `npm test` und `npm run check`. Erst nach Laufzeit-/Sichtprüfung abnehmen; keine dieser Prüfungen wurde hier gestartet.

## Checkpoint 17.11.2026: Zeitangaben, Grundlage (Karte `330C57F8`)

- Ziel/Nutzerentscheidung: Erstell-/Änderungszeit von Karten sowie Frage-, Review-, Fortschritts- und Kommentarzeiten sichtbar; nur PWA. Auf ausdrücklichen Wunsch keine Builds, Server, Playwright-, vitest- oder sonstigen Testläufe und kein Push; Lino prüft über „sparsam“.
- Grundlage auf Branch `codex/erstelldatum`: vorhandenes `relativeWhen` weiterverwendet, ab sieben verstrichenen Tagen Berliner Datum; gemeinsame `Timestamp.svelte` mit ISO-`datetime` und genauem Berliner Tooltip inkl. Sekunden/UTC-Offset. Deutsche Labels in i18n. Unit-Tests für Rundungsgrenzen und beide Sommerzeitwechsel geschrieben, nicht ausgeführt.
- Nächster Teilschritt: alle Karten-/Fragen-/Review-/Notiz-/Kommentaransichten anbinden, fehlende TS-Kartenfelder ergänzen, statischen Diff prüfen und kleine deutsche Commits erstellen. Keine Backend-/Vertrags-/Migrationsfolgen, Apple unverändert; keine eigenen laufenden Jobs.
- Board-Grenze: Todolino-Werkzeuge fehlen in dieser Sitzung; claim/post_progress/request_review/record_sync zu `330C57F8` nicht ausführbar. Fortschritt hier dokumentiert, Board-Abgleich durch Hauptsession/Lino nach Anschluss des Connectors offen. Prozessinventar `ps` durch Sandbox verweigert.

## Checkpoint 17.11.2026: Brain-Vollmacht (Karte `11DA4A38`, ADR 0032, Branch `agent/brain-vollmacht`, nicht gepusht)

- Neu: Tabellen `brain_mandates` (eine je Person, Grant, Projektliste, `revoked_at`) und `brain_decision_audits` (ohne Fremdschluessel auf Karte/Grant); REST `GET/PUT/DELETE /v1/settings/brain-mandate`, `GET .../audit` nur mit Personen-Sitzung (OAuth-Token 401); `get_connection.brainMandate` lesend.
- `WorkflowService.answer/decideReview` (Datei `Connections/BrainAuthority.swift`): eigene Anfrage 403, kein Mandat `brain_mandate_required`, Projekt ausserhalb `outside_brain_mandate`, `quote` Pflicht (`quote_required`/`invalid_quote`); Mandat wird unter Zeilensperre neu gelesen; Runner-Pfade pruefen vor der Delegation. MCP `decide_review`/`answer_question` haben `quote`. Verhaltensaenderung: Verbindungen ohne Mandat entscheiden nicht mehr.
- Audit-Zeile und Kommentar "Brain im Auftrag von <Name>" (Zitat) in derselben Transaktion; `brainRecommended` nur von der Verbindung mit aktivem Mandat fuer das Projekt der Karte (Urheber aus Aktivitaet `comment.created`); Label allein genuegt nicht (ReviewBatchTests angepasst).
- Doku: Handbuch 1.29.0, `contracts/command-center.yaml` 1.6.0, `contracts/connections.yaml` 1.1.0, `docs/MCP-PARITAET.md`, Kurzanleitung `docs/BRAIN-VERBINDUNG.md`.
- Security-Nachbesserung (Opus-Review, keine kritischen Befunde): `quote`/`note` der Audit-Tabelle als TEXT; Mandat und Grant unter `FOR UPDATE` gelesen und daraus dekodiert (`lockedFirst`, Sperrreihenfolge Mandat vor Grant, auch in `PUT`); Runner-Pfade in `answer`/`decideReview` laufen in einer Transaktion (Pruefung, `AgentService` mit `tx`, Notiz, Audit, Kommentar; Audit-Fehler rollt den Uebergang zurueck, gewaehlt statt Absichts-Eintrag); `update_task` done durch eine Verbindung bei Review einer anderen Verbindung `brain_mandate_required`, Aktivitaet als Integration, Projektwechsel mit offener Review/Frage gesperrt; `update_comment`/`delete_comment` nur eigene Kommentare, Entscheidungskommentare unveraenderlich; `agentName`-Praefix reserviert; `brainRecommended` nur ab Erteilung und nie fuer eigene Reviews. Tests in `BrainMandateTests` (19). MariaDB-Sperren und die Rueckrollung bei Audit-Fehler sind nur per Code-Review belegt (SQLite hat keine Zeilensperren).
- Bekannte Luecken (ADR 0032, Review-Punkte 9/10): Urteile im Entscheidungsjournal (`review_decision`) liegen ausserhalb des Mandats; andere Planungs-Aktivitaeten von Agenten (z. B. `task.planning_updated`) werden weiter als Person gebucht; die Aktivitaet einer Mandatsentscheidung traegt den Grant als Akteur, das Label "Brain im Auftrag von" steht nur im Kommentar; PWA-Seite und Passkey-Step-up fehlen.
- Offen: PWA-Einstellungsseite "Brain-Vollmacht" fehlt (bis dahin REST); Step-up per Passkey beim Erteilen nicht Teil (ADR); Rollout: das Brain braucht eine eigene Verbindung und Mandat, sonst `brain_mandate_required`; MariaDB-Lauf nicht gemacht.

## Nachtrag 17.11.2026: Codex-Review, mittlere Befunde 5-12 (Karte `5C41205D`)

- Alle Befunde bestätigt (roter Test zuerst) und minimal behoben, je ein Commit: (5) Passwort-Kontobucket liest nur das Feld `username` aus dem JSON, Zusatzfelder umgehen ihn nicht mehr; (8) `decideReview(expectedReviewID:)`, der Batch bindet die Entscheidung an die ausgewählte Review; (12) `removeDependency` braucht nur Bearbeitungsrecht auf die abhängige Aufgabe; (11) Voice-Quote unter Zeilensperre des Kontos im Insert-Transaktionsblock erneut geprüft; (6/7) Runner-Listen (`bindings`, `jobs`, `runs`) überspringen nicht mehr berechtigte Bindings, `reconcile` mit `observation: stopped` braucht kein Projektrecht mehr; (9) Schlüsselrotation liest/schreibt je Secret unter derselben Zeilensperre wie set/reset; (10) Mail- und Push-Worker verlängern die Lease je Zeile und brechen bei Übernahme ab.
- Offen: Befund 4 (PWA-Kontowechsel) separat. Beim Runner ist die Liste offener Läufe eines übertragenen Projekts nicht mehr sichtbar (Läufe kennt der Runner lokal und beendet sie per ID). Befund 9 und 10 deterministisch getestet (Hook `afterListing`, Transport übernimmt die Lease), nicht mit echter Parallelität; Befund 11 mit 8 parallelen Requests, auf SQLite aussagekräftig nur eingeschränkt (MariaDB-Lauf nicht erfolgt).

## Checkpoint 17.11.2026: Codex-Review, drei hohe Befunde (Karte `5C41205D`, Branch `worktree-agent-ae0566b61748b7067`)

- Alle drei Befunde bestätigt (roter Test zuerst) und minimal behoben: (3) `AudioContainer` lehnt erweiterte Boxgröße Int.max ab statt Overflow-Trap; (2) `/v1/me/export` exportiert nur aktuell lesbare Projekte (wirksamer Eigentümer = Konto) und deren Aufgaben; (1) `AccountDeletion` löscht nur wirksam eigene Projekte, übertragene bleiben (Ersteller-FK geht an wirksamen Eigentümer bzw. Teammitglied), Aufgaben des Kontos in verbleibenden Projekten gehen an den Projekteigentümer statt gelöscht zu werden, eigene Kommentare werden entfernt (FK ohne Cascade).
- Verhaltensänderung: Aufgaben, die das gelöschte Konto in fremden Projekten angelegt hat, bleiben erhalten (SyncRetentionTests angepasst).
- Offen: Unterprojekte anderer unterhalb eines gelöschten eigenen Projekts werden weiter per Cascade mitgelöscht; Team-Gründer-FK (`founder_id`) blockiert Kontolöschung weiterhin.
- Geprüft: AudioContainerTests, VoiceAttachmentTests, AccountLockTests, AccountDeletionTests, SyncRetentionTests (siehe Bericht); kein Volllauf.

## Checkpoint 17.11.2026: ADR 0033 Kalender und Wächter-Start (Karten `8CECAD24`, `6C19C1C1`; nur Doku, nichts gebaut oder getestet)

- `docs/adr/0033-kalender-geplanter-start-und-waechter.md` (Entwurf): `plannedAt` wird der geplante Start (kein neues Datumsfeld), `dueAt` bleibt die Frist; additive Spalten `planned_minutes`, `planned_all_day`, `auto_start`, `auto_started_at`; `PATCH /v1/tasks/{id}/schedule`, `GET /v1/planning/schedule`, MCP `list_schedule`; Wächter startet nur Karten mit Ein-Mal-Erlaubnis (nur per Sitzung) über `start_agent_job` mit deterministischer `releaseID`, lokale Sperren Kontingent/Leistung/Platte, fail-closed. Entscheidungen getroffen (Wächter-OAuth-Verbindung, Erlaubnis je Karte plus Kontoschalter, verpasste Starts werden nachgeholt). Plan: Worker A-D parallel, unter 2 Tage; Apple danach.
- Offen: nur Ablaufgrenze fürs Nachholen (Empfehlung 24 h).

## Checkpoint 14.11.2026: Live-Ansicht je Karte, Stufe 2 PWA (Karte `CCCFFB78`, Branch `agent/live-ansicht-pwa`)

- Neu im Karten-Detail, Tab "Aktivität" (`web/src/lib/components/card/TaskLive.svelte`): oben laufende Sitzungen (Name, Akteur-Label, Modell, Startzeit, aktueller Schritt als `aria-live="polite"`, Hinweis "Still seit N Min." bei stale, lokal auch ohne Refresh nach 15 Minuten), beendete Sitzungen eingeklappt (`<details>`), darunter der kompakte Verlauf (neueste zuerst, Art als Icon und Label, relativ und absolut, "Mehr laden" per `nextCursor`); Leerzustand, Fehlerzustand mit "Erneut versuchen" (`role="alert"`), danach die bisherige Aktivitätsliste unter "Ereignisse der Karte". Texte nur als Text (kein `{@html}`), Geheimnisse kommen vom Server schon als `[gefiltert]`.
- Aktualisierung: zentrales Live-Refresh (`startLiveRefresh` mit `allowInDialog: true`, sonst hält der Dienst Refreshes im offenen Karten-Fenster zurück), kein neuer Stream; fehlgeschlagener Refresh behält die Anzeige und versucht nach 5 s erneut. Ladezustand nur beim ersten Laden; Refresh ersetzt nur Geändertes (gleiche DOM-Knoten, kein Layout-Sprung).
- Code: `web/src/lib/liveView.ts` (reine Hilfen: Sessions trennen, Merge neuer Ereignisse, Stale, Zeitformat), `api.taskLive` samt Typen `LiveSession/LiveEvent/LiveTask`, Texte `live.*` in `i18n/de.ts`. Keine Vertragsänderung (`contracts/live-session.yaml` 1.0.1 unverändert).
- Geprüft: vitest `liveView.test.ts` 11 Tests, gesamt 39 Dateien/354 Tests grün; `npm run check` 0 Fehler; `npm run build` ok; Playwright `card-live.spec.ts` (echtes natives Backend, frische SQLite, Ereignisse über die echten MCP-Tools mit echtem OAuth-Token, `E2E_SQLITE` für die Stale-Rückdatierung) vorher rot (Leerzustand fehlte), danach Chromium 8/8 und WebKit 8/8; `card-tabs` 11/11, `card-detail` 15/15 in Chromium. Screenshots: `docs/screenshots/live-ansicht/`.
- Offen: Firefox/mobile-safari/mobile-chrome für die neue Spec nicht gelaufen; Apple-App-Anzeige (SwiftUI) fehlt; Fehlerzustand wird per `fetch`-Wrapper im Test erzeugt (`page.route` greift in WebKit nicht); Live-Token ändert sich bei jedem Ereignis, andere offene Karten laden dadurch häufiger nach (ADR 0031, Restpunkt 1). Kein Push, kein Merge.

## Nachtrag 13.11.2026: Live-Ansicht, Security-Nachbesserung (Karte `CCCFFB78`)
- Behoben (je mit Test): UTF-8-Byte-Limits vor dem Filter (Kombizeichen-Bombe); Session gehört der Verbindung, fremde Verbindung `409 session_name_taken`, höchstens 5 Sessions je Verbindung und Karte; Filter erweitert (deutsch, CLI-Flags, Cookie, escaped JSON, URL-kodiert, NFKC/Zero-Width, glpat/sk_live/sk_test, URL-Passwörter mit @ und /), Eingabe auf 2048 Zeichen gekürzt; erledigte Karte `409 task_done`; 600 Ereignisse/min je Konto. Restpunkte (Token-Rauschen, TOCTOU, clientUUID nach Prune) und Unvollständigkeit des Filters im ADR 0031. Vertrag live-session 1.0.1, Handbuch 1.28.0 (main brachte 1.27.0 Sammelfreigabe; Merge gelöst).
- Geprüft auf gemergtem Stand: voller `swift test` SQLite 579 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (147 s); E2E inkl. zwei Verbindungen, Kombizeichen-Bombe, deutsches Passwort, task_done: alle ok; MariaDB 12.3.3 (Wegwerf-Container Port 23327, entfernt) `--no-parallel` 579 Tests, 2 übersprungen, 0 Fehlschläge, Exit 0 (674 s).

## Checkpoint 13.11.2026: Live-Ansicht je Karte, Stufe 1 Backend (Karte `CCCFFB78`, Branch `agent/live-ansicht-backend`)

- Entscheidung Lino (Frage `5190C437`, ADR 0031): nur kompakte Ereignisse, die der Agent selbst per MCP meldet; KEIN Transkript auf dem Server; Secrets-Filter beim Schreiben.
- Neu: Tabellen `task_live_sessions` (Karte, Konto, Name, Modell, Akteur, aktueller Schritt, Status active/ended, Start, Lebenszeichen) und `task_live_events` (Art step/tool/note/question/progress, Text <= 280, `created_at` in ms), additive Migration `CreateTaskLiveSessions` (Kaskade auf Karte und Konto; zweiter `migrate` No-op). Code `Sources/TodoKit/LiveSession` (`LiveSessionService` als einziger Fachpfad, `SecretFilter`, `LiveSessionController`), MCP `Sources/TodoKit/MCP/MCPLiveSessionTools.swift`.
- MCP: `report_session_step` und `report_session_event` (Scope `tasks:write`, Rolle edit wie `post_progress`, Projekt im Grant), `get_task_live` (`tasks:read`). REST: `GET /v1/tasks/{id}/live?limit=&cursor=&since=` (Sitzung/Bearer, Rolle read; fremd/unsichtbar 404). Kein neuer Scope, kein REST-Schreibweg, kein Runner-Weg.
- Limits: 60 Ereignisse/min je Session, 120/min je Karte (429 `rate_limited`), 10 Sessions je Karte (429 `too_many_sessions`), neueste 500 Ereignisse je Karte, Text > 280 wird abgelehnt (400 `invalid_text`/`invalid_step`), Idempotenz über `clientUUID`, gleicher Schritt innerhalb 5 s schreibt nicht.
- Filter (`[gefiltert]`): Bearer/Authorization, sk-/ghp_/github_pat_/AKIA/xox/AIza, JWT, Private-Key-Blöcke, password/secret/token/api_key-Zuweisungen, URLs mit user:pass@, Hex >= 32 (außer genau 40 = Commit-Hash), Base64-artige Folgen >= 40 mit Groß/Klein/. Filter wirkt auf Text, Session-Name, Modell, Label.
- Live-Refresh: beide Modelle an der `live_events`-Middleware (Token ändert sich, Clients laden `/v1/tasks/{id}/live` neu); `LiveToken.taskHints` blendet die beiden Tabellen aus, damit `wait_for_events` den meldenden Agenten nicht weckt.
- Aufbewahrung: `ExpiredCleanup.purgeLiveSessions` (Scheduler und `cleanup-expired`): 3 Tage nach `done` (Maßstab `tasks.updated_at`); wieder geöffnet = bleibt; erneut erledigt = Frist neu. Bericht zählt `liveSessions`.
- Verträge/Doku: `contracts/live-session.yaml` 1.0.0, `contracts/oauth-mcp.yaml` 1.3.0, Handbuch 1.27.0 (eingebettet), `docs/MCP-PARITAET.md`, ADR 0031. Feste Versionen in ChatThreadTests/CommandCenterTests angepasst.
- Geprüft: `SecretFilterTests` (3, Tabelle mit 22 positiven und 13 negativen Fällen) und `LiveSessionTests` (19) vorher rot (Kompilierfehler, Typen fehlten), danach grün; Log-Capture-Test (Secret nie im Log, Capture nicht leer), Rechte mit zwei Konten, Grant-Ausschluss, Lese-Scope, Lese-Rolle, Zeitverschiebung für die Löschfrist (`ExpiredCleanup.run(now:)`), Kaskaden (Karte, Projekt, Konto). E2E `scripts/live-session-e2e.sh` (natives Backend, leere Scratch-SQLite, zwei Konten, echter OAuth-Token, Zeitverschiebung per sqlite3 + echtes `cleanup-expired`): alle Prüfungen ok, Log ohne Secret/Texte. Voller `swift test` (SQLite): 563 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (151 s; danach +1 Test `testExplicitAgentNameSticksAndDefaultsToTheClientName`, Zielsuite 19/19 grün). E2E zweiter/dritter `migrate` No-op (49 Migrationen unverändert). MariaDB 12.3.3 (eigener Wegwerf-Container Port 23327, danach samt Volume entfernt): voller `swift test --no-parallel` 564 Tests, 2 übersprungen, 0 Fehlschläge, Exit 0 (656 s); Tabellen utf8mb4, `datetime(6)`, Kaskaden-FKs auf tasks/users/Session, Unique (session_id, client_uuid). Apple-Targets nicht berührt.
- Offen: PWA-/App-Anzeige (Stufe 2); kein Plugin-Hook, der Ereignisse automatisch erzeugt (Agent muss selbst melden, Handbuch/Plugin-Hinweis wäre ein Folgeschritt); `done_at` fehlt, Maßstab ist `updated_at` (spätere Änderung einer erledigten Karte verschiebt die Löschung); Limits fest, nicht konfigurierbar; Grenzen ohne Zeilensperre (knappes Überschreiten bei Parallelität möglich); Filter heuristisch (False Positives wie `token: refresh`).

## Checkpoint 13.11.2026: Playwright 1.65.0 und volle Browser-Matrix neu (Branch `agent/playwright-165`)

- Entscheidung Lino: `@playwright/test` auf 1.65.0 anheben (Firefox `firefox-1555` aus 1.64.1 startet auf diesem Mac nicht, `firefox-1572` läuft). Umgesetzt: `web/package.json` exakt `1.65.0`, Lockdatei nur `@playwright/test`, `playwright`, `playwright-core` (je 1.64.1 auf 1.65.0, 13 Zeilen), keine anderen Upgrades. CI führt kein Playwright aus und kodiert keine Version, nichts angepasst.
- Matrix (frische SQLite je Spec-Datei, echtes natives Backend aus `main`, je Projekt nacheinander): chromium 156 grün/0 rot/11 übersprungen (mail, server-settings ohne Senke), firefox 48/0/119, webkit 48/0/119, mobile-safari 48/0/119. Neue Specs laufen mit (card-tabs, repo-line-stability, board-single-fetch); Firefox ist damit erstmals belegt, auch `repo-line-stability` und `card-tabs` dort grün. Keine roten Specs, keine Produktfehler. Tabelle: `docs/BROWSER-MATRIX.md`.
- Geprüft: vitest 337 grün, `npm run check` 0 Fehler, `npm run build` Exit 0.
- Offen: `mobile-chrome` nicht gelaufen; Passkey-Ablauf in Firefox/WebKit nicht geprüft (kein virtueller Authenticator); mail/server-settings ohne SMTP-Senke; 119 Tests bleiben Chromium-only. Kein Push, kein Merge.

## Checkpoint 14.11.2026: Reviews, Sammelfreigabe Stufe 1 (Karte `9791E2C3`, Branch `agent/reviews-sammelfreigabe`)
- Neu Backend (keine Migration): `POST /v1/reviews/decisions` `{decisions:[{reviewID}], decision: accept|changes_requested, note?}` (1 bis 50 IDs, Alias `request_changes`). Jede Review läuft einzeln durch `WorkflowService.decideReview` (gleiche Rechte, Notiz, Aktivität `review.accepted|changes_requested` je Review, Runner-Reviews eingeschlossen), `decideReviews` in `Sources/TodoKit/CommandCenter/ReviewBatch.swift` prüft vorab nur Sichtbarkeit/Zustand und übersetzt Fehler. Kein Gesamt-Rollback; Ergebnis je ID `ok | forbidden | not_found | already_decided | invalid` (`reason` bei forbidden: `not_the_reviewer`, `cannot_decide_own_review`); unsichtbar = unbekannt = `not_found`; Wiederholung = `already_decided` ohne zweite Aktivität; doppelte IDs einmal. Gesamtfehler 400 `no_reviews|too_many_reviews|invalid_decision|invalid_note`, 429 `review_batch_rate_limited` (20 Aufrufe je Konto und 10 min, `IdentityRateLimit`, Retry-After 600). Nur REST/PWA, bewusst kein MCP-Tool (Begründung `docs/MCP-PARITAET.md`).
- "Vom Brain empfohlen" (Design für Vollmacht-Karte `11DA4A38`): kein neues Feld/Tabelle; Marker = Kommentar im Review-Chat mit `authorKind=agent` und `authorLabel` "brain" (trim, ohne Groß-/Kleinschreibung), geschrieben per `add_comment {taskID, reviewID, agentName:"brain", body}`; Personen können `authorKind=agent` nicht setzen. Review-Listen (`GET /v1/reviews`, `list_reviews`, `list_pending_reviews`) liefern abgeleitet `brainRecommended`; `GET /v1/reviews?brainRecommended=true|false` filtert vor dem `limit` (nur REST). Text der Empfehlung/Zitat steht im Kommentar. `ReviewBrain` (gleiche Datei) ist die einzige Stelle der Regel.
- Neu PWA: Überblick, Tab Reviews (`overview/ReviewList.svelte`, Logik `lib/reviewBulk.ts`): Checkbox je Zeile (Name "Review auswählen: Titel"), "Alle sichtbaren auswählen" (tri-state `aria-checked=mixed`, nur gefilterte, höchstens 50), Filter "Alle (n)" / "Vom Brain empfohlen (n)" (Badge an der Zeile), Aktionsleiste (`section`, sticky unten, über der mobilen Navigation) "n ausgewählt" mit gemeinsamer Notiz, "Annehmen" / "Änderungen anfordern" (Notiz Pflicht), Bestätigung `alertdialog` mit Anzahl und Hinweis auf schwere Rückgängigmachung (Fokus auf der Bestätigung, Escape bricht ab, dann hebt auf), Ergebnismeldung (`status`, bei Teilfehlern `alert` mit Aufgabe und Grund je Fehlschlag, scrollt ins Bild). Auswahl verliert Zeilen, die verschwinden. Einzelentscheidung je Zeile unverändert.
- Verträge/Doku: `contracts/command-center.yaml` 1.5.0, Handbuch 1.27.0 (+embed, feste Versionen in `ChatThreadTests`/`CommandCenterTests`), `docs/MCP-PARITAET.md`, Screenshots `docs/screenshots/reviews-bulk/` (Desktop 1280 / mobil 390, hell/dunkel).
- Geprüft: `ReviewBatchTests` (10; vorher rot: Kompilierfehler wegen fehlender Typen): Rechte (Leser forbidden, Fremder not_found, benannter Reviewer), Teilergebnis, Audit je Review, zwei Konten, Obergrenze 50/51, Wiederholung, Duplikate, Rate-Limit, `brainRecommended` samt Filter. `scripts/reviews-batch-e2e.sh` (natives Backend, Scratch-SQLite, drei Konten, 12 Reviews, Teilfehler, `migrate` No-op): 32 Prüfungen ok. vitest 343 grün (6 neu, vorher rot), `npm run check` 0 Fehler, `npm run build` grün. Playwright `e2e/reviews-bulk.spec.ts` (echtes Backend, frische SQLite, `E2E_DB`): Chromium, WebKit, mobile-safari je 8/8; vorher rot (ohne Liste: keine Checkboxen); `passkey-flow` 21/21, `review-undo` 2/2 (Chromium). Voller `swift test` (SQLite): 552 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (195 s).
- Offen: Apple-App-UI (Stufe 2); Firefox nicht gelaufen; MariaDB nicht gelaufen (keine Migration, kein neues SQL ausser `~~`/`!~`-Filter auf `task_reviews.id`); Teilfehler-Test nutzt in der PWA einen In-Page-fetch-Wrapper (page.route greift in WebKit für diese Anfrage nicht); `brainRecommended` hat noch keinen Schreib-Helfer jenseits `add_comment`; Rate-Limit-Zähler `identity_rate_limits` wächst je Fenster (Bereinigung wie bei den anderen Limits).

## Checkpoint 13.11.2026: Karten-Detail mit Tabs, Stufe 1 (Karte `378554C5`, Branch `agent/karten-detail-tabs`)
- Neu (nur PWA, keine Backend-/Vertragsänderung): Tableiste im Karten-Fenster (Übersicht, Aktivität, Bericht, Pipeline, Änderungen, Tests) für Aufgaben-, Fragen- und Review-Karten; Bestätigungskarten haben keine Tabs. Übersicht = bisheriger Inhalt unverändert (Titel bleibt über den Tabs, Seitenleiste in jedem Tab). Aktivität = `TaskActivity` (für alle Projektmodi; fehlende deutsche Ereignisnamen ergänzt). Bericht = Fertigstellungs-Zusammenfassung (nur bei angenommenem Review), Fortschrittsnotizen chronologisch, Fragen mit Antworten, Review-Entscheidung, alles aus `taskContext`. Pipeline/Änderungen/Tests = ehrlicher Leerzustand, kein Fake-Inhalt.
- Tab im URL: `?card=task:<id>&tab=<overview|activity|report|pipeline|changes|tests>` (`Route.cardTab`, `cardDetail.tab/setTab`); Tabwechsel per `replaceState` (Zurück schließt weiter das Fenster, ein History-Eintrag je Karte); Standard-Tab steht nicht in der URL; unbekannter Tab = Übersicht. ARIA tablist/tab/tabpanel, Roving-Tabindex, Pfeile/Pos1/Ende aktivieren, Tableiste sticky und auf 390 px seitlich scrollbar (gewählter Tab wird sichtbar gescrollt), Tabwechsel setzt einen weggescrollten Panel-Anfang zurück.
- Code: `web/src/lib/cardTabs.ts` (Tabs, Tastenlogik, `buildReport`), `components/card/CardTabs|CardReport|CardTabEmpty.svelte`, Einbau in `CardDetailBody.svelte`, `routing.ts`, `cardDetail.svelte.ts`, `Workspace.svelte`. Reihenfolge der Notizen: die API liefert neueste zuerst mit Sekunden-Zeitstempel, daher erst umdrehen, dann stabil sortieren. `vite.config.ts`: Dev-Proxy um `/mcp` ergänzt (ohne ihn scheiterte `card-detail.spec.ts` "confirmation" mit 405, unabhängig von den Tabs).
- Geprüft: vitest 337 grün (8 neu, `tests/cardTabs.test.ts`; vorher rot belegt), `npm run check` 0 Fehler, `npm run build` grün. Playwright `e2e/card-tabs.spec.ts` gegen echtes natives Backend (SQLite, frische DB, Chromium): 11/11, erste Fassung rot (keine Tableiste); WebKit 11/11; `card-detail` 15/15, `project-repository` 4/4, `live-refresh` 1/1, `ui-nav` 6/6 (Chromium). Screenshots `docs/screenshots/karten-tabs/` (Desktop 1280 / mobil 390, hell/dunkel).
- Offen (Stufe 2): Daten für Pipeline, Änderungen (Diff), Tests und Kosten; Live-Verlauf im Aktivitäts-Tab (Karte `CCCFFB78`); Fortschrittsnotizen zeigen "Jemand" bei Personen-Sitzungen (bestehendes Verhalten); Aktivitätsliste ohne Gruppierung/Filter; Firefox nicht gelaufen; Apple-App nicht berührt.

## Checkpoint 13.11.2026: Kanalnachrichten createdAt mit Millisekunden (Karte `6114FC5A`, Branch `agent/kanal-createdat-ms`)
- Ursache: globaler Encoder `ContentConfiguration` (`Configure.swift`, `.iso8601`) schreibt nur volle Sekunden; die DB-Werte und der Cursor waren schon ms-genau. Folge: Nachrichten derselben Sekunde hatten identischen `createdAt`.
- Fix nur für `ChannelMessageDTO` (eigenes encode/decode, ISO 8601 mit `.SSSZ`, Dekodierung akzeptiert auch Sekunden); wirkt in REST und MCP (`JSONValue.encoded` nutzt dasselbe DTO). Globale Strategie unverändert. `contracts/voice.yaml` 1.1.1 (nur Beschreibung/Beispiel).
- Test: `ChannelTests.testCreatedAtCarriesMillisecondsAndOrdersMessagesWithinOneSecond` (vorher rot, jetzt grün).
- Offen: andere Zeitstempel (Voice-Job-DTOs, übrige APIs) bleiben bewusst bei Sekunden.

## Checkpoint 13.11.2026: Telefon T1 Schritt 3, Sprachaufträge und Runner-Fähigkeit "sprache" (Karte `639D606A`, Branch `agent/t1-3-sprachauftraege`)

- Neu: additive Migration `AddVoiceJobs`: `runner_devices.capabilities` / `disabled_capabilities` / `last_seen_at` (nullable, kommagetrennt, passt in VARCHAR(255)) und Tabelle `voice_jobs` (queued, claimed, done, failed, expired; `message_id` unique, Besitzer, Aufnahme, Lease, Generation, Antwortaudio, Fehlercode, Ergebnis-Digest, `expires_at` = Anlegen + 10 min). Code: `Sources/TodoKit/Voice` (`VoiceService` als einziger Fachpfad, `VoiceController`, `VoiceExpiryWorker`), kleine Eingriffe in `ChannelService` (voice_in erzeugt in derselben Transaktion den Auftrag oder sofort die Statusnachricht "Brain gerade nur per Text erreichbar.", Limits vor dem Speichern, Ablaufprüfung beim Lesen) und `AgentController` (Geräteliste mit `capabilities`, `disabledCapabilities`, `lastSeenAt`, damit auch MCP `list_runner_devices`).
- Runner-API `/v1/runner/voice/*` (Geräte-Token): `heartbeat` (Fähigkeiten, alle 30 s), `jobs`, `claim`, `jobs/{id}/claim|heartbeat|audio|reply-audio|result`. Lease 60 s, Generation je Claim; Reihenfolge der Prüfungen 404 fremdes Konto, 410 `job_ended`, 409 `stale_generation`, 404 anderes Gerät, 410 `lease_lost`. Ein laufender Auftrag je Konto (Kontozeile gesperrt), zweiter Runner übernimmt erst nach Lease-Ablauf (Generation + 1). Ergebnis: Transkript füllt `voice_in.text`, Antwort wird `voice_out` (mit Audio) oder `text`; wiederholtes Ergebnis nach Erfolg gibt 200 ohne Doppelschreiben. Verfall nach 10 min (Dienst alle 30 s, Lesen des Kanals, Runner-Aufrufe): `expired`, Aufnahme gelöscht, Statusnachricht. Besitzer-Schalter nur API: `PUT /v1/agents/devices/{id}/capabilities` (PWA-Schalter fehlt noch). Limits je Konto: 10 voice_in/min, 200/Tag, 5 offene Aufträge, Text 4000 Zeichen, Antwortaudio 5 MiB/120 s, Aufnahme nur an einer Nachricht (409). Keine Audio-/Textinhalte in Logs.
- Entscheidung `attachments.task_id` (offener Punkt aus Schritt 2, ADR 0030 "Umsetzung Schritt 3"): Spalte bleibt NOT NULL, aufgabenlose Voice-Anhänge tragen die Null-UUID (`Attachment.noTask`, `hasTask`); `begin` nimmt `taskID` nur für Rolle `voice` optional; Rechte allein über das Konto; Cleanup, Chat-Eintrag und Aufgabenlisten berücksichtigen es. Grund: SQLite kann NOT NULL nicht lockern ohne Tabellenneubau (destruktiv), Platzhalter-Aufgaben würden sichtbare Daten erzeugen.
- Verträge: `contracts/voice.yaml` 1.1.0 (Runner-Pfade, Fähigkeiten, Limits), `contracts/agents.yaml` 1.1.0 (Gerätefelder), `contracts/attachments.yaml` 1.2.0 (`taskID` optional für voice). Handbuch 1.26.0, `docs/MCP-PARITAET.md` (Sprachaufträge bewusst ohne MCP-Tool), ADR 0030, `docs/PLAN-TELEFON-T1.md`.
- Offen/Grenzen: kein Live-Refresh/Push bei Antwort oder Statusnachricht (Schritt 6); keine Aufbewahrungsfrist für erfolgreiche Aufträge, kein Export/Anonymisierung der Kanaldaten, keine Einwilligung (Schritt 7); System-Statustexte stehen als deutsche Konstanten in `VoiceService`; Limits fest, nicht konfigurierbar; S3-Aufnahmen werden bei failed/expired auf `deleted` gesetzt und erst von `cleanup-uploads` entfernt (nicht sofort); mehrere Macs: erster Claim gewinnt, keine Priorität (offene Frage 6); auf der SQLite-Testdatenbank kann der Verlierer eines gleichzeitigen Claims ein 500 "database is locked" statt 204/409 sehen (kein Zeilensperren-Äquivalent, MariaDB serialisiert über die Kontozeile).
- Geprüft: `VoiceTasklessAttachmentTests` (2) und `VoiceJobTests` (15; vorher rot belegt: Kompilier-/Verhaltensfehler wegen fehlender Typen und Routen; Claim-Wettlauf, Lease-Ablauf mit Übernahme und Fencing 409/410, Verfall nach 10 min durch Umschreiben der Zeitstempel, "nur per Text erreichbar", Limits, Mandanten, Migration wiederholbar). E2E `scripts/voice-jobs-e2e.sh` (natives Backend, Scratch-SQLite, zwei Konten, drei simulierte Runner-Geräte mit echten Geräte-Token, echter M4A-Anhang, kein Mock): 63 Prüfungen ok, "all checks passed", Exit 0; zweiter `migrate` No-op; kein Transkript/Antworttext im Backend-Log. Voller `swift test` (SQLite): 535 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (127 s). MariaDB 12.3.3 (eigener Wegwerf-Container auf Port 23317, danach samt Volume entfernt): voller `swift test --no-parallel` 535 Tests, 2 übersprungen, 0 Fehlschläge, Exit 0 (574 s); `voice_jobs` als utf8mb4 mit `datetime(6)`, Kaskaden-FKs, Unique auf `message_id`; neue Gerätespalten `varchar(255)`/`datetime(6)`. Apple-Targets nicht berührt.
- Nachbesserung nach Security-Review (13.11.2026, zweiter Commit auf dem Branch): (1) fehlende Aufnahme beim Claim wird als `failed` festgeschrieben (vorher mit dem 410 zurückgerollt, Stau am Kopf der Warteschlange); Claim ohne ID überspringt, per ID 410. (2) Cleanup löscht unreferenzierte aufgabenlose Voice-Anhänge nach 24 h (additive Spalte `attachments.created_at`, Migration `AddAttachmentCreatedAt`), Limit 10 offene lose Voice-Anhänge je Konto (429 `too_many_voice_attachments`). (3) Limits und `attachment_in_use` unter Kontozeilensperre in der Post-Transaktion. (4) `voice_in` verlangt aufgabenlosen Anhang (422). Alle vier vorher rot (16 Fehlschläge in 5 Tests), danach grün. Verträge: attachments 1.2.1, voice-Beschreibung; ADR 0030 mit Restpunkten (Capability-Widerruf wirkt erst beim nächsten Claim, kein Rate-Limit auf Runner-Endpunkten). Voller `swift test` SQLite: 541 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0; E2E `voice-jobs-e2e.sh`: 63 Prüfungen ok; MariaDB 12.3.3 (Wegwerf-Container Port 23317, entfernt): 541 Tests, 2 übersprungen, 0 Fehlschläge, Exit 0 (416 s).
- Nächster Schritt: T1 Schritt 4 (Runner-Sprach-Worker, Mac) bzw. Schritt 5/6 (Antwortlogik, App); Live-Refresh/Push für Kanalnachrichten ist Teil von Schritt 6.

## Checkpoint 13.11.2026: Telefon T1 Schritt 2, Kanal #brain (Karte `D908F09A`, Branch `agent/t1-2-kanal-brain`)

- Neu: Tabellen `channels` (owner_id, kind `brain`, unique je Konto) und `channel_messages` (kind `text|voice_in|voice_out|status`, author `person|agent`, text/Transkript, optional `attachment_id` auf einen fertigen Anhang mit Rolle `voice` des Kontos, optional `client_uuid` unique je Kanal, `created_at` auf ms gerundet), additive Migration `CreateChannels` (Fluent, kein Roh-SQL; Fremdschlüssel auf `users` mit Kaskade, Konto löschen blockiert nicht). Fluent kennt hier kein `ifNotExists`; "wiederholbar" heißt: zweiter `migrate --yes` ist ein No-op (im E2E belegt). Der Kanal wird beim ersten Schreiben angelegt, Lesen legt nichts an. Modellname `BrainChannel` (NIO `Channel` kollidiert).
- REST `GET/POST /v1/channels/brain/messages`: Person schreibt `text`/`voice_in`; Liste neueste zuerst, `limit` 1 bis 100 (50), `cursor` (`<ms>:<uuid>`), `since`; Idempotenz über `clientUUID` (200 bei Wiederholung, 409 bei anderem Inhalt). MCP `list_channel_messages` (`channels:read`) und `post_channel_message` (`channels:write`, Agent schreibt `text`/`voice_out`/`status`, nie `voice_in`). Ein Fachpfad: `ChannelService`. Neue Scopes samt Consent-Gruppe "Brain-Kanal" und i18n; bestehende Verbindungen behalten ihre Scopes und sehen die Tools erst nach neuer Zustimmung (kein erzwungener Re-Consent). Handbuch 1.25.0, `docs/MCP-PARITAET.md`, Vertrag `contracts/voice.yaml` 1.0.0, `contracts/oauth-mcp.yaml` 1.2.0.
- Offen/Grenzen: kein Live-Refresh/Push beim Eintreffen (Schritt 3/6); keine Aufbewahrung/Export/Anonymisierung der Kanaldaten (Schritt 7, ADR 0030); Anhang eines Kanaleintrags hängt technisch weiter an einer Aufgabe (`attachments.task_id` ist Pflicht, Entscheidung aus Schritt 1); PWA/App unverändert. Keine Inhalte in Logs (E2E prüft das Backend-Log).
- Geprüft: `ChannelTests` (7, vorher rot belegt: Kompilierfehler wegen fehlender Typen), E2E `scripts/channel-brain-e2e.sh` (natives Backend, Scratch-SQLite, zwei Konten, echter M4A-Anhang, echter OAuth-Token für /mcp, zweiter `migrate` No-op, kein Nachrichteninhalt im Backend-Log): alle Prüfungen ok. Voller `swift test` (SQLite): 518 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (176 s). MariaDB 12.3 (eigener Wegwerf-Container auf Port 23307, danach samt Volume entfernt): voller `swift test --no-parallel` 518 Tests, 2 übersprungen, 0 Fehlschläge, Exit 0 (550 s); Tabellen mit utf8mb4, `datetime(6)`, Kaskaden-FKs und Unique-Key (channel_id, client_uuid) geprüft.
- Nächster Schritt: T1 Schritt 3 (Sprachaufträge, Runner-Fähigkeit "sprache").

## Checkpoint 13.11.2026: Telefon T1 Schritt 1, Audio-Anhänge (Karte `976175A9`, Branch `agent/t1-1-audio-anhaenge`)

- Neu: Rolle `voice` mit `audio/mp4` (M4A, ftyp-Marken M4A/M4B/mp41/mp42/isom/iso2) und `audio/wav` (RIFF/WAVE), Magic-Byte-Prüfung im bestehenden Anhangsweg (`AttachmentService`, neu `AudioContainer.swift`). Grenzen: höchstens 5 MiB (413 bei `begin`) und 120 s (422 bei PUT/complete; Dauer aus M4A-`mvhd` bzw. WAV-Byterate und Datenlänge, nie vom Client; fragmentiertes M4A, fehlende oder Nulldauer = 422). Andere `audio/*`-Typen 415, Audio mit anderer Rolle oder `voice` mit Nicht-Audio 400. Genau 120 s und genau 5 MiB sind erlaubt. Download unverändert privat (`private, no-store`, nosniff, Range), fremdes Konto 404, keine Vorschau (415).
- Keine Migration (Rolle und Medientyp sind Text), Rollen/Typen/Limits der bisherigen Anhänge unverändert, MCP-Schemas unverändert (siehe `docs/MCP-PARITAET.md`). Vertrag `contracts/attachments.yaml` 1.1.0.
- Geprüft: `VoiceAttachmentTests` (6, vorher rot belegt), E2E `scripts/voice-attachments-e2e.sh` gegen natives Backend mit Scratch-SQLite und echten afconvert-M4A/WAV (29 Prüfungen ok). Gesamtlauf `swift test`: 511 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0 (345 s).
- Grenzen: Dauer aus Container-Metadaten (ein M4A mit gefälschtem `mvhd` kann länger sein, bleibt aber durch 5 MiB begrenzt); MariaDB nicht nötig (kein SQL geändert), nicht gelaufen; keine PWA-/App-Änderung. Nächster Schritt: T1 Schritt 2 (Kanal #brain).

## Checkpoint 13.11.2026: Repository-Anzeige springt nicht mehr (Board-Karte `A9796ED2`, Branch `agent/repo-anzeige-stabil`)

- Ursache (reproduziert, nicht die Vermutung "Remount"): `RepositoryLine` wird nicht neu gemountet, aber ihr Lade-Effect lief bei jedem Hintergrund-Refresh erneut. `projectID` kommt als Getter-Prop (`project.id` aus `workspace.projects.find`); wird die Projektliste neu geladen (Live-Event, Poll), ist `project` ein neues Objekt und der Effect gilt als abhängig, obwohl die ID gleich bleibt. Folge: `phase='loading'`, "Abgleich wird geladen", der Rest der Seite springt. Fix: `const stableID = $derived(projectID)`; der Effect liest nur das Derived (Wertvergleich), lädt also nur beim ersten Laden und bei echtem Projektwechsel. Dazu `min-h-9` am Container.
- Verworfen: der uncommittete Vorgängerstand (`refreshKey`, stilles Nachladen) im Hauptrepo; im Test lief die Ladezeile damit weiter (12 Wiederholungen, CLS 0,88 Desktop). Nicht übernommen.
- Messung (Playwright Chromium, echtes Backend SQLite, 3 Bindungen mit langen Namen, 24 s Hintergrundänderungen alle 2 s): vorher Desktop CLS 0,52 / 6 Ladezustände, mobil 390 px CLS 1,10 / 5; nachher Desktop 0 / 0, mobil 0 / 0. Test `web/e2e/repo-line-stability.spec.ts`, Screenshots `docs/screenshots/repo-anzeige/`.
- Geprüft: vitest 329 grün, `npm run check` 0 Fehler, Build grün, Playwright `project-repository` 4/4, `live-refresh` 1/1. Firefox/WebKit nicht gelaufen. Kein Backend-/Vertragseingriff.
- Offen: `CommandCenter.svelte` hat dieselbe Getter-Eigenschaft in den Effects (`void projectID`) und holt das Board bei jedem Projektlisten-Refresh doppelt; harmlos (kein Flackern), aber ein `$derived`-Guard wäre sauberer.
- Nachtrag 13.11.2026, WebKit/Firefox: `e2e/repo-line-stability.spec.ts` läuft jetzt in allen Projekten (Anmeldung über `signedInPage`, kein Skip mehr). Die Layout-Shift-API gibt es nur in Chromium (`PerformanceObserver.supportedEntryTypes`); dort bleibt der CLS-Wert Pflicht (< 0,01), sonst zählen Ladezustand, Remounts und geometrische Sprünge (je Frame Höhe der Repo-Zeile und Oberkante des Boards, Abweichung = Sprung) für alle Browser. Ergebnis (frische SQLite, echtes Backend, 24 s Hintergrundänderungen): Chromium Desktop/mobil 0 Ladezustände, 0 Remounts, 0 Sprünge, CLS 0; WebKit Desktop/mobil 0/0/0 (CLS-API nicht vorhanden), 2/2 grün. Mutationsprobe WebKit (Effect wieder mit `projectID` statt `stableID`): rot, 12 Ladezustände, 36 Sprünge (Zeile 204 <-> 36 px, Board 660 <-> 492 px) auf Desktop. Firefox: nicht gelaufen, Playwright-Firefox 157 startet auf diesem Mac nicht (`Could not find profile folder`, auch mit absolutem leerem Profilordner und ohne Sandbox); Lücke bleibt.

## Checkpoint 13.11.2026: Board wird nach Projektlisten-Refresh nur einmal geladen (Board-Karte `65857554`, Branch `agent/board-einfach-laden`)

- Ursache (belegt): `CommandCenter.svelte` las `projectID` (Getter-Prop `project.id`) direkt in den vier Fetch-Effects und, synchron im Effect, in `params()`/`fetchQuestions`/`fetchReviews`/`fetchUpdates`. Wird die Projektliste ersetzt (Live-Event, Poll, Umbenennen), ist das Projekt ein neues Objekt, die Effects laufen erneut: zweiter Board-Abruf neben dem Live-Refresh. Bei gleichzeitigem Eintreffen fasst die Anfragetabelle in `api.ts` beide zu einer Netzanfrage zusammen (maskiert); kommt die Projektliste später, gehen zwei Anfragen raus.
- Fix: `let { projectID: projectIDProp } = $props(); const projectID = $derived(projectIDProp);` (Wertvergleich), alles darunter liest das Derived. Keine Verhaltensänderung sonst.
- Test: neu `web/e2e/board-single-fetch.spec.ts` (Chromium, echtes Backend, SQLite): Projekt umbenennen über REST, `GET /v1/projects` künstlich 1,2 s verzögert, Board-Anfragen (`/v1/command-center?projectID=…`, ohne `limit=1`) zählen, 3 Runden. Vorher rot (2 Anfragen statt 1, Runde 1), nachher grün. Ohne die Verzögerung war der Test auch vorher grün (Zusammenfassung gleichzeitiger GETs), deshalb die Verzögerung.
- Geprüft: Playwright board-single-fetch 1/1, project-repository 4/4, live-refresh 1/1, menus-and-modes 11/11, ui-nav 6/6 (je frische SQLite, Chromium); vitest 329 grün; `npm run check` 0 Fehler; `npm run build` grün. Eine Spec `board` gibt es nicht. Kein Backend-/Vertragseingriff, kein Push.
- Offen: andere Komponenten mit Getter-Props in Effects nicht durchsucht (`RepositoryLine` hat den Guard seit `a040846`, Branch `agent/repo-anzeige-stabil`).

## Checkpoint 13.11.2026: Browser-Matrix Firefox/WebKit (Board-Karte `32C95F81`, Branch `agent/browser-matrix`)

- Ergebnis und Tabelle je Spec: `docs/BROWSER-MATRIX.md`. Chromium 142 grün/0 rot/11 übersprungen (mail, server-settings ohne Mail-Senke); Firefox, WebKit, mobile-safari je 35 grün/0 rot/118 übersprungen (Specs ohne `signedInPage` sind Chromium-only). Echtes Backend (SQLite), je Spec-Datei frische DB, Playwright 1.65.0.
- Firefox-Ursache: Playwright 1.64.1 (`firefox-1555`, 157) startet auf diesem Mac nie (`Could not find profile folder`, auch direkt im Terminal); `firefox-1572` aus Playwright 1.65.0 läuft. Fix wäre das Anheben von `@playwright/test` auf 1.65.0; nicht umgesetzt (keine Abhängigkeitsänderung ohne Freigabe).
- Änderungen: `web/vite.config.ts` Dev-Proxy um `/mcp` und `/.well-known/` ergänzt (vier Specs riefen MCP/Resource-Metadaten über die Vite-Origin auf); `invite-link.spec.ts` mit Chromium-Skip-Guard. Keine Produktfehler gefunden.
- Offen: `mobile-chrome` nicht gelaufen; Passkey-Ablauf in Firefox/WebKit weiterhin nicht geprüft (kein virtueller Authenticator); `mail`/`server-settings` ohne Senke nicht gelaufen; Playwright-Anhebung auf 1.65.0 durch Lino.

## Checkpoint 13.11.2026: Aufgabendetail, Beschreibung überlappt Folgeabschnitte (Karte `CECF3338`, Branch `agent/detail-beschreibung-ueberlappung`)

- Ursache: In `InlineEdit.svelte` hatte der Beschreibungsblock `min-h-9` (und das Bearbeitungsfeld `min-h-24`). Ein explizites `min-height` hebt das automatische Minimum eines Flex-Items auf; `card-main` ist eine Flex-Spalte mit fester Höhe (Grid-Zelle, `overflow-y-auto`), also schrumpfte der Block auf 36 px und der Text lief in "Unteraufgabe hinzufügen", Anhänge usw. hinein (Länge der Beschreibung entscheidet; kurze Texte fielen nicht auf).
- Fix: `shrink-0` an beiden Elementen. Neue Spec `web/e2e/detail-description-overlap.spec.ts` (Bounding-Boxes; 1280 und 390 px, hell und dunkel; lange Aufzählung plus 240-Zeichen-Wort), rot vor dem Fix (Beschreibungsende 996 statt <= 329), 4/4 grün danach. Screenshots `docs/screenshots/detail-ueberlappung/` (before: nur 1280 dunkel, da serielle Spec nach dem ersten Fehler stoppt; after: alle vier).
- Geprüft: vitest 329, `npm run check` 0 Fehler, Build grün, `card-detail.spec.ts` Gruppe "layout of the card window" 5/5. Nicht geprüft: Firefox/WebKit; `card-detail` "confirmation" scheitert in dieser Scratch-Umgebung an der OAuth-Zustimmung (`redirect_uri` fehlt, Umgebung/Issuer, nicht mit der Änderung zusammenhängend, nicht auf main gegengeprüft), die übrigen Tests der Datei liefen dadurch nicht komplett.
- "Hochladen" rot im Screenshot: Akzentfarbe des Nutzer-Themas, kein Defekt.

## Checkpoint 12.11.2026: Lage-Ampel (Board-Karte Vibecoding `629F1CB5`, Branch `agent/lage-ampel`)

- Neu: `PUT /v1/system-status[?source=]` (Runner-Gerätetoken des Mac-Wächters oder Sitzung) speichert den letzten Lagestand je Konto und Quelle (Tabelle `system_status`, additive Migration `CreateSystemStatus`, vor Serve `App migrate --yes`); `GET /v1/system-status` und MCP `get_system_status` (account:read) lesen. Bekannte Felder werden geprüft (Ampeln gruen|gelb|rot, Zahlen, `codex`-Objekt, `zeit`), Rest bleibt erhalten; max. 16 KB, 10 Quellen. Vertrag `contracts/system-status.yaml`, Handbuch 1.23.0.
- Live: das Modell hängt an der `live_events`-Middleware, jede Meldung ändert das Live-Token (ADR 0022); die PWA lädt dann neu, dazu 60-s-Poll. PWA: Zeile `SystemStatusBar` im Überblick (Claude, Codex, Platte, "Stand vor X min", älter als 30 min grau).
- Geprüft: `SystemStatusTests` (9), vitest `systemStatus.test.ts`, Playwright `e2e/system-status.spec.ts` gegen echtes Backend (SQLite). Nicht geprüft: MariaDB-Migration (JSON-Feld), Apple-App (Folgekarte "Apple: Lage-Ampel anzeigen").
- Wächter (`orchestrator/tools/waechter.py`) meldet nach dem Schreiben von `status.json`; Token aus Schlüsselbund `todolino-waechter` oder `~/.config/todolino-waechter/token`.

## Checkpoint 12.11.2026: Entscheidungsjournal und Morgenansicht (Karte F8597ECB)

- Branch `agent/entscheidungs-journal`: Tabelle `task_decisions` (Migration `CreateTaskDecisions`), MCP `record_decision`/`list_decisions`/`review_decision` (Scopes `tasks:write`/`tasks:read`), REST `POST/GET /v1/tasks/{id}/decisions`, `GET /v1/decisions`, `POST /v1/decisions/{id}/review`; Tagesbericht: Abschnitt `decisions`, `summary.decisionsToReview`, Zeile "N Entscheidungen zu prüfen"; Handbuch 1.24.0, command-center 1.4.0. Rollback bleibt Git; das Journal markiert nur (ok / rollback mit Begründung als Präzedenzfall). Eigene Entscheidungen darf eine Verbindung nicht prüfen.
- Verwandte Karte 09A07010 "Entscheidungsprotokoll als eigener Typ" war im Code nicht vorhanden; das Journal deckt sie ab.
- Offen: PWA-Ansicht (Folgekarte), Deploy nur durch Lino (Migration, neue Tools: /mcp-Reconnect).

## Checkpoint 6.11.2026 (Nachtrag): Freitext in "Für dich", Namensfeld der Zustimmungsseite

- Auf `main` (`0e975e4` und Merge der Consent-Spec), kein Push, keine Migration. "Für dich" nutzt bei Optionsfragen `QuestionAnswer` (neues Prop `bare`), damit gibt es dort ebenfalls "Oder eigene Antwort schreiben". Selbst geprüft: vitest 320, Build; laut Worker Playwright `for-you` 3/3, `freetext-review` 3/3 (neuer Test bei 320 px). Nicht geprüft: Firefox/WebKit, hell/dunkel, Fehlerpfad "schon anderswo beantwortet", Apple-App. Karte `BBBE29C1` bleibt bei 95 %.
- `web/e2e/oauth-consent.spec.ts` deckt jetzt das Namensfeld der Server-Zustimmungsseite ab (Vorbelegung, Standardname, 81 Zeichen → 400 `invalid_name`, 80 gespeichert). Laut Worker 8/8 grün in Chromium gegen frische SQLite, kein Produktfehler; selbst nicht erneut ausgeführt. Karte `8E538037` damit geklärt.

## Checkpoint 6.11.2026 (abends): Mehrfache Repository-Bindungen je Projekt (Board-Aufgabe `BE954C5C-D70B-4F25-8612-F48B53521899`, Plan `docs/PLAN-MEHRFACH-REPOSITORY-BINDUNGEN.md`, ADR 0029)

- Alles lokal auf `main@6697c84` gemergt, kein Push, kein Deploy. Migration `AddProjectRepositoryBindings` (additiv, wiederholbar; vor Serve `App migrate --yes`); Alttabelle `project_bindings` bleibt als Altlast. Handbuch 1.17.0, Plugin 1.7.0, `contracts/project-sync.yaml` 1.1.0.
- Stand: Schritt 1 Modell/Migration/Service (`459365a`), Schritt 2 REST/MCP (`list_repository_bindings`, `unbind_repository`, optionales `repository` bei `record_sync`/`get_sync_status`, `bindings`/`staleBindings`), Schritt 3 Handbuch/Plugin/ADR, Schritt 4 PWA-Liste mit Hinzufügen/Lösen (`266a012`), Audit-Nachbesserung (`6697c84`: Constraint-Mapping, keine Credentials im Plugin-Hinweis).
- Verhalten: ein Projekt ist veraltet, sobald eine Bindung nicht frisch ist; max. 10 Bindungen; ohne `repository` bei mehreren Bindungen `repository_required`. `unbind_repository` schreibt keinen Aktivitätseintrag (es gibt keine Projekt-Aktivität), liefert `effect`.
- Geprüft (selbst, auf `main@6697c84`): `swift test` 453 Tests, 20 übersprungen, 0 Fehlschläge; Hook-Tests 0 FAIL; vitest 320 grün, Build grün (Stand `266a012`). Playwright 4/4 Chromium und `npm run check` 0 Fehler laut Worker. Security-Audit statisch: keine kritischen bis mittleren Befunde.
- Nicht geprüft: MariaDB (Migration, `ignoreExisting`), Apple-App, Firefox/WebKit, Screenreader; FK-Race bei parallelem Projektlöschen nur über die Mapping-Funktion getestet. Mehrere Worker belegten den roten Testzustand nicht (Schritte 1, 2).
- Offen/Nächster Schritt: Karte `BE954C5C` und `30A4C13A` abschließen; Rückbau der Alttabelle in späterer Migration; `owner_id`-Drift der Bindung bei Eigentümerwechsel prüfen (bestehende Lücke); Server-Update durch Lino (Image bauen, `App migrate`).

## Checkpoint 6.11.2026 (spät): Parallelrunde Worker (Orchestrator-Sitzung, Details siehe `docs/AGENT-ARBEITSWEISE.md`)

- Auf `main` gemergt, kein Push, keine Migration, keine Vertragsänderung: (1) `scripts/test-update.sh` (`b614770`; Fix aus `6f5290d` wirkt, 4 Fälle, ohne `unset` 2 rot belegt; Karte `86632B82` erledigt). (2) PWA: Zeile "Repository: <Name>" im Überblick-Tab (`bb409be`, `RepositoryLine.svelte`; vitest 313 selbst geprüft, Build/Playwright 2/2 laut Worker; Karte `30A4C13A` bei 60 %). (3) SMTP-Test: `waitFor("QUIT")` im Fake-Server (`64072a6`; Ursache war Test-Rennen, mit 0,3-s-Verzögerung rot belegt, danach 10/10 und 20/20 grün unter Last; natürlicher Flake nie reproduziert, Karte `66711FBB` bleibt offen).
- Board abgeglichen: fünf Karten erledigt gesetzt (Graph langsam, PWA-Performance, backend-pinned, Zugriffshinweis, Teilen-Fenster MCP). Bewusst offen: `5288F3C0`, `8C9D4BB6`, `BBBE29C1`, `4E633799`, `8E538037` (unklar, ob Zustimmungsseite im Browser geprüft). Neue Karte `BE954C5C`: Backend mit mehreren Repository-Bindungen je Projekt (Entscheidung 2.11. liegt vor; frühere STATUS-Aussage "wartet auf Nutzerentscheidung" ist überholt).
- Grenzen: nur SQLite; MariaDB, echter Swarm, Safari/Mobile nicht geprüft. Der Haiku-Testlauf (185 Tests) war wegen `tail -30` unbrauchbar; maßgeblich ist der eigene Lauf 440 Tests/0 Fehlschläge auf `main@03fb13e` (vor diesen drei Merges; seither nur Teilläufe).
- Nächster Schritt: Gesamtlauf `swift test` + vitest nach den Merges, dann `BE954C5C` (Backend Mehrfach-Bindung) per swift-worker, danach PWA-Liste.

## Checkpoint 6.11.2026: Plan-Keys beim Verschieben, Agenten-Arbeitsweise (Board-Aufgabe `730FA055-9738-489E-A557-EAE2AC7AEE1F`)

- Alles lokal auf `main` gemergt, kein Push, keine Migration, keine Vertragsänderung. Arbeitsweise ab jetzt: Hauptsession koordiniert, Worker/Verifier/Explorer in Subagenten (`docs/AGENT-ARBEITSWEISE.md`, Projekt-Subagenten unter `.claude/agents/`, werden evtl. erst nach Session-Neustart geladen). Modelle frei: Sonnet, Haiku, gpt-6.1-sol, terra; Opus und gpt-6-astra nur mit Genehmigung (Nutzerentscheidung 6.11.2026, auch in `AGENTS.md`).
- Ursache: `PlanningService.update` räumte beim Projektwechsel vieles auf, ließ aber `task_external_keys.project_id` stehen; `list_plan_keys` war in beiden Projekten leer, ein erneuter `import_plan` im Ziel legte Duplikate an.
- Fix (`a276d99`, `Sources/TodoKit/PlanningExt/PlanningExtService.swift`): Key wandert ins Zielprojekt; ist der Key im Ziel belegt, gewinnt das Ziel und die verschobene Aufgabe verliert ihren Key. Der REST-Controller `PlanningController.updateTask` war durch `PlanningCompletionMiddleware` verdeckt; er ruft jetzt ebenfalls `PlanningService.update` (`1cf88ac`), eine Implementierung für REST und MCP.
- Tests: `testMovingTaskKeepsPlanKey` (ohne Fix rot belegt), `testRestMoveCleansUpLinksAndCarriesPlanKey`, plus Randfälle (Key-Kollision, ohne Key, Rückverschieben, Eltern/Kind) in `ProjectSyncTests`. Gesamtlauf auf `main@03fb13e` selbst ausgeführt: `swift test` 440 Tests, 20 übersprungen, 0 Fehlschläge, Exit 0, 109 s. Unabhängiger Verifier bestätigte die beiden Akzeptanzkriterien.
- Grenzen: nur SQLite; MariaDB, Linux und die Apple-App nicht geprüft; Controller-Pfad ist durch die Middleware weiter praktisch nicht getrennt testbar. Die verschobene Aufgabe verliert bei Key-Kollision den Key ohne Hinweis in der Antwort (bewusst, nicht gemeldet).
- Nächster Schritt: Board mit dem Code abgleichen (viele Karten stehen auf "Läuft", obwohl auf `main`), Review `598FA538` (Chat) wartet auf den Nutzer; danach Aufgabe aus "Bereit" (z. B. "update.sh: falsche URL im Health-Check", "PWA: verknüpfte Repositories anzeigen").

## Checkpoint 3.11.2026: Aktuelles Projekt im MCP (Agent claude-code@current-project, Board-Aufgabe `5288F3C0-ACF4-4AE4-A99A-A7FDFE60C674`)

- Worktree-Branch, lokal committed, kein Push, keine Migration, Web unverändert. Handbuch 1.16.0 (Embed neu erzeugt).
- Ursache: Ein Login gilt für alle Projekte, der Server kennt das Arbeitsprojekt nicht (weder OAuth noch `initialize` tragen es). Kleinster Weg: `get_command_center`, `list_open_questions`, `list_pending_reviews` nehmen `projectID` (aus `.todolino.json`) und `scope` (`project` Standard, `account`). Antworten tragen `currentProject {id,name}`; mit `projectID` auf Projekt samt Unterprojekten gefiltert, mit `scope=account` alles mit `foreignProject: true` an fremden Einträgen und `hint`; ohne `projectID` wie bisher plus `hint` und `currentProject: null`.
- Formänderung (MCP): die beiden Listen antworten `{currentProject, hint?, items}` statt blankem Array. REST unverändert. Code: `Sources/TodoKit/MCP/MCPProjectContext.swift`, `MCPWorkflowTools.swift`, `MCPCompact.swift` (`foreignProject` bleibt bei `fields`).
- Plugin: Session-Start-Hook nennt die `projectID` und verlangt sie bei allen drei Aufrufen; Skill `todolino`, `sync`, CLAUDE.md-Vorlage: fremde Projekte nie bearbeiten, erwähnen, anbieten. Prompts `session_start`/`sync_project` übergaben die `projectID` schon.
- Doku: `docs/agent-manual.md`, `docs/MCP-PARITAET.md`, `contracts/command-center.yaml` (Beschreibung, additiv).
- Geprüft: neu `MCPCurrentProjectTests` (Filter, currentProject, foreignProject, Unterprojekt, hint, Fehlerfälle, Abfragezahl der Auflösung konstant bei 1 bis 11 Projekten); `MCPCompactTests`, `CommandCenterTests`, `OverdueTests`, `ProjectSyncTests` grün; `claude-plugin/tests/test-hooks.sh` grün; Gesamtlauf siehe Bericht.
- Offen: "Standard auf das gebundene Projekt einschränken" kann der Server nur mit `projectID`; ohne Parameter bleibt alles sichtbar (mit Hinweis), damit bestehende Clients nicht brechen. Echter Live-MCP und Linux/MariaDB nicht geprüft; Apple-App/Codex-Wrapper ungeprüft (Formänderung der Listen).

## Checkpoint 3.11.2026: Freitext bei Fragen, Review-Eingabe im Chat-Stil, Anhang-Upload (Agent claude-code@pwa-freetext)

- Board-Aufgaben `BBBE29C1` (Freitext), `8C9D4BB6` (Upload); nicht erledigt gesetzt, kein Review. Worktree-Branch, kein Push, keine Migration.
- Freitext: `POST /v1/questions/{id}/answer` nimmt additiv `freeText: true` (Antwort darf bei Optionen eigener Text sein; ohne Flag bleibt `invalid_answer_option`). Gilt auch für Runner-Fragen (`AgentService.answer(freeText:)`). MCP `answer_question` und Handbuch unverändert (Agenten antworten nur stellvertretend, bleiben bei den Optionen); Vertrag `contracts/command-center.yaml` angepasst. PWA `QuestionAnswer`: Optionen plus Chat-Feld "Oder eigene Antwort schreiben".
- Review: `ReviewDecision` nutzt `ChatField` (Senden-Knopf im Feld = Änderungen anfordern, Notiz nötig, Strg/Cmd+Enter) und einen runden Knopf "Freigeben" (vorher "Annehmen"). Testids unverändert.
- Upload-Ursache: `TaskAttachments` brach bei "Hochladen" ohne gewählte Datei still ab ("passiert nichts"). Jetzt öffnet der Knopf die Dateiauswahl, die Auswahl startet den Upload.
- Geprüft: vitest 310, Build grün, `swift test --filter CommandCenterTests` 6/6 (Test nutzt freeText), Playwright (frische SQLite, Chromium) neu `freetext-review.spec.ts` 3/3, `review-undo` 2, `card-detail` 15, `passkey-flow` 21.
- Nicht geprüft: Vollständiger `swift test`, Linux/MariaDB, Firefox/WebKit, Screenshots hell/dunkel/mobil der neuen Review-Eingabe nicht angesehen; "Für dich" (Feed-Aktionen, `ForYouView`) bietet bei Optionsfragen weiterhin nur Optionen; Apple-App unverändert.

## Checkpoint 3.11.2026: Überfällige Aufgaben im MCP (F75F1E09)

- Ziel/Stand: Branch `worktree-agent-a75096a8dcc0a3252`, Backend/PWA-Repo; `summary.overdue` zählt sichtbare nicht erledigte Aufgaben mit Planning.dueAt vor Serverzeit (auch Backlog/Unteraufgaben, vor Kartenfiltern/Limit). Karten: eigene `dueDate`, `nextDue` ohne erledigte Aufgaben/Kinder; REST/MCP `overdue=true` mit gemeinsamem SharingSnapshot-Listenpfad und gebündelter Planung. Keine Migration, kein Push/Deploy/Review, Apple/Web unverändert.
- Ursache: kein Überfällig-Zähler/Listenfilter, MCP-Liste ohne Planning; `nextDue` enthielt erledigte Kinder, Planung alter Kinder fehlte. Verträge/Schemas, Handbuch 1.15.0 samt Embed und Plugin-Hinweis angepasst; veraltete doppelte x-oauth-scopes-Zeile im bestehenden oauth-mcp-Vertrag entfernt (Syntaxfehler).
- Geprüft: finaler nativer `swift test --scratch-path /private/tmp/claude-501/main-build --build-system native --disable-sandbox --skip-update` mit TMPDIR/Modulcache unter eigenem `/private/tmp/todolino-overdue`: 433 Tests, 407 bestanden, 20 übersprungen, 6 Testfälle fehlgeschlagen/7 Meldungen ausschließlich Socket-Sandbox (AttachmentUploadAuthOrder: bind EPERM + UnsupportedOperation; fünf SMTPClientTests: bind EPERM), 163 s. Neue OverdueTests 2/2 grün: REST/MCP-Parität, kompakt/voll, Done/Backlog/Unteraufgaben, verstecktes Unterprojekt/OAuth-Grant, strikte Zeitgrenze. QueryHistory konstant: Liste 9, Command Center 28 bei 3→18 Aufgaben/2→17 Projekten. Drei YAML-Verträge und diff --check grün. Standard-SwiftBuild scheiterte an gesperrten Compiler-/Modulcachepfaden; derselbe main-build blieb erhalten.
- Grenzen/Übergabe: Linux/MariaDB und echter Live-MCP-Server nicht geprüft; vitest entfällt (Web unverändert). Kein Commit: git add scheitert an `.git/worktrees/agent-a75096a8dcc0a3252/index.lock` außerhalb der Schreibfreigabe (Operation not permitted); alle 17 betroffenen Dateien uncommittet, vollständiger Patch `/private/tmp/todolino-overdue.patch`. Todolino-Tools fehlen in dieser Codex-Sitzung; nächster Schritt für Wrapper: Änderungen committen, dann claim/post_progress mit Commit auf `F75F1E09-471B-4D23-B717-2812CFD76D62`, nie erledigen/kein Review; Sockettests außerhalb Sandbox nachholen. Eigene Logs/Scratch/SQLite-Daten entfernt, main-build erhalten, eigene Test-/Buildjobs beendet; Prozessinventar ps durch Sandbox gesperrt.

## Checkpoint 3.11.2026: Graph-Ansicht beschleunigt (Agent claude-code@graph-perf, Board-Aufgabe `3A14AE17-61BC-4674-9C5D-764DE79FDFA8`)

- Worktree-Branch, lokal committed, kein Push, kein Deploy, keine Migration (kein neuer Index noetig). Vertrag additiv: `GET /v1/planning/dependencies?details=true` (`contracts/planning-ext.yaml`); ohne den Parameter ist die Antwort unveraendert (Bytegroesse vorher/nachher gleich).
- Ursachen (gemessen, Debug-Build, SQLite, 660 Aufgaben, 30 Projekte, 6 Wurzeln je 4 Unterprojekte, 87 Abhaengigkeiten, 68 Features/84 Unteraufgaben, 14 Meilensteine, 70 Claims; nicht im Repo): Server N+1, nicht JS. `dependencies` prueft je Aufgabe die Rechte (`task(id)` = Projekt + Sharing-Kette einzeln), `milestones` je Mitglied. Browser lud zusaetzlich je Unterprojekt die komplette Aufgabenliste (bis 40 Aufrufe) und wartete auf alle; jedes Oeffnen lud alles neu.
- Zahlen vorher -> nachher (Server, ohne Netz): `dependencies` Projekt 105 ms/310 SQL -> 19 ms/17; mit Unterprojekten 633 ms/2237 SQL -> 29 ms/17; `milestones` 334 ms/1193 SQL -> 21 ms/17 (17 = Grundrauschen der Anfrage, konstant). Neuer Aufruf `details=true`: 25 ms (Projekt, 22 KB) bzw. 41 ms (mit Unterprojekten, 82 KB), 21 SQL.
- Browser (Chromium, 60 ms Latenz, 20 Mbit): "Mit Unterprojekten" einschalten 7 Aufrufe/143 KB, langsamster 545 ms -> 1 Aufruf/82 KB, ca. 100 ms. Erneut oeffnen (in der App): 301 ms bis zur ersten Zeile, 3 Aufrufe/47 KB -> 38 ms (letzter Stand sofort, Aktualisierung im Hintergrund), 1 Aufruf/22 KB. Kalter Direktaufruf: 857 -> 877 ms (Rauschen; App-Start mit `/me`, Projekten usw. dominiert, Graph-Aufrufe 3+ -> 1, gesamt 17 -> 16 Aufrufe).
- Layout `layoutGraph` (Wartelisten-Suche und Spurensuche waren linear je Schritt): 8000 Aufgaben 416 -> 59 ms, 6000 mit Feature mit 2000 Unteraufgaben 284 -> 80 ms, 700 Aufgaben 17 -> 12 ms (nie der Engpass bei realen Groessen). Ausgabe bytegleich (SHA-1 von Zeilen/Spuren/Farben bei 3 grossen Eingaben, als Test fixiert). Rendering: 264 Zeilen = ca. 3900 DOM-Knoten, 2 Long Tasks von ca. 150 ms bei 4-fach gedrosselter CPU (ca. 40 ms ungedrosselt); Pfeiltasten 40x 234 -> 111 ms (content-visibility auf Zeilen); Tastatur/Scroll/Hover ohne Long Tasks.
- Aenderungen: Backend `PlanningToolService.swift` (`ReadScope` aus einem `SharingSnapshot`, `projectDependencies` und `milestones` gebuendelt ueber `milestoneRows`, `details`), `PlanningExtController.swift` (DTOs additiv). PWA: `api.taskGraphDetails`, `TaskGraph.svelte` (ein Aufruf statt Listen je Projekt + Graph + Meilensteine, Modul-Cache je Projekt/Umfang mit stale-while-revalidate, unveraenderte Antwort aendert nichts, Skeleton statt Text, Zeilen nach Aufgaben-ID verschluesselt, `content-visibility`), `taskGraph.ts` (Min-Heap, Spurindex).
- Tests: `swift test` gesamt 431, 20 uebersprungen, 0 Fehlschlaege (neu `testGraphDetailsAndBatchedMilestonesRespectVisibility`: Felder, schlanke Standardantwort, Mitglieder aus Unterprojekt, versteckte Unterprojekt-Aufgabe nie in Knoten/Meilensteinen/Liste); vitest 310 gruen (neu `taskGraph.perf.test.ts`: Zeitgrenzen und Layout-Gleichheit); Build gruen; `npm run check` nur bekannter `./$types`-Fehler; Playwright `task-graph.spec.ts` 5/5 (frische SQLite, Chromium).
- Offen/Grenzen: nur SQLite, Debug-Build, kein echtes Netzwerk/Proxy/Kompression, MariaDB nicht ausgefuehrt (Abfragen sind Standard-Fluent, gestueckelt zu je 500 IDs). Cold-Start der App selbst (JS-Boot, `/me`) nicht Teil dieser Aufgabe. `tasks` (alle, 178 KB) laedt die App weiterhin beim Start fuer die Seitenleiste. Der Modul-Cache wird beim Abmelden nicht geleert (andere Caches der App auch nicht; nur sichtbar, wenn dieselbe Person-Sitzung wechselt).

## Checkpoint 3.11.2026: Aufgaben-Graph im Git-Client-Stil (Agent claude-code@git-graph, Board-Aufgabe `4E633799-F7B9-4704-BB9C-9D224798ACF3`)

- Worktree-Branch, lokal committed, kein Push, kein Deploy, keine Migration. Route `/project/<id>/graph` und Einstieg unveraendert; die alte Netzansicht ist ersetzt.
- Ansicht: eine Zeile je Aufgabe (Titel, Badges, Agent/Projekt, Datum, 7-stellige Kurz-ID), links Spuren mit Knoten und Kurven; Offenes oben, Linie "Jetzt", Erledigtes darunter (neu oben). Feature = Merge-Knoten (Plus) mit Feature-Pille, Unteraufgaben zweigen ab; "wartet auf" = gestrichelte Spurverbindung; Meilensteine = Tag-Pillen (gefuellt = veroeffentlicht, gestrichelt = geplant) an der Zeile der Aufgabe. Builds: siehe Nachtrag unten. Auf 300 Zeilen begrenzt, "weitere Zeilen laden"; unter `sm` nur Titel und Graph.
- Code: `web/src/lib/taskGraph.ts` (reine Funktionen `layoutGraph`, `filterGraph`, `limitLayout`, `neighbourNode`; Farbindex je Strang per Hash, freie Farbe unter den aktiven Spuren; deterministisch), `TaskGraph.svelte`, Texte in `de.ts` (`graph.*`; nur Deutsch vorhanden, kein en-Katalog).
- Vertrag: `GET /v1/planning/dependencies` liefert zusaetzlich `tasks[].claimedLabel` (additiv, `contracts/planning-ext.yaml`, `PlanningGraphNodeDTO`); kein Manual-Bump. Das Elternfeld `parentTaskID` und die Zeiten gab es schon.
- Geprueft: vitest 303 gruen (`taskGraph.test.ts` 20), `PlanningExtTests` 9 (2 uebersprungen) gruen inkl. claimedLabel, Build gruen, Playwright `task-graph.spec.ts` 5/5 (frische SQLite, Chromium, Port 25911); `npm run check` nur der bekannte `./$types`-Fehler im Worktree.
- Offen: Dark-Mode und Firefox/WebKit nur im Screenshot-Pfad des Specs, nicht per Auge bei grossen Daten; MariaDB nicht geprueft.
- Nachtrag 7.11.2026 (Builds als Pillen, Board-Aufgabe `4E633799-F7B9-4704-BB9C-9D224798ACF3`): Builds erscheinen als eckige, teal-farbene Monospace-Pillen mit Paket-Icon (Name = label, sonst buildID, plus Plattform) an der Zeile der Aufgabe, neben der runden magentafarbenen Meilenstein-Pille; hoechstens 2 Pillen (neueste zuerst, eine je buildID), Rest als "+n"; Tooltip und sr-only-Text "Build X, Plattform Y, n Anhaenge, Datum". Entscheidung Datenweg: additives Feld `tasks[].builds[{buildID,label,platform,count,createdAt}]` in `GET /v1/planning/dependencies?details=true` (konstant viele Abfragen ueber `WorkflowService.builds(of:)`, nach buildID gruppiert, nur fertige Anhaenge, nur lesbare Aufgaben; ohne `details` unveraendert; `contracts/planning-ext.yaml`). Verworfen: je Aufgabe `GET /v1/tasks/{id}/builds` (N+1) und On-demand-Laden (Pillen sollen ohne Klick sichtbar sein). Reine Logik `layoutBuilds`/`MAX_BUILD_PILLS` in `taskGraph.ts`. Geprueft: vitest 313 gruen (neu 3 rote-dann-gruene Tests, rot belegt), `PlanningExtTests` 9 gruen/2 uebersprungen (neu `testGraphDetailsCarryBuildsGroupedPerTask`), Build gruen, Playwright `task-graph.spec.ts` 6/6 (frische SQLite, Chromium, Port 25947, inkl. gemessener Kontrast >= 4,5 in hell und dunkel); `npm run check` nur der bekannte `./$types`-Fehler.
- Nachtrag 7.11.2026, Verifier-Auflagen (`7d28a7e`, gemergt `41f7205`): Builds- und Anhang-Abfrage in `WorkflowService.builds(of:)` gestueckelt (Test `testBuildLookupWorksAcrossChunks`), Pille mit `role=img`/`aria-label` statt sr-only-Doppeltext, Test fuer nicht freigegebenes Unterprojekt. Eigener Lauf auf main@41f7205: `swift test` 456 Tests, 20 uebersprungen, 0 Fehlschlaege, Exit 0; vitest 323 gruen. Playwright 6/6 laut Worker, nicht von mir wiederholt. Offen: MariaDB, Firefox/WebKit.
- Nachtrag 7.11.2026, Browser-Abdeckung (gemergt, Basis `4c0b770`): Playwright-Projekte `mobile-safari` (iPhone 14, WebKit) und `mobile-chrome` (Pixel 7) neu; `e2e/support/session.ts` (`signedInPage`: Konto in Chromium mit virtuellem Passkey, Session-Cookie in den Ziel-Browser), neue `e2e/attachment-upload.spec.ts` (9 Tests: Tippen, Dialog-Abbruch, 10 MB, zu gross, Typ, leer, Verbindungsabbruch, gefaelschte PNG; Mutationspruefung belegt). Laut Worker (nicht von mir wiederholt): for-you 3, freetext-review 5, task-graph 6, oauth-consent 8, attachment-upload 9, je gruen in chromium, webkit, mobile-safari, mobile-chrome. Firefox startet in der Sandbox nicht (`Could not find profile folder`), unverifiziert. Nicht belegt durch Emulation: echtes iOS-Safari, nativer Dateidialog/Kamera, echte Touch-Gesten/Tastatur, Passkey in Safari/Firefox/Mobil, echter Netzabbruch. Notiert, nicht als Fehler bestaetigt: im Karten-Dialog einer Frage erscheint zweimal 'Noch keine Nachrichten'.

## Checkpoint 3.11.2026: PWA-Performance /overview und Navigation (Agent perf-agent, Board-Aufgabe `9C1F76E0-00DA-48FF-955B-FB09162ED1B5`)

- Worktree-Branch, lokal committed, kein Push, kein Deploy. Migration `AddPerformanceIndexes` (nur Indizes, `CREATE INDEX IF NOT EXISTS`; vor Serve `App migrate --yes`). Vertrag additiv: `GET /v1/tasks?includeLabels=true` liefert `labels` (eigene Labelnamen) je Aufgabe (`contracts/openapi.yaml`).
- Messaufbau (nicht im Repo): natives SQLite-Backend (Debug-Build), Chromium mit 60 ms Latenz und 20 Mbit, frische DB mit 600 Aufgaben (150 erledigt), 32 Projekten (8 Wurzeln, je 3 Unterprojekte), ca. 900 Kommentare, 60 Fragen, 40 Reviews, 60 beanspruchte Aufgaben, 8 Labels. Zahlen vorher -> nachher:
  - /overview kalt bis Board sichtbar: 742 -> 658 ms (60 ms RTT, 1 Lauf); Daten vollständig geladen (letzte Antwort) bei 60 ms RTT: 631 -> 552 ms (/for-you), 776 -> 665 ms (/overview), 636 -> 591 ms (Projekt).
  - Tab Fragen/Reviews in /overview: 3 Aufrufe, 207/196 KB, 300-315 ms -> 1 Aufruf, 28/17 KB, ca. 105 ms. Tab Updates: 3 Aufrufe/198 KB -> 2 Aufrufe/29 KB. Rückkehr zum Board und Wechsel Kanban/Liste zeigen sofort den letzten Stand (Cache, stale-while-revalidate), Skeleton statt "Lädt"-Text und statt kurz falschem "keine Fragen".
  - Warm -> /overview: 2 serielle Aufrufe (Prefs, dann Kanban) 290 -> 1 Aufruf 211 ms. Warm -> /inbox: 219 KB neu geladen -> 0 Aufrufe. Warm -> Suche: serielle Tiefe 2 -> 1.
  - Projekt mit Board-Ansicht und 8 Labels, kalt: 25 -> 17 Aufrufe, 755 -> 561 ms (vorher je Label eine Suche, bis 40).
  - Backend (Debug, 600 Aufgaben): `GET /v1/feed` 245 -> 52 SQL-Zeilen (N+1 je Projekt über `SharingAccess.visibility`, jetzt ein `SharingSnapshot`), 98 -> 58 ms; wuchs vorher mit der Projektzahl, jetzt konstant. `command-center` bleibt bei 65-70 ms/40 SQL-Zeilen (konstant, batchweise); `tasks` 34 ms; Antwortgrößen unverändert (Kanban 171 KB, Aufgabenliste 218 KB).
  - JS: ein 516-KB-Chunk -> 318 KB Hauptchunk, selten genutzte Ansichten (Einstellungen, Hilfe, Teams, Agenten, Aktivität, Suche, Filter/Labels, Freigabe) als eigene Chunks, erst nach den ersten Daten im Leerlauf nachgeladen (806 KB gesamt, davon ca. 640 KB vor dem Nachladen; unkomprimiert gemessen).
- Änderungen: `CommandCenter.svelte` (getrennte Abrufe je Tab, Cache, Skeleton, Hover-Prefetch, Prefs parallel statt davor), `api.ts` (gleichzeitige gleiche GETs teilen eine Anfrage, jede Schreibanfrage leert die Tabelle; `prime` für Frühstart), `auth.svelte.ts`/`workspace.svelte.ts` (Sitzungshinweis `todo.hadSession` startet die Workspace-Leseaufrufe zusammen mit `/v1/me`, die große Aufgabenliste erst nach der Antwort), `Workspace.svelte` (Start direkt mit der URL-Ansicht statt erst "Für dich", Lazy-Views), `InboxView` (`ensureTasks`, 30 s), `ProjectPage` (Labels über `includeLabels`), Backend: Feed-Snapshot, jüngste Notiz je Aufgabe per Unterabfrage im Command Center, `PerformanceIndexes.swift`.
- Tests: `swift test` gesamt 430 Tests, 20 übersprungen, 0 Fehlschläge; neu `PerformanceTests` (Labelnamen nur eigene/sortiert/ohne Parameter fehlt das Feld, Migration wiederholbar und alle Indizes vorhanden); `FeedTests`, `CommandCenterTests`, `SharingSnapshotEquivalenceTests`, `DiscoveryTests` grün; vitest 299 grün; `npm run check` nur bekannter `./$types`-Fehler; Build grün. Playwright Chromium je frische SQLite: menus-and-modes 11, review-undo 2, for-you 2, ui-lists 4, ui-nav 6 (Spec-Fix: die Verzögerungs-Route `**/v1/projects?*` traf nichts, der Skeleton-Test sah ihn nur zufällig; jetzt Regex auf `/v1/projects`), live-refresh 1, card-detail 15, question-overflow 7, permissions 8, settings-hub 11, task-graph 5, sidebar-rename 3, icons 3, connections 5, passkey-flow 21 (ein Lauf: bekannter Flake "invited person", danach 2 Läufe 21/21).
- Grenzen: nur SQLite und Chromium, Debug-Build (Release schneller, nicht gemessen), kein echtes Netzwerk/Zoraxy/HTTP-2/Kompression, keine Safari-/Mobile-Geräte, MariaDB-Pfad (Index-Migration, Unterabfrage der Notizen, `includeLabels`) nicht ausgeführt. Offen: Kanban-Antwort (171 KB) und Aufgabenliste (218 KB) sind weiterhin groß (Serverzeit ca. 70/34 ms), Zähler der Seitenleiste lesen die volle Aufgabenliste (ein Zähler-Endpunkt wäre additiv möglich), `command-center` rechnet auch für die reine Zusammenfassung alles.

## Checkpoint 3.11.2026: backend-pinned nur mit PINNED_NODE (Agent claude-agent, Board-Aufgabe `EED44052-7C62-4E70-ADE3-6FB5E6C52F12`)

- Worktree-Branch, lokal committed, kein Push, kein Deploy. `backend-pinned` steht nicht mehr in `stack.yaml`, sondern im neuen Overlay `deploy/swarm/stack.pinned.yaml`, das `scripts/swarm-deploy.sh` nur bei gesetztem `PINNED_NODE` einbindet. Die Feature-Overlays werden ohne ihre `backend-pinned`-Zeilen verwendet (`placement_overlay_copy`), sonst entstünde ein halber Dienst.
- Aufräumen: `placement_pinned_guard` (vor dem Deploy: Altdienst mit Replikaten und ohne `PINNED_NODE` bricht mit Exit 2 ab) und `placement_pinned_cleanup` (nach dem Deploy: leerer Altdienst wird per `docker service rm` entfernt). `placement_prepare`-Exit-Codes, Migration-zuerst, `wait_for_pinned_rollout`, `EXCLUDE_LABEL` unverändert.
- Geprüft: `scripts/test-placement.sh` 58 Checks ok (neu: Overlay-Kopien, Drift der `x-backend`-Blöcke zwischen den Stack-Dateien, Guard/Cleanup mit Docker-Stub, `docker compose config` ohne/mit `PINNED_NODE`); shellcheck ohne neue Warnungen. **Nicht gegen einen echten Swarm geprüft:** `docker stack deploy` mit den Overlays, `docker service rm`, Guard/Cleanup gegen echte Dienste, `update.sh`/`setup.sh`-Läufe.
- Offen: Lauf auf einem Test-Swarm (`scripts/swarm-smoke.sh`); der Smoke-Test deckt `PINNED_NODE` nicht ab.

## Checkpoint 3.11.2026: Berechtigungsfenster mit Login-Rueckkehr (Agent claude-code@consent-login)

- Board-Aufgabe `C35D897E-BEE1-4E77-A979-2EE14C4787AD` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push, keine Migration.
- Login-Rueckkehr: `GET /oauth/authorize` (Browser) ohne Sitzung antwortet 303 auf `/login?next=<codierte Anfrage>`; die Seite macht dasselbe bei 401. `OAuthController.isSafeAuthorizeNext`/`loginRedirect` lassen nur `/oauth/authorize[?...]` in druckbarem ASCII ohne Backslash zu. PWA: `oauthNextTarget` (routing.ts) + Effekt in `+layout.svelte` leitet nach Anmeldung per `location.replace` zurueck (Schleifenschutz per sessionStorage). OAuth-Query bleibt byte-genau.
- Fix: Redirect-URI des Consent baut Query jetzt streng prozentcodiert (`encodedItem`); vorher wurde `+` im `state` als Leerzeichen gelesen.
- Optik: Markenzeile, Legende ohne Rahmenbruch, Badge ueber Text auf schmalen Breiten, Knopfleiste umbricht bei 200 % Schrift, kleinere Einrueckung der Projektliste, Suchfeld volle Breite mobil.
- Tests: `ConsentPageTests` (Ziel-Validierung mit //evil.com, https://evil, Backslash, CRLF, NUL, Umlaut, Laenge), `OAuthSharingTests`, `OAuthTests`, `OAuthIssuerTests` 17/17; vitest routing 9; Playwright `e2e/oauth-consent.spec.ts` 5/5 gegen echtes SQLite-Backend (Registrierung, Login-Umleitung, Passkey, Screenshots hell/dunkel 1280/390/320 und 200 %, Zustimmung, Token-Scopes exakt).
- Offen: setup/recover-Wege nutzen `next` ebenfalls ueber den Layout-Effekt, aber nicht einzeln getestet; Screenreader von Hand; MariaDB/Firefox/WebKit nicht geprueft.

## Checkpoint 3.11.2026: Agenten sehen Anhaenge (Agent claude-code@attach-vision)

- Board-Aufgabe `CD172441-9588-40D6-920F-F5CE1CD17462` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push. Migration `AddCommentAttachment` (additiv: `comments.attachment_id`).
- Chat: `complete` legt fuer Uploads von Personen einen Chat-Eintrag an (optional `{questionID, reviewID}` im Body); `CommentDTO` mit `kind`, `attachmentID`, `attachments[{id,filename,mediaType,size}]`; `list_comments` haengt `attachments_note` fuer Anhaenge ohne Eintrag an. PWA: Vorschaubild/Datei-Chip in der Unterhaltung, Thread wird beim Upload mitgegeben.
- `read_attachment preview`: nur bis 45000 Byte inline, sonst `preview_unavailable` + `hint` (kein Bildverkleinerer auf dem Server, keine neue Abhaengigkeit).
- `get_attachment_download` (Klasse A) mit signierter 5-Minuten-URL (HMAC, HKDF aus SETTINGS_ENCRYPTION_KEY, sonst Prozessschluessel); Plugin 1.6.0 mit `scripts/fetch-attachment.sh`, Skill-Hinweis.
- Sicherheit getestet: Signatur manipuliert, `exp` verschoben/abgelaufen/zu weit, fremde Anhangs-ID, geloescht (Replay), andere Methode, fremdes Projekt (`not_found`), Dateiname/Pfad im Skript, keine URL im Fehlerlog (signierte Route gibt Fehler als Antwort zurueck). Siehe `docs/MCP-PARITAET.md`, Abschnitt "Anhaenge fuer Agenten sehen".
- Offen: Handbuch-Version/embed (Hauptsession; `docs/agent-manual.md` hat neue Zeilen, `AgentManualContent.swift` nicht neu erzeugt); PWA-Aufgabe `8C9D4BB6` (Upload) nicht reproduziert, der REST-Ablauf ist getestet, Browser nicht geprueft; echter Test mit Live-Server und Claude Code ausstehend; Server-Verkleinerung grosser Bilder waere ein eigener Schritt.

## Checkpoint 3.11.2026: Chat-Politur, "Details öffnen" und Eingabefeld (Agent claude-code@chat-polish)

- Board-Aufgabe `706A9FD1-E90D-42A0-8F17-DD5C3A5EC3BF` (nicht erledigt gesetzt, kein Review). Nur PWA, kein Backend, kein Push.
- Nutzerkommentar: der Knopf wirkte verloren. Korrektur der Hauptsession: gemeint war der unterstrichene Link "Details öffnen" unter Fragen- und Review-Karten der Übersicht. Er ist jetzt Teil der Karte (`QuestionAnswer`/`ReviewDecision`, neue Prop `onopen`): Fußzeile mit Trennlinie, Ghost-Knopf mit Chevron, rechts, mobil volle Breite, 32 px hoch, Fokusring (`data-testid="card-open"`); `CommandCenter.svelte` übergibt `onopen`.
- Neu `card/ChatField.svelte`: ein runder Behälter mit wachsendem Textfeld, Büroklammer und rundem Senden-Knopf innen rechts (immer sichtbar, ausgegraut bei leerem Feld, 36 px, `.hit-area`), Strg/Cmd+Enter sendet (Enter sendet in Kommentaren weiter). Genutzt von `TaskComments` (Aufgaben-, Fragen-, Review-Chat) und der Freitext-Antwort in `QuestionAnswer` (dort sendet nur Strg/Cmd+Enter; Testids `question-answer`/`question-send` unverändert). Der globale Glow-Fokus auf dem Textfeld (grauer Streifen) ist mit `shadow-none!` entfernt, der Fokusring sitzt am Behälter.
- Geprüft: `card-detail.spec` 15/15 (neu: Senden-Knopf im Feld, leer deaktiviert, Strg+Enter, "Details öffnen" innerhalb der Karte), `passkey-flow` 21/21, vitest 295, `npm run build` grün; Screenshots hell/dunkel bei 1280, 390, 320 px angesehen. `npm run check` meldet nur den bekannten Fehler `./$types` in `+layout.svelte` (Worktree), sonst keine.
- Offen: Review-Notizfeld (`ReviewDecision`) und Entscheidungsknöpfe bleiben im alten Stil; 200 % Schrift im Composer nicht gesondert fotografiert; Firefox/WebKit nicht geprüft.

## Checkpoint 3.11.2026: MCP-Verbindungen im Teilen-Fenster, Namen, Zugriffshinweise (Agent claude-code@mcp-connections)

- Board-Aufgaben `C979C486` (Teilen-Fenster), `8E538037` (Namen), `2B04E7A6` (Hinweis bei Zugriff auf nicht freigegebenes Projekt); nicht erledigt gesetzt, kein Review. Worktree-Branch, kein Push, ein gemeinsamer Commit (Dateien greifen ineinander). ADR 0028, `contracts/connections.yaml`.
- Backend: Migrationen `AddOAuthGrantNameAndUsage` (`oauth_grants.name`, `last_used_at`; Name aus Clientname aufgefuellt) und `CreateConnectionAccessRequests` (additiv; vor Serve `App migrate --yes`). `Sources/TodoKit/Connections/` (Service, Controller, Modelle). Zustimmung: Feld `connection_name` (Standard `default_name`, max. 80 Zeichen, sonst 400 `invalid_name`) auf `ConsentPage.swift` und PWA-Route `/consent`; `PATCH /oauth/grants/{id}`; `GET/PUT /v1/projects/{id}/connections`, `DELETE …/{grantID}`; Hinweise `POST /v1/connection-access-requests/{id}/allow|ignore`; Feed-Feld `accessRequests[]`, `summary.pendingAccessRequests` (Abzeichen), Cleanup nach 7/30 Tagen; `get_connection.name`; Feed-Akteur zeigt Verbindungsname ohne Agentenlabel.
- Zugriffshinweis: Hook im `tools/call`-Fehlerpfad des `MCPController` (not_found/forbidden mit projectID/taskID/id ausserhalb des Grants), nur wenn der Besitzer das Projekt lesen darf; Antwort an den Agenten unveraendert; Zaehler hoechstens 1x je Minute. Erlauben fuegt dem Grant das Projekt hinzu (Klick = Bestaetigung, keine Bestaetigungsanfrage).
- PWA: Verbindungen in der Teilenliste (Symbol, Abzeichen "MCP", "Verbindung <Name> (von <Besitzer>)", Rolle des Besitzers, Entziehen mit Rueckfrage), Hinzufuegen als dritter Empfaengertyp; Einstellungen: Umbenennen, zuletzt genutzt; Für dich: `AccessRequestCard` (Zugriff erlauben / Ignorieren). Eine Rollenwahl beim Erlauben gibt es bewusst nicht (Verbindung hat nie mehr als die Person, siehe ADR).
- Tests (ausgefuehrt): `ConnectionTests` 8/8 neu, `ConsentPageTests` +1; `swift test` gesamt 420 Tests, einziger Fehlschlag `AgentManualTests.testEmbeddedManualIsCurrent` (erwartet: `docs/agent-manual.md` hat eine neue Zeile, Embed/Version macht die Hauptsession); vitest 299 gruen (+4); `npm run build` gruen; Playwright Chromium (frische SQLite, Port 25893) `e2e/connections.spec.ts` 5/5; Screenshots 390 px hell/dunkel geprueft (nicht im Repo).
- Offen: `passkey-flow.spec.ts` (Abschnitt OAuth angepasst) siehe Bericht; `e2e/oauth-consent.spec.ts` liegt nur im Hauptcheckout, nicht in diesem Branch, daher nicht gegen die neue Namensfeld-Zeile der Server-Zustimmungsseite geprueft (nur Unit-Test, kein Browserlauf); MCP `list_project_grants` zeigt Verbindungen nicht; Rollenobergrenze je Verbindung/Projekt nicht umgesetzt; MariaDB nicht geprueft; Handbuchversion/embed von der Hauptsession.

## Checkpoint 3.11.2026: Plugin 1.5.0 Hook-Fixes (Agent claude-code@plugin-fixes)

- Board-Aufgaben `0B792EB2` (Commit-Hook), `E8D47A63` (Tools vorladen), `34AE21D4` (Codex-Weg), `ED599FCD` (Stop-Hook Subagenten); nicht erledigt gesetzt, kein Review. Nur claude-plugin und Docs, kein Backend.
- `post-commit.sh` parst `tool_input.command` (awk): nur echtes `git commit` (auch `-C`/`-c`, Env-Praefix, Ketten, Quotes, Heredoc) oder `git push`; Quotes werden ausgeblendet, `git status`/`log --grep commit`/`echo "git commit"` loesen nichts aus. `if`-Filter in hooks.json entfernt (Skript entscheidet). Push hat eigenen kurzen Text.
- SessionStart nennt die fertige ToolSearch-Zeile (Plugin kann Schemas nicht vorladen); Skill und Handbuchabschnitt erwaehnen sie.
- Codex-Jobs: Wrapper-Sitzung meldet per `post_progress`/`add_comment` mit `agentName` `codex@<thema>` (Skill, Handbuch, CLAUDE-CODE-EINRICHTUNG). Stop-Hook zaehlt zusaetzlich Board-Aufrufe in `<session>/subagents/*.jsonl` neben dem Transcript (Annahme zum Pfad; echte Sitzung nicht erprobt).
- Tests: `sh claude-plugin/tests/test-hooks.sh` 94 ok, 0 FAIL (neu: 11 Commit-, 2 Push-, 14 Nicht-Commit-Faelle, Select-Zeile, Subagent-Transcript). plugin.json 1.5.0.
- Offen: Handbuch-Version/embed von der Hauptsession (Handbuchzeilen ergaenzt, Version nicht erhoeht); Subagent-Pfad in echter Sitzung pruefen.

## Checkpoint 3.11.2026: Kompakte MCP-Antworten (Agent claude-code@mcp-compact)

- Board-Aufgabe `2BFD6CA3-4DF7-4AAB-AA80-12EF76295E14` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push, keine Migration, keine neuen Scopes.
- `MCPCompact.swift` (neu) und `MCPWorkflowTools.swift`: `get_command_center` und `list_open_questions` mit `compact` (Standard true), `fields`; Fragen zusaetzlich `status`. Standard ohne Build-Gruppen, Unteraufgaben-/Build-Detail, mit gekuerzten Texten, 10 Karten je Lane, 5 Updates. Beschreibung in `docs/MCP-PARITAET.md`, Handbuch nur zwei Zeilen (Version/embed Hauptsession).
- Gemessen (Fixture): command center 11011 gegenueber 21106 Bytes. `MCPCompactTests` 3/3, `CommandCenterTests`, `MCPNumericArgumentTests` gruen. Plugin-Skripte parsen die Antworten nicht.
- Offen: Handbuch-Version und embed; echte Messung gegen Live-Daten.

## Checkpoint 3.11.2026: Berechtigungsfenster neu gestaltet (Agent claude-code@consent-ui)

- Board-Aufgabe `C35D897E-BEE1-4E77-A979-2EE14C4787AD` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push, keine Migration, Scopes und OAuth-Ablauf unveraendert.
- `ConsentPage.swift`: Katalog `groups`/`catalog` (alle 21 Scopes mit Gruppe, Lesen/Schreiben, kritisch: sharing:write, teams:write, runs:write, admin:read), PWA-Farbtokens hell/dunkel, Karten, "<Client> moechte auf dein Todolino zugreifen", Hinweis auf Bestaetigung grosser Aktionen in der App, Projektliste mit Suche, Alle/Keine, Zaehler, Einrueckung ueber `parentID`, klebende Knopfleiste. Weiter nur textContent, gehashtes Inline-Skript, CSP unveraendert (frame-ancestors none, keine externen Ressourcen).
- Tests: neu `ConsentPageTests` (jeder Scope hat Label und Gruppe, kritische Flags, Sicherheitseigenschaften), `OAuthSharingTests` gruen. Screenshots (nicht im Repo) in /private/tmp/claude-501/consent-ui/: hell/dunkel, 390/320 px, 200 % Schrift ohne horizontalen Ueberlauf (Playwright mit Mock-Antworten, nicht gegen laufendes Backend).
- Offen: echter OAuth-Durchlauf im Browser und Screenreader-Test von Hand.

## Checkpoint 3.11.2026: Abhaengigkeitsgraph (Agent claude-code@task-graph)

- Nur lesend, kein Push. Backend: `GET /v1/planning/dependencies?projectID=&includeSubprojects=` liefert `{edges, tasks[taskID, kind, parentTaskID, createdAt, updatedAt]}`, nur sichtbare Aufgaben (Vertrag `contracts/planning-ext.yaml`).
- PWA: `taskGraph.ts` (Filter, topologische Zeilen, Lanes, Kantenrouting), `TaskGraph.svelte`, Knopf "Graph" im Anzeige-Menue, Route `/project/<id>/graph`. Meilenstein-Marker, "wartet auf ...", gestrichelte Blockierkante, ueberfaellig, Filter (Unterprojekte, nur Features, Erledigtes ausblenden), Klick oeffnet Karte, Pfeiltasten, rem-Zeilen.
- Tests: `PlanningExtTests` 9 (2 uebersprungen) ohne Fehler inkl. `testProjectDependenciesEndpointIsScopedAndSubtreeAware`; vitest 295 gruen; Build gruen; Playwright `e2e/task-graph.spec.ts` 5/5 (frische SQLite, Chromium). Bei 320 px und 200 % Schrift ist der App-Header (nicht der Graph) breiter als der Viewport; getestet wird, dass der Graph-Rahmen passt.
- Offen: MariaDB, Firefox/WebKit, Apple-App nicht geprueft; Board-Fortschritt je nach MCP-Anmeldung nachtragen.

## Checkpoint 3.11.2026: MCP Stapel 7 Workflow und Runner (Agent claude-code@mcp-s7)

- Ziel: Board-Aufgabe `AB30A7F6-0CC6-45FE-9740-1C3209AD16C0`; Review-Verlauf, Fortschrittsnotizen, Runner-Jobs und -Geräte per MCP.
- Implementiert: `MCPRunTools.swift` (`list_reviews`, `list_progress_notes`, `list_agent_jobs`, `list_runner_devices`, `start_agent_job`, `stop_agent_job`), Registrierung in `MCPController`; `AgentController.jobPage`/`devices` extrahiert (REST nutzt sie). Neue Scopes `runs:read`/`runs:write` (Registry, Zustimmungsseite, de.ts, Vertrag). Start nur über bestehende Bindung, Pairing bleibt in der PWA. Beschreibung in `docs/MCP-PARITAET.md` (Stapel 7).
- Geprüft: `MCPRunToolsTests` 12/12; Gesamtlauf: einziger Fehlschlag `testManualDocumentsEveryRegisteredToolAndEveryFieldIsDescribed` (erwartet, Handbuch fehlt).
- Offen: Handbuch/Version 1.10.0/embed/Versionsassertions und Plugin von der Hauptsession; MariaDB nicht geprüft.

## Checkpoint 2.11.2026: Einladungslink mit Code (Agent claude-code@invite-link)

- Board-Aufgabe `5F3E4803-FC1A-4674-A4CE-B1AD85838693` (nicht erledigt gesetzt, kein Review). Nur PWA, kein Backend, kein Push.
- Link jetzt `/setup#code=<code>` (Fragment: geht weder an Server/Logs noch als Referer); alter `?token=` bleibt gültig. `web/src/lib/inviteLink.ts` (build/parse), Setup-Seite füllt das Feld, zeigt Hinweis und entfernt den Code per `history.replaceState` aus der Adresszeile. Admin-Einladungen zeigen/kopieren den neuen Link.
- Fix: `describeError` zeigt bei `invalid_token` (403) die Meldung "Der Code ist ungültig, abgelaufen oder bereits verwendet." statt "Berechtigung fehlt".
- Tests: vitest 277 grün (neu `inviteLink.test.ts`), Build grün, neuer `e2e/invite-link.spec.ts` grün (Chromium, frische SQLite: Link, Vorbelegung, URL bereinigt, Registrierung, zweite Nutzung zeigt Meldung).

## Checkpoint 2.11.2026: MCP Stapel 6 Board und persönlicher Zustand (Agent claude-code@mcp-s6)

- Ziel: Board-Aufgabe `9A3AB757-A5BE-482C-9AAB-27217B3A44EB`; Spalten, Vorlagen, Aufgabenreihenfolge, Favoriten, Projekteinstellungen per MCP.
- Implementiert: `MCPBoardTools.swift` (`update_column`, `apply_column_template`, `reorder_tasks`, `list_favorites`, `set_project_favorite`, `get_project_prefs`, `update_project_prefs`), Registrierung in `MCPController`, `PlanningService.reorderBoard` extrahiert (REST nutzt es). `set_project_position` und `delete_column` (Klasse C) existierten schon aus Stapel 1. Beschreibung in `docs/MCP-PARITAET.md` (Stapel 6).
- Geprüft: `MCPBoardToolsTests` 11/11 (Erfolg, Scope, Grant, Rolle, kaputte Eingabe, version/revision-Konflikt, delete_column bleibt Anfrage). Vollständiger Lauf siehe Commit-Bericht.
- Offen: Handbuch/Version/Plugin von der Hauptsession; Handbuch-Doku-Test rot bis dahin.

## Checkpoint 2.11.2026 (spaet): Review-Entscheidung rueckgaengig (Agent claude-code@review-undo)

- Board-Aufgabe `0CBF8B46-7901-4FA9-B8EB-41B1F2C56A74` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push. ADR 0027.
- Backend: `POST /v1/tasks/{id}/review/undo` (`WorkflowService.undoReviewDecision`), Fenster 5 Minuten (`WorkflowLimits.reviewUndoWindow`, serverseitig), Migration `AddReviewUndo` (additiv; vor Serve `App migrate --yes`). Regel: nur der Entscheider, nur Nicht-Runner-Reviews, Aufgabenversion unveraendert, kein Agent-/Run-Eintrag nach der Entscheidung, sonst 409 (`undo_window_expired`, `already_acted_on`, `not_undoable`, `nothing_to_undo`). Review wieder `pending`, Aufgabe in Status/Spalte davor, Aktivitaet `review.undone` und Chat-Eintrag. `ReviewDTO.undoUntil` neu.
- PWA: `ReviewUndoBar` (Knopf "Rueckgaengig", Restzeit) im Ergebnis der Karte, `ReviewUndoToast` ausserhalb des Kartenfensters. MCP unveraendert (docs/MCP-PARITAET.md).
- Tests: `ReviewUndoTests` 5 gruen; `swift test` gesamt ohne Fehlschlag in den ausgegebenen Suiten (SQLite); vitest 275 gruen, Build ok; Playwright Chromium `review-undo` 2 gruen (frische SQLite).
- Grenzen: MariaDB, Firefox/WebKit, Apple-App nicht geprueft; Folgeaufgabe wiederkehrender Aufgaben bleibt nach Rueckgaengig bestehen; Spaltenwiederherstellung nur indirekt getestet (Fixture ohne Rollenspalten).

## Checkpoint 2.11.2026: MCP Stapel 5 Teilen und Teams (Agent claude-code@mcp-s5)

- Neu: 8 Tools (`list_project_grants`, `get_project_visibility`, `set_project_grant`, `revoke_project_grant`, `list_teams`, `list_team_members`, `create_team`, `invite_team_member`) in `MCPSharingTools.swift`, neue Scopes `sharing:*`/`teams:*` (Consent, de.ts, Vertrag). `SharingController` nutzt jetzt `SharingOperations` (gleicher Fachpfad für REST/MCP).
- Entzug, Fremdfreigaben, Rolle manage, Unterprojekte außerhalb des Grants und Admin-Einladungen laufen über Bestätigungsanfragen (neue Aktionen `set_project_grant`, `revoke_project_grant`, `invite_team_member`). Eigentümerwechsel bleibt `transfer_project_owner`.
- Tests: `MCPSharingToolsTests` 10/10; Details in docs/MCP-PARITAET.md (Stapel 5).
- Offen: Handbuch und Version (Hauptsession); Doku-Test schlägt bis dahin für die neuen Tools fehl.

## Checkpoint 2.11.2026: MCP Stapel 4 Kommentare, Aktivität, Dateien (Agent claude-code@mcp-s4)

- Board-Aufgabe `F872A031-B429-4B72-8C72-EC699D213443`. Worktree-Branch, kein Push, keine Migration, keine neuen Scopes. Beschreibung: `docs/MCP-PARITAET.md`, „Umgesetzt: Stapel 4“.
- Neu: zwölf Tools in `MCPActivityTools.swift` (Kommentare ändern/löschen, Projektkommentare, `list_activity`, `read_attachment`, `register_build`, `begin_task_upload`/`complete_task_upload` mit Rolle, `delete_attachment`). Löschungen laufen als Bestätigungsanfrage (`delete_comment`, `delete_project_comment`, `delete_attachment` in `ConfirmableActions.activityActions`).
- Refactor: REST-Kommentar-Ändern/-Löschen nutzt jetzt `CommentService.edit/delete`; `ProjectCommentService` und `ActivityFeedService` bekamen optionale Parameter (Akteur, Grant-Filter). Attachment-Cleanup entfernt auch Zeilen mit Status `deleted`.
- Tests: `MCPActivityToolsTests` (Erfolg, Scope, Grant, Rolle, kaputte Eingabe, Versionskonflikt, Anfrage statt Ausführung). Gesamtlauf siehe Abschlussbericht des Agenten.
- Nächster Schritt: Handbuch (agent-manual.md, Version, embed-Skript) um die zwölf Tools ergänzen; Branch mergen.

## Checkpoint 2.11.2026 (abends): Chat je Karte (Agent chat)

- Board-Aufgabe `598FA538-9FE6-4379-A33B-38D5A942FA0D` (nicht erledigt gesetzt, kein Review). Worktree-Branch, kein Push.
- Backend: Migration `AddCommentThreads` (additiv: `comments.question_id`, `review_id`, `author_kind`, `author_label`, `created_at`; alte Zeilen NULL = Aufgaben-Chat, Person, ohne Zeit). `CommentService.create` nimmt `target` (Frage oder Review derselben Aufgabe, sonst 404/400) und `agentLabel` (max. 100); Rechte unveraendert (`.comment`, Grant-Scope). REST: `GET /v1/tasks/{id}/comments?questionID|reviewID|thread=task`, POST mit `questionID`/`reviewID`; DTO um `questionID`, `reviewID`, `authorKind`, `authorLabel`, `createdAt` erweitert. Live-Event ueber bestehende Middleware (Hinweis `comment`). Review-Notiz bei Runner-Entscheid landet im Review-Chat.
- MCP: `list_comments` (Filter `questionID`, `reviewID`, `thread`, `authorKind`, `since`) und `add_comment` (`questionID`, `reviewID`, `agentName`); keine neuen Tools/Scopes. Handbuch 1.7.0 (eingebettet), `contracts/collaboration.yaml` und `oauth-mcp.yaml` angepasst.
- PWA: `TaskComments` im Chat-Modus mit Blasen (du rechts, andere/Agent links mit Bot-Symbol und Agentenname), relativer Zeit, Auto-Scroll nur am Ende, Enter / Strg+Enter senden, Shift+Enter Zeilenumbruch, Bueroklammer; `CardConversation` mit `thread`; Chat in Aufgaben-, Fragen- (offen und beantwortet) und Review-Karten (offen und entschieden). Live-Refresh: neue Option `allowInDialog`, damit der Chat im Kartenfenster aktualisiert; Entwurf bleibt unangetastet.
- Plugin: SessionStart-Hinweis, Stop-Hook-Text bei offener Frage und Skill nennen `list_comments` (authorKind person, since) und `add_comment`.
- Tests: swift test gesamt gruen (neu `ChatThreadTests` 2; `CollaborationTests` angepasst: Idempotenz-Snapshot nach Loeschen ohne `createdAt`); vitest 273 gruen; Plugin `test-hooks.sh` gruen; Playwright Chromium (frische SQLite) `card-detail` 14 (neu Chat-Test), `ui-lists` 4. Nicht geprueft: MariaDB, Firefox/WebKit, Apple-App (Chat dort offen), Push fuer neue Nachrichten (Kategorie `comments` existiert, nicht verdrahtet), Anhaenge als eigene Nachricht (nur Bueroklammer wie bisher an der Aufgabe).
- Nächster Schritt: Review und Merge; Apple-Chat; Push bei neuer Nachricht.

## Checkpoint 2.11.2026 (spaeter): Karten-Detailansicht nach Referenzbild (Agent card-detail2)

- Board-Aufgabe `DE4BED8F-C216-46C7-9429-6DB6D2BFBFBD` (nicht erledigt gesetzt). Umbau des Fensters, Datenfluss unveraendert.
- Neu: Kopfzeile `card/CardHeader.svelte` (Breadcrumb `# Eltern / Projekt` klickbar, Hoch/Runter, "..."-Menue mit Link kopieren, Aufgabe/Projekt oeffnen, Loeschen mit Bestaetigung, Schliessen); `Dialog large` ohne eigenen Kopf, ab 768 px Fenster, darunter Vollbild. Hauptspalte: runde Checkbox, Titel und Beschreibung inline (`InlineEdit`, Markdown), `CardSubtasks` (+ Unteraufgabe = createTask + setTaskStructure), Kriterien, Anhaenge, Notizen, Unterhaltung (`TaskComments chat`: Avatar, rundes Feld "Kommentieren", Bueroklammer laedt Anhang, Enter sendet). Seitenleiste `SideSection`: Projekt, Datum, Prioritaet (P1 bis P4), Etiketten, Erinnerungen, Wiederholung, Abhaengigkeiten, Meilenstein (`TaskMilestone`), Details; `TaskPlanning side` speichert jede Aenderung sofort ueber dieselbe Merge-Logik. Frage/Review/Bestaetigung: gleicher Rahmen, Breadcrumb mit Aufgabe, Seitenleiste mit Typ, Status, Von, Zeit, Projekt, Miniaturen, "Zur Aufgabe".
- Hoch/Runter: `cardDetail.open(ref, siblings)`, `step(+-1)` ersetzt die URL ohne neuen History-Eintrag; Geschwister liefern Board-Spalte, Projektliste, Fuer dich. Andere Einstiege (Suche, Aktivitaet, Steuerzentrale) uebergeben keine Liste, Pfeile sind dort deaktiviert. Tasten J/K/Pfeile bei Fokus im Kopf.
- Grenzen: Projektwechsel einer Aufgabe gibt es in der API nicht, die Projektzeile navigiert nur. Premium-Felder des Referenzbilds nicht gebaut.
- Geprueft (Chromium, frisches Backend je Spec): vitest 271+ gruen, `npm run check` ohne neue Fehler (bekannt: `./$types` in +layout.svelte bei Symlink-node_modules), Build ok; e2e card-detail 13, for-you 2, action-requests 2, question-overflow 7, ui-nav 6, ui-lists 4, passkey-flow 21, permissions 8, menus-and-modes 11 gruen. Screenshots nach /private/tmp/claude-501/card-detail2/. 200 % Schrift nur ueber question-overflow (Fuer dich), nicht im Fenster geprueft.

## Checkpoint 2.11.2026: Karten-Detailansicht in der PWA (Agent card-detail)

- Board-Aufgabe `DE4BED8F-C216-46C7-9429-6DB6D2BFBFBD` (nicht auf erledigt gesetzt). Nutzerwunsch: jede Karte (Frage, Review, Aufgabe, Fortschritt, Build, Bestätigung) groß öffnen, Hintergrund geblurrt. Nur PWA, kein Backend-/Vertragsänderung (Lesepfade `GET /v1/action-requests/{id}`, `/v1/questions/{id}`, `/v1/tasks/{id}/context`, Anhänge waren vorhanden).
- Aufbau: `lib/cardDetail.svelte.ts` (Zustand, `cardDetail.open({type,id})`, History-Eintrag), `lib/cardRef.ts` (Typen `task|question|review|confirmation`, `?card=<typ>:<id>`, Typ-Mapping der Feed-Einträge, Galerie-Helfer), Routing (`Route.card`, `cardInvalid`), `components/card/` (`CardDetailDialog`, `CardDetailBody`, `ImageGallery`, `Markdown`, `CardConversation`). `Dialog.svelte` hat `large` (Blur `backdrop-blur-md` + Abdunkelung, Fenster max. 880 px / 90 % Höhe, mobil Vollbild, Fenster wird ans Ende von `<body>` gesetzt, Rest der Seite `inert`, Reduced-Transparency greift über die Klasse). `TaskDetail` (Planung, Kriterien, Anhänge, Labels, Abhängigkeiten) ist unverändert eingebettet (`comments={false}`); der Abschnitt „Unterhaltung“ ist die eigene Komponente `CardConversation` (zeigt vorerst die Aufgabenkommentare, der Chat ersetzt sie).
- Einstiege: Für dich (Needs, Beiträge, Bestätigungen), Überblick/Steuerzentrale (ersetzt den alten Dialog und `overview/CardDetail.svelte`), Projekt-Board (Klick), Projektliste und Planungslisten (Knopf „groß öffnen“), Suche (Aufgabentreffer), Aktivität (Aufgabentitel). Aktionen auf der Karte (Antworten, Bestätigen) öffnen das Fenster nicht. Altlink `?task=` öffnet weiter den alten Aufgabendialog der Projektseite.
- Verhalten: `?card=` beim Öffnen per `pushState`, Zurück schließt, Neuladen/Teilen öffnet dieselbe Karte, ungültig zeigt Meldung, unbekannt/keine Rechte zeigt „gibt es nicht mehr“; Live-Refresh ersetzt Daten nur bei Änderung (Entwürfe bleiben); Skeleton fester Höhe, Fehlerzustand mit „Erneut versuchen“. Texte am Ende von `de.ts` (`card.*`).
- Tests: vitest 262 (neu `cardRef.test.ts`, erst rot); Playwright Chromium je frische SQLite: `card-detail` 8 (Frage mit langem Text, Blur per computed style, Antwort im Fenster, Reload/Zurück, Tastatur Enter/Escape mit Fokusrückgabe, Review-Entscheid, Aufgabe mit Galerie und „Zur Aufgabe“, Board/Liste, Bestätigung mit Namensschutz über echte MCP-Verbindung, ungültige Karte, 320 px ohne Überlauf, hell/dunkel Screenshots nach `/private/tmp/claude-501/card-detail/`). Angepasst: `for-you` (Beitrag öffnet Fenster), `passkey-flow` (Testid `card-dialog`). `ui-lists` (Suchtreffer öffnet Fenster) angepasst. Übrige Läufe grün: for-you 2, action-requests 2, question-overflow 7, permissions 8, menus-and-modes 11 und nach dem Merge von main (MCP-Stapel 1 bis 3) erneut: card-detail 8, ui-lists 4, ui-nav 6 (ein Skeleton-Test war im ersten Lauf einmal zeitabhängig rot, danach grün), passkey-flow 21, for-you 2; vitest 262, build grün.
- Grenzen: Review-Verlauf zeigt nur die aktuelle Entscheidung (Kontext liefert ein Review); „Antwortende:r“ einer Frage fehlt im Datenmodell (nur Antwort und Zeit); Vollbild der Galerie über die Browser-Fullscreen-API; Karten im Board sind keine ganz klickbaren Buttons, nur der Titel (Drag bleibt erhalten). Apple-App nicht betroffen. `npm run check` im Worktree nur der bekannte `./$types`-Fehler.
- Nächster Schritt: Review und Merge; danach Chat in `CardConversation` (Teil 2).

## Checkpoint 2.11.2026: MCP Stapel 1, CRUD-Parität (Agent mcp-s1)

- Board-Aufgabe `824E364A-C782-4FB8-A43B-ED14A5E0EB22` (nicht auf erledigt gesetzt, kein Review). Worktree-Branch, kein Push, keine Migration. Beschreibung der Tools: `docs/MCP-PARITAET.md`, Abschnitt „Umgesetzt: Stapel 1“.
- Backend: `create_task`/`update_task` im MCP laufen über `PlanningOperations`/`PlanningService` (Aktivität, Sync, Wiederholungsfolge, Bereinigung beim Projektwechsel); `create_task` nimmt zusätzlich `columnID`, `dueDate`, `priority`. Neu: `move_project`, `set_project_position`, `update_criterion`, `delete_criterion` (Klasse C); `delete_column` jetzt Klasse C (Bestätigungsanfrage, Aktionen in `ConfirmableActions`). Neue Datei `MCP/MCPProjectTools.swift`; im Controller nur Dispatch-Zeilen.
- Tests: `MCPProjectToolsTests` 6 (Erfolg, Scope, Grant, Rolle, kaputte Eingabe, Versionskonflikt, Anfrage statt Ausführung, Bestätigen führt aus); `ProjectStateTests` angepasst (delete_column als Anfrage). `swift test` komplett: 332 Tests, 20 übersprungen, 4 Fehlschläge, alle im `AgentManualTests` (Handbuch erwähnt `move_project`, `set_project_position`, `update_criterion`, `delete_criterion` noch nicht). Das Handbuch versioniert bewusst die Hauptsession am Ende; danach ist der Test grün. Tests entstanden mit der Implementierung (nicht einzeln rot belegt).
- Grenzen: nur SQLite; MariaDB nicht ausgeführt. Aktivität von `update_task` nennt die Person als Akteurin (wie REST), nicht die Integration. Keine neuen Scopes.
- Nächster Schritt: Handbuch (agent-manual.md, Version erhöhen, embed-Skript) um die vier Tools und die geänderten `create_task`/`delete_column` ergänzen; Branch mergen.

## Checkpoint 2.11.2026: MCP Stapel 3 Suche, Labels, Filter (codex@mcp-s3)

- Ziel/Board: `74B85631-D81B-4D62-817E-C787FFE24CAB`, Branch `worktree-agent-a7773a377899c718c`, kein Push. Board-Connector/ToolSearch fehlt im verfügbaren Werkzeugkatalog; claim/post_progress deshalb nicht ausführbar. Prozessinventar (`ps`) durch Sandbox verweigert.
- Implementiert: elf Tools in `MCPDiscoveryTools.swift`, Scopes `labels:read/write`, `filters:read/write` (Registry, Discovery, beide Consent-Anzeigen). Bestehende Grants erhalten keine neuen Scopes. `run_filter` braucht zusätzlich `tasks:read`. Suche filtert die Grant-Projekte vor Limit/Paginierung und nach dem erneuten Aufgabenladen (Schutz bei gleichzeitigem Projektwechsel); sie liefert nur Aufgaben. Private Kontometadaten dürfen wie REST mit Leserecht zugeordnet werden, andere Konten bleiben ausgeschlossen.
- Gemeinsamer Fachpfad: REST und MCP nutzen DiscoveryService für Label-/Filtermutationen. `set_task_labels` ersetzt nur eigene Zuordnungen atomar; fremde private Links bleiben. Löschungen stellen Bestätigungsanfragen (Registry describe/execute), Rechte und Version werden bei Bestätigung erneut geprüft. Kein Handbuch/Plugin-/Versionsupdate.
- Migration/Verträge: additive `AddDiscoveryLabelColor`, optionales `color` in REST-/MCP-/Sync-Label-Daten; vor Serve `App migrate --yes`. Keine Apple-Änderungen. Verträge `discovery.yaml`, `sync.yaml`, `oauth-mcp.yaml` ergänzt.
- Prüfstand: Gesamtlauf `swift test` mit gefordertem Scratch-Pfad: 335 Tests, 20 übersprungen, 7 fehlgeschlagene Testfälle mit 18 fehlgeschlagenen Assertions/Fehlern (11 fehlende Handbuchnamen, 2 AttachmentUploadAuthOrder-Assertions wegen bind-Verbot, 5 SMTP-bind-Fehler; 156 s). Neun neue MCP-Integrationstests darin grün (0 Fehler); erster gezielter Lauf acht Tests grün. Gezielte Nachprüfung AgentManualTests + MCP: 12 Tests, ausschließlich die 11 Handbuchnamen rot; drei anfangs zu kurze Tool-Beschreibungen behoben. Abschließender gezielter Lauf nach Race-/Farb-Härtung: 9 Tests, 0 Fehler (6 s). Kein deterministischer paralleler Verschiebetest; erneute Grant-Prüfung nach dem Laden zusätzlich per Codeprüfung abgesichert. Registrierungs-/Scope-Test vor Implementierung angelegt, erster Start durch Cache-/DNS-Rechte blockiert; kein strikter Rot-zuerst-Nachweis aller Tools. Tatsächlicher roter Befund: Farbmigration muss vor BackfillLabelSync laufen; Reihenfolge korrigiert, frische SQLite-Migrationen grün. Offline-Build mit lokalen Checkouts, TMPDIR/Modulcache unter /private/tmp und `--disable-automatic-resolution --skip-update --disable-sandbox --build-system native --manifest-cache local --cache-path /private/tmp/claude-501/codex-s3-cache`, Scratch-Pfad `/private/tmp/claude-501/codex-s3`. Quellsyntaxprüfung, drei YAML-Verträge und diff --check grün.
- Offene Integrations-/Umgebungsgrenzen: elf neue Toolnamen fehlen im eingebetteten Handbuch; gemäß Stapel-Brief führt erst die Hauptsession das gemeinsame Handbuchupdate aus (Datei/Skript/Version bewusst unverändert). Die Socketfehler sind nachweislich Sandbox-`bind`-Verbote (keine Behauptung eines SMTP-Flakes); Gesamtlauf zeigt localhost-bind-Verbote bei AttachmentUploadAuthOrderTests und fünf SMTPClientTests. Git add scheitert am außerhalb der Schreibfreigabe liegenden `.git/worktrees/agent-a7773a377899c718c/index.lock` mit Operation not permitted; kein Commit/Push, alle Änderungen ungesichert im Worktree. Kein Umgehen der Sandbox. Linux/MariaDB sowie Browser-/Gerätetests nicht ausgeführt.
- Betroffene Dateien (19, alle uncommittet; Basis `98eb33b`): `Sources/TodoKit/ActionRequests/ActionRequestService.swift`, `Sources/TodoKit/Configure.swift`, `Sources/TodoKit/Discovery/DiscoveryController.swift`, `Sources/TodoKit/Discovery/DiscoveryMigration.swift`, `Sources/TodoKit/Discovery/DiscoveryModels.swift`, `Sources/TodoKit/Discovery/DiscoveryService.swift`, `Sources/TodoKit/MCP/MCPController.swift`, `Sources/TodoKit/MCP/MCPDiscoveryTools.swift`, `Sources/TodoKit/OAuth/ConsentPage.swift`, `Sources/TodoKit/OAuth/OAuthController.swift`, `Sources/TodoKit/Sync/SyncController.swift`, `Tests/TodoKitTests/MCPDiscoveryToolsTests.swift`, `contracts/discovery.yaml`, `contracts/oauth-mcp.yaml`, `contracts/sync.yaml`, `docs/ARBEITSPLAN.md`, `docs/MCP-PARITAET.md`, `docs/STATUS.md`, `web/src/lib/i18n/de.ts`.
- Übergabe/nächster Schritt: Code, Tests und Doku liegen vollständig uncommittet in diesem Worktree. Commit aus einem Kontext mit Schreibrecht auf Git-Common-Dir durchführen; danach gemeinsames Handbuchupdate und Prüfung ohne Socket-Sandbox. Keine Serve-Prozesse gestartet, sämtliche eigenen Build-/Test-/Kopierjobs beendet. `git diff --check` nach Doku-Abschluss grün; keine weiteren Änderungen/Testläufe geplant.

## Checkpoint 2.11.2026: Admin überträgt Projekte gesperrter Konten (Agent owner-transfer)

- Board-Aufgabe `3F23FF45-7A01-4D28-BEF1-8694F9DE23DA` (nicht auf erledigt gesetzt). Worktree-Branch, kein Push, keine Migration.
- Backend: `Maintenance/ProjectTransfer.swift` (`GET /v1/admin/users/{id}/projects`, `POST .../transfer-projects`, `GET /v1/admin/teams`), `ownedProjects` im Admin-Nutzer (nur gesperrte Konten), neue Problem-Codes in `SettingsProblem.status`; Contract `contracts/admin-settings.yaml`. Regeln siehe docs/VERWALTUNG.md.
- PWA: `ProjectTransferDialog.svelte` (Auswahl, Ziel, Bestätigung, Ergebnis), Aktion in `AdminAccounts.svelte` (Liste wird nach Sperren neu geladen), Helfer in `adminSettings.ts`, `PersonPicker` liefert optional den Namen; Texte am Ende von `de-settings.ts`.
- Tests: `OwnerTransferTests` 7 (erst rot), vitest `project transfer helpers`, Playwright `account-lock` (6) um Übertragung an Person erweitert, `settings-hub` 11 und `permissions` 8 grün.
- Grenzen: nur SQLite/Chromium; MariaDB-Pfad (Sperre über `lockSharingGraph`) nicht ausgeführt. `npm run check` meldet im Worktree mit symlinkten node_modules einen Umgebungsfehler (`./$types` in `+layout.svelte`), identisch bei einer Kopie des Hauptstands; im Hauptverzeichnis 0 Fehler. Team-Übertragung nur per API-Test, nicht im Browser.
- Nächster Schritt: Review und Merge; keine Auslieferungsschritte nötig.

## Checkpoint 2.11.2026: Bestätigungsanfragen für große MCP-Aktionen (Agent confirm)

- Board-Aufgabe `DA2A65BA-66CC-485A-82D0-5E8BAC286E64` (nicht auf erledigt gesetzt, kein Review angefordert). Entscheidung und Aufbau: `docs/adr/0026-bestaetigungsanfragen-mcp.md`, Vertrag `contracts/action-requests.yaml`, Agentenhandbuch 1.4.0 (Abschnitt „Large actions need confirmation“), `docs/AGENTEN-UND-MCP.md`.
- Backend: Tabelle `action_requests` und `live_events.ref_id` (additive Migrationen; vor dem Start `App migrate --yes`), `Sources/TodoKit/ActionRequests/` (Modell, Registry `ConfirmableActions`, Dienst, Routen `/v1/action-requests`), MCP-Tools `delete_project`, `delete_task`, `transfer_project_owner`, `list_action_requests`, `get_action_request` (`MCP/MCPActionTools.swift`; Fehler `confirmation_required`), `wait_for_events`-Hinweis `action_request`, Feed-Feld `confirmations[]`, `summary.pendingConfirmations`, Push-Kategorie `confirmations`, Aufräumen in `cleanup-expired`.
- PWA: `ConfirmationCard.svelte` (in `ForYouView.svelte`), Helfer in `forYou.ts`, Attention-Badge zählt Bestätigungen, Push-Kategorie in den Benachrichtigungseinstellungen, Texte am Ende von `de.ts`.
- Tests: `swift test` komplett 319 (20 übersprungen, 0 Fehlschläge; neu `ActionRequestTests` 13: Anfrage statt Löschung, Idempotenz, Bestätigen löscht, doppelt = einmal, Ablehnen, fremdes Konto 404, Projekt/Unterprojekt außerhalb des Grants, Ablauf und Aufräumen, Rechte beim Ausführen neu geprüft, widerrufene Verbindung, Aufgabe löschen und Eigentum übertragen, Scope und Tool-Liste, Feed und Zähler, `wait_for_events`-Hinweis); vitest 249 (neu `confirmations.test.ts` 4); `npm run build` grün; `npm run check` nur der bekannte `./$types`-Fehler; Playwright Chromium je frische SQLite: `action-requests` 2 (echte OAuth-Verbindung mit PKCE ruft `delete_project` auf, Karte, Namen tippen, Löschen, Ablehnen, 320 px), `for-you` 2, `passkey-flow` 21, alle grün. Backend-Tests entstanden nach der Implementierung (nicht strikt rot-zuerst).
- Grenzen: nur SQLite/Chromium; MariaDB nicht ausgeführt. Eigentumswechsel bildet `setOwner` nach (Controller bewusst unberührt). Keine Verlaufsansicht entschiedener Anfragen, Apple-App kennt das Feld/die Kategorie noch nicht.
- Nächster Schritt: Review und Merge des Branches `worktree-agent-ab810397cd9361190`; bei Auslieferung `App migrate --yes`; danach ggf. Verlaufsansicht und Apple-Karte.

## Checkpoint 2.11.2026: Konten sperren und anonymisieren (Agent account-lock)

- Board-Aufgabe `BDEA2A99-B205-4043-B4EE-4B8CBFA371E6` (nicht auf erledigt gesetzt, Review ausstehend). Nutzerentscheidung 1.11.: sperren und anonymisieren, nichts löschen. Details und Verhalten: `docs/VERWALTUNG.md` (Abschnitt „Konten sperren und anonymisieren“), Vertrag `contracts/admin-settings.yaml` (disable, enable, anonymize, `/v1/me/anonymize`, `/v1/me/export`, `AdminUser.status`).
- Backend: additive Migration `AddAccountLock` (`users.disabled_at/disabled_by/anonymized_at`; vor dem Start `App migrate --yes`), `Maintenance/AccountLock.swift` (Dienst und Routen), Prüfungen in `requireUser`, Passkey-/Passwort-Login, Recovery (ausstellen, einlösen, Begin/Finish), MCP, Freigaben/Teameinladung, Verzeichnissuche; `setAdmin` zählt aktive Administratoren.
- PWA: `AdminAccounts.svelte` (Status-Chip, gesperrte Konten abgesetzt, Bestätigungsdialog), `DataPage.svelte` (Export, zweistufige Selbst-Anonymisierung), `adminSettings.ts` (`lockActions`, `statusOf`), `accountData.ts`; Texte am Ende von `de-settings.ts`. Alte Gap-Hinweise entfernt (`admin-gaps` in permissions/settings-hub-Specs ersetzt).
- Tests: `swift test` 288 (20 übersprungen, 0 Fehlschläge; neu `AccountLockTests` 7: Sperren beendet Sitzung/Grant/MCP/Push/Runner/Job/Einladung, Login-Verweigerung und Entsperren, Anonymisieren mit Listen-Platzhalter, Schutzregeln, Rechte, Bestätigung, Export nur eigene Daten); vitest 245 (neu `accountLock.test.ts` 7); `npm run build` grün; `npm run check` nur bekannter `./$types`-Fehler; Playwright Chromium je frische SQLite: `account-lock` 5, `settings-hub` 11, `permissions` 8, `passkey-flow` 21, alle grün. Die Backend-Tests wurden nach der Implementierung geschrieben (nicht strikt rot-zuerst); Verhalten durch Tests und E2E belegt.
- Grenzen: nur SQLite/Chromium; MariaDB-Pfad (`FOR UPDATE` auf Administratoren, Zeilensperre am Konto) nicht ausgeführt. Offen: Eigentümerwechsel aus der Verwaltung, Export ohne Anhänge, Apple-App kennt `account_disabled` noch nicht (401 führt zur Anmeldung).
- Nächster Schritt: Review und Merge des Branches `worktree-agent-a35d495316359b41a`; `App migrate --yes` bei der Auslieferung.

## Checkpoint 2.11.2026: Rechte-Snapshot skalierbar (Agent snapshot)
- `SharingAccess.snapshot()` lädt nur relevante Projekte (Seeds eigen/Team/Freigabe, plus Nachfahren und Vorfahren) samt Sharing-Zeilen und Freigaben. Ergebnis identisch zur Einzelprüfung.
- `SyncRecorder.visibility(on:)`: ein Snapshot je Konto; `readers(of:)` über die Vererbungskette. Betrifft auch `/v1/teams` (Schreibpfad `write`).
- Tests: `SharingSnapshotEquivalenceTests` erweitert (alle Projekte, Leser) plus Test mit 3000 fremden Projekten (6 ms statt 96 ms). Gesamtlauf `swift test`: 282 Tests, 20 übersprungen, 0 Fehlschläge.
- Offen: Vorher/Nachher-Vergleich im SyncRecorder noch nicht auf den betroffenen Teilbaum beschränkt (Reparenting und Teamänderungen bräuchten alte und neue Teilbäume); Details in docs/BERECHTIGUNGEN.md, Abschnitt Performance.

## Checkpoint 2.11.2026: Security-Review Teil 2 (Agent sec-2)

- Board-Aufgabe `658C54E2-68BD-4298-947F-616711074F30`. Branch: Worktree-Branch `worktree-agent-a42bda4e30e1e2e31` (kein Push). Befunde 1-5 behoben, je mit Test (`Tests/TodoKitTests/OutboundSecurityTests.swift`, `WebRootTests`, `PushTests`, `MailTests`, `SyncRetentionTests`).
- 1 (mittel) Zugangsdaten am Ziel: ENV-Passwort/-S3-Schlüssel plus DB-Host/-Port/-Endpunkt wird vom Resolver abgelehnt; gespeicherte Zugangsdaten sperren Zieländerung in der PWA-API (erst zurücksetzen). APNs nicht betroffen (festes Ziel).
- 2 (mittel) Zielschutz: neue Einstellung `security.outboundProtection` (`OUTBOUND_TARGET_PROTECTION`, off|standard|strict, Vorgabe standard = Link-Local/Metadaten gesperrt); SMTP verbindet auf die geprüfte IP, S3 prüft vor jeder Anfrage (kleines Zeitfenster bleibt, siehe ADR 0025-Nachtrag). Linux-Build des getaddrinfo-Codes nicht geprüft (nur macOS).
- 3 (niedrig) `index.html`-Symlink aus dem Web-Root wird nicht mehr ausgeliefert (Startseite, SPA-Fallback, Start prüft Zugehörigkeit).
- 4 (niedrig) `POST /v1/auth/logout` mit Cookie verlangt JSON und passende Origin (`checkSameOrigin`); Bearer unverändert.
- 5 (niedrig) `/health/ready` nur noch `status`; Details in `GET /v1/admin/health` (Admin); neu `GET /v1/push/status` (angemeldet) statt `push.enabled` aus `/health/ready` (PWA `pushServerEnabled`, AdminInfo). Skripte, Healthchecks und Deploy prüfen nur den Statuscode 200 und sind unverändert. Verträge (`openapi`, `push`, `mail`, `admin-settings`) und Doku (BETRIEB, MAIL-/PUSH-EINRICHTUNG, KONFIGURATION, ADR 0025-Nachtrag) nachgezogen. Apple-App: liest `/health/ready` nicht (nicht geprüft im anderen Repo).
- Tests: swift 293 (20 übersprungen, 0 Fehler), vitest 238, build ok, `npm run check` nur bekannter `./$types`-Fehler (Worktree), Playwright Chromium settings-hub 11, passkey-flow 21, for-you 2 grün. MariaDB nicht getestet. Backend am Ende beendet.
- Nächster Schritt: Merge, danach Deployment-Hinweis: Betreiber mit eigenem Monitoring auf `/health/ready`-Felder müssen auf `/v1/admin/health` umstellen.

## Checkpoint 2.11.2026: MCP-Tool update_project (Agent update-project)

- Board-Aufgabe `16087994-F0CD-4C32-8CA8-79AFE1EA57E1` (Kriterium 1; Kriterium 2 „mehrere Repositories“ wartet auf Nutzerentscheidung, nicht gebaut).
- Neu: `update_project {projectID, version, name?, description?, color?}` (Scope `projects:write`, `MCPSyncTools.swift`). Ruft `PlanningOperations.updateProject` in Transaktion mit `lockSharingGraph`, Projekt muss im Grant stehen (sonst `not_found`). Rolle wie REST `PATCH /v1/projects/{id}`: Verwalten (nicht nur Bearbeiten); nur Leserecht, veraltete Version (`version_conflict`), leerer Name (`invalid_name`), ungültige Farbe -> Tool-Fehler. Nur übergebene Felder ändern sich; leere oder null Beschreibung löscht. Antwort: id, name, description, color, version, parentID. Änderungsfeed (`sync_changes`) entsteht über die Projekt-Middleware wie bei REST.
- `list_projects` liefert Beschreibung, Farbe und Version bereits.
- Doku: Agentenhandbuch 1.3.0 (neu eingebettet, Test-Erwartung angepasst), `docs/AGENTEN-UND-MCP.md`, `contracts/oauth-mcp.yaml` (x-mcp-tools), `contracts/command-center.yaml`.
- Tests: `UpdateProjectToolTests` (5) grün; `swift test` komplett 286 Tests, 20 übersprungen, 0 Fehlschläge.

## Checkpoint 2.11.2026: PWA-Pfade auf Englisch (Agent routes-en)

- Board-Aufgabe `7A033CA7-979F-47D7-8747-A6E89103800D`. Annahme zu „Routen soll auf Englisch sein“: gemeint sind die URL-Pfade der PWA (REST `/v1/...` war schon englisch); Anzeigetexte bleiben deutsch. Nur PWA, keine Backend-/Vertragsänderung (SPA-Fallback ist generisch, Mail-Links nutzen nur `/confirm-email`/`/recover`).
- Neue Pfade: `/for-you /today /inbox /upcoming /up-next /search /overview /activity /agents /teams /filter /labels/<id> /project/<id>[/list|board|overview|comments] /task/<id> /settings[/<slug>] /help[/<slug>]`. Settings-Slugs englisch (`profile recovery sessions appearance notifications permissions connections data admin-accounts admin-invitations admin-server admin-mail admin-push admin-storage admin-sign-in admin-limits admin-live admin-cleanup admin-instance admin-apple admin-system`; `passkeys email runner mcp` unverändert), Hilfe `getting-started shortcuts claude-code agent-manual about`. Testids und i18n-Schlüssel behalten die internen Ids (`SETTINGS_SLUGS`, `HELP_SLUGS`).
- Alte deutsche Pfade bleiben gültig und werden beim Start per `replaceState` umgeschrieben (`parseRoute` versteht beide, `buildPath` erzeugt englisch). Test: `web/tests/routing.test.ts` (Legacy-Block), `settings.test.ts`, `settings-hub.spec.ts` (`/konto/...`).
- Apple-App: nutzt weiter die alten Pfade (Deep-Links/Universal Links, anderes Repo, nicht angefasst); sie werden von der PWA weitergeleitet. Beim nächsten Apple-Schritt auf englische Pfade umstellen.
- Tests: vitest 238, build grün, `npm run check` nur bekannter `./$types`-Fehler, swift `WebRoot|Mail|OAuth` 53 (1 übersprungen, 0 Fehler); Playwright Chromium: for-you 2, icons 3, live-refresh 1, menus-and-modes 11, question-overflow 7, settings-hub 11, ui-lists 4, ui-nav 6, passkey-flow 21 (2 Läufe), permissions 8 (2 Läufe); mail/server-settings nur URL-Strings angepasst, nicht gelaufen (brauchen MAIL_SINK_FILE).
- Doku: `docs/VERWALTUNG.md`, `docs-site/build.mjs`. Screenshot-Dateinamen und Plugin-Texte enthielten keine PWA-Pfade.

## Checkpoint 2.11.2026: Review-Fixes (Codex-Review + Security-Befunde 10/12)

- Board-Aufgabe `32A215DC-B7AA-4524-A31E-42EC1C015AA3`. Behoben, je mit Test: `wait_for_events` lädt den Grant nach dem Warten neu (entzogenes Projekt, Widerruf -> 401); Einladung: `withdrawInvitation` und `registerFinish` sperren dieselbe `invitations`-Zeile (`lockRow`, MariaDB `FOR UPDATE`; unter SQLite nur Reihenfolgetests, parallele Schreiber liefern dort "database is locked"); Stop-Hook wertet `ask_question` je tool_use aus (`claude-plugin/scripts/open-questions.awk`: `blocking:false` nur je Aufruf, Zuordnung über tool_result-ID und `get_question`/`list_open_questions includeAnswered`, nicht blockierende Fragen blocken nie) und legt Zustandsdateien nur in einem privaten 0700-Verzeichnis ab (Symlinks nie gefolgt); `openapi.yaml` `Invitation.id` korrekt, ContractTests prüfen required-in-properties und echte Einladungsantworten; PWA: je Grant serialisierte PUTs (`serial.ts`, OAuthGrants, SharingPanel), AdminInvitations Laufnummer, AdminAccounts lädt `auth.user` nach Selbständerung neu; neuer Test Snapshot- gegen Einzelprüfung (22 Projekte, 3 Betrachter, Zyklus) und Reihenfolge paralleler Grant-PUTs.
- Tests: swift 281 (20 übersprungen, 0 Fehler), test-hooks 0 FAIL, vitest 230, build ok, Playwright settings-hub 11, permissions 8 (3 Läufe), passkey-flow 20 (mehrere Läufe), alle grün. Rot ohne Fix belegt für wait_for_events, Hook-Fälle, Vertrag.
- Grenzen: Einladungs-Rennen und parallele Grant-PUTs nicht mit echter Parallelität getestet (SQLite), MariaDB ungetestet; `npm run check` im Worktree 1 bekannter `./$types`-Fehler (Symlink); keine PWA-Komponententests, nur Logik (`serial.ts`) und E2E-Regression.

## Checkpoint 2.11.2026 (UI-Review Fixes A: Eingaben, Listen, Suche; Agent ui-a)

- Board-Aufgabe `A8D9649E-DC9D-41D4-8969-BF5DBEFCFFDA`. Befunde 1-7 der Codex-Liste umgesetzt: QuickAdd-Entwurf bleibt bei Projektänderung (untrack); Für-dich-Feed führt den Live-Refresh per `mergeFirstPage` zusammen (ältere Seiten und Cursor bleiben) und Karten haben `aria-labelledby`/`describedby`; Agent-Brief-Editor gesperrt bis zur ersten Antwort, bearbeitete Entwürfe werden nie überschrieben; neue gemeinsame `TaskRow` (Abhaken/Wieder öffnen, Projektlink) und Statusaktion in `TaskDetail standalone` für Heute/Anstehend/Als Nächstes; Planungslisten reagieren auf `workspace.tasks`, `changeTick` und `startLiveRefresh` (Sequenzschutz); Suche öffnet Aufgaben per `?task=` (`lib/navigate.ts`), Sequenznummer, Suchstatus, 44/32-px-Trefferflächen; Kommentare/Anhänge mit Skeleton, Fehler getrennt von Leere, Busy-Guard „Wird gesendet …“, Entwurf bleibt bei Fehler.
- Tests: vitest 227 grün (neu `mergeFirstPage`), `e2e/ui-lists.spec.ts` (4), for-you 2, passkey-flow 20, menus-and-modes 11, question-overflow 7 grün (Chromium). Grenze: Live-Refresh pausiert bei offenem Dialog, der QuickAdd-Test prüft daher nur Erhalt des Textes über ein Poll-Intervall. `npm run check` meldet nur den bekannten `+layout.svelte ./$types`-Fehler. Inbox nutzt noch eigene Zeile (nicht auf `TaskRow` umgestellt).

## Checkpoint 2.11.2026 (UI-Review Teil B: Navigation, Zustände, Zugänglichkeit; Agent ui-b)

- Board-Aufgabe `A8D9649E-DC9D-41D4-8969-BF5DBEFCFFDA`. Nur PWA, keine Backend-/Vertragsänderung.
- Behoben: (1) mobiles Seitenmenü ist ein modaler Dialog (role=dialog/aria-modal, Fokus hinein, Fokusfalle, Escape, Rückgabe an Auslöser, Hintergrund `inert`, schließt beim Wechsel auf Desktopbreite); (2) `Dialog.svelte` zeigt die globale Notice als `role=alert` im Dialog (Seitenbanner pausiert, solange ein Dialog offen ist, `notice.dialogs`), SharingPanel unverändert; (3) Projektseite unterscheidet Laden (Skeleton), Ladefehler (Erneut versuchen) und nicht gefunden (`workspace.projectsLoaded/projectsFailed`); (4) „Mehr“ öffnet beim Seitenwechsel, danach gilt der Nutzerzustand; (5) Überblick: eine abgeleitete sichtbare Liste für Fragen/Reviews/Zähler/Leerzustand, Tabs mit Pfeiltasten/Home/End, Roving-Tabindex, aria-controls und tabpanel; (6) Klasse `.hit-area` (32 px Desktop, 44 px Touch, Icon bleibt klein) für Abhaken, Kartenmenü, Spaltenmenü, Sidebar-Chevrons/Plus; (7) Teams: Gründungsmitglied ohne Admin-entziehen/Entfernen (Hinweistext), Austritt zeigt „Du hast das Team verlassen.“; (8) GapNotice „Noch nicht verfügbar“ ohne Entwickler-/Pfadtexte, Daten-Seite mit „Bald“ in der Einstellungsnavigation (`soon`); (9) Wortwahl in `docs/PRODUKT.md` festgehalten, „Verbundene Anwendungen/Verbindungen“ zu „Verbundene Apps“.
- Nicht behoben: weitere Icon-Aktionen außerhalb Board/Sidebar (z. B. SearchView, nicht mein Bereich).
- Specs: neu `web/e2e/ui-nav.spec.ts` (6 Tests); `menus-and-modes`/`passkey-flow` nutzen `#main-nav`, weil die Seitenleiste mobil jetzt role=dialog hat. Läufe (natives Backend, frische SQLite): ui-nav 6/6, menus-and-modes 11/11, permissions 3x 8/8, settings-hub 11/11, passkey-flow 20/20, question-overflow 7/7; vitest 226; check nur bekannter `./$types`-Fehler; build grün.
- Grenzen: nur Chromium; Safari/VoiceOver-Fokus nicht geprüft.

## Checkpoint 1.11.2026 (Sicherheitsfixes Codex-Review, Teil B; Agent sec-b)

- Board-Aufgabe `22A03719-111B-4A6E-B88F-722DA4786B1E`. Branch `worktree-agent-a0febff622a14a99f`.
- Befund 1+2 (hoch) behoben: Verschieben einer Aufgabe löst Eltern-/Kindverknüpfung (`PlanningExtService.update`); `WorkflowService.children(of:)` und Command Center zählen Unteraufgaben nur im selben Projekt wie das Elternteil (Verknüpfung allein wird nie vertraut, deckt MCP-Grants ab, da dieselbe Projektprüfung des Elternteils gilt); Migration `ClearCrossProjectSubtaskLinks`; Force-Unwraps auf Projekt-/Scope-/Zustands-Lookups in `CommandCenterService` entfernt (Eintrag wird ausgelassen). Feed/Sync/Suche nutzen keine Elternverknüpfung (geprüft). Tests: `SubtaskLinkSecurityTests` (4); der Legacy-Fall stürzte vorher ab (Fatal error CommandCenterService:394).
- Befund 3 (mittel) behoben: `ProjectAccess.startAgent` prüft das aktuelle Eigentum (`canTransferOwnership`), Jobliste nutzt es auch; `AgentService.revokeRunnerAccess` bricht beim Eigentümerwechsel offene Jobs ehemaliger Eigentümer ab, sperrt Läufe, löscht unreferenzierte Bindungen; die Prüfung „Aufgabe vom Gerätebesitzer erstellt“ entfiel. Test `AgentOwnershipTransferTests`; Doku in `docs/BERECHTIGUNGEN.md`.
- Befund 4 (Skalierung) bewusst nicht umgesetzt (riskanter Umbau der Rechte-Snapshot-Logik). Plan: `SharingSnapshot` nur mit relevanten Projekten laden: eigene/Team-eigene Projekte, Projekte mit Grants für Nutzer oder seine Teams, dazu alle Nachfahren (rekursiv per parent_id) und Vorfahren (für geerbte Grants und inherits-Kette); `ProjectSharing`/`ProjectGrant` nur für diese IDs; vorher Äquivalenztest Snapshot gegen `SharingAccess.visibility` über viele Konstellationen. Teams-Pfad: `SyncRecorder.readers` rechnet je Projekt für alle Konten einzeln (O(Projekte x Konten x Abfragen)) unter der globalen Graph-Sperre; Vorschlag: einmal Snapshot je Konto statt je Projekt, nur Konten mit Beziehung zum betroffenen Teilbaum, und den Vergleich vorher/nachher auf den Teilbaum der Änderung begrenzen.

## Checkpoint 1.11.2026 (Security-Fixes A: Befunde 1 bis 5 aus dem Codex-Review)

- Board-Aufgabe `22A03719-111B-4A6E-B88F-722DA4786B1E`; Branch `worktree-agent-a84a0326b3c20a589`, je Befund ein Commit, jeweils zuerst rot ohne Fix.
- 1 Rate-Limit-Umgehung (hoch): `IdentityRateMiddleware.normalizedPath` normalisiert wie der Router (leere Segmente, Prozent-Dekodierung bis 3 Stufen, Kleinschreibung). Test `testRateLimitCannotBeBypassedWithPathVariants` (13 Fehlschläge ohne Fix).
- 2 Double->Int-Absturz (hoch): `intArgument` prüft zusätzlich `isFinite`; `get_command_center` (limit, offset, laneLimit, updatesLimit, doneWithinDays u. a.) und `move_task_to_column` (version, index) nutzen es, Fehler sind Tool-Fehler. Alle weiteren MCP-Stellen nutzten es bereits. Test `MCPNumericArgumentTests` (Fatal error ohne Fix).
- 3 OAuth-Registrierung (mittel): Rate-Limit `oauth_register` je IP (`IdentitySettings.oauthRegisterLimit`, 20 je Fenster), `redirect_uri` höchstens 2000 Zeichen (Name 200, 10 URIs galten schon), Migration `AddOAuthClientCreatedAt` (Bestand startet mit Migrationszeit), Cleanup löscht Clients ohne Grant älter als 7 Tage (`OAUTH_UNUSED_CLIENT_DAYS`, 0 = nie; `Report.oauthClients`), läuft auch im Scheduler. `client_name` wird in Consent-Seite (textContent) und PWA (Textinterpolation) nie als HTML gerendert, kein `{@html}` in `web/src`. Tests `OAuthRegistrationLimitTests` (3).
- 4 Upload vor Auth (mittel): PUT `/v1/attachments/{id}/upload` ist `.stream`; `checkUploadCapability` (Token, Status, Ablauf) läuft vor dem Body, ungültig = 404 auch bei Übergröße (vorher 413 nach Pufferung), `Content-Length` über Limit = 413 ohne Lesen, `UploadSlots` begrenzt parallele Uploads je Konto auf 4 (429, nur pro Prozess). Test `AttachmentUploadAuthOrderTests` (echter HTTP-Server, ohne Fix 413).
- 5 Clickjacking (mittel): `WebRootMiddleware` setzt für HTML `Content-Security-Policy: frame-ancestors 'none'` und `X-Frame-Options: DENY`, für alle Dateien `nosniff` und `Referrer-Policy: same-origin`. Bewusst keine vollständige Script-CSP (SvelteKit-Inline-Bootstrap). Die serverseitige Consent-Seite hatte beides schon. Test `testHTMLCannotBeFramedAndAllFilesAreNosniff` (12 Fehlschläge ohne Fix).
- Prüfungen: `swift test` 269 Tests, 20 übersprungen, 0 Fehlschläge; vitest 226 grün; `npm run build` grün; `npm run check` nur bekannter Symlink-Fehler `./$types`; Playwright Chromium passkey-flow 20/20, for-you 2/2, settings-hub 11/11 (frische SQLite, Backend per `migrate --yes` dann `serve`).
- Grenzen: nur SQLite/Chromium; `UploadSlots` und `oauthRegisterLimit`-Nutzung nicht in MariaDB geprüft (Rate-Limit ist DB-basiert, Slots je Replika); Upload-Slots werden nach Abbruch der Verbindung durch Fehlerpfad freigegeben. Offene Befunde 6 bis 12 gehören anderen Agenten.

## Checkpoint 1.11.2026 (Plugin: Board laufend nutzen, Plugin 1.1.0)

- Ziel (Nutzer: „Todolino komplett benutzen, nicht nur einmal einrichten“): Agenten nutzen das Board während der Arbeit. Board-Aufgabe `2B52B42C-98ED-4B2F-820E-502B753194E0`.
- Änderungen: SessionStart-Kontext mit Pflichtregeln (Lage prüfen, Aufgabe finden/anlegen, claim, post_progress, ask_question statt Chat, request_review, record_sync); PostToolUse nach Commit verlangt sofort `post_progress`; Stop-Hook neu mit Board-Aktivitätsprüfung (Änderungen/Commits ohne `post_progress`/`request_review`/`ask_question` -> fester Text, Zähler `TODOLINO_STOP_MAX` Standard 1, `stop_hook_active`, `TODOLINO_HOOKS_OFF`); der Block „offene blockierende Frage -> wait_for_events“ bleibt vorrangig und unverändert; Skills `todolino`/`setup`, CLAUDE.md-Vorlage, `AGENTS.md` („Todolino laufend nutzen“), Agentenhandbuch 1.2.0 (Abschnitt „Using the board while you work“ mit Checkliste für Hauptsessions), Plugin 1.1.0, Update-Anleitung in `CLAUDE-CODE-EINRICHTUNG.md`. `main` (Frageblock, TaskPlanning-Fix) eingemergt.
- Tests: `sh claude-plugin/tests/test-hooks.sh` grün (Commit ohne/mit Board-Aufruf, Obergrenze, stop_hook_active, Opt-out, Injection-Text nie in der Ausgabe, Zusammenspiel mit Frageblock); `swift test --filter "AgentManual|CommandCenter"` grün (9 Tests).
- Grenzen: Hooks nicht in einer echten Claude-Code-Sitzung erprobt; Plugin-Update beim Nutzer nötig (`/plugin update`, Befehle ungeprüft); Hooks prüfen nur, ob Board-Aufrufe vorkamen, nicht deren Inhalt. Handbuchversion war 1.1.0 (nicht 1.2.0 wie im Auftrag), jetzt 1.2.0. CLAUDE.md dieses Repos bewusst nicht geändert.

## Checkpoint 1.11.2026: Antwortoptionen laufen nicht mehr über die Karte (PWA)

- Ursache: `Button` ist `whitespace-nowrap` mit fester Höhe, die Optionen standen in `flex-wrap` ohne `min-w-0`/Umbruch; lange Texte und lange Wörter machten Knopf und Karte breiter als den Bildschirm. Betroffen: `QuestionAnswer` (Überblick-Fragenliste, Karte, Aufgabendetail) und die Aktionsknöpfe der Karten in „Für dich“ (`ForYouView`, zusätzlich Titel-/Detailtext ohne Umbruch).
- Fix: gemeinsame Komponente `overview/OptionButtons.svelte` (umbrechend, `overflow-wrap:anywhere`, `h-auto` mit Mindesthöhe wie bisher 32/36 px, `min-w-0`), von `QuestionAnswer` und `ForYouView` genutzt; `min-w-0` an Karten. Nebenbei bei 320 px/200 % Schrift: Ansichtsumschalter (`CommandCenter`) umbrechbar, Filter in `SyncList` schmaler.
- Nachweis: neuer Spec `web/e2e/question-overflow.spec.ts` (Frage per API mit 4 Optionen: kurz, ~200 Zeichen, langes Wort ohne Leerzeichen, 500 Zeichen). Prüft kein Nachfahre ragt über die Karte, scrollWidth <= clientWidth von Karte, Seite und Body bei 320/390 px hell/dunkel, 200 % Schrift (Für dich, Überblick-Fragen, Board-Karte, Detaildialog), Fokus, Antwort senden. Ohne Fix rot (Elemente 1464/1685/3452 px bei 304 px Karte), mit Fix 7/7 grün. Specs for-you, menus-and-modes, passkey-flow, question-overflow je 2 Läufe grün; vitest 226 grün; `npm run build` grün; `npm run check` nur der bekannte Symlink-Fehler `./$types`.
- Screenshots (nicht im Repo): `/private/tmp/claude-501/pwa-overflow/before` und `after`. Grenzen: nur Chromium, SQLite; nicht geprüft: Safari/Firefox.

## Checkpoint 2.11.2026: Planungsformular, Zwei-Clients-Merge, Rest-Flakes

- Weitere Ursache Test 7: Lade-Effekte in `TaskDependencies`, `MilestonesPanel`, `TaskCriteria`, `TaskLabels`, `TaskAttachments`, `TaskComments`, `TaskActivity` liefen bei jedem Listen-Refresh neu; jetzt `untrack` um `load`.
- Codex-Befund (P2): `TaskPlanning.svelte` übernimmt fremde Änderungen per Drei-Wege-Merge (`web/src/lib/planning-merge.ts`, vitest `tests/planning-merge.test.ts`): unberührte Felder folgen dem Server (Live-Refresh, Abo ohne guardEditing), beidseitig geänderte Felder bleiben lokal und werden inline gemeldet (`planning-conflict`); Speichern liest vorher neu und hält bei Konflikt an. Der Server hat für die Planung keine Revisionsprüfung; ein verlustfreier Schutz bräuchte `version` im PUT (offen). E2E-Test mit zweitem Client (API-Aufruf) ergänzt (Test 21).
- Läufe (Port 25875, frische DB je Lauf): Test 7 und neuer Test 21 in 30/30 Läufen grün; Gesamtspec 21/30 grün. Verbleibende, nicht behobene Flakes anderer Tests: `invited person` (432), `sidebar order` (624), `teams, sharing` (337), `oauth consent` (1079), je 1 bis 4 von 30. vitest 230 grün.
- Grenze: `npm run check` im Worktree scheitert am node_modules-Symlink (`./$types`), im Hauptordner geprüft.

## Checkpoint 1.11.2026: Flake passkey-flow Test 7 behoben

- Ursache: `TaskPlanning.svelte` rief `api.getPlanning(taskID)` synchron im `$effect` auf; die Prop `taskID` hängt am Task-Objekt, und jeder Listen-Refresh (neues Objekt, gleiche ID) ließ den Effekt neu laufen: Formular zurückgesetzt (`current = null`, deaktiviert) und mit veralteter Antwort überschrieben, Eingaben/gespeicherter Stand gingen verloren (Test sah kein `recurrence-error`/`task-chips`).
- Fix: Effekt und Laden hängen nur an einem primitiven `$derived`-Schlüssel; `load()` und `save()` nutzen eine Sequenznummer, sodass nur die jüngste Antwort übernommen wird.
- Läufe passkey-flow.spec (frische SQLite je Lauf, natives Backend): vorher 8 von 16 Läufen fehlgeschlagen (Test 7); Zwischenstand nur mit Sequenznummer 4 von 16; nachher 20/20 Läufe grün (je 20 Tests). vitest 219 grün.
- Grenzen: `npm run check` im Worktree meldet wegen des node_modules-Symlinks einen Typ-Importfehler in `+layout.svelte` (`./$types`), unabhängig von der Änderung; im Hauptordner 0 Fehler. Nur Chromium.

## Checkpoint 1.11.2026: Instabilität permissions.spec behoben

**Ursache (zwei Teile):** (1) Teams, Mitgliedschaften und Projektfreigaben (`Team`, `TeamMembership`, `ProjectGrant`) schrieben keine `live_events`; der Live-Refresh der anderen Konto-Sitzung wurde nie geweckt, `TeamsView` hatte zudem keinen Live-Abonnenten. (2) Überlappende Ladevorgänge in `SharingPanel`, `ShareButton` und `TeamsView` (expliziter Reload plus Effekt nach `ui.accessTick`) konnten sich überholen, sodass eine ältere, langsamere Antwort neuere Daten überschrieb (leere Projektliste im Team, wieder sichtbare entzogene Freigabe). Zusätzlich war im Test der Klick auf „Einladen“ nicht abgewartet, bevor B neu lud (Race, daher `team-decline` nicht gefunden).
**Fix:** Sequenznummern je Loader (nur der neueste Aufruf veröffentlicht, `SharingPanel` veröffentlicht atomar), `TeamsView` abonniert `startLiveRefresh` und lädt Gewährungen auch bei `workspace.projects`-Änderung; Backend-Middleware für die drei Modelle; Test `testTokenRisesForTeamInvitationAndGrant`; Spec wartet auf die offene Einladung bei A.
**Nachweis:** permissions.spec vorher 4/12 grün (8 Fehlschläge: 6x `team-projects` leer, 2x `team-decline` Timeout); nachher 12+15+25+12 Läufe, 1 Fehlschlag (vor dem Test-Wait-Fix, `team-decline`), danach 37/37 grün. vitest 219, passkey-flow 20/20, LiveRefreshTests 7/7. `npm run check` meldet 1 bekannten Fehler (`./$types` in `+layout.svelte`, schon vor der Änderung vorhanden, sonst 0).
**Grenzen:** nur Chromium, nur SQLite. Nach dem Merge von main gilt für `SharingPanel` und den Spec-Wait die von main stammende Variante (inhaltlich gleich: neuester Load veröffentlicht); Nachweis-Läufe entstanden vor dem Merge.

## Checkpoint 1.11.2026: MCP-Tool `wait_for_events` (Option a aus `docs/PUSH-AN-CLAUDE-CODE.md`)

- **Ziel:** Agenten nach einer blockierenden `ask_question` ohne Dauerabfrage auf Neues warten lassen. Nur Hinweise, keine Inhalte.
- **Änderungen:** Tool `wait_for_events {since?, timeoutSeconds 1..25, default 20}` (Scope `tasks:read`, `Sources/TodoKit/MCP/MCPEventTools.swift`) nutzt `LiveHub`/`LiveToken` (ADR 0022) mit dem Konto des OAuth-Grants; Antwort `{changed, token, hints:[{kind, taskID, projectID}]}`. Ohne `since` kommt sofort das aktuelle Token (`changed:false`). Hinweise nur für Projekte in `grant.projects`, die das Konto aktuell lesen darf; sonst nur `changed`/`token`. Widerruf des Grants beendet das Warten (401). Migration `AddLiveEventTask` (nullable `live_events.task_id`, nur Aufgaben-ID, keine Inhalte); `LiveEventMiddleware` füllt sie für Kommentar, Frage, Review, Fortschritt, Kriterium, Anhang, Build. `kind`: question, review, comment, progress, criterion, attachment, other. Agentenhandbuch 1.2.0 (Regel: nach blockierender Frage höchstens wenige Runden `wait_for_events`, dann `get_question`; eingebettet per `scripts/embed-agent-manual.sh`), Plugin-Skill `claude-plugin/skills/todolino/SKILL.md`, `contracts/command-center.yaml`, `docs/AGENTEN-UND-MCP.md`.
- **Tests (SQLite):** neu `Tests/TodoKitTests/MCPWaitForEventsTests.swift` (Token ohne Warten, Scope, Grenzen 0/26, Timeout unverändert, Wecken durch `ask_question` mit Hinweis, kein Inhalt in der Antwort, Hinweise nur im Grant, Rechteverlust); Lauf mit LiveRefresh-, MCP-, CommandCenter-Tests grün; volle SQLite-Suite 257 Tests, 20 übersprungen, 0 Fehler.
- **Grenzen:** weckt keine ruhende Sitzung, der Agent muss das Tool selbst aufrufen und ist währenddessen blockiert. Nicht geprüft: MCP-Tool-Timeout von Claude Code (25 s liegt vermutlich darunter), Verhalten hinter Zoraxy, MariaDB (UUID-Bindung in `LiveToken.taskHints` nur mit SQLite getestet). Änderungen ohne Aufgabenbezug (z. B. reine Sync-Änderungen) liefern `changed:true` ohne Hinweise. Pro Replika zählt ein Wartender gegen die Live-Limits (8 je Konto).
- **Nächster Schritt:** Option (b) Stop-Hook im Plugin (Wartelogik mit `wait_for_events`), MariaDB-Lauf für Live-Tabellen.

## Checkpoint 1.11.2026 (Stop-Hook: Warten auf Antwort)

Plugin-Stop-Hook erweitert (PUSH-AN-CLAUDE-CODE.md, Option b, Variante 2): bei offener blockierender `ask_question` blockt er mit festem Text (`wait_for_events`, dann `get_question`), max. 6 Fortsetzungen, `stop_hook_active`-Schutz, kein Netzwerk/Token. Tests: `sh claude-plugin/tests/test-hooks.sh` (32 ok). Nicht geprüft: echte Claude-Code-Sitzung, `claude plugin validate`. Grenze: trägt nur wenige Minuten (max. 8 Fortsetzungen durch Claude Code). Details: ARBEITSPLAN.md (gleicher Titel).

## Übergabe 1.11.2026 (aktuellster Stand, gilt vor allem darunter)

Für eine neue Sitzung ohne alten Chat. Der Abschnitt „Aktueller Stand (31.10.2026)“ darunter ist die Vortagsfassung; bei Widerspruch gilt dieser Abschnitt, danach die chronologischen Checkpoints.

**Repositories und Stand:** Hauptrepo `main` bei `34ad803` (CI, Docker publish, Pages, Deploy-Branch grün; Image `ghcr.io/magicalwig34653/todo-backend:edge` und `:sha-34ad803`, Multi-Arch). Apple-Repo `todo-apple` `main` bei `f84f055`. Produktname **Todolino** (nur Anzeigename; technische Namen bleiben `todo`, ADR 0017). Das Repo ist in Todolino selbst als Projekt „Todolino“ eingerichtet (`.todolino.json`, Plugin-Skills `todolino:setup`/`sync`); die Repo-Dateien bleiben die Wahrheit, das Board spiegelt sie.

**Seit dem 31.10. gebaut (je mit ADR/Vertrag/Doku):**
- Server: Sync-Planung und Labels (ADR 0020, `sync.yaml` 1.4.0), Live-Refresh `GET /v1/sync/head` + Long-Poll `/v1/sync/wait` (ADR 0022, `live_events`), Feed „Für dich“ `GET /v1/feed` (ADR 0023), APNs-Push (ADR 0021, `push_devices`/`push_prefs`/`push_outbox`, `POST /v1/push/test`), Mailversand mit Outbox und Double-Opt-In-Adressen (ADR 0024, Recovery per Mail), Projektmodus `classic|management` je Konto/Projekt, Konfiguration über die PWA (ADR 0025, `server_settings`, verschlüsselte Geheimnisse, **Umgebungsvariable > PWA-Wert > Standard**, Admin-API, Hot-Reload), Berechtigungs-Details (Rolle/Eigentümer in `/v1/projects`, Team verlassen).
- PWA: Menüs im Viewport, Klassisch/Projektmanagement, Schnell-Hinzufügen (Taste Q), URL-Pfade, zentraler Live-Refresh, „Für dich“ als Startansicht (`/fuer-dich`), Teilen-Fenster/Teams/Mit mir geteilt, Einstellungs-Hub `/einstellungen/…`, Benutzer- und Hilfemenü, „Claude Code verbinden“, Verwaltung (Server, Mail, Push, Speicher, Anmeldung, Limits u. a., aus der Registry generiert), Benachrichtigungen mit Push-Test.
- Apple (TestFlight iOS `2610311632`, macOS `2610311634`, Bundle-ID `de.linolaske.todo`, Universal Purchase): Redesign, HIG-Abgleich (`docs/HIG-AUDIT.md` im Apple-Repo), Recovery-Flow, Passkey-Fehlertexte, Sync-Planung/Labels, LiveRefresh/LiveHub, Feed „Für dich“ als erster Tab, Push-Client, Runner-CLI/Fortschritt/Ruhezustand.
- Betrieb: `deploy`-Branch, `setup.sh` (S3/Push/Mail/Konfigurationsschlüssel optional), PWA im Image, OAuth-Issuer aus `RP_ORIGIN`, AASA über Zoraxy freigegeben (Passkey in der App funktioniert laut Nutzer).
- Recherche: `docs/PUSH-AN-CLAUDE-CODE.md`, `docs/TODOIST-VERGLEICH.md`, `docs/VERWALTUNG.md`, `docs/BERECHTIGUNGEN.md`, `docs/KONFIGURATION.md`.

**Real geprüft (31.10./1.11.):** MariaDB-Volllauf 199 Tests grün (Stand `cb5ead7`-Vorgänger, danach nur SQLite); SQLite-Suite zuletzt 254 Tests; vitest 219; Playwright (Chromium, natives SQLite-Backend, je Spec frische DB) für for-you, icons, live-refresh, menus-and-modes, passkey-flow, permissions, settings-hub, server-settings, mail. Apple: TodoCore 192 Tests, UI-Tests inkl. Barrierefreiheits-Audit.

**Nicht geprüft / offen:**
1. MariaDB für alles nach dem Volllauf: Mail-, Settings-, Feed-, Live-Tabellen, `BackfillLabelSync` ohne eigenen Test.
2. Echter SMTP-, APNs-, S3-Versand; Push auf Gerät; Betrieb mit mehreren Replikaten im Swarm; Zoraxy-Timeout für `/v1/sync/wait` (≥ 60 s, nicht puffern).
3. Firefox/WebKit-Playwright; Compose-E2E; `onboarding-e2e.sh` nur im SQLite-Modus.
4. Plugin in einer echten Claude-Code-Sitzung (Hooks/Stop-Hook), Verhalten bei Account-Wechsel.
5. Backend noch nicht gebaut: Konten-Verwaltung in der PWA (API `GET /v1/admin/users` steht), Einladungsliste/Zurückziehen, Export und Selbstlöschung, Profil bearbeiten, Zuweisungen an Personen, feinere Rollen, einzelne Runner-Bindung widerrufen, Build-Galerie, Web-Push, Widgets/App Intents, Tool `wait_for_events` (inzwischen gebaut, siehe Checkpoint oben).
6. Apple: Screenshots des Feeds und der neuen Einstellungen, iPad/AX5 nach den letzten Änderungen, Klassisch-Modus (`mode`) im Client, Rolle/Eigentümer-Anzeige, Label umbenennen/löschen in der UI, Mac-UI zur Laufzeit.
7. Offene Aufräumpunkte: lokale Branches `worktree-*` und `command-center` im Hauptrepo sowie alte `feature/*`-Branches im Apple-Repo sind aufgegangen oder veraltet (Löschung erst nach Nutzerfreigabe); fünf alte Agent-Worktrees unter `.claude/worktrees/` ließen sich nicht entfernen (Ordner nicht leer, einer gesperrt).

**Schritte, die nur der Nutzer tun kann:**
- Server: `deploy/swarm/update.sh` (Image `edge`/`sha-34ad803`, Migrationen laufen mit); `openssl rand -base64 32 | tr -d '\n' | docker secret create todo_settings_key -` und `SETTINGS_KEY_ENABLED=true`; Werte, die in der PWA änderbar sein sollen, aus `stack.env` entfernen; Zoraxy-Timeout für `/v1/sync/wait`.
- Konfiguration in der PWA: SMTP-Zugang, APNs-Schlüssel (`docs/PUSH-EINRICHTUNG.md`, `docs/MAIL-EINRICHTUNG.md`), Test-Knöpfe nutzen.
- App Store Connect: TestFlight-Gruppen, Build-Verarbeitung; Push-Capability ist laut Nutzer aktiviert.
- Plugin in Claude Code mit der URL `https://todo.linolaske.de/mcp` (muss auf `/mcp` enden); Verbindung steht laut Nutzer.

**Arbeitsregeln für Agenten (unverändert):** keine Attributionszeilen, nie `git add -A` im geteilten Arbeitsverzeichnis, fremde Docker-Stacks/Port 13306 nie anfassen, kein globales `docker prune`, isolierte Compose-Projekte, Timetrack-Projekte nur lesen, Secrets nie ins Repo, parallele Agenten im selben Ordner nur mit häufigem Rebase und Pfad-Staging. Docker-Aufräumen verweigert die Berechtigungsprüfung gelegentlich: nicht umgehen, den Nutzer fragen.

## Checkpoint 1.11.2026 (PWA: Kontenliste in der Verwaltung)

**Gebaut (`web/`):** `verwaltung-konten` zeigt die Kontenliste (Name, Benutzername, ID, Admin-Kennzeichen, „du“) und schaltet die Administratorrolle über die vorhandene API (`adminSettings.users/setAdmin`, `sortUsers`); der letzte Administrator lässt sich nicht entziehen (Fehlertext aus `last_admin_required`). Ungenutzte `AccountView.svelte` gelöscht. Kein Backend-Eingriff. **Geprüft:** vitest 220 grün (neu: Sortierung), `npm run check` 0 Fehler, `npm run build`, Playwright Chromium gegen natives SQLite-Backend: `settings-hub` 11/11 inkl. neuer Prüfung (eine Zeile, Entzug des letzten Admins abgelehnt). **Nicht geprüft:** Rollenwechsel mit zwei Konten im Browser, MariaDB, Firefox/WebKit. **Offen:** Sperren und Löschen von Konten (Backend fehlt), Einladungsliste/Zurückziehen, Recovery aus der Liste auslösen. **Nächster Schritt:** Einladungsliste (Priorität 2 in VERWALTUNG.md) oder `wait_for_events`.

## Checkpoint 1.11.2026 (Einladungsliste, MCP-Verbindungen nachträglich berechtigen)

**Nutzerwunsch:** Eine MCP-Verbindung soll nachträglich für Projekte berechtigt und entrechtigt werden können. **Gebaut:** (1) `PUT /v1/oauth/grants/{id}/projects` (`contracts/oauth-mcp.yaml`): ersetzt die Projektliste des Grants, wirkt sofort für bestehende Token (MCP liest den Grant je Aufruf), neu hinzugefügte Projekte brauchen aktuellen Zugriff des Kontos (sonst 404), Entfernen geht immer, leere Liste nur mit Scope `projects:write` (sonst 400 `projects_required`), widerrufener Grant 409 `grant_revoked`. PWA `/einstellungen/verbindungen`: Knopf „Projekte ändern“ mit Checkliste (nicht mehr sichtbare Projekte fallen beim Speichern heraus). (2) Einladungen: `GET /v1/invitations` und `DELETE /v1/invitations/{id}` (nur Admin; `contracts/openapi.yaml`), `POST` liefert `id`; PWA-Liste mit Status und „Zurückziehen“. **Geprüft:** SQLite-Suite komplett grün (neu `OAuthSharingTests.testGrantProjectsCanBeChangedAfterwards`, `AuthTests.testInvitationListAndWithdraw`), vitest 222, `npm run check` 0 Fehler, build; Playwright Chromium (natives SQLite-Backend): `passkey-flow` 20/20 (OAuth-Test ändert Projekte nach der Freigabe: entziehen, wieder erteilen), `settings-hub` 11/11 (Einladung erzeugen, zurückziehen). **Nicht geprüft:** MariaDB, Apple-Client (zeigt/ändert Grant-Projekte nicht), MCP-Tool zum Ändern durch den Agenten selbst (bewusst nicht gebaut: Rechte soll nur der Mensch erweitern). **Nächster Schritt:** `wait_for_events` (PUSH-AN-CLAUDE-CODE.md) oder Sperren/Löschen von Konten.

## Checkpoint 1.11.2026 (Ladezeit der Projekte, MCP-Verbindungen im Teilen-Fenster)

**Nutzerwünsche:** (1) PWA: Projekte brauchen nach dem Reload ewig. (2) Im Teilen-Fenster soll man sehen, welche MCP-Verbindung Zugriff hat, und sie dort direkt berechtigen/entrechtigen.
**(1) Ursache und Behebung:** `GET /v1/projects` (und `visibleProjects()` für `/v1/tasks` u. a.) rechnete die Sichtbarkeit je Projekt einzeln (mehrere Abfragen je Projekt und Ebene, ca. dreimal je Projekt, dazu Eigentümername einzeln): N+1. Neu: `SharingSnapshot` (`Sharing/EffectiveAccess.swift`) lädt Mitgliedschaften, Sharing-Zeilen, Freigaben und Projekte einmal und rechnet mit derselben Logik im Speicher; `ProjectAccess.listDTOs` lädt Eigentümernamen gebündelt. `SharingAccess.visibility` (Einzelprüfung) bleibt unverändert; beide Implementierungen müssen gleich bleiben. Client: `workspace.reloadAll` startet Teams/Labels/Prefs/Zähler gleichzeitig mit Projekten und Aufgaben statt danach. **Messung** (`ProjectListPerformanceTests`, 300 verschachtelte, teils geteilte Projekte, SQLite in-memory): vorher 10,5 s, nachher 0,04 s, gleiches Ergebnis (290 Zeilen, 200 eigene). Echte Server-Latenz (MariaDB, Netz) nicht gemessen; dort wirkt der Gewinn eher stärker, weil jede Abfrage ein Roundtrip ist.
**(2) Gebaut:** Teilen-Fenster hat den Abschnitt „MCP-Verbindungen“: eigene aktive Verbindungen mit Schalter „Zugriff auf dieses Projekt“ (`PUT /v1/oauth/grants/{id}/projects`), Namen aus neuem Feld `client_name` in `GET /v1/oauth/grants`, Hinweis bei letztem Projekt (nur `projects:write` darf leer sein), Link zu `/einstellungen/verbindungen`. Bewusst nur die eigenen Verbindungen: Verbindungen anderer Personen gehören diesen. Nebenbei: `SharingPanel.load()` ignoriert veraltete Läufe (Laufnummer), damit ein langsamer älterer Lauf eine Änderung nicht überschreibt.
**Geprüft:** SQLite-Suite grün (236 + neue Tests), vitest 226, `npm run check` 0 Fehler, build; Playwright Chromium: `passkey-flow` 20/20 (inkl. Schalter im Teilen-Fenster), `settings-hub` 11/11 zuvor. **Bekannte Instabilität:** `permissions.spec` (Team-Tests, wechselnde Stelle) scheitert in rund jedem vierten bis fünften Lauf, auch auf dem Stand vor diesen Änderungen (2 von 8 Läufen auf `acf9fb5`, 1 von 6 danach); Ursache nicht geklärt (Timing zwischen zwei Browserkontexten), zwei Wartebedingungen im Test ergänzt. **Nicht geprüft:** MariaDB, Apple-Client.
**Nächster Schritt:** Ursache der `permissions.spec`-Instabilität klären; dann `wait_for_events` oder Sperren/Löschen von Konten.

## Aktueller Stand (31.10.2026)

Kompakte Zusammenfassung für den Einstieg ohne alten Chat. Alle Details, Testnachweise und Entscheidungen stehen unverändert in den chronologischen Checkpoints weiter unten; bei Widerspruch gilt der jüngere Checkpoint. Produktname Todolino (ADR 0017), noch nicht für den Produktivbetrieb freigegeben.

Marktvergleich (Todoist-Funktionen, Lücken, Top-10-Roadmap, Stand 31.10.2026): [TODOIST-VERGLEICH.md](TODOIST-VERGLEICH.md).

### Komponenten

| Komponente | Stand | Wo |
| --- | --- | --- |
| Backend (Swift 6.2, Vapor, Fluent) | Identität/Passkeys/Recovery, verschachtelte Projekte mit eigenen Spalten (ADR 0011/0012), Aufgaben, Teams/Freigaben (ADR 0005), Planung, Labels/Suche, Kommentare/Aktivität, Anhänge in der Datenbank (ADR 0013), OAuth/MCP (ADR 0007, Issuer ADR 0016), Agentenaufträge/Runner-API (ADR 0008), Steuerzentrale (ADR 0014), Projekt-Onboarding (ADR 0018), Sync mit Aufbewahrung, Kontolöschung und Cleanup-Scheduler (ADR 0009/0019), APNs-Push für iOS/macOS (ADR 0021, Versand ungeprüft) | `Sources/TodoKit`, `contracts/` (15 Verträge) |
| PWA (SvelteKit 3) | Login/Setup, Projektbaum, Listen und Board mit projektspezifischen Spalten, Planung, Teams/Freigaben, Konto/Darstellung, Steuerzentrale „Überblick“, Agenten-Seite (koppeln, binden, freigeben, stoppen), Aktivität und Projektkommentare mit Live-Refresh, Sync-Aktualität, Icons; wird vom Backend-Image ausgeliefert (ADR 0015) | `web/` |
| Apple-App (SwiftUI) | Eigenes Repository `todo-apple` mit eigenem Status: iOS/iPadOS/macOS/watchOS, Sync-Engine (behandelt 410 `cursor_expired`), Steuerzentrale im Simulator, TestFlight-Uploads (iOS und macOS) | `MagicalWig34653/todo-apple` |
| Mac-Runner | Im Apple-Repository (`TodoRunner`): Kopplung, Ordner-Allowlist, Lease/Generation, Fortschritt, Ruhezustandserkennung, CLI, LaunchAgent-Ausgabe; Anleitung `docs/RUNNER.md` dort | [todo-apple/docs/RUNNER.md](https://github.com/MagicalWig34653/todo-apple/blob/main/docs/RUNNER.md) |
| Claude-Code-Plugin | Marketplace `todolino`, Plugin mit MCP-Server, 3 Skills, 3 Hooks, Anleitung [CLAUDE-CODE-EINRICHTUNG.md](CLAUDE-CODE-EINRICHTUNG.md), Agentenhandbuch 1.1.0 | `claude-plugin/`, `.claude-plugin/` |
| Deploy | Quellfreier Branch `deploy` (automatisch erzeugt), `setup.sh`/`update.sh`, Swarm-Stack, Backup/Restore, Multi-Arch-Image (amd64/arm64) mit PWA, Cleanup-/Retention-Variablen | `deploy/`, `.github/workflows/`, [BETRIEB.md](BETRIEB.md) |
| Projektseite | GitHub Pages aus `docs-site/` (Seiten für Steuerzentrale, Onboarding/Plugin, Sync-Aufbewahrung, Runner, Installation, Screenshots) | `docs-site/` |

### Was real geprüft ist

| Bereich | Nachweis (Datum, Umfang) |
| --- | --- |
| Backend SQLite | `swift test` grün (161 Tests am 30.10.; danach neue `SyncRetentionTests` (8), `ProjectSyncTests` und Gesamtsuite am 31.10. grün) |
| Backend MariaDB 12.3 | Volllauf 148 Tests am 30.10. grün (nach Fix eines Testfehlers und des Bool-Query-Bugs); gezielte Läufe für ADR 0014/0018 auf eigenen Datenbanken grün |
| PWA | `npm run check` 0 Fehler, `npm run build`, vitest 125 Tests (31.10.); Playwright 22/22 in Chromium gegen isolierten Stack und gegen das gebaute Image (30.10.) |
| Image/Betrieb | Image gebaut, `/` und `/inbox` ausgeliefert; arm64-Image startet; Swarm-Smoke und Backup/Restore-Smoke auf Colima-Einzelknoten (26.10.); `setup.sh`/`update.sh` im Trockenlauf aus frischem Klon des `deploy`-Branches; OAuth-Issuer im isolierten Compose-Projekt inkl. `tools/list` mit 29 Tools |
| OAuth/MCP | Discovery, PKCE, Resource Indicators, MCP-Aufrufe mit Bearer real geprüft; Claude-CLI gegen den Endpunkt (Discovery/401, Tools mit manuell beschafftem Token) |
| Plugin | `claude plugin validate`, lokale Installation in temporärem Config-Verzeichnis, 22 Hook-Prüfungen, `scripts/onboarding-e2e.sh` im SQLite-Modus 22/22 |
| Apple/Runner | TodoCore 129 Tests (17 Live übersprungen), Runner 65 Tests plus Live gegen echte `claude`-CLI und natives Backend; TestFlight-Uploads; Passkey auf echtem Gerät laut Nutzerangabe erledigt (Nachweis im Apple-Status nachtragen) |
| APNs-Push | `PushTests` (14, SQLite, Test-Transport): Registrierung/Idempotenz/Limit, Einstellungen, JWT (ES256 mit Test-Schlüssel, Cache), Konfig-Validierung, Erinnerung genau einmal, Frage/Review/Kommentar, Rechteverlust vor Sendung, Widerruf bei 410/BadDeviceToken, Backoff/Fehlschlag, Lease mit zwei Instanzen, Kontolöschung; Gesamtsuite 193 Tests grün (31.10.). **Kein echter Apple-Aufruf.** `setup.sh --dry-run` mit/ohne Push, shellcheck |
| Dokumentation | docs-site-Build ohne Warnungen, relative Links in `docs/` und README geprüft, YAML-Verträge laden (31.10.) |

### Bekannte Lücken

| Lücke | Auswirkung |
| --- | --- |
| Docker-VM voll: Playwright-Läufe der jüngsten Änderungen nicht ausgeführt (neue E2E „sync freshness chips, threshold edit, agent revoke/stop UI“ und überarbeiteter „activity page: infinite list“). Retention auf MariaDB am 04.12.2026 nachgeholt: 19/19 grün (Nachtrag oben) | Neue PWA-Flows ungeprüft; Flake-Fix im Aktivitätstest unbestätigt |
| Firefox/WebKit: 35 Specs-Tests laufen grün (`docs/BROWSER-MATRIX.md`), Firefox nur mit Playwright 1.65.0; 118 Tests sind Chromium-only | Passkey-Ablauf und Chromium-only-Specs in Firefox/Safari ungeprüft |
| Plugin nie in echter Claude-Code-Sitzung (Hooks im Lauf, interaktiver OAuth-Flow der CLI); Verhalten bei Account-Wechsel nur Annahme | Durchsetzung/Alltag unbelegt |
| `scripts/onboarding-e2e.sh` nur im Modus `sqlite`; `compose`/`devdb` ungeprüft | MariaDB-Pfad des Onboardings ungeprüft |
| Mehrknoten-Swarm, Rollout/Rollback, Lastverteilung, Server-Klon des `deploy`-Branches, echter Server-Restore, TLS/Reverse Proxy | Produktionsreife unbelegt |
| Keine Selbstbedienungs-Kontolöschung, kein Web-Push (APNs serverseitig gebaut, aber nie gegen Apple ausgeführt: Schlüssel, Gerät und Apple-Client fehlen), Listen teils unpaginiert, keine Bindungs-Widerrufs-API, Repository-Plätze widerrufener Geräte nicht administrativ freigebbar | Funktionslücken |
| Steuerzentrale: Build-Galerie aus `builds[]` fehlt, Aggregat lädt alle offenen Aufgaben (kein SQL-Voraggregat) | Komfort/Skalierung |
| Apple: Live-Läufe gegen aktuelles Backend, Verarbeitung der TestFlight-Builds in App Store Connect, Runner-Kopplung gegen echten Server | Apple-Pfad nicht Ende-zu-Ende belegt |

### Nächste Schritte

| Nr. | Schritt | Voraussetzung |
| --- | --- | --- |
| 1 | Docker-Platz schaffen, dann MariaDB-Volllauf (`scripts/test-mariadb.sh`) und `scripts/onboarding-e2e.sh` im Modus `compose` | Docker-VM mit freiem Platz |
| 2 | Playwright-Suite in Chromium gegen frischen Stack, danach `--project=firefox` und `--project=webkit` einzeln | wie 1, `npx playwright install firefox webkit` |
| 3 | Plugin in einer echten Claude-Code-Sitzung testen (Installation aus Marketplace, OAuth, Hooks, `setup_project`) und Verhalten beim Account-Wechsel prüfen; Anleitung anpassen | Nutzerkonto, erreichbarer Server |
| 4 | TestFlight-Build prüfen bzw. neu bauen und an interne Tester verteilen; Passkey-Nachweis im Apple-Status festhalten | App Store Connect |
| 5 | `deploy/swarm/update.sh` auf dem Server ausführen, Rollout prüfen (`/`, Discovery, `/health/ready` mit `maintenance`), danach Clients neu verbinden (OAuth-Issuer) | Serverzugang |
| 6 | Empfehlung: Widgets und App Intents (Heute, Schnellerfassung, Fragen beantworten) für die Apple-Apps planen | Produktentscheidung |
| 7 | Backend-Lücken: Bindungen widerrufen, Selbstbedienungs-Kontolöschung, Build-Galerie | Priorisierung |
| 8 | Push scharf schalten: Schlüssel anlegen und `docs/PUSH-EINRICHTUNG.md` befolgen, Apple-Client anbinden (Registrierung, Entitlement, Deep-Links, Einstellungen), erster echter Versand mit `todo-app push-test` | Nutzer: APNs-Schlüssel; Client-Agent |

---

## Checkpoint 31.10.2026 (Berechtigungen auffindbar und verständlich)

Anlass: Nutzerfrage "Es gibt aktuell ein Berechtigungssystem?? Warum sehe ich das in der PWA nicht?". **Befund:** Backend (ADR 0005) und `SharingPanel`/`TeamsView`/`PersonPicker` existierten, waren aber kaum auffindbar: nur ein schmaler Textknopf "Teilen" in der Kopfleiste (mobil nur Symbol), "Teams" versteckt unter "Mehr", fremde Projekte sahen aus wie eigene, fehlende Rechte erzeugten Fehler statt Erklärung, Fenster mit Roh-IDs ohne Rollenerklärung, im Konto keine Übersicht. Der Modus Klassisch/Management war nicht die Ursache (er ändert nur die Darstellung). Erklärung des Modells, Lücken und Vorschläge: [BERECHTIGUNGEN.md](BERECHTIGUNGEN.md).

- Backend (klein, additiv, Vertrag `contracts/openapi.yaml`/`sharing.yaml`): Projekte in Liste und Detail tragen `role`, `isOwner`, `ownerType`, `ownerID`, `ownerName`; Grants tragen `principalName`; `DELETE /v1/teams/{id}/members/{userID}` darf jedes Mitglied für sich selbst (Team verlassen, Einladung ablehnen; Gründung bleibt 409). Test `SharingTests.testProjectListShowsRoleAndOwnerAndMembersMayWithdrawThemselves`.
- PWA: Projektkopf mit Schaltfläche "Teilen" (Avatar-Stapel, Zahl der Beteiligten) und Chip "Du: <Rolle>" in beiden Modi (`ShareButton`, `RoleChip`, `app/Avatar`); Teilen-Fenster neu (`SharingPanel`): Eigentümer, Personen/Teams mit Rolle ändern, Entfernen mit Bestätigung, Hinzufügen per PersonPicker mit Rollenerklärung, "geerbt von <Elternprojekt>" (nicht änderbar, Link), Vererbung, "Wer kann was sehen?" (wirksame Rolle je Person mit Quelle), Eigentümerwechsel (`PUT /projects/{id}/owner`). Fehlende Rechte: Hinweisband und deaktivierte Eingaben/Aktionen mit Tooltip "Dafür brauchst du die Rolle …" in Liste, Board und Projektmenü. Seitenleiste: Eintrag "Teams" mit Zähler offener Einladungen, Abschnitt "Mit mir geteilt" (Symbol + Eigentümername). Teams: Einladung ablehnen, Team verlassen, Entfernen mit Bestätigung, Projekte des Teams, Erklärung der eigenen Teamrolle. Konto mit Reitern "Konto und Sicherheit", "Berechtigungen & Zugriff" (`AccessOverview`, `/konto/berechtigungen`), "Verwaltung" (Recovery-Code, Konto-ID; nur Administration). Reine Regeln in `web/src/lib/access.ts` und `accessOverview.ts`.
- Bewusst nicht gebaut (siehe BERECHTIGUNGEN.md, Abschnitt Lücken): Nutzerliste, Sperren, Löschen, Export, Zuweisungen, feinere Rollen. Backend-Grenzen, die die UI offen zeigt: Freigaben sind nur mit "Verwalten" lesbar (Übersicht "Von mir geteilt" und Teamprojekte zeigen nur verwaltete Projekte); Aufgaben löschen verlangt Eigentum; Agentenstart nur Eigentümer.
- Prüfung (Basis `3681c03`): vitest 199 grün (neu `tests/access.test.ts`: Rollen, Aktionen, Vererbungskette, wirksame Sichtbarkeit), svelte-check 0 Fehler, `npm run build`, `swift test --filter SharingTests` grün. Playwright Chromium gegen natives SQLite-Backend (je Spec frische DB): neu `e2e/permissions.spec.ts` 8/8 (zwei Konten: Teilen mit Lesen, "Mit mir geteilt", deaktivierte Aktionen mit Erklärung, Unterprojekt erbt, Rolle Bearbeiten erlaubt Aufgabe, Übersicht, Entfernen, Teameinladung annehmen/ablehnen/verlassen), for-you 2/2, icons 3/3, live-refresh 1/1, menus-and-modes 11/11, passkey-flow 20/20 (Freigabe-Schritte und Mehr-Menü angepasst). Screenshots: `docs-site/screenshots/freigaben*`, `geteilt-mit-mir*`, `teams*`, `berechtigungen*` (hell, dunkel, mobil), eingebunden auf der Screenshots-Seite; docs-site-Build ohne Warnungen.
- Nicht geprüft: Firefox/WebKit, Apple-Clients (zeigen Rolle/Eigentümer noch nicht), MariaDB-Lauf der neuen Tests, Gäste mit sehr vielen Projekten (Grant-Abfragen je Projekt, Obergrenze 40 in `accessOverview.ts`), Rechte bei Teameigentum mit mehreren Administratoren im Browser.
- Hinweis zur parallelen Arbeit: Der Konto-/Einstellungsbereich wird gleichzeitig von einem anderen Strang zu `/einstellungen` umgebaut (Einstellungs-Hub). `AccessOverview` ist dafür als eigenständige Seite gebaut (Prop `onnav`); die Reiter in `AccountView.svelte` und der Pfad `/konto/berechtigungen` sind der Zwischenstand und gehen im Hub auf. Danach `web/screenshots/capture.mjs` und `e2e/permissions.spec.ts` auf die neuen Pfade/Testids anpassen.
- Nächster Schritt: Backend-Vorschläge aus BERECHTIGUNGEN.md entscheiden (`GET /v1/me/access`, Teamprojekte, Zuweisungen); Apple-Clients um Rolle und Eigentümer erweitern.

## Checkpoint 31.10.2026 (PWA: Einstellungs-Hub, Hilfe, Benutzer- und Hilfemenü, Verwaltung)

**Ziel (Nutzerwunsch):** PWA stärker an der Zeiterfassungs-PWA ausrichten, besonders Hilfemenü und Verwaltungseinstellungen. **Gebaut (`web/`):** Einstellungs-Hub `/einstellungen/<bereich>` (`settingsNav.ts`, `SettingsView.svelte`, Seiten unter `components/settings/`) mit Gruppen Profil, Sicherheit (Passkeys, Wiederherstellung, Sitzungen), Darstellung, Benachrichtigungen & E-Mail, Berechtigungen & Zugriff, Verbundene Apps & Agenten (OAuth-Verbindungen, Runner, Claude Code verbinden), Daten & Datenschutz (ehrlicher Platzhalter), Verwaltung (nur Admins: Konten mit Recovery-Code, Einladungen erzeugen, Mail, Push, Speicher, System). Landing mit Beschreibungszeile je Eintrag, Suche, mobil Liste, dann Detail. Alte Pfade `/konto[/<bereich>]` werden beim Start zu `/einstellungen/...` umgeschrieben (`/konto/verwaltung` zu `verwaltung-konten`). `AccountView.svelte` ist nicht mehr eingebunden (Inhalte auf die Seiten verteilt; Datei noch nicht gelöscht, weil die parallelen Agenten sie zuletzt bearbeitet haben; kann entfernt werden). Benutzermenü (Avatar oben rechts: Einstellungen, Berechtigungen, Verwaltung nur Admin, Darstellung hell/dunkel/System, Hilfe, Abmelden) und Hilfemenü (Erste Schritte, Tastaturkürzel, Claude Code verbinden, Agentenhandbuch, Über Todolino, Links zu Dokumentation und GitHub-Issues), beide mit der vorhandenen `Popover`-Positionierung. Hilfebereich `/hilfe/<seite>`; Seite „Claude Code verbinden“ mit kopierfertigen Befehlen (Origin aus `window.location`, `/mcp`) und Verbindungsprüfung gegen `/.well-known/oauth-protected-resource/mcp` und `/v1/capabilities` (erfüllt den Board-Eintrag „PWA-Seite Claude Code verbinden“); Agentenhandbuch aus `GET /v1/manual` (eigener kleiner Markdown-Renderer ohne HTML); `?` öffnet die Kürzel-Übersicht. Seitenleiste: Konto-Popover und Hilfe-Dialog entfallen, Eintrag „Konto“ heißt „Einstellungen“.
**Backend-Lücken (nicht gebaut, siehe [VERWALTUNG.md](VERWALTUNG.md)):** Kontenliste/Sperren/Löschen, Einladungsliste/Zurückziehen, Mail-/APNs-Konfiguration in der Oberfläche, Speicherverbrauch, Datenexport und Konto löschen, Server-Version im Health-Dokument, Änderungsprotokoll, Profil bearbeiten. Die PWA zeigt dort „Backend noch nicht vorhanden“.
**Geprüft:** vitest 212+ grün (neu `tests/settings.test.ts`: Navigation, Beschreibungen, Admin-Sichtbarkeit, Suche, Redirect-Mapping, Hilfe, Befehle und Verbindungsprüfung mit Mock-Fetch, Markdown), `npm run check` 0 Fehler, `npm run build`. Playwright Chromium gegen natives SQLite-Backend (`swift build --scratch-path`, `WEB_ROOT=web/build`, `OAUTH_ISSUER` = Origin, je Spec frische Datenbank, danach beendet): neue `e2e/settings-hub.spec.ts` 11/11 (Hub, Gruppen, Beschreibungen, Suche, Redirects alter Pfade, Theme im Benutzermenü, Hilfemenü, `?`-Overlay, Claude-Code-Seite mit korrekter Origin und `/mcp` und grüner Prüfung, Handbuch, Über, Verwaltung mit Einladung, Nicht-Admin ohne Verwaltung auch per URL, mobil 390 px Liste/Detail ohne Überlauf, Menüs im Viewport), `passkey-flow` 20/20, `menus-and-modes` 11/11 (Menü-Test auf Kopfzeilenmenüs angepasst, auch 320 px und 200 % Schrift), `for-you` 2/2, `permissions` 8/8. Specs `mail`/`permissions`/`passkey-flow` von den parallelen Agenten auf die neuen Pfade angepasst (`/einstellungen/email|benachrichtigungen|verwaltung-konten`, `settings-link-*`). Screenshots (`docs-site/screenshots`: einstellungen, benutzermenue(-dunkel), hilfemenue(-mobil), hilfe, claude-code-verbinden(-dunkel|-mobil), einstellungen-mobil, verwaltung) auf der Screenshots-Seite eingebunden; docs-site-Build ohne Warnungen. **Nicht geprüft:** Firefox/WebKit, `mail.spec` (braucht Mail-Testserver), echter Claude-Code-Verbindungsaufbau, Zwischenablage-Knopf in Safari.
**Nächster Schritt:** Backend-Lücken nach Priorität in VERWALTUNG.md (Datenexport/Konto löschen, Einladungsliste, Kontenliste); Profil bearbeiten; G-Kürzel falls gewünscht.

## Checkpoint 31.10.2026 (PWA: Live-Refresh-Client, Login-Rücksprung)

- Zentraler Dienst `web/src/lib/liveRefresh.ts` (`createLiveRefresh`, Singleton `liveRefresh`): `GET /v1/capabilities` -> `liveRefresh`; vorhanden: Baseline `GET /v1/sync/head`, Long-Poll `GET /v1/sync/wait?since&timeout=25` (Client-Timeout 35 s), `changed:true` -> Abonnenten, höchstens ein Refresh-Lauf je Sekunde (gebündelt); `changed:false` sofort erneut (Spinschutz 1 s bei Antwort < 100 ms); `retryAfter` beachtet; Fehler: Backoff 1/2/4/8..30 s mit Jitter, dazwischen alle 5 s `head` mit If-None-Match; 429 wartet Retry-After; 401 beendet die Schleife und meldet ab (`auth.user = null`); 404 oder fehlendes Feld -> reines 5-s-Polling bei sichtbarer Seite. Nur bei sichtbarem Tab, beim Wiedereinblenden sofort `head`. Ein wartender Tab je Browser per Web Locks (`todolino-live-leader`), andere Tabs bekommen Hinweise per BroadcastChannel; ohne Web Locks wartet jeder Tab selbst. Start/Stopp in `Workspace.svelte` (Logout beendet sauber).
- Abonnenten (`subscribe`/`startLiveRefresh`): Workspace (`workspace.refreshLive()`: Projekte, Aufgaben, Teams, Zähler, Prefs, ersetzt nur bei Änderung), Projektseite (Liste/Board), CommandCenter (ersetzt den 30-s-Timer), Agenten-Seite, Aufgabenkommentare/-aktivität, Projektkommentare, Feed-Aktivität, Kriterien, Anhänge, Labels. Kein Eingriff bei Drag, offenem Menü/Dialog (zurückgestellt, Wiederholung je Sekunde); `guardEditing`-Abonnenten warten zusätzlich bei fokussiertem Textfeld mit Inhalt. Veraltete Antworten (lokale Änderung während des Abrufs) werden verworfen. Effekte, die an `project.id` hingen, nutzen jetzt einen primitiven Schlüssel (sonst setzte jeder Ersatz des Projektobjekts offene Details zurück).
- Login-Rücksprung: `?redirect=<pfad>` auf der Login-Seite, nur gleiche Origin (`loginRedirectTarget` über `safeRedirect`); ohne Parameter bleibt die URL, daher öffnet sich nach Login dieselbe Ansicht.
- E2E-Fix: Test "activity page" wartete auf `/v1/feed`, die Seite nutzt `/v1/activity` (nicht der neue Feed "Für dich"); zusätzlich Klick auf "Weitere laden" mit kurzem Timeout (Observer kann die Schaltfläche vorher entfernen).
- Prüfung: vitest 176 grün (neu `tests/liveRefresh.test.ts`: Schleife, Backoff, 401/404/429, Bündelung, Sichtbarkeit, Leader, Drag/Menü), svelte-check 0 Fehler, build grün. Playwright Chromium gegen natives SQLite-Backend: neue `e2e/live-refresh.spec.ts` (zwei Kontexte, Aufgabe in B nach ca. 1,3 s, Kommentar im offenen Detail in B < 6 s, kein Reload) grün; `passkey-flow.spec.ts` 19/20 grün inklusive "activity page". Offen: "sync freshness ..." scheitert, weil `PUT /v1/projects/:id/sync` für ein Projekt ohne Repository-Bindung jetzt `400 repository_required` liefert (Backend-Verhalten, Test muss zuerst binden oder die Erwartung anpassen).
- Nicht geprüft: Firefox/WebKit, Web-Locks-Leader im echten Browser mit mehreren Tabs (nur Fake-Locks im Unit-Test), Betrieb hinter Zoraxy/MariaDB, Zähler bei 8 Tabs je Konto, Touch-Geräte.

## Checkpoint 31.10.2026 (PWA: Menüs im Viewport, Projektansicht, Schnell-Hinzufügen, URL-Pfade)

- Menüs: `Popover.svelte` platziert über `lib/floating.ts` (Flip/Shift, Rand 8 px, max-height mit Scroll, max-width), rendert unter `<body>`, Fokusfalle, Escape gibt Fokus zurück, reagiert auf Resize/Scroll/visualViewport. Playwright (`e2e/menus-and-modes.spec.ts`): alle Menüs (Anzeige, Mehr, Konto, Benachrichtigungen, Projektmenü, Karten) bei 320x568, 390x844, Querformat, 150/200 % Schrift; alter Code scheitert bei 200 % Schrift.
- Projektansicht je Konto und Projekt: `mode` (`classic|management`) in `/v1/me/project-prefs` (additive Migration `AddProjectUserStateMode`, NULL = abgeleitet). Standard: management, wenn Agent-Brief mit Text, Runner-/Repository-Bindung oder offene Agentenfrage, sonst classic; Antwort enthält `modeSource` (`user|default`); `?includeDefaults=true` liefert alle sichtbaren Projekte. Apple-Client: Feld `mode`/`modeSource` ergänzen (Wiring folgt separat). PWA: Umschalter im Menü "Anzeige", optional auf Unterprojekte anwenden (bis 12); classic blendet Überblick-Tab, Meilensteine, Abhängigkeiten, Kriterien, Aktivität aus; konto-weiter Überblick zeigt nur management-Projekte. Server ohne Feld = management.
- Schnell-Hinzufügen: `lib/quickAdd.ts` (Port des Apple-`QuickAddParser`, gleiche Beispiele, plus Umlaute, `/Abschnitt`), `quickAddCreate.ts`; Taste Q/Plus, Chips live, Enter speichert und lässt das Feld offen, Tab = Unteraufgabe, Fehler behalten den Text, Bottom-Sheet mobil; Inline-Hinzufügen in Liste und Board-Spalte nutzt denselben Parser; in Heute ohne Datum = heute.
- URL-Pfade: `lib/routing.ts` (`/heute`, `/eingang`, `/projekt/<id>/<liste|board|ueberblick|kommentare>?task=<id>`, `/konto/<bereich>`, `/labels/<id>`, `/filter/<id>` …), catch-all-Route, pushState/replaceState, Titel je Ansicht, freundliche 404. Backend-SPA-Fallback verifiziert (nicht reservierte Pfade 200 HTML, `/v1`, `/docs` JSON 404). Login-Rücksprung per `?redirect=` verdrahtet (siehe Live-Refresh-Checkpoint).
- Prüfung: vitest 156 grün, svelte-check 0 Fehler, build grün, Swift ProjectStateTests grün; Playwright Chromium gegen natives SQLite-Backend (WEB_ROOT=web/build): menus-and-modes 11/11, passkey-flow ohne Anhangstest alle grün außer "activity page" (bereits vorher defekt: wartet auf `/v1/feed`, API heißt `/v1/activity`) und gelegentlich flakigem "Heute→Anstehend". Nicht geprüft: Firefox/WebKit, Touch-Geräte, Service-Worker-Offline mit tiefen Pfaden, `?task=`-Deep-Link im E2E.

## MariaDB-Gesamtlauf und Upgrade-Test 2.11.2026 (nach WidenServerSettingsValue)

**Gesamtlauf:** `TODO_TEST_MARIADB=1 swift test --no-parallel` gegen todo-dev-db-1 (Port 23306), eigene DB `todo_test_final2` (danach gedroppt), main bf02f8b: **306 Tests, 2 übersprungen (S3Mock; SQLite-Fixture), 0 Fehlschläge** (vorher 281 mit 1 Fehlschlag). Enthalten: account_lock, outbound-Schutz, Snapshot, update_project, wait_for_events. Log-Rauschen "cleanup scheduler: Table sync_mutations doesn't exist" ist ein Testartefakt (App ohne Migration). Nicht geprüft: S3-Test.
**Upgrade-Pfad:** Eigene DB `todo_test_upg` (gedroppt), mit altem Stand d1d0fda per Wegwerf-Seed-Test befüllt (3 Konten, 3 Projekte inkl. Unterprojekt, 6 Aufgaben, 2 Freigaben, 1 Team, 1 Kommentar, Unteraufgaben-Links: 1 gültig, 1 projektübergreifend), danach mit dem aktuellen `App migrate --yes` migriert. Prepare lief fehlerfrei für AddOAuthClientCreatedAt, ClearCrossProjectSubtaskLinks, WidenServerSettingsValue, AddLiveEventTask, AddAccountLock; zweiter Lauf "No new migrations". Datenbestand unverändert (Zeilenzahlen Konten/Projekte/Aufgaben/Kommentare/Freigaben/Teams/Sitzungen gleich, Hash über id/title/version der Aufgaben gleich); der projektübergreifende Unterlink wurde gelöscht (2 auf 1), der gültige blieb. Spalten geprüft: `server_settings.value` TEXT, `live_events.task_id` varbinary(16), `oauth_clients.created_at` datetime(6), `users.disabled_at/disabled_by/anonymized_at`. Dev-DB `todo` unberührt. Nicht geprüft: Start von `serve` auf der migrierten DB mit echten Sitzungen, Altdatenbank aus Produktion.

## Checkpoint 11.11.2026 (MariaDB-Lauf main@1533040)

Volllauf `scripts/test-mariadb.sh` gegen todo-dev-db-1 auf main 1533040: **465 Tests, 2 übersprungen (S3Mock, SQLite-Fixture), 0 Fehler**, Exit 0. Achtung: der Lauf ging versehentlich gegen die vorhandene DB `todo_test` statt `todo_test_mdbfull2` (TODO_TEST_DB fehlte; Lauf ließ sich nicht abbrechen), `todo_test` blieb bestehen. **Migrationen** `AddProjectRepositoryBindings` und `AddSignOfLifeIndexes` auf frischer DB `todo_mig_check` (danach gedroppt), Vorzustand durch Entfernen von Tabelle/Indizes/Migrationszeilen nachgestellt, 3 Altbindungen in 2 Konten plus ein Projekt ohne Bindung: vorwärts OK (3 Zeilen, id = Projekt-ID, alle Felder gleich bis auf Zeitstempel, kein Datensatz für das Projekt ohne Bindung, beide Indizes da); wiederholt mit entfernten Migrationszeilen und einer gelöschten Zielzeile: kein Fehler, fehlende Zeile ergänzt, keine Duplikate; Revert: neue Tabelle und beide Indizes weg, `project_bindings` unverändert (MD5), vorhandener `perf_comments_task` bleibt; erneut vorwärts OK. **Befund:** `AddProjectRepositoryBindings` kopiert `created_at`/`updated_at` nicht (Fluent überschreibt `@Timestamp` beim `create` mit jetzt; ProjectSyncModels.swift:141-147), die Historie der Bindungen geht verloren. Vorschlag: per `INSERT ... SELECT` (raw SQL) kopieren oder Zeitstempel nach dem Create per Update-Query setzen. Nicht geprüft: Altdatenbank mit Produktivdaten, SQLite-Pfad der Migration, S3-Test.

## Volle MariaDB-Suite 2.11.2026

Volllauf gegen todo-dev-db-1 (Port 23306), eigene DB `todo_test_final1` (danach gedroppt), Basis main bc5b7c6, ohne compose-Aufruf (Skriptinhalt manuell: DB anlegen, `TODO_TEST_MARIADB=1 swift test --no-parallel`). **281 Tests, 2 übersprungen (S3Mock; SQLite-Fixture), 1 Fehlschlag**: `ServerSettingsTests.testHotReloadReachesAnotherInstanceWithoutRestart`. Ursache MariaDB-spezifisch: `server_settings.value` wurde mit `.sql(.text)` angelegt, das auf MariaDB VARCHAR(255) ergibt; ein APNs-Schlüssel (PEM) scheiterte mit "Data too long" (HTTP 500), Folgefehler 422/409. **Fix:** Migration `WidenServerSettingsValue` (Agents/AgentMigration.swift, registriert in Configure.swift nach `configureServerSettings`) setzt die Spalte auf TEXT; nur MariaDB, SQLite unberührt. ServerSettingsTests danach 16/16 auf MariaDB grün (Migration lief dabei inkrementell auf der bereits migrierten DB). Migrationsprobe: frische DB `migrate --yes` erfolgreich, zweiter Lauf "No new migrations". Nicht geprüft: Migration auf einer echten Altdatenbank mit Nutzdaten (Dev-DB `todo` nicht angefasst), S3-Test, vollständiger zweiter Gesamtlauf nach dem Fix. Hinweis: weitere `.sql(.text)`-Spalten in Agents sind durch `WidenLongTextColumns` abgedeckt; `build_artifacts.label` bleibt bewusst VARCHAR(255).

## Volle MariaDB-Suite 31.10.2026

`scripts/test-mariadb.sh` gegen todo-dev-db-1 (Port 23306), eigene DB `todo_test_full1` (danach gedroppt), main bei cb5ead7 plus uncommittete Arbeitskopie: 199 Tests, 2 übersprungen (S3Mock ohne S3_ENDPOINT; SQLite-Fixture-Test), 0 Fehler. Grün: SyncRetentionTests, SyncPlanningLabelTests, ProjectSyncTests, CommandCenterTests, WebRootTests, OAuthIssuerTests, PushTests, ProjectStateTests (Modus). Keine MariaDB-spezifischen Bugs gefunden. Log-Rauschen: "cleanup scheduler: Table sync_mutations doesn't exist" gegen eine Test-App ohne Migration (kein Testfehler). Nicht eigens geprüft: S3-Test, Playwright.

## Recherche 31.10.2026 (Push an laufende Claude-Code-Sitzung)

Ergebnis in `docs/PUSH-AN-CLAUDE-CODE.md`: Remote-HTTP-MCP kann nach heutigem Beleg nicht allein wecken; Channels (stdio, Research Preview) und Monitor/asyncRewake/Stop-Hook sind die belegten Wege. Empfehlung: zuerst MCP-Tool `wait_for_events` (auf LiveHub), dann Stop-Hook-Warten, dann Spike Wecker-Token/Monitor/Channel; Resource-Subscriptions nicht bauen. Noch nichts implementiert.

## Checkpoint 31.10.2026 (Feed "Für dich", Etappe 3 PWA)

**Gebaut (`web/`):** Ansicht `ForYouView.svelte` (Abschnitt "Braucht dich" mit Aktionen aus `/v1/feed`, darunter Beiträge mit Bildvorschau/Vollbild, Fortschrittsbalken, Endlos-Nachladen per Cursor, Live-Refresh-Abo ohne Eingabe zu stören), `forYou.ts` (Typen, `actionRequest`, `appendPosts`), Pfad `/fuer-dich`, **`/` ist jetzt die Startansicht Für dich** (vorher Heute), Seitenleiste erster Eintrag (Zähler = Aufmerksamkeit), mobile Tab-Leiste erster Tab (5 Tabs). **Geprüft:** vitest 183 grün (`forYou.test.ts`, Routing), svelte-check 0 Fehler, Playwright `e2e/for-you.spec.ts` (Chromium, 2 Tests: leer, Karte mit Optionen beantworten, Beitrag, Navigation zur Aufgabe, mobiler erster Tab) gegen natives SQLite-Backend. **Nicht geprüft:** Firefox/WebKit (übrige Playwright-Specs nach der Startseitenänderung: siehe nächster Checkpoint, grün). **Offen:** Klassisch-Modus je Projekt wird noch nicht an `?mode=classic` gebunden (kontoweiter Feed zeigt alles).

## Checkpoint 31.10.2026 (E2E-Durchlauf nach Startseite "Für dich", neue Screenshots)

**Geprüft:** alle Playwright-Specs (Chromium) gegen natives SQLite-Backend (`swift build --scratch-path`, `migrate --yes`, `serve`, `WEB_ROOT=web/build`, Port 25873, `RP_ORIGIN=http://localhost:25873`, Bootstrap-Token `dev-bootstrap-only`). Jede Spec-Datei braucht eine frische Datenbank (der Bootstrap-Code gilt nur einmal; ein gemeinsamer Lauf lässt alle Specs nach `for-you` an der Registrierung scheitern), daher je Datei neue SQLite-Datei und Backend-Neustart: for-you 2/2, icons 3/3, live-refresh 1/1, menus-and-modes 11/11, passkey-flow 20/20 = 37/37 grün, keine Flakes beobachtet. **Einziger Bruch durch die Startseite:** `menus-and-modes` "url routing" erwartete nach `goto('/')` den Pfad `/heute`; jetzt `/fuer-dich` (Test angepasst, Produkt unverändert). passkey-flow (Zähler, Seitenleiste, mobile Tab-Leiste mit 5 Tabs) blieb unverändert grün. `npm run check` 0 Fehler, `npm run build`, vitest 183 grün.
**Screenshots:** `web/screenshots/capture.mjs` repariert (Kriterien gibt es nur im Modus Projektmanagement: Prefs-Mock wie in passkey-flow) und erweitert um Demo-Rückfragen/Fortschritt sowie `fuer-dich`, `fuer-dich-dunkel`, `fuer-dich-mobil`, `projekt-klassisch`, `projekt-management`, `menue-mobil` in `docs-site/screenshots/`, eingebunden in `docs-site/build.mjs` (Screenshots-Seite, Abschnitte "Für dich" und "Klassisch und Projektmanagement"); docs-site-Build ohne Warnungen. Die übrigen bestehenden Bilder wurden nicht neu erzeugt (Lauf in Scratch-Ordner, nur neue Dateien übernommen). Nicht geprüft: Firefox/WebKit, MariaDB-Backend für Playwright.

## Checkpoint 31.10.2026 (Feed "Für dich", ADR 0023, Etappe 1 Backend)

**Gebaut (`Sources/TodoKit/Feed/`):** `GET /v1/feed?cursor&limit&projectID&mode=all|classic|management` mit `needsYou` (max. 10, Aktionen auf bestehenden Endpunkten) und `posts` (Fortschritt, Build-Screenshots mit previewURL, Erledigt, Review, beantwortete Frage, Kommentar, Agentenlauf), exakter (createdAt,id)-Cursor, `capabilities.feed`. Vertrag `contracts/feed.yaml`, keine Migration. **Geprüft:** `FeedTests` (SQLite, 5 Tests: Auth/Parameter, Fremdes/Bilder, Reihenfolge/Cap/Aktionen, Cursor ohne Verlust bei gleichen Zeitstempeln, Filter/Klassisch), volle Suite 0 Fehler. **Ungeprüft:** MariaDB. **Nächster Schritt:** Etappe 2 Apple (erster Tab), Etappe 3 PWA nach Push des PWA-Agenten (web/ hat fremde uncommittete Änderungen).

## Checkpoint 31.10.2026 (Live-Refresh, ADR 0022)

**Gebaut (`Sources/TodoKit/Live/`):** `GET /v1/sync/head` (cursor+token, ETag/304), `GET /v1/sync/wait` (Long-Poll, 429-Limits, Sitzungswiderruf -> 401, Shutdown `retryAfter`), `live_events` (Insert-only Hinweislog, Middleware auf Kommentare/Fragen/Reviews/Fortschritt/Anhänge/Agenten u. a.), `LiveHub` je Replika, `capabilities.liveRefresh`. Vertrag `contracts/live-refresh.yaml`, Betrieb BETRIEB.md. **Geprüft:** `LiveRefreshTests` (SQLite, 6 Tests: Auth/304/Capability, Token steigt bei Task/Planung/Kommentar/Frage/Fortschritt/Review, Timeout, Wake über zweite App-Instanz, Limit, Widerruf, Deaktivierung), volle Suite grün. **Ungeprüft:** MariaDB, Zoraxy/Mesh real, Last. **Nächster Schritt:** PWA/Apple-Clients binden `wait` an (Anleitung im Bericht/ADR 0022), Rollout mit `migrate`.

## Checkpoint 31.10.2026 (APNs-Push, ADR 0021)

**Ziel:** serverseitige Push-Zustellung für iOS/macOS (kein Web-Push); der Nutzer richtet die Apple-Schlüssel selbst ein.

**Gebaut (Hauptrepository, `Sources/TodoKit/Push/`):** Tabellen `push_devices`, `push_prefs`, `push_outbox` (Migration `CreatePushSchema`, additiv); REST `POST/GET /v1/push/devices`, `DELETE /v1/push/devices/{id}`, `GET/POST/PUT /v1/me/push-prefs` (`contracts/push.yaml`); `APNsSender` mit ES256-JWT (50 min Cache), HTTP/2 über den Vapor-Client, Transport als Protokoll; `PushWorker` (Lease `push-worker` in `maintenance_leases`, nur bei `serve` und nur mit `APNS_ENABLED=true`) sammelt Erinnerungen, offene Fragen, ausstehende Reviews und (optional) Kommentare, dedupliziert über `(user_id, dedupe_key)` und sendet mit Wiederholung; Rechte beim Erzeugen und beim Senden; `App push-test <konto-id> --yes`; `/health/ready` mit `push {enabled, environment}`. Deploy: `stack.push.yaml` (nur bei `APNS_ENABLED=true`), `swarm-deploy.sh`, `setup.sh` (Schritt „Push aktivieren?“, legt Secret aus `.p8`-Pfad an), `stack.env.example`, Dev-Compose aus, Workflow `deploy-branch.yml` kopiert die neue Overlay-Datei. Doku: `docs/PUSH-EINRICHTUNG.md`, ADR 0021, BETRIEB.md.

**Entscheidungen (begründet in ADR 0021):** Inhalte standardmäßig generisch (`showContent` aus; Titel/Prompt sind sensibel), `mutable-content` für eine App-seitige Anreicherung; Auslöser per Worker-Scan statt Hooks in Fachtransaktionen; Erinnerungen nur an den Aufgabenbesitzer; Fragen an alle mit Recht `comment`, Reviews an den Reviewer bzw. alle mit `edit`; Zuweisungen ohne Auslöser (Modell kennt keine); keine Ruhezeiten; `APNS_ENABLED` ohne Schlüssel ist ein Startfehler; Konfigurationsfehler (`InvalidProviderToken` u. a.) widerrufen keine Geräte.

**Geprüft:** siehe Tabelle „Was real geprüft ist“ (SQLite). **Nicht geprüft:** echter Versand an Apple, HTTP/2-Aushandlung des Clients, MariaDB-Lauf von `PushTests` (Docker-VM voll), `setup.sh` ohne Trockenlauf, `push-test` als CLI (nur der Sendepfad ist über den Sender getestet).

**Offen / nächste Schritte:** Nutzer legt APNs-Schlüssel an (Anleitung); Apple-Client (Registrierung bei jedem Start, Entitlement `aps-environment`, Berechtigungsabfrage, Deep-Links aus `kind/taskID/projectID/subjectID`, Einstellungs-UI für `/v1/me/push-prefs`, optional Notification Service Extension); danach Web-Push, Zuweisungen (sobald das Modell sie kennt), Index/Zeitfeld für sehr viele Erinnerungen.

---

## Historische Checkpoints (chronologisch, unverändert)

Stand 25.10.2026 – Etappe 0 teilweise erledigt.

## Tatsächlich vorhanden (Hauptrepository, unversioniert, noch keine Commits)
- `Package.swift`, `Sources/App`, `Sources/TodoKit`, `Tests/TodoKitTests`: Vapor-Grundgerüst mit `/health/live` und `/health/ready`.
- `compose.yaml` mit MariaDB 12.3 und Adobe S3Mock 5.2.3; Profil `app` für das Backend. `.env.example` mit Platzhaltern. Ports bewusst 23306 (DB), 29090 (S3), 28080 (Backend), weil Timetrack 13306 belegt.
- `Dockerfile` (Linux, Swift 6.2, statisch gelinkt).
- ADR 0001 (Stack), 0002 (Dateispeicher), 0003 (Referenzen); Entscheidungen 12–14 in ENTSCHEIDUNGEN.md.

- `contracts/openapi.yaml` (nur Health). `web/`: SvelteKit 3 (adapter-static, SPA-Fallback), Tailwind, shadcn-svelte (Button), Manifest; Dev-Proxy `/health` nach Backend.

- Apple-Repository (`../Xcode/todo`, eigener Status dort): `TodoCore` (Swift Package, `APIClient.ready()`), `project.yml` (XcodeGen) mit Targets iOS, macOS, watchOS und Minimal-App; Platzhalter-Bundle-IDs `example.todo.*`.

## Geprüft
- Apple: Targets iOS (Simulator), macOS und watchOS (Simulator) bauen mit `CODE_SIGNING_ALLOWED=NO`; `TodoCore`-Test grün über `xcodebuild test`. `swift test` im Package scheitert am Codesigning von `.xctest` in dieser Umgebung (nicht weiter untersucht). Laufzeit gegen das Backend auf Gerät/Simulator nicht geprüft.
- Runner-Machbarkeit: siehe ADR 0004 (Start, Dateizugriff, Fortsetzung belegt).
- PWA: `npm run check` und `npm run build` grün; Vite-Dev-Server erreicht über Proxy das Backend im Linux-Container (`/health/ready` 200). Browser-/E2E-Test steht aus.
- `swift build` und `swift test` (1 Test, SQLite) grün.
- Backend gegen laufende MariaDB gestartet: `/health/live` und `/health/ready` antworten 200.
- S3Mock: PUT und GET eines Objekts im Bucket funktionieren.
- `docker compose build backend` baut das Linux-Image. Der Container wurde noch nicht gestartet.

## Noch nicht geprüft oder offen
- Kein Apple-Projekt, kein Runner-Machbarkeitstest, keine Migrationen, kein Passkey.
- Kein Mehrreplikatest. Keine Geräteprüfung.
- Prod-Speicher (echtes S3) nicht gewählt.

## Nächster Schritt
Siehe ARBEITSPLAN.md: PWA-Grundgerüst, `contracts/openapi.yaml`, Apple-Grundgerüst, Runner-Machbarkeit; danach Etappe 1.

## Hinweise zur PWA-Werkzeugkette
- `shadcn-svelte init` ist ohne TTY nicht nutzbar (fragt Preset) und `svelte-kit` 3 erzeugt kein `tsconfig` für die CLI (`$app/tsconfig`). Workaround: `components.json` von Hand, `add` mit temporär vereinfachter `tsconfig.json`; `src/lib/utils.ts` (cn) von Hand. Neue Komponenten ebenso hinzufügen und Importe auf `.../index.js` setzen.
- pnpm nicht installiert; es wird npm verwendet.

## Checkpoint Etappe 1 (Backend, 25.10.2026)
Implementiert in `Sources/TodoKit`: Modelle/Migration (`users`, `passkey_credentials`, `auth_challenges`, `sessions`, `invitations`, `projects`, `tasks`), Passkey-Registrierung (Bootstrap-Token bzw. Einladung) und Login (WebAuthn, Challenges in der DB), Sessions (Bearer oder Cookie, nur Hash gespeichert, CSRF: JSON-Pflicht und Origin-Prüfung bei Cookie), Capability-Endpunkt, serverseitiger Passwort-Schalter (`PASSWORD_LOGIN_ENABLED`, Standard aus; Bcrypt), Einladungen, Projekte/Unterprojekte (Zyklenschutz) und Aufgaben (Versionskonflikt 409), zentrale Zugriffsprüfung `ProjectAccess` (Fremdes = 404). Migrationen laufen nur über `App migrate --yes` bzw. Compose-Dienst `migrate`.
Tests: 12 Tests grün auf SQLite; mit `scripts/test-mariadb.sh` (TODO_TEST_MARIADB=1) laufen alle 12 inklusive Challenge über zweites Replikat, 8 parallele Updates mit gleicher Version (genau ein Gewinner) und Bootstrap-Race (genau ein Admin) gegen echte MariaDB 12.3. Die Passkey-Tests nutzen einen virtuellen ES256-Authenticator (`Tests/TodoKitTests/VirtualAuthenticator.swift`), nicht echte Browser/Geräte.
`swift test` scheitert im Ordner unter ~/Documents am Codesigning (FinderInfo/fileprovider-xattrs); Workaround: `--scratch-path <Ordner außerhalb von Documents>`.
Offen: Rate-Limits, Passkey-Verwaltung (weitere Passkeys, Widerruf), Recovery, Session-Liste, Idempotenzschlüssel für Anlage, OpenAPI für Auth/Projekte/Aufgaben, PWA-Login/-Listen, Apple-Client-Funktionen, echte Browser-/Geräteprüfung.

## Kommentare/Aktivität

Stand 26.10.2026, Branch `worktree-agent-aa22caad87e05b818` (main inkl. Teams/Freigaben, Agentenaufträge, Anhänge, Identität, Planung eingemergt): Kommentare, Aufgabenverlauf und Abnahmekriterien unter `Sources/TodoKit/Collaboration/`, Vertrag `contracts/collaboration.yaml`, Tests `CollaborationTests.swift`.

Entscheidungen: Zugriff ausschließlich über `ProjectAccess` mit effektiven Rechten (inkl. Teams). Rollen: Lesen/Verlauf = read; Kommentare anlegen = comment; Kommentar ändern nur Autor, löschen Autor oder manage (sonst 403 `not_comment_author`); Abnahmekriterien anlegen/ändern/löschen = edit; zu geringe Rolle bei sichtbarer Aufgabe 403, unsichtbar/fremd/falsche Aufgabenbindung 404. Erwartete Version bei Ändern und Löschen (JSON-Body), Konflikt 409. Optionaler `Idempotency-Key` pro Person/Aufgabe (SHA-256-Hash, Unique-Constraint); gleicher Key mit anderem Text 409; Wiederholung liefert die ursprüngliche Antwort. Ereignisse (`activity_events`, Akteur Person/Integration/Lauf) werden transaktional mit der Mutation gespeichert, stabile Sequenz je Aufgabe, Cursor-Pagination; öffentliche `recordActivity(...)` prüft ProjectAccess (comment) für `authorizedUserID`. Bestehende Aufgaben-/Projektänderungen protokollieren noch nicht.

Migration `CreateCollaborationSchema` (comments, activity_events, acceptance_criteria, comment_idempotency; Textspalten TEXT, vorher auf MariaDB als VARCHAR(255) angelegt). Vor Betrieb explizit migrieren. Route-Parameter heißt `:id` (Planning); `AttachmentController` wurde dafür von `:taskID` auf `:id` umgestellt (Routing-Kollision).

Prüfstand: `swift test --scratch-path /private/tmp/claude-501/sb-collab2`: 75 Tests, 13 übersprungen (MariaDB-only), 0 Fehler. `TODO_TEST_DB=todo_test_collab scripts/test-mariadb.sh --scratch-path ...`: 75 Tests, 2 übersprungen, 0 Fehler. Neue Tests decken u.a. Rollenmatrix, Idempotenz/Versionskonflikte auch über zwei Replikate, Fremdes=404, Cursor, Rollback, 10000-Zeichen-Texte ab. Nicht geprüft: Linux-Build, Browser/Apple, OpenAPI-Lint von collaboration.yaml (nur YAML-Syntax), Protokollierung bestehender Aufgabenänderungen, Löschrechte für Teams jenseits ProjectAccess.

Nächster Schritt: Aktivitätsereignisse aus Planning/Sharing/Agents über `recordActivity` erzeugen; PWA-Oberfläche.

## Identität
Stand 26.10.2026, Branch `worktree-agent-a1347e64d40cad270` (nach Merge von `main`; nicht gepusht).
Implementiert (`Sources/TodoKit/Identity`, Migration `IdentityMigration`: Tabellen `identity_recovery`, `identity_rate_limits`; Vertrag `contracts/identity.yaml`, Entscheidungen in `docs/adr/0010-recovery.md`):
- Mehrere benannte Passkeys je Konto: `GET/POST /v1/me/passkeys[/begin|/finish]`, `PATCH/DELETE /v1/me/passkeys/:id`. Letzter aktiver Passkey nur widerrufbar, wenn gültige Recovery oder (bei aktivem `PASSWORD_LOGIN_ENABLED`) Passwort mit Benutzername existiert; Kontozeilensperre verhindert parallelen Widerruf der letzten beiden Schlüssel.
- Sessions: `GET /v1/me/sessions`, `DELETE /v1/me/sessions/:id`, `POST /v1/me/sessions/revoke-others`.
- Recovery getrennt vom Passwort: Admin stellt Einmalcode aus (`POST /v1/identity/accounts/:id/recovery`, nur Hash gespeichert, 1 h gültig, Neuausstellung ersetzt alte), Einlösung liefert 5-Minuten-Bearer, der nur Passkey-Registrierung erlaubt und danach alle normalen Sessions des Kontos beendet.
- Rate-Limits in der DB (feste Zeitfenster, DB-Zeit, atomarer Upsert; Replik-übergreifend) für Login, Passwort-Login, Registrierung, Recovery; pro Peer-IP und zusätzlich pro Benutzername/Recovery-Code. Keine Forwarded-Header. Konfig: `IDENTITY_*_LIMIT`, `IDENTITY_RATE_WINDOW_SECONDS`, `IDENTITY_RECOVERY_SECONDS`.
- Umschalten von `PASSWORD_LOGIN_ENABLED` getestet: Passwort-Hashes und Recovery bleiben erhalten, abgeschaltetes Passwort zählt nicht als Ersatz.
- Backend-Befund PWA: Registrierungsoptionen (`/v1/auth/register/begin`, `/v1/me/passkeys/begin`, Recovery) enthalten jetzt `authenticatorSelection.residentKey = required` (`DiscoverableCreationOptions` in `Auth/AuthController.swift`; die Bibliothek erzeugt das Feld nicht). Test `testRegistrationOptionsRequireDiscoverableCredentials`. Die PWA setzt es bisher zusätzlich clientseitig; das kann entfallen.
Prüfungen: `swift test` (SQLite) 45 Tests, 0 Fehler, 9 MariaDB-Tests übersprungen; `TODO_TEST_DB=todo_test_identity scripts/test-mariadb.sh` 45 Tests, 0 Fehler, 1 übersprungen (zweiter Lauf). Im ersten MariaDB-Lauf stürzte xctest einmal mit Signal 5 ab (MySQLNIO-Assertion "Statement not closed" beim Anlegen von `_fluent_migrations`, vermutlich Shutdown-Race der Test-Harness `defer { Task { shutdown } }`); wiederholter Lauf grün, Ursache nicht untersucht.
Nicht geprüft: echte Browser/Authenticatoren (nur virtueller ES256-Authenticator), Linux-Build, Proxy-/Forwarded-IP-Betrieb (Limits nutzen die direkte Peer-IP; hinter Reverse Proxy zählt dann dessen IP, offen), Zustellkanal für Recovery-Codes, PWA-/Apple-Oberflächen für Passkey-/Session-Verwaltung und Recovery, Aufräumen alter `identity_rate_limits`-Zeilen (Ablaufspalte vorhanden, kein Job).
Nächster Schritt: PWA-Einstellungsseite (Passkeys, Sessions, Recovery-Einlösung), Aufräumjob für Rate-Limit-Zeilen, Proxy-Grenze konfigurierbar machen.

## Planung

Stand 26.10.2026, Branch `worktree-agent-afc57f3c09fb01438` (main inkl. Teams, Agenten, Anhänge eingemerged). Umgesetzt: `Sources/TodoKit/PlanningExt/` mit eigenen Tabellen (Migration `CreatePlanningExtension`, `tasks` unverändert), Vertrag `contracts/planning-ext.yaml`, Entscheidungen in `PlanningExt/ADR.md`. Funktionen: getrennte Fälligkeit/geplante Bearbeitung, Priorität 0-3, Board-Reihenfolge mit Reorder-API (volle Spalte, sonst 409), Wiederholungen (täglich/wöchentlich/monatlich, Beleg pro Quellaufgabe, transaktional über PATCH-Middleware, idempotent), Erinnerungen nur als Daten, Meilensteine, Abhängigkeiten mit Zyklenschutz, Routen Heute/Demnächst/Als Nächstes.

Rechte: alles läuft über `ProjectAccess` (effektive Rechte inkl. Teams/Vererbung). Lesen = read, Schreiben (Planung, Abhängigkeit, Reorder, Meilenstein) = edit; Fremdes/Unsichtbares = 404, zu geringe Rolle = 403. Listen enthalten nur lesbare Aufgaben. Schreibpfade nutzen `lockSharingGraph`. Dateien wurden zu `PlanningExt*.swift` umbenannt (Namenskollision mit Attachments/Migration.swift).

Prüfung: `swift test` (SQLite) 47 Tests, 9 übersprungen (MariaDB-spezifisch), 0 Fehler. `TODO_TEST_DB=todo_test_planext scripts/test-mariadb.sh`: 75 Tests, 2 übersprungen, 0 Fehler, inkl. paralleler Wiederholung über Replikate und gegenläufiger Abhängigkeiten. Neuer Test für Team-/Freigaberechte.

Offen/nicht geprüft: Linux-Build, Listen nicht paginiert (alle sichtbaren Aufgaben werden geladen, bei großen Beständen ineffizient), keine Erinnerungszustellung, keine RRULE, keine Nachholung verpasster Wiederholungen, keine Clientanbindung, OpenAPI-Validator nicht gelaufen. Vor Einsatz `App migrate --yes`. Nächster Schritt: Pagination/Abfrageoptimierung, PWA-Ansichten Heute/Board.

## Labels/Suche

Auftrag 26.10.2026, Branch `worktree-agent-a829fd488b23d8472`: Discovery unter eigenem Modul; persönliche Labels mit n:m-Zuordnung ohne Änderung an `tasks`, persönliche gespeicherte Kriterien und Suche über Titel/Beschreibung/Projektname. Arbeitsannahmen: Kriterien `q`, `projectID` (exakt), `labelID`, `status` werden mit UND kombiniert; Textfelder mit ODER; keine Trefferzähler. Projekte erscheinen vor Aufgaben, jeweils nach unveränderlicher UUID. Cursor sind Positionen, keine Berechtigungen oder Snapshots. Labels und Filter sind private Metadaten; doppelte Namen sind erlaubt. Aktualisierung mit erwarteter Version.

Stand 26.10.2026 (nach Merge von `main`, Teams/Freigaben integriert): Implementiert und geprüft unter `Sources/TodoKit/Discovery/` (Migration `CreateDiscoverySchema`: `discovery_labels`, `discovery_task_labels` mit Eindeutigkeit je Paar, `discovery_saved_filters`). Routen: `GET /v1/search`, Labels (CRUD mit Versionsprüfung, `PUT/DELETE /v1/tasks/{id}/labels/{labelID}` idempotent, `GET /v1/tasks/{id}/labels`) und gespeicherte Filter (CRUD, `GET /v1/filters/{id}/results`). Alle Treffer laufen über `ProjectAccess`/`SharingAccess` (effektive Rechte inkl. Teams, Vererbung, Isolation); nicht lesbare Projekte/Aufgaben liefern 404 bzw. fehlen im Ergebnis, Elternreferenzen werden wie in Planning redigiert; keine Zähler. Suche scannt Kandidaten in 100er-Batches und filtert danach, damit versteckte Kandidaten keine Seite füllen. Cursor (base64url) sind an Konto, Bereich und Kriterien gebunden und werden bei jeder Seite neu autorisiert. `LIKE` mit gebundenem Muster und `ESCAPE '!'` (`%`, `_`, `!` wörtlich). Route-Parameter heißen `:id`/`:labelID`, weil Vapor/RoutingKit abweichende Parameternamen am gleichen Präfix (`/tasks/:id`) nicht zulässt; Vertrag `contracts/discovery.yaml` entsprechend. Dateien wurden in `DiscoveryModels.swift`/`DiscoveryMigration.swift` umbenannt (SwiftPM verbietet doppelte Dateinamen im Target).

Prüfung: nach Merge von `main` inkl. Anhängen: `swift test` (SQLite) 45 Tests, 7 übersprungen (MariaDB), 0 Fehler; `TODO_TEST_DB=todo_test_discovery scripts/test-mariadb.sh` 45 Tests, 2 übersprungen (SQLite-Fixture u. a.), 0 Fehler. Zusätzlich: Anhang-Route `/v1/tasks/:taskID/attachments` auf `:id` umgestellt (Vapor-Paramterkollision mit Planning/Discovery; Vertrag `attachments.yaml` angepasst). Discovery: 6 Tests (Fremdes = 404, n:m/idempotent, Wildcards, Paging über Batchgrenzen, Entzug zwischen Seiten, Team-Freigabe inkl. offener Einladung und Entzug). Nicht geprüft: Performance bei großen Datenbeständen (LIKE ohne Index, Teilstringsuche), Linux-Containerbuild, PWA-/Apple-Anbindung, `contracts/discovery.yaml` nur als YAML geparst (kein OpenAPI-Linter). Offen: Labels sind rein privat (kein Teamlabel), Löschen eines Projekts/Tasks räumt Zuordnungen per FK-Kaskade auf. Nächster Schritt: UI in PWA, ggf. FULLTEXT/Index bei Messung.

## Betrieb

Checkpoint 26.10.2026 (real geprüft auf Colima-Einzelknoten, siehe BETRIEB.md letzter Abschnitt: Image-Build, Backup/Restore-Smoke und 3-Replikat-Swarm-Smoke bestanden; Grenzen: Host-Ingress nicht erreichbar auf Colima, kein Mehrknoten-/Rollout-/Rollback-Test, Lastverteilung unbelegt), Ziel: Betriebsgrundlage mit Swarm, Dateisecrets und überprüfbarem MariaDB-Backup/Restore. Nutzerumfang beschränkt Änderungen auf deploy/, scripts/, BETRIEB, Settings/Configure, Settings-Tests und diesen Abschnitt; ARBEITSPLAN bleibt deshalb unverändert. Der zugehörige Arbeitsplan und nächste Schritt stehen hier.

Implementiert: `deploy/swarm/stack.yaml` (drei Backends, getrennte Migration mit Restart aus, MariaDB auf markiertem Daten-Node, flüchtiges S3Mock, externe Secrets, Healthchecks und Rolling-Update/Rollback), Deploy-Skript mit Swarm-Config als Deploy-Sperre und erfolgreicher Migration als Start-/Rollout-Voraussetzung. `_FILE`-Lesen für bisherige Backend-Einstellungen, Datei hat Vorrang, unlesbare Datei wirft Fehler; Tests für Defaults/Altwerte, Priorität, Zeilenenden, leeres Bootstrap-Secret und Fehlerfälle. Backup/Restore-Skripte mit mariadb-dump, Prüfsummen und exakten Tabellenzeilenzahlen; isolierte Wiederherstellungsprobe und Einzelknoten-Swarm-Smoke mit Cleanup. Betriebsanleitung und Grenzen in BETRIEB.md. Kein neues DB-Schema und keine API-Vertragsänderung; Swift-Konfigurationsfunktionen werfen nun Fehler. Keine Apple-Änderung.

Prüfstand: YAML mit `docker stack config` erfolgreich gerendert; Shell-Syntax und ShellCheck erfolgreich. Build, Swarm-Smoke und Restore-Smoke tatsächlich aufgerufen, aber Docker-Buildx-Dateizugriff bzw. Colima-Socket durch die Sandbox verweigert. Deshalb keine Containerstarts, Migration, HTTP-Proben oder echten Restores belegt und keine Docker-Ressourcen angelegt oder fremde Ressourcen verändert. Der geforderte Swift-Testaufruf scheiterte am gesperrten Cache; Cache-Umleitung scheiterte an SwiftPM-Sandbox, danach mit `--disable-sandbox` an GitHub-DNS. Offline-Wiederholung mit Kopien vorhandener Abhängigkeiten läuft als nächster Prüfversuch.

Branch: `worktree-agent-a8e215013c33b3c21`, Ausgangscommit `76c7371`; Änderungen ausschließlich im Hauptrepository/Worktree. Arbeitsplan: (1) Implementierung und statische Prüfung abgeschlossen; (2) Swift-Prüfung abschließen; (3) Checkpoint finalisieren und Commit versuchen; (4) bei verfügbarem Docker-Zugriff beide Smoke-Skripte wiederholen. Offene Abnahme: Linux-/MariaDB-Laufzeit, Migrationskoordination, drei Replikate und Cleanup, echter Restore; außerdem produktives S3/TLS/HA und die weitergehenden Fachprüfungen aus ARCHITEKTUR. Keine Deployments/Pushes beabsichtigt. Laufende Prozesse: nur der lokale Swift-Prüfversuch, keine gestarteten Docker-Jobs.

## Vertrag Etappe 1

Ziel und Umfang (25.10.2026): tatsächlichen Health-/Auth-/Planning-Stand als OpenAPI 3.1 unter `contracts/openapi.yaml` erfassen; andere Bereiche bleiben in ihren eigenen Verträgen. Nutzerauftrag beschränkt Änderungen auf Vertrag, Vertragstest und diesen Abschnitt; `ARBEITSPLAN.md` bleibt deshalb unverändert. Arbeitsplan dieses Auftrags: Code/Encodable-Formen prüfen → Vertrag und Router-Abgleich erstellen → Swift-Tests/Lint → Commit auf aktuellem Worktree-Branch, kein Push.

Implementiert: 20 Operationen auf 16 Pfaden mit DTOs, WebAuthn-Binärfeldern als Base64url, Session-Cookie/Bearer, tatsächlichen CSRF-Ausnahmen, Versionskonflikten und Fremdressourcen-404. WebAuthn-Formen aus dem vorhandenen Hauptcheckout `.build/checkouts/webauthn-swift/Sources/WebAuthn/Ceremonies` geprüft (im Worktree zunächst kein `.build`). Insbesondere verlangt der Registration-Decoder `type`, obwohl dessen Encoder dieses Feld auslässt. `ContractTests.swift` liest den YAML-Routenindex mit einem bewusst begrenzten Parser ohne zusätzliche Paketabhängigkeit; Vorwärtsabgleich aller dokumentierten Operationen und Rückwärtsabgleich für dokumentierte Pfade sowie tatsächlich von Auth/Planning registrierte Operationen. Andere Controller dürfen eigene Verträge führen.

Vertrag/Lint abgeschlossen: `npx --offline --cache /private/tmp/todo-contract-npm --prefix ~/.npm/_npx/4e458c17b22073d0 redocly lint contracts/openapi.yaml` nutzt lokal vorhandenes @redocly/cli 1.34.5; gültig, 0 Fehler, 7 Warnungen (Lizenz ohne URL/Identifier, lokaler Entwicklungsserver, fünf Operationen ohne fachliche 4xx-Antwort). Keine erfundenen Fehlerantworten oder Lizenzentscheidung zur Warnungsunterdrückung. Swift-Prüfung läuft noch: Standard-Clang-Cache nicht schreibbar; lokale Abhängigkeiten aus dem Hauptcheckout nach `/private/tmp/todo-contract-build` kopiert, weil GitHub-DNS in der Sandbox nicht erreichbar ist. Swiftbuild scheitert beim Anlegen temporärer Assemblerdateien; Wiederholung mit nativem SwiftPM-Buildsystem und schreibbaren Cache-/Konfigurations-/Temp-Pfaden. Keine Backend-Laufzeit- oder Migrationsänderungen; keine neuen Backend-/Apple-Funktionen. Die historischen Angaben „nur Health“ und „OpenAPI für Auth/Projekte/Aufgaben offen“ oben sind durch diesen Vertragsstand überholt.

Abschlussprüfung: `swift test --scratch-path /private/tmp/todo-contract-build --build-system native --disable-sandbox --disable-automatic-resolution --cache-path /private/tmp/todo-contract-cache --config-path /private/tmp/todo-contract-config --security-path /private/tmp/todo-contract-security --disable-keychain --disable-netrc` mit `TMPDIR=/private/tmp/todo-contract-tmp` und `CLANG_MODULE_CACHE_PATH=/private/tmp/todo-contract-clang` baut erfolgreich. Gesamtlauf: 14 Tests, 3 MariaDB-Tests übersprungen, 6 Fehler in bestehenden Auth-/Planning-Tests. Beide neuen Vertragstests bestehen, auch separat mit denselben Optionen plus `--skip-build --filter ContractTests` (2 Tests, 0 Fehler). Gegenprobe ohne Vertragstests (`--skip-build --skip ContractTests`): 12 Tests, dieselben 6 Fehler und 3 übersprungene MariaDB-Tests. Ursache im bestehenden `Tests/TodoKitTests/TestSupport.swift`: eine statische SQLite-Datei für alle `TestApp.make()`-Aufrufe ohne Zurücksetzen; nach dem ersten Konto liefern weitere Bootstrap-Registrierungen `403 invalid_token`. Auch der Passworttest erwartet zwei unabhängig frisch angelegte Apps. Die Reparatur dieser Hilfsdatei ist ausdrücklich außerhalb des freigegebenen Dateiumfangs und wurde nicht in den Vertragstest eingebaut. Gesamtsuite daher ausdrücklich nicht grün. Linux/MariaDB und echte Browser/Apple-Geräte in diesem Auftrag nicht geprüft. `git diff --check` ohne Befund.

Übergabe: nur Repository `todo`, Branch `worktree-agent-a0fcbe620a6c3f9da`, Ausgangscommit `76c7371`; Abschlusscommit „Document implemented API and verify router contract“ umfasst ausschließlich `contracts/openapi.yaml`, `Tests/TodoKitTests/ContractTests.swift` und diesen Abschnitt. Keine neue Paketabhängigkeit, keine Migration und keine Laufzeitänderung; andere Bereichsverträge unberührt. Alle gestarteten Prüfprozesse beendet, keine Server oder Hintergrundjobs gestartet. Kein Push. Nächster konkreter Schritt: in einem gesondert freigegebenen Test-Harness-Schritt SQLite pro App isolieren und Replikate explizit an dieselbe Testdatenbank binden; danach vollständige Suite erneut ausführen. Die sieben dokumentierten Lint-Warnungen bleiben offen.

## Teams/Freigaben

Checkpoint 26.10.2026, Hauptrepository, Branch `worktree-agent-adbbc301d8d4dfeff`, Basis `76c7371`. Ziel: Backend-Schnitt aus Etappe 2 für Teams, Einladungen, Projektfreigaben und definierte Vererbung. Implementiert, noch uncommittet: `Sources/TodoKit/Sharing/` (vier Dateien: Modelle, additive Migration, wirksame Rechte, REST), Rechteintegration in `PlanningController.swift`, je eine Registrierungszeile in Configure/Routes, `SharingTests.swift`, ADR 0005 und `contracts/sharing.yaml`. In der Fortsetzung zusätzlich ausdrücklich freigegeben und korrigiert: `Tests/TodoKitTests/TestSupport.swift`. Neue Regeln und API-Verträge stehen in ADR/Vertrag; bestehende persönliche Projekte bleiben ohne Datenübernahme zugänglich.

Tatsächliches Verhalten: Rollen Read/Comment/Edit/Manage; Eigentümerwechsel und Löschen nur mit separater Eigentümerfähigkeit; Teamadministration unabhängig vom Projektrang; Agentenstart gesperrt. Teameinladungen vorhandener Konten werden erst durch eigene Annahme wirksam. Eigentum gehört einer Person oder einem Team. Unterprojekte erben explizite Grants bis zur nächsten Einschränkung; direkte Grants bleiben. Isolierte Freigaben geben keinen Eltern-/Geschwisterzugriff, einschließlich redigierter Eltern-ID. Aufgaben folgen dem aktuellen Projekt, nicht dem Ersteller. Projektkaskaden benötigen Eigentümerfähigkeit auf allen Nachkommen. Struktur-/ACL-/Planungsschreibvorgänge werden über eine persistente DB-Sperrzeile geordnet; keine Prozesssperre und kein Rechtecache.

Baseline-Nachweis zum Passwort-Schalter-Fehler: `git archive 76c7371` wurde ohne Stash in das separate Verzeichnis `/private/tmp/todo-sharing-baseline-76c7371` exportiert. Alle 65 exportierten versionierten Dateien stimmen nach dem Test bytegenau mit ihren Git-Blob-Hashes überein. Auf diesem unveränderten Stand reproduziert `swift test --package-path /private/tmp/todo-sharing-baseline-76c7371 --disable-sandbox --skip-update --build-system native --scratch-path /private/tmp/todo-scratch-sharing --filter AuthTests/testPasswordSwitchIsEnforcedServerSide` den Fehler: 1 Test, 1 Fehler beim zweiten Bootstrap (`invalid_token`). Dazu wurden dieselben Temp-/Cachevariablen wie unten verwendet. Log: `/private/tmp/todo-sharing-baseline-password.log`. Der Fehler ist bereits auf `76c7371` vorhanden und wurde nicht durch Sharing verursacht.

Ursache/Korrektur: Die alte Testhilfe nutzte eine pro Prozess statische SQLite-Datei für jede TestApp. Der Passwort-Schalter-Test erstellt zwei Apps und versucht auf beiden einen Bootstrap; auf der zweiten App ist er deshalb schon geschlossen. Das erklärt auch die sechs Fehler im früheren seriellen Gesamtlauf. `TestApp.make()` ermittelt jetzt eine eigene SQLite-Datei und hält die konkreten Datenbankeinstellungen fest; `replica()` verwendet diese gespeicherten Einstellungen weiter, statt eine neue Datenbank zu erzeugen. Bestehende Einstiegsmethoden bleiben verwendbar, die MariaDB-Konfiguration bleibt unverändert. Der bisherige Sharing-spezifische SQLite-Workaround wurde entfernt. Zusätzliche Verhaltenstests prüfen getrennte Apps/gemeinsame Replikate sowie den Erhalt eines direkten Grants beim Entzug des zusätzlich geerbten Teamzugriffs.

Aktuelle Prüfungen:
- Erfolgreicher vollständiger **serieller** Lauf mit `TMPDIR=/private/tmp/todo-sharing-tmp CLANG_MODULE_CACHE_PATH=/private/tmp/todo-sharing-clang SWIFTPM_MODULECACHE_OVERRIDE=/private/tmp/todo-sharing-module swift test --disable-sandbox --skip-update --build-system native --scratch-path /private/tmp/todo-scratch-sharing`: **20 Tests, 16 bestanden, 4 MariaDB-Tests übersprungen, 0 Fehler**, Exit 0. Sharing: 8 Tests, davon 7 bestanden und 1 übersprungen. Auch `AuthTests.testPasswordSwitchIsEnforcedServerSide` besteht. Log: `/private/tmp/todo-sharing-resume-full.log`.
- Der unveränderte direkte Aufruf `swift test --scratch-path /private/tmp/todo-scratch-sharing` scheitert weiterhin vor dem Build am nicht beschreibbaren Clang-Cache; der obige native Aufruf umgeht die bereits dokumentierten Cache-/Manifest-Sandbox-/Tempdatei-Probleme. Keine Produktänderung zur Umgehung der Umgebung.
- `scripts/test-mariadb.sh --scratch-path /private/tmp/todo-scratch-sharing-maria` wurde zu Beginn der Fortsetzung erneut versucht und scheitert vor den Tests am gesperrten Colima-Docker-Socket. Log: `/private/tmp/todo-sharing-resume-maria.log`. Nach ausdrücklicher Nutzerentscheidung übernimmt der Orchestrator die MariaDB-Prüfung außerhalb der Sandbox. Der Konkurrenztest für gegenläufige Verschiebungen, acht konkurrierende Grant-PUTs und Entzug zwischen zwei Replikaten ist vorhanden, aber hier **nicht ausgeführt**. Kein Linux-/Containerbuild-Nachweis für diesen Schnitt.
- `contracts/sharing.yaml`: YAML geparst, lokale Schema-Verweise und 13 eindeutige Operationen bereits geprüft. `git diff --check` und Prüfung des gestagten Diffs ohne Befund.

Migrationsfolgen/Grenzen: `CreateSharingSchema` vor Replica-Start ausführen; keine Änderung der Ausgangsmigration. Die alte Eigentümer-FK-Löschkaskade muss vor einer künftigen Kontolöschfunktion angepasst werden. Keine neuen Kommentar-, Such-, Datei-, Zähler- oder Clientfunktionen; keine Teamauflösung, Einladungen unregistrierter Konten oder hypothetische Sichtbarkeitsvorschau. Gemeinsame DB-Sperre begrenzt Schreibdurchsatz; Listen sind noch nicht paginiert. Arbeitsplan bleibt gemäß ausdrücklich eingeschränktem Dateiumfang unverändert; dieser Abschnitt und ADR 0005 dokumentieren den Teilplan.

Übergabe: Kein neuer Commit; gemäß jüngster Nutzerentscheidung übernimmt der Orchestrator Commit und MariaDB-Prüfung. Der gesamte Diff umfasst zwölf Dateien. Zu Beginn dieser Fortsetzung wurden die bisherigen Sharing-Dateien gestagt; Testhilfe, weitere Tests und aktueller Checkpoint enthalten danach zusätzliche ungestagte Änderungen. Vor dem Commit den vollständigen aktuellen Diff stagen. Keine Pushes/Deployments. Keine laufenden Build-/Testjobs oder hier gestarteten Dienste. Nächster konkreter Schritt: Orchestrator führt die MariaDB-Gesamtsuite aus und committet bei Erfolg mit `Implement team sharing and inherited project permissions`; anschließend Clients anschließen. Die lokale SQLite-Abnahme ist grün, die MariaDB-Abnahme bleibt offen.

## Agentenaufträge

Checkpoint 25.10.2026, Hauptrepository, Branch `worktree-agent-a9862124df8dc00d0`, Commit-Titel `Implement agent jobs and fenced runner API` (Commit über Git-Historie dieses Abschnitts auffindbar). Ziel: serverseitige Agentenaufträge und Runner-API gemäß AGENTEN-UND-MCP, Architektur und ADR 0004. Zustandsvertrag und Arbeitsplan dieses Strangs: `docs/adr/0008-agentenauftraege.md`.

Implementiert unter `Sources/TodoKit/Agents`: RunnerDevice und Einmalkopplung (Code zehn Minuten gültig, Code/Token nur als Hash), ProjectRunnerBinding mit lokaler Repository-UUID und Label ohne Pfad, AgentJob getrennt vom Aufgabenstatus, AgentRun mit 90-Sekunden-Lease und Generation, Checkpoint ohne Chats, strukturierte Fragen/unveränderliche Antworten, überschreibbarer Fortschritt und dauerhafte Ereignisse. Gemeinsamer `AgentService`; Agentenstart ausdrücklich als eigene Fähigkeit in einer Erweiterung von `ProjectAccess`, bis zur Teamrechte-Integration ausschließlich Eigentümer.

REST-Vertrag `contracts/agents.yaml`: menschliche Freigabe zur Klärung/Umsetzung mit Aufgabenrevision und Auftrags-UUID als Idempotenzschlüssel; gerätegebundene Übernahme, Heartbeat, Fortschritt, Checkpoint, Frage/Antwort, gezielte Fortsetzung, Ergebnis zur Abnahme, menschliches Review, Stop, Gerätewiderruf und Abgleich nach Neustart. Optionale `previousJobID` erhält den Zusammenhang explizit freigegebener Folgeaufträge. Aufgabenstatus und -version werden dabei nicht verändert. Veraltete Generation ergibt 409, verlorene Lease/abgeschlossener Lauf 410. Claims sperren die Gerätezeile und prüfen über alle Bindings derselben Repository-UUID auf nicht abgeschlossene Läufe. Lease-Ablauf allein gibt keinen Platz frei; keine automatische Wiederholung. Menschlicher Stop ficht die Schreibhoheit sofort an, gibt den Platz aber erst nach bestätigtem lokalen Stillstand frei. Bestätigte Fragenpause mit Checkpoint kann nach Neustart gezielt übernommen werden.

Migration/Integration: additive `CreateAgentSchema` (neun Tabellen, Fremdschlüssel, Eindeutigkeitsregeln und Abfrageindizes), separat vor Serve auszuführen. `Configure.swift` und `Routes.swift` enthalten jeweils genau eine zusätzliche Registrierungszeile. Restriktive Fremdschlüssel verhindern das Weglöschen aktiver Laufreservierungen und dauerhafter Ereignisse durch Aufgaben-/Projektlöschung. Die bestehenden Löschrouten bilden solche Konflikte noch nicht auf einen speziellen fachlichen Fehler ab. Andere Produkt-Repositories und Referenzprojekte wurden nicht geändert.

Prüfungen:
- Backend und Tests bauen auf macOS. Zehn neue Agententests auf isolierter SQLite-Datenbank bestehen: vollständiger Fragen-/Review-Ablauf, Konto-/Gerätegrenzen, Hashes/Einmalcode/Ablauf/Widerruf, Repository-Aliase, Revisionskonflikte, idempotente Freigabe/Antwort, Lease-Verlust, alle veralteten Schreibaktionen, Stop, Wiederanlauf mit Checkpoint und Fragenpause sowie expliziter Folgeauftrag.
- Vollständiger aktueller Lauf: 24 Tests, fünf MariaDB-Tests übersprungen, sechs Fehler in bestehenden Auth-/Planning-Tests. Separat geprüfter unveränderter Ausgangscommit `76c7371`: zwölf Tests, drei übersprungen, dieselben sechs Fehler. Die gemeinsame SQLite-Datei in `Tests/TodoKitTests/TestSupport.swift` überlebt zwischen Tests; nach dem ersten Bootstrap erhalten weitere Registrierungen `invalid_token`. Keine Änderung dieser fremden Testhilfe; die frühere pauschale SQLite-Erfolgsaussage ist damit für den jetzigen Gesamtlauf ausdrücklich eingeschränkt.
- Gezielter separater Lauf `--skip-build --filter TodoKitTests.AgentTests`: zehn Tests, null Fehler, Exit 0.
- `scripts/test-mariadb.sh --scratch-path /private/tmp/todo-agent-build` aufgerufen: Docker-Socket `~/.colima/default/docker.sock` nicht zugänglich, Abbruch vor Teststart. Zwei neue MariaDB-Tests sind angelegt (acht parallele Claims über zwei Replikat-Apps; konkurrierende verschiedene Aufträge auf Alias-Bindings), aber nicht ausgeführt. Keine Aussage über erfolgreiche MariaDB-/Linux-Abnahme.
- YAML-Vertrag geparst, 23 Operationen, 153 Referenzen aufgelöst, eindeutige Operations-IDs; vollständiger OpenAPI-Validator nicht verfügbar. `git diff --check` ohne Befund.

Reproduzierbarer lokaler Testaufruf in dieser Sandbox (vorhandene Paket-Checkouts wurden lesend aus dem Hauptcheckout in das Scratch-Verzeichnis kopiert; keine Referenzprojekte verändert):

```sh
env TMPDIR=/private/tmp/todo-agent-temp \
  CLANG_MODULE_CACHE_PATH=/private/tmp/todo-agent-clang \
  SWIFTPM_MODULECACHE_OVERRIDE=/private/tmp/todo-agent-modules \
  swift test --build-system native --disable-sandbox --skip-update \
  --cache-path /private/tmp/todo-agent-cache \
  --scratch-path /private/tmp/todo-agent-build --jobs 6
```

Der Standard-Build scheiterte zuerst am geschützten Compiler-Cache und an temporären Clang-Dateien; die obigen Cache-/TMPDIR-Einstellungen und der native Build umgehen diese Umgebungsprobleme. Testprotokolle liegen ausschließlich unter `/private/tmp/todo-agent-*.log`, keine Laufzeitdaten im Repository.

Offen/nächster konkreter Schritt: mit zugänglichem Docker zuerst das MariaDB-Skript und den Linux-Build ausführen, anschließend echter Mac-Prozess-/Netzverlusttest gemäß ADR 0004. Weiterhin offen: Teamrechte-Integration der Startfähigkeit, administrative Freigabe eines widerrufenen Geräts nach geprüftem lokalen Stillstand (bis dahin bleibt sein Repository blockiert), fachliche Übersetzung von Löschkonflikten, Pagination/Aufbewahrung und unabhängige Prüfnachweise für Ergebnisse. Keine gestarteten Server, laufenden Testjobs, Pushes oder Deployments bei Übergabe. Ein erster abschließender Git-Schreibversuch scheiterte vorübergehend an der Sandbox beim Anlegen von `.git/worktrees/agent-a9862124df8dc00d0/index.lock`; der separate erneute Staging-Aufruf war erfolgreich. Der Versionsstand wird mit dem genannten Commit-Titel gesichert. Fremde Statusabschnitte bleiben unverändert.

## PWA Etappe 1 (26.10.2026)
Implementiert in `web/`: Capability-gesteuerter Login (Passkey als Hauptaktion, Passwort nur wenn `capabilities.password`), Ersteinrichtung/Einladung unter `/setup` (Token + Anzeigename, optional `?token=`), Logout, Projektbaum mit beliebiger Verschachtelung (anlegen, Unterprojekt, umbenennen, verschieben, löschen), Aufgabenliste je Projekt (Schnellerfassung nur Titel, abhaken, Status, Beschreibung/Titel bearbeiten, löschen), 409-`version_conflict` zeigt Hinweis und lädt den Serverstand neu. Texte in `src/lib/i18n/de.ts` (Schlüssel/Werte). shadcn-svelte: Button (CLI), Input/Textarea/Label von Hand im shadcn-Stil (CLI `add` fragt interaktiv nach). Theme-Tokens in `src/routes/layout.css`. Service Worker (`src/service-worker.ts`) cached nur die App-Shell; `/v1` und `/health` werden nie angefasst. SvelteKit 3: `$service-worker` ist entfernt, es gelten `$app/manifest` und `$app/env`; `tsconfig.json` schließt den Service Worker aus.
Geprüft: `npm run check` (0 Fehler), `npm run build`, `npm test` (vitest, 10 Tests: base64url/WebAuthn-Konvertierung, API-Client, Baumlogik), `npm run test:e2e` (Playwright/Chromium mit virtuellem Authenticator gegen das echte Backend-Image: Bootstrap-Registrierung, Logout, Passkey-Login, Reload mit Cookie-Session, Projekt + Unterprojekt + Aufgabe anlegen und abhaken) grün.
E2E-Ablauf: frische DB nötig (Bootstrap nur einmal). Isoliert ohne Störung anderer Stacks: `COMPOSE_PROFILES=app DB_HOST_PORT=23307 S3_HOST_PORT=29091 BACKEND_HOST_PORT=28081 docker compose -p todo-webe2e up -d --wait --no-build backend`, dann in `web/`: `BACKEND_URL=http://127.0.0.1:28081 npx playwright test` (startet Vite auf 25173, passend zu `RP_ORIGIN`); danach `docker compose -p todo-webe2e down -v`.
Befund Backend (nicht geändert): Die Registrierungsoptionen fordern keinen auffindbaren Passkey (`residentKey`), der Login läuft aber ohne Benutzername (leere `allowCredentials`). Die PWA setzt deshalb clientseitig `residentKey: required`. Empfehlung: Backend sollte `authenticatorSelection.residentKey = required` setzen.
Nicht geprüft: Firefox/Safari, echte Geräte-Passkeys, Passwort-Login-UI (Server-Schalter aus), Einladungsfluss im Browser, Verschieben-/Umbenennen-/Löschen-Flows und 409-UI per E2E (nur Unit-Test der Fehlerabbildung), Service Worker im Browser/Offline, Installierbarkeit (Manifest ohne Icons), visuelle Prüfung des Mobil-Layouts.

## Anhänge

**Stand (26.10.2026).** REST-Backend im Hauptrepository auf `worktree-agent-a3e077ffb84e9c8a9`: Attachment-/UploadSession-Migration, Backend-PUT mit kurzlebigem gehashtem Capability-Token, S3-Client mit optionaler SigV4-Signatur, Abschlussprüfung (PNG/JPEG/WebP/PDF, maximal 10 MiB, SHA-256), erst danach Listen-/Downloadsichtbarkeit. Aktuelle Aufgaben- und Projektrechte werden über `ProjectAccess` geprüft; fremd = 404. Bildvorschau mit Originaldaten, private Downloads ohne Cache. Abbruch und CLI `cleanup-uploads` löschen abgelaufene Uploads und Objekte gelöschter Aufgaben. Vertrag in `contracts/attachments.yaml`, Entscheidungen und fortsetzbarer Arbeitsplan in ADR 0006. Nur Hauptrepository betroffen; keine Apple-, MCP- oder OAuth-Änderungen. Neue Migration separat ausführen; keine bestehenden Tabellen verändert.

**Tests.** Testlauf und endgültiger Commitstand werden nach Abschluss der laufenden Swift-Prüfung hier ergänzt. `docker compose up -d s3` und `scripts/test-mariadb.sh --scratch-path /private/tmp/attach-build-maria` scheitern am Sandbox-Zugriff auf den Colima-Docker-Socket. Kein S3Mock-, MariaDB- oder Linux-Erfolgsnachweis. Testfälle für getrennte Replikate, Rechte, Typ/Größe/Prüfsumme, Ablauf, Abbruch und Cleanup sind vorhanden; S3-Integration wird ohne `S3_ENDPOINT` übersprungen.

**Grenzen.** Produktiver S3-Anbieter offen; echter SigV4-Betrieb und unsigned S3Mock-Zugriff noch zu prüfen. Keine vollständige Bild-/PDF-Dekodierung oder Malwareprüfung, keine Thumbnails, kein Kommentarverweis, kein automatischer Cleanup-Scheduler. Vollständiger Cleanup-Metadatenscan als erste Implementierung. Keine Geräte-/UI-/MCP-Clientprüfung. Prozessübersicht über `ps` ist in der Sandbox gesperrt. Keine gestarteten Dienste durch diesen Auftrag; temporäre Build-/Testdaten ausschließlich unter `/private/tmp`.

**Nächster Schritt.** S3Mock starten und mit `S3_ENDPOINT=http://127.0.0.1:29090 S3_BUCKET=todo-attachments` Swift- und MariaDB-Suite ausführen, anschließend Linux-Build und echten S3-Zugriff prüfen. Betreiber muss regelmäßigen `cleanup-uploads`-Aufruf planen. Status und ADR enthalten den Checkpoint; der übrige Arbeitsplan bleibt aufgrund der ausdrücklich begrenzten Dateifreigabe unverändert.

## OAuth/MCP (26.10.2026, Branch `worktree-oauth-mcp`)

Ziel: MCP-Endpunkt `/mcp` mit OAuth für externe Agenten (ADR 0007, Vertrag `contracts/oauth-mcp.yaml`). Ein unvollständiger Codex-WIP-Stand wurde übernommen, geprüft, korrigiert und fertiggestellt.

Implementiert: RFC-9728-Resource-Metadaten (`/.well-known/oauth-protected-resource[/mcp]`), RFC-8414-AS-Metadaten, RFC-7591-Registrierung (öffentliche Clients), PKCE S256 Pflicht, `resource` (RFC 8707) an Grant/Token gebunden (fehlt der Parameter, gilt die einzige Resource des Servers; `scope` fehlt: alle unterstützten, Nutzer entscheidet im Consent), `iss` im Callback (RFC 9207), 401 mit `WWW-Authenticate: Bearer resource_metadata=..., scope=...`. Consent: `GET /oauth/authorize` (JSON, mit `Accept: text/html` eine kleine Consent-Seite mit CSP-Hash) und `POST /oauth/consent` mit Client, Scopes und ausdrücklich gewählten Projekten. Refresh-Rotation mit Wiederverwendungserkennung (revoziert den ganzen Grant), einzeln widerrufbare Grants (`/oauth/grants`), nur SHA-256-Hashes in der DB. MCP (Legacy-Profil 2025-03-26..2025-11-25, JSON-Antworten, keine Sitzungen): initialize, ping, tools/list, tools/call mit list_projects, list_tasks, get_task, create_task, update_task; keine Datei-/Shell-Tools. Wirksame Rechte = Schnittmenge aus Scopes, zugelassenen Projekten und den aktuellen effektiven Rechten des Benutzers (inkl. Teams/Freigaben; Lesen = read, Schreiben = edit, live ausgewertet, `lockSharingGraph` bei Schreibzugriffen). Korrekturen gegenüber dem WIP: Buildfehler, Rechte nur über Eigentümer statt Freigaben, MariaDB-Spalte `payload` war VARCHAR(255) (jetzt TEXT).

Geprüft: `swift test` SQLite 75 Tests, 13 übersprungen (MariaDB-only), 0 Fehler; `TODO_TEST_DB=todo_test_oauth scripts/test-mariadb.sh`: 75 Tests, 2 übersprungen, 0 Fehler. Echter Test mit Claude Code 2.1.310 gegen lokalen Server (MariaDB, eigene DB, danach gelöscht): `claude mcp add --transport http` + `claude mcp list` rief die Resource-Metadaten ab, bekam 401 und zeigte "Needs authentication" (Discovery/Challenge belegt). Den OAuth-Flow selbst per Skript (curl: Registrierung, authorize, consent, token mit PKCE) durchlaufen, das Access-Token als Header in die CLI eingetragen: `claude mcp list` "Connected", `claude -p` rief list_projects, create_task, list_tasks erfolgreich auf; Aufruf auf nicht zugelassenes Projekt lieferte `not_found`.

Nicht geprüft: der von der CLI selbst gestartete Browser-OAuth-Flow (interaktives `/mcp` Authenticate; DCR durch die CLI, Weiterleitung auf den Loopback-Callback) und die Consent-Seite im echten Browser (nur Header/Auslieferung getestet; sie nutzt das Session-Cookie, kein Anmelde-UI im PWA-Flow verknüpft); keine Konformität mit MCP 2026-07-28 (kein `server/discover`); Client-ID-Metadata-Dokumente nicht unterstützt; Grants-Verwaltungs-UI fehlt; Refresh-Token-Aufräumjob fehlt; MCP-Tools für Kommentare/Fortschritt/Anhänge noch nicht vorhanden.

Nächster Schritt: Browser-Flow mit Claude Code interaktiv abnehmen (OAUTH_ISSUER/HTTPS setzen), PWA-Seite für Anmeldung vor Consent und Grant-Verwaltung, 2026-07-28-Profil nachziehen.

## PWA Etappe 2 (26.10.2026)
Implementiert in `web/` (nur dort; Backend unverändert): API-Client für Planung, Discovery, Kollaboration, Freigaben, Anhänge und Identität (`src/lib/api.ts`, Typen nach `contracts/`). Oberflächen: Suche mit Projekt-/Label-/Statusfilter, Nachladen per Cursor, gespeicherte Filter (anlegen, anwenden, löschen) und private Labels (anlegen/löschen, an Aufgaben zuordnen); Aufgabendetails (Button „Details“) mit Fälligkeit/geplant/Priorität (PUT ersetzt alles, vorhandene Wiederholung/Erinnerungen werden unverändert zurückgesendet), Labels, Abnahmekriterien-Checkliste, Anhänge (Upload begin, PUT mit Capability-Token ohne Cookies, complete; Bildvorschau, Download, clientseitige Vorprüfung, SHA-256 per WebCrypto), Kommentare (anlegen/bearbeiten/löschen eigener) und Aktivitätsverlauf; Ansichten Heute/Anstehend/Als Nächstes (Zeitzone des Browsers); Board je Projekt mit Neuordnung (Auf/Ab-Buttons, vollständige Spalte per `PUT /planning/board/reorder`) und Spaltenwechsel per Auswahl; Teams (anlegen, Einladungen annehmen, Mitglieder einladen/Admin/entfernen); Projekt-Freigaben (effektive Sichtbarkeit, Vererbung, Grants für Person/Team, Sichtbarkeit einer Person prüfen); Konto (Konto-ID, Passkeys hinzufügen/umbenennen/widerrufen, Sessions, „Alle anderen abmelden“); `/recover` löst einen Recovery-Code ein und legt per Recovery-Bearer (nur im Speicher, ohne Cookies) einen Passkey an. Service Worker unverändert (keine API-Caches; Anhangs-URLs liegen unter `/v1`).
Geprüft: `npm run check` 0 Fehler, `npm run build`, `npm test` 23 Tests (neu: `tests/etappe2.test.ts`), Playwright-E2E (`e2e/passkey-flow.spec.ts`, 6 serielle Tests, grün gegen frisch gebautes Backend-Image mit S3Mock): Detailbereiche, Planung mit Prioritäts-Chip in Heute, Kriterien, Kommentar + Verlauf, Label, Board-Neuordnung nach Reload, Spaltenwechsel, Suche + gespeicherter Filter, Team + Team-Grant + Sichtbarkeit, PNG-Upload mit Vorschau, zweiter Passkey/Widerruf, Recovery-Einlösung.
E2E-Ablauf Etappe 2: `docker compose build backend`; Anhänge brauchen `S3_ENDPOINT=http://s3:9090` und `S3_BUCKET=todo-attachments` im Backend, das Standard-Compose setzt sie nicht (Override-Datei außerhalb des Repos). Zusätzlich fehlt im aktuellen Runtime-Image `libcurl4t64` (Start scheitert mit `libcurl.so.4`); für den Lauf wurde ein dünnes Overlay-Image gebaut. Beides gehört ins Hauptrepo (Dockerfile/compose). Danach wie oben: Stack `-p todo-webe2e` mit Ports 23307/29091/28081, `BACKEND_URL=http://127.0.0.1:28081 npx playwright test`, `down -v`.
Backend-Lücken/Befunde (nicht geändert): kein Nutzerverzeichnis, daher Einladung/Freigabe nur per Konto-ID (in der UI unter „Konto“ sichtbar); Teameinladungen zeigen nur die Team-ID statt des Namens; keine Oberfläche zum Ausstellen von Recovery-Codes (Admin-Endpunkt existiert, im E2E per API); Aufgabenliste liefert keine Planungsdaten, daher Chips nur in Ansichten/Board; Kommentarautoren nur als „Du/Andere Person“; Eigentumsübertragung, Abhängigkeiten, Meilensteine, Wiederholungs-Editor und Erinnerungen ohne UI.
Nicht geprüft: Firefox/Safari, echte Geräte, Mobil-Layout visuell, Drag-and-Drop im Board (nur Buttons), PDF-Anhang, große Dateien, Service Worker offline, OAuth/MCP-Oberflächen, Passwort-Login-UI.

## Checkpoint 26.10.2026 (PWA Etappe 2 gemergt)
PWA Etappe 2 auf `main` (Suche/Labels/Filter, Planung und Board, Details mit Kriterien/Kommentaren/Verlauf/Anhängen, Teams/Freigaben, Konto/Passkeys/Sessions/Recovery); E2E 6/6 grün gegen das Container-Backend. Behoben im Hauptrepo: Runtime-Image enthielt `libcurl4t64`/`libxml2` nicht (Container startete nicht), Compose setzt jetzt S3-Variablen für S3Mock. Verifiziert: `migrate` + `backend` healthy im frischen Compose-Projekt.
Backend-Lücken laut PWA-Test: kein Nutzerverzeichnis (Einladung nur per Konto-ID), Teameinladungen ohne Teamnamen, Kommentarautoren anonym, Aufgabenliste ohne Planungsdaten, keine UI zum Ausstellen von Recovery-Codes (inzwischen vorhanden, siehe unten).

## Checkpoint 26.10.2026 (PWA: Recovery-Ausstellung, OAuth-Consent, Grant-Verwaltung)
Branch `worktree-agent-ad3612db1a8c2c336` (nicht gepusht). Neu in `web/`: Admin-Bereich "Recovery-Code ausstellen" in der Kontoansicht (`RecoveryIssue.svelte`, nur bei `isAdmin`; Code nur im Speicher, einmal sichtbar), Seite `/consent` (`routes/consent/+page.svelte`: ruft `GET /oauth/authorize` mit der unveränderten Query auf, zeigt Anwendung, Rückkehrziel, Rechte und eigene Projekte, Zustimmung nur mit ausdrücklich gewähltem Projekt, Weiterleitung nur nach `safeRedirect`), Liste "Verbundene Anwendungen" mit Widerruf (`OAuthGrants.svelte`, `GET /oauth/grants`, `DELETE /oauth/grants/:id`). Helfer in `src/lib/oauth.ts`, API-Methoden in `api.ts` (OAuth-Pfade liegen außerhalb von `/v1`), Texte in `i18n/de.ts`, Dev-Proxy für `/oauth/` in `vite.config.ts`.
Prüfung: `npm run check` 0 Fehler, `npm test` 33 Tests grün (neu `tests/oauth.test.ts`), `npm run build` grün. E2E (`passkey-flow.spec.ts`, neuer Test "oauth consent page and grant management", Recovery-Ausstellung jetzt über die UI): 6/6 grün mit `--grep-invert attachment` gegen frischen Compose-Stack (Projekt `todo-e2e-pwa`, Ports DB 23406, S3 29190, Backend 28180, eigenes Image-Tag, PWA-Port 25273: `E2E_PORT=25273 BACKEND_URL=http://127.0.0.1:28180`; `RP_ORIGIN` des Backends muss zum PWA-Port passen). `playwright.config.ts` liest `E2E_PORT`.
Offen/Befunde: (1) Der Anhangs-E2E scheitert im Compose-Stack, weil das Backend Presigned-URLs mit `S3_ENDPOINT=http://s3:9090` ausgibt, die der Browser nicht erreicht (nicht durch diese Änderung verursacht). (2) Das Backend liefert unter `GET /oauth/authorize` mit `Accept: text/html` weiterhin seine eigene Minimal-Consent-Seite; die PWA-Seite `/consent` greift erst, wenn der Authorization-Endpunkt dorthin leitet bzw. PWA und Backend unter einem Origin laufen (Entscheidung offen). (3) Grant-Liste zeigt nur `client_id` (kein Clientname im Vertrag). (4) Kein Zustellkanal für Recovery-Codes. (5) Echter MCP-Client-Test des Consent-Flows steht aus.
Backend-Lücken laut PWA-Test: kein Nutzerverzeichnis (Einladung nur per Konto-ID), Teameinladungen ohne Teamnamen, Kommentarautoren anonym, Aufgabenliste ohne Planungsdaten, keine UI zum Ausstellen von Recovery-Codes.

## MCP-Erweiterung und Cleanup (26.10.2026, Branch `worktree-agent-a2ff174f123de35e1`)

Ziel: MCP um Kommentare, Fortschritt/Checkpoints (lesend) und Anhangsmetadaten erweitern, Cleanup-Kommando für abgelaufene Zeilen. Entscheidungen in ADR 0007 (Nachtrag).

Implementiert: Scopes `comments:write`, `attachments:read`, `agents:read`; Werkzeuge `list_comments`, `add_comment`, `get_progress`, `list_attachments`, `get_attachment` (`Sources/TodoKit/MCP/MCPController.swift`). `CommentService` (neu, `Collaboration/CommentService.swift`) wird von REST-Route und MCP gemeinsam genutzt. Kommando `App cleanup-expired` (`Maintenance/CleanupExpired.swift`). Vertrag `contracts/oauth-mcp.yaml` aktualisiert.

Geprüft: `swift test --scratch-path /private/tmp/claude-501/mcp-ext-build` (SQLite) 90 Tests, 15 übersprungen (MariaDB-only), 0 Fehler. MariaDB mit eigener Datenbank `TODO_TEST_DB=todo_test_mcpext TODO_TEST_MARIADB=1 swift test --no-parallel --scratch-path /private/tmp/claude-501/mcp-ext-build` gegen den laufenden Dev-DB-Container: 90 Tests, 2 übersprungen, 0 Fehler; Testdatenbank danach gelöscht. Neue Tests (`MCPExtensionTests`): Scope-abhängige Werkzeugliste, Kommentar-Idempotenz/-Konflikt, Übereinstimmung mit REST, Aktivität `Integration`, Scope-/Grant-/Live-Rollen-Schnitt (Entzug der Rolle, nicht freigegebenes Projekt), Anhangsmetadaten nur abgeschlossen, Fortschritt nur für Eigentümer, Cleanup (nur Abgelaufenes, Nachlauf, Batching, idempotent, Kommando ausgeführt) und paralleler Cleanup über zwei Replikate (MariaDB).

Grenzen: `get_progress` nur lesend (Runner-API bleibt einziger Schreibweg); kein Upload und keine Dateiinhalte über MCP; keine Fortschrittsscopes pro Projekt. Cleanup-Zähler zählt je Lauf ausgewählte Zeilen (überlappende Läufe können doppelt zählen); abgelaufene Anhangs-Uploads bleiben bei `cleanup-uploads`; kein Scheduler. Reale Claude-Code-Prüfung der neuen Werkzeuge nicht durchgeführt.

Nächster Schritt: Cleanup per Cron/Swarm-Job einplanen (BETRIEB), Consent-Oberfläche mit den neuen Scopes in der PWA, Browser-OAuth-Flow mit Claude Code abnehmen.

## Backend-Lücken aus PWA Etappe 2 geschlossen (26.10.2026)
Branch `worktree-agent-a7ed43fc5fadf363e`. Implementiert (Hauptrepo, keine neue Migration, keine Apple-Änderung):
1. Aktivität: `POST/PATCH /v1/tasks` (auch der `PlanningCompletionMiddleware`-Pfad), `PUT /v1/planning/tasks/{id}` und Wiederholungs-Nachfolger schreiben transaktional `activity_events` (`task.created`, `task.updated`, `task.status_changed`, `task.moved`, `task.planning_updated`; nur bei tatsächlicher Änderung, nicht bei 409). Agentenpfad: `agent.released/claimed/question/answered/resume/submit/stop/fail/accept/request_changes` (Akteur Run für Runner-Schritte, Person für Menschen); Heartbeat/Fortschritt/Checkpoint/Abgleich bleiben ohne Ereignis. Helfer in `Collaboration/Activity.swift` (`appendTaskChangeActivity`, `appendLockedActivity`; Sperrreihenfolge wie zuvor: Task-Zeile sperren, dann Sequenz). Projekt- und Freigabe-Routen erzeugen weiterhin keine Ereignisse (Ereignisse sind aufgabengebunden; Projekt-/Share-Ereignisse brauchen ein eigenes Modell, offen).
2. Namen: `Comment.authorName`, `Activity.actorName` (nur Person), `TeamMembership.displayName` in der Mitgliederliste; fehlt, wenn das Konto nicht mehr existiert.
3. Nutzersuche `GET /v1/users/search?q=&limit=` (`Sharing/DirectoryController.swift`): kein globales Verzeichnis; nur Personen mit bestehender Beziehung (angenommene Teamkollegen, vom Admin eingeladene Personen, Eigentümer sichtbarer Projekte, Personen-Grants der verwalteten Projekte), min. 2 Zeichen, max. 20 Treffer, nur `id` und `displayName`, ohne eigene Person. Erstkontakt weiterhin über Konto-ID. `GET /v1/team-invitations` liefert `teamName`.
4. `GET /v1/tasks` liefert je Aufgabe `planning` (`dueAt`, `plannedAt`, `priority`, `position`, `hasRecurrence`, `reminderCount`; Standardwerte ohne Planungszeile); andere Antworten enthalten das Feld nicht.
Verträge: `contracts/sharing.yaml`, `collaboration.yaml`, `openapi.yaml` (redocly: gültig, nur bekannte Warnungen). Tests: neue `BackendGapsTests` (3) und erweiterter Agententest (Aktivitätsreihenfolge/Akteure). Gesamtsuite: SQLite 86 Tests grün (14 übersprungen, MariaDB/S3-abhängig); MariaDB 12 (`TODO_TEST_DB=todo_test_gaps`, S3Mock) 86 Tests grün, 1 übersprungen. Grenzen: Last nicht gemessen (Suche lädt die Beziehungsmenge und filtert im Speicher; bei sehr vielen Nutzern SQL-Filter/Index nötig). Die PWA nutzt die neuen Felder noch nicht. Nächster Schritt: PWA anbinden (Namen, Suche, Teamname, Listenchips), Ereignisse für Projekt/Freigaben konzipieren.

## Sync (Backend)
Stand 26.10.2026, Worktree-Branch `worktree-agent-a607cdf11a910db3d` (nicht gepusht). ADR `docs/adr/0009-sync.md`, Vertrag `contracts/sync.yaml`, Code `Sources/TodoKit/Sync/`, Tests `Tests/TodoKitTests/SyncTests.swift`.
Umgesetzt: `GET /v1/sync/changes?cursor=c<n>&limit=` (lückenlose Sequenz unter `lockSharingGraph`, seitenweise, `hasMore`, 409 `cursor_ahead`, 400 `invalid_cursor`), Tombstones für gelöschte Projekte (inkl. Unterprojekte) und Aufgaben mit eingefrorener Leserschaft, `POST /v1/sync/mutations` (project/task create/update/delete, Idempotenz je Konto+`mutationID`, Versionskonflikt 409, `id_exists`/`id_deleted`/`mutation_id_reused`). Protokollierung als Fluent-Model-Middleware (in `configureDatabase`), daher auch für REST/MCP/Planung/Sharing. Rechteprüfungen aus `PlanningController` in `PlanningOperations` extrahiert und von REST und Sync gemeinsam genutzt; Task-Update läuft über `PlanningService.update` (Wiederholungslogik bleibt). Migration `CreateSyncSchema` (füllt Bestand als Upserts nach) - vor Betrieb `App migrate --yes`.
Prüfungen: `swift test --scratch-path /private/tmp/claude-501/sb-sync`: 88 Tests, 15 übersprungen (MariaDB), 0 Fehler. `TODO_TEST_DB=todo_test_sync scripts/test-mariadb.sh` (+S3Mock): 88 Tests, 1 übersprungen, 0 Fehler, inkl. gleichzeitiger Duplikate über zwei Replikate (genau eine Anwendung) und lückenloser Sequenz bei parallelen Schreibern. Nicht geprüft: Linux-Build, Client-Anbindung; `contracts/sync.yaml` ohne Linter und ohne Routen-Abgleich-Test.
Damals offen (Sichtbarkeitsereignisse inzwischen ergänzt, siehe Checkpoint 27.10.2026 unten): Rechteänderungen ohne Feedereignisse; weiterhin offen: Konto-Löschung ohne Tombstones; Aufbewahrung/Kompaktierung von `sync_changes`/`sync_mutations`; Leserschaftsermittlung O(Konten); Kommentare/Planung/Labels/Anhänge nicht im Feed. Nächster Schritt: Zugriffsänderungen als Feedereignisse, PWA-/Apple-Anbindung.

## Merge Sync-Strang in main (26.10.2026)
`worktree-agent-a607cdf11a910db3d` nach `main` gemergt. Konfliktauflösung: `PlanningOperations.createTask` schreibt jetzt `task.created` (REST und Sync); REST-`updateTask` behält `TaskSnapshot`/`appendTaskChangeActivity`; Sync-`task.update` läuft über `PlanningService.update` (schreibt ebenfalls Aktivität). Beide Konfigurationsschritte (`configureMaintenance`, `CreateSyncSchema`) aktiv. Neuer Test `testSyncMutationsEmitActivityEvents`. Gesamtsuite: SQLite 99 Tests (16 übersprungen), 0 Fehler; MariaDB (`todo_test_merge`, S3Mock) 99 Tests (1 übersprungen), 0 Fehler. Hinweis: REST-`updateTask` und `PlanningService.update` sind weiterhin zwei Implementierungen (letztere räumt beim Verschieben Abhängigkeiten/Meilensteine auf); Zusammenführen ist offen.

## Screenshots (27.10.2026)
Echte PWA-Screenshots (Desktop 1360x860, Mobil 390x844, deutsche Demo-Daten) liegen in `docs-site/screenshots/` und sind in `README.md` und `docs-site/index.html` eingebunden. Erzeugt mit `web/screenshots/capture.mjs` (Playwright/Chromium, virtueller Authenticator) gegen einen frischen Compose-Stack (Projekt `todo-shots`, Ports DB 23507, S3 29291, Backend 28281, `RP_ORIGIN=http://localhost:25373`, eigenes Image-Tag; Vite auf 25373 mit `BACKEND_URL`): `BASE_URL=http://localhost:25373 OUT_DIR=../docs-site/screenshots node screenshots/capture.mjs` in `web/`. Stack danach mit `down -v` entfernt. Mobil (28.10.2026 behoben): Aufgabenzeilen umbrechen auf 390 px (`flex-wrap`), Projektnavigation ist auf kleinen Viewports ein Schubfach (Schaltfläche "Menü", Overlay, schließt nach Auswahl); neue Mobil-Aufnahmen `projekte-mobil`, `heute-mobil`, `suche-mobil`, `teams-mobil`, `konto-mobil`. Playwright-Test "mobile 390px" in `web/e2e/passkey-flow.spec.ts` prüft Schubfach und fehlenden horizontalen Seitenüberlauf (Liste, Detail, Board, Heute, Suche, Teams, Konto); lokal mit isoliertem Stack grün (ohne den Anhangstest, der wegen S3-Presign-URL bekannt scheitert).

## Checkpoint 27.10.2026 (Veröffentlichung, CI, TestFlight, AASA)

- Repos public: MagicalWig34653/todo und MagicalWig34653/todo-apple (nur `main`; Historie auf noreply-Adresse umgeschrieben). Pages: https://magicalwig34653.github.io/todo/.
- CI grün (Backend SQLite + PWA) nach Linux-Fixes (Typprüfer-Timeout in VirtualAuthenticator, portabler Temp-Pfad in AttachmentTests). Docker publish nach ghcr.io/magicalwig34653/todo-backend grün. MariaDB-Suite läuft nur lokal.
- Swarm-Stack: ghcr-Image, externe DB/S3, `deploy/swarm/stack.env.example`.
- Backend liefert `/.well-known/apple-app-site-association` aus `AASA_APP_IDS` (404 wenn leer).
- Apple: App-ID `de.linolaske.todo` angelegt, signierter Export für TestFlight erfolgreich (nicht hochgeladen); App-Store-Connect-Eintrag vom Nutzer angelegt.
- Offen: Backend unter todo.linolaske.de betreiben (Nutzer), Upload des Builds, Passkey-Test auf Gerät, macOS-App-ID, Apple Etappe 2 (Codex-Job ohne Ergebnis).

## Sync-Sichtbarkeit – Auftrag 27.10.2026
Ziel: inkrementelle Upserts/Tombstones bei Freigaben, Teammitgliedschaft und Verschiebungen; persistentes Protokoll unter bestehender DB-Sperre. Hauptrepo `main`, Basis `5bec1c5`; vorhandene web/- und Screenshot-Änderungen bleiben erhalten. Kein Commit/Docker. Umsetzung und SQLite-SyncTests ausstehend, MariaDB nicht vorgesehen. Prozessabfrage durch Sandbox verweigert.

## Sync-Sichtbarkeit – Abschlusscheckpoint 27.10.2026

- Ziel erreicht: inkrementeller Abgleich bei Freigabe/Entzug, Teamannahme/-entfernung, Eigentum, Vererbung und Projekt-/Aufgabenverschiebungen. Rechte werden aus der DB über SharingAccess vor/nach der Mutation unter `lockSharingGraph` verglichen. Bestehende Protokoll-/Audience-Tabellen speichern Upserts und eingefrorene Entzugsempfänger transaktional; keine replikatlokale Zustandsabhängigkeit. Alternative Rechte und redigierte Elternreferenzen werden berücksichtigt.
- Implementierung: `SyncRecorder`, `SyncController`, `SyncModels`, zentraler Sharing-Schreibpfad; Regressionen in `SyncTests.swift`. Interner Ereignistyp `revoke`, extern weiterhin `delete`. Historische Entzüge werden bei erneutem Zugriff unterdrückt; nur physische Löschungen reservieren IDs. Vertrag `contracts/sync.yaml` Version 1.1.0 und ADR 0009 aktualisiert. Keine neue Schema-Migration; alle Replikate müssen den neuen internen Typ verstehen, bevor neue Ereignisse geschrieben werden.
- Hauptrepo `main`, HEAD `5bec1c5`; Änderungen uncommitted, kein Commit/Push/Deployment, Docker nicht aufgerufen. Apple-Repo unverändert. Fremde Änderungen unter web/ und docs-site/screenshots/ während der Arbeit beobachtet und erhalten.
- Prüfung: SQLite `swift test --filter SyncTests --scratch-path /private/tmp/claude-501/codex-sync` mit Umgebungs-/Buildoptionen unten: 10 Tests, 1 MariaDB-Test übersprungen, 0 Fehler. Vier neue Tests prüfen Teilbaumfreigaben, Entzug/erneute Freigabe mit Seitengröße 1 und zweiter App-Instanz, Team-/Direktrechte, Elternredaktion, REST-/Sync-Taskmoves, Projektmove, Vererbung, Eigentum und Rollback. Separates `swift build` erfolgreich. `contracts/sync.yaml` mit Ruby YAML geparst; `git diff --check` für die bearbeiteten Dateien ohne Befund.
- Reproduzierbarer Aufruf in dieser Sandbox: `TMPDIR=/private/tmp CLANG_MODULE_CACHE_PATH=/private/tmp/codex-clang-cache SWIFTPM_MODULECACHE_OVERRIDE=/private/tmp/codex-swift-cache swift test --disable-sandbox --skip-update --build-system native --filter SyncTests --scratch-path /private/tmp/claude-501/codex-sync`. Build mit denselben Optionen ohne Filter. Lokale `.build/checkouts`, `.build/repositories` und `workspace-state.json` wurden in den Scratch-Ordner kopiert, da Netzwerkzugriff nicht möglich war. Der unveränderte Erstaufruf scheiterte an Cache-Schreibrechten; SwiftBuild scheiterte beim Anlegen temporärer Assemblerdateien. Der native Build läuft erfolgreich (Deprecation-/Cache-Warnungen).
- Grenzen: MariaDB, echte konkurrierende Replikate, Linux, Clients und Last nicht geprüft; kein OpenAPI-Linter. Sichtbarkeitsvergleich scannt derzeit alle Projekte × Konten unter globaler Sperre. Keine offenen Fehler im geprüften Umfang. Keine eigenen laufenden Jobs mehr; systemweite Prozessabfrage war sandboxbedingt nicht möglich.
- Nächster Schritt: MariaDB-Konkurrenzabnahme und Client-Anbindung; anschließend Durchsatz messen und gegebenenfalls den Vergleich auf betroffene Teilbäume/Konten begrenzen. Aufbewahrung/Kompaktierung und Kontolöschung bleiben offen.

## Checkpoint 27.10.2026 (PWA Etappe 3: Planung, Meilensteine, Abhängigkeiten, Namen)
Neu in `web/` (Backend-Verträge `planning-ext.yaml`, `discovery.yaml`, `sharing.yaml`, `collaboration.yaml`, `openapi.yaml` unverändert genutzt):
- Aufgabendetails: Wiederholung (täglich/wöchentlich/monatlich, Intervall, Ende; Zeitzone der bestehenden Regel bleibt erhalten, neue Regeln nutzen die Browser-Zeitzone; ohne Fälligkeits-/Planungsdatum wird clientseitig abgelehnt) und Erinnerungen (hinzufügen/entfernen). PUT sendet nun den vollständigen Stand aus dem Formular. Erinnerungen werden nur gespeichert, keine Push-Zustellung (Hinweis in der UI).
- Abhängigkeiten je Aufgabe (`TaskDependencies.svelte`; Auswahl aus Aufgaben desselben Projekts; Zyklus -> 422 `dependency_cycle` mit deutscher Meldung). Meilensteine als Tab "Meilensteine" im Projekt (`MilestonesPanel.svelte`: anlegen mit Fälligkeit, Aufgaben zuordnen/lösen, Fortschritt "x von y erledigt", löschen).
- Aufgabenliste nutzt das neue `planning`-Objekt von `GET /v1/tasks`: Chips (Priorität, Fällig, Geplant, Wiederholt sich, Erinnerungen) direkt in der Liste; `TaskChips` ist strukturell typisiert (Board/Ansichten unverändert).
- Gespeicherte Filter: umbenennen und mit der aktuellen Suche überschreiben (`PATCH /v1/filters/{id}` mit Version).
- Namen: Kommentarautor (`authorName`), Aktivitätsakteur (`actorName`, nur Personen), Teammitglieder (`displayName`), Teameinladungen (`teamName`). Fallback auf "Andere Person"/ID, wenn das Konto fehlt.
- Nutzersuche `GET /v1/users/search` über `PersonPicker.svelte` bei Teameinladung und Projektfreigabe; Konto-ID-Eingabe bleibt als Rückfall (Erstkontakt, es gibt kein globales Verzeichnis). Grenze: die Freigabeliste zeigt Personen weiterhin mit ID (kein Endpunkt für Namen von Berechtigten).
- Texte in `i18n/de.ts`; neue Fehlertexte (`dependency_cycle`, `recurrence_requires_date`, 422-Rückfall).

Anhänge-E2E: Ursache war nicht die Presigned-URL (das Backend gibt keine Presigned-URLs aus; Upload läuft als PUT an `/v1/attachments/{id}/upload`, das Backend spricht intern mit S3), sondern dass `docker compose up backend` den `s3`-Dienst nicht startete (kein `depends_on`), das Backend meldete daher 502 `attachment_storage_failed`. Behoben durch `depends_on: s3` im Backend-Dienst in `compose.yaml`. Ein `S3_PUBLIC_ENDPOINT` wurde bewusst nicht eingeführt, solange keine öffentlichen S3-URLs ausgegeben werden.

Prüfungen: `npm run check` 0 Fehler, `npm run build` grün, `npm test` 46 Tests (neu `tests/etappe3.test.ts`), Playwright 10/10 grün gegen frischen isolierten Compose-Stack (Projekt `todo-webe2e3`, Ports DB 23607, S3 29391, Backend 28381, PWA 25473; danach `down -v`), davon neu: Wiederholung/Erinnerung/Abhängigkeit (inkl. Zyklus)/Meilenstein/Filter-Umbenennen+Überschreiben sowie zweites Konto (Einladung, Nutzersuche nach Beziehung, Teamname in Einladung, Kommentarautor und Akteur im Verlauf) und der Anhangstest. Nicht geprüft: Firefox/Safari, echte Geräte, Mobil-Layout der neuen Panels visuell, Erinnerungs-Zustellung, Wiederholungs-Nachfolger im Browser (nur Backend-Tests).
Nächster Schritt: Push-/Benachrichtigungszustellung für Erinnerungen, Namen in der Freigabeliste, Agenten-/Runner-Oberfläche in der PWA.

## PWA-UI-Redesign (27.10.2026)
Gestaltungsrichtung (nur Orientierung, kein Code/Asset/Text kopiert) vom Lesereferenzprojekt timetrack-pwa: Zinc-Token in OKLCH mit einem blauen Akzent, Inter Variable, lucide-Icons, feste Seitenleiste mit gruppierten Einträgen und aktivem Zustand in Akzent-Soft, schlanke Topbar, Seitenkopf (Titel plus Aktionen), Karten mit Rahmen und leichtem Schatten, Dashed-Leerzustände, zentrierte Auth-Karte. Eigene Umsetzung: `src/routes/layout.css` (Tokens hell/dunkel, `.dark`-Klasse), `src/lib/theme.svelte.ts` (System/Hell/Dunkel, Umschalter in der Topbar, Inline-Skript in `app.html` gegen Flackern), `Workspace.svelte` (Seitenleiste ab 768 px, darunter Schubfach plus Bottom-Navigation "Hauptnavigation": Heute, Suche, Menü, Teams, Konto), Projektseite mit Kopf, Breadcrumb-Pfad und Unterstrich-Tabs. Neue Komponenten von Hand im shadcn-Stil (CLI weiter unbrauchbar): `ui/badge`, `ui/select` (nativ gestylt), `ui/checkbox`; Button/Input/Textarea angepasst; App-Bausteine `app/PageHeader`, `app/EmptyState`, `app/Panel`, `app/AuthShell`. Neue Abhängigkeiten: `@lucide/svelte`, `@fontsource-variable/inter`. Funktionen und i18n-Schlüssel unverändert (neu: nav.*-Schlüssel für Navigation/Theme). E2E: Mobiltest nutzt jetzt die Bottom-Navigation für Heute/Suche/Teams/Konto.
Geprüft: `npm run check` 0 Fehler, `npm run build`, `npm test` 46 grün, Playwright 10/10 grün gegen frischen isolierten Stack (Projekt `todo-redesign`, Ports DB 23707, S3 29491, Backend 28481, PWA 25573, eigenes Image-Tag per Override-Datei; danach `down -v`). Screenshots in `docs-site/screenshots/` neu erzeugt (`capture.mjs` schließt jetzt die Details der ersten Aufgabe vor dem Planen). Nicht geprüft: Safari/Firefox, Dark-Mode flächendeckend (nur Login und Stichproben gesichtet), echte Geräte. Offen/klein: Einladungsformular im Teams-Panel (PersonPicker) ist leicht unausgerichtet; Dateiauswahl in Anhängen ungestylt.

## Darstellung (Konto) und Konto-Einstellungen (29.10.2026)
Referenz (nur gelesen, nichts kopiert): timetrack-pwa bietet Farbschema System/Hell/Dunkel (`tt.theme`), Akzentfarbe (21 Presets plus eigene Hex-Farbe, abgeleitete Tokens Primär/Vordergrund/Ink/Soft), Leuchteffekt Aus/Dezent/Mittel/Stark (`tt.glow`), "Transparenz reduzieren" (`tt.transparency`, nur gerätelokal) sowie Live-Vorschau; Konto-Werte (Schema, Akzent, Glow) werden über `/me/preferences` synchronisiert, Cache in localStorage, Abgleich beim Laden der Sitzung (ungesendete lokale Änderung gewinnt; Konto ohne gespeicherten Stand übernimmt einmalig einen angepassten lokalen Cache, sofern dieser nicht für ein anderes Konto geschrieben wurde). Eine Dichte-/Schriftgrößenoption gibt es dort nicht.
Umgesetzt (alle Optionen der Referenz): Bereich "Darstellung" in `AccountView` (`AppearanceSettings.svelte`), Store `src/lib/theme.svelte.ts`, Akzent-Logik `src/lib/theme/accent.ts`, Pre-Paint-Skript in `app.html` (`todo.theme`, `todo.glow`, `todo.transparency`, `todo.accent`; weitere Schlüssel `todo.accentId`, `todo.prefsOwner`, `todo.prefsPending`), `data-glow`/`data-transparency` und Tokens in `layout.css` (Transparenz reduziert auch bei `prefers-reduced-transparency`), Texte `appearance.*` in `de.ts`. Leuchteffekt wirkt auf Hauptschaltflächen, aktive Navigation und Fokus; Transparenz reduziert die Topbar-Unschärfe (es gibt in dieser PWA noch kein weiteres Glas).
Backend (neu): `GET/PUT /v1/me/preferences` (`Sources/TodoKit/Preferences`, Migration `CreateUserPreferences`, Tabelle `user_preferences`, je Konto eine Zeile, `version` des Dokuments, `revision` je Schreibzugriff, strikte Validierung inkl. 4-KiB-Grenze, Zeilensperre auf dem Konto). Gebunden an die eigene Sitzung (`requireUser`), fremde Konten nicht erreichbar; Vertrag `contracts/identity.yaml`. Migration vor Betrieb explizit ausführen (`App migrate --yes`). Last-write-wins, kein If-Match.
Prüfungen: `PreferencesTests` (5 Tests; Replikat-Konkurrenztest nur MariaDB): SQLite 5/4 ausgeführt 0 Fehler; MariaDB (`TODO_TEST_DB=todo_test_prefs`) 5/5; komplette SQLite-Suite 111 Tests, 17 übersprungen, 0 Fehler. Web: `npm run check` 0, `build` grün, vitest (neu `tests/theme.test.ts`), Playwright 11/11 (neuer Test im seriellen Ablauf von `passkey-flow.spec.ts`, weil der Bootstrap-Code nur einmal gilt) gegen isolierten Stack `todo-pref` (DB 24306, S3 29591, Backend 28581, PWA 25573, danach `down -v`). Screenshots `docs-site/screenshots/darstellung-hell.png` und `-dunkel.png` (E2E mit `APPEARANCE_SHOTS=<Ordner>`).
Grenzen: Bei frisch gestartetem Playwright-Dev-Server traten in einzelnen Läufen sporadische Fehler in anderen Tests auf (je ein anderer Test); mit vorgewärmtem, dauerhaft laufendem Vite-Server 8/8 grün, Baseline ohne die Änderung 4/4 grün; Ursache nicht abschließend geklärt (vermutet Cold-Start des Dev-Servers). Nicht geprüft: Safari/Firefox, echte Geräte, Apple-Client nutzt die Preferences noch nicht.

## Runner gegen echtes Backend (29.10.2026): Backend-Lücke gefunden und geschlossen
- Beim Ende-zu-Ende-Lauf des Mac-Runners (Apple-Repo, `TodoRunner`, echte `claude`-CLI) gegen einen isolierten MariaDB-Stack schlug `submit` mit HTTP 500 fehl: `Data too long for column 'result'`. Ursache: `.sql(.text)` erzeugt in Fluent/MariaDB `VARCHAR(255)`; SQLite erzwingt keine Länge. Betroffen waren `agent_jobs.scope/progress/result`, `agent_checkpoints.session_reference/next_step`, `agent_questions.prompt`, `agent_answers.value`, `agent_events.detail`, `runner_devices.label`, `project_runner_bindings.label`, `tasks.description`, `discovery_saved_filters.criteria`, obwohl der Vertrag bis 4000 Zeichen erlaubt.
- Fix: additive Migration `WidenLongTextColumns` (`AgentMigration.swift`, nur MariaDB/MySQL, `ALTER ... MODIFY` auf TEXT, `agent_jobs.result` MEDIUMTEXT, da bis 100 Einträge à 4000 Zeichen). Keine Datenumschreibung. Muss auf jedem MariaDB-Deployment einmal per `migrate --yes` laufen.
- Test `AgentLongTextTests` (Aufgabenbeschreibung, Umfang, Fortschritt, Checkpoint, Frage, Antwort, Ergebnis mit ~3990 Zeichen Mehrbyte-Text und 20 großen Referenzen): SQLite grün; MariaDB (`TODO_TEST_DB=runner_e2e_test`, eigener Container/Port) grün, ohne die Migration auf MariaDB rot (verifiziert). Zusammen mit `AgentTests` und `AgentMariaDBTests` (inkl. der zwei Konkurrenztests aus ADR 0008, bisher nie gelaufen): 13 Tests, 0 Fehler auf MariaDB.
- Nicht geprüft: komplette Suite auf MariaDB nach der Migration; andere `.sql(.text)`-Spalten außerhalb der obigen Liste gibt es nach Quelltextsuche nicht.
- Weiterer Befund (Vertrag, nicht geändert): Heartbeat nach bereits eingereichtem Lauf liefert 410 `run_ended` (korrekt); der Runner behandelt das jetzt still (Apple-Repo).

## Projektspalten (Backend, 29.10.2026)
Anforderung des Nutzers: Todoist begrenzt Projekte, deshalb hat er ein Projekt als Board missbraucht (Spalten = Projekte, Spalte „Projektideen“). Hier: **Projekte unbegrenzt, jedes Projekt mit eigenen Board-Spalten**. Ein zwischenzeitlicher Portfolio-/Stufen-Entwurf wurde verworfen (nie committet). Entscheidungen: `docs/adr/0011-projektspalten.md`. Vertrag: `contracts/project-columns.yaml`.

Implementiert unter `Sources/TodoKit/Columns`: Tabelle `project_columns` (name, optionale Farbe, `is_done`, dichte `position`, `version`), `tasks.column_id` (nullable) und `tasks.board_position`; Migration `CreateProjectColumns` (vor `CreateSyncSchema`; zusätzlich `ALTER TABLE tasks`, additiv). Routen: `GET/POST /v1/projects/{id}/columns`, `POST …/columns/template`, `PATCH/DELETE …/columns/{columnID}`, `GET /v1/projects/{id}/board`, `PUT /v1/tasks/{id}/column`; `POST /v1/tasks` akzeptiert `columnID`. Statuskopplung über `is_done`-Spalten, Spalten-Reset beim Projektwechsel, Sync-Feed `entityType=column`, MCP `list_columns` (`projects:read`) und `move_task_to_column` (`tasks:write`). Rechte über `ProjectAccess` (read lesen, edit schreiben, Fremdes 404).

Geprüft: `swift test` SQLite komplett grün (ColumnTests, 8 Tests, einer nur MariaDB); MariaDB (dev-DB `todo-dev-db-1`, eigene `TODO_TEST_DB=todo_test_cols`, `--no-parallel`): 120 Tests, 0 Fehler, 2 übersprungen (S3Mock-Tests ohne `S3_ENDPOINT`), darunter der Zwei-Replikate-Test mit 8 gleichzeitigen Verschiebungen (genau ein Gewinner) und parallelen Spalten-/Aufgaben-Anlagen (dichte Positionen). Nicht geprüft: Clients (PWA/Apple) kennen die Spalten noch nicht.

Offen/Nächste Schritte: PWA-Board-UI, Apple-Board, Sync-Mutationen für Spalten, optional MCP-Schreibwerkzeuge für Spalten (siehe ARBEITSPLAN).

## PWA-Umstrukturierung und Board (29.10.2026)
Ziel: PWA in der Struktur der nativen App (Todoist-Struktur, eigenes Design, keine fremden Namen/Assets/Texte). Umgesetzt in `web/src/lib/components`:
- **Seitenleiste** (`Sidebar.svelte`, `ProjectItem.svelte`): Kontomenü (Avatar, Darstellung, Abmelden), Glocke mit offenen Teameinladungen (Annehmen im Popover), Ein-/Ausklappen (Desktop, `todo.sidebarCollapsed`), hervorgehobenes „Aufgabe hinzufügen“ (Dialog `QuickAdd.svelte`, Kürzel `q`, mobil Rund-Button), Suche, Eingang (offen ohne Fälligkeit, wie Apple), Heute, Anstehend, „Filter und Etiketten“ (`FiltersLabelsView`, Daten aus Discovery-API, öffnet die Suche vorbelegt), „Mehr“ (Als Nächstes, Teams, Agenten, Aktivität, Konto), Favoriten, „Meine Projekte“ ohne Limit/Zähler mit verschachtelten, einklappbaren Projekten, farbigem `#` und offenen Aufgabenzahlen, Projekt anlegen (Dialog mit Elternprojekt), Teams-Abschnitt, „Hilfe & Ressourcen“. Mobil: Schubfach plus Bottom-Nav (Heute, Anstehend, Suche, Menü).
- **Projektseite** (`ProjectPage.svelte`): Brotkrumen und Werkzeugleiste im Header (Teilen = Dialog mit `SharingPanel`, Anzeige = Liste/Board, Sortierung, Gruppierung, Erledigte; Kommentare = nur Hinweis; Mehr = Favorit, Umbenennen, Meilensteine als Dialog), großer umbenennbarer Titel, Beschreibung inline. Liste mit Abschnitten = Projektspalten (`TaskPanel.svelte`, `listLogic.ts`), alle bisherigen Aufgabenfunktionen (Details, Planung, Anhänge, Kommentare, Abhängigkeiten, Kriterien) bleiben.
- **Board** (`ProjectBoard.svelte`, `boardLogic.ts`): `GET /v1/projects/:id/board`, Spalten-CRUD, `PUT /v1/tasks/:id/column`, Vorlage (Status / Kopie). Horizontal scrollende Spalten (mobil mit Snap), Karten (Prioritäts-Checkbox, Titel, Beschreibungsauszug, Etiketten, Fälligkeit), „Aufgabe hinzufügen“ je Spalte, „Spalte hinzufügen“, Spaltenmenü (Umbenennen, Farbe, Erledigt-Spalte, Nach links/rechts, Löschen mit `moveTo`), HTML5-Drag-and-drop für Karten (zwischen/innerhalb Spalten) und Spalten, Tastatur-/Touch-Alternative über Menü „Verschieben nach“ und „Nach oben/unten“. Optimistische Aktualisierung mit serialisierten Aufrufen, bei Fehler/409 Neuladen mit Hinweis. Projekt ohne eigene Spalten: schreibgeschützte virtuelle Statusspalten mit Hinweis, Vorlagenbuttons und Statuswechsel im Kartenmenü.
- **Provisorisch/localStorage (ERLEDIGT, siehe „PWA an Projektzustand angebunden“ unten; Text hier historisch)** (`todo.`-Präfix, `lib/localPrefs.ts`, nicht synchronisiert): Favoriten (`todo.favorites`), Projektbeschreibung (`todo.projectDescriptions`, Projekte haben im Backend kein Beschreibungsfeld), eingeklappte Knoten, Anzeigeoptionen je Projekt, Seitenleistenzustand. `/v1/me/preferences` kennt strikt nur `appearance`; Backend-Schema wurde nicht erweitert. Projektfarben sind aus der Projekt-ID abgeleitet (wie Apple), keine Backend-Farbe.
- Nicht umgesetzt (Backend fehlt): Projekte per Drag-and-drop umsortieren (keine Positions-API für Projekte), Projektkommentare, übergreifende Aktivitätsliste, Geräte-/Auftragsliste für Runner (Agenten-Seite kann nur einen Kopplungscode erzeugen), Sync-Mutationen für Spalten.
Prüfung: `npm run check` 0 Fehler, `npm run build`, vitest 69 Tests (neu `board`, `counts`, `list`), Playwright 13/13 gegen isolierten Stack (Projekt `todo-board`, DB 24811, S3 29811, Backend 28811, PWA 25811, Image frisch aus `main`, danach `down -v` und Image entfernt). Neuer E2E „board: …“: Statusmodus, Vorlage, Spalte anlegen, Aufgabe in Spalte, Verschieben per Menü, echtes Drag-and-drop mit Mausereignissen, Erledigt-Spalte setzt/entfernt Status, Spalte verschieben/umbenennen/färben, Spalte löschen mit Zielspalte, Persistenz nach Reload; 390-px-Test prüft Überlauf (Schubfach, Liste, Detail, Board, Heute, Anstehend, Suche, Teams, Konto) und horizontales Scrollen des Boards. Screenshots neu: `docs-site/screenshots/` (`board`, `board-mobil`, `seitenleiste` und alle bestehenden) über `web/screenshots/capture.mjs`.
Nicht geprüft: Safari/Firefox, echte Touch-Geräte (HTML5-DnD funktioniert dort nicht, daher Menü), Dark-Mode des Boards, Bildschirmleser, Spalten-Drag per Maus (nur Kartenzug automatisiert; Spaltenreihenfolge per Menü getestet), Etiketten auf Karten laden je Etikett eine Suche (bei vielen Etiketten teuer, Grenze 40).
Nächster Schritt: Apple-Board (ADR 0011), Backend-Felder für Favoriten/Projektbeschreibung/Projektfarbe/-reihenfolge, dann localStorage-Provisorien ablösen.

## Backend-Lücken für PWA und Apple geschlossen (30.10.2026)
Entscheidungen: `docs/adr/0012-projektzustand-je-konto.md`. Vertrag: `contracts/project-state.yaml` (neu), Ergänzungen in `openapi.yaml` (Project/Create/Update), `sync.yaml` 1.2.0, `agents.yaml`, `project-columns.yaml`. Code: `Sources/TodoKit/ProjectState/` (Modelle+Migrationen, `ProjectStateService`, `ProjectCommentService`, `ActivityFeed`, Controller), `Agents/AgentController` (Listen), `Sync/SyncController` (neue Mutationstypen), `Columns/ColumnService` (Client-ID), `MCP/MCPController`.
- **Projektbeschreibung/-farbe**: `description` (TEXT, ≤ 10 000 Zeichen) und `color` (`#RRGGBB`) im Projekt-DTO (plus `createdAt`), `POST/PATCH /v1/projects`, Sync-Mutationen, Feed, MCP `list_projects`.
- **Favoriten und Anzeigeeinstellungen je Konto**: `GET /v1/me/favorites`, `PUT/DELETE /v1/me/favorites/{projectID}`; `GET /v1/me/project-prefs[/{projectID}]`, `PATCH /v1/me/project-prefs/{projectID}` (`revision`, strikt). Bewusst eigene Ressource statt `/v1/me/preferences` (siehe ADR). Projekt-DTO trägt `isFavorite`, `favoritePosition`, `position`.
- **Projektreihenfolge**: je Konto (ADR 0012), `PUT /v1/projects/{id}/position {index, parentID?, version?}`; Umhängen braucht `manage` + `version`; Sync-Mutation `project.position`.
- **Projektkommentare**: `GET/POST /v1/projects/{id}/comments`, `PATCH/DELETE …/{commentID}`, Idempotency-Key, Rollen wie Aufgabenkommentare, Projektereignisse.
- **Aktivitätsfeed**: `GET /v1/activity?projectID=&limit=&before=`. **Runner-Listen**: `GET /v1/agents/devices`, `GET /v1/agents/jobs?projectID=&taskID=&state=&limit=&before=` (waren nicht vorhanden).
- **Spalten offline/MCP**: Sync-Mutationen `column.create|update|delete`, `task.move_column`; MCP `create_column`, `rename_column`, `delete_column`.
- Migrationen (additiv, vor Betrieb `App migrate --yes`): `AddProjectDetails` (zwei `ALTER` auf `projects`, vor `CreateSyncSchema`), `CreateProjectState` (`project_user_state`, `project_comments`, `project_comment_idempotency`, `project_activity_events`, am Ende).
- Geprüft: `ProjectStateTests` (10 Tests, davon ein MariaDB-Zweireplikat-Test mit gleichzeitigen Reorders/Favoriten und gleichem Idempotency-Key). Gesamtsuite SQLite: 130 Tests, 19 übersprungen, 0 Fehler. MariaDB (`TODO_TEST_DB=todo_test_gaps`, S3Mock, `--no-parallel`): 130 Tests, 1 übersprungen, 0 Fehler. Vertrag: YAML geparst, `ContractTests` grün. Nicht geprüft: Linux-Build lokal (CI), Clients.
- Offen: PWA/Apple anbinden und `localStorage`-Provisorien (Favoriten, Beschreibungen, Anzeige) mit einmaligem Import ablösen; Projektkommentare/-aktivität nicht im Sync-Feed und MCP; Reorder ist O(Geschwister) unter globaler Sperre.

## Checkpoint 30.10.2026 (Swarm-Setup-Skript)

- `deploy/swarm/setup.sh` (Wizard: Vorprüfung, Domain/RP, AASA, DB/S3 extern, Secrets, Deploy, Rollout- und Health-Prüfung; Optionen `--dry-run`, `--reconfigure`, `--non-interactive`, `--answers-file`), gemeinsame `deploy/swarm/lib.sh` mit `update.sh`. Doku: docs/BETRIEB.md „Erstinstallation mit setup.sh“.
- Verifiziert: shellcheck sauber; Trockenläufe; echter Single-Node-Swarm auf Colima (zwei Läufe, idempotent, Rollout 2/2, Health und AASA 200 aus dem Replikat), danach vollständig aufgeräumt.
- Nicht verifiziert: Health über echte öffentliche Domain/Ingress, echte S3-Schlüssel, `--swarm-init`, interaktive Secret-Eingabe, verkürzte Wartezeiten auf einem Swarm.

## Checkpoint 30.10.2026 (Anhänge in der Datenbank, S3 optional – ADR 0013)
Nutzerentscheidung: S3 darf nicht verpflichtend sein. Umgesetzt: Protokoll `AttachmentStore` mit `DatabaseStore` (Standard; Tabelle `attachment_blobs`, 1-MiB-Blöcke `LONGBLOB`, FK-Kaskade) und `S3Store` (nur bei `ATTACHMENT_STORAGE=s3`); Spalte `attachments.storage` je Zeile; `ATTACHMENT_MAX_BYTES` (Standard 10 MiB, 1024..128 MiB); Range-Support (206/416) beim Download/Preview; Admin-Befehl `App attachments migrate-storage --from s3|database --to database|s3 [--dry-run] [--delete-source]`. Migration `AddAttachmentBlobStorage` (additiv; Bestandszeilen = `s3`). Vertrag `contracts/attachments.yaml` ergänzt. Infrastruktur ohne S3: `compose.yaml` (`s3` nur Profil `s3`, kein `depends_on`), Swarm-`stack.yaml` ohne S3-Secrets, S3 als Overlay `deploy/swarm/stack.s3.yaml` (von `swarm-deploy.sh` bei gesetztem `S3_ENDPOINT` ergänzt), `setup.sh` fragt S3 nur bei `ATTACHMENT_STORAGE=s3`, Smoke ohne S3. Docs: ADR 0013, ADR 0002/0006 Status, ENTSCHEIDUNGEN 15, BETRIEB (Abschnitt Anhang-Speicher, Rollout), README, ARCHITEKTUR.
Befund beim Test: `DELETE` auf `attachment_blobs` über leeren Schlüsselbereich verursachte unter MariaDB Gap-Lock-Deadlocks bei parallelen Uploads; behoben (Löschen nur, wenn Zeilen existieren).
Geprüft (real): `swift test` SQLite 139 Tests, 20 übersprungen, 0 Fehler; `TODO_TEST_DB=todo_test_attstore scripts/test-mariadb.sh` MariaDB 12.3 139 Tests, 2 übersprungen, 0 Fehler (inkl. Mehrreplikat-Upload/-Abschluss parallel, Blöcke, Range, Größenlimit, Prüfsumme/Manipulation/fehlender Block, Cleanup/Abbruch-Blobs, migrate-storage in beide Richtungen mit In-Memory-Ersatz für S3). Linux-Docker-Image gebaut, auf frischer MariaDB migriert, Backend ohne S3 gestartet (`/health/ready` 200), Tabelle/Spalte per `SHOW` geprüft. `docker stack config` für Stack allein und mit S3-Overlay gültig; `setup.sh --dry-run` für `database` und `s3` geprüft; shellcheck (-S warning) sauber; docs-site-Build grün.
Nicht geprüft: echter S3-/S3Mock-Lauf (S3-Test übersprungen ohne `S3_ENDPOINT`), `migrate-storage` gegen echtes S3, vollständiger Swarm-Smoke (`scripts/swarm-smoke.sh`) nach der Änderung, Last/große Dateien, CI nach Push (siehe Commit).
Rollout: `App migrate --yes` (additiv). Bestehende S3-Installationen: `ATTACHMENT_STORAGE=s3` setzen, wenn neue Uploads in S3 bleiben sollen, oder `attachments migrate-storage --from s3 --to database` ausführen; siehe BETRIEB.md.

## PWA an Projektzustand angebunden (30.10.2026)
ADR 0012 (Abschnitt „PWA-Anbindung“). Code: `web/src/lib/projectState.ts` (Abbildung Server/UI, Revisionswiederholung, Altimport), `projectTree.ts` (Geschwisterordnung `position, createdAt, id`, Drop-/Schrittplanung), `workspace.svelte.ts` (Favoriten aus dem Projekt-DTO, `prefs`, `setDisplay` optimistisch und je Projekt serialisiert), `api.ts` (neue Endpunkte), Komponenten `ProjectComments.svelte`, `ActivityView.svelte`, `AgentsView.svelte`, `ProjectItem.svelte`, `ProjectPage.svelte`, `Sidebar.svelte`.
- **Favoriten**: `PUT/DELETE /v1/me/favorites/{id}`; Reihenfolge aus `favoritePosition`. **Beschreibung**: inline, speichert beim Verlassen per PATCH (leer löscht). **Farbe**: Farbwähler im Projektmenü (zehn Farben plus „Automatisch“ = von der ID abgeleitet), überall über `workspace.colorOf`. **Anzeige** je Projekt über `project-prefs` (Revision, bei `revision_conflict` einmal mit frischer Revision erneut). **Altimport** einmalig beim Start, Schlüssel danach gelöscht; nur `todo.collapsedProjects` und `todo.sidebarCollapsed` bleiben lokal.
- **Seitenleiste**: Drag-and-drop (Drittel: davor/danach = eigene Reihenfolge, Mitte = unter das Projekt hängen, braucht `manage`), Menü „Nach oben/unten“ und „Verschieben nach …“; Zyklus 422 mit eigener Meldung.
- **Kommentare** (Projektseite, Dialog): Liste mit Autorennamen und Zeit, anlegen (mit `Idempotency-Key` je Text), bearbeiten (nur Autor), löschen (Autor oder `manage`); schreibgeschützt ohne `comment`-Rolle. **Aktivität**: unendliche Liste über `nextCursor`, Projektfilter, deutsche Bezeichnungen je `kind` (unbekannte fallen auf „Ereignis (kind)“ zurück). **Agenten**: Geräteliste (Status, Bindings mit Projektnamen, aktive Läufe) und Auftragsliste (Statusfilter, Weiterblättern) neben dem Kopplungscode.
- Geprüft: `npm run check` 0 Fehler, `npm run build` grün, vitest 87 Tests (neu `tests/projectstate.test.ts`), Playwright gegen isolierten Stack (Projekt `todo-pwastate`, DB 24911, S3 29911, Backend 28911, PWA 25911, Image frisch aus `origin/main` (01b0cc6); Ergebnis 18/18; danach `down -v`, Image entfernt). Neue E2E: Serverzustand und Altimport, Beschreibung/Farbe/Anzeige inkl. Revisionskonflikt, Sortier-DnD und Menü, Zyklusmeldung, Projektkommentare mit zweitem Konto, Aktivitätsfeed (zweite Seite, Filter), Agentenseite (Kopplung, Binding, Auftrag, Filter); 390-px-Prüfung um Kommentar-Dialog, Agenten und Aktivität erweitert.
- Behoben nebenbei: `ProjectPage` lud bei jedem Prefs-Update die Aufgaben neu (Detailzustand ging verloren); Effekte hängen jetzt an einem primitiven `viewMode`.
- Grenzen: Touch-Geräte sortieren per Menü (HTML5-DnD); Aktivitäts-/Kommentarlisten ohne Live-Aktualisierung; Projektkommentare nicht im Sync/MCP (Backend); Agentenseite zeigt, bindet/gibt aber keine Aufträge frei (Gerät widerrufen und Binding anlegen fehlen im UI); Apple-Client noch nicht angebunden.
- Nächster Schritt: Apple an `project-state.yaml` anbinden; UI für Binding/Gerät widerrufen/Freigabe von Aufträgen.
CI-Nachweis (Anhänge, Commit 645b99c): CI, Pages und Docker publish grün. Der erste CI-Lauf scheiterte einmalig in `ProjectStateTests.testActivityFeedAggregatesFiltersPagesAndHidesForeignEvents` (7 statt 6 Einträge, fremder Test, vermutlich zeitabhängig/flaky, nicht von Anhängen berührt); der Wiederholungslauf war grün. Ursache offen.

## Steuerzentrale, Agentenhandbuch, Fragen/Reviews/Fortschritt/Builds (30.10.2026, ADR 0014)
Anforderung des Nutzers: Agenten arbeiten ausschließlich über das Kanban-Board; Überblick (Steuerzentrale) mit laufenden Features + Fortschritt, allen offenen Fragen, Build-Screenshots, Reviews, Updates (Kanban, optional Liste).
- Implementiert (Backend + MCP, Branch `command-center`, Vertrag `contracts/command-center.yaml`, Handbuch `docs/agent-manual.md` v1.0.0, eingebettet via `scripts/embed-agent-manual.sh` nach `Sources/TodoKit/MCP/AgentManualContent.swift` – nach Handbuchänderung ausführen, Test prüft Aktualität): `get_manual`/`todo://manual`/`GET /v1/manual`, `get_project_structure` + Agent-Briefing (`project_agent_briefs`), Spaltenvorlage `agent_workflow`, Fragen (`task_questions`, Spiegelung der Runner-Fragen), Features/Unteraufgaben/Fortschritt (`task_workflow`, `task_progress_notes`), Reviews (`task_reviews`, Runner-Spiegel), Build-Artefakte (`build_artifacts` über den Anhangsdienst), `GET /v1/command-center`, 22 neue MCP-Werkzeuge mit Beschreibungen/Feldschemas, MCP `instructions` + Ressourcen, Scope `attachments:write`. Migration `CreateCommandCenter` (additiv).
- Tests: `CommandCenterTests` (Workflow, Rechte/Grant, Konkurrenz zweier Agenten, Runner-Spiegel, Build-Upload), `AgentManualTests` (Handbuch nennt jedes Werkzeug, jedes Feld beschrieben). Gesamtsuite SQLite grün; MariaDB (eigene DB `todo_test_cc`, S3Mock) gezielt MCP/Agent/Column/Contract/OAuth/CommandCenter: 44 grün. Volle MariaDB-Suite scheiterte an vollem Datenträger des Docker-Volumes (Fehler 28), nicht am Code.
- Grenzen: kein Sync-Feed für Fragen/Reviews; Aggregat lädt alle offenen Aufgaben der sichtbaren Projekte (kein SQL-Voraggregat); Runner-Review-Annahme ändert den Aufgabenstatus nicht (wie bisher); PWA/Apple-Clients fehlen.
- Screenshots neu (`docs-site/screenshots/`, `capture.mjs` um Projektkommentare, Aktivität, Agenten erweitert: `projektkommentare.png`, `aktivitaet.png`, `agenten.png`; übrige neu erzeugt und angesehen). Die neuen Bilder sind noch nicht in README/docs-site eingebunden.

## PWA: Steuerzentrale "Überblick" (30.10.2026, ADR 0014)
Ziel: Backend-API der Steuerzentrale in der PWA nutzbar machen. Stand: gebaut, getestet, auf `main`.
- Code in `web/`: `src/lib/commandCenter.ts` (Logik: Lane-Reihenfolge, Fortschrittsanzeige, Antwortprüfung, Update-Gruppen, gemerkte Ansicht `todo.commandCenterView`, Refresh-Intervall 30 s), `api.ts` (Typen/Methoden: `commandCenter`, `listQuestions`, `answerQuestion`, `listReviews`, `decideReview`, `taskContext`, `projectStructure`, `getAgentBrief`, `putAgentBrief`, vorhandenes `applyColumnTemplate`), Komponenten `CommandCenter.svelte` (Bereiche Board/Offene Fragen/Reviews/Updates, Kanban und Liste mit Filtern lane/kind/hasQuestion/sort und "Mehr laden", Detaildialog), `overview/OverviewCard`, `QuestionAnswer` (Optionen als Buttons, sonst Freitext), `ReviewDecision` (Annehmen/Änderungen anfordern, Notiz bei Änderungswunsch Pflicht), `CardDetail` (`/tasks/{id}/context`), `AgentBriefPanel` (Briefing mit Versionsprüfung, Button "Standard-Spalten für Agenten anlegen"). Einstiege: Seitenleiste "Überblick" (Zähler = offene Fragen + fällige Reviews, Abruf bei Start/Sichtbarkeit/alle 60 s) und Tab "Überblick" auf der Projektseite (Projekt mit Unterprojekten, Tab "Aufgaben" bleibt Standard). Aktualisierung per Fokus/Sichtbarkeit/Intervall und nach jeder Aktion (kein Sync-Feed). Texte `cc.*` in `i18n/de.ts`.
- Verhalten/Befunde: Die Spaltenvorlage geht backendseitig nur für Projekte ohne eigene Spalten (409 `columns_exist`); die UI deaktiviert den Button bei vorhandenen Spalten und nennt fehlende Rollen. Briefing schreiben verlangt `manage`; ohne Recht kommt die Standardmeldung "Dafür fehlt dir die Berechtigung". Ansichtswahl liegt gerätelokal (localStorage), nicht im Konto. `builds[]` der Aggregatantwort (nach Build gruppiert) wird noch nicht als Galerie gezeigt; Karten/Detail zeigen die Vorschauen.
- Geprüft: `npm run check` 0 Fehler, `npm run build` grün, vitest 100 Tests (neu `tests/commandcenter.test.ts`: Fortschritt, Lanes, Fragen-Deduplizierung, Antwort-/Review-Regeln, Update-Gruppen, gemerkte Ansicht, API-Anfragen). Playwright 19/19 gegen isolierten Stack (Projekt `todo-pwacc`, DB 24611, Backend 28611, PWA 25611, Image `todo-pwacc-backend:local` frisch aus `main`; danach `down -v`, Image entfernt). Neuer E2E "command center": Daten per API (Claim, Fortschrittsnotiz, Fragen mit/ohne Optionen, Reviews, Blockade, Build-Screenshot über Anhang + `/v1/builds`), Kanban Standard mit 6 Lanes, Fortschritt/Agent/letzter Stand/Build-Bild (naturalWidth), Antwort per Option im Bereich "Offene Fragen", Freitext auf der Karte, Review ohne Notiz abgewiesen, mit Notiz angefordert, Annehmen im Bereich "Reviews" (Karte wandert nach Erledigt), Listenansicht + Filter + gemerkt nach Reload, Updates, Detaildialog, Projekt-Tab, Briefing speichern/Reload, Standard-Spalten, 390 px ohne Seitenüberlauf. Screenshots `docs-site/screenshots/ueberblick-{kanban,kanban-dunkel,liste,fragen,updates,projekt,briefing,mobil}.png` (E2E mit `CC_SHOTS=<Ordner>`); noch nicht in README/docs-site eingebunden.
- Nicht geprüft: Safari/Firefox, echte Geräte, Briefing-Versionskonflikt im Browser (Logik vorhanden, nur Code), Rollen ohne `manage`/`edit` im Browser, Last mit vielen Karten, Runner-Fragen/-Reviews (Spiegel) im Browser, nachträgliches Aktualisieren bei Fokus (nur Code). Beobachtet: Der Test "activity page: infinite list" schlug in einem frischen Lauf einmalig fehl (Feed blieb bei 30 Einträgen) und war in drei weiteren Läufen sowie im Lauf ohne meine Änderungen grün; vermutlich zeitabhängig, Ursache offen.
- Nächster Schritt: Screenshots in README/docs-site einbinden; Build-Galerie aus `builds[]`; Apple-Ansichten (`contracts/command-center.yaml`); Consent-Oberfläche für Scope `attachments:write`.

## Volle MariaDB-Suite (30.10.2026)
- `scripts/test-mariadb.sh` (eigene DB `todo_test_mdbfull`, ohne S3): 148 Tests, 2 übersprungen (S3/optional), erster Lauf 1 Fehler, danach behoben und einzeln 3x grün.
- Fehler: `ColumnTests.testConcurrentMovesAndColumnCreationAcrossReplicas` war ein Testfehler (der Gewinner der 8 gleichzeitigen Moves konnte in Spalte c1 landen, dann hatte c2 10 statt 11 Tasks); alle Moves zielen jetzt auf c2.
- Echter Bug: `GET /v1/questions` und `/v1/reviews` (und `force` bei Release) lasen `req.query[Bool.self, at:] ?? default`; Vapor liefert dafür bei fehlendem Parameter `false` statt nil, der Default `includeSubprojects=true` griff nie. Jetzt `boolQuery` (nil bei fehlend, 400 `invalid_<key>` bei ungültig). Test `testQuestionsAndReviewsIncludeSubprojectsByDefault`.

## Checkpoint 30.10.2026 (deploy-Branch)
Quellfreier Branch `deploy` für den Serverbetrieb (`git clone --branch deploy --depth 1`). Inhalt: `deploy/swarm/{setup,update,lib,healthcheck}.sh`, `stack.yaml`, `stack.s3.yaml`, `stack.env.example`, `scripts/{swarm-deploy,backup-db,restore-db,db-common}.sh`, `docs/BETRIEB.md`, `.gitignore`, `README.md` (Quellen von README/.gitignore: `deploy/branch/`). Kein LICENSE im Hauptrepo vorhanden. Erzeugt durch `.github/workflows/deploy-branch.yml` (Push auf main mit Pfadfilter oder manuell; ein Commit je Sync, lineare Historie, kein Force-Push, Actions per SHA gepinnt). Geprüft: Workflow-Lauf erfolgreich, frischer Klon, `setup.sh --dry-run --non-interactive --answers-file` und `update.sh --dry-run --env-file` laufen, shellcheck ohne Warnungen (mit `-x`). Offen: neue Abhängigkeiten der Betriebsskripte müssen manuell in Dateiliste und Pfadfilter des Workflows; BETRIEB.md verweist auf `docs/ARCHITEKTUR.md`, das im Branch fehlt; echter Server-Klon nicht getestet.

## Checkpoint 30.10.2026 (PWA im Backend-Image, ADR 0015)
Ziel: `https://todo.linolaske.de/` lieferte nur JSON-404, weil das Image die PWA nicht enthielt. Stand: umgesetzt, auf `main`.
- Dockerfile: Node-Stage (`node:22.21.1-bookworm-slim`, `npm ci`, `npm run build`), Build nach `/srv/web`, `WEB_ROOT=/srv/web`; neue `.dockerignore`. Backend: `Sources/TodoKit/Web/WebRootMiddleware.swift` (Einstellung `WEB_ROOT`, in `registerWebRoot()` als letzte Registrierung in `routes`). Echte Routen zuerst; reservierte Präfixe (`v1 mcp oauth .well-known health apple-app-site-association docs openapi`) nie von der Platte/ohne SPA-Fallback; Fallback nur GET/HEAD mit `Accept: text/html`; Traversal 400/404; Dotfiles 404; Cache `immutable` nur unter `/_app/immutable/`, sonst `no-cache`. Service Worker lässt nun auch `/oauth`, `/mcp`, `/.well-known`, AASA unberührt. PWA-API-Basis ist relativ (`/v1`), same-origin ohne Konfiguration.
- Geprüft: `WebRootTests` (8) + AASA/Settings/Health SQLite grün; `npm run check` 0 Fehler, vitest 100; Image gebaut (508 MB), im Container `/` und `/inbox` 200 text/html, `/v1/nope` JSON-404, Traversal 400, `/_app/version.json` 200; Playwright-E2E (neu: `E2E_BASE_URL` in `web/playwright.config.ts` überspringt Vite) 19/19 gegen das Image (SQLite im Container, Port 28955). Ein früherer Lauf hatte einmal einen Fehler im Test "project comments panel" (Zeitverhalten, im Wiederholungslauf grün). Image/Container danach entfernt.
- Nicht geprüft: MariaDB im Image-Lauf, Reverse Proxy/TLS auf dem echten Server, Docker-publish-Dauer in CI, Safari/Firefox, Service-Worker-Update im Browser.
- Nächster Schritt: nach Docker-publish `deploy/swarm/update.sh` auf dem Server ausführen; `curl -sI https://todo.linolaske.de/` prüfen.

## Checkpoint 30.10.2026 (Multi-Arch-Image)
- Workflow `docker-publish.yml` auf amd64 + arm64 umgestellt (native Runner, Digest-Push, Merge-Job; neue Actions per SHA gepinnt: upload-artifact v4.6.2, download-artifact v4.3.0). Lauf auf `main` grün (ca. 11 min), Tag `sha-8cf77e5`; `edge` und `sha-8cf77e5` haben denselben Index-Digest mit beiden Plattformen. `update.sh --dry-run` findet den sha-Tag (lib.sh unverändert).
- Lokal geprüft: arm64-Image startet auf Colima, `--help` und `/health/live` ok.
- Nicht geprüft: echter Pull/Rollout auf dem gemischten Swarm, amd64-Image gestartet, Lauf mit `v*`-Tag (semver/latest), MariaDB im arm64-Container.
- Nächster Schritt: `deploy/swarm/update.sh` auf dem Server ausführen.

## Checkpoint 30.10.2026 (PWA-Icons)
- Ziel: PWA ohne Icon installierbar/erkennbar machen, ohne neues Design. Umgesetzt: `web/scripts/build-icons.mjs` (Sharp, `SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node web/scripts/build-icons.mjs` im Repo-Root) leitet aus den SVG-Ebenen in `design/icon/` ab: `web/static/favicon.svg` (Vektor, Dunkel-Variante per `prefers-color-scheme` aus `icon.json`), `favicon.ico` (32/48, PNG-Einträge), `icon-192.png`, `icon-512.png`, `maskable-512.png` (Motiv in der Sicherheitszone, volle Hintergrundfläche), `apple-touch-icon.png` (180, deckend). Ausgaben sind eingecheckt; Sharp ist keine Projektabhängigkeit. Keine Monochrom-Variante (Motiv ist mehrstufig, kein Bedarf).
- `manifest.webmanifest`: `id`/`scope` `/`, `lang` de, Icons (any 192/512, maskable 512, SVG), `theme_color`/`background_color` `#ffffff` (entspricht dem Hell-Token `--background`, vermeidet Splash-Flackern). `app.html`: `rel=icon` (svg + ico), `apple-touch-icon`, `theme-color` hell `#ffffff` / dunkel `#09090b` per `media`.
- Auslieferung geprüft per Code: Service Worker precacht `assets` (neue Dateien automatisch), `WebRootMiddleware` liefert `.ico`/`.svg`/`.png`/`.webmanifest` mit passendem Content-Type und `no-cache`; ein fehlendes `/favicon.ico` (Accept ohne `text/html`) bekommt 404 statt SPA-HTML.
- Tests: `web/tests/icons.test.ts` (vitest: Manifest-Dateien existieren, PNG-Größen, ICO 32/48, apple-touch ohne Alpha, app.html-Links), `web/e2e/icons.spec.ts` (HTTP 200, Content-Type, Größen, kein SPA-Fallback für `/favicon.ico`). `npm run check` 0 Fehler, vitest 104, `npm run build` grün, Playwright 22/22 gegen isolierten Compose-Stack (Projekt `todo-icons-e2e`, danach `down -v`). Zwei frühere Läufe scheiterten einmal am Aktivitäts-Test (Feed >30 Einträge, vermutlich flaky); Wiederholung und Baseline ohne Änderungen waren grün.
- Nicht geprüft: Installation auf echten Geräten (Chrome/Safari), Maskable-Darstellung in echten Masken, E2E gegen das gebaute Image mit den neuen Icons (CI-Image folgt).

## Checkpoint 30.10.2026 (OAuth-/MCP-Issuer, ADR 0016)
- Fehler: Produktion lieferte in der gesamten OAuth-/MCP-Discovery `http://localhost:28080`, weil `OAUTH_ISSUER` nirgends gesetzt wurde. Fix: `AppSettings.oauthIssuer`/`oauthResource` (OAUTH_ISSUER, sonst RP_ORIGIN wenn nicht loopback, sonst Dev-Standard), Logwarnung bei Loopback-Issuer in `--env production`; `stack.yaml`, `stack.env.example`, `setup.sh` angepasst; alte Env-Dateien mit nur `RP_ORIGIN` funktionieren ohne Änderung. Details und Sofortmaßnahme: ADR 0016, BETRIEB.md (Abschnitt OAuth-/MCP-Issuer).
- Tests: `OAuthIssuerTests` (SQLite) plus bestehende Suite (161 Tests, 0 Fehler). Real geprüft: lokales Image in isoliertem Compose-Projekt `todo-issuerchk` (eigene Ports, `RP_ORIGIN=https://todo.example.test`, danach `down -v`): Discovery, `WWW-Authenticate`, DCR, authorize (PKCE S256, `resource`) mit Consent per Sitzungs-Bearer (Sitzung per SQL angelegt, kein Passkey), `iss` im Redirect, token (falsche Resource localhost: 400), `POST /mcp tools/list` mit Bearer: 29 Tools. Grenzen: kein echter MCP-Client, kein TLS/Reverse Proxy.
- Hinweis: Docker-VM war voll (0 Byte frei); `docker builder prune` (nur Build-Cache) schaffte Platz.
- Offen: nach Rollout des neuen Images müssen Clients neu verbinden (alte Grants tragen die localhost-Resource).

## Checkpoint 30.10.2026 (Produktname Todolino, ADR 0017)
- Sichtbarer Produktname ist jetzt **Todolino** (nur Anzeigename, Hauptrepo). Geändert: PWA (Titel, Manifest, i18n `app.name`, Favicon-Titel, Icon-Skript), WebAuthn `RP_NAME`/Standard in `Settings.swift`, OAuth-Zustimmungsseite, MCP `serverInfo.name`, Agentenhandbuch (neu eingebettet via `scripts/embed-agent-manual.sh`), Vertragstitel, README/AGENTS/CLAUDE/Vorlagen, docs-site (`build.mjs`), Deploy-/Design-READMEs, `docs/PRODUKT.md`, `docs/AGENTEN-UND-MCP.md`, `docs/ENTSCHEIDUNGEN.md` (Nr. 16), ADR 0017.
- Unverändert (technisch): Repo-/Ordnernamen, Bundle-IDs, `TodoKit`/`Todo`-Package, Image `ghcr.io/magicalwig34653/todo-backend`, Stack-/Secret-/Env-Namen (`todo_*`, `TODO_*`), DB-Namen, `todo.*`-Speicherschlüssel, Domain, API-Pfade, `todo://manual`, Kanban-Spalte „Todo“, `RP_ID`.
- Tests: `swift test` (SQLite) grün, `npm run check` 0 Fehler, vitest 104, `npm run build`, docs-site-Build grün, Playwright 22/22 gegen isolierten Stack (`todo-rename-e2e`, danach `down -v`).
- Offen: Apple-Repo separat umstellen (Anzeigename, Bundle-Display-Name, Texte). Produktions-`RP_NAME` in bestehenden Env-Dateien ggf. auf `Todolino` setzen.

## Projekt-Onboarding und Aktualität (31.10.2026, ADR 0018)

- Stand: Backend (MCP-Prompts `setup_project`/`sync_project`/`session_start`, Repository-Bindung, `import_plan`, `record_sync`, Aktualität in der Steuerzentrale, Scope `projects:write`), Claude-Code-Plugin (`claude-plugin/`, Marketplace `.claude-plugin/marketplace.json`) mit Skills und Hooks, Anleitung `docs/CLAUDE-CODE-EINRICHTUNG.md`, Handbuch 1.1.0.
- Geprüft: SQLite-Gesamtsuite grün; `ProjectSyncTests`, `AgentManualTests`, OAuth/MCP/CommandCenter auf MariaDB (DB `todo_test_onboard`) grün; `claude plugin validate` für Plugin und Marketplace; lokale Installation in temporärem `CLAUDE_CONFIG_DIR` (3 Skills, 3 Hooks, MCP-Server `plugin:todolino:todolino`, "Needs authentication" gegen den echten Server); `claude-plugin/tests/test-hooks.sh` (22 Prüfungen); `scripts/onboarding-e2e.sh` im Modus `sqlite` (echtes HTTP, OAuth mit PKCE, MCP-Aufrufe, Beispielrepo, Import zweimal idempotent, fresh, nach 4 simulierten Tagen stale) 22/22 grün.
- Nicht geprüft: E2E gegen Compose-Stack/MariaDB (Docker-Disk voll: `no space left on device`, Aufräumen alter Images wurde von der Berechtigungsprüfung verweigert; Modi `compose` und `devdb` des Skripts bleiben ungeprüft), Hooks im laufenden Claude-Code-Lauf, interaktiver OAuth-Flow der CLI, Verhalten bei Account-Wechsel.
- Nächster Schritt: Docker-Platz schaffen und `scripts/onboarding-e2e.sh` im Modus `compose` laufen lassen; PWA-Anzeige des Sync-Zustands.

## Checkpoint 31.10.2026 (Sync-Aufbewahrung, Kontolöschung, Cleanup-Scheduler, ADR 0019)
- Umgesetzt: (1) `Sync/SyncRetention.swift`: `SYNC_RETENTION_DAYS` (90, 0 = aus) löscht Tombstones + eingefrorene Audiences, ersetzte Upserts und `sync_mutations` älter als die Frist, behält den neuesten Upsert lebender Objekte (c0 bleibt vollständig); Aufbewahrungsboden in `sync_counter` (ID `…0004`), `GET /v1/sync/changes` antwortet bei `0 < cursor < Boden` mit **410 `cursor_expired`** (Boden wird nach dem Lesen der Zeilen geprüft). Migration `AddSyncRetentionSchema` (Indizes, Bodenzeile), registriert nach `CreateSyncSchema`. (2) `Maintenance/AccountDeletion.swift` + `App delete-account <id> --yes`: Besitz über Modelle löschen (Tombstones), Personen-Freigaben entfernen, Konto löschen, Sichtbarkeitsdifferenz aufzeichnen; eine Transaktion. Bestehende Entzugswege (Team-Entfernung, Freigabe, Eigentümer, Verschieben) waren bereits abgedeckt. (3) `Maintenance/CleanupScheduler.swift`: Lifecycle-Task nur bei `serve`, Lease-Zeile in `maintenance_leases` (atomares `UPDATE`, DB-Uhr, 30 min Lease, Wiederholung 5 min nach Fehler), `CLEANUP_INTERVAL_MINUTES` (360, 0 = aus); `/health/ready` zeigt informativ `maintenance`. Neue Env-Variablen in Settings, `stack.yaml`, `stack.env.example`; BETRIEB-Abschnitt; Vertrag `sync.yaml` 1.3.0 (410), `openapi.yaml` Health.
- Geprüft (real): `swift test` SQLite, neue `SyncRetentionTests` (8): Retention mit 100 Tage alten Zeilen, 410 für alten Cursor (Eigentümer und Gast), c0-Vollstand, frischer Tombstone bleibt, Idempotenz, Retention aus, Kontolöschung (Gast/Eigentümer, Fremder erhält nichts), Scheduler mit 4 Replikat-Apps parallel (genau ein Lauf, danach alle übersprungen), Lease-Übernahme nach Ablauf, Fehlerlauf (Tabelle umbenannt) bleibt ohne Wirkung auf Readiness, Serve-Erkennung, Settings.
- Nicht geprüft: MariaDB-Lauf der neuen Tests (siehe unten), Scheduler im echten Swarm-Rollout, Last mit großen Protokolltabellen, Client-Seite von 410.
- Offen/Nächster Schritt: PWA/Apple behandeln 410 `cursor_expired` (Cache des Kontos verwerfen, ab c0 neu laden); optionale Selbstbedienungs-Route zum Konto löschen; MariaDB-Lauf `TODO_TEST_DB=todo_test_retention scripts/test-mariadb.sh --filter SyncRetentionTests`.

## Checkpoint 31.10.2026 (PWA: Sync-Aktualität, Agenten-Aktionen, Live-Refresh, Playwright-Projekte)
- Umgesetzt (nur `web/`): (1) Sync-Aktualität: Chip „Abgleich aktuell / veraltet (n Tage) / nie abgeglichen“ im Projektkopf des Überblick-Tabs, in der Konto-Übersicht Liste der Projekte mit Filter (Braucht Aufmerksamkeit/Veraltet/Nie/Aktuell/Alle), Zähler `summary.staleProjects`, Detail über `GET /v1/projects/{id}/sync` (letzte Zusammenfassung, repoRef, Autor) und Schwelle `staleAfterDays` per `PUT` (1-365, Bearbeiten-Recht laut Vertrag; Server entscheidet, 403 wird als Hinweis angezeigt). Dateien: `src/lib/syncState.ts`, `components/overview/Sync{Chip,Detail,List}.svelte`, `CommandCenter.svelte`, `api.ts`.
- (2) Agenten-Seite: Gerät widerrufen (`DELETE /v1/agents/devices/{id}`, Inline-Bestätigung), Projekt mit Gerät verbinden (`POST /v1/agents/bindings`, Repository-Schlüssel = UUID vom Runner), Auftrag freigeben (`POST /v1/agents/jobs`, Idempotenz-ID bleibt bis Erfolg gleich, taskRevision = Task-Version), Auftrag abbrechen (`POST /v1/agents/jobs/{id}/stop`, Inline-Bestätigung). Logik in `src/lib/agentsLogic.ts`.
- Backend-Lücken (bewusst nicht gebaut): kein Endpunkt zum Widerrufen/Löschen einzelner Bindungen (nur indirekt über Geräte-Widerruf; UI weist darauf hin); Repository-Plätze eines widerrufenen Geräts lassen sich nicht administrativ freigeben (agents.yaml nennt es offen); Auftragsliste liefert keine taskID/taskRevision, daher Freigabe nur über die Aufgabenauswahl der Seite, nicht aus der Aufgabe heraus.
- (3) Live-Aktualisierung: `src/lib/liveRefresh.ts` (Fokus, Sichtbarkeit, 30 s, nur sichtbar, keine Überlappung, Fehler still). Task-/Projektkommentare ersetzen die Liste nur bei Änderung und nie während einer Bearbeitung; Aufgaben-Verlauf setzt neue Einträge vorne ein; Aktivitätsseite fügt neue Einträge nur ein, wenn oben gelesen wird, sonst Schaltfläche „n neue Einträge anzeigen“ (kein Springen der Scroll-Position).
- (4) `playwright.config.ts`: Projekte chromium, firefox, webkit (Ausführung später: `npx playwright install firefox webkit`, dann `--project=<name>` je einzeln gegen frischen Stack); passkey-flow überspringt Nicht-Chromium (CDP-Authenticator). CI-Hinweis als Kommentar in `ci.yml`. Flake-Analyse „activity page: infinite list“: Ursachen waren fester window-Scroll ohne Fallback (IntersectionObserver kann je Engine ausbleiben) und `count() > 0` direkt nach Filterwechsel (konnte noch die ungefilterte Liste sehen). Jetzt `toPass` mit Scroll plus Klick auf „Mehr laden“ und `waitForResponse` auf die gefilterte Anfrage.
- Dark-Mode-Board: Test prüft, dass jedes `:root`-Farbtoken auch in `.dark` definiert ist und Board-/Überblick-/Agenten-Komponenten keine festen Palettenfarben nutzen. Kein DOM-Komponententest (kein jsdom im Projekt, keine neue Abhängigkeit).
- Geprüft (real): `npm run check` 0 Fehler, `npm run build`, `npx vitest run` 125 Tests grün (neu `tests/syncAndLive.test.ts`, `tests/agents.test.ts`; API mit gemocktem fetch, Timer-Tests für Live-Refresh).
- Nicht ausgeführt: alle Playwright-E2E (Docker-VM voll); neuer Test „sync freshness chips, threshold edit, agent revoke/stop UI“ und der überarbeitete Test „activity page: infinite list“ sind ungeprüft; Firefox/WebKit nie gelaufen; keine visuelle Prüfung (hell/dunkel/mobil) im Browser.
- Nächster Schritt: Docker-Platz schaffen, E2E-Suite in Chromium laufen lassen und die beiden Tests bestätigen, danach Firefox/WebKit-Läufe.

## Checkpoint 31.10.2026 (Sync: Planung und Labels, ADR 0020, Vertrag sync.yaml 1.4.0)
- Umgesetzt (Backend, additiv): Task-Upserts im Feed tragen `planning`; neue Entität `label` (konto-privat, mit `taskIDs`, Tombstones nur an den Besitzer); neue Mutationen `task.planning`, `label.create/rename/delete`, `task.label_add/label_remove`; Migration `BackfillLabelSync` (muss mit `App migrate --yes` laufen); Middleware `SyncLabelMiddleware`/`SyncLabelLinkMiddleware`; `PlanningService.put(expectedVersion:)`; REST-PUT der Planung erzeugt jetzt ein Task-Upsert. Details: `docs/adr/0020-sync-planung-und-labels.md`.
- Geprüft (real): `swift test` SQLite, gesamte Suite grün; neue `SyncPlanningLabelTests` (5): je Mutation Erfolg, Idempotenz (gleiche mutationID), Versionskonflikt, Rechte (read-only 403, Fremder 404, Labels privat), Feed/Tombstones, Aufgabenlöschung aktualisiert Label, Retention/410 unberührt, Ruby-YAML-Check des Vertrags. ContractTests grün.
- Nicht geprüft: MariaDB (Docker-VM voll), Apple-Client-Anbindung.
- Apple-Client: Feed `task.planning` lesen; Outbox-Typen `task.planning` (version, dueAt, plannedAt, priority, recurrence, reminders = vollständiger Ersatz), `label.create/rename/delete`, `task.label_add/remove` (labelID); `entityType: label` verarbeiten; bei Aufgaben-Tombstone Label-Verknüpfungen lokal entfernen.

## Checkpoint 31.10.2026 (APNs-Testknopf und Mailversand, ADR 0024)

**Gebaut (Backend):** `POST /v1/push/test` (eigene Geräte, generische Nachricht, Ergebnis je Gerät `sent|failed|revoked` ohne Token, `409 push_disabled`, 1 Test je 10 s). Mailversand: eigener SMTP-Client auf SwiftNIO/NIOSSL (`Sources/TodoKit/Mail/`, STARTTLS/TLS, AUTH PLAIN/LOGIN, Timeouts, keine neuen Fremdpakete; swift-nio/-ssl nur direkt deklariert), `MailConfig` (`MAIL_ENABLED`, `SMTP_*`, `SMTP_PASSWORD_FILE`, `MAIL_FROM[_NAME]`, Startvalidierung), Tabellen `user_emails`, `email_verifications`, `mail_outbox` (Migration `CreateMailSchema`), Worker mit Lease/Backoff/Dedupe, Double-Opt-In (`/v1/me/email`, `/v1/email/confirm`), Test-Mail, Recovery-Code per Mail (`sendEmail` an `POST /v1/identity/accounts/{id}/recovery`, Klartext mit Warnhinweis, siehe ADR 0024), `/health/ready` mit `mail`. **PWA:** Karten „Benachrichtigungen“ (Serverstatus, Geräte mit Widerruf, Kategorien, Testknopf mit Ergebnis) und „E-Mail“ (Adresse, Bestätigung, Test-Mail, Status) unter Konto > Allgemein, Haken „per E-Mail senden“ im Recovery-Formular, Seite `/confirm-email`, Prefill auf `/recover#code=`. **Deploy/Doku:** `stack.mail.yaml`, `stack.env.example`, `setup.sh` Schritt E-Mail (shellcheck ohne Warnungen), deploy-Branch-Workflow, `docs/MAIL-EINRICHTUNG.md`, `PUSH-EINRICHTUNG.md` (Testknopf), `BETRIEB.md`, `contracts/mail.yaml`, `push.yaml`, `identity.yaml`, ADR 0024, docs-site-Seite.
**Geprüft:** SQLite `MailTests` + `SMTPClientTests` (33 Tests: Konfig, Format, Bestätigung, Enumerationsschutz, Rate-Limits, Outbox/Lease/Backoff/Dedupe/Ablauf, Recovery-Mail, Push-Test, SMTP-Dialog gegen Fake-Server) grün; vitest, svelte-check 0 Fehler, build grün; Playwright `e2e/mail.spec.ts` (Chromium, natives SQLite-Backend, lokaler SMTP-Sink `web/scripts/smtp-sink.py`, gefälschter APNs-Schlüssel) 3/3: Push-Karte inkl. Testknopf, Bestätigung, Test-Mail, Recovery-Mail, mobil 390 px. docs-site-Build ohne Warnungen.
**Nicht geprüft:** echter SMTP-Anbieter, echter APNs-Versand, MariaDB, Firefox/WebKit. **Offen:** Einladung per Mail (Einladungen haben keine Empfängeradresse), Benachrichtigungs-/Zusammenfassungsmails.

## Checkpoint 31.10.2026 (Konfiguration über die PWA, Backend, ADR 0025)

**Ziel:** Betriebseinstellungen durch Admins in der PWA statt nur per Env/Docker-Secret. **Nutzerentscheidung:** Reihenfolge **Umgebung > PWA (Datenbank) > Standard**; gesetzte, nicht leere Variable = gesperrt.

**Gebaut (Backend, `Sources/TodoKit/ServerSettings/`):** Registry (`SettingsRegistry`, 38 Einstellungen in 9 Kategorien mit Typ, Grenzen, Standard, deutschem Text, `secret`, `hotReload`); Tabellen `server_settings` (Wert, Version, Geheimnis-Blob, `key_id`, Fingerabdruck) und `server_settings_audit` (nie Werte); Auflösung `SettingsResolver` (Env nicht leer > DB > Standard; `AppSettings.fromEnvironment` nutzt sie, alte Env-Installationen unverändert); AES-256-GCM mit `SETTINGS_ENCRYPTION_KEY[_FILE]` (+ `_PREVIOUS`), AAD = Einstellungsschlüssel, Befehl `todo-app settings rotate-key --yes`; `SettingsRuntime` (Start: Env + DB, bei ungültiger DB-Konfiguration Fallback auf Env; Poll alle ~10 s über `(Schlüssel, Version)`; Hot-Reload von Mail-Transport, APNs-Sender, Live-/Identity-Limits, Passwort-Login, Speicher/S3, Instanzname, App-IDs über `Locked<…>`-Boxen); Mail-/Push-Worker laufen immer. API (`contracts/admin-settings.yaml`): `GET /v1/admin/settings`, `PUT/DELETE /v1/admin/settings/{key}` (Version, 409 `version_conflict`, `setting_locked`, `encryption_key_missing`; 422 `invalid_setting`/`setting_dependency`/`setting_required`), `GET …/audit`, `POST …/test/{mail|apns|storage}`, `GET /v1/admin/users`, `PUT /v1/admin/users/{id}/admin` (letzter Admin geschützt). `GET /v1/capabilities` additiv `instanceName`. Deploy: Overlays `stack.settings.yaml`/`stack.settings-previous.yaml`, `setup.sh` Schritt „Konfigurationsschlüssel“ (und schreibt Standardwerte nicht mehr in die Env-Datei), Stack-/Compose-Dateien `${X:-}` statt `${X:-standard}`, `stack.env.example`, deploy-Branch-Dateiliste. Doku: `docs/KONFIGURATION.md`, ADR 0025, BETRIEB, MAIL-/PUSH-EINRICHTUNG, docs-site.

**Getestet (SQLite):** 16 neue Tests `ServerSettingsTests` (Auflösung/Env-Sperre/leere Env, Geheimnisse verschlüsselt und nie ausgeliefert, ohne Schlüssel nicht speicherbar, Rotation, Rechte 401/403, Audit, Versionskonflikt, Validierung inkl. Abhängigkeiten, Hot-Reload auf zweiter Instanz für Mail und APNs, Neustart-Einstellungen, Fallback bei ungültiger DB-Konfiguration, Test-Aktionen, letzter Admin); gesamte Suite 254 Tests, 0 Fehler (20 übersprungen: MariaDB/S3). `setup.sh --dry-run --non-interactive` geprüft. **Ungeprüft:** MariaDB (Zeilensperren, Unique-Konflikt beim gleichzeitigen Anlegen), echter SMTP/APNs/S3 über die Oberfläche, Mehrreplika-Betrieb im Swarm.

**Offen / nächster Schritt:** PWA-Verwaltungsbereich `/einstellungen/verwaltung/<kategorie>` (Formulare aus der Registry, Herkunftsbadge, Sperrhinweis, „wirkt nach Neustart“, Geheimnisfelder, Test-Knöpfe, Änderungsprotokoll, Konflikthinweis, Playwright mit smtp-sink, Screenshots); Admin-Benutzerliste in der PWA; Änderungsbenachrichtigung statt Polling; Anzeige „läuft noch mit altem Wert“.

## Checkpoint 31.10.2026 (Konfiguration über die PWA, Oberfläche, ADR 0025)

**Gebaut (PWA):** Verwaltungsbereich im Einstellungs-Hub (nur Admins), je Kategorie ein aus `GET /v1/admin/settings` generiertes Formular: `/einstellungen/verwaltung-mail|push|speicher|anmeldung|limits|live|aufraeumen|instanz|apple` und `verwaltung-server` (Schlüsselstatus, nur per Umgebung einstellbare Werte, Änderungsprotokoll). Abweichung vom Auftrag: Pfade folgen der flachen Hub-Konvention (`verwaltung-<bereich>`), nicht `verwaltung/<kategorie>`. Felder nach Typ, Herkunftsbadge (Umgebung/Datenbank/Standard), gesperrte Felder mit Hinweis auf die Variable, „wirkt nach Neustart“, Geheimnisfelder („gesetzt“, Fingerabdruck, „Ändern“, nie Klartext), Zurücksetzen, Test-Knöpfe (Mail, Push, Speicher), Konflikthinweis bei fremder Änderung, mobil, i18n (`de-admin-settings.ts`). Speichern sendet nur Geänderte, „einschalten“ zuletzt. Code: `web/src/lib/adminSettings.ts`, `components/settings/Server*.svelte`. Die alten Platzhalterseiten für Mail/Push/Speicher (AdminInfo) sind ersetzt.

**Getestet:** Vitest 219 Tests, svelte-check 0 Fehler, `npm run build`; Playwright `e2e/server-settings.spec.ts` (8 Tests, Chromium, natives SQLite-Backend mit smtp-sink: Abhängigkeitsfehler, Mail ohne Neustart einschalten und Test-Mail im Sink, Geheimnis nie im DOM/API, Umgebung sperrt, Neustart-Kennzeichnung, Zurücksetzen, Konflikt, Änderungsprotokoll, Nicht-Admin sieht Bereich nicht und bekommt 403, mobil ohne Überlauf) alle grün; `settings-hub.spec.ts` angepasst (Server-Seiten, 25 Karten), der Claude-Code-Test darin scheitert in der Dev-Server-Umgebung (Vite leitet `/.well-known` nicht weiter), unabhängig von dieser Änderung. Screenshots: `docs-site/screenshots/verwaltung-server-*.png`.

**Offen:** Admin-Kontenliste mit Admin-Rolle in der PWA (API `GET /v1/admin/users`, `PUT …/admin` steht), Anzeige „läuft noch mit altem Wert“, MariaDB-Lauf, echter SMTP/APNs/S3.

## Checkpoint 2.11.2026: MCP-Planung Stapel 2 (codex@mcp-s2)

- Ziel/Auftrag: Board `68F792B7-833C-45DE-9812-79752DF79C5C`, elf Planungstools, gemeinsame REST-Fachpfade, Tests, lokaler Commit ohne Push. Repository Backend/PWA, Branch `worktree-agent-aac1025bcab6b48b6`; Apple unverändert.
- Implementiert: `MCPPlanningTools.swift`, `PlanningToolService.swift`; minimale Registrierung, Bestätigungsaktion `delete_milestone`, REST delegiert extrahierte Fachlogik. Abhängigkeiten protokollieren Hinzufügen/Entfernen für REST und MCP. Scopes unverändert, keine Migration. Details/Parameter in MCP-PARITAET, Vertragsliste oauth-mcp ergänzt.
- Prüfstand: neue `MCPPlanningToolsTests` 10/10 grün (Scope-/Grant-/Rollenmatrix für alle elf Tools, Datum/Erinnerungen/Wiederholung, Version, Patch/Sync, REST-Listenparität, Blocker/Zyklus, Meilensteine, Bestätigung/erneute Grantprüfung). Tests zuerst geschrieben; Teststart zunächst durch Cacheberechtigungen und fehlendes GitHub-DNS blockiert (kein fachlicher Rot-Nachweis vor Implementierung). Lokale unveränderte Swift-Abhängigkeiten in eigenen Scratch-Pfad kopiert; nativer Build mit beschreibbaren Cache-/TMPDIR-Pfaden erfolgreich. YAML-Vertrag und `git diff --check` grün. Vollsuite beendet: 336 Tests, 20 übersprungen, 7 Fehlermeldungen in 6 Tests, 310 bestanden. Ausschließlich Sandbox-Portfehler (`bind`, EPERM): `AttachmentUploadAuthOrderTests.testInvalidTokenIsRejectedBeforeBodyLimitOrBuffering` (2 Meldungen inkl. UnsupportedOperation beim Aufräumen) und alle 5 `SMTPClientTests`. Dies ist kein SMTP-Last-Flake. Alle übrigen Tests einschließlich PlanningExt/Planning, SyncPlanningLabel, ActionRequest, AgentManual und Contract grün. Kein eigener Server gestartet; Prozessinventar `ps` von Sandbox verweigert. Keine eigenen laufenden Jobs.
- Board-Grenze: claim_task/post_progress sind im Toolkatalog dieser Sitzung nicht verfügbar, keine Anmeldung/Secrets umgangen, kein Review angefordert. Hauptsession muss Fortschritt nachtragen.
- Reproduzierbar: `TMPDIR=/private/tmp/claude-501/codex-s2/tmp CLANG_MODULE_CACHE_PATH=/private/tmp/claude-501/codex-s2/module-cache SWIFTPM_MODULECACHE_OVERRIDE=/private/tmp/claude-501/codex-s2/module-cache swift test --build-system native --disable-sandbox --skip-update --scratch-path /private/tmp/claude-501/codex-s2`; gezielt zusätzlich `--filter MCPPlanningToolsTests`. Logs außerhalb des Repos: `/private/tmp/codex-s2-test.log`, `/private/tmp/codex-s2-full.log`. Der Standard-SwiftBuild scheiterte ebenfalls an gesperrten temporären Compilerpfaden; nativer Build ist erfolgreich.
- Übergabe: Code, Tests und Doku liegen vollständig, aber **uncommittet** auf dem genannten Worktree-Branch vor. `git add` und `git commit -m 'Add MCP planning tools with shared REST operations'` scheiterten beim Erzeugen von `/Users/linolaske/Documents/Code Projekte/PhpstormProjects/todo/.git/worktrees/agent-aac1025bcab6b48b6/index.lock` mit `Operation not permitted` (gemeinsames Git-Verzeichnis außerhalb des beschreibbaren Worktrees). Früheres Staging der drei neuen Swift-Dateien gelang; der Index enthält deren damaligen Zwischenstand, deshalb vor Commit alle zwölf betroffenen Dateien explizit erneut stagen. Kein Commit erzeugt, kein Push. Übertragbarer vollständiger Patch gegen HEAD: `/private/tmp/codex-s2.patch`. Keine Vertrags-/Migrationsfolgen außer additiver Tool-Liste in oauth-mcp. Hauptsession: Board nachtragen, Merge/Review, Handbuch einmal gesammelt aktualisieren und dessen Dokumentationstest anschließend wieder allein aufs eingebettete Handbuch ausrichten (aktuell prüfen nur die elf Planungstools MCP-PARITAET). Anfangsbestand „48 Tools“ im Paritätsplan beschreibt die Ausgangslücken und muss bei der Gesamtintegration aller Stapel aktualisiert werden.
- Nächster konkreter Schritt: Hauptsession staget alle zwölf geänderten Dateien und committed sie mit Schreibzugriff auf das gemeinsame Git-Verzeichnis, anschließend Board nachtragen und vollständigen Testlauf außerhalb der Socket-Sandbox nachholen; Linux/MariaDB bleiben ungeprüft (kein Docker laut Auftrag).

## Checkpoint 3.11.2026: MCP Stapel 8 (Einstellungen, Admin lesend)

- Branch worktree-agent-a852ebd64f92295ed: `MCPAccountTools.swift` (get/update_settings, get/update_notification_prefs, get_connection, list_users, list_invitations), Scopes account:read/account:write/admin:read, `PreferencesController.save` extrahiert. Tests `MCPAccountToolsTests` (6) grün.
- Offen: Handbuch, Versionssprung, embed (Hauptsession); list_notifications und mark_notification_read mangels Posteingang nicht umgesetzt. Details: docs/MCP-PARITAET.md "Umgesetzt: Stapel 8".

## Checkpoint 3.11.2026: Swarm-Platzierung (claude-code@swarm-placement)

- Branch `swarm-placement` (Worktree `.claude/worktrees/swarm-placement`), lokal committed, kein Push. Neu: `deploy/swarm/placement.sh` (Validierung + generiertes Overlay), `backend-pinned` in `stack.yaml` (0 Replikate Standard, Overlay-Zeilen in allen fünf Overlays), `swarm-deploy.sh` (Erststart/Migration/Final-Deploy setzen pinned-Replikate), `lib.sh` (exakter Dienstname in `wait_for_rollout`, `wait_for_pinned_rollout`), `update.sh`/`setup.sh` (Warten, Variablen-Rückschreiben), Workflow-Dateiliste, `stack.env.example`, BETRIEB.md "Platzierung", `scripts/test-placement.sh`.
- Entscheidung: `EXCLUDE_LABEL` und `PLACEMENT_*` gelten nicht für `backend-pinned` (wie form-backend).
- Geprüft: `scripts/test-placement.sh` (Validierung, Overlay-Inhalt, `docker compose config` mit/ohne Variablen, mit s3-Overlay), `bash -n` aller Skripte. **Nur Syntax geprüft, nie gegen Swarm gelaufen:** `swarm-deploy.sh`-Abläufe, `lib.sh`-awk-Match, `update.sh`/`setup.sh`-Änderungen, Scale-down durch Entfernen von `PINNED_NODE`.
- Offen: Lauf auf einem Test-Swarm (`scripts/swarm-smoke.sh`), Proxy-Upstream bei `BACKEND_PINNED_PORT`.

## Checkpoint 11.11.2026: Board darf nicht veralten (Karte 5ECBF57C)

- Stop-Hook (Plugin 1.8.0): `claude-plugin/scripts/stop.sh` erinnert einmal je neuem Arbeitsstand (Fingerprint aus HEAD, `git status --porcelain --untracked-files=all`, `diff --shortstat`) statt einmal pro Sitzung; Board-Aktivität nach der letzten Arbeit unterdrückt die Erinnerung; `stop_hook_active` verhindert Schleifen; `TODOLINO_STOP_MAX` Standard 20 (0 = unbegrenzt). Tests: `sh claude-plugin/tests/test-hooks.sh` (135 ok, 0 FAIL).
- Server (Handbuch 1.18.0): verwaiste Ansprüche (in_progress, Anspruch, > 24 h ohne Lebenszeichen aus Notiz, Kommentar, Aktivität, Runner-Event, claimedAt): Felder `orphaned`/`lastSignOfLifeAt`, `summary.orphanedClaims`, Filter `orphaned=true|false` (REST + MCP), nie automatische Freigabe. Migration `AddSignOfLifeIndexes`. Verträge: command-center 1.2.0, oauth-mcp 1.1.0, openapi 0.2.0.
- Geprüft: `swift test` auf main@106abdf: 465 Tests, 20 übersprungen, 0 Fehler, Exit 0; unabhängiger Verifier (kein Blocker, Auflagen umgesetzt).
- Offen: MariaDB nicht ausgeführt; Chunking > 400 nicht eigens getestet; UI-Anzeige (web/) und Board-Gärtner stehen aus; Deploy nur durch Lino.

## Checkpoint 11.11.2026: Tagesbericht (Karte ACFC922E)

- `GET /v1/daily-brief` und MCP `get_daily_brief` (Scope `tasks:read`, Handbuch 1.19.0, command-center 1.3.0, push 1.1.0): Abschnitte waiting, orphaned, stale, running, done nach Vorrang, `format=line` ≤ 200 Zeichen; Tagesgrenze UTC (keine Kontozeitzone). Push-Kategorie `daily_brief` (Standard aus), `dailyBriefHour` (Standard 8, Migration `AddPushDailyBriefHour`), höchstens eine Zeile je Konto und UTC-Tag, 6 h Lookback.
- Geprüft: `swift test` auf main: 488 Tests, 20 übersprungen, 0 Fehler, Exit 0; DailyBriefTests (22) und PushTests (15) laut Worker auch auf MariaDB grün; unabhängiger Verifier ohne Blocker.
- Offen: Apple-Clients/PWA zeigen die Einstellung nicht (Swift-Decoder ignoriert neue Felder); echter APNs-Versand ungeprüft; volle MariaDB-Suite nicht erneut gelaufen.

## Nachtrag 17.11.2026: Kontowechsel in der PWA (Karte 5C41205D, Codex-Befund 4)

- Fix: `auth.user` ist jetzt Getter/Setter; ändert sich die Konto-ID (Abmeldung, Wechsel, 401-Handler), setzt er `workspace.reset()`, `reviewUndo.clear()` und `cardDetail.reset()`. `workspace` hat einen Generationszähler: Antworten von Anfragen, die unter einem älteren Konto gestartet wurden, werden verworfen (reload*, refreshLive, Prefs, Legacy-Import, Prefs-Schreibvorgänge).
- Test: `web/tests/accountSwitch.test.ts` (3 Fälle, vorher rot). `npx vitest run`: 42 Dateien, 405 Tests grün; `npm run build` grün. `npm run check` nicht im Worktree gewertet.
- Grenzen: kein Playwright; `ui.svelte.ts`/Theme/lokale Geräte-Einstellungen (collapsed) bewusst geräte-, nicht kontogebunden; der Request-Cache in `api.ts` wird schon durch jeden Schreibaufruf (Logout/Login) geleert.

## Nachtrag 17.11.2026: Kalender Stufe C (nur Backend), Karte 8CECAD24, Handbuch 1.32.0

Stand (Worktree-Branch `worktree-agent-a6db9eb2e1eaabd30`, nicht gemergt): Backend-Teil von ADR 0033 Abschnitt 4 und Worker C.
- Migration `AddAutoStartToTaskPlanning` (`auto_start` Bool Standard false, `auto_started_at`, je Spalte ein ALTER) und `CreateAutoStartAccount` (Tabelle `account_auto_start`, Kontoschalter, Standard aus). `ScheduleEntry`/`PlanningTask` liefern `autoStart`/`autoStartedAt` mit echten Werten.
- `PUT /v1/tasks/{id}/auto-start {version, enabled, deviceID?}`: nur Personen-Sitzung (OAuth-/Runner-Token 403 `session_required`), nur Projekteigentümer; Voraussetzungen `task_done`, `planned_start_required`, `all_day_not_allowed`, `no_binding`/`device_required`; Aktivität `agent.auto_start_enabled|disabled`. `GET/PUT /v1/settings/auto-start` (Kontoschalter, nur Sitzung); `GET /v1/system-status` liefert `autoStartAllowed`.
- Widerruf (`agent.auto_start_revoked`): Änderung von Titel, Beschreibung, Projekt oder `plannedAt` löscht `autoStart` immer (auch Eigentümer, MCP, Sync, `import_plan`); `plannedMinutes` oder Wechsel auf ganztägig nur bei Änderung durch Dritte/Verbindungen (der Eigentümer in Person darf die Dauer ändern). Projektwechsel als Verschärfung ergänzt (Bindung gehört zum Projekt).
- `start_agent_job`: `releaseID` (Idempotenz über die vorhandene Job-ID, `release_id_conflict`, `invalid_release_id`) und `origin` `manual|scheduler` (`invalid_origin`). `scheduler` prüft Kontoschalter (403 `auto_start_disabled_for_account`), Karten-Erlaubnis (`auto_start_not_enabled`), nicht done (`task_done`), nicht blockiert (`task_blocked`); die Prüfung folgt erst nach der Idempotenzerkennung. Nach der Übergabe: `autoStart` gelöscht, bei scheduler `autoStartedAt` gesetzt (Serveruhr); Audit im Job-Ereignis `released` (detail JSON `origin`, `catchup` bei mehr als 5 Minuten nach `plannedAt`, `delayMinutes`, `plannedAt`); Aktivität `agent.released` mit Akteur Verbindung. `spawnNext` legt Folgekarten ohne `autoStart` an (getestet). Die REST-Freigabe kennt kein `origin`.
- Verträge: `planning-ext.yaml` 1.2.0, `oauth-mcp.yaml` 1.5.0, `agents.yaml` 1.2.0, `system-status.yaml` 1.1.0 (`leistung_ampel`, `leistung_last_pct` werden geprüft, kein Serververhalten daraus); `docs/MCP-PARITAET.md`, Handbuch 1.32.0 eingebettet.
- Prüfungen: `AutoStartTests` (17 Tests); Volllauf siehe Commit-Bericht. MariaDB nicht gelaufen.
- Offen: Wächter selbst (Orchestrator-Repo, `leistung_ampel` berechnen), PWA/Apple-Oberfläche für Schalter und Karten-Erlaubnis, Job-Detail-Anzeige "automatisch gestartet", Schritt D (E2E). Ob Titeländerung durch den Eigentümer widerruft, ist wie im Auftrag umgesetzt (ja); bei Bedarf lockern.

## Nachtrag 17.11.2026: Kalender Stufe C, PWA-Teil, Karte 8CECAD24

Stand (Worktree-Branch `worktree-agent-a4d5b784cdee75772`, nicht gemergt; Backend-Stand von main):
- Einstellungen > Runner-Geräte: Schalter "Automatische Starts erlauben" (`GET/PUT /v1/settings/auto-start`, Standard aus) mit Erklärung, `role=switch`, Statuszeile per `aria-live`.
- `AutoStartToggle.svelte` im Kalender-Dialog "Start und Dauer" und in der Karten-Seitenleiste (`TaskPlanning` side): `PUT /v1/tasks/{id}/auto-start`; nur Eigentümer aktiv (sonst Hinweis), deaktiviert mit Begründung bei fehlendem Start, ganztägig, erledigt, keiner Bindung (Bindungen aus `listDevices`); Geräteauswahl bei Bindungen auf mehreren Geräten; Fehlertexte für alle Codes; Hinweis bei ausgeschaltetem Kontoschalter.
- Kalender: Marke "Auto-Start" (Text), "überfällig, wartet auf freie Ampeln", "automatisch gestartet um ...", auch im aria-label; Widerruf nach fremder Änderung wird beim Neuladen erkannt und angesagt.
- Job-Liste (Agenten): `JobOriginNote` liest `GET /v1/agents/jobs/{id}` und zeigt aus dem `released`-Ereignis "automatisch gestartet durch Wächter, geplant für ..." bzw. "automatisch nachgeholt ... N Minuten".
- Logik in `web/src/lib/autoStart.ts`, Texte `i18n/de-autostart.ts`, Tests `web/tests/autoStart.test.ts` (25 Fälle). `vitest run` und `npm run build` grün; `npm run check` und Playwright nicht gelaufen.
- Grenzen: die ältere Formularvariante von `TaskPlanning` (ohne `side`, `TaskDetail`) hat den Schalter nicht; Job-Hinweis lädt je Listenzeile ein Detail (bis 20 Anfragen je Seite).

## Nachtrag 17.11.2026: Kurz-IDs in der PWA (Karte 3485F012)

- Neu: `web/src/lib/shortId.ts` (`shortID`, `parseShortIdQuery`, `findByShortID`), `clipboard.ts` (Clipboard-API mit execCommand-Fallback), `components/IdChip.svelte` (Monospace-Kurz-ID, Klick/Enter/Leertaste kopiert die volle UUID, `aria-live`-Rückmeldung „Kopiert“ ohne Layoutsprung, `title` = volle UUID, `stopPropagation`).
- Sichtbar im Kartendetail (Karte, bei Fragen zusätzlich „Frage“, bei Reviews „Review“, jeweils beschriftet) und dezent auf der Board-Karte (öffnet die Karte nicht).
- Suche: Eingabe von genau 8 Hex-Zeichen (beliebige Schreibung, optional `#`) liefert zuoberst Treffer. Die Suche ist serverseitig und kennt keine IDs; der Abgleich läuft clientseitig gegen `workspace.tasks` sowie `GET /questions?state=all` und `GET /reviews?state=all`. Backend und Verträge unverändert.
- Grenzen: Kurz-ID-Treffer sind auf die Listen begrenzt, die die API je Aufruf liefert (Standardlimits); Reviews werden über die Aufgabe geöffnet (Review-Karten sind nach Aufgaben-ID adressiert). Nur Treffer in diesen drei Entitäten, keine Projekte/Kommentare.
- Prüfung: vitest 437 grün (neu `tests/shortId.test.ts`), `npm run build` ok, `e2e/short-id.spec.ts` 7 grün (Chromium, echtes Backend, SQLite). `npm run check` nicht im Worktree gelaufen. Screenshots: `docs/screenshots/kurz-id/`.

## Nachtrag 18.11.2026: Seite „Jetzt“ Nachbesserung (Karte F6DF71C3)

- Regel (Lino): Ein Projekt mit offener Frage oder offenem Review ist nie „ruhig“. Es steht oben in der aktiven Gruppe (Wartepunkte absteigend, dann letzte Aktivität), ist standardmäßig aufgeklappt (der gespeicherte Nutzerzustand gewinnt) und fehlt unter „Ruhig“. Ruhig bleibt: keine laufende Karte, keine Session jünger als 24 h, nichts Offenes, Aktivität älter als 24 h (`web/src/lib/now.ts`: `isQuiet`, `groupProjects`).
- Additiv und optional: `Build.commit` wird als Monospace-Kurzangabe (7 Zeichen, `title` = voll) neben dem Build-Label gezeigt (`buildCommit`); `RunningTask.percent` zeigt wie bisher `role=progressbar` mit `aria-valuenow` nur, wenn vorhanden. Typen in `api.ts`. Backend liefert die Felder noch nicht, Verträge/Handbuch unverändert.
- Prüfung: vitest 454 grün (neu: Wartepunkt-Gruppierung/Sortierung, Session-Grenze, Aufklapp-Standard und Nutzerzustand, commit), `npm run build` ok, `e2e/now.spec.ts` 8 grün (Chromium, echtes Backend, SQLite); neuer Fall „altes Projekt mit offenem Review steht oben und ist aufgeklappt“. `npm run check` nicht gelaufen. Screenshots aktualisiert: `docs/screenshots/jetzt/`.
- Grenzen: commit-Anzeige und percent-Balken nur per vitest belegt (Backend sendet die Felder noch nicht, im E2E nicht sichtbar). Schrift im Screenshot evtl. Fallback (node_modules per Symlink, Vite-Serving-Liste).

## Nachtrag 18.11.2026: Backend-Felder fuer die Seite "Jetzt" (Karte F6DF71C3)

- `GET /v1/overview/now` und MCP `get_overview_now` (ein Service, `OverviewNowService`): neu optional `runningTasks[].percent` (Prozent der letzten Fortschrittsnotiz mit Prozentwert) und `builds[].commit` (buildID, wenn 7-40 Hex-Kleinbuchstaben). Vertrag `contracts/session-status.yaml` 1.1.0, Handbuch 1.33.0, ADR 0034 nachgetragen. Keine Migration.
- Kein Build-/CI-Status: im Datenmodell existiert keine Quelle (`build_artifacts`: buildID, Label, Plattform), deshalb nicht gebaut.
- Tests: `SessionStatusTests` um percent (mit/ohne, neuere Notiz ohne Prozent) und commit (Hash-aehnlich/anders) erweitert.

## Nachtrag 18.11.2026: register_build mit status und commit

- `register_build` / REST `POST /v1/builds`: optional `status` (building|succeeded|failed, `invalid_status`) und `commit` (7-40 Hex-Kleinbuchstaben, `invalid_commit`); erneuter Aufruf mit anderem Status aktualisiert ihn (Aktivität `build.status_changed`), ohne `status` bleibt er. `OverviewNow.Build.status`, `commit` explizit sonst aus buildID; auch in BuildArtifactDTO (list_builds, read_attachment, Karten-Kontext). Migration `AddBuildStatusCommit` (additiv). Verträge session-status 1.2.0, oauth-mcp 1.6.0, command-center 1.7.0; Handbuch 1.34.0; ADR 0034 Nachtrag. Feed zeigt die Statusänderung nicht (offen).

## Nachtrag 18.11.2026: build.status_changed in Feed und "Jetzt" (Karte 90298BDD, Folge von F6DF71C3)

- Backend: `FeedService` nimmt `build.status_changed` auf (Post kind `build`, text = Label sonst Build-ID, neu `status`/`platform` in `FeedPostDTO`, nil fehlt im JSON; build.added zeigt `status`, wenn vorhanden). `OverviewNow.Event` hat optional `label`/`platform`/`status` nur fuer Build-Ereignisse. Keine Migration. Vertraege: session-status 1.3.0, feed 1.1.0, Handbuch 1.35.0, ADR 0034 Nachtrag.
- Grenze: Status ist der aktuelle Stand des Builds, nicht der zum Ereigniszeitpunkt.

- PWA: Feed und "Jetzt" zeigen "Build <Label>: <Status>" (BuildStatusBadge) fuer build.status_changed; ohne Label "Build: <Status>", ohne status wie bisher. vitest 460 gruen, npm run build ok; Playwright nicht ausgefuehrt.

## Nachtrag 18.11.2026: Review mit Variantenwahl, Stufe 1 Backend/MCP (Karte 1D9C8B0C)

- Teilschritt: Stufe 1 von 3 (Backend, REST + MCP, Vertrag, Handbuch). Branch `agent/review-varianten-s1`, nicht gemergt, nicht gepusht. PWA (Stufe 2) und Apple (Stufe 3) sind nicht begonnen.
- Umgesetzt: Migration `AddReviewVariants` (`task_reviews.variants`, `chosen_variant_id`, nullable); `request_review` mit `variants` (2-4, Validierung, 422 `invalid_variants`/`invalid_variant_attachment`); Annahme mit `variantID` in REST (`POST /v1/tasks/{id}/review/decision`) und MCP `decide_review` (422 `variant_required`/`unknown_variant`/`unexpected_variant`, Brain-Mandat und Pflichtzitat laufen vorher); Wahl in `ReviewDTO.chosenVariantID`, `get_task_context.review`, Review-Listen, Chat-Eintrag und Feed-/Update-Text; Undo setzt die Wahl zurueck; Sammelfreigabe laesst Reviews mit Varianten bei accept aus (`variant_required`).
- Vertraege/Doku: `contracts/command-center.yaml` 1.8.0, Handbuch 1.36.0, ADR 0027 Nachtrag. `oauth-mcp.yaml`/`openapi.yaml` fuehren request_review/decide_review nicht einzeln und blieben unveraendert.
- Tests: neue `ReviewVariantsTests` (REST: Validierung, Fehlercodes, Wahl, Verlauf, Undo, Sammelfreigabe, Review ohne Varianten) und `ReviewVariantsMCPTests` (Tool-Schema, request_review, decide_review mit Mandat+Zitat+variantID). Bestehende Review-/Brain-/Feed-/Handbuchtests unveraendert gruen (Versions-Asserts auf 1.36.0).
- Grenzen: nur SQLite gelaufen, MariaDB-Lauf und Volllauf stehen aus (Hauptsession). Keine PWA/App-Anpassung: ReviewDTO-Felder sind additiv, alte Clients zeigen Varianten-Reviews wie bisher; ein Annehmen ohne Variante schlaegt dort mit 422 `variant_required` fehl, bis Stufe 2 die Auswahl bringt (Risiko beim Merge vor Stufe 2: eine Review mit Varianten ist in der alten PWA nicht annehmbar, nur ueber Aenderungen/Undo).
- Naechster Schritt: Stufe 2 (PWA `ReviewDecision.svelte`, Karten-Detail, Sammelleiste, E2E `review-variants.spec.ts`).

## Nachtrag 24.11.2026: T1-7 Datenschutz, Backend (Karte 1614ABC6)

- Stand: Schritte 1-3 der Karte umgesetzt, test-first (rot d58632e/8449f88, grün a43d8b3/6dde4e5 und Folgecommit). Details und Grenzen: ADR 0030 „Schritt 7 Backend“.
- Cleanup-Fristen: `VoiceRetention.sweep` (Eingang 24 h, Antwort 7 Tage; Eingang bei `done` sofort), Worker alle 5 min plus `cleanup-uploads`. Test mit Zeitverschiebung (`now:`), E2E `scripts/voice-jobs-e2e.sh` (native App, HTTP, DB-Zeitverschiebung, `App cleanup-uploads`).
- Export: `channelMessages` (ohne Audio). Anonymisierung: Kanal, Nachrichten, Jobs, Voice-Audio weg. Tests `VoicePrivacyTests`.
- Log-Stichprobe: auf `info` sauber; auf `debug` loggen die SQL-Treiber Binds mit Transkripten (BETRIEB.md: nie `LOG_LEVEL=debug` in Produktion).
- Backend-Rest (24.11.2026, Branch worktree-agent-a954a55449da0bc16, rot a3449df/5e7eea9, grün 2fccd1f): Migration `channels.consent_at`/`keep_audio` (additiv, nullable), `GET`/`PUT /v1/me/voice-privacy`, `DELETE /v1/channels/brain/messages` („Sprachverlauf löschen“, kein MCP), `VoiceRetention.sweep` mit 30 Tagen für `keepAudio`, `VoiceService.result` behält die Eingangsaufnahme bei `keepAudio`, Export `voicePrivacy`. `eraseChannel` = `eraseHistory` + Kanal. Einwilligung wird gespeichert, serverseitig nicht erzwungen (ADR 0030 „Schritt 7 Nachtrag“). Vertrag `voice.yaml` 1.2.0.
- Tests: `VoicePrivacySettingsTests` (9, SQLite) und E2E `scripts/voice-jobs-e2e.sh` (88 ok) grün; Voice-/Channel-/Account-Suiten gezielt grün. Volllauf, MariaDB-Lauf und Handbuch-/Paritätstests stehen aus (Hauptsession).
- Offen: PWA „Daten & Datenschutz“ (Einwilligung, Fristen, Löschen; `web/`, anderer Auftrag), Client-Durchsetzung der Einwilligung.

## Nachtrag 24.11.2026: T1-7 Datenschutz, PWA (Karte 1614ABC6)

- PWA-Panel "Sprachnachrichten (Kanal #brain)" in Einstellungen, Daten & Datenschutz: Einwilligung, Fristen aus `retention`, "Audio behalten" nur mit Einwilligung, Zähler, "Sprachverlauf löschen" mit Dialog. Doku: `docs/PWA-DATENSCHUTZ.md`. Branch `worktree-agent-a37f2ce81b4f7598a`, nicht gemergt, nicht gepusht.
- Test-first: rot (Vitest, Modul fehlt) und grün als getrennte Commits. Vitest 599 grün; Svelte-Check im Worktree nur mit bekanntem Symlink-Artefakt (`./$types` in `+layout.svelte`, im Hauptcheckout 0 Fehler).
- Playwright `voice-privacy.spec.ts` gegen das echte Backend (native App, frische SQLite-DB, Vite-Proxy): 6/6 Chromium grün (Fristen/Zähler, Einwilligung und Audio behalten, Tastatur, Export per Download, Verlauf löschen, Bilder hell/dunkel 1280/390/320/320 bei 200 % Schrift ohne Überlauf). Der Lauf fand, dass `DELETE` ohne `Content-Type: application/json` mit 415 `json_required` abgelehnt wird: rot 6329a4f, grün 7eced30. `settings-hub.spec.ts` 11/11. Firefox/WebKit/Mobile nicht gelaufen. Aufruf: `E2E_SHOTS=<dir> npx playwright test e2e/voice-privacy.spec.ts --project=chromium` gegen ein Backend mit `RP_ORIGIN=http://localhost:25173`, `BOOTSTRAP_TOKEN=dev-bootstrap-only`, Port 28080.
- Nebenbei: Überschriften in `Panel`/`PageHeader` und Buttons der Daten-Seite brechen um (Überlauf bei 320 px und 200 %).
- Offen: Einwilligung wird serverseitig nicht erzwungen (Clients), Firefox/WebKit-Läufe; Seitenkopf der Daten-Seite ohne den veralteten Hinweis (behoben).

## Stand 05.12. mittags (f-e8ead477): Löschanträge gebündelt, Runde 3 und Vollmacht

- E0BAE513: Apple-Befunde behoben (PR todo-apple#24); Bilder und Inventar in `docs/screenshots/loeschbuendel/`.
- 0843D13A: Brain-Vollmacht entscheidet gebündelte Löschanträge (`list_deletion_requests`, `decide_deletion_requests`), PR #44, Handbuch 1.83.0. Kein Deploy.
- Offen: Bilder an die Karte (Brain), TestFlight (braucht Sichtung durch das Brain; Build-Nummer erst auf aktuellem `main` reservieren), Mac-Bild des Löschknopfs im Vordergrundfenster.

## Stand 06.12. mittags (f-d7172931): PR #44 auf main gebracht, mergefertig, nicht gemergt

- main zweimal in `k1/loeschantraege-buendeln` gemergt (`abd0828b`, `65b3e143`), Konflikte fachlich gelöst: Handbuch **1.90.0** (main belegt 1.89.0), `oauth-mcp.yaml` **1.40.0** mit `delete_attachments`, `list_deletion_requests`, `decide_deletion_requests` (fehlten dort), `connections.yaml` 1.13.0, `feed.yaml` 1.4.0, `action-requests.yaml` 1.4.0 unverändert höher als main; ADR-Abschnitte beider Seiten behalten. Kopf `1bd0d132`.
- Tests am Kopf `1bd0d132`: SQLite 1572 Tests, 0 Fehler; MariaDB (12.3, Dev-Container) 1572 Tests, 0 Fehler, 21 übersprungen; Vitest 1278, svelte-check 0 Fehler. CI grün (Run 47620013922).
- Brain-Validierung `319382f9` rot war ein Umgebungsfehler: Colima-VM-Platte voll (0 Byte frei, MariaDB „No more room in record file“), die roten Tests begannen bei `AccountLockTests`. Nach Platzfreigabe läuft die Suite grün. Lehre: vor MariaDB-Läufen `docker exec todo-dev-db-1 df -h /var/lib/mysql` prüfen.
- **Nicht gemergt:** Für Code- und Security-Review fehlt ein Beleg (PR ohne Reviews, keine Review-Sitzung zu diesem Branch, nur UX-Abnahmen). 0843D13A berührt Rechte. Rückfrage ans Brain gemeldet; Merge erst nach Beleg oder Freigabe.
- Deploy-Plan: keine Migration, keine neue Umgebungsvariable; nach Merge Image von main, `deploy/swarm/update.sh --dry-run --tag sha-<neu>`, dann Update durch Lino. Prüfen: „Für dich“ zeigt Löschanträge gebündelt, `list_deletion_requests` ohne Vollmacht `brain_mandate_required`. Apple-Teil: PR todo-apple#24, TestFlight bei Lino.
