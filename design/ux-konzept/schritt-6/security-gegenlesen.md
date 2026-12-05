# Security-Gegenlesen: Einstellungen in 10 Seiten (`CA6A7FE4`, 05.12.2026)

Prüfer: Subagent `security-auditor` (nur lesend), Stand `3ee6eeaa`; Nachprüfung der Korrekturen auf `48751af3`.
Umfang: Vollmacht und „Agenten-Zugriff“, Zugriff auf Verwaltungsabschnitte, Routing und Anker, Bestätigungsdialoge,
einmal angezeigte Geheimnisse, Entwürfe.

## Ergebnis der ersten Prüfung

Keine kritischen oder hohen Funde. Ohne Befund: Verwaltungsabschnitte für Nicht-Admins, Weiterleitungen und Anker
(kein Open Redirect, Anker per `CSS.escape`), Bestätigungsdialoge, einmal angezeigte Geheimnisse, Entwürfe.

| # | Schwere | Fund | Ursache | Behoben |
|---|---|---|---|---|
| 1 | mittel | Vollmacht, Verbindungen und Projektgruppen zeigten nach einer Änderung im Nachbarabschnitt den alten Stand; die Zustimmung zur Vollmacht konnte einen veralteten Projektumfang nennen, ein widerrufener Zugang blieb wählbar. | Die Abschnitte stehen jetzt gleichzeitig auf einer Seite. | `48751af3`: gemeinsames Signal `ui.accessTick`, Vorschau wird neu berechnet, offene Rückfragen schließen. |
| 2 | niedrig | „Abbrechen“ im Protokoll setzte den Fokus auf den gleichen Eintrag im Abschnitt „Verbundene Apps“. | Doppeltes `data-undo-for` auf einer Seite. | `48751af3`: Suche nur im eigenen Abschnitt. |

## Nachprüfung

Funde 1 und 2 behoben; keine Nachlade-Schleifen, Eingaben bleiben erhalten. Zwei niedrige Restpunkte, beide behoben in
`5b10d8c6`:

| # | Schwere | Restpunkt | Behoben |
|---|---|---|---|
| 3 | niedrig | Scheiterte das Nachladen, blieb die Rückfrage zur Vollmacht offen und veraltet. | Rückfrage schließt sofort, der Ladefehler wird angezeigt. |
| 4 | niedrig | Eine nebenan gelöschte Gruppe blieb in der Auswahl eines offenen Verbindungseditors. | Auswahl wird beim Nachladen bereinigt. |

Offene Funde: keine.

## Tests (erst rot auf dem Stand vor der Korrektur)

- `web/e2e/settings-pages.spec.ts`: Änderung erreicht die Nachbarabschnitte (Fund 1), Ladefehler (3), gelöschte Gruppe (4).
- `web/e2e/connection-requests.spec.ts`: Fokus nach „Abbrechen“ im Protokoll (Fund 2).

## Zweites Gegenlesen: Nachforderung „eine Zeile je Verbindung“ (05.12.2026)

Prüfer: Subagent `security-auditor` (nur lesend), Stand `e10963c3` (damals noch nicht committet).
Umfang: Vollmacht-Schalter und Bestätigungen je Zeile, Zustand zwischen den Zeilen, Nachladen über `ui.accessTick`,
widerrufene und verwaiste Vollmachten, Nicht-Admins, Restpunkte aus `5b10d8c6`.

Keine kritischen, hohen oder mittleren Funde. Die Restpunkte der ersten Prüfung gelten weiter als behoben.

| # | Schwere | Hinweis | Ergebnis |
|---|---|---|---|
| L1 | niedrig | Lädt die Liste der Verbindungen nicht, die Seite aber schon, könnte eine aktive Vollmacht in der Liste fehlen. | Nicht erreichbar: gleichzeitige gleiche Lesezugriffe teilen sich eine Anfrage (`web/src/lib/api.ts`), beide bekommen dieselbe Antwort. Scheitert sie, zeigt die Liste den Ladefehler mit „Erneut versuchen“. Kein Code geändert. |
| L2 | niedrig | Eine verspätete Projektvorschau könnte im Formular einer anderen Verbindung landen (`ProjectSelectionPicker.svelte`). | Nicht nachstellbar; ein Wächtertest in `web/e2e/settings-pages.spec.ts` hält das fest. Kein Code geändert. |

Offene Funde: keine.
