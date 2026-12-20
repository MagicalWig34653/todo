import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 1645237C: TODO_VOICE_LOCAL_ONLY_PROJECTS locks the choice (ADR 0025). The backend must run with that variable set, here to an empty list
// (",", scripts/web-check.sh and scripts/e2e-ci.sh do that). Fresh database, Chromium only (passkey).
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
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

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs Chromium');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	admin = await signedInPage(browser, 'Anna Admin');
	for (const name of ['Steuer', 'Kubus Intern']) await call('/v1/projects', { name });
});
test.afterAll(async () => {
	await admin?.context().close();
});

test('the variable set by the operator locks the choice and says who can change it', async () => {
	await admin.goto('/settings/admin-voice');
	const hint = panel().getByTestId('voice-local-only-locked');
	await expect(hint).toContainText('TODO_VOICE_LOCAL_ONLY_PROJECTS');
	await expect(hint).toContainText('wer den Server betreibt');
	await expect(box('Steuer')).toBeDisabled();
	await expect(box('Kubus Intern')).toBeChecked();
	await expect(panel().getByTestId('voice-local-only-save')).toHaveCount(0);
	const refused = await admin.request.put('/v1/admin/settings/voice.localOnlyProjects', { ...json, data: { value: '', version: 0 } });
	expect(refused.status()).toBe(409);
	expect((await refused.json()).reason).toBe('setting_locked');
	await shot('local-only-locked');
});
