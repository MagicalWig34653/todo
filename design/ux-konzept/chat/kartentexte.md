# Noch auf Todolino nachzutragen (Karte `8085EBED`)

Endstand Fassung 4 (r4) nach der dritten Abnahme „Needs changes, kein Blocker“, 3.12.2026. Die Todolino-Verbindung war in
keiner Konzeptsitzung angemeldet. **Die Fragen stellt das Brain an die Karte**, ebenso Review, Fortschritt und Anhänge.
Seitenangaben beziehen sich auf [kurzfassung-r4.pdf](kurzfassung-r4.pdf) (10 Seiten).

Linos Entscheidungen aus dem Kartenchat (Kommentar `EA8FE21C`, 3.12., 20:54) sind eingearbeitet. Ihren Wortlaut kennt diese
Sitzung nur aus den Abnahmeberichten des Brain (dort satzweise zitiert), nicht aus Todolino selbst.

## Anhänge an `8085EBED`

Gültig sind: `kurzfassung-r4.pdf`, vier Bilder `png/assistent-nicht-frei-*-r4.png` und 80 Bilder `png/*-r3.png`. Liste mit
Anhang-IDs und „Hier prüfen“: [inventar.md](inventar.md). Überholt und zu entfernen: alles ohne Fassungsendung, dazu
`kurzfassung-r3.pdf` und die vier `assistent-nicht-frei-*-r3.png`.

## ask_question an `8085EBED` (sieben fertige Rückfragen, Empfehlung zuerst)

Nicht mehr gefragt, weil entschieden: Laufzeit (nur Runner), Begrenzung (vorerst keine) und Nutzerkreis (Lino und Vaty),
Befugnisse (kommentieren und Aufträge ans Brain), Telefonie (gleiche Logik). Zurückgestellt ohne Frage: „@Assistent“ im Projekt-Chat.

### 1 Welche Variante für den Chat? (blockiert die Umsetzung)
Kurzfassung r4, Seite 2.
- (a, empfohlen) Beides auf einem gemeinsamen Chat-Kern: zuerst Reiter „Chat“ im Projekt, danach der Assistent in der Seitenleiste
- (b) Nur der Reiter „Chat“ im Projekt
- (c) Nur der Assistent in der Seitenleiste
- (d) „Chat“ als sechster Hauptbereich

### 2 Ersetzt der Reiter „Chat“ den geplanten Kopfknopf „Chat“ und den Kommentar-Dialog?
Kurzfassung r4, Seite 3. Ändert UX-Konzept §4 (Schritt 5).
- (a, empfohlen) Ja, der Reiter ist der eine Ort; die alte Adresse leitet um
- (b) Nein, Projekt-Kommentare bleiben im Projekt-Panel, der Reiter zeigt nur Kartengespräche

### 3 Aufträge ans Brain von Vaty: gleich starten oder erst nach deiner Freigabe?
Kurzfassung r4, Seite 5. Dass der Chat Aufträge ans Brain geben darf, hast du entschieden; offen ist nur dieser Punkt.
- (a, empfohlen) Erst nach deiner Freigabe; deine eigenen Aufträge starten sofort
- (b) Alle Aufträge starten sofort, das Brain fragt nur bei Unklarheit zurück
- (c) Freigabe nur bei Aufträgen, die Code ändern

### 4 Darf der Assistent Kundenprojekte lesen?
Kurzfassung r4, Seite 7. Auch über das Abo gehen Kartentexte an Anthropic.
- (a, empfohlen) Je Projekt abschaltbar; für Kundenprojekte zunächst aus, eigene Projekte an
- (b) Für alle Projekte an
- (c) Nur eigene Projekte, Team- und Kundenprojekte nie

### 5 Welche Mitteilungen schickt der Chat?
Kurzfassung r4, Seite 8; Zahlen „n neu“ Seite 4.
- (a, empfohlen) Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar
- (b) Jede neue Nachricht im Projekt-Chat
- (c) Keine Mitteilungen, nur „n neu“ am Projekt und in „Für dich“

