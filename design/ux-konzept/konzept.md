# UX-Konzept Todolino-PWA: weniger Orte, ein Kartenfenster, Zeitleiste

Karte `607DB96E` (Zeitleiste: `8F6C48E2`). Reines Konzept auf Stand `d429788`, nichts umgebaut. Grundlage:
[Ist-Aufnahme](ist-aufnahme.md). Bilder: [Übersichtstafel](tafel.png), [Wireframes](wireframes/index.html)
(PNGs in `wireframes/png/`, neu rendern aus `web/`: `node ../design/ux-konzept/wireframes/render.mjs`).
Nachtrag 3.12.2026: §10 „Chat sichtbarer machen“ (Karte `8085EBED`), Mockups in `chat/png/`, Kurzfassung für Lino: [chat/kurzfassung.pdf](chat/kurzfassung.pdf).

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
| 10b | Chat: Assistent | §10: Seitenleisten-Assistent, Online-Dienst, Kontingent, Lesen und Antworten | 5–6 | 10a, Karte `A3402FAD` |
| 10c | Chat: Vorschläge | §10: Karte, Kommentar, Rückfrage mit Bestätigung; Auftrag als Entwurf | 2–3 | 10b |
| 10d | Chat: Mac-Laufzeit | §10: Assistent über den eigenen Runner, Rückfall auf den Online-Dienst | 2–3 | 10b |
| | **Summe Schritt 10** | (nicht in der Summe oben) | **13–17** | |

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

4. **Chat (§10):** acht Entscheidungen. Die Fragen stellt das Brain einzeln an Karte `8085EBED`; Wortlaut in [chat/kartentexte.md](chat/kartentexte.md).

## 9. Folgen für die Apple-App

Die Apple-App sollte dieselben fünf Bereiche, ein Kartenfenster und die Zusammenlegungen übernehmen und muss `start_on` samt
Timeline-Endpunkt und Weiterleitung alter Deeplinks kennen. Die Zeitleiste kommt dort erst nach der PWA (iPad/Mac Diagramm, iPhone Liste),
und ältere App-Versionen dürfen das neue Feld beim Speichern der Planung nicht löschen.

## 10. Chat sichtbarer machen (Schritt 10, Karte `8085EBED`)

Reines Konzept auf Stand `b42de2da`, nichts gebaut. Anlass (Lino, 3.12.2026, 19:40): Der Chat soll deutlich präsenter werden.
Zwei Ideen waren zu prüfen: (1) ein persönlicher Assistenten-Chat in der Seitenleiste je Nutzer, (2) ein Reiter „Chat“ je Projekt
neben Überblick und Deploy. Kurzfassung für Lino: [chat/kurzfassung.pdf](chat/kurzfassung.pdf). Alle Bilder: `chat/png/`
(neu rendern aus `web/`: `node ../design/ux-konzept/chat/render.mjs`, prüft Kontrast und Überlauf, Stand: 0 Befunde).

### 10.0 Empfehlung

1. **Ein Chat-Kern, zwei Einstiege (Variante C).** Reiter „Chat“ im Projekt für das Team, „Assistent“ in der Seitenleiste für
   jede Person allein. Beide benutzen dieselben Gespräche, dasselbe Eingabefeld und dieselben Verweise auf Karten.
2. **Zuerst der Reiter** (Schritt 10a): Er kostet nichts im Betrieb, braucht keinen Mac und hilft Vaty sofort. Der Assistent
   folgt in drei Stufen (10b lesen und antworten, 10c Vorschläge mit Bestätigung, 10d über den eigenen Mac).
3. **Der Assistent ändert nichts ohne Bestätigung** und startet keine Agenten. Er ist nicht das Brain.
4. **Kosten gedeckelt je Konto:** Für andere Nutzer ist der Assistent aus, bis Lino ihn mit einem Monatskontingent einschaltet.

### 10.1 Heute (am Code belegt)

