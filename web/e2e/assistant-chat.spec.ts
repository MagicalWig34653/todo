import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { createHash } from 'node:crypto';
import { waitForStableVisuals } from './support/visuals';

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
let ben: Page;
let projectID = '';
let taskID = '';
let teamTaskID = '';
let customerTaskID = '';

type Comment = { id: string; body: string; authorKind: 'person' | 'agent'; authorLabel?: string | null };
const comments = async (): Promise<Comment[]> => (await page.request.get(`/v1/tasks/${taskID}/comments`)).json();
const answers = async () => (await comments()).filter((c) => c.authorKind === 'agent' && c.authorLabel === LABEL);

async function send(text: string, task = taskID) {
	const r = await page.request.post(`/v1/tasks/${task}/comments`, { ...json, data: { body: text } });
	expect(r.status(), await r.text()).toBeLessThan(300);
}

// No promise of an answer: the receiver (Mac watcher) promises it itself when it takes over (f-b9ea9a80 B16).
// It says how it goes on: someone takes over, which may take a few minutes (f-b9ea9a80 R4 N2).
// Card 8727B0D2: the hand-over is a small mark on the message (server reaction "forwarded"), no hint text.
const FORWARDED = 'Weitergegeben an Brain (Server)';
// The Mac watcher's receipt, word for word from orchestrator tools/chat_waechter.py (EINGANG, NAME); it posts it via MCP add_comment.
const WATCHER = 'Chat-Wächter';
// EINGANG in orchestrator tools/chat_waechter.py (f-b9ea9a80 R5 B19: third person, says who takes over, no "weitergegeben")
const RECEIPT = 'Ein Agent hat die Nachricht übernommen. Die Antwort folgt hier im Chat.';

/** Real OAuth (register, authorize, consent, PKCE token) for /mcp, like the watcher's own connection (tasks:read comments:write). */
async function watcherToken(): Promise<string> {
	const base = test.info().project.use.baseURL!;
	const redirect = 'http://127.0.0.1:54321/callback';
	const reg = await (await page.request.post('/oauth/register', { ...json, data: { client_name: WATCHER, redirect_uris: [redirect] } })).json();
	const verifier = 'w'.repeat(64);
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	const resource = (await (await page.request.get('/.well-known/oauth-protected-resource/mcp')).json()).resource as string;
	const q = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: redirect, scope: 'tasks:read comments:write', state: 's', resource, code_challenge: challenge, code_challenge_method: 'S256' });
	const auth = await page.request.get(`/oauth/authorize?${q}`, { headers: { Accept: 'application/json' } });
	expect(auth.status(), await auth.text()).toBe(200);
	const consent = await page.request.post('/oauth/consent', { ...json, data: { consent_token: (await auth.json()).consent_token, approve: true, project_ids: [projectID] } });
	expect(consent.status(), await consent.text()).toBe(200);
	const code = new URL((await consent.json()).redirect_uri).searchParams.get('code')!;
	const tok = await fetch(`${base}/oauth/token`, { method: 'POST', ...json, body: JSON.stringify({ grant_type: 'authorization_code', client_id: reg.client_id, resource, code, redirect_uri: redirect, code_verifier: verifier }) });
	expect(tok.status).toBe(200);
	return (await tok.json()).access_token as string;
}
async function watcherPosts(task: string, body: string) {
	const base = test.info().project.use.baseURL!;
	const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await watcherToken()}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'add_comment', arguments: { taskID: task, body, agentName: WATCHER } } }) });
	const res = (await r.json()).result;
	expect(res.isError ?? false, res.content[0].text).toBe(false);
}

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
	await waitForStableVisuals(page);
	// Whole page: a viewport as tall as the page, so the fixed tab bar sits below the content instead of over it (B13).
	// The settings list scrolls on its own: make room for all of it, too (f-b9ea9a80 B6).
	if (!top)
		await page.setViewportSize({
			width,
			height: Math.max(
				900,
				await page.evaluate(() => {
					const nav = document.querySelector('[data-testid="settings-nav"]');
					const list = nav && nav.clientHeight > 0 ? nav.getBoundingClientRect().top + window.scrollY + nav.scrollHeight + 32 : 0;
					return Math.ceil(Math.max(document.documentElement.scrollHeight, list));
				})
			)
		});
	await waitForStableVisuals(page);
	await page.screenshot({ path: `${SHOTS}/${name}-${width}-${scheme}.png` });
}

