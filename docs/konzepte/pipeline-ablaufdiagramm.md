# Konzept: Pipeline als Ablaufdiagramm (Endfassung, Richtung A)

Karte `A7E53D50`, Auftrag f-1232c185 (Folge von f-36cdba03), Stand 12.12.2026. **Nur Konzept und Prototyp, kein App-Code.**

- Prototyp zum Anklicken: `design/pipeline-ablaufdiagramm/prototyp/index.html` (eine Datei, Doppelklick, läuft offline)
- Kurzfassung für Lino als PDF: `design/pipeline-ablaufdiagramm/konzept-pipeline-ablaufdiagramm.pdf` (Quelle `konzept.typ`)
- Bilder und Prüfung: `design/pipeline-ablaufdiagramm/bilder/`, `design/pipeline-ablaufdiagramm/pruefung.mjs`

Linos Worte, bindend:

- 12.12. früh: „Das soll ja die Pipeline abbilden damit man sieht was gerade in der Pipeline ist und vor allen Wo. […] Das könnte auch die seats ansicht bisschen ablösen.“
- 12.12. zur Richtung A: „Das gefällt mir schon mal ganz gut. Die Handyvariante sieht auch gut aus. Da müssten nur noch so special Features für die Ansicht an sich rein (Animationen, Bewegung etc.)“
- 12.12. Hauptziel: „Das große Hauptproblem was diese Ansicht lösen soll, ist ja dass ich (und Vaty) mehr und detaillierteren Überblick haben möchten“

## 1. Kurzfassung

- Die Seite **Pipeline** zeigt den Weg jeder Arbeit als Ablaufdiagramm: **Bereit → In Arbeit (ein Kasten je Platz) → Test → Abnahme mit Tor → Einbau → Version → Im Einsatz**, dazu der gestrichelte Rückweg **Nacharbeit**.
- **Mehr Überblick ohne Klick:** fünf Zahlen oben (unterwegs, läuft, hängt, wartet auf dich, neu seit deinem Besuch), im Diagramm je Platz Projekt, Titel und der Satz „was passiert gerade“, gelbe Stationen mit Dauer, blaue Punkte für alles Neue, rechts die Liste „Wartet auf dich“.
- **Mehr Detail in drei Stufen:** Übersicht → Station oder Platz → einzelne Arbeit. Auf der untersten Stufe steht in einfachen Worten, worum es geht, was passiert, was fertig ist, was kommt, wer dran ist, seit wann, der Weg mit Uhrzeiten, Bilder und die Version.
- **Zwei Sichten:** Lino sieht alles. Vaty sieht nur freigegebene Projekte, in Alltagssprache, ohne Plätze, Konten und Technik.
- **Bewegung mit Bedeutung:** Eine Karte wandert die Linie entlang, wenn sie die Station wechselt. Das Tor öffnet sich bei einer Freigabe. Abgelehntes läuft auf dem Rückweg zurück. Eine Version geht als Paket in den Einsatz. Nach dem Öffnen bewegt sich nichts von allein außer dem langsamen Kreispfeil an arbeitenden Plätzen.
- **Drei besondere Funktionen** sind gebaut: Zeitraffer mit Schieberegler, „Karte auf ihrem Weg verfolgen“, „Neu seit deinem Besuch“.
- Die vier offenen Fragen der ersten Fassung sind als Annahmen eingebaut (Kapitel 11) und jederzeit änderbar.

## 2. Woher die Idee kommt

Linos zwei Fotos vom 9.12. („Harnessed Loops + Review Gate“, `memory/inspiration.md` im Orchestrator) zeigen: eine Warteschlange mit einzelnen, benannten Aufträgen, die Verzweigung auf parallele Schleifen, ein Tor „a person decides“ und einen gestrichelten Rückweg. Übernommen ist die Idee, nicht der Look:

| Aus dem Foto | In Todolino |
|---|---|
| Warteschlange mit benannten Aufträgen | Station **Bereit** zeigt die nächsten drei Karten mit Projekt und Titel |
| Parallele Schleifen | ein Kasten je **Platz**, Kreispfeil mit Platznummer |
| Review-Tor, ein Mensch entscheidet | **Abnahme** mit Raute und Schranke; die Person-Raute erscheint nur, wenn wirklich etwas bei dir liegt |
| Gestrichelter Rückweg | **Nacharbeit**: abgelehnte Arbeit läuft sichtbar zurück zu Bereit |
| Zähler „145 lessons“ | bewusst nicht übernommen: dafür gibt es keine echten Daten |

Zusätzlich zu den Fotos: vor dem Tor ein unabhängiger **Test**, hinter dem Tor **Einbau, Version, Im Einsatz**. So fällt auf, wenn etwas veröffentlicht ist und bei dir trotzdem noch die alte Version läuft.

## 3. Aufbau und Korrekturen gegenüber den gewählten Bildern

Gestaltungsvorlage sind Astras Bilder `final-desktop-dunkel.png` und `final-handy.png`. Geändert wurde nur, was der Auftrag nennt:

| Korrektur | Lösung im Prototyp |
|---|---|
| Ringe sahen aus wie ein zweiter Prozentwert | **Kreispfeil mit Platznummer.** Er zeigt nur „hier wird gearbeitet“ (dreht sich) oder „ruht“ (steht, gestrichelt). Fortschritt steht getrennt als Punkte der Karte („3 von 5“). |
| Mehr als drei Plätze | Computer: bis 6 Plätze als Zeilen mit eigener Linie. Handy: bis 3 als Kacheln mit eigener Linie, 4 bis 6 als Kacheln in einem Rahmen. Darüber: ein Rahmen mit einer Linie hinein und hinaus; Plätze mit Problem (hängt, wartet auf dich) bleiben groß, alle anderen werden kleine Kreispfeile mit Nummer und Projekt. Jeder Platz bleibt sichtbar und anklickbar. Im Prototyp umschaltbar: 3, 5, 14 Plätze. |
| Astras Blau | Todolinos Tokens aus `web/src/routes/layout.css` (Akzent `--ui-accent`, Warnfarbe `--warning`, Radius, Schatten), hell und dunkel unverändert übernommen. |
| Projekttitel nicht eindeutig | Überall „Projekt · Titel“, an Plätzen, in Bereit, in Listen und auf der wandernden Karte. |
| Handy: Lücke zwischen Bereit und In Arbeit | Durchgehende Linie von Bereit bis in die Plätze, Überschrift und „Wartet“ stehen links und rechts davon. |
| „Wartet auf mich“ zählte nur das Review | Zählt alles: Fragen, Reviews und Updates, die du einspielen musst. Dieselbe Zahl steht im Knopf, in der Kachel, in der Liste und als Marke an den Stationen (das Prüfskript vergleicht sie). |
| Jede Station und jeder Platz anklickbar | Ja, mit Grund, „seit wann“ und „wer ist dran“. |

