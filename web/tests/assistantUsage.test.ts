import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';
import { usageView, type AssistantStatus } from '../src/lib/assistantUsage.js';
import { findEntry, SERVER_CATEGORY_BY_ENTRY, settingsPath } from '../src/lib/settingsNav.js';
import { showsDefault, type ServerSetting } from '../src/lib/adminSettings.js';
import { assistantNote } from '../src/lib/assistantUsage.js';

const base: AssistantStatus = {
	enabled: true,
	keyConfigured: true,
	reason: null,
	month: '2026-12',
	costUSD: 4.2,
	limitUSD: 200,
	percent: 2,
	warnPercent: 80,
	warning: false,
	limitReached: false,
	projectIDs: ['A53494A1-2866-449C-970D-B978BE4D5816'],
	answered: 12,
	forwarded: 3,
	models: ['claude-haiku-5-5']
};

describe('assistant usage view (A3402FAD)', () => {
	it('shows cost, limit and a calm bar below 80 %', () => {
		const v = usageView(base);
		expect(v.tone).toBe('ok');
		expect(v.cost).toBe('4,20 $');
		expect(v.limit).toBe('200 $');
		expect(v.bar).toBe(2);
		expect(v.month).toBe('Dezember 2026');
		expect(v.statusKey).toBe('assistant.state.on');
	});
	it('warns from 80 %', () => {
		const v = usageView({ ...base, costUSD: 160, percent: 80, warning: true });
		expect(v.tone).toBe('warning');
		expect(v.warningKey).toBe('assistant.warn.near');
	});
	it('says when the limit is reached and clamps the bar', () => {
		const v = usageView({ ...base, costUSD: 230.5, percent: 115, warning: true, limitReached: true, enabled: false, reason: 'limit_reached' });
		expect(v.tone).toBe('over');
		expect(v.bar).toBe(100);
		expect(v.cost).toBe('230,50 $');
		expect(v.warningKey).toBe('assistant.warn.reached');
		expect(v.statusKey).toBe('assistant.state.limit_reached');
	});
	it('names why it is off', () => {
		expect(usageView({ ...base, enabled: false, keyConfigured: false, reason: 'no_key' }).statusKey).toBe('assistant.state.no_key');
		expect(usageView({ ...base, enabled: false, reason: 'no_projects', projectIDs: [] }).statusKey).toBe('assistant.state.no_projects');
		expect(usageView({ ...base, enabled: false, reason: 'no_key' }).tone).toBe('off');
	});
	it('has German texts for every key it returns', () => {
		for (const key of ['assistant.state.on', 'assistant.state.no_key', 'assistant.state.no_projects', 'assistant.state.limit_reached',
			'assistant.warn.near', 'assistant.warn.reached', 'assistant.title', 'assistant.hint'] as const) {
			expect(de[key], key).toMatch(/\S/);
		}
	});
	it('lives under Verwaltung as "Claude-API" with the generated form of the category assistant', () => {
		const entry = findEntry('verwaltung-claude-api');
		expect(entry?.adminOnly).toBe(true);
		expect(de[entry!.label]).toBe('Claude-API');
		expect(SERVER_CATEGORY_BY_ENTRY['verwaltung-claude-api']).toBe('assistant');
		expect(settingsPath('verwaltung-claude-api')).toBe('/settings/admin-claude-api');
	});
	it('shows no empty "Standard:" line (assistant.projects defaults to no project)', () => {
		const setting = { key: 'assistant.projects', type: 'stringList', secret: false, defaultValue: '' } as unknown as ServerSetting;
		expect(showsDefault(setting)).toBe(false);
		expect(showsDefault({ ...setting, key: 'assistant.monthlyLimitUSD', type: 'int', defaultValue: 200 } as unknown as ServerSetting)).toBe(true);
		expect(showsDefault({ ...setting, secret: true, defaultValue: undefined } as unknown as ServerSetting)).toBe(false);
	});
	it('marks a message the server left for the brain', () => {
		expect(assistantNote({ assistantState: 'brain' })).toBe('comments.assistant.brain');
		expect(assistantNote({ assistantState: 'answered' })).toBeNull();
		expect(assistantNote({})).toBeNull();
		expect(de['comments.assistant.brain']).toBe('An das Brain weitergegeben');
	});
});
