import { expect, test, type Browser, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Card 24F7DABC: the sidebar marks projects (and "Für dich") with the number of open questions and reviews that wait
// for the signed-in person; blocking questions get a strong mark with an icon and their own words. Answering removes it at
// once; a project of somebody else that is not shared never counts. Needs a fresh backend database. Run on its own:
//   scripts/web-check.sh sidebar-attention
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
let anna: Page;
let ben: Page;
let annaID = '';
let shared = '';
let foreign = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const task = async (p: Page, projectID: string, title: string) => (await call<{ id: string }>(p, 'post', '/v1/tasks', { projectID, title })).id;
const sidebar = (p: Page) => p.locator('#main-nav'); // navigation on desktop, dialog in the mobile drawer
const projectRow = (p: Page, name: string) => sidebar(p).getByRole('button', { name: new RegExp(`^${name}`) });

async function account(browser: Browser, name: string, token: string): Promise<Page> {
	const page = await signedInPage(browser, name, token);
	await page.setViewportSize({ width: 1280, height: 860 });
	return page;
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	anna = await signedInPage(browser, 'Anna Planerin');
	await anna.setViewportSize({ width: 1280, height: 860 });
	annaID = (await call<{ id: string }>(anna, 'get', '/v1/me')).id;
	const invite = (await call<{ token: string }>(anna, 'post', '/v1/invitations')).token;
	ben = await account(browser, 'Ben Bauer', invite);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;

	shared = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Gartenhaus' })).id;
	await call(anna, 'put', `/v1/projects/${shared}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	await call(anna, 'post', '/v1/projects', { name: 'Ruhig' });
	// A project with nothing blocking: only the quiet mark.
	const website = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Website' })).id;
	await call(anna, 'put', `/v1/projects/${website}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	// Ben asks Anna: one blocking question for her, one quiet question for anybody, one review for her.
	const roof = await task(ben, shared, 'Dach planen');
	await call(ben, 'post', `/v1/tasks/${roof}/questions`, { prompt: 'Ziegel oder Blech?', options: ['Ziegel', 'Blech'], blocking: true, assigneeID: annaID });
	await call(ben, 'post', `/v1/tasks/${roof}/questions`, { prompt: 'Farbe der Tür?', options: ['Grün', 'Blau'], blocking: false });
	await call(ben, 'post', `/v1/tasks/${await task(ben, shared, 'Fundament')}/review`, { summary: 'Fundament fertig.', reviewerID: annaID });
	// Ben's own project, not shared with Anna: its blocking question never shows up for her.
	await call(ben, 'post', `/v1/tasks/${await task(ben, website, 'Startseite')}/review`, { summary: 'Startseite fertig.', reviewerID: annaID });
	foreign = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Bens Werkstatt' })).id;
	await call(ben, 'post', `/v1/tasks/${await task(ben, foreign, 'Werkbank')}/questions`, { prompt: 'Holz?', options: ['Ja', 'Nein'], blocking: true });
});
test.afterAll(async () => {
	for (const p of [anna, ben]) await p?.context().close();
});

test('open questions and reviews mark the project and "Für dich", blocking ones strongly', async () => {
	await anna.goto('/for-you');
	const row = projectRow(anna, 'Gartenhaus');
	const mark = row.getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-blocking', 'true');
	await expect(mark).toContainText('3');
	// Not only colour: an icon and the words for screen readers belong to the project's accessible name.
	await expect(mark.locator('[data-icon=blocking]')).toHaveCount(1);
	// The count includes the quiet ones; the words say so (Brain review: a red 3 must not read as "3 blocking").
	await expect(row).toHaveAccessibleName(/Fragen und Reviews für dich: 3 offen, davon 1 blockierend/);
	await expect(mark).toHaveAttribute('title', 'Fragen und Reviews für dich: 3 offen, davon 1 blockierend');
	// Room between the mark and the grey open-task count next to it.
	const gap = await row.evaluate((b) => {
		const m = b.querySelector('[data-testid=project-attention]')!.getBoundingClientRect();
		const c = b.parentElement!.querySelector('[data-testid=project-count]')!.getBoundingClientRect();
		return c.left - m.right;
	});
	expect(gap).toBeGreaterThanOrEqual(6);
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'true');
	const quiet = projectRow(anna, 'Website').getByTestId('project-attention');
	await expect(quiet).toHaveAttribute('data-blocking', 'false');
	await expect(quiet).toContainText('1');
	await expect(quiet.locator('[data-icon=open]')).toHaveCount(1);
	// Gartenhaus 3 + Website 1; the foreign project's blocking question is not counted (4, not 5).
	await expect(sidebar(anna).getByTestId('nav-count-forYou')).toHaveText('4');
	// "Für dich" also counts plans, confirmations and access requests, so its words are not "Fragen und Reviews".
	await expect(sidebar(anna).getByRole('button', { name: 'Für dich 4 warten auf dich, davon 1 blockierend' })).toBeVisible();
	// One mark for questions and reviews: "Für dich". "Überblick" shows no second copy of the same number.
	await expect(sidebar(anna).getByTestId('nav-count-overview')).toHaveCount(0);
	await expect(sidebar(anna).getByTestId('nav-mark-overview')).toHaveCount(0);
	await expect(projectRow(anna, 'Ruhig').getByTestId('project-attention')).toHaveCount(0);
	await expect(sidebar(anna).getByText('Bens Werkstatt')).toHaveCount(0);
	// Ben's own project shows his blocking question to him.
	await ben.goto('/for-you');
	await expect(projectRow(ben, 'Bens Werkstatt').getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true');
});

// Pictures for the review (E2E_SHOT_DIR set): 1280 and 390 px, light and dark, in the state of the first test.
test('pictures of the marks (only with E2E_SHOT_DIR)', async () => {
	const dir = process.env.E2E_SHOT_DIR;
	test.skip(!dir, 'no picture folder');
	test.setTimeout(120_000);
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		await anna.setViewportSize({ width: 1280, height: 800 });
		await anna.goto('/for-you');
		await expect(projectRow(anna, 'Gartenhaus').getByTestId('project-attention')).toBeVisible();
		await anna.getByText('Ziegel oder Blech?').first().waitFor();
		await anna.screenshot({ path: `${dir}/1280-${scheme}.png` });
		await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-seitenleiste.png` });
		await anna.setViewportSize({ width: 390, height: 844 });
		await anna.goto('/for-you');
		await expect(anna.getByTestId('tab-attention')).toBeVisible();
		await anna.getByText('Ziegel oder Blech?').first().waitFor();
		expect(await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		await anna.screenshot({ path: `${dir}/390-${scheme}-reiter.png` });
		await anna.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Menü' }).click();
		await expect(projectRow(anna, 'Gartenhaus').getByTestId('project-attention')).toBeVisible();
		await projectRow(anna, 'Gartenhaus').scrollIntoViewIfNeeded();
		await anna.screenshot({ path: `${dir}/390-${scheme}-seitenleiste.png` });
		await anna.keyboard.press('Escape');
	}
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
	await anna.goto('/for-you');
});

test('answering the blocking question turns the mark quiet at once, deciding the rest removes it', async () => {
	await anna.goto('/for-you');
	await anna.getByTestId('for-you-all').click();
	const answered = anna.getByTestId('needs-card').filter({ hasText: 'Ziegel oder Blech?' });
	await answered.getByRole('button', { name: 'Ziegel', exact: true }).click();
	const mark = projectRow(anna, 'Gartenhaus').getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-blocking', 'false', { timeout: 4000 });
	await expect(mark).toContainText('2');
	await expect(mark.locator('[data-icon=blocking]')).toHaveCount(0);
	await expect(mark.locator('[data-icon=open]')).toHaveCount(1);
	await expect(projectRow(anna, 'Gartenhaus')).toHaveAccessibleName(/Fragen und Reviews für dich: 2 offen$/);
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'false');
	const dir = process.env.E2E_SHOT_DIR;
	if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-light-seitenleiste-nach-antwort.png` });

	await anna.getByTestId('needs-card').filter({ hasText: 'Farbe der Tür?' }).getByRole('button', { name: 'Grün', exact: true }).click();
	await anna.getByTestId('needs-card').filter({ hasText: 'Fundament' }).getByRole('button', { name: 'Annehmen' }).click();
	await expect(mark).toHaveCount(0, { timeout: 4000 });
	// Only the Website review is left.
	await expect(sidebar(anna).getByTestId('nav-count-forYou')).toHaveText('1');
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'false');
});

test('a collapsed parent shows what waits in its sub-projects', async () => {
	const sub = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Beet', parentID: shared })).id;
	await call(ben, 'post', `/v1/tasks/${await task(ben, sub, 'Saat')}/questions`, { prompt: 'Wann säen?', options: ['März', 'April'], blocking: true });
	const parent = projectRow(anna, 'Gartenhaus');
	await expect(projectRow(anna, 'Beet').getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true', { timeout: 8000 });
	await expect(parent.getByTestId('project-attention')).toHaveCount(0);
	await sidebar(anna).getByRole('button', { name: 'Zuklappen', exact: true }).click();
	await expect(parent.getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true');
	await expect(parent.getByTestId('project-attention')).toContainText('1');
});