Stationen (unverändert aus dem echten Ablauf, Quelle Regeln und Runde des Orchestrators):

| Station | Was dort passiert | Wer ist dran |
|---|---|---|
| Bereit | Karte ist fertig beschrieben und wartet auf einen freien Platz | Brain |
| In Arbeit | Je Platz arbeitet eine Session an einer Karte | Session |
| Wartet (neben In Arbeit) | Arbeit ruht ohne Platz, bis eine Antwort oder ein anderer Auftrag da ist | steht am Eintrag |
| Test | Das Brain lässt die Tests unabhängig noch einmal laufen | Brain |
| Abnahme (Tor) | Prüfer vergleicht mit der Karte; Sichtbares geht als Review an dich | Prüfer, dann du |
| Einbau | Geprüfte Änderung kommt in den Hauptstand | Brain |
| Version | Eingebaute Karten werden je Projekt gebündelt und veröffentlicht | Brain |
| Im Einsatz | Die Version läuft dort, wo du sie benutzt | du |

**Ein Wort je Sache** (behebt Befunde 2, 4, 7, 9, 12 der Abnahme):

- **hängt** = ein einzelner Eintrag kommt nicht weiter. Das Urteil und der Grund kommen vom Orchestrator.
- **Stau** = an einer Station hängt mindestens ein Eintrag, oder der Orchestrator meldet für die Station einen Stau. Die Station wird gelb und nennt Zahl und älteste Dauer: „Stau · 3 hängen · seit 7 Tagen“. Das gilt für jede Station, auch für „In Arbeit“: Hängt ein Platz, wird der Kopf „In Arbeit“ gelb („Stau · 1 hängt · seit 52 min“). Die Kachel „Hängt“ nennt die Stationen beim Namen („an 3 Stationen: In Arbeit, Version, Im Einsatz“); gelb sind genau diese. Am Handy steht dieselbe Angabe als Zeile „Hängt an“ direkt unter den Zahlen, ein Tippen rollt zur Station.
- **wartet** = ruht mit Grund. Liegt der Grund bei dir, heißt es „wartet auf dich“ und ist blau.
- Oben wird jeder Eintrag genau einmal gezählt: **unterwegs = laufen + warten + hängen**. Die Rechnung steht sichtbar in der ersten Kachel. Links zählen Karten, rechts Versionen.
- „warten“ und „Wartet auf dich“ sind verschiedene Mengen und werden deshalb aufgeschlüsselt: erste Kachel „4 warten (3 auf dich, 1 auf anderes) + 5 hängen (1 auf dich)“, Kachel „Wartet auf dich 4 · 3 warten + 1 hängt“. So ist ablesbar, dass das hängende Update bei dir liegt und eine wartende Karte nicht.
- Eine Warnfarbe (gelb, Token `--warning`) für alles, was hängt. Blau nur für „wartet auf dich“ und „neu“.

## 4. Zwei Sichten

| | Lino | Vaty |
|---|---|---|
| Projekte | alle | nur freigegebene |
| Stationen | Bereit, In Arbeit, Wartet, Test, Abnahme, Einbau, Version, Im Einsatz | Als Nächstes, Wird gemacht, Wartet auf Antwort, Wird geprüft, Dein Blick, Fertig gesammelt, Bei dir angekommen |
| Plätze | Kreispfeil mit Platznummer, „5 von 5 Plätzen belegt“ | keine Nummern, keine Plätze; jede laufende Sache ist ein Kasten |
| Wer ist dran | Brain, Session auf Platz 2, Prüfer, du | Todolino, du, Lino |
| Nicht sichtbar | – | Plätze-Seite, Konten, Kontingent, Brain, Prüfer, Auftragsnummern |
| Wenig Betrieb | – | Auch mit zwei Projekten steht überall etwas: die nächsten Aufgaben mit Titel, was gerade gemacht wird mit Satz und Punkten, was auf deinen Blick wartet, was gesammelt ist, welche Version bei dir läuft und was sich seit dem letzten Besuch getan hat. |

Im Prototyp oben umschaltbar („Sicht: Lino | Vaty“). Vatys Name ist nur der Name der Sicht, die Inhalte dort sind neutrale Beispiele (Vereinsseite, Rezeptsammlung).

## 5. Drei Detailstufen

1. **Übersicht:** Diagramm, fünf Zahlen, Liste „Wartet auf dich“, Liste „Seit deinem letzten Besuch“.
2. **Station oder Platz:** was dort liegt, je Eintrag Zustand, seit wann, Grund, wer dran ist.
3. **Einzelne Arbeit:** siehe Tabelle. Am Handy öffnen Stufe 2 und 3 bildschirmfüllend, „Schließen“ und Escape führen zurück.

Je Angabe der Stufe 3: Hat Todolino sie schon, oder wer muss sie melden? (Im Prototyp: Haken „Zeigen, woher jede Angabe kommt“.)

