import type { Page, Request } from '@playwright/test';

const pending = new WeakMap<Page, Set<Request>>();

/** Attach before navigation so delayed JSON responses cannot leave an apparently empty view. */
export function observeViewRequests(page: Page) {
	if (pending.has(page)) return;
	const requests = new Set<Request>();
	pending.set(page, requests);
	page.on('request', (request) => {
		const path = new URL(request.url()).pathname;
		if (path.startsWith('/v1/') && path !== '/v1/sync/wait' && request.resourceType() !== 'eventsource') requests.add(request);
	});
	page.on('requestfinished', (request) => requests.delete(request));
	page.on('requestfailed', (request) => requests.delete(request));
}

/** Shared by the historical capture scripts when copied into web/e2e as documented there. */
export async function waitForView(page: Page) {
	await page.locator('main').first().waitFor({ state: 'visible' });
	do {
		await Promise.all([...pending.get(page) ?? []].map(async (request) => {
			const response = await request.response();
			await response?.finished();
		}));
		// Render response handlers and any dependent requests before checking again.
		await waitForLayout(page);
	} while (pending.get(page)?.size);
	// Loading placeholders exist in the DOM even during their delayed, invisible first paint.
	// Live connections deliberately do not participate in this condition.
	await page.waitForFunction(() => !document.querySelector(
		'[aria-busy="true"], [data-testid$="-loading"], [data-testid="card-skeleton"]'
	));
	await waitForLayout(page);
}

/** Wait for fonts, finite UI transitions and scrolling; never wait for infinite pulse indicators. */
export async function waitForLayout(page: Page) {
	await page.evaluate(() => document.fonts.ready.then(() => undefined));
	await page.waitForFunction(() => document.getAnimations().every((animation) =>
		animation.effect?.getComputedTiming().iterations === Infinity ||
		(animation.playState !== 'running' && !animation.pending)
	));
	await page.evaluate(() => new Promise<void>((resolve) => {
		let previous = '';
		let stableFrames = 0;
		const check = () => {
			const positions = [document.scrollingElement, ...document.querySelectorAll('main *, [role="dialog"] *')]
				.filter((element): element is Element => element !== null)
				.map((element) => `${element.scrollLeft},${element.scrollTop}`).join(';');
			stableFrames = positions === previous ? stableFrames + 1 : 0;
			previous = positions;
			if (stableFrames >= 2) resolve();
			else requestAnimationFrame(check);
		};
		requestAnimationFrame(check);
	}));
}
