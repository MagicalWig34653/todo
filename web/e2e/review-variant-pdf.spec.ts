import { expect, test, type Page } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { makePdf } from './support/pdf';

// Card BE8064D1: a variant that is a PDF opens as a PDF (never "Vorschau nicht verfügbar" without a way in), the files of the
// review count as valid, all others fold under "Ältere Anhänge (n)", a superseded file folds away, equal files show once.
// Against the real backend with a fresh database: scripts/web-check.sh review-variant-pdf
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/be8064d1');
const IMAGES = resolve(HERE, '../../docs/screenshots/review-variants/entwurf/bilder');
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function upload(taskID: string, filename: string, mediaType: string, bytes: Buffer, role = 'result'): Promise<string> {
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename, role, mediaType, size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(put.status(), 'upload').toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	return cap.attachmentID;
}
const image = (name: string) => readFileSync(resolve(IMAGES, `${name}.png`));
const pdfA = makePdf([['Konzept A: Windkarte', 'Seite 1'], ['Seite 2 von Konzept A']]);
const pdfB = makePdf([['Konzept B: Radarkarte', 'Einzige Seite']]);

const variantTask = { title: 'Kartenkonzept wählen', id: '' };
const supersededTask = { title: 'Skizzen aufräumen', id: '' };
const dialog = () => page.getByTestId('card-dialog');
const row = (title: string) => page.getByTestId('cc-reviews').getByTestId('review-row').filter({ hasText: title });
type Att = { id: string; filename: string; superseded?: boolean };
const attachmentsOf = async (taskID: string) => (await (await page.request.get(`/v1/tasks/${taskID}/attachments`)).json()) as Att[];

async function openReviews() {
	await page.goto('/overview');
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-toolbar')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Varianten Tester');
	await page.setViewportSize({ width: 390, height: 844 });
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'ShowerNow' })).id;

	variantTask.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: variantTask.title })).id;
	await upload(variantTask.id, 'alter-entwurf-wind.png', 'image/png', image('windkarte'));
	await upload(variantTask.id, 'alter-entwurf-wind-kopie.png', 'image/png', image('windkarte'));
	await upload(variantTask.id, 'alter-entwurf-temperatur.png', 'image/png', image('temperaturkarte'));
	const a = await upload(variantTask.id, 'Konzept-A-Windkarte.pdf', 'application/pdf', pdfA);
	const b = await upload(variantTask.id, 'Konzept-B-Radarkarte.pdf', 'application/pdf', pdfB);
	await post(`/v1/tasks/${variantTask.id}/review`, {
		summary: 'Zwei Konzepte als PDF. Bitte eines wählen.',
		agentName: 'Claude Code',
		variants: [
			{ id: 'a', label: 'Windkarte', description: 'Pfeile statt Farben', attachmentID: a },
			{ id: 'b', label: 'Radarkarte', description: 'Regen als Farbfläche', attachmentID: b }
		]
	});

	supersededTask.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: supersededTask.title })).id;
	await upload(supersededTask.id, 'skizze-eins.png', 'image/png', image('windkarte'));
	await upload(supersededTask.id, 'skizze-zwei.png', 'image/png', image('temperaturkarte'));
	await upload(supersededTask.id, 'skizze-drei.png', 'image/png', image('radarkarte'));
});
test.afterAll(async () => {
	await page?.context().close();
});

test('a PDF variant shows its file name and page count and opens the PDF with one tap', async () => {
	await openReviews();
	const tiles = row(variantTask.title).getByTestId('review-variant');
	await expect(tiles).toHaveCount(2);
	await expect(tiles.nth(0).getByTestId('review-variant-file')).toContainText('Konzept-A-Windkarte.pdf');
	await expect(tiles.nth(0).getByTestId('review-variant-pages')).toHaveText('2 Seiten');
	await expect(tiles.nth(1).getByTestId('review-variant-pages')).toHaveText('1 Seite');
	await expect(row(variantTask.title)).not.toContainText('Vorschau nicht verfügbar');
	await tiles.nth(0).getByTestId('review-variant-open').click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer).toContainText('Konzept-A-Windkarte.pdf');
	await expect(viewer.getByTestId('pdf-page')).toHaveCount(2);
	await page.screenshot({ path: resolve(SHOTS, 'variante-pdf-geoeffnet-390.png') });
	await page.keyboard.press('Escape');
	await expect(viewer).toHaveCount(0);
	await page.screenshot({ path: resolve(SHOTS, 'variante-kacheln-390.png') });
});

test('a review with variants marks the older result files superseded and keeps its own valid', async () => {
	const list = await attachmentsOf(variantTask.id);
	const flag = (name: string) => list.find((a) => a.filename === name)?.superseded;
	expect(flag('alter-entwurf-wind.png')).toBe(true);
	expect(flag('alter-entwurf-temperatur.png')).toBe(true);
	expect(flag('Konzept-A-Windkarte.pdf')).toBe(false);
	expect(flag('Konzept-B-Radarkarte.pdf')).toBe(false);
});

test('card: older files fold under "Ältere Anhänge (n)", equal files count once', async () => {
	await openReviews();
	await row(variantTask.title).getByTestId('card-open').click();
	await expect(dialog().getByTestId('card-decide')).toBeVisible();
	const fold = dialog().getByTestId('attachments-fold');
	await expect(fold).toHaveText('Ältere Anhänge (2)');
	await expect(dialog().getByTestId('attachment')).toHaveCount(0);
	await fold.click();
	await expect(dialog().getByTestId('attachment')).toHaveCount(2);
	await expect(dialog().getByTestId('attachments-list')).not.toContainText('Konzept-A-Windkarte.pdf');
	await page.screenshot({ path: resolve(SHOTS, 'aeltere-anhaenge-390.png') });
});

test('a superseded file leaves the list of a card without review and folds under "Ältere Anhänge (1)"', async () => {
	const all = await attachmentsOf(supersededTask.id);
	const old = all.find((a) => a.filename === 'skizze-eins.png')!;
	expect(old.superseded).toBe(false);
	const marked = await post<Att>(`/v1/attachments/${old.id}/superseded`, { superseded: true });
	expect(marked.superseded).toBe(true);
	await page.goto('/overview');
	await page.getByTestId('cc-section-reviews').click().catch(() => {});
	await page.goto(`/project/${(await (await page.request.get(`/v1/tasks/${supersededTask.id}/context`)).json()).task.projectID}`);
	await page.getByText(supersededTask.title).first().click();
	await expect(dialog()).toBeVisible();
	await expect(dialog().getByTestId('attachment')).toHaveCount(2);
	await expect(dialog().getByTestId('attachments-list')).not.toContainText('skizze-eins.png');
	const fold = dialog().getByTestId('attachments-fold');
	await expect(fold).toHaveText('Ältere Anhänge (1)');
	await fold.click();
	await expect(dialog().getByTestId('attachments-list')).toContainText('skizze-eins.png');
});