| Angabe | Hat Todolino? | Wer meldet, was fehlt |
|---|---|---|
| Worum es geht | ja | Beschreibung der Karte |
| Was gerade passiert | ja, für Plätze | Satz `activity` der Plätze-Meldung (seit 1.3.0). Für Test, Abnahme, Einbau: Orchestrator muss die genaue Station melden |
| Schon fertig / Als Nächstes | teilweise | Die Punkte stehen an der Karte (Kriterien). Die Session muss sie beim Arbeiten abhaken; das tut sie heute nicht verlässlich |
| Wer ist dran | ja, links | Platz, Prüfer (`queue[].reviewer`), offene Frage oder Review. Rechts (Version, Einsatz) muss der Orchestrator es melden |
| Seit wann | ja, links | `since`, `lastSign`. Rechts: Orchestrator |
| Grund, wenn es hängt oder wartet | ja, für Plätze | `verdict`, `waitingFor`, `reason`. Für Stationen rechts: Orchestrator (Stau mit Grund und Beginn) |
| Bisheriger Weg mit Zeiten | teilweise | Die letzten fünf Schritte je Platz (`history`) und die Aktivität der Karte gibt es. Stationswechsel mit Uhrzeit muss der Orchestrator melden |
| Bilder oder Ergebnis | ja | Anhänge der Karte |
| In welcher Version es bei dir ankommt | nein | Orchestrator: Version je Projekt (sammelt, Entwurf, veröffentlicht) und welche Version je Ziel bei dir läuft |
| Frist | ja | `deadline` des Auftrags. Wird als „Frist“ gezeigt, nicht als Schätzung |
| Voraussichtliche Fertigstellung | nein | **Wird nicht gezeigt.** Es gibt keine echten Daten dafür. Kommt erst, wenn der Orchestrator Durchlaufzeiten je Station misst |

Regel: Fehlt eine Angabe, steht dort „Noch keine Meldung“ oder die Zeile fehlt. Es wird nichts geraten.

## 6. Bewegung

Grundsatz: Jede Bewegung hat einen Auslöser in den Daten und eine Bedeutung. Was nicht verständlicher macht, ist nicht drin (kein Funkeln, kein Hüpfen, keine wandernden Punkte auf den Linien im Ruhezustand).

| Bewegung | Auslöser | Bedeutung | Dauer | Bei reduzierter Bewegung | Nötige Daten | Hat Todolino? |
|---|---|---|---|---|---|---|
| **Karte wandert** die Linie entlang | Eine Karte steht in der neuen Meldung an einer anderen Station | Diese Arbeit ist einen Schritt weiter. Die Zahl der alten Station sinkt beim Start, die der neuen steigt bei der Ankunft | 0,6 bis 1,5 s, je nach Länge der Linie; danach 0,65 s Rahmen an der Zielstation | Karte steht sofort an der neuen Station, die Station hat 0,9 s einen Rahmen | Station je Karte | links teilweise (Platz, wartet, Test, Prüfung als ein Topf); Test, Abnahme, Einbau getrennt und rechts: Orchestrator |
| **Platz lebt** (Kreispfeil dreht sich) | Urteil des Platzes ist „arbeitet“ | Hier wird gerade gearbeitet. Ruht oder hängt der Platz, steht der Pfeil und ist gestrichelt | eine Umdrehung in 7 s, gleichmäßig | Pfeil steht immer; der Zustand steht als Text in der Zeile | `verdict` je Platz | ja |
| **Neuer Schritt** (Pfeil blendet einmal auf, Satz wechselt) | `activity` oder die erledigten Punkte ändern sich | Die Session hat etwas Neues gemeldet | 0,7 s, einmal | nur der Satz wechselt | `activity`, Kriterien | ja / teilweise |
| **Plätze laufen unabhängig** | je Platz eigene Meldung | Kein Platz wartet auf einen anderen | jeder Pfeil hat seinen eigenen Versatz | entfällt | wie oben | ja |
| **Tor öffnet sich** | Review „freigegeben“ oder Abnahme bestanden | Die Arbeit darf weiter | 0,3 s auf, Karte geht durch, 0,3 s zu | Tor wechselt ohne Übergang auf offen (grün) und nach 0,5 s zurück | Entscheidung des Reviews; Urteil des Prüfers | Review ja; Urteil des Prüfers: Orchestrator |
| **Rückweg** (Karte läuft gestrichelt zurück, die Striche laufen mit) | Review „Änderung nötig“ oder Abnahme „Needs changes“ | Abgelehnt, die Arbeit kommt als Nacharbeit wieder | 1,25-fache Laufzeit der Linie | Karte steht sofort in Bereit mit Marke „Nacharbeit“ und Grund | Entscheidung, Grund, Runde | Review ja; Abnahme-Urteil und Grund: Orchestrator |
| **Stau baut sich auf und löst sich** | Karten kommen an, ohne dass welche weitergehen; Farbe erst mit dem Stau-Urteil | Hier liegt mehr, als abfließt. Der Stapel unter der Station wächst (ab 2, 3, 5 Einträgen eine Kante mehr) | je Ankunft wie „Karte wandert“; Farbe wechselt sofort | Zahl, Stapel und Farbe wechseln direkt | Station je Karte; Stau ja/nein, Grund, Beginn | Orchestrator (heute nur je Platz) |
| **Version als Paket** | Eine Version wird veröffentlicht; danach meldet das Ziel die neue Version | Mehrere Karten kommen zusammen bei dir an | Bündeln 0,5 s (Karten 0,11 s versetzt), Paket fährt mit 1,3-facher Laufzeit | Version steht sofort als veröffentlicht bzw. im Einsatz | Version je Projekt mit ihren Karten | Orchestrator |
| **Läuft bei dir** (ein Ring, ein Haken) | Die laufende Version an einem Ziel hat sich geändert | Jetzt benutzt du die neue Version wirklich | Ring 1,5 s einmal, Satz und Haken 1,7 s | Rahmen und Satz, kein Ring | laufende Version je Ziel | Orchestrator; Deploy-Ziele in Todolino nur teilweise |

Regeln und Grenzen:

