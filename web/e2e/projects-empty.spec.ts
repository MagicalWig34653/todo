import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// UX step 3, acceptance round 2 N2 (card BF97A6C6): without projects the area "Projekte" offers one labelled button
// "Projekt hinzufügen" on the phone as on the desktop, and the hint appears once. Needs a fresh backend database:
//   scripts/web-check.sh projects-empty
test.describe.configure({ mode: 'serial' });
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Leer Person');
});
test.afterAll(async () => {
	await page?.context().close();
});

for (const vp of [
	{ name: 'desktop', width: 1280, height: 800 },
	{ name: 'phone', width: 390, height: 844 }
]) {
	test(`${vp.name}: empty "Projekte" shows the hint once and one labelled button`, async () => {
		await page.setViewportSize({ width: vp.width, height: vp.height });
		await page.goto('/projects');
		const view = page.getByTestId('projects-view');
		await expect(view.getByRole('button', { name: 'Projekt hinzufügen', exact: true }).and(page.getByTestId('projects-add'))).toBeVisible();
		await expect(view.getByText('Noch keine Projekte', { exact: false })).toHaveCount(1);
	});
}

test('phone: the button creates the first project, then the empty state is gone', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/projects');
	await page.getByTestId('projects-add').click();
	await page.getByLabel('Neues Projekt').fill('Erstes Projekt');
	await page.getByRole('button', { name: 'Projekt anlegen' }).click();
	// The new project opens at once; back in "Projekte" it stands in the priority list and the empty state is gone.
	await expect(page.getByTestId('task-heading')).toHaveText('Erstes Projekt');
	await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' }).click();
	const view = page.getByTestId('projects-view');
	await expect(view.getByTestId('priority-row').filter({ hasText: 'Erstes Projekt' })).toBeVisible();
	await expect(page.getByTestId('projects-add')).toHaveCount(0);
	await expect(view.getByText('Noch keine Projekte', { exact: false })).toHaveCount(0);
});
