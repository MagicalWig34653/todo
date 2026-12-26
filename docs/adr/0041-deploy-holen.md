# ADR 0041: Holen von Server-Änderungen (Phase 2a)

Status: angenommen (27.11.2026, Karte 354ADE12, Konzept Orchestrator `docs/konzept-deploy-sftp.md`, Abschnitte 3, 8.6 und 8.8)

## Kontext

Auf dem Server eines Deploy-Ziels ändern Personen Dateien direkt (Kunde A: der Designer per SFTP). Diese „Drift“ soll als Branch
`server/<ziel>-JJJJ-MM-TT` mit verständlichem Commit ins Repo kommen. Der Todolino-Server hat in dieser Phase **keinen Schreibzugriff auf
GitHub und keine neuen Zugangsdaten**; er ändert auf dem Zielserver nichts.

## Entscheidung

1. **Der Server liefert, der Aufrufer committet.** `POST /v1/deploy-targets/{id}/pull` (Person, `edit`) und das MCP-Werkzeug
   `pull_server_changes` geben die Dateien, den Branch-Namen und eine Commit-Nachricht zurück. Branch, Commit und PR entstehen im
   Checkout der Person oder des Agenten. `scripts/deploy-pull-apply.py` macht das sicher (sauberer Baum, nur Pfade im Repo, nie `.git`,
   keine Symlinks auf dem Weg, Rückbau bei Abbruch, `-2` bei vorhandenem Branch).
2. **Repo-Seite = Manifest vom Aufrufer** (wie in Phase 1a). Optional `eol` je Datei (`lf`, `crlf`, `keep`) sagt, welche Zeilenenden die
   Datei im Repo hat. Geliefert wird nur, was nach dieser Umwandlung vom Repo abweicht (CRLF auf dem Server, LF im Repo = gleich).
   Binärdateien (NUL in den ersten 8000 Bytes) bleiben unberührt. Text, der kein gültiges UTF-8 ist oder mit BOM beginnt, geht als base64.
3. **Geheimnisse und Ausschlüsse werden nie geliefert**, nur als Befund genannt (`findings`, Grund `secret_name`, `blocked_path`,
   `secret_content`, `excluded`, `too_large`, `unreadable`). Namen, gesperrte Pfade (`.git`, `.github`) und Ausschlüsse werden nicht einmal
   heruntergeladen; der Inhalt wird vor der Auslieferung geprüft (`DeploySecretGuard`): private Schlüssel, bekannte Token-Formate,
   Zugangsdaten in URLs, `PDO`/`mysqli_connect` mit Klartext-Passwort, in Konfigurationsdateien Zuweisungen von Passwort, Schlüssel oder Token
   an Literale (auch `env('X', 'fallback')`). Eine Konfigurationsdatei, die kein lesbarer Text ist, gilt als Geheimnis (fail closed).
   Die Prüfung ist eine Heuristik: sie darf zu viel zurückhalten, nie zu wenig; die Person sieht die zurückgehaltenen Namen in der Antwort.
4. **Symlinks bei FTP/FTPS.** SFTP listet und liest keine Symlinks (rclone `skip_links`). FTP listet sie wie Dateien, und der Server folgt
   ihnen beim Herunterladen; rclone kann beide nicht unterscheiden (nur zufällig über die Größe). Deshalb wird vor jedem Lesen jedes
   Verzeichnis auf dem Weg mit `curl` (LIST, Unix-Format `l…`) geprüft; Dateien hinter einem Link werden verworfen, ein nicht lesbarer
   `l`-Eintrag bricht ab. Das Image bekommt dafür das Paket `curl`. Zugangsdaten gehen über eine Konfigurationsdatei (0600), das Zertifikat
   des Ziels bleibt einziger Vertrauensanker. `--ftp-skip-pasv-ip`, damit der Server keine fremde Adresse für den Datenkanal vorgeben kann.
5. **Budget.** `maxBytes` (REST 4 MB, MCP 256 kB, höchstens 16 MB) begrenzt die Antwort; eine Datei geht immer durch. Der Rest steht
   in `remaining` (Repo-Pfade), der nächste Aufruf nimmt `paths`. Dateien über 8 MB: Befund `too_large`.
6. **Branch-Name** `server/<ziel>-JJJJ-MM-TT` (Ziel-Name ohne Umlaute und Sonderzeichen, Tag in Europe/Berlin). Die Commit-Nachricht nennt
   Ziel, Datum, geänderte und neue Dateien und die nicht geholten Befunde; der Agent soll nach Zweck gruppieren (Konzept 8.6).
