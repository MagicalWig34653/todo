# Entscheidungen und offene Punkte

## Bestätigte Nutzervorgaben

1. Todo und Projektplanung in einer intuitiven Anwendung.
2. Frei verschachtelte Projekte; keine feste Privat-/Arbeit-Trennung.
3. Teams und Projektfreigaben.
4. Passkey primär; Benutzername/Passwort nachrangig, serverseitig schaltbar.
5. MariaDB, Swarm mit mehreren Backend-Replikaten.
6. Svelte-PWA mit shadcn; SwiftUI für iPhone, iPad, Mac und Watch.
7. MCP mit OAuth, einschließlich Screenshot-/Anhangsfunktionen.
8. Coding-Agenten lesen Ideen, fragen in der App nach und dokumentieren Fortschritt.
9. Mac-App kann in einem zugeordneten Projektordner selbstständig Claude starten.
10. Genau zwei Repositories an den im Startauftrag genannten Orten; die Einrichtung darf bereits durch Codex erfolgen. Backend/PWA ist das Hauptarbeitsrepo.
11. Sessions sind wegwerfbar. Das Repository ist die Source of Truth; seine Dokumentation bleibt während der Arbeit aktuell und ermöglicht die Fortsetzung ohne alten Chat.
12. Als S3-kompatibler Speicher für Entwicklung und Tests dient der S3Mock von Adobe (`adobe/s3mock`). Entscheidung vom 25.10.2026. Seit 30.10.2026 nur noch für den optionalen S3-Speicher (Entscheidung 15).
13. Die Timetrack-Projekte bleiben ausschließlich Lesereferenz. Kein Code wird kopiert; Passkey-, OAuth- und weitere Module werden neu geschrieben. Damit ist die Lizenzfrage zur Codeübernahme erledigt. Entscheidung vom 25.10.2026.
14. Der Nutzer überlässt die Strukturierung der Arbeit dem Agenten; Routineentscheidungen werden selbst getroffen und dokumentiert.
15. S3 darf nicht verpflichtend sein: Anhänge liegen standardmäßig in der Datenbank, S3 ist optional (ADR 0013). Entscheidung vom 30.10.2026.
16. Produktname **Todolino** (30.10.2026, ADR 0017): nur sichtbarer Anzeigename; technische Namen (Repository, Module, Bundle-IDs, Image, Stack/Env/Secrets, `todo.*`-Schlüssel, Domain, API-Pfade, `todo://manual`) bleiben „todo“. Grund: Anlehnung an Todoist, aber eigene Version.

17. **OpenAI-Stimme nur vom Server** (04.12.2026, Frage 7C8589C6, ADR 0030 Nachtrag T1-5): Der Server ruft OpenAI mit seinem einen Schlüssel auf und zählt die Kosten pro Nutzer gegen eine Monatsgrenze (S1: 5 EUR); der Mac ruft OpenAI nicht auf und zählt nichts. Grund: ein Schlüssel, eine Grenze je Person, unabhängig von der Zahl der Macs.

## Arbeitsannahmen, noch keine endgültigen Nutzerentscheidungen

- Swift/Vapor statt des ursprünglich gewünschten Go, wegen nutzbarer Timetrack-Grundlagen. Der Nutzer erlaubt Swift; die konkrete Empfehlung stammt aus dem Brainstorming.
- Modularer Monolith und REST-Vertrag mit gemeinsamer Autorisierung für MCP.
- Hauptrepository als kanonisches Projektgedächtnis; Apple mit lokalem Status.
- Projektbesitz durch Person oder Team, vorgeschlagene vier Projektrollen und unterbrechbare Vererbung.
- Explizite Agentenfreigabe; zunächst ein Lauf pro lokalem Repository.
- Menschliche Abnahme, getrennte Zustände für Aufgabe und Agentenauftrag.
- Liste/Board vor Kalender/Timeline; schrittweise Umsetzung der Zusatzfunktionen.
- Einladungsbasierte Registrierung nach erstem Bootstrap.

Claude darf diese Arbeitsannahmen begründet konkretisieren und dokumentieren. Bestätigte Nutzervorgaben dürfen nicht stillschweigend geändert werden.

## Früh zu klären oder technisch zu entscheiden

- Verteilung der Mac-App und daraus folgende Runner-/Sandbox-Architektur.
- Verlässlicher automatisierter Claude-Start, Authentifizierung und Fortsetzung.
- Präzise Rechtevererbung, Eigentümerwechsel und Teamrollen.
- Dateispeicher und Uploadgrenzen.
- Registrierung/Recovery und Standardwert des Passwort-Schalters.
- RP-ID, App-Kennungen und Domainkonzept mit Platzhaltern vorbereiten.

