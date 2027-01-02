import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { openView } from './support/project';

// Right click and keyboard open the menus that already exist: project rows in the sidebar, board cards, list rows.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/context-menu.spec.ts --project=chromium
// E2E_PICTURES=... additionally writes a light and a dark picture per place.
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

async function shoot(page: Page, name: string, pointer: { x: number; y: number }) {
	const dir = process.env.E2E_PICTURES;
	if (!dir) return;
	// Screenshots have no mouse pointer: mark the clicked point and say what to look at.
	await page.evaluate(({ x, y }) => {
		const mark = document.createElement('div');
		mark.id = 'shot-mark';
		mark.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99';
		mark.innerHTML = `<i style="position:absolute;left:${x - 11}px;top:${y - 11}px;width:18px;height:18px;border:2px solid #e11d48;border-radius:50%"></i><b style="position:absolute;left:50%;bottom:12px;transform:translateX(-50%);white-space:nowrap;background:#e11d48;color:#fff;padding:6px 12px;border-radius:8px;font:600 14px system-ui">Hier prüfen: Rechtsklick am roten Kreis, das Menü geht dort auf.</b>`;
		document.body.append(mark);
	}, pointer);
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(800); // colour transitions of the theme switch
		await page.screenshot({ path: `${dir}/${name}-${scheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.evaluate(() => document.getElementById('shot-mark')?.remove());
}

/** Right click at a point inside `target`; the menu has to open at that point (beside or above it near the window edge). */
async function rightClickAtPointer(page: Page, target: Locator, menu: Locator) {
	await target.scrollIntoViewIfNeeded();
	const t = (await target.boundingBox())!;
	const x = t.x + Math.min(40, t.width / 2);
	const y = t.y + t.height / 2;
	await page.mouse.click(x, y, { button: 'right' });
	await expect(menu).toBeVisible();
	await expect
		.poll(async () => {
			const m = (await menu.boundingBox())!;
			return Math.max(m.x - x, x - (m.x + m.width), m.y - y, y - (m.y + m.height), 0);
		}, { message: `menu away from the pointer at ${Math.round(x)},${Math.round(y)}` })
		.toBeLessThanOrEqual(8);
	return { x, y };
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
	const pointer = await rightClickAtPointer(a, projectButton(a, 'Gartenfest'), menu);
	await shoot(a, 'sidebar-project', pointer);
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
	const pointer = await rightClickAtPointer(a, listRow(a, title).getByTestId('task-title'), cardMenu(a, title));
	await shoot(a, 'list-row', pointer);
	// A second right click while the menu is open moves it to the new point (upwards: the menu covers the rows below).
	await a.keyboard.press('Escape');
	await rightClickAtPointer(a, listRow(a, 'Getränke bestellen').getByTestId('task-title'), cardMenu(a, 'Getränke bestellen'));
	await rightClickAtPointer(a, listRow(a, title).getByTestId('task-title'), cardMenu(a, title));
	await expect(cardMenu(a, 'Getränke bestellen')).toBeHidden();
	await a.keyboard.press('Escape');
	// "⋯" still opens at the button, also after a right click.
	const more = listRow(a, title).getByTestId('task-menu');
	await listRow(a, title).hover();
	await more.click();
	const [button, panel] = [(await more.boundingBox())!, (await cardMenu(a, title).boundingBox())!];
	expect(Math.abs(panel.x + panel.width - (button.x + button.width))).toBeLessThanOrEqual(2);
	await a.keyboard.press('Escape');
	await rightClickAtPointer(a, listRow(a, title).getByTestId('task-title'), cardMenu(a, title));
	await cardMenu(a, title).getByRole('button', { name: 'In Arbeit' }).click();
	await expect(listRow(a, title).getByTestId('task-status')).toHaveText('In Arbeit');
	await listRow(a, title).getByTestId('task-title').focus();
	await a.keyboard.press('Shift+F10');
	await expect(cardMenu(a, title)).toBeVisible();
	await a.keyboard.press('Escape');
	await expect(cardMenu(a, title)).toBeHidden();
});

test('list row in a wide window: the menu opens at the pointer', async () => {
	await a.setViewportSize({ width: 1920, height: 1000 });
	const title = 'Lichterkette aufhängen';
	const pointer = await rightClickAtPointer(a, listRow(a, title).getByTestId('task-title'), cardMenu(a, title));
	await shoot(a, 'list-row-wide', pointer);
	await a.keyboard.press('Escape');
	await a.setViewportSize({ width: 1280, height: 800 });
});

test('board card: right click and keyboard open the card menu and its actions work', async () => {
	await openView(a, 'board');
	const title = 'Getränke bestellen';
	const pointer = await rightClickAtPointer(a, boardCard(a, title), cardMenu(a, title));
	await shoot(a, 'board-card', pointer);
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
	const menu = projectMenu(b, 'Gartenfest');
	const pointer = await rightClickAtPointer(b, projectButton(b, 'Gartenfest'), menu);
	await expect(menu.getByTestId('project-item-lock')).toBeVisible();
	for (const name of ['Umbenennen', 'Unterprojekt', 'Löschen']) await expect(menu.getByRole('button', { name })).toBeDisabled();
	await shoot(b, 'sidebar-project-read-only', pointer);
	await b.keyboard.press('Escape');

	await projectButton(b, 'Gartenfest').click();
	await openView(b, 'list');
	const title = 'Lichterkette aufhängen';
	await listRow(b, title).click({ button: 'right' });
	await expect(cardMenu(b, title).getByRole('button', { name: 'In Arbeit' })).toBeDisabled();
	await expect(cardMenu(b, title).getByRole('button', { name: 'Löschen' })).toBeDisabled();
});
