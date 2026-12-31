# Rechner-Ansicht und Messwerte der Geräte

Karte 4DB2D02B. Die Seite „Rechner“ (`/machines`) ersetzt die frühere Pipeline-Übersicht; `/pipeline` leitet dorthin weiter. Die Pipeline je Karte (Plan, Freigabe, Schritte) ist davon nicht betroffen.

## Zwei Quellen

| Was | Woher | Vertrag |
| --- | --- | --- |
| Welche Aufgabe läuft oder wartet wo | `report_seats`: `seats[].machine`, `queue[].machine` | `contracts/seats.yaml` 1.10.0 |
| Auslastung je Rechner | `report_machines` | `contracts/machines.yaml` |

Der Server misst selbst nichts. Ohne Meldung zeigt die Seite „unbekannt“; Werte, die älter als 15 Minuten sind, werden nicht mehr gezeigt.

## Ohne eigenen Rechner: „Läuft gerade“ (Karte 9584F344)

Meldet ein Konto keinen Rechner (`GET /v1/machines` liefert eine leere Liste), zeigt `/machines` statt „Rechner“ die Seite „Läuft gerade“; der Eintrag unter „Für dich“ heißt dann genauso. „Rechner“ steht nur da, wenn der Server einen Rechner gemeldet hat (je Konto im Browser gemerkt); solange das nicht bekannt ist, lädt die Seite als „Läuft gerade“ und bietet bei einem Fehler „Erneut versuchen“. Daten: `GET /v1/running-work` und `get_running_work` (`contracts/running-work.yaml`).

- Nur Projekte, die das Konto lesen darf; die Antwort hat kein Feld für Rechner, Konten oder Bearbeiter.
- „Braucht dich“: offene Rückfrage oder Prüfung, die dieses Konto beantworten darf und die es betrifft. „Wird geprüft“: Karte in Prüfung. „Wird gebaut“: in Arbeit mit Lebenszeichen in den letzten 30 Minuten.

## Messwerte melden

Nur über MCP, mit dem eigenen Scope `machines:write` (beim Verbinden unter „Rechner“ zu erlauben). Eine Verbindung, die nur Aufgaben bearbeiten darf, kann nichts über Rechner behaupten. Gelesen wird mit `get_machines` (Scope `tasks:read`) oder `GET /v1/machines`. Eine Verbindung ohne `tasks:read` bekommt nach dem Melden nur `{written, removed}` zurück, keine Angaben aus dem Konto.

```bash
curl -s "$TODOLINO_URL/mcp" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{
  "jsonrpc": "2.0", "id": 1, "method": "tools/call",
  "params": {"name": "report_machines", "arguments": {"machines": [
    {"key": "vm132", "cpuPercent": 41, "memoryUsedGB": 6, "memoryTotalGB": 16,
     "diskFreeGB": 41, "diskTotalGB": 200, "capabilities": ["docker", "swift"]},
    {"key": "github", "kind": "cloud", "slotsUsed": 5, "slotsTotal": 40}
  ]}}}'
```

- `key`: kleiner Buchstaben-/Ziffernname mit `-` (höchstens 40). `mac`, `github`, `vm132`, `vm133` haben Name und Art bereits; andere Schlüssel legen einen weiteren Rechner an. Höchstens 20.
- Nur Gemessenes senden. Jede Meldung ersetzt die genannten Rechner vollständig, andere bleiben. `remove: ["key"]` vergisst einen Rechner.
- Höchstens ein Schreibvorgang je Rechner und 5 Sekunden (`429 rate_limited`). Unlesbares ergibt `400 invalid_machines`, dann wird nichts geschrieben.
- Unter 10 GB oder 5 % freiem Platz sagt die Seite „Speicherplatz wird knapp“.
- `capabilities` (bis 20 Wörter) wird gespeichert und gelesen, die Oberfläche bietet dafür noch nichts an.

Die vier Standardrechner erscheinen erst, wenn das Konto Plätze oder Messwerte gemeldet hat; andere Konten sehen keine fremden Gerätenamen.

