# Todolino-Gestaltung und Dashboard mit variablen Widgets

Karte 6D4BB1C9 · Konzept, noch kein Bau · Stand 21.12.2026 · Entwurf 2

## 1. Kurzfassung

**Neu in Entwurf 2 (nach der Abnahme von Entwurf 1):** (1) Das Ablauf-Widget ist am Handy lesbar (eine Spalte, eine Zeile je Station) und die Handy-Bilder zeigen jetzt die **ganze** Übersicht. (2) **Logo-Vorschläge** (Abschnitt 4.8) mit zwei Varianten, allen Größen, hell/dunkel und drei Akzentfarben; Frage an Lino. (3) Alle Beispielinhalte in den Bildern sind **eigene erfundene Daten** (Hofladen, Kita-App, Vereinsfest), nichts mehr aus dem Vorbild. (4) Navigation: Assistent, „Mit dem Brain sprechen“, Glocke, Anlegen, Einstellungen und die vier Auswertungsseiten haben einen festen Platz (Abschnitt 4.6). (5) Anlegen und Zurücksetzen gibt es je nur einmal. (6) Zustände „alles ausgeblendet“ und „neues Konto“ stimmig und mit Handlung. (7) Kontrast hell mind. 4,5:1 für alle Texte, kleinste Schrift 12 px.

- **Neu:** Eine **Übersicht** ersetzt die bisherige Seite „Überblick“. Sie besteht aus Widgets (Begrüßung, offene Aufgaben, Projekte im Plan, Auslastung, Fällig diese Woche, Aktivität, Als Nächstes fertig, Ablauf). Jede Person blendet Widgets ein/aus, ordnet sie an und wählt die Größe (S, M, L). Die Wahl wird je Konto gespeichert und gilt auf jedem Gerät.
- **Ablauf statt Gantt:** Die vorhandene Pipeline-Ansicht („Bereit → In Arbeit → Test → Abnahme → Einbau → Version → Im Einsatz“) ist das große Widget. Eine Zeitleiste wird nicht gebaut.
- **Gleiche Daten per MCP:** Die Zahlen kommen aus `get_command_center` (um einen Block `dashboard` erweitert) und den schon vorhandenen Werkzeugen (`get_seats`, `get_overview_now`, Aktivitätsfeed). Das Layout liest und ändert ein Agent mit `get_settings` / `update_settings`. Kein zweiter Weg, keine zweite Seite.
- **Gestaltung für ganz Todolino:** Aus den beiden Vorlagen leiten wir eigene Gestaltungsregeln ab (Abschnitt 4): Graphit-Töne, schwebende Flächen mit großen Radien, kleine Großbuchstaben-Beschriftungen in Mono, **Punktraster-Optik für Zahlen und Meter** (Schrift Doto, offene Lizenz). Kein Byte aus einem Kit wird übernommen.
- **Mullion-Lizenz:** Nicht kaufen. Für eine verkaufte Web-App bräuchte man „Extended“ (349 $, derzeit 244 $ mit Rabatt); wir bauen eigen, dafür ist keine Lizenz nötig (Abschnitt 8).
- **Bilder:** 12 Hauptbilder Vorher/Nachher (Rechner und Handy, hell und dunkel) plus Anpassen-Modus, Leerzustand und Akzentwechsel (Abschnitt 7). Der Prototyp läuft im Browser: `docs/konzepte/todolino-gestaltung/prototype/index.html` (Anpassen, Auge, S/M/L, Pfeile funktionieren und bleiben gespeichert).

### Entscheidungen, die Lino treffen soll

1. **Wohin mit „Für dich“?** Empfehlung A: Die Übersicht ist die neue Startseite, „Für dich“ bleibt als eigene Seite für das, was gerade deine Antwort braucht (Rückfragen, Freigaben). Die Übersicht zeigt nur die Zahl und verlinkt dorthin (keine Doppelung der Liste). Alternative B: „Für dich“ geht ganz in die Übersicht auf (größerer Umbau, mehr Risiko).
2. **Schrift wechseln?** Empfehlung: Inter → **Geist** (Text) und **Geist Mono** (kleine Beschriftungen) plus **Doto** nur für Ziffern und Meter. Alle drei unter SIL Open Font License, dürfen mitgeliefert werden.
3. **Mullion kaufen?** Empfehlung: nein, eigene Umsetzung. Kauf wäre nur sinnvoll, wenn wir Kit-Dateien (Figma, React) selbst einsetzen wollten; das ist ausdrücklich nicht der Plan.
4. **Welches Logo?** Variante A (Haken aus 5–8 Punkten) oder B (Punktraster 6–10 Punkte je Kante mit hellem Haken). Empfehlung: **A**, weil sie bei 16 px noch ein Haken bleibt; B wirkt mehr nach Punktmatrix, ist aber klein nur noch eine Fläche (Bild `logo-varianten-dark.png`). Zusätzlich: Standard Akzent Blau, auswählbar Blau/Grün/Bernstein; iOS-Alternativsymbol hell.

