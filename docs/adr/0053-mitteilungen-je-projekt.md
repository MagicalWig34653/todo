# ADR 0053: Mitteilungen je Projekt

Status: angenommen (Karte A2D9D40E, Wunsch eines Teammitglieds über Lino 14.12.2026). Vertrag: `contracts/project-notify.yaml`.

## Entscheidung

- **Eine Wahl je Konto und Projekt** (Tabelle `project_notify_prefs`, eindeutig je Konto+Projekt): `all` (Alles), `mine` (Nur was mich betrifft), `muted` (Stumm), `custom` (Angepasst: je Art ein Schalter `reminders`, `agent_questions`, `agent_reviews`, `assignments`, `comments`, `mentions`, `project_chat`, dazu `agent_comments` für Kommentare von Agenten). Jede Person ändert nur ihre eigene.
- **Vererbung:** Ohne eigene Zeile gilt die des nächsten Elternprojekts, sonst die Konto-Einstellung (`push_prefs`) wie bisher. Unterprojekte lassen sich einzeln ändern; `DELETE` löscht die eigene Wahl.
- **Was die Wahl bedeutet:** `all` und `custom` gelten für die Projekt-Arten und überstimmen den Konto-Schalter der Art (wer „Alles“ wählt, bekommt auch Zuweisungen, die das Konto ausgeschaltet hat). `muted` schickt nichts aus diesem Projekt, auch keine @-Erwähnung und keine an die Person gerichtete Frage. `mine`: eigene Erinnerungen, Zuweisungen an mich, @-Erwähnungen und Fragen, Reviews und Pläne, die auf mich lauten (`Audience.only(ich)`); Fragen und Reviews ohne benannte Person (alle mit Recht), Kommentare und der Projekt-Chat entfallen. Nicht projektbezogene Arten (Tagesbericht, Bestätigungen, Assistent) bleiben Sache des Kontos; eine Rollenanfrage entfällt nur bei `muted`.
- **Zwei Prüfungen:** `PushTriggers` (Einreihen) und `PushDelivery` (Senden) rufen dieselbe Regel `NotifyPolicy.allows`; eine inzwischen stumm geschaltete Zeile wird als `skipped` verworfen. Ob ein Kommentar von einem Agenten stammt, entscheidet der Akteur des Ereignisses (`actorType != person`).
- **Chat-Schalter gehen darin auf:** `chat_prefs` entfällt (Migration `FoldChatPrefsIntoProjectNotify`: abweichende Zeilen werden `custom` mit den Konto-Werten, nichts ändert sich für niemanden). `GET/PUT /v1/projects/{id}/chat/prefs` und die drei Felder der Gesprächsliste bleiben als Sicht auf die Wahl, weil die Apple-App sie noch liest; die PWA benutzt sie nicht mehr.
- **Nur Mitteilung:** „Für dich“, Karten, Zähler und Badge bleiben vollständig.
- **E-Mail:** Es gibt keine Ereignis-Mails (nur Bestätigung und Wiederherstellung), dort ist nichts zu prüfen.

## Grenzen

- Eine Wahl an einem Elternprojekt, das die Person nicht mehr sehen darf, wirkt beim Versand weiter, wird in der Liste aber nicht als geerbt gezeigt.
- „Projekt ruhen lassen“ (3C50337B) und Deploy-Mitteilungen (70A95700, 6F74579B) gibt es auf `main` noch nicht; sie sollen später `NotifyPolicy` (Stumm) und einen neuen `NotifyKey` benutzen, keine zweite Einstellung.
- 7-Tage-Auswertung für das Teammitglied: nicht möglich (kein Zugriff auf das Live-System, der Outbox wird nach 3 Tagen geleert).

## Nachtrag 1 (Nachforderung der Abnahme f-f50f6e7e, 14.12.2026)

- **Alter Chat-Schalter hebt nichts auf (B3):** `PUT /v1/projects/{id}/chat/prefs` ändert bei **Stumm** und **Nur was mich betrifft** nichts (die App zeigt wieder den unveränderten Stand). Bei **Alles** und einem ausgeschalteten Schalter wird die Wahl **Angepasst** mit *allen* Arten an (Kommentare von Agenten eingeschlossen), nur die abgeschalteten aus. Ohne Wahl oder bei Angepasst verhält sich der Schalter wie vorher. Grund: Die App kennt die vier Wahlen nicht und darf eine bewusste Wahl nicht still durch „fast alles an“ ersetzen.
- **Migration friert Unterprojekte ein (B4):** Vorher galt der Chat-Schalter nur für das eine Projekt, Unterprojekte hatten den Standard (Projekt-Chat aus, Erwähnungen an). Damit eine angepasste Zeile am Elternprojekt nicht erstmals auf Unterprojekte durchschlägt, bekommt jedes Unterprojekt (alle Ebenen) ohne eigene Zeile bei der Migration eine eigene `custom`-Zeile mit den damaligen Konto-Werten und `project_chat = false`.
- **Gleichzeitiges Speichern (B1, B5):** Der Dialog reiht jede Änderung hintereinander ein (nichts geht beim Speichern verloren, Pfeiltasten eingeschlossen); die Anzeige folgt sofort der Eingabe und nach einem Fehler dem Stand des Servers. Die Liste in den Einstellungen lädt nach jeder Änderung neu, damit auch Unterprojekte stimmen (B2).
- **Eine Stelle (B6):** Die Wahl steht nur im Projektkopf (Chip), nicht mehr zusätzlich im Chat-Reiter.

## Nachtrag 2 (Abnahme f-f50f6e7e Runde 3, Befund N1, 14.12.2026)

Nach einem gescheiterten Speichern liest der Dialog den Serverstand neu (Nachtrag 1, B5) und gibt ihn jetzt genauso an die anderen Anzeigen weiter wie nach einem Erfolg: Chip im Projektkopf und Marke in der Liste folgen dem Server, auch wenn die Antwort verloren ging (die Änderung kann trotzdem gespeichert sein) oder der erste von zwei Tipps durchkam. Die Meldung „Gespeichert.“ erscheint dabei nicht. Gelingt auch das Lesen nicht, bleibt alles unverändert.


## Nachtrag 3 (Befund N2, 15.12.2026)

Jedes Lesen des Dialogs gilt für alle drei Anzeigen: Der Dialog liest beim Öffnen (auch die aufgeklappte Zeile in den Einstellungen) und gibt das Ergebnis an Knopf und Liste weiter. Kommt der Tab zurück (Fokus oder sichtbar), lesen Knopf, offener Dialog und Liste neu (`onTabReturn`), weil ein zweites Gerät die Wahl geändert haben kann; der übrige Live-Abgleich meldet diese Wahl nicht. Eine ältere Lese-Antwort überschreibt nie eine neuere Speicherung.
