import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Acceptance findings on the v2 pages (card 6C4D0654): colour, symbol and heading rules.
const read = (path: string) => readFileSync(new URL(`../src/lib/components/${path}`, import.meta.url), 'utf8');

describe('v2 page findings', () => {
	const flow = read('pipeline/PipelineOverview.svelte');

	it('marks "waiting for you" in the flow view yellow, not in the accent', () => {
		const lines = flow.split('\n').filter((line) => /stage-mine|mine-summary|pipelineOverview\.(mine'|legendMine)/.test(line));
		expect(lines.length).toBeGreaterThan(5);
		expect(lines.filter((line) => line.includes('ui-accent'))).toEqual([]);
		expect(flow).toContain('var(--signal)');
	});

	it('gives the flow view the same page heading as the other pages', () => {
		const heading = flow.match(/<h2 class="([^"]+)" data-testid="view-heading">/)?.[1] ?? '';
		expect(heading).toContain('text-[2rem]');
		expect(heading).toContain('font-light');
	});

	it('does not colour "running" like an error on "Jetzt"', () => {
		expect(read('now/NowProject.svelte')).toContain('<Badge variant="warning" data-testid="now-stat-running">');
	});

	it.each(['seats/SeatTile.svelte', 'seats/InstantSeatTile.svelte'])('shows a locked seat with its own symbol (%s)', (file) => {
		expect(read(file)).toMatch(/<Ban /);
	});
});

describe('v2 agents page', () => {
	it('shows a load error with retry instead of loading forever', () => {
		const view = read('AgentsView.svelte');
		expect(view).toContain('data-testid="devices-failed"');
		expect(view).toContain('data-testid="jobs-failed"');
	});
});
