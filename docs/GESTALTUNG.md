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
| Kartenstapel: oberste Karte, Kanten dahinter, Wischen mit Wort (rechts, links, unten) | `swipe-deck` |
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
| Marke (Zahl, Datum, Angabe) | `badge` (eckig, `rounded-tag`; nie eine Pille) |
| Status als Ampel | `status` |
| Legende | `legend` |
| Schalter | `switch` |
| Drehregler-Anzeige | `dial` |
| Zahlenzeilen | `stat-list` |
| Seitenkopf | `page-header` |
| Punktschrift mit Doppelpunkt | `dot-text` |
| Eins von mehreren | `radio` |
| Reiter einer Seite (Zähler, Pfeiltasten) | `segmented` mit `tabs` |
| Kürzel | `avatar` |
| Erklärung zu Seite oder Abschnitt | `explainer` |
| Leerer Zustand | `empty-state` |
| Anzahl mit Minus und Plus | `stepper` |
| Kurze Meldung, Meldung mit „Rückgängig“ (kommt von unten, sinkt zurück) | `toast` |
| Hinweis und Fehler, die stehen bleiben (Fehlermeldung oben auf der Seite und im Fenster) | `message` |
| Frage: Rahmen, Antwortknöpfe, erst wählen dann senden, beantwortet | `question` |
| Strichregler | `tick-slider` |
| Frage auf der Karte, Ablagestelle (dazu Karte erledigt und beim Verschieben) | `card` |
| Zeichen aus Punkten | `dot-glyph` |

`menu-item`, `dialog`, `empty-state`, `page-header`, `avatar` und `explainer` reichen noch auf die Dateien in `components/app/` weiter (eine Umsetzung, zwei
Importwege). Sie ziehen beim Umbau der Seiten um.

**Aus dem Elementkatalog Toddler braucht die Web-App nicht** (iPhone- und Mac-Teile sind ohnehin ausgenommen):

- **Uhrzeit aus Punkten:** jedes Gerät zeigt die Uhrzeit schon selbst.
- **Laufschrift:** Meldungen stehen still und lassen sich in Ruhe lesen (`toast`); wandernder Text ist schwerer zu lesen.
- **Kleine Bewegungen** (Lädt, Fertig, Hört zu, Wartet, Fehler, Wird gesendet) und **Welle beim Erledigen:** Laden zeigen Platzhalter und drei Punkte, alles andere sagt ein Wort mit Zeichen; in Ruhe bewegt sich nichts.
- **Zeichen für Frage, Fehler, Termin, Projekt, Dank:** Zustände tragen Wort und Zeichen (`status`); Zeichen aus Punkten gibt es nur dort, wo ein Umschalter sie nutzt (`dot-glyph`).
- **Zähler aus springenden Punkten:** Zahlen stehen im `dot-display` und in den Spaltenköpfen.
- **Taste klemmt** (zweimal stocken, Lampe blinkt): was fehlt, steht als Satz am Feld oder in der Meldung (`message`); ein Ruckeln sagt nicht mehr.
- **Taste arbeitet mit grünem oder rotem Ende:** solange gesendet wird, zeigt die Taste drei Punkte; das Ergebnis sagt die Meldung (`toast`, `message`) mit Wort und Lampe, eine zweite Anzeige an der Taste wäre doppelt.
- **Neue Karte fällt von oben:** im Board blendet sie an ihrem Platz ein und die anderen rücken nach; Fallen lenkt ab, wenn Agenten viele Karten nacheinander anlegen.
- **Zahl in Punktschrift wechselt ziffernweise:** Zahlen ändern sich auch beim Abgleich im Hintergrund; sie stehen sofort da, ohne den Blick zu ziehen.
- **Haken wird gezeichnet:** der Knopf sinkt ein und der Haken steht sofort da; die Rückmeldung soll nicht warten, und Haken, die beim Abgleich im Hintergrund dazukommen, sollen sich nicht nacheinander aufzeichnen.
- **Dialog fällt an seinen Platz:** Fenster blenden nur ein (`motion-rise`); eine Bewegung würde Größe und Lage beim Öffnen verändern, und geschlossen ist ein Fenster sofort.
- **Lautsprecher (Lochmuster):** beim Sprechen zeigt die Sprechtaste selbst, dass sie zuhört.
- **Gelochte Taste, Leertaste, Taste mit Lampe, einrastende Taste:** an/aus macht der Schalter, Ansichten der Umschalter; eine eigene Leertaste braucht keine Webseite.
- **Drehbarer Knopf:** kein Wert der App wird gedreht; der Ring zeigt nur den Stand (`dial`), Werte stellt der Strichregler.

