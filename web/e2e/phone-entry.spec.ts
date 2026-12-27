import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 18ADA170 (Lino 6.12., "Erstmal ist die Funktion komplett versteckt, auch in der PWA"): a visible entry "Mit dem Brain
// sprechen" in the sidebar (desktop), the header (phone) and on every open question; people without the right, with the monthly
// limit reached or with the Mac offline see why instead of nothing (concept 046BF783, variant A). The conversation screen itself
// is card 484EFAA9; here only that it opens (and for which question). Real backend; OpenAI Realtime is the stand-in
// scripts/realtime-mock.py (OPENAI_API_KEY=e2e-test-key, see phone-call.spec.ts). Chromium only (passkey, fake microphone).
// Pictures (light and dark, 390 and 1280) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } });
const json = { headers: { 'Content-Type': 'application/json' } };
const WORDING = 'Mit dem Brain sprechen';
let admin: Page;
let guest: Page;
let guestID = '';
let projectID = '';
let taskID = '';
let questionID = '';
let secondQuestionID = '';

const entry = (p: Page) => p.getByTestId('phone-entry').filter({ visible: true });
const note = (p: Page) => p.getByTestId('phone-entry-note').filter({ visible: true });
const explain = (p: Page) => p.getByTestId('phone-entry-explain');
/** Card 08E93117: the brain's call is refused whenever this person could not start the conversation; otherwise it is accepted. */
async function expectCall(p: Page, possible: boolean) {
	const r = await p.request.post('/v1/calls', { ...json, data: { reason: 'Frage' } });
	const body = await r.json();
	// Accepted calls have no VoIP device here (status missed). At night the server answers quiet_hours before anything else.
	if (body.reason === 'quiet_hours') return;
	expect({ status: r.status(), reason: possible ? undefined : body.reason }).toEqual(possible ? { status: 201, reason: undefined } : { status: 409, reason: 'voice_unavailable' });
}
const noOverflow = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function api<T>(p: Page, method: 'post' | 'get' | 'put', url: string, data?: unknown): Promise<T> {
	const r = await p.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}

// A picture is only taken where its subject is on screen, and no two pictures may be the same file (acceptance R1).
const taken = new Map<string, string>();
async function shot(p: Page, name: string, subject: Locator, widths: (1280 | 390)[] = [1280, 390]) {
	if (!SHOTS) return;
	const size = p.viewportSize()!;
	for (const scheme of ['light', 'dark'] as const) {
		for (const w of widths) {
			await p.setViewportSize({ width: w, height: w === 390 ? 844 : 860 });
			await p.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(p);
			await noOverflow(p);
			const file = `${name}-${scheme}-${w}.png`;
			await expect(subject, file).toBeInViewport();
			const hash = createHash('md5').update(await p.screenshot({ path: join(SHOTS, file), animations: 'disabled' })).digest('hex');
			expect(taken.get(hash), `${file} is byte-equal to an earlier picture`).toBeUndefined();
			taken.set(hash, file);
		}
	}
	await p.emulateMedia({ colorScheme: 'light' });
	await p.setViewportSize(size);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey and fake microphone need Chromium');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	admin = await signedInPage(browser, 'Lino Einstieg');
	await admin.context().grantPermissions(['microphone']);
	projectID = (await api<{ id: string }>(admin, 'post', '/v1/projects', { name: 'Website' })).id;
	taskID = (await api<{ id: string }>(admin, 'post', '/v1/tasks', { projectID, title: 'Startseite' })).id;
	questionID = (await api<{ id: string }>(admin, 'post', `/v1/tasks/${taskID}/questions`, { prompt: 'Welche Farbe bekommt der Kopf?', options: ['Blau', 'Grün'] })).id;
	const other = (await api<{ id: string }>(admin, 'post', '/v1/tasks', { projectID, title: 'Impressum' })).id;
	secondQuestionID = (await api<{ id: string }>(admin, 'post', `/v1/tasks/${other}/questions`, { prompt: 'Wer steht im Impressum?' })).id;
	// A second person without the right "Sprache nutzen", invited into the project.
	const invite = await api<{ token: string }>(admin, 'post', '/v1/invitations', {});
	guest = await signedInPage(browser, 'Vaty Einstieg', invite.token);
	guestID = (await api<{ id: string }>(guest, 'get', '/v1/me')).id;
});
test.afterAll(async () => {
	await admin?.context().close();
	await guest?.context().close();
});

