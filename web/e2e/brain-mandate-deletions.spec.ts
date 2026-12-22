import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcpCall, type Connection } from './support/oauth';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Needs a fresh backend database (first account via the bootstrap token):
//   npx playwright test e2e/brain-mandate-deletions.spec.ts --project=chromium
// Card 0843D13A: the switch "Löschanträge" of a mandate. Off by default; the person turns it on with the keyboard, it survives a
// reload, the server really lets the connection list/decide deletion requests only while it is on, the protocol names every
// change, and the connection's own token cannot flip it. Screenshots (docs/screenshots/vollmacht-loeschantraege/) come from the
// Chromium run only.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/vollmacht-loeschantraege');
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let page: Page;
let mcpApi: APIRequestContext;
let brain: Connection;
const json = { headers: { 'Content-Type': 'application/json' } };
const NAME = 'Brain-Verbindung';
let project = '';

interface Mandate { grantID: string; allowDeletionRequests: boolean; active: boolean }
const mandate = async () => (((await (await page.request.get('/v1/settings/brain-mandate')).json()) as { mandates: Mandate[] }).mandates)[0];
const audit = async () => ((await (await page.request.get('/v1/settings/brain-mandate/audit')).json()) as { items: { kind: string; quote: string }[] }).items;
const listing = () => mcpCall(mcpApi, brain.token, 'list_deletion_requests', {});
const switchBox = () => page.getByRole('checkbox', { name: `Löschanträge für „${NAME}“` });

async function openPage() {
	await page.goto('/settings/brain-mandate');
	await expect(page.getByTestId('bm-list')).toBeVisible({ timeout: 20_000 });
}
async function shot(name: string) {
	if (test.info().project.name !== 'chromium') return;
	const { width, height } = page.viewportSize()!;
	await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
	await page.setViewportSize({ width, height: 2600 });
	await waitForStableVisuals(page);
	// An inner scroll container may still be scrolled from the focus change: measure from the top.
	await page.evaluate(() => document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }));
	const bottom = await page.evaluate(() => Math.max(...['bm-list', 'bm-form-card', 'bm-audit'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().bottom ?? 0)));
	await page.setViewportSize({ width, height: Math.ceil(bottom) + (width < 600 ? 110 : 40) });
	await waitForStableVisuals(page);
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
			await expect(switchBox()).toBeVisible();
			// The protocol loads after the list: wait for its entries (or its empty note) so the picture shows it.
			await expect(page.locator('[data-testid="bm-audit-item"], [data-testid="bm-audit-empty"]').first()).toBeVisible();
			await shot(`${size}-${mode === 'light' ? 'hell' : 'dunkel'}-${name}`);
		}
	}
	await theme('light');
	await page.setViewportSize({ width: 1280, height: 900 });
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Loesch Tester');
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });
	const made = await page.request.post('/v1/projects', { ...json, data: { name: 'Heizung' } });
	expect(made.ok(), await made.text()).toBeTruthy();
	project = ((await made.json()) as { id: string }).id;
	brain = await connect(page, NAME, [project], 'projects:read tasks:read tasks:write comments:write attachments:read attachments:write');
	await page.setViewportSize({ width: 1280, height: 900 });
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('(a) a new mandate starts with the switch off, explained in plain words, and the server refuses the connection', async () => {
	await openPage();
	await page.getByRole('switch', { name: `Vollmacht für „${NAME}“` }).click();
	await page.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Heizung' }).check();
	await page.getByTestId('bm-save').click();
	await expect(page.getByTestId('bm-message')).toContainText('Vollmacht');
	expect((await mandate()).allowDeletionRequests).toBe(false);
	await expect(switchBox()).not.toBeChecked();
	const hint = page.getByTestId('bm-deletions').locator('[id^="bm-deletions-hint-"]');
	await expect(hint).toContainText('Die Vollmacht darf keine Löschanträge entscheiden');
	await expect(hint).toContainText('Anhänge, Kommentare und Kriterien');
	await expect(page.getByTestId('bm-deletions')).toContainText('Löschanträge');
	// The switch is separate from the other rights: the other switch is untouched and still named for its own purpose.
	await expect(page.getByTestId('bm-auto-switch')).toBeVisible();
	const refused = await listing();
	expect(refused.isError, refused.text).toBe(true);
	expect(refused.text).toContain('deletion_requests_not_allowed');
	await looks('loeschantraege-aus');
});

test('(b) the keyboard turns it on, it stays after a reload, and now the server answers the connection', async () => {
	await openPage();
	await switchBox().focus();
	await expect(switchBox()).toBeFocused();
	await page.keyboard.press('Space');
	await expect(page.getByTestId('bm-message')).toContainText('darf jetzt Löschanträge');
	expect((await mandate()).allowDeletionRequests).toBe(true);
	await page.reload();
	await expect(page.getByTestId('bm-list')).toBeVisible({ timeout: 20_000 });
	await expect(switchBox()).toBeChecked();
	const hint = page.getByTestId('bm-deletions').locator('[id^="bm-deletions-hint-"]');
	await expect(hint).toContainText('bestätigen oder ablehnen');
	await expect(hint).toContainText('keine eigenen Anträge');
	const ok = await listing();
	expect(ok.isError, ok.text).toBe(false);
	expect(JSON.parse(ok.text)).toHaveProperty('bundles');
	// The protocol of the mandate shows the change, in plain words, without a project or a quote of the connection.
	const row = page.getByTestId('bm-audit-item').filter({ hasText: 'Löschanträge erlaubt' });
	await expect(row).toHaveCount(1);
	await expect(row).toContainText('Erlaubt von dir in der App');
	await expect(row.getByTestId('bm-audit-via')).toHaveText(`Vollmacht der Verbindung „${NAME}“`);
	await expect(row.getByTestId('bm-audit-project')).toHaveCount(0);
	await looks('loeschantraege-an');
});

test('(c) switching it off again closes the way at once and is in the protocol', async () => {
	await openPage();
	await switchBox().uncheck();
	await expect(page.getByTestId('bm-message')).toContainText('darf keine Löschanträge mehr');
	await page.reload();
	await expect(page.getByTestId('bm-list')).toBeVisible({ timeout: 20_000 });
	await expect(switchBox()).not.toBeChecked();
	expect((await mandate()).allowDeletionRequests).toBe(false);
	const refused = await listing();
	expect(refused.isError && refused.text.includes('deletion_requests_not_allowed'), refused.text).toBe(true);
	await expect(page.getByTestId('bm-audit-item').filter({ hasText: 'Löschanträge gesperrt' })).toHaveCount(1);
	const kinds = (await audit()).map((a) => a.kind);
	expect(kinds).toContain('mandate.deletions_allowed');
	expect(kinds).toContain('mandate.deletions_blocked');
});

test('(d) the connection cannot turn the switch on itself', async () => {
	const viaToken = await mcpApi.put('/v1/settings/brain-mandate', {
		headers: { Authorization: `Bearer ${brain.token}`, 'Content-Type': 'application/json' },
		data: { grantID: brain.grantID, projectIDs: [project], allowDeletionRequests: true }
	});
	expect([401, 403]).toContain(viaToken.status());
	expect((await mandate()).allowDeletionRequests).toBe(false);
	const tools = await mcpApi.post('/mcp', { headers: { Authorization: `Bearer ${brain.token}`, 'Content-Type': 'application/json' }, data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} } });
	const names = (((await tools.json()) as { result: { tools: { name: string }[] } }).result.tools).map((t) => t.name);
	expect(names.filter((n) => /mandate|vollmacht|allow_deletion/i.test(n))).toEqual([]);
});
