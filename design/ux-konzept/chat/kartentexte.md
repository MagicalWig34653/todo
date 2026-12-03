# Noch auf Todolino nachzutragen (Karte `8085EBED`)

Endstand Fassung 3 (r3) nach der zweiten Abnahme „Needs changes“, 3.12.2026. Die Todolino-Verbindung war in allen drei
Konzeptsitzungen nicht angemeldet. **Die Fragen stellt das Brain an die Karte**, ebenso Review, Fortschritt und Anhänge.
Seitenangaben beziehen sich auf [kurzfassung-r3.pdf](kurzfassung-r3.pdf) (10 Seiten).

Linos Entscheidungen aus dem Kartenchat (Kommentar `EA8FE21C`, 3.12., 20:54) sind eingearbeitet und stehen nicht mehr als Frage
hier. Ihren Wortlaut kennt diese Sitzung nur aus dem Abnahmebericht des Brain, nicht aus Todolino selbst.

## Anhänge an `8085EBED`

Gültig ist nur, was auf `-r3` endet. Alle Anhänge ohne diese Endung (59 aus Runde 1, 83 aus Runde 2, darunter zwei gleichnamige
Kurzfassungen) sind überholt und können von der Karte entfernt werden.

- `kurzfassung-r3.pdf` (10 Seiten, Kurzfassung für Lino)
- 84 Bilder `png/*-r3.png`; vollständige Liste mit „Hier prüfen“: [inventar.md](inventar.md)
- Nicht mehr vorhanden, weil von Lino ausgeschlossen: `assistent-mac-aus-*`, `assistent-mac-aus-online-*`, `assistent-kontingent-*`
- Neu: `assistent-runner-aus-*`, `assistent-abo-limit-*`, `assistent-kommentar-*`

## ask_question an `8085EBED` (fünf Fragen, Empfehlung zuerst)

Nicht mehr gefragt, weil entschieden: Laufzeit (nur Runner), Begrenzung (vorerst keine), Befugnisse (kommentieren und Aufträge
ans Brain), Schreibrolle („Bearbeiten“). Zurückgestellt ohne Frage: „@Assistent“ im Projekt-Chat.

### 1 Welche Variante für den Chat? (blockiert die Umsetzung)
Kurzfassung Seite 2.
- (a, empfohlen) Beides auf einem gemeinsamen Chat-Kern: zuerst Reiter „Chat“ im Projekt, danach der Assistent in der Seitenleiste
- (b) Nur der Reiter „Chat“ im Projekt
- (c) Nur der Assistent in der Seitenleiste
- (d) „Chat“ als sechster Hauptbereich

### 2 Ersetzt der Reiter „Chat“ den geplanten Kopfknopf „Chat“ und den Kommentar-Dialog?
Kurzfassung Seite 3. Ändert UX-Konzept §4 (Schritt 5).
- (a, empfohlen) Ja, der Reiter ist der eine Ort; `/comments` leitet um
- (b) Nein, Projekt-Kommentare bleiben im Projekt-Panel, der Reiter zeigt nur Kartengespräche

### 3 Aufträge ans Brain von anderen Personen als dir: gleich starten oder erst nach deiner Freigabe?
Kurzfassung Seite 5. Du hast entschieden, dass der Chat Aufträge ans Brain geben darf; offen ist nur dieser Punkt.
- (a, empfohlen) Erst nach deiner Freigabe (Bestätigungsanfrage an dich), deine eigenen Aufträge starten sofort
- (b) Alle Aufträge starten sofort, das Brain fragt nur bei Unklarheit zurück
- (c) Freigabe nur bei Aufträgen, die Code ändern

### 4 Darf der Assistent Kundenprojekte lesen?
Kurzfassung Seite 7. Bezug Berechtigungskonzept `C10D41E1`. Auch über das Abo gehen Kartentexte an Anthropic.
- (a, empfohlen) Je Projekt abschaltbar; für Kundenprojekte zunächst aus, eigene Projekte an
- (b) Für alle Projekte an
- (c) Nur eigene Projekte, Team- und Kundenprojekte nie

### 5 Welche Mitteilungen schickt der Chat?
Kurzfassung Seite 8, Zahlen „n neu“ Seite 4.
- (a, empfohlen) Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar
- (b) Jede neue Nachricht im Projekt-Chat
- (c) Keine Mitteilungen, nur „n neu“ am Projekt und in „Für dich“

## request_review an Lino (nach den Fragen)

Konzept „Chat sichtbarer machen“ ist fertig: bitte die Kurzfassung r3 (10 Seiten) ansehen und die fünf Fragen beantworten.
- Neu: deine vier Entscheidungen sind eingearbeitet (Seite 1); Hinweis „Runner nicht erreichbar“, keine Begrenzung, Aufträge ans Brain
- Geprüft: 84 Bilder, Render-Prüfung 0 Befunde (Kontrast, Überlauf), `check.test.mjs` 6 von 6 grün
- Ansehen: Seite 5 (Assistent mit Auftrag ans Brain), Seite 6 (Runner nicht erreichbar), Seite 4 (Neues ohne Projekt öffnen)
- Offen: nichts gebaut; Umsetzung erst nach deinen Antworten (Schritte 10a–10c); Annahmen sind auf Seite 6 benannt

## post_progress auf `8085EBED`

