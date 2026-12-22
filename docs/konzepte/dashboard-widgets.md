# Übersicht mit Widgets (Karte 6D4BB1C9)

Konzept, noch kein Bau. Stand 22.12.2026, geprüft gegen `origin/main` `9914bd4d`. [Als PDF](dashboard-widgets/dashboard-widgets.pdf).

## 1. Kurz

- Die Startseite wird die neue **Übersicht**: Begrüßung mit Datum, darunter Widgets.
- Jede Person blendet Widgets ein und aus, ordnet sie und wählt die Größe (klein, mittel, groß). Das gilt auf allen Geräten.
- Der bisherige „Überblick“ wird ersetzt. Es gibt keine zweite Seite.
- Alle Zahlen und auch die Anordnung sind für Agenten über MCP erreichbar, aus derselben Quelle.
- Statt einer Zeitleiste zeigt ein großes Widget den **Ablauf** (die vorhandene Pipeline).

Offen sind drei Entscheidungen, siehe Abschnitt 8.

## 2. Was es heute schon gibt

| Heute | Kann | Folge für die Übersicht |
|---|---|---|
| „Überblick“ (`/overview`) | Board über alle Projekte mit Filtern und Listenansicht; Reiter „Offene Fragen“, „Reviews“, „Updates“; Lage-Zeile (Konten, Codex, Speicher); Sync-Liste; Summenzeile | wird ersetzt, Verbleib je Funktion in Abschnitt 6 |
| „Pipeline“ (`/pipeline`) | Stationen Bereit bis Im Einsatz mit Aufgaben, aus den gemeldeten Plätzen | Widget „Ablauf“ nutzt dieselben Daten und dieselbe Stationslogik (`pipelineOverview.ts`) |
| „Für dich“ (heutige Startseite) | alles, was auf die Person wartet: Fragen, Reviews, Freigaben, Deploys | bleibt, ist der einzige Ort zum Entscheiden |
| „Aktivität“ (`/activity`) | Verlauf | Widget zeigt nur die letzten Einträge und verlinkt dorthin |
| „Plätze“ (`/seats`) | Plätze und Warteschlange | Widget „Auslastung“ verlinkt dorthin |

Projekte haben **kein Zieldatum**. Termine gibt es an Aufgaben (Fälligkeit) und an Meilensteinen. Darauf bauen die Regeln unten auf.

## 3. So sieht es aus

Die Bilder stammen aus dem [anklickbaren Prototyp](dashboard-widgets/prototype/index.html) (Beispieldaten erfunden). Der Stil (Punktraster-Ziffern, Geist, eigene Farbwerte) folgt Linos Wunsch vom 21.12. 09:22 (Mullion als Anregung, nichts kopiert; Schriften OFL, Lizenztexte beim Prototyp).

**Rechner, hell** – hier prüfen: Ist auf einen Blick klar, was los ist?

![Übersicht am Rechner, hell](dashboard-widgets/desktop-light.png)

**Rechner, dunkel**

![Übersicht am Rechner, dunkel](dashboard-widgets/desktop-dark.png)

**Handy, hell und dunkel** – eine Spalte, der Ablauf als Liste.

<img src="dashboard-widgets/phone-light.png" width="300" alt="Übersicht am Handy, hell"> <img src="dashboard-widgets/phone-dark.png" width="300" alt="Übersicht am Handy, dunkel">

**Anpassen** – hier prüfen: Versteht man die Knöpfe ohne Erklärung? („Aktivität“ ist im Bild ausgeblendet.)

![Anpassen am Rechner](dashboard-widgets/customize-desktop-dark.png)

<img src="dashboard-widgets/customize-phone-light.png" width="300" alt="Anpassen am Handy">

**Neues Konto** – jedes Widget sagt, was fehlt.

![Leere Übersicht](dashboard-widgets/empty-desktop-light.png)

**Laden und Fehler** – links zwei Widgets beim Laden, rechts eines mit Fehler.

![Laden und Fehler](dashboard-widgets/states-desktop-light.png)

## 4. Widgets, Daten, MCP

REST und MCP liefern dieselbe Antwort. „Neu“ heißt: Block `summary.dashboard` in `GET /v1/command-center`, für Agenten in `get_command_center`. Ein eigenes Dashboard-Werkzeug gibt es nicht.

