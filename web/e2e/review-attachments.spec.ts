import { expect, test, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';

// Card 4667F414: a review names the attachments to look at; the others stay reachable but folded away.
// Against the real backend with a fresh database: scripts/web-check.sh review-attachments
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/4667f414');
const IMAGES = resolve(HERE, '../../docs/screenshots/review-variants/entwurf/bilder');
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function upload(taskID: string, filename: string, mediaType: string, bytes: Buffer): Promise<string> {
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename, role: 'result', mediaType, size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(put.status(), 'upload').toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	return cap.attachmentID;
}
const image = (name: string) => readFileSync(resolve(IMAGES, `${name}.png`));
const PDF = Buffer.from('%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

const named = { title: 'Regenkarte für morgen', id: '' };
const plain = { title: 'Warnstufen prüfen', id: '' };
const dialog = () => page.getByTestId('card-dialog');
const row = (title: string) => page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: title });

async function openReviews() {
	await page.goto('/overview');
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-toolbar')).toBeVisible();
}
async function openCard(title: string) {
	await openReviews();
	await row(title).getByTestId('card-open').click();
	await expect(dialog().getByTestId('card-decide')).toBeVisible();
}
async function loaded() {
	await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('[data-testid="review-file"] img')].every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
}
async function noOverflow() {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, 'page overflows horizontally').toBeLessThanOrEqual(w.inner);
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Anhang Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'ShowerNow' })).id;
	await page.goto(`/project/${projectID}`);
	if (!(await page.getByTestId('project-tabs').isVisible())) {
		await page.getByTestId('display-menu').click();
		await page.getByTestId('mode-management').click();
		await page.keyboard.press('Escape');
	}
	await expect(page.getByTestId('project-tabs')).toBeVisible();

	named.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: named.title })).id;
	await upload(named.id, 'alter-entwurf-wind.png', 'image/png', image('windkarte'));
	await upload(named.id, 'alter-entwurf-temperatur.png', 'image/png', image('temperaturkarte'));
	const fresh = await upload(named.id, 'regenkarte-neu.png', 'image/png', image('radarkarte'));
	const pdf = await upload(named.id, 'Konzept-Regenkarte.pdf', 'application/pdf', PDF);
	await post(`/v1/tasks/${named.id}/review`, {
		summary: 'Die neue Regenkarte ist fertig. Bitte Karte und Konzept ansehen.', agentName: 'Claude Code', attachmentIDs: [fresh, pdf]
	});

	plain.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: plain.title })).id;
	await upload(plain.id, 'warnstufen.png', 'image/png', image('temperaturkarte'));
	await post(`/v1/tasks/${plain.id}/review`, { summary: 'Warnstufen sind umgesetzt.', agentName: 'Claude Code' });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the review list shows exactly the named files, none for a review without a list', async () => {
	await openReviews();
	const files = row(named.title).getByTestId('review-file');
	await expect(files).toHaveCount(2);
	await expect(files.nth(0)).toContainText('regenkarte-neu.png');
	await expect(files.nth(1)).toContainText('Konzept-Regenkarte.pdf');
	await expect(row(named.title)).not.toContainText('alter-entwurf');
	await expect(row(plain.title).getByTestId('review-files')).toHaveCount(0);
});

test('card detail: named files at the review, the other attachments folded but reachable', async () => {
	await openCard(named.title);
	await expect(dialog().getByTestId('card-decide').getByTestId('review-file')).toHaveCount(2);
	const folded = dialog().getByTestId('attachments-folded');
	await expect(folded.locator('summary')).toHaveText('Übrige Anhänge der Karte (2)');
	await expect(folded.getByTestId('attachment').first()).toBeHidden();
	// No second place shows the older pictures unfolded.
	await expect(dialog().getByTestId('card-gallery')).toHaveCount(0);
	// The card chat does not unfold them either: its file messages wait behind one button.
	await expect(dialog().getByTestId('comment-attachment')).toHaveCount(0);
	const toggle = dialog().getByTestId('chat-files-toggle');
	await toggle.click();
	await expect(dialog().getByTestId('comment-attachment').first()).toBeVisible();
	await toggle.click();
	await expect(dialog().getByTestId('comment-attachment')).toHaveCount(0);
	await folded.locator('summary').click();
	await expect(folded.getByTestId('attachment')).toHaveCount(2);
	await expect(folded.getByTestId('attachment').first()).toBeVisible();
	await expect(folded).toContainText('alter-entwurf-wind.png');
	await expect(folded).not.toContainText('regenkarte-neu.png');
});

test('card detail without a list stays as before', async () => {
	await openCard(plain.title);
	await expect(dialog().getByTestId('review-files')).toHaveCount(0);
	await expect(dialog().getByTestId('attachments-folded')).toHaveCount(0);
	await expect(dialog().getByTestId('attachment')).toHaveCount(1);
	await expect(dialog().getByTestId('attachment')).toBeVisible();
	await expect(dialog().getByTestId('chat-files-toggle')).toHaveCount(0);
	await expect(dialog().getByTestId('comment-attachment')).toHaveCount(1);
});

for (const width of [390, 1280]) {
	for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
		test(`screenshots ${width} ${name}`, async () => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			await openCard(named.title);
			await loaded();
			await noOverflow();
			await dialog().getByTestId('review-files').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${SHOTS}/review-${width}-${name}.png` });
			await dialog().getByTestId('attachments-folded').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${SHOTS}/uebrige-${width}-${name}.png` });
		});
	}
}
