# Selbstabnahme: UX-Umbau Schritt 6 (`CA6A7FE4`), nach der Nachforderung

## Befund → Commit/Beleg

| Nachforderung | Befund | Was jetzt gilt | Commit | Beleg (Bild, Test in `web/e2e/settings-pages.spec.ts`) |
|---|---|---|---|---|
| 1 | B1, B8 | „Agenten-Zugriff“ wie §4: eine Zeile je Verbindung mit Projekten, Schalter „Vollmacht“, Details klappen dort auf; zwei Klicks | `e10963c3` | agenten-zugriff, vollmacht-*; „one row per connection“ |
| 2 | B1 | „Zugriff ändern“ (Projekte der Verbindung) und „Vollmacht-Umfang ändern“ | `e10963c3` | vollmacht-aktiv |
| 3 | B2 | Die Knöpfe führen zum Abschnitt | `e10963c3` | nach-anwendungen, nach-sicherheit, nach-agenten; „each button lands“ |
| 4 | B3 | „Teams verwalten“ und die doppelte Karte „Meine Teams“ sind entfernt | `e10963c3` | berechtigungen, teams |
| 5 | B4 | Hinweis „Die Vollmacht wirkt zurzeit nirgends“ mit beiden Auswegen; „Projekte: keine“ statt „–“ | `e10963c3`, `0f9c3d0d` | vollmacht-ohne-projekt; „without any project“ |
| 6 | B5 | Name ganz lesbar, Kennung höchstens zwei Zeilen, Aktionen als Knöpfe | `e10963c3` | admin-accounts; „account row keeps“ |
| 7 | B6, B9 | Jede Überschrift nur einmal, Abschnittsbeschreibungen entfernt | `e10963c3` | account, appearance, teams; „never repeats“ |
| 8 | B7 | „Hier prüfen“ im Bild; alte Adresse mit aufgerufener und neuer Adresse; Erfolgsfälle belegt | `e10963c3`, `0f9c3d0d` | alte-adresse, nach-* |
| 9 | B10 | Bilder für Nicht-Admin, leer, Laden, Fehler; Prüflisten durchgegangen (unten) | `e10963c3`, `0f9c3d0d` | nicht-admin-*, leer, laden, fehler |
| Nit | B11 | „Abmelden“ steht auf der Seite Konto, nicht mehr in der Liste | `e10963c3` | abmelden; „sign out is on“ |
| Nit | B12 | Kein heller Kasten mehr um die angesprungene Überschrift | `e10963c3` | alte-adresse |
| Nit | B13 | Unverändert: „Push (APNs)“, „starttls/none“, „aus“ bestehen schon vorher und sehen nur Administratoren | – | admin-delivery, admin-rules |
| Nit | B14 | Commit-Angaben in STATUS und Security-Gegenlesen berichtigt | Docs-Commit dieses Zweigs | docs/STATUS.md |

## Soll/Ist

| Soll (Karte, Konzept §4/§7, Nachforderung) | Ist | Stand |
|---|---|---|
| Zehn Seiten, alte Adressen springen zum Abschnitt | wie beschrieben, 36 alte Seiten zugeordnet (docs/UX-EINSTELLUNGEN.md) | erledigt |
| Agenten-Zugriff verbindungszentriert | Zeile je Verbindung mit Projekten, Schalter, Details | erledigt |
| Sicherheitsbestätigungen unverändert | Erteilen und Widerrufen bestätigen wie vorher; zweites Gegenlesen ohne offene Funde | erledigt |
| Bilder 390/1280 hell/dunkel mit „Hier prüfen“ | inventar.md | erledigt |
| Startanleitung zum Selberklicken | unten | erledigt |

## Prüflisten

- Heuristiken: Rückmeldung beim Speichern und Fehler stehen in der betroffenen Zeile; Abbrechen vorhanden; Einschalten und
  Widerrufen mit Bestätigung; gleiche Dinge heißen gleich.
- Zustände: leer, Laden, Fehler, ohne Rechte, Vollmacht aktiv/aus/widerrufen/ohne Projekt, Bilder bei 390 und 1280 px hell und dunkel; bei 320 und 768 px nur auf seitliches
  Überlaufen gemessen, ohne Bilder.
- Wording: „Projekte: –“ und der alte Pfad in Hilfe Schritt 4 beim Durchgang gefunden und behoben. Rest B13.
- Barrierefreiheit: Schalter ist `role="switch"` mit Namen, Fokus bleibt nach Erteilen/Widerrufen/Abbrechen erhalten.
  Gemessen bei 320, 390 und 768 px: bei 768 px liefen fünf Seiten seitlich über und „Alle Einstellungen“ war 20 px
  hoch; beides behoben (`2dee2a8f`). Keine Konsolenfehler. Textlinks im Fließtext bleiben 17 px hoch (Ausnahme nach
  WCAG 2.5.8).
- Linos Kritiken: keine zwei Listen derselben Verbindung mehr, kein toter Knopf, Handy ohne seitliches Scrollen.

## Offen

- B13 (Fachwörter in der Verwaltung).
- `docs-site/screenshots/berechtigungen.png` zeigt noch die entfernte Karte „Meine Teams“.

## Selbst klicken (Wegwerf-Instanz)

```sh
docker pull ghcr.io/magicalwig34653/todo-backend:edge
docker run --rm -p 127.0.0.1:8080:8080 -e DATABASE_DRIVER=sqlite -e DB_NAME=/tmp/t.sqlite -e RP_ID=localhost \
  -e RP_NAME=Todolino -e RP_ORIGIN=http://localhost:8080 -e OAUTH_ISSUER=http://localhost:8080 \
  -e BOOTSTRAP_TOKEN=nur-wegwerf -e SETTINGS_ENCRYPTION_KEY="$(openssl rand -base64 32)" --entrypoint sh \
  ghcr.io/magicalwig34653/todo-backend:edge \
  -c 'todo-app migrate --yes && exec todo-app serve --env production --hostname 0.0.0.0 --port 8080'
```

Danach `http://localhost:8080/setup` (Setup-Code `nur-wegwerf`). `edge` ist der Stand von `main`. Mit Strg-C ist die
Instanz samt Daten weg. Eine Instanz mit schon angelegten Verbindungen: `scripts/verbindungen-wegwerf.sh`.
