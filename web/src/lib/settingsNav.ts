import type { MessageKey } from './i18n/index.js';

/**
 * Structure of the settings hub (`/settings/<slug>`), modelled on the grouped settings navigation of a
 * mature PWA: left list in groups on wide screens, grouped list -> detail on phones, one description line per entry.
 * Pure data and helpers only; the components map entry ids to pages (SettingsView.svelte).
 */
export interface SettingsEntry {
	/** Internal id (also test id and i18n key part); the URL segment is its English slug, see SETTINGS_SLUGS. */
	id: string;
	label: MessageKey;
	/** One explanatory line, shown on the landing page and on phones. */
	description: MessageKey;
	/** Extra German search terms. */
	keywords: string;
	adminOnly?: boolean;
	/** Page exists but its main function is not available yet; shown with a "Bald" hint. */
	soon?: boolean;
}
export interface SettingsGroup {
	id: string;
	label: MessageKey;
	entries: SettingsEntry[];
	adminOnly?: boolean;
}

export const SETTINGS_GROUPS: SettingsGroup[] = [
	{
		id: 'profile',
		label: 'settings.group.profile',
		entries: [{ id: 'profil', label: 'settings.profil', description: 'settings.profil.description', keywords: 'name konto id benutzername anzeigename' }]
	},
	{
		id: 'security',
		label: 'settings.group.security',
		entries: [
			{ id: 'passkeys', label: 'settings.passkeys', description: 'settings.passkeys.description', keywords: 'passkey anmeldung sicherheit schlüssel' },
			{ id: 'wiederherstellung', label: 'settings.wiederherstellung', description: 'settings.wiederherstellung.description', keywords: 'recovery code verloren zugang' },
			{ id: 'sitzungen', label: 'settings.sitzungen', description: 'settings.sitzungen.description', keywords: 'sitzung abmelden geräte login' }
		]
	},
	{
		id: 'appearance',
		label: 'settings.group.appearance',
		entries: [{ id: 'darstellung', label: 'settings.darstellung', description: 'settings.darstellung.description', keywords: 'hell dunkel akzent farbe theme glow transparenz design' }]
	},
	{
		id: 'notify',
		label: 'settings.group.notify',
		entries: [
			{ id: 'benachrichtigungen', label: 'settings.benachrichtigungen', description: 'settings.benachrichtigungen.description', keywords: 'push apns mitteilungen geräte erinnerung' },
			{ id: 'email', label: 'settings.email', description: 'settings.email.description', keywords: 'mail adresse bestätigung testmail' }
		]
	},
	{
		id: 'access',
		label: 'settings.group.access',
		entries: [
			{ id: 'berechtigungen', label: 'settings.berechtigungen', description: 'settings.berechtigungen.description', keywords: 'rollen freigaben teilen zugriff team rechte' },
			{ id: 'teams', label: 'settings.teams', description: 'settings.teams.description', keywords: 'team teams einladen einladung mitglieder annehmen gruppe' }
		]
	},
	{
		id: 'connected',
		label: 'settings.group.connected',
		entries: [
			{ id: 'verbindungen', label: 'settings.verbindungen', description: 'settings.verbindungen.description', keywords: 'oauth claude chatgpt mcp apps zugriff widerrufen' },
			{ id: 'projektgruppen', label: 'settings.projektgruppen', description: 'settings.projektgruppen.description', keywords: 'projektgruppen gruppen tags auswahl alle außer vollmacht verbindungen bündeln' },
			{ id: 'brain-vollmacht', label: 'settings.brain-vollmacht', description: 'settings.brain-vollmacht.description', keywords: 'brain vollmacht mandat orchestrator entscheiden review frage plan freigabe widerrufen codex' },
			{ id: 'github', label: 'settings.github', description: 'settings.github.description', keywords: 'github app repository repo pull request installation organisation deploy verbinden' },
			{ id: 'webhook', label: 'settings.webhook', description: 'settings.webhook.description', keywords: 'webhook weckruf wecken aufruf url adresse brain orchestrator t3 relay signatur ausschluss ausgeschlossene projekte zustellung protokoll test' },
			// One entry for agents and their Mac runners (UX concept §3 "Agenten-Zugriff › Runner"); `/settings/runner` leads here.
			{ id: 'agenten', label: 'settings.agenten', description: 'settings.agenten.description', keywords: 'agenten runner runner-geräte rechner aufträge auftrag freigeben koppeln gerät projekt verbinden claude code mac' },
			{ id: 'mcp', label: 'settings.mcp', description: 'settings.mcp.description', keywords: 'mcp claude code verbinden plugin befehl' }
		]
	},
	{
		id: 'data',
		label: 'settings.group.data',
		entries: [{ id: 'daten', label: 'settings.daten', description: 'settings.daten.description', keywords: 'export löschen datenschutz dsgvo auskunft download sperren anonymisieren konto' }]
	},
	{
		id: 'admin',
		label: 'settings.group.admin',
		adminOnly: true,
		entries: [
			{ id: 'verwaltung-konten', label: 'settings.verwaltung-konten', description: 'settings.verwaltung-konten.description', keywords: 'konten benutzer recovery sperren admin', adminOnly: true },
			{ id: 'verwaltung-einladungen', label: 'settings.verwaltung-einladungen', description: 'settings.verwaltung-einladungen.description', keywords: 'einladung einladen registrierung token', adminOnly: true },
			{ id: 'verwaltung-server', label: 'settings.verwaltung-server', description: 'settings.verwaltung-server.description', keywords: 'server überblick schlüssel verschlüsselung protokoll änderungen audit umgebung', adminOnly: true },
			{ id: 'verwaltung-mail', label: 'settings.verwaltung-mail', description: 'settings.verwaltung-mail.description', keywords: 'mail smtp server versand passwort absender testmail', adminOnly: true },
			{ id: 'verwaltung-push', label: 'settings.verwaltung-push', description: 'settings.verwaltung-push.description', keywords: 'apns push apple schlüssel key team bundle', adminOnly: true },
			{ id: 'verwaltung-speicher', label: 'settings.verwaltung-speicher', description: 'settings.verwaltung-speicher.description', keywords: 'speicher anhänge dateien limit s3 bucket', adminOnly: true },
			{ id: 'verwaltung-sicherheit', label: 'settings.verwaltung-sicherheit', description: 'settings.verwaltung-sicherheit.description', keywords: 'sicherheit zielschutz interne ziele deploy erlaubnisliste private adressen netz cidr intern ssrf', adminOnly: true },
			{ id: 'verwaltung-anmeldung', label: 'settings.verwaltung-anmeldung', description: 'settings.verwaltung-anmeldung.description', keywords: 'anmeldung passwort passkey login', adminOnly: true },
			{ id: 'verwaltung-limits', label: 'settings.verwaltung-limits', description: 'settings.verwaltung-limits.description', keywords: 'limits rate ratenbegrenzung recovery versuche', adminOnly: true },
			{ id: 'verwaltung-live', label: 'settings.verwaltung-live', description: 'settings.verwaltung-live.description', keywords: 'live aktualisierung polling warten', adminOnly: true },
			{ id: 'verwaltung-aufraeumen', label: 'settings.verwaltung-aufraeumen', description: 'settings.verwaltung-aufraeumen.description', keywords: 'aufräumen cleanup sync aufbewahrung tage', adminOnly: true },
			{ id: 'verwaltung-instanz', label: 'settings.verwaltung-instanz', description: 'settings.verwaltung-instanz.description', keywords: 'instanz name darstellung branding', adminOnly: true },
			{ id: 'verwaltung-claude-api', label: 'settings.verwaltung-claude-api', description: 'settings.verwaltung-claude-api.description', keywords: 'claude api anthropic assistent chat antworten haiku sonnet verbrauch kosten limit', adminOnly: true },
			{ id: 'verwaltung-apple', label: 'settings.verwaltung-apple', description: 'settings.verwaltung-apple.description', keywords: 'apple app ids passkey aasa', adminOnly: true },
			{ id: 'verwaltung-system', label: 'settings.verwaltung-system', description: 'settings.verwaltung-system.description', keywords: 'system health status bereit datenbank wartung', adminOnly: true }
		]
	},
	{
		// The help area moved here with UX step 3 (card BF97A6C6); old `/help/<slug>` addresses lead to these entries.
		id: 'help',
		label: 'settings.group.help',
		entries: [
			{ id: 'erste-schritte', label: 'help.start', description: 'help.start.description', keywords: 'hilfe anleitung start einstieg erste schritte' },
			{ id: 'tastaturkuerzel', label: 'help.keys', description: 'help.keys.description', keywords: 'hilfe tastatur kürzel shortcuts tasten' },
			{ id: 'agentenhandbuch', label: 'help.manual', description: 'help.manual.description', keywords: 'hilfe agenten handbuch regeln mcp' },
			{ id: 'ueber', label: 'help.about', description: 'help.about.description', keywords: 'hilfe über version status dokumentation änderungen problem melden' }
		]
	}
];

