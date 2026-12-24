# Messungen Karte 0192C7E4

Alles auf **demselben** GitHub-Runner in einem Lauf (51481448646, 24.12.2026), MariaDB 12.3, 1.500 Karten (989 erledigt), 200 Anhänge
auf einer Karte, 40 schreibende Agenten. Vorher: `sha-bf7d654` mit seiner Web-App und den Anfragen ohne neue Parameter. Nachher:
Image aus PR #320 (Stand `c6239ed3` mit main); gemessen werden die Anfragen, die die Projektseite wirklich schickt
(`compact=true`, `excerpt=true`, `doneLimit=50`, Vorschaubild `size=small`). Werte p50/p95 in ms, `q` = Datenbankabfragen, dann
Bytes auf der Leitung. Rohwerte: `measure-*.json`, `load-*.json`, `pages-*.json`.

## Einzelne Anfragen

| Endpunkt | vorher | nachher |
|---|---|---|
| Projekte | 7/7, q13, 6 kB | 7/7, q13, 1 kB |
| Aufgabenliste großes Projekt | 135/163, q15, 1853 kB | 78/82, q14, 60 kB |
| Board, 1.500 Karten | 140/144, q11, 1854 kB | 70/80, q16, 31 kB |
| Board, kleines Projekt | 9/10, q11, 62 kB | 10/11, q11, 12 kB |
| Übersicht Konto | 584/609, q108, 15 kB | 524/580, q56, 3 kB |
| Übersicht Projekt | 228/240, q60, 30 kB | 216/226, q39, 8 kB |
| Kontext einer Karte mit 200 Anhängen | 18/19, q18, 68 kB | 19/28, q18, 13 kB |
| Anhangliste (200) | 16/20, q15, 63 kB | 17/18, q15, 17 kB |
| Kommentare der Karte | 26/27, q14, 94 kB | 28/29, q14, 15 kB |
| Vorschaubild | 14/15, q17, 983 kB | 8/8, q17, 32 kB |
| Original laden | 14/14, q17, 983 kB | 16/16, q17, 983 kB |
| Heute | 557/616, q1014, 229 kB | 30/34, q11, 43 kB |
| Demnächst | 565/576, q1014, 152 kB | 22/24, q11, 29 kB |
| Als Nächstes | 836/875, q2017, 1253 kB | 108/110, q13, 256 kB |
| Planungsboard | 358/380, q487, 592 kB | 58/83, q10, 114 kB |
| Jetzt | 188/196, q100, 134 kB | 191/205, q100, 24 kB |
| Verlauf | 54/58, q37, 22 kB | 54/54, q37, 3 kB |

## Unter Last (p50/p95)

| Endpunkt | Ziel p95 | vorher | nachher | Ziel |
|---|---|---|---|---|
| Original laden | 100 | 24/50 | 21/38 | erreicht |
| Vorschaubild | 100 | 22/42 | 10/16 | erreicht |
| Board, 1.500 Karten | 100 | 221/402 | 94/132 | **verfehlt** |
| Board, kleines Projekt | 100 | 14/155 | 13/21 | erreicht |
| Anhangliste (200) | 100 | 27/88 | 21/30 | erreicht |
| Kommentare der Karte | 100 | 43/142 | 39/86 | erreicht |
| Kontext einer Karte mit 200 Anhängen | 100 | 22/138 | 12/51 | erreicht |
| Übersicht Konto | 100 | 926/1368 | 638/764 | **verfehlt** |
| Übersicht Projekt | 100 | 348/457 | 276/390 | **verfehlt** |
| Aufgabe anlegen (Schreiben) | 150 | 14/100 | 10/52 | erreicht |
| Verlauf | 300 | 125/275 | 84/125 | erreicht |
| Kommentar anlegen (Schreiben) | 150 | 30/183 | 20/89 | erreicht |
| Fortschritt melden (Schreiben) | 150 | 26/161 | 18/85 | erreicht |
| Jetzt | 1000 | 354/677 | 241/537 | erreicht |
| Planungsboard | 300 | 723/911 | 74/151 | erreicht |
| Heute | 300 | 1134/1376 | 41/49 | erreicht |
| Als Nächstes | 600 | 1732/2052 | 140/340 | erreicht |
| Demnächst | 300 | 1031/1944 | 30/39 | erreicht |
| Projekte | 100 | 10/161 | 9/18 | erreicht |
| Aufgabenliste großes Projekt | 100 | 215/457 | 114/216 | **verfehlt** |
| Aufgabe ändern (Schreiben) | 150 | 15/34 | 11/31 | erreicht |

Fehler unter Last: keine. Einzelne Läufe schwanken stark (geteilte Runner); ein Lauf ist ein Anhaltspunkt, keine Zusage.

**Vier Leseziele unter Last sind nicht erreicht** (Board, große Aufgabenliste, beide Übersichten). Die Übersichten rechnen bei jeder
Anfrage neu (39 und 56 Abfragen); dafür braucht es einen Umbau, die Frage nach einer Folgekarte liegt beim Brain.

