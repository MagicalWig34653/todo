import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Card 0923C344: "Denksekunde" when opening any PWA sub page. Measures click → content on screen (no placeholder, no busy
// marker) for every area on a phone with a realistic network (API 120 ms late, throttled CPU) and demands the first visit of
// every page to be on screen within BUDGET_MS of the tap. Writes nav-<label>.json to PERF_OUT.
//   scripts/web-check.sh nav-denksekunde        (PERF_LABEL=before|after)
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
const OUT = process.env.PERF_OUT ?? join(tmpdir(), 'todolino-perf');
const LABEL = process.env.PERF_LABEL ?? 'run';
const API_LATENCY_MS = Number(process.env.API_LATENCY_MS ?? 120);
/** Tap → page content on screen. API 120 ms + one render is the floor; anything above that is the app thinking. */
const BUDGET_MS = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let page: Page;

/** In the page: tap the element, then report when `main` is free of placeholders/busy markers and shows text. */
async function tapAndMeasure(p: Page, selector: string): Promise<number> {
	return p.evaluate(
		(selector) =>
			new Promise<number>((resolve) => {
				const el = document.querySelector<HTMLElement>(selector)!;
				const before = document.querySelector('main')?.innerHTML ?? '';
				const t0 = performance.now();
				el.click();
				const step = () => {
					const main = document.querySelector('main');
					const busy = main?.querySelector('[aria-busy="true"], [data-testid="view-loading"], [data-testid="project-loading"], [data-testid="card-skeleton"]');
					const text = (main?.textContent ?? '').trim();
					if (main && !busy && text.length > 10 && main.innerHTML !== before) return resolve(Math.round(performance.now() - t0));
					if (performance.now() - t0 > 8000) return resolve(8000);
					requestAnimationFrame(step);
				};
				requestAnimationFrame(step);
			}),
		selector
	);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Denk Person');
	const first = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Planung' } })).json();
	for (const [title, at] of [['Heute fällig', Date.now() + 3600_000], ['Nächste Woche', Date.now() + 5 * 86400_000]] as const) {
		const id = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: first.id, title } })).json()).id;
		await page.request.put(`/v1/planning/tasks/${id}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: new Date(at).toISOString() } });
	}
	for (const name of ['Gartenhaus', 'Steuer']) {
		const p = await (await page.request.post('/v1/projects', { ...json, data: { name } })).json();
		for (let i = 1; i <= 12; i++) await page.request.post('/v1/tasks', { ...json, data: { projectID: p.id, title: `${name} Karte ${i}` } });
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

test('project, its tabs and settings pages open within the budget (desktop)', async () => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	await expect(page.getByTestId('area-projects')).toBeVisible();
	await page.getByTestId('area-projects').click();
	await expect(page.locator('#main-nav [data-testid="project-item"]').first()).toBeVisible();
	await sleep(1500);
	const result: Record<string, number> = {};
	const steps: [string, string][] = [
		['project Gartenhaus', '#main-nav [data-testid="project-item"] button'],
		['project tab overview', '[data-testid="project-tab-overview"]'],
		['settings', '[data-testid="sidebar-account"] button'],
	];
	for (const [name, sel] of steps) {
		if (!(await page.locator(sel).count())) { console.log(`MISSING ${name} ${sel}`); continue; }
		result[name] = await tapAndMeasure(page, sel);
		await sleep(600);
	}
	for (const id of ['connections', 'agents', 'teams']) {
		const sel = `[data-testid="settings-link-${id}"]`;
		if (await page.locator(sel).count()) {
			result[`settings ${id}`] = await tapAndMeasure(page, sel);
			await sleep(600);
		}
	}
	mkdirSync(OUT, { recursive: true });
	writeFileSync(join(OUT, `nav2-${LABEL}.json`), JSON.stringify(result, null, 2));
	console.log(`NAV2 ${LABEL} ${JSON.stringify(result)}`);
	for (const [name, ms] of Object.entries(result)) expect(ms, `${name}: tap → content`).toBeLessThan(BUDGET_MS);
});

test('every area opens within the budget on a phone with a realistic network', async () => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 390, height: 844 });
	if (process.env.LOG_REQ) page.on('requestfinished', async (r) => { if (r.url().includes('/v1/') && !/sync\/|events/.test(r.url())) { const t = r.timing(); console.log(`REQ ${new URL(r.url()).pathname} ${Math.round(t.responseEnd - t.requestStart)}ms`); } });
	await page.route('**/v1/**', async (route) => {
		if (/\/v1\/(sync\/(wait|head)|events)/.test(route.request().url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(API_LATENCY_MS);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
	await page.goto('/for-you');
	await expect(page.getByTestId('tab-forYou')).toBeVisible();
	await sleep(1500); // let the start settle (idle prefetch and first reads)

	const result: Record<string, number> = {};
	for (const [name, tab] of [['tasks', 'tab-tasks'], ['projects', 'tab-projects'], ['search', 'tab-search'], ['forYou', 'tab-forYou'], ['tasks again', 'tab-tasks'], ['projects again', 'tab-projects']] as const) {
		console.log(`TAP ${name}`);
		result[name] = await tapAndMeasure(page, `[data-testid="${tab}"]`);
		await sleep(600);
	}
	mkdirSync(OUT, { recursive: true });
	writeFileSync(join(OUT, `nav-${LABEL}.json`), JSON.stringify(result, null, 2));
	console.log(`NAV ${LABEL} ${JSON.stringify(result)}`);
	for (const [name, ms] of Object.entries(result)) expect(ms, `${name}: tap → content`).toBeLessThan(BUDGET_MS);
});

/** Tap, then the time until `item` is on screen (no placeholder before it counts as "shown"). Also reports whether a placeholder was visible. */
async function tapUntilListed(p: Page, tap: string, item: string): Promise<{ ms: number; placeholder: boolean }> {
	return p.evaluate(
		([tap, item]) =>
			new Promise<{ ms: number; placeholder: boolean }>((resolve) => {
				const t0 = performance.now();
				document.querySelector<HTMLElement>(tap)!.click();
				let placeholder = false;
				const step = () => {
					if (document.querySelector('[data-testid="planning-loading"]')) placeholder = true;
					if (document.querySelector(item)) return resolve({ ms: Math.round(performance.now() - t0), placeholder });
					if (performance.now() - t0 > 8000) return resolve({ ms: 8000, placeholder });
					requestAnimationFrame(step);
				};
				requestAnimationFrame(step);
			}),
		[tap, item]
	);
}

// The "Denksekunde": switching between "Heute", "Anstehend" and "Als Nächstes" threw the shown list away and waited for the
// server again, so every revisit was an empty page for a full round trip (API 400 ms late here). A list seen before must be
// on screen in the very next frames; the fresh answer then replaces it in the background.
test('a task segment seen before is on screen at once when it is opened again', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.route('**/v1/**', async (route) => {
		if (/\/v1\/(sync\/(wait|head)|events)/.test(route.request().url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(400);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
	await page.goto('/tasks');
	await expect(page.getByTestId('planning-item').first()).toBeVisible();
	await page.getByTestId('tasks-segment-upcoming').click();
	await expect(page.getByTestId('planning-item').first()).toBeVisible();
	const result: Record<string, { ms: number; placeholder: boolean }> = {};
	result['Heute, wieder'] = await tapUntilListed(page, '[data-testid="tasks-segment-today"]', '[data-testid="planning-item"]');
	await sleep(1200);
	result['Anstehend, wieder'] = await tapUntilListed(page, '[data-testid="tasks-segment-upcoming"]', '[data-testid="planning-item"]');
	mkdirSync(OUT, { recursive: true });
	writeFileSync(join(OUT, `nav-segments-${LABEL}.json`), JSON.stringify(result, null, 2));
	console.log(`NAVSEG ${LABEL} ${JSON.stringify(result)}`);
	for (const [name, r] of Object.entries(result)) {
		expect(r.ms, `${name}: tap → list`).toBeLessThan(100);
		expect(r.placeholder, `${name}: placeholder shown`).toBe(false);
	}
});
