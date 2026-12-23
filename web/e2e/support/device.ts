import type { Page } from '@playwright/test';

/**
 * Removes the last seen pages kept on the device (card 2ECC9F8C), for tests of a first visit and its placeholder. Leaves the
 * app first, so nothing writes them back; returns the address it left.
 */
export async function forgetPages(page: Page): Promise<string> {
	const url = page.url();
	await page.goto('/favicon.svg');
	await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase('todolino-views').onsuccess = done)));
	return url;
}
