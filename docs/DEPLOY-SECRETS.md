# Deploy-Vorlage: Geheimnisse eingeben statt Datei

Karte 7F49288E (Lino 9.12.2026: „Es geht mir um alle Secrets, auch Datenbank, und das soll in allen Projekten mit Deploy-Branch so sein“).
Das ist die **Vorlage** für Fleet, Formular-Backend, lab-hub, newsletter und Timetrack Backend. Betrifft `deploy/swarm/` (Swarm); kein Server-Deploy.

## Regeln

1. **Echte Geheimnisse** (DB-Passwort, SMTP-, S3-, API-Schlüssel, GitHub-Client-Secret) tippt man direkt ein: verdeckt mit Wiederholung im
   `setup.sh`/Menü, oder per stdin (`printf '%s' "$PW" | deploy/swarm/settings.sh --secret DB_PASSWORD`). Das Skript legt das Swarm-Secret
   selbst an. Kein Pfad, kein `docker secret create` von Hand. Werte stehen nie in Argumenten, Dateien oder Ausgaben.
2. **Zufallswerte** erzeugt `setup.sh` beim ersten Lauf selbst (`openssl rand`), niemand wird gefragt: Bootstrap-Token (hex 32 Byte, wird
   einmal angezeigt) und Konfigurationsschlüssel `SETTINGS_ENCRYPTION_KEY` (base64 32 Byte, nie angezeigt). Ein vorhandenes Secret bleibt
   bei jedem weiteren Lauf unverändert.
3. **Ändern = neuen Wert eingeben.** `settings.sh --secret KEY` (oder Menü „Geheimnis“) legt ein neues Secret mit versioniertem Namen an
   (`todo_db_password` → `todo_db_password_v2` → `_v3`), trägt den Namen in die Env-Datei ein und merkt den alten Namen in
   `<env-datei>.retire` vor. Ausgerollt wird mit „Anwenden“ oder `update.sh`; **erst nach erfolgreichem Rollout** entfernt `update.sh` das alte
   Secret. Scheitert das Update, rollt Swarm auf das alte Secret zurück, und das alte Secret ist noch da. Alte Secret-Namen aus dem Bestand
   (`todo_db_password` ohne Version) bleiben unverändert lesbar.
   - DB-Passwort: das Skript ändert nur das Secret. Das Passwort des Datenbankbenutzers in der MariaDB gehört vor dem Ausrollen auf denselben Wert
     (`ALTER USER … IDENTIFIED BY …`); die Meldung nach der Eingabe sagt das.
   - Konfigurationsschlüssel: wird nicht getippt und nicht stillschweigend rotiert (gespeicherte Geheimnisse wären sonst unlesbar), Ablauf in
     `docs/KONFIGURATION.md`.
4. **Mehrzeilige Schlüssel (.pem, .p8)** werden eingefügt, nie als Pfad angegeben: `setup.sh` bittet beim Push darum, den Text der `.p8`-Datei einzufügen
   (verdeckt, die END-Zeile beendet die Eingabe, auch ohne Zeilenumbruch; sonst einmal Strg-D); im Menü „Geheimnis“ geht dasselbe für `GITHUB_APP_PRIVATE_KEY` und `APNS_KEY`; auf der Kommandozeile per stdin
   (`settings.sh --secret APNS_KEY < AuthKey.p8`). Das Client-Secret der GitHub-App ist eine Zeile und wird wie ein Passwort eingetippt. Es gibt keine
   Option „aus Datei mit Pfad“ mehr (`--secret-file` und der Menüpunkt „GitHubSchluessel“ sind entfernt, ein Weg statt zwei). Nur für Automatisierung
   liest `setup.sh --non-interactive` den `.p8`-Text aus `APNS_KEY` oder `APNS_KEY_FILE` der Antwortdatei.
