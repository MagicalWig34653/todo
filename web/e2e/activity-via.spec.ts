import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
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

// ADR 0046 (card D2C92F5A): what an agent did through MCP carries a small agent symbol on the card and on the activity
// entry; what the person did in the browser does not. Real backend, real OAuth connection, real MCP calls.
// Needs a fresh database. Screenshots (light and dark) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
const CONNECTION = 'Claude Code auf dem Mac';

// Soft symbol checks keep the order intact: one run shows every missing place and still takes all pictures.
test.describe.configure({ mode: 'serial' });
let page: Page;
const ids = { project: '', own: '', agent: '' };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function shot(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		// The scheme switch starts colour transitions; the picture is only true after they have ended.
		await settleVisuals(page);
		await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`), animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Kanal Tester');
	await page.setViewportSize({ width: 1280, height: 800 });
	ids.project = (await post<{ id: string }>('/v1/projects', { name: 'Kanalprojekt' })).id;
	ids.own = (await post<{ id: string }>('/v1/tasks', { projectID: ids.project, title: 'Selbst angelegt' })).id;
	const connection = await connect(page, CONNECTION, [ids.project]);
	// A request context without the session cookie: the agent only has its OAuth token.
	const agent = await playwright.request.newContext({ baseURL });
	const created = await mcp(agent, connection.token, 'create_task', { projectID: ids.project, title: 'Vom Agenten angelegt' });
	ids.agent = created.id as string;
	expect(created.createdVia).toBe('mcp');
	await mcp(agent, connection.token, 'update_task', { id: ids.own, version: 1, description: 'Vom Agenten ergänzt' });
	await agent.dispose();
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the API says which channel it was', async () => {
	const feed = (await (await page.request.get(`/v1/activity?projectID=${ids.project}`)).json()) as {
		items: { taskID?: string; kind: string; via?: string; viaName?: string }[];
	};
	const entry = (taskID: string, kind: string) => feed.items.find((i) => i.taskID?.toLowerCase() === taskID.toLowerCase() && i.kind === kind);
	expect(entry(ids.own, 'task.created')?.via).toBe('web');
	expect(entry(ids.own, 'task.updated')).toMatchObject({ via: 'mcp', viaName: CONNECTION });
	expect(entry(ids.agent, 'task.created')).toMatchObject({ via: 'mcp', viaName: CONNECTION });
});

test('the agent symbol sits on the card the agent created, in list, board and card window', async () => {
	const row = (id: string, title: string) => page.getByTestId(id).filter({ hasText: title });
	for (const [view, id] of [['list', 'task-item'], ['board', 'board-card']]) {
		await page.goto(`/project/${ids.project}/${view}`);
		await expect(row(id, 'Vom Agenten angelegt')).toBeVisible();
		await expect(row(id, 'Selbst angelegt')).toBeVisible();
		await shot(view);
		const symbol = row(id, 'Vom Agenten angelegt').getByTestId('via-agent');
		await expect.soft(symbol).toBeVisible();
		await expect.soft(symbol).toHaveAccessibleName(`Von einem Agenten angelegt (${CONNECTION})`);
		await expect.soft(row(id, 'Selbst angelegt').getByTestId('via-agent')).toHaveCount(0);
	}

	await page.goto(`/project/${ids.project}?card=task:${ids.agent}`);
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog.getByTestId('card-tabpanel')).toBeVisible();
	await dialog.getByTestId('card-updated').scrollIntoViewIfNeeded();
	await shot('karte-agent');
	await expect.soft(dialog.getByTestId('card-created-via')).toContainText(CONNECTION);
	await page.goto(`/project/${ids.project}?card=task:${ids.own}`);
	await expect(dialog.getByTestId('card-tabpanel')).toBeVisible();
	await expect.soft(dialog.getByTestId('card-created-via')).toHaveCount(0);
});

test('activity entries of the agent carry the symbol, entries of the person do not', async () => {
	await page.goto('/activity');
	const item = (title: string, kind: string) => page.locator(`[data-testid="feed-item"][data-kind="${kind}"]`).filter({ hasText: title });
	await expect(item('Selbst angelegt', 'task.created')).toBeVisible();
	await expect(item('Vom Agenten angelegt', 'task.created')).toBeVisible();
	await shot('aktivitaet');
	await expect.soft(item('Vom Agenten angelegt', 'task.created').getByTestId('via-agent')).toHaveAccessibleName(`Über einen Agenten (${CONNECTION})`);
	await expect.soft(item('Selbst angelegt', 'task.updated').getByTestId('via-agent')).toBeVisible();
	await expect.soft(item('Selbst angelegt', 'task.created').getByTestId('via-agent')).toHaveCount(0);

	// The timeline inside the card.
	await page.goto(`/project/${ids.project}?card=task:${ids.own}`);
	const dialog = page.getByTestId('card-dialog');
	await dialog.getByRole('tab', { name: 'Verlauf' }).click();
	const timeline = dialog.getByTestId('card-activity-all');
	const rows = timeline.getByTestId('activity');
	await expect(rows).toHaveCount(2);
	await timeline.scrollIntoViewIfNeeded();
	await shot('karte-verlauf');
	await expect.soft(rows.getByTestId('via-agent')).toHaveCount(1);
});
