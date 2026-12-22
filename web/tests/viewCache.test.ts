import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import { forgetViews, MAX_AGE_MS, rememberView, seenView, viewStamp } from '../src/lib/viewCache.js';

describe('last answers of the sub pages (card 0923C344)', () => {
	const list = [{ id: 'a' }];
	beforeEach(() => forgetViews());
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

	it('never plays back an answer from before an own change (card 82DC34E0)', async () => {
		vi.stubGlobal('fetch', async () => Response.json({}));
		rememberView('today', list, viewStamp());
		await api.deleteColumn({ id: 'c', version: 1 } as never).catch(() => undefined);
		expect(seenView('today')).toBeUndefined();
	});

	it('drops an answer whose request started before a change', async () => {
		vi.stubGlobal('fetch', async () => Response.json({}));
		const asked = viewStamp();
		await api.deleteColumn({ id: 'c', version: 1 } as never).catch(() => undefined);
		rememberView('today', list, asked);
		expect(seenView('today')).toBeUndefined();
	});

	it('forgets an old answer', () => {
		vi.useFakeTimers();
		rememberView('today', list, viewStamp());
		vi.advanceTimersByTime(MAX_AGE_MS + 1);
		expect(seenView('today')).toBeUndefined();
	});
});
