# PWA: Datenschutz (Sprachnachrichten, Claude)

## Sprachnachrichten (Karte 1614ABC6, T1-7)

Ort: Einstellungen, Daten & Datenschutz (`/settings/data`), Panel "Sprachnachrichten (Kanal #brain)" zwischen "Daten exportieren" und "Konto sperren und anonymisieren". Backend-Vertrag: `GET/PUT /v1/me/voice-privacy`, `DELETE /v1/channels/brain/messages` (siehe ADR 0030, `contracts/voice.yaml`).

## Verhalten

- Einwilligung (Checkbox, `voice-consent`) mit Datum (`voice-consent-at`). Zurücknahme schaltet "Audio behalten" serverseitig aus; die UI folgt der Antwort.
- Fristen (`voice-periods`) stammen aus `retention` der Antwort (Eingang 24 Stunden, Antwort 7 Tage, Audio behalten 30 Tage), keine festen Zahlen in der UI. Transkripte bleiben bis zum Löschen.
- "Audio behalten (bis zu 30 Tage)" (`voice-keep-audio`) ist ohne Einwilligung deaktiviert, Hinweis `voice-keep-hint`. Das Backend prüft trotzdem (409 `consent_required`).
- Zähler `voice-count` (Attribute `data-messages`, `data-audio`; Texte `voice-count-messages`, `voice-count-audio`).
- "Sprachverlauf löschen …" (`voice-delete-start`) öffnet den Dialog `voice-delete-dialog` (`voice-delete-cancel` mit Startfokus, `voice-delete-confirm`); Text: unwiderruflich, Export vorher empfehlen. Danach Meldung in `voice-status` (`role=status`), Fokus dorthin, Button deaktiviert, wenn nichts mehr gespeichert ist.
- Änderungen werden nacheinander gespeichert (Warteschlange), damit Tastaturfokus und schnelle Doppelklicks nicht verloren gehen.

## Abgelehnter Text (Karte AC2D6402)

Nimmt der Server getippten Text nicht an (Titel, Kommentar, Kriterium …), bleibt er in `localStorage` unter `todo.unsent.<Konto>`, damit er ein Neuladen oder eine geschlossene App übersteht. Er verschwindet, sobald er gesendet oder verworfen ist; „Abmelden“ löscht ihn. Läuft nur die Sitzung ab, bleibt er für dasselbe Konto liegen.

## Code

- Logik (rein, getestet in `web/tests/voicePrivacy.test.ts`): `web/src/lib/voicePrivacy.ts`.
- Komponente: `web/src/lib/components/settings/VoicePrivacyPanel.svelte`, eingebunden in `DataPage.svelte`. Texte: `web/src/lib/i18n/de-voice-privacy.ts` (`settings.data.voice.*`, `error.consent_required`).
- Für 320 px bei 200 % Schrift: Umbruchklassen an `Panel` (h3), `PageHeader` (h2) und den Buttons der Daten-Seite.

## E2E

`web/e2e/voice-privacy.spec.ts` braucht ein Backend mit den Endpunkten oben und eine frische Datenbank (Bootstrap im Test):

    E2E_BASE_URL=... npx playwright test e2e/voice-privacy.spec.ts --project=chromium

Screenshots (hell/dunkel; 1280, 390, 320, 320 mit 200 % Text, Dialog) nach `$E2E_SHOTS` (Standard: `voice-privacy` im Temp-Verzeichnis). `scripts/e2e-ci.sh` nimmt neue Specs automatisch in der Chromium-Liste auf, keine Ergänzung nötig.

## Kartentexte gehen an Anthropic

Stand 16.12.2026. Beide Assistenten schicken Texte an Claude, also an Anthropic; wer was darf, steht in [BERECHTIGUNGEN.md](BERECHTIGUNGEN.md#chat-und-assistent). Das gilt auch, wenn die Antwort über ein Claude-Abo läuft. Anhänge gehen in beiden Wegen nicht mit.

**Assistent in der Seitenleiste** (nur wenn die Person fragt; ein Runner gibt den Text an `claude` weiter):

- die Frage und bis zu 12 frühere Beiträge desselben Gesprächs,
- bei Bezug auf eine Karte: Titel, Status, Beschreibung (gekürzt), die letzten 15 Kommentare **mit den Namen der Schreibenden**, offene Rückfragen, Aktivität der letzten 7 Tage (Notizen, Rückfragen, Reviews),
- bei Bezug auf ein Projekt: Name, Beschreibung, bis zu 40 offene Kartentitel, die letzten 15 Nachrichten des Projekt-Chats **mit Namen**, Aktivität der letzten 7 Tage,
- ohne Bezug: bis zu 30 Projektnamen, bis zu 40 offene Kartentitel und die Aktivität der letzten 7 Tage aus allem, was die Person sehen darf,
- mit `#` verknüpfte Karten (Titel, Status, gekürzte Beschreibung).

Kundenprojekte sind dabei **nicht** ausgenommen. Der Runner startet `claude` ohne Werkzeuge und ohne Sitzungsdateien (`--tools ""`, `--no-session-persistence`, `--safe-mode`), löscht den Arbeitsordner nach jeder Frage und schreibt keine Texte ins Protokoll (Repository `todo-apple`, `AssistantWorker.swift`). Die Frage läuft über das Claude-Abo der Person, der der Runner gehört.

**Server-Assistent** (Claude-API, nur freigegebene Projekte, siehe ADR 0049):

- Projektname; Titel, Status und Beschreibung der Karte; bis zu 20 Nachrichten desselben Kommentar-, Rückfrage- oder Review-Gesprächs samt der neuen; die letzten 5 Fortschrittsnotizen; gegebenenfalls die Rückfrage oder das Review,
- der Projektstand: Anzahl je Status, bis zu 10 Titel je offenem Status, letzte Notizen, bis zu 10 offene Rückfragen. In diesen Angaben werden Adressen, Pfade, Links und Kennungen durch „…“ ersetzt.

Der Server fügt keine Personennamen hinzu. Kartenbeschreibung, Kommentare und Notizen gehen aber **unverändert** mit, also auch Namen, die darin stehen, etwa aus @-Erwähnungen. Die Freigabe ist der einzige Schutz für Kundenprojekte: nicht anhaken.

Nicht hier beschrieben: Agentenläufe auf dem Runner, Sprachnachrichten und Telefon.
