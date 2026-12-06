# PWA: „Jetzt“ als Teil von „Für dich“ (Karten 692891DF, B0CF5F73, 3C50337B)

Vertrag: `contracts/session-status.yaml` ab 1.4.0 (Feld `now`, `compact`), `projects[].builds[].id` ab 1.5.0, Entscheidung: ADR 0034 und Nachträge.

## Eine Seite: „Für dich“ (Karte 3C50337B, 06.12.2026)

„Jetzt“ ist keine eigene Seite mehr. `/now` leitet auf `/for-you` um (Altadresse in `LEGACY_SIMPLE`, `web/src/lib/routing.ts`). Konzept, Messung und Bilder: `docs/KONZEPT-JETZT-FUER-DICH.md`.

Reihenfolge auf „Für dich“: vier Kacheln (`NowGlance part="tiles"`) → „Braucht dich“ → „Läuft gerade“, „Zuletzt fertig“, „Ohne Lebenszeichen“ (`NowGlance part="rest"`, `data-testid="now-block"`) → Weitere Ansichten → Aktivität (Feed, erste Seite 12 Einträge) → „Projekte im Überblick“ (`<details data-testid="projects-overview">`, zu).

Laden: `web/src/lib/nowGlance.svelte.ts` ruft genau einmal `GET /v1/overview/now?compact=true&limit=10` und folgt Live-Hinweisen (die Kachel-Instanz treibt, beide Teile lesen denselben Zustand). Die Kachel „Wartet auf dich“ zählt wie das Zählerschild der Navigation (`workspace.attention`, `nowEntry`), sie springt zu „Braucht dich“ (`onwaiting`). Eine eigene Warteliste gibt es nicht mehr (war dieselbe Liste wie „Braucht dich“). Die Vollantwort `GET /v1/overview/now` lädt erst `ProjectsOverview.svelte`, wenn „Projekte im Überblick“ aufgeklappt wird. Verantwortliche je Projekt: ein Probe-Aufruf je Seite (`directory.probe`), die Liste kommt beim Öffnen des Menüs. Die Brain-Abfragen von `ForYouMore` laufen erst, wenn die Linkliste ins Bild kommt.

## Bausteine aus dem früheren „Jetzt“

Gestaltung "Leitstand" (Redesign 25.11.2026): erst die Zahlen, dann das Wichtige, Einzelheiten zugeklappt.

Aufbau: `web/src/lib/components/ProjectsOverview.svelte` (Projektzeilen: Laden, gespeicherte Wahl) und `web/src/lib/components/now/` (`NowBlock`, `NowTiles`, `NowActiveItem`, `NowWaitingList`, `NowProject`, `ProjectMark`).

Kopf (Titel, Live-Zeichen, Stand) entfällt, es gilt der Seitenkopf „Für dich“. Der Block aus `GET /v1/overview/now?compact=true` Feld `now` (`data-testid="now-block"`, Kacheln `now-tiles` darüber):

0. **Vier Kacheln** (`now-tiles`, `now-tile` mit `data-tile`): "Wartet auf dich", "Läuft gerade", "Zuletzt fertig", "Ohne Lebenszeichen", Zahlen aus `now.counts`. Klick oder Enter setzt Fokus und Ansicht auf den Abschnitt ("Ohne Lebenszeichen" klappt auf). Bei 0 keine Schaltfläche. Der Punkt bei "Läuft gerade" pulsiert nur ohne "Bewegung reduzieren". Schmal 2×2, ab 28 rem Inhaltsbreite vier nebeneinander.
1. **Läuft gerade** (`now-running`, `now-running-item`): Karten-Raster, ab 36 rem Inhaltsbreite zwei Spalten. Projekt mit `#` in Projektfarbe, Titel (Karte öffnet das Karten-Detail), Notiz auf 3 Zeilen, Balken mit Prozentzahl, Bearbeiter, "seit …", "Lebenszeichen vor …", Frist-Chip (überfällig: Warnsymbol, Wort und Farbe). Sitzungen sind dieselbe Karte mit "Sitzung". Leer: "Gerade läuft nichts mit Lebenszeichen."
2. ~~Wartet auf dich~~ (Liste entfällt seit 3C50337B: gleiche Einträge wie „Braucht dich“; die Kachel springt dorthin). `NowWaitingList` bleibt nur in den Projektzeilen.
3. **Zuletzt fertig** (`now-done`, `now-done-item`): letzte 6 Stunden, höchstens 5; sind es mehr, "5 von n gezeigt". Die Kachel nimmt `counts.recentlyDone` und zieht nur Einträge ab, die seit der Antwort aus dem Fenster gefallen sind.
4. **Ohne Lebenszeichen (n)** (`now-silent`, `<details>`, zu; `now-silent-item`): gedämpfte, kompakte Zeilen.

