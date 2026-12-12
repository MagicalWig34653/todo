// PDF für Lino: typst compile design/pipeline-ablaufdiagramm/konzept.typ design/pipeline-ablaufdiagramm/konzept-pipeline-ablaufdiagramm.pdf
// Inhalt wie docs/konzepte/pipeline-ablaufdiagramm.md (dort ausführlicher: Selbstabnahme, technischer Weg).
#set document(title: "Konzept: Pipeline als Ablaufdiagramm", author: "Todolino")
#set page(paper: "a4", margin: (x: 1.7cm, top: 1.6cm, bottom: 1.7cm), footer: context [
  #set text(size: 8pt, fill: luma(110))
  Konzept Pipeline als Ablaufdiagramm · Karte A7E53D50 · 12.12.2026 · nur Konzept, nichts gebaut #h(1fr) Seite #counter(page).display() von #counter(page).final().first()
])
#set text(font: ("Helvetica Neue", "Helvetica", "Arial"), size: 10.2pt, lang: "de")
#set par(leading: 0.62em, spacing: 0.9em)
#show heading.where(level: 1): it => block(below: 0.7em, text(size: 19pt, weight: 700, it.body))
#show heading.where(level: 2): it => block(above: 1.1em, below: 0.6em, text(size: 13.5pt, weight: 700, it.body))
#show heading.where(level: 3): it => block(above: 0.9em, below: 0.45em, text(size: 10.8pt, weight: 700, it.body))
#set list(indent: 0.2em, body-indent: 0.5em, spacing: 0.62em)
#set table(stroke: 0.5pt + luma(200), inset: (x: 6pt, y: 5pt))
#show table.cell.where(y: 0): set text(weight: 700)

#let rot = rgb("#b42318")
#let orange = rgb("#c2410c")
#let b = "bilder/"
#let bild(datei, breite: 100%, text_: none) = figure(
  box(stroke: 0.6pt + luma(190), radius: 4pt, clip: true, image(b + datei, width: breite)),
  caption: text_, supplement: none, numbering: none, gap: 5pt,
)
#show figure.caption: set text(size: 8.8pt, fill: luma(80))
#let frage(nr, titel, ..opts) = block(breakable: false, above: 0.85em, stroke: (left: 2.5pt + orange), inset: (left: 9pt, y: 2pt))[
  *Frage #nr: #titel*
  #set text(size: 9.7pt)
  #list(spacing: 0.5em, ..opts.pos())
]
#let st(name, zahl, unter, stau: none) = box(width: 100%, height: 2.25cm, stroke: 0.7pt + if stau != none { rot } else { luma(185) }, fill: if stau != none { rgb("#fdecea") } else { white }, radius: 4pt, inset: 5pt)[
  #set par(leading: 0.45em, spacing: 0.4em)
  #text(size: 8.3pt, weight: 700, name) \
  #text(size: 15pt, weight: 700, fill: if stau != none { rot } else { black }, zahl) \
  #text(size: 7pt, fill: luma(90), unter)
  #if stau != none [ \ #text(size: 7.2pt, weight: 700, fill: rot, stau)]
]

= Konzept: Pipeline als Ablaufdiagramm

#text(fill: luma(90))[Für Lino · Karte A7E53D50 · Stand 12.12.2026 · *nur Konzept, nichts ist gebaut*]

#block(fill: luma(244), radius: 4pt, inset: 9pt)[
  #set text(size: 9.6pt)
  Deine Worte (12.12.): „Und ich hatte ja mal eine Idee mit dem Ablaufdiagramm in Todolino. Das soll ja die Pipeline abbilden damit man sieht was gerade in der Pipeline ist und vor allen Wo. […] Das könnte auch die seats ansicht bisschen ablösen.“
]

== 1. Kurzfassung

