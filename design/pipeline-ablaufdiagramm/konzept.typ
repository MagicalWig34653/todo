// PDF für Lino: typst compile design/pipeline-ablaufdiagramm/konzept.typ design/pipeline-ablaufdiagramm/konzept-pipeline-ablaufdiagramm.pdf
// Kurzfassung von docs/konzepte/pipeline-ablaufdiagramm.md (dort ausführlich: alle Tabellen, Befund → Beleg, Selbstabnahme).
#set document(title: "Pipeline als Ablaufdiagramm – Endfassung", author: "Todolino")
#set page(paper: "a4", margin: (x: 1.6cm, top: 1.4cm, bottom: 1.6cm), footer: context [
  #set text(size: 8pt, fill: luma(110))
  Pipeline als Ablaufdiagramm · Karte A7E53D50 · 12.12.2026 · Konzept und Prototyp, nichts ist in der App gebaut #h(1fr) Seite #counter(page).display() von #counter(page).final().first()
])
#set text(font: ("Helvetica Neue", "Helvetica", "Arial"), size: 10pt, lang: "de")
#set par(leading: 0.6em, spacing: 0.85em)
#show heading.where(level: 1): it => block(below: 0.6em, text(size: 19pt, weight: 700, it.body))
#show heading.where(level: 2): it => block(above: 0.9em, below: 0.55em, text(size: 13pt, weight: 700, it.body))
#set list(indent: 0.2em, body-indent: 0.5em, spacing: 0.58em)
#set table(stroke: 0.5pt + luma(200), inset: (x: 5pt, y: 4pt))
#show table.cell.where(y: 0): set text(weight: 700)
#show table: set text(size: 8.8pt)
#show figure.caption: set text(size: 8.6pt, fill: luma(70))
#let b = "bilder/"
#let bild(datei, breite: 100%, hoehe: auto, text_: none) = figure(
  box(stroke: 0.6pt + luma(190), radius: 4pt, clip: true, height: hoehe, align(top, image(b + datei, width: breite))),
  caption: text_, supplement: none, numbering: none, gap: 4pt,
)
#let pruef(t) = [*Hier prüfen:* #t]

= Pipeline als Ablaufdiagramm

#text(fill: luma(90))[Für Lino · Endfassung zu Richtung A · Stand 12.12.2026 · *Konzept und Prototyp, in der App ist nichts gebaut*]

#block(fill: luma(244), radius: 4pt, inset: 8pt)[
  #set text(size: 9.4pt)
  Deine Worte: „Das gefällt mir schon mal ganz gut. Die Handyvariante sieht auch gut aus. Da müssten nur noch so special Features für die Ansicht an sich rein (Animationen, Bewegung etc.)“ und „Das große Hauptproblem was diese Ansicht lösen soll, ist ja dass ich (und Vaty) mehr und detaillierteren Überblick haben möchten.“
]

== Das Wichtigste

- *Zum Ausprobieren:* `index.html` doppelklicken. Läuft ohne Internet, hell und dunkel, am Computer und am Handy. Die zwei GIFs zeigen die Vorführung ohne Klicken.
- *Mehr Überblick ohne Klick:* fünf Zahlen oben, je Platz Projekt, Titel und der Satz „was passiert gerade“, gelbe Stationen mit Dauer, blaue Punkte für alles Neue, rechts die Liste „Wartet auf dich“.
- *Mehr Detail in drei Stufen:* Übersicht, dann Station oder Platz, dann die einzelne Arbeit.
- *Zwei Sichten:* deine mit allem, und Vatys mit nur ihren Projekten in Alltagssprache.
- *Bewegung:* Jede Bewegung bedeutet etwas. Nach dem Öffnen bewegt sich nichts von allein, nur der Kreispfeil an Plätzen, die arbeiten.
- Alle Inhalte in den Bildern sind *Beispiele*.

#bild("lino-uebersicht-desktop-dunkel.png", text_: pruef[Siehst du auf einen Blick, was läuft (Kreispfeile), was hängt (gelb) und was auf dich wartet (blau)? Deine Sicht, Computer, dunkel.])

#pagebreak()
== Zwei Sichten: du und Vaty

