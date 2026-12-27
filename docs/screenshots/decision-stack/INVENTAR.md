# Selbstabnahme Entscheidungsstapel (Karte 8D7100AF, f-5b3e9306)

Bilder in diesem Ordner, `*` = `handy-hell`, `handy-dunkel`, `rechner-hell`, `rechner-dunkel`. Anhang: „Brain“ (keine Todolino-Anmeldung in diesem Lauf).

| Zustand | Bild | Anhang-ID |
|---|---|---|
| Voll, „Für dich“ | `stapel-fuer-dich-*.png` | Brain |
| Voll, Projekt-Überblick | `stapel-projekt-*.png` | Brain |
| Leer | `zustand-leer-fuer-dich-*.png`, `zustand-leer-projekt-*.png` | Brain |
| Laden | `zustand-laden-fuer-dich-*.png`, `zustand-laden-projekt-*.png` | Brain |
| Fehler | `zustand-fehler-fuer-dich-*.png`, `zustand-fehler-projekt-*.png` | Brain |
| Review im Projekt-Überblick, Handy | `ueberblick-handy-review.png` | Brain |
| Einblendung nach der Entscheidung, Handy | `einblendung-handy.png` | Brain |
| Löschanfrage, Handy | `loeschanfrage-projekt-handy.png` | Brain |
| Ohne Recht (nur Lesen) | `zustand-nur-lesen-fuer-dich-*.png`, `zustand-nur-lesen-projekt-*.png` | Brain |

| Kriterium | Beleg |
|---|---|
| Stapel in „Für dich“ und Projekt-Überblick, nacheinander entscheiden | `web/e2e/decision-stack.spec.ts` (echter Server, SQLite), Bilder „Voll“ |
| Wie die Vorlage: entscheiden, Später, Rückgängig, Antworten, „Danach“, „Gerade entschieden“ | `decision-stack.spec.ts`, Bilder „Voll“ |
| Wischen mit dem Finger auch auf Text und Bild | `decision-stack.spec.ts` (Touch-Ereignisse in Chromium; kein echtes iPhone) |
| Ohne Markierung nur Antippen; Hochladen, Löschen, Kosten nie per Wischen | `DecisionStackTests` (CI), `decision-stack.spec.ts` |
| Handy: erste Karte samt Tasten ohne Scrollen | `decision-stack.spec.ts`, `ueberblick-handy-review.png` |
| Überblick: nichts doppelt entscheidbar | `decision-stack.spec.ts` (Board-Karte verweist nur) |
| MCP zeigt dieselben Punkte mit geltenden Rechten | `DecisionStackTests` (CI) |
| Tastatur und Vorlesen | Tastatur im Browser-Test; **nicht mit Screenreader geprüft** |

Browser-Ablauf in der Zielumgebung: GitHub-Actions-Job `web-e2e-branch` (Server dieses Commits).
