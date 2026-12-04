# Telefon T2, erster Ausbau: Fragen klären per Gespräch (Server-Schnittstelle)

- **Stand:** 4.12.2026, Karte 47829A7A (Teil Server), Neuzuschnitt Lino 4.12. 15:20 (Kommentar 74CB3535).
- **Grundlage:** Konzept 046BF783 (Apple-Repo `docs/telefon-t2/KONZEPT.md`, Stand 4b6854e). Dieses Blatt hält nur fest, was für den ersten Ausbau abweicht oder neu ist.
- **Vertrag:** `contracts/voice.yaml` 1.6.0. Code: `Sources/TodoKit/Voice/Conversation/`.

## Gewählter Weg

- **Nur OpenAI Realtime vom Server.** Er steht schneller: Die App braucht nur einen WebSocket zum Server, der Mac nichts. Der Schlüssel bleibt auf dem Server (Frage 7C8589C6).
- **Zurückgestellt:** Wegwahl per Heartbeat, Weg lokal, Rückfrage bei Mac-Ausfall (Szene 03), Plakette mit Weg. Folgt als eigener Stand.
- **Bleibt:** ein Zähler und eine Monatsgrenze je Person (T1-5). Warnung ab 80 %. An der Grenze sagt die Stimme das, und das Gespräch endet mit Text.
- **Kubus:** Fragen und Reviews aus Kubus-Projekten (lokal-only, wie `VoicePrivacy`) liest der Weg OpenAI nicht vor; sie bleiben für den Weg lokal. Die Tagesordnung nennt ihre Zahl (`localOnlySkipped`), der Assistent sagt sie am Ende, und die Zusammenfassung zählt sie als offen: „Fragen per Telefon: 0 beantwortet, 0 auf später, 1 offen (davon 1 aus Kubus-Projekten, nur über den lokalen Weg).“
- **Schnittstelle zu OpenAI:** GA-Form von Realtime (ohne `OpenAI-Beta`-Kopf, `session.type` = `realtime`, `audio.input`/`audio.output` mit `audio/pcm` 24 kHz, `output_modalities`). Prüfung gegen den echten Dienst: `TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests` (Protokoll ohne Inhalte: Ereignistypen, Token, gebuchte Kosten).

## Ablauf

1. Die App beginnt: `POST /v1/voice/conversations` → `201` mit `id`, `streamPath`, `usage`, `agenda` (Zahlen).
2. Die App öffnet den WebSocket `streamPath` (Sitzung der Person) und schickt Ton.
3. Der Assistent (OpenAI Realtime, gesteuert vom Server) holt sich mit Werkzeugen die nächste Frage, liest sie mit Optionen und Empfehlung vor, ordnet Linos Antwort einer Option oder einem Freitext zu, wiederholt kurz („Also A, Entschlacken, richtig?“) und speichert erst nach dem Ja.
4. Gespeichert wird wie `answer_question` bzw. `decide_review`, mit Vermerk „per Telefon“ (Kommentar im Faden der Frage bzw. Notiz am Review, `answeredVia` = `telefon`). Der Server bindet das Speichern an die Zustimmung: `confirm_answer` des Assistenten gilt nur, wenn die Person nach dem Vorschlag einen Satz mit Zustimmung („ja“, „genau“, „richtig“ …) und ohne Verneinung gesagt hat; sonst `no_consent`. In der App ist der Knopf „Bestätigen“ (`POST …/confirm`) die Zustimmung.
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

`next_item`, `explain_item`, `propose_answer`, `confirm_answer`, `later_item`, `end_conversation`. Sie rufen dieselben Dienste wie die REST-Pfade. `confirm_answer` speichert nur einen vorher mit `propose_answer` gemerkten Vorschlag.

## Sperren

- Klasse C (löschen, übertragen, Freigabe entziehen, deployen) per Sprache nie: Der Server bricht die Antwort ab und lässt sagen „Das mache ich nicht per Sprache. Du findest es in der Karte.“
- Recht „Sprache nutzen“: Administratoren immer, sonst Freigabe für Person oder Team (`/v1/voice/grants`). Ohne Recht `403 voice_not_allowed` mit „<Name> kann Gespräche für dich freischalten.“ Einen Schalter in der Oberfläche gibt es noch nicht; er gehört zur Berechtigungskarte 4504D313 (Konto-Freigabe „Sprache nutzen“). Bis dahin setzt der Administrator die Freigabe per API.

## Deploy-Plan (Stand 1, Server; Deploy macht Lino)

1. **Migration:** `CreateVoiceConversations` (rein additiv) legt `voice_grants`, `voice_conversations`, `voice_agenda_steps`, `voice_turns` an. Keine Änderung bestehender Tabellen; Rückweg: altes Image, Tabellen bleiben ungenutzt liegen.
2. **Umgebung:** `OPENAI_API_KEY` bzw. Secret `todo_openai_key` (wie Vorlesen, `OPENAI_TTS_ENABLED=true` bindet `stack.openai.yaml` ein). Optional `TODO_REALTIME_*` (siehe `docs/KONFIGURATION.md`). Ohne Schlüssel antwortet `POST /v1/voice/conversations` mit „Auf dem Server fehlt der OpenAI-Schlüssel“, sonst bleibt alles wie bisher.
3. **Reverse-Proxy:** WebSocket-Upgrade für `/v1/voice/conversations/*/stream` durchreichen, Lese-Zeitlimit mindestens 35 Minuten.
4. **Reihenfolge:** Proxy-Regel → Image ausrollen (Migration läuft beim Start) → `GET /v1/me/voice-conversation` als Administrator prüfen (`allowed: true`, `usage`) → Freigabe „Sprache nutzen“ per `/v1/voice/grants` nur für Testpersonen.
5. **Offen – Smoke gegen echtes OpenAI Realtime** (Protokoll ohne Inhalte, kostet wenige Cent):
   `TODO_REALTIME_SMOKE=1 OPENAI_API_KEY=… swift test --filter RealtimeSmokeTests`
   Erwartet: `session.updated`, `response.output_audio.delta`, `response.function_call_arguments.done`, kein `error`, gebuchte Kosten > 0. Wer ihn ausführt, entscheidet Lino (Frage 463CB8A9).
