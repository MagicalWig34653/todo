# ADR 0052: Assistent schlägt vor, die Person sendet (Chat 10c)

Datum: 08.12.2026 · Karte 94781A2B · Konzept `design/ux-konzept/konzept.md` §10.4, §10.5 · ergänzt ADR 0051

## Entscheidung

- Der Runner führt `claude` weiter ohne Werkzeuge aus. Wünscht die Person einen Kommentar oder einen Auftrag ans Brain, setzt das Modell einen Block `<aktion art="kommentar|auftrag" karte="#kurzid">Text</aktion>` ans Ende. Der Server nimmt ihn aus der Antwort und speichert ihn als Vorschlag an der Antwortnachricht (`assistant_messages.action`). Nur Karten aus dem Kontext der Frage zählen.
- Gesendet wird erst durch den Tipp der Person (`action/send`), über denselben `CommentService` und dieselben Rechte wie im Kartenfenster. Damit gibt es keine zweite Rechteprüfung und keinen zweiten Schreibweg.
- Ein Auftrag ans Brain ist ein Kommentar der Person an der Karte (`Auftrag ans Brain: …`) plus ein Eintrag in #brain. Der Kommentar ist der Zustellweg: Webhook und Chat-Wächter melden Kommentare von Personen bereits ans Brain. Es gibt keine neue Warteschlange.
- Ein Auftrag braucht eine Karte. Ohne Karte fragt der Assistent nach.
- Keine Freigabe vor dem Start (Linos Entscheidung 3 vom 4.12.); Rückfrage nur bei Unklarheit.
- Der Server beantwortet Aufträge nie selbst (ADR 0049 gilt für Aufträge nicht).

## Folgen

- Weitere Befugnisse (10d) sind je ein neues `art` mit eigenem Fall beim Senden.
- Die Karte wählt der Assistent; die Person sieht sie groß im Vorschlag und kann sie vor dem Senden tauschen (`action/target`, nur lesbare Karten). Ohne Schreibrecht führt der Vorschlag zur vorhandenen Rollen-Anfrage des Projekt-Chats.
- Zurückziehen: Kommentar wird gelöscht; ein Auftrag bekommt eine zweite Zeile, weil das Brain ihn schon gelesen haben kann.
- Ein Auftrag erreicht das Brain nur in Projekten, die seine Verbindung und der Chat-Wächter sehen dürfen.