### 6 Wie bekommt später eine weitere Person den Assistenten?
Kurzfassung r4, Seite 7. Du hast geschrieben „keine weiteren Nutzer“: heute haben ihn nur du und Vaty.
- (a, empfohlen) Du trägst das Konto in der Verwaltung ein; andere sehen „vorerst nur für Lino und Vaty“ und können bei dir anfragen
- (b) Fest bei euch beiden, kein Weg zum Anfragen
- (c) Später jede Person mit der Rolle „Bearbeiten“

### 7 Schreiben im Projekt-Chat erst ab Rolle „Bearbeiten“?
Kurzfassung r4, Seite 3. Dein Satz „Chatten darf jeder mit Rolle ‚Bearbeiten‘“. Folge: „Kommentieren“ darf heute Projekt-Kommentare schreiben und könnte das dann nicht mehr.
- (a, empfohlen) Ja, Projekt-Chat ab „Bearbeiten“; an einzelnen Karten schreibt „Kommentieren“ weiter wie heute
- (b) Nein, Projekt-Chat weiter ab „Kommentieren“; „Bearbeiten“ gilt nur für den Assistenten
- (c) Ab „Bearbeiten“, und bestehende Mitglieder mit „Kommentieren“ werden vorher gefragt, ob sie hochgestuft werden sollen

## request_review an Lino (nach den Fragen)

Konzept „Chat sichtbarer machen“ ist fertig: bitte die Kurzfassung r4 (10 Seiten) ansehen und die sieben Fragen beantworten.
- Neu: deine Entscheidungen stehen auf Seite 1; „keine weiteren Nutzer“ und die Folge für die Rolle „Kommentieren“ sind benannt
- Geprüft: 84 Bilder, Render-Prüfung 0 Befunde (Kontrast, Überlauf), `check.test.mjs` 6 von 6 grün
- Ansehen: Seite 5 (Assistent mit Auftrag ans Brain), Seite 6 (Runner nicht erreichbar), Seite 3 (Reiter und Schreibrolle)
- Offen: nichts gebaut; Umsetzung erst nach deinen Antworten (Schritte 10a–10c)

## post_progress auf `8085EBED`

1. Auftrag, UX-Konzept und Abnahme-Prüflisten gelesen; Ist-Stand Chat am Code belegt (Kartenchat, Projekt-Kommentare, Brain-Kanal, kein Gelesen-Stand).
2. Mockups gebaut, UX-Konzept §10 geschrieben, Kurzfassung als PDF.
3. Runde 2: Zahlen „n neu“ außerhalb des Projekts, Apple-Bilder, Rückfrage des Agenten als eigener Kasten, frühere Gespräche, Seitenleiste markiert nur einen Ort.
4. Fassung 3: Linos Entscheidungen aus `EA8FE21C` eingearbeitet (nur Runner, keine Begrenzung, kommentieren und Aufträge ans Brain, Rolle „Bearbeiten“); Fragen von acht auf fünf gekürzt; alle Dateien enden auf `-r3`.
   Lehre: Ohne Anmeldung sieht die Sitzung den Kartenchat nicht. Eine Entscheidung, die während der Arbeit dort eintrifft, geht verloren und kostet eine ganze Runde. Vor dem Abschluss eines Konzepts den Kartenchat lesen oder vom Brain ausdrücklich den Stand der Kommentare geben lassen.
5. Fassung 4: „keine weiteren Nutzer“ vollständig zitiert und eingearbeitet (Assistent nur für Lino und Vaty, neues Bild für eine dritte Person); Schreibrolle im Projekt-Chat als Auslegung gekennzeichnet, Folge für „Kommentieren“ im PDF; sieben fertige Rückfragen.
   Lehre: Ein Zitat mit Auslassung („…“) darf nicht „Wortlaut“ heißen; was ausgelassen wird, kann die Einschränkung sein. Und eine Auslegung, die jemandem ein bestehendes Recht nimmt, ist eine Frage an Lino und keine Entscheidung.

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

### Selbstabnahme (Soll/Ist), Stand Fassung 4

