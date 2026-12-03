# Plätze-Ansicht: Warteschlange rechts, Gestaltungsvorschläge (Runde 4)

Karte `15E7AF83`, Auftrag f-266f6c13, Stand 3.12.2026, Runde 4 nach der Abnahme R3 („Needs changes“). **Nur Gestaltung, noch nichts gebaut.**

**Für Lino: `r4-plaetze-warteschlange-vorschlaege.pdf`** (Anhang 572EDFFA an der Karte; Seite 1–2 zum Entscheiden, danach alle 40 Bilder). Es gilt nur Build `f-266f6c13-r4` (Präfix `r4-`). Fragen an Lino stehen an der Karte: 0433591A (Variante), 1BB8EFC2 (Sofort-Platz belegt); Wortlaut in `fragen.md`. Diese Datei ist die Textfassung derselben Vorlage plus Abarbeitung der Befunde.

Bilder und PDF neu erzeugen: `node design/plaetze-warteschlange/aufnahme.mjs` (Playwright aus `web/node_modules` oder dem Hauptrepository; PDF-Aufbau in `vorlage.mjs`).

## Entscheidung: A, B oder C? Empfehlung: A · Rangliste

- A setzt Linos Skizze („Que: Task 1, Task 2 … als Kacheln“) wörtlich um: große Nummer pro Kachel, Kubus orange und oben.
- Alles zum Entscheiden steht ohne Aufklappen auf der Kachel: Karten-ID als Link, Frist, Prio, geplantes Modell, Grund.
- Zwei klare Startwege: Kachel auf den Kasten „Sofort-Platz“ ziehen oder „Sofort starten“ klicken (1 Klick, Handy 2 Tipps). Ist der Sofort-Platz belegt, heißt der Knopf „Auf Nr. 1 setzen“; wartet ein Kubus-Auftrag, bleibt er vorn (Knopf „Auf Nr. 2 setzen“).

| | **A · Rangliste** (Empfehlung) | B · Tabelle | C · Zeitleiste |
|---|---|---|---|
| Kachel | Karte mit großer Nummer, alle Angaben sichtbar | eine Tabellenzeile, Titel einzeilig gekürzt, Grund klein darunter | Karte auf einer Zeitleiste, Grund und Knöpfe erst nach dem Aufklappen |
| Reihenfolge der Vergabe | Nummer 1, 2, 3 im Kreis | Spalte # | Punkte auf der Linie, „Als Nächstes“, „Danach“ |
| Zieh-Ziel | Kasten „Sofort-Platz“ über der Liste | Zeile „Sofort-Platz“ links bei den Plätzen | Linie „Jetzt“ oben in der Zeitleiste |
| Knopf | „Sofort starten“ mit Text in jeder startbaren Kachel | kleiner Knopf „▶ Start“ am Zeilenende | „Jetzt starten“ nach dem Aufklappen, dazu „Karte öffnen“ |
| Sofort-Platz schon belegt | Knopf „Auf Nr. 1 setzen“ (wartet Kubus: „Auf Nr. 2 setzen“), Ziehen auf den Kasten tut dasselbe | Knopf „Nr. 1“, Ziehen auf die Zeile tut dasselbe | „Auf Nr. 1 setzen“ nach dem Aufklappen, Ziehen auf die Linie tut dasselbe |
| Klicks bis zum Start | 1 (Handy 2 mit Sprung) | 1 (Handy 2 mit Reiter) | 2 (aufklappen, starten) oder ziehen |
| Handy 390 px | auffällige Plätze, dann Warteschlange, Sprunglink | Reiter „Plätze / Warteschlange“ | Plätze als eine Übersicht, darunter die Zeitleiste |
| 20+ Aufträge | mittel | am besten | schwächer |
| Bauaufwand | klein | mittel | mittel |

