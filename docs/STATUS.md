# Status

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

## 26.12.2026: „Für dich“ neueste zuerst (Karte `229A5A87`, f-48fa4710; Branch `brain/for-you-newest-first-229a5a87`, kein Deploy)

## 27.12.2026: iPhone-Vorladesignal für Fragen und Reviews (`48E56CE8`, f-de4f7d27)

- Server in `brain/push-prefetch-48e56ce8`: `aps.content-available: 1` bei `question` und `review` für C7C51871. Sichtbarer Alert, Texte und `showContent` wie bisher. Additiver APNs-Vertrag 1.9.0, siehe ADR 0021. Keine Migration und kein Deploy.
- Der Versandtest `PushTests.testQuestionAndReviewReachCollaboratorsButNotTheirAuthor` war zuerst rot, weil das Feld in beiden Nutzlasten fehlte (1 Test, 2 erwartete Fehler). Mit der Änderung sind lokal 67 Tests auf SQLite grün (`PushTests|SecurityAlarmTests|ProjectNotifyTests|AssignmentViewDataTests`). YAML und `git diff --check` sind grün.
- Stand: Code `a2b13bc95`, `main` aus PR #433 ohne Überschneidung im Server eingearbeitet. [PR #434](https://github.com/MagicalWig34653/todo/pull/434) dokumentiert den Linux-Prüfstand und die Übernahme nach `main`. Die ersten beiden gezielten MariaDB-Läufe erreichten beim Kompilieren das Speicherlimit der Test-VM. App-Test und Messung folgen mit C7C51871.


## 26.12.2026: Knöpfe wirken sofort, Teil A Web-App (Karte `AC2D6402`, f-a1c8ed67 und f-c7c88788; Branch `brain/resume-f-a1c8ed67`, kein Deploy)

- Abhaken, Status und Spalte, Zuständige, Titel und Text, Unteraufgaben, Labels, Kriterien, Termine, Zeitleiste, Kommentare, Reaktionen, Favorit und Mitteilungs-Schalter zeigen ihr Ergebnis sofort. Lehnt der Server ab, springt nur dieser Eintrag zurück.
- Code: `web/src/lib/instant.svelte.ts` (Baustein), `web/src/lib/taskChanges.ts` (Karten), `web/src/lib/pendingCards.ts`. Regeln und bewusst wartende Aktionen: `docs/ENTSCHEIDUNGEN.md`.
- 28.12. (Abnahme „Needs changes“ behoben): verlorene Antwort meldet nicht mehr „nicht gespeichert“ und legt nichts doppelt an; bei 200 % Schrift brechen die Knöpfe um; abgelehnter Projektname verschiebt die Liste nicht. Nachweis: `instant-actions.spec.ts` lokal 14/14, vitest 2816.
- 28.12. (Nachprüfung, N1): Schnelleingabe verliert bei verlorener Antwort Datum und Label nicht mehr still (`quickAddCreate.completeQuickTask`, `instant.Incomplete`; Test „a quick-add line with date, priority and label …“, erst rot).
- 27.12.: Hinweis liegt am unteren Rand. `speed.spec.ts` (Frage „Variante 1“) war schon auf main veraltet, seit „Für dich“ das Neueste zuerst zeigt (229A5A87): prüft jetzt „Variante 12“. Die main-Läufe von `e2e.yml` seit 12:58 UTC, die „success“ melden, haben die Browser-Prüfung übersprungen oder nur einen Spec gefahren.
- Tests: `web/tests/instant.test.ts`, `taskChanges.test.ts`, `instantRule.test.ts`; `web/e2e/instant-actions.spec.ts` (2 s Verzögerung, höchstens 100 ms bis zum Ergebnis, Ablehnung je Aktion). Gemessen am 27.12.2026: vorher 2.000 bis über 6.000 ms, danach höchstens 45 ms (39 Aktionen).
- Meilensteine (Anlegen, Zuordnen, Lösen) wirken seit 27.12. ebenfalls sofort.
- Termin und Priorität tragen keine Version: Nach dem Speichern liest sich deshalb auch die Projektseite hinter dem Kartenfenster neu (`workspace.refreshOpenProject`).
- Offen: Teil B (langsame Anfragen sichtbar machen, Server beschleunigen) und die iPhone-App sind eigene Aufträge.
