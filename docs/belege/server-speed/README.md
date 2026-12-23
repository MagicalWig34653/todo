# Messungen Karte 0192C7E4

Vorher (`sha-bf7d654`) und Nachher (Stand `31be173`) auf **demselben** GitHub-Runner (Lauf 51404373420), MariaDB, 1.500 Karten, 200 Anhänge, 40 schreibende Agenten. Werte p50/p95 in ms, `q` Abfragen, danach Bytes auf der Leitung. „plain“ = so wie die PWA heute fragt, „compact“ = mit `compact=true&doneLimit=50&size=small`.

| Endpunkt, einzeln | vorher | plain | compact |
|---|---|---|---|
| Board, 1.500 Karten | 139/144, 1844 kB | 194/209, 238 kB | 123/125, 24 kB |
| Aufgabenliste großes Projekt | 131/135, 1844 kB | 184/186, 239 kB | 72/74, 24 kB |
| Übersicht Konto | 597/652, q108 | 540/585, q56 | 534/579, q56 |
| Übersicht Projekt | 227/243, q60 | 220/227, q39 | 215/218, q39 |
| Kontext einer Karte mit 200 Anhängen | 19/22, 68 kB | 21/22, 12 kB | 20/21, 11 kB |
| Vorschaubild | 16/16, 983 kB | 15/16, 983 kB | 8/8, 32 kB |

| Unter Last (p95) | Grenze | vorher | plain | compact |
|---|---|---|---|---|
| Board, 1.500 Karten | 100 | 295 | 363 | 230 |
| Aufgabenliste großes Projekt | 100 | 249 | 343 | 172 |
| Übersicht Konto | 100 | 1319 | 918 | 802 |
| Übersicht Projekt | 100 | 572 | 414 | 418 |
| Aufgabe anlegen (Schreiben) | 150 | 98 | 94 | 197 |
| Fortschritt melden (Schreiben) | 150 | 130 | 163 | 123 |

**Die Lastgrenzen sind nicht erreicht.** Ungekürzte große Listen sind serverseitig etwa 50 ms langsamer als vorher (dafür ein Achtel der Bytes); vermutlich Kompression, feste JSON-Schlüsselfolge und ETag-Prüfsumme (nicht einzeln gemessen).

Seitenaufruf im Browser (`docs/screenshots/0192c7e4/`, PWA unverändert): großes Projekt 2,2–2,5 s bei 0,9 MB; Karte mit 200 Anhängen 3,4–4,2 s bei 17–25 MB, weil die PWA `size=small` noch nicht nutzt.

`before*.json` sind die früheren Werte vom Mac (colima, 2 Kerne).
