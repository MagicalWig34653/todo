import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The overview follows docs/GESTALTUNG.md (card 6D4BB1C9, part 3).
const read = (name: string) => readFileSync(new URL(`../src/lib/components/dashboard/${name}`, import.meta.url), 'utf8');

describe('overview design', () => {
	it('sets every large number in the dot font', () => {
		const numbers = [...read('DashboardView.svelte').matchAll(/class="([^"]*\bwidget-number\b[^"]*)"/g)].map((m) => m[1]);
		expect(numbers.length).toBeGreaterThan(0);
		expect(numbers.filter((c) => !/\bfont-dot\b/.test(c))).toEqual([]);
	});

	it('shows progress as a dot meter', () => {
		const view = read('DashboardView.svelte');
		expect(view).toContain('<DotMeter');
		expect(view).not.toContain('style="width:');
	});

	it('labels widgets like every other section', () => {
		expect(read('DashboardWidget.svelte')).toMatch(/<h3 class="[^"]*\blabel-mono\b/);
	});
});
