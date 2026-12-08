# Telefon: „Verbindung nicht möglich“ (6.12.2026, Karte AB95EE20)

- **Meldung:** TestFlight 0.1.1 Build 39 (= cfe8ec8) zeigte nur „Keine Verbindung – Der Server ist nicht erreichbar“.
- **Stand:** Die Ursache auf dem Live-Server ist **nicht bewiesen**, weil dafür eine angemeldete Sitzung von Lino nötig ist. Eingegrenzt, und der Fehler selbst ist behoben: Die App und die PWA sagen jetzt, welcher Schritt scheitert.

## Was die Meldung bedeutet (Code)

`PhoneCall.failure(for:)` (App) und `failureOf` (PWA) machten aus jedem Startfehler außer 403, 404 und 409 dieselbe Meldung „Server nicht erreichbar“. Sie erscheint also bei: 401, 500, 502, 503, Antwort nicht lesbar, wirklich kein Netz. Ein Fehler **nach** dem Start (Gesprächskanal, OpenAI) zeigt in Build 39 andere Texte („Das Gespräch wurde getrennt“). Folge: Linos Meldung heißt, der **Start** (`POST /v1/voice/conversations`) scheiterte oder kam nicht an.

## Kandidaten

| Kandidat | Urteil |
|---|---|
| Endpunkt fehlt auf dem Server | unwahrscheinlich: Live-Server antwortet 401 statt 404 auf die Pfade (ohne Anmeldung geprüft); bei 404 hieße die Meldung „Server zu alt“ |
| Server-Fehler 5xx (Migration `voice_conversations`, OpenAI-Schlüssel) | **möglich**, passt zur Meldung |
| Anmeldung abgelaufen (401) | möglich, passt zur Meldung |
| Proxy lässt den WebSocket nicht durch | Zeigt in Build 39 „getrennt“, nicht „Keine Verbindung“; trotzdem im Deploy-Plan offen (Zoraxy, siehe BETRIEB.md) |
| Server erreicht OpenAI nicht | Zeigt „getrennt“/beendet, nicht „Keine Verbindung“ |
| ATS, VoIP-Token, Mac-Runner, Heartbeat, Wegwahl | nicht beteiligt (VoIP-Token nur fürs Klingeln, ATS nur HTTP, Weg nur OpenAI) |

## Behoben

- App und PWA unterscheiden jetzt: nicht erreichbar (kein Netz) / Server lehnt ab (mit „Technik: Code 502“) / Gesprächskanal kommt nicht durch / Server erreicht OpenAI nicht / getrennt.
- Neu: `scripts/telefon-diagnose.py BASIS_URL TOKEN` macht dieselben fünf Aufrufe wie die App und sagt je Schritt, wo es klemmt.

## Belege (lokal, echter Server-Stand sha-e701a16 mit Stand-in für OpenAI)

- Skript gegen drei Aufbauten: alles ok / Start 5xx / Kanal blockiert, jeweils mit passendem Hinweis.
- App (TodoCore): Test mit echtem Socket gegen einen 503-Server. Rot (alte Meldung „nicht erreichbar“, Typen fehlten), dann grün.
- PWA: vitest grün (1281). E2E `phone-call.spec.ts`: drei neue Fehlerfälle; ohne Fix rot (`Received: „Der Server ist nicht erreichbar…“`), mit Fix grün; ganze Spec 13/13 grün (Rot-/Grünlogs in `/private/tmp/claude-501/telefon-diag/`).
- Hinweis: Der Vite-Dev-Proxy reicht WebSockets nicht durch (`ws: true` fehlt in `vite.config.ts`); für den lokalen Lauf der ganzen Spec war das temporär nötig, CI nutzt das Image und ist nicht betroffen.

## Außenprobe am Live-Server (6.12.2026 20:45, ohne Anmeldung, nur lesend)

`python3 scripts/telefon-diagnose.py https://todo.linolaske.de` (ohne Token):

| Aufruf | Ergebnis | Bedeutung |
|---|---|---|
| `POST /v1/voice/conversations` | 401 JSON, 12 von 12 Versuchen | Der Server kennt den Gesprächsbeginn, die Vorschaltung reicht ihn durch. Ein 404 (zu alter Stand) ist es nicht. |
| `GET /v1/voice/conversations/<id>/agenda` | 401 JSON | Weitere Gesprächspfade erreichen den Server. |
| `GET …/stream` ohne und mit Upgrade | 521 bzw. 503 in 0,1 s, **Seite der Vorschaltung** (kein JSON), 12 von 12 | Nur der Pfad des Gesprächskanals bekommt keine Antwort vom Server. |

**Grenze:** Ein Server weist einen Upgrade ohne Anmeldung ab, indem er die Verbindung ohne Antwort schließt (lokal gemessen, Image `sha-e701a16`). Eine Vorschaltung macht daraus ebenfalls 502/503/521. Die Außenprobe zeigt also ein Indiz, trennt aber nicht „Vorschaltung blockiert“ von „Server weist ab“. Das entscheidet nur die volle Prüfung mit Anmeldung (Schritt 3 des Skripts). Die Ursache von Linos „Verbindung nicht möglich“ ist damit **nicht bewiesen**: dafür braucht es Linos Sitzung, und das Anlegen einer Sitzung auf dem Live-System ist ein Eingriff, der bei Lino bleibt.

## Für Lino: Handlungsbefund (Reihenfolge, Erfolg)

1. **Sitzungstoken holen** (30 s): PWA https://todo.linolaske.de im Safari am Mac öffnen, angemeldet › Web-Inspektor › Speicher › Cookies › Wert von `todo_session` kopieren. Nie weitergeben oder ablegen.
2. **Prüfen:** `python3 scripts/telefon-diagnose.py https://todo.linolaske.de <Token>`. Es macht dieselben Aufrufe wie die App und sagt je Schritt, wo es klemmt.
3. **Je nach Zeile:**
   - Schritt 1 oder 2 `FEHLER … 401`: Anmeldung abgelaufen, neu anmelden und Token neu holen.
   - Schritt 2 `5xx`: Server-Protokoll ansehen (Migration `voice_conversations` gelaufen? Secret `todo_openai_key` gesetzt?). Deploy-Bedarf.
   - Schritt 3 `FEHLER 502/503/521`: in Zoraxy für `todo.linolaske.de` WebSocket-Unterstützung einschalten und das Zeitlimit auf mindestens 35 min setzen (`docs/BETRIEB.md`).
   - Schritt 4 `ended (fehler)`: der Server erreicht OpenAI nicht (Schlüssel, Internetausgang).
4. **Erfolg erkennt er daran:** das Skript endet mit „alles ok, die App kommt bis zum ersten Ton“ (Exit 0). Erst dann TestFlight-Build öffnen und „Gespräch“ tippen; ohne die neuen Meldungen (ab Build 47) sieht er bei einem Fehler weiter nur eine Sammelmeldung.
5. **Die neuen Fehlerblätter in der PWA** (Neuversuch, Titel je Fehlerart) gibt es live erst nach einem Deploy des Stands dieses Branches. Der Weg über „Gespräch“ in der Live-PWA zeigt vorher noch die alte Meldung („Der Server ist nicht erreichbar“).
