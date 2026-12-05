# Bilder: Karte von Hand an den Sofort-Platz (0812C8D9)

PWA, echtes Backend, erzeugt mit `E2E_INSTANT_SHOTS=<dir> scripts/web-check.sh seats-instant`. Je Zustand 390 px (Telefon) und 1280 px (Desktop), hell und dunkel: `<Zustand>-<Breite>-<hell|dunkel>.png`.

Stand der Bilder: 05.12., nach Navigationsumbau (PR #38) und Lagebild-Nachforderung (PR #49).

| Zustand | Hier prüfen |
| --- | --- |
| `0a-weg-fuer-dich` | Einstieg: „Für dich“, Liste „Weitere Ansichten“, Eintrag „Plätze“ |
| `0b-erster-bildschirm` | Seite „Plätze“ ohne Scrollen; auf 390 px ist „Karte wählen“ schon sichtbar |
| `1-frei` | freier Sofort-Platz; der Text sagt, dass das Brain noch nicht selbst abholt |
| `1b-hinweis` | vor der Eingabe: offene Karten zur Auswahl und Suchhinweis |
| `2-auswahl` | Treffer im Platz; erledigte Karten fehlen |
| `3-wartet-auf-start` | „Wartet auf Start“ mit Karte, Wartehinweis, „Zurücknehmen“; Summenzeile „1 wartet auf Start“ |
| `4-kein-treffer` | Meldung „Keine offene Karte gefunden.“ |
| `4b-suche-laeuft` | Meldung „Suche läuft …“ |
| `4c-suche-fehlgeschlagen` | Fehlermeldung mit Knopf „Erneut versuchen“ |
| `5-fehler` | eine Meldung mit dem Kartentitel über „Abbrechen“ |
| `6-mit-warteschlange` | Kasten der Warteschlange zeigt „Wartet auf Start“, kein „Sofort starten“ |
| `7-laeuft` | gemeldeter Lauf: „Dein Platz“, „Belegt“, keine Auswahl |
| `8-gesperrt` | gesperrter Platz mit Grund und Hinweis, wann man wieder wählen kann |
| `9-gesperrt-mit-karte` | gesperrt mit vergebener Karte: Grund, „Startet nicht …“, „Zurücknehmen“ |
| `10-nur-lesbar` | Ablehnung einer nur lesbaren Karte mit ihrem Titel |
