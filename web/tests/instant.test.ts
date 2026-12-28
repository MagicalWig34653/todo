// @vitest-environment happy-dom
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/lib/api.js';
import { instant } from '../src/lib/instant.svelte.js';
import { notice } from '../src/lib/notice.svelte.js';
import { watched } from './support/reactive.svelte.js';

// Card AC2D6402: a tap shows its result at once; a refusal takes back only this entry and keeps the text.
type Row = { id: string; done: boolean; title?: string };
const rows: Row[] = [{ id: 'a', done: false }, { id: 'b', done: false }];
const tick = (id: string) => (list: Row[]) => list.map((r) => (r.id === id ? { ...r, done: true } : r));
/** A request that is answered when the test says so. */
function held<T>() {
	let yes!: (v: T) => void, no!: (e: unknown) => void;
	const answer = new Promise<T>((a, b) => ([yes, no] = [a, b]));
	return { answer, yes, no };
}
const refusal = () => new ApiError(403, 'forbidden');

describe('instant', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => {
		instant.reset();
		notice.clear();
		vi.useRealTimers();
	});

	it('shows the change before the server answered, and nothing else under other keys', () => {
		void instant.run('list', { what: 'A', patch: tick('a'), send: () => new Promise(() => {}) });
		expect(instant.show('list', rows).map((r) => r.done)).toEqual([true, false]);
		expect(instant.show('other', rows)).toBe(rows);
	});

	it('a refusal takes back only its own entry and names it', async () => {
		const a = held<void>(), b = held<void>();
		const first = instant.run('list', { what: 'Milch kaufen', queue: 'a', patch: tick('a'), send: () => a.answer });
		void instant.run('list', { what: 'Brot kaufen', queue: 'b', patch: tick('b'), send: () => b.answer });
		a.no(refusal());
		expect(await first).toBe(false);
		expect(instant.show('list', rows).map((r) => r.done)).toEqual([false, true]);
		expect(notice.text).toContain('„Milch kaufen“ wurde nicht gespeichert.');
		expect(notice.text).not.toContain('Brot');
	});

	it('several refusals close together are one message with all names', async () => {
		const send = () => Promise.reject(refusal());
		await instant.run('list', { what: 'Eins', patch: tick('a'), send });
		await instant.run('list', { what: 'Zwei', patch: tick('b'), send });
		expect(notice.text).toContain('„Eins“, „Zwei“');
		await vi.advanceTimersByTimeAsync(6_000);
		await instant.run('list', { what: 'Drei', patch: tick('b'), send });
		expect(notice.text).not.toContain('Eins');
	});

	it('leaving the page asks while a change is on its way or refused text is waiting, not otherwise', async () => {
		const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
		expect(asks()).toBe(false);
		const a = held<void>();
		const saved = instant.run('list', { what: 'A', patch: tick('a'), send: () => a.answer });
		expect(asks()).toBe(true);
		a.yes();
		await saved;
		expect(asks()).toBe(false);
		await instant.run('list', { what: 'A', patch: tick('a'), send: () => Promise.reject(refusal()), text: { key: 'comment', value: 'Text' } });
		expect(asks()).toBe(true);
		instant.take('comment');
		expect(asks()).toBe(false);
	});

	it('refused text is kept until a field takes it, each on its own, and survives a reload', async () => {
		instant.open('me');
		const send = () => Promise.reject(refusal());
		await instant.run('list', { what: 'x', patch: tick('a'), send, text: { key: 'comment', value: 'Erster' } });
		await instant.run('list', { what: 'x', patch: tick('a'), send, text: { key: 'comment', value: 'Zweiter' } });
		const kept = () => instant.unsent('comment').map((u) => u.text);
		expect(kept()).toEqual(['Erster', 'Zweiter']);
		instant.reset();
		expect(kept()).toEqual([]);
		instant.open('somebody else');
		expect(kept()).toEqual([]);
		instant.reset();
		instant.open('me');
		expect(kept()).toEqual(['Erster', 'Zweiter']);
		expect(instant.take('comment')).toBe('Zweiter');
		expect(instant.take('comment', 'Erster')).toBe('Erster');
		expect(kept()).toEqual([]);
	});

	it('sends the changes of one queue one after the other, others side by side', async () => {
		const sent: string[] = [];
		const a = held<void>();
		void instant.run('list', { what: '1', queue: 'a', patch: tick('a'), send: () => (sent.push('a1'), a.answer) });
		void instant.run('list', { what: '2', queue: 'a', patch: tick('a'), send: async () => void sent.push('a2') });
		void instant.run('list', { what: '3', queue: 'b', patch: tick('b'), send: async () => void sent.push('b1') });
		await vi.advanceTimersByTimeAsync(0);
		expect(sent).toEqual(['a1', 'b1']);
		a.yes();
		await vi.advanceTimersByTimeAsync(0);
		expect(sent).toEqual(['a1', 'b1', 'a2']);
	});

	it('the next change of a queue goes out also after a refused one', async () => {
		const sent: number[] = [];
		void instant.run('list', { what: '1', patch: tick('a'), send: () => Promise.reject(refusal()) });
		expect(await instant.run('list', { what: '2', patch: tick('b'), send: async () => void sent.push(2) })).toBe(true);
		expect(sent).toEqual([2]);
	});

	it('takes the answer into the base in the moment the change is dropped', async () => {
		let base = rows;
		await instant.run<Row[], Row>('list', { what: 'A', patch: tick('a'), send: async () => ({ id: 'a', done: true, title: 'vom Server' }), adopt: (r) => (base = base.map((x) => (x.id === r.id ? r : x))) });
		expect(instant.show('list', base)).toBe(base);
		expect(base[0].title).toBe('vom Server');
	});

	it('a saved change stays until the list was read again; each list is read once for many changes', async () => {
		let base = rows;
		const read = held<void>();
		const refresh = vi.fn(async () => {
			await read.answer;
			base = tick('b')(tick('a')(rows));
		});
		const both = Promise.all(['a', 'b'].map((id) => instant.run('list', { what: id, queue: id, patch: tick(id), send: async () => undefined, refresh: [refresh] })));
		await both;
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(instant.show('list', base).map((r) => r.done)).toEqual([true, true]);
		read.yes();
		await vi.advanceTimersByTimeAsync(0);
		expect(instant.show('list', base)).toBe(base);
		expect(base.map((r) => r.done)).toEqual([true, true]);
	});

	it('a failed reload is no message; it is tried once more and the change stays until then', async () => {
		const refresh = vi.fn(() => Promise.reject(new ApiError(503, 'x')));
		await instant.run('list', { what: 'A', patch: tick('a'), send: async () => undefined, refresh: [refresh] });
		await vi.advanceTimersByTimeAsync(1_000);
		expect(instant.show('list', rows)[0].done).toBe(true);
		await vi.advanceTimersByTimeAsync(3_000);
		expect(refresh).toHaveBeenCalledTimes(2);
		expect(notice.text).toBeNull();
	});

	it('after an account change nothing of the old account arrives', async () => {
		const a = held<Row>();
		const adopt = vi.fn();
		const run = instant.run<Row[], Row>('list', { what: 'A', patch: tick('a'), send: () => a.answer, adopt, text: { key: 'k', value: 'geheim' } });
		await vi.advanceTimersByTimeAsync(0);
		instant.reset();
		a.no(refusal());
		expect(await run).toBe(false);
		expect(adopt).not.toHaveBeenCalled();
		expect(notice.text).toBeNull();
		expect(instant.unsent('k')).toEqual([]);
	});

	it('is reactive: what shows the key follows each change', () => {
		const { seen, stop } = watched(() => instant.show('list', rows)[0].done);
		flushSync();
		void instant.run('list', { what: 'A', patch: tick('a'), send: () => new Promise(() => {}) });
		flushSync();
		stop();
		expect(seen).toEqual([false, true]);
	});

	// The server may have saved although no answer came (card AC2D6402): never claim "not saved", never make it twice.
	const lost = () => Promise.reject(new ApiError(0, 'network'));
	const made = (id: string, title: string) => ({ id, title, createdAt: new Date().toISOString() });
	const offline = () => Promise.reject(new ApiError(0, 'network'));
	const entry = (list: () => Promise<{ id: string; title: string; createdAt?: string }[]>, send: () => Promise<unknown> = lost) =>
		instant.run('list', { what: 'Hallo', patch: tick('a'), send, text: { key: 'comment', value: 'Hallo' }, created: { title: 'Hallo', known: ['old'], list } });

	it('a lost answer for an entry the server has counts as saved: no message, no kept text', async () => {
		expect(await entry(async () => [made('old', 'Hallo'), made('new', 'Hallo')])).toBe(true);
		expect(notice.text).toBeFalsy();
		expect(instant.unsent('comment')).toEqual([]);
	});

	it('a lost answer for an entry the server does not have is "not saved", the text is kept', async () => {
		expect(await entry(async () => [made('old', 'Hallo'), { id: 'x', title: 'Hallo', createdAt: '2000-01-01T00:00:00Z' }])).toBe(false);
		expect(notice.text).toContain('wurde nicht gespeichert');
		expect(instant.unsent('comment')[0].unsure).toBeFalsy();
	});

	it('when the server cannot be asked, it is "unclear", and sending again does not make a second entry', async () => {
		instant.open('me');
		expect(await entry(offline)).toBe(false);
		expect(notice.text).toContain('Unklar, ob „Hallo“ gespeichert wurde.');
		expect(notice.text).not.toContain('nicht gespeichert');
		expect(instant.unsent('comment')[0].unsure).toBe(true);
		// After a reload as well: the field takes the text and sends it again.
		instant.reset();
		instant.open('me');
		instant.take('comment');
		const send = vi.fn(lost);
		expect(await entry(async () => [made('new', 'Hallo')], send)).toBe(true);
		expect(send).not.toHaveBeenCalled();
		localStorage.clear();
	});

	it('still offline at the second try: nothing is sent, it stays unclear', async () => {
		await entry(offline);
		instant.take('comment');
		const send = vi.fn(lost);
		expect(await entry(offline, send)).toBe(false);
		expect(send).not.toHaveBeenCalled();
		expect(instant.unsent('comment')[0].unsure).toBe(true);
	});

	it('a discarded unclear text is new when typed again', async () => {
		await entry(offline);
		instant.discard('comment', 'Hallo');
		const send = vi.fn(async () => undefined);
		await entry(async () => [made('new', 'Hallo')], send);
		expect(send).toHaveBeenCalled();
	});

	it('a change without a new entry whose answer is lost is "unclear" too', async () => {
		await instant.run('list', { what: 'Milch', patch: tick('a'), send: lost });
		expect(notice.text).toContain('Unklar, ob „Milch“ gespeichert wurde.');
	});
});
