# Status

## 22.12.2026: Übersicht im v2-Design (`6D4BB1C9`, f-5a71eaa0; kein Deploy)

- Übersicht aus Katalogbausteinen (Punktschirm mit Woche/Monat/Jahr, Striche je Projekt, Ring), Handy/Tablet/Rechner; neu `ui/dial` und `donePerDay`.
- Davor: Hellgrau als Standard-Hell (PR #254), Orange als Akzent mit fester Sprechtaste und Handy-Leiste.

## 22.12.2026: Logo B2 in PWA und App (`AB57FEDE`, f-c052435c; kein Deploy)

## 22.12.2026: Übersicht mit Widgets ist die Startseite (`6D4BB1C9`, f-c493c7b0; kein Deploy)

- Konzept PR #241 gemergt (`ac1a4195`). Bau in drei PRs: Daten (`command-center.yaml` 1.21.0, `identity.yaml` Layout je Konto, Handbuch 1.103.0), Oberfläche (`/` = Übersicht, `/overview` leitet um), Gestaltung.
- `/overview` auf Kontoebene entfällt; Board, Fragen und Reviews je Projekt bleiben, Entscheidungen weiter unter „Für dich“. Entscheidungen: `ENTSCHEIDUNGEN.md` (22.12.2026).

## 22.12.2026: Gemeinsame Gestaltungsgrundlage (f-7e01a5b0, Branch `brain/app-design-foundation`; kein Deploy)

- Quelle `design/icon/logo.mjs` (B2, bis 64 px B); `web/scripts/build-icons.mjs` erzeugt `web/static` und `design/icon/apple`. Icon „Bausteine“ entfernt.
- PWA: neue Icons (`?v=3`), Logo auf Anmelde-/Einrichtungsseite (B2), in der Seitenleiste (B). App-Repo `brain/todolino-logo-b2`: Asset-Katalog statt `.icon`, Logo auf dem Anmeldebildschirm.
- Prüfung: `icons.test.ts` rot (1e417175), dann grün; vitest 1529/1529, E2E `app-icons` und `icons` grün gegen echtes Backend (Anmeldelogo zuerst rot).
- App-PR todo-apple #144 gemergt; TestFlight 0.1.1 (93) für iOS und macOS hochgeladen, intern, „Was testen“ gesetzt.
- Offen: PR #249; echte Geräte nicht geprüft.

## 22.12.2026: Vier Logo-Entwürfe zur Wahl (`AB57FEDE`, f-f1ab632e, PR #242; kein Deploy)

- `design/icon/drafts-2026-12-22/`: A Haken aus Punkten, B Punktraster, C wachsender Haken, D zwei Punkte dick; hell/dunkel, eigene 16-px-Fassungen, ohne Blau/Violett.
- Test `marks.test.mjs` rot (`docs/belege/logo-drafts-red.txt`), dann grün (`logo-drafts-green.txt`); PR-CI grün (Lauf 51026660984, `bc1d9ab6`).
- Lino wählte B mit zweiter Punktreihe (Frage `0E838879`); B2 gebaut (`sheet-b2-*.png`, Test rot/grün `docs/belege/logo-drafts-b2-*.txt`).
- Nach Abnahme: Bildzeile nennt die gezeichneten Punktzahlen, helle Akzentfarbe heißt „Ocker“, Belegbild mit Prüfhinweis; Test rot/grün `docs/belege/logo-drafts-abnahme-*.txt`. Gültige Anhänge: `3D49C371`, `478D8DD7` (A bis D), `A4BDB371`, `CE7B6291` (B/B2), `AD161C68` (Beleg).
- Offen: Bestätigung von B2 (Frage `32392F67`), danach Einbau in PWA und App.

## 22.12.2026: Neues Design v2, Grundlage und Komponentenkatalog (Karte `9C1AE0C6`, f-7c821217; Branch `brain/todolino-v2-foundation`, kein Deploy)

- Fertig: Farben und Schrift v2 (ohne Doto), Bewegung in `lib/theme/motion.css`, Katalog in `lib/components/ui/`, Katalogseite `/catalog` (nur Entwicklungsserver), Regel in `docs/GESTALTUNG.md` und `CLAUDE.md` mit Prüftest.
- Als Nächstes: Übersicht und Board mit dem Katalog bauen; Menüzeile, Dialog, leeren Zustand beim Seitenumbau nach `ui/` verschieben; `DotMeter` und `DayMeter` durch `Ticks` ersetzen.
- Vergleichsbilder der Katalogseite neu erzeugen: `npx playwright test e2e/component-catalog.spec.ts --update-snapshots` (Mac) und dasselbe im Container `mcr.microsoft.com/playwright:v1.65.0-noble` (Linux).

## 22.12.2026: Schwebende Seitenleiste in Geräteform (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-floating-sidebar`, kein Deploy)

- Ab 768 px: schmale Geräteleiste (Zeichen, Lochgitter, Sprechtaste, Tagesanzeige, Einstellungen) und schwebende Tafel (Name, Glocke, Aufgabe, Assistent, Bereiche, Projekte). Eingeklappt bleibt die Geräteleiste.
- Die Sprechtaste ersetzt den Zeilenknopf „Mit dem Brain sprechen“; Einstellungen gibt es nur noch über die Taste unten.
- Bei offenem Assistenten wird die Tafel unter 1280 px schmaler; unter 520 px Fensterhöhe zeigt die Tagesanzeige nur die Zahlen. Schon vorher eng und unverändert offen: Assistent und Leiste nebeneinander bei 768 px (Inhalt unter 100 px).
- Handy unverändert; dafür liegt Lino nur ein Vorschlagsbild vor, Entscheidung offen.
- Prüfungen: `web/tests/day-progress.test.ts`, `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-floating.spec.ts`.
- Nicht Teil davon: `docs/GESTALTUNG.md`, Grundbausteine, Übersicht und Board (folgen); die Punkte-Optik bleibt.

## 22.12.2026: Überfahren wieder sichtbar (Karte `2BBC71DF`, f-111eef72; Branch `brain/todolino-sidebar-hover`, kein Deploy)

- Behoben: Seitenleiste, Glocke, Projektliste und alle übrigen Zeilen heben sich beim Überfahren wieder ab, hell und dunkel. Prüfungen: `web/tests/design-tokens.test.ts`, `web/e2e/sidebar-hover.spec.ts`. Nächster Schritt: schwebende Seitenleiste (zweiter PR); die Punkte-Optik bleibt (Lino, 22.12. 16:13).

## 06.12.2026: Nachforderung Bildansicht (Karte `992DDF0D`, f-c7fc2b1a; Branch `k5/bildansicht-zoom`, kein Deploy)