| Widget | Zeigt | Datenquelle (REST) | MCP-Gegenstück | Wenn leer |
|---|---|---|---|---|
| Begrüßung | „Guten Morgen, Name“, Datum, offene und überfällige Aufgaben | `GET /v1/me` (Name); Zahlen neu aus `command-center` | `get_command_center` | „noch keine Aufgaben“ |
| Offene Aufgaben | Zahl, die zwei nächsten, erledigt / in Arbeit / offen | `command-center`: Überfällig-Zahl vorhanden, Rest neu | `get_command_center` | „Keine offenen Aufgaben“ + Aufgabe erstellen |
| Projekte im Plan | „3 von 4 im Zeitplan“, Fortschritt je Projekt | neu: je Projekt erledigt, gesamt, im Plan | `get_command_center` | „Noch keine Projekte“ + Projekt anlegen |
| Auslastung | Agenten im Einsatz, Plätze belegt, nutzbare Claude-Konten, Codex, Speicher, Alter der Meldung | `command-center` (`activeAgents`), `GET /v1/seats`, `GET /v1/system-status` | `get_command_center`, `get_seats`, `get_system_status` | „Noch keine Meldung“ + Plätze einrichten |
| Ablauf | Zahl je Station, wartet auf dich | `GET /v1/seats` (wie Pipeline) | `get_seats` | „Gerade ist nichts unterwegs“ |
| Fällig diese Woche | Überfälliges und bis Sonntag Fälliges, höchstens 5 | neu (Zeitzone wird mitgegeben) | `get_command_center` | „Diese Woche ist frei“ |
| Aktivität | die letzten 4 Einträge | `GET /v1/activity` | `list_activity` | „Noch nichts passiert“ |
| Als Nächstes fertig | Projekt mit dem nächsten Meilenstein, Anteil erledigt, Resttage | neu (aus den Meilensteinen) | `get_command_center`; Einzelheiten `list_milestones` | „Noch kein Meilenstein geplant“ |

Regeln:

- **Offen** = jede Aufgabe, die nicht erledigt ist. **Überfällig** = offen und Fälligkeit vorbei.
- **Fortschritt je Projekt** = erledigte durch alle Aufgaben (nicht nur die der letzten 7 Tage, die das Board als „Erledigt“ zeigt).
- **Im Plan** = keine überfällige Aufgabe und kein verstrichener Meilenstein mit offenen Aufgaben. Das steht als Hilfetext am Widget.
- **Als Nächstes fertig** = unter allen offenen Meilensteinen mit Datum der früheste in der Zukunft.
- Gezählt wird nur, was die Person oder die Verbindung sehen darf, aus allen Projekten (auch solchen ohne Projektmanagement-Ansicht).
- Ohne gemeldete Plätze (typisch bei Personen ohne eigenen Mac-Dienst) zeigen „Ablauf“ und „Auslastung“ ihren Leerzustand. Wer sie nicht braucht, blendet sie aus.

## 5. Variabel und je Benutzer gespeichert

**Bedienung.** „Anpassen“ zeigt an jedem Widget: hoch, runter, S · M · L, Auge. Ausgeblendete bleiben in diesem Modus als Platzhalter sichtbar. „Fertig“ beendet, „Zurücksetzen“ stellt den Standard her. Gespeichert wird sofort. Pfeile gehen mit Tastatur und Finger; Ziehen kann später dazukommen.

- Größen am Rechner: klein = ein Drittel, mittel = halbe, groß = volle Breite. Am Handy immer eine Spalte.
- Die Begrüßung steht fest oben und ist nicht ausblendbar.
- Alles ausgeblendet: Hinweis mit Knopf „Anpassen“.
- Neue Widgets späterer Versionen erscheinen am Ende.

**Speicherung.** Keine neue Tabelle: das vorhandene Einstellungsdokument je Konto (`GET/PUT /v1/me/preferences`, MCP `get_settings` / `update_settings`) bekommt `dashboard: { widgets: [{id, visible, size}] }`, Dokumentversion 2. Fehlt der Abschnitt, gilt der Standard; ältere Apps überschreiben ihn nicht. Der Server prüft bekannte Namen, keine Doppelten, höchstens 8 Einträge.