- **Nach dem Öffnen:** Es wird der aktuelle Stand gezeigt, nichts fliegt herein. Die einzige dauernde Bewegung ist der Kreispfeil an arbeitenden Plätzen (klein, langsam, die Nummer darin steht still).
- **Text bleibt lesbar:** Wandernde Karten sind kurze Schilder mit Projekt und Titel. Sie blenden an Start und Ziel aus, damit sie keinen Text verdecken. Am Handy rollt die Ansicht während der Vorführung mit, damit die Bewegung im Bild bleibt.
- **Mehrere Ereignisse zugleich:** höchstens drei Karten gleichzeitig unterwegs, jede 0,18 s nach der vorigen. Kommt mehr, wechselt der Rest direkt und bekommt nur den Rahmen.
- **Nachholen nach einer Pause:** War der Tab im Hintergrund oder die Verbindung weg und es liegen mehr als fünf Änderungen an, wird nichts nachgespielt. Die Ansicht zeigt gleich den neuen Stand, blaue Punkte markieren die Stellen, eine Zeile sagt „8 Änderungen, während du weg warst“ und führt zur Liste. Wer es sehen will, nimmt den Zeitraffer.
- **Hintergrund-Tab:** Die Uhr aller Bewegungen steht, solange der Tab nicht sichtbar ist.
- **Veraltete Meldung** (älter als 15 Minuten): Kreispfeile stehen, statt „Stand 09:00“ steht „Letzter Stand 09:00“.
- **Technik:** nur `transform` und `opacity` (Karten, Ring, Tor) und SVG (Linien, Kreispfeil). Bei 14 Plätzen gibt es eine Linie hinein und eine hinaus; die Zahl bewegter Elemente hängt nicht von der Zahl der Plätze ab.
- **Reduzierte Bewegung** (`prefers-reduced-motion`, im Prototyp auch als Schalter): jede Bewegung wird ein direkter Wechsel.

Im Prototyp zeigt die Leiste „Vorführung“ alle neun Bewegungen nacheinander, mit Pause, und jede einzeln („Einzelne Bewegungen“).

## 7. Besondere Funktionen dieser Ansicht

Gebaut im Prototyp:

1. **Zeitraffer mit Schieberegler.** Unter dem Diagramm: vom letzten Besuch bis jetzt. Schieben zeigt den Stand zu jedem Ereignis, „Abspielen“ lässt die Karten nacheinander wandern. Solange man zurückschaut, steht oben „Zeitraffer · nicht der aktuelle Stand“. Daten: dieselben Stationswechsel mit Uhrzeit wie oben.
2. **Karte auf ihrem Weg verfolgen.** In der einzelnen Arbeit: Der gegangene Weg wird zur dicken Linie mit Uhrzeit an jeder Station, der Rest des Wegs ist gepunktet, alles andere tritt zurück. „Weg nachspielen“ lässt die Karte ihren Weg noch einmal gehen.
3. **Neu seit deinem Besuch.** Blaue Punkte an allem, was sich geändert hat, Zahl oben, Liste rechts, „Alles als gesehen markieren“. Dazu der Knopf „Wartet auf mich“, der alles andere zurücktreten lässt, und die Suche „Karte suchen“.

Nur genannt, nicht gebaut:

- Engpass-Bild: Stationen nach durchschnittlicher Liegezeit einfärben (braucht gemessene Zeiten).
- Voraussichtliche Fertigstellung je Karte (erst mit gemessenen Durchlaufzeiten).
- Wochenrückblick: Zeitraffer über sieben Tage mit Zahlen „fertig geworden“, „zurückgekommen“.
- Mitteilung aufs Handy, wenn eine Version wirklich bei dir läuft.
- Vergleich „gestern um diese Zeit“.
- Kleine Fassung für „Für dich“ (nur die Linie mit Zahlen).

## 8. Die fünf Fragen, je Person, mit Zahl der Klicks

Gezählt im Prototyp (Beispieldaten), Computer. Am Handy gilt dasselbe; statt der rechten Spalte scrollt man unter das Diagramm.

| Frage | Lino | Klicks | Vaty | Klicks |
|---|---|---|---|---|
| Was läuft gerade? | Kachel „Läuft 7“; drehende Kreispfeile an Platz 1, 2, 4 mit Projekt, Titel und Satz; Test, Abnahme, Einbau mit Zahl | **0** (Liste aller: 1) | Kachel „Läuft 2“; Kasten „Vereinsseite · Fotos vom Herbstfest einbauen“ mit Satz und Punkten | **0** |
| Wo steht meine Sache X? | Steht sie auf einem Platz oder vorn in Bereit: direkt lesbar. Sonst Namen in „Karte suchen“ tippen, der Treffer nennt die Station | **0** (sichtbar) oder **Tippen, 0** ; mit Weg auf der Linie: 2 | Bei zwei Projekten ist alles im Diagramm oder eine Station tiefer | **0** bis **1** |
| Was hängt und warum? | Kachel „Hängt 5 · an 3 Stationen: In Arbeit, Version, Im Einsatz“; diese drei Stationen und Platz 5 gelb mit Dauer; am Handy Zeile „Hängt an“ unter den Zahlen. Grund je Eintrag: Kachel „Hängt“ | **0** für was und wo, **1** für warum | Kachel „Hängt 1“, Station „Wird geprüft“ gelb. Grund und „du musst nichts tun“: Kachel „Hängt“ | **0** / **1** |
| Muss ich etwas tun? | Kachel „Wartet auf dich 4“; rechts die vier Einträge mit Frage oder Grund | **0** (zum Beantworten: 2) | Kachel „Wartet auf dich 2“; rechts beide Einträge mit der Frage | **0** |
| Was ist seit gestern passiert? | Kachel „Neu 14“, blaue Punkte im Diagramm, Liste rechts mit Uhrzeit (unter „Wartet auf dich“, bei vier Einträgen dort erst nach Rollen in der Spalte) | **0** (ganze Liste groß: 1; als Film: 1) | Kachel „Neu 5“, Liste rechts | **0** |

Stufen: Station oder Platz = 1 Klick, einzelne Arbeit = 2 Klicks (aus den Listen rechts: 1).

## 9. Verhältnis zur Plätze-Ansicht (Annahme A)

| Wandert in die Pipeline | Bleibt bei „Plätze“ |
|---|---|
| Aufträge der belegten Plätze (Karte, was er tut, Frist, Verlauf) | Kontingent-Ampel, „frei für das Brain“, nächster Reset |
| Warteschlange: wartet auf Platz, wartet auf dich, Test läuft | Plätze als kurze Zeilen: Platz, Konto, Projekt, Zustand |
| „Fertig, Prüfung durch das Brain“ | gesperrte Plätze mit Grund, Codex |
| Kopfzahlen arbeitet / wartet / hängt und Filter „Wartet auf mich“ | Sofort-Platz |
| Knöpfe „Sofort starten“ und „Nach vorn“ (an der Station Bereit) | Sichtbarkeit der Plätze für Teams |
| Deine Aufträge ans Brain (über dem Diagramm, nur wenn es welche gibt) | Hinweis „Platz frei trotz bereiter Arbeit“ |

