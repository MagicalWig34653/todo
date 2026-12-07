# ADR 0051: Assistent in der Seitenleiste über den Runner

Status: angenommen (Chat 10b)

## Entscheidung

Fragen an den Assistenten werden Aufträge einer Warteschlange je Konto. Ein Runner beantwortet das Konto, an das er
gekoppelt ist; gibt ein Administrator der Liste seinen Runner frei (`assistant_shared_runners`), beantwortet er alle Konten
der Liste (Konzept §10.6, „ein Runner bedient beide Konten“). Ein Mac-Runner mit der Fähigkeit `assistent`
(gemeldet im bestehenden Heartbeat `/v1/runner/voice/heartbeat`, je Gerät abschaltbar) holt sie über `/v1/runner/assistant/*`
ab (Lease 60 s, Generation, Ablauf nach 24 h wie bei Sprachaufträgen, ADR 0030). Der Server baut den ganzen Prompt aus dem,
was die Person über die zentrale Projektprüfung lesen darf; der Runner führt `claude` ohne Werkzeuge aus und liefert Text.
Zugang: nur Einträge in `assistant_access` (die Migration trägt den ältesten Administrator ein); Anfrage „Bei Lino anfragen“ und Freigabe in der Verwaltung
(`/v1/admin/assistant-access`). Mitteilungen (Anfrage, Entscheidung, Antwort nach mehr als 20 s) laufen über APNs, Kategorie `assistant`.
Gespräche gehören dem Konto (Export, Löschung mit dem Konto). Vertrag: `contracts/assistant-chat.yaml`.

## Grund

Der Abo-Runner kostet keine API-Kontingente und liest nur, was der Server ihm in den Prompt legt; es entsteht kein
zweiter Rechteweg. Wartende Fragen bleiben gespeichert, bis ein Runner da ist, und bei ausgelastetem Abo bis `retryAt`.

## Freigegebener Runner: Grenzen

- Nur Konten der Liste; der Besitzer muss Administrator und selbst auf der Liste sein. Schalter aus oder Konto von der
  Liste: der Runner bekommt für fremde Aufträge 404.
- Der Prompt entsteht je Auftrag mit den Rechten der fragenden Person. Der Runner kennt keine Gesprächslisten.
- Auf dem Runner-Rechner bleibt nichts liegen: `claude --safe-mode --no-session-persistence` (keine Hooks, Plugins,
  CLAUDE.md, Sitzungsdateien), Arbeitsordner je Auftrag wird gelöscht, das Protokoll nennt nur Auftragsnummern und Codes.
- Die Frage läuft über das Claude-Abo des Runner-Besitzers; die Oberfläche sagt das der Person.

## Abgrenzung zu ADR 0049

ADR 0049 (Claude-API für Kommentar-Antworten, `/v1/admin/assistant`) bleibt ein anderer Weg mit eigenem Schlüssel und Kontingent.
Der Seitenleisten-Assistent fällt nie auf die API zurück: ohne Runner wartet die Frage.

## Rückweg

Fähigkeit am Gerät abschalten oder Zugangsliste leeren; die Tabellen `assistant_*` sind additiv und können unbenutzt bleiben.
Kommentieren und Aufträge ans Brain sind Chat 10c und hier nicht enthalten.
