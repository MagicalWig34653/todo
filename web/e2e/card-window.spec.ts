import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Needs a fresh backend database. Run on its own: scripts/web-check.sh card-window
// UX step 2 "Ein Kartenfenster" (card 5D791330, design/ux-konzept/konzept.md §4 "Karte und Zeilen"):
// - one window per card: the old task window ("Details", `?task=`) is gone, `?task=<id>` becomes `?card=task:<id>`;
// - list rows show the check box and the title (opens the card); status, move and delete sit in the row menu
//   ("⋯", right click, long press);
// - the card window has three tabs: Übersicht · Verlauf (activity + report) · Technik (pipeline, live; only with data).
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let projectID = '';
let ids = { report: '', plain: '', gone: '', other: '' };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const dialog = () => page.getByTestId('card-dialog');
const taskOf = async (id: string) => (await (await page.request.get(`/v1/tasks/${id}/context`)).json()).task;
const row = (title: string) => page.getByTestId('task-item').filter({ hasText: title }).first();

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Kartenfenster Tester');
	const project = await post<{ id: string }>('/v1/projects', { name: 'Fensterprojekt' });
	projectID = project.id;
	const other = await post<{ id: string }>('/v1/projects', { name: 'Zielprojekt' });
	const mk = async (title: string) => (await post<{ id: string }>('/v1/tasks', { projectID, title })).id;
	const report = await mk('Aufgabe mit Bericht');
	await post(`/v1/tasks/${report}/claim`, { agentName: 'Claude Code' });
	await post(`/v1/tasks/${report}/progress-notes`, { note: 'Erster Schritt erledigt', percent: 40 });
	const plain = await mk('Schlichte Aufgabe');
	const gone = await mk('Wird gelöscht');
	ids = { report, plain, gone, other: other.id };
	// Due today, so the card is also in the planning list "Heute" (today 00:01 local: "now + 1 h" fails after 23:00).
	const today = new Date();
	today.setHours(0, 1, 0, 0);
	const r = await page.request.put(`/v1/planning/tasks/${plain}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: today.toISOString() } });
	expect(r.status()).toBeLessThan(300);
});
test.afterAll(async () => {
	await page?.context().close();
});

test('a list row has the check box, the title and a menu; the title opens the card window', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/project/${projectID}/list`);
	const r = row('Schlichte Aufgabe');
	await expect(r).toBeVisible();
	await expect(r.getByRole('checkbox')).toBeVisible();
	await expect(r.getByTestId('task-menu')).toHaveAccessibleName('Aktionen für „Schlichte Aufgabe“');
	// The old row controls are gone.
	for (const name of [/^Details/, /groß öffnen/, /^Bearbeiten/]) await expect(r.getByRole('button', { name })).toHaveCount(0);
	await expect(r.getByRole('combobox')).toHaveCount(0);
	await r.getByTestId('task-title').click();
	await expect(dialog()).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`\\?card=task:${ids.plain}$`));
	await expect(dialog().getByRole('tab')).toHaveText(['Übersicht', 'Verlauf']);
	await expect(page.getByTestId('task-dialog')).toHaveCount(0);
	// Planning saves at once in the window: there is no save button any more.
	await expect(dialog().getByRole('button', { name: 'Planung speichern' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(dialog()).toBeHidden();
});

test('the row menu sets the status and deletes after a confirmation; right click opens the same menu', async () => {
	await page.goto(`/project/${projectID}/list`);
	await row('Schlichte Aufgabe').getByTestId('task-menu').click();
	await page.getByTestId('task-menu-status-in_progress').click();
	await expect.poll(async () => (await taskOf(ids.plain)).status).toBe('in_progress');
	// The row still says what is going on (read-only, no control).
	await expect(row('Schlichte Aufgabe').getByTestId('task-status')).toHaveText('In Arbeit');
	await row('Wird gelöscht').getByTestId('task-title').click({ button: 'right' });
	await expect(page.getByTestId('task-menu-delete')).toBeVisible();
	await page.getByTestId('task-menu-delete').click();
	await expect(page.getByTestId('task-delete-confirm')).toContainText('Wird gelöscht');
	await page.getByTestId('task-delete-yes').click();
	await expect(row('Wird gelöscht')).toHaveCount(0);
	expect((await page.request.get(`/v1/tasks/${ids.gone}/context`)).status()).toBe(404);
});

test('the row menu moves a card into another project', async () => {
	await page.goto(`/project/${projectID}/list`);
	await row('Schlichte Aufgabe').getByTestId('task-menu').click();
	await page.getByTestId('task-menu-move').click();
	// The move form lives in the card window (one place for moving, with its notes about subtasks).
	await expect(dialog().getByTestId('card-move')).toBeVisible();
	await dialog().getByTestId('card-move-target').selectOption(ids.other);
	await dialog().getByTestId('card-move-submit').click();
	await expect(dialog().getByTestId('card-move-done')).toContainText('Zielprojekt');
	await expect.poll(async () => (await taskOf(ids.plain)).projectID).toBe(ids.other);
	await page.keyboard.press('Escape');
});

test('the board uses the same card menu; "Löschen" there asks in the card window', async () => {
	await page.goto(`/project/${projectID}/board`);
	const card = page.getByTestId('board-card').filter({ hasText: 'Aufgabe mit Bericht' }).first();
	await card.hover();
	await card.getByTestId('task-menu').click();
	await expect(page.getByTestId('task-menu-link')).toBeVisible();
	await page.getByTestId('task-menu-delete').click();
	await expect(dialog().getByTestId('card-delete-confirm')).toContainText('Aufgabe mit Bericht');
	await page.keyboard.press('Escape');
	await page.goto(`/project/${projectID}/list`);
});

test('Link kopieren in the row menu and in the card window, and the setup copy button, fill the clipboard', async () => {
	await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
	const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
	await page.goto(`/project/${projectID}/list`);
	await row('Aufgabe mit Bericht').getByTestId('task-menu').click();
	await page.getByTestId('task-menu-link').click();
	await expect(page.getByTestId('task-menu-link')).toHaveText('Link kopiert');
	expect(await clipboard()).toContain(`/project/${projectID}/list?card=task:${ids.report}`);
	const question = await post<{ id: string }>(`/v1/tasks/${ids.report}/questions`, { prompt: 'Welche Variante?', options: ['A', 'B'], agentName: 'Claude Code' });
	await page.goto(`/project/${projectID}/list?card=question:${question.id}`);
	await page.getByTestId('card-more').click();
	await page.evaluate(() => navigator.clipboard.writeText('x'));
	await page.getByTestId('card-copy-link').click();
	await expect(page.getByTestId('card-copy-link')).toHaveText('Link kopiert');
	expect(await clipboard()).toBe(page.url());
	await page.goto('/settings/agent-access');
	await page.getByRole('button', { name: /^Kopieren: / }).first().click();
	expect(await clipboard()).toBe(await page.getByTestId('claude-origin').innerText());
});

test('an old ?task= link opens the card window and the address becomes ?card=', async () => {
	await page.goto(`/project/${projectID}/list?task=${ids.report}`);
	await expect(dialog()).toBeVisible();
	await expect(dialog().getByTestId('card-title')).toHaveValue('Aufgabe mit Bericht');
	await expect(page).toHaveURL(new RegExp(`/project/${projectID}/list\\?card=task:${ids.report}$`));
	await expect(page.getByTestId('task-dialog')).toHaveCount(0);
	await page.goto(`/task/${ids.report}`);
	await expect(dialog()).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`\\?card=task:${ids.report}$`));
});

