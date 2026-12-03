import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { connect, mcp, mcpCall, type Connection } from './support/oauth';
import { signedInPage } from './support/session';

// Card 5DE65616 (ADR 0032 addendum 3.12.2026), needs a fresh backend database (CI: scripts/e2e-ci.sh, Chromium, Firefox, WebKit):
//   scripts/web-check.sh connection-requests   (Chromium; WebKit: E2E_BASE_URL=… npx playwright test e2e/connection-requests.spec.ts --project=webkit)
// Real backend, real MCP calls: setup scripts left two connections "Wächter (Mac)". The person sees them marked as duplicates;
// the brain (with mandate) ends the duplicate, asks to sign the watcher in again with the project "Newsletter", the person
// confirms with one tap in "Verbundene Apps", the same connection is renewed (no new one) and the service collects its
// tokens with the device code. Screenshots (docs/screenshots/verbindungsantrag/) are written by the Chromium run only.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/verbindungsantrag');
const BRAIN_SCOPES = 'projects:read projects:write tasks:read tasks:write comments:write';
const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code';
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let page: Page;
let api: APIRequestContext;
let heizung = '', newsletter = '';
let brain: Connection, watcher: Connection, twin: Connection;
let device = '', client = '';

async function shot(name: string) {
	if (test.info().project.name !== 'chromium') return;
	mkdirSync(SHOTS, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(600);
		await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`), animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

async function poll(): Promise<{ status: number; body: Record<string, unknown> }> {
	const r = await api.post('/oauth/token', { form: { grant_type: DEVICE, client_id: client, device_code: device } });
	return { status: r.status(), body: (await r.json()) as Record<string, unknown> };
}

async function openConnections() {
	await page.goto('/settings/verbindungen');
	await expect(page.getByTestId('oauth-grants')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Lino');
	await page.setViewportSize({ width: 1280, height: 900 });
	api = await request.newContext({ baseURL: test.info().project.use.baseURL });
	const make = async (name: string) => {
		const r = await page.request.post('/v1/projects', { data: { name } });
		expect(r.ok(), await r.text()).toBeTruthy();
		return ((await r.json()) as { id: string }).id;
	};
	heizung = await make('Heizung');
	newsletter = await make('Newsletter');
	brain = await connect(page, 'Brain', [heizung], BRAIN_SCOPES);
	watcher = await connect(page, 'Wächter (Mac)', [heizung]);
	twin = await connect(page, 'Wächter (Mac)', [heizung]);
	const m = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: brain.grantID, projectIDs: [heizung, newsletter] } });
	expect(m.ok(), await m.text()).toBeTruthy();
});
test.afterAll(async () => {
	await api?.dispose();
	await page?.context().close();
});

test('duplicates are marked and the brain cannot guess which one to renew', async () => {
	const ambiguous = await mcpCall(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', quote: 'Lino: melde den Wächter neu an' });
	expect(ambiguous).toEqual({ isError: true, text: 'connection_ambiguous' });
	await openConnections();
	await expect(page.getByTestId('oauth-duplicate')).toHaveCount(2);
	await shot('1-dubletten');

	const revoked = await mcp(api, brain.token, 'revoke_connection', { grantID: twin.grantID, quote: 'Lino: räum die doppelten Wächter auf' });
	expect(revoked.revoked).toBe(true);
	await openConnections();
	await expect(page.getByTestId('oauth-duplicate')).toHaveCount(0);
	// The ended duplicate leaves the list; it is only behind a closed hint, so nobody counts two watchers.
	const gone = page.getByTestId('oauth-revoked-list');
	await expect(gone).toContainText('1 widerrufene Verbindung anzeigen');
	await expect(gone.getByTestId('oauth-grant')).toBeHidden();
	await expect(page.getByTestId('oauth-grant').filter({ visible: true }).filter({ hasText: 'Wächter (Mac)' })).toHaveCount(1);
});

test('the brain asks, nothing changes before the tap', async () => {
	const asked = await mcp(api, brain.token, 'request_connection', {
		name: 'Wächter (Mac)', addProjectIDs: [newsletter], quote: 'Projekt Newsletter fehlt in der Wächter-Verbindung, melde ihn neu an'
	});
	expect(asked.mode).toBe('renew');
	expect(String(asked.grantID).toLowerCase()).toBe(watcher.grantID.toLowerCase());
	device = String(asked.deviceCode);
	client = String(asked.clientID);
	const early = await poll();
	expect(early.status).toBe(400);
	expect(early.body.error).toBe('authorization_pending');

	await openConnections();
	const section = page.getByTestId('oauth-requests');
	await expect(section).toBeVisible();
	await expect(section.getByRole('heading', { name: 'Wartet auf deine Bestätigung' })).toBeVisible();
	const card = section.getByTestId('confirm-card');
	await expect(card).toHaveAttribute('data-tool', 'connect_service');
	await expect(card.getByTestId('confirm-summary')).toContainText('Verbindung „Wächter (Mac)“ neu anmelden (keine neue Verbindung)');
	await expect(card.getByTestId('confirm-summary')).toContainText('Newsletter');
	await expect(card).toContainText('Verbindung anmelden');
	await section.scrollIntoViewIfNeeded();
	await shot('2-antrag');
	await page.setViewportSize({ width: 390, height: 844 });
	await openConnections();
	await page.getByTestId('oauth-requests').scrollIntoViewIfNeeded();
	await shot('2-antrag-390');
	await page.setViewportSize({ width: 1280, height: 900 });
});

test('one tap renews the same connection and the service collects its tokens', async () => {
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await card.getByRole('button', { name: 'Bestätigen' }).click();
	await expect(card.getByTestId('confirm-outcome')).toContainText('Verbindung erneuert');
	await expect(card).toHaveAttribute('data-state', 'executed');
	await expect(card).not.toContainText('Läuft ab');

	// Still exactly one live "Wächter (Mac)", now with Newsletter.
	const live = page.getByTestId('oauth-grant').filter({ hasText: 'Wächter (Mac)' }).filter({ hasNot: page.getByTestId('oauth-revoked') });
	await expect(live).toHaveCount(1);
	await expect(live).toContainText('Newsletter');
	// Rights read in the same order as on every other connection.
	await expect(live).toContainText('Rechte: Projekte lesen, Aufgaben lesen, Aufgaben anlegen und ändern, Kommentare und Rückfragen schreiben');
	await page.getByTestId('oauth-requests').scrollIntoViewIfNeeded();
	await shot('3-erneuert');

	const tokens = await poll();
	expect(tokens.status, JSON.stringify(tokens.body)).toBe(200);
	const projects = await mcpCall(api, String(tokens.body.access_token), 'list_projects', {});
	expect(projects.text).toContain(newsletter);
	// The old sign-in of the service ended, a second poll gets nothing.
	expect((await mcpCall(api, String(tokens.body.access_token), 'list_projects', {})).isError).toBe(false);
	expect((await poll()).body.error).toBe('invalid_grant');
	const old = await api.post('/mcp', { headers: { Authorization: `Bearer ${watcher.token}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
	expect(old.status()).toBe(401);

	const grants = (await (await page.request.get('/oauth/grants')).json()) as { name: string; revoked: boolean }[];
	expect(grants.filter((g) => g.name === 'Wächter (Mac)' && !g.revoked)).toHaveLength(1);
	const audit = (await (await page.request.get('/v1/settings/brain-mandate/audit')).json()) as { items: { kind: string }[] };
	expect(audit.items.map((i) => i.kind)).toEqual(expect.arrayContaining(['connection.renewed', 'connection.revoked']));
});

test('a rejected request changes nothing and the service is told so', async () => {
	const asked = await mcp(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', scopes: ['attachments:read'], quote: 'Lino: der Wächter soll Anhänge lesen' });
	device = String(asked.deviceCode);
	client = String(asked.clientID);
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await expect(card.getByTestId('confirm-summary')).toContainText('Rechte hinzufügen: Anhänge lesen');
	await card.getByRole('button', { name: 'Ablehnen' }).click();
	await expect(card.getByTestId('confirm-outcome')).toContainText('Abgelehnt');
	expect((await poll()).body.error).toBe('access_denied');
	const grants = (await (await page.request.get('/oauth/grants')).json()) as { id: string; scopes: string[] }[];
	expect(grants.find((g) => g.id.toLowerCase() === watcher.grantID.toLowerCase())?.scopes).not.toContain('attachments:read');
});
