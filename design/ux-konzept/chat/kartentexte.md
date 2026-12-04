# Noch auf Todolino nachzutragen (Karte `8085EBED`)

Endstand Fassung 6 (r6), 4.12.2026: Lino hat alle sieben Rückfragen an der Karte beantwortet, die Antworten sind im Konzept
als entschieden eingearbeitet (`konzept.md` §10.0). Offen ist nichts mehr. Seitenangaben beziehen sich auf
[kurzfassung-r6.pdf](kurzfassung-r6.pdf) (10 Seiten). Die Konzeptsitzungen waren nicht bei Todolino angemeldet; Board-Einträge
trägt das Brain ein, Linos Wortlaut stammt aus dessen Nachrichten und Abnahmeberichten.

## Anhänge an `8085EBED`

Gültig sind: `kurzfassung-r6.pdf`, acht Bilder `png/projekt-chat-kommentieren-*-r6.png`, vier Bilder `png/assistent-nicht-frei-*-r4.png` und 80 Bilder `png/*-r3.png`. Liste mit
Anhang-IDs und „Hier prüfen“: [inventar.md](inventar.md). Überholt: alles ohne Fassungsendung, `kurzfassung-r3.pdf`,
`kurzfassung-r4.pdf`, `kurzfassung-r5.pdf` und die vier `assistent-nicht-frei-*-r3.png`.

## Rückfragen an `8085EBED`: alle sieben beantwortet (4.12.2026)

| # | Frage | Linos Antwort (Wortlaut laut Brain) | Wie empfohlen? |
|---|---|---|---|
| 1 | Welche Variante für den Chat? | „Empfohlen: beides auf einem gemeinsamen Chat-Kern, zuerst Reiter ‚Chat‘ im Projekt, danach der Assistent in der Seitenleiste“ | ja |
| 2 | Ersetzt der Reiter den Kopfknopf „Chat“ und den Kommentar-Dialog? | „Empfohlen: Ja, der Reiter ist der eine Ort; die alte Adresse leitet um“ | ja |
| 3 | Aufträge ans Brain von Vaty: gleich starten oder erst nach Freigabe? | „Alle Aufträge starten sofort, das Brain fragt nur bei Unklarheit zurück“ | nein (empfohlen war Freigabe) |
| 4 | Darf der Assistent Kundenprojekte lesen? | „Kunden Projekte und andere Projekte sollen nicht mehr unterschieden werden. Ist also egal“ | nein (empfohlen war ein Schalter je Projekt) |
| 5 | Welche Mitteilungen schickt der Chat? | „Empfohlen: Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar“ | ja |
| 6 | Wie bekommt später eine weitere Person den Assistenten? | „Empfohlen: Du trägst das Konto in der Verwaltung ein; andere sehen ‚vorerst nur für Lino und Vaty‘ und können bei dir anfragen“ | ja |
| 7 | Schreiben im Projekt-Chat erst ab „Bearbeiten“? | „Empfohlen: Ja, Projekt-Chat ab ‚Bearbeiten‘; an einzelnen Karten schreibt ‚Kommentieren‘ weiter wie heute“ | ja |

Zurückgestellt ohne Frage: „@Assistent“ im Projekt-Chat.

## request_review an Lino

Konzept „Chat sichtbarer machen“ ist mit deinen Antworten abgeschlossen: Kurzfassung r5 (10 Seiten), Seite 1 zeigt alles Entschiedene.
- Neu: deine sieben Antworten sind eingearbeitet; Aufträge von Vaty starten sofort, Kundenprojekte werden nicht unterschieden
- Geprüft: Render-Prüfung 0 Befunde, `check.test.mjs` 6 von 6 grün
- Offen: nichts gebaut; nächster Schritt wäre 10a (Reiter „Chat“), sobald du ihn beauftragst

## post_progress auf `8085EBED`

1. Auftrag, UX-Konzept und Abnahme-Prüflisten gelesen; Ist-Stand Chat am Code belegt (Kartenchat, Projekt-Kommentare, Brain-Kanal, kein Gelesen-Stand).
2. Mockups gebaut, UX-Konzept §10 geschrieben, Kurzfassung als PDF.
3. Runde 2: Zahlen „n neu“ außerhalb des Projekts, Apple-Bilder, Rückfrage des Agenten als eigener Kasten, frühere Gespräche, Seitenleiste markiert nur einen Ort.
4. Fassung 3: Linos Entscheidungen aus `EA8FE21C` eingearbeitet (nur Runner, keine Begrenzung, kommentieren und Aufträge ans Brain, Rolle „Bearbeiten“); Fragen von acht auf fünf gekürzt; alle Dateien enden auf `-r3`.
   Lehre: Ohne Anmeldung sieht die Sitzung den Kartenchat nicht. Eine Entscheidung, die während der Arbeit dort eintrifft, geht verloren und kostet eine ganze Runde. Vor dem Abschluss eines Konzepts den Kartenchat lesen oder vom Brain ausdrücklich den Stand der Kommentare geben lassen.