#grid(columns: (1.62fr, 1fr), gutter: 10pt,
  [
    #bild("vaty-uebersicht-desktop-hell.png", text_: pruef[Vatys Sicht am Computer. Versteht sie jedes Wort? Ist es mit zwei Projekten trotzdem nützlich?])
    #table(columns: (auto, 1fr, 1fr),
      [], [Du], [Vaty],
      [Projekte], [alle], [nur freigegebene],
      [Stationen], [Bereit, In Arbeit, Wartet, Test, Abnahme, Einbau, Version, Im Einsatz], [Als Nächstes, Wird gemacht, Wartet auf Antwort, Wird geprüft, Dein Blick, Fertig gesammelt, Bei dir angekommen],
      [Plätze], [Kreispfeil mit Platznummer], [keine Nummern, keine Plätze],
      [Wer ist dran], [Brain, Session, Prüfer, du], [Todolino, du, Lino],
      [Nie zu sehen], [–], [Konten, Kontingent, Plätze-Seite, Technikwörter],
    )
    Oben im Prototyp schaltest du zwischen beiden Sichten um. „Vaty“ ist nur der Name der Sicht, die Inhalte dort sind erfundene Beispiele.
  ],
  bild("lino-diagramm-handy-hell.png", text_: pruef[Deine Sicht am Handy (nur das Diagramm). Die Linie läuft ohne Lücke von Bereit in die Plätze.]),
)

*Geändert gegenüber den Bildern, die du gewählt hast:*
- Statt Ring mit Füllung ein *Kreispfeil mit Platznummer*. Er sagt nur „hier wird gearbeitet“. Der Fortschritt steht daneben als Punkte („3 von 5“).
- *Mehr als drei Plätze:* bis 6 als Zeilen. Darüber bleiben Plätze mit Problem groß, alle anderen werden kleine Kreispfeile mit Nummer und Projekt. Jeder Platz bleibt anklickbar (im Prototyp: 3, 5 oder 14 Plätze).
- Todolinos eigene Farben. Überall „Projekt · Titel“. „Wartet auf mich“ zählt alles: Fragen, Reviews, Updates.

#pagebreak()
== Drei Stufen: vom Überblick zur einzelnen Arbeit

#bild("lino-stufe3-desktop-hell.png", text_: pruef[Rechts die einzelne Arbeit (Stufe 3). Reichen dir diese Angaben? Die kleinen Marken zeigen, woher jede Angabe kommt.])

#table(columns: (auto, 1fr, 1.5fr),
  [Angabe], [Hat Todolino sie schon?], [Was noch fehlt],
  [Worum es geht], [ja], [–],
  [Was gerade passiert], [ja, für Plätze], [Für Test, Abnahme und Einbau muss der Orchestrator die genaue Station melden],
  [Schon fertig, Als Nächstes], [teilweise], [Die Punkte stehen an der Karte. Die Session muss sie beim Arbeiten abhaken],
  [Wer ist dran, seit wann], [ja, bis zur Abnahme], [Für Version und Einsatz: Orchestrator],
  [Bisheriger Weg mit Uhrzeiten], [teilweise], [Jeder Stationswechsel mit Uhrzeit: Orchestrator],
  [Bilder oder Ergebnis], [ja], [–],
  [In welcher Version es bei dir ankommt], [nein], [Version je Projekt und was bei dir läuft: Orchestrator],
  [Frist], [ja], [–],
  [Voraussichtlich fertig], [nein], [*Wird nicht gezeigt.* Dafür gibt es keine echten Daten, und geraten wird nicht],
)

- Station oder Platz: 1 Klick. Einzelne Arbeit: 2 Klicks, aus den Listen rechts 1 Klick.
- Am Handy öffnen die Details bildschirmfüllend. „Schließen“ führt zurück.
- *Ein Wort je Sache:* „hängt“ = eine einzelne Arbeit kommt nicht weiter. „Stau“ = an einer Station hängt etwas; sie wird gelb und nennt Zahl und Dauer, auch „In Arbeit“, wenn ein Platz hängt. Die Kachel „Hängt“ nennt die Stationen beim Namen.
- Oben gilt: unterwegs = laufen + warten + hängen. „warten“ ist aufgeschlüsselt („3 auf dich, 1 auf anderes“), damit es nicht mit „Wartet auf dich“ verwechselt wird.

#pagebreak()
== Bewegung: was sich bewegt und was es bedeutet

#grid(columns: (1fr, 1fr), gutter: 8pt,
  bild("bewegung-wechsel-desktop-hell.png", breite: 84%, text_: [*Karte wandert:* Das Schild mit Projekt und Titel läuft die Linie entlang.]),
  bild("bewegung-tor-desktop-dunkel.png", breite: 84%, text_: [*Tor öffnet sich* (grün) bei einer Freigabe, die Karte geht durch.]),
  bild("bewegung-zurueck-desktop-hell.png", breite: 84%, text_: [*Abgelehnt:* Die Karte läuft auf dem gestrichelten Rückweg zurück.]),
  bild("bewegung-paket-desktop-dunkel.png", breite: 84%, text_: [*Version als Paket:* mehrere Karten gehen zusammen in den Einsatz.]),
)
#pruef[Macht jede Bewegung die Ansicht verständlicher? Am besten in der Vorführung des Prototyps oder im GIF ansehen.]

