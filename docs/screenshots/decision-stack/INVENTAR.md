# Selbstabnahme Entscheidungsstapel (Karte 8D7100AF, f-58d62e49)

Grundlage: Kartentext und Auftrag. Die Abnahme-Prüfliste, die HIG-Liste und der Befundbericht liegen auf dem Mac und wurden **nicht** gelesen.
Bilder in diesem Ordner, `*` = `handy-hell`, `handy-dunkel`, `rechner-hell`, `rechner-dunkel`. Anhang-IDs: noch keine (nichts hochgeladen).

| Zustand | Bild | Anhang-ID |
|---|---|---|
| Voll, „Für dich“ | `stapel-fuer-dich-*.png` | – |
| Voll, Projekt-Überblick | `stapel-projekt-*.png` | – |
| Leer | `zustand-leer-fuer-dich-*.png`, `zustand-leer-projekt-*.png` | – |
| Laden | `zustand-laden-fuer-dich-*.png`, `zustand-laden-projekt-*.png` | – |
| Fehler | `zustand-fehler-fuer-dich-*.png`, `zustand-fehler-projekt-*.png` | – |
| Ohne Recht (nur Lesen) | `zustand-nur-lesen-fuer-dich-*.png`, `zustand-nur-lesen-projekt-*.png` | – |

| Kriterium | Beleg |
|---|---|
| Karten mit Bild, Frage, Empfehlung; neueste oben; wartende Agents auf der Karte | `DecisionStackTests`, `decision-stack.spec.ts`, Bilder „Voll“ |
| Derselbe Stapel in „Für dich“ und im Projekt-Überblick | `decision-stack.spec.ts` (nur Projektkarten), Bilder „Voll“ |
| Wischen oder Tasten; Varianten sind die Tasten | `decision-stack.spec.ts`, `review-variants.spec.ts`; Wischen nur mit Maus geprüft, nicht mit Touch |
| „Später“ nur in der Ansicht | `decision-stack.spec.ts` (kein Schreibzugriff, nach Neuladen wieder neueste zuerst) |
| „Rückgängig“, Senden erst nach einigen Sekunden, auch für „Später“ | `decision-stack.spec.ts`, `decisionStack.test.ts`; Strg+Z im Browser, Cmd+Z nur im Unit-Test |
| Schütteln (iPhone) | nicht Teil dieses Auftrags (iPhone-Auftrag) |
| „Antworten“ schreibt an die richtige Karte | `decision-stack.spec.ts` |
| Hochladen, Löschen, Kosten nie per Wischen | `DecisionStackTests`, `decision-stack.spec.ts`; Erkennung über Stichwörter, Pläne immer |
| Ersetzt die Liste, nichts doppelt | alte Listen entfernt; Folge: keine Sammelfreigabe in der Web-App |
| Tastatur und Vorlesen | Tastatur im E2E; Vorlesen über Beschriftungen und Live-Region, **nicht mit Screenreader geprüft** |
| MCP mit den geltenden Rechten | `get_decision_stack`, `DecisionStackTests`; Antworten über die vorhandenen Werkzeuge |
| Vergleich mit Linos Entwurf | **offen** (Datei hier nicht lesbar) |
