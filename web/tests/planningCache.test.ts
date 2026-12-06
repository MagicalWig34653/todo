import { describe, expect, it } from 'vitest';
import { forgetPlanning, rememberPlanning, seenPlanning } from '../src/lib/planningCache.js';
import type { PlanningTask } from '../src/lib/api.js';

describe('planning list cache (card 0923C344)', () => {
	const list = [{ task: { id: 'a' } }] as unknown as PlanningTask[];
	it('returns the list seen last for its segment only', () => {
		forgetPlanning();
		expect(seenPlanning('today')).toBeUndefined();
		rememberPlanning('today', list);
		expect(seenPlanning('today')).toBe(list);
		expect(seenPlanning('upcoming')).toBeUndefined();
	});
	it('is emptied for the next account', () => {
		rememberPlanning('today', list);
		forgetPlanning();
		expect(seenPlanning('today')).toBeUndefined();
	});
});
