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
let saved: Awaited<ReturnType<Page['context']>['storageState']> extends Promise<infer S> ? S : never;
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

async function open() {
	await page.goto(overviewPath);
	await page.getByTestId('cc-section-reviews').click();
	await page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: title }).getByTestId('file-open').first().click();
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
	// A phone has a share sheet; Chromium here has none, so the call is recorded instead.
	await context.addInitScript(() => {
		(navigator as any).canShare = () => true;
		(navigator as any).share = async (data: unknown) => ((window as any).__shared = data);
	});
	saved = state;
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'Zoomprojekt' })).id;
	overviewPath = `/project/${projectID}/overview`;
	await showManagementView(page, projectID);
	const taskID = (await post<{ id: string }>('/v1/tasks', { projectID, title })).id;
	const upload = async (filename: string, bytes: Buffer) => {
		const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
			taskID, filename, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
		});
		const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
		expect(put.status(), 'upload').toBe(204);
		await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
		return cap.attachmentID;
	};
	const ids = [
		await upload('langer-screenshot.png', longPng(NATURAL.w, NATURAL.h)),
		await upload('zweiter-screenshot.png', longPng(NATURAL.w, 3000)),
		await upload('dritter-screenshot.png', longPng(NATURAL.w, 2000))
	];
	const me = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
	await post(`/v1/tasks/${taskID}/review`, { summary: 'Der lange Screenshot ist da.', reviewerID: me, agentName: 'Claude Code', attachmentIDs: ids });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('opens fitted to the width and a long picture scrolls vertically', async () => {
	await open();
	const box = await pane().boundingBox();
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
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
	await expect(pane()).toHaveAttribute('data-zoom', '100');
	expect(await imgWidth()).toBeCloseTo(NATURAL.w, -1);
	await viewer().getByTestId('zoom-200').click();
	await expect(pane()).toHaveAttribute('data-zoom', '200');
	expect(await imgWidth()).toBeCloseTo(NATURAL.w * 2, -1);
	expect(await pane().evaluate((e) => e.scrollWidth), 'zoomed in scrolls sideways inside the picture').toBeGreaterThan(await pane().evaluate((e) => e.clientWidth));
	await viewer().getByTestId('zoom-out').click();
	await expect(pane()).not.toHaveAttribute('data-zoom', '200');
	await viewer().getByTestId('zoom-in').click();
	await expect(pane()).toHaveAttribute('data-zoom', '200');
	await viewer().getByTestId('zoom-fit').click();
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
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

test('double tap goes between the width and 100 % on the spot; the page does not zoom', async () => {
	await open();
	const b = (await pane().boundingBox())!;
	const x = b.x + b.width / 2;
	const y = b.y + b.height / 2;
	await tap(x, y);
	// Gesture timing: distinct taps 80 ms apart, inside the double-tap threshold (not an app-readiness wait).
	await page.waitForTimeout(80);
	await tap(x, y);
	await expect(pane()).toHaveAttribute('data-zoom', '100');
	await pageIsNotZoomed();
	await tap(x, y);
	// Gesture timing: distinct taps 80 ms apart, inside the double-tap threshold (not an app-readiness wait).
	await page.waitForTimeout(80);
	await tap(x, y);
	await expect(pane()).toHaveAttribute('data-zoom', 'fit');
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

test('several pictures: counter, buttons, arrow keys and a swipe walk through them', async () => {
	await open();
	const count = viewer().getByTestId('file-viewer-count');
	await expect(count).toHaveText('Bild 1 von 3');
	await viewer().getByTestId('zoom-200').click();
	await viewer().getByTestId('file-viewer-next').click();
	await expect(count).toHaveText('Bild 2 von 3');
	await expect(viewer()).toContainText('zweiter-screenshot.png');
	await expect(pane(), 'the next picture starts at the width again').toHaveAttribute('data-zoom', 'fit');
	await pane().focus();
	await page.keyboard.press('ArrowRight');
	await expect(count).toHaveText('Bild 3 von 3');
	// The next picture's pane takes the focus as soon as it has loaded, so the arrow keys keep working.
	await expect(pane()).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(count).toHaveText('Bild 1 von 3');
	await viewer().getByTestId('file-viewer-prev').click();
	await expect(count).toHaveText('Bild 3 von 3');
	// Swipe sideways while fitted: right = previous.
	const b = (await pane().boundingBox())!;
	const y = b.y + b.height / 2;
	await touch('touchStart', [{ x: b.x + 60, y }]);
	for (let i = 1; i <= 8; i++) await touch('touchMove', [{ x: b.x + 60 + i * 30, y }]);
	await touch('touchEnd', []);
	await expect(count).toHaveText('Bild 2 von 3');
	await pageIsNotZoomed();
});

test('arrow keys keep working when the picture before the step was fully loaded', async () => {
	await open();
	const loaded = () => expect.poll(() => viewer().getByTestId('file-viewer-image').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
	const count = viewer().getByTestId('file-viewer-count');
	await pane().focus();
	for (const next of ['Bild 2 von 3', 'Bild 3 von 3', 'Bild 1 von 3']) {
		await loaded();
		await expect(pane()).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(count).toHaveText(next);
	}
});

test('the keyboard works at once: the zoom pane has the focus after opening', async () => {
	await open();
	await expect(pane()).toBeFocused();
	await page.keyboard.press('+');
	await expect(pane()).not.toHaveAttribute('data-zoom', 'fit');
});

test('share hands the file to the share sheet', async () => {
	await open();
	await viewer().getByTestId('file-viewer-share').click();
	await expect.poll(() => page.evaluate(() => ((window as any).__shared?.files ?? [])[0]?.name)).toBe('langer-screenshot.png');
});

test('desktop: a narrow picture at 100 % is not offered twice and the level shows only when no button does', async ({ browser }) => {
	const ctx = await browser.newContext({ storageState: saved, viewport: { width: 1280, height: 900 } });
	const desk = await ctx.newPage();
	await desk.goto(overviewPath);
	await desk.getByTestId('cc-section-reviews').click();
	await desk.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: title }).getByTestId('file-open').first().click();
	const v = desk.getByTestId('file-viewer');
	await expect(v.getByTestId('file-viewer-image')).toBeVisible();
	await expect(v.getByTestId('zoom-pane')).toHaveAttribute('data-zoom', 'fit');
	await expect(v.getByTestId('zoom-100'), '"100 %" would equal "Breite"').toHaveCount(0);
	await expect(v.getByTestId('zoom-level'), 'no second "Breite" next to the pressed button').toHaveCount(0);
	await v.getByTestId('zoom-in').click();
	await expect(v.getByTestId('zoom-pane')).toHaveAttribute('data-zoom', '200');
	await expect(v.getByTestId('zoom-level')).toHaveCount(0);
	await v.getByTestId('zoom-in').click();
	await expect(v.getByTestId('zoom-level')).toHaveText('300 %');
	await ctx.close();
});

test('phone: with several pictures the close button, the file name and every control are inside the 390 px screen', async () => {
	await open();
	const inside = async (id: string) => {
		const b = (await viewer().getByTestId(id).boundingBox())!;
		expect(b.x, `${id} left`).toBeGreaterThanOrEqual(0);
		expect(b.x + b.width, `${id} right`).toBeLessThanOrEqual(390);
		return b;
	};
	for (const id of ['file-viewer-close', 'file-viewer-prev', 'file-viewer-next', 'file-viewer-count', 'file-viewer-share', 'file-viewer-download']) await inside(id);
	const name = (await viewer().locator('h2').boundingBox())!;
	expect(name.width, 'the file name keeps room to be read').toBeGreaterThanOrEqual(120);
	await viewer().getByTestId('file-viewer-close').click();
	await expect(viewer()).toHaveCount(0);
});

test('phone: swiping down is hinted at the top of the picture', async () => {
	await open();
	await expect(viewer().getByTestId('swipe-hint')).toBeVisible();
	await viewer().getByTestId('file-viewer-close').click();
});

test('chat: the pictures of a card chat can be walked through in the viewer, like everywhere else', async () => {
	const projectID = ((await (await page.request.get('/v1/projects')).json()) as { id: string }[])[0].id;
	const chatTask = (await post<{ id: string }>('/v1/tasks', { projectID, title: 'Chat mit Bildern' })).id;
	await page.goto(`/for-you?card=task:${chatTask}`);
	const dialog = page.getByRole('dialog');
	for (const [i, h] of [1200, 900, 700].entries()) {
		await dialog.getByTestId('comment-file').setInputFiles({ name: `chat-bild-${i + 1}.png`, mimeType: 'image/png', buffer: longPng(600, h) });
		await expect(dialog.getByTestId('comment-attachment')).toHaveCount(i + 1);
	}
	await dialog.getByTestId('comment-attachment').first().getByRole('button').click();
	await expect(img()).toBeVisible();
	const count = viewer().getByTestId('file-viewer-count');
	await expect(count).toHaveText('Bild 1 von 3');
	await viewer().getByTestId('file-viewer-next').click();
	await expect(count).toHaveText('Bild 2 von 3');
	await expect(viewer()).toContainText('chat-bild-2.png');
	await viewer().getByTestId('file-viewer-close').click();
});

test('screenshots of the viewer, long picture at the top and zoomed', async () => {
	await open();
	await page.screenshot({ path: resolve(SHOTS, 'nachher-390-breite.png') });
	await viewer().getByTestId('zoom-200').click();
	await page.screenshot({ path: resolve(SHOTS, 'nachher-390-200.png') });
});
