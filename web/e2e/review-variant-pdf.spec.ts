import { expect, test, type Page } from './support/systemprotokolle';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { makePdf } from './support/pdf';
import { showManagementView } from './support/management';

// Card BE8064D1: a variant that is a PDF opens as a PDF (never "Vorschau nicht verfügbar" without a way in), the files of the
// review count as valid, all others fold under "Ältere Anhänge (n)", a superseded file folds away, equal files show once.
// Against the real backend with a fresh database: scripts/web-check.sh review-variant-pdf
// Reviews are handled on the project's overview tab (the account-wide overview page is gone).
let overviewPath = '';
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
type Att = { id: string; filename: string; supersededAt?: string | null };
const attachmentsOf = async (taskID: string) => (await (await page.request.get(`/v1/tasks/${taskID}/attachments`)).json()) as Att[];

async function openReviews() {
	await page.goto(overviewPath);
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-toolbar')).toBeVisible();
}

/** The same view as the reviewer sees it: phone and desktop, light and dark (card BE8064D1). */
async function shots(name: string, focus?: import('@playwright/test').Locator) {
	for (const [width, height] of [[390, 844], [1280, 900]]) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.waitForTimeout(400); // colour transitions of the theme switch are real time
			await focus?.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await page.screenshot({ animations: 'disabled', path: resolve(SHOTS, `${name}-${width}-${scheme === 'dark' ? 'dunkel' : 'hell'}.png`) });
		}
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: null });
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Varianten Tester');
	await page.setViewportSize({ width: 390, height: 844 });
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'ShowerNow' })).id;
	overviewPath = `/project/${projectID}/overview`;

	await showManagementView(page, projectID);
	variantTask.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: variantTask.title })).id;
	await upload(variantTask.id, 'alter-entwurf-wind.png', 'image/png', image('windkarte'));
	await upload(variantTask.id, 'alter-entwurf-wind-kopie.png', 'image/png', image('windkarte'));
	await upload(variantTask.id, 'alter-entwurf-temperatur.png', 'image/png', image('temperaturkarte'));
	const a = await upload(variantTask.id, 'Konzept-A-Windkarte.pdf', 'application/pdf', pdfA);
	const b = await upload(variantTask.id, 'Konzept-B-Radarkarte.pdf', 'application/pdf', pdfB);
	const me = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
	await post(`/v1/tasks/${variantTask.id}/review`, {
		reviewerID: me,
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
	// Lino (15.12.): the PDF opens in a NEW TAB, as the browser's own PDF view of the same-origin preview route.
	const tile = tiles.nth(0).getByTestId('review-variant-open');
	await expect(tile).toHaveAttribute('target', '_blank');
	await expect(tile).toHaveAttribute('rel', /noopener/);
	const href = (await tile.getAttribute('href'))!;
	expect(href).toMatch(/\/v1\/attachments\/[0-9a-f-]+\/view$/i);
	// Headless Chromium turns a PDF navigation into a download (empty tab URL), so the new tab itself is the proof.
	const [tab] = await Promise.all([page.waitForEvent('popup'), tile.click()]);
	await expect(page.getByTestId('file-viewer')).toHaveCount(0);
	const served = await page.request.get(href);
	expect(served.status()).toBe(200);
	expect(served.headers()['content-type']).toBe('application/pdf');
	expect(served.headers()['content-disposition']).toMatch(/^inline/);
	expect(served.headers()['content-security-policy'] ?? '').not.toContain('sandbox');
	await tab.close();
	await page.bringToFront();
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // a focus ring would look like a preselection
	await shots('variante-pdf-kachel');
	// Not signed in, the same route gives no file.
	const anon = await page.context().browser()!.newContext({ baseURL: new URL(page.url()).origin });
	expect((await anon.request.get(href)).status()).toBeGreaterThanOrEqual(400);
	await anon.close();
	// Escape hands the focus back to tile A; its ring would look like a preselection in the picture.
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await shots('variante-kacheln', tiles.nth(0));
});

test('a review with variants marks the older result files superseded and keeps its own valid', async () => {
	const list = await attachmentsOf(variantTask.id);
	const marked = (name: string) => !!list.find((a) => a.filename === name)?.supersededAt;
	expect(marked('alter-entwurf-wind.png')).toBe(true);
	expect(marked('alter-entwurf-temperatur.png')).toBe(true);
	expect(marked('Konzept-A-Windkarte.pdf')).toBe(false);
	expect(marked('Konzept-B-Radarkarte.pdf')).toBe(false);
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
	await expect(dialog().getByTestId('attachment').filter({ hasText: 'Konzept-' })).toHaveCount(0);
	await dialog().getByTestId('attachments-superseded').locator('summary').click();
	await shots('aeltere-anhaenge', dialog().getByTestId('card-attachments'));
});

test('a superseded file leaves the list of a card without review and folds under "Überholt (1)"', async () => {
	const all = await attachmentsOf(supersededTask.id);
	const old = all.find((a) => a.filename === 'skizze-eins.png')!;
	expect(old.supersededAt ?? null).toBeNull();
	const marked = await post<Att>(`/v1/attachments/${old.id}/superseded`, { superseded: true });
	expect(marked.supersededAt).toBeTruthy();
	await page.goto(`/project/${(await (await page.request.get(`/v1/tasks/${supersededTask.id}/context`)).json()).task.projectID}`);
	await page.getByText(supersededTask.title).first().click();
	await expect(dialog()).toBeVisible();
	await expect(dialog().getByTestId('attachments-list').getByTestId('attachment')).toHaveCount(2);
	await expect(dialog().getByTestId('attachments-list')).not.toContainText('skizze-eins.png');
	const group = dialog().getByTestId('attachments-superseded');
	await expect(group.locator('summary')).toHaveText('Überholt (1)');
	await group.locator('summary').click();
	await expect(group).toContainText('skizze-eins.png');
});
