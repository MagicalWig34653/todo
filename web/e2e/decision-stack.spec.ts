import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcp } from './support/oauth';
import { signedInPage } from './support/session';
import { stackToast } from './support/stack';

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
async function ask(key: string, projectID: string, title: string, prompt: string, options?: string[]) {
	const t = await task(projectID, title);
	const q = await mcp(mcpApi, token, 'ask_question', { taskID: t.id, prompt, ...(options ? { options } : {}), agentName: 'Claude' });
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
	token = (await connect(page, 'Claude Code', [cafe.id, shop.id], scopes)).token;
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });

	await ask('color', cafe.id, 'Buchungsseite gestalten', 'Welche Farbe soll der Knopf „Reservieren“ bekommen?', ['Tannengrün (passt zum Logo)', 'Terrakotta', 'Schwarz']);
	await ask('photos', cafe.id, 'Bildergalerie aufräumen', 'Soll ich die alten Fotos von 2021 löschen?', ['Ja', 'Nein']);
	await ask('text', shop.id, 'Versandtext schreiben', 'Wie soll die Überschrift über dem Warenkorb heißen?');
	const review = await task(cafe.id, 'Reservierung am Handy');
	const added = await mcp(mcpApi, token, 'add_attachment', { taskID: review.id, filename: 'reservieren.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-12', label: 'Reservierungsseite', platform: 'web' });
	expect(added).toBeTruthy();
	await mcp(mcpApi, token, 'request_review', { taskID: review.id, summary: 'Die Reservierung passt jetzt auf ein Handy. Bitte das Bild ansehen.', agentName: 'Claude' });
	await ask('hours', cafe.id, 'Startseite', 'Sollen die Öffnungszeiten direkt auf die Startseite?', ['Ja', 'Nein']);
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('newest on top; "Später" and "Rückgängig" stay in the view and tell the server nothing', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	await expect(page.getByTestId('stack-count')).toHaveText('5 warten auf dich');
	await expect(card()).toHaveCount(1);
	await expect(title()).toContainText('Öffnungszeiten');
	await expect(card().getByTestId('decision-waiting')).toContainText('1 Agent wartet');
	await expect(card().getByTestId('decision-recommendation')).toContainText('Ja');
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
	await expect(stackToast(page)).toContainText('„Ja“ wird gleich gesendet');
	await expect(title()).toContainText('passt jetzt auf ein Handy');
	await page.getByTestId('stack-toast-undo').click();
	await expect(title()).toContainText('Öffnungszeiten');
	await page.waitForTimeout(9_000);
	expect((await state('hours')).state).toBe('open');

	await drag(-200, 0);
	await expect(page.getByTestId('stack-count')).toHaveText('4 warten auf dich');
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
	await expect(page.getByTestId('stack-count')).toHaveText('3 warten auf dich');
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
	await drag(200, 0);
	await page.keyboard.press('j');
	await page.keyboard.press('1');
	await expect(title()).toContainText('alten Fotos');
	await expect(page.getByTestId('stack-count')).toHaveText('2 warten auf dich');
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
	await expect(stack().getByText('Nichts wartet auf deine Entscheidung')).toBeVisible();
	await expect.poll(async () => (await state('shopOnly')).answer, { timeout: 15_000 }).toBe('Gemüse zuerst');
});

test('pictures: light and dark, phone and computer, no sideways scrolling', async () => {
	// A fresh set on top: the review with its picture, a yes-or-no question above it.
	const t = await task(cafe.id, 'Speisekarte');
	await mcp(mcpApi, token, 'add_attachment', { taskID: t.id, filename: 'karte.png', mediaType: 'image/png', dataBase64: await mockup(), buildID: 'web-13', label: 'Entwurf der Startseite', platform: 'web' });
	const q = await mcp(mcpApi, token, 'ask_question', { taskID: t.id, prompt: 'Soll die Reservierung so auf die Startseite?', options: ['Ja', 'Nein'], agentName: 'Claude' });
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
				expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} ${device}`).toBe(true);
				// The picture is about the stack: its top edge at the top of the screen, so the card and its keys are in view.
				await p.getByTestId('stack-count').evaluate((e) => e.scrollIntoView({ block: 'start' }));
				if (dir) await p.screenshot({ path: `${dir}/stapel-${name}-${device}-${colorScheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
			}
			await context.close();
		}
	}
});