1. Auftrag, UX-Konzept und Abnahme-Prüflisten gelesen; Ist-Stand Chat am Code belegt (Kartenchat, Projekt-Kommentare, Brain-Kanal, kein Gelesen-Stand).
2. Mockups gebaut, UX-Konzept §10 geschrieben, Kurzfassung als PDF.
3. Runde 2: Zahlen „n neu“ außerhalb des Projekts, Apple-Bilder, Rückfrage des Agenten als eigener Kasten, frühere Gespräche, Seitenleiste markiert nur einen Ort.
4. Fassung 3: Linos Entscheidungen aus `EA8FE21C` eingearbeitet (nur Runner, keine Begrenzung, kommentieren und Aufträge ans Brain, Rolle „Bearbeiten“); Fragen von acht auf fünf gekürzt; alle Dateien enden auf `-r3`.
   Lehre: Ohne Anmeldung sieht die Sitzung den Kartenchat nicht. Eine Entscheidung, die während der Arbeit dort eintrifft, geht verloren und kostet eine ganze Runde. Vor dem Abschluss eines Konzepts den Kartenchat lesen oder vom Brain ausdrücklich den Stand der Kommentare geben lassen.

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

### Selbstabnahme (Soll/Ist), Stand Fassung 3

| Soll (Auftrag, Linos Wortlaut) | Ist | Beleg |
|---|---|---|
| Neuer Schritt in `konzept.md` | erledigt | §10, Zeilen 10a–10d in §7 |
| Idee 1: persönlicher Assistent in der Seitenleiste je Nutzer | erledigt | §10.4, `assistent-*` |
| Idee 2: Reiter „Chat“ je Projekt neben Überblick und Deploy, zu Karten nachhaken | erledigt | §10.3, `projekt-chat-*`, `projekt-chat-karte-*` |
| Chat deutlich präsenter: Neues sichtbar, ohne das Projekt zu öffnen | erledigt | §10.10, `neues-*` |
| Variantenvergleich mit Empfehlung | erledigt | §10.2, `varianten-desktop-*` |
| Eine Chat-Engine, zwei Einstiege; #Karte-Verweise; Team (Vaty) sieht alles an einem Ort | erledigt | §10.0, §10.3 |
| EA8FE21C: Karten kommentieren und Aufträge ans Brain, erweiterbar, als entschieden | erledigt | §10.5 |
| EA8FE21C: vorerst unbegrenzt, Vaty voll, Ultra und Pro-Konten | erledigt; welches Abo zuerst, ist als Annahme markiert | §10.7 |
| EA8FE21C: Runner aus → „Runner nicht erreichbar“, kein API-Rückfall | erledigt; dass die Frage wartet, ist als Vorschlag markiert | §10.6, `assistent-runner-aus-*` |
| EA8FE21C: chatten darf jeder mit Rolle „Bearbeiten“ | erledigt; Auslegung „Kommentieren liest nur mit“ steht in §10.3 | §10.3, §10.8 |
| Rechte je Projekt (Berechtigungskonzept `C10D41E1`) | erledigt | §10.8 |
| Gemeinsame Basis mit Telefonie T2 | erledigt | §10.9 |
| Push | erledigt | §10.10 |
| Apple-App und Web gleichermaßen | erledigt als Entwurf: je Gerät ein Bild, keine Aufnahme der App; Zustände für Apple nur als Text | §10.11, `apple-*` |
| Mockups 390 und 1280 px, hell und dunkel | erledigt | `png/`, 84 Dateien |
| Zustände leer, Laden, Fehler, ohne Rechte, Erfolg | erledigt | §10.12, Inventar |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | vorbereitet; die Fragen stellt das Brain (keine Anmeldung) | diese Datei |
| Konzept-PDF an der Karte | vorbereitet; das Brain hängt `kurzfassung-r3.pdf` an | `kurzfassung-r3.pdf` |
| Nichts gebaut | erledigt | nur `design/` und `docs/` geändert |

Nicht prüfbar in dieser Sitzung: Kartenchat, Anhänge und Fragen an der Karte (keine Anmeldung). Geprüft am Stand r3:
Render-Prüfung (Textkontrast mindestens 4,5 : 1, Überlauf, Verdeckung: 0 Befunde), `check.test.mjs`, Suche nach den gestrichenen
Wörtern (Online-Dienst, Kontingent, „Karte anlegen“ als Befugnis) in Konzept §10, PDF-Quelle und Mockups, Sichtung von vier
Bildern und der PDF-Seiten 1 und 5. Nicht erneut einzeln durchgegangen: die Prüflisten Heuristiken und Linos Kritiken K1–K8.

## record_decision

- Mockups des Chats liegen unter `design/ux-konzept/chat/` (eigene Seite und eigenes Render-Skript), nicht in `wireframes/`, damit die Tafel von Schritt 0 unverändert bleibt.
- Dateinamen der Bilder und des PDF tragen die Fassung (`-r3`, gesetzt in `render.mjs` als `REV`), weil an der Karte ältere Fassungen hängen.
- Linos Entscheidungen vom 3.12.2026 (`EA8FE21C`): Assistent nur über den Runner, vorerst keine Begrenzung, Befugnisse „kommentieren und Aufträge ans Brain“, Schreibrolle „Bearbeiten“.