5. **Halb fertige Einrichtung** meldet sich in Klartext statt `parameter null or not set`:
   `Einrichtung unvollständig (DB_HOST, RP_ID fehlen in <Datei>): zuerst deploy/swarm/setup.sh ausführen, es übernimmt die vorhandenen Werte und ergänzt die fehlenden.`
   `update.sh` prüft das vor jedem Registry-Aufruf (Werte und Swarm-Secrets), `settings.sh` vor Secret-Änderungen und „Anwenden“, `setup.sh` zeigt es
   beim Start und fragt nur nach dem Fehlenden. Optionen ohne Wert (`--tag` ohne Tag) melden `Fehler: --tag braucht einen Wert (siehe --help).`
   Die `${…:?…}`-Prüfungen der Stack-Dateien haben deutsche Texte mit derselben Handlungsanweisung. Dasselbe gilt für Optionen ohne Wert
   (`need_value` in `settings.sh`, `setup.sh` und `update.sh`).
6. **Gescheiterte Migration** sagt, was passiert ist, zeigt die letzten Zeilen der Migration und nennt den nächsten Schritt: Passwort im Datenbankserver und im
   Secret auf denselben Wert bringen (`ALTER USER …`, `settings.sh --secret DB_PASSWORD`), dann `update.sh` erneut starten. Es wurde dann nichts ausgerollt.
7. **Menü `settings.sh`**: „Geheimnis“ steht als erster Eintrag im ersten Bild.

## Inventur der Variablen (Env-Datei, Menü, Secret-Liste)

Einordnung: **.env** = muss vor dem Start feststehen · **Oberfläche** = Verwaltung in der PWA (ADR 0025; ein nicht leerer Wert in der Env-Datei sperrt das Feld, bestehende
Werte werden beim ersten Start unverändert übernommen, `settings.sh --check` warnt) · **Code** = fester Standard im Programm · **ableitbar** · **Altlast**.

| Variable | Einordnung | Anmerkung |
|---|---|---|
| TODO_STACK, TODO_IMAGE_TAG, BACKEND_PORT, BACKEND_REPLICAS, BACKEND_CPU_LIMIT, BACKEND_MEMORY_LIMIT | .env | Stack-Parameter, vor `docker stack deploy` nötig |
| DB_HOST, DB_PORT, DB_NAME, DB_USER | .env | Verbindung zur externen MariaDB, vor dem Start nötig |
| DB_PASSWORD (Secret `DB_PASSWORD_SECRET`) | Geheimnis, eingeben | `--secret DB_PASSWORD`; Rotation versioniert |
| RP_ID, RP_ORIGIN | .env | Passkeys; RP_ID später nicht änderbar |
| OAUTH_ISSUER | ableitbar | leer = RP_ORIGIN; `setup.sh` schreibt denselben Wert explizit (harmlos) |
| PUBLIC_DOMAIN | ableitbar | nur Vorschlagswert für `setup.sh`, aus RP_ID abgeleitet |
| PUBLIC_BASE_URL | ableitbar | `update.sh` prüft sonst gegen RP_ORIGIN; selten gesetzt |
| AASA_APP_IDS, PASSWORD_LOGIN_ENABLED, INSTANCE_NAME, CLEANUP_INTERVAL_MINUTES, SYNC_RETENTION_DAYS, DEPLOY_PRIVATE_TARGETS, ASSISTANT_*, IDENTITY_*, LIVE_*, OUTBOUND_TARGET_PROTECTION | Oberfläche | ADR 0025; setup.sh schreibt nur AASA_APP_IDS und bei true PASSWORD_LOGIN_ENABLED (Erststart-Übernahme) |
| ATTACHMENT_STORAGE, ATTACHMENT_MAX_BYTES, S3_ENDPOINT, S3_BUCKET, S3_REGION | Oberfläche (setup schreibt bei s3) | Anhänge in der Datenbank sind Standard (ADR 0013) |
| S3_ACCESS_KEY, S3_SECRET_KEY | Geheimnis, eingeben | `--secret S3_ACCESS_KEY` / `S3_SECRET_KEY` |
| MAIL_ENABLED, SMTP_HOST, SMTP_SECURITY, SMTP_PORT, SMTP_USER, MAIL_FROM, MAIL_FROM_NAME | Oberfläche (setup schreibt bei Mail an) | |
| SMTP_PASSWORD | Geheimnis, eingeben | `--secret SMTP_PASSWORD` |
| APNS_ENABLED, APNS_KEY_ID, APNS_TEAM_ID, APNS_TOPIC, APNS_ENVIRONMENT | Oberfläche (setup schreibt bei Push an) | |
| APNS_KEY (.p8) | Geheimnis, mehrzeilig | Einfügen im Setup oder Menü, oder stdin (Regel 4) |
| GITHUB_APP_ENABLED, _ID, _SLUG, _CLIENT_ID | .env (settings.sh) | Overlay `stack.github.yaml` hängt davon ab |
| GITHUB_APP_INSTALLATION_ID, GITHUB_APP_REPOSITORIES | Altlast | nur Übergang für die eigenen Repositories ohne PWA (steht so im Beispiel) |
| GITHUB_APP_PRIVATE_KEY (.pem), GITHUB_APP_CLIENT_SECRET | Geheimnis | `--secret` (stdin) oder Menü „Geheimnis“ |
| ANTHROPIC_KEY_ENABLED, OPENAI_TTS_ENABLED, TODO_TTS_MONTHLY_LIMIT_CENTS | .env | binden Overlays ein |
| ANTHROPIC_KEY (Server: ANTHROPIC_API_KEY), OPENAI_KEY (OPENAI_API_KEY) | Geheimnis, eingeben | `--secret ANTHROPIC_KEY` / `OPENAI_KEY`; mit `*_ENABLED=true` |
| BOOTSTRAP_TOKEN | Zufall, automatisch | `setup.sh`, hex 32 Byte, einmal angezeigt |
| SETTINGS_ENCRYPTION_KEY (Secret `SETTINGS_KEY_SECRET`), SETTINGS_KEY_ENABLED | Zufall, automatisch | `setup.sh` ohne Frage; nur ausdrückliches `SETTINGS_KEY_ENABLED=false` schaltet ab |
| SETTINGS_KEY_PREVIOUS_SECRET | .env | nur während einer Schlüssel-Rotation |
| `*_SECRET` (Secret-Namen) | ableitbar | `<stack>_<name>`; wird nicht mehr abgefragt, die Rotation hängt `_v2`, `_v3` an |
| PLACEMENT_CONSTRAINTS, PLACEMENT_PREFERENCES, EXCLUDE_LABEL, PINNED_NODE, PINNED_REPLICAS, BACKEND_PINNED_PORT, DEPLOY_ALLOW_OWN_SERVER | .env | Stack-Platzierung/Sicherheit vor dem Start |
| DATABASE_DRIVER, WEB_ROOT (Image) | Code | im Stack/Image fest (`mariadb`, `/srv/web`) |
| RP_NAME | Code | Standardwert im Programm, nicht im Deploy |

