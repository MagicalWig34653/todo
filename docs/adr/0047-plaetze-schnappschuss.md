# ADR 0047: Plätze-Übersicht als Schnappschuss des Brain

Status: angenommen (Karte `2E48429F`, 02.12.2026). Erster Schritt, nur lesend.

## Kontext

Lino will die Frage „Was läuft gerade?“ live in Todolino beantworten: Claude-Plätze, Codex-Platz, Sofort-Platz, je Platz Projekt, Karte, Auftrag, Beginn, Frist, Lebenszeichen; freie und gesperrte Plätze (mit Grund); Kontingent im Kopf. Die Plätze gehören dem Orchestrator („Brain“), nicht Todolino. Er hat sie heute nur als Zähler (`brain-status`: `plaetze.grenze/belegt/frei`, `codex`) und als Wächter-Meldungen je Auftrag (`report_session_status`), nicht als Zeilen je Platz.

## Entscheidung

- Das Brain meldet seinen Zustand als **einen Schnappschuss je Konto** (`PUT /v1/seats`, MCP `report_seats`); Upsert, jeder Aufruf überschreibt. Lesen per `GET /v1/seats` und MCP `get_seats`. Vertrag: `contracts/seats.yaml`.
- Der Schnappschuss gehört dem schreibenden Konto und ist nur dort lesbar (ersetzt durch ADR 0049: Team-Mitglieder sehen eine gefilterte Fassung). Kein Projektbezug, keine Freigabe an andere; Karten- und Projektnamen darin sind Anzeigetexte des Brain.
- Texte laufen durch den Secrets-Filter, sind einzeilig und begrenzt; höchstens 24 Plätze, 1 Schreibvorgang je 5 s. Ungültiges: 400 `invalid_seats`.
- `stale` setzt der Server (älter als 15 Minuten); die PWA zeigt dann „Letzte Meldung vor …“ statt zu raten.
- Jede Meldung ändert das Live-Token (Live-Middleware); die PWA aktualisiert wie „Jetzt“ ohne Polling. Ein Platz-Schnappschuss löst bei `wait_for_events` keinen Hinweis aus (weder Karte noch Projekt).
- Eigene Tabelle `seat_snapshots` (eine Zeile je Konto, validiertes JSON als Text) statt einer Zeile je Platz: das Brain liefert ohnehin den ganzen Zustand, und es gibt keine Teilaktualisierungen oder Verläufe.

## Nicht Teil dieses Schritts

- Drag-and-drop (Zuweisen, Verschieben, Zurückziehen) und der Sofort-Platz als Ziel: eigene, additive Schritte (Zuweisung als Ereignis an das Brain; Gegenstück Vibecoding-Karte im Orchestrator). Ein Platz mit `kind: instant` wird schon angezeigt.
- Die Meldung durch das Brain selbst (Wächter ruft `report_seats` auf): Gegenstück im Orchestrator.
- Apple-Oberfläche (die Karte sagt „Nur PWA“).

## Folgen

Additiv: neue Tabelle, neue Endpunkte und MCP-Tools (`oauth-mcp.yaml` 1.27.0, Handbuch 1.65.0), keine Änderung bestehender Verträge. Auf Linux/MariaDB ist die Migration (`CreateSeatSnapshots`) noch ungeprüft außer durch die CI.
