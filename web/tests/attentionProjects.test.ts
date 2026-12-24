import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandSummary } from '../src/lib/api.js';
import { CONFIRM_MS, COLLAPSE_MS, HOLD_MS, settle } from '../src/lib/settle.svelte.js';
import { forgetViews, seenView } from '../src/lib/viewCache.js';
import { workspace } from '../src/lib/workspace.svelte.js';

// Card 2ECC9F8C: an answered question leaves the mark of its project at once, not with the next reload of the counters.
describe('sidebar counters after answering', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('takes it off the project as well as off the total', async () => {
		workspace.setAttention({ openQuestions: 3, pendingReviews: 0, concerningByProject: [{ projectID: 'p1', questions: 3, reviews: 0, blocking: 1 }] } as unknown as CommandSummary);
		await vi.advanceTimersByTimeAsync(1);
		const run = settle.run('question:x', 'Beantwortet', async () => true, undefined, 'p1');
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		await run;
		expect(workspace.attention?.openQuestions).toBe(2);
		expect(workspace.attention?.concerningByProject?.[0].questions).toBe(2);
		settle.forget('question:x');
		workspace.setAttention(null);
	});

	it('stays off after the hold, and in the copy a reload starts from', async () => {
		forgetViews();
		workspace.projectsLoaded = workspace.tasksLoaded = true;
		workspace.setAttention({ openQuestions: 3, pendingReviews: 0, concerningByProject: [{ projectID: 'p1', questions: 3, reviews: 0, blocking: 0 }] } as unknown as CommandSummary);
		await vi.advanceTimersByTimeAsync(1);
		const run = settle.run('question:y', 'Beantwortet', async () => true, undefined, 'p1');
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		await run;
		settle.release('question:y');
		await vi.advanceTimersByTimeAsync(HOLD_MS + 1);
		expect(workspace.attention?.openQuestions).toBe(2);
		const saved = seenView<{ attention: CommandSummary }>('workspace')?.attention;
		expect([saved?.openQuestions, saved?.concerningByProject?.[0].questions]).toEqual([2, 2]);
		workspace.setAttention(null);
		workspace.projectsLoaded = workspace.tasksLoaded = false;
	});

	// Counters asked while an answer was on its way may or may not contain it: taking it off again counted it twice.
	const counters = (n: number) => ({ openQuestions: n, pendingReviews: 0, concerningByProject: [{ projectID: 'p1', questions: n, reviews: 0, blocking: 0 }] }) as unknown as CommandSummary;
	const shown = () => [workspace.attention?.openQuestions, workspace.attention?.concerningByProject?.[0].questions];

	it.each([
		['asked before the tap, served after the answer', true, 5],
		['asked between tap and confirmation, served before the answer', false, 6]
	])('counts an answer once: %s', async (_name, beforeTap, served) => {
		workspace.setAttention(counters(6));
		await vi.advanceTimersByTimeAsync(1);
		const early = beforeTap ? workspace.attentionReader() : null;
		await vi.advanceTimersByTimeAsync(1);
		let confirm = (_ok: boolean) => {};
		const run = settle.run(`question:once-${beforeTap}`, 'Beantwortet', () => new Promise<boolean>((r) => (confirm = r)), undefined, 'p1');
		await vi.advanceTimersByTimeAsync(1);
		const take = early ?? workspace.attentionReader();
		await vi.advanceTimersByTimeAsync(CONFIRM_MS + COLLAPSE_MS);
		expect(shown()).toEqual([5, 5]);
		take(counters(served));
		expect(shown()).toEqual([5, 5]);
		confirm(true);
		await vi.advanceTimersByTimeAsync(COLLAPSE_MS);
		await run;
		expect(shown()).toEqual([5, 5]);
		// Asked after the confirmation: the server's number as it is.
		await vi.advanceTimersByTimeAsync(1);
		workspace.attentionReader()(counters(5));
		expect(shown()).toEqual([5, 5]);
		settle.forget(`question:once-${beforeTap}`);
		workspace.setAttention(null);
	});
});
