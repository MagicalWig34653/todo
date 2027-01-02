# Arbeitsplan

## Checkpoint 02.01.2027 – Gleiche App-Dateien je Architektur (`083F5DF1`, f-919bb6ec)

Fix und Gate auf `brain/same-version-083f5df1`. Nächster Schritt: vom Mac pushen, Probelauf `docker-publish.yml` auf dem Branch, PR, bei grüner CI mergen. Stand in [STATUS](STATUS.md).

## Checkpoint 31.12.2026 – Zielwahl und Aktionspunkte im Deploy-Reiter (`5AE9131E`, f-82d7027d)

Nur PWA, Teile 1 bis 3. Umsetzung, lokale Tests und Bilder in Hell und Dunkel geprüft, Bildbefunde zur leeren Aktionsleiste und zum doppelten Hinweis in der Prod-Freigabe behoben. Lino hat bestätigt, dass „Neu vorschlagen“ bei Prod ohne Zielauswahl öffnet. CI-Bilder hängen an 5AE9131E. Nächster Schritt: zusammengeführten Stand prüfen, PR #472 mergen und die ungruppierten Aktionspunkte auf 1115D023 zur erneuten Sichtung vorlegen. Prüfgrenzen in [STATUS](STATUS.md).

Nachprüfung f-82d7027d: PR #472 ist auf `main`. Aktionsfarben für das dunkle Punktefeld angepasst, Anhang-ID korrigiert. Wortwahl in Abgleich, Frage und Freigabe vereinheitlicht und festes Raster nach Linos Review auf 1115D023 ergänzt. Nächster Schritt: aktuellen Stand und neue Bilder prüfen, Folge-PR mergen und Nachabnahme melden.

## Checkpoint 26.12.2026 – Entscheidungsstapel (`8D7100AF`, f-58d62e49)

Server, MCP und PWA auf `brain/decision-stack-8d7100af`; Stand und Offenes in [STATUS](STATUS.md). `brain/for-you-newest-first-229a5a87` ist eingemischt. Nächste Schritte: Branch vom Mac pushen (Vertrag zuerst für die iPhone-App), PR, CI, Bilder aus `docs/screenshots/decision-stack/` an die Karte. Danach iPad und Mac. Kein Deploy.

## Checkpoint 29.12.2026 – Stapel nur auf „Für dich“ (`2D66CC0A`, f-1eb28321)

Server, MCP und PWA auf `brain/decision-stack-2d66cc0a`; Stand in [STATUS](STATUS.md). Nächste Schritte: CI der Stufe „full“ (mit den geänderten Browser-Specs), Bilder aus dem Lauf an die Karte, Merge nach `main`. Danach iPhone-App (`082982D7`). Kein Deploy.

## Checkpoint 29.12.2026 – Verbindungslimit je FTP-Ziel (`CD765F30`, f-dab92324)

- Optional „Verbindungen gleichzeitig“ je FTP-/FTPS-Ziel (PWA, API, MCP `set_deploy_target_connections`), Code `deploy_too_many_connections`; Migration `AddDeployTargetMaxConnections`.
- Geprüft lokal: FTP-Testserver mit einer Verbindung (Server- und Browsertest), Vertrag, Web-Tests. `deploy-folders` läuft gegen die gebaute PWA.
- Offen: Ursache des Neulade-Hängers nur eingegrenzt (Vite-Entwicklungsserver), nicht nachgestellt.

## Checkpoint 27.12.2026 – iPhone-Vorladesignal für Fragen und Reviews (`48E56CE8`, f-de4f7d27)

