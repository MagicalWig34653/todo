import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

/** Let resize/theme/scroll rendering and finite CSS transitions finish before measuring or recording the layout. */
async function settleLayout(page: Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)));
	});
}

// Card 05B87E9E: as soon as the free-text field of a review holds text, nothing can accept that review any more (button,
// variant choice, bulk action, "Für dich" action, keys, and the function that sends the decision). Empty or blanks only
// unlocks. Needs a fresh backend database:
//   npx playwright test e2e/review-note-lock.spec.ts --project=chromium
// The tests are independent so that each one reports on its own; the account is registered once and its session is reused
// when Playwright restarts the worker after a failure. Pictures go to E2E_SHOT_DIR only when set.
const json = { headers: { 'Content-Type': 'application/json' } };
const HINT = 'Mit Text: Änderungen anfordern';
const ROW_HINT = 'Ein ausgewähltes Review hat Text im eigenen Feld.';
const BLANK = '   \n  ';
let page: Page;
let projectID = '';
let decisions: string[] = [];
let serial = 0;

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function reviewCard(name: string, extra: Record<string, unknown> = {}) {
	const title = `${name} ${Date.now().toString(36)}-${++serial}`;
	const task = await post<{ id: string }>('/v1/tasks', { projectID, title });
	const review = await post<{ id: string }>(`/v1/tasks/${task.id}/review`, { summary: 'Fertig zum Ansehen.', agentName: 'Claude Code', ...extra });
	return { title, taskID: task.id, reviewID: review.id };
}
const VARIANTS = { variants: [{ id: 'a', label: 'Windkarte' }, { id: 'b', label: 'Radarkarte' }] };
type Card = Awaited<ReturnType<typeof reviewCard>>;
async function server(card: Card) {
	const all = (await (await page.request.get('/v1/reviews?state=all&limit=200')).json()) as { id: string; state: string; decisionNote?: string; chosenVariantID?: string }[];
	return all.find((r) => r.id === card.reviewID)!;
}
/** Nothing was sent and the server still waits. The pause lets a wrongly sent request arrive first. */
async function stillPending(...cards: Card[]) {
	// Deliberate negative observation window for a forbidden decision request, not a readiness wait.
	await page.waitForTimeout(700);
	expect(decisions, 'decision requests').toEqual([]);
	for (const card of cards) expect((await server(card)).state, card.title).toBe('pending');
}
/** Presses the button although it is disabled: the sending function itself has to refuse. */
const forceClick = (button: Locator) =>
	button.evaluate((el: HTMLButtonElement) => {
		el.disabled = false;
		el.click();
		el.disabled = true;
	});
const paint = (button: Locator) => button.evaluate((el) => `${getComputedStyle(el).backgroundColor}|${getComputedStyle(el).opacity}`);
async function locked(button: Locator, hint = HINT) {
	await expect(button).toBeDisabled();
	await expect(button).toHaveAccessibleDescription(hint);
}
async function unlocked(button: Locator) {
	await expect(button).toBeEnabled();
	await expect(button).toHaveAccessibleDescription('');
}
const dialog = () => page.getByTestId('card-dialog');
async function openDetail(card: Card) {
	await page.goto(`/for-you?card=review:${card.taskID}`);
	await expect(dialog().getByTestId('review')).toBeVisible();
	return dialog().getByTestId('review');
}
async function openReviews() {
	await page.goto('/overview');
	await page.getByTestId('cc-section-reviews').click();
	await expect(page.getByTestId('review-toolbar')).toBeVisible();
}
const row = (card: Card) => page.getByTestId('review-row').filter({ hasText: card.title });
async function openForYou(card: Card) {
	await page.goto('/for-you');
	const all = page.getByTestId('for-you-all');
	await expect(page.getByTestId('needs-you')).toBeVisible();
	if (await all.isVisible()) await all.click();
	const entry = page.getByTestId('needs-card').filter({ hasText: card.title });
	await expect(entry).toBeVisible();
	return entry;
}

