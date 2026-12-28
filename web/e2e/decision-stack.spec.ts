import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcp } from './support/oauth';
import { signedInPage } from './support/session';
import { chooseMode } from './support/project';
import { bringUpExtra, stackToast } from './support/stack';

// Card 8D7100AF: the decision stack in "Für dich" and in the overview of a project. Invented data only.
// Needs a fresh backend database. Pictures: E2E_PICTURES=<dir>.
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
const scopes = 'projects:read tasks:read tasks:write comments:write attachments:write';
let page: Page;
let mcpApi: APIRequestContext;
let cafe: { id: string };
let shop: { id: string };
let token: string;
const questions: Record<string, string> = {};

async function task(projectID: string, title: string) {
	return (await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title } })).json()) as { id: string };
}
/** `harmless`: the agent's mark that allows swiping; without it the entry takes a tap. */
async function ask(key: string, projectID: string, title: string, prompt: string, options?: string[], extra: Record<string, unknown> = { harmless: true }) {
	const t = await task(projectID, title);
	const q = await mcp(mcpApi, token, 'ask_question', { taskID: t.id, prompt, ...(options ? { options } : {}), ...extra, agentName: 'Claude' });
	questions[key] = q.id as string;
	return t;
}
const state = async (key: string) => (await (await page.request.get(`/v1/questions/${questions[key]}`)).json()) as { state: string; answer?: string };

/** A screenshot of an invented booking page, as an agent would attach it. */
async function mockup(): Promise<string> {
	const context = await page.context().browser()!.newContext({ viewport: { width: 640, height: 360 } });
	const p = await context.newPage();
	await p.setContent(`<body style="margin:0;font:16px system-ui;background:#f4f1ea;color:#23261f">
		<header style="background:#2f5d45;color:#fff;padding:14px 24px;font-size:20px;font-weight:600">Gartencafé Lindenhof</header>
		<main style="padding:24px"><h1 style="margin:0 0 12px;font-size:26px">Tisch reservieren</h1>
		<div style="display:flex;gap:12px"><div style="flex:1;background:#fff;border-radius:10px;padding:14px">Samstag, 2. Januar<br><b>18:30 Uhr</b></div>
		<div style="flex:1;background:#fff;border-radius:10px;padding:14px">Personen<br><b>4</b></div></div>
		<p style="background:#fff;border-radius:10px;padding:14px">Heute geöffnet: 9 bis 22 Uhr</p>
		<button style="background:#2f5d45;color:#fff;border:0;border-radius:10px;padding:12px 22px;font:600 16px system-ui">Reservieren</button></main></body>`);
	const data = (await p.screenshot()).toString('base64');
	await context.close();
	return data;
}

const stack = (p: Page = page) => p.getByTestId('decision-stack');
const card = (p: Page = page) => stack(p).getByTestId('decision-card');
const title = (p: Page = page) => card(p).getByTestId('decision-title');

