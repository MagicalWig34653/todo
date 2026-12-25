# ADR 0054: Papierkorb für Karten

- Stand: 25.12.2026, angenommen (Karte `837D3736`, Teil 1; Berechtigungskonzept 4.1)
- Ändert: ADR 0005, Zeile „Aufgaben löschen“ (bisher nur Eigentümerfähigkeit)

## Entscheidung

1. **Karte löschen darf, wer das Projekt bearbeiten darf.** Projekte löschen bleibt Eigentümersache.
2. **Löschen heißt Papierkorb.** `tasks.deleted_at` (Fluent-Soft-Delete). Die Karte verschwindet aus allen Listen, Zählern, Übersichten und dem Sync (Tombstone); Kommentare, Fragen, Kriterien, Anhänge und Verlauf bleiben liegen.
3. **30 Tage wiederherstellbar** (`GET /v1/trash`, `POST /v1/tasks/{id}/restore`; MCP `list_trash`, `restore_task`; PWA Seite „Papierkorb“ unter Aufgaben). Sehen und wiederherstellen darf dieselbe Rolle wie löschen.
4. **Danach räumt `cleanup-expired` endgültig auf**: Karte, Anhänge samt Dateien, Agentenverlauf.
5. **Agenten löschen weiter nur mit Bestätigung** (ADR 0026). Wiederherstellen braucht keine Bestätigung (`tasks:write`, Projektliste der Verbindung).
6. **Eine Karte mit offenem Agentenauftrag lässt sich nicht löschen** (409 `task_has_open_agent_job`), sonst liefe ein Lauf ohne sichtbare Karte weiter.
7. **Unteraufgaben bleiben bestehen**, auch nach dem endgültigen Entfernen (Verknüpfung wird gelöst). Die Löschanfrage sagt das.
8. **Plan-Import**: Liegt die Karte eines Plan-Schlüssels im Papierkorb, wird der Schlüssel frei und `import_plan` legt neu an, wie vorher nach hartem Löschen.

## Gründe

Ein Fehlgriff soll nichts kosten; dann ist das Löschen auch für „Bearbeiten“ vertretbar. Verworfen: Archiv-Spalte (Karte bliebe in Listen und Zählern), Kopie in eigene Tabelle (alle Verknüpfungen müssten mitwandern).

## Grenzen

- Nur Karten. Projekte, Spalten, Kommentare und einzelne Anhänge werden wie bisher sofort gelöscht.
- Die Apple-App löscht über dieselbe API (also in den Papierkorb), zeigt aber noch keinen Papierkorb.
- Die weiteren Sichtbarkeitsregeln der Karte `837D3736` sind nicht Teil dieses Schritts.