#table(columns: (1fr, 1.4fr, 1.2fr, 0.63fr, 1.35fr, 1.3fr), inset: (x: 4pt, y: 3pt),
  [Bewegung], [Auslöser], [Bedeutung], [Dauer], [Weniger Bewegung], [Daten und Stand],
  [Karte wandert], [Karte wechselt die Station], [Arbeit geht weiter], [0,6–1,5 s], [Direkter Wechsel, Rahmen], [Station je Karte: links teilweise],
  [Platz lebt], [Platz meldet „arbeitet“], [Hier wird gearbeitet], [7 s/Runde], [Pfeil steht, Wort bleibt], [Urteil: vorhanden],
  [Neuer Schritt], [Satz oder erledigte Punkte ändern sich], [Neuer Stand], [0,7 s], [Satz wechselt direkt], [Satz vorhanden, Punkte teils],
  [Unabhängige Plätze], [Jeder Platz meldet selbst], [Plätze warten nicht aufeinander], [Je Platz], [Keine Drehung], [Platzmeldungen: vorhanden],
  [Tor öffnet sich], [Review oder Abnahme bestanden], [Arbeit darf weiter], [0,3 s], [Tor wechselt kurz auf offen], [Review vorhanden, Abnahmeurteil fehlt],
  [Rückweg], [Änderung nötig], [Arbeit kommt zurück], [1,25× Fahrt], [Direkt in Bereit mit Grund], [Review vorhanden, Prüfurteil fehlt],
  [Stau], [Ankünfte, dann Stau-Urteil], [Hier bleibt Arbeit liegen], [Je Ankunft], [Stapel und Farbe sofort], [Urteil heute nur je Platz],
  [Paket], [Version erscheint, Ziel meldet sie], [Karten kommen zusammen an], [0,5 s + Fahrt], [Versionsstand wechselt direkt], [Version samt Karten fehlt],
  [Läuft bei dir], [Ziel meldet neue Version], [Version ist im Einsatz], [1,5 s], [Rahmen und Satz], [Laufende Version fehlt],
)

*Grenzen:* Beim Öffnen fliegt nichts herein. Höchstens drei Karten wandern gleichzeitig. Nach einer Pause zeigen blaue Punkte den neuen Stand. Im Hintergrund steht die Bewegung. Mit „Bewegung reduzieren“ wechseln Aufträge direkt zur Zielstation.

#pagebreak()
== Drei besondere Funktionen

#bild("lino-verfolgen-desktop-hell.png", text_: pruef[„Karte verfolgen“: dicke Linie = schon gegangen, mit Uhrzeit an jeder Station; Punkte = kommt noch. Hilft dir das bei „Wo steht meine Sache?“])

- *Zeitraffer mit Schieberegler:* unter dem Diagramm. Vom letzten Besuch bis jetzt schieben oder abspielen.
- *Karte verfolgen:* siehe Bild. „Weg nachspielen“ lässt die Karte ihren Weg noch einmal gehen.
- *Neu seit deinem Besuch:* blaue Punkte, Zahl oben, Liste rechts.
- Weitere Ideen, nicht gebaut: Engpass-Bild nach Liegezeit, Wochenrückblick, Mitteilung „läuft jetzt bei dir“, kleine Fassung für „Für dich“.

== Fünf Fragen, je Person, mit Zahl der Klicks

#table(columns: (auto, 1.3fr, auto, 1.1fr, auto),
  [Frage], [Du], [Klicks], [Vaty], [Klicks],
  [Was läuft gerade?], [Kachel „Läuft“, drehende Kreispfeile mit Projekt, Titel und Satz], [0], [Kachel „Läuft“, Kasten mit Titel, Satz und Punkten], [0],
  [Wo steht meine Sache?], [Auf einem Platz oder vorn in Bereit direkt lesbar; sonst Namen in „Karte suchen“ tippen], [0, sonst tippen], [Im Diagramm oder eine Station tiefer], [0 bis 1],
  [Was hängt und warum?], [Kachel „Hängt“ nennt die Stationen, sie sind gelb mit Dauer; am Handy Zeile „Hängt an“ unter den Zahlen. Der Grund steht in der Liste hinter der Kachel], [0 / 1], [genauso, mit dem Satz „du musst nichts tun“], [0 / 1],
  [Muss ich etwas tun?], [Kachel „Wartet auf dich“, rechts die Einträge mit der Frage], [0], [genauso], [0],
  [Was ist seit gestern passiert?], [Kachel „Neu“, blaue Punkte, Liste rechts (am Handy unter dem Diagramm)], [0; große Liste 1], [genauso], [0],
)

