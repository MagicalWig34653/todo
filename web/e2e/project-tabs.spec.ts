import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { chooseMode, inProjectMenu, isChosen, openView } from './support/project';

async function createManagedProject(page: Page, name: string) {
	await page.getByTestId('add-project').click();
	await page.getByLabel('Neues Projekt').fill(name);
	await page.getByRole('button', { name: 'Projekt anlegen' }).click();
	await expect(page.getByTestId('task-heading')).toHaveText(name);
	await chooseMode(page, 'management');
	await isChosen(page, 'list');
	await expect(page).toHaveURL(/\/list$/);
	return new URL(page.url()).pathname.replace(/\/list$/, '');
}

test('remembers each project tab across navigation and reload, with direct links taking precedence', async ({ browser }) => {
	const page = await signedInPage(browser, 'Tab Tester');
	try {
		await page.setViewportSize({ width: 1280, height: 800 });
		const alpha = 'Projekt Nord';
		const beta = 'Projekt Süd';
		const openProject = (name: string) => page.locator('#main-nav').getByTestId('project-item').getByRole('button', { name, exact: true }).click();
		const alphaPath = await createManagedProject(page, alpha);
		await createManagedProject(page, beta);

		await openProject(alpha);
		await openView(page, 'overview');
		await expect(page.getByTestId('command-center')).toBeVisible();

		await openProject(beta);
		await isChosen(page, 'list');
		await openProject(alpha);
		await isChosen(page, 'overview');

		await page.goto(alphaPath);
		await isChosen(page, 'overview');
		await expect(page.getByTestId('command-center')).toBeVisible();

		const shots = process.env.E2E_SHOTS;
		if (shots) {
			await mkdir(shots, { recursive: true });
			for (const colorScheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme });
				if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
				else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
				await page.screenshot({ animations: 'disabled', path: join(shots, `project-tabs-${colorScheme}.png`) });
			}
		}

		await page.goto(`${alphaPath}/list`);
		await isChosen(page, 'list');
		await openProject(alpha);
		await isChosen(page, 'overview');
		await page.goBack();
		await isChosen(page, 'list');
		await page.goForward();
		await isChosen(page, 'overview');

		// In classic mode the saved overview tab is unavailable.
		await chooseMode(page, 'classic');
		await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
		await expect(page.getByTestId('project-tab-overview')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await page.goto(alphaPath);
		await expect(page).toHaveURL(/\/list$/);
		await expect(page.getByTestId('command-center')).toHaveCount(0);
		await chooseMode(page, 'management');
		await isChosen(page, 'list');

		// Accessing the storage object itself may throw (browser policy).
		await page.addInitScript(() => {
			Object.defineProperty(window, 'localStorage', {
				get: () => { throw new DOMException('Storage blocked', 'SecurityError'); }
			});
		});
		await page.goto(alphaPath);
		await isChosen(page, 'list');
		await openView(page, 'overview');
		await expect(page.getByTestId('command-center')).toBeVisible();
	} finally {
		await page.context().close();
	}
});
