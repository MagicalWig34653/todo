import type { createApi } from './api.js';
import type { Area } from './areas.js';
import { MAX_LIST_LIMIT } from './assignment.js';
import { seenView } from './viewCache.js';

/**
 * Pointing at (or touching) an entry of the main navigation starts the reads its first screen needs (card 0923C344), so a
 * first visit does not wait a full round trip after the click. Only "Für dich" has reads of its own: Aufgaben and Projekte
 * show what the workspace holds already. A page seen before is on screen from `viewCache` and needs nothing.
 */
export function primeArea(area: Area, api: Pick<ReturnType<typeof createApi>, 'prime' | 'forYou' | 'forMe' | 'listQuestions' | 'listReviews'>): void {
	if (area !== 'forYou' || seenView('forYou')) return;
	// The view asks for the open questions and reviews only once the first answer is in (a second round trip); they are
	// fetched now with the very same parameters, so that answer is there as well. Unused, they expire after PRIME_TTL_MS.
	api.prime([
		() => api.forYou({ limit: 30 }),
		() => api.forMe(),
		() => api.listQuestions({ state: 'open', limit: MAX_LIST_LIMIT }),
		() => api.listReviews({ state: 'pending', limit: MAX_LIST_LIMIT })
	]);
}
