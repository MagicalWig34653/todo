# Vier Deploy-Fälle (Karte 0192C7E4)

GitHub-Actions-Lauf 51492328055 (24.12.2026, grün) in einem Wegwerf-Swarm mit einem Knoten, MariaDB 12.3, mit den echten Skripten
`deploy/swarm/setup.sh`, `settings.sh` und `update.sh`. Alt: `sha-bf7d654`, neu: `sha-703bd8f` (veröffentlichte Images).

| Fall | Ablauf | Ergebnis |
|---|---|---|
| Neuinstallation | `setup.sh --answers-file … --non-interactive` | bereit, Projekt angelegt (201) |
| Einstellung ändern | `settings.sh --set DB_CONNECTIONS=4`, dann `update.sh --force` | bereit, Projekt noch da, 4 Datenbankverbindungen offen |
| Update vom alten Stand | alte Skripte installieren, neue `update.sh --tag` | `sha-bf7d654` -> `sha-703bd8f`, bereit, Projekt noch da |
| Rollback auf das alte Image, Datenbank schon migriert | `update.sh --tag sha-bf7d654` | bereit, Daten da, neues Projekt anlegbar (201) |

Die Verbindungszahl zählt offene Verbindungen; der Pool öffnet sie erst bei Bedarf (auch bei der Neuinstallation 4), sie belegt
also nicht allein die Grenze. Dabei gefunden und behoben: `update.sh` fragte nach dem Rollout `/health/ready` ohne Zeitlimit und
blieb hängen, wenn die öffentliche Adresse nicht antwortet. Kein Server-Deploy.