- Jede Sache steht an genau einem Ort; beide Seiten verlinken einander („Plätze ↗“ oben rechts, nur für Lino).
- Das löst beim Bau die Entscheidung vom 4.12. („Plätze-Seite als Lagebild“) ab, in einem Schritt, ohne Doppel. Bis dahin gilt sie unverändert.
- In der Apple-App gibt es die Plätze-Ansicht noch nicht; die Pipeline kommt dort nach der PWA.

## 10. Daten, Zustände, Barrierefreiheit

**Todolino hat schon:** Board mit Karten, Fragen, Reviews, Anhängen und Kriterien; die Plätze-Meldung `report_seats` (je Platz Projekt, Karte, Urteil, Satz, Frist, letzte Schritte; Warteschlange mit „wartet auf Platz“, „wartet auf Person“, „Test läuft“, „fertig, in Prüfung“ samt Prüfer).

**Der Orchestrator muss zusätzlich melden** (additiv in derselben Meldung, `contracts/seats.yaml`; keine zweite Meldung, der Server rechnet nichts nach):

1. Je fertig gemeldetem Auftrag die genaue Station: Test (läuft, rot, grün), Abnahme (Runde, Urteil, Grund), wartet auf Einbau, eingebaut; je Wechsel die Uhrzeit.
2. Je Projekt: letzte veröffentlichte Version, offener Entwurf seit wann, eingebaute Karten seit der letzten Version.
3. Je Projekt und Ziel: welche Version bei dir läuft, seit wann, wer den nächsten Schritt hat.
4. Je Eintrag und Station: hängt oder Stau ja/nein, seit wann, Grund in einem Satz.
5. Sessions haken die Punkte der Karte beim Arbeiten ab.

**Zustände:**

- **Leer:** „Gerade ist nichts unterwegs.“ Leere Stationen zeigen „leer“; Vaty sieht zusätzlich, was zuletzt angekommen ist.
- **Laden:** Platzhalter in Größe der Stationen, nichts springt.
- **Veraltet** (über 15 Minuten): „Letzter Stand 09:00“, Zahlen bleiben, Bewegung steht.
- **Fehler:** was passiert ist, letzter Stand bleibt, Knopf „Erneut versuchen“.
- **Ohne Meldung für die rechte Hälfte:** Stationen stehen grau mit „Noch keine Meldung“, nicht mit 0.
- **Mitglied (Vaty):** nur freigegebene Projekte, keine Plätze, Konten, Knöpfe.

Im Prototyp sind Normalzustand, viele Plätze (14), wenig Betrieb (Vaty), Filter auf ein Projekt und leere Stationen bedienbar. Laden, veraltet und Fehler sind hier beschrieben, nicht gebaut.

**Barrierefreiheit:** Jede Station, jeder Platz und jede Zeile ist ein Knopf mit Namen (Station, Zahl, Stau, „wartet auf dich“), per Tab erreichbar, Escape führt eine Stufe zurück. Zustand nie nur über Farbe: Stau hat Warnsymbol und Wort, „wartet auf dich“ hat Person-Symbol und Wort, der Rückweg ist gestrichelt und beschriftet. Tippziele am Handy mindestens 44 px, kein seitliches Scrollen bei 390 px.

## 11. Annahmen statt Fragen

Frage 2 der ersten Fassung (Aufbau) hat Lino entschieden: Richtung A. Die übrigen vier sind mit der Empfehlung eingebaut und änderbar:

| Annahme | Stattdessen möglich |
|---|---|
| **Plätze:** Alle Aufträge wandern in die Pipeline. „Plätze“ bleibt als kleine Seite für Plätze, Konten, Kontingent und Sofort-Platz | Plätze-Seite ganz auflösen (Kontingent als Kopfzeile der Pipeline) oder beide Seiten voll behalten |
| **Ende der Strecke:** „Im Einsatz“, also erst wenn die Version bei dir läuft | bei „Version“ oder beim „Einbau“ enden |
| **Ort in der App:** eigene Seite unter „Für dich“, dazu dort eine Zeile „2 Staus in der Pipeline“, sobald es einen gibt | ohne Hinweiszeile oder als eigener Hauptbereich |
| **Auslösen:** zuerst nur ansehen und zur Karte, Frage oder zum Review springen; „Sofort starten“ und „Nach vorn“ ziehen von Plätze mit um | zusätzliche Knöpfe an Staus („Version jetzt veröffentlichen“) oder reine Anzeige |

## 12. Abnahme f-36cdba03: Befund → Beleg