5. Fassung 4: „keine weiteren Nutzer“ vollständig zitiert und eingearbeitet (Assistent nur für Lino und Vaty, neues Bild für eine dritte Person); Schreibrolle im Projekt-Chat als Auslegung gekennzeichnet, Folge für „Kommentieren“ im PDF; sieben fertige Rückfragen.
   Lehre: Ein Zitat mit Auslassung („…“) darf nicht „Wortlaut“ heißen; was ausgelassen wird, kann die Einschränkung sein. Und eine Auslegung, die jemandem ein bestehendes Recht nimmt, ist eine Frage an Lino und keine Entscheidung.
6. Fassung 5 (4.12.): Linos Antworten auf alle sieben Rückfragen als entschieden eingearbeitet (§10.0, §10.3, §10.5, §10.7, §10.8, §10.10, §10.14; PDF S. 1, 3, 5, 7, 8). Keine Bilder geändert. Nächster Schritt: 10a, sobald beauftragt.
7. Fassung 6 (4.12.): Rolle „Kommentieren“ eindeutig geregelt (Projekt-Chat mitlesen, Kartengespräche schreiben, auch im Reiter), acht neue Bilder `-r6`, Kurzfassung r6; kleine Befunde der Abnahme Runde 5 behoben. Weiter nichts gebaut.

### Befunde der fünften Abnahme (Fassung 5) und was daraus wurde

| Befund | Erledigt in Fassung 6 | Beleg |
|---|---|---|
| 1 (mittel): Ob „Kommentieren“ im Kartengespräch im Reiter schreiben darf, war widersprüchlich; Bild und Wortlaut fehlten | Tabelle Rolle × Gesprächsart in §10.3; Wortlaut für vier Fälle in §10.3 und §10.12; der Hinweis auf „Bearbeiten“ steht nur im Projekt-Chat | `projekt-chat-kommentieren-karte-*-r6.png`, `projekt-chat-kommentieren-projekt-*-r6.png` (je Handy und Computer, hell und dunkel); PDF S. 3, 7, 9 |
| Nit: Zitat zur Rolle „Bearbeiten“ gekürzt | ungekürzt: „Chatten darf jeder mit Rolle ‚Bearbeiten‘ im Projekt (aktuell 2 Nutzer).“ | §10.0, PDF S. 1 |
| Nit: doppelter Satzteil in §8 Punkt 4 | bereinigt | `konzept.md` §8 |
| Nit: Fassungshinweis nannte noch die Kurzfassung als `-r4` | nennt jetzt `-r3`, `-r4`, `-r6` mit den betroffenen Dateien | `konzept.md` vor §10.0 |
| Nit: unklar, was nach „Bei Lino anfragen“ passiert | Ablauf beschrieben und als Vorschlag gekennzeichnet; nur Wortlaut, kein Bild | §10.7, §10.12, PDF S. 7 |
| Nit 6: Varianten-Bild zeigt „Empfohlen“ über C | nicht geändert (freiwillig); C ist entschieden, das Bild ist `-r3` | offen |
| Nit 7: iPad-Seitenleiste mit drei Bereichen, Apple-Zustände nur als Satz, „Für dich“ zeigt nach dem Öffnen weiter 3, kleine Bilder PDF S. 9/10 | nicht geändert (freiwillig) | offen |
| Nit 8: Inventar ohne Anhang-IDs für r4/r5 | Anhang-IDs vergibt das Brain; neue Dateien stehen mit „Brain“ im Inventar | `inventar.md` |

### Befunde der dritten Abnahme (Fassung 4)

