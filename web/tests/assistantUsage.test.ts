import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';
import { usageView, type AssistantStatus } from '../src/lib/assistantUsage.js';
import { findEntry, findSection, SERVER_CATEGORY_BY_ENTRY, settingsPath } from '../src/lib/settingsNav.js';
import { showsDefault, type ServerSetting } from '../src/lib/adminSettings.js';
import { assistantNote, modelName, releaseValue, releaseView } from '../src/lib/assistantUsage.js';
import { deAssistant } from '../src/lib/i18n/de-assistant.js';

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
	projects: [
		{ id: 'A53494A1-2866-449C-970D-B978BE4D5816', name: 'Todolino', path: 'Todolino', owner: 'Lino', released: true },
		{ id: 'B0000000-0000-0000-0000-000000000001', name: 'Kubus', path: 'Kunden › Kubus', owner: 'Lino', released: false }
	],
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
	it('lives under Verwaltung as "Claude-API" (settings of the category assistant)', () => {
		const entry = findSection('verwaltung-claude-api');
		expect(findEntry('verwaltung-claude-api')?.adminOnly).toBe(true);
		expect(de[entry!.label]).toBe('Claude-API');
		expect(SERVER_CATEGORY_BY_ENTRY['verwaltung-claude-api']).toBe('assistant');
		expect(settingsPath('verwaltung-claude-api')).toBe('/settings/admin-server#admin-claude-api');
	});
	it('shows no empty "Standard:" line (assistant.projects defaults to no project)', () => {
		const setting = { key: 'assistant.projects', type: 'stringList', secret: false, defaultValue: '' } as unknown as ServerSetting;
		expect(showsDefault(setting)).toBe(false);
		expect(showsDefault({ ...setting, key: 'assistant.monthlyLimitUSD', type: 'int', defaultValue: 200 } as unknown as ServerSetting)).toBe(true);
		expect(showsDefault({ ...setting, secret: true, defaultValue: undefined } as unknown as ServerSetting)).toBe(false);
	});
	it('tells the writer about the hand-over in plain words and what happens next (f-b9ea9a80 B3, B4)', () => {
		const mine = { id: 'm1', authorKind: 'person', assistantState: 'brain' as const };
		expect(assistantNote(mine, [mine])).toBe('comments.assistant.forwarded');
		const pending = { id: 'm2', authorKind: 'person', assistantState: 'pending' as const };
		expect(assistantNote(pending, [pending])).toBe('comments.assistant.pending');
		expect(assistantNote({ id: 'm3', authorKind: 'person', assistantState: 'answered' as const }, [])).toBeNull();
		expect(assistantNote({ id: 'm4', authorKind: 'person' }, [])).toBeNull();
		// Once someone answered in the chat, the note has done its job.
		const reply = { id: 'r1', authorKind: 'agent' };
		expect(assistantNote(mine, [mine, reply])).toBeNull();
		expect(assistantNote(mine, [reply, mine])).toBe('comments.assistant.forwarded');
	});
	it('promises no answer that nobody may deliver; the admin learns the consequence where releasing (f-b9ea9a80 B16)', () => {
		// The server cannot know who takes over; the receiver (e.g. the Mac watcher) promises an answer itself.
		const promise = /kommt|folgt|gleich|später|bald|erhältst|bekommst/i;
		expect(de['comments.assistant.forwarded']).toBe('Der Assistent hat das nicht selbst beantwortet. Die Nachricht wartet hier, bis jemand aus dem Projekt antwortet.');
		expect(de['comments.assistant.forwarded']).not.toMatch(promise);
		expect(de['comments.assistant.pending']).toBe('Der Assistent prüft die Nachricht …');
		expect(de['comments.assistant.pending']).not.toMatch(promise);
		expect(de['assistant.hint']).not.toMatch(promise);
		const hint = de['assistant.release.hint'];
		expect(hint).not.toMatch(/Zustimmung/);
		expect(hint).toMatch(/Kundenprojekte nicht anhaken/);
		expect(hint).toMatch(/ohne Antwort/);
		expect(de['assistant.projects.none']).toBe('keine');
	});
	it('names one thing with one word: "nicht selbst beantwortet", nothing is "weitergegeben" (f-b9ea9a80 R4 N1)', () => {
		expect(de['assistant.answered']).toBe('Selbst beantwortet');
		expect(de['assistant.forwarded']).toBe('Nicht selbst beantwortet');
		for (const [key, text] of Object.entries(deAssistant)) expect(text, key).not.toMatch(/weiterge|weiterleit|offen lässt|lässt er/i);
		expect(de['comments.assistant.forwarded']).toMatch(/^Der Assistent hat das nicht selbst beantwortet\./);
		expect(de['assistant.hint']).toMatch(/nicht selbst beantwortet/);
	});
	it('says how it goes on after the hand-over (f-b9ea9a80 R4 N2)', () => {
		expect(de['comments.assistant.forwarded']).toMatch(/wartet hier, bis jemand aus dem Projekt antwortet/);
	});
	it('says only what holds even when no agent runs, e.g. the Mac is off (f-b9ea9a80 R5 B18, ADR 0049)', () => {
		// The server cannot know whether the Mac watcher runs: no time, no taker, no promise.
		for (const key of ['comments.assistant.forwarded', 'comments.assistant.pending'] as const)
			expect(de[key], key).not.toMatch(/Minute|Stunde|übernimmt|übernommen|Agent|Person|kümmert|folgt|kommt/i);
	});
	it('ends the hand-over note when another person answers, not when the writer adds more (f-b9ea9a80 B9)', () => {
		const mine = { id: 'm1', authorID: 'lina', authorKind: 'person', assistantState: 'brain' as const };
		const other = { id: 'p2', authorID: 'ben', authorKind: 'person' };
		const more = { id: 'm2', authorID: 'lina', authorKind: 'person' };
		expect(assistantNote(mine, [mine, other])).toBeNull();
		expect(assistantNote(mine, [mine, more])).toBe('comments.assistant.forwarded');
	});
	it('uses no technical terms in what people read (f-b9ea9a80 B4)', () => {
		for (const [key, text] of Object.entries(deAssistant)) {
			if (key === 'settings.verwaltung-claude-api') continue;
			expect(text, key).not.toMatch(/Brain|Docker|Secret|ANTHROPIC|_FILE|claude-|Projekt-ID|komma-getrennt|Datenbank/);
		}
		expect(modelName('claude-haiku-5-5')).toBe('Claude Haiku 5.5');
		expect(modelName('claude-sonnet-5-5')).toBe('Claude Sonnet 5.5');
		expect(modelName('something-else')).toBe('something-else');
	});
	it('releases projects by name and shows which are released (f-b9ea9a80 B1)', () => {
		const gonelabel = de['assistant.project.gone'];
		expect(gonelabel).toBe('Gelöschtes Projekt');
		const v = releaseView(base.projects, gonelabel);
		expect(v.released).toEqual(['Todolino']);
		expect(v.rows.map((r) => [r.label, r.owner, r.released])).toEqual([
			['Todolino', 'Lino', true],
			['Kunden › Kubus', 'Lino', false]
		]);
		const gone = releaseView([{ id: 'C0000000-0000-0000-0000-000000000002', name: null, path: null, owner: null, released: true }], gonelabel);
		expect(gone.rows[0].label).toBe('Gelöschtes Projekt');
		expect(gone.released).toEqual(['Gelöschtes Projekt']);
		expect(releaseValue(new Set(['b', 'a']))).toBe('a,b');
		expect(releaseValue(new Set())).toBe('');
	});
});

