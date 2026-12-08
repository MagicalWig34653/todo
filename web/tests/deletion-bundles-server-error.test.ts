import { describe, expect, it } from 'vitest';
import { bundleOutcome, leftOpenText, type DecisionResult } from '../src/lib/deletionBundles.js';

// Card DCF70AB8: entries the server could not run (database error) are named and counted as still open.
const results: DecisionResult[] = [
	{ id: 'a', state: 'executed', code: 'deleted' },
	{ id: 'b', state: null, code: 'server_error' },
	{ id: 'c', state: 'executed', code: 'deleted' }
];

describe('a server error on single entries', () => {
	it('names what was done and what was not, and why', () => {
		expect(bundleOutcome('confirm', results)).toEqual({ tone: 'error', text: '2 gelöscht, 1 nicht ausgeführt: Der Server hatte dabei einen Fehler.' });
	});
	it('counts them as still open', () => {
		expect(leftOpenText({ count: 3 }, results)).toBe('1 weiterer ist noch offen und steht oben.');
		expect(leftOpenText({ count: 4 }, results)).toBe('2 weitere sind noch offen und stehen oben.');
	});
});
