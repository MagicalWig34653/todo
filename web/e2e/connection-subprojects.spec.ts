import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { connect, mcpCall } from './support/oauth';
import { signedInPage } from './support/session';
import { expect, test } from './support/systemprotokolle';

// Card BBD9F607 (ADR 0056): one tick includes the sub-projects of a project, later ones too. A person gives an assistant access
// on the consent page, the assistant reaches a sub-project created afterwards, a deselected one never, and the same tick is
// changed under "Verbundene Apps". Everything is real: registration, PKCE, consent page, token, MCP. Pictures with E2E_SHOT_DIR.
const CALLBACK = 'http://127.0.0.1:59999/callback';
const SHOTS = process.env.E2E_SHOT_DIR;

test.describe.configure({ mode: 'serial' });
let page: Page;
let agent: APIRequestContext;
let token = '';
const ids: Record<string, string> = {};

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	page = await signedInPage(browser, 'Anna Beispiel');
	agent = await playwright.request.newContext({ baseURL: process.env.BACKEND_URL ?? baseURL });
	for (const [name, parent] of [['Praxis Sonnenhof', ''], ['Website', 'Praxis Sonnenhof'], ['Buchhaltung', 'Praxis Sonnenhof'], ['Terminbuch', 'Website'], ['Newsletter', 'Praxis Sonnenhof'], ['Haushalt', '']]) await create(name, parent);
});
test.afterAll(async () => {
	await agent?.dispose();
	await page?.context().close();
});

async function create(name: string, parent = '') {
	const res = await page.request.post('/v1/projects', { data: { name, parentID: parent ? ids[parent] : null } });
	expect(res.ok(), await res.text()).toBeTruthy();
	ids[name] = ((await res.json()) as { id: string }).id;
}

