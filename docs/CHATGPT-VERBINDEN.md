# ChatGPT mit Todolino verbinden

Stand 05.12.2026, Karte D59716DA.

## Was du brauchst

- Ein ChatGPT-Konto mit Entwicklermodus (Einstellungen › Apps & Connectors › Erweitert › Entwicklermodus).
- Die Adresse deines Todolino-Servers, z. B. `https://todo.example`.

## Verbinden

1. In ChatGPT: Einstellungen › Apps & Connectors › **Erstellen** (bzw. „Connector hinzufügen“).
2. MCP-Server-URL: `https://<dein-server>/mcp` (genau mit `/mcp`, ohne Schrägstrich am Ende).
3. Authentifizierung: **OAuth**. Client-ID und Secret leer lassen; ChatGPT registriert sich selbst.
4. „Erstellen“ → ChatGPT öffnet Todolino. Anmelden (Passkey), dann auf der Freigabeseite die Projekte wählen, wie bei jeder anderen Verbindung.
5. „Erlauben“ → ChatGPT meldet den Connector als verbunden und listet die Werkzeuge.

Die Verbindung steht danach unter Einstellungen › Agenten-Zugriff › Verbundene Apps. Dort lassen sich Projekte ändern oder die Verbindung widerrufen.

## Für Dot und Sprache: die schlanke Adresse

Statt `…/mcp` die Server-URL **`…/mcp/dot`** eintragen. Dann sieht ChatGPT nur sechs Werkzeuge: Offenes vorlesen, Stand einer Karte, Frage beantworten, Review entscheiden, Karte anlegen, nach Ja speichern. Löschen, Deployen und Freigaben gibt es dort nicht. Was Dot aufgerufen hat: `GET /oauth/grants/{id}/calls` (angemeldet in Todolino).

## Was der Server erwartet (für Fehlersuche)

| Schritt | Anfrage von ChatGPT | Antwort |
|---|---|---|
| Erkennung | `POST /mcp` ohne Token (mit oder ohne `Origin`); alternativ direkt `GET /.well-known/…` | `401` mit `WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp"` |
| Metadaten | `GET /.well-known/oauth-protected-resource/mcp`, `GET /.well-known/oauth-authorization-server` | `resource` = `<issuer>/mcp`, PKCE `S256`, `iss`-Parameter unterstützt |
| Registrierung | `POST /oauth/register`, Redirect `https://chatgpt.com/connector_platform_oauth_redirect` | `201` mit `client_id` (öffentlicher Client, kein Secret) |
| Freigabe | `GET /oauth/authorize?…&resource=<issuer>/mcp` | Freigabeseite; Rücksprung mit `code`, `state`, `iss` |
| Token | `POST /oauth/token` (Formular), `client_id` im Formular oder per HTTP-Basic | `access_token` (15 min) und `refresh_token` |
| MCP | `initialize`, `notifications/initialized`, `tools/list` mit `Origin: https://chatgpt.com` | `200` / `202` |

Erlaubte fremde `Origin`-Werte am MCP-Endpunkt: `https://chatgpt.com` und `https://chat.openai.com` (`MCPController.clientOrigins`). Andere Browser-Origins bleiben abgelehnt (`403`, Schutz gegen DNS-Rebinding).

OpenAI dokumentiert nicht, ob ChatGPT ein `Origin` mitschickt. Hinweise: formal-logos PR #2045 (gehostete Clients senden `Origin`, `403` ohne Freigabe), MoonTerminal Issue #1433 (ChatGPTs Server-Aufrufe ohne `Origin`). Der Server akzeptiert beides.

Fehlersuche, wenn ChatGPT „konnte nicht verbunden werden“ meldet: im Server-Log nach `403` an `/mcp` oder `invalid_client` an `/oauth/token` suchen; unter Verbundene Apps zeigt „zuletzt genutzt“, ob überhaupt ein MCP-Aufruf ankam.

Prüfung: `swift test --filter ChatGPTConnectorTests` spielt den ganzen Ablauf mit diesen Anfragen nach.
