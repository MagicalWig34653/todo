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