Weitere Zufalls-Keys (Sitzungen, App-/interne Tokens) gibt es im Deploy nicht: sie entstehen im Programm und liegen in der Datenbank. Der Server liest nur
die in der Inventur genannten Variablen (`RuntimeEnvironment` in `Sources/`).

Startadresse `/`: das Image setzt `WEB_ROOT=/srv/web`, die Middleware liefert dort `index.html` (Test `WebRootTests.testIndexAtRootWithNoCache`; ohne PWA im Image
bliebe `/` 404, `testWithoutWebRootBehavesAsAPIOnly`). `setup.sh` prüft am Ende zusätzlich `GET /` auf HTTP 200 mit Seite. API- und Agenten-Clients bleiben
unverändert (reservierte Präfixe `v1`, `mcp`, `oauth`, `.well-known`, `health`, `docs`, `openapi`).

## Env-Datei: eine Vorlage, ein Ort (Lino 3.12./9.12., Karte 7F49288E)

- **Vorlage** `.env.example` im Wurzelordner (vorher `deploy/swarm/stack.env.example`). Aktiv stehen nur Werte, die vor dem Start feststehen müssen:
  `TODO_IMAGE_TAG`, `BACKEND_PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`. Alles andere ist auskommentiert; ein Wert mit festem Passwort oder
  Schlüssel steht nie darin. `RP_ID`, `RP_ORIGIN`, `OAUTH_ISSUER`, `AASA_APP_IDS` und `BACKEND_REPLICAS` schreibt `setup.sh` in die echte Datei
  (Einordnung wie in der Inventur), die Vorlage zeigt sie nur als Beispiel.
