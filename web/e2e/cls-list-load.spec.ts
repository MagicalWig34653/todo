import { expect, test } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';

// Card FB89211B (follow-up, phone CLS): opening a long list on a phone must not shift the page when the cards arrive.
// Before, the quick-add row stood under the skeleton and jumped out of the screen when 40 cards replaced it (CLS 0.039).
// Chromium only (layout-shift is not available elsewhere). Run on its own: scripts/web-check.sh cls-list-load
const json = { headers: { 'Content-Type': 'application/json' } };
test.skip(({ browserName }) => browserName !== 'chromium', 'layout-shift entries exist in Chromium only');

test('phone: the list does not shift while the cards load (CLS stays tiny, quick add appears after the cards)', async ({ browser }) => {
	test.setTimeout(120_000);
	const setup = await signedInPage(browser, 'Handy CLS');
	const project = await (await setup.request.post('/v1/projects', { ...json, data: { name: 'Lange Liste' } })).json();
	for (let i = 1; i <= 40; i++) {
		expect((await setup.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: `Karte ${i}`, description: `Beschreibung ${i}: ${'Text '.repeat((i % 7) * 6)}` } })).ok()).toBe(true);
	}
	const state = await setup.context().storageState();
	await setup.context().close();

	const ctx = await browser.newContext({ storageState: state, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
	await ctx.addInitScript(() => {
		const w = window as unknown as { __cls: number };
		w.__cls = 0;
		new PerformanceObserver((l) =>
			(l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]).forEach((e) => {
				if (!e.hadRecentInput) w.__cls += e.value;
			})
		).observe({ type: 'layout-shift', buffered: true });
	});
	const page = await ctx.newPage();
	// A slow answer keeps the skeleton on screen long enough for the quick-add row to be visible below it, as on a real phone connection.
	await page.route('**/v1/tasks?**', async (route) => {
		await new Promise((r) => setTimeout(r, 1500));
		await route.continue();
	});
	await page.goto(`/project/${project.id}/list`);
	await expect(page.getByTestId('card-skeleton')).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText('Karte 40', { exact: true })).toBeVisible({ timeout: 30_000 });
	// Measurement window: include late layout shifts for 1.2 s after the cards appear.
	await page.waitForTimeout(1200);
	const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
	expect(cls, `layout shift while loading the list: ${cls}`).toBeLessThan(0.01);
	// The quick-add row is there once the cards are, and usable.
	const add = page.getByRole('textbox', { name: /Aufgabe/ }).last();
	await add.scrollIntoViewIfNeeded();
	await expect(add).toBeEnabled();
	await ctx.close();
});
