import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 17D0D217: the search field of the sidebar searches in place; the filter key inside it opens the search page.
// Needs a fresh backend database:  scripts/web-check.sh sidebar-search
test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.use({ serviceWorkers: 'block' });

const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Mara Sommer');
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const projects: Record<string, string> = {};
	for (const name of ['Garten', 'Webseite', 'Newsletter']) projects[name] = (await post('/v1/projects', { name })).id;
	const tasks = [
		['Garten', 'Gartenschlauch reparieren'],
		['Garten', 'Hochbeet im Garten planen'],
		['Webseite', 'Startseite am Handy prüfen'],
		['Webseite', 'Impressum der Webseite ergänzen'],
		['Newsletter', 'Vorlage für den Newsletter aufräumen'],
		...Array.from({ length: 9 }, (_, i) => ['Webseite', `Bild ${i + 1} zuschneiden`])
	];
	for (const [project, title] of tasks) await post('/v1/tasks', { projectID: projects[project!], title });
});
test.afterAll(async () => {
	await page?.context().close();
});

const field = () => page.locator('#main-nav').getByRole('combobox', { name: 'Suchen' });
const list = () => page.getByRole('listbox', { name: 'Treffer' });
const options = () => list().getByRole('option');
const open = async (path = '/for-you') => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(path);
	await expect(field()).toBeVisible();
};

test('typing shows projects first, then tasks, without leaving the page', async () => {
	await open();
	await field().fill('g');
	await expect(list()).toHaveCount(0);
	await field().fill('gart');
	await expect(list()).toBeVisible();
	await expect(page).toHaveURL(/\/for-you$/);
	await expect(options().first()).toContainText('Garten');
	// As approved: under the heading "Projekte" only the number; a task names project and state in running text.
	await expect(options().first()).toContainText('2 offene Aufgaben');
	await expect(options().first()).not.toContainText('Projekt,');
	await expect(options().nth(1)).toContainText('Garten, offen');
	await expect(options()).toHaveCount(3);
	await expect(options().first().locator('mark')).toHaveText('Gart');
	await expect(field()).toHaveAttribute('aria-expanded', 'true');
	await expect(page.getByTestId('sidebar-search-status')).toHaveText('3 Treffer');
});

test('arrow keys choose, Enter opens, Esc closes, the cross clears', async () => {
	await open();
	await field().fill('gart');
	await expect(options().first()).toHaveAttribute('aria-selected', 'true');
	await field().press('ArrowDown');
	await expect(options().nth(1)).toHaveAttribute('aria-selected', 'true');
	await field().press('Escape');
	await expect(list()).toHaveCount(0);
	await expect(field()).toHaveValue('gart');
	await page.getByRole('button', { name: 'Eingabe löschen' }).click();
	await expect(field()).toHaveValue('');
	await expect(field()).toBeFocused();
	await field().fill('gart');
	await expect(options().first()).toContainText('Garten');
	await field().press('Enter');
	await expect(page).toHaveURL(/\/project\//);
	await expect(field()).toHaveValue('');
	// A task opens as a card over the page.
	await field().fill('schlauch');
	await options().filter({ hasText: 'Gartenschlauch' }).click();
	await expect(page).toHaveURL(/card=task/);
});

test('more than eight hits, no hit and a failed search each say so', async () => {
	await open();
	await field().fill('zuschneiden');
	await expect(options()).toHaveCount(8);
	await expect(page.getByTestId('sidebar-search-more')).toBeVisible();
	await field().fill('qqqq');
	await expect(page.getByTestId('sidebar-search-empty')).toContainText('qqqq');
	// The same function for route and unroute: another one would leave the block in place for the next test.
	const searching = (url: URL) => url.pathname === '/v1/search';
	await page.route(searching, (route) => route.abort());
	await field().fill('garten');
	await expect(page.getByTestId('sidebar-search-failed')).toBeVisible();
	await page.unroute(searching);
});

test('⌘K jumps into the field, also from a collapsed sidebar; the filter key takes the word along', async () => {
	await open();
	await page.locator('body').press('ControlOrMeta+k');
	await expect(field()).toBeFocused();
	await expect(page).toHaveURL(/\/for-you$/);
	await page.getByRole('button', { name: 'Seitenleiste ein- oder ausblenden' }).click();
	await expect(field()).toHaveCount(0);
	await page.locator('body').press('ControlOrMeta+k');
	await expect(field()).toBeFocused();
	await field().fill('Impressum');
	await page.getByRole('button', { name: 'Erweiterte Suche' }).click();
	await expect(page).toHaveURL(/\/search$/);
	await expect(page.locator('main').getByRole('textbox').first()).toHaveValue('Impressum');
	await expect(page.locator('main')).toContainText('Impressum der Webseite ergänzen');
});

test('pictures, light and dark', async () => {
	const dir = process.env.E2E_PICTURES;
	test.skip(!dir, 'E2E_PICTURES not set');
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		await open();
		await field().fill('gart');
		await expect(options()).toHaveCount(3);
		await page.screenshot({ path: `${dir}/search-${colorScheme}.png`, animations: 'disabled' });
		await field().fill('zuschneiden');
		await expect(options()).toHaveCount(8);
		await page.screenshot({ path: `${dir}/search-more-${colorScheme}.png`, animations: 'disabled' });
		await field().fill('qqqq');
		await expect(page.getByTestId('sidebar-search-empty')).toBeVisible();
		await page.screenshot({ path: `${dir}/search-empty-${colorScheme}.png`, animations: 'disabled' });
		const searching = (url: URL) => url.pathname === '/v1/search';
		await page.route(searching, (route) => route.abort());
		await field().fill('garten');
		await expect(page.getByTestId('sidebar-search-failed')).toBeVisible();
		await page.screenshot({ path: `${dir}/search-failed-${colorScheme}.png`, animations: 'disabled' });
		await page.unroute(searching);
		// Never answered: the placeholder stays.
		await page.route(searching, () => {});
		await open();
		await field().fill('gart');
		await expect(page.getByTestId('sidebar-search-loading').locator('[data-placeholder]').first()).toBeVisible();
		await page.screenshot({ path: `${dir}/search-loading-${colorScheme}.png`, animations: 'disabled' });
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.setViewportSize({ width: 820, height: 1180 });
		await page.goto('/for-you');
		await expect(field()).toBeVisible();
		await field().fill('gart');
		await expect(options()).toHaveCount(3);
		await page.screenshot({ path: `${dir}/search-tablet-${colorScheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: null });
});