- Eine neue Seite *„Pipeline“* zeigt den ganzen Weg einer Arbeit als Strecke mit sieben Stationen.
- An jeder Station steht eine Zahl. Wo etwas zu lange liegt, ist die Station *rot* und nennt die Dauer. Ein Klick zeigt, was dort liegt, was der nächste Schritt ist und wer dran ist.
- Links wandern einzelne *Aufträge* (je Karte). Rechts wandern *Versionen* (je Projekt), denn nach dem Einbau werden Karten zu einer Version gebündelt.
- Die Staus von heute liegen fast alle rechts, und genau diese Hälfte zeigt Todolino heute nirgends.
- Die *Plätze-Ansicht* gibt alles ab, was Aufträge betrifft. Sie bleibt als kleine Seite für die Kapazität: Plätze, Konten, Kontingent, Sofort-Platz.
- Die linke Hälfte lässt sich aus Daten bauen, die Todolino schon hat. Für die rechte muss der Orchestrator zusätzlich melden, welche Version fällig ist und welche bei dir läuft.
- Fünf Entscheidungen sind offen (Seite 9).

#v(4pt)
#text(size: 8.3pt, weight: 700, fill: luma(90))[DIE STRECKE MIT DEN ZAHLEN VON HEUTE, 9 UHR]
#v(-3pt)
#grid(columns: (1fr,) * 7, gutter: 5pt,
  st("Bereit", "341", "Karten warten auf einen Platz"),
  st("In Arbeit", "3", "dazu 9, die auf Antwort warten"),
  st("Test", "1", "abgebrochen"),
  st("Abnahme", "12", "11 beim Brain, 1 bei dir"),
  st("Einbau", "2", "geprüft, noch nicht drin"),
  st("Version", "4", "Projekte fällig", stau: "Stau · 7 Tage"),
  st("Im Einsatz", "1", "läuft bei dir veraltet", stau: "Stau · 6 Tage"),
)
#grid(columns: (5fr, 2fr), gutter: 5pt,
  align(center, text(size: 8pt, fill: luma(90))[← Aufträge, je Karte →]),
  align(center, text(size: 8pt, fill: luma(90))[← Versionen, je Projekt →]),
)

== 2. Echte Staus von heute

#table(columns: (2.1cm, 1fr, 2.3cm, 2.4cm),
  [Wo], [Was], [Seit], [Dran],
  [Version], [*Todolino, Turaco, Formular-Backend:* je ein Entwurf der Version 0.1.0, nicht veröffentlicht], [5.12. (7 Tage)], [Brain],
  [Version], [*thermoctl:* 23 Karten und 6 neue Funktionen seit 0.32.0 eingebaut, Version 0.33.0 fällig], [heute gemeldet], [Brain],
  [Im Einsatz], [*thermoctl-Add-on in Home Assistant:* bei dir läuft 0.30.0, veröffentlicht ist 0.32.0 (Karte DCF8D59D)], [6.12. (6 Tage)], [Brain, dann du],
  [Abnahme], [11 fertige Aufträge warten auf die Prüfung, 1 Review liegt bei dir], [–], [Brain, du],
  [In Arbeit], [9 Aufträge warten auf eine Antwort, einer davon auf dich (Kubus, Frist war 9.12.)], [3 Tage], [du],
)
Die ersten drei zeigt Todolino heute nicht. Die Entwürfe standen nur im Status des Orchestrators, das Add-on ist dir in Home Assistant selbst aufgefallen.

#pagebreak()
== 3. Die sieben Stationen

Abgeleitet aus dem echten Ablauf des Orchestrators (Regeln §1, §2, §12 und Brain-Runde).

#table(columns: (2.2cm, 1fr, 2.3cm, 4.6cm),
  [Station], [Was dort passiert], [Wer ist dran], [Stau, wenn …],
  [*Bereit*], [Die Karte ist fertig beschrieben und wartet auf einen freien Platz. Das Brain vergibt nach Vorrang auf einen Platz und ein Konto.], [Brain], [eine Vorrang-Karte länger als 1 Tag wartet oder Plätze frei sind, obwohl Arbeit bereit liegt],
  [*In Arbeit*], [Eine Session arbeitet auf einem Platz. Nebengleis „Wartet auf eine Antwort“: der Auftrag ruht, bis du, ein Test oder ein anderer Auftrag antwortet.], [Session, auf dem Nebengleis oft du], [der Auftrag hängt, die Frist vorbei ist oder er grundlos wartet],
  [*Test*], [Das Brain lässt die Tests unabhängig noch einmal laufen, dazu die automatischen Tests auf GitHub.], [Brain], [der Lauf rot oder abgebrochen ist oder länger als 2 Stunden dauert],
  [*Abnahme*], [Ein unabhängiger Prüfer vergleicht das Ergebnis mit der Karte. Sichtbares geht danach als Review an dich.], [Brain, dann du], [die Prüfung länger als 1 Tag liegt; was bei dir liegt, heißt „Liegt bei dir“],
  [*Einbau*], [Die geprüfte Änderung kommt in den Hauptstand des Projekts. Das entscheiden Brain und Session selbst.], [Brain], [etwas Geprüftes länger als 1 Tag nicht eingebaut ist],
  [*Version*], [Eingebaute Karten werden je Projekt zu einer Version gebündelt (ab 10 Karten oder einer fertigen Funktion). Das Brain veröffentlicht selbst.], [Brain], [eine fällige Version oder ein Entwurf länger als 1 Tag liegt],
  [*Im Einsatz*], [Die Version läuft dort, wo du sie benutzt: Server, TestFlight, Add-on in Home Assistant. Dieser Schritt bleibt bei dir.], [du (Vorarbeit: Brain)], [bei dir länger als 1 Tag eine ältere Version läuft als die veröffentlichte],
)

