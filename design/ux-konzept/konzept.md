# UX-Konzept Todolino-PWA: weniger Orte, ein Kartenfenster, Zeitleiste

Karte `607DB96E` (Zeitleiste: `8F6C48E2`). Reines Konzept auf Stand `d429788`, nichts umgebaut. Grundlage:
[Ist-Aufnahme](ist-aufnahme.md). Bilder: [Übersichtstafel](tafel.png), [Wireframes](wireframes/index.html)
(PNGs in `wireframes/png/`, neu rendern aus `web/`: `node ../design/ux-konzept/wireframes/render.mjs`).
Nachtrag 3.12.2026: §10 „Chat sichtbarer machen“ (Karte `8085EBED`), Mockups in `chat/png/`, Kurzfassung für Lino: [chat/kurzfassung-r7.pdf](chat/kurzfassung-r7.pdf).

## 0. Empfehlung

1. **Fünf Bereiche statt 15 Menüzielen:** Für dich · Aufgaben · Projekte · Zeitleiste · Suche; Einstellungen hinter dem eigenen Namen.
2. **Ein Kartenfenster** statt zwei; Listenzeilen ohne „Details/Vergrößern/Bearbeiten“.
3. **Zusammenlegen:** Für dich + Überblick + Jetzt; Heute + Anstehend + Als Nächstes + Eingang + Kalender; 28 Einstellungsseiten → 10.
4. **Zeitleiste** als eigene Hauptansicht, mit neuem Feld „Beginn“ und einem eigenen Lese-Endpunkt; zuerst nur lesen, dann ziehen.

Ehrlich vorweg: Die Klickwege sind schon kurz. Der Gewinn liegt darin, dass es je Frage **einen** Ort gibt.

## 1. Leitlinien
- Ein Ding, ein Ort. Ansichten sind **Umschalter** derselben Daten, keine eigenen Seiten.
- Sichtbarer Umschalter statt Popover, wenn häufig benutzt; Popover nur für Seltenes.
- Reiter, Zähler und Hinweise erscheinen nur, wenn es Daten gibt.
- Erklärtext höchstens eine Zeile, Rest hinter „Mehr erfahren“.
- Alte Adressen leiten um; Lesezeichen, Mail-Links und App-Deeplinks bleiben gültig (`routing.ts` kann das schon).

## 2. Informationsarchitektur

```
Für dich     /for-you      Braucht dich (Alle · Fragen · Reviews · Fällig) | Läuft | Verlauf | Brain*
Aufgaben     /tasks        Heute · Anstehend · Als Nächstes · Eingang   — Darstellung: Liste | Kalender
Projekte     /project/:id  Liste | Board | Zeitleiste | Abhängigkeiten    + Seitenpanel „Projekt“
Zeitleiste   /timeline     alle Projekte, Projekt oder Projektgruppe
Suche  ⌘K    /search       Suche, gespeicherte Filter, Labels
(Name unten) /settings     Konto · Anmeldung · Darstellung & Mitteilungen · Teams & Freigaben · Agenten-Zugriff · Hilfe
                           Verwaltung: Konten · Server · Zustellung · Regeln
Karte        ?card=…       Übersicht | Verlauf | Technik*          (* nur wenn vorhanden)
```

## 3. Navigation

**Desktop (≥ Menü-Breakpoint):** Seitenleiste von oben: „+ Aufgabe“ (Taste `Q`), 5 Bereiche (nur „Für dich“ mit Zähler; seit §10.10 tragen zusätzlich Projekte mit neuen Chat-Nachrichten „n neu“ im Projektbaum und am Handy der Reiter „Projekte“ die Summe), Favoriten,
Projektbaum (eigene, geteilte, je Team eine Überschrift), unten Name → Einstellungen. Kein zweiter Kopfbereich mit Glocke, Hilfe und
Konto-Menü. Die Leiste bleibt einklappbar. Inhaltskopf: Titel, Ansichtsumschalter, höchstens zwei Knöpfe.

**Handy:** Tableiste **Für dich · Aufgaben · Projekte · Zeitleiste · Suche**. Kopfzeile: Zurück/Titel, rechts „+“ und Avatar
(Einstellungen). Kein schwebender Knopf, keine Schublade, kein doppeltes „Menü“. Der Tab „Projekte“ zeigt „Zuletzt“, Favoriten und den Baum.

## 4. Alt → neu (nichts verschwindet ohne Ziel)

### Ansichten

| Alt | Neu |
|---|---|
| Für dich (Fragen, Reviews, Bestätigungen, Zugriffsanfragen, Überfälliges) | Für dich › **Braucht dich**; Desktop mit Detailspalte rechts |
| Für dich › Neuigkeiten mit Bildern | Für dich › **Verlauf** (je Karte gebündelt, Bild-Zoom bleibt) |
| Überblick › Offene Fragen, Reviews (inkl. Sammelentscheidung, Rückgängig) | Für dich › Braucht dich, Filter „Fragen“/„Reviews“; Mehrfachauswahl bleibt |
| Überblick › Board (Features, Backlog, Kanban/Liste, Sync-Stand, Wächter-Lage, Repository-Zeile) | Für dich › **Läuft** (Liste je Projekt, Lage-Zeile oben); Kanban bleibt in der Projektansicht „Board“ |
| Überblick › Updates | Für dich › Verlauf |
| Jetzt (Kacheln, läuft, ohne Lebenszeichen, ruhige Projekte) | Für dich › Läuft |
| Aktivität (mit Projektfilter) | Für dich › Verlauf, Filter „Projekt“ und „Alle Ereignisse“ |
| Brain | Für dich › Brain (nur wenn verbunden) |
| Eingang, Heute, Anstehend, Als Nächstes | Aufgaben › vier Segmente; Überfälliges steht in „Heute“ oben |
| Kalender (Woche, Monat, Ziehen, „Start und Dauer“, Ungeplante) | Aufgaben › Darstellung „Kalender“ |
| Suche + Filter und Labels | Suche (Filter und Label-Verwaltung als Abschnitte); `/filter` leitet um |
| Teams (anlegen, einladen, annehmen) | Einstellungen › Teams & Freigaben; Team-Überschrift im Projektbaum führt dorthin; Einladungen zusätzlich in „Braucht dich“ |
| Agenten (Runner koppeln, Geräte, Projekt verbinden, Aufträge) | Einstellungen › Agenten-Zugriff › Runner; laufende Aufträge in „Läuft“, Auftrag freigeben an der Karte |
| Hilfe (5 Seiten, Doku/Fehler/Änderungen) | Einstellungen › Hilfe (eine Seite mit Abschnitten); `?` öffnet weiter die Tastaturkürzel |
| Setup, Recovery, Consent, E-Mail bestätigen | unverändert |

### Projekt

| Alt | Neu |
|---|---|
| Popover „Anzeige“: Ansicht Liste/Board/Graph | Umschalter im Kopf (1 Klick); Graph heißt „Abhängigkeiten“, behält Optionen, Builds und Erledigt-Historie |
| Popover „Anzeige“: Sortierung, Gruppierung, Erledigte | bleibt als kleines Popover „Filtern“ |
| Popover „Anzeige“: Modus Klassisch/Projektmanagement, „auf Unterprojekte“ | entfällt als Schalter (Entscheidung 3): Agenten-Elemente erscheinen, sobald Daten da sind |
| Reiter Aufgaben/Überblick (Management) | Chip „3 brauchen dich“ im Kopf → Für dich, nach Projekt gefiltert; Agenten-Auftrag (Brief) ins Panel |
| „…“-Menü: Favorit, Umbenennen, Farbe, Meilensteine, Gruppen, Pipeline | Seitenpanel **„Projekt“** mit Abschnitten Allgemein · Teilen · Gruppen · Meilensteine · Pipeline |
| Teilen-Knopf, Rollen-Chip | Teilen-Knopf öffnet Panel-Abschnitt „Teilen“; Rolle steht dort und im Hinweisbanner bei Nur-Lesen |
| Kommentar-Symbol → Dialog | Knopf „Chat“ im Kopf öffnet das Panel im Abschnitt „Chat“ |
| Kontextmenü Projekt (9 Einträge), Spaltenmenü, Brotkrumen, Beschreibung | unverändert |

### Karte und Zeilen

