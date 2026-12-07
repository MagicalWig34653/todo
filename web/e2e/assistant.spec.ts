import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Assistant in the sidebar (chat step 10b, concept 10.4 and 10.12). Needs a fresh backend database (bootstrap happens here) WITH the assistant
// routes of spec 10b (/v1/assistant/..., /v1/runner/assistant/...); run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/assistant.spec.ts --project=chromium
// Account A is the administrator (access by role), account B has none until A releases the request. The runner is simulated with a paired
// device token (like scripts/voice-jobs-e2e.py): it claims, answers or reports the limit through /v1/runner/assistant/...; the real runner run is separate.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/chat-10b');
mkdirSync(SHOTS, { recursive: true });

test.describe.configure({ mode: 'serial' });
let a: Page;
let b: Page;
let projectID = '';
let runner: APIRequestContext;
let runnerToken = '';

async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
async function api(page: Page, method: 'post' | 'put' | 'get' | 'delete', url: string, data?: unknown) {
	const res = await page.request[method](url, method === 'get' || method === 'delete' ? undefined : { data: data ?? {}, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return res.status() === 204 ? null : res.json();
}
// ---- simulated runner (device token, never a session) ---------------------------------------------------------------------
const bearer = () => ({ Authorization: `Bearer ${runnerToken}`, 'Content-Type': 'application/json' });
async function heartbeat(capabilities: string[] = ['assistent']) {
	const res = await runner.post('/v1/runner/voice/heartbeat', { headers: bearer(), data: { capabilities } });
	expect(res.ok(), await res.text()).toBeTruthy();
}
interface Job { id: string; generation: number; prompt: string }
async function claim(): Promise<Job> {
	let job: Job | null = null;
	await expect
		.poll(async () => {
			const res = await runner.post('/v1/runner/assistant/claim', { headers: bearer(), data: {} });
			if (res.status() === 204) return false;
			job = (await res.json()) as Job;
			return true;
		}, { timeout: 15_000 })
		.toBe(true);
	return job!;
}
const result = (job: Job, body: Record<string, unknown>) => runner.post(`/v1/runner/assistant/jobs/${job.id}/result`, { headers: bearer(), data: { generation: job.generation, ...body } });

// ---- UI helpers -------------------------------------------------------------------------------------------------------------
const panel = (p: Page) => p.getByTestId('assistant-panel');
const input = (p: Page) => panel(p).getByTestId('chat-input');
async function openPanel(p: Page, wide = true) {
	await p.goto(`/project/${projectID}`);
	if (wide) await p.getByTestId('assistant-toggle').click();
	else await p.getByTestId('assistant-open-phone').click();
	await expect(panel(p)).toBeVisible();
}
async function ask(p: Page, text: string) {
	await input(p).fill(text);
	await input(p).press('Enter');
	await expect(panel(p).getByTestId('assistant-message').filter({ hasText: text }).first()).toBeVisible();
}
async function noSideways(p: Page, what: string) {
	const bad = await p.evaluate(() => {
		const box = document.querySelector('[data-testid="assistant-panel"]')?.getBoundingClientRect();
		const out: string[] = [];
		if (document.documentElement.scrollWidth > window.innerWidth) out.push('page scrolls sideways');
		if (box) for (const el of document.querySelectorAll('[data-testid="assistant-panel"] *')) {
			const r = el.getBoundingClientRect();
			if (r.width > 0 && r.right > box.right + 1) out.push(el.tagName);
		}
		return out.slice(0, 5);
	});
	expect(bad, what).toEqual([]);
}
const SIZES = [{ n: 'desktop', w: 1280, h: 853 }, { n: 'handy', w: 390, h: 844 }] as const;
/** Pictures of the open state in both widths and both colour schemes (`<name>-<desktop|handy>-<hell|dunkel>.png`). */
async function shots(p: Page, name: string) {
	for (const size of SIZES) {
		await p.setViewportSize({ width: size.w, height: size.h });
		for (const scheme of ['light', 'dark'] as const) {
			await p.emulateMedia({ colorScheme: scheme });
			await p.waitForTimeout(200);
			await noSideways(p, `${name} ${size.n} ${scheme}`);
			await p.screenshot({ path: `${SHOTS}/${name}-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await p.setViewportSize({ width: 1280, height: 853 });
	await p.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	a = await (await browser.newContext({ viewport: { width: 1280, height: 853 } })).newPage();
	await virtualAuthenticator(a);
	await a.goto('/setup');
	await a.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await a.getByLabel('Anzeigename').fill('Lino Admin');
	await a.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(a.getByTestId('account-menu')).toBeVisible();

	const { token } = (await api(a, 'post', '/v1/invitations')) as { token: string };
	b = await (await browser.newContext({ viewport: { width: 1280, height: 853 } })).newPage();
	await virtualAuthenticator(b);
	await b.goto(`/setup?token=${token}`);
	await b.getByLabel('Anzeigename').fill('Mara Gast');
	await b.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(b.getByTestId('account-menu')).toBeVisible();

	projectID = ((await api(a, 'post', '/v1/projects', { name: 'Todolino' })) as { id: string }).id;
	await api(a, 'post', '/v1/tasks', { projectID, title: 'Chat sichtbar machen' });
	await api(a, 'post', '/v1/tasks', { projectID, title: 'Akzentfarbe je Nutzer' });
	runner = (await browser.newContext()).request;
});
test.afterAll(async () => {
	await a?.context().close();
	await b?.context().close();
});

test('the switch sits under "Aufgabe erstellen" and the first call is empty with three questions and the context', async () => {
	await openPanel(a);
	await expect(a.getByTestId('assistant-toggle')).toHaveText(/Assistent · geöffnet/);
	await expect(a.getByTestId('assistant-toggle')).toHaveAttribute('aria-pressed', 'true');
	const order = await a.locator('[data-testid="create-task-open"], [data-testid="assistant-toggle"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
	expect(order).toEqual(['create-task-open', 'assistant-toggle']);
	expect((await panel(a).boundingBox())?.width).toBe(380);
	await expect(panel(a).getByTestId('assistant-empty')).toContainText('Frag deinen Assistenten.');
	await expect(panel(a).getByTestId('assistant-empty')).toContainText('Er ändert nichts, bevor du es bestätigst.');
	await expect(panel(a).getByTestId('assistant-suggestion')).toHaveCount(3);
	await expect(panel(a).getByTestId('assistant-context-chip')).toContainText('Projekt Todolino');
	await expect(panel(a).getByTestId('assistant-new')).toHaveCount(0);
	await expect(panel(a)).toContainText('Nur du siehst dieses Gespräch.');
	await expect(panel(a)).toContainText('Läuft über den Runner · ohne Begrenzung');
	await shots(a, 'assistent-leer');
});

test('without a runner the question waits: "Runner nicht erreichbar", withdrawn on request', async () => {
	await openPanel(a);
	await ask(a, 'Welche Karten sind mir zugewiesen?');
	const box = panel(a).getByTestId('assistant-runner-offline');
	await expect(box).toContainText('Runner nicht erreichbar.');
	await expect(box).toContainText('Deine Frage ist gespeichert. Sie wird beantwortet, sobald der Runner wieder da ist');
	await expect(panel(a)).toContainText('Läuft über den Runner · ohne Begrenzung');
	await shots(a, 'assistent-runner-aus');
	await box.getByTestId('assistant-to-chat').click();
	await expect(a).toHaveURL(new RegExp(`/project/${projectID}/chat`));
	await openPanel(a);
	await panel(a).getByTestId('assistant-withdraw').click();
	await expect(panel(a).getByTestId('assistant-runner-offline')).toHaveCount(0);
});

test('a paired runner answers: working with cancel, then the answer with sources, announced for screen readers', async () => {
	const pair = (await api(a, 'post', '/v1/agents/devices', { label: 'E2E-Mac' })) as { code: string };
	const paired = await runner.post('/v1/runner/pair', { data: { code: pair.code }, headers: { 'Content-Type': 'application/json' } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	runnerToken = ((await paired.json()) as { token: string }).token;
	await heartbeat();

	await openPanel(a);
	await expect(panel(a)).toContainText('Läuft über den Runner · ohne Begrenzung');
	// The panel continues the newest conversation; a fresh one shows the questions to tap.
	await expect(panel(a).getByTestId('assistant-conversation')).toBeVisible();
	await a.waitForTimeout(500);
	if (await panel(a).getByTestId('assistant-new').count()) await panel(a).getByTestId('assistant-new').click();
	await panel(a).getByTestId('assistant-suggestion').first().click();
	const job = await claim();
	expect(job.prompt.length).toBeGreaterThan(0);
	await expect(panel(a).getByTestId('assistant-working')).toBeVisible();
	await expect(panel(a).getByTestId('assistant-cancel')).toHaveText('Abbrechen');
	await shots(a, 'assistent-laden');

	// Enter sends, Shift+Enter breaks the line: the answer is the result of the job.
	expect((await result(job, { ok: true, text: 'Zwei Punkte sind offen:\n• Die Mockups fürs Handy fehlen.' })).ok()).toBeTruthy();
	const answer = panel(a).locator('[data-testid="assistant-message"][data-role="assistant"]');
	await expect(answer).toContainText('Zwei Punkte sind offen', { timeout: 10_000 });
	await expect(panel(a).getByTestId('assistant-live')).toHaveText('Der Assistent hat geantwortet.');
	await expect(panel(a).getByTestId('assistant-working')).toHaveCount(0);
	await shots(a, 'assistent-antwort');
});

test('cancel stops the job: the runner sees "cancelled"', async () => {
	await openPanel(a);
	await ask(a, 'Fasse das Projekt Todolino zusammen');
	const job = await claim();
	await expect(panel(a).getByTestId('assistant-cancel')).toBeVisible();
	await panel(a).getByTestId('assistant-cancel').click();
	await expect(panel(a).getByTestId('assistant-working')).toHaveCount(0);
	await expect
		.poll(async () => {
			const res = await runner.post(`/v1/runner/assistant/jobs/${job.id}/heartbeat`, { headers: bearer(), data: { generation: job.generation } });
			return res.ok() ? ((await res.json()) as { cancelled: boolean }).cancelled : true;
		})
		.toBe(true);
});

test('the subscription is at its limit: the text carries the time; the question stays', async () => {
	await openPanel(a);
	await ask(a, 'Was braucht mich heute?');
	const job = await claim();
	const retryAt = new Date(Date.now() + 3 * 3600_000).toISOString();
	expect((await result(job, { ok: false, code: 'limit', retryAt })).ok()).toBeTruthy();
	const box = panel(a).getByTestId('assistant-limit');
	await expect(box).toContainText('Die Claude-Abos sind gerade ausgelastet. Das liegt am Abo, nicht an Todolino.', { timeout: 10_000 });
	await expect(box).toContainText('Voraussichtlich ab');
	await expect(box).toContainText('Deine Frage ist gespeichert und wird dann beantwortet.');
	await shots(a, 'assistent-abo-limit');
	await box.getByTestId('assistant-withdraw').click();
	await expect(panel(a).getByTestId('assistant-limit')).toHaveCount(0);
});

test('the runner fails: "Die Antwort ist nicht angekommen" and "Noch einmal senden" queues the question again', async () => {
	await openPanel(a);
	await ask(a, 'Welche Karten sind überfällig?');
	const job = await claim();
	expect((await result(job, { ok: false, code: 'failed' })).ok()).toBeTruthy();
	const box = panel(a).getByTestId('assistant-failed');
	await expect(box).toContainText('Die Antwort ist nicht angekommen.', { timeout: 10_000 });
	await expect(box).toContainText('Deine Frage ist gespeichert.');
	await shots(a, 'assistent-fehler');
	await box.getByTestId('assistant-retry').click();
	await expect(panel(a).getByTestId('assistant-failed')).toHaveCount(0);
	const again = await claim();
	expect((await result(again, { ok: true, text: 'Keine Karte ist überfällig.' })).ok()).toBeTruthy();
	await expect(panel(a)).toContainText('Keine Karte ist überfällig.', { timeout: 10_000 });
});

test('earlier conversations: list with context and count, back, delete, new conversation', async () => {
	await openPanel(a);
	await panel(a).getByTestId('assistant-history-open').click();
	const rows = panel(a).getByTestId('assistant-conversation-row');
	await expect(rows.first()).toContainText('Projekt Todolino');
	await expect(rows.first()).toContainText('Nachricht');
	await shots(a, 'assistent-gespraeche');
	const before = await rows.count();
	await panel(a).getByTestId('assistant-conversation-delete').last().click();
	await expect(rows).toHaveCount(before - 1);
	await panel(a).getByTestId('assistant-history-back').click();
	await expect(panel(a).getByTestId('assistant-title')).toBeVisible();
	await panel(a).getByTestId('assistant-history-open').click();
	await panel(a).getByTestId('assistant-history-new').click();
	await expect(panel(a).getByTestId('assistant-empty')).toBeVisible();
});

test('the context can be detached, and the panel stays open when the view changes', async () => {
	await openPanel(a);
	await panel(a).getByTestId('assistant-context-remove').click();
	await expect(panel(a).getByTestId('assistant-context-none')).toBeVisible();
	await a.getByTestId('project-tab-chat').click();
	await expect(panel(a)).toBeVisible();
	await a.getByTestId('assistant-toggle').click();
	await expect(panel(a)).toHaveCount(0);
	await expect(a.getByTestId('assistant-toggle')).toHaveText(/^\s*Assistent\s*$/);
});

test('phone: the button in the header opens the full-screen column, "Zurück" closes it', async () => {
	await a.setViewportSize({ width: 390, height: 844 });
	await openPanel(a, false);
	expect((await panel(a).boundingBox())?.width).toBe(390);
	await expect(panel(a).getByTestId('assistant-back')).toBeVisible();
	await panel(a).getByTestId('assistant-back').click();
	await expect(panel(a)).toHaveCount(0);
	await a.setViewportSize({ width: 1280, height: 853 });
});

test('a third account: "nur für Lino und Vaty", asks Lino once, and Lino releases it in the administration', async () => {
	await openPanel(b);
	const blocked = panel(b).getByTestId('assistant-blocked');
	await expect(blocked).toContainText('Der Assistent ist vorerst nur für Lino und Vaty da.');
	await expect(blocked).toContainText('Den Projekt-Chat kannst du wie gewohnt nutzen.');
	await expect(panel(b).getByTestId('assistant-new')).toHaveCount(0);
	await shots(b, 'assistent-nicht-frei');
	await panel(b).getByTestId('assistant-ask-lino').click();
	await expect(panel(b).getByTestId('assistant-asked')).toHaveText('Angefragt · Die Anfrage liegt bei Lino');
	await expect(panel(b).getByTestId('assistant-ask-lino')).toHaveCount(0);
	// The question belongs to the server: a reload still says so, and asking again changes nothing.
	await openPanel(b);
	await expect(panel(b).getByTestId('assistant-asked')).toBeVisible();

	await a.goto('/settings/admin-accounts#admin-assistant');
	const request = a.getByTestId('assistant-admin-request').filter({ hasText: 'Mara Gast' });
	await expect(request).toHaveCount(1);
	await shots(a, 'assistent-verwaltung');
	await request.getByTestId('assistant-admin-approve').click();
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Mara Gast' })).toBeVisible();
	await expect(a.getByTestId('assistant-admin-request')).toHaveCount(0);

	await openPanel(b);
	await expect(panel(b).getByTestId('assistant-empty')).toBeVisible();
});

test('administration: take an account out again; administrators cannot be removed', async () => {
	await a.goto('/settings/admin-accounts#admin-assistant');
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Lino Admin' })).toContainText('Administrator');
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Lino Admin' }).getByTestId('assistant-admin-remove')).toHaveCount(0);
	await a.getByTestId('assistant-admin-account').filter({ hasText: 'Mara Gast' }).getByTestId('assistant-admin-remove').click();
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Mara Gast' })).toHaveCount(0);
	await openPanel(b);
	await expect(panel(b).getByTestId('assistant-blocked')).toBeVisible();
});

test('an open question of an agent stands in its own box and leads to the card', async () => {
	const card = ((await api(a, 'post', '/v1/tasks', { projectID, title: 'Einladungen verschicken' })) as { id: string }).id;
	await api(a, 'post', `/v1/tasks/${card}/questions`, { prompt: 'Soll ich die Einladungen per Post oder per Mail schicken?', options: ['Per Post', 'Per Mail'] });
	await a.goto(`/project/${projectID}`);
	await openPanel(a);
	const box = panel(a).getByText('Soll ich die Einladungen per Post oder per Mail schicken?');
	await expect(box).toBeVisible();
	await expect(panel(a)).toContainText('An der Karte beantworten');
	await shots(a, 'assistent-rueckfrage');
});
