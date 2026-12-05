import { describe, expect, it } from 'vitest';
import { formatUploadTime, middleTruncate, shortNames, splitSuperseded } from '../src/lib/attachments';

// Card 6E62CE6E: file names must never be cut so that differences between similar files disappear.
describe('middleTruncate', () => {
	it('keeps short names unchanged', () => {
		expect(middleTruncate('plan.pdf', 28)).toBe('plan.pdf');
	});
	it('cuts in the middle and keeps start, revision suffix and extension', () => {
		const short = middleTruncate('Angebot-Kunde-Mueller-Dachsanierung-2026-r2.pdf', 28);
		expect(short.length).toBeLessThanOrEqual(28);
		expect(short).toContain('…');
		expect(short.startsWith('Angebot')).toBe(true);
		expect(short.endsWith('-r2.pdf')).toBe(true);
	});
});

describe('shortNames', () => {
	it('keeps -r2/-r3 apart', () => {
		const names = ['Angebot-Kunde-Mueller-Dachsanierung-2026-r2.pdf', 'Angebot-Kunde-Mueller-Dachsanierung-2026-r3.pdf'];
		const short = shortNames(names, 28);
		expect(short[0]).not.toBe(short[1]);
		expect(short[0].endsWith('-r2.pdf')).toBe(true);
	});
	it('falls back to the full name when middle truncation would merge two different names', () => {
		const names = ['Bericht-A-Teil-eins-Kapitel-zwei-Ende.pdf', 'Bericht-A-Teil-drei-Kapitel-zwei-Ende.pdf', 'kurz.pdf'];
		const short = shortNames(names, 24);
		expect(short[0]).toBe(names[0]);
		expect(short[1]).toBe(names[1]);
		expect(short[2]).toBe('kurz.pdf');
	});
	it('eleven similar PDFs stay distinguishable', () => {
		const names = Array.from({ length: 11 }, (_, i) => `Statik-Nachweis-Halle-Nord-Abschnitt-${String(i + 1).padStart(2, '0')}-r${(i % 3) + 1}.pdf`);
		expect(new Set(shortNames(names, 28)).size).toBe(11);
	});
});

describe('formatUploadTime', () => {
	it('shows date and time in Berlin', () => {
		expect(formatUploadTime('2026-12-05T09:14:00Z')).toBe('05.12.2026, 10:14');
	});
	it('is empty without a time (rows from before the column)', () => {
		expect(formatUploadTime(null)).toBe('');
		expect(formatUploadTime(undefined)).toBe('');
	});
});

describe('splitSuperseded', () => {
	it('separates valid from superseded files and keeps the order', () => {
		const items = [
			{ id: 'a', supersededAt: '2026-12-05T09:00:00Z' },
			{ id: 'b', supersededAt: null },
			{ id: 'c' }
		];
		const { current, superseded } = splitSuperseded(items);
		expect(current.map((a) => a.id)).toEqual(['b', 'c']);
		expect(superseded.map((a) => a.id)).toEqual(['a']);
	});
});
