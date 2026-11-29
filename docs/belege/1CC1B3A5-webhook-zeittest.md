# Webhook-Zeittest unter Maschinenlast (Karte `1CC1B3A5`, Erwartung f-5eec1463, 29.11.2026)

Test: `WebhookSecurityReviewTests.testTenSlowTargetsAreNotServedOneAfterTheOther`. Reine Teständerung, kein Produktcode.

## Ursache

- Der Test nahm die Wanduhr als Ersatz für Gleichzeitigkeit: `tick()` mit zehn Zielen zu je 0,4 s musste in unter 2,0 s fertig sein (seriell 4 s).
- In diesen 2,0 s steckt neben zwei Wellen Wartezeit (0,8 s) die ganze Datenbankarbeit je Zustellung. Bekommt der Prozess wenig CPU, reicht das nicht.
- Früher gesehen: 3,7 s unter gedrosselter Last (`docs/STATUS.md`, Stand `28cc743`). Der Fehlertext vom 29.11. (`ef1a7ba`, Load über 300) ist nicht erhalten.
- Kein Produktfehler belegt: In den roten Läufen schlug nur die Zeitgrenze fehl; zehn gesendet, mehr als eine gleichzeitig, Lease erneuert.

## Nachstellen

Nur der selbst gestartete `xctest`-Prozess bekommt weniger CPU (50 ms laufen, 950 ms angehalten); fremde Prozesse bleiben unberührt.

```bash
swift build --build-tests
XCTEST=$(xcrun -f xctest)
"$XCTEST" -XCTest TodoKitTests.WebhookSecurityReviewTests/testTenSlowTargetsAreNotServedOneAfterTheOther \
  .build/out/Products/Debug/TodoKitTests.xctest & PID=$!
while kill -0 "$PID" 2>/dev/null; do sleep 0.05; kill -STOP "$PID" 2>/dev/null || break; sleep 0.95; kill -CONT "$PID"; done
wait "$PID"
```

Schwächere Last reichte nicht: 24 eigene `yes`-Prozesse auf den Effizienzkernen (Load bis 31, 3 Läufe) und 100/400 ms Drosselung (5 Läufe) blieben grün.

## Rot (alter Test, `ef1a7ba`, 08:39 bis 08:42): 5 von 5

Immer `WebhookSecurityReviewTests.swift:254: XCTAssertLessThan failed: ... is not less than ("2.0") - serial would take 4 s`:

| Lauf | gemessen |
| --- | --- |
| 1 | 2,0139 s |
| 2 | 2,0368 s |
| 3 | 2,0393 s |
| 4 | 2,0106 s |
| 5 | 2,0366 s |

## Neuer Nachweis

- Das Test-Doppel hält jede Anfrage fest, bis `WebhookLimits.maxConcurrentDeliveries` (8) gleichzeitig unterwegs sind (`holdUntilInFlight`).
- Wird das nie erreicht, lässt es nach 60 s durch und der Test ist rot (`gateTimedOut`), statt zu hängen.
- `maxInFlight` muss genau 8 sein (vorher: über 1 und höchstens 8). Die Zeitgrenze entfällt.
- Grenze: Eine Überschreitung des Limits wird nur erkannt, wenn die neunte Anfrage in den 0,4 s nach dem Öffnen ankommt. Unter Last kann das falsch grün sein, nie falsch rot (wie vorher).

## Grün unter derselben Last

Gleiche Drosselung (50/950 ms), neuer Test:

- 08:43 bis 08:48: 8 von 8 grün (18,4 bis 20,5 s je Lauf).
- 09:04 bis 09:08, Endstand nach dem Gegenlesen: 8 von 8 grün (14,3 bis 18,4 s).

## Gegenprobe (Mutationen im Worker, nicht committet)

| `WebhookWorker.swift`, Startbedingung | Ergebnis |
| --- | --- |
| `active < 1` (nacheinander) | rot nach 68 s: `slow targets held each other up: at most 1 in flight at once`; `"1" is not equal to "8"` |
| `active < maxConcurrentDeliveries + 2` | rot: `"10" is not equal to "8"` |

## Gesamtsuite

`swift test` (SQLite, 29.11. 08:51 bis 09:04, Endstand): 1239 Tests, 33 übersprungen, 0 Fehler. Die serielle Gegenprobe wurde auf dem Endstand wiederholt (rot, 68 s).
Gegenlesen (Verifier, read-only): bestanden, drei niedrige Hinweise; Tor wirkt nur mit gesetzter Zahl, Abbruch beendet das Warten und das Format sind behoben.
