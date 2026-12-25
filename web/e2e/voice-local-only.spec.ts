import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 1645237C: an administrator chooses in the PWA which projects are never spoken about through OpenAI; it takes effect
// without a restart. Real backend and real PWA, fresh database; OpenAI Realtime is scripts/realtime-mock.py, and what it
// received is the proof of what would have left the server. Backend: OPENAI_API_KEY=e2e-test-key,
// TODO_OPENAI_BASE_URL=http://127.0.0.1:18091 (scripts/web-check.sh and scripts/e2e-ci.sh do that). Chromium only.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
const MOCK = process.env.E2E_REALTIME_CONTROL ?? 'http://127.0.0.1:18092';
const json = { headers: { 'Content-Type': 'application/json' } };
let admin: Page;

const panel = () => admin.getByTestId('voice-local-only');
const row = (name: string) => panel().locator(`[data-testid="voice-local-only-project"][data-name="${name}"]`);
const box = (name: string) => row(name).getByRole('checkbox');

async function call<T>(url: string, data: unknown): Promise<T> {
	const r = await admin.request.post(url, { ...json, data });
	expect(r.ok(), `POST ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } });

async function shot(name: string) {
	if (!SHOTS) return;
	const size = admin.viewportSize()!;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 1000], [390, 1000]] as const) {
			await admin.setViewportSize({ width: w, height: h });
			await admin.emulateMedia({ colorScheme: scheme });
			await panel().evaluate((el) => {
				el.scrollIntoView({ block: 'center' });
			});
			await waitForStableVisuals(admin);
			expect(await admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} ${w}: page overflows`).toBe(true);
			await admin.screenshot({ path: join(SHOTS, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await admin.emulateMedia({ colorScheme: 'light' });
	await admin.setViewportSize(size);
}

/** Phone view and search: what the person sees, at the current size, light and dark. */
async function phoneShot(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		await admin.emulateMedia({ colorScheme: scheme });
		await waitForStableVisuals(admin);
		const size = admin.viewportSize()!;
		await admin.screenshot({ path: join(SHOTS, `${name}-${scheme}-${size.width}.png`), animations: 'disabled' });
	}
	await admin.emulateMedia({ colorScheme: 'light' });
}

/** The assistant calls a tool; returns what the server answered to the provider. */
async function tool(id: string, name: string): Promise<string> {
	const events = [
		{ type: 'response.created', response: {} },
		{ type: 'response.function_call_arguments.done', call_id: id, name, arguments: '{}' },
		{ type: 'response.done', response: {} }
	];
	const sent = await admin.request.post(`${MOCK}/send`, { ...json, data: events });
	expect(sent.status(), await sent.text()).toBe(200);
	const items = async () => (await (await admin.request.get(`${MOCK}/received?type=conversation.item.create`)).json()) as unknown[];
	let answer = '';
	await expect
		.poll(async () => (answer = (await items()).map((i) => JSON.stringify(i)).find((i) => i.includes(`"${id}"`)) ?? ''))
		.not.toBe('');
	return answer;
}

/** The person says a sentence, the assistant looks it up; returns what the server handed to the provider for it. */
async function lookUp(id: string, query: string): Promise<string> {
	const events = [
		{ type: 'input_audio_buffer.speech_started', item_id: id },
		{ type: 'input_audio_buffer.speech_stopped', item_id: id },
		{ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: `Wie steht es um ${query}?` },
		{ type: 'response.created', response: {} },
		{ type: 'response.function_call_arguments.done', call_id: id, name: 'look_up', arguments: JSON.stringify({ query }) },
		{ type: 'response.done', response: {} }
	];
	const sent = await admin.request.post(`${MOCK}/send`, { ...json, data: events });
	expect(sent.status(), await sent.text()).toBe(200);
	const items = async () => (await (await admin.request.get(`${MOCK}/received?type=conversation.item.create`)).json()) as unknown[];
	let answer = '';
	await expect
		.poll(async () => (answer = (await items()).map((i) => JSON.stringify(i)).find((i) => i.includes(`"${id}"`)) ?? ''))
		.not.toBe('');
	return answer;
}

async function startCall(consentShot?: string) {
	// The person is on the phone: the entry sits in the bottom bar of the narrow layout.
	await admin.setViewportSize({ width: 390, height: 844 });
	await admin.goto('/brain');
	await admin.getByRole('navigation', { name: 'Hauptnavigation' }).getByTestId('phone-entry').click();
	const consent = admin.getByTestId('phone-consent');
	const status = admin.getByTestId('phone-status');
	await expect(consent.or(status)).toBeVisible();
	if (await consent.isVisible()) {
		await expect(consent).toContainText('Projekten, die nur lokal bleiben (auch Kubus), werden nicht vorgelesen');
		if (consentShot) await phoneShot(consentShot);
		await consent.getByRole('button', { name: 'Einverstanden' }).click();
	}
	await expect(status).toHaveText('Ich höre zu', { timeout: 15_000 });
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey and fake microphone need Chromium');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	const health = await fetch(`${MOCK}/health`).catch(() => null);
	expect(health?.ok, `realtime stand-in not reachable at ${MOCK} (start scripts/realtime-mock.py)`).toBeTruthy();
	admin = await signedInPage(browser, 'Anna Admin');
	await admin.context().grantPermissions(['microphone']);
	for (const [name, title, prompt] of [
		['Steuer', 'Steuerbescheid', 'Reicht die Frist bis März?'],
		['Website', 'Startseite', 'Welche Farbe bekommt der Kopf?'],
		['Kubus Intern', 'Angebot', 'Wer prüft das Angebot?']
	]) {
		const project = await call<{ id: string }>('/v1/projects', { name });
		const task = await call<{ id: string }>('/v1/tasks', { projectID: project.id, title });
		await call(`/v1/tasks/${task.id}/questions`, { prompt, options: ['Ja', 'Nein'] });
	}
});
test.afterAll(async () => {
	await admin?.context().close();
});

test('the administrator chooses a project by name; the Kubus project is fixed', async () => {
	await admin.goto('/settings/admin-voice');
	await expect(box('Kubus Intern')).toBeChecked();
	await expect(box('Kubus Intern')).toBeDisabled();
	await expect(row('Kubus Intern')).toContainText('immer nur lokal (Kubus)');
	await expect(box('Steuer')).not.toBeChecked();
	await box('Steuer').check();
	await panel().getByTestId('voice-local-only-save').click();
	await expect(panel().getByTestId('voice-local-only-message')).toHaveText('Gespeichert.');
	await admin.reload();
	await expect(box('Steuer')).toBeChecked();
	await expect(panel().getByTestId('voice-local-only-current')).toContainText('Steuer');
	// Exactly once in the interface: no second, typed field for the same setting.
	await expect(admin.getByTestId('srv-field-voice.localOnlyProjects')).toHaveCount(0);
	await shot('local-only-chosen');
});

test('the settings search finds the choice by its own words', async () => {
	await admin.goto('/settings');
	for (const words of ['lokal', 'nur lokal', 'Kubus']) {
		await admin.getByTestId('settings-search').fill(words);
		await expect(admin.getByTestId('settings-search-results').getByRole('link', { name: /OpenAI-Stimme/ }), words).toBeVisible();
	}
	await admin.getByTestId('settings-search').fill('lokal');
	await phoneShot('search-local');
	await admin.setViewportSize({ width: 390, height: 844 });
	await phoneShot('search-local');
	await admin.getByTestId('settings-search-results').getByRole('link', { name: /OpenAI-Stimme/ }).click();
	await expect(panel()).toBeVisible();
});

test('on the phone nothing of the chosen project reaches OpenAI, the other project does', async () => {
	await startCall('phone-consent');
	const hidden = await lookUp('q1', 'Steuerbescheid');
	expect(hidden).toContain('not_found');
	expect(hidden).not.toContain('Frist');
	expect(await lookUp('q2', 'Startseite')).toContain('Welche Farbe bekommt der Kopf?');
	const all = await (await admin.request.get(`${MOCK}/received`)).text();
	expect(all).not.toContain('Frist');
	expect(all).not.toContain('Wer prüft');
	await expect(admin.getByTestId('phone-hint-skipped')).toHaveText('Aus Nur-lokal-Projekten nicht vorgelesen: 2. Bitte in der App beantworten.');
	await phoneShot('phone-skipped');
	// The one open question of "Website" is put aside, then the fixed sentence names the two entries left out.
	await tool('t1', 'next_item');
	await tool('t2', 'later_item');
	expect(await tool('t3', 'next_item')).toContain('2 Einträge aus Nur-lokal-Projekten lese ich über OpenAI nicht vor');
	await tool('t4', 'end_conversation');
	const summary = admin.getByTestId('phone-summary');
	// Only the number, no list (card 484EFAA9).
	await expect(summary).toContainText('2 Einträge aus Nur-lokal-Projekten warten in Todolino.');
	await expect(summary).not.toContainText('Steuerbescheid');
	await summary.scrollIntoViewIfNeeded();
	await phoneShot('phone-summary');
});

test('released again, the project is spoken about without a restart', async () => {
	// The call of the step before ends with leaving the page.
	await admin.goto('/settings/admin-voice');
	await box('Steuer').uncheck();
	await panel().getByTestId('voice-local-only-save').click();
	await expect(panel().getByTestId('voice-local-only-message')).toHaveText('Gespeichert.');
	await startCall();
	expect(await lookUp('q3', 'Steuerbescheid')).toContain('Reicht die Frist bis März?');
});
