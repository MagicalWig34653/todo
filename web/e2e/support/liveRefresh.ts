import type { Page } from '@playwright/test';

/** Register before a write so the test observes a change notification rather than an idle poll response. */
export function waitForLiveChange(page: Page) {
	return page.waitForResponse(async (response) => {
		if (!response.ok() || new URL(response.url()).pathname !== '/v1/sync/wait') return false;
		const { changed } = await response.json() as { changed: boolean };
		return changed;
	}, { timeout: 15_000 });
}
