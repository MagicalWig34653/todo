# Plätze-Ansicht: Warteschlange rechts, Gestaltungsvorschläge

Karte `15E7AF83` (Teil Todolino-PWA), Auftrag f-266f6c13, Stand 3.12.2026. **Nur Gestaltung, noch nichts gebaut** (HITL 3.12. 20:05 Punkt 2). Der Orchestrator-Teil (f-079be8dc: `seats.py` meldet `queue` getrennt) läuft getrennt und ist hier nicht angefasst.

Grundlage: Linos Skizze (`orchestrator/runtime/skizzen/plaetze-warteschlange-lino-20261203.png`: „Que: Task 1, Task 2 … als Kacheln“ rechts neben den Plätzen), die heutige Ansicht (`web/src/lib/components/seats/*`), die echte Plätze-Meldung vom 3.12. ~20:40 (Daten gekürzt, Klartext) und das Berechtigungskonzept `C10D41E1`, Kapitel 3 „Wer sieht die Plätze?“.

Aussehen: Farben, Schrift (Inter) und Bausteine der echten PWA mit Linos orangem Akzent, keine Konzept-Optik (Regel 1.12. „AI Slop“). Die violetten Nummern und die dunkle Leiste oben gehören nur zum Bild und erklären, was zu prüfen ist.

Bilder neu erzeugen: `node design/plaetze-warteschlange/aufnahme.mjs` (Playwright aus `web/node_modules` oder dem Hauptrepository).

## Was in allen Varianten gleich ist

1. **Kopfleiste statt vier Kacheln.** Kontingent, frei für das Brain und nächster Reset stehen in einer Zeile. **Nächster Reset** steht nur dort, wenn das Brain ihn meldet; fehlt er, fällt das Feld weg (kein „–“). Variante B zeigt den Fall ohne Reset.
2. **Knappe Codex-Kachel.** Codex ist kein Kopf-Feld mehr, sondern eine Kachel bei den Plätzen: „Gesperrt · Woche zu 56 % verbraucht, erlaubt sind 6 %. Reset Mo 08:00.“ Das ersetzt „100 % verbraucht · 18 % erlaubt“ ohne Erklärung.
3. **Klartext statt Rohwörter.** Kein `frist_ueber`, `folge`, `wartet_auf_lino`, `wartet-f-…`. Zustand je Platz: „Arbeitet“, „Still seit 2 Std.“ oder „Überfällig“. Frist als „Frist überschritten seit 6 Std.“. Überschrift der Kachel ist der **Kartentitel**, nicht die Karten-ID. Die Auftrags-ID (f-…) bleibt klein in Festbreitenschrift für Lino und das Brain, aber nicht mehr als Marke.
4. **Warteschlange ist kein Platz.** Sie steht getrennt in vier Gruppen mit Klartext:
   - „Startet als Nächstes“ (Typ `folge`): mit Knopf **Sofort starten**
   - „Wartet auf dich“ (`wartet`): mit Knopf „Frage öffnen“
   - „Test läuft“ (`rechenlauf`): ohne Knopf
   - „Fertig, Prüfung durch das Brain“ (`pruefung`): knappe Liste, nach 3 Einträgen „weitere anzeigen“
5. **Ziehen plus Knopf.** Oben in der Warteschlange liegt der **Sofort-Platz** als Ziel. Am Desktop zieht man eine Kachel am Griff dorthin. Jede startbare Kachel hat zusätzlich „Sofort starten“, das ist auch der Weg für Tastatur, Bildschirmleser und Handy. Der Knopf ist bewusst nur umrandet: Es gibt mehrere davon, und keiner soll wie die Hauptaktion der Seite wirken.
6. **Handy: Warteschlange unter den Plätzen.** Unter der Zählzeile steht der Sprung „Zur Warteschlange (10)“. In A und C sind normal arbeitende Plätze zu einer Zeile zusammengefasst („7 Plätze arbeiten normal · Aufklappen“), so stehen Auffälliges und Warteschlange nah oben.
7. **Gesperrte Plätze zusammengefasst:** „2 Plätze gesperrt · Zeitfenster ausgelastet (5 Std.), wieder frei ab 22:59“ statt zwei gleicher Kacheln.
8. **Zählzeile mit Warteschlange:** „9 belegt · 0 frei · 2 gesperrt · 4 warten auf einen Platz · 6 fertig, in Prüfung“.

