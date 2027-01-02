# Einstellungen: Zuordnung alt → neu (UX-Umbau Schritt 6)

Karte `CA6A7FE4`, Konzept [design/ux-konzept/konzept.md](../design/ux-konzept/konzept.md) §4. Das Konzept zählte 28 Seiten;
bis 05.12.2026 waren es 36 (neu seither u. a. GitHub, Webhook, Zielschutz, Claude-API). Daraus werden 10 Seiten. Jede alte
Seite ist ein **Abschnitt** einer neuen Seite. Quelle im Code: `web/src/lib/settingsNav.ts`.

Alte Adressen (`/settings/<alt>`, `/konto/…`, `/help/…`, `/teams`, `/agents`, deutsche Namen) werden per `replaceState` auf
`/settings/<seite>#<abschnitt>` umgeschrieben und springen zum Abschnitt. Ist die alte Adresse schon der Name der neuen
Seite (`appearance`, `teams`, `admin-accounts`, `admin-server`), bleibt sie ohne Anker.

| Neue Seite (Adresse) | Alte Seite (Abschnitt) | Alte Adresse | Neue Adresse |
|---|---|---|---|
| **Konto** (`/settings/account`) | Profil | `/settings/profile` | `/settings/account#profile` |
| | Sitzungen | `/settings/sessions` | `/settings/account#sessions` |
| | Daten & Datenschutz | `/settings/data` | `/settings/account#data` |
| | Abmelden (Knopf im Abschnitt Sitzungen) | unten in der Einstellungsliste | `/settings/account#sessions` |
| **Anmeldung** (`/settings/sign-in`) | Passkeys | `/settings/passkeys` | `/settings/sign-in#passkeys` |
| | Passwort (ändern, mit altem Passwort; 31.12.2026, Karte ECA2D9C1) | | `/settings/sign-in#password` |
| | Wiederherstellung | `/settings/recovery` | `/settings/sign-in#recovery` |
| **Darstellung & Mitteilungen** (`/settings/appearance`) | Darstellung | `/settings/appearance` | `/settings/appearance` |
| | Benachrichtigungen | `/settings/notifications` | `/settings/appearance#notifications` |
| | E-Mail | `/settings/email` | `/settings/appearance#email` |
| **Teams & Freigaben** (`/settings/teams`) | Teams | `/settings/teams`, `/teams` | `/settings/teams` |
| | Berechtigungen & Zugriff | `/settings/permissions` | `/settings/teams#permissions` |
| **Agenten-Zugriff** (`/settings/agent-access`) | Verbundene Apps (heute „Verbindungen & Vollmacht“) | `/settings/connections` | `/settings/agent-access#connections` |
| | Claude Code (MCP) | `/settings/mcp`, `/help/claude-code` | `/settings/agent-access#mcp` |
| | Brain-Vollmacht (im Abschnitt „Verbindungen & Vollmacht“) | `/settings/brain-mandate` | `/settings/agent-access#connections` |
| | Projektgruppen | `/settings/project-groups` | `/settings/agent-access#project-groups` |
| | Webhook | `/settings/webhook` | `/settings/agent-access#webhook` |
| | GitHub | `/settings/github` | `/settings/agent-access#github` |
| | Agenten & Runner | `/settings/agents`, `/settings/runner`, `/agents` | `/settings/agent-access#agents` |
| **Hilfe** (`/settings/help`) | Erste Schritte | `/settings/getting-started`, `/help` | `/settings/help#getting-started` |
| | Tastaturkürzel | `/settings/shortcuts` | `/settings/help#shortcuts` |
| | Über Todolino | `/settings/about` | `/settings/help#about` |
| | Agentenhandbuch (zuletzt, weil lang) | `/settings/agent-manual` | `/settings/help#agent-manual` |
| **Verwaltung › Konten** (`/settings/admin-accounts`) | Konten | `/settings/admin-accounts` | `/settings/admin-accounts` |
| | Einladungen | `/settings/admin-invitations` | `/settings/admin-accounts#admin-invitations` |
| **Verwaltung › Server** (`/settings/admin-server`) | Server | `/settings/admin-server` | `/settings/admin-server` |
| | System | `/settings/admin-system` | `/settings/admin-server#admin-system` |
| | Instanz | `/settings/admin-instance` | `/settings/admin-server#admin-instance` |
| | Apple | `/settings/admin-apple` | `/settings/admin-server#admin-apple` |
| | Claude-API | `/settings/admin-claude-api` | `/settings/admin-server#admin-claude-api` |
| **Verwaltung › Zustellung** (`/settings/admin-delivery`) | E-Mail-Server | `/settings/admin-mail` | `/settings/admin-delivery#admin-mail` |
| | Push | `/settings/admin-push` | `/settings/admin-delivery#admin-push` |
| **Verwaltung › Regeln** (`/settings/admin-rules`) | Anmeldung | `/settings/admin-sign-in` | `/settings/admin-rules#admin-sign-in` |
| | Zielschutz | `/settings/admin-security` | `/settings/admin-rules#admin-security` |
| | Limits | `/settings/admin-limits` | `/settings/admin-rules#admin-limits` |
| | Live-Aktualisierung | `/settings/admin-live` | `/settings/admin-rules#admin-live` |
| | Aufräumen | `/settings/admin-cleanup` | `/settings/admin-rules#admin-cleanup` |
| | Speicher | `/settings/admin-storage` | `/settings/admin-rules#admin-storage` |

## Im Konzept nicht genannt, hier zugeordnet

- GitHub → Agenten-Zugriff (stand schon bei „Verbundene Apps & Agenten“).
- Zielschutz → Verwaltung › Regeln. Claude-API → Verwaltung › Server (externer Dienst des Servers samt Verbrauch).
- Hilfe hat heute vier Seiten; die fünfte des Konzepts („Claude Code“) ist der Abschnitt „Claude Code (MCP)“.

## „Agenten-Zugriff“ ist verbindungszentriert

Der erste Abschnitt „Verbindungen & Vollmacht“ hat eine Zeile je Verbindung (Konzept §4): Rechte, Projekte und Gruppen,
„Zugriff ändern“, Schalter **Vollmacht**, bei aktiver Vollmacht ihr Umfang mit „Vollmacht-Umfang ändern“; Daten und
Zustimmungstext klappen unter „Details“ auf. Der Schalter öffnet das Formular in der Zeile. Erteilen, Verkleinern und
Entziehen behalten Zustimmungstext, Vorher/Nachher-Vergleich und Rückfrage. Das Protokoll steht darunter.
Code: `web/src/lib/components/settings/ConnectionsPage.svelte`, `OAuthGrants.svelte`.
