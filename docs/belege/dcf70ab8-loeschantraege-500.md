# Karte DCF70AB8: Belege (8.12.2026)

HTTP 500 beim Sammel-Entscheiden. MariaDB 12.3 (eigener Container), SQLite.

**Linos 500 ist nicht belegt.** Der rote 500 unten entsteht nur durch einen eingebauten Datenbank-Trigger.

## Rot vor dem Fix, MariaDB

```
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testDecidingSeveralBundlesAtOnce]' passed (22.043 seconds).
DeletionBundleConcurrencyTests.swift:70: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("500 Internal Server Error") is not equal to ("200 OK") - ["error":
DeletionBundleConcurrencyTests.swift:72: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("[]") is not equal to ("[false, true, false]") - []
DeletionBundleConcurrencyTests.swift:73: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("[nil, nil]") is not equal to ("[Optional("executed"), Optional("ex
DeletionBundleConcurrencyTests.swift:75: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("["ID", "ID"]") is not equal to ("["ID"]") - the broken one stays o
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun]' failed (15.050 seconds).
DeletionBundleConcurrencyTests.swift:118: error: -[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt] : XCTAssertEqual failed: ("Optional([Optional("failed"), Optional("executed")])") is not equal
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt]' failed (9.068 seconds).
Test Suite 'DeletionBundleConcurrencyTests' failed at 2026-12-08 08:38:53.828.
	 Executed 3 tests, with 5 failures (0 unexpected) in 46.161 (46.162) seconds
	 Executed 3 tests, with 5 failures (0 unexpected) in 46.161 (46.163) seconds
```

## Rot vor dem Fix, SQLite

```
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testDecidingSeveralBundlesAtOnce]' passed (4.418 seconds).
DeletionBundleConcurrencyTests.swift:70: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("500 Internal Server Error") is not equal to ("200 OK") - ["reason"
DeletionBundleConcurrencyTests.swift:72: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("[]") is not equal to ("[false, true, false]") - []
DeletionBundleConcurrencyTests.swift:73: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("[nil, nil]") is not equal to ("[Optional("executed"), Optional("ex
DeletionBundleConcurrencyTests.swift:75: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("["ID", "ID"]") is not equal to ("["ID"]") - the broken one stays o
DeletionBundleConcurrencyTests.swift:73: error: -[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun] : XCTAssertEqual failed: ("[nil, nil]") is not equal to ("[Optional("rejected"), Optional("re
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun]' failed (1.380 seconds).
DeletionBundleConcurrencyTests.swift:97: -[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt] : Test skipped - SQLite serialises writers
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt]' skipped (0.001 seconds).
Test Suite 'DeletionBundleConcurrencyTests' failed at 2026-12-08 08:41:52.559.
	 Executed 3 tests, with 1 test skipped and 8 failures (0 unexpected) in 5.799 (5.799) seconds
	 Executed 3 tests, with 1 test skipped and 8 failures (0 unexpected) in 5.799 (5.800) seconds
```

## Rot vor dem Fix, Chat-Notiz

```
DeletionBundleMandateTests.swift:79: error: -[TodoKitTests.DeletionBundleMandateTests testAFailingChatNoteStillReportsWhatWasDeleted] : XCTAssertFalse failed - invalid_arguments
DeletionBundleMandateTests.swift:80: error: -[TodoKitTests.DeletionBundleMandateTests testAFailingChatNoteStillReportsWhatWasDeleted] : XCTAssertEqual failed: ("nil") is not equal to ("Optional(["executed", "executed"])") - invalid_argument
Test Case '-[TodoKitTests.DeletionBundleMandateTests testAFailingChatNoteStillReportsWhatWasDeleted]' failed (3.061 seconds).
Test Suite 'DeletionBundleMandateTests' failed at 2026-12-08 08:50:50.434.
	 Executed 1 test, with 2 failures (0 unexpected) in 3.061 (3.061) seconds
	 Executed 1 test, with 2 failures (0 unexpected) in 3.061 (3.062) seconds
```

## Grün nach dem Fix, MariaDB

```
	 Executed 15 tests, with 0 failures (0 unexpected) in 24.494 (24.495) seconds
	 Executed 2 tests, with 0 failures (0 unexpected) in 3.318 (3.318) seconds
	 Executed 24 tests, with 0 failures (0 unexpected) in 46.957 (46.959) seconds
	 Executed 25 tests, with 0 failures (0 unexpected) in 95.431 (95.434) seconds
	 Executed 21 tests, with 0 failures (0 unexpected) in 40.123 (40.124) seconds
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testDecidingSeveralBundlesAtOnce]' passed (3.412 seconds).
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun]' passed (2.682 seconds).
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt]' passed (3.458 seconds).
Test Suite 'DeletionBundleConcurrencyTests' passed at 2026-12-08 08:46:49.207.
	 Executed 3 tests, with 0 failures (0 unexpected) in 9.552 (9.552) seconds
Test Case '-[TodoKitTests.DeletionBundleMandateTests testMandatedBrainRejectsAndNothingIsDeleted]' passed (1.324 seconds).
Test Case '-[TodoKitTests.DeletionBundleMandateTests testMandatedBrainSeesTheBundleAndConfirmsItWithAuditAndChatComment]' passed (1.503 seconds).
Test Case '-[TodoKitTests.DeletionBundleMandateTests testRefusalsLeaveEveryRequestPending]' passed (1.557 seconds).
Test Suite 'DeletionBundleMandateTests' passed at 2026-12-08 08:46:53.592.
```

