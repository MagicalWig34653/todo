import { expect, test, type Page } from './support/systemprotokolle';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

// UX step 8 (card 3FA84340): the timeline, reading, with −/+ in the detail. Needs a fresh backend database:
//   scripts/web-check.sh timeline      or      scripts/e2e-ci.sh <image> timeline:chromium
// Screenshots go to $TIMELINE_SHOTS (default docs/screenshots/zeitleiste). All data is made up.
// In CI the pictures go to the artifact `playwright-pictures` (.github/workflows/e2e.yml).
const SHOTS = process.env.TIMELINE_SHOTS ?? (process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/zeitleiste` : '../docs/screenshots/zeitleiste');
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
test.describe.configure({ mode: 'serial' });
let page: Page;
let reader: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
const ids = { project: '', kitchen: '', concept: '', model: '', read: '', point: '', open: '' };

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Noon-ish in Berlin on that day: the same calendar day in summer and winter. */
const due = (n: number) => `${day(n)}T11:00:00Z`;
const shown = (n: number) => `${+day(n).slice(8, 10)}.${+day(n).slice(5, 7)}.${day(n).slice(0, 4)}`;

async function api<T>(method: 'post' | 'put' | 'patch' | 'get', path: string, data?: unknown): Promise<T> {
	const r = await page.request[method](path, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	const text = await r.text();
	return (text ? JSON.parse(text) : undefined) as T;
}
async function shot(p: Page, name: string) {
	mkdirSync(SHOTS, { recursive: true });
	await p.evaluate(() => document.fonts.ready);
	// A change of the colour scheme starts transitions; a picture in the middle of them is unreadable.
	await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
	await p.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
}
async function both(p: Page, name: string) {
	await p.emulateMedia({ colorScheme: 'light' });
	await shot(p, `${name}-hell`);
	await p.emulateMedia({ colorScheme: 'dark' });
	await shot(p, `${name}-dunkel`);
	await p.emulateMedia({ colorScheme: 'light' });
}
const row = (p: Page, title: string) => p.getByTestId('timeline-row').filter({ hasText: title });
const noSideScroll = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Demo Person');
	await page.setViewportSize(DESKTOP);
	ids.project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Gartenhaus' })).id;
	ids.kitchen = (await api<{ id: string }>('post', '/v1/projects', { name: 'Küche' })).id;
	const task = async (projectID: string, title: string) => (await api<{ id: string }>('post', '/v1/tasks', { projectID, title })).id;
	const plan = async (id: string, start: number | null, end: number | null) => {
		if (end !== null) await api('put', `/v1/planning/tasks/${id}`, { dueAt: due(end), priority: 0, reminders: [] });
		if (start !== null) {
			const t = await api<{ task: { version: number } }>('get', `/v1/planning/tasks/${id}`);
			await api('patch', `/v1/tasks/${id}/schedule`, { version: t.task.version, startOn: day(start) });
		}
	};
	ids.concept = await task(ids.project, 'Bauplan zeichnen');
	ids.model = await task(ids.project, 'Holz bestellen und Lieferung mit dem Sägewerk abstimmen');
	ids.read = await task(ids.project, 'Fundament gießen');
	ids.point = await task(ids.project, 'Bauantrag abgeben');
	ids.open = await task(ids.kitchen, 'Fliesen aussuchen');
	await task(ids.project, 'Farbe wählen');
	await task(ids.kitchen, 'Lampe suchen');
	await plan(ids.concept, -4, 3);
	await plan(ids.model, 1, 7); // starts before its open prerequisite ends
	await plan(ids.read, 9, 15);
	await plan(ids.point, null, 5);
	await plan(ids.open, 2, null);
	await api('put', `/v1/planning/tasks/${ids.model}/dependencies`, { prerequisiteID: ids.concept });
	await api('put', `/v1/planning/tasks/${ids.read}/dependencies`, { prerequisiteID: ids.model });
	const first = await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: ids.project, title: 'Alles bestellt', dueAt: due(10) });
	const second = await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: ids.project, title: 'Rohbau steht', dueAt: due(18) });
	for (const id of [ids.concept, ids.model]) await api('put', `/v1/planning/milestones/${first.id}/tasks/${id}`);
	for (const id of [ids.read, ids.concept]) await api('put', `/v1/planning/milestones/${second.id}/tasks/${id}`);
	await api('post', `/v1/tasks/${ids.concept}/progress-notes`, { note: 'Maße sind aufgenommen', percent: 80 });
});

test.afterAll(async () => {
	await reader?.context().close();
	await page?.context().close();
});

test('a person reads the plan: groups, bars, progress, conflict, dependencies and today', async () => {
	await page.goto('/');
	await page.getByTestId('area-timeline').click();
	await expect(page).toHaveURL(/\/timeline$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Zeitleiste');
	const chart = page.getByTestId('timeline-chart');
	await expect(chart.getByTestId('timeline-group')).toHaveText([/^\s*Alles bestellt · /, /^\s*Rohbau steht · /, /^\s*Ohne Meilenstein\s*$/]);
	await expect(chart.getByTestId('timeline-row')).toHaveCount(5);
	await expect(chart.getByTestId('timeline-today-line')).toBeVisible();
	await expect(chart.getByTestId('timeline-milestone')).toHaveCount(2);
	await expect(chart.getByTestId('timeline-arrow')).toHaveCount(2);
	await expect(chart.locator('[data-testid="timeline-arrow"][data-late]')).toHaveCount(1);
	const bar = (id: string) => chart.locator(`[data-testid="timeline-bar"][data-task="${id}" i]`);
	await expect(bar(ids.point)).toHaveAttribute('data-kind', 'point');
	await expect(bar(ids.open)).toHaveAttribute('data-kind', 'open');
	await expect(bar(ids.model)).toHaveAttribute('data-late', 'true');
	// The conflict stands in the name column, where nothing cuts it off; the other milestone of a card as a chip.
	await expect(row(page, 'Holz bestellen').getByText('3 Tage zu spät')).toBeInViewport({ ratio: 1 });
	await expect(row(page, 'Holz bestellen')).toHaveAttribute('aria-label', /Vorgänger endet nach dem Beginn/);
	await expect(row(page, 'Bauplan zeichnen')).toContainText('◆ Rohbau steht');
	await expect(chart).toContainText('80 %');
	await expect(row(page, 'Bauplan zeichnen')).toHaveAttribute('aria-label', /Beginn .*, fällig .*, 80 %/);
	await expect(page.getByTestId('timeline-milestones')).toContainText('Rohbau steht');
	await expect(page.getByTestId('timeline-undated-toggle')).toContainText('Ohne Termin (2)');
	expect(await noSideScroll(page)).toBe(true);
	await both(page, 'rechner');
});

test('the detail column shows the card and −/+ move a date by one day', async () => {
	await row(page, 'Holz bestellen').click();
	const detail = page.getByTestId('timeline-detail');
	await expect(detail.getByTestId('timeline-start-value')).toContainText(shown(1));
	await expect(detail.getByTestId('timeline-due-value')).toContainText(shown(7));
	await expect(detail.getByTestId('timeline-duration')).toContainText('7 Tage');
	await expect(detail.getByTestId('timeline-depends-on')).toContainText('Bauplan zeichnen');
	await expect(detail.getByTestId('timeline-blocks')).toContainText('Fundament gießen');
	await both(page, 'rechner-detail');
	await detail.getByTestId('timeline-due-plus').click();
	await expect(detail.getByTestId('timeline-due-value')).toContainText(shown(8));
	await detail.getByTestId('timeline-start-plus').click();
	await expect(detail.getByTestId('timeline-start-value')).toContainText(shown(2));
	await detail.getByTestId('timeline-start-minus').click();
	await expect(detail.getByTestId('timeline-start-value')).toContainText(shown(1));
	// The buttons show the new date before the server has it, so wait for the saved value.
	await expect
		.poll(async () => {
			const saved = await api<{ rows: { title: string; start: string; end: string }[] }>('get', `/v1/planning/timeline?from=${day(-30)}&to=${day(60)}&timeZone=Europe/Berlin`);
			return saved.rows.find((r) => r.title.startsWith('Holz'));
		})
		.toMatchObject({ start: day(1), end: day(8) });
	await row(page, 'Bauplan zeichnen').click();
	await expect(detail.getByTestId('timeline-activity')).toContainText('Maße sind aufgenommen');
	await detail.getByTestId('timeline-open-card').click();
	await expect(page).toHaveURL(new RegExp(`card=task:${ids.concept}`, 'i'));
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await detail.getByRole('button', { name: 'Schließen' }).click();
	await expect(detail).toHaveCount(0);
});

test('zoom, grouping, selection, collapsing and "Ohne Termin"; the address keeps the choice', async () => {
	await page.getByTestId('timeline-zoom-month').click();
	await page.getByTestId('timeline-group-project').click();
	await expect(page).toHaveURL(/\/timeline\?zoom=month&group=project$/);
	await expect(page.getByTestId('timeline-group')).toHaveText(['Gartenhaus', 'Küche']);
	await expect(page.getByTestId('timeline-milestone-name')).toHaveText(['Alles bestellt', 'Rohbau steht']);
	await page.getByTestId('timeline-selection').selectOption({ label: 'Küche' });
	await expect(page.getByTestId('timeline-row')).toHaveCount(1);
	await expect(page).toHaveURL(/project=/);
	await page.reload();
	await expect(page.getByTestId('timeline-row')).toHaveCount(1);
	await page.getByTestId('timeline-selection').selectOption('');
	await page.getByTestId('timeline-zoom-week').click();
	await page.getByTestId('timeline-group-milestone').click();
	await expect(page).toHaveURL(/\/timeline$/);
	const first = page.getByTestId('timeline-group').first();
	await first.click();
	await expect(first).toHaveAttribute('aria-expanded', 'false');
	await expect(page.getByTestId('timeline-row')).toHaveCount(3);
	await first.click();
	await page.getByTestId('timeline-undated-toggle').click();
	const undated = page.getByTestId('timeline-undated');
	await expect(undated.getByRole('button')).toHaveCount(2);
	await undated.getByRole('button', { name: /Farbe wählen/ }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
});

test('one click on "Früher" or "Später" shows another period, in every zoom', async () => {
	await page.goto('/timeline');
	await expect(page.getByTestId('timeline-row')).toHaveCount(5);
	/** The first date mark the person sees. */
	const firstMark = () => page.getByTestId('timeline-scroll').evaluate((el) =>
		[...el.querySelectorAll<HTMLElement>('div > div:first-child > span')].find((s) => s.offsetLeft >= el.scrollLeft - 1)?.textContent ?? '');
	for (const zoom of ['day', 'week', 'month']) {
		await Promise.all([page.waitForResponse(/planning\/timeline\?/), page.getByTestId(`timeline-zoom-${zoom}`).click()]);
		await expect.poll(firstMark).not.toBe('');
		await page.waitForTimeout(500); // the chart scrolls after the answer is drawn
		const before = await firstMark();
		for (const button of ['timeline-earlier', 'timeline-later']) {
			await page.getByTestId(button).click();
			await expect.poll(firstMark, `${zoom} ${button}`).not.toBe(before);
			await page.getByTestId('timeline-today').click();
			await expect.poll(firstMark, `${zoom} back`).toBe(before);
		}
	}
	await page.getByTestId('timeline-zoom-week').click();
});

test('earlier and later move the window, "Heute" comes back; empty window says what is missing', async () => {
	await page.goto('/timeline?project=' + ids.kitchen);
	await expect(page.getByTestId('timeline-row')).toHaveCount(1);
	for (let i = 0; i < 6; i++) await page.getByTestId('timeline-earlier').click();
	await expect(page.getByTestId('timeline')).toContainText('In diesem Zeitraum liegen keine Termine.');
	// The next step is offered in the empty view; the toggle below does not repeat it.
	await expect(page.getByTestId('timeline-undated-toggle')).toHaveCount(0);
	await expect(page.getByTestId('timeline-empty-action')).toHaveText('Karten ohne Termin zeigen (1)');
	await both(page, 'rechner-leer');
	await page.getByTestId('timeline-today').click();
	await expect(page.getByTestId('timeline-row')).toHaveCount(1);
	// The choice is kept on this device: back to everything for the tests that follow.
	await page.getByTestId('timeline-selection').selectOption('');
	await expect(page.getByTestId('timeline-row')).toHaveCount(5);
});

test('loading shows placeholders, a failure offers another try', async () => {
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/planning/timeline?*', async (route) => {
		await held;
		await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true}' });
	});
	await page.goto('/timeline');
	await expect(page.getByTestId('timeline-loading')).toBeVisible();
	await shot(page, 'rechner-laedt');
	release();
	await expect(page.getByTestId('timeline-error')).toContainText('Die Zeitleiste konnte nicht geladen werden.');
	await shot(page, 'rechner-fehler');
	await page.unroute('**/v1/planning/timeline?*');
	await page.getByTestId('timeline-error').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByTestId('timeline-row')).toHaveCount(5);
});

test('tablet: the chart with the detail as a column or a sheet', async () => {
	await page.setViewportSize({ width: 1024, height: 768 });
	await page.goto('/timeline');
	await row(page, 'Holz bestellen').click();
	await expect(page.getByTestId('timeline-detail')).toBeVisible();
	expect(await noSideScroll(page)).toBe(true);
	await shot(page, 'tablet-quer-hell');
	await page.setViewportSize({ width: 820, height: 1180 });
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	expect(await noSideScroll(page)).toBe(true);
	await shot(page, 'tablet-hoch-hell');
});

test('phone: the tab "Zeitleiste", a list on one axis, swiping by a week, the sheet with −/+', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/for-you');
	await page.getByTestId('tab-timeline').click();
	await expect(page).toHaveURL(/\/timeline$/);
	const list = page.getByTestId('timeline-list');
	await expect(list.getByTestId('timeline-row')).toHaveCount(5);
	await expect(page.getByTestId('timeline-chart')).toHaveCount(0);
	await expect(list).toContainText('zu spät: Vorgänger endet nach dem Beginn');
	await expect(list.getByTestId('timeline-today-line').first()).toBeVisible();
	expect(await noSideScroll(page)).toBe(true);
	await both(page, 'handy');
	// Swipe to the left: one week later.
	const label = list.getByTestId('timeline-axis').locator('span').first();
	const before = await label.textContent();
	await list.evaluate((el) => {
		const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
		el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(300)] }));
		el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [touch(120)] }));
	});
	await expect(label).not.toHaveText(before!);
	await page.getByTestId('timeline-today').click();
	await expect(label).toHaveText(before!);

	await row(page, 'Holz bestellen').click();
	const sheet = page.getByRole('dialog');
	await expect(sheet.getByTestId('timeline-start-value')).toContainText(shown(1));
	await sheet.getByTestId('timeline-both-day').click();
	await expect(sheet.getByTestId('timeline-start-value')).toContainText(shown(2));
	await expect(sheet.getByTestId('timeline-due-value')).toContainText(shown(9));
	await both(page, 'handy-detail');
	await sheet.getByRole('button', { name: 'Schließen' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('phone: five tabs keep their names whole from 320 to 430 px; landscape shows the chart', async () => {
	for (const width of [320, 375, 390, 430]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/timeline');
		await expect(page.getByTestId('timeline-list')).toBeVisible();
		await page.evaluate(() => document.fonts.ready);
		const small = await page.locator('[data-testid="phone-dock"] [data-testid^="tab-"]:not([data-testid="tab-search"])').evaluateAll((tabs) =>
			tabs.filter((tab) => parseFloat(getComputedStyle(tab).fontSize) < 11).length);
		expect(small, `${width}px: names below 11 px`).toBe(0);
		const cut = await page.locator('[data-testid="phone-dock"] [data-testid^="tab-"]:not([data-testid="tab-search"])').evaluateAll((tabs) =>
			tabs.filter((tab) => (tab.lastElementChild as HTMLElement).getBoundingClientRect().width > tab.getBoundingClientRect().width).map((tab) => tab.textContent));
		expect(cut, `${width}px`).toEqual([]);
		expect(await noSideScroll(page), `${width}px`).toBe(true);
	}
	await page.setViewportSize({ width: 844, height: 390 });
	await expect(page.getByTestId('timeline-chart')).toBeVisible();
	expect(await noSideScroll(page)).toBe(true);
	await shot(page, 'handy-quer-hell');
});

test('a reader sees everything without handles', async ({ browser }) => {
	const { token } = await api<{ token: string }>('post', '/v1/invitations');
	reader = await signedInPage(browser, 'Nur Leser', token);
	const me = (await (await reader.request.get('/v1/me')).json()) as { id: string };
	await api('put', `/v1/projects/${ids.project}/grants`, { principalType: 'person', principalID: me.id, role: 'read' });
	await reader.setViewportSize(DESKTOP);
	await reader.goto('/timeline');
	await row(reader, 'Fundament gießen').click();
	const detail = reader.getByTestId('timeline-detail');
	await expect(detail.getByTestId('timeline-read-only')).toBeVisible();
	await expect(detail.getByTestId('timeline-due-plus')).toHaveCount(0);
	await expect(detail.getByTestId('timeline-start-minus')).toHaveCount(0);
	await both(reader, 'rechner-nur-ansehen');
	// A project this person cannot see: said in words, with a way back.
	await reader.goto('/timeline?project=' + ids.kitchen);
	await expect(reader.getByTestId('timeline-error')).toContainText('keinen Zugriff');
	await reader.getByRole('button', { name: 'Alle Projekte zeigen' }).click();
	await expect(row(reader, 'Fundament gießen')).toBeVisible();
});

const SIZES = { rechner: DESKTOP, tablet: { width: 820, height: 1180 }, handy: PHONE };

test('every state on every size, light and dark', async () => {
	const empty = (await api<{ id: string }>('post', '/v1/projects', { name: 'Neues Projekt' })).id;
	for (const [name, size] of Object.entries(SIZES)) {
		await page.setViewportSize(size);
		await page.goto('/timeline?project=' + empty);
		await expect(page.getByTestId('timeline-empty-action')).toHaveText('Aufgaben öffnen');
		await both(page, `${name}-ohne-termine`);

		let release = () => {};
		const held = new Promise<void>((r) => (release = r));
		await page.route('**/v1/planning/timeline?*', async (route) => {
			await held;
			await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true}' });
		});
		await page.goto('/timeline');
		await expect(page.getByTestId('timeline-loading')).toBeVisible();
		await both(page, `${name}-laedt`);
		release();
		await expect(page.getByTestId('timeline-error')).toBeVisible();
		await both(page, `${name}-fehler`);
		await page.unroute('**/v1/planning/timeline?*');
	}
	await page.setViewportSize(SIZES.tablet);
	await page.goto('/timeline?project=' + ids.project);
	await expect(page.getByTestId('timeline-chart')).toBeVisible();
	await both(page, 'tablet');
	await page.getByTestId('timeline-group-project').click();
	await shot(page, 'tablet-nach-projekt-hell');
	await page.setViewportSize(PHONE);
	await expect(page.getByTestId('timeline-milestone-name').first()).toBeVisible();
	await shot(page, 'handy-nach-projekt-hell');
	await page.getByTestId('timeline-options').click();
	await both(page, 'handy-ansicht-offen');
	await page.getByTestId('timeline-group-milestone').click();
});

test('many cards stay grouped and readable; on the phone the axis stays at the top', async () => {
	const project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Umzug' })).id;
	for (let i = 0; i < 30; i++) {
		const id = (await api<{ id: string }>('post', '/v1/tasks', { projectID: project, title: `Kiste ${i + 1} packen und beschriften` })).id;
		await api('put', `/v1/planning/tasks/${id}`, { dueAt: due((i % 12) + 1), priority: 0, reminders: [] });
	}
	for (const [name, size] of Object.entries(SIZES)) {
		await page.setViewportSize(size);
		await page.goto('/timeline?project=' + project);
		await expect(page.getByTestId('timeline-row')).toHaveCount(30);
		expect(await noSideScroll(page)).toBe(true);
		await both(page, `${name}-viele`);
	}
	await page.getByTestId('timeline-row').nth(20).scrollIntoViewIfNeeded();
	await expect.poll(async () => (await page.getByTestId('timeline-axis').boundingBox())!.y).toBeLessThan(40);
	await expect(page.getByTestId('timeline-axis')).toBeInViewport();
	await both(page, 'handy-gescrollt');
});

// Card 7DEEAC43: finished and running cards are bars from their history, also old ones without any date. With E2E_SQLITE
// (scripts/web-check.sh) the history is moved into the past, which the API cannot do; without it every bar is one day.
const SQLITE = process.env.E2E_SQLITE ?? '';

test('worked cards are bars from their history, planned ones outlines, per milestone', async () => {
	await page.setViewportSize(DESKTOP);
	const project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Webshop' })).id;
	const task = async (title: string) => (await api<{ id: string }>('post', '/v1/tasks', { projectID: project, title })).id;
	const version = async (id: string) => (await api<{ task: { version: number } }>('get', `/v1/planning/tasks/${id}`)).task.version;
	const status = async (id: string, value: string) => api('patch', `/v1/tasks/${id}`, { version: await version(id), status: value });
	/** Moves the claim and the status changes of a card back by whole days. */
	const age = (id: string, claimed: number, changed: number) => {
		if (!SQLITE) return;
		for (const [kind, days] of [['task.claimed', claimed], ['task.status_changed', changed]] as const)
			execFileSync('sqlite3', ['-cmd', '.timeout 5000', SQLITE, `UPDATE activity_events SET created_at = created_at - ${days * 86_400} WHERE kind = '${kind}' AND task_id = '${id.toUpperCase()}';`]);
	};

	const fonts = await task('Schriften austauschen');
	const menu = await task('Menü beim Seitenwechsel');
	const colors = await task('Farben festlegen');
	const review = await task('Kontaktformular prüfen');
	const draft = await task('Entwurf zeigen');
	const rebuild = await task('Oberfläche umbauen');
	const idea = await task('Ideen für den Herbst sammeln');
	for (const id of [fonts, menu, colors, review]) await api('post', `/v1/tasks/${id}/claim`);
	await status(fonts, 'done');
	await status(colors, 'done');
	await status(review, 'in_review');
	age(fonts, 6, 3);
	age(colors, 3, 2);
	age(review, 5, 1);
	// Only the claim: the running card began four days ago.
	age(menu, 4, 4);
	await api('post', `/v1/tasks/${menu}/progress-notes`, { note: 'Am Handy geprüft', percent: 70 });
	await api('put', `/v1/planning/tasks/${menu}`, { dueAt: due(3), priority: 0, reminders: [] });
	for (const [id, from, to] of [[draft, 2, 4], [rebuild, 6, 12]] as const) {
		await api('put', `/v1/planning/tasks/${id}`, { dueAt: due(to), priority: 0, reminders: [] });
		await api('patch', `/v1/tasks/${id}/schedule`, { version: await version(id), startOn: day(from) });
	}
	// Progress reported on a card nobody has started yet: still only planned.
	await api('post', `/v1/tasks/${draft}/progress-notes`, { note: 'Skizzen liegen bereit', percent: 40 });
	const first = await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: project, title: 'Version 1.0.1', dueAt: due(4) });
	const second = await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: project, title: 'Neue Gestaltung', dueAt: due(14) });
	for (const id of [fonts, menu, review]) await api('put', `/v1/planning/milestones/${first.id}/tasks/${id}`);
	for (const id of [colors, draft, rebuild]) await api('put', `/v1/planning/milestones/${second.id}/tasks/${id}`);

	await page.goto('/timeline?project=' + project);
	const chart = page.getByTestId('timeline-chart');
	await expect(chart.getByTestId('timeline-row')).toHaveCount(6);
	await expect(page.getByTestId('timeline-undated-toggle')).toContainText('Ohne Termin (1)');
	const bar = (id: string) => chart.locator(`[data-testid="timeline-bar"][data-task="${id}" i]`);
	for (const id of [fonts, colors]) await expect(bar(id)).toHaveAttribute('data-state', 'done');
	for (const id of [menu, review]) await expect(bar(id)).toHaveAttribute('data-state', 'running');
	for (const id of [draft, rebuild]) await expect(bar(id)).toHaveAttribute('data-state', 'planned');
	await expect(bar(fonts)).toHaveAttribute('data-kind', 'bar');
	await expect(chart.getByTestId('timeline-rest')).toHaveCount(1);
	await expect(row(page, 'Schriften austauschen')).toContainText('fertig');
	await expect(row(page, 'Menü beim Seitenwechsel')).toContainText('70 %');
	await expect(row(page, 'Kontaktformular prüfen')).toContainText('zur Prüfung');
	await expect(row(page, 'Entwurf zeigen')).toContainText('40 %');
	await expect(bar(draft).getByTestId('timeline-progress')).toHaveCount(0);
	await expect(row(page, 'Oberfläche umbauen')).toContainText('ab ');
	await expect(page.getByTestId('timeline-legend')).toContainText('Geplant');
	if (SQLITE) {
		await expect(row(page, 'Schriften austauschen')).toHaveAttribute('aria-label', new RegExp(`Begonnen .*${shown(-6)}, fertig .*${shown(-3)}`));
		expect((await bar(fonts).boundingBox())!.width).toBeGreaterThan(60);
	}
	expect(await noSideScroll(page)).toBe(true);
	await both(page, 'verlauf-rechner');

	await row(page, 'Schriften austauschen').click();
	const detail = page.getByTestId('timeline-detail');
	await expect(detail.getByTestId('timeline-work-start')).toContainText('Begonnen');
	await expect(detail.getByTestId('timeline-work-end')).toContainText('Fertig am');
	await expect(detail.getByTestId('timeline-start')).toHaveCount(0);
	await both(page, 'verlauf-rechner-detail');

	await page.setViewportSize(SIZES.tablet);
	await page.goto('/timeline?project=' + project);
	await expect(chart.getByTestId('timeline-row')).toHaveCount(6);
	await both(page, 'verlauf-tablet');

	await page.setViewportSize(PHONE);
	await page.goto('/timeline?project=' + project);
	const list = page.getByTestId('timeline-list');
	await expect(list.getByTestId('timeline-row')).toHaveCount(6);
	await expect(list.locator('[data-testid="timeline-bar"][data-state="done"]')).toHaveCount(2);
	expect(await noSideScroll(page)).toBe(true);
	// As in the chart: each milestone stands on the axis at its day, with week lines behind the bars.
	await expect(list.getByTestId('timeline-milestone')).toHaveCount(2);
	await expect(list.getByTestId('timeline-week-line').first()).toBeAttached();
	const x = async (locator: ReturnType<Page['getByTestId']>) => (await locator.boundingBox())!.x;
	const diamonds = list.getByTestId('timeline-milestone');
	expect(await x(diamonds.first())).toBeGreaterThan(await x(list.getByTestId('timeline-today-line').first()));
	expect(await x(diamonds.nth(1))).toBeGreaterThan(await x(diamonds.first()));
	// The legend shows "Heute" in red, so the line in the phone list is red like the one in the chart.
	await expect(page.getByTestId('timeline-today-line').first()).toHaveClass(/bg-destructive/);
	await both(page, 'verlauf-handy');
	await row(page, 'Menü beim Seitenwechsel').click();
	await expect(page.getByRole('dialog').getByTestId('timeline-work-start')).toBeVisible();
	await both(page, 'verlauf-handy-detail');
	await page.setViewportSize(DESKTOP);
});

test('many worked cards: the legend stays in reach above the rows on every size', async () => {
	const project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Relaunch' })).id;
	const version = async (id: string) => (await api<{ task: { version: number } }>('get', `/v1/planning/tasks/${id}`)).task.version;
	const first = await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: project, title: 'Version 2.0', dueAt: due(8) });
	for (let i = 0; i < 34; i++) {
		const title = i < 22 ? `Seite ${i + 1} übertragen` : i < 28 ? `Formular ${i - 21} umbauen` : `Text ${i - 27} überarbeiten`;
		const id = (await api<{ id: string }>('post', '/v1/tasks', { projectID: project, title })).id;
		if (i < 28) {
			await api('post', `/v1/tasks/${id}/claim`);
			if (i < 22) await api('patch', `/v1/tasks/${id}`, { version: await version(id), status: 'done' });
			else await api('post', `/v1/tasks/${id}/progress-notes`, { note: 'In Arbeit', percent: 20 + (i - 22) * 12 });
			if (SQLITE) {
				const [began, ended] = i < 22 ? [6 - (i % 4), 3 - (i % 4)] : [1 + (i % 4), 0];
				for (const [kind, days] of [['task.claimed', began], ['task.status_changed', ended]] as const)
					execFileSync('sqlite3', ['-cmd', '.timeout 5000', SQLITE, `UPDATE activity_events SET created_at = created_at - ${days * 86_400} WHERE kind = '${kind}' AND task_id = '${id.toUpperCase()}';`]);
			}
		} else {
			await api('put', `/v1/planning/tasks/${id}`, { dueAt: due(i - 22), priority: 0, reminders: [] });
			await api('patch', `/v1/tasks/${id}/schedule`, { version: await version(id), startOn: day(i - 26) });
		}
		if (i % 2 === 0) await api('put', `/v1/planning/milestones/${first.id}/tasks/${id}`);
	}
	for (const [name, size] of Object.entries(SIZES)) {
		await page.setViewportSize(size);
		await page.goto('/timeline?project=' + project);
		await expect(page.getByTestId('timeline-row')).toHaveCount(34);
		await expect(page.getByTestId('timeline-legend')).toBeInViewport({ ratio: 1 });
		expect(await noSideScroll(page)).toBe(true);
		await both(page, `verlauf-viele-${name}`);
	}
	// On the phone (the last size) running and planned cards follow the finished ones in order of time. That order needs
	// the backdated history; without it every worked card starts today.
	if (SQLITE) {
		await row(page, 'Text 5 überarbeiten').scrollIntoViewIfNeeded();
		await expect(row(page, 'Formular 1 umbauen')).toBeInViewport();
		await both(page, 'verlauf-viele-handy-unten');
	}
});
