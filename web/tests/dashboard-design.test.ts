import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { columnValues } from '../src/lib/components/ui/dot-display/matrix.js';

// The overview follows the approved v2 design (card 6D4BB1C9): built from the component catalog only.
const read = (name: string) => readFileSync(new URL(`../src/lib/components/dashboard/${name}`, import.meta.url), 'utf8');

describe('overview design', () => {
	it('is built from the catalog blocks of the v2 design', () => {
		const view = read('DashboardView.svelte');
		for (const block of ['<DotDisplay', '<Segmented', '<Ticks', '<Dial', '<Badge', '<EmptyState', '<PageHeader', '<StatList', '<Status']) expect(view, block).toContain(block);
		expect(read('DashboardWidget.svelte')).toContain('<Card');
	});

	it('has no dot font and no dot meter any more', () => {
		for (const file of ['DashboardView.svelte', 'DashboardWidget.svelte']) expect(read(file)).not.toMatch(/font-dot|DotMeter/);
	});

	it('keeps every day visible when the screen has fewer columns than days', () => {
		expect(columnValues([0, 3, 0, 0, 0, 2], 3)).toEqual([3, 0, 2]);
	});
});
