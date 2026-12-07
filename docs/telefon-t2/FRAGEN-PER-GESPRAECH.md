# Telefon T2, erster Ausbau: Fragen klären per Gespräch (Server-Schnittstelle)

- **Stand:** 4.12.2026, Karte 47829A7A (Teil Server), Neuzuschnitt Lino 4.12. 15:20 (Kommentar 74CB3535).
- **Grundlage:** Konzept 046BF783 (Apple-Repo `docs/telefon-t2/KONZEPT.md`, Stand 4b6854e). Dieses Blatt hält nur fest, was für den ersten Ausbau abweicht oder neu ist.
- **Vertrag:** `contracts/voice.yaml` 1.6.0. Code: `Sources/TodoKit/Voice/Conversation/`.

## Gewählter Weg

- **Nur OpenAI Realtime vom Server.** Er steht schneller: Die App braucht nur einen WebSocket zum Server, der Mac nichts. Der Schlüssel bleibt auf dem Server (Frage 7C8589C6).
- **Zurückgestellt:** Wegwahl per Heartbeat, Weg lokal, Rückfrage bei Mac-Ausfall (Szene 03), Plakette mit Weg. Folgt als eigener Stand.
- **Bleibt:** ein Zähler und eine Monatsgrenze je Person (T1-5). Warnung ab 80 %. An der Grenze sagt die Stimme das, und das Gespräch endet mit Text.
- **Kubus:** Fragen und Reviews aus Kubus-Projekten (lokal-only, wie `VoicePrivacy`) liest der Weg OpenAI nicht vor; beantwortet werden sie in Todolino an der Karte (der lokale Weg über den Mac-Runner ist zurückgestellt). Die Tagesordnung nennt ihre Zahl (`localOnlySkipped`). Am Ende liefert `next_item` den festen Satz `say` mit der Zahl dieses Moments (wie die Zusammenfassung, auch wenn während des Gesprächs ein Kubus-Eintrag dazukam), den der Assistent wörtlich spricht: „1 Eintrag aus Kubus-Projekten lese ich über OpenAI nicht vor. Welche Karte das ist, steht in der Zusammenfassung im Brain.“ Die Zusammenfassung in #brain (bleibt auf dem Server) zählt sie als offen und nennt jede Karte, Zahl und Liste aus demselben Stand (Gesprächsende): „Fragen per Telefon: 0 beantwortet, 0 auf später, 1 offen (davon 1 aus Kubus-Projekten, in Todolino an der Karte zu beantworten).“ plus „- <Karte> (Kubus): in Todolino an der Karte beantworten“.
- **Schnittstelle zu OpenAI:** GA-Form von Realtime (ohne `OpenAI-Beta`-Kopf, `session.type` = `realtime`, `audio.input`/`audio.output` mit `audio/pcm` 24 kHz, `output_modalities`). Prüfung gegen den echten Dienst: `TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests` (Protokoll ohne Inhalte: Ereignistypen, Token, gebuchte Kosten).

## Ablauf

