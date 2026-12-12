# Konzept: Pipeline als Ablaufdiagramm

Karte `A7E53D50`, Auftrag f-36cdba03, Stand 12.12.2026. **Nur Konzept, nichts ist gebaut.** PDF-Fassung für Lino: `design/pipeline-ablaufdiagramm/konzept-pipeline-ablaufdiagramm.pdf` (Quelle `konzept.typ`, Skizzen aus `aufnahme.mjs`).

Linos Worte (12.12.): „Und ich hatte ja mal eine Idee mit dem Ablaufdiagramm in Todolino. Das soll ja die Pipeline abbilden damit man sieht was gerade in der Pipeline ist und vor allen Wo. Dazu aber erstmal wie immer ein Konzept mit Fable. Das könnte auch die seats ansicht bisschen ablösen.“

## 1. Kurzfassung

- Eine neue Seite **„Pipeline“** zeigt den ganzen Weg einer Arbeit als Strecke mit sieben Stationen: **Bereit → In Arbeit → Test → Abnahme → Einbau → Version → Im Einsatz**.
- An jeder Station steht eine Zahl. Wo etwas zu lange liegt, ist die Station **rot** und nennt die Dauer („Stau · 7 Tage“). Ein Klick auf die Station zeigt, was dort liegt, was der nächste Schritt ist und wer dran ist.
- Die Strecke hat zwei Hälften. Links wandern einzelne **Aufträge** (je Karte). Rechts wandern **Versionen** (je Projekt), denn nach dem Einbau werden Karten zu einer Version gebündelt.
- Die heutigen Staus liegen fast alle rechts, und genau diese Hälfte zeigt Todolino heute nirgends: drei Versions-Entwürfe liegen seit 5.12., und das thermoctl-Add-on läuft bei dir auf 0.30.0, obwohl 0.32.0 veröffentlicht ist.
- Die **Plätze-Ansicht** gibt alles ab, was Aufträge betrifft (läuft, wartet, hängt, Warteschlange, Prüfung). Sie bleibt als kleine Seite für die **Kapazität**: Plätze, Konten, Kontingent, Sofort-Platz.
- Die linke Hälfte lässt sich aus Daten bauen, die Todolino schon hat. Für die rechte Hälfte muss der Orchestrator je Projekt zusätzlich melden, welche Version fällig ist und welche bei dir läuft.
- Fünf Entscheidungen sind offen (Kapitel 9).

## 2. Die Stationen, aus dem echten Ablauf abgeleitet

Quelle: Regeln und Runde des Orchestrators (`REGELN.md` §1, §2, §12, `BRAIN-RUNDE.md`, `tools/fortschritt.py`, `tools/brain-status.py`).

| Station | Was dort passiert | Wer ist dran | Stau, wenn … |
|---|---|---|---|
| **Bereit** | Die Karte ist fertig beschrieben und wartet auf einen freien Platz. Das Brain vergibt nach Vorrang auf einen Platz und ein Konto. | Brain | eine Vorrang-Karte länger als 1 Tag wartet oder Plätze frei sind, obwohl Arbeit bereit liegt |
| **In Arbeit** | Eine Session arbeitet auf einem Platz. Nebengleis „Wartet auf eine Antwort“: der Auftrag ruht, bis du, ein Test oder ein anderer Auftrag antwortet. | Session, auf dem Nebengleis oft du | der Auftrag hängt (kein Lebenszeichen), die Frist vorbei ist oder er grundlos wartet |
| **Test** | Das Brain lässt die Tests unabhängig noch einmal laufen, dazu die automatischen Tests auf GitHub. | Brain | der Lauf rot oder abgebrochen ist oder länger als 2 Stunden dauert |
| **Abnahme** | Ein unabhängiger Prüfer vergleicht das Ergebnis mit der Karte. Sichtbares geht danach als Review an dich. | Brain, dann du | die Prüfung länger als 1 Tag liegt; was bei dir liegt, heißt „Liegt bei dir“ |
| **Einbau** | Die geprüfte Änderung kommt in den Hauptstand des Projekts. Das entscheiden Brain und Session selbst. | Brain | etwas Geprüftes länger als 1 Tag nicht eingebaut ist |
| **Version** | Eingebaute Karten werden je Projekt zu einer Version gebündelt (ab 10 Karten oder einer fertigen Funktion). Das Brain veröffentlicht selbst. | Brain | eine fällige Version oder ein Entwurf länger als 1 Tag liegt |
| **Im Einsatz** | Die Version läuft dort, wo du sie benutzt: Server, TestFlight, Add-on in Home Assistant. Dieser Schritt bleibt bei dir. | du (Vorarbeit: Brain) | bei dir länger als 1 Tag eine ältere Version läuft als die veröffentlichte |

