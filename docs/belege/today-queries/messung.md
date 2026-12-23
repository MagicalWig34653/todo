# „Aufgaben“: Messung vorher und nachher (Karte 39D94974, 23.12.2026)

MariaDB 12.3, 30 Projekte, 2600 Karten (rund 1000 offen), 1540 mit Planungsdaten, 20 800 Ereignisse. Die Größe passt zu Linos Bestand: `overview/now` 274 kB (live 277 kB), Kartenliste 3,9 MB (live 3,2 MB). Mac unter hoher Last, Mittelwert (Median) aus mehreren Aufrufen.

„Entfernte Datenbank“: Ein Zwischenprogramm verzögert jede Richtung um 1 ms, damit jede Abfrage etwa so lange braucht wie auf dem Server. Der alte Stand braucht damit 9,6 s, live waren es 8,9 und 11,2 s.

| Aufruf | Abfragen vorher | Abfragen nachher | vorher | nachher | vorher, entfernte Datenbank | nachher, entfernte Datenbank |
|---|---|---|---|---|---|---|
| `today` | rund 1030 | 8 | 482 ms | 38 ms | 9594 ms | 101 ms |
| `upcoming` | rund 1030 | 8 | 353 ms | 85 ms | nicht gemessen | 144 ms |
| `up-next` | rund 2260 | 10 | 1023 ms | 390 ms | nicht gemessen | 517 ms |
| `board` | rund 270 | 2 | 198 ms | 117 ms | nicht gemessen | 177 ms |

- Vorher: veröffentlichtes Image `sha-bf7d654` (Release-Bau); der Wert mit entfernter Datenbank stammt vom Stand direkt vor der Änderung als Debug-Bau (einzelner Aufruf). Nachher: immer Debug-Bau, also eher zu langsam gemessen.
- Abfragen nachher: aus `PlanningQueryCountTests` (gleich bei 35 und 175 Karten). Die Zahlen in den JSON-Dateien liest der Zähler der Datenbank, den sich mehrere Testserver teilen; sie liegen deshalb höher.
- Inhalt: `today`, `upcoming`, `up-next` und die vier Board-Status liefern vor und nach der Änderung dieselben Karten in derselben Reihenfolge (JSON verglichen).
- Rohwerte: `before.json`, `after.json`, `after-distant-database.json`.