- *Ideen* stehen bewusst nicht in der Strecke. Eine Idee ist noch kein Auftrag; sie bleibt im Projekt „Linos Ideen“ und betritt die Strecke, sobald ihre Baukarte bereit ist.
- *Vergabe* ist keine eigene Station, sondern der Pfeil von „Bereit“ nach „In Arbeit“. Platz und Konto stehen klein an der Kachel.
- Ob etwas ein Stau ist, *entscheidet der Orchestrator* und meldet es mit Grund. Todolino rechnet nicht selbst nach, wie heute bei den Plätzen. Die Zeiten oben sind Startwerte und lassen sich später ändern.

== 4. Warum zwei Hälften

- Bis zum Einbau ist die Frage: *Wo steht dieser Auftrag?* Das ist eine Karte auf einem Platz.
- Nach dem Einbau ist die Frage: *Wo steht dieses Projekt?* Viele Karten stecken in einer Version, und die läuft bei dir oder eben noch nicht.
- Deshalb zählt die linke Hälfte Aufträge und die rechte Projekte. Jede Projektzeile zeigt eine kleine Strecke: eingebaut → Version → bei dir.

#pagebreak()
== 5. So sieht es aus: Computer

#bild("a-version-1280-hell.png", text_: [Hier prüfen: Sieht man auf einen Blick, wo es staut (rot, mit Dauer), und in der Liste darunter, wer dran ist?])

- Beim Öffnen ist die Station mit dem ältesten Stau ausgewählt.
- Unter „In Arbeit“ hängt das Nebengleis „9 warten auf eine Antwort · davon 1 auf dich“.
- Jede Zeile nennt den nächsten Schritt und wer dran ist: Brain, Session oder du.

#pagebreak()
#bild("a-arbeit-1280-hell.png", breite: 92%, text_: [Hier prüfen: Die Kacheln unter „In Arbeit“ sind die bekannten aus der Plätze-Ansicht. Reicht dir „Platz 1 · Konto 3“ klein an der Kachel?])

- Was bei dir liegt, hat einen Knopf („Review öffnen“, „Frage öffnen“).
- Was hängt, ist rot und nennt den Grund in einem Satz.
- Lange Listen zeigen drei Einträge und „weitere anzeigen“.

#pagebreak()
== 6. So sieht es aus: Handy (390 px)

#grid(columns: (1fr, 1fr, 1fr), gutter: 10pt,
  bild("a-390-hell.png", text_: [Strecke von oben nach unten]),
  bild("a-offen-390-hell.png", text_: [Station „Im Einsatz“ aufgeklappt]),
  bild("a-offen-390-dunkel.png", text_: [Dasselbe im dunklen Modus]),
)

- Dieselbe Strecke wie am Computer, nur von oben nach unten. Antippen klappt eine Station auf.
- Kein seitliches Wischen. Jede Zeile ist groß genug für den Daumen.
- Alle Skizzen gibt es auch dunkel (im Ordner `design/pipeline-ablaufdiagramm/bilder`).

#pagebreak()
== 7. Was aus der Plätze-Ansicht wird