/** Contrast of a text against the backgrounds it sits on, from the rendered colours (WCAG, f-b9ea9a80 B10). */
async function contrastOf(testid: string) {
	return page.getByTestId(testid).evaluate((el) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
		const paint = (colors: string[]) => {
			ctx.fillStyle = '#fff';
			ctx.fillRect(0, 0, 1, 1);
			for (const c of colors) {
				ctx.fillStyle = c;
				ctx.fillRect(0, 0, 1, 1);
			}
			return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
		};
		const layers: string[] = [];
		for (let n: Element | null = el; n; n = n.parentElement) layers.unshift(getComputedStyle(n).backgroundColor);
		const lum = (rgb: number[]) => {
			const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const [hi, lo] = [lum(paint([...layers, getComputedStyle(el).color])), lum(paint(layers))].sort((a, b) => b - a);
		return (hi + 0.05) / (lo + 0.05);
	});
}
async function expectReadable(testid: string) {
	for (const s of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: s });
		await waitForStableVisuals(page);
		expect.soft(await contrastOf(testid), `${testid} ${s}`).toBeGreaterThanOrEqual(4.5);
	}
	await page.emulateMedia({ colorScheme: 'light' });
}
const shots = async (name: string, focus?: string) => {
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot(name, w, s, focus);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.emulateMedia({ colorScheme: 'light' });
};

/** The hand-over mark under the person's message in the card chat (card 8727B0D2; before: the hint text, f-b9ea9a80 B3). */
async function noteOf(text: string, task = taskID) {
	await page.goto(`/for-you?card=task:${task}`);
	return page.getByTestId('card-dialog').getByTestId('comment').filter({ hasText: text }).locator('[data-testid="reaction"][data-kind="forwarded"]');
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
	const kubus = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Kubus', parentID: parent.id } })).json();
	customerTaskID = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: kubus.id, title: 'Angebot prüfen' } })).json()).id;
	// A team project shared with a second person, never released: people talk to each other there (f-b9ea9a80 B9).
	const team = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Team E2E' } })).json();
	teamTaskID = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: team.id, title: 'Abstimmung' } })).json()).id;
	const invite = await (await page.request.post('/v1/invitations', { ...json, data: {} })).json();
	ben = await signedInPage(browser, 'Ben Kollege', invite.token);
	const benID = (await (await ben.request.get('/v1/me')).json()).id;
	const grant = await page.request.put(`/v1/projects/${team.id}/grants`, { ...json, data: { principalType: 'person', principalID: benID, role: 'edit' } });
	expect(grant.status(), await grant.text()).toBeLessThan(300);
});
test.afterAll(async () => {
	await page?.context().close();
	await ben?.context().close();
});

test('without released project nothing goes to the API and nothing is promised', async () => {
	await page.goto('/settings/admin-claude-api');
	await expect(page.getByTestId('assistant-state')).toContainText('noch kein Projekt freigegeben');
	await expect(page.getByTestId('assistant-released')).toHaveText('Noch kein Projekt freigegeben.');
	await shots('assistant-no-projects');
	await send('Ist die Karte schon offen?');
	// Negative observation window: allow the server worker 2.5 s to produce an unwanted answer.
	await page.waitForTimeout(2500);
	expect(await answers()).toEqual([]);
	// No promise of an answer where the server has no say (f-b9ea9a80 B9).
	await expect(await noteOf('Ist die Karte schon offen?')).toHaveCount(0);
	await expect(page.getByTestId('card-dialog').getByTestId('comment').filter({ hasText: 'Ist die Karte schon offen?' })).toBeVisible();
});

