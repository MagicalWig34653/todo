# Abnahme im Wegwerf-Swarm: Deploy-Geheimnisse (Karte 7F49288E)
Mitschrift vom 10.12.2026. Wegwerf-Swarm in `docker:29-dind`, externe MariaDB als Container. Kennwörter und Schlüssel erscheinen nicht (Eingabe versteckt, Übergabe nur per stdin). Ausgaben sind gekürzt auf 230 Zeichen je Zeile.

## 1. Frisches Setup

```
spawn deploy/swarm/setup.sh --env-file /tmp/wg/stack.env

[00:00] == Schritt 1: Voraussetzungen prüfen
[00:00] Docker Swarm ist auf diesem Host nicht aktiv.
'docker swarm init' jetzt ausführen (macht diesen Host zum Swarm-Manager)? [j/N] j
Advertise-Adresse für den Swarm (IP oder Interface, leer = automatisch): 
[00:00] Swarm initialisiert.

[00:00] == Schritt 2: Stack und Image

Der Stack-Name bestimmt die Namen der Dienste (<name>_backend, <name>_migrate).
Stack-Name [todo]: 
[00:00] Suche das neueste Image-Tag auf ghcr.io ...
[00:00] Registry: ghcr.io, repository magicalwig34653/todo-backend
[00:02] edge = sha256:8e45215223a0e0d94ab2aa01f9b5015117f989abfd2da256c15de73a0f722c93
[00:03] edge was built from commit 772b44b -> sha-772b44b (verified)

Empfohlen: ein fest gepinntes sha-<commit>- oder Versions-Tag statt 'edge'.
Image-Tag (ghcr.io/magicalwig34653/todo-backend) [sha-772b44b]: sha-e701a16

[00:03] == Schritt 3: Öffentliche Adresse, Passkeys und Anmeldung

Unter dieser Domain erreichen Browser und Apps die API (TLS und Reverse Proxy liegen außerhalb dieses Stacks).
Öffentliche Domain [todo.linolaske.de]: todo.example.test

RP_ID bindet die Passkeys an die Domain und kann später nicht ohne Verlust der Passkeys geändert werden.
WebAuthn RP_ID (nackte Domain) [todo.example.test]: 
WebAuthn RP_ORIGIN (genauer Browser-Origin) [https://todo.example.test]: 

Die Apps liegen unter <TeamID>.<BundleID>; der Server liefert sie unter /.well-known/apple-app-site-association (webcredentials).
Apple Team ID für Passkeys in den Apps (leer = AASA-Endpunkt aus) [J2DU2P47XW]: 
Bundle-IDs (kommagetrennt) [de.linolaske.todo,de.linolaske.todo.mac]: 

Passkeys sind der Standard. true schaltet serverseitig die Passwort-Anmeldung frei; für Produktion empfohlen: false.
Passwort-Anmeldung zusätzlich zu Passkeys erlauben (true/false) [false]: 

[00:03] == Schritt 4: Ingress-Port, Replikate und Ressourcen
Veröffentlichter Port auf den Swarm-Knoten (Reverse Proxy zeigt hierauf) [38080]: 38480

Mindestens 2 erlauben unterbrechungsfreie Rolling Updates (start-first).
Anzahl API-Replikate [3]: 2
CPU-Limit je Replikat (0 = unbegrenzt) [0]: 
Speicher-Limit je Replikat, z. B. 512M (0 = unbegrenzt) [0]: 

[00:03] == Schritt 5: Externe MariaDB
Die Datenbank ist extern (nicht Teil des Stacks) und muss von allen Swarm-Knoten erreichbar sein.
DB_HOST []: 172.17.0.2
DB_PORT [3306]: 
DB_NAME [todo]: 
DB_USER [todo]: 

[00:03] == Schritt 6: Speicher für Anhänge
Anhänge und Screenshots liegen standardmäßig in der Datenbank (Tabelle attachment_blobs); ein S3-Dienst ist nicht nötig.

database = in der MariaDB (kein weiterer Dienst, Sicherung mit der Datenbank). s3 = externer S3-kompatibler Bucket (optional).
Anhänge speichern in: database (Standard) oder s3 [database]: 

Standard 10 MiB. Der Reverse Proxy muss Uploads dieser Größe zulassen; Datenbank: max_allowed_packet mindestens 2 MiB (Standard 16 MiB reicht).
Größtes erlaubtes Anhang-Volumen je Datei in Bytes [10485760]: 
Das Bootstrap-Token (erstes Administrator-Konto) erzeugt dieses Skript zufällig; es wird nicht abgefragt.

[00:03] == Schritt 7: Push-Benachrichtigungen (APNs, optional)
Push für die iOS-/macOS-App (Erinnerungen, Rückfragen, Reviews). Ohne Push bleibt alles wie bisher; Anleitung: docs/PUSH-EINRICHTUNG.md.
Push aktivieren? [j/N] n

[00:03] == Schritt 8: E-Mail-Versand (optional)
E-Mail für Recovery-Codes, Adressbestätigung und Test-Mail. Ohne Mail bleibt alles wie bisher; Anleitung: docs/MAIL-EINRICHTUNG.md.
E-Mail-Versand aktivieren? [j/N] n

[00:03] == Schritt 9: Konfigurationsschlüssel (optional)
Administratoren können Einstellungen in der PWA ändern (Einstellungen > Verwaltung). Geheimnisse wie SMTP-Passwort, APNs-Schlüssel oder S3-Schlüssel
speichert der Server dann verschlüsselt in der Datenbank. Der Schlüssel liegt als Docker-Secret (zufällig erzeugt, 32 Byte). Anleitung: docs/KONFIGURATION.md.
[00:03] Konfigurationsschlüssel: wird zufällig erzeugt (Secret 'todo_settings_key'), nicht abgefragt; ein vorhandenes Secret bleibt unverändert.

[00:03] == Schritt 10: Secrets
Datenbank-Passwort für Secret 'todo_db_password' (Eingabe wird nicht angezeigt): 
Datenbank-Passwort für Secret 'todo_db_password' (Wiederholung): 

[00:03] == Schritt 11: Verbindungsprüfungen
Datenbank jetzt auf Erreichbarkeit prüfen? [J/n] 
[00:03] Datenbank: mariadb:12.3 Wegwerf-Container, 'select 1' gegen 172.17.0.2:3306/todo ...
[00:03] Datenbank erreichbar, Anmeldung erfolgreich.

[00:03] == Schritt 12: Zusammenfassung
Stack:             todo
Image:             ghcr.io/magicalwig34653/todo-backend:sha-e701a16
Domain / RP_ID:    todo.example.test / todo.example.test
RP_ORIGIN:         https://todo.example.test
OAUTH_ISSUER:      https://todo.example.test
AASA_APP_IDS:      J2DU2P47XW.de.linolaske.todo,J2DU2P47XW.de.linolaske.todo.mac
Passwort-Login:    false
Port / Replikate:  38480 / 2 (CPU-Limit 0, Speicher-Limit 0)
MariaDB:           todo@172.17.0.2:3306/todo
Anhänge:           database, Limit 10485760 Bytes
Push (APNs):      aus
E-Mail:            aus
Konfig-Schlüssel:  ja, Secret todo_settings_key (wird zufällig erzeugt)
Env-Datei:         /tmp/wg/stack.env (Modus 600)
Secret todo_db_password             wird angelegt
Secret todo_bootstrap_token         wird angelegt (zufällig erzeugt, wird einmal angezeigt)
Secret todo_settings_key            wird angelegt
Danach: Migration (scripts/swarm-deploy.sh), Rolling Update, Health- und AASA-Prüfung.
Sichern Sie vor einem Update einer bestehenden Installation die Datenbank (scripts/backup-db.sh).
Mit diesen Einstellungen fortfahren? [j/N] j

[00:03] == Schritt 13: Env-Datei schreiben
[00:03] Env-Datei geschrieben: /tmp/wg/stack.env (Modus 600)

[00:03] == Schritt 14: Secrets anlegen
[00:03] Secret 'todo_db_password' angelegt.
[00:03] Secret 'todo_bootstrap_token' angelegt.
[00:04] Secret 'todo_settings_key' angelegt.

  ======================================================================
  BOOTSTRAP-TOKEN (wird nur jetzt einmal angezeigt, jetzt notieren):

      2ac83715fe21bf5b713a24d52854fed911c589fb9a7f38acc7a5d08a895e01bd

  Es steht danach nur noch im Swarm-Secret 'todo_bootstrap_token'.
  ======================================================================

[00:04] == Schritt 15: Deploy (Migration, dann Rollout)
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Creating network todo_internal
Creating config todo_healthcheck
Creating service todo_migrate
Creating service todo_backend
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Updating service todo_backend (id: awlhao6o0xsh3vbj939p1i87i)
Updating service todo_migrate (id: x8cqto50ka9c7tiujvgcfj5hw)
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.

[00:13] == Schritt 16: Rollout abwarten
[00:13] update=none replicas=0/2
[00:22] update=none replicas=2/2
[00:22] Rollout completed.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 3 seconds ago
todo_backend.2   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 3 seconds ago

[00:22] == Schritt 17: Prüfung: Health und AASA
[00:37] WARNUNG: GET https://todo.example.test/health/ready nicht erfolgreich
[00:37] GET http://127.0.0.1:38480/health/ready -> 200
[00:37] WARNUNG: über die öffentliche Domain nicht erreichbar, nur über den Ingress-Port des Knotens: DNS, TLS und Reverse Proxy prüfen.
[00:38] Startadresse /: 200 mit Seite (Oberfläche erreichbar).
[00:38] AASA: 200 mit webcredentials (http://127.0.0.1:38480).

Nächste Schritte
  1. App öffnen: https://todo.example.test
  2. Erstes Administrator-Konto mit Passkey registrieren und das Bootstrap-Token eingeben
     (Secret 'todo_bootstrap_token'). Danach ist das Token wirkungslos; das Secret wird vom Stack noch
     referenziert und bleibt bestehen.
  3. Reverse Proxy/TLS auf Port 38480 der Swarm-Knoten zeigen lassen; /.well-known/ ohne Redirect durchreichen.
  4. Backups einrichten: scripts/backup-db.sh (Datenbank, enthält die Anhänge; bei S3 zusätzlich Bucket-Sicherung, docs/BETRIEB.md).
  5. Updates: deploy/swarm/update.sh --env-file /tmp/wg/stack.env
  Hinweis: Dieses Skript hat den Swarm initialisiert ('docker swarm leave --force' macht das rückgängig).
[00:38] Fertig nach 00:38.
```

