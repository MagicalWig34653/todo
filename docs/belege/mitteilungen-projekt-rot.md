# Beleg: ProjectNotifyTests zuerst rot (14.12.2026, Karte A2D9D40E)

Lauf `swift test --filter ProjectNotifyTests` mit den neuen Tests und dem Push-Code auf dem alten Verhalten (nur Kontoschalter,
keine Wahl je Projekt): **10 Tests, 12 Fehler**. Rot waren sechs Tests: Wahl im Elternprojekt stummt Meldung im Unterprojekt,
„Alles“ schaltet ausgeschaltete Zuweisungen ein, „Angepasst“ mit eigenem Schalter für Agenten-Kommentare, „Nur was mich betrifft“
(fremder Agenten-Kommentar löst nichts aus, die an die Person gerichtete Frage schon), „Stumm“ (nichts, Karten und „Für dich“
vollständig) und die zweite Prüfung beim Senden.
Danach grün: 10/10 auf SQLite (`ProjectNotifyTests`), dazu die verwandten Suiten Push, Chat, Zuweisung, Rollenanfrage, Pipeline,
Tagesüberblick, Webhook, Zuständigkeit und Migration (393 Tests, 0 Fehler).
