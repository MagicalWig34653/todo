# ADR 0051: Assistent in der Seitenleiste über den Runner

Status: angenommen (Chat 10b)

## Entscheidung

Fragen an den Assistenten werden Aufträge einer Warteschlange je Konto. Ein Mac-Runner mit der Fähigkeit `assistent`
(gemeldet im bestehenden Heartbeat `/v1/runner/voice/heartbeat`, je Gerät abschaltbar) holt sie über `/v1/runner/assistant/*`
ab (Lease 60 s, Generation, Ablauf nach 24 h wie bei Sprachaufträgen, ADR 0030). Der Server baut den ganzen Prompt aus dem,
was die Person über die zentrale Projektprüfung lesen darf; der Runner führt `claude` ohne Werkzeuge aus und liefert Text.
Zugang: Administrator oder Eintrag in `assistant_access`; Anfrage „Bei Lino anfragen“ und Freigabe in der Verwaltung
(`/v1/admin/assistant-access`). Gespräche gehören dem Konto (Export, Löschung mit dem Konto). Vertrag: `contracts/assistant-chat.yaml`.

## Grund

Der Abo-Runner des Kontos kostet keine API-Kontingente und liest nur, was der Server ihm in den Prompt legt; es entsteht kein
zweiter Rechteweg. Wartende Fragen bleiben gespeichert, bis ein Runner da ist, und bei ausgelastetem Abo bis `retryAt`.

## Abgrenzung zu ADR 0049

ADR 0049 (Claude-API für Kommentar-Antworten, `/v1/admin/assistant`) bleibt ein anderer Weg mit eigenem Schlüssel und Kontingent.
Der Seitenleisten-Assistent fällt nie auf die API zurück: ohne Runner wartet die Frage.

## Rückweg

Fähigkeit am Gerät abschalten oder Zugangsliste leeren; die Tabellen `assistant_*` sind additiv und können unbenutzt bleiben.
Kommentieren und Aufträge ans Brain sind Chat 10c und hier nicht enthalten.
