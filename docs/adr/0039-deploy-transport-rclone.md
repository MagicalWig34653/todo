# ADR 0039: Deploy-Ziele, Transport über rclone (Phase 1a)

Status: angenommen (27.11.2026, Karte 354ADE12, Konzept Orchestrator `docs/konzept-deploy-sftp.md`, Abschnitt 8 vor 1–7); Zielschutz geändert am 29.11.2026 (Nachtrag unten, Karte 209CC3F7)

## Kontext

Todolino soll SFTP-, FTP- und FTPS-Ziele eines Projekts kennen, die Verbindung prüfen und den Server mit dem Repo-Stand vergleichen
(Phase 1a: nur lesen; Holen, Hochladen und die PWA-Sync-Ansicht folgen). Das Backend ist Swift (Vapor) auf Linux. Swift hat auf
Linux keinen fertigen SFTP- oder FTPS-Client.

Möglichkeiten:

1. **Nativ in Swift:** `swift-nio-ssh` plus eigene SFTP-Schicht (oder die Bibliothek Citadel), dazu ein eigener FTP-/FTPS-Client auf
   SwiftNIO und NIOSSL (Steuerkanal, `AUTH TLS`, `PBSZ`/`PROT P`, passive Datenkanäle mit TLS, `MLSD`).
2. **rclone** als Hilfsprogramm im Container, von Swift mit festen Argumenten aufgerufen.
3. `lftp` als Hilfsprogramm.

## Entscheidung

**rclone** (Option 2), dazu `ssh-keyscan` (OpenSSH) nur zum Lesen des Host-Schlüssels beim ersten Verbinden.

Begründung:

- rclone kann SFTP, FTP, FTPS explizit und implizit mit einer Codebasis und ist breit erprobt (MIT-Lizenz). Ein eigener FTPS-Client
  mit TLS-Datenkanälen, Sitzungswiederaufnahme und den Eigenheiten der Server (pure-ftpd, vsftpd, ProFTPD) wäre ein eigenes Projekt;
  SFTP nativ hieße eine neue Abhängigkeit (Citadel, Fork von swift-nio-ssh) im sicherheitskritischen Pfad.
- Die Prüfungen, die wir brauchen, kann rclone belegt (Container-Tests, siehe unten):
  - **SFTP-Host-Schlüssel fest:** `known_hosts_file` mit genau dem bestätigten Schlüssel und `host_key_algorithms` auf dessen Typ.
    Ein anderer Schlüssel bricht mit `knownhosts: key mismatch` ab. Ohne `host_key_algorithms` scheitert auch der richtige Schlüssel,
    weil der Server sonst einen anderen Typ anbietet.
  - **Symlinks:** `skip_links = true`; Symlinks im Basispfad werden weder gelistet noch gelesen (Käfig gegen Verweise nach außen).
  - **FTPS-Zertifikat:** Systemvertrauen, oder ein von der Person hinterlegtes Zertifikat (PEM) als einziger Vertrauensanker
    (`--ca-cert`). Ein anderes Zertifikat bricht mit `x509: certificate signed by unknown authority` ab.
- Zugangsdaten nie auf der Kommandozeile: rclone bekommt eine Konfigurationsdatei (0600) in einem eigenen Temp-Ordner (0700), der
  nach dem Lauf gelöscht wird. Das Passwort wird vorher per `rclone obscure -` über stdin verschleiert. Ausgaben von rclone
  (stderr) gehen nie in Antworten oder Logs, nur feste Fehlercodes.
- Option 3 (`lftp`) kann SFTP nur über einen externen `ssh`-Prozess, das macht die Schlüsselprüfung umständlicher, und es liefert
  kein maschinenlesbares Listing.

## Folgen

- Das Server-Image braucht `rclone` und `openssh-client` (Dockerfile). Pfad überschreibbar mit `DEPLOY_RCLONE_PATH` und
  `DEPLOY_SSH_KEYSCAN_PATH`. Fehlt rclone, antworten Verbindungstest und Abgleich mit `deploy_transport_unavailable`.
