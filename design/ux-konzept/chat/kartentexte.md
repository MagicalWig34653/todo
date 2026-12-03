# Noch auf Todolino nachzutragen (Karte `8085EBED`)

Endstand nach Runde 2 (Abnahme „Needs changes“, 3.12.2026). Die Todolino-Verbindung war in beiden Konzeptsitzungen nicht
angemeldet. **Die Fragen stellt das Brain an die Karte**, ebenso Review, Fortschritt und Anhänge; im Konzept und im PDF steht
deshalb nirgends mehr, sie lägen schon dort. Seitenangaben beziehen sich auf [kurzfassung.pdf](kurzfassung.pdf) (10 Seiten).

## Anhänge an `8085EBED`

- `kurzfassung.pdf` (10 Seiten, Kurzfassung für Lino; ersetzt die Fassung mit 9 Seiten)
- Mockups Seitenleisten-Assistent: `png/assistent-desktop-hell.png`, `png/assistent-desktop-dunkel.png`, `png/assistent-handy-hell.png`, `png/assistent-handy-dunkel.png`
- Mockups Projekt-Reiter Chat: `png/projekt-chat-desktop-hell.png`, `png/projekt-chat-desktop-dunkel.png`, `png/projekt-chat-handy-hell.png`, `png/projekt-chat-handy-dunkel.png`
- Erfolgsfälle: `png/assistent-erfolg-desktop-hell.png`, `png/assistent-erfolg-handy-dunkel.png`, `png/projekt-chat-karte-desktop-hell.png`, `png/projekt-chat-karte-handy-dunkel.png`
- Varianten: `png/varianten-desktop-hell.png`
- Neu in Runde 2: Neues außerhalb des Projekts `png/neues-fuer-dich-*`, `png/neues-projekte-handy-*`; Apple-App `png/apple-iphone-chat-*`, `png/apple-iphone-assistent-*`, `png/apple-ipad-chat-*`, `png/apple-mac-assistent-*`; frühere Gespräche `png/assistent-gespraeche-*`; Mac aus nach der Wahl `png/assistent-mac-aus-online-*`; keine Verbindung `png/projekt-chat-offline-*`
- Alle übrigen Bilder der Web-App sind neu gerendert (Seitenleiste, Rahmen der Zweitknöpfe) und ersetzen die Anhänge aus Runde 1
- Vollständiges Inventar (Zustand | Bild): [inventar.md](inventar.md)

## ask_question an `8085EBED` (acht Fragen, Empfehlung zuerst)

### 1 Welche Variante für den Chat? (blockiert die Umsetzung)
Kurzfassung Seite 2.
- (a, empfohlen) Beides auf einem gemeinsamen Chat-Kern: zuerst Reiter „Chat“ im Projekt, danach der Assistent in der Seitenleiste
- (b) Nur der Reiter „Chat“ im Projekt
- (c) Nur der Assistent in der Seitenleiste
- (d) „Chat“ als sechster Hauptbereich

### 2 Worüber läuft der Assistent?
Kurzfassung Seite 6. Bezug Karte `A3402FAD`.
- (a, empfohlen) Eigener Mac; ist er aus, fragt der Assistent jedes Mal: warten oder über den Online-Dienst (Claude-API) antworten, das zählt aufs Kontingent. Gebaut wird zuerst der Online-Dienst
- (b) Eigener Mac; ist er aus, lieber warten statt Online-Dienst (Antwort kommt, sobald der Mac da ist; andere Nutzer ohne Mac haben dann keinen Assistenten)
- (c) Eigener Mac; ist er aus, ohne Nachfrage über den Online-Dienst
- (d) Nur Online-Dienst für alle

### 3 Kontingent für andere Nutzer (z. B. Vaty)?
Kurzfassung Seite 7.
- (a, empfohlen) Assistent aus, bis du ihn je Konto einschaltest; Start mit 5 € im Monat je Konto, harte Obergrenze für die Instanz
- (b) Alle Konten bekommen von Anfang an 5 € im Monat
- (c) Andere Nutzer bekommen keinen Assistenten, nur den Reiter „Chat“

### 4 Was darf der Assistent auslösen?
Kurzfassung Seite 5.
- (a, empfohlen) Lesen und antworten; Karte, Kommentar, Rückfrage und Planung nur als Vorschlag mit Bestätigung; Aufträge an Agenten nur als Entwurf an der Karte
- (b) Nur lesen und antworten
- (c) Wie (a), zusätzlich darf er für den Projekteigentümer Aufträge direkt starten

### 5 Ersetzt der Reiter „Chat“ den geplanten Kopfknopf „Chat“ und den Kommentar-Dialog?
Kurzfassung Seite 3. Ändert UX-Konzept §4 (Schritt 5).
- (a, empfohlen) Ja, der Reiter ist der eine Ort; `/comments` leitet um
- (b) Nein, Projekt-Kommentare bleiben im Projekt-Panel, der Reiter zeigt nur Kartengespräche

