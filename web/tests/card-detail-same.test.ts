import { describe, expect, it, vi } from 'vitest';
import { cardDetail } from '../src/lib/cardDetail.svelte';

/** Card 0192C7E4: a route that is applied again must not read the open card again (each read discarded the one before). */
describe('applying the card of a route', () => {
	vi.stubGlobal('location', { href: 'http://localhost/project/p/list' });

	it('keeps the open card when it is the same one', () => {
		cardDetail.apply({ type: 'task', id: 'a' });
		const first = cardDetail.ref;
		cardDetail.apply({ type: 'task', id: 'a' });
		expect(cardDetail.ref).toBe(first);
		cardDetail.apply({ type: 'task', id: 'b' });
		expect(cardDetail.ref).toEqual({ type: 'task', id: 'b' });
		cardDetail.reset();
	});
});
