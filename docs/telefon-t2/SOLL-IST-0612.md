# Telefon: Soll gegen Ist (6.12.2026, Karte EC801178)

- **Anlass:** Lino-Test 6.12., HITL 16:30. Wörtlich: „Das ist gar nicht so, wie ich es mir vorgestellt habe. Erstmal ist die Funktion komplett versteckt, auch in der PWA. In der iOS-App hat es gar nicht funktioniert, da kam nur ‚Verbindung nicht möglich‘. Und dann geht die Stimme ja nur die Fragen durch, und unterbrechen kann man sie auch nicht.“
- **Soll-Quellen:** `docs/entscheidungen.md` (Neuzuschnitt 4.12. 15:20, Nr. T2 und T3), Karte 3906D275 samt Nachträgen 1 bis 8 (zitiert in Apple `docs/telefon-t2/KONZEPT.md`, „Vorgaben“), Konzept 046BF783, Karten 47829A7A (Server), 18C85554 (Brain ruft an), 385ECBD5 (VoIP-Push), 20B90D05 (CallKit in der App), 48BD0E19 (App-Gespräch).
- **Geprüft gegen:** Server `origin/main` fb1239a2, App `todo-apple` main d7b1e4b (TestFlight 0.1.1 Build 39 = cfe8ec8), Live-Server `todo.linolaske.de` (nur lesend, ohne Anmeldung). Nur gelesen, nichts geändert.
- **Merkregel:** „fehlt“ = nirgends gebaut. „falsch“ = gebaut, aber nicht so, wie Lino es wollte oder wie es dokumentiert ist. „ungeprüft“ = im Code da, nie am echten Dienst oder Gerät belegt.

## Wie Lino es wollte (Kern)

Echtzeit-Gespräch mit dem Brain wie OpenAI Realtime: natürlich, nahezu ohne Verzögerung, Dazwischenreden möglich. Claude ruft über CallKit an, Rückruf aus der Telefon-App geht. Für alle Nutzer, in PWA und App.

## Was gebaut wurde

Ein geführter Fragen-Durchlauf („Fragen klären per Gespräch“): Der Server hält eine Tagesordnung offener Fragen und Reviews, ein Assistent (OpenAI Realtime, `gpt-realtime-mini`) liest sie vor, Antwortknöpfe, Speichern erst nach „Ja“, Zusammenfassung in #brain. Das war Linos Neuzuschnitt vom 4.12. 15:20 als **erster Stand**, ist aber nicht das, was er am 3.12. beschrieben hat.

## Liste