### 6 Online-Dienst und Kundenprojekte?
Kurzfassung Seite 7. Bezug Berechtigungskonzept `C10D41E1`.
- (a, empfohlen) Je Projekt abschaltbar; für Team- und Kundenprojekte zunächst aus, eigene Projekte an
- (b) Für alle Projekte an, nur mit Hinweis und Einwilligung je Konto
- (c) Online-Dienst gar nicht, nur über den eigenen Mac

### 7 Welche Mitteilungen schickt der Chat?
Kurzfassung Seite 8, Zahlen „n neu“ Seite 4.
- (a, empfohlen) Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar
- (b) Jede neue Nachricht im Projekt-Chat
- (c) Keine Mitteilungen, nur „n neu“ am Projekt und in „Für dich“

### 8 Soll der Assistent im Projekt-Chat mit „@Assistent“ ansprechbar sein?
Kurzfassung Seite 8.
- (a, empfohlen) Später, nicht in der ersten Fassung
- (b) Gleich mit; es zahlt das Konto, das fragt
- (c) Nie, der Assistent bleibt privat

## request_review an Lino (nach den Fragen)

Konzept „Chat sichtbarer machen“ ist fertig: bitte die Kurzfassung (10 Seiten) ansehen und die acht Fragen beantworten.
- Neu: UX-Konzept §10, 21 Ansichten der Web-App (Handy und Computer, hell und dunkel), 4 der Apple-App, Variantenvergleich
- Geprüft: 84 Bilder, Render-Prüfung 0 Befunde (Kontrast, Überlauf), `check.test.mjs` 6 von 6 grün
- Ansehen: Seite 3 (Reiter „Chat“), Seite 4 (Neues ohne Projekt öffnen), Seite 5 (Assistent), Seite 10 (Apple-App)
- Offen: nichts gebaut; Umsetzung erst nach deinen Antworten (Schritte 10a–10d)

## post_progress auf `8085EBED`

1. Auftrag, UX-Konzept und Abnahme-Prüflisten gelesen; Ist-Stand Chat am Code belegt (Kartenchat, Projekt-Kommentare, Brain-Kanal, kein Gelesen-Stand).
2. Mockups gebaut: 14 Ansichten × Handy/Computer × hell/dunkel (56 Bilder) plus Variantentafel; Render-Prüfung 0 Befunde.
3. UX-Konzept §10 geschrieben (Varianten, Empfehlung, Abgrenzung Brain, Laufzeit, Kontingent, Rechte, T2, Push, Apple, Zustände); Kurzfassung als PDF (9 Seiten).
4. Fertig, Commit siehe STATUS „Nachtrag 03.12.2026 (9)“. Selbstabnahme (Soll/Ist) unten.
   Lehre: Die erste PDF-Fassung hatte 14 statt höchstens 10 Seiten, weil Handybilder in voller Spaltenbreite eine Seite füllen; Bildbreiten für das PDF gleich festlegen und die Seitenzahl im Skript prüfen. Ohne Todolino-Anmeldung liegen Fragen und Review als Datei im Repo, das kostet eine Runde beim Brain.

5. Runde 2 nach Abnahme „Needs changes“: Zahlen „n neu“ außerhalb des Projekts entschieden und gezeigt, Apple-Bilder (iPhone, iPad, Mac), Rückfrage des Agenten als eigener Kasten, Mac aus fragt vor dem Online-Dienst, frühere Gespräche, Seitenleiste markiert nur noch einen Ort; 84 Bilder, PDF 10 Seiten.
   Lehre: Ein Satz wie „liegt an der Karte“ darf erst im Text stehen, wenn es stimmt; was ein anderer noch einträgt, als dessen Aufgabe benennen. Und jede im Text versprochene Anzeige (hier der Zähler in der Seitenleiste) braucht ein Bild, sonst widersprechen sich Text und Mockup.

### Befunde der Abnahme (Runde 2)

