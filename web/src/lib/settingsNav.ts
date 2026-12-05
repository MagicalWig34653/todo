import type { MessageKey } from './i18n/index.js';

/**
 * Structure of the settings hub (UX step 6, card CA6A7FE4): ten pages (`/settings/<page>`), each made of sections
 * (`/settings/<page>#<section>`). A section is one of the former single pages; docs/UX-EINSTELLUNGEN.md has the mapping.
 * Pure data and helpers only; the components map section ids to their content (SettingsSection.svelte).
 */
export interface SettingsSection {
	/** Internal id (also test id and i18n key part); the URL segment is its English slug, see SETTINGS_SLUGS. */
	id: string;
	label: MessageKey;
	/** One explanatory line. */
	description: MessageKey;
	/** Extra German search terms. */
	keywords: string;
}
export interface SettingsEntry {
	id: string;
	label: MessageKey;
	/** One line naming what is on the page, shown on the landing page and on phones. */
	description: MessageKey;
	sections: SettingsSection[];
	adminOnly?: boolean;
}
export interface SettingsGroup {
	id: string;
	label: MessageKey;
	entries: SettingsEntry[];
	adminOnly?: boolean;
}

const page = (id: string, label: MessageKey, ...rest: [SettingsSection[]] | [boolean, SettingsSection[]]): SettingsEntry => {
	const sections = rest[rest.length - 1] as SettingsSection[];
	return { id, label, description: `${label}.description` as MessageKey, sections, ...(rest[0] === true ? { adminOnly: true } : {}) };
};