- **Ideen** stehen bewusst nicht in der Strecke. Eine Idee ist noch kein Auftrag; sie bleibt im Projekt „Linos Ideen“ und betritt die Strecke, sobald ihre Baukarte bereit ist.
- **Vergabe** ist keine eigene Station, sondern der Pfeil von „Bereit“ nach „In Arbeit“. Platz und Konto stehen klein an der Kachel.
- Ob etwas ein Stau ist, **entscheidet der Orchestrator** und meldet es mit Grund. Todolino rechnet nicht selbst nach (gleiche Regel wie heute bei den Plätzen). Die Schwellen oben sind Startwerte.

## 3. So sieht es aus (Empfehlung A)

Computer, Station „Version“ ausgewählt: `design/pipeline-ablaufdiagramm/bilder/a-version-1280-hell.png`

![Pipeline am Computer, Station Version](../../design/pipeline-ablaufdiagramm/bilder/a-version-1280-hell.png)

- Oben die Strecke mit Zahl je Station; rot = Stau mit Dauer.
- Unter „In Arbeit“ hängt das Nebengleis „9 warten auf eine Antwort · davon 1 auf dich“.
- Darunter die Liste der ausgewählten Station. Beim Öffnen ist die Station mit dem ältesten Stau ausgewählt.
- Rechts in jeder Projektzeile eine Mini-Strecke: eingebaut → Version → bei dir.

Computer, Stationen „In Arbeit“ und „Abnahme“: `bilder/a-arbeit-1280-hell.png`

![Pipeline am Computer, Station In Arbeit](../../design/pipeline-ablaufdiagramm/bilder/a-arbeit-1280-hell.png)

- Die Kacheln sind die bekannten Kacheln der Plätze-Ansicht (Karte, was der Auftrag gerade tut, Frist).
- Was bei dir liegt, hat einen Knopf („Review öffnen“, „Frage öffnen“). Was hängt, ist rot und nennt den Grund.

Handy (390 px): `bilder/a-390-hell.png`, aufgeklappt `bilder/a-offen-390-hell.png`

![Pipeline am Handy](../../design/pipeline-ablaufdiagramm/bilder/a-390-hell.png)
![Pipeline am Handy, Station aufgeklappt](../../design/pipeline-ablaufdiagramm/bilder/a-offen-390-hell.png)

- Dieselbe Strecke, von oben nach unten. Antippen klappt eine Station auf.
- Kein seitliches Wischen; jede Zeile ist mindestens 44 px hoch.

Dunkle Fassungen derselben vier Bilder liegen daneben (`…-dunkel.png`).

## 4. Echte Staus von heute (12.12., 9 Uhr)

| Wo | Was | Seit | Dran |
|---|---|---|---|
| Version | **Todolino, Turaco, Formular-Backend:** je ein Entwurf der Version 0.1.0, nicht veröffentlicht | 5.12. (7 Tage) | Brain |
| Version | **thermoctl:** 23 Karten und 6 neue Funktionen seit 0.32.0 eingebaut, Version 0.33.0 fällig | heute gemeldet | Brain |
| Im Einsatz | **thermoctl-Add-on in Home Assistant:** bei dir läuft 0.30.0, veröffentlicht ist 0.32.0 (Karte `DCF8D59D`) | 6.12. (6 Tage) | Brain, dann du |
| Abnahme | 11 fertige Aufträge warten auf die Prüfung, 1 Review liegt bei dir | – | Brain, du |
| In Arbeit | 9 Aufträge warten auf eine Antwort, einer davon auf dich (Kubus, Frist war 9.12.) | 3 Tage | du |
| Bereit | 341 Karten bereit, 0 Plätze frei (Wochenziel erreicht) | – | kein Stau, Absicht |