| Alt | Neu |
|---|---|
| Aufgabenfenster „Details“ (Planung, Wiederholung, Erinnerungen, Labels, Anhänge, Kommentare) | Seitenspalte bzw. Abschnitte des Kartenfensters; speichert sofort, kein „Planung speichern“; `?task=` leitet auf `?card=` um |
| Zeile: Status, Details, Vergrößern, Bearbeiten | Häkchen + Titel (öffnet Karte); Status und Verschieben im Kontextmenü (Rechtsklick, langes Drücken, „⋯“ bei Fokus) |
| Reiter Übersicht · Aktivität · Bericht · Pipeline · Änderungen · Tests | Übersicht · Verlauf (Aktivität + Bericht) · Technik (Pipeline, Änderungen, Tests, Live), nur mit Daten |
| Board-Kartenmenü und Karten-„…“ | ein gemeinsames Menü (Link kopieren, Projekt öffnen, hoch/runter, Spalte, Status, löschen) |

### Menüs, Popover, Dialoge

| Alt (Anzahl) | Neu |
|---|---|
| Popover 9: Anzeige, Projekt „…“, Board-Karte, Spalte, Projekt-Kontext, Glocke, Konto, Hilfe, Karten-„…“ | **4**: Filtern, Projekt-Kontext, Spalte, Karte. Glocke → Braucht dich; Konto (inkl. Design, Berechtigungen, Verwaltung, Abmelden) und Hilfe → Einstellungen |
| Dialoge 18 | **11**: Aufgabenfenster, Kommentare, Pipeline, Gruppen, Farbe, Meilensteine, Teilen entfallen (Karte bzw. Panel „Projekt“). Es bleiben Schnell-Anlegen, Karte, Bild-Zoom, Kalendertermin, Spalte löschen, Projekt anlegen, Tastaturkürzel, Konto-Bestätigung, Datenlöschung, Übertragung, Sprachdaten löschen |

### Einstellungen: 28 → 10 Seiten (alte Adressen springen zum Abschnitt)

| Neue Seite | Alte Seiten |
|---|---|
| Konto | Profil, Sitzungen, Daten; Abmelden |
| Anmeldung | Passkeys, Wiederherstellung |
| Darstellung & Mitteilungen | Darstellung, Benachrichtigungen, E-Mail |
| Teams & Freigaben | Teams (bisher Hauptmenü), Berechtigungen |
| Agenten-Zugriff | Verbundene Apps, MCP, Brain-Vollmacht, Projektgruppen, Webhook, Runner, Agenten (bisher „Mehr“) |
| Hilfe | 5 Hilfeseiten |
| Verwaltung › Konten | Konten, Einladungen |
| Verwaltung › Server | Server, System, Instanz, Apple |
| Verwaltung › Zustellung | Mail, Push |
| Verwaltung › Regeln | Anmeldung, Limits, Live, Aufräumen, Speicher |

„Agenten-Zugriff“ ist verbindungszentriert: eine Zeile je Verbindung mit Projekten/Gruppen und dem Schalter „Vollmacht“;
Details (Zustimmungstext, Ausschlüsse) klappen dort auf. Sicherheitsrelevante Bestätigungen bleiben unverändert.

## 5. Klickzahlen vorher → nachher

Ohne Tippen und Scrollen; „vorher“ aus der Ist-Aufnahme, „nachher“ aus dem Konzept (noch nicht gemessen).

| Aufgabe | Desktop | Handy |
|---|---|---|
| 1 Karte anlegen (offenes Projekt) | 3 → **2** (Enter legt an und schließt, ⇧Enter für die nächste) | 3 → **2** |
| 1 … in anderes Projekt | 5 → **4** | 5 → **4** |
| 2 Frage beantworten, sichtbar | 1 → 1 | 1 → 1 |
| 2 … gezielt unter vielen | 3 → **2** (Filter „Fragen“) | 4 → **2** |
| 3 Review mit Bericht entscheiden | 2 → 2 (Detailspalte, Liste bleibt stehen) | 2 → 2 |
| 3 … gezielt unter vielen | 3 → **2** | 4 → **2** |
| 4 Projekt wechseln | 1 → 1 (mehr Projekte ohne Scrollen) | 2 → 2 („Zuletzt“, ohne Scrollen) |
| 5 Brain-Vollmacht öffnen | 3 → **2** | 3 → **2** (ohne Scrollen) |
| Zusatz: Liste ↔ Board | 2 → **1** | 2 → **1** |

Ergänzung 28.11.2026 (Karte `A42C423B`, Lino): Der Hauptknopf „Aufgabe erstellen“ (Seitenleiste oben links, „+“ in der
Kopfzeile am Telefon) öffnet das große Kartenfenster als Entwurf mit allen Feldern (Titel, Beschreibung in Markdown mit
Vorschau, Projekt, Spalte, Priorität, Fälligkeit, Etiketten, Anhänge). „Anlegen“ speichert und zeigt im selben Fenster die
gespeicherte Karte; „Abbrechen“, Esc oder „×“ verwerfen ohne Rest. Schnell-Anlegen aus Zeile 1 bleibt, aber nicht hinter dem
Hauptknopf: Taste `q` (Dialog) und Enter in der Eingabezeile der Liste bzw. Spalte. Das Feld „Zuständig“
steht seit Karte `E9300901` in Karte und Entwurf.

Ergänzung 28.11.2026 (Karte `E9300901`): „Braucht dich“ hat den Umschalter „Für mich“ (Standard, wenn nicht leer) · „Alle“;
der Filter „Meine“ der Projektansicht sitzt im bestehenden Anzeige-Menü (später im Popover „Filtern“). „Zuweisen“ heißt an Frage
und Review „Weitergeben“. Die Zusammenlegung aus Schritt 4 bleibt offen.

| Orte und Bedienelemente | vorher | nachher |
|---|---:|---:|
| Menüziele der Seitenleiste (ohne Projekte) | 15 (10 sichtbar + 5 unter „Mehr“) | 5 (+ Einstellungen unten) |
| Einstellungsseiten (+ Hilfe) | 28 (+5) | 10 (Hilfe darin) |
| Popover-Menüs / Dialoge | 9 / 18 | 4 / 11 (+ 1 Seitenpanel) |
| Kartenreiter / Detailfenster je Aufgabe | 6 / 2 | 3 / 1 |
| Bedienelemente je Listenzeile | 5 (Häkchen, Status, Details, Vergrößern, Bearbeiten) | 2 (Häkchen, Titel; „⋯“ bei Fokus) |

## 6. Zeitleiste (eigene Hauptansicht)

Eigene Gestaltung; die Merkmale der Karte `8F6C48E2` sind der Wunschumfang.

### Aufbau und Verhalten (Desktop)
- **Links** Zeilen, gruppiert nach Meilenstein (Standard) oder Projekt; Gruppen einklappbar. Karten ohne Termin liegen unten in
  „Ohne Termin (n)“ und lassen sich auf die Achse ziehen.
- **Rechts** Balken von Beginn bis Fällig; Zoom Tag · Woche · Monat; Heute-Linie und Knopf „Heute“. Nur Fälligkeit: Punkt.
  Nur Beginn: offener Balken.
- **Fortschritt** als dunklerer Anteil im Balken, Zahl daneben; ohne Angabe kein Anteil.
- **Meilensteine** als Raute auf der Gruppenzeile; Seitenspalte mit Meilensteinen (Sprungziel) und gespeicherten Ansichten.
- **Abhängigkeiten** als Pfeile (Ende → Start). **Konflikte** rot, gestrichelt und mit Text, z. B. „4 Tage zu spät: Vorgänger endet nach
  Beginn“. Farbe nie als einziges Zeichen.
- **Detailspalte** rechts (dieselbe wie im Kartenfenster): Beginn/Fällig mit −/+ je Tag, Dauer, Fortschritt, „hängt ab von“,
  „blockiert“, letzte Aktivität, „Karte öffnen“.
- **Bearbeiten:** Balken verschieben, Ränder ziehen, vom Balkenende auf eine Karte ziehen legt eine Abhängigkeit an. Rückgängig-Hinweis
  nach jeder Änderung. Nachfolger werden **nicht** automatisch verschoben; Angebot „Nachfolger mitverschieben (2)“.
- **Tastatur:** ↑↓ Zeile, ←→ ein Tag, ⇧←→ Dauer, Enter Detail. Jede Zeile hat eine Textfassung für Screenreader.
- **Rechte:** Nur-Lesende sehen alles ohne Griffe; unsichtbare Vorgänger erscheinen wie heute gar nicht.