| # | Befund | Erledigt durch | Beleg |
|---|---|---|---|
| 1 | Rückfragen fehlen an der Karte, Text behauptet sie | Text sagt jetzt „Die Fragen stellt das Brain an die Karte“; Frage 2 mit „lieber warten statt Online-Dienst“ | PDF S. 1, `konzept.md` §8 Punkt 4 und §10.14, diese Datei |
| 2 | Neues außerhalb des Projekts nicht sichtbar, Widerspruch zu §3 | Regel in §10.10 („n neu“ am Projekt, Summe an „Projekte“, Abschnitt in „Für dich“), §3 angepasst | `neues-fuer-dich-*`, `neues-projekte-handy-*`, PDF S. 4 |
| 3 | Keine Bilder der Apple-App | je Gerät ein Bild der Hauptansicht, hell und dunkel | `apple-iphone-chat-*`, `apple-iphone-assistent-*`, `apple-ipad-chat-*`, `apple-mac-assistent-*`, PDF S. 10 |
| 4 | Rückfrage des Agenten im Kartengespräch nicht erkennbar | eigener Kasten mit „An der Karte beantworten“, Liste zeigt „1 Rückfrage offen“ | `projekt-chat-karte-*`, §10.3 |
| 5 | „Nachrichten werden nicht gesendet“ neben aktivem Senden | Fehler (Server) und „Keine Verbindung“ getrennt; offline wird gesammelt und von selbst gesendet | `projekt-chat-fehler-*`, `projekt-chat-offline-*` |
| 6 | Mac aus: Online-Dienst läuft, bevor man warten kann | erst die Wahl, dann die Antwort; dazu Einstellung „Wenn mein Mac aus ist“ | `assistent-mac-aus-*`, `assistent-mac-aus-online-*`, §10.6 |
| 7 | Kein Weg zu früheren Assistenten-Gesprächen | Knopf „Gespräche“ im Kopf, eigene Ansicht | `assistent-gespraeche-*`, §10.4 |
| 8 | „Assistent“ und Projekt zugleich als gewählt markiert | Assistent ist ein Umschalter („Assistent · geöffnet“), markiert ist nur der Ort | alle `assistent-*-desktop-*` |
| 9 | Fachwörter im PDF | Runner, Tokens, Zwischenspeicher, Vertrag, Vorderseite ersetzt | PDF S. 6, 8 |
| 10 | Kleine Handybilder im PDF | nicht behoben: bei höchstens 10 Seiten bleiben die Handybilder klein; volle Größe an der Karte | offen |
| 11 | Rahmen der Zweitknöpfe zu schwach | eigener, dunklerer Rahmenton; Kontrast nicht nachgemessen | `mockups.html` (`--edge`) |
| 12 | „Neues Gespräch“ über leerem Gespräch, Zeile „Bezieht sich auf“ fehlt | „+ Neu“ fehlt im leeren Gespräch, Zeile steht da | `assistent-leer-*` |

### Selbstabnahme (Soll/Ist), Stand Runde 2

| Soll (Auftrag, Linos Wortlaut) | Ist | Beleg |
|---|---|---|
| Neuer Schritt in `konzept.md` | erledigt | §10, Zeilen 10a–10d in §7 |
| Idee 1: persönlicher Assistent in der Seitenleiste je Nutzer | erledigt | §10.4, `assistent-*` |
| Idee 2: Reiter „Chat“ je Projekt neben Überblick und Deploy, zu Karten nachhaken | erledigt | §10.3, `projekt-chat-*`, `projekt-chat-karte-*` |
| Chat deutlich präsenter: Neues sichtbar, ohne das Projekt zu öffnen | erledigt | §10.10, `neues-*` |
| Variantenvergleich mit Empfehlung | erledigt | §10.2, `varianten-desktop-*` |
| Eine Chat-Engine, zwei Einstiege; #Karte-Verweise; Team (Vaty) sieht alles an einem Ort | erledigt | §10.0, §10.3 |
| Abgrenzung Assistent / Brain / Agenten; was darf der Chat auslösen | erledigt | §10.5, Rückfrage-Kasten in `projekt-chat-karte-*` |
| Kosten und Kontingent je Nutzer | erledigt | §10.6, §10.7 |
| Runner auf dem Mac oder API, Rückfall bei Mac aus (Karte `A3402FAD`) | erledigt | §10.6, `assistent-mac-aus-*`, `assistent-mac-aus-online-*` |
| Rechte je Projekt (Berechtigungskonzept `C10D41E1`) | erledigt | §10.8, `projekt-chat-nur-lesen-*`, `assistent-nicht-frei-*` |
| Gemeinsame Basis mit Telefonie T2 | erledigt | §10.9 |
| Push | erledigt | §10.10 |
| Apple-App und Web gleichermaßen | erledigt als Entwurf: je Gerät ein Bild, keine Aufnahme der App | §10.11, `apple-*` |
| Mockups 390 und 1280 px, hell und dunkel | erledigt | `png/`, 84 Dateien |
| Zustände leer, Laden, Fehler, ohne Rechte, Erfolg | erledigt | §10.12, Inventar |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | vorbereitet; die Fragen stellt das Brain (keine Anmeldung) | diese Datei |
| Konzept-PDF an der Karte | vorbereitet; das Brain hängt die Fassung mit 10 Seiten an | `kurzfassung.pdf` |
| Nichts gebaut | erledigt | nur `design/` und `docs/` geändert |

Nicht prüfbar in dieser Sitzung: Anhänge und Fragen an der Karte (keine Anmeldung). Am neuen Stand wiederholt: Render-Prüfung
(Textkontrast mindestens 4,5 : 1, Überlauf, Verdeckung: 0 Befunde), `check.test.mjs`, Sichtung von rund zehn der 84 Bilder und der
PDF-Seiten 4 und 10. Nicht erneut einzeln durchgegangen: die Prüflisten Heuristiken, Wording und Linos Kritiken K1–K8 (Stand Runde 1).
Offen bleibt Befund 10 (kleine Handybilder im PDF).

## record_decision

- Mockups des Chats liegen unter `design/ux-konzept/chat/` (eigene Seite und eigenes Render-Skript), nicht in `wireframes/`, damit die Tafel von Schritt 0 unverändert bleibt.
- Die Kurzfassung liegt als PDF im Repo, weil ohne Anmeldung nichts an die Karte gehängt werden konnte.
