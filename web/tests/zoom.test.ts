import { describe, expect, it } from 'vitest';
import { clampScale, fitScale, scaleLabel, stepScale, stops, toggleScale } from '../src/lib/zoom';

describe('zoom steps of the file viewer', () => {
	it('fits the width but never enlarges a small picture', () => {
		expect(fitScale(390, 1170)).toBeCloseTo(1 / 3);
		expect(fitScale(390, 200)).toBe(1);
		expect(fitScale(0, 600)).toBe(1);
	});
	it('walks fit, 100 %, 200 %, 300 %, 400 % and drops a step that equals fit', () => {
		expect(stops(0.5)).toEqual([0.5, 1, 2, 3, 4]);
		expect(stops(1)).toEqual([1, 2, 3, 4]);
		expect(stepScale(0.5, 0.5, 1)).toBe(1);
		expect(stepScale(1, 0.5, 1)).toBe(2);
		expect(stepScale(4, 0.5, 1)).toBe(4);
		expect(stepScale(2, 0.5, -1)).toBe(1);
		expect(stepScale(1, 0.5, -1)).toBe(0.5);
		expect(stepScale(0.5, 0.5, -1)).toBe(0.5);
		expect(stepScale(1.3, 0.5, 1)).toBe(2);
		expect(stepScale(1.3, 0.5, -1)).toBe(1);
	});
	it('clamps a pinch between fit and 400 %', () => {
		expect(clampScale(0.1, 0.4)).toBe(0.4);
		expect(clampScale(9, 0.4)).toBe(4);
		expect(clampScale(1.7, 0.4)).toBe(1.7);
	});
	it('double tap goes from fit to 100 % (200 % if fit already is 100 %) and back', () => {
		expect(toggleScale(0.5, 0.5)).toBe(1);
		expect(toggleScale(1, 0.5)).toBe(0.5);
		expect(toggleScale(2, 0.5)).toBe(0.5);
		expect(toggleScale(1, 1)).toBe(2);
	});
	it('labels fit as "Breite" and the rest as a percentage', () => {
		expect(scaleLabel(0.5, 0.5, 'Breite')).toBe('Breite');
		expect(scaleLabel(1, 0.5, 'Breite')).toBe('100 %');
		expect(scaleLabel(1.374, 0.5, 'Breite')).toBe('137 %');
	});
});
