# Entscheidungsstapel (Karte 8D7100AF)

Erfundene Testdaten, Chromium, Stand 27.12.2026, aus dem GitHub-Actions-Lauf 52112896145 (Server dieses Branches, Linux), erzeugt von `web/e2e/decision-stack.spec.ts` und `decision-stack-states.spec.ts` (`E2E_PICTURES`).

| Datei | Ansicht | Hier prüfen |
|---|---|---|
| `stapel-fuer-dich-handy-hell.png`, `-dunkel.png` | „Für dich“ am Handy | Bild, Frage und die Tasten „Nein · Später · Ja“ ohne Scrollen; darunter „Rückgängig“ und „Antworten“ |
| `stapel-fuer-dich-rechner-hell.png`, `-dunkel.png` | „Für dich“ am Rechner | Zwei Spalten: links die Karte mit allen Tasten ohne Scrollen, rechts „Danach“ |
| `stapel-projekt-handy-hell.png`, `-dunkel.png` | Projekt, Überblick → „Entscheiden“, Handy | Nur Karten dieses Projekts |
| `stapel-projekt-rechner-hell.png`, `-dunkel.png` | Dasselbe am Rechner | Tasten ohne Scrollen sichtbar; „Danach“ nennt bei der Löschanfrage, was gelöscht wird |
| `einblendung-handy.png` | Handy, nach einer Entscheidung | Meldung oben, verdeckt keine Taste; „Rückgängig“ nur einmal |
| `ueberblick-handy-review.png` | Projekt-Überblick am Handy, Review | Bild und Hinweistext auf der Karte, Tasten „Ändern · Später · Freigeben“ |
| `loeschanfrage-projekt-handy.png` | Projekt-Überblick am Handy, Löschanfrage | Kein Wischen, keine hervorgehobene Taste |
| `abgelehnt-handy-hell.png`, `-dunkel.png`, `abgelehnt-rechner-*.png` | Server lehnt eine eigene Antwort ab (28.12.2026, lokal erzeugt) | Der getippte Text steht nach dem Neuladen wieder im Feld; die Meldung nennt Antwort und Frage |
| `zustand-*.png` | Leer, Laden, Fehler, nur Lesen | Je Zustand verständlicher Text |