| # | Befund (kurz) | Behoben oder begründet | Beleg |
|---|---|---|---|
| 1 | Inspirationsbild nicht aufgegriffen | Richtung A baut auf dem Bild auf: benannte Karten im Fluss, Verzweigung auf Plätze, Tor mit Person, Rückweg. Kapitel 2 nennt, was übernommen ist und was nicht | Kapitel 2; Prototyp; `bilder/lino-uebersicht-desktop-dunkel.png` |
| 2 | Skizzen widersprechen den Stau-Regeln | Eine Regel (Kapitel 3). Der Prototyp leitet Farbe, Stationszahl und Kopfzahl aus denselben Einträgen ab; ein hängender Eintrag macht seine Station immer gelb. In der Fassung 3df0a30b stimmte das für „In Arbeit“ nicht (Abnahme f-1232c185 Befund 1); jetzt wird auch „In Arbeit“ gelb | Kapitel 3; `pruefung.mjs` Abschnitt 1 (gelbe Stationen = Zahl in der Kachel); `bilder/lino-uebersicht-desktop-hell.png`, `bilder/lino-14-plaetze-desktop-hell.png` |
| 3 | „bei dir: noch nie“ falsch | Entfällt. Alle Inhalte sind Beispiele und oben so gekennzeichnet; für Todolino steht eine laufende TestFlight-Version. Regel: ohne Meldung „Noch keine Meldung“, nie eine geratene Angabe | Kapitel 5 und 10; Prototyp, Station „Im Einsatz“ |
| 4 | Kopfzeile zählt einmal Stationen, einmal Projekte | Eine Zählweise: Einträge, jeder einmal. „Hängt 5 · an 3 Stationen: In Arbeit, Version, Im Einsatz“ | Kapitel 3; Kacheln im Prototyp |
| 5 | Wartende fehlen in der Summe | „unterwegs = laufen + warten + hängen“ steht als Rechnung in der ersten Kachel, „warten“ aufgeschlüsselt nach „auf dich“ und „auf anderes“ | Prototyp; `pruefung.mjs` |
| 6 | „Wartet auf dich“ geht unter | Eigene Kachel, Knopf, Liste rechts ohne Klick, blaue Marke an jeder betroffenen Station; zählt Fragen, Reviews und Updates | Kapitel 3 und 8; `pruefung.mjs` vergleicht die vier Stellen |
| 7 | „Hängt“ und „Stau“ nicht abgegrenzt | Definiert: hängt = Eintrag, Stau = Station | Kapitel 3 |
| 8 | Bildnummern ohne Gegenstück, „Hier prüfen“ fehlt | Neue Bilder ohne Nummern-Legende; im PDF hat jedes Bild die Zeile „Hier prüfen: …“. Für die Bilder an der Karte steht die Prüfzeile im Bildtitel (Inventar) und in der Tabelle unten | PDF; Abschnitt „Bilder“ unten |
| 9 | „Abstellgleis“ und „Nebengleis“ | Ein Wort: „Wartet“ | Prototyp, Kapitel 3 |
| 10 | „Alle Skizzen auch dunkel“ stimmte nicht | Alle vier Übersichten (Lino, Vaty, Computer, Handy) gibt es hell und dunkel; der Prototyp schaltet jede Ansicht um | `bilder/*-hell.png`, `*-dunkel.png` |
| 11 | Fußnote ordnet die Test-Zahl nicht zu | Alle Zahlen sind Beispiele, einheitlich gekennzeichnet („Prototyp · alle Inhalte sind Beispiele“) | Prototyp, PDF Seite 1 |
| 12 | Punkt orange statt rot, Marke gelb neben rot | Eine Warnfarbe für alles, was hängt | Kapitel 3; Prototyp |

Die alten Skizzen (Varianten B und C, Plätze danach, Zustände) und ihr Skript sind entfernt; sie stehen im Commit 121cb74f.

### Abnahme f-1232c185 (12.12., „Needs changes“): Befund → Beleg

| # | Befund (kurz) | Behoben oder begründet | Beleg |
|---|---|---|---|
| 1 | „Hängt 5 · an 3 Stationen“, gelb nur 2; „In Arbeit“ nie mit Stau-Hinweis | Der Kopf „In Arbeit“ wird gelb und nennt Zahl und Dauer, sobald ein Platz hängt (auch bei 14 Plätzen: „2 hängen“). Die Kachel nennt die Stationen beim Namen | `prototyp/index.html` (`renderStage`, `renderHead`); `pruefung.mjs`: „Kachel Hängt nennt n Stationen, gelb sind ebenso viele“ in allen 8 Kombinationen; `bilder/lino-uebersicht-desktop-hell.png` |
| 2 | 13 von 22 Bildern ohne Prüfzeile; Thema bei Stau und reduzierter Bewegung nicht markiert | Jedes Bild hat eine Prüfzeile (Tabelle unten, gleichlautend als Bildtitel im Inventar für die Karte). In den zwei Bildern ist das Thema mit einem gestrichelten Rahmen und „Hier prüfen“ markiert (nur im Bild, nicht im Prototyp) | Abschnitt „Bilder“; `bilder/bewegung-stau-desktop-hell.png`, `bilder/bewegung-reduziert-desktop-hell.png`; `berichte/pipeline-endfassung/inventar.md` |
| 3 | „4 warten“ und „4 Wartet auf dich“ meinen Verschiedenes | Beide Kacheln schlüsseln auf: „4 warten (3 auf dich, 1 auf anderes) + 5 hängen (1 auf dich)“ und „Wartet auf dich 4 · 3 warten + 1 hängt“ | Kapitel 3; `pruefung.mjs`: „warten ist aufgeschlüsselt …“ |
| 4 | Titel und Satz an den Plätzen bei 1280 px abgeschnitten | Titel und Satz brechen um, nichts wird gekürzt (auch am Handy keine Kürzung auf zwei Zeilen mehr) | `pruefung.mjs`: „Titel und Satz an den Plätzen nicht abgeschnitten“; `bilder/lino-uebersicht-desktop-hell.png` |
| 5 | Handy: „Wo hängt es“ 1,7 Bildschirme unter den Kacheln | Zeile „Hängt an: In Arbeit · 1, Version · 3, Im Einsatz · 1“ direkt unter den Zahlen, auf dem ersten Bildschirm; Tippen rollt zur Station. Bereit zeigt am Handy zwei statt drei Karten. **Begründet bleibt:** Die ganze Strecke passt weiter nicht auf einen Bildschirm wie in Astras Bild, weil Titel und Satz je Platz dazugekommen sind (Hauptziel „mehr Überblick“) | `pruefung.mjs`: „Zeile Hängt an … auf dem ersten Bildschirm“ (unter 844 px, Tippziel 44 px); `bilder/lino-uebersicht-handy-hell.png` |
| 6 | PDF nennt die Zustände Laden, Fehler, veraltet, beschreibt sie aber nicht | PDF Seite 6 hat die Tabelle „Zustände“ (leer, Laden, veraltet, Fehler, ohne Meldung) | PDF Seite 6 |
| 7 | Stufe 2 Platz: zwei Zeitangaben in einer Zeile | „hängt seit 52 min · Platz belegt seit 20 Std.“ | Prototyp, Klick auf Platz 5 |
| 8 | Schranke fehlt in der Legende | Legende: „❘❘ Tor: öffnet sich mit der Freigabe“ | `bilder/lino-uebersicht-desktop-hell.png` |
| 9 | Vorführung „Stau · 5 warten“ ohne hängenden Eintrag | Bleibt, begründet: Das ist der zweite Fall der Regel (der Orchestrator meldet den Stau für die Station) | Kapitel 3 |
| 10, 11 | Vorführleiste verdeckt unten, Umschalter unter 44 px | Bleibt, begründet: Die Leiste ist Werkzeug der Vorschau, gehört nicht zur App und ist einklappbar | – |
| 12 | PDF-Bewegungstabelle ohne Auslöser und „reduziert“ | Bleibt, begründet: Die volle Tabelle steht in Kapitel 6; im PDF kostet sie die Seite, die jetzt die Zustände braucht | Kapitel 6 |