| Was | Wo | Problem |
|---|---|---|
| Kartenchat, je Frage und Review ein eigener Faden | Kartenfenster (`TaskComments.svelte`; `comments.question_id`, `review_id`) | nur sichtbar, wenn man die Karte öffnet |
| Projekt-Kommentare | Kommentar-Symbol im Projektkopf → Dialog (`ProjectComments.svelte`) | versteckt; §4 plante nur einen Abschnitt im Projekt-Panel |
| Brain-Kanal mit Sprachnachrichten (Telefon T1) | Für dich › Brain, nur wenn verbunden (`BrainView.svelte`) | nur für Lino, kein Bezug zu Projekt oder Karte |
| Gelesen-Stand je Gespräch | nicht vorhanden (Suche nach `unread`, `lastRead` in `Sources/` ohne Treffer) | niemand sieht, wo es Neues gibt |

Projektreiter heute: Aufgaben · Überblick (nur im Modus Projektmanagement) · Deploy (`ProjectPage.svelte:120`).

### 10.2 Varianten

![Vier Varianten im Vergleich](chat/png/varianten-desktop-hell.png)

| | A nur Assistent | B nur Reiter „Chat“ | **C beides, ein Kern (empfohlen)** | D „Chat“ als 6. Hauptbereich |
|---|---|---|---|---|
| Team sieht alles an einem Ort | nein | ja | ja | ja, aber ohne Projektbezug |
| Hilfe über Projekte hinweg | ja | nein | ja | nein |
| Nutzen ohne Kontingent (Vaty) | keiner | voll | Reiter voll | voll |
| Laufende Kosten | je Frage | keine | nur Assistent | keine |
| Basis für Sprache (T2) | ja | nein | ja | nein |
| Passt zu „fünf Bereiche“ (§0) | ja | ja | ja | nein, sechster Bereich |
| Aufwand (Agententage) | 9–12 | 4–5 | 13–17, in vier Schritten | 6–8 |

Warum C: A lässt das Team allein und macht den Chat von Kosten abhängig. B löst die Sichtbarkeit, aber nicht Linos Wunsch nach
einem Assistenten. D widerspricht der Leitlinie „ein Ding, ein Ort“ und doppelt sich mit „Für dich“. C liefert B als ersten
Schritt und setzt A darauf, ohne etwas zweimal zu bauen.

### 10.3 Reiter „Chat“ im Projekt

![Reiter Chat am Computer](chat/png/projekt-chat-desktop-hell.png)

- **Ort:** Reiter Aufgaben · Überblick · **Chat** · Deploy, mit Zähler „2 neu“. Der Reiter ist immer da (auch im klassischen Modus,
  auch ohne Nachrichten). Er ersetzt den in §4 geplanten Kopfknopf „Chat“ samt Panel-Abschnitt und den heutigen Kommentar-Dialog.
  Adresse `/project/<id>/chat`; `/project/<id>/comments` leitet um.
- **Links die Gespräche des Projekts:** oben fest der **Projekt-Chat** (die heutigen Projekt-Kommentare), darunter „Gespräche an
  Karten“, neueste zuerst, mit letzter Nachricht, Absender, Zeit und „n neu“. Umschalter Alle · Nur neue.
- **Rechts das gewählte Gespräch** mit Eingabefeld. Bei einem Kartengespräch steht oben „Karte öffnen“; die Antwort landet im
  Kartenchat und erreicht den Agenten der Karte wie heute. Unter der eigenen Nachricht: „Gesendet 19:42 · Der Agent liest das
  bei seinem nächsten Schritt.“
- **Rückfrage eines Agenten:** steht im Kartengespräch als eigener, umrandeter Kasten „Rückfrage von Claude (Agent) · wartet auf
  deine Entscheidung“ mit dem Fragetext und dem Knopf „An der Karte beantworten“. Entschieden wird an der Karte (dort stehen die
  Antworten zur Auswahl), nie durch eine Chat-Nachricht. In der Gesprächsliste trägt das Gespräch „1 Rückfrage offen“.
  ![Kartengespräch mit Rückfrage](chat/png/projekt-chat-karte-desktop-hell.png)
- **Verweise:** `#` öffnet die Kartensuche des Projekts, der Verweis erscheint als Chip mit dem Kartentitel (nie als Kennung) und
  öffnet die Karte. `@` nennt eine Person mit Zugriff; sie bekommt eine Mitteilung.
- **Ereignisse** stehen als graue Zeile im Projekt-Chat, nur die wichtigen: Review angefragt, Frage gestellt, Karte erledigt.
- **Handy:** erst die Liste, Tippen öffnet das Gespräch bildschirmfüllend, „‹ Chat“ führt zurück.
  ![Reiter Chat am Handy](chat/png/projekt-chat-handy-hell.png)
