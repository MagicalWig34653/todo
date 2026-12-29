# Status

## 29.12.2026: Geräte-Härtung und Vertragsabgleich (Karte `6C6FC1E0`, PR #419)

- PR-Zweig `brain/devices-linux-6c6fc1e0`, lokaler Zweig `brain/devices-security-6c6fc1e0`. Gerätevertrag und Test in `2a8d68272` legen null als Untergrenze für `diskUsedBytes` fest. Keine zusätzliche Geräte-Migration und kein Deploy.
- `DeviceNodeContractTests`: zuerst 1 erwarteter Schemafehler, danach 2/2 SQLite-Tests bestanden. Alle vier Zeitfenster laufen vom erzeugten Befehl über den Geräteparser und das Lebenszeichen bis zum gespeicherten Bericht. Das Geräteprogramm bestand 50/50 Unit-Tests, der Vertragstest verwendet simulierte Systemaufrufe.
- MCP-Rechte in `3b0cfe4d1`: Geräteweite Änderungen verlangen die unbeschränkte Projektauswahl; Anhalten und Not-Aus bleiben Administratoren mit Geräte-Scope zugänglich. `ComputeDeviceTests`: 18/18 SQLite-Tests bestanden, einschließlich einer vollständigen Einzelauswahl und eines später angelegten Projekts.
- Auf `8599b9a3b` waren 19 CI-Checks nach Wiederholung des SFTP-Browsertests, 20 Tests auf MariaDB 12.3 und 50 Linux-Gerätetests grün. MariaDB nutzte das Testprogramm der CI, nachdem der kalte Testbau das Speicherlimit erreicht hatte.
- Der durchgehende Lauf auf Debian 13 mit PWA und Server desselben Commits bestand. Bei Kontaktverlust beendete das Gerät den Auftrag nach 300,9 Sekunden. Die Oberfläche zeigte die Entfernung aller 13 Teile und den gesperrten Zugang. Die Prüfungen der markierten Testwerte in Ausgaben, Protokollen, Datenbank, Web und MCP bestanden. Acht Bilder hängen an Karte `6C6FC1E0`.
- `main` (`ff7b4f594`) enthält die Projektauswahl mit Unterprojekten. Der Abgleich übernimmt beide Änderungen und führt die Geräte-Werkzeuge in Handbuch 1.119.0, OAuth-MCP-Vertrag 1.55.0 und ADR 0057. Als Nächstes folgen CI, MariaDB und der Debian-Ablauf auf dem neuen PR-Kopf. Die unabhängige Paketprüfung bleibt Voraussetzung für das erste fremde Gerät.

## 28.12.2026: Entscheidungsstapel auf dem Baustein „sofortige Wirkung“ (`8D7100AF`, f-5b3e9306; PR #424, kein Merge, kein Deploy)

- `main` (`133f29cc9`) eingemischt; Handbuch jetzt 1.117.0 (1.116.0 gehört `main`).
- Der Stapel sendet über `web/src/lib/instant.svelte.ts`; abgelehnter Antworttext bleibt auch nach dem Neuladen im Feld.
- Belege: `decision-stack.spec.ts` 12 grün, `check` 0 Fehler, vitest grün; eine verlorene Antwort heißt „Unklar, ob …“, nicht „nicht gespeichert“; Bilder `abgelehnt-*.png`.

## 27.12.2026: Entscheidungsstapel, zweite Runde (Karte `8D7100AF`, f-5b3e9306; Branch `brain/decision-stack-8d7100af`, PR #424, kein Merge, kein Deploy)

- `main` eingemischt; Handbuch 1.117.0, `oauth-mcp` 1.53.0.
- Wischen nur noch mit `harmless: true` des fragenden Agents, sonst nur Antippen; Empfehlung nur, wenn genannt; Lösch-, Rollen- und Zugriffsanfragen auch im Projekt-Stapel und per MCP.
- Oberfläche nach dem Entwurf: Bild, Tasten, „Rückgängig“/„Antworten“, „Danach“, „Gerade entschieden“; Wischen mit dem Finger auch auf Text und Bild; am Handy erste Karte ohne Scrollen; Board-Karten entscheiden nichts mehr; Bild öffnet den vorhandenen Anhang-Betrachter.
- Offen für Lino: Sammelfreigabe in der Web-App ist weg (REST und MCP bleiben).
- Nach der Abnahme behoben: ein „Rückgängig“, neutraler Sperrsatz, Tasten am Rechner ohne Scrollen, verständliches „Danach“, Meldung am Handy oben. CI fährt die geänderten Browser-Specs gegen den Server des Branches (`web-e2e-branch`).
- Unveränderte Specs rund um „Für dich“ und Überblick lokal nachgefahren (`timeline` einmal mit gesperrter SQLite-Datei, `overview-filter` einmal wackelig, dann grün).
- Entscheidungen: `docs/ENTSCHEIDUNGEN.md`; Bilder: `docs/screenshots/decision-stack/`.

## 26.12.2026: Entscheidungsstapel in Server und PWA (Karte `8D7100AF`, f-58d62e49; Branch `brain/decision-stack-8d7100af`, kein Deploy)

- Server: `GET /v1/decision-stack` und MCP `get_decision_stack` (Handbuch 1.117.0); Vertrag `contracts/decision-stack.yaml`, auch für die iPhone-App.
- PWA: ein Stapel in „Für dich“ (alles) und im Projekt-Überblick unter „Entscheiden“ (nur das Projekt); Regeln in `docs/ENTSCHEIDUNGEN.md` und `docs/GESTALTUNG.md` (`swipe-deck`).
- Weggefallen: die alten Listen samt Sammelfreigabe in der Web-App (REST und MCP bleiben) – Frage an Lino.
- Tests: `DecisionStackTests`, `web/tests/decisionStack.test.ts`, `web/e2e/decision-stack.spec.ts`.
- Stand 26.12. 23:55 UTC: `npm run check` 0 Fehler, vitest 2703 grün, Swift-Auswahl (Stapel, Feed, Zuweisung, MCP-Lauftoken, Verträge, Handbuch) grün.
- Browser-Tests (Chromium, SQLite, lokal auf der VM): `decision-stack` 7 von 7 grün; die angepassten Dateien grün, ein Teil davon nur vor den letzten Stapel-Korrekturen gelaufen.
- Rot, auf main (`2ac9e797`) ebenso: `card-detail` (Label-Auswahl doppelt), `speed` („Start“ beim ersten Aufruf), `nav-denksekunde` (wackelt); die Tests danach in diesen Dateien liefen nicht.
- Stand 27.12. 07:35 UTC: Zustände leer, Laden, Fehler, nur Lesen (`decision-stack-states.spec.ts`, 4 grün) und `decision-stack.spec.ts` 7 grün; behoben: Laden und Fehler waren in „Für dich“ unsichtbar.
- Bilder und Soll/Ist: `docs/screenshots/decision-stack/` (`INVENTAR.md`). Der Abnahmebericht f-58d62e49 lag nur auf dem Mac und ist nicht abgearbeitet.
- Offen: Push/PR/CI (vom Mac), Vergleich mit dem Entwurf (auf der VM nicht lesbar), Vergleichsbilder des Katalogs im festen Image neu erzeugen, Bilder an die Karte hängen.

## 27.12.2026: iPhone-Vorladesignal für Fragen und Reviews (`48E56CE8`, f-de4f7d27)

- Server in `brain/push-prefetch-48e56ce8`: `aps.content-available: 1` bei `question` und `review` für C7C51871. Sichtbarer Alert, Texte und `showContent` wie bisher. Additiver APNs-Vertrag 1.9.0, siehe ADR 0021. Keine Migration und kein Deploy.
- Der Versandtest `PushTests.testQuestionAndReviewReachCollaboratorsButNotTheirAuthor` war zuerst rot, weil das Feld in beiden Nutzlasten fehlte (1 Test, 2 erwartete Fehler). Mit der Änderung sind lokal 67 Tests auf SQLite grün (`PushTests|SecurityAlarmTests|ProjectNotifyTests|AssignmentViewDataTests`). YAML und `git diff --check` sind grün.
- Stand: Code `a2b13bc95`, `main` aus PR #433 ohne Überschneidung im Server eingearbeitet. [PR #434](https://github.com/MagicalWig34653/todo/pull/434) dokumentiert den Linux-Prüfstand und die Übernahme nach `main`. Die ersten beiden gezielten MariaDB-Läufe erreichten beim Kompilieren das Speicherlimit der Test-VM. App-Test und Messung folgen mit C7C51871.


## 26.12.2026: Knöpfe wirken sofort, Teil A Web-App (Karte `AC2D6402`, f-a1c8ed67 und f-c7c88788; Branch `brain/resume-f-a1c8ed67`, kein Deploy)

## 26.12.2026: Projekt mit Rechner-Vorgeschichte löschen (Karte `E4213909`, f-4de87dd3; Branch `brain/project-delete-e4213909-1226`; kein Deploy, kein Release)

- Projektlöschen entfernt Aufträge, Läufe und Runner-Bindungen des Teilbaums (`Agents/AgentHistory.swift`, auch vom Papierkorb genutzt); offener Auftrag: 409 `project_has_open_agent_job` mit Klartext in der PWA.
- Lokal: `ProjectDeletionAgentHistoryTests` rot (15 Fehler, FK) dann grün, mit `TrashTests`, `PlanningTests`, `AgentBindingRevokeTests` 16/16; vitest 2758/2758; E2E `project-delete-runner` 2/2.
- Nachbesserung nach Abnahme (27.12.): Ein unter „Für dich“ bestätigter Löschantrag nennt bei offenem Auftrag jetzt Grund und Weg (vorher „Der Grund ist nicht bekannt“); Test `projectDeleteConfirm` rot dann grün, E2E 3/3 mit Tablet-Bildern.

## 26.12.2026: Leere Kacheln der Startseite ohne grauen Kasten (Karte `20955E30`, f-a6225a2f; Branch `brain/start-empty-tiles-20955e30-1226`; nur PWA, kein Deploy, kein TestFlight)

