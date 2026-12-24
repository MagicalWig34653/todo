import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preloadPages } from '../src/lib/pagePreload.js';
import { forgetViews, rememberView, seenView, viewStamp } from '../src/lib/viewCache.js';

// Card 2ECC9F8C: the main pages are read once after the app start, so their first call shows content at once.
const api = () => ({
	forYou: vi.fn(async () => ({ needsYou: [], needsYouTotal: 0, posts: [] })),
	forMe: vi.fn(async () => ({ tasks: [] })),
	listQuestions: vi.fn(async () => []),
	listReviews: vi.fn(async () => []),
	overviewNow: vi.fn(async () => ({ projects: [] })),
	seats: vi.fn(async () => ({ serverTime: '', snapshot: null })),
	commandCenter: vi.fn(async () => ({ summary: {} })),
	feed: vi.fn(async () => ({ items: [] })),
	getPreferences: vi.fn(async () => ({})),
	today: vi.fn(async () => []),
	listTasks: vi.fn(async () => [{ projectID: 'p', status: 'done' }, { projectID: 'p', status: 'open' }])
});
const KEYS = ['forYou', 'now', 'seats', 'dashboard', 'dashboard:feed', 'dashboard:needs', 'dashboard:layout', 'planning:today', 'projects:progress'];
const use = (a: ReturnType<typeof api>, current = () => true) => preloadPages(a as never, current);

beforeEach(() => forgetViews());

describe('reading the main pages ahead', () => {
	it('keeps what every main page shows on its first call', async () => {
		await use(api());
		for (const key of KEYS) expect(seenView(key), key).toBeDefined();
		expect(seenView('projects:progress')).toEqual({ p: { done: 1, total: 2 } });
	});

	it('does not read a page that was already seen', async () => {
		const a = api();
		rememberView('now', { data: { projects: [] }, at: 1 }, viewStamp());
		await use(a);
		expect(a.overviewNow).not.toHaveBeenCalled();
	});

	it('keeps nothing once another account is signed in', async () => {
		let same = true;
		const a = api();
		a.overviewNow.mockImplementation(async () => {
			same = false;
			return { projects: [] };
		});
		await use(a, () => same);
		expect(seenView('now')).toBeUndefined();
	});

	it('goes on when one page cannot be read', async () => {
		const a = api();
		a.overviewNow.mockRejectedValue(new Error('offline'));
		await use(a);
		expect(seenView('forYou')).toBeDefined();
		expect(seenView('now')).toBeUndefined();
	});
});