1. Die App beginnt: `POST /v1/voice/conversations` → `201` mit `id`, `streamPath`, `usage`, `agenda` (Zahlen).
2. Die App öffnet den WebSocket `streamPath` (Sitzung der Person) und schickt Ton.
3. Der Assistent (OpenAI Realtime, gesteuert vom Server) holt sich mit Werkzeugen die nächste Frage, liest sie mit Optionen und Empfehlung vor, ordnet Linos Antwort einer Option oder einem Freitext zu, wiederholt kurz („Also A, Entschlacken, richtig?“) und speichert erst nach dem Ja.
4. Gespeichert wird wie `answer_question` bzw. `decide_review`, mit Vermerk „per Telefon“ (Kommentar im Faden der Frage bzw. Notiz am Review, `answeredVia` = `telefon`). Der Server bindet das Speichern an die Zustimmung: `confirm_answer` des Assistenten gilt nur, wenn die Person einen Satz mit Zustimmung gesagt hat, der **nach** dem Vorschlag begann (`speech_started` nach `propose_answer`; ein verspätetes Transkript eines früheren Satzes zählt nie). Ein Ja braucht ein Ja-Wort am Anfang („ja“, „genau“, „klar“, „jo“, „gerne“ …, auch „mach das“, „warum nicht“) und nichts danach, was es zurücknimmt: jede Verneinung („Stimmt nicht“, „Ja, nee“, „Genau das nicht“) ist ein Nein; ein Gegenvorschlag („Ja, aber B“, „Richtig wäre B“, ein anderer Buchstabe als der vorgeschlagene) oder eine Bitte um mehr („erklär genauer“, „Moment“) ist keins; ebenso eine andere Option per Name oder Position („doch Behalten“, „die zweite“, „die andere“), ein Abbruch („vergiss es“, „überspring das“, „umgekehrt“, „später“) und eine Rückfrage mit Fragezeichen („Sicher?“; „Warum nicht?“ bleibt ein Ja). Eine andere Option per Name heißt: ihr ganzer Text, ein Verweis auf „die Empfehlung“, wenn eine andere Option empfohlen ist (maßgeblich ist das Feld `recommended` des Eintrags, dasselbe, das der Assistent vorliest: bei Fragen die Option mit „Empfehlung“, sonst die erste; bei Brain-Reviews A; ohne Empfehlung ist der Verweis nie ein Ja), oder eines ihrer Inhaltswörter (auch kurze wie „ohne“ oder „drei“ für „3“, nur kurze Funktionswörter wie „mit“, „nach“, „die“ nicht; ab fünf Buchstaben auch abgewandelt: „behalte“ für „Behalten“, „Änderungen“ für „Änderungen anfordern“, „Deploy“ für „Smoke erst nach deinem Deploy auf dem Server“); Buchstaben-Präfix („A) “) und Klammern („(Empfehlung)“) zählen nicht, Wörter der vorgeschlagenen Option auch nicht („Ja, nicht verschieben“ bestätigt „Nicht verschieben“). Heißt eine Option wie ein Ja-Wort („Ja“ bei einer Ja/Nein-Frage), blockiert das kein „Ja“ auf den Vorschlag „Nein“; „Nein, ja“ bleibt ein Nein. Ordinalzahlen zählen nur als „die erste/zweite …“, nicht als „zweitens“ oder „beim ersten Mal“. Zögern („vielleicht“, „ich überleg noch“, „das Gegenteil“) ist kein Ja. Sonst `no_consent`, mit dem Satz `say` („Ich speichere erst nach einem klaren Ja. Sag „Ja, speichern“, oder nenne, was stattdessen gelten soll.“), den der Assistent wörtlich spricht – kein Nachfragen im Kreis. Fehlt das Transkript eines solchen Satzes noch, wartet `confirm_answer` bis zu 3 Sekunden darauf. In der App ist der Knopf „Bestätigen“ (`POST …/confirm`) die Zustimmung.
5. Am Ende steht eine Zusammenfassung im Kanal #brain („Fragen per Telefon: 2 beantwortet, 1 auf später, 0 offen.“ und je Eintrag eine Zeile).
6. Ohne Schlüssel `409 no_route` (`openai_not_configured`), an der Monatsgrenze `409 no_route` (`limit_reached`).

## Reihenfolge der Tagesordnung

- Offene Fragen und wartende Reviews, die die Person sehen und beantworten darf (gleiche Dienste wie die App).
- Blockierende Fragen zuerst, dann nach Projektname, dann älteste zuerst.
- Je Eintrag Optionen mit Buchstaben (A, B, …). Empfehlung: die Option mit „Empfehlung“ im Text, sonst die erste (Board-Regel „Empfehlung zuerst“). Reviews: „Annehmen“ (bzw. die Varianten) und „Änderungen anfordern“; Empfehlung „Annehmen“, wenn das Brain sie empfohlen hat.

## REST (Sitzung der Person; auch für den späteren Weg lokal)

