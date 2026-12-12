import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { connect, mcp as mcpTool, type Connection } from './support/oauth';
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

// Needs a fresh backend database (first account via the bootstrap token):
//   npx playwright test e2e/brain-mandate-auto.spec.ts --project=chromium
// Card 23CF1A21: "Neue Projekte automatisch aufnehmen". The person switches it on while granting the mandate, a project made
// in the app and one made by the connection over MCP join by themselves (audit with reason), excluded projects and anything
// below them never, the switch and every project can be taken back in the UI, no MCP tool can change the switch.
// Screenshots (docs/screenshots/vollmacht-auto/) are written by the Chromium run only.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/vollmacht-auto');
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let page: Page;
let mcpApi: APIRequestContext;
let brain: Connection;
const json = { headers: { 'Content-Type': 'application/json' } };
const ids: Record<string, string> = {};
const NAME = 'Brain-Verbindung';
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

interface Mandate { grantID: string; projectIDs: string[]; explicitProjectIDs: string[]; autoIncludeNewProjects: boolean; active: boolean }
const mandate = async () => (((await (await page.request.get('/v1/settings/brain-mandate')).json()) as { mandates: Mandate[] }).mandates)[0];
const has = (m: Mandate, id: string) => m.explicitProjectIDs.some((x) => same(x, id));
const audit = async () => ((await (await page.request.get('/v1/settings/brain-mandate/audit')).json()) as { items: { kind: string; quote: string; projectID: string }[] }).items;
async function make(name: string, parentID?: string): Promise<string> {
	const r = await page.request.post('/v1/projects', { ...json, data: { name, ...(parentID ? { parentID } : {}) } });
	expect(r.ok(), await r.text()).toBeTruthy();
	return ((await r.json()) as { id: string }).id;
}
async function openPage() {
	await page.goto('/settings/brain-mandate');
	await expect(page.getByTestId('bm-list')).toBeVisible({ timeout: 20_000 });
}
async function shot(name: string) {
	if (test.info().project.name !== 'chromium') return;
	const { width, height } = page.viewportSize()!;
	await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
	await page.setViewportSize({ width, height: 2600 });
	await settleVisuals(page);
	const bottom = await page.evaluate(() => Math.max(...['bm-list', 'bm-form-card', 'bm-audit'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().bottom ?? 0)));
	await page.setViewportSize({ width, height: Math.ceil(bottom) + (width < 600 ? 110 : 40) });
	await settleVisuals(page);
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
	await page.setViewportSize({ width, height });
}
async function theme(mode: 'dark' | 'light') {
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	await page.emulateMedia({ colorScheme: mode });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
	await page.reload();
	await expect(page.getByTestId('bm-list')).toBeVisible({ timeout: 20_000 });
	expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(mode === 'dark');
}
async function looks(name: string) {
	for (const mode of ['light', 'dark'] as const) {
		for (const [size, w, h] of [['desktop', 1280, 900], ['mobil', 390, 844]] as const) {
			await page.setViewportSize({ width: w, height: h });
			await theme(mode);
			const o = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
			expect(o.doc, `${name} ${size} ${mode}: horizontal overflow`).toBeLessThanOrEqual(o.inner);
			await shot(`${size}-${mode === 'light' ? 'hell' : 'dunkel'}-${name}`);
		}
	}
	await theme('light');
	await page.setViewportSize({ width: 1280, height: 900 });
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Auto Tester');
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });
	for (const n of ['Heizung', 'FISI', 'Privat']) ids[n] = await make(n);
	brain = await connect(page, NAME, [ids.Heizung, ids.FISI, ids.Privat], 'projects:read projects:write tasks:read tasks:write comments:write');
	await page.setViewportSize({ width: 1280, height: 900 });
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('(a) granting the mandate offers the switch, on by default, and saves it', async () => {
	await openPage();
	await page.getByRole('switch', { name: `Vollmacht für „${NAME}“` }).click();
	await expect(page.getByTestId('bm-form')).toBeVisible();
	await expect(page.getByTestId('bm-form-auto-switch')).toBeChecked();
	await page.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Heizung' }).check();
	await shot('desktop-hell-erteilen');
	await page.getByTestId('bm-save').click();
	await expect(page.getByTestId('bm-message')).toContainText('Vollmacht');
	const m = await mandate();
	expect(m.autoIncludeNewProjects).toBe(true);
	await expect(page.getByTestId('bm-auto-switch')).toBeChecked();
	// Befund 1/6/7: one clear sentence for this state, and it names the case of a mandate with only chosen projects.
	const hint = page.locator('[id^="bm-auto-hint-"]');
	await expect(hint).toContainText('Neue Projekte kommen von selbst dazu');
	await expect(hint).toContainText('auch wenn die Vollmacht nur gewählte Projekte enthält');
	await expect(hint).not.toContainText('nicht von selbst');
	await looks('aufnahme-an');
});

