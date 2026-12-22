# Todolino – vier Logo-Entwürfe mit Punkt-Haken (22.12.2026)

Karte `AB57FEDE`, Vorlauf `6D4BB1C9` (Kommentar `3F3DEAE0` mit Linos Wünschen). Lino hat als Richtung **B mit zweiter Reihe** verlangt;
B2 ist gewählt und eingebaut, siehe [`../README.md`](../README.md). Dieser Ordner ist Archiv, nur `marks.mjs` wird weiter genutzt.

![dunkel](sheet-dark.png)
![hell](sheet-light.png)

`marks.mjs` ist die einzige Quelle für Formen und Farben, `<a-d>[-small]-<dark|light>.svg` sind daraus erzeugt
(`-small` = eigene Fassung im 16-px-Raster). 
```sh
SHARP_MODULE=/opt/homebrew/lib/node_modules/sharp node design/icon/drafts-2026-12-22/render.mjs
node --test design/icon/drafts-2026-12-22/marks.test.mjs
```

Lino (22.12., Frage `0E838879`): „Mach mal ein Entwurf auf B mit ner zweiten Reihe punkte“. Daraus **B2**:

![B und B2 dunkel](sheet-b2-dark.png)
![B und B2 hell](sheet-b2-light.png)

Antwort (Frage `32392F67`): „Ja B2 aber B wenn das Icon niedrig aufgelöst ist“.

Nicht geprüft: echte Geräte, Xcode/Icon Composer, Markenrecherche.
