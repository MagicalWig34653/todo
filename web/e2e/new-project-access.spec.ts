import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcp, type Connection } from './support/oauth';
import { signedInPage } from './support/session';

// Card 72C56880, needs a fresh backend database:
//   npx playwright test e2e/new-project-access.spec.ts --project=chromium   (also --project=webkit)
// Lino: "Ich weiß nicht wo man in der PWA Wächter frei gibt." A new project is shared with Brain and Wächter right in the
// "Projekt anlegen" dialog: one checkbox per own connection. The first time the brain (it holds a mandate) is checked, the
// dialog remembers the last choice, so afterwards it is two clicks ("+" and "Projekt anlegen"). Everything is real: OAuth
// connections, the brain mandate, the dialog; the effect is checked through REST and with the connections' own MCP tokens.
// Screenshots (docs/screenshots/projekt-freigeben/) are written by the Chromium run only.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/projekt-freigeben');
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let page: Page;
let mcpApi: APIRequestContext;
let brain: Connection, waechter: Connection, codex: Connection;
let wohnzimmer = '';

const shoots = () => test.info().project.name === 'chromium';
const has = (ids: readonly string[], id: string) => ids.some((x) => x.toLowerCase() === id.toLowerCase());
const grantProjects = async (c: Connection) =>
	((await (await page.request.get('/oauth/grants')).json()) as { id: string; project_ids: string[] }[]).find((g) => g.id.toLowerCase() === c.grantID.toLowerCase())!.project_ids;
const mandateProjects = async () =>
	((await (await page.request.get('/v1/settings/brain-mandate')).json()) as { mandates: { grantID: string; projectIDs: string[] }[] }).mandates.find(
		(m) => m.grantID.toLowerCase() === brain.grantID.toLowerCase()
	)!.projectIDs;