- **Keine Verbindung:** Hinweis „Keine Verbindung. Du kannst weiterschreiben. Nachrichten werden gesendet, sobald du wieder online
  bist.“; „Senden“ bleibt aktiv, die wartende Nachricht trägt „Wartet auf Verbindung · wird von selbst gesendet“
  (`projekt-chat-offline`). Davon getrennt ist der Fehler „Nicht gesendet: Der Server hat nicht geantwortet.“ mit „Erneut senden“
  (`projekt-chat-fehler`).
- **Rechte:** Lesen = mitlesen, Kommentieren und höher = schreiben (wie heute, `BERECHTIGUNGEN.md`). Ohne Schreibrecht steht statt
  des Feldes eine Erklärung mit „Schreibrecht anfragen“. Gespräche von Karten, die jemand nicht sehen darf, erscheinen nicht.

### 10.4 Assistent in der Seitenleiste

![Assistent am Computer](chat/png/assistent-desktop-hell.png)

- **Einstieg:** Eintrag „Assistent“ direkt unter „+ Aufgabe“ in der Seitenleiste (in der heutigen und in der Navigation aus §3).
  Er öffnet rechts eine Spalte (380 px), die beim Wechsel der Ansicht stehen bleibt. Es gibt nur eine rechte Spalte: Der Assistent
  legt sich über Detailspalte oder Projekt-Panel und gibt sie beim Schließen wieder frei. Handy: Knopf „Assistent“ in der Kopfzeile,
  öffnet bildschirmfüllend.
- **Persönlich:** Jedes Konto hat seine eigenen Gespräche. „Nur du siehst dieses Gespräch.“ gilt auch gegenüber Verwaltung und
  Projekteigentümern. „+ Neu“ beginnt ein leeres Gespräch; „Gespräche“ im Kopf der Spalte öffnet die Liste der früheren Gespräche (erste Frage,
  Datum, Bezug, Zahl der Nachrichten), „‹ Zurück zum Gespräch“ führt zurück. Im leeren Gespräch fehlt „+ Neu“.
  ![Frühere Gespräche](chat/png/assistent-gespraeche-desktop-hell.png)
- **Kein Ort, sondern ein Umschalter:** Der Knopf „Assistent“ unter „+ Aufgabe“ zeigt offen „Assistent · geöffnet“; als gewählter
  Ort bleibt in der Seitenleiste allein das Projekt (oder der Bereich) markiert, nie beides.
- **Kontext:** Die Zeile „Bezieht sich auf: Projekt Todolino ×“ zeigt, was der Assistent von der aktuellen Ansicht mitbekommt
  (Projekt oder geöffnete Karte); mit × lässt es sich lösen. `#` verknüpft weitere Karten.
- **Antworten nennen Quellen** als Chips (Karte, Projekt-Chat mit Datum). Der Assistent sieht genau das, was die Person sehen darf.
- **Vorschläge statt Taten:** Soll etwas geändert werden, zeigt der Assistent eine Vorschlagskarte „noch nicht angelegt“ mit
  „Karte anlegen · Ändern · Verwerfen“. Nach der Bestätigung: „Karte angelegt“ mit „Karte öffnen“ und „Rückgängig“.
  ![Erfolg nach der Bestätigung](chat/png/assistent-erfolg-desktop-hell.png)

### 10.5 Abgrenzung: Assistent, Brain, Agenten

| | Assistent (neu) | Brain | Agent an einer Karte |
|---|---|---|---|
| Für wen | jedes freigeschaltete Konto | nur Lino (Vollmacht, ADR 0032) | Auftraggeber der Karte |
| Dauer | eine Frage, Sekunden | läuft dauernd, über Projekte hinweg | Stunden, je Auftrag |
| Arbeitet am Code | nein | verteilt Aufträge | ja |
| Entscheidet Reviews, beantwortet Fragen | **nie** | im Rahmen der Vollmacht | nein |
| Erreichbar über | Seitenleiste „Assistent“ | Für dich › Brain, Telefon | Kartenchat, auch im Reiter „Chat“ |

Was der Assistent auslösen darf (Empfehlung, Entscheidung 4):