## Nachtrag 24.12.2026: Karte D2B38E1E (Leseziele unter Last)

Gleiche Daten und Last wie oben, GitHub-Runner, p95 in ms. „Vorher“ ist der Stand der Karte (Lauf 51481448646). Die Zahlen
stammen von verschiedenen Runnern (bis 1,6-fache Streuung), deshalb zwei Lastläufe für den Endstand (Lauf 51535903504).

| Unter Last (Ziel 100) | vorher | nachher, Lauf 1 / 2 | Ziel |
|---|---|---|---|
| Board, 1.500 Karten | 132 | 35 / 40 | erreicht |
| Aufgabenliste großes Projekt | 216 | 55 / 68 | erreicht |
| Übersicht Projekt | 390 | 119 / 130 | **verfehlt** |
| Übersicht Konto | 764 | 234 / 262 | **verfehlt** |

Einzelne Anfrage (p50): Board 70 → 27, Liste 78 → 32, Übersicht Projekt 216 → 80, Übersicht Konto 524 → 180 ms.

Wirkung je Schritt, einzelne Anfrage p50 (Liste / Board / Projekt / Konto): Ausgang 86 / 77 / 239 / 559; Feldliste je Modell
ohne Reflexion 53 / 47 / 145 / 316; direktes Einlesen 48 / 41 / 123 / 284; Zusammenbauen abseits des Datenbank-Threads
42 / 35 / 112 / 249; jemalloc 41 / 34 / 102 / 220; modulübergreifende Optimierung 32 / 27 / 80 / 180.

