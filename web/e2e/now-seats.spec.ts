import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';
import { seedNow, type NowIds } from './support/nowSeed';
import { forgetPages } from './support/device';
import { waitForStableVisuals } from './support/visuals';

// Card DF6045E5: "Jetzt" shows the seats on top and its former content below, and is a fixed entry of the navigation
// (sidebar and phone tab bar). Needs a fresh backend database. Run: scripts/web-check.sh now-seats
// Pictures: NOW_SEATS_SHOTS=docs/screenshots/now-seats NOW_SEATS_PREFIX=before|after (path from the repository root).
const SHOTS = process.env.NOW_SEATS_SHOTS ? resolve(dirname(fileURLToPath(import.meta.url)), '../..', process.env.NOW_SEATS_SHOTS) : null;
const PREFIX = process.env.NOW_SEATS_PREFIX ?? 'after';
const LIVE = { timeout: 20_000 };
const CARD = 'Anmeldebestätigung für den Newsletter verschicken';
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });
let page: Page;
let helper: APIRequestContext;
let ids: NowIds;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
	test.setTimeout(180_000);
	page = await signedInPage(browser, 'Lino');
	await page.setViewportSize({ width: 1280, height: 900 });
	helper = await request.newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: test.info().project.use.ignoreHTTPSErrors });
	ids = await seedNow(page, helper);
	const card = await page.request.post('/v1/tasks', { data: { projectID: ids.projects.todolino, title: CARD } });
	expect(card.ok(), await card.text()).toBeTruthy();
	const taskID = ((await card.json()) as { id: string }).id;
	const report = {
		header: { ampel: 'gruen', freeForBrain: 1.5, codexUsedPct: 34, codexAllowedPct: 50, nextReset: at(180) },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', project: 'Todolino', projectID: ids.projects.todolino, card: CARD, taskID, since: at(-40), lastSign: at(-2), tags: ['f-16ebdb78', 'Konto #4 (Pro)'] },
			{ id: 'claude-2', kind: 'claude', state: 'free' },
			{ id: 'claude-3', kind: 'claude', state: 'free', tags: ['Reserve'] },
			{ id: 'claude-4', kind: 'claude', state: 'blocked', blockReason: 'Wochenziel erreicht' },
			{ id: 'codex-1', kind: 'codex', state: 'free' }
		]
	};
	const put = await page.request.put('/v1/seats', { data: report });
	expect(put.status(), await put.text()).toBe(200);
	recordPageErrors(page, problems);
});
test.afterAll(async () => {
	await helper?.dispose();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

async function openNow() {
	await page.goto('/now');
	await expect(page.getByTestId('now-asof')).toBeVisible(LIVE);
}

test('pictures: light and dark, desktop and phone', async () => {
	test.skip(!SHOTS, 'only with NOW_SEATS_SHOTS');
	mkdirSync(SHOTS!, { recursive: true });
	for (const [width, height, name] of [[1280, 900, '1280'], [390, 844, '390']] as const) {
		await page.setViewportSize({ width, height });
		for (const [scheme, suffix] of [['light', 'light'], ['dark', 'dark']] as const) {
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			// Before the change the start page is where "Jetzt" and "Plätze" were found.
			for (const [path, view, ready] of PREFIX === 'before' ? ([['/for-you', 'start', 'for-you-more'], ['/now', 'now', 'now-asof']] as const) : ([['/now', 'now', 'seat-tile']] as const)) {
				await page.goto(path);
				await expect(page.getByTestId(ready).first()).toBeVisible(LIVE);
				// The attention marks load on their own; a picture without them would look like a lost feature.
				await expect(page.getByTestId(/^(nav-mark-forYou|tab-attention)$/).first()).toBeVisible(LIVE);
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${SHOTS}/${PREFIX}-${view}-${name}-${suffix}.png` });
				if (PREFIX === 'after') await page.screenshot({ path: `${SHOTS}/${PREFIX}-${view}-${name}-${suffix}-full.png`, fullPage: true });
			}
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	// The Pipeline's way to the seats: its wording is part of this change.
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/pipeline');
	await expect(page.getByTestId('pipeline-view').locator('a.pipeline-places')).toBeVisible(LIVE);
	await waitForStableVisuals(page);
	await page.screenshot({ path: `${SHOTS}/${PREFIX}-pipeline-1280-light.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } });
});

test('the sidebar entry "Jetzt" shows the seats on top, the former content below, and leads to the card', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	const entry = page.getByTestId('area-now');
	await expect(entry).toHaveText('Jetzt');
	await entry.click();
	await expect(page).toHaveURL(/\/now$/);
	await expect(entry).toHaveAttribute('aria-current', 'page');
	const seats = page.getByTestId('seats-view');
	await expect(seats.getByRole('heading', { name: 'Plätze', exact: true })).toBeVisible();
	await expect(seats.getByTestId('seat-tile')).toHaveCount(6);
	await expect(page.getByTestId('now-block')).toBeVisible(LIVE);
	const top = (await seats.boundingBox())!;
	expect((await page.getByTestId('now-block').boundingBox())!.y, 'seats come first').toBeGreaterThanOrEqual(top.y + top.height);
	const busy = seats.locator('[data-seat="claude-1"]');
	await expect(busy).toContainText('Konto #4 (Pro)');
	await expect(busy).not.toContainText('f-16ebdb78');
	await busy.getByRole('button', { name: `Karte „${CARD}“ öffnen` }).click();
	await expect(page.getByTestId('card-dialog')).toHaveAttribute('aria-label', CARD);
	await page.keyboard.press('Escape');
});

test('on the phone "Jetzt" is reached from "Für dich" and nothing overflows', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/for-you');
	await page.getByTestId('for-you-more').getByRole('link', { name: /Jetzt/ }).click();
	await expect(page).toHaveURL(/\/now$/);
	await expect(page.getByTestId('seat-tile')).toHaveCount(6);
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc).toBeLessThanOrEqual(w.inner);
	// Who works on what is on the first screen, not behind the quota boxes or the tab bar.
	const link = (await page.locator('[data-seat="claude-1"]').getByTestId('seat-card').boundingBox())!;
	const bar = (await page.getByTestId('phone-dock').boundingBox())!;
	expect(link.y + link.height, 'card of the first busy seat above the tab bar').toBeLessThanOrEqual(bar.y);
});