- Je Vorgang mehrere Prozessstarts (Liste, dann ein `copy --files-from-raw` für die zu prüfenden Dateien). Für Phase 1a reicht das.
- Grenzen in Phase 1a:
  - FTP kennt keine Symlink-Kennzeichnung; dort ist der Käfig die chroot des Servers. Todolino schickt in jedem Fall nur Pfade
    ohne `..` und unterhalb des Basispfads.
  - Ziel-Host: Der Server prüft beim Speichern und vor jeder Verbindung, welche Adresse erreicht würde (Regeln seit dem
    29.11.2026: Nachtrag unten). SFTP (auch `ssh-keyscan`) und FTP verbinden zur geprüften Adresse, nicht zu einer zweiten
    Namensauflösung (kein DNS-Rebinding).
    FTPS braucht den Namen für die Zertifikatsprüfung; dort bleibt ein Rebinding zwischen Prüfung und Verbindung möglich.
    Agenten können Hosts nicht wählen (nur Personen legen Ziele an).
  - Das Geheimnis ist per Zusatzdaten an Ziel-ID, Protokoll, Host, Port und Benutzer gebunden. Ändert sich der Endpunkt ohne
    neues Geheimnis (z. B. Wettlauf zweier Änderungen), ist es nicht mehr lesbar (`deploy_secret_unreadable`) statt an den neuen Host
    zu gehen. `null` für die einzige Anmeldung wird abgelehnt.
  - FTP/FTPS: rclone kennzeichnet dort keine Symlinks; ein Link im Basispfad, den der Server auflöst, wird gelistet und gelesen.
    Schutz ist dort die chroot des Servers (pure-ftpd `-A`, im Test belegt), nicht Todolino.
  - Überlappende Zuordnungen: zählt nur die Repo-Datei, auf die der Server-Pfad zurückführt (deterministisch).
  - Das FTPS-Zertifikat wird als Vertrauensanker hinterlegt, nicht als reiner Fingerabdruck.
- Getestet wird gegen echte Server im Container: `atmoz/sftp` und ein eigenes pure-ftpd-Testimage
  (`scripts/deploy-test-servers/pure-ftpd`, weil das übliche `stilliard/pure-ftpd` nur amd64 ist und unter Rosetta nicht startet).
  Skript: `scripts/test-deploy-servers.sh`; E2E mit dem echten Binary (REST und MCP): `scripts/deploy-e2e.sh`.

## Weitere Entscheidungen in Phase 1a (ohne Rückfrage, protokolliert)

- **Repo-Seite des Abgleichs = Manifest vom Aufrufer.** Der Agent (oder später die PWA) schickt `path`, `size`, `sha256` je Datei
  des Repo-Stands. Der Server holt in 1a keinen Git-Stand (Deploy-Key, Token); das folgt mit „Holen“ (Phase 2). So bleibt 1a
  ohne neue Zugangsdaten zu GitHub.
- **Status in 1a:** `same`, `new`, `changed`, `serverOnly`, `unverified`. „Drift“ und „Konflikt“ (Konzept Abschnitt 2) brauchen
  ein Upload-Manifest und kommen mit dem Hochladen.
- **Zeilenenden:** gleich ist auch, wer nach CRLF -> LF gleich ist (Text ohne NUL-Byte, bis 2 MB). Gelesen werden nur Dateien, deren
  Status vom Inhalt abhängt (gleiche Größe oder Server-Datei bis doppelt so groß und höchstens 2 MB).
- **Rechte:** anlegen, ändern, löschen, Host-Schlüssel bestätigen = Person mit `manage`; Test und Abgleich = `edit` (auch MCP, dort
  zusätzlich Projekt im Grant, Scope `projects:read`); Liste = `read`.
- **Container-Tests nicht in GitHub CI:** `DeployServerTests` laufen lokal mit `scripts/test-deploy-servers.sh` (wie die MariaDB-Suite);
  in CI werden sie übersprungen, die Tests mit Transport-Double laufen dort mit. `atmoz/sftp` gibt es nur für amd64; auf Apple
  Silicon läuft es unter Emulation, pure-ftpd als eigenes arm64-/amd64-Image.

## Nachtrag 29.11.2026: Interne Ziele für Administratoren (Karte 209CC3F7)

> **Abgelöst am 3.12.2026** (Nachtrag „Sperren nur bei echtem Schaden“ unten): Interne Adressen sind für jedes Konto offen, die Erlaubnisliste
> und die Regel „wessen Konfiguration“ wirken nicht mehr. Der Text bleibt als Begründung stehen; gültig sind die immer gesperrten Bereiche.

