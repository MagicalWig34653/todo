import { describe, expect, it } from 'vitest';
import { sharedUploadTime, tileSpots } from '../src/lib/attachments';

// Card 5E6CA66C: the file tiles of a review.
const pics = (n: number) => Array.from({ length: n }, () => ({ mediaType: 'image/png' }));
const pdf = { mediaType: 'application/pdf' };

describe('tileSpots', () => {
	it('keeps four places on a phone, the PDF included, and six pictures plus the PDF on a computer', () => {
		expect(tileSpots([...pics(10), pdf])).toEqual(['open', 'open', 'open', 'wide', 'wide', 'wide', 'folded', 'folded', 'folded', 'folded', 'open']);
	});
	it('gives all four phone places to pictures when there is no PDF', () => {
		expect(tileSpots(pics(5))).toEqual(['open', 'open', 'open', 'open', 'wide']);
	});
	it('folds nothing for four files', () => {
		expect(tileSpots([...pics(3), pdf])).toEqual(['open', 'open', 'open', 'open']);
	});
	it('never folds a PDF, even beyond the four places', () => {
		expect(tileSpots([pdf, pdf, pdf, pdf, pdf, ...pics(2)])).toEqual(['open', 'open', 'open', 'open', 'open', 'wide', 'folded']);
	});
});

describe('sharedUploadTime', () => {
	const now = new Date('2026-12-18T10:00:00Z');
	const at = (...times: (string | undefined)[]) => times.map((createdAt) => ({ createdAt }));
	it('is the short Berlin time when every file shows the same minute', () => {
		expect(sharedUploadTime(at('2026-12-14T17:10:02Z', '2026-12-14T17:10:58Z'), now)).toBe('14.12., 18:10');
	});
	it('names the year when it is not this one', () => {
		expect(sharedUploadTime(at('2025-12-14T17:10:00Z', '2025-12-14T17:10:00Z'), now)).toBe('14.12.2025, 18:10');
	});
	it('is empty when one file differs or has no time', () => {
		expect(sharedUploadTime(at('2026-12-14T17:10:00Z', '2026-12-14T17:11:00Z'), now)).toBe('');
		expect(sharedUploadTime(at('2026-12-14T17:10:00Z', undefined), now)).toBe('');
		expect(sharedUploadTime([], now)).toBe('');
	});
});
