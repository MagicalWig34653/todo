# ADR 0054 – Ein Rückgängig für alle Aktionen: Stapel, Toast und Cmd+Z

Karte `0261A61C` (Lino 15.12.: „Zurück gilt nicht für offene Fragen. Das soll überall gelten. Und CMD + Z soll auch gehen.“).

## Kontext

Rückgängig gab es nur für Review-Entscheidungen (`POST /v1/tasks/{id}/review/undo`, 5 min, ADR 0027/0020) und für Brain-Vollmacht-Änderungen (eigenes Audit-Rückgängig). Beantwortete Fragen waren endgültig, ein Tastenkürzel fehlte, und jede Stelle hätte sich ein eigenes Toast gebaut.

## Entscheidung

- **Server-Rückgängig nur dort, wo es keinen Gegenaufruf gibt**, weil die Wirkung für andere sichtbar ist und der Server prüfen muss, ob schon darauf gehandelt wurde: Review-Entscheidung (vorhanden) und Antwort auf eine Frage (`POST /v1/questions/{id}/undo`, 30 s, nur die antwortende Person über REST, nicht bei Runner-Fragen und Brain-Antworten, nicht nach Aktivität eines Agenten seit der Antwort: `already_acted_on`). Die Frage wird `open`, die Karte kehrt nach „Frage offen“ zurück, Aktivität `question.answer_undone` und ein Chat-Hinweis machen es für den wartenden Agenten sichtbar; kein stilles Zurückdrehen. Kein neues Feld und keine Migration: Frist aus `answered_at`, „Agent hat gehandelt“ aus der Aktivitätsfolge wie beim Review.
- **Alle übrigen Aktionen** (Verschieben, Felder, Zuweisung, Labels …) werden mit einem **Gegenaufruf im Client** zurückgenommen, geprüft über die vorhandene Versionsprüfung (409 = „schon geändert, nichts zurückgenommen“). Sie melden sich mit `undoStack.offer({message, until, run})` an; es braucht keine neue Server-Schnittstelle.
- **Ein Stapel, ein Toast** (`web/src/lib/undoStack.svelte.ts`, `UndoToast.svelte`): oben die letzte Aktion mit Restzeit, ältere bleiben bis zum Ende ihrer eigenen Frist erreichbar. Schlägt ein Rückgängig fehl, bleibt der Eintrag (erneut versuchbar). Im großen Karten-Fenster (macht den Rest der Seite `inert`) trägt das Fenster ein eigenes Toast; Einträge mit eigener Leiste im Fenster (Review) erscheinen dort nicht doppelt.
- **Cmd+Z (Mac) / Strg+Z** nimmt den obersten Eintrag zurück. **Nie in Textfeldern** (`input` mit Texttyp, `textarea`, `select`, `contenteditable`, `role=textbox`): dort gilt das Rückgängig des Browsers. Wiederholen (Cmd+Shift+Z) ist bewusst nicht gebaut: Nach einem Rückgängig ist die ursprüngliche Eingabe weg, ein Wiederholen müsste sie neu abschicken.
- **Löschen bleibt endgültig** (kein Papierkorb; Server löscht hart). Rückgängig dafür braucht Soft-Delete und ist eine eigene Karte; bis dahin fragt die Oberfläche vorher nach. Aktionen mit Wirkung nach außen (Deploy, E-Mail, Agentenlauf, Widerruf von Passkeys, Sitzungen und Verbindungen) sind nicht zurücknehmbar und sagen das vorher.
- Apple-App: eigene Folgekarte (Mac: Bearbeiten > Widerrufen, iOS: Schütteln), nutzt dieselben Server-Schnittstellen.

## Folgen

- Handbuch 1.76.0, `contracts/command-center.yaml` 1.15.0 (`undoUntil` an `QuestionDTO`, additiv).
- Wer Antworten abholt, sollte in den ersten 30 s nicht von endgültigen Antworten ausgehen, wenn ein schneller Folgeschritt zählt (steht im Handbuch).
