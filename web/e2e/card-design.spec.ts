import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';
import { mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Needs a fresh backend database: scripts/web-check.sh card-design
// Card 34E75D5A: the open card, its conversation, attachments and file viewer in the v2 design (catalog blocks only).
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/card-design');
const image = readFileSync(resolve(HERE, '../../docs/screenshots/karten-tabs/uebersicht-1280-light.png'));
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let ids = { task: '' };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function upload(taskID: string, filename: string, bytes: Buffer) {
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename, role: 'reference', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(put.status()).toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
}
const dialog = () => page.getByTestId('card-dialog');
const open = async () => {
	await page.goto(`/for-you?card=task:${ids.task}`);
	await expect(dialog().getByTestId('card-conversation').last()).toBeVisible();
	await expect(dialog().getByTestId('comment').first()).toBeVisible();
	await expect(dialog().getByTestId('attachment').first()).toBeVisible();
};

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	const project = await post<{ id: string }>('/v1/projects', { name: 'Hofladen-Webshop' });
	const task = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title: 'Warenkorb bauen', description: 'Der Warenkorb zeigt Menge, Preis und Versandkosten.\n\n- Menge ändern\n- Artikel entfernen' });
	ids = { task: task.id };
	await post(`/v1/tasks/${task.id}/claim`, { agentName: 'Claude Code' });
	await post(`/v1/tasks/${task.id}/progress-notes`, { note: 'Warenkorb steht, jetzt fehlen die Versandkosten.', percent: 70 });
	await post(`/v1/tasks/${task.id}/questions`, { prompt: 'Soll der Warenkorb als Seitenfenster oder eigene Seite erscheinen?', options: ['Seitenfenster', 'Eigene Seite'], agentName: 'Claude Code' });
	await post(`/v1/tasks/${task.id}/comments`, { body: 'Bitte die Versandkosten erst an der Kasse zeigen.' });
	await upload(task.id, 'warenkorb-entwurf.png', image);
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the card window is built from catalog blocks', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await open();
	await expect(dialog().getByTestId('card-progress').locator('[data-slot="ticks"]')).toBeVisible();
	for (const id of ['card-done', 'card-tab-overview', 'card-close', 'comment-send']) {
		await expect(dialog().getByTestId(id), id).toHaveAttribute('data-slot', 'button');
	}
	// The catalog Card carries every module of the window.
	await expect(dialog().getByTestId('card-side').locator('[data-slot="card"]').first()).toBeVisible();
});

test('attachments open in the file viewer', async () => {
	await open();
	await dialog().getByTestId('file-open').first().click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer.getByTestId('file-viewer-image')).toBeVisible();
	await expect(viewer.getByTestId('file-viewer-close')).toHaveAttribute('data-slot', 'button');
	await viewer.getByTestId('file-viewer-close').click();
	await expect(viewer).toBeHidden();
});

test('pictures: desktop and phone, light and dark', async () => {
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [name, width, height] of [['desktop', 1280, 900], ['phone', 390, 844], ['tablet', 820, 1180]] as const) {
			await page.setViewportSize({ width, height });
			await open();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${SHOTS}/card-${name}-${scheme}.png` });
			await dialog().getByTestId('card-conversation').last().scrollIntoViewIfNeeded();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${SHOTS}/conversation-${name}-${scheme}.png` });
			await dialog().getByTestId('file-open').first().click();
			await expect(page.getByTestId('file-viewer-image')).toBeVisible();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${SHOTS}/viewer-${name}-${scheme}.png` });
			await page.getByTestId('file-viewer-close').click();
			const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			expect(over, `${name} ${scheme}: page overflows`).toBeLessThanOrEqual(0);
		}
	}
});
