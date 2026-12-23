import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';
import { forgetPages } from './support/device';
import { waitForStableVisuals } from './support/visuals';

// Card 9E99565E: the project board in the v2 "dots and device" design. Against the real backend.
// Needs a fresh backend database (bootstrap happens here): scripts/e2e-ci.sh <image> board-v2:chromium
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), 'board-v2');
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });

let page: Page;
let projectID = '';
let openColumnID = '';

async function post<T = { id: string; version: number }>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

async function card(columnID: string, title: string, due: string, status?: string) {
	const task = await post<{ id: string; version: number }>('/v1/tasks', { projectID, title, columnID });
	const planning = await page.request.put(`/v1/planning/tasks/${task.id}`, { ...json, data: { priority: 0, reminders: [], dueAt: `${due}T12:00:00Z`, plannedAt: null } });
	expect(planning.ok(), await planning.text()).toBeTruthy();
	if (status) {
		const patch = await page.request.patch(`/v1/tasks/${task.id}`, { ...json, data: { version: task.version, status } });
		expect(patch.ok(), await patch.text()).toBeTruthy();
	}
	return task.id;
}

const boardCard = (title: string) => page.getByTestId('board-card').filter({ hasText: title });
const lane = (name: string) => page.locator(`[data-testid="board-lane"][data-name="${name}"]`);

test('setup: a shop project with four columns, progress and an open question', async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	await page.setViewportSize({ width: 1440, height: 950 });
	projectID = (await post('/v1/projects', { name: 'Hofladen-Webshop' })).id;
	const column = async (name: string, isDone = false) => (await post(`/v1/projects/${projectID}/columns`, { name, isDone })).id;
	const open = (openColumnID = await column('Offen'));
	const doing = await column('In Arbeit');
	const review = await column('In Prüfung');
	const done = await column('Erledigt', true);
	await card(open, 'Testbestellungen', '2027-01-02');
	await card(open, 'Bezahlseite', '2026-12-18');
	const cart = await card(doing, 'Warenkorb bauen', '2026-12-28', 'in_progress');
	await card(review, 'Versandkosten', '2027-01-04', 'in_review');
	await card(done, 'Sortiment erfassen', '2026-12-19', 'done');
	await card(done, 'Farben festlegen', '2026-12-17', 'done');
	await post(`/v1/tasks/${cart}/acceptance-criteria`, { text: 'Artikel lassen sich hineinlegen', completed: true });
	await post(`/v1/tasks/${cart}/acceptance-criteria`, { text: 'Summe stimmt' });
	await post(`/v1/tasks/${cart}/questions`, { prompt: 'Seitenfenster oder eigene Seite?', options: ['Seitenfenster', 'Eigene Seite'], blocking: true });
	await page.goto(`/project/${projectID}/board`);
	await expect(page.getByTestId('board-lane')).toHaveCount(4, { timeout: 20_000 });
});

test('every column has a dot screen with its name and count, the header sums up the project', async () => {
	await expect(page.getByTestId('lane-screen')).toHaveCount(4);
	await expect(lane('Offen').getByTestId('lane-screen').getByTestId('lane-count')).toHaveText('2');
	await expect(lane('Erledigt').getByTestId('lane-screen')).toContainText('Erledigt');
	await expect(page.getByTestId('project-summary')).toHaveText('2 von 6 Aufgaben erledigt · 1 Frage an dich');
});

