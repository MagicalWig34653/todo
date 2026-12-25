import { expect, test, type Page } from './support/systemprotokolle';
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
	await api('put', `/v1/planning/milestones/${second.id}/tasks/${ids.read}`);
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
	await expect(chart).toContainText('3 Tage zu spät: Vorgänger endet nach dem Beginn');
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
	const saved = await api<{ rows: { title: string; start: string; end: string }[] }>('get', `/v1/planning/timeline?from=${day(-30)}&to=${day(60)}&timeZone=Europe/Berlin`);
	expect(saved.rows.find((r) => r.title.startsWith('Holz'))).toMatchObject({ start: day(1), end: day(8) });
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

test('earlier and later move the window, "Heute" comes back; empty window says what is missing', async () => {
	await page.goto('/timeline?project=' + ids.kitchen);
	await expect(page.getByTestId('timeline-row')).toHaveCount(1);
	await page.getByTestId('timeline-earlier').click();
	await page.getByTestId('timeline-earlier').click();
	await expect(page.getByTestId('timeline')).toContainText('In diesem Zeitraum liegen keine Termine.');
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
	await sheet.getByRole('button', { name: 'Schließen' }).last().click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('phone: five tabs keep their names whole from 320 to 430 px; landscape shows the chart', async () => {
	for (const width of [320, 375, 390, 430]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto('/timeline');
		await expect(page.getByTestId('timeline-list')).toBeVisible();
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
	await shot(reader, 'rechner-nur-ansehen-hell');
	// A project this person cannot see: said in words, with a way back.
	await reader.goto('/timeline?project=' + ids.kitchen);
	await expect(reader.getByTestId('timeline-error')).toContainText('keinen Zugriff');
	await reader.getByRole('button', { name: 'Alle Projekte zeigen' }).click();
	await expect(row(reader, 'Fundament gießen')).toBeVisible();
});