Ladefehler zeigt überall `app/LoadFailed` (`message` mit roter Lampe und „Erneut versuchen“) dort, wo der Inhalt stünde (Abnahme f-4349bb37, 26.12.2026).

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
| Standard-Akzent und Kontrastrechnung | `lib/theme/accent.ts` |

**Dateigrenzen:** Seiten und ihre Teile (`lib/components/*.svelte`) wählen nur Bausteine und ordnen sie an. Aussehen und
Bewegung stehen ausschließlich in den vier Dateien oben und in `ui/`.

## Farben und Flächen

- Von hinten nach vorn: `canvas` (hinter dem Gehäuse), `panel` (Seite, das Gehäuse), `raised` (Module und Karten,
  `surface-module`), `sunken`/`well` (eingelassene Mulden: Felder, Spalten, Umschalter, `surface-well`), `hover`.
- **Designs:** Hellgrau ist das Standard-Hell (`:root`), Creme das zusätzliche helle Design (`:root.cream`, nur Abweichungen),
  Dunkel `.dark`. Auswahl unter Einstellungen → Darstellung: Automatisch (tagsüber Hellgrau), Hellgrau, Creme, Dunkel.
  Jede neue Farbe gehört in `tokens.css` und muss in allen dreien mindestens 4,5:1 erreichen.
- Das Punkte-Display ist in hell und dunkel dunkles Glas (`surface-screen`).
- Striche (`ticks`) sind immer dunkel. Der Ring (`dial`) ist es mit `ink`, wo Farbe schon einen Zustand meint (Meilenstein der Übersicht).
- **Text** in drei Stufen (`text`, `text-2`, `text-3`); jede erreicht auf jeder Fläche 4,5:1. Kleinste Schrift 12 px.
- **Signalfarben:** Gelb (`signal`) = heute / wartet auf dich; Rot (`alert`) = zu spät. `ok`/`warn`/`bad` nur für
  Zustand. Die Haupttaste ist hell auf dunkel bzw. dunkel auf hell.

### Wo Farbe steht (Lino 23.12.2026, Karte 3B035C44)

Schwarz, Weiß und Grau tragen die Oberfläche. Farbe hat je genau eine Bedeutung:

- **Orange** nur auf der Sprechtaste (dazu die zwei Punkte im Logo).
- **Gelb** nur für heute und für alles, was auf dich wartet.
- **Rot** nur für zu spät und Fehler.
- **Projektfarbe** nur als kleiner Punkt vor dem Projektnamen.
- Fortschritt, Tagesanzeige, Haken, Auswahl und Fokusring stehen in der Textfarbe (`tick-on`, `ring`).

Umgesetzt auf allen Seiten der Web-App: `--ui-accent` ist neutral (Tinte), Orange liegt nur noch auf `--accent-default`
der Sprechtaste und der Abspieltaste gesprochener Antworten. Bildlauf über alle Seiten: `web/e2e/polish-pages.spec.ts`.
- **Keine Farbwahl, kein Leuchteffekt** (Lino 23.12.2026): der Akzent ist für alle fest orange `#ff6a1a`, die Ampelfarben zeigen Status.
- **Status als Ampel** Grün/Gelb/Rot/Grau, Rot kühler und dunkler als der Akzent, nie nur über Farbe: `ui/status`
  trägt je Zustand Zeichen und Wort, `plain` in Zeilen (liest als Text, ist kein Knopf).

## Schrift und Formen

- **Doto** (Punktschrift, `--font-dot`, Klasse `type-dot`: 800, `ROND` 100) nur für große Zahlen, Prozente, Timer und
  Seitentitel ab etwa 32 px. Alles andere bleibt Geist, auch Aufgabentitel, Fragen, Knöpfe, Tabellen und Fließtext.
  Fehlt ein Zeichen, greift Geist. Doppelpunkte nur über `ui/dot-text` (zwei runde Punkte, für Vorleser ein Doppelpunkt).
