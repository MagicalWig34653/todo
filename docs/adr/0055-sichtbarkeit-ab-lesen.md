# ADR 0055: Mehr sehen ab „Lesen“

- Stand: 25.12.2026, angenommen (Karte `837D3736`, Teil 2; Berechtigungskonzept 4.2, 4.3, 4.7, 4.9)
- Ändert: ADR 0005 (Freigaben lesen, Agentenläufe), ADR 0039 (Deploy-Ziel für Verbindungen), ADR 0043 (`runner_item`)

## Entscheidung

1. **Rückfragen und Reviews aus Agentenläufen folgen der Projektrolle.** Beantworten ab „Kommentieren“, entscheiden ab „Bearbeiten“, übergeben wie jede andere Frage. Ist eine Person benannt, entscheidet nur sie oder „Verwalten“.
2. **Läufe und Pipeline sind ab „Lesen“ sichtbar**, mit Zustand und Fortschritt. Starten, Stoppen und Fortsetzen folgen weiter dem Startrecht (Karte `4F2C1AE5`).
3. **„Wer hat Zugriff“ ist ab „Lesen“ sichtbar**: Name, Rolle, Herkunft (direkt, Team, geerbt), dazu Verbindungen mit Name und Person. Ändern bleibt bei „Verwalten“, eine Verbindung entfernt auch ihr Besitzer.
4. **Eine Verbindung sieht ein Deploy-Ziel wie ihre Person**: Host, Port, Pfad, Benutzer. Passwort und Schlüssel verlassen den Server nie.

## Was verdeckt bleibt

- Texte aus Läufen (Umfang, Fortschritt, Ergebnis, nächster Schritt, Rückfrage mit Antwortmöglichkeiten und Antwort) laufen für alle Leser durch den Secrets-Filter. Nur der Runner bekommt den Umfang unverändert. Der Filter erkennt bekannte Muster, keine beliebigen Geheimnisse.
- Antwortmöglichkeiten: Gewählt wird die verdeckte Fassung, der Lauf bekommt genau den Text, den er angeboten hat. Sehen zwei verdeckt gleich aus, bekommt die zweite „(2)“. Der unverdeckte Text ist keine gültige Auswahl, sonst ließe sich ein Geheimnis durch Raten bestätigen. Ältere Karten bereinigt die Migration `MaskRunnerTextsOnCards`; die Originale bleiben beim Lauf.
- Die Sitzungskennung eines Laufs sieht nur, wer ihn gestartet hat, und der Eigentümer.
- Ist ein Elternprojekt für die Person unsichtbar, fehlen bei geerbten Freigaben dessen ID und Name.
- Rechte, Client und letzte Nutzung fremder Verbindungen sieht nur „Verwalten“.
- Fremde Projekte antworten weiter mit 404. MCP bleibt auf die Projekte der Verbindung begrenzt.

## In der PWA

Wem die Rolle zum Antworten oder Entscheiden fehlt, der sieht Frage, Antwortmöglichkeiten und Review als Text und den Satz, ab welcher Rolle es geht. Ladefehler stehen dort, wo die Angaben fehlen, mit „Erneut versuchen“.

## Gegenlesen

Unabhängig gegengelesen am 26.12.2026 (Prüf-Agent `security-auditor`, nur lesend): kein schwerer Befund. Behoben: Entscheiden und Beantworten nehmen jetzt dieselbe Sperre wie Freigaben und das Benennen einer Person; ein wiederholter Start antwortet verdeckt; Raten bei Antwortmöglichkeiten; Zuordnung alter Antworten in der Migration. Die Korrekturen wurden ebenfalls gegengelesen; dabei fiel auf, dass eine schon beantwortete Rückfrage geratene Texte noch bestätigte, auch das ist behoben.

## Gründe

Wer mitarbeitet, soll sehen, was läuft und wer mitliest, ohne nachzufragen. Dafür reicht Lesen, weil nichts davon etwas auslöst. Verworfen: eigene Rechte je Bereich (vier Rollen bleiben erklärbar), eigene Lese-Endpunkte neben den bestehenden (zwei Wege für dieselbe Sache).

## Grenzen

- Kopien älterer Antworten in Kommentaren und im Protokoll der Brain-Entscheidungen bereinigt die Migration nicht.
- Rückfragen und Reviews aus Läufen gehen weiter an alle Berechtigten und nicht von selbst an die Person der Karte.
- Die Apple-App ist nicht angepasst. `GET /grants` ohne `inherited` antwortet wie bisher.
