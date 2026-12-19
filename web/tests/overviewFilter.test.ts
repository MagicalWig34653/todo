import { describe, expect, it } from 'vitest';
import {
	EMPTY_FILTER,
	detailKinds,
	filterFromCriteria,
	filterFromQuery,
	filterToQuery,
	isActive,
	matches,
	needsDetails,
	savableCriteria,
	type Facts,
	type OverviewFilter
} from '../src/lib/overviewFilter';

// Behaviour of docs/UEBERBLICK-FILTER.md (todo-apple, card 5483B935), PWA part card CAD98EE8.
const ME = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const NOW = new Date(2026, 11, 13, 15, 30); // 13 Dec 2026, local time
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();

function facts(over: Partial<Facts> = {}): Facts {
	return { taskID: 't1', assigneeID: null, agent: null, status: 'open', labelIDs: new Set(), due: null, text: ['Login bauen', 'Mit Passkey', 'Todolino'], ...over };
}
const f = (over: Partial<OverviewFilter> = {}): OverviewFilter => ({ ...EMPTY_FILTER, ...over });
const hit = (filter: OverviewFilter, card: Facts, milestoneTasks: string[] = []) =>
	matches(filter, card, { me: ME, milestoneTasks: new Set(milestoneTasks), now: NOW });

describe('overview filter: dimensions', () => {
	it('an empty filter is inactive and lets everything pass', () => {
		expect(isActive(EMPTY_FILTER)).toBe(false);
		expect(hit(EMPTY_FILTER, facts())).toBe(true);
		expect(isActive(f({ text: '   ' }))).toBe(false);
	});

	it('responsibility: me, nobody, person and agent', () => {
		expect(hit(f({ who: { kind: 'me' } }), facts({ assigneeID: ME }))).toBe(true);
		expect(hit(f({ who: { kind: 'me' } }), facts({ assigneeID: OTHER }))).toBe(false);
		expect(hit(f({ who: { kind: 'me' } }), facts())).toBe(false);
		expect(hit(f({ who: { kind: 'nobody' } }), facts())).toBe(true);
		// "Niemandem" means neither a person nor an agent
		expect(hit(f({ who: { kind: 'nobody' } }), facts({ assigneeID: OTHER }))).toBe(false);
		expect(hit(f({ who: { kind: 'nobody' } }), facts({ agent: 'claude-code@mac' }))).toBe(false);
		expect(hit(f({ who: { kind: 'person', id: OTHER } }), facts({ assigneeID: OTHER }))).toBe(true);
		expect(hit(f({ who: { kind: 'person', id: OTHER } }), facts({ assigneeID: ME }))).toBe(false);
		expect(hit(f({ who: { kind: 'agent', name: 'claude-code@mac' } }), facts({ agent: 'claude-code@mac' }))).toBe(true);
		expect(hit(f({ who: { kind: 'agent', name: 'claude-code@mac' } }), facts({ agent: 'andere' }))).toBe(false);
	});

	it('"me" never matches when the account is unknown', () => {
		expect(matches(f({ who: { kind: 'me' } }), facts({ assigneeID: ME }), { me: null, milestoneTasks: new Set(), now: NOW })).toBe(false);
	});

	it('status, label and milestone', () => {
		expect(hit(f({ status: 'in_review' }), facts({ status: 'in_review' }))).toBe(true);
		expect(hit(f({ status: 'in_review' }), facts({ status: 'open' }))).toBe(false);
		expect(hit(f({ labelID: 'L1' }), facts({ labelIDs: new Set(['L1', 'L2']) }))).toBe(true);
		expect(hit(f({ labelID: 'L1' }), facts({ labelIDs: new Set(['L2']) }))).toBe(false);
		expect(hit(f({ milestoneID: 'M1' }), facts({ taskID: 'a' }), ['a', 'b'])).toBe(true);
		expect(hit(f({ milestoneID: 'M1' }), facts({ taskID: 'c' }), ['a', 'b'])).toBe(false);
	});

	it('due: overdue, today, next 7 days from midnight today, none', () => {
		const due = (iso: string | null) => facts({ due: iso });
		expect(hit(f({ due: 'overdue' }), due(at(12)))).toBe(true);
		expect(hit(f({ due: 'overdue' }), due(at(13, 9)))).toBe(true); // earlier today, before now
		expect(hit(f({ due: 'overdue' }), due(at(13, 18)))).toBe(false); // later today
		expect(hit(f({ due: 'overdue' }), due(null))).toBe(false);
		expect(hit(f({ due: 'today' }), due(at(13, 9)))).toBe(true);
		expect(hit(f({ due: 'today' }), due(at(14, 9)))).toBe(false);
		expect(hit(f({ due: 'week' }), due(at(13, 1)))).toBe(true); // counts from 0:00 today
		expect(hit(f({ due: 'week' }), due(at(19, 23)))).toBe(true);
		expect(hit(f({ due: 'week' }), due(at(20, 0)))).toBe(false);
		expect(hit(f({ due: 'week' }), due(at(12)))).toBe(false);
		expect(hit(f({ due: 'none' }), due(null))).toBe(true);
		expect(hit(f({ due: 'none' }), due(at(14)))).toBe(false);
	});

	it('text: literal substring in title, description or project, without case and accents', () => {
		const card = facts({ text: ['Überblick filtern', 'Café-Karte mit 100%', 'Todolino'] });
		expect(hit(f({ text: 'UBERBLICK' }), card)).toBe(true);
		expect(hit(f({ text: 'cafe' }), card)).toBe(true);
		expect(hit(f({ text: ' todolino ' }), card)).toBe(true);
		expect(hit(f({ text: '100%' }), card)).toBe(true);
		expect(hit(f({ text: '.*' }), card)).toBe(false); // no pattern
		expect(hit(f({ text: 'karte überblick' }), card)).toBe(false); // one field at a time, not across fields
	});

	it('all dimensions combine with AND', () => {
		const filter = f({ who: { kind: 'me' }, status: 'open', due: 'overdue', text: 'login' });
		expect(hit(filter, facts({ assigneeID: ME, due: at(10) }))).toBe(true);
		expect(hit(filter, facts({ assigneeID: ME, due: at(10), status: 'done' }))).toBe(false);
		expect(hit(filter, facts({ assigneeID: ME, due: at(20) }))).toBe(false);
		expect(hit(filter, facts({ assigneeID: OTHER, due: at(10) }))).toBe(false);
	});
});