## 2. Datenbank-Passwort ändern (Rotation v2)

```
$ deploy/swarm/settings.sh --env /tmp/wg/stack.env --secret DB_PASSWORD   # Wert Neues-Passwort-2 per stdin (Terminal: verdeckt mit Wiederholung)
Neuer Wert gespeichert als Secret 'todo_db_password_v2' (Env-Datei nennt jetzt dieses). Wirksam wird er beim nächsten Rollout (Menü "Anwenden" oder update.sh); das alte Secret 'todo_db_password' wird danach automatisch entfernt. E
Sicherung: /tmp/wg/stack.env.bak.20261210-224426
Gespeichert: /tmp/wg/stack.env. Die Änderung ist nicht ausgerollt; sie wirkt erst nach dem nächsten Rollout (Menü "Anwenden" oder update.sh).
rc=0
$ docker secret ls
todo_bootstrap_token
todo_db_password
todo_db_password_v2
todo_settings_key
$ grep DB_PASSWORD_SECRET /tmp/wg/stack.env; cat stack.env.retire
DB_PASSWORD_SECRET=todo_db_password_v2
todo_db_password
$ (MariaDB selbst: ALTER USER todo auf das neue Passwort)
rc=0
$ deploy/swarm/update.sh --env-file /tmp/wg/stack.env --tag sha-e701a16 --force --yes
[00:01] == Step 1/6: Find the newest image tag
[00:01] Using the tag from --tag: sha-e701a16
Stack:     todo
Env file:  /tmp/wg/stack.env
Current:   ghcr.io/magicalwig34653/todo-backend:sha-e701a16
New:       ghcr.io/magicalwig34653/todo-backend:sha-e701a16
Live:      todo_backend runs sha-e701a16
Was ist neu (sha-e701a16 -> sha-e701a16):
  - keine für Nutzer sichtbaren Änderungen (nur Tests, CI, Doku oder Merges)
[00:03] == Step 2/6: Confirm
[00:03] Confirmation skipped (--yes).
[00:03] == Step 3/6: Take the deployment lock and check again
[00:03] Deploy-Sperre todo_deployment-lock gehalten.
[00:03] == Step 4/6: Write the new tag into /tmp/wg/stack.env
[00:03] Wrote TODO_IMAGE_TAG=sha-e701a16 (backup: /tmp/wg/stack.env.bak).
[00:03] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Migration failed: p6bdqey3t8zqif7cixqwirx48
[00:11] error: scripts/swarm-deploy.sh failed (exit 1).
[00:11] Env-Datei aus /tmp/wg/stack.env.bak zurückgespielt (TODO_IMAGE_TAG=sha-e701a16); es wurde nichts ausgerollt oder das Deploy ist gescheitert.
$ docker secret ls (nach erfolgreichem Rollout)
todo_bootstrap_token
todo_db_password
todo_db_password_v2
todo_settings_key
$ cat stack.env.retire (leer = erledigt)
todo_db_password
---
$ docker service inspect todo_backend (Secret-Quelle)
todo_bootstrap_token todo_db_password todo_settings_key 
$ curl http://127.0.0.1:38480/health/ready
200
$ deploy/swarm/update.sh --env-file /tmp/wg/stack.env --tag sha-e701a16 --force --yes   # zweiter Versuch nach dem Fix
[00:02] Wrote TODO_IMAGE_TAG=sha-e701a16 (backup: /tmp/wg/stack.env.bak).
[00:02] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Updating service todo_backend (id: awlhao6o0xsh3vbj939p1i87i)
Updating service todo_migrate (id: x8cqto50ka9c7tiujvgcfj5hw)
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Updating service todo_backend (id: awlhao6o0xsh3vbj939p1i87i)
Updating service todo_migrate (id: x8cqto50ka9c7tiujvgcfj5hw)
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.
[00:10] == Step 6/6: Watch the rollout and check the result
[00:10] update=none replicas=3/2
[00:13] update=none replicas=2/2
[00:13] Rollout completed.
[00:13] Altes Secret 'todo_db_password' entfernt.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 4 seconds ago
todo_backend.2   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 27 minutes ago
[00:13] GET https://todo.example.test/health/ready -> curl: (6) Could not resolve host: todo.example.test
not ready yet
[00:13] Done in 00:13.
$ docker secret ls (nach erfolgreichem Rollout)
todo_bootstrap_token
todo_db_password_v2
todo_settings_key
$ cat stack.env.retire (leer = erledigt)
---
$ docker service inspect todo_backend (Secret-Quelle)
todo_bootstrap_token todo_db_password_v2 todo_settings_key 
$ curl http://127.0.0.1:38480/health/ready
200
```

