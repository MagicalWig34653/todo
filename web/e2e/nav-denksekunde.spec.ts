import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test, type Locator, type Page, type Request } from './support/systemprotokolle';
import { forgetPages } from './support/device';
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
const DUE_TASK = 'Überfällige Karte';
const UPCOMING_TASK = 'Nächste Woche';
/** Tap → page content on first visit. API 120 ms + one render is the floor; the margin keeps slow CI machines green. */
const BUDGET_MS = 800;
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
	const now = Date.now();
	// "Heute" includes overdue tasks, so this fixture stays in that segment across the browser's midnight.
	for (const [title, at] of [[DUE_TASK, now - 60_000], [UPCOMING_TASK, now + 5 * 86400_000]] as const) {
		const id = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: first.id, title } })).json()).id;
		const planned = await page.request.put(`/v1/planning/tasks/${id}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: new Date(at).toISOString() } });
		await expect(planned).toBeOK();
	}
	for (const name of ['Gartenhaus', 'Steuer']) {
		const p = await (await page.request.post('/v1/projects', { ...json, data: { name } })).json();
		// The board of the overview lists management projects only.
		const prefs = await (await page.request.get(`/v1/me/project-prefs/${p.id}`)).json();
		await page.request.patch(`/v1/me/project-prefs/${p.id}`, { ...json, data: { revision: prefs.revision, mode: 'management' } });
		for (let i = 1; i <= 12; i++) {
			const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: p.id, title: `${name} Karte ${i}`, description: name === 'Gartenhaus' && i === 7 ? 'Kies drunter, dann Platten.' : '' } })).json();
			if (name === 'Gartenhaus' && i === 3) await page.request.post(`/v1/tasks/${task.id}/questions`, { ...json, data: { prompt: 'Welche Farbe soll die Tür haben?', options: ['Rot', 'Blau'], agentName: 'Claude Code' } });
			if (name === 'Gartenhaus' && i === 4) await page.request.post(`/v1/tasks/${task.id}/review`, { ...json, data: { summary: 'Dach ist gedeckt und dicht.', agentName: 'Claude Code' } });
		}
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

// The "Denksekunde": switching between "Heute", "Anstehend" and "Als Nächstes" threw the shown list away and waited for the
// server again, so every revisit was an empty page for a full round trip (API 400 ms late here). A list seen before must be
// on screen in the very next frames; the fresh answer then replaces it in the background.
test('a task segment seen before is on screen at once when it is opened again', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await slowApi(page, SEEN_LATENCY_MS);
	await page.goto('/tasks');
	const items = page.getByTestId('planning-item');
	await expect(items.getByText(DUE_TASK, { exact: true })).toBeVisible();
	await page.getByTestId('tasks-segment-upcoming').click();
	await expect(items.getByText(UPCOMING_TASK, { exact: true })).toBeVisible();
	const result = {
		'Heute, wieder': await tapUntilText(page, page.getByTestId('tasks-segment-today'), '[data-testid="planning-item"]', DUE_TASK),
		'Anstehend, wieder': await tapUntilText(page, page.getByTestId('tasks-segment-upcoming'), '[data-testid="planning-item"]', UPCOMING_TASK)
	};
	mkdirSync(OUT, { recursive: true });
	writeFileSync(join(OUT, `nav-segments-${LABEL}.json`), JSON.stringify(result, null, 2));
	console.log(`NAVSEG ${LABEL} ${JSON.stringify(result)}`);
	for (const [name, r] of Object.entries(result)) {
		expect(r.ms, `${name}: tap → list`).toBeLessThan(SEEN_BUDGET_MS);
		expect(r.placeholder, `${name}: placeholder shown`).toBe(false);
	}
});

// ---------------------------------------------------------------------------------------------------------------------
// Every sub page of card 0923C344 (Board, Jetzt, Fragen, Reviews, Projekt, Karte): first visit and visit again, with the
// API 400 ms late. A page seen before must show its content without waiting for the server and without a placeholder.
const SEEN_LATENCY_MS = 400;
/** Anything that waited for the server needs at least SEEN_LATENCY_MS; the margin keeps slow CI machines green (locally 9–42 ms). */
const SEEN_BUDGET_MS = 250;
const PLACEHOLDERS = '[data-testid="view-loading"], [data-testid="project-loading"], [data-testid="cc-loading"], [data-testid="now-loading"], [data-testid="card-loading"], [data-testid="card-skeleton"], [data-testid="planning-loading"], [data-testid="brain-view"] p[role="status"], [data-testid="costs-loading"], [data-testid="seats-loading"]';

/** Tap the element, then the time until `selector` with `text` is on screen; `placeholder` = a skeleton/loading text came before it. */
async function tapUntilText(p: Page, tap: Locator, selector: string, text: string): Promise<{ ms: number; placeholder: boolean }> {
	await expect(tap).toBeVisible();
	const handle = await tap.elementHandle();
	return p.evaluate(
		([el, selector, text, placeholders]) =>
			new Promise<{ ms: number; placeholder: boolean }>((resolve) => {
				const t0 = performance.now();
				let placeholder = false;
				const step = () => {
					// Only what the person can see counts: `.skeleton-wait` keeps a placeholder invisible for the first 150 ms.
					if ([...document.querySelectorAll(placeholders as string)].some((n) => getComputedStyle(n).opacity !== '0')) placeholder = true;
					const found = [...document.querySelectorAll(selector as string)].some((n) => n.getClientRects().length > 0 && n.textContent?.includes(text as string));
					if (found) return resolve({ ms: Math.round(performance.now() - t0), placeholder });
					if (performance.now() - t0 > 8000) return resolve({ ms: 8000, placeholder });
					requestAnimationFrame(step);
				};
				(el as HTMLElement).click();
				step();
			}),
		[handle, selector, text, PLACEHOLDERS] as const
	);
}

async function slowApi(p: Page, ms: number) {
	await p.unrouteAll({ behavior: 'ignoreErrors' });
	await p.route('**/v1/**', async (route) => {
		if (/\/v1\/(sync\/(wait|head)|events)/.test(route.request().url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(ms);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
}

for (const [width, height] of [[390, 844], [1280, 800]] as const) {
	test(`Übersicht, Jetzt, Projekt und Karte are on screen at once when seen before (${width} px)`, async () => {
		test.setTimeout(180_000);
		const wide = width >= 1000;
		await page.setViewportSize({ width, height });
		const writes: string[] = [];
		const logWrite = (r: Request) => void (r.method() !== 'GET' && r.url().includes('/v1/') && writes.push(`${r.method()} ${new URL(r.url()).pathname}`));
		page.on('request', logWrite);
		await slowApi(page, SEEN_LATENCY_MS);
		await page.goto('/for-you');
		await expect(page.getByTestId('for-you-more')).toBeVisible();

		const home = () => (wide ? page.getByTestId('area-forYou') : page.getByTestId('tab-forYou')).click();
		const project = () => (wide ? page.locator('#main-nav [data-testid="project-item"]', { hasText: 'Gartenhaus' }).locator('button').first() : page.locator('main [data-testid="project-item"]', { hasText: 'Gartenhaus' }).locator('button').first());
		const toProjects = async () => {
			await (wide ? page.getByTestId('area-projects') : page.getByTestId('tab-projects')).click();
			await expect(project()).toBeVisible();
		};
		const moreLink = page.locator('main a[href="/activity"]').first();
		const openOverviewHome = async () => {
			await home();
			await expect(page.getByTestId('for-you-more')).toBeVisible();
			if (!(await moreLink.isVisible())) await page.getByTestId('for-you-more').locator('summary, button').first().click();
		};
		const settle = () => sleep(SEEN_LATENCY_MS * 3);

		const result: Record<string, { ms: number; placeholder: boolean }> = {};
		for (const visit of ['erst', 'wieder']) {
			await home();
			await settle();
			result[`Übersicht ${visit}`] = await tapUntilText(page, wide ? page.getByTestId('area-home') : page.getByTestId('tab-home'), '[data-testid="dashboard"]', 'Gartenhaus');
			await settle();
			await home();
			await settle();
			result[`Jetzt ${visit}`] = await tapUntilText(page, wide ? page.getByTestId('area-now') : page.getByTestId('tab-now'), '[data-testid="now-view"]', 'Gartenhaus');
			await settle();
			await toProjects();
			await settle();
			result[`Projekt ${visit}`] = await tapUntilText(page, project(), 'main', 'Gartenhaus Karte 7');
			await settle();
			result[`Karte ${visit}`] = await tapUntilText(page, page.locator('main').getByText('Gartenhaus Karte 7', { exact: true }).first(), '[role="dialog"]', 'Kies drunter');
			await settle();
			await page.keyboard.press('Escape');
			await expect(page.getByRole('dialog')).toHaveCount(0);
			await settle();
			result[`Für dich ${visit}`] = await tapUntilText(page, wide ? page.getByTestId('area-forYou') : page.getByTestId('tab-forYou'), '[data-testid="needs-you"]', 'Welche Farbe');
			for (const [name, href, marker] of [
				['Aktivität', '/activity', '[data-testid="activity-feed"]:has([data-testid="feed-item"])'],
				['Kosten', '/costs', '[data-testid="costs-view"]:not(:has([data-testid="costs-loading"]))'],
				['Brain', '/brain', '[data-testid="brain-view"]:not(:has(p[role="status"]))']
			] as const) {
				await openOverviewHome();
				await settle();
				// "Brain" is only linked with a brain connection: a link of our own that routes like the app does (`navigate.ts`).
				if (href === '/brain')
					await page.evaluate(() => {
						const a = Object.assign(document.createElement('a'), { href: '/brain', textContent: 'Brain' });
						a.onclick = (e) => {
							e.preventDefault();
							e.stopPropagation();
							history.pushState({}, '', '/brain');
							dispatchEvent(new PopStateEvent('popstate'));
						};
						document.querySelector('main')!.prepend(a);
					});
				result[`${name} ${visit}`] = await tapUntilText(page, page.locator(`main a[href="${href}"]`).first(), marker, '');
				await settle();
			}
		}
		page.off('request', logWrite);
		mkdirSync(OUT, { recursive: true });
		writeFileSync(join(OUT, `nav-pages-${width}-${LABEL}.json`), JSON.stringify({ result, writes }, null, 2));
		console.log(`NAVPAGES ${width} ${LABEL} ${JSON.stringify(result)}`);
		console.log(`NAVWRITES ${width} ${JSON.stringify([...new Set(writes)])}`);
		for (const [name, r] of Object.entries(result).filter(([n]) => n.endsWith('wieder'))) {
			expect.soft(r.ms, `${name}: tap → content`).toBeLessThan(SEEN_BUDGET_MS);
			expect.soft(r.placeholder, `${name}: placeholder shown`).toBe(false);
		}
	});
}

// ---- what is kept from the last visit never wins over the truth (card 0923C344, flicker card 82DC34E0) ----------------

/** Watches every frame: was `text` inside `selector` on screen at any time? */
const watch = (p: Page, selector: string, text: string) =>
	p.evaluate(
		([selector, text]) => {
			const w = window as unknown as { seenOld: boolean };
			w.seenOld = false;
			const step = () => {
				if ([...document.querySelectorAll(selector)].some((n) => n.textContent?.includes(text))) w.seenOld = true;
				requestAnimationFrame(step);
			};
			step();
		},
		[selector, text] as const
	);
const wasSeen = (p: Page) => p.evaluate(() => (window as unknown as { seenOld: boolean }).seenOld);

const openProject = async (name: string) => {
	await page.getByTestId('area-projects').click();
	await page.locator('#main-nav [data-testid="project-item"]', { hasText: name }).locator('button').first().click();
};

test('after an own change the kept page is not played back (answered question stays gone)', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await slowApi(page, SEEN_LATENCY_MS);
	await page.goto('/for-you');
	await openProject('Gartenhaus');
	await page.getByTestId('project-tab-overview').click();
	await page.getByTestId('cc-section-questions').click();
	await expect(page.getByTestId('cc-questions')).toContainText('Welche Farbe');
	await page.getByTestId('area-forYou').click();
	const need = page.getByTestId('needs-card').filter({ hasText: 'Welche Farbe' });
	await need.getByRole('button', { name: 'Rot', exact: true }).click();
	await expect(page.getByTestId('needs-card').filter({ hasText: 'Welche Farbe' })).toHaveCount(0, { timeout: 15_000 });
	await sleep(SEEN_LATENCY_MS * 4);
	await openProject('Gartenhaus');
	await page.getByTestId('project-tab-overview').click();
	await watch(page, '[data-testid="cc-questions"]', 'Welche Farbe');
	await page.getByTestId('cc-section-questions').click();
	await sleep(SEEN_LATENCY_MS * 3);
	expect(await wasSeen(page), 'the answered question came back from the kept answer').toBe(false);
});

test('a failed or aborted reload keeps the page seen before and says so; the next answer replaces it', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await slowApi(page, 100);
	await page.goto('/for-you');
	await openProject('Steuer');
	await expect(page.locator('main')).toContainText('Steuer Karte 2');
	await openProject('Gartenhaus');
	// Somebody else renames a card, then the connection breaks.
	const projects = await (await page.request.get('/v1/projects')).json();
	const steuer = (projects.items ?? projects).find((p: { name: string }) => p.name === 'Steuer').id;
	const tasks = await (await page.request.get(`/v1/tasks?projectID=${steuer}`)).json();
	const card = (tasks.items ?? tasks).find((t: { title: string }) => t.title === 'Steuer Karte 2');
	expect((await page.request.patch(`/v1/tasks/${card.id}`, { ...json, data: { title: 'Steuer Belege neu', version: card.version } })).ok()).toBe(true);
	await page.route('**/v1/tasks?**', (route) => route.abort());
	await openProject('Steuer');
	await expect(page.locator('main')).toContainText('Steuer Karte 2');
	await expect(page.getByTestId('notice')).toBeVisible();
	await page.unroute('**/v1/tasks?**');
	await openProject('Gartenhaus');
	await openProject('Steuer');
	await expect(page.locator('main')).toContainText('Steuer Belege neu');
	await expect(page.locator('main').getByText('Steuer Karte 2', { exact: true })).toHaveCount(0);
});

test('a card that is gone does not stay on screen from the last visit', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await slowApi(page, 300);
	await page.goto('/for-you');
	await openProject('Gartenhaus');
	const open = () => page.locator('main').getByText('Gartenhaus Karte 7', { exact: true }).first().click();
	await open();
	await expect(page.getByRole('dialog')).toContainText('Kies drunter');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	// The window's own reads are done: one still on its way from before the deletion would be joined by the next opening.
	await page.waitForTimeout(2_000);
	const projects = await (await page.request.get('/v1/projects')).json();
	const garden = (projects.items ?? projects).find((p: { name: string }) => p.name === 'Gartenhaus').id;
	const tasks = await (await page.request.get(`/v1/tasks?projectID=${garden}`)).json();
	const card = (tasks.items ?? tasks).find((t: { title: string }) => t.title === 'Gartenhaus Karte 7');
	// Another client deletes it; the open page has not heard of it yet (live updates held back).
	await page.route(/\/v1\/(sync|events)/, (route) => route.abort());
	expect((await page.request.delete(`/v1/tasks/${card.id}`, json)).ok()).toBe(true);
	const log: string[] = [];
	page.on('response', (r) => r.url().includes('/v1/') && log.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`));
	page.on('request', (r) => r.url().includes('/v1/') && log.push(`> ${new URL(r.url()).pathname}`));
	await open();
	await expect(page.getByTestId('card-error')).toBeVisible().finally(() => console.log('DBG', card.id, JSON.stringify(log)));
});

