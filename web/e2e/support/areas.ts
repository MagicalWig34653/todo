import { expect, type Locator, type Page } from './systemprotokolle';

/**
 * Where the project tree is (UX step 3): the sidebar on wide screens, the area "Projekte" (tab bar) on phones, where the
 * drawer is gone. Returns the container with the `project-item` rows.
 */
export async function projectTree(page: Page): Promise<Locator> {
	const nav = page.locator('#main-nav');
	const tab = page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' });
	await expect(nav.or(tab).first()).toBeVisible();
	if (await nav.isVisible()) return nav;
	await tab.click();
	const view = page.getByTestId('projects-view');
	await expect(view).toBeVisible();
	return view;
}

/** Names of the keys in the phone bar from top left to bottom right: talk key, areas, search. */
export const PHONE_BAR = ['Mit dem Brain sprechen', 'Übersicht', 'Für dich', 'Aufgaben', 'Projekte', 'Suche'];
export const barNames = (bar: Locator) =>
	bar.getByRole('button').evaluateAll((keys) => keys.map((k) => k.getAttribute('aria-label') ?? k.lastElementChild?.textContent?.trim()));