test.beforeAll(async ({ browser }) => {
	const state = join(test.info().project.outputDir, 'review-note-lock-session.json');
	if (existsSync(state)) {
		page = await (await browser.newContext({ storageState: state })).newPage();
		await page.goto('/');
		await expect(page.getByTestId('account-menu')).toBeVisible({ timeout: 20_000 });
	} else {
		page = await signedInPage(browser, 'Sperr Tester');
		mkdirSync(test.info().project.outputDir, { recursive: true });
		await page.context().storageState({ path: state });
	}
	page.on('request', (q) => {
		if (q.method() === 'POST' && /\/(review\/decision|reviews\/decisions)$/.test(q.url())) decisions.push(q.postData() ?? '');
	});
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Sperrprojekt' })).id;
	// The account overview lists projects in the management view only.
	const url = `/v1/me/project-prefs/${projectID}`;
	const prefs = (await (await page.request.get(url)).json()) as { revision: number };
	expect((await page.request.patch(url, { data: { revision: prefs.revision, mode: 'management' } })).status()).toBe(200);
});
test.beforeEach(async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	decisions = [];
});
// "Für dich" shows only the oldest few entries: every test leaves no pending review behind.
test.afterEach(async () => {
	const open = (await (await page.request.get('/v1/reviews?state=pending&limit=200')).json()) as { taskID: string; variants?: { id: string }[] | null }[];
	for (const r of open) await post(`/v1/tasks/${r.taskID}/review/decision`, { decision: 'accept', variantID: r.variants?.[0]?.id });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('card: text locks "Freigeben" with a hint, blanks and an emptied field unlock it, then it accepts', async () => {
	const card = await reviewCard('Einzel');
	const review = await openDetail(card);
	const accept = review.getByTestId('review-accept');
	const field = review.getByTestId('review-note');
	await unlocked(accept);
	const active = await paint(accept);
	await field.fill(BLANK);
	await unlocked(accept);
	await expect(review.getByText(HINT)).toHaveCount(0);
	await field.fill('Bitte Kontrast prüfen');
	await locked(accept);
	await expect(review.getByTestId('review-lock-hint')).toBeVisible();
	await expect(review.getByTestId('review-lock-hint')).toHaveText(HINT);
	// Greyed out, not just a faded accent colour.
	await expect.poll(() => paint(accept)).not.toBe(active);
	expect((await paint(accept)).split('|')[0]).not.toBe(active.split('|')[0]);
	await forceClick(accept);
	await stillPending(card);
	await field.fill('');
	await unlocked(accept);
	await expect(review.getByText(HINT)).toHaveCount(0);
	await expect.poll(() => paint(accept)).toBe(active);
	await accept.click();
	await expect.poll(async () => (await server(card)).state).toBe('accepted');
});

test('card keys: Enter only breaks the line, blanks with Cmd/Ctrl+Enter ask for a note', async () => {
	const card = await reviewCard('Tasten');
	const review = await openDetail(card);
	const field = review.getByTestId('review-note');
	await field.fill('Zeile eins');
	await field.press('End');
	await field.press('Enter');
	await expect(field).toHaveValue('Zeile eins\n');
	await stillPending(card);
	await field.fill('   ');
	await field.press('Meta+Enter');
	await field.press('Control+Enter');
	await expect(review.getByRole('alert')).toBeVisible();
	await stillPending(card);
});

for (const key of ['Meta+Enter', 'Control+Enter']) {
	test(`card keys: ${key} with text requests changes and never accepts`, async () => {
		const card = await reviewCard(`Kürzel ${key}`);
		const review = await openDetail(card);
		await review.getByTestId('review-note').fill('Bitte nachbessern');
		await locked(review.getByTestId('review-accept'));
		await review.getByTestId('review-note').press(key);
		await expect.poll(async () => (await server(card)).state).toBe('changes_requested');
		expect(decisions.map((d) => JSON.parse(d).decision)).toEqual(['request_changes']);
	});
}

test('variants: text locks every "Wählen", blanks and an emptied field unlock, then the choice works', async () => {
	const card = await reviewCard('Varianten', VARIANTS);
	await openReviews();
	const r = row(card);
	const choose = r.getByTestId('review-variant-choose');
	await expect(choose).toHaveCount(2);
	await expect(choose.first()).toBeEnabled();
	const active = await paint(choose.first());
	await r.getByTestId('review-note').fill(BLANK);
	for (const b of await choose.all()) await expect(b).toBeEnabled();
	await expect(r.getByText(HINT)).toHaveCount(0);
	await r.getByTestId('review-note').fill('Beides noch zu dunkel');
	for (const b of await choose.all()) await locked(b);
	await expect(r.getByTestId('review-lock-hint')).toHaveText(HINT);
	await expect.poll(async () => (await paint(choose.first())).split('|')[0]).not.toBe(active.split('|')[0]);
	await forceClick(choose.nth(1));
	await stillPending(card);
	await r.getByTestId('review-note').fill('');
	for (const b of await choose.all()) await expect(b).toBeEnabled();
	await expect(r.getByText(HINT)).toHaveCount(0);
	await choose.nth(1).click();
	await expect.poll(async () => (await server(card)).state).toBe('accepted');
	expect((await server(card)).chosenVariantID).toBe('b');
});

test('bulk: the shared note locks "Annehmen"; keys never accept; blanks unlock', async () => {
	const one = await reviewCard('Sammel eins');
	const two = await reviewCard('Sammel zwei');
	await openReviews();
	for (const c of [one, two]) await row(c).getByTestId('review-select').check();
	const accept = page.getByTestId('review-bulk-accept');
	const note = page.getByTestId('review-bulk-note');
	await unlocked(accept);
	await note.fill(BLANK);
	await unlocked(accept);
	await note.fill('Bitte Tests ergänzen');
	await locked(accept);
	await expect(page.getByTestId('review-bulk-lock-hint')).toHaveText(HINT);
	await expect(page.getByTestId('review-bulk-changes')).toBeEnabled();
	await expect(page.getByTestId('review-bulk-bar')).not.toContainText('Optional beim Annehmen');
	for (const key of ['Enter', 'Meta+Enter', 'Control+Enter']) await note.press(key);
	await forceClick(accept);
	await expect(page.getByTestId('review-bulk-confirm')).toHaveCount(0);
	await stillPending(one, two);
	await note.fill('');
	await unlocked(accept);
	await accept.click();
	await page.getByTestId('review-bulk-confirm-go').click();
	for (const c of [one, two]) await expect.poll(async () => (await server(c)).state).toBe('accepted');
});

test('bulk: text typed into a selected review locks the confirmation step too; change requests stay possible', async () => {
	const one = await reviewCard('Schritt eins');
	const two = await reviewCard('Schritt zwei');
	const other = await reviewCard('Schritt fremd');
	await openReviews();
	for (const c of [one, two]) await row(c).getByTestId('review-select').check();
	const accept = page.getByTestId('review-bulk-accept');
	// A review outside the selection does not lock the bulk action.
	await row(other).getByTestId('review-note').fill('Nur hier');
	await unlocked(accept);
	await accept.click();
	const go = page.getByTestId('review-bulk-confirm-go');
	await expect(go).toBeEnabled();
	// Typed only after the confirmation step is open.
	await row(two).getByTestId('review-note').fill('Doch noch ein Punkt');
	await locked(go, ROW_HINT);
	await expect(page.getByTestId('review-bulk-lock-hint')).toHaveText(ROW_HINT);
	await forceClick(go);
	await stillPending(one, two, other);
	await page.getByTestId('review-bulk-confirm-cancel').click();
	await locked(accept, ROW_HINT);
	await row(two).getByTestId('review-note').fill(BLANK);
	await unlocked(accept);
	await accept.click();
	await row(one).getByTestId('review-note').fill('x');
	await expect(go).toBeDisabled();
	await row(one).getByTestId('review-note').fill('');
	await expect(go).toBeEnabled();
	await go.click();
	for (const c of [one, two]) await expect.poll(async () => (await server(c)).state).toBe('accepted');
	expect((await server(other)).state).toBe('pending');
});

test('"Für dich": text in the note field locks "Annehmen", keys never accept, emptied it accepts', async () => {
	const card = await reviewCard('Feed');
	const second = await reviewCard('Feed andere');
	const entry = await openForYou(card);
	const accept = entry.getByRole('button', { name: 'Annehmen', exact: true });
	const changes = entry.getByRole('button', { name: 'Änderungen anfordern', exact: true });
	await changes.click();
	const field = entry.getByPlaceholder('Hinweis (optional)');
	await unlocked(accept);
	await field.fill('    ');
	await unlocked(accept);
	await field.fill('Bitte größer');
	await locked(accept);
	await expect(entry.getByTestId('need-lock-hint')).toHaveText(HINT);
	await expect(changes).toBeEnabled();
	for (const key of ['Enter', 'Meta+Enter', 'Control+Enter']) await field.press(key);
	await forceClick(accept);
	await stillPending(card, second);
	// The other card is not affected; opening its note field must not hide the text that locks the first one.
	const neighbour = page.getByTestId('needs-card').filter({ hasText: second.title });
	await expect(neighbour.getByRole('button', { name: 'Annehmen', exact: true })).toBeEnabled();
	await neighbour.getByRole('button', { name: 'Änderungen anfordern', exact: true }).click();
	await expect(field).toHaveValue('Bitte größer');
	await locked(accept);
	await field.fill('');
	await unlocked(accept);
	await expect(entry.getByText(HINT)).toHaveCount(0);
	await accept.click();
	await expect.poll(async () => (await server(card)).state).toBe('accepted');
});

test('"Für dich": "Änderungen anfordern" with text sends it; question options stay enabled', async () => {
	const card = await reviewCard('Feed Wunsch');
	const task = await post<{ id: string }>('/v1/tasks', { projectID, title: `Feedfrage ${Date.now()}` });
	await post(`/v1/tasks/${task.id}/questions`, { prompt: 'Welche Farbe soll es sein?', options: ['Rot', 'Blau'] });
	const entry = await openForYou(card);
	const changes = entry.getByRole('button', { name: 'Änderungen anfordern', exact: true });
	await changes.click();
	await entry.getByPlaceholder('Hinweis (optional)').fill('Bitte größer');
	const question = page.getByTestId('needs-card').filter({ hasText: 'Welche Farbe soll es sein?' }).first();
	for (const b of await question.getByTestId('question-option').all()) await expect(b).toBeEnabled();
	await changes.click();
	await expect.poll(async () => (await server(card)).state).toBe('changes_requested');
	expect((await server(card)).decisionNote).toBe('Bitte größer');
});

test('pictures: locked and active at all places, light and dark, 1280 and narrow', async () => {
	const dir = process.env.E2E_SHOT_DIR;
	test.skip(!dir, 'only with E2E_SHOT_DIR');
	test.setTimeout(240_000);
	mkdirSync(dir!, { recursive: true });
	const single = await reviewCard('Bild Einzel');
	const variants = await reviewCard('Bild Varianten', VARIANTS);
	const bulk = await reviewCard('Bild Sammel');
	const feed = await reviewCard('Bild Feed');
	const text = 'Bitte den Kontrast prüfen';
	async function overflow(label: string) {
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${label}: overflow`).toBe(true);
	}
	async function shoot(name: string, target: Locator) {
		await target.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
		await page.mouse.move(0, 0);
		await settleLayout(page);
		await overflow(name);
		await page.screenshot({ path: `${dir}/pwa-${name}.png` });
	}
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const width of [1280, 390, 320]) {
			await page.setViewportSize({ width, height: width === 1280 ? 900 : 780 });
			const tag = `${scheme === 'light' ? 'hell' : 'dunkel'}-${width}`;
			for (const state of ['leer', 'gesperrt'] as const) {
				const value = state === 'gesperrt' ? text : '';
				const review = await openDetail(single);
				await review.getByTestId('review-note').fill(value);
				await review.getByTestId('review-note').blur();
				await shoot(`einzel-${state}-${tag}`, review.getByTestId('review-note'));
				await openReviews();
				await row(variants).getByTestId('review-note').fill(value);
				await row(variants).getByTestId('review-note').blur();
				await shoot(`varianten-${state}-${tag}`, row(variants).getByTestId('review-variants').getByTestId('review-variant-choose').last());
				await row(variants).getByTestId('review-note').fill('');
				await row(bulk).getByTestId('review-select').check();
				await page.getByTestId('review-bulk-note').fill(value);
				await page.getByTestId('review-bulk-note').blur();
				await shoot(`sammel-${state}-${tag}`, row(bulk));
				const entry = await openForYou(feed);
				await entry.getByRole('button', { name: 'Änderungen anfordern', exact: true }).click();
				await entry.getByPlaceholder('Hinweis (optional)').fill(value);
				await entry.getByPlaceholder('Hinweis (optional)').blur();
				await shoot(`fuer-dich-${state}-${tag}`, entry);
			}
		}
	}
	await page.emulateMedia({ colorScheme: null });
});
