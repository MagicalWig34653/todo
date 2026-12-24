# Inventar f-a3a0b527, Bilder nachgebessert in f-f8720e5f

| Zustand/Ansicht | Bild | Anhang-ID |
|---|---|---|
| Großes Projekt, Liste, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-light.png | Brain (neu hochladen) |
| Großes Projekt, Liste, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-dark.png | Brain (neu hochladen) |
| Großes Projekt, Board, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-light.png | Brain (neu hochladen) |
| Großes Projekt, Board, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-dark.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-light.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-dark.png | Brain (neu hochladen) |
| Großes Projekt, Liste, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-light.png | Brain (neu hochladen) |
| Großes Projekt, Liste, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-dark.png | Brain (neu hochladen) |
| Großes Projekt, Board, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-light.png | Brain (neu hochladen) |
| Großes Projekt, Board, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-dark.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-light.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-dark.png | Brain (neu hochladen) |
| Board: „5 weitere erledigte anzeigen“, hell, 1280 px | ../../screenshots/0192c7e4/board-more-desktop-light.png | Brain (neu hochladen) |
| Board: „5 weitere erledigte anzeigen“, dunkel, 1280 px | ../../screenshots/0192c7e4/board-more-desktop-dark.png | Brain (neu hochladen) |
| Board: „5 weitere erledigte anzeigen“, hell, 390 px | ../../screenshots/0192c7e4/board-phone-light.png | Brain (neu hochladen) |
| Board: „5 weitere erledigte anzeigen“, dunkel, 390 px | ../../screenshots/0192c7e4/board-phone-dark.png | Brain (neu hochladen) |

Die Bilder sind am 24.12. neu aufgenommen; Kopfzeilen und Markierungen danach nachgebessert (deshalb neu hochzuladen). Überholt sind alle früheren Bilder an der Karte: A42FEAD6-ABB6-4225-B2AD-2026B2BC3D23,
2ACCDED2-F658-4060-BD9A-AC1751B77121, 5779FD1D-1666-4FE9-8F04-C8814A3A5B3C, 35FAC4AD-B470-487E-BDB8-53F96ED27D27,
8FDAD9A3-C74E-477B-BB6E-98B2F411101E, 54553288-4033-438B-A523-A8F0B86E091D, 7773C29E-42F3-455B-AB1B-5286F71AAD47,
A8846BD1-56AA-4F47-B597-734C9EA03FC8, EC76F3F2-84F5-4EDC-B7F2-3C23063476B6, E18FDE86-AAAB-46C5-8BF3-F2B4B855A11E,
4F9DCC9A-05FA-464E-881A-6F6F3E4CA91C, A5E294B2-305A-4F6D-AA46-FD9AB11C3A6D, FA28F101-8E08-4FF6-AF0E-338EC25154CB,
314C8B26-3377-4165-AEAB-240129325946, 1C91FE84-C90A-4091-8225-E82B0D263DDF, 71E6B561-A12F-4A80-8FF3-3FAF143872AE.

| Kriterium | Beleg |
|---|---|
| 1 Alles sofort da (Zielumgebung: lokale Datenbank mit Testdaten und Last) | Lauf mit MariaDB, 1.500 Karten, Karte mit 200 Anhängen, 40 schreibenden Agenten, alte und neue PWA: Karte per Link nach 0,28 s / 0,33 s sichtbar; Bilder card-*; README.md „Karte per Link“ |
| 2 Unter 1 s, jede Anfrage einmal, in CI gemessen, erst rot dann grün | web/e2e/card-open-requests.spec.ts; rot mit alter PWA (104 Lesezugriffe, 3 doppelt), grün 0,15 s; PR-CI 51529955018: 0,32 s, 97 Zugriffe, nichts doppelt; E2E 51533679561: 15 Specs grün |
| 3 Messwerte vorher/nachher | README.md (Tabellen je Endpunkt und „Karte per Link“) |
| 4 Bilder, Inventar | diese Datei; docs/screenshots/0192c7e4/ (Vergleich Board 1280 wiederhergestellt, Knopf-Bilder board-more-* und board-phone-* mit „Hier prüfen“, Handy-Zeiten ohne „fertig nach“) |
| 5 PR mit grüner CI in main | https://github.com/MagicalWig34653/todo/pull/332 |

Selbstabnahme (24.12.): keine Änderung an Markup oder Gestaltung, nur wann gelesen wird. Angesehen: Karte per Link bei 390 und 1280 px, hell und dunkel, voll.
Nicht geprüft: 820 px; Zustände leer/ladend/Fehler wurden nicht neu aufgenommen (Code unverändert, außer dass die Anhangliste aus dem Kartenabruf kommt und
bei dessen Fehlschlag wie bisher selbst gelesen wird). HIG: H2, H9, H48 an diesen Bildern ohne Befund; H45, H46, H49 nicht neu geprüft; übrige Zeilen unberührt.
