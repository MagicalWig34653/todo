import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// UX step 3 (card BF97A6C6, design/ux-konzept/konzept.md §2, §3, §7): areas instead of 15 menu targets, a tab bar on the
// phone, task segments with the calendar, teams/agents/help inside the settings, old addresses redirect.
// Needs a fresh backend database: scripts/web-check.sh navigation
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let projectID = '';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Navi Person');
	const p = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Gartenhaus' } })).json();
	projectID = p.id;
	await page.request.post('/v1/projects', { ...json, data: { name: 'Steuer' } });
});
test.afterAll(async () => {
	await page?.context().close();
});

const sidebarAreas = () => page.getByRole('list', { name: 'Bereiche' }).getByRole('button');
const tabbar = () => page.getByRole('navigation', { name: 'Hauptnavigation' });

test('desktop: the sidebar shows the areas only, account at the bottom', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/for-you');
	await expect(sidebarAreas()).toHaveText([/^\s*Für dich/, 'Aufgaben', 'Projekte', 'Suche']);
	const nav = page.locator('#main-nav');
	for (const gone of ['Überblick', 'Jetzt', 'Plätze', 'Kosteneffizienz', 'Eingang', 'Heute', 'Anstehend', 'Kalender', 'Filter und Etiketten', 'Teams', 'Mehr'])
		await expect(nav.getByRole('button', { name: gone, exact: true }), gone).toHaveCount(0);
	// No second head area with help and account menu: the account sits at the bottom of the sidebar.
	await expect(page.getByTestId('app-header').getByTestId('help-menu')).toHaveCount(0);
	await expect(nav.getByTestId('account-menu')).toBeVisible();
	await sidebarAreas().filter({ hasText: 'Aufgaben' }).click();
	await expect(page).toHaveURL(/\/tasks$/);
	await expect(sidebarAreas().filter({ hasText: 'Aufgaben' })).toHaveAttribute('aria-current', 'page');
});

test('tasks: segments switch the list, the calendar is a second display', async () => {
	await page.goto('/tasks');
	await expect(page.getByTestId('view-heading')).toHaveText('Aufgaben');
	const segments = page.getByRole('tablist', { name: 'Aufgaben' });
	await expect(segments.getByRole('tab')).toHaveText([/^Heute/, 'Anstehend', 'Als Nächstes', /^Eingang/]);
	await expect(segments.getByRole('tab', { name: /^Heute/ })).toHaveAttribute('aria-selected', 'true');
	await segments.getByRole('tab', { name: 'Anstehend' }).click();
	await expect(page).toHaveURL(/\/tasks\/upcoming$/);
	await segments.getByRole('tab', { name: /^Eingang/ }).click();
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await page.getByRole('group', { name: 'Darstellung' }).getByRole('button', { name: 'Kalender' }).click();
	await expect(page).toHaveURL(/\/tasks\/calendar$/);
	await expect(page.getByTestId('calendar-view')).toBeVisible();
	// "Liste" returns to the segment shown before the calendar.
	await page.getByRole('group', { name: 'Darstellung' }).getByRole('button', { name: 'Liste' }).click();
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/tasks\/calendar$/);
	await expect(page.getByTestId('calendar-view')).toBeVisible();
});

test('tasks: the list shows a placeholder while it loads and a retry when it fails', async () => {
	// Late answer: placeholder instead of an empty page (and never "Heute ist nichts fällig" before the answer).
	let release = () => {};
	const late = new Promise<void>((r) => (release = r));
	await page.route('**/v1/planning/today**', async (r) => {
		await late;
		await r.continue();
	});
	await page.goto('/tasks/upcoming');
	await page.getByRole('tab', { name: /^Heute/ }).click();
	await expect(page.getByTestId('planning-loading')).toBeVisible();
	await expect(page.getByText('Heute ist nichts fällig.')).toHaveCount(0);
	release();
	await expect(page.getByTestId('planning-loading')).toHaveCount(0);
	await page.unroute('**/v1/planning/today**');
	// Failure: a message with "Erneut versuchen" in the list, no false empty state; the retry loads the list.
	await page.route('**/v1/planning/upcoming**', (r) => r.abort());
	await page.getByRole('tab', { name: 'Anstehend' }).click();
	const failed = page.getByTestId('planning-failed');
	await expect(failed).toContainText('Konnte nicht geladen werden.');
	await expect(page.getByText('Keine anstehenden Fälligkeiten.')).toHaveCount(0);
	await page.unroute('**/v1/planning/upcoming**');
	await failed.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(failed).toHaveCount(0);
});

