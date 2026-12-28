import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';
import { forgetPages } from './support/device';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu, openDisplay } from './support/project';

// Cards 9E99565E and 3B035C44: the project board in the v2 "dots and device" design. Against the real backend.
// Needs a fresh backend database (bootstrap happens here): scripts/e2e-ci.sh <image> board-v2:chromium
const SHOTS = join(process.env.SHOTS_DIR ?? process.env.E2E_PICTURES ?? tmpdir(), 'board-v2');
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

/** One state on desktop and phone, light and dark, for the pictures on the card. Leaves the desktop size in light. */
async function stateShots(p: Page, name: string) {
	for (const colorScheme of ['light', 'dark'] as const) {
		for (const [device, width, height] of [['desktop', 1440, 950], ['phone', 390, 844]] as const) {
			await p.emulateMedia({ colorScheme });
			await p.setViewportSize({ width, height });
			// A phone has no scrollbar that takes width; the desktop Chromium on Linux does.
			const style = device === 'phone' ? await p.addStyleTag({ content: '*{scrollbar-width:none!important}' }) : null;
			await p.waitForTimeout(300);
			await p.screenshot({ path: join(SHOTS, `state-${name}-${device}-${colorScheme}.png`), animations: 'disabled' });
			await style?.evaluate((e) => (e as Element).remove());
		}
	}
	await p.emulateMedia({ colorScheme: 'light' });
	await p.setViewportSize({ width: 1440, height: 950 });
}

test('setup: a shop project with four columns, progress and an open question', async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	// The seeded due dates are fixed; without a fixed clock the chip reads "overdue" from 28 Dec 2026 on.
	await page.clock.setFixedTime(new Date('2026-12-27T09:00:00Z'));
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
	const card = boardCard('Warenkorb bauen');
	await expect(card.getByTestId('card-question')).toHaveText('Seitenfenster oder eigene Seite?');
	await card.getByRole('button', { name: 'Frage beantworten' }).click();
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('card-dialog')).toHaveCount(0);
});

test('the page sits in a raised body and the columns use its full height', async () => {
	const body = (await page.getByTestId('page-body').boundingBox())!;
	expect(body.y).toBeGreaterThan(8);
	expect(body.y + body.height).toBeLessThan(950 - 8);
	// A person never scrolls the page to reach the end of a column.
	expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
	for (const box of await Promise.all((await page.getByTestId('board-lane').all()).map((l) => l.boundingBox()))) {
		expect(box!.y).toBeLessThan(950 / 5);
		expect(body.y + body.height - (box!.y + box!.height)).toBeLessThan(28);
	}
});

test('the front of a card stays quiet: no number, no times, no agent line', async () => {
	const front = boardCard('Testbestellungen');
	await expect(front).toHaveText(/^\s*Testbestellungen\s*2\. Jan\.\s*$/);
	await expect(front.locator('time')).toHaveCount(0);
	// Check circle and menu wait for the pointer.
	const keys = front.getByTestId('board-card-check').locator('xpath=..');
	await page.mouse.move(0, 0);
	await expect(keys).toHaveCSS('opacity', '0');
	await front.hover();
	await expect(keys).toHaveCSS('opacity', '1');
	await page.mouse.move(0, 0);
});

test('orange belongs to the talk key: nothing inside the page uses it', async () => {
	const orange = await page.getByTestId('page-body').evaluate((body) => {
		const probe = document.createElement('i');
		probe.style.color = 'var(--accent-default)';
		body.append(probe);
		const accent = getComputedStyle(probe).color;
		probe.remove();
		return [...body.querySelectorAll('*')]
			.filter((el) => el.getClientRects().length > 0)
			.filter((el) => ['color', 'backgroundColor', 'fill', 'stroke', 'borderTopColor'].some((k) => getComputedStyle(el)[k as 'color'] === accent))
			.map((el) => el.outerHTML.slice(0, 120));
	});
	expect(orange).toEqual([]);
});

test('a new column comes from the project menu', async () => {
	await (await inProjectMenu(page, 'add-column')).click();
	const form = page.getByTestId('board-add-column');
	await expect(form.getByLabel('Name der Spalte')).toBeFocused();
	await form.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(form).toHaveCount(0);
});

