# Chat 10c: echter Durchlauf bis zum Brain (08.12.2026)

`TODO_RUNNER_BIN=… E2E_AFTER_SETUP=<Skript Brain-Seite> scripts/assistant-runner-e2e.sh` – frischer lokaler Server (SQLite), echter
`todo-runner` (todo-apple), echte `claude`-CLI. Ergebnis: 0 Fehler.

Auszug 10c (Konto „Vaty E2E“, kein Administrator):

- Frage: „Gib dem Brain den Auftrag, die Telefonnummer an der Karte „Zahnarzt anrufen“ zu ergänzen.“
- `ok the real claude proposed an action` (brain_order, noch nicht gesendet, richtige Karte)
- `ok nothing on the card before the tap`, `ok one tap sends it`, `ok the card carries the order as Vaty's own comment`
- `ok the brain's watcher hands the order to the brain`: der Chat-Wächter des Orchestrators (`tools/chat_waechter.py`, unverändert,
  gegen den lokalen Server mit eigener OAuth-Verbindung und temporärem Zustand) schrieb
  `An das Brain: Chat-Wächter, Nachricht nicht selbst klärbar. Projekt Vaty E2E, Karte …, Kommentar …` und rief den Weckruf auf.

Nicht hier prüfbar (erst nach Deploy): der laufende Wächter am Live-Server und die Brain-Sitzung, die daraufhin einen Auftrag startet.
