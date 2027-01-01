# Kartenmodi: Schnittstelle für die Vergabe

Karte E0F78191, Stand 30.12.2026. Teil 1 (Todolino) speichert den Modus und prüft die Rechte. Teil 2 (Orchestrator, eigener Auftrag) hält Reihenfolge, Agentenzahl und Kontingentgrenze ein. Vertrag: `contracts/task-modes.yaml`.

## Modi

| `mode` | Bedeutung für die Vergabe |
| --- | --- |
| `normal` (Feld fehlt) | der Reihe nach |
| `fast` | vor allen normalen Karten |
| `zerg` | nächster freier Platz vor allem anderen, auch vor Prio 1; Laufendes wird nicht abgebrochen |

Regeln des Orchestrators bei `zerg`: bis zu 10 Agents, nur für wirklich unabhängige Teile (sonst einer mit Vorrang); höchstens 50 % des 5-Stunden-Kontingents je Karte, danach arbeitet ein Agent weiter und Lino bekommt Bescheid; Tests, Prüfungen und Freigaben bleiben (möglichst parallel); Speicher-, Platten- und GitHub-Mac-Grenzen gelten weiter.

## Lesen

- MCP `get_task_modes {}`: offene Karten mit Modus ungleich `normal`, **in Vergabereihenfolge** (Zerg zuerst, dann Schnellspur nach Priorität und Alter). Normale Karten folgen wie bisher.
- Jede Karte in `get_task`, `list_tasks` usw. trägt `mode` und, bei Zerg, `zerg`.
- Verschwindet die Zerg-Karte aus der Liste (beendet, erledigt, abgelöst), laufende Arbeit sauber zu Ende bringen, nichts Neues als Zerg starten.

## Melden

- MCP `report_zerg {id, agents?, quotaPercent?}` mit der Verbindung des Kontingent-Besitzers. Nur Gemessenes; Fehlendes wird nicht angezeigt. Jeder Aufruf ersetzt die vorigen Zahlen.
- Fehler: `not_zerg` (Karte ist nicht mehr Zerg: Melden beenden), `zerg_holder_only`, `invalid_report`.

## Setzen und Rechte (Server prüft)

- `fast`/`normal`: wer die Karte bearbeiten darf (MCP `set_task_mode`, REST `PUT /v1/tasks/{id}/mode`, PWA).
- `zerg` starten: nur der **Kontingent-Besitzer**, das ist derzeit das älteste Administratorkonto, und nur als angemeldete Person (PWA/App). MCP lehnt ab (`zerg_needs_person`), damit kein Agent Zerg von sich aus setzt.
- Eine laufende Zerg-Karte ändern oder beenden: nur der Kontingent-Besitzer (auch über dessen MCP-Verbindung).
- Höchstens eine Zerg-Karte: ein zweiter Start schiebt die erste auf `fast`; die Antwort auf diesen Start nennt sie in `movedToFast` (Titel nur, wenn die Person die Karte lesen darf).
- Erledigte Karten verlieren ihren Modus.