test('while loading, placeholders stand where the content will be, without visible loading lines', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	let release = () => {};
	const held = new Promise<void>((done) => (release = done));
	await page.route(/\/v1\/(seats|overview\/now)(\?|$)/, async (route) => {
		await held;
		await route.continue();
	});
	await forgetPages(page);
	await page.goto('/now');
	for (const name of ['seats-loading', 'now-loading']) {
		await expect(page.getByTestId(name).locator('[data-placeholder]').first()).toBeVisible();
		// The words stay for screen readers only.
		expect((await page.getByTestId(name).getByText(/geladen/).boundingBox())!.width).toBeLessThanOrEqual(1);
	}
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-loading-390-light.png` });
	release();
	await expect(page.getByTestId('seat-tile')).toHaveCount(6, LIVE);
	await page.unrouteAll({ behavior: 'wait' });
});

test('there is no second way: the old address leads to "Jetzt", "Für dich" has no line and no "Plätze" link', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/seats');
	await expect(page).toHaveURL(/\/now$/);
	await openNow();
	await page.goto('/for-you');
	await expect(page.getByTestId('for-you-more')).toBeVisible(LIVE);
	await expect(page.getByTestId('now-entry')).toHaveCount(0);
	const more = page.getByRole('navigation', { name: 'Weitere Ansichten' });
	await expect(more.getByRole('link', { name: 'Plätze', exact: true })).toHaveCount(0);
});

test('without seats, or when they cannot be loaded, the rest of "Jetzt" stays usable', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	const answer = async (name: 'empty' | 'error', reply: { status: number; body: string }) => {
		await page.route('**/v1/seats', (route) => route.fulfill({ contentType: 'application/json', ...reply }));
		await openNow();
		await expect(page.getByTestId(`seats-${name}`)).toBeVisible();
		await expect(page.getByTestId('now-block')).toBeVisible();
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-${name}-390-light.png` });
		await page.unroute('**/v1/seats');
	};
	await answer('empty', { status: 200, body: JSON.stringify({ serverTime: at(0), snapshot: null }) });
	await answer('error', { status: 500, body: '{"error":true,"reason":"test"}' });
});

