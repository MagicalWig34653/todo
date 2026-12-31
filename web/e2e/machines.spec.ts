import { expect, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { mcp, mcpCall, connect } from './support/oauth';
import { recordPageErrors } from './support/pageErrors';
import { largeText, largeTextProblems, rememberSizes } from './support/largeText';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 4DB2D02B (docs/MACHINES.md): the machine view replaces the pipeline overview. Real backend, fresh database, invented data:
//   scripts/web-check.sh machines
// E2E_MACHINE_SHOTS=<dir> writes the screenshots (390, 820 and 1280 px, light and dark).
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_MACHINE_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const problems: string[] = [];
let page: Page;
let mcpApi: APIRequestContext;
let token = '';
let readOnly = '';
const projects: Record<string, string> = {};
const tasks: Record<string, string> = {};
const cards = {
	beds: { project: 'Gartenplanung', title: 'Hochbeete ausmessen und bestellen' },
	pump: { project: 'Gartenplanung', title: 'Regenwasserpumpe vergleichen' },
	stage: { project: 'Sommerfest', title: 'Bühnenplan für den Hof zeichnen' },
	list: { project: 'Sommerfest', title: 'Helferliste prüfen' },
	recipes: { project: 'Kochbuch', title: 'Rezeptfotos zuschneiden' },
	boxes: { project: 'Umzug', title: 'Kartonliste ergänzen' },
	choir: { project: 'Chorprobe', title: 'Notenmappen sortieren' }
};
type Key = keyof typeof cards;

async function call<T>(method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url} ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json().catch(() => ({}))) as T;
}
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const entry = (key: Key) => ({ project: cards[key].project, projectID: projects[cards[key].project], card: cards[key].title, taskID: tasks[key] });
const card = (name: string) => page.locator(`[data-testid="machine-card"][data-machine="${name}"]`);
const figure = (name: string) => page.getByTestId(`figure-${name}`);
const job = (title: string) => page.getByTestId('machine-job').filter({ hasText: title });

