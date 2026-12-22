import { describe, expect, it } from 'vitest';
import { createApi } from '../src/lib/api.js';
import { primeArea } from '../src/lib/areaPrime.js';
import { MAX_LIST_LIMIT } from '../src/lib/assignment.js';
import { forgetViews, rememberView, viewStamp } from '../src/lib/viewCache.js';

// Card 0923C344: the first visit of "Für dich" waited a full round trip. Pointing at the entry starts the reads.
function server() {
	const urls: string[] = [];
	const fetchFn = async (url: string) => {
		urls.push(url);
		const body = url.includes('/for-me') ? {} : { needsYou: [], items: [] };
		return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
	};
	return { urls, api: createApi(fetchFn as never) };
}

describe('primeArea', () => {
	it('starts the reads of Für dich, and the view takes them instead of asking again', async () => {
		forgetViews();
		const s = server();
		primeArea('forYou', s.api);
		await new Promise((r) => setTimeout(r, 10));
		expect(s.urls.filter((u) => u.includes('/for-me')).length).toBe(1);
		const before = s.urls.length;
		await s.api.forMe();
		await s.api.listQuestions({ state: 'open', limit: MAX_LIST_LIMIT });
		await s.api.listReviews({ state: 'pending', limit: MAX_LIST_LIMIT });
		expect(s.urls.length).toBe(before);
		expect(before).toBe(4);
	});
	it('does nothing for a page that is already on screen from the last visit', async () => {
		forgetViews();
		rememberView('forYou', {}, viewStamp());
		const s = server();
		primeArea('forYou', s.api);
		await new Promise((r) => setTimeout(r, 10));
		expect(s.urls).toEqual([]);
	});
	it('does nothing for areas whose data is already loaded', async () => {
		const s = server();
		primeArea('tasks', s.api);
		await new Promise((r) => setTimeout(r, 10));
		expect(s.urls).toEqual([]);
	});
});
