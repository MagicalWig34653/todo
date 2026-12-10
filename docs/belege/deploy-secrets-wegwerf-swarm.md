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
