import { describe, expect, it } from 'vitest';
import { apportionActionDots, shownState } from '#lib/deploy.js';

describe('the Deploy dot screen and filters', () => {
	it('shows a locked file as locked and a conflict with an open pull request as changed', () => {
		expect(shownState({ status: 'changed', held: 'secret_name' }, false)).toBe('held');
		expect(shownState({ status: 'changed', uploadState: 'conflict' }, true)).toBe('changed');
		expect(shownState({ status: 'changed', uploadState: 'conflict' }, false)).toBe('conflict');
	});

	it('keeps one dot per file if they fit', () => {
		expect(apportionActionDots([3, 5, 1], 9)).toEqual([3, 5, 1]);
	});

	it('fits the available grid proportionally and keeps at least one dot per action', () => {
		expect(apportionActionDots([80, 20, 1, 1], 12)).toEqual([7, 3, 1, 1]);
		expect(apportionActionDots([80, 20, 1, 1], 4)).toEqual([1, 1, 1, 1]);
	});
});
