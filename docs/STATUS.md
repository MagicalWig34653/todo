# Status


## 26.12.2026: Knöpfe wirken sofort, Teil A Web-App (Karte `AC2D6402`, f-a1c8ed67 und f-c7c88788; Branch `brain/resume-f-a1c8ed67`, kein Deploy)

- Abhaken, Status und Spalte, Zuständige, Titel und Text, Unteraufgaben, Labels, Kriterien, Termine, Zeitleiste, Kommentare, Reaktionen, Favorit und Mitteilungs-Schalter zeigen ihr Ergebnis sofort. Lehnt der Server ab, springt nur dieser Eintrag zurück.
- Code: `web/src/lib/instant.svelte.ts` (Baustein), `web/src/lib/taskChanges.ts` (Karten), `web/src/lib/pendingCards.ts`. Regeln und bewusst wartende Aktionen: `docs/ENTSCHEIDUNGEN.md`.
- Tests: `web/tests/instant.test.ts`, `taskChanges.test.ts`, `instantRule.test.ts`; `web/e2e/instant-actions.spec.ts` (2 s Verzögerung, höchstens 100 ms bis zum Ergebnis, Ablehnung je Aktion). Gemessen am 27.12.2026: vorher 2.000 bis über 6.000 ms, danach höchstens 45 ms (39 Aktionen).
- Meilensteine (Anlegen, Zuordnen, Lösen) wirken seit 27.12. ebenfalls sofort.
- Termin und Priorität tragen keine Version: Nach dem Speichern liest sich deshalb auch die Projektseite hinter dem Kartenfenster neu (`workspace.refreshOpenProject`).
- Offen: Teil B (langsame Anfragen sichtbar machen, Server beschleunigen) und die iPhone-App sind eigene Aufträge.