**Vor- und Nachteile**
- **A:** + Skizze wörtlich, Nummer sofort lesbar; + Zieh-Ziel direkt über der Liste; + Knopf mit Text (Tastatur, Bildschirmleser); + gleiche Kachelform wie die Plätze. − viel Höhe; − mehrere gleiche Knöpfe untereinander.
- **B:** + am dichtesten; + Sofort-Platz steht bei den Plätzen; + Handy ohne lange Seite. − Titel gekürzt; − langer Zieh-Weg; − kleiner Knopf, leichter zu übersehen; Handy zeigt Plätze und Warteschlange nie zusammen (weicht von „unter den Plätzen“ ab).
- **C:** + zeigt am klarsten „was kommt wann“; + großes Zieh-Ziel; + ruhig, ein Hauptknopf. − Start braucht 2 Klicks; − Grund erst nach dem Aufklappen; − neue Form in der App.

## In allen Varianten gleich

- **Kachelinhalt nach Linos Wortlaut:** Karten-ID als Link (unterstrichen, wie bisher), darunter klein der Titel, Projekt, Frist, Prio (Kubus „Prio 1 · Kubus“ orange gefüllt mit Stern und orangem Rand; Prio 2 umrandet; Prio 3 grau), geplantes Modell, Grund in Klartext (A und B immer sichtbar, C nach dem Aufklappen; z. B. „Bekommt den zweiten Platz, der frei wird (nach Nr. 1).“). Auch die belegten Plätze zeigen wieder die Karten-ID als Link; der Kubus-Platz ist orange markiert.
- **Zahlen stimmen überein:** „12 Plätze: 9 belegt · 0 frei · 2 gesperrt · Codex pausiert“, „3 warten auf einen Platz · 2 hängen fest“; Überschriften zählen genauso.
- **Sofort-Platz schon belegt:** Knopf und Ziehen setzen den Auftrag auf Nr. 1 (nächster freier Platz). Das Ziel heißt dann „Sofort-Platz belegt“, beim Ziehen „Ablegen: auf Nr. 1 setzen“; Nr. 1 selbst hat keinen Knopf. **Vorschlag „Kubus bleibt vorn“:** wartet ein Kubus-Auftrag, setzt der Knopf direkt dahinter und heißt „Auf Nr. 2 setzen“ (Bilder `r4-kubus-a-*`). Ablauf in einem Zug: `r4-sofort-*` (7C21D0E4 wird gezogen und arbeitet, danach wird 9B04E7C5 Nr. 1). Frage 2 an der Karte (1BB8EFC2).
- **Reihenfolge der Vergabe:** Satz über der Liste „Zuerst nach Prio (Kubus vor allem anderen), bei gleicher Prio, wer länger wartet. Nr. 1 bekommt den nächsten freien Platz.“ (BRIEFING: Kubus höchster Vorrang; `seats.py _wartende`: älteste zuerst). Aufträge, die auf Lino oder einen Testlauf warten, stehen getrennt unter „Hängt fest“ ohne Nummer.
- **Codex-Platz:** „Pausiert bis Do 10.12., 10:59: diese Woche 58 % verbraucht, nach Plan wären es erst 6 %.“ plus Balken mit Plan-Strich. Hintergrund: `budget.py` meldet `erlaubt_bis_jetzt_pct` = Ziel × vergangener Wochenanteil, also „nach Plan bis jetzt“, nicht „noch frei“.
- **Zustände je Variante (390 und 1280, hell und dunkel):** leer, Laden, Fehler beim Start mit Ursache („Der Mac-Runner antwortet gerade nicht“, bleibt an seiner Stelle, „Erneut versuchen“), Erfolg (Sofort-Platz arbeitet, Meldung als Status, die übrigen rücken auf), Mitglied mit Kopf.
- **Mitglieder (C10D41E1 Kap. 3):** Kopf ohne Ampel/Kontingent/Codex: „Plätze von Lino. Du siehst sie, weil du im Team … bist.“, „0 von 11 Plätzen frei · 9 belegt · 2 gesperrt“, „Kontingent, Codex und Sofort-Platz sieht nur Lino.“ Warteschlange mit Nummer, Karte, Frist, Prio; ohne Modell, ohne Brain-Grund, ohne Start und Ziehen; nicht lesbare Projekte als „Anderes Projekt“.

## Folgen für den Bau (erst nach Linos Wahl)

