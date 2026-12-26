// @vitest-environment happy-dom
import { mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api.js';
import DashboardView from '../src/lib/components/dashboard/DashboardView.svelte';

// Card 20955E30: the empty tiles "Für dich" and "Ablauf" show only their sentence, without the grey box.
describe('empty tiles on the start page', () => {
	afterEach(() => vi.restoreAllMocks());

	it('show the sentence without a grey box; other empty tiles keep theirs', async () => {
		vi.spyOn(api, 'forYou').mockResolvedValue({ needsYou: [] } as never);
		vi.spyOn(api, 'seats').mockResolvedValue({ serverTime: new Date().toISOString(), snapshot: null } as never);
		vi.spyOn(api, 'feed').mockResolvedValue({ items: [] } as never);
		vi.spyOn(api, 'commandCenter').mockReturnValue(new Promise(() => {}));
		vi.spyOn(api, 'getPreferences').mockReturnValue(new Promise(() => {}));
		vi.spyOn(api, 'systemStatus').mockReturnValue(new Promise(() => {}));
		const target = document.body.appendChild(document.createElement('div'));
		const view = mount(DashboardView, { target, props: { onproject: () => {} } });
		const tile = (id: string) => target.querySelector(`[data-testid="widget-${id}"]`)!;
		const empty = (id: string) => tile(id).querySelector('[data-testid="widget-empty"]');

		await vi.waitFor(() => {
			for (const id of ['forYou', 'flow', 'activity']) expect(empty(id), id).not.toBeNull();
		});
		expect(empty('forYou')!.textContent).toContain('Gerade wartet nichts auf dich.');
		expect(empty('flow')!.textContent).toContain('Gerade ist nichts unterwegs.');
		expect(tile('forYou').querySelector('.surface-well')).toBeNull();
		expect(tile('flow').querySelector('.surface-well')).toBeNull();
		expect(tile('activity').querySelector('.surface-well')).not.toBeNull();
		void unmount(view);
	});
});
