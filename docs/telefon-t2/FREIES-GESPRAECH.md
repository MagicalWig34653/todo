# Telefon: freies Gespräch, Ist/Soll gegen Konzept 046BF783 (Variante A)

Stand 08.12.2026 (nach der Abnahme), Karte 691C652C. Anlass (Lino 7.12. 18:35): „arbeitet aber nur die Fragen ab“.
Konzept: Apple-Repo `docs/telefon-t2/KONZEPT.md`. „Variante A“ ist dort nur die Anzeige von Weg und Verbrauch (3.11); das freie Gespräch steht in Vorgaben, 1.2, 1.6 und 2.

## Was man sagen und fragen kann

| Du sagst | Konzept | Bis 7.12. | Jetzt |
|---|---|---|---|
| Gesprächsbeginn | kurzer Ton, „Ich höre zu“, du sprichst zuerst (Z1 → Z2) | Stimme las sofort die erste offene Frage vor | **neu**: hört zu. Fragen kommen erst, wenn du sie willst („offene Fragen“ oder Knopf „Offene Fragen durchgehen“) |
| „Wie steht es um den Build von Todolino?“ | Beispiel 1, über den Mac | ging nicht | **nur zum Teil**: liest, was in Karten und Projekten steht. Den Build- oder TestFlight-Stand kennt der Server nicht; die Stimme bietet an, das ans Brain zu geben |
| Antwort auf eine offene Frage oder ein Review, „später“, „weiter“, „erklär genauer“ | erster Ausbau | ging | geht |
| „Wie steht es?“, „Welche Karten warten auf mich?“ | Lagefrage (1.2, 1.6) | ging nicht | **neu** (`look_up`) |
| „Wie steht es um die Karte X / das Projekt Y?“ | Lagefrage (1.6) | ging nicht (nur der aktuelle Eintrag) | **neu** (`look_up`) |
| „Leg eine Karte an: …“, „Sag dem Brain, …“ | Auftrag ans Brain (1.2) | ging nicht | **neu** (`hand_to_brain`), das Brain setzt es um |
| Nichts mehr offen | Gespräch hört weiter zu (Z2) | Assistent legte auf | **neu**: fragt, ob er etwas nachsehen soll |
| „Lösch …“, „Deploy …“ | Klasse C nie | abgelehnt | abgelehnt, auch als Auftrag |
| „Stopp“, „Vergiss das“, Dazwischenreden | 1.4 | ging | geht |

## Weitere Punkte des Konzepts

| Konzept | Stand |
|---|---|
| Antwort auch als Text auf dem Bildschirm (Z5) und in #brain | **neu** (PWA und App), mit dem gehörten Satz; ist gerade eine offene Frage da, steht die Antwort an ihrer Stelle, „Zurück zur Frage“ holt sie wieder |
| Sofort-Antwort „Moment, ich schaue nach.“ | Anweisung an die Stimme, nicht vom Server erzwungen |
| Voller Wortlaut je Gespräch, eingeklappt unter einer Kopfzeile (2.1) | **fehlt**: eigene Karte (Datenmodell und Ansicht) |
| Weg über den Mac, Rückfrage bei Mac-Ausfall (Z7, Szene 03) | zurückgestellt (Neuzuschnitt Lino 4.12. 15:20) |
| Einstellungen „Weg und Verbrauch“ (Szene 07) | zurückgestellt, ebenda |
| Variante A: Plakette oben mit Weg und Betrag | gebaut |

## Nicht im Konzept: Vorschläge (kein Bau ohne Linos Antwort)

| Vorschlag | Aufwand | Laufende Kosten |
|---|---|---|
| Build- und TestFlight-Stand abfragen (Konzept-Beispiel 1 ohne Mac): der Server holt den Stand von GitHub bzw. App Store Connect | ca. 1–2 Tage, braucht einen Zugangsschlüssel auf dem Server | keine zusätzlichen Gebühren, etwas OpenAI je Frage |
| Karte gleich im Gespräch anlegen („Ja, speichern“), statt über das Brain | ca. halber Tag | keine zusätzlichen |
| Fragen nach Inhalt durchsuchen (Beschreibungen, Kommentare: „Wo hatten wir über X gesprochen?“) | ca. 1 Tag | etwas mehr OpenAI je Frage (geschätzt unter 1 Cent) |
| Allgemeine Fragen außerhalb von Todolino (Wetter, Web) | ca. 1–2 Tage | Suchdienst und mehr OpenAI, geschätzt wenige Cent je Frage |

