import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 330C57F8: creation/audit times on cards, questions, reviews, comments, board cards and the "Für dich" feed.
// Every <time> must carry the exact API instant in `datetime`, show a relative text and a Berlin tooltip with seconds and
// zone (MEZ = UTC+1 / MESZ = UTC+2). The Berlin wall clock is checked against the UTC instant independently of the browser's own zone.
// Needs a fresh backend database. Run on its own, per browser:
//   npx playwright test e2e/timestamps.spec.ts --project=chromium   (also firefox, webkit)
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
const RELATIVE = /^(gerade eben|vor \d+ Min\.)$/;
const TITLE = /^(\d{2})\.(\d{2})\.(\d{4}), (\d{2}):(\d{2}):(\d{2}) (MEZ|MESZ)$/;

let page: Page;
let ids = { project: '', task: '', question: '', review: '' };
let api = { task: { createdAt: '', updatedAt: '' }, question: { createdAt: '', answeredAt: '' }, review: { createdAt: '', decidedAt: '' }, comment: { createdAt: '' }, note: { createdAt: '' } };

async function post<T>(path: string, data?: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

/** The element is a <time> for exactly this instant, with a Berlin tooltip whose wall clock matches the UTC instant. */
async function expectInstant(time: Locator, iso: string, what: string) {
	await expect(time, what).toBeVisible();
	const want = new Date(iso);
	expect(await time.getAttribute('datetime'), `${what}: datetime`).toBe(want.toISOString());
	await expect(time, `${what}: relative text`).toHaveText(RELATIVE);
	const title = (await time.getAttribute('title')) ?? '';
	const m = TITLE.exec(title);
	expect(m, `${what}: tooltip "${title}" is not "dd.MM.yyyy, HH:mm:ss MEZ|MESZ"`).not.toBeNull();
	const [, dd, mm, yyyy, hh, mi, ss, zone] = m!;
	const off = zone === 'MESZ' ? 2 : 1;
	// Wall clock minus the stated offset must be the UTC instant (to the second).
	const wall = Date.UTC(+yyyy, +mm - 1, +dd, +hh, +mi, +ss);
	expect(wall - off * 3_600_000, `${what}: Berlin wall clock ${title} vs ${want.toISOString()}`).toBe(Math.floor(want.getTime() / 1000) * 1000);
}

const dialog = () => page.getByTestId('card-dialog');
const open = async (card: string) => {
	await page.goto(`/for-you?card=${card}`);
	await expect(dialog()).toBeVisible();
	await expect(dialog().getByTestId('card-detail')).toBeVisible();
};

test('setup: a task with a question, a review, a comment and a progress note', async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Zeitanzeige Tester');
	const project = await post<{ id: string }>('/v1/projects', { name: 'Zeitprojekt' });
	const task = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title: 'Zeitaufgabe' });
	const note = await post<{ createdAt: string }>(`/v1/tasks/${task.id}/progress-notes`, { note: 'Erste Notiz', percent: 10 });
	const comment = await post<{ createdAt: string }>(`/v1/tasks/${task.id}/comments`, { body: 'Ein Kommentar' });
	const question = await post<{ id: string; createdAt: string }>(`/v1/tasks/${task.id}/questions`, { prompt: 'Wann ist es fertig?', options: ['Heute', 'Morgen'], agentName: 'Claude Code' });
	const answered = await post<{ answeredAt: string; createdAt: string }>(`/v1/questions/${question.id}/answer`, { answer: 'Heute' });
	const review = await post<{ id: string; createdAt: string }>(`/v1/tasks/${task.id}/review`, { summary: 'Ergebnis ist fertig.', agentName: 'Claude Code' });
	// Re-read the task: the question, the note and the review moved updatedAt.
	const fresh = ((await (await page.request.get(`/v1/tasks/${task.id}/context`)).json()) as { task: { createdAt: string; updatedAt: string } }).task;
	ids = { project: project.id, task: task.id, question: question.id, review: review.id };
	api = { task: { createdAt: fresh.createdAt, updatedAt: fresh.updatedAt }, question: { createdAt: answered.createdAt, answeredAt: answered.answeredAt }, review: { createdAt: review.createdAt, decidedAt: '' }, comment: { createdAt: comment.createdAt }, note: { createdAt: note.createdAt } };
	// The API really delivers the fields the UI shows.
	for (const [name, value] of Object.entries({ task: api.task.createdAt, updated: api.task.updatedAt, asked: api.question.createdAt, answered: api.question.answeredAt, requested: api.review.createdAt, comment: api.comment.createdAt, note: api.note.createdAt })) {
		expect(Date.parse(value), `API field ${name}`).not.toBeNaN();
	}
});