**Anlass:** Die pauschale Sperre privater Adressen verhinderte den normalen Fall „Testserver im eigenen Netz“. Die Ausnahme
`DEPLOY_ALLOW_PRIVATE_HOSTS` galt für alle Konten und erreichte im Swarm den Container gar nicht. Entscheidung des Betreibers
(29.11.): interne Server mit Rechten erlauben.

**Entscheidung:**

- Einstellung `security.deployPrivateTargets` (Umgebung `DEPLOY_PRIVATE_TARGETS`, ADR 0025): Erlaubnisliste aus Hostnamen,
  IP-Adressen und CIDR-Netzen. Leer = nichts freigegeben. Nur Server-Administratoren sehen und ändern sie.
- Ein internes Ziel ist nur erlaubt, wenn **beides** gilt: Das handelnde Konto ist Server-Administrator, **und** die Liste nennt
  den Hostnamen (wie im Ziel geschrieben) oder ein Netz, das die aufgelöste Adresse enthält. Geprüft beim Speichern und vor
  **jeder** Verbindung (Test, Host-Schlüssel, Abgleich, Holen, Plan, Upload, Rückweg) mit dem Konto, das die Verbindung auslöst:
  Entzug des Admin-Rechts oder Streichen aus der Liste wirkt beim nächsten Vorgang. Projekt-Eigentümer können nichts freigeben;
  andere Konten bleiben auch bei einem Ziel eines Administrators gesperrt, auch mit der Rolle „Verwalten“.
- **Wessen Konfiguration:** `deploy_targets.saved_by` merkt, wer Verbindung oder Host-Schlüssel zuletzt gespeichert hat. Intern
  wird nur verbunden, wenn auch dieses Konto ein nicht gesperrter Administrator ist. Sonst könnte ein Konto mit „Verwalten“ ein
  Ziel mit eigenem DNS-Namen und eigenen Zugangsdaten anlegen, den Namen später nach innen zeigen lassen und auf den Test eines
  Administrators warten. Ein Administrator übernimmt ein Ziel, indem er es speichert. Bestehende Zeilen haben keinen Wert
  (intern erst nach erneutem Speichern; bisher waren interne Ziele ohnehin gesperrt).
- Öffnen lassen sich nur `10/8`, `172.16/12`, `192.168/16`, `100.64/10` (CGNAT, z. B. VPN-Netze) und `fc00::/7`. Einträge außerhalb
  davon lehnt die Einstellung ab.
- **Immer gesperrt**, für alle Konten: Loopback, Link-Local (`169.254.0.0/16`, `fe80::/10`), Cloud-Metadaten (auch
  `fd00:ec2::/32`, `fd20:ce::254` und `100.100.100.200`), reservierte, abgebildete und Übergangs-Adressbereiche sowie **die eigenen Adressen des
  Servers** (alle Netzwerkschnittstellen und das, worauf `RP_ORIGIN` und `OAUTH_ISSUER` auflösen; auch öffentliche).
- Codes: `deploy_target_blocked` (nie erlaubt oder nicht auflösbar), `deploy_target_not_allowed` (intern, nicht freigegeben oder
  kein Administrator; derselbe Code für beide Fälle, damit andere Konten die Liste nicht erfragen können).
- FTPS verbindet über den Namen (Zertifikatsprüfung): dort muss **jede** Adresse des Namens erlaubt sein.
- Der Testschalter `DEPLOY_ALLOW_PRIVATE_HOSTS=1` wirkt mit `--env production` (Container-Image) nicht mehr.
- Die Sperrliste des Webhooks (ADR 0035) und der Zielschutz für Mail und S3 sind unverändert.

**Folgen und Grenzen:**

- Teilt sich der Todolino-Server eine öffentliche Adresse mit einem Deploy-Ziel (NAT, ein Host mit mehreren Diensten), ist dieses
  Ziel gesperrt.
- Die Adresse des Docker-Hosts ist im Container nicht sichtbar; sie zählt nur dann als „eigene“, wenn `RP_ORIGIN` oder
  `OAUTH_ISSUER` auf sie auflösen. Wer sie nicht erreichbar haben will, nennt sie nicht in der Liste (private Adressen sind
  ohnehin nur gelistet erreichbar).