| Stufe | Beispiele | Regel |
|---|---|---|
| Lesen und antworten | „Was ist offen?“, Zusammenfassung, Suche | immer, im Rahmen der Rechte der Person |
| Vorschlag mit Bestätigung | Karte anlegen, Kommentar oder Rückfrage an eine Karte, Fälligkeit, Spalte, Zuständig | ein Tipp auf den benannten Knopf, danach „Rückgängig“ |
| Auftrag an einen Agenten | „Lass das umsetzen“ | nur als **Entwurf an der Karte**; freigegeben wird dort wie heute („Auftrag freigeben“) |
| Nie | Review entscheiden, Frage im Namen anderer beantworten, Freigaben und Rechte ändern, löschen, Deploy | Assistent erklärt den Weg und öffnet die Stelle |

Alles, was der Assistent vorschlägt, kann die Person auch selbst an derselben Stelle tun (Linos Regel vom 30.11.). Für Lino gibt es
zusätzlich „An das Brain weitergeben“: Die Nachricht landet mit Kontext im Brain-Kanal. Technisch nutzt der Vorschlag das
vorhandene Muster der Bestätigungsanfragen (ADR 0026), kein zweiter Weg an den Rechten vorbei.

### 10.6 Laufzeit: eigener Mac oder Online-Dienst

| | Eigener Mac (Runner, Claude Code im Abo) | Online-Dienst (Claude-API, Karte `A3402FAD`) |
|---|---|---|
| Kosten je Frage | keine zusätzlichen | etwa 3 Cent (Schätzung unten) |
| Verfügbar | nur wenn der Mac läuft | immer |
| Für wen | wer einen eigenen Runner gekoppelt hat (heute Lino) | alle freigeschalteten Konten |
| Erste Antwort | einige Sekunden Anlauf | sofort, Text läuft mit |
| Daten | bleiben auf dem Mac und bei Anthropic im Abo | Kartentexte gehen an Anthropic (Hinweis und Einwilligung nötig) |
| Vorbild im Code | Sprachaufträge T1 (`/v1/runner/voice/jobs`, ADR 0030) | noch keines |

**Empfehlung:** Der Kern kennt beide Laufzeiten hinter einer Schnittstelle. Reihenfolge je Konto: eigener Mac, falls gekoppelt und
erreichbar, sonst Online-Dienst, falls Kontingent da ist. Ein fremdes Abo wird nie mitbenutzt: Vaty fragt nie über Linos Mac.
Gebaut wird zuerst der Online-Dienst (10b), weil er für alle gilt und keinen Mac voraussetzt; der Mac-Weg folgt als 10d.

**Mac aus:** Der Assistent fragt zuerst und antwortet erst danach. Die Frage ist gespeichert und noch nicht beantwortet; zur Wahl
stehen „Warten, bis der Mac da ist“ (kostet nichts, Antwort kommt mit einer Mitteilung) und „Jetzt online beantworten“ (zählt
aufs Kontingent). Vor der Wahl entstehen keine Kosten. Die Wahl lässt sich festlegen: Einstellungen › Assistent › „Wenn mein Mac
aus ist“ mit „Jedes Mal fragen“ (Voreinstellung), „Immer warten“ oder „Immer online beantworten“. Eine online erstellte Antwort
trägt die Zeile „Über den Online-Dienst beantwortet, weil dein Mac nicht erreichbar ist.“ Ohne Kontingent gibt es nur das Warten.
![Mac nicht erreichbar: erst fragen](chat/png/assistent-mac-aus-desktop-hell.png)
![Nach „Jetzt online beantworten“](chat/png/assistent-mac-aus-online-desktop-hell.png)

**Kostenschätzung Online-Dienst** (Annahme, in 10b mit echten Zahlen aus der Nutzungsmeldung nachzumessen): Preise Stand 3.11.2026
je Million Tokens: Sonnet 5.5 Eingabe 2 $, Ausgabe 10 $, aus dem Zwischenspeicher gelesen 0,10 $; Haiku 5.5 Eingabe 0,10 $,
Ausgabe 0,50 $. Ein Modellaufruf mit 8 000 Tokens festem Vorspann (Zwischenspeicher), 2 000 neuen Eingabe- und 500 Ausgabe-Tokens
kostet mit Sonnet rund 0,01 $; eine Frage mit zwei Nachschlage-Schritten sind drei Aufrufe, also rund 0,03 $. Bei 10 Fragen am Tag
sind das etwa 6–7 $ im Monat je Person. Mit Haiku 5.5 läge dieselbe Frage unter 0,002 $ (Zwischenspeicher-Preis für Haiku geschätzt).
Vorschlag: Sonnet 5.5 als Standard; das Modell ist eine Einstellung der Instanz.

