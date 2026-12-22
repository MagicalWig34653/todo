import { describe, expect, it } from 'vitest';
import { activeTrigger, applyPick, cardToken, filterCards, filterPeople, parseRefs, plainText, userToken } from '../src/lib/chatRefs';

const A = '0DCBB03D-997B-4C08-80CB-9FBD69226644';
const B = '1ECBB03D-997B-4C08-80CB-9FBD69226655';

describe('parseRefs', () => {
	it('keeps plain text as one segment', () => {
		expect(parseRefs('Hallo Welt')).toEqual([{ kind: 'text', text: 'Hallo Welt' }]);
		expect(parseRefs('')).toEqual([]);
	});
	it('turns card and person tokens into chips with title or name, never the id', () => {
		const segs = parseRefs(`Siehe #[Deploy prüfen](task:${A}) und @[Vaty](user:${B}), danke`);
		expect(segs).toEqual([
			{ kind: 'text', text: 'Siehe ' },
			{ kind: 'card', title: 'Deploy prüfen', id: A },
			{ kind: 'text', text: ' und ' },
			{ kind: 'user', name: 'Vaty', id: B },
			{ kind: 'text', text: ', danke' }
		]);
	});
	it('leaves broken tokens as text', () => {
		for (const broken of [`#[Titel](task:`, `#[Titel]`, `#[](task:${A})`, `#[Titel](task:kurz)`, `@[Name](task:${A})`, `#[Titel](user:${A})`, `#[Titel](task:${A}`, `#[Titel](javascript:alert(1))`]) {
			expect(parseRefs(broken), broken).toEqual([{ kind: 'text', text: broken }]);
		}
	});
	it('handles nested brackets without swallowing text', () => {
		const segs = parseRefs(`#[außen #[innen](task:${A})](task:${B})`);
		expect(segs).toEqual([
			{ kind: 'text', text: '#[außen ' },
			{ kind: 'card', title: 'innen', id: A },
			{ kind: 'text', text: `](task:${B})` }
		]);
	});
	it('never produces markup: html stays inside text or titles', () => {
		const segs = parseRefs(`<img src=x onerror=alert(1)> #[<b>x</b>](task:${A})`);
		expect(segs.every((s) => s.kind === 'text' || s.kind === 'card')).toBe(true);
		expect(segs[0]).toEqual({ kind: 'text', text: '<img src=x onerror=alert(1)> ' });
		expect(segs[1]).toEqual({ kind: 'card', title: '<b>x</b>', id: A });
	});
	it('does not match across lines', () => {
		const text = `#[zwei\nZeilen](task:${A})`;
		expect(parseRefs(text)).toEqual([{ kind: 'text', text }]);
	});
});

describe('tokens', () => {
	it('builds tokens that parse back', () => {
		expect(parseRefs(cardToken('Ein [Titel]', A))).toEqual([{ kind: 'card', title: 'Ein Titel', id: A }]);
		expect(parseRefs(userToken('Vaty\nX', B))).toEqual([{ kind: 'user', name: 'Vaty X', id: B }]);
		expect(cardToken('Chat', A)).toBe(`#[Chat](task:${A})`);
		expect(userToken('Lino', B)).toBe(`@[Lino](user:${B})`);
	});
	it('plainText shows titles and names for previews', () => {
		expect(plainText(`Bitte #[Deploy](task:${A}) ansehen @[Vaty](user:${B})`)).toBe('Bitte #Deploy ansehen @Vaty');
	});
});

describe('trigger and picking', () => {
	it('finds # and @ at the start or after a blank', () => {
		expect(activeTrigger('#dep', 4)).toEqual({ kind: 'card', query: 'dep', start: 0, end: 4 });
		expect(activeTrigger('Hallo @Va', 9)).toEqual({ kind: 'user', query: 'Va', start: 6, end: 9 });
		expect(activeTrigger('Hallo @', 7)).toEqual({ kind: 'user', query: '', start: 6, end: 7 });
	});
	it('ignores mid-word characters, finished tokens and other lines', () => {
		expect(activeTrigger('mail@host', 9)).toBeNull();
		expect(activeTrigger('Ticket#12', 9)).toBeNull();
		expect(activeTrigger(`#[Chat](task:${A}) `, 15 + A.length)).toBeNull();
		expect(activeTrigger('#abc\nnächste', 12)).toBeNull();
		expect(activeTrigger('Nichts', 6)).toBeNull();
	});
	it('replaces the typed query with the token and a blank', () => {
		const trig = activeTrigger('Siehe #dep weiter', 10)!;
		const out = applyPick('Siehe #dep weiter', trig, cardToken('Deploy', A));
		// The blank behind the token is not doubled when one follows already.
		expect(out.text).toBe(`Siehe #[Deploy](task:${A}) weiter`);
		expect(out.caret).toBe(`Siehe #[Deploy](task:${A}) `.length);
		const end = activeTrigger('Hi @Va', 6)!;
		expect(applyPick('Hi @Va', end, userToken('Vaty', B))).toEqual({ text: `Hi @[Vaty](user:${B}) `, caret: `Hi @[Vaty](user:${B}) `.length });
	});
	it('filters cards by title and people by name, case-insensitive, capped', () => {
		const cards = [{ id: '1', title: 'Deploy prüfen' }, { id: '2', title: 'Chat bauen' }, { id: '3', title: 'deploy-Knopf' }];
		expect(filterCards(cards, 'DEP').map((c) => c.id)).toEqual(['1', '3']);
		expect(filterCards(cards, '', 2)).toHaveLength(2);
		expect(filterCards(cards, 'zzz')).toEqual([]);
		const people = [{ userID: 'u1', displayName: 'Vaty' }, { userID: 'u2', displayName: 'Lino' }];
		expect(filterPeople(people, 'va').map((p) => p.userID)).toEqual(['u1']);
	});
});