test('cards show their progress as ticks and a waiting question with its key', async () => {
	await expect(boardCard('Warenkorb bauen').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
	await expect(boardCard('Sortiment erfassen').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
	await expect(boardCard('Testbestellungen').getByRole('progressbar')).toHaveCount(0);
	await expect(boardCard('Versandkosten')).toHaveAttribute('data-review', '');
	const question = boardCard('Warenkorb bauen').getByTestId('card-question');
	await expect(question).toContainText('Seitenfenster oder eigene Seite?');
	await question.getByRole('button', { name: 'Frage beantworten' }).click();
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('card-dialog')).toHaveCount(0);
});

test('the view switch sits in the header only, not in the display menu', async () => {
	const view = page.getByRole('group', { name: 'Ansicht' });
	await expect(view.getByRole('button', { name: 'Board' })).toHaveAttribute('aria-pressed', 'true');
	await view.getByRole('button', { name: 'Liste' }).click();
	await expect(page.getByTestId('board')).toHaveCount(0);
	await view.getByRole('button', { name: 'Board' }).click();
	await expect(page.getByTestId('board')).toBeVisible();
	await page.getByTestId('display-menu').click();
	await expect(page.getByRole('dialog', { name: 'Anzeige' }).getByRole('button', { name: 'Board' })).toHaveCount(0);
	await page.keyboard.press('Escape');
});

for (const [device, width, height] of [['desktop', 1440, 950], ['tablet', 834, 1112], ['phone', 390, 844]] as const) {
	test(`${device}: light and dark without page overflow`, async () => {
		await page.setViewportSize({ width, height });
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await page.goto(`/project/${projectID}/board`);
			await expect(page.getByTestId('board-lane')).toHaveCount(4, { timeout: 20_000 });
			await expect(boardCard('Warenkorb bauen').getByTestId('card-question')).toBeVisible();
			await waitForStableVisuals(page);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${device} ${colorScheme}`).toBeLessThanOrEqual(0);
			await page.screenshot({ path: join(SHOTS, `${device}-${colorScheme}.png`), animations: 'disabled' });
		}
	});
}

test('an overdue card says so in words, not by colour alone', async () => {
	await page.goto(`/project/${projectID}/board`);
	await expect(boardCard('Bezahlseite').getByTestId('card-due')).toContainText('Überfällig');
	await expect(boardCard('Testbestellungen').getByTestId('card-due')).not.toContainText('Überfällig');
	await expect(boardCard('Sortiment erfassen').getByTestId('card-due')).not.toContainText('Überfällig');
	// Also on the narrow tablet columns the words stay inside their chip.
	await page.setViewportSize({ width: 834, height: 1112 });
	const spill = await boardCard('Bezahlseite').getByTestId('card-due').evaluate((chip) => {
		const right = chip.getBoundingClientRect().right;
		return Math.max(...[...chip.querySelectorAll('*')].map((part) => part.getBoundingClientRect().right - right));
	});
	expect(spill).toBeLessThanOrEqual(0);
});

// Findings of the acceptance run (runtime/abnahmen/f-552dc071.md).
test('the due chip is short and shares its row with the ticks', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	await page.goto(`/project/${projectID}/board`);
	const due = boardCard('Warenkorb bauen').getByTestId('card-due');
	await expect(due).toHaveText(/^\s*28\. Dez\.,\s+\d\d:\d\d\s*$/);
	// The ticks arrive with the second read; measuring before that would see the one-line chip.
	await expect(boardCard('Warenkorb bauen').getByRole('progressbar')).toBeVisible();
	const chip = (await due.boundingBox())!;
	const ticks = (await boardCard('Warenkorb bauen').getByRole('progressbar').boundingBox())!;
	expect(Math.abs(chip.y + chip.height / 2 - (ticks.y + ticks.height / 2))).toBeLessThan(6);
});

test('a waiting card marks one tick in the signal colour, the column name lines up with its count', async () => {
	await expect(boardCard('Warenkorb bauen').locator('[data-slot="ticks"] i.bg-signal')).toHaveCount(1);
	await expect(boardCard('Sortiment erfassen').locator('[data-slot="ticks"] i.bg-signal')).toHaveCount(0);
	const name = (await lane('Offen').getByTestId('lane-title').boundingBox())!;
	const count = (await lane('Offen').getByTestId('lane-count').boundingBox())!;
	// The column has a colour dot only when one was chosen; without it name and count start on one line.
	expect(Math.abs(name.x - count.x)).toBeLessThan(3);
});

test('tablet: the count stands apart from its dots and the quick-add text is whole', async () => {
	await page.setViewportSize({ width: 834, height: 1112 });
	await page.goto(`/project/${projectID}/board`);
	await expect(page.getByTestId('board-lane')).toHaveCount(4);
	const gap = await lane('Offen').getByTestId('lane-screen').evaluate((screen) => {
		const count = screen.querySelector('[data-testid="lane-count"]')!.getBoundingClientRect();
		const lit = screen.querySelector('circle.fill-screen-ink')?.getBoundingClientRect();
		return lit && lit.width > 0 ? lit.left - count.right : Infinity;
	});
	expect(gap).toBeGreaterThanOrEqual(20);
	const spare = await lane('Offen').locator('form input').evaluate((input: HTMLInputElement) => {
		const style = getComputedStyle(input);
		const context = document.createElement('canvas').getContext('2d')!;
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		return input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - context.measureText(input.placeholder).width;
	});
	expect(spare).toBeGreaterThanOrEqual(8);
});

test('a failed read of progress and questions is said and can be retried', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	const list = /\/v1\/command-center\?.*view=list/;
	await page.route(list, (r) => r.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
	await page.goto(`/project/${projectID}/board`);
	const notice = page.getByTestId('cards-failed');
	await expect(notice).toContainText('Fortschritt und Fragen konnten nicht geladen werden.');
	await page.screenshot({ path: join(SHOTS, 'state-error.png'), animations: 'disabled' });
	await page.unroute(list);
	await notice.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(notice).toHaveCount(0);
	await expect(boardCard('Warenkorb bauen').getByTestId('card-question')).toBeVisible();
});

test('pictures of the states: loading, empty, a full column, warm cream', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	// The device pictures leave the dark scheme behind; cream on top of it would be a mix nobody can choose.
	await page.emulateMedia({ colorScheme: 'light' });
	let release = () => {};
	const gate = new Promise<void>((r) => (release = r));
	await page.route(/\/v1\/projects\/[^/]+\/board/, async (r) => {
		await gate;
		await r.continue();
	});
	// A device that has not seen the page: otherwise the last state is on screen without a placeholder.
	await forgetPages(page);
	await page.goto(`/project/${projectID}/board`);
	// The placeholder stays invisible for its first 150 ms; a picture taken before that shows an empty page.
	await expect.poll(() => page.getByTestId('card-skeleton').evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
	await page.screenshot({ path: join(SHOTS, 'state-loading.png') });
	release();
	await page.unrouteAll({ behavior: 'wait' });

	await page.evaluate(() => document.documentElement.classList.add('cream'));
	await expect(boardCard('Warenkorb bauen').getByTestId('card-question')).toBeVisible();
	await waitForStableVisuals(page);
	await page.screenshot({ path: join(SHOTS, 'state-cream.png'), animations: 'disabled' });

	for (let i = 1; i <= 14; i++) await post('/v1/tasks', { projectID, title: `Lieferant ${i} anschreiben`, columnID: openColumnID });
	await page.reload();
	await expect(lane('Offen').getByTestId('lane-count')).toHaveText('16');
	await expect(boardCard('Warenkorb bauen').getByRole('progressbar')).toBeVisible();
	await waitForStableVisuals(page);
	await page.screenshot({ path: join(SHOTS, 'state-full.png'), animations: 'disabled' });

	const empty = (await post('/v1/projects', { name: 'Vereinsfest' })).id;
	for (const name of ['Offen', 'Erledigt']) await post(`/v1/projects/${empty}/columns`, { name, isDone: name === 'Erledigt' });
	await page.goto(`/project/${empty}/board`);
	await expect(page.getByTestId('board-lane')).toHaveCount(2);
	await waitForStableVisuals(page);
	await page.screenshot({ path: join(SHOTS, 'state-empty.png'), animations: 'disabled' });
});

test('pictures of the states: a card hovered and pressed', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	await page.goto(`/project/${projectID}/board`);
	const target = boardCard('Versandkosten');
	await expect(target).toBeVisible();
	await waitForStableVisuals(page);
	const box = (await target.boundingBox())!;
	const clip = { x: box.x - 24, y: box.y - 24, width: box.width + 48, height: box.height + 48 };
	const shot = (name: string) => page.screenshot({ path: join(SHOTS, `state-${name}.png`), clip });
	await shot('rest');
	// Upper edge: no key of the card sits there.
	await page.mouse.move(box.x + box.width / 2, box.y + 6);
	await page.waitForTimeout(400);
	await shot('hover');
	await page.mouse.down();
	await page.waitForTimeout(400);
	await shot('pressed');
	await page.mouse.move(0, 0);
	await page.mouse.up();
});

test('a reader sees the board with the notice and locked quick-add fields', async ({ browser }) => {
	const { token } = await post<{ token: string }>('/v1/invitations', {});
	const reader = await signedInPage(browser, 'Mia Leserin', token);
	const me = (await (await reader.request.get('/v1/me')).json()) as { id: string };
	const grant = await page.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: me.id, role: 'read' } });
	expect(grant.ok(), await grant.text()).toBeTruthy();
	await reader.setViewportSize({ width: 1440, height: 950 });
	await reader.goto(`/project/${projectID}/board`);
	await expect(reader.getByTestId('access-banner')).toBeVisible({ timeout: 20_000 });
	await expect(reader.getByTestId('board-lane')).toHaveCount(4);
	for (const field of await reader.getByTestId('board-lane').locator('form input').all()) await expect(field).toBeDisabled();
	await waitForStableVisuals(reader);
	await reader.screenshot({ path: join(SHOTS, 'state-reader.png'), animations: 'disabled' });
	await reader.context().close();
});
