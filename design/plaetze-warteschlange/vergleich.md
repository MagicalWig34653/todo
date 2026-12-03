# Plätze-Ansicht: Warteschlange rechts, Gestaltungsvorschläge (Runde 2)

Karte `15E7AF83`, Auftrag f-266f6c13, Stand 3.12.2026, Runde 2 nach der Abnahme R1 („Block“). **Nur Gestaltung, noch nichts gebaut.**

**Für Lino: `plaetze-warteschlange-vorschlaege.pdf`** (Seite 1–2 zum Entscheiden, danach alle Bilder). Diese Datei ist die Textfassung derselben Vorlage plus Abarbeitung der Befunde.

Bilder und PDF neu erzeugen: `node design/plaetze-warteschlange/aufnahme.mjs` (Playwright aus `web/node_modules` oder dem Hauptrepository; PDF-Aufbau in `vorlage.mjs`).

## Entscheidung: A, B oder C? Empfehlung: A · Rangliste

- A setzt Linos Skizze („Que: Task 1, Task 2 … als Kacheln“) wörtlich um: große Nummer pro Kachel, Kubus orange und oben.
- Alles zum Entscheiden steht ohne Aufklappen auf der Kachel: Karten-ID als Link, Frist, Prio, geplantes Modell, Grund.
- Zwei klare Startwege: Kachel auf den Kasten „Sofort-Platz“ ziehen oder „Sofort starten“ klicken (1 Klick, Handy 2 Tipps).

| | **A · Rangliste** (Empfehlung) | B · Tabelle | C · Zeitleiste |
|---|---|---|---|
| Kachel | Karte mit großer Nummer, alle Angaben sichtbar | eine Tabellenzeile, Titel einzeilig gekürzt | Karte auf einer Zeitleiste, Grund und Knöpfe erst nach dem Aufklappen |
| Reihenfolge der Vergabe | Nummer 1, 2, 3 im Kreis | Spalte # | Punkte auf der Linie, „Als Nächstes“, „Danach“ |
| Zieh-Ziel | Kasten „Sofort-Platz“ über der Liste | Zeile „Sofort-Platz“ links bei den Plätzen | Linie „Jetzt“ oben in der Zeitleiste |
| Knopf | „Sofort starten“ mit Text in jeder startbaren Kachel | runder ▶-Knopf in der Spalte „Start“ | „Jetzt starten“ nach dem Aufklappen, dazu „Karte öffnen“ |
| Klicks bis zum Start | 1 (Handy 2 mit Sprung) | 1 (Handy 2 mit Reiter) | 2 (aufklappen, starten) oder ziehen |
| Handy 390 px | auffällige Plätze, dann Warteschlange, Sprunglink | Reiter „Plätze / Warteschlange“ | Plätze als eine Übersicht, darunter die Zeitleiste |
| 20+ Aufträge | mittel | am besten | schwächer |
| Bauaufwand | klein | mittel | mittel |

**Vor- und Nachteile**
- **A:** + Skizze wörtlich, Nummer sofort lesbar; + Zieh-Ziel direkt über der Liste; + Knopf mit Text (Tastatur, Bildschirmleser); + gleiche Kachelform wie die Plätze. − viel Höhe; − mehrere gleiche Knöpfe untereinander.
- **B:** + am dichtesten; + Sofort-Platz steht bei den Plätzen; + Handy ohne lange Seite. − Titel gekürzt; − langer Zieh-Weg; − ▶ ohne eigenes Wort leichter zu übersehen; Handy zeigt Plätze und Warteschlange nie zusammen (weicht von „unter den Plätzen“ ab).
- **C:** + zeigt am klarsten „was kommt wann“; + großes Zieh-Ziel; + ruhig, ein Hauptknopf. − Start braucht 2 Klicks; − Grund erst nach dem Aufklappen; − neue Form in der App.

## In allen Varianten gleich

- **Kachelinhalt nach Linos Wortlaut:** Karten-ID als Link (unterstrichen, wie bisher), darunter klein der Titel, Projekt, Frist, Prio (Kubus „Prio 1 · Kubus“ orange gefüllt mit Stern und orangem Rand; Prio 2 umrandet; Prio 3 grau), geplantes Modell, Grund in Klartext. Auch die belegten Plätze zeigen wieder die Karten-ID als Link; der Kubus-Platz ist orange markiert.
- **Reihenfolge der Vergabe:** Satz über der Liste „Zuerst nach Prio (Kubus vor allem anderen), bei gleicher Prio, wer länger wartet. Nr. 1 bekommt den nächsten freien Platz.“ (BRIEFING: Kubus höchster Vorrang; `seats.py _wartende`: älteste zuerst). Aufträge, die auf Lino oder einen Testlauf warten, stehen getrennt unter „Hängt fest“ ohne Nummer.
- **Codex-Platz:** „Pausiert bis Do 10.12., 10:59. Diese Woche sind schon 58 % des Codex-Kontingents verbraucht. Nach Plan wären es bis jetzt erst 6 %.“ plus Balken mit Plan-Strich. Hintergrund: `budget.py` meldet `erlaubt_bis_jetzt_pct` = Ziel × vergangener Wochenanteil, also „nach Plan bis jetzt“, nicht „noch frei“.
- **Zustände je Variante (390 und 1280, hell und dunkel):** leer, Laden, Fehler beim Start (bleibt an seiner Stelle, „Erneut versuchen“), Erfolg (Sofort-Platz arbeitet, Meldung als Status, die übrigen rücken auf), Mitglied mit Kopf.
- **Mitglieder (C10D41E1 Kap. 3):** Kopf ohne Ampel/Kontingent/Codex: „Plätze von Lino. Du siehst sie, weil du im Team … bist.“, „0 von 11 Plätzen frei · 9 belegt · 2 gesperrt“, „Kontingent, Codex und Sofort-Platz sieht nur Lino.“ Warteschlange mit Nummer, Karte, Frist, Prio; ohne Modell, ohne Brain-Grund, ohne Start und Ziehen; nicht lesbare Projekte als „Anderes Projekt“.

