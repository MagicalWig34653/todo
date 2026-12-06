import { describe, expect, it } from 'vitest';
import { groupOutcome, outcomeKey, outcomeTone } from './forYou.js';

// Card 5E80AD8D: the collective row sums up what "alle bestätigen" did; a withdrawn request is a neutral note.
describe('groupOutcome', () => {
	it('counts executed, failed, rejected and the rest', () => {
		expect(groupOutcome([{ state: 'executed' }, { state: 'executed' }, { state: 'failed' }, { state: 'rejected' }, { state: 'withdrawn' }])).toEqual({ done: 2, failed: 1, rejected: 1, other: 1 });
	});
	it('is empty for no results', () => {
		expect(groupOutcome([])).toEqual({ done: 0, failed: 0, rejected: 0, other: 0 });
	});
});
describe('withdrawn request', () => {
	it('has its own text and stays neutral', () => {
		expect(outcomeKey({ tool: 'delete_attachment', state: 'withdrawn', result: null })).toBe('confirm.done.withdrawn');
		expect(outcomeTone({ state: 'withdrawn' })).toBe('neutral');
	});
});
