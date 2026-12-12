import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, mcp } from './support/oauth';

/** Let resized/themed content paint and finish finite UI transitions before measuring or recording it. */
async function settleVisuals(page: import('@playwright/test').Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	});
	await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) =>
		animation.playState === 'running' && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime))
	).length), { message: 'finite UI animations have finished' }).toBe(0);
}

// Assistant in the sidebar (chat step 10b, concept 10.4 and 10.12). Needs a fresh backend database (bootstrap happens here) WITH the assistant
// routes of spec 10b (/v1/assistant/..., /v1/runner/assistant/...); run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/assistant.spec.ts --project=chromium
// Account A (Lino) is the first administrator and on the list, B (Mara) has no assistant until A releases the request, C (Vaty) is entered
// by hand and answered by A's released runner. The runner is simulated with a paired
// device token (like scripts/voice-jobs-e2e.py): it claims, answers or reports the limit through /v1/runner/assistant/...; the real runner run is separate.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/chat-10b');
mkdirSync(SHOTS, { recursive: true });
const SHOTS_10C = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/chat-10c');
mkdirSync(SHOTS_10C, { recursive: true });
const SHOTS_MD = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/assistent-markdown-e3b9995f');
mkdirSync(SHOTS_MD, { recursive: true });
let mockupsID = '';
let colorID = '';

