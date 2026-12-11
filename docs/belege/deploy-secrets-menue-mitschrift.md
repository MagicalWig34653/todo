# Mitschrift der Menüführung: Geheimnis eingeben, ändern, anwenden (Karte 7F49288E, Nachbesserung 11.12.2026)

Aufgenommen mit `tmux` (100x40 Zeichen) am echten `deploy/swarm/settings.sh` und echtem `whiptail`, Stand nach Nachbesserung 2. **Docker ist eine Attrappe**
(Secrets liegen als Dateien), es ist kein echter Swarm. Rollout, Rollback und gescheitertes Update im echten Wegwerf-Swarm sind in `deploy-secrets-wegwerf-swarm.md` (Nachlauf 11.12.2026) belegt. Kein Wert eines Geheimnisses erscheint auf dem Bildschirm.
Das Passwort `Neues-Passwort-4711` und der Schlüsseltext sind Testwerte.

## 1. settings.sh starten: Geheimnis steht ganz oben

```
Todolino (Swarm): Einstellungen | stack.env

  ┌──────────────────────────────────────┤ Einstellungen ├───────────────────────────────────────┐
  │                                                                                              │
  │          Geheimnis               Passwort, Schlüssel, Token eingeben oder ändern  ↑          │
  │          Pflichtangaben          (9 Einträge, 9 gesetzt)                          ▮          │
  │          Darstellung             (1 Einträge, 0 gesetzt)                          ▒          │
  │          Anmeldung               (1 Einträge, 0 gesetzt)                          ▒          │
  │          E-Mail                  (8 Einträge, 0 gesetzt)                          ▒          │
  │          Push (APNs)             (6 Einträge, 0 gesetzt)                          ▒          │
  │          Anhänge                 (7 Einträge, 0 gesetzt)                          ▒          │
  │          Aufräumen und Sync      (2 Einträge, 0 gesetzt)                          ▒          │
  │          Live-Aktualisierung     (6 Einträge, 0 gesetzt)                          ▒          │
  │          Limits                  (7 Einträge, 0 gesetzt)                          ▒          │
  │          Sicherheit              (3 Einträge, 0 gesetzt)                          ▒          │
  │          Freigabe und Limit      (2 Einträge, 0 gesetzt)                          ▒          │
  │          Apple-Apps              (1 Einträge, 0 gesetzt)                          ▒          │
  │          Image und Replikate     (6 Einträge, 4 gesetzt)                          ▒          │
  │          Datenbank               (4 Einträge, 4 gesetzt)                          ▒          │
  │          Anwendung               (5 Einträge, 3 gesetzt)                          ▒          │
  │          Konfigurationsschlüssel (5 Einträge, 0 gesetzt)                          ▒          │
  │          Claude-API              (1 Einträge, 0 gesetzt)                          ▒          │
  │          Secret-Namen            (10 Einträge, 2 gesetzt)                         ▒          │
  │          GitHub-App              (6 Einträge, 0 gesetzt)                          ▒          │
  │          Platzierung             (6 Einträge, 0 gesetzt)                          ▒          │
  │          Speichern               Prüfen, speichern (0 offen)                      ↓          │
  │                                                                                              │
  │                                                                                              │
  │                          <OK>                              <Beenden>                         │
  │                                                                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 2. Geheimnis wählen (Enter)

```
Todolino (Swarm): Einstellungen | stack.env

  ┌────────────────────────────────┤ Einstellungen › Geheimnis ├─────────────────────────────────┐
  │ Welches Geheimnis eingeben oder ändern? Die Eingabe wird nie angezeigt.                      │
  │                                                                                              │
  │                DB_PASSWORD              Secret: todo_db_password                             │
  │                SMTP_PASSWORD            Secret: todo_smtp_password                           │
  │                S3_ACCESS_KEY            Secret: todo_s3_access_key                           │
  │                S3_SECRET_KEY            Secret: todo_s3_secret_key                           │
  │                GITHUB_APP_CLIENT_SECRET Secret: todo_github_app_client_secret                │
  │                GITHUB_APP_PRIVATE_KEY   Secret: todo_github_app_key                          │
  │                APNS_KEY                 Secret: todo_apns_key                                │
  │                ANTHROPIC_KEY            Secret: todo_anthropic_key                           │
  │                OPENAI_KEY               Secret: todo_openai_key                              │
  │                BOOTSTRAP_TOKEN          Secret: todo_bootstrap_token                         │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                          <OK>                              <Zurück>                          │
  │                                                                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 3. DB_PASSWORD wählen, Wert tippen (verdeckt)

