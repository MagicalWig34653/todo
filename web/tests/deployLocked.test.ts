import { describe, expect, it } from 'vitest';
import { needsEditText } from '../src/lib/deploy.js';

// Card D091535A: whoever may only read learns why the deploy key is locked and who can change that.
const why = 'Deploys starten und freigeben braucht Bearbeiten.';

describe('needsEditText', () => {
	it('names the people who can change the rights', () => {
		expect(needsEditText(['Lino'])).toBe(`${why} Lino kann das ändern.`);
		expect(needsEditText(['Lino', 'Vaty'])).toBe(`${why} Lino oder Vaty können das ändern.`);
		expect(needsEditText(['Anna', 'Lino', 'Vaty'])).toBe(`${why} Anna, Lino oder Vaty können das ändern.`);
	});
	it('names the role when the server sends nobody (older server)', () => {
		expect(needsEditText()).toBe(`${why} Wer das Projekt verwaltet, kann das ändern.`);
		expect(needsEditText([])).toBe(`${why} Wer das Projekt verwaltet, kann das ändern.`);
	});
});