#table(columns: (1fr, 1fr),
  [Wandert in die Pipeline], [Bleibt bei „Plätze“],
  [Auftrags-Kacheln der belegten Plätze (Karte, was er gerade tut, Frist, Verlauf)], [Kontingent-Ampel, „frei für das Brain“, nächster Reset],
  [Warteschlange: wartet auf Platz, wartet auf dich, Test läuft], [Plätze als kurze Zeilen: Platz, Konto, Projekt, Zustand],
  [„Fertig, Prüfung durch das Brain“], [gesperrte Plätze mit Grund, Codex],
  [Zahlen arbeitet / wartet / hängt und Filter „Wartet auf mich“], [Sofort-Platz],
  [Knöpfe „Sofort starten“ und „nach vorn“ (an der Station Bereit)], [Sichtbarkeit der Plätze für Teams],
  [Deine Aufträge ans Brain (über der Strecke, nur wenn es welche gibt)], [Hinweis „Platz frei trotz bereiter Arbeit“],
)

#bild("plaetze-danach-1280-hell.png", breite: 88%, text_: [Hier prüfen: Reicht dir die Plätze-Seite so, wenn die Aufträge selbst in der Pipeline stehen?])

- Die Pipeline beantwortet „was läuft, was hängt, was wartet auf mich“. Die Plätze-Seite beantwortet „wie viel kann gleichzeitig laufen“.
- Jede Sache steht an genau einem Ort. Beide Seiten verlinken einander mit einer Zeile.
- Das ändert die Entscheidung vom 4.12. („Plätze-Seite als Lagebild“). Sie gilt weiter, bis du Frage 1 beantwortet hast. Gebaut wird dann in einem Schritt, damit nichts doppelt steht.
- Vaty und andere Mitglieder sehen wie heute nur Projekte, die sie lesen dürfen, ohne Konto, Kontingent und Knöpfe.
- In der Apple-App gibt es die Plätze-Ansicht noch nicht. Die Pipeline kommt dort nach der Web-App.

#pagebreak()
== 8. Die anderen Varianten

#bild("b-1280-hell.png", breite: 90%, text_: [Variante B: Spalten je Station, wie ein Board. Titel brechen um, am Handy nur mit seitlichem Wischen.])
#bild("c-1280-hell.png", breite: 90%, text_: [Variante C: eine Zeile je Projekt. Gut für „wo steht jedes Projekt“, einzelne Aufträge erst nach einem Klick.])

#table(columns: (3.2cm, 1fr, 1fr, 1fr),
  [], [A · Strecke oben (Empfehlung)], [B · Spalten], [C · Zeile je Projekt],
  [Wo staut es?], [sofort, rote Station], [rote Spalte], [rote Zelle],
  [Einzelne Aufträge], [in der Liste der Station], [ja, aber eng], [erst nach Klick],
  [Handy], [von oben nach unten], [seitlich wischen], [Tabelle zu breit],
  [341 bereite Karten], [Zahl, Liste nach Klick], [sehr lange Spalte], [Zahl je Projekt],
)
Empfehlung: *A*. C kann später ein Umschalter „nach Projekt“ in A werden.

#pagebreak()
== 9. Daten und Baustufen

=== Das hat Todolino schon
#table(columns: (1fr, 1fr),
  [Daten], [Reicht für],
  [Board: Karten mit Zustand, offene Fragen und Reviews an dich], [Bereit; „Liegt bei dir“],
  [Plätze-Meldung des Orchestrators: je Platz Projekt, Karte, Zustand, Frist; Warteschlange (wartet auf Platz, wartet auf dich, Test läuft, fertig und in Prüfung)], [In Arbeit, Nebengleis, Test, Abnahme (grob)],
  [Schritte je Karte (Plan, Freigabe, Entwicklung, Prüfung, Test, Review)], [Detail in der Karte. Die Aufträge des Orchestrators füllen sie heute nicht, deshalb keine Quelle für die Strecke.],
  [Builds und Deploys in Todolino], [„Im Einsatz“, aber nur für Ziele, die in Todolino angelegt sind],
)

=== Das müsste der Orchestrator zusätzlich melden
+ Je fertig gemeldetem Auftrag genauer, wo er steht: Test läuft / rot / grün, Abnahme mit Runde und Urteil, wartet auf Einbau, eingebaut. Heute ist das ein Topf „Prüfung“.
+ Je Projekt: letzte veröffentlichte Version, offener Entwurf seit wann, eingebaute Karten seit der letzten Version. Das weiß er schon, meldet es aber nicht an Todolino.
+ Je Projekt: welche Version bei dir läuft (Add-on, TestFlight, Server) und wer den nächsten Schritt hat.
+ Je Eintrag: Stau ja oder nein, seit wann, Grund in einem Satz.