## Grün nach dem Fix, SQLite

```
	 Executed 15 tests, with 0 failures (0 unexpected) in 5.918 (5.919) seconds
	 Executed 2 tests, with 0 failures (0 unexpected) in 0.513 (0.513) seconds
	 Executed 24 tests, with 0 failures (0 unexpected) in 9.036 (9.038) seconds
	 Executed 25 tests, with 1 test skipped and 0 failures (0 unexpected) in 8.619 (8.621) seconds
	 Executed 21 tests, with 0 failures (0 unexpected) in 7.440 (7.441) seconds
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testDecidingSeveralBundlesAtOnce]' passed (0.827 seconds).
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testOneBrokenRequestDoesNotAnswer500AndTheOthersRun]' passed (0.590 seconds).
DeletionBundleConcurrencyTests.swift:97: -[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt] : Test skipped - SQLite serialises writers
Test Case '-[TodoKitTests.DeletionBundleConcurrencyTests testWriteOnTheCardDuringConfirmationDoesNotLoseIt]' skipped (0.000 seconds).
Test Suite 'DeletionBundleConcurrencyTests' passed at 2026-12-08 08:48:20.750.
	 Executed 3 tests, with 1 test skipped and 0 failures (0 unexpected) in 1.417 (1.417) seconds
Test Case '-[TodoKitTests.DeletionBundleMandateTests testMandatedBrainRejectsAndNothingIsDeleted]' passed (0.324 seconds).
Test Case '-[TodoKitTests.DeletionBundleMandateTests testMandatedBrainSeesTheBundleAndConfirmsItWithAuditAndChatComment]' passed (0.374 seconds).
Test Case '-[TodoKitTests.DeletionBundleMandateTests testRefusalsLeaveEveryRequestPending]' passed (0.376 seconds).
```

## E2E (eigenes Backend, MariaDB)

```
  ✓  1 [chromium] › e2e/deletion-bundles.spec.ts:123:1 › one bundle: a selection is deleted with one tap, the rest is rejected with one tap (5.3s)
  ✓  2 [chromium] › e2e/deletion-bundles.spec.ts:171:1 › a decision that does not get through says so at the card and stays open; desktop (1.7s)
  ✓  3 [chromium] › e2e/deletion-bundles.spec.ts:187:1 › many requests are few entries on a phone (13.8s)
  ✓  4 [chromium] › e2e/deletion-bundles.spec.ts:215:1 › several bundles are decided right after one another, nothing fails (6.1s)
  ✓  5 [chromium] › e2e/deletion-bundles.spec.ts:251:1 › a server error is told in plain words and names what did run (3.4s)
  5 passed (40.2s)
```

## Gesamtsuite (SQLite, in Portionen)

- Swift: 1659 Tests in der Liste, 1631 + 28 ausgeführt, 0 Fehler.
- Web: vitest 1366 grün (103 Dateien), svelte-check 0 Fehler.

## Nachforderung (8.12. nachmittags)

- Nachstellversuch mit altem Code (`209d353e`), MariaDB, Bündel 150+5×20 gleichzeitig, 240 Agenten-Kommentare, 120 Feed-Abrufe, 1 und 2 Threads: `decide` 6×200 ohne „failed“, Feed 120×200, MCP 240×200. Kein 500.
- Log-Marke: Test `testServerErrorsOfDecideAreMarkedInTheLog` rot (0 statt 1 Zeile), dann grün.
- PWA: vitest `deletion-bundles-server-error` rot (`stillOpen is not a function` u. a., 4 Fehler), dann grün.
- Knopfname in der Meldung: vitest rot (Meldung nannte „1 ablehnen“, der Knopf heißt „Ablehnen“; `againText` fehlte), dann grün; vitest 1375 grün, svelte-check 0 Fehler.
- E2E (eigenes Backend, MariaDB): 5 von 5 grün (38,1 s). Die 500 in Test 5 sind eingespielt.
- Bilder 06–08 neu, je 390 px und 1280 px, hell und dunkel.
- Der E2E „mehrere Bündel nacheinander“ wäre auch vor dem Fix grün gewesen: Er sichert den Ablauf ab, belegt aber nicht den Fehler.
- Volle Suite nach der Nachbesserung (SQLite, in Portionen): 1674 Testläufe, 39 übersprungen, 0 Fehler. Lösch-Tests zusätzlich auf MariaDB: 14 Läufe, 0 Fehler.
