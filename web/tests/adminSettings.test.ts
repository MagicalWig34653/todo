import { describe, expect, it } from 'vitest';
import { draftOf, hintFor, isDirty, refreshAfterRoleChange, saveOrder, shownValue, toValue, TEST_FOR_CATEGORY, type ServerSetting } from '../src/lib/adminSettings.js';
import { SERVER_CATEGORY_BY_ENTRY, SETTINGS_GROUPS, slugOfEntry } from '../src/lib/settingsNav.js';
import { de } from '../src/lib/i18n/de.js';

const base: ServerSetting = {
	key: 'limits.loginLimit', category: 'limits', label: 'Anmeldungen', help: 'h', type: 'int', env: 'IDENTITY_LOGIN_LIMIT', secret: false, hotReload: true,
	requiresRestart: false, origin: 'default', locked: false, value: 60, defaultValue: 60, isSet: true, unreadable: false, version: 0, min: 1, max: 100
};
const s = (over: Partial<ServerSetting>): ServerSetting => ({ ...base, ...over });

describe('server settings drafts', () => {
	it('starts from the effective value; secrets start empty', () => {
		expect(draftOf(base)).toBe(60);
		expect(draftOf(s({ type: 'bool', value: true }))).toBe(true);
		expect(draftOf(s({ type: 'string', value: undefined }))).toBe('');
		expect(draftOf(s({ secret: true, type: 'string', value: undefined, isSet: true }))).toBe('');
	});
	it('detects changes; locked settings and untouched secrets are never dirty', () => {
		expect(isDirty(base, '60')).toBe(false);
		expect(isDirty(base, '61')).toBe(true);
		expect(isDirty(s({ locked: true, origin: 'env' }), '99')).toBe(false);
		const secret = s({ secret: true, type: 'string', value: undefined });
		expect(isDirty(secret, '')).toBe(false);
		expect(isDirty(secret, 'new')).toBe(true);
	});
	it('converts drafts to typed values', () => {
		expect(toValue(base, ' 12 ')).toBe(12);
		expect(toValue(base, 'abc')).toBeUndefined();
		expect(toValue(s({ type: 'bool' }), true)).toBe(true);
		expect(toValue(s({ type: 'string' }), '  smtp.example.org ')).toBe('smtp.example.org');
		expect(toValue(s({ type: 'string' }), '  ')).toBeUndefined();
	});
	it('gives hints for numbers outside the limits', () => {
		expect(hintFor(base, '50')).toBeNull();
		expect(hintFor(base, '0')?.key).toBe('admin.server.hint.min');
		expect(hintFor(base, '101')?.key).toBe('admin.server.hint.max');
		expect(hintFor(base, 'x')?.key).toBe('admin.server.hint.int');
		expect(hintFor(s({ type: 'string' }), 'anything')).toBeNull();
		for (const k of ['admin.server.hint.int', 'admin.server.hint.min', 'admin.server.hint.max'] as const) expect(de[k]).toBeTruthy();
	});
	it('saves "switch on" last and "switch off" first', () => {
		const enabled = s({ key: 'mail.enabled', type: 'bool' });
		const host = s({ key: 'mail.smtpHost', type: 'string' });
		expect(saveOrder([{ setting: enabled, value: true }, { setting: host, value: 'x' }]).map((c) => c.setting.key)).toEqual(['mail.smtpHost', 'mail.enabled']);
		expect(saveOrder([{ setting: host, value: 'x' }, { setting: enabled, value: false }]).map((c) => c.setting.key)).toEqual(['mail.enabled', 'mail.smtpHost']);
	});
	it('switches to tts-1 after the new voice, and away from it before (the server refuses a voice tts-1 does not know)', () => {
		const model = s({ key: 'voice.ttsModel', category: 'voice', type: 'enum' });
		const voice = s({ key: 'voice.ttsVoice', category: 'voice', type: 'enum' });
		const keys = (m: string) => saveOrder([{ setting: model, value: m }, { setting: voice, value: 'alloy' }]).map((c) => c.setting.key);
		expect(keys('tts-1')).toEqual(['voice.ttsVoice', 'voice.ttsModel']);
		expect(keys('gpt-4o-mini-tts')).toEqual(['voice.ttsModel', 'voice.ttsVoice']);
	});
});

describe('server settings navigation', () => {
	it('maps every category entry to an admin-only hub entry', () => {
		const admin = SETTINGS_GROUPS.find((g) => g.id === 'admin')!.entries;
		const sections = admin.flatMap((p) => p.sections);
		for (const id of Object.keys(SERVER_CATEGORY_BY_ENTRY)) expect(admin.find((p) => p.sections.some((s) => s.id === id))?.adminOnly, id).toBe(true);
		expect(new Set(Object.values(SERVER_CATEGORY_BY_ENTRY)).size).toBe(Object.keys(SERVER_CATEGORY_BY_ENTRY).length);
		// Outbound target protection for mail and S3 lives in the category "security"; the removed deploy release list is gone from the search too.
		expect(SERVER_CATEGORY_BY_ENTRY['verwaltung-sicherheit']).toBe('security');
		expect(slugOfEntry('verwaltung-sicherheit')).toBe('admin-security');
		const entry = sections.find((e) => e.id === 'verwaltung-sicherheit');
		expect(entry?.keywords).not.toMatch(/deploy|erlaubnisliste/);
		expect(de['settings.verwaltung-sicherheit']).toBe('Sicherheit');
		expect(sections.find((e) => e.id === 'verwaltung-server')).toBeDefined();
	});
	it('offers tests for mail, push and storage only', () => {
		expect(TEST_FOR_CATEGORY).toEqual({ mail: 'mail', push: 'apns', attachments: 'storage' });
	});
});

