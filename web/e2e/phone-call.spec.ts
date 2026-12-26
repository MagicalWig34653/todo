import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page, type WebSocketRoute } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card C40D42B2 (Telefon T2-U, part PWA): conversation screen "Fragen klären per Gespräch" with the route capsule of variant A
// (concept 046BF783 3.2 to 3.7, first stage as cut on PR #35: only the route OpenAI from the server).
// Real backend and real PWA; OpenAI Realtime is the stand-in scripts/realtime-mock.py, which the spec scripts event by event
// over its control port. The backend must run with OPENAI_API_KEY=e2e-test-key and TODO_OPENAI_BASE_URL=http://127.0.0.1:18091
// (scripts/web-check.sh phone-call and scripts/e2e-ci.sh do that). Fresh database. Chromium only (passkey, fake microphone).
// Pictures (light and dark, 390 and 1280) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
const MOCK = process.env.E2E_REALTIME_CONTROL ?? 'http://127.0.0.1:18092';
test.describe.configure({ mode: 'serial' });
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';
const questions: string[] = [];
const tasks: string[] = [];
let streams: WebSocketRoute[] = [];
let holdReconnect = 0;

async function call<T>(method: 'post' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
/** Realtime events from the provider side to the server. */
async function provider(...events: Record<string, unknown>[]) {
	const r = await page.request.post(`${MOCK}/send`, { ...json, data: events });
	expect(r.status(), await r.text()).toBe(200);
}
const receivedByMock = async (type: string) => (await (await page.request.get(`${MOCK}/received?type=${type}`)).json()) as Record<string, unknown>[];
const count = (type: string) => async () => (await receivedByMock(type)).length;
/** 1.2 s of a quiet 440 Hz tone as base64 PCM16 24 kHz mono, the format of the route OpenAI. */
function tone(seconds = 1.2): string {
	const n = Math.round(24000 * seconds);
	const buf = Buffer.alloc(n * 2);
	for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / 24000) * 3000), i * 2);
	return buf.toString('base64');
}
const usage = (audioOutTokens: number) => ({ type: 'response.done', response: { usage: { input_token_details: {}, output_token_details: { audio_tokens: audioOutTokens } } } });
const screen = () => page.getByTestId('phone-call');
const status = () => page.getByTestId('phone-status');
const capsule = () => page.getByTestId('phone-badge');
const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function shot(name: string, view: Page = page) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 860], [390, 844]] as const) {
			await view.setViewportSize({ width: w, height: h });
			await view.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(view);
			expect(await view.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			await view.screenshot({ path: join(SHOTS, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await view.emulateMedia({ colorScheme: 'light' });
	await view.setViewportSize({ width: 390, height: 844 });
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey and fake microphone need Chromium');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	const health = await fetch(`${MOCK}/health`).catch(() => null);
	expect(health?.ok, `realtime stand-in not reachable at ${MOCK} (start scripts/realtime-mock.py)`).toBeTruthy();
	page = await signedInPage(browser, 'Lino Telefon');
	await page.context().grantPermissions(['microphone']);
	await page.setViewportSize({ width: 390, height: 844 });
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Website' })).id;
	for (const [title, prompt, options] of [
		['Startseite', 'Welche Farbe bekommt der Kopf?', ['Blau (Empfehlung)', 'Grün']],
		['Impressum', 'Wer steht im Impressum?', ['Lino', 'Firma']]
	] as const) {
		const task = await call<{ id: string }>('post', '/v1/tasks', { projectID, title });
		tasks.push(task.id);
		questions.push((await call<{ id: string }>('post', `/v1/tasks/${task.id}/questions`, { prompt, options })).id);
	}
	// The phone's socket goes through the real server; the route only lets the spec cut it (Z10) and delay the way back.
	await page.routeWebSocket(/\/v1\/voice\/conversations\/[^/]+\/stream$/, async (ws) => {
		streams.push(ws);
		if (holdReconnect > 0) await new Promise((r) => setTimeout(r, holdReconnect));
		// Forwarded by hand: the automatic relay can deliver the server's close before its last messages (seen once under load,
		// summary/Z8/ended lost). A real browser keeps that order, so the close waits until the messages before it are through.
		const server = ws.connectToServer();
		server.onMessage((m) => ws.send(m));
		ws.onMessage((m) => server.send(m));
		server.onClose((code, reason) => setTimeout(() => void ws.close({ code, reason }), 300));
		ws.onClose(() => void server.close());
	});
});
test.afterAll(async () => {
	await page?.context().close();
});

test('Z0: the button "Mit dem Brain sprechen" sits in the head of #brain; the first time asks for consent', async () => {
	await page.goto('/brain');
	const button = page.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry');
	await expect(button).toBeVisible();
	await expect(button).toHaveAccessibleName('Mit dem Brain sprechen');
	await expect(page.getByTestId('brain-empty')).toContainText('Zum Sprechen tippe auf die orange Sprechtaste.');
	await button.click();
	const consent = page.getByTestId('phone-consent');
	await expect(consent).toBeVisible();
	await expect(consent).toContainText('Dein Server schickt dafür den Ton, die Fragetexte und die erfragten Kartenstände an OpenAI');
	await consent.getByRole('button', { name: 'Einverstanden' }).click();
	await expect(screen()).toBeVisible();
});

test('Z1 to Z2: the server chooses the route, the capsule shows OpenAI with the amount, the microphone streams', async () => {
	await expect(status()).toHaveText('Ich höre zu', { timeout: 15_000 });
	await expect(capsule()).toHaveText(/^\s*OpenAI · 0\s€ von 5\s€$/);
	await expect(capsule()).toHaveAttribute('data-tone', 'normal');
	await expect(capsule()).toHaveAccessibleName(/Weg: OpenAI/);
	await expect(page.getByTestId('phone-timer')).toHaveText(/^\d{1,2}:\d\d$/);
	await expect.poll(count('session.update')).toBe(1);
	await expect.poll(count('input_audio_buffer.append'), { timeout: 10_000 }).toBeGreaterThan(0);
	const chunk = (await receivedByMock('input_audio_buffer.append'))[0];
	expect(chunk.bytes as number).toBeGreaterThan(100);
	// Concept Z2: the person speaks first. Nothing is read out and no question card appears unasked.
	expect(await count('response.create')()).toBe(0);
	await expect(page.getByTestId('phone-item')).toHaveCount(0);
	await expect(page.getByTestId('phone-agenda-start')).toHaveText(/Offene Fragen durchgehen/);
	await shot('phone-listening');
});

/** The person says a sentence, the assistant calls a tool, the server answers it. */
async function ask(id: string, said: string, tool: string, args: Record<string, string>) {
	await provider(
		{ type: 'input_audio_buffer.speech_started', item_id: id },
		{ type: 'input_audio_buffer.speech_stopped', item_id: id },
		{ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: said },
		{ type: 'response.created', response: {} },
		{ type: 'response.function_call_arguments.done', call_id: id, name: tool, arguments: JSON.stringify(args) },
		{ type: 'response.done', response: {} }
	);
	await expect.poll(async () => JSON.stringify(await receivedByMock('conversation.item.create'))).toContain(`"${id}"`);
}
/** The person says something while the voice plays: the words stop it (a sound alone does not). */
const talksOver = (id: string) =>
	provider(
		{ type: 'input_audio_buffer.speech_started', item_id: id },
		{ type: 'input_audio_buffer.speech_stopped', item_id: id },
		{ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: 'Moment, ich habe eine Frage.' }
	);
const speaks = (transcript: string) =>
	provider({ type: 'response.created', response: {} }, { type: 'response.output_audio_transcript.done', transcript }, { type: 'response.done', response: {} });

test('first of all a free question: question and answer stand together, orders and refusals too, all of it is in #brain', async () => {
	const answer = page.getByTestId('phone-answer');
	await ask('q1', 'Wie steht es um die Startseite?', 'look_up', { query: 'Startseite' });
	await speaks('Die Karte „Startseite“ ist offen. Dort wartet eine Frage auf dich: Welche Farbe bekommt der Kopf?');
	await expect(page.getByTestId('phone-asked')).toHaveText('Du: „Wie steht es um die Startseite?“');
	await expect(answer).toContainText('Welche Farbe bekommt der Kopf?');
	await shot('phone-answer');
	// Nothing goes to the brain unasked: first the question, then the yes of the person (card 484EFAA9).
	await ask('q2', 'Leg eine Karte an: Fußzeile prüfen.', 'hand_to_brain', { text: 'Karte anlegen: Fußzeile prüfen' });
	await expect(answer).toContainText('Soll ich dem Brain sagen: „Karte anlegen: Fußzeile prüfen“?');
	await shot('phone-order-question');
	await speaks('Soll ich dem Brain sagen: „Karte anlegen: Fußzeile prüfen“?');
	await ask('q2y', 'Ja, mach das.', 'confirm_handover', {});
	await expect(answer).toContainText('Verstanden, ich gebe das ans Brain.');
	await expect(page.getByTestId('phone-asked')).toContainText('Fußzeile prüfen');
	await shot('phone-order');
	await speaks('Verstanden, ich gebe das ans Brain.');
	await ask('q2u', 'Nimm das zurück.', 'undo_handover', {});
	await expect(answer).toContainText('Zurückgenommen. Ich habe dem Brain Bescheid gesagt.');
	await shot('phone-order-undone');
	await speaks('Zurückgenommen. Ich habe dem Brain Bescheid gesagt.');
	// The same question answered on the screen: no, then yes (card 484EFAA9, for whoever cannot speak right now).
	const no = page.getByTestId('phone-order-no');
	await ask('q2b', 'Sag dem Brain, es soll die Kopfzeile prüfen.', 'hand_to_brain', { text: 'Kopfzeile prüfen' });
	await expect(page.getByTestId('phone-hint-ask')).toHaveText('Sag „Ja“ oder „Nein“, oder tippe unten.');
	await speaks('Soll ich dem Brain sagen: „Kopfzeile prüfen“?');
	await no.click();
	await expect(answer).toContainText('Gut, ich gebe nichts ans Brain.');
	await expect(no).toHaveCount(0);
	await speaks('Gut, ich gebe nichts ans Brain.');
	await ask('q2c', 'Sag dem Brain, es soll die Bilder prüfen.', 'hand_to_brain', { text: 'Bilder prüfen' });
	await speaks('Soll ich dem Brain sagen: „Bilder prüfen“?');
	await page.getByTestId('phone-order-yes').click();
	await expect(answer).toContainText('Verstanden, ich gebe das ans Brain.');
	await expect(page.getByTestId('phone-order-yes')).toHaveCount(0);
	await speaks('Verstanden, ich gebe das ans Brain.');
	await ask('q3', 'Deploye den Server.', 'hand_to_brain', { text: 'Server deployen' });
	await expect(answer).toContainText('Das mache ich nicht per Sprache.');
	await shot('phone-refused');
	await speaks('Das mache ich nicht per Sprache. Du findest es in der Karte.');
	await ask('q4', 'Wie steht es um das Gartenhaus?', 'look_up', { query: 'Gartenhaus' });
	await speaks('Eine Karte „Gartenhaus“ finde ich nicht. Soll ich das ans Brain geben?');
	await expect(answer).toContainText('finde ich nicht');
	await shot('phone-notfound');
	const brain = await page.context().newPage();
	await brain.setViewportSize({ width: 390, height: 844 });
	await brain.goto('/brain');
	await expect(brain.getByText('Per Telefon: Karte anlegen: Fußzeile prüfen')).toBeVisible();
	await expect(brain.getByText('Per Telefon: Bilder prüfen')).toBeVisible();
	await expect(brain.getByText('Per Telefon: Kopfzeile prüfen')).toHaveCount(0);
	await expect(brain.getByText('Per Telefon gefragt: „Wie steht es um die Startseite?“')).toBeVisible();
	await shot('phone-inbrain', brain);
	await brain.close();
});

test('"Was ist blockiert?": the server answers from the real state of the board', async () => {
	const task = await call<{ id: string }>('post', '/v1/tasks', { projectID, title: 'Newsletter' });
	const r = await page.request.put(`/v1/tasks/${task.id}/structure`, { ...json, data: { blockedReason: 'Wartet auf das Angebot des Lieferanten.' } });
	expect(r.ok(), await r.text()).toBeTruthy();
	await ask('b0', 'Was ist gerade blockiert?', 'look_up', { query: 'blockiert' });
	// What the model gets to speak from: the blocker and the open questions, nothing else is invented by the stand-in.
	const items = (await (await page.request.get(`${MOCK}/received?type=conversation.item.create`)).json()) as { item: { call_id?: string; output?: string } }[];
	const output = items.find((i) => i.item.call_id === 'b0')?.item.output ?? '';
	expect(output).toContain('Wartet auf das Angebot des Lieferanten.');
	expect(output).toContain('Welche Farbe bekommt der Kopf?');
	await speaks('Blockiert ist der Newsletter: Er wartet auf das Angebot des Lieferanten. Auf dich warten zwei Fragen, zur Startseite und zum Impressum.');
	await expect(page.getByTestId('phone-asked')).toHaveText('Du: „Was ist gerade blockiert?“');
	await expect(page.getByTestId('phone-answer')).toContainText('wartet auf das Angebot des Lieferanten');
	await shot('phone-blocked');
});

test('"Offene Fragen durchgehen": the first agenda entry as question card with options and recommendation', async () => {
	await page.getByTestId('phone-agenda-start').click();
	await provider({ type: 'response.created', response: {} }, { type: 'response.done', response: {} });
	const card = page.getByTestId('phone-item');
	await expect(card).toBeVisible();
	await expect(card.getByTestId('phone-item-text')).toHaveText('Welche Farbe bekommt der Kopf?');
	await expect(card).toContainText('Frage · 1 von 2');
	await expect(card).toContainText('Website · Startseite');
	await expect(card.getByTestId('phone-option-A')).toContainText('Blau (Empfehlung)');
	await expect(card.getByTestId('phone-option-A')).toHaveAttribute('data-recommended', 'true');
	await expect(card.getByTestId('phone-option-B')).toHaveAttribute('data-recommended', 'false');
	await expect.poll(count('conversation.item.create')).toBeGreaterThanOrEqual(1);
});

test('Z5 and barge-in: the brain speaks, the person talks over it, the voice stops at once (Z6 -> Z2)', async () => {
	await provider({ type: 'response.created', response: {} }, { type: 'response.audio.delta', item_id: 'item_live', content_index: 0, delta: tone(3) });
	await expect(status()).toHaveText('Brain spricht');
	await expect(screen()).toHaveAttribute('data-playing', 'true');
	await shot('phone-speaking');
	const cancelsBefore = (await receivedByMock('response.cancel')).length;
	await talksOver('b1');
	await expect(screen()).toHaveAttribute('data-playing', 'false', { timeout: 1_000 });
	await expect.poll(count('response.cancel')).toBe(cancelsBefore + 1);
	// OpenAI learns how much was heard (card A7BD2F61), so its history does not hold the rest.
	const cut = async () => (await receivedByMock('conversation.item.truncate')).at(-1);
	await expect.poll(cut).toMatchObject({ item_id: 'item_live', content_index: 0 });
	expect((await cut())?.audio_end_ms).toBeLessThan(3000);
	// The reply to those words; after it the phone listens again.
	await provider({ type: 'response.created', response: {} }, { type: 'response.done', response: {} });
	await expect(status()).toHaveText('Ich höre zu');
	// Z2: the answer is generated, the phone still plays it.
	await provider(
		{ type: 'response.created', response: {} },
		{ type: 'response.audio.delta', item_id: 'item_z2', content_index: 0, delta: tone(3) },
		{ type: 'response.done', response: {} }
	);
	await expect(status()).toHaveText('Ich höre zu');
	await expect(screen()).toHaveAttribute('data-playing', 'true');
	await talksOver('b2');
	await expect(screen()).toHaveAttribute('data-playing', 'false', { timeout: 1_000 });
	await expect.poll(cut).toMatchObject({ item_id: 'item_z2', content_index: 0 });
	expect((await cut())?.audio_end_ms).toBeLessThan(3000);
	await provider({ type: 'response.created', response: {} }, { type: 'response.done', response: {} });
});

test('answer by button: option A, the sentence to repeat, "Ja, speichern" saves with the note "per Telefon"', async () => {
	const card = page.getByTestId('phone-item');
	await card.getByTestId('phone-option-A').click();
	await expect(card.getByTestId('phone-proposal')).toContainText('A');
	await card.getByRole('button', { name: 'Ja, speichern' }).click();
	await expect(card.getByTestId('phone-saved')).toHaveText('Gespeichert, Vermerk „per Telefon“');
	const ctx = await call<{ questions: { id: string; state: string; answer?: string }[] }>('get', `/v1/tasks/${tasks[0]}/context`);
	expect(ctx.questions.find((x) => x.id === questions[0])).toMatchObject({ state: 'answered' });
});


test('button "Weiter": the server moves on and the card shows the second question', async () => {
	await page.getByTestId('phone-control-next').click();
	await expect(page.getByTestId('phone-item-text')).toHaveText('Wer steht im Impressum?');
	await expect(page.getByTestId('phone-item')).toContainText('Frage · 2 von 2');
});

test('a free question while an entry is open: the answer takes its place, one tap leads back', async () => {
	await ask('free1', 'Wie steht es um die Startseite?', 'look_up', { query: 'Startseite' });
	await speaks('Die Karte „Startseite“ ist offen, der Kopf wird blau. Offen ist noch deine Frage zum Impressum.');
	// The picture of this state must read without contradiction: the answer names the question "Zurück zur Frage" leads to, in "du".
	await expect(page.getByTestId('phone-answer')).toContainText('deine Frage zum Impressum');
	await expect(page.getByTestId('phone-answer')).not.toContainText(/\bIhre?\b|eben beantwortet/);
	await expect(page.getByTestId('phone-item')).toHaveCount(0);
	await shot('phone-answer-back');
	await page.getByTestId('phone-answer-back').click();
	await expect(page.getByTestId('phone-item-text')).toHaveText('Wer steht im Impressum?');
	await expect(page.getByTestId('phone-answer')).toHaveCount(0);
});

test('Z10: the connection drops, the screen says so and the call comes back within 10 s', async () => {
	holdReconnect = 2500;
	const before = streams.length;
	await streams[streams.length - 1].close();
	await expect(status()).toHaveText('Verbindung unterbrochen. Ich versuche es wieder …');
	await expect.poll(() => streams.length, { timeout: 8_000 }).toBe(before + 1);
	await expect(status()).toHaveText('Ich höre zu', { timeout: 10_000 });
	holdReconnect = 0;
	await expect.poll(async () => (await (await page.request.get(`${MOCK}/health`)).json()).connected).toBe(true);
});

test('from 80 % of the monthly limit: orange capsule, hint until tapped, the warning sentence is spoken', async () => {
	// 222 900 audio tokens out at 20 $ per million and 0.92 €/$: 4,1014 €, shown as 4,10 € of 5 € (cents rounded down).
	const creates = (await receivedByMock('response.create')).length;
	await provider({ type: 'response.created', response: {} }, usage(222_900));
	await expect(capsule()).toHaveText(/^\s*OpenAI · 4,10\s€ von 5\s€$/);
	await expect(capsule()).toHaveAttribute('data-tone', 'warning');
	await expect(capsule()).toHaveAccessibleName(/Achtung/);
	const hint = page.getByTestId('phone-hint-limit');
	await expect(hint).toHaveText('Noch 0,90 € für diesen Monat. Danach geht es mit Text weiter.');
	await expect.poll(count('response.create')).toBeGreaterThan(creates);
	const spoken = (await receivedByMock('response.create')).at(-1) as { response: { metadata?: { text?: string } } };
	expect(spoken.response.metadata?.text).toBe('Kurzer Hinweis: Dein Monatslimit für OpenAI ist fast erreicht.');
	await provider({ type: 'response.created', response: {} }, { type: 'response.done', response: {} });
	await shot('phone-warning');
	await hint.click();
	await expect(hint).toHaveCount(0);
	await expect(capsule()).toHaveAttribute('data-tone', 'warning');
});

test('limit reached: the limit sentence is the last one, the call ends with text only (Z8) and a summary', async () => {
	await provider({ type: 'response.created', response: {} }, usage(60_000));
	await expect.poll(async () => ((await receivedByMock('response.create')).at(-1) as { response: { metadata?: { text?: string } } }).response.metadata?.text ?? '')
		.toMatch(/^Dein Monatslimit für OpenAI ist erreicht\./);
	await provider({ type: 'response.created', response: {} }, { type: 'response.done', response: {} });
	const ended = page.getByTestId('phone-ended');
	await expect(ended).toBeVisible();
	await expect(ended).toContainText('Gespräch beendet');
	await expect(ended).toContainText('Dein Monatslimit für OpenAI ist erreicht. Schreib mir bis dahin.');
	await expect(ended).toContainText('Gespeichert: 1 · Später: 0');
	await expect(page.getByTestId('phone-summary')).toContainText('Fragen per Telefon: 1 beantwortet');
	await expect(capsule()).toHaveCount(0);
	await shot('phone-ended');
	await page.getByRole('button', { name: 'Fertig' }).click();
	await expect(screen()).toHaveCount(0);
	await expect(page.getByTestId('brain-message').filter({ hasText: 'Fragen per Telefon' })).toHaveCount(1);
});

test('no route: at the limit the entry explains why instead of starting a call (scene 06, card 18ADA170)', async () => {
	await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry').click();
	const explain = page.getByTestId('phone-entry-explain');
	await expect(explain).toContainText('Monatslimit');
	await expect(explain).toContainText('Bis dahin kannst du schreiben');
	await expect(page.getByTestId('phone-call')).toHaveCount(0);
	await shot('phone-no-route');
	await explain.getByTestId('phone-entry-close').click();
	await expect(explain).toHaveCount(0);
});

// Karte AB95EE20 (Lino-Test 6.12.): every failure used to read „Server nicht erreichbar“. Each step now says what failed. The server
// answers are cut by the spec (route), so these cases run whatever state the shared backend is in; the earlier tests are not needed.
async function beginCall() {
	// The entry (card 18ADA170) is the only way in; the tests above used up the month, so the spec says "ready" here.
	await page.route('**/v1/me/voice-conversation', (r) => r.fulfill({ status: 200, ...json, body: JSON.stringify({ allowed: true, routeConfigured: true, brainReachable: false }) }));
	await page.goto('/brain');
	await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry').click();
	const consent = page.getByTestId('phone-consent');
	if (await consent.isVisible().catch(() => false)) await consent.getByRole('button', { name: 'Einverstanden' }).click();
}
const started = { id: '0f6c1f3e-0000-4000-8000-000000000001', route: 'openai', state: 'Z2', localOnlyNotice: false, streamPath: '/v1/voice/conversations/0f6c1f3e-0000-4000-8000-000000000001/stream' };
async function cutServer(handler: Parameters<Page['routeWebSocket']>[1]) {
	await page.unroute('**/v1/voice/conversations');
	await page.route('**/v1/voice/conversations', (r) => r.fulfill({ status: 201, ...json, body: JSON.stringify(started) }));
	await page.route('**/v1/voice/conversations/*/end', (r) => r.fulfill({ status: 200, ...json, body: '{}' }));
	await page.routeWebSocket(/\/v1\/voice\/conversations\/[^/]+\/stream$/, handler);
}

test('error: the start answered 502 by a proxy is not „Server nicht erreichbar“, and the status is shown', async () => {
	await page.route('**/v1/voice/conversations', (r) => r.fulfill({ status: 502, headers: { 'Content-Type': 'text/html' }, body: '<html>Bad Gateway</html>' }));
	await beginCall();
	await expect(page.getByTestId('phone-failure')).toContainText('Das Gespräch konnte nicht starten');
	await expect(page.getByTestId('phone-failure')).not.toContainText('nicht erreichbar');
	await expect(page.getByTestId('phone-failure-title')).toHaveText('Gespräch nicht gestartet');
	await expect(page.getByTestId('phone-failure')).not.toContainText(/WebSocket|Proxy|Protokoll/);
	await expect(page.getByTestId('phone-failure-detail')).toHaveText('Für den Betreiber: Code 502');
	await shot('phone-error-refused');
	await expect(page.getByTestId('phone-retry')).toHaveText('Erneut versuchen');
	// Retry starts a fresh call on the same screen: now the server answers (cut channel), so the screen changes to that failure.
	await page.unroute('**/v1/voice/conversations');
	await cutServer((ws) => void ws.close({ code: 1006 }));
	await page.getByTestId('phone-retry').click();
	await expect(page.getByTestId('phone-failure-title')).toHaveText('Stimme kommt nicht durch', { timeout: 30_000 });
	await page.getByRole('button', { name: 'Nachricht schreiben' }).click();
});

test('error: a call channel that is cut at once says so after the retry window, not „getrennt“', async () => {
	await cutServer((ws) => void ws.close({ code: 1006 }));
	await beginCall();
	await expect(page.getByTestId('phone-failure')).toContainText('die Verbindung für die Stimme kommt nicht durch', { timeout: 30_000 });
	await expect(page.getByTestId('phone-failure')).not.toContainText('getrennt');
	await shot('phone-error-channel');
	await page.getByRole('button', { name: 'Nachricht schreiben' }).click();
});

test('error: a server that cannot reach OpenAI ends the call with that reason', async () => {
	await cutServer((ws) => {
		ws.send(JSON.stringify({ type: 'state', state: 'Z11' }));
		ws.send(JSON.stringify({ type: 'ended', reason: 'fehler' }));
	});
	await beginCall();
	await expect(page.getByTestId('phone-failure')).toContainText('Dein Server erreicht den Sprachdienst (OpenAI) gerade nicht', { timeout: 15_000 });
	await shot('phone-error-provider');
	await page.getByRole('button', { name: 'Nachricht schreiben' }).click();
});

test('error: a 401 at the start asks to sign in again instead of blaming the server', async () => {
	await page.route('**/v1/voice/conversations', (r) => r.fulfill({ status: 401, ...json, body: '{"error":true,"reason":"Unauthorized"}' }));
	await beginCall();
	await expect(page.getByTestId('phone-failure-title')).toHaveText('Nicht mehr angemeldet');
	await expect(page.getByTestId('phone-failure')).toContainText('Melde dich neu an');
	await expect(page.getByTestId('phone-failure-detail')).toHaveCount(0);
	await expect(page.getByTestId('phone-retry')).toHaveCount(0); // a retry cannot help without a sign-in, as in the app
	await shot('phone-error-signedout');
	await expect(page.getByRole('button', { name: 'Nachricht schreiben' })).toHaveCount(0); // signed out, nothing can be written
	await page.getByRole('button', { name: 'Fertig' }).click();
	await page.unroute('**/v1/voice/conversations');
});

test('error: no network at the start says „Keine Verbindung“ and offers a retry', async () => {
	await page.route('**/v1/voice/conversations', (r) => r.abort('connectionrefused'));
	await beginCall();
	await expect(page.getByTestId('phone-failure-title')).toHaveText('Keine Verbindung');
	await expect(page.getByTestId('phone-failure')).toContainText('Der Server ist nicht erreichbar');
	await expect(page.getByTestId('phone-retry')).toBeVisible();
	await shot('phone-error-unreachable');
	await page.getByRole('button', { name: 'Nachricht schreiben' }).click();
	await page.unroute('**/v1/voice/conversations');
});
