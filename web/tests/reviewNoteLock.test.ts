import { describe, expect, it } from 'vitest';
import { bulkAcceptLock, decisionLocked, hasReviewText, isReviewAccept } from '../src/lib/reviewNoteLock.js';

describe('free text of a review', () => {
	it('is empty when missing, empty or only blanks and line breaks', () => {
		for (const note of [undefined, null, '', ' ', '   \n\t  ', ' ']) expect(hasReviewText(note)).toBe(false);
	});
	it('counts as soon as something is left after trim', () => {
		for (const note of ['x', '  x  ', '\n- a\n', '.']) expect(hasReviewText(note)).toBe(true);
	});
});

describe('decision guard', () => {
	it('refuses accepting while there is text', () => {
		expect(decisionLocked('accept', 'Bitte ändern')).toBe(true);
	});
	it('allows accepting without text or with blanks only', () => {
		expect(decisionLocked('accept', '')).toBe(false);
		expect(decisionLocked('accept', '  \n ')).toBe(false);
	});
	it('never refuses a change request', () => {
		expect(decisionLocked('request_changes', 'Bitte ändern')).toBe(false);
		expect(decisionLocked('changes_requested', 'Bitte ändern')).toBe(false);
	});
});

describe('"Für dich" actions', () => {
	const accept = { key: 'accept', body: { decision: 'accept' } };
	const changes = { key: 'request_changes', body: { decision: 'request_changes' } };
	it('recognises the accept action of a review, by key or by body', () => {
		expect(isReviewAccept('review', accept)).toBe(true);
		expect(isReviewAccept('review', { key: 'other', body: { decision: 'accept' } })).toBe(true);
		expect(isReviewAccept('review', { key: 'accept', body: null })).toBe(true);
	});
	it('leaves change requests, questions and plans alone', () => {
		expect(isReviewAccept('review', changes)).toBe(false);
		expect(isReviewAccept('plan', { key: 'approve', body: { decision: 'approve' } })).toBe(false);
		expect(isReviewAccept('plan', accept)).toBe(false);
		expect(isReviewAccept('question', accept)).toBe(false);
	});
});

describe('bulk accept', () => {
	const selected = new Set(['a', 'b']);
	it('is free without any text', () => {
		expect(bulkAcceptLock('  ', selected, {})).toBeNull();
	});
	it('is locked by the shared note', () => {
		expect(bulkAcceptLock('x', selected, {})).toBe('shared');
		expect(bulkAcceptLock('x', selected, { a: true })).toBe('shared');
	});
	it('is locked by text in the own field of a selected review', () => {
		expect(bulkAcceptLock('', selected, { b: true })).toBe('row');
	});
	it('ignores text of reviews that are not selected or were cleared again', () => {
		expect(bulkAcceptLock('', selected, { c: true, a: false })).toBeNull();
	});
});
