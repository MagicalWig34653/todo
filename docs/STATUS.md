# Status

## 22.12.2026: Logo B2 in PWA und App (`AB57FEDE`, f-c052435c; kein Deploy)

- Quelle `design/icon/logo.mjs` (B2, bis 64 px B); `web/scripts/build-icons.mjs` erzeugt `web/static` und `design/icon/apple`. Icon „Bausteine“ entfernt.
- PWA: neue Icons (`?v=3`), Logo auf Anmelde-/Einrichtungsseite (B2), in der Seitenleiste (B). App-Repo `brain/todolino-logo-b2`: Asset-Katalog statt `.icon`, Logo auf dem Anmeldebildschirm.
- Prüfung: `icons.test.ts` rot (1e417175), dann grün; vitest 1529/1529, E2E `app-icons` und `icons` grün gegen echtes Backend (Anmeldelogo zuerst rot).
- Offen: PR/CI, TestFlight; echte Geräte nicht geprüft.

## 22.12.2026: Vier Logo-Entwürfe zur Wahl (`AB57FEDE`, f-f1ab632e, PR #242; kein Deploy)

- `design/icon/drafts-2026-12-22/`: A Haken aus Punkten, B Punktraster, C wachsender Haken, D zwei Punkte dick; hell/dunkel, eigene 16-px-Fassungen, ohne Blau/Violett.
- Test `marks.test.mjs` rot (`docs/belege/logo-drafts-red.txt`), dann grün (`logo-drafts-green.txt`); PR-CI grün (Lauf 51026660984, `bc1d9ab6`).
- Lino wählte B mit zweiter Punktreihe (Frage `0E838879`); B2 gebaut (`sheet-b2-*.png`, Test rot/grün `docs/belege/logo-drafts-b2-*.txt`).
- Nach Abnahme: Bildzeile nennt die gezeichneten Punktzahlen, helle Akzentfarbe heißt „Ocker“, Belegbild mit Prüfhinweis; Test rot/grün `docs/belege/logo-drafts-abnahme-*.txt`. Gültige Anhänge: `3D49C371`, `478D8DD7` (A bis D), `A4BDB371`, `CE7B6291` (B/B2), `AD161C68` (Beleg).
- Offen: Bestätigung von B2 (Frage `32392F67`), danach Einbau in PWA und App.

