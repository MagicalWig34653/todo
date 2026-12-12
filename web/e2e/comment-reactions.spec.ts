import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { connect, mcp } from './support/oauth';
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

// Card 8727B0D2: a pure receipt is a small mark on the message (arrived, passed on, working, done), not a reply. Real backend,
// real OAuth connection, real MCP calls (react_to_comment); the person reacts in the browser. Marks sit under the message in the
// card chat, the chat of a question and the chat of a review. Needs a fresh database. Pictures (390 and 1280 px, light and dark) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };

test.describe.configure({ mode: 'serial' });
let page: Page;
let agentToken = '';
let agentApi: APIRequestContext;
const ids = { project: '', task: '', cardMessage: '', questionMessage: '', reviewMessage: '' };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function shot(name: string, focus?: Locator) {
	if (!SHOTS) return;
	for (const [width, height] of [[390, 844], [1280, 900]]) {
		await page.setViewportSize({ width, height });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await focus?.scrollIntoViewIfNeeded();
			await settleVisuals(page);
			await page.screenshot({ path: join(SHOTS, `${name}-${width}-${scheme}.png`), animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 900 });
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Reaktions Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	ids.project = (await post<{ id: string }>('/v1/projects', { name: 'Reaktionsprojekt' })).id;
	ids.task = (await post<{ id: string }>('/v1/tasks', { projectID: ids.project, title: 'Chat mit Reaktionen' })).id;
	agentToken = (await connect(page, 'Claude Code auf dem Mac', [ids.project])).token;
	agentApi = await playwright.request.newContext({ baseURL });
	const question = await mcp(agentApi, agentToken, 'ask_question', { taskID: ids.task, prompt: 'Passkey zuerst?', options: ['Ja', 'Nein'] });
	const review = await mcp(agentApi, agentToken, 'request_review', { taskID: ids.task, summary: 'Chat fertig' });
	ids.cardMessage = (await post<{ id: string }>(`/v1/tasks/${ids.task}/comments`, { body: 'Kannst du das heute noch machen?' })).id;
	ids.questionMessage = (await post<{ id: string }>(`/v1/tasks/${ids.task}/comments`, { body: 'Eher Ja, aber erst nach dem Umbau.', questionID: question.id })).id;
	ids.reviewMessage = (await post<{ id: string }>(`/v1/tasks/${ids.task}/comments`, { body: 'Sieht gut aus, ein Detail noch.', reviewID: review.id })).id;
});
test.afterAll(async () => {
	await agentApi?.dispose();
	await page?.context().close();
});

test('an agent reacts instead of replying; the marks show in all three chats with a tooltip', async () => {
	const reactions = [
		[ids.cardMessage, 'forwarded', 'Vaty'],
		[ids.questionMessage, 'working', undefined],
		[ids.reviewMessage, 'done', undefined]
	] as const;
	for (const [commentID, reaction, note] of reactions) {
		const r = await mcp(agentApi, agentToken, 'react_to_comment', { commentID, reaction, agentName: 'claude-code@mac', ...(note ? { note } : {}) });
		expect(Array.isArray(r) || typeof r === 'object').toBe(true);
	}
	const list = (await (await page.request.get(`/v1/tasks/${ids.task}/comments`)).json()) as { authorKind: string }[];
	expect(list.filter((c) => c.authorKind === 'agent'), 'a reaction is no message').toHaveLength(0);

	await page.goto(`/project/${ids.project}?card=task:${ids.task}`);
	const marks = page.locator('[data-testid="reaction"]');
	await expect(marks).toHaveCount(3);
	await expect(page.locator('[data-testid="reaction"][data-kind="forwarded"]')).toHaveAttribute('title', 'Weitergegeben an Vaty (claude-code@mac)');
	await expect(page.locator('[data-testid="reaction"][data-kind="working"]')).toHaveAttribute('title', 'Wird bearbeitet (claude-code@mac)');
	await expect(page.locator('[data-testid="reaction"][data-kind="done"]')).toHaveAttribute('title', 'Erledigt (claude-code@mac)');
});

test('the person marks their own message and takes it back', async () => {
	await page.goto(`/project/${ids.project}?card=task:${ids.task}`);
	const mine = page.locator('[data-testid="comment"]', { hasText: 'Kannst du das heute noch machen?' });
	await mine.getByTestId('reaction-add').click();
	await mine.locator('[data-testid="reaction-pick"][data-kind="received"]').click();
	await expect(mine.locator('[data-testid="reaction"][data-kind="received"]')).toHaveAttribute('title', 'Angekommen (Reaktions Tester)');
	await shot('chat-reactions-card', mine);
	await shot('chat-reactions-question', page.locator('[data-testid="comment"]', { hasText: 'Eher Ja' }));
	await shot('chat-reactions-review', page.locator('[data-testid="comment"]', { hasText: 'ein Detail noch' }));
	await mine.locator('[data-testid="reaction"][data-kind="received"]').click();
	await expect(mine.locator('[data-testid="reaction"][data-kind="received"]')).toHaveCount(0);
	const after = (await (await page.request.get(`/v1/tasks/${ids.task}/comments`)).json()) as { id: string; reactions?: { kind: string }[] }[];
	expect(after.find((c) => c.id === ids.cardMessage)?.reactions?.map((r) => r.kind)).toEqual(['forwarded']);
});
