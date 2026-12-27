import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card EFFE3B3A: inbox and project overview say when they are still loading or could not load, instead of "nothing there".
// Needs a fresh backend database. SHOTS=<dir> also writes a picture of each state.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
let page: Page;

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Jonas Berger');
	await page.setViewportSize({ width: 390, height: 844 });
});
test.afterAll(async () => {
	await page?.context().close();
});

async function shot(name: string) {
	if (!process.env.SHOTS) return;
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${process.env.SHOTS}/state-${name}.png` });
}

for (const { area, path, endpoint } of [
	{ area: 'inbox', path: '/tasks/inbox', endpoint: /\/v1\/tasks(\?|$)/ },
	{ area: 'projects', path: '/projects', endpoint: /\/v1\/projects(\?|$)/ }
]) {
	test(`${area}: loading, failure with retry, then the empty state`, async () => {
		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));
		await page.route(endpoint, async (route) => {
			if (route.request().method() !== 'GET') return route.fallback();
			await held;
			await route.fulfill({ status: 500, json: { error: true, reason: 'test' } });
		});
		await page.goto(path);
		await expect(page.getByTestId(`${area}-loading`)).toBeVisible();
		await shot(`${area}-loading`);
		release();
		const failed = page.getByTestId(`${area}-failed`);
		await expect(failed).toBeVisible();
		// Said once, where the list would stand.
		await expect(failed).toContainText('Konnte nicht geladen werden.');
		await expect(page.getByText('Konnte nicht geladen werden.').filter({ visible: true })).toHaveCount(1);
		await shot(`${area}-failed`);
		await page.unroute(endpoint);
		await failed.getByRole('button', { name: 'Erneut versuchen' }).click();
		await expect(failed).toBeHidden();
		await expect(page.getByTestId(`${area}-loading`)).toBeHidden();
		// An empty page offers exactly one next step.
		const main = page.getByRole('main');
		await expect(main.getByRole('button', { name: area === 'inbox' ? 'Neue Aufgabe' : /Projekt hinzufügen/ })).toHaveCount(1);
		await shot(`${area}-empty`);
	});
}

test('search: nothing found says so', async () => {
	await page.goto('/search');
	await page.getByPlaceholder('Suchen in Titeln, Beschreibungen und Projekten').fill('gibt es nicht');
	await page.locator('main').getByRole('button', { name: 'Suchen', exact: true }).click();
	await expect(page.getByText(/Keine Treffer|Nichts gefunden/)).toBeVisible();
	await expect(page.getByText('Versuche ein kürzeres oder anderes Wort.')).toBeVisible();
	await page.getByLabel('Status').selectOption({ index: 1 });
	await page.locator('main').getByRole('button', { name: 'Suchen', exact: true }).click();
	await shot('search-empty');
	await page.getByRole('button', { name: 'Ohne Einschränkung suchen' }).click();
	await expect(page.getByLabel('Status')).toHaveValue('');
});