### Handy
- Hochformat: gruppierte Liste, je Zeile Titel, Termin und ein Mini-Balken auf gemeinsamer 4-Wochen-Achse (Kopf bleibt stehen),
  Heute-Linie, Konflikttext unter dem Titel. Wischen auf der Achse blättert um eine Woche.
- **Kein Ziehen** (Kollision mit Scrollen). Tippen öffnet ein Blatt mit −1 Tag/+1 Tag/+1 Woche für Beginn und Fällig und die Abhängigkeiten.
- Querformat ab ca. 700 px: Desktop-Diagramm ohne Seitenspalte.

### Datenmodell: vorhanden und Lücken (am Code belegt)

| Bedarf | Heute | Lücke / Vorschlag |
|---|---|---|
| Beginn und Ende | `task_planning`: `due_at`, `planned_at`, `planned_minutes` (`PlanningExtModels.swift:87-101`); Dauer 5 bis 1440 Minuten (`planning-ext.yaml` 1.1.0) | **Kein mehrtägiger Beginn.** Neues optionales Kalenderdatum `start_on`; Balken `start_on`→`due_at`, Rückfall `planned_at`. `planned_at` nicht umdeuten: Kalender und automatischer Start hängen daran (Änderung widerruft `autoStart`) |
| Daten für viele Karten | `GET /v1/planning/schedule` (`PlanningExtController.swift:34`): höchstens 62 Tage (`PlanningExtService.swift:58`), 500 Einträge, ohne Fortschritt, Meilenstein, Kanten | **Neu** `GET /v1/planning/timeline?from&to&projectID|groupID`: Zeilen mit Beginn, Fällig, Fortschritt, Meilensteinen, Kanten, Konflikten; Fenster ca. 400 Tage, seitenweise |
| Abhängigkeiten | `planning_dependencies` (`PlanningExtModels.swift:106`), anlegen/löschen mit Zyklusprüfung; `GET /dependencies` nur je Projekt, ohne `plannedAt` (`PlanningExtController.swift:12-22`) | Nur Ende → Start ohne Puffer: reicht für Version 1 |
| Konflikte | Server liefert `after_due`, `prerequisite_open`, `prerequisite_later`, `repository_overlap` (`ScheduleService.swift:210-239`), gerechnet auf `plannedAt` | auf `start_on` erweitern, „Tage zu spät“ mitliefern |
| Meilensteine | `title`, `due_at` (`PlanningExtModels.swift:115`); nur anlegen, auflisten, löschen, zuordnen (`PlanningExtController.swift:46-50`) | **Ändern fehlt** (`PATCH`: Titel, Datum). Karte in mehreren Meilensteinen: Gruppierung nach dem frühesten, Rest als Chip |
| Fortschritt | Meldungen in `task_progress_notes` (`CommandCenterModels.swift:149`), berechneter Wert im Kartenkontext | in den Timeline-Endpunkt übernehmen, gesammelt laden |
| Gespeicherte Ansichten | `discovery_saved_filters` speichert nur Filterkriterien (`DiscoveryModels.swift:31`) | Version 1: Adresse (`?zoom=&group=`) plus lokal; später Feld „Darstellung“ |
| MCP, Apple | `update_task_planning` kennt `start_on` nicht | Vertrag, MCP-Werkzeug und Handbuch im selben Schritt; Feld nur schreiben, wenn der Schlüssel im Body steht (wie `plannedMinutes`) |
| Leistung (Hinweis) | `addDependency` lädt alle Kanten (`PlanningExtService.swift:139 ff.`) | Der Timeline-Endpunkt darf nur Kanten der gewählten Karten laden |

## 7. Umbau in einzeln auslieferbaren Schritten

Aufwand als grobe Schätzung in Agententagen (ein Umsetzungsagent samt Tests, ohne Review-Wartezeit). Jeder Schritt: Test zuerst,
E2E, hell/dunkel, Desktop/Handy, Weiterleitungen alter Adressen.

| # | Schritt | Inhalt | Aufwand | Hängt ab von |
|---|---|---|---:|---|
| 1 | Lesbarkeit | Markdown in „Für dich“ richtig und gekürzt, Erklärtexte kürzen, leere Reiter ausblenden, Plus-Knopf verdeckt nichts | 1 | – |
| 2 | Ein Kartenfenster | Aufgabenfenster ins Kartenfenster, Zeilen aufräumen, 3 Reiter | 3–4 | – |
| 3 | Navigation + Aufgaben | 5 Bereiche, neue Tableiste, Segmente inkl. Kalender, Teams/Agenten/Hilfe umgezogen | 3–4 | – |
| 4 | Für dich als Zentrale | Überblick, Jetzt, Aktivität, Brain zusammenführen, Detailspalte | 4–5 | 2, 3 |
| 5 | Projektkopf + Panel | Umschalter, Panel „Projekt“, Modus-Schalter entfernen | 2–3 | 4 (Ersatz für Projekt-Überblick) |
| 6 | Einstellungen | 10 Seiten, „Agenten-Zugriff“; Sicherheitsprüfung wegen Vollmacht | 3 | 3 |
| 7 | Zeitleiste, Daten | `start_on`, Timeline-Endpunkt, Meilenstein ändern, Vertrag, MCP, Migration | 2–3 | – |
| 8 | Zeitleiste, lesen | Desktop-Diagramm, Handy-Liste, Detailspalte mit −/+ | 4–5 | 7, 3 |
| 9 | Zeitleiste, ziehen | Ziehen, Verbinden, Tastatur, Rückgängig | 3–4 | 8 |
| | **Summe** | | **25–32** | |
| 10a | Chat: Reiter im Projekt | §10: Reiter „Chat“, Gesprächsliste, Gelesen-Stand, #-Verweise, Web und Apple | 4–5 | – |
| 10b | Chat: Assistent | §10: Seitenleisten-Assistent über den Runner (Claude-Abos), Lesen und Antworten, Hinweis „Runner nicht erreichbar“ | 4–5 | 10a |
| 10c | Chat: Kommentieren und Aufträge ans Brain | §10: Kommentar an eine Karte und Auftrag ans Brain, je mit einem Tipp gesendet | 2–3 | 10b |
| 10d | Chat: Erweiterungen | §10: weitere Befugnisse nach Bedarf (z. B. Karte anlegen, Planung ändern); erst nach neuer Entscheidung | offen | 10c |
| | **Summe Schritt 10** | (nicht in der Summe oben, ohne 10d) | **10–13** | |

**Reihenfolge:** 1 → 2 → 3 → 4 → 5 → 6, danach 7 → 8 → 9. Ist die Zeitleiste dringender: 7 und 8 nach Schritt 3 vorziehen
(7 ist unabhängig). Schritt 3 hat als einziger einen sichtbaren Bruch; er kommt in einem Stück.

**Erfolg prüfen:** Klickwege mit `ist/klickwege.spec.ts` nach jedem Schritt neu messen; Lino probiert Schritt 2 und 3 am Handy.

**Risiken:** viele bestehende E2E-Specs hängen an Menüs und Test-IDs (Anpassung ist in den Schätzungen nur grob enthalten);
„Für dich“ darf nicht selbst überladen werden (Segmente laden getrennt); Datum ohne Uhrzeit braucht eine klare Zeitzonenregel.

## 8. Offene Entscheidungen für Lino

1. **Navigation:** (a, empfohlen) fünf Bereiche wie oben · (b) nur Schritte 1, 2, 6 und das Menü so lassen.
2. **Beginn in der Zeitleiste:** (a, empfohlen) neues Datum „Beginn“ · (b) „Geplanter Start“ wiederverwenden (ohne Migration, aber
   Kalender und automatischer Start verschieben sich mit).
3. **Modus Klassisch/Projektmanagement:** (a, empfohlen) abschaffen, Agenten-Elemente zeigen sich bei Daten · (b) als Projekt-Einstellung behalten.

4. **Chat (§10):** Laufzeit, Begrenzung, Befugnisse (3.12.2026) sowie alle sieben Rückfragen (4.12.2026) hat Lino entschieden (§10.0). Offen ist nichts mehr. Die Fragen stellte das Brain einzeln an Karte `8085EBED`; Wortlaut in [chat/kartentexte.md](chat/kartentexte.md).

## 9. Folgen für die Apple-App

