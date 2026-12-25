import { describe, expect, it } from 'vitest';
import { firstOf, PAGE } from '../src/lib/longList.js';

describe('long lists (card 2ECC9F8C)', () => {
	const items = Array.from({ length: 1500 }, (_, i) => ({ id: `t${i}` }));
	it('renders the first page only', () => {
		expect(firstOf(items, PAGE).length).toBe(PAGE);
		expect(firstOf(items.slice(0, 5), PAGE)).toHaveLength(5);
	});
	it('always renders a card just added at the end', () => {
		expect(firstOf(items, PAGE, new Set(['t1499'])).at(-1)?.id).toBe('t1499');
	});
});