describe('overview filter: link', () => {
	const full = f({ who: { kind: 'agent', name: 'claude-code@build mac' }, status: 'in_progress', labelID: 'L-00000001', milestoneID: 'M-00000001', due: 'week', text: 'Pass key & mehr' });

	it('writes and reads every dimension (round trip)', () => {
		const q = filterToQuery(full);
		expect(filterFromQuery(new URLSearchParams(q))).toEqual(full);
		for (const who of [{ kind: 'me' }, { kind: 'nobody' }, { kind: 'person', id: OTHER }] as const) {
			expect(filterFromQuery(new URLSearchParams(filterToQuery(f({ who }))))).toEqual(f({ who }));
		}
	});

	it('an empty filter leaves no parameters', () => {
		expect(filterToQuery(EMPTY_FILTER).toString()).toBe('');
	});

	it('ignores unknown or broken values instead of failing', () => {
		const broken = new URLSearchParams('who=alle&status=kaputt&label=%3Cscript%3E&milestone=x&due=morgen&q=%20%20');
		expect(filterFromQuery(broken)).toEqual(EMPTY_FILTER);
		expect(filterFromQuery(new URLSearchParams('who=p:nicht-eine-id!'))).toEqual(EMPTY_FILTER);
		expect(filterFromQuery(new URLSearchParams('who=a:'))).toEqual(EMPTY_FILTER);
	});

	it('limits the text length', () => {
		const long = 'x'.repeat(2000);
		expect(filterFromQuery(new URLSearchParams({ q: long })).text.length).toBe(500);
	});
});

