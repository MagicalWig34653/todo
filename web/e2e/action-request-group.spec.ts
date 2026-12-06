import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { connect, mcpCall } from './support/oauth';
import { signedInPage } from './support/session';

// Card 5E80AD8D: an agent flood of similar confirmation requests is ONE row in „Für dich“ (alle bestätigen/ablehnen/ansehen),
// and the agent can withdraw its own open requests (MCP withdraw_action_request). Real backend, real OAuth connection and MCP.
// Needs a fresh database. Screenshots (light/dark, desktop/phone) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
let page: Page;
let agent: APIRequestContext;
let token = '';
const taskIDs: string[] = [];
const requestIDs: string[] = [];

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const tool = (name: string, args: Record<string, unknown>) => mcpCall(agent, token, name, args);
async function ask(taskID: string): Promise<string> {
	const r = await tool('delete_task', { taskID });
	expect(JSON.parse(r.text).error).toBe('confirmation_required');
	return JSON.parse(r.text).actionRequestID as string;
}
const taskTitles = async (projectID: string) => ((await (await page.request.get(`/v1/tasks?projectID=${projectID}`)).json()) as { title: string }[]).map((t) => t.title);
async function shot(name: string) {
	if (!SHOTS) return;
	for (const [size, w, h] of [['desktop', 1280, 800], ['phone', 390, 844]] as const) {
		await page.setViewportSize({ width: w, height: h });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.waitForTimeout(600);
			await page.screenshot({ path: join(SHOTS, `${name}-${size}-${scheme}.png`), animations: 'disabled' });
		}
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ colorScheme: 'light' });
}
let projectID = '';

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Sammel Tester');
	await page.setViewportSize({ width: 1280, height: 800 });
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Brain-Projekt' })).id;
	for (let i = 1; i <= 6; i++) taskIDs.push((await post<{ id: string }>('/v1/tasks', { projectID, title: `Aufgabe ${i}` })).id);
	// tasks:write makes delete_task available; the agent has only its OAuth token, no session.
	token = (await connect(page, 'Brain', [projectID], 'projects:read tasks:read tasks:write')).token;
	agent = await playwright.request.newContext({ baseURL });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('similar requests of one connection are one row; „Ansehen“ lists them', async () => {
	for (const id of taskIDs.slice(0, 4)) requestIDs.push(await ask(id));
	await page.goto('/for-you');
	const group = page.getByTestId('confirm-group');
	await expect(group).toHaveCount(1);
	await expect(group).toContainText('4 gleichartige Anfragen');
	await expect(group).toContainText('Brain');
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	await group.getByTestId('confirm-group-toggle').click();
	await expect(group.getByTestId('confirm-group-items').locator('li')).toHaveCount(4);
	await shot('sammelanfrage');
});

test('the agent withdraws its own requests; the row shrinks and then disappears', async () => {
	const w = await tool('withdraw_action_request', { id: requestIDs[3] });
	expect(JSON.parse(w.text).state).toBe('withdrawn');
	await page.goto('/for-you');
	await expect(page.getByTestId('confirm-group')).toHaveAttribute('data-count', '3');
	await shot('zurueckgezogen-3-von-4');
	for (const id of requestIDs.slice(1, 3)) expect(JSON.parse((await tool('withdraw_action_request', { id })).text).state).toBe('withdrawn');
	await page.goto('/for-you');
	// One open request is no collective row any more, but a normal card.
	await expect(page.getByTestId('confirm-group')).toHaveCount(0);
	await expect(page.getByTestId('confirm-card')).toHaveCount(1);
	const last = await tool('withdraw_action_request', { id: requestIDs[0] });
	expect(JSON.parse(last.text).state).toBe('withdrawn');
	await page.goto('/for-you');
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	await expect(page.getByTestId('confirm-group')).toHaveCount(0);
	// A decided request cannot be withdrawn; nothing was deleted by all this.
	expect((await taskTitles(projectID)).length).toBe(6);
});

test('alle ablehnen: one tap, nothing is deleted', async () => {
	const ids = [];
	for (const id of taskIDs.slice(0, 3)) ids.push(await ask(id));
	await page.goto('/for-you');
	const group = page.getByTestId('confirm-group');
	await expect(group).toHaveAttribute('data-count', '3');
	await group.getByRole('button', { name: 'Alle 3 ablehnen' }).click();
	await expect(group.getByTestId('confirm-group-outcome')).toContainText('3 abgelehnt');
	expect((await taskTitles(projectID)).length).toBe(6);
	const late = await tool('withdraw_action_request', { id: ids[0] });
	expect(late.isError).toBe(true);
	expect(late.text).toBe('not_pending');
});

test('alle bestätigen asks for one tick and then runs every request', async () => {
	for (const id of taskIDs.slice(0, 3)) await ask(id);
	await page.goto('/for-you');
	const group = page.getByTestId('confirm-group');
	await expect(group).toHaveAttribute('data-count', '3');
	await group.getByRole('button', { name: 'Alle 3 bestätigen' }).click();
	const run = group.getByTestId('confirm-group-run');
	await expect(run).toBeDisabled();
	await group.getByTestId('confirm-group-understood').click();
	await expect(run).toBeEnabled();
	await shot('alle-bestaetigen-schritt');
	await run.click();
	await expect(group.getByTestId('confirm-group-outcome')).toContainText('3 ausgeführt');
	expect(await taskTitles(projectID)).toEqual(['Aufgabe 4', 'Aufgabe 5', 'Aufgabe 6']);
	await shot('alle-bestaetigt');
});
