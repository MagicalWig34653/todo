import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandSummary } from '../src/lib/api.js';
import { CONFIRM_MS, COLLAPSE_MS, settle } from '../src/lib/settle.svelte.js';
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
});
