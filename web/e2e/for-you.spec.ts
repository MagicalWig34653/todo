import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { barNames } from './support/areas';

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

test('empty state, then needs-you card with options and a progress post; answering removes the card', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	await expect(page).toHaveURL(/\/for-you$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Für dich');
	await expect(page.getByText('Alles ruhig')).toBeVisible();

	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Feedprojekt' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Feedaufgabe' } })).json();
	expect((await page.request.post(`/v1/tasks/${task.id}/progress-notes`, { ...json, data: { note: 'Halbzeit erreicht', percent: 50 } })).status()).toBe(201);
	expect((await page.request.post(`/v1/tasks/${task.id}/questions`, { ...json, data: { prompt: 'Mobil zuerst?', options: ['Ja', 'Nein'], blocking: true } })).status()).toBe(201);

	await page.goto('/for-you');
	const card = page.getByTestId('needs-card').filter({ hasText: 'Mobil zuerst?' });
	await expect(card).toBeVisible();
	await expect(page.getByTestId('post-card').filter({ hasText: 'Halbzeit erreicht' })).toBeVisible();
	// Device look (card 5ED46CE1): catalog module, the first answer is the dark main key, progress as ticks with its number.
	await expect(card).toHaveAttribute('data-slot', 'card');
	await expect(card.getByRole('button', { name: 'Ja', exact: true })).not.toHaveClass(/surface-key/);
	await expect(card.getByRole('button', { name: 'Nein', exact: true })).toHaveClass(/surface-key/);
	const progress = page.getByTestId('post-card').filter({ hasText: 'Halbzeit erreicht' });
	await expect(progress.locator('[data-slot="ticks"]')).toHaveAttribute('aria-valuenow', '50');
	await expect(progress).toContainText('50 %');
	await card.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(card).toHaveCount(0);
	await expect(page.getByTestId('post-card').filter({ hasText: 'Frage beantwortet' })).toBeVisible();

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
	const card = page.getByTestId('needs-card').filter({ hasText: 'Welche Farbe?' });
	await expect(card).toBeVisible();
	await expect(card.getByTestId('question-option')).toHaveCount(2);
	await expect(card.getByTestId('question-send')).toBeDisabled();
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	await card.getByTestId('question-answer').fill('Grün, bitte');
	await card.getByTestId('question-send').click();
	await expect(card).toHaveCount(0);
	await expect(page.getByTestId('post-card').filter({ hasText: 'Grün, bitte' })).toBeVisible();
});

test('mobile: Für dich follows the overview in the tab bar', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/for-you');
	const tabs = page.getByRole('navigation', { name: 'Hauptnavigation' });
	await expect.poll(async () => (await barNames(tabs)).slice(4, 6)).toEqual(['Übersicht', 'Für dich']);
	await expect(tabs.getByTestId('tab-forYou')).toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('view-heading')).toHaveText('Für dich');
});

// Card 229A5A87: more open decisions than the feed shows. The newest ones are on top in "Ganzes Team" and "Nur an mich", the oldest
// are cut; a blocking question is flagged but not moved up. Pictures of both segments go to SHOTS_DIR if set.
test('the newest questions and reviews are on top, also beyond the cap', async () => {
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
		call(`/v1/tasks/${taskID}/questions`, { prompt, options: ['Ja', 'Nein'], blocking, assigneeID: me });
	const shop = await card('Bestellseite');
	for (let i = 1; i <= 10; i++) await ask(shop, `Ältere Frage ${i}: Sorte ${i} ins Sortiment?`);
	await ask(shop, 'Darf die Kasse ohne Kundenkonto bestellen lassen?', true);
	// The API gives times to the second and "Nur an mich" merges two lists by them: keep the three newest a second apart.
	await page.waitForTimeout(1100);
	await call(`/v1/tasks/${await card('Startseite')}/review`, { summary: 'Neue Startseite ist fertig zum Ansehen.', reviewerID: me });
	await page.waitForTimeout(1100);
	await ask(shop, 'Neueste Frage: Abholung auch samstags?');

	const newest = ['Neueste Frage', 'Neue Startseite ist fertig', 'ohne Kundenkonto', 'Ältere Frage 10'];
	await page.goto('/for-you');
	const segment = (name: 'Nur an mich' | 'Ganzes Team') => page.getByTestId('needs-you').getByRole('button', { name, exact: true });
	await segment('Ganzes Team').click();
	const all = page.getByTestId('needs-card');
	await expect(all).toHaveCount(10);
	await shoot('alle');
	for (const [i, text] of newest.entries()) await expect(all.nth(i)).toContainText(text);
	await expect(all.filter({ hasText: 'Ältere Frage 1:' })).toHaveCount(0);
	await expect(all.nth(2).getByTestId('need-blocking')).toHaveText('blockiert die Arbeit');
	await expect(all.nth(0).getByTestId('need-blocking')).toHaveCount(0);

	await segment('Nur an mich').click();
	const mine = page.getByTestId('for-me-card');
	await expect(mine.first()).toBeVisible();
	await shoot('meine');
	for (const [i, text] of newest.entries()) await expect(mine.nth(i)).toContainText(text);
});

async function shoot(name: string) {
	const dir = process.env.SHOTS_DIR;
	if (!dir) return;
	for (const [size, viewport] of [['desktop', { width: 1280, height: 1300 }], ['phone', { width: 390, height: 1300 }]] as const) {
		await page.setViewportSize(viewport);
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.waitForTimeout(1500);
			await page.screenshot({ path: `${dir}/${name}-${size}-${scheme}.png`, animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: null });
	await page.setViewportSize({ width: 1280, height: 900 });
}
