import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 5F92BD16: the question card on "Für dich" and the login page say in plain words what to do. Needs a fresh backend
// database (bootstrap happens here): scripts/web-check.sh pwa-verstaendlich
// SHOT_DIR=<dir>: additionally writes the review pictures (phone and computer, light and dark).
test.describe.configure({ mode: 'serial' });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 860 };
const PROMPT = 'Soll der Knopf „Angebot anfragen“ oben oder unten stehen?';
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let website = '';

async function post<T>(url: string, data: unknown = {}): Promise<T> {
	const r = await page.request.post(url, { ...json, data });
	expect(r.ok(), `${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

/** Height and horizontal extent of every element, to judge "big and across the width". */
const boxes = (p: Page, testid: string) =>
	p.getByTestId(testid).evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ h: b.height, left: b.left, right: b.right, w: b.width })));

async function shoot(p: Page, name: string) {
	const dir = process.env.SHOT_DIR;
	if (!dir) return;
	for (const [device, size] of [['handy', PHONE], ['computer', DESKTOP]] as const) {
		await p.setViewportSize(size);
		await p.mouse.move(0, 0); // no hover state from the last click in the picture
		for (const scheme of ['light', 'dark'] as const) {
			await p.emulateMedia({ colorScheme: scheme });
			await p.waitForTimeout(400);
			await p.screenshot({ path: `${dir}/${name}-${device}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await p.emulateMedia({ colorScheme: 'light' });
}

async function loginPage(browser: Browser): Promise<Page> {
	return (await browser.newContext({ viewport: PHONE, baseURL: test.info().project.use.baseURL })).newPage();
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Alex Beispiel');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('nothing open yet: the status line says that no agent is working, without a counter', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await expect(page.getByTestId('now-entry-running')).toHaveText('Gerade arbeitet kein Agent');
	await expect(page.getByTestId('now-entry-waiting')).toHaveCount(0);
	await shoot(page, 'leer');

	website = (await post<{ id: string }>('/v1/projects', { name: 'Website-Relaunch' })).id;
	const taskID = (await post<{ id: string }>('/v1/tasks', { projectID: website, title: 'Startseite neu gestalten' })).id;
	await post(`/v1/tasks/${taskID}/questions`, { prompt: PROMPT, options: ['Oben', 'Unten'] });
});

