import { describe, expect, it } from 'vitest';
import { attentionByProject, markOf, totalMark } from '../src/lib/sidebarAttention';

// Card 24F7DABC: open questions and reviews that wait for the person, per project; blocking questions stronger.
const summary = {
	concerningByProject: [
		{ projectID: 'p1', questions: 2, reviews: 1, blocking: 1 },
		{ projectID: 'p2', questions: 0, reviews: 2, blocking: 0 },
		{ projectID: 'p3', questions: 0, reviews: 0, blocking: 0 }
	]
};

describe('sidebar attention', () => {
	it('counts questions plus reviews per project and keeps the blocking ones', () => {
		const m = attentionByProject(summary);
		expect(m.get('p1')).toEqual({ count: 3, blocking: 1 });
		expect(m.get('p2')).toEqual({ count: 2, blocking: 0 });
		expect(m.has('p3')).toBe(false);
	});
	it('is empty without a summary or on older servers', () => {
		expect(attentionByProject(null).size).toBe(0);
		expect(attentionByProject({}).size).toBe(0);
	});
	it('adds up the marks of several projects (collapsed parent, whole account)', () => {
		const m = attentionByProject(summary);
		expect(markOf(m, ['p1', 'p2', 'unknown'])).toEqual({ count: 5, blocking: 1 });
		expect(markOf(m, ['unknown'])).toEqual({ count: 0, blocking: 0 });
		expect(totalMark(summary)).toEqual({ count: 5, blocking: 1 });
	});
	it('never lets blocking exceed the count (inconsistent input)', () => {
		const m = attentionByProject({ concerningByProject: [{ projectID: 'x', questions: 1, reviews: 0, blocking: 4 }] });
		expect(m.get('x')).toEqual({ count: 1, blocking: 1 });
	});
});
