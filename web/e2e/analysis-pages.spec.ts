import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';
import { openDisplay } from './support/project';

// Costs, activity, calendar, planning, milestones and dependencies in design v2 (card 06072E95). Needs a fresh backend:
//   scripts/web-check.sh analysis-pages
// Pictures (hellgrau and dunkel, phone, tablet and desktop) only with E2E_SHOT_DIR=<folder> (CI: E2E_PICTURES).
test.describe.configure({ mode: 'serial' });

const SHOT_DIR = process.env.E2E_SHOT_DIR ?? process.env.E2E_PICTURES;
const SIZES = [['desktop', { width: 1280, height: 860 }], ['tablet', { width: 768, height: 1024 }], ['phone', { width: 390, height: 844 }]] as const;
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
	await openDisplay(page);
	await page.getByTestId('mode-management').click();
	await expect(page.getByTestId('view-switch')).toBeVisible();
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

/** Width that a region hides to the right; 0 when everything is in view. */
const hidden = (testid: string) => page.getByTestId(testid).evaluate((el) => el.scrollWidth - el.clientWidth);
const shot = async (name: string) => {
	if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });
	if (SHOT_DIR) await page.screenshot({ path: `${SHOT_DIR}/${name}.png`, animations: 'disabled' });
};

for (const path of ['/costs', '/activity']) {
	test(`${path}: the heading stays on one line on a tablet`, async () => {
		await page.setViewportSize({ width: 768, height: 1024 });
		await page.goto(path);
		const heading = page.getByTestId('view-heading');
		await expect(heading).toBeVisible();
		await expect.poll(() => heading.evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))).toBeLessThan(1.5);
	});
}

/** Titles, deadline marks and warnings of the month that are cut off inside their day. */
const clipped = () => page.getByTestId('calendar-month').evaluate((el) =>
	[...el.querySelectorAll('[data-testid="calendar-card"] > span:first-child, [data-testid="calendar-due"], [data-testid="calendar-conflict"] > span')].filter((n) => n.scrollWidth > n.clientWidth).map((n) => n.textContent?.trim()));

test('kalender: the week stays a week beside the sidebar, the month names everything', async () => {
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	const widths = [...SIZES, ['small', { width: 1024, height: 768 }] as const];
	for (const [device, size] of widths) {
		await page.setViewportSize(size);
		await page.goto('/tasks/calendar');
		await expect(page.getByTestId('calendar-card').first()).toBeVisible();
		// The phone shows one day with the seven days to tap, every wider screen the week.
		await expect(page.getByTestId(device === 'phone' ? 'calendar-day-pick' : 'calendar-day-head'), device).toHaveCount(7);
		// Where seven columns do not fit, the week scrolls sideways and says so.
		await expect(page.getByTestId('calendar-scroll-hint'), device).toHaveCount(device === 'tablet' ? 1 : 0);
		if (device !== 'tablet') await expect.poll(() => hidden('calendar-week'), device).toBe(0);
		expect(await page.getByText('Ganztägig', { exact: true }).evaluate((e) => e.scrollWidth - e.clientWidth), device).toBeLessThanOrEqual(0);
		await expect(page.getByTestId('calendar-sidebar')).toContainText(/Fällig \d{2}\.\d{2}\./);
		await shot(`kalender-${device}-hellgrau`);
		await page.getByTestId('calendar-view').getByRole('button', { name: 'Monat', exact: true }).click();
		await expect(page.getByTestId('calendar-month-cell').filter({ has: page.getByTestId('calendar-card') }).first()).toBeVisible();
		await expect.poll(() => hidden('calendar-month'), device).toBe(0);
		await expect.poll(clipped, device).toEqual([]);
		await shot(`kalender-monat-${device}-hellgrau`);
	}
});

/** Adds a few planned cards around today (same month), so the month has something to show. */
async function fillMonth() {
	const today = new Date();
	const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
	for (const [offset, title] of [[-9, 'Produktfotos machen'], [-4, 'Versandkosten prüfen'], [-1, 'Impressum ergänzen'], [0, 'Lieferanten anrufen'], [2, 'Newsletter schreiben'], [5, 'Regale auffüllen']] as const) {
		const day = today.getDate() + offset;
		if (day < 1 || day > last) continue;
		const { id } = await send<{ id: string }>('post', '/v1/tasks', { projectID, title });
		const current = (await (await page.request.get(`/v1/planning/tasks/${id}`)).json()) as { task: { version: number } };
		await send('patch', `/v1/tasks/${id}/schedule`, { version: current.task.version, plannedAt: at(offset, 11), plannedMinutes: 60 });
	}
}
const todayCell = () => page.getByTestId('calendar-month-cell').filter({ has: page.locator('[aria-current="date"]') });
const openMonth = () => page.getByTestId('calendar-view').getByRole('button', { name: 'Monat', exact: true }).click();
/** Today and every entry of it lie on the screen, not behind the bottom bar of the phone. */
async function todayInView(label: string) {
	await expect(todayCell().locator('[aria-current="date"]'), label).toBeInViewport({ ratio: 1 });
	const cards = todayCell().getByTestId('calendar-card');
	await expect(cards, label).toHaveCount(3);
	for (const card of await cards.all()) await expect(card, label).toBeInViewport({ ratio: 1 });
	const covered = await cards.evaluateAll((els) => els.filter((el) => {
		const r = el.getBoundingClientRect();
		return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 2));
	}).length);
	expect(covered, label).toBe(0);
}