async function drag(dx: number, dy: number) {
	const handle = card().locator('[data-swipe-handle]');
	const box = (await handle.boundingBox())!;
	const x = box.x + box.width / 2, y = box.y + 12;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y + dy, { steps: 8 });
	await page.mouse.up();
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Kim Beispiel');
	cafe = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Gartencafé Website' } })).json();
	shop = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Hofladen Shop' } })).json();
	// The overview belongs to "Projektmanagement".
	for (const project of [cafe, shop]) {
		await page.goto(`/project/${project.id}`);
		await chooseMode(page, 'management');
	}
	token = (await connect(page, 'Claude Code', [cafe.id, shop.id], scopes)).token;
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });

	await ask('color', cafe.id, 'Buchungsseite gestalten', 'Welche Farbe soll der Knopf „Reservieren“ bekommen?', ['Tannengrün (passt zum Logo)', 'Terrakotta', 'Schwarz']);
	await ask('photos', cafe.id, 'Bildergalerie aufräumen', 'Soll ich die alten Fotos von 2021 löschen?', ['Ja', 'Nein'], {});
	await ask('text', shop.id, 'Versandtext schreiben', 'Wie soll die Überschrift über dem Warenkorb heißen?');
	const review = await task(cafe.id, 'Reservierung am Handy');
	const added = await mcp(mcpApi, token, 'add_attachment', { taskID: review.id, filename: 'reservieren.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-12', label: 'Reservierungsseite', platform: 'web' });
	expect(added).toBeTruthy();
	await mcp(mcpApi, token, 'request_review', { taskID: review.id, summary: 'Die Reservierung passt jetzt auf ein Handy. Bitte das Bild ansehen.', harmless: true, agentName: 'Claude' });
	await ask('hours', cafe.id, 'Startseite', 'Sollen die Öffnungszeiten direkt auf die Startseite?', ['Ja', 'Nein'], { harmless: true, recommendation: 'Ja' });
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('newest on top; "Später" and "Rückgängig" stay in the view and tell the server nothing', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	await expect(page.getByTestId('stack-count')).toHaveText('5 Entscheidungen, etwa 2 min');
	await expect(card()).toHaveCount(1);
	await expect(title()).toContainText('Öffnungszeiten');
	await expect(card().getByTestId('decision-waiting')).toContainText('1 Agent wartet');
	await expect(card().getByTestId('decision-recommendation')).toContainText('Ja');
	// Design template: what comes next stands beside the card, three equal keys below it.
	await expect(page.getByTestId('stack-up-next-row')).toHaveCount(4);
	await expect(page.getByTestId('stack-recent')).toHaveCount(0);
	const next = (await page.getByTestId('stack-up-next').boundingBox())!;
	const front = (await card().boundingBox())!;
	expect(next.x, 'a second column at the computer').toBeGreaterThan(front.x + front.width - 1);
	const widths = await card().getByTestId('decision-keys').locator('button').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().width)));
	expect(new Set(widths).size, `equal keys: ${widths}`).toBe(1);
	await expect(page.getByTestId('stack-keys')).toHaveText('Tasten: J Ja · N Nein · S Später · A Antworten');
	// Nothing of the old list is left beside it.
	await expect(page.getByTestId('needs-card')).toHaveCount(0);

	const writes: string[] = [];
	page.on('request', (r) => r.method() !== 'GET' && writes.push(`${r.method()} ${new URL(r.url()).pathname}`));
	await card().getByTestId('decision-later').click();
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await expect(card().getByTestId('decision-pictures').locator('img')).toBeVisible();
	await page.getByTestId('stack-undo').click();
	await expect(title()).toContainText('Öffnungszeiten');
	await page.keyboard.press('s');
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await page.keyboard.press('Control+z');
	await expect(title()).toContainText('Öffnungszeiten');
	await page.keyboard.press('s');
	expect(writes).toEqual([]);

	// Opened anew, the newest is on top again.
	await page.reload();
	await expect(title()).toContainText('Öffnungszeiten');
});

test('a swipe decides only after a moment; "Rückgängig" keeps it from the agent', async () => {
	await drag(200, 10);
	await expect(stackToast(page)).toContainText('„Ja“ wird gesendet');
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	// One "Rückgängig" only: the key of the card. The toast says what happens and covers none of the keys.
	await expect(page.getByRole('button', { name: 'Rückgängig' })).toHaveCount(1);
	const size = page.viewportSize()!;
	await page.setViewportSize({ width: 390, height: 844 });
	const message = (await stackToast(page).boundingBox())!;
	const key = (await page.getByTestId('stack-undo').boundingBox())!;
	expect(message.y >= key.y + key.height || message.y + message.height <= key.y, 'the toast leaves "Rückgängig" free').toBe(true);
	if (process.env.E2E_PICTURES) await page.screenshot({ path: `${process.env.E2E_PICTURES}/einblendung-handy.png`, animations: 'disabled' });
	await page.setViewportSize(size);
	await page.getByTestId('stack-undo').click();
	await expect(title()).toContainText('Öffnungszeiten');
	await page.waitForTimeout(9_000);
	expect((await state('hours')).state).toBe('open');

	await drag(-200, 0);
	await expect(page.getByTestId('stack-count')).toHaveText('4 Entscheidungen, etwa 2 min');
	await expect(page.getByTestId('stack-recent-row')).toContainText('Nein');
	await expect.poll(async () => (await state('hours')).answer, { timeout: 15_000 }).toBe('Nein');
});

