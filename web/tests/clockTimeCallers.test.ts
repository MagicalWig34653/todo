import { describe, expect, it } from 'vitest';
import { absoluteWhen } from '../src/lib/liveView';
import { untilLabel } from '../src/lib/oauth';
import { lastSignText } from '../src/lib/seats';

// The texts each view shows today (card 02D3A49C: one definition, no visible change).
const now = new Date(2026, 11, 4, 12, 0);
const today = new Date(2026, 11, 4, 0, 5).toISOString();
const older = new Date(2026, 11, 3, 14, 16).toISOString();
const olderMidnight = new Date(2026, 11, 3, 0, 0).toISOString();

describe('time of today, date and time otherwise', () => {
	it('seats: without the year', () => {
		expect(lastSignText({ lastSign: today }, now)).toBe('zuletzt aktiv 00:05');
		expect(lastSignText({ lastSign: older }, now)).toBe('zuletzt aktiv 03.12., 14:16');
		expect(lastSignText({ lastSign: 'kaputt' }, now)).toBe('');
	});
	it('OAuth deadline: with the year, date only at midnight', () => {
		expect(untilLabel(today, now)).toBe('00:05');
		expect(untilLabel(older, now)).toBe('03.12.2026, 14:16');
		expect(untilLabel(olderMidnight, now)).toBe('03.12.2026');
		expect(untilLabel('', now)).toBe('');
	});
	it('live view: with the year, time also at midnight', () => {
		expect(absoluteWhen(today, now)).toBe('00:05');
		expect(absoluteWhen(older, now)).toBe('03.12.2026, 14:16');
		expect(absoluteWhen(olderMidnight, now)).toBe('03.12.2026, 00:00');
		expect(absoluteWhen(null, now)).toBe('');
	});
});
