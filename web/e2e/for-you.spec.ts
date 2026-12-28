import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { barNames } from './support/areas';
import { bringUp, SENT } from './support/stack';

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/for-you.spec.ts --project=chromium
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Feed Tester');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('empty state, then a stack card with yes and no and a progress post; answering removes the card', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	await expect(page).toHaveURL(/\/for-you$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Für dich');
	await expect(page.getByText('Alles ruhig')).toBeVisible();

	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Feedprojekt' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Feedaufgabe' } })).json();
	expect((await page.request.post(`/v1/tasks/${task.id}/progress-notes`, { ...json, data: { note: 'Halbzeit erreicht', percent: 50 } })).status()).toBe(201);
	expect((await page.request.post(`/v1/tasks/${task.id}/questions`, { ...json, data: { prompt: 'Mobil zuerst?', options: ['Ja', 'Nein'], harmless: true, blocking: true } })).status()).toBe(201);

	await page.goto('/for-you');
	const card = page.getByTestId('decision-card').filter({ hasText: 'Mobil zuerst?' });
	await expect(card).toBeVisible();
	await expect(page.getByTestId('post-card').filter({ hasText: 'Halbzeit erreicht' })).toBeVisible();
	// Device look (card 5ED46CE1): catalog module, both keys alike (none is put forward, card 8D7100AF), progress as ticks.
	await expect(card.locator('[data-slot="card"]')).toBeVisible();
	await expect(card.getByTestId('decision-yes')).toHaveClass(/surface-key/);
	await expect(card.getByTestId('decision-no')).toHaveClass(/surface-key/);
	const progress = page.getByTestId('post-card').filter({ hasText: 'Halbzeit erreicht' });
	await expect(progress.locator('[data-slot="ticks"]')).toHaveAttribute('aria-valuenow', '50');
	await expect(progress).toContainText('50 %');
	await card.getByTestId('decision-yes').click();
	await expect(card).toHaveCount(0);
	await expect(page.getByTestId('post-card').filter({ hasText: 'Frage beantwortet' })).toBeVisible(SENT);

	// Tapping a card opens the large detail window (UX step 2: the one window of the task, no second task window).
	await page.getByTestId('post-card').filter({ hasText: 'Halbzeit erreicht' }).getByRole('button').first().click();
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await expect(page).toHaveURL(/\/for-you\?card=task:/);
	await expect(page.getByTestId('card-open-task')).toHaveCount(0);
	await expect(page.getByTestId('card-dialog').getByTestId('card-title')).toBeVisible();
});

test('needs-you question with options also takes an own text answer (320 px, no horizontal overflow)', async () => {
	await page.setViewportSize({ width: 320, height: 700 });
	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Freitextfeed' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Freitextaufgabe' } })).json();
	expect((await page.request.post(`/v1/tasks/${task.id}/questions`, { ...json, data: { prompt: 'Welche Farbe?', options: ['Rot', 'Blau'] } })).status()).toBe(201);
	await page.goto('/for-you');
	const card = await bringUp(page, { hasText: 'Welche Farbe?' });
	await expect(card.getByTestId('decision-option')).toHaveCount(2);
	await card.getByTestId('decision-reply').click();
	await expect(card.getByTestId('decision-send')).toBeDisabled();
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	await card.getByTestId('decision-field').fill('Grün, bitte');
	await card.getByTestId('decision-send').click();
	await expect(card).toHaveCount(0);
	await expect(page.getByTestId('post-card').filter({ hasText: 'Grün, bitte' })).toBeVisible(SENT);
});

test('mobile: Für dich follows the overview in the tab bar', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/for-you');
	const tabs = page.getByRole('navigation', { name: 'Hauptnavigation' });
	await expect.poll(async () => (await barNames(tabs)).slice(4, 6)).toEqual(['Übersicht', 'Für dich']);
	await expect(tabs.getByTestId('tab-forYou')).toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('view-heading')).toHaveText('Für dich');
});

// Card 229A5A87, in the decision stack (8D7100AF): the newest decisions are on top; a blocking question is flagged but
// not moved up.
test('the newest questions and reviews are on top of the stack', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	const call = async (url: string, data: unknown) => {
		const r = await page.request.post(url, { ...json, data });
		expect(r.ok(), `${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
		return r.json();
	};
	const me = (await (await page.request.get('/v1/me')).json()).id;
	const project = await call('/v1/projects', { name: 'Hofladen-Webshop' });
	const card = async (title: string) => (await call('/v1/tasks', { projectID: project.id, title })).id;
	const ask = (taskID: string, prompt: string, blocking = false) =>
		call(`/v1/tasks/${taskID}/questions`, { prompt, options: ['Ja', 'Nein'], harmless: true, blocking, assigneeID: me });
	const shop = await card('Bestellseite');
	for (let i = 1; i <= 10; i++) await ask(shop, `Ältere Frage ${i}: Sorte ${i} ins Sortiment?`);
	await ask(shop, 'Darf die Kasse ohne Kundenkonto bestellen lassen?', true);
	await call(`/v1/tasks/${await card('Startseite')}/review`, { harmless: true, summary: 'Neue Startseite ist fertig zum Ansehen.', reviewerID: me });
	await ask(shop, 'Neueste Frage: Abholung auch samstags?');

	await page.goto('/for-you');
	const top = page.getByTestId('decision-stack').getByTestId('decision-card');
	for (const text of ['Neueste Frage', 'Neue Startseite ist fertig', 'ohne Kundenkonto', 'Ältere Frage 10']) {
		await expect(top.getByTestId('decision-title')).toContainText(text);
		await expect(top.getByText('blockiert die Arbeit')).toHaveCount(text === 'ohne Kundenkonto' ? 1 : 0);
		await top.getByTestId('decision-later').click();
	}
});
