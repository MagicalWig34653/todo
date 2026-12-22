import { describe, expect, it } from 'vitest';
import { columnValues, dotRadius, springStep } from '../src/lib/components/ui/dot-display/matrix.js';

describe('dot matrix', () => {
	it('spreads a series over all columns', () => {
		expect(columnValues([1, 2], 4)).toEqual([1, 1, 2, 2]);
		expect(columnValues([3], 3)).toEqual([3, 3, 3]);
		expect(columnValues([], 2)).toEqual([0, 0]);
	});

	it('scales large values into the rows and keeps small ones visible', () => {
		expect(columnValues([1, 100], 2, 10)).toEqual([1, 10]);
		expect(columnValues([0, 5], 2, 10)).toEqual([0, 5]);
	});

	it('draws filled, cap and empty dots', () => {
		expect(dotRadius(0, 3)).toBe(4.6);
		expect(dotRadius(3, 3)).toBe(2);
		expect(dotRadius(4, 3)).toBe(1);
	});

	it('springs towards the goal and comes to rest', () => {
		let dot = { r: 1, v: 0 };
		let frames = 0;
		while (frames++ < 200) {
			const next = springStep(dot, 4.6);
			dot = next;
			if (next.settled) break;
		}
		expect(dot.r).toBeCloseTo(4.6, 1);
		expect(frames).toBeLessThan(80);
	});
});