// Card 7BBD6482: the Brain reports every seat, not just 24. NOW_SEATS_REPORT=<file> uses a real report of the orchestrator instead.
test('with more than 24 seats every seat has its tile and nothing overflows', async () => {
	const report = process.env.NOW_SEATS_REPORT
		? (JSON.parse(readFileSync(process.env.NOW_SEATS_REPORT, 'utf8')) as { seats: unknown[] })
		: {
				header: { ampel: 'gruen' },
				seats: Array.from({ length: 40 }, (_, i) =>
					i < 37
						? { id: `claude-${i + 1}`, kind: 'claude', state: 'running', project: 'Todolino', projectID: ids.projects.todolino, card: `Auftrag Nummer ${i + 1}`, since: at(-i), lastSign: at(-1), tags: ['Konto #4 (Pro)'] }
						: { id: `claude-${i + 1}`, kind: 'claude', state: 'free' }
				)
			};
	// At most one report in five seconds.
	await expect.poll(async () => (await page.request.put('/v1/seats', { data: report })).status(), { timeout: 15_000 }).toBe(200);
	// The PWA always shows the instant seat, also when the report has none.
	const tiles = report.seats.length + (report.seats.some((s) => (s as { kind?: string }).kind === 'instant') ? 0 : 1);
	// In CI the pictures go into the run's picture artifact.
	const dir = SHOTS ?? (process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/now-seats` : null);
	for (const [width, height, name] of [[1280, 900, '1280'], [390, 844, '390']] as const) {
		await page.setViewportSize({ width, height });
		for (const [scheme, suffix] of [['light', 'light'], ['dark', 'dark']] as const) {
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await openNow();
			await expect(page.getByTestId('seat-tile')).toHaveCount(tiles, LIVE);
			const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
			expect(w.doc).toBeLessThanOrEqual(w.inner);
			if (dir) {
				mkdirSync(dir, { recursive: true });
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${dir}/${PREFIX}-all-seats-${name}-${suffix}.png` });
				await page.screenshot({ path: `${dir}/${PREFIX}-all-seats-${name}-${suffix}-full.png`, fullPage: true });
			}
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
});

