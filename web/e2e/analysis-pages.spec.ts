import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

// Costs, activity, calendar, planning, milestones and dependencies in design v2 (card 06072E95). Needs a fresh backend:
//   scripts/web-check.sh analysis-pages
// Pictures (hellgrau and dunkel, phone and desktop) only with E2E_SHOT_DIR=<folder>.
test.describe.configure({ mode: 'serial' });

const SHOT_DIR = process.env.E2E_SHOT_DIR;
const SIZES = [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]] as const;
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';

async function send<T>(method: 'post' | 'put' | 'patch', path: string, data: unknown): Promise<T> {
	const r = await page.request[method](path, { ...json, data });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json().catch(() => ({}))) as T;
}
/** Local date and time `days` from today, as the API takes it. */
const at = (days: number, hour: number) => {
	const d = new Date();
	d.setDate(d.getDate() + days);
	d.setHours(hour, 0, 0, 0);
	return d.toISOString().replace(/\.\d+Z$/, 'Z');
};

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Jonas Berger');
	await page.clock.setFixedTime(new Date(at(0, 9)));
	projectID = (await send<{ id: string }>('post', '/v1/projects', { name: 'Hofladen-Webshop' })).id;
	const ids: string[] = [];
	for (const title of ['Sortiment erfassen', 'Warenkorb bauen', 'Bezahlseite', 'Testbestellungen', 'Freischaltung'])
		ids.push((await send<{ id: string }>('post', '/v1/tasks', { projectID, title })).id);
	const milestone = (await send<{ id: string }>('post', '/v1/planning/milestones', { projectID, title: 'Eröffnung', dueAt: at(18, 12) })).id;
	for (const id of ids.slice(0, 3)) await send('put', `/v1/planning/milestones/${milestone}/tasks/${id}`, {});
	await send('patch', `/v1/tasks/${ids[0]}`, { version: 1, status: 'done' });
	for (let i = 1; i < ids.length; i++) await send('put', `/v1/planning/tasks/${ids[i]}/dependencies`, { prerequisiteID: ids[i - 1] });
	for (const [i, hour] of [[1, 10], [2, 14]] as const) {
		const current = (await (await page.request.get(`/v1/planning/tasks/${ids[i]}`)).json()) as { task: { version: number } };
		await send('patch', `/v1/tasks/${ids[i]}/schedule`, { version: current.task.version, plannedAt: at(0, hour), plannedMinutes: 90 });
	}
	await send('put', `/v1/planning/tasks/${ids[3]}`, { priority: 1, reminders: [], dueAt: at(2, 17), plannedAt: null });
	const rows = [];
	for (let back = 0; back < 14; back++) {
		const day = at(-back, 12).slice(0, 10);
		for (const [sessionKey, model, factor] of [['thread-orchestrator', 'claude-opus-5-5', 1], ['thread-web', 'claude-sonnet-5-5', 0.5]] as const) {
			const n = (v: number) => Math.round(v * factor * (1 + (((back * 7) % 11) - 5) / 12));
			rows.push({ day, sessionKey, model, provider: 'claude', projectID, inputTokens: n(40_000), cacheWriteTokens: n(900_000), cacheReadTokens: n(12_000_000), outputTokens: n(100_000), turns: 120, maxContextTokens: 90_000, commits: 3, cardUpdates: 2 });
		}
	}
	await send('post', '/v1/usage', { rows });
	await page.goto(`/project/${projectID}`);
	await page.getByTestId('display-menu').click();
	await page.getByTestId('mode-management').click();
	await expect(page.getByTestId('project-tabs')).toBeVisible();
});
test.afterAll(async () => {
	await page?.context().close();
});

const PAGES: { name: string; path: () => string; open?: () => Promise<void>; ready: string; catalog: string }[] = [
	{ name: 'kosten', path: () => '/costs', ready: '[data-testid="costs-verdict"]', catalog: '[data-testid="costs-view"] [data-slot="card"]' },
	{ name: 'aktivitaet', path: () => '/activity', ready: '[data-testid="feed-item"]', catalog: '[data-slot="card"] [data-testid="activity-feed"]' },
	{ name: 'kalender', path: () => '/tasks/calendar', ready: '[data-testid="calendar-card"]', catalog: '[data-testid="calendar-view"] [data-slot="segmented"]' },
	{ name: 'planung', path: () => '/tasks/upcoming', ready: '[data-testid="planning-item"]', catalog: '[data-testid="planning-item"]' },
	{ name: 'meilensteine', path: () => `/project/${projectID}`, open: async () => { await page.getByTestId('project-more').click(); await page.getByTestId('milestones-open').click(); }, ready: '[data-testid="milestone"]', catalog: '[data-testid="milestone"] [data-slot="ticks"]' },
	{ name: 'abhaengigkeiten', path: () => `/project/${projectID}/graph`, ready: '[data-testid="graph-node"]', catalog: '[data-testid="graph-node"][data-slot="button"]' }
];

for (const view of PAGES) {
	test(`${view.name}: built from catalog parts, fits phone and desktop`, async () => {
		if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });
		for (const [device, size] of SIZES) {
			await page.setViewportSize(size);
			for (const scheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
				await page.goto(view.path());
				await view.open?.();
				await expect(page.locator(view.ready).first()).toBeVisible();
				await expect(page.locator(view.catalog).first()).toBeVisible();
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${view.name} ${device}`).toBe(true);
				if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/${view.name}-${device}-${scheme === 'light' ? 'hellgrau' : 'dunkel'}.png`, animations: 'disabled', fullPage: true, style: 'nav[aria-label="Hauptnavigation"] { position: static !important; }' });
			}
		}
	});
}
