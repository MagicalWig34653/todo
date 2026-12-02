import type { Page } from '@playwright/test';

/**
 * WebKit reports a fetch that the browser cancels while the page is left (reload, goto, close) as the uncaught error
 * "Fetch API cannot load <url> due to access control checks." That is the browser dropping requests of the old document, not an
 * error of the page. Since the sidebar data and the live handshake start after the first content (card 2DAB7BBE) more requests
 * are still on their way when a test navigates on, so these messages show up. They are skipped for a short time after a
 * navigation request started; every other uncaught error (and the same message outside a navigation) is still collected.
 */
const CANCELLED_BY_NAVIGATION = /^Fetch API cannot load .+ due to access control checks\.?$/;
const NAVIGATION_WINDOW_MS = 5_000;

export function recordPageErrors(page: Page, into: string[]): void {
	let navigatedAt = Number.NEGATIVE_INFINITY;
	page.on('request', (r) => {
		if (r.isNavigationRequest()) navigatedAt = Date.now();
	});
	page.on('pageerror', (e) => {
		// WebKit splits the text at the first colon: name "Fetch API cannot load http", message "//host/path due to ...".
		if (CANCELLED_BY_NAVIGATION.test(`${e.name}:${e.message}`) && Date.now() - navigatedAt < NAVIGATION_WINDOW_MS) return;
		into.push(`pageerror: ${e.message}`);
	});
}
