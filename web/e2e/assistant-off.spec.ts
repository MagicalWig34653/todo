import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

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

// Without an Anthropic API key everything stays as before (ADR 0049, card A3402FAD): no server answer in the card chat and the
// usage panel names the missing key. Runs against any fresh backend WITHOUT ANTHROPIC_API_KEY (the default CI and web-check setup).
// Even a released project changes nothing then.
const json = { headers: { 'Content-Type': 'application/json' } };
const SHOTS = process.env.ASSISTANT_SHOTS;

test.describe.configure({ mode: 'serial' });
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'Chromium only');
	page = await signedInPage(browser, 'Ohne Schluessel');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('no key: the card chat gets no server answer and the panel says why', async () => {
	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Ohne Assistent' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Alte Karte' } })).json();

	await page.goto('/settings/admin-claude-api');
	await expect(page.getByTestId('assistant-state')).toContainText('kein Zugangsschlüssel für Anthropic');
	await expect(page.getByTestId('assistant-usage')).toHaveAttribute('data-tone', 'off');
	await page.getByTestId('assistant-project').filter({ hasText: 'Ohne Assistent' }).getByRole('checkbox').check();
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toHaveText('Gespeichert.');
	await page.reload();
	await expect(page.getByTestId('assistant-state')).toContainText('kein Zugangsschlüssel für Anthropic');
	await expect(page.getByTestId('assistant-released')).toHaveText('Freigegeben: Ohne Assistent');
	// Image review (f-b9ea9a80 B2): "off: no key" at 390 and 1280, light and dark; at 390 also what one sees first.
	if (SHOTS) {
		for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) {
			await page.setViewportSize({ width: w, height: 900 });
			await page.emulateMedia({ colorScheme: s });
			await page.evaluate(() => window.scrollTo(0, 0));
			// As tall as the page, so the fixed tab bar sits below the content instead of over it (f-b9ea9a80 B13).
			await page.setViewportSize({ width: w, height: Math.max(900, await page.evaluate(() => document.documentElement.scrollHeight)) });
			await settleVisuals(page);
			await page.screenshot({ path: `${SHOTS}/assistant-off-no-key-${w}-${s}.png` });
		}
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.emulateMedia({ colorScheme: 'light' });
	}

	await page.goto(`/for-you?card=task:${task.id}`);
	const dialog = page.getByTestId('card-dialog');
	await dialog.getByPlaceholder('Nachricht schreiben').fill('Wie ist der Stand?');
	await dialog.getByTestId('comment-send').click();
	await expect(dialog.getByText('Wie ist der Stand?')).toBeVisible();
	// Negative observation window: allow the server worker 3 s to produce an unwanted answer.
	await page.waitForTimeout(3000);
	const list: { authorKind: string }[] = await (await page.request.get(`/v1/tasks/${task.id}/comments`)).json();
	expect(list.map((c) => c.authorKind)).toEqual(['person']);
	// Without a key the server takes no part: no note under the message.
	await expect(dialog.getByTestId('comment-assistant-state')).toHaveCount(0);
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status).toMatchObject({ enabled: false, keyConfigured: false, reason: 'no_key', answered: 0, forwarded: 0 });
});

test('loading and error of the usage panel say what is going on and offer a retry', async () => {
	const pics = async (name: string) => {
		if (!SHOTS) return;
		for (const w of [390, 1280]) for (const s of ['light', 'dark'] as const) {
			await page.setViewportSize({ width: w, height: 844 });
			await page.emulateMedia({ colorScheme: s });
			await settleVisuals(page);
			await page.screenshot({ path: `${SHOTS}/assistant-${name}-${w}-${s}.png` });
		}
		await page.setViewportSize({ width: 1280, height: 900 });
		await page.emulateMedia({ colorScheme: 'light' });
	};
	// Loading: the answer is held back until the pictures are taken.
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/admin/assistant', async (route) => {
		await held;
		await route.continue();
	});
	await page.goto('/settings/admin-claude-api');
	await expect(page.getByText('Verbrauch wird geladen …')).toBeVisible();
	await pics('loading');
	release();
	await expect(page.getByTestId('assistant-state')).toBeVisible();
	await page.unroute('**/v1/admin/assistant');
	// Error: the server does not answer; retry brings the panel back.
	await page.route('**/v1/admin/assistant', (route) => route.fulfill({ status: 503, body: '{}' }));
	await page.reload();
	await expect(page.getByText('Verbrauch und Freigabe konnten nicht geladen werden. Bitte erneut laden.')).toBeVisible();
	await pics('error');
	await page.unroute('**/v1/admin/assistant');
	await page.getByRole('button', { name: 'Erneut laden' }).click();
	await expect(page.getByTestId('assistant-state')).toContainText('kein Zugangsschlüssel für Anthropic');
});
