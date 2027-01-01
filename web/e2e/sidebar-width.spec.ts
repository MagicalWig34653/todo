import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 857461E8: the width of the side panel is changed at its right edge (mouse, touch, keyboard) and stays on the device.
// Needs a fresh backend database:  scripts/web-check.sh sidebar-width
test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.use({ serviceWorkers: 'block' });

const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Mara Sommer');
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const garden = (await post('/v1/projects', { name: 'Gemeinschaftsgarten am Wasserturm' })).id;
	await post('/v1/projects', { name: 'Webseite' });
	for (const title of ['Hochbeet planen', 'Gartenschlauch reparieren', 'Saatgut bestellen']) await post('/v1/tasks', { projectID: garden, title });
});
test.afterAll(async () => {
	await page?.context().close();
});

const handle = () => page.getByRole('separator', { name: 'Breite der Seitenleiste' });
const panel = () => page.getByTestId('side-panel');
const width = async () => Math.round((await panel().boundingBox())!.width);
const stored = () => page.evaluate(() => localStorage.getItem('todo.sidebarWidth'));
/** Free room between the panel and the page body: the floating look keeps it. */
const gap = async () => {
	const [side, body] = [(await panel().boundingBox())!, (await page.getByTestId('page-body').boundingBox())!];
	return Math.round(body.x - side.x - side.width);
};
/** Where the handle starts, measured from the right edge of the panel; it lies beside the navigation, so it is placed by hand. */
const handleStart = async () => {
	const [side, grip] = [(await panel().boundingBox())!, (await handle().boundingBox())!];
	return Math.round(grip.x - side.x - side.width);
};
/** The handle must not widen the navigation's own scroll area (sidebar-rename measures that for the rename form). */
const navOverflow = () => page.locator('#main-nav').evaluate((el) => el.scrollWidth - el.clientWidth);
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const open = async (w: number, h: number) => {
	await page.setViewportSize({ width: w, height: h });
	await page.goto('/for-you');
	await expect(page.getByTestId('account-menu').first()).toBeVisible();
};
/** WebKit reports a goto as interrupted when the page before it still rewrites its address: load again then. */
const visit = (path: string) => expect(() => page.goto(path)).toPass({ timeout: 20_000 });
async function drag(dx: number) {
	const box = (await handle().boundingBox())!;
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y, { steps: 8 });
	await page.mouse.up();
}

test('dragging the edge changes the width, and it is the same after a reload', async () => {
	await open(1440, 900);
	expect(await width()).toBe(236);
	expect(await gap()).toBe(12);
	// Apple HIG: a pointer target is at least 20 px.
	expect((await handle().boundingBox())!.width).toBeGreaterThanOrEqual(20);
	expect(await handleStart()).toBe(-4);
	expect(await navOverflow()).toBe(0);
	await drag(100);
	expect(await width()).toBe(336);
	expect(await gap()).toBe(12);
	expect(await handleStart()).toBe(-4);
	await expect(handle()).toHaveAttribute('aria-valuenow', '336');
	expect(await stored()).toBe('336');
	await page.reload();
	await expect(panel()).toBeVisible();
	expect(await width()).toBe(336);
});

test('a click without a drag stores nothing and a double click returns to the standard width', async () => {
	await handle().dblclick();
	expect(await width()).toBe(236);
	expect(await stored()).toBeNull();
	await handle().click();
	expect(await stored()).toBeNull();
	await page.reload();
	await expect(panel()).toBeVisible();
	expect(await width()).toBe(236);
});

test('dragging the edge narrower works and the narrower width is kept after a reload', async () => {
	await drag(-24);
	expect(await width()).toBe(212);
	expect(await gap()).toBe(12);
	expect(await stored()).toBe('212');
	await page.reload();
	await expect(panel()).toBeVisible();
	expect(await width()).toBe(212);
	await handle().dblclick();
	expect(await width()).toBe(236);
});

