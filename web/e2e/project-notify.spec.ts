import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu } from './support/project';

// Notification choice per project (card A2D9D40E): the same picker at the project and in the settings list, one state.
// Needs a fresh database and the server endpoints /v1/me/project-notifications and /v1/projects/{id}/notifications.
// Pictures (390 and 1280 px, light and dark) go to E2E_SHOTS (default: none).
const SHOTS = process.env.E2E_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };
const LONG = 'Ein sehr langer Projektname ohne Leerzeichen Kundenportalüberarbeitungsprojektmitzusatzbezeichnung_2027';

test.describe.configure({ mode: 'serial' });
let page: Page;
let parentID = '';
let childID = '';

async function make(name: string, parent?: string): Promise<string> {
	const r = await page.request.post('/v1/projects', { ...json, data: { name, ...(parent ? { parentID: parent } : {}) } });
	expect(r.ok(), await r.text()).toBeTruthy();
	return ((await r.json()) as { id: string }).id;
}
const row = (id: string) => page.locator(`[data-testid="project-notify-row"][data-project-id="${id}"]`);
const chip = (id: string) => row(id).getByTestId('project-notify-chip');
async function openSettings() {
	await page.goto('/settings/notifications');
	await expect(page.getByTestId('project-notify-list')).toBeVisible();
}
async function noOverflow(label: string) {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Mitteilungs Tester');
	parentID = await make('Eltern');
	childID = await make('Kind', parentID);
	await make(LONG);
});
test.afterAll(async () => {
	await page?.context().close();
});

test('without a choice the account setting applies', async () => {
	await page.goto(`/project/${parentID}`);
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Wie Konto');
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await expect(page.getByTestId('notify-status')).toContainText('Gilt gerade: wie bei deinem Konto');
	await expect(page.getByTestId('notify-reset')).toHaveCount(0);
	await expect(page.getByRole('radio')).toHaveCount(4);
});

test('muted at the project shows up in the settings list, the child inherits it', async () => {
	await page.getByTestId('notify-mode-muted').check();
	await expect(page.getByTestId('notify-status')).toContainText('Eigene Wahl');
	await page.keyboard.press('Escape');
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
	await openSettings();
	await expect(chip(parentID)).toHaveText('Stumm');
	await expect(chip(childID)).toHaveText('Stumm (geerbt)');
	// Tree: the child sits right below its parent, indented.
	const boxes = await Promise.all([row(parentID).getByRole('button').boundingBox(), row(childID).getByRole('button').boundingBox()]);
	expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y);
	expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x);
});

test('the child changes on its own, the parent keeps its choice', async () => {
	await row(childID).getByRole('button').click();
	await expect(page.getByTestId('notify-status')).toContainText('Geerbt von „Eltern“: Stumm');
	await page.getByTestId('notify-mode-mine').check();
	await expect(chip(childID)).toHaveText('Nur was mich betrifft');
	await expect(chip(parentID)).toHaveText('Stumm');
	await page.goto(`/project/${childID}`);
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Nur was mich betrifft');
});

