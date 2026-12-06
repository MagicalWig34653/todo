import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { signedInPage } from './support/session';
import { seedNow, NOW_SEED } from './support/nowSeed';

// Card 3C50337B: "Jetzt" and "Für dich" are one page. Needs a fresh backend database.
//   scripts/web-check.sh for-you-now
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });
let page: Page;
let helper: APIRequestContext;
const LIVE = { timeout: 20_000 };

test.beforeAll(async ({ browser }) => {
	test.setTimeout(180_000);
	page = await signedInPage(browser, 'Eine Seite');
	helper = await request.newContext({ baseURL: test.info().project.use.baseURL });
	await seedNow(page, helper);
});
test.afterAll(async () => helper?.dispose());

/** Opens the address and returns the API calls (path with query) made until the page settled. */
async function calls(path: string): Promise<string[]> {
	const seen: string[] = [];
	const on = (r: { url(): string }) => {
		const u = new URL(r.url());
		if (u.pathname.startsWith('/v1/')) seen.push(u.pathname + u.search);
	};
	page.on('request', on);
	await page.goto(path);
	await expect(page.getByTestId('now-block')).toBeVisible(LIVE);
	await expect(page.getByTestId('needs-you')).toBeVisible(LIVE);
	await page.waitForTimeout(1500);
	page.off('request', on);
	return seen;
}

test('the old address /now leads to the one page', async () => {
	await page.goto('/now');
	await expect(page).toHaveURL(/\/for-you$/);
	await expect(page.getByTestId('now-view')).toHaveCount(0);
});

test('Für dich carries the tiles and the running cards, without a second waiting list or the link to "Jetzt"', async () => {
	await calls('/for-you');
	await expect(page.getByTestId('now-tiles')).toBeVisible();
	await expect(page.locator('[data-testid="now-running-item"]')).toHaveCount(NOW_SEED.runningTasks + NOW_SEED.sessions);
	await expect(page.getByTestId('now-waiting')).toHaveCount(0);
	await expect(page.getByTestId('now-entry')).toHaveCount(0);
	await expect(page.getByTestId('needs-card')).not.toHaveCount(0);
	// Order: tiles, then "Braucht dich", then "Läuft gerade" (what needs a decision comes before what only runs).
	const y = async (id: string) => (await page.getByTestId(id).first().boundingBox())!.y;
	expect(await y('now-tiles')).toBeLessThan(await y('needs-you'));
	expect(await y('needs-you')).toBeLessThan(await y('now-running'));
	// The tile "Wartet auf dich" leads to "Braucht dich".
	await page.locator('[data-tile="waiting"]').click();
	await expect(page.getByTestId('needs-you')).toBeInViewport();
});

test('loading: one compact overview call, no full one, one assignee probe, nothing for brain before it is needed', async () => {
	const seen = await calls('/for-you');
	const overview = seen.filter((c) => c.startsWith('/v1/overview/now'));
	expect(overview, seen.join('\n')).toHaveLength(1);
	expect(overview[0]).toContain('compact=true');
	expect(seen.filter((c) => /\/assignees$/.test(c)), 'assignees: one probe for the page, not one per card').toHaveLength(1);
	expect(seen.filter((c) => c.startsWith('/v1/settings/brain-mandate') || c.startsWith('/v1/channels/brain')), 'brain').toHaveLength(0);
	expect(seen.length, seen.join('\n')).toBeLessThanOrEqual(20);
	// The first page of the feed is short (12 entries); older ones follow when scrolling.
	expect(seen.filter((c) => c.startsWith('/v1/feed')), 'feed').toEqual(['/v1/feed?limit=12']);
});

test('"Projekte im Überblick" is closed and loads the full answer only when opened', async () => {
	await page.goto('/for-you');
	await expect(page.getByTestId('now-block')).toBeVisible(LIVE);
	const details = page.getByTestId('projects-overview');
	await expect(details).toBeVisible();
	await expect(details).not.toHaveAttribute('open', '');
	await expect(page.getByTestId('now-project')).toHaveCount(0);
	const full = page.waitForRequest((r) => new URL(r.url()).pathname === '/v1/overview/now' && !r.url().includes('compact'));
	await details.locator('summary').click();
	await full;
	await expect(page.getByTestId('now-project').first()).toBeVisible(LIVE);
});

// Pictures of the merged page for the concept (card 3C50337B): FOR_YOU_SHOTS=<dir>; light and dark, desktop and phone.
test('pictures of the merged page', async () => {
	const dir = process.env.FOR_YOU_SHOTS;
	test.skip(!dir, 'only with FOR_YOU_SHOTS');
	for (const [width, height, name] of [[1280, 900, 'desktop'], [390, 844, 'mobil']] as const) {
		await page.setViewportSize({ width, height });
		for (const [scheme, suffix] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.goto('/for-you');
			await expect(page.getByTestId('now-block')).toBeVisible(LIVE);
			await expect(page.getByTestId('needs-you')).toBeVisible(LIVE);
			await page.waitForTimeout(600);
			const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
			expect(w.doc, `horizontal overflow at ${width}px (${scheme})`).toBeLessThanOrEqual(w.inner);
			await page.screenshot({ path: `${dir}/soll-${name}-${suffix}.png` });
			await page.screenshot({ path: `${dir}/soll-${name}-${suffix}-ganz.png`, fullPage: true });
		}
	}
	await page.emulateMedia({ colorScheme: null, reducedMotion: null });
	await page.setViewportSize({ width: 1280, height: 900 });
});
