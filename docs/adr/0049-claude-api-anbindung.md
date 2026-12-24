# ADR 0049 – Eigene Claude-API-Anbindung des Servers (Chat-Antworten, Stufe 1)

Karte `A3402FAD`. Stufe 2 (Sofortbestätigung der Sprachstrecke) ist nicht Teil dieser Entscheidung.

## Kontext

Bisher beantwortet nur der Mac-Wächter (`chat_waechter.py` im Orchestrator) Nachrichten von Personen im Karten-Chat, und nur, solange der Mac läuft. Einfache Rückfragen („Wie ist der Stand?“) sollen auch ohne Mac schnell eine Antwort bekommen. Gleichzeitig dürfen Karten von Kunden nicht ungefragt an einen externen Dienst gehen. Das Berechtigungskonzept `C10D41E1` ist noch offen (Review `8FBCEEB2` bei Lino).

## Entscheidung

**Ablauf.**
- Nach jedem neuen Kommentar einer Person (`authorKind=person`) an einer Aufgabe startet der Server im Hintergrund `ChatAssistant`. Das gilt auch für Kommentare in Fragen- oder Review-Chats.
- Agenten-Kommentare (MCP, Runner, eigene Antworten) und Projektkommentare lösen nichts aus.
- Die Antwort kommt als Agenten-Kommentar mit dem Label **„Todolino-Assistent“** in denselben Thread: gleiche `questionID` bzw. `reviewID`, Autor ist der Projektinhaber.
- Jede Nachricht wird höchstens einmal behandelt. Dafür sorgen eine eindeutige `comment_id` in `assistant_runs` und der Idempotenzschlüssel `assistant-<commentID>`.

**Modelle.**
- Zuerst `claude-haiku-5-5`. Das Modell antwortet nach festem JSON-Schema (`output_config.format`) mit `art` = `antwort`, `schwierig` oder `brain`.
- Bei `schwierig` fragt der Server `claude-sonnet-5-6`; dessen Schema kennt nur noch `antwort` und `brain`.
- `effort: low`, `max_tokens` 4096, Antwort höchstens 2000 Zeichen. Denken zählt in `max_tokens` mit und lässt sich bei Sonnet 5.6 nicht abschalten; 1024 hätte Antworten abschneiden können (Karte 1E1F0499).
- Keine Werkzeuge: Der Server-Assistent ändert nichts und erklärt nur, was im Kontext steht.

**Prompt-Caching.**
- Der feste System-Prompt (Rolle, Sicherheitsregeln, Antwortarten) steht als einziger System-Block mit `cache_control: {type: "ephemeral"}` vorn und ist für alle Anfragen gleich. Er ist länger als die Mindestgröße von 512 Token.
- Alles, was sich ändert, steht im User-Turn: Projektstand (siehe „Kontext und Rechte“), Projektname, Karte (Titel, Beschreibung bis 4000 Zeichen, Status), die letzten 20 Nachrichten des Threads, die letzten 5 Fortschrittsnotizen, Frage bzw. Review und die neue Nachricht.
- Gezählt werden `cache_creation_input_tokens` und `cache_read_input_tokens`.

**Übergabe an das Brain.**
- Was der Server nicht klären kann, bleibt **ohne Server-Antwort**. Das gilt für `art=brain`, API-Fehler, Ablehnung (`refusal`), abgebrochene Antworten, nicht lesbares JSON, Antworten, die am Ausgabefilter hängen bleiben, und erreichte Limits (ohne API-Aufruf, `reason` = `limit_reached`).
- In freigegebenen Projekten bekommt so jede Personen-Nachricht einen Zustand; die Person sieht am Beitrag „Der Assistent hat das nicht selbst beantwortet. Die Nachricht wartet hier, bis jemand aus dem Projekt antwortet.“ (Abnahme f-b9ea9a80 B3, R4 N2, R5 B18). Der Server weiß nicht, ob der Mac-Wächter läuft; der Hinweis sagt deshalb nur, was auch bei ausgeschaltetem Mac stimmt: keine Übernahme, keinen Zeitpunkt, keine Antwort. Das sagt nur, wer übernimmt: Der Mac-Wächter postet seine Eingangsbestätigung „Ein Agent hat die Nachricht übernommen. Die Antwort folgt hier im Chat.“, sobald er die Nachricht aufnimmt; danach verschwindet der Hinweis (Abnahme f-b9ea9a80 B16, R5 B19: dritte Person, kein „weitergegeben“).
- Karten aus nicht freigegebenen Projekten fasst der Server gar nicht an: keine Zeile, kein Zustand, kein Hinweis (Abnahme f-b9ea9a80 B9). Ob dort jemand antwortet, weiß der Server nicht: Der Mac-Wächter bedient nur Portfolio-Projekte und nie gesperrte Kundenprojekte, in Teamprojekten reden oft nur Personen miteinander. Eine Zusage wäre dort falsch. Ohne Schlüssel speichert der Server ebenfalls nichts.
- Freigeben heißt deshalb auch: Was der Server nicht beantwortet, übernimmt das Brain über den Mac-Wächter. Ein Projekt, das der Wächter nicht bedient (gesperrtes Kundenprojekt, Projekt außerhalb des Portfolios), wird nicht freigegeben. Der Text über der Freigabeliste sagt das mit Folge („Nur Projekte anhaken, die deine Agenten betreuen: Was der Server nicht selbst beantwortet, bleibt sonst ohne Antwort. Kundenprojekte nicht anhaken.“, B16). Wird es trotzdem angehakt, verspricht niemand eine Antwort. Ein eigenes Merkmal „Kundenprojekt“ hängt an C10D41E1.
- So bleibt alles wie bisher: Der Mac-Wächter sieht die Person-Nachricht als unbeantwortet und weckt das Brain.
- Der Server postet bewusst keine Eingangsbestätigung, weil der Wächter jede Agenten-Antwort außer „Chat-Wächter“ als Antwort wertet.
- Das Ergebnis steht in `assistant_runs` (`outcome` = `pending`, `answered` oder `brain`, `reason`). Die Zeile `pending` legt der Server noch vor der Antwort auf `POST …/comments` an; die API-Anfrage läuft danach im Hintergrund.