test('admin releases the project by name and sets a 1 $ limit', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/settings/admin-claude-api');
	// The active entry is in view in the left list, not hidden below its edge (f-b9ea9a80 B6).
	await expect.soft(page.getByTestId('settings-nav').locator('[aria-current="page"]')).toBeInViewport({ ratio: 1 });
	const row = page.getByTestId('assistant-project').filter({ hasText: 'Assistent E2E' });
	await expect(row).toContainText('gehört Lina Admin');
	// No IDs anywhere on the page (f-b9ea9a80 B1).
	await expect(page.locator('main')).not.toContainText(projectID);
	// Where the admin decides, the consequence is said; no rule which projects to take (card 152C59C9).
	await expect(page.locator('main').getByText(/Projekten ohne Agenten bleibt ohne Antwort/)).toBeVisible();
	await expect(page.locator('main').getByText(/Zustimmung/)).toHaveCount(0);
	const customer = page.getByTestId('assistant-project').filter({ hasText: 'Kunden › Kubus' });
	await expect(customer.getByRole('checkbox')).not.toBeChecked();
	await row.getByRole('checkbox').check();
	await page.getByTestId('assistant-limit').fill('1');
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toHaveText('Gespeichert.', { timeout: 15_000 });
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

test('people talk in a project without release: no server answer, no note (f-b9ea9a80 B9)', async () => {
	const post = async (p: Page, body: string) => {
		const r = await p.request.post(`/v1/tasks/${teamTaskID}/comments`, { ...json, data: { body } });
		expect(r.status(), await r.text()).toBeLessThan(300);
		return (await r.json()) as { assistantState?: string | null };
	};
	expect((await post(page, 'Ben, ist das unklar oder passt der Entwurf so?')).assistantState ?? null).toBeNull();
	expect((await post(ben, 'Passt so, ich übernehme den Rest.')).assistantState ?? null).toBeNull();
	// Negative observation window: allow the server worker 2.5 s to produce an unwanted answer.
	await page.waitForTimeout(2500);
	const list: Comment[] = await (await page.request.get(`/v1/tasks/${teamTaskID}/comments`)).json();
	expect(list.filter((c) => c.authorKind === 'agent')).toEqual([]);
	await page.goto(`/for-you?card=task:${teamTaskID}`);
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog.getByText('Passt so, ich übernehme den Rest.')).toBeVisible();
	await expect(dialog.getByTestId('comment-assistant-state')).toHaveCount(0);
	// The file picker speaks German, not the browser's "Choose File" (f-b9ea9a80 B7): the native field stays hidden,
	// the German button opens it (solved on main by the card window acceptance, 449d0401).
	await expect.soft(dialog.getByTestId('attachment-file')).toBeHidden();
	await expect.soft(dialog.getByTestId('attachment-upload')).toContainText('hochladen');
	await shots('assistant-chat-people', 'Passt so, ich übernehme den Rest.');
	// The customer project stays unreleased while another project is released: no answer, no note (B9, B17: own name).
	await send('Ist das Angebot schon raus?', customerTaskID);
	// Negative observation window: allow the server worker 2.5 s to produce an unwanted answer.
	await page.waitForTimeout(2500);
	const customer: Comment[] = await (await page.request.get(`/v1/tasks/${customerTaskID}/comments`)).json();
	expect(customer.filter((c) => c.authorKind === 'agent')).toEqual([]);
	await expect(await noteOf('Ist das Angebot schon raus?', customerTaskID)).toHaveCount(0);
	await expect(page.getByTestId('card-dialog').getByText('Kubus').first()).toBeVisible();
	await shots('assistant-chat-not-released', 'Ist das Angebot schon raus?');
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
	await expect.poll(async () => (await (await page.request.get('/v1/admin/assistant')).json()).forwarded, { timeout: 20_000, message: 'unclear message handed over' }).toBe(1);
	expect((await answers()).length).toBe(1);
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status.forwarded).toBe(1);
	expect(status.answered).toBe(1);
	// The person sees that the message was handed over and that the answer comes later (f-b9ea9a80 B3).
	await expect(await noteOf('Das ist mir unklar')).toHaveAttribute('title', FORWARDED);
	const dialog = page.getByTestId('card-dialog');
	// Only the unclear message carries the mark; the answered one does not.
	await expect(dialog.locator('[data-testid="reaction"][data-kind="forwarded"]')).toHaveCount(1);
	await shots('assistant-chat', 'Das ist mir unklar');
	// 390: the composer below the last message stays visible and is not covered (tab bar or anything else).
	await page.setViewportSize({ width: 390, height: 844 });
	const composer = dialog.getByTestId('comment-composer');
	await composer.scrollIntoViewIfNeeded();
	// The chat history scrolls on its own: to its end, so the actions of the last message show too.
	await dialog.getByTestId('chat-history').evaluate((el) => el.scrollTo(0, el.scrollHeight));
	await waitForStableVisuals(page);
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
		await waitForStableVisuals(page);
		await page.screenshot({ path: `${SHOTS}/assistant-chat-end-390-${s}.png` });
	}
	await page.emulateMedia({ colorScheme: 'light' });
	// The watcher takes over and confirms in the chat; the note has done its job (f-b9ea9a80 R4 N2).
	await watcherPosts(taskID, RECEIPT);
	await expect(dialog.getByText(RECEIPT)).toBeVisible({ timeout: 15_000 });
	await expect(dialog.getByText(WATCHER).first()).toBeVisible();
	await expect(dialog.getByTestId('comment-assistant-state')).toHaveCount(0);
	// One word for one thing across both senders, nobody speaks as "ich" (f-b9ea9a80 R5 B19).
	await expect.soft(dialog.getByText(/weiterge/i)).toHaveCount(0);
	await expect.soft(dialog.getByText(RECEIPT)).not.toHaveText(/\b(ich|mich|mir)\b/i);
	await shots('assistant-chat-watcher', RECEIPT);
});

