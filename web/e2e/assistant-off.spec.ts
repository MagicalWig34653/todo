import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Without an Anthropic API key everything stays as before (ADR 0049, card A3402FAD): no server answer in the card chat and the
// usage panel names the missing key. Runs against any fresh backend WITHOUT ANTHROPIC_API_KEY (the default CI and web-check setup).
// Even a released project changes nothing then.
const json = { headers: { 'Content-Type': 'application/json' } };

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
	await expect(page.getByTestId('assistant-state')).toContainText('kein API-Schlüssel');
	await expect(page.getByTestId('assistant-usage')).toHaveAttribute('data-tone', 'off');
	await page.getByTestId('srv-input-assistant.projects').fill(project.id);
	await page.getByTestId('srv-save').click();
	await page.reload();
	await expect(page.getByTestId('assistant-state')).toContainText('kein API-Schlüssel');

	await page.goto(`/for-you?card=task:${task.id}`);
	const dialog = page.getByTestId('card-dialog');
	await dialog.getByPlaceholder('Nachricht schreiben').fill('Wie ist der Stand?');
	await dialog.getByTestId('comment-send').click();
	await expect(dialog.getByText('Wie ist der Stand?')).toBeVisible();
	await page.waitForTimeout(3000);
	const list: { authorKind: string }[] = await (await page.request.get(`/v1/tasks/${task.id}/comments`)).json();
	expect(list.map((c) => c.authorKind)).toEqual(['person']);
	const status = await (await page.request.get('/v1/admin/assistant')).json();
	expect(status).toMatchObject({ enabled: false, keyConfigured: false, reason: 'no_key', answered: 0, forwarded: 0 });
});
