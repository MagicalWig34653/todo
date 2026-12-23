import { expect, request, test, type APIRequestContext, type Locator, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { seedNow } from './support/nowSeed';
import { connect, mcp } from './support/oauth';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// The dot-and-device design on seats/"Jetzt", flow view, Brain and agents (card 6C4D0654): every page uses the catalog blocks, fits
// phone, tablet and desktop, and works in light and dark. Needs a fresh backend database: scripts/web-check.sh v2-pages
// V2_SHOTS=<dir> writes the pictures for the card.
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.V2_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
let page: Page;
let helper: APIRequestContext;
const problems: string[] = [];

async function call<T>(method: 'post' | 'put', url: string, data: unknown): Promise<T> {
	const r = await page.request[method](url, { ...json, data });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json().catch(() => ({}))) as T;
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(180_000);
	page = await signedInPage(browser, 'Geräte Tester');
	recordPageErrors(page, problems);
	helper = await request.newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: test.info().project.use.ignoreHTTPSErrors });
	const ids = await seedNow(page, helper);
	const card = (taskID: string) => ({ project: 'Todolino', projectID: ids.projects.todolino, taskID, card: taskID.slice(0, 8).toUpperCase() });
	await call('put', '/v1/seats', {
		header: { ampel: 'gelb', freeForBrain: 3.5, codexUsedPct: 62, codexAllowedPct: 70, nextReset: at(180), hiddenRunning: 0, hiddenFree: 0, hiddenBlocked: 0 },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', ...card(ids.tasks.passkey), job: 'Passkey-Anmeldung absichern', since: at(-95), lastSign: at(-2), verdict: { code: 'arbeitet', text: 'arbeitet', since: at(-95) } },
			{ id: 'claude-2', kind: 'claude', state: 'running', ...card(ids.tasks.calendar), job: 'Wartet auf den Prüflauf', since: at(-180), lastSign: at(-40), verdict: { code: 'haengt', text: 'hängt seit 40 Minuten', since: at(-40) } },
			{ id: 'claude-3', kind: 'claude', state: 'free' },
			{ id: 'codex-1', kind: 'codex', state: 'blocked', blockReason: 'Wochenkontingent verbraucht' }
		],
		queue: [
			{ id: 'f-0001', type: 'pruefung', kind: 'claude', project: 'Todolino', projectID: ids.projects.todolino, card: 'Freigaben je Unterprojekt', since: at(-38), reviewer: 'Abnahme-Agent', reason: 'Fertig gemeldet, Abnahme läuft' },
			{ id: 'f-0002', type: 'wartet', kind: 'claude', project: 'Todolino', projectID: ids.projects.todolino, card: 'Wochenansicht auf dem iPad', priority: 2, since: at(-200), reason: 'Wartet auf einen freien Platz' }
		]
	});
	// A conversation in both directions: the person writes in the app, the Brain answers through its own agent connection.
	const brain = await connect(page, 'Brain', [ids.projects.todolino], 'projects:read channels:read channels:write');
	const ask = (text: string) => call('post', '/v1/channels/brain/messages', { kind: 'text', text, clientUUID: crypto.randomUUID() });
	const answer = (text: string) => mcp(helper, brain.token, 'post_channel_message', { kind: 'text', text, clientUUID: crypto.randomUUID() });
	await ask('Wie lief der Nachtlauf?');
	await answer('Alle 214 Tests sind grün. Die Passkey-Anmeldung wartet auf deine Abnahme.');
	await ask('Bitte heute zuerst die Passkey-Anmeldung.');
	await answer('Mache ich. Der Platz claude-1 arbeitet schon daran.');
	const device = await call<{ deviceID: string; code: string }>('post', '/v1/agents/devices', { label: 'Mac Studio' });
	await call('post', '/v1/agents/devices', { label: 'Laptop' });
	const paired = await helper.post('/v1/runner/pair', { ...json, data: { code: device.code } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	const binding = await call<{ id: string }>('post', '/v1/agents/bindings', { projectID: ids.projects.todolino, deviceID: device.deviceID, repositoryKey: crypto.randomUUID(), label: 'todo' });
	const task = await call<{ id: string; version: number }>('post', '/v1/tasks', { projectID: ids.projects.todolino, title: 'Formular prüft Eingaben' });
	await call('post', '/v1/agents/jobs', { id: crypto.randomUUID(), taskID: task.id, bindingID: binding.id, taskRevision: task.version, mode: 'implement', scope: 'Eingaben prüfen' });
});
test.afterAll(async () => {
	await helper?.dispose();
	await page?.context().close();
});

const PAGES = [
	{ name: 'jetzt', path: '/now', ready: 'now-tiles' },
	{ name: 'fluss', path: '/pipeline', ready: 'pipeline-summary' },
	{ name: 'brain', path: '/brain', ready: 'brain-message' },
	{ name: 'agenten', path: '/agents', ready: 'job' }
];
const SIZES = [['rechner', 1280, 900], ['tablet', 820, 1100], ['handy', 390, 844]] as const;

