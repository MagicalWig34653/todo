# Noch auf Todolino nachzutragen (Karte `8085EBED`)

Die Todolino-Verbindung war in der Konzeptsitzung (3.12.2026) nicht angemeldet. Die Texte unten sind noch **nicht** auf dem Board;
das Brain trägt sie ein. Seitenangaben beziehen sich auf [kurzfassung.pdf](kurzfassung.pdf).

## Anhänge an `8085EBED`

- `kurzfassung.pdf` (9 Seiten, Kurzfassung für Lino)
- Mockups Seitenleisten-Assistent: `png/assistent-desktop-hell.png`, `png/assistent-desktop-dunkel.png`, `png/assistent-handy-hell.png`, `png/assistent-handy-dunkel.png`
- Mockups Projekt-Reiter Chat: `png/projekt-chat-desktop-hell.png`, `png/projekt-chat-desktop-dunkel.png`, `png/projekt-chat-handy-hell.png`, `png/projekt-chat-handy-dunkel.png`
- Erfolgsfälle: `png/assistent-erfolg-desktop-hell.png`, `png/assistent-erfolg-handy-dunkel.png`, `png/projekt-chat-karte-desktop-hell.png`, `png/projekt-chat-karte-handy-dunkel.png`
- Varianten: `png/varianten-desktop-hell.png`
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
- (a, empfohlen) Eigener Mac, falls gekoppelt und erreichbar, sonst Online-Dienst (Claude-API) mit Kontingent; gebaut wird zuerst der Online-Dienst
- (b) Nur Online-Dienst für alle
- (c) Nur über den eigenen Mac (andere Nutzer haben dann keinen Assistenten)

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
Kurzfassung Seite 8.
- (a, empfohlen) Nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar
- (b) Jede neue Nachricht im Projekt-Chat
- (c) Keine Mitteilungen, nur Zähler

### 8 Soll der Assistent im Projekt-Chat mit „@Assistent“ ansprechbar sein?
Kurzfassung Seite 8.
- (a, empfohlen) Später, nicht in der ersten Fassung
- (b) Gleich mit; es zahlt das Konto, das fragt
- (c) Nie, der Assistent bleibt privat

## request_review an Lino (nach den Fragen)

Konzept „Chat sichtbarer machen“ ist fertig: bitte die Kurzfassung (9 Seiten) ansehen und die acht Fragen beantworten.
- Neu: UX-Konzept §10, 14 Ansichten als Mockups (Handy und Computer, hell und dunkel), Variantenvergleich
- Geprüft: Bilder einzeln angesehen, Render-Prüfung 0 Befunde (Kontrast, Überlauf), `check.test.mjs` grün
- Ansehen: Seite 3 (Reiter „Chat“) und Seite 5 (Assistent mit Vorschlag)
- Offen: nichts gebaut; Umsetzung erst nach deinen Antworten (Schritte 10a–10d)

## post_progress auf `8085EBED`

1. Auftrag, UX-Konzept und Abnahme-Prüflisten gelesen; Ist-Stand Chat am Code belegt (Kartenchat, Projekt-Kommentare, Brain-Kanal, kein Gelesen-Stand).
2. Mockups gebaut: 14 Ansichten × Handy/Computer × hell/dunkel (56 Bilder) plus Variantentafel; Render-Prüfung 0 Befunde.
3. UX-Konzept §10 geschrieben (Varianten, Empfehlung, Abgrenzung Brain, Laufzeit, Kontingent, Rechte, T2, Push, Apple, Zustände); Kurzfassung als PDF (9 Seiten).
4. Fertig, Commit siehe STATUS „Nachtrag 03.12.2026 (9)“. Selbstabnahme (Soll/Ist) unten.
   Lehre: Die erste PDF-Fassung hatte 14 statt höchstens 10 Seiten, weil Handybilder in voller Spaltenbreite eine Seite füllen; Bildbreiten für das PDF gleich festlegen und die Seitenzahl im Skript prüfen. Ohne Todolino-Anmeldung liegen Fragen und Review als Datei im Repo, das kostet eine Runde beim Brain.

### Selbstabnahme (Soll/Ist)

| Soll (Auftrag, Linos Wortlaut) | Ist | Beleg |
|---|---|---|
| Neuer Schritt in `konzept.md` | erledigt | §10, Zeilen 10a–10d in §7 |
| Idee 1: persönlicher Assistent in der Seitenleiste je Nutzer | erledigt | §10.4, `assistent-*` |
| Idee 2: Reiter „Chat“ je Projekt neben Überblick und Deploy, zu Karten nachhaken | erledigt | §10.3, `projekt-chat-*`, `projekt-chat-karte-*` |
| Variantenvergleich mit Empfehlung | erledigt | §10.2, `varianten-desktop-*` |
| Eine Chat-Engine, zwei Einstiege; #Karte-Verweise; Team (Vaty) sieht alles an einem Ort | erledigt | §10.0, §10.3 |
| Abgrenzung Assistent / Brain / Agenten; was darf der Chat auslösen | erledigt | §10.5 |
| Kosten und Kontingent je Nutzer | erledigt | §10.6, §10.7 |
| Runner auf dem Mac oder API, Rückfall bei Mac aus (Karte `A3402FAD`) | erledigt | §10.6, `assistent-mac-aus-*` |
| Rechte je Projekt (Berechtigungskonzept `C10D41E1`) | erledigt | §10.8, `projekt-chat-nur-lesen-*`, `assistent-nicht-frei-*` |
| Gemeinsame Basis mit Telefonie T2 | erledigt | §10.9 |
| Push | erledigt | §10.10 |
| Apple-App und Web gleichermaßen | teilweise: beschrieben, keine eigenen Apple-Mockups | §10.11 |
| Mockups 390 und 1280 px, hell und dunkel | erledigt | `png/`, 58 Dateien |
| Zustände leer, Laden, Fehler, ohne Rechte, Erfolg | erledigt | §10.12, Inventar |
| Offene Entscheidungen als Fragen, Empfehlung zuerst | vorbereitet, nicht am Board (keine Anmeldung) | diese Datei |
| Konzept-PDF an der Karte | vorbereitet, nicht an der Karte (keine Anmeldung) | `kurzfassung.pdf` |
| Nichts gebaut | erledigt | nur `design/` und `docs/` geändert |

Nicht prüfbar in dieser Sitzung: Anhänge und Fragen an der Karte (keine Anmeldung). Prüfdurchgänge: Heuristiken, Zustände, Wording,
Barrierefreiheit (Kontrast berechnet im Render-Skript, mindestens 4,5 : 1; „neu“ immer als Wort) und Linos Kritiken K1–K8 durchgegangen;
behoben wurden dabei: Handy-Bildunterschriften sprachen vom Computer, neue Karte stand in der falschen Spalte, toter Knopf
„Neues Gespräch“ im Zustand „nicht freigeschaltet“.

## record_decision

- Mockups des Chats liegen unter `design/ux-konzept/chat/` (eigene Seite und eigenes Render-Skript), nicht in `wireframes/`, damit die Tafel von Schritt 0 unverändert bleibt.
- Die Kurzfassung liegt als PDF im Repo, weil ohne Anmeldung nichts an die Karte gehängt werden konnte.
