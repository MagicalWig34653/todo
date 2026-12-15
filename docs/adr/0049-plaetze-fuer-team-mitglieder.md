# ADR 0049: Plätze für Team-Mitglieder

Status: angenommen (Karte `EF38C247`, 03.12.2026). Folge von ADR 0047; Grundlage ist das Kapitel „Wer sieht die Plätze?“ des Berechtigungskonzepts (`C10D41E1`, `design/berechtigungskonzept/teile/30-plaetze.html`, Entscheidungen P1 bis P3 und die Präzisierung zu P2 vom 03.12.).

## Kontext

ADR 0047 machte den Platz-Schnappschuss „nur für das schreibende Konto lesbar“. Das war die Vorsicht des ersten Schritts. Vaty (Mitglied in Linos Team LAB) sah dadurch eine leere Seite ohne Erklärung. Die Plätze sollen für Team-Mitglieder sichtbar werden, ohne dass über Projekte, die das Mitglied nicht lesen darf, etwas durchsickert.

## Entscheidung

Ersetzt in ADR 0047 den Satz „Der Schnappschuss gehört dem schreibenden Konto und ist nur dort lesbar“. Schreiben (`PUT /v1/seats`, `report_seats`) bleibt beim eigenen Konto.

- **Wer sieht fremde Plätze:** angenommene Mitglieder eines Teams, in dem auch der Eigentümer angenommenes Mitglied ist und für das der Eigentümer die Sichtbarkeit eingeschaltet hat. Ohne eigene Einstellung gilt (P1): Teams, die der Eigentümer verwaltet (`is_admin`), sehen sie; die übrigen nicht. Der Eigentümer schaltet je Team um (`PUT /v1/seats/visibility`, Tabelle `seat_visibility`, eine Zeile je Konto und Team). Offene Einladungen zählen nicht; wer das Team verlässt, sieht bei der nächsten Abfrage nichts mehr.
- **Der Server filtert.** `GET /v1/seats` und MCP `get_seats` liefern zusätzlich `shared` (je Eigentümer: Name, Team, Zählung, Zeitpunkt, `stale`, gefilterte Plätze) und für den Eigentümer `visibleTo`. Ein geteilter Platz trägt nur: Platzname, Art, Zustand, `blockCategory` und – nur wenn das Mitglied das Projekt jetzt lesen darf – Projekt und Karte aus der Datenbank sowie `since`, `deadline`, `lastSign`. Sonst `otherProject: true` ohne Projekt- und Karten-IDs.
- **Namen kommen aus Todolino:** Projektname und Kartentitel liest der Server bei jeder Abfrage aus der eigenen Datenbank (Karte nur, wenn sie zum Projekt gehört). Die Anzeigetexte des Brain (`project`, `card`, `job`, `tags`, `blockReason`, Kopf) gehen nie an Mitglieder.
- **Sperrgrund als festes Wort (P2):** `blockCategory` ∈ `weeklyGoal`, `timeWindow`, `machineLoad`, `disk`, `other`. Zuordnung: „Wochenziel“ → weeklyGoal, „5-h-Fenster“ → timeWindow, „Maschine belastet“ → machineLoad, „Platte“ → disk, alles andere → other.
- **Platzname:** weitergegeben nur in der Form `<Art>-<Nummer>` passend zur Art (`claude-2`, `codex-1`), sonst „Platz n“ (Position unter den geteilten Plätzen).
- **Sofort-Platz:** für Mitglieder nicht sichtbar (entschieden mit Karte `0812C8D9`, Ergänzung unten).
- **Kopf (P3):** Ampel, Kontingent, Codex, Reset und Hinweis nur für den Eigentümer; Mitglieder bekommen nur die Zählung.
- **Verbindungen:** MCP `get_seats` zeigt, was die Person sieht, und davon nur Projekte, die der Verbindung erlaubt sind; andere erscheinen als `otherProject`.
- **Fremde** bekommen `shared: []` – nicht unterscheidbar von „es gibt keine Plätze“.
- **Live:** Schnappschuss und Sichtbarkeit ändern das Live-Token; offene Seiten der Mitglieder laden neu.

## Nicht Teil dieses Schritts

- Knopf „Zugriff anfragen“ auf der Kachel „Anderes Projekt“ (zweite Stufe, allgemeiner Baustein aus Kapitel 5).
- Karten 2 und 3 des Konzepts (Klartext statt Forbidden, Sonderregeln/Papierkorb).
- Apple-Oberfläche.

## Folgen

