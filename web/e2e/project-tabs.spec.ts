import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

async function createManagedProject(page: Page, name: string) {
	await page.getByTestId('add-project').click();
	await page.getByLabel('Neues Projekt').fill(name);
	await page.getByRole('button', { name: 'Projekt anlegen' }).click();
	await expect(page.getByTestId('task-heading')).toHaveText(name);
	await chooseMode(page, 'management');
	await expect(page.getByTestId('project-tab-tasks')).toHaveAttribute('aria-selected', 'true');
	await expect(page).toHaveURL(/\/list$/);
	return new URL(page.url()).pathname.replace(/\/list$/, '');
}

async function chooseMode(page: Page, mode: 'classic' | 'management') {
	await page.getByTestId('display-menu').click();
	await page.getByTestId(`mode-${mode}`).click();
	await page.keyboard.press('Escape');
}

test('remembers each project tab across navigation and reload, with direct links taking precedence', async ({ browser }) => {
	const page = await signedInPage(browser, 'Tab Tester');
	try {
		await page.setViewportSize({ width: 1280, height: 800 });
		const alpha = 'Projekt Nord';
		const beta = 'Projekt Süd';
		const openProject = (name: string) => page.locator('#main-nav').getByTestId('project-item').getByRole('button', { name, exact: true }).click();
		const tasks = page.getByTestId('project-tab-tasks');
		const overview = page.getByTestId('project-tab-overview');
		const alphaPath = await createManagedProject(page, alpha);
		await createManagedProject(page, beta);

		await openProject(alpha);
		await overview.click();
		await expect(page.getByTestId('command-center')).toBeVisible();

		await openProject(beta);
		await expect(tasks).toHaveAttribute('aria-selected', 'true');
		await openProject(alpha);
		await expect(overview).toHaveAttribute('aria-selected', 'true');

		await page.goto(alphaPath);
		await expect(overview).toHaveAttribute('aria-selected', 'true');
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
		await expect(tasks).toHaveAttribute('aria-selected', 'true');
		await openProject(alpha);
		await expect(overview).toHaveAttribute('aria-selected', 'true');
		await page.goBack();
		await expect(tasks).toHaveAttribute('aria-selected', 'true');
		await page.goForward();
		await expect(overview).toHaveAttribute('aria-selected', 'true');

		// In classic mode the saved overview tab is unavailable.
		await chooseMode(page, 'classic');
		await expect(page.getByTestId('project-tab-overview')).toHaveCount(0);
		await page.goto(alphaPath);
		await expect(page).toHaveURL(/\/list$/);
		await expect(page.getByTestId('command-center')).toHaveCount(0);
		await chooseMode(page, 'management');
		await expect(tasks).toHaveAttribute('aria-selected', 'true');

		// Accessing the storage object itself may throw (browser policy).
		await page.addInitScript(() => {
			Object.defineProperty(window, 'localStorage', {
				get: () => { throw new DOMException('Storage blocked', 'SecurityError'); }
			});
		});
		await page.goto(alphaPath);
		await expect(tasks).toHaveAttribute('aria-selected', 'true');
		await overview.click();
		await expect(page.getByTestId('command-center')).toBeVisible();
	} finally {
		await page.context().close();
	}
});