- Der Datenbank-Server wird nicht gesondert gesperrt: Er ist nur erreichbar, wenn ein Administrator ihn selbst freigibt.
- Änderungen der Liste gelten auf weiteren Replikaten nach höchstens etwa 10 Sekunden.
- FTPS: Zwischen Prüfung und Verbindung bleibt ein Rebinding möglich (wie bisher), auslösen kann es nur, wer den DNS-Namen
  kontrolliert. Das umgeht für FTPS auch die immer gesperrten Bereiche; zu schließen wäre es mit einem lokalen Verbindungs-Proxy,
  der nur die geprüfte Adresse wählt (Folgearbeit).
- FTP-Datenverbindungen: Die vom Server in der PASV-Antwort genannte Adresse wird nicht verwendet (`rclone` 1.76.0 mit
  `jlaffaye/ftp` 0.2.4 ignoriert sie, `curl` läuft mit `--ftp-skip-pasv-ip`). `scripts/test-deploy-servers.sh` prüft das vor
  jedem Lauf (`scripts/deploy-test-servers/ftp_pasv_check.py`), damit ein neues `rclone` nicht unbemerkt davon abweicht.
- Lassen sich `RP_ORIGIN`/`OAUTH_ISSUER` vom Server selbst nicht auflösen, zählen nur die Schnittstellen-Adressen als eigene.
- Ein Nicht-Administrator erfährt an den beiden Codes, ob ein Name auf einen immer gesperrten oder auf einen internen Bereich
  zeigt (nicht, ob er in der Liste steht).

## Nachtrag 30.11.2026: `/x` wie in PhpStorm, Ausschlüsse aus `.idea/deployment.xml` (Karte 2A06456E)

- **Regel:** Ein Muster mit `/` und ohne `*` oder `?` trifft die Datei oder den Ordner dieses Namens samt Inhalt (`/_archiv` schließt
  `_archiv/2019/alt.html` aus, `_archiv2/` und `src/_archiv/` nicht). Muster mit Platzhaltern und mit abschließendem `/` behalten ihre
  Bedeutung. Grund: PhpStorm-Ausschlüsse sind Pfade, keine Globs; wer sie übernimmt, erwartet dasselbe Verhalten. Eine Datei, die
  bisher genau so hieß, bleibt ausgeschlossen; neu ausgeschlossen werden nur Inhalte gleichnamiger Ordner (Vertrag 1.8.0).
- **Übernahme:** `POST /v1/deploy-targets/{id}/phpstorm` liest die Datei (eingefügt oder aus GitHub) nur als Vorschau. Gelesen werden
  `PublishConfigData` → `paths name=…` → `mapping deploy/local` und `excludedPath`. Basispfad ist der kürzeste Server-Pfad der
  Zuordnungen; die übrigen Zuordnungen werden relativ dazu. Lokale Ausschlüsse werden `/<repo-pfad>`, entfernte über die Zuordnung zu
  Repo-Pfaden; was keine Zuordnung abdeckt, steht in `skipped`. Zugangsdaten stehen nicht in dieser Datei und werden nie gelesen.
- **Sicherheit:** DOCTYPE und Entitäten werden vor dem Parsen abgewiesen (kein XXE, keine Entitäten-Bombe), höchstens 1 MB, nur
  Personen mit manage; der Zielserver wird nicht verbunden, GitHub nur gelesen.

## Nachtrag 3.12.2026: Sperren nur bei echtem Schaden, Deploy-Recht, Änderungszeit (Karte E3A96243, Abnahme f-a5b894fb)

**Anlass:** Bei der Abnahme scheiterte ein Upload an einem Hoster, der das Setzen der Änderungszeit (chtimes, SFTP `setstat`) verbietet
(rclone: `SetModTime failed: permission denied`, danach entfernt rclone die Datei wieder). Die Meldung war „Kein Schreibrecht“, obwohl
Schreiben ging. Ein Teammitglied (Rolle „Bearbeiten“) konnte nichts freigeben, und interne Ziele blieben ohne Administrator gesperrt. Regel des
Betreibers (2.12.): eine Sperre nur bei echtem Schaden; keine bestehende Funktion entfernen.

