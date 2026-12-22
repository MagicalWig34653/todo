# Dot (OpenAI) an Todolino anbinden: Anforderungen und Lücken

Stand 06.12.2026, Karte 579F59D9. Nur öffentliche Dokumentation gelesen (per Abruf der Seiten am 06.12.), keine Konten, keine Zugangsdaten.
Kennzeichnung: **[belegt]** = steht wörtlich oder sinngemäß auf der genannten Seite; **[vermutet]** = Schluss daraus oder Sekundärquelle.

## 1. Was Dots sind und wie sie an Werkzeuge kommen

- **[belegt]** Ein Dot ist ein proaktiver Assistent in ChatGPT mit eigenem Cloud-Rechner, arbeitet zwischen Gesprächen weiter, erreichbar über ChatGPT (Desktop; nicht Mobile-Web), Slack und Teams, auch per Sprachanruf. https://openai.com/index/introducing-dots , https://help.openai.com/en/articles/20001530
- **[belegt]** Ein Dot nutzt die Plugins, die in ChatGPT, ChatGPT Work oder Codex schon eingerichtet sind. Neue Plugins werden im Tab „Plugins“ von ChatGPT verbunden. Es gibt keinen eigenen Dot-Anschluss. https://help.openai.com/en/articles/20001529
- **[belegt]** Im Hintergrund (ohne dass der Nutzer im Gespräch ist) nutzt ein Dot nur Werkzeuge, die auf **schreibgeschützt** beschränkt sind: kein Nachrichtenversand, keine Änderung von App-Inhalten. https://openai.com/index/introducing-dots
- **[belegt]** Aktionen mit Wirkung folgen eingebauten Regeln (Freigabe je Mal, vorab freigeben, ohne Rückfrage); Nutzer können „Custom Rules“ setzen. Heikle Aktionen (Passwort, Geld) macht der Nutzer selbst. https://help.openai.com/en/articles/20001529
- **[belegt]** Verfügbarkeit: Business Standard/Premium, Enterprise/Edu/Healthcare (Admin-Vorschau bis 18.11.2026, seit 18.11. standardmäßig an, Admin kann abwählen). Nicht bei UAE-Datenresidenz. https://help.openai.com/en/articles/20001530
- **[vermutet]** Eigene (selbst gebaute) MCP-Server stehen Dots wie jedes andere Plugin zur Verfügung, sobald sie als Plugin in ChatGPT angelegt und installiert sind. Die Dot-Seiten sagen das nicht ausdrücklich; sie sagen nur „Plugins, die du schon eingerichtet hast“. Erst der echte Durchlauf (Karte AAA3A830) belegt es.
- **[nicht dokumentiert]** Wie ein Sprachanruf mit Dots Werkzeuge aufruft (Latenzgrenze, Zahl der Werkzeuge, Antwortgröße): Auf den gelesenen Seiten steht dazu nichts. Annahme für den Entwurf: kurze Werkzeuge, kleine Antworten.

## 2. Anforderungen an einen eigenen MCP-Server

Quelle, wenn nichts anderes steht: https://developers.openai.com/plugins/build/auth.md (Abschnitte „Authentication“), https://developers.openai.com/plugins/build/mcp-server.md , https://developers.openai.com/api/docs/guides/developer-mode