7. Rechte: `edit` am Projekt (Dateiinhalte). Die REST-Route nimmt nur Personen-Sitzungen, MCP prüft Grant und Scope `projects:read`.

## Grenzen (Restrisiko)

- Der Inhaltsschutz ist eine Heuristik. Nicht erkannt werden Werte über mehrere Zeilen, ungewöhnliche Schlüsselnamen in Dateien ohne
  Konfigurationsnamen und Geheimnisse in Binärdateien. Konfigurationsdateien über 2 MiB und nicht lesbare gelten als Geheimnis.
- Server, die Symlinks im LIST auflösen (z. B. ProFTPD mit `ShowSymlinks off`), zeigen keine `l`-Einträge; dort schützt nur die chroot
  des Servers (wie in Phase 1a dokumentiert).
- Ein Link mit „ -> “ im Namen wird mit allen möglichen Namen geprüft (eher zu viel als zu wenig). Benutzernamen mit `:` scheitern an
  curl (nur Anmeldefehler, fail closed).
- Das Budget zählt die Größe auf dem Server; base64 und JSON-Escaping machen die Antwort größer (bis etwa das Vierfache).
- Die erste Datei geht immer durch (bis 8 MB), auch bei MCP mit 256 kB.

## Nicht Teil von 2a (offen)

- Täglicher Abgleich und die Karte „Server-Änderungen <Ziel> <Datum>“ mit Qualifizierung (8.6). Den Repo-Stand ohne Agent liest der
  Server seit dem Nachtrag unten; der Zeitplan und die Karte fehlen noch.
- **Entscheidung Lino (27.11.2026 23:36, Frage 845A8C49):** Der Server bekommt später **Schreibzugriff über eine GitHub-App**, die
  Branches `server/*` anlegt und PRs öffnet. Rechte minimal: nur Branches `server/*`, kein Schreibrecht auf `main`, lesen für das Manifest.
  Die App und ihre Schlüssel legt Lino an; bis dahin wurde nichts gebaut und nichts hinterlegt. 2a bleibt lesend (Dateien und Manifest);
  der Schreibweg (App-Anmeldung, Branch und Commit über die GitHub-API, PR mit der Zusammenfassung, Autor aus 8.10) gehört in Phase 2b.
  Beim Bau beachten: Schlüssel der App wie die Deploy-Zugangsdaten verschlüsselt (`SETTINGS_ENCRYPTION_KEY`), nie in Antwort oder Log;
  Branch-Namen nur `server/*` serverseitig erzwingen; Dateien gehen durch denselben Geheimnis-Schutz wie beim Holen.
  **Umgesetzt am 28.11.2026: ADR 0042** (Schlüssel nur aus Umgebung bzw. Docker-Secret, deshalb ohne Speicherung).
- GitHub-Konto der Person als Commit-Autor (8.10).
- PWA-Knopf „Holen“ und Diff je Datei (Sync-Ansicht).
- Hochladen (Phase 3).

## Nachtrag 29./30.11.2026 (Karte A291CAB7): Abgleich gegen GitHub statt gegen einen lokalen Ordner

Auslöser (Lino 29.11.): „Beim Todolino Deploy Abgleich soll das gegen Github laufen. Nicht gegen einen lokalen Ordner.“
Entscheidung 2 oben („Repo-Seite = Manifest vom Aufrufer“) ist nur noch der Ausweichweg. Vertrag: `deploy.yaml` 1.6.0,
`oauth-mcp.yaml` 1.23.0, Handbuch 1.62.0.

1. **Der Server bildet das Manifest selbst.** Ohne `files` lesen Abgleich, Holen, Pull Request und Upload-Plan das Repository über die
   GitHub-App (ADR 0042), mit einem Token nur für dieses Repository und `contents: read`. Es gelten dieselben Zuordnungen und Prüfungen
   bei jedem Zugriff. Zuordnung (`mappings`) und Ausschlüsse des Ziels wirken wie beim Manifest vom Aufrufer.
   `GET /v1/deploy-targets/{id}/github` nennt Repositorys und Branches zur Auswahl (Person, `edit`).
2. **Welcher Stand.** Branch oder Commit-ID (voll oder ab 7 Zeichen), Vorgabe Standard-Branch. Die Antwort nennt `source` (Repository,
   Wahl, Commit); Holen, Pull Request und Upload-Plan nehmen genau diesen Commit als Basis. Eine Commit-ID zählt nur, wenn sie auf dem
   Standard-Branch, an der Spitze eines Branches oder in einem der ersten 30 weiteren Branches liegt (`deploy_github_commit_foreign`),
   weil GitHub auch Commits beantwortet, die nur ein Fork hat.
