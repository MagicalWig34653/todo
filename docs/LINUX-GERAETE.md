# Linux-Geräte: Programm und Schnittstelle zum Server

Stand: 27.12.2026. Das Programm liegt in `linux-node/`, der Vertrag zum Gerät in [`contracts/device-node.yaml`](../contracts/device-node.yaml), der für Menschen und Agenten in [`contracts/devices.yaml`](../contracts/devices.yaml), die Entscheidung in [ADR 0056](adr/0056-linux-geraeteprogramm.md). Server, MCP und Web sind gebaut (Branch `brain/devices-linux-6c6fc1e0`, nicht gemergt: davor Sicherheitsprüfung).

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

## In Todolino

- Seite „Rechner“, Abschnitt „Eigene Geräte“ (nur Administratoren): einbinden, Projekte wählen, Grenzen senken, anhalten, weiter, Not-Aus, entfernen mit Vorschau und Nachzählen.
- Dasselbe über MCP (Scope `devices:write`). Test- und Build-Aufträge lassen sich bisher nur über MCP oder `POST /v1/devices/jobs` einreihen, nicht in der Oberfläche.
- Nur öffentliche Repositorys (Klonen ohne Anmeldung), aus der Repository-Verknüpfung des Projekts.
- Das Image liefert den Befehl unter `GET /node` aus (`NODE_INSTALLER_FILE`, Standard `/usr/share/todolino/install-node.sh`); `RELYING_PARTY_ORIGIN` steht im Befehl.

## Prüfen

- Ohne Root und ohne Linux: `python3 -B -m unittest discover -s linux-node/tests`
- Echt, als Root auf einem Linux mit systemd (installiert und entfernt das Programm, fährt Volllast):
  `E2E_REPO=https://github.com/OWNER/REPO E2E_COMMIT=<gepushter Commit> sudo -E python3 -B -I linux-node/tests/e2e.py`
- In GitHub Actions: Workflow „Linux device program“.
