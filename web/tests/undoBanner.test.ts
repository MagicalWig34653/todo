// Card 4411DBA1: the undo banner stays 30 s, never longer than the server's undo window.
import { describe, expect, it } from 'vitest';
import { UNDO_BANNER_MS, bannerUntil } from '../src/lib/reviewUndo';

describe('undo banner', () => {
	const now = Date.parse('2026-12-05T08:00:00Z');
	it('closes 30 s after the decision', () => {
		expect(UNDO_BANNER_MS).toBe(30_000);
		expect(bannerUntil('2026-12-05T08:05:00Z', now)).toBe('2026-12-05T08:00:30.000Z');
	});
	it('never outlasts the server window', () => {
		expect(bannerUntil('2026-12-05T08:00:10Z', now)).toBe('2026-12-05T08:00:10.000Z');
	});
});