// First visit (card 0923C344): pointing at the entry starts its reads, so the click finds the answer already there. The
// control without pointing must wait for the server (API 400 ms late), or the budget proves nothing.
test('"Für dich" opened for the first time is on screen at once after pointing at its entry', async () => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1280, height: 900 });
	await slowApi(page, SEEN_LATENCY_MS);
	const visit = async (point: boolean) => {
		// A device that has not seen the page: the last state kept on the device (card 2ECC9F8C) goes, then a fresh load.
		await forgetPages(page);
		await page.goto('/tasks');
		await expect(page.getByTestId('area-forYou')).toBeVisible();
		await sleep(SEEN_LATENCY_MS * 3);
		if (point) {
			await page.getByTestId('area-forYou').hover();
			await sleep(SEEN_LATENCY_MS * 2);
		}
		return tapUntilText(page, page.getByTestId('area-forYou'), '[data-testid="for-you-more"]', '');
	};
	const without = await visit(false);
	const pointed = await visit(true);
	mkdirSync(OUT, { recursive: true });
	writeFileSync(join(OUT, `nav-first-visit-${LABEL}.json`), JSON.stringify({ without, pointed }, null, 2));
	console.log(`NAVFIRST ${LABEL} ${JSON.stringify({ without, pointed })}`);
	expect(without.ms, 'control: first visit without pointing waits for the server').toBeGreaterThanOrEqual(SEEN_LATENCY_MS);
	expect(pointed.ms, 'first visit after pointing').toBeLessThan(SEEN_BUDGET_MS);
	expect(pointed.placeholder, 'placeholder shown').toBe(false);
});