// Card 811C8548. Last in the file: it reports its own seats (three Claude, one Codex and
// the instant seat) over the ones above. The free count counts the four counted seats only.
test('the free count sits directly under "Jetzt", the four counted seats share one grid, the quota box follows them', async () => {
	test.setTimeout(180_000);
	const report = {
		header: { ampel: 'gruen', freeForBrain: 1.5, codexUsedPct: 34, codexAllowedPct: 50, nextReset: at(180) },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', project: 'Todolino', projectID: ids.projects.todolino, card: CARD, since: at(-40), lastSign: at(-2) },
			{ id: 'claude-2', kind: 'claude', state: 'running', project: 'Todolino', projectID: ids.projects.todolino, card: 'Zeitleiste in der Web-App', since: at(-12), lastSign: at(-1) },
			{ id: 'claude-3', kind: 'claude', state: 'free' },
			{ id: 'codex-1', kind: 'codex', state: 'blocked', blockReason: 'Wochenziel erreicht' },
			{ id: 'sofort', kind: 'instant', state: 'free' }
		]
	};
	// At most one report per 5 seconds: the test before this one has just sent one.
	await expect.poll(async () => (await page.request.put('/v1/seats', { data: report })).status(), { timeout: 15_000 }).toBe(200);
	const pictures = process.env.E2E_PICTURES;
	if (pictures) mkdirSync(`${pictures}/now-grid`, { recursive: true });
	for (const [width, height, device] of [[1280, 900, 'desktop'], [820, 1180, 'tablet'], [390, 844, 'phone']] as const) {
		await page.setViewportSize({ width, height });
		await forgetPages(page);
		await openNow();
		const seats = page.getByTestId('seats-view');
		const summary = seats.getByTestId('seats-summary');
		await expect.soft(summary).toHaveText('1 von 4 Plätzen frei · 2 belegt · 1 gesperrt', LIVE);
		await expect(page.getByText('Oben die Plätze')).toHaveCount(0);
		await expect(page.getByText('Welche Plätze belegt')).toHaveCount(0);
		const box = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!;
		const title = await box(page.getByTestId('view-heading'));
		const line = await box(summary);
		const groups = seats.getByTestId('seats-group');
		await expect(groups).toHaveCount(2);
		await expect(groups.nth(1).getByRole('heading', { level: 3 })).toContainText('Sofort-Platz');
		const tiles = groups.nth(0).getByTestId('seat-tile');
		await expect(tiles).toHaveCount(4);
		const [first, second, , codex] = [await box(tiles.nth(0)), await box(tiles.nth(1)), await box(tiles.nth(2)), await box(tiles.nth(3))];
		const titleBottom = title.y + title.height;
		expect(line.y, 'count below the title').toBeGreaterThanOrEqual(titleBottom);
		expect.soft(line.y - titleBottom, `${device}: count directly under the title`).toBeLessThanOrEqual(24);
		for (const id of ['now-live', 'now-asof']) {
			expect.soft((await box(page.getByTestId(id))).y, `${device}: ${id} not between title and count`).toBeLessThan(titleBottom);
		}
		expect(first.y, 'seats below the count').toBeGreaterThanOrEqual(line.y + line.height);
		const instant = await box(groups.nth(1));
		expect((await box(seats.getByTestId('seats-header'))).y, 'quota box after the seats').toBeGreaterThanOrEqual(instant.y + instant.height);
		if (device === 'desktop') {
			// Two by two without a hole: codex-1 sits next to claude-3.
			expect(second.x).toBeGreaterThan(first.x);
			expect(codex.x).toBeCloseTo(second.x, 0);
		}
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		expect(overflow).toBeLessThanOrEqual(0);
		if (!pictures) continue;
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${pictures}/now-grid/now-${device}-${scheme}.png` });
			await page.screenshot({ path: `${pictures}/now-grid/now-${device}-${scheme}-full.png`, fullPage: true });
			if (device !== 'desktop') {
				// The lower part: instant seat and quota box.
				await groups.nth(1).evaluate((el) => el.scrollIntoView({ block: 'start' }));
				await page.screenshot({ path: `${pictures}/now-grid/now-${device}-${scheme}-lower.png` });
				await page.evaluate(() => window.scrollTo(0, 0));
			}
		}
		await page.emulateMedia({ colorScheme: 'light' });
	}
	if (!pictures) return;
	// The states of the seats on the phone and the tablet, light and dark.
	for (const [width, height, device] of [[390, 844, 'phone'], [820, 1180, 'tablet']] as const) {
		await page.setViewportSize({ width, height });
		for (const state of ['empty', 'loading', 'error'] as const) {
			let release = () => {};
			const held = new Promise<void>((done) => (release = done));
			await page.route(state === 'loading' ? /\/v1\/(seats|overview\/now)(\?|$)/ : '**/v1/seats', async (route) => {
				if (state === 'loading') {
					await held;
					return route.continue();
				}
				const body = state === 'empty' ? JSON.stringify({ serverTime: at(0), snapshot: null }) : '{"error":true,"reason":"test"}';
				return route.fulfill({ status: state === 'empty' ? 200 : 500, contentType: 'application/json', body });
			});
			for (const scheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
				await forgetPages(page);
				await page.goto('/now');
				await expect(page.getByTestId(`seats-${state}`)).toBeVisible(LIVE);
				// The placeholders appear after 200 ms.
				if (state === 'loading') await expect(page.getByTestId('seats-loading').locator('[data-placeholder]').first()).toBeVisible();
				if (state !== 'loading') await expect(page.getByTestId('now-asof')).toBeVisible(LIVE);
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${pictures}/now-grid/now-${device}-${state}-${scheme}.png` });
			}
			release();
			await page.unrouteAll({ behavior: 'wait' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
});

// Card 811C8548, after the test above (same report, instant seat included): every page counts the same seats.
test('"Übersicht" and "Pipeline" count the same seats as "Jetzt", without the instant seat', async () => {
	test.setTimeout(120_000);
	const pictures = process.env.E2E_PICTURES;
	for (const [width, height, device] of [[1280, 900, 'desktop'], [390, 844, 'phone']] as const) {
		await page.setViewportSize({ width, height });
		for (const [path, name, row, text] of [
			['/', 'overview', page.getByTestId('widget-utilization'), /Plätze belegt\s*2 von 4/],
			['/pipeline', 'pipeline', page.getByTestId('pipeline-view'), '2 von 4 Plätzen belegt']
		] as const) {
			await forgetPages(page);
			await page.goto(path);
			await expect.soft(row).toContainText(text, LIVE);
			if (!pictures) continue;
			for (const scheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
				await row.getByText(/von \d+/).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${pictures}/now-grid/count-${name}-${device}-${scheme}.png` });
			}
			await page.emulateMedia({ colorScheme: 'light' });
		}
	}
});