### Bilder: was je Bild zu prüfen ist

| Bild (`design/pipeline-ablaufdiagramm/bilder/`) | Zeigt | Hier prüfen |
|---|---|---|
| `lino-uebersicht-desktop-dunkel.png` | Übersicht Lino, Computer, dunkel | Siehst du ohne Klick, was läuft, was hängt (drei gelbe Stationen, auch „In Arbeit“) und was auf dich wartet? |
| `lino-uebersicht-desktop-hell.png` | Übersicht Lino, Computer, hell | Nennt die Kachel „Hängt“ dieselben drei Stationen, die gelb sind? Sind Titel und Satz an jedem Platz ganz lesbar? |
| `lino-diagramm-handy-hell.png` | Diagramm Lino, Handy 390 px, hell | Läuft die Linie ohne Lücke von Bereit in die Plätze, und sind die Texte an den Plätzen lesbar? |
| `lino-diagramm-handy-dunkel.png` | Diagramm Lino, Handy 390 px, dunkel | Sind Gelb (Stau) und Blau (wartet auf dich) auch dunkel klar zu unterscheiden? |
| `lino-uebersicht-handy-hell.png` | Ganze Seite Lino, Handy, hell | Steht direkt unter den Zahlen die Zeile „Hängt an“ mit allen drei Stationen? |
| `vaty-uebersicht-desktop-hell.png` | Übersicht Vaty (wenig Betrieb), Computer, hell | Versteht Vaty jedes Wort, und ist die Seite mit zwei Projekten trotzdem nützlich? |
| `vaty-uebersicht-desktop-dunkel.png` | Übersicht Vaty, Computer, dunkel | Ist „Wird geprüft“ als einzige Station gelb, passend zu „Hängt 1 · an 1 Station“? |
| `vaty-diagramm-handy-hell.png` | Diagramm Vaty, Handy, hell | Kommt die Strecke ohne Platznummern und Technikwörter aus? |
| `vaty-diagramm-handy-dunkel.png` | Diagramm Vaty, Handy, dunkel | Ist der eine hängende Eintrag dunkel genauso gut zu finden wie hell? |
| `lino-stufe2-desktop-hell.png` | Stufe 2: Station Version geöffnet | Steht rechts je Version, seit wann sie hängt, warum und wer dran ist? |
| `lino-stufe3-desktop-hell.png` | Stufe 3: einzelne Arbeit mit Herkunft jeder Angabe | Reichen dir diese Angaben zu einer Arbeit? Die Marken zeigen, woher jede kommt. |
| `vaty-stufe3-handy-hell.png` | Stufe 3 in Vatys Sicht, Handy | Ist klar, was Vaty tun soll (ein Knopf „Ansehen und freigeben“)? |
| `lino-verfolgen-desktop-hell.png` | Karte verfolgen | Hilft die dicke Linie mit Uhrzeiten bei „Wo steht meine Sache?“ |
| `lino-14-plaetze-desktop-hell.png` | Viele Plätze (14), Computer | Bleiben die Plätze mit Problem groß, ist „In Arbeit“ gelb mit „Stau · 2 hängen“, und ist jeder kleine Platz erkennbar? |
| `lino-14-plaetze-handy-hell.png` | Viele Plätze (14), Handy | Passen 14 Plätze in einen Rahmen mit einer Linie hinein und hinaus, ohne seitliches Scrollen? |
| `bewegung-wechsel-desktop-hell.png` | Bewegung: Karte wandert | Ist am wandernden Schild lesbar, welche Arbeit gerade weitergeht? |
| `bewegung-tor-desktop-dunkel.png` | Bewegung: Tor öffnet sich, dunkel | Erkennt man das grüne, offene Tor als „freigegeben“? |
| `bewegung-zurueck-desktop-hell.png` | Bewegung: abgelehnt, Rückweg | Ist klar, dass die Karte auf der gestrichelten Linie zurück nach Bereit läuft? |
| `bewegung-zurueck-handy-dunkel.png` | Bewegung: Rückweg am Handy, dunkel | Ist der Rückweg am rechten Rand am Handy zu sehen und beschriftet? |
| `bewegung-stau-desktop-hell.png` | Bewegung: Stau an der Abnahme (im Bild markiert) | Am markierten Kasten: Wächst der Stapel, wird die Station gelb und nennt sie Zahl und Dauer? |
| `bewegung-paket-desktop-dunkel.png` | Bewegung: Version als Paket, dunkel | Erkennt man, dass mehrere Karten zusammen als eine Version in den Einsatz gehen? |
| `bewegung-live-desktop-hell.png` | Erfolgsfall: Version läuft bei dir | Ist bei „Im Einsatz“ eindeutig zu lesen, welche Version jetzt bei dir läuft? |
| `bewegung-reduziert-desktop-hell.png` | Reduzierte Bewegung: Rahmen statt Flug (im Bild markiert) | Am markierten Kasten: Reicht der kurze Rahmen am Ziel als Ersatz für die Bewegung? |


## 13. Baustufen (unverändert, jede für sich nutzbar)

1. Pipeline-Seite mit der linken Hälfte aus vorhandenen Daten (PWA), mit „Karte wandert“, „Platz lebt“ und „Neu seit deinem Besuch“. Im selben Schritt gibt die Plätze-Seite die gewanderten Teile ab.
2. Rechte Hälfte: Der Orchestrator meldet Station, Version, Einsatz und Stau. Tor, Rückweg, Paket und „Läuft bei dir“ werden echt.
3. Zeitraffer und „Karte verfolgen“ (brauchen die Stationswechsel mit Uhrzeit), Vatys Sicht für Mitglieder, danach die Apple-App.

