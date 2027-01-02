# Todolino: Deploy-Branch

Dieser Branch enthält nur, was für den Betrieb auf einem Docker-Swarm-Server nötig ist: Setup-, Update- und Einstellungsskripte (`settings.sh` samt Tabellen), die Stack-Dateien, Backup/Restore und die Betriebsdokumentation. Der Quellcode liegt auf dem Branch `main` (https://github.com/MagicalWig34653/todo).

**Dieser Branch wird automatisch erzeugt** (Workflow `deploy-branch.yml` auf `main`, ein Commit pro Änderung). Bitte hier nichts direkt ändern, Änderungen gehören nach `main`.

Das Backend-Image kommt fertig von `ghcr.io`, der Server braucht nur Docker (Swarm) und dieses Verzeichnis.

## Mit Docker Swarm

Externe MariaDB, Docker-Secrets. Eine Variante mit Docker Compose gibt es für Todolino nicht.

### Installation

```sh
git clone --branch deploy --depth 1 https://github.com/MagicalWig34653/todo.git
cd todo
deploy/swarm/setup.sh            # interaktiv; zuerst: deploy/swarm/setup.sh --dry-run
```

`setup.sh` fragt die Konfiguration ab, schreibt `.env` (Modus 600, nicht im Git), legt die Swarm-Secrets an, deployt und prüft Health und AASA-Endpunkt. Optionen: `setup.sh --help`.

## Projekteigenes

### Einstellungen

```sh
deploy/swarm/settings.sh                      # Menü (braucht whiptail oder dialog und Bash 4.4+)
deploy/swarm/settings.sh --list               # alle Variablen mit Wert, Default und Quelle
deploy/swarm/settings.sh --set KEY=VALUE      # prüft und speichert (mit Sicherung), rollt nie aus
deploy/swarm/settings.sh --check              # gesamte .env prüfen
```

`settings.sh` liest `config-registry.tsv`, `config-extra.tsv`, `config-help.tsv` und `.env.example` aus demselben Verzeichnis. Ausgerollt wird nur im Menü ("Anwenden") nach Bestätigung oder mit `update.sh`. Optionen: `settings.sh --help`.

### Backup und Restore

```sh
scripts/backup-db.sh NEUES_BACKUP_VERZEICHNIS
scripts/restore-db.sh BACKUP_VERZEICHNIS NEUE_RESTORE_DATENBANK
```

Details, Grenzen und die S3-Variante stehen in `docs/BETRIEB.md`. Hinweis: Verweise dort auf weitere Dokumente (z. B. `docs/ARCHITEKTUR.md`) zeigen auf Dateien, die nur auf `main` liegen.

## Danach

```sh
deploy/swarm/update.sh --dry-run   # zeigt, was passieren würde
deploy/swarm/update.sh
```

`update.sh` holt zuerst selbst die neuesten Betriebsdateien dieses Branches (nur den aktuellen Stand, eigene Änderungen bleiben) und startet sich neu. Danach läuft die Migration mit dem neuen Image und das Rolling Update. **Einmalig** bei einer Installation, die noch das alte `update.sh` hat: vorher `git pull --ff-only`.

```sh
deploy/swarm/update.sh --rollback      # zurück auf den Stand vor dem letzten Update, ohne Migration
deploy/swarm/update.sh --redeploy      # denselben Stand mit der aktuellen .env neu ausrollen
deploy/swarm/update.sh --skip-backup   # ohne Sicherung und ohne Nachfrage danach
```

`--rollback` und `--redeploy` brauchen GitHub nicht. `--rollback` ändert nur das Image: das Datenbankschema bleibt auf dem neueren Stand. Den vorigen Stand merkt sich `update.sh` in `.env` (`TODO_IMAGE_TAG_PREVIOUS`), also erst ab dem ersten Update mit diesem Skript.

**Sicherung:** Läuft die MariaDB als Container auf diesem Server (mit `MARIADB_ROOT_PASSWORD`), in `.env` `DB_CONTAINER=<Name>` setzen; dann sichert `update.sh` vor jedem Update nach `backups/db-<Zeit>` und bricht ab, wenn das scheitert. Sonst vorher selbst sichern (das Skript fragt danach).
