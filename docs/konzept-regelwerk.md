# Konzept: Regelwerk in Todolino

Karte `3C7CD471`, Erwartung f-74f1adb9, Stand 05.12.2026. **Nur Konzept, nichts ist gebaut.** Nur PWA und MCP.

Lino, 4.12. 11:34: „Regelwerk soll in Todolino integriert werden. Regeln sollen dann zukünftig aus Todolino managebar sein.“

## 1 In Kürze

- Eine Regel gehört zu **einem Projekt** und gilt für dieses und alle Unterprojekte.
- Ein Unterprojekt kann je Regel eine **Ausnahme** eintragen, immer mit Begründung. Der nächste Eintrag im Baum zählt.
- Zwei Wörter, überall gleich: **Ausnahme** = begründet und gewollt (die Karte nennt das „Abweichung“); **Verstoß** = Fund des
  Prüfskripts. „Abweichung“ entfällt in PWA und Skriptausgabe.
- Verwaltet wird in der PWA im Projekt, empfohlen als Reiter **Regeln** (Abschnitt 5).
- Das Prüfskript liest die Regeln mit einem MCP-Werkzeug, **nur lesend**. Wie geprüft wird, bleibt im Skript.
- Nach der Übernahme ist Todolino die einzige Quelle für die Regeltexte.

## 2 Was es schon gibt (und wiederverwendet wird)

Befund aus dem Code: **Bei den Projekt-Einstellungen vererbt sich heute noch kein Wert.** Pipeline-Einstellungen gelten je
Projekt, Spalten (ADR 0011), Projektgruppen (ADR 0037) und Webhook-Ausschlüsse (ADR 0035) ausdrücklich ohne Vererbung. Über den
Projektbaum vererben sich nur die **Freigaben** (ADR 0005). Das Konzept setzt deshalb beide vorhandenen Muster zusammen:

| Baustein | Vorbild | Was übernommen wird |
|---|---|---|
| Aufstieg im Baum | Freigaben, ADR 0005 (`Assignments/Responsibility.swift`: Vorfahren, eine Abfrage je Ebene) | vom Projekt zur Wurzel, Zyklusschutz |
| Speichern | Pipeline-Einstellungen (`Pipeline/PipelineSettings.swift`) | eigene Tabelle, `revision` gegen Überschreiben, Verlauf wer/wann |
| Oberfläche | Projektreiter (`ProjectPage.svelte`), Formular wie `ProjectPipelineSettings.svelte` | Reiter, ohne Recht nur lesen |
| Rechte | ADR 0005 | lesen ab `read`, ändern nur mit `manage` |

Anders als bei Freigaben beendet „Vererbung aus“ (`inherits=false`) die Regeln **nicht**: Der Schalter regelt, wer etwas sehen
darf, nicht, was gilt. Wer eine Regel im Unterprojekt nicht will, trägt eine Ausnahme ein, sichtbar und begründet.

## 3 Datenmodell

**`project_rules`** (Definition)

| Feld | Inhalt |
|---|---|
| `id`, `project_id` | Projekt, das die Regel definiert (Löschen des Projekts löscht mit) |
| `key` | Kennung wie `ENV-WURZEL`, `[A-Z0-9-]`, höchstens 40 Zeichen, nach dem Anlegen fest |
| `title`, `body` | höchstens 120 bzw. 4000 Zeichen, reiner Text |
| `level` | `must` (Muss), `should` (Soll), `may` (Kann) |
| `area` | Bereich, z. B. „Repo-Aufbau“ |
| `retired_at` | stillgelegt: bleibt im Verlauf, gilt nirgends |
| `revision`, `created_*`, `updated_*` | wie bei den Pipeline-Einstellungen |

Eindeutig: `(project_id, key)`.

**`project_rule_overrides`** (Ausnahme)

| Feld | Inhalt |
|---|---|
| `project_id`, `rule_id` | eindeutig zusammen |
| `applies` | `false` = Ausnahme (Regel gilt nicht); `true` = in einem Teilbaum wieder gültig, obwohl weiter oben ausgenommen |
| `reason` | Pflicht, höchstens 2000 Zeichen |
| `reference` | z. B. `docs/adr/0001-postgresql.md`; **Pflicht bei Muss-Regeln** (heutiges Regelwerk: nur mit begründeter ADR) |
| `revision`, `updated_*` | |

**`project_rule_events`**: Verlauf (wer, wann, ein Satz), wie `project_pipeline_settings_events`.

Grenzen: 200 Regeln je Projekt.

## 4 Vererbung und Ausnahme

