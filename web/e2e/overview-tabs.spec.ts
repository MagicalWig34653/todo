import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 7A066404: the old underline tabs of the project overview, the Kanban/list switch, the card tabs and the task
// segments are the same slider as the view switch at the top of a project, and every number is on the page once.
// Invented data, real backend with a fresh database. Pictures (light and dark, desktop and 390 px) go to E2E_SHOTS, in CI to E2E_PICTURES.
const SHOTS = process.env.E2E_SHOTS ?? (process.env.E2E_PICTURES && join(process.env.E2E_PICTURES, 'overview-tabs'));
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';
let cardID = '';

async function call<T>(method: 'post' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
const create = (title: string) => call<{ id: string }>('post', '/v1/tasks', { projectID, title }).then((x) => x.id);

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Mara Muster');
	await page.setViewportSize({ width: 1280, height: 860 });
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Hofladen Website' })).id;
	const prefs = await call<{ revision: number }>('get', `/v1/me/project-prefs/${projectID}`);
	await call('patch', `/v1/me/project-prefs/${projectID}`, { revision: prefs.revision, mode: 'management' });
	for (const [title, prompt] of [['Startseite neu gestalten', 'Soll das Foto vom Hof oben stehen?'], ['Öffnungszeiten pflegen', 'Zeigen wir auch die Feiertage?']] as const) {
		cardID = await create(title);
		await call('post', `/v1/tasks/${cardID}/questions`, { prompt });
	}
	for (const title of ['Kontaktformular prüfen', 'Preisliste als Bild ersetzen', 'Anfahrt beschreiben']) {
		await call('post', `/v1/tasks/${await create(title)}/review`, { summary: 'Bitte einmal ansehen' });
	}
	const today = new Date().toISOString().slice(0, 10);
	await call('post', '/v1/tasks', { projectID, title: 'Eierpreise aktualisieren', dueOn: today });
});
test.afterAll(async () => {
	await page?.context().close();
});

const overview = `/overview`;
const openOverview = async () => {
	await page.goto(`/project/${projectID}${overview}`);
	await expect(page.getByTestId('cc-count-reviews')).toHaveText('3');
};

async function shot(name: string, show?: string) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 860], [820, 1000], [390, 844]] as const) {
			await page.setViewportSize({ width: w, height: h });
			await page.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(page);
			// On the phone the changed control can be below the first screen.
			if (show) await page.getByTestId(show).evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await page.screenshot({ path: join(SHOTS!, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 860 });
}

test('pictures of the changed places', async () => {
	test.skip(!SHOTS, 'only with E2E_SHOTS');
	await openOverview();
	await shot('overview');
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-row')).toHaveCount(3);
	await shot('reviews', 'review-toolbar');
	await openOverview();
	await page.getByTestId('cc-brief-toggle').click();
	await expect(page.getByTestId('brief-panel')).toBeVisible();
	await shot('briefing', 'cc-brief-toggle');
	await page.goto(`/project/${projectID}${overview}?card=task:${cardID}`);
	await expect(page.getByTestId('card-tabs')).toBeVisible();
	await shot('card', 'card-tabs');
	await page.goto('/tasks');
	await expect(page.getByTestId('tasks-segment-today')).toBeVisible();
	await shot('tasks');
});

const slider = '[data-slot="segmented"]';

test('the overview uses the slider and shows every number once', async () => {
	await openOverview();
	const tabs = page.getByRole('tablist', { name: 'Bereiche des Überblicks' });
	await expect(tabs).toHaveAttribute('data-slot', 'segmented');
	await expect(tabs.getByRole('tab')).toHaveCount(4);
	await expect(page.locator(slider).getByTestId('cc-brief-toggle')).toHaveAttribute('aria-pressed', 'false');
	await expect(page.getByTestId('cc-count-questions')).toHaveText('2');
	// The numbers are in the tabs only: neither the number line below nor the project head repeats them.
	await expect(page.getByTestId('cc-summary')).not.toContainText(/Offene Fragen|Reviews/);
	await expect(page.getByTestId('project-page-head')).not.toContainText(/an dich|wartet auf dich|warten auf dich/);
});

test('the overview tabs keep keyboard, panel and spoken names; the briefing still opens and closes', async () => {
	await openOverview();
	const tab = (name: string) => page.getByTestId(`cc-section-${name}`);
	await expect(tab('board')).toHaveAttribute('aria-selected', 'true');
	await expect(tab('board')).toHaveAttribute('tabindex', '0');
	await expect(tab('questions')).toHaveAttribute('tabindex', '-1');
	await expect(tab('questions')).toHaveAccessibleName('Offene Fragen 2');
	await tab('board').focus();
	await page.keyboard.press('ArrowRight');
	await expect(tab('questions')).toBeFocused();
	await expect(tab('questions')).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'cc-tab-questions');
	await page.keyboard.press('End');
	await expect(tab('updates')).toBeFocused();
	await page.keyboard.press('Home');
	await expect(tab('board')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(tab('updates')).toBeFocused();
	const brief = page.getByTestId('cc-brief-toggle');
	await brief.click();
	await expect(brief).toHaveAttribute('aria-pressed', 'true');
	await brief.press('Enter');
	await expect(brief).toHaveAttribute('aria-pressed', 'false');
});

test('on a 390 px phone the briefing key stands in the row of the refresh key', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await openOverview();
	const middle = async (testid: string) => { const b = (await page.getByTestId(testid).boundingBox())!; return b.y + b.height / 2; };
	await expect.poll(async () => Math.abs((await middle('cc-brief-toggle')) - (await middle('cc-refresh')))).toBeLessThanOrEqual(2);
	await page.setViewportSize({ width: 1280, height: 860 });
});

