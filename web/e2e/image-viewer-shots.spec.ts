import { expect, test, type Browser, type CDPSession, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { showManagementView } from './support/management';

// Card 992DDF0D: pictures for the acceptance. REAL long screenshots (full-page captures of the app on a phone) are attached to a
// review and to a build; the viewer opens them at 390 and 1280 px, light and dark. With SHOTS_PREFIX=vorher the same flow runs
// against a build of the old viewer (no zoom bar) and only takes the first picture.
// Against the real backend with a fresh database: scripts/web-check.sh image-viewer-shots
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/992ddf0d');
const PREFIX = process.env.SHOTS_PREFIX ?? 'nachher';
const NEW = PREFIX === 'nachher';
test.describe.configure({ mode: 'serial' });
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only');

let state: Awaited<ReturnType<Page['context']>['storageState']> extends Promise<infer S> ? S : never;
let taskID = '';
let galleryTaskID = '';
let singleTaskID = '';
let chatTaskID = '';
let pics: Buffer[] = [];
const TITLE = 'Startseite prüfen';
const REVIEW = 'Die Startseite als lange Screenshots';
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function context(browser: Browser, width: number, scheme: 'light' | 'dark', extra: Record<string, unknown> = {}) {
	const phone = width < 600;
	const ctx = await browser.newContext({
		storageState: state, colorScheme: scheme, viewport: { width, height: phone ? 844 : 900 },
		...(phone ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}), ...extra
	});
	// A phone has a share sheet, this Chromium has none: a stand-in makes the button show, as it does on the phone.
	await ctx.addInitScript(() => {
		(navigator as any).canShare = () => true;
		(navigator as any).share = async () => undefined;
	});
	return { ctx, page: await ctx.newPage() };
}
async function openReviewFile(page: Page) {
	await page.goto('/overview');
	await page.getByTestId('cc-section-reviews').click();
	await page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: REVIEW }).getByTestId('file-open').first().click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer.getByTestId('file-viewer-image')).toBeVisible();
	await expect.poll(() => viewer.getByTestId('file-viewer-image').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
	await page.waitForTimeout(500);
	return viewer;
}
const names = (w: number, n: string, s: string) => resolve(SHOTS, `${PREFIX}-${w}-${s}-${n}.png`);

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	const first = await signedInPage(browser, 'Bild Tester');
	const projectID = (await post<{ id: string }>(first, '/v1/projects', { name: 'ShowerNow' })).id;
	await showManagementView(first, projectID);
	const me = ((await (await first.request.get('/v1/me')).json()) as { id: string }).id;
	// Pages of the app itself, as a person would capture them on the phone: reviews, tasks, updates.
	const titles = [TITLE, 'Warnstufen prüfen', 'Regenkarte freigeben', 'Farbschema wählen', 'Onboarding-Text', 'Push-Hinweise', 'Kalenderansicht'];
	for (const title of titles) {
		const id = (await post<{ id: string }>(first, '/v1/tasks', { projectID, title })).id;
		if (!taskID) taskID = id;
		await post(first, `/v1/tasks/${id}/review`, {
			summary: `${title} ist fertig.\n- Neu: Ansicht überarbeitet, Texte gekürzt\n- Geprüft: Tests lokal grün, hell und dunkel angesehen\n- Ansehen: die Seite am Handy öffnen und nach unten scrollen\n- Offen: Entscheidung zur Reihenfolge der Abschnitte`,
			agentName: 'Claude Code', reviewerID: me
		});
	}
	const phone = await browser.newContext({ storageState: await first.context().storageState(), viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
	const page = await phone.newPage();
	const shots: Buffer[] = [];
	for (const section of ['cc-section-reviews', 'cc-section-board', 'cc-section-updates']) {
		await page.goto('/overview');
		await page.getByTestId(section).click();
		await page.waitForTimeout(900);
		shots.push(await page.screenshot({ fullPage: true }));
	}
	await phone.close();
	pics = shots;
	state = await first.context().storageState();
	// The card window shows its gallery only when the review names no files: a second card carries the same pictures as builds.
	galleryTaskID = (await post<{ id: string }>(first, '/v1/tasks', { projectID, title: 'Release prüfen' })).id;
	const attach = async (task: string, bytes: Buffer, name: string) => {
		const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>(first, '/v1/attachments/begin', {
			taskID: task, filename: name, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
		});
		const put = await first.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
		expect(put.status(), 'upload').toBe(204);
		await post(first, `/v1/attachments/${cap.attachmentID}/complete`, {});
		return cap.attachmentID;
	};
	const ids: string[] = [];
	for (const [i, bytes] of shots.entries()) {
		const id = await attach(taskID, bytes, `startseite-handy-lang-${i + 1}.png`);
		ids.push(id);
		await post(first, '/v1/builds', { attachmentID: id, buildID: `build-${i}`, platform: 'web', label: `Startseite ${i + 1}` });
		const gid = await attach(galleryTaskID, bytes, `release-${i + 1}.png`);
		await post(first, '/v1/builds', { attachmentID: gid, buildID: `release-${i}`, platform: 'web', label: `Release ${i + 1}` });
	}
	// One picture only (the viewer without arrows) and a card whose chat carries several pictures.
	singleTaskID = (await post<{ id: string }>(first, '/v1/tasks', { projectID, title: 'Eine Skizze prüfen' })).id;
	const one = await attach(singleTaskID, shots[0], 'skizze-startseite.png');
	await post(first, `/v1/tasks/${singleTaskID}/review`, { summary: 'Die Skizze der Startseite.\n- Ansehen: Bild öffnen, zoomen', agentName: 'Claude Code', reviewerID: me, attachmentIDs: [one] });
	chatTaskID = (await post<{ id: string }>(first, '/v1/tasks', { projectID, title: 'Bilder im Chat besprechen' })).id;
	await post(first, `/v1/tasks/${taskID}/review`, { summary: `${REVIEW}.\n- Ansehen: Screenshots lesen, zoomen, blättern`, agentName: 'Claude Code', reviewerID: me, attachmentIDs: ids });
	await first.context().close();
});