Keinen dieser Staus der rechten Hälfte zeigt Todolino heute. Die Entwürfe standen nur im Status des Orchestrators, das Add-on fiel dir in Home Assistant selbst auf.

## 5. Verhältnis zur Plätze-Ansicht

| Wandert in die Pipeline | Bleibt bei „Plätze“ |
|---|---|
| Auftrags-Kacheln der belegten Plätze (Karte, was er tut, Frist, Verlauf) | Kontingent-Ampel, „frei für das Brain“, nächster Reset |
| Warteschlange: wartet auf Platz, wartet auf dich, Test läuft | Plätze als kurze Zeilen: Platz, Konto, Projekt, Zustand |
| „Fertig, Prüfung durch das Brain“ | gesperrte Plätze mit Grund, Codex |
| Kopfzahlen arbeitet / wartet / hängt und Filter „Wartet auf mich“ | Sofort-Platz |
| Knöpfe „Sofort starten“ und „nach vorn“ (an der Station Bereit) | Sichtbarkeit der Plätze für Teams |
| Deine Aufträge ans Brain (über der Strecke, nur wenn es welche gibt) | Hinweis „Platz frei trotz bereiter Arbeit“ |

Plätze danach: `bilder/plaetze-danach-1280-hell.png`

![Plätze-Ansicht danach](../../design/pipeline-ablaufdiagramm/bilder/plaetze-danach-1280-hell.png)

- Die Frage „was läuft, was hängt, was wartet auf mich“ beantwortet dann die Pipeline, die Frage „wie viel kann gleichzeitig laufen“ die Plätze-Seite.
- Jede Sache steht an genau einem Ort. Beide Seiten verlinken einander mit einer Zeile.
- Das ändert die Entscheidung vom 4.12. („Plätze-Seite als Lagebild“ in `docs/entscheidungen.md`). Sie gilt weiter, bis du Frage 1 beantwortet hast; gebaut wird erst danach, und dann in einem Schritt (kein Doppel).
- Mitglieder (z. B. Vaty) sehen wie heute nur lesbare Projekte, ohne Konto, Kontingent und Knöpfe.
- In der Apple-App gibt es die Plätze-Ansicht noch nicht (nur das Datenmodell im gemeinsamen Paket). Die Pipeline kommt dort nach der PWA.

## 6. Die anderen Varianten

| | **A · Strecke oben, Liste darunter** (Empfehlung) | **B · Spalten je Station** | **C · Zeile je Projekt** |
|---|---|---|---|
| Zeigt „wo staut es“ | sofort, an der roten Station | ja, rote Spalte | ja, rote Zelle |
| Zeigt einzelne Aufträge | ja, in der Liste der Station | ja, aber Titel brechen in schmalen Spalten um | erst nach einem Klick |
| Handy 390 px | Strecke von oben nach unten | nur mit seitlichem Wischen | Tabelle zu breit, braucht eigene Fassung |
| Bei 341 bereiten Karten | Zahl, Liste erst nach Klick | Spalte wird sehr lang | Zahl je Projekt |
| Nähe zu „Ablaufdiagramm“ | hoch | mittel (sieht aus wie ein Board) | gering (Tabelle) |

Bilder: `bilder/b-1280-hell.png`, `bilder/c-1280-hell.png`.

![Variante B](../../design/pipeline-ablaufdiagramm/bilder/b-1280-hell.png)
![Variante C](../../design/pipeline-ablaufdiagramm/bilder/c-1280-hell.png)

Empfehlung: **A**. C ist als zweite Sicht wertvoll („wo steht jedes Projekt“) und kann später ein Umschalter „nach Projekt“ in A werden.

## 7. Daten: was Todolino hat, was der Orchestrator melden muss

**Todolino hat schon:**

