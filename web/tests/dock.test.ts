import { describe, expect, it } from 'vitest';
import { dockFolded } from '../src/lib/dock';

describe('phone bar while scrolling', () => {
	it('folds on the way down and opens on the way up', () => {
		expect(dockFolded(false, 100, 140, 2000)).toBe(true);
		expect(dockFolded(true, 140, 100, 2000)).toBe(false);
	});
	it('is always open at the top of the page', () => {
		expect(dockFolded(true, 60, 10, 2000)).toBe(false);
		expect(dockFolded(false, 0, 20, 2000)).toBe(false);
	});
	it('ignores small movements and the rubber band at the end', () => {
		expect(dockFolded(true, 100, 95, 2000)).toBe(true);
		expect(dockFolded(false, 100, 105, 2000)).toBe(false);
		expect(dockFolded(true, 2030, 2000, 2000)).toBe(true);
	});
});