for (const width of [390, 1280]) {
	for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
		test(`viewer with long screenshots, ${width} px, ${name}`, async ({ browser }) => {
			test.setTimeout(120_000);
			const { ctx, page } = await context(browser, width, scheme);
			const viewer = await openReviewFile(page);
			await page.screenshot({ path: names(width, 'breite', name) });
			if (NEW) {
				await viewer.getByTestId('zoom-200').click();
				await expect(viewer.getByTestId('zoom-pane')).toHaveAttribute('data-zoom', '200');
				await page.waitForTimeout(300);
				await page.screenshot({ path: names(width, '200', name) });
				await viewer.getByTestId('zoom-fit').click();
				await viewer.getByTestId('file-viewer-next').click();
				await expect(viewer.getByTestId('file-viewer-count')).toHaveText('Bild 2 von 3');
				await page.waitForTimeout(600);
				await page.screenshot({ path: names(width, 'blaettern', name) });
			}
			await ctx.close();
		});
	}
}

for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
	test(`entry points at 390 px, ${name}: review, overview thumbnail, card gallery`, async ({ browser }) => {
		test.skip(!NEW, 'only the new viewer is photographed');
		test.setTimeout(120_000);
		const { ctx, page } = await context(browser, 390, scheme);
		await page.goto('/overview');
		await page.getByTestId('cc-section-reviews').click();
		const row = page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: REVIEW });
		await expect(row.getByTestId('review-file').first()).toBeVisible();
		await row.scrollIntoViewIfNeeded();
		await page.waitForTimeout(500);
		await page.screenshot({ path: names(390, 'einstieg-review', name) });
		// Overview: the thumbnail of the build opens the viewer, not a new tab.
		await page.getByTestId('cc-section-board').click();
		const thumb = page.getByTestId('oc-build').first();
		await thumb.scrollIntoViewIfNeeded();
		await page.waitForTimeout(500);
		await mark(thumb, 'Tippen: Bild öffnen');
		await page.screenshot({ path: names(390, 'einstieg-ueberblick', name) });
		const popups: unknown[] = [];
		ctx.on('page', (p) => popups.push(p));
		await thumb.click();
		await expect(page.getByTestId('file-viewer')).toBeVisible();
		expect(popups, 'no new browser tab').toHaveLength(0);
		await page.keyboard.press('Escape');
		// Card window: a tap on the large picture opens the viewer.
		await page.goto(`/for-you?card=task:${galleryTaskID}`);
		const gallery = page.getByRole('dialog').getByTestId('card-gallery');
		await expect(gallery).toBeVisible();
		await gallery.scrollIntoViewIfNeeded();
		await page.waitForTimeout(600);
		await page.screenshot({ path: names(390, 'einstieg-galerie', name) });
		await gallery.getByTestId('gallery-image-open').click();
		await expect(page.getByTestId('file-viewer').getByTestId('file-viewer-image')).toBeVisible();
		await ctx.close();
	});
}

