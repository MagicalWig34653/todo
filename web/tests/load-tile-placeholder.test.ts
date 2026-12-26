// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import DashboardView from '../src/lib/components/dashboard/DashboardView.svelte';

// Card 673E095E: the tile "Auslastung" holds its place while nothing has answered yet.
describe('load tile while loading', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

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

	it('says that the seats could not be loaded and offers a retry, instead of "keine Angabe"', async () => {
		vi.spyOn(api, 'seats').mockRejectedValue(new Error('offline'));
		vi.spyOn(api, 'commandCenter').mockReturnValue(new Promise(() => {}));
		const target = document.body.appendChild(document.createElement('div'));
		const view = mount(DashboardView, { target, props: { onproject: () => {} } });
		const tile = () => target.querySelector('[data-testid="widget-utilization"]')!;
		await vi.waitFor(() => expect(tile().querySelector('[role="alert"] [data-testid="widget-retry"]')).not.toBeNull());
		expect(tile().textContent).not.toContain('keine Angabe');
		void unmount(view);
	});

	it('reloads the system status with the retry button and says what happens next', async () => {
		vi.spyOn(api, 'seats').mockRejectedValue(new Error('offline'));
		vi.spyOn(api, 'commandCenter').mockReturnValue(new Promise(() => {}));
		const status = vi.spyOn(api, 'systemStatus').mockRejectedValue(new Error('offline'));
		const target = document.body.appendChild(document.createElement('div'));
		const view = mount(DashboardView, { target, props: { onproject: () => {} } });
		const tile = () => target.querySelector('[data-testid="widget-utilization"]')!;
		const retry = () => tile().querySelector<HTMLButtonElement>('[data-testid="widget-retry"]');
		await vi.waitFor(() => expect(retry()).not.toBeNull());
		await vi.waitFor(() => expect(tile().textContent).toContain('Der nächste Versuch startet in einer Minute.'));
		const calls = status.mock.calls.length;
		retry()!.click();
		await vi.waitFor(() => expect(status.mock.calls.length).toBeGreaterThan(calls));
		void unmount(view);
	});
});
