# Inventar f-a3a0b527, Bilder nachgebessert in f-f8720e5f

| Zustand/Ansicht | Bild | Anhang-ID |
|---|---|---|
| Großes Projekt, Liste, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-light.png | Brain (neu hochladen) |
| Großes Projekt, Liste, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-dark.png | Brain (neu hochladen) |
| Großes Projekt, Board, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-light.png | Brain (neu hochladen) |
| Großes Projekt, Board, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-dark.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-light.png | AF53F19E-3E33-498C-A874-6D5C92658204 |
| Karte mit 200 Anhängen, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-dark.png | 49F6E5AF-1EBB-4F25-B89D-E1CFC7C8465C |
| Großes Projekt, Liste, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-light.png | Brain (neu hochladen) |
| Großes Projekt, Liste, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-dark.png | Brain (neu hochladen) |
| Großes Projekt, Board, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-light.png | Brain (neu hochladen) |
| Großes Projekt, Board, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-dark.png | Brain (neu hochladen) |
| Karte mit 200 Anhängen, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-light.png | FAE86E6D-2D90-46CF-8633-D9A416FD30D7 |
| Karte mit 200 Anhängen, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-dark.png | 0B9CCD23-CE99-4F9C-9168-AC648015B1B9 |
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
| 1 | Echter Lauf (GitHub 51481448646, MariaDB, echte PWA), Vergleichsbilder oben: Projekt und Board 0,9–1,0 s, Karte 1,0–1,6 s beim 1. Öffnen; 2. Öffnen 0,3–1,0 s |
| 2 | README.md, measure-*.json und load-*.json (Lauf 51481448646): p50/p95, Abfragen, Größe vorher/nachher |
| 3 | PR #296 (21cddca): AttachmentCachingTests; rot in red.txt (5 Prüfungen in 2 von 7 Tests), grün in CI |
| 4 | Einzeln erreicht (Board und Karte unter 150 ms und 150 kB); Schreiben unter Last erreicht; TEILWEISE OFFEN: vier Leseziele unter Last verfehlt (README.md). Schranke vor dem Push in docker-publish.yml |
| 5 | PR #296, #302 gemergt; PR #320 |
| Erledigte auf Knopfdruck | web/e2e/project-done-more.spec.ts (Chromium, GitHub), web/tests/project-lean.test.ts |
| Deploy-Fälle | deploy.md (Lauf 51492328055, echte Skripte im Swarm) |
