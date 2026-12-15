# Beleg: ProjectNotifyTests zuerst rot (14.12.2026, Karte A2D9D40E)

Lauf `swift test --filter ProjectNotifyTests` mit den neuen Tests und dem Push-Code auf dem alten Verhalten (nur Kontoschalter,
keine Wahl je Projekt): **10 Tests, 12 Fehler**. Rot waren sechs Tests: Wahl im Elternprojekt stummt Meldung im Unterprojekt,
„Alles“ schaltet ausgeschaltete Zuweisungen ein, „Angepasst“ mit eigenem Schalter für Agenten-Kommentare, „Nur was mich betrifft“
(fremder Agenten-Kommentar löst nichts aus, die an die Person gerichtete Frage schon), „Stumm“ (nichts, Karten und „Für dich“
vollständig) und die zweite Prüfung beim Senden.
Danach grün: 10/10 auf SQLite (`ProjectNotifyTests`), dazu die verwandten Suiten Push, Chat, Zuweisung, Rollenanfrage, Pipeline,
Tagesüberblick, Webhook, Zuständigkeit und Migration (393 Tests, 0 Fehler).

## Runde 2 (Nachforderung der Abnahme, 14.12.2026)

Rot auf dem alten Stand (`Sources` zurückgestellt, neue Tests dagegen): `swift test --filter "ProjectNotifyTests/(testTheOldChatSwitch|testTheMigrationKeeps)"` ergab 3 Tests, 9 Fehler (Migration Zeilen 346/347, alter Chat-Schalter Zeilen 289, 292, 297, 300, 310).
E2E `project-notify` mit altem `web/src`: der Test „taps while a save is running are all kept (Abnahme B1)“ rot (`toHaveText`), nach der Änderung 8/8 grün.
Grün danach: `ProjectNotifyTests` 13/13.

## Runde 3 (Befund N1, 14.12.2026)

E2E `project-notify` auf dem alten `ProjectNotifyPicker.svelte` mit den zwei neuen Tests: Fall 1 (Antwort verloren, Blick auf den Projektkopf) rot, `toContainText` erwartet „Nur was mich betrifft“, bekommt „Mitteilungen: Stumm“; Fall 2 (zweiter von zwei Tipps scheitert, Blick auf die Marke der Zeile) rot, `toHaveText` erwartet „Alles“, bekommt „Stumm“. Nach der Änderung 10/10 grün.


N2 (15.12.2026): `E2E_GREP='case A'` bzw. `'case B'` mit `scripts/web-check.sh project-notify` auf dem alten Code: beide rot, `toContainText` erwartet „Nur was mich betrifft“, bekommt „Mitteilungen: Stumm“. Nach der Änderung 12/12 grün.

Abnahme f-039cab3f, Befund 1 (15.12.2026): `E2E_GREP='finding 1' scripts/web-check.sh project-notify` auf 08e07e57 rot, `toContainText` erwartet „Alles“, bekommt „Mitteilungen: Stumm“.
