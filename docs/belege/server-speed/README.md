# Messungen Karte 0192C7E4

Alles auf **demselben** GitHub-Runner in einem Lauf (51424308434, 23.12.2026), MariaDB 12.3, 1.500 Karten, 200 Anhänge auf einer
Karte, 40 schreibende Agenten. Vorher: `sha-bf7d654`. Nachher: dieser Zweig (`33637c98`) mit der Web-App aus main. „plain“ = ohne
neue Parameter (so fragte die PWA die Listen bis PR #306; seither fragt sie schlank), „compact“ = `compact=true&doneLimit=50&size=small`. Werte p50/p95 in ms, `q` =
Datenbankabfragen, danach Bytes auf der Leitung. Rohwerte: `same-runner-*.json`.

## Einzelne Anfragen

| Endpunkt | vorher | plain | compact |
|---|---|---|---|
| Projekte | 7/8, q13, 6 kB | 7/7, q13, 1 kB | 7/8, q13, 1 kB |
| Aufgabenliste großes Projekt | 126/132, q15, 1844 kB | 132/138, q12, 342 kB | 65/68, q14, 28 kB |
| Board, 1.500 Karten | 133/140, q11, 1844 kB | 141/142, q11, 338 kB | 123/124, q13, 29 kB |
| Board, kleines Projekt | 9/10, q11, 62 kB | 10/10, q11, 12 kB | 10/10, q11, 12 kB |
| Übersicht Konto | 578/610, q108, 14 kB | 502/546, q56, 3 kB | 511/539, q56, 3 kB |
| Übersicht Projekt | 220/228, q60, 30 kB | 206/209, q39, 8 kB | 205/210, q39, 8 kB |
| Kontext einer Karte mit 200 Anhängen | 18/19, q18, 68 kB | 19/21, q18, 13 kB | 19/20, q18, 13 kB |
| Anhangliste (200) | 16/17, q15, 63 kB | 17/18, q15, 17 kB | 17/17, q15, 17 kB |
| Kommentare der Karte | 27/28, q14, 94 kB | 29/31, q14, 15 kB | 28/28, q14, 15 kB |
| Vorschaubild | 14/16, q17, 983 kB | 16/18, q17, 983 kB | 8/8, q17, 32 kB |
| Original laden | 15/16, q17, 983 kB | 16/18, q17, 983 kB | 16/17, q17, 983 kB |

## Unter Last (p50/p95)

| Endpunkt | Ziel p95 | vorher | plain | compact | Ziel (compact) |
|---|---|---|---|---|---|
| Board, 1.500 Karten | 100 | 176/252 | 180/225 | 166/242 | **verfehlt** |
| Aufgabenliste großes Projekt | 100 | 153/245 | 174/285 | 95/138 | **verfehlt** |
| Übersicht Konto | 100 | 781/994 | 663/857 | 668/862 | **verfehlt** |
| Übersicht Projekt | 100 | 298/492 | 279/440 | 257/436 | **verfehlt** |
| Kommentare der Karte | 100 | 38/66 | 37/61 | 36/71 | erreicht |
| Kontext der Karte | 100 | 18/102 | 15/86 | 14/71 | erreicht |
| Anhangliste | 100 | 22/129 | 21/55 | 22/58 | erreicht |
| Vorschaubild | 100 | 22/42 | 20/66 | 10/24 | erreicht |
| Projekte | 100 | 10/100 | 10/39 | 10/25 | erreicht |
| Board, kleines Projekt | 100 | 12/54 | 13/39 | 12/20 | erreicht |
| Fortschritt melden (Schreiben) | 150 | 19/97 | 18/114 | 18/111 | erreicht |
| Kommentar anlegen (Schreiben) | 150 | 21/110 | 21/98 | 20/100 | erreicht |
| Aufgabe anlegen (Schreiben) | 150 | 11/56 | 11/93 | 10/130 | erreicht |
| Aufgabe ändern (Schreiben) | 150 | 11/28 | 12/78 | 11/37 | erreicht |

Fehler unter Last: keine. Die Schreibwerte schwanken zwischen zwei Läufen stark (p95 30–200 ms); ein Lauf ist ein Anhaltspunkt,
keine Zusage.

Ohne neue Parameter ist unter Last das Board schneller als vorher (225 statt 252 ms), die große Aufgabenliste langsamer (285
statt 245 ms).

**Vier Leseziele unter Last sind nicht erreicht** (Board, große Aufgabenliste, beide Übersichten). Die Übersichten rechnen bei jeder
Anfrage neu; dafür braucht es einen Zwischenspeicher (nicht gebaut).

Einzelanfragen ohne neue Parameter sind höchstens 6 ms (p95) langsamer als vorher bei einem Fünftel der Bytes. Früher waren es
rund 60 ms: gemessen war das die gzip-Stufe 6 (1,9 MB JSON: kodieren 10 ms, Stufe 6 35 ms, Stufe 1 7 ms); jetzt Stufe 1.

## Schranke vor dem Push

`docker-publish.yml` misst das gebaute amd64-Image vor jedem Push (`scripts/perf-e2e.sh`, `perf-e2e.py check`). Sie bricht ab bei:
Board oder Karte einzeln über 150 ms oder 150 kB, Fehlern, oder einem p95 über der Obergrenze (Board 450, Aufgabenliste 400,
Übersicht Konto 1500, Übersicht Projekt 800, sonst 250 lesen und 300 schreiben). Die Ziele aus der Tabelle werden ausgegeben
(`target missed`), brechen aber nicht ab, solange sie nicht erreicht sind. Grüner Lauf: Schritt „Gate“ in 51424308434.

## Seitenzeiten

Lauf 51431614598 (echte PWA, Chromium auf dem Runner, ohne Netzwerkdrossel): sichtbarer Inhalt beim 1. / 2. Öffnen, Menge beim
1. Öffnen. „Nachher“ enthält auch die neue Web-App aus Karte `2ECC9F8C`; die Verbesserung ist nicht allein der Server.

| Seite | vorher | nachher |
|---|---|---|
| Großes Projekt, Liste, 1280 px | 2,0 / 1,9 s, 7,0 MB | 1,0 / 0,5 s, 1,3 MB |
| Großes Projekt, Board, 1280 px | 2,7 / 2,8 s, 24,8 MB | 1,4 / 0,4 s, 1,7 MB |
| Karte mit 200 Anhängen, 1280 px | 2,3 / 2,4 s, 41,8 MB | 1,8 / 1,2 s, 3,3 MB |
| Großes Projekt, Liste, 390 px | 1,8 / 2,0 s, 7,0 MB | 0,9 / 0,5 s, 1,3 MB |
| Großes Projekt, Board, 390 px | 2,9 / 2,6 s, 24,8 MB | 1,4 / 0,4 s, 1,7 MB |
| Karte mit 200 Anhängen, 390 px | 1,8 / 1,3 s, 33,8 MB | 1,7 / 1,3 s, 2,8 MB |

Vergleichsbilder: `docs/screenshots/0192c7e4/`.
Deploy-Fälle: [deploy.md](deploy.md). Rote Tests: `red.txt`. `before*.json` sind frühere Werte vom Mac (colima, 2 Kerne).
