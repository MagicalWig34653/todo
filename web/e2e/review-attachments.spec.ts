import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { readFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { makePdf } from './support/pdf';
import { waitForStableVisuals } from './support/visuals';
import { chooseMode } from './support/project';
import { bringUp } from './support/stack';

// Card 4667F414: a review names the attachments to look at; the others stay reachable but folded away.
// Against the real backend with a fresh database: scripts/web-check.sh review-attachments
// Reviews are handled on the project's overview tab (the account-wide overview page is gone).
let overviewPath = '';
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
const PDF = makePdf([
	['Konzept Regenkarte', 'Ziel: Regen der naechsten zwei Stunden auf einen Blick.', 'Farben: hell = wenig, dunkel = viel Regen.'],
	['Seite 2: Offene Fragen', 'Soll die Karte auch Gewitter zeigen?']
]);

const named = { title: 'Regenkarte für morgen', id: '' };
const plain = { title: 'Warnstufen prüfen', id: '' };
const dialog = () => page.getByTestId('card-dialog');

/** The stack of the project overview with the review of this card on top. */
async function openStack(title: string) {
	await page.goto(overviewPath);
	await page.getByTestId('cc-section-decide').click();
	return bringUp(page, { hasText: title });
}
async function openCard(title: string) {
	await (await openStack(title)).getByTestId('decision-open').click();
	await expect(dialog().getByTestId('card-decide')).toBeVisible();
}
async function loaded() {
	// A tile a phone folds away is display:none, its lazy picture never loads.
	await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('[data-testid="review-file"] img')].filter((i) => i.checkVisibility()).every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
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
	overviewPath = `/project/${projectID}/overview`;
	await page.goto(`/project/${projectID}`);
	await chooseMode(page, 'management');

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

test('the review card shows exactly the named files, none for a review without a list', async () => {
	const card = await openStack(named.title);
	const files = card.getByTestId('review-file');
	await expect(files).toHaveCount(2);
	await expect(files.nth(0)).toContainText('regenkarte-neu.png');
	await expect(files.nth(1)).toContainText('Konzept-Regenkarte.pdf');
	await expect(card).not.toContainText('alter-entwurf');
	await expect((await bringUp(page, { hasText: plain.title })).getByTestId('review-files')).toHaveCount(0);
});

test('a named PDF opens inside the app, page by page', async () => {
	const pdfRow = (await openStack(named.title)).getByTestId('review-file').filter({ hasText: 'Konzept-Regenkarte.pdf' });
	await pdfRow.getByTestId('file-open').click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer).toBeVisible();
	await expect(viewer).toContainText('Konzept-Regenkarte.pdf');
	await expect(viewer.getByTestId('pdf-page')).toHaveCount(2);
	expect(await viewer.getByTestId('pdf-page').first().evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(100);
	await page.keyboard.press('Escape');
	await expect(viewer).toHaveCount(0);
});

test('a PDF that fails to load says so and loads with "Erneut versuchen"', async () => {
	const card = await openStack(named.title);
	let fail = true;
	await page.route('**/v1/attachments/*/download*', (route) => (fail ? route.abort() : route.continue()));
	await card.getByTestId('review-file').filter({ hasText: 'Konzept-Regenkarte.pdf' }).getByTestId('file-open').click();
	const viewer = page.getByTestId('file-viewer');
	await expect(viewer.getByTestId('file-viewer-failed')).toBeVisible();
	await expect(viewer.getByTestId('pdf-page')).toHaveCount(0);
	fail = false;
	await viewer.getByTestId('file-viewer-failed').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(viewer.getByTestId('pdf-page')).toHaveCount(2);
	await expect(viewer.getByTestId('pdf-page-label').first()).toHaveText('Seite 1 von 2');
	await expect(viewer.getByTestId('file-viewer-failed')).toHaveCount(0);
	await page.unroute('**/v1/attachments/*/download*');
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
	for (let n = 1; n <= 7; n++) pics.push(await upload(id, `skizze-${n}.png`, 'image/png', Buffer.concat([image('windkarte'), Buffer.from(`#${n}`)]))); // unique bytes: equal files show once (card BE8064D1)
	const pdf = await upload(id, 'Konzept-Skizzen.pdf', 'application/pdf', PDF);
	await post(`/v1/tasks/${id}/review`, { summary: 'Sieben Skizzen und das Konzept.', agentName: 'Claude Code', attachmentIDs: [...pics, pdf] });
	const seven = await openStack('Sieben Entwürfe');
	const files = seven.getByTestId('review-file');
	await expect(files.filter({ hasText: 'Konzept-Skizzen.pdf' })).toBeVisible();
	await expect(files).toHaveCount(7);
	await expect(seven.getByTestId('review-files-more')).toHaveText('Alle 8 Dateien zeigen');
	await seven.getByTestId('review-files-more').click();
	await expect(files).toHaveCount(8);
});

test('card detail: named files at the review, the other attachments folded but reachable', async () => {
	await openCard(named.title);
	await expect(dialog().getByTestId('card-decide').getByTestId('review-file')).toHaveCount(2);
	// One way to fold, the same words and numbers in both places: the two files the review names are not "other" files.
	const others = dialog().getByTestId('attachments-fold');
	const chat = dialog().getByTestId('chat-files-toggle');
	await expect(others).toHaveText('Ältere Anhänge (2)');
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
	// The review marked the older result files superseded (card BE8064D1): they wait in the closed group "Überholt" inside the fold.
	await dialog().getByTestId('attachments-superseded').locator('summary').click();
	await expect(dialog().getByTestId('attachment').first()).toBeVisible();
	await expect(dialog().getByTestId('attachments-superseded')).toContainText('alter-entwurf-wind.png');
	await expect(dialog().getByTestId('attachments-superseded')).not.toContainText('regenkarte-neu.png');
});

test('card detail without a list stays as before', async () => {
	// The attachment list belongs to the task window; the stack's own "open" leads to the review window.
	await page.goto(`${overviewPath}?card=task:${plain.id}`);
	await expect(dialog().getByTestId('card-decide')).toBeVisible();
	await expect(dialog().getByTestId('review-files')).toHaveCount(0);
	await expect(dialog().getByTestId('attachments-fold')).toHaveCount(0);
	await expect(dialog().getByTestId('attachment')).toHaveCount(1);
	await expect(dialog().getByTestId('attachment')).toBeVisible();
	await expect(dialog().getByTestId('chat-files-toggle')).toHaveCount(0);
	await expect(dialog().getByTestId('comment-attachment')).toHaveCount(1);
});

// Card 5E6CA66C: four places on a phone, the upload time once above the grid, pictures shown whole.
test.describe('file tiles', () => {
	const elf = { title: 'Elf Entwürfe', id: '' };
	const row = () => page.getByTestId('decision-card').filter({ hasText: elf.title });
	const tiles = () => row().getByTestId('review-file').filter({ visible: true });
	const more = () => row().getByTestId('review-files-more');
	const heading = () => row().getByTestId('review-files').getByRole('heading');
	const times = () => row().getByTestId('review-file-time');
	/** The server stamps each upload itself and a run may cross a minute, so the list gets the times the test needs. */
	async function stampUploads(of: (filename: string) => string) {
		await page.route(`**/v1/tasks/${elf.id}/attachments`, async (route) => {
			const response = await route.fetch();
			const list = (await response.json()) as { filename: string; createdAt: string }[];
			await route.fulfill({ response, json: list.map((a) => ({ ...a, createdAt: of(a.filename) })) });
		});
	}

	test.beforeAll(async () => {
		const projectID = (await (await page.request.get(`/v1/tasks/${named.id}/context`)).json()).task.projectID as string;
		elf.id = (await post<{ id: string }>('/v1/tasks', { projectID, title: elf.title })).id;
		const ids: string[] = [];
		for (let n = 1; n <= 10; n++) ids.push(await upload(elf.id, `kachel-${n}.png`, 'image/png', Buffer.concat([image('windkarte'), Buffer.from(`#elf${n}`)])));
		ids.push(await upload(elf.id, 'Konzept-Kacheln.pdf', 'application/pdf', PDF));
		await post(`/v1/tasks/${elf.id}/review`, { summary: 'Zehn Kacheln und das Konzept.', agentName: 'Claude Code', attachmentIDs: ids });
	});
	test.afterAll(async () => {
		await page.unrouteAll({ behavior: 'wait' });
		await page.setViewportSize({ width: 1280, height: 900 });
	});

	test('a phone shows four tiles with the PDF, a computer six pictures and the PDF', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		await openStack(elf.title);
		await expect(tiles()).toHaveCount(4);
		await expect(tiles().nth(3)).toContainText('Konzept-Kacheln.pdf');
		await expect(more()).toHaveText('Alle 11 Dateien zeigen');
		await more().click();
		await expect(tiles()).toHaveCount(11);
		await expect(more()).toHaveText('Weniger zeigen');
		await more().click();
		await expect(tiles()).toHaveCount(4);
		await page.setViewportSize({ width: 1280, height: 900 });
		await expect(tiles()).toHaveCount(7);
		await expect(more()).toBeVisible();
		// The narrow card of the overview board on a computer is not a phone: it keeps its six pictures and the PDF.
		await page.goto(overviewPath);
		const card = page.getByTestId('oc-card').filter({ hasText: elf.title });
		await expect(card.getByTestId('review-file').filter({ visible: true })).toHaveCount(7);
		expect((await card.boundingBox())!.width, 'a narrow card, two columns').toBeLessThan(448);
	});

	test('pictures in the tiles show whole', async () => {
		await openStack(elf.title);
		await expect(tiles().first().locator('img')).toHaveCSS('object-fit', 'contain');
	});

	test('one upload time stands once above the grid', async () => {
		await stampUploads(() => '2025-12-14T17:10:00Z');
		await openStack(elf.title);
		await expect(heading()).toHaveText('Zum Ansehen (11) · hochgeladen 14.12.2025, 18:10');
		await expect(times()).toHaveCount(0);
		await page.unrouteAll({ behavior: 'wait' });
	});

	test('differing upload times stay in the tiles', async () => {
		await stampUploads((name) => (name === 'kachel-1.png' ? '2025-12-13T09:00:00Z' : '2025-12-14T17:10:00Z'));
		await openStack(elf.title);
		await expect(heading()).toHaveText('Zum Ansehen (11)');
		await expect(times().first()).toHaveText('Hochgeladen 13.12.2025, 10:00');
		await page.unrouteAll({ behavior: 'wait' });
	});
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
	for (let n = 1; n <= 209; n++) ids.push(await upload(many.id, `entwurf-${String(n).padStart(3, '0')}.png`, 'image/png', Buffer.concat([image(pics[n % 3]), Buffer.from(`#${n}`)]))); // unique bytes: equal files would show once (card BE8064D1)
	const pdf = await upload(many.id, 'Konzept-Startseite.pdf', 'application/pdf', PDF);
	await post(`/v1/tasks/${many.id}/review`, {
		summary: 'Neue Startseite: zehn Entwürfe und das Konzept. Bitte die Auswahl ansehen.', reviewerID: me, attachmentIDs: [...ids.slice(-10), pdf]
	});
}
const manyRow = () => page.getByTestId('decision-card').filter({ hasText: many.title });

/** Scrolls `target` so it sits `margin` px below the top (or above the bottom), clear of sticky bars and the bottom navigation. */
async function place(target: Locator, edge: 'top' | 'bottom', margin: number) {
	await target.evaluate(
		(el, [edge, margin]) => {
			const style = (el as HTMLElement).style;
			if (edge === 'top') style.scrollMarginTop = `${margin}px`;
			else style.scrollMarginBottom = `${margin}px`;
			el.scrollIntoView({ block: edge === 'top' ? 'start' : 'end' });
		},
		[edge, margin] as const
	);
}
/** What the caption promises is fully in the picture: every corner of `target` is on screen and not covered by another layer. */
async function clear(target: Locator, what: string) {
	const covered = await target.evaluate((el) => {
		const r = el.getBoundingClientRect();
		// 14 px inside: rounded corners are not part of the box for hit testing.
		const points = [[r.left + 14, r.top + 14], [r.right - 14, r.top + 14], [r.left + 14, r.bottom - 14], [r.right - 14, r.bottom - 14]];
		return points.filter(([x, y]) => {
			if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return true;
			const hit = document.elementFromPoint(x, y);
			return !hit || !(el === hit || el.contains(hit));
		}).length;
	});
	expect.soft(covered, `${what}: corners cut off or covered`).toBe(0);
}

for (const width of [390, 1280]) {
	for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
		test(`screenshots ${width} ${name}`, async () => {
			test.setTimeout(300_000);
			await seedMany();
			const phone = width === 390;
			const size = phone ? 'handy' : 'computer';
			const shot = async (scene: string) => {
				await waitForStableVisuals(page);
				await noOverflow();
				await page.screenshot({ path: `${SHOTS}/${scene}-${size}-${name}.png` });
			};
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height: phone ? 844 : 900 });
			// Card detail: the review with its named files from its first line on, below the sticky tab bar of the card window.
			await openCard(named.title);
			await loaded();
			const decide = dialog().getByTestId('card-decide');
			await place(decide, 'top', 72);
			// The review box itself (the conversation below it may run on under the window edge).
			await clear(decide.getByTestId('review-files'), 'named files of the review');
			await clear(decide.getByRole('button', { name: 'Freigeben', exact: true }), '"Freigeben"');
			await shot('review');
			await dialog().getByTestId('attachments-fold').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await shot('uebrige');
			// Stack card: eleven files, six tiles, the PDF tile and one button for the rest.
			await openStack(many.title);
			await expect(manyRow().getByTestId('review-file')).toHaveCount(7);
			const pdfTile = () => manyRow().getByTestId('review-file').filter({ hasText: 'Konzept-Startseite.pdf' });
			const more = manyRow().getByTestId('review-files-more');
			await expect(pdfTile()).toBeVisible();
			await expect(more).toHaveText('Alle 11 Dateien zeigen');
			const heading = manyRow().getByText('Zum Ansehen (11)');
			if (phone) {
				// The phone shows the review from its first line; the PDF tile and the button follow in the next picture.
				await place(manyRow(), 'top', phone ? 64 : 16);
				await clear(heading, 'list heading');
				await shot('liste');
				await place(more, 'bottom', phone ? 190 : 96);
				await clear(pdfTile(), 'PDF tile');
				await clear(more, '"Alle 11 Dateien zeigen"');
				await shot('liste-pdf');
			} else {
				await place(manyRow(), 'top', phone ? 64 : 16);
				await clear(heading, 'list heading');
				await clear(pdfTile(), 'PDF tile');
				await clear(more, '"Alle 11 Dateien zeigen"');
				await shot('liste');
			}
			await more.click();
			await expect(manyRow().getByTestId('review-file')).toHaveCount(11);
			await place(more, 'bottom', phone ? 190 : 24);
			await clear(pdfTile(), 'PDF tile after unfolding');
			await clear(more, '"Weniger zeigen"');
			await shot('liste-alle');
			// A named PDF opened in the app, with the page number under the first page.
			await pdfTile().getByTestId('file-open').click();
			const viewer = page.getByTestId('file-viewer');
			await expect(viewer.getByTestId('pdf-page')).toHaveCount(2);
			const label = viewer.getByTestId('pdf-page-label').first();
			// The page number in the middle: the end of page 1 above it, the heading of page 2 below it (a page is taller than the window).
			await label.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await clear(label, '"Seite 1 von 2"');
			await expect(viewer.getByTestId('pdf-page').nth(1)).toBeInViewport();
			await shot('pdf');
			await page.keyboard.press('Escape');
			// "Für dich": the review addressed to me, scrolled to its PDF tile and the button below it.
			await page.goto('/for-you');
			await bringUp(page, { hasText: many.title });
			const mine = page.getByTestId('review-files').filter({ hasText: 'entwurf-200.png' }).first();
			await expect(mine.getByTestId('review-file')).toHaveCount(7);
			const minePdf = mine.getByTestId('review-file').filter({ hasText: 'Konzept-Startseite.pdf' });
			await place(mine.getByTestId('review-files-more'), 'bottom', phone ? 190 : 24);
			await clear(minePdf, 'PDF tile in "Für dich"');
			await shot('fuer-dich');
			// The overview card (board) of the same task: the whole card if it fits, else down to its PDF tile.
			await page.goto(overviewPath);
			const oc = page.getByTestId('oc-card').filter({ hasText: many.title });
			await expect(oc.getByTestId('review-file')).toHaveCount(7);
			const ocPdf = oc.getByTestId('review-file').filter({ hasText: 'Konzept-Startseite.pdf' });
			await place(oc, 'top', phone ? 64 : 16);
			if ((await oc.boundingBox())!.height > (phone ? 844 - 72 - 96 : 900 - 72 - 16)) await place(ocPdf, 'bottom', phone ? 190 : 16);
			await clear(ocPdf, 'PDF tile in the overview card');
			await shot('uebersichtskarte');
			// Card with 210 attachments: the 199 other ones unfolded, then the other files in the chat unfolded.
			await openCard(many.title);
			const fold = dialog().getByTestId('attachments-fold');
			await expect(fold).toHaveText('Ältere Anhänge (199)');
			await fold.click();
			await expect(dialog().getByTestId('attachment')).toHaveCount(199);
			await place(fold, 'top', 72);
			await clear(fold, 'row "Ältere Anhänge"');
			await shot('viele-anhaenge');
			const chat = dialog().getByTestId('chat-files-toggle');
			await expect(chat).toHaveText('Übrige Dateien im Chat (199)');
			await chat.click();
			await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'entwurf-001.png' })).toHaveCount(1);
			await dialog().getByTestId('chat-history').evaluate((el) => (el.scrollTop = 0));
			await place(chat, 'top', 72);
			await clear(chat, 'row "Übrige Dateien im Chat"');
			await expect(dialog().getByTestId('comment-attachment').filter({ hasText: 'entwurf-001.png' })).toBeInViewport();
			await shot('datei-chat');
		});
	}
}