- `contracts/seats.yaml`: `queue`-Einträge zusätzlich mit `rank` (Reihenfolge des Brain), `priority`, `due`, `model`; Karten-ID aus `taskID`. Die PWA rechnet die Reihenfolge nicht selbst.
- „Sofort starten“ braucht den Weg zum Sofort-Platz (0812C8D9, 2E48429F); bis dahin nur Anzeige.
- Server filtert für Mitglieder (Modell, Grund, Sofort-Platz nur für Lino).

Beispieldaten: Plätze-Meldung 3.12. ~20:40, gekürzt; Karten-IDs, Fristen, Prio und Modell der Warteschlange sind Beispiele.

## Abarbeitung Abnahme R3 (Befund → Beleg)

| Befund R3 | Beleg |
|---|---|
| N1 keine Frage an der Karte, PDF behauptet das Gegenteil | `ask_question` an 15E7AF83: 0433591A (Variante, Empfehlung A), 1BB8EFC2 (Sofort-Platz belegt, Empfehlung „Kubus bleibt vorn“); PDF S. 1 nennt beide erst jetzt, wo sie gestellt sind |
| N2 jüngster Kommentar erklärt r2 für gültig | Kommentar 02DE6A14: gilt nur Build `f-266f6c13-r4`, Runde 1, r2, r3 überholt; r3-Dateien aus dem Ordner entfernt |
| N3 Teilbilder ohne durchgehenden Ablauf | `A.sofort`/`B.sofort`/`C.sofort` mit `steps()`: Schritt 1 zieht 7C21D0E4, Schritt 2 zeigt „7C21D0E4 läuft jetzt“, Schritt 3 zieht 9B04E7C5, Schritt 4 „9B04E7C5 ist jetzt Nr. 1“; Handy zwei Schritte über den Knopf; `r4-sofort-*` |
| N4 Kubus-Fall bei „Auf Nr. 1 setzen“ fehlt | Regel „Kubus bleibt vorn“: `A.kubus`, `A.drop({top})`, `A.tile({top})`, Grund „Von dir vorgezogen, direkt hinter Kubus …“; Bilder `r4-kubus-a-{1280,390}-{hell,dunkel}`; Frage 2 mit vier Optionen (auch „vor Kubus“); PDF-Vergleich und „In allen gleich“ |
| N5 belegtes Ziel heißt „Sofort-Platz“ | Ziel heißt „Sofort-Platz belegt“, beim Ziehen „Ablegen: auf Nr. 1 setzen“ (A Kasten, B Zeile, C Linie) |
| N6 „2 hängen fest“ fällt weg | `QH()`/`qCount(w)` behält „2 hängen fest“ nach dem Start (Erfolg und Sofort-Schritte), dazu Zeile „Hängt fest, nicht in der Reihenfolge (2) anzeigen“ |
| N7 Label ohne „danach“ | Labels an der Karte nennen den Ablauf vollständig, z. B. „Sofort-Platz, Ablauf 1–4: ziehen auf frei, belegt, ziehen auf belegt, danach“ |
| (eigener Fund) PDF 18 MB, über der Anhang-Grenze 10 MiB | PDF nutzt JPEG-Kopien (`html/jpg/`), 9,8 MiB; Bilder an der Karte bleiben PNG |

## Abarbeitung Abnahme R2 (Befund → Beleg)

