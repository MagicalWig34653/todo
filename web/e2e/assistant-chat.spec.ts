import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Server answers in the card chat through its own Claude API connection (ADR 0049, card A3402FAD). Needs a fresh backend with
// ANTHROPIC_API_KEY=e2e-test-key and ANTHROPIC_BASE_URL=http://127.0.0.1:18089 and the API stand-in on that port (no real call):
//   python3 -I scripts/anthropic-mock.py 18089 e2e-test-key &
//   E2E_ASSISTANT=1 [ASSISTANT_SHOTS=<dir>] npx playwright test e2e/assistant-chat.spec.ts --project=chromium
// scripts/e2e-ci.sh starts both for this spec. The spec "assistant-off" covers the backend without key.
const ON = process.env.E2E_ASSISTANT === '1';
const SHOTS = process.env.ASSISTANT_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };
const LABEL = 'Todolino-Assistent';

test.describe.configure({ mode: 'serial' });
let page: Page;
let projectID = '';
let taskID = '';

type Comment = { id: string; body: string; authorKind: 'person' | 'agent'; authorLabel?: string | null };
const comments = async (): Promise<Comment[]> => (await page.request.get(`/v1/tasks/${taskID}/comments`)).json();
const answers = async () => (await comments()).filter((c) => c.authorKind === 'agent' && c.authorLabel === LABEL);

async function send(text: string) {
	const r = await page.request.post(`/v1/tasks/${taskID}/comments`, { ...json, data: { body: text } });
	expect(r.status(), await r.text()).toBeLessThan(300);
}

const FORWARDED = 'Weitergegeben. Die Antwort kommt später hier im Chat.';

