import { describe, expect, it } from 'vitest';
import { needsEditText } from '../src/lib/deploy.js';

// Card D091535A: whoever may only read learns why the deploy key is locked and who can change that.
const why = 'Deploys starten und freigeben braucht „Bearbeiten“.';

describe('needsEditText', () => {
	it('names the owner of the project', () => {
		expect(needsEditText({ ownerName: 'Lino', ownerType: 'person' })).toBe(`${why} Lino kann das ändern.`);
	});
	it('names the administration of an owning team', () => {
		expect(needsEditText({ ownerName: 'Familie', ownerType: 'team' })).toBe(`${why} Die Administration des Teams „Familie“ kann das ändern.`);
	});
	it('names the role when the server sends no owner (older server)', () => {
		expect(needsEditText({})).toBe(`${why} Wer das Projekt verwaltet, kann das ändern.`);
	});
});
