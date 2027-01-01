import type { createApi, FeedItem, ForMe, Question, Review, Task } from './api.js';
import { MAX_LIST_LIMIT, settleForMe } from './assignment.js';
import type { ForYouNeed, ForYouPage } from './forYou.js';
import type { DeletionBundle } from './deletionBundles.js';

/**
 * What the first screen of a main page reads, shared by the page and by the read ahead after the app start
 * (`pagePreload`), so both keep the very same thing under the same key (card 2ECC9F8C).
 */
type Api = ReturnType<typeof createApi>;

/**
 * "Für dich": the feed and what is mine first. The list also needs the open questions and reviews behind the feed's cards;
 * the decision stack reads its entries itself (`lists: false`).
 */
export async function readForYou(api: Pick<Api, 'forYou' | 'forMe' | 'listQuestions' | 'listReviews'>, { lists, fallback = { questions: [], reviews: [] } }: { lists: boolean; fallback?: { questions: Question[]; reviews: Review[] } }) {
	const [page, { own, failure }] = await Promise.all([api.forYou({ limit: 30 }), settleForMe(api.forMe())]);
	const needsKind = (kind: string) => lists && page.needsYou.some((n) => n.kind === kind);
	// Loaded before the cards are shown, so a decision somebody else has to take never flashes up.
	const [questions, reviews] = await Promise.all([
		needsKind('question') ? api.listQuestions({ state: 'open', limit: MAX_LIST_LIMIT }).catch(() => fallback.questions) : [],
		needsKind('review') ? api.listReviews({ state: 'pending', limit: MAX_LIST_LIMIT }).catch(() => fallback.reviews) : []
	]);
	return { page, own, failure, questions, reviews };
}

/** What "Für dich" keeps of its last visit. */
export type ForYouShown = {
	needs: ForYouNeed[]; needsTotal: number; cutPlans: ForYouNeed[]; confirmations: NonNullable<ForYouPage['confirmations']>; bundles: DeletionBundle[];
	accessRequests: NonNullable<ForYouPage['accessRequests']>; posts: ForYouPage['posts']; next: string | null; mine: ForMe | null;
	/** Only filled while the list was shown (`listed`). */
	questions: Question[]; reviews: Review[]; listed: boolean;
};

export const readDashboardCenter = (api: Pick<Api, 'commandCenter'>) =>
	api.commandCenter({ scope: 'account', dashboard: true, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, updatesLimit: 0, laneLimit: 1 });
export const readDashboardFeed = async (api: Pick<Api, 'feed'>): Promise<FeedItem[]> => (await api.feed({ before: null, limit: 4 })).items;
export const readDashboardNeeds = async (api: Pick<Api, 'forYou'>): Promise<ForYouNeed[]> =>
	(await api.forYou({ limit: 30 })).needsYou.filter((n) => (n.kind === 'question' || n.kind === 'review') && n.concernsMe !== false);

/** Done and all tasks per project. */
export type ProgressCounts = Record<string, { done: number; total: number }>;
export async function readProgressCounts(api: Pick<Api, 'listTasks'>): Promise<ProgressCounts> {
	const next: ProgressCounts = {};
	for (const x of (await api.listTasks(undefined, false, { compact: true })) as Task[]) {
		const c = (next[x.projectID] ??= { done: 0, total: 0 });
		c.total++;
		if (x.status === 'done') c.done++;
	}
	return next;
}
