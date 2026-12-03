# UX-Umbau Schritt 2: Ein Kartenfenster (Karte `5D791330`)

Umsetzung von Schritt 2 aus [`konzept.md` §4 „Karte und Zeilen“ und §7](../konzept.md). Schritt 3 (Navigation) ist nicht enthalten.

## Was sich geändert hat

| Vorher | Jetzt |
|---|---|
| Zwei Fenster je Aufgabe: aufklappbare „Details“ in jeder Liste bzw. das Aufgabenfenster der Projektseite (`?task=`), daneben das große Kartenfenster | Ein Fenster: das Kartenfenster. Planung, Etiketten, Erinnerungen, Wiederholung, Abhängigkeiten stehen in seiner Seitenspalte und **speichern sofort** (kein „Planung speichern“); Änderungen anderer erscheinen dort live, auch bei offenem Fenster. `?task=<id>` und `/task/<id>` werden zu `?card=task:<id>` umgeschrieben. |
| Zeile: Häkchen, Titel, Status-Auswahl, „Details“, „groß öffnen“, „Bearbeiten“ | Zeile: Häkchen und Titel (öffnet die Karte). Status „In Arbeit“/„In Prüfung“ als kleiner Hinweis (kein Bedienelement). Ein Menü „⋯“ (bei Maus beim Überfahren/Fokus, auf Touch-Geräten immer sichtbar; Rechtsklick und langes Drücken öffnen es auch): Öffnen, Link kopieren, Status setzen, Verschieben nach …, Löschen (mit Rückfrage). Gilt für Projektliste, Heute/Anstehend/Als Nächstes und Eingang. |
| Board-Kartenmenü und Karten-„⋯“ getrennt | Das Board nutzt dasselbe Menü (`TaskMenu.svelte`), ergänzt um hoch/runter und Spalten. „Löschen“ fragt dort im Kartenfenster nach. |
| Kartenreiter Übersicht · Aktivität · Bericht · Pipeline · Änderungen · Tests | **Übersicht · Verlauf · Technik**. Verlauf = Bericht (Fortschritt, Fragen, Review, Abschluss) + Ereignisse der Karte. Technik = Pipeline + Live-Ansicht (beide mit eigenem Leerzustand), als Reiter sichtbar nur mit Pipeline- oder Live-Daten. Alte `&tab=activity|report` führen zu Verlauf, `pipeline|changes|tests` zu Technik. |
| „Zur Aufgabe“ im Kartenfenster einer Aufgabe | entfällt (das Fenster ist die Aufgabe). Bei Frage-/Review-Karten wechselt „Zur Aufgabe“ im selben Fenster zur Aufgabenkarte. |

Entfernt: `TaskDetail.svelte`, `TaskRow.svelte`, Aufgabendialog der Projektseite. Neu: `TaskLine.svelte`, `TaskMenu.svelte`.

## Klickwege

Gemessen mit [`../ist/klickwege.spec.ts`](../ist/klickwege.spec.ts), neue Wege K1–K6 rund um eine Karte der Projektliste
(Ergebnis: [`vorher/klickwege.json`](vorher/klickwege.json) auf `805add6`, [`nachher/klickwege.json`](nachher/klickwege.json); natives Backend, frische SQLite, Chromium headless, 03.12.2026).

| Weg | Desktop vorher → jetzt | Handy vorher → jetzt |
|---|---:|---:|
| K1 Karte mit allen Feldern öffnen | 1 → 1 | 1 → 1 |
| K2 Fälligkeit setzen | 2 (+1 Bildschirm Scrollen) → **2 ohne Scrollen** | 2 (+1 Scrollen) → 2 (+1 Scrollen, Seitenspalte steht unter dem Text) |
| K3 Status „In Arbeit“ setzen | 1 → **2** („⋯“, „In Arbeit“) | 1 → **2** |
| K4 Titel ändern | 2 (+1 Scrollen) → **2 ohne Scrollen** | 2 (+1 Scrollen) → **2 ohne Scrollen** |
| K5 Fortschritt (Bericht) lesen | 2 → 2 (Reiter „Verlauf“) | 2 → 2 |
| K6 Karte löschen | 3 → 3 | 3 → 3 |
| Bedienelemente je Zeile | 5 → **2** (+ „⋯“) | 5 → 2 (+ „⋯“) |

- Ehrlich: Status setzen kostet einen Klick mehr; dafür sind die Zeilen ruhig und alles andere liegt an einem Ort. Speichern der Planung braucht keinen eigenen Klick mehr.
- Wege 1, 2b, 3 der Ist-Messung scheitern im Messskript unabhängig von diesem Schritt (Knopf „Aufgabe hinzufügen“ öffnet seit Karte `A42C423B` den großen Entwurf; Locator der Überblick-Reiter wie schon in Schritt 1).

## Bilder

`vorher/` (Stand `805add6`) und `nachher/`, je `<ansicht>-<desktop|handy>-<hell|dunkel>.jpg` (1280 × 800 und 390 × 844):
`projekt-liste`, `aufgabe-details` (vorher: aufgeklappte Details) bzw. `zeilenmenue` (nachher: Menü „⋯“), `karte-uebersicht`,
`karte-verlauf` (vorher: Reiter „Bericht“), `anstehend`. Erzeugt mit [`bilder.spec.ts`](bilder.spec.ts); was man je Bild prüft: [`BILDER.md`](BILDER.md).

## Tests

- Rot zuerst: Vitest 10 Fehler (`cardTabs`, `readability`, `routing`), E2E `card-window.spec.ts` auf dem alten Build rot (erster Test scheitert, Rest übersprungen).
- Neu: `web/e2e/card-window.spec.ts` (Zeile, Menü, Rechtsklick, Löschen, Verschieben, Board-Menü, `?task=`-Weiterleitung, Verlauf/Technik, Planungsliste, Handy).
- Angepasst an die neuen Wege: `card-tabs`, `card-live`, `card-detail`, `activity-via`, `for-you`, `live-refresh`, `notice-stability`, `ui-lists`, `menus-and-modes`, `motion-*`, `perf-measure`, `passkey-flow`, `pipeline-*`, `plan-approval`, `readability`, `seats`.
- `passkey-flow`: der frühere Konflikt-Test des Planungsformulars (lokal geändert, noch nicht gespeichert) prüft jetzt das Live-Zusammenführen in der Seitenspalte und das sofortige Speichern, weil es ungespeicherte Planung im Kartenfenster nicht mehr gibt.
- Gefunden beim Umbau: Titel und Beschreibung derselben Karte kurz nacheinander gespeichert ergab „Zwischenzeitlich geändert“ (beide mit derselben Version). `InlineEdit.svelte` speichert sie jetzt nacheinander; `card-detail` war damit reproduzierbar rot und ist grün.