**Entscheidungen:**

1. **Änderungszeit ist nicht nötig.** Verweigert ein SFTP-Server das Setzen der Zeit, wiederholt der Transport die Datei einmal mit
   `set_modtime = false` (eigene Konfiguration `rclone-notime.conf`); jede andere Verweigerung bricht sofort ab. Das Ergebnis trägt
   `timeKept: false`; Plan und Verbindungstest zeigen einen Hinweis („Der Server erlaubt keine Änderungszeit: Die Dateien tragen die Zeit
   des Hochladens“). Scheitert auch der zweite Versuch, gilt `deploy_time_denied`.
2. **Drift gegen den gespeicherten Serverstand.** Todolino speichert nach jedem Lauf je Datei Hash, **Größe und Änderungszeit des Servers**
   (aus dem Listing nach dem Lauf, `DeployManifestState.size/modified`). Eine Datei, die dazu passt, ist unverändert; eine abweichende ist eine
   Änderung auf dem Server und sperrt. Zeitstempel des Repos (Commit-Datum) entscheiden nur noch bei Dateien, die Todolino nie selbst
   geschrieben hat (Karte 2A06456E). Eine zu große Datei (kein Hash, über 64 MB) mit passender Größe und Zeit gilt als unverändert und sperrt
   den Plan nicht; ändert das Repo sie, bleibt der Plan „ungeprüft“ gesperrt, weil keine Sicherung möglich ist.
3. **Deploy-Recht = Projektrolle „Bearbeiten“** (`edit`), kein neues Feld. Freigeben, Ablehnen, Hochladen, Holen, Löschen, Rückweg und
   Abgleich verlangen `edit`; **Ziele anlegen, ändern, löschen, Zugangsdaten und Host-Schlüssel bleiben bei „Verwalten“** (`manage`).
   Begründung: Wer Dateien im Projekt ändern darf, darf sie auch veröffentlichen; die Zugangsdaten und der Ort der Veröffentlichung
   bleiben bei denen, die das Projekt verwalten. Produktionsziele verlangen weiter die ausdrückliche Bestätigung der Person im Plan (ADR 0045).
4. **Interne Adressen sind für jedes Konto offen** (10/8, 172.16/12, 192.168/16, 100.64/10, fc00::/7). Kein Administrator, keine Liste.
   **Weiter gesperrt** (`deploy_target_blocked`, geprüft beim Speichern und vor jeder Verbindung): Loopback, Link-Local (169.254/16, fe80::/10),
   Cloud-Metadaten, reservierte Bereiche und die eigenen Adressen des Todolino-Servers. Schaden: Über so ein Ziel erreichte ein Mitglied
   Todolino selbst oder dessen Datenbank. Die Meldung sagt, **was** gesperrt ist, **warum** und **wer** es ändern kann (nur wer den
   Todolino-Server betreibt, nicht ein Schalter in den Einstellungen). `deploy_target_not_allowed` wird nicht mehr ausgegeben (Code bleibt
   für ältere Clients), die Einstellung `security.deployPrivateTargets` wird weiter angenommen und hat keine Wirkung (Bezeichnung „ohne Wirkung“):
   sie jetzt als Sperrliste zu lesen, hätte bestehende Einträge in Sperren verwandelt. (25.12.2026, Karte D091535A: Einstellung entfernt.) Die Spalte `saved_by` bleibt, wird nicht mehr geprüft.
5. **Klartext je Schritt:** `deploy_write_denied` (Datei anlegen), `deploy_folder_denied` (Ordner anlegen), `deploy_rename_denied`
   (Umbenennen), `deploy_time_denied` (Änderungszeit, auch nach dem zweiten Versuch) statt eines pauschalen „Kein Schreibrecht“. Die
   Texte stammen aus gemessenen rclone-Ausgaben gegen einen echten SFTP-Server mit `-P`-Sperren (atmoz/sftp, `scripts/test-deploy-servers.sh`,
   Login `keinezeit`).

**Folgen:** Ein Mitglied mit „Bearbeiten“ kann veröffentlichen und zurücknehmen, aber weder Ziel noch Zugangsdaten ändern. Die internen
Netze sind für jedes Konto erreichbar, die genannten Bereiche nicht. Der Testschalter `DEPLOY_ALLOW_PRIVATE_HOSTS=1` bleibt ein reiner Testschalter.