Die Apple-App sollte dieselben fünf Bereiche, ein Kartenfenster und die Zusammenlegungen übernehmen und muss `start_on` samt
Timeline-Endpunkt und Weiterleitung alter Deeplinks kennen. Die Zeitleiste kommt dort erst nach der PWA (iPad/Mac Diagramm, iPhone Liste),
und ältere App-Versionen dürfen das neue Feld beim Speichern der Planung nicht löschen.

## 10. Chat sichtbarer machen (Schritt 10, Karte `8085EBED`)

Reines Konzept auf Stand `b42de2da`, nichts gebaut. Anlass (Lino, 3.12.2026, 19:40): Der Chat soll deutlich präsenter werden.
Zwei Ideen waren zu prüfen: (1) ein persönlicher Assistenten-Chat in der Seitenleiste je Nutzer, (2) ein Reiter „Chat“ je Projekt
neben Überblick und Deploy. Kurzfassung für Lino: [chat/kurzfassung-r7.pdf](chat/kurzfassung-r7.pdf). Alle Bilder: `chat/png/`, Dateinamen enden auf die Fassung, in der sie zuletzt geändert wurden (`-r3` die meisten Bilder, `-r4` `assistent-nicht-frei`, `-r7` `projekt-chat-kommentieren-*`, `projekt-chat-nur-lesen*` und die Kurzfassung)
(neu rendern aus `web/`: `node ../design/ux-konzept/chat/render.mjs`, prüft Kontrast und Überlauf, Stand: 0 Befunde).

### 10.0 Entschiedenes

1. **Ein Chat-Kern, zwei Einstiege (Variante C, entschieden).** Reiter „Chat“ im Projekt für das Team, „Assistent“ in der Seitenleiste für
   jede Person allein. Beide benutzen dieselben Gespräche, dasselbe Eingabefeld und dieselben Verweise auf Karten.
2. **Zuerst der Reiter** (Schritt 10a, entschieden): Er braucht keinen Runner und hilft Vaty sofort. Der Assistent folgt in zwei Stufen
   (10b lesen und antworten, 10c kommentieren und Aufträge ans Brain).

**Entschieden von Lino (Kartenchat an `8085EBED`, Kommentar `EA8FE21C`, 3.12.2026, 20:54).** Das gilt, es ist keine Empfehlung mehr:

| Thema | Entscheidung (Linos Wortlaut) | Wo eingearbeitet |
|---|---|---|
| Laufzeit | „Mac/Runner aus: Hinweis ‚Runner nicht erreichbar‘, kein API-Rückfall.“ | §10.6, Bild `assistent-runner-aus` |
| Begrenzung und Nutzer | „Kontingent vorerst unbegrenzt.“ „Vaty zahlt Ultra und darf ihn voll nutzen; keine weiteren Nutzer.“ „Chats dürfen Ultra und die Pro-Konten nutzen.“ | §10.7, §10.8, Bild `assistent-nicht-frei` |
| Befugnisse | „Der Chat darf Karten kommentieren und Aufträge ans Brain geben; erweiterbar halten.“ | §10.5, Bilder `assistent`, `assistent-kommentar` |
| Schreibrolle | „Chatten darf jeder mit Rolle ‚Bearbeiten‘ im Projekt (aktuell 2 Nutzer).“ Dass der Satz für den Projekt-Chat gilt, hat Lino am 4.12. bestätigt (Frage 7). | §10.3, §10.8, Bild `projekt-chat-nur-lesen` |
| Telefonie | „Telefonie T2 nutzt dieselbe Assistenten-Logik, gemeinsam entwerfen.“ | §10.9 |

**Entschieden von Lino als Antwort auf die Rückfragen an Karte `8085EBED` (4.12.2026, ab 07:22).** Wortlaut wie vom Brain übermittelt:

| Frage | Linos Antwort | Folge im Konzept |
|---|---|---|
| 1 Variante | „Empfohlen: beides auf einem gemeinsamen Chat-Kern, zuerst Reiter ‚Chat‘ im Projekt, danach der Assistent in der Seitenleiste“ | Variante C gilt (§10.2); Reihenfolge 10a, dann 10b und 10c |
| 2 Ort des Chats | „Empfohlen: Ja, der Reiter ist der eine Ort; die alte Adresse leitet um“ | Reiter ersetzt Kopfknopf, Panel-Abschnitt und Kommentar-Dialog (§10.3, ändert §4) |
| 3 Aufträge von Vaty | „Alle Aufträge starten sofort, das Brain fragt nur bei Unklarheit zurück“ | keine Freigabe durch Lino vor dem Start (§10.5); weicht von der früheren Empfehlung ab |
| 5 Mitteilungen | „Empfohlen: Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar“ | Tabelle in §10.10 gilt |
| 6 Weitere Personen | „Empfohlen: Du trägst das Konto in der Verwaltung ein; andere sehen ‚vorerst nur für Lino und Vaty‘ und können bei dir anfragen“ | Liste der Konten in der Verwaltung, Anfrage an Lino (§10.7, §10.8) |
| 7 Schreibrolle im Projekt-Chat | „Empfohlen: Ja, Projekt-Chat ab ‚Bearbeiten‘; an einzelnen Karten schreibt ‚Kommentieren‘ weiter wie heute“ | „Kommentieren“ liest im Projekt-Chat mit und schreibt in Kartengesprächen weiter, auch im Reiter (Tabelle in §10.3) |
| 4 Kundenprojekte | „Kunden Projekte und andere Projekte sollen nicht mehr unterschieden werden. Ist also egal“ | der Assistent liest jedes Projekt, das die Person sehen darf; kein Schalter je Projekt (§10.8); weicht von der früheren Empfehlung ab |

Der Wortlaut des Kommentars `EA8FE21C` stammt aus den Abnahmeberichten des Brain (dort in Teilen zitiert, deshalb hier als einzelne Sätze); die Konzeptsitzung war nicht bei Todolino angemeldet und hat den Kommentar
nicht selbst gelesen. Auslegungen dieser Sitzung sind in den Abschnitten als **Annahme** markiert.

### 10.1 Heute (am Code belegt)

| Was | Wo | Problem |
|---|---|---|
| Kartenchat, je Frage und Review ein eigener Faden | Kartenfenster (`TaskComments.svelte`; `comments.question_id`, `review_id`) | nur sichtbar, wenn man die Karte öffnet |
| Projekt-Kommentare | Kommentar-Symbol im Projektkopf → Dialog (`ProjectComments.svelte`) | versteckt; §4 plante nur einen Abschnitt im Projekt-Panel |
| Brain-Kanal mit Sprachnachrichten (Telefon T1) | Für dich › Brain, nur wenn verbunden (`BrainView.svelte`) | nur für Lino, kein Bezug zu Projekt oder Karte |
| Gelesen-Stand je Gespräch | nicht vorhanden (Suche nach `unread`, `lastRead` in `Sources/` ohne Treffer) | niemand sieht, wo es Neues gibt |

Projektreiter heute: Aufgaben · Überblick (nur im Modus Projektmanagement) · Deploy (`ProjectPage.svelte:120`).

### 10.2 Varianten

![Vier Varianten im Vergleich](chat/png/varianten-desktop-hell-r3.png)

| | A nur Assistent | B nur Reiter „Chat“ | **C beides, ein Kern (entschieden)** | D „Chat“ als 6. Hauptbereich |
|---|---|---|---|---|
| Team sieht alles an einem Ort | nein | ja | ja | ja, aber ohne Projektbezug |
| Hilfe über Projekte hinweg | ja | nein | ja | nein |
| Nutzen, wenn der Runner aus ist | keiner | voll | Reiter voll | voll |
| Laufende Kosten über die Abos hinaus | keine | keine | keine | keine |
| Basis für Sprache (T2) | ja | nein | ja | nein |
| Passt zu „fünf Bereiche“ (§0) | ja | ja | ja | nein, sechster Bereich |
| Aufwand (Agententage) | 6–8 | 4–5 | 10–13, in drei Schritten | 6–8 |

Warum C: A lässt das Team allein und steht still, sobald der Runner aus ist. B löst die Sichtbarkeit, aber nicht Linos Wunsch nach
einem Assistenten. D widerspricht der Leitlinie „ein Ding, ein Ort“ und doppelt sich mit „Für dich“. C liefert B als ersten
Schritt und setzt A darauf, ohne etwas zweimal zu bauen.

