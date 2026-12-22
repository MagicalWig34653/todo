import { expect, test, type CDPSession, type Page } from './support/systemprotokolle';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { longPng } from './support/longImage';
import { showManagementView } from './support/management';

// Card 992DDF0D: a long screenshot is readable in the in-app viewer. It starts fitted to the width, has fixed zoom steps,
// zooms with pinch and double tap, and only the picture zooms (never the page).
// Against the real backend with a fresh database: scripts/web-check.sh image-viewer-zoom
// Reviews are handled on the project's overview tab (the account-wide overview page is gone).
let overviewPath = '';
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/992ddf0d');
const NATURAL = { w: 600, h: 4000 };
test.describe.configure({ mode: 'serial' });
test.skip(({ browserName }) => browserName !== 'chromium', 'touch emulation through CDP');

let page: Page;
let cdp: CDPSession;
const json = { headers: { 'Content-Type': 'application/json' } };
async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const title = 'Langer Screenshot lesen';
const viewer = () => page.getByTestId('file-viewer');
const pane = () => viewer().getByTestId('zoom-pane');
const img = () => viewer().getByTestId('file-viewer-image');
const imgWidth = async () => (await img().boundingBox())!.width;
const level = () => viewer().getByTestId('zoom-level');

async function open() {
	await page.goto(overviewPath);
	await page.getByTestId('cc-section-reviews').click();
	await page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: title }).getByTestId('file-open').click();
	await expect(img()).toBeVisible();
	await expect.poll(() => img().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
}
async function touch(type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) {
	await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
}
async function tap(x: number, y: number) {
	await touch('touchStart', [{ x, y }]);
	await touch('touchEnd', []);
}
async function pageIsNotZoomed() {
	const m = await page.evaluate(() => ({ scale: window.visualViewport?.scale ?? 1, doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(m.scale, 'the page itself was zoomed').toBe(1);
	expect(m.doc, 'the page overflows horizontally').toBeLessThanOrEqual(m.inner);
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	const first = await signedInPage(browser, 'Zoom Tester');
	const state = await first.context().storageState();
	await first.context().close();
	const context = await browser.newContext({ storageState: state, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
	page = await context.newPage();
	cdp = await context.newCDPSession(page);
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'Zoomprojekt' })).id;
	overviewPath = `/project/${projectID}/overview`;
	await showManagementView(page, projectID);
	const taskID = (await post<{ id: string }>('/v1/tasks', { projectID, title })).id;
	const bytes = longPng(NATURAL.w, NATURAL.h);
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename: 'langer-screenshot.png', role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(put.status(), 'upload').toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	const me = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
	await post(`/v1/tasks/${taskID}/review`, { summary: 'Der lange Screenshot ist da.', reviewerID: me, agentName: 'Claude Code', attachmentIDs: [cap.attachmentID] });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('opens fitted to the width and a long picture scrolls vertically', async () => {
	await open();
	const box = await pane().boundingBox();
	await expect(level()).toHaveText('Breite');
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
	const clientWidth = await pane().evaluate((e) => e.clientWidth);
	expect(Math.abs((await imgWidth()) - (clientWidth - 0)), 'picture fills the width').toBeLessThanOrEqual(24);
	const sizes = await pane().evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }));
	expect(sizes.sh, 'a long picture scrolls vertically').toBeGreaterThan(sizes.ch * 2);
	expect(sizes.sw, 'no sideways scrolling while fitted').toBeLessThanOrEqual(sizes.cw);
	await pane().evaluate((e) => (e.scrollTop = 900));
	expect(await pane().evaluate((e) => e.scrollTop)).toBeGreaterThan(800);
	expect(box!.height).toBeGreaterThan(400);
	await pageIsNotZoomed();
});