test('"Für dich" on the phone: plain words and answer buttons across the card', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	const entry = page.getByTestId('now-entry');
	await expect(entry.getByTestId('now-entry-running')).toHaveText('Gerade arbeitet kein Agent');
	await expect(entry.getByTestId('now-entry-waiting')).toHaveText('· 1 Frage wartet auf dich');
	await expect(page.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' })).toHaveText('Nur an mich');
	await expect(page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' })).toHaveText('Ganzes Team');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	const card = page.getByTestId('needs-card').filter({ hasText: PROMPT });
	await expect(card.getByRole('button', { name: 'Jemand anderem geben', exact: true })).toBeVisible();

	const options = await boxes(page, 'question-option');
	expect(options).toHaveLength(2);
	for (const o of options) expect(o.h).toBeGreaterThanOrEqual(48);
	// Side by side, together as wide as the answer field below them.
	const field = await card.getByTestId('question-answer').locator('xpath=ancestor::form').boundingBox();
	expect(options[0].left).toBeLessThanOrEqual(field!.x + 1);
	expect(options[1].right).toBeGreaterThanOrEqual(field!.x + field!.width - 1);
	expect(Math.abs(options[0].w - options[1].w)).toBeLessThanOrEqual(2);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
	await shoot(page, 'fuer-dich');
});

test('while an agent works, the status line says who works', async () => {
	const report = async (data: unknown) => {
		const r = await page.request.put(`/v1/projects/${website}/session-status`, { ...json, data });
		expect(r.ok(), await r.text()).toBeTruthy();
	};
	await report({ sessionName: 'web-startseite', activity: 'Baut die neue Startseite' });
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	const entry = page.getByTestId('now-entry');
	await expect(entry.getByTestId('now-entry-running')).toHaveText('Gerade arbeitet ein Agent');
	await expect(entry.getByTestId('now-entry-waiting')).toHaveText('· 1 Frage wartet auf dich');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	await expect(page.getByTestId('needs-card').filter({ hasText: PROMPT })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
	await shoot(page, 'agent-arbeitet');

	await report({ sessionName: 'web-anmeldung', activity: 'Prüft die Anmeldung' });
	await page.reload();
	await expect(entry.getByTestId('now-entry-running')).toHaveText('Gerade arbeiten Agenten');
	await report({ sessionName: 'web-startseite', ended: true });
	await report({ sessionName: 'web-anmeldung', ended: true });
});

test('while a person works on a card they took over, the line says a person works, not an agent', async () => {
	const taskID = (await post<{ id: string }>('/v1/tasks', { projectID: website, title: 'Texte der Startseite überarbeiten' })).id;
	await post(`/v1/tasks/${taskID}/claim`);
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	const entry = page.getByTestId('now-entry');
	await expect(entry.getByTestId('now-entry-running')).toHaveText('Gerade arbeitet eine Person');
	await expect(entry.getByTestId('now-entry-waiting')).toHaveText('· 1 Frage wartet auf dich');
	await expect(entry).not.toContainText('Agent');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	await expect(page.getByTestId('needs-card').filter({ hasText: PROMPT })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
	await shoot(page, 'person-arbeitet');

	// A person and an agent at the same time: both are named.
	const r = await page.request.put(`/v1/projects/${website}/session-status`, { ...json, data: { sessionName: 'web-startseite', activity: 'Baut die neue Startseite' } });
	expect(r.ok(), await r.text()).toBeTruthy();
	await page.reload();
	await expect(entry.getByTestId('now-entry-running')).toHaveText('Gerade arbeiten Agenten und Personen');
	await shoot(page, 'person-und-agent-arbeiten');
	const end = await page.request.put(`/v1/projects/${website}/session-status`, { ...json, data: { sessionName: 'web-startseite', ended: true } });
	expect(end.ok(), await end.text()).toBeTruthy();
	const release = await page.request.delete(`/v1/tasks/${taskID}/claim`, { ...json, data: {} });
	expect(release.ok(), await release.text()).toBeTruthy();
});

test('"Für dich" at the computer: the card is at most 720 px wide', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/for-you');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	const card = page.getByTestId('needs-card').filter({ hasText: PROMPT });
	await expect(card).toBeVisible();
	const box = await card.boundingBox();
	expect(box!.width).toBeLessThanOrEqual(720);
	expect(box!.width).toBeGreaterThan(600);
});

test('long answers wrap instead of overflowing; several waiting things are named', async () => {
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'Büro' })).id;
	const taskID = (await post<{ id: string }>('/v1/tasks', { projectID, title: 'Drucker einrichten' })).id;
	await post(`/v1/tasks/${taskID}/questions`, {
		prompt: 'Welcher Drucker?',
		options: ['Der große Farbdrucker im Flur, auch wenn er zum Aufwärmen länger braucht', 'Der kleine am Schreibtisch', 'Keiner']
	});
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await expect(page.getByTestId('now-entry-waiting')).toHaveText('· 2 Fragen warten auf dich');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	await expect(page.getByTestId('needs-card').filter({ hasText: 'Welcher Drucker?' })).toBeVisible();
	for (const o of await boxes(page, 'question-option')) expect(o.right).toBeLessThanOrEqual(PHONE.width);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
	await shoot(page, 'fuer-dich-lange-antworten');

	await post(`/v1/tasks/${taskID}/review`, { summary: 'Drucker ist eingerichtet.' });
	await page.reload();
	await expect(page.getByTestId('now-entry-waiting')).toHaveText('· 2 Fragen und 1 Review warten auf dich');
});

test('answering with one of the big buttons: a failure keeps the card, then it goes and the count drops', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	const card = page.getByTestId('needs-card').filter({ hasText: PROMPT });
	const top = card.getByRole('button', { name: 'Oben', exact: true });
	await page.route('**/v1/questions/*/answer', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"Testfehler"}' }));
	await top.click();
	await expect(page.getByTestId('notice')).toBeVisible();
	await expect(top).toBeEnabled();
	await shoot(page, 'antwort-fehler');
	await page.unroute('**/v1/questions/*/answer');

	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	// Tap like a person, after the page settled: a counter request still in flight at the tap takes the answer off twice.
	await expect(page.getByTestId('now-entry-waiting')).toHaveText('· 2 Fragen und 1 Review warten auf dich');
	await page.waitForTimeout(3_000);
	await top.click();
	await expect(card).toHaveCount(0);
	await expect(page.getByTestId('now-entry-waiting')).toHaveText('· 1 Frage und 1 Review warten auf dich');
	await shoot(page, 'nach-antwort');
	await expect(page.getByTestId('now-entry-waiting')).toHaveText('· 1 Frage und 1 Review warten auf dich');
});

test('login: one line says what happens, the passkey button is big, the recovery code is named', async ({ browser }) => {
	const guest = await loginPage(browser);
	await guest.goto('/');
	const passkey = guest.getByRole('button', { name: 'Mit Passkey anmelden' });
	await expect(passkey).toBeVisible();
	expect((await passkey.boundingBox())!.height).toBeGreaterThanOrEqual(56);
	await expect(passkey).toHaveAccessibleDescription('Face ID, Touch ID oder Gerätesperre, ohne Passwort');
	await expect(guest.getByText('Face ID, Touch ID oder Gerätesperre, ohne Passwort')).toBeVisible();
	await shoot(guest, 'anmelden');
	await guest.setViewportSize(PHONE);
	await guest.getByRole('link', { name: 'Mit Wiederherstellungscode anmelden' }).click();
	await expect(guest.getByRole('heading', { name: 'Konto wiederherstellen' })).toBeVisible();
	await expect(guest.getByLabel('Wiederherstellungscode')).toBeVisible();
	await guest.context().close();
});