## 3. Update des Bestands

```
$ deploy/swarm/update.sh --env-file /tmp/wg/stack.env --yes   # Update des Bestands auf das neueste Image
  - Chat 10b: Doku, Entscheidung, E2E-Korrekturen, Bilder (7337b23)
  - Chat 10b: Ende-zu-Ende mit echtem Runner und echter claude-CLI (02c8396)
  - Chat 10b: Assistent in der Seitenleiste über den Runner (Server, PWA, Vertrag, ADR 0051) (2eb258b)
  - … und 24 weitere
[00:04] == Step 2/6: Confirm
[00:04] Confirmation skipped (--yes).
[00:04] == Step 3/6: Take the deployment lock and check again
[00:04] Deploy-Sperre todo_deployment-lock gehalten.
[00:04] == Step 4/6: Write the new tag into /tmp/wg/stack.env
[00:04] Wrote TODO_IMAGE_TAG=sha-772b44b (backup: /tmp/wg/stack.env.bak).
[00:04] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Updating service todo_backend (id: awlhao6o0xsh3vbj939p1i87i)
Updating service todo_migrate (id: x8cqto50ka9c7tiujvgcfj5hw)
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.
[00:18] == Step 6/6: Watch the rollout and check the result
[00:18] update=updating replicas=2/2
[00:24] update=updating replicas=3/2
[00:30] update=updating replicas=2/2
[00:36] update=updating replicas=3/2
[00:39] update=updating replicas=2/2
[01:41] update=completed replicas=2/2
[01:41] Rollout completed.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-772b44b   Running about a minute ago
todo_backend.2   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-772b44b   Running about a minute ago
[01:41] GET https://todo.example.test/health/ready -> curl: (6) Could not resolve host: todo.example.test
not ready yet
[01:41] Done in 01:41.
$ docker secret ls
todo_bootstrap_token
todo_db_password_v2
todo_settings_key
$ docker service ps todo_backend
todo_backend.1 ghcr.io/magicalwig34653/todo-backend:sha-772b44b Running about a minute ago
todo_backend.2 ghcr.io/magicalwig34653/todo-backend:sha-772b44b Running about a minute ago
$ curl /health/ready und /
200 200
```

