import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { connect, mcp } from './support/oauth';
import { writeFile } from 'node:fs/promises';

// Start page with widgets (card 6D4BB1C9). Needs a fresh backend database: scripts/web-check.sh dashboard
// DASHBOARD_SHOTS=<dir> also writes the pictures for the card (light and dark, desktop and phone).
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Jonas Berger');
});
test.afterAll(async () => {
	await page?.context().close();
});

const widgetOrder = (p: Page) => p.getByTestId('dash-grid').locator(':scope > [data-testid^="widget-"]').evaluateAll((list) => list.map((s) => s.getAttribute('data-testid')!.replace('widget-', '')));
const noSideScroll = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

// The blur behind the nearly solid phone bar sometimes leaves a part of it unpainted in the tall headless window.
const SETTLED_SHOT = { fullPage: true, animations: 'disabled', style: '.dock-glass { backdrop-filter: none !important }' } as const;

// Window height that shows the whole page with the fixed phone bar below the last tile.
const pageHeight = () => Math.max(document.documentElement.scrollHeight, Math.ceil(document.querySelector('[data-testid="dashboard"]')!.getBoundingClientRect().bottom + window.scrollY) + 96);

async function shoot(p: Page, name: string, dir = process.env.DASHBOARD_SHOTS) {
	if (!dir) return;
	await expect(p.getByTestId('widget-loading')).toHaveCount(0);
	for (const scheme of ['light', 'dark'] as const) {
		await p.emulateMedia({ colorScheme: scheme });
		await p.evaluate(() => document.fonts.ready);
		// Grow the window to the content: a full-page shot would leave the fixed phone tab bar in the middle of the picture.
		const size = p.viewportSize()!;
		const height = await p.evaluate(pageHeight);
		await p.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
		// Finish colour transitions first, or a theme switch is captured half way (invisible buttons).
		await p.screenshot({ path: `${dir}/${name}-${scheme}.png`, ...SETTLED_SHOT });
		await p.setViewportSize(size);
	}
	await p.emulateMedia({ colorScheme: null });
}

test('a new account starts on the overview; empty widgets explain without repeating the create buttons', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/');
	const board = page.getByTestId('dashboard');
	await expect(board.getByTestId('view-heading')).toContainText('Jonas');
	await expect(board.getByTestId('dash-summary')).toContainText('Noch keine Aufgaben');
	await expect(board.getByTestId('widget-openTasks')).toContainText('Noch nichts erledigt');
	await expect(board.getByTestId('widget-projects')).toContainText('Noch keine Projekte');
	await expect(board.getByTestId('widget-flow')).toContainText('Gerade ist nichts unterwegs');
	await expect(board.getByRole('button', { name: /Aufgabe erstellen|Projekt anlegen|Projekt hinzufügen/ })).toHaveCount(0);
	await expect(board.getByTestId('widget-utilization')).toContainText('Rechner unter Agenten koppeln.');
	// E2E_PICTURES is the folder the CI run keeps as an artifact.
	const pictures = process.env.DASHBOARD_SHOTS ?? process.env.E2E_PICTURES;
	await shoot(page, 'leer-desktop', pictures);
	await page.setViewportSize({ width: 820, height: 1180 });
	await noSideScroll(page);
	await shoot(page, 'leer-tablet', pictures);
	await page.setViewportSize(PHONE);
	await noSideScroll(page);
	// Card 20955E30: the empty tiles "Für dich" and "Ablauf" say their sentence without a grey box, about half as high on the phone.
	for (const id of ['forYou', 'flow']) {
		const tile = board.getByTestId(`widget-${id}`);
		await expect(tile.getByTestId('widget-empty')).toBeVisible();
		await expect(tile.locator('.surface-well')).toHaveCount(0);
		expect((await tile.boundingBox())!.height, `height of the empty tile ${id}`).toBeLessThan(110);
	}
	await shoot(page, 'leer-phone', pictures);
});

