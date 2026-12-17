import { devices, expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Needs a fresh backend database. Run on its own: scripts/web-check.sh card-window-acceptance
// Acceptance follow-up of UX step 2 "Ein Kartenfenster" (card 5D791330, report runtime/abnahmen/f-a117e8e4.md, B1–B10):
// one shared card menu with status in the card window, planning reachable on the phone, the current status named for
// screen readers, a visible check box, notes in one place, a German attachment picker, a status hint that is not a chip,
// visible reasons without edit rights and a row menu that really shows on touch screens.
test.describe.configure({ mode: 'serial' });
let page: Page;
let guest: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let projectID = '';
let readOnlyID = '';
let ids = { busy: '', plain: '', other: '', readCard: '' };

async function post<T>(p: Page, path: string, data: unknown): Promise<T> {
	const r = await p.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const dialog = (p: Page = page) => p.getByTestId('card-dialog');
const taskOf = async (id: string) => (await (await page.request.get(`/v1/tasks/${id}/context`)).json()).task;
const row = (title: string, p: Page = page) => p.getByTestId('task-item').filter({ hasText: title }).first();
async function setStatus(id: string, status: string) {
	const t = await taskOf(id);
	const r = await page.request.patch(`/v1/tasks/${id}`, { ...json, data: { version: t.version, status } });
	expect(r.status(), await r.text()).toBeLessThan(300);
}

/** Contrast ratio of two CSS colours, resolved by the browser itself (oklch, color-mix and so on). */
async function contrast(p: Page, fg: string, bg: string): Promise<number> {
	return p.evaluate(([a, b]) => {
		const c = document.createElement('canvas');
		c.width = c.height = 1;
		const g = c.getContext('2d')!;
		const rgb = (css: string) => {
			g.clearRect(0, 0, 1, 1);
			g.fillStyle = '#fff';
			g.fillRect(0, 0, 1, 1);
			g.fillStyle = css;
			g.fillRect(0, 0, 1, 1);
			return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
		};
		const lum = (v: number[]) => {
			const [r, gg, bb] = v.map((x) => {
				const s = x / 255;
				return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * gg + 0.0722 * bb;
		};
		const [l1, l2] = [lum(rgb(a)), lum(rgb(b))].sort((x, y) => y - x);
		return (l1 + 0.05) / (l2 + 0.05);
	}, [fg, bg] as const);
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Abnahme Tester');
	projectID = (await post<{ id: string }>(page, '/v1/projects', { name: 'Abnahmeprojekt' })).id;
	readOnlyID = (await post<{ id: string }>(page, '/v1/projects', { name: 'Nur-Lesen-Projekt' })).id;
	const other = await post<{ id: string }>(page, '/v1/projects', { name: 'Anderes Projekt' });
	const mk = async (title: string, pid = projectID) => (await post<{ id: string }>(page, '/v1/tasks', { projectID: pid, title })).id;
	const busy = await mk('Karte mit vielen Notizen');
	await post(page, `/v1/tasks/${busy}/claim`, { agentName: 'Claude Code' });
	for (const n of [10, 20, 30, 40, 50, 60]) await post(page, `/v1/tasks/${busy}/progress-notes`, { note: `Schritt mit ${n} Prozent erledigt, dazu ein etwas längerer Text für die Zeile.`, percent: n });
	ids = { ...ids, busy, plain: await mk('Schlichte Karte'), other: other.id };
	const readCard = await mk('Lesekarte', readOnlyID);
	ids.readCard = readCard;
	// Round 3 (M2): the read card has a prerequisite and a milestone, shown in projects with project management.
	const before = await mk('Vorarbeit', readOnlyID);
	const dep = await page.request.put(`/v1/planning/tasks/${readCard}/dependencies`, { ...json, data: { prerequisiteID: before } });
	expect(dep.status(), await dep.text()).toBeLessThan(300);
	const ms = await post<{ id: string }>(page, '/v1/planning/milestones', { projectID: readOnlyID, title: 'Version 1.0', dueAt: '2099-01-15T10:00:00Z' });
	const as = await page.request.put(`/v1/planning/milestones/${ms.id}/tasks/${readCard}`, { ...json, data: {} });
	expect(as.status(), await as.text()).toBeLessThan(300);
	await post(page, `/v1/tasks/${readCard}/acceptance-criteria`, { text: 'Impressum nennt die Anschrift' });
	// Round 4 (M1): two subtasks, one done.
	for (const [title, done] of [['Anschrift prüfen', true], ['Verantwortliche nennen', false]] as const) {
		const sid = await mk(title, readOnlyID);
		const st = await page.request.put(`/v1/tasks/${sid}/structure`, { ...json, data: { parentTaskID: readCard } });
		expect(st.status(), await st.text()).toBeLessThan(300);
		if (done) await setStatus(sid, 'done');
	}
	// A second person with read access only.
	const { token } = await post<{ token: string }>(page, '/v1/invitations', {});
	guest = await signedInPage(browser, 'Gast Leser', token);
	const me = (await (await guest.request.get('/v1/me')).json()) as { id: string };
	const r = await page.request.put(`/v1/projects/${readOnlyID}/grants`, { ...json, data: { principalType: 'person', principalID: me.id, role: 'read' } });
	expect(r.status(), await r.text()).toBeLessThan(300);
});
test.afterAll(async () => {
	await guest?.context().close();
	await page?.context().close();
});

test('B1: the card window has the same menu as the row, with status; the row menu opens the project', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/project/${projectID}/list?card=task:${ids.plain}`);
	await expect(dialog()).toBeVisible();
	await dialog().getByTestId('card-more').click();
	for (const id of ['task-menu-link', 'task-menu-project', 'task-menu-move', 'task-menu-delete']) await expect(page.getByTestId(id)).toBeVisible();
	await page.getByTestId('task-menu-status-in_review').click();
	await expect.poll(async () => (await taskOf(ids.plain)).status).toBe('in_review');
	await expect(dialog().getByTestId('card-status')).toHaveText('In Prüfung');
	await page.keyboard.press('Escape');
	await page.goto(`/project/${projectID}/list`);
	await row('Schlichte Karte').getByTestId('task-menu').click();
	await expect(page.getByTestId('task-menu-project')).toBeVisible();
	await page.keyboard.press('Escape');
});

test('B4: the current status in the menu is named for screen readers, not only coloured', async () => {
	await setStatus(ids.plain, 'in_review');
	await page.goto(`/project/${projectID}/list`);
	await row('Schlichte Karte').getByTestId('task-menu').click();
	await expect(page.getByRole('button', { name: 'In Prüfung', pressed: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Offen', pressed: false })).toBeVisible();
	await page.keyboard.press('Escape');
});

test('B8: the status hint of a row reads as text, not as a clickable chip', async () => {
	await setStatus(ids.plain, 'in_review');
	await page.goto(`/project/${projectID}/list`);
	const hint = row('Schlichte Karte').getByTestId('task-status');
	await expect(hint).toHaveText('In Prüfung');
	const style = await hint.evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, border: s.borderTopWidth }; });
	expect(style.bg).toBe('rgba(0, 0, 0, 0)');
	expect(style.border).toBe('0px');
});

test('B5: the unchecked check box keeps at least 3:1 against the row, light and dark', async () => {
	await page.goto(`/project/${projectID}/list`);
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		const box = row('Karte mit vielen Notizen').getByRole('checkbox');
		const [border, bg] = await box.evaluate((el) => [getComputedStyle(el).borderTopColor, getComputedStyle(el.closest('li')!).backgroundColor]);
		expect(await contrast(page, border, bg), `${scheme}: ${border} on ${bg}`).toBeGreaterThanOrEqual(3);
	}
	await page.emulateMedia({ colorScheme: 'light' });
});

test('B6: progress notes live in Verlauf only, and the event list says how it is sorted', async () => {
	await page.goto(`/project/${projectID}/list?card=task:${ids.busy}`);
	await expect(dialog()).toBeVisible();
	await expect(dialog().getByTestId('card-title')).toHaveValue('Karte mit vielen Notizen');
	await expect(dialog().getByTestId('detail-notes')).toHaveCount(0);
	await expect(dialog().getByTestId('card-latest-note')).toContainText('60 Prozent');
	await dialog().getByTestId('card-latest-note').getByRole('button').click();
	await expect(dialog().getByRole('tab', { name: 'Verlauf', exact: true })).toHaveAttribute('aria-selected', 'true');
	await expect(dialog().getByTestId('report-notes').locator('li')).toHaveCount(6);
	await expect(dialog().getByTestId('card-activity-all')).toContainText('älteste zuerst');
	await page.keyboard.press('Escape');
});

test('B7: attachments use a German button instead of the browser field, explain the kind and upload once a file is chosen', async () => {
	await page.goto(`/project/${projectID}/list?card=task:${ids.plain}`);
	const box = dialog().getByTestId('card-attachments');
	await expect(box.getByRole('button', { name: 'Datei hochladen …' })).toBeVisible();
	await expect(box.locator('input[type=file]')).toBeHidden();
	await expect(box.getByTestId('attachment-role-hint')).toContainText('Referenz: Material für die Arbeit');
	await box.getByTestId('attachment-role').selectOption('result');
	await expect(box.getByTestId('attachment-role-hint')).toContainText('Ergebnis');
	await box.locator('input[type=file]').setInputFiles({ name: 'bild.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
	await expect(box.getByTestId('attachment').first()).toContainText('bild.png');
	await page.keyboard.press('Escape');
});

test('B2: on the phone the planning comes right after the title, before notes and attachments', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${projectID}/list?card=task:${ids.busy}`);
	await expect(dialog()).toBeVisible();
	const date = dialog().getByTestId('side-date');
	await expect(date).toBeVisible();
	const box = await date.boundingBox();
	expect(box, 'side-date has a box').not.toBeNull();
	expect(box!.y + box!.height).toBeLessThanOrEqual(844);
	// Attachments and the conversation come after the planning.
	const att = await dialog().getByTestId('card-attachments').boundingBox();
	expect(att!.y).toBeGreaterThan(box!.y);
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('B9: without edit rights the menu says why and keeps move and delete visible, disabled', async () => {
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list`);
	await row('Lesekarte', guest).getByTestId('task-menu').click();
	await expect(guest.getByTestId('task-menu-readonly')).toBeVisible();
	await expect(guest.getByTestId('task-menu-readonly')).toContainText('Bearbeiten');
	await expect(guest.getByTestId('task-menu-move')).toBeDisabled();
	await expect(guest.getByTestId('task-menu-delete')).toBeDisabled();
	await guest.keyboard.press('Escape');
});

test('B10: on a real touch screen the row menu button is visible without hovering', async ({ browser }) => {
	const ctx = await browser.newContext({ ...devices['Pixel 7'], storageState: await page.context().storageState() });
	try {
		const phone = await ctx.newPage();
		await phone.goto(`/project/${projectID}/list`);
		const trigger = row('Schlichte Karte', phone).getByTestId('task-menu');
		await expect(trigger).toBeVisible();
		await expect.poll(() => trigger.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
		await trigger.tap();
		await expect(phone.getByTestId('task-menu-status-done')).toBeVisible();
	} finally {
		await ctx.close();
	}
});

// Second acceptance round (report abnahmen/f-a117e8e4.md, 4.12.): status visible at the top, read-only side column,
// description and tabs on the first phone screen, the guard switch behind "Weitere Felder" without the internal word.
test('R2-B1: the current status stands under the title and changes there right after the menu', async () => {
	await setStatus(ids.plain, 'open');
	for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
		await page.setViewportSize(size);
		await page.goto(`/project/${projectID}/list?card=task:${ids.plain}`);
		const head = dialog().getByTestId('card-status-head');
		await expect(head).toHaveText(/Offen/);
		await expect(head).toBeInViewport();
		await dialog().getByTestId('card-more').click();
		await page.getByTestId('task-menu-status-in_progress').click();
		await expect(head).toHaveText(/In Arbeit/);
		await expect(head).toBeInViewport();
		await setStatus(ids.plain, 'open');
	}
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('R2-B4: with read access the side column offers no editing and says why', async () => {
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list`);
	await row('Lesekarte', guest).getByRole('button', { name: 'Lesekarte' }).first().click();
	const d = dialog(guest);
	await expect(d.getByTestId('card-title')).toBeVisible();
	for (const id of ['side-date-add', 'side-labels-add', 'side-reminders-add', 'side-recurrence-add', 'attachment-upload', 'comment-composer'])
		await expect(d.getByTestId(id), id).toHaveCount(0);
	await expect(d.getByTestId('side-readonly')).toContainText('Bearbeiten');
	await expect(d.getByTestId('attachments-readonly')).toContainText('Bearbeiten');
	await expect(d.getByTestId('comments-readonly')).toContainText('Kommentieren');
	await expect(d.getByTestId('side-priority-select')).toBeDisabled();
});

test('R2-B5/B6: the first phone screen shows title, status, planning, description and tabs; the guard switch waits behind "Weitere Felder"', async () => {
	const t = await taskOf(ids.plain);
	await page.request.patch(`/v1/tasks/${ids.plain}`, { ...json, data: { version: t.version, description: 'Kurze Beschreibung der Karte.' } });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${projectID}/list?card=task:${ids.plain}`);
	const d = dialog();
	for (const id of ['card-status-head', 'side-date', 'side-priority', 'card-description', 'card-tabs']) await expect(d.getByTestId(id), id).toBeInViewport({ ratio: 1 });
	await expect(d.getByTestId('side-autostart')).toBeHidden();
	await expect(d.getByTestId('side-reminders')).toBeHidden();
	await d.getByTestId('side-more').click();
	await expect(d.getByTestId('side-reminders')).toBeVisible();
	await expect(d.getByTestId('side-autostart')).toBeVisible();
	await expect(d.getByTestId('side-autostart')).not.toContainText('Wächter');
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('R3-M1: a reader sees an empty conversation without being asked to write', async () => {
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list?card=task:${ids.readCard}`);
	const d = dialog(guest);
	await expect(d.getByTestId('comments-readonly')).toBeVisible();
	await expect(d.getByTestId('comments-empty')).toHaveText('Noch keine Nachrichten.');
	await expect(d).not.toContainText('Schreib die erste');
});

test('R3-M2: with read access in a project-management project dependencies and milestone offer no removing', async () => {
	const prefs = (await (await guest.request.get(`/v1/me/project-prefs/${readOnlyID}`)).json()) as { revision: number };
	const mode = await guest.request.patch(`/v1/me/project-prefs/${readOnlyID}`, { ...json, data: { revision: prefs.revision, mode: 'management' } });
	expect(mode.status(), await mode.text()).toBeLessThan(300);
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list?card=task:${ids.readCard}`);
	const d = dialog(guest);
	await expect(d.getByTestId('dependency')).toContainText('Vorarbeit');
	await expect(d.getByTestId('task-milestone')).toContainText('Version 1.0');
	await expect(d.getByRole('button', { name: /Voraussetzung .* entfernen/ })).toHaveCount(0);
	await expect(d.getByRole('button', { name: /aus dem Meilenstein lösen/ })).toHaveCount(0);
	await expect(d.getByTestId('side-dependencies-add')).toHaveCount(0);
	await expect(d.getByTestId('side-milestone-add')).toHaveCount(0);
});

test('R3-M4: with read access the acceptance criteria can be read but not added, ticked or deleted', async () => {
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list?card=task:${ids.readCard}`);
	const d = dialog(guest);
	await expect(d.getByTestId('criterion')).toContainText('Impressum nennt die Anschrift');
	await expect(d.getByPlaceholder('Neues Kriterium')).toHaveCount(0);
	await expect(d.getByRole('button', { name: 'Kriterium hinzufügen' })).toHaveCount(0);
	await expect(d.getByRole('button', { name: /Kriterium .* löschen/ })).toHaveCount(0);
	await expect(d.getByTestId('criterion').getByRole('checkbox')).toBeDisabled();
});

test('R4-M1: with read access subtasks cannot be ticked; the reason is named', async () => {
	await guest.setViewportSize({ width: 1280, height: 800 });
	await guest.goto(`/project/${readOnlyID}/list?card=task:${ids.readCard}`);
	const d = dialog(guest);
	const boxes = d.getByTestId('card-subtask').getByRole('checkbox');
	await expect(boxes).toHaveCount(2);
	for (const box of await boxes.all()) await expect(box).toBeDisabled();
	await expect(d.getByTestId('subtasks-readonly')).toContainText('Dafür brauchst du die Rolle Bearbeiten.');
	await expect(boxes.first()).toHaveAccessibleDescription('Dafür brauchst du die Rolle Bearbeiten.');
});
