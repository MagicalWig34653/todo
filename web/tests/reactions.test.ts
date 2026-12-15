import { describe, expect, it } from 'vitest';
import { de } from '../src/lib/i18n/de.js';
import { reactionGroups, reactionTitle, type Reaction } from '../src/lib/reactions.js';
import { assistantNote } from '../src/lib/assistantUsage.js';

const tr = (key: string, params?: Record<string, string>) =>
	(de as Record<string, string>)[key].replace(/\{(\w+)\}/g, (_, k) => params?.[k] ?? '');

const mark = (kind: Reaction['kind'], actorKind: Reaction['actorKind'], extra: Partial<Reaction> = {}): Reaction => ({ kind, actorKind, ...extra });

describe('reactions on chat messages (card 8727B0D2)', () => {
	it('shows nothing for a message without reactions', () => {
		expect(reactionGroups(undefined)).toEqual([]);
		expect(reactionGroups(null)).toEqual([]);
		expect(reactionGroups([])).toEqual([]);
	});
	it('groups by meaning in a fixed order: arrived, passed on, working, done', () => {
		const groups = reactionGroups([mark('done', 'agent'), mark('received', 'person'), mark('working', 'agent'), mark('forwarded', 'server', { note: 'Brain' }), mark('received', 'agent')]);
		expect(groups.map((g) => g.kind)).toEqual(['received', 'forwarded', 'working', 'done']);
		expect(groups[0].items).toHaveLength(2);
	});
	it('says in the tooltip what it means and by whom, forwarded also to whom', () => {
		expect(reactionTitle({ kind: 'forwarded', items: [mark('forwarded', 'server', { note: 'Brain' })] }, tr)).toBe('Weitergegeben an Brain (Server)');
		expect(reactionTitle({ kind: 'forwarded', items: [mark('forwarded', 'agent', { note: 'Vaty', actorName: 'claude-code@mac' })] }, tr)).toBe('Weitergegeben an Vaty (claude-code@mac)');
		expect(reactionTitle({ kind: 'received', items: [mark('received', 'person', { actorName: 'Lina' })] }, tr)).toBe('Angekommen (Lina)');
		expect(reactionTitle({ kind: 'working', items: [mark('working', 'agent', { actorName: 'A' }), mark('working', 'person', { actorName: 'B' })] }, tr)).toBe('Wird bearbeitet (A, B)');
		expect(reactionTitle({ kind: 'done', items: [mark('done', 'agent', { note: 'Commit abc' })] }, tr)).toBe('Erledigt (Agent): Commit abc');
	});
	it('the hand-over is a mark now, no hint text under the message', () => {
		expect(assistantNote({ assistantState: 'brain' })).toBeNull();
		expect(assistantNote({ assistantState: 'pending' })).toBe('comments.assistant.pending');
		expect((de as Record<string, string>)['comments.assistant.forwarded']).toBeUndefined();
	});
});
