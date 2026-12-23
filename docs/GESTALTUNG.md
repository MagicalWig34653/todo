# Gestaltung „Todolino Punkte und Gerät“ (v2)

Verbindlich für alle Bereiche der PWA und später der Apple-App. Die Oberfläche wirkt wie ein Gerät: Gehäuse, eingelassene
Mulden, Tasten mit Höhe, ein dunkles Punkte-Display. Eigene Werte, nichts aus fremden Vorlagen kopieren. Vorlage: die von
Lino bestätigten Entwürfe v2 und `motion.html` (22.12.2026). Stand 22.12.2026.

## Regel: nur der Komponentenkatalog

**Seiten nutzen nur Bausteine aus dem Katalog** (`web/src/lib/components/ui/`). Fehlt einer, kommt er zuerst dort hinein,
mit allen Zuständen und einem Eintrag auf der Katalogseite. Eigene Tasten, Felder oder feste Farbwerte in Seiten sind
nicht erlaubt. Der Katalog folgt dem Prinzip von shadcn: offener Quelltext je Baustein im Projekt, keine fremde
Design-Bibliothek; Farben, Schrift und Bewegung nur über die gemeinsamen Variablen.

| Baustein | Ordner unter `ui/` |
|---|---|
| Taste | `button` |
| Karte | `card` |
| Umschalter | `segmented` |
| Menüzeile | `menu-item` |
| Eingabefeld | `input`, `textarea` |
| Auswahl | `select`, `checkbox` |
| Dialog | `dialog` |
| Punkte-Display | `dot-display` |
| Striche | `ticks` |
| Spaltenkopf (Name, Anzahl, Punkte) | `count-screen` |
| Haken vor einer Aufgabe | `check-toggle` |
| Farbfeld | `swatch` |
| Reiter | `tabs` |
| Marke (Zahl, Datum, Angabe) | `badge` |
| Status als Ampel | `status` |
| Legende | `legend` |
| Schalter | `switch` |
| Drehregler-Anzeige | `dial` |
| Zahlenzeilen | `stat-list` |
| Seitenkopf | `page-header` |
| Punktschrift mit Doppelpunkt | `dot-text` |
| Kürzel | `avatar` |
| Erklärung zu Seite oder Abschnitt | `explainer` |
| Leerer Zustand | `empty-state` |

`menu-item`, `dialog`, `empty-state`, `page-header`, `avatar` und `explainer` reichen noch auf die Dateien in `components/app/` weiter (eine Umsetzung, zwei
Importwege). Sie ziehen beim Umbau der Seiten um.

**Katalogseite:** `/catalog` im Entwicklungsserver (`npm run dev`), jeder Baustein mit seinen Zuständen und Beispielcode.
In der gebauten App gibt es sie nicht, und nichts verlinkt dorthin.

**Prüfung:** `web/tests/catalog-rules.test.ts`. Jede Seite, die auf den Katalog umgebaut wird, kommt dort in `REBUILT`;
ab dann schlagen eigene Bedienelemente und feste Farben fehl. Umgebaut: Board und Kopf der Projektseite (`ProjectBoard`, `ProjectPage`). `web/e2e/component-catalog.spec.ts` prüft Bewegung,
Zustände und vergleicht die Bilder der Katalogseite.

## Wo es liegt

| Was | Datei (unter `web/src/`) |
|---|---|
| Farben, Flächen, Kanten, Schatten (Hellgrau, Creme, Dunkel) | `lib/theme/tokens.css` |
| Bewegung | `lib/theme/motion.css` |
| Zuordnung zu Komponentennamen, Schriften, Radien, Flächen-Klassen (`surface-*`), `label-mono` | `routes/layout.css` |
| Akzent je Konto | `lib/theme/accent.ts` |

**Dateigrenzen:** Seiten und ihre Teile (`lib/components/*.svelte`) wählen nur Bausteine und ordnen sie an. Aussehen und
Bewegung stehen ausschließlich in den vier Dateien oben und in `ui/`.

## Farben und Flächen

- Von hinten nach vorn: `canvas` (hinter dem Gehäuse), `panel` (Seite, das Gehäuse), `raised` (Module und Karten,
  `surface-module`), `sunken`/`well` (eingelassene Mulden: Felder, Spalten, Umschalter, `surface-well`), `hover`.
