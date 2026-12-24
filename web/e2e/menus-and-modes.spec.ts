import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { projectTree } from './support/areas';
import { signedInPage } from './support/session';
import { chooseMode, inProjectMenu, openDisplay, openView } from './support/project';

// Needs a fresh backend database (bootstrap happens here). Run on its own, in any project (chromium, firefox, webkit, mobile-safari):
//   E2E_BASE_URL=... npx playwright test e2e/menus-and-modes.spec.ts --project=webkit

test.describe.configure({ mode: 'serial' });
let page: Page;

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Menü Tester');
});
test.afterAll(async () => {
	await page?.context().close();
});

/** The open popover (role dialog without aria-modal) must lie completely inside the viewport. */
async function expectInViewport(panel: Locator, label: string) {
	await expect(panel, label).toBeVisible();
	const vp = page.viewportSize()!;
	const box = (await panel.boundingBox())!;
	expect(box.x, `${label}: left`).toBeGreaterThanOrEqual(0);
	expect(box.y, `${label}: top`).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width, `${label}: right`).toBeLessThanOrEqual(vp.width + 0.5);
	expect(box.y + box.height, `${label}: bottom`).toBeLessThanOrEqual(vp.height + 0.5);
}
const popover = () => page.locator('div[role="dialog"]:not([aria-modal])').last();

/** Sidebar on wide screens, the area "Projekte" on phones (UX step 3, no drawer). */
const openDrawerIfNeeded = () => projectTree(page);

test('setup: project with a task and a board', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.getByTestId('add-project').click();
	await page.getByLabel('Neues Projekt').fill('Menüprojekt');
	await page.getByRole('button', { name: 'Projekt anlegen' }).click();
	await page.getByTestId('project-item').filter({ hasText: 'Menüprojekt' }).getByRole('button', { name: 'Menüprojekt', exact: true }).click();
	await expect(page.getByTestId('task-heading')).toHaveText('Menüprojekt');
	await page.getByLabel('Neue Aufgabe, Enter zum Anlegen').fill('Eine Aufgabe');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('task-item').filter({ hasText: 'Eine Aufgabe' })).toBeVisible();
});

const viewports = [
	{ name: '320x568', width: 320, height: 568 },
	{ name: '390x844', width: 390, height: 844 },
	{ name: 'landscape 740x360', width: 740, height: 360 },
	{ name: 'landscape 568x320', width: 568, height: 320 },
	// Large system font (rem scale 150 %/200 %) makes menus taller and wider than the viewport allows.
	{ name: '320x568 with 200% text', width: 320, height: 568, fontPx: 32 },
	{ name: 'landscape 740x360 with 150% text', width: 740, height: 360, fontPx: 24 }
] as { name: string; width: number; height: number; fontPx?: number }[];

for (const vp of viewports) {
	test(`menus stay inside the viewport at ${vp.name}`, async () => {
		await page.setViewportSize({ width: vp.width, height: vp.height });
		await page.goto('/');
		await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
		if (vp.fontPx) await page.addStyleTag({ content: `html { font-size: ${vp.fontPx}px !important; }` });

		// The menu beside the project name holds everything that is not an everyday key.
		let nav = await openDrawerIfNeeded();
		await nav.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
		await expect(page.getByTestId('task-heading')).toHaveText('Menüprojekt');
		await page.getByTestId('project-more').click();
		await expectInViewport(popover(), `project-more @${vp.name}`);
		// Also its last row can be reached.
		await popover().getByTestId('role-chip').scrollIntoViewIfNeeded();
		await expect(popover().getByTestId('role-chip')).toBeInViewport();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('project-more')).toBeFocused();
		await expect(page.locator('div[role="dialog"]:not([aria-modal])')).toHaveCount(0);

		// Account: avatar in the bottom bar on phones, name at the bottom of the sidebar on wide screens; it opens the settings
		// directly (no popover since the acceptance of UX step 3).
		// A low screen starts with the bar folded; the key of the current area opens it.
		const folded = page.getByTestId('tabs-open');
		if (await folded.isVisible()) await folded.click();
		await page.getByTestId('account-menu').locator('visible=true').first().click();
		await expect(page, `account @${vp.name}`).toHaveURL(/\/settings$/);
		await page.goBack();

		// Sidebar (wide screens): notifications; project menu in the sidebar or in the area "Projekte".
		nav = await openDrawerIfNeeded();
		if (await nav.getByTestId('notifications').isVisible()) {
			await nav.getByTestId('notifications').click();
			await expectInViewport(popover(), `notifications @${vp.name}`);
			await page.keyboard.press('Escape');
		}
		const item = nav.getByTestId('project-item').filter({ hasText: 'Menüprojekt' }).first();
		// The key shows while the pointer is on the row; scrolling it into view may move the row away, then point again.
		await expect(async () => {
			await item.hover();
			await item.getByRole('button', { name: 'Projektmenü: Menüprojekt' }).click({ timeout: 2000 });
		}).toPass({ timeout: 20_000 });
		await expectInViewport(popover(), `project item menu @${vp.name}`);
		await page.keyboard.press('Escape');
	});
}

test('board card menu stays inside a small viewport', async () => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto('/');
	const n = await openDrawerIfNeeded();
	await n.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
	await page.getByTestId('view-switch').getByRole('button', { name: 'Board', exact: true }).click();
	const card = page.getByTestId('board-card').filter({ hasText: 'Eine Aufgabe' });
	await expect(card).toBeVisible();
	// A right click (on touch screens a long press) opens the menu of the card.
	await card.click({ button: 'right' });
	await expectInViewport(popover(), 'board card menu');
	await page.keyboard.press('Escape');
});

