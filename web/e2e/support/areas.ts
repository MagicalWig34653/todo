import { expect, type Locator, type Page } from './systemprotokolle';

/**
 * Where the project tree is (UX step 3): the sidebar on wide screens, the area "Projekte" (tab bar) on phones, where the
 * drawer is gone. Returns the container with the `project-item` rows.
 */
export async function projectTree(page: Page): Promise<Locator> {
	const nav = page.locator('#main-nav');
	const tab = page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' });
	// A low screen (landscape) starts with the bar folded into one row; its first key shows the tabs.
	const folded = page.getByTestId('tabs-open');
	await expect(nav.or(tab).or(folded).first()).toBeVisible();
	if (await nav.isVisible()) return nav;
	if (await folded.isVisible()) await folded.click();
	await tab.click();
	const view = page.getByTestId('projects-view');
	await expect(view).toBeVisible();
	// The tree stands under "Ordner"; the priority list comes first.
	await view.getByTestId('projects-folders').click();
	return view;
}

/** Names of the keys in the phone bar from top left to bottom right: talk key, assistant, new task, account, areas, search. */
export const PHONE_BAR = ['Mit dem Brain sprechen', 'Assistent', 'Neue Aufgabe', 'Einstellungen', 'Übersicht', 'Für dich', 'Aufgaben', 'Projekte', 'Zeitleiste', 'Suche'];
export const barNames = (bar: Locator) =>
	bar.getByRole('button').evaluateAll((keys) => keys.map((k) => k.getAttribute('aria-label') ?? k.lastElementChild?.textContent?.trim()));