/** Hub entry -> category of GET /v1/admin/settings (ADR 0025). One generated form per category. */
export const SERVER_CATEGORY_BY_ENTRY: Record<string, string> = {
	'verwaltung-mail': 'mail',
	'verwaltung-push': 'push',
	'verwaltung-speicher': 'attachments',
	'verwaltung-sicherheit': 'security',
	'verwaltung-anmeldung': 'auth',
	'verwaltung-limits': 'limits',
	'verwaltung-live': 'live',
	'verwaltung-aufraeumen': 'maintenance',
	'verwaltung-instanz': 'branding',
	'verwaltung-apple': 'apple',
	'verwaltung-claude-api': 'assistant'
};

/** Entry id -> English URL slug (`/settings/<slug>`). Ids that are missing here are their own slug. */
export const SETTINGS_SLUGS: Record<string, string> = {
	profil: 'profile',
	wiederherstellung: 'recovery',
	sitzungen: 'sessions',
	darstellung: 'appearance',
	benachrichtigungen: 'notifications',
	berechtigungen: 'permissions',
	verbindungen: 'connections',
	projektgruppen: 'project-groups',
	'brain-vollmacht': 'brain-mandate',
	daten: 'data',
	agenten: 'agents',
	'erste-schritte': 'getting-started',
	tastaturkuerzel: 'shortcuts',
	agentenhandbuch: 'agent-manual',
	ueber: 'about',
	'verwaltung-konten': 'admin-accounts',
	'verwaltung-einladungen': 'admin-invitations',
	'verwaltung-server': 'admin-server',
	'verwaltung-mail': 'admin-mail',
	'verwaltung-push': 'admin-push',
	'verwaltung-speicher': 'admin-storage',
	'verwaltung-sicherheit': 'admin-security',
	'verwaltung-anmeldung': 'admin-sign-in',
	'verwaltung-limits': 'admin-limits',
	'verwaltung-live': 'admin-live',
	'verwaltung-aufraeumen': 'admin-cleanup',
	'verwaltung-instanz': 'admin-instance',
	'verwaltung-apple': 'admin-apple',
	'verwaltung-claude-api': 'admin-claude-api',
	'verwaltung-system': 'admin-system'
};
const ID_OF_SLUG: Record<string, string> = Object.fromEntries(Object.entries(SETTINGS_SLUGS).map(([id, slug]) => [slug, id]));
export const slugOfEntry = (id: string) => SETTINGS_SLUGS[id] ?? id;