test('mode switch: classic hides project-management UI, management shows it, choice persists', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	await page.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
	await expect(page.getByTestId('task-heading')).toHaveText('Menüprojekt');

	// New project without agent relation defaults to classic: no overview tab (the Deploy tab is always there).
	await expect(await inProjectMenu(page, 'project-tab-deploy')).toBeVisible();
	await expect(page.getByTestId('project-tab-overview')).toHaveCount(0);
	await expect(page.getByTestId('milestones-open')).toHaveCount(0);
	await page.keyboard.press('Escape');

	await openDisplay(page);
	await expect(page.getByTestId('mode-classic')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('mode-hint')).toContainText('Reine Aufgabenliste');
	await page.getByTestId('mode-management').click();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('view-switch')).toBeVisible();
	await openView(page, 'overview');
	await expect(page.getByTestId('command-center')).toBeVisible();
	await openView(page, 'list');

	// Persisted on the server (survives reload) ...
	await page.reload();
	await page.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
	await expect(page.getByTestId('view-switch')).toBeVisible();
	const all = await page.evaluate(async () => (await fetch('/v1/me/project-prefs')).json());
	const prefs = all.items.find((p: { mode: string }) => p.mode === 'management');
	expect(prefs).toMatchObject({ mode: 'management', modeSource: 'user' });

	// ... and back to classic.
	await chooseMode(page, 'classic');
	await expect(await inProjectMenu(page, 'project-tab-deploy')).toBeVisible();
	await expect(page.getByTestId('project-tab-overview')).toHaveCount(0);
	await page.keyboard.press('Escape');
});

test('quick add: Q opens, chips appear live, Enter keeps the field open, Esc closes', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	await page.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
	await expect(page.getByTestId('task-heading')).toHaveText('Menüprojekt');
	await page.getByTestId('view-switch').getByRole('button', { name: 'Board', exact: true }).click();
	await expect(page.getByTestId('board')).toBeVisible();
	await page.keyboard.press('q');
	const input = page.getByTestId('quick-add').getByLabel('Titel', { exact: true });
	await expect(input).toBeFocused();
	await input.fill('Zahnarzt anrufen morgen um 14:30 p1 @dringend jeden Tag');
	const chips = page.getByTestId('qa-chip');
	await expect(chips.filter({ hasText: 'Hoch' })).toBeVisible();
	await expect(chips.filter({ hasText: 'täglich' })).toBeVisible();
	await expect(chips.filter({ hasText: '@dringend' })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('quick-add-added')).toContainText('Zahnarzt anrufen');
	await expect(input).toBeFocused();
	await expect(input).toHaveValue('');
	// Second entry as sub-task via Tab.
	await input.fill('Nummer heraussuchen');
	await page.keyboard.press('Tab');
	await expect(page.getByTestId('qa-subtask')).toBeChecked();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('quick-add-added')).toContainText('Nummer heraussuchen');
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('quick-add')).toHaveCount(0);
	// The board card carries the parsed priority.
	const card = page.getByTestId('board-card').filter({ hasText: 'Zahnarzt anrufen' });
	await expect(card).toBeVisible();
	// The front shows the day; the time stands in its title and in the card window.
	await expect(card.getByTestId('card-due')).toHaveAttribute('title', /14:30/);
	await expect(card).toContainText('dringend');
	const id = await card.getAttribute('data-id');
	const planning = await page.evaluate(async (i) => (await fetch(`/v1/planning/tasks/${i}`)).json(), id);
	expect(planning).toMatchObject({ priority: 3, recurrence: { frequency: 'daily' } });
	await expect(page.getByTestId('board-card').filter({ hasText: 'Nummer heraussuchen' })).toBeVisible();
});

test('url routing: reload keeps the view, deep link, back button, unknown ids', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/');
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await page.getByTestId('project-item').getByRole('button', { name: 'Menüprojekt', exact: true }).first().click();
	await expect(page).toHaveURL(/\/project\/[0-9A-Fa-f-]+\/(list|board)$/);
	await page.getByTestId('view-switch').getByRole('button', { name: 'Board', exact: true }).click();
	await expect(page).toHaveURL(/\/board$/);
	const boardURL = page.url();
	await page.reload();
	await expect(page).toHaveURL(boardURL);
	await expect(page.getByTestId('board')).toBeVisible();
	// Deep link in a fresh navigation, then history.
	await page.goto('/inbox');
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Aufgaben');
	await page.goto(boardURL);
	await expect(page.getByTestId('board')).toBeVisible();
	await page.getByRole('list', { name: 'Bereiche' }).getByRole('button', { name: 'Aufgaben' }).click();
	await expect(page).toHaveURL(/\/tasks$/);
	await page.goBack();
	await expect(page).toHaveURL(boardURL);
	await expect(page.getByTestId('board')).toBeVisible();
	// Friendly 404s.
	await page.goto('/project/00000000-0000-0000-0000-000000000000/list');
	await expect(page.getByTestId('not-found')).toContainText('Projekt nicht gefunden');
	await page.goto('/gibt-es-nicht');
	await expect(page.getByTestId('not-found')).toContainText('Seite nicht gefunden');
	// Backend-owned prefixes keep their JSON 404 (no SPA fallback).
	const api = await page.request.get('/v1/gibt-es-nicht');
	expect(api.headers()['content-type']).toContain('json');
});
