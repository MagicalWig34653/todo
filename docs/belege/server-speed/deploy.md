# Vier Deploy-Fälle (Karte 0192C7E4)

GitHub-Actions-Lauf 51412366377 (23.12.2026, grün), MariaDB 12.3, Wegwerf-Container. Alt: `sha-bf7d654`. Neu: Image aus Commit
`ff9a31fc`. Geprüft ist das Backend-Image mit seinen Umgebungsvariablen, so wie die Stack-Datei es startet.

| Fall | Ergebnis |
|---|---|
| Neuinstallation | bereit, `/v1/projects` 200, 32 Datenbankverbindungen |
| Einstellung ändern (`DB_CONNECTIONS=4`) | bereit, `/v1/projects` 200, 4 Datenbankverbindungen |
| Update vom alten Image | Projekt vorher angelegt (201), nach dem Update bereit und noch da |
| Rollback auf das alte Image, Datenbank schon migriert | bereit, Daten da, neues Projekt anlegbar (201) |

Stack-Datei selbst (lokal, `docker compose config` mit Platzhaltern für die Pflichtwerte): `deploy/swarm/stack.yaml` allein und
zusammen mit `stack.pinned.yaml` wird gerendert; ohne Wert steht `DB_CONNECTIONS` leer (Standard 32), mit 4 steht in jedem
Backend-Dienst 4. Nicht geprüft: `docker stack deploy` in einem Swarm. `deploy/swarm/config-extra.tsv` prüft CI
(`SettingsRegistryTSVTests`, `test-settings.sh`). Kein Server-Deploy.