test('a hard question is answered by the larger model', async () => {
	await send('Eine schwierige Frage zur Architektur');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(2);
	expect((await answers()).map((c) => c.body)).toContain('Gründlich geprüft: Die Karte ist offen, als Nächstes kommt der Test.');
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status.models).toEqual(expect.arrayContaining(['claude-haiku-5-5', 'claude-sonnet-5-6']));
});

test('usage page warns from 80 % of the monthly limit', async () => {
	await send('Bitte teuer und ausführlich zusammenfassen');
	await expect.poll(async () => (await answers()).length, { timeout: 20_000 }).toBe(3);
	await page.goto('/settings/admin-claude-api');
	const usage = page.getByTestId('assistant-usage');
	await expect(usage).toHaveAttribute('data-tone', 'warning');
	await expect(page.getByTestId('assistant-warning')).toContainText('Über 80 % des Monatslimits verbraucht.');
	await expectReadable('assistant-warning');
	await expect(page.getByTestId('assistant-cost')).toContainText('0,82 $ von 1 $');
	await expect(page.getByTestId('assistant-answered')).toHaveText('3');
	// One word for one thing, the same as at the message (f-b9ea9a80 R4 N1).
	await expect(usage.getByText('Selbst beantwortet', { exact: true })).toBeVisible();
	await expect(usage.getByText('Nicht selbst beantwortet', { exact: true })).toBeVisible();
	await expect(page.locator('main').getByText(/weitergegeben/i)).toHaveCount(0);
	const doc = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(doc.w).toBeLessThanOrEqual(doc.inner);
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-usage', w, s);
	// What one sees first at 390: the usage panel on top (f-b9ea9a80 B2).
	for (const s of ['light', 'dark'] as const) await shot('assistant-usage-top', 390, s, undefined, true);
	// 390: the last field and the save button stay reachable above the bottom tab bar when scrolled to the end.
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await waitForStableVisuals(page);
	const save = await page.getByTestId('assistant-save').boundingBox();
	const bar = await page.locator('nav.phone-dock').boundingBox();
	expect(save && bar && save.y + save.height <= bar.y, `save button ${JSON.stringify(save)} hidden by tab bar ${JSON.stringify(bar)}`).toBe(true);
	if (SHOTS) for (const s of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: s });
		await waitForStableVisuals(page);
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
	// AA for small text in light and dark (f-b9ea9a80 B10).
	await expectReadable('assistant-warning');
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-limit', w, s);
	for (const s of ['light', 'dark'] as const) await shot('assistant-limit-top', 390, s, undefined, true);
	await send('Wie ist der Stand jetzt?');
	// Negative observation window: allow the server worker 2.5 s to produce an unwanted answer.
	await page.waitForTimeout(2500);
	expect((await answers()).length).toBe(4);
	await expect(await noteOf('Wie ist der Stand jetzt?')).toHaveAttribute('title', FORWARDED);
	await shots('assistant-chat-limit', 'Wie ist der Stand jetzt?');
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status).toMatchObject({ limitReached: true, reason: 'limit_reached', forwarded: 2, answered: 4 });
});

// Card ED91263D: a general question on an empty card is answered from the project's state, and the admin page says why
// other messages were not answered.
test('"Wie läuft das Projekt?" on an empty card is answered; the admin page names the reasons', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/settings/admin-claude-api');
	const recent = page.getByTestId('assistant-recent');
	await expect(recent).toContainText('Das Monatslimit war erreicht.');
	await expect(recent).toContainText('In Karte und Projektstand stand keine sichere Antwort');
	await expect(recent).toContainText('Assistent E2E');
	// Back under the limit.
	await page.getByTestId('assistant-limit').fill('50');
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toHaveText('Gespeichert.', { timeout: 15_000 });
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title: 'Leere Karte' } })).json();
	await send('Wie läuft das Projekt?', task.id);
	await page.goto(`/for-you?card=task:${task.id}`);
	const answer = page.getByTestId('card-dialog').getByText(/^Offene Karten: 1, in Arbeit: 0, zur Abnahme: 0\. Letzte Aktivität am \d\d\.\d\d\. \(Login-Seite\)\. Offene Fragen: 0\.$/);
	await expect(answer).toBeVisible({ timeout: 20_000 });
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-project-status', w, s, 'Offene Karten');
	await page.goto('/settings/admin-claude-api');
	await expect(recent).toBeVisible();
	const doc = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(doc.w).toBeLessThanOrEqual(doc.inner);
	for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) await shot('assistant-reasons', w, s);
});
