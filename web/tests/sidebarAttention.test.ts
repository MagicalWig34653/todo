import { describe, expect, it } from 'vitest';
import { attentionByProject, capCount, markOf, markParts, totalMark } from '../src/lib/sidebarAttention';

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
		expect(m.get('p1')).toEqual({ count: 3, blocking: 1, reviews: 1 });
		expect(m.get('p2')).toEqual({ count: 2, blocking: 0, reviews: 2 });
		expect(m.has('p3')).toBe(false);
	});
	it('is empty without a summary or on older servers', () => {
		expect(attentionByProject(null).size).toBe(0);
		expect(attentionByProject({}).size).toBe(0);
	});
	it('adds up the marks of several projects (collapsed parent, whole account)', () => {
		const m = attentionByProject(summary);
		expect(markOf(m, ['p1', 'p2', 'unknown'])).toEqual({ count: 5, blocking: 1, reviews: 3 });
		expect(markOf(m, ['unknown'])).toEqual({ count: 0, blocking: 0, reviews: 0 });
		expect(totalMark(summary)).toEqual({ count: 5, blocking: 1, reviews: 3 });
	});
	it('never lets blocking exceed the count (inconsistent input)', () => {
		const m = attentionByProject({ concerningByProject: [{ projectID: 'x', questions: 1, reviews: 0, blocking: 4 }] });
		expect(m.get('x')).toEqual({ count: 1, blocking: 1, reviews: 0 });
	});
	it('splits the mark into its visible parts (card 24F7DABC, acceptance round 1)', () => {
		// Gartenhaus: 1 blocking question, 1 quiet question, 1 review -> red 1, quiet 2 with the mixed icon.
		expect(markParts({ count: 3, blocking: 1, reviews: 1 })).toEqual({ blocking: 1, open: 2, icon: 'mixed' });
		expect(markParts({ count: 1, blocking: 0, reviews: 1 })).toEqual({ blocking: 0, open: 1, icon: 'review' });
		expect(markParts({ count: 2, blocking: 0, reviews: 0 })).toEqual({ blocking: 0, open: 2, icon: 'question' });
		expect(markParts({ count: 1, blocking: 1, reviews: 0 })).toEqual({ blocking: 1, open: 0, icon: 'question' });
	});

	it('caps big numbers so a mark keeps its width (acceptance round 4: "viele")', () => {
		expect(capCount(0, 99)).toBe('0');
		expect(capCount(9, 9)).toBe('9');
		expect(capCount(10, 9)).toBe('9+');
		expect(capCount(99, 99)).toBe('99');
		expect(capCount(100, 99)).toBe('99+');
		expect(capCount(1234, 99)).toBe('99+');
	});
});