export const SETTINGS_GROUPS: SettingsGroup[] = [
	{
		id: 'personal',
		label: 'settings.group.personal',
		entries: [
			page('konto', 'settings.page.account', [
				{ id: 'profil', label: 'settings.profil', description: 'settings.profil.description', keywords: 'name konto id benutzername anzeigename' },
				{ id: 'sitzungen', label: 'settings.sitzungen', description: 'settings.sitzungen.description', keywords: 'sitzung abmelden geräte login' },
				{ id: 'daten', label: 'settings.daten', description: 'settings.daten.description', keywords: 'export löschen datenschutz dsgvo auskunft download sperren anonymisieren konto' }
			]),
			page('anmeldung', 'settings.page.signIn', [
				{ id: 'passkeys', label: 'settings.passkeys', description: 'settings.passkeys.description', keywords: 'passkey anmeldung sicherheit schlüssel' },
				{ id: 'wiederherstellung', label: 'settings.wiederherstellung', description: 'settings.wiederherstellung.description', keywords: 'recovery code verloren zugang' }
			]),
			page('darstellung', 'settings.page.appearance', [
				{ id: 'darstellung', label: 'settings.darstellung', description: 'settings.darstellung.description', keywords: 'hell dunkel akzent farbe theme glow transparenz design' },
				{ id: 'benachrichtigungen', label: 'settings.benachrichtigungen', description: 'settings.benachrichtigungen.description', keywords: 'push apns mitteilungen geräte erinnerung' },
				{ id: 'email', label: 'settings.email', description: 'settings.email.description', keywords: 'mail adresse bestätigung testmail' }
			]),
			page('teams', 'settings.page.teams', [
				{ id: 'teams', label: 'settings.teams', description: 'settings.teams.description', keywords: 'team teams einladen einladung mitglieder annehmen gruppe' },
				{ id: 'berechtigungen', label: 'settings.berechtigungen', description: 'settings.berechtigungen.description', keywords: 'rollen freigaben teilen zugriff team rechte' }
			]),
			// UX concept §4 "Agenten-Zugriff": everything that lets software act for the person.
			page('agenten-zugriff', 'settings.page.agentAccess', [
				{ id: 'verbindungen', label: 'settings.verbindungen', description: 'settings.verbindungen.description', keywords: 'oauth claude chatgpt mcp apps zugriff widerrufen' },
				{ id: 'mcp', label: 'settings.mcp', description: 'settings.mcp.description', keywords: 'mcp claude code verbinden plugin befehl' },
				{ id: 'brain-vollmacht', label: 'settings.brain-vollmacht', description: 'settings.brain-vollmacht.description', keywords: 'brain vollmacht mandat orchestrator entscheiden review frage plan freigabe widerrufen codex' },
				{ id: 'projektgruppen', label: 'settings.projektgruppen', description: 'settings.projektgruppen.description', keywords: 'projektgruppen gruppen tags auswahl alle außer vollmacht verbindungen bündeln' },
				{ id: 'webhook', label: 'settings.webhook', description: 'settings.webhook.description', keywords: 'webhook weckruf wecken aufruf url adresse brain orchestrator t3 relay signatur ausschluss ausgeschlossene projekte zustellung protokoll test' },
				{ id: 'github', label: 'settings.github', description: 'settings.github.description', keywords: 'github app repository repo pull request installation organisation deploy verbinden' },
				{ id: 'agenten', label: 'settings.agenten', description: 'settings.agenten.description', keywords: 'agenten runner runner-geräte rechner aufträge auftrag freigeben koppeln gerät projekt verbinden claude code mac' }
			]),
			// The manual is long, so it comes last.
			page('hilfe', 'settings.group.help', [
				{ id: 'erste-schritte', label: 'help.start', description: 'help.start.description', keywords: 'hilfe anleitung start einstieg erste schritte' },
				{ id: 'tastaturkuerzel', label: 'help.keys', description: 'help.keys.description', keywords: 'hilfe tastatur kürzel shortcuts tasten' },
				{ id: 'ueber', label: 'help.about', description: 'help.about.description', keywords: 'hilfe über version status dokumentation änderungen problem melden' },
				{ id: 'agentenhandbuch', label: 'help.manual', description: 'help.manual.description', keywords: 'hilfe agenten handbuch regeln mcp' }
			])
		]
	},
	{
		id: 'admin',
		label: 'settings.group.admin',
		adminOnly: true,
		entries: [
			page('verwaltung-konten', 'settings.page.adminAccounts', true, [
				{ id: 'verwaltung-konten', label: 'settings.verwaltung-konten', description: 'settings.verwaltung-konten.description', keywords: 'konten benutzer recovery sperren admin' },
				{ id: 'verwaltung-einladungen', label: 'settings.verwaltung-einladungen', description: 'settings.verwaltung-einladungen.description', keywords: 'einladung einladen registrierung token' }
			]),
			page('verwaltung-server', 'settings.page.adminServer', true, [
				{ id: 'verwaltung-server', label: 'settings.verwaltung-server', description: 'settings.verwaltung-server.description', keywords: 'server überblick schlüssel verschlüsselung protokoll änderungen audit umgebung' },
				{ id: 'verwaltung-system', label: 'settings.verwaltung-system', description: 'settings.verwaltung-system.description', keywords: 'system health status bereit datenbank wartung' },
				{ id: 'verwaltung-instanz', label: 'settings.verwaltung-instanz', description: 'settings.verwaltung-instanz.description', keywords: 'instanz name darstellung branding' },
				{ id: 'verwaltung-apple', label: 'settings.verwaltung-apple', description: 'settings.verwaltung-apple.description', keywords: 'apple app ids passkey aasa' },
				{ id: 'verwaltung-claude-api', label: 'settings.verwaltung-claude-api', description: 'settings.verwaltung-claude-api.description', keywords: 'claude api anthropic assistent chat antworten haiku sonnet verbrauch kosten limit' }
			]),
			page('verwaltung-zustellung', 'settings.page.adminDelivery', true, [
				{ id: 'verwaltung-mail', label: 'settings.verwaltung-mail', description: 'settings.verwaltung-mail.description', keywords: 'mail smtp server versand passwort absender testmail' },
				{ id: 'verwaltung-push', label: 'settings.verwaltung-push', description: 'settings.verwaltung-push.description', keywords: 'apns push apple schlüssel key team bundle' }
			]),
			page('verwaltung-regeln', 'settings.page.adminRules', true, [
				{ id: 'verwaltung-anmeldung', label: 'settings.verwaltung-anmeldung', description: 'settings.verwaltung-anmeldung.description', keywords: 'anmeldung passwort passkey login' },
				{ id: 'verwaltung-sicherheit', label: 'settings.verwaltung-sicherheit', description: 'settings.verwaltung-sicherheit.description', keywords: 'sicherheit zielschutz interne ziele deploy erlaubnisliste private adressen netz cidr intern ssrf' },
				{ id: 'verwaltung-limits', label: 'settings.verwaltung-limits', description: 'settings.verwaltung-limits.description', keywords: 'limits rate ratenbegrenzung recovery versuche' },
				{ id: 'verwaltung-live', label: 'settings.verwaltung-live', description: 'settings.verwaltung-live.description', keywords: 'live aktualisierung polling warten' },
				{ id: 'verwaltung-aufraeumen', label: 'settings.verwaltung-aufraeumen', description: 'settings.verwaltung-aufraeumen.description', keywords: 'aufräumen cleanup sync aufbewahrung tage' },
				{ id: 'verwaltung-speicher', label: 'settings.verwaltung-speicher', description: 'settings.verwaltung-speicher.description', keywords: 'speicher anhänge dateien limit s3 bucket' }
			])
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

/** Page or section id -> English URL slug. Ids that are missing here are their own slug. */
export const SETTINGS_SLUGS: Record<string, string> = {
	konto: 'account',
	anmeldung: 'sign-in',
	'agenten-zugriff': 'agent-access',
	hilfe: 'help',
	'verwaltung-zustellung': 'admin-delivery',
	'verwaltung-regeln': 'admin-rules',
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

/**
 * Area segment from an old (German) or new (English) URL -> page or section id (unknown values are kept so the hub can show
 * "not found").
 */
export function normalizeArea(area: string | undefined): string | undefined {
	if (!area) return undefined;
	return LEGACY_AREAS[area] ?? ID_OF_SLUG[area] ?? area;
}

/** Area of `/settings/<segment>#<anchor>`: the anchor counts only when it names a section of that page. */
export function areaOfAddress(segment: string | undefined, hash: string): string | undefined {
	const area = normalizeArea(segment);
	const anchor = normalizeArea(hash.replace(/^#/, ''));
	const page = findEntry(area);
	return page && page.id === area && page.sections.some((s) => s.id === anchor) ? anchor : area;
}

/** Groups the viewer may see; admin-only groups disappear for everybody else. */
export function visibleGroups(isAdmin: boolean): SettingsGroup[] {
	return SETTINGS_GROUPS.filter((g) => isAdmin || !g.adminOnly);
}

const pages = () => SETTINGS_GROUPS.flatMap((g) => g.entries);

/** The page of a page id or section id. A page id wins where both exist (e.g. "teams"). */
export function findEntry(id: string | undefined): SettingsEntry | undefined {
	if (!id) return undefined;
	return pages().find((p) => p.id === id) ?? pages().find((p) => p.sections.some((s) => s.id === id));
}

export function findSection(id: string | undefined): SettingsSection | undefined {
	return pages().flatMap((p) => p.sections).find((s) => s.id === id);
}

/** `/settings/<page>`, with `#<section>` for a section that is not named like its page. */
export function settingsPath(id?: string): string {
	if (!id) return '/settings';
	const page = findEntry(id);
	if (!page) return `/settings/${encodeURIComponent(slugOfEntry(id))}`;
	return `/settings/${slugOfEntry(page.id)}${page.id === id ? '' : `#${slugOfEntry(id)}`}`;
}

/** Sections matching all words of a query by title, page title or keywords. */
export function searchSettings(groups: SettingsGroup[], query: string, title: (key: MessageKey) => string): SettingsSection[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	return groups.flatMap((g) => g.entries).flatMap((p) => p.sections).filter((s) => {
		const hay = `${title(s.label)} ${s.keywords}`.toLowerCase();
		return words.every((w) => hay.includes(w));
	});
}