| Daten | Reicht für |
|---|---|
| Board: Karten mit Zustand, offene Fragen und Reviews an dich | Bereit; „Liegt bei dir“ |
| Plätze-Meldung des Orchestrators (`report_seats`): je Platz Projekt, Karte, Zustand, Frist; Warteschlange mit den Arten „wartet auf Platz“, „wartet auf Person“, „Test läuft“, „fertig, in Prüfung“ | In Arbeit, Nebengleis, Test, Abnahme (grob) |
| Schritte je Karte (`get_task_pipeline`: Plan, Freigabe, Entwicklung, Prüfung, Test, Review) | Detail in der Karte; die Aufträge des Orchestrators füllen sie heute nicht, deshalb keine Quelle für die Strecke |
| Builds (`register_build`: Zustand, Stand des Codes) | Hinweis an der Karte; keine Aussage, was bei dir läuft |
| Deploys (Ziele, Pläne, Ergebnis) | Im Einsatz, aber nur für Ziele, die in Todolino angelegt sind |

**Der Orchestrator müsste zusätzlich melden:**

1. Je fertig gemeldetem Auftrag genauer, wo er steht: Test läuft / rot / grün, Abnahme (Runde, Urteil), wartet auf Einbau, eingebaut. Heute ist das ein Topf „Prüfung“.
2. Je Projekt: letzte veröffentlichte Version mit Datum, offener Entwurf seit wann, Zahl der eingebauten Karten und Funktionen seit der letzten Version. Das kennt er schon (`release_faellig`), meldet es aber nicht an Todolino.
3. Je Projekt und Ziel: welche Version bei dir läuft (Add-on, TestFlight, Server), seit wann, und wer den nächsten Schritt hat.
4. Je Eintrag: Stau ja/nein, seit wann, Grund in einem Satz.

**Technischer Weg (selbst entschieden, keine Frage an dich):** Die bestehende Plätze-Meldung wird erweitert statt eine zweite Meldung zu erfinden: `queue[]` bekommt ein Feld für die genaue Station, dazu kommt ein neuer Block je Projekt für Version und Einsatz (`contracts/seats.yaml`, additiv). Grund: ein Schnappschuss, eine Wahrheit, dieselbe Aktualisierung ohne Nachladen wie heute; der Server rechnet nichts nach. GitHub fragt Todolino dafür nicht selbst ab.

## 8. Zustände, Rechte, Baustufen

Zustände: `bilder/zustaende-1280-hell.png`

![Zustände](../../design/pipeline-ablaufdiagramm/bilder/zustaende-1280-hell.png)

- **Leer:** „Gerade ist nichts unterwegs. Neue Aufträge erscheinen hier, sobald das Brain sie vergibt.“
- **Laden:** Text „Pipeline wird geladen …“ und Platzhalter in Stationshöhe, nichts springt.
- **Meldung veraltet** (älter als 15 Minuten): gelber Hinweis mit Uhrzeit, Zahlen bleiben stehen.
- **Fehler:** was passiert ist, der letzte Stand bleibt, „Erneut versuchen“.
- **Rechte Hälfte ohne Daten** (bis der Orchestrator sie meldet): die zwei Stationen stehen grau mit „Noch keine Meldung“, nicht mit 0.
- **Mitglied:** nur lesbare Projekte, sonst „Anderes Projekt“; kein Konto, kein Kontingent, keine Knöpfe.

Baustufen (jede für sich nutzbar):

1. **Pipeline-Seite mit der linken Hälfte** aus vorhandenen Daten (PWA), im selben Schritt gibt die Plätze-Seite die gewanderten Teile ab.
2. **Rechte Hälfte:** der Orchestrator meldet Version und Einsatz je Projekt, die Stationen „Version“ und „Im Einsatz“ werden echt, Stau kommt als Urteil mit.
3. **Feinere Stationen** Test / Abnahme / Einbau, Umschalter „nach Projekt“ (Variante C), danach die Apple-App.

## 9. Offene Entscheidungen