- Geist für Text und kleinere Kennzahlen, Geist Mono für Abschnittsbeschriftungen (`label-mono`), Chips und IDs.
- Alle Schriften liefert der eigene Server aus (`@fontsource-variable/doto` mit latin-ext, `geist`, `geist-mono`,
  SIL OFL 1.1; Lizenzen in `web/static/licenses/`), kein Abruf bei Google oder einem CDN.
- Tasten `rounded-xl`, Module `rounded-2xl`, Mulden `rounded-xl`/`rounded-2xl`.
- Umschalter mit eckigem Rahmen haben eine eckige Taste im selben Verlauf (`rounded-[0.6875rem]` in `rounded-xl`), keine Pille.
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

- **Gehäuse:** Rand, Seitenleiste und Seiteninhalt sind drei erhabene Körper nebeneinander (`page-body`, ab 768 px). Die
  Seitenleiste lässt sich an ihrem rechten Rand breiter und schmaler ziehen (`ui/resize-handle`). Am
  Handy ist der ganze Bildschirm das Gehäuse; oben steht keine Leiste, die Seite beginnt mit ihrem Titel.
- **Kopf einer Projektseite:** eine Zeile. Name mit „⋯“ daneben, rechts der Umschalter (Board, Liste, Überblick im
  Projektmanagement, Chat, Deploy mit Ziel; am Handy Board, Liste, Chat; eine geöffnete weitere Ansicht an ihrem Platz wie am Rechner). Was nicht passt oder nicht im Umschalter steht,
  steht im Menü „⋯“, nie beides; eine dort geöffnete Ansicht erscheint im Umschalter.
- **Board:** Spalten so hoch wie das Fenster, die Karten rollen in ihrer Spalte (`data-fill`). Am Handy zwei Spalten
  nebeneinander. Vorn auf der Karte stehen Titel, Tag, Fortschritt und, wer oder was wartet; Nummer, Zeiten und Herkunft
  stehen in der geöffneten Karte. Haken und „⋯“ erscheinen beim Überfahren, auf Touch öffnet langes Drücken das Menü.
- **Neue Aufgabe:** rundes „+“ direkt unter der Sprechtaste, auf jeder Seite; am Handy „+“ in der unteren Leiste. Sonst nirgends als Taste.
- **Logo:** in der Geräteleiste das doppelreihige (`logo.svg`); die vereinfachte Fassung nur im Browser-Tab.
- **Keine farbigen Seitenstreifen** an Karten und Hinweisen: ganzer Rahmen oder Zeichen mit Wort.
- **Handy-Leiste:** Tagesanzeige mit Sprechtaste, daneben die Tasten Assistent, „+“ und Konto; darunter vier Bereiche und die Suche als runde Taste. Beim
  Herunterrollen klappt sie zu einer Zeile zusammen. „Jetzt“ steht am Handy unter „Für dich“.
- **Assistent:** am Handy eine Taste in der unteren Leiste, sonst in der Seitenleiste; ab 1024 px ein eigener Körper neben der Seite, darunter der ganze Bildschirm.

## Weitere Regeln

- **Ein Tipp wirkt sofort** (Karte AC2D6402): Aktionen laufen über `instant.run` bzw. `taskChanges.ts`, nie mit gesperrter Taste und nie mit Warten auf das Neuladen von Listen. Nur Hochladen, Löschen, Rechte und Anmeldung warten auf den Server; ihre Taste zeigt das mit `loading`.
- **Seitenhülle** (Lino 23.12.2026): am Handy steht oben keine Leiste; Assistent, „+“ und Konto sitzen unten. Wo „Neue Aufgabe“ sitzt,
  steht oben unter „Neue Aufgabe“.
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

## Akzent und Status (Lino 22.12.2026, 20:58; Toddler-Farben mit P3 23.12.2026)

