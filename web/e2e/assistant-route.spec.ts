import { request as apiRequest } from '@playwright/test';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Sidebar assistant: who answers, API or runner (card 152C59C9). Needs the same setup as assistant-chat.spec.ts (backend with
// ANTHROPIC_API_KEY=e2e-test-key, ANTHROPIC_BASE_URL and scripts/anthropic-mock.py, E2E_ASSISTANT=1); scripts/e2e-ci.sh does it.
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });
let page: Page;

/** Pictures of the real flow; e2e.yml keeps E2E_PICTURES as an artifact. */
async function picture(name: string) {
	const directory = process.env.E2E_PICTURES;
	if (!directory) return;
	const before = page.viewportSize()!;
	for (const [width, colorScheme] of [[1280, 'light'], [1280, 'dark'], [820, 'light'], [820, 'dark'], [390, 'light'], [390, 'dark']] as const) {
		await page.setViewportSize({ width, height: 844 });
		await page.emulateMedia({ colorScheme });
		await page.waitForTimeout(600); // buttons and fields fade to the new colours
		await page.screenshot({ path: `${directory}/assistant-route-${name}-${width}-${colorScheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(before);
}
async function openAssistant() {
	await page.goto('/tasks');
	await page.getByTestId('assistant-toggle').first().click();
	await expect(page.getByTestId('assistant-route')).toBeVisible();
}
async function choose(route: 'api' | 'runner') {
	await page.getByTestId('assistant-route').click();
	await page.getByTestId(`assistant-route-${route}`).click();
}

test.beforeAll(async ({ browser }) => {
	test.skip(process.env.E2E_ASSISTANT !== '1' || browser.browserType().name() !== 'chromium', 'needs E2E_ASSISTANT=1 (API stand-in running) and Chromium');
	page = await signedInPage(browser, 'Lina Admin');
	const me = await (await page.request.get('/v1/me')).json();
	await page.request.post('/v1/projects', { ...json, data: { name: 'Route E2E' } });
	const grant = await page.request.put(`/v1/admin/assistant-access/accounts/${me.id}`, { ...json, data: {} });
	expect(grant.status(), await grant.text()).toBeLessThan(300);
});
test.afterAll(async () => {
	await page?.context().close();
});

test('an account without the API right sees the reason and nothing is switched', async () => {
	await openAssistant();
	await expect(page.getByTestId('assistant-empty')).toBeVisible();
	await picture('empty');
	await choose('api');
	await expect(page.getByTestId('assistant-route-blocked')).toContainText('Für dein Konto nicht freigegeben.');
	await page.getByTestId('chat-input').fill('Was ist offen?');
	await expect(page.getByTestId('chat-send')).toBeDisabled();
	await picture('blocked');
	await openAssistant();
	await expect(page.getByTestId('assistant-route')).toContainText('API');
});

test('the administrator allows the account and releases a project', async () => {
	await page.goto('/settings/admin-claude-api');
	const box = page.getByTestId('assistant-api-account').first();
	await box.check();
	await expect(page.getByTestId('assistant-api-saved')).toContainText('darf jetzt die API nutzen');
	await page.getByTestId('assistant-release').getByRole('checkbox').first().check();
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toBeVisible();
	await picture('admin');
	await box.scrollIntoViewIfNeeded();
	await picture('admin-accounts');
});

test('the chosen way answers, is labelled and stays after a reload', async () => {
	await openAssistant();
	await page.getByTestId('chat-input').fill('Was ist offen?');
	await page.getByTestId('chat-send').click();
	await expect(page.getByTestId('assistant-route-label').last()).toHaveText('Assistent · API', { timeout: 20_000 });
	await picture('api-answer');
	await page.getByTestId('assistant-route').click();
	await expect(page.getByTestId('assistant-route-usage')).toContainText('Diesen Monat');
	await picture('picker');
	await page.keyboard.press('Escape');
	await choose('runner');
	await openAssistant();
	await expect(page.getByTestId('assistant-route')).toContainText('Runner');
});

test('loading and a failed load are shown, not an empty panel', async () => {
	const history = /\/v1\/assistant\/conversations\//;
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(history, async (route) => {
		await held;
		await route.abort();
	});
	await openAssistant();
	await expect(page.getByTestId('assistant-conversation-loading')).toBeVisible();
	await picture('loading');
	release();
	await expect(page.getByTestId('assistant-load-failed')).toBeVisible();
	await picture('load-failed');
	await page.unroute(history);
});

test('a question waiting for the Mac can be asked over the API, the stored choice stays', async () => {
	await openAssistant();
	await page.getByTestId('chat-input').fill('Was braucht mich heute?');
	await page.getByTestId('chat-send').click();
	await expect(page.getByTestId('assistant-ask-api')).toBeVisible();
	await picture('waiting');
	await page.getByTestId('assistant-ask-api').click();
	await expect(page.getByTestId('assistant-route-label').last()).toHaveText('Assistent · API', { timeout: 20_000 });
	await expect(page.getByTestId('assistant-route')).toContainText('Runner');
});

test('the runner answers: working, then the answer names the runner', async ({ baseURL }) => {
	const runner = await apiRequest.newContext({ baseURL });
	const pair = await (await page.request.post('/v1/agents/devices', { ...json, data: { label: 'E2E-Mac' } })).json();
	const { token } = await (await runner.post('/v1/runner/pair', { ...json, data: { code: pair.code } })).json();
	const headers = { ...json.headers, Authorization: `Bearer ${token}` };
	const beat = await runner.post('/v1/runner/voice/heartbeat', { headers, data: { capabilities: ['assistent'] } });
	expect(beat.ok(), await beat.text()).toBeTruthy();
	await openAssistant();
	await page.getByTestId('chat-input').fill('Was ist mit dem Export?');
	await page.getByTestId('chat-send').click();
	let job: { id: string; generation: number } | undefined;
	await expect.poll(async () => {
		const res = await runner.post('/v1/runner/assistant/claim', { headers, data: {} });
		if (res.status() === 200) job = await res.json();
		return res.status();
	}).toBe(200);
	await expect(page.getByTestId('assistant-working')).toBeVisible();
	await picture('writing');
	const done = await runner.post(`/v1/runner/assistant/jobs/${job!.id}/result`, { headers, data: { generation: job!.generation, ok: true, text: 'Die PDF-Ansicht fehlt noch, sonst ist alles fertig.' } });
	expect(done.ok(), await done.text()).toBeTruthy();
	await expect(page.getByTestId('assistant-route-label').last()).toHaveText('Assistent · Runner', { timeout: 20_000 });
	await picture('runner-answer');
	await runner.dispose();
});

test('a failed API call says so and offers the runner', async () => {
	await openAssistant();
	// Saving the choice is slow here: a question sent right after the tap must still go the tapped way.
	await page.route('**/v1/assistant/route', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 2_000));
		await route.continue();
	});
	const saved = page.waitForResponse('**/v1/assistant/route');
	await choose('api');
	await page.getByTestId('chat-input').fill('Ist etwas kaputt?');
	await page.getByTestId('chat-send').click();
	await expect(page.getByTestId('assistant-api-failed')).toBeVisible({ timeout: 30_000 });
	await saved;
	await page.unroute('**/v1/assistant/route');
	await picture('api-failed');
	await choose('runner');
});

test('a project that is not released says so and leads to the release', async () => {
	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Haushalt E2E' } })).json();
	await page.goto(`/project/${project.id}`);
	await page.getByTestId('assistant-toggle').first().click();
	await choose('api');
	await expect(page.getByTestId('assistant-route-blocked')).toContainText('Nichts davon geht an die API.');
	// The earlier failed call is not repeated above the reason.
	await expect(page.getByTestId('assistant-api-failed')).toHaveCount(0);
	await picture('not-released');
	await page.getByTestId('assistant-api-settings').click();
	await expect(page).toHaveURL(/admin-claude-api/);
});

test('at the monthly limit the box says when it works again and leads to the limit', async () => {
	await page.goto('/settings/admin-claude-api');
	await page.getByTestId('assistant-limit').fill('1');
	await page.getByTestId('assistant-save').click();
	await expect(page.getByTestId('assistant-saved')).toContainText('Gespeichert');
	await openAssistant();
	await page.getByTestId('chat-input').fill('Das wird teuer.');
	await page.getByTestId('chat-send').click();
	await expect(page.getByTestId('assistant-route-label').last()).toHaveText('Assistent · API', { timeout: 20_000 });
	await openAssistant();
	await expect(page.getByTestId('assistant-route-blocked')).toContainText('geht es wieder');
	await expect(page.getByTestId('assistant-api-settings')).toHaveText('Limit ändern');
	await picture('limit');
});