- Der Branch `brain/push-prefetch-48e56ce8` ergänzt das Feld nach dem roten Versandtest. Lokal sind 67 SQLite-Tests grün. [PR #434](https://github.com/MagicalWig34653/todo/pull/434) hält Prüfstatus und Übernahme nach `main` fest. Nach der Übernahme folgen App-Seite und Gerätemessung mit C7C51871. Belege in [STATUS](STATUS.md).

## Checkpoint 26.12.2026 – Knöpfe wirken sofort (`AC2D6402`, Teil A, f-a1c8ed67)

Web-App fertig auf `brain/resume-f-a1c8ed67` (main eingemischt, Mängel der Abnahme behoben, f-c7c88788); Stand in [STATUS](STATUS.md), Regeln in [ENTSCHEIDUNGEN](ENTSCHEIDUNGEN.md). Gemergt mit PR #433 (`76811b84f`). Der main-Lauf danach war einmal rot: `recurrence-rules-e2e.py` las eine gesperrte SQLite-Datenbank als „kein Nachfolger“; behoben mit PR #435 (wartet auf die Sperre). 28.12.: Befunde der Abnahme f-c7c88788 behoben und mit PR #436 (`b7db6b4c5`) gemergt, Image veröffentlicht. Nächster Schritt: Aktionsliste und neue Bilder an die Karte, erneute Abnahme. Nebenfund: `instant-actions:webkit` reißt die 100-ms-Grenze auf dem GitHub-Rechner (auch vor PR #436, Lauf 52272111643; auf dem Mac höchstens 16 ms); der volle Lauf enthält diesen Fall nicht. Offen an der Karte: Teil B und iPhone-App. Danach übernimmt der Entscheidungsstapel (`8D7100AF`) den Baustein. Kein Deploy.

## Checkpoint 23.12.2026 – Deploy-Vergleich mit Schieber (`767067B2`, f-1ba1c138)

Stand in [STATUS](STATUS.md), Entscheidungen in [ENTSCHEIDUNGEN](ENTSCHEIDUNGEN.md). Nächster Schritt: PR bei grüner CI mergen, Bilder an der Karte ansehen lassen. Kein Deploy.

## Checkpoint 24.12.2026 – Deploy-Vergleich nach Ordnern (`95F4A4B2`, f-f0875139)

- Code, Tests und CI-Job auf `brain/deploy-folders-95f4a4b2`. Weiter: CI grün, Bilder prüfen, mergen; kein Deploy.
- Abnahme-Befunde B1 bis B8 auf `brain/deploy-folders-fix-95f4a4b2`; offen: CI, E2E `deploy-variant-a` mit `web=branch`, Bilder, Merge.

## Checkpoint 25.12.2026 – Deploy-Nacharbeiten (`D091535A`, f-d39b52e5)

- Umgesetzt auf `brain/deploy-followups-d091535a-1225` (Details in `docs/STATUS.md`). Zusammengeführt am 26.12. (PR 361, `1bb29e8a`); offen nur der Server-Deploy (Lino).

## Checkpoint 25.12.2026 – Agenten starten als Projektrecht (`4F2C1AE5`, f-5da07781)

Server, MCP und PWA fertig; Details in `STATUS.md`. Nächster Schritt: Sehen ab Lesen (`837D3736`) baut auf `ProjectAccess.controlAgentRun` auf.

## Checkpoint 24.12.2026 – Schnellerer Server, Nacharbeit (`0192C7E4`, f-a3a0b527, PR #320)

- Gebaut: schlanke Projektseite (N1), WebP-Vorschau (B9).
- Deploy-Fälle und Messung erledigt (`docs/belege/server-speed/`). #320 gemergt (`df8bc4eb`). Offen: Leseziele unter Last, doppelte Abrufe beim Öffnen einer Karte per Link.

## Checkpoint 23.12.2026 – Schnellerer Server (`0192C7E4`, f-a3a0b527)

PR #302: gzip-Stufe 1, schlankes Board, Galerie mit Vorschaubildern, Schranke vor dem Push. Zahlen: `docs/belege/server-speed/README.md`. Karte D2B38E1E (PR #331, #336): alle vier Leseziele im Ziel, Schranke ohne Ausnahmen. Kein Deploy.

## Checkpoint 26.12.2026 – Rechner-Ansicht (`4DB2D02B`, f-2c7639a8)

- Stand und Belege: Status 26.12. und `docs/MACHINES.md`. Nächster Schritt: Orchestrator-Skript, das `report_machines` und `seats[].machine` sendet.

## Checkpoint 25.12.2026 – Papierkorb (`837D3736`, f-92e0f662)

Teil 1 der Berechtigungs-Umsetzung: ADR 0054. Zusammengeführt wird PR #360 nur mit grüner CI. Die vier Sichtbarkeitsregeln folgen mit ADR 0055 (f-28a92c53, Branch `brain/visibility-837d3736-1226`). Danach offen: beides in der Apple-App.

## Checkpoint 25.12.2026 – Platzhalter der Kachel „Auslastung“ (`673E095E`, f-669502b9)

- Branch `brain/load-tile-placeholder-673e095e-1225`, PR #370, nur PWA. E2E `dashboard` über `e2e.yml` (web=branch) mit Bildern; gemergt wird bei grüner CI, danach nichts offen.

## Checkpoint 25.12.2026 – Politur der übrigen Seiten (`3B035C44`, f-4349bb37)

- Stand: in `main` (PR #368, `5d55791a`), Bilder an der Karte. Abnahmebefunde vom 26.12. behoben (Fehlerbaustein, Suche, Übersicht, Kalender); neue Bilder mit Tablet.

## Checkpoint 25.12.2026 – „Jetzt“ im Raster (`811C8548`, f-2eae9940)

- Branch `brain/jetzt-grid-811c8548-1225`: Umbau, Tests und Bilder fertig, PR #367 offen. 26.12. (f-9f02b51c): Abnahme-Befunde behoben. Nächster Schritt: bei grüner CI zusammenführen (`gh pr merge 367 --merge`). „Deploy page“ war einmal rot (WebKit, `deploy-tab.spec.ts:163`, 390 px; von diesem Umbau nicht berührt): bei Wiederholung dort melden. Kein Deploy.

## Checkpoint 24.12.2026 – Handy ohne Leiste oben (`EFFE3B3A`, f-ec250545)

Nach dem Block der Abnahme gebaut (siehe STATUS 24.12.). Nächster Schritt: Linos Blick auf die Vorher/Nachher-Bilder an der Karte.

## Checkpoint 23.12.2026 – Politurrunde: zuerst das Board (`3B035C44`, f-df12ddf4)

Board, Projektkopf, Seitenleiste und Handy-Leiste folgen dem Entwurf `v3-board-grey`/`ios-app-4`. Nächster Schritt nach Linos Ja: die übrigen Seiten gegen den Katalog vergleichen, dabei `ui-accent` in `tabs`, `switch`, `dial`, Kalender und Pipeline auf die Farbregel umstellen. Die Befunde der ersten Abnahme sind mit PR #304 bearbeitet; offen bleibt Akzentauswahl und Leuchteffekt (PR #298, `92A55DE9`).

## Checkpoint 23.12.2026 – Abnahme-Nacharbeit Übersicht (`6D4BB1C9`, f-5a71eaa0)

Befunde 1–12 der Abnahme bearbeitet (siehe STATUS, 22.12. „Übersicht im v2-Design“). Lokal grün: svelte-check, vitest, Build, gefilterte Swift-Tests, E2E der betroffenen Specs. PR #291 gemergt (`ffd650ca`), kein Deploy. E2E bei GitHub (Image `sha-8a79467`): `dashboard` 8/8 grün; rot `sidebar-floating` (Bewegung der Menüzeile, 2 statt 1 px, Lauf 51411845804) und `passkey-flow` (Kartenseitenleiste). Beide genauso rot ohne diesen Auftrag (`64f16dfb`, Lauf 51414328901). Voller E2E-Lauf auf `main` fehlt. Danach Review durch Lino (Handy-Leiste mit fünf Plätzen).

## Checkpoint 22.12.2026 – „Für dich“ im neuen Design (`5ED46CE1`, f-b9cde45b)

Zweig `brain/v2-for-you` (Stand in [STATUS](STATUS.md)). Die Ampel nutzt `Status` aus dem Katalog. Volle E2E in GitHub Actions gelaufen, Bilder neu, PR #256 bei grüner CI gemergt. Kein Deploy. Offen: Bilder an die Karte, erneute Abnahme.

23.12.: Befunde der Nachprüfung 1 auf `brain/v2-for-you-review-card`, PR #299. Offen: Server-Punkt „Upload erscheint als Kommentar“, Nachprüfung 2.

## Checkpoint 22.12.2026 – Design v2: Projektkopf, Projekt-Chat, Assistent (`BAF8C338`, f-412741f9)

- PR #276 (`brain/v2-project-head`): Abnahme-Befunde behoben, volle E2E gelaufen; Merge bei grüner CI. Kein Deploy. Offen: Bilder an die Karte, erneute Abnahme. Stand: `docs/STATUS.md`.

## Checkpoint 23.12.2026 – Design v2, Einstellungen und Zugriff (`D4415A81`, f-55fc57ff)

PR [#264](https://github.com/MagicalWig34653/todo/pull/264) mit main zusammengeführt und gemergt; kein Server-Deploy. Volle E2E (GitHub Actions, ubuntu-24.04, Image aus dem Branch, Stand `cd427ba6`, Lauf 51267757244): 190 Läufe, 9 rot; dieselben 9 sind auf main ohne den PR rot (Vergleichslauf 51274604865). `deploy-variant-a` grün.

- Auf main offen (nicht Teil dieser Karte): `menus-and-modes` (3 Browser), `brain-channel`, `attachment-upload`, `for-you`, `sidebar-attention`, `analysis-pages` (Aktivität, Fehlerzustand), `pipeline-overview:webkit`. Die meisten erwarten noch `/for-you` als Startseite (seit PR #269).
- „Docker publish“ auf main hat für die letzten Merges kein Image gebaut (CI-Läufe wurden durch schnelle Folge-Merges abgebrochen), daher lief auch `e2e.yml` dort nicht.
- Folgt: `AppearanceSettings` (Karte `0CD494CB`; das Farbschema läuft am Handy seitlich über), runde Ankreuzfelder im Katalog (Karte `92A55DE9`), zwei Namen für die eigene Rolle beim Freigeben (B8).

## Checkpoint 23.12.2026 – Abnahme-Nacharbeit v2-Seiten (`6C4D0654`, f-72ded959)

Befunde behoben (siehe STATUS). Nächster Schritt: E2E der betroffenen Seiten, neue Bilder, PR, Merge; danach Abnahme und Review durch Lino.

## Checkpoint 22.12.2026 – Plätze/Jetzt/Brain/Fluss/Agenten im neuen Stil (`6C4D0654`, f-72ded959)

Erledigt: PR #271 gemergt (`a5b4cca0`), kein Deploy. CI auf `main` grün (`67d3364e`); voller E2E-Lauf dort (51265197134): alle Specs dieser Seiten grün. Rot sind `menus-and-modes`, `for-you`, `attachment-upload`, `brain-channel` (neue Startseite „Übersicht“, `6D4BB1C9`), `analysis-pages`, `assistant-chat`, `sidebar-attention`, `settings-pages` (andere Aufträge). Offen: Review durch Lino.

## Checkpoint 22.12.2026 – Katalogbausteine (`92A55DE9`, f-04a811c8)

Bausteine gebaut (siehe STATUS). Nächster Schritt: nach Merge von Board und Übersicht deren Bausteine (`check-toggle`, `count-screen`, `swatch`, `tabs`, `talk-key`) auf Katalogeintrag, Zustände und Zeile in GESTALTUNG prüfen.

## Checkpoint 22.12.2026 – Design v2, Grundlage (`9C1AE0C6`, f-7c821217)

Grundlage und Komponentenkatalog stehen (siehe STATUS). Nächster Schritt: Übersicht und Board auf den Katalog umbauen und in `web/tests/catalog-rules.test.ts` (`REBUILT`) eintragen.

## Checkpoint 22.12.2026 – Gestaltung der ganzen App, Grundlage (f-7e01a5b0)

Zweig `brain/app-design-foundation`: Tokens, Schriften, Bausteine, Tests ([GESTALTUNG.md](GESTALTUNG.md)). Weiter: PR, CI, Merge; danach die Unterkarten aus [karten.md](konzepte/todolino-gestaltung/karten.md) anlegen und parallel bauen.

## Checkpoint 05.12.2026 – Konzept Regelwerk



Karte `3C7CD471`, f-74f1adb9, Branch `k8/regelwerk-konzept`. Nur Konzept: `docs/konzept-regelwerk.md`, Prototyp, Bilder und PDF unter `design/regelwerk/` (Neubau: `PW_ROOT=<Checkout mit node_modules> node design/regelwerk/render.mjs`). Kein Produktcode. Stand 22.12.2026: Review `D0511D7D` von Lino angenommen, Konzept nach `main` übernommen (PR #66). Nächstes: Umsetzungsschritte aus Abschnitt 8 mit Variante A; noch nicht gebaut.


## Checkpoint 22.12.2026: Übersicht im v2-Design (`6D4BB1C9`, f-5a71eaa0)

- Hellgrau (PR #254) und die orange Sprechtaste mit Handy-Leiste (PR #262) sind eigene PRs; die Übersicht liegt auf `brain/6d4bb1c9-dashboard-build`.
- Weiter: PR der Übersicht, CI, Merge, E2E auf `main` abwarten; kein Deploy. Offen als Nebenbefund: Werkzeugleiste und Ansichts-Reiter eines Projekts sind am Handy bei 200 % Schrift breiter als 320 px.

## Checkpoint 01.01.2027 – Vorrangliste der Projekte (`3A730C9E`, f-a143bf8d)

Zweig `brain/priority-list-3a730c9e`: Server, Vertrag, Handbuch, PWA, Tests (Stand in [STATUS](STATUS.md)). Weiter nach dem Merge: Deploy macht Lino; danach Startbestand eintragen und Schritt 4 (Orchestrator liest die Liste) als eigener Auftrag.

## Checkpoint 22.12.2026 – Holen: sofort, ohne Zurücksetzen (`E5A5DEC2`, f-be13c562)

Zweig `brain/deploy-pull-edit-role`: PWA, Server, Vertrag, Handbuch, Tests (Stand in [STATUS](STATUS.md)). Weiter: PR, CI, Merge, E2E auf `main`, Version `v0.10.0` markieren, damit CI das Image baut; Update auf dem Server macht Lino.

## Checkpoint 20.12.2026 – Projekte „nur lokal“ fürs Sprechen (`1645237C`, f-ca1eb4be)

Zweig `brain/1645237c-voice-local-only`: Backend, Oberfläche, MCP, Tests (`VoiceBrainReplyTests`, `MCPVoiceToolsTests`, E2E `voice-local-only*.spec.ts`). Weiter: Prüfläufe, PR, CI, Squash-Merge; kein Deploy.

## Offene Punkte aus dem STATUS-Archiv (Stand 20.12.2026)

Beim Aufteilen von `STATUS.md` (Karte 94D54719) aus den Einträgen bis 08.12. gesammelt. Datum = Eintrag im Archiv (`archiv/STATUS-2026-10.md`, `-11.md`, `-12.md`), dort steht der Zusammenhang. Weggelassen ist, was spätere Einträge oder der Code als erledigt zeigen. Stichproben gegen den Code; der Rest ist **nicht neu geprüft** und vor einem Auftrag kurz nachzusehen.

### Bei Lino oder am Live-System
- Server-Deploys: viele Einträge enden mit „Deploy bei Lino“. Welcher Stand live ist, zeigt nur der Server; danach Clients neu verbinden bzw. Runner neu bauen, wo der Eintrag es verlangt.
- 08.12. Sammel-Entscheiden mit HTTP 500: vor dem nächsten Deploy die Server-Logs ziehen (Befehl im Eintrag, nicht ins Repo); ob der Fix den gemeldeten Fall trifft, ist offen. Antworten des Live-Servers beim Auftrag-Holen des Runners: Ursache unbelegt.
- 19.–22.11. Kommentarfehler `DA09D11A`: Lino nach Gerät und Fehlertext fragen oder Live-Logs lesen.
- 05.12. „PWA mobil zu breit“: Bestätigung auf dem echten iPhone (Frage `1C9CF90B`); Ansicht mit 335 Deploy-Dateien ungeprüft.
- Telefon: Live-Ursache „Verbindung nicht möglich“, Reverse Proxy mit WebSocket-Upgrade, `TODO_VOICE_LOCAL_ONLY_PROJECTS` in Produktion, Gespräch am Mac.
- Deploy-Funktion: eigene GitHub-App anlegen und mit zwei echten Konten erproben (`CE1DAD7D`), Probelauf mit echtem Test-Server, danach Phase 4 (die Freigabe interner Ziele ist entfallen, `D091535A`); ob die eigene Adresse ab Werk gesperrt bleibt.
- 07.12. `/mcp/dot` (`51779C08`): öffentliche HTTPS-Adresse, Durchlauf mit ChatGPT (`AAA3A830`); ChatGPT als MCP-Client live bestätigen.
- Entscheidungen offen: Berechtigungskonzept (elf Punkte, Umsetzung ab `EF38C247`), Verbindungen durchs Brain V1–V4 (`C316D5E1`, `63564342`, `F412FE38`, `6B72921B`), Kundenprojekt-Merkmal `C10D41E1`, Vorauswahl bei Projektgruppen in der Vollmacht, UX-Konzept §8.

### Server und PWA
- `settings rotate-key` verschlüsselt Deploy- und Webhook-Geheimnisse nicht neu (`KONFIGURATION.md`, am Code bestätigt).
- „Jetzt“, Warteliste: Tooltip zeigt die rohe ISO-Zeit (`NowWaitingList.svelte`, am Code bestätigt).
- Unterprojekte in Verbindungen (`BBD9F607`, ADR 0056): fertig und lokal grün, auch auf MariaDB und im Browser (Nachweise in `docs/STATUS.md`, 25.12.2026); offen sind Zusammenführen, Release und Deploy (Lino); die Apple-App zeigt den Haken noch nicht und rechnet ihre Vorschau ohne ihn. PR 348 prüft, ob eine Auswahl wachsen kann: `SelectionRule.canGrow` nutzen, der Haken zählt dazu.
- `scripts/swarm-smoke.sh` läuft nirgends; kein Lauf auf Test-Swarm, `PINNED_NODE` ungedeckt.
- Grenzen/Schutz: keine Ratenbegrenzung für Deploy-Test/Abgleich und GitHub-Leseanfragen, keine je Projekt; FTPS-Rebinding zwischen Prüfung und Verbindung; Passwortwechsel und Passkey-Widerruf beenden keine Sitzungen; Rate-Limit hinter Reverse Proxy zählt dessen IP; kein Passkey-Step-up beim Erteilen der Brain-Vollmacht; Einwilligung (Datenschutz) wird nur in Clients durchgesetzt.
- Daten: Listen (Planung, Teams) nicht seitenweise; Suche ohne Index; Kanban-/Aufgabenantworten groß; SyncRecorder vergleicht ganzen Baum; Sync ohne Tombstones bei Kontolöschung; Parser schneidet bei NUL ab, `%`-Zonen und führende Nullen ungeprüft; keine Malware-/Bild-/PDF-Prüfung bei Anhängen.
- Plätze/Orchestrator: `08F8989E` (Sofort-Platz abholen), Felder `rank`/`priority`/`model`/`deadline` und `orders` melden, „wartet grundlos“ getrennt zählen, Knopf „Zugriff anfragen“, Hilfe-Seite zur Team-Sichtbarkeit.
- PWA-Kleinkram: Projektseite bei 320 px und 200 % Schrift scrollt waagerecht; Fokus des Standard-`Button` nur als Glow; Knopf „Neu laden“ 28 px; Zähler-Abzeichen zwei-/dreistellig am Handy ungeprüft; Kalender am Handy (B11), Kopfzeile/Glocke (N6); Kalender Stufe B/C (Dauer ziehen, Tagesansicht, Projektfilter, „automatisch gestartet“); Varianten-Review ohne Pfeiltasten; Karten-Tabs Stufe 2 (Diff, Tests, Kosten); Konto-Sperren: Eigentümerwechsel aus der Verwaltung, Export ohne Anhänge.
- Telefon/Kanal: vollständiger Gesprächstext zum Aufklappen, Aufbewahrung/Export der Kanaldaten, Live-Refresh bei Antworten, Verbrauch in Todolino sichtbar (`usage.yaml` kennt nur Tokens).
- Fehlende Anbindung: `startOn` fehlt im Sync; Aktivitäts-Label für Brain-Handlungen ohne Karte; `import_plan` auf `done` ohne Folgeaufgabe.

### Apple-App (Repo `todo-apple`)
- Push des Assistenten (`F23E453D`), Rollenkarte und `TODO_ROLE_REQUEST` in „Für dich“, `TODO_PLAN`/`kind: assignment`, „überholt“-Stand, Reaktionen, Kanalherkunft, Blöcke holen, Seitenleisten-Hinweise (`652BCAD4`), Pipeline-Ausführung, Chat-Reiter (`9D7426AB`), Projektgruppen (`80738AEA`), Telefon (PushKit/CallKit, `4504D313`), `account_disabled`, Build-Status, `buildID` als Listen-ID (`21A79A08`), Neuanlage mit Verbindungsauswahl.
- Gerätetests durch Lino: Assistent und Auftragsstart durchs Brain (`D4A31014`), Zuständigkeit, iPad-Pfeil und große Schrift, Icon.

### Nie gegen echte Gegenstellen oder Umgebungen geprüft
- Echter OpenAI-Aufruf/Realtime (`463CB8A9`), echtes APNs, SMTP, S3, GitHub-OAuth, Webhook-Empfänger mit TLS, Claude-CLI-Limitformat.
- MariaDB-/Linux-Abnahme einzelner Stände (CI deckt SQLite und ausgewählte Läufe), Firefox/WebKit, Safari, `mobile-chrome`, echte Geräte, VoiceOver/Screenreader von Hand.
- Unstete Tests beobachten: `phone-call`, `live-refresh`, `ui-lists`, `review-note-multiline`, `cold-start-requests`, „invited person“ (`188D611F`), Handy-CLS 0,040.

## Checkpoint 19.12.2026: Gespeicherte Filter (`88FBA735`, f-7a560f15)

- Stand: Backend und PWA fertig, Branch `brain/88fba735-filter-criteria`, Merge nach grüner CI. Nächstes (Apple-Repo, eigener Auftrag): `SavedFilterCriteria` und `OverviewFilter.savableCriteria` um `assignee`, `milestoneID`, `due` ergänzen.

## Checkpoint 19.12.2026 – E2E-Helfer und Handbuch-Abgleich (`86A64122`, `A413EDC9`, f-65458dd1)

Künftige Python-E2E-Skripte und ihre Shell-Starter verwenden `scripts/e2e_lib.py` für Testkonten, HTTP, Prüfungen und Standard-OAuth. Den Handbuch-Abgleich betreut weiterhin `AgentManualTests.testEmbeddedManualIsCurrent` nach der Entscheidung zu `507937F2`. Tests und Belege stehen im aktuellen [Status](STATUS.md).

## Checkpoint 26.12.2026: Umschalter API / Runner fertigstellen (`152C59C9`, f-238dbf54)

- [x] Server/PWA-Grundbau (PR #359) zusammengeführt
- [x] PR #387 (Verbrauch, Limit-Datum, Sprungtasten, über API fragen) zusammengeführt
- [x] PR #395 (restliche Zustände, Grund am Feld) zusammengeführt
- [x] PR #404 (wer ein Konto freigibt, neutraler Freigabetext, Browserfall mit Runner-Antwort) zusammengeführt; Verbrauchszeile und Runner-Antwort im Browserlauf belegt (Lauf 51950472121, 9 Fälle)
- [x] PR #407 (die angetippte Wahl gilt sofort, nicht erst nach dem Speichern) zusammengeführt
- [x] Unveränderte Spec aus `main` (`70470c705`) gegen Image `edge`: 9 von 9 grün, Lauf 51962319403, mit Verbrauchszeile und Runner-Antwort
- [ ] `todo-apple` PR #197 (`2724741`): lokal gebaut und im Simulator angesehen; CI seit 26.12. 14:30 UTC in der Warteschlange der Mac-Runner. Sobald grün: zusammenführen (kein TestFlight)
- [ ] Danach: Mac-Bilder aus dem Artefakt `overview-filter-mac-pictures` desselben Laufs ansehen und an die Karte hängen

## Checkpoint 18.12.2026: Mockup Absender und Umschalter (`C7042994`, `152C59C9`, f-6d969fbc)

- Stand: Mockup in `design/ux-konzept/chat-absender/`, Review an `C7042994`. Kein Produktcode, kein Deploy.
- Nachforderung der Abnahme (B1–B5) eingearbeitet, PDF r3, Tafeln 11 und 12 neu.
- Nächstes: Linos Antworten zu den sieben Fragen; dann Vertrag (Absenderweg je Nachricht, voraussichtlicher Antwortender, API-Recht je Konto) und Bau in PWA und Apple-Apps.

## Checkpoint 18.12.2026: Datei-Kacheln am Handy (`5E6CA66C`, f-9e948ef1)

- Die drei angenommenen Vorschläge aus 55D37D41 sind gebaut (nur PWA), siehe STATUS und ENTSCHEIDUNGEN. Nächster Schritt: nichts; Deploy bleibt bei Lino.

## Checkpoint 17.12.2026: E2E-Systemprotokolle (`999CD341`, f-7e3cf45f)

- Stand: umgesetzt (`10c81a74`), nur Testcode. Kein Deploy.
- Voller E2E-Lauf lokal grün (STATUS). Nächstes: PR auf `main`, bei grüner CI mergen; danach E2E-Workflow auf `main` prüfen.

## Checkpoint 17.12.2026 – Runner-Gerät nur an einer Stelle (`0549D080`, f-3662f547)

- Stand: umgesetzt und auf `main`, volle Suite lokal grün (STATUS 17.12.). Kein Deploy.
- Nächstes: CI auf `main` prüfen.

## Checkpoint 17.12.2026: Wartende Deploys sichtbar (`6F74579B`, f-e2a81ec2)

- Stand: erster Schnitt Web-App samt Server umgesetzt und lokal grün; Details in STATUS 17.12. Kein Deploy.
- Nächster Schritt: Abnahme durch das Brain; danach `44C2DC50` (Push/Erinnerung) und `92516C58` (iOS); Server-Deploy bei Lino.

## Checkpoint 16.12.2026 – Neuer Plan ersetzt ältere geplante (`378144D4`, f-a4f85327)

- Gemergt als `df1e50ec` (#210); Server `DeployUpload.swift`, Tests `DeployProposalTests`, `DeployUploadTests`, E2E-Abschnitt in `web/e2e/deploy-variant-a.spec.ts`.
- CI auf `main` grün (`f8a23eea`, `ac0cfb99`). Der Deploy-E2E-Schritt läuft in der CI erst, wenn die Browser-Specs davor grün sind; auf `main` waren zuletzt andere Specs rot (`overview-filter`, ab `ac0cfb99` `card-detail-latency` und `project-chat`, Karte 5F92BD16). Der neue Abschnitt lief lokal grün (`scripts/deploy-variant-a-e2e.sh`, Chromium, hell und dunkel angesehen).

## Checkpoint 16.12.2026 – Abbrechen an einer Stelle (`BE3D7421`, f-1b4cd7b7)

- Stand: auf Branch `t3/auftrag-be3d7421`, volle Suite lokal grün (STATUS 16.12.).
- Nächstes: PR, CI, Merge. Kein Deploy.

## Checkpoint 16.12.2026 – Listen-Verbesserungen (`1409132C`, f-aa9229ec)

- Stand: ①–⑤ auf Branch `k/1409132c-listen`, `list-polish` grün (STATUS 16.12.).
- Ganze Web-Suite lokal: bis auf die Bewegungsmessung `answer-no-jump` (Prüfkarte) grün, einzeln wiederholt.
- Nächstes: PR, CI, Merge, Bilder an die Karte. Kein Deploy.

## Checkpoint 16.12.2026 – Nachtruhe je Konto (`A9A5A6F2`, f-4cfe5e97)

- Stand: auf `main` (PR #205, `600b6c23`), CI und E2E auf `main` grün (STATUS 16.12.).
- Nächstes: nichts offen; Deploy (mit Migration `call_settings`) bleibt bei Lino.

## Checkpoint 16.12.2026 – Realtime-Werte im Swarm (`A7C6AAEB`, f-11a7bae5)

- Stand: `TODO_REALTIME_*` im Swarm setzbar, auf `main` (PR #206, `37607daf`), CI auf `main` grün (STATUS 16.12.).
- Nächstes: nichts offen. Kein Deploy.

## Checkpoint 16.12.2026 – Telefon, Dazwischenreden kürzt den Verlauf (`A7BD2F61`, f-f181c2b9)

- Stand: `conversation.item.truncate` im `RealtimeProxy` auf `main` (PR #196, `574c63c5`), CI auf `main` grün (STATUS 16.12.).
- Nächstes: nichts offen; gegen echtes OpenAI und am Gerät nicht gehört. Kein Deploy.

## Checkpoint 16.12.2026 – Monatslimit in Euro (`1D81916E`, Nachforderung f-208958ab)

- Stand: auf `main` (PR #198 `a2d66435`, PR #201 `bdd6b792`), Bilder an der Karte, neue Prüfanfrage gestellt (STATUS 16.12.).
- E2E auf `main` wieder grün (`39733f17`, PR #204, Karte `12180897`).
- Nächstes: Abnahme. Wackliger Test `overview-filter` (Karte `C611B0B3`) behoben seit `5e4b58b8`, belegt am 17.12. (STATUS). Kein Deploy.

## Checkpoint 16.12.2026 – Stimm-Einstellungen (`1D81916E`, f-208958ab)

- Stand: auf `main` (PR #195, `cef5317c`); Nachforderung siehe Checkpoint oben.
- Nächstes: nichts offen. Kein Deploy.

## Checkpoint 15.12.2026 – Lease der Hintergrund-Worker (`B0DC63E7`, f-a3a0f2fe)

- Stand: gemeinsamer Typ `MaintenanceLease` auf `main` (PR #194, `ca7a68b4`), CI, E2E und Docker publish grün (STATUS oben).
- Nächstes: nichts offen; der volle MariaDB-Lauf lief nicht (nur Worker- und Lease-Klassen). Kein Deploy.

## Checkpoint 14.12.2026 – Doppelte Helfer, Rest (`090F504D`, f-583b8236)

- Stand: Restpunkte auf `k6/parser-zusammenfuehren` erledigt (STATUS Nachtrag 14.12.).
- Nächstes: PR, CI, Merge. Kein Deploy.

## Checkpoint 12.12.2026 – Playwright-Wartezeiten (Karte `3A49755F`, f-cf6e78cf)

- Ausgangsstand `6e9b83db` erfasst. Teil-Commits und gemeinsame Helfer sind in `ee2264ce` integriert. PWA 166 → 31 begründete Aufrufe, UX-Konzept 40 → 0. Die Pipeline-Stufe-1-Specs bleiben bei f-a05c103b.
- PR #158 offen, CI grün. Zwei volle E2E-Läufe mit je 164/165; offen ist nur der schon auf `main` rote `pipeline-layout:chromium` (`B8B5E8F6`), siehe `docs/STATUS.md`.

## Checkpoint 12.12.2026 – Pipeline Stufe 2 (`76496935`, f-f083e891)

- Vertrag, Server und PWA auf `k1/pipeline-stufe2`, PR #159 (Nachweise in `STATUS.md`).
- Nächste Schritte: Abnahme und Merge von #159; danach meldet der Orchestrator die neuen Felder an `report_seats`/`PUT /v1/seats`. Ein Server ohne 1.8.0 lehnt die neuen Schlüssel per MCP mit `invalid_arguments` ab, dann ohne sie melden.


## Checkpoint 12.12.2026 – Pipeline Stufe 1 (`B8B5E8F6`, f-a05c103b)

- Desktop-Nachforderung gemäß `A52CA658`, Produkt `c3639e1c`. Der Maßabgleich und die unabhängige Abnahme bestätigen das Ergebnis. Lino hat Review `70F8309E` mit vier vollständigen Desktopbildern angenommen. Der lokale Gesamtlauf mit 171 Browserkombinationen und der unabhängige Lauf mit drei Pipeline-Specs sind grün. Nach der Integration die Ergebnisse von GitHub-CI an `B8B5E8F6` dokumentieren. Kein Produkt-Deploy.
- Die Nacharbeit liegt im Produktstand `96fc19fb` aus `t3/pipeline-stage-one-view` bereit. Gemeldete Belegung und „Brain“ bei Test sind lesbar, der Neu-Punkt sitzt in der Kachelecke. Review `D8FCC27E` Version 5 zeigt beide Vorlagenvergleiche und Platz 3 vor und nach dem Wechsel. Gesamtlauf mit 171 Browserkombinationen, 1393 Unit-Tests, drei unabhängige Pipeline-Specs und die Bildsichtung sind grün.
- Bei Integration die GitHub-Läufe zum Commit prüfen und an `B8B5E8F6` belegen. Die offene Detailfrage bleibt als Hinweis an der Karte. Einbau, Version und Im Einsatz stehen in Stufe 1 auf „Noch keine Meldung“. Der getrennte Bau von Stufe 2 folgt seiner eigenen Karte. Kein Produkt-Deploy.
- Bildprüfung zu `234cd781`: Kriterienzahlen, Wartezeiten, Uhrzeiten, zugewiesene Abnahme sowie Textabstände anhand vorhandener Daten ergänzt. Die Rückleitung ist Stufe 2. Browser-Test für den fehlenden Kriterienbalken zuerst rot. Gesamtlauf des vorangehenden Stands 168 Kombinationen grün, unabhängige Prüfung grün. Nächster Schritt: Tests, vollständige Bildbelege und Review für den ergänzten Stand, dann Integration und CI.
- Zweites Review `C9A40770`: Vorlage erneut direkt abgeglichen. In der PWA liegen drei Platzkacheln am Handy nebeneinander, mit Leitungen über und unter der Reihe. Bildschirmkopf, Zahlen, Stauhinweis, Stationskästen, Abnahme-Raute, Übersichtsbereich und Position der Brain-Aufträge folgen der Vorlage. Layout-E2E rot auf `a767c75a`, nach der Angleichung in Chromium grün (390 und 320 px). Nächster Schritt: neue Gesamtaufnahmen und Review, alle Browser für die veröffentlichte Fassung prüfen.
- Nachforderung: vollständige Zielansicht aus dem Prototyp (Review `A90E384E`). `235c313c` liegt auf `origin/main`. Nacharbeit im selben Worktree: verzweigtes Diagramm, Bewegung entlang der Linie, Projektfilter und Suche, vollständiger Vergleich beider Ansichten. Neuer Test auf dem ersten Stand rot (keine Verbindungen zwischen den belegten Plätzen und Test) und mit der Nacharbeit in Chromium grün. Voller Nachlauf und Bildsichtung vor dem neuen Review.
- Konzept `bc352b6c` auf main (`993c47a5`). Neuer End-to-End-Test zuerst rot am fehlenden Einstieg.
- Umgesetzt: eigene Meldung aus `seats` als Pipeline, „Plätze“ bleibt Kapazität und Verwaltung, Teamfreigaben bleiben beim bestehenden Mitgliederüberblick. Keine Vertrags- oder Datenbankänderung. Das Produkt verwendet die vorhandenen Stapel, Zustände und Rechte, der neu ergänzte PDF-Vergleich dokumentiert alle Bewegungen.
- Lokal abgeschlossen: Build und 1393 PWA-Unit-Tests, Swift/SQLite mit 1692 Fällen (42 übersprungen), 165 Browserkombinationen einschließlich isolierter Nachläufe und neuer Pipeline in allen drei Browsern. Sechsseitiges PDF mit visuell geprüfter Seite 4. 15 Bildbelege mit Prüfzeilen liegen an `B8B5E8F6`.
- Nächster Schritt: Nacharbeit lokal abnehmen, Bildbelege der gesamten Ansicht an Karte `B8B5E8F6` hängen, erneut Review anfragen, GitHub-CI und unabhängige Prüfung abgleichen. Kein Deploy.

## Checkpoint 12.12.2026 – Konzept Pipeline als Ablaufdiagramm (`A7E53D50`, f-36cdba03)

- Erledigt: Konzept, PDF und Skizzen (Details `docs/STATUS.md`, `docs/konzepte/pipeline-ablaufdiagramm.md`). Nichts gebaut.
- Lino hat das Konzept am 12.12. freigegeben. Nächster Schritt: Karte `B8B5E8F6`, Pipeline-Seite mit vorhandenen Daten und Umzug der betreffenden Inhalte aus „Plätze“ im selben Schritt. Der Vertrag `seats.yaml` bleibt in Stufe 1 unverändert.

## Checkpoint 11.12.2026 – Assistenz-Chat PWA und Server (`E3B9995F`, f-fcc24891)

- Erledigt: Markdown in der PWA, Karten einmal benannt, 7-Tage-Verlauf, Vertraulichkeitstest (Details `docs/STATUS.md`).
- Offen: Server-Deploy (Lino); `--safe-mode` im Mac-Runner (todo-apple).

## Checkpoint 10.12.2026 – E2E an der Datumsgrenze (`F4DB7458`, f-e08991ac)

- Beide CI-Fehler lokal reproduziert und mit korrigierten Testdaten grün, siehe `docs/STATUS.md`.
- Nächster Schritt: PR-CI und vollständigen E2E-Lauf auf `main` gegen `sha-daea83b` belegen.

## Checkpoint 08.12.2026 – Assistent-Runner (`ECBA4F15`, f-3127f9a2)

- Erledigt: Ursache, Runner neu installiert, PWA-Meldung mit Tests (Details `docs/STATUS.md`).
- App-Meldung gemergt, Build 57 in TestFlight, Assistent antwortet (`runner.log` 17:42:28Z `done`).
- Offen: Server-Deploy der PWA-Meldung (Lino); HTTP 500 beim Auftrag-Holen mit Server-Logs untersuchen.

## Checkpoint 08.12.2026 – Deploy-Fehlalarm „Benötigt auf dem Server“ (`3B419B1C`, f-b1e77d89)

- Erledigt: Fix, Tests, E2E (Details in `docs/STATUS.md`).
- Gemergt (`d0859bc9`), CI und E2E grün, Image `sha-d0859bc` geprüft. Offen nur: Server-Deploy (Lino).

## Checkpoint 08.12.2026 – Chat 10c, Nachforderungen (`94781A2B`, f-14e4c3aa)

- Erledigt: Nachforderungen 2–5 auf `k8/chat-10c` (PR #142, todo-apple #67), 6 als „keine App-CI“ gemeldet.
- Nächste Schritte: Brain setzt Nachforderung 1 um (Kommentar „Auftrag ans Brain: …“ startet sofort) und belegt sie; neuer TestFlight-Build nach Sichtung; Abnahme, Merge, Server-Deploy bei Lino.

## Checkpoint 08.12.2026 – Chat 10c, Kommentar und Auftrag ans Brain (`94781A2B`, f-14e4c3aa)

- Erledigt: Server und PWA (todo PR #142), App (todo-apple PR #67), Build 54 archiviert (Details in `docs/STATUS.md`).
- Nächster Schritt: PR #142 und todo-apple PR #67 mergen; Server-Deploy (Lino); danach Auftrag ans Brain am Live-Server prüfen.

## Checkpoint 08.12.2026 – PWA ohne „Denksekunde“ (`0923C344`, f-7d9f1d65)

- Erledigt: gemeinsamer Zwischenstand je Unterseite, Messung und Tests (siehe `docs/STATUS.md`, `ENTSCHEIDUNGEN.md`).
- Nächster Schritt: PR auf `main`, CI und E2E prüfen; Auslieferung bleibt bei Lino.

## Checkpoint 07.12.2026 – Handbuch-Version an einer Stelle (`507937F2`, f-edadc6dd)

- Erledigt: Umsetzung und Probeläufe (siehe `docs/STATUS.md`). Offene PRs mit Handbuch-Änderung setzen beim Rebase zusätzlich `AgentManual.version` und streichen neue Versions-Abschriften in Tests.
- Nächster Schritt: keiner für diese Karte.

## Checkpoint 07.12.2026 – Chat 10b, Assistent über den Runner (`18182C9A`, f-958c4608)

- Erledigt: Nachforderungen B1–B12 auf `k6/chat-10b-pwa` (PR #122) und `k6/runner-assistent` (todo-apple #49); echter Ablauf mit freigegebenem Runner belegt (`docs/belege/chat-10b-runner-e2e.md`).
- Nächster Schritt: Abnahme und Merge; Server-Deploy und Runner-Installation bleiben bei Lino. Details in `docs/STATUS.md`.

## Checkpoint 05.12.2026 (27): Telefon T2-U, PWA-Gesprächsbildschirm (`C40D42B2`, f-c154d42a)

- Erledigt: PR #42 (auf PR #35). Gesprächsbildschirm Variante A mit Kapsel, Fragen-Karte, Z0–Z11, Barge-in, Z10, Warnung und Grenze. E2E phone-call grün; Bilder hell/dunkel 390/1280 an der Karte.
- Nächster Schritt: Abnahme; nach dem Merge von PR #35 auf main umstellen. Weg lokal und Rückfrage folgen, sobald der Server die Ereignisse liefert (7F1575D3).

## Checkpoint 05.12.2026 – Anhang-Namen und „überholt“ (`6E62CE6E` Punkte 2–4, f-3e38b50f)

- Umgesetzt auf `k6/anhang-namen-ueberholt`: Kürzung in der Mitte, voller Name per Tippen/Tooltip, Upload-Zeit; `superseded_at` mit REST, MCP `mark_attachment_superseded`, PWA-Gruppe „Überholt (n)“; Handbuch 1.85.0, Plugin 1.9.0.
- Nach Merge von PR #58 rebased: Handbuch 1.85.0 verweist auf `attachmentIDs`; ReviewFiles zeigt die Upload-Zeit. Nächster Schritt: PR, CI, Merge.
## Checkpoint 05.12.2026 – Sofort-Platz, Nachforderung R3 (`0812C8D9`, f-1a854839)

- **Stand:** Code und Bilder auf `t3/k2-sofort-platz` (Code `b0309537`, mit `main` zusammengeführt `343a62c2`), Details in STATUS „(R3)“. PR, grüne CI, Merge; kein Deploy.
- **Nächster Schritt:** E2E auf `main` prüfen, dann erneute Abnahme (f-1a854839). Beim Brain: `08F8989E` und Bestätigung „Offen vor dem Bau“.

## Checkpoint 05.12.2026 – ChatGPT-Connector (`D59716DA`, f-be638e80)

- Stand: Beide Kandidaten (Origin an `/mcp`, `client_id` per Basic) behoben, Tests rot→grün, E2E grün; Projektpflicht für ChatGPT nach Lino 4.12. 14:50 nicht gebaut; siehe STATUS 05.12. „ChatGPT als MCP-Client“.
- Nächster Schritt: nach Deploy durch Lino ChatGPT einmal echt verbinden (Anleitung `docs/CHATGPT-VERBINDEN.md`) und dabei die Server-Logs lesen, um den tatsächlichen Kandidaten festzuhalten.

## Checkpoint 05.12.2026 – Sofort-Platz, Nachforderung R2 (`0812C8D9`, f-1a854839)

- **Stand:** gemergt (PR #69, `20d8759a`); E2E auf `main` für diesen Commit grün (47516859883), CI grün auf dem PR und auf `009b12d3` (47517159984, enthält den Merge; der Lauf auf `20d8759a` wurde vom nächsten Push abgebrochen). Kein Deploy.
- **Nächster Schritt:** erneute Abnahme (f-1a854839). Beim Brain: `08F8989E` und Bestätigung der Punkte „Offen vor dem Bau“.

## Checkpoint 05.12.2026: Anhänge am Review (`4667F414`, f-c08545c4)

- Stand: Server, PWA, Vertrag und Handbuch auf `k1/review-anhaenge`; Details in STATUS.
- PR #58; Merge nach grüner CI. Kein Deploy, kein TestFlight. Nach dem Merge: Abnahme.

## Checkpoint 05.12.2026 – Sofort-Platz Nachforderung (`0812C8D9`, f-1a854839)

- **Stand:** Befunde der Abnahme umgesetzt und gemergt (PR #60, `e77ffa7e`); CI und E2E auf `main` für diesen Commit grün (Läufe 47504732669, 47504880215). Details in STATUS „Nachtrag 05.12.2026“. Kein Deploy.
- **Nächster Schritt:** erneute Abnahme (f-1a854839). Danach `08F8989E` (Orchestrator holt die Vergabe ab, Kacheltexte mitändern); offene Entscheidungen siehe ADR 0049.

## Checkpoint 05.12.2026 – Doppelte Helfer (`090F504D`, f-e53172a1)

- **Stand:** umgesetzt auf `k2/helfer-zusammen`, Details in STATUS und ENTSCHEIDUNGEN.
- **Nächster Schritt:** PR nach main, CI, Merge. `SettingsRuntime` auf `APNsSender.configured` umstellen, sobald `k5/sync-baum-aufraeumen` (dieselbe Datei) gemergt ist.

## Checkpoint 05.12.2026 (30): Plätze-Lagebild Runde 5 (`42EBA1D0`, f-4db85d4a)
- Stand: Branch `plaetze-lagebild-5`, A1 umgesetzt (STATUS Nachtrag 30), Bilder fürs Teammitglied an der Karte.
- Nächstes: PR, Merge, Fertigmeldung, Abnahme R5. Kein Deploy.

## Checkpoint 05.12.2026 (29): Plätze-Lagebild Runde 4 (`42EBA1D0`, f-4db85d4a)
- Stand: Branch `plaetze-lagebild-4`, N1–N3 (+ Nit N6) aus Abnahme R3 umgesetzt (STATUS Nachtrag 29), 18 Bilder an der Karte.
- Nächstes: PR, Merge, Fertigmeldung, Abnahme R4. Orchestrator-Seite bleibt beim Brain. Kein Deploy.

## Checkpoint 05.12.2026 (28): Plätze-Lagebild Runde 3 (`42EBA1D0`, f-4db85d4a)
- Stand: Branch `plaetze-lagebild-3` (PR #57), N1–N6 umgesetzt (STATUS Nachtrag 28), 24 Bilder an der Karte.
- Nächstes: Merge PR #57, Fertigmeldung, Abnahme R3. Orchestrator-Seite (`tools/seats.py`: `idleWithWork.reason`, Notiz ohne Doppelzählung) setzt das Brain um. Kein Deploy.

## Checkpoint 05.12.2026 (27): Plätze-Lagebild, Nachforderung (`42EBA1D0`, f-4db85d4a)
- Stand: Branch `plaetze-lagebild-2` (PR #49), Befunde B1–B11 umgesetzt (STATUS Nachtrag 27), main zweimal eingemischt. Grün: Swift 263 (0 Fehler), Vitest 1178, E2E seats-real-report/-orchestrator/-situation/seats/-team/-queue/-instant; echte Meldung von `tools/seats.py` an Wegwerfinstanz: 200, 24/24 Plätze, 21/21 Urteile.
- Nächstes: Merge PR #49, Bilder an der Karte, Fertigmeldung f-4db85d4a, erneute Abnahme. Orchestrator-Seite: `orders` als eigene Liste, „wartet grundlos“ getrennt in `header.verdicts`. Kein Deploy.

## Checkpoint 05.12.2026 – Zeitanzeige Abnahme R3 (`330C57F8`)

- **Stand:** Nits aus R2 behoben (`354f2b4e`, `197a2ac6`, `a57c5a3d`); 8 Bilder „Runde 3“ an der Karte. Details in STATUS „Abnahme Runde 3“.
- **Nächster Schritt:** PR nach main, CI prüfen, Fertigmeldung f-db3b4659. Offen: Löschbestätigungen der Bilder aus Runde 1 durch Lino.

## Checkpoint 04.12.2026 (spät) – Zeitanzeige Abnahme R2 (`330C57F8`)

- **Stand:** B1 bis B9 umgesetzt (`2f048488`, `93395117`), Apple-Reste in Unterkarte 65124E26. Details in STATUS „Abnahme Runde 2“.
- **Geprüft:** E2E Chromium, WebKit, mobile Safari je 8/8; 14 Bilder an der Karte.
- **Nächster Schritt:** PR nach main, CI, Fertigmeldung f-db3b4659, erneute Abnahme.

## Checkpoint 05.12.2026: UX-Umbau Schritt 6 „Einstellungen“ (`CA6A7FE4`)

- Stand: 10 Seiten gemergt (PR #64); Nachforderung (u. a. „Agenten-Zugriff“ verbindungszentriert) auf Branch `k2/ux-s6-nachforderung`; Details STATUS 05.12.
- Nächster Schritt: PR, CI, erneute Abnahme f-23bb867c. Kein Deploy.

## Checkpoint 04.12.2026: Karte von Hand an den Sofort-Platz (`0812C8D9`)

- Stand: Vergabe und Zurücknehmen in PWA und Server, auf der Warteschlange aus `15E7AF83` aufgebaut (STATUS, ADR 0049 Ergänzung).
- Nächster Schritt: Brain liest `get_seats.instant` und startet (`08F8989E`); danach Server-Deploy durch Lino.

## Checkpoint 04.12.2026: UX-Umbau Schritt 3 „Navigation + Aufgaben“ (`BF97A6C6`, f-c0fd8b89)

- Stand: umgesetzt auf PR #38 (Branch `t3/ux-umbau-schritt3-navigation-aufgaben`), Tests grün, Klickwege und Bilder in `design/ux-konzept/schritt-3/`. Vier statt fünf Bereiche bis Schritt 8 (Brain). Details STATUS 04.12. (26).
- Nachforderung der Abnahme (B1–B13) umgesetzt (STATUS Nachtrag 27): Heute mit Überfälligem, ein Eintrag „Agenten & Runner“, Konto → Einstellungen, Team-Zeile, Projekte am Computer ohne Doppelbaum, Weitere Ansichten unten.
- Nächster Schritt: erneute Abnahme; Merge von PR #38 (Frage ans Brain, ob die Session oder Lino merget, weil main die Doku-Seite automatisch deployt). Offen: B11 Kalender am Handy. Schritt 4 nur auf Auftrag.

## Checkpoint 04.12.2026 – „Heute“ Zähler/Liste (`DCFF6097`, f-7b56b823)

- **Stand:** Fix auf `k8/heute-zaehler` (Test `da75c675`). Details in STATUS.
- **Belegt:** E2E `today-count` rot auf `da75c675`, grün auf `5816c013`; `PlanningExtTests` 16 (2 übersprungen), vitest 1153.
- **Nächster Schritt:** PR nach main, CI, Merge. Kein Deploy.

## Checkpoint 04.12.2026 – Telefon T3 Server, Nachforderung (`385ECBD5`, f-035a0d1d)

- **Stand:** Befunde N0 bis N5 der Abnahme auf `t3/telefon-t3-nachtruhe` (PR #46) behoben, siehe STATUS „Nachforderung der Abnahme“.
- **Geprüft:** Tests zuerst `536975bf`; CI-Belege folgen in der Fertigmeldung und an der Karte.
- **Nächster Schritt:** Merge PR #46, dann erneute Abnahme. Danach App-Seite wie im Checkpoint darunter.

## Checkpoint 04.12.2026 – Telefon T3 Server (`385ECBD5`, f-035a0d1d)

- **Stand:** VoIP-Tokens, Anrufstart mit VoIP-Push und Anrufliste per REST und MCP auf `t3/telefon-t3-server` (PR #41). Details in STATUS „Nachtrag 04.12.2026 – Telefon T3“.
- **Geprüft:** CI 47429690911 grün (1467 Tests, `CallTests` 8/8). Lokal kein sparsam-Platz, MariaDB offen.
- **Nächster Schritt:** Merge PR #41. Danach App-Seite (PushKit-Token an `/v1/push/voip-devices`, CallKit meldet Ausgang an `/v1/calls/{id}/outcome`): nach „Annehmen“ startet die App das T2-U-Gespräch mit `callID` (Frage `686E9F8C`).

## Checkpoint 06.12.2026: Nachforderung Bildansicht-Zoom (`992DDF0D`, f-c7fc2b1a)

- Stand: alle sieben Punkte der Nachforderung umgesetzt und getestet (STATUS 06.12.2026), gepusht nach lokal grün.
- **Nächster Schritt:** Abnahme mit Bildern und Handy-Video (echtes Gerät fehlt); danach 98722EC1 kann `ZoomPane` für die PDF-Ansicht nutzen.

## Checkpoint 05.12.2026: Bildansicht-Zoom und PDF-Varianten (`992DDF0D`, `BE8064D1`, f-c7fc2b1a)

- Stand: Code, Tests und Doku committet (Branch `k5/bildansicht-zoom`, nicht gepusht bis lokal grün). Details in STATUS (05.12.2026).
- **Nächster Schritt:** grüne Gesamtläufe (E2E, `swift test`), Screenshots hell/dunkel bei 390 und 1280, PR; danach 98722EC1 kann `ZoomPane` für die PDF-Ansicht nutzen.

## Checkpoint 04.12.2026 (26): Plätze-Seite als Lagebild (`42EBA1D0`, `382D5679`, f-4db85d4a)

- Stand: Server und PWA gebaut und getestet (STATUS Nachtrag 26), PR #39. Kein Deploy.
- **Nächster Schritt:** Orchestrator `tools/seats.py` meldet `activity`, `verdict`, `waitingFor`, `idleWithWork`, `reviewer` und `orders` (auch in `_ohne_neue_felder`); danach Lino deployt. Apple-Plätze später gleich.

## Checkpoint 04.12.2026 – Zeitanzeige Langdruck (`330C57F8`)

- **Stand:** Langdruck-Blase für das genaue Datum auf Touch (`1847ef93`), E2E erweitert (`a9803d3e`). Details in STATUS „Nachtrag 04.12.2026 – Zeitanzeige“.
- **Geprüft:** E2E `timestamps` Chromium 7/7 und WebKit 7/7 grün (lokal, natives Backend).
- **Nächster Schritt:** Bilder an der Karte, PR nach main. Danach Review durch Lino.

## Checkpoint 04.12.2026 (25): CI stabil (`EDE35954`, `92FA980D`, f-d9c8869a)

- Stand: Fixes in PR #36 (STATUS Nachtrag 25), nur Tests und Workflows.
- Nächster Schritt: nach dem Merge zwei grüne CI- und Pages-Läufe auf main abwarten. `cold-start-requests` und `assignment:340` bekommen eigene Karten.

## Checkpoint 03.12.2026 – Claude-API Stufe 1 (`A3402FAD`)

- **Stand:**
  - Der Server beantwortet Personen-Nachrichten im Karten-Chat (Haiku, schwierig → Sonnet). Unklares bleibt für das Brain.
  - Freigabe je Projekt, Monatslimit, Verbrauchsanzeige mit 80-%-Warnung.
  - ADR 0049; Details in STATUS „Nachtrag 03.12.2026 – Claude-API Stufe 1“. Kein Deploy.
  - Bildsichtung des Brain umgesetzt und freigegeben (`688957b`, Nachtrag `4d34ca0f`); volle Suite grün (Swift 1353/0 Fehler, Vitest 1008).
  - Nachforderung f-b9ea9a80 umgesetzt (`fdea0a92`): Freigabe nach Projektnamen, Hinweis „Weitergegeben …“ in allen Fällen, Texte ohne Technik, Wächter überspringt Server-Antworten (Orchestrator-Branch `t3/chat-waechter-server-antwort`).
  - Abnahme Runde 2 umgesetzt: Hinweis nur in freigegebenen Projekten (B9), Kontrast der Hinweise (B10), Bilder ohne verdeckende Tab-Leiste (B13), Wächter als orchestrator#1 (B12).
  - Abnahme Runde 3 umgesetzt: Hinweise ohne Zusage einer Antwort, Freigabetext mit Folge und „Kundenprojekte nicht anhaken“ (B16), Nits B6, B7, B15, B17; B14 offen (C10D41E1).
  - Abnahme Runde 4 (Nits): ein Wort „nicht selbst beantwortet“ (N1) und Bild der Wächter-Bestätigung (N2).
  - Abnahme Runde 5: Hinweis „Die Nachricht wartet hier, bis jemand aus dem Projekt antwortet.“ stimmt auch bei Mac aus (B18); Wächter-Bestätigung ohne „weitergegeben“ und Ich-Form (B19, orchestrator#1); alle Bilder neu an der Karte, alte als überholt markiert (B11/B20).
- **Nächster Schritt:**
  - Erneute Abnahme durch das Brain (f-b9ea9a80), PR #15 nicht mergen bis dahin.
  - Brain merged orchestrator#1 (Bedingung vor dem Schlüssel).
  - Lino legt das Secret `todo_anthropic_key` an und gibt Projekte frei.
  - Danach Stufe 2.
## Checkpoint 03.12.2026: Seitenleiste, Nachforderung R1 (`24F7DABC`, f-0354720d)
## Checkpoint 03.12.2026: Brain verwaltet Verbindungen, Nachforderung R1 (`5DE65616`, f-97ce0d65)
## Checkpoint 04.12.2026: Brain verwaltet Verbindungen, Nachforderung R2 (`5DE65616`, f-97ce0d65)
## Checkpoint 04.12.2026: Brain verwaltet Verbindungen, Nachforderung R3 (`5DE65616`, f-97ce0d65)
## Checkpoint 04.12.2026: OpenAI-Stimme vom Server (`E0D21E27`, f-af159cb8)

- Stand: Server-Endpunkt und Zähler pro Nutzer (STATUS Nachtrag 19), Runner im Apple-Repo ruft ihn.
- Nächster Schritt: Deploy mit OpenAI-Secret (Lino), dann Hörprobe; Grenze je Person mit 4504D313.

## Checkpoint 04.12.2026 (25): Telefon T2, Fragen klären per Gespräch, Server (`47829A7A`, f-7b3c1ef3)

- Stand: Server-Teil auf Branch `t3/t2u-server` (PR #35), STATUS Nachtrag 25. Nur Weg OpenAI Realtime.
- Nächster Schritt: CI grün, Deploy-Plan an der Karte, Deploy durch Lino; danach App-Teil und Weg lokal als eigener Stand.

## Checkpoint 04.12.2026 (23): update.sh und Deploy-Sperre (`2A623F30`, f-1ecc2a45)

- Stand: gebaut und offline getestet (STATUS Nachtrag 23). Kein Deploy, kein Eingriff am Server.
- **Nächster Schritt:** Lino führt `deploy/swarm/update.sh` auf dem Server aus, nachdem der Branch `deploy` neu geschrieben wurde. Hängt dort noch die alte Sperre ohne Angaben, meldet das Skript sie und bietet die Freigabe an, wenn sie verwaist ist.

## Checkpoint 04.12.2026: Löschanträge gebündelt (`E0BAE513`, f-fcfb55d2)

- Stand 12:20: Code fertig, Vitest 1105/1105 grün; Backend-Filterlauf 87/89 (2 Fehler im Testaufbau, behoben, Nachlauf offen); Backend-Gesamtlauf, svelte-check und E2E `deletion-bundles` warten auf einen freien Platz.
- Nächster Schritt: Prüfungen, Bilder, Push, CI, Validierung, Apple-Branch prüfen, Upload-Tor.
- Stand 14:12: `DeletionBundleTests` 6/6 und `swift build` grün. E2E 12:55 rot (Upload im neuen Spec ohne Upload-Token, behoben; `action-requests` blieb bei der Passkey-Einrichtung hängen, Ursache offen). Nachlauf und Apple-Tests warten seit über 1 h auf einen `sparsam`-Platz. Nicht gepusht. Apple: uncommittet in `/Users/linolaske/.t3/worktrees/todo/loeschbuendel`.
- Stand 18:20: Backend und Apple auf `origin/main` rebast. Apple committet (`37d9ef0`, Branch `k1/loeschantraege-buendeln` im Apple-Repo, Worktree `~/.t3/worktrees/todo/loeschbuendel`): TodoCore 640 Tests, 0 Fehler (44 übersprungen), iOS- und Mac-Build grün, beides vor dem Rebase. Nach dem Rebase ist nichts gebaut oder getestet.
- Blocker: Der Lauf (volle Swift-Suite, Build, E2E) wartete 16:15–18:15 vergeblich auf einen `sparsam`-Platz (rund 50 wartende Prozesse). Nächster Schritt in ruhiger Zeit: volle Suite, `scripts/web-check.sh deletion-bundles action-requests for-you`, Apple-UI-Test mit Bildern (`DeletionBundleUITests`), Push, CI, Validierung, Upload-Tor, TestFlight.


## Checkpoint 04.12.2026 (19): Plätze-Warteschlange gebaut (`15E7AF83` Teil 2, f-875cbf10)

- Stand: gebaut und getestet (STATUS Nachtrag 19), Bilder an der Karte, Review an Lino. Kein Deploy.
- **Nächster Schritt:** Orchestrator `tools/seats.py`: rank, priority, priorityLabel, model, deadline und den Sofort-Platz melden, `wish` aus `get_seats` lesen und umsetzen. Danach Linos Review-Antwort (Kopfleiste ja/nein).

## Checkpoint 04.12.2026: Prüfkarte an die Agenten-Verbindung (`D784060E`)

- Stand: Prüfkarte nach „Holen“ geht an die zuletzt genutzte Verbindung des Projekts (`PUT /v1/tasks/{id}/assignee-connection`, `list_for_me`). Details in STATUS.md (Nachtrag 18).
- R1-Nachforderung umgesetzt (STATUS Nachtrag 20): kein stilles Hochladen beim Holen, „Im Pull Request #N“, Hinweis auf anderen Branches, „Zuständig: Agent „…““.
- R2-Nachforderung umgesetzt (STATUS Nachtrag 22): Holen merkt sich der Server (`deploy_pulled_files`, `deploy_pull_already_open`), GitHub-Einrichtungsfehler ohne Wiederholen, Nits.
- R3-Nachforderung umgesetzt (STATUS Nachtrag 24): Kontrast im Fehlerkasten, „← Erneut holen“ nach geschlossenem PR, Nits.
- R4-Nachforderung umgesetzt (STATUS Nachtrag 25): Konflikt-Satz bei fehlendem GitHub, neutraler Hinweis bei offenem PR, „Geändert“ statt „Konflikt“ im PR.
- Nächster Schritt: Abnahme R5; danach Folgekarte `491F9845` „Blöcke holen“ und ggf. Verbindung im Kartenfenster wählbar machen.

## Checkpoint 04.12.2026: Brain verwaltet Verbindungen, Runde 6 (`5DE65616`, f-97ce0d65)

- Stand: siehe STATUS Nachtrag (18), (17), (16), (15) und (12).
  - Linos V1–V4 sind umgesetzt: Projekte werden im Antrag gestrichen, die Skripte beantragen über das Brain (Orchestrator `3513bc01`).
  - Es gibt keinen Web-Push und keine Sperrliste. Kapitel 8 entspricht dem Bau; Bilder in `docs/screenshots/verbindungsantrag/`. Entfernen außerhalb der Vollmacht, Rückgängig/Wiederherstellen, alte Anmeldung bis zur Abholung, Konzeptkapitel 8 mit PDF.
  - Nachforderung aus Abnahme R4 ist abgearbeitet: Bilder der neuen Verbindung (3b–3g), das echte Skript im E2E, Protokollbilder ab der Überschrift, „Vom Brain angelegt am …“. Selbstabnahme und Inventar liegen im Orchestrator unter `runtime/nachweise/f-97ce0d65-r5-*`.
  - Nachforderung aus Abnahme R5 ist abgearbeitet (STATUS Nachtrag 18): ein Name je Recht, Rückfrage vor dem Widerruf einer neuen Verbindung, Protokollbild am Desktop, NEUER-RECHNER.md, Bildunterschrift S. 7. Lino hat das Review BCA0B902 am 4.12. um 13:10 angenommen; Abnahme R6 verlangt Belege an der Karte und ein neues Review mit der Rückfrage. Nachweise unter `runtime/nachweise/f-97ce0d65-r6-*`.
- Lino zu 84B62AAC (4.12. 11:31): keine einzelnen Löschanträge; gesammeltes Löschen wird eine eigene Karte im UX-Umbau (legt das Brain an).
- **Nächster Schritt:** Linos neues Review und die Abnahme R7 abwarten. Der Server-Deploy bleibt bei Lino.

## Checkpoint 03.12.2026 (10): Plätze für Team-Mitglieder (`EF38C247`)

- Stand: gebaut (ADR 0049, `seats.yaml` 1.1.0, Server-Filter, PWA, Tests); Details in STATUS 03.12. (10). Kein Deploy.
- Nächster Schritt: Bildsichtung/Review durch Lino (Bild aus Sicht des Teammitglieds); danach zweite Stufe „Zugriff anfragen“ (Baustein aus Konzept Kapitel 5) und Karten 2/3 des Berechtigungskonzepts.

## Checkpoint 04.12.2026: Seitenleiste, Nachforderung R5 (`24F7DABC`, f-0354720d)

- Stand:
  - R4 ist auf main.
  - R5: Der Projektname bleibt in der vollen geteilten Zeile ganz, die Aufgabenzahl weicht. „Neu laden“ im Handy-Menü ist 44 px groß.
  - Details: STATUS 04.12. (21).
- Nächster Schritt: Abnahme R6; Apple-App in Folgekarte `652BCAD4`; Server-Deploy bei Lino.

## Checkpoint 03.12.2026 – Nachforderung f-131cbb00 (`7CF265B4`)

- Stand: B1–B3 und N1–N4 umgesetzt (STATUS-Nachtrag), MariaDB-Protokoll im Nachweisordner.
- Nächster Schritt: erneute Abnahme; danach Schritt 8 auf `GET /v1/planning/timeline` und `/timeline/unscheduled`.

## Checkpoint 25.12.2026 – UX-Umbau Schritt 8: Zeitleiste, lesen (`3FA84340`, f-280a3157)

- Stand: Bereich `/timeline` in der PWA (`web/src/lib/components/timeline/`, Regeln in `web/src/lib/timeline.ts`), PR #354, Zweig `brain/3fa84340-1225`. Kein Server- und kein Vertragswechsel.
- Prüfung: `web/tests/timeline.test.ts`, `web/e2e/timeline.spec.ts` (Bilder im CI-Artefakt `playwright-pictures`, Ordner `zeitleiste`).
- Nächster Schritt: Schritt 9 „ziehen“; Zeitleiste in der Apple-App als eigene Karte.

## Checkpoint 03.12.2026 – UX-Umbau Schritt 7: Zeitleiste, Daten (`7CF265B4`, f-131cbb00)

- Stand: `start_on`, Timeline-Endpunkt, Meilenstein-PATCH, MCP-Feld, Verträge und Handbuch umgesetzt (Details STATUS 03.12.).
- Nächster Schritt: Schritt 8 „Zeitleiste, lesen“ in der PWA auf `GET /v1/planning/timeline`; danach Sync-Feld `startOn` für Apple (Folgekarte).

## Checkpoint 03.12.2026 – UX-Umbau Schritt 2 „Ein Kartenfenster“ (`5D791330`, f-a117e8e4)

- Stand: Das Kartenfenster ersetzt das Aufgabenfenster. Es hat drei Reiter, schlanke Zeilen mit Menü „⋯“ und leitet alte Adressen weiter. Klickwege und Bilder liegen in `design/ux-konzept/schritt-2/`, Details in STATUS 03.12. Kein Deploy.
- Abnahme-Nacharbeit 04.12. (B1–B11): gemeinsames Kartenmenü mit Status, Planung am Handy oben, Barrierefreiheit, Notizen nur im Verlauf, deutscher Anhang-Knopf, Gründe ohne Recht, Bilder mit „Hier prüfen“, Klickwege 1/2b/3. Details in STATUS 04.12.
- Abnahme-Runde 3 04.12. (B1–B9): Status unter dem Titel, Seitenspalte ohne Recht nur lesend mit Grund, erster Handy-Bildschirm mit Beschreibung und Reitern („Weitere Felder“), Schalter ohne „Wächter“, 20 neue Sammelbilder unter `design/ux-konzept/schritt-2/sammelbilder/`. Details in STATUS 04.12. (Runde 3).
- Nächster Schritt: neue Abnahme bzw. Lino probiert es auf dem Handy aus (Review an der Karte). Schritt 3 „Navigation“ gibt es nur auf Auftrag.

## Checkpoint 03.12.2026: Konzept Berechtigungen und Sichtbarkeit (`C10D41E1`, f-6f70df6f)

- Stand: Konzept als PDF mit Bildern unter `design/berechtigungskonzept/` (siehe STATUS 03.12.). Nichts umgebaut. Teil-Review Plätze `0868A127` auf `EF38C247` angenommen, Gesamt-Review auf `C10D41E1`.
- Gesamt-Review `433071C2` auf `C10D41E1` gestellt (3.12., Commit `732bf33`, PDF 53 Seiten an der Karte, Abnahme-Agent „ja“). Lino entscheidet elf Punkte (G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1) und bestätigt die Präzisierung zu P2 (Sperrgrund als festes Wort; für den Bau als Kommentar auf `EF38C247`). Karte 3 braucht G1 und G2 und ist wegen des neuen Papierkorbs Größe L.
- Nachforderung der Brain-Abnahme eingearbeitet (3.12., Commit `cd79c11`): PDF jetzt 81 Seiten mit 17 Mockups in Kapitel 5 und 62 Bildern der App in Kapitel 4. Neues PDF `berechtigungskonzept-cd79c11.pdf` an der Karte (Build `konzept-cd79c11`), Kommentar `B8170ECB` am Review, Entscheidung `CD771F78`. Das alte PDF ist zum Löschen angemeldet (Anfrage `87C5522C`, Lino bestätigt). Das Review `433071C2` bleibt offen; nächster Schritt ist die neue Abnahme durch das Brain, danach Linos Entscheidungen.
- Zweite Nachforderung eingearbeitet (3.12.): Galerie als Ausschnitte, Apple-App- und Kalender-Bilder, Nits aus Kapitel 5. PDF 88 Seiten; an der Karte hängt das aktuelle PDF. Das PDF vom Stand `732bf33` ist gelöscht (Anfrage `87C5522C` ausgeführt). Ältere Zwischenstände (PDF `cd79c11`, zwei Kurzfassungsbilder vom Stand `732bf33`) hängen noch an der Karte, bis Lino ihre Lösch-Anfragen in Todolino bestätigt; maßgeblich ist immer das PDF mit dem jüngsten Commit im Namen. Anhangsliste für die Abnahme: `~/Development/orchestrator/runtime/abnahmen/f-6f70df6f-anhaenge/`. Nächster Schritt unverändert: Abnahme durch das Brain, dann Linos Entscheidungen.
- Dritte Nachforderung eingearbeitet (3.12., Commit `3419f28`): Bild 4.53 zeigt die geerbte Freigabe (UI-T4), Anhang UI-D4 an das Bild angeglichen. PDF `berechtigungskonzept-3419f28.pdf` an der Karte. Das Review `433071C2` ist zurückgezogen, weil sich seine Zusammenfassung nicht ändern ließ; **es gilt das neue Review `8FBCEEB2`** mit aktuellen Zahlen (88 Seiten, 11/26/27/5). Lösch-Anfragen für ältere Anhänge warten auf Lino: PDF `cd79c11` (`80D87209`), PDF `1558195` (`CFE0082D`), zwei alte Kurzfassungsbilder (`5E1F2694`, `7F58B0C0`).
- Lino hat das Review `8FBCEEB2` am 3.12. 14:38 mit „Änderungen“ entschieden: „Die 88 Seiten kann sich ein Agent durchlesen. Für mich bitte eine Fassung mit maximal 10 + Alle Fragen als Fragen in Todolino“. Umgesetzt (Commit `13721cb`): Kurzfassung `design/berechtigungskonzept/kapitel-lino.pdf` (9 Seiten, Quelle `kurz/lino.html`, Bau mit `node render.mjs lino`), an der Karte als `berechtigungen-kurzfassung-lino.pdf`. 13 Rückfragen an `C10D41E1` (P2, G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1, alte Anhänge löschen), je mit Seitenverweis. **Nächster Schritt:** Linos Antworten abwarten (`list_open_questions` mit taskID, Status answered), daraus die Umsetzungskarten nach Kapitel 7 anlegen. Das 88-Seiten-PDF bleibt die Fassung für Agenten.
- Abnahme R5 der Kurzfassung eingearbeitet (3.12.): Bild 2 als lesbarer Ausschnitt, Bild 3 endet an einer Zeilengrenze, M1 nennt beide Bedingungen (Mac-Besitzer lässt das Projekt zu und der Startende darf im Projekt Agenten starten), D1-Optionen in der Reihenfolge der langen Fassung, Aufräumfrage nennt, was bleibt und wo Lino bestätigt. Rückfragen und Review `41EB6EFE` bleiben unverändert gültig; den vollständigen Wortlaut zu M1 hat das Brain in den Chat der Frage `0331CE00` geschrieben.
- Linos Antworten (3.12., am Board gelesen, `list_open_questions` mit taskID): **alle 13 Rückfragen wie empfohlen** (P2, G1, G2, O1, O2, D1, S1, S2, M1, M2, K1, A1 und die Sammelfrage zu alten Anhängen). Mit P1 bis P3 sind damit alle vierzehn Entscheidungen gefallen. M1 gilt mit beiden Bedingungen (Wortlaut im Chat der Frage `0331CE00`). Das Review `41EB6EFE` zur Kurzfassung hat Lino um 15:00 angenommen.
- Entscheidungen in die lange Fassung übernommen (3.12., Commit `636ff45`): Tabelle in `teile/00-kurzfassung.html` mit Spalte „Entschieden“, Blöcke in `teile/30-plaetze.html` (P2), `teile/40-bestandsaufnahme.html` (G2) und `teile/60-faelle.html` (neun Blöcke) tragen „Entschieden 3.12. (wie empfohlen)“, Kapitel 7 sagt, dass keine Karte mehr auf eine Entscheidung wartet. Geprüft: `zaehle.py` unverändert (189 Fundstellen, 69 Zeilen), PDF 88 Seiten, Markierung auf S. 1–2, 42, 66–69. An der Karte: `berechtigungskonzept-636ff45.pdf` (Anhang `C1BBD04A`). **Offen bei Lino:** zwei Löschungen bestätigen, altes PDF `3419f28` (Anfrage `89C2CB1A`) und erste Kurzfassung `87BBED55` (Anfrage `4147BDB2`). Die Kurzfassung `kapitel-lino.pdf` ist bewusst unverändert: Sie ist die angenommene Fassung und zeigt die Fragen so, wie Lino sie beantwortet hat. **Nächster Schritt:** nichts am Konzept; Umsetzungskarten nach Kapitel 7 legt das Brain mit eigenem Auftrag an.
- Nächster Schritt: `EF38C247` bauen (P1–P3 am 3.12. entschieden; den Bauauftrag vergibt das Brain) (Folge-ADR 0049, `contracts/seats.yaml` additiv, Testliste in Abschnitt 3.7). Alle Entscheidungen sind gefallen; die Reihenfolge der weiteren Karten steht in Kapitel 7 (Karte 2 „Klartext statt Forbidden“, Karte 3 „Sonderregeln öffnen, Papierkorb“ mit G1 und G2).
- Umsetzungskarten nach Kapitel 7 (3.12., f-d46211c8): Alle dreizehn Positionen haben eine Karte am Board, IDs und Abhängigkeiten stehen in `design/berechtigungskonzept/umsetzungskarten.md` (auf main). Die Korrekturen aus Abnahme R1 hat das Brain am 3.12. eingetragen (Beleg: Fortschritt `0943EF95` und `8BA8A661` an `C10D41E1`): Karte 10 ist die eigene Karte `140616B0`, `A3402FAD` ist nicht mehr blockiert, `5364575A` liegt in Todolino, `5DE65616` gehört zu Karte 4 (`BBD9F607`). Karte 1 (`EF38C247`) ist in Arbeit (f-2cf9e148), nicht erledigt. Abnahme R2 verlangte nur noch den Nachzug der Datei, erledigt. **Offen beim Brain:** Quellzeile der zehn Kartentexte von Commit `ed8b62ee` auf die Zeile aus dem Abschnitt „Quellzeile“ der Datei ändern. **Nächster Schritt:** nichts im Repo; gebaut wird je Karte mit eigenem Auftrag, startbar sind 2, 3, 4, 7 und 13.

## Checkpoint 03.12.2026 (9): Konzept „Chat sichtbarer machen“ (`8085EBED`)

- Stand: UX-Konzept §10 mit Mockups und Kurzfassung (PDF) auf `main`, nichts gebaut; Details in STATUS 03.12. (9).
- Nächster Schritt: Das Brain trägt Fragen, Review und Anhänge aus `design/ux-konzept/chat/kartentexte.md` und `inventar.md` an die Karte; nach Linos Antworten Schritt 10a (Reiter „Chat“) schneiden.

**Runde 2 (Commit `3c102dc2`):** Befunde der Abnahme eingearbeitet (Tabelle „Befunde der Abnahme“ in
`design/ux-konzept/chat/kartentexte.md`). Stand: 84 Bilder, PDF 10 Seiten, Tests 6 von 6 grün. Nichts gebaut. Wartet auf: Brain
stellt die acht Fragen und das Review an Karte `8085EBED`, Lino antwortet. Danach Schritt 10a laut `design/ux-konzept/konzept.md` §7.

**Fassung 3:** Linos Entscheidungen (`EA8FE21C`) eingearbeitet: nur Runner, keine Begrenzung, kommentieren und Aufträge ans Brain,
Rolle „Bearbeiten“. Dateien enden auf `-r3`. Fünf offene Fragen in `design/ux-konzept/chat/kartentexte.md`. Wartet auf: Brain
stellt Fragen und Review an Karte `8085EBED`, Lino antwortet. Danach Schritt 10a laut `design/ux-konzept/konzept.md` §7.

**Fassung 4:** „keine weiteren Nutzer“ eingearbeitet (Assistent nur Lino und ein Teammitglied), Schreibrolle im Projekt-Chat als Auslegung
mit Frage; sieben fertige Rückfragen in `design/ux-konzept/chat/kartentexte.md`. Wartet auf Brain (Fragen stellen) und Lino.

**Fassung 5 (04.12.2026):** Lino hat alle sieben Rückfragen beantwortet; Antworten als entschieden in `konzept.md` §10.0 und in
`chat/kurzfassung-r5.pdf`. Konzept abgeschlossen, keine offene Frage. Nächster Schritt: 10a laut §7, sobald beauftragt.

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

## Checkpoint 03.12.2026 (7): Brain verwaltet Verbindungen (`5DE65616`)

- Stand: `revoke_connection`, `request_connection` mit Bestätigung `connect_service` und Gerätecode, PWA „Wartet auf deine Bestätigung“ und „Doppelt“; Details in STATUS 03.12. (7). Kein Deploy.
- Nächster Schritt: Review durch Lino; danach Wächter-/Einrichtungsskripte auf `request_connection` umstellen (Gerätecode abholen statt Browser-Anmeldung) und die offenen Punkte aus STATUS (7).

## Checkpoint 03.12.2026 (6): Seitenleiste markiert offene Fragen und Reviews (`24F7DABC`)

- Stand: `summary.concerningByProject` (command-center.yaml 1.14.0) und Abzeichen in der PWA-Seitenleiste, blockierend rot mit Symbol; Details und Prüfungen in STATUS 03.12. (4). Kein Deploy.
- Nächster Schritt: Abnahme; native App als Folgekarte (dasselbe Feld nutzen); Server-Deploy bei Lino.

## Checkpoint 03.12.2026 (5): Was ist neu in update.sh (`1A69D7DF`, f-b9ec0d6d)

- Stand: Änderungsliste im Image-Label, Anzeige vor der Bestätigung, Fallback ohne Liste; Details in STATUS 03.12. (5). Kein Deploy.
- Nächster Schritt: nach dem Merge `update.sh --dry-run --tag sha-<neu>` gegen GHCR als Echtprobe; Server-Update bei Lino.

## Checkpoint 03.12.2026 – Drei Korrekturen am Deploy-Reiter

- Stand: Wiederherstellen-Text, Dateizeilen im Verlauf und Fortschrittsanzeige implementiert. Die roten und grünen Browserläufe sind belegt. Die Bilder hängen an den drei Karten. Lokale Swift- und Web-Prüfungen sowie die unabhängige Nachabnahme sind grün. Details und Vertrag unter STATUS und ADR 0048.
- Nächster Schritt: Nach der Integration GitHub-CI und Browser-E2E auf main prüfen. Server-Deploy bei Lino.

## Checkpoint 03.12.2026 (3): Nachforderung f-6b118920, Runde 2 (`E3A96243`)

- Stand: Löschen als eigener Schritt (Test `delete`, Lauf `failedPath`), Sperrcodes je Grund plus `deploy_target_unresolvable`, Host in der Sperrmeldung, Befunde 5 und 6, Bilder mit „Hier prüfen“-Zeilen; Details in STATUS 03.12. (3). Kein Deploy.
- Nächster Schritt: erneute Abnahme durch das Brain; Server-Deploy bei Lino.

## Checkpoint 03.12.2026 (2): Nachforderung f-6b118920 (`E3A96243`)

- Stand: Löschcode `deploy_delete_denied`, Betriebsschalter `DEPLOY_ALLOW_OWN_SERVER` mit eigenem Code `deploy_target_own_server`, Bilder 390/1280 hell/dunkel; Details und Testnachweise in STATUS 03.12. (2). Kein Deploy.
- Nächster Schritt: erneute Abnahme; Lino entscheidet, ob die eigene Serveradresse ab Werk gesperrt bleibt; Server-Deploy bei Lino.

## Checkpoint 03.12.2026: Deploy-Sperren und chtimes (`E3A96243`, f-6b118920)

- Stand: umgesetzt, auf Variante A zusammengeführt, gepusht (`00c7fa7`), CI und E2E grün (siehe STATUS 03.12.), ADR 0039 Nachtrag, `deploy.yaml` 1.13.0, Handbuch 1.67.0. Kein Deploy.
- Nächster Schritt: Lino entscheidet über die Sperren-Liste auf der Karte (die wirkungslose Einstellung `security.deployPrivateTargets` ist seit `D091535A` entfernt); Server-Deploy bei Lino.

## Checkpoint 02.12.2026 – Deploy-Reiter, zweite Nachforderung

- Linos Entscheidungen sind umgesetzt. Die Freigabeseite gilt für eigene Aktionen und Vorschläge. Der Reiter zeigt den Verlauf, die betroffene Prüfseite und die Zahl ausgewählter Dateien außerhalb der sichtbaren Liste.
- Lokale Prüfungen am Wegwerfziel und Bildbelege sind im Nachweisordner der zweiten Nachforderung abgelegt. Danach prüft die Hauptsession den Commit und übernimmt Integration und CI.

## Checkpoint 02.12.2026 – Deploy-Reiter, Variante A

- Ziel: Dateien im Projekt vergleichen und übertragen. Die vier Pflichtfälle decken neue Dateien, PHP-Reihenfolge, HTTP-Fehler mit Rückweg und eine fehlende Datei vor dem ersten Schreiben ab.
- Stand und Prüfbelege für die nachgearbeiteten Befunde stehen im jüngsten Deploy-Checkpoint in `STATUS.md`. Mehrere Prüfseiten, PHP-Pfade, Teil-Upload und Rückweg sind in ADR 0048 dokumentiert.
- Nächste Schritte: erneute unabhängige Abnahme des Reiters und Klärung von Wortwahl, Prod-Freigabe und voreingestellter Prüfkarte. Integration und CI-Prüfung übernimmt die Hauptsession.

## Checkpoint 02.12.2026: Plätze-Übersicht, erster Schritt (`2E48429F`)

- Stand: `PUT/GET /v1/seats` und MCP `report_seats`/`get_seats` (ADR 0047), PWA-Ansicht „Plätze“ nur lesend; Tests rot, dann grün, echter E2E in drei Browsern, Bilder hell/dunkel 320/390/1280.
- Nächster Schritt: Review von Lino (Aussehen); Brain-Gegenstück (Wächter ruft `report_seats` auf); danach Drag-and-drop (Zuweisung als Ereignis an das Brain) und Sofort-Platz.

## Checkpoint 02.12.2026: Server-Änderungen in einen Branch holen (`D784060E`)

- Stand: Im Deploy-Reiter wählt man Dateien „nur auf dem Server“ oder „verschieden“ und drückt „In Branch holen“ (Branch `server/*` und Pull Request über den vorhandenen Weg, Schalter „Prüfkarte für einen Agenten anlegen“, Standard an). Handbuch 1.66.0. Tests zuerst rot (vitest `deploy-branch`, E2E `deploy-tab`, Swift `AgentManualTests`), dann grün. Details in STATUS.md.
- Nächster Schritt: Review von Lino (Aussehen, Prüfkarte ohne Verbindungs-Zuweisung); danach Teil-Upload je Änderungsblock, dann Upload aus dem Reiter.

## Checkpoint 02.12.2026: Deploy-Reiter, erster Schritt (`E3A96243`)

- Stand: Reiter „Deploy“ (nur mit Ziel), Vergleichsliste, Detail nebeneinander, nur Ansicht. `deploy-tab.spec.ts` rot, dann grün in drei Browsern; E2E-Rot auf `a566e22` behoben (Tests, `18792da`). Details in STATUS.md.
- Nächster Schritt: Review von Lino (Aussehen); danach Teil-Upload je Änderungsblock mit Vorschau, dann Upload aus dem Reiter.

## Checkpoint 01.12.2026: Handy-CLS (`FB89211B`, Folgeschritt)

- Stand: Handy-CLS 0,040 → ≈0 (Schnell-Hinzufügen-Zeile erst nach dem Laden). Test `cls-list-load.spec.ts` rot, dann grün. Details in STATUS.md.
- Nächster Schritt: Kaltstart-Anfragen bündeln (20 API-Aufrufe beim ersten Öffnen), eigene Karte.

## Checkpoint 01.12.2026: Board bei ca. 960 px (`FB89211B`)

- Stand: Spalten schrumpfen ab 768 px bis 176 px, dritte Spalte bei 960 px sichtbar. Test `board-columns-width.spec.ts` (rot, dann grün), Chromium/Firefox/WebKit grün. Details in STATUS.md.
- Nächster Schritt: Handy-CLS (0,040) und Kaltstart-Anfragen (20 API-Aufrufe) aus `E6895483`, falls die Frist reicht.

## Checkpoint 01.12.2026: Skelette, Animationen, Tempo (`E6895483`, Schritt 2)

- Erledigt: PR #13 gemergt (`7f1e39d`); Skelette nach 150 ms, ruhige Animationen mit reduced-motion, Brotli/gzip-Auslieferung (`91e7e2d`); Messung vorher/nachher in `docs/STATUS.md`.
- Nächster Schritt: Review durch Lino abwarten; danach Kaltstart-Anfragen bündeln (20 API-Anfragen) und Handy-CLS 0,040 eingrenzen. Abstimmung mit Bedienkonzept `03BA5012` bleibt Voraussetzung für neue Bedienelemente.

## Checkpoint 01.12.2026: Gewählten Reiter je Projekt im Browser merken

- Implementierung und lokale Prüfung abgeschlossen, einschließlich zweier Browser. Verhalten und Nachweise stehen in `docs/STATUS.md`.
- Nächster Schritt der Hauptsession: den Branch `pwa-remember-project-tab` als PR nach `main` bringen, GitHub-CI prüfen und den Merge verifizieren.

## Checkpoint 01.12.2026: Karten ohne Springen (`E6895483`, Schritt 1)

- Erledigt: Bestätigung sofort, weiches Einklappen, Zurücknahme bei Fehler in „Für dich“ und Kommandozentrale; Messung und Nachweise in `docs/STATUS.md`.
- Nächster Schritt: PR, CI, Merge. Danach Schritt 2 der Karte (Skelette, Animationen allgemein, Tempo-Messung, Kartenfenster und Karten-Raster).

## Checkpoint 01.12.2026: Neues Projekt für Brain und Wächter freigeben (`72C56880`)

- Erledigt: PWA-Dialog „Projekt hinzufügen“ mit „Freigeben für“; Nachweise in `docs/STATUS.md`.
- Nächster Schritt: CI auf dem PR, Merge auf `main`, E2E auf dem gebauten Image. Danach Deploy durch Lino.

## Checkpoint 01.12.2026 (Nacht): Kanal je Aktivität und Karte (`D2C92F5A`, ADR 0046)

- Erledigt: Backend, Verträge, PWA-Symbol; Nachweise in `docs/STATUS.md`.
- Nächster Schritt: Merge auf `main` und CI prüfen. Danach Deploy durch Lino (`App migrate --yes` vor `serve`); Swift-Anzeige im Apple-Repository, falls gewünscht.

## Checkpoint 30.11.2026 (Nacht): Produktion mit Pflicht-Freigabe (Teil 4 von `682BB5C2`, ADR 0045)

- Erledigt: Backend (`confirmProd`, Prod nur verschlüsselt) und PWA (Knopf „Auf Prod hochladen“, Bestätigungsschritt). Stand und Nachweise in `docs/STATUS.md`. Swift folgt im Apple-Repository.
- Nächster Schritt: Teil 5, Automatik, Review-Folge und Push (§8.4/8.5/8.9) umsetzen oder als Teilkarten mit Grund ablegen; E2E-Abnahme; TestFlight über das Tor.

## Checkpoint 30.11.2026 (Nacht): Upload-Knopf und Sync-Ansicht (Karte `EABB035C`, Teil 3 von `682BB5C2`)

- Erledigt: Backend 1.9.0 und PWA (Einzelheiten, Nachweise und Lehre in `docs/STATUS.md`). Swift folgt im Apple-Repository.
- Nächster Schritt: Prod über FTPS mit Pflicht-Freigabe durch eine Person (Knopf „Auf Prod hochladen“), dann Automatik, Review-Folge und Push (§8.4/8.5/8.9), E2E-Abnahme, TestFlight über das Tor.

## Checkpoint 30.11.2026 (spät): Ausschlüsse aus PhpStorm und Erstupload (Karte `2A06456E`, Teil 2 von `682BB5C2`)

- Erledigt: `/x` trifft auch Ordner; Vorschau „Aus PhpStorm übernehmen“ aus Text, Datei oder Repo (PWA); Ausschlüsse in Swift bearbeiten; Erstupload sperrt nur, was der Server nach dem Commit geändert hat. Einzelheiten und Lehre in `docs/STATUS.md`.
- Nächster Schritt: Teil 3 (EABB035C), Upload-Knopf und Sync-Ansicht nach PhpStorms „Diff Between“ (Aktion je Datei, Löschen auf dem Server, Diff mit LF/CRLF) in PWA und Swift. Danach Prod über FTPS mit Pflicht-Freigabe, dann Automatik, Review-Folge und Push (§8.4/8.5/8.9).

## Checkpoint 30.11.2026 (Abend): Schreibrecht im Deploy (Karte `A6B8A6E0`, Teil 1 von `682BB5C2`)

- Erledigt: eigener Code `deploy_write_denied`/`deploy_read_denied`, Verbindungstest mit Schreibprobe, Schritt und Ordner im Fehler, kein Zurücknehmen ohne Geschriebenes; PWA und Swift-Texte (Einzelheiten und Lehre in `docs/STATUS.md`).
- Nächster Schritt (Reihenfolge der Karte `682BB5C2`, Maßstab Orchestrator `docs/konzept-deploy-sftp.md` §8): Erstupload ohne unnötige Sperren plus Ausschlüsse/Zuordnung aus `.idea/deployment.xml` (Repo oder Einfügen), `/x` auch für Ordner (2A06456E); danach Upload-Knopf und Sync-Ansicht mit Löschen in PWA und Swift (EABB035C), Prod über FTPS mit Freigabe, Automatik/Review-Folge/Push.

## Checkpoint 30.11.2026: Review-Annahme bei Freitext gesperrt (Karten `05B87E9E`, `3694F5FE`)
- Erledigt: PWA `c672ec2` (PR #3), Swift `ed13a06` (Apple PR #2), TestFlight 0.1.1 (36) iOS+macOS VALID. Details in docs/STATUS.md.
- Nächster Schritt: Sammelkarte `682BB5C2` (Deploy nachbessern nach Konzept §8): zuerst Soll/Ist-Tabelle an der Karte, dann `A6B8A6E0` (Schreibrecht eigener Fehlercode, Verbindungstest mit Schreibprobe).

## Checkpoint 30.11.2026: Bild-Anhänge zoomen und in Fotos sichern (Karte `54B1B960`)

- Abgeschlossen: Apple-Repository `f4e350f` (App `15145b1`), TestFlight 0.1.1 (34) iOS intern. Belege in `docs/STATUS.md` und im Apple-Status.
- Nächster Schritt: Gerätetest durch Lino („Was testen“ 1–8).

## Checkpoint 30.11.2026: Deploy-Abgleich gegen GitHub (Karte `A291CAB7`)

- Abgeschlossen: PR #2 auf `main` (`d01730c`), CI, E2E und Brain-Validierung grün; Swift-App im Apple-Repository (`3adde7a`), TestFlight 0.1.1 (33) iOS und macOS. Belege in `docs/STATUS.md`.
- Nächster Schritt: Server-Deploy und Einrichtung der GitHub-App (Lino), danach Abgleich gegen ein echtes Repository auf github.com prüfen. Offen: eigene Ratengrenze für die GitHub-Leseanfragen (ADR 0041).

## Checkpoint 29.11.2026 (spät): Interne Deploy-Ziele (Karte `209CC3F7`)

- Abgeschlossen: PR #1 auf `main` (`98c424e`), CI, E2E und Validierung grün; Swift-App-Anzeige im Apple-Repository (`474bfe3`). Belege in `docs/STATUS.md`.
- Nächster Schritt: Server-Deploy (Lino), dann Freigabe und Ziel für den internen Testserver. Folgearbeit: FTPS-Verbindung auf die geprüfte Adresse festlegen (lokaler Proxy); übrige fehlende Swarm-Variablen.

## Checkpoint 29.11.2026 (Vormittag): Webhook-Zeittest unter Last (Karte `1CC1B3A5`)

- Teständerung: Gleichzeitigkeit wird über ein Tor im Test-Doppel nachgewiesen statt über die Wanduhr. Kein Produktcode, kein Deploy. Belege: `docs/belege/1CC1B3A5-webhook-zeittest.md`.
- Abgeschlossen: `ca34caa` auf `origin/main`, CI, Docker publish, E2E und Brain-Validierung grün.
- Möglicher nächster Wackelkandidat: `testOneHostIsNeverServedInParallel` verlangt `maxInFlight > 1` über 0,3 s Überlappung (bisher kein roter Lauf bekannt).

## Checkpoint 29.11.2026 (04:00): Karten verschieben (Karte `B48A82D3`)

- Server, PWA und Gegenlesen fertig (`b55a5f4`, `2293d80`, `5e7b63d`), auf `origin/main` `e87169e` mit grüner CI, Docker publish und E2E; Belege in `docs/STATUS.md`.
- Nächster Schritt: Server-Deploy (Lino); Apple-Apps: „Verschieben nach“ mit `withSubtasks` und Meldung zu `agent_work_open`. Nebenbefund Sperrreihenfolge `decideReview` offen.

## Checkpoint 29.11.2026: Zuständigkeit Teil 2, iOS (Karte `E9300901`)

- Im Apple-Repository gebaut und als TestFlight 0.1.1 (30) verteilt (intern). Belege dort in `docs/STATUS.md`.
- Nächster Schritt: Server-Deploy und Gerätetest (Lino); danach Kommentar-Zuweisung und Review mit Folge.

## Checkpoint 28.11.2026 (Nachmittag): Deploy Phase 3 „Upload Test“ (Karte `354ADE12`) und `395200D3`

- Upload auf Test-Ziele mit Antrag, Drift-Sperre, Sicherung, Rückweg (Server, MCP, PWA), Gegenlesen behoben (`753a987`); Absturz beim Beenden behoben (`57b4f8b`); GitHub-Secrets per `settings.sh` (`d1bc8f9`). Belege: `docs/STATUS.md` (oberster Nachtrag).
- Nächster Schritt: Deploy und Probelauf mit echtem Test-Server (Lino). Danach „Review mit Folge“ für den Antrag, Planen aus der PWA, Phase 4 Produktion.

## Checkpoint 28.11.2026 (Mittag): GitHub-Anbindung für alle Nutzer (Karte `E51E8B8C`)

- Betreiber-App „Any account“ plus Installation pro Person, Zuordnung Projekt→Repo in der PWA, Rechteprüfung bei jeder Nutzung, Übergang für die alte Env-Konfiguration; Anleitung in Betreiber/Nutzer. Rot `9ed0d4d`/`af29ccc`/`bd5ed01`, grün `6278f6e`/`33ecd57`/`31395ef`; Gegenlesen rot `a5b4e93`, grün `9e1e792`. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Nächster Schritt: echte App anlegen und Secrets einspielen (Lino/Brain, kein Deploy durch den Agenten); Probelauf mit zwei echten Konten.

## Checkpoint 28.11.2026 (Vormittag): Zuständigkeit Teil 2, PWA und Server (Karte `E9300901`)

- PWA-Abschnitt und die Server-Ergänzungen aus `docs/PLAN-ZUSTAENDIGKEIT-TEIL-2.md` gebaut (ohne Kommentar-Erwähnung, Review-Folge, iOS); Server rot `292a636`, grün `b87ec47`; PWA rot `283e0ca`, grün `6de2263`. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Nächster Schritt: iOS-Abschnitt des Plans im Apple-Repository; danach Kommentar-Zuweisung und Review mit Folge. Deploy (Lino).

## Checkpoint 28.11.2026 (05:30): Zuständigkeit Teil 1 (Karte `8B4BAC2E`)

- Server, Verträge, MCP für Zuständigkeit an Karte, Frage, Review, „Für mich“ und gezielten Push (ADR 0043); rot `412b936`, grün `f312400`, Gegenlesen `ad9c69e`. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Nächster Schritt: Teil 2 Oberflächen (`docs/PLAN-ZUSTAENDIGKEIT-TEIL-2.md`, Karte `E9300901`), danach Kommentar-Zuweisung und Review mit Folge (Vertragsentwurf). Deploy (Lino).

## Checkpoint 28.11.2026 (03:20): Deploy-Ziele Phase 2b „Pull Request über GitHub-App“ (Karte `354ADE12`)

- REST `pull-request` und MCP `open_server_changes_pr` (ADR 0042); rot `d77701d`, grün `cac5e86`, Gegenlesen rot `3422092`, grün `49ce8ee`, Anleitung und Verträge `348c748`, volle Suite grün auf `9d1332f`. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Lino: App anlegen nach `docs/GITHUB-APP-EINRICHTUNG.md` (Frage `CE1DAD7D`), Deploy. Erster echter Lauf belegt die Annahmen zur GitHub-API.
- Offen Phase 2: tägliche Drift-Karte, GitHub-Konto als Autor, PWA-Knopf „Holen“/„PR“. Danach Phase 3 Hochladen.

## Checkpoint 28.11.2026 (02:00): „Aufgabe erstellen“ als volle Karte, PWA (Karte `A42C423B`)

- Hauptknopf öffnet das Kartenfenster als Entwurf; Anlegen bleibt in der Karte, Abbrechen ohne Rest; Schnell-Anlegen über `q` und Enter in der Liste. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Offen: iOS-Gegenstück (eigene Karte), Zuständigkeit im Entwurf nach `8B4BAC2E`. Deploy (Lino).

## Checkpoint 27.11.2026 (23:40): Deploy-Ziele Phase 2a „Holen“ (Karte `354ADE12`)

- REST `pull` und MCP `pull_server_changes` (ADR 0041); rot `24731d3`, grün `8b1029c`, Gegenlesen rot `cdeaeb9`, grün `2d37d1c`. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Entschieden (Lino 27.11. 23:36): Der Server schreibt später über eine GitHub-App (nur Branches `server/*`, PRs, kein `main`); Lino legt App und Schlüssel an.
- Offen: Phase 2b (App-Schreibweg, tägliche Drift-Karte mit Qualifizierung, PWA-Knopf „Holen“, GitHub-Konto als Autor), Phase 3 Hochladen. Deploy (Lino).

## Checkpoint 27.11.2026 (20:00): Deploy-Ziele Phase 1b in der PWA (Karte `354ADE12`)

- PWA-Ziele (anlegen, bearbeiten, löschen, Host-Schlüssel, FTP-Warnung) und Sync-Ansicht nur lesen; rot `02b2ea2`, grün `b855ae7`. Gegenlesen rot `fd75ffd`, grün `e0390f0` (gepusht; CI, Docker publish, Pages, E2E grün). Belege: `docs/STATUS.md` (oberster Nachtrag), Bilder `docs/screenshots/deploy-ziele/`.
- Offen: Brain-Validierung, Deploy (Lino). Nächster Schritt Phase 2: Holen als PR und tägliche Drift-Karte, mit Git-Zugriff des Servers für das Manifest.

## Checkpoint 27.11.2026 (Abend): Anmeldungen laufen nicht mehr ab (Karte `FFF3C6AB`)

- ADR 0040 und Fix im Backend (`e038719`); Belege: `docs/STATUS.md` (oberster Nachtrag), `docs/belege/befund-anmeldungen-fff3c6ab.md`.
- Offen: Server-Deploy (Lino); nach dem nächsten Abmelden im Server-Log `oauth.replay_revoked` samt `reason` ansehen; Folgekarte „Passwortwechsel/Passkey-Widerruf beendet andere Sitzungen“ vorschlagen.

## Checkpoint 27.11.2026 (15:15): Deploy-Ziele Phase 1a (Karte `354ADE12`)

- Backend für Deploy-Ziele, Zugangsdaten, Verbindungstest und Abgleich nur lesen (REST + MCP), ADR 0039 (rclone), `contracts/deploy.yaml`. Stand und Belege: `docs/STATUS.md` (oberster Nachtrag), Kartentexte `docs/belege/kartentexte-f-59a9e0c9.md`.
- Nächster Schritt 1b: PWA-Ziele und Sync-Ansicht nur lesen. Danach Phase 2 (Holen, tägliche Drift-Karte).

## Checkpoint 27.11.2026 (09:00): Unsteter MariaDB-Spaltentest (Karte `7619514B`)

- 252 Läufe ohne Rot, Ursache nicht belegt; Test gibt beim nächsten Rot Status und Antworttext aus. Belege: `docs/STATUS.md` (oberster Nachtrag), `docs/belege/7619514B-mariadb-column-flake.md`.
- Offen: Brain-Validierung, Board-Einträge (Todolino-MCP nicht angemeldet). Nächster Schritt erst beim nächsten Rot.

## Checkpoint 27.11.2026 (04:10): 429 auf `/v1/sync/wait` behoben (Karte `A1A4690B`), Dependabot Kit (Karte `9608B355`)

- `A1A4690B`: Ursache und Belege in `docs/STATUS.md` (oberster Nachtrag), `docs/belege/A1A4690B-sync-wait-429.md`. Kein Deploy; Apple-App könnte später ebenfalls `client` senden (optional).
- `9608B355`: Branch `t3/dependabot-sveltekit` (kit 3.4.1, adapter-static 4.0.1, docs-site yaml 2.9.1), Beleg `docs/belege/9608B355-dependabot-sveltekit.md`.
- Offen: Brain-Validierung, Board-Einträge aus `docs/belege/kartentexte-f-0caacb34.md` (Todolino-MCP nicht angemeldet), Deploy (Lino).

## Checkpoint 27.11.2026 (02:25): Seite „Kosteneffizienz“, Phase 1 und 2 umgesetzt (Karte `71FD73CF`)

- Stand und Belege: `docs/STATUS.md` (oberster Nachtrag), Vertrag `contracts/usage.yaml`, `design/kosteneffizienz/`.
- GitHub `0ea9549` grün (CI, Docker publish, Pages, E2E; Nummern in STATUS). Offen: Brain-Validierung, Board-Einträge aus `design/kosteneffizienz/kartentexte.md`, Deploy (Lino).
- Nächster Schritt: Sammler im Orchestrator (Selbstverbesserung); Phase 3 (Befunde und Maßnahmen) nur auf Auftrag.

## Checkpoint 26.11.2026 (23:25): UX-Umbau Schritt 1 „Lesbarkeit“ umgesetzt (Karte `8B820AA8`)

- Stand und Belege: `docs/STATUS.md` (oberster Nachtrag), `design/ux-konzept/schritt-1/README.md`.
- GitHub `381784c` vollständig grün. Offen: Brain-Validierung; Board-Einträge aus `design/ux-konzept/schritt-1/kartentexte.md` nachtragen (Todolino-MCP war nicht angemeldet).
- Deploy-Stand laut Lino `sha-0d2bb78` (enthält `da95daf`); Schritt 1 ist nicht deployt.
- Nächster Schritt: Schritt 2 „Ein Kartenfenster“ nur auf Auftrag.

## Checkpoint 26.11.2026 (20:55): UX-Konzept angenommen, Umbau wartet auf Auftrag (Karte `607DB96E`)

- Lino hat Review `94EDB61F` am 26.11. 20:30 angenommen, ohne Notiz; Karte auf „done“.
- Deutung des Brains (kein Wortlaut von Lino): Es gelten die Empfehlungen (a) zu den offenen Entscheidungen in `design/ux-konzept/konzept.md`: fünf Bereiche, neues Datum „Beginn“, Modus Klassisch/Projektmanagement entfällt.
- GitHub `6137ef5` grün: CI 45884011105, E2E 45884120789, Docker publish 45884011125, Pages 45884011530.
- Nächster Schritt: Umbau nicht von selbst beginnen; das Brain beauftragt die Schritte einzeln nach Kapazität, zuerst Schritt 1 (Lesbarkeit).

## Checkpoint 26.11.2026 (20:35): UX-Konzept der PWA mit Zeitleiste liegt vor (Karte `607DB96E`; kein Umbau)

- Konzept: `design/ux-konzept/konzept.md` (Ist-Aufnahme, Wireframes, `tafel.png`). Merge von `t3/ux-konzept-pwa-zeitleiste`; `node --test design/ux-konzept/check.test.mjs` 5/5. Klickzahlen „nachher“ stammen aus dem Konzept, nicht gemessen.
- Offen: Linos Review mit drei Entscheidungen (Navigation, Feld „Beginn“, Modus Klassisch/Projektmanagement); Zeitleisten-Karte `8F6C48E2`.
- Nächster Schritt: nach dem Review Umbau in den 9 Schritten aus dem Konzept, jeder einzeln auslieferbar.

## Checkpoint 26.11.2026 (19:35): Projektgruppen sicherheitsgeprüft, Deploy `sha-da95daf` bei Lino

- Belege: `docs/STATUS.md` (oberster Nachtrag), Karte `0E5CCA05`.
- Offen: Deploy (Lino), unsteter MariaDB-Test (eigene Karte), Apple `80738AEA`.
- Nächster Schritt: UX-Konzept `607DB96E` (f-f7d094a6) samt Zeitleisten-Ansicht `8F6C48E2`; nur Konzept, kein Umbau.

## Checkpoint 26.11.2026 (14:35): BEF08998 fertig bis auf Abnahme und Deploy

- `4a3f2ec` auf `main`, CI/E2E grün, Review `F402CFD8` offen. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Offen: Sicherheitsprüfung Teil 3 vor dem Deploy (Freigabe Brain/Lino); Apple `80738AEA`.
- Nächster Schritt: ab 17:00 UX-Konzept (`607DB96E`, Auftrag f-f7d094a6) samt Zeitleisten-Ansicht (`8F6C48E2`); nur Konzept, kein Umbau.

## Checkpoint 26.11.2026 (13:55): Projektgruppen (Karte `BEF08998`, Teil 3) mit `main` zusammengeführt

- Stand: `t3/projektgruppen-vollmacht-verbindungen` enthält `main` 31835d1; Nachweise in `docs/STATUS.md`.
- Offen: Prüfung/Merge durch die Hauptsession; Linos Entscheidungen (ADR 0037, Vorauswahl von Mandatsgruppen bei Übernahme); Apple-Karte `80738AEA`.

## Checkpoint 26.11.2026 (13:30): BEF08998 Teil 1 und 2 in `main`, Teil 3 in Arbeit

- Stand: `dc842e3` und Security-Korrekturen `af0b174`, volle Prüfungen grün, Push (Belege: `docs/STATUS.md`).
- Offen: CI; Teil 3 Projektgruppen (`t3/projektgruppen-vollmacht-verbindungen`, ADR 0037); Review an Lino; Apple-Karte `80738AEA`; danach UX-Konzept `607DB96E` samt Zeitleisten-Ansicht `8F6C48E2` (laut Brain ab 17:00).

## Checkpoint 26.11.2026 (08:30): Vollmacht übersteht Neuanmeldung (Karte `BEF08998`, Teil 1 und 2)

- Entscheidung ADR 0036: 300 s Nachlauffenster beim Refresh; Übernahme von Projekten und Vollmacht nur per Zustimmung der Person.
- Stand: fertig auf `t3/oauth-replay-vollmacht-reauth` (`90f3d00` … `be7f09d` plus Doku), nicht gemergt, nicht gepusht. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Offen: Teil 3 (Projektgruppen/Tags); Docker/Linux- und CI-Lauf; Prüfung mit echtem Claude-Code-Client; Grenzen laut ADR 0036 („Offen“).
- Nächster Schritt: Hauptsession prüft, mergt, pusht und stellt das Review; Lino deployt (Image plus zwei additive Migrationen).

## Checkpoint 26.11.2026 (08:05): Icon D fertig, PWA eingebaut (Karte `75EAE344`)

- Lino wählte D (Kommentar 26.11. 07:46). `t3/icon-entwurf-d-bausteine`: `945e26a` rot, `cedf26a` grün; vitest 792/792, check 0, E2E `app-icons` 3 Browser grün. Nicht gepusht. Details: `docs/STATUS.md` (oberster Nachtrag).
- Offen: Prüfung und Merge durch die Hauptsession; Apple-Einbau (am 22.12.2026 durch das Logo B2 ersetzt; inkl. Watch-Icon, `actool`, Geräte; schließt Bug `950D1506`); Deploy durch Lino, danach installierte PWA neu hinzufügen.
- 26.11. 23:10: Apple-Einbau erledigt (Apple `7ec1154`, `actool` ohne Icon-Warnung); TestFlight 0.1.1 (25) iOS und macOS seit 23:20 `VALID` (Freigabe durch das Brain). Offen bleiben Icon-Composer-Oberfläche und Geräte (Lino).

## Checkpoint 26.11.2026: App-Icon-Entwürfe, Wahl offen (Karte `75EAE344`)

- Stand: vier Entwürfe in `design/icon/entwuerfe-2026-11/` auf `t3/app-icon-entwuerfe` (`18f7251` rot, `55f46b0` grün, `node --test …/check.test.mjs` 25/25); nichts eingebaut, nicht gepusht.
- Offen: Linos Wahl (Empfehlung C „Duett“); Befund zum verdeckten Haken im heutigen Apple-Icon (Details in `docs/STATUS.md`).
- Nächster Schritt: Review durch die Hauptsession; nach der Wahl Einbau laut `README.md` im Entwurfsordner (Apple und PWA), dann Xcode-Build und Geräteprüfung.

## Checkpoint 25.11.2026 (21:46): Leitstand gepusht, Review offen (Karte `B0CF5F73`)

- `5e1b738` auf `main`; CI, Docker publish, Pages und E2E grün. Belege: `docs/STATUS.md` (oberster Nachtrag).
- Nächster Schritt: Linos Entscheidung zum Review `DD3CC99D` und Deploy `sha-5e1b738`. Folgekarten offen: `21A79A08` (Apple, Build-IDs), `A1A4690B` (429), `BEE2417E` (Apple, Pipeline-Ausführung).

## Checkpoint 25.11.2026 (21:20): Redesign der Seite „Jetzt“ (Karte `B0CF5F73`)

- Entscheidung: Richtung „Leitstand“ (Kacheln, Karten-Raster, eine Warte-Liste, Projekte zu, Builds gruppiert); nur PWA.
- Stand: fertig auf `t3/now-seite-leitstand-redesign` (`33e6617` … `775f5b1` plus Doku), nicht gemergt, nicht gepusht. Belege: `docs/STATUS.md` (oberster Nachtrag), Aufbau: `docs/PWA-JETZT.md`.
- Offen: CI-Lauf nach dem Push; Build-Dateizahl durch das Serverlimit von 5 begrenzt.
- Nächster Schritt: Merge, Push, CI, Review (Hauptsession); Deploy durch Lino (nur Image).

## Checkpoint 25.11.2026: Absturz der Seite „Jetzt“ (Karte `B0CF5F73`)

- Stand: behoben auf `main` (`a29f7a2`, `a704700`), Belege in `docs/STATUS.md` (oberster Nachtrag); nicht deployt.
- Offen: Apple-Listen-IDs (`21A79A08`); 429 auf `/v1/sync/wait` (`A1A4690B`) am 27.11. behoben.
- Nächster Schritt: Deploy durch Lino (nur Image).

## Checkpoint 25.11.2026: Pipeline Stufe 3, Ausführung über den Runner (Karte `F5DD1C00`)

- Stand: Backend, MCP, PWA auf `main` (rot `c30ad33`/`ba2988c`, grün `6e525e9`, Verträge `0b1188f`, Merge PWA `356bd37`), Runner im Apple-Repo `7f478be`; Belege in `docs/STATUS.md` (oberster Nachtrag). Migration `CreatePipelineExecution`, Handbuch 1.45.0, `pipeline.yaml` 1.2.0, `agents.yaml` 1.3.0; nicht deployt.
- Offen: Apple-Oberfläche für die Ausführung, echter Lauf mit `claude` und dem Budget-Skript auf Linos Mac, Schluss-Review „Änderungen“ setzt keine Schritte zurück.
- Nächster Schritt: Deploy durch Lino (vor `serve` `App migrate --yes`), Runner neu bauen, `todo-runner validation`/`budget` einrichten.

## Checkpoint 25.11.2026: Pipeline Stufe 2 (Karte `B926E7D8`)

- Stand: Backend, MCP und PWA auf `main` (rot `fd2e158`/`8ff39ec`, grün `e5f0beb`/`ceb44c9`, Phase 2 `e8979cd`); Belege in `docs/STATUS.md` (oberster Nachtrag). Migrationen `CreateProjectPipelineSettings`, `AddPlanVersionToPipelineSteps`, Handbuch 1.44.0, Vertrag `pipeline.yaml` 1.1.0; nicht deployt.
- Offen: Stufe 3 (Ausführung über den Runner, `F5DD1C00`), Apple-Oberfläche inkl. Push-Kategorie `TODO_PLAN`, Live-Hinweis bei Einstellungsänderung, Badge für wartende Pläne.
- Nächster Schritt: Deploy durch Lino (vor `serve` `App migrate --yes`), danach Stufe 3.

## Checkpoint 25.11.2026: Plan-Freigabe und Pipeline-Status, Stufe 1 (Karte `74EC341D`)

- Stand: Backend, MCP und PWA auf `main`; Belege in `docs/STATUS.md` (oberster Nachtrag). Migration `CreateTaskPipeline`, Handbuch 1.43.0, Vertrag `pipeline.yaml` 1.0.0; nicht deployt.
- Offen: Stufe 2 (Schritte je Projekt an/aus, Modell/Effort je Rolle, max. Fix-Runden, „Wiederholen“), Stufe 3 (Ausführung über den Runner, Validierung ohne Agent, Kontingent-Bremse), Apple-Oberfläche, Benachrichtigung bei wartender Freigabe.
- Nächster Schritt: Deploy durch Lino (vor `serve` `App migrate --yes`), danach Folgekarten.

## Checkpoint 25.11.2026: Wiederholungsregeln erweitert (Karte `21CF716D`)

- Stand: Backend und MCP umgesetzt und getestet (rot `bf62ca4`, grün `edcaa86`, Doku folgt im selben Branch `worktree-agent-ad5e5999cbe069850`); Belege in `docs/STATUS.md` (oberster Nachtrag). Vertrag `planning-ext.yaml` 1.3.0, `sync.yaml` 1.6.0, `oauth-mcp.yaml` 1.7.0, Handbuch 1.42.0, keine Migration.
- Offen: PWA-Oberfläche (anderer Worker), Apple-Unterstützung (Folgekarte `A18F3FF7`; alte Stände verlieren die neuen Felder beim Neuschreiben einer Regel), Merge und CI auf `main`.

## Checkpoint 25.11.2026: Offene Reviews erledigter Karten (Karte `6515CAFA`)

- Stand: umgesetzt, auf `main` gepusht (rot `3d51896`, grün `78cf5c8`, Compiler-Fix des Tests `68a5089`), CI, Docker publish und E2E auf `68a5089` grün; nicht deployt. Belege in `docs/STATUS.md` (oberster Nachtrag). Handbuch 1.41.0, Vertrag `command-center.yaml` 1.9.0, keine Migration.
- Nach dem Deploy: die 23 Alt-Reviews vom 12.11. mit `withdraw_review` schließen; geht nur mit derselben Verbindungsfreigabe, die sie angefragt hat.
- Nächster Schritt: Deploy durch Lino (Image `sha-68a5089`), danach Alt-Reviews schließen.

## Checkpoint 25.11.2026: Review-Notiz mit mehreren Zeilen (Karte `DA09D11A`)

- Stand: umgesetzt und getestet (Details und Belege in `docs/STATUS.md`, Nachtrag 25.11.2026 02:00), auf `main`. Nur Backend und PWA; kein Deploy, kein TestFlight-Build aus diesem Auftrag.
- Folge: Der Server braucht das Image mit dem Fix; bis dahin schlägt die Review-Notiz mit Zeilenumbruch live weiter mit `400 invalid_note` fehl.
- Lehre für künftige Tests: Ein Feld, das wie ein Chat aussieht, ist nicht der Chat; jedes Texteingabefeld einer Karte (Review-Notiz, Antwort, Sammelleiste) mit mehrzeiligem Text prüfen, nicht nur den Kommentar-Endpunkt.

## Checkpoint 24.11.2026: Brain-Vollmacht, Projektfreigaben eigener Verbindungen per MCP (Karte `E71B0FF1`)

- Stand: umgesetzt auf dem Worktree-Branch `worktree-agent-a5d26e5525b4532e5` (von `45d1b36`), nicht gepusht, nicht gemergt. `list_connections` und `set_connection_projects` (Handbuch 1.39.0), Audit in `brain_connection_audits`, `contracts/connections.yaml` 1.3.0, ADR 0032 Nachtrag, E2E `scripts/connection-projects-e2e.sh` samt CI-Schritt. Belege und Zahlen: STATUS.md (oberster Nachtrag).
- Migration/Deploy: neue Tabelle `brain_connection_audits` (additiv), vor `serve` `App migrate --yes`. Die Brain-Verbindung braucht `projects:read` und `projects:write` und die Projekte in ihrer Vollmacht.
- Offen: PWA-Anpassung des Protokolls ungeprüft (`cd web && npm test -- tests/brainMandate.test.ts && npm run check`, kein `npm install` im Auftrag); Aktivitäts-/Feed-Eintrag "Brain im Auftrag von" fehlt bewusst (kartenlose Aktivität nicht vorhanden); CI-Lauf des neuen E2E-Schritts erst nach dem Push belegt.
- Nächster Schritt: Hauptsession prüft Branch, führt die PWA-Prüfung aus, merged und pusht; danach Lino in Todolino: Vollmacht der Brain-Verbindung um Formular Backend, CarbStock, GearFlow ergänzen und das Brain "Wächter (Mac)" per `set_connection_projects` freigeben lassen.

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


## Checkpoint 3.11.2026: Überfällige Aufgaben im MCP (F75F1E09)

- Ziel/Stand: Branch `worktree-agent-a75096a8dcc0a3252`, Backend/PWA-Repo; `summary.overdue` zählt sichtbare nicht erledigte Aufgaben mit Planning.dueAt vor Serverzeit (auch Backlog/Unteraufgaben, vor Kartenfiltern/Limit). Karten: eigene `dueDate`, `nextDue` ohne erledigte Aufgaben/Kinder; REST/MCP `overdue=true` mit gemeinsamem SharingSnapshot-Listenpfad und gebündelter Planung. Keine Migration, kein Push/Deploy/Review, Apple/Web unverändert.
- Ursache: kein Überfällig-Zähler/Listenfilter, MCP-Liste ohne Planning; `nextDue` enthielt erledigte Kinder, Planung alter Kinder fehlte. Verträge/Schemas, Handbuch 1.15.0 samt Embed und Plugin-Hinweis angepasst; veraltete doppelte x-oauth-scopes-Zeile im bestehenden oauth-mcp-Vertrag entfernt (Syntaxfehler).
- Geprüft: finaler nativer `swift test --scratch-path /private/tmp/claude-501/main-build --build-system native --disable-sandbox --skip-update` mit TMPDIR/Modulcache unter eigenem `/private/tmp/todolino-overdue`: 433 Tests, 407 bestanden, 20 übersprungen, 6 Testfälle fehlgeschlagen/7 Meldungen ausschließlich Socket-Sandbox (AttachmentUploadAuthOrder: bind EPERM + UnsupportedOperation; fünf SMTPClientTests: bind EPERM), 163 s. Neue OverdueTests 2/2 grün: REST/MCP-Parität, kompakt/voll, Done/Backlog/Unteraufgaben, verstecktes Unterprojekt/OAuth-Grant, strikte Zeitgrenze. QueryHistory konstant: Liste 9, Command Center 28 bei 3→18 Aufgaben/2→17 Projekten. Drei YAML-Verträge und diff --check grün. Standard-SwiftBuild scheiterte an gesperrten Compiler-/Modulcachepfaden; derselbe main-build blieb erhalten.
- Grenzen/Übergabe: Linux/MariaDB und echter Live-MCP-Server nicht geprüft; vitest entfällt (Web unverändert). Kein Commit: git add scheitert an `.git/worktrees/agent-a75096a8dcc0a3252/index.lock` außerhalb der Schreibfreigabe (Operation not permitted); alle 17 betroffenen Dateien uncommittet, vollständiger Patch `/private/tmp/todolino-overdue.patch`. Todolino-Tools fehlen in dieser Codex-Sitzung; nächster Schritt für Wrapper: Änderungen committen, dann claim/post_progress mit Commit auf `F75F1E09-471B-4D23-B717-2812CFD76D62`, nie erledigen/kein Review; Sockettests außerhalb Sandbox nachholen. Eigene Logs/Scratch/SQLite-Daten entfernt, main-build erhalten, eigene Test-/Buildjobs beendet; Prozessinventar ps durch Sandbox gesperrt.


## Checkpoint 2.11.2026: MCP Stapel 3 Suche, Labels, Filter (codex@mcp-s3)

- Ziel/Board: `74B85631-D81B-4D62-817E-C787FFE24CAB`, Branch `worktree-agent-a7773a377899c718c`, kein Push. Board-Connector/ToolSearch fehlt im verfügbaren Werkzeugkatalog; claim/post_progress deshalb nicht ausführbar. Prozessinventar (`ps`) durch Sandbox verweigert.
- Implementiert: elf Tools in `MCPDiscoveryTools.swift`, Scopes `labels:read/write`, `filters:read/write` (Registry, Discovery, beide Consent-Anzeigen). Bestehende Grants erhalten keine neuen Scopes. `run_filter` braucht zusätzlich `tasks:read`. Suche filtert die Grant-Projekte vor Limit/Paginierung und nach dem erneuten Aufgabenladen (Schutz bei gleichzeitigem Projektwechsel); sie liefert nur Aufgaben. Private Kontometadaten dürfen wie REST mit Leserecht zugeordnet werden, andere Konten bleiben ausgeschlossen.
- Gemeinsamer Fachpfad: REST und MCP nutzen DiscoveryService für Label-/Filtermutationen. `set_task_labels` ersetzt nur eigene Zuordnungen atomar; fremde private Links bleiben. Löschungen stellen Bestätigungsanfragen (Registry describe/execute), Rechte und Version werden bei Bestätigung erneut geprüft. Kein Handbuch/Plugin-/Versionsupdate.
- Migration/Verträge: additive `AddDiscoveryLabelColor`, optionales `color` in REST-/MCP-/Sync-Label-Daten; vor Serve `App migrate --yes`. Keine Apple-Änderungen. Verträge `discovery.yaml`, `sync.yaml`, `oauth-mcp.yaml` ergänzt.
- Prüfstand: Gesamtlauf `swift test` mit gefordertem Scratch-Pfad: 335 Tests, 20 übersprungen, 7 fehlgeschlagene Testfälle mit 18 fehlgeschlagenen Assertions/Fehlern (11 fehlende Handbuchnamen, 2 AttachmentUploadAuthOrder-Assertions wegen bind-Verbot, 5 SMTP-bind-Fehler; 156 s). Neun neue MCP-Integrationstests darin grün (0 Fehler); erster gezielter Lauf acht Tests grün. Gezielte Nachprüfung AgentManualTests + MCP: 12 Tests, ausschließlich die 11 Handbuchnamen rot; drei anfangs zu kurze Tool-Beschreibungen behoben. Abschließender gezielter Lauf nach Race-/Farb-Härtung: 9 Tests, 0 Fehler (6 s). Kein deterministischer paralleler Verschiebetest; erneute Grant-Prüfung nach dem Laden zusätzlich per Codeprüfung abgesichert. Registrierungs-/Scope-Test vor Implementierung angelegt, erster Start durch Cache-/DNS-Rechte blockiert; kein strikter Rot-zuerst-Nachweis aller Tools. Tatsächlicher roter Befund: Farbmigration muss vor BackfillLabelSync laufen; Reihenfolge korrigiert, frische SQLite-Migrationen grün. Offline-Build mit lokalen Checkouts, TMPDIR/Modulcache unter /private/tmp und `--disable-automatic-resolution --skip-update --disable-sandbox --build-system native --manifest-cache local --cache-path /private/tmp/claude-501/codex-s3-cache`, Scratch-Pfad `/private/tmp/claude-501/codex-s3`. Quellsyntaxprüfung, drei YAML-Verträge und diff --check grün.
- Offene Integrations-/Umgebungsgrenzen: elf neue Toolnamen fehlen im eingebetteten Handbuch; gemäß Stapel-Brief führt erst die Hauptsession das gemeinsame Handbuchupdate aus (Datei/Skript/Version bewusst unverändert). Die Socketfehler sind nachweislich Sandbox-`bind`-Verbote (keine Behauptung eines SMTP-Flakes); Gesamtlauf zeigt localhost-bind-Verbote bei AttachmentUploadAuthOrderTests und fünf SMTPClientTests. Git add scheitert am außerhalb der Schreibfreigabe liegenden `.git/worktrees/agent-a7773a377899c718c/index.lock` mit Operation not permitted; kein Commit/Push, alle Änderungen ungesichert im Worktree. Kein Umgehen der Sandbox. Linux/MariaDB sowie Browser-/Gerätetests nicht ausgeführt.
- Betroffene Dateien (19, alle uncommittet; Basis `98eb33b`): `Sources/TodoKit/ActionRequests/ActionRequestService.swift`, `Sources/TodoKit/Configure.swift`, `Sources/TodoKit/Discovery/DiscoveryController.swift`, `Sources/TodoKit/Discovery/DiscoveryMigration.swift`, `Sources/TodoKit/Discovery/DiscoveryModels.swift`, `Sources/TodoKit/Discovery/DiscoveryService.swift`, `Sources/TodoKit/MCP/MCPController.swift`, `Sources/TodoKit/MCP/MCPDiscoveryTools.swift`, `Sources/TodoKit/OAuth/ConsentPage.swift`, `Sources/TodoKit/OAuth/OAuthController.swift`, `Sources/TodoKit/Sync/SyncController.swift`, `Tests/TodoKitTests/MCPDiscoveryToolsTests.swift`, `contracts/discovery.yaml`, `contracts/oauth-mcp.yaml`, `contracts/sync.yaml`, `docs/ARBEITSPLAN.md`, `docs/MCP-PARITAET.md`, `docs/STATUS.md`, `web/src/lib/i18n/de.ts`.
- Übergabe/nächster Schritt: Code, Tests und Doku liegen vollständig uncommittet in diesem Worktree. Commit aus einem Kontext mit Schreibrecht auf Git-Common-Dir durchführen; danach gemeinsames Handbuchupdate und Prüfung ohne Socket-Sandbox. Keine Serve-Prozesse gestartet, sämtliche eigenen Build-/Test-/Kopierjobs beendet. `git diff --check` nach Doku-Abschluss grün; keine weiteren Änderungen/Testläufe geplant.


## Checkpoint 1.11.2026 (Plugin: Board laufend nutzen, Plugin 1.1.0)

Erledigt: Pflichtregeln im SessionStart-Kontext, schärfere Erinnerung nach Commits, Stop-Hook mit Board-Aktivitätsprüfung (Frageblock bleibt vorrangig), Skills, Vorlage, AGENTS.md, Agentenhandbuch 1.2.0, Update-Anleitung. Details und Tests: STATUS.md. Offen: Hooks in echter Sitzung erproben; Plugin-Update beim Nutzer.

## Checkpoint 1.11.2026 (Stop-Hook wartet auf Antwort, Option b Variante 2)

Ziel: Sitzung endet nicht, solange eine eigene blockierende Frage offen ist. Gebaut: `claude-plugin/scripts/stop.sh` (fester Text, `wait_for_events` dann `get_question`, max. 6 Fortsetzungen, `stop_hook_active`-Schutz), Tests in `claude-plugin/tests/test-hooks.sh` (32 Prüfungen grün), Doku in `CLAUDE-CODE-EINRICHTUNG.md` und `PUSH-AN-CLAUDE-CODE.md`. Grenzen: trägt nur wenige Minuten (max. 8 Fortsetzungen durch Claude Code), nicht in einer echten Sitzung erprobt, `claude plugin validate` im Agentenlauf nicht ausführbar. Nächstes: manuell in Claude Code erproben, danach Spike für den `mcp_tool`-Hook (Variante 1).

## Etappe 0 – Grundlage
- [x] Bestandsaufnahme, Entscheidungen 12–14, ADR 0001–0003
- [x] Backend-Grundgerüst, Dev-Stack (MariaDB, S3Mock), Linux-Image, Health-Endpunkte
- [x] `contracts/openapi.yaml` mit Health-Endpunkten als Start
- [x] PWA-Grundgerüst (SvelteKit, shadcn-svelte, npm), erreicht Backend
- [x] Apple-Grundgerüst im zweiten Repository (gemeinsamer API-Kern, iOS/macOS/watchOS bauen)
- [x] Runner-Machbarkeit: Claude Code nichtinteraktiv starten und fortsetzen (ADR 0004)
- [x] README: Start aus frischem Checkout dokumentieren (README überarbeitet 31.10.2026)

## Etappe 1 – Persönlicher vertikaler Schnitt
Backend-Teil erledigt (siehe STATUS). Parallele Arbeitsströme (getrennte Worktrees) laufen für: PWA-Login/-Listen, Apple-Client, OpenAPI-Vertrag, Teams/Freigaben, Anhänge (S3Mock), MCP/OAuth, Agentenaufträge/Runner-API.
Datenmodell/Migrationen → Bootstrap und Passkey → Capability-Endpunkt und Passwort-Schalter → Projekte/Aufgaben-API → PWA → SwiftUI-Minimalclient → gezielte Tests (Autorisierung, Schalter, Challenge über zwei Replikate, MariaDB-Konkurrenz). Details: UMSETZUNGSPLAN.md.

## Checkpoints
Nach jedem Teilschritt STATUS.md und diesen Plan aktualisieren. Bisher nichts committet; Commit nur auf Nutzerwunsch.

## Checkpoint 1.11.2026: MCP-Tool `wait_for_events` (Option a aus `docs/PUSH-AN-CLAUDE-CODE.md`)

- **Ziel:** Agenten nach einer blockierenden `ask_question` ohne Dauerabfrage auf Neues warten lassen. Nur Hinweise, keine Inhalte.
- **Änderungen:** Tool `wait_for_events {since?, timeoutSeconds 1..25, default 20}` (Scope `tasks:read`, `Sources/TodoKit/MCP/MCPEventTools.swift`) nutzt `LiveHub`/`LiveToken` (ADR 0022) mit dem Konto des OAuth-Grants; Antwort `{changed, token, hints:[{kind, taskID, projectID}]}`. Ohne `since` kommt sofort das aktuelle Token (`changed:false`). Hinweise nur für Projekte in `grant.projects`, die das Konto aktuell lesen darf; sonst nur `changed`/`token`. Widerruf des Grants beendet das Warten (401). Migration `AddLiveEventTask` (nullable `live_events.task_id`, nur Aufgaben-ID, keine Inhalte); `LiveEventMiddleware` füllt sie für Kommentar, Frage, Review, Fortschritt, Kriterium, Anhang, Build. `kind`: question, review, comment, progress, criterion, attachment, other. Agentenhandbuch 1.2.0 (Regel: nach blockierender Frage höchstens wenige Runden `wait_for_events`, dann `get_question`; eingebettet per `scripts/embed-agent-manual.sh`), Plugin-Skill `claude-plugin/skills/todolino/SKILL.md`, `contracts/command-center.yaml`, `docs/AGENTEN-UND-MCP.md`.
- **Tests (SQLite):** neu `Tests/TodoKitTests/MCPWaitForEventsTests.swift` (Token ohne Warten, Scope, Grenzen 0/26, Timeout unverändert, Wecken durch `ask_question` mit Hinweis, kein Inhalt in der Antwort, Hinweise nur im Grant, Rechteverlust); Lauf mit LiveRefresh-, MCP-, CommandCenter-Tests grün; volle SQLite-Suite 257 Tests, 20 übersprungen, 0 Fehler.
- **Grenzen:** weckt keine ruhende Sitzung, der Agent muss das Tool selbst aufrufen und ist währenddessen blockiert. Nicht geprüft: MCP-Tool-Timeout von Claude Code (25 s liegt vermutlich darunter), Verhalten hinter Zoraxy, MariaDB (UUID-Bindung in `LiveToken.taskHints` nur mit SQLite getestet). Änderungen ohne Aufgabenbezug (z. B. reine Sync-Änderungen) liefern `changed:true` ohne Hinweise. Pro Replika zählt ein Wartender gegen die Live-Limits (8 je Konto).
- **Nächster Schritt:** Option (b) Stop-Hook im Plugin (Wartelogik mit `wait_for_events`), MariaDB-Lauf für Live-Tabellen.

## Berechtigungen in der PWA auffindbar (31.10.2026)

Erledigt: Teilen-Schaltfläche und eigene Rolle im Projektkopf, neues Teilen-Fenster, Teams in der Seitenleiste, "Mit mir geteilt", Konto "Berechtigungen & Zugriff", deaktivierte Aktionen mit Erklärung, [BERECHTIGUNGEN.md](BERECHTIGUNGEN.md). Details und Prüfstand: STATUS.md "Checkpoint 31.10.2026 (Berechtigungen auffindbar und verständlich)". Offen (Vorschläge, nicht beschlossen): Zuweisungen, feinere Rollen, Nutzerverwaltung, `GET /v1/me/access`, Rolle/Eigentümer in den Apple-Clients.

## Etappe 5 – Labels/Suche (26.10.2026)
- [x] Bestand/Rechte gelesen; Discovery-Schema und API-Schnitt implementiert (siehe STATUS, Abschnitt Labels/Suche).
- [ ] Vertrag und Tests für private Metadaten, Rechteentzug, Wildcards, Cursor und gespeicherte Kriterien abschließen.
- [ ] SQLite und isolierte MariaDB-Datenbank prüfen, Grenzen dokumentieren und auf Worktree-Branch committen (expliziter Nutzerauftrag).

## Checkpoint 26.10.2026 (Orchestrierung)
Auf `main` zusammengeführt und getestet (34 Tests: SQLite grün, MariaDB grün): Etappe-1-Backend, Teams/Freigaben (ADR 0005), Agentenaufträge/Runner-API (ADR 0008), OpenAPI-Vertrag mit Router-Test, PWA Etappe 1 (inkl. Playwright-E2E mit virtuellem Authenticator). Apple-Repo: `feature/etappe1-client` nach `main` gemergt (API-Client, Passkey-Anbindung, Projekt-/Aufgabenansicht; Passkey auf Gerät ungeprüft).
In Arbeit (Worktrees `.claude/worktrees/*`, Apple `feature/runner`), da Codex bis 1.11.2026 ein Nutzungslimit hat und Agenten direkt weiterbauen: Kommentare/Aktivität, Identität/Recovery, Planung, Labels/Suche, Betrieb (Swarm/Backup), OAuth/MCP, Anhänge, Mac-Runner. Danach: Branches nacheinander mergen, Gesamtsuite auf SQLite + MariaDB.
Backend-Befund: Registrierungsoptionen sollen `residentKey=required` setzen (wird vom Identitäts-Strang erledigt).

## Checkpoint 26.10.2026 spätnachts
`main` enthält zusätzlich Anhänge (ADR 0006): 39 Tests grün auf MariaDB inkl. S3Mock (Mehrreplikat-Upload/-Download), eigene Testdatenbank `TODO_TEST_DB`. S3-Tests brauchen `S3_ENDPOINT=http://localhost:29090 S3_BUCKET=todo-attachments S3_ACCESS_KEY=test S3_SECRET_KEY=test S3_REGION=us-east-1`.
Agenten-Sessionlimit lief ab; Branches mit Zwischenstand (je ein Merge von main eingemischt, teils ungesichert im Worktree): Kommentare/Aktivität (aa22…), Identität (a134…), Planung (afc5…), Labels/Suche (a829…), Betrieb (a8e2…), OAuth/MCP (`oauth-mcp`), Mac-Runner (`/private/tmp/claude-501/runner-wt`, feature/runner). Fortsetzung nach Limit-Reset (ca. 7:20) per SendMessage an die Agenten; Reihenfolge des Merges: Identität, Kommentare, Planung, Labels, Betrieb, OAuth/MCP.

## Checkpoint 26.10.2026 vormittags
`main` (Hauptrepo) enthält jetzt: Etappe-1-Backend, Teams/Freigaben, Agentenaufträge/Runner-API, Anhänge, Identität/Recovery, Planung, Labels/Suche, Kommentare/Aktivität, Betrieb (Swarm-/Backup-Skripte, Einzelknoten real geprüft), OpenAPI-Vertrag. Gesamtsuite: 75 Tests auf MariaDB (+S3Mock) grün, 1 übersprungen. Apple-Repo `main`: API-Client Etappe 1, Mac-Runner (37 Tests, Live-Test mit claude-CLI).
Offen/in Arbeit: OAuth/MCP (Agent a01943d… nach Limit fortgesetzt), PWA Etappe 2 (Agent a54439e…), Apple Etappe 2 (Codex-Job im Worktree /private/tmp/claude-501/etappe2-wt, Branch feature/etappe2-client).
Bekannte Lücken: activity_events werden von Projekt-/Aufgaben-Routen noch nicht geschrieben; Runner-E2E gegen echtes Backend; Mehrknoten-Swarm; echte Geräte-Passkeys (Domain/AASA); Kommentar-/Anhangs-MCP-Tools; Linux-Build des Gesamtstands nicht neu geprüft.

## Checkpoint 26.10.2026 mittags
OAuth/MCP gemergt (ADR 0007). Beim Merge zeigte sich auf MariaDB 12 ein echter Fehler: ein Lesezugriff vor `SELECT … FOR UPDATE` in derselben Transaktion scheitert bei Konkurrenz mit "Record has changed since last read" (Snapshot-Isolation). Behoben in `OAuthController` (Lookup vor der Transaktion, Sperre vor dem ersten Lesen). **Regel für neue Konkurrenzcode:** zuerst sperren, dann lesen. Gesamtsuite: 83 Tests auf MariaDB grün (1 übersprungen), SQLite grün (14 übersprungen).
Claude-CLI gegen den MCP-Endpunkt: Discovery/401 und Tool-Aufrufe mit manuell beschafftem Token belegt; der interaktive OAuth-Flow der CLI im Browser ist nicht geprüft. PWA Etappe 2 läuft (Agent a54439e…, nach Limit fortgesetzt). Apple Etappe 2: Codex-Job im Worktree etappe2-wt.

## MCP-Erweiterung und Cleanup (26.10.2026)
- [x] MCP: list_comments, add_comment, get_progress (lesend), list_attachments, get_attachment; Scopes comments:write, attachments:read, agents:read; gemeinsamer CommentService mit REST
- [x] `cleanup-expired` (replikatsicher), Tests SQLite und MariaDB (eigene DB), Vertrag, ADR 0007 Nachtrag
- [x] Cleanup als wiederkehrenden Job: In-Process-Scheduler mit DB-Lease (31.10.2026, ADR 0019, BETRIEB)
- [ ] Consent-Oberfläche für neue Scopes; Claude-Code-Abnahme der neuen Werkzeuge

## Checkpoint 26.10.2026 (Backend-Lücken PWA Etappe 2)
- [x] activity_events aus Task-/Planungs-/Agentenrouten; Kommentar-/Aktivitätsnamen; eingeschränkte Nutzersuche; Teamname in Einladungen; Planungsdaten in `GET /v1/tasks` (Details in STATUS). SQLite + MariaDB grün.
- [ ] PWA auf neue Felder umstellen; Projekt-/Freigabe-Ereignisse (eigenes Modell) konzipieren; UI zum Ausstellen von Recovery-Codes.

## Sync-Strang (26.10.2026)
- [x] Backend: Änderungsfeed mit Cursor, Tombstones, idempotente Mutationen mit 409 (ADR 0009, `contracts/sync.yaml`); SQLite und MariaDB grün (88 Tests).
- [x] Zugriffsänderungen (Freigabe/Entzug/Verschieben) als Feedereignisse (27.10.2026, SQLite geprüft; MariaDB 31.10.2026 grün).
- [ ] Aufbewahrung/Kompaktierung.
- [ ] PWA-Offline-Cache und Apple-Client an Sync anbinden; Merge des Branches in `main`.

## Sync-Sichtbarkeitsänderungen (27.10.2026)
- Auftrag: Zugriffsgewinne und -verluste unter `lockSharingGraph` transaktional im DB-Feed erfassen; SQLite-SyncTests prüfen, Vertrag/ADR aktualisieren. Kein Commit, Docker oder Änderungen an web/.
- Umsetzung: effektive Leser vor/nach Sharing- und Verschiebeoperationen vergleichen; Zugriffsverlust von echter Löschung unterscheiden.
- Nächster Schritt: Implementierung und Regressionstests; MariaDB bleibt ungeprüft.

### Abschluss Sync-Sichtbarkeit (27.10.2026)
- [x] Effektive Sichtbarkeit transaktional vergleichen und Upserts/Entzug-Tombstones einschließlich Altbestand persistieren; erneute Freigabe, alternative Rechte und Elternredaktion berücksichtigen.
- [x] SyncTests: 10 Tests, 1 MariaDB-Test übersprungen, 0 Fehler; separater nativer Swift-Build erfolgreich, YAML geparst, Diff-Whitespace geprüft. Reproduzierbarer Sandbox-Aufruf und Grenzen in STATUS.md.
- [x] Vertrag 1.1.0 und ADR 0009 aktualisiert; keine neue Schema-Migration, interner `revoke`-Typ erfordert neue Leser auf allen Replikaten. `main`/`5bec1c5`, uncommitted; keine eigenen Jobs, kein Docker/Commit, fremde web/- und Screenshot-Änderungen erhalten.
- [x] (MariaDB-Volllauf 31.10.2026 grün) Nächster Schritt: MariaDB-Konkurrenzabnahme, danach Clients anbinden und Vergleichskosten messen. Linux und echte Clients in diesem Auftrag ungeprüft.

### Darstellung und Account-Preferences (29.10.2026)
- [x] Backend `GET/PUT /v1/me/preferences` (Vertrag, Migration, Tests SQLite+MariaDB); PWA-Bereich "Darstellung" unter Konto mit Farbschema, Akzent (Presets/eigen), Leuchteffekt, Transparenz, Pre-Paint, Abgleich; Screenshots hell/dunkel. Details und Grenzen in STATUS.md.
- [ ] Nächster Schritt: Apple-Client an Preferences anbinden; weitere Einstellungsgruppen im Dokument (`version` erhöhen, `PreferencesDocument.migrated`).

## Projektspalten (29.10.2026)
Anforderung: **Projekte unbegrenzt; projektspezifische Spalten statt Projekt-als-Spalte-Workaround** (Todoist-Limit, ADR 0011).
- [x] Backend: `project_columns`, `tasks.column_id/board_position`, REST (`/v1/projects/{id}/columns|board`, `PUT /v1/tasks/{id}/column`), Sync-Feed, MCP `list_columns`/`move_task_to_column`, `contracts/project-columns.yaml`, Tests (SQLite, MariaDB).
- [ ] PWA: Board-Ansicht pro Projekt mit Drag-and-drop, Spalten verwalten (anlegen, umbenennen, einfärben, sortieren, löschen mit Zielwahl), Vorlage Offen/In Arbeit/Erledigt oder Kopie.
- [ ] Apple: Board-Ansicht anbinden (Vertrag unverändert, `contracts/project-columns.yaml`).
- [ ] Sync-Mutationen für Spalten (Offline-Schreiben), optional MCP-Schreibwerkzeuge für Spalten.

## Checkpoint 29.10.2026 (PWA-Struktur und Spalten-Board)
- [x] PWA in Todoist-Struktur (Seitenleiste, Quick-Add, Projektseite, Board mit Projektspalten) – Details und Prüfstand in STATUS.
- [ ] Backend: Favoriten, Projektbeschreibung, Projektfarbe, Projektreihenfolge; danach localStorage-Provisorien entfernen.
- [ ] Apple: Board-Anbindung an `GET /v1/projects/{id}/board`.

## Checkpoint 30.10.2026 (Backend-Lücken PWA/Apple)
- [x] Projektbeschreibung/-farbe, Favoriten und Anzeigeeinstellungen je Konto, Projektreihenfolge je Konto (ADR 0012), Projektkommentare, Aktivitätsfeed, Runner-Geräte-/Auftragslisten, Spalten-Sync-Mutationen und MCP-Spaltenwerkzeuge; SQLite + MariaDB grün (siehe STATUS).
- [x] PWA: `localStorage`-Provisorien auf die neuen Endpunkte umgestellt (Favoriten, Beschreibung, Farbe, Anzeige, Sortierung per Drag-and-drop, Projektkommentare, Aktivität, Geräte-/Auftragsliste), Altimport; Details in STATUS „PWA an Projektzustand angebunden“.
- [ ] Apple: dieselben Verträge (`project-state.yaml`) und Board anbinden; PWA: Binding anlegen/Gerät widerrufen/Auftrag freigeben im UI.
- [ ] Optional: Projektkommentare/-aktivität in Sync-Feed und MCP.

## Checkpoint 30.10.2026 (Anhänge in der Datenbank)
- [x] S3 optional, Anhänge standardmäßig in der DB (ADR 0013), `migrate-storage`, Infrastruktur/Docs ohne S3-Pflicht; SQLite + MariaDB grün (siehe STATUS).
- [ ] Offen: S3-Test und `migrate-storage` gegen S3Mock (`docker compose --profile s3 up -d s3`, `S3_ENDPOINT=http://localhost:29090 S3_BUCKET=todo-attachments`), Swarm-Smoke erneut ausführen, bei Bedarf Streaming-Download für größere Limits.

## Steuerzentrale für Agenten (30.10.2026, ADR 0014)
- [x] Backend + MCP: Handbuch, Briefing, Fragen, Fortschritt/Features, Reviews, Build-Screenshots, `GET /v1/command-center`.
- [x] PWA: Seite "Überblick" (30.10.2026): Kanban/Liste, Konto- und Projektscope, Fragen/Reviews direkt entscheiden, Updates, offene Fragen, Briefing-Editor, Standard-Spalten, Build-Vorschau (Details STATUS). Offen: Galerie über alle Builds (`builds[]` der Antwort ungenutzt), Konsole für Features/Unteraufgaben-Anlage in der PWA.
- [ ] Apple: dieselben Ansichten (Vertrag `contracts/command-center.yaml`). Consent-Oberfläche für Scope `attachments:write`.
- [ ] Optional: Sync-Feed/Push für Fragen und Reviews; SQL-Voraggregation.

## Checkpoint 30.10.2026 (PWA im Image)
- [x] PWA im Backend-Image ausgeliefert (ADR 0015), Tests und E2E gegen das Image grün. Offen: Rollout auf dem Server per `update.sh`.

## Checkpoint 30.10.2026 (OAuth-/MCP-Issuer, ADR 0016)
- Fehler: Produktion lieferte in der gesamten OAuth-/MCP-Discovery `http://localhost:28080`, weil `OAUTH_ISSUER` nirgends gesetzt wurde. Fix: `AppSettings.oauthIssuer`/`oauthResource` (OAUTH_ISSUER, sonst RP_ORIGIN wenn nicht loopback, sonst Dev-Standard), Logwarnung bei Loopback-Issuer in `--env production`; `stack.yaml`, `stack.env.example`, `setup.sh` angepasst; alte Env-Dateien mit nur `RP_ORIGIN` funktionieren ohne Änderung. Details und Sofortmaßnahme: ADR 0016, BETRIEB.md (Abschnitt OAuth-/MCP-Issuer).
- Tests: `OAuthIssuerTests` (SQLite) plus bestehende Suite (161 Tests, 0 Fehler). Real geprüft: lokales Image in isoliertem Compose-Projekt `todo-issuerchk` (eigene Ports, `RP_ORIGIN=https://todo.example.test`, danach `down -v`): Discovery, `WWW-Authenticate`, DCR, authorize (PKCE S256, `resource`) mit Consent per Sitzungs-Bearer (Sitzung per SQL angelegt, kein Passkey), `iss` im Redirect, token (falsche Resource localhost: 400), `POST /mcp tools/list` mit Bearer: 29 Tools. Grenzen: kein echter MCP-Client, kein TLS/Reverse Proxy.
- Hinweis: Docker-VM war voll (0 Byte frei); `docker builder prune` (nur Build-Cache) schaffte Platz.
- Offen: nach Rollout des neuen Images müssen Clients neu verbinden (alte Grants tragen die localhost-Resource).

## Checkpoint 31.10.2026 (Projekt-Onboarding Etappe 1, ADR 0018)

Gebaut: MCP-Prompts (setup_project, sync_project, session_start), Tabellen project_bindings und task_external_keys, Tools find_project_by_repository, create_project (Scope projects:write), bind_repository, record_sync, get_sync_status, get_stale_projects, import_plan (idempotent), list_plan_keys, set_agent_brief; Steuerzentrale mit projects[].sync und summary.staleProjects; REST GET/PUT /v1/projects/{id}/sync und GET /v1/projects/by-repository; Handbuch 1.1.0. Tests: ProjectSyncTests (Prompts, Normalisierung, Setup-Ablauf, Idempotenz, fresh/stale, Rechte/404) auf SQLite (Gesamtsuite) und MariaDB (gefilterte Suite, DB todo_test_onboard). Offen: Etappe 2 (Plugin/Hooks), Etappe 3 (Compose-E2E, Doku CLAUDE-CODE-EINRICHTUNG.md), PWA-Anzeige des Sync-Zustands.

## Checkpoint 31.10.2026 (Projekt-Onboarding Etappe 2: Claude-Code-Plugin)

Gebaut: `.claude-plugin/marketplace.json` (Marketplace `todolino`) und `claude-plugin/` (Plugin `todolino` 1.0.0): `.mcp.json` (HTTP, URL aus `userConfig.server_url`, Standardwert im Plugin), Skills `todolino`, `setup`, `sync`, Hooks SessionStart/PostToolUse(git commit)/Stop als POSIX-sh-Skripte (kein Netz, fail-open, Stop blockiert höchstens einmal je Sitzung, `stop_hook_active` und `TODOLINO_HOOKS_OFF` beachtet), Vorlage `templates/claude-md-section.md`. Geprüft: `claude plugin validate` (Plugin und Marketplace), Installation aus dem lokalen Repo in temporärem `CLAUDE_CONFIG_DIR` (Skills 3, Hooks 3, MCP-Server `plugin:todolino:todolino` meldet "Needs authentication" gegen den echten Server), `claude-plugin/tests/test-hooks.sh` (22 Prüfungen). Nicht geprüft: Hooks im laufenden Claude-Code-Lauf (Login nötig), interaktiver OAuth-Flow der CLI.

## Sync-Aufbewahrung, Kontolöschung, Cleanup-Scheduler (31.10.2026, ADR 0019)
- [x] `SYNC_RETENTION_DAYS` (90): Tombstones/ersetzte Upserts/Mutationsergebnisse; Boden in `sync_counter`; 410 `cursor_expired`; Vertrag sync.yaml 1.3.0
- [x] Kontolöschung mit Tombstones (`App delete-account`), Tests SQLite
- [x] `CleanupScheduler` mit `maintenance_leases` (`CLEANUP_INTERVAL_MINUTES`, 360, 0 = aus), `/health/ready` informativ
- [x] (31.10.2026 MariaDB-Volllauf grün, Rest siehe Text) MariaDB-Läufe der neuen Tests (`SyncRetentionTests`) nachholen, falls im Checkpoint offen; Client-Seite (PWA/Apple): 410 `cursor_expired` behandeln = lokalen Cache des Kontos verwerfen, ab `c0` neu laden
- [x] Kontolöschung: fremde Unterprojekte unter gelöschtem Projekt bleiben erhalten (Karte BCA27B3D), Team-Gründer blockiert die Löschung nicht mehr (Karte 69439B31); Tests SQLite und MariaDB, E2E `scripts/account-deletion-e2e.sh` (23.11.2026)
- [x] Betreiberbefehle `settings rotate-key` und `push-test` erkennen `--yes`/`-y` (ConsoleKit `confirmOverride`, Karte 300B3A20), Tests `OperatorCommandYesFlagTests` und E2E `scripts/operator-commands-e2e.sh`
- [x] Datenexport: Kommentare nur aus aktuell lesbaren Projekten (Karte 3C2E7F9D), Test `AccountLockTests.testExportOmitsCommentsWithoutCurrentAccess`
- [ ] Selbstbedienungs-Route zur Kontolöschung (bisher nur CLI)

## Checkpoint 31.10.2026 (Dokumentation und Projektseite konsolidiert)
- [x] README neu gegliedert (Überblick, Schnellstart, Betrieb mit `deploy`-Branch, Claude-Code-Einrichtung, Status und Grenzen, Links). docs-site: neue Seiten Steuerzentrale, Projekt-Onboarding/Plugin, Sync-Aufbewahrung, Runner (Link ins Apple-Repository), Installation ohne Quellcode, Agentenhandbuch; Startseite und Screenshots-Seite mit den Steuerzentrale-Bildern. `docs/STATUS.md` beginnt mit der Zusammenfassung „Aktueller Stand (31.10.2026)“. `contracts/oauth-mcp.yaml`: Scope-Liste quotiert, damit auch YAML-1.1-Parser (Ruby) die Datei laden.
- [ ] Nächste Schritte stehen in der Tabelle in STATUS.md: Docker-Platz, MariaDB-Volllauf und Playwright-Läufe, Plugin in echter Claude-Code-Sitzung, Account-Wechsel prüfen, TestFlight, Rollout per `update.sh`, Empfehlung Widgets/App Intents.

## Sync: Planung und Labels (31.10.2026, ADR 0020)
- [x] `task.planning`, `label.*`, `task.label_add/remove`, Feed-Planung und Entität `label`, sync.yaml 1.4.0, Tests SQLite
- [x] (31.10.2026 MariaDB-Volllauf grün, Rest siehe Text) MariaDB-Lauf `SyncPlanningLabelTests` nachholen (Docker-Platz); Apple-Outbox auf die neuen Mutationen umstellen

## APNs-Push (31.10.2026, ADR 0021)
- [x] Backend: Geräte, Einstellungen, Outbox, Worker mit Lease, ES256-JWT, Sender mit Backoff/Widerruf, Trigger Erinnerung/Frage/Review/Kommentar, `push-test`, Health-Info, Vertrag `contracts/push.yaml`, Tests SQLite (14), Deploy-Overlay/`setup.sh`/Doku (`docs/PUSH-EINRICHTUNG.md`).
- [ ] Nutzer: APNs-Schlüssel anlegen, Secret `todo_apns_key`, `stack.env`, `update.sh --force`, `push-test` (erster echter Apple-Versand, bisher ungeprüft).
- [ ] Apple-Client: `POST /v1/push/devices` bei jedem Start (Umgebung sandbox bei Debug, production bei TestFlight/App Store), Entitlement, Berechtigungsabfrage, Deep-Links, Einstellungen (`/v1/me/push-prefs`), optional Notification Service Extension.
- [x] (31.10.2026 MariaDB-Volllauf grün, Rest siehe Text) MariaDB-Lauf `PushTests` nachholen (Docker-Platz). Später: Web-Push (VAPID), Zuweisungs-Push, Ruhezeiten.

## Checkpoint 31.10.2026 (APNs-Testknopf und Mailversand, ADR 0024)

**Gebaut (Backend):** `POST /v1/push/test` (eigene Geräte, generische Nachricht, Ergebnis je Gerät `sent|failed|revoked` ohne Token, `409 push_disabled`, 1 Test je 10 s). Mailversand: eigener SMTP-Client auf SwiftNIO/NIOSSL (`Sources/TodoKit/Mail/`, STARTTLS/TLS, AUTH PLAIN/LOGIN, Timeouts, keine neuen Fremdpakete; swift-nio/-ssl nur direkt deklariert), `MailConfig` (`MAIL_ENABLED`, `SMTP_*`, `SMTP_PASSWORD_FILE`, `MAIL_FROM[_NAME]`, Startvalidierung), Tabellen `user_emails`, `email_verifications`, `mail_outbox` (Migration `CreateMailSchema`), Worker mit Lease/Backoff/Dedupe, Double-Opt-In (`/v1/me/email`, `/v1/email/confirm`), Test-Mail, Recovery-Code per Mail (`sendEmail` an `POST /v1/identity/accounts/{id}/recovery`, Klartext mit Warnhinweis, siehe ADR 0024), `/health/ready` mit `mail`. **PWA:** Karten „Benachrichtigungen“ (Serverstatus, Geräte mit Widerruf, Kategorien, Testknopf mit Ergebnis) und „E-Mail“ (Adresse, Bestätigung, Test-Mail, Status) unter Konto > Allgemein, Haken „per E-Mail senden“ im Recovery-Formular, Seite `/confirm-email`, Prefill auf `/recover#code=`. **Deploy/Doku:** `stack.mail.yaml`, `stack.env.example`, `setup.sh` Schritt E-Mail (shellcheck ohne Warnungen), deploy-Branch-Workflow, `docs/MAIL-EINRICHTUNG.md`, `PUSH-EINRICHTUNG.md` (Testknopf), `BETRIEB.md`, `contracts/mail.yaml`, `push.yaml`, `identity.yaml`, ADR 0024, docs-site-Seite.
**Geprüft:** SQLite `MailTests` + `SMTPClientTests` (33 Tests: Konfig, Format, Bestätigung, Enumerationsschutz, Rate-Limits, Outbox/Lease/Backoff/Dedupe/Ablauf, Recovery-Mail, Push-Test, SMTP-Dialog gegen Fake-Server) grün; vitest, svelte-check 0 Fehler, build grün; Playwright `e2e/mail.spec.ts` (Chromium, natives SQLite-Backend, lokaler SMTP-Sink `web/scripts/smtp-sink.py`, gefälschter APNs-Schlüssel) 3/3: Push-Karte inkl. Testknopf, Bestätigung, Test-Mail, Recovery-Mail, mobil 390 px. docs-site-Build ohne Warnungen.
**Nicht geprüft:** echter SMTP-Anbieter, echter APNs-Versand, MariaDB, Firefox/WebKit. **Offen:** Einladung per Mail (Einladungen haben keine Empfängeradresse), Benachrichtigungs-/Zusammenfassungsmails.

## Checkpoint 31.10.2026 (PWA: Einstellungs-Hub, Hilfe, Verwaltung)

Gebaut und geprüft: siehe STATUS (gleicher Titel) und [VERWALTUNG.md](VERWALTUNG.md). Erledigt: PWA-Seite „Claude Code verbinden“ (`/hilfe/claude-code`, auch unter `/einstellungen/mcp`), Hilfemenü, Benutzermenü, Verwaltungsbereich (nur Lesen/Erzeugen, was das Backend bietet). Offen (Backend, priorisiert): 1 Kontenliste/Sperren/Löschen, 2 Einladungsliste und Datenexport/Konto löschen, 3 Profil bearbeiten, 4 Mail-/Versionsanzeige, 5 APNs/Speicher in der Oberfläche, 6 Änderungsprotokoll, persönliche API-Tokens.

## Checkpoint 31.10.2026 (Konfiguration über die PWA, Backend)

Siehe STATUS.md (gleicher Titel) und ADR 0025. Backend, Vertrag `contracts/admin-settings.yaml`, `docs/KONFIGURATION.md`, Deploy-Anpassungen und 16 Tests sind fertig (SQLite; MariaDB ungeprüft). **Nächster Schritt:** PWA-Verwaltungsbereich im Hub (`/einstellungen/verwaltung/<kategorie>`), generiert aus `GET /v1/admin/settings`, mit Playwright (Admin vs. Nicht-Admin, Mail-Test gegen smtp-sink) und Screenshots; danach Image-Tag prüfen und dem Nutzer die Schritte (Migration, optional Konfigurationsschlüssel, Env-Variablen entfernen, die in der PWA änderbar sein sollen) nennen.

## MCP-Parität Stapel 2 – Planung (2.11.2026, codex@mcp-s2)

- [x] Elf Planungstools, Scope-/Grant-/Rollenprüfung, gemeinsame REST-Dienste; Meilenstein-Löschen als Bestätigungsanfrage.
- [x] Toolbeschreibung in MCP-PARITAET, Statuscheckpoint; keine Migration und kein neuer Scope.
- [x] Neue Planungstests 10/10 grün, YAML-Vertrag und Diffprüfung grün. Vollsuite: 336 Tests, 20 übersprungen, 310 bestanden, 7 Fehlermeldungen in 6 bestehenden Socket-Tests (Sandbox `bind` EPERM); genaue Grenzen und Befehl in STATUS.
- [x] Vollsuite ausgewertet und Checkpoint auf `worktree-agent-aac1025bcab6b48b6` geschrieben (kein Push, keine Migration, keine laufenden eigenen Jobs).
- [ ] Lokaler Commit `Add MCP planning tools with shared REST operations`: blockiert durch Sandbox-Verbot von `index.lock` im gemeinsamen Git-Verzeichnis außerhalb des Worktrees. Hauptsession muss alle zwölf Dateien erneut explizit stagen (Index enthält drei neue Dateien in älterem Stand) und committen. Vollständiger Patch: `/private/tmp/codex-s2.patch`.
- [ ] Hauptsession: Board-Fortschritt nachtragen (Werkzeuge fehlen); Merge/Review, Handbuch gesammelt einbetten und Dokumentationstest wieder vereinheitlichen; vollständige Suite außerhalb Socket-Sandbox sowie spätere Linux/MariaDB-Prüfung.

### E0BAE513 Löschanträge gebündelt — Stand 04.12. 23:55 (Fortsetzung f-fcfb55d2, blockiert an Apple)
- Backend/PWA: PR #44, CI grün; lokal swift test 1458 (1 veralteter Vertragstest, nachgezogen und grün), vitest 1146, web-check deletion-bundles/action-requests/for-you grün. Bilder: docs/screenshots/loeschbuendel/. Merge erst nach Abnahme.
- Apple (Zweig k1/loeschantraege-buendeln, nur lokal, Worktree ~/.t3/worktrees/todo/loeschbuendel): Mac-Build grün; TodoCore nach Rebase nicht gelaufen; UI-Test nie gelaufen (erst fehlende OAUTH_ISSUER im Testserver, dann Seed-Fehler, beides korrigiert; Wiederholung bekam in 2 h keinen sparsam-Platz). Testserver braucht OAUTH_ISSUER=http://127.0.0.1:<Port>.
- Offen: Apple-UI-Test und Bilder, Apple-Push, Selbstabnahme, TestFlight, Frage an Lino (überholte Agenten-Anhänge).
- PWA prüfen: „Ablehnen“ wirkt in einigen Dunkel-Bildern wie deaktiviert; Ergebniskarte nennt weiter „5 Anhänge“, wenn 3 gelöscht wurden.

### E0BAE513 Nachforderung f-fcfb55d2 — Stand 05.12. 03:30
- PR #44 (a33a337e): CI grün, Konflikte gelöst (Merge von main). Apple-Zweig gepusht (4ce6fe8).
- Behoben: Vorschau je Datei, sichtbare Anleitung, Titel nach Teilentscheidung, Kontrast „löschen“ hell, Bilder mit Gerät und „Hier prüfen“. „Ablehnen“ dunkel war ein Aufnahmefehler (Farbübergang), Aufnahme korrigiert.
- Frage an Lino ans Brain gemeldet (Karte stellt das Brain).
- Offen: iPad-Test/-Bilder, Mac-Build, Apple-Kontrast „löschen“ dunkel, „Claude Code möchte:“ ohne Begründung, TestFlight.

## Checkpoint 04.12.2026: Blöcke holen (`491F9845`, f-15fd813d)

- Stand: gebaut (STATUS, Nachtrag „Blöcke holen“), PR auf `main`. Kein Deploy.
- Nächster Schritt: Apple-Parität (Abschnitte holen) als Folgekarte.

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