## 4. Rollback bei falschem Passwort

```
$ printf Falsches-Passwort | deploy/swarm/settings.sh --env /tmp/wg/stack.env --secret DB_PASSWORD   # absichtlich falsch (DB nicht angepasst)
Neuer Wert gespeichert als Secret 'todo_db_password_v3' (Env-Datei nennt jetzt dieses). Wirksam wird er beim nächsten Rollout (Menü "Anwenden" oder update.sh); 
Sicherung: /tmp/wg/stack.env.bak.20261210-231306
Gespeichert: /tmp/wg/stack.env. Die Änderung ist nicht ausgerollt; sie wirkt erst nach dem nächsten Rollout (Menü "Anwenden" oder update.sh).
$ docker secret ls
todo_bootstrap_token
todo_db_password_v2
todo_db_password_v3
todo_settings_key
$ deploy/swarm/update.sh --env-file /tmp/wg/stack.env --tag sha-772b44b --force --yes
Was ist neu (sha-772b44b -> sha-772b44b):
  - keine für Nutzer sichtbaren Änderungen (nur Tests, CI, Doku oder Merges)
[00:02] == Step 2/6: Confirm
[00:02] Confirmation skipped (--yes).
[00:02] == Step 3/6: Take the deployment lock and check again
[00:02] Deploy-Sperre todo_deployment-lock gehalten.
[00:02] == Step 4/6: Write the new tag into /tmp/wg/stack.env
[00:03] Wrote TODO_IMAGE_TAG=sha-772b44b (backup: /tmp/wg/stack.env.bak).
[00:03] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Since --detach=false was not specified, tasks will be created in the background.
In a future release, --detach=false will become the default.
Updating service todo_backend (id: awlhao6o0xsh3vbj939p1i87i)
Updating service todo_migrate (id: x8cqto50ka9c7tiujvgcfj5hw)
Migration failed: texcrehycsam4510bch6eylc3
[00:10] error: scripts/swarm-deploy.sh failed (exit 1).
[00:10] Env-Datei aus /tmp/wg/stack.env.bak zurückgespielt (TODO_IMAGE_TAG=sha-772b44b); es wurde nichts ausgerollt oder das Deploy ist gescheitert.
update.sh rc=

--- Zustand nach dem gescheiterten Update: Swarm hat selbst auf das alte Secret zurückgerollt (update state rollback_completed)
Service-Secrets: todo_bootstrap_token todo_db_password_v2 todo_settings_key ; Health 200; altes Secret v2 noch vorhanden
$ richtiges Passwort erneut eingeben und ausrollen (Reparatur)
Neuer Wert gespeichert als Secret 'todo_db_password_v4' (Env-Datei nennt jetzt dieses). Wirksam wird er beim nächsten Ro
Sicherung: /tmp/wg/stack.env.bak.20261210-231435
Gespeichert: /tmp/wg/stack.env. Die Änderung ist nicht ausgerollt; sie wirkt erst nach dem nächsten Rollout (Menü "Anwen
[00:10] == Step 6/6: Watch the rollout and check the result
[00:10] update=none replicas=3/2
[00:13] update=none replicas=2/2
[00:13] Rollout completed.
[00:13] Altes Secret 'todo_db_password_v2' entfernt.
[00:13] Altes Secret 'todo_db_password_v3' entfernt.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-772b44b   Running 3 minutes ago
todo_backend.2   5b33d40cfb7a   ghcr.io/magicalwig34653/todo-backend:sha-772b44b   Running 4 seconds ago
[00:13] GET https://todo.example.test/health/ready -> curl: (6) Could not resolve host: todo.example.test
not ready yet
[00:13] Done in 00:13.
$ docker secret ls
todo_bootstrap_token
todo_db_password_v4
todo_settings_key
health 200
```

