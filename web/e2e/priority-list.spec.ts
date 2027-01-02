import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 3A730C9E: one priority list per account under "Projekte" (docs/konzepte/projekt-prioliste.md). Needs a fresh
// backend database:  scripts/web-check.sh priority-list      Pictures: E2E_PICTURES=<folder>
test.describe.configure({ mode: 'serial' });

const PICTURES = process.env.E2E_PICTURES;
const DESKTOP = { width: 1280, height: 900 };
const TABLET = { width: 820, height: 1180 };
const PHONE = { width: 390, height: 844 };
const json = { headers: { 'Content-Type': 'application/json' } };

let page: Page;
const ids: Record<string, string> = {};

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Alex Beispiel');
	await page.setViewportSize(DESKTOP);
});
test.afterAll(async () => {
	await page?.context().close();
});

async function create(name: string, parentID: string | null = null) {
	const response = await page.request.post('/v1/projects', { ...json, data: { name, parentID } });
	expect(response.ok(), `create ${name}: ${response.status()}`).toBe(true);
	ids[name] = (await response.json()).id;
}
async function place(name: string, group: string, after: string | null) {
	const response = await page.request.put(`/v1/projects/${ids[name]}/priority`, { ...json, data: { group, afterProjectID: after ? ids[after] : null } });
	expect(response.ok(), `place ${name}: ${response.status()}`).toBe(true);
}

const list = () => page.getByTestId('priority-list');
const rowsOf = (group: string) => list().locator(`[data-group="${group}"] [data-testid=priority-name] > span:first-child`);
const namesIn = (group: string) => rowsOf(group).allTextContents();
const sidebarNames = () => page.locator('#main-nav').getByTestId('project-name').allTextContents();
const key = (name: string, direction: 'oben' | 'unten') => page.getByRole('button', { name: `${name} nach ${direction}`, exact: true });

/** Drags the grip of `name` above the row of `before`. */
async function dragAbove(name: string, before: string, release = true) {
	const from = (await list().locator(`[data-row="${ids[name]}"]`).getByTestId('priority-grip').boundingBox())!;
	const to = (await list().locator(`[data-row="${ids[before]}"]`).boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + from.width / 2, to.y + to.height * 0.25, { steps: 12 });
	if (release) await page.mouse.up();
}

async function picture(name: string, sizes = [['rechner', DESKTOP], ['tablet', TABLET], ['handy', PHONE]] as const) {
	if (!PICTURES) return;
	mkdirSync(PICTURES, { recursive: true });
	for (const [device, size] of sizes) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.setViewportSize(size);
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto('/projects');
			await expect(page.getByTestId('view-heading')).toHaveText('Projekte');
			await expect(page.getByTestId('priority-list').or(page.getByTestId('projects-add'))).toBeVisible();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${PICTURES}/${name}-${device}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(DESKTOP);
	await page.goto('/projects');
}

test('without projects the list says what to do', async () => {
	await page.goto('/projects');
	await expect(page.getByText('Noch keine Projekte. Leg eins an, dann kannst du es hier einordnen.')).toBeVisible();
	await expect(page.getByTestId('projects-add')).toBeVisible();
	await picture('leer');
});

test('the arrows move a project, the sidebar follows and the move can be taken back', async () => {
	for (const name of ['Kundenwebsite', 'Newsletter', 'Heizungssteuerung', 'Laborverwaltung', 'Wetter-App', 'Code-Prüfer']) await create(name);
	await create('Kontaktformular', ids['Kundenwebsite']);
	await place('Kundenwebsite', 'first', null);
	await place('Newsletter', 'first', 'Kundenwebsite');
	await place('Heizungssteuerung', 'important', null);
	await place('Laborverwaltung', 'important', 'Heizungssteuerung');
	await place('Wetter-App', 'background', null);
	await place('Code-Prüfer', 'paused', null);

	await page.goto('/projects');
	await expect(list()).toBeVisible();
	await expect(rowsOf('first')).toHaveText(['Kundenwebsite', 'Newsletter']);
	await expect(key('Kundenwebsite', 'oben')).toBeDisabled();

	await key('Newsletter', 'oben').click();
	await expect.poll(() => namesIn('first')).toEqual(['Newsletter', 'Kundenwebsite']);
	await expect(page.getByTestId('priority-toast')).toContainText('„Newsletter“ steht jetzt auf Platz 1.');
	await expect.poll(async () => (await sidebarNames()).slice(0, 2)).toEqual(['Newsletter', 'Kundenwebsite']);

	await page.getByTestId('priority-toast').getByRole('button', { name: 'Rückgängig' }).click();
	await expect.poll(() => namesIn('first')).toEqual(['Kundenwebsite', 'Newsletter']);
	await expect.poll(async () => (await sidebarNames())[0]).toBe('Kundenwebsite');

	// Over the edge of a group: the last of "Zuerst" goes on to the top of "Wichtig", the focus stays with it.
	await key('Newsletter', 'unten').click();
	await expect.poll(() => namesIn('important')).toEqual(['Newsletter', 'Heizungssteuerung', 'Laborverwaltung']);
	await expect(key('Newsletter', 'unten')).toBeFocused();

	await page.reload();
	await expect.poll(() => namesIn('important')).toEqual(['Newsletter', 'Heizungssteuerung', 'Laborverwaltung']);
	await expect(page.getByTestId('priority-history')).toContainText('von dir');
	await page.getByTestId('priority-history').getByRole('button').click();
	await expect(page.getByTestId('priority-history')).toContainText('„Newsletter“: von Zuerst, Platz 2, nach Wichtig');
});