### 10.7 Kosten und Kontingent je Nutzer

- **Standard aus.** Neue und bestehende Konten haben keinen Assistenten, bis die Verwaltung ihn einschaltet
  (Einstellungen › Verwaltung › Regeln, je Konto: aus · Monatskontingent in Euro). Vorschlag für den Anfang: 5 € je Konto und Monat
  (etwa 150 Fragen); Lino selbst 20 €.
- **Sichtbar:** Unter dem Eingabefeld steht die Laufzeit und der freie Anteil („Online-Dienst · 62 % Kontingent frei“).
- **Aufgebraucht:** Meldung mit Datum der Erneuerung, „Mehr Kontingent anfragen“ (Bestätigungsanfrage an die Verwaltung) und
  „Zum Projekt-Chat“. Der Reiter „Chat“ ist vom Kontingent unabhängig.
  ![Kontingent aufgebraucht](chat/png/assistent-kontingent-handy-hell.png)
- **Wer zahlt:** immer das Konto, das fragt, auch in fremden Projekten. Gezählt wird in der vorhandenen Nutzungsmeldung
  (ADR 0038, je Konto, nur Zählerstände, keine Texte) mit einer neuen Quelle „Assistent“.
- **Harte Grenze** je Instanz zusätzlich (Summe aller Konten je Monat), damit ein Fehler nie teuer wird.

### 10.8 Rechte und Datenschutz (Bezug Berechtigungskonzept `C10D41E1`)

- Der Assistent handelt im Namen der Person und hat nie mehr Rechte als sie (bestehender Grundsatz für Agenten und Apps).
  Es gibt keinen eigenen Zugriff des Assistenten an den Fachregeln vorbei; er benutzt dieselben Regeln wie REST und MCP.
- Reiter „Chat“: Rollen wie in 10.3. Ein #-Verweis auf eine Karte, die der Leser nicht sehen darf, zeigt „Karte ohne Zugriff“.
- Assistenten-Gespräche gehören dem Konto: im Datenexport enthalten, mit dem Konto gelöscht, einzeln löschbar, für niemanden sonst lesbar.
- **Online-Dienst je Projekt abschaltbar** („Texte dieses Projekts nicht an den Online-Dienst geben“, Rolle Verwalten). Vorschlag:
  für Team- und Kundenprojekte zunächst aus (Entscheidung 6). Der Assistent sagt dann: „Dieses Projekt darf ich nur über deinen
  Mac lesen.“ Vor der ersten Nutzung des Online-Dienstes bestätigt jedes Konto einen kurzen Hinweis (`docs/PWA-DATENSCHUTZ.md` ergänzen).
- Das Berechtigungskonzept `C10D41E1` bekommt ein Kapitel „Chat und Assistent“ mit genau diesen Punkten.

### 10.9 Gemeinsame Basis mit Telefonie T2

T2 (Echtzeit-Gespräch, ADR 0030 „Folgestufen“) ist eine zweite Vorderseite desselben Assistenten: gleiche Gespräche, gleiche
Werkzeuge, gleiche Regeln. Was gesprochen wird, steht danach als Text im selben Gespräch; ein Vorschlag wird gesprochen bestätigt
(„Soll ich die Karte anlegen?“) und erscheint zusätzlich als Vorschlagskarte. Deshalb trennt der Kern von Anfang an
Gespräch, Laufzeit (Mac oder Online-Dienst) und Vorderseite (Text jetzt, Sprache in T2). Die Regel aus ADR 0030 bleibt: Audio wird
lokal verarbeitet, an den Online-Dienst geht nur Text.

### 10.10 Mitteilungen (Push)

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
![Für dich mit neuen Nachrichten](chat/png/neues-fuer-dich-desktop-hell.png)
![Reiter Projekte am Handy](chat/png/neues-projekte-handy-hell.png)

### 10.11 Apple-App und Web gleichermaßen

