// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardView from '../src/lib/components/dashboard/DashboardView.svelte';

// Card 673E095E: the tile "Auslastung" holds its place while nothing has answered yet.
describe('load tile while loading', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('shows both row labels with placeholders and a placeholder for the system status', () => {
		vi.stubGlobal('fetch', () => new Promise<Response>(() => {}));
		const target = document.body.appendChild(document.createElement('div'));
		const view = mount(DashboardView, { target, props: { onproject: () => {} } });
		flushSync();
		const tile = target.querySelector('[data-testid="widget-utilization"]')!;
		expect(tile.textContent).toContain('Agenten im Einsatz');
		expect(tile.textContent).toContain('Plätze belegt');
		expect(tile.querySelectorAll('dd [data-placeholder]')).toHaveLength(2);
		expect(tile.querySelector('[data-testid="system-status-loading"] [data-placeholder]')).not.toBeNull();
		expect(tile.querySelectorAll('[data-testid="widget-loading"]').length).toBeGreaterThan(0);
		void unmount(view);
	});
});