- **Designs:** Hellgrau ist das Standard-Hell (`:root`), Creme das zusätzliche helle Design (`:root.cream`, nur Abweichungen),
  Dunkel `.dark`. Auswahl unter Einstellungen → Darstellung: Automatisch (tagsüber Hellgrau), Hellgrau, Creme, Dunkel.
  Jede neue Farbe gehört in `tokens.css` und muss in allen dreien mindestens 4,5:1 erreichen.
- Das Punkte-Display ist in hell und dunkel dunkles Glas (`surface-screen`).
- **Text** in drei Stufen (`text`, `text-2`, `text-3`); jede erreicht auf jeder Fläche 4,5:1. Kleinste Schrift 12 px.
- **Signalfarben:** Gelb (`signal`) = heute / wartet auf dich; Orange (`alert`) = zu spät. `ok`/`warn`/`bad` nur für
  Zustand. Die Haupttaste ist hell auf dunkel bzw. dunkel auf hell.

### Wo Farbe steht (Lino 23.12.2026, Karte 3B035C44)

Schwarz, Weiß und Grau tragen die Oberfläche. Farbe hat je genau eine Bedeutung:

- **Orange** nur auf der Sprechtaste (dazu die zwei Punkte im Logo).
- **Gelb** nur für heute und für alles, was auf dich wartet.
- **Rot** nur für zu spät und Fehler.
- **Projektfarbe** nur als kleiner Punkt vor dem Projektnamen.
- Fortschritt, Tagesanzeige, Haken, Auswahl und Fokusring stehen in der Textfarbe (`tick-on`, `ring`).

Umgesetzt für Rahmen, Projektseite und Board sowie Haken und Fokusring überall. `tabs`, `switch`, `dial` und einzelne
Stellen anderer Seiten nutzen noch `ui-accent`; sie folgen mit dem Umbau dieser Seiten.

## Schrift und Formen

- **Doto** (Punktschrift, `--font-dot`, Klasse `type-dot`: 800, `ROND` 100) nur für große Zahlen, Prozente, Timer und
  Seitentitel ab etwa 32 px. Alles andere bleibt Geist, auch Aufgabentitel, Fragen, Knöpfe, Tabellen und Fließtext.
  Fehlt ein Zeichen, greift Geist. Doppelpunkte nur über `ui/dot-text` (zwei runde Punkte, für Vorleser ein Doppelpunkt).
- Geist für Text und kleinere Kennzahlen, Geist Mono für Abschnittsbeschriftungen (`label-mono`), Chips und IDs.
- Alle Schriften liefert der eigene Server aus (`@fontsource-variable/doto` mit latin-ext, `geist`, `geist-mono`,
  SIL OFL 1.1; Lizenzen in `web/static/licenses/`), kein Abruf bei Google oder einem CDN.
- Tasten `rounded-xl`, Module `rounded-2xl`, Mulden `rounded-xl`/`rounded-2xl`.
- Tastaturring auf Tasten: 3 px Umriss in der Textfarbe, 3 px Abstand (ein Schattenring verschwindet unter dem Tastenschatten).

## Bewegung (`lib/theme/motion.css`, Werte wörtlich aus `motion.html`)

| Was | Ruhe | Überfahren | Gedrückt | Zurück |
|---|---|---|---|---|
| Taste | 4 px hoch | 6 px, etwas heller | 1 px in 50 ms | 220 ms, federnd |
| Menü- und Projektzeile, kleine Taste daneben | flach | 2 px höher mit Schatten | 1 px tiefer in 50 ms | 220 ms, federnd |
| Karte | flach aufliegend | 3 px höher, 1,006-fach | 1 px tiefer, 0,992-fach in 60 ms | 280 ms, federnd |
| Umschalter | | | | Taste gleitet in 340 ms |
| Striche | | | | 300 ms, 28 ms je Strich versetzt |
| Punkte-Display | steht | Punkte am Zeiger wachsen | | baut sich spaltenweise auf |
| Schalter | | | | Taste gleitet in 340 ms |

- Überfahren nur mit Zeiger (`hover: hover`); auf Touch gibt es nur das Drücken.
- „Bewegung reduzieren“ schaltet alle Übergänge und Animationen ab.
- Im Ruhezustand bewegt sich nichts. Dauerbewegung gibt es nur, solange etwas lädt.
- Wo möglich nur `transform` und `opacity` (Ausnahmen: der Schatten der Taste, wie in der Vorlage; Zeilen rücken über `top`, damit ihr Menü nicht abgeschnitten wird).