Eine gemeinsame Schnittstellenbeschreibung (`contracts/chat.yaml`) für Gesprächsliste, Gelesen-Stand, Assistenten-Gespräche und Vorschläge; PWA und Apple-App
werden je Schritt gemeinsam ausgeliefert, damit niemand wegen des Chats die andere App nehmen muss. iPhone: Reiter „Chat“ im
Projekt als Liste, Assistent über einen Knopf in der Titelleiste als Blatt. iPad und Mac: Gesprächsliste und Gespräch
nebeneinander, Assistent als rechte Seitenspalte. Gleiche Wörter, gleiche Zustände wie in 10.12. „n neu“ steht an den Projekten
der Seitenleiste und an den Reitern „Für dich“ und „Projekte“.

| Gerät | Ansicht | Bild (hell und dunkel) |
|---|---|---|
| iPhone | Reiter „Chat“ im Projekt | `apple-iphone-chat-<hell|dunkel>.png` |
| iPhone | Assistent als Blatt | `apple-iphone-assistent-<hell|dunkel>.png` |
| iPad | Reiter „Chat“, drei Spalten | `apple-ipad-chat-<hell|dunkel>.png` |
| Mac | Assistent als rechte Seitenspalte | `apple-mac-assistent-<hell|dunkel>.png` |

![iPhone, Reiter Chat](chat/png/apple-iphone-chat-hell.png)
![iPad, Reiter Chat](chat/png/apple-ipad-chat-dunkel.png)
![Mac, Assistent](chat/png/apple-mac-assistent-hell.png)

Die Apple-Bilder sind Entwürfe im Stil der Apple-App (gruppierte Listen, Blatt, Symbolleiste), keine Aufnahmen der App.

### 10.12 Zustände und Wortlaut

Jeder Zustand liegt als Bild in vier Fassungen vor (`chat/png/<name>-<desktop|handy>-<hell|dunkel>.png`); `neues-projekte` gibt es
nur am Handy, die Apple-Ansichten stehen in 10.11.

| Zustand | Bild | Wortlaut |
|---|---|---|
| Assistent leer | `assistent-leer` | „Frag deinen Assistenten. Er kennt deine Projekte und Karten und antwortet nur dir. Er ändert nichts, bevor du es bestätigst.“ + drei Fragen zum Antippen |
| Assistent arbeitet | `assistent-laden` | „Liest 14 Karten und den Projekt-Chat …“ · „Abbrechen“ |
| Vorschlag / Erfolg | `assistent`, `assistent-erfolg` | „Vorschlag · noch nicht angelegt“ → „Karte angelegt“ · „Karte öffnen“ · „Rückgängig“ |
| Antwort nicht angekommen | `assistent-fehler` | „Die Antwort ist nicht angekommen. Die Verbindung wurde unterbrochen. Deine Frage ist gespeichert.“ · „Noch einmal senden“ |
| Mac aus, vor der Wahl | `assistent-mac-aus` | „Dein Mac ist nicht erreichbar. Deine Frage ist gespeichert und noch nicht beantwortet. Wie soll es weitergehen?“ · „Warten, bis der Mac da ist“ · „Jetzt online beantworten“ · „Warten kostet nichts … Online zählt aufs Kontingent (62 % frei).“ |
| Mac aus, online beantwortet | `assistent-mac-aus-online` | „Über den Online-Dienst beantwortet, weil dein Mac nicht erreichbar ist.“ · unter dem Feld „Online-Dienst · 61 % Kontingent frei“ |
| Frühere Gespräche | `assistent-gespraeche` | Liste mit erster Frage, Datum, Bezug · „‹ Zurück zum Gespräch“ · „Neues Gespräch“ |
| Kontingent leer | `assistent-kontingent` | „Dein Kontingent für Dezember ist aufgebraucht. Am 1.1. ist es wieder voll. Der Projekt-Chat geht weiter wie gewohnt.“ |
| Assistent nicht freigeschaltet | `assistent-nicht-frei` | „Der Assistent ist für dein Konto noch nicht freigeschaltet. Lino kann ihn in der Verwaltung für dich einschalten.“ · „Freischaltung anfragen“ |
| Reiter leer | `projekt-chat-leer` | „Noch keine Nachrichten in diesem Projekt. Schreib die erste Nachricht ans Team. Gespräche an Karten erscheinen hier von selbst.“ |
| Reiter lädt | `projekt-chat-laden` | Platzhalter in Listenform, „Gespräche werden geladen …“ |
| Nachricht nicht gesendet | `projekt-chat-fehler` | „Nicht gesendet: Der Server hat nicht geantwortet. Dein Text bleibt hier stehen.“ · „Erneut senden“ · „Verwerfen“ |
| Keine Verbindung | `projekt-chat-offline` | „Keine Verbindung. Du kannst weiterschreiben. Nachrichten werden gesendet, sobald du wieder online bist.“ · an der Nachricht „Wartet auf Verbindung · wird von selbst gesendet“ |
| Nur Lesen | `projekt-chat-nur-lesen` | „Du kannst hier mitlesen. Zum Schreiben brauchst du die Rolle ‚Kommentieren‘.“ · „Schreibrecht anfragen“ |
| Nachgehakt, Rückfrage offen | `projekt-chat-karte` | „Gesendet 19:42 · Der Agent liest das bei seinem nächsten Schritt.“ · „Rückfrage von Claude (Agent) · wartet auf deine Entscheidung“ · „An der Karte beantworten“ |
| Neues außerhalb des Projekts | `neues-fuer-dich`, `neues-projekte` | „Neue Nachrichten an dich (1)“ · „2 neu“ · „Gespräch öffnen“ |

