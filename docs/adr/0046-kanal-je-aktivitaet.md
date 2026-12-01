# ADR 0046: Kanal je Aktivität und Karte (app, web, mcp)

Status: angenommen (01.12.2026, Karte D2C92F5A; Wunsch Lino 30.11.2026 22:10)

## Kontext

Karten und Aktivitäten, die ein Agent über MCP anlegt, buchen an mehreren Stellen die Person als Akteur (`actorType Person`,
`actorID` der Person), damit Rechte und Anzeige gleich bleiben. Dadurch ließ sich nicht erkennen, ob ein Mensch oder ein Agent
gehandelt hat. Der Wächter des Brains konnte deshalb nicht verlässlich auf neue Karten der Person reagieren.

## Entscheidung

- Jedes neue Aufgaben- und Projektereignis und jede neue Karte bekommt den **Kanal** des Schreibzugriffs: `web` (Sitzung als
  Cookie, die PWA), `app` (Sitzung als Bearer-Token, die nativen Apps), `mcp` (OAuth-Verbindung am MCP-Endpunkt). Bei `mcp`
  zusätzlich die Verbindung (`viaConnectionID`, wie in `list_connections`) und ihr Name als Momentaufnahme (`viaName`).
- Der Kanal kommt **neben** den Akteur, nie an seine Stelle. Akteure, Rechte, Benachrichtigungen und Webhook-Auslöser bleiben
  unverändert.
- Gesetzt wird er an **einer** Stelle: `ChannelStampMiddleware` beim Anlegen der Zeile, aus einer Markierung am Anfrage-Logger
  (gleicher Weg wie `WebhookAgentContext`, ADR 0035, weil jedes `req.db` und jede Transaktion ihn erbt). Kein Schreibpfad muss
  daran denken. In den Logger kommen nur das feste Wort und die Verbindungs-ID, nie der Name.
- Ausgeliefert in `list_activity`, `GET /v1/activity`, `GET /v1/tasks/{id}/activity` (`via…`), in jedem Aufgabenobjekt
  (`createdVia…`) und im ausgehenden Webhook (`via`: Menge aus `app`, `web`; `mcp` löst weiterhin nichts aus).
- Altdaten, Hintergrundjobs und der Runner haben **keinen** Kanal (Spalten leer, Feld fehlt). Es gibt keine Nacherfassung:
  aus alten Zeilen ließe er sich nur raten. Empfänger lesen „fehlt“ als „unbekannt“, nicht als „Person“.
- Der Verbindungsname ist für alle sichtbar, die die Karte lesen dürfen, wie heute schon der Agentenname an Kommentaren und
  Fortschritt.
- PWA: kleines Agenten-Symbol bei `mcp` an der Karte (Liste, Board, Planung, Kartenfenster, Überblick) und am
  Aktivitätseintrag. Damit der Überblick es zeigen kann, trägt auch die Karte der Kommandozentrale `createdVia` und
  `createdViaName` (`command-center.yaml` 1.13.0).
  Die Swift-Oberfläche ist nicht Teil dieses Schritts.

## Verworfen

- Akteur auf `Integration` umbuchen: änderte Anzeige, Benachrichtigungen und Rechtepfade (zum Beispiel „eigene“ Ereignisse).
- Kanal in jedem Aufruf von `appendActivity` durchreichen: viele Aufrufstellen, neue Pfade vergäßen ihn.
- `User-Agent` auswerten: vom Client frei wählbar. Cookie gegen Bearer ist die Unterscheidung, die der Server ohnehin prüft.
  Wer eine Personen-Sitzung als Bearer schickt (Skript), erscheint als `app`; das ist kein Sicherheitsmerkmal.

## Folgen

- Migrationen `AddActivityChannel`, `AddProjectActivityChannel` (additive, leere Spalten); vor `serve` `App migrate --yes`.
- MCP-Schreibzugriffe lesen je neuer Zeile zusätzlich die Verbindung (ein bis zwei Abfragen über den Primärschlüssel).
