# Linux-Geräte: Programm und Schnittstelle zum Server

Stand: 26.12.2026. Das Programm liegt in `linux-node/`, der Vertrag in [`contracts/device-node.yaml`](../contracts/device-node.yaml), die Entscheidung in [ADR 0056](adr/0056-linux-geraeteprogramm.md). **Noch nicht in Todolino:** die Endpunkte unter `/v1/node`, die Auslieferung des Befehls unter `/node` und die Geräteseite (Teil 2).

## Ablauf

1. Todolino zeigt einen Befehl mit Einmalcode (einmal nutzbar, 10 Minuten):
   `curl -fsS https://todo.example.org/node | sh -s -- CODE --cpu 50 --ram 50 --disk 100 --when always`
2. Das Gerät zeigt die Grenzen und fragt „Weiter? [j/N]“. Erst bei „j“ wird der Code eingelöst.
3. In Todolino wird je Projekt gewählt, ob Tests und Builds dort laufen (neue Projekte: aus).
4. `sudo todolino-node status` zeigt Grenzen und laufende Aufgaben.
5. `sudo todolino-node remove` zeigt, was gelöscht wird und was bleibt, fragt nach, löscht und zählt nach. Laufende Aufgaben werden fertig; `--now` bricht sie ab, sie gehen zurück in die Warteschlange.

Voraussetzungen am Gerät: systemd mit cgroup v2, `python3`, `git`, `ip`, `mkfs.ext4`, freier Platz in Höhe der Platz-Grenze plus 5 GB.

## Was das Gerät anlegt

Ordner `/etc/todolino-node` (Zugang, nur für Root lesbar) und `/var/lib/todolino-node` (Arbeitslaufwerk), `/usr/local/bin/todolino-node`, die Einheiten `todolino-node.service` und `todolino.slice`, den Benutzer `todolino-job` ohne Anmeldung. Sonst nichts; kein offener Port.

## Aufgaben für Teil 2 (Server)

| Aufgabe | Worauf es ankommt |
|---|---|
| `GET /node` | Ausgabe von `linux-node/build-installer.sh <öffentliche Adresse>` |
| Code erzeugen | Geräte gehören zur ganzen Instanz (kein Besitzer wählbar); nur Verwalter; ein Linux-Gerät darf die Mac-Runner-Wege (`/v1/runner/...`) nicht nutzen |
| Gerätedaten | Grenzen, Rezepte, zuletzt gesehen, angehalten |
| Projektwahl | je Gerät und Projekt „Tests“, „Builds“; neue Projekte aus. „Agents“ erst zeigen, wenn das Starten dort geht. Kundenprojekte bleiben aus, bis sie angehakt sind |
| Aufträge | Warteschlange mit Lease (Heartbeat verlängert), `requeued` stellt zurück; Ausgabe durch den Geheimnis-Filter |
| Anhalten, Weiter, Not-Aus | `paused`, `command: "stopJobs"`; Not-Aus für alle Geräte |
| Entfernen | `command: "remove"`, danach `/v1/node/removed` anzeigen; bei ausgeschaltetem Gerät Token sofort sperren |
| Alles auch über MCP | gleiche Rechte wie in der Oberfläche |

## Prüfen

- Ohne Root und ohne Linux: `python3 -B -m unittest discover -s linux-node/tests`
- Echt, als Root auf einem Linux mit systemd (installiert und entfernt das Programm, fährt Volllast):
  `E2E_REPO=https://github.com/OWNER/REPO E2E_COMMIT=<gepushter Commit> sudo -E python3 -B -I linux-node/tests/e2e.py`
- In GitHub Actions: Workflow „Linux device program“.
