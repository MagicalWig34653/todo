import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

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
	await expect(page.getByTestId('project-notify-open')).toContainText('Mitteilungen: Wie Konto');
	await page.getByTestId('project-notify-open').click();
	await expect(page.getByTestId('notify-status')).toContainText('Gilt gerade: wie bei deinem Konto');
	await expect(page.getByTestId('notify-reset')).toHaveCount(0);
	await expect(page.getByRole('radio')).toHaveCount(4);
});

test('muted at the project shows up in the settings list, the child inherits it', async () => {
	await page.getByTestId('notify-mode-muted').check();
	await expect(page.getByTestId('notify-status')).toContainText('Eigene Wahl');
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('project-notify-open')).toContainText('Mitteilungen: Stumm');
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
	await expect(page.getByTestId('project-notify-open')).toContainText('Nur was mich betrifft');
});

test('custom has its own switch for comments of agents; reset returns to the inherited choice', async () => {
	await page.getByTestId('project-notify-open').click();
	await page.getByTestId('notify-mode-custom').check();
	const agent = page.getByTestId('notify-switch-agentComments');
	await expect(agent).toBeVisible();
	await expect(page.getByTestId('notify-switch-comments')).toBeVisible();
	await agent.setChecked(true);
	await expect(agent).toBeChecked();
	await page.reload();
	await page.getByTestId('project-notify-open').click();
	await expect(page.getByTestId('notify-mode-custom')).toBeChecked();
	await expect(page.getByTestId('notify-switch-agentComments')).toBeChecked();
	await page.getByTestId('notify-reset').click();
	await expect(page.getByTestId('notify-status')).toContainText('Geerbt von „Eltern“: Stumm');
	await expect(page.getByTestId('notify-reset')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await openSettings();
	await expect(chip(childID)).toHaveText('Stumm (geerbt)');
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
			await expect(page.getByTestId('project-notify-open')).toContainText('Mitteilungen: Stumm');
			await waitForStableVisuals(page);
			await noOverflow(`project head ${tag}`);
			await shot(`1-projekt-kopf-${tag}.png`);

			// 2. The choice opens right there.
			await page.goto(`/project/${childID}`);
			await page.getByTestId('project-notify-open').click();
			await page.getByTestId('notify-mode-mine').check();
			await expect(page.getByTestId('notify-status')).toContainText('Eigene Wahl');
			await waitForStableVisuals(page);
			await noOverflow(`project dialog ${tag}`);
			await shot(`2-projekt-wahl-${tag}.png`);

			// 3. "Angepasst" with the own switch for comments of agents (desktop: the whole list fits).
			if (width > 400) {
				await page.getByTestId('notify-mode-custom').check();
				await expect(page.getByTestId('notify-switch-agentComments')).toBeVisible();
				await waitForStableVisuals(page);
				await shot(`3-projekt-angepasst-${tag}.png`);
			}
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
		}
	}
});
