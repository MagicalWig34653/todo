# Todolino – vier Logo-Entwürfe mit Punkt-Haken (22.12.2026)

Karte `AB57FEDE`, Vorlauf `6D4BB1C9` (Kommentar `3F3DEAE0` mit Linos Wünschen). **Noch nichts gewählt**; das gültige
App-Icon bleibt bis zur Wahl das in [`../README.md`](../README.md).

![dunkel](sheet-dark.png)
![hell](sheet-light.png)

`marks.mjs` ist die einzige Quelle für Formen und Farben, `<a-d>[-small]-<dark|light>.svg` sind daraus erzeugt
(`-small` = eigene Fassung im 16-px-Raster). Einbau in PWA und App ist ein eigener Schritt nach der Wahl.

```sh
SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node design/icon/drafts-2026-12-22/render.mjs
node --test design/icon/drafts-2026-12-22/marks.test.mjs
```

Stand: Frage `0E838879` an Karte `AB57FEDE` gestellt (A empfohlen), Bilder hängen dort.

Nicht geprüft: echte Geräte, Xcode/Icon Composer, Markenrecherche.