test('dragging the grip moves a project into another group', async () => {
	await dragAbove('Wetter-App', 'Kundenwebsite', false);
	// The lifted row leaves the names beneath it readable, and the grip is for pointers only: assistive tools get the arrows.
	const lifted = (await page.getByTestId('priority-lifted').boundingBox())!;
	const covered = (await list().locator(`[data-row="${ids['Kundenwebsite']}"] [data-testid=priority-name] > span:first-child`).boundingBox())!;
	expect(lifted.x).toBeGreaterThan(covered.x + 100);
	await expect(page.getByTestId('priority-grip').first()).toHaveAttribute('aria-hidden', 'true');
	await expect(page.getByTestId('priority-drop-line')).toBeVisible();
	if (PICTURES) await page.screenshot({ path: `${PICTURES}/ziehen-rechner-hell.png`, animations: 'disabled' });
	await page.mouse.up();
	await expect.poll(() => namesIn('first')).toEqual(['Wetter-App', 'Kundenwebsite']);
	if (PICTURES) await page.screenshot({ path: `${PICTURES}/verschoben-rechner-hell.png`, animations: 'disabled' });
	await expect.poll(async () => (await sidebarNames())[0]).toBe('Wetter-App');
	// Escape drops nothing.
	await dragAbove('Kundenwebsite', 'Wetter-App', false);
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect.poll(() => namesIn('first')).toEqual(['Wetter-App', 'Kundenwebsite']);
	await page.reload();
	await expect.poll(() => namesIn('first')).toEqual(['Wetter-App', 'Kundenwebsite']);
});

test('a sub-project gets its own place from its menu and gives it up again', async () => {
	await page.goto('/projects');
	await expect(list()).toBeVisible();
	await expect(list().getByTestId('priority-row').filter({ hasText: 'Kontaktformular' })).toHaveCount(0);
	const nav = page.locator('#main-nav');
	const child = nav.getByTestId('project-item').filter({ has: page.getByRole('button', { name: 'Kontaktformular', exact: true }) }).last();
	const menu = async () => {
		// A parent may be folded: open it, then the row is there.
		await expect(child.or(nav.getByRole('button', { name: 'Aufklappen' })).first()).toBeVisible();
		if (!(await child.isVisible())) await nav.getByRole('button', { name: 'Aufklappen' }).click();
		await child.hover();
		await child.getByRole('button', { name: 'Projektmenü: Kontaktformular' }).click();
	};
	await menu();
	await page.getByTestId('project-own-place').click();
	const row = list().getByTestId('priority-row').filter({ hasText: 'Kontaktformular' });
	await expect(row).toContainText('in Kundenwebsite');
	await picture('voll');
	await menu();
	await expect(page.getByTestId('project-own-place')).toHaveText('Wie das Oberprojekt einordnen');
	await page.getByTestId('project-own-place').click();
	await expect(row).toHaveCount(0);
});