Wirksame Regeln eines Projekts:

1. Kette bilden: Projekt, Eltern, … Wurzel.
2. Je Kennung zählt die **nächste** Definition in der Kette. Stillgelegte fallen weg.
3. Je Regel zählt die **nächste** Ausnahme zwischen dem Projekt und der definierenden Ebene. Ohne Ausnahme gilt die Regel.

Folgen:

- Eine Kennung, die weiter oben schon existiert, lässt sich darunter nicht neu anlegen (`422 rule_key_taken`). Was die PWA dann anbietet, hängt davon ab, wo man steht:
  Im **definierenden Projekt** „bearbeite die vorhandene Regel“ (bei einer stillgelegten: „Wieder aktivieren“), nie eine
  Ausnahme. Nur in einem **Unterprojekt** „Ausnahme eintragen“. Entsteht der Doppelfall durch Verschieben, gewinnt die nähere Definition und die
  Liste weist darauf hin.
- Verschieben eines Projekts ändert seine Regeln. Ausnahmen zu Regeln, die nicht mehr in der Kette liegen, ruhen und
  wirken wieder, wenn das Projekt zurückkommt. Der Verschiebe-Dialog nennt die Zahl der Regeln, die wegfallen oder dazukommen.
- Eine **Ausnahme** ist bewusst und begründet. Ein **Verstoß**, den das Skript findet, ist keine: Er bleibt
  rot, bis das Projekt angeglichen ist oder jemand eine Ausnahme einträgt.
- Wer ein Unterprojekt lesen darf, sieht dessen wirksame Regeln mit Text, auch geerbte. Den Namen des Quellprojekts sieht er
  nur, wenn er dieses Projekt lesen darf, sonst steht dort „aus einem übergeordneten Projekt“ (ADR 0005 Punkt 5). → Frage F4.

## 5 Oberfläche (PWA)

Bilder: `design/regelwerk/bilder/` (je Ansicht 390 px und Desktop, hell und dunkel, mit „Hier prüfen“), Prototyp
`design/regelwerk/mockups/index.html`.

| Variante | Einstieg | Dafür | Dagegen |
|---|---|---|---|
| **A, empfohlen** | Reiter „Regeln 35“ neben Aufgaben, Übersicht, Deploy | auf einen Blick: dieses Projekt hat Regeln, und wie viele; Platz für 35 Einträge | ein Reiter mehr, auch in Projekten ohne Regeln |
| B | Menü „…“ → „Regeln (35)“, Fenster wie Pipeline-Einstellungen | Projektkopf bleibt ruhig | versteckt, man sieht nicht, dass Regeln gelten |

Variante A: Der Reiter „Regeln“ ist in jedem Projekt da und der einzige Einstieg, kein zweiter Weg über das Menü „…“.
Die Zahl steht daneben, sobald Regeln gelten (eigene oder geerbte); ohne Regeln zeigt er die leere Ansicht. → Frage F6.

| Bild | Zeigt |
|---|---|
| `regelliste-*`, `variante-b-menue-*`, `variante-b-fenster-*` | Einstieg in beiden Varianten; im Wurzelprojekt steht, wo eine Regel nicht gilt; stillgelegte Regeln mit Rückweg |
| `regel-bearbeiten-*`, `regel-gespeichert-*` | Bearbeiten und der Zustand nach „Speichern“ |
| `regel-anlegen-*` | Kennungsregel und Fall „gibt es schon“ |
| `ausnahme-eintragen-*`, `projekt-ausnahme-*` | Grund und ADR mit Fehler am Pflichtfeld; Ergebnis in „lab-hub“ |
| `rueckfrage-stilllegen-*`, `rueckfrage-aufheben-*` | Folge und Rückweg für „Stilllegen“ und „Ausnahme aufheben“ |
| `leer-*`, `ladefehler-*`, `ohne-recht-*` | übrige Zustände |

Aktionen: „Bearbeiten“ (Regel wie Ausnahme), „Ausnahme eintragen“, „Ausnahme aufheben“ (mit Rückfrage), „Regel stilllegen“
(mit Rückfrage, Rückweg „Wieder aktivieren“ unter „Stillgelegt“).