test('"Für dich" reaches overview, now, activity, brain, seats and costs until step 4', async () => {
	await page.goto('/for-you');
	const more = page.getByRole('navigation', { name: 'Mehr in Für dich' });
	await expect(more.getByRole('link')).toHaveText(['Überblick', 'Aktivität', 'Brain', 'Plätze', 'Kosteneffizienz']);
	// "Jetzt" keeps its own entry with live numbers.
	await expect(page.getByTestId('now-entry')).toBeVisible();
	await more.getByRole('link', { name: 'Überblick' }).click();
	await expect(page).toHaveURL(/\/overview$/);
	await expect(sidebarAreas().filter({ hasText: 'Für dich' })).toHaveAttribute('aria-current', 'page');
});

test('search contains saved filters and labels', async () => {
	await page.goto('/search');
	await expect(page.getByTestId('view-heading')).toHaveText('Suche');
	await expect(page.getByRole('heading', { name: 'Gespeicherte Filter' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Labels verwalten' })).toBeVisible();
});

test('old addresses redirect', async () => {
	const pairs: [string, RegExp][] = [
		['/today', /\/tasks$/], ['/upcoming', /\/tasks\/upcoming$/], ['/up-next', /\/tasks\/up-next$/], ['/inbox', /\/tasks\/inbox$/], ['/calendar', /\/tasks\/calendar$/],
		['/heute', /\/tasks$/], ['/filter', /\/search$/], ['/teams', /\/settings\/teams$/], ['/agents', /\/settings\/agents$/], ['/help', /\/settings\/getting-started$/],
		['/help/shortcuts', /\/settings\/shortcuts$/], ['/help/claude-code', /\/settings\/mcp$/]
	];
	for (const [old, now] of pairs) {
		await page.goto(old);
		await expect(page, old).toHaveURL(now);
		await expect(page.getByTestId('not-found')).toHaveCount(0);
	}
});

test('settings hold teams, agents and help', async () => {
	await page.goto('/settings/teams');
	await expect(page.getByTestId('view-heading')).toHaveText('Teams');
	await expect(page.getByRole('button', { name: 'Team anlegen' })).toBeVisible();
	await page.goto('/settings/agents');
	await expect(page.getByTestId('view-heading')).toHaveText('Agenten');
	await expect(page.getByRole('heading', { name: 'Runner koppeln' })).toBeVisible();
	await page.goto('/settings/shortcuts');
	await expect(page.getByTestId('view-heading')).toHaveText('Tastaturkürzel');
	await expect(page.getByTestId('settings-group-help')).toBeVisible();
});

test('phone: tab bar with the areas, no drawer, "Projekte" shows recent projects and the tree', async () => {
	await page.setViewportSize(PHONE);
	await page.goto(`/project/${projectID}`);
	await expect(page.getByRole('heading', { name: 'Gartenhaus' }).first()).toBeVisible();
	await page.goto('/for-you');
	await expect(tabbar().getByRole('button')).toHaveText([/Für dich/, 'Aufgaben', 'Projekte', 'Suche']);
	await expect(page.getByRole('button', { name: 'Menü', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Seitenleiste öffnen' })).toHaveCount(0);
	await expect(page.getByTestId('app-header').getByTestId('fab')).toBeVisible();
	await expect(page.getByTestId('app-header').getByTestId('account-menu')).toBeVisible();
	await tabbar().getByRole('button', { name: 'Projekte' }).click();
	await expect(page).toHaveURL(/\/projects$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Projekte');
	const recent = page.getByTestId('projects-recent');
	await expect(recent.getByRole('button', { name: /^Gartenhaus/ })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Meine Projekte' }).getByRole('button', { name: /^Steuer/ })).toBeVisible();
	await page.getByRole('region', { name: 'Meine Projekte' }).getByRole('button', { name: /^Steuer/ }).click();
	await expect(page).toHaveURL(/\/project\//);
	await expect(tabbar().getByRole('button', { name: 'Projekte' })).toHaveAttribute('aria-current', 'page');
	await tabbar().getByRole('button', { name: 'Aufgaben' }).click();
	await expect(page).toHaveURL(/\/tasks$/);
	// Settings through the avatar in the header.
	await page.getByTestId('account-menu').click();
	await page.getByTestId('menu-settings').click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByTestId('settings-link-teams')).toBeVisible();
	await expect(page.getByTestId('settings-link-erste-schritte')).toBeVisible();
});
