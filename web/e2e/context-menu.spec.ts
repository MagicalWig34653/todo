import { expect, test, type Page } from './support/systemprotokolle';
import { openView } from './support/project';

// Right click and keyboard open the menus that already exist: project rows in the sidebar, board cards, list rows.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/context-menu.spec.ts --project=chromium
// SHOT_DIR=... additionally writes a light and a dark picture per place.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';

test.describe.configure({ mode: 'serial' });
let a: Page;
let b: Page;
let bID = '';
let projectID = '';

async function signUp(page: Page, path: string, name: string, code?: string) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto(path);
	if (code) await page.getByLabel('Einrichtungs- oder Einladungscode').fill(code);
	await page.getByLabel('Anzeigename').fill(name);
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
}
async function api<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const res = await page.request[method](url, method === 'get' ? undefined : { data: data ?? {}, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return (res.status() === 204 ? null : await res.json()) as T;
}
const sidebar = (p: Page) => p.getByRole('navigation', { name: 'Seitenleiste' });
const projectRow = (p: Page, name: string) => sidebar(p).getByTestId('project-item').filter({ hasText: name }).first();
const projectButton = (p: Page, name: string) => sidebar(p).getByTestId('project-name').filter({ hasText: name }).first().locator('..');
const projectMenu = (p: Page, name: string) => p.getByRole('dialog', { name: `Projektmenü: ${name}` });
const cardMenu = (p: Page, title: string) => p.getByRole('dialog', { name: `Aktionen für „${title}“` });
const boardCard = (p: Page, title: string) => p.getByTestId('board-card').filter({ hasText: title });
const listRow = (p: Page, title: string) => p.getByTestId('task-item').filter({ hasText: title });

async function shoot(page: Page, name: string) {
	const dir = process.env.SHOT_DIR;
	if (!dir) return;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(800); // colour transitions of the theme switch
		await page.screenshot({ path: `${dir}/${name}-${scheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	const open = async () => (await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })).newPage();
	a = await open();
	await signUp(a, '/setup', 'Mara Muster', BOOTSTRAP_TOKEN);
	const { token } = await api<{ token: string }>(a, 'post', '/v1/invitations');
	b = await open();
	await signUp(b, `/setup?token=${token}`, 'Ben Gast');
	bID = (await api<{ id: string }>(b, 'get', '/v1/me')).id;

	projectID = (await api<{ id: string }>(a, 'post', '/v1/projects', { name: 'Gartenfest' })).id;
	for (const title of ['Einladungen schreiben', 'Lichterkette aufhängen', 'Getränke bestellen']) await api(a, 'post', '/v1/tasks', { projectID, title });
	await api(a, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: bID, role: 'read' });
	await a.reload();
	await projectButton(a, 'Gartenfest').click();
	await expect(a.getByTestId('task-heading')).toHaveText('Gartenfest');
});
test.afterAll(async () => {
	await a?.context().close();
	await b?.context().close();
});

test('sidebar project: right click opens the project menu and its actions work', async () => {
	const menu = projectMenu(a, 'Gartenfest');
	await projectButton(a, 'Gartenfest').click({ button: 'right' });
	await expect(menu).toBeVisible();
	await shoot(a, 'sidebar-project');
	await menu.getByRole('button', { name: 'Zu Favoriten hinzufügen' }).click();
	await expect(menu).toBeHidden();
	// The favourites row is the same component, so it has the menu too.
	await expect(sidebar(a).getByRole('button', { name: 'Gartenfest', exact: true })).toHaveCount(2);
	await projectButton(a, 'Gartenfest').click({ button: 'right' });
	await menu.getByRole('button', { name: 'Aus Favoriten entfernen' }).click();
	await expect(sidebar(a).getByRole('button', { name: 'Gartenfest', exact: true })).toHaveCount(1);
});

test('sidebar project: Shift+F10 and the menu key open the menu, Escape returns the focus', async () => {
	const menu = projectMenu(a, 'Gartenfest');
	for (const key of ['Shift+F10', 'ContextMenu']) {
		await projectButton(a, 'Gartenfest').focus();
		await a.keyboard.press(key);
		await expect(menu, key).toBeVisible();
		await a.keyboard.press('Escape');
		await expect(menu, key).toBeHidden();
		await expect(projectRow(a, 'Gartenfest').locator(':focus'), key).toHaveCount(1);
	}
});

test('list row: right click and keyboard open the card menu and its actions work', async () => {
	await openView(a, 'list');
	const title = 'Einladungen schreiben';
	await listRow(a, title).click({ button: 'right' });
	await expect(cardMenu(a, title)).toBeVisible();
	await shoot(a, 'list-row');
	await cardMenu(a, title).getByRole('button', { name: 'In Arbeit' }).click();
	await expect(listRow(a, title).getByTestId('task-status')).toHaveText('In Arbeit');
	await listRow(a, title).getByTestId('task-title').focus();
	await a.keyboard.press('Shift+F10');
	await expect(cardMenu(a, title)).toBeVisible();
	await a.keyboard.press('Escape');
	await expect(cardMenu(a, title)).toBeHidden();
});

test('board card: right click and keyboard open the card menu and its actions work', async () => {
	await openView(a, 'board');
	const title = 'Getränke bestellen';
	await boardCard(a, title).click({ button: 'right' });
	await expect(cardMenu(a, title)).toBeVisible();
	await shoot(a, 'board-card');
	await a.keyboard.press('Escape');
	await boardCard(a, title).getByRole('button', { name: title, exact: true }).focus();
	await a.keyboard.press('Shift+F10');
	await expect(cardMenu(a, title)).toBeVisible();
	await cardMenu(a, title).getByRole('button', { name: 'Öffnen', exact: true }).click();
	await expect(a.getByRole('dialog', { name: title, exact: true })).toBeVisible();
	await a.keyboard.press('Escape');
});

test('read access: the same menus open, entries without the right are locked with the reason', async () => {
	await b.reload();
	await projectButton(b, 'Gartenfest').click({ button: 'right' });
	const menu = projectMenu(b, 'Gartenfest');
	await expect(menu.getByTestId('project-item-lock')).toBeVisible();
	for (const name of ['Umbenennen', 'Unterprojekt', 'Löschen']) await expect(menu.getByRole('button', { name })).toBeDisabled();
	await shoot(b, 'sidebar-project-read-only');
	await b.keyboard.press('Escape');

	await projectButton(b, 'Gartenfest').click();
	await openView(b, 'list');
	const title = 'Lichterkette aufhängen';
	await listRow(b, title).click({ button: 'right' });
	await expect(cardMenu(b, title).getByRole('button', { name: 'In Arbeit' })).toBeDisabled();
	await expect(cardMenu(b, title).getByRole('button', { name: 'Löschen' })).toBeDisabled();
});