test('custom has its own switch for comments of agents; reset returns to the inherited choice', async () => {
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await page.getByTestId('notify-mode-custom').check();
	const agent = page.getByTestId('notify-switch-agentComments');
	await expect(agent).toBeVisible();
	await expect(page.getByTestId('notify-switch-comments')).toBeVisible();
	await agent.setChecked(true);
	await expect(agent).toBeChecked();
	await page.reload();
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await expect(page.getByTestId('notify-mode-custom')).toBeChecked();
	await expect(page.getByTestId('notify-switch-agentComments')).toBeChecked();
	await page.getByTestId('notify-reset').click();
	await expect(page.getByTestId('notify-status')).toContainText('Geerbt von „Eltern“: Stumm');
	await expect(page.getByTestId('notify-reset')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await openSettings();
	await expect(chip(childID)).toHaveText('Stumm (geerbt)');
});

test('taps while a save is running are all kept; screen and server agree (Abnahme B1)', async () => {
	// A slow server: every save takes 400 ms, the taps come faster than that.
	await page.route('**/v1/projects/*/notifications', async (route) => {
		if (route.request().method() === 'PUT') await new Promise((r) => setTimeout(r, 400));
		await route.continue();
	});
	await page.goto(`/project/${childID}`);
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await page.getByTestId('notify-mode-custom').click();
	const keys = ['agent_questions', 'reminders', 'comments', 'mentions'];
	const sw = (k: string) => page.getByTestId(`notify-switch-${k}`);
	await expect(sw(keys[0])).toBeVisible();
	const before = await Promise.all(keys.map((k) => sw(k).isChecked()));
	for (const k of keys) await sw(k).click(); // no waiting between the taps
	await expect(page.getByTestId('notify-saved')).toHaveText('Gespeichert.', { timeout: 15000 });
	const server = (await (await page.request.get(`/v1/projects/${childID}/notifications`)).json()) as { own: { categories: Record<string, boolean> } };
	for (const [i, k] of keys.entries()) {
		expect(server.own.categories[k], `server: ${k}`).toBe(!before[i]);
		await expect(sw(k), `screen: ${k}`).toBeChecked({ checked: !before[i] });
	}
	// The arrow keys of the option group take the same way: three moves in a row end on the last one, on screen and at the server.
	await page.getByTestId('notify-mode-all').focus();
	for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp']) await page.keyboard.press(key);
	await expect(page.getByTestId('notify-saved')).toHaveText('Gespeichert.', { timeout: 15000 });
	const mode = ((await (await page.request.get(`/v1/projects/${childID}/notifications`)).json()) as { own: { mode: string } }).own.mode;
	await expect(page.getByTestId(`notify-mode-${mode}`)).toBeChecked();
	await page.unroute('**/v1/projects/*/notifications');
	await page.getByTestId('notify-reset').click();
	await expect(page.getByTestId('notify-reset')).toHaveCount(0);
	await page.keyboard.press('Escape');
});

test('a change at the parent shows for the subproject in the list at once (Abnahme B2)', async () => {
	await openSettings();
	await expect(chip(childID)).toHaveText('Stumm (geerbt)');
	await row(parentID).getByRole('button').click();
	await page.getByTestId('notify-mode-all').click();
	await expect(chip(parentID)).toHaveText('Alles');
	await expect(chip(childID)).toHaveText('Alles (geerbt)'); // no reload
	await row(childID).getByRole('button').click();
	await expect(page.getByTestId('notify-status')).toContainText('Geerbt von „Eltern“: Alles');
	await expect(page.getByTestId('notify-mode-all')).toBeChecked();
	// Back to muted for the following steps; the open subproject follows the parent's change as well.
	await row(parentID).getByRole('button').click();
	await page.getByTestId('notify-mode-muted').click();
	await expect(chip(childID)).toHaveText('Stumm (geerbt)');
});

test('a failed save shows what the server holds, not what was tapped (Abnahme B5)', async () => {
	await page.route('**/v1/projects/*/notifications', async (route) => {
		if (route.request().method() === 'PUT') await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'boom' }) });
		else await route.continue();
	});
	await page.goto(`/project/${parentID}`);
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await expect(page.getByTestId('notify-mode-muted')).toBeChecked();
	await page.getByTestId('notify-mode-all').click();
	await expect(page.getByTestId('notice')).toBeVisible();
	await expect(page.getByTestId('notify-mode-muted')).toBeChecked();
	await expect(page.getByTestId('notify-mode-all')).not.toBeChecked();
	await page.unroute('**/v1/projects/*/notifications');
	await page.keyboard.press('Escape');
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
});

test('response lost: the header shows what the server holds, like the dialog (Abnahme N1, case 1)', async () => {
	// The server applies the change, the answer never arrives (connection drops).
	await page.goto(`/project/${parentID}`);
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
	await page.route('**/v1/projects/*/notifications', async (route) => {
		if (route.request().method() === 'PUT') {
			await route.fetch();
			await route.abort('connectionreset');
		} else await route.continue();
	});
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await page.getByTestId('notify-mode-mine').click();
	await expect(page.getByTestId('notice')).toBeVisible();
	await expect(page.getByTestId('notify-mode-mine')).toBeChecked(); // dialog: what the server holds
	const server = ((await (await page.request.get(`/v1/projects/${parentID}/notifications`)).json()) as { own: { mode: string } }).own.mode;
	expect(server).toBe('mine');
	await page.keyboard.press('Escape');
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Nur was mich betrifft'); // header: the same
	await page.unroute('**/v1/projects/*/notifications');
	// Back to muted for the following steps.
	await (await inProjectMenu(page, 'project-notify-open')).click();
	await page.getByTestId('notify-mode-muted').click();
	await expect(page.getByTestId('notify-saved')).toHaveText('Gespeichert.');
	await page.keyboard.press('Escape');
	await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
});