async function openConsent(name: string, scope = 'projects:read tasks:read tasks:write comments:write') {
	const reg = await page.request.post('/oauth/register', { data: { client_name: name, redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' } });
	const { client_id } = (await reg.json()) as { client_id: string };
	const verifier = randomBytes(32).toString('base64url');
	const query = new URLSearchParams({
		response_type: 'code', client_id, redirect_uri: CALLBACK, scope,
		code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
	});
	await page.goto(`/oauth/authorize?${query}`);
	await expect(page.locator('#summary')).toHaveText(scope.includes('projects:write') ? 'Darf nur in Projekten arbeiten, die diese Verbindung selbst anlegt.' : 'Wähle mindestens ein Projekt oder eine Gruppe, dann kannst du den Zugriff erlauben.');
	return async () => {
		let code: string | null = null;
		await page.route(`${CALLBACK}**`, async (route) => {
			code = new URL(route.request().url()).searchParams.get('code');
			await route.fulfill({ contentType: 'text/plain', body: 'OK' });
		});
		await page.getByRole('button', { name: 'Erlauben', exact: true }).click();
		await expect.poll(() => code).toBeTruthy();
		await page.unroute(`${CALLBACK}**`);
		const res = await page.request.post('/oauth/token', { form: { grant_type: 'authorization_code', client_id, code: code!, redirect_uri: CALLBACK, code_verifier: verifier } });
		expect(res.ok(), await res.text()).toBeTruthy();
		return ((await res.json()) as { access_token: string }).access_token;
	};
}

/** Computer, tablet and phone, light and dark; nothing may stick out sideways. */
async function shots(name: string, panel?: Locator) {
	for (const [size, width, height] of [['rechner', 1280, 900], ['tablet', 820, 1180], ['handy', 390, 844]] as const) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(over, `${name} ${size} ${scheme}`).toBeLessThanOrEqual(0);
			if (!SHOTS) continue;
			mkdirSync(SHOTS, { recursive: true });
			const options = { path: `${SHOTS}/${name}-${size}-${scheme}.png`, animations: 'disabled' as const };
			// As high as the content: bars fixed to the lower edge would otherwise cover the middle of the picture.
			await page.setViewportSize({ width, height: panel ? 3000 : await page.evaluate(() => document.documentElement.scrollHeight) });
			await page.evaluate(() => {
				for (const list of document.querySelectorAll('.plist')) list.scrollTop = 0;
				return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
			});
			if (panel) await panel.screenshot(options);
			else await page.screenshot(options);
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 900 });
}

const box = (name: string) => page.getByRole('checkbox', { name, exact: true });
const subs = (name: string) => page.getByRole('checkbox', { name: `mit Unterprojekten ${name}`, exact: true });
const summary = () => page.locator('#summary');
const read = (project: string) => mcpCall(agent, token, 'list_tasks', { projectID: ids[project] });

test('consent page: one tick includes the sub-projects, and one sentence says what applies', async () => {
	const allow = await openConsent('Claude');
	await expect(page.getByRole('button', { name: 'Erlauben', exact: true })).toBeDisabled();
	await shots('zustimmung-leer');
	await expect(subs('Praxis Sonnenhof')).toHaveCount(0);
	await box('Praxis Sonnenhof').check();
	await expect(subs('Praxis Sonnenhof')).toBeChecked();
	await expect(box('Terminbuch')).toBeChecked();
	await expect(summary()).toHaveText('Darf lesen und schreiben in: Praxis Sonnenhof (mit 4 Unterprojekten, künftige eingeschlossen).');
	await shots('zustimmung-mit-unterprojekten');

	await box('Buchhaltung').uncheck();
	await expect(summary()).toHaveText('Darf lesen und schreiben in: Praxis Sonnenhof (mit 3 Unterprojekten, künftige eingeschlossen), außer Buchhaltung.');
	await expect(box('Haushalt')).not.toBeChecked();
	await shots('zustimmung-eines-abgewaehlt');
	token = await allow();
});

test('the assistant reaches a later sub-project without any further step, a deselected one never', async ({ browser }) => {
	for (const name of ['Praxis Sonnenhof', 'Website', 'Terminbuch']) expect((await read(name)).isError, name).toBe(false);
	await create('Praxis-App', 'Website');
	expect((await read('Praxis-App')).isError, 'created after the consent').toBe(false);

	await create('Belege 2026', 'Buchhaltung');
	for (const name of ['Buchhaltung', 'Belege 2026', 'Haushalt']) {
		const answer = await read(name);
		expect(answer.isError, name).toBe(true);
		expect(answer.text, name).toContain('project_not_released');
	}
	const unknown = await mcpCall(agent, token, 'list_tasks', { projectID: '00000000-0000-4000-8000-000000000001' });
	expect(unknown).toEqual({ isError: true, text: 'not_found' });

	// A project of another person: the same answer as for one that does not exist.
	const invitation = await page.request.post('/v1/invitations', { data: {} });
	expect(invitation.ok(), await invitation.text()).toBeTruthy();
	const other = await signedInPage(browser, 'Ben Sommer', ((await invitation.json()) as { token: string }).token);
	const made = await other.request.post('/v1/projects', { data: { name: 'Bens Steuer', parentID: null } });
	expect(made.ok(), await made.text()).toBeTruthy();
	const foreign = await mcpCall(agent, token, 'list_tasks', { projectID: ((await made.json()) as { id: string }).id });
	expect(foreign).toEqual({ isError: true, text: 'not_found' });
	await other.context().close();
});

test('"Verbundene Apps" names the tick, and taking it away ends the access to the sub-projects', async () => {
	await page.goto('/settings/connections');
	const grant = page.getByTestId('oauth-grant').filter({ hasText: 'Claude' });
	await expect(grant.getByTestId('oauth-subprojects')).toHaveText('Mit Unterprojekten, auch künftigen: Praxis Sonnenhof');
	await grant.getByTestId('oauth-edit').click();
	const panel = grant.getByTestId('oauth-edit-panel');
	await expect(panel.getByTestId('oauth-subprojects-suggested')).toHaveCount(0);
	const row = (name: string) => panel.getByTestId(new RegExp(`^oauth-edit-project-${ids[name]}$`, 'i'));
	const tick = panel.getByTestId(new RegExp(`^oauth-edit-subs-${ids['Praxis Sonnenhof']}$`, 'i'));
	await expect(row('Praxis-App')).toBeChecked();
	await expect(row('Buchhaltung')).not.toBeChecked();
	await expect(tick).toBeChecked();
	await shots('verbindung-mit-unterprojekten', panel);
	await tick.uncheck();
	await expect(row('Website')).not.toBeChecked();
	await panel.getByTestId('oauth-edit-save').click();
	await expect(page.getByTestId('oauth-info')).toHaveText('Die Projekte wurden aktualisiert.');
	expect((await read('Praxis Sonnenhof')).isError).toBe(false);
	expect((await read('Website')).text).toContain('project_not_released');
});

test('a connection from before is asked: the tick is suggested and applies only once saved', async () => {
	// Approved without the new field, like every connection before this change.
	const old = await connect(page, 'Altes Werkzeug', [ids['Haushalt']]);
	await create('Garten', 'Haushalt');
	const garden = () => mcpCall(agent, old.token, 'list_tasks', { projectID: ids['Garten'] });
	expect((await garden()).isError).toBe(true);

	await page.goto('/settings/connections');
	const grant = page.getByTestId('oauth-grant').filter({ hasText: 'Altes Werkzeug' });
	await expect(grant.getByTestId('oauth-subprojects')).toHaveCount(0);
	await grant.getByTestId('oauth-edit').click();
	const panel = grant.getByTestId('oauth-edit-panel');
	await expect(panel.getByTestId('oauth-subprojects-suggested')).toBeVisible();
	await expect(panel.getByTestId('oauth-edit-diff-added')).toHaveText(/Garten/);
	await shots('verbindung-vorschlag', panel);
	expect((await garden()).isError, 'a suggestion opens nothing').toBe(true);
	await panel.getByTestId('oauth-edit-save').click();
	await expect(grant.getByTestId('oauth-subprojects')).toHaveText('Mit Unterprojekten, auch künftigen: Haushalt');
	expect((await garden()).isError).toBe(false);
});

test('while the choice is checked and when that fails, nothing can be allowed and the page says why', async () => {
	await openConsent('Claude (zweites Gerät)');
	const allow = page.getByRole('button', { name: 'Erlauben', exact: true });
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/project-selection/preview', async (route) => { await held; await route.continue(); });
	await box('Praxis Sonnenhof').check();
	await expect(summary()).toHaveText('Die Auswahl wird geprüft …');
	await expect(allow).toBeDisabled();
	await shots('zustimmung-wird-geprueft');
	release();
	await expect(allow).toBeEnabled();

	await page.unroute('**/v1/project-selection/preview');
	await page.route('**/v1/project-selection/preview', (route) => route.fulfill({ status: 500, body: '' }));
	await box('Haushalt').check();
	await expect(summary()).toHaveText('Die Auswahl konnte nicht geprüft werden. Lade die Seite neu, bevor du erlaubst.');
	await expect(allow).toBeDisabled();
	await shots('zustimmung-fehler');
	await page.unroute('**/v1/project-selection/preview');
});

test('one sentence, also with projects that are only read and the right to create projects; a long list stays usable', async () => {
	for (let n = 1; n <= 24; n++) await create(`Kundenprojekt ${String(n).padStart(2, '0')}`, n % 6 === 1 ? '' : `Kundenprojekt ${String(n - ((n - 1) % 6)).padStart(2, '0')}`);
	await openConsent('Claude (Büro)', 'projects:read projects:write tasks:read tasks:write');
	for (const name of ['Kundenprojekt 01', 'Kundenprojekt 07', 'Praxis Sonnenhof']) await box(name).check();
	await expect(summary()).toHaveText('Darf lesen und schreiben in: Kundenprojekt 01 (mit 5 Unterprojekten, künftige eingeschlossen); Kundenprojekt 07 (mit 5 Unterprojekten, künftige eingeschlossen); Praxis Sonnenhof (mit 6 Unterprojekten, künftige eingeschlossen); Projekte, die diese Verbindung selbst anlegt.');
	await shots('zustimmung-lange-liste');
});

test('"Verbundene Apps": loading, failing and empty states', async () => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	let fail = false;
	await page.route('**/oauth/grants', async (route) => { if (fail) return route.fulfill({ status: 500, body: '' }); await held; await route.continue(); });
	await page.goto('/settings/connections');
	await expect(page.getByTestId('oauth-loading')).toBeVisible();
	await shots('verbundene-apps-laden', page.getByTestId('bm-list'));
	release();
	await expect(page.getByTestId('oauth-grant').first()).toBeVisible();
	await shots('verbundene-apps', page.getByTestId('bm-list'));
	fail = true;
	await page.reload();
	await expect(page.getByTestId('oauth-load-error')).toBeVisible();
	await shots('verbundene-apps-fehler', page.getByTestId('bm-list'));
	await page.unroute('**/oauth/grants');
	await page.route('**/oauth/grants', (route) => route.fulfill({ json: [] }));
	await page.reload();
	await expect(page.getByText('Keine Anwendung verbunden.')).toBeVisible();
	await shots('verbundene-apps-leer', page.getByTestId('bm-list'));
	await page.unroute('**/oauth/grants');
});