## 2. Ausgangslage (Vorher, echte Todolino-Bilder)

Die Bilder zeigen die laufende PWA (`web/` auf dem Stand von main, Beispieldaten, 21.12.2026).

- Startseite „Für dich“: eine Liste „Braucht dich“ und Neuigkeiten, darunter „Weitere Ansichten“ mit Link „Überblick“.
- „Überblick“ (`/overview`): Kanban mit Spalten „Läuft, Frage offen, Review fällig, Bereit …“, ohne Fortschritt je Projekt, ohne Fälligkeiten, ohne Auslastung. Leerzustand erklärt wenig.
- „Pipeline“, „Plätze“, „Aktivität“, „Kosteneffizienz“: eigene Seiten, nur über „Weitere Ansichten“ erreichbar.
- Optik: Inter, helle weiße Flächen mit dünnen Linien, blaue Akzente, Karten ohne Tiefe, Seitenleiste voll bis zum Rand.

| Seite | Rechner hell | Rechner dunkel | Handy hell | Handy dunkel |
|---|---|---|---|---|
| Für dich | bilder/vorher-fuer-dich-desktop-light.png | …-desktop-dark.png | …-phone-light.png | …-phone-dark.png |
| Überblick (wird ersetzt) | bilder/vorher-ueberblick-desktop-light.png | … | … | … |
| Board | bilder/vorher-board-… | | | |
| Karte | bilder/vorher-karte-… | | | |
| Einstellungen | bilder/vorher-einstellungen-… | | | |
| Pipeline | bilder/vorher-pipeline-desktop-light/dark.png | | | |

## 3. Auswertung der Vorlagen (nur normaler Seitenaufruf, nichts kopiert)

Beide Seiten wurden einmal wie von einer Person geladen, angesehen und fotografiert (`quellen/`). Keine Scans, keine Skripte gegen die Server, keine Dateien übernommen. Die Lizenztexte wurden gelesen.

### Mullion (dixi.agency, Thema „Graphite“) – Hauptvorlage

