# Gestaltung „Todolino Graphit“

Verbindlich für alle Bereiche der PWA und später der Apple-App. Eigene Werte, nichts aus Mullion, Loadstar oder anderen
Vorlagen kopieren (keine Dateien, Texte, Symbole, Bilder). Stand 22.12.2026.

## Wo es liegt

| Was | Datei |
|---|---|
| Farben, Flächen, Schatten (hell und dunkel) | `web/src/lib/theme/tokens.css` |
| Zuordnung zu den Komponentennamen, Schriften, Radien, `label-mono` | `web/src/routes/layout.css` |
| Grundbausteine | `web/src/lib/components/ui/` (Button, Badge, Input, Textarea, Select, Checkbox, Label, DotMeter) |
| Akzent je Konto | `web/src/lib/theme/accent.ts` |
| Prüfungen | `web/tests/design-tokens.test.ts`, `web/tests/dot-meter.test.ts`, `web/e2e/design-foundation.spec.ts` |

Schriften werden selbst ausgeliefert (Pakete `@fontsource-variable/geist`, `geist-mono`, `doto`, alle SIL OFL 1.1; Lizenztexte
in `web/static/licenses/`).

## Regeln

- **Flächen** von hinten nach vorn: `canvas` (hinter schwebenden Flächen), `panel` (Seite), `raised` (Karten), `sunken`
  (Spalten, Felder, Kacheln), `hover`.
- **Text** in drei Stufen (`text`, `text-2`, `text-3`); jede erreicht auf jeder Fläche 4,5:1. Kleinste Schrift 12 px.
- **Farbe bedeutet etwas:** ein Akzent (vom Konto wählbar), `ok`/`warn`/`bad` nur für Zustand. Keine festen Farbwerte
  in Komponenten.
- **Schrift:** Geist für Text, Geist Mono für Abschnittsbeschriftungen (`label-mono`), Chips und IDs, Doto (`font-dot`)
  nur für große Kennzahlen.
- **Formen:** Knöpfe und Chips rund, Karten `rounded-xl` (rund 20 px), Kacheln und Felder `rounded-md`/`rounded-lg`.
  Kein Schlagschatten auf Karten.
- **Fortschritt** immer als `DotMeter`; der Wert steht daneben oder im Namen der Anzeige. Punkte tragen nie allein eine
  Information.
- **Abschnittsüberschrift** immer `label-mono`, nie eigene Klassenkette.
- **Leerzustand:** ein Satz, was fehlt und was man tut. Jede Anlegen-Aktion steht je Seite genau einmal; wenn der Knopf
  schon in Kopf oder Seitenleiste sichtbar ist, verweist der Leerzustand darauf statt ihn zu wiederholen.
- **Keine Einzelgestaltung je Seite:** Was zwei Seiten brauchen, wird ein Baustein in `components/ui/`.

## Zielbilder

Entwurf mit erfundenen Daten, Ordner [konzepte/todolino-gestaltung/zielbilder](konzepte/todolino-gestaltung/zielbilder/):
Board, Karte, Einstellungen und Menü, je hell und dunkel. Sie zeigen die Richtung (Aufteilung, Dichte), nicht neue
Funktionen. Die Bereiche und ihre Aufträge stehen in [konzepte/todolino-gestaltung/karten.md](konzepte/todolino-gestaltung/karten.md).

Die Übersicht mit Widgets hat ihr eigenes Konzept ([konzepte/dashboard-widgets.md](konzepte/dashboard-widgets.md)) und
ersetzt den Übersichts-Teil des Entwurfs vom 21.12. (Commit `b6f8f6ce`, Branch `brain/6d4bb1c9-dashboard-concept`).
Das Logo ist ein eigener Auftrag.
