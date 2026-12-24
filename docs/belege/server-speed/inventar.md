# Inventar f-a3a0b527

| Zustand/Ansicht | Bild | Anhang |
|---|---|---|
| Großes Projekt, Liste, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-light.png | 8FDAD9A3-C74E-477B-BB6E-98B2F411101E |
| Großes Projekt, Liste, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-dark.png | 54553288-4033-438B-A523-A8F0B86E091D |
| Großes Projekt, Board, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-light.png | 7773C29E-42F3-455B-AB1B-5286F71AAD47 |
| Großes Projekt, Board, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-dark.png | A8846BD1-56AA-4F47-B597-734C9EA03FC8 |
| Karte mit 200 Anhängen, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-light.png | EC76F3F2-84F5-4EDC-B7F2-3C23063476B6 |
| Karte mit 200 Anhängen, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-dark.png | E18FDE86-AAAB-46C5-8BF3-F2B4B855A11E |
| Großes Projekt, Liste, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-light.png | 4F9DCC9A-05FA-464E-881A-6F6F3E4CA91C |
| Großes Projekt, Liste, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-dark.png | A5E294B2-305A-4F6D-AA46-FD9AB11C3A6D |
| Großes Projekt, Board, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-light.png | FA28F101-8E08-4FF6-AF0E-338EC25154CB |
| Großes Projekt, Board, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-dark.png | 314C8B26-3377-4165-AEAB-240129325946 |
| Karte mit 200 Anhängen, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-light.png | 1C91FE84-C90A-4091-8225-E82B0D263DDF |
| Karte mit 200 Anhängen, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-dark.png | 71E6B561-A12F-4A80-8FF3-3FAF143872AE |

Die vier früheren Bilder an der Karte (A42FEAD6-ABB6-4225-B2AD-2026B2BC3D23, 2ACCDED2-F658-4060-BD9A-AC1751B77121,
5779FD1D-1666-4FE9-8F04-C8814A3A5B3C, 35FAC4AD-B470-487E-BDB8-53F96ED27D27) sind damit überholt.

| Kriterium | Beleg |
|---|---|
| 1 | Echter Lauf (GitHub 51431614598, MariaDB, PWA aus main), Vergleichsbilder oben: Projekt 0,9–1,0 s, Board 1,4 s, Karte 1,6–1,8 s beim 1. Öffnen; 2. Öffnen 0,4–1,3 s |
| 2 | README.md und same-runner-*.json (Lauf 51424308434): p50/p95, Abfragen, Größe vorher/nachher |
| 3 | PR #296 (21cddca): AttachmentCachingTests; rot in red.txt (5 Prüfungen in 2 von 7 Tests), grün in CI |
| 4 | Einzeln erreicht (Board und Karte unter 150 ms und 150 kB); Schreiben unter Last erreicht; TEILWEISE OFFEN: vier Leseziele unter Last verfehlt (README.md). Schranke vor dem Push in docker-publish.yml |
| 5 | PR #296 gemergt (21cddca); PR #302 |
| Deploy-Fälle | deploy.md (Lauf 51412366377) |