- **Ring** (`ui/dial`): Fortschritt bis zu einem Ziel, Punktkranz um einen geformten Knopf, Zahl in der Mitte; Zustände normal, leer, voll, lädt.

## Seite und Rahmen

- **Gehäuse:** Rand, Seitenleiste und Seiteninhalt sind drei erhabene Körper nebeneinander (`page-body`, ab 768 px). Am
  Handy ist der ganze Bildschirm das Gehäuse, der Kopf mit Logo und Lautsprecherlöchern rollt mit der Seite weg.
- **Kopf einer Projektseite:** eine Zeile. Name mit „⋯“ daneben, rechts der Umschalter (Board, Liste, am Handy auch Chat)
  und „Neue Aufgabe“. Alles andere steht im Menü „⋯“; eine dort geöffnete Ansicht erscheint im Umschalter.
- **Board:** Spalten so hoch wie das Fenster, die Karten rollen in ihrer Spalte (`data-fill`). Am Handy zwei Spalten
  nebeneinander. Vorn auf der Karte stehen Titel, Tag, Fortschritt und, wer oder was wartet; Nummer, Zeiten und Herkunft
  stehen in der geöffneten Karte. Haken und „⋯“ erscheinen beim Überfahren, auf Touch öffnet langes Drücken das Menü.
- **Handy-Leiste:** Tagesanzeige mit Sprechtaste, darunter vier Bereiche und die Suche als runde Taste. Beim
  Herunterrollen klappt sie zu einer Zeile zusammen. „Jetzt“ steht am Handy unter „Für dich“.
- **Assistent:** ab 1024 px ein eigener Körper neben der Seite, darunter der ganze Bildschirm.

## Weitere Regeln

- **Fortschritt** als `Ticks`; der Wert steht daneben oder im Namen. Striche tragen nie allein eine Information.
  `ui/DotMeter.svelte` (v1) wird durch `Ticks` ersetzt, wenn seine Seiten umgebaut werden; neue Stellen nutzen nur `Ticks`.
- **Laden:** Platzhalter in Inhaltsform (`Card loading`), bei Tasten drei Punkte (`Button loading`).
- **Abschnittsüberschrift** immer `label-mono`.
- **Leerzustand:** ein Satz, was fehlt und was man tut. Jede Anlegen-Aktion steht je Seite genau einmal.

## Zielbilder

Die bisherigen Entwürfe unter [konzepte/todolino-gestaltung/zielbilder](konzepte/todolino-gestaltung/zielbilder/) und
[konzepte/todolino-gestaltung/karten.md](konzepte/todolino-gestaltung/karten.md) zeigen Aufteilung und Bereiche; Optik und
Bausteine gelten nach diesem Dokument. Als Nächstes bauen Übersicht und Board mit dem Katalog. Die Übersicht mit Widgets
hat ihr eigenes Konzept ([konzepte/dashboard-widgets.md](konzepte/dashboard-widgets.md)). Das Logo ist ein eigener Auftrag.

## Akzent und Status (Lino 22.12.2026, 20:58)

- **Akzent `#ff4f1f`** (Voreinstellung `orange`): Wo er noch gilt, steht oben unter „Wo Farbe steht“. Schrift auf Orange
  ist dunkel; als kleine Schrift auf Hell steht statt Orange `#15161a`. Hauptknöpfe bleiben schwarz bzw. weiß.
- **Sprechtaste** fest orange, unabhängig von der Wahl: `#ff7d50` → `#f0410f`, Kante `#9c2604`, Zeichen weiß.
- **Status als Ampel**, nie nur über Farbe (immer Wort, Form oder Symbol):

| Status | Hell und Creme | Dunkel |
|---|---|---|
| Grün: fertig, läuft gut (`--ok`) | `#0c5c30` | `#5fd08a` |
| Gelb: in Arbeit, wartet auf dich (Fläche `--signal`, Schrift `--warn`) | `#ffc81f`, `#6e4400` | `#ffc81f` |
| Rot: zu spät, Fehler (Schrift `--bad`, Punkte `--alert`) | `#9f1239`, `#b4123c` | `#ff7a93`, `#f0476a` |
| Grau: offen (`--text-3`, `--dot-off`) | `#505359` (Creme `#4d4e52`) | `#9fa0a5` |