Dieser Speicher ist bereits gebaut und getestet (Commit `75aeebd2` im Branch `brain/6d4bb1c9-dashboard-concept`, noch nicht in `main`). Beim Bau wird er übernommen, nicht neu geschrieben.

## 6. Ersetzen ohne Verlust

| Heute im „Überblick“ | Danach |
|---|---|
| Offene Fragen, Reviews | nur noch „Für dich“ (dort heute schon) |
| Updates | Widget „Aktivität“ und Seite „Aktivität“ |
| Lage-Zeile (Konten, Codex, Speicher) | Widget „Auslastung“ |
| Summenzeile | Begrüßung und Widgets |
| Sync-Liste über alle Projekte | Hinweis „Stand veraltet“ je Projekt im Widget „Projekte im Plan“; Abgleich auf der Projektseite (dort heute schon) |
| Board über alle Projekte mit Filtern | entfällt (**Frage 2**) |

- Der Reiter „Überblick“ **in einem Projekt** bleibt unverändert, dort lebt das Board weiter.
- `/overview` und alte Lesezeichen leiten auf die Startseite.
- Navigation: „Übersicht“ als erster Punkt in Seitenleiste und Handy-Leiste; der Knopf „Überblick“ auf „Für dich“ entfällt.

## 7. Zustände, Bau, Tests

**Laden** zeigt Platzhalter in Widgetform. **Fehler:** „Die Zahlen konnten nicht geladen werden“ mit „Noch einmal versuchen“, je Widget, die übrigen bleiben nutzbar. **Ohne Rechte** zählt ein Projekt nicht mit und erscheint nirgends.

Leerzustände: Jede Anlegen-Aktion steht je Seite genau einmal (Abnahme f-7df068aa B2); Regeln für Farben, Schrift und Bausteine: [GESTALTUNG.md](../GESTALTUNG.md).

Bau in drei Schritten, je ein PR:

1. Daten: Speicher aus `75aeebd2` übernehmen, `summary.dashboard`, Vertrag, Agentenhandbuch, `MCP-PARITAET.md`.
2. Oberfläche: Widgets, Anpassen, Startseite, `/overview` leitet um, „Überblick“ auf Kontoebene entfernen.
3. Gestaltung der Übersicht (Schriften, Punktziffern). Der Umbau der übrigen App ist nicht Teil dieser Karte.

Tests, erst rot, dann grün: Backend (Zahlen stimmen, nur sichtbare Projekte, REST gleich MCP, auch MariaDB); Web (gespeicherte und neue Widgets zusammenführen); E2E (neues Konto, Zahlen nach Anlegen, ausblenden / Größe / Reihenfolge nach Neuladen und auf zweitem Gerät, zweite Person hat eigene Anordnung, 390 px ohne Querscrollen, hell und dunkel, per MCP geänderte Anordnung erscheint in der Oberfläche).

## 8. Entscheidungen für Lino

1. **Startseite:** Die Übersicht wird die Startseite, „Für dich“ bleibt eigene Seite für alles, was auf dich wartet (Empfehlung). Alternative: „Für dich“ bleibt Startseite, die Übersicht wird der zweite Punkt.
2. **Board über alle Projekte:** entfällt, Boards gibt es je Projekt (Empfehlung). Alternative: als weiteres Widget „Board“, standardmäßig ausgeblendet.
3. **Projekte im Plan:** Regel aus Terminen der Aufgaben und Meilensteine (Empfehlung, nichts Neues zu pflegen). Alternative: jedes Projekt bekommt zusätzlich ein Zieldatum.

## 9. Verhältnis zum Entwurf vom 21.12.

Im Branch `brain/6d4bb1c9-dashboard-concept` liegt ein breiterer Entwurf (Gestaltung der ganzen App, Logo-Varianten, PDF), ohne PR und ohne Review. Dieses Dokument ersetzt **nur dessen Übersichts-Teil** und korrigiert ihn an drei Stellen: Projekte haben kein Zieldatum; die Aufgabenliste hat keinen Wochenfilter; es gibt keine Gesamtzahl der Claude-Konten, nur die nutzbaren. Gestaltung der übrigen App und Logo bleiben dort offen.