3. **Vergleich über die Blob-IDs von git.** Für den Abgleich wird kein Dateiinhalt von GitHub geladen. Roh, mit LF und mit CRLF
   gleich zählt als gleich; Holen und Pull Request behalten bei geänderten Dateien die Zeilenenden des Repositorys. Nur Dateien mit
   Modus 100644/100755; mehr als 50 000 oder eine abgeschnittene Liste ergeben `deploy_github_repository_too_large`.
4. **Reihenfolge und Fehler.** Erst GitHub, dann der Zielserver: ist der Stand nicht lesbar, wird der Server nicht angesprochen.
   Ablehnungen sind feste Codes (200 mit `ok=false`), die PWA und App in Worten zeigen (App nicht eingerichtet, Repository nicht
   zugeordnet, Branch fehlt, …). `files` zusammen mit `ref`, `baseCommit` bzw. `repository` ist `deploy_source_ambiguous`.
5. **Ordnerwahl entfernt, Manifest bleibt in REST und MCP.** PWA und Swift-App fragen nicht mehr nach einem Ordner. Gründe: Lino hat den
   Abgleich gegen GitHub verlangt; ein zweiter Weg in der Oberfläche vergliche still einen anderen Stand (ungespeichert, veraltet,
   falscher Ordner) und ginge nur in manchen Browsern; ohne App sagt die Oberfläche jetzt, was fehlt. `files` bleibt in REST und MCP
   für Instanzen ohne GitHub-App und für Agenten, die einen Stand prüfen, den es nur lokal gibt (auch `deploy-pull-apply.py`).
   Nachteil: auf einer Instanz ohne GitHub-App gibt es in der Oberfläche keinen Abgleich mehr.

6. **Nach dem Sicherheits-Gegenlesen (30.11.2026).** Größen im Manifest sind begrenzt (`size` höchstens 2^50; vorher brach eine
   riesige Angabe den Prozess per Zahlenüberlauf ab). Holen und Pull Request laden je Antwort höchstens 500 Dateien bzw. 64 MB aus
   GitHub, der Rest steht in `remaining`. Ein Upload-Plan speichert seine Herkunft (`plan.source`): die Freigabe zeigt Repository,
   Branch bzw. Commit und warnt außerhalb des Standard-Branches; bei Dateien vom Aufrufer steht dort, dass der genannte Stand
   ungeprüft ist.

### Grenzen des Nachtrags

- Für die Leseanfragen an GitHub (Abgleich, Auswahl) gibt es keine eigene Raten- oder Parallelitätsgrenze: wer Rechte am Ziel hat,
  kann das GitHub-Kontingent der Installation verbrauchen und Serverzeit binden (Restrisiko aus dem Gegenlesen).
- `.gitattributes` (`eol`) und Git LFS werden nicht angewandt: es zählen die gespeicherten Bytes (LFS-Dateien erscheinen als geändert,
  ein Upload brächte den Zeiger). Symlinks und Submodule fehlen im Manifest.
- Mit der Zuordnung eines Repositorys können alle mit Upload-Rechten am Projekt dessen Dateien auf den Zielserver bringen (wie bei den
  Pull-Request-Rechten so gewollt; Freigabe und Geheimnis-Prüfung von ADR 0044 gelten weiter).
- Die Branch-Liste hat höchstens 100 Einträge (`more`); ein anderer Branch lässt sich eintippen. Eine Commit-ID, die nur tief in einem
  31. oder späteren Branch liegt, wird abgelehnt.
- Nur gegen nachgestellte GitHub-APIs über echten Git-Repositorys geprüft, nie gegen github.com.
- Tests: `DeployGitHubSourceTests`, E2E `scripts/deploy-e2e.sh` (GitHub-Teil), `scripts/deploy-pwa-e2e.sh`,
  `web/tests/deploy.test.ts`; Apple-Repository `DeployCompareTests` und `scripts/deploy-ui-e2e.sh`.

## Folgen

- Vertrag `contracts/deploy.yaml` 1.1.0, `oauth-mcp.yaml` 1.17.0, Handbuch 1.54.0; keine Migration, keine neuen Scopes.
- Tests: `DeployPullTests` (Transport-Double), `DeployServerTests` (echte SFTP-/FTPS-Container, auch der Käfig bei FTP), E2E
  `scripts/deploy-e2e.sh` (REST und MCP gegen das echte Binary; Branch und Commit in einem lokalen Test-Repo; Server danach unverändert).