| # | Anforderung | Status |
|---|---|---|
| A1 | Transport: Streamable HTTP (typisch `/mcp`); der Entwicklermodus nennt „SSE and streaming HTTP“. Stabile URL, öffentlich erreichbar per HTTPS. Ein Secure MCP Tunnel reicht für den privaten Test, aber nicht für die Veröffentlichung. | belegt |
| A2 | Anlegen: ChatGPT → Plugins → „Add custom MCP server“ (Entwicklermodus), Name, Server-URL, Authentifizierung „OAuth“ / „Keine“ / „OAuth oder keine“, Risikohinweis bestätigen, „Create as a plugin“, danach installieren. In Workspaces gelten Admin-Rechte und Lockdown. | belegt |
| A3 | OAuth 2.1 nach MCP-Autorisierungsspezifikation (2025-11-25): Protected-Resource-Metadaten (RFC 9728) unter `/.well-known/oauth-protected-resource` **oder** per `WWW-Authenticate: Bearer resource_metadata="…"` bei `401`. | belegt |
| A4 | Authorization-Server-Metadaten unter `/.well-known/oauth-authorization-server` oder `/.well-known/openid-configuration`. | belegt |
| A5 | `code_challenge_methods_supported` muss `S256` enthalten, sonst „unsupported“. PKCE mit S256 beim Code-Austausch. | belegt |
| A6 | Client-Registrierung: ChatGPT nutzt CIMD (Client-ID-Metadata-Document, URL als `client_id`) bevorzugt, wenn `client_id_metadata_document_supported: true`; DCR über `registration_endpoint` (einmal je Verbindung, `client_id` wird wiederverwendet); oder vorgegebene statische Zugangsdaten. Der Plugin-Ersteller wählt. | belegt |
| A7 | `token_endpoint_auth_methods_supported`: CIMD kennt `none` und `private_key_jwt`; sonst `none`, `client_secret_post`, `client_secret_basic`. | belegt |
| A8 | `resource`-Parameter wird bei Autorisierung und Token-Anfrage mitgeschickt (genau der Wert `resource` aus den Resource-Metadaten) und muss ins Token (Audience) übernommen werden. | belegt |
| A9 | RFC 9207: `authorization_response_iss_parameter_supported: true` und `iss` in jeder Antwort (auch Fehler), exakt wie `issuer`; dann stabile Redirect-URI `https://chatgpt.com/connector_platform_oauth_redirect`, sonst `https://chatgpt.com/connector/oauth/{callback_id}`. | belegt |
| A10 | Token-Prüfung je Anfrage am MCP-Server (Aussteller, Audience, Ablauf, Scopes); bei Fehler `401` + `WWW-Authenticate` mit Verweis auf die Metadaten. | belegt |
| A11 | Keine Maschine-zu-Maschine-Grants (client_credentials, Service-Accounts), keine eigenen API-Keys, keine eigenen mTLS-Zertifikate von ChatGPT. Der Nutzer meldet sich an. | belegt |
| A12 | Optional: ChatGPT sendet ein OpenAI-mTLS-Zertifikat (SAN `mtls.prod.connectors.openai.com`) und hat veröffentlichte IP-Bereiche. | belegt (optional) |
| A13 | Wenn `openid`/`email` in `scopes_supported` stehen, fordert ChatGPT sie standardmäßig an; jeder beworbene Scope muss für den Client freigeschaltet sein. Für Enterprise-Domänenbeschränkung: OIDC-Metadaten, UserInfo mit `email` und `email_verified`. | belegt |
| A14 | Tool-Annotationen nach tatsächlichem Verhalten: `readOnlyHint` (nur wenn nichts ändert), `destructiveHint`, `openWorldHint`. Der Entwicklermodus erkennt Nur-Lesen über `readOnlyHint`; Annotationen steuern Bestätigungen. Sie ersetzen keine Rechteprüfung. | belegt |
| A15 | Je Werkzeug eine Beschreibung, wann es zu benutzen ist; `title`; `outputSchema` bei strukturierten Daten; Ergebnis in `structuredContent` plus Text. Server-`instructions`: Wichtigstes in die ersten 512 Zeichen. Je Aktion ein fokussiertes Werkzeug. | belegt |
| A16 | Pro Werkzeug `securitySchemes` (`noauth` / `oauth2` mit Scopes) und bei Auth-Fehlern `_meta["mcp/www_authenticate"]`; „gemischte“ Authentifizierung: `initialize` und `tools/list` ohne Anmeldung. | belegt |
| A17 | Optional Mehrkonto-Unterstützung: schreibgeschütztes Profilwerkzeug mit `_meta["openai/profile"]: true`, `outputSchema` (`id` Pflicht, stabil), Antwort in `structuredContent` und als JSON-Text. | belegt |
| A18 | Werkzeugliste im Entwicklermodus lässt sich pro Werkzeug ein-/ausschalten und per „Refresh“ neu laden (Beschreibungen, Instruktionen). Namen und Schemas rückwärtskompatibel halten. | belegt |
| A19 | Grenzen für Zahl der Werkzeuge, Antwortgröße, Laufzeit je Aufruf: auf den gelesenen Seiten **nicht genannt**. Nur „Zeitlimits und Ratenbegrenzung für teure Werkzeuge“ setzen. | nicht dokumentiert |
| A20 | Hinweis aus der Praxis: Ob ChatGPT beim MCP-Aufruf ein `Origin` mitsendet, ist nicht dokumentiert (siehe docs/CHATGPT-VERBINDEN.md). | vermutet |

## 3. Abgleich mit der bestehenden Todolino-Schnittstelle