| Merkmal | Beobachtung | Was Todolino daraus macht (eigene Umsetzung) |
|---|---|---|
| Rahmen | Dunkle Leinwand, darauf **schwebende Flächen** (schmale Symbolleiste, Seitenleiste, Hauptfläche) mit 12 px Abstand und Radien 22–28 px | Drei Ebenen: Leinwand, Fläche, Karte. 12 px Abstand, Radien 24 (Fläche) / 20 (Karte) / 14 (Kachel) |
| Farbe | Fast schwarzes Graphit (#08080A bis #24242B) in kleinen Stufen, feine weiße Linien mit 8 % und 16 % Deckkraft, **ein** Akzent | Eigene Graphit-Skala (Abschnitt 4), ein Akzent, vom Konto wählbar (bleibt wie heute) |
| Hell | Zweite Stimmung „Frost“: kühles Hellgrau, weiße Karten, schwarze Hauptknöpfe | Eigene helle Skala „Papier“, gleiche Struktur |
| Schrift | Geist (Text, 500/600, enge Laufweite −0,04 em bei Titeln), Geist Mono für Kleinstbeschriftungen in Großbuchstaben, 10–12 px (Vorlage) | Geist + Geist Mono, gleiche Rangfolge (Titel 30, Kartentitel 14, Text 14, Beschriftung 10,5 Mono) |
| Dichte | Viele kleine Informationen je Karte, 13–14 px Text, Zeilenabstand 1,4–1,5 | Dichte wie Vorlage, aber Mindestgröße aller Texte 12 px (Lesbarkeit, auch Beschriftungen) |
| Navigation | Seitenleiste mit Gruppen („WORKSPACE“, „LIVE“), Zähler rechts, aktiver Eintrag als helle Fläche | Gleiches Muster: Gruppen mit Mono-Überschrift, Zähler, aktiver Eintrag als angehobene Fläche |
| Zahlen | **Große Punktraster-Ziffer**, Diagramm aus Punkten (Halftone), Punkt-Meter | Doto für Kennzahlen, Punkt-Meter für Fortschritt und Auslastung (Regeln in 4.5) |
| Bewegung | 200–350 ms, weiche Kurve | 200 ms, `cubic-bezier(.2,.7,.2,1)`, aus bei „weniger Bewegung“ |

### Loadstar (renderloop.store) – nur für Dashboard-Widgets

- Begrüßung mit Datum und Kurzstand („13 offene Aufgaben · 1 verspätet“) oben, darunter drei Kennzahl-Kacheln, dann ein großes Widget, dann Listen nebeneinander.
- Kennzahl-Kachel: große Zahl, Warnchip, drei Zeilen Detail, Fortschrittsband. Wir übernehmen das **Prinzip** (Zahl groß, Detail klein), nicht die Gestaltung (Glas, Verläufe).
- Statt Gantt-Zeitleiste und „Teamstunden“ setzen wir Ablauf und Auslastung (Agenten, Konten, Plätze).
- Lizenz Loadstar: 29,99 $, erlaubt Einsatz in eigenen Produkten; Quelltext nicht weitergeben. Irrelevant, da wir nichts übernehmen.

### Bewusst nicht übernommen

Kit-Texte, Namen („Fieldnote“, „Runs today“), Symbole, SVG, CSS, Figma, die Halftone-Diagramme als solche, die Akzentfarbe Limette, das Logo, die Vertikalbeschriftung „OPS CONSOLE“. Unsere Punktraster-Elemente sind eigene Komponenten mit anderer Aufteilung (Meter, Ring, Ziffern statt Histogramm).

## 4. Gestaltungsregeln „Todolino Graphit“

### 4.1 Farben (Tokens, Dunkel / Hell)

| Token | Dunkel | Hell | Zweck |
|---|---|---|---|
| `canvas` | #0B0C0F | #E6E7EB | Hintergrund hinter den Flächen |
| `panel` | #131419 | #F6F6F8 | Seitenleiste, Hauptfläche |
| `raised` | #1A1C22 | #FFFFFF | Karten, Widgets |
| `sunken` | #0F1013 | #EEEFF2 | Felder, Spalten, Kacheln in Karten |
| `line` / `line-strong` | 7 % / 15 % Weiß | 8 % / 20 % Schwarz | Rahmen |
| `text` / `text-2` / `text-3` | #F1F2F4 / #B8BBC4 / #7F838E | #14161A / #4F535E / #7F8490 | Text (Kontrast ≥ 4,5:1 für text und text-2) |
| `accent` | #7AA2FF | #2F5BE0 | ein Akzent, vom Konto wählbar (heutige Auswahl bleibt) |
| `ok` / `warn` / `bad` | #5FD08A / #F0B34A / #FF6F6F | #1D9A55 / #A96D10 / #CF3A3A | nur für Zustand, nie Schmuck |

Regel: Farbe bedeutet etwas. Ein Akzent, Zustand nur in ok/warn/bad. Projektfarben bleiben kleine Punkte.

### 4.2 Schrift

Geist 400/500/600 (Text), Geist Mono 500 (Beschriftungen, Zahlen in Tabellen, IDs), Doto 700 (Kennzahlen, nur Ziffern und kurze Zeichen). Titel 30/1,05 mit −0,035 em, Karten-Titel 14/600, Text 14/1,45, Kleinbeschriftung 12 Mono Großbuchstaben mit +0,08 em (kleinste Schrift überall: 12 px). Alle drei Schriften werden selbst ausgeliefert (kein Fremdserver), Lizenzdateien liegen bei.

**Kontrast (nachgerechnet):** Hell: `text-3` #636874 hat 5,6:1 auf `raised`, 5,2:1 auf `panel`, 4,9:1 auf `sunken`; Dunkel: `text-3` #8B8F9B hat ≥ 5,3:1 auf allen Flächen. Damit erreichen alle Textstufen mindestens 4,5:1; `bad` hell #BD2F2F, `ok` hell #157A42 ebenso. Die Prototyp-Werte stehen in `prototype/tokens.css`.

### 4.3 Flächen und Abstände

Abstand zwischen Flächen 12 px, Karteninnenabstand 20 px (Handy 16), Kachel 14 px. Radien: Fläche 24, Karte 20, Kachel 14, Feld 12, Chip voll rund. Keine Schlagschatten auf Karten, nur ein feiner Innenrand oben; Tiefe entsteht durch Helligkeitsstufen.

### 4.4 Bausteine

Chip (Mono 12), Knöpfe (rund; Hauptknopf Akzent, zweiter Knopf Rand, „solid“ invertiert), Umschalter-Gruppe (Segment), Schalter, Feldzeile, Datumskachel (Tag in Doto, Wochentag Mono), Leerzustand (gestrichelter Rahmen, Satz in Klartext was fehlt und was man tut), Spalte/Karte für Board, Panel für Detailansichten. Alle Bausteine als Svelte-Komponenten mit Tokens, keine Einzel-CSS je Seite.

### 4.5 Punktraster-Regeln (Dot-Matrix)

- **Erlaubt:** Kennzahlen (Doto), Meter für Fortschritt/Auslastung (Reihe von 10–26 Punkten, gefüllt = Wert), Ring für „Als Nächstes fertig“, Verbindungslinien im Ablauf, Datumsziffern.
- **Nicht:** Fließtext, Titel, Schaltflächenbeschriftung, Tabellenzahlen (dort Geist Mono).
- **Lesbarkeit:** Jeder Punkt-Meter hat daneben oder im `aria-label` den Wert als Text („3 von 4“). Punkte tragen nie allein eine Information; Farbe nie allein (bad zusätzlich als Text „überfällig“).
- Bei „weniger Bewegung“ keine Animation der Punkte.

### 4.6 Navigation

**Jede heutige Funktion behält genau einen Platz** (Bilder `nachher-dashboard-desktop-dark.png`, `nachher-dashboard-phone-dark.png`, `nachher-menue-phone-dark.png`):

| Funktion | Rechner (Seitenleiste) | Handy |
|---|---|---|
| Aufgabe erstellen | Knopf oben in der Seitenleiste (der einzige; legt im geöffneten Projekt an, sonst im Eingang) | runder „+“-Knopf in der Kopfzeile |
| Assistent | Eintrag unter dem Anlegen-Knopf | Knopf „Assistent“ in der Kopfzeile |
| Mit dem Brain sprechen | Eintrag darunter (Telefon-Symbol) | Telefon-Knopf in der Kopfzeile (nur Symbol, mit Bildschirmleser-Beschriftung) |
| Mitteilungen (Glocke) | Glocke neben dem Namen, Zähler | Glocke in der Kopfzeile, Zähler |
| Übersicht, Für dich, Aufgaben, Projekte, Suche | Hauptliste der Seitenleiste | schwebende Tableiste (5 Einträge) |
| Pipeline, Aktivität, Plätze, Kosten | Gruppe „Auswertungen“ in der Seitenleiste, **immer** sichtbar, auch wenn das Widget ausgeblendet ist | Konto-Menü (Tipp auf das Avatar-Bild oben rechts, Bild `nachher-menue-phone-*.png`) |
| Einstellungen | Zahnrad in der Kontozeile unten | Konto-Menü, letzter Eintrag |
| Meine Projekte | Liste in der Seitenleiste (eine Ebene, Unterprojekte klappen auf) | Tab „Projekte“ |

Zusätzlich führt in der Übersicht jedes Widget mit einem Link zu seiner Seite („Pipeline“, „Plätze und Kosten“, „Gesamte Aktivität“, „Alle Aufgaben“, „Alle Projekte“). Diese Links sind eine Abkürzung; der feste Platz oben ist der Hauptweg. Auf dem Handy ist die Suche weiter ein Tab (kein zweiter Weg).

### 4.7 Hell/Dunkel, Akzent, Bewegung

Beide Stimmungen gleichwertig (kein „Dunkel ist Hauptsache“). Modus bleibt Hell/Dunkel/Automatisch, Akzent und „Leuchten“ der Einstellungen bleiben bestehen und wirken auf die neuen Tokens (Bild `nachher-dashboard-akzent-desktop-dark.png`).

### 4.8 Logo (Wunsch von Lino, 21.12. 10:10/10:18)

Wunsch: Haken aus etwa 6–10 Punkten, etwas höher aufgelöst, Punkte bleiben erkennbar; Hintergrund schwarz bzw. dunkelgrau (in der Apple-App je nach Erscheinungsbild); Punkte weiß, einige in der wählbaren Akzentfarbe; kleine Symbole dürfen weniger als 6 Punkte haben.

| | Variante A „Haken aus Punkten“ | Variante B „Punktraster mit Haken“ |
|---|---|---|
| Aufbau | nur der Haken: 8 Punkte (groß), 6 (mittel), 5 (klein, 16 px) | Raster 10×10 (groß), 8×8 (mittel), 6×6 (klein); Haken hell, Rest gedämpft |
| Akzent | die letzten 2–3 Punkte des langen Schenkels | gleich |
| 16 px (Favicon) | lesbarer Haken aus 5 Punkten | nur noch eine helle Fläche, Haken kaum erkennbar |
| 29–32 px | gut | gut |
| Wirkung | ruhig, klarer Haken | deutlich „Punktmatrix“, passt zu den Punktziffern |

Größenstufen gezeigt: 180 (Handy-Symbol), 120 (Mac-Programm), 60 (Seitenleiste groß), 32 (Browser-Tab), 29 (iOS-Einstellungen), 16 (Favicon). Hintergründe: **dunkel** (Standard, `#101114`) und **hell** (`#ECECEF`, als iOS-Alternativsymbol und für das helle Erscheinungsbild; Punkte dann dunkel). Akzentfarben: Blau (Standard), Grün, Bernstein, jeweils im dunklen und im hellen Zustand. Alle Varianten in `bilder/logo-varianten-dark.png` und `-light.png` (die Bilder unterscheiden sich nur im Rahmen der Seite).

**Frage an Lino:** A oder B (Empfehlung A)? Soll das Symbol der Apple-App dem Erscheinungsbild folgen (dunkel/hell) oder immer dunkel sein? Das Logo wird erst nach der Wahl als Datei gezeichnet; der Bau (PWA-Favicon, App-Symbole, Alternativsymbole) ist ein eigener Auftrag nach dem Ja. Die Punkte sind eigene Geometrie, keine Vorlage.

## 5. Dashboard „Übersicht“

### 5.1 Widgets, Datenquellen, Leerzustand

| Widget (ID) | Zeigt | Datenquelle (REST ↔ MCP, gleiche Fachregeln) | Leerzustand (Klartext) | Standardgröße |
|---|---|---|---|---|
| Begrüßung (`greeting`) | „Guten Morgen, Name“, Datum, Zahl offener und überfälliger Aufgaben | `command-center` Block `dashboard` ↔ `get_command_center` | „noch keine Aufgaben“ | L, fest oben |
| Offene Aufgaben (`openTasks`) | Zahl offen, Chip „überfällig“, zwei nächste, Band erledigt/in Arbeit/offen | `dashboard.openTasks`, `overdue`, `byStatus` | „Keine offenen Aufgaben – lege eine an“ | S |
| Projekte im Plan (`projects`) | „3 von 4 im Zeitplan“, Fortschritt je Projekt (Meter + %), Hinweis bei Verzug | `dashboard.projects[{id,name,percent,onPlan}]`, Fortschritt wie heute `Progress` (Unteraufgaben/Kriterien) | „Noch keine Projekte“ | S |
| Auslastung (`utilization`) | Agenten im Einsatz von gesamt, Claude-Konten frei von gesamt, Plätze belegt von gesamt, Hinweis „Agent wartet auf dich“ | `get_seats` / `GET /v1/seats` (Plätze, Konten), laufende Aufträge aus Command Center; Zusammenfassung in `dashboard.utilization` | „Gerade arbeitet niemand“ | S |
| Fällig diese Woche (`dueThisWeek`) | bis 5 Aufgaben mit Datumskachel, Zeile Projekt/Status, Chip „vor 4 Tagen“ | `dashboard.dueThisWeek[…]` (nur Aufgaben, die die Person sehen darf; gleiche Filter wie `list_tasks` mit `due=week`) | „Diese Woche ist frei“ | S |
| Aktivität (`activity`) | letzte 4–6 Ereignisse (Fortschritt, Frage, erledigt) | vorhandener Feed `GET /v1/feed` (Seite „Aktivität“) | „Noch nichts passiert“ | S |
| Als Nächstes fertig (`nextDone`) | das Projekt, das dem Ziel am nächsten ist: Ring, Name, Ziel-Datum, Resttage | `dashboard.nextDone` (höchster Fortschritt unter offenen Projekten mit Ziel) | „Noch kein Ziel in Sicht“ | S |
| Ablauf (`flow`) | die Pipeline-Ansicht als Zähler je Station, aktive Station hervorgehoben | dieselbe Quelle wie die Seite „Pipeline“ (`PipelineOverview`), Handy: eine Spalte, eine Zeile je Station (Name links, Zahl rechts; so bleiben alle Namen lesbar) | „Gerade ist nichts unterwegs“ | L |

Grundsatz „jede Funktion genau einmal“: Die Listen „Braucht dich“ und „Reviews/Fragen“ bleiben **nur** auf „Für dich“. Das Widget „Offene Aufgaben“ und der Hinweis in „Auslastung“ führen mit einem Link dorthin. Das alte Kanban „Überblick“ entfällt; seine Funktion (was läuft, was wartet) ist im Ablauf-Widget und auf „Für dich“.

### 5.2 Variabel

- **Anpassen** (Knopf oben rechts): Der Anpassen-Modus zeigt an jedem Widget eine kleine Leiste: Pfeil hoch, Pfeil runter, S · M · L, Auge. Ausgeblendete Widgets bleiben als gestrichelte Platzhalter sichtbar und lassen sich zurückholen. „Fertig“ beendet, „Zurücksetzen“ stellt den Standard her (nur hier, nicht zusätzlich in den Einstellungen). Hinweiszeile in Klartext. Die Bedienknöpfe haben Beschriftungen für Bildschirmleser („Größe klein“, `aria-pressed`) und liegen über dem Widget-Inhalt, ohne ihn zu verdecken.
- Reihenfolge = Reihenfolge der Liste (Pfeile, auch per Tastatur; Ziehen per Maus/Finger als spätere Ergänzung nach Linos Wunsch). Größe: S = 4 von 12 Spalten, M = 6, L = 12. Handy: eine Spalte; S zeigt die Kurzfassung, M/L die volle.
- Neue Widgets späterer Versionen erscheinen automatisch am Ende (die gespeicherte Liste muss nicht alle IDs enthalten).
- **Alles ausgeblendet:** Die Begrüßung bleibt. Darunter steht „Alle Widgets sind ausgeblendet“, ein Satz, wie man sie zurückholt, und der Knopf „Anpassen“ (Bilder `nachher-dashboard-alles-aus-*.png`).
- **Neues Konto (leer):** Die Seitenleiste zeigt „Noch keine Projekte“ mit Knopf „Projekt anlegen“, keine Zähler. Jedes Widget nennt, was fehlt, **mit Knopf** zur passenden Handlung (Bilder `nachher-dashboard-leer-*.png`).
- **Laden und Fehler:** Beim Laden zeigt jedes Widget einen grauen Platzhalter in seiner Größe (kein Springen). Schlägt die Abfrage fehl, steht in der Übersicht ein Hinweis „Die Zahlen konnten nicht geladen werden“ mit Knopf „Noch einmal versuchen“; das gespeicherte Layout bleibt sichtbar. Ein einzelnes Widget ohne Rechte zeigt „Dafür fehlt dir die Berechtigung“ statt Zahlen.

### 5.3 Speicherung je Benutzer (Datenmodell, Migration)

- Keine neue Tabelle: das vorhandene Dokument je Konto (`user_preferences`, `GET/PUT /v1/me/preferences`, MCP `get_settings` / `update_settings`) bekommt den Abschnitt `dashboard: { widgets: [{id, visible, size}] }`. Dokument-Version 1 → 2.
- **Migration:** Keine Datenbank-Migration. Version-1-Dokumente werden beim Lesen ohne Layout behandelt (`dashboard` fehlt → Standard); gespeichert wird erst beim ersten Ändern. Ältere Clients (App, PWA vor dem Update), die nur `appearance` senden, überschreiben das Layout nicht (Server übernimmt den gespeicherten Abschnitt).
- **Validierung (streng, wie bisher):** höchstens 8 Einträge, bekannte IDs, jede ID höchstens einmal, Größe `small|medium|large`, `visible` Boolesch, keine weiteren Schlüssel; Dokument bleibt unter 4 KiB.
- PWA: Layout zusätzlich im lokalen Speicher, damit die Übersicht ohne Flackern erscheint, dann Abgleich mit dem Server (gleiches Muster wie Darstellung heute, `theme.svelte.ts`).
- Apple-App: liest und schreibt dieselbe REST-Stelle, eigene Umsetzung in einem späteren Auftrag (SwiftUI-Tokens aus Abschnitt 4).

### 5.4 MCP / Parität

- `get_command_center` (REST `GET /v1/command-center`) bekommt `summary.dashboard` (nur Zahlen und kurze Listen: `openTasks`, `overdue`, `byStatus`, `projects[]`, `onPlanCount`, `utilization`, `dueThisWeek[]`, `nextDone`). Die PWA nutzt **dieselbe** Antwort; es gibt kein eigenes Dashboard-Werkzeug (keine Doppelung).
- Aktivität, Plätze, Ablauf: vorhandene Werkzeuge (`get_overview_now`, `get_seats`, Feed).
- Layout: `get_settings` liefert `dashboard`, `update_settings` nimmt `dashboardWidgets` (ganze Liste, mit `revision`, Konflikt → `version_conflict`). **Vorarbeit ist gebaut (Abschnitt 11).**
- Rechte: wie bisher je Projekt; Zahlen enthalten nur Projekte, die die Verbindung sieht (`projects:read`/`tasks:read`). Agentenhandbuch (`AgentManualContent.swift`, `docs/agent-manual.md`) und `docs/MCP-PARITAET.md` werden nachgezogen.

## 6. Umbau je Bereich (nach Linos Ja, ein PR je Schritt)

1. **Grundlage:** Tokens, Schriften (selbst ausgeliefert), Basis-Bausteine, Punkt-Meter/Ring/Ziffer-Komponenten, Storybook-Seite nur für Entwickler im Test (kein Nutzerseite). Keine sichtbare Änderung außer Schrift/Farbe.
2. **Rahmen und Navigation:** schwebende Flächen, Seitenleiste mit Gruppen, Handy-Tableiste mit „Übersicht“.
3. **Übersicht:** Widgets, Anpassen, Speicherung, `summary.dashboard`, `/overview` leitet auf `/` um, „Überblick“ aus „Weitere Ansichten“ entfernt, altes Kanban-Bauteil gelöscht.
4. **Board und Listen** (Projektseite).
5. **Karte** (Detailfenster).
6. **Einstellungen** (Abschnitt „Übersicht“ nur mit Hinweis und Link zu „Anpassen“; Zurücksetzen gibt es nur dort).
8. **Logo** (nach Linos Wahl): Favicon, PWA-Symbole, Apple-Symbole inkl. Alternativsymbole.
7. **Rest:** Für dich, Aufgaben, Suche, Kalender, Pipeline, Plätze, Kosten, Verwaltung.
Jeder Schritt: hell/dunkel, 390 px und Desktop geprüft, volle Suite lokal grün, CI nach dem Push beobachten.

## 7. Mockups (Nachher, Prototyp im Repo)

Alle Bilder in `bilder/`; erzeugt aus `prototype/index.html` (echte Schriften, deutsche Texte, **eigene erfundene Beispieldaten**: Hofladen-Webshop, Kita-App, Vereinsfest, Herbstmarkt; Handy-Bilder der Übersicht in voller Länge).

| Bild | Zeigt |
|---|---|
| `nachher-dashboard-desktop-dark.png` / `-light.png` | Übersicht, Rechner |
| `nachher-dashboard-phone-dark.png` / `-light.png` | Übersicht, Handy (390 px) |
| `nachher-dashboard-anpassen-desktop-dark.png` | Anpassen-Modus: Ablauf nach oben, Aktivität ausgeblendet |
| `nachher-dashboard-anpassen-phone-dark.png` | Anpassen-Modus am Handy |
| `nachher-dashboard-leer-desktop-{dark,light}.png`, `…-phone-{dark,light}.png` | neues Konto ohne Daten (Leerzustände mit Knöpfen, Seitenleiste leer) |
| `nachher-dashboard-alles-aus-desktop-{dark,light}.png`, `…-phone-…` | alle Widgets ausgeblendet |
| `nachher-menue-phone-{dark,light}.png` | Handy: Konto-Menü mit Pipeline, Aktivität, Plätze, Kosten, Einstellungen |
| `logo-varianten-{dark,light}.png` | Logo A und B, alle Größen, hell/dunkel, drei Akzente |
| `durchlauf-1-anpassen-dark.png` | Prototyp-Durchlauf Schritt 1: „Anpassen“ an, Widget „Aktivität“ ausgeblendet, „Ablauf“ nach oben, Größen geändert (Hier prüfen: Leiste an jedem Widget) |
| `durchlauf-2-nach-neuladen-dark.png` | Schritt 2: Seite neu geladen, Layout unverändert (Hier prüfen: gleiche Reihenfolge und Ausblendung wie in Schritt 1) |
| `nachher-dashboard-akzent-desktop-dark.png` | anderer Akzent (Bernstein) |
| `nachher-board-…`, `nachher-karte-…`, `nachher-einstellungen-…` | je Rechner/Handy, hell/dunkel |
| `vorher-…` | die heutigen Seiten (Abschnitt 2) |

Prüffragen für Lino beim Ansehen: Ist die Dichte angenehm? Sind die Punktziffern lesbar und gewollt? Stimmt die Reihenfolge der Widgets für dich?

## 8. Lizenz Mullion (nur Seitenaufruf, Stand 21.12.2026)

- Preise (Stand heute mit „30 % Rabatt“-Aktion): **Personal 69 $ (48 $)**, **Commercial 149 $ (104 $)** für Kundenprojekte, **Extended 349 $ (244 $)** für „Apps and SaaS you sell“, **Team 599 $ (419 $)** = Extended für bis zu 10 Personen. Einmalzahlung, 14 Tage Rückgabe, Lieferung als Figma-Link und Code (HTML/React).
- Laut Bedingungen (dixi.agency/terms, Abschnitt „Digital products“): Personal = eigene Projekte, Commercial = zusätzlich Kundenprojekte, **Extended = zusätzlich eigene Produkte, die man verkauft**; **keine** Lizenz erlaubt, das Kit oder seine Dateien als Vorlage, UI-Kit, Theme oder Code-Bibliothek weiterzugeben oder zu verkaufen. Der volle Lizenztext (LICENSE.txt) liegt nur im Download und ist ohne Kauf nicht einsehbar.
- **Bewertung für Todolino (SaaS/Web-App):** Würden wir Kit-Dateien einsetzen, wäre mindestens **Extended** nötig, und der Lizenztext müsste vor dem Kauf geprüft werden (Weitergabe im selbst gehosteten Paket? Quellcode im Repository öffentlich?). Weil wir Aussehen, Raster und Stimmung **eigen** nachbauen und nichts aus dem Kit nehmen, ist **kein Kauf nötig**. Das reine Aussehen (Anordnung, Farbstimmung) ist nicht durch die Lizenz geschützt, wohl aber die Dateien, Texte, Bilder und Symbole; diese fassen wir nicht an. Restrisiko: eine zu nahe Kopie der unverwechselbaren Gesamtoptik; darum eigene Farbwerte, Akzent, Namen, Aufteilung und eigene Punktkomponenten (Abschnitt 3 „nicht übernommen“).
- **Kauf entscheidet Lino.** Empfehlung: nicht kaufen. Falls doch gewünscht: Extended, vorher LICENSE.txt über den Anbieter anfragen (hello@dixi.agency).
- Schriften: Geist, Geist Mono, Doto: SIL Open Font License 1.1 (Einbettung und Auslieferung erlaubt, Lizenztext liegt in `prototype/fonts/`). Keine Nothing-Schrift.
- Loadstar (renderloop.store): 29,99 $ (Aktion von 59,99 $), eigene Produkte erlaubt, Weitergabe des Codes nicht; wird nicht gekauft und nicht übernommen.

## 9. Tests (Plan, erst rot dann grün)

- **Swift (Backend):** Einstellungsdokument v2 (Standard, Round-Trip, ältere Clients behalten Layout, strenge Validierung, Migration), MCP `get_settings`/`update_settings` mit `dashboardWidgets`; später `summary.dashboard` (Zahlen stimmen mit Daten, nur sichtbare Projekte, gleiche Zahlen in REST und MCP, MariaDB-Lauf).
- **vitest (Web):** Zusammenführen gespeicherter Layouts mit neuen Widgets, Verschieben/Größe/Ausblenden, Standard-Zurücksetzen, Ableitung der Kennzahlen (Überfällig, im Plan, nächstes Ziel).
- **E2E (Playwright, echter Server):** (1) Neue Person sieht Übersicht mit allen Widgets und Leerzuständen; (2) Daten anlegen → Zahlen, Fälligkeiten, Ablauf stimmen; (3) Anpassen: ausblenden, Größe, Reihenfolge → Neuladen und zweites Gerät zeigen dasselbe; (4) zweite Person hat eigenes Layout; (5) 390 px ohne waagerechtes Scrollen, hell und dunkel, Screenshots werden angesehen; (6) `/overview` leitet um; (7) per MCP `update_settings` geändertes Layout erscheint in der PWA (Parität).
- **Gestaltung:** Kontrast-Test der Token-Paare (≥ 4,5:1 für alle Textstufen, hell und dunkel; Schriftgröße nie unter 12 px), Umbruch je Textzeile bei 320/375/390 px, Tastaturbedienung des Anpassen-Modus.

## 10. Offene Punkte und Risiken

- „Im Plan“ braucht eine klare Regel: Vorschlag = Projekt mit Zieldatum, dessen Fortschritt nicht hinter der verstrichenen Zeit zurückliegt; ohne Zieldatum zählt es nicht mit. (Entscheidung beim Bau, im Widget als Hilfetext erklärt.)
- Auslastung „Konten“ hängt davon ab, dass der Orchestrator Plätze meldet (heute schon Seite „Plätze“); ohne Meldung zeigt das Widget „Noch keine Meldung“ statt Nullen.
- Ziehen per Maus/Finger: nicht im ersten Wurf (Pfeile sind barrierefrei und genügen); später ergänzbar ohne Änderung der Speicherung.
- Die Apple-App zieht die Gestaltung in einem eigenen Auftrag nach.

## 11. Vorarbeit (unabhängig von Linos Entscheidung, im Branch `brain/6d4bb1c9-dashboard-concept`)

- Gebaut und getestet: Speicher für das Layout je Konto (Dokument v2, REST + MCP, strenge Validierung, Schutz vor Überschreiben durch ältere Clients). Tests siehe Abschnitt 9, erster Punkt.
- Noch nicht gebaut (wartet auf Ja): `summary.dashboard`, alles an der PWA, Gestaltung.