test.describe.configure({ mode: 'serial' });
let a: Page;
let b: Page;
let c: Page;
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
async function shots(p: Page, name: string, dir = SHOTS) {
	for (const size of SIZES) {
		await p.setViewportSize({ width: size.w, height: size.h });
		for (const scheme of ['light', 'dark'] as const) {
			await p.emulateMedia({ colorScheme: scheme });
			await settleVisuals(p);
			await noSideways(p, `${name} ${size.n} ${scheme}`);
			await p.screenshot({ path: `${dir}/${name}-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await p.setViewportSize({ width: 1280, height: 853 });
	await p.emulateMedia({ colorScheme: 'light' });
}

/** On the phone the full-screen column does not say whose account it is: the picture shows the account's start page ("V" in
 * the header, only the own project) next to the answer. The labels sit outside the app's screenshots. */
async function vatyPhoneShots(p: Page) {
	const sheet = await p.context().newPage();
	for (const scheme of ['light', 'dark'] as const) {
		await p.setViewportSize({ width: 390, height: 844 });
		await p.emulateMedia({ colorScheme: scheme });
		await settleVisuals(p);
		const answer = await p.screenshot();
		await panel(p).getByTestId('assistant-back').click();
		await expect(panel(p)).toHaveCount(0);
		await settleVisuals(p);
		const start = await p.screenshot();
		await p.getByTestId('assistant-open-phone').click();
		await expect(panel(p).getByTestId('assistant-source')).toBeVisible();
		const fig = (title: string, png: Buffer) => `<figure style="margin:0"><figcaption style="height:44px">${title}</figcaption><img width="390" height="844" style="border:1px solid #888" src="data:image/png;base64,${png.toString('base64')}"></figure>`;
		await sheet.setViewportSize({ width: 820, height: 912 });
		await sheet.setContent(`<body style="margin:0;padding:12px;display:flex;gap:12px;font:600 15px system-ui;background:${scheme === 'light' ? '#e5e7eb;color:#111' : '#374151;color:#fff'}">${fig('1 · Vatys Konto (kein Verwalter): „V“ oben rechts', start)}${fig('2 · Vatys Antwort nach der Freigabe', answer)}</body>`);
		await sheet.screenshot({ path: `${SHOTS}/assistent-vaty-antwort-handy-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
	}
	await sheet.close();
	await p.setViewportSize({ width: 1280, height: 853 });
	await p.emulateMedia({ colorScheme: 'light' });
}

/** Pictures of a page outside the panel; `focus` is scrolled into the middle (or below the header with `start`) so nothing hides it. */
async function pageShots(p: Page, name: string, focus: import('@playwright/test').Locator, block: 'center' | 'start' = 'center') {
	for (const size of SIZES) {
		await p.setViewportSize({ width: size.w, height: size.h });
		for (const scheme of ['light', 'dark'] as const) {
			await p.emulateMedia({ colorScheme: scheme });
			await focus.evaluate((el, b) => {
				(el as HTMLElement).style.scrollMarginTop = '72px';
				el.scrollIntoView({ block: b });
			}, block);
			await settleVisuals(p);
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
	await a.getByLabel('Anzeigename').fill('Lino');
	await a.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(a.getByTestId('account-menu')).toBeVisible();

	const { token } = (await api(a, 'post', '/v1/invitations')) as { token: string };
	b = await (await browser.newContext({ viewport: { width: 1280, height: 853 } })).newPage();
	await virtualAuthenticator(b);
	await b.goto(`/setup?token=${token}`);
	await b.getByLabel('Anzeigename').fill('Mara Gast');
	await b.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(b.getByTestId('account-menu')).toBeVisible();

	c = await (await browser.newContext({ viewport: { width: 1280, height: 853 } })).newPage();
	await virtualAuthenticator(c);
	const second = (await api(a, 'post', '/v1/invitations')) as { token: string };
	await c.goto(`/setup?token=${second.token}`);
	await c.getByLabel('Anzeigename').fill('Vaty');
	await c.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(c.getByTestId('account-menu')).toBeVisible();

	projectID = ((await api(a, 'post', '/v1/projects', { name: 'Todolino' })) as { id: string }).id;
	mockupsID = ((await api(a, 'post', '/v1/tasks', { projectID, title: 'Chat sichtbar machen' })) as { id: string }).id;
	colorID = ((await api(a, 'post', '/v1/tasks', { projectID, title: 'Akzentfarbe je Nutzer' })) as { id: string }).id;
	runner = (await browser.newContext()).request;
});
test.afterAll(async () => {
	await a?.context().close();
	await b?.context().close();
	await c?.context().close();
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
	// No runner is paired yet: the line under the field says so.
	await expect(panel(a)).toContainText('Noch kein Runner für dein Konto · Fragen warten');
	await shots(a, 'assistent-leer-ohne-runner');
});

test('without a runner the question waits: "Runner nicht erreichbar", withdrawn on request', async () => {
	await openPanel(a);
	await ask(a, 'Welche Karten sind mir zugewiesen?');
	const box = panel(a).getByTestId('assistant-runner-offline');
	await expect(box).toContainText('Noch kein Runner für dein Konto.');
	await expect(box).toContainText('Einstellungen › Agenten & Runner');
	await expect(panel(a)).not.toContainText('ohne Begrenzung');
	await box.getByTestId('assistant-to-chat').click();
	await expect(a).toHaveURL(new RegExp(`/project/${projectID}/chat`));
	await openPanel(a);
	await panel(a).getByTestId('assistant-withdraw').click();
	await expect(panel(a).getByTestId('assistant-runner-offline')).toHaveCount(0);
});

test('a paired runner without the assistant: the app says what is missing and where to change it (ECBA4F15)', async () => {
	// Lino's state on 8.12.: the Mac is paired and reports only "sprache".
	const dir = resolve(SHOTS, '../assistent-runner-ecba4f15');
	const pair = (await api(a, 'post', '/v1/agents/devices', { label: 'Linos MacBook Pro' })) as { id: string; code: string };
	const paired = await runner.post('/v1/runner/pair', { data: { code: pair.code }, headers: { 'Content-Type': 'application/json' } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	const token = ((await paired.json()) as { token: string }).token;
	const beat = await runner.post('/v1/runner/voice/heartbeat', { data: { capabilities: ['sprache'] }, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
	expect(beat.ok(), await beat.text()).toBeTruthy();
	const [device] = ((await api(a, 'get', '/v1/agents/devices')) as { id: string; label: string; revokedAt?: string }[]).filter((d) => d.label === 'Linos MacBook Pro' && !d.revokedAt);

	await openPanel(a);
	await expect(panel(a)).toContainText('Dein Runner kann den Assistenten noch nicht · Fragen warten');
	await ask(a, 'Was steht heute an?');
	const box = panel(a).getByTestId('assistant-runner-offline');
	await expect(box).toContainText('„Linos MacBook Pro“ ist gekoppelt, meldet den Assistenten aber nicht.');
	await expect(box).toContainText('Aktualisiere den Runner auf diesem Mac und starte ihn neu');
	await expect(panel(a)).not.toContainText('Noch kein Runner');
	await shots(a, 'runner-ohne-assistent', dir);
	await box.getByTestId('assistant-withdraw').click();
	await expect(box).toHaveCount(0);

	await a.goto('/settings/admin-accounts#admin-assistant');
	const none = a.getByTestId('assistant-admin-runner-none');
	await expect(none).toContainText('„Linos MacBook Pro“ ist gekoppelt, meldet den Assistenten aber nicht.');
	await none.scrollIntoViewIfNeeded();
	for (const scheme of ['light', 'dark'] as const) {
		await a.emulateMedia({ colorScheme: scheme });
		await settleVisuals(a);
		await a.screenshot({ path: `${dir}/verwaltung-ohne-assistent-desktop-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
	}
	await a.emulateMedia({ colorScheme: 'light' });
	expect((await a.request.delete(`/v1/agents/devices/${device.id}`, { headers: { 'Content-Type': 'application/json' } })).ok()).toBeTruthy();
});

test('a paired runner answers: working with cancel, then the answer with sources, announced for screen readers', async () => {
	const pair = (await api(a, 'post', '/v1/agents/devices', { label: 'E2E-Mac' })) as { code: string };
	const paired = await runner.post('/v1/runner/pair', { data: { code: pair.code }, headers: { 'Content-Type': 'application/json' } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	runnerToken = ((await paired.json()) as { token: string }).token;
	// Paired but away (no heartbeat with the capability yet is the same for the person): the concept's wording.
	await heartbeat();
	await openPanel(a);
	await expect(panel(a)).toContainText('Läuft über den Runner · ohne Begrenzung');
	await shots(a, 'assistent-leer');
	// The panel continues the newest conversation; a fresh one shows the questions to tap.
	await expect(panel(a).getByTestId('assistant-conversation')).toBeVisible();
	await expect(panel(a).getByTestId('assistant-new').or(panel(a).getByTestId('assistant-empty'))).toBeVisible();
	if (await panel(a).getByTestId('assistant-new').count()) await panel(a).getByTestId('assistant-new').click();
	await panel(a).getByTestId('assistant-suggestion').first().click();
	const job = await claim();
	expect(job.prompt.length).toBeGreaterThan(0);
	await expect(panel(a).getByTestId('assistant-working')).toBeVisible();
	await expect(panel(a).getByTestId('assistant-cancel')).toHaveText('Abbrechen');
	await shots(a, 'assistent-laden');

	// Enter sends, Shift+Enter breaks the line: the answer is the result of the job.
	const ref = (title: string) => {
		const line = job.prompt.split('\n').find((l) => l.includes(title)) ?? '';
		const id = /#[0-9a-f]{8}/.exec(line)?.[0];
		expect(id, `prompt names ${title}`).toBeTruthy();
		return id!;
	};
	expect((await result(job, { ok: true, text: `Zwei Karten sind offen:\n• Chat sichtbar machen (${ref('Chat sichtbar machen')})\n• Akzentfarbe je Nutzer (${ref('Akzentfarbe je Nutzer')})` })).ok()).toBeTruthy();
	const answer = panel(a).locator('[data-testid="assistant-message"][data-role="assistant"]');
	await expect(answer).toContainText('Zwei Karten sind offen', { timeout: 10_000 });
	// Single line breaks stay line breaks, also without Markdown list markers.
	expect(await answer.getByTestId('markdown').innerText()).toContain('offen:\n• Chat sichtbar machen');
	await expect(answer.getByTestId('assistant-source')).toHaveText(['# Chat sichtbar machen', '# Akzentfarbe je Nutzer']);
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
	// "Löschen" only asks, in the row itself (card 9D693C74, wording of app build 52). The server list shows what is really gone.
	const stored = async () => ((await api(a, 'get', '/v1/assistant/conversations')) as { id: string }[]).map((x) => x.id);
	const before = await rows.count();
	const row = rows.last();
	const id = (await row.getAttribute('data-id'))!;
	const title = (await row.getByTestId('assistant-conversation-open').locator('span').first().innerText()).trim();
	const ask = row.getByRole('group', { name: 'Gespräch löschen?' });
	await row.getByTestId('assistant-conversation-delete').click();
	await expect(ask).toContainText(`„${title}“ wird endgültig gelöscht.`);
	await expect(ask.getByRole('button', { name: 'Abbrechen' })).toBeFocused();
	await shots(a, 'assistent-gespraech-loeschen');
	await ask.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(ask).toHaveCount(0);
	await expect(row.getByTestId('assistant-conversation-delete')).toBeFocused();
	expect(await stored(), 'cancel deletes nothing').toContain(id);
	// Escape cancels too and leaves the column open.
	await row.getByTestId('assistant-conversation-delete').click();
	await a.keyboard.press('Escape');
	await expect(ask).toHaveCount(0);
	await expect(rows).toHaveCount(before);
	await row.getByTestId('assistant-conversation-delete').click();
	await ask.getByRole('button', { name: 'Gespräch löschen' }).click();
	await expect(rows).toHaveCount(before - 1);
	expect(await stored(), 'confirm deletes on the server').not.toContain(id);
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
	// Card 18ADA170 shares this header: both entries, "+" and the avatar fit with and without the project toolbar.
	for (const path of ['/', `/project/${projectID}`]) {
		await a.goto(path);
		await expect(a.getByTestId('app-header').getByTestId('phone-entry')).toBeVisible();
		for (const width of [390, 360, 320]) {
			await a.setViewportSize({ width, height: 844 });
			await expect(a.getByTestId('assistant-open-phone')).toHaveText('Assistent', { useInnerText: true });
			for (const entry of [a.getByTestId('assistant-open-phone'), a.getByTestId('app-header').getByTestId('phone-entry'), a.getByTestId('fab'), a.getByTestId('account-menu')]) {
				const box = (await entry.boundingBox())!;
				expect(box.x, `${path} ${width}`).toBeGreaterThanOrEqual(0);
				expect(box.x + box.width, `${path} ${width}`).toBeLessThanOrEqual(width);
				expect(box.height, `${path} ${width}`).toBeGreaterThanOrEqual(32);
				expect(box.y + box.height, `${path} ${width}`).toBeLessThanOrEqual(48);
			}
			expect(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} ${width}`).toBe(true);
			if (process.env.HEADER_SHOTS) await a.screenshot({ path: `${process.env.HEADER_SHOTS}/head-${path === '/' ? 'start' : 'project'}-${width}.png`, clip: { x: 0, y: 0, width, height: 110 } });
		}
	}
	// 200 % text at 320 px: the sticky header stays one line, so the page below keeps its room.
	await a.setViewportSize({ width: 320, height: 640 });
	await a.goto('/');
	await expect(a.getByTestId('app-header').getByTestId('phone-entry')).toBeVisible();
	await a.addStyleTag({ content: 'html { font-size: 200% !important; }' });
	await expect(a.getByTestId('assistant-open-phone')).toHaveText('Assistent', { useInnerText: true });
	expect((await a.getByTestId('app-header').boundingBox())!.height).toBeLessThanOrEqual(97);
	for (const id of ['assistant-open-phone', 'fab', 'account-menu']) {
		const box = (await a.getByTestId(id).boundingBox())!;
		expect(box.x, id).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width, id).toBeLessThanOrEqual(320);
	}
	expect(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	await a.reload();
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

	await shots(b, 'assistent-angefragt');

	// B5: the request stands in "Für dich › Braucht dich" with both answers.
	await a.goto('/for-you');
	const card = a.getByTestId('assistant-ask');
	await expect(card).toContainText('Mara Gast möchte den Assistenten nutzen');
	await pageShots(a, 'assistent-fuer-dich', card);
	await card.getByTestId('assistant-ask-approve').click();
	await expect(a.getByTestId('assistant-ask')).toHaveCount(0);

	await openPanel(b);
	await expect(panel(b).getByTestId('assistant-empty')).toBeVisible();
});

test('administration: every account can be taken out; a declined request is named', async () => {
	await a.goto('/settings/admin-accounts#admin-assistant');
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Lino' }).getByTestId('assistant-admin-remove')).toBeVisible();
	await a.getByTestId('assistant-admin-account').filter({ hasText: 'Mara Gast' }).getByTestId('assistant-admin-remove').click();
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Mara Gast' })).toHaveCount(0);
	await openPanel(b);
	await panel(b).getByTestId('assistant-ask-lino').click();
	await expect(panel(b).getByTestId('assistant-asked')).toBeVisible();
	await a.reload();
	await a.getByTestId('assistant-admin-decline').click();
	await openPanel(b);
	await expect(panel(b).getByTestId('assistant-declined')).toHaveText('Lino hat die Anfrage abgelehnt.');
});

test('one released runner answers Vaty, only with what Vaty may read (concept 10.6)', async () => {
	await a.goto('/settings/admin-accounts#admin-assistant');
	await a.getByTestId('assistant-admin-pick').selectOption({ label: 'Vaty' });
	await a.getByTestId('assistant-admin-add').click();
	await expect(a.getByTestId('assistant-admin-account').filter({ hasText: 'Vaty' })).toBeVisible();

	// Not released yet: Vaty is told what is missing.
	const garden = ((await api(c, 'post', '/v1/projects', { name: 'Garten' })) as { id: string }).id;
	const hedge = ((await api(c, 'post', '/v1/tasks', { projectID: garden, title: 'Hecke schneiden' })) as { id: string }).id;
	await c.goto('/projects');
	await c.getByTestId('assistant-toggle').click();
	await panel(c).getByTestId('assistant-suggestion').first().click();
	const waiting = panel(c).getByTestId('assistant-runner-offline');
	await expect(waiting).toContainText('sobald Lino seinen Runner für dich freigibt');
	await shots(c, 'assistent-vaty-ohne-freigabe');

	await heartbeat();
	await a.reload();
	await a.getByTestId('assistant-admin-share').check();
	// The confirmation stands next to the checkbox that caused it.
	await expect(a.getByTestId('assistant-admin-runner-info')).toContainText('antwortet jetzt auch für die anderen Konten');
	await pageShots(a, 'assistent-verwaltung', a.getByRole('heading', { name: 'Assistent', exact: true }), 'start');

	const job = await claim();
	expect(job.prompt).not.toContain('Akzentfarbe je Nutzer');
	const ref = `#${hedge.slice(0, 8).toLowerCase()}`;
	expect(job.prompt).toContain(ref);
	expect((await result(job, { ok: true, text: `Bei dir ist eine Karte offen: Hecke schneiden (${ref}).` })).ok()).toBeTruthy();
	await expect(panel(c)).toContainText('Bei dir ist eine Karte offen', { timeout: 10_000 });
	await expect(panel(c).getByTestId('assistant-source')).toHaveText(['# Hecke schneiden']);
	await expect(panel(c)).toContainText('Läuft über den Runner · ohne Begrenzung');
	await shots(c, 'assistent-vaty-antwort');
	await vatyPhoneShots(c);
});

test('beside an open card the assistant stays usable and refers to the card (concept 10.4)', async () => {
	await heartbeat();
	await a.goto(`/project/${projectID}`);
	await a.getByText('Chat sichtbar machen').first().click();
	await expect(a.getByTestId('card-dialog')).toBeVisible();
	await a.getByTestId('card-assistant').click();
	await expect(panel(a)).toBeVisible();
	if (await panel(a).getByTestId('assistant-new').count()) await panel(a).getByTestId('assistant-new').click();
	await expect(panel(a).getByTestId('assistant-context-chip')).toContainText('Karte Chat sichtbar machen');
	// Card window and column side by side, both usable.
	const card = (await a.getByTestId('card-dialog').boundingBox())!;
	expect(card.x + card.width).toBeLessThanOrEqual((await panel(a).boundingBox())!.x + 1);
	await input(a).click();
	await ask(a, 'Fasse diese Karte zusammen');
	const job = await claim();
	expect((await result(job, { ok: true, text: 'Die Karte „Chat sichtbar machen“ ist offen und hat noch keine Beschreibung.' })).ok()).toBeTruthy();
	await expect(panel(a)).toContainText('noch keine Beschreibung', { timeout: 10_000 });
	await shots(a, 'assistent-karte');
	await input(a).press('Escape');
	await expect(panel(a)).toHaveCount(0);
	await expect(a.getByTestId('card-dialog')).toBeVisible();
});

test('an open question of an agent stands in its own box and leads to the card', async () => {
	const card = ((await api(a, 'post', '/v1/tasks', { projectID, title: 'Einladungen verschicken' })) as { id: string }).id;
	const { token } = await connect(a, 'Claude (Agent)', [projectID]);
	await mcp(runner, token, 'ask_question', { taskID: card, prompt: 'Soll ich die Einladungen per Post oder per Mail schicken?', options: ['Per Post', 'Per Mail'] });
	await a.goto(`/project/${projectID}`);
	await openPanel(a);
	const box = panel(a).getByText('Soll ich die Einladungen per Post oder per Mail schicken?');
	await expect(box).toBeVisible();
	await expect(panel(a)).toContainText('An der Karte beantworten');
	await shots(a, 'assistent-rueckfrage');
});

test('the paired runner is away: "Runner nicht erreichbar", the line under the field agrees, the question can be withdrawn', async () => {
	// The server calls a runner away 90 s after its last sign of life.
	test.setTimeout(180_000);
	// Server-time contract: the real runner lease expires after 90 s; the browser clock cannot advance it.
	await a.waitForTimeout(92_000);
	await openPanel(a);
	await panel(a).getByTestId('assistant-new').click();
	await ask(a, 'Was ist diese Woche passiert?');
	const box = panel(a).getByTestId('assistant-runner-offline');
	await expect(box).toContainText('Runner nicht erreichbar.');
	await expect(box).toContainText('Deine Frage ist gespeichert. Sie wird beantwortet, sobald der Runner wieder da ist.');
	await expect(panel(a)).toContainText('Runner nicht erreichbar · Fragen warten, bis er wieder da ist');
	await expect(panel(a)).not.toContainText('ohne Begrenzung');
	await expect(input(a)).toHaveAttribute('placeholder', 'Weitere Frage … sie wartet mit');
	await shots(a, 'assistent-runner-aus');
	await box.getByTestId('assistant-to-chat').click();
	await expect(a).toHaveURL(new RegExp(`/project/${projectID}/chat`));
	await openPanel(a);
	await panel(a).getByTestId('assistant-withdraw').click();
	await expect(panel(a).getByTestId('assistant-runner-offline')).toHaveCount(0);
});

// ---- chat 10c: comment on a card and order to the brain (concept 10.4, 10.5; ADR 0052) -----------------------------------------
const block = (kind: 'kommentar' | 'auftrag', taskID: string, text: string) => `<aktion art="${kind}" karte="#${taskID.slice(0, 8).toLowerCase()}">${text}</aktion>`;
const cardComments = async (taskID: string) => (await api(a, 'get', `/v1/tasks/${taskID}/comments`)) as { body: string; authorKind: string; authorName?: string }[];
/** The person asks, the (simulated) runner answers `reply`; returns the proposal card of that answer. */
async function propose(p: Page, question: string, reply: string) {
	await heartbeat();
	const cards = panel(p).getByTestId('assistant-action');
	const before = await cards.count();
	await ask(p, question);
	const job = await claim();
	expect((await result(job, { ok: true, text: reply })).ok()).toBeTruthy();
	await expect(cards).toHaveCount(before + 1);
	return cards.nth(before);
}
async function freshPanel(p: Page) {
	await openPanel(p);
	const fresh = panel(p).getByTestId('assistant-new');
	await expect(fresh.or(panel(p).getByTestId('assistant-empty'))).toBeVisible(); // the last conversation loads first
	if (await fresh.count()) await fresh.click();
	await expect(panel(p).getByTestId('assistant-empty')).toBeVisible();
}

test('10c: a comment is shown in the exact words and goes to the card with one tap', async () => {
	await freshPanel(a);
	const card = await propose(a, 'Schreib an die Karte „Akzentfarbe je Nutzer“, dass ich die Farben am Montag prüfe.', block('kommentar', colorID, 'Ich prüfe die Farben am Montag.'));
	await expect(card.getByTestId('assistant-action-title')).toHaveText('Kommentar · noch nicht gesendet');
	await expect(card.getByTestId('assistant-action-text')).toHaveText('„Ich prüfe die Farben am Montag.“');
	await expect(card.getByTestId('assistant-action-target')).toContainText('Akzentfarbe je Nutzer');
	await expect(card.getByTestId('assistant-action-target')).toContainText('Projekt Todolino');
	await expect(card.getByTestId('assistant-action-where')).toHaveText('Sichtbar für alle Beteiligten · in deinem Namen');
	await expect(panel(a)).not.toContainText('<aktion');
	expect(await cardComments(colorID)).toEqual([]);
	await shots(a, 'kommentar-vorschlag', SHOTS_10C);

	await card.getByRole('button', { name: 'Kommentar senden' }).click();
	await expect(card.getByTestId('assistant-action-title')).toHaveText('✓ Kommentar gesendet');
	const written = await cardComments(colorID);
	expect(written.map((c) => [c.body, c.authorKind, c.authorName])).toEqual([['Ich prüfe die Farben am Montag.', 'person', 'Lino']]);
	await shots(a, 'kommentar-gesendet', SHOTS_10C);

	await card.getByRole('button', { name: 'Karte öffnen' }).click();
	await expect(a.getByTestId('card-dialog')).toContainText('Ich prüfe die Farben am Montag.');
});

test('10c: an order to the brain goes out with one tap, the brain connection reads it, and it can be taken back', async () => {
	const brain = await connect(a, 'Brain', [projectID], 'projects:read tasks:read comments:write channels:read');
	await freshPanel(a);
	// The assistant picked the wrong card: the person sees it on top of the proposal and corrects it before sending.
	const ORDER = 'Mockups für den Chat am Handy ergänzen';
	const card = await propose(a, `Gib dem Brain den Auftrag: ${ORDER}.`, block('auftrag', colorID, ORDER));
	await expect(card.getByTestId('assistant-action-title')).toHaveText('Auftrag ans Brain · noch nicht gesendet');
	await expect(card.getByTestId('assistant-action-target')).toContainText('Akzentfarbe je Nutzer');
	await card.getByRole('button', { name: 'Andere Karte' }).click();
	await card.getByRole('searchbox', { name: 'Karte suchen' }).fill('chat');
	await expect(card.getByTestId('assistant-action-card')).toHaveText(['Chat sichtbar machen']);
	await expect(card.getByTestId('assistant-action-send')).toHaveCount(0);
	await shots(a, 'auftrag-andere-karte', SHOTS_10C);
	await card.getByTestId('assistant-action-card').click();
	await expect(card.getByTestId('assistant-action-picker')).toHaveCount(0);
	await expect(card.getByTestId('assistant-action-target')).toContainText('Chat sichtbar machen');
	await expect(card.getByTestId('assistant-action-where')).toHaveText('In deinem Namen');
	await shots(a, 'auftrag-vorschlag', SHOTS_10C);

	await card.getByRole('button', { name: 'An das Brain senden' }).click();
	await expect(card.getByTestId('assistant-action-title')).toHaveText('✓ Auftrag ans Brain gesendet');
	await expect(card.getByTestId('assistant-action-where')).toContainText('Das Brain meldet sich im Gespräch an der Karte.');
	await shots(a, 'auftrag-gesendet', SHOTS_10C);

	// The brain's side, with the tools its watcher uses: a person's new comment in the activity feed, then its text.
	const feed = (await mcp(a.request, brain.token, 'list_activity', { projectID })) as { items: { kind: string; actorType: string; taskID?: string }[] };
	expect(feed.items.some((i) => i.kind === 'comment.created' && i.actorType === 'Person' && i.taskID?.toUpperCase() === mockupsID.toUpperCase())).toBeTruthy();
	const read = JSON.stringify(await mcp(a.request, brain.token, 'list_comments', { taskID: mockupsID, authorKind: 'person' }));
	expect(read).toContain(`Auftrag ans Brain: ${ORDER}`);
	const channel = JSON.stringify(await mcp(a.request, brain.token, 'list_channel_messages', {}));
	expect(channel).toContain('Auftrag von Lino');

	await card.getByRole('button', { name: 'Zurückziehen' }).click();
	await expect(card.getByTestId('assistant-action-title')).toHaveText('Zurückgezogen');
	expect((await cardComments(mockupsID)).at(-1)?.body).toBe(`Auftrag ans Brain zurückgezogen: ${ORDER}`);
	await shots(a, 'auftrag-zurueckgezogen', SHOTS_10C);
});

test('10c: the wording can be changed, a lost send keeps it, and a discarded proposal sends nothing', async () => {
	await freshPanel(a);
	const before = (await cardComments(colorID)).length;
	const card = await propose(a, 'Schreib an die Karte, dass ich Dienstag Zeit habe.', block('kommentar', colorID, 'Ich habe Dienstag Zeit.'));
	await card.getByRole('button', { name: 'Ändern' }).click();
	await card.getByTestId('assistant-action-field').fill('Ich habe Dienstag ab 14 Uhr Zeit.');
	await expect(card.getByRole('button', { name: 'Abbrechen' })).toBeVisible();
	await expect(card.getByRole('button', { name: 'Verwerfen' })).toHaveCount(0);
	await shots(a, 'kommentar-aendern', SHOTS_10C);
	await a.route('**/action/send', (route) => route.abort());
	await card.getByRole('button', { name: 'Kommentar senden' }).click();
	await expect(card.getByTestId('assistant-action-failed')).toContainText('Nicht gesendet: Der Server hat nicht geantwortet.');
	await expect(card.getByTestId('assistant-action-field')).toHaveValue('Ich habe Dienstag ab 14 Uhr Zeit.');
	await shots(a, 'kommentar-fehler', SHOTS_10C);
	await a.unroute('**/action/send');
	await card.getByRole('button', { name: 'Kommentar senden' }).click();
	await expect(card.getByTestId('assistant-action-title')).toHaveText('✓ Kommentar gesendet');
	expect((await cardComments(colorID)).at(-1)?.body).toBe('Ich habe Dienstag ab 14 Uhr Zeit.');

	const second = await propose(a, 'Und noch: schreib „bis bald“.', block('kommentar', colorID, 'Bis bald.'));
	await second.getByRole('button', { name: 'Verwerfen' }).click();
	await expect(second.getByTestId('assistant-action-title')).toHaveText('Verworfen');
	await expect(second.getByRole('button')).toHaveCount(0);
	expect((await cardComments(colorID)).length).toBe(before + 1);
	await shots(a, 'kommentar-verworfen', SHOTS_10C);
});

test('10c: Vaty without write right gets no send button; with it the order starts right away and reaches Lino\'s brain', async () => {
	const listed = (await api(a, 'get', '/v1/admin/assistant-access')) as { accounts: { userID: string; name: string }[] };
	const vatyID = listed.accounts.find((x) => x.name === 'Vaty')!.userID;
	await api(a, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: vatyID, role: 'read' });
	await freshPanel(c);
	const denied = await propose(c, 'Gib dem Brain den Auftrag, die Farben zu prüfen.', block('auftrag', colorID, 'Farben prüfen'));
	await expect(denied.getByTestId('assistant-action-title')).toHaveText('Auftrag ans Brain · du darfst dort nicht schreiben');
	await expect(denied).not.toContainText('noch nicht gesendet');
	await expect(denied.getByTestId('assistant-action-send')).toHaveCount(0);
	await shots(c, 'auftrag-ohne-recht', SHOTS_10C);
	await denied.getByRole('button', { name: 'Rolle ‚Kommentieren‘ anfragen' }).click();
	await expect(denied.getByTestId('assistant-action-role-asked')).toContainText('Angefragt: Rolle ‚Kommentieren‘');
	await expect(denied.getByTestId('assistant-action-role')).toHaveCount(0);
	await shots(c, 'auftrag-rolle-angefragt', SHOTS_10C);

	await api(a, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: vatyID, role: 'comment' });
	await freshPanel(c);
	const card = await propose(c, 'Gib dem Brain den Auftrag, die Farben fürs Handy zu prüfen.', block('auftrag', colorID, 'Farben fürs Handy prüfen'));
	await card.getByRole('button', { name: 'An das Brain senden' }).click();
	await expect(card.getByTestId('assistant-action-title')).toHaveText('✓ Auftrag ans Brain gesendet');
	const last = (await cardComments(colorID)).at(-1);
	expect([last?.body, last?.authorKind, last?.authorName]).toEqual(['Auftrag ans Brain: Farben fürs Handy prüfen', 'person', 'Vaty']);
	const channel = (await api(a, 'get', '/v1/channels/brain/messages')) as { items: { text?: string }[] };
	expect(channel.items[0].text).toContain('Per Assistent · Auftrag von Vaty');
});

/** WCAG contrast of a text against the chat bubble it stands in. */
function contrastInBubble(text: Locator): Promise<number> {
	return text.evaluate((el) => {
		const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const luminance = (color: string) => {
			canvas.fillStyle = color;
			canvas.fillRect(0, 0, 1, 1);
			const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
		};
		const bubble = el.closest('[data-testid="assistant-message"]')!;
		const [light, dark] = [luminance(getComputedStyle(el).color), luminance(getComputedStyle(bubble).backgroundColor)].sort((x, y) => y - x);
		return (light! + 0.05) / (dark! + 0.05);
	});
}

test('the answer is shown as Markdown with each card named once, and nothing in it can run (E3B9995F)', async () => {
	const pair = (await api(a, 'post', '/v1/agents/devices', { label: 'Mac im Büro' })) as { code: string };
	const paired = await runner.post('/v1/runner/pair', { data: { code: pair.code }, headers: { 'Content-Type': 'application/json' } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	runnerToken = ((await paired.json()) as { token: string }).token;
	await heartbeat();
	await api(a, 'post', `/v1/tasks/${mockupsID}/progress-notes`, { note: 'Entwurf für Handy und Rechner liegt an der Karte.' });

	const question = 'Was ist diese Woche passiert?';
	await openPanel(a);
	await expect(panel(a).getByTestId('assistant-new').or(panel(a).getByTestId('assistant-empty'))).toBeVisible();
	if (await panel(a).getByTestId('assistant-new').count()) await panel(a).getByTestId('assistant-new').click();
	await ask(a, question);
	let job = await claim();
	// Questions left over from earlier steps are answered first.
	while (!job.prompt.includes(`<frage>\n${question}`)) {
		await result(job, { ok: true, text: 'Erledigt.' });
		job = await claim();
	}
	// The history of the week reaches the runner with its date.
	expect(job.prompt).toContain('Aktivität der letzten 7 Tage');
	expect(job.prompt).toContain('Fortschritt: Entwurf für Handy und Rechner liegt an der Karte.');

	const short = (id: string) => `#${id.slice(0, 8).toLowerCase()}`;
	const text = [
		'## Diese Woche',
		'',
		'Zwei Karten haben sich *wirklich* bewegt, eine wartet auf **deine Prüfung**.',
		'',
		`- ${short(mockupsID)}: Entwurf liegt an, nächster Schritt: ansehen`,
		`- ${short(colorID)}: Akzentfarbe je Nutzer ist **in Arbeit**, \`sichtbar()\` fehlt noch`,
		'',
		'### Nächste Schritte',
		'',
		'1. Entwurf ansehen',
		'2. Farbe freigeben',
		'',
		'| Tag | Karte | Stand |',
		'|---|---|---|',
		'| Mi 09.12. | Chat sichtbar machen | Entwurf fertig |',
		'| Do 10.12. | Akzentfarbe je Nutzer | in Arbeit |',
		'',
		'```swift',
		'let akzent = einstellungen.farbe ?? .blau',
		'```',
		'',
		'Mehr dazu in der [Anleitung](https://example.org/anleitung).'
	].join('\n');
	expect((await result(job, { ok: true, text })).ok()).toBeTruthy();

	const answer = panel(a).locator('[data-testid="assistant-message"][data-role="assistant"]').last();
	await expect(answer.locator('[data-md="heading"]')).toHaveText(['Diese Woche', 'Nächste Schritte']);
	await expect(answer.locator('em')).toHaveText('wirklich');
	await expect(answer.locator('strong')).toHaveText(['deine Prüfung', 'in Arbeit']);
	await expect(answer.locator('ul > li')).toHaveText([
		'„Chat sichtbar machen“: Entwurf liegt an, nächster Schritt: ansehen',
		'Akzentfarbe je Nutzer ist in Arbeit, sichtbar() fehlt noch'
	]);
	await expect(answer.locator('ol > li')).toHaveText(['Entwurf ansehen', 'Farbe freigeben']);
	await expect(answer.locator('table th')).toHaveText(['Tag', 'Karte', 'Stand']);
	await expect(answer.locator('table tbody tr')).toHaveCount(2);
	await expect(answer.locator('li code')).toHaveText('sichtbar()');
	await expect(answer.locator('pre')).toHaveText('let akzent = einstellungen.farbe ?? .blau');
	const link = answer.getByRole('link', { name: 'Anleitung' });
	await expect(link).toHaveAttribute('href', 'https://example.org/anleitung');
	await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
	await expect(link).toHaveAttribute('target', '_blank');
	await expect(answer).not.toContainText('**');

	// Pictures: computer and phone, light and dark, scrolled to the end of the answer.
	for (const size of SIZES) {
		await a.setViewportSize({ width: size.w, height: size.h });
		for (const scheme of ['light', 'dark'] as const) {
			await a.emulateMedia({ colorScheme: scheme });
			await answer.evaluate((el) => el.scrollIntoView({ block: 'end' }));
			await settleVisuals(a);
			await noSideways(a, `markdown ${size.n} ${scheme}`);
			expect(await contrastInBubble(link), `link contrast ${scheme}`).toBeGreaterThanOrEqual(4.5);
			await a.screenshot({ path: `${SHOTS_MD}/antwort-${size.n}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await a.setViewportSize({ width: 1280, height: 853 });
	await a.emulateMedia({ colorScheme: 'light' });

	// HTML and script addresses in an answer stay text.
	await ask(a, 'Und als Rohtext?');
	const hostile = '<img src=x onerror="window.pwned=1"> [nicht klicken](javascript:window.pwned=2) | <script>window.pwned=3</script>';
	expect((await result(await claim(), { ok: true, text: hostile })).ok()).toBeTruthy();
	await expect(answer).toContainText(hostile);
	await expect(answer.locator('a, img, script')).toHaveCount(0);
	expect(await a.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
});
