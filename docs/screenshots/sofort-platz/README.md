# Bilder: Karte von Hand an den Sofort-Platz (0812C8D9)

PWA, echtes Backend, erzeugt mit `E2E_INSTANT_SHOTS=<dir> scripts/web-check.sh seats-instant`. Je Zustand 390 px (Telefon) und 1280 px (Desktop), hell und dunkel: `<Zustand>-<Breite>-<hell|dunkel>-<Build>.png`.

Stand der Bilder: 05.12., Build `b0309537` (Abnahme R3). Ältere Anhänge an der Karte (Builds `073d793f`, `ad62fdcc`, `4c5b45b8`) sind überholt.

| Zustand | Hier prüfen |
| --- | --- |
| `0a-weg-fuer-dich` | Eintrag „Plätze“ unter „Für dich“ |
| `0b-erster-bildschirm` | „Karte wählen“ ohne Scrollen |
| `1-frei` | Hinweis unter „Dein Platz“: Brain holt noch nicht selbst ab |
| `1b-hinweis` | zuletzt geänderte Karte steht oben, Satz darüber sagt es |
| `2-auswahl` | erledigte Karte fehlt |
| `3-gewaehlt` | Chip „Gewählt“ am Platz „Dein Platz“, nirgends „wartet“ an dieser Karte |
| `4-kein-treffer` | Meldung unter dem Suchfeld |
| `4b-suche-laeuft` | „Suche läuft …“ |
| `4c-suche-fehlgeschlagen` | Knopf „Erneut versuchen“ |
| `5-fehler` | eine Meldung mit Kartentitel |
| `6-mit-warteschlange` | claude-1 belegt, Nr. 1 wartet, dein Sofort-Platz „Gewählt“ |
| `7-laeuft` | „Dein Platz“, „Belegt“ |
| `8-gesperrt` | Grund und Satz, wann man wieder wählen kann |
| `9-gesperrt-mit-karte` | „Startet nicht …“ und „Zurücknehmen“ |
| `10-nur-lesbar` | Meldung mit Kartentitel |
| `11-viele-karten` | acht neueste Karten, darunter „Es gibt weitere offene Karten“ |