describe('admin accounts list', () => {
	it('sorts administrators first, then by name', async () => {
		const { sortUsers } = await import('../src/lib/adminSettings.js');
		const sorted = sortUsers([
			{ id: '1', displayName: 'Zoe', isAdmin: false },
			{ id: '2', displayName: 'Bert', isAdmin: false },
			{ id: '3', displayName: 'Yvi', isAdmin: true }
		]);
		expect(sorted.map((u) => u.id)).toEqual(['3', '2', '1']);
	});
});

describe('refreshAfterRoleChange', () => {
	it('reloads the own profile only when the change concerned the current user', async () => {
		let calls = 0;
		const refresh = async () => { calls++; };
		expect(await refreshAfterRoleChange('u2', 'u1', refresh)).toBe(false);
		expect(await refreshAfterRoleChange('u1', undefined, refresh)).toBe(false);
		expect(calls).toBe(0);
		expect(await refreshAfterRoleChange('u1', 'u1', refresh)).toBe(true);
		expect(calls).toBe(1);
	});
});

import { canTransferProjects, expandSelection, followsParent, transferReady, type AdminUser, type OwnedProject } from '../src/lib/adminSettings.js';

describe('project transfer helpers', () => {
	const user = (over: Partial<AdminUser>): AdminUser => ({ id: 'u', displayName: 'U', isAdmin: false, status: 'disabled', ...over });
	const rows: OwnedProject[] = [
		{ id: 'p', name: 'P', taskCount: 2 },
		{ id: 'c', name: 'C', parentID: 'p', parentName: 'P', taskCount: 0 },
		{ id: 'g', name: 'G', parentID: 'c', parentName: 'C', taskCount: 1 },
		{ id: 'x', name: 'X', parentID: 'other', parentName: 'Fremd', taskCount: 0 }
	];

	it('offers the action only for locked accounts that own projects', () => {
		expect(canTransferProjects(user({ ownedProjects: 2 }))).toBe(true);
		expect(canTransferProjects(user({ status: 'anonymized', ownedProjects: 1 }))).toBe(true);
		expect(canTransferProjects(user({ ownedProjects: 0 }))).toBe(false);
		expect(canTransferProjects(user({}))).toBe(false);
		expect(canTransferProjects(user({ status: 'active', ownedProjects: 3 }))).toBe(false);
	});

	it('adds listed sub-projects of selected parents, nothing else', () => {
		expect([...expandSelection(rows, ['p'])].sort()).toEqual(['c', 'g', 'p']);
		expect([...expandSelection(rows, ['c'])].sort()).toEqual(['c', 'g']);
		expect([...expandSelection(rows, ['x'])]).toEqual(['x']);
		expect(expandSelection(rows, []).size).toBe(0);
	});

	it('marks rows that follow a listed parent', () => {
		const sel = new Set(['p', 'c', 'g']);
		expect(followsParent(rows, rows[1], sel)).toBe(true);
		expect(followsParent(rows, rows[0], sel)).toBe(false);
		expect(followsParent(rows, rows[3], new Set(['other', 'x']))).toBe(false);
	});

	it('needs a selection and a target', () => {
		expect(transferReady({ type: 'person', id: 'a' }, new Set(['p']))).toBe(true);
		expect(transferReady({ type: 'person', id: '' }, new Set(['p']))).toBe(false);
		expect(transferReady({ type: 'team', id: 't' }, new Set())).toBe(false);
	});
});

describe('amounts (unit cent) are shown and typed in euros', () => {
	const limit = s({ key: 'voice.monthlyLimitCents', unit: 'cent', value: 500, defaultValue: 500, min: 0, max: 1_000_000 });

	it('shows stored cents as euros', () => {
		expect(draftOf(limit)).toBe('5');
		expect(draftOf({ ...limit, value: 1250 })).toBe('12,50');
		expect(draftOf({ ...limit, value: 5 })).toBe('0,05');
		expect(draftOf({ ...limit, value: undefined })).toBe('');
		expect(shownValue(limit, 1_000_000)).toBe('10000');
	});

	it('stores typed euros as cents, with comma or dot', () => {
		expect(toValue(limit, '12')).toBe(1200);
		expect(toValue(limit, ' 12,5 ')).toBe(1250);
		expect(toValue(limit, '12.50')).toBe(1250);
		expect(toValue(limit, '19,99')).toBe(1999);
		expect(toValue(limit, '1.000')).toBeUndefined();
		expect(toValue(limit, 'fünf')).toBeUndefined();
	});

	it('hints in euros', () => {
		expect(hintFor(limit, '5')).toBeNull();
		expect(hintFor(limit, 'fünf')).toEqual({ key: 'admin.server.hint.amount' });
		expect(hintFor(limit, '-1')).toEqual({ key: 'admin.server.hint.min', params: { min: '0' } });
		expect(hintFor(limit, '10000,01')).toEqual({ key: 'admin.server.hint.max', params: { max: '10000' } });
		expect(de['admin.server.hint.amount']).toBeTruthy();
	});

	it('asks for a number when a stored one is cleared (nothing would be saved)', () => {
		expect(hintFor(limit, ' ')).toEqual({ key: 'admin.server.hint.amount' });
		expect(hintFor({ ...limit, unit: undefined }, '')).toEqual({ key: 'admin.server.hint.int' });
		expect(hintFor({ ...limit, value: undefined }, '')).toBeNull();
	});

	it('counts another spelling of the same amount as unchanged', () => {
		expect(isDirty(limit, '5,00')).toBe(false);
		expect(isDirty(limit, '6')).toBe(true);
		expect(isDirty(limit, 'fünf')).toBe(true);
	});
});