| # | Befund | Erledigt durch | Beleg |
|---|---|---|---|
| 1 | Alte Anhänge r1/r2 an der Karte | erledigt das Brain; Inventar nennt nur gültige Dateien | `inventar.md` |
| 2 | „keine weiteren Nutzer“ fehlte im Zitat und im Konzept | Zitat vollständig; Assistent nur für Lino und Vaty; dritte Person sieht „vorerst nur für Lino und Vaty“; späterer Zugang als Frage 6 | §10.0, §10.5, §10.7, §10.8, PDF S. 1 und 7, `assistent-nicht-frei-*-r4.png` |
| 3 | Rolle „Bearbeiten“ im Projekt-Chat nimmt „Kommentieren“ ein Recht, stand als entschieden | als Auslegung gekennzeichnet, Folge benannt, Frage 7 | §10.0, §10.3, §10.8, PDF S. 1, 3 und 7 |
| 4 | Rückfragen fehlen an der Karte | sieben fertige Rückfragen oben (je 1–2 Zeilen, 2–4 Optionen, Empfehlung zuerst); stellen muss sie das Brain | Abschnitt „ask_question“ |
| 5 | Apple: iPad-Seitenleiste, Zustände nur als Satz | nicht behoben | offen |
| 6 | „Für dich“ zeigt nach dem Öffnen weiter 3 | nicht behoben (beträfe sechs weitere Bilder) | offen |
| 7 | PDF: „ersetzt 9 und 10 Seiten“, „21 Ansichten“ | Text korrigiert (ersetzt alle früheren; 20 Ansichten); kleine Bilder bleiben | PDF S. 1 und 9 |
| 8 | Telefonie fehlt in „Entschieden“ | Zeile ergänzt | §10.0, PDF S. 1 |

### Befunde der zweiten Abnahme (Fassung 3)

| # | Befund | Erledigt durch | Beleg |
|---|---|---|---|
| 1 | Laufzeit: API-Rückfall trotz Linos „kein API-Rückfall“ | nur Runner; Hinweis „Runner nicht erreichbar“; Online-Dienst und Wahl „Jetzt online beantworten“ gestrichen; Online-Dienst ist kein Bauschritt mehr | §10.0, §10.6, §7 (10b), PDF S. 1 und 6, `assistent-runner-aus-*-r3.png`; `assistent-mac-aus*` gelöscht |
| 2 | Kontingent trotz „vorerst unbegrenzt“ | keine Begrenzung, keine Freischaltung, Vaty nutzt voll über Ultra und Pro-Konten; Kostenschätzung der API gestrichen | §10.7, PDF S. 1 und 7; `assistent-kontingent*` gelöscht, Vaty in `assistent-kommentar-*`, `assistent-runner-aus-*` |
| 3 | Befugnisse als Empfehlung statt entschieden | Tabelle „Was der Assistent darf (entschieden)“: kommentieren, Aufträge ans Brain für jede Person, erweiterbar | §10.5, PDF S. 5, `assistent-*-r3.png`, `assistent-erfolg-*`, `assistent-kommentar-*` |
| 4 | Fragenliste enthält Entschiedenes | fünf statt acht Fragen; Entschiedenes steht als eigene Tabelle | PDF S. 1, §8 Punkt 4, §10.14, diese Datei |
| 5 | Alte und neue Anhänge gleichnamig | alle gültigen Dateien enden auf `-r3`; Hinweis oben, was überholt ist | `kurzfassung-r3.pdf`, `png/*-r3.png`, `inventar.md` |
| 6 | Rolle Lesen: Zähler fehlen, falsche Rolle genannt | „2 neu“ am Projekt, am Reiter und am Gespräch; Hinweis nennt „Bearbeiten“ | `projekt-chat-nur-lesen-*-r3.png`, `assistent-nicht-frei-*-r3.png`, §10.3, §10.8 |
| 7a | Apple: rote Zähler am iPhone | Zähler blau wie überall | `apple-iphone-*-r3.png` |
| 7b | Apple: iPad-Seitenleiste mit drei Bereichen, Zustände nur als Satz | nicht behoben | offen |
| 8 | Kleine Bilder im PDF | nicht behoben (höchstens 10 Seiten); volle Größe an der Karte | offen |
| 9 | „Gespräch löschen“ nicht sichtbar | „Löschen“ an jedem früheren Gespräch | `assistent-gespraeche-*-r3.png` |

### Selbstabnahme (Soll/Ist), Stand Fassung 6