### 10.3 Reiter „Chat“ im Projekt

![Reiter Chat am Computer](chat/png/projekt-chat-desktop-hell-r3.png)

- **Ort:** Reiter Aufgaben · Überblick · **Chat** · Deploy, mit Zähler „2 neu“. Der Reiter ist immer da (auch im klassischen Modus,
  auch ohne Nachrichten). Er ersetzt (entschieden, 4.12.) den in §4 geplanten Kopfknopf „Chat“ samt Panel-Abschnitt und den heutigen Kommentar-Dialog.
  Adresse `/project/<id>/chat`; `/project/<id>/comments` leitet um.
- **Links die Gespräche des Projekts:** oben fest der **Projekt-Chat** (die heutigen Projekt-Kommentare), darunter „Gespräche an
  Karten“, neueste zuerst, mit letzter Nachricht, Absender, Zeit und „n neu“. Umschalter Alle · Nur neue.
- **Rechts das gewählte Gespräch** mit Eingabefeld. Bei einem Kartengespräch steht oben „Karte öffnen“; die Antwort landet im
  Kartenchat und erreicht den Agenten der Karte wie heute. Unter der eigenen Nachricht: „Gesendet 19:42 · Der Agent liest das
  bei seinem nächsten Schritt.“
- **Rückfrage eines Agenten:** steht im Kartengespräch als eigener, umrandeter Kasten „Rückfrage von Claude (Agent) · wartet auf
  deine Entscheidung“ mit dem Fragetext und dem Knopf „An der Karte beantworten“. Entschieden wird an der Karte (dort stehen die
  Antworten zur Auswahl), nie durch eine Chat-Nachricht. In der Gesprächsliste trägt das Gespräch „1 Rückfrage offen“.
- **Wer eine offene Rückfrage sieht und beantwortet (Regel dieser Fassung, aus dem heutigen Stand abgeleitet, nicht von Lino
  entschieden):** Sehen kann sie jede Person, die die Karte sehen darf, also ab „Lesen“: die Markierung „1 Rückfrage offen“ in
  der Liste und den Kasten im Gespräch. Nichts wird nach Rolle ausgeblendet („erklärt, nicht versteckt“, `BERECHTIGUNGEN.md`).
  Beantworten kann, wer es heute an der Karte kann: ab „Kommentieren“ (`WorkflowService.answer` verlangt die Rolle
  `comment`). Diese Personen sehen den Knopf „An der Karte beantworten“. Mit „Lesen“ steht im Kasten statt des Knopfes
  „Beantworten kann, wer die Rolle ‚Kommentieren‘ hat.“ Der Kopf des Kastens heißt „wartet auf deine Entscheidung“, wenn die
  Frage an die Person selbst gerichtet ist, sonst „wartet auf eine Entscheidung“.
- **Markierung „nur mitlesen“ (eine Regel für alle Rollen):** Sie steht in der Liste an jedem Gespräch, in dem die Person nicht
  schreiben darf. Mit „Kommentieren“ also nur am Projekt-Chat, mit „Lesen“ am Projekt-Chat und an jedem Kartengespräch. Sie
  steht neben „1 Rückfrage offen“, nicht statt dessen.
  ![Kartengespräch mit Rückfrage](chat/png/projekt-chat-karte-desktop-hell-r3.png)
- **Verweise:** `#` öffnet die Kartensuche des Projekts, der Verweis erscheint als Chip mit dem Kartentitel (nie als Kennung) und
  öffnet die Karte. `@` nennt eine Person mit Zugriff; sie bekommt eine Mitteilung.
- **Ereignisse** stehen als graue Zeile im Projekt-Chat, nur die wichtigen: Review angefragt, Frage gestellt, Karte erledigt.
- **Handy:** erst die Liste, Tippen öffnet das Gespräch bildschirmfüllend, „‹ Chat“ führt zurück.
  ![Reiter Chat am Handy](chat/png/projekt-chat-handy-hell-r3.png)
- **Keine Verbindung:** Hinweis „Keine Verbindung. Du kannst weiterschreiben. Nachrichten werden gesendet, sobald du wieder online
  bist.“; „Senden“ bleibt aktiv, die wartende Nachricht trägt „Wartet auf Verbindung · wird von selbst gesendet“
  (`projekt-chat-offline`). Davon getrennt ist der Fehler „Nicht gesendet: Der Server hat nicht geantwortet.“ mit „Erneut senden“
  (`projekt-chat-fehler`).
- **Rechte (entschieden, 4.12.; Linos Wortlaut: „Projekt-Chat ab ‚Bearbeiten‘; an einzelnen Karten schreibt ‚Kommentieren‘ weiter wie heute“).** Der Reiter „Chat“ zeigt zwei Arten von Gesprächen, und sie haben verschiedene Schreibrechte:

  | Rolle im Projekt | Projekt-Chat | Gespräch an einer Karte (auch im Reiter „Chat“) |
  |---|---|---|
  | Lesen | mitlesen | mitlesen |
  | Kommentieren | **mitlesen** | **schreiben, wie heute im Kartenchat** |
  | Bearbeiten und höher | schreiben | schreiben |

  Ein Gespräch an einer Karte ist derselbe Kartenchat wie an der Karte selbst; wer dort schreiben darf, hat auch im Reiter das Eingabefeld. Der Hinweis „… brauchst du die Rolle ‚Bearbeiten‘“ erscheint deshalb nur im Projekt-Chat, nie in einem Kartengespräch. Wortlaut je Fall:
  - Kommentieren im Kartengespräch: normales Eingabefeld, kein Hinweis; die offene Rückfrage mit „An der Karte beantworten“ (`projekt-chat-kommentieren-karte`). In der Liste trägt nur der Projekt-Chat „nur mitlesen“.
    ![Rolle Kommentieren im Kartengespräch](chat/png/projekt-chat-kommentieren-karte-desktop-hell-r7.png)
  - Kommentieren im Projekt-Chat: „Im Projekt-Chat liest du mit. Hier schreibt, wer die Rolle ‚Bearbeiten‘ hat. In den Gesprächen an Karten kannst du weiterschreiben.“ mit „Rolle ‚Bearbeiten‘ anfragen“ (`projekt-chat-kommentieren-projekt`).
  - Lesen im Projekt-Chat: „Du kannst hier mitlesen. Zum Schreiben brauchst du die Rolle ‚Bearbeiten‘.“ (`projekt-chat-nur-lesen`). In der Liste steht „nur mitlesen“ an jedem Gespräch.
  - Lesen im Kartengespräch: „Du kannst hier mitlesen. Zum Schreiben an Karten brauchst du die Rolle ‚Kommentieren‘.“ mit „Rolle ‚Kommentieren‘ anfragen“; die offene Rückfrage ohne Knopf, mit „Beantworten kann, wer die Rolle ‚Kommentieren‘ hat.“ (`projekt-chat-nur-lesen-karte`).
    ![Rolle Lesen im Kartengespräch](chat/png/projekt-chat-nur-lesen-karte-desktop-hell-r7.png)

  Folge, die Lino bestätigt hat: Wer heute „Kommentieren“ hat, darf Projekt-Kommentare schreiben (`BERECHTIGUNGEN.md`) und liest im Projekt-Chat künftig nur noch mit; das ist eine bewusste Ausnahme vom Grundsatz „nichts verschwindet“ aus §4. Wer mitliest, sieht dieselben Zähler „n neu“ am Projekt, am Reiter und am Gespräch. Gespräche von Karten, die jemand nicht sehen darf, erscheinen nicht.

### 10.4 Assistent in der Seitenleiste

![Assistent am Computer](chat/png/assistent-desktop-hell-r3.png)

- **Einstieg:** Eintrag „Assistent“ direkt unter „+ Aufgabe“ in der Seitenleiste (in der heutigen und in der Navigation aus §3).
  Er öffnet rechts eine Spalte (380 px), die beim Wechsel der Ansicht stehen bleibt. Es gibt nur eine rechte Spalte: Der Assistent
  legt sich über Detailspalte oder Projekt-Panel und gibt sie beim Schließen wieder frei. Handy: Knopf „Assistent“ in der Kopfzeile,
  öffnet bildschirmfüllend.
