**Messwerte je Endpunkt vorher/nachher (Karte 0192C7E4)**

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

## Überholte Bilder an der Karte (30)

81340538-4DBD-48B0-BAA8-4CC2A4839F0C, 1007C83C-4AAD-4466-A132-F2744A995998, 0B9CCD23-CE99-4F9C-9168-AC648015B1B9, FAE86E6D-2D90-46CF-8633-D9A416FD30D7, 49F6E5AF-1EBB-4F25-B89D-E1CFC7C8465C, AF53F19E-3E33-498C-A874-6D5C92658204, 877C906A-C38D-448B-AB41-3F108577FC01, 67028DEF-567F-40A9-8241-934B819ABEE6, 31565B36-5E45-4987-BD8B-61732EA13CF3, 9B9AF4B7-AD2A-406D-9F88-766332CB51C1, 62E93CD1-934A-4621-8096-8414721B0DE8, 1FF7D94D-59D3-4E4C-913C-9C1F01949F1A, B9B94E97-6F1F-481D-A148-13CA9456A4CA, 2BB305F1-540B-49A1-99C0-1C538DF364BB, 1D980DCA-8146-4399-A903-7DD7019A6C9D, DD020FB3-F57F-4FA3-B45D-62BFE606EAAE, 13028AEE-E71B-401C-A982-DD18DFACF76A, 3CA6E55F-E01A-4050-9119-6C46883DE492, 5990FBA4-2650-4387-A67B-56D1B1DFDDD5, B8C1F411-FAB3-4095-BF6C-90F1E178001C, C0C56005-7B71-4095-A8E0-E28838601371, D47C22B6-62FD-4D3D-8682-00EE9D9BCDAA, 086FD91D-17EE-408F-919A-F471227E86B4, 1156A84D-18E3-493A-80A9-7C12051E2D50, E9CC2006-8610-45AF-BDF5-B2A753186132, 67D96E76-C2B7-47A7-A30D-91ECF0512C5A, 35FAC4AD-B470-487E-BDB8-53F96ED27D27, 5779FD1D-1666-4FE9-8F04-C8814A3A5B3C, 2ACCDED2-F658-4060-BD9A-AC1751B77121, A42FEAD6-ABB6-4225-B2AD-2026B2BC3D23