test('task card: created and last changed, comment time, progress note time', async () => {
	// Desktop: the task's times stand in "Details" (the phone variant is its own test below).
	await page.setViewportSize({ width: 1280, height: 800 });
	await open(`task:${ids.task}`);
	await expectInstant(dialog().getByTestId('card-time').locator('time'), api.task.createdAt, 'task created');
	await expectInstant(dialog().getByTestId('card-updated').locator('time'), api.task.updatedAt, 'task updated');
	await expect(dialog().getByText('zuletzt geändert', { exact: true })).toBeVisible();
	const chat = dialog().locator('[data-testid="card-conversation"][data-thread="task"]');
	await expectInstant(chat.getByTestId('comment-time').first(), api.comment.createdAt, 'comment');
	await expectInstant(dialog().getByTestId('card-latest-note').locator('time'), api.note.createdAt, 'progress note');
});

test('question card: asked and answered, and the task row says "erstellt"', async () => {
	await open(`question:${ids.question}`);
	const answer = dialog().getByTestId('card-answer');
	await expect(answer).toBeVisible();
	await expect(answer.getByText(/^gestellt/)).toBeVisible();
	await expectInstant(answer.locator('time').nth(0), api.question.createdAt, 'question asked');
	await expect(answer.getByText(/^beantwortet/)).toBeVisible();
	await expectInstant(answer.locator('time').nth(1), api.question.answeredAt, 'question answered');
	await expectInstant(dialog().getByTestId('card-time').locator('time'), api.question.createdAt, 'question side panel');
	// The task's own times are named as such: next to "gestellt" a bare "erstellt" would read like the question's.
	const meta = dialog().getByTestId('side-meta');
	await expect(meta.getByText('Aufgabe erstellt', { exact: true })).toBeVisible();
	await expect(meta.getByText('Aufgabe zuletzt geändert', { exact: true })).toBeVisible();
	await expect(meta.getByText('erstellt', { exact: true })).toHaveCount(0);
	await expectInstant(dialog().getByTestId('card-created').locator('time'), api.task.createdAt, 'question: task created');
});

test('review card: requested, then decided after accepting', async () => {
	await open(`review:${ids.task}`);
	await expect(dialog().getByText(/^angefragt/).first()).toBeVisible();
	await expectInstant(dialog().getByTestId('card-time').locator('time'), api.review.createdAt, 'review requested');
	// Decide through the API (same rule as the button) and reopen: the decision time appears next to the request time.
	const decided = await post<{ decidedAt: string }>(`/v1/tasks/${ids.task}/review/decision`, { decision: 'accept' });
	api.review.decidedAt = decided.decidedAt;
	// The decision changes the task too: later checks compare "zuletzt geändert" with the fresh value.
	api.task.updatedAt = ((await (await page.request.get(`/v1/tasks/${ids.task}/context`)).json()) as { task: { updatedAt: string } }).task.updatedAt;
	await open(`review:${ids.task}`);
	await expect(dialog().getByText(/entschieden/).first()).toBeVisible();
	// "angefragt … · entschieden …" with a space on both sides of the dot (Svelte trims the space at the start of an {#if}).
	await expect(dialog().getByText(/\S \u00b7 entschieden/).first()).toBeVisible();
	await expectInstant(dialog().locator(`time[datetime="${new Date(api.review.decidedAt).toISOString()}"]`).first(), api.review.decidedAt, 'review decided');
});