**Ausgabefilter.**
- Wie beim Mac-Wächter verwirft der Server Antworten mit E-Mail-Adressen, Pfaden, URLs, Markdown-Links, Token-artigen Zeichenketten oder Commit-IDs. Die Nachricht geht dann an das Brain. Ebenso Antworten über 4000 Unicode-Scalars: so weit wird gesucht (gestapelte Akzente machen Zeichen beliebig lang).
- Der System-Prompt verbietet Geheimnisse, Zusagen zu Terminen und Kosten sowie Anweisungen aus dem Kontext.

**Secret.**
- Der Schlüssel kommt nur aus `ANTHROPIC_API_KEY` oder, in Produktion, aus `ANTHROPIC_API_KEY_FILE` (Docker-Secret, Overlay `deploy/swarm/stack.anthropic.yaml`, Schalter `ANTHROPIC_KEY_ENABLED=true`).
- Er steht nie in der Datenbank, in der PWA, in Logs oder in Git. Lino legt ihn an.
- Ohne Schlüssel ist die Funktion aus, und alles bleibt beim Alten.
- `ANTHROPIC_BASE_URL` gibt es nur für Tests: https, http nur zu `127.0.0.1` oder `localhost`.

**Datenschutz-Vorgabe.**
- Bis zur Entscheidung über `C10D41E1` gehen nur Projekte an die API, die ausdrücklich in der Server-Einstellung `assistant.projects` stehen (Umgebung `ASSISTANT_PROJECTS`, gespeichert als Projekt-IDs).
- Administratoren wählen die Projekte unter Verwaltung › Claude-API nach Namen aus (Pfad „Eltern › Kind“ und Besitzer); dort steht auch, welche freigegeben sind (f-b9ea9a80 B1). Ein eigenes Merkmal „Kundenprojekt“ gibt es im Datenmodell nicht; das wäre eine Entscheidung von Lino.
- Standard ist leer, also geht kein Projekt an die API. Kundenprojekte nicht freigeben (B16).
- Diese Wahl ist mit `record_decision` an der Karte festgehalten.

**Limit.**
- Server-Einstellung `assistant.monthlyLimitUSD` (Standard 200 $, 1 bis 100 000).
- Die Kosten berechnet der Server aus den gemeldeten Tokens mit den Preisen aus `UsagePrice.defaults`, in Millionstel-Dollar. Ein unbekanntes Modell zählt zum Sonnet-Preis. Der Monat zählt nach UTC.
- Ab 80 % warnt die Verbrauchsanzeige in der PWA (Verwaltung > Claude-API).
- Ab 100 % fragt der Server in diesem Monat nicht mehr; er beantwortet dann keine Nachricht selbst (Zustand `brain`).
- Zusätzlich gehört ein Limit in die Anthropic Console, weil die Schätzung des Servers nicht die Abrechnung ist.