Aufwand und Kosten sind Schätzungen, nicht gemessen. Alles zählt auf deine Monatsgrenze.

## Grenzen

- Fragen mit Wörtern wie „Deploy“, „veröffentlicht“, „gelöscht“ lehnt die Klasse-C-Regel ab, auch wenn nur gefragt wird. Nicht geändert (Sicherheitsregel, gilt auch für Sprachnachrichten).
- Karten werden über Wörter aus Titel und Projektname gefunden, nicht über den Inhalt.
- Kubus-Projekte (lokal-only) gibt es für `look_up` nicht; Zahlen in der Lage zählen sie mit.
- Ob die echte Stimme die Werkzeuge zur richtigen Zeit ruft, zeigt erst Linos Test; automatisch geprüft ist die Server-Seite gegen den OpenAI-Nachbau.
- Der Server muss deployt sein, sonst ändert sich für App und PWA nichts.

## Nacharbeit nach dem Gerätetest (Karte 484EFAA9, 23.12.2026)

Gilt vor den Angaben oben, wo sie abweichen.

**Erkennung und Unterbrechen.** An OpenAI: `server_vad` mit `threshold` 0,7 (Standard 0,5), `silence_duration_ms` 800 (500), `noise_reduction` `far_field` (aus), `create_response` und `interrupt_response` aus. Der Server entscheidet: Die Stimme stoppt bei anhaltendem stimmhaftem Sprechen (ab 320 ms über etwa −30 dBFS mit Tonhöhe 60–400 Hz, `BargeInGate`) sofort, bei kurzen Wörtern („Stopp“) mit ihrem Transkript. Klicks, Tippen und Husten haben keine Tonhöhe und zählen nicht; das Lautsprecher-Echo wird an der Lautstärkekurve der gesendeten Antwort erkannt (leiser, bis 1,5 s später, Korrelation ab 0,9). Grenzen: nur mit künstlichen Proben gemessen; ein Husten mit deutlicher Stimme oder ein verhalltes, verzerrtes Echo kann weiterhin stoppen. Eine Antwort wird erst nach verständlichen Worten angefordert. War nach einer Unterbrechung nichts zu verstehen, spricht die Stimme ab der gehörten Stelle weiter. Fehlt das Transkript 5 s lang, antwortet sie trotzdem. `semantic_vad` wurde nicht gewählt: kein Schwellwert gegen Geräusche, und ohne Testschlüssel nicht vergleichbar.

**Ans Brain nur nach Ja.** `hand_to_brain` fragt nur („Soll ich dem Brain sagen: „…“?“); am Bildschirm stehen dazu „Ja, weitergeben“ und „Nein“. Gesendet wird erst mit `confirm_handover` nach einem Ja, das nach der Frage begann (wie `confirm_answer`). `undo_handover` schreibt „Per Telefon zurückgenommen, bitte nicht ausführen: …“ in #brain; die erste Nachricht bleibt stehen.

**Auskunft (`look_up`, `PhoneLookup`).** „Blockiert/hängt/wartet“ kommt aus Blockern, Abhängigkeiten, offenen Fragen und Reviews, nie aus Kartentiteln. Erledigte Karten nur auf ausdrückliche Frage. Projekte: Zweck, zuletzt Fertiges, Laufendes, Nächstes, was auf die Person wartet. Karten: Kurzbeschreibung; gefunden auch über die Beschreibung, sonst bekommt der Assistent offene Karten zur Auswahl nach Sinn. Kürzel, IDs, Kartencodes und Commit-Nummern werden vorher entfernt. Nur-lokal-Projekte bleiben ganz außen vor.

**Offen.** Die Wirkung der OpenAI-Einstellungen ist nicht am echten Dienst gemessen (kein Testschlüssel). Die iPhone-App verwirft ihren Ton bei Geräuschen ab 300 ms selbst, unabhängig vom Server, und spricht nach 1,5 s weiter.

