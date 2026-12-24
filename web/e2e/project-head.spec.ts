import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu, isChosen, openDisplay, openView } from './support/project';

// Head of the project page, project chat and assistant in the v2 design (card BAF8C338). Needs a fresh backend database.
// PROJECT_HEAD_SHOTS=1 writes the pictures to docs/screenshots/project-head.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const shots = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/project-head');

test.describe.configure({ mode: 'serial' });
let page: Page;
let projectID = '';

async function api(method: 'post' | 'patch', url: string, data: unknown) {
	const res = await page.request[method](url, { data, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return res.status() === 204 ? null : res.json();
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Jonas Berger');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	projectID = ((await api('post', '/v1/projects', { name: 'Hofladen-Webshop' })) as { id: string }).id;
	const titles = ['Startseite', 'Produkttexte', 'Warenkorb bauen', 'Bezahlseite', 'Versandkosten'];
	const ids: { id: string; version: number }[] = [];
	for (const title of titles) ids.push((await api('post', '/v1/tasks', { projectID, title })) as { id: string; version: number });
	for (const t of ids.slice(0, 2)) await api('patch', `/v1/tasks/${t.id}`, { status: 'done', version: t.version });
	for (const body of ['Die Startseite ist online.', 'Sehr schön, dann kommt jetzt der Warenkorb.']) await api('post', `/v1/projects/${projectID}/comments`, { body });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the head says how far the project is, next to a large name', async () => {
	await page.goto(`/project/${projectID}`);
	await expect(page.getByTestId('project-summary')).toContainText('2 von 5 Aufgaben erledigt');
	await expect(page.getByTestId('task-heading')).toHaveText('Hofladen-Webshop');
	await expect(page.getByTestId('task-heading')).toHaveCSS('font-weight', '300');
});

test('one line: the switch has the everyday views, everything else is in the menu beside the name', async () => {
	const view = page.getByTestId('view-switch');
	await expect(view.getByRole('button')).toHaveText(['Board', 'Liste']);
	await expect(page.getByTestId('create-task-open')).toHaveCount(1);
	// Nothing else stands in the head: no tabs, no share key, no role, no description.
	await expect(page.getByTestId('project-page-head').getByRole('button')).toHaveCount(4);
	await view.getByRole('button', { name: 'Board', exact: true }).click();
	await expect(page.getByTestId('board')).toBeVisible();
	await openView(page, 'graph');
	await expect(page.getByTestId('task-graph')).toBeVisible();
	// The view that is open is always named in the switch.
	await expect(view.getByRole('button')).toHaveText(['Board', 'Liste', 'Graph']);
	await view.getByRole('button', { name: 'Liste', exact: true }).click();
	await expect(page.getByTestId('task-item').first()).toBeVisible();
	await openDisplay(page);
	await expect(page.getByTestId('display-dialog').getByRole('button', { name: 'Board' })).toHaveCount(0);
	await page.keyboard.press('Escape');
});

test('the menu still has everything the crowded head had', async () => {
	const rows = ['project-tab-graph', 'project-tab-chat', 'project-tab-deploy', 'display-menu', 'share-open', 'project-notify-open', 'project-description-open', 'project-color-open', 'project-groups-open', 'pipeline-settings-open', 'deploy-targets-open', 'role-chip'];
	for (const row of rows) await expect(await inProjectMenu(page, row), row).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('project-tab-graph')).toHaveCount(0);
});

test('rename by clicking the name, description from the menu', async () => {
	await page.getByTestId('task-heading').getByRole('button').click();
	await page.getByLabel('Projektname').fill('Hofladen-Shop');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('task-heading')).toHaveText('Hofladen-Shop');
	await (await inProjectMenu(page, 'project-description-open')).click();
	await page.getByTestId('project-description').fill('Bestellungen aus dem Hofladen, Abholung am Freitag.');
	await page.getByTestId('project-description-save').click();
	await expect(page.getByTestId('project-description-dialog')).toHaveCount(0);
	await page.reload();
	await (await inProjectMenu(page, 'project-description-open')).click();
	await expect(page.getByTestId('project-description')).toHaveValue('Bestellungen aus dem Hofladen, Abholung am Freitag.');
	await page.keyboard.press('Escape');
});

test('phone and tablet: nothing wider than the screen, chat and assistant reachable', async () => {
	for (const [width, height] of [[390, 844], [820, 1180], [1280, 860]]) {
		await page.setViewportSize({ width, height });
		for (const path of ['', '/chat']) {
			await page.goto(`/project/${projectID}${path}`);
			await expect(page.getByTestId('project-content')).toBeVisible();
			await waitForStableVisuals(page);
			expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} @${width}`).toBeLessThanOrEqual(width);
		}
	}
});

test('phone: name, switch and first cards are on the first screen, chat and assistant within reach', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${projectID}`);
	await expect(page.getByTestId('task-item').first()).toBeVisible();
	// The content starts in the upper third (before: half way down).
	expect((await page.getByTestId('project-content').boundingBox())!.y).toBeLessThan(844 / 3);
	await expect(page.getByTestId('view-switch').getByRole('button')).toHaveText(['Board', 'Liste', 'Chat']);
	await expect(await inProjectMenu(page, 'project-menu-summary')).toContainText('2 von 5 Aufgaben erledigt');
	await page.keyboard.press('Escape');
	await openView(page, 'chat');
	await expect(page).toHaveURL(/\/chat$/);
	await openView(page, 'list');
	await isChosen(page, 'list');
});

