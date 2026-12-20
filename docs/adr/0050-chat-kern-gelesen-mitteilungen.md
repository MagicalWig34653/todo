# ADR 0050: Chat-Kern, Gelesen-Stand, Mitteilungen

Status: angenommen (Karte 1E22D7E9, Baukarte 10a; Konzept `design/ux-konzept/konzept.md` §10). Vertrag: `contracts/chat.yaml`.

## Entscheidung

- **Keine neue Nachrichtentabelle.** Der Reiter „Chat“ zeigt den Projekt-Chat (`project_comments`) und die Kartengespräche (`comments` der Karten; offene Rückfragen zählen mit). Neu sind nur Lesezustand und Einstellungen.
- **Tabellen** (additiv): `chat_reads` (Konto, Projekt, Schlüssel `project` oder `task:<uuid>`, `last_read_at`; eindeutig je Konto+Projekt+Schlüssel; Kaskade bei Konto/Projekt), `chat_prefs` (Konto, Projekt, `notify_project_chat` Standard aus, `changed_at`), `chat_baseline` (eine Zeile: Zeitpunkt der Migration).
- **Ungelesen** = fremde Nachrichten nach `last_read_at`; ohne Markierung nur Nachrichten ab dem Basiszeitpunkt, damit beim Ausrollen nicht alles „neu“ ist. Eigene Nachrichten zählen nie. Zähler und Gesprächsliste liegen in einem `ChatService`, den REST und das MCP-Tool `list_chat_threads` gemeinsam nutzen; Rechte nur über `ProjectAccess`/`SharingAccess`.
- **Grenzen:** Liste höchstens 200 Kartengespräche; je Projekt werden die neuesten 2000 Kartennachrichten ausgewertet, für den Zähler über alle Projekte die neuesten 5000 ungelesenen je Quelle.
- **Rechte:** Projekt-Chat schreiben ab `edit` (Linos Entscheidung 4.12.2026; vorher `comment`), Kartenkommentare weiter ab `comment`, Lesen ab `read`. Bearbeiten/Löschen eigener Projekt-Chat-Nachrichten bleibt wie bisher an `comment` gebunden, damit niemand nach einer Rollenherabstufung seine Nachrichten nicht mehr korrigieren kann.
- **Mitteilungen** (Linos Antwort: nur Erwähnungen mit @ und Antworten in eigenen Kartengesprächen; Projekt-Chat je Projekt zuschaltbar): Token `@[Name](user:<uuid>)` im Text. Neue Push-Kategorie `mentions` (Standard an); `comments` (bisherige Teilnehmerlogik der Karte) Standard jetzt an. Wer genannt wurde, bekommt genau eine Mitteilung (Erwähnung vor Antwort). Projekt-Chat-Nachrichten haben keine Karte und deshalb eine eigene Nutzlast `PushChatEvent` (`kind: chat`, ohne `taskID`) mit eigener Zustellung; Nicht-Erwähnte erhalten sie nur mit `notify_project_chat` und nur für Nachrichten nach dem Zuschalten (`changed_at`). Leserecht wird beim Einreihen und beim Senden geprüft, der Autor bekommt nie etwas, Texte verlassen den Server nicht.

## Folgen

- Bestehende Konten bekommen durch den neuen Standard für `comments` Mitteilungen zu Antworten in ihren Kartengesprächen; abschaltbar unter Mitteilungen.
- Clients mit Projekt-Chat-Eingabe müssen für Rollen unter `edit` „nur mitlesen“ zeigen (`canWriteProjectChat`).

## Nachtrag 07.12.2026 (Abnahme f-5270e5cd, Contract 1.1.0)

- `chat_prefs` bekommt `notify_mentions` und `notify_replies` (Standard an); `PUT chat/prefs` ändert nur die gesendeten Schalter (seit ADR 0053 nur noch eine Sicht auf die Wahl je Projekt; `chat_prefs` entfällt). Der Push-Worker überspringt @-Erwähnungen (Projekt-Chat und Karten) und Antworten für Projekte, in denen die Person sie abgeschaltet hat; die Zustellung prüft die Erwähnung im Projekt-Chat noch einmal.
- Neue Tabelle `chat_role_requests` (eine offene Anfrage je Person und Projekt) und `POST/GET chat/role-request`: Rolle `comment` oder `edit`, Fehler `invalid_role_request` (400) und `role_already_granted` (409); im Projektprotokoll als `role.requested`. Beantwortet ist sie, sobald die Rolle erteilt ist.
- „Deine Entscheidung“: nur bei `assigneeID == ich`. `openQuestionForMe` der Gesprächsliste bleibt wie im Vertrag (an mich oder an niemanden); die PWA richtet sich nicht mehr danach.


## Nachtrag 07.12.2026, 2. Runde (Abnahme f-da2e60b0)

- Rollenanfragen sind für die Verwaltung eine eigene Liste (`GET /v1/me/role-requests`, nur Projekte mit Rolle „manage“, nur solange die Person noch eine niedrigere Rolle hat) und eine Karte in „Für dich › Braucht dich“. Erteilen läuft über den vorhandenen Grant-Weg, Ablehnen löscht die Anfrage (`DELETE /v1/projects/{id}/role-requests/{userID}`).
- `ChatThreads.readerCount` (Personen mit Lesezugriff, `SyncRecorder.readers`) ersetzt die Personenzahl aus dem Zuständigen-Verzeichnis im Kopf.

## Nachtrag: Stapel je Gespräch (Karte AA4E4FDE, 20.12.2026)

`thread-id` der Chat-Mitteilungen ist das Gespräch statt des Projekts (`task:<taskID>`, `chat:<projectID>`). Begründung und Verhältnis zur Projekt-Gruppierung: `docs/ENTSCHEIDUNGEN.md`, 20.12.2026. `apns-collapse-id` bleibt je Ereignis, damit keine Nachricht eine andere ersetzt.