test('the old overview address leads to the start page, and there is no second overview', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/overview');
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/for-you');
	await expect(page.getByTestId('for-you-more')).toBeVisible();
	await expect(page.getByTestId('for-you-more').getByRole('link', { name: /Überblick|Übersicht/ })).toHaveCount(0);
	await page.getByTestId('area-home').click();
	await expect(page.getByTestId('dashboard')).toBeVisible();
});

test('widgets show the numbers of real work', async () => {
	const post = async <T>(url: string, data: unknown) => {
		const r = await page.request.post(url, { ...json, data });
		expect(r.ok(), `${url}: ${await r.text()}`).toBeTruthy();
		return (await r.json()) as T;
	};
	const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString();
	const projects: { id: string }[] = [];
	for (const name of ['Hofladen-Webshop', 'Kita-App', 'Vereinsfest']) projects.push(await post('/v1/projects', { name }));
	const tasks: [number, string, number | null][] = [[0, 'Warenkorb bauen', 1], [0, 'Sortiment erfassen', null], [1, 'Elternkonto', -3], [1, 'Dienstplan anbinden', 2], [2, 'Programmheft', 20], [2, 'Plakat drucken', null]];
	const ids: string[] = [];
	for (const [project, title, due] of tasks) {
		const task = await post<{ id: string }>('/v1/tasks', { projectID: projects[project].id, title });
		ids.push(task.id);
		if (due !== null) expect((await page.request.put(`/v1/planning/tasks/${task.id}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: day(due) } })).ok()).toBeTruthy();
	}
	// One card in work and one finished, so the meters show real progress.
	const patch = async (id: string, status: string) => expect((await page.request.patch(`/v1/tasks/${id}`, { ...json, data: { version: 1, status } })).ok()).toBeTruthy();
	await patch(ids[0], 'in_progress');
	await patch((await post<{ id: string }>('/v1/tasks', { projectID: projects[0].id, title: 'Lieferzonen festlegen' })).id, 'done');
	const milestone = await post<{ id: string }>('/v1/planning/milestones', { projectID: projects[2].id, title: 'Eröffnung', dueAt: day(19) });
	expect((await page.request.put(`/v1/planning/milestones/${milestone.id}/tasks/${ids[4]}`, { ...json, data: {} })).ok()).toBeTruthy();
	await page.setViewportSize(DESKTOP);
	await page.goto('/');
	await expect(page.getByTestId('dash-split').locator('dd').first()).toHaveText('6');
	// The v2 design: dot screen with the finished tasks, range switch, ticks per project and the ring of the next milestone.
	const chart = page.getByTestId('widget-openTasks');
	await expect(chart.locator('[data-slot="dot-display"]')).toContainText('1');
	await expect(chart.locator('[data-slot="dot-display"]')).toContainText('erledigt in 30 Tagen');
	await expect(chart.getByRole('list').filter({ hasText: 'Geplant' })).toContainText('Zu spät');
	await expect(chart.locator('[data-slot="dot-display"]')).toContainText('Heute');
	await page.getByRole('button', { name: 'Woche' }).click();
	await expect(chart.locator('[data-slot="dot-display"]')).toContainText('erledigt in 7 Tagen');
	await expect(page.getByTestId('widget-projects').locator('[data-slot="ticks"]').first()).toBeVisible();
	await expect(page.getByTestId('widget-nextDone').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
	await expect(page.getByTestId('dash-summary')).toContainText('1 überfällig');
	await expect(page.getByTestId('dash-on-schedule')).toHaveText('2');
	await expect(page.getByTestId('widget-dueThisWeek')).toContainText('Elternkonto');
	await expect(page.getByTestId('widget-nextDone')).toContainText('Eröffnung');
	await expect(page.getByTestId('widget-nextDone')).toContainText(/von 1 Aufgabe im Meilenstein erledigt/);
	await expect(chart.locator('[data-slot="dot-display"]')).toContainText(/In Arbeit\s*1/);
	await expect(page.getByTestId('widget-projects')).toContainText('3 Tage zu spät');
	await expect(page.getByTestId('widget-activity').locator('li').first()).toBeVisible();
	await shoot(page, 'voll-desktop');
	await page.setViewportSize(PHONE);
	await noSideScroll(page);
	await shoot(page, 'voll-phone');
});

test('a question is answered on the start page and the project row says it waits', async ({ playwright }) => {
	const projects = (await (await page.request.get('/v1/projects')).json()) as { id: string; name: string }[];
	const project = projects.find((p) => p.name === 'Vereinsfest')!;
	const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Bühne planen' } })).json()) as { id: string };
	const { token } = await connect(page, 'Claude (Agent)', [project.id]);
	const agent = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
	await mcp(agent, token, 'ask_question', { taskID: task.id, prompt: 'Soll die Bühne auf den Hof?', options: ['Ja', 'Nein'] });
	await agent.dispose();
	await page.setViewportSize(DESKTOP);
	await page.goto('/');
	const box = page.getByTestId('widget-forYou');
	await expect(box).toContainText('Soll die Bühne auf den Hof?');
	await expect(page.getByTestId('widget-projects')).toContainText('Wartet auf dich');
	await shoot(page, 'fragen-desktop');
	await box.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(box).toContainText('Gerade wartet nichts auf dich.');
	await expect(page.getByTestId('widget-projects')).not.toContainText('Wartet auf dich');
});

// Card 7BFF59C3: the dot screen builds up on its first showing and on a range switch, never because of a refresh.
test('the dots build up once and per range, a refresh leaves them standing', async () => {
	test.setTimeout(180_000);
	await page.setViewportSize(DESKTOP);
	// Counts every frame that reports movement, from the first one of the document.
	await page.addInitScript(() => {
		const w = window as unknown as { dotFrames: number };
		w.dotFrames = 0;
		new MutationObserver((records) => {
			for (const r of records) if ((r.target as Element).getAttribute('data-moving') === 'true') w.dotFrames++;
		}).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-moving'] });
	});
	const frames = () => page.evaluate(() => (window as unknown as { dotFrames: number }).dotFrames);
	const reset = () => page.evaluate(() => void ((window as unknown as { dotFrames: number }).dotFrames = 0));
	await page.goto('/');
	const chart = page.getByTestId('widget-openTasks');
	const canvas = chart.locator('canvas');
	const atRest = () => expect(canvas).toHaveAttribute('data-moving', 'false', { timeout: 10_000 });
	const row = (label: string) => chart.getByTestId('dash-split').locator('dt', { hasText: label }).locator('xpath=following-sibling::dd[1]');
	await expect.poll(frames, { message: 'first showing builds up' }).toBeGreaterThan(5);
	await atRest();

	// A refresh with the same dots: a new task without a date changes the figure beside them, not the series.
	const projects = (await (await page.request.get('/v1/projects')).json()) as { id: string }[];
	const open = Number(await row('Offen').textContent());
	await reset();
	const added = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: projects[0].id, title: 'Schild malen' } })).json()) as { id: string };
	await expect(row('Offen')).toHaveText(String(open + 1), { timeout: 60_000 });
	await page.waitForTimeout(500);
	expect(await frames(), 'same numbers must not move anything').toBe(0);

	// A new number for today: only its dots move. What is drawn counts, not the pixels: reading those back may change them.
	await canvas.evaluate((el: HTMLCanvasElement) => {
		const w = window as unknown as { leftFrames: string[] };
		const context = el.getContext('2d')!;
		const arc = context.arc.bind(context);
		const half = el.clientWidth / 2;
		let left: string[] = [];
		w.leftFrames = [];
		context.arc = (x, y, r, from, to) => {
			if (x < half) left.push(`${x} ${y} ${r.toFixed(1)}`);
			arc(x, y, r, from, to);
		};
		new MutationObserver(() => {
			w.leftFrames.push(left.join());
			left = [];
		}).observe(el, { attributeFilter: ['data-moving'] });
	});
	const done = await chart.locator('figcaption .type-dot').textContent();
	expect((await page.request.patch(`/v1/tasks/${added.id}`, { ...json, data: { version: 1, status: 'done' } })).ok()).toBeTruthy();
	await expect(chart.locator('figcaption .type-dot')).not.toHaveText(done!, { timeout: 60_000 });
	await expect.poll(frames, { message: 'the new dots grow' }).toBeGreaterThan(0);
	await atRest();
	const leftFrames = await page.evaluate(() => (window as unknown as { leftFrames: string[] }).leftFrames);
	expect(leftFrames.length).toBeGreaterThan(1);
	expect(leftFrames[0].length).toBeGreaterThan(0);
	expect(new Set(leftFrames).size, 'other dots stand still').toBe(1);

	await reset();
	await page.getByRole('button', { name: 'Woche' }).click();
	await expect.poll(frames, { message: 'a range switch builds up' }).toBeGreaterThan(5);
	await atRest();

	// Back from another page the dots stand at once.
	await page.getByTestId('area-forYou').click();
	await expect(canvas).toHaveCount(0);
	await reset();
	await page.getByTestId('area-home').click();
	await expect(canvas).toHaveAttribute('data-moving', 'false');
	await page.waitForTimeout(700);
	expect(await frames(), 'no build-up on return').toBe(0);
});

test('hide, resize and reorder stay after a reload and on a second device', async ({ browser }) => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/');
	await page.getByTestId('dash-customize').click();
	await page.getByTestId('widget-toggle-activity').click();
	await page.getByTestId('widget-projects').getByRole('button', { name: 'Groß' }).click();
	await page.getByTestId('widget-up-flow').click();
	await page.getByTestId('widget-up-flow').click();
	await shoot(page, 'anpassen-desktop');
	await page.setViewportSize(PHONE);
	await noSideScroll(page);
	await shoot(page, 'anpassen-phone');
	await page.setViewportSize(DESKTOP);
	await expect.poll(async () => ((await (await page.request.get('/v1/me/preferences')).json()) as { dashboard: { widgets: { id: string; visible: boolean }[] } }).dashboard.widgets.find((w) => w.id === 'activity')?.visible).toBe(false);
	await page.getByTestId('dash-customize').click();

	const expected = ['openTasks', 'projects', 'forYou', 'nextDone', 'dueThisWeek', 'flow', 'utilization'];
	await page.reload();
	await expect.poll(() => widgetOrder(page)).toEqual(expected);
	await expect(page.getByTestId('widget-projects')).toHaveAttribute('data-size', 'large');
	await shoot(page, 'angepasst-desktop');

	// Second device of the same account: a fresh context with the same session, nothing in local storage.
	const cookies = await page.context().cookies();
	const other = await browser.newContext({ viewport: PHONE });
	await other.addCookies(cookies);
	const phone = await other.newPage();
	await phone.goto('/');
	await expect.poll(() => widgetOrder(phone)).toEqual(expected);
	await other.close();
});

test('a second person has an own layout', async ({ browser }) => {
	const invitation = (await (await page.request.post('/v1/invitations', { ...json, data: {} })).json()) as { token: string };
	const second = await signedInPage(browser, 'Mira Holt', invitation.token);
	await second.goto('/');
	await expect.poll(() => widgetOrder(second)).toEqual(['openTasks', 'projects', 'forYou', 'nextDone', 'dueThisWeek', 'activity', 'utilization', 'flow']);
	await expect(second.getByTestId('widget-projects')).not.toContainText('Hofladen-Webshop');
	await second.context().close();
});

test('an agent reads the same numbers and changes the layout over MCP; the page follows', async ({ playwright }) => {
	const projects = (await (await page.request.get('/v1/projects')).json()) as { id: string }[];
	const { token } = await connect(page, 'Claude Code', projects.map((p) => p.id), 'projects:read tasks:read account:read account:write');
	const agent = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
	const center = (await mcp(agent, token, 'get_command_center', { dashboard: true, scope: 'account' })) as { summary: { dashboard: { open: number } } };
	expect(center.summary.dashboard.open).toBe(7);
	const settings = (await mcp(agent, token, 'get_settings', {})) as { revision: number };
	await mcp(agent, token, 'update_settings', { revision: settings.revision, dashboardWidgets: [{ id: 'nextDone', visible: true, size: 'large' }] });
	await page.setViewportSize(DESKTOP);
	await page.goto('/');
	await expect.poll(() => widgetOrder(page).then((o) => o[0])).toBe('nextDone');
	await agent.dispose();
});

test('everything hidden explains how to get it back', async () => {
	await page.goto('/');
	await page.getByTestId('dash-customize').click();
	await page.getByTestId('dash-reset').click();
	for (const id of ['openTasks', 'projects', 'forYou', 'utilization', 'flow', 'dueThisWeek', 'activity', 'nextDone']) await page.getByTestId(`widget-toggle-${id}`).click();
	await page.getByTestId('dash-customize').click();
	await expect(page.getByTestId('dash-all-hidden')).toContainText('Anpassen');
});

// Card 673E095E: the tile "Auslastung" holds its place while loading; the values arrive without moving anything inside it.
test('the load tile shows a placeholder and does not jump when the values arrive', async ({ browser }) => {
	test.setTimeout(240_000);
	// Earlier cases hid and moved widgets on this account: back to the standard page.
	const prefs = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: unknown };
	expect((await page.request.put('/v1/me/preferences', { ...json, data: { version: 2, appearance: prefs.appearance, dashboard: { widgets: [] } } })).ok()).toBeTruthy();
	// E2E_PICTURES is the folder the CI run keeps as an artifact.
	const dir = process.env.DASHBOARD_SHOTS ?? process.env.E2E_PICTURES;
	// Tall windows: one picture shows the whole page, and the fixed phone tab bar stays at its foot.
	const sizes = { desktop: { width: 1440, height: 1400 }, tablet: { width: 820, height: 2400 }, phone: { width: 390, height: 3200 } };

	// A fresh context has the session but no remembered answers, like a first visit.
	const visit = async (device: keyof typeof sizes, colorScheme: 'light' | 'dark', answer: 'held' | 'broken') => {
		const context = await browser.newContext({ storageState: await page.context().storageState(), viewport: sizes[device], colorScheme, serviceWorkers: 'block' });
		const p = await context.newPage();
		let release = () => {};
		const gate = new Promise<void>((resolve) => (release = resolve));
		await p.route(/\/v1\/(command-center|seats|system-status)(\?|$)/, async (route) => {
			if (answer === 'broken') return route.fulfill({ status: 500, json: { error: true, reason: 'broken on purpose' } });
			await gate;
			await route.continue();
		});
		await p.goto('/');
		const tile = p.getByTestId('widget-utilization');
		const picture = async (name: string) => {
			if (!dir) return;
			await p.evaluate(() => document.fonts.ready);
			await tile.screenshot({ path: `${dir}/load-tile-${name}-${device}-${colorScheme}.png` });
			// The frame only marks the tile on the picture of the whole page.
			const frame = await p.addStyleTag({ content: '[data-testid="widget-utilization"] { outline: 4px solid red; outline-offset: 2px }' });
			await p.screenshot({ path: `${dir}/load-page-${name}-${device}-${colorScheme}.png`, fullPage: true });
			await frame.evaluate((el) => (el as HTMLElement).remove());
		};
		return { context, p, tile, release: () => release(), picture };
	};

	const loadsWithoutJump = async (state: 'empty' | 'full') => {
		for (const device of ['desktop', 'tablet', 'phone'] as const) {
			for (const colorScheme of ['light', 'dark'] as const) {
				const { context, p, tile, release, picture } = await visit(device, colorScheme, 'held');
				await expect(tile.getByTestId('widget-loading').first()).toBeVisible();
				await expect(tile).toContainText('Agenten im Einsatz');
				await p.evaluate(() => document.fonts.ready);
				await p.waitForTimeout(400);
				// The card can be stretched by a taller neighbour in its row: measure where its own content ends.
				const contentHeight = () => tile.evaluate((el) => el.lastElementChild!.getBoundingClientRect().bottom - el.getBoundingClientRect().top);
				const before = await contentHeight();
				await picture(`${state}-loading`);
				release();
				await expect(tile.getByTestId(state === 'full' ? 'system-status-row' : 'system-status-empty')).toBeVisible();
				await expect(tile).toContainText(state === 'full' ? 'von 1' : 'keine Angabe');
				await expect(tile.getByTestId('widget-loading')).toHaveCount(0);
				const after = await contentHeight();
				await picture(`${state}-loaded`);
				expect.soft(Math.abs(after - before), `${state} ${device} ${colorScheme}: ${before} → ${after}`).toBeLessThanOrEqual(2);
				await noSideScroll(p);
				await context.close();
			}
		}
	};

	// No computer has reported yet.
	await loadsWithoutJump('empty');

	const report = {
		zeit: new Date().toISOString(), claude_ampel: 'gruen', claude_frei_fuer_brain: 1, claude_nutzbare_konten: [4, 7],
		codex: { verbraucht_pct: 5, erlaubt_bis_jetzt_pct: 19.2, ziel_pct: 75, freigabe: true }, platte_frei_gb: 104.9, platte_ampel: 'gruen'
	};
	expect((await page.request.put('/v1/system-status', { ...json, data: report })).ok()).toBeTruthy();
	expect((await page.request.put('/v1/seats', { ...json, data: { header: { ampel: 'gruen' }, seats: [{ id: 'claude-1', kind: 'claude', state: 'free' }], queue: [] } })).ok()).toBeTruthy();
	await loadsWithoutJump('full');

	for (const device of ['desktop', 'tablet', 'phone'] as const) {
		for (const colorScheme of ['light', 'dark'] as const) {
			const { context, p, tile, picture } = await visit(device, colorScheme, 'broken');
			await expect(tile.getByRole('alert').getByTestId('widget-retry')).toBeVisible();
			await expect(tile.getByTestId('system-status-error')).toBeVisible();
			await expect(tile).not.toContainText('keine Angabe');
			await picture('error');
			await noSideScroll(p);
			await context.close();
		}
	}
});

// Card 20955E30: with content both tiles grow again. An own person, so they start empty whatever ran before.
test('the tiles "Für dich" and "Ablauf" grow with content, in every state and on every size', async ({ browser, playwright }) => {
	test.setTimeout(240_000);
	const dir = process.env.DASHBOARD_SHOTS ?? process.env.E2E_PICTURES;
	const invitation = (await (await page.request.post('/v1/invitations', { ...json, data: {} })).json()) as { token: string };
	const own = await signedInPage(browser, 'Nele Sommer', invitation.token);
	const sizes = { desktop: DESKTOP, tablet: { width: 820, height: 1180 }, phone: PHONE };
	const heights: Record<string, number> = {};

	const look = async (state: 'leer' | 'inhalt' | 'laden' | 'fehler') => {
		for (const device of ['desktop', 'tablet', 'phone'] as const) {
			for (const colorScheme of ['light', 'dark'] as const) {
				// A fresh context has the session but no remembered answers, like a first visit.
				const context = await browser.newContext({ storageState: await own.context().storageState(), viewport: sizes[device], colorScheme, serviceWorkers: 'block' });
				const p = await context.newPage();
				await p.route(/\/v1\/(feed|seats)(\?|$)/, async (route) => {
					if (state === 'fehler') return route.fulfill({ status: 500, json: { error: true, reason: 'broken on purpose' } });
					// 'laden': never answered.
					if (state !== 'laden') await route.continue();
				});
				await p.goto('/');
				const forYou = p.getByTestId('widget-forYou');
				const flow = p.getByTestId('widget-flow');
				if (state === 'leer') {
					await expect(forYou.getByTestId('widget-empty')).toBeVisible();
					await expect(flow.getByTestId('widget-empty')).toBeVisible();
				} else if (state === 'inhalt') {
					await expect(forYou).toContainText('Soll das Kräuterbeet an die Südseite?');
					await expect(flow.getByTestId('flow-work')).toBeVisible();
				} else {
					for (const tile of [forYou, flow]) await expect(tile.getByTestId(state === 'laden' ? 'widget-loading' : 'widget-retry').first()).toBeVisible();
				}
				if (state !== 'laden') await expect(p.getByTestId('widget-loading')).toHaveCount(0);
				await p.evaluate(() => document.fonts.ready);
				await p.waitForTimeout(400);
				await noSideScroll(p);
				const height = await p.evaluate(pageHeight);
				await p.setViewportSize({ width: sizes[device].width, height: Math.max(sizes[device].height, height) });
				for (const id of ['forYou', 'flow']) heights[`${state} ${id} ${device} ${colorScheme}`] = Math.round((await p.getByTestId(`widget-${id}`).boundingBox())!.height);
				if (dir) {
					await p.screenshot({ path: `${dir}/kacheln-${state}-${device}-${colorScheme}.png`, ...SETTLED_SHOT });
					for (const id of ['forYou', 'flow']) await p.getByTestId(`widget-${id}`).screenshot({ path: `${dir}/kachel-${id}-${state}-${device}-${colorScheme}.png`, ...SETTLED_SHOT, fullPage: undefined });
				}
				await context.close();
			}
		}
	};

	await look('leer');

	const post = async <T>(url: string, data: unknown) => (await (await own.request.post(url, { ...json, data })).json()) as T;
	const project = await post<{ id: string }>('/v1/projects', { name: 'Gartenplan' });
	const task = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title: 'Beete planen' });
	const { token } = await connect(own, 'Claude (Agent)', [project.id]);
	const agent = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
	await mcp(agent, token, 'ask_question', { taskID: task.id, prompt: 'Soll das Kräuterbeet an die Südseite?', options: ['Ja', 'Nein'] });
	await agent.dispose();
	const now = new Date().toISOString();
	const seat = { id: 'claude-1', kind: 'claude', state: 'running', project: 'Gartenplan', projectID: project.id, card: 'Beete planen', taskID: task.id, job: 'Beete planen', since: now, lastSign: now };
	const report = await own.request.put('/v1/seats', { ...json, data: { header: { ampel: 'gruen' }, seats: [seat, { id: 'claude-2', kind: 'claude', state: 'free' }], queue: [] } });
	expect(report.ok(), await report.text()).toBeTruthy();
	await look('inhalt');
	await look('laden');
	await look('fehler');

	if (dir) await writeFile(`${dir}/tile-heights.json`, JSON.stringify(heights, null, 1));
	// Beside other tiles a tile is as high as its row, so "for you" is compared where it stands alone: on the phone.
	for (const key of ['forYou phone light', 'forYou phone dark', 'flow phone light', 'flow phone dark', 'flow tablet light', 'flow desktop light']) {
		expect(heights[`inhalt ${key}`], `${key}: empty ${heights[`leer ${key}`]} px`).toBeGreaterThan(heights[`leer ${key}`]);
	}
	await own.context().close();
});