Wörter: „Assistent“ (nie Bot, KI oder Modellname in der Oberfläche), „Projekt-Chat“, „Gespräch“, „Online-Dienst“, „Kontingent“,
„Vorschlag“. Bedienung: Enter sendet, Umschalt+Enter neue Zeile (wie `ChatField` heute); jede Zeile der Gesprächsliste ist ein
Knopf mit vollem Namen für Screenreader; neue Nachrichten werden angesagt (`aria-live`); „neu“ steht immer als Wort, nie nur als Farbe.

### 10.13 Was dafür fehlt (für die Umsetzung)

| Baustein | Heute | Neu |
|---|---|---|
| Gesprächsliste je Projekt | Kommentare je Karte und Projekt einzeln lesbar | `GET /v1/projects/{id}/chat/threads` (letzte Nachricht, „neu“ je Person), seitenweise |
| Gelesen-Stand | fehlt | Tabelle je Konto und Gespräch (`last_read_at`), gesetzt beim Öffnen |
| Verweise # und @ | Markdown im Kommentar | Kartenverweis als Link auf `?card=`, Anzeige als Chip; @ löst die Mitteilung aus |
| Assistenten-Gespräche | fehlen | zwei Tabellen (Gespräch, Nachricht) je Konto; Export und Löschung |
| Laufzeiten | Runner-Aufträge, Sprachaufträge | Schnittstelle mit zwei Umsetzungen: Online-Dienst (Karte `A3402FAD`), Runner-Auftrag „Assistent“ |
| Vorschläge | Bestätigungsanfragen (ADR 0026) | neue Arten: Karte anlegen, Kommentar, Rückfrage, Planung ändern |
| Kontingent | Nutzungsmeldung (ADR 0038) | Deckel je Konto und Instanz, Quelle „Assistent“ |
| Verträge, MCP, Handbuch | – | `contracts/chat.yaml`; MCP-Parität für die Gesprächsliste; ADR „Chat-Kern und Assistent“ |

Risiken: Der Reiter darf die Karte nicht ersetzen (Fragen und Reviews werden weiter an der Karte entschieden, der Reiter zeigt
sie und führt hin). Der Assistent darf keine zweite Rechteprüfung bekommen. Antworten des Online-Dienstes können falsch sein:
deshalb Quellen an jeder Antwort und keine Änderung ohne Bestätigung.

### 10.14 Offene Entscheidungen

Die Fragen stellt das Brain einzeln an Karte `8085EBED`, Empfehlung jeweils zuerst; Wortlaut in [chat/kartentexte.md](chat/kartentexte.md):
(1) Variante, (2) Laufzeit des Assistenten, (3) Kontingent für andere Nutzer, (4) was der Assistent auslösen darf,
(5) Reiter „Chat“ ersetzt Kopfknopf und Panel-Abschnitt, (6) Online-Dienst und Kundenprojekte, (7) Mitteilungen,
(8) Assistent im Projekt-Chat ansprechbar.