| # | Soll | Ist | Urteil |
|---|---|---|---|
| 1 | Funktion gut auffindbar, für alle Nutzer | Nur ein kleiner Knopf „Gespräch“ in der Titelleiste von #brain (PWA `BrainView.svelte:99`, App `PhoneCallButton` in `BrainView`, nur iPhone/iPad). Nirgends sonst: nicht auf „Heute“/Übersicht, nicht am Menü, nicht auf dem Mac (`#if os(iOS)`). Ohne Hinweis, dass es das gibt. | **falsch** (versteckt) |
| 2 | Alle Nutzer können es nutzen | Recht „Sprache nutzen“ muss einzeln vergeben werden (`voice_grants`): Administratoren immer, alle anderen nur nach Freigabe, ein Team ohne Zeile ist aus. Wer es nicht darf, sieht erst nach dem Antippen „Gespräche sind für dich nicht freigeschaltet“. | **falsch** gegenüber „für alle“, aber nach Berechtigungskonzept 6.3 so entschieden (Rückfrage an Lino nötig, ob der Standard „an“ sein soll) |
| 3 | Freies Echtzeit-Gespräch, Lagefragen („Wie steht es?“), Wünsche ans Brain, Sofort-Antwort in 1 bis 2 s, volle Antwort danach (Nachtrag 2, Konzept 1.4) | Der Assistent hat nur den Auftrag „offene Fragen und Reviews durchgehen“ (`RealtimeProxy.instructions`, sechs Werkzeuge: `next_item`, `explain_item`, `propose_answer`, `confirm_answer`, `later_item`, `end_conversation`). Keine Lagefragen, kein Weiterreichen von Aufträgen, keine Sofort-Antwort. Linos Satz „geht nur die Fragen durch“ trifft genau das. | **fehlt** (das eigentliche Gespräch), Fragen-Durchlauf ist da |
| 4 | Dazwischenreden stoppt die Stimme höchstens 0,3 s nach Erkennen (Konzept 1.4) | Im Code vorhanden: `server_vad` mit `interrupt_response`, Server sendet `response.cancel` und `stop`, App verwirft den Ton (`flush`), Echounterdrückung (`.voiceChat`, Voice Processing), PWA `echoCancellation`. Getestet nur gegen den Stand-in. Auf einem echten Gerät und gegen echtes OpenAI nie gehört. Nachtrag 16.12.: `conversation.item.truncate` mit der gehörten Länge sendet der Server jetzt (Karte A7BD2F61). | **ungeprüft** (Lino meldet: geht nicht) |
| 5 | Nahezu keine Verzögerung (Ziel 2 bis 3 s bis zum ersten Wort) | Nirgends gemessen. Der Realtime-Smoke gegen den echten Dienst (`RealtimeSmokeTests`, Frage 463CB8A9) wurde nie gelaufen („kein Schlüssel in der Session“, STATUS 4.12.). Der Weg geht Telefon → Server → OpenAI → Server → Telefon. | **ungeprüft** |
| 6 | Claude ruft über CallKit an | Server: `start_call` und VoIP-Push gebaut und gemergt (#41, Karte 385ECBD5), Nachtruhe 22 bis 7 Uhr. App: PushKit und CallKit gebaut. **Aber** `CallCoordinator.shared.conversation` wird nirgends gesetzt: Annehmen beendet den Anruf sofort („Telefonieren geht noch nicht“, `answer(canConverse: false)`), das Gespräch startet nie. Dazu braucht der Server den APNs-Schlüssel und das Deploy von #41 (offen, Lino). | **falsch** (klingelt, aber kein Gespräch) |
| 7 | Rückruf aus der Telefon-App | `INStartCallIntent` ist da, aber ohne Gespräch startet kein Anruf, es erscheint nur die letzte Anrufkarte (`callback(canConverse: false)`). | **fehlt** (Verdrahtung wie 6) |
| 8 | Fehler muss verständlich sein | Alle Startfehler außer 403, 404, 409 zeigen dieselbe Meldung „Keine Verbindung – Der Server ist nicht erreichbar“ (`PhoneCall.failure(for:)`): auch 401, 500, 502, 503, Antwortfehler. Ein Abbruch des Gesprächskanals zeigt nach etwa 10 s „Das Gespräch wurde getrennt“. Es gibt weder Code noch Hinweis, welcher Schritt scheiterte. | **falsch** (Ursache nicht erkennbar) |
| 9 | Weg lokal über den Mac, Rückfall, Weg pro Nutzer | Auf Linos Neuzuschnitt zurückgestellt und als Code entfernt. Es gibt nur den Weg OpenAI. Rückfall bei erreichter Monatsgrenze ist Text. Der Mac-Heartbeat spielt für das Gespräch keine Rolle. | **fehlt** (bewusst zurückgestellt; Auftrag verlangt „lokalen Rückfall“) |
| 10 | Kostendeckel je Person | 5 EUR im Monat, Warnung ab 80 %, Anzeige in der Kapsel. | **richtig** |
| 11 | Patientendaten der Kubus-Projekte nie an OpenAI | Einträge aus Kubus-Projekten werden nicht vorgelesen (`localOnlySkipped`). Konzept Frage 4 (E34C6945) sagte das Gegenteil, die Entscheidung vom 4.12. und der Auftrag gelten. | **richtig** |
| 12 | Wortlaut in #brain, Messprotokoll | Zusammenfassung in #brain, `voice_conversations`/`voice_turns`. Vollständiger Wortlaut je Gespräch (Konzept 2.1) nicht geprüft. | **ungeprüft** |
| 13 | Betriebsanleitung stimmt | `docs/BETRIEB.md` Abschnitt Live-Refresh sagt „Keine WebSocket-Konfiguration nötig“. Für `/v1/voice/conversations/*/stream` stimmt das nicht (Deploy-Plan in `FRAGEN-PER-GESPRAECH.md`: Upgrade durchlassen, Timeout ≥ 35 min). | **falsch** (Doku) |

## Zusammenfassung in drei Sätzen

1. Gebaut wurde ein Fragen-Durchlauf, nicht das freie Echtzeit-Gespräch (3, 7). Der Knopf dazu ist klein und nur in #brain (1).
2. Anrufen und Rückruf über CallKit klingeln oder zeigen nur eine Karte, ein Gespräch startet nie, weil die App das Gespräch nicht an CallKit anschließt (6, 7).
3. Unterbrechen und Verzögerung wurden nie am echten Dienst und Gerät gemessen (4, 5). Ob das Gespräch auf Linos Gerät je lief, ist offen; die Ursache dafür steht in `DIAGNOSE-0612.md`.

## Nächste Schritte (Vorschlag, Entscheidung bei Lino)

1. Ursache „Verbindung nicht möglich“ (Karte AB95EE20, `docs/telefon-t2/DIAGNOSE-0612.md`).
2. Realtime-Smoke gegen echtes OpenAI mit Schlüssel (Messung Latenz und Unterbrechen), bevor weiter gebaut wird.
3. Danach das freie Gespräch (3) und die Verdrahtung CallKit (6, 7) als eigene Karten; Einstieg groß auf „Heute“ (1).