| Soll (Auftrag, Linos Wortlaut) | Ist | Beleg |
|---|---|---|
| Neuer Schritt in `konzept.md` | erledigt | §10, Zeilen 10a–10d in §7 |
| Idee 1: persönlicher Assistent in der Seitenleiste je Nutzer | erledigt | §10.4, `assistent-*` |
| Idee 2: Reiter „Chat“ je Projekt neben Überblick und Deploy, zu Karten nachhaken | erledigt | §10.3, `projekt-chat-*`, `projekt-chat-karte-*` |
| Chat deutlich präsenter: Neues sichtbar, ohne das Projekt zu öffnen | erledigt | §10.10, `neues-*` |
| Variantenvergleich mit Empfehlung | erledigt | §10.2, `varianten-desktop-*` |
| Eine Chat-Engine, zwei Einstiege; #Karte-Verweise; Team (Vaty) sieht alles an einem Ort | erledigt | §10.0, §10.3 |
| EA8FE21C: Karten kommentieren und Aufträge ans Brain, erweiterbar, als entschieden | erledigt | §10.5 |
| EA8FE21C: vorerst unbegrenzt, Vaty voll, keine weiteren Nutzer, Ultra und Pro-Konten | erledigt; welches Abo zuerst, ist als Annahme markiert; späterer Zugang ist Frage 6 | §10.7, `assistent-nicht-frei-*-r4.png` |
| EA8FE21C: Runner aus → „Runner nicht erreichbar“, kein API-Rückfall | erledigt; dass die Frage wartet, ist als Vorschlag markiert | §10.6, `assistent-runner-aus-*` |
| EA8FE21C: chatten darf jeder mit Rolle „Bearbeiten“ | als Auslegung eingearbeitet (Projekt-Chat), nicht als entschieden; Frage 7 | §10.3, §10.8 |
| Rechte je Projekt (Berechtigungskonzept `C10D41E1`) | erledigt | §10.8 |
| Gemeinsame Basis mit Telefonie T2 | erledigt | §10.9 |
| Push | erledigt | §10.10 |
| Apple-App und Web gleichermaßen | erledigt als Entwurf: je Gerät ein Bild, keine Aufnahme der App; Zustände für Apple nur als Text | §10.11, `apple-*` |
| Mockups 390 und 1280 px, hell und dunkel | erledigt | `png/`, 84 Dateien |
| Zustände leer, Laden, Fehler, ohne Rechte, Erfolg | erledigt | §10.12, Inventar |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | vorbereitet; die Fragen stellt das Brain (keine Anmeldung) | diese Datei |
| Konzept-PDF an der Karte | vorbereitet; das Brain hängt `kurzfassung-r4.pdf` an | `kurzfassung-r4.pdf` |
| Nichts gebaut | erledigt | nur `design/` und `docs/` geändert |

Nicht prüfbar in dieser Sitzung: Kartenchat, Anhänge und Fragen an der Karte (keine Anmeldung). Geprüft am Stand r4:
Render-Prüfung (Textkontrast mindestens 4,5 : 1, Überlauf, Verdeckung: 0 Befunde), `check.test.mjs`, die 80 Bilder `-r3` sind
nach dem Neurendern unverändert (git zeigt keine Änderung), Sichtung von PDF-Seite 1 und des neuen Bildes, Konzept-PDF-Regel
(10 Seiten, Entscheidungen als Rückfragen). Nicht erneut einzeln durchgegangen: die Prüflisten Heuristiken und Linos Kritiken K1–K8.

## record_decision

- Mockups des Chats liegen unter `design/ux-konzept/chat/` (eigene Seite und eigenes Render-Skript), nicht in `wireframes/`, damit die Tafel von Schritt 0 unverändert bleibt.
- Dateinamen der Bilder und des PDF tragen die Fassung (`render.mjs`: `REV`, je Ansicht `REV_OF`, PDF `PDF_REV`), weil an der Karte ältere Fassungen hängen.
- Linos Entscheidungen vom 3.12.2026 (`EA8FE21C`): Assistent nur über den Runner, vorerst keine Begrenzung, Befugnisse „kommentieren und Aufträge ans Brain“, Assistent nur für Lino und Vaty. Die Schreibrolle im Projekt-Chat ist noch offen (Frage 7).
