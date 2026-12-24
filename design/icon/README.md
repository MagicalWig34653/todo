# Todolino – Logo

Punktraster 10 × 10 mit Haken aus zwei Punktreihen (**B2**); auf kleinen Icons die einreihige Fassung **B** (5 × 5).
Gewählt von Lino am 22.12.2026 (Karte `AB57FEDE`): „Ja B2 aber B wenn das Icon niedrig aufgelöst ist“.
Dieser Ordner ist die **einzige Quelle** für Apple und PWA.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `logo.mjs` | Auswahl und Rahmung: B2 und B, Farben, Grenze `SMALL_MAX` = 64 px |
| `drafts-2026-12-22/marks.mjs` | Geometrie der Punkte (aus der Auswahlrunde) |
| `apple/AppIcon.appiconset` | App-Icon in allen Größen (iOS hell/dunkel/getönt, macOS, watchOS), erzeugt |
| `apple/Logo.imageset` | Logo auf dem Anmeldebildschirm der App (PNG 1x–3x, hell und dunkel), erzeugt |
| `entwuerfe-2026-11/`, `drafts-2026-12-22/` | Archiv der Entwürfe |

| Farbe | Hell | Dunkel | Getönt |
| --- | --- | --- | --- |
| Grund | `#E9EAED` | `#121214` | `#000000` |
| Punkte | `#1A1A1C` | `#F5F4F0` | `#FFFFFF` |
| Blasse Punkte | `#B9BBC0` | `#3A3A3D` | `#3A3A3A` |
| Haken-Spitze | `#ff6a1a` | `#ff6a1a` | `#A0A0A0` |

Orange und heller Grund sind die Werte der App (`--accent-default`, `--panel`). Auf P3-Bildschirmen ist das Orange
`color(display-p3 0.979 0.401 0.006)`: in den SVG über `@media (color-gamut: p3)`, alle PNG (Web und Apple) liegen in
Display P3 mit eingebettetem Profil. Eine wählbare Farbe ist noch nicht gebaut.

## Ändern und neu erzeugen

```sh
SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node web/scripts/build-icons.mjs   # web/static und design/icon/apple
(cd web && npx vitest run tests/icons.test.ts)
```

- Bei neuer Grafik die Nummer `?v=` in `web/static/manifest.webmanifest`, `web/src/app.html` und bei den `<img>` auf
  `logo.svg`/`favicon.svg` erhöhen: Chrome (ab 144) behandelt Icon-URLs installierter Apps als unveränderlich.
- Apple: `apple/AppIcon.appiconset` und `apple/Logo.imageset` nach `App/Icon/Assets.xcassets/` im Apple-Repository
  kopieren, dort `scripts/check-icon.py`.
- Kein Icon-Composer-Paket (`.icon`) mehr: Es kennt nur eine Zeichnung für alle Größen.

## Installierte PWA auf das neue Icon bringen (nach dem Deploy)

- Chrome/Edge am Desktop und Android: die App erkennt die neue URL beim nächsten Manifest-Abruf und fragt gegebenenfalls
  nach; sofort geht es durch Deinstallieren und neu Installieren.
- iPhone/iPad und Safari „Zum Dock hinzufügen“: Symbol entfernen und neu hinzufügen.

## Nicht geprüft

Echte Geräte, Symbolwechsel an einer installierten PWA, Markenrecherche.