## 5. Halb fertige Einrichtung

```
$ (halbe Einrichtung: DB_HOST fehlt in /tmp/wg/half.env)
$ deploy/swarm/update.sh --env-file /tmp/wg/half.env --yes
Einrichtung unvollständig (DB_HOST fehlt in /tmp/wg/half.env): zuerst deploy/swarm/setup.sh ausführen, es übernimmt die vorhandenen Werte und ergänzt die fehlenden.
rc=1
$ printf x | deploy/swarm/settings.sh --env /tmp/wg/half.env --secret DB_PASSWORD
Einrichtung unvollständig (DB_HOST fehlt in /tmp/wg/half.env): zuerst deploy/swarm/setup.sh ausführen, es übernimmt die vorhandenen Werte und ergänzt die fehlenden. Es wurde nichts angelegt.
rc=2
$ deploy/swarm/update.sh --tag      (Option ohne Wert)
Fehler: --tag braucht einen Wert (siehe --help).
rc=64
$ DB_HOST fehlt auch im Stack (alter Weg: docker stack deploy mit unvollständiger Umgebung)
invalid interpolation format for x-backend.environment.DB_HOST: "required variable DB_HOST is missing a value: Einrichtung unvollständig, DB_HOST fehlt. Zuerst deploy/swarm/setup.sh ausführen"; you ma
```

## Nachlauf 11.12.2026 (Nachbesserung, Commit 3a02cd9d, echter Wegwerf-Swarm)

Eigener `docker:29-dind`-Container `k9wg-dind` mit MariaDB-Container `k9wg-db` (nach dem Lauf entfernt), Images `sha-e701a16` und `sha-a9c607b`. Ablauf:
`setup.sh --non-interactive` (Passwort aus der Antwortdatei), Passwortwechsel (`ALTER USER`, dann `settings.sh --secret DB_PASSWORD`), `update.sh` auf `sha-a9c607b`,
absichtlich falsches Passwort (Update scheitert), Korrektur und Rückfall auf `sha-e701a16`. Kennwörter erscheinen nicht. Das Menü ist in `deploy-secrets-menue-mitschrift.md`.
Abschnitt 1 und 2 sind gekürzt auf die Ausgabe nach dem Befehl. Die Ausgabe von `### 3` zeigt noch die Stack-Trace-Zeilen als „Letzte Zeilen“; danach wurde
`migration_failed_report` auf Fehlerzeilen gefiltert (Test grün, nicht erneut im Swarm gelaufen).