test('a review: swipe down is "Später", "Nein" asks what to change', async () => {
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await drag(0, 160);
	await expect(title()).not.toContainText('passt jetzt auf ein Handy');
	await page.getByTestId('stack-undo').click();
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await drag(-200, 0);
	await expect(card().getByTestId('decision-field')).toBeFocused();
	await expect(card().getByTestId('decision-yes')).toBeEnabled();
	await card().getByTestId('decision-field').fill('Der Knopf darf größer sein.');
	await expect(card().getByTestId('decision-yes')).toBeDisabled();
	await card().getByTestId('decision-field').fill('');
	await card().getByTestId('decision-reply').click();
	await card().getByTestId('decision-field').fill('Sieht gut aus, ich schaue es mir am Abend an.');
	await card().getByTestId('decision-send').click();
	await expect(stackToast(page)).toContainText('An die Karte geschrieben');
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await card().getByTestId('decision-yes').click();
	await expect(page.getByTestId('stack-count')).toHaveText('3 Entscheidungen, etwa 2 min');
});

test('an own answer goes to the question it was written on', async () => {
	await expect(title()).toContainText('Überschrift über dem Warenkorb');
	await card().getByTestId('decision-field').fill('Dein Korb');
	await card().getByTestId('decision-send').click();
	await expect.poll(async () => (await state('text')).answer, { timeout: 15_000 }).toBe('Dein Korb');
});

test('deleting is never a swipe or a key, only a deliberate tap', async () => {
	await expect(title()).toContainText('alten Fotos');
	await expect(card().getByTestId('decision-tap-only')).toBeVisible();
	// Nobody recommended anything, no answer is put forward, and the key line names only what works here.
	await expect(card().getByTestId('decision-recommendation')).toHaveCount(0);
	await expect(card().getByTestId('decision-option')).toHaveCount(2);
	for (const option of await card().getByTestId('decision-option').all()) await expect(option).toHaveClass(/surface-key/);
	await expect(page.getByTestId('stack-keys')).not.toContainText('Ja');
	await drag(200, 0);
	await page.keyboard.press('j');
	await page.keyboard.press('1');
	await expect(title()).toContainText('alten Fotos');
	await expect(page.getByTestId('stack-count')).toHaveText('2 Entscheidungen, etwa 1 min');
	await card().getByTestId('decision-option').filter({ hasText: 'Nein' }).click();
	await expect.poll(async () => (await state('photos')).answer, { timeout: 15_000 }).toBe('Nein');
});

test('the overview of a project shows the same stack for that project only', async () => {
	await ask('shopOnly', shop.id, 'Bezahlen', 'Welche Reihenfolge im Menü?', ['Obst zuerst', 'Gemüse zuerst']);
	await page.goto(`/project/${cafe.id}/overview`);
	await page.getByTestId('cc-section-decide').click();
	await expect(page.getByTestId('cc-count-decide')).toHaveText('1');
	await expect(title()).toContainText('Welche Farbe');
	await page.goto(`/project/${shop.id}/overview`);
	await page.getByTestId('cc-section-decide').click();
	await expect(title()).toContainText('Reihenfolge im Menü');
	await card().getByTestId('decision-option').filter({ hasText: 'Gemüse' }).click();
	await expect(stack().getByTestId('stack-done')).toContainText('Alles entschieden');
	await expect(page.getByTestId('stack-recent-row')).toContainText('Gemüse zuerst');
	await expect.poll(async () => (await state('shopOnly')).answer, { timeout: 15_000 }).toBe('Gemüse zuerst');
});

test('a finger swipes on the text and on the picture', async () => {
	await ask('finger', shop.id, 'Newsletter', 'Soll der Newsletter am Freitag erscheinen?', ['Ja', 'Nein']);
	const t = await task(shop.id, 'Startbild');
	await mcp(mcpApi, token, 'add_attachment', { taskID: t.id, filename: 'bild.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-14', label: 'Startbild', platform: 'web' });
	const q = await mcp(mcpApi, token, 'ask_question', { taskID: t.id, prompt: 'Passt das Startbild so?', options: ['Ja', 'Nein'], harmless: true, agentName: 'Claude' });
	questions.picture = q.id as string;
	const context = await page.context().browser()!.newContext({ storageState: await page.context().storageState(), viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	const phone = await context.newPage();
	const touch = await context.newCDPSession(phone);
	/** A real touch gesture: it passes the browser's own scrolling rules, a mouse drag would not. */
	const swipe = async (testid: string) => {
		const box = (await card(phone).getByTestId(testid).boundingBox())!;
		const x = box.x + box.width / 2 - 70, y = box.y + box.height / 2;
		await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
		for (let i = 1; i <= 10; i++) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 17, y: y + i }] });
		await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	};
	await phone.goto(`/project/${shop.id}/overview`);
	await phone.getByTestId('cc-section-decide').click();
	await expect(title(phone)).toContainText('Startbild');
	await expect.poll(() => card(phone).locator('img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
	await swipe('decision-pictures');
	await expect(title(phone)).toContainText('Newsletter');
	await expect(phone.getByTestId('file-viewer'), 'a swipe is not a tap on the picture').toHaveCount(0);
	await swipe('decision-title');
	await expect(card(phone)).toHaveCount(0);
	await expect.poll(async () => (await state('picture')).answer, { timeout: 15_000 }).toBe('Ja');
	await expect.poll(async () => (await state('finger')).answer, { timeout: 15_000 }).toBe('Ja');
	await context.close();
});