async function noSideways() {
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

async function shots(name: string) {
	const before = page.viewportSize()!;
	for (const mode of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		for (const width of [390, 820, 1280]) {
			await page.setViewportSize({ width, height: width === 390 ? 844 : width === 820 ? 1180 : 900 });
			await noSideways();
			await waitForStableVisuals(page);
			if (SHOTS) {
				mkdirSync(SHOTS, { recursive: true });
				const file = `${SHOTS}/${name}-${width}-${mode === 'dark' ? 'dunkel' : 'hell'}`;
				await page.screenshot({ path: `${file}.png`, animations: 'disabled' });
				// The whole view in one tall window, so that no sticky bar lies across the middle of the picture.
				const height = await page.evaluate(() => document.documentElement.scrollHeight);
				await page.setViewportSize({ width, height });
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${file}-ganz.png`, animations: 'disabled' });
			}
		}
	}
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	await page.setViewportSize(before);
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	page = await signedInPage(browser, 'Mara');
	mcpApi = await playwright.request.newContext({ baseURL });
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	recordPageErrors(page, problems);
	for (const [key, value] of Object.entries(cards)) {
		projects[value.project] ??= (await call<{ id: string }>('post', '/v1/projects', { name: value.project })).id;
		tasks[key] = (await call<{ id: string }>('post', '/v1/tasks', { projectID: projects[value.project], title: value.title })).id;
	}
	const scope = 'projects:read tasks:read tasks:write';
	token = (await connect(page, 'Gerätemelder', Object.values(projects), `${scope} machines:write`)).token;
	readOnly = (await connect(page, 'Nur Aufgaben', Object.values(projects), scope)).token;
});

test.afterAll(async () => {
	expect(problems).toEqual([]);
	await mcpApi.dispose();
	await page.context().close();
});

test('without any report there is no machine view: the page is "Läuft gerade" (card 9584F344)', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/machines');
	await expect(page.getByTestId('view-heading')).toHaveText('Läuft gerade');
	await expect(page.getByTestId('running-empty')).toBeVisible();
	await expect(page.getByTestId('machine-card')).toHaveCount(0);
	// The way to connect a machine of one's own stays.
	await expect(page.getByTestId('running-empty').getByRole('link', { name: 'Claude Code verbinden' })).toHaveAttribute('href', '/settings/agent-access#mcp');
});

test('a seats report names who runs where; machines without measurements read "unbekannt"', async () => {
	await expect(async () => {
		await call('put', '/v1/seats', {
			header: { ampel: 'gruen' },
			seats: [
				{ id: 'claude-1', kind: 'claude', state: 'running', since: ago(72), machine: 'mac', ...entry('beds') },
				{ id: 'claude-2', kind: 'claude', state: 'running', since: ago(31), machine: 'vm132', ...entry('stage') },
				{ id: 'codex-1', kind: 'codex', state: 'running', since: ago(9), machine: 'github', ...entry('recipes') },
				{ id: 'claude-3', kind: 'claude', state: 'free' }
			],
			queue: [
				{ id: 'q1', type: 'folge', since: ago(20), machine: 'mac', ...entry('pump') },
				{ id: 'q2', type: 'folge', since: ago(4), ...entry('list') }
			]
		});
	}).toPass({ timeout: 15_000, intervals: [1000] });
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/machines');
	await expect(page.getByTestId('machine-card')).toHaveCount(4);
	for (const name of ['mac', 'github', 'vm132', 'vm133']) {
		await expect(card(name)).toHaveAttribute('data-status', 'never');
		await expect(card(name)).toContainText('unbekannt');
	}
	await expect(figure('working')).toHaveAttribute('data-count', '3');
	await expect(figure('waiting')).toHaveAttribute('data-count', '2');
	// One thing, one word: what waits for a place is named the same at the top and on its station.
	await expect(figure('waiting')).toContainText('warten auf Platz');
	await expect(page.getByTestId('pipeline-stage-ready').getByRole('button', { name: 'Wartet auf Platz', exact: true })).toBeVisible();
	await expect(page.getByTestId('pipeline-stage-waiting').getByRole('button', { name: 'Wartet auf Antwort', exact: true })).toBeVisible();
	await expect(job(cards.beds.title)).toContainText('Mac');
	await expect(job(cards.stage.title)).toContainText('VM132');
});

test('the menu "Rechner" opens the view, on the phone from "Für dich"', async () => {
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		await page.goto('/for-you');
		await page.getByRole('link', { name: /^Rechner/ }).filter({ visible: true }).first().click();
		await expect(page).toHaveURL(/\/machines$/);
		await expect(page.getByTestId('machines-view')).toBeVisible();
		await expect(page.getByRole('link', { name: /^Pipeline/ })).toHaveCount(0);
	}
});

test('reported values appear; a low disk is said in words; only an entitled connection may report', async () => {
	const report = {
		machines: [
			{ key: 'mac', cpuPercent: 63, memoryUsedGB: 22, memoryTotalGB: 36, diskFreeGB: 214, diskTotalGB: 1000, capabilities: ['xcode'] },
			{ key: 'github', slotsUsed: 5, slotsTotal: 40 },
			{ key: 'vm132', cpuPercent: 41, memoryUsedGB: 6, memoryTotalGB: 16, diskFreeGB: 8, diskTotalGB: 200 }
		]
	};
	const refused = await mcpCall(mcpApi, readOnly, 'report_machines', report);
	expect(refused.isError, refused.text).toBe(true);
	await mcp(mcpApi, token, 'report_machines', report);
	const read = (await mcp(mcpApi, readOnly, 'get_machines', {})) as { machines: { key: string; cpuPercent?: number }[] };
	expect(read.machines.find((m) => m.key === 'mac')?.cpuPercent).toBe(63);

	await page.goto('/machines');
	await expect(card('mac')).toHaveAttribute('data-status', 'ok');
	await expect(card('mac')).toContainText('63 %');
	await expect(card('mac')).toContainText('22/36 GB');
	await expect(card('mac')).toContainText('214 GB');
	await expect(card('github')).toContainText('5/40');
	await expect(card('vm132')).toHaveAttribute('data-status', 'diskLow');
	await expect(card('vm132')).toContainText('Speicherplatz wird knapp');
	await expect(card('vm133')).toContainText('unbekannt');
	await shots('2-gemeldet');
});

test('phone at 200 % text: the filled view stays readable', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/machines');
	await expect(card('mac')).toContainText('63 %');
	await rememberSizes(page);
	await largeText(page, true);
	await waitForStableVisuals(page);
	const found = await largeTextProblems(page);
	// The search field takes its own line instead of cutting its hint off.
	expect((await page.locator('#pipeline-search').boundingBox())!.width).toBeGreaterThan(300);
	// Names that end in "…" or are clipped by their own box.
	const clipped = await page.getByTestId('machines-view').evaluate((view) => [...view.querySelectorAll<HTMLElement>('*')]
		.filter((e) => e.checkVisibility() && !e.closest('.sr-only,[aria-hidden=true]') && getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1)
		.map((e) => e.textContent!.trim().slice(0, 40)));
	if (SHOTS) {
		await page.setViewportSize({ width: 390, height: await page.evaluate(() => document.documentElement.scrollHeight) });
		await waitForStableVisuals(page);
		await page.screenshot({ path: `${SHOTS}/7-gross-390-hell-ganz.png`, animations: 'disabled' });
	}
	await largeText(page, false);
	expect({ ...found, clipped }).toEqual({ cut: [], loose: [], tabs: [], broken: [], overflowX: 0, wide: [], fixed: [], nav: [], clipped: [] });
});

test('tapping a project or a machine narrows the list and can be undone', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/machines');
	await page.getByTestId('flow-target').filter({ hasText: 'Mac' }).click();
	await expect(page.getByTestId('machine-job')).toHaveCount(2);
	await expect(job(cards.pump.title)).toContainText('wartet');
	await shots('3-mac-gewaehlt');
	await page.getByRole('button', { name: 'Alle anzeigen' }).click();
	await page.getByTestId('flow-source').filter({ hasText: 'Sommerfest' }).click();
	await expect(page.getByTestId('machine-job')).toHaveCount(2);
	await job(cards.stage.title).click();
	await expect(page.getByTestId('pipeline-detail')).toBeVisible();
});

test('the old address leads to the new view and the stations of the old page are still there', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/pipeline');
	await expect(page).toHaveURL(/\/machines$/);
	for (const stage of ['ready', 'work', 'waiting', 'test', 'review', 'merge', 'release', 'use']) await expect(page.getByTestId(`pipeline-stage-${stage}`)).toBeVisible();
	await page.getByTestId('pipeline-stage-ready').getByRole('button').click();
	await expect(page.getByTestId('pipeline-detail')).toContainText(cards.pump.title);
	await shots('4-station-bereit');
});

test('while it loads there are placeholders, nothing claims to be empty', async () => {
	await page.route('**/v1/machines*', () => new Promise(() => {}));
	await page.goto('/machines');
	await expect(page.getByTestId('pipeline-loading')).toBeVisible();
	await expect(page.getByTestId('machines-empty')).toHaveCount(0);
	await shots('6-laden');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a failed load says so and offers a way out', async () => {
	await page.route('**/v1/machines*', (route) => route.fulfill({ status: 500, body: '{}' }));
	await page.goto('/machines');
	await expect(page.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible();
	await expect(page.getByTestId('flow-target')).toHaveCount(0);
	await expect(page.getByTestId('machine-jobs')).not.toContainText('vm132');
	// Also work waiting for a place names no machine by its internal key.
	await expect(page.getByTestId('machine-jobs')).not.toContainText(/\bmac\b/);
	await shots('5-fehler');
	await page.unroute('**/v1/machines*');
	await page.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(card('mac')).toContainText('63 %');
});

test('a running test run or review counts as running; only real place-waiting reads as waiting for a place', async () => {
	// The report is limited to one write per 5 seconds.
	await expect(async () => {
		await call('put', '/v1/seats', {
			header: { ampel: 'gruen' },
			seats: [
				{ id: 'claude-1', kind: 'claude', state: 'running', since: ago(72), machine: 'mac', ...entry('beds') },
				{ id: 'codex-1', kind: 'codex', state: 'running', since: ago(9), machine: 'github', ...entry('recipes') }
			],
			queue: [
				{ id: 'r1', type: 'rechenlauf', since: ago(95), machine: 'vm133', ...entry('boxes') },
				{ id: 'p1', type: 'pruefung', reviewer: 'codex', since: ago(84), machine: 'vm132', ...entry('stage') },
				{ id: 'w1', type: 'wartet', since: ago(50), machine: 'vm132', reason: 'Welche Farbe soll die Bühne haben?', ...entry('choir') },
				{ id: 'q1', type: 'folge', since: ago(20), machine: 'mac', ...entry('pump') },
				{ id: 'q2', type: 'folge', since: ago(4), ...entry('list') }
			]
		});
	}).toPass({ timeout: 15_000, intervals: [1000] });
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/machines');
	await expect(figure('working')).toHaveAttribute('data-count', '4');
	await expect(figure('waiting')).toHaveAttribute('data-count', '2');
	for (const [key, name] of [['boxes', 'VM133'], ['stage', 'VM132']] as const) {
		await expect(job(cards[key].title)).toContainText(name);
		await expect(job(cards[key].title)).not.toContainText('wartet');
	}
	// Waiting on a person is no waiting for a place, even with a machine named.
	await expect(job(cards.choir.title)).toHaveCount(0);
	await expect(page.getByTestId('flow-target').filter({ hasText: 'VM132' })).not.toContainText('wartet');
	await shots('8-laeufe');
	for (const [stage, title] of [['ready', cards.pump.title], ['test', cards.boxes.title], ['review', cards.stage.title], ['waiting', cards.choir.title]] as const) {
		await page.getByTestId(`pipeline-stage-${stage}`).getByRole('button').click();
		await expect(page.getByTestId('pipeline-detail')).toContainText(title);
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('pipeline-detail')).toHaveCount(0);
	}
});

test('idle projects stay out of the picture; one key shows and hides them, a chosen one stays (card E75AC633)', async () => {
	const report = async (seats: unknown[], queue: unknown[]) => expect(async () => {
		await call('put', '/v1/seats', { header: { ampel: 'gruen' }, seats, queue });
	}).toPass({ timeout: 15_000, intervals: [1000] });
	const source = (name: string) => page.getByTestId('flow-source').filter({ hasText: name });
	const showAll = (count: number) => page.getByRole('button', { name: `Alle Projekte zeigen (${count})` });
	const showActive = page.getByRole('button', { name: 'Nur aktive Projekte zeigen' });
	// Left over from the test before: four projects run or wait for a place, "Chorprobe" only waits for a person.
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/machines');
	await expect(source('Gartenplanung')).toBeVisible();
	await expect(page.getByTestId('flow-source')).toHaveCount(4);
	await expect(source('Chorprobe')).toHaveCount(0);
	await shots('9-nur-aktive');
	// "Wartet auf mich" never hides the project that waits, even though nothing of it runs or waits for a place.
	const mine = page.getByRole('button', { name: 'Wartet auf mich' });
	await mine.click();
	await expect(source('Chorprobe')).toBeVisible();
	await expect(page.getByTestId('flow-source')).toHaveCount(1);
	await expect(page.locator('[data-slot="flow-map"]')).not.toContainText('Gerade ist kein Projekt aktiv.');
	await expect(page.getByRole('button', { name: /Projekte zeigen/ })).toHaveCount(0);
	await shots('13-wartet-auf-mich');
	await mine.click();
	await expect(page.getByTestId('flow-source')).toHaveCount(4);
	const numbers = () => page.locator('[data-testid^="figure-"], [data-testid^="pipeline-stage-"], [data-testid="pipeline-mine"]').allInnerTexts();
	const before = await numbers();
	await showAll(5).click();
	await expect(page.getByTestId('flow-source')).toHaveCount(5);
	expect(await numbers()).toEqual(before);
	await shots('10-alle');
	await showActive.click();
	await expect(page.getByTestId('flow-source')).toHaveCount(4);
	// A chosen idle project stays when the others are hidden again.
	await showAll(5).click();
	await source('Chorprobe').click();
	await expect(source('Chorprobe')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('flow-source')).toHaveCount(5);
	await expect(page.getByRole('button', { name: /Projekte zeigen/ })).toHaveCount(0);
	await shots('12-gewaehlt');
	await page.getByRole('button', { name: 'Alle anzeigen' }).click();
	await showActive.click();
	await expect(page.getByTestId('flow-source')).toHaveCount(4);
	// The chosen project stays while the page is open, even when its work ends and the report no longer names it.
	await source('Kochbuch').click();
	await report(
		[{ id: 'claude-1', kind: 'claude', state: 'running', since: ago(72), machine: 'mac', ...entry('beds') }],
		[{ id: 'w1', type: 'wartet', since: ago(50), reason: 'Welche Farbe soll die Bühne haben?', ...entry('choir') }]
	);
	await expect(figure('working')).toHaveAttribute('data-count', '1', { timeout: 75_000 });
	await expect(source('Kochbuch')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('flow-source')).toHaveCount(2);
	await expect(page.getByTestId('machine-jobs')).toContainText('Hier läuft und wartet gerade nichts.');
	await page.getByRole('button', { name: 'Alle anzeigen' }).click();
	await expect(page.getByTestId('flow-source')).toHaveCount(1);
	// Nothing runs at all: no project on the left, the machines stay, the others are one key away.
	await report([], [
		{ id: 'w1', type: 'wartet', since: ago(50), reason: 'Welche Farbe soll die Bühne haben?', ...entry('choir') },
		{ id: 'w2', type: 'wartet', since: ago(40), reason: 'Wer bringt die Bänke?', ...entry('stage') }
	]);
	await page.goto('/machines');
	await expect(figure('working')).toHaveAttribute('data-count', '0');
	await expect(showAll(2)).toBeVisible();
	await expect(page.getByTestId('flow-source')).toHaveCount(0);
	await expect(page.getByTestId('flow-target')).toHaveCount(4);
	await expect(page.locator('[data-slot="flow-map"]')).toContainText('Gerade ist kein Projekt aktiv.');
	await shots('11-nichts-laeuft');
	await showAll(2).click();
	await expect(page.getByTestId('flow-source')).toHaveCount(2);
	// The filter stays on when the last waiting entry goes: the picture names that, not "no project active".
	await page.getByRole('button', { name: 'Wartet auf mich' }).click();
	await report([], []);
	await expect(page.locator('[data-slot="flow-map"]')).toContainText('Gerade wartet kein Projekt auf dich.', { timeout: 75_000 });
});