| Zustand | Anzeige |
|---|---|
| Nach „Speichern“ | Liste mit „Regel gespeichert. Sie gilt ab dem nächsten Prüflauf in 8 Projekten.“ |
| Lädt | „Regeln werden geladen …“ |
| Keine Regeln | „Für dieses Projekt gelten keine Regeln.“ mit „Regel anlegen“ und „Aus Datei übernehmen“ (nur mit `manage`) |
| Ohne `manage` | Liste lesbar, „Ändern darf, wer das Projekt verwaltet.“, keine Knöpfe |
| Ladefehler, offline | „Die Regeln konnten nicht geladen werden.“ mit „Erneut versuchen“ |
| Gleichzeitig geändert (`409`) | „Jemand hat die Regel inzwischen geändert. Deine Eingabe bleibt stehen.“ |
| Pflichtfeld fehlt | Meldung am Feld, nichts wird gespeichert, die Eingabe bleibt |
| Server ohne Funktion | „Dieser Server kennt noch keine Regeln.“ |

## 6 Schnittstellen

**REST** (neuer Vertrag `contracts/rules.yaml`; REST und MCP nutzen denselben Dienst):

- `GET /v1/projects/{id}/rules` – wirksame und stillgelegte eigene Regeln (`read`)
- `POST /v1/projects/{id}/rules`, `PATCH /v1/rules/{id}` mit `revision` (`manage` am definierenden Projekt)
- `PUT` / `DELETE /v1/projects/{id}/rules/{ruleID}/override` (`manage` am Projekt mit der Ausnahme)
- `POST /v1/projects/{id}/rules/import` mit `dryRun`

**MCP, V1: ein Werkzeug**, Scope `projects:read`, Projekt in der Freigabe der Verbindung:

```
get_project_rules {projectID, knownRevision?}
```

```json
{
  "projectID": "…",
  "revision": "9f2c1a",
  "unchanged": false,
  "rules": [
    {"key": "ENV-WURZEL", "level": "must", "area": "Repo-Aufbau", "title": ".env.example im Repo-Wurzelordner",
     "body": "…", "applies": true,
     "source": {"projectID": "…", "name": "Server-Projekte"}},
    {"key": "MARIADB", "level": "should", "area": "Laufzeit", "title": "Datenbank MariaDB", "body": "…", "applies": false,
     "source": {"projectID": "…", "name": "Server-Projekte"},
     "exception": {"reason": "PostgreSQL ist entschieden (F2)", "reference": "docs/adr/0001-postgresql.md",
                   "projectID": "…", "updatedAt": "2026-12-05T09:00:00Z", "updatedBy": "Lino"}}
  ]
}
```

`revision` ist ein Prüfwert über die wirksame Liste; passt `knownRevision`, kommt nur `unchanged: true`. `source` und
`exception.projectID` fehlen, wenn die Verbindung das Projekt nicht erreicht.

**Agenten schreiben in V1 nicht.** Sonst könnte der geprüfte Agent seine eigene Regel abschalten. → Frage F3.

## 7 Prüfskript (`orchestrator/tools/regelwerk_pruefen.py`)

Ablauf je Projekt: `projectID` aus `.todolino.json` → `get_project_rules` → nur Prüfungen laufen lassen, deren Kennung kommt.

| Fall | Ausgabe |
|---|---|
| Regel gilt, Skript kennt die Kennung | ✓ oder ✗ („Verstoß“, heute „Abweichung“), Stufe aus Todolino |
| Ausnahme | „Ausnahme“ mit Grund; zählt nicht als Verstoß, `--streng` bleibt grün |
| Neue Regel ohne Prüffunktion | „von Hand prüfen“ |
| Prüffunktion ohne Regel (stillgelegt) | läuft nicht |
| Kein `.todolino.json` | Fehler mit Hinweis (heute: Timetrack) |

- **Anmeldung** (eigene Entscheidung): `regelwerk_pruefen.py anmelden` meldet das Skript einmal als eigene Verbindung an
  (OAuth wie jeder MCP-Client, nur `projects:read`), Token im macOS-Schlüsselbund. Widerrufbar unter „Verbindungen“.
- **Ohne Netz:** letzte Antwort aus `~/.cache/regelwerk/<projectID>.json`; die Ausgabe nennt „Regeln vom `<Datum>`“. Ohne
  Zwischenspeicher Abbruch mit Exitcode 2, nie stillschweigend mit eigenen Regeln.
- `--regeln DATEI` liest dieselbe JSON-Antwort aus einer Datei (Tests, CI ohne Anmeldung).
- Regeltexte sind für das Skript reine Daten: Nichts daraus wird ausgeführt.
- Die Liste der Projekte und die Datei-Prüfungen selbst bleiben im Skript.

## 8 Migration der heutigen Regeln

Quelle: `orchestrator/docs/regelwerk-server-projekte.md` (Fassung R9). Zielprojekt: neues Projekt **„Server-Projekte“**, die
sieben Server-Projekte hängen darunter (→ Frage F1). Übernahme über „Aus Datei übernehmen“ mit Vorschau; gleiche Kennung
wird aktualisiert statt doppelt angelegt.