Das sendende Skript im Orchestrator ist ein eigener Folgeauftrag.

## Darstellung

- Ein Ding, ein Wort: Was auf einen freien Platz wartet, heißt oben, in der Legende und als Station „Wartet auf Platz“; was auf eine Person wartet, „Wartet auf Antwort“.
- Flussbild, Zahlen und Listen zählen als laufend: besetzte Plätze sowie Testläufe, Prüfungen und Einbauten, die auf einem genannten Rechner gerade laufen. Als „wartet auf Platz“ zählt nur, was die Station „Wartet auf Platz“ enthält. Alles andere (Warten auf eine Person, auf eine Prüfung oder auf eine Korrektur) steht nur bei den Stationen, auch wenn die Meldung einen Rechner nennt.
- Links im Flussbild stehen nur Projekte mit laufender oder auf einen Platz wartender Arbeit (Karte E75AC633). „Alle Projekte zeigen (n)“ darunter (n = alle Projekte der Meldung) blendet die übrigen ein, „Nur aktive Projekte zeigen“ wieder aus. Ein gewähltes Projekt bleibt, solange die Seite offen ist, auch wenn seine Arbeit endet. Zahlen, Stationen und „Wartet auf dich“ zählen unverändert alles. Mit dem Filter „Wartet auf mich“ stehen alle Projekte im Bild, die auf die Person warten, auch ohne laufende Arbeit; der Knopf erscheint nur, wenn es etwas ein- oder auszublenden gibt.
- Leere Ansicht: erklärt den nächsten Schritt und führt zu `/settings/agent-access#mcp` („Verbindung einrichten“).
- Große Schrift (200 %) am Handy: Flussbild als eine Liste ohne Linien, Balken der Rechner-Karten unter Name und Wert, Zeit unter der Aufgabe. Prüfung: `web/e2e/machines.spec.ts`.

## Inventar: alte Pipeline-Übersicht → Rechner-Ansicht

| Alt (`PipelineOverview.svelte`) | Neu |
| --- | --- |
| Menüpunkt „Pipeline“, Adresse `/pipeline` | Menüpunkt „Rechner“, `/machines`; `/pipeline` leitet weiter |
| Überschrift, Stand, „Letzter Stand“-Hinweis, Ladefehler mit „Erneut versuchen“ | Kopf der Seite, gleich |
| Kartensuche mit Treffern | Kopf der Seite, gleich |
| „Wartet auf mich“-Filter | Kopf der Seite, gleich |
| Verweis „Jetzt“ | Kopf der Seite, gleich |
| Zahlen unterwegs/läuft/hängt/wartet auf dich | Zahlen im Flussbild: laufen, warten, heute fertig; „hängen“ und „für dich“, sobald es welche gibt |
| Projektfilter (Chips) | Projekt im Flussbild antippen (Projekte ohne laufende Arbeit über „Alle Projekte zeigen“); „Alle anzeigen“ |
| Stationsdiagramm Bereit (jetzt „Wartet auf Platz“), In Arbeit, Wartet (jetzt „Wartet auf Antwort“), Test, Abnahme, Einbau, Version, Im Einsatz | „Stand der Aufträge“: je Station eine Taste mit Zahl, Belegung, Stau mit Grund, „Wartet auf dich“ |
| Stationsblatt mit Warteschlange, „Sofort starten“, Ziehen auf den Sofort-Platz, Plätzen, Prüfungen, Testläufen | dasselbe Blatt, geöffnet über die Stationstaste |
| Veröffentlichungen, Versionen, „Läuft bei dir“ | Stationsblätter „Version“ und „Im Einsatz“ |
| Brain-Aufträge | Aufklappbereich „Deine Aufträge ans Brain“ |
| Nacharbeit (Rückweg) | Block unter den Stationen |
| „Wartet auf dich“, „Neu seit deinem Besuch“, „Alles als gesehen markieren“ | unten auf der Seite, gleich |
| Fliegende Karten und Tor-Animation | entfallen (Linos Ja: Flow-Ansicht ganz ersetzen) |