test('the view switch sits in the header only, not in the display menu', async () => {
	const view = page.getByRole('group', { name: 'Ansicht' });
	await expect(view.getByRole('button', { name: 'Board' })).toHaveAttribute('aria-pressed', 'true');
	await view.getByRole('button', { name: 'Liste' }).click();
	await expect(page.getByTestId('board')).toHaveCount(0);
	await view.getByRole('button', { name: 'Board' }).click();
	await expect(page.getByTestId('board')).toBeVisible();
	await openDisplay(page);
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
	await expect(due).toHaveText(/^\s*28\. Dez\.\s*$/);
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
	expect((await page.getByTestId('task-heading').boundingBox())!.height, 'the name stays on one line').toBeLessThan(60);
	const gap = await lane('Offen').getByTestId('lane-screen').evaluate((screen) => {
		const count = screen.querySelector('[data-testid="lane-count"]')!.getBoundingClientRect();
		const lit = screen.querySelector('circle.fill-screen-ink')?.getBoundingClientRect();
		return lit && lit.width > 0 ? lit.left - count.right : Infinity;
	});
	expect(gap).toBeGreaterThanOrEqual(20);
	// The waiting mark beside it does not cut the project name in the side panel.
	const name = page.getByTestId('side-panel').getByTestId('project-name').filter({ hasText: 'Hofladen-Webshop' });
	await expect.poll(() => name.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
	const spare = await lane('Offen').locator('form input').evaluate((input: HTMLInputElement) => {
		const style = getComputedStyle(input);
		const context = document.createElement('canvas').getContext('2d')!;
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		return input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - context.measureText(input.placeholder).width;
	});
	expect(spare).toBeGreaterThanOrEqual(8);
});

test('phone: two columns side by side, menus by touch, the bar covers little', async ({ browser }) => {
	const context = await browser.newContext({ storageState: await page.context().storageState(), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	const phone = await context.newPage();
	try {
		await phone.goto(`/project/${projectID}/board`);
		await expect(phone.getByTestId('board-lane')).toHaveCount(4, { timeout: 20_000 });
		const lanes = await Promise.all([0, 1].map(async (i) => (await phone.getByTestId('board-lane').nth(i).boundingBox())!));
		expect(lanes[0]!.x).toBeGreaterThanOrEqual(0);
		expect(lanes[1]!.x + lanes[1]!.width).toBeLessThanOrEqual(390);
		// The first card shows in the upper half (before: the board only began there).
		expect((await phone.getByTestId('board-card').first().boundingBox())!.y).toBeLessThan(844 / 2);

		// Holding a card opens its menu; letting go does not open the card.
		const target = phone.getByTestId('board-card').filter({ hasText: 'Testbestellungen' });
		const box = (await target.boundingBox())!;
		const cdp = await context.newCDPSession(phone);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 40, y: box.y + 20 }] });
		await expect(phone.getByTestId('task-menu-done')).toBeVisible();
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(phone.getByTestId('task-menu-done')).toBeVisible();
		await expect(phone.getByTestId('card-dialog')).toHaveCount(0);
		await phone.keyboard.press('Escape');

		// Tapping the screen of a column opens the column menu; a task is added from there.
		await phone.getByTestId('lane-screen').first().tap();
		await phone.getByTestId('column-add-task').tap();
		const line = phone.getByTestId('lane-add').first().getByRole('textbox');
		await expect(line).toBeFocused();
		await line.fill('Etiketten drucken');
		await line.press('Enter');
		await expect(phone.getByTestId('board-card').filter({ hasText: 'Etiketten drucken' })).toBeVisible();

		await target.tap();
		await expect(phone.getByTestId('card-dialog')).toBeVisible();
	} finally {
		await context.close();
	}
	const added = ((await (await page.request.get(`/v1/tasks?projectID=${projectID}`)).json()) as { id: string; title: string }[]).find((x) => x.title === 'Etiketten drucken')!;
	expect((await page.request.delete(`/v1/tasks/${added.id}`, json)).ok()).toBeTruthy();
});

