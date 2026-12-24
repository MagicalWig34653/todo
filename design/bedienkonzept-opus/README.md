# Bedienkonzept PWA und Swift-App – Opus-Entwurf

Todolino-Karte `03BA5012` („Neues Bedienkonzept für PWA und Swift-App, zwei Entwürfe“). Dieser Ordner enthält den unabhängigen Opus-Entwurf. Kein Produktcode wurde geändert.

**Kernidee:** vier Orte (Eingang, Projekte, Planen, Agenten) und zwei Werkzeuge (Neu, Suche/Befehle), gleich in PWA und SwiftUI. Eingang vereint „Für dich“, die Entscheidungen der Kommandozentrale und Zugriffsanfragen. Verbindungen (Brain, Wächter, Claude Code) bekommen einen Ort mit Projekten und Vollmacht je Verbindung. Die Zustimmung für neue Verbindungen startet mit einer Vorauswahl.

## Dateien

| Pfad | Inhalt |
|---|---|
| `konzept.html` | Quelle des Konzepts (druckoptimiert, A4, Inhaltsverzeichnis, Kurzfassung auf Seite 1) |
| `konzept.pdf` | Erzeugtes PDF (15 Seiten, ca. 2,2 MiB) |
| `dummies/iphone.html` | Klickdummy iPhone 390×844 im iOS-Stil (Tab-Leiste, Sheets): Bildschirme `#eingang`, `#projekte`, `#projekt`, `#karte`, `#verbindung`, `#einstellungen`, `#neu`, `#suche`, `#agenten`, `#planen` |
| `dummies/desktop.html` | Klickdummy Desktop 1440×900: `#eingang`, `#projekt`, `#karte` (Inspektor), `#verbindung` (Zustimmung), `#einstellungen`, `#neu`, `#suche` (Befehlspalette), `#agenten`, `#planen` |
| `dummies/dummy.css`, `dummies/dummy.js` | Gemeinsame Farb-Tokens (hell/dunkel), Bildschirmwechsel per `#hash`, Inline-Symbole |
| `screenshots/<screen>-<iphone\|desktop>-<hell\|dunkel>.png` | 38 Bilder (iPhone @2x) |
| `screenshots/pdf/*.jpg` | Verkleinerte JPEGs für das PDF |
| `heute/*.jpg` | Echte Aufnahmen der heutigen PWA (Kopie aus `design/ux-konzept/ist`, 26.11.2026) |
| `render.mjs` | Rendert Screenshots, prüft Kontrast (≥ 4,5:1), Überlauf und Tab-Leisten-Überdeckung, erzeugt das PDF |

Klickdummies im Browser öffnen: `dummies/iphone.html` bzw. `dummies/desktop.html`. Das Farbschema folgt dem System; erzwingen mit `?theme=hell` oder `?theme=dunkel`.

## Rendern

```sh
cd /Users/linolaske/Development/PhpstormProjects/todo/web
node /Users/linolaske/Development/worktrees/todolino-bedienkonzept-opus/design/bedienkonzept-opus/render.mjs        # Screenshots + PDF
node …/render.mjs shots   # nur Screenshots und Prüfungen
node …/render.mjs pdf     # nur konzept.pdf
```

Das Skript nutzt das Playwright (Chromium) aus `web/node_modules` des Hauptrepos. Es endet mit Code 1, wenn es Kontrast- oder Layoutprobleme oder fehlende Bilder findet.

## Annahmen

- Klickzahlen gelten ab „App offen in irgendeinem Projekt“; Tippen von Text und Scrollen zählen nicht. Spannen (z. B. 4–6) entstehen durch zwei heutige Wege.
- Lino hat etwa 12 eigene Projekte; die Zustimmungsseite hat heute keine Vorauswahl (`web/src/routes/consent/+page.svelte`).
- Bilder einer Karte liegen im Reiter Übersicht; die Brain-Vollmacht wird über Bearbeiten und Speichern geändert.
- Push-Aktionen mit Antwortoptionen sind über dynamische Kategorien bzw. `UNTextInputNotificationAction` machbar (nicht geprüft).
- Die „heute“-Bilder sind vom 26.11.2026; seither kam „Kosten“ in die Seitenleiste.

## Offene Fragen an Lino

1. „Agenten“ als eigener iPhone-Tab (5 Tabs) oder in den Eingang (4 Tabs)?
2. Darf „Eingang“ umgedeutet werden (heute: Aufgaben ohne Datum → künftig „Planen › Ohne Datum“)?
3. Karte auf dem Desktop: Inspektor rechts (Vorschlag) oder weiter großes Fenster?
4. Welche Vorauswahl bei neuen Verbindungen: „wie Brain“, eine feste Projektgruppe oder die letzte Wahl?
5. „Review freigeben“ direkt aus der Mitteilung (mit Face ID) erlauben oder nur Rückfragen?

## Migrationsreihenfolge (vertikale Schritte, noch nichts umgebaut)

1. Verbindung zulassen mit Vorauswahl; Zugriffsanfragen in Swift.
2. Eingang statt „Für dich“ + „Überblick“ (Weiterleitungen, altes Eingang → „Ohne Datum“, ein Badge).
3. iPhone-Tabs vereinheitlichen (PWA ohne Schublade, Swift: Jetzt → Agenten).
4. Karte: eine Darstellung (Inspektor/Sheet, Stand-Block oben).
5. Eine Erfassung „Neu“ mit Schalter „An Agent geben“.
6. Agenten-Ort (Jetzt, Läufe, Brain, Kosten), „An Agent geben“ an der Karte.
7. Einstellungen neu ordnen (5 Gruppen, Verwaltung in 2 Seiten, Swift mit Unterseiten).
8. Suche + Befehlspalette (⌘K) inkl. Einstellungen.
9. Push-Aktionen in Swift.

Details, Belege (Datei:Zeile) und die volle Klicktabelle stehen in `konzept.pdf`.
