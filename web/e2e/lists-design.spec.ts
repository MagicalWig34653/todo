import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card EFFE3B3A: task lists, project overview, search and inbox in the v2 design (catalog blocks only).
// Needs a fresh backend database. SHOTS=<dir> also writes the pictures of the four pages (light and dark, desktop and phone).
test.describe.configure({ mode: 'serial', timeout: 180_000 });
let page: Page;
let projectID = '';
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(path: string, data: unknown): Promise<T> {
	const response = await page.request.post(path, { ...json, data });
	expect(response.ok(), `${path} ${response.status()}`).toBe(true);
	return response.json();
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(180_000);
	page = await signedInPage(browser, 'Jonas Berger');
	const today = new Date();
	today.setHours(17, 0, 0, 0);
	const projects: Record<string, string[]> = {
		'Hofladen-Webshop': ['Warenkorb bauen', 'Versandkosten festlegen', 'Testbestellungen', 'Produktbilder'],
		'Vereinsfest': ['Bühne bestellen', 'Flyer ansehen'],
		'Herbstmarkt': ['Standplan zeichnen']
	};
	for (const [name, titles] of Object.entries(projects)) {
		const project = await post<{ id: string }>('/v1/projects', { name });
		projectID ||= project.id;
		for (const [i, title] of titles.entries()) {
			const task = await post<{ id: string; version: number }>('/v1/tasks', { projectID: project.id, title });
			if (i === 0) {
				const planned = await page.request.put(`/v1/planning/tasks/${task.id}`, { ...json, data: { priority: 2, dueAt: today.toISOString(), plannedAt: null, recurrence: null, reminders: [] } });
				expect(planned.ok(), `planning ${planned.status()}`).toBe(true);
			}
			if (i === 1) {
				const done = await page.request.patch(`/v1/tasks/${task.id}`, { ...json, data: { status: 'done', version: task.version } });
				expect(done.ok(), `done ${done.status()}`).toBe(true);
			}
		}
	}
	await post('/v1/labels', { name: 'dringend' });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('without a recently opened project the desktop page lists the projects, and focus is visible', async () => {
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.goto('/projects');
	const row = page.getByRole('region', { name: 'Deine Projekte' }).getByRole('button', { name: /Vereinsfest/ });
	await expect(row).toBeVisible();
	await page.getByTestId('view-heading').click();
	for (let i = 0; i < 40 && !(await row.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
	await expect(row).toBeFocused();
	await expect(row).toHaveCSS('outline-style', 'solid');
	if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/focus-desktop-light.png` });
});

test('project overview shows how far each recent project is', async () => {
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.goto(`/project/${projectID}`);
	await expect(page.getByTestId('task-heading')).toHaveText('Hofladen-Webshop');
	await page.goto('/projects');
	const row = page.getByTestId('projects-recent').getByRole('button', { name: /Hofladen-Webshop/ });
	await expect(row).toContainText('1 von 4 erledigt');
	await expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
	await row.click();
	await expect(page).toHaveURL(new RegExp(`/project/${projectID}`));
});

test('the display switch and the segments of "Aufgaben" keep working', async () => {
	await page.goto('/tasks');
	const tabs = page.getByRole('tablist', { name: 'Aufgaben' });
	await tabs.getByRole('tab', { name: /^Heute/ }).press('ArrowRight');
	await expect(page).toHaveURL(/\/tasks\/upcoming$/);
	await expect(tabs.getByRole('tab', { name: 'Anstehend' })).toBeFocused();
	const display = page.getByRole('group', { name: 'Darstellung' });
	await display.getByRole('button', { name: 'Kalender' }).click();
	await expect(page).toHaveURL(/\/tasks\/calendar$/);
	await display.getByRole('button', { name: 'Liste' }).click();
	await expect(page).toHaveURL(/\/tasks\/upcoming$/);
});

test('a search hit is one module that opens the task', async () => {
	await page.goto('/search');
	await page.getByPlaceholder('Suchen in Titeln, Beschreibungen und Projekten').fill('Warenkorb');
	await page.locator('main').getByRole('button', { name: 'Suchen', exact: true }).click();
	const hit = page.getByTestId('search-hit').filter({ hasText: 'Warenkorb bauen' });
	await expect(hit.getByRole('button', { name: /Warenkorb bauen/ })).toHaveAttribute('data-slot', 'card');
	await hit.getByRole('button', { name: /Warenkorb bauen/ }).click();
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await page.keyboard.press('Escape');
});

test('a saved filter is only deleted after asking', async () => {
	await page.goto('/search');
	await page.getByPlaceholder('Suchen in Titeln, Beschreibungen und Projekten').fill('Warenkorb');
	await page.getByLabel('Name des Filters').fill('Mein Filter');
	await page.getByRole('button', { name: 'Als Filter speichern' }).click();
	const saved = page.getByTestId('saved-filter').filter({ hasText: 'Mein Filter' });
	await saved.getByRole('button', { name: 'Filter Mein Filter löschen' }).click();
	await expect(saved).toContainText('Filter „Mein Filter“ löschen?');
	await saved.getByRole('button', { name: 'Abbrechen' }).click();
	await saved.getByRole('button', { name: 'Filter Mein Filter löschen' }).click();
	await saved.getByRole('button', { name: 'Löschen', exact: true }).click();
	await expect(saved).toHaveCount(0);
});

test('pictures of the four pages', async () => {
	const shots = process.env.SHOTS;
	test.skip(!shots, 'only with SHOTS=<dir>');
	const sizes = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
	for (const mode of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: mode });
		for (const [device, size] of Object.entries(sizes)) {
			await page.setViewportSize(size);
			for (const [name, path] of [['tasks', '/tasks'], ['inbox', '/tasks/inbox'], ['projects', '/projects'], ['search', '/search']]) {
				await page.goto(path);
				await expect(page.getByTestId('view-heading')).toBeVisible();
				if (name === 'search') {
					await page.getByPlaceholder('Suchen in Titeln, Beschreibungen und Projekten').fill('en');
					await page.locator('main').getByRole('button', { name: 'Suchen', exact: true }).click();
					await expect(page.getByTestId('search-hit').first()).toBeVisible();
				}
				await page.evaluate(() => document.fonts.ready);
				await page.waitForTimeout(600);
				await page.screenshot({ path: `${shots}/${name}-${device}-${mode}.png` });
			}
		}
	}
});