```
### 1 SETUP
  ======================================================================
[00:01] == Schritt 15: Deploy (Migration, dann Rollout)
Creating network todo_internal
Creating config todo_healthcheck
Creating service todo_backend
Creating service todo_migrate
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.
[00:10] == Schritt 16: Rollout abwarten
[00:10] update=none replicas=0/2
[00:20] update=none replicas=2/2
[00:20] Rollout completed.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 3 seconds ago
todo_backend.2   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running 2 seconds ago
[00:20] == Schritt 17: Prüfung: Health und AASA
[00:35] WARNUNG: GET https://todo.example.test/health/ready nicht erfolgreich
[00:35] GET http://127.0.0.1:38480/health/ready -> 200
[00:35] WARNUNG: über die öffentliche Domain nicht erreichbar, nur über den Ingress-Port des Knotens: DNS, TLS und Reverse Proxy prüfen.
[00:35] Startadresse /: 200 mit Seite (Oberfläche erreichbar).
[00:35] AASA: 200 mit webcredentials (http://127.0.0.1:38480).
Nächste Schritte
  1. App öffnen: https://todo.example.test
  2. Erstes Administrator-Konto mit Passkey registrieren und das Bootstrap-Token eingeben
     (Secret 'todo_bootstrap_token'). Danach ist das Token wirkungslos; das Secret wird vom Stack noch
     referenziert und bleibt bestehen.
  3. Reverse Proxy/TLS auf Port 38480 der Swarm-Knoten zeigen lassen; /.well-known/ ohne Redirect durchreichen.
  4. Backups einrichten: scripts/backup-db.sh (Datenbank, enthält die Anhänge; bei S3 zusätzlich Bucket-Sicherung, docs/BETRIEB.md).
  5. Updates: deploy/swarm/update.sh --env-file /w/stack.env
  Hinweis: Dieses Skript hat den Swarm initialisiert ('docker swarm leave --force' macht das rückgängig).
[00:35] Fertig nach 00:35.
ID             NAME           MODE         REPLICAS   IMAGE                                              PORTS
b5tc22nxir43   todo_backend   replicated   2/2        ghcr.io/magicalwig34653/todo-backend:sha-e701a16   *:38480->8080/tcp
hy76s3lbeyjx   todo_migrate   replicated   0/0        ghcr.io/magicalwig34653/todo-backend:sha-e701a16   
ID                          NAME                   DRIVER    CREATED          UPDATED
z7josuslmcfnmvryj6xda38cn   todo_bootstrap_token             33 seconds ago   33 seconds ago
k8wnnbth894f6xbw603h8kw9c   todo_db_password                 33 seconds ago   33 seconds ago
py9uv2e2xfitclxvldvn01tca   todo_settings_key                33 seconds ago   33 seconds ago
### 2 ROTATION + UPDATE
ALTER USER ok
Neuer Wert gespeichert als Secret 'todo_db_password_v2' (Env-Datei nennt jetzt dieses). Wirksam wird er beim nächsten Rollout (Menü "Anwenden" oder update.sh); das alte Secret 'todo_db_password' wird 
Sicherung: /w/stack.env.bak.20261211-120537
Gespeichert: /w/stack.env. Die Änderung ist nicht ausgerollt; sie wirkt erst nach dem nächsten Rollout (Menü "Anwenden" oder update.sh).
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.
[00:10] == Step 6/6: Watch the rollout and check the result
[00:10] update=updating replicas=3/2
[00:13] update=updating replicas=2/2
[00:19] update=updating replicas=3/2
[00:22] update=updating replicas=2/2
[00:28] update=updating replicas=3/2
[00:31] update=updating replicas=2/2
[01:35] update=completed replicas=2/2
[01:35] Rollout completed.
[01:35] Altes Secret 'todo_db_password' entfernt.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-a9c607b   Running about a minute ago
todo_backend.2   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-a9c607b   Running about a minute ago
[01:35] Achtung: https://todo.example.test/health/ready antwortet noch nicht (von diesem Rechner aus; Domain/DNS oder Proxy prüfen, die Replikate selbst sind oben als bereit gemeldet).
[01:35] Done in 01:35.
ID                          NAME                   DRIVER    CREATED              UPDATED
z7josuslmcfnmvryj6xda38cn   todo_bootstrap_token             2 minutes ago        2 minutes ago
bnfjtj4mtyzrrfpsmtszwtdue   todo_db_password_v2              About a minute ago   About a minute ago
py9uv2e2xfitclxvldvn01tca   todo_settings_key                2 minutes ago        2 minutes ago
ID             NAME           MODE         REPLICAS   IMAGE                                              PORTS
b5tc22nxir43   todo_backend   replicated   2/2        ghcr.io/magicalwig34653/todo-backend:sha-a9c607b   *:38480->8080/tcp
hy76s3lbeyjx   todo_migrate   replicated   0/0        ghcr.io/magicalwig34653/todo-backend:sha-a9c607b   
### 3 FEHLER: Passwort im Secret falsch
Neuer Wert gespeichert als Secret 'todo_db_password_v3' (Env-Datei nennt jetzt dieses). Wirksam wird er beim nächsten Rollout (Menü "Anwenden" oder update.sh); das alte Secret 'todo_db_password_v2' wi
Sicherung: /w/stack.env.bak.20261211-120713
Gespeichert: /w/stack.env. Die Änderung ist nicht ausgerollt; sie wirkt erst nach dem nächsten Rollout (Menü "Anwenden" oder update.sh).
[00:02] == Step 4/6: Write the new tag into /w/stack.env
[00:02] Wrote TODO_IMAGE_TAG=sha-e701a16 (backup: /w/stack.env.bak).
[00:02] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Die Datenbank-Migration ist fehlgeschlagen (Task 2hnyuos1rlc8p28msni34dulw). Es wurde nichts ausgerollt, die laufende Version bleibt unverändert.
Letzte Zeilen der Migration:
  todo_migrate.1@c396a8de171d    | 7                                       0x0000b479a5919a28 <unavailable> + 45390376
  todo_migrate.1@c396a8de171d    | 8                                       0x0000b479a591a2d0 <unavailable> + 45392592
  todo_migrate.1@c396a8de171d    | 9                                       0x0000b479a591fbbc <unavailable> + 45415356
  todo_migrate.1@c396a8de171d    | 10   libc.so.6                          0x0000eb40ce02580c <unavailable> + 546828
  todo_migrate.1@c396a8de171d    | 11   libc.so.6                          0x0000eb40ce08b8dc <unavailable> + 964828
Meist stimmt der Datenbank-Zugang nicht (Passwort, Host, Benutzerrechte) oder die Datenbank ist nicht erreichbar.
Nächster Schritt: Passwort im Datenbankserver und im Secret auf denselben Wert bringen (ALTER USER ... IDENTIFIED BY ...;
deploy/swarm/settings.sh --secret DB_PASSWORD legt das Secret neu an), dann deploy/swarm/update.sh erneut starten.
[00:12] error: scripts/swarm-deploy.sh failed (exit 1).
[00:12] Env-Datei aus /w/stack.env.bak zurückgespielt (TODO_IMAGE_TAG=sha-a9c607b); das Update ist nicht durchgelaufen. Ursache steht oben; nach der Korrektur update.sh erneut starten.
ID             NAME           MODE         REPLICAS   IMAGE                                              PORTS
b5tc22nxir43   todo_backend   replicated   2/2        ghcr.io/magicalwig34653/todo-backend:sha-a9c607b   *:38480->8080/tcp
hy76s3lbeyjx   todo_migrate   replicated   0/1        ghcr.io/magicalwig34653/todo-backend:sha-e701a16   
ID                          NAME                   DRIVER    CREATED              UPDATED
z7josuslmcfnmvryj6xda38cn   todo_bootstrap_token             2 minutes ago        2 minutes ago
bnfjtj4mtyzrrfpsmtszwtdue   todo_db_password_v2              About a minute ago   About a minute ago
bgdpvn58ya3wnevs1b1n02s8i   todo_db_password_v3              12 seconds ago       12 seconds ago
py9uv2e2xfitclxvldvn01tca   todo_settings_key                2 minutes ago        2 minutes ago
done
```