```
Todolino (Swarm): Einstellungen | stack.env

  ┌────────────────────────────────┤ Einstellungen › Geheimnis ├─────────────────────────────────┐
  │ DB_PASSWORD eingeben (wird nicht angezeigt):                                                 │
  │                                                                                              │
  │ ____________________________________________________________________________________________ │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                          <OK>                              <Zurück>                          │
  │                                                                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 4. Wiederholung

```
Todolino (Swarm): Einstellungen | stack.env

  ┌────────────────────────────────┤ Einstellungen › Geheimnis ├─────────────────────────────────┐
  │ DB_PASSWORD noch einmal eingeben:                                                            │
  │                                                                                              │
  │ ____________________________________________________________________________________________ │
  │                                                                                              │
  │                                                                                              │
  │                                                                                              │
  │                          <OK>                              <Zurück>                          │
  │                                                                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 5. Ergebnis beim DB-Passwort: neues Secret, ALTER USER, Folge für die laufende App (Stand nach Nachbesserung 2)

```
Todolino (Swarm): Einstellungen | stack.env

  ┌────────────────────────────────┤ Einstellungen › Geheimnis ├─────────────────────────────────┐
  │ Neuer Wert gespeichert als Secret 'todo_db_password_v2' (Env-Datei nennt jetzt dieses).      │
  │ Wirksam wird er beim nächsten Rollout (Menü "Anwenden" oder update.sh); das alte Secret      │
  │ 'todo_db_password' wird danach automatisch entfernt. Es wurde nichts angezeigt. Wichtig: das │
  │ Passwort des Datenbankbenutzers in der MariaDB selbst gehört auf denselben Wert (ALTER USER  │
  │ ... IDENTIFIED BY ...). Beides direkt nacheinander: ab dem ALTER USER erreicht die laufende  │
  │ App die Datenbank nicht mehr, bis das Rollout (Anwenden oder update.sh) fertig ist. Danach   │
  │ sofort anwenden.                                                                             │
  │ Sicherung: /opt/todo/deploy/swarm/stack.env.bak.20261211-183002                                │
  │                                            <OK>                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 6. Mehrzeiliger Schlüssel (.pem): Aufforderung, Einfügen verdeckt

```
Den Schlüssel jetzt einfügen (Zeilen von -----BEGIN ... bis -----END ...), danach Strg-D. Beim Einfü
gen erscheint nichts auf dem Bildschirm, das ist gewollt.
```

Beim Einfügen der drei Zeilen (BEGIN, Text, END) und Strg-D bleibt der Bildschirm so, wie er ist: Der Schlüsseltext erscheint nirgends (im aufgenommenen Bildschirm samt Scrollback 0 Treffer auf den Text). Das ist gewollt und steht in der Aufforderung. Früher (`cat`) stand der Text im Klartext im Terminal; das ist behoben (Abnahme f-30044b8f, Befund 1).

## 7. Nach Strg-D

```
Todolino (Swarm): Einstellungen | stack.env

  ┌────────────────────────────────┤ Einstellungen › Geheimnis ├─────────────────────────────────┐
  │ Secret 'todo_github_app_key' angelegt. Der Wert wird nicht angezeigt. Wirksam wird es beim   │
  │ nächsten Rollout (Menü "Anwenden" oder update.sh).                                           │
  │                                            <OK>                                              │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 8. Anwenden (im Hauptmenü weiter unten, danach folgen noch Suchen, Hinweise, Schluessel)