test('a failed read of progress and questions is said and can be retried', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	const list = /\/v1\/command-center\?.*view=list/;
	await page.route(list, (r) => r.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
	await page.goto(`/project/${projectID}/board`);
	const notice = page.getByTestId('cards-failed');
	await expect(notice).toContainText('Fortschritt und Fragen konnten nicht geladen werden.');
	await stateShots(page, 'error');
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
	// The placeholder waits 150 ms, then the columns stand where the board will be.
	const waiting = page.getByTestId('card-skeleton');
	await expect.poll(() => waiting.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
	expect((await waiting.boundingBox())!.width).toBeGreaterThan(900);
	await stateShots(page, 'loading');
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
	await stateShots(page, 'full');

	const empty = (await post('/v1/projects', { name: 'Vereinsfest' })).id;
	for (const name of ['Offen', 'Erledigt']) await post(`/v1/projects/${empty}/columns`, { name, isDone: name === 'Erledigt' });
	await page.goto(`/project/${empty}/board`);
	await expect(page.getByTestId('board-lane')).toHaveCount(2);
	// An empty board names the first step, on the phone as well; the key opens the line in the first column.
	const first = page.getByTestId('board-first-task');
	await expect(first).toHaveText('Erste Aufgabe anlegen');
	await waitForStableVisuals(page);
	await stateShots(page, 'empty');
	await first.click();
	await expect(lane('Offen').getByTestId('lane-add').getByRole('textbox')).toBeFocused();
	await expect(first).toHaveCount(0);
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

test('with the assistant beside the board the project name stays on one line', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	await page.goto(`/project/${projectID}/board`);
	await page.getByTestId('assistant-toggle').click();
	await expect(page.getByTestId('assistant-panel')).toBeVisible();
	const name = page.getByTestId('task-heading');
	await expect(name).toHaveText('Hofladen-Webshop');
	await expect.poll(async () => (await name.boundingBox())!.height).toBeLessThan(50);
	await page.getByTestId('assistant-toggle').click();
	await expect(page.getByTestId('assistant-panel')).toHaveCount(0);
});

test('on a narrow phone the project menu stays beside the name, also when the name wraps', async () => {
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto(`/project/${projectID}/board`);
	const name = page.getByTestId('task-heading');
	const menu = page.getByTestId('project-more');
	await expect(name).toHaveText('Hofladen-Webshop');
	// The menu follows the last letter of the name, on the same line: no gap of empty space in between.
	await expect.poll(async () => {
		const last = await name.evaluate((h) => {
			const range = document.createRange();
			range.selectNodeContents(h);
			const lines = [...range.getClientRects()].filter((r) => r.width > 0);
			const line = lines.reduce((a, b) => (b.bottom > a.bottom ? b : a));
			return { right: line.right, top: line.top, bottom: line.bottom };
		});
		const box = (await menu.boundingBox())!;
		const middle = box.y + box.height / 2;
		return { gap: Math.round(box.x - last.right) <= 12, line: middle > last.top && middle < last.bottom };
	}).toEqual({ gap: true, line: true });
});

test('a reader sees the board with the notice and without a line to add tasks', async ({ browser }) => {
	const { token } = await post<{ token: string }>('/v1/invitations', {});
	const reader = await signedInPage(browser, 'Mia Leserin', token);
	const me = (await (await reader.request.get('/v1/me')).json()) as { id: string };
	const grant = await page.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: me.id, role: 'read' } });
	expect(grant.ok(), await grant.text()).toBeTruthy();
	await reader.setViewportSize({ width: 1440, height: 950 });
	await reader.goto(`/project/${projectID}/board`);
	await expect(reader.getByTestId('access-banner')).toBeVisible({ timeout: 20_000 });
	await expect(reader.getByTestId('board-lane')).toHaveCount(4);
	await expect(reader.getByTestId('lane-add')).toHaveCount(0);
	// The open question cannot be answered by a reader, so the head does not announce it either.
	await expect(reader.getByTestId('project-summary')).toContainText('Aufgaben erledigt');
	await expect(reader.getByTestId('project-summary')).not.toContainText('Frage');
	// The key for a new task is on every page; here it must not offer the project that is locked for this person.
	await reader.getByTestId('create-task-open').click();
	await expect(reader.getByTestId('card-draft')).toBeVisible();
	await expect(reader.getByTestId('card-draft').locator(`option[value="${projectID}"]`)).toBeDisabled();
	await expect(reader.getByTestId('card-draft').locator('select').filter({ has: reader.locator(`option[value="${projectID}"]`) })).not.toHaveValue(projectID);
	await reader.keyboard.press('Escape');
	await expect(reader.getByTestId('card-draft')).toHaveCount(0);
	await waitForStableVisuals(reader);
	await stateShots(reader, 'reader');
	await reader.context().close();
});