- Linos Wahl „Ohne Kasten“ (26.12.): „Für dich“ und „Ablauf“ zeigen leer nur den Satz; Hinweis in „Auslastung“ kürzer („Rechner unter Agenten koppeln.“).
- Code: `EmptyState` hat `plain`; Tests: `web/tests/start-empty-tiles.test.ts`, `web/e2e/dashboard.spec.ts` (Handy: Kachel unter 110 px).
- Kein TestFlight-Build: nur Web. Die Apple-App (`origin/main` `ad926fb`) hat keine Startseite mit diesen Kacheln.
- Nachweis mit Inhalt (27.12., PR #421, nur Testcode): am Handy leer 88 px, mit Inhalt „Für dich“ 232 px und „Ablauf“ 540 px; Browser-Lauf 52053156550 grün, 11 Tests. Offen als Beobachtung: Der Lade-Platzhalter ist 144 px hoch, auf einem leeren Konto wird die Kachel nach dem Laden also 56 px niedriger.

## 26.12.2026: Rechner-Ansicht (Karte `4DB2D02B`, f-2c7639a8; Branch `brain/rechner-ansicht-4db2d02b-1226`; kein Deploy, kein TestFlight)

- Seite „Rechner“ (`/machines`) ersetzt die Pipeline-Übersicht; neue Werkzeuge `report_machines`/`get_machines`, Scope `machines:write`, `report_seats` mit `machine`. Beschreibung und Inventar: `docs/MACHINES.md`.
- Offen: sendendes Skript im Orchestrator (eigener Auftrag); bis dahin zeigt die Seite „unbekannt“.

## 25.12.2026: Zeitleiste lesen in der PWA (Karte `3FA84340`, f-280a3157, PR #354, Branch `brain/3fa84340-1225`; kein Deploy, kein TestFlight)

- Neuer Bereich „Zeitleiste“ (`/timeline`): Desktop-Diagramm, Handy-Liste auf einer Zeitachse, Detail mit −/+ je Tag für Beginn und Fälligkeit; Daten aus Schritt 7, keine Backend-Änderung.
- Code: `web/src/lib/timeline.ts`, `web/src/lib/components/timeline/`; Tests: `web/tests/timeline.test.ts`, `web/e2e/timeline.spec.ts` (läuft in Actions, `e2e.yml` mit `web=branch`).
- Offen (spätere Schritte): Ziehen, Verbinden, Tastatur, Rückgängig, Nachfolger mitschieben, gespeicherte Ansichten; Einzelheiten in `docs/ENTSCHEIDUNGEN.md`. Die SwiftUI-App bekommt die Zeitleiste nach der PWA.

## 24.12.2026: Profilbild statt Kürzel (Karte `B03E21B4`, f-8076294d; Branch `brain/profile-picture-b03e21b4`, kein Deploy)

- Server, PWA und MCP (Handbuch 1.107.0); API-Vertrag für die iPhone-App in `docs/PROFILBILD-API.md`.
- Nachweis: `ProfilePictureTests`, `web/tests/avatarCrop.test.ts`, `web/e2e/profile-picture.spec.ts` (CI).
- Offen: grüne CI, Abnahme der Bilder, Aufnahme ins nächste Release; Deploy bei Lino.

## 25.12.2026: Verbindungen mit Unterprojekten (Karte `BBD9F607`, f-e0fe1901; Branch `brain/oauth-subprojects-bbd9f607-1225`, kein Deploy)

- Haken „mit Unterprojekten“ auf der Zustimmungsseite, unter „Verbundene Apps“ und in `set_connection_projects`; spätere Unterprojekte gehören dazu, abgewählte nie (ADR 0056, Handbuch 1.118.0, Migration `AddSelectionSubtrees`).
- Ein Satz vor „Erlauben“ sagt, was gilt. „Alle meine“ zählt verwaltete Teamprojekte mit; Server-Verwaltung wird nur Server-Admins angeboten.
- Nicht freigegebenes Projekt: Assistenten bekommen `project_not_released` statt `not_found`, wenn die Person es lesen kann.
- Rot belegt (26.12., Tests aus `98de2038a` gegen `Sources` von `8e17b6548`, `swift test --filter ConnectionSubprojectsTests`): u. a. `testNewSubprojectIsReachedWithoutAnyFurtherStep` und `testDeselectedSubprojectNeverComesBack` scheitern; `testForeignProjectsStayInvisible` ist schon dort grün, es sichert eine bestehende Grenze.
- Grün (26.12., `a4aae46f9`): 509 Tests, 10 übersprungen, 0 Fehler (alle geänderten Testdateien und alles zu OAuth, Verbindungen, Gruppen, Vollmacht und MCP).
- MariaDB und Browser (`scripts/connection-subprojects-e2e.sh`): Migration und 7 von 7 Abläufen grün; Bilder für Handy, Tablet und Rechner, hell und dunkel. In der CI: Job „Connections with sub-projects“.
- Nach der Abnahme (26.12.): Speichern ohne `selection` (heutige Apple-App) behält Haken und Ausschlüsse (`testARequestWithoutASelectionKeepsTheTickAndWhatIsDeselected`); „Erlauben“ ist ohne Auswahl gesperrt.
- Zweite Nachbesserung (26.12., f-8df9135d): Auch mit Regel (Ausschluss, Gruppe, „alle außer“) nimmt das Speichern aus der Apple-App abgewählte Projekte unter einem Haken wirklich weg, selbst angelegte ebenso, auch nach Moduswechsel und bei wiederholter Anfrage. Folge in der heutigen Apple-App: Unter „alle außer“ hebt Abhaken einen solchen Ausschluss nicht auf, das geht über „ausgewählt“ oder die PWA. Rot `4ea1f61c0`, `ade05e4b2`, `497d1e449` und `05321f8e9`, zuletzt `f15dcb744`; Tests `ConnectionSubprojectsTests/testAnOlderClient…` und `…/testRemovingA…`.
- Offen: Deploy bei Lino. Die Apple-App zeigt den Haken nicht, und ihre Vorschau rechnet ohne ihn: Sie nennt Unterprojekte als entfernt, die nach dem Speichern freigegeben bleiben. Am Server geht das nicht: Die Vorschau-Anfrage der App nennt weder Verbindung noch Haken, und dieselbe Anfrage gilt für Vollmachten, die keinen Haken kennen. Die App muss `subtreeProjectIDs` mitschicken (Karte `2A72D814`); dann stimmt die Vorschau mit dem Speichern überein (`testThePreviewMatchesTheSave`).

## 25.12.2026: Papierkorb für Karten (Karte `837D3736`, f-92e0f662; Branch `brain/card-trash-837d3736-1225`, kein Deploy)

- Server, PWA-Seite „Papierkorb“, MCP `list_trash`/`restore_task` ([ADR 0054](adr/0054-papierkorb-fuer-karten.md)). Tests: `Tests/TodoKitTests/TrashTests.swift`, `web/tests/trash.test.ts`, `web/e2e/trash.spec.ts`.
- Offen: Papierkorb in der Apple-App.

## 25.12.2026: Mehr sehen ab „Lesen“ (Karte `837D3736`, f-28a92c53; Branch `brain/visibility-837d3736-1226`, kein Deploy)

- Läufe, Pipeline, „Wer hat Zugriff“ ab „Lesen“; Rückfragen und Reviews aus Läufen nach Projektrolle; Deploy-Ziel für Verbindungen ([ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md), Handbuch 1.110.0).
- Nach der Abnahme (26.12.2026): Antwortmöglichkeiten von Läufen verdeckt, unabhängig gegengelesen, Ladefehler an Karte und im Teilen-Fenster sichtbar, ohne passende Rolle Text statt Knöpfe. Migration `MaskRunnerTextsOnCards` bereinigt ältere Karten beim nächsten Start.
- Tests: `VisibilityOpeningsTests`, `DeployTargetTests`, `web/e2e/visibility.spec.ts` (CI, mit Bildern; Rollen Lesen, Kommentieren, Bearbeiten und die Zustände leer, ladend, Fehler).
- Offen: Rückfragen und Reviews ohne benannte Person zählen auch bei Lesenden unter „Für dich“ (älteres Verhalten).
- Offen: Die Apple-App blendet das Übergeben von Fragen und Reviews aus Läufen noch aus und zeigt „Wer hat Zugriff“ nicht ab „Lesen“ (nicht geprüft, dort nichts geändert).

## 25.12.2026: Alte Reiter durch den Schieber ersetzt (Karte `7A066404`, f-ba27e8f0; Branch `brain/overview-tabs-7a066404-1225` auf PR #356, nur PWA, kein Deploy, kein TestFlight)

- Überblick (vier Reiter, „Agent-Briefing“, „Kanban/Liste“), Reiter der Karte und Abschnitte unter „Aufgaben“ sind `ui/segmented`; `ui/tabs` entfernt; doppelte Zahlen weg.
- Nachweis: `web/tests/segmented-thumb.test.ts`, `web/e2e/overview-tabs.spec.ts`.
- Offen: Linos Antwort, ob „Kanban/Liste“ neben „Board · Liste“ bleiben soll; iPhone-App ist eine eigene Karte.
- Stand 26.12.: `main` mit #356 eingeholt. Abnahme-Befunde behoben: Zahl im Reiter „Reviews“ nur einmal, seitliches Überlaufen am Handy durch den gleitenden Schieber-Knopf (`overflow-x-clip`), Zähler-Kontrast. macOS-Katalogbilder sind veraltet. Merge von PR #366 nach grüner CI samt Browser-Lauf (`e2e.yml`, `web=branch`).

## 25.12.2026: Politur der übrigen Seiten (Karte `3B035C44`, f-4349bb37; PR #368 in `main` als `5d55791a`, kein Deploy)

- Orange nur noch auf der Sprechtaste, Kästchen/Auswahl/Schalter aus dem Katalog, „Labels“, Platzhalter statt Ladesätze,
  flache Kästen als Module. Geprüft: vitest, svelte-check, `tests/polish-rest.test.ts`; Bilder über `e2e/polish-pages.spec.ts` (nur auf Abruf, nicht im vollen E2E-Lauf:
  `e2e.yml` mit `specs=polish-pages:chromium`). Nach der Abnahme (26.12.): ein Fehlerbaustein für alle Ladefehler, Suche mit Platzhalter und Meldung am Ort, Übersicht
  ohne Markdown-Zeichen, Kalender ohne falsche Null. Der offene Punkt „Leerzustand beim Laden“ (Teams, Brain, Kosten, Pipeline)
  ist erledigt: alle vier zeigen beim ersten Laden Platzhalter; bei späteren Besuchen steht die gemerkte letzte Antwort.
- Nachprüfung (26.12.): „Berechtigungen & Zugriff“ unter „Teams & Freigaben“ sagt jetzt erst etwas, wenn alles geladen ist (vorher „Keine verbunden“
  beim Laden und bei Fehlern). Alle Ladefehler der PWA nutzen denselben Baustein, die allgemeine Meldung darüber entfällt, der Kalender zeigt beim
  ersten Laden einen Platzhalter. Offen: Projektlisten-Titel in Geist gehört zum Board (`9E99565E`).

## 26.12.2026: Drei Teststufen (Karte `DCDF05FC`, f-92414061, Branch `brain/test-levels-dcdf05fc`; kein Deploy)

- In `main`: PR #390 (`5b62414b7`, voller PR-Lauf 51921462971, 48 min mit Warteschlange) und PR #394 (`dc4d04966`, Browser-Testreihe folgt dem Image).
- Gemessen: Doku PR #391 (Lauf 51926741424, 3 min mit Warteschlange); klein Probe-PR #392, nicht zusammengeführt (Lauf 51926749973: Backend-Klasse 263 s, Browser-Spec 99 s, PWA 74 s; mit Warteschlange 29 min). Im ersten Versuch hing der Checkout auf GitHub 908 s.
- Stufenauswahl `scripts/test_level.py` (Tests `scripts/test-test-level.py`), Sammel-Job `test-scope (…)`, `nightly.yml`, `:edge`/`:latest` nur aus vollem Lauf. Begründung: `docs/ENTSCHEIDUNGEN.md`.
- Nachtlauf von Hand 51935447696 (mit #394): voller CI-Lauf 51935508739 grün, 56 min mit Warteschlange. Tags belegt: `7609f2f57` nur `sha-` (Lauf 51927232550), voller Stand `13d82757b` `:edge`, `:latest`, `sha-` (Lauf 51941065854).
- Sporadisch rot im vollen Lauf (je ein späterer Lauf grün): `deploy-folders.spec.ts` (`page.reload` über 60 s, Lauf 51929405448) und der Job „Project site“ (Firefox lädt `assets/icon.svg` nicht, Lauf 51938337685). Ein roter voller Lauf hält `:edge`/`:latest` an.
- Bei vielen Merges verdrängt ein neuer Image-Lauf den wartenden; dann zieht erst der Nachtlauf `:edge` nach.
- Offen: `docs/BETRIEB.md` und `deploy/swarm/config-help.tsv` sagen noch „edge folgt jedem Build von main“; jetzt nur volle Stände (Änderung dort gleicht den Zweig `deploy` ab, deshalb nicht mitgemacht).

## 26.12.2026: Voller CI-Lauf kürzer (Karte `DCDF05FC`, f-179f8d12; PR #412 in `main`, `2775c70c6`; kein Release, kein Deploy)

- Gemessen: vorher Median 74 Job-Minuten aus 30 vollen Läufen (Lauf 51994424426 mit gleichem Teststand: 76, längster Job 11,4 min); nachher Lauf 52000715292: 47 Job-Minuten, längster Job 7,6 min.
- Gleicher Bestand: 1947 Backend-Tests (1902 grün, 45 übersprungen wie vorher, Namen und Ergebnisse identisch), 31 Browser-Tests im Backend-E2E-Job.
- Ziel „halbe Rechenzeit“ (37 min) nicht erreicht. Größte Reste: Browser-Specs im Backend-E2E (5,2 min) und auf der Deploy-Seite (4 min), Bauen 5,5 min, zwei Testteile 12 min.
- „Deploy folders“ fiel im Lauf einmal mit `page.reload` über 60 s um (bekannt sporadisch), Wiederholung grün.
- `scripts/ci-test-times.txt` hält die Sekunden je Testklasse; bei schiefen Teilen neu aus den Job-Logs erzeugen.

## 24.12.2026: Deploy-Vergleich nach Ordnern (Karte `95F4A4B2`, f-f0875139; Branch `brain/deploy-folders-95f4a4b2`, kein Deploy)

- Ordnerzeilen mit Schieber in der Deploy-Ansicht; Server: Durchgänge ab 500 Dateien, leere Ordner werden entfernt (Vertrag `contracts/deploy.yaml` 1.26.0).
- Nachweis: `DeployUploadTests` (>500 Dateien löschen und zurück, Abbruch zwischen Durchgängen), `web/tests/deploy-folders.test.ts`, CI-Job „Deploy folders“ (`scripts/deploy-folders-e2e.sh`, echter SFTP-Server, Bilder neben dem Entwurf).
- Nachbesserung nach Abnahme (Branch `brain/deploy-folders-fix-95f4a4b2`): kein Regler bei gemischtem Ordner, keine wirkungslosen Tasten, Startzustand und Handyzeilen wie im Entwurf, FTPS-Test `testFTPSRemovesOnlyEmptyFolders` (`scripts/test-deploy-servers.sh`).
- Offen: Aufnahme ins nächste Release; Server-Deploy bei Lino.

## 25.12.2026: Kachel „Auslastung“ mit Platzhalter (Karte `673E095E`, f-669502b9, Branch `brain/load-tile-placeholder-673e095e-1225`; nur PWA, kein Deploy, kein TestFlight)

- `DashboardView.svelte` und `SystemStatusBar.svelte`; Tests `web/tests/load-tile-placeholder.test.ts` (rot auf altem Code, dann grün) und in `web/e2e/dashboard.spec.ts` (Höhe beim Laden = geladen, ±2 px, breit/Handy, hell/dunkel). Entscheidung siehe `ENTSCHEIDUNGEN.md` vom 25.12.

## 25.12.2026: HIG-Blocker und hohe Punkte (Karte `17A4E197`, f-75d3aafc; PR #356 und todo-apple #190, kein Deploy, kein TestFlight)

- Umgesetzt: Titel im Graph am Tablet; gestapelte Umschalter, Karten-Kopf, Kartentitel und Profil bei 200 % Schrift; kein Ersatzwert und kein Leer-Text beim Laden/Fehler (Karte, Teams, Pipeline); Kosten mit nächstem Schritt. iPhone (#190, Entwurf): harte Unterkante unter der Sprechtaste.
- Nach der Abnahme nachgebessert: Umschalter wachsen mit der Schrift, Aufgaben-Reiter brechen um, weitere Ansichten passen bei 200 %, Ladefehler nur einmal gemeldet, Platzhalter beim Laden der Karte, Pipeline ohne Leer-Text beim Laden.
- Geprüft: svelte-check 0 Fehler, vitest 2587/2587. `web/e2e/hig-blockers.spec.ts` (15 Ansichten bei 200 %) mit `costs`, `card-open-requests`, `list-polish` grün (Lauf 51787214365, Bilder hell und dunkel). Der Zeittest `attentionProjects.test.ts` fiel zweimal einmalig um und lief einzeln grün.
- iPhone: #190 bleibt Entwurf; die UI-Läufe haben Fehler, die schon vor der Änderung da waren. `BarReadabilityUITests` belegt nur die Erreichbarkeit, die harte Unterkante zeigen die Vorher/Nachher-Bilder.
- Offen: Prüfung am echten Handy; #190 und TestFlight; Frage zu echtem Kontolöschen (heute nur Sperren und Anonymisieren).

## 25.12.2026: Punkte-Anzeige baut sich nicht mehr bei jeder Aktualisierung auf (Karte `7BFF59C3`, f-b98a6367, Branch `brain/dot-replay-7bff59c3-1225`; nur PWA, kein Deploy, kein TestFlight)

- Überblick und Deploy: Aufbau nur beim ersten Anzeigen und beim Zeitraumwechsel; Regel in `docs/entscheidungen.md`. `dial` und `DotMeter` haben keine Aufbau-Animation.
- Nachweis: `web/tests/dot-display-replay.test.ts` (gegen den alten Stand 4/4 rot), Browsertest in `web/e2e/dashboard.spec.ts`.

## 26.12.2026: Sicherheitsalarme als Alarm und zeitkritisch (Karte `6B3F41C9`, f-9f44d66b; Branch `brain/critical-alerts-6b3f41c9`, PR #372; kein Deploy)

- Gebaut: `ask_question` mit `alarm` (REST, MCP, Handbuch 1.112.0), Kennzeichen „Sicherheitsalarm“ in der PWA (Liste, Karte, Karten-Chat, „Jetzt“) und in der App, Push mit `interruption-level: time-sensitive` nur aus eigener Verbindung. Kritische Meldungen (Schalter, Gerätefeld, Apple-Anleitung) sind entfernt.
- Folgeschritt nach Server-Update: `"alarm": True` in `tools/intrusion_watch.py` (orchestrator, Karte `39CAE039`).

## 25.12.2026: „Jetzt“ – Plätze im Raster, freie Zahl oben (Karte `811C8548`, f-2eae9940, Branch `brain/jetzt-grid-811c8548-1225`; nur PWA, kein Deploy, kein TestFlight)

- Gebaut nach Review 945B318B; Einzelheiten in `PWA-JETZT.md`. Prüfungen: svelte-check, vitest 2599, `now-seats-layout.test.ts` erst rot; Browser-Tests grün bei GitHub (Lauf 51804968250 auf c954db12: alle Dateien außer dem neuen Test; 51812930813 auf 556298eb: `now-seats` grün mit Bildern, an der Karte). Nachforderung f-9f02b51c (26.12.): Frei-Zeile auch am Handy direkt unter „Jetzt“ und ohne Sofort-Platz (Test erst rot, fd41cc064; grün, 31cf8b719); vitest 2694 und die Browser-Tests der Plätze lokal grün. PR #367 ist zusammengeführt (1ddff92c). Nachtrag (PR #399): „Übersicht“ und „Pipeline“ zählen ebenfalls ohne den Sofort-Platz.

## 24.12.2026: Karten-Detail, Frage zuerst (Karte `0E2FB95E`, f-be3cdcf8, PR #329; nur PWA, kein Deploy, kein TestFlight)

- Nachbesserung nach der Abnahme (zweiter PR): In der Frage-Ansicht bleibt die beantwortete Frage an ihrem Platz unter dem Titel (Test lokal erst rot, 482 px Sprung); `card-detail-latency.spec.ts` sucht offene Fragen am neuen Ort.
- Offene Frage unter dem Titel mit gelbem Rahmen, „Niedrig“ grau. Entscheidung in `ENTSCHEIDUNGEN.md`.
- Prüfungen: `priorityTag.test.ts` erst rot, dann grün; Vitest 2524/2524; neues `e2e/card-question-first.spec.ts` (5/5), `card-detail`, `card-window-acceptance`, `for-you` grün (Lauf 51521966913). `card-question-first.test.ts` rot gegen den Quellstand von `main`; der Browser-Spec lief lokal nicht rot (Warteschlange).

## 25.12.2026: Deploy-Nacharbeiten (Karte `D091535A`, f-d39b52e5; Branch `brain/deploy-followups-d091535a-1225`, kein Deploy, kein TestFlight)

- Lesende sehen im Deploy-Reiter den gesperrten Knopf „Deploy starten“ mit Begründung und wem das Projekt gehört (gleiche Regel wie 5FB995A1; bei Konflikt mit PR #362 den gesperrten Knopf behalten, den Satz von dort übernehmen).
- `test_deploy_target` verlangt `projects:write`. Die wirkungslose Einstellung „Interne Deploy-Ziele“ ist entfernt. Verträge: `deploy.yaml` 1.28.0, `oauth-mcp.yaml` 1.51.0, Handbuch 1.111.0.
- Stand 26.12.: PR 361 zusammengeführt (`1bb29e8a`), alle 13 CI-Jobs von `aadc7dc9` grün.
- Belege: Wegwerf-Lauf 51895212371 (Test-Swarm, MariaDB) mit Neuinstallation, Lesende-Ablauf im Browser, Update mit altem Wert in Umgebung und Datenbank und Rollback; MariaDB-Tests der Deploy-Ziele 164/0 (Lauf 51813737792). Rot-Nachweis: ein Agent nur mit Leserecht durfte auf dem alten Backend (`33f97b17`) das Ziel testen.
- Betreiberweg belegt (Lauf 51901422136, Test-Swarm): Neuinstallation mit `setup.sh` (Standardwerte, 3 Replikate, Port 38080, nur die Pflichtangaben), Update vom alten Stand `sha-714e235` mit Altwert und Rollback mit `update.sh`; danach jeweils `/health/ready` ok.
- Kein TestFlight: keine Änderung an der Apple-App. Offen: Server-Deploy (Lino).

## 25.12.2026: Agenten starten als Projektrecht (Karte `4F2C1AE5`, f-5da07781; Branch `brain/agent-start-right-4f2c1ae5-1225`, kein Deploy)

- Eigentümer legt unter „Teilen“ fest, wer Agenten starten darf: nur Eigentümer (Standard), ab Verwalten, ab Bearbeiten. REST `PUT /v1/projects/{id}/agent-start`, MCP `set_agent_start_right`.
- Ohne Recht ist der Startknopf gesperrt und nennt, wer es ändern kann; REST und MCP lehnen mit demselben Satz ab.
- Recht gilt nur für eigene Läufe. Neue Spalte `sharing_projects.agent_start` (leer = nur Eigentümer).
- Tests: `AgentStartRightTests`, `web/tests/agentStart.test.ts`, `web/e2e/agent-start-right.spec.ts` (zwei Personen, MariaDB, eigener CI-Job mit Bildern).
- Offen: Apple-Apps kennen die Einstellung noch nicht.

## 24.12.2026: Zugriffsgrenzen (Karte `DD631E39`, Branch `brain/f-d95cca2f-hardening`, PR 348)

- Lauf-Token, `request_connection` und Einladungen: Regeln in ENTSCHEIDUNGEN. Bilder der Einladungsbestätigung: `web/e2e/invite-confirmation.spec.ts` (CI-Artefakt).
- Tests: CI des PR.
- 25.12.: Variante „warn“ gebaut (Warnung auf der Bestätigungskarte, Bilder `warning-*` im selben Spec).
- Offen: Server-Deploy (Lino).

## 25.12.2026: Klartext statt „Forbidden“ (Karte `5FB995A1`, f-298db39d; Branch `brain/plain-denials-5fb995a1-1225`; kein Deploy, kein TestFlight)

- Jede Ablehnung nennt, was fehlt und wer es ändern kann: Server (`Sharing/Denial.swift`, additives `sentence`, MCP) und PWA (Baustein `lock-note` an den Sperren aus Konzept 4.1–4.9). Keine neuen Rechte.
- Belege: `Tests/TodoKitTests/DenialSentenceTests.swift`, `MCPSharingToolsTests`, `web/tests/lock-sentences.test.ts`, `web/e2e/denial-sentences.spec.ts`.
- Nachbesserung (Abnahme): Reviews und Rückfragen sind vor dem Klick gesperrt (auch Agentenläufe, „Für dich“, Startseite); nach einer Ablehnung zeigen Pipeline, Kalender und automatischer Start den Satz des Servers; in Liste und „Weitergeben“ steht der Grund sichtbar da. Belege zusätzlich `web/tests/denial-locks.test.ts`.
- Verlauf, Suche und Kalender filtern nach Freigaben; geprüft durch die vorhandenen Tests `testListActivityIsGrantFilteredAndPaged`, `testTeamGrantsDriveSearchVisibility`, `testSharedAndTeamRightsGovernPlanningViewsAndWrites`.
- Mit `837D3736` und `4F2C1AE5` zusammengeführt (26.12.): Läufe folgen wieder der Projektrolle, das Startrecht nennt `AgentStartRight.swift`; je Stelle bleibt ein Satz. Ablauf auf MariaDB mit dem Server des Zweigs 9/9 (CI-Lauf 51895106059, befristeter Job danach entfernt), `visibility`, `assignment`, `for-you`, `overview-pages` grün (Lauf 51896083953).
- Zweite Abnahme (26.12.): Am Review nennt der Satz das Entscheiden; am Deploy gilt die gesperrte Taste von `main` (D091535A). `main` erneut übernommen, Ablauf auf MariaDB erneut grün (CI-Lauf 51901937742).
- Offen: Apple-App (kommt mit der neuen App-Oberfläche), „Zugriff anfragen“ (Karte 030F01C6).

## 23.12.2026: Deploy-Vergleich mit Schieber statt Auswahlfeld (Karte `767067B2`, f-1ba1c138; Branch `brain/deploy-slider-767067b2`, kein Deploy)

- Je Datei ein Schieber mit Punktzeichen (`ui/segmented` + `ui/dot-glyph`), Belegung in `web/src/lib/deploy.ts` (`actionSlots`); alle bisherigen Aktionen und Rechte bleiben.
- Nachbesserung (24.12.): Stand je Zeile wie in der Vorlage als Wort über dem Dateinamen; Beschreibung am Zeichen ab 640 px einzeilig.
- Prüfungen: `web/tests/deploy-action-slots.test.ts`, `web/e2e/deploy-tab.spec.ts`, `component-catalog.spec.ts`, `deploy-targets.spec.ts` (echte Testserver).

## 24.12.2026: E2E auf main wieder grün (Karte `A8B7C98A`, f-693b826d, Branch `brain/e2e-main-green-a8b7c98a`; nur Tests, kein Deploy)

- Ursachen (alle seit `2ECC9F8C`, letzter Stand vom Gerät): `seats` sah in Firefox/WebKit den alten Stand mit Hinweis statt der Fehlerseite; `passkey-flow` 390 px las „angemeldet“ aus dem alten Bildschirm; `notice-stability` wartete auf eine Labels-Antwort, die schon durch war. Dazu in `passkey-flow` eine beim Schließen offene Route.
- Nachgezogen nach Merges desselben Tages: Deploy-Schritt hinter den Specs öffnet Deploy über den Ansichtsschalter, `build-status` erwartet die Token-Klasse, `mobile-wide-card` öffnet die Ordner, `app-icons` wartet in WebKit auf das Laden statt auf `decode()`.
- PRs #343, #347, #349, #350; Produktcode unverändert.
- Nachweis: E2E auf main grün, Läufe 51669018594 (`9127e662`, automatisch, 203 Läufe und Deploy-Schritt) und 51673565576 (`6bb01327`, voll, von Hand gestartet).
- Offen: `deploy-tab.spec.ts:161` (390 px zu breit) trat vor `9127e662` gelegentlich auf; seither 10 von 10 grün, Ursache nicht belegt.

## 24.12.2026: Rest „Ohne Ladezeiten“ (Karte `2ECC9F8C`, f-3aa7281c, Branch `brain/pwa-instant-rest-2ecc9f8c`; nur PWA, kein Deploy, kein TestFlight)

- Fragenfenster bleibt nach der Bestätigung ruhig; abgelehnte Antwort wird auch bei geschlossenem Fenster mit Frage und Antwort gemeldet.
- Übersicht ohne Sprung (keine Ausnahme mehr in `web/e2e/speed.spec.ts`); Hauptseiten werden nach dem Start einmal vorgeladen.
- Prüfungen: `e2e/answer-in-flight.spec.ts`, `e2e/speed.spec.ts`, `tests/pagePreload.test.ts`, `tests/etappe3.test.ts`.

## 24.12.2026: Zweite Nachbesserung „Ohne Ladezeiten“ (Karte `2ECC9F8C`, Branch `brain/pwa-instant-counter-2ecc9f8c`; kein Deploy)

- „Für dich“-Zähler zieht eine Antwort nur noch einmal ab (Annehmen und Wechseln, Antworten nach Neuladen).
- „Jetzt“ liest die angezeigten wartenden Karten vor; das Fenster zeigt sofort die Frage, nach der Antwort sofort „Deine Antwort“.
- Eine abgelehnte Antwort nennt Antwort und Frage.
- Prüfungen: `web/tests/attentionProjects.test.ts` (vorher rot), `web/e2e/answer-in-flight.spec.ts`.

## 23.12.2026: Nachbesserung „Ohne Ladezeiten“ nach der Abnahme (Karte `2ECC9F8C`, Branch `brain/pwa-instant-fix-2ecc9f8c`; kein Deploy)

- Beantwortetes ist schon beim Abschicken überall weg; der Zähler springt nach einem Neuladen nicht zurück.
- Erste Aufrufe werden mit leerem Speicher gemessen (`web/e2e/speed.spec.ts`), Ablauf in `web/e2e/answer-in-flight.spec.ts`.
- Messung auf `f5d080e7` (Lauf 51450732615): Besuchtes 13–62 ms bei 2 s, Sprünge 0, längstes Einzelbild beim Scrollen 200 ms; nie besuchte Reiter warten weiter die Serverzeit.
- Volle E2E-Liste auf dem Zweig: rot nur `voice-local-only`, `phone-call` und `assistant` (Handy „Zurück“); die ersten zwei sind auf `main` (`1506126`, Lauf 51440096535) genauso rot.

## 24.12.2026: Startseite bei 320 px und 200 % Schrift nachgeprüft (Karte `84C424C7`, f-cfc803c7; kein Deploy)

- Kein neuer Code: Der Fehler ist seit `1f422560` (PR #304) auf main behoben; die roten Läufe der Karte lagen davor. Ursache war die Karte mit der Verteilung „Offen / In Arbeit / Überfällig“ (`min-w-44`, Seite 440 px breit).
- Geprüft: `assistant.spec.ts` in Linux-Chromium mit zurückgenommenem Fix rot, mit Stand `0bcbfae8` 21/21 grün; E2E-Lauf 51465525418 auf main (`787466e7`): `assistant` 21/21 grün.
- Offen (Nebenfunde): derselbe E2E-Lauf ist insgesamt rot (`seats` in Firefox und WebKit, `now-seats` in Chromium). Bei 200 % Schrift ist die untere Handy-Leiste sehr eng („Übersicht/Für dich/Aufgaben“, „nichts fällig“ unter der Sprechtaste).

## 23.12.2026: Jeder Platz hat im Agenten-Büro eine Figur (Karte `7BBD6482`, f-7ce16daa, PR #310; kein Deploy)

- Server nimmt bis zu 500 Plätze (vorher 24), Nutzlast auf MariaDB `MEDIUMTEXT`, `verdict.waitingSince` wird zu `since`
  (`contracts/seats.yaml` 1.9.0, Handbuch 1.106.0). Orchestrator auf main (`e0bd69ca`): meldet alle Plätze, „Gerade“ in
  Alltagssprache; solange der Server alt ist, kürzt er nach Ablehnung auf 24.
- Prüfungen: `SeatsTests.testEverySeatBeyond24IsStored`, `SeatsSituationTests.testWaitingVerdictKeepsWhenTheWaitBegan`,
  `web/e2e/now-seats.spec.ts` (mehr als 24 Plätze).
- Offen: Server-Deploy (Lino). Erst danach zeigt die installierte Mac-App alle Figuren.

## 24.12.2026: Am Handy keine Leiste oben (Karte `EFFE3B3A`, f-ec250545; Branch `brain/v2-lists-rework-effe3b3a`; kein Deploy)

- Die obere Zeile (Logo, Assistent, „+“, Konto) ist am Handy entfernt. Assistent, „+“ und Konto stehen in der unteren Leiste neben der Sprechtaste (`PhoneDock.svelte`).
- Berichtigung: Der Stand von PR #315 meldete alle drei Anmerkungen als erledigt. Das war falsch, die obere Zeile stand noch (Abnahme: Block).
- Schon vorher in main: eckiger Umschalter Liste/Kalender (#290/#305) und vier Bereiche mit Suche in der unteren Leiste (#290/#304).
- Auf der Suchseite ist die Lupe jetzt sichtbar als gewählt markiert.
- Prüfungen: `web/e2e/lists-design.spec.ts` (320, 360, 390 px: keine Kopfzeile, Tasten mindestens 44 px, nichts überlappt, Reiter ungekürzt, Umschalter eckig, Lupe markiert).

## 24.12.2026: Letzte Pillen eckig (Karte `BAF8C338`, f-4bffebf2, PR #317; kein Deploy)

- Filter der Review-Liste und der Pipeline, Stau-Knopf und gemeinsames Auswahlfeld haben die Ecken der Tasten; Eingabefelder unverändert.
- Regeltest liest jedes `<Button>` ganz (`web/tests/catalog-rules.test.ts`), neu `web/e2e/square-keys.spec.ts`; `project-head` „states“ läuft wieder im Bildermodus.
- E2E auf GitHub (Lauf 51468273607) grün: square-keys, reviews-bulk, pipeline-overview, pipeline-layout, project-head, project-chat, assistant.
- Bilder mit Prüfhinweis: `docs/screenshots/square-keys/`.
- Abnahme-Nachbesserung (PR #327): Der gewählte Review-Filter ist ausgefüllt (vorher `secondary` = `outline`, nicht unterscheidbar); E2E-Lauf 51510090166 grün (square-keys, reviews-bulk). Prüfhinweise unter Chat- und Kartenbildern passen zum Bild, die vier `question-*.png` sind entfernt.
- Nebenfund, nicht geändert (kein Knopf): Das Statusschild (`ui/status`, „Rückfrage“, „Review“) hat `rounded-lg` und sieht wie eine Pille aus, obwohl der Eintrag vom 23.12. für Statusschilder `rounded-tag` nennt.

## 23.12.2026: Pillen eckig (Karte `BAF8C338`, f-821bb849; Branch `brain/square-pill-baf8c338`, kein Deploy)

- Marken, Zahlen und Schilder nehmen überall `rounded-tag`; Regeltest in `web/tests/catalog-rules.test.ts`. Bilder des Projektkopfs, Chats und Assistenten und die Katalogbilder neu erzeugt.
- Zeilen der Seitenleiste nehmen den Tastenradius. Geprüft: vitest; E2E auf VM132 (Projekt-Chat, Navigation, Seitenleiste, Review-Varianten, Katalog grün).
- Offen: Die Handy-Leiste (`PhoneDock`) bleibt rund wie im iOS-Entwurf. `project-head` („states“) und `assistant` („phone: … full-screen column“) sind auch ohne diese Änderung rot; E2E auf `main` (84fbdda1) rot in `passkey-flow` und `sidebar-floating`.

## 23.12.2026: Anmelden, Einrichtung, Hilfe und Deploy-Seite im neuen Design (`C6A0549B`, `1115D023`, f-48e16229, PR #286 und #266; kein Deploy)

- Anmelden, Einrichtung, Wiederherstellung, Zustimmung, E-Mail-Bestätigung und GitHub-Rückkehr stehen im Gerät-Rahmen (`app/AuthShell.svelte`, Meldungen in `app/AuthNote.svelte`); Hilfe mit nummerierten Schritten und Tastenkappen.
- Deploy-Seite nutzt nur Katalog-Bausteine mit Punkte-Display; nach dem Maßstab der Board-Politur ohne Orange (nur die Sprechtaste bleibt orange).
- Prüfungen: `web/e2e/sign-in-help-design.spec.ts`, `web/e2e/deploy-tab.spec.ts`, `web/tests/catalog-rules.test.ts`. CI-Jobs „Sign-in and help pages“ und „Deploy page“ legen die Bilder nur bei rotem Lauf als Artefakte ab (3 Tage).
- Offen: Linos Blick auf die Bilder. Die Zustimmung beim Verbinden von Claude Code ist weiter die Server-Seite `Sources/TodoKit/OAuth/ConsentPage.swift` (altes Design). `RecoveryIssue.svelte` und `WaitingDeploys.svelte` folgen mit Einstellungen bzw. „Für dich“.

## 23.12.2026: Ohne Ladezeiten und ohne Springen (Karte `2ECC9F8C`, f-f07ce472, Branch `brain/pwa-instant-2ecc9f8c`; kein Deploy)

- Nur PWA: letzter Stand sofort (auch nach Neustart, je Konto auf dem Gerät), Beantwortetes und Gelöschtes aus jeder Antwort entfernt, lange Boards, Listen und Anhänge zeichnen nur den Anfang, Karten werden beim Zeigen vorgelesen ([Entscheidungen](ENTSCHEIDUNGEN.md)).
- CI-Grenzen in `web/e2e/speed.spec.ts` (25 Projekte, 1500 Karten, 50/200 Anhänge, 300 ms und 2 s): besuchte Seite ≤ 100 ms, keine Layout-Sprünge, ≤ 60 Anhang-Kacheln, Bildabstände beim Scrollen auf gedrosseltem Handy. `SPEED_REPORT=<Datei>` misst nur.
- Kacheln laden die Vorschaubilder des Servers (`preview?size=small`, Karte `0192C7E4`); große Ansichten das Original.

## 23.12.2026: Board und Rahmen nach dem Entwurf, Politurrunde Schritt 1 (Karte `3B035C44`, f-df12ddf4; Branch `brain/pwa-polish-3b035c44`, kein Deploy)

- Neu: erhabener Seitenkörper, Projektkopf in einer Zeile mit Menü „⋯“, ruhige Karten, Spalten über die volle Höhe (Handy: zwei nebeneinander), Seitenleiste mit Suchfeld und ruhiger Liste, Handy-Leiste mit vier Bereichen und Suche. Regeln: `docs/GESTALTUNG.md` („Seite und Rahmen“, „Wo Farbe steht“).
- PR #290; baut auf PR #285 (`9E99565E`) auf. Ladezustand einer Projektseite war unsichtbar (Breite null) und ist behoben.
- Vergleichsbilder und Abweichungsliste: Orchestrator, `berichte/todolino-board-politur/`.
- Katalogbilder für Linux sind neu; die für den Mac (`*-darwin.png`) zeigen noch den alten Stand (lokale Warteschlange voll), CI prüft nur Linux.
- Prüfungen: `web/e2e/board-v2.spec.ts`, `project-head.spec.ts`, `navigation.spec.ts`; Helfer für Kopf und Menü in `web/e2e/support/project.ts`.
- Browsertests auf GitHub (vorübergehender Zweig): alle 194 Läufe am Stand `3c6870da`, zwei rote (`sidebar-attention`, `sidebar-floating`) danach behoben und mit zwölf weiteren grün (Lauf 51378459327 auf `44dd8f83`). Nach dem Zusammenführen mit #291 (Startseite) die 16 berührten Tests erneut (Läufe 51384577857, 51391947345): grün. `dashboard` war dort nur rot, solange das veröffentlichte Backend-Image älter als #291 war. `mobile-wide-card` konnte beim Warten auf nachladende Bilder hängen, die Messung lädt sie jetzt aktiv.
- Nacharbeit nach der Abnahme (PR #304): doppelreihiges Logo, „+“ unter der Sprechtaste statt „Neue Aufgabe“ oben rechts, Assistent am Handy im Kopf, „Wartet auf dich“ auf der Handy-Karte, „Mac aus“ unter der Sprechtaste, keine Seitenstreifen mehr in „Jetzt“, Einstellungen ohne Orange, unter der Handy-Leiste scheint kein Text mehr durch. Die Startseite lief seit #291 bei 320 px und doppelter Schrift seitlich über und ist behoben. Gesperrte Projekte sind bei einer neuen Aufgabe nicht mehr wählbar. Prüfungen: `web/tests/device-frame.test.ts`, `web/e2e/sidebar-floating.spec.ts`, `web/e2e/assistant.spec.ts`; Browsertests der berührten Seiten: Lauf 51422553815.
- Offen: Alle übrigen Seiten erst nach Linos Ja zum Board. Einstellungen für Akzentfarbe und Leuchteffekt entfernt PR #298 (`92A55DE9`), das sich in Kopf, Seitenleiste und Projektseite mit diesem Stand überschneidet.

## 23.12.2026: PWA liest Kartenlisten schlank und nichts doppelt (`39D94974`, f-8c147932, Branch `brain/pwa-lean-lists-39d94974`; kein Deploy)

- Die Kartenliste für Seitenleiste und Listen kommt ohne Beschreibungen und mit den 200 zuletzt geänderten erledigten Karten (`compact`, `doneLimit`); „Projekte“ und „Suche“ lesen alle Karten ohne Beschreibungen.
- „Aufgaben“ liest seine Liste beim Öffnen einmal statt zweimal, die Startseite die Kennzahlen einmal für Seite und Seitenleiste ([Entscheidungen](ENTSCHEIDUNGEN.md)).
- Prüfungen: `web/tests/leanLists.test.ts` (zuerst rot), `web/e2e/cold-start-requests.spec.ts`.
- Offen: `overview/now` wird von „Jetzt“ und Startseite weiter getrennt gelesen.

## 23.12.2026: „Aufgaben“ lädt ohne Einzelabfrage je Karte (`39D94974`, f-8c147932, Branch `brain/today-queries-39d94974`; kein Deploy)

- Server: `today`, `upcoming`, `up-next`, `board` mit fester Zahl von Abfragen (`PlanningToolService`), Test `PlanningQueryCountTests` (zuerst rot).
- Offen: `GET /v1/planning/unscheduled` (Kalenderleiste) fragt weiter je Karte; eigener Auftrag.
- Messung mit MariaDB und 2600 Karten: `docs/belege/today-queries/messung.md` („Heute“ 9,6 s vorher, 0,1 s nachher). `scripts/perf-e2e.py` misst die Endpunkte mit eigenen Grenzen; einen CI-Lauf dafür gibt es noch nicht (offen in Karte `0192C7E4`), die Abfragezahl prüft die CI über `PlanningQueryCountTests`.

## 24.12.2026: Karte per Link liest alles einmal (Karte `0192C7E4`, f-f8720e5f, PR #332; kein Deploy)

- Ursachen der Mehrfachabfragen behoben (Anhangliste, Etiketten, Geräte, Board und Aufgabenlisten); Entscheidung in `ENTSCHEIDUNGEN.md`.
- Nachweis: `web/e2e/card-open-requests.spec.ts` (alt rot, neu grün; Schritt in der PR-CI), Zahlen und Bilder in `belege/server-speed/README.md`.
- Offen: Leseziele unter Last (Karte `D2B38E1E`). Seed-Uploads höchstens 4 gleichzeitig (Servergrenze).

## 24.12.2026: Leseziele unter Last (Karte `D2B38E1E`, f-9a6d6cb6, PR #331 und #336; kein Deploy)

- Alle vier Leseziele unter Last erfüllt, fünf Runner (p95 in ms: Board 43 bis 75, Liste 50 bis 99, Übersicht Projekt 40 bis
  75, Konto 53 bis 87; vorher 132/216/390/764). Werte: `docs/belege/server-speed/README.md`.
- Geändert: Feldlisten je Modell (`properties`, `output(from:)`, Test `ModelPropertyListTests`), `BulkRead.swift`
  (`allOffEventLoop`, Test `BulkReadTests`), jemalloc und `-cross-module-optimization` im Image, Schranke auf den Zielwerten.
- Neue Felder an diesen Modellen gehören in beide Listen; der Test schlägt sonst an.
- Die Übersichten lesen schlanke Zeilen (`CommandCenterRows.swift`, Test `CommandCenterRowsTests`): Neue Kartenfelder, die
  eine Übersicht braucht, gehören dort dazu. Die Schranke in `perf-e2e.py` hat keine Ausnahmen mehr.

## 24.12.2026: Schnellerer Server, Nacharbeit der Abnahme (Karte `0192C7E4`, f-a3a0b527, PR #320; kein Deploy)

- Die Projektseite holt Liste und Board schlank (`compact=true`, Liste mit `excerpt=true` = erste 200 Zeichen, `doneLimit=50`,
  `web/src/lib/projectLoad.ts`). Ältere erledigte Karten kommen über „N weitere erledigte anzeigen“, beim Filter „Meine“ und vor
  dem Verschieben in eine Spalte, der welche fehlen. Kopfzeile und Spaltenzähler rechnen sie mit.
- WebP-Anhänge bekommen Vorschaubilder (libwebp, `licenses/libwebp`).
- Offen: Leseziele unter Last (Board, Liste, Übersichten), Frage zur Folgekarte liegt beim Brain.
- PR #320 gemergt (`df8bc4eb`). Messung, Vergleichsbilder und die vier Deploy-Fälle: `docs/belege/server-speed/`.
- Offen auch: Beim Öffnen einer Karte per Link werden Kontext und Anhänge mehrfach geholt.

## 23.12.2026: Schnellerer Server, Schritt 2: Schranke und Nacharbeit (Karte `0192C7E4`, f-a3a0b527, PR #302; kein Deploy)

- JSON wird mit gzip-Stufe 1 gepackt (Modul `CGzip`), das schlanke Board liest verborgene erledigte Karten nicht mehr ganz, die Bilderleiste einer Karte lädt Vorschaubilder statt Originale.
- Geschwindigkeitsschranke in `docker-publish.yml` **vor** dem Push (amd64), Offline-Test `scripts/test-perf-gate.py`.
- Messwerte, Deploy-Fälle und Bilder: `docs/belege/server-speed/`. Offen: vier Leseziele unter Last (Board, große Liste, beide Übersichten; Übersichten brauchen einen Zwischenspeicher), WebP ohne Vorschaubild. Die PWA fragt Listen und Board seit PR #306 schlank; die Seitenzeiten wurden davor gemessen.

## 23.12.2026: Schnellerer Server, Schritt 1: Anhänge (Karte `0192C7E4`, f-a3a0b527, Branch `brain/server-speed-0192c7e4`; kein Deploy)

- Vorschaubilder (`preview?size=small`), ETag mit Rechteprüfung, Lesen in Abschnitten; Vertrag `contracts/attachments.yaml` 1.4.0, [Entscheidung](ENTSCHEIDUNGEN.md). Prüfungen: `AttachmentCachingTests`.
- Messwerte vor der Änderung: `docs/belege/server-speed/before.json`, `before-load.json` (`scripts/perf-e2e.py`).
- Verbindungen (`DB_CONNECTIONS`), Kompression, ETag für Listen, Server-Timing, schlanke Listen (`compact`, `doneLimit`, `status=done&limit&offset`), schnellere Übersicht. Prüfungen: `ResponseDeliveryTests`.
- Grenzwerte als CI-Prüfung nach dem Image-Bau (Job `speed-limits` in `docker-publish.yml`). Nachmessung: Lastgrenzen **nicht** erreicht (`docs/belege/server-speed/README.md`), Folge-PR #302 bleibt offen. Offen: die PWA nutzt `size=small`/`compact` noch nicht (Karte `2ECC9F8C`).

## 23.12.2026: Linos Notizen zu Akzent und Seitenhülle, Nachforderung Katalog (`92A55DE9`, f-04a811c8, Branch `brain/v2-catalog-followup`; kein Deploy)

- Fester Akzent ohne Leuchteffekt, eckige Umschalter-Taste; Farbschema am Handy zweizeilig statt über den Rahmen. Handy-Kopf, Handy-Leiste und der Ort von „Neue Aufgabe“ (seit #304 rundes „+“ unter der Sprechtaste) kommen aus der Politurrunde, deren Fassung beim Zusammenführen übernommen wurde.
- `ui/tabs` („Reiter“) ist neu und in `TasksView` eingesetzt; die Projektreiter gibt es seit #290 nicht mehr (Menü im Projektkopf).
- Neuer Baustein `ui/radio`; „Überfällig“ und Rauten auf dunklem Glas und dunklen Karten über die Farben aus #289 lesbar; Lädt/Leer/Fehler nicht mehr breiter als die Nachbarn.
- Offen: `radio` noch auf keiner Seite (`ProjectSelectionPicker`), Abstände auf den Seiten selbst, Server/MCP nehmen `accent`/`glow` noch an.

## 22.12.2026: „Für dich“ im neuen Design (`5ED46CE1`, f-b9cde45b, Branch `brain/v2-for-you`; kein Deploy)

- Seite samt Fragen, Reviews, Bestätigungen, Anfragen und Beiträgen nutzt nur Katalog-Bausteine (`Card`, `Button`, `Status`, `Badge`, `Segmented`, `Ticks`); die Seite steht in `REBUILT` (`web/tests/catalog-rules.test.ts`). Keine Funktion entfällt. Nur PWA.
- Reviews mit Dateien oder Varianten sind schraffiert und unter „Ganzes Team“ mit „Zum Ansehen (n)“ benannt. Entscheidung in beiden Ansichten über `overview/ReviewActions` („Freigeben“, Notizfeld für Änderungen).
- Offen (Server): Ein Datei-Upload erscheint in den Neuigkeiten als „hat kommentiert“ (`AttachmentChat` legt einen Kommentar mit dem Dateinamen an).
- Nachprüfung 1 (23.12., PR #299): Schraffur und ein Entscheidungsweg in beiden Ansichten; Cmd/Strg+Enter im Notizfeld fordert Änderungen an, wie in der Karte. Ein Ladefehler wird einmal gemeldet; lädt nur „Nur an mich“ nicht, bleibt die Meldung stehen.
- Laden und Ladefehler zeigen Platzhalter bzw. Hinweis mit „Erneut versuchen“ (`web/tests/for-you-states.test.ts`, `web/e2e/for-you-pages.spec.ts`).
- Volle E2E in GitHub Actions über einen vorübergehenden Workflow (entfernt), Lauf 51434505586 am mit main zusammengeführten Stand `d9878905`: rot nur `assistant` (Handy) und `seats` (WebKit), beide auch auf main, sowie `deploy-variant-a` (Reiter „Deploy“ für Lesende fehlt; dieser Schritt läuft auf main nicht, solange dort die E2E rot ist). Bildertest ohne den Ausblend-Verlauf der Handy-Leiste (sonst verblasste Ganzseiten-Bilder).
- Bilder: `docs/screenshots/5ed46ce1/` (Vergleich mit der Vorlage, „Nur an mich“, Laden, Ladefehler, leer).

## 22.12.2026: Board im v2-Design (Karte `9E99565E`, f-552dc071; Branch `brain/todolino-v2-board`, kein Deploy)

- Projektseite und Board nutzen nur Katalogbausteine: dunkle Spaltenköpfe mit Zahl und Punkten, Karten mit Strichen (Fortschritt), Schraffur (in Prüfung), Signalring mit „Frage beantworten“. Kopf, Reiter und Umschalter Liste/Board/Graph stammen aus Karte `BAF8C338`.
- Neu im Katalog: `count-screen`, `check-toggle`, `swatch`; `card`, `input`, `textarea`, `segmented` ergänzt.
- Entscheidungen: `docs/entscheidungen.md` (22.12.2026).
- Prüfungen: `web/tests/catalog-rules.test.ts`, `web/tests/board.test.ts`, `web/e2e/board-v2.spec.ts` (zuerst rot, Commit `74743995`).
- Stand 23.12. 15:00: PR #285, `origin/main` (mit Projektkopf, PR #276) eingemergt. Am Endstand lokal grün: `board-v2` 15/15, `card-detail` 15/15, `board-columns-width` 6/6, `motion-loading` 5/5, `assignment` 18/18, `navigation` 13/13, `menus-and-modes` 11/11, `timestamps` 8/8, `task-graph` 6/6, `card-draft` 6/6, `notice-stability` 2/2, Katalogbilder Mac und Linux je 21/21. Unit: 2235 grün, die eine rote Namensliste danach behoben (`catalog-rules` 601/601). `passkey-flow` (nur beratend) hing unter Last bei „invited person“. Fälligkeit steht neben den Strichen in zwei Zeilen; in schmalen Spalten rücken die Striche zusammen.
- 23.12.: PR #285 gemergt (`98d9ae0c`); CI auf main grün. Folge-PR: nur das Ladebild im Test (`board-v2` 15/15). Kein Deploy.
- Farben: Hellgrau ist eingemergt; Akzent und Ampelfarben kommen über `tokens.css`. Echte Geräte nicht geprüft.

## 23.12.2026: Telefon nach dem Gerätetest (Karte `484EFAA9`, f-15a0250a, Branch `brain/telefontest-484efaa9`; kein Deploy)

- Weniger empfindlich, keine Wiederholungen, ans Brain nur nach Ja, Auskunft aus dem Board-Stand, Zusammenfassung nennt bei Nur-lokal nur die Zahl (`docs/telefon-t2/FREIES-GESPRAECH.md`).
- Offen: Deploy (Lino), danach neuer Anruf; nicht am echten OpenAI-Dienst gemessen (kein Testschlüssel).
- Nach der Abnahme (Branch `brain/telefon-abnahme-484efaa9`): `BargeInGate` zählt nur stimmhaften Klang und zieht das eigene Echo ab; „Ja, weitergeben“/„Nein“ zur Rückfrage am Bildschirm; Browsertest zu „Was ist blockiert?“. Messung mit 25 künstlichen Proben: vorher stoppten Tippen, Husten ab 450 ms, „Hm“ und Echo bei −10 dB die Stimme, nachher keine Geräuschprobe; Dazwischenreden weiter nach 420–620 ms. Offen: echter OpenAI-Dienst und echtes Gerät.

## 22.12.2026: Projektkopf, Projekt-Chat und Assistent im neuen Design (Karte `BAF8C338`, f-412741f9; Branch `brain/v2-project-head`, kein Deploy)

- Neu: Projektkopf mit Stand-Zeile („13 von 20 Aufgaben erledigt · 1 Frage an dich“) und großem Titel; Ansicht Liste/Board/Graph als Umschalter im Kopf (nicht mehr im Menü „Anzeige“). Projekt-Chat und Assistent nutzen nur Katalog-Bausteine.
- Prüfungen: `web/tests/project-head.test.ts`, `web/tests/catalog-rules.test.ts` (Seiten ergänzt), `web/e2e/project-head.spec.ts`; Rot-Belege `docs/belege/project-head-red.txt`, `project-head-e2e-red.txt`.
- Abnahme-Befunde (23.12.) behoben: Assistent unter 1024 px als ganzer Bildschirm, Ansicht-Umschalter neben den Reitern, verständliche Hinweise ohne Verbindung, Beschreibung nicht mehr angeschnitten. Zusätzlich aus der vollen E2E: Pfeil im Handy-Kopf läuft nicht mehr über, die Stand-Zeile behält beim Laden ihre Höhe.
- Volle E2E in GitHub Actions (vorübergehender Workflow, vor dem Merge entfernt; Läufe 51298083187, 51301354184, 51309315803): grün bis auf `pipeline-overview:webkit` (auch auf `main` rot). Einmalig rot und in anderen Läufen grün: `mobile-wide-card` (Zeitlimit), `project-chat` „Rolle anfragen“. `passkey-flow` (nur Hinweis) hatte ein Zeitlimit. Die danach eingemergten `main`-Commits sind nur durch Vitest, svelte-check und CI geprüft.
- Bilder: `docs/screenshots/project-head/` und `states/`, Liste mit „Hier prüfen“ in `docs/belege/project-head-inventory.md`.
- Katalog fehlt: `Segmented` kann keine Reiter mit Zähler (Projektreiter deshalb aus `Button`), `PageHeader` keinen umbenennbaren Titel.

## 23.12.2026: Punktschrift Doto im Grundgerüst (`92A55DE9`, f-04a811c8, Branch `brain/v2-catalog-dotfont`; kein Deploy)

- `--font-dot` / `type-dot` in `routes/layout.css`, neuer Baustein `ui/dot-text`; Seitenkopf, Punkte-Display und Drehregler nutzen Doto, Lizenz in `web/static/licenses/`.
- Offen (nicht Teil des Katalogs): große Zahlen, die Seiten selbst setzen (`costs/Verdict`, `costs/Tiles`, `now/NowTiles`, `dashboard/DashboardView`), und die Projektüberschrift in `ProjectPage`.

## 25.12.2026: Passender Hinweis nach dem Holen (Karte `E2B2427B`, f-75f86e12, Branch `brain/e2b2427b-1225`; kein Deploy)

- Ohne passende Verbindung nennt das Ergebnis nur den nächsten Schritt (Pull Request prüfen und zusammenführen), keine Agenten-Einrichtung mehr.
- **Tests:** `web/tests/deploy-branch.test.ts`, `web/e2e/deploy-tab.spec.ts` („without a connection …“).

## 23.12.2026: Nach „Holen“ stimmt die Übergabe auch für die Rolle Bearbeiten (Karte `D1F44114`, f-f452b05d, Branch `brain/pull-followups-d1f44114`; kein Deploy)

- **Ursache:** Die PWA las zur Übergabe die Verbindungsliste (nur Verwalten) und deutete die Ablehnung als „keine Verbindung“.
- **Jetzt:** Der Server nennt die eine Verbindung (`contracts/connections.yaml` 1.16.0, [Entscheidung](ENTSCHEIDUNGEN.md)); ein Fehler beim Fragen wird als solcher gesagt.
- **Tests:** `TaskConnectionAssigneeTests`, `web/tests/deploy-branch.test.ts`, `web/e2e/deploy-targets.spec.ts` (Rolle Bearbeiten, echter SFTP-Server).
- **Offen:** wirkt erst nach einem Server-Update (bei Lino). `C9EAE63B` ist getrennt erledigt (PR #268).

## 23.12.2026: Einstellungen, Teams, Freigaben und Zugriff im neuen Design (`D4415A81`, f-55fc57ff, PR #264; kein Deploy)

- `SettingsView`, `AccessOverview`, `TeamsView`, `SharingPanel`, `NotificationSettings`, `EmailSettings`, `OAuthGrants` und `components/settings/` nutzen Katalog-Bausteine; alle Funktionen und Testkennungen bleiben.
- Test zuerst rot (`web/tests/catalog-rules.test.ts`), dann grün. E2E-Stand und die auf main roten Specs: `docs/ARBEITSPLAN.md`, Checkpoint 23.12.
- Bilder (Handy, Tablet, Rechner; hell, dunkel; leer, laden, Fehler): `SETTINGS_PAGES_SHOTS=<Ordner> scripts/e2e-ci.sh <Image> settings-pages:chromium`.
- Offen: `AppearanceSettings` (Karte `0CD494CB`); der Auswahlpunkt fehlt im Katalog (`92A55DE9`).
- Nachprüfung 24.12. (f-7e01a5b0, Karte `962DCBB4`): Haken in den Aufgabenlisten mit 44 px Trefferfläche am Handy (`web/e2e/hit-targets.spec.ts`), „Darstellung“ mit 150 % Schrift ohne Querschieben, Statusfarben nur noch aus der Gestaltung (`catalog-rules.test.ts`).

## 23.12.2026: Nachbesserung nach Abnahme zu `06072E95` (f-e3ae8c78, Branch `brain/v2-reports`; kein Deploy)

- Kostendiagramm auf dem dunklen Display; Kalender zeigt alle sieben Tage (eng: ein Tag mit Tagesleiste); Frist mit Datum statt „gerade eben“.
- Ladefehler in Aktivität, Abhängigkeiten und Kalender mit „Erneut versuchen“; Schrift im Kalender mindestens 12 px.
- E2E in CI: Zeitgrenze 100 statt 60 Minuten (voller Lauf wurde abgeschnitten); `analysis-pages` legt Bilder als Artefakt `playwright-pictures` ab.

## 22.12.2026: Plätze, „Jetzt“, Brain, Fluss-Ansicht und Agenten im Punkte- und Geräte-Stil (`6C4D0654`, f-72ded959, Branch `brain/v2-seats`; kein Deploy)

- Nur PWA. `components/seats/`, `now/`, `pipeline/`, `AgentsView`, `BrainView`, `BrainAudio`, `NowView` nutzen die Katalog-Bausteine; keine eigenen Tasten, Eingaben oder festen Farbwerte (`web/tests/catalog-rules.test.ts`, vorher 17 rot, jetzt grün).
- Module statt Randkarten, dunkles Anzeigefeld für das Kontingent, Status als Ampel mit Zeichen und Wort, Teilstriche statt Punktreihe beim Fortschritt.
- Neu: `web/e2e/v2-pages.spec.ts` (Bausteine, Breiten 1280/820/390, hell und dunkel; `V2_SHOTS` schreibt die Bilder).
- Nachweis 23.12. (f-72ded959): vitest 1731/1731, svelte-check 0 Fehler; volle E2E lokal einmal (145 Specs, Chromium), Wiederholung der betroffenen nach dem Einmergen. Rot bleibt nur `settings-pages.spec.ts:150` (Taste in `AdminAccounts`, seit dem Katalog-Merge auch auf `main` rot, nicht Teil dieser Karte). Bilder: `docs/screenshots/v2-seiten/`.

## 23.12.2026: Nacharbeit nach Abnahme zu `6C4D0654` (f-72ded959, Branch `brain/v2-seats`; kein Deploy)

- Behoben: gelbes „Wartet auf dich“ und gleiche Seitenüberschrift in der Fluss-Ansicht, „läuft“ nicht mehr orange-rot, eigenes Zeichen für „Gesperrt“, „Live“ linksbündig auf dem Handy, Ladefehler bei Agenten mit „Erneut versuchen“.
- Tests: `web/tests/v2-findings.test.ts` (vorher rot); `web/e2e/v2-pages.spec.ts` um Gespräch mit Brain-Antwort, unteren Teil von „Jetzt“, Geräte und Aufträge, Lade- und Fehlerzustand erweitert.
- Nachweis: vitest 2118/2118, svelte-check 0 Fehler, betroffene E2E lokal (Chromium) grün bis auf `brain-channel.spec.ts:60` (Link „Überblick“ auf der Startseite, schon auf `main` rot). Bilder neu in `docs/screenshots/v2-seiten/`, dazu `jetzt-unten-*` und `zustaende-hellgrau.png`. Ungeprüft: 320 px und Tastatur für Brain/Agenten, Ansicht ohne Rechte.

## 23.12.2026: Aufgabenlisten, Projektübersicht, Suche und Eingang im neuen Design (`EFFE3B3A`, f-93ee7811, Branch `brain/v2-lists`; kein Deploy)

- Nur PWA: `TasksView`, `ProjectsView`, `SearchView`, `InboxView` (und `PlanningView`) nutzen Katalog-Bausteine; alle Funktionen bleiben. Neu: „x von y erledigt“ mit Fortschrittsstrichen bei „Zuletzt“, sichtbare Lade- und Fehlerzustände in Eingang und Projekten.
- E2E: `web/e2e/lists-design.spec.ts` (vorher rot), Bilder mit `SHOTS=<Ordner> sh scripts/e2e-ci.sh <Image> lists-design:chromium`.
- Nach der Abnahme (23.12., Branch `brain/v2-lists-findings`): Fokus der Projektzeilen sichtbar; Rechner ohne zuletzt geöffnetes Projekt zeigt „Deine Projekte“; Ladefehler nur einmal; gespeicherte Filter löschen mit Rückfrage; leerer Eingang und Suche ohne Treffer mit nächstem Schritt; leere Projekte am Handy mit genau einem Anlegen-Weg.
- Offen: `CalendarView` nicht Teil dieses Auftrags; `Segmented` im Katalog kennt keine Reiter-Rolle und keine Zähler (Segmente sind Katalog-Tasten).

## 22.12.2026: Neues Design für Kosten, Aktivität, Kalender, Planung, Meilensteine, Abhängigkeiten (`06072E95`, f-e3ae8c78, Branch `brain/v2-reports`; kein Deploy)

- Nur PWA: die Seiten nutzen Katalog-Bausteine und die neuen Flächen; `web/tests/catalog-rules.test.ts` prüft sie (vorher 18 Fälle rot).
- E2E: `web/e2e/analysis-pages.spec.ts` (neu), Bilder mit `E2E_SHOT_DIR=<Ordner> scripts/web-check.sh analysis-pages`.
- Offen: `TaskLine` (Zeilen in Planung), Kopfzeile `PageHeader` und `Explainer` gehören der Katalog-Session.

## 22.12.2026: Fehlende Katalogbausteine (`92A55DE9`, f-04a811c8; Branch `brain/v2-catalog`, kein Deploy)

- Neu in `ui/`: `status`, `legend`, `switch`, `dial`, `stat-list`, `page-header`, `avatar`; Badge `count`/`chip`; Punkte-Display mit Geplantem, Verspätetem und „Heute“. Aufgabenzeile und Seitenkopf nutzen die neuen Formen.
- Prüfung: neue Tests zuerst rot, dann grün (`catalog-rules`, `dot-matrix`, `component-catalog.spec.ts`).
- PR #260 und #265 gemergt (zweiter: Dateifeld in `Input`, `explainer`, Umschalter 44 px auf Touch-Geräten).
- Erledigt (23.12.): `check-toggle`, `count-screen`, `swatch` und die schraffierte Karte sind mit `brain/todolino-v2-board` im Katalog; `tabs` entfiel.

## 22.12.2026: Plätze oben in „Jetzt“, „Jetzt“ wieder in der Navigation (`DF6045E5`, f-16ebdb78, Branch `brain/df6045e5-jetzt-plaetze`; kein Deploy)

- Vorher geprüft: Die Plätze-Seite war vorhanden (`/seats`), aber nur über „Für dich“ → „Weitere Ansichten“ erreichbar; „Jetzt“ nur über eine Zeile auf „Für dich“.
- Neu: `web/src/lib/components/seats/SeatsSection.svelte` oben in `NowView`, Bereich `now` in `areas.ts`, `/seats` → `/now`, Zeile „Jetzt“ auf „Für dich“ entfernt (`NowEntry.svelte`). Nur PWA, kein Vertrag und keine Migration.
- Tests: `web/e2e/now-seats.spec.ts` (Verhalten vorher rot, nachher grün), vitest 1498, svelte-check 0 Fehler, betroffene Playwright-Specs lokal grün (auch `pipeline-stage-one`, dessen alte Erwartung „kein Kartentitel auf den Plätzen“ durch den Kartenlink ersetzt ist); PR-CI auf `de8eb4ad` grün; PR #243, Bilder `docs/screenshots/now-seats/`.
- Abnahme-Nachbesserung (22.12.): Kontingent-Kästen auf schmalen Breiten zu zweit, damit die Plätze auf dem ersten Handy-Bildschirm stehen; Pipeline-Link heißt „Jetzt“ (`/now`, Schlüssel `nav.seats` entfällt); beim Laden Platzhalter statt Textzeilen (`LoadingPlaceholder.svelte`); Bilder neu gegen den Stand von `main` mit dem neuen Design. `now-seats`, `navigation`, `pipeline-stage-one`, `pipeline-overview`, `seats*`, `nav-denksekunde` lokal grün.
- Offen: Linos Blick auf die entfallene Zeile „Jetzt“ auf „Für dich“; Merge; Karte im Board nachtragen.

## 22.12.2026: Übersicht im v2-Design (`6D4BB1C9`, f-5a71eaa0; kein Deploy)

- Übersicht aus Katalogbausteinen (Punktschirm mit Woche/Monat/Jahr, Striche je Projekt, Ring), Handy/Tablet/Rechner; neu `ui/dial` und `donePerDay`.
- Davor: Hellgrau als Standard-Hell (PR #254), Orange als Akzent mit fester Sprechtaste und Handy-Leiste.
- Nacharbeit nach der Abnahme (23.12.): Diagramm mit Datumsachse, Legende, Heute-Marke, Geplant und Zu spät; Zahlen im Schirm, Zeitraum im Kopf; Kasten „Für dich“; Projektzeilen mit „Wartet auf dich“ und „N Tage zu spät“, Striche und Ring dunkel wie im Entwurf.
- Handy-Leiste hat fünf Plätze: „Jetzt“ erreicht man über „Für dich“, die Suche über die runde Taste neben den Reitern (seit der Board-Politur `3B035C44`, vorher Lupe oben). Offen: Linos Blick darauf (ändert die Lage aus `DF6045E5`).
- Restpunkte (24.12., f-41fcbef6): leerer Kasten „Erledigte Aufgaben“ sagt „Noch nichts erledigt.“ (PR #314, Merge `787466e7`; vitest zuerst rot, Dashboard-E2E Lauf 51459816620 grün). Neue Bilder vom Stand `787466e7`; die Handy-Leiste bleibt (Lino 23.12.). Offen: Blick auf die Bilder; kein Deploy, kein TestFlight (die Apple-App enthält die Übersicht nicht).

## 22.12.2026: Bildansicht behält beim Blättern den Fokus; E2E auf `main` wieder grün (f-e04943fc; kein Deploy)

- **Ursache:** `Dialog.svelte` führte seinen Öffnen-Effekt bei jedem Bildwechsel neu aus (`open` als Funktion `file !== null`), der Fokus sprang auf „Teilen“ und die Pfeiltasten taten nichts mehr (aus PR #103).
- **Außerdem:** `image-viewer-shots.spec.ts` erwartete eine Zoomanzeige, die bei gedrücktem Knopf absichtlich fehlt.
- **Tests:** neuer Fall in `image-viewer-zoom.spec.ts` zuerst rot, dann grün.

## 24.12.2026: Icon mit neuem Orange, helle Fassung hellgrau (Karte `37259666`, f-d2e4cda6; Branch `brain/icon-orange-37259666`, kein Deploy)

- Haken-Spitze `#ff6a1a` (P3 `display-p3 0.979 0.401 0.006`), heller Grund `#E9EAED`, blasse Punkte `#B9BBC0`; Form und dunkle Gründe unverändert. PWA mit `?v=4`, App-Repo: App-Icon und Anmelde-Logo (PNG, P3).
- Prüfung: `web/tests/icons.test.ts` erst rot (8 von 11), dann 11/11; App-Repo `scripts/check-icon.py` erst rot (5), dann 0 Fehler.

## 22.12.2026: Logo B2 in PWA und App (`AB57FEDE`, f-c052435c; kein Deploy)

- Quelle `design/icon/logo.mjs` (B2, bis 64 px B); `web/scripts/build-icons.mjs` erzeugt `web/static` und `design/icon/apple`. Icon „Bausteine“ entfernt.
- PWA: neue Icons (`?v=3`), Logo auf Anmelde-/Einrichtungsseite (B2), in der Seitenleiste (B). App-Repo `brain/todolino-logo-b2`: Asset-Katalog statt `.icon`, Logo auf dem Anmeldebildschirm.
- Prüfung: `icons.test.ts` rot (1e417175), dann grün; vitest 1529/1529, E2E `app-icons` und `icons` grün gegen echtes Backend (Anmeldelogo zuerst rot).
- App-PR todo-apple #144 gemergt; TestFlight 0.1.1 (93) für iOS und macOS hochgeladen, intern, „Was testen“ gesetzt.
- PR #249 gemergt (`2e15df3a`).
- Nachbesserung nach Abnahme: Die neue Seitenleiste rundete das Logo ein zweites Mal ab und schnitt den oberen Punkt an; Rundung entfernt. Tests: `web/tests/icons.test.ts`, `web/e2e/sidebar-floating.spec.ts`, `web/e2e/support/logo.ts`.
- Offen: echte Geräte nicht geprüft.

## 22.12.2026: Vier Logo-Entwürfe zur Wahl (`AB57FEDE`, f-f1ab632e, PR #242; kein Deploy)

- `design/icon/drafts-2026-12-22/`: A Haken aus Punkten, B Punktraster, C wachsender Haken, D zwei Punkte dick; hell/dunkel, eigene 16-px-Fassungen, ohne Blau/Violett.
- Test `marks.test.mjs` rot (`docs/belege/logo-drafts-red.txt`), dann grün (`logo-drafts-green.txt`); PR-CI grün (Lauf 51026660984, `bc1d9ab6`).
- Lino wählte B mit zweiter Punktreihe (Frage `0E838879`); B2 gebaut (`sheet-b2-*.png`, Test rot/grün `docs/belege/logo-drafts-b2-*.txt`).
- Nach Abnahme: Bildzeile nennt die gezeichneten Punktzahlen, helle Akzentfarbe heißt „Ocker“, Belegbild mit Prüfhinweis; Test rot/grün `docs/belege/logo-drafts-abnahme-*.txt`. Gültige Anhänge: `3D49C371`, `478D8DD7` (A bis D), `A4BDB371`, `CE7B6291` (B/B2), `AD161C68` (Beleg).
- Offen: Bestätigung von B2 (Frage `32392F67`), danach Einbau in PWA und App.

## 23.12.2026: Handy-Tests der v2-Grundlage, PR #258 (`9C1AE0C6`, f-19da4f06; kein Deploy)

- Beide Handy-Tests (`overview-filter.spec.ts:598`, `settings-pages.spec.ts:151`, früher :150) waren schon vor #258 auf `main` grün (E2E-Läufe 51319756744, 51327371367, 51347915976); der Einstellungs-Test wurde mit `1f6a3c37` repariert.
- Aus #258 fehlte nur noch: Textfeld 36 px wie das Auswahlfeld (`ui/input`, auch flache Form), Test dazu in `component-catalog.spec.ts`; Katalogbilder macOS und Linux neu.
- Nachweis vor dem Push: vitest 2297/2297, svelte-check 0 Fehler, Katalog macOS und Linux nach dem Erneuern grün; `overview-filter` und `settings-pages` grün auf dem Stand vor dem letzten Merge.
- Weitere rote E2E auf `main` (nicht Teil dieser Karte): `calendar.spec.ts:114` und `phone-calendar.spec.ts:97` (Tagesansicht am Rechner durch `8f5abd92`, behoben mit `1c3cfcab`, in 51347915976 grün); `pipeline-overview.spec.ts:162` (webkit, seit #250 wechselnd rot: Hinweis erscheint nicht, Ursache offen); in 51347915976 `mobile-wide-card.spec.ts:251` (30-s-Zeitlimit) und `sidebar-floating.spec.ts:125` (gedrückte Zeile 2 px statt 1 px tiefer).

## 22.12.2026: Neues Design v2, Grundlage und Komponentenkatalog (Karte `9C1AE0C6`, f-7c821217; Branch `brain/todolino-v2-foundation`, kein Deploy)

- Fertig: Farben und Schrift v2 (ohne Doto), Bewegung in `lib/theme/motion.css`, Katalog in `lib/components/ui/`, Katalogseite `/catalog` (nur Entwicklungsserver), Regel in `docs/GESTALTUNG.md` und `CLAUDE.md` mit Prüftest.
- Nachtrag aus der Teilprüfung (Branch `brain/todolino-v2-loading`): Umschalter (drei Punkte) und Striche (halbe Höhe) sind beim Laden auch mit „Bewegung reduzieren“ erkennbar; Test in `web/e2e/component-catalog.spec.ts`, 12 Tests auf Mac und Linux grün.
- Als Nächstes: Übersicht und Board mit dem Katalog bauen; Menüzeile, Dialog, leeren Zustand beim Seitenumbau nach `ui/` verschieben; `DotMeter` und `DayMeter` durch `Ticks` ersetzen.
- Vergleichsbilder der Katalogseite neu erzeugen: `npx playwright test e2e/component-catalog.spec.ts --update-snapshots` (Mac) und dasselbe im Container `mcr.microsoft.com/playwright:v1.65.0-noble` (Linux).

## 22.12.2026: Schwebende Seitenleiste in Geräteform (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-floating-sidebar`, kein Deploy)

- Ab 768 px: schmale Geräteleiste (Zeichen, Lochgitter, Sprechtaste, Tagesanzeige, Einstellungen) und schwebende Tafel (Name, Glocke, Aufgabe, Assistent, Bereiche, Projekte). Eingeklappt bleibt die Geräteleiste.
- Die Sprechtaste ersetzt den Zeilenknopf „Mit dem Brain sprechen“; Einstellungen gibt es nur noch über die Taste unten.
- Unter 1280 px sind Leiste und Tafel zusammen so breit wie die alte Seitenleiste (288 px), der Inhalt behält seine Breite; ab 1280 px 360 px. Dunkel ist der aktive Eintrag wieder mit Balken markiert. Schmale Board-Karten zeigen die Zeitangaben eine Stufe kleiner (Nachbesserung nach rotem E2E-Lauf auf main). Unter 520 px Fensterhöhe zeigt die Tagesanzeige nur die Zahlen. Schon vorher eng und unverändert offen: Assistent und Leiste nebeneinander bei 768 px (Inhalt unter 100 px).
- Handy unverändert; dafür liegt Lino nur ein Vorschlagsbild vor, Entscheidung offen.
- Prüfungen: `web/tests/day-progress.test.ts`, `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-floating.spec.ts`.
- Nicht Teil davon: `docs/GESTALTUNG.md`, Grundbausteine, Übersicht und Board (folgen); die Punkte-Optik bleibt.
- Nachtrag Bewegung und Tiefe (Branch `brain/todolino-sidebar-motion`, PR 261):
  - Leiste und Tafel nutzen den gemeinsamen Baustein `web/src/lib/theme/motion.css`: Tasten heben beim Überfahren an, senken beim Drücken ab und federn zurück; Zeilen geben beim Drücken nach; die Tagesanzeige füllt sich beim Laden Strich für Strich. „Bewegung reduzieren“ schaltet alles ab, auf Touch gibt es nur das Drücken.
  - Die eigene Tasten-Bewegung aus `layout.css` entfällt, damit es nur einen Baustein gibt. Die orange Sprechtaste (`ui/talk-key`, Karte `6D4BB1C9`) bewegt sich mit demselben Baustein, auch auf dem Handy.
  - Prüfung: `web/e2e/sidebar-floating.spec.ts` (Bewegungsfall zuerst rot, dann grün).
- Nachbesserung nach Abnahme (23.12., Branch `brain/todolino-sidebar-abnahme`): Menü- und Projektzeilen, Glocke und die kleinen Tasten bei „Meine Projekte“ heben sich beim Überfahren und sinken beim Drücken (`tactile-row`); überfahrene Zeilen sind in Hell dunkler; ab 1280 px Geräteleiste 84 px mit 16 px Rand wie in der Vorlage, Tafel wie bisher 280 px (Vorlage 236: bei 236 und 256 fiel die Aufgabenzahl in Projektzeilen mit Markierung weg), Inhalt beginnt deshalb bei 404 px statt 360. Prüfungen: `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-floating.spec.ts` (vorher rot).

## 22.12.2026: Überfahren wieder sichtbar (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-sidebar-hover`, kein Deploy)

- Behoben: Seitenleiste, Glocke, Projektliste und alle übrigen Zeilen heben sich beim Überfahren wieder ab, hell und dunkel. Prüfungen: `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-hover.spec.ts`. Nächster Schritt: schwebende Seitenleiste (zweiter PR); die Punkte-Optik bleibt (Lino, 22.12. 16:13).

## 06.12.2026: Nachforderung Bildansicht (Karte `992DDF0D`, f-c7fc2b1a; Branch `k5/bildansicht-zoom`, kein Deploy)

- Behoben: Blättern (Knöpfe, Zähler, Pfeiltasten, Wischen), Überblick-Vorschaubild und Galeriebild öffnen den Viewer, Doppeltipp Breite ↔ 100 %, Teilen, Desktop-Leiste (kein doppeltes „100 %“, keine doppelte Stufe), Fokus im Zoom-Feld nach dem Öffnen. ADR-Nachtrag in ENTSCHEIDUNGEN.

- Rote Validierung von 8391de6: `scripts/test-mariadb.sh` scheiterte, weil der Docker-Daemon (colima) aus war, kein Codefehler.

- Tests: E2E `image-viewer-zoom` (11), `build-status`, `passkey-flow`, `review-*`, `image-viewer-shots` grün; `npm run check` 0 Fehler; vitest grün. Bilder und ein Emulations-Video (kein echtes Gerät) in `docs/screenshots/992ddf0d/`.

- Stand 22.12.2026: Review `839B2BBB` angenommen, `main` hineingeholt (PR #103). Offen: Handy-Video vom echten Gerät (hier nicht möglich), Deploy (Lino).

## Nachtrag 05.12.2026 – Konzept Regelwerk

Karte `3C7CD471`, f-74f1adb9, Branch `k8/regelwerk-konzept`. Nur Konzept: `docs/konzept-regelwerk.md`, Prototyp, Bilder und PDF unter `design/regelwerk/` (Neubau: `PW_ROOT=<Checkout mit node_modules> node design/regelwerk/render.mjs`). Kein Produktcode. Stand 22.12.2026: Review `D0511D7D` von Lino angenommen, Konzept nach `main` übernommen (PR #66). Nächstes: Umsetzungsschritte aus Abschnitt 8 mit Variante A; noch nicht gebaut.

## Nachtrag 05.12.2026 – CI-Lärm (Karte `57A7D9C0`, f-cca8c600; Branch `k2/ci-laerm`, kein Deploy)

- Entwurfs-PRs überspringen alle CI-Jobs; `ready_for_review` startet den vollen Lauf (`ci.yml`). Kein `schedule`, keine macOS-Runner vorhanden.

- Rote Läufe in 24 h (29): CI 18 (10 Übersetzungsfehler, davon 5 gepushte Test-zuerst-Stände; 5 `RealtimeProxyTests`; 3 Handbuch/Verträge nicht nachgezogen), E2E 9 (4 `today-count`, 3 `review-variants`, 1 `recurrence-rules`, 1 `sidebar-attention`), Pages 2 (Artefakt, behoben mit `92FA980D`).

- Offen: Flakes laufen unter `C1A4A15C`/`73582398`.

## 22.12.2026: Gemeinsame Gestaltungsgrundlage (f-7e01a5b0, Branch `brain/app-design-foundation`; kein Deploy)

- Neue Farben, Schriften (Geist, Geist Mono, Doto, selbst ausgeliefert) und Grundbausteine wirken in allen Bereichen der PWA. Regeln: [GESTALTUNG.md](GESTALTUNG.md), Bereichsaufträge: [karten.md](konzepte/todolino-gestaltung/karten.md) (in Todolino noch anzulegen).
- Tests: `web/tests/design-tokens.test.ts`, `dot-meter.test.ts` zuerst rot ([Beleg](belege/design-grundlage-rot.txt)), dann grün; E2E `web/e2e/design-foundation.spec.ts`.
- 24.12. Nachbesserung nach Abnahme (PR 339): Grundlage ist durch v2 abgelöst; offene Befunde gegen main geprüft. Behoben: Farbschema nutzt den Katalog-Umschalter (bricht bei wenig Platz um), Kürzel 11 px (Karte 0CD494CB). Hauptkarte E2CFB669 (`orch/todolino-app-design`) mit den Bereichskarten angelegt.
- Offen: Unterkarten je Bereich; Apple-App danach.

## 22.12.2026: PWA-Projekt-Chat zeigt „erledigt“ nur einmal je Karte (Karte `6CE66748`, f-e04943fc, Branch `brain/chat-done-line-6ce66748`; kein Deploy)

- **Stand:** nur der neueste Statuswechsel einer erledigten Karte wird zur Zeile (`web/src/lib/chat.ts`), wie in der Apple-App.
- **Tests:** `web/tests/chat.test.ts` und `web/e2e/project-chat.spec.ts` („one done line“) zuerst rot, dann grün. Bilder: `docs/screenshots/6ce66748-done-line/`.

## 23.12.2026: Holen ohne GitHub-App startet vom hochgeladenen Stand (Karte `C9EAE63B`, f-e75228b2, Branch `brain/pull-without-app-base-c9eae63b`; kein Deploy)

- `pull_server_changes` / `POST .../pull` nennen `startCommits`; `scripts/deploy-pull-apply.py` startet den Branch dort.
- Geprüft: `scripts/test-deploy-pull-apply.sh` rot → grün; `testPullServerChangesNamesTheUploadedCommitAsStartOfTheBranch` rot → grün; `swift test --filter 'DeployTargetTests|AgentManual|MCP'` 306 Tests, 1 Fehler (Handbuchversion), danach `AgentManualTests` grün.

## 22.12.2026: „Holen“ öffnet den Pull Request sofort und setzt nichts Neueres zurück (Karte `E5A5DEC2`, f-be13c562, Branch `brain/deploy-pull-edit-role`; kein Deploy)

- **Ursache PWA:** Bei gemischter Auswahl (Holen und Hochladen) wurde erst nach Freigabe und geglücktem Hochladen geholt. Rückfrage geschlossen oder Upload fehlgeschlagen: kein Pull Request, keine Meldung. Jetzt: Holen läuft immer zuerst, Link sichtbar, Fehler benannt, Hochladen bleibt eigene Rückfrage.
- **Ursache Basis:** Ohne bekannten Upload-Stand in der Anfrage nahm der Server die Spitze von `main`; der PR setzte neuere, nicht hochgeladene Änderungen zurück. Jetzt startet der Branch am zuletzt hochgeladenen Stand (`contracts/deploy.yaml` 1.24.0, Handbuch 1.103.0, [Entscheidung](ENTSCHEIDUNGEN.md)).
- **Tests:** `DeployPullBaseTests` (Rolle Bearbeiten und Basis), `web/e2e/deploy-tab.spec.ts` (gemischte Auswahl), `web/e2e/deploy-targets.spec.ts` (echter SFTP-Server, GitHub-Nachbildung; `scripts/deploy-pwa-e2e.sh`).
- **Offen:** Server-Log des Live-Systems lag nicht vor (ungeprüft). Teil-Uploads vor dieser Änderung sind nicht gekennzeichnet. `pull_server_changes` ohne `baseCommit` nimmt weiter die Spitze. Wirkt erst nach einem Server-Update (bei Lino).

## 20.12.2026: Chat-Mitteilungen je Gespräch gebündelt (`AA4E4FDE`, f-e69cd764, PR #235; kein Deploy)

- `aps.thread-id`: Kartengespräch `task:<Karte>` (Kommentar, @-Erwähnung), Projekt-Chat `chat:<Projekt>`; alles andere weiter im Projektstapel. Keine App-Änderung (die App übernimmt die `thread-id` des Servers), deshalb kein neuer TestFlight-Build; wirkt erst nach einem Server-Deploy.
- Test: `PushTests.testChatNotificationsUseOneThreadIDPerConversation` rot (`7519a60c`), grün (`815feaac`); Push-/Chat-/Projektwahl-Tests 123, 1 übersprungen, 0 Fehler; PR-CI grün, Merge `5a756082`.
- iPhone-Simulator mit den Server-Nutzlasten (`simctl push`): vorher ein Stapel, nachher je Gespräch einer. Nicht auf einem echten Gerät über APNs geprüft.

## 18.12.2026: `GET /v1/me/role-requests` nennt die ID der Anfrage (Karte `7BB1167B`, Branch `k1/rollen-anfrage-id`; kein Deploy)

- **Stand:** `RoleAsk.id` (additiv, `chat.yaml` 1.4.0) = `subjectID` der Mitteilung `TODO_ROLE_REQUEST`; die Apple-App springt damit genau zu dieser Anfrage. PWA unverändert.
- **Tests:** `RoleRequestPushTests.testOpenListCarriesTheSubjectOfTheNotification` zuerst rot (`[]`), dann grün; `RoleRequestPushTests|ChatTests|Contract` 67 Tests grün.

Hier stehen nur die jüngsten Einträge (neueste oben), Ziel: unter 600 Zeilen. Wird die Datei länger, wandern die ältesten Einträge nach `archiv/` und noch geltende offene Punkte in den [Arbeitsplan](ARBEITSPLAN.md).

Ältere Einträge: [01.–14.12.](archiv/STATUS-2026-12.md) · [November](archiv/STATUS-2026-11.md) · [Oktober](archiv/STATUS-2026-10.md). Offene Punkte daraus: [Arbeitsplan](ARBEITSPLAN.md#offene-punkte-aus-dem-status-archiv-stand-20122026).

## 20.12.2026: Abnahme-Nachbesserung „nur lokal“ (`1645237C`, f-83cf5c53)

- **Sprechen:** Satz, Telefonhinweis, Zusammenfassung und Einwilligungstext sprechen von „Nur-lokal-Projekten“ statt „Kunde-A-Projekten“; gilt damit auch für selbst gewählte Projekte.
- **Suche:** „lokal“, „nur lokal“ und das Sperrwort finden Verwaltung → OpenAI-Stimme.
- **Tests:** zuerst rot (`RealtimeProxyTests` 6 Fehlschläge, `web/tests/settingsNav.test.ts` 4), E2E `voice-local-only` prüft Telefon und Suche. Kein Deploy.

## 20.12.2026: Projekte „nur lokal“ fürs Sprechen wählbar (`1645237C`, f-ca1eb4be)

- Verwaltung → OpenAI-Stimme: Projekte nach Namen; Variable `TODO_VOICE_LOCAL_ONLY_PROJECTS` sperrt (jetzt auch im Swarm-Stack); MCP `list_/set_voice_local_only_project` (Scope `admin:write`, Handbuch 1.102.0, `oauth-mcp.yaml` 1.48.0, `voice.yaml` 1.10.0). Kein Deploy.
- Rot vor der Umsetzung: `VoiceBrainReplyTests` (4 Fälle). Grün: volle Suite in Portionen, vitest 1501, E2E `voice-local-only*`, `voice-settings`, `assistant*`, `oauth-consent`. Bilder `docs/screenshots/1645237c/`.
- Offen: die beim Gesprächsstart festgelegte Fragenliste wird bei einer Änderung mitten im Gespräch nicht neu gefiltert; Nachfragen schon.

## 19.12.2026: Gespeicherte Filter um Zuständigkeit, Meilenstein, Frist (`88FBA735`, f-7a560f15)

- REST, `contracts/discovery.yaml` 1.2.0, `oauth-mcp.yaml` 1.47.0, Handbuch 1.101.0, PWA (Überblick und Suche). Kein Deploy.
- Rot vor der Umsetzung: 3 Fehler in `DiscoveryTests`/`MCPDiscoveryToolsTests`, 2 in `web/tests/overviewFilter.test.ts`. Grün: 274 betroffene Swift-Tests (3 übersprungen), `scripts/web-check.sh overview-filter` (vitest 1500, Playwright 18/18). Volle Swift-Suite und MariaDB: CI.
- Offen: Apple-Apps speichern und wenden die drei Angaben noch nicht an.
- Nachforderung der Abnahme (B1, B4, B6): Die Suche leert bei einem fehlgeschlagenen Filter die Treffer und benennt den gelöschten Meilenstein; nach dem Entfernen einer Marke bleibt der Tastaturfokus. Rot vorher je 1 Fehler in `overview-filter`, danach 18/18.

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
- 25.12. (f-194d7984): Umschalter API / Runner (`152C59C9`) gebaut: Server, Vertrag und PWA auf `brain/152c59c9-1225` (Prüfung durch CI), Apple-Teil auf `brain/152c59c9-assistant-route` im Apple-Repo (noch ungetestet, falls dort kein Commit liegt). Farben und Absender im Karten-Chat (`C7042994`) sind nicht Teil davon.
- 26.12. (f-238dbf54): Server und PWA in `main` (#359, #387, #395, #404, #407), Browserlauf 9 von 9 (51962319403). Apple-Teil in PR #197 offen, wartet auf die Mac-CI. Nebenbefund, nicht behoben: Die Apple-App hat eine kleine englische Texttabelle; auf englisch eingestellten Geräten zeigen per `String(localized:)` geladene Texte ihren Schlüssel.
- Für den Bau: Der Server muss je Nachricht den Absenderweg (API, Runner, Brain) und vorab den voraussichtlichen Antwortenden liefern; heute nennt `list_comments` bei Agenten `authorName` „Lino“. Dazu nötig: Agenten melden ihre Art (Brain oder Projekt-Agent), und der Karten-Chat braucht die Meldung, ob der Runner erreichbar ist.
- 26.12. (f-238dbf54): PR #359 ist zusammengeführt. Rest des Mockups in Server und PWA: PR #387; Apple-App (Umschalter samt diesen Teilen): `todo-apple` PR #197. Browser-Beleg gegen den echten Server: `web/e2e/assistant-route.spec.ts` (9 Fälle, Bilder über `e2e.yml`, `specs=assistant-route:chromium`, Spec-Name ohne `.spec.ts`).
- 26.12. (f-238dbf54): PR #387 ist zusammengeführt. PR #395 ergänzt die Browser-Fälle für leer, ladend, Ladefehler, API-Fehler, Verwaltung und 820 px (jetzt 9 Fälle) und behebt, dass nach einer fehlgeschlagenen Frage der Grund am Eingabefeld fehlte.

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

- `POST /v1/voice/conversations` nimmt `callID` (`contracts/voice.yaml` 1.9.0, Migration `AddVoiceConversationCall`); die Stimme kennt den Anrufgrund, außer er nennt Kunde A oder ein lokal-only-Projekt (`docs/entscheidungen.md`).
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

## 14.12.2026: Mitteilungen je Projekt einstellen (Karte `A2D9D40E`, f-f50f6e7e, Wunsch eines Teammitglieds)

- Neu: je Konto und Projekt die Wahl **Alles · Nur was mich betrifft · Stumm · Angepasst** (Tabelle `project_notify_prefs`, `GET /v1/me/project-notifications`, `GET|PUT|DELETE /v1/projects/{id}/notifications`, Vertrag `contracts/project-notify.yaml`, ADR 0053). Unterprojekte erben von der nächsten Wahl nach oben und lassen sich einzeln ändern; ohne Wahl gilt wie bisher die Kontoeinstellung. „Für dich“ und die Karten bleiben bei Stumm vollständig.
- Prüfung beim Einreihen (`PushTriggers.allowed`) und beim Senden (`PushDelivery`, auch für die iPhone-App), beide über `NotifyPolicy.allows`. E-Mail-Ereignismeldungen gibt es nicht, dort nichts geändert.
- Die drei alten Chat-Schalter sind in die Wahl eingegangen (Migration `FoldChatPrefsIntoProjectNotify`: abweichende Zeilen werden „Angepasst“, `chat_prefs` entfällt). `GET/PUT /v1/projects/{id}/chat/prefs` bleibt als Sicht für die Apple-App.
- PWA: Knopf „Mitteilungen: …“ im Projektkopf (Dialog), dieselbe Wahl im Chat-Reiter und in Einstellungen › Darstellung & Mitteilungen › „Mitteilungen je Projekt“ (Baum aller Projekte, Zeile klappt auf). Bilder (390/1280, hell/dunkel): `docs/screenshots/mitteilungen-projekt-a2d9d40e/`.
- Entscheidung: „Alles“ und „Angepasst“ gehen vor dem Kontoschalter der Projektarten, sonst wäre „Nur was mich betrifft“ bei ausgeschalteten Kontozuweisungen wirkungslos; „Stumm“ stummt auch @-Erwähnungen und an die Person gerichtete Fragen. Tagesüberblick, Bestätigungen und Assistent bleiben auf Kontoebene.
- Tests: `ProjectNotifyTests` 10/10 mit zwei Personen und einem Agenten über MCP (zuerst 12 Fehler, `docs/belege/mitteilungen-projekt-rot.md`), verwandte Suiten 393 grün, vitest 1452, svelte-check 0 Fehler, E2E `project-notify` 5/5 und `project-chat` 14/14.
- Nicht möglich: die 7-Tage-Auswertung der Mitteilungen des Teammitglieds (kein Zugriff auf das Live-System, die Outbox wird nach 3 Tagen geleert). „Projekt ruhen lassen“ (`3C50337B`) und Deploy-Meldungen (`70A95700`, `6F74579B`) gibt es auf `main` noch nicht; sie müssen die Wahl beim Einbau beachten (ADR 0053).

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

- Ziel (Lino 12.12.): „mehr und detaillierteren Überblick“ für Lino und ein Teammitglied; Richtung A (parallele Plätze) ist gewählt, dazu Bewegung und besondere Funktionen. **Nur Konzept und Prototyp, kein App-Code.**
- Stand (Konzept-Branch `konzept/pipeline-ablaufdiagramm` bis `bc352b6c` für `main` übernommen, kein PR): `docs/konzepte/pipeline-ablaufdiagramm.md` auf Richtung A umgeschrieben; Prototyp `design/pipeline-ablaufdiagramm/prototyp/index.html` (eine Datei, offline, Sichten Lino/Teammitglied, drei Detailstufen, neun Bewegungen mit Vorführung, Zeitraffer, Karte verfolgen, hell/dunkel, 390 px, reduzierte Bewegung); PDF 6 Seiten; zwei GIFs; Bilder in `bilder/`.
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

## Hinweise zur PWA-Werkzeugkette
- `shadcn-svelte init` ist ohne TTY nicht nutzbar (fragt Preset) und `svelte-kit` 3 erzeugt kein `tsconfig` für die CLI (`$app/tsconfig`). Workaround: `components.json` von Hand, `add` mit temporär vereinfachter `tsconfig.json`; `src/lib/utils.ts` (cn) von Hand. Neue Komponenten ebenso hinzufügen und Importe auf `.../index.js` setzen.
- pnpm nicht installiert; es wird npm verwendet.

- Abhaken, Status und Spalte, Zuständige, Titel und Text, Unteraufgaben, Labels, Kriterien, Termine, Zeitleiste, Kommentare, Reaktionen, Favorit und Mitteilungs-Schalter zeigen ihr Ergebnis sofort. Lehnt der Server ab, springt nur dieser Eintrag zurück.
- Code: `web/src/lib/instant.svelte.ts` (Baustein), `web/src/lib/taskChanges.ts` (Karten), `web/src/lib/pendingCards.ts`. Regeln und bewusst wartende Aktionen: `docs/ENTSCHEIDUNGEN.md`.
- 28.12. (Abnahme „Needs changes“ behoben): verlorene Antwort meldet nicht mehr „nicht gespeichert“ und legt nichts doppelt an; bei 200 % Schrift brechen die Knöpfe um; abgelehnter Projektname verschiebt die Liste nicht. Nachweis: `instant-actions.spec.ts` lokal 14/14, vitest 2816.
- 28.12. (Nachprüfung, N1): Schnelleingabe verliert bei verlorener Antwort Datum und Label nicht mehr still (`quickAddCreate.completeQuickTask`, `instant.Incomplete`; Test „a quick-add line with date, priority and label …“, erst rot).
- 27.12.: Hinweis liegt am unteren Rand. `speed.spec.ts` (Frage „Variante 1“) war schon auf main veraltet, seit „Für dich“ das Neueste zuerst zeigt (229A5A87): prüft jetzt „Variante 12“. Die main-Läufe von `e2e.yml` seit 12:58 UTC, die „success“ melden, haben die Browser-Prüfung übersprungen oder nur einen Spec gefahren.
- Tests: `web/tests/instant.test.ts`, `taskChanges.test.ts`, `instantRule.test.ts`; `web/e2e/instant-actions.spec.ts` (2 s Verzögerung, höchstens 100 ms bis zum Ergebnis, Ablehnung je Aktion). Gemessen am 27.12.2026: vorher 2.000 bis über 6.000 ms, danach höchstens 45 ms (39 Aktionen).
- Meilensteine (Anlegen, Zuordnen, Lösen) wirken seit 27.12. ebenfalls sofort.
- Termin und Priorität tragen keine Version: Nach dem Speichern liest sich deshalb auch die Projektseite hinter dem Kartenfenster neu (`workspace.refreshOpenProject`).
- Offen: Teil B (langsame Anfragen sichtbar machen, Server beschleunigen) und die iPhone-App sind eigene Aufträge.

## 26.12.2026: „Für dich“ neueste zuerst (Karte `229A5A87`, f-48fa4710; Branch `brain/for-you-newest-first-229a5a87`, kein Deploy)

- Server: Feed `needsYou` und `for-me`/MCP `list_for_me` sortieren Fragen, Reviews (Feed: auch Pläne) neueste zuerst (`contracts/feed.yaml` 1.5.0, `assignments.yaml` 1.5.0). PWA: „Meine“ ist eine Liste nach Datum, „Alle“ kennzeichnet blockierende Fragen.
- Nachweis: `FeedTests`, `AssignmentTests`, `AssignmentMCPTests`, `web/tests/assignment.test.ts`, `web/e2e/for-you.spec.ts`.
- Stand 26.12. 23:35 UTC: `FeedTests` 7/7 grün (die übrigen 177 Tests des breiten Laufs waren schon grün), vitest 2694 grün, svelte-check ohne Fehler, `for-you.spec.ts` 4/4 grün mit neuem Server und rot mit altem. Bilder: `docs/belege/for-you-newest-first-229a5a87/` (`before-after-*.png`).
- Bekannt: „Nur an mich“ mischt nach den sekundengenauen Zeiten der API; in derselben Sekunde steht eine Frage vor einem Review.
- Nebenfund: Beim Beenden per SIGTERM schrieb der lokale Debug-Server dreimal ein Absturzabbild (alter und neuer Stand); nicht untersucht.
- Stand 27.12. (f-fba2d0ec): `main` eingearbeitet (Alarm-Kennzeichnung und neue Reihenfolge in „Meine“ und „Alle“). Eigene wartende Pläne fallen nicht mehr durch die Kürzung weg (`cutPlans`, Feed 1.6.0). Lokal grün: `FeedTests`, `Assignment*Tests` (31), vitest 2771, svelte-check, `for-you.spec.ts` 4/4, `assignment.spec.ts` 18/18; `for-you.spec.ts` mit dem Server von `main` rot. Bilder neu aufgenommen.
- E2E gegen das Image von `ec0da6148` (Lauf 52112993718): `for-you` und `assignment` grün; `phone-entry` rot, weil es die neuere Frage noch unten erwartete (Test angepasst, lokal 10/10); `speed` (Scrollen im großen Projekt, 67 statt höchstens 50 ms) rot, die Seite ist von dieser Karte nicht geändert.
- PR #428 gemergt (`c2aa7f62a`), CI auf `main` grün (Lauf 52110581080). E2E auf `main` war schon vorher rot (`timeline.spec.ts`, Lauf 52104603424, nicht aus dieser Karte).
- Offen: Bild an der Karte (lädt das Brain hoch), Deploy bei Lino (erst dann wirksam). PR #424 (Entscheidungsstapel) ersetzt die Web-Ansichten und muss nach diesem Merge `main` neu einarbeiten.

## 24.12.2026: Board abnahmereif, Belege von main (Karte `9E99565E`, f-c71c2de7, PR #321; kein Deploy)

- Abnahme f-c71c2de7: Kopfzeile bei „nur lesen“ nennt nichts Wartendes mehr; leeres Board bietet „Erste Aufgabe anlegen“.
- Behoben: Wort unter der Sprechtaste („Kein Anruf“/„Anruflimit“), Projektname und „⋯“ am schmalen Handy, gekürzter Projektname in der Seitenleiste am Tablet.
- `board-v2` E2E nimmt die Zustände (Laden, Fehler, leer, volle Spalte, nur lesen) an Rechner und Handy, hell und dunkel auf.
- Bilder und Abweichungsliste: `orchestrator/berichte/todolino-board-abnahme-c71c2de7/`. Die Vergleichsbilder mit den Daten des Entwurfs erzeugt `board-draft-pictures.spec.ts` von dort (nicht Teil von main, Lauf über `e2e.yml` von einem kurzlebigen Branch).
- Offen: Linos Ja zu den Punkten „bewusst anders“; Server-Deploy.

## 26.12.2026: Browser-Tests auf `main` wieder grün (Karte `7A066404`, f-3d98c785; Branch `brain/e2e-main-green-7a066404-1226`; kein Deploy, kein TestFlight)

- `card-design` war durch PR #385 schon behoben. Behoben hier: `nav-denksekunde`, `speed` (Produkt), `lists-design`, `card-detail`, `passkey-flow` (Test).
- Lokal gegen das veröffentlichte Backend-Image mit der PWA des Zweigs grün: `nav-denksekunde` 9/9, `speed`, `card-detail`, `lists-design`; vitest 2692/2692.
- Zusammengeführt: PR #397 und #401. Voller E2E-Lauf auf `main` grün: 51945663765 (`b8243b45f`, 214/214), später auch 51961881347 (`f8c9d4e84`, 214/214).
- Spätere volle Läufe mit neueren Änderungen anderer Karten waren teils wieder rot (u. a. 51975645032: `review-undo`, `square-keys`); nicht Teil dieses Auftrags.

## 26.12.2026: Projekt mit Rechner-Vorgeschichte löschen (Karte `E4213909`, f-4de87dd3; Branch `brain/project-delete-e4213909-1226`; kein Deploy, kein Release)

- Projektlöschen entfernt Aufträge, Läufe und Runner-Bindungen des Teilbaums (`Agents/AgentHistory.swift`, auch vom Papierkorb genutzt); offener Auftrag: 409 `project_has_open_agent_job` mit Klartext in der PWA.
- Lokal: `ProjectDeletionAgentHistoryTests` rot (15 Fehler, FK) dann grün, mit `TrashTests`, `PlanningTests`, `AgentBindingRevokeTests` 16/16; vitest 2758/2758; E2E `project-delete-runner` 2/2.
- Nachbesserung nach Abnahme (27.12.): Ein unter „Für dich“ bestätigter Löschantrag nennt bei offenem Auftrag jetzt Grund und Weg (vorher „Der Grund ist nicht bekannt“); Test `projectDeleteConfirm` rot dann grün, E2E 3/3 mit Tablet-Bildern.

## 26.12.2026: Leere Kacheln der Startseite ohne grauen Kasten (Karte `20955E30`, f-a6225a2f; Branch `brain/start-empty-tiles-20955e30-1226`; nur PWA, kein Deploy, kein TestFlight)

- Linos Wahl „Ohne Kasten“ (26.12.): „Für dich“ und „Ablauf“ zeigen leer nur den Satz; Hinweis in „Auslastung“ kürzer („Rechner unter Agenten koppeln.“).
- Code: `EmptyState` hat `plain`; Tests: `web/tests/start-empty-tiles.test.ts`, `web/e2e/dashboard.spec.ts` (Handy: Kachel unter 110 px).
- Kein TestFlight-Build: nur Web. Die Apple-App (`origin/main` `ad926fb`) hat keine Startseite mit diesen Kacheln.
- Nachweis mit Inhalt (27.12., PR #421, nur Testcode): am Handy leer 88 px, mit Inhalt „Für dich“ 232 px und „Ablauf“ 540 px; Browser-Lauf 52053156550 grün, 11 Tests. Offen als Beobachtung: Der Lade-Platzhalter ist 144 px hoch, auf einem leeren Konto wird die Kachel nach dem Laden also 56 px niedriger.

## 26.12.2026: Rechner-Ansicht (Karte `4DB2D02B`, f-2c7639a8; Branch `brain/rechner-ansicht-4db2d02b-1226`; kein Deploy, kein TestFlight)

- Seite „Rechner“ (`/machines`) ersetzt die Pipeline-Übersicht; neue Werkzeuge `report_machines`/`get_machines`, Scope `machines:write`, `report_seats` mit `machine`. Beschreibung und Inventar: `docs/MACHINES.md`.
- Offen: sendendes Skript im Orchestrator (eigener Auftrag); bis dahin zeigt die Seite „unbekannt“.

## 27.12.2026: Geräte in Todolino, Rechenverbund Schritt 2 Teil 2 (Karte `6C6FC1E0`, f-4b9dae76; Branch `brain/devices-linux-6c6fc1e0`, nicht gemergt, kein Deploy)

- Server, Datenbank, acht MCP-Werkzeuge (`devices:write`), Web auf der Seite „Rechner“; Verträge `contracts/devices.yaml` und `device-node.yaml`, Bedienung in [LINUX-GERAETE.md](LINUX-GERAETE.md).
- Tests: `swift test --filter ComputeDeviceTests`, `scripts/web-check.sh devices`, `python3 -B -m unittest discover -s linux-node/tests`.
- Härtung (27.12., f-781edb60): beschränkte MCP-Verbindungen, Code-Eingabe am Gerät, Anhalten mit Bestätigung und 5-Minuten-Grenze, Wertprüfungen; Einzelheiten in `ENTSCHEIDUNGEN.md`.
- Nachweise 27.12. (f-781edb60): VM133 mit dem echten Programm gegen eine Testinstanz (einbinden, anhalten bestätigt, Aufgabe bestanden, entfernen 13 von 13); Swarm in einem Wegwerf-Container auf VM133 mit den Standardwerten von `setup.sh`: Neuinstallation, Änderung mit `settings.sh`, Update vom Stand `sha-c2aa7f6`, Rollback (Images dort als amd64-Debug-Build, nicht das Release-Image).
- Bekannt: Aufträge erreichen kein `localhost` des Geräts; Testläufe mit eigenem lokalem Server laufen in Zeitüberschreitungen.
- Offen: unabhängige Prüfung des Installationspakets vor dem ersten fremden Gerät; wartende Aufträge lassen sich nicht zurücknehmen; Wartezeit und Last im echten Betrieb erst nach dem Deploy messbar; Mac- und App-Teil.
- Nach der Abnahme (27.12., f-781edb60): Aufgaben in der Oberfläche starten, Auslastung und Betriebssystem, Reste beim Entfernen benannt, Geräte oben auf „Rechner“.

## 26.12.2026: Linux-Geräteprogramm, Rechenverbund Schritt 2 Teil 1 (Karte `6C6FC1E0`, f-9a0028fc; Branch `brain/devices-linux-6c6fc1e0`, nicht gemergt, kein Deploy)

- Neu: `linux-node/` (Programm, Installer, Tests), `contracts/device-node.yaml`, [LINUX-GERAETE.md](LINUX-GERAETE.md), ADR 0057, Workflow „Linux device program“. Keine Server- oder Web-Dateien geändert.
- Geprüft: 38 Unit-Tests; Ende-zu-Ende als Root auf zwei Linux-VMs und in GitHub Actions (ein Befehl mit Rückfrage, Volllast, Entfernen mit Nachzählen).
- Offen: Teil 2 (Server-Endpunkte, Oberfläche, MCP), davor die eigene Sicherheitsprüfung; offene Punkte stehen in ADR 0057.

## 27.12.2026: Größte Server-Bremse behoben: „Jetzt“ (Lino-Auftrag L-74e0, f-8c04c3aa; Branch `brain/perf-ranking-1227`; kein Deploy, kein Release)

- `overview/now`: 145 → 49 ms (p50), 100 → 30 Abfragen, unter Last p95 208 → 70 ms; Antwort unverändert. Test
  `OverviewNowQueryCountTests`. Rangliste, Messbefehle, Flame Graphs und Vorschläge: `docs/belege/perf-ranking/README.md`.
- Offen: nur Vorschläge aus dem Bericht (nicht beauftragt).

## 27.12.2026: Zeitleiste zeigt Balken aus dem Verlauf (Karte `7DEEAC43`, f-2601597a, Branch `brain/timeline-bars-7deeac43`; kein Deploy)

- `GET /v1/planning/timeline` und MCP `get_timeline` liefern `workStart`/`workEnd` (`planning-ext.yaml` 1.6.0, Handbuch 1.115.0); PWA: fertig grau mit Haken, läuft gefüllt, geplant als Umriss, zu spät rot umrandet, Legende.
- Geprüft: `TimelineTests`, `MCPPlanningToolsTests`, vitest, `scripts/web-check.sh timeline` (13 Tests, Bilder hell/dunkel).
- Nachbesserung nach der Abnahme (Branch `brain/timeline-bars-7deeac43`): Meilensteine und Wochenlinien auf der Handy-Achse, geplante Karten nie gefüllt, bei vielen Zeilen Legende oben; Browsertest jetzt 14 Fälle mit vollem Projekt.
- Offen: Die SwiftUI-App hat die Zeitleiste noch nicht; Versionen als Meilensteine legt niemand automatisch an.

## 25.12.2026: Zeitleiste lesen in der PWA (Karte `3FA84340`, f-280a3157, PR #354, Branch `brain/3fa84340-1225`; kein Deploy, kein TestFlight)

- Neuer Bereich „Zeitleiste“ (`/timeline`): Desktop-Diagramm, Handy-Liste auf einer Zeitachse, Detail mit −/+ je Tag für Beginn und Fälligkeit; Daten aus Schritt 7, keine Backend-Änderung.
- Code: `web/src/lib/timeline.ts`, `web/src/lib/components/timeline/`; Tests: `web/tests/timeline.test.ts`, `web/e2e/timeline.spec.ts` (läuft in Actions, `e2e.yml` mit `web=branch`).
- Offen (spätere Schritte): Ziehen, Verbinden, Tastatur, Rückgängig, Nachfolger mitschieben, gespeicherte Ansichten; Einzelheiten in `docs/ENTSCHEIDUNGEN.md`. Die SwiftUI-App bekommt die Zeitleiste nach der PWA.

## 24.12.2026: Profilbild statt Kürzel (Karte `B03E21B4`, f-8076294d; Branch `brain/profile-picture-b03e21b4`, kein Deploy)

- Server, PWA und MCP (Handbuch 1.107.0); API-Vertrag für die iPhone-App in `docs/PROFILBILD-API.md`.
- Nachweis: `ProfilePictureTests`, `web/tests/avatarCrop.test.ts`, `web/e2e/profile-picture.spec.ts` (CI).
- Offen: grüne CI, Abnahme der Bilder, Aufnahme ins nächste Release; Deploy bei Lino.

## 25.12.2026: Papierkorb für Karten (Karte `837D3736`, f-92e0f662; Branch `brain/card-trash-837d3736-1225`, kein Deploy)

- Server, PWA-Seite „Papierkorb“, MCP `list_trash`/`restore_task` ([ADR 0054](adr/0054-papierkorb-fuer-karten.md)). Tests: `Tests/TodoKitTests/TrashTests.swift`, `web/tests/trash.test.ts`, `web/e2e/trash.spec.ts`.
- Offen: Papierkorb in der Apple-App.

## 25.12.2026: Mehr sehen ab „Lesen“ (Karte `837D3736`, f-28a92c53; Branch `brain/visibility-837d3736-1226`, kein Deploy)

- Läufe, Pipeline, „Wer hat Zugriff“ ab „Lesen“; Rückfragen und Reviews aus Läufen nach Projektrolle; Deploy-Ziel für Verbindungen ([ADR 0055](adr/0055-sichtbarkeit-ab-lesen.md), Handbuch 1.110.0).
- Nach der Abnahme (26.12.2026): Antwortmöglichkeiten von Läufen verdeckt, unabhängig gegengelesen, Ladefehler an Karte und im Teilen-Fenster sichtbar, ohne passende Rolle Text statt Knöpfe. Migration `MaskRunnerTextsOnCards` bereinigt ältere Karten beim nächsten Start.
- Tests: `VisibilityOpeningsTests`, `DeployTargetTests`, `web/e2e/visibility.spec.ts` (CI, mit Bildern; Rollen Lesen, Kommentieren, Bearbeiten und die Zustände leer, ladend, Fehler).
- Offen: Rückfragen und Reviews ohne benannte Person zählen auch bei Lesenden unter „Für dich“ (älteres Verhalten).
- Offen: Die Apple-App blendet das Übergeben von Fragen und Reviews aus Läufen noch aus und zeigt „Wer hat Zugriff“ nicht ab „Lesen“ (nicht geprüft, dort nichts geändert).

## 26.12.2026: Unterer Schalter „Kanban · Liste“ entfernt (Karte `7A066404`, f-5c4244c5; Branch `brain/overview-lower-switch-7a066404`; nur PWA, kein Deploy, kein TestFlight)

- Überblick im Projekt zeigt immer die Spalten; die Listen-Ansicht samt Filtern und Sortierung ist aus `CommandCenter.svelte` entfernt (`docs/ENTSCHEIDUNGEN.md`, 26.12.). Server, REST und MCP unverändert.
- Geprüft: neuer Browser-Test in `overview-tabs.spec.ts` rot am alten Stand, grün danach; `overview-filter` und `overview-pages` grün, svelte-check 0 Fehler, vitest 2761 grün.
- Am Mac rot, am alten Stand genauso (2 px Überstand bei 390 px): letzter Test in `overview-tabs`, Handy-Prüfung in `passkey-flow`. Maßgeblich ist die Linux-CI.
- Offen: die iPhone-App wurde nicht geändert.

## 25.12.2026: Alte Reiter durch den Schieber ersetzt (Karte `7A066404`, f-ba27e8f0; Branch `brain/overview-tabs-7a066404-1225` auf PR #356, nur PWA, kein Deploy, kein TestFlight)

- Überblick (vier Reiter, „Agent-Briefing“, „Kanban/Liste“), Reiter der Karte und Abschnitte unter „Aufgaben“ sind `ui/segmented`; `ui/tabs` entfernt; doppelte Zahlen weg.
- Nachweis: `web/tests/segmented-thumb.test.ts`, `web/e2e/overview-tabs.spec.ts`.
- Offen: Linos Antwort, ob „Kanban/Liste“ neben „Board · Liste“ bleiben soll; iPhone-App ist eine eigene Karte.
- Stand 26.12.: `main` mit #356 eingeholt. Abnahme-Befunde behoben: Zahl im Reiter „Reviews“ nur einmal, seitliches Überlaufen am Handy durch den gleitenden Schieber-Knopf (`overflow-x-clip`), Zähler-Kontrast. macOS-Katalogbilder sind veraltet. Merge von PR #366 nach grüner CI samt Browser-Lauf (`e2e.yml`, `web=branch`).

## 25.12.2026: Politur der übrigen Seiten (Karte `3B035C44`, f-4349bb37; PR #368 in `main` als `5d55791a`, kein Deploy)

- Orange nur noch auf der Sprechtaste, Kästchen/Auswahl/Schalter aus dem Katalog, „Labels“, Platzhalter statt Ladesätze,
  flache Kästen als Module. Geprüft: vitest, svelte-check, `tests/polish-rest.test.ts`; Bilder über `e2e/polish-pages.spec.ts` (nur auf Abruf, nicht im vollen E2E-Lauf:
  `e2e.yml` mit `specs=polish-pages:chromium`). Nach der Abnahme (26.12.): ein Fehlerbaustein für alle Ladefehler, Suche mit Platzhalter und Meldung am Ort, Übersicht
  ohne Markdown-Zeichen, Kalender ohne falsche Null. Der offene Punkt „Leerzustand beim Laden“ (Teams, Brain, Kosten, Pipeline)
  ist erledigt: alle vier zeigen beim ersten Laden Platzhalter; bei späteren Besuchen steht die gemerkte letzte Antwort.
- Nachprüfung (26.12.): „Berechtigungen & Zugriff“ unter „Teams & Freigaben“ sagt jetzt erst etwas, wenn alles geladen ist (vorher „Keine verbunden“
  beim Laden und bei Fehlern). Alle Ladefehler der PWA nutzen denselben Baustein, die allgemeine Meldung darüber entfällt, der Kalender zeigt beim
  ersten Laden einen Platzhalter. Offen: Projektlisten-Titel in Geist gehört zum Board (`9E99565E`).

## 26.12.2026: Drei Teststufen (Karte `DCDF05FC`, f-92414061, Branch `brain/test-levels-dcdf05fc`; kein Deploy)

- In `main`: PR #390 (`5b62414b7`, voller PR-Lauf 51921462971, 48 min mit Warteschlange) und PR #394 (`dc4d04966`, Browser-Testreihe folgt dem Image).
- Gemessen: Doku PR #391 (Lauf 51926741424, 3 min mit Warteschlange); klein Probe-PR #392, nicht zusammengeführt (Lauf 51926749973: Backend-Klasse 263 s, Browser-Spec 99 s, PWA 74 s; mit Warteschlange 29 min). Im ersten Versuch hing der Checkout auf GitHub 908 s.
- Stufenauswahl `scripts/test_level.py` (Tests `scripts/test-test-level.py`), Sammel-Job `test-scope (…)`, `nightly.yml`, `:edge`/`:latest` nur aus vollem Lauf. Begründung: `docs/ENTSCHEIDUNGEN.md`.
- Nachtlauf von Hand 51935447696 (mit #394): voller CI-Lauf 51935508739 grün, 56 min mit Warteschlange. Tags belegt: `7609f2f57` nur `sha-` (Lauf 51927232550), voller Stand `13d82757b` `:edge`, `:latest`, `sha-` (Lauf 51941065854).
- Sporadisch rot im vollen Lauf (je ein späterer Lauf grün): `deploy-folders.spec.ts` (`page.reload` über 60 s, Lauf 51929405448) und der Job „Project site“ (Firefox lädt `assets/icon.svg` nicht, Lauf 51938337685). Ein roter voller Lauf hält `:edge`/`:latest` an.
- Bei vielen Merges verdrängt ein neuer Image-Lauf den wartenden; dann zieht erst der Nachtlauf `:edge` nach.
- Offen: `docs/BETRIEB.md` und `deploy/swarm/config-help.tsv` sagen noch „edge folgt jedem Build von main“; jetzt nur volle Stände (Änderung dort gleicht den Zweig `deploy` ab, deshalb nicht mitgemacht).

## 26.12.2026: Voller CI-Lauf kürzer (Karte `DCDF05FC`, f-179f8d12; PR #412 in `main`, `2775c70c6`; kein Release, kein Deploy)

- Gemessen: vorher Median 74 Job-Minuten aus 30 vollen Läufen (Lauf 51994424426 mit gleichem Teststand: 76, längster Job 11,4 min); nachher Lauf 52000715292: 47 Job-Minuten, längster Job 7,6 min.
- Gleicher Bestand: 1947 Backend-Tests (1902 grün, 45 übersprungen wie vorher, Namen und Ergebnisse identisch), 31 Browser-Tests im Backend-E2E-Job.
- Ziel „halbe Rechenzeit“ (37 min) nicht erreicht. Größte Reste: Browser-Specs im Backend-E2E (5,2 min) und auf der Deploy-Seite (4 min), Bauen 5,5 min, zwei Testteile 12 min.
- „Deploy folders“ fiel im Lauf einmal mit `page.reload` über 60 s um (bekannt sporadisch), Wiederholung grün.
- `scripts/ci-test-times.txt` hält die Sekunden je Testklasse; bei schiefen Teilen neu aus den Job-Logs erzeugen.

## 24.12.2026: Deploy-Vergleich nach Ordnern (Karte `95F4A4B2`, f-f0875139; Branch `brain/deploy-folders-95f4a4b2`, kein Deploy)

- Ordnerzeilen mit Schieber in der Deploy-Ansicht; Server: Durchgänge ab 500 Dateien, leere Ordner werden entfernt (Vertrag `contracts/deploy.yaml` 1.26.0).
- Nachweis: `DeployUploadTests` (>500 Dateien löschen und zurück, Abbruch zwischen Durchgängen), `web/tests/deploy-folders.test.ts`, CI-Job „Deploy folders“ (`scripts/deploy-folders-e2e.sh`, echter SFTP-Server, Bilder neben dem Entwurf).
- Nachbesserung nach Abnahme (Branch `brain/deploy-folders-fix-95f4a4b2`): kein Regler bei gemischtem Ordner, keine wirkungslosen Tasten, Startzustand und Handyzeilen wie im Entwurf, FTPS-Test `testFTPSRemovesOnlyEmptyFolders` (`scripts/test-deploy-servers.sh`).
- Offen: Aufnahme ins nächste Release; Server-Deploy bei Lino.

## 25.12.2026: Kachel „Auslastung“ mit Platzhalter (Karte `673E095E`, f-669502b9, Branch `brain/load-tile-placeholder-673e095e-1225`; nur PWA, kein Deploy, kein TestFlight)

- `DashboardView.svelte` und `SystemStatusBar.svelte`; Tests `web/tests/load-tile-placeholder.test.ts` (rot auf altem Code, dann grün) und in `web/e2e/dashboard.spec.ts` (Höhe beim Laden = geladen, ±2 px, breit/Handy, hell/dunkel). Entscheidung siehe `ENTSCHEIDUNGEN.md` vom 25.12.

## 25.12.2026: HIG-Blocker und hohe Punkte (Karte `17A4E197`, f-75d3aafc; PR #356 und todo-apple #190, kein Deploy, kein TestFlight)

- Umgesetzt: Titel im Graph am Tablet; gestapelte Umschalter, Karten-Kopf, Kartentitel und Profil bei 200 % Schrift; kein Ersatzwert und kein Leer-Text beim Laden/Fehler (Karte, Teams, Pipeline); Kosten mit nächstem Schritt. iPhone (#190, Entwurf): harte Unterkante unter der Sprechtaste.
- Nach der Abnahme nachgebessert: Umschalter wachsen mit der Schrift, Aufgaben-Reiter brechen um, weitere Ansichten passen bei 200 %, Ladefehler nur einmal gemeldet, Platzhalter beim Laden der Karte, Pipeline ohne Leer-Text beim Laden.
- Geprüft: svelte-check 0 Fehler, vitest 2587/2587. `web/e2e/hig-blockers.spec.ts` (15 Ansichten bei 200 %) mit `costs`, `card-open-requests`, `list-polish` grün (Lauf 51787214365, Bilder hell und dunkel). Der Zeittest `attentionProjects.test.ts` fiel zweimal einmalig um und lief einzeln grün.
- iPhone: #190 bleibt Entwurf; die UI-Läufe haben Fehler, die schon vor der Änderung da waren. `BarReadabilityUITests` belegt nur die Erreichbarkeit, die harte Unterkante zeigen die Vorher/Nachher-Bilder.
- Offen: Prüfung am echten Handy; #190 und TestFlight; Frage zu echtem Kontolöschen (heute nur Sperren und Anonymisieren).

## 25.12.2026: Punkte-Anzeige baut sich nicht mehr bei jeder Aktualisierung auf (Karte `7BFF59C3`, f-b98a6367, Branch `brain/dot-replay-7bff59c3-1225`; nur PWA, kein Deploy, kein TestFlight)

- Überblick und Deploy: Aufbau nur beim ersten Anzeigen und beim Zeitraumwechsel; Regel in `docs/entscheidungen.md`. `dial` und `DotMeter` haben keine Aufbau-Animation.
- Nachweis: `web/tests/dot-display-replay.test.ts` (gegen den alten Stand 4/4 rot), Browsertest in `web/e2e/dashboard.spec.ts`.

## 26.12.2026: Sicherheitsalarme als Alarm und zeitkritisch (Karte `6B3F41C9`, f-9f44d66b; Branch `brain/critical-alerts-6b3f41c9`, PR #372; kein Deploy)

- Gebaut: `ask_question` mit `alarm` (REST, MCP, Handbuch 1.112.0), Kennzeichen „Sicherheitsalarm“ in der PWA (Liste, Karte, Karten-Chat, „Jetzt“) und in der App, Push mit `interruption-level: time-sensitive` nur aus eigener Verbindung. Kritische Meldungen (Schalter, Gerätefeld, Apple-Anleitung) sind entfernt.
- Folgeschritt nach Server-Update: `"alarm": True` in `tools/intrusion_watch.py` (orchestrator, Karte `39CAE039`).

## 25.12.2026: „Jetzt“ – Plätze im Raster, freie Zahl oben (Karte `811C8548`, f-2eae9940, Branch `brain/jetzt-grid-811c8548-1225`; nur PWA, kein Deploy, kein TestFlight)

- Gebaut nach Review 945B318B; Einzelheiten in `PWA-JETZT.md`. Prüfungen: svelte-check, vitest 2599, `now-seats-layout.test.ts` erst rot; Browser-Tests grün bei GitHub (Lauf 51804968250 auf c954db12: alle Dateien außer dem neuen Test; 51812930813 auf 556298eb: `now-seats` grün mit Bildern, an der Karte). Nachforderung f-9f02b51c (26.12.): Frei-Zeile auch am Handy direkt unter „Jetzt“ und ohne Sofort-Platz (Test erst rot, fd41cc064; grün, 31cf8b719); vitest 2694 und die Browser-Tests der Plätze lokal grün. PR #367 ist zusammengeführt (1ddff92c). Nachtrag (PR #399): „Übersicht“ und „Pipeline“ zählen ebenfalls ohne den Sofort-Platz.

## 24.12.2026: Karten-Detail, Frage zuerst (Karte `0E2FB95E`, f-be3cdcf8, PR #329; nur PWA, kein Deploy, kein TestFlight)

- Nachbesserung nach der Abnahme (zweiter PR): In der Frage-Ansicht bleibt die beantwortete Frage an ihrem Platz unter dem Titel (Test lokal erst rot, 482 px Sprung); `card-detail-latency.spec.ts` sucht offene Fragen am neuen Ort.
- Offene Frage unter dem Titel mit gelbem Rahmen, „Niedrig“ grau. Entscheidung in `ENTSCHEIDUNGEN.md`.
- Prüfungen: `priorityTag.test.ts` erst rot, dann grün; Vitest 2524/2524; neues `e2e/card-question-first.spec.ts` (5/5), `card-detail`, `card-window-acceptance`, `for-you` grün (Lauf 51521966913). `card-question-first.test.ts` rot gegen den Quellstand von `main`; der Browser-Spec lief lokal nicht rot (Warteschlange).

## 25.12.2026: Deploy-Nacharbeiten (Karte `D091535A`, f-d39b52e5; Branch `brain/deploy-followups-d091535a-1225`, kein Deploy, kein TestFlight)

- Lesende sehen im Deploy-Reiter den gesperrten Knopf „Deploy starten“ mit Begründung und wem das Projekt gehört (gleiche Regel wie 5FB995A1; bei Konflikt mit PR #362 den gesperrten Knopf behalten, den Satz von dort übernehmen).
- `test_deploy_target` verlangt `projects:write`. Die wirkungslose Einstellung „Interne Deploy-Ziele“ ist entfernt. Verträge: `deploy.yaml` 1.28.0, `oauth-mcp.yaml` 1.51.0, Handbuch 1.111.0.
- Stand 26.12.: PR 361 zusammengeführt (`1bb29e8a`), alle 13 CI-Jobs von `aadc7dc9` grün.
- Belege: Wegwerf-Lauf 51895212371 (Test-Swarm, MariaDB) mit Neuinstallation, Lesende-Ablauf im Browser, Update mit altem Wert in Umgebung und Datenbank und Rollback; MariaDB-Tests der Deploy-Ziele 164/0 (Lauf 51813737792). Rot-Nachweis: ein Agent nur mit Leserecht durfte auf dem alten Backend (`33f97b17`) das Ziel testen.
- Betreiberweg belegt (Lauf 51901422136, Test-Swarm): Neuinstallation mit `setup.sh` (Standardwerte, 3 Replikate, Port 38080, nur die Pflichtangaben), Update vom alten Stand `sha-714e235` mit Altwert und Rollback mit `update.sh`; danach jeweils `/health/ready` ok.
- Kein TestFlight: keine Änderung an der Apple-App. Offen: Server-Deploy (Lino).

## 25.12.2026: Agenten starten als Projektrecht (Karte `4F2C1AE5`, f-5da07781; Branch `brain/agent-start-right-4f2c1ae5-1225`, kein Deploy)

- Eigentümer legt unter „Teilen“ fest, wer Agenten starten darf: nur Eigentümer (Standard), ab Verwalten, ab Bearbeiten. REST `PUT /v1/projects/{id}/agent-start`, MCP `set_agent_start_right`.
- Ohne Recht ist der Startknopf gesperrt und nennt, wer es ändern kann; REST und MCP lehnen mit demselben Satz ab.
- Recht gilt nur für eigene Läufe. Neue Spalte `sharing_projects.agent_start` (leer = nur Eigentümer).
- Tests: `AgentStartRightTests`, `web/tests/agentStart.test.ts`, `web/e2e/agent-start-right.spec.ts` (zwei Personen, MariaDB, eigener CI-Job mit Bildern).
- Offen: Apple-Apps kennen die Einstellung noch nicht.

## 24.12.2026: Zugriffsgrenzen (Karte `DD631E39`, Branch `brain/f-d95cca2f-hardening`, PR 348)

- Lauf-Token, `request_connection` und Einladungen: Regeln in ENTSCHEIDUNGEN. Bilder der Einladungsbestätigung: `web/e2e/invite-confirmation.spec.ts` (CI-Artefakt).
- Tests: CI des PR.
- 25.12.: Variante „warn“ gebaut (Warnung auf der Bestätigungskarte, Bilder `warning-*` im selben Spec).
- Offen: Server-Deploy (Lino).

## 25.12.2026: Klartext statt „Forbidden“ (Karte `5FB995A1`, f-298db39d; Branch `brain/plain-denials-5fb995a1-1225`; kein Deploy, kein TestFlight)

- Jede Ablehnung nennt, was fehlt und wer es ändern kann: Server (`Sharing/Denial.swift`, additives `sentence`, MCP) und PWA (Baustein `lock-note` an den Sperren aus Konzept 4.1–4.9). Keine neuen Rechte.
- Belege: `Tests/TodoKitTests/DenialSentenceTests.swift`, `MCPSharingToolsTests`, `web/tests/lock-sentences.test.ts`, `web/e2e/denial-sentences.spec.ts`.
- Nachbesserung (Abnahme): Reviews und Rückfragen sind vor dem Klick gesperrt (auch Agentenläufe, „Für dich“, Startseite); nach einer Ablehnung zeigen Pipeline, Kalender und automatischer Start den Satz des Servers; in Liste und „Weitergeben“ steht der Grund sichtbar da. Belege zusätzlich `web/tests/denial-locks.test.ts`.
- Verlauf, Suche und Kalender filtern nach Freigaben; geprüft durch die vorhandenen Tests `testListActivityIsGrantFilteredAndPaged`, `testTeamGrantsDriveSearchVisibility`, `testSharedAndTeamRightsGovernPlanningViewsAndWrites`.
- Mit `837D3736` und `4F2C1AE5` zusammengeführt (26.12.): Läufe folgen wieder der Projektrolle, das Startrecht nennt `AgentStartRight.swift`; je Stelle bleibt ein Satz. Ablauf auf MariaDB mit dem Server des Zweigs 9/9 (CI-Lauf 51895106059, befristeter Job danach entfernt), `visibility`, `assignment`, `for-you`, `overview-pages` grün (Lauf 51896083953).
- Zweite Abnahme (26.12.): Am Review nennt der Satz das Entscheiden; am Deploy gilt die gesperrte Taste von `main` (D091535A). `main` erneut übernommen, Ablauf auf MariaDB erneut grün (CI-Lauf 51901937742).
- Offen: Apple-App (kommt mit der neuen App-Oberfläche), „Zugriff anfragen“ (Karte 030F01C6).

## 23.12.2026: Deploy-Vergleich mit Schieber statt Auswahlfeld (Karte `767067B2`, f-1ba1c138; Branch `brain/deploy-slider-767067b2`, kein Deploy)

- Je Datei ein Schieber mit Punktzeichen (`ui/segmented` + `ui/dot-glyph`), Belegung in `web/src/lib/deploy.ts` (`actionSlots`); alle bisherigen Aktionen und Rechte bleiben.
- Nachbesserung (24.12.): Stand je Zeile wie in der Vorlage als Wort über dem Dateinamen; Beschreibung am Zeichen ab 640 px einzeilig.
- Prüfungen: `web/tests/deploy-action-slots.test.ts`, `web/e2e/deploy-tab.spec.ts`, `component-catalog.spec.ts`, `deploy-targets.spec.ts` (echte Testserver).

## 24.12.2026: E2E auf main wieder grün (Karte `A8B7C98A`, f-693b826d, Branch `brain/e2e-main-green-a8b7c98a`; nur Tests, kein Deploy)

- Ursachen (alle seit `2ECC9F8C`, letzter Stand vom Gerät): `seats` sah in Firefox/WebKit den alten Stand mit Hinweis statt der Fehlerseite; `passkey-flow` 390 px las „angemeldet“ aus dem alten Bildschirm; `notice-stability` wartete auf eine Labels-Antwort, die schon durch war. Dazu in `passkey-flow` eine beim Schließen offene Route.
- Nachgezogen nach Merges desselben Tages: Deploy-Schritt hinter den Specs öffnet Deploy über den Ansichtsschalter, `build-status` erwartet die Token-Klasse, `mobile-wide-card` öffnet die Ordner, `app-icons` wartet in WebKit auf das Laden statt auf `decode()`.
- PRs #343, #347, #349, #350; Produktcode unverändert.
- Nachweis: E2E auf main grün, Läufe 51669018594 (`9127e662`, automatisch, 203 Läufe und Deploy-Schritt) und 51673565576 (`6bb01327`, voll, von Hand gestartet).
- Offen: `deploy-tab.spec.ts:161` (390 px zu breit) trat vor `9127e662` gelegentlich auf; seither 10 von 10 grün, Ursache nicht belegt.

## 24.12.2026: Rest „Ohne Ladezeiten“ (Karte `2ECC9F8C`, f-3aa7281c, Branch `brain/pwa-instant-rest-2ecc9f8c`; nur PWA, kein Deploy, kein TestFlight)

- Fragenfenster bleibt nach der Bestätigung ruhig; abgelehnte Antwort wird auch bei geschlossenem Fenster mit Frage und Antwort gemeldet.
- Übersicht ohne Sprung (keine Ausnahme mehr in `web/e2e/speed.spec.ts`); Hauptseiten werden nach dem Start einmal vorgeladen.
- Prüfungen: `e2e/answer-in-flight.spec.ts`, `e2e/speed.spec.ts`, `tests/pagePreload.test.ts`, `tests/etappe3.test.ts`.

## 24.12.2026: Zweite Nachbesserung „Ohne Ladezeiten“ (Karte `2ECC9F8C`, Branch `brain/pwa-instant-counter-2ecc9f8c`; kein Deploy)

- „Für dich“-Zähler zieht eine Antwort nur noch einmal ab (Annehmen und Wechseln, Antworten nach Neuladen).
- „Jetzt“ liest die angezeigten wartenden Karten vor; das Fenster zeigt sofort die Frage, nach der Antwort sofort „Deine Antwort“.
- Eine abgelehnte Antwort nennt Antwort und Frage.
- Prüfungen: `web/tests/attentionProjects.test.ts` (vorher rot), `web/e2e/answer-in-flight.spec.ts`.

## 23.12.2026: Nachbesserung „Ohne Ladezeiten“ nach der Abnahme (Karte `2ECC9F8C`, Branch `brain/pwa-instant-fix-2ecc9f8c`; kein Deploy)

- Beantwortetes ist schon beim Abschicken überall weg; der Zähler springt nach einem Neuladen nicht zurück.
- Erste Aufrufe werden mit leerem Speicher gemessen (`web/e2e/speed.spec.ts`), Ablauf in `web/e2e/answer-in-flight.spec.ts`.
- Messung auf `f5d080e7` (Lauf 51450732615): Besuchtes 13–62 ms bei 2 s, Sprünge 0, längstes Einzelbild beim Scrollen 200 ms; nie besuchte Reiter warten weiter die Serverzeit.
- Volle E2E-Liste auf dem Zweig: rot nur `voice-local-only`, `phone-call` und `assistant` (Handy „Zurück“); die ersten zwei sind auf `main` (`1506126`, Lauf 51440096535) genauso rot.

## 24.12.2026: Startseite bei 320 px und 200 % Schrift nachgeprüft (Karte `84C424C7`, f-cfc803c7; kein Deploy)

- Kein neuer Code: Der Fehler ist seit `1f422560` (PR #304) auf main behoben; die roten Läufe der Karte lagen davor. Ursache war die Karte mit der Verteilung „Offen / In Arbeit / Überfällig“ (`min-w-44`, Seite 440 px breit).
- Geprüft: `assistant.spec.ts` in Linux-Chromium mit zurückgenommenem Fix rot, mit Stand `0bcbfae8` 21/21 grün; E2E-Lauf 51465525418 auf main (`787466e7`): `assistant` 21/21 grün.
- Offen (Nebenfunde): derselbe E2E-Lauf ist insgesamt rot (`seats` in Firefox und WebKit, `now-seats` in Chromium). Bei 200 % Schrift ist die untere Handy-Leiste sehr eng („Übersicht/Für dich/Aufgaben“, „nichts fällig“ unter der Sprechtaste).

## 23.12.2026: Jeder Platz hat im Agenten-Büro eine Figur (Karte `7BBD6482`, f-7ce16daa, PR #310; kein Deploy)

- Server nimmt bis zu 500 Plätze (vorher 24), Nutzlast auf MariaDB `MEDIUMTEXT`, `verdict.waitingSince` wird zu `since`
  (`contracts/seats.yaml` 1.9.0, Handbuch 1.106.0). Orchestrator auf main (`e0bd69ca`): meldet alle Plätze, „Gerade“ in
  Alltagssprache; solange der Server alt ist, kürzt er nach Ablehnung auf 24.
- Prüfungen: `SeatsTests.testEverySeatBeyond24IsStored`, `SeatsSituationTests.testWaitingVerdictKeepsWhenTheWaitBegan`,
  `web/e2e/now-seats.spec.ts` (mehr als 24 Plätze).
- Offen: Server-Deploy (Lino). Erst danach zeigt die installierte Mac-App alle Figuren.

## 24.12.2026: Am Handy keine Leiste oben (Karte `EFFE3B3A`, f-ec250545; Branch `brain/v2-lists-rework-effe3b3a`; kein Deploy)

- Die obere Zeile (Logo, Assistent, „+“, Konto) ist am Handy entfernt. Assistent, „+“ und Konto stehen in der unteren Leiste neben der Sprechtaste (`PhoneDock.svelte`).
- Berichtigung: Der Stand von PR #315 meldete alle drei Anmerkungen als erledigt. Das war falsch, die obere Zeile stand noch (Abnahme: Block).
- Schon vorher in main: eckiger Umschalter Liste/Kalender (#290/#305) und vier Bereiche mit Suche in der unteren Leiste (#290/#304).
- Auf der Suchseite ist die Lupe jetzt sichtbar als gewählt markiert.
- Prüfungen: `web/e2e/lists-design.spec.ts` (320, 360, 390 px: keine Kopfzeile, Tasten mindestens 44 px, nichts überlappt, Reiter ungekürzt, Umschalter eckig, Lupe markiert).

## 24.12.2026: Letzte Pillen eckig (Karte `BAF8C338`, f-4bffebf2, PR #317; kein Deploy)

- Filter der Review-Liste und der Pipeline, Stau-Knopf und gemeinsames Auswahlfeld haben die Ecken der Tasten; Eingabefelder unverändert.
- Regeltest liest jedes `<Button>` ganz (`web/tests/catalog-rules.test.ts`), neu `web/e2e/square-keys.spec.ts`; `project-head` „states“ läuft wieder im Bildermodus.
- E2E auf GitHub (Lauf 51468273607) grün: square-keys, reviews-bulk, pipeline-overview, pipeline-layout, project-head, project-chat, assistant.
- Bilder mit Prüfhinweis: `docs/screenshots/square-keys/`.
- Abnahme-Nachbesserung (PR #327): Der gewählte Review-Filter ist ausgefüllt (vorher `secondary` = `outline`, nicht unterscheidbar); E2E-Lauf 51510090166 grün (square-keys, reviews-bulk). Prüfhinweise unter Chat- und Kartenbildern passen zum Bild, die vier `question-*.png` sind entfernt.
- Nebenfund, nicht geändert (kein Knopf): Das Statusschild (`ui/status`, „Rückfrage“, „Review“) hat `rounded-lg` und sieht wie eine Pille aus, obwohl der Eintrag vom 23.12. für Statusschilder `rounded-tag` nennt.

## 23.12.2026: Pillen eckig (Karte `BAF8C338`, f-821bb849; Branch `brain/square-pill-baf8c338`, kein Deploy)

- Marken, Zahlen und Schilder nehmen überall `rounded-tag`; Regeltest in `web/tests/catalog-rules.test.ts`. Bilder des Projektkopfs, Chats und Assistenten und die Katalogbilder neu erzeugt.
- Zeilen der Seitenleiste nehmen den Tastenradius. Geprüft: vitest; E2E auf VM132 (Projekt-Chat, Navigation, Seitenleiste, Review-Varianten, Katalog grün).
- Offen: Die Handy-Leiste (`PhoneDock`) bleibt rund wie im iOS-Entwurf. `project-head` („states“) und `assistant` („phone: … full-screen column“) sind auch ohne diese Änderung rot; E2E auf `main` (84fbdda1) rot in `passkey-flow` und `sidebar-floating`.

## 23.12.2026: Anmelden, Einrichtung, Hilfe und Deploy-Seite im neuen Design (`C6A0549B`, `1115D023`, f-48e16229, PR #286 und #266; kein Deploy)

- Anmelden, Einrichtung, Wiederherstellung, Zustimmung, E-Mail-Bestätigung und GitHub-Rückkehr stehen im Gerät-Rahmen (`app/AuthShell.svelte`, Meldungen in `app/AuthNote.svelte`); Hilfe mit nummerierten Schritten und Tastenkappen.
- Deploy-Seite nutzt nur Katalog-Bausteine mit Punkte-Display; nach dem Maßstab der Board-Politur ohne Orange (nur die Sprechtaste bleibt orange).
- Prüfungen: `web/e2e/sign-in-help-design.spec.ts`, `web/e2e/deploy-tab.spec.ts`, `web/tests/catalog-rules.test.ts`. CI-Jobs „Sign-in and help pages“ und „Deploy page“ legen die Bilder nur bei rotem Lauf als Artefakte ab (3 Tage).
- Offen: Linos Blick auf die Bilder. Die Zustimmung beim Verbinden von Claude Code ist weiter die Server-Seite `Sources/TodoKit/OAuth/ConsentPage.swift` (altes Design). `RecoveryIssue.svelte` und `WaitingDeploys.svelte` folgen mit Einstellungen bzw. „Für dich“.

## 23.12.2026: Ohne Ladezeiten und ohne Springen (Karte `2ECC9F8C`, f-f07ce472, Branch `brain/pwa-instant-2ecc9f8c`; kein Deploy)

- Nur PWA: letzter Stand sofort (auch nach Neustart, je Konto auf dem Gerät), Beantwortetes und Gelöschtes aus jeder Antwort entfernt, lange Boards, Listen und Anhänge zeichnen nur den Anfang, Karten werden beim Zeigen vorgelesen ([Entscheidungen](ENTSCHEIDUNGEN.md)).
- CI-Grenzen in `web/e2e/speed.spec.ts` (25 Projekte, 1500 Karten, 50/200 Anhänge, 300 ms und 2 s): besuchte Seite ≤ 100 ms, keine Layout-Sprünge, ≤ 60 Anhang-Kacheln, Bildabstände beim Scrollen auf gedrosseltem Handy. `SPEED_REPORT=<Datei>` misst nur.
- Kacheln laden die Vorschaubilder des Servers (`preview?size=small`, Karte `0192C7E4`); große Ansichten das Original.

## 23.12.2026: Board und Rahmen nach dem Entwurf, Politurrunde Schritt 1 (Karte `3B035C44`, f-df12ddf4; Branch `brain/pwa-polish-3b035c44`, kein Deploy)

- Neu: erhabener Seitenkörper, Projektkopf in einer Zeile mit Menü „⋯“, ruhige Karten, Spalten über die volle Höhe (Handy: zwei nebeneinander), Seitenleiste mit Suchfeld und ruhiger Liste, Handy-Leiste mit vier Bereichen und Suche. Regeln: `docs/GESTALTUNG.md` („Seite und Rahmen“, „Wo Farbe steht“).
- PR #290; baut auf PR #285 (`9E99565E`) auf. Ladezustand einer Projektseite war unsichtbar (Breite null) und ist behoben.
- Vergleichsbilder und Abweichungsliste: Orchestrator, `berichte/todolino-board-politur/`.
- Katalogbilder für Linux sind neu; die für den Mac (`*-darwin.png`) zeigen noch den alten Stand (lokale Warteschlange voll), CI prüft nur Linux.
- Prüfungen: `web/e2e/board-v2.spec.ts`, `project-head.spec.ts`, `navigation.spec.ts`; Helfer für Kopf und Menü in `web/e2e/support/project.ts`.
- Browsertests auf GitHub (vorübergehender Zweig): alle 194 Läufe am Stand `3c6870da`, zwei rote (`sidebar-attention`, `sidebar-floating`) danach behoben und mit zwölf weiteren grün (Lauf 51378459327 auf `44dd8f83`). Nach dem Zusammenführen mit #291 (Startseite) die 16 berührten Tests erneut (Läufe 51384577857, 51391947345): grün. `dashboard` war dort nur rot, solange das veröffentlichte Backend-Image älter als #291 war. `mobile-wide-card` konnte beim Warten auf nachladende Bilder hängen, die Messung lädt sie jetzt aktiv.
- Nacharbeit nach der Abnahme (PR #304): doppelreihiges Logo, „+“ unter der Sprechtaste statt „Neue Aufgabe“ oben rechts, Assistent am Handy im Kopf, „Wartet auf dich“ auf der Handy-Karte, „Mac aus“ unter der Sprechtaste, keine Seitenstreifen mehr in „Jetzt“, Einstellungen ohne Orange, unter der Handy-Leiste scheint kein Text mehr durch. Die Startseite lief seit #291 bei 320 px und doppelter Schrift seitlich über und ist behoben. Gesperrte Projekte sind bei einer neuen Aufgabe nicht mehr wählbar. Prüfungen: `web/tests/device-frame.test.ts`, `web/e2e/sidebar-floating.spec.ts`, `web/e2e/assistant.spec.ts`; Browsertests der berührten Seiten: Lauf 51422553815.
- Offen: Alle übrigen Seiten erst nach Linos Ja zum Board. Einstellungen für Akzentfarbe und Leuchteffekt entfernt PR #298 (`92A55DE9`), das sich in Kopf, Seitenleiste und Projektseite mit diesem Stand überschneidet.

## 23.12.2026: PWA liest Kartenlisten schlank und nichts doppelt (`39D94974`, f-8c147932, Branch `brain/pwa-lean-lists-39d94974`; kein Deploy)

- Die Kartenliste für Seitenleiste und Listen kommt ohne Beschreibungen und mit den 200 zuletzt geänderten erledigten Karten (`compact`, `doneLimit`); „Projekte“ und „Suche“ lesen alle Karten ohne Beschreibungen.
- „Aufgaben“ liest seine Liste beim Öffnen einmal statt zweimal, die Startseite die Kennzahlen einmal für Seite und Seitenleiste ([Entscheidungen](ENTSCHEIDUNGEN.md)).
- Prüfungen: `web/tests/leanLists.test.ts` (zuerst rot), `web/e2e/cold-start-requests.spec.ts`.
- Offen: `overview/now` wird von „Jetzt“ und Startseite weiter getrennt gelesen.

## 23.12.2026: „Aufgaben“ lädt ohne Einzelabfrage je Karte (`39D94974`, f-8c147932, Branch `brain/today-queries-39d94974`; kein Deploy)

- Server: `today`, `upcoming`, `up-next`, `board` mit fester Zahl von Abfragen (`PlanningToolService`), Test `PlanningQueryCountTests` (zuerst rot).
- Offen: `GET /v1/planning/unscheduled` (Kalenderleiste) fragt weiter je Karte; eigener Auftrag.
- Messung mit MariaDB und 2600 Karten: `docs/belege/today-queries/messung.md` („Heute“ 9,6 s vorher, 0,1 s nachher). `scripts/perf-e2e.py` misst die Endpunkte mit eigenen Grenzen; einen CI-Lauf dafür gibt es noch nicht (offen in Karte `0192C7E4`), die Abfragezahl prüft die CI über `PlanningQueryCountTests`.

## 24.12.2026: Karte per Link liest alles einmal (Karte `0192C7E4`, f-f8720e5f, PR #332; kein Deploy)

- Ursachen der Mehrfachabfragen behoben (Anhangliste, Etiketten, Geräte, Board und Aufgabenlisten); Entscheidung in `ENTSCHEIDUNGEN.md`.
- Nachweis: `web/e2e/card-open-requests.spec.ts` (alt rot, neu grün; Schritt in der PR-CI), Zahlen und Bilder in `belege/server-speed/README.md`.
- Offen: Leseziele unter Last (Karte `D2B38E1E`). Seed-Uploads höchstens 4 gleichzeitig (Servergrenze).

## 24.12.2026: Leseziele unter Last (Karte `D2B38E1E`, f-9a6d6cb6, PR #331 und #336; kein Deploy)

- Alle vier Leseziele unter Last erfüllt, fünf Runner (p95 in ms: Board 43 bis 75, Liste 50 bis 99, Übersicht Projekt 40 bis
  75, Konto 53 bis 87; vorher 132/216/390/764). Werte: `docs/belege/server-speed/README.md`.
- Geändert: Feldlisten je Modell (`properties`, `output(from:)`, Test `ModelPropertyListTests`), `BulkRead.swift`
  (`allOffEventLoop`, Test `BulkReadTests`), jemalloc und `-cross-module-optimization` im Image, Schranke auf den Zielwerten.
- Neue Felder an diesen Modellen gehören in beide Listen; der Test schlägt sonst an.
- Die Übersichten lesen schlanke Zeilen (`CommandCenterRows.swift`, Test `CommandCenterRowsTests`): Neue Kartenfelder, die
  eine Übersicht braucht, gehören dort dazu. Die Schranke in `perf-e2e.py` hat keine Ausnahmen mehr.

## 24.12.2026: Schnellerer Server, Nacharbeit der Abnahme (Karte `0192C7E4`, f-a3a0b527, PR #320; kein Deploy)

- Die Projektseite holt Liste und Board schlank (`compact=true`, Liste mit `excerpt=true` = erste 200 Zeichen, `doneLimit=50`,
  `web/src/lib/projectLoad.ts`). Ältere erledigte Karten kommen über „N weitere erledigte anzeigen“, beim Filter „Meine“ und vor
  dem Verschieben in eine Spalte, der welche fehlen. Kopfzeile und Spaltenzähler rechnen sie mit.
- WebP-Anhänge bekommen Vorschaubilder (libwebp, `licenses/libwebp`).
- Offen: Leseziele unter Last (Board, Liste, Übersichten), Frage zur Folgekarte liegt beim Brain.
- PR #320 gemergt (`df8bc4eb`). Messung, Vergleichsbilder und die vier Deploy-Fälle: `docs/belege/server-speed/`.
- Offen auch: Beim Öffnen einer Karte per Link werden Kontext und Anhänge mehrfach geholt.

## 23.12.2026: Schnellerer Server, Schritt 2: Schranke und Nacharbeit (Karte `0192C7E4`, f-a3a0b527, PR #302; kein Deploy)

- JSON wird mit gzip-Stufe 1 gepackt (Modul `CGzip`), das schlanke Board liest verborgene erledigte Karten nicht mehr ganz, die Bilderleiste einer Karte lädt Vorschaubilder statt Originale.
- Geschwindigkeitsschranke in `docker-publish.yml` **vor** dem Push (amd64), Offline-Test `scripts/test-perf-gate.py`.
- Messwerte, Deploy-Fälle und Bilder: `docs/belege/server-speed/`. Offen: vier Leseziele unter Last (Board, große Liste, beide Übersichten; Übersichten brauchen einen Zwischenspeicher), WebP ohne Vorschaubild. Die PWA fragt Listen und Board seit PR #306 schlank; die Seitenzeiten wurden davor gemessen.

## 23.12.2026: Schnellerer Server, Schritt 1: Anhänge (Karte `0192C7E4`, f-a3a0b527, Branch `brain/server-speed-0192c7e4`; kein Deploy)

- Vorschaubilder (`preview?size=small`), ETag mit Rechteprüfung, Lesen in Abschnitten; Vertrag `contracts/attachments.yaml` 1.4.0, [Entscheidung](ENTSCHEIDUNGEN.md). Prüfungen: `AttachmentCachingTests`.
- Messwerte vor der Änderung: `docs/belege/server-speed/before.json`, `before-load.json` (`scripts/perf-e2e.py`).
- Verbindungen (`DB_CONNECTIONS`), Kompression, ETag für Listen, Server-Timing, schlanke Listen (`compact`, `doneLimit`, `status=done&limit&offset`), schnellere Übersicht. Prüfungen: `ResponseDeliveryTests`.
- Grenzwerte als CI-Prüfung nach dem Image-Bau (Job `speed-limits` in `docker-publish.yml`). Nachmessung: Lastgrenzen **nicht** erreicht (`docs/belege/server-speed/README.md`), Folge-PR #302 bleibt offen. Offen: die PWA nutzt `size=small`/`compact` noch nicht (Karte `2ECC9F8C`).

## 23.12.2026: Linos Notizen zu Akzent und Seitenhülle, Nachforderung Katalog (`92A55DE9`, f-04a811c8, Branch `brain/v2-catalog-followup`; kein Deploy)

- Fester Akzent ohne Leuchteffekt, eckige Umschalter-Taste; Farbschema am Handy zweizeilig statt über den Rahmen. Handy-Kopf, Handy-Leiste und der Ort von „Neue Aufgabe“ (seit #304 rundes „+“ unter der Sprechtaste) kommen aus der Politurrunde, deren Fassung beim Zusammenführen übernommen wurde.
- `ui/tabs` („Reiter“) ist neu und in `TasksView` eingesetzt; die Projektreiter gibt es seit #290 nicht mehr (Menü im Projektkopf).
- Neuer Baustein `ui/radio`; „Überfällig“ und Rauten auf dunklem Glas und dunklen Karten über die Farben aus #289 lesbar; Lädt/Leer/Fehler nicht mehr breiter als die Nachbarn.
- Offen: `radio` noch auf keiner Seite (`ProjectSelectionPicker`), Abstände auf den Seiten selbst, Server/MCP nehmen `accent`/`glow` noch an.

## 22.12.2026: „Für dich“ im neuen Design (`5ED46CE1`, f-b9cde45b, Branch `brain/v2-for-you`; kein Deploy)

- Seite samt Fragen, Reviews, Bestätigungen, Anfragen und Beiträgen nutzt nur Katalog-Bausteine (`Card`, `Button`, `Status`, `Badge`, `Segmented`, `Ticks`); die Seite steht in `REBUILT` (`web/tests/catalog-rules.test.ts`). Keine Funktion entfällt. Nur PWA.
- Reviews mit Dateien oder Varianten sind schraffiert und unter „Ganzes Team“ mit „Zum Ansehen (n)“ benannt. Entscheidung in beiden Ansichten über `overview/ReviewActions` („Freigeben“, Notizfeld für Änderungen).
- Offen (Server): Ein Datei-Upload erscheint in den Neuigkeiten als „hat kommentiert“ (`AttachmentChat` legt einen Kommentar mit dem Dateinamen an).
- Nachprüfung 1 (23.12., PR #299): Schraffur und ein Entscheidungsweg in beiden Ansichten; Cmd/Strg+Enter im Notizfeld fordert Änderungen an, wie in der Karte. Ein Ladefehler wird einmal gemeldet; lädt nur „Nur an mich“ nicht, bleibt die Meldung stehen.
- Laden und Ladefehler zeigen Platzhalter bzw. Hinweis mit „Erneut versuchen“ (`web/tests/for-you-states.test.ts`, `web/e2e/for-you-pages.spec.ts`).
- Volle E2E in GitHub Actions über einen vorübergehenden Workflow (entfernt), Lauf 51434505586 am mit main zusammengeführten Stand `d9878905`: rot nur `assistant` (Handy) und `seats` (WebKit), beide auch auf main, sowie `deploy-variant-a` (Reiter „Deploy“ für Lesende fehlt; dieser Schritt läuft auf main nicht, solange dort die E2E rot ist). Bildertest ohne den Ausblend-Verlauf der Handy-Leiste (sonst verblasste Ganzseiten-Bilder).
- Bilder: `docs/screenshots/5ed46ce1/` (Vergleich mit der Vorlage, „Nur an mich“, Laden, Ladefehler, leer).

## 22.12.2026: Board im v2-Design (Karte `9E99565E`, f-552dc071; Branch `brain/todolino-v2-board`, kein Deploy)

- Projektseite und Board nutzen nur Katalogbausteine: dunkle Spaltenköpfe mit Zahl und Punkten, Karten mit Strichen (Fortschritt), Schraffur (in Prüfung), Signalring mit „Frage beantworten“. Kopf, Reiter und Umschalter Liste/Board/Graph stammen aus Karte `BAF8C338`.
- Neu im Katalog: `count-screen`, `check-toggle`, `swatch`; `card`, `input`, `textarea`, `segmented` ergänzt.
- Entscheidungen: `docs/entscheidungen.md` (22.12.2026).
- Prüfungen: `web/tests/catalog-rules.test.ts`, `web/tests/board.test.ts`, `web/e2e/board-v2.spec.ts` (zuerst rot, Commit `74743995`).
- Stand 23.12. 15:00: PR #285, `origin/main` (mit Projektkopf, PR #276) eingemergt. Am Endstand lokal grün: `board-v2` 15/15, `card-detail` 15/15, `board-columns-width` 6/6, `motion-loading` 5/5, `assignment` 18/18, `navigation` 13/13, `menus-and-modes` 11/11, `timestamps` 8/8, `task-graph` 6/6, `card-draft` 6/6, `notice-stability` 2/2, Katalogbilder Mac und Linux je 21/21. Unit: 2235 grün, die eine rote Namensliste danach behoben (`catalog-rules` 601/601). `passkey-flow` (nur beratend) hing unter Last bei „invited person“. Fälligkeit steht neben den Strichen in zwei Zeilen; in schmalen Spalten rücken die Striche zusammen.
- 23.12.: PR #285 gemergt (`98d9ae0c`); CI auf main grün. Folge-PR: nur das Ladebild im Test (`board-v2` 15/15). Kein Deploy.
- Farben: Hellgrau ist eingemergt; Akzent und Ampelfarben kommen über `tokens.css`. Echte Geräte nicht geprüft.

## 23.12.2026: Telefon nach dem Gerätetest (Karte `484EFAA9`, f-15a0250a, Branch `brain/telefontest-484efaa9`; kein Deploy)

- Weniger empfindlich, keine Wiederholungen, ans Brain nur nach Ja, Auskunft aus dem Board-Stand, Zusammenfassung nennt bei Nur-lokal nur die Zahl (`docs/telefon-t2/FREIES-GESPRAECH.md`).
- Offen: Deploy (Lino), danach neuer Anruf; nicht am echten OpenAI-Dienst gemessen (kein Testschlüssel).
- Nach der Abnahme (Branch `brain/telefon-abnahme-484efaa9`): `BargeInGate` zählt nur stimmhaften Klang und zieht das eigene Echo ab; „Ja, weitergeben“/„Nein“ zur Rückfrage am Bildschirm; Browsertest zu „Was ist blockiert?“. Messung mit 25 künstlichen Proben: vorher stoppten Tippen, Husten ab 450 ms, „Hm“ und Echo bei −10 dB die Stimme, nachher keine Geräuschprobe; Dazwischenreden weiter nach 420–620 ms. Offen: echter OpenAI-Dienst und echtes Gerät.

## 22.12.2026: Projektkopf, Projekt-Chat und Assistent im neuen Design (Karte `BAF8C338`, f-412741f9; Branch `brain/v2-project-head`, kein Deploy)

- Neu: Projektkopf mit Stand-Zeile („13 von 20 Aufgaben erledigt · 1 Frage an dich“) und großem Titel; Ansicht Liste/Board/Graph als Umschalter im Kopf (nicht mehr im Menü „Anzeige“). Projekt-Chat und Assistent nutzen nur Katalog-Bausteine.
- Prüfungen: `web/tests/project-head.test.ts`, `web/tests/catalog-rules.test.ts` (Seiten ergänzt), `web/e2e/project-head.spec.ts`; Rot-Belege `docs/belege/project-head-red.txt`, `project-head-e2e-red.txt`.
- Abnahme-Befunde (23.12.) behoben: Assistent unter 1024 px als ganzer Bildschirm, Ansicht-Umschalter neben den Reitern, verständliche Hinweise ohne Verbindung, Beschreibung nicht mehr angeschnitten. Zusätzlich aus der vollen E2E: Pfeil im Handy-Kopf läuft nicht mehr über, die Stand-Zeile behält beim Laden ihre Höhe.
- Volle E2E in GitHub Actions (vorübergehender Workflow, vor dem Merge entfernt; Läufe 51298083187, 51301354184, 51309315803): grün bis auf `pipeline-overview:webkit` (auch auf `main` rot). Einmalig rot und in anderen Läufen grün: `mobile-wide-card` (Zeitlimit), `project-chat` „Rolle anfragen“. `passkey-flow` (nur Hinweis) hatte ein Zeitlimit. Die danach eingemergten `main`-Commits sind nur durch Vitest, svelte-check und CI geprüft.
- Bilder: `docs/screenshots/project-head/` und `states/`, Liste mit „Hier prüfen“ in `docs/belege/project-head-inventory.md`.
- Katalog fehlt: `Segmented` kann keine Reiter mit Zähler (Projektreiter deshalb aus `Button`), `PageHeader` keinen umbenennbaren Titel.

## 23.12.2026: Punktschrift Doto im Grundgerüst (`92A55DE9`, f-04a811c8, Branch `brain/v2-catalog-dotfont`; kein Deploy)

- `--font-dot` / `type-dot` in `routes/layout.css`, neuer Baustein `ui/dot-text`; Seitenkopf, Punkte-Display und Drehregler nutzen Doto, Lizenz in `web/static/licenses/`.
- Offen (nicht Teil des Katalogs): große Zahlen, die Seiten selbst setzen (`costs/Verdict`, `costs/Tiles`, `now/NowTiles`, `dashboard/DashboardView`), und die Projektüberschrift in `ProjectPage`.

## 25.12.2026: Passender Hinweis nach dem Holen (Karte `E2B2427B`, f-75f86e12, Branch `brain/e2b2427b-1225`; kein Deploy)

- Ohne passende Verbindung nennt das Ergebnis nur den nächsten Schritt (Pull Request prüfen und zusammenführen), keine Agenten-Einrichtung mehr.
- **Tests:** `web/tests/deploy-branch.test.ts`, `web/e2e/deploy-tab.spec.ts` („without a connection …“).

## 23.12.2026: Nach „Holen“ stimmt die Übergabe auch für die Rolle Bearbeiten (Karte `D1F44114`, f-f452b05d, Branch `brain/pull-followups-d1f44114`; kein Deploy)

- **Ursache:** Die PWA las zur Übergabe die Verbindungsliste (nur Verwalten) und deutete die Ablehnung als „keine Verbindung“.
- **Jetzt:** Der Server nennt die eine Verbindung (`contracts/connections.yaml` 1.16.0, [Entscheidung](ENTSCHEIDUNGEN.md)); ein Fehler beim Fragen wird als solcher gesagt.
- **Tests:** `TaskConnectionAssigneeTests`, `web/tests/deploy-branch.test.ts`, `web/e2e/deploy-targets.spec.ts` (Rolle Bearbeiten, echter SFTP-Server).
- **Offen:** wirkt erst nach einem Server-Update (bei Lino). `C9EAE63B` ist getrennt erledigt (PR #268).

## 23.12.2026: Einstellungen, Teams, Freigaben und Zugriff im neuen Design (`D4415A81`, f-55fc57ff, PR #264; kein Deploy)

- `SettingsView`, `AccessOverview`, `TeamsView`, `SharingPanel`, `NotificationSettings`, `EmailSettings`, `OAuthGrants` und `components/settings/` nutzen Katalog-Bausteine; alle Funktionen und Testkennungen bleiben.
- Test zuerst rot (`web/tests/catalog-rules.test.ts`), dann grün. E2E-Stand und die auf main roten Specs: `docs/ARBEITSPLAN.md`, Checkpoint 23.12.
- Bilder (Handy, Tablet, Rechner; hell, dunkel; leer, laden, Fehler): `SETTINGS_PAGES_SHOTS=<Ordner> scripts/e2e-ci.sh <Image> settings-pages:chromium`.
- Offen: `AppearanceSettings` (Karte `0CD494CB`); der Auswahlpunkt fehlt im Katalog (`92A55DE9`).
- Nachprüfung 24.12. (f-7e01a5b0, Karte `962DCBB4`): Haken in den Aufgabenlisten mit 44 px Trefferfläche am Handy (`web/e2e/hit-targets.spec.ts`), „Darstellung“ mit 150 % Schrift ohne Querschieben, Statusfarben nur noch aus der Gestaltung (`catalog-rules.test.ts`).

## 23.12.2026: Nachbesserung nach Abnahme zu `06072E95` (f-e3ae8c78, Branch `brain/v2-reports`; kein Deploy)

- Kostendiagramm auf dem dunklen Display; Kalender zeigt alle sieben Tage (eng: ein Tag mit Tagesleiste); Frist mit Datum statt „gerade eben“.
- Ladefehler in Aktivität, Abhängigkeiten und Kalender mit „Erneut versuchen“; Schrift im Kalender mindestens 12 px.
- E2E in CI: Zeitgrenze 100 statt 60 Minuten (voller Lauf wurde abgeschnitten); `analysis-pages` legt Bilder als Artefakt `playwright-pictures` ab.

## 22.12.2026: Plätze, „Jetzt“, Brain, Fluss-Ansicht und Agenten im Punkte- und Geräte-Stil (`6C4D0654`, f-72ded959, Branch `brain/v2-seats`; kein Deploy)

- Nur PWA. `components/seats/`, `now/`, `pipeline/`, `AgentsView`, `BrainView`, `BrainAudio`, `NowView` nutzen die Katalog-Bausteine; keine eigenen Tasten, Eingaben oder festen Farbwerte (`web/tests/catalog-rules.test.ts`, vorher 17 rot, jetzt grün).
- Module statt Randkarten, dunkles Anzeigefeld für das Kontingent, Status als Ampel mit Zeichen und Wort, Teilstriche statt Punktreihe beim Fortschritt.
- Neu: `web/e2e/v2-pages.spec.ts` (Bausteine, Breiten 1280/820/390, hell und dunkel; `V2_SHOTS` schreibt die Bilder).
- Nachweis 23.12. (f-72ded959): vitest 1731/1731, svelte-check 0 Fehler; volle E2E lokal einmal (145 Specs, Chromium), Wiederholung der betroffenen nach dem Einmergen. Rot bleibt nur `settings-pages.spec.ts:150` (Taste in `AdminAccounts`, seit dem Katalog-Merge auch auf `main` rot, nicht Teil dieser Karte). Bilder: `docs/screenshots/v2-seiten/`.

## 23.12.2026: Nacharbeit nach Abnahme zu `6C4D0654` (f-72ded959, Branch `brain/v2-seats`; kein Deploy)

- Behoben: gelbes „Wartet auf dich“ und gleiche Seitenüberschrift in der Fluss-Ansicht, „läuft“ nicht mehr orange-rot, eigenes Zeichen für „Gesperrt“, „Live“ linksbündig auf dem Handy, Ladefehler bei Agenten mit „Erneut versuchen“.
- Tests: `web/tests/v2-findings.test.ts` (vorher rot); `web/e2e/v2-pages.spec.ts` um Gespräch mit Brain-Antwort, unteren Teil von „Jetzt“, Geräte und Aufträge, Lade- und Fehlerzustand erweitert.
- Nachweis: vitest 2118/2118, svelte-check 0 Fehler, betroffene E2E lokal (Chromium) grün bis auf `brain-channel.spec.ts:60` (Link „Überblick“ auf der Startseite, schon auf `main` rot). Bilder neu in `docs/screenshots/v2-seiten/`, dazu `jetzt-unten-*` und `zustaende-hellgrau.png`. Ungeprüft: 320 px und Tastatur für Brain/Agenten, Ansicht ohne Rechte.

## 23.12.2026: Aufgabenlisten, Projektübersicht, Suche und Eingang im neuen Design (`EFFE3B3A`, f-93ee7811, Branch `brain/v2-lists`; kein Deploy)

- Nur PWA: `TasksView`, `ProjectsView`, `SearchView`, `InboxView` (und `PlanningView`) nutzen Katalog-Bausteine; alle Funktionen bleiben. Neu: „x von y erledigt“ mit Fortschrittsstrichen bei „Zuletzt“, sichtbare Lade- und Fehlerzustände in Eingang und Projekten.
- E2E: `web/e2e/lists-design.spec.ts` (vorher rot), Bilder mit `SHOTS=<Ordner> sh scripts/e2e-ci.sh <Image> lists-design:chromium`.
- Nach der Abnahme (23.12., Branch `brain/v2-lists-findings`): Fokus der Projektzeilen sichtbar; Rechner ohne zuletzt geöffnetes Projekt zeigt „Deine Projekte“; Ladefehler nur einmal; gespeicherte Filter löschen mit Rückfrage; leerer Eingang und Suche ohne Treffer mit nächstem Schritt; leere Projekte am Handy mit genau einem Anlegen-Weg.
- Offen: `CalendarView` nicht Teil dieses Auftrags; `Segmented` im Katalog kennt keine Reiter-Rolle und keine Zähler (Segmente sind Katalog-Tasten).

## 22.12.2026: Neues Design für Kosten, Aktivität, Kalender, Planung, Meilensteine, Abhängigkeiten (`06072E95`, f-e3ae8c78, Branch `brain/v2-reports`; kein Deploy)

- Nur PWA: die Seiten nutzen Katalog-Bausteine und die neuen Flächen; `web/tests/catalog-rules.test.ts` prüft sie (vorher 18 Fälle rot).
- E2E: `web/e2e/analysis-pages.spec.ts` (neu), Bilder mit `E2E_SHOT_DIR=<Ordner> scripts/web-check.sh analysis-pages`.
- Offen: `TaskLine` (Zeilen in Planung), Kopfzeile `PageHeader` und `Explainer` gehören der Katalog-Session.

## 22.12.2026: Fehlende Katalogbausteine (`92A55DE9`, f-04a811c8; Branch `brain/v2-catalog`, kein Deploy)

- Neu in `ui/`: `status`, `legend`, `switch`, `dial`, `stat-list`, `page-header`, `avatar`; Badge `count`/`chip`; Punkte-Display mit Geplantem, Verspätetem und „Heute“. Aufgabenzeile und Seitenkopf nutzen die neuen Formen.
- Prüfung: neue Tests zuerst rot, dann grün (`catalog-rules`, `dot-matrix`, `component-catalog.spec.ts`).
- PR #260 und #265 gemergt (zweiter: Dateifeld in `Input`, `explainer`, Umschalter 44 px auf Touch-Geräten).
- Erledigt (23.12.): `check-toggle`, `count-screen`, `swatch` und die schraffierte Karte sind mit `brain/todolino-v2-board` im Katalog; `tabs` entfiel.

## 22.12.2026: Plätze oben in „Jetzt“, „Jetzt“ wieder in der Navigation (`DF6045E5`, f-16ebdb78, Branch `brain/df6045e5-jetzt-plaetze`; kein Deploy)

- Vorher geprüft: Die Plätze-Seite war vorhanden (`/seats`), aber nur über „Für dich“ → „Weitere Ansichten“ erreichbar; „Jetzt“ nur über eine Zeile auf „Für dich“.
- Neu: `web/src/lib/components/seats/SeatsSection.svelte` oben in `NowView`, Bereich `now` in `areas.ts`, `/seats` → `/now`, Zeile „Jetzt“ auf „Für dich“ entfernt (`NowEntry.svelte`). Nur PWA, kein Vertrag und keine Migration.
- Tests: `web/e2e/now-seats.spec.ts` (Verhalten vorher rot, nachher grün), vitest 1498, svelte-check 0 Fehler, betroffene Playwright-Specs lokal grün (auch `pipeline-stage-one`, dessen alte Erwartung „kein Kartentitel auf den Plätzen“ durch den Kartenlink ersetzt ist); PR-CI auf `de8eb4ad` grün; PR #243, Bilder `docs/screenshots/now-seats/`.
- Abnahme-Nachbesserung (22.12.): Kontingent-Kästen auf schmalen Breiten zu zweit, damit die Plätze auf dem ersten Handy-Bildschirm stehen; Pipeline-Link heißt „Jetzt“ (`/now`, Schlüssel `nav.seats` entfällt); beim Laden Platzhalter statt Textzeilen (`LoadingPlaceholder.svelte`); Bilder neu gegen den Stand von `main` mit dem neuen Design. `now-seats`, `navigation`, `pipeline-stage-one`, `pipeline-overview`, `seats*`, `nav-denksekunde` lokal grün.
- Offen: Linos Blick auf die entfallene Zeile „Jetzt“ auf „Für dich“; Merge; Karte im Board nachtragen.

## 22.12.2026: Übersicht im v2-Design (`6D4BB1C9`, f-5a71eaa0; kein Deploy)

- Übersicht aus Katalogbausteinen (Punktschirm mit Woche/Monat/Jahr, Striche je Projekt, Ring), Handy/Tablet/Rechner; neu `ui/dial` und `donePerDay`.
- Davor: Hellgrau als Standard-Hell (PR #254), Orange als Akzent mit fester Sprechtaste und Handy-Leiste.
- Nacharbeit nach der Abnahme (23.12.): Diagramm mit Datumsachse, Legende, Heute-Marke, Geplant und Zu spät; Zahlen im Schirm, Zeitraum im Kopf; Kasten „Für dich“; Projektzeilen mit „Wartet auf dich“ und „N Tage zu spät“, Striche und Ring dunkel wie im Entwurf.
- Handy-Leiste hat fünf Plätze: „Jetzt“ erreicht man über „Für dich“, die Suche über die runde Taste neben den Reitern (seit der Board-Politur `3B035C44`, vorher Lupe oben). Offen: Linos Blick darauf (ändert die Lage aus `DF6045E5`).
- Restpunkte (24.12., f-41fcbef6): leerer Kasten „Erledigte Aufgaben“ sagt „Noch nichts erledigt.“ (PR #314, Merge `787466e7`; vitest zuerst rot, Dashboard-E2E Lauf 51459816620 grün). Neue Bilder vom Stand `787466e7`; die Handy-Leiste bleibt (Lino 23.12.). Offen: Blick auf die Bilder; kein Deploy, kein TestFlight (die Apple-App enthält die Übersicht nicht).

## 22.12.2026: Bildansicht behält beim Blättern den Fokus; E2E auf `main` wieder grün (f-e04943fc; kein Deploy)

- **Ursache:** `Dialog.svelte` führte seinen Öffnen-Effekt bei jedem Bildwechsel neu aus (`open` als Funktion `file !== null`), der Fokus sprang auf „Teilen“ und die Pfeiltasten taten nichts mehr (aus PR #103).
- **Außerdem:** `image-viewer-shots.spec.ts` erwartete eine Zoomanzeige, die bei gedrücktem Knopf absichtlich fehlt.
- **Tests:** neuer Fall in `image-viewer-zoom.spec.ts` zuerst rot, dann grün.

## 24.12.2026: Icon mit neuem Orange, helle Fassung hellgrau (Karte `37259666`, f-d2e4cda6; Branch `brain/icon-orange-37259666`, kein Deploy)

- Haken-Spitze `#ff6a1a` (P3 `display-p3 0.979 0.401 0.006`), heller Grund `#E9EAED`, blasse Punkte `#B9BBC0`; Form und dunkle Gründe unverändert. PWA mit `?v=4`, App-Repo: App-Icon und Anmelde-Logo (PNG, P3).
- Prüfung: `web/tests/icons.test.ts` erst rot (8 von 11), dann 11/11; App-Repo `scripts/check-icon.py` erst rot (5), dann 0 Fehler.

## 22.12.2026: Logo B2 in PWA und App (`AB57FEDE`, f-c052435c; kein Deploy)

- Quelle `design/icon/logo.mjs` (B2, bis 64 px B); `web/scripts/build-icons.mjs` erzeugt `web/static` und `design/icon/apple`. Icon „Bausteine“ entfernt.
- PWA: neue Icons (`?v=3`), Logo auf Anmelde-/Einrichtungsseite (B2), in der Seitenleiste (B). App-Repo `brain/todolino-logo-b2`: Asset-Katalog statt `.icon`, Logo auf dem Anmeldebildschirm.
- Prüfung: `icons.test.ts` rot (1e417175), dann grün; vitest 1529/1529, E2E `app-icons` und `icons` grün gegen echtes Backend (Anmeldelogo zuerst rot).
- App-PR todo-apple #144 gemergt; TestFlight 0.1.1 (93) für iOS und macOS hochgeladen, intern, „Was testen“ gesetzt.
- PR #249 gemergt (`2e15df3a`).
- Nachbesserung nach Abnahme: Die neue Seitenleiste rundete das Logo ein zweites Mal ab und schnitt den oberen Punkt an; Rundung entfernt. Tests: `web/tests/icons.test.ts`, `web/e2e/sidebar-floating.spec.ts`, `web/e2e/support/logo.ts`.
- Offen: echte Geräte nicht geprüft.

## 22.12.2026: Vier Logo-Entwürfe zur Wahl (`AB57FEDE`, f-f1ab632e, PR #242; kein Deploy)

- `design/icon/drafts-2026-12-22/`: A Haken aus Punkten, B Punktraster, C wachsender Haken, D zwei Punkte dick; hell/dunkel, eigene 16-px-Fassungen, ohne Blau/Violett.
- Test `marks.test.mjs` rot (`docs/belege/logo-drafts-red.txt`), dann grün (`logo-drafts-green.txt`); PR-CI grün (Lauf 51026660984, `bc1d9ab6`).
- Lino wählte B mit zweiter Punktreihe (Frage `0E838879`); B2 gebaut (`sheet-b2-*.png`, Test rot/grün `docs/belege/logo-drafts-b2-*.txt`).
- Nach Abnahme: Bildzeile nennt die gezeichneten Punktzahlen, helle Akzentfarbe heißt „Ocker“, Belegbild mit Prüfhinweis; Test rot/grün `docs/belege/logo-drafts-abnahme-*.txt`. Gültige Anhänge: `3D49C371`, `478D8DD7` (A bis D), `A4BDB371`, `CE7B6291` (B/B2), `AD161C68` (Beleg).
- Offen: Bestätigung von B2 (Frage `32392F67`), danach Einbau in PWA und App.

## 23.12.2026: Handy-Tests der v2-Grundlage, PR #258 (`9C1AE0C6`, f-19da4f06; kein Deploy)

- Beide Handy-Tests (`overview-filter.spec.ts:598`, `settings-pages.spec.ts:151`, früher :150) waren schon vor #258 auf `main` grün (E2E-Läufe 51319756744, 51327371367, 51347915976); der Einstellungs-Test wurde mit `1f6a3c37` repariert.
- Aus #258 fehlte nur noch: Textfeld 36 px wie das Auswahlfeld (`ui/input`, auch flache Form), Test dazu in `component-catalog.spec.ts`; Katalogbilder macOS und Linux neu.
- Nachweis vor dem Push: vitest 2297/2297, svelte-check 0 Fehler, Katalog macOS und Linux nach dem Erneuern grün; `overview-filter` und `settings-pages` grün auf dem Stand vor dem letzten Merge.
- Weitere rote E2E auf `main` (nicht Teil dieser Karte): `calendar.spec.ts:114` und `phone-calendar.spec.ts:97` (Tagesansicht am Rechner durch `8f5abd92`, behoben mit `1c3cfcab`, in 51347915976 grün); `pipeline-overview.spec.ts:162` (webkit, seit #250 wechselnd rot: Hinweis erscheint nicht, Ursache offen); in 51347915976 `mobile-wide-card.spec.ts:251` (30-s-Zeitlimit) und `sidebar-floating.spec.ts:125` (gedrückte Zeile 2 px statt 1 px tiefer).

## 22.12.2026: Neues Design v2, Grundlage und Komponentenkatalog (Karte `9C1AE0C6`, f-7c821217; Branch `brain/todolino-v2-foundation`, kein Deploy)

- Fertig: Farben und Schrift v2 (ohne Doto), Bewegung in `lib/theme/motion.css`, Katalog in `lib/components/ui/`, Katalogseite `/catalog` (nur Entwicklungsserver), Regel in `docs/GESTALTUNG.md` und `CLAUDE.md` mit Prüftest.
- Nachtrag aus der Teilprüfung (Branch `brain/todolino-v2-loading`): Umschalter (drei Punkte) und Striche (halbe Höhe) sind beim Laden auch mit „Bewegung reduzieren“ erkennbar; Test in `web/e2e/component-catalog.spec.ts`, 12 Tests auf Mac und Linux grün.
- Als Nächstes: Übersicht und Board mit dem Katalog bauen; Menüzeile, Dialog, leeren Zustand beim Seitenumbau nach `ui/` verschieben; `DotMeter` und `DayMeter` durch `Ticks` ersetzen.
- Vergleichsbilder der Katalogseite neu erzeugen: `npx playwright test e2e/component-catalog.spec.ts --update-snapshots` (Mac) und dasselbe im Container `mcr.microsoft.com/playwright:v1.65.0-noble` (Linux).

## 22.12.2026: Schwebende Seitenleiste in Geräteform (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-floating-sidebar`, kein Deploy)

- Ab 768 px: schmale Geräteleiste (Zeichen, Lochgitter, Sprechtaste, Tagesanzeige, Einstellungen) und schwebende Tafel (Name, Glocke, Aufgabe, Assistent, Bereiche, Projekte). Eingeklappt bleibt die Geräteleiste.
- Die Sprechtaste ersetzt den Zeilenknopf „Mit dem Brain sprechen“; Einstellungen gibt es nur noch über die Taste unten.
- Unter 1280 px sind Leiste und Tafel zusammen so breit wie die alte Seitenleiste (288 px), der Inhalt behält seine Breite; ab 1280 px 360 px. Dunkel ist der aktive Eintrag wieder mit Balken markiert. Schmale Board-Karten zeigen die Zeitangaben eine Stufe kleiner (Nachbesserung nach rotem E2E-Lauf auf main). Unter 520 px Fensterhöhe zeigt die Tagesanzeige nur die Zahlen. Schon vorher eng und unverändert offen: Assistent und Leiste nebeneinander bei 768 px (Inhalt unter 100 px).
- Handy unverändert; dafür liegt Lino nur ein Vorschlagsbild vor, Entscheidung offen.
- Prüfungen: `web/tests/day-progress.test.ts`, `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-floating.spec.ts`.
- Nicht Teil davon: `docs/GESTALTUNG.md`, Grundbausteine, Übersicht und Board (folgen); die Punkte-Optik bleibt.
- Nachtrag Bewegung und Tiefe (Branch `brain/todolino-sidebar-motion`, PR 261):
  - Leiste und Tafel nutzen den gemeinsamen Baustein `web/src/lib/theme/motion.css`: Tasten heben beim Überfahren an, senken beim Drücken ab und federn zurück; Zeilen geben beim Drücken nach; die Tagesanzeige füllt sich beim Laden Strich für Strich. „Bewegung reduzieren“ schaltet alles ab, auf Touch gibt es nur das Drücken.
  - Die eigene Tasten-Bewegung aus `layout.css` entfällt, damit es nur einen Baustein gibt. Die orange Sprechtaste (`ui/talk-key`, Karte `6D4BB1C9`) bewegt sich mit demselben Baustein, auch auf dem Handy.
  - Prüfung: `web/e2e/sidebar-floating.spec.ts` (Bewegungsfall zuerst rot, dann grün).
- Nachbesserung nach Abnahme (23.12., Branch `brain/todolino-sidebar-abnahme`): Menü- und Projektzeilen, Glocke und die kleinen Tasten bei „Meine Projekte“ heben sich beim Überfahren und sinken beim Drücken (`tactile-row`); überfahrene Zeilen sind in Hell dunkler; ab 1280 px Geräteleiste 84 px mit 16 px Rand wie in der Vorlage, Tafel wie bisher 280 px (Vorlage 236: bei 236 und 256 fiel die Aufgabenzahl in Projektzeilen mit Markierung weg), Inhalt beginnt deshalb bei 404 px statt 360. Prüfungen: `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-floating.spec.ts` (vorher rot).

## 22.12.2026: Überfahren wieder sichtbar (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-sidebar-hover`, kein Deploy)

- Behoben: Seitenleiste, Glocke, Projektliste und alle übrigen Zeilen heben sich beim Überfahren wieder ab, hell und dunkel. Prüfungen: `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-hover.spec.ts`. Nächster Schritt: schwebende Seitenleiste (zweiter PR); die Punkte-Optik bleibt (Lino, 22.12. 16:13).

## 06.12.2026: Nachforderung Bildansicht (Karte `992DDF0D`, f-c7fc2b1a; Branch `k5/bildansicht-zoom`, kein Deploy)

- Behoben: Blättern (Knöpfe, Zähler, Pfeiltasten, Wischen), Überblick-Vorschaubild und Galeriebild öffnen den Viewer, Doppeltipp Breite ↔ 100 %, Teilen, Desktop-Leiste (kein doppeltes „100 %“, keine doppelte Stufe), Fokus im Zoom-Feld nach dem Öffnen. ADR-Nachtrag in ENTSCHEIDUNGEN.

- Rote Validierung von 8391de6: `scripts/test-mariadb.sh` scheiterte, weil der Docker-Daemon (colima) aus war, kein Codefehler.

- Tests: E2E `image-viewer-zoom` (11), `build-status`, `passkey-flow`, `review-*`, `image-viewer-shots` grün; `npm run check` 0 Fehler; vitest grün. Bilder und ein Emulations-Video (kein echtes Gerät) in `docs/screenshots/992ddf0d/`.

- Stand 22.12.2026: Review `839B2BBB` angenommen, `main` hineingeholt (PR #103). Offen: Handy-Video vom echten Gerät (hier nicht möglich), Deploy (Lino).

## Nachtrag 05.12.2026 – Konzept Regelwerk

Karte `3C7CD471`, f-74f1adb9, Branch `k8/regelwerk-konzept`. Nur Konzept: `docs/konzept-regelwerk.md`, Prototyp, Bilder und PDF unter `design/regelwerk/` (Neubau: `PW_ROOT=<Checkout mit node_modules> node design/regelwerk/render.mjs`). Kein Produktcode. Stand 22.12.2026: Review `D0511D7D` von Lino angenommen, Konzept nach `main` übernommen (PR #66). Nächstes: Umsetzungsschritte aus Abschnitt 8 mit Variante A; noch nicht gebaut.

## Nachtrag 05.12.2026 – CI-Lärm (Karte `57A7D9C0`, f-cca8c600; Branch `k2/ci-laerm`, kein Deploy)

- Entwurfs-PRs überspringen alle CI-Jobs; `ready_for_review` startet den vollen Lauf (`ci.yml`). Kein `schedule`, keine macOS-Runner vorhanden.

- Rote Läufe in 24 h (29): CI 18 (10 Übersetzungsfehler, davon 5 gepushte Test-zuerst-Stände; 5 `RealtimeProxyTests`; 3 Handbuch/Verträge nicht nachgezogen), E2E 9 (4 `today-count`, 3 `review-variants`, 1 `recurrence-rules`, 1 `sidebar-attention`), Pages 2 (Artefakt, behoben mit `92FA980D`).

- Offen: Flakes laufen unter `C1A4A15C`/`73582398`.

## 22.12.2026: Gemeinsame Gestaltungsgrundlage (f-7e01a5b0, Branch `brain/app-design-foundation`; kein Deploy)

- Neue Farben, Schriften (Geist, Geist Mono, Doto, selbst ausgeliefert) und Grundbausteine wirken in allen Bereichen der PWA. Regeln: [GESTALTUNG.md](GESTALTUNG.md), Bereichsaufträge: [karten.md](konzepte/todolino-gestaltung/karten.md) (in Todolino noch anzulegen).
- Tests: `web/tests/design-tokens.test.ts`, `dot-meter.test.ts` zuerst rot ([Beleg](belege/design-grundlage-rot.txt)), dann grün; E2E `web/e2e/design-foundation.spec.ts`.
- 24.12. Nachbesserung nach Abnahme (PR 339): Grundlage ist durch v2 abgelöst; offene Befunde gegen main geprüft. Behoben: Farbschema nutzt den Katalog-Umschalter (bricht bei wenig Platz um), Kürzel 11 px (Karte 0CD494CB). Hauptkarte E2CFB669 (`orch/todolino-app-design`) mit den Bereichskarten angelegt.
- Offen: Unterkarten je Bereich; Apple-App danach.

## 22.12.2026: PWA-Projekt-Chat zeigt „erledigt“ nur einmal je Karte (Karte `6CE66748`, f-e04943fc, Branch `brain/chat-done-line-6ce66748`; kein Deploy)

- **Stand:** nur der neueste Statuswechsel einer erledigten Karte wird zur Zeile (`web/src/lib/chat.ts`), wie in der Apple-App.
- **Tests:** `web/tests/chat.test.ts` und `web/e2e/project-chat.spec.ts` („one done line“) zuerst rot, dann grün. Bilder: `docs/screenshots/6ce66748-done-line/`.

## 23.12.2026: Holen ohne GitHub-App startet vom hochgeladenen Stand (Karte `C9EAE63B`, f-e75228b2, Branch `brain/pull-without-app-base-c9eae63b`; kein Deploy)

- `pull_server_changes` / `POST .../pull` nennen `startCommits`; `scripts/deploy-pull-apply.py` startet den Branch dort.
- Geprüft: `scripts/test-deploy-pull-apply.sh` rot → grün; `testPullServerChangesNamesTheUploadedCommitAsStartOfTheBranch` rot → grün; `swift test --filter 'DeployTargetTests|AgentManual|MCP'` 306 Tests, 1 Fehler (Handbuchversion), danach `AgentManualTests` grün.

## 22.12.2026: „Holen“ öffnet den Pull Request sofort und setzt nichts Neueres zurück (Karte `E5A5DEC2`, f-be13c562, Branch `brain/deploy-pull-edit-role`; kein Deploy)

- **Ursache PWA:** Bei gemischter Auswahl (Holen und Hochladen) wurde erst nach Freigabe und geglücktem Hochladen geholt. Rückfrage geschlossen oder Upload fehlgeschlagen: kein Pull Request, keine Meldung. Jetzt: Holen läuft immer zuerst, Link sichtbar, Fehler benannt, Hochladen bleibt eigene Rückfrage.
- **Ursache Basis:** Ohne bekannten Upload-Stand in der Anfrage nahm der Server die Spitze von `main`; der PR setzte neuere, nicht hochgeladene Änderungen zurück. Jetzt startet der Branch am zuletzt hochgeladenen Stand (`contracts/deploy.yaml` 1.24.0, Handbuch 1.103.0, [Entscheidung](ENTSCHEIDUNGEN.md)).
- **Tests:** `DeployPullBaseTests` (Rolle Bearbeiten und Basis), `web/e2e/deploy-tab.spec.ts` (gemischte Auswahl), `web/e2e/deploy-targets.spec.ts` (echter SFTP-Server, GitHub-Nachbildung; `scripts/deploy-pwa-e2e.sh`).
- **Offen:** Server-Log des Live-Systems lag nicht vor (ungeprüft). Teil-Uploads vor dieser Änderung sind nicht gekennzeichnet. `pull_server_changes` ohne `baseCommit` nimmt weiter die Spitze. Wirkt erst nach einem Server-Update (bei Lino).

## 20.12.2026: Chat-Mitteilungen je Gespräch gebündelt (`AA4E4FDE`, f-e69cd764, PR #235; kein Deploy)

- `aps.thread-id`: Kartengespräch `task:<Karte>` (Kommentar, @-Erwähnung), Projekt-Chat `chat:<Projekt>`; alles andere weiter im Projektstapel. Keine App-Änderung (die App übernimmt die `thread-id` des Servers), deshalb kein neuer TestFlight-Build; wirkt erst nach einem Server-Deploy.
- Test: `PushTests.testChatNotificationsUseOneThreadIDPerConversation` rot (`7519a60c`), grün (`815feaac`); Push-/Chat-/Projektwahl-Tests 123, 1 übersprungen, 0 Fehler; PR-CI grün, Merge `5a756082`.
- iPhone-Simulator mit den Server-Nutzlasten (`simctl push`): vorher ein Stapel, nachher je Gespräch einer. Nicht auf einem echten Gerät über APNs geprüft.

## 18.12.2026: `GET /v1/me/role-requests` nennt die ID der Anfrage (Karte `7BB1167B`, Branch `k1/rollen-anfrage-id`; kein Deploy)

- **Stand:** `RoleAsk.id` (additiv, `chat.yaml` 1.4.0) = `subjectID` der Mitteilung `TODO_ROLE_REQUEST`; die Apple-App springt damit genau zu dieser Anfrage. PWA unverändert.
- **Tests:** `RoleRequestPushTests.testOpenListCarriesTheSubjectOfTheNotification` zuerst rot (`[]`), dann grün; `RoleRequestPushTests|ChatTests|Contract` 67 Tests grün.

Hier stehen nur die jüngsten Einträge (neueste oben), Ziel: unter 600 Zeilen. Wird die Datei länger, wandern die ältesten Einträge nach `archiv/` und noch geltende offene Punkte in den [Arbeitsplan](ARBEITSPLAN.md).

Ältere Einträge: [01.–14.12.](archiv/STATUS-2026-12.md) · [November](archiv/STATUS-2026-11.md) · [Oktober](archiv/STATUS-2026-10.md). Offene Punkte daraus: [Arbeitsplan](ARBEITSPLAN.md#offene-punkte-aus-dem-status-archiv-stand-20122026).

## 20.12.2026: Abnahme-Nachbesserung „nur lokal“ (`1645237C`, f-83cf5c53)

- **Sprechen:** Satz, Telefonhinweis, Zusammenfassung und Einwilligungstext sprechen von „Nur-lokal-Projekten“ statt „Kunde-A-Projekten“; gilt damit auch für selbst gewählte Projekte.
- **Suche:** „lokal“, „nur lokal“ und das Sperrwort finden Verwaltung → OpenAI-Stimme.
- **Tests:** zuerst rot (`RealtimeProxyTests` 6 Fehlschläge, `web/tests/settingsNav.test.ts` 4), E2E `voice-local-only` prüft Telefon und Suche. Kein Deploy.

## 20.12.2026: Projekte „nur lokal“ fürs Sprechen wählbar (`1645237C`, f-ca1eb4be)

- Verwaltung → OpenAI-Stimme: Projekte nach Namen; Variable `TODO_VOICE_LOCAL_ONLY_PROJECTS` sperrt (jetzt auch im Swarm-Stack); MCP `list_/set_voice_local_only_project` (Scope `admin:write`, Handbuch 1.102.0, `oauth-mcp.yaml` 1.48.0, `voice.yaml` 1.10.0). Kein Deploy.
- Rot vor der Umsetzung: `VoiceBrainReplyTests` (4 Fälle). Grün: volle Suite in Portionen, vitest 1501, E2E `voice-local-only*`, `voice-settings`, `assistant*`, `oauth-consent`. Bilder `docs/screenshots/1645237c/`.
- Offen: die beim Gesprächsstart festgelegte Fragenliste wird bei einer Änderung mitten im Gespräch nicht neu gefiltert; Nachfragen schon.

## 19.12.2026: Gespeicherte Filter um Zuständigkeit, Meilenstein, Frist (`88FBA735`, f-7a560f15)

- REST, `contracts/discovery.yaml` 1.2.0, `oauth-mcp.yaml` 1.47.0, Handbuch 1.101.0, PWA (Überblick und Suche). Kein Deploy.
- Rot vor der Umsetzung: 3 Fehler in `DiscoveryTests`/`MCPDiscoveryToolsTests`, 2 in `web/tests/overviewFilter.test.ts`. Grün: 274 betroffene Swift-Tests (3 übersprungen), `scripts/web-check.sh overview-filter` (vitest 1500, Playwright 18/18). Volle Swift-Suite und MariaDB: CI.
- Offen: Apple-Apps speichern und wenden die drei Angaben noch nicht an.
- Nachforderung der Abnahme (B1, B4, B6): Die Suche leert bei einem fehlgeschlagenen Filter die Treffer und benennt den gelöschten Meilenstein; nach dem Entfernen einer Marke bleibt der Tastaturfokus. Rot vorher je 1 Fehler in `overview-filter`, danach 18/18.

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
- 25.12. (f-194d7984): Umschalter API / Runner (`152C59C9`) gebaut: Server, Vertrag und PWA auf `brain/152c59c9-1225` (Prüfung durch CI), Apple-Teil auf `brain/152c59c9-assistant-route` im Apple-Repo (noch ungetestet, falls dort kein Commit liegt). Farben und Absender im Karten-Chat (`C7042994`) sind nicht Teil davon.
- 26.12. (f-238dbf54): Server und PWA in `main` (#359, #387, #395, #404, #407), Browserlauf 9 von 9 (51962319403). Apple-Teil in PR #197 offen, wartet auf die Mac-CI. Nebenbefund, nicht behoben: Die Apple-App hat eine kleine englische Texttabelle; auf englisch eingestellten Geräten zeigen per `String(localized:)` geladene Texte ihren Schlüssel.
- Für den Bau: Der Server muss je Nachricht den Absenderweg (API, Runner, Brain) und vorab den voraussichtlichen Antwortenden liefern; heute nennt `list_comments` bei Agenten `authorName` „Lino“. Dazu nötig: Agenten melden ihre Art (Brain oder Projekt-Agent), und der Karten-Chat braucht die Meldung, ob der Runner erreichbar ist.
- 26.12. (f-238dbf54): PR #359 ist zusammengeführt. Rest des Mockups in Server und PWA: PR #387; Apple-App (Umschalter samt diesen Teilen): `todo-apple` PR #197. Browser-Beleg gegen den echten Server: `web/e2e/assistant-route.spec.ts` (9 Fälle, Bilder über `e2e.yml`, `specs=assistant-route:chromium`, Spec-Name ohne `.spec.ts`).
- 26.12. (f-238dbf54): PR #387 ist zusammengeführt. PR #395 ergänzt die Browser-Fälle für leer, ladend, Ladefehler, API-Fehler, Verwaltung und 820 px (jetzt 9 Fälle) und behebt, dass nach einer fehlgeschlagenen Frage der Grund am Eingabefeld fehlte.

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

- `POST /v1/voice/conversations` nimmt `callID` (`contracts/voice.yaml` 1.9.0, Migration `AddVoiceConversationCall`); die Stimme kennt den Anrufgrund, außer er nennt Kunde A oder ein lokal-only-Projekt (`docs/entscheidungen.md`).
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

## 14.12.2026: Mitteilungen je Projekt einstellen (Karte `A2D9D40E`, f-f50f6e7e, Wunsch eines Teammitglieds)

- Neu: je Konto und Projekt die Wahl **Alles · Nur was mich betrifft · Stumm · Angepasst** (Tabelle `project_notify_prefs`, `GET /v1/me/project-notifications`, `GET|PUT|DELETE /v1/projects/{id}/notifications`, Vertrag `contracts/project-notify.yaml`, ADR 0053). Unterprojekte erben von der nächsten Wahl nach oben und lassen sich einzeln ändern; ohne Wahl gilt wie bisher die Kontoeinstellung. „Für dich“ und die Karten bleiben bei Stumm vollständig.
- Prüfung beim Einreihen (`PushTriggers.allowed`) und beim Senden (`PushDelivery`, auch für die iPhone-App), beide über `NotifyPolicy.allows`. E-Mail-Ereignismeldungen gibt es nicht, dort nichts geändert.
- Die drei alten Chat-Schalter sind in die Wahl eingegangen (Migration `FoldChatPrefsIntoProjectNotify`: abweichende Zeilen werden „Angepasst“, `chat_prefs` entfällt). `GET/PUT /v1/projects/{id}/chat/prefs` bleibt als Sicht für die Apple-App.
- PWA: Knopf „Mitteilungen: …“ im Projektkopf (Dialog), dieselbe Wahl im Chat-Reiter und in Einstellungen › Darstellung & Mitteilungen › „Mitteilungen je Projekt“ (Baum aller Projekte, Zeile klappt auf). Bilder (390/1280, hell/dunkel): `docs/screenshots/mitteilungen-projekt-a2d9d40e/`.
- Entscheidung: „Alles“ und „Angepasst“ gehen vor dem Kontoschalter der Projektarten, sonst wäre „Nur was mich betrifft“ bei ausgeschalteten Kontozuweisungen wirkungslos; „Stumm“ stummt auch @-Erwähnungen und an die Person gerichtete Fragen. Tagesüberblick, Bestätigungen und Assistent bleiben auf Kontoebene.
- Tests: `ProjectNotifyTests` 10/10 mit zwei Personen und einem Agenten über MCP (zuerst 12 Fehler, `docs/belege/mitteilungen-projekt-rot.md`), verwandte Suiten 393 grün, vitest 1452, svelte-check 0 Fehler, E2E `project-notify` 5/5 und `project-chat` 14/14.
- Nicht möglich: die 7-Tage-Auswertung der Mitteilungen des Teammitglieds (kein Zugriff auf das Live-System, die Outbox wird nach 3 Tagen geleert). „Projekt ruhen lassen“ (`3C50337B`) und Deploy-Meldungen (`70A95700`, `6F74579B`) gibt es auf `main` noch nicht; sie müssen die Wahl beim Einbau beachten (ADR 0053).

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

- Ziel (Lino 12.12.): „mehr und detaillierteren Überblick“ für Lino und ein Teammitglied; Richtung A (parallele Plätze) ist gewählt, dazu Bewegung und besondere Funktionen. **Nur Konzept und Prototyp, kein App-Code.**
- Stand (Konzept-Branch `konzept/pipeline-ablaufdiagramm` bis `bc352b6c` für `main` übernommen, kein PR): `docs/konzepte/pipeline-ablaufdiagramm.md` auf Richtung A umgeschrieben; Prototyp `design/pipeline-ablaufdiagramm/prototyp/index.html` (eine Datei, offline, Sichten Lino/Teammitglied, drei Detailstufen, neun Bewegungen mit Vorführung, Zeitraffer, Karte verfolgen, hell/dunkel, 390 px, reduzierte Bewegung); PDF 6 Seiten; zwei GIFs; Bilder in `bilder/`.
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

## Hinweise zur PWA-Werkzeugkette
- `shadcn-svelte init` ist ohne TTY nicht nutzbar (fragt Preset) und `svelte-kit` 3 erzeugt kein `tsconfig` für die CLI (`$app/tsconfig`). Workaround: `components.json` von Hand, `add` mit temporär vereinfachter `tsconfig.json`; `src/lib/utils.ts` (cn) von Hand. Neue Komponenten ebenso hinzufügen und Importe auf `.../index.js` setzen.
- pnpm nicht installiert; es wird npm verwendet.
