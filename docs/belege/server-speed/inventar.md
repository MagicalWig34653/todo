# Inventar f-a3a0b527

| Zustand/Ansicht | Bild | Anhang |
|---|---|---|
| Großes Projekt, Liste, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-light.png | Brain |
| Großes Projekt, Liste, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/project-desktop-dark.png | Brain |
| Großes Projekt, Board, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-light.png | Brain |
| Großes Projekt, Board, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/board-desktop-dark.png | Brain |
| Karte mit 200 Anhängen, hell, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-light.png | Brain |
| Karte mit 200 Anhängen, dunkel, 1280 px, vorher/nachher | ../../screenshots/0192c7e4/card-desktop-dark.png | Brain |
| Großes Projekt, Liste, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-light.png | Brain |
| Großes Projekt, Liste, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/project-mobile-dark.png | Brain |
| Großes Projekt, Board, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-light.png | Brain |
| Großes Projekt, Board, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/board-mobile-dark.png | Brain |
| Karte mit 200 Anhängen, hell, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-light.png | Brain |
| Karte mit 200 Anhängen, dunkel, 390 px, vorher/nachher | ../../screenshots/0192c7e4/card-mobile-dark.png | Brain |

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
