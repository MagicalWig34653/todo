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
/** A small real PDF with one line of text per page (pdf.js must be able to draw it). */
function makePdf(pages: string[][]): Buffer {
	const objs: string[] = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
	const kids: string[] = [];
	for (const lines of pages) {
		const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 22 : 13} Tf 50 ${780 - i * 30} Td (${l}) Tj ET`).join('\n');
		objs.push(`<</Length ${text.length}>>stream\n${text}\nendstream`);
		objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length} 0 R>>`);
		kids.push(`${objs.length} 0 R`);
	}
	objs[1] = `<</Type/Pages/Kids[${kids.join(' ')}]/Count ${kids.length}>>`;
	let out = '%PDF-1.4\n';
	const offsets = objs.map((o, i) => {
		const at = out.length;
		out += `${i + 1} 0 obj${o}endobj\n`;
		return at;
	});
	const xref = out.length;
	out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
	out += `trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
	return Buffer.from(out, 'latin1');
}
const PDF = makePdf([
	['Konzept Regenkarte', 'Ziel: Regen der naechsten zwei Stunden auf einen Blick.', 'Farben: hell = wenig, dunkel = viel Regen.'],
	['Seite 2: Offene Fragen', 'Soll die Karte auch Gewitter zeigen?']
]);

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

test('a named PDF opens inside the app, page by page', async () => {
	await openReviews();
	const pdfRow = row(named.title).getByTestId('review-file').filter({ hasText: 'Konzept-Regenkarte.pdf' });
	await pdfRow.getByTestId('file-open').click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer).toBeVisible();
	await expect(viewer).toContainText('Konzept-Regenkarte.pdf');
	await expect(viewer.getByTestId('pdf-page')).toHaveCount(2);
	expect(await viewer.getByTestId('pdf-page').first().evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(100);
	await page.keyboard.press('Escape');
	await expect(viewer).toHaveCount(0);
});

test('a named picture shows a visible "Ansehen" and opens large; Escape closes only the viewer', async () => {
	await openCard(named.title);
	const pic = dialog().getByTestId('card-decide').getByTestId('review-file').filter({ hasText: 'regenkarte-neu.png' });
	await expect(pic.getByTestId('file-open')).toHaveText('Ansehen');
	await pic.getByTestId('file-open').click();
	await expect(page.getByTestId('file-viewer').getByTestId('file-viewer-image')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('file-viewer')).toHaveCount(0);
	await expect(dialog()).toBeVisible();
});

test('more than six files: a PDF behind "Alle … Dateien zeigen" still shows as a tile', async () => {
	const projectID = (await (await page.request.get(`/v1/tasks/${named.id}/context`)).json()).task.projectID as string;
	const id = (await post<{ id: string }>('/v1/tasks', { projectID, title: 'Sieben Entwürfe' })).id;
	const pics: string[] = [];
	for (let n = 1; n <= 7; n++) pics.push(await upload(id, `skizze-${n}.png`, 'image/png', image('windkarte')));
	const pdf = await upload(id, 'Konzept-Skizzen.pdf', 'application/pdf', PDF);
	await post(`/v1/tasks/${id}/review`, { summary: 'Sieben Skizzen und das Konzept.', agentName: 'Claude Code', attachmentIDs: [...pics, pdf] });
	await openReviews();
	const files = row('Sieben Entwürfe').getByTestId('review-file');
	await expect(files.filter({ hasText: 'Konzept-Skizzen.pdf' })).toBeVisible();
	await expect(files).toHaveCount(7);
	await expect(row('Sieben Entwürfe').getByTestId('review-files-more')).toHaveText('Alle 8 Dateien zeigen');
	await row('Sieben Entwürfe').getByTestId('review-files-more').click();
	await expect(files).toHaveCount(8);
});

test('card detail: named files at the review, the other attachments folded but reachable', async () => {
	await openCard(named.title);
	await expect(dialog().getByTestId('card-decide').getByTestId('review-file')).toHaveCount(2);
	// One way to fold, the same words and numbers in both places: the two files the review names are not "other" files.
	const others = dialog().getByTestId('attachments-fold');
	const chat = dialog().getByTestId('chat-files-toggle');
	await expect(others).toHaveText('Übrige Anhänge der Karte (2)');
	await expect(chat).toHaveText('Übrige Dateien im Chat (2)');
	await expect(others).toHaveAttribute('aria-expanded', 'false');
	await expect(dialog().getByTestId('attachment')).toHaveCount(0);
	// No second place shows the older pictures unfolded.
	await expect(dialog().getByTestId('card-gallery')).toHaveCount(0);
	await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'alter-entwurf' })).toHaveCount(0);
	await chat.click();
	await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'alter-entwurf-wind.png' })).toBeVisible();
	await chat.click();
	await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'alter-entwurf' })).toHaveCount(0);
	await others.click();
	await expect(dialog().getByTestId('attachment')).toHaveCount(2);
	await expect(dialog().getByTestId('attachment').first()).toBeVisible();
	await expect(dialog().getByTestId('attachments-list')).toContainText('alter-entwurf-wind.png');
	await expect(dialog().getByTestId('attachments-list')).not.toContainText('regenkarte-neu.png');
});

test('card detail without a list stays as before', async () => {
	await openCard(plain.title);
	await expect(dialog().getByTestId('review-files')).toHaveCount(0);
	await expect(dialog().getByTestId('attachments-fold')).toHaveCount(0);
	await expect(dialog().getByTestId('attachment')).toHaveCount(1);
	await expect(dialog().getByTestId('attachment')).toBeVisible();
	await expect(dialog().getByTestId('chat-files-toggle')).toHaveCount(0);
	await expect(dialog().getByTestId('comment-attachment')).toHaveCount(1);
});

// Pictures for the acceptance (B2, B4): the review list with several reviews (one names many files and a PDF), "Für dich",
// a PDF opened in the app, a card with very many attachments (Lino's case: 209) unfolded, and the unfolded file chat.
const many = { title: 'Startseite neu gestalten', id: '' };
async function seedMany() {
	if (many.id) return;
	const me = (await (await page.request.get('/v1/me')).json()).id as string;
	const projectID = (await (await page.request.get(`/v1/tasks/${named.id}/context`)).json()).task.projectID as string;
	many.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: many.title })).id;
	const pics = ['radarkarte', 'windkarte', 'temperaturkarte'];
	const ids: string[] = [];
	for (let n = 1; n <= 209; n++) ids.push(await upload(many.id, `entwurf-${String(n).padStart(3, '0')}.png`, 'image/png', image(pics[n % 3])));
	const pdf = await upload(many.id, 'Konzept-Startseite.pdf', 'application/pdf', PDF);
	await post(`/v1/tasks/${many.id}/review`, {
		summary: 'Neue Startseite: zehn Entwürfe und das Konzept. Bitte die Auswahl ansehen.', reviewerID: me, attachmentIDs: [...ids.slice(-10), pdf]
	});
}
const manyRow = () => row(many.title);

for (const width of [390, 1280]) {
	for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
		test(`screenshots ${width} ${name}`, async () => {
			test.setTimeout(300_000);
			await seedMany();
			const size = width === 390 ? 'handy' : 'computer';
			const shot = async (scene: string) => {
				await page.waitForTimeout(400);
				await noOverflow();
				await page.screenshot({ path: `${SHOTS}/${scene}-${size}-${name}.png` });
			};
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			// Card detail: the named files at the review, the others folded.
			await openCard(named.title);
			await loaded();
			await dialog().getByTestId('review-files').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await shot('review');
			await dialog().getByTestId('attachments-fold').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await shot('uebrige');
			// Review list with three reviews; the new one names eleven files.
			await openReviews();
			// Eleven files: six tiles, the PDF tile and one button for the rest, so the list stays short.
			await expect(manyRow().getByTestId('review-file')).toHaveCount(7);
			const pdfTile = manyRow().getByTestId('review-file').filter({ hasText: 'Konzept-Startseite.pdf' });
			await expect(pdfTile).toBeVisible();
			await expect(manyRow().getByTestId('review-files-more')).toHaveText('Alle 11 Dateien zeigen');
			await manyRow().getByTestId('review-files-more').evaluate((el) => el.scrollIntoView({ block: 'end' }));
			await page.evaluate(() => document.scrollingElement && window.scrollBy(0, 80));
			await shot('liste');
			await manyRow().getByTestId('review-files-more').click();
			await expect(manyRow().getByTestId('review-file')).toHaveCount(11);
			await manyRow().getByTestId('review-files-more').evaluate((el) => el.scrollIntoView({ block: 'end' }));
			await page.evaluate(() => window.scrollBy(0, 80));
			await shot('liste-alle');
			// A named PDF opened in the app.
			await manyRow().getByTestId('review-file').filter({ hasText: 'Konzept-Startseite.pdf' }).getByTestId('file-open').click();
			await expect(page.getByTestId('file-viewer').getByTestId('pdf-page')).toHaveCount(2);
			await shot('pdf');
			await page.keyboard.press('Escape');
			// "Für dich": the review addressed to me with its files.
			await page.goto('/for-you');
			const mine = page.getByTestId('review-files').filter({ hasText: 'entwurf-200.png' }).first();
			await expect(mine.getByTestId('review-file')).toHaveCount(7);
			await mine.evaluate((el) => ((el as HTMLElement).style.scrollMarginTop = '180px', el.scrollIntoView({ block: 'start' })));
			await shot('fuer-dich');
			// The overview card (board) of the same task shows the same files.
			await page.goto('/overview');
			const oc = page.getByTestId('oc-card').filter({ hasText: many.title });
			await expect(oc.getByTestId('review-file')).toHaveCount(7);
			await oc.evaluate((el) => ((el as HTMLElement).style.scrollMarginTop = '80px', el.scrollIntoView({ block: 'start' })));
			await shot('uebersichtskarte');
			// Card with 210 attachments: the 199 other ones unfolded, then the other files in the chat unfolded.
			await openCard(many.title);
			const fold = dialog().getByTestId('attachments-fold');
			await expect(fold).toHaveText('Übrige Anhänge der Karte (199)');
			await fold.click();
			await expect(dialog().getByTestId('attachment')).toHaveCount(199);
			// The sticky tab bar of the card window must not cover the row: keep room above it.
			await fold.evaluate((el) => ((el as HTMLElement).style.scrollMarginTop = '96px', el.scrollIntoView({ block: 'start' })));
			await shot('viele-anhaenge');
			const chat = dialog().getByTestId('chat-files-toggle');
			await expect(chat).toHaveText('Übrige Dateien im Chat (199)');
			await chat.click();
			await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'entwurf-001.png' })).toHaveCount(1);
			// Start of the history: the first of the 199 other files right under the row.
			await dialog().getByTestId('chat-history').evaluate((el) => (el.scrollTop = 0));
			await chat.evaluate((el) => ((el as HTMLElement).style.scrollMarginTop = '96px', el.scrollIntoView({ block: 'start' })));
			await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'entwurf-001.png' })).toBeInViewport();
			await shot('datei-chat');
		});
	}
}
