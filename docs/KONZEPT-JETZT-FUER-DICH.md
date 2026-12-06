# Konzept: „Jetzt“ und „Für dich“ zusammenführen (Karte 3C50337B)

Stand 06.12.2026. Bilder der echten PWA: `docs/screenshots/jetzt-fuer-dich/` (`ist-*` heute, `soll-*` nach dem Bau).

## Messung Bestand (Chromium, kalt, Median aus 3 Läufen, Seed wie `nowSeed.ts`: 10 Projekte, 9 wartend, 7 laufend)

Rohdaten: `docs/screenshots/jetzt-fuer-dich/messung-vorher.json`, Messung: `web/e2e/perf-jetzt-fuer-dich.spec.ts`.
Mobil = 390 px, 1,6 MB/s, 150 ms Latenz, CPU 4× langsamer.

| Seite | Gerät | nutzbar nach | LCP | API-Requests | API-Daten | alle Requests |
|---|---|---|---|---|---|---|
| Jetzt `/now` | Desktop | 216 ms | 184 ms | 14 | 45,1 KB | 62 |
| Für dich `/for-you` | Desktop | 213 ms | 156 ms | 27 | 60,6 KB | 73 |
| Jetzt | Mobil | 3458 ms | 3448 ms | 14 | 45,1 KB | 62 |
| Für dich | Mobil | 3463 ms | 3300 ms | 27 | 60,6 KB | 73 |

Wer beide Seiten nacheinander öffnet, lädt also 41 API-Requests und 106 KB (Desktop und Mobil gleich).

## Doppelungen

1. „Wartet auf dich“ (Jetzt) und „Braucht dich“ (Für dich) zeigen dieselben 9 Fragen/Reviews; Jetzt lädt sie über `/v1/overview/now` (25 KB), Für dich über Feed, `/v1/questions` und `/v1/reviews`.
2. Für dich ruft `/v1/overview/now?compact=true` nur für den Link „Jetzt · 7 laufen · 9 warten“; Jetzt ruft dasselbe als Vollantwort.
3. Beide Seiten laden dieselben 11 Rahmen-Requests (Projekte, Aufgaben, Einstellungen, Teams, Labels, Filter, Befehlszentrale …); jeder Seitenwechsel ist ein Neuaufbau der Daten, die schon da sind.
4. Für dich lädt 7 × `/projects/{id}/assignees` (je Projekt mit Frage/Review), `/settings/brain-mandate` und `/channels/brain/messages` schon beim Öffnen, obwohl sie nur nach einem Klick gebraucht werden.
5. Die Projektzeilen in Jetzt (Anteil von `/v1/overview/now`) sind der größte Teil der 25 KB, stehen aber zugeklappt.

Hauptkosten mobil: Skripte und Rahmen-Requests (~3,4 s bis nutzbar auf beiden Seiten, weil jede Antwort 150 ms Latenz kostet). Weniger Requests und kleinere Antworten sind darum der Hebel.

## Soll

**Eine Seite: „Für dich“ (`/for-you`).** `/now` leitet dorthin um (Adresse wird ersetzt, Lesezeichen und App-Links gehen weiter).

Aufbau von oben nach unten:
1. Vier Kacheln (Wartet auf dich · Läuft gerade · Zuletzt fertig · Ohne Lebenszeichen). „Wartet auf dich“ springt zu „Braucht dich“.
2. „Braucht dich“ (unverändert, mit Antworten/Entscheiden). Die Warteliste aus Jetzt entfällt, sie war dieselbe Liste.
3. „Läuft gerade“ (Karten und Sitzungen aus Jetzt), „Zuletzt fertig“, „Ohne Lebenszeichen“ (zu).
4. Aktivität (Feed, unverändert).
5. „Projekte im Überblick“ (zu): Projektzeilen mit Builds und Ereignissen. Erst beim Aufklappen wird die Vollantwort `/v1/overview/now` geladen.

Laden: ein kompakter Aufruf `overview/now?compact=true&limit=10` statt Kompakt + Voll (spart ~25 KB und den größten Einzelrequest); Verantwortliche je Projekt erst beim Öffnen einer Rückfrage; Brain-Mandat und Brain-Nachrichten erst, wenn der Brain-Bereich gebraucht wird.

Navigation: Der Link „Jetzt“ auf Für dich entfällt (steht ja alles auf der Seite). Bereich in der Seitenleiste bleibt „Für dich“.

Zielwerte: Für dich unter 17 API-Requests und unter 45 KB API-Daten (heute 27 / 60,6 KB), keine zweite Seite zum Laden.

Nicht geändert: Server und Verträge (`GET /v1/overview/now` bleibt wie es ist, ADR 0034), Rahmen-Requests der App-Hülle.

## Entscheidungen

- E1: Eine Seite, „Für dich“ gewinnt (Navigation, Zähler und Brain-Bereich hängen schon daran); „Jetzt“ wird Abschnitt, nicht eigene Seite.
- E2: Warteliste aus Jetzt entfällt (Duplikat von „Braucht dich“).
- E3: Projektzeilen bleiben, aber zugeklappt und lazy.
- E4: Altadresse `/now` bleibt als Umleitung, kein eigener Inhalt.