| Methode und Pfad | Zweck |
|---|---|
| `GET /v1/voice/conversations/{id}/agenda` | Einträge in Reihenfolge mit Status (`open`, `proposed`, `answered`, `later`) |
| `GET /v1/voice/conversations/{id}/agenda/{kind}/{itemID}` | Einzelheiten zu „erklär genauer“ (Beschreibung der Karte, letzte Kommentare gekürzt) |
| `POST …/agenda/{kind}/{itemID}/propose` `{option?, text?}` | Vorschlag merken; Antwort `confirm` = Satz zum Wiederholen |
| `POST …/agenda/{kind}/{itemID}/confirm` | Vorschlag speichern (nur mit vorherigem Vorschlag) |
| `POST …/agenda/{kind}/{itemID}/later` | „später“: bleibt offen, kommt in diesem Gespräch nicht mehr |
| `POST /v1/voice/conversations/{id}/end` | Ende, Zusammenfassung in #brain |

`kind` ist `question` oder `review`.

## WebSocket `…/stream`

- **Telefon → Server:**
  - `{type: "audio", audio: <base64 PCM16 24 kHz mono>}`
  - `{type: "control", action: "next" | "later" | "explain"}`: Knöpfe „Weiter“, „Später“, „Erklär genauer“. Gesprochen geht dasselbe.
  - `{type: "mute", on: bool}`, `{type: "end"}`
- **Server → Telefon:**
  - `state` (Z0 bis Z11), `audio`, `stop` (Wiedergabe sofort verwerfen, Dazwischenreden)
  - `item` (aktueller Eintrag mit `kind`, `id`, `project`, `task`, `text`, `options`, `recommended`, `position`, `total`): für die Karte auf dem Bildschirm
  - `proposed` (`confirm`), `saved` (`kind`, `id`, `answer`), `later` (`kind`, `id`)
  - `usage` (`usedCents`, `limitCents`, `warning`, `reached`, `label`)
  - `summary` (`text`), `ended` (`reason`), `error` (`code`)

## Werkzeuge des Assistenten (Realtime, vom Server ausgeführt)

`next_item`, `explain_item`, `propose_answer`, `confirm_answer`, `later_item`, `look_up`, `hand_to_brain` (beide: `FREIES-GESPRAECH.md`), `end_conversation`. Sie rufen dieselben Dienste wie die REST-Pfade. `confirm_answer` speichert nur einen vorher mit `propose_answer` gemerkten Vorschlag.

## Sperren

- Klasse C (löschen, übertragen, Freigabe entziehen, deployen) per Sprache nie: Der Server bricht die Antwort ab und lässt sagen „Das mache ich nicht per Sprache. Du findest es in der Karte.“
- Recht „Sprache nutzen“: Administratoren immer, sonst Freigabe für Person oder Team (`/v1/voice/grants`). Ohne Recht `403 voice_not_allowed` mit „<Name> kann Gespräche für dich freischalten.“ Einen Schalter in der Oberfläche gibt es noch nicht; er gehört zur Berechtigungskarte 4504D313 (Konto-Freigabe „Sprache nutzen“). Bis dahin setzt der Administrator die Freigabe per API.

## Deploy-Plan T1-5 + T2-U (ein Deploy; macht Lino)