- **Persönlich:** Jedes Konto hat seine eigenen Gespräche. „Nur du siehst dieses Gespräch.“ gilt auch gegenüber Verwaltung und
  Projekteigentümern. „+ Neu“ beginnt ein leeres Gespräch; „Gespräche“ im Kopf der Spalte öffnet die Liste der früheren Gespräche (erste Frage,
  Datum, Bezug, Zahl der Nachrichten), „‹ Zurück zum Gespräch“ führt zurück. Im leeren Gespräch fehlt „+ Neu“.
  ![Frühere Gespräche](chat/png/assistent-gespraeche-desktop-hell-r3.png)
- **Kein Ort, sondern ein Umschalter:** Der Knopf „Assistent“ unter „+ Aufgabe“ zeigt offen „Assistent · geöffnet“; als gewählter
  Ort bleibt in der Seitenleiste allein das Projekt (oder der Bereich) markiert, nie beides.
- **Kontext:** Die Zeile „Bezieht sich auf: Projekt Todolino ×“ zeigt, was der Assistent von der aktuellen Ansicht mitbekommt
  (Projekt oder geöffnete Karte); mit × lässt es sich lösen. `#` verknüpft weitere Karten.
- **Antworten nennen Quellen** als Chips (Karte, Projekt-Chat mit Datum). Der Assistent sieht genau das, was die Person sehen darf.
- **Erst zeigen, dann senden:** Einen Kommentar oder einen Auftrag ans Brain zeigt der Assistent im Wortlaut mit Ziel („Auftrag
  ans Brain · noch nicht gesendet“, „An das Brain senden · Ändern · Verwerfen“). Nach dem Tipp: „Auftrag ans Brain gesendet“ mit
  „Karte öffnen“ und „Zurückziehen“.
  ![Erfolg nach dem Senden](chat/png/assistent-erfolg-desktop-hell-r3.png)
  ![Kommentar an eine Karte](chat/png/assistent-kommentar-desktop-hell-r3.png)

### 10.5 Abgrenzung und Befugnisse: Assistent, Brain, Agenten

| | Assistent (neu) | Brain | Agent an einer Karte |
|---|---|---|---|
| Für wen | Lino und Vaty, „keine weiteren Nutzer“ (entschieden) | arbeitet mit Linos Vollmacht (ADR 0032) | Auftraggeber der Karte |
| Dauer | eine Frage, Sekunden | läuft dauernd, über Projekte hinweg | Stunden, je Auftrag |
| Arbeitet am Code | nein | verteilt Aufträge | ja |
| Entscheidet Reviews, beantwortet Fragen | **nie** | im Rahmen der Vollmacht | nein |
| Erreichbar über | Seitenleiste „Assistent“ | Für dich › Brain, Telefon; **neu: Auftrag aus dem Assistenten** | Kartenchat, auch im Reiter „Chat“ |

**Was der Assistent darf (entschieden):**

| Befugnis | Beispiele | Regel |
|---|---|---|
| Lesen und antworten | „Was ist offen?“, Zusammenfassung, Suche | immer, im Rahmen der Rechte der Person |
| Karten kommentieren | „Schreib an die Karte, dass ich die Farben am Montag prüfe.“ | im Namen der Person, an Karten, an denen sie selbst schreiben darf |
| Aufträge ans Brain geben | „Gib dem Brain den Auftrag, die Mockups fürs Handy zu ergänzen.“ | für Lino und Vaty; der Auftrag nennt Absender, Karte und Projekt |
| Später erweiterbar | Karte anlegen, Fälligkeit, Spalte, Zuständig | noch nicht enthalten; jede neue Befugnis ist ein Eintrag in einer Liste, kein Umbau (Schritt 10d) |
| Nie | Review entscheiden, Frage im Namen anderer beantworten, Freigaben und Rechte ändern, löschen, Deploy | Assistent erklärt den Weg und öffnet die Stelle |

**Annahmen dieser Sitzung zur Ausführung:** (1) Kommentar und Auftrag werden vor dem Senden im Wortlaut gezeigt und mit einem
Tipp gesendet (Muster der Bestätigungsanfragen, ADR 0026), damit nichts im Namen einer Person hinausgeht, das sie nicht gesehen
hat. (2) Ein Auftrag ans Brain landet mit Absender im Brain-Kanal und als Eintrag im Gespräch der Karte; das Brain behandelt ihn
nach seinen eigenen Regeln (Vollmacht). **Entschieden (4.12.):** Alle Aufträge starten sofort, auch die von Vaty; es gibt keine
Freigabe durch Lino vor dem Start, das Brain fragt nur bei Unklarheit zurück. Alles, was der Assistent tut, kann die Person auch selbst an derselben Stelle tun
(Linos Regel vom 30.11.).

### 10.6 Laufzeit: nur über den Runner (entschieden)

Der Assistent läuft über den Runner mit den vorhandenen Claude-Abos (Ultra und die Pro-Konten). Einen Rückfall auf einen
bezahlten Online-Dienst (Claude-API) gibt es nicht; die frühere Empfehlung „eigener Mac, sonst Online-Dienst“ und die Wahl
„Jetzt online beantworten“ sind gestrichen. Karte `A3402FAD` (API oder Runner) ist damit für den Chat beantwortet: Runner.

| | Runner mit Claude-Abo |
|---|---|
| Kosten je Frage | keine über die Abos hinaus |
| Verfügbar | wenn der Runner läuft; sonst Hinweis „Runner nicht erreichbar“ |
| Für wen | Lino und Vaty |
| Erste Antwort | einige Sekunden Anlauf |
| Vorbild im Code | Sprachaufträge T1 (`/v1/runner/voice/jobs`, ADR 0030): Auftrag in eine Warteschlange, der Runner holt ihn ab |

**Runner nicht erreichbar:** Die App zeigt den Hinweis „Runner nicht erreichbar.“ Die Frage ist gespeichert und wird beantwortet,
sobald der Runner wieder da ist (Mitteilung); „Frage zurückziehen“ nimmt sie heraus. Weitere Fragen warten mit. Der Reiter „Chat“
läuft unabhängig weiter.
![Runner nicht erreichbar](chat/png/assistent-runner-aus-desktop-hell-r3.png)

**Annahmen dieser Sitzung:** (1) Ein Runner bedient beide Konten mit den hinterlegten Abos; welches Abo eine Frage
nimmt (z. B. Ultra zuerst, Pro-Konten als Ausweich), ist eine Einstellung des Runners und für Nutzer nicht sichtbar. (2) Dass eine
Frage wartet und später beantwortet wird, statt nur abgelehnt zu werden, ist ein Vorschlag; entschieden ist nur der Hinweis.

### 10.7 Begrenzung: vorerst keine (entschieden)

- **Unbegrenzt, aber nur für zwei Konten.** Lino: „Vaty zahlt Ultra und darf ihn voll nutzen; keine weiteren Nutzer.“ Den
  Assistenten haben also Lino und Vaty, sonst niemand. Für die beiden zählt und sperrt Todolino nichts: kein Monatskontingent,
  kein Zustand „Kontingent aufgebraucht“.
- **Weitere Personen:** Eine dritte Person bekommt den Assistenten nicht, auch nicht mit der Rolle „Bearbeiten“. Sie sieht an
  seiner Stelle „Der Assistent ist vorerst nur für Lino und Vaty da.“ mit „Bei Lino anfragen“ (`assistent-nicht-frei`). Den
  Reiter „Chat“ nutzt sie nach ihrer Rolle. Wie später jemand dazukommt (Lino trägt das Konto in der Verwaltung ein, oder es
  bleibt fest bei zweien), ist entschieden (4.12.): Lino trägt das Konto in der Verwaltung ein; bis dahin können andere bei ihm anfragen.
- **Was nach „Bei Lino anfragen“ passiert (Vorschlag dieser Sitzung, entschieden ist nur der Weg über die Verwaltung):** Der
  Knopf wird zu „Angefragt · Lino wurde benachrichtigt“ und lässt sich nicht doppelt auslösen. Lino sieht die Anfrage
  unter „Für dich › Braucht dich“ als Bestätigungsanfrage („Mara möchte den Assistenten nutzen“ · „Freigeben“ · „Ablehnen“,
  Muster ADR 0026) und bekommt eine Mitteilung. Mit „Freigeben“ steht das Konto in der Liste unter Einstellungen › Verwaltung ›
  Assistent, wo Lino Konten auch von Hand einträgt und wieder herausnimmt. Die anfragende Person bekommt eine Mitteilung über
  das Ergebnis; nach einer Ablehnung steht „Lino hat die Anfrage abgelehnt.“ Ob der Baustein „Zugriff anfragen“ aus dem
  Berechtigungskonzept `C10D41E1` dafür wiederverwendet werden kann, ist nicht geprüft.