test('(b) a project made in the app and one made over MCP join by themselves, the protocol names the reason', async () => {
	ids.NeuApp = await make('Neu aus der App');
	const made = await mcpTool(mcpApi, brain.token, 'create_project', { name: 'Neu vom Agenten' });
	ids.NeuAgent = ((made.project as { id: string }).id);
	const m = await mandate();
	expect(has(m, ids.NeuApp)).toBe(true);
	expect(has(m, ids.NeuAgent)).toBe(true);
	const rows = (await audit()).filter((a) => a.kind === 'mandate.project_auto_added');
	expect(rows).toHaveLength(2);
	for (const r of rows) expect(r.quote.toLowerCase()).toContain('automatisch');
	await openPage();
	await expect(page.getByTestId('bm-audit')).toContainText('Neues Projekt automatisch aufgenommen');
	await expect(page.getByTestId('bm-audit')).toContainText('Neu vom Agenten');
	// Abnahme f-dfa0a4ec Befund 5: the person made the project in the app, so the protocol says so and does not credit the connection.
	const appRow = page.getByTestId('bm-audit-item').filter({ hasText: 'von dir in der App angelegt' });
	await expect(appRow).toHaveCount(1);
	await expect(appRow.getByTestId('bm-audit-via')).toHaveText(`Vollmacht der Verbindung „${NAME}“`);
	await expect(appRow).not.toContainText('ausgeführt von');
	await expect(page.getByTestId('bm-audit-item').filter({ hasText: 'von einem Agenten per MCP angelegt' })).toHaveCount(1);
	await looks('protokoll-aufnahme');
});

test('(c) excluded projects and everything below an uncovered project stay out', async () => {
	// The person excludes FISI and Privat (rule "all except"), like the real exclusions of Kubus-Org, besserlaechler, FISI, Privat.
	const put = await page.request.put('/v1/settings/brain-mandate', {
		...json, data: { grantID: brain.grantID, projectIDs: [], selection: { mode: 'all_except', excludedProjectIDs: [ids.FISI, ids.Privat] } }
	});
	expect(put.ok(), await put.text()).toBeTruthy();
	const under = await make('Unter FISI', ids.FISI);
	const underPrivat = await make('Unter Privat', ids.Privat);
	const viaAgent = await mcpTool(mcpApi, brain.token, 'create_project', { name: 'Agent unter Privat', parentID: ids.Privat }).catch(() => null);
	const free = await make('Frei');
	const m = await mandate();
	expect(has(m, under)).toBe(false);
	expect(has(m, underPrivat)).toBe(false);
	if (viaAgent) expect(has(m, (viaAgent.project as { id: string }).id)).toBe(false);
	expect(has(m, free)).toBe(true);
	expect(m.projectIDs.some((x) => same(x, ids.FISI) || same(x, ids.Privat))).toBe(false);
});

test('(d) a project can be deselected in the UI and does not come back', async () => {
	// Back to a plain list without the new project from the app.
	const put = await page.request.put('/v1/settings/brain-mandate', { ...json, data: { grantID: brain.grantID, projectIDs: [ids.Heizung, ids.NeuAgent] } });
	expect(put.ok()).toBeTruthy();
	await openPage();
	await page.getByRole('button', { name: `Vollmacht-Umfang von „${NAME}“ ändern` }).click();
	const box = page.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Neu vom Agenten' });
	await expect(box).toBeChecked();
	await box.uncheck();
	await page.getByTestId('bm-save').click();
	await page.getByTestId('bm-confirm-go').click();
	await expect(page.getByTestId('bm-message')).toContainText('Vollmacht');
	const m = await mandate();
	expect(has(m, ids.NeuAgent)).toBe(false);
	expect(m.autoIncludeNewProjects).toBe(true);
});

test('(e) switching it off in the UI stops the intake; no MCP tool can change the switch', async () => {
	await openPage();
	await page.getByTestId('bm-auto-switch').uncheck();
	await expect(page.getByTestId('bm-message')).toContainText('nicht mehr automatisch');
	expect((await mandate()).autoIncludeNewProjects).toBe(false);
	const later = await make('Nach dem Ausschalten');
	expect(has(await mandate(), later)).toBe(false);
	const offHint = page.locator('[id^="bm-auto-hint-"]');
	await expect(offHint).toContainText('Neue Projekte kommen nicht von selbst dazu');
	await expect(offHint).not.toContainText('kommen von selbst dazu');
	await looks('aufnahme-aus');
	// The connection cannot turn it on: no tool, and the settings endpoint refuses its token.
	const tools = await mcpApi.post('/mcp', { headers: { Authorization: `Bearer ${brain.token}`, 'Content-Type': 'application/json' }, data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
	const names = (((await tools.json()) as { result: { tools: { name: string }[] } }).result.tools).map((t) => t.name);
	expect(names.filter((n) => /mandate|vollmacht|auto_include/i.test(n))).toEqual([]);
	const viaToken = await mcpApi.put('/v1/settings/brain-mandate', { headers: { Authorization: `Bearer ${brain.token}`, 'Content-Type': 'application/json' }, data: { grantID: brain.grantID, projectIDs: [ids.Heizung], autoIncludeNewProjects: true } });
	expect([401, 403]).toContain(viaToken.status());
	expect((await mandate()).autoIncludeNewProjects).toBe(false);
});