## Die drei Varianten

| | **A · Spalte rechts** (Empfehlung) | **B · Liste und Spalte rechts** | **C · Drei Spalten nach Zustand** |
|---|---|---|---|
| Aufbau Desktop | Plätze als Kacheln (2 Spalten), Warteschlange als feste Spalte rechts, Sofort-Platz oben in der Spalte | Plätze als dichte Liste (eine Zeile je Platz), Warteschlange rechts wie A | Drei gleich breite Spalten: Läuft · Wartet auf einen Platz · Fertig, in Prüfung |
| Nähe zu Linos Skizze | genau so: Kacheln rechts neben den Plätzen | ja, Plätze aber als Liste statt Kacheln | Warteschlange rechts, aber in zwei Spalten geteilt |
| Überblick bei 20+ Plätzen | mittel: Kacheln, am Desktop 2 je Zeile | **am besten**: 12 Plätze auf einen Blick | schwächer: Plätze stehen in einer schmalen Spalte |
| Weg beim Ziehen | kurz: Sofort-Platz direkt über der Warteschlange | kurz, wie A | am kürzesten: Ziel und Kacheln in derselben Spalte |
| Handy (390 px) | Plätze, dann Warteschlange; normale Plätze zusammengefasst | Liste wird zweizeilig, Text bricht öfter um | wie A, die Spalten stehen untereinander |
| Gleich wie der Rest der App | ja, gleiche Kachel wie heute, nur knapper | neue Listenzeile nur hier | neue Spaltenflächen nur hier |
| Umbauaufwand PWA | klein: Raster mit 2 Spalten, Kachel knapper, neue Warteschlangen-Kachel | mittel: neue Listenzeile, eigene Handy-Fassung | mittel: drei Spalten, Plätze umsortiert |

**Empfehlung: A.** Sie setzt Linos Skizze direkt um, behält die gewohnte Kachel und legt das Ziehziel neben die Warteschlange. Wird die Plätze-Liste später unübersichtlich (über 20 belegt), kann die Kachel in A ohne neue Ansicht zur Zeile aus B schrumpfen. C trennt „in Prüfung“ am deutlichsten. Das gelingt A und B aber auch mit der eigenen, eingeklappten Gruppe, ohne die Plätze in eine schmale Spalte zu drücken.

## Bilder

| Variante | Desktop 1280 hell | Desktop 1280 dunkel | Handy 390 hell | Handy 390 dunkel |
|---|---|---|---|---|
| A | `bilder/a-1280-hell.png` | `bilder/a-1280-dunkel.png` | `bilder/a-390-hell.png` | `bilder/a-390-dunkel.png` |
| B | `bilder/b-1280-hell.png` | `bilder/b-1280-dunkel.png` | `bilder/b-390-hell.png` | `bilder/b-390-dunkel.png` |
| C | `bilder/c-1280-hell.png` | `bilder/c-1280-dunkel.png` | `bilder/c-390-hell.png` | `bilder/c-390-dunkel.png` |
| Zustände (A) | `bilder/zustaende-a-1280-hell.png` | `bilder/zustaende-a-1280-dunkel.png` | | |

Jedes Bild trägt oben Variante, Gerät, Farbschema und nummerierte Prüfstellen. In C (Desktop) ist die erste „Bereit“-Kachel beim Ziehen gezeigt (leicht gedreht, Akzentrand).

## Zustände und Rechte