test('board card: dezent "erstellt" with the exact instant', async () => {
	// "geändert" shows from one second after creation on: make sure the task changed later than that (fast runs finish
	// the whole setup within a second), then compare with the fresh value.
	// Real server timestamps have second precision; browser clock advancement cannot separate these writes.
	await page.waitForTimeout(1100);
	// A change to the task row itself (notes and comments do not touch it).
	const before = ((await (await page.request.get(`/v1/tasks/${ids.task}/context`)).json()) as { task: { version: number } }).task;
	const patched = await page.request.patch(`/v1/tasks/${ids.task}`, { ...json, data: { version: before.version, description: 'Beschreibung nachgetragen' } });
	expect(patched.status(), await patched.text()).toBeLessThan(300);
	api.task.updatedAt = ((await (await page.request.get(`/v1/tasks/${ids.task}/context`)).json()) as { task: { updatedAt: string } }).task.updatedAt;
	expect(Date.parse(api.task.updatedAt) - Date.parse(api.task.createdAt), 'task changed a second after creation').toBeGreaterThanOrEqual(1000);
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(`/project/${ids.project}`);
	await page.getByTestId('display-menu').click();
	await page.getByRole('dialog', { name: 'Anzeige' }).getByRole('button', { name: 'Board' }).click();
	await page.keyboard.press('Escape');
	const card = page.getByTestId('board-card').filter({ hasText: 'Zeitaufgabe' }).first();
	await expect(card).toBeVisible();
	await expect(card.getByText(/^erstellt/)).toBeVisible();
	await expectInstant(card.locator('time').first(), api.task.createdAt, 'board card created');
	// The comment, question and review came later: the card also says when it last changed.
	// Short form "geändert" (the details say "zuletzt geändert"; the long form does not fit a narrow column).
	await expect(card.getByText(/geändert/)).toBeVisible();
	await expectInstant(card.locator('time').nth(1), api.task.updatedAt, 'board card updated');
	expect(await card.getByTestId('board-card-times').evaluate((el) => [...el.children].every((c) => c.scrollWidth <= c.clientWidth + 1) && el.scrollWidth <= el.clientWidth), 'times not cut off').toBe(true);
	// Quiet design: at most two short lines (a narrow column wraps "geändert …" onto the second), nothing cut off.
	const times = card.getByTestId('board-card-times');
	const lines = await times.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
	expect(lines).toBeLessThanOrEqual(2);
});

test('"Für dich": an open question shows "gestellt" with the instant, no horizontal overflow at 320 px', async () => {
	const q = await post<{ id: string; createdAt: string }>(`/v1/tasks/${ids.task}/questions`, { prompt: 'Noch eine offene Frage?', options: ['Ja', 'Nein'] });
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto('/for-you');
	const card = page.getByTestId('needs-card').filter({ hasText: 'Noch eine offene Frage?' });
	await expect(card).toBeVisible();
	await expect(card.getByText(/^gestellt/)).toBeVisible();
	await expectInstant(card.locator('time').first(), q.createdAt, 'feed question asked');
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('touch: a long press shows the exact Berlin time in a bubble, a short tap still opens the card', async () => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto('/for-you');
	const card = page.getByTestId('needs-card').filter({ hasText: 'Noch eine offene Frage?' });
	const time = card.locator('time').first();
	await expect(time).toBeVisible();
	const exact = (await time.getAttribute('title')) ?? '';
	expect(exact).toMatch(TITLE);
	const touch = { pointerType: 'touch', isPrimary: true, pointerId: 7, bubbles: true };
	// Long press: hold longer than half a second, then the browser's click after lifting the finger.
	await time.dispatchEvent('pointerdown', touch);
	const bubble = page.getByTestId('timestamp-exact');
	await expect(bubble).toBeVisible();
	await time.dispatchEvent('pointerup', touch);
	await time.dispatchEvent('click');
	await expect(bubble).toHaveText(exact);
	await expect(bubble).toHaveAttribute('role', 'tooltip');
	await expect(dialog(), 'the long press must not open the card').toBeHidden();
	const box = (await bubble.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(390);
	// Touching anywhere else closes the bubble.
	await page.locator('body').dispatchEvent('pointerdown', touch);
	await expect(bubble).toBeHidden();
	// A short tap keeps its old meaning: open the card.
	await time.dispatchEvent('pointerdown', touch);
	await time.dispatchEvent('pointerup', touch);
	await time.dispatchEvent('click');
	await expect(bubble).toBeHidden();
	await expect(dialog()).toBeVisible();
});

test('phone: a task card shows created and last changed right under the title, without "Weitere Felder"', async () => {
	await page.setViewportSize({ width: 390, height: 800 });
	await open(`task:${ids.task}`);
	const line = dialog().getByTestId('card-times-phone');
	await expect(line).toBeVisible();
	await expect(line).toContainText('erstellt');
	await expect(line).toContainText('zuletzt geändert');
	await expectInstant(line.locator('time').nth(0), api.task.createdAt, 'phone created');
	await expectInstant(line.locator('time').nth(1), api.task.updatedAt, 'phone updated');
	await expect(dialog().getByTestId('side-more')).toHaveAttribute('aria-expanded', 'false');
	// A time never breaks inside itself ("vor 2 / Std." in the review line, round 3).
	const spaces = await dialog().locator('time').evaluateAll((els) => els.map((e) => getComputedStyle(e).whiteSpace));
	expect(spaces.length).toBeGreaterThan(2);
	expect(spaces.every((w) => w === 'nowrap')).toBe(true);
	// Desktop keeps them in "Details" only: one place per screen size.
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(line).toBeHidden();
	await expect(dialog().getByTestId('card-updated')).toBeVisible();
});