test('the pages are built from catalog blocks', async () => {
	await page.goto('/now');
	await expect(page.getByTestId('seat-tile').first()).toBeVisible();
	await expect(page.getByTestId('seat-state').first()).toHaveAttribute('data-slot', 'status');
	await expect(page.getByTestId('now-tiles').locator('[data-slot="card"]').first()).toBeVisible();
	await expect(page.getByTestId('now-running-item').getByRole('progressbar').first()).toHaveAttribute('data-slot', 'ticks');
	await page.goto('/pipeline');
	await expect(page.getByTestId('pipeline-stage-ready').getByRole('button').first()).toHaveAttribute('data-slot', 'button');
	await page.goto('/agents');
	await expect(page.getByTestId('job-state').first()).toHaveAttribute('data-slot', 'status');
	await expect(page.getByTestId('device-status').first()).toHaveAttribute('data-slot', 'status');
});

for (const mode of ['light', 'dark'] as const) {
	test(`every page fits desktop, tablet and phone (${mode})`, async () => {
		test.setTimeout(180_000);
		await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		if (SHOTS) mkdirSync(SHOTS, { recursive: true });
		for (const view of PAGES) {
			for (const [size, width, height] of SIZES) {
				await page.setViewportSize({ width, height });
				await page.goto(view.path);
				await expect(page.getByTestId(view.ready).first()).toBeVisible();
				await waitForStableVisuals(page);
				const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
				expect(extra, `${view.name} ${size} ${mode} overflows`).toBeLessThanOrEqual(0);
				if (!SHOTS) continue;
				// The document scrolls: grow the window so the phone's bottom bar stays below the content.
				const full = await page.evaluate(() => document.documentElement.scrollHeight);
				await page.setViewportSize({ width, height: Math.min(Math.max(full, height), 6000) });
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${SHOTS}/${view.name}-${size}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
			}
		}
		expect(problems).toEqual([]);
	});
}

/** Screenshot from the top of one element down to the bottom of another, on a window grown to the whole page. */
async function cut(file: string, width: number, from: Locator, to: Locator) {
	await waitForStableVisuals(page);
	const full = await page.evaluate(() => document.documentElement.scrollHeight);
	await page.setViewportSize({ width, height: Math.min(full, 6000) });
	await waitForStableVisuals(page);
	const a = (await from.boundingBox())!;
	const b = (await to.boundingBox())!;
	const y = Math.max(a.y - 16, 0);
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${file}.png`, clip: { x: 0, y, width, height: Math.min(b.y + b.height + 24, full) - y } });
}

test('the lower part of "Jetzt" and the devices and jobs of the agents page', async () => {
	test.setTimeout(180_000);
	for (const mode of ['light', 'dark'] as const) {
		const tone = mode === 'light' ? 'hell' : 'dunkel';
		await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		for (const [size, width, height] of [SIZES[0], SIZES[2]]) {
			await page.setViewportSize({ width, height });
			await page.goto('/now');
			await expect(page.getByTestId('now-project').first()).toBeVisible();
			await cut(`jetzt-unten-${size}-${tone}`, width, page.getByTestId('now-tiles'), page.getByTestId('now-project').last());
			await page.setViewportSize({ width, height });
			await page.goto('/agents');
			await expect(page.getByTestId('job').first()).toBeVisible();
			await cut(`agenten-geraete-${size}-${tone}`, width, page.locator('[data-slot="card"]').filter({ has: page.getByTestId('device-list') }).last(), page.getByTestId('job-list'));
		}
	}
});

const STATES = [
	{ name: 'brain', path: '/brain', api: '**/v1/channels/brain/messages*', loading: 'brain-loading', failed: 'brain-view' },
	{ name: 'agenten', path: '/agents', api: /\/v1\/agents\/(devices|jobs)(\?|$)/, loading: 'devices-loading', failed: 'devices-failed' }
];

test('Brain and agents say that they are loading, and offer a retry when loading fails', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	for (const view of STATES) {
		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));
		await page.route(view.api, async (route) => {
			await held;
			await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' });
		});
		await page.goto(view.path);
		const waiting = page.getByTestId(view.loading);
		await expect(waiting).toBeVisible();
		// The blocks appear after a short delay, so that a fast answer never flashes them.
		await expect(waiting.locator('[data-placeholder]').first()).toBeVisible();
		if (SHOTS) {
			await waiting.scrollIntoViewIfNeeded();
			await page.screenshot({ path: `${SHOTS}/${view.name}-laedt.png` });
		}
		release();
		const retry = page.getByTestId(view.failed).getByRole('button', { name: 'Erneut versuchen' });
		await expect(retry).toBeVisible();
		if (SHOTS) {
			await retry.scrollIntoViewIfNeeded();
			await page.screenshot({ path: `${SHOTS}/${view.name}-fehler.png` });
		}
		await page.unroute(view.api);
		await retry.click();
		await expect(page.getByTestId(view.name === 'brain' ? 'brain-message' : 'device-status').first()).toBeVisible();
	}
});
