import { describe, expect, it } from 'vitest';
import { clampCrop, sourceSquare } from '../src/lib/avatarCrop.js';

const wide = { width: 600, height: 400 };

describe('profile picture crop', () => {
	it('shows the centred square at first', () => {
		expect(sourceSquare({ zoom: 1, x: 0, y: 0 }, wide)).toEqual({ left: 100, top: 0, side: 400 });
	});
	it('never leaves the picture', () => {
		expect(sourceSquare({ zoom: 1, x: 9, y: 9 }, wide)).toEqual({ left: 0, top: 0, side: 400 });
		expect(sourceSquare({ zoom: 1, x: -9, y: -9 }, wide)).toEqual({ left: 200, top: 0, side: 400 });
	});
	it('zooms into the middle and keeps the zoom in range', () => {
		expect(sourceSquare({ zoom: 2, x: 0, y: 0 }, wide)).toEqual({ left: 200, top: 100, side: 200 });
		expect(clampCrop({ zoom: 9, x: 0, y: 0 }, wide).zoom).toBe(3);
		expect(clampCrop({ zoom: 0, x: 0, y: 0 }, wide).zoom).toBe(1);
	});
});
