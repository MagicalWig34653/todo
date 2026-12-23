import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import { forgetHandled } from '../src/lib/handled.js';
import { flushViews, forgetViews, openViews, rememberView, seenView, viewStamp, wipeViews, type ViewStore } from '../src/lib/viewCache.js';

describe('last answers of the sub pages (card 0923C344)', () => {
	const list = [{ id: 'a' }];
	beforeEach(() => {
		forgetViews();
		forgetHandled();
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it('returns the answer seen last for its page only', () => {
		expect(seenView('today')).toBeUndefined();
		rememberView('today', list, viewStamp());
		expect(seenView('today')).toBe(list);
		expect(seenView('upcoming')).toBeUndefined();
	});

	it('is emptied for the next account', () => {
		rememberView('today', list, viewStamp());
		forgetViews();
		expect(seenView('today')).toBeUndefined();
	});

	// Card 2ECC9F8C: a page seen before stays on screen after own actions; what the action removed or changed is applied to it.
	const server = (result: unknown) => vi.stubGlobal('fetch', async () => Response.json(result));

	it('keeps the page after an own change, without what was answered', async () => {
		server({ id: 'q1', state: 'answered' });
		rememberView('questions', [{ id: 'q1', state: 'open' }, { id: 'q2', state: 'open' }], viewStamp());
		await api.answerQuestion('q1', 'Ja');
		expect(seenView<{ id: string }[]>('questions')?.map((q) => q.id)).toEqual(['q2']);
	});

	it('takes what was answered out of the device copy at once, so a reload right after cannot show it again', async () => {
		let kept: [string, unknown][] = [];
		const store: ViewStore = { read: async () => kept, write: async (_, e) => void (kept = e), clear: async () => void (kept = []) };
		await openViews('u', store);
		rememberView('questions', [{ id: 'q1', state: 'open' }], viewStamp());
		await flushViews();
		server({ id: 'q1', state: 'answered' });
		await api.answerQuestion('q1', 'Ja');
		await new Promise((r) => setTimeout(r, 20));
		expect(kept).toEqual([['questions', []]]);
	});

	it('shows an own change of a task and drops a deleted one', async () => {
		rememberView('project:p', { tasks: [{ id: 't1', version: 1, title: 'old' }, { id: 't2', version: 1, title: 'two' }] }, viewStamp());
		server({ id: 't1', version: 2, title: 'new' });
		await api.updateTask({ id: 't1', version: 1 } as never, { title: 'new' });
		vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }));
		await api.deleteTask('t2');
		expect(seenView<{ tasks: unknown[] }>('project:p')?.tasks).toEqual([{ id: 't1', version: 2, title: 'new' }]);
	});

	it('does not store an answer whose request started before a change', async () => {
		server({});
		rememberView('today', [{ id: 'kept' }], viewStamp());
		const asked = viewStamp();
		await api.deleteColumn({ id: 'c', version: 1 } as never).catch(() => undefined);
		rememberView('today', list, asked);
		expect(seenView('today')).toEqual([{ id: 'kept' }]);
	});

	it('still shows a page seen long ago', () => {
		vi.useFakeTimers();
		rememberView('today', list, viewStamp());
		vi.advanceTimersByTime(24 * 3600_000);
		expect(seenView('today')).toBe(list);
	});

	it('survives a restart for the same account and is wiped on sign-out', async () => {
		const disk = new Map<string, unknown>();
		const store: ViewStore = {
			read: async (user) => (disk.has(user) ? (disk.get(user) as [string, unknown][]) : []),
			write: async (user, entries) => void disk.set(user, entries),
			clear: async () => disk.clear()
		};
		await openViews('anna', store);
		rememberView('today', list, viewStamp());
		await flushViews();
		forgetViews();
		await openViews('anna', store);
		expect(seenView('today')).toEqual(list);
		// Another account never reads it, and nothing of the first one stays on the device.
		forgetViews();
		await openViews('ben', store);
		expect(seenView('today')).toBeUndefined();
		expect(disk.has('anna')).toBe(false);
		rememberView('today', list, viewStamp());
		await flushViews();
		await wipeViews(store);
		expect(disk.size).toBe(0);
		expect(seenView('today')).toBeUndefined();
	});
});
