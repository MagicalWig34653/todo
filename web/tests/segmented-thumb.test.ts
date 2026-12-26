import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Segmented from '#lib/components/ui/segmented/segmented.svelte';

const options = [null, { value: 'skip', label: 'Skip' }, { value: 'upload', label: 'Upload' }];
const html = (value: string | undefined) => render(Segmented, { props: { label: 'x', options, value } }).body;

describe('segmented thumb', () => {
	it('a mixed choice has no thumb, not even on an empty place', () => {
		expect(html(undefined)).not.toContain('slide-thumb');
	});
	it('a chosen value keeps its thumb', () => {
		expect(html('skip')).toContain('slide-thumb');
	});
});

describe('segmented as tabs (card 7A066404)', () => {
	const views = [{ value: 'a', label: 'A', testid: 'k-a' }, { value: 'b', label: 'B', name: 'B 3', testid: 'k-b' }];
	const body = () => render(Segmented, { props: { label: 'Parts', options: views, value: 'a', tabs: { idPrefix: 'part', controls: 'part-panel' } } }).body;
	it('speaks as a tab list with one key in the tab order', () => {
		expect(body()).toContain('role="tablist"');
		expect(body()).toMatch(/role="tab" id="part-a"[^>]*aria-selected="true"[^>]*aria-controls="part-panel"[^>]*tabindex="0"/);
		expect(body()).toMatch(/role="tab" id="part-b"[^>]*aria-selected="false"[^>]*aria-controls="part-panel"[^>]*tabindex="-1"/);
		expect(body()).toContain('aria-label="B 3"');
		expect(body()).not.toContain('aria-pressed="');
	});
});

describe('segmented overflow (card 7A066404)', () => {
	// While the layout changes (stacking, two per row) the gliding thumb is briefly far outside its control.
	const root = (options: { value: string; label: string; glyph?: 'dash' }[]) =>
		render(Segmented, { props: { label: 'x', options, value: 'a' } }).body.match(/<div data-slot="segmented"[^>]*>|<div[^>]*data-slot="segmented"[^>]*>/)![0];
	it('a gliding thumb cannot make the page scroll sideways', () => {
		expect(root([{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }])).toContain('overflow-x-clip');
	});
	it('a switch with dot signs stays open for its descriptions', () => {
		expect(root([{ value: 'a', label: 'A', glyph: 'dash' }])).not.toContain('overflow-x-clip');
	});
});