/** What the connection itself sees through MCP (its own token, no session cookie). */
const seesViaMCP = async (c: Connection, id: string) => JSON.stringify(await mcp(mcpApi, c.token, 'list_projects', {})).toLowerCase().includes(id.toLowerCase());
const projectID = async (name: string) => {
	let id = '';
	await expect
		.poll(async () => {
			const all = (await (await page.request.get('/v1/projects')).json()) as { id: string; name: string }[];
			id = all.find((p) => p.name === name)?.id ?? '';
			return id;
		})
		.not.toBe('');
	return id;
};
/** The account's colour scheme (server preference) plus the system's, as the settings would set it. */
async function look(mode: 'light' | 'dark') {
	const prefs = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { data: { version: 1, appearance: { ...prefs.appearance, colorScheme: mode } } });
	expect(put.ok(), await put.text()).toBeTruthy();
	await page.emulateMedia({ colorScheme: mode });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
}
const dialog = () => page.getByTestId('add-project-dialog');
const box = (c: string) => dialog().getByRole('checkbox', { name: c });

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Freigabe Tester');
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });
	const r = await page.request.post('/v1/projects', { data: { name: 'Wohnzimmer' } });
	expect(r.ok(), await r.text()).toBeTruthy();
	wohnzimmer = ((await r.json()) as { id: string }).id;
	brain = await connect(page, 'Brain (Mac)', [wohnzimmer]);
	waechter = await connect(page, 'Wächter (Mac)', [wohnzimmer]);
	codex = await connect(page, 'Codex', [wohnzimmer]);
	// The mandate also names a project that was deleted afterwards (everyday state; the server refuses to save it again).
	const gone = await page.request.post('/v1/projects', { data: { name: 'Altlast' } });
	expect(gone.ok(), await gone.text()).toBeTruthy();
	const altlast = (await gone.json()) as { id: string };
	const m = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: brain.grantID, projectIDs: [wohnzimmer, altlast.id] } });
	expect(m.ok(), await m.text()).toBeTruthy();
	const del = await page.request.delete(`/v1/projects/${altlast.id}`, { headers: { 'Content-Type': 'application/json' } });
	expect(del.ok(), await del.text()).toBeTruthy();
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('first project: the brain is checked, the person adds the Wächter', async () => {
	await page.goto('/');
	await page.getByTestId('add-project').click();
	await expect(box('Brain (Mac)')).toBeChecked();
	await expect(box('Wächter (Mac)')).not.toBeChecked();
	await expect(box('Codex')).not.toBeChecked();
	await expect(dialog().getByTestId('new-project-access')).toContainText('Brain-Vollmacht');
	if (shoots()) {
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			await look(mode);
			await page.reload();
			await page.getByTestId('add-project').click();
			await expect(box('Brain (Mac)')).toBeVisible();
			expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(mode === 'dark');
			await dialog().getByRole('textbox').fill('Wohnzimmer Lampen');
			await box('Wächter (Mac)').check();
			await expect(box('Wächter (Mac)')).toBeChecked();
			await page.mouse.move(0, 0);
			await dialog().screenshot({ path: `${SHOTS}/dialog-${mode === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
			if (mode === 'light') await page.keyboard.press('Escape');
		}
	} else {
		await dialog().getByRole('textbox').fill('Wohnzimmer Lampen');
		await box('Wächter (Mac)').check();
	}
	await dialog().getByRole('button', { name: 'Projekt anlegen' }).click();
	await expect(dialog()).toBeHidden();
	const lampen = await projectID('Wohnzimmer Lampen');
	// The mandate is saved last, so once it is there everything else is.
	await expect.poll(async () => has(await mandateProjects(), lampen), { message: 'the brain may decide there' }).toBe(true);
	expect(has(await grantProjects(waechter), lampen)).toBe(true);
	expect(has(await grantProjects(brain), lampen)).toBe(true);
	expect(has(await grantProjects(codex), lampen), 'not checked, not shared').toBe(false);
	expect(has(await mandateProjects(), wohnzimmer), 'earlier projects stay').toBe(true);
	expect(await seesViaMCP(waechter, lampen)).toBe(true);
	expect(await seesViaMCP(brain, lampen)).toBe(true);
	expect(await seesViaMCP(codex, lampen)).toBe(false);
	await look('light');
});

test('next project: two clicks share it with Brain and Wächter again', async () => {
	await page.reload();
	await page.getByTestId('add-project').click(); // click 1
	await dialog().getByRole('textbox').fill('Küche Lampen');
	await expect(box('Brain (Mac)')).toBeChecked();
	await expect(box('Wächter (Mac)'), 'the dialog remembers the last choice').toBeChecked();
	await expect(box('Codex')).not.toBeChecked();
	await dialog().getByRole('button', { name: 'Projekt anlegen' }).click(); // click 2
	const kueche = await projectID('Küche Lampen');
	await expect.poll(async () => has(await mandateProjects(), kueche)).toBe(true);
	expect(has(await grantProjects(waechter), kueche)).toBe(true);
	expect(has(await grantProjects(brain), kueche)).toBe(true);
	expect(await seesViaMCP(waechter, kueche)).toBe(true);
	expect(await seesViaMCP(codex, kueche)).toBe(false);
});

test('unchecked: the new project stays private', async () => {
	await page.getByTestId('add-project').click();
	await dialog().getByRole('textbox').fill('Tagebuch');
	await box('Brain (Mac)').uncheck();
	await box('Wächter (Mac)').uncheck();
	await dialog().getByRole('button', { name: 'Projekt anlegen' }).click();
	const tagebuch = await projectID('Tagebuch');
	await expect(dialog()).toBeHidden();
	expect(has(await grantProjects(brain), tagebuch)).toBe(false);
	expect(has(await grantProjects(waechter), tagebuch)).toBe(false);
	expect(has(await mandateProjects(), tagebuch)).toBe(false);
	expect(await seesViaMCP(brain, tagebuch)).toBe(false);
});

test('a connection signed in since the last project starts with its default; the unchecked ones stay unchecked', async () => {
	const neu = await connect(page, 'Brain (neu)', [wohnzimmer]);
	const m = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: neu.grantID, projectIDs: [wohnzimmer] } });
	expect(m.ok(), await m.text()).toBeTruthy();
	await page.reload();
	await page.getByTestId('add-project').click();
	await expect(box('Brain (neu)')).toBeChecked();
	await expect(box('Brain (Mac)')).not.toBeChecked();
	await expect(box('Wächter (Mac)')).not.toBeChecked();
});