```
Todolino (Swarm): Einstellungen | stack.env

  ┌──────────────────────────────────────┤ Einstellungen ├───────────────────────────────────────┐
  │          Pflichtangaben          (9 Einträge, 9 gesetzt)                          ↑          │
  │          Darstellung             (1 Einträge, 0 gesetzt)                          ▒          │
  │          Anmeldung               (1 Einträge, 0 gesetzt)                          ▒          │
  │          E-Mail                  (8 Einträge, 0 gesetzt)                          ▒          │
  │          Push (APNs)             (6 Einträge, 0 gesetzt)                          ▒          │
  │          Anhänge                 (7 Einträge, 0 gesetzt)                          ▒          │
  │          Aufräumen und Sync      (2 Einträge, 0 gesetzt)                          ▒          │
  │          Live-Aktualisierung     (6 Einträge, 0 gesetzt)                          ▒          │
  │          Limits                  (7 Einträge, 0 gesetzt)                          ▒          │
  │          Sicherheit              (3 Einträge, 0 gesetzt)                          ▒          │
  │          Freigabe und Limit      (2 Einträge, 0 gesetzt)                          ▒          │
  │          Apple-Apps              (1 Einträge, 0 gesetzt)                          ▒          │
  │          Image und Replikate     (6 Einträge, 4 gesetzt)                          ▒          │
  │          Datenbank               (4 Einträge, 4 gesetzt)                          ▒          │
  │          Anwendung               (5 Einträge, 3 gesetzt)                          ▒          │
  │          Konfigurationsschlüssel (5 Einträge, 0 gesetzt)                          ▒          │
  │          Claude-API              (1 Einträge, 0 gesetzt)                          ▒          │
  │          Secret-Namen            (10 Einträge, 2 gesetzt)                         ▮          │
  │          GitHub-App              (6 Einträge, 0 gesetzt)                          ▒          │
  │          Platzierung             (6 Einträge, 0 gesetzt)                          ▒          │
  │          Speichern               Prüfen, speichern (0 offen)                      ▒          │
  │          Anwenden                Ausrollen (mit Bestätigung)                      ↓          │
  │                          <OK>                              <Beenden>                         │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## 9. Anwenden: Auswahl (nichts ohne Bestätigung)

```
Todolino (Swarm): Einstellungen | stack.env

  ┌─────────────────────────────────┤ Einstellungen › Anwenden ├─────────────────────────────────┐
  │ Nichts wird ohne Bestätigung ausgerollt. Image-Tag bleibt: sha-abc1234                       │
  │               A Einstellungen ausrollen (update.sh --tag sha-abc1234 --force)                │
  │               D Trockenlauf anzeigen (update.sh --dry-run, ändert nichts)                    │
  │                          <OK>                              <Zurück>                          │
  └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Gescheitertes Update: Beispielausgabe

Aus dem Test `scripts/test-update.sh` („failed migration“), Migrationsdienst meldet „failed“; früher stand hier nur `Migration failed: <Task-ID>`:

```
Die Datenbank-Migration ist fehlgeschlagen (Task m2). Es wurde nichts ausgerollt, die laufende Version bleibt unverändert.
Letzte Zeilen der Migration:
  ERROR 1045 (28000): Access denied for user 'todo'@'10.0.1.5' (using password: YES)
Meist stimmt der Datenbank-Zugang nicht (Passwort, Host, Benutzerrechte) oder die Datenbank ist nicht erreichbar.
Nächster Schritt: Passwort im Datenbankserver und im Secret auf denselben Wert bringen (ALTER USER ... IDENTIFIED BY ...;
deploy/swarm/settings.sh --secret DB_PASSWORD legt das Secret neu an), dann deploy/swarm/update.sh erneut starten.
[…] Env-Datei aus stack.env.bak zurückgespielt (TODO_IMAGE_TAG=sha-old); das Update ist nicht durchgelaufen. Ursache steht oben; nach der Korrektur update.sh erneut starten.
```

## Hinweis

Rollout, Rollback und gescheitertes Update im echten Wegwerf-Swarm: `deploy-secrets-wegwerf-swarm.md`, Abschnitt „Nachlauf 11.12.2026“. SMTP-, S3-, APNs-Eingabe im Menü gehen denselben Weg wie `DB_PASSWORD` (Liste in Schritt 2).
