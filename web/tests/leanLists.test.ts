import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Card 39D94974: the account-wide list travels without descriptions and old finished cards, and nothing is asked twice. */
describe('lean lists and no duplicate reads', () => {
	let asked: string[];
	const path = (p: string) => asked.filter((x) => x.startsWith(p));
	beforeEach(() => {
		vi.resetModules();
		asked = [];
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
		vi.stubGlobal('fetch', async (url: string) => {
			asked.push(url);
			const body = url.startsWith('/v1/command-center') ? { summary: { openQuestions: 1, pendingReviews: 0 } }
				: /\/(prefs|labels|filters)|unread/.test(url) ? { items: [], projects: [] } : [];
			return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
	});
	const load = async () => (await import('../src/lib/workspace.svelte')).workspace;

	it('asks for the account-wide cards without descriptions and with few finished ones, everywhere the same way', async () => {
		const workspace = await load();
		workspace.primeTasks();
		await workspace.reloadTasks();
		expect(path('/v1/tasks'), 'the early read and the first reader share one request').toEqual(['/v1/tasks?compact=true&doneLimit=200']);
		await workspace.refreshLive();
		expect(new Set(path('/v1/tasks')).size).toBe(1);
	});

	it('leaves the counters to the start page while it reads them anyway', async () => {
		const workspace = await load();
		let read = 0;
		const stop = workspace.feedAttention(async () => void read++);
		await workspace.refreshLive();
		expect(path('/v1/command-center')).toEqual([]);
		expect(read).toBe(0);
		await workspace.reloadAttention();
		expect(read, '"Neu laden" and deploy answers reach the reader of the page').toBe(1);
		expect(path('/v1/command-center')).toEqual([]);
		stop();
		await workspace.refreshLive();
		expect(path('/v1/command-center')).toHaveLength(1);
	});

	it('does not read a planning list again for cards that were asked for in the same round', async () => {
		const { sameRound } = await import('../src/lib/planning');
		const read = (at: number, writes = 0) => ({ at, writes });
		expect(sameRound(read(1000), read(1000))).toBe(true);
		expect(sameRound(read(1000), read(1200))).toBe(true);
		expect(sameRound(read(1000), read(5000)), 'cards asked for later may carry a change').toBe(false);
		expect(sameRound(read(5000), read(1000)), 'the list is newer than the cards').toBe(true);
		expect(sameRound(read(1000, 3), read(1200, 4)), 'an own change in between').toBe(false);
	});

	it('counters of the account before are not taken over after a sign-out', async () => {
		const workspace = await load();
		const take = workspace.attentionReader();
		workspace.reset();
		take({ openQuestions: 7, pendingReviews: 0 } as never);
		expect(workspace.attention).toBeNull();
		take(null);
		expect(workspace.attentionStale).toBe(false);
		workspace.attentionReader()({ openQuestions: 2, pendingReviews: 0 } as never);
		expect(workspace.attention?.openQuestions).toBe(2);
	});

	it('pages that count or search finished cards ask for all of them', () => {
		// "Projekte" counts through `pageReads`, shared with the read ahead after the app start.
		for (const name of ['pageReads.ts', 'components/SearchView.svelte']) {
			const text = readFileSync(new URL(`../src/lib/${name}`, import.meta.url), 'utf8');
			expect(text, name).toContain('api.listTasks(undefined, false, { compact: true })');
		}
	});
});