/** Marks the spot to look at: a ring around the element and a short label next to it (for the acceptance pictures only). */
async function mark(el: import('@playwright/test').Locator, text: string, side: 'above' | 'left' = 'above') {
	await el.evaluate((node, [label, where]) => {
		const r = node.getBoundingClientRect();
		const ring = document.createElement('div');
		ring.dataset.mark = '1';
		ring.style.cssText = `position:fixed;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;border:3px solid #e11d48;border-radius:12px;pointer-events:none;z-index:99999`;
		const tag = document.createElement('div');
		tag.dataset.mark = '1';
		tag.textContent = label;
		tag.style.cssText = 'position:fixed;left:0;top:0;background:#e11d48;color:#fff;font:600 13px system-ui;padding:3px 8px;border-radius:6px;pointer-events:none;z-index:99999;max-width:140px';
		document.body.append(ring, tag);
		const box = tag.getBoundingClientRect();
		if (where === 'left') {
			// Beside the picture, in the empty part of the chat: nothing of the message is covered.
			tag.style.left = '8px';
			tag.style.top = `${r.top + (r.height - box.height) / 2}px`;
		} else {
			tag.style.left = `${Math.max(8, Math.min(r.left - 4, window.innerWidth - box.width - 8))}px`;
			tag.style.top = `${r.top < 40 ? r.bottom + 8 : r.top - 30}px`;
		}
	}, [text, side] as const);
}
/** Takes every marking away again, so a later picture never shows a leftover. */
const unmark = (page: Page) => page.evaluate(() => document.querySelectorAll('[data-mark]').forEach((n) => n.remove()));