test('desktop: the sidebar has a fixed button "Mit dem Brain sprechen" and says that the Mac is offline', async () => {
	await admin.setViewportSize({ width: 1280, height: 860 });
	await admin.goto('/');
	const nav = admin.getByRole('navigation', { name: 'Seitenleiste' });
	const button = nav.getByTestId('phone-entry');
	await expect(button).toBeVisible();
	await expect(button).toHaveAccessibleName(new RegExp(WORDING));
	await expect(button).toBeEnabled();
	// No Mac runner reports the capability "sprache" in this stack: said next to the button, not hidden.
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Mac offline');
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Das Brain liest deine Antworten, sobald der Mac wieder online ist');
	await shot(admin, 'entry-sidebar-macoffline', button, [1280]);
});

test('phone: the bottom bar has the entry on every screen, labelled and finger-sized', async () => {
	await admin.setViewportSize({ width: 390, height: 844 });
	for (const path of ['/', '/projects', '/brain']) {
		await admin.goto(path);
		const button = admin.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry');
		await expect(button, path).toBeVisible();
		await expect(button).toHaveAccessibleName(new RegExp(WORDING));
		const box = (await button.boundingBox())!;
		expect(box.height).toBeGreaterThanOrEqual(40);
		await noOverflow(admin);
	}
	await shot(admin, 'entry-header-phone', admin.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry'), [390]);
});

test('the entry asks for consent once, then opens the conversation', async () => {
	await admin.setViewportSize({ width: 1280, height: 860 });
	await admin.goto('/');
	await admin.getByRole('navigation', { name: 'Seitenleiste' }).getByTestId('phone-entry').click();
	const consent = admin.getByTestId('phone-consent');
	await expect(consent).toContainText('Dein Server schickt dafür den Ton, die Fragetexte und die erfragten Kartenstände an OpenAI');
	await consent.getByRole('button', { name: 'Einverstanden' }).click();
	await expect(admin.getByTestId('phone-call')).toBeVisible();
	await admin.getByRole('button', { name: 'Gespräch beenden' }).click();
	await admin.getByRole('button', { name: 'Fertig' }).click();
	await expect(admin.getByTestId('phone-call')).toHaveCount(0);
});

test('a card with an open question has "Mit dem Brain sprechen" for exactly this question', async () => {
	await admin.setViewportSize({ width: 390, height: 844 });
	await admin.goto(`/project/${projectID}?card=task:${taskID}`);
	const dialog = admin.getByTestId('card-dialog');
	const talk = dialog.getByTestId('question').getByTestId('question-talk');
	await expect(talk).toBeVisible();
	await expect(talk).toHaveText(/Mit dem Brain sprechen/);
	await shot(admin, 'entry-question-card', talk);
	const started = admin.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/v1/voice/conversations'));
	await talk.click();
	const response = await started;
	expect(response.request().postDataJSON().focus).toEqual({ kind: 'question', id: questionID });
	await expect(admin.getByTestId('phone-call')).toBeVisible();
	// The server fixed an agenda of exactly this question, although a second one is open.
	const conversation = (await response.json()) as { id: string; agenda: { total: number } };
	expect(conversation.agenda.total).toBe(1);
	const items = await api<{ items: { id: string }[] }>(admin, 'get', `/v1/voice/conversations/${conversation.id}/agenda`);
	expect(items.items.map((i) => i.id)).toEqual([questionID]);
	expect(items.items.map((i) => i.id)).not.toContain(secondQuestionID);
	await admin.getByRole('button', { name: 'Gespräch beenden' }).click();
	await admin.getByRole('button', { name: 'Fertig' }).click();
});

test('without the right: the sidebar says why once, open questions offer no button', async () => {
	await guest.setViewportSize({ width: 1280, height: 860 });
	await guest.goto('/');
	const nav = guest.getByRole('navigation', { name: 'Seitenleiste' });
	await expect(nav.getByTestId('phone-entry')).toBeVisible();
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Dir fehlt die Freigabe für Gespräche.');
	await expect(nav.getByTestId('phone-entry')).toContainText('Kein Anruf');
	await nav.getByTestId('phone-entry').click();
	await expect(explain(guest)).toBeVisible();
	await expect(explain(guest)).toContainText('Gespräche sind für dich nicht freigeschaltet');
	await expect(explain(guest)).toContainText('Lino Einstieg kann Gespräche für dich freischalten');
	await expect(explain(guest)).toContainText('Schreiben kannst du dem Brain jederzeit');
	await expect(guest.getByTestId('phone-call')).toHaveCount(0);
	await shot(guest, 'entry-not-allowed', explain(guest));
	await explain(guest).getByTestId('phone-entry-close').click();
	await expect(explain(guest)).toHaveCount(0);
	// Card 5D150E0E: an open question offers no second button that cannot start a conversation; the one warning line stays in the sidebar.
	const ownProject = (await api<{ id: string }>(guest, 'post', '/v1/projects', { name: 'Eigenes' })).id;
	const ownTask = (await api<{ id: string }>(guest, 'post', '/v1/tasks', { projectID: ownProject, title: 'Eigene Karte' })).id;
	await api(guest, 'post', `/v1/tasks/${ownTask}/questions`, { prompt: 'Soll das rot sein?' });
	const loaded = () => guest.waitForResponse((r) => r.url().endsWith('/v1/me/voice-conversation'));
	for (const width of [1280, 390] as const) {
		await guest.setViewportSize({ width, height: width === 390 ? 844 : 860 });
		const settings = loaded();
		await guest.goto('/for-you');
		await settings;
		const question = guest.getByText('Soll das rot sein?').filter({ visible: true }).first();
		await expect(question).toBeVisible();
		await expect(guest.getByTestId('question-talk')).toHaveCount(0);
		await expect(note(guest)).toHaveCount(width === 1280 ? 1 : 0);
		await shot(guest, `foryou-not-allowed-${width === 1280 ? 'desktop' : 'phone'}`, question, [width]);
	}
	await guest.setViewportSize({ width: 1280, height: 860 });
	const settings = loaded();
	await guest.goto(`/project/${ownProject}?card=task:${ownTask}`);
	await settings;
	await expect(guest.getByTestId('card-dialog').getByTestId('question')).toBeVisible();
	await expect(guest.getByTestId('card-dialog').getByTestId('question-talk')).toHaveCount(0);
	await expectCall(guest, false);
});

test('monthly limit reached: text only, said at the entry', async () => {
	await api(admin, 'put', '/v1/voice/grants', { principalType: 'person', principalID: guestID, monthlyLimitCents: 0 });
	await guest.setViewportSize({ width: 1280, height: 860 });
	await guest.goto('/');
	const nav = guest.getByRole('navigation', { name: 'Seitenleiste' });
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Monatslimit erreicht');
	await expect(nav.getByTestId('phone-entry')).toContainText('Anruflimit');
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Weiter mit Text');
	await nav.getByTestId('phone-entry').click();
	await expect(explain(guest)).toContainText('Bis dahin kannst du schreiben');
	await expect(explain(guest)).toContainText('steht auf 0 €');
	await expect(explain(guest)).not.toContainText('0 € von 0 €');
	await shot(guest, 'entry-limit-reached', explain(guest));
	await explain(guest).getByRole('button', { name: 'Nachricht schreiben' }).click();
	await expect(guest).toHaveURL(/\/brain$/);
	await expect(guest.getByTestId('brain-view')).toBeVisible();
	await expectCall(guest, false);
});

// The test stack always has an OpenAI key, so only this one status field is replaced; everything else is the real answer.
test('server without OpenAI: the entry stays, and names this one cause', async () => {
	const status = '**/v1/me/voice-conversation';
	// Read once up front: a handler that still fetches while the test removes it fails with "Route is already handled".
	const real = await api<Record<string, unknown>>(guest, 'get', '/v1/me/voice-conversation');
	await guest.route(status, (route) => route.fulfill({ json: { ...real, allowed: true, routeConfigured: false } }));
	await guest.setViewportSize({ width: 1280, height: 860 });
	await guest.goto('/');
	const nav = guest.getByRole('navigation', { name: 'Seitenleiste' });
	await expect(nav.getByTestId('phone-entry-note')).toContainText('Der Server hat keinen Zugang zu OpenAI.');
	await expect(nav.getByTestId('phone-entry')).toContainText('Kein Anruf');
	await nav.getByTestId('phone-entry').click();
	await expect(explain(guest)).toContainText('Auf dem Server fehlt der Zugang zu OpenAI.');
	await expect(explain(guest)).not.toContainText('Monatslimit');
	await shot(guest, 'entry-no-route', explain(guest));
	await guest.unroute(status);
});

test('phone: the bar marks "Mac offline" at the symbol (text for screen readers); "Für dich" has the button on a free-text question', async () => {
	await admin.setViewportSize({ width: 390, height: 844 });
	await admin.goto('/');
	await expect(admin.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry-mac')).toHaveText('Mac offline');
	await expect(admin.getByTestId('brain-call')).toHaveCount(0);
	// The question without options in "Für dich" (second question) has its own button for exactly this question; newest first, so it is on top.
	await admin.goto('/for-you');
	await expect(admin.getByTestId('question-talk').first()).toBeVisible();
	const started = admin.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/v1/voice/conversations'));
	await admin.getByTestId('question-talk').first().scrollIntoViewIfNeeded();
	// At 1280 this page is the picture entry-sidebar-macoffline already.
	await shot(admin, 'entry-foryou-freetext', admin.getByTestId('question-talk').first(), [390]);
	await admin.getByTestId('question-talk').first().click();
	const response = await started;
	expect(response.request().postDataJSON().focus).toEqual({ kind: 'question', id: secondQuestionID });
	await expect(admin.getByTestId('phone-call')).toBeVisible();
	await admin.getByRole('button', { name: 'Gespräch beenden' }).click();
	await admin.getByRole('button', { name: 'Fertig' }).click();
});

test('allowed again with room left: the entry is plain, only the Mac note remains', async () => {
	await api(admin, 'put', '/v1/voice/grants', { principalType: 'person', principalID: guestID, monthlyLimitCents: 500 });
	await guest.setViewportSize({ width: 390, height: 844 });
	await guest.goto('/');
	const button = guest.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry');
	await expect(button).toBeVisible();
	await button.click();
	await guest.getByTestId('phone-consent').getByRole('button', { name: 'Einverstanden' }).click();
	await expect(guest.getByTestId('phone-call')).toBeVisible();
	await expect(explain(guest)).toHaveCount(0);
	await expectCall(guest, true);
});

// Card 77FD6EFF (server only, the PWA sends no callID; the apps do after "Annehmen"): API and socket against the real server.
test('a conversation that follows a call tells the voice why the brain called', async () => {
	const rang = await admin.request.post('/v1/calls', { ...json, data: { reason: 'Freigabe für das Impressum fehlt' } });
	// The night's rest (22 to 7 Berlin) is fixed in the server: no call to bind then (covered by VoiceCallBindingTests).
	test.skip(rang.status() === 409 && (await rang.text()).includes('quiet_hours'), 'quiet hours: no call can be made');
	expect(rang.status(), await rang.text()).toBe(201);
	const { id: callID } = (await rang.json()) as { id: string };

	const foreign = await guest.request.post('/v1/voice/conversations', { ...json, data: { callID } });
	expect([403, 404]).toContain(foreign.status());
	expect((await admin.request.post('/v1/voice/conversations', { ...json, data: { callID: 'nope' } })).status()).toBe(404);

	const started = await api<{ streamPath: string }>(admin, 'post', '/v1/voice/conversations', { callID });
	await admin.evaluate((path) => {
		(window as unknown as { boundCall: WebSocket }).boundCall = new WebSocket(`${location.origin.replace('http', 'ws')}${path}`);
	}, started.streamPath);
	const control = process.env.E2E_REALTIME_CONTROL ?? 'http://127.0.0.1:18092';
	await expect
		.poll(async () => {
			const updates = (await (await admin.request.get(`${control}/received?type=session.update`)).json()) as { session: { instructions: string } }[];
			return updates.at(-1)?.session.instructions ?? '';
		})
		.toContain('„Freigabe für das Impressum fehlt“');
	await admin.evaluate(() => (window as unknown as { boundCall: WebSocket }).boundCall.close());
});