test('the overview has no second view switch, whatever an earlier visit stored; the head switch works as before', async () => {
	// A list view chosen before the switch was removed must not leave anybody stuck in it.
	await page.evaluate(() => localStorage.setItem('todo.commandCenterView', '"list"'));
	await openOverview();
	await expect(page.getByTestId('cc-board')).toBeVisible();
	await expect(page.getByTestId('command-center').getByRole('button', { name: /^(Kanban|Liste)$/ })).toHaveCount(0);
	await expect(page.getByTestId('cc-filters')).toHaveCount(0);
	const head = page.getByTestId('project-page-head');
	for (const [name, path] of [['Board', 'board'], ['Liste', 'list']] as const) {
		await head.getByRole('button', { name, exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`/project/${projectID}/${path}$`));
		await expect(page.getByTestId('project-content').getByText('Eierpreise aktualisieren')).toBeVisible();
		if (SHOTS) await page.screenshot({ path: join(SHOTS, `head-switch-${path}.png`), animations: 'disabled' });
	}
});

test('every number stands once on the reviews tab', async () => {
	await openOverview();
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-filter-all')).toHaveText('Alle');
});

test('the view switch of the project goes back side by side when the window widens', async () => {
	await openOverview();
	const stacked = page.getByTestId('project-page-head').locator(`${slider}[data-stacked]`);
	await page.setViewportSize({ width: 390, height: 844 });
	await waitForStableVisuals(page);
	await page.setViewportSize({ width: 1280, height: 860 });
	await expect(stacked).toHaveCount(0);
});

test('card tabs and task segments are the same slider', async () => {
	await page.goto(`/project/${projectID}${overview}?card=task:${cardID}`);
	await expect(page.getByTestId('card-tabs').locator(`${slider}[role="tablist"]`)).toBeVisible();
	await page.getByTestId('card-tab-overview').focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByTestId('card-tab-history')).toBeFocused();
	await expect(page.getByTestId('card-tab-history')).toHaveAttribute('aria-selected', 'true');
	await page.goto('/tasks');
	await expect(page.getByTestId('tasks-segments')).toHaveAttribute('data-slot', 'segmented');
	await page.getByTestId('tasks-segment-today').focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByTestId('tasks-segment-upcoming')).toBeFocused();
	await expect(page.getByTestId('tasks-segment-upcoming')).toHaveAttribute('aria-selected', 'true');
});

test('on the phone every label of the sliders is whole and the page does not scroll sideways', async () => {
	for (const width of [390, 320]) {
		await page.setViewportSize({ width, height: 844 });
		for (const url of [`/project/${projectID}${overview}`, '/tasks']) {
			await page.goto(url);
			await expect(page.locator(slider).getByRole('tab').first()).toBeVisible();
			await waitForStableVisuals(page);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${url} ${width}`).toBeLessThanOrEqual(0);
			const cut = await page.locator(`${slider} [role="tab"]`).evaluateAll((keys) => keys.filter((k) => k.scrollWidth > k.clientWidth).map((k) => k.textContent));
			expect(cut, `${url} ${width}`).toEqual([]);
			// 200 % text: the keys stack instead of cutting their labels.
			await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			await expect.poll(() => page.locator(`${slider} [role="tab"]`).evaluateAll((keys) => keys.filter((k) => k.scrollWidth > k.clientWidth + 1).map((k) => k.textContent)), { message: `${url} ${width} large text` }).toEqual([]);
			await page.evaluate(() => (document.documentElement.style.fontSize = ''));
		}
	}
});