Produktname, Geschäftsmodell und Komfortfunktionen blockieren kein Grundgerüst. Infrastruktur- und Kennungswerte als Platzhalter konfigurieren; keine persönlichen Werte erfinden.

## Referenzsichtung vom 25.10.2026

Gelesen wurden relevante Dokumentation und Quellstellen aus timetrack-backend und timetrack-pwa, insbesondere Package.swift, AuthSupport, RecoveryService, PlanningServices/-Persistence, OAuth/MCP und die PWA-Anmeldeseite.

Erkenntnisse: Swift/Vapor/Fluent, MariaDB-Anbindung, Passkeys, Recovery, OAuth/MCP und Svelte/shadcn sind passende Referenzen. Rückfallpasswort dient Recovery; Freigaben sind zeitdatenbezogen. Ein globaler auth_lock ist vorhanden. Reale Swarm-/Mehrreplikatests und reale MCP-Client-Kompatibilität dürfen nicht aus der Referenz abgeleitet werden. Die Sichtung war kein vollständiges Audit und kein ausgeführter Funktionstest.

## Konfiguration über die PWA (31.10.2026, ADR 0025)

Nutzerwunsch: fast alles über die PWA einstellbar. Nutzerentscheidung zur Reihenfolge: **Umgebungsvariable vor Einstellung der PWA vor Standard**; eine gesetzte Variable sperrt die Einstellung in der PWA. Geheimnisse werden AES-GCM-verschlüsselt in der Datenbank gehalten, Schlüssel nur als Docker-Secret/Env, nie ausgeliefert. DB-Verbindung, RP_ID/RP_ORIGIN, OAUTH_ISSUER, Bootstrap-Token und der Konfigurationsschlüssel bleiben nur per Umgebung. Details und Alternativen: docs/adr/0025-konfiguration-ueber-die-pwa.md.

## Deploy-Sperre mit Angaben und geführter Freigabe (04.12.2026, Karte 2A623F30)

- Entscheidung:
  - Die Swarm-Config `<stack>_deployment-lock` bleibt die einzige Deploy-Sperre; es gibt keine zweite.
  - Sie trägt Labels (Werkzeug, Rechner, Benutzer, PID, Tag, Token). `update.sh` nimmt sie vor dem Schreiben des Tags und übergibt sie per Token an `swarm-deploy.sh`.
  - Verwaiste Sperren werden nur nach Eintippen von „freigeben“ und per ID gelöscht, nie mit `--yes`.
  - Die Schwelle für fremde oder unbekannte Halter liegt bei 15 min.
- Grund: Lino bekam nach der Bestätigung „already exists“, und der Tag stand schon in `stack.env`. Die Sperre muss sagen, wer sie hält; sonst ist Freigeben Raten. 15 min liegen weit über Migration (240 s) und Rollout-Wartezeit (600 s).

## Pages in zwei Jobs, E2E-Schleifen in CI (04.12.2026, Karten 92FA980D und EDE35954)

- Entscheidung:
  - Pages baut und veröffentlicht in getrennten Jobs. Der Artefaktname trägt den Versuch und geht als Job-Output an den Deploy-Job.
  - Wiederholungsläufe einzelner E2E-Specs laufen über die Dispatch-Eingabe `specs` von `e2e.yml` auf dem Linux-Runner.
- Grund:
  - Im selben Job sah deploy-pages das frische Artefakt noch nicht. Ein Rerun fand zwei Artefakte.
  - Flakes zeigen sich unter Linux. Lokale Schleifen warten auf einen sparsam-Platz.

## Genaues Datum auf Touch per Langdruck (04.12.2026, Karte 330C57F8)

- Entscheidung: `Timestamp.svelte` ist die einzige Zeitanzeige. Auf Touch öffnet ein Langdruck (500 ms) eine Blase mit der genauen Berliner Zeit; mit Maus bleibt der Tooltip (`title`). Kurzes Tippen auf die Zeit öffnet wie bisher die Karte.
- Grund: Lino wollte „genaues Datum im Tooltip/Langdruck“. Touch-Geräte zeigen `title` nie. Ein Tippen zum Umschalten würde in klickbaren Karten das Öffnen stören.

## Plätze-Seite als Lagebild (04.12.2026, Karten 42EBA1D0 und 382D5679)