Gilt für beide Stände zusammen: T1-5 (OpenAI-Stimme vom Server, Karte E0D21E27) und T2-U (Fragen klären per Gespräch, Karte 47829A7A, PR #35). Nicht enthalten: T3 (VoIP-Push, #41) und der Mac-Runner (7F1575D3).

1. **Image:** Nach dem Merge von #35 baut CI `edge` und `sha-<7 Zeichen des Merge-Commits>`. `update.sh` findet den neuesten `sha-`-Tag selbst; zur Kontrolle `deploy/swarm/update.sh --dry-run`.
2. **Sicherung:** `DB_CONTAINER=… DB_NAME=todo scripts/backup-db.sh /sicherer/pfad` (siehe `docs/BETRIEB.md`).
3. **Secret (einmalig):**
   `read -rs KEY && printf '%s' "$KEY" | docker secret create todo_openai_key - && unset KEY`
4. **stack.env:**
   ```
   OPENAI_TTS_ENABLED=true
   OPENAI_KEY_SECRET=todo_openai_key
   TODO_TTS_MONTHLY_LIMIT_CENTS=500
   ```
   Realtime-Einstellungen: keine Zeilen nötig, es gelten die Standardwerte (`gpt-realtime-mini`, Stimme `marin`, Erkennung `gpt-4o-mini-transcribe`, Preise siehe `docs/KONFIGURATION.md`). `TODO_REALTIME_*` reicht das Overlay `stack.openai.yaml` heute nicht durch; Abweichungen bräuchten eine Overlay-Ergänzung.
5. **Reverse-Proxy** (vor dem Rollout), Beispiel nginx:
   ```
   location ~ ^/v1/voice/conversations/[^/]+/stream$ {
     proxy_pass http://backend; proxy_http_version 1.1;
     proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";
     proxy_set_header Host $http_host; proxy_buffering off;
     proxy_read_timeout 2100s; proxy_send_timeout 2100s;
   }
   ```
   Ziel: WebSocket-Upgrade wird durchgereicht, Zeitlimit mindestens 35 Minuten (ein Gespräch dauert höchstens 30).
6. **Rollout:** `deploy/swarm/update.sh` (oder `--tag sha-…`). Die Migrationen laufen dabei: T1-5 `voice_speech_usage`, T2-U `CreateVoiceConversations` (`voice_grants`, `voice_conversations`, `voice_agenda_steps`, `voice_turns`). Beide rein additiv.
7. **Smokes nach dem Deploy** (`T=<Sitzungs-Token, z. B. aus dem Cookie>`, `B=https://<host>`):
   ```
   curl -s -H "Authorization: Bearer $T" $B/v1/me/voice-conversation          # 200, allowed true, usage {usedCents, limitCents, label}
   curl -s -o conv.json -w '%{http_code}\n' -X POST -H "Authorization: Bearer $T" -H 'Content-Type: application/json' \
        -d '{"client":"iphone","network":"wlan"}' $B/v1/voice/conversations      # 201
   ID=$(jq -r .id conv.json)
   curl -s -H "Authorization: Bearer $T" $B/v1/voice/conversations/$ID/agenda  # 200, Einträge blockierend zuerst
   curl -s -X POST -H "Authorization: Bearer $T" $B/v1/voice/conversations/$ID/end   # 200, state ended
   ```
   - Ohne Schlüssel (Secret fehlt oder `OPENAI_TTS_ENABLED` aus): `POST /v1/voice/conversations` antwortet **409** `no_route`, case `openai_not_configured`, Titel „Auf dem Server fehlt der OpenAI-Schlüssel“. Die Stimme aus T1-5 (`POST /v1/runner/voice/jobs/{id}/speech`) antwortet dann **503** `speech_not_configured`; das braucht einen Runner-Auftrag und ist durch Tests abgedeckt.
   - T1-5 von Hand: am iPhone eine Sprachnachricht an das Brain schicken; die Antwort kommt in der OpenAI-Stimme.
   - **Realtime-Smoke** (Frage 463CB8A9 offen, bis zur Antwort Schritt nach dem Deploy): auf dem Mac im Repository
     `TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests`
     Erwartet: `session.updated`, `response.output_audio.delta`, `response.function_call_arguments.done`, kein `error`, gebuchte Kosten > 0. Das Protokoll enthält keine Inhalte und kostet wenige Cent.
   - Danach das erste echte Gespräch über die App.
8. **Rückweg:** `deploy/swarm/update.sh --tag <vorheriger sha-Tag>`. Die neuen Tabellen bleiben ungenutzt liegen, alte Images lesen sie nicht. Nur die Stimme abschalten: `OPENAI_TTS_ENABLED=false` und `update.sh --force`; dann antworten Gespräche mit 409 und die Stimme mit 503, der Rest läuft weiter.
