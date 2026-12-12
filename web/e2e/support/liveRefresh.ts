import type { Page } from '@playwright/test';

function isLiveWait(url: string) {
	return new URL(url).pathname === '/v1/sync/wait';
}

/** Register before navigation to observe when the initial sync handshake reaches its first long poll. */
export function waitForLivePolling(page: Page) {
	return page.waitForRequest((request) => isLiveWait(request.url()), { timeout: 15_000 });
}

/** Register before a write so the test observes a change notification rather than an idle poll response. */
export function waitForLiveChange(page: Page) {
	return page.waitForResponse(async (response) => {
		if (!response.ok() || !isLiveWait(response.url())) return false;
		const { changed } = await response.json() as { changed: boolean };
		return changed;
	}, { timeout: 15_000 });
}