test('the overview on a phone shows the first card and its keys without scrolling; the board decides nothing', async () => {
	const t = await task(shop.id, 'Kasse');
	await mcp(mcpApi, token, 'add_attachment', { taskID: t.id, filename: 'kasse.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-15', label: 'Kasse', platform: 'web' });
	await mcp(mcpApi, token, 'request_review', { taskID: t.id, summary: 'Die Kasse ist fertig. Bitte Datum und Personenzahl ansehen.', harmless: true, agentName: 'Claude' });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${shop.id}/overview`);
	await expect(page.getByTestId('cc-board')).toBeVisible();
	await expect(page.getByTestId('oc-review-waits')).toBeVisible();
	for (const id of ['question-answer', 'question-option', 'review-accept', 'review-changes']) await expect(page.getByTestId('cc-board').getByTestId(id)).toHaveCount(0);
	await page.getByTestId('cc-section-decide').click();
	await expect(card()).toHaveAttribute('data-kind', 'review');
	await expect(card().getByTestId('decision-pictures').locator('img')).toBeVisible();
	await expect(title()).toContainText('Datum und Personenzahl');
	const dir = process.env.E2E_PICTURES;
	if (dir) await page.screenshot({ path: `${dir}/ueberblick-handy-review.png`, animations: 'disabled' });
	await expect(card().getByTestId('decision-yes')).toBeInViewport({ ratio: 1 });
	await expect(card().getByTestId('decision-pictures')).toBeInViewport({ ratio: 1 });
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await page.setViewportSize({ width: 1280, height: 900 });
});

test('a deletion request stands in the stack of its project, too', async () => {
	const t = await task(cafe.id, 'Alte Entwürfe');
	const added = await mcp(mcpApi, token, 'add_attachment', { taskID: t.id, filename: 'alt.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-16', label: 'Alter Entwurf', platform: 'web' });
	// A deletion is never done at once: the agent only gets "confirmation_required".
	await expect(mcp(mcpApi, token, 'delete_attachment', { attachmentID: (added.attachmentID ?? added.id) as string })).rejects.toThrow('confirmation_required');
	await page.goto(`/project/${cafe.id}/overview`);
	await page.getByTestId('cc-section-decide').click();
	await expect(page.getByTestId('stack-extra').or(card())).toBeVisible();
	await expect(await bringUpExtra(page, 'confirm-card')).toContainText('Alte Entwürfe');
	// Waiting its turn, the request says what it would do.
	await page.reload();
	await page.getByTestId('cc-section-decide').click();
	await expect(page.getByTestId('stack-up-next-row').or(page.getByTestId('confirm-card')).filter({ hasText: /alt\.png.*löschen/ })).toHaveCount(1);
	if (process.env.E2E_PICTURES) {
		const size = page.viewportSize()!;
		await page.setViewportSize({ width: 390, height: 844 });
		await page.screenshot({ path: `${process.env.E2E_PICTURES}/loeschanfrage-projekt-handy.png`, animations: 'disabled' });
		await page.setViewportSize(size);
	}
});

test('pictures: light and dark, phone and computer, no sideways scrolling', async () => {
	// A fresh set on top: the review with its picture, a yes-or-no question above it.
	const t = await task(cafe.id, 'Speisekarte');
	await mcp(mcpApi, token, 'add_attachment', { taskID: t.id, filename: 'karte.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-13', label: 'Entwurf der Startseite', platform: 'web' });
	const q = await mcp(mcpApi, token, 'ask_question', { taskID: t.id, prompt: 'Soll die Reservierung so auf die Startseite?', options: ['Ja', 'Nein'], harmless: true, agentName: 'Claude' });
	expect(q.id).toBeTruthy();
	const dir = process.env.E2E_PICTURES;
	const storageState = await page.context().storageState();
	const sizes = { handy: { width: 390, height: 844 }, rechner: { width: 1280, height: 900 } };
	for (const [device, viewport] of Object.entries(sizes)) {
		for (const colorScheme of ['light', 'dark'] as const) {
			const context = await page.context().browser()!.newContext({ storageState, viewport, colorScheme, hasTouch: device === 'handy', serviceWorkers: 'block' });
			const p = await context.newPage();
			for (const [name, path] of [['fuer-dich', '/for-you'], ['projekt', `/project/${cafe.id}/overview`]] as const) {
				await p.goto(path);
				if (name === 'projekt') await p.getByTestId('cc-section-decide').click();
				await expect(card(p)).toBeVisible();
				await expect.poll(() => card(p).locator('img').first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
				await expect(card(p).getByTestId('decision-yes'), `keys without scrolling: ${name} ${device}`).toBeInViewport({ ratio: 1 });
				expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} ${device}`).toBe(true);
				if (dir) await p.screenshot({ path: `${dir}/stapel-${name}-${device}-${colorScheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
			}
			await context.close();
		}
	}
});

// The instant component (card AC2D6402) sends for the stack: a refusal brings the card back and never loses typed text.
test('a refused own answer comes back with its text, also after a reload', async () => {
	test.setTimeout(90_000);
	await ask('refused', shop.id, 'Grußkarte', 'Welcher Satz soll auf der Grußkarte stehen?');
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	await expect(title()).toContainText('Grußkarte');
	await page.route('**/v1/questions/*/answer', (route) => route.fulfill({ status: 500, json: { code: 'internal', message: 'x' } }));
	await card().getByTestId('decision-field').fill('Schön, dass du da warst');
	await card().getByTestId('decision-send').click();
	await expect(page.getByText('wurde nicht gespeichert').first()).toBeVisible({ timeout: 20_000 });
	await expect(card().getByTestId('decision-field')).toHaveValue('Schön, dass du da warst');
	// A refused text that still waits makes the browser ask before leaving.
	page.on('dialog', (d) => void d.accept());
	await page.reload();
	await expect(card().getByTestId('decision-field')).toHaveValue('Schön, dass du da warst', { timeout: 20_000 });
	if (process.env.E2E_PICTURES) {
		for (const [device, size] of [['handy', { width: 390, height: 844 }], ['rechner', { width: 1280, height: 900 }]] as const)
			for (const [scheme, tone] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
				await page.setViewportSize(size);
				await page.emulateMedia({ colorScheme: scheme });
				await page.reload();
				await expect(card().getByTestId('decision-field')).toHaveValue('Schön, dass du da warst', { timeout: 20_000 });
				await card().getByTestId('decision-send').click();
				await expect(page.getByText('wurde nicht gespeichert').first()).toBeVisible({ timeout: 20_000 });
				await card().getByTestId('decision-field').evaluate((e) => e.scrollIntoView({ block: 'center' }));
				await page.screenshot({ path: `${process.env.E2E_PICTURES}/abgelehnt-${device}-${tone}.png`, animations: 'disabled' });
			}
		await page.emulateMedia({ colorScheme: null });
	}
	await page.unroute('**/v1/questions/*/answer');
	await card().getByTestId('decision-send').click();
	await expect.poll(async () => (await state('refused')).answer, { timeout: 15_000 }).toBe('Schön, dass du da warst');
});

test('a lost answer is not called "not saved"', async () => {
	await ask('lost', shop.id, 'Aushang', 'Welche Überschrift soll der Aushang bekommen?');
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	await expect(title()).toContainText('Aushang');
	await page.route('**/v1/questions/*/answer', (route) => route.abort('connectionfailed'));
	await card().getByTestId('decision-field').fill('Sommerfest');
	await card().getByTestId('decision-send').click();
	await expect(page.getByText('Unklar, ob').first()).toBeVisible({ timeout: 20_000 });
	await expect(page.getByText('wurde nicht gespeichert')).toHaveCount(0);
	await expect(card().getByTestId('decision-field')).toHaveValue('Sommerfest');
	await page.unroute('**/v1/questions/*/answer');
	await card().getByTestId('decision-send').click();
	await expect.poll(async () => (await state('lost')).answer, { timeout: 15_000 }).toBe('Sommerfest');
});