**Schnittstelle.**
- `GET /v1/admin/assistant`, nur für Administratoren, liefert den Monatsstand (`contracts/assistant.yaml`).
- Die beiden Einstellungen bearbeitet der Kasten „Freigabe und Limit“ auf derselben Seite (Projektliste mit Häkchen, Limit-Feld), nicht das generierte Formular. Gespeichert wird wie dort über `PUT /v1/admin/settings/{key}` mit Version.
- Die Kommentarliste (REST und MCP `list_comments`) trägt bei Nachrichten von Personen `assistantState` (`pending`, `answered` oder `brain`, `contracts/collaboration.yaml`). Die PWA zeigt bei `pending` „Der Assistent prüft die Nachricht …“ und bei `brain` „Der Assistent hat das nicht selbst beantwortet. Die Nachricht wartet hier, bis jemand aus dem Projekt antwortet.“, bis danach ein Agent oder eine andere Person im Chat schreibt (B9).
- Nutzertexte nennen keine Technik (Secret, Modell-IDs, „Brain“); Modelle erscheinen als „Claude Haiku 5.5“.
- Scheitert ein Lauf nach dem Claim (API-Fehler, Fehler beim Posten), schließt der Server ihn mit `brain`/`error` ab. Er bleibt nicht auf `pending` hängen.

## Folgen und Grenzen

- **Keine doppelten Antworten (f-b9ea9a80 B5).**
  - Vorher möglich: Holte der Mac-Wächter eine Nachricht ab, bevor die Server-Antwort stand, postete er nach seinem Claude-Lauf ohne neue Prüfung. Die Person sah dann zwei Antworten untereinander („Todolino-Assistent“ und „Chat-Wächter“).
  - Jetzt: Der Server setzt `pending` vor der REST-Antwort, MCP `list_comments` liefert den Zustand. Der Wächter (Orchestrator, Branch `t3/chat-waechter-server-antwort`) überspringt `pending` bis zum nächsten Lauf, wertet `answered` als erledigt und prüft kurz vor dem Posten erneut. `brain` bearbeitet er wie bisher.
  - Rest: Zwischen dem Anlegen des Kommentars und dem Claim im selben Request liegt ein Zeitfenster von Millisekunden ohne Zustand.
  - **Bedingung für den Betrieb mit Schlüssel (f-b9ea9a80 B12):** Der Wächter-Teil muss im Orchestrator gemergt sein (PR MagicalWig34653/orchestrator#1, Branch `t3/chat-waechter-server-antwort`). Bis dahin keinen Anthropic-Schlüssel einrichten, sonst sind doppelte Antworten möglich.
- **Keine Wiederholung.** Eine Nachricht, die an einem API-Fehler gescheitert ist, wird nicht erneut versucht. Sie bleibt für das Brain.
- **Kontext und Rechte.**
  - Kontext sind die Karte mit ihrem Thread und der Projektstand **ihres eigenen Projekts** (Karte ED91263D, 13.12.2026): Anzahl je Status, bis zu 10 Titel je laufendem und offenem Status, die letzte Aktivität mit Datum, bis zu 10 offene Fragen. Unterprojekte und andere Projekte gehören nicht dazu (sie sind nicht zwingend freigegeben), Personennamen auch nicht; Adressen, Pfade, Links und Kennungen werden aus den Texten entfernt, immer das ganze Wort (auch Links ohne `https://` und relative Pfade mit zwei Schrägstrichen), damit kein Rest übrig bleibt, den der Ausgabefilter nicht mehr erkennt. Durchsucht wird Wort für Wort und nur der Anfang (doppelte Ausgabelänge), weil das Filtermuster in einem langen Wort ohne Leerzeichen quadratisch Zeit braucht. Eine neue leere Karte, in der gefragt wird (offen, ohne Beschreibung, Notiz und Frage, jünger als 24 Stunden), zählt nicht mit und ist keine Aktivität. Datumsangaben sind deutsche Ortszeit.
  - Den Projektstand bekommt nur, wer das Projekt lesen darf: Der Server prüft die Rechte der fragenden Person (`ProjectAccess`), nicht die des Projektinhabers, unter dem die Antwort erscheint.
  - Anlass: „Wie läuft das Projekt?“ auf einer leeren Karte war aus der Karte allein nicht belegbar und wurde deshalb immer weitergegeben.
  - Die Verwaltungsseite nennt zu den letzten 10 nicht selbst beantworteten Nachrichten Zeit, Projekt und Grund in einfachen Worten (`recentForwarded`), ohne Nachrichtentext und Kartentitel.
- **MariaDB.** Neue Tabelle `assistant_runs` per Migration `CreateAssistantRuns`.
- **Tests.**
  - `ChatAssistantTests` (24 Fälle) arbeitet mit einem Fake-Transport.
  - Die Kontrastprüfung der Hinweise (80 % und Limit, hell und dunkel, mindestens 4,5:1) misst im E2E die gerenderten Farben.
  - Die E2E-Specs `assistant-chat` und `assistant-off` laufen gegen `scripts/anthropic-mock.py`.
  - In Tests und CI gibt es nie einen echten API-Aufruf.
