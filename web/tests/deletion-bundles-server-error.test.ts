import { describe, expect, it } from 'vitest';
import { againText, bundleOutcome, checkedResults, nothingDecidedText, stillOpen, uncheckedText, type DecisionResult, type DeletionBundle } from '../src/lib/deletionBundles.js';

// Card DCF70AB8: after a server error the card says in numbers what ran, and keeps what is still open.
const bundle = { key: 'k', count: 4, reason: 'Veraltet.', items: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: `${id}.png` })) } as DeletionBundle;
const results: DecisionResult[] = [
	{ id: 'a', state: 'executed', code: 'deleted' },
	{ id: 'b', code: 'server_error' },
	{ id: 'c', state: 'executed', code: 'deleted' }
];

describe('a server error while deciding a bundle', () => {
	it('names what was done and what was not, and why', () => {
		expect(bundleOutcome('confirm', results)).toEqual({ tone: 'error', text: '2 gelöscht, 1 nicht ausgeführt: Der Server hatte dabei einen Fehler.' });
	});
	it('keeps everything still open (failed and unticked) as one bundle with its reason', () => {
		expect(stillOpen(bundle, results)).toEqual({ ...bundle, count: 2, items: [bundle.items[1], bundle.items[3]] });
		expect(stillOpen(bundle, [results[0]])).toBeNull();
	});
	it('reads from the requests themselves what a failed call did', () => {
		expect(checkedResults(['a', 'b'], [{ state: 'executed', result: { ok: true, code: 'deleted' } }, { state: 'pending' }])).toEqual([
			{ id: 'a', state: 'executed', code: 'deleted' },
			{ id: 'b', code: 'server_error' }
		]);
	});
	it('says in numbers that nothing ran, and names the button the card really has', () => {
		const start = 'Deine Entscheidung ist nicht durchgegangen: Auf dem Server ist etwas schiefgegangen.';
		const reason = 'Auf dem Server ist etwas schiefgegangen.';
		expect(nothingDecidedText('confirm', reason, 3, 3)).toBe(`${start} Nichts gelöscht, alle 3 sind noch offen. Tippe noch einmal auf „3 löschen“.`);
		expect(nothingDecidedText('reject', reason, 1, 1)).toBe(`${start} Nichts abgelehnt, 1 ist noch offen. Tippe noch einmal auf „Ablehnen“.`);
		expect(nothingDecidedText('reject', reason, 2, 3)).toBe(`${start} Nichts abgelehnt, alle 3 sind noch offen. Tippe noch einmal auf „2 ablehnen“.`);
	});
	it('names the button on the card that stays open', () => {
		expect(againText('confirm', 1, 1)).toBe('Was noch offen ist, steht hier. Tippe noch einmal auf „1 löschen“.');
		expect(againText('reject', 2, 2)).toBe('Was noch offen ist, steht hier. Tippe noch einmal auf „Ablehnen“.');
	});
	it('admits when it cannot check', () => {
		expect(uncheckedText('Auf dem Server ist etwas schiefgegangen.', 3)).toBe('Auf dem Server ist etwas schiefgegangen. Wie viele von 3 schon entschieden sind, lässt sich gerade nicht prüfen. Lade die Seite gleich neu: Was dann noch in der Liste steht, ist offen.');
	});
});