| Bereich | Kennungen (Muss, wenn nicht anders genannt) | Prüfung |
|---|---|---|
| Laufzeit | STATELESS, SECRETS, HEALTH, MULTI-ARCH, DOCKERFILE, LIMITS (Soll), UPDATE-CONFIG (Soll), MARIADB (Soll) | Skript |
| Repo-Aufbau | ENV-WURZEL, ENV-ORT, ENV-IGNORIERT, FESTE-SCHLUESSEL, SWARM-STACK, DOKU-BETRIEB, ADR (Soll), TODOLINO (Soll) | Skript |
| Deploy-Branch | DEPLOY-BRANCH | Skript |
| CI und Images | IMAGE-GHCR, IMAGE-TAGS, IMAGE-LABELS (Soll), AENDERUNGSLISTE (Soll) | Skript |
| Datenbank | MIGRATION-JOB, BACKUP-VOR-UPDATE | Skript |
| Betrieb | UPDATE-SH, UPDATE-DRYRUN, UPDATE-RUECKWEG | Skript |
| Agenten | E2E-SYSTEMPROTOKOLLE | Skript |
| ohne Kennung bisher | COMPOSE (Kann), S3, TLS-PQ, CRYPTO-SHREDDING, LOGS-OHNE-GEHEIMNISSE, EXPAND-CONTRACT, SERVER-PR, DEPLOY-NUR-LINO | von Hand |

27 geprüfte + 8 von Hand = **35 Regeln**. Stufen und Wortlaut wie im Dokument.

Ausnahmen beim Start: genau **eine**, lab-hub/MARIADB (F2, ADR 0001). Die übrigen heutigen ✗ sind Verstöße, die laut F5
je Projekt angeglichen werden; sie werden nicht als Ausnahme eingetragen.

Reihenfolge:

1. Server und PWA (Tabellen, Dienst, REST, Reiter, Import), MCP-Werkzeug; Tests zuerst rot, E2E für Anlegen, Erben, Ausnahme.
2. Import als JSON aus dem Dokument erzeugen, Vorschau ansehen, übernehmen (Handgriff Lino).
3. Skript umstellen; **Gegenprobe**: Ergebnis mit alter und neuer Quelle ist je Projekt gleich (außer der Ausnahme).
4. Im Dokument die Regeltexte durch den Verweis auf Todolino ersetzen und die fest eingetragenen Titel/Stufen im Skript
   löschen. Bestandsaufnahme, Entscheidungen und Vorlage bleiben im Dokument (→ Frage F5).

Nicht in V1: Prüfergebnisse in Todolino speichern, Regeln in der Apple-App, automatische Karten bei Verstößen (Prüfstand: → Frage F7).

## 9 Offene Fragen an Lino

| Nr. | Frage | Empfehlung | Sonst |
|---|---|---|---|
| F1 | Wo liegen die Regeln? Achtung: Verschieben unter ein neues Projekt ändert auch, wer die sieben Projekte sieht (ADR 0005). | Neues Projekt „Server-Projekte“, die sieben darunter, Freigaben vorher ansehen | Regeln an eine Projektgruppe hängen (Gruppen vererben heute bewusst nichts, ADR 0037) |
| F2 | Muss eine Ausnahme von einer Muss-Regel weiterhin eine ADR nennen? | Ja, Pflichtfeld | Begründung reicht |
| F3 | Dürfen Agenten Regeln ändern? | Nein, nur Personen in der PWA | Brain mit Vollmacht und deinem Zitat, wie bei den Pipeline-Einstellungen |
| F4 | Sieht jemand, der nur ein Unterprojekt hat, auch die geerbten Regeltexte? | Ja, sie gelten ja für ihn; Quellname bleibt verborgen | Nur Regeln aus Projekten, die er lesen darf |
| F5 | Was passiert mit dem Dokument im Orchestrator? | Regeltexte dort löschen, Verweis auf Todolino | Zusätzlich als Export erzeugen lassen |
| F6 | Wie kommt man zu den Regeln? | Variante A: eigener Reiter im Projekt | Variante B: Menü „…“ wie Pipeline-Einstellungen |
| F7 | Soll Todolino auch den Prüfstand je Projekt zeigen (✓/Verstoß)? | Erst nur Regeln verwalten; Prüfstand als eigene Karte danach | Gleich mitbauen: das Skript bräuchte dann ein Schreibwerkzeug |
