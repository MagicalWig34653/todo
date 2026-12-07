# Telefon: freies Gespräch, Ist/Soll gegen Konzept 046BF783 (Variante A)

Stand 07.12.2026, Karte 691C652C. Anlass (Lino 7.12. 18:35): „arbeitet aber nur die Fragen ab“.
Konzept: Apple-Repo `docs/telefon-t2/KONZEPT.md`. „Variante A“ ist dort nur die Anzeige von Weg und Verbrauch (3.11); das freie Gespräch steht in Vorgaben, 1.2, 1.6 und 2.

## Was man sagen und fragen kann

| Du sagst | Konzept | Bis 7.12. | Jetzt |
|---|---|---|---|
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
| Antwort auch als Text auf dem Bildschirm (Z5) und in #brain | **neu** für freie Fragen (PWA und App) |
| Sofort-Antwort „Moment, ich schaue nach.“ | Anweisung an die Stimme, nicht vom Server erzwungen |
| Voller Wortlaut je Gespräch, eingeklappt unter einer Kopfzeile (2.1) | **fehlt**: eigene Karte (Datenmodell und Ansicht) |
| Weg über den Mac, Rückfrage bei Mac-Ausfall (Z7, Szene 03) | zurückgestellt (Neuzuschnitt Lino 4.12. 15:20) |
| Einstellungen „Weg und Verbrauch“ (Szene 07) | zurückgestellt, ebenda |
| Variante A: Plakette oben mit Weg und Betrag | gebaut |

## Nicht im Konzept: Vorschläge (kein Bau ohne Linos Antwort)

| Vorschlag | Aufwand | Laufende Kosten |
|---|---|---|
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