/** Old `/konto/<bereich>` values and the one-segment admin page of the first permission build. */
export const LEGACY_AREAS: Record<string, string> = { verwaltung: 'verwaltung-konten', allgemein: 'profil', general: 'profil', runner: 'agenten' };

/** Area segment from an old (German) or new (English) URL -> current entry id (unknown values are kept so the hub can show "not found"). */
export function normalizeArea(area: string | undefined): string | undefined {
	if (!area) return undefined;
	return LEGACY_AREAS[area] ?? ID_OF_SLUG[area] ?? area;
}

/** Groups the viewer may see; admin-only groups and entries disappear for everybody else. */
export function visibleGroups(isAdmin: boolean): SettingsGroup[] {
	return SETTINGS_GROUPS.filter((g) => isAdmin || !g.adminOnly)
		.map((g) => ({ ...g, entries: g.entries.filter((e) => isAdmin || !e.adminOnly) }))
		.filter((g) => g.entries.length > 0);
}

export function findEntry(id: string | undefined): SettingsEntry | undefined {
	if (!id) return undefined;
	for (const g of SETTINGS_GROUPS) for (const e of g.entries) if (e.id === id) return e;
	return undefined;
}

export const settingsPath = (id?: string) => (id ? `/settings/${encodeURIComponent(slugOfEntry(id))}` : '/settings');

/** Entries matching all words of a query by title or keywords. */
export function searchSettings(groups: SettingsGroup[], query: string, title: (key: MessageKey) => string): SettingsEntry[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	return groups.flatMap((g) => g.entries).filter((e) => {
		const hay = `${title(e.label)} ${e.keywords}`.toLowerCase();
		return words.every((w) => hay.includes(w));
	});
}