- **Akzent `#ff6a1a`** gilt fest für alle (keine Wahl je Konto, kein Leuchteffekt). Wo er noch gilt, steht oben unter „Wo Farbe
  steht“. Schrift auf Orange ist dunkel; als kleine Schrift auf Hell steht statt Orange `#15161a`. Hauptknöpfe bleiben
  schwarz bzw. weiß.
- **Sprechtaste** orange: `#ff9152` → `#f25408`, Kante `#9a3603`, Zeichen weiß.
- **Status als Ampel**, nie nur über Farbe (immer Wort, Form oder Symbol):

| Status | Hell und Creme | Dunkel |
|---|---|---|
| Grün, Schrift (`--ok`) | `#0c5c30` | `#33b06c` |
| Grün, Punkte, Haken, Flächen (`--ok-fill`, `bg-success-fill`) | `#17834a` | `#33b06c` |
| Gelb: in Arbeit, wartet auf dich (Fläche `--signal`, Schrift `--warn`) | `#ffc81f`, `#6e4400` | `#ffc81f` |
| Rot: zu spät, Fehler, Schrift (`--bad`, `text-destructive`) | `#8c0f20` | `#ff7a80` |
| Rot, Punkte und Marken (`--alert`) | `#a30f22` | `#d4213a` |
| Grau: offen (`--text-3`, `--dot-off`) | `#505359` (Creme `#4d4e52`) | `#9fa0a5` |

- Das Punkte-Display (`surface-screen`) ist immer schwarz und nimmt in allen Designs die Werte für Dunkel
  (`--alert-screen`, `--ok-screen`, `--bad-screen`).

### Display P3

sRGB ist der Grundwert; auf Bildschirmen mit großem Farbraum setzt `@media (color-gamut: p3)` am Ende von
`tokens.css` die kräftigeren Werte (gleiche Helligkeit und gleicher Farbton, mehr Buntheit). Rote Schrift, die Kante
der Sprechtaste und eine selbst gewählte Akzentfarbe bleiben sRGB.

| Rolle | sRGB | display-p3 |
|---|---|---|
| Akzent (`--accent-default`) | `#ff6a1a` | 0.979 0.401 0.006 |
| Sprechtaste oben / unten | `#ff9152` / `#f25408` | 1.000 0.549 0.251 / 0.917 0.326 0.005 |
| Rot hell / Rot auf Schwarz | `#a30f22` / `#d4213a` | 0.622 0.003 0.112 / 0.819 0.008 0.193 |
| Grün hell / dunkel | `#17834a` / `#33b06c` | 0.195 0.516 0.290 / 0.303 0.693 0.423 |
| Gelb | `#ffc81f` | 0.994 0.783 0.008 |

Zeichenflächen (`canvas`) sind ohne Angabe sRGB und kappen diese Werte; das Punkte-Display fordert deshalb
`colorSpace: 'display-p3'` an (Pixeltest in `web/e2e/component-catalog.spec.ts`).

### Gemessene Kontraste (23.12.2026, niedrigster bis höchster Wert über alle Flächen)

| Farbe | Hellgrau | Creme | Dunkel |
|---|---|---|---|
| Akzent als Fläche (Ziel 3:1) | 1,9–2,9 | 2,0–2,6 | 4,4–7,0 |
| Rote Schrift (4,5:1) | 6,2–9,5 | 6,5–8,6 | 5,0–8,0 |
| Grüne Schrift (4,5:1) | 5,3–8,1 | 5,6–7,4 | 4,6–7,3 |
| Grün als Punkt/Haken (3:1) | 3,1–4,8 | 3,3–4,4 | 4,6–7,3 |
| Rot als Punkt/Marke (3:1) | 5,2–7,9 | 5,4–7,2 | 2,5–3,9 (auf dem Display 3,5) |

Unter dem Ziel und so freigegeben bzw. gemeldet: der Akzent als Fläche auf Hell (bisher 2,2–3,3; Schrift auf Orange ist
schwarz mit 7,3:1, als kleine Schrift steht `#15161a`), das weiße Zeichen der Sprechtaste (2,2 oben, 3,5 unten; bisher
2,5 und 3,8), rote Punkte auf dunklen Modulen außerhalb des Displays (ab 2,4). Gelb auf Hell trägt wie bisher nie allein
eine Information.
