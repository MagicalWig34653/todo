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

/** Light and dark at the current size; `small` switches to 390 px first and back to 1280 px after. */
async function shot(name: string, small = false, scrollTo?: string) {
	if (test.info().project.name !== 'chromium') return;
	mkdirSync(SHOTS, { recursive: true });
	if (small) {
		// Resize only: a reload would drop decided cards, which are the subject of some pictures.
		await page.setViewportSize({ width: 390, height: 844 });
		await page.waitForTimeout(800);
	}
	if (scrollTo) await page.getByTestId(scrollTo).first().scrollIntoViewIfNeeded();
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(600);
		await page.screenshot({ path: join(SHOTS, `${name}${small ? '-390' : ''}-${scheme}.png`), animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
	if (small) {
		await page.setViewportSize({ width: 1280, height: 900 });
	}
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

const watcherRow = () => page.getByTestId('oauth-grant').filter({ hasText: 'Wächter (Mac)' }).filter({ hasNot: page.getByTestId('oauth-brain-revoked') }).filter({ hasNot: page.getByTestId('oauth-revoked') });

test('duplicates are marked with a visible explanation and the brain cannot guess which one to renew', async () => {
	const ambiguous = await mcpCall(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', quote: 'Lino: melde den Wächter neu an' });
	expect(ambiguous).toEqual({ isError: true, text: 'connection_ambiguous' });
	await openConnections();
	await expect(page.getByTestId('oauth-duplicate')).toHaveCount(2);
	await expect(page.getByTestId('oauth-duplicate-text').first()).toBeVisible();
	await expect(page.getByTestId('oauth-surplus')).toHaveCount(1);
	await shot('1-dubletten');
	await shot('1-dubletten', true, 'oauth-duplicate-text');
});

test('the brain ends the duplicate; the person sees who, when and why, and can restore it', async () => {
	const revoked = await mcp(api, brain.token, 'revoke_connection', { grantID: twin.grantID, quote: 'Lino: räum die doppelten Wächter auf' });
	expect(revoked.revoked).toBe(true);
	await openConnections();
	await expect(page.getByTestId('oauth-duplicate')).toHaveCount(0);
	const ended = page.getByTestId('oauth-brain-revoked');
	await expect(ended).toHaveCount(1);
	await expect(ended).toContainText('Vom Brain widerrufen');
	await expect(ended).toContainText('räum die doppelten Wächter auf');
	await expect(ended.getByTestId('oauth-restore')).toBeVisible();
	await shot('2-widerruf-brain', false, 'oauth-brain-revoked');
	await shot('2-widerruf-brain', true, 'oauth-brain-revoked');

	// Restore brings the duplicate back with its old sign-in.
	await ended.getByTestId('oauth-restore').click();
	await expect(page.getByTestId('oauth-brain-revoked')).toHaveCount(0);
	await expect(page.getByRole('status').filter({ hasText: 'wiederhergestellt' }).first()).toBeVisible();
	const back = await api.post('/mcp', { headers: { Authorization: `Bearer ${twin.token}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
	expect(back.status()).toBe(200);
	await shot('2b-wiederhergestellt');

	// The brain ends it again so the request below finds exactly one watcher.
	await mcp(api, brain.token, 'revoke_connection', { grantID: twin.grantID, quote: 'Lino: räum die doppelten Wächter auf' });
});

test('the brain asks, nothing changes before the tap; the card is in "Für dich" and in "Verbundene Apps"', async () => {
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

	await page.goto('/for-you');
	const feedCard = page.getByTestId('confirm-card').filter({ hasText: 'Wächter (Mac)' });
	await expect(feedCard).toBeVisible();
	await expect(feedCard.getByTestId('confirm-quote')).toContainText('Projekt Newsletter fehlt');
	await shot('3-antrag-fuer-dich');
	await shot('3-antrag-fuer-dich', true);

	await openConnections();
	const section = page.getByTestId('oauth-requests');
	await expect(section).toBeVisible();
	await expect(section.getByRole('heading', { name: 'Wartet auf deine Bestätigung' })).toBeVisible();
	const card = section.getByTestId('confirm-card');
	await expect(card).toHaveAttribute('data-tool', 'connect_service');
	await expect(card.getByTestId('confirm-summary')).toContainText('Verbindung „Wächter (Mac)“ neu anmelden (keine neue Verbindung)');
	await expect(card.getByTestId('confirm-summary')).toContainText('Newsletter');
	await expect(card.getByTestId('confirm-quote')).toContainText('Projekt Newsletter fehlt');
	await shot('3-antrag', false, 'oauth-requests');
	await shot('3-antrag', true, 'oauth-requests');
});

test('one tap renews the same connection; the old sign-in works until the service collects', async () => {
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await card.getByRole('button', { name: 'Anmeldung erlauben' }).click();
	await expect(card.getByTestId('confirm-outcome')).toContainText('Bestätigt');
	await expect(card).toHaveAttribute('data-state', 'executed');
	await expect(page.getByTestId('oauth-requests').getByRole('heading', { name: 'Entschieden' })).toBeVisible();

	const live = watcherRow();
	await expect(live).toHaveCount(1);
	await expect(live).toContainText('Newsletter');
	await expect(live.getByTestId('oauth-sign-in')).toContainText('Wartet auf die Anmeldung des Dienstes');
	await expect(live.getByTestId('oauth-brain-change')).toContainText('Newsletter');
	await expect(live.getByTestId('oauth-project-new')).toBeVisible();
	const stillOld = await api.post('/mcp', { headers: { Authorization: `Bearer ${watcher.token}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
	expect(stillOld.status()).toBe(200);
	await shot('4-bestaetigt', false, 'oauth-requests');
	await shot('4-bestaetigt', true, 'oauth-brain-change');

	const tokens = await poll();
	expect(tokens.status, JSON.stringify(tokens.body)).toBe(200);
	const projects = await mcpCall(api, String(tokens.body.access_token), 'list_projects', {});
	expect(projects.text).toContain(newsletter);
	expect((await poll()).body.error).toBe('invalid_grant');
	// Collected: now the old sign-in ends.
	const old = await api.post('/mcp', { headers: { Authorization: `Bearer ${watcher.token}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
	expect(old.status()).toBe(401);
	watcher = { ...watcher, token: String(tokens.body.access_token) };
	await openConnections();
	await expect(watcherRow().getByTestId('oauth-sign-in')).toHaveCount(0);
	await shot('5-angemeldet', false, 'oauth-brain-change');

	const grants = (await (await page.request.get('/oauth/grants')).json()) as { name: string; revoked: boolean }[];
	expect(grants.filter((g) => g.name === 'Wächter (Mac)' && !g.revoked)).toHaveLength(1);
});

test('the person undoes the renewal: Newsletter goes away, the sign-in stays', async () => {
	await openConnections();
	await watcherRow().getByTestId('oauth-undo').click();
	await expect(page.getByRole('status').filter({ hasText: 'Rückgängig' }).first()).toBeVisible();
	await expect(watcherRow().getByTestId('oauth-projects')).not.toContainText('Newsletter');
	expect((await mcpCall(api, watcher.token, 'list_projects', {})).isError).toBe(false);
	await shot('6-rueckgaengig');
});

test('the brain removes a project outside its mandate; the person sees it and can put it back', async () => {
	const r = await page.request.post('/v1/projects', { data: { name: 'Kubus-Org' } });
	const kubus = ((await r.json()) as { id: string }).id;
	const set = await page.request.put(`/oauth/grants/${watcher.grantID}/projects`, { data: { project_ids: [heizung, kubus] } });
	expect(set.ok(), await set.text()).toBeTruthy();
	const listed = (await mcp(api, brain.token, 'list_connections', {})) as unknown as { grantID: string; otherProjects: { name: string }[] }[];
	const w = listed.find((c) => c.grantID.toLowerCase() === watcher.grantID.toLowerCase());
	expect(w?.otherProjects.map((p) => p.name)).toEqual(['Kubus-Org']);
	const added = await mcpCall(api, brain.token, 'set_connection_projects', { grantID: watcher.grantID, addProjectIDs: [kubus], quote: 'x' });
	expect(added.text).toBe('outside_brain_mandate');
	const removed = await mcp(api, brain.token, 'set_connection_projects', { grantID: watcher.grantID, removeProjectIDs: [kubus], quote: 'Lino: Kubus-Org gehört nicht in den Wächter' });
	expect(removed.removed).toEqual([kubus]);
	await openConnections();
	const change = watcherRow().getByTestId('oauth-brain-change');
	await expect(change).toContainText('Kubus-Org');
	await expect(change).toContainText('Kubus-Org gehört nicht in den Wächter');
	await shot('7-projekt-entfernt', false, 'oauth-brain-change');
	await shot('7-projekt-entfernt', true, 'oauth-brain-change');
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
	await shot('8-abgelehnt', false, 'oauth-requests');
	await shot('8-abgelehnt', true, 'oauth-requests');
});

test('confirming after the mandate ended fails with a readable message', async () => {
	await mcp(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', addProjectIDs: [newsletter], quote: 'Lino: Newsletter für den Wächter' });
	const del = await page.request.delete(`/v1/settings/brain-mandate/${brain.grantID}`, { headers: { 'Content-Type': 'application/json' } });
	expect(del.ok(), await del.text()).toBeTruthy();
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await card.getByRole('button', { name: 'Anmeldung erlauben' }).click();
	await expect(card).toHaveAttribute('data-state', 'failed');
	await expect(card.getByTestId('confirm-outcome')).toContainText('Vollmacht');
	await shot('9-fehler', false, 'oauth-requests');
	await shot('9-fehler', true, 'oauth-requests');
	const m = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: brain.grantID, projectIDs: [heizung, newsletter] } });
	expect(m.ok(), await m.text()).toBeTruthy();
});

test('the protocol of the brain mandate names every change with quote and offers undo', async () => {
	const audit = (await (await page.request.get('/v1/settings/brain-mandate/audit')).json()) as { items: { kind: string }[] };
	expect(audit.items.map((i) => i.kind)).toEqual(expect.arrayContaining(['connection.renewed', 'connection.revoked', 'connection.project_removed']));
	await page.goto('/settings/brain-vollmacht');
	const list = page.getByTestId('bm-audit');
	await expect(list).toBeVisible();
	await expect(list).toContainText('Verbindung neu angemeldet');
	await expect(list).toContainText('Verbindung widerrufen');
	await expect(list).not.toContainText('Nicht mehr zugänglich');
	await expect(list.getByTestId('bm-audit-undone').first()).toBeVisible();
	await shot('10-protokoll', false, 'bm-audit');
	await shot('10-protokoll', true, 'bm-audit');
});

test('a missed sign-in says the old one still works and the brain can ask again', async () => {
	// Only for the picture (pictures are taken in Chromium); WebKit does not route requests of the service worker.
	test.skip(test.info().project.name !== 'chromium', 'picture only; the server state is covered by a Swift test');
	// The server state "missed" (device secret expired without collection) is covered by
	// ConnectionRequestTests.testMissedCollectionKeepsTheOldSignIn; an hour cannot pass in an E2E run,
	// so this test only shows how the PWA renders that server answer.
	await page.route('**/oauth/grants', async (route) => {
		const res = await route.fetch();
		const list = (await res.json()) as { id: string; sign_in?: unknown }[];
		for (const g of list) if (g.id === watcher.grantID) g.sign_in = { state: 'missed', until: new Date(Date.now() - 60_000).toISOString() };
		await route.fulfill({ response: res, json: list });
	});
	await openConnections();
	await expect(watcherRow().getByTestId('oauth-sign-in')).toContainText('Der Dienst hat sich nicht angemeldet. Die bisherige Anmeldung gilt weiter');
	await shot('4b-abholfrist-abgelaufen', false, 'oauth-sign-in');
	await shot('4b-abholfrist-abgelaufen', true, 'oauth-sign-in');
	await page.unroute('**/oauth/grants');
});