**Frage 1: Wie viel soll die Pipeline von der Plätze-Ansicht übernehmen?**
- A (Empfehlung): Alle Aufträge wandern in die Pipeline. „Plätze“ bleibt als kleine Seite nur für Plätze, Konten, Kontingent und Sofort-Platz.
- B: Die Plätze-Seite fällt ganz weg. Kontingent und Sofort-Platz stehen als Kopfzeile in der Pipeline.
- C: Beide Seiten bleiben voll, die Pipeline kommt dazu. (Nachteil: dieselben Aufträge an zwei Orten.)

**Frage 2: Wie soll das Diagramm aufgebaut sein?**
- A (Empfehlung): Strecke oben mit Zahlen, darunter die Liste der angetippten Station. Am Handy von oben nach unten.
- B: Spalten je Station wie ein Board.
- C: Eine Zeile je Projekt, Stationen als Spalten.
- A, später mit Umschalter „nach Projekt“ (C als zweite Sicht).

**Frage 3: Wo soll die Strecke enden?**
- A (Empfehlung): Bei „Im Einsatz“, also erst wenn die Version bei dir läuft (Server, TestFlight, Add-on). Dort lagen die Staus von heute.
- B: Bei „Version“ (veröffentlicht). Was bei dir läuft, bleibt außen vor.
- C: Beim „Einbau“. Versionen und Einsatz bleiben wie heute unsichtbar.

**Frage 4: Wo soll die Pipeline in der App stehen?**
- A (Empfehlung): Als eigene Seite unter „Für dich“ bei den weiteren Ansichten, dazu oben auf „Für dich“ eine Zeile „2 Staus in der Pipeline“, sobald es einen gibt.
- B: Nur als eigene Seite unter „Für dich“, ohne Hinweiszeile.
- C: Als fünfter Hauptbereich in der Navigation neben Aufgaben und Projekte.

**Frage 5: Soll man in der Pipeline auch etwas auslösen können?**
- A (Empfehlung): Zuerst nur ansehen und zur Karte, Frage oder zum Review springen. Die vorhandenen Knöpfe „Sofort starten“ und „nach vorn“ ziehen mit um.
- B: Zusätzlich neue Knöpfe an den Staus, z. B. „Version jetzt veröffentlichen“ als Auftrag ans Brain.
- C: Reine Anzeige ganz ohne Knöpfe.

## 10. Selbstabnahme (Soll/Ist)

| Punkt der Karte / Linos Wortlaut | Ist |
|---|---|
| „Ablaufdiagramm … soll die Pipeline abbilden“ | Strecke mit sieben Stationen, Kapitel 2 und 3 |
| „was gerade in der Pipeline ist“ | Zahl je Station, Liste je Station |
| „und vor allen Wo“ | rote Station mit Dauer, Mini-Strecke je Projekt, „dran: …“ |
| „könnte auch die seats ansicht bisschen ablösen“ | Kapitel 5: was wandert, was bleibt, Skizze der Plätze-Seite danach, Frage 1 |
| Stationen aus dem echten Ablauf | Kapitel 2, Quellen genannt |
| Echte Staus von heute | Kapitel 4 und in den Skizzen (Entwürfe seit 5.12., Add-on 0.30.0 statt 0.32.0) |
| Computer und Handy 390 px | Skizzen 1280 und 390, hell; dunkel liegt bei; kein seitliches Scrollen (Skript prüft die Breite) |
| Vorhandene Daten und was der Orchestrator melden muss | Kapitel 7 |
| Zustände leer, Laden, Fehler, ohne Rechte | Kapitel 8 mit Skizze |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | Kapitel 9, fünf Fragen |
| Höchstens 10 Seiten, einfache Sprache, serifenlos | PDF mit 9 Seiten, Helvetica Neue, jede Seite angesehen |

Nicht echt in den Skizzen: die Kartentitel einiger Kacheln, die Zahl bei „Einbau“ und die Zahlen je Projekt in Variante C sind Beispiele. Echt sind die Zahlen der Stationen Bereit, In Arbeit, Abnahme, Version, Im Einsatz und das Nebengleis (Brain-Status 12.12., 9 Uhr).