- **Unter dem Eingabefeld** steht nur die Laufzeit: „Läuft über den Runner · ohne Begrenzung“.
- **Grenze des Abos selbst:** Ist ein Abo ausgelastet, nimmt der Runner das nächste. Sind alle ausgelastet, sagt die App das
  ehrlich („Die Claude-Abos sind gerade ausgelastet. Das liegt am Abo, nicht an Todolino. Voraussichtlich ab 22:10 geht es
  weiter.“); die Frage wartet. Das ist eine technische Grenze, kein Kontingent von Todolino (Annahme: der Runner erfährt die
  Uhrzeit vom Abo).
  ![Abo ausgelastet](chat/png/assistent-abo-limit-handy-hell-r3.png)
- **Später:** Die Nutzungsmeldung (ADR 0038) kann eine Quelle „Assistent“ bekommen, falls Lino doch begrenzen will. „Vorerst“
  heißt: nichts davon wird jetzt gebaut.

### 10.8 Rechte und Datenschutz (Bezug Berechtigungskonzept `C10D41E1`)

- **Wer den Assistenten hat (entschieden):** Lino und Vaty, „keine weiteren Nutzer“ (§10.7). Technisch eine Liste der Konten
  in der Verwaltung, anfangs mit diesen beiden.
- **Wer im Reiter „Chat“ schreibt (entschieden, 4.12.):** im Projekt-Chat ab Rolle „Bearbeiten“, in Gesprächen an Karten ab „Kommentieren“ wie heute (Tabelle in §10.3); Folge für „Kommentieren“
  siehe §10.3.
- Der Assistent handelt im Namen der Person und hat nie mehr Rechte als sie (bestehender Grundsatz für Agenten und Apps).
  Es gibt keinen eigenen Zugriff des Assistenten an den Fachregeln vorbei; er benutzt dieselben Regeln wie REST und MCP.
- Reiter „Chat“: Rollen wie in 10.3. Ein #-Verweis auf eine Karte, die der Leser nicht sehen darf, zeigt „Karte ohne Zugriff“.
- Assistenten-Gespräche gehören dem Konto: im Datenexport enthalten, mit dem Konto gelöscht, einzeln löschbar („Löschen“ in der
  Liste der früheren Gespräche), für niemanden sonst lesbar.
- **Kundenprojekte (entschieden, 4.12.):** Kunden- und andere Projekte werden nicht unterschieden. Der Assistent liest jedes
  Projekt, das die Person sehen darf; einen Schalter je Projekt gibt es nicht. Hinweis ohne Entscheidungsbedarf: Auch über das
  Abo gehen Kartentexte an Anthropic (`docs/PWA-DATENSCHUTZ.md` ergänzen).
- Das Berechtigungskonzept `C10D41E1` bekommt ein Kapitel „Chat und Assistent“ mit genau diesen Punkten.

### 10.9 Gemeinsame Basis mit Telefonie T2

T2 (Echtzeit-Gespräch, ADR 0030 „Folgestufen“) ist ein zweiter Zugang zum selben Assistenten: gleiche Gespräche, gleiche
Werkzeuge, gleiche Regeln. Was gesprochen wird, steht danach als Text im selben Gespräch; ein Auftrag ans Brain wird gesprochen bestätigt
(„Soll ich das ans Brain geben?“) und erscheint zusätzlich im Gespräch. Deshalb trennt der Kern von Anfang an
Gespräch, Laufzeit (Runner) und Zugang (Text jetzt, Sprache in T2). Die Regel aus ADR 0030 bleibt: Audio wird
lokal verarbeitet.

### 10.10 Mitteilungen (Push)

Entschieden (4.12.): nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; der Projekt-Chat ist je Projekt zuschaltbar.

| Ereignis | Voreinstellung | Abschaltbar |
|---|---|---|
| Jemand nennt mich mit @ oder antwortet in einem Kartengespräch, an dem ich beteiligt bin | an | je Projekt |
| Neue Nachricht im Projekt-Chat | aus („n neu“ am Projekt und am Reiter genügt, siehe unten) | je Projekt „alle Nachrichten“ |
| Antwort des Assistenten | nur wenn sie länger als 20 Sekunden brauchte oder die App im Hintergrund ist | ja |
| Nachrichten von Agenten | wie heute nur Fragen und Reviews, keine Fortschrittsmeldungen | – |

Mehrere Nachrichten desselben Gesprächs werden zu einer Mitteilung gebündelt; der Tipp öffnet genau dieses Gespräch. Einstellungen
unter „Darstellung & Mitteilungen“. Web-Push und APNs (ADR 0021) bekommen dieselben Ereignisse.

**Neues sehen, ohne das Projekt zu öffnen** (ändert §3: dort trug bisher nur „Für dich“ einen Zähler):

| Wo | Was steht dort | Wen es betrifft |
|---|---|---|
| Projektbaum der Seitenleiste (Computer), Projektliste im Reiter „Projekte“ (Handy), Seitenleiste der Apple-App | „n neu“ am Projekt = ungelesene Nachrichten in Projekt-Chat und Kartengesprächen, die ich sehen darf | alle mit Zugriff, auch Rolle Lesen |
| Handy-Tableiste, Reiter „Projekte“ | Summe über alle Projekte | alle |
| „Für dich › Braucht dich“, neuer Abschnitt „Neue Nachrichten an dich“ | Gespräche, in denen ich mit @ genannt wurde oder an denen ich beteiligt bin (selbst geschrieben oder zuständig); zählen im Zähler von „Für dich“ mit | die genannte oder beteiligte Person |
| Reiter „Chat“ im Projekt | „n neu“ am Reiter und an jedem Gespräch | alle mit Zugriff |

Ein Gespräch gilt als gelesen, sobald es geöffnet wurde; dann sinken alle vier Zahlen zugleich. Eigene Nachrichten und
Fortschrittsmeldungen von Agenten zählen nicht. So sieht Vaty am geteilten Projekt „2 neu“ und in „Für dich“ die Antwort auf die
eigene Frage, ohne das Projekt zu öffnen.
![Für dich mit neuen Nachrichten](chat/png/neues-fuer-dich-desktop-hell-r3.png)
![Reiter Projekte am Handy](chat/png/neues-projekte-handy-hell-r3.png)

### 10.11 Apple-App und Web gleichermaßen

Eine gemeinsame Schnittstellenbeschreibung (`contracts/chat.yaml`) für Gesprächsliste, Gelesen-Stand, Assistenten-Gespräche, Kommentare und Aufträge ans Brain; PWA und Apple-App
werden je Schritt gemeinsam ausgeliefert, damit niemand wegen des Chats die andere App nehmen muss. iPhone: Reiter „Chat“ im
Projekt als Liste, Assistent über einen Knopf in der Titelleiste als Blatt. iPad und Mac: Gesprächsliste und Gespräch
nebeneinander, Assistent als rechte Seitenspalte. Gleiche Wörter, gleiche Zustände wie in 10.12. „n neu“ steht an den Projekten
der Seitenleiste und an den Reitern „Für dich“ und „Projekte“.

| Gerät | Ansicht | Bild (hell und dunkel) |
|---|---|---|
| iPhone | Reiter „Chat“ im Projekt | `apple-iphone-chat-<hell|dunkel>-r3.png` |
| iPhone | Assistent als Blatt | `apple-iphone-assistent-<hell|dunkel>-r3.png` |
| iPad | Reiter „Chat“, drei Spalten | `apple-ipad-chat-<hell|dunkel>-r3.png` |
| Mac | Assistent als rechte Seitenspalte | `apple-mac-assistent-<hell|dunkel>-r3.png` |

![iPhone, Reiter Chat](chat/png/apple-iphone-chat-hell-r3.png)
![iPad, Reiter Chat](chat/png/apple-ipad-chat-dunkel-r3.png)
![Mac, Assistent](chat/png/apple-mac-assistent-hell-r3.png)

Die Apple-Bilder sind Entwürfe im Stil der Apple-App (gruppierte Listen, Blatt, Symbolleiste), keine Aufnahmen der App.

### 10.12 Zustände und Wortlaut