#pagebreak()
== Was dafür noch gemeldet werden muss

Die linke Hälfte (Bereit bis Abnahme) lässt sich großteils aus dem bauen, was Todolino schon hat. Für den Rest muss der Orchestrator in seiner bestehenden Meldung zusätzlich liefern:

+ je fertig gemeldeter Arbeit die genaue Station (Test, Abnahme, Einbau) mit Uhrzeit des Wechsels und dem Urteil des Prüfers samt Grund,
+ je Projekt die Version (sammelt, Entwurf, veröffentlicht) mit ihren Karten,
+ je Projekt, welche Version bei dir wirklich läuft,
+ je Station, ob dort ein Stau ist, seit wann und warum.

Fehlt eine Angabe, steht dort „Noch keine Meldung“. Es wird nichts geraten.

== Vier Annahmen (jederzeit änderbar)

Den Aufbau hast du gewählt. Die anderen vier Fragen der ersten Fassung sind so eingebaut, wie ich sie empfohlen hatte. Sag Bescheid, wenn du eine anders willst.

#table(columns: (auto, 1.3fr, 1fr),
  [Thema], [Angenommen], [Stattdessen möglich],
  [Plätze-Seite], [Alle Aufträge wandern in die Pipeline. „Plätze“ bleibt klein, nur für Plätze, Konten, Kontingent und Sofort-Platz], [Plätze ganz auflösen oder beide Seiten voll behalten],
  [Ende der Strecke], [„Im Einsatz“: erst wenn die Version bei dir läuft], [bei „Version“ oder „Einbau“ enden],
  [Ort in der App], [Eigene Seite unter „Für dich“, dazu dort eine Hinweiszeile, sobald es einen Stau gibt], [ohne Hinweiszeile oder als eigener Hauptbereich],
  [Auslösen], [Zuerst nur ansehen und zur Karte, Frage oder zum Review springen. „Sofort starten“ und „Nach vorn“ ziehen mit um], [mehr Knöpfe an Staus oder reine Anzeige],
)

== Zustände (beschrieben, im Prototyp nicht gebaut)

#table(columns: (auto, 1fr),
  [Zustand], [Was du siehst],
  [Leer], [„Gerade ist nichts unterwegs.“ Leere Stationen zeigen „leer“. Vaty sieht zusätzlich, was zuletzt angekommen ist. (Im Prototyp über den Projektfilter zu sehen.)],
  [Laden], [Platzhalter in der Größe der Stationen. Nichts springt, wenn die Daten kommen],
  [Meldung veraltet], [Ab 15 Minuten ohne neue Meldung: „Letzter Stand 09:00“ statt „Stand“. Die Zahlen bleiben stehen, nichts bewegt sich],
  [Fehler], [Ein Satz, was passiert ist. Der letzte Stand bleibt sichtbar, dazu der Knopf „Erneut versuchen“],
  [Ohne Meldung für die rechte Hälfte], [Die Stationen stehen grau mit „Noch keine Meldung“, nicht mit 0],
)

== Stand und Grenzen

- Geprüft: Das Prüfskript bedient den Prototyp im Browser, hell und dunkel, am Computer und mit 390 px, in beiden Sichten, mit ganzer Vorführung und mit reduzierter Bewegung.
- Nicht gebaut: die Zustände aus der Tabelle oben und die Plätze-Seite. Am Handy braucht die Strecke gut zwei Bildschirme; wo es hängt, steht deshalb gleich unter den Zahlen.
- Die Schrift im Prototyp ist die Systemschrift; in der App ist es Inter.
- Alle Befunde beider Abnahmen sind behoben oder begründet. Die Tabelle „Befund → Beleg“ steht im ausführlichen Konzept `docs/konzepte/pipeline-ablaufdiagramm.md`.
- Bauen in drei Schritten: erst die linke Hälfte aus vorhandenen Daten, dann die rechte Hälfte mit den neuen Meldungen, dann Zeitraffer, „Karte verfolgen“ und Vatys Sicht.
