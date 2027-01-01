import type { createApi } from './api.js';
import { mergeLayout } from './dashboard.js';
import { mergeFirstPage } from './forYou.js';
import { browserTimeZone } from './planning.js';
import { theme } from './theme.svelte.js';
import { readDashboardCenter, readDashboardFeed, readDashboardNeeds, readForYou, readProgressCounts, type ForYouShown } from './pageReads.js';
import { readSinceStart, rememberView, viewStamp } from './viewCache.js';

/** How long the first screen is left alone after its last answer before the other pages are read. */
export const PRELOAD_PAUSE_MS = 1_500;

/**
 * Reads the main pages once, after the app start and while nothing else is going on, into `viewCache`: the first call of
 * a page shows content at once like every later one (card 2ECC9F8C). A page read since the start is left alone; a
 * last state from the device is read anew, or the first call would show it and then change under the person's eyes. `current` says
 * whether the account that asked is still signed in; an answer that arrives later belongs to nobody and is dropped.
 */
export async function preloadPages(api: ReturnType<typeof createApi>, current: () => boolean): Promise<void> {
	async function keep(key: string, read: () => Promise<unknown>): Promise<void> {
		if (!current() || readSinceStart(key)) return;
		const stamp = viewStamp();
		try {
			const value = await read();
			if (current()) rememberView(key, value, stamp);
		} catch {
			/* the page reads it itself on its first call and says there what went wrong */
		}
	}
	await Promise.all([
		keep('forYou', async (): Promise<ForYouShown> => {
			const listed = !theme.decisionStack;
			const { page, own, failure, questions, reviews } = await readForYou(api, { lists: listed });
			if (failure) throw failure;
			return {
				needs: page.needsYou, needsTotal: page.needsYouTotal, cutPlans: page.cutPlans ?? [], confirmations: page.confirmations ?? [], bundles: page.confirmationBundles ?? [],
				accessRequests: page.accessRequests ?? [], posts: mergeFirstPage([], page.posts).posts, next: page.nextCursor ?? null, mine: own ?? null, questions, reviews, listed
			};
		}),
		...(theme.decisionStack ? [keep('stack:all', () => api.decisionStack())] : []),
		keep('now', async () => ({ data: await api.overviewNow(), at: Date.now() })),
		keep('seats', async () => ({ data: await api.seats(), at: Date.now() })),
		keep('dashboard', () => readDashboardCenter(api)),
		keep('dashboard:feed', () => readDashboardFeed(api)),
		keep('dashboard:needs', () => readDashboardNeeds(api)),
		keep('dashboard:system', async () => ({ data: await api.systemStatus(), at: Date.now() })),
		keep('dashboard:layout', async () => mergeLayout((await api.getPreferences()).dashboard?.widgets)),
		keep('planning:today', () => api.today(browserTimeZone())),
		keep('projects:progress', () => readProgressCounts(api))
	]);
}