test('the keyboard moves the edge between the limits and Enter returns to the standard width', async () => {
	await handle().focus();
	await page.keyboard.press('ArrowRight');
	expect(await width()).toBe(252);
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	expect(await width()).toBe(220);
	await page.keyboard.press('End');
	await page.keyboard.press('ArrowRight');
	expect(await width()).toBe(420);
	await expect(handle()).toHaveAttribute('aria-valuemax', '420');
	await page.keyboard.press('Home');
	await page.keyboard.press('ArrowLeft');
	expect(await width()).toBe(200);
	await expect(handle()).toHaveAttribute('aria-valuemin', '200');
	// At the narrowest the headings of the panel stay on one line and are not cut off.
	const heading = page.locator('#main-nav').getByRole('heading', { name: 'Meine Projekte' });
	const fit = await heading.evaluate((h) => ({ lines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)), cut: h.scrollWidth > h.clientWidth }));
	expect(fit).toEqual({ lines: 1, cut: false });
	expect(await stored()).toBe('200');
	await page.keyboard.press('Enter');
	expect(await width()).toBe(236);
	expect(await stored()).toBeNull();
});

test('dragging past the limits stops at them', async () => {
	await drag(900);
	expect(await width()).toBe(420);
	await drag(-900);
	expect(await width()).toBe(200);
});

test('a collapsed panel has no handle and keeps its own layout', async () => {
	await drag(150);
	const collapse = page.locator('#main-nav').getByRole('button', { name: 'Seitenleiste ein- oder ausblenden' });
	await collapse.click();
	await expect(handle()).toHaveCount(0);
	expect(Math.round((await page.getByTestId('page-body').boundingBox())!.x)).toBe(112);
	await page.locator('#main-nav').getByRole('button', { name: 'Seitenleiste einblenden' }).click();
	expect(await width()).toBeGreaterThan(300);
});

test('a tablet takes touch, caps the width for the page and nothing scrolls sideways', async ({ browserName }) => {
	await open(1440, 900);
	await handle().focus();
	await page.keyboard.press('End');
	await open(834, 1112);
	// The width chosen on the wide window is kept, the tablet shows what fits beside a page of 420 px.
	expect(await width()).toBe(334);
	expect(await stored()).toBe('420');
	// Below 1280 px the rail is narrower: the handle still starts at the panel edge.
	expect(await handleStart()).toBe(-4);
	for (const path of ['/for-you', '/tasks', '/projects', '/calendar']) {
		await visit(path);
		await expect(handle()).toBeVisible();
		expect(await overflow(), path).toBeLessThanOrEqual(0);
	}
	// The timeline keys once stuck out of the page body, which clips them without a scroll bar.
	await visit('/timeline');
	const [later, body] = [(await page.getByTestId('timeline-later').boundingBox())!, (await page.getByTestId('page-body').boundingBox())!];
	expect(later.x + later.width).toBeLessThanOrEqual(body.x + body.width);
	await visit('/projects');
	await page.locator('#main-nav').getByText('Gemeinschaftsgarten am Wasserturm').first().click();
	await expect(page.getByText('Saatgut bestellen').first()).toBeVisible();
	expect(await overflow(), 'project').toBeLessThanOrEqual(0);

	// Only Chromium can send real touch input from a test; the other engines are covered by the pointer tests above.
	if (browserName !== 'chromium') return;
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
	const box = (await handle().boundingBox())!;
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
	await touch('touchStart', x);
	for (let step = 1; step <= 8; step++) await touch('touchMove', x - step * 10);
	await touch('touchEnd');
	await expect(handle()).toHaveAttribute('aria-valuenow', '254');
	expect(await stored()).toBe('254');
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
});

test('the narrow view has no panel, no handle and no extra space', async () => {
	await open(390, 844);
	await expect(handle()).toHaveCount(0);
	await expect(panel()).toHaveCount(0);
	expect(Math.round((await page.getByTestId('page-body').boundingBox())!.x)).toBe(0);
	expect(await overflow()).toBeLessThanOrEqual(0);
});