## Folgen für den Bau (erst nach Linos Wahl)

- `contracts/seats.yaml`: `queue`-Einträge zusätzlich mit `rank` (Reihenfolge des Brain), `priority`, `due`, `model`; Karten-ID aus `taskID`. Die PWA rechnet die Reihenfolge nicht selbst.
- „Sofort starten“ braucht den Weg zum Sofort-Platz (0812C8D9, 2E48429F); bis dahin nur Anzeige.
- Server filtert für Mitglieder (Modell, Grund, Sofort-Platz nur für Lino).

Beispieldaten: Plätze-Meldung 3.12. ~20:40, gekürzt; Karten-IDs, Fristen, Prio und Modell der Warteschlange sind Beispiele.

## Abarbeitung Abnahme R1 (Befund → Beleg)

| Befund | Beleg |
|---|---|
| B1 PDF fehlt | `plaetze-warteschlange-vorschlaege.pdf` (24 Seiten: Empfehlung, Vergleich, Vor-/Nachteile, alle 24 Bilder) |
| B2 Frist, Prio/Kubus, Modell fehlen | `aufnahme.mjs` `prioBadge`, `model`, `frist`; in allen Kacheln aller Varianten, Bilder `*-1280-*`, `*-390-*` |
| B3 Varianten zu ähnlich | A Rangliste / B Tabelle / C Zeitleiste: eigene Kachel, eigenes Zieh-Ziel, eigener Knopf; Handy A gestapelt, B Reiter, C Übersicht plus Zeitleiste |
| B4 Karten-ID durch Titel ersetzt | `cid()` als unterstrichener Link in Platz- und Warteschlangen-Kacheln, Titel darunter klein |
| B5 Codex-Text widersprüchlich | `codexBody()`: verbraucht gegen Plan, Balken, Pause bis Reset |
| B6 Vergabe-Reihenfolge fehlt | Nummer/Spalte #/Punkte plus Satz `ORDER` |
| B7 Zustände fehlen (Handy, B, C, Erfolg) | `zustaende-{a,b,c}-{390,1280}-{hell,dunkel}.png` |
| B8 Kopf der Mitglieder-Sicht | `memberHead()` im Zustand „Mitglied“ jeder Variante |
| B9 Umbruch hinter „#“ | Projektname `nowrap` |
| B10 doppeltes „erneut versuchen“ | Fehlertext ohne „Später erneut versuchen“ |
| B11 Handy-Bilder zu lang | Handy kürzer (A 3000, B 1325, C 1965 px), in der PDF in lesbare Abschnitte geteilt |

## Selbstabnahme (Soll/Ist, Runde 2)

| Kartenpunkt / Linos Wortlaut | Ist |
|---|---|
| Warteschlange rechts als Kacheln | A, B, C: rechte Spalte am Desktop |
| Reihenfolge, in der das Brain vergibt | Nummern + Satz in allen Varianten |
| Auf manuellen Platz ziehen | A Kasten, B Zeile bei den Plätzen, C Linie „Jetzt“ (Zieh-Zustand im Bild C-Desktop) |
| Plus Knopf | A „Sofort starten“, B ▶ (Spalte „Start“, `aria-label`), C „Jetzt starten“ |
| Handy unter den Plätzen | A, C ja; B bewusst Reiter (als Nachteil genannt) |
| Kachel: Karten-ID als Link, Projekt, Frist, Prio mit Kubus, Modell | alle Varianten |
| Klartext statt frist_ueber/folge | ja, keine Rohwörter |
| Knappe, eindeutige Codex-Kachel | ja, mit Balken |
| Nächster Reset füllen oder ausblenden | A, C gefüllt; B ausgeblendet |
| Berechtigungskonzept Kap. Plätze | Mitglied-Zustand mit Kopf je Variante |
| Zustände leer, Laden, Fehler, Erfolg, ohne Rechte | je Variante, 390 und 1280, hell und dunkel |
| Kontrast (berechnet aus Tokens) | Prio-Marke hell 6,4 / dunkel 9,4; Hauptknopf jetzt auf Prio-Farbe (vorher 4,24 hell); muted auf accent-soft 6,0 / 5,8 |
| Kein waagrechtes Scrollen | `aufnahme.mjs` prüft `scrollWidth`: keine Meldung bei allen 24 Bildern |

Offen bzw. bewusst nicht gezeigt: Zwischengröße 768 px; Bedienung per Tastatur nur als Entwurf (Knopf und `aria-label` vorgesehen, im Bau per E2E nachzuweisen).
