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

## Für Lino

1. **Schnellster Beleg ohne iPhone:** In der PWA (todo.linolaske.de) unter #brain „Gespräch“ tippen. Der Text und der Code („Technik: Code …“) sagen die Ursache. Das braucht keinen neuen Build.
2. **Mit Terminal:** `python3 scripts/telefon-diagnose.py https://todo.linolaske.de <Sitzungstoken>`.
3. **iPhone:** erst nach neuem TestFlight-Build (Build 40) mit den neuen Meldungen; Upload und Server-Deploy nur mit Linos Freigabe.
4. **Deploy-Bedarf (Befund):** Die Live-Seite braucht für das Gespräch: Secret `todo_openai_key`, WebSocket-Upgrade und Timeout ≥ 35 min im Proxy, Migration gelaufen. Ob das fehlt, zeigt Schritt 1 oder 2.
