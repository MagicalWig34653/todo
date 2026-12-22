# Karte „Gestaltung der ganzen App“ und Unterkarten

Vorlage zum Anlegen in Todolino (Projekt Todolino). Stand 22.12.2026.

## Hauptkarte

- **externalKey:** `orch/todolino-app-design`
- **Titel:** Todolino: Gestaltung der ganzen App
- **Ablauf:** Lino öffnet Todolino im Browser und sieht in allen Bereichen dieselbe Gestaltung.
- **DoD:** Grundlage in `main` (Regeln: [GESTALTUNG.md](../../GESTALTUNG.md)); alle Unterkarten abgenommen.

## Gilt für jede Unterkarte

- Startet erst, wenn die Grundlage in `main` ist. Regeln: [GESTALTUNG.md](../../GESTALTUNG.md). Nur Gestaltung, keine neue
  Funktion, keine geänderte Navigation (außer in der Menü-Karte, dort nur Aussehen).
- **Vor dem Start mit dem UX-Umbau abgleichen** (Karten `24840C75`, `733F32EF`, `CA6A7FE4`, `3FA84340`, `EDFD397E`): Baut
  eine davon dieselbe Seite um, wird die Gestaltung in deren Umbau mitgemacht (oder diese Karte wartet). Keine Seite wird
  zweimal umgebaut. Konzept dazu: `design/ux-konzept/konzept.md` §7.
- **DoD jeder Unterkarte:** Test zuerst rot, dann grün; E2E-Test des Ablaufs; Bilder hell und dunkel, 390 px und Desktop,
  an der Karte; Zustände leer, Fehler, Laden, ohne Rechte angesehen; kein Querscrollen bei 320 und 390 px; CI grün in
  `main`; kein Deploy. Code englisch, Texte deutsch.

## Unterkarten

| externalKey | Titel | Ablauf | Umfang | UX-Umbau, der dieselbe Seite berührt |
|---|---|---|---|---|
| `orch/todolino-app-design/menu` | Gestaltung: Menü und Rahmen | Lino öffnet Todolino und sieht Seitenleiste, Kopfzeile und Handy-Leiste wie im Zielbild | Schwebende Flächen auf `canvas`, Gruppen mit `label-mono` in der Seitenleiste, aktiver Eintrag, Tableiste, Konto-Menü, Anmelde- und Einrichtungsseiten | Schritt 3 (Navigation) ist fertig; nichts neu ordnen |
| `orch/todolino-app-design/board` | Gestaltung: Board und Listen | Lino öffnet ein Projekt und sieht Spalten, Karten und Zeilen wie im Zielbild | Projektkopf, Board, Listen, Aufgabenzeilen, Chips, Aufgaben, Suche, Kalender | Schritt 5 (Projektkopf und Seitenpanel), Schritte 8/9 (Zeitleiste) |
| `orch/todolino-app-design/card` | Gestaltung: Karte | Lino öffnet eine Karte und sieht das Kartenfenster wie im Zielbild | Kartenfenster, Reiter, Kommentare, Anhänge, Fragen und Reviews darin | Schritt 2 ist fertig |
| `orch/todolino-app-design/settings` | Gestaltung: Einstellungen | Lino öffnet die Einstellungen und sieht Seiten, Felder und Schalter wie im Zielbild | Alle 10 Seiten samt Verwaltung und Deploy-Seiten | Schritt 6 (`CA6A7FE4`) ist fertig; Aufteilung bleibt |
| `orch/todolino-app-design/for-you` | Gestaltung: Für dich | Lino öffnet „Für dich“ und erkennt Fragen, Reviews und Neuigkeiten in der neuen Gestaltung | Für dich, Jetzt, Aktivität, Brain, Chat | Schritt 4 (Für dich als Zentrale): zuerst klären, dann in einem Umbau |
| `orch/todolino-app-design/pipeline` | Gestaltung: Pipeline und Auswertungen | Lino öffnet Pipeline, Plätze und Kosten und sieht Stationen und Zahlen in der neuen Gestaltung | Pipeline, Plätze, Kosten; Punktziffern (`font-dot`) und `DotMeter` | keiner bekannt |
| `orch/todolino-app-design/swift` | Gestaltung: Apple-App | Lino öffnet die App auf iPhone, iPad und Mac und sieht dieselben Farben, Schriften und Bausteine wie im Web | Repo todo-apple: Tokens aus `tokens.css` als Swift-Tokens, Schriften mit Lizenz, Bausteine, dann die Bereiche | Erst nach den Web-Unterkarten; kein TestFlight-Upload ohne Lino |

Reihenfolge: Menü, Board, Karte, Einstellungen, Für dich und Pipeline laufen parallel (getrennte Dateien); Apple danach.

Nicht Teil dieser Karte: Übersicht mit Widgets (Karte `6D4BB1C9`, baut auf den Tokens der Grundlage auf, keine zweiten
Schriften oder Farben) und das Logo (eigener Auftrag).