test('kalender: phone and tablet show today and its entries when the month opens and after "Heute"', async () => {
	await fillMonth();
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	const screens = [['handy', { width: 390, height: 844 }], ['handy-klein', { width: 360, height: 780 }], ['tablet', { width: 768, height: 1024 }], ['tablet-quer', { width: 1024, height: 768 }]] as const;
	for (const [device, size] of screens) {
		await page.setViewportSize(size);
		await page.goto('/tasks/calendar');
		await expect(page.getByTestId('calendar-card').first()).toBeVisible();
		await openMonth();
		await todayInView(`${device} beim Öffnen`);
		await shot(`monat-${device}-hellgrau`);
		if (device === 'handy') {
			// A fresh load: switching the scheme under an open page can be photographed half way.
			await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
			await page.reload();
			await expect(page.getByTestId('calendar-card').first()).toBeVisible();
			await openMonth();
			await todayInView(`${device} dunkel`);
			await shot(`monat-${device}-dunkel`);
			await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
			await page.reload();
			await expect(page.getByTestId('calendar-card').first()).toBeVisible();
			await openMonth();
		}
		// "Heute" within the same month, then from another month.
		for (const away of [false, true]) {
			if (away) await page.getByTestId('calendar-next').click();
			await page.evaluate(() => window.scrollTo(0, 0));
			await page.getByTestId('calendar-today').click();
			await todayInView(`${device} nach Heute${away ? ' aus dem Folgemonat' : ''}`);
		}
	}
});

test('kalender: from 1280 px the month is a grid, also with a visible scrollbar', async () => {
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	for (const [width, scrollbar] of [[1280, 0], [1280, 17], [1280, 60], [1440, 17]] as const) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/tasks/calendar');
		// Headless browsers hide the scrollbar; a classic one (17 px) takes this from the calendar while media queries keep the width.
		// 60 px stands for a scrollbar plus a wider side column: the month then has less than the 576 px below which it became a list.
		await page.addStyleTag({ content: `[data-testid="calendar-view"] { padding-right: ${scrollbar}px; }` });
		await expect(page.getByTestId('calendar-card').first()).toBeVisible();
		await openMonth();
		if (scrollbar === 60) await expect.poll(async () => (await page.getByTestId('calendar-month').boundingBox())!.width).toBeLessThan(576);
		const cells = page.getByTestId('calendar-month-cell');
		await expect.poll(async () => new Set(await cells.evaluateAll((els) => els.slice(0, 7).map((e) => e.getBoundingClientRect().top))).size, `${width}/${scrollbar}: first week in one row`).toBe(1);
		await expect.poll(clipped, `${width}/${scrollbar}`).toEqual([]);
		await expect.poll(() => hidden('calendar-month'), `${width}/${scrollbar}`).toBe(0);
	}
	await page.setViewportSize(SIZES[0][1]);
	await page.goto('/tasks/calendar');
	await expect(page.getByTestId('calendar-card').first()).toBeVisible();
	await openMonth();
	await expect(todayCell().getByTestId('calendar-card').first()).toBeVisible();
	if (SHOT_DIR) for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.screenshot({ path: `${SHOT_DIR}/monat-rechner-${scheme === 'light' ? 'hellgrau' : 'dunkel'}.png`, animations: 'disabled', fullPage: true });
	}
});

const BROKEN = [
	{ name: 'aktivitaet', path: () => '/activity', url: '**/v1/activity*', failed: 'activity-failed', ready: 'feed-item' },
	{ name: 'kalender', path: () => '/tasks/calendar', url: '**/v1/planning/schedule*', failed: 'calendar-load-failed', ready: 'calendar-card' },
	{ name: 'abhaengigkeiten', path: () => `/project/${projectID}/graph`, url: '**/v1/planning/dependencies*', failed: 'graph-failed', ready: 'graph-node' }
];

for (const view of BROKEN) {
	test(`${view.name}: a failed load says so and can be repeated`, async () => {
		await page.setViewportSize(SIZES[0][1]);
		await page.route(view.url, (route) => route.fulfill({ status: 500, json: {} }));
		await page.goto(view.path());
		await expect(page.getByTestId(view.failed)).toBeVisible();
		await shot(`fehler-${view.name}-desktop-hellgrau`);
		await page.unroute(view.url);
		await page.getByTestId(view.failed).getByRole('button', { name: 'Erneut versuchen' }).click();
		await expect(page.getByTestId(view.ready).first()).toBeVisible();
		await expect(page.getByTestId(view.failed)).toHaveCount(0);
	});
}