## 14. Selbstabnahme (Soll/Ist) und Prüfung

Prüfung: `~/Development/orchestrator/tools/sparsam node design/pipeline-ablaufdiagramm/pruefung.mjs` bedient den Prototyp in Chromium. Erster Lauf 237 grün, 2 rot (am Handy ragte eine wandernde Karte über den rechten Rand), nach der Korrektur 265 grün, 0 rot. Nach der Abnahme f-1232c185: 299 grün, 0 rot, mit neuen Prüfungen für die Stau-Regel, die Aufschlüsselung von „warten“, ungekürzte Texte an den Plätzen und die Handy-Zeile „Hängt an“. Diese Prüfungen entstanden zusammen mit der Korrektur; den roten Zustand belegt der Abnahmebericht, nicht ein eigener roter Lauf. Geprüft werden beide Sichten, hell und dunkel, 1280 und 390 px, 3/5/14 Plätze, alle Stationen und Plätze per Klick, die drei Stufen, Filter, Suche, Zeitraffer, Pause, Hintergrund-Tab, reduzierte Bewegung und die ganze Vorführung. Alle Bilder in `bilder/` und alle sechs PDF-Seiten wurden angesehen, dazu Einzelbilder aus beiden GIFs.

| Soll (Auftrag, Linos Wortlaut) | Ist |
|---|---|
| „mehr und detaillierteren Überblick“ für Lino und Vaty | Fünf Zahlen, Diagramm mit Titel und Satz je Platz, Listen „Wartet auf dich“ und „Neu“ ohne Klick; drei Stufen (Kapitel 5) |
| Zwei Sichten, umschaltbar; Vaty ohne Technik, auch mit wenig Betrieb nützlich | Schalter „Sicht“; das Prüfskript sucht in Vatys Sicht nach Platz, Konto, Kontingent, Brain, Session, Prüfer (kein Treffer) |
| Ohne Klick: was läuft, wo, was hängt, was wartet auf mich, was ist neu; nach Projekt filterbar | Kapitel 8; Projekt-Knöpfe neben dem Titel |
| Unterste Stufe mit allen genannten Angaben, keine geratene Fertigstellung | Kapitel 5; „Frist“ nur als gesetzte Frist |
| Je Angabe: hat Todolino sie, oder wer meldet sie | Tabelle Kapitel 5, im Prototyp per Haken einblendbar |
| Bewegung dient dem Überblick | Kapitel 6; nichts bewegt sich ohne Auslöser |
| Fünf Fragen je Person mit Klickzahl | Kapitel 8 |
| Eine HTML-Datei, offline, hell und dunkel, Computer und 390 px | `prototyp/index.html`, keine externen Dateien |
| Aufbau wie Richtung A mit den sechs Korrekturen | Kapitel 3 |
| Jede Station und jeder Platz anklickbar mit Grund, seit wann, wer dran ist | geprüft für alle Stationen und Plätze |
| Beispiele gekennzeichnet, keine Kundennamen, keine Personen außer Lino | Marke „Prototyp · alle Inhalte sind Beispiele“; Projekte Todolino, thermoctl, Turaco, Wetter, Vereinsseite, Rezeptsammlung |
| Acht genannte Bewegungen, Vorführung mit Pause und einzeln auslösbar | neun Schritte in der Leiste „Vorführung“ |
| Zwei bis drei eigene Funktionen gebaut, Rest genannt | Kapitel 7 |
| Grenzen: kein Dauergeflacker, reduzierte Bewegung, viele Plätze, Hintergrund-Tab, mehrere Ereignisse, Nachholen | Kapitel 6; Pause, Hintergrund-Tab und reduzierte Bewegung sind im Prüfskript |
| Tabelle je Bewegung | Kapitel 6 |
| PDF höchstens 6 Seiten, einfache Sprache; zwei GIFs | 6 Seiten; `vorfuehrung-desktop.gif`, `vorfuehrung-handy.gif` |
| Vier Fragen als Annahmen, keine neuen Fragen | Kapitel 11 |
| Befunde der Abnahme | Kapitel 12 |

Bekannte Grenzen des Prototyps:

- Die Zustände Laden, Fehler und „Meldung veraltet“ sowie die Plätze-Seite sind beschrieben, nicht gebaut.
- Die Regeln „höchstens drei zugleich“ und „nachholen ab fünf Änderungen“ sind als Vorführschritt gezeigt, nicht als allgemeine Warteschlange programmiert.
- Am Handy kann eine wandernde Karte kurz über dem Rand einer Station liegen; sie blendet an Start und Ziel aus.
- Schrift: Systemschrift statt Inter (keine eingebettete Schriftdatei, damit die Datei klein und offline bleibt).
- Geprüft in Chromium. Safari und Firefox wurden nicht bedient.
- Mit Tastatur bedienbar (Tab, Enter, Escape); ein Screenreader wurde nicht getestet.

## 15. Dateien

| Datei | Inhalt |
|---|---|
| `design/pipeline-ablaufdiagramm/prototyp/index.html` | Prototyp. Parameter für Aufnahmen: `?view=lino|vaty&theme=light|dark&motion=reduced&seats=3|5|14&demo=1` |
| `design/pipeline-ablaufdiagramm/pruefung.mjs` | Prüfung im Browser; mit `bilder` schreibt es die Bilder, mit `gif` die Einzelbilder der Vorführung |
| `design/pipeline-ablaufdiagramm/bilder/` | Übersichten (Lino, Vaty, Computer, Handy, hell, dunkel), Stufen, 14 Plätze, Bewegungen |
| `design/pipeline-ablaufdiagramm/vorfuehrung-desktop.gif`, `vorfuehrung-handy.gif` | Vorführung, 15 Bilder je Sekunde, etwa 39 Sekunden |
| `design/pipeline-ablaufdiagramm/konzept.typ`, `konzept-pipeline-ablaufdiagramm.pdf` | Kurzfassung für Lino, 6 Seiten |