test('Verlauf holds report and activity; old tab names lead to the new tabs', async () => {
	await page.goto(`/for-you?card=task:${ids.report}&tab=report`);
	await expect(dialog()).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`tab=history$`));
	await expect(dialog().getByRole('tab', { name: 'Verlauf', exact: true })).toHaveAttribute('aria-selected', 'true');
	const panel = dialog().getByRole('tabpanel');
	await expect(panel.getByTestId('card-report')).toContainText('Erster Schritt erledigt');
	await expect(panel.getByTestId('card-activity-all')).toBeVisible();
	// No pipeline and no live data: Technik is hidden; an old pipeline link still shows its (empty) tab.
	await expect(dialog().getByRole('tab', { name: 'Technik' })).toHaveCount(0);
	await page.goto(`/for-you?card=task:${ids.report}&tab=pipeline`);
	await expect(page).toHaveURL(new RegExp(`tab=tech$`));
	await expect(dialog().getByRole('tab', { name: 'Technik', exact: true })).toHaveAttribute('aria-selected', 'true');
	await expect(dialog().getByRole('tabpanel').getByTestId('live-empty')).toHaveText('Noch keine Sitzung hat gemeldet.');
});

test('planning lists open the card from the title, without "Details"', async () => {
	await page.goto('/today');
	const item = page.getByTestId('planning-item').filter({ hasText: 'Schlichte Aufgabe' }).first();
	await expect(item).toBeVisible();
	await expect(item.getByRole('button', { name: /^Details/ })).toHaveCount(0);
	await expect(item.getByRole('button', { name: /groß öffnen/ })).toHaveCount(0);
	await item.getByTestId('task-title').click();
	await expect(dialog()).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/tasks\\?card=task:${ids.plain}$`));
});

test('phone: the row stays two controls wide and the menu opens with a tap', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${projectID}/list`);
	const r = row('Aufgabe mit Bericht');
	await expect(r.getByTestId('task-menu')).toBeVisible();
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc).toBeLessThanOrEqual(w.inner);
	await r.getByTestId('task-menu').click();
	await expect(page.getByTestId('task-menu-status-done')).toBeVisible();
	await page.keyboard.press('Escape');
});
