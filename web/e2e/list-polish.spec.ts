import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { textContrast } from './support/contrast';
import { signedInPage } from './support/session';

// Card 1409132C: status beside the title, inbox hint in "Aufgaben", one column, stronger active entry in dark.
// Needs a fresh backend database: scripts/web-check.sh list-polish
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let projectID = '';

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'one browser is enough for layout positions');
	page = await signedInPage(browser, 'Alex Beispiel');
	projectID = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Gartenhaus renovieren' } })).json()).id;
});
test.afterAll(async () => {
	await page?.context().close();
});

async function addTask(title: string, status?: 'in_progress' | 'in_review') {
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title } })).json();
	if (status) expect((await page.request.patch(`/v1/tasks/${task.id}`, { ...json, data: { version: task.version, status } })).ok()).toBeTruthy();
}
const box = async (l: Locator) => (await l.boundingBox())!;
/** Right edge of the written title (the button box may be wider than its text). */
const textRight = (l: Locator) =>
	l.evaluate((el) => {
		const range = document.createRange();
		range.selectNodeContents(el);
		return range.getBoundingClientRect().right;
	});
// Never above 0; Linux Chromium reserves the scrollbar and then answers a negative number (-15).
const noSideScroll = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('empty day without inbox tasks: button only, no inbox hint', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/tasks');
	await expect(page.getByTestId('planning-empty-add')).toBeVisible();
	await expect(page.getByTestId('planning-inbox-hint')).toHaveCount(0);
});

test('empty day with inbox tasks: hint with link to the inbox, the button stays', async () => {
	await addTask('Fenster ausmessen und bestellen');
	await page.goto('/tasks');
	const hint = page.getByTestId('planning-inbox-hint');
	await expect(hint).toContainText('1 Aufgabe wartet im Eingang.');
	await addTask('Dach abdichten', 'in_progress');
	await addTask('Angebot vom Dachdecker mit zwei weiteren Angeboten vergleichen und zurückrufen', 'in_review');
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/tasks');
	await expect(hint).toContainText('3 Aufgaben warten im Eingang.');
	await expect(page.getByTestId('planning-empty-add')).toBeVisible();
	expect(await noSideScroll()).toBeLessThanOrEqual(0);
	await page.getByRole('link', { name: 'Eingang öffnen' }).click();
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await expect(page.getByTestId('tasks-segment-inbox')).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('tasks-segment-inbox')).toBeFocused();
	await expect(page.getByTestId('inbox-item')).toHaveCount(3);
});

const row = (title: string) => page.getByTestId('task-item').filter({ hasText: title });

test('project on the phone: the status sits under the title', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${projectID}`);
	for (const name of ['Dach abdichten', 'Angebot vom Dachdecker']) {
		const title = await box(row(name).getByTestId('task-title'));
		const status = await box(row(name).getByTestId('task-status'));
		expect(status.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
		expect(Math.abs(status.x - title.x)).toBeLessThanOrEqual(1);
	}
	expect(await noSideScroll()).toBeLessThanOrEqual(0);
});

test('project on the computer: the status follows the title directly', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/project/${projectID}`);
	const title = await box(row('Dach abdichten').getByTestId('task-title'));
	const status = await box(row('Dach abdichten').getByTestId('task-status'));
	const gap = status.x - (await textRight(row('Dach abdichten').getByTestId('task-title')));
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThanOrEqual(16);
	expect(Math.abs(status.y + status.height / 2 - (title.y + title.height / 2))).toBeLessThanOrEqual(3);
});

test('"Aufgaben" uses the same column as a project', async () => {
	for (const width of [1280, 1600]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(`/project/${projectID}`);
		const inProject = await box(page.getByTestId('task-item').first());
		await page.goto('/tasks/inbox');
		const inTasks = await box(page.getByTestId('inbox-item').first());
		expect(Math.round(inTasks.x)).toBe(Math.round(inProject.x));
		expect(Math.round(inTasks.width)).toBe(Math.round(inProject.width));
		expect(Math.round((await box(page.getByTestId('view-heading'))).x)).toBe(Math.round(inProject.x));
	}
});

/** Fill of the active sidebar entry against the sidebar itself; a bar at its left edge was given up (HITL 23.12.). */
const activeEntry = () =>
	page.getByTestId('area-tasks').evaluate((el) => {
		const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')!;
		const luminance = (colors: string[]) => {
			for (const c of colors) {
				ctx.fillStyle = c;
				ctx.fillRect(0, 0, 1, 1);
			}
			const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).map((v) => {
				const s = v / 255;
				return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const sidebar = getComputedStyle(el.closest('nav')!).backgroundColor;
		const bar = getComputedStyle(el, '::before');
		const base = luminance([sidebar]);
		const fill = luminance([sidebar, getComputedStyle(el).backgroundColor]);
		return { ratio: (fill + 0.05) / (base + 0.05), bar: bar.content === 'none' ? 0 : parseFloat(bar.width) };
	});

test('active menu entry: a clearly raised key in dark and light, without a marker bar', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.goto('/tasks');
	const active = page.getByTestId('area-tasks');
	await expect(active).toHaveAttribute('aria-current', 'page');
	await expect.poll(async () => (await activeEntry()).ratio).toBeGreaterThanOrEqual(1.4);
	expect((await activeEntry()).bar).toBe(0);
	await expect.poll(() => textContrast(active)).toBeGreaterThanOrEqual(4.5);
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
	expect((await activeEntry()).bar).toBe(0);
	await expect.poll(() => textContrast(active)).toBeGreaterThanOrEqual(4.5);
});

test('the status text is readable in dark and light', async () => {
	for (const colorScheme of ['dark', 'light'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto(`/project/${projectID}`);
		for (const name of ['Dach abdichten', 'Angebot vom Dachdecker']) await expect.poll(() => textContrast(row(name).getByTestId('task-status'))).toBeGreaterThanOrEqual(4.5);
	}
});