describe('overview filter: saved filters of the account', () => {
	it('saves every active dimension with the project; nothing to save without a filter', () => {
		const filter = f({ text: ' login ', labelID: 'L-00000001', status: 'open', who: { kind: 'me' }, milestoneID: 'M-00000001', due: 'overdue' });
		expect(savableCriteria(filter, 'P-00000001')).toEqual({ q: 'login', projectID: 'P-00000001', labelID: 'L-00000001', status: 'open', assignee: 'me', milestoneID: 'M-00000001', due: 'overdue' });
		expect(savableCriteria(f({ who: { kind: 'nobody' } }), 'P-00000001')).toEqual({ projectID: 'P-00000001', assignee: 'none' });
		expect(savableCriteria(EMPTY_FILTER, 'P-00000001')).toBeNull();
	});

	it('keeps each kind of responsibility through saving and applying', () => {
		for (const who of [{ kind: 'me' }, { kind: 'nobody' }, { kind: 'person', id: '0B0F1C2D-1111-2222-3333-444455556666' }, { kind: 'agent', name: 'claude-code@e2e' }] as const) {
			const filter = f({ who, due: 'week', milestoneID: 'M-00000001' });
			expect(filterFromCriteria(savableCriteria(filter, 'P-00000001')!)).toEqual(filter);
		}
	});

	it('applying a saved filter replaces the whole filter', () => {
		expect(filterFromCriteria({ q: 'login', labelID: 'L-00000001', status: 'done', projectID: 'P-00000001' })).toEqual(f({ text: 'login', labelID: 'L-00000001', status: 'done' }));
		expect(filterFromCriteria({})).toEqual(EMPTY_FILTER);
	});
});

describe('overview filter: what needs extra data', () => {
	it('responsibility of people, labels and text need the card details; the rest does not', () => {
		expect(needsDetails(f({ who: { kind: 'me' } }))).toBe(true);
		expect(needsDetails(f({ who: { kind: 'nobody' } }))).toBe(true);
		expect(needsDetails(f({ who: { kind: 'person', id: OTHER } }))).toBe(true);
		expect(needsDetails(f({ labelID: 'L-00000001' }))).toBe(true);
		expect(needsDetails(f({ text: 'x' }))).toBe(true);
		expect(needsDetails(f({ who: { kind: 'agent', name: 'a' } }))).toBe(false);
		expect(needsDetails(f({ status: 'open', due: 'week', milestoneID: 'M-00000001' }))).toBe(false);
	});

	it('names only what the active filter needs, so a text search is not blamed on responsibility', () => {
		expect(detailKinds(f({ text: 'login' }))).toEqual(['text']);
		expect(detailKinds(f({ who: { kind: 'me' } }))).toEqual(['who']);
		expect(detailKinds(f({ who: { kind: 'me' }, labelID: 'L-00000001', text: 'x' }))).toEqual(['who', 'label', 'text']);
		expect(detailKinds(f({ who: { kind: 'agent', name: 'a' }, status: 'open' }))).toEqual([]);
	});
});

describe('overview filter: large project', () => {
	// Measurement for the finding "no noticeable wait in a big project" (card 5483B935): 5000 loaded cards, all six dimensions at once, 20 rounds.
	it('filters 5000 cards with every dimension set in well under a frame budget per round', () => {
		const cards = Array.from({ length: 5000 }, (_, i) =>
			facts({ taskID: `t${i}`, assigneeID: i % 3 ? ME : OTHER, status: i % 2 ? 'open' : 'in_progress', labelIDs: new Set([`l${i % 7}`]), due: at(1 + (i % 28), 9), text: [`Karte ${i} Überblick`, `Beschreibung mit Passkey ${i}`, 'Projekt'] })
		);
		const milestone = new Set(cards.filter((_, i) => i % 5 !== 0).map((c) => c.taskID));
		const filter = f({ who: { kind: 'me' }, status: 'open', labelID: 'l3', milestoneID: 'm', due: 'overdue', text: 'uberblick' });
		const started = performance.now();
		let found = 0;
		for (let round = 0; round < 20; round++) found = cards.filter((c) => matches(filter, c, { me: ME, milestoneTasks: milestone, now: NOW })).length;
		const perRound = (performance.now() - started) / 20;
		console.log(`overview filter: 5000 cards, ${found} hits, ${perRound.toFixed(2)} ms per round`);
		expect(found).toBeGreaterThan(0);
		expect(perRound).toBeLessThan(50);
	});
});
