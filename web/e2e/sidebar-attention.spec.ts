import { expect, test, type Browser, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Card 24F7DABC: the sidebar marks projects (and "Für dich") with the number of open questions and reviews that wait
// for the signed-in person; blocking questions get their own red part with an icon and their own words, the rest a quiet part. Answering removes it at
// once; a project of somebody else that is not shared never counts. Needs a fresh backend database. Run on its own:
//   scripts/web-check.sh sidebar-attention
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
let anna: Page;
let ben: Page;
let annaID = '';
let shared = '';
let foreign = '';
let yard = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const task = async (p: Page, projectID: string, title: string) => (await call<{ id: string }>(p, 'post', '/v1/tasks', { projectID, title })).id;
const sidebar = (p: Page) => p.locator('#main-nav'); // navigation on desktop, dialog in the mobile drawer
const projectRow = (p: Page, name: string) => sidebar(p).getByRole('button', { name: new RegExp(`^${name}`) });

/** Phone tab "Für dich": the mark sits beside the icon, it covers at most a corner (acceptance round 1). */
async function expectTabIconFree(p: Page) {
	const overlap = await p.getByTestId('tab-attention').evaluate((m) => {
		const icon = m.parentElement!.querySelector('svg')!.getBoundingClientRect();
		const b = m.getBoundingClientRect();
		const w = Math.max(0, Math.min(icon.right, b.right) - Math.max(icon.left, b.left));
		const h = Math.max(0, Math.min(icon.bottom, b.bottom) - Math.max(icon.top, b.top));
		return (w * h) / (icon.width * icon.height);
	});
	expect(overlap).toBeLessThanOrEqual(0.15);
}

/** Shared row: owner name, mark and open-task count in one line, in this order, nothing cut off or overlapping. */
async function expectSharedRowFits(p: Page, name: string) {
	const box = await projectRow(p, name).evaluate((b) => {
		const r = (s: string) => b.parentElement!.querySelector(s)!.getBoundingClientRect();
		const owner = b.querySelector('[data-testid=shared-marker]')!;
		const nameEl = owner.querySelector('span');
		return {
			row: b.getBoundingClientRect().height,
			owner: r('[data-testid=shared-marker]'),
			mark: r('[data-testid=project-attention]'),
			count: r('[data-testid=project-count]'),
			nav: document.getElementById('main-nav')!.getBoundingClientRect().right,
			ownerCut: nameEl ? nameEl.scrollWidth > nameEl.clientWidth : true
		};
	});
	expect(box.row).toBeLessThanOrEqual(40);
	expect(box.ownerCut, JSON.stringify(box)).toBe(false);
	expect(box.mark.left).toBeGreaterThanOrEqual(box.owner.right);
	expect(box.count.left).toBeGreaterThanOrEqual(box.mark.right);
	expect(box.count.right).toBeLessThanOrEqual(box.nav);
	for (const k of ['owner', 'mark', 'count'] as const) expect(Math.abs(box[k].top + box[k].height / 2 - (box.mark.top + box.mark.height / 2))).toBeLessThanOrEqual(3);
}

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
	await expect(mark).toHaveAttribute('data-count', '3');
	// Acceptance round 1: visibly split, without hover (phone): red 1 blocking, quiet 2 (a question and a review).
	await expect(mark.locator('[data-part=blocking]')).toHaveText('1');
	await expect(mark.locator('[data-part=open]')).toHaveText('2');
	await expect(mark.locator('[data-part=open] [data-icon=mixed]')).toHaveCount(1);
	// Not only colour: an icon and the words for screen readers belong to the project's accessible name.
	await expect(mark.locator('[data-part=blocking] [data-icon=blocking]')).toHaveCount(1);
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
	await expect(quiet.locator('[data-part=blocking]')).toHaveCount(0);
	await expect(quiet.locator('[data-part=open]')).toHaveText('1');
	// Only a review waits there: the review icon (clipboard, as on the review cards), not a question mark.
	await expect(quiet.locator('[data-icon=review]')).toHaveCount(1);
	// Gartenhaus 3 + Website 1; the foreign project's blocking question is not counted (4, not 5).
	const forYou = sidebar(anna).getByTestId('nav-mark-forYou');
	await expect(forYou).toHaveAttribute('data-count', '4');
	await expect(forYou.locator('[data-part=blocking]')).toHaveText('1');
	await expect(forYou.locator('[data-part=open]')).toHaveText('3');
	// "Für dich" counts more than questions and reviews, so it looks different: filled, no question or review icon.
	await expect(forYou.locator('[data-part=open]')).toHaveAttribute('data-kind', 'total');
	await expect(forYou.locator('[data-part=open] [data-icon]')).toHaveCount(0);
	await expect(mark.locator('[data-part=open]')).toHaveAttribute('data-kind', 'project');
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
		await expectTabIconFree(anna);
		// Also on the tab: blocking has its own shape, not only red.
		await expect(anna.getByTestId('tab-attention').locator('[data-part=blocking] [data-icon=blocking]')).toHaveCount(1);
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
	await expect(mark.locator('[data-part=open]')).toHaveText('2');
	await expect(mark.locator('[data-part=blocking]')).toHaveCount(0);
	await expect(mark.locator('[data-icon=mixed]')).toHaveCount(1);
	await expect(projectRow(anna, 'Gartenhaus')).toHaveAccessibleName(/Fragen und Reviews für dich: 2 offen$/);
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'false');
	const dir = process.env.E2E_SHOT_DIR;
	if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-light-seitenleiste-nach-antwort.png` });

	await anna.getByTestId('needs-card').filter({ hasText: 'Farbe der Tür?' }).getByRole('button', { name: 'Grün', exact: true }).click();
	await anna.getByTestId('needs-card').filter({ hasText: 'Fundament' }).getByRole('button', { name: 'Annehmen' }).click();
	await expect(mark).toHaveCount(0, { timeout: 4000 });
	// Only the Website review is left.
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-count', '1');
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
	await expect(parent.getByTestId('project-attention').locator('[data-part=blocking]')).toHaveText('1');
});

// Acceptance round 1, finding 2: the usual case for a family member, a project somebody else shares with me.
test('a project somebody else shares with me: owner, mark and task count fit in one line', async () => {
	test.setTimeout(120_000);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	expect(benID).not.toBe(annaID);
	yard = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Hof' })).id;
	await call(ben, 'put', `/v1/projects/${yard}/grants`, { principalType: 'person', principalID: annaID, role: 'edit' });
	await call(ben, 'post', `/v1/tasks/${await task(ben, yard, 'Pflaster')}/questions`, { prompt: 'Pflaster grau oder rot?', options: ['Grau', 'Rot'], blocking: true, assigneeID: annaID });
	await call(ben, 'post', `/v1/tasks/${await task(ben, yard, 'Zaun')}/review`, { summary: 'Zaun steht.', reviewerID: annaID });
	await anna.goto('/for-you');
	const row = projectRow(anna, 'Hof');
	const mark = row.getByTestId('project-attention');
	await expect(mark.locator('[data-part=blocking]')).toHaveText('1', { timeout: 8000 });
	await expect(mark.locator('[data-part=open]')).toHaveText('1');
	await expect(mark.locator('[data-icon=review]')).toHaveCount(1);
	await expect(row.getByTestId('shared-marker')).toContainText('Ben Bauer');
	await expect(row).toHaveAccessibleName(/^Hof .*Fragen und Reviews für dich: 2 offen, davon 1 blockierend/);
	await expectSharedRowFits(anna, 'Hof');
	const dir = process.env.E2E_SHOT_DIR;
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		await anna.setViewportSize({ width: 1280, height: 1000 });
		await anna.goto('/for-you');
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
		await expectSharedRowFits(anna, 'Hof');
		if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-geteilt.png` });
		await anna.setViewportSize({ width: 390, height: 844 });
		await anna.goto('/for-you');
		await anna.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Menü' }).click();
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
		await projectRow(anna, 'Hof').scrollIntoViewIfNeeded();
		await expectSharedRowFits(anna, 'Hof');
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-geteilt.png` });
		await anna.keyboard.press('Escape');
	}
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
});

// Acceptance round 1, nit 6: when reloading fails the marks are not silently left as they were.
test('a failed reload shows a quiet hint with "Neu laden" instead of a silently stale mark', async () => {
	await anna.goto('/for-you');
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
	await expect(sidebar(anna).getByTestId('attention-stale')).toHaveCount(0);
	await anna.route('**/v1/command-center**', (r) => r.fulfill({ status: 503, body: '{}' }));
	// A change elsewhere makes the page reload its numbers, which now fails.
	await task(ben, yard, 'Tor');
	const hint = sidebar(anna).getByTestId('attention-stale');
	await expect(hint).toContainText('Hinweise nicht aktuell', { timeout: 15000 });
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'true');
	const dir = process.env.E2E_SHOT_DIR;
	if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-light-nicht-aktuell.png` });
	await anna.unroute('**/v1/command-center**');
	await hint.getByRole('button', { name: 'Neu laden' }).click();
	await expect(hint).toHaveCount(0);
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'false');
});