- **Echte Datei** `.env` im Wurzelordner (Modus 600, nicht im Git). `setup.sh`, `settings.sh` und `update.sh` nehmen sie ohne `--env`/`--env-file`.
- **Bestand:** gibt es keine `.env`, aber `deploy/swarm/stack.env`, wird sie weiter gelesen und geschrieben; jedes Skript nennt dann
  `mv <alt> <Wurzel>/.env`. Gibt es beide, gilt die `.env`. Nichts wird ungefragt verschoben.
- **Entwicklung** mit `compose.yaml` braucht keine `.env`: die Standardwerte stehen in `compose.yaml`. Die früheren Entwicklungs-Passwörter der Vorlage entfallen.
- Test: `scripts/test-env-vorlage.sh` (zuerst rot: `docs/belege/env-vorlage-rot.txt`), Regelprüfung `regelwerk_pruefen.py --arbeitsbaum`.
- Übernahme: `.env.example` (aus eurer Vorlage ableiten, nur Startwerte aktiv), `deploy/swarm/secrets.sh` (`env_default_file`, `env_default_note`), die drei Skripte
  (Standardpfad, `REPO_ROOT`), `.gitignore` und `deploy/branch/gitignore`, die Dateiliste in `deploy-branch.yml`, `scripts/test-env-vorlage.sh` samt CI-Schritt.

## Dateien für die Übernahme in die anderen Projekte

Stand: Diff `1454d55d~1..b9a89ca4` (alle Änderungen der Vorlage, auch der Nachbesserung), danach Nachbesserung 2 und 3 (Menü: Echo für die ganze Eingabe aus, `read_pem_input` in `secrets.sh`, Hinweis nach DB-Passwort, deutsche `update.sh`). Jede Datei einzeln übernehmen; ohne `scripts/swarm-deploy.sh` scheitert
jede Rotation an der Migration (der Migrationsdienst bekäme das neue Secret nicht).

Neu:
- `deploy/swarm/secrets.sh` (Helfer: `sec_next_name`, `sec_retire_add/run`, `env_incomplete_report`, `env_missing_secrets_report`, `need_value`, Zufallswerte)
- `scripts/test-secrets.sh`, `scripts/test-secrets-tty.sh` (echtes Terminal mit tmux)
- `docs/DEPLOY-SECRETS.md` (diese Datei), `docs/belege/deploy-secrets-wegwerf-swarm.md` (Mitschrift)

Geändert:
- `deploy/swarm/setup.sh`, `deploy/swarm/settings.sh`, `deploy/swarm/update.sh`
- `scripts/swarm-deploy.sh` (rotierte Secrets vor der Migration an den Migrationsdienst; deutsche Fehlermeldung bei gescheiterter Migration)
- `deploy/swarm/stack.yaml`, `stack.github.yaml`, `stack.mail.yaml`, `stack.pinned.yaml`, `stack.push.yaml`, `stack.s3.yaml`, `stack.settings-previous.yaml` (deutsche `:?`-Texte)
- `deploy/swarm/stack.env.example` → **entfällt**, ersetzt durch `.env.example` im Wurzelordner (siehe „Env-Datei“)
- `.github/workflows/ci.yml` (Test-Schritt), `.github/workflows/deploy-branch.yml` (Dateiliste enthält `secrets.sh`)
- `scripts/test-settings.sh`, `scripts/test-update.sh` (Fixtures: vollständige Env-Datei; Rotation; gescheiterte Migration)
- `docs/ENTSCHEIDUNGEN.md`, `docs/STATUS.md` (nur Todolino-eigene Doku, nicht übernehmen)

Gegenprobe vor der Übernahme: `git diff --name-only 1454d55d~1 b9a89ca4 -- deploy/swarm scripts/swarm-deploy.sh scripts/test-secrets.sh scripts/test-settings.sh scripts/test-update.sh .github/workflows` im Todolino-Repository (nur diese Pfade, sonst erscheinen fremde Änderungen) und jede Zeile gegen diese Liste abhaken. Spätere Änderungen an diesen Dateien kommen nach `b9a89ca4` dazu.

Projektspezifisch anzupassen: Liste der Pflichtwerte in `env_incomplete_report`, Secret-Namen in `env_missing_secrets_report` und `secret_ref`/`SECRET_INPUT_KEYS`
in `settings.sh`, Zufallsschlüssel in `setup.sh` (Fleet: `FLEET_TOTP_SECRET` gehört in die Zufallsliste).
