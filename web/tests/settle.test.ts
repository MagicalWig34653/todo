import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLLAPSE_MS, CONFIRM_MS, HOLD_MS, settle } from '../src/lib/settle.svelte.js';

// Card E6895483: optimistic answer, collapse after the confirmation, rollback on failure.
describe('settle', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('confirms at once, collapses after the confirmation and resolves only after the collapse', async () => {
		let answer!: (ok: boolean) => void;
		const run = settle.run('question:a', 'Beantwortet', () => new Promise<boolean>((r) => (answer = r)));
		let done = false;
		void run.then(() => (done = true));
		expect(settle.status(['question:a'])).toBe('Beantwortet');
		expect(settle.gone(['question:a'])).toBe(false);
		await vi.advanceTimersByTimeAsync(CONFIRM_MS);
		// The server has not answered yet: the card is already collapsing (optimistic).
		expect(settle.gone(['other', 'question:a'])).toBe(true);
		answer(true);
		await vi.advanceTimersByTimeAsync(COLLAPSE_MS - 1);
		expect(done).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(await run).toBe(true);
		// Stays hidden until the list reloaded, and a while longer (card 82DC34E0): an older state elsewhere cannot bring it back.
		expect(settle.gone(['question:a'])).toBe(true);
		settle.release('question:a');
		expect(settle.gone(['question:a'])).toBe(true);
		await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
		expect(settle.gone(['question:a'])).toBe(true);
		await vi.advanceTimersByTimeAsync(1);
		expect(settle.status(['question:a'])).toBeNull();
	});

	it('goneAfter counts only entries done after a counter was asked for (card 82DC34E0)', async () => {
		const asked = Date.now();
		await vi.advanceTimersByTimeAsync(1);
		const run = settle.run('question:g', 'Beantwortet', async () => true);
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		expect(await run).toBe(true);
		expect(settle.goneAfter('question:', asked)).toBe(1);
		expect(settle.goneAfter('review:', asked)).toBe(0);
		// A counter asked after the answer already leaves it out: nothing to take off.
		expect(settle.goneAfter('question:', Date.now())).toBe(0);
		settle.forget('question:g');
		expect(settle.goneAfter('question:', asked)).toBe(0);
	});

	it('goneAfter counts from the tap: a fast server already left the entry out of a counter asked before the collapse', async () => {
		const run = settle.run('question:f', 'Beantwortet', async () => true);
		// The server answered in a few ms; the live refresh asks for the counter 100 ms after the tap, before the collapse.
		await vi.advanceTimersByTimeAsync(100);
		const askedBetween = Date.now();
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		expect(await run).toBe(true);
		expect(settle.goneAfter('question:', askedBetween)).toBe(0);
		settle.forget('question:f');
	});

	it('goneProjects names the project of each done entry, so its mark in the sidebar drops too (card 2ECC9F8C)', async () => {
		const asked = Date.now();
		await vi.advanceTimersByTimeAsync(1);
		const run = settle.run('question:p', 'Beantwortet', async () => true, undefined, 'project1');
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		expect(await run).toBe(true);
		expect(settle.goneProjects('question:', asked)).toEqual(['project1']);
		expect(settle.goneProjects('question:', Date.now())).toEqual([]);
		settle.forget('question:p');
	});

	it('holds a done entry while a dialog is open: the list behind reloads only after it closes (card 82DC34E0)', async () => {
		let open = true;
		vi.stubGlobal('document', { querySelector: (sel: string) => (open && sel.includes('dialog') ? {} : null) });
		try {
			const run = settle.run('question:d', 'Beantwortet', async () => true);
			await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
			expect(await run).toBe(true);
			settle.release('question:d');
			await vi.advanceTimersByTimeAsync(HOLD_MS * 3);
			expect(settle.gone(['question:d'])).toBe(true);
			open = false;
			await vi.advanceTimersByTimeAsync(HOLD_MS - 1);
			expect(settle.gone(['question:d'])).toBe(true);
			await vi.advanceTimersByTimeAsync(1000);
			expect(settle.gone(['question:d'])).toBe(false);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('forget shows a done entry again at once (an undone decision)', async () => {
		const run = settle.run('review:u', 'Freigegeben', async () => true);
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		expect(await run).toBe(true);
		settle.release('review:u');
		settle.forget('review:u');
		expect(settle.status(['review:u'])).toBeNull();
		expect(settle.gone(['review:u'])).toBe(false);
	});

	it('rolls back after a failure that comes after the collapse', async () => {
		let answer!: (ok: boolean) => void;
		const run = settle.run('review:b', 'Freigegeben', () => new Promise<boolean>((r) => (answer = r)));
		await vi.advanceTimersByTimeAsync(CONFIRM_MS);
		expect(settle.gone(['review:b'])).toBe(true);
		answer(false);
		expect(await run).toBe(false);
		expect(settle.gone(['review:b'])).toBe(false);
		expect(settle.status(['review:b'])).toBeNull();
	});

	it('never collapses when the request fails during the confirmation', async () => {
		const run = settle.run('need:c', 'Erledigt', async () => false);
		await vi.advanceTimersByTimeAsync(CONFIRM_MS);
		expect(await run).toBe(false);
		expect(settle.gone(['need:c'])).toBe(false);
		expect(settle.status(['need:c'])).toBeNull();
	});

	it('ignores a second run for a key that is still settling', async () => {
		const first = settle.run('question:d', 'Eins', () => new Promise<boolean>(() => {}));
		expect(await settle.run('question:d', 'Zwei', async () => true)).toBe(false);
		expect(settle.status(['question:d'])).toBe('Eins');
		settle.release('question:d');
		void first;
	});
});
