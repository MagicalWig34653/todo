// UX step 6 (card CA6A7FE4): ten settings pages; every former page is a section and its old address leads there.
// Mapping: docs/UX-EINSTELLUNGEN.md.
import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';
import { buildPath, parseRoute } from '../src/lib/routing.js';
import { findEntry, searchSettings, settingsPath, visibleGroups, SETTINGS_GROUPS } from '../src/lib/settingsNav.js';
const findSection = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.entries).flatMap((p) => p.sections).find((s) => s.id === id);


/** Old address -> new address. */
const MOVED: [string, string][] = [
	['/settings/profile', '/settings/account#profile'],
	['/settings/sessions', '/settings/account#sessions'],
	['/settings/data', '/settings/account#data'],
	['/settings/passkeys', '/settings/sign-in#passkeys'],
	['/settings/recovery', '/settings/sign-in#recovery'],
	['/settings/appearance', '/settings/appearance'],
	['/settings/notifications', '/settings/appearance#notifications'],
	['/settings/email', '/settings/appearance#email'],
	['/settings/teams', '/settings/teams'],
	['/settings/permissions', '/settings/teams#permissions'],
	['/settings/connections', '/settings/agent-access#connections'],
	['/settings/mcp', '/settings/agent-access#mcp'],
	['/settings/brain-mandate', '/settings/agent-access#connections'],
	['/settings/agent-access#brain-mandate', '/settings/agent-access#connections'],
	['/settings/project-groups', '/settings/agent-access#project-groups'],
	['/settings/webhook', '/settings/agent-access#webhook'],
	['/settings/github', '/settings/agent-access#github'],
	['/settings/agents', '/settings/agent-access#agents'],
	['/settings/runner', '/settings/agent-access#agents'],
	['/settings/getting-started', '/settings/help#getting-started'],
	['/settings/shortcuts', '/settings/help#shortcuts'],
	['/settings/about', '/settings/help#about'],
	['/settings/agent-manual', '/settings/help#agent-manual'],
	['/settings/admin-accounts', '/settings/admin-accounts'],
	['/settings/admin-invitations', '/settings/admin-accounts#admin-invitations'],
	['/settings/admin-server', '/settings/admin-server'],
	['/settings/admin-system', '/settings/admin-server#admin-system'],
	['/settings/admin-instance', '/settings/admin-server#admin-instance'],
	['/settings/admin-apple', '/settings/admin-server#admin-apple'],
	['/settings/admin-claude-api', '/settings/admin-server#admin-claude-api'],
	['/settings/admin-mail', '/settings/admin-delivery#admin-mail'],
	['/settings/admin-push', '/settings/admin-delivery#admin-push'],
	['/settings/admin-sign-in', '/settings/admin-rules#admin-sign-in'],
	['/settings/admin-security', '/settings/admin-rules#admin-security'],
	['/settings/admin-limits', '/settings/admin-rules#admin-limits'],
	['/settings/admin-live', '/settings/admin-rules#admin-live'],
	['/settings/admin-cleanup', '/settings/admin-rules#admin-cleanup'],
	['/settings/admin-storage', '/settings/admin-rules#admin-storage'],
	// Older addresses of earlier steps and German names.
	['/konto/berechtigungen', '/settings/teams#permissions'],
	['/konto/verwaltung', '/settings/admin-accounts'],
	['/einstellungen/verbindungen', '/settings/agent-access#connections'],
	['/settings/brain-vollmacht', '/settings/agent-access#connections'],
	['/teams', '/settings/teams'],
	['/agents', '/settings/agent-access#agents'],
	['/help', '/settings/help#getting-started'],
	['/help/claude-code', '/settings/agent-access#mcp'],
	['/hilfe/ueber', '/settings/help#about']
];

const redirect = (address: string) => {
	const u = new URL(address, 'http://x.invalid');
	return buildPath(parseRoute(u.pathname, u.search, u.hash));
};

describe('ten settings pages', () => {
	const pages = SETTINGS_GROUPS.flatMap((g) => g.entries);
	it('has exactly the ten pages of the concept, six of them for everybody', () => {
		expect(pages.map((p) => de[p.label])).toEqual([
			'Konto', 'Anmeldung', 'Darstellung & Mitteilungen', 'Teams & Freigaben', 'Agenten-Zugriff', 'Hilfe',
			'Konten', 'Server', 'Zustellung', 'Regeln'
		]);
		expect(visibleGroups(false).flatMap((g) => g.entries)).toHaveLength(6);
	});
	it('every section has a title and lives on exactly one page', () => {
		const sections = pages.flatMap((p) => p.sections);
		expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);
		expect(sections).toHaveLength(37);
		for (const s of sections) {
			expect(de[s.label], s.id).toBeTruthy();
		}
	});
	it('agent access bundles connections with their mandate, MCP, project groups, webhook, GitHub and runners', () => {
		expect(findEntry('agenten-zugriff')!.sections.map((s) => s.id)).toEqual(['verbindungen', 'mcp', 'projektgruppen', 'webhook', 'github', 'agenten']);
	});
	it('a section id leads to its page', () => {
		expect(findEntry('verbindungen')?.id).toBe('agenten-zugriff');
		expect(de[findSection('verbindungen')!.label]).toBe('Verbindungen & Vollmacht');
		expect(findSection('konto')).toBeUndefined();
		expect(findEntry('nix')).toBeUndefined();
		expect(settingsPath('agenten-zugriff')).toBe('/settings/agent-access');
		expect(settingsPath('verbindungen')).toBe('/settings/agent-access#connections');
	});
	it('search finds sections', () => {
		const t = (k: keyof typeof de) => de[k];
		expect(searchSettings(visibleGroups(false), 'vollmacht widerrufen', t).map((s) => s.id)).toEqual(['verbindungen']);
		expect(searchSettings(visibleGroups(false), 'smtp', t)).toEqual([]);
		for (const word of ['nachtruhe', 'anruf', 'telefon', 'sprache', 'ruhezeit']) expect(searchSettings(visibleGroups(false), word, t).map((s) => s.id), word).toContain('daten');
		expect(searchSettings(visibleGroups(true), 'smtp', t).map((s) => s.id)).toEqual(['verwaltung-mail']);
	});
});

describe('old addresses', () => {
	it.each(MOVED)('%s -> %s', (from, to) => expect(redirect(from)).toBe(to));
	it('new addresses stay as they are', () => {
		for (const [, to] of MOVED) expect(redirect(to), to).toBe(to);
		expect(redirect('/settings')).toBe('/settings');
		expect(redirect('/settings/agent-access')).toBe('/settings/agent-access');
	});
	it('ignores an anchor that does not belong to the page', () => {
		expect(redirect('/settings/account#brain-mandate')).toBe('/settings/account');
		expect(redirect('/settings/account#nix')).toBe('/settings/account');
	});
	it('keeps the card parameter in front of the anchor', () => {
		const to = redirect('/settings/webhook?card=task:AAAAAAAA-0000-0000-0000-000000000000');
		expect(to).toMatch(/^\/settings\/agent-access\?card=task:[^#]+#webhook$/);
	});
});

describe('help texts', () => {
	it('point to "Claude Code verbinden" where it lives now', () => {
		expect(de['help.start.s4.text']).toContain('Einstellungen › Agenten-Zugriff › Claude Code verbinden');
	});
});
