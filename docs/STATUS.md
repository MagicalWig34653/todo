# Status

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