test('two quick taps, the second fails: the list badge shows what the server holds (Abnahme N1, case 2)', async () => {
	await openSettings();
	await expect(chip(parentID)).toHaveText('Stumm');
	let puts = 0;
	await page.route('**/v1/projects/*/notifications', async (route) => {
		if (route.request().method() !== 'PUT') return route.continue();
		puts++;
		if (puts === 1) {
			await new Promise((r) => setTimeout(r, 300)); // the second tap comes while this one is running
			return route.continue();
		}
		return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'boom' }) });
	});
	await row(parentID).getByRole('button').click();
	await page.getByTestId('notify-mode-all').click();
	await page.getByTestId('notify-mode-mine').click(); // fails
	await expect(page.getByTestId('notice')).toBeVisible();
	const server = ((await (await page.request.get(`/v1/projects/${parentID}/notifications`)).json()) as { own: { mode: string } }).own.mode;
	expect(server).toBe('all');
	await expect(page.getByTestId('notify-mode-all')).toBeChecked(); // open choice: the server
	await expect(chip(parentID)).toHaveText('Alles'); // badge of the same row: the same
	await page.unroute('**/v1/projects/*/notifications');
	await page.getByTestId('notify-mode-muted').click();
	await expect(chip(parentID)).toHaveText('Stumm');
});

/** The other device: a change that this page does not hear about. */
async function changeElsewhere(mode: string) {
	const r = await page.request.put(`/v1/projects/${parentID}/notifications`, { ...json, data: { mode } });
	expect(r.ok(), await r.text()).toBeTruthy();
}
/** Coming back to the tab (headless browsers have no real tab switch): both events a browser fires then. */
const returnToTab = () =>
	page.evaluate(() => {
		document.dispatchEvent(new Event('visibilitychange'));
		window.dispatchEvent(new Event('focus'));
	});
/** Dead spot: the save reaches the server, its answer and the reading afterwards do not come through. */
const deadSpot = () =>
	page.route('**/v1/projects/*/notifications', async (route) => {
		if (route.request().method() === 'PUT') await route.fetch();
		await route.abort('internetdisconnected');
	});

