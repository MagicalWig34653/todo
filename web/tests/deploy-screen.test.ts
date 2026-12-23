import { describe, expect, it } from 'vitest';
import { differenceBars, shownState } from '#lib/deploy.js';

describe('difference bars of the Deploy dot screen', () => {
	it('shows a locked file as locked and a conflict with an open pull request as changed', () => {
		expect(shownState({ status: 'changed', held: 'secret_name' }, false)).toBe('held');
		expect(shownState({ status: 'changed', uploadState: 'conflict' }, true)).toBe('changed');
		expect(shownState({ status: 'changed', uploadState: 'conflict' }, false)).toBe('conflict');
	});

	it('counts every differing file in exactly one bar, conflicts last, without empty bars', () => {
		const states = ['conflict', 'new', 'older', 'unverified', 'held', 'new'];
		const bars = differenceBars(states);
		expect(bars).toEqual([{ kind: 'new', n: 2 }, { kind: 'changed', n: 2 }, { kind: 'held', n: 1 }, { kind: 'conflict', n: 1 }]);
		expect(bars.reduce((sum, bar) => sum + bar.n, 0)).toBe(states.length);
	});
});