### Rollback auf den älteren Tag nach der Korrektur des Passworts

```
[00:00] == Step 1/6: Find the newest image tag
[00:00] Using the tag from --tag: sha-e701a16
Stack:     todo
Env file:  /w/stack.env
Current:   ghcr.io/magicalwig34653/todo-backend:sha-a9c607b
New:       ghcr.io/magicalwig34653/todo-backend:sha-e701a16
Live:      todo_backend runs sha-a9c607b
Was ist neu (sha-a9c607b -> sha-e701a16):
  Laufende Revision a9c607b steht nicht in der Liste (älter als die Liste); hier die neuesten Einträge:
  - ChatGPT-Nits: Anleitung „Erlauben“, Origin-Kommentar ohne Tatsachenbehauptung (D59716DA) (01b0210)
  - design/flackern/karte.spec.ts nimmt Frage beantworten und Review freigeben in der geöffneten Karte auf (390 px, hell und dunkel, 300 ms je Anfrage, Stelle markiert, weg/da je Bild, Hier prüfen). (
  - vorher (cc5078c6) und nachher (mit Fix) als PNG unter design/flackern/. (6f32bc9)
  - SettleSlot `keep` und `extra`: In der geöffneten Karte bleibt die Bestätigung über dem Block, bis das Nachladen ihn an derselben Stelle durch den beantworteten bzw. entschiedenen Block ersetzt; be
  - card-detail-latency verfolgt in der Karte die ganze Stelle (offener Block oder Ergebnis): in jedem Bild gefüllt, Bestätigung nach ≤ 1 s. Rot auf cc5078c6 (Lücke 0,24–1,35 s bzw. 0,25–3,12 s), grün
  - settle stempelt Einträge beim Tippen statt beim Zuklappen, damit ein Zähler bei schnellem Server nicht doppelt sinkt (vitest rot auf dem alten Stand). (faa59e0)
  - Vorher-Filmstreifen tragen eine eigene „Hier prüfen“-Zeile. (faa59e0)
  - Hand-over at the monthly limit is a reaction too (8727B0D2), fixes the E2E on main (5fa0f02)
  - fix(pwa): Labels mit langen Namen ohne Leerzeichen brechen um (Karte 0127E0DD) (2dae626)
  - feat: Bildansicht über gemeinsames Zoom-Bauteil, Galerie nutzt FileViewer, Handbuch 1.86.0, ADR (Karten 992DDF0D, BE8064D1) (d2f90d7)
  - WIP: Bildansicht-Zoom, PDF-Varianten, automatisch überholt (vor Rebase) (59375b3)
  - ChatGPT als MCP-Client: Origin chatgpt.com zulassen, client_id per HTTP-Basic, E2E und Anleitung (D59716DA) (a3a42dd)
  - Filmstreifen nachher und Video vorher (sha-24678a8) / nachher (Build bc1b5ed7) mit Build-Label. (99d5892)
  - Wer nach einem Sprung in die Einstellungen das Fenster dreht oder ändert und weiterscrollt, wird nicht mehr zum Abschnitt zurückgezogen. (661f7de)
  - Frage und Review in der geöffneten Karte sind sofort weg (SettleSlot wie in den Listen), statt auf POST und zwei Nachladen zu warten. (c08b02a)
  - settle hält erledigte Einträge 5 s ab dem Schließen des letzten Dialogs; die Liste hinter der Karte zeigt sie nicht mehr kurz wieder. (c08b02a)
  - „N warten auf dich“, Reiter-Zahl und Überblick-Zähler ziehen gerade erledigte Einträge sofort ab (settle.goneAfter, workspace.attention). (c08b02a)
  - Weitergeben zeigt die neue Person sofort; unter „Für mich“ verlässt die weitergegebene Karte die Liste sofort. (c08b02a)
  - E2E card-detail-latency (geöffnete Karte und Liste, 300 ms Latenz, echter Live-Kanal), no-flicker mit Zähler- und Namensprüfung, E2E_GREP für Einzelfälle. (c08b02a)
  - Filmstreifen vorher/nachher mit Bild vor dem Tippen und Zähler, Video vorher (sha-24678a8) und nachher. (c08b02a)
  - Abnahme R4 A1: Mitglieder bekommen die Plätze ohne Kachel als Zahlen (shared.counts.hidden*, seats 1.7.0); Vatys Platzzeile = Linos (8fda0a7)
  - Reaktionen an Nachrichten besser sichtbar (Rahmen, größere Icons) (8d65e61)
  - Kleine Reaktionen an Chat-Nachrichten (angekommen, weitergegeben an …, wird bearbeitet, erledigt) statt Bestätigungstexten (fd07f6e)
  - MCP-Werkzeug react_to_comment; Handbuch-Regel „reine Eingangsbestätigung ist eine Reaktion, keine Antwort“ (fd07f6e)
  - Die Übergabe an das Brain (Assistent, Sprachauftrag) erscheint als Icon an deiner Nachricht statt als eigener Text (fd07f6e)
  - Abnahme R7: Ja-Sperre nutzt das Empfehlungsfeld des Eintrags (dasselbe, das der Assistent vorliest) für „die Empfehlung“; ohne Empfehlung ist der Verweis kein Ja (7b667df)
  - Abnahme: neue Bilder mit „Hier prüfen“, Inventar, Befund → Beleg (7440b17)
  - Telefon-Stream: onText synchron beim Upgrade registrieren (Vapors async-Handler läuft im Task, frühe Frames des Telefons gingen verloren; E2E-Wackler in CI 47540530353) (d9260c6)
  - Docs: Nachforderung, zweites Security-Gegenlesen, berichtigte Commit-Angaben (6d20a4c)
  - Zwischen 768 und 1023 px zeigen die Einstellungen eine Spalte statt zu überlaufen, und „Alle Einstellungen“ ist eine volle Tippfläche. (2dee2a8)
  - Abnahme R3 N1: Platzzeile geht auf (· N gesperrt), Plätze ohne Kachel als „ohne Kachel“ statt „ohne Urteil des Brain“; N6: unauflösbare Frage als Satz; Bilder ganzseitig nach dem Laden (80a55a0)
  - Aufnahme prüft vor dem Bild, dass PDF-Kachel, Seitenzahl und Köpfe ganz und unverdeckt im Bild sind (c526148)
  - Handy-Liste in zwei Bildern (Kopf, PDF-Kachel mit Knopf) (c526148)
  - E2E für „Erneut versuchen“ in der PDF-Ansicht, testid pdf-page-label (c526148)
  - Eine Verbindung ohne Projekt zeigt „Projekte: keine“, und Hilfe Schritt 4 nennt den heutigen Weg zu „Claude Code verbinden“. (0f9c3d0)
  - PWA mobil: Eingabefelder mind. 16 px (iOS-Zoom schob die Seite seitlich), Deploy-Auswahl breiter, E2E misst Kartenfenster-Scroller und Deploy (335 Dateien) (29bae73)
  - Bilder 390/1280 hell+dunkel, Screenshot nur des Agenten-Bereichs (32c5be9)
  - Abnahme R6: Verweis auf „die Empfehlung“ und kurze Optionswörter („ohne“, „drei“ = 3) sind Gegenvorschläge; „Nein, ja“ bleibt ein Nein (28f065c)
  - Einzelne Runner-Bindung widerrufen (REST, MCP, PWA); Auftragsliste verlinkt die Karte (cb3ab52)
  - Sperre auf dem Standardweg erklärt: gemeinsame Sperr-Box im Freigabedialog, Sperrhinweis am wartenden Vorschlag, ein Name „Server-Änderung“ (d08927e)
  - … und 28 weitere
[00:07] == Step 2/6: Confirm
[00:07] Confirmation skipped (--yes).
[00:07] == Step 3/6: Take the deployment lock and check again
[00:07] Deploy-Sperre todo_deployment-lock gehalten.
[00:07] == Step 4/6: Write the new tag into /w/stack.env
[00:07] Wrote TODO_IMAGE_TAG=sha-e701a16 (backup: /w/stack.env.bak).
[00:07] == Step 5/6: Migrate and start the rolling update (scripts/swarm-deploy.sh)
Migration complete; rollout started for 2 replicas. Check health before accepting rollout.
[00:16] == Step 6/6: Watch the rollout and check the result
[00:16] update=updating replicas=1/2
[00:25] update=updating replicas=2/2
[00:37] update=updating replicas=3/2
[00:40] update=updating replicas=2/2
[01:44] update=completed replicas=2/2
[01:44] Rollout completed.
[01:44] Altes Secret 'todo_db_password_v2' entfernt.
NAME             NODE           IMAGE                                              CURRENT STATE
todo_backend.1   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running about a minute ago
todo_backend.2   c396a8de171d   ghcr.io/magicalwig34653/todo-backend:sha-e701a16   Running about a minute ago
[01:44] Achtung: https://todo.example.test/health/ready antwortet noch nicht (von diesem Rechner aus; Domain/DNS oder Proxy prüfen, die Replikate selbst sind oben als bereit gemeldet).
[01:44] Done in 01:44.
ID             NAME           MODE         REPLICAS   IMAGE                                              PORTS
b5tc22nxir43   todo_backend   replicated   2/2        ghcr.io/magicalwig34653/todo-backend:sha-e701a16   *:38480->8080/tcp
hy76s3lbeyjx   todo_migrate   replicated   0/0        ghcr.io/magicalwig34653/todo-backend:sha-e701a16   
ID                          NAME                   DRIVER    CREATED         UPDATED
z7josuslmcfnmvryj6xda38cn   todo_bootstrap_token             5 minutes ago   5 minutes ago
bgdpvn58ya3wnevs1b1n02s8i   todo_db_password_v3              3 minutes ago   3 minutes ago
py9uv2e2xfitclxvldvn01tca   todo_settings_key                5 minutes ago   5 minutes ago
```

Ergebnis: Rollout, Entfernen des alten Secrets erst nach erfolgreichem Rollout (`todo_db_password` → `_v2` → `_v3`), gescheitertes Update mit deutschem Text und Rückspielen der Env-Datei (laufende Version blieb `sha-a9c607b`) und Rollback auf `sha-e701a16` laufen im echten Swarm.