test('fixed steps: 100 %, 200 %, plus, minus and back to the width', async () => {
	await open();
	await viewer().getByTestId('zoom-100').click();
	await expect(level()).toHaveText('100 %');
	expect(await imgWidth()).toBeCloseTo(NATURAL.w, -1);
	await viewer().getByTestId('zoom-200').click();
	await expect(level()).toHaveText('200 %');
	expect(await imgWidth()).toBeCloseTo(NATURAL.w * 2, -1);
	expect(await pane().evaluate((e) => e.scrollWidth), 'zoomed in scrolls sideways inside the picture').toBeGreaterThan(await pane().evaluate((e) => e.clientWidth));
	await viewer().getByTestId('zoom-out').click();
	await expect(level()).not.toHaveText('200 %');
	await viewer().getByTestId('zoom-in').click();
	await expect(level()).toHaveText('200 %');
	await viewer().getByTestId('zoom-fit').click();
	await expect(level()).toHaveText('Breite');
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
	await pageIsNotZoomed();
});

test('keyboard: + - 0 zoom the picture, the buttons have names', async () => {
	await open();
	await pane().focus();
	await page.keyboard.press('+');
	await expect(pane()).not.toHaveAttribute('data-zoom', 'fit');
	await page.keyboard.press('0');
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
	await expect(viewer().getByRole('button', { name: 'Vergrößern' })).toBeVisible();
	await expect(viewer().getByRole('button', { name: 'Verkleinern' })).toBeVisible();
	await expect(viewer().getByRole('button', { name: 'An Breite anpassen' })).toBeVisible();
	await expect(pane()).toHaveAttribute('role', 'region');
	await expect(pane()).toHaveAttribute('aria-label', /Zoom/);
});

test('double tap zooms in on the spot and back; the page does not zoom', async () => {
	await open();
	const b = (await pane().boundingBox())!;
	const x = b.x + b.width / 2;
	const y = b.y + b.height / 2;
	await tap(x, y);
	// Gesture timing: distinct taps 80 ms apart, inside the double-tap threshold (not an app-readiness wait).
	await page.waitForTimeout(80);
	await tap(x, y);
	await expect(level()).toHaveText('200 %');
	await pageIsNotZoomed();
	await tap(x, y);
	// Gesture timing: distinct taps 80 ms apart, inside the double-tap threshold (not an app-readiness wait).
	await page.waitForTimeout(80);
	await tap(x, y);
	await expect(level()).toHaveText('Breite');
	await pageIsNotZoomed();
});

test('pinch with two fingers zooms only the picture', async () => {
	await open();
	const before = await imgWidth();
	const b = (await pane().boundingBox())!;
	const cy = b.y + b.height / 2;
	const cx = b.x + b.width / 2;
	await touch('touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
	for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: cx - 40 - i * 15, y: cy }, { x: cx + 40 + i * 15, y: cy }]);
	await touch('touchEnd', []);
	await expect.poll(imgWidth).toBeGreaterThan(before * 1.6);
	await expect(pane()).not.toHaveAttribute('data-zoom', 'fit');
	await pageIsNotZoomed();
	// And back to the width with the button.
	await viewer().getByTestId('zoom-fit').click();
	await expect.poll(imgWidth).toBeLessThan(before * 1.05);
});

test('closes with Escape, the button and a swipe down', async () => {
	await open();
	await page.keyboard.press('Escape');
	await expect(viewer()).toHaveCount(0);
	await open();
	await viewer().getByTestId('file-viewer-close').click();
	await expect(viewer()).toHaveCount(0);
	await open();
	const b = (await pane().boundingBox())!;
	const x = b.x + b.width / 2;
	await touch('touchStart', [{ x, y: b.y + 40 }]);
	for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x, y: b.y + 40 + i * 22 }]);
	await touch('touchEnd', []);
	await expect(viewer()).toHaveCount(0);
});

test('screenshots of the viewer, long picture at the top and zoomed', async () => {
	await open();
	await page.screenshot({ path: resolve(SHOTS, 'nachher-390-breite.png') });
	await viewer().getByTestId('zoom-200').click();
	await page.screenshot({ path: resolve(SHOTS, 'nachher-390-200.png') });
});