### Nachtrag 3.12.2026 (2): Weg aus der Sperre der eigenen Adresse, Löschen verweigert (Abnahme f-6b118920)

**Anlass:** Die Sperrmeldung nannte „wer den Todolino-Server betreibt“ als Zuständigen, aber dieser hatte keinen Weg; Webseiten auf demselben
Host wie Todolino (Linos Fall) ließen sich nicht als Ziel anlegen. Verweigerte ein Server das Löschen, hieß es „Dateien anlegen ist nicht erlaubt“.

1. **Zwei Codes statt einem.** `deploy_target_blocked` bleibt für das, was niemand öffnen kann (Loopback, Link-Local, Cloud-Metadaten,
   reservierte Bereiche, unbekannte Namen); die Meldung sagt das ausdrücklich. Neu `deploy_target_own_server` für die Adressen des
   Todolino-Servers selbst (Schnittstellen, Namen aus RP_ORIGIN/OAUTH_ISSUER). Trifft ein Name beides, gilt `deploy_target_blocked`.
2. **Betreiberschalter `DEPLOY_ALLOW_OWN_SERVER=true`** (Umgebung, wirkt auch mit `--env production`, Standard aus): die eigenen Adressen
   gelten dann wie jede andere Adresse (öffentlich oder intern = offen). Loopback, Link-Local und Metadaten bleiben gesperrt. Kein Schalter
   in der PWA: Die Entscheidung gehört dem Betrieb, nicht einem Konto mit Admin-Recht in der App. Restrisiko mit Schalter: Ein Verwalter
   eines Projekts kann SFTP/FTP auf Ports des eigenen Hosts richten (z. B. den sshd des Hosts); Todolino selbst spricht kein SFTP/FTP, die
   Prüfadressen bleiben bei https-GET. Ob die Sperre ab Werk bleibt, entscheidet Lino (Karte E3A96243).
3. **`deploy_delete_denied`:** rclone meldet `Couldn't delete: remove …: permission denied` (gemessen gegen atmoz/sftp mit
   `internal-sftp -P remove`, Login `keinloeschen`); jede Verweigerung aus `delete` ist ein verweigertes Löschen, nie ein verweigertes Anlegen.
   Der Verbindungstest nennt dann seine liegen gebliebene Probedatei.

### Nachtrag 3.12.2026 (3): Ursache statt Sammelcode (Abnahme f-6b118920, Runde 2)

**Anlass:** Verweigerte der Server nur das Löschen, zeigte der Verbindungstest „Schreiben: geht nicht“, obwohl die Probedatei angelegt war;
im Lauf sprach die Meldung von der Probedatei des Tests. `deploy_target_blocked` sagte bei einem Tippfehler „Niemand kann diese Sperre aufheben“.

1. **Löschen ist ein eigener Schritt.** Der Verbindungstest meldet `write: true, delete: false, step: delete`; ein Lauf meldet
   `failedStep: delete` und in `failedPath` die Datei, die auf dem Server bleibt. Die PWA nennt im Test die Probedatei, im Lauf die Datei
   des Laufs, und die Rechtezeile zeigt „Löschen: geht nicht“.
2. **Ein Code je Grund:** `deploy_target_loopback`, `deploy_target_metadata`, `deploy_target_link_local`, `deploy_target_blocked` (nur noch
   reservierte Bereiche und Übergangsschreibweisen). Treffen mehrere Adressen eines Namens verschiedene Gründe, gilt metadata, loopback,
   link_local, blocked, own_server. Ein Name ohne Adresse ist `deploy_target_unresolvable`, keine Sperre, mit Hinweis auf Tippfehler.
   Die PWA stellt den eingegebenen Host vor die Meldung.
3. **Klassifizierung:** `remove /…` allein ist kein verweigertes Löschen mehr (rclone räumt so auch eine Zwischendatei nach einem
   gescheiterten Anlegen auf); nur `Couldn't delete` zählt.

## Verworfen

- Nativ (Option 1): später möglich, wenn rclone stört (z. B. Prozesskosten bei sehr großen Bäumen). Die Swift-Seite kapselt den
  Transport hinter `DeployTransport`, ein Wechsel betrifft nur diese Schicht.
