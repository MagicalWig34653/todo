# Security-Gegenlesen: Einstellungen in 10 Seiten (`CA6A7FE4`, 05.12.2026)

Prüfer: Subagent `security-auditor` (nur lesend), Stand `6dc4d183`; Nachprüfung der Korrekturen auf `2a369a25`.
Umfang: Vollmacht und „Agenten-Zugriff“, Zugriff auf Verwaltungsabschnitte, Routing und Anker, Bestätigungsdialoge,
einmal angezeigte Geheimnisse, Entwürfe.

## Ergebnis der ersten Prüfung

Keine kritischen oder hohen Funde. Ohne Befund: Verwaltungsabschnitte für Nicht-Admins, Weiterleitungen und Anker
(kein Open Redirect, Anker per `CSS.escape`), Bestätigungsdialoge, einmal angezeigte Geheimnisse, Entwürfe.

| # | Schwere | Fund | Ursache | Behoben |
|---|---|---|---|---|
| 1 | mittel | Vollmacht, Verbindungen und Projektgruppen zeigten nach einer Änderung im Nachbarabschnitt den alten Stand; die Zustimmung zur Vollmacht konnte einen veralteten Projektumfang nennen, ein widerrufener Zugang blieb wählbar. | Die Abschnitte stehen jetzt gleichzeitig auf einer Seite. | `2a369a25`: gemeinsames Signal `ui.accessTick`, Vorschau wird neu berechnet, offene Rückfragen schließen. |
| 2 | niedrig | „Abbrechen“ im Protokoll setzte den Fokus auf den gleichen Eintrag im Abschnitt „Verbundene Apps“. | Doppeltes `data-undo-for` auf einer Seite. | `2a369a25`: Suche nur im eigenen Abschnitt. |

## Nachprüfung

Funde 1 und 2 behoben; keine Nachlade-Schleifen, Eingaben bleiben erhalten. Zwei niedrige Restpunkte, beide behoben in
`fab3ab31`:

| # | Schwere | Restpunkt | Behoben |
|---|---|---|---|
| 3 | niedrig | Scheiterte das Nachladen, blieb die Rückfrage zur Vollmacht offen und veraltet. | Rückfrage schließt sofort, der Ladefehler wird angezeigt. |
| 4 | niedrig | Eine nebenan gelöschte Gruppe blieb in der Auswahl eines offenen Verbindungseditors. | Auswahl wird beim Nachladen bereinigt. |

Offene Funde: keine.

## Tests (erst rot auf dem Stand vor der Korrektur)

- `web/e2e/settings-pages.spec.ts`: Änderung erreicht die Nachbarabschnitte (Fund 1), Ladefehler (3), gelöschte Gruppe (4).
- `web/e2e/connection-requests.spec.ts`: Fokus nach „Abbrechen“ im Protokoll (Fund 2).