test('a move from elsewhere is reported and offline nothing moves', async () => {
	await page.goto('/projects');
	await expect(list()).toBeVisible();
	await page.route('**/v1/projects/*/priority', (route) =>
		route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'priority_conflict' }) })
	);
	await key('Kundenwebsite', 'oben').click();
	await expect(page.getByTestId('priority-conflict')).toContainText('an anderer Stelle geändert');
	await expect.poll(() => namesIn('first')).toEqual(['Wetter-App', 'Kundenwebsite']);
	await page.unroute('**/v1/projects/*/priority');

	await page.context().setOffline(true);
	await expect(page.getByTestId('priority-offline')).toBeVisible();
	await expect(page.getByTestId('priority-conflict')).toHaveCount(0);
	await expect(key('Kundenwebsite', 'oben')).toBeDisabled();
	if (PICTURES) await page.screenshot({ path: `${PICTURES}/offline-rechner-hell.png`, animations: 'disabled' });
	await page.context().setOffline(false);
	await expect(key('Kundenwebsite', 'oben')).toBeEnabled();
});

test('phone: "Vorrang" comes first, "Ordner" holds the tree, no sideways scrolling', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/projects');
	await expect(list()).toBeVisible();
	await expect(page.getByTestId('project-item')).toHaveCount(0);
	const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
	expect(await overflow()).toBeLessThanOrEqual(0);
	const box = (await key('Kundenwebsite', 'oben').boundingBox())!;
	expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
	await key('Kundenwebsite', 'oben').click();
	await expect.poll(() => namesIn('first')).toEqual(['Kundenwebsite', 'Wetter-App']);
	// The way back stands free above the bar: nothing lies on its key.
	const undo = page.getByTestId('priority-toast').getByRole('button', { name: 'Rückgängig' });
	await expect(undo).toBeVisible();
	await waitForStableVisuals(page);
	expect(await undo.evaluate((el) => {
		const b = el.getBoundingClientRect();
		return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
	})).toBe(true);
	if (PICTURES) await page.screenshot({ path: `${PICTURES}/verschoben-handy-hell.png`, animations: 'disabled' });

	await page.getByTestId('projects-folders').click();
	await expect(page.getByTestId('project-item').first()).toBeVisible();
	await expect(list()).toHaveCount(0);
	// The choice is remembered.
	await page.reload();
	await expect(page.getByTestId('project-item').first()).toBeVisible();
	await page.getByTestId('projects-priority').click();
	await expect(list()).toBeVisible();
	await page.setViewportSize(DESKTOP);
});

test('text at 200 %: everything stays readable and in order, nothing scrolls sideways', async () => {
	// A desktop window zoomed to 200 % has half the CSS pixels; a phone doubles the text size instead.
	const cases = [
		{ device: 'handy', size: PHONE, css: 'html { font-size: 200% !important }' },
		{ device: 'rechner', size: { width: DESKTOP.width / 2, height: DESKTOP.height / 2 }, css: '' }
	];
	for (const { device, size, css } of cases) {
		await page.setViewportSize(DESKTOP);
		await page.goto('/projects');
		await expect(list().getByTestId('priority-name').first()).toBeVisible();
		const order = await list().getByTestId('priority-name').locator('> span:first-child').allTextContents();
		await page.setViewportSize(size);
		await page.goto('/projects');
		if (css) await page.addStyleTag({ content: css });
		await expect(list().getByTestId('priority-name')).toHaveCount(order.length);
		await waitForStableVisuals(page);
		expect(await list().getByTestId('priority-name').locator('> span:first-child').allTextContents()).toEqual(order);
		// No sideways scrolling, no name or key cut off at an edge.
		const cut = await page.evaluate(() => {
			const out: string[] = [];
			if (document.documentElement.scrollWidth > window.innerWidth) out.push('page scrolls sideways');
			for (const el of document.querySelectorAll<HTMLElement>('[data-testid="priority-list"] [data-testid="priority-row"] button, [data-testid="priority-list"] h2, [data-testid="priority-list"] p')) {
				const box = el.getBoundingClientRect();
				if (box.width && (box.left < 0 || box.right > window.innerWidth + 1 || el.scrollWidth > el.clientWidth + 1)) out.push(el.textContent?.trim() || el.getAttribute('aria-label') || el.tagName);
			}
			return out;
		});
		expect(cut, device).toEqual([]);
		// A name keeps room for more than a few letters per line.
		for (const name of await list().getByTestId('priority-name').all()) expect((await name.boundingBox())!.width, device).toBeGreaterThan(100);
		// The picture shows the rows, not only the head of the page.
		await list().getByTestId('priority-row').first().evaluate((el) => el.closest('section')!.scrollIntoView({ block: 'start' }));
		if (PICTURES) await page.screenshot({ path: `${PICTURES}/zoom200-${device}-hell.png`, animations: 'disabled' });
	}
	await page.setViewportSize(DESKTOP);
});
