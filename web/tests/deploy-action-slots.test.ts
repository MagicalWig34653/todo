import { describe, expect, it } from 'vitest';
import { actionSlots, type ActionSlot } from '#lib/deploy.js';

const values = (slots: (ActionSlot | null)[]) => slots.map((slot) => slot?.value ?? null);

describe('the action slider of a Deploy file (card 767067B2)', () => {
	const states = ['new', 'changed', 'older', 'conflict', 'unverified', 'serverOnly'] as const;
	const flags = [false, true];
	const cases = states.flatMap((state) => flags.flatMap((inPullRequest) => flags.flatMap((write) =>
		flags.map((fetch) => ({ state, serverOnly: state === 'serverOnly', inPullRequest, write, fetch })))));

	it.each(cases)('offers what the menu offered: $state, pr $inPullRequest, write $write, fetch $fetch', (file) => {
		// The rules of the former select menu, one by one.
		const menu = ['skip',
			...(file.write && file.state === 'conflict' ? ['overwrite'] : []),
			...(file.write && ['new', 'changed', 'older'].includes(file.state) ? ['upload'] : []),
			...(file.fetch ? ['fetch'] : []),
			...(file.write && file.serverOnly ? ['delete'] : [])];
		const slots = actionSlots(file);
		expect(values(slots).filter(Boolean).sort()).toEqual(menu.sort());
		expect(slots).toHaveLength(3);
		expect(slots[0]?.value ?? 'fetch').toBe('fetch');
		expect(slots[1]?.value).toBe('skip');
	});

	const file = { serverOnly: false, inPullRequest: false, write: true, fetch: true };

	it('places fetch left, skip in the middle and writing right, with a sign, a colour and a description each', () => {
		expect(actionSlots({ ...file, state: 'changed' })).toEqual([
			{ value: 'fetch', glyph: 'left', tone: 'get', label: 'deploy.variant.tip.fetch' },
			{ value: 'skip', glyph: 'dash', label: 'deploy.variant.tip.skip' },
			{ value: 'upload', glyph: 'right', tone: 'put', label: 'deploy.variant.tip.upload' }
		]);
	});

	it('marks an open conflict with an orange exclamation mark and overwriting in red', () => {
		expect(actionSlots({ ...file, state: 'conflict' }).slice(1)).toEqual([
			{ value: 'skip', glyph: 'bang', tone: 'conflict', label: 'deploy.variant.tip.conflict' },
			{ value: 'overwrite', glyph: 'right', tone: 'delete', label: 'deploy.variant.tip.overwrite' }
		]);
		// Already in a pull request: handled there, so no open conflict any more.
		expect(actionSlots({ ...file, state: 'conflict', inPullRequest: true })[1]).toMatchObject({ glyph: 'dash' });
		expect(actionSlots({ ...file, state: 'conflict', inPullRequest: true })[0]).toMatchObject({ label: 'deploy.variant.tip.fetchAgain' });
	});

	it('fetches a file that exists only on the server in green and deletes it in red with a bin', () => {
		const slots = actionSlots({ ...file, state: 'serverOnly', serverOnly: true });
		expect(slots[0]).toMatchObject({ value: 'fetch', tone: 'put' });
		expect(slots[2]).toEqual({ value: 'delete', glyph: 'trash', tone: 'delete', label: 'deploy.variant.tip.delete' });
	});

	it('leaves a place empty when the file has no such action', () => {
		expect(values(actionSlots({ ...file, state: 'new', fetch: false }))).toEqual([null, 'skip', 'upload']);
		expect(values(actionSlots({ ...file, state: 'changed', write: false }))).toEqual(['fetch', 'skip', null]);
	});
});