test('tablet: the assistant takes the whole screen and closing it brings the project back', async () => {
	await page.setViewportSize({ width: 820, height: 1180 });
	await page.goto(`/project/${projectID}`);
	await page.getByTestId('assistant-toggle').click();
	const panel = page.getByTestId('assistant-panel');
	await expect(panel).toBeVisible();
	// The whole screen instead of the 380px column. Linux browsers keep a scrollbar gutter beside the 820px viewport.
	const box = (await panel.boundingBox())!;
	expect(box.x).toBe(0);
	expect(box.width).toBeGreaterThanOrEqual(820 - 20);
	await panel.getByTestId('assistant-back').click();
	await expect(panel).toHaveCount(0);
	expect((await page.getByTestId('project-content').boundingBox())!.width).toBeGreaterThan(400);
});

test('pictures: light and dark, phone and desktop', async () => {
	test.skip(!process.env.PROJECT_HEAD_SHOTS, 'only on request');
	mkdirSync(shots, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [device, width, height] of [['desktop', 1280, 860], ['tablet', 820, 1180], ['phone', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			const shot = async (name: string) => {
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${shots}/${name}-${device}-${scheme}.png` });
			};
			await page.goto(`/project/${projectID}`);
			await expect(page.getByTestId('task-item').first()).toBeVisible();
			await shot('project');
			await page.goto(`/project/${projectID}/chat`);
			if (device !== 'desktop') await page.getByTestId('chat-thread').first().click();
			await expect(page.getByTestId('chat-message').first()).toBeVisible();
			await shot('chat');
			await page.goto(`/project/${projectID}`);
			await page.getByTestId(width < 768 ? 'assistant-open-phone' : 'assistant-toggle').click();
			await expect(page.getByTestId('assistant-panel')).toBeVisible();
			await expect(page.getByTestId('assistant-panel').getByRole('status').filter({ hasText: 'wird geladen' })).toHaveCount(0);
			await shot('assistant');
		}
	}
});

/** Light and dark at phone, tablet and desktop width: `states/<name>-<device>-<scheme>.png`. */
async function stateShots(name: string, open: () => Promise<void>) {
	mkdirSync(`${shots}/states`, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [device, width, height] of [['desktop', 1280, 860], ['tablet', 820, 1180], ['phone', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			await open();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${shots}/states/${name}-${device}-${scheme}.png` });
		}
	}
}

test('states: a question waiting for you, an empty project, chat loading and failing', async () => {
	const tasks = (await (await page.request.get(`/v1/tasks?projectID=${projectID}`)).json()) as { id: string; title: string }[] | { items: { id: string; title: string }[] };
	const list = Array.isArray(tasks) ? tasks : tasks.items;
	await api('post', `/v1/tasks/${list.find((t) => t.title === 'Bezahlseite')!.id}/questions`, { prompt: 'Welchen Bezahldienst nehmen wir?', options: ['Karte', 'Überweisung'] });
	// The picture test before leaves a phone window behind, where the head has no summary line.
	await page.setViewportSize({ width: 1280, height: 860 });
	const open = async () => {
		await page.goto(`/project/${projectID}`);
		await expect(page.getByTestId('task-item').first()).toBeVisible();
		if (page.viewportSize()!.width >= 768) await expect(page.getByTestId('project-summary')).toContainText('1 Frage an dich');
	};
	await open();
	if (!process.env.PROJECT_HEAD_SHOTS) return;
	await stateShots('head-question', open);
	const empty = ((await api('post', '/v1/projects', { name: 'Herbstfest' })) as { id: string }).id;
	await stateShots('head-empty', async () => {
		await page.goto(`/project/${empty}`);
		await expect(page.getByTestId('project-content')).toBeVisible();
		await expect(page.getByTestId('task-heading')).toHaveText('Herbstfest');
	});
	const comments = `**/v1/projects/${projectID}/comments*`;
	await page.route(comments, () => {});
	await stateShots('chat-loading', async () => {
		await page.goto(`/project/${projectID}/chat`);
		if (page.viewportSize()!.width < 1280) await page.getByTestId('chat-thread').first().click();
		await page.waitForTimeout(600);
	});
	await page.unroute(comments);
	await page.route(comments, (r) => r.abort());
	await stateShots('chat-failed', async () => {
		await page.goto(`/project/${projectID}/chat`);
		if (page.viewportSize()!.width < 1280) await page.getByTestId('chat-thread').first().click();
		await page.waitForTimeout(600);
	});
	await page.unroute(comments);
});