test('dead spot: what the dialog reads afterwards also shows at the header and in the list (Abnahme N2, case A)', async () => {
	await changeElsewhere('muted'); // same start, also when run alone (E2E_GREP)
	await page.goto(`/project/${parentID}`);
	const head = () => inProjectMenu(page, 'project-notify-open');
	await expect(await head()).toContainText('Mitteilungen: Stumm');
	await (await head()).click();
	await expect(page.getByTestId('notify-mode-muted')).toBeChecked();
	await deadSpot();
	await page.getByTestId('notify-mode-mine').click();
	await expect(page.getByTestId('notice')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.unroute('**/v1/projects/*/notifications');
	await (await head()).click(); // back online: the dialog reads again
	await expect(page.getByTestId('notify-mode-mine')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(await head()).toContainText('Nur was mich betrifft');

	// The same in the settings list: opening the row again reads the server.
	await openSettings();
	await expect(chip(parentID)).toHaveText('Nur was mich betrifft');
	const toggle = row(parentID).getByRole('button', { expanded: false });
	await toggle.click();
	await expect(page.getByTestId('notify-mode-mine')).toBeChecked();
	await deadSpot();
	await page.getByTestId('notify-mode-all').click();
	await expect(page.getByTestId('notice')).toBeVisible();
	await page.unroute('**/v1/projects/*/notifications');
	await row(parentID).locator('button[aria-expanded="true"]').click();
	await toggle.click();
	await expect(page.getByTestId('notify-mode-all')).toBeChecked();
	await expect(chip(parentID)).toHaveText('Alles');
	await changeElsewhere('muted');
});

test('dead spot: reading via „Erneut versuchen“ also reaches the header (Abnahme f-039cab3f, finding 1)', async () => {
	await changeElsewhere('muted');
	await page.goto(`/project/${parentID}`);
	const head = () => inProjectMenu(page, 'project-notify-open');
	await expect(await head()).toContainText('Mitteilungen: Stumm');
	// The dialog is opened while there is no connection; meanwhile the choice has changed on the server.
	await changeElsewhere('all');
	await page.route('**/v1/projects/*/notifications', (route) => route.abort('internetdisconnected'));
	await (await head()).click();
	await expect(page.getByTestId('project-notify-failed')).toBeVisible();
	await page.unroute('**/v1/projects/*/notifications');
	await page.getByTestId('project-notify-failed').getByRole('button').click();
	await expect(page.getByTestId('notify-mode-all')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(await head()).toContainText('Alles');
	await changeElsewhere('muted');
});

test('second device: header, open dialog and list follow (Abnahme N2, case B)', async () => {
	await changeElsewhere('muted'); // same start, also when run alone (E2E_GREP)
	await page.goto(`/project/${parentID}`);
	const head = () => inProjectMenu(page, 'project-notify-open');
	await expect(await head()).toContainText('Mitteilungen: Stumm');
	// Returning to the tab is enough, nothing has to be opened.
	await changeElsewhere('mine');
	await returnToTab();
	await expect(await head()).toContainText('Nur was mich betrifft');
	// An open dialog follows too.
	await (await head()).click();
	await expect(page.getByTestId('notify-mode-mine')).toBeChecked();
	await changeElsewhere('all');
	await returnToTab();
	await expect(page.getByTestId('notify-mode-all')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(await head()).toContainText('Alles');
	// The settings list as well.
	await openSettings();
	await expect(chip(parentID)).toHaveText('Alles');
	await changeElsewhere('muted');
	await returnToTab();
	await expect(chip(parentID)).toHaveText('Stumm');
});

test('long names wrap, nothing scrolls sideways; pictures', async () => {
	// A project with a real card, so the header and the chip are seen in their place.
	const card = await page.request.post('/v1/tasks', { ...json, data: { projectID: parentID, title: 'Webseite überarbeiten' } });
	expect(card.ok(), await card.text()).toBeTruthy();
	const shot = async (name: string) => {
		if (SHOTS) await page.screenshot({ path: join(SHOTS, name), animations: 'disabled' });
	};
	for (const [width, height] of [[390, 844], [1280, 900]] as const) {
		for (const mode of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
			// The colour scheme belongs to the account: set it there, otherwise the stored choice wins over the emulated one.
			const prefs = await (await page.request.get('/v1/me/preferences')).json();
			const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...prefs.appearance, colorScheme: mode } } });
			expect(put.ok(), await put.text()).toBeTruthy();
			await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
			const tag = `${width}-${mode}`;

			// 1. At the project: the chip sits in the header.
			await page.goto(`/project/${parentID}`);
			await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
			await waitForStableVisuals(page);
			await noOverflow(`project head ${tag}`);
			await shot(`1-projekt-kopf-${tag}.png`);

			// 2. The choice opens right there.
			await page.goto(`/project/${childID}`);
			await (await inProjectMenu(page, 'project-notify-open')).click();
			await page.getByTestId('notify-mode-mine').check();
			await expect(page.getByTestId('notify-status')).toContainText('Eigene Wahl');
			await waitForStableVisuals(page);
			await noOverflow(`project dialog ${tag}`);
			await shot(`2-projekt-wahl-${tag}.png`);

			// 3. "Angepasst" with the own switch for comments of agents (the dialog scrolls on the phone).
			await page.getByTestId('notify-mode-custom').check();
			await expect(page.getByTestId('notify-switch-agentComments')).toBeVisible();
			await waitForStableVisuals(page);
			await shot(`3-projekt-angepasst-${tag}.png`);
			await page.getByTestId('notify-reset').click();
			await page.keyboard.press('Escape');

			// 4. In the settings: the list of all projects, same state; long names wrap.
			await openSettings();
			await row(childID).getByRole('button').click();
			await expect(page.getByTestId('notify-status')).toBeVisible();
			await page.getByTestId('project-notify-list').evaluate((el) => {
				el.style.scrollMarginTop = '84px'; // keep the heading below the sticky bar
				el.scrollIntoView({ block: 'start' });
			});
			await waitForStableVisuals(page);
			await noOverflow(`settings ${tag}`);
			const name = page.getByTestId('project-notify-name').filter({ hasText: 'Kundenportal' });
			const box = await name.boundingBox();
			expect(box!.x + box!.width).toBeLessThanOrEqual(width);
			await shot(`4-einstellungen-${tag}.png`);

			// 5. The chat tab: the one chip at the top, no second copy of the choice below.
			await page.goto(`/project/${parentID}/chat`);
			await expect(await inProjectMenu(page, 'project-notify-open')).toBeVisible();
			await waitForStableVisuals(page);
			await noOverflow(`chat tab ${tag}`);
			await shot(`5-chat-reiter-${tag}.png`);

			// 6. The list right after a change at the parent: the subproject follows at once.
			await openSettings();
			await row(parentID).getByRole('button').click();
			await page.getByTestId('notify-mode-all').click();
			await expect(chip(childID)).toHaveText('Alles (geerbt)');
			await page.getByTestId('project-notify-list').evaluate((el) => {
				el.style.scrollMarginTop = '84px';
				el.scrollIntoView({ block: 'start' });
			});
			await waitForStableVisuals(page);
			await shot(`6-liste-nach-aenderung-${tag}.png`);
			await page.getByTestId('notify-mode-muted').click();
			await expect(chip(childID)).toHaveText('Stumm (geerbt)');

			// 7. A failed save: the screen shows what the server holds, with the message.
			await page.route('**/v1/projects/*/notifications', async (route) => {
				if (route.request().method() === 'PUT') await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'boom' }) });
				else await route.continue();
			});
			await page.goto(`/project/${parentID}`);
			await (await inProjectMenu(page, 'project-notify-open')).click();
			await page.getByTestId('notify-mode-all').click();
			await expect(page.getByTestId('notice')).toBeVisible();
			await expect(page.getByTestId('notify-mode-muted')).toBeChecked();
			await waitForStableVisuals(page);
			await shot(`7-speicherfehler-${tag}.png`);
			await page.unroute('**/v1/projects/*/notifications');

			// 8a. The answer of a save is lost: the dialog is closed, the header shows what the server holds.
			await page.goto(`/project/${parentID}`);
			await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Mitteilungen: Stumm');
			await page.route('**/v1/projects/*/notifications', async (route) => {
				if (route.request().method() === 'PUT') {
					await route.fetch();
					await route.abort('connectionreset');
				} else await route.continue();
			});
			await (await inProjectMenu(page, 'project-notify-open')).click();
			await page.getByTestId('notify-mode-mine').click();
			await expect(page.getByTestId('notice')).toBeVisible();
			await expect(page.getByTestId('notify-mode-mine')).toBeChecked();
			await page.unroute('**/v1/projects/*/notifications');
			await page.keyboard.press('Escape');
			await expect(await inProjectMenu(page, 'project-notify-open')).toContainText('Nur was mich betrifft');
			await waitForStableVisuals(page);
			await noOverflow(`head after lost answer ${tag}`);
			await shot(`8a-kopf-nach-verlorener-antwort-${tag}.png`);
			await (await inProjectMenu(page, 'project-notify-open')).click();
			await page.getByTestId('notify-mode-muted').click();
			await expect(page.getByTestId('notify-saved')).toHaveText('Gespeichert.');
			await page.keyboard.press('Escape');

			// 8b. Two quick taps, the second fails: the badge of the row shows what the server holds, like the open choice.
			await openSettings();
			let puts = 0;
			await page.route('**/v1/projects/*/notifications', async (route) => {
				if (route.request().method() !== 'PUT') return route.continue();
				if (++puts === 1) {
					await new Promise((r) => setTimeout(r, 300));
					return route.continue();
				}
				return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'boom' }) });
			});
			await row(parentID).getByRole('button').click();
			await page.getByTestId('notify-mode-all').click();
			await page.getByTestId('notify-mode-mine').click();
			await expect(page.getByTestId('notice')).toBeVisible();
			await expect(page.getByTestId('notify-mode-all')).toBeChecked();
			await expect(chip(parentID)).toHaveText('Alles');
			await page.unroute('**/v1/projects/*/notifications');
			await page.mouse.move(0, 0); // no hover highlight on the option that was tapped second
			await row(parentID).scrollIntoViewIfNeeded();
			await waitForStableVisuals(page);
			await noOverflow(`list after failed second tap ${tag}`);
			await shot(`8b-liste-nach-gescheitertem-tipp-${tag}.png`);
			await page.getByTestId('notify-mode-muted').click();
			await expect(chip(parentID)).toHaveText('Stumm');
		}
	}
});