Jeder Zustand liegt als Bild in vier Fassungen vor (`chat/png/<name>-<desktop|handy>-<hell|dunkel>-r3.png`); `neues-projekte` gibt es
nur am Handy, die Apple-Ansichten stehen in 10.11.

| Zustand | Bild | Wortlaut |
|---|---|---|
| Assistent leer | `assistent-leer` | „Frag deinen Assistenten. Er kennt deine Projekte und Karten und antwortet nur dir. Er ändert nichts, bevor du es bestätigst.“ + drei Fragen zum Antippen |
| Assistent arbeitet | `assistent-laden` | „Liest 14 Karten und den Projekt-Chat …“ · „Abbrechen“ |
| Auftrag ans Brain, Erfolg | `assistent`, `assistent-erfolg` | „Auftrag ans Brain · noch nicht gesendet“ · „An das Brain senden“ → „Auftrag ans Brain gesendet“ · „Das Brain meldet sich im Gespräch an der Karte.“ · „Karte öffnen“ · „Zurückziehen“ |
| Kommentar an eine Karte | `assistent-kommentar` | „Kommentar · noch nicht gesendet“ · „Kommentar senden“ · „Ändern“ · „Verwerfen“ |
| Antwort nicht angekommen | `assistent-fehler` | „Die Antwort ist nicht angekommen. Die Verbindung wurde unterbrochen. Deine Frage ist gespeichert.“ · „Noch einmal senden“ |
| Runner nicht erreichbar | `assistent-runner-aus` | „Runner nicht erreichbar. Deine Frage ist gespeichert. Sie wird beantwortet, sobald der Runner wieder da ist; du bekommst dann eine Mitteilung.“ · „Frage zurückziehen“ · „Zum Projekt-Chat“ |
| Abo ausgelastet | `assistent-abo-limit` | „Die Claude-Abos sind gerade ausgelastet. Das liegt am Abo, nicht an Todolino. Voraussichtlich ab 22:10 geht es weiter. Deine Frage ist gespeichert und wird dann beantwortet.“ |
| Frühere Gespräche | `assistent-gespraeche` | Liste mit erster Frage, Datum, Bezug · „Löschen“ je Gespräch · „‹ Zurück zum Gespräch“ · „Neues Gespräch“ |
| Assistent nicht für dieses Konto | `assistent-nicht-frei` (Fassung `-r4`) | „Der Assistent ist vorerst nur für Lino und Vaty da. Den Projekt-Chat kannst du wie gewohnt nutzen.“ · „Bei Lino anfragen“ · „Zum Projekt-Chat“; nach dem Tipp steht statt des Knopfes „Angefragt · Lino wurde benachrichtigt“ (nur Wortlaut, kein Bild) |
| Reiter leer | `projekt-chat-leer` | „Noch keine Nachrichten in diesem Projekt. Schreib die erste Nachricht ans Team. Gespräche an Karten erscheinen hier von selbst.“ |
| Reiter lädt | `projekt-chat-laden` | Platzhalter in Listenform, „Gespräche werden geladen …“ |
| Nachricht nicht gesendet | `projekt-chat-fehler` | „Nicht gesendet: Der Server hat nicht geantwortet. Dein Text bleibt hier stehen.“ · „Erneut senden“ · „Verwerfen“ |
| Keine Verbindung | `projekt-chat-offline` | „Keine Verbindung. Du kannst weiterschreiben. Nachrichten werden gesendet, sobald du wieder online bist.“ · an der Nachricht „Wartet auf Verbindung · wird von selbst gesendet“ |
| Kommentieren im Kartengespräch | `projekt-chat-kommentieren-karte` (Fassung `-r7`) | Eingabefeld „Kommentar zu dieser Karte …“ · „Geht als Kommentar an alle Beteiligten der Karte und an den Agenten.“ · kein Sperrhinweis · „Rückfrage von Claude (Agent) · wartet auf eine Entscheidung“ · „An der Karte beantworten“ |
| Kommentieren im Projekt-Chat | `projekt-chat-kommentieren-projekt` (Fassung `-r7`) | „Im Projekt-Chat liest du mit. Hier schreibt, wer die Rolle ‚Bearbeiten‘ hat. In den Gesprächen an Karten kannst du weiterschreiben.“ · „Rolle ‚Bearbeiten‘ anfragen“ |
| Lesen im Kartengespräch | `projekt-chat-nur-lesen-karte` (Fassung `-r7`) | „Du kannst hier mitlesen. Zum Schreiben an Karten brauchst du die Rolle ‚Kommentieren‘.“ · „Rolle ‚Kommentieren‘ anfragen“ · im Rückfrage-Kasten „Beantworten kann, wer die Rolle ‚Kommentieren‘ hat.“ statt des Knopfes |
| Lesen im Projekt-Chat | `projekt-chat-nur-lesen` (Fassung `-r7`) | „Du kannst hier mitlesen. Zum Schreiben brauchst du die Rolle ‚Bearbeiten‘.“ · „Rolle ‚Bearbeiten‘ anfragen“; „2 neu“ steht am Projekt, am Reiter und am Gespräch; in der Liste „nur mitlesen“ an jedem Gespräch und „1 Rückfrage offen“ |
| Nachgehakt, Rückfrage offen | `projekt-chat-karte` | „Gesendet 19:42 · Der Agent liest das bei seinem nächsten Schritt.“ · „Rückfrage von Claude (Agent) · wartet auf deine Entscheidung“ · „An der Karte beantworten“ |
| Neues außerhalb des Projekts | `neues-fuer-dich`, `neues-projekte` | „Neue Nachrichten an dich (1)“ · „2 neu“ · „Gespräch öffnen“ |

Wörter: „Assistent“ (nie Bot, KI oder Modellname in der Oberfläche), „Projekt-Chat“, „Gespräch“, „Runner“ (Linos Wort, im Hinweis „Runner nicht erreichbar“),
„Auftrag ans Brain“. Bedienung: Enter sendet, Umschalt+Enter neue Zeile (wie `ChatField` heute); jede Zeile der Gesprächsliste ist ein
Knopf mit vollem Namen für Screenreader; neue Nachrichten werden angesagt (`aria-live`); „neu“ steht immer als Wort, nie nur als Farbe.

### 10.13 Was dafür fehlt (für die Umsetzung)

| Baustein | Heute | Neu |
|---|---|---|
| Gesprächsliste je Projekt | Kommentare je Karte und Projekt einzeln lesbar | `GET /v1/projects/{id}/chat/threads` (letzte Nachricht, „neu“ je Person), seitenweise |
| Gelesen-Stand | fehlt | Tabelle je Konto und Gespräch (`last_read_at`), gesetzt beim Öffnen |
| Verweise # und @ | Markdown im Kommentar | Kartenverweis als Link auf `?card=`, Anzeige als Chip; @ löst die Mitteilung aus |
| Assistenten-Gespräche | fehlen | zwei Tabellen (Gespräch, Nachricht) je Konto; Export und Löschung |
| Laufzeit | Runner-Aufträge, Sprachaufträge | Runner-Auftrag „Assistent“ mit Warteschlange; kein Online-Dienst |
| Befugnisse | Bestätigungsanfragen (ADR 0026), Brain-Kanal | Liste der Befugnisse, anfangs zwei Einträge: Kommentar an eine Karte, Auftrag ans Brain (mit Absender); erweiterbar |
| Verträge, MCP, Handbuch | – | `contracts/chat.yaml`; MCP-Parität für die Gesprächsliste; ADR „Chat-Kern und Assistent“ |

Risiken: Der Reiter darf die Karte nicht ersetzen (Fragen und Reviews werden weiter an der Karte entschieden, der Reiter zeigt
sie und führt hin). Der Assistent darf keine zweite Rechteprüfung bekommen. Antworten des Assistenten können falsch sein:
deshalb Quellen an jeder Antwort, und Kommentar wie Auftrag gehen erst nach einem Tipp hinaus.

### 10.14 Offene Entscheidungen

Keine. Lino hat alle sieben Rückfragen an Karte `8085EBED` am 4.12.2026 beantwortet (Wortlaut in §10.0, die gestellten Fragen in
[chat/kartentexte.md](chat/kartentexte.md)). Zurückgestellt bleibt „@Assistent“ im Projekt-Chat; es kommt nicht in die erste
Fassung. Nächster Schritt ist die Umsetzung von 10a, sobald sie beauftragt wird.