- **Leer:** „Nichts wartet. Alle Aufträge haben einen Platz. Neue Aufträge ohne Platz erscheinen hier.“ Der Sofort-Platz bleibt sichtbar.
- **Laden:** Text „Warteschlange wird geladen …“ (`role=status`) und drei Platzhalter in Kachelhöhe, damit nichts springt.
- **Fehler beim Sofort-Start:** Was passiert ist, dass der Auftrag weiter wartet, und „Erneut versuchen“. Die Kachel bleibt stehen.
- **Ladefehler und veraltete Meldung:** wie heute für die ganze Seite (`seats.error`, Hinweis „Letzte Meldung vor …“), keine eigene Fassung.
- **Mitglied (z. B. Vaty), nach Berechtigungskonzept Kap. 3:**
  - Kein Sofort-Platz und kein „Sofort starten“: Der Sofort-Platz ist vorerst nur Linos (3.3).
  - Kein Griff zum Ziehen, kein Konto, keine Auftrags-ID: Das Kontingent und die freien Texte des Brain sieht nur Lino.
  - Kartentitel nur bei lesbarem Projekt und dann aus der Todolino-Datenbank (3.4 Regel 3). Sonst steht „Anderes Projekt · Du darfst dieses Projekt nicht lesen.“
  - Der Grund steht als festes Wort: Bereit, Wartet auf Lino, Test läuft, Prüfung. Den freien Text des Brain sieht nur Lino.
  - Prüfungen nur als Zahl: „6 Aufträge fertig, in Prüfung“.
  - Fremde bekommen wie bei den Plätzen nichts.

## Folgen für den Bau (erst nach Linos Wahl)

- Vertrag `contracts/seats.yaml`: Feld `queue` (Einträge mit `type` wartet|rechenlauf|folge|pruefung, `card`, `reason`, `konto`, Projekt-/Task-ID), wie es der Orchestrator-Teil schon meldet. Server filtert für Mitglieder nach 3.4 (festes Wort statt `reason`).
- „Sofort starten“ braucht einen Weg, den die PWA auslösen kann (Auftrag an das Brain bzw. den Sofort-Platz, Karte `2E48429F`/`0812C8D9`). Bis der Sofort-Platz existiert, fehlen Ziel und Knopf, die Warteschlange ist dann nur Anzeige.
- Klartext-Zuordnung der Tags (`frist_ueber` → „Frist überschritten“, `folge` → „Startet als Nächstes“) gehört in `web/src/lib/seats.ts` plus `de-seats.ts`, mit Unit-Test und E2E (hell und dunkel, 390 und 1280).

## Selbstabnahme (Soll/Ist)

| Kartenpunkt / Linos Wortlaut | Ist in den Mockups |
|---|---|
| Warteschlange rechts als Kacheln (Skizze „Que … Als Kacheln“) | A, B: Spalte rechts; C: zwei rechte Spalten |
| Auf manuellen Platz ziehen | Sofort-Platz als Ziel oben in der Warteschlange, Griff an startbaren Kacheln, Zieh-Zustand in C |
| Plus Knopf | „Sofort starten“ an jeder startbaren Kachel (auch Tastatur und Handy) |
| Handy unter den Plätzen | 390 px: Warteschlange unter den Plätzen, Sprunglink oben |
| Klartext statt frist_ueber/folge | Zustände, Gründe und Gruppen im Klartext; f-ID nur klein |
| Knappe Codex-Kachel | eine Kachel mit Zustand, Satz und Reset |
| Nächster Reset füllen oder ausblenden | gefüllt in A/C, ausgeblendet in B |
| Kein AI Slop | Tokens, Inter und Kachelform der echten PWA, Linos Akzent |
| Berechtigungskonzept Kap. Plätze | Bild „Mitglied“: kein Start, kein Konto, Anderes Projekt, feste Wörter |
| Hell/dunkel, 390/1280 | 12 Bilder plus 2 Zustandsbilder, alle angesehen, kein waagrechtes Scrollen |
| Zustände leer, Laden, Fehler, ohne Rechte | Zustandsbild (hell/dunkel) |

Offen bzw. bewusst nicht gezeigt: Zwischengröße 768 px (A fällt dort wie heute auf eine Spalte und setzt die Warteschlange darunter) und ein belegter Sofort-Platz (Kachel wie ein belegter Platz mit „Sofort-Platz“ als Name).
