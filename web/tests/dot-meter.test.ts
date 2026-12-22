import { describe, expect, it } from 'vitest';
import { filledDots } from '../src/lib/dotMeter.js';

describe('filledDots', () => {
	it('maps a percentage to dots', () => {
		expect(filledDots(0, 20)).toBe(0);
		expect(filledDots(50, 20)).toBe(10);
		expect(filledDots(100, 20)).toBe(20);
	});
	it('never shows started as empty or unfinished as full', () => {
		expect(filledDots(1, 20)).toBe(1);
		expect(filledDots(99, 20)).toBe(19);
	});
	it('clamps values outside 0 to 100', () => {
		expect(filledDots(-5, 20)).toBe(0);
		expect(filledDots(140, 20)).toBe(20);
		expect(filledDots(Number.NaN, 20)).toBe(0);
	});
});