Geprüft im Code (Stand `origin/main` fb1239a2): `Sources/TodoKit/MCP/MCPController.swift`, `Sources/TodoKit/OAuth/OAuthController.swift`, `docs/CHATGPT-VERBINDEN.md`, ADR 0007, `docs/entscheidungen.md` (ChatGPT als MCP-Client, 05.12.).

### Schon vorhanden (nichts neu bauen)

- Streamable HTTP unter `/mcp`, `401` mit `WWW-Authenticate: Bearer resource_metadata=…` (A1, A3, A10).
- Metadaten des Servers unter `/.well-known/oauth-authorization-server`, Resource-Metadaten unter `/.well-known/oauth-protected-resource/mcp`; `S256`, DCR (`/oauth/register`, öffentliche Clients), `iss`-Parameter, `resource` wird geprüft (A4, A5, A6-DCR, A8, A9).
- Anmeldung per Passkey, Freigabeseite mit Projektauswahl, Refresh-Token, Widerruf (A11 erfüllt: echter Nutzer-Login).
- Origin-Zulassung für `chatgpt.com` / `chat.openai.com`; Basic-Auth für `client_id` am Token-Endpunkt (A20).
- 174 Werkzeuge mit Scopes, Beschreibung je Feld (per Test erzwungen), Server-`instructions`.

### Lücken: fehlt

| ID | Lücke | Beleg | Wirkung für Dot | Karte |
|---|---|---|---|---|
| L1 | **Keine Tool-Annotationen** (`readOnlyHint`, `destructiveHint`, `openWorldHint`) in `tools/list`. | A14, MCPController.swift:122 | Dots im Hintergrund dürfen nur Nur-Lesen-Werkzeuge; ohne Hinweis gilt jedes Werkzeug als schreibend, ChatGPT fragt bei jedem nach oder sperrt. **Größte Lücke.** | 51779C08 (Bau begonnen) |
| L2 | Kein `title` je Werkzeug. | A15 | Schlechtere Anzeige/Auswahl. | 51779C08 |
| L3 | (Korrigiert: vorhanden.) Resource-Metadaten gibt es auch unter `/.well-known/oauth-protected-resource` (OAuthController.swift:13); die erste Fassung dieser Liste nannte das fälschlich als Lücke. Test dazu: `testProtectedResourceMetadataAlsoAtRootWellKnownPath`. | A3 | keine | erledigt |
| L4 | Kein Profilwerkzeug mit `_meta["openai/profile"]`, kein `outputSchema`/`structuredContent`. | A15, A17 | Mehrkonto-Anzeige, Duplikaterkennung; optional. | neue Karte „Dot: Profilwerkzeug und strukturierte Antworten“ |
| L5 | Kein `securitySchemes` je Werkzeug, kein `_meta["mcp/www_authenticate"]`. | A16 | Nur nötig für gemischte Authentifizierung; mit „OAuth“ allein verzichtbar. | neue Karte „Dot: securitySchemes (nur falls nötig)“ |
| L6 | CIMD nicht unterstützt (`client_id_metadata_document_supported: false`). | A6 | DCR reicht (belegt als unterstützt); CIMD wäre nur Komfort. | neue Karte, niedrig |
| L7 | Keine OIDC-Metadaten, kein `openid`/`email`-Scope, kein UserInfo. | A13 | Nur für Enterprise-Domänenbeschränkung; vorerst nicht nötig. | neue Karte, niedrig |
| L8 | 174 Werkzeuge in einer Liste. Grenze nicht dokumentiert (A19), aber Auswahlqualität des Modells sinkt; Sprache braucht eine schlanke Teilmenge. | A15, A19 | Sprachanruf und Dot-Hintergrund brauchen wenige, nur lesende Werkzeuge. | 29C9D538 |
| L9 | Rechte „pro Nutzer“ für Sprache: Scopes gelten je Verbindung (Freigabeseite); eine Sprach-/Dot-Verbindung ohne Schreibrechte ist heute nur über die Scope-Wahl beim Verbinden möglich. | docs/entscheidungen.md (Telefon), A14 | Muss mit Telefonie einmal gebaut werden. | 29C9D538 |
| L10 | Keine Antwortgrößen-/Laufzeitgrenzen je Werkzeug dokumentiert oder geprüft. | A19 | Vermutet unkritisch; messen im Durchlauf. | AAA3A830 |

