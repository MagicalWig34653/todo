import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readSidebarWidth, SIDEBAR_MAX, SIDEBAR_MIN, sidebarFit } from '../src/lib/sidebarWidth';

describe('sidebarFit', () => {
	it('keeps the standard width of each layout while nothing is chosen', () => {
		expect(sidebarFit(null, 1024, false).value).toBe(216);
		expect(sidebarFit(null, 1440, false).value).toBe(236);
	});

	it('takes the chosen width within the limits', () => {
		expect(sidebarFit(300, 1440, false)).toEqual({ value: 300, min: SIDEBAR_MIN, max: SIDEBAR_MAX, standard: 236 });
		expect(sidebarFit(10, 1440, false).value).toBe(SIDEBAR_MIN);
		expect(sidebarFit(2000, 1440, false).value).toBe(SIDEBAR_MAX);
	});

	it('leaves the page at least 420 px on a tablet', () => {
		// 768 - 72 (rail, gap) - 8 (right edge) - 420 (page)
		expect(sidebarFit(400, 768, false)).toMatchObject({ value: 268, max: 268 });
		expect(sidebarFit(400, 834, false).value).toBe(334);
	});

	it('counts the assistant beside the page and never goes below the standard as a maximum', () => {
		expect(sidebarFit(400, 1024, true)).toMatchObject({ value: 216, max: 216 });
		expect(sidebarFit(400, 1440, true).max).toBe(SIDEBAR_MAX);
		// Below 1024 px the assistant covers the whole screen and takes no room beside the page.
		expect(sidebarFit(400, 834, true).value).toBe(334);
	});
});

describe('readSidebarWidth', () => {
	const stored = new Map<string, string>();
	beforeEach(() => {
		stored.clear();
		vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null });
	});

	it('reads a stored number and ignores everything else', () => {
		expect(readSidebarWidth()).toBeNull();
		stored.set('todo.sidebarWidth', '300');
		expect(readSidebarWidth()).toBe(300);
		for (const broken of ['"wide"', 'null', '{}', 'nonsense']) {
			stored.set('todo.sidebarWidth', broken);
			expect(readSidebarWidth()).toBeNull();
		}
	});
});
