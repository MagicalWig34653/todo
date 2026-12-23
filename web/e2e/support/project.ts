import { expect, type Locator, type Page } from './systemprotokolle';

// The head of a project has the everyday views (board, list, on the phone the chat) and one key; everything else is in the menu
// beside the name (card 3B035C44). These helpers reach it the way a person does.

const VIEW = { board: 'Board', list: 'Liste', graph: 'Graph', overview: 'Überblick', chat: 'Chat', deploy: 'Deploy' } as const;
export type ProjectView = keyof typeof VIEW;

/** Row of the project menu; opens the menu when it is closed. */
export async function inProjectMenu(page: Page, testid: string): Promise<Locator> {
	const key = page.getByTestId('project-more');
	await expect(key).toBeVisible({ timeout: 20_000 });
	if ((await key.getAttribute('aria-expanded')) !== 'true') await key.click();
	return page.getByTestId(testid);
}

/** The view the switch shows as chosen. */
export const chosenView = (page: Page) => page.getByTestId('view-switch').locator('button[aria-pressed="true"]');
export const isChosen = (page: Page, view: ProjectView) => expect(chosenView(page)).toContainText(VIEW[view]);

export async function openView(page: Page, view: ProjectView) {
	const segment = page.getByTestId('view-switch').getByRole('button', { name: VIEW[view] });
	await expect(page.getByTestId('view-switch')).toBeVisible({ timeout: 20_000 });
	if (await segment.isVisible()) await segment.click();
	else await (await inProjectMenu(page, `project-tab-${view}`)).click();
	await isChosen(page, view);
}

export async function openDisplay(page: Page) {
	await (await inProjectMenu(page, 'display-menu')).click();
	await expect(page.getByTestId('display-dialog')).toBeVisible();
}

/** "Projektmanagement" adds overview, agents and milestones to a project. */
export async function chooseMode(page: Page, mode: 'classic' | 'management') {
	await openDisplay(page);
	await page.getByTestId(`mode-${mode}`).click();
	await expect(page.getByTestId(`mode-${mode}`)).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('display-dialog')).toHaveCount(0);
}