| Befund R2 | Beleg |
|---|---|
| B1 Frage an Lino fehlt | `fragen.md`: Frage 1 Variante (Empfehlung A), Frage 2 Verhalten bei belegtem Sofort-Platz; das Brain stellt sie an die Karte |
| B2 Grund fehlt in B | `B.row`: Zeile `bwhy` mit `whyOf(q)` unter dem Titel, auch bei „Hängt fest“; PDF-Satz „A und B immer sichtbar, C nach dem Aufklappen“ |
| B3 alte Bilder ohne Kennzeichnung | alle neuen Dateien mit Präfix `r3-`, alte PNG/PDF aus dem Ordner entfernt; Hinweis in PDF S. 1 und `inventar.md`; das Brain markiert die R1/R2-Anhänge als überholt |
| B4 Zählungen widersprüchlich | `countLine`: „12 Plätze: 9 belegt · 0 frei · 2 gesperrt · Codex pausiert · 3 warten auf einen Platz · 2 hängen fest“; `qCount()` in allen Überschriften, Handy-Reiter „Warteschlange (3)“ |
| B5 „Danach; sonst sobald …“ | `whyOf()`: „Bekommt den zweiten Platz, der frei wird (nach Nr. 1).“; nach dem Aufrücken „Bekommt den nächsten freien Platz.“ |
| B6 Zieh-Zustand A/B, Sofort-Platz belegt | `A.sofort`, `B.sofort`, `C.sofort`: Bilder `r3-sofort-{a,b,c}-{1280,390}-{hell,dunkel}.png` (Ziehen frei, belegt, Ziehen auf belegt, danach); Erfolg-Zustand zeigt „Auf Nr. 1 setzen“ statt aktiver Startknöpfe |
| B7 ▶ ohne Wort | Knopf „▶ Start“ bzw. „^ Nr. 1“ mit Wort, auch am Handy |
| B8 Fehler ohne Ursache | „Der Mac-Runner antwortet gerade nicht.“ in A, B, C |
| B9 Mitglied C erklärt den Entwurf | nur noch „Starten kann nur Lino.“ |
| B10 Codex zu lang | ein Satz plus Balken („Strich = Plan bis jetzt“) |
| B11 Prüfmarken dunkel 2,6:1 | `--mark` dunkel `oklch(0.5 0.2 300)`, Beschriftung der Zustände dunkel eigene hellere Farbe |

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

## Selbstabnahme (Soll/Ist, Runde 2, in Runde 3 und 4 ergänzt)

| Kartenpunkt / Linos Wortlaut | Ist |
|---|---|
| Warteschlange rechts als Kacheln | A, B, C: rechte Spalte am Desktop |
| Reihenfolge, in der das Brain vergibt | Nummern + Satz in allen Varianten |
| Auf manuellen Platz ziehen | A Kasten, B Zeile bei den Plätzen, C Linie „Jetzt“; Zieh-Zustand frei und belegt je Variante als ein Ablauf in `r4-sofort-*-1280-*` |
| Plus Knopf | A „Sofort starten“, B „▶ Start“ (`aria-label`), C „Jetzt starten“; bei belegtem Sofort-Platz „Auf Nr. 1 setzen“ |
| Kubus hervorgehoben (Vorrang 1) | orange mit Stern und Wort; bei belegtem Sofort-Platz bleibt wartender Kubus Nr. 1, Knopf „Auf Nr. 2 setzen“ (`r4-kubus-a-*`, 1280 und 390, hell und dunkel) |
| Frage an Lino mit den Varianten | 0433591A und 1BB8EFC2 an Karte 15E7AF83, Empfehlung zuerst |
| Gültiger Stand an der Karte eindeutig | Kommentar 02DE6A14: nur `f-266f6c13-r4` gilt |
| Handy unter den Plätzen | A, C ja; B bewusst Reiter (als Nachteil genannt) |
| Kachel: Karten-ID als Link, Projekt, Frist, Prio mit Kubus, Modell | alle Varianten |
| Klartext statt frist_ueber/folge | ja, keine Rohwörter |
| Knappe, eindeutige Codex-Kachel | ja, mit Balken |
| Nächster Reset füllen oder ausblenden | A, C gefüllt; B ausgeblendet |
| Berechtigungskonzept Kap. Plätze | Mitglied-Zustand mit Kopf je Variante |
| Zustände leer, Laden, Fehler, Erfolg, ohne Rechte | je Variante, 390 und 1280, hell und dunkel |
| Kontrast (berechnet aus Tokens) | Prio-Marke hell 6,4 / dunkel 9,4; Hauptknopf jetzt auf Prio-Farbe (vorher 4,24 hell); muted auf accent-soft 6,0 / 5,8 |
| Kein waagrechtes Scrollen | `aufnahme.mjs` prüft `scrollWidth`: keine Meldung bei allen 40 Bildern (Runde 4) |

Offen bzw. bewusst nicht gezeigt: Zwischengröße 768 px; Bedienung per Tastatur nur als Entwurf (Knopf und `aria-label` vorgesehen, im Bau per E2E nachzuweisen).
