# Rangliste der größten Server-Bremsen (27.12.2026, Lino-Auftrag L-74e0, f-8c04c3aa)

Gemessen nur gegen Testdaten auf GitHub-Rechnern (nie am Live-System): MariaDB 12.3, 25 Projekte, 2.700 Karten, 5.770
Ereignisse, 200 Anhänge auf einer Karte, 40 schreibende Agenten. Ausgangsstand: `main` `7e1a0c360` (Image
`sha-7e1a0c3`). Vorher und nachher laufen je im selben Job auf demselben Rechner.

## Messbefehl

```
scripts/perf-e2e.sh <Image> <Arbeitsordner>     # Zeiten, Abfragezahl (`measure.json`), Last (`load.json`)
```

Diese Messung: [`measure.sh`](measure.sh) (derselbe Ablauf, dazu `Server-Timing` eines Aufrufs und
`perf record -F 499 -e cpu-clock --call-graph=dwarf` über 40 s Dauerabfrage von `/v1/overview/now`), als
GitHub-Actions-Läufe 52065980902, 52067425362 und 52068523208.

```
PROFILE=1 FLAMEGRAPH=<FlameGraph> docs/belege/perf-ranking/measure.sh <Image> <Ausgabeordner> 120
```

## Rangliste (Ausgangsstand, Lauf 52065980902)

Zeiten in ms. „Last“ = p95 während 40 Agenten schreiben. Jede Messung schwankt je Rechner um bis das 1,6-Fache.

| # | Abfrage | p50 | p95 | Last p95 | DB-Abfragen | Antwort (gzip) |
|---|---|---|---|---|---|---|
| 1 | „Jetzt“ `GET /v1/overview/now` | 200 | 204 | 299 | 100 | 24 kB |
| 2 | „Als Nächstes“ `planning/up-next` | 77 | 85 | 151 | 13 | 255 kB |
| 3 | Übersicht Konto `command-center?scope=account` | 67 | 83 | 113 | 41 | 3 kB |
| 4 | Verlauf `GET /v1/feed` | 41 | 44 | 102 | 37 | 3 kB |
| 5 | Übersicht Projekt `command-center?scope=project` | 48 | 50 | — | 31 | 8 kB |
| 6 | Board / Aufgabenliste, 1.500 Karten | 44 | 47 | — | 16 / 15 | 31 / 60 kB |

## Behoben: „Jetzt“

Zwei Ursachen:

- Je Projekt drei Abfragen (Builds, Ereignisse, Builds zu den Ereignissen): 75 der 100 Abfragen.
- Für jedes Datum wurde ein neuer ISO-8601-Formatter gebaut: 24 bis 41 % der CPU-Zeit im Flame Graph (je Lauf),
  danach 3 %.

Gleicher Messbefehl, je ein Job, vorher → nachher:

| Wert | Lauf 52067425362 | Lauf 52068523208 |
|---|---|---|
| p50 | 140,6 → 49,4 | 144,9 → 49,1 |
| p95 | 142,5 → 51,1 | 147,0 → 51,7 |
| p95 unter Last | 208,2 → 69,6 | 223,8 → 75,8 |
| DB-Abfragen | 100 → 30 | 100 → 30 |
| `Server-Timing` (ein Aufruf, Lauf 1) | 138,1 → 49,0 | |

Die Antwort bleibt gleich (Test `OverviewNowQueryCountTests`: ohne Korrektur 46 statt 28 Abfragen beim Wachsen von 2 auf
8 Projekte, mit Korrektur gleich; dazu die vorhandenen Tests zu „Jetzt“). Die übrigen Abfragezahlen sind unverändert.

**Schreibzugriffe unter Last:** p50 unverändert. In Lauf 52068523208 lag das p95 der Schreibzugriffe nachher höher
(Kommentar 41 → 132 ms, Karte ändern 25 → 107 ms), in Lauf 52067425362 kaum (26 → 32, 15 → 16 ms). Beide Werte liegen
unter der Grenze von 150 ms. Deutung (nicht belegt): Schwankung des Rechners.

**Grenze der Messung:** Die Testdaten enthalten keine laufende Karte (`running` = 0).

Rohwerte: `measure-*.json`, `load-*.json`, `server-timing-*.txt` (Lauf 52067425362). Flame Graphs:
`flame-overview-now-before.svg.gz` / `-after.svg.gz` (entpacken, im Browser öffnen; sehr schmale Kästen entfernt).

## Vorschläge (nicht umgesetzt)

1. **Als Nächstes:** liefert alle offenen Karten (255 kB gepackt, 1,25 MB roh). Begrenzen oder ohne Beschreibung
   ausliefern. Ändert den Vertrag bzw. was die Oberfläche bekommt.
2. **Verlauf (37 Abfragen) und Übersichten (41/31 Abfragen):** nach demselben Muster auf Abfragen je Projekt prüfen.
3. **„Jetzt“, Rest (30 Abfragen):** lädt bis zu 2.000 Fortschrittsnotizen zweimal (letzte Notiz, letzter Prozentwert)
   und zählt Fragen und Reviews getrennt.
4. **„Jetzt“ bei langem Verlauf:** die Rang-Abfrage liest weiterhin alle Ereignisse der sichtbaren Projekte (vorher
   auch, je Projekt). Ein Index über Projekt und Zeit bräuchte eine Spalte und eine Migration.
5. **Weitere Formatter:** rund 30 Stellen bauen `ISO8601DateFormatter()` je Aufruf; lohnt nur in Listen mit vielen
   Zeilen (z. B. Zeitleiste, Deploy-Dateilisten).
