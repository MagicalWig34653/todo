import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 1D81916E: monthly limit, model and voice of the server's OpenAI voice are set in the PWA (ADR 0025); a variable in the
// environment locks its field. Real backend and real PWA, fresh database. The backend must run with
// OPENAI_API_KEY=e2e-test-key and TODO_TTS_VOICE=nova (the locked case) and without TODO_TTS_MONTHLY_LIMIT_CENTS / _MODEL
// (scripts/web-check.sh voice-settings and scripts/e2e-ci.sh do that). OpenAI is never called. Chromium only (passkey).
// Pictures (light and dark, 390 and 1280) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
const LIMIT = 'voice.monthlyLimitCents';
const MODEL = 'voice.ttsModel';
const VOICE = 'voice.ttsVoice';
let admin: Page;

const section = () => admin.getByTestId('server-settings-voice');
const field = (key: string) => admin.getByTestId(`srv-field-${key}`);
const input = (key: string) => admin.getByTestId(`srv-input-${key}`);
/** What the server itself applies for the signed-in person (the same value that stops a call at the limit). */
const serverLimit = async () => ((await (await admin.request.get('/v1/me/voice-conversation')).json()) as { usage: { limitCents: number } }).usage.limitCents;

async function save() {
	await section().getByTestId('srv-save').click();
	await expect(section().getByTestId('srv-message')).toHaveAttribute('data-kind', 'ok');
}
async function shot(name: string) {
	if (!SHOTS) return;
	const size = admin.viewportSize()!;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 1000], [390, 1000]] as const) {
			await admin.setViewportSize({ width: w, height: h });
			await admin.emulateMedia({ colorScheme: scheme });
			await admin.getByTestId('settings-section-verwaltung-stimme').evaluate((el, desktop) => {
				el.scrollIntoView({ block: 'start' });
				// Desktop has no header to keep clear: without the scroll margin no button of the section above is cut in.
				if (desktop) window.scrollBy(0, el.getBoundingClientRect().top - 8);
			}, w >= 1024);
			await waitForStableVisuals(admin);
			expect(await admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} ${w}: page overflows`).toBe(true);
			await admin.screenshot({ path: join(SHOTS, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await admin.emulateMedia({ colorScheme: 'light' });
	await admin.setViewportSize(size);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs Chromium');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	admin = await signedInPage(browser, 'Anna Admin');
});
test.afterAll(async () => {
	await admin?.context().close();
});

test('the voice page shows limit, model and voice; the variable set by the operator locks its field', async () => {
	await admin.goto('/settings/admin-voice');
	await expect(section()).toBeVisible();
	await expect(field(LIMIT)).toHaveAttribute('data-origin', 'default');
	// Euro and the same word as the assistant's limit, not the cent of the variable.
	await expect(field(LIMIT)).toContainText('Monatslimit je Person (Euro)');
	await expect(field(LIMIT)).toContainText('Standard: 5');
	await expect(field(LIMIT)).not.toContainText(/cent|500/i);
	await expect(input(LIMIT)).toHaveValue('5');
	// The same word above the fields: no „Grenze“ next to „Monatslimit“.
	await expect(section()).toContainText('Das Monatslimit gilt für beides');
	await expect(section()).not.toContainText('Grenze');
	await expect(input(MODEL)).toHaveValue('gpt-4o-mini-tts');
	await expect(field(VOICE)).toHaveAttribute('data-locked', 'true');
	await expect(field(VOICE)).toHaveAttribute('data-origin', 'env');
	await expect(field(VOICE).locator('input')).toHaveValue('nova');
	await expect(field(VOICE).locator('input')).toBeDisabled();
	await expect(admin.getByTestId(`srv-locked-${VOICE}`)).toContainText('TODO_TTS_VOICE');
	const refused = await admin.request.put(`/v1/admin/settings/${VOICE}`, { ...json, data: { value: 'echo', version: 0 } });
	expect(refused.status()).toBe(409);
	expect((await refused.json()).reason).toBe('setting_locked');
	await expect(admin.getByTestId('voice-no-key')).toHaveCount(0);
	await shot('stimme');
});

test('a limit changed in the PWA applies on the server at once, and can be taken back', async () => {
	expect(await serverLimit()).toBe(500);
	await input(LIMIT).fill('12,50');
	await save();
	await expect(field(LIMIT)).toHaveAttribute('data-origin', 'db');
	expect(await serverLimit()).toBe(1250);
	await expect(input(LIMIT)).toHaveValue('12,50');
	await shot('stimme-gespeichert');

	// 0 blocks every call: the entry says so instead of opening a conversation.
	await input(LIMIT).fill('0');
	await save();
	expect(await serverLimit()).toBe(0);
	await admin.goto('/');
	await admin.getByTestId('phone-entry').filter({ visible: true }).click();
	await expect(admin.getByTestId('phone-entry-explain')).toContainText('Monatslimit');

	await admin.goto('/settings/admin-voice');
	await expect(input(LIMIT)).toHaveValue('0');
	await admin.getByTestId(`srv-reset-${LIMIT}`).click();
	await expect(field(LIMIT)).toHaveAttribute('data-origin', 'default');
	expect(await serverLimit()).toBe(500);
});

test('the model is stored; a wrong limit is refused with a hint', async () => {
	await input(MODEL).selectOption('tts-1');
	await save();
	await admin.reload();
	await expect(input(MODEL)).toHaveValue('tts-1');
	await expect(field(MODEL)).toHaveAttribute('data-origin', 'db');

	// A cleared field is not saved either: it asks for a number instead of answering „Gespeichert.“.
	await input(LIMIT).fill('');
	await expect(admin.getByTestId(`srv-hint-${LIMIT}`)).toContainText('Betrag in Euro');
	await expect(section().getByTestId('srv-save')).toBeDisabled();
	// No grey „5“ that would look like an amount next to that request.
	await expect(input(LIMIT)).toHaveAttribute('placeholder', '');
	await shot('stimme-leer');

	await input(LIMIT).fill('fünf');
	await expect(admin.getByTestId(`srv-hint-${LIMIT}`)).toContainText('Betrag in Euro');
	// Nothing would be saved, so there is nothing to press (it used to answer „Gespeichert.“).
	await expect(section().getByTestId('srv-save')).toBeDisabled();
	await shot('stimme-fehler');
	const bad = await admin.request.put(`/v1/admin/settings/${LIMIT}`, { ...json, data: { value: -1, version: 2 } });
	expect(bad.status()).toBe(422);
});

test('without an OpenAI key the page says that nothing is spoken yet', async () => {
	// The key is environment-only; the running backend has one, so the answer of the overview is edited for this state.
	await admin.route('**/v1/admin/settings', async (route) => {
		const response = await route.fetch();
		const body = (await response.json()) as { fixed: { name: string; isSet: boolean }[] };
		for (const f of body.fixed) if (f.name.startsWith('OPENAI_API_KEY')) f.isSet = false;
		await route.fulfill({ response, json: body });
	});
	await admin.goto('/settings/admin-voice');
	await expect(admin.getByTestId('voice-no-key')).toBeVisible();
	await shot('stimme-ohne-schluessel');
	await admin.unroute('**/v1/admin/settings');
});

test('a person who is not an administrator does not see the page', async ({ browser }) => {
	const invite = (await (await admin.request.post('/v1/invitations', json)).json()) as { token: string };
	const member = await signedInPage(browser, 'Max Mitglied', invite.token);
	await member.goto('/settings/admin-voice');
	await expect(member.getByTestId('admin-denied')).toBeVisible();
	await expect(member.getByTestId('server-settings-voice')).toHaveCount(0);
	if (SHOTS) await member.screenshot({ path: join(SHOTS, 'stimme-ohne-rechte.png'), animations: 'disabled' });
	await member.context().close();
});