Additiv: `contracts/seats.yaml` 1.1.0 (neue Felder `shared`, `visibleTo`, neuer Endpunkt `PUT /v1/seats/visibility`), neue Tabelle `seat_visibility` (Migration `CreateSeatVisibility`). Bestehende Clients lesen `snapshot` unverändert.

## Nachtrag 04.12.2026 (Karte 42EBA1D0, Lino 14:25; `contracts/seats.yaml` 1.5.0)

Bei Projekten, die das Mitglied (und über MCP die Verbindung) lesen darf, trägt ein belegter Platz jetzt das Lagebild: `activity` (sonst der Satz aus `job`), `verdict`, `history`, `waitingFor`. Für alle anderen Projekte bleibt es bei „Belegt“ ohne Text. Kopf, Tags, `blockReason`, Aufträge (`orders`), `idleWithWork`, `verdicts` und Prüfer sieht weiterhin nur der Besitzer.

## Ergänzung 04.12.2026: Sofort-Platz von Hand vergeben (Karte `0812C8D9`)

Lino: „Mir fehlt noch bisschen mein manueller Platz den ich vergeben kann. Muss auch nicht per drag and drop sein.“

- **Vergabe per Knopf und Suche**, kein Drag-and-drop. Ein Weg für Maus, Tastatur, Bildschirmleser und Handy.
- **Jedes Konto vergibt nur seinen eigenen Sofort-Platz**, genau eine Karte (eine neue ersetzt die alte). Nötig: gemeldete Plätze (sonst startet niemand), Schreibrecht an der Karte, Karte nicht erledigt.
- **Mitglieder sehen weder Platz noch Vergabe.**
- **Nur Menschen vergeben:** `PUT/DELETE /v1/seats/instant` ist REST, kein MCP-Werkzeug. Das Brain liest `instant` über `get_seats`.
- **Erfüllt durch die Meldung:** meldet `report_seats` einen Platz `instant`, `running` mit dieser Karte (oder ist die Karte erledigt), löscht der Server die Vergabe (Tabelle `seat_assignments`, Migration `CreateSeatAssignments`, `contracts/seats.yaml` 1.4.0, Handbuch 1.79.0).
- **Neben der Warteschlange (`15E7AF83`):** Der Sofort-Platz trägt nur eines. Eine vorgemerkte `startNow`-Karte aus der Warteschlange und eine Karte von Hand schließen sich aus, belegt oder gesperrt nimmt er nichts an (`409 instant_busy`). Der Kasten der Warteschlange zeigt die Karte von Hand als „Vergeben“.
- **Offen (Orchestrator, Karte `08F8989E`, Stand 05.12.: nicht gebaut):** Das Brain meldet noch keinen Sofort-Platz und holt `instant` nicht ab, eine Vergabe startet also nichts. Die Kachel sagt das („Noch holt das Brain vergebene Karten nicht selbst ab“). **Wer `08F8989E` baut, ändert `seats.instant.hint` und `seats.instant.waiting` in `web/src/lib/i18n/de-seats.ts` mit.**
- **Ein Wort für den Zustand:** „Gewählt“. Nicht „vergeben“ (Abnahme R2: so heißt auf derselben Seite, was das Brain an einen Lauf gegeben hat) und nicht „wartet“ (Abnahme R3: das steht schon für Warteschlange und Prüfurteil). Die Karte zählt weder als belegt noch als frei, die Summenzeile nennt sie als „1 Karte gewählt“, das Lagebild zählt sie nicht.
- **Gesperrter freier Platz:** sagt, dass eine Wahl erst wieder geht, wenn das Brain ihn freigibt. Einen Zeitpunkt kennt der Vertrag nicht.
- **Auswahl ohne Eingabe:** die offenen Karten (Status „offen“), zuletzt geänderte zuerst, höchstens acht (Abnahme R3: die Reihenfolge der internen ID wirkte zufällig). Dafür `GET /v1/search?sort=recent` (Vertrag `discovery.yaml` 1.1.0): nur Aufgaben, `updatedAt` absteigend, eine Seite ohne Cursor; die Suche mit Eingabe sortiert genauso.
- **Ablehnen mit Grund (Brain):** ohne neues Feld. Das Brain meldet den Platz `instant` als `blocked` mit `blockReason`; die Kachel zeigt den Grund, „startet aber nicht“ und „Zurücknehmen“.
- **Selbst entschieden, von Lino oder Brain noch nicht bestätigt** (Rückfrage der Karte „Offen vor dem Bau“): genau eine Karte je Konto; laufende Arbeit wird nicht abgebrochen; ein belegter oder gesperrter Platz nimmt nichts an.