/** Screenshot for the image review. `top` keeps the viewport only (what one sees first), otherwise the whole page. */
async function shot(name: string, width: number, scheme: 'light' | 'dark', focus?: string, top = false) {
	if (!SHOTS) return;
	await page.setViewportSize({ width, height: top ? 844 : 900 });
	await page.emulateMedia({ colorScheme: scheme });
	await page.evaluate(() => {
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		window.scrollTo(0, 0);
	});
	// The card dialog scrolls on its own: bring the server answer into view.
	if (focus) await page.getByTestId('card-dialog').getByText(focus).last().scrollIntoViewIfNeeded();
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png`, fullPage: !top });
}
const shots = async (name: string, focus?: string) => {
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot(name, w, s, focus);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.emulateMedia({ colorScheme: 'light' });
};

/** The note under the person's message in the card chat (f-b9ea9a80 B3). */
async function noteOf(text: string) {
	await page.goto(`/for-you?card=task:${taskID}`);
	return page.getByTestId('card-dialog').getByTestId('comment').filter({ hasText: text }).getByTestId('comment-assistant-state');
}

test.beforeAll(async ({ browser }) => {
	test.skip(!ON || browser.browserType().name() !== 'chromium', 'needs E2E_ASSISTANT=1 (API stand-in running) and Chromium');
	page = await signedInPage(browser, 'Lina Admin');
	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Assistent E2E' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Login-Seite' } })).json();
	projectID = project.id;
	taskID = task.id;
	// A customer project under a parent: shown with its path and never released here (f-b9ea9a80 B1).
	const parent = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Kunden' } })).json();
	await page.request.post('/v1/projects', { ...json, data: { name: 'Kubus', parentID: parent.id } });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('without released project nothing goes to the API, the writer still sees the hand-over', async () => {
	await page.goto('/settings/admin-claude-api');
	await expect(page.getByTestId('assistant-state')).toContainText('noch kein Projekt freigegeben');
	await expect(page.getByTestId('assistant-released')).toHaveText('Noch kein Projekt freigegeben.');
	await shots('assistant-no-projects');
	await send('Ist die Karte schon offen?');
	await page.waitForTimeout(2500);
	expect(await answers()).toEqual([]);
	await expect(await noteOf('Ist die Karte schon offen?')).toHaveText(FORWARDED);
	await shots('assistant-chat-not-released', 'Ist die Karte schon offen?');
});

test('admin releases the project by name and sets a 1 $ limit', async () => {
	await page.goto('/settings/admin-claude-api');
	const row = page.getByTestId('assistant-project').filter({ hasText: 'Assistent E2E' });
	await expect(row).toContainText('gehört Lina Admin');
	// No IDs anywhere on the page (f-b9ea9a80 B1).
	await expect(page.locator('main')).not.toContainText(projectID);
	const customer = page.getByTestId('assistant-project').filter({ hasText: 'Kunden › Kubus' });
	await expect(customer.getByRole('checkbox')).not.toBeChecked();
	await row.getByRole('checkbox').check();
	await page.getByTestId('assistant-limit').fill('1');
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toHaveText('Gespeichert.');
	await expect(page.getByTestId('assistant-released')).toHaveText('Freigegeben: Assistent E2E');
	await page.reload();
	await expect(page.getByTestId('assistant-limit')).toHaveValue('1');
	await expect(row.getByRole('checkbox')).toBeChecked();
	await expect(customer.getByRole('checkbox')).not.toBeChecked();
	// Released projects come first.
	await expect(page.getByTestId('assistant-project').first()).toContainText('Assistent E2E');
	await expect(page.getByTestId('assistant-projects')).toHaveText('Assistent E2E');
	await expect(page.getByTestId('assistant-state')).toContainText('Aktiv');
	await expect(page.getByTestId('assistant-usage')).toHaveAttribute('data-tone', 'ok');
	await shots('assistant-release');
});

test('a person message gets the server answer in the card chat', async () => {
	await send('Wie ist der Stand der Login-Seite?');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(1);
	await page.goto(`/for-you?card=task:${taskID}`);
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog.getByText('Die Karte ist noch offen und wartet auf den Test.')).toBeVisible();
	await expect(dialog.getByText(LABEL).first()).toBeVisible();
});

test('an unclear message is handed over: no server answer, the writer sees it', async () => {
	await send('Das ist mir unklar, wer entscheidet das?');
	await page.waitForTimeout(3000);
	expect((await answers()).length).toBe(1);
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status.forwarded).toBe(1);
	expect(status.answered).toBe(1);
	// The person sees that the message was handed over and that the answer comes later (f-b9ea9a80 B3).
	await expect(await noteOf('Das ist mir unklar')).toHaveText(FORWARDED);
	const dialog = page.getByTestId('card-dialog');
	// The earlier note is gone: the server answered after it.
	await expect(dialog.getByTestId('comment-assistant-state')).toHaveCount(1);
	await shots('assistant-chat', FORWARDED);
	// 390: the composer below the last message stays visible and is not covered (tab bar or anything else).
	await page.setViewportSize({ width: 390, height: 844 });
	const composer = dialog.getByTestId('comment-composer');
	await composer.scrollIntoViewIfNeeded();
	// The chat history scrolls on its own: to its end, so the actions of the last message show too.
	await dialog.getByTestId('chat-history').evaluate((el) => el.scrollTo(0, el.scrollHeight));
	await page.waitForTimeout(300);
	await expect(composer).toBeInViewport();
	await expect(dialog.getByTestId('comment').last().getByRole('button', { name: 'Löschen' })).toBeInViewport();
	const onTop = await composer.evaluate((el) => {
		const r = el.getBoundingClientRect();
		const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
		return !!hit && el.contains(hit);
	});
	expect(onTop, 'composer covered by another element at 390').toBe(true);
	if (SHOTS) for (const s of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: s });
		await page.waitForTimeout(300);
		await page.screenshot({ path: `${SHOTS}/assistant-chat-end-390-${s}.png` });
	}
	await page.emulateMedia({ colorScheme: 'light' });
});

test('a hard question is answered by the larger model', async () => {
	await send('Eine schwierige Frage zur Architektur');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(2);
	expect((await answers()).map((c) => c.body)).toContain('Gründlich geprüft: Die Karte ist offen, als Nächstes kommt der Test.');
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status.models).toEqual(expect.arrayContaining(['claude-haiku-5-5', 'claude-sonnet-5-5']));
});

test('usage page warns from 80 % of the monthly limit', async () => {
	await send('Bitte teuer und ausführlich zusammenfassen');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(3);
	await page.goto('/settings/admin-claude-api');
	const usage = page.getByTestId('assistant-usage');
	await expect(usage).toHaveAttribute('data-tone', 'warning');
	await expect(page.getByTestId('assistant-warning')).toContainText('Über 80 % des Monatslimits verbraucht.');
	await expect(page.getByTestId('assistant-cost')).toContainText('0,82 $ von 1 $');
	await expect(page.getByTestId('assistant-answered')).toHaveText('3');
	const doc = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(doc.w).toBeLessThanOrEqual(doc.inner);
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-usage', w, s);
	// What one sees first at 390: the usage panel on top (f-b9ea9a80 B2).
	for (const s of ['light', 'dark'] as const) await shot('assistant-usage-top', 390, s, undefined, true);
	// 390: the last field and the save button stay reachable above the bottom tab bar when scrolled to the end.
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await page.waitForTimeout(300);
	const save = await page.getByTestId('assistant-save').boundingBox();
	const bar = await page.locator('nav.fixed.bottom-0').boundingBox();
	expect(save && bar && save.y + save.height <= bar.y, `save button ${JSON.stringify(save)} hidden by tab bar ${JSON.stringify(bar)}`).toBe(true);
	if (SHOTS) for (const s of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: s });
		await page.waitForTimeout(300);
		await page.screenshot({ path: `${SHOTS}/assistant-usage-end-390-${s}.png` });
	}
});

test('at the limit every message is handed over and the writer sees it', async () => {
	await send('Noch einmal teuer zusammenfassen');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(4);
	await page.goto('/settings/admin-claude-api');
	await expect(page.getByTestId('assistant-usage')).toHaveAttribute('data-tone', 'over');
	await expect(page.getByTestId('assistant-state')).toContainText('Pausiert: Monatslimit erreicht');
	await expect(page.getByTestId('assistant-warning')).toContainText('Monatslimit erreicht');
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-limit', w, s);
	for (const s of ['light', 'dark'] as const) await shot('assistant-limit-top', 390, s, undefined, true);
	await send('Wie ist der Stand jetzt?');
	await page.waitForTimeout(2500);
	expect((await answers()).length).toBe(4);
	await expect(await noteOf('Wie ist der Stand jetzt?')).toHaveText(FORWARDED);
	await shots('assistant-chat-limit', FORWARDED);
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status).toMatchObject({ limitReached: true, reason: 'limit_reached', forwarded: 2, answered: 4 });
});