**Projekte** darunter: eine Zeile je Projekt (`now-project`) mit Farbe, Name, Kennzahlen, letzter Aktivität. Mit Block standardmäßig **zu**, die gespeicherte Wahl (`todo.nowExpanded`) gilt weiter. Ruhige Projekte getrennt. Fehlt `now` (alter Server), sind die Projekte die einzige Ansicht und aktive sind offen. Aufgeklappt: Läuft, Sessions, Wartet auf dich (gleiche Liste wie oben), Builds, Ereignisse (zuerst 5, `now-events-toggle`).

**Builds** sind je `buildID` und Plattform eine Zeile (neueste zuerst; Status vom neuesten Eintrag, der einen hat; Zahl der Dateien); die Kennzahl "n Builds" zählt diese Zeilen. Der Server liefert je Projekt höchstens 5 Dateien; bei 5 weist die Seite darauf hin.

Sitzungen, deren Satz mit "Beendet" beginnt (Groß-/Kleinschreibung egal, nach Trim), erscheinen nirgends und zählen nicht. Relative Zeiten im Block richten sich nach `serverTime` (zwischen Abrufen mitgeführt). Aktualisierung über den zentralen Live-Dienst. Überschriften: `h2` Seite, `h3` Abschnitte, `h4` Karten und Projektabschnitte. Jede keyed `each` über Serverdaten nutzt eindeutige Schlüssel (`web/src/lib/keys.ts`, Absturz aus Karte B0CF5F73).

Logik (rein): `web/src/lib/now.ts` (u. a. `nowTiles`, `groupBuilds`, `notListed`, `blockOf`, `isExpanded`) und `web/src/lib/previewText.ts`; Tests `web/tests/now.test.ts`, `now-block.test.ts`, `now-redesign.test.ts`. Texte: `web/src/lib/i18n/de-now.ts`.

## E2E

- `web/e2e/for-you-now.spec.ts` (Chromium): die zusammengeführte Seite (Umleitung, Reihenfolge, keine zweite Warteliste, Ladeaufrufe, Projekte erst beim Aufklappen). `web/e2e/perf-jetzt-fuer-dich.spec.ts`: Messung (Requests, Daten, Zeit bis nutzbar, Reise Für dich → Jetzt). `web/e2e/now.spec.ts` (Chromium): Verhalten gegen ein Backend mit `now` (1.4.0); "Ohne Lebenszeichen" per `page.route` aus der echten Antwort. Bilder nach `$NOW_SHOTS` (Standard `docs/screenshots/jetzt/`).
- `web/e2e/now-redesign.spec.ts` (Chromium, Firefox, WebKit; in `scripts/e2e-ci.sh`): Kacheln, Raster, Projekte, Builds, alter Server, 320/375 px. Daten aus `web/e2e/support/nowSeed.ts`. Service Worker sind dort blockiert, weil WebKit sonst `page.route` nicht anwendet. Bilder nur mit `NOW_REDESIGN_SHOTS=docs/screenshots/now-redesign NOW_REDESIGN_PREFIX=nachher`.
- `web/e2e/overview-pages.spec.ts`: lädt `/for-you`, klappt „Projekte im Überblick“ auf und prüft die gruppierten Build-Zeilen.