Dafür wird die bestehende Plätze-Meldung erweitert, keine zweite erfunden. So gibt es weiter eine Meldung und eine Wahrheit.

=== Zustände
#bild("zustaende-1280-hell.png", breite: 100%, text_: [Leer, Laden, veraltete Meldung, Fehler und die Sicht eines Mitglieds])
Solange der Orchestrator die rechte Hälfte noch nicht meldet, stehen „Version“ und „Im Einsatz“ grau mit „Noch keine Meldung“, nicht mit einer 0.

=== Baustufen (jede für sich nutzbar)
+ *Pipeline-Seite mit der linken Hälfte* aus vorhandenen Daten. Im selben Schritt gibt die Plätze-Seite die gewanderten Teile ab.
+ *Rechte Hälfte:* der Orchestrator meldet Version und Einsatz je Projekt, Stau kommt als Urteil mit.
+ *Feinere Stationen* Test / Abnahme / Einbau, Umschalter „nach Projekt“, danach die Apple-App.

#pagebreak()
== 10. Deine Entscheidungen

Die Empfehlung steht jeweils zuerst.

#frage(1, "Wie viel soll die Pipeline von der Plätze-Ansicht übernehmen?",
  [*Empfehlung:* Alle Aufträge wandern in die Pipeline. „Plätze“ bleibt als kleine Seite nur für Plätze, Konten, Kontingent und Sofort-Platz.],
  [Die Plätze-Seite fällt ganz weg. Kontingent und Sofort-Platz stehen als Kopfzeile in der Pipeline.],
  [Beide Seiten bleiben voll, die Pipeline kommt dazu. Nachteil: dieselben Aufträge an zwei Orten.],
)
#frage(2, "Wie soll das Diagramm aufgebaut sein?",
  [*Empfehlung:* Strecke oben mit Zahlen, darunter die Liste der angetippten Station (Variante A). Am Handy von oben nach unten.],
  [Spalten je Station wie ein Board (Variante B).],
  [Eine Zeile je Projekt, Stationen als Spalten (Variante C).],
  [Variante A, später mit Umschalter „nach Projekt“ (C als zweite Sicht).],
)
#frage(3, "Wo soll die Strecke enden?",
  [*Empfehlung:* Bei „Im Einsatz“, also erst wenn die Version bei dir läuft (Server, TestFlight, Add-on). Dort lagen die Staus von heute.],
  [Bei „Version“ (veröffentlicht). Was bei dir läuft, bleibt außen vor.],
  [Beim „Einbau“. Versionen und Einsatz bleiben wie heute unsichtbar.],
)
#frage(4, "Wo soll die Pipeline in der App stehen?",
  [*Empfehlung:* Als eigene Seite unter „Für dich“ bei den weiteren Ansichten. Dazu oben auf „Für dich“ eine Zeile „2 Staus in der Pipeline“, sobald es einen gibt.],
  [Nur als eigene Seite unter „Für dich“, ohne Hinweiszeile.],
  [Als fünfter Hauptbereich in der Navigation, neben Aufgaben und Projekte.],
)
#frage(5, "Soll man in der Pipeline auch etwas auslösen können?",
  [*Empfehlung:* Zuerst nur ansehen und zur Karte, Frage oder zum Review springen. Die vorhandenen Knöpfe „Sofort starten“ und „nach vorn“ ziehen mit um.],
  [Zusätzlich neue Knöpfe an den Staus, zum Beispiel „Version jetzt veröffentlichen“ als Auftrag ans Brain.],
  [Reine Anzeige ganz ohne Knöpfe.],
)

#v(6pt)
#text(size: 8.8pt, fill: luma(90))[In den Skizzen sind einige Kartentitel, die Zahl bei „Einbau“ und die Zahlen je Projekt in Variante C Beispiele. Echt sind die Zahlen der Stationen Bereit, In Arbeit, Abnahme, Version und Im Einsatz und das Nebengleis (Stand des Orchestrators am 12.12., 9 Uhr). Ausführliche Fassung: `docs/konzepte/pipeline-ablaufdiagramm.md`.]