- Entscheidung:
  - Die Plätze-Seite bleibt der eine Ort für „was läuft, was hängt, was wartet auf mich“; kein zweiter Bereich in „Für dich“. UX-Schritt 4 („Für dich als Zentrale“) bindet später dieselben Bausteine ein (`SituationHead`, `BrainOrders`, `lib/seatsSituation.ts`) statt sie nachzubauen.
  - Der Orchestrator liefert Urteil und Aufträge, der Server rechnet nichts nach: `seats[].verdict`, `activity`, `waitingFor`, `header.idleWithWork`, `queue[].reviewer` und die Liste `orders` gehen unverändert durch (`contracts/seats.yaml` 1.3.0). Die PWA zählt nur und sortiert die Aufträge (Überfällige oben).
  - `lastSign` bleibt das Datum des Lebenszeichens; der Satz „was tut der Auftrag“ heißt `activity` (sonst bräche jeder ältere Melder).
  - „wartet grundlos“ zählt im Kopf unter „hängt“, denn es ist kein berechtigtes Warten.
  - Karte 382D5679 („wartet auf Lino/Vaty“) war nicht begonnen und ist hier mit erledigt (`waitingFor`, Filter „Wartet auf mich“).
  - Mitglieder sehen keines der neuen Felder (ADR 0049 unverändert).
- Grund: Lino (HITL 4.12. 14:15) sieht nicht, was läuft und wo es hängt, und dass das Brain Aufträge liegen lässt. Die Bewertung kennt nur der Orchestrator; eine zweite Bewertung im Server wäre eine zweite Wahrheit.
- Nachtrag nach Abnahme f-4db85d4a (Block, 04.12. abends; `contracts/seats.yaml` 1.4.0):
  - Der Server nimmt die Meldung so an, wie `tools/seats.py` sie schickt: `verdict.code` (deutsch) wird zu `kind`, bei `wartet_berechtigt` wird der Text nach „wartet:“ zu „worauf“, `since` der Bewertung fällt weg („hängt seit“ kommt aus `lastSign`). `verdict`, `history` und `header.verdicts` sind nachsichtig: Unlesbares fällt weg, die Meldung bleibt gültig. Grund: eine abgelehnte Meldung friert die Seite ein, und der Melder fällt nur bei `invalid_arguments` zurück.
  - Solange der Orchestrator kein `orders` schickt, werden Einträge mit `priorityLabel` „Lino-Auftrag“ im Server zu `orders` und verlassen die Warteschlange; damit stehen Linos Aufträge einmal, im eigenen Bereich, auch für die Apple-App.
  - Der Satz in `job` gilt als „gerade:“-Zeile, wenn kein `activity` kommt; `lastSign` steht als Uhrzeit („zuletzt aktiv 14:16“) statt „vor 30 Min.“; der Verlauf (`history`, letzte 5 Schritte) ist aufklappbar.
  - Im Kopf gelten die Zahlen des Brain (`header.verdicts`, auch Plätze ohne Kachel); jeder sichtbare „wartet grundlos“-Platz wandert von „wartet“ nach „hängt“, die Zählregel steht sichtbar unter „hängt“.
  - Kartentitel: der Orchestrator meldet die Karte als Kurz-ID; der Server setzt den Titel aus Todolino ein, wo der Leser die Karte lesen darf.
  - Mitglieder (ändert die Zeile oben, Lino 4.12. 14:25): bei Projekten, die sie lesen dürfen, sehen sie das Lagebild des Platzes (`activity` bzw. der `job`-Satz, `verdict`, `history`, `waitingFor`); sonst nur „Belegt“ ohne Text. Aufträge, `idleWithWork`, `verdicts` und Prüfer bleiben beim Besitzer.
  - Die Kacheln stehen direkt unter den Kopfzahlen; Aufträge und Kontingent folgen darunter, überfällige Aufträge verlinkt der Kopf.

## Anrufe: eigene VoIP-Token-Tabelle, nur das eigene Konto (04.12.2026, Karte 385ECBD5)

- Entscheidung:
  - VoIP-Tokens (PushKit) liegen in `voip_devices`, nicht als Spalte in `push_devices`. Die bestehenden Alert-Wege bleiben unverändert.
  - `start_call` klingelt nur auf den Geräten des eigenen Kontos. Ein Anruf ohne erreichtes Gerät ist sofort `missed`; ohne Antwort nach 45 s ebenfalls. Kein Wiederholen über die Outbox.
  - Der Grund des Anrufs geht nie über APNs; der Push trägt nur `callID` und `callerName`.
  - Nach „Annehmen“ startet die App das T2-U-Gespräch selbst und gibt die `callID` mit; die Server-Teile bleiben getrennt (Frage 686E9F8C, 04.12. 21:06).
- Grund:
  - Ein Alert an ein VoIP-Token (oder umgekehrt) lehnt Apple mit `DeviceTokenNotForTopic` ab, und der Server widerruft dann das Token. Eine eigene Tabelle schließt das aus, ohne die Abfragen im Alert-Weg anzufassen.
  - Karte 18C85554 sieht „Weg pro Nutzer“ vor: Jedes Brain ruft seinen eigenen Menschen an. Fremde Konten anzurufen bräuchte ein eigenes Recht.
  - Ein später Klingelton nützt nichts; das Brain schreibt bei `missed` Text.