| L11 | DCR lehnt jede `token_endpoint_auth_method` außer `none` ab (`OAuthController.swift`, `invalid_client_metadata`); Metadaten nennen nur `none`. Was ChatGPT beim DCR tatsächlich sendet, ist nicht dokumentiert (die Doku nennt für andere Clients `client_secret_post`/`client_secret_basic`). | A6, A7; **vermutet** | Wenn ChatGPT `client_secret_basic` anfordert, scheitert die Registrierung. Der Test vom 05.12. spielt `none` nach. Im Durchlauf prüfen; Rückweg: unbekannte Methode auf `none` abbilden statt ablehnen. | AAA3A830 / neue Karte „Dot: DCR toleranter“ |

### Abgleich mit den Kartenkommentaren (Brain-Auftrag 17:45)

Die Kartenkommentare an 579F59D9, 51779C08, 29C9D538 und AAA3A830 konnte ich nicht lesen (Todolino-Anmeldung in dieser Session fehlt). Stattdessen gegen die vom Brain genannten Themen geprüft:

| Thema | Abschnitt | Stand im Code |
|---|---|---|
| CIMD / DCR | A6, A7, L6, L11 | DCR ja (nur `none`), CIMD nein |
| Metadaten-Endpunkte | A3, A4, L3 | alle drei Well-known-Pfade vorhanden, `resource` = `<issuer>/mcp` |
| PKCE S256 | A5 | in den Metadaten, beim Autorisieren erzwungen |
| Tool-Annotationen readOnly/destructive/openWorld | A14, L1 | gebaut (Karte 51779C08), per Test belegt |
| Streamable HTTP | A1 | `POST /mcp`, `GET` liefert `405` (erlaubt) |

Weicht ein Kartenkommentar davon ab, gilt der Kommentar nachzutragen; dann diese Datei anpassen.

### Lücken: falsch

Nichts gefunden, was der OpenAI-Dokumentation widerspricht. Die frühere Annahme „ChatGPT braucht Basic-Auth/Origin“ (Entscheidung 05.12.) bleibt als Vorsicht stehen; sie ist nicht belegt (A20).

### Sprachprofil `/mcp/dot` (gebaut 07.12., Karte 29C9D538; schließt L8 und L9)

Als Server-URL in ChatGPT **`https://<deine Adresse>/mcp/dot`** eintragen (OAuth). Die Freigabeseite fragt nach den Projekten.

| Werkzeug | Wirkung |
|---|---|
| `was_ist_offen` | nur lesen: höchstens fünf offene Fragen und Reviews |
| `karte_stand` | nur lesen: Stand einer Karte |
| `frage_beantworten`, `review_entscheiden`, `karte_anlegen` | Vorschlag und Rückfrage, speichert nichts |
| `ja_speichern` | speichert nach ausdrücklichem Ja, Vermerk „per Dot“ |

Dot im Hintergrund nutzt nur die zwei lesenden Werkzeuge. Belege: `DotProfileTests`, `scripts/dot-e2e.sh` (offizieller MCP-Client). Entscheidungen: `docs/ENTSCHEIDUNGEN.md` 07.12.

## 4. Was Lino bereitstellen muss (nicht von mir machbar)

1. **Öffentliche HTTPS-Adresse** des Todolino-Servers (Erreichbarkeit aus dem Internet, gültiges Zertifikat). Ohne sie kann ChatGPT `/mcp` nicht erreichen. (Kein DNS-/Tunnel-Eingriff durch mich.)
2. **Dots-Zugang**: ChatGPT Business/Enterprise-Sitz oder Pro mit Dots, Desktop-App (Dots laufen nicht im Mobile-Web).
3. **Entwicklermodus** und das Recht, im Workspace eigene MCP-Server anzulegen; in Workspaces ggf. Admin-Freigabe (Lockdown).
4. Einmalig am Rechner: Plugin „Add custom MCP server“ anlegen, OAuth wählen, installieren (Schritte in docs/CHATGPT-VERBINDEN.md).

## 5. Quellenverzeichnis

- https://openai.com/index/introducing-dots
- https://help.openai.com/en/articles/20001530 (Dots: Einstieg, Verfügbarkeit)
- https://help.openai.com/en/articles/20001529 (Dots: Datenschutz, Sicherheit, Freigaben)
- https://developers.openai.com/plugins/build/auth.md
- https://developers.openai.com/plugins/build/mcp-server.md
- https://developers.openai.com/api/docs/guides/developer-mode
- https://developers.openai.com/plugins/reference.md (Annotationen, Tool-Metadaten)
