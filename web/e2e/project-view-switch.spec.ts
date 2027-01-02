import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { waitForStableVisuals } from './support/visuals';
import { chooseMode, inProjectMenu, isChosen, openView } from './support/project';

// The view switch of the project page: board, list, overview, chat and deploy beside each other (card 021B3BA3).
// Needs a fresh backend database. Pictures only with E2E_SHOT_DIR=<folder> (CI: E2E_PICTURES).
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const shots = process.env.E2E_SHOT_DIR ?? process.env.E2E_PICTURES;

test.describe.configure({ mode: 'serial' });
let page: Page;
let withTarget = '';
let without = '';

async function api(url: string, data: unknown) {
	const res = await page.request.post(url, { data, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${url}: ${await res.text()}`).toBeTruthy();
	return res.json();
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
	withTarget = (await api('/v1/projects', { name: 'Hofladen-Webshop' })).id;
	without = (await api('/v1/projects', { name: 'Herbstfest' })).id;
	for (const projectID of [withTarget, without]) {
		for (const title of ['Startseite überarbeiten', 'Produkttexte schreiben', 'Warenkorb bauen']) await api('/v1/tasks', { projectID, title });
	}
	await api(`/v1/projects/${withTarget}/deploy-targets`, { name: 'Testserver', stage: 'test', protocol: 'sftp', host: '203.0.113.10', basePath: 'site', username: 'deploy', password: 'switch-Geheim-4471' });
});
test.afterAll(async () => {
	await page?.context().close();
});

const segments = () => page.getByTestId('view-switch').getByRole('button');
const menuRows = () => page.locator('[data-testid^="project-tab-"]');
const targets = '**/v1/projects/*/deploy-targets';

async function open(projectID: string) {
	await page.goto(`/project/${projectID}`);
	await expect(page.getByTestId('view-switch')).toBeVisible();
}

/** Nothing wider than the window and no label cut off. */
async function nothingSquashed(at: string) {
	const width = page.viewportSize()!.width;
	expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
	const cut = await segments().evaluateAll((keys) => keys.filter((k) => k.scrollWidth > k.clientWidth).map((k) => k.textContent));
	expect(cut, at).toEqual([]);
}

test('without a deploy target: board, list and chat in the switch, deploy stays in the menu', async () => {
	await open(without);
	await expect(segments()).toHaveText(['Board', 'Liste', 'Chat']);
	await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
	await expect(menuRows()).toHaveText([/Graph/, /Deploy/]);
	await page.keyboard.press('Escape');
});

test('with a target in project management: all five beside each other, only the graph in the menu', async () => {
	await open(withTarget);
	await chooseMode(page, 'management');
	await expect(segments()).toHaveText(['Board', 'Liste', 'Überblick', 'Chat', 'Deploy']);
	for (const view of ['board', 'list', 'overview', 'chat', 'deploy'] as const) {
		await segments().filter({ hasText: { board: 'Board', list: 'Liste', overview: 'Überblick', chat: 'Chat', deploy: 'Deploy' }[view] }).click();
		await isChosen(page, view);
		await expect(page).toHaveURL(new RegExp(`/${view}$`));
	}
	await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
	await expect(menuRows()).toHaveText([/Graph/]);
	await page.keyboard.press('Escape');
	// Keyboard: the segments are ordinary keys.
	await segments().filter({ hasText: 'Liste' }).focus();
	await page.keyboard.press('Enter');
	await isChosen(page, 'list');
	await openView(page, 'graph');
	await expect(segments()).toHaveText(['Board', 'Liste', 'Überblick', 'Chat', 'Deploy', 'Graph']);
	await openView(page, 'board');
});

test('nothing jumps while the deploy targets are still loading', async () => {
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	await page.route(targets, async (route) => {
		await held;
		await route.continue();
	});
	// Seen before: the remembered answer draws the whole switch at once.
	await open(withTarget);
	await expect(segments()).toHaveText(['Board', 'Liste', 'Überblick', 'Chat', 'Deploy']);
	const before = await segments().first().boundingBox();
	// The held read arrives now (the page keeps a live connection, so "network idle" never comes).
	const answered = page.waitForResponse((r) => r.url().endsWith('/deploy-targets'));
	release();
	await answered;
	await waitForStableVisuals(page);
	expect(await segments().first().boundingBox()).toEqual(before);
	await page.unroute(targets);
});

test('first visit: the switch appears once, already complete', async () => {
	const fresh = (await api('/v1/projects', { name: 'Neue Seite' })).id;
	await api(`/v1/projects/${fresh}/deploy-targets`, { name: 'Testserver', stage: 'test', protocol: 'sftp', host: '203.0.113.11', username: 'deploy', password: 'switch-Geheim-4472' });
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	await page.route(targets, async (route) => {
		await held;
		await route.continue();
	});
	// The loading state as three pictures: the page before, while the targets are read, afterwards.
	const picture = async (name: string) => {
		if (!shots) return;
		mkdirSync(shots, { recursive: true });
		await waitForStableVisuals(page);
		await page.screenshot({ path: `${shots}/view-switch-loading-${name}.png` });
	};
	await picture('1-before');
	await page.goto(`/project/${fresh}`);
	await expect(page.getByTestId('project-content')).toBeVisible();
	await expect(page.getByTestId('view-switch')).toBeHidden();
	await picture('2-during');
	release();
	await expect(segments()).toHaveText(['Board', 'Liste', 'Chat', 'Deploy']);
	await picture('3-after');
	await page.unroute(targets);
});

test('narrow windows: what does not fit is in the menu, nothing overflows or is squashed', async () => {
	for (const [width, height] of [[768, 1000], [1024, 800], [1280, 860], [1600, 900]]) {
		await page.setViewportSize({ width, height });
		for (const assistant of [false, true]) {
			// Below the desktop width the assistant covers the page.
			if (assistant && width < 1024) continue;
			await open(withTarget);
			const panel = page.getByTestId('assistant-panel');
			if ((await panel.count()) !== (assistant ? 1 : 0)) await page.getByTestId('assistant-toggle').click();
			await expect(panel).toHaveCount(assistant ? 1 : 0);
			await waitForStableVisuals(page);
			const at = `${width}${assistant ? ' with assistant' : ''}`;
			await nothingSquashed(at);
			const name = await page.getByTestId('task-heading').boundingBox();
			if (width >= 1280) expect(name!.height, at).toBeLessThan(60);
			// Every view is reachable exactly once: in the switch or in the menu.
			const inSwitch = await segments().allInnerTexts();
			await inProjectMenu(page, 'project-tab-graph');
			const inMenu = await menuRows().allInnerTexts();
			await page.keyboard.press('Escape');
			expect([...inSwitch, ...inMenu].map((x) => x.trim()).sort(), at).toEqual(['Board', 'Chat', 'Deploy', 'Graph', 'Liste', 'Überblick']);
			if (width >= 1280 && !assistant) expect(inSwitch, at).toHaveLength(5);
		}
		if (await page.getByTestId('assistant-panel').count()) await page.getByTestId('assistant-toggle').click();
	}
});

test('phone: board, list and chat in the switch, the rest in the menu', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(withTarget);
	await expect(segments()).toHaveText(['Board', 'Liste', 'Chat']);
	await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
	await expect(menuRows()).toHaveText([/Graph/, /Überblick/, /Deploy/]);
	await page.keyboard.press('Escape');
	await nothingSquashed('390');
});

test('phone: the open overview takes the same place as on the desktop, all keys in one row', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${withTarget}/overview`);
	await isChosen(page, 'overview');
	await expect(segments()).toHaveText(['Board', 'Liste', 'Überblick', 'Chat']);
	for (const width of [430, 390, 375, 360]) {
		await page.setViewportSize({ width, height: 844 });
		await waitForStableVisuals(page);
		const tops = await segments().evaluateAll((keys) => keys.map((k) => Math.round(k.getBoundingClientRect().top)));
		expect(new Set(tops).size, `${width}: key rows at ${tops}`).toBe(1);
		await nothingSquashed(`${width} overview`);
	}
	await page.setViewportSize({ width: 390, height: 844 });
	if (shots) {
		mkdirSync(shots, { recursive: true });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${shots}/view-switch-overview-390-${scheme}.png`, animations: 'disabled' });
		}
		await page.emulateMedia({ colorScheme: 'light' });
	}
	// The other views from here: the switch is the way back.
	await segments().filter({ hasText: 'Chat' }).click();
	await isChosen(page, 'chat');
	await expect(segments()).toHaveText(['Board', 'Liste', 'Chat']);
});

test('pictures: light and dark at four widths, with and without a deploy target', async () => {
	test.skip(!shots, 'only on request');
	mkdirSync(shots!, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [width, height] of [[390, 844], [768, 1000], [1280, 800], [1600, 900]]) {
			await page.setViewportSize({ width, height });
			for (const [name, projectID] of [['with-target', withTarget], ['without-target', without]]) {
				// By address: the project remembers the view chosen last.
				await page.goto(`/project/${projectID}/board`);
				await expect(page.getByTestId('board')).toBeVisible();
				await expect(page.getByTestId('view-switch')).toBeVisible();
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${shots}/view-switch-${name}-${width}-${scheme}.png` });
			}
		}
	}
});