| Soll (Auftrag, Linos Wortlaut) | Ist | Beleg |
|---|---|---|
| Neuer Schritt in `konzept.md` | erledigt | §10, Zeilen 10a–10d in §7 |
| Idee 1: persönlicher Assistent in der Seitenleiste je Nutzer | erledigt | §10.4, `assistent-*` |
| Idee 2: Reiter „Chat“ je Projekt neben Überblick und Deploy, zu Karten nachhaken | erledigt | §10.3, `projekt-chat-*`, `projekt-chat-karte-*` |
| Chat deutlich präsenter: Neues sichtbar, ohne das Projekt zu öffnen | erledigt | §10.10, `neues-*` |
| Variantenvergleich mit Empfehlung | erledigt | §10.2, `varianten-desktop-*` |
| Eine Chat-Engine, zwei Einstiege; #Karte-Verweise; Team (Vaty) sieht alles an einem Ort | erledigt | §10.0, §10.3 |
| EA8FE21C: Karten kommentieren und Aufträge ans Brain, erweiterbar, als entschieden | erledigt | §10.5 |
| EA8FE21C: vorerst unbegrenzt, Vaty voll, keine weiteren Nutzer, Ultra und Pro-Konten | erledigt; welches Abo zuerst, ist als Annahme markiert; späterer Zugang entschieden (Frage 6) | §10.7, `assistent-nicht-frei-*-r4.png` |
| EA8FE21C: Runner aus → „Runner nicht erreichbar“, kein API-Rückfall | erledigt; dass die Frage wartet, ist als Vorschlag markiert | §10.6, `assistent-runner-aus-*` |
| EA8FE21C: chatten darf jeder mit Rolle „Bearbeiten“ | für den Projekt-Chat von Lino am 4.12. bestätigt (Frage 7); „Kommentieren“ schreibt in Kartengesprächen weiter, mit Bild | §10.3, §10.8, `projekt-chat-kommentieren-*-r6.png` |
| Rechte je Projekt (Berechtigungskonzept `C10D41E1`) | erledigt | §10.8 |
| Gemeinsame Basis mit Telefonie T2 | erledigt | §10.9 |
| Push | erledigt | §10.10 |
| Apple-App und Web gleichermaßen | erledigt als Entwurf: je Gerät ein Bild, keine Aufnahme der App; Zustände für Apple nur als Text | §10.11, `apple-*` |
| Mockups 390 und 1280 px, hell und dunkel | erledigt | `png/`, 92 Dateien |
| Zustände leer, Laden, Fehler, ohne Rechte, Erfolg | erledigt | §10.12, Inventar |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | erledigt: vom Brain gestellt, von Lino am 4.12. alle beantwortet und eingearbeitet | §10.0, diese Datei |
| Konzept-PDF an der Karte | vorbereitet; das Brain hängt `kurzfassung-r6.pdf` an | `kurzfassung-r6.pdf` |
| Nichts gebaut | erledigt | nur `design/` und `docs/` geändert |

Nicht prüfbar in dieser Sitzung: Anhänge und Fragen an der Karte (trägt das Brain ein). Geprüft am Stand r6:
Render-Prüfung über alle Ansichten (Textkontrast mindestens 4,5 : 1, Überlauf, Verdeckung: 0 Befunde), `check.test.mjs` (6 von 6),
die 84 Bilder `-r3`/`-r4` sind nach dem Neurendern unverändert (git zeigt keine Änderung), PDF hat 10 Seiten. Angesehen: fünf der
acht neuen Bilder (Karte: Computer hell und dunkel, Handy hell; Projekt: Computer hell, Handy dunkel) und die PDF-Seiten 7 und 9; nicht
einzeln angesehen: die übrigen drei neuen Bilder und PDF-Seite 1 und 3 (dort nur Text geändert, Seitenhöhe gemessen).
Prüflisten der Abnahme für die zwei neuen Ansichten durchgegangen: Zustände (ohne Rechte: Grund und nächster Schritt genannt,
kein totes Feld), Wording (du-Form, keine internen Begriffe, Knopf nennt die Handlung), Barrierefreiheit (Kontrast gemessen,
Hinweis nicht nur über Farbe), Konzepte (10 Seiten, keine neue Frage). Nicht erneut durchgegangen: Heuristiken und Linos
Kritiken K1–K8 für die unveränderten 84 Bilder.

## record_decision

- Mockups des Chats liegen unter `design/ux-konzept/chat/` (eigene Seite und eigenes Render-Skript), nicht in `wireframes/`, damit die Tafel von Schritt 0 unverändert bleibt.
- Dateinamen der Bilder und des PDF tragen die Fassung (`render.mjs`: `REV`, je Ansicht `REV_OF`, PDF `PDF_REV`), weil an der Karte ältere Fassungen hängen.
- Linos Entscheidungen vom 3.12.2026 (`EA8FE21C`): Assistent nur über den Runner, vorerst keine Begrenzung, Befugnisse „kommentieren und Aufträge ans Brain“, Assistent nur für Lino und Vaty.
- Linos Antworten vom 4.12.2026: Variante C; Reiter ersetzt Kopfknopf und Kommentar-Dialog; alle Aufträge ans Brain starten sofort; Kunden- und andere Projekte werden nicht unterschieden; Mitteilungen nur bei Erwähnung und Antwort; weitere Konten trägt Lino in der Verwaltung ein; Projekt-Chat ab Rolle „Bearbeiten“.