for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
	test(`phone viewer, 390 px, ${name}: several pictures with the full header, one picture, chat with several pictures`, async ({ browser }) => {
		test.skip(!NEW, 'only the new viewer is photographed');
		test.setTimeout(150_000);
		const { ctx, page } = await context(browser, 390, scheme);
		const viewer = await openReviewFile(page);
		await expect(viewer.getByTestId('file-viewer-close')).toBeInViewport();
		await mark(viewer.getByTestId('file-viewer-close'), 'Schließen');
		await page.screenshot({ path: names(390, 'viewer-mehrere-kopf', name) });
		// One picture: no arrows, no counter, the close button stays.
		await page.goto(`/for-you?card=task:${singleTaskID}`);
		await page.getByRole('dialog').getByTestId('file-open').first().click();
		await expect(page.getByTestId('file-viewer').getByTestId('file-viewer-image')).toBeVisible();
		await expect(page.getByTestId('file-viewer-count')).toHaveCount(0);
		await page.waitForTimeout(600);
		await page.screenshot({ path: names(390, 'viewer-ein-bild', name) });
		// Chat with several pictures, walking through them.
		await page.goto(`/for-you?card=task:${chatTaskID}`);
		const dialog = page.getByRole('dialog');
		// The second colour scheme meets the chat the first one filled.
		await dialog.getByTestId('comment-attachment').first().waitFor({ timeout: 4000 }).catch(() => undefined);
		const already = await dialog.getByTestId('comment-attachment').count();
		// Three different pictures with content (the third differs by a trailing byte so no check treats it as a copy).
		const chatPics = [pics[0], pics[2], Buffer.concat([pics[0], Buffer.from('#3')])];
		for (const [i, bytes] of (already ? [] : chatPics).entries()) {
			await dialog.getByTestId('comment-file').setInputFiles({ name: `chat-seite-${i + 1}.png`, mimeType: 'image/png', buffer: bytes });
			await expect(dialog.getByTestId('comment-attachment')).toHaveCount(i + 1);
		}
		await expect(dialog.getByTestId('comment-attachment')).toHaveCount(3);
		// The picture shows all three messages: the history is let grow and scrolled so the first message starts at the top.
		await dialog.getByTestId('chat-history').evaluate((el) => {
			el.classList.remove('max-h-80');
			el.style.maxHeight = 'none';
		});
		await dialog.getByTestId('comment-attachment').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
		await page.waitForTimeout(400);
		for (const n of [0, 1, 2]) await expect(dialog.getByTestId('comment-attachment').nth(n)).toBeInViewport({ ratio: 0.9 });
		await mark(dialog.getByTestId('comment-attachment').first(), 'Tippen: Bild öffnen', 'left');
		await page.screenshot({ path: names(390, 'chat-bilder', name) });
		await unmark(page);
		await dialog.getByTestId('comment-attachment').first().getByRole('button').click();
		const v = page.getByTestId('file-viewer');
		await expect(v.getByTestId('file-viewer-count')).toHaveText('Bild 1 von 3');
		await v.getByTestId('file-viewer-next').click();
		await expect(v.getByTestId('file-viewer-count')).toHaveText('Bild 2 von 3');
		await expect.poll(() => v.getByTestId('file-viewer-image').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
		await page.waitForTimeout(600);
		await page.screenshot({ path: names(390, 'chat-blaettern', name) });
		await ctx.close();
	});
}

test('video: open, scroll, pinch, double tap, walk through, close (phone emulation)', async ({ browser }) => {
	test.skip(!NEW, 'only the new viewer is filmed');
	test.setTimeout(180_000);
	const dir = resolve(SHOTS, 'video-tmp');
	const { ctx, page } = await context(browser, 390, 'light', { recordVideo: { dir, size: { width: 390, height: 844 } } });
	const cdp: CDPSession = await ctx.newCDPSession(page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });
	const viewer = await openReviewFile(page);
	const pane = viewer.getByTestId('zoom-pane');
	await page.waitForTimeout(800);
	await pane.evaluate((e) => e.scrollTo({ top: 700, behavior: 'smooth' }));
	await page.waitForTimeout(1200);
	const b = (await pane.boundingBox())!;
	const cx = b.x + b.width / 2;
	const cy = b.y + b.height / 2;
	await touch('touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
	for (let i = 1; i <= 12; i++) {
		await touch('touchMove', [{ x: cx - 40 - i * 10, y: cy }, { x: cx + 40 + i * 10, y: cy }]);
		await page.waitForTimeout(40);
	}
	await touch('touchEnd', []);
	await page.waitForTimeout(900);
	await viewer.getByTestId('zoom-fit').click();
	await page.waitForTimeout(600);
	await touch('touchStart', [{ x: cx, y: cy }]);
	await touch('touchEnd', []);
	await page.waitForTimeout(90);
	await touch('touchStart', [{ x: cx, y: cy }]);
	await touch('touchEnd', []);
	await page.waitForTimeout(1200);
	await viewer.getByTestId('zoom-fit').click();
	await viewer.getByTestId('file-viewer-next').click();
	await page.waitForTimeout(1000);
	await viewer.getByTestId('file-viewer-next').click();
	await page.waitForTimeout(1000);
	await viewer.getByTestId('file-viewer-close').click();
	await expect(page.getByTestId('file-viewer')).toHaveCount(0);
	await page.waitForTimeout(600);
	const video = page.video();
	await ctx.close();
	if (video) renameSync(await video.path(), resolve(SHOTS, 'nachher-390-ablauf.webm'));
});
