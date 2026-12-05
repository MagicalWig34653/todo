# Bilder: Karte von Hand an den Sofort-Platz (0812C8D9)

Ansicht „Plätze“ der PWA, echtes Backend, erzeugt mit `E2E_INSTANT_SHOTS=<dir> scripts/web-check.sh seats-instant`. Je Zustand 390 px (Telefon) und 1280 px (Desktop), hell und dunkel: `<Zustand>-<Breite>-<hell|dunkel>.png`.

Stand der Bilder: 05.12. mit Lagebild (`42EBA1D0`), vor dem Navigationsumbau (PR #38): die Seitenleiste zeigt noch den alten Eintrag „Plätze“.

| Zustand | Hier prüfen |
| --- | --- |
| `1-frei` | freier Platz mit Knopf „Karte wählen“ unter „Sofort-Platz“ |
| `2-auswahl` | Suchfeld im Platz; erledigte Karten fehlen in den Treffern |
| `3-vergeben` | Zustand „Vergeben“ mit Karte, Wartehinweis und „Zurücknehmen“ |
| `4-kein-treffer` | Meldung „Keine offene Karte gefunden.“ |
| `5-fehler` | Ablehnung „schon erledigt“; die Karte ist nicht mehr in der Liste |
| `6-mit-warteschlange` | Kasten in der Warteschlange zeigt „Vergeben“, kein „Sofort starten“ |
| `7-laeuft` | gemeldeter Lauf: „Dein Platz“, „Belegt“, keine Auswahl |