Zweiter Schritt, Übersichten (PR #336): Gemessen wurde zuerst, wohin die Zeit geht (Lauf 51555199584): Karten voll als Modelle
laden, Kennzahlen mit eigenen Abfragen, alle Karten sortieren und bauen, obwohl nur ein Ausschnitt ausgegeben wird. Jetzt liest
die Übersicht je Karte nur die benötigten Spalten (samt Workflow und Planung in einer Abfrage), baut volle Karten nur für die
Ausgabe, rechnet die Startseitenzahlen in einem Durchlauf und nebenher und holt nur wenige Lesungen gleichzeitig. Die schlanke
Aufgabenliste sortiert, ohne je Vergleich einen ID-Text zu bauen. Antworten und Rechteprüfung sind unverändert, ein
Zwischenspeicher kam nicht dazu.

Die GitHub-Runner sind verschieden schnell (etwa 1,7-fach). Darum je Stand fünf Messungen auf fünf Runnern; p95 unter Last,
Spanne über die fünf (Lauf 51595508608, Stand 8cf17d97):

| Unter Last (Ziel 100) | Stand der Karte | nach PR #331 | nach PR #336 |
|---|---|---|---|
| Board, 1.500 Karten | 132 | 35 / 40 | 43 bis 75 |
| Aufgabenliste großes Projekt | 216 | 55 / 68 | 50 bis 99 |
| Übersicht Projekt | 390 | 119 / 130 | 40 bis 75 |
| Übersicht Konto | 764 | 234 / 262 | 53 bis 87 |

Knapp ist die Aufgabenliste: In der Messung davor (Lauf 51589952643, ohne die Sortieränderung) lag sie auf einem der fünf Runner
bei 104 ms. Bricht die Schranke auf einem langsamen Runner so knapp ab, hilft ein neuer Lauf; die Werte gehören dann notiert.

Schranke auf `main` nach dem Merge (PR #336), p95 unter Last:

| Lauf, Commit | Board | Liste | Projekt | Konto | Schranke |
|---|---|---|---|---|---|
| 51604947283, `bac9a4e9` | 73 | 84 | 90 | **106** | abgebrochen, kein Image |
| 51609361420, `89935e66` | 55 | 80 | 56 | 59 | bestanden, Image veröffentlicht |

Von zwölf Messungen des Endstands (samt der fünf zur Liste davor, Lauf 51589952643) lag die Kontoübersicht einmal über
100 ms. Auf einem langsamen Runner ist die Reserve also klein; ein solcher Abbruch hält nur dieses Image auf, der nächste
Lauf veröffentlicht den Stand. Häuft sich das, ist der nächste Schritt, die nach dem Lesen nacheinander laufenden Abfragen
der Übersicht (Pläne, Builds, Lebenszeichen) zu messen und zu kürzen.

## Schranke vor dem Push

`docker-publish.yml` misst das gebaute amd64-Image vor jedem Push (`scripts/perf-e2e.sh`, `perf-e2e.py check`). Sie bricht ab bei:
Board oder Karte einzeln über 150 ms oder 150 kB, Fehlern, oder unter Last (120 s) einem p95 über dem Ziel (Lesen 100, Schreiben
150, Endpunkte mit eigener Grenze wie in der Tabelle). Ausnahmen gibt es keine.

## Seitenzeiten

Echte PWA, Chromium auf dem Runner, ohne Netzwerkdrossel: sichtbarer Inhalt beim 1. / 2. Öffnen, API-Menge beim 1. Öffnen.
„Nachher“ enthält auch die neue Web-App aus anderen Karten; die Verbesserung ist nicht allein der Server.

| Seite | vorher | nachher |
|---|---|---|
| Projekt, Liste, 1280 px, hell | 2,1 / 2,0 s, 7,0 MB | 1,0 / 0,3 s, 0,2 MB |
| Projekt, Board, 1280 px, hell | 3,4 / 3,0 s, 14,5 MB | 1,0 / 0,4 s, 0,3 MB |
| Karte, 200 Anhänge, 1280 px, hell | 2,1 / 2,7 s, 45,5 MB | 1,5 / 0,5 s, 1,4 MB |
| Projekt, Liste, 1280 px, dunkel | 2,0 / 2,0 s, 7,1 MB | 0,9 / 0,4 s, 0,2 MB |
| Projekt, Board, 1280 px, dunkel | 3,0 / 2,8 s, 24,9 MB | 0,9 / 0,4 s, 0,3 MB |
| Karte, 200 Anhänge, 1280 px, dunkel | 3,3 / 2,9 s, 37,8 MB | 1,0 / 0,5 s, 0,5 MB |
| Projekt, Liste, 390 px, hell | 2,1 / 2,2 s, 7,0 MB | 0,9 / 0,3 s, 0,2 MB |
| Projekt, Board, 390 px, hell | 3,1 / 3,1 s, 14,5 MB | 0,9 / 0,4 s, 0,2 MB |
| Karte, 200 Anhänge, 390 px, hell | 3,3 / 1,2 s, 27,1 MB | 1,6 / 1,0 s, 1,4 MB |
| Projekt, Liste, 390 px, dunkel | 2,0 / 2,7 s, 7,1 MB | 0,9 / 0,3 s, 0,2 MB |
| Projekt, Board, 390 px, dunkel | 3,1 / 3,1 s, 21,6 MB | 0,9 / 0,4 s, 0,2 MB |
| Karte, 200 Anhänge, 390 px, dunkel | 1,9 / 1,4 s, 30,9 MB | 1,5 / 0,5 s, 0,4 MB |

Die Zeilen „Karte“ sind vom Stand vor der folgenden Nachbesserung.

## Karte per Link: jede Anfrage einmal (24.12., f-f8720e5f)

`web/e2e/card-open-requests.spec.ts` (Karte mit 200 Anhängen, kalt per Link, 1280 px, SQLite), Backend-Abbild gleich, nur die PWA getauscht:

| | vorher (main ce7c7e1d) | nachher |
|---|---|---|
| Lesezugriffe beim Öffnen | 104 | 100 |
| doppelt gelesen | Anhangliste, Etiketten, Geräte (je 2×) | nichts |
| Karte und Anhänge sichtbar | 0,15 s | 0,15 s |
| Testergebnis | rot | grün |

Großes Projekt (1.500 Karten, Karte mit 200 Anhängen, MariaDB, 40 schreibende Agenten), Karte per Link bei 1280 px unter Last:
sichtbar nach 0,28 s vorher, 0,33 s nachher (ein Lauf je Stand, Unterschied ist Streuung). Solange die Agenten auf der offenen Karte schreiben, lädt sie Verlauf,
Ablauf und Planung live nach; das ist gewollt und zählt nicht als doppelt.

### Warum die Karte oben mit 1,0 bis 1,6 s steht und hier mit 0,2 bis 0,3 s

Die beiden Messungen sind nicht vergleichbar. „Seitenzeiten“ (1,0 bis 1,6 s, auch die Angabe „heute“ in der Karte) lief am 24.12. früh
auf einem gemeinsam genutzten GitHub-Testrechner mit dem Stand aus PR #320. Die Messung hier lief auf dem Mac mit einem neueren Stand
(`ce7c7e1d` und dieser Umbau) und eigenem Messskript. Beim Vergleich innerhalb eines Laufs ist die Zeit vorher und nachher praktisch gleich:
Der Gewinn dieser Nachbesserung sind die entfallenen Doppelabfragen, nicht eine kürzere Zeit. Auf dem GitHub-Testrechner misst die CI mit
dem neuen Stand 0,32 s (kleinerer Datenbestand: 40 Karten, SQLite).

„Vorher“ heißt auf den Projekt- und Board-Bildern „vor dem ganzen Auftrag“, auf den Kartenbildern „vor dieser Nachbesserung“ (`ce7c7e1d`).

Rohwerte: `card-link-pages-*.json`, `card-link-load-*.json` (je Stand ein Lauf).

Vergleichsbilder: `docs/screenshots/0192c7e4/`. Deploy-Fälle: [deploy.md](deploy.md). Rote Tests: `red.txt`. `before*.json` sind
frühere Werte vom Mac (colima, 2 Kerne).
