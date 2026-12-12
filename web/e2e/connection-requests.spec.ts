import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { connect, mcp, mcpCall, type Connection } from './support/oauth';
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
// Round 3 nit 8: when the watcher was really used (test 1); the picture of a missed sign-in keeps it.
let watcherUsedAt = '';

/**
 * Light and dark at the current size; `small` switches to 390 px first and back to 1280 px after. `scrollTo` (test id or
 * locator) is the element named in the picture's "Hier prüfen": it is scrolled to the middle, clear of the tab bar.
 */
async function shot(name: string, small = false, scrollTo?: string | Locator, fullPage = false, block: 'center' | 'start' = 'center', element = false) {
	// The throwaway instance (E2E_HOLD) leaves the committed pictures alone.
	if (test.info().project.name !== 'chromium' || process.env.E2E_HOLD) return;
	mkdirSync(SHOTS, { recursive: true });
	if (small) {
		// Resize only: a reload would drop decided cards, which are the subject of some pictures.
		await page.setViewportSize({ width: 390, height: 844 });
		await settleVisuals(page);
	}
	const target = scrollTo ? (typeof scrollTo === 'string' ? page.getByTestId(scrollTo).first() : scrollTo.first()) : null;
	if (target) {
		await expect(target).toBeVisible();
		// `start`: the element at the top, clear of the translucent header (round 4 nits 7 and 9: nothing cut, no unrelated form above).
		await target.evaluate((el, b) => { el.scrollIntoView({ block: b }); if (b === 'start') window.scrollBy(0, -72); }, block);
	}
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await settleVisuals(page);
		const path = join(SHOTS, `${name}${small ? '-390' : ''}-${scheme}.png`);
		// `element`: the named element alone (R5 finding 3: at 1280 px the page cannot scroll the protocol to the top).
		if (element && target) await target.screenshot({ path, animations: 'disabled' });
		else await page.screenshot({ path, animations: 'disabled', fullPage });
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
	// A second later, like a setup script run twice: the two entries differ in „Angelegt am …“ (same-second twins: vitest).
	// Server timestamps have second precision; create the duplicate in a different second (same-second case covered by unit tests).
	await page.waitForTimeout(1100);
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
	// The first watcher works, the second (from a later setup run) was never used: the first one is kept.
	const used = await api.post('/mcp', { headers: { Authorization: `Bearer ${watcher.token}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/list' } });
	expect(used.status()).toBe(200);
	const listed = (await (await page.request.get('/oauth/grants')).json()) as { id: string; last_used_at?: string }[];
	watcherUsedAt = listed.find((g) => g.id.toLowerCase() === watcher.grantID.toLowerCase())?.last_used_at ?? '';
	expect(watcherUsedAt).not.toBe('');
	await openConnections();
	await expect(page.getByTestId('oauth-duplicate')).toHaveCount(2);
	// The explanation once, at the one to keep; the other one says why it is probably surplus; both show their creation date.
	const kept = page.getByTestId('oauth-grant').filter({ has: page.getByTestId('oauth-duplicate-text') });
	await expect(kept).toHaveCount(1);
	await expect(kept.getByTestId('oauth-duplicate-text')).toHaveText('Es gibt 2 Verbindungen „Wächter (Mac)“. Behalte diese, sie wurde zuletzt genutzt. Die andere kannst du widerrufen oder das Brain aufräumen lassen.');
	const surplus = page.getByTestId('oauth-grant').filter({ has: page.getByTestId('oauth-surplus') });
	await expect(surplus).toHaveCount(1);
	await expect(surplus).toHaveAttribute('data-grant-id', new RegExp(`^${twin.grantID}$`, 'i'));
	await expect(surplus.getByTestId('oauth-duplicate-reason')).toContainText('Vermutlich überzählig');
	await expect(surplus.getByTestId('oauth-duplicate-reason')).toContainText('Diese wurde noch nie genutzt, die andere zuletzt am');
	await expect(surplus.getByTestId('oauth-last-used')).toContainText('Noch nie genutzt');
	await expect(page.getByTestId('oauth-grant').filter({ hasText: 'Wächter (Mac)' }).getByTestId('oauth-created')).toHaveCount(2);
	await shot('1-dubletten', false, surplus);
	await shot('1-dubletten', true, surplus);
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
	await expect(ended.getByTestId('oauth-undo-until')).toContainText('möglich bis');
	await shot('2-widerruf-brain', false, 'oauth-brain-revoked');
	await shot('2-widerruf-brain', true, 'oauth-brain-revoked');

	// Restore brings the duplicate back with its old sign-in; the success stands green at the connection.
	await ended.getByTestId('oauth-restore').click();
	await expect(page.getByTestId('oauth-brain-revoked')).toHaveCount(0);
	const restored = page.locator(`[data-testid="oauth-grant"][data-grant-id="${twin.grantID}" i]`);
	await expect(restored.getByTestId('oauth-undo-done')).toHaveText('Verbindung wiederhergestellt. Der Dienst kann sich wieder wie bisher anmelden.');
	await expect(restored.getByTestId('oauth-undo-done')).toBeFocused();
	// That its old sign-in works again is ConnectionRequestTests.testRevocationByTheBrainIsVisibleAndCanBeRestored: a call with
	// its token here would mark the twin as used and contradict the pictures before (round 3 nit 8).
	await shot('2b-wiederhergestellt', false, restored.getByTestId('oauth-undo-done'));
	await shot('2b-wiederhergestellt', true, restored.getByTestId('oauth-undo-done'));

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
	await expect(card.getByTestId('confirm-summary')).toContainText('Das Brain möchte „Wächter (Mac)“ neu anmelden und Newsletter hinzufügen. Es entsteht keine neue Verbindung.');
	await expect(section).toContainText('nach deinem Tipp auf „Anmeldung erlauben“');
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
	await expect(live.getByTestId('oauth-sign-in')).toContainText('Bestätigt. Wartet auf die Anmeldung des Dienstes');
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
	// Chapter 8.4: "Dienst angemeldet um … Neu dabei: Newsletter", with undo right there.
	const signedIn = watcherRow().getByTestId('oauth-sign-in');
	await expect(signedIn).toHaveAttribute('data-state', 'collected');
	await expect(signedIn).toContainText('Dienst angemeldet um');
	await expect(watcherRow().getByTestId('oauth-change-added')).toHaveText('Neu dabei: Newsletter');
	await expect(watcherRow().getByTestId('oauth-undo-until')).toContainText('möglich bis');
	await shot('5-angemeldet', false, 'oauth-brain-change');
	await shot('5-angemeldet', true, watcherRow().getByTestId('oauth-sign-in'));

	const grants = (await (await page.request.get('/oauth/grants')).json()) as { name: string; revoked: boolean }[];
	expect(grants.filter((g) => g.name === 'Wächter (Mac)' && !g.revoked)).toHaveLength(1);
});

test('the person undoes the renewal: Newsletter goes away, the sign-in stays', async () => {
	await openConnections();
	await watcherRow().getByTestId('oauth-undo').click();
	const done = watcherRow().getByTestId('oauth-undo-done');
	await expect(done).toContainText('Rückgängig gemacht');
	await expect(done).toBeFocused();
	await expect(watcherRow().getByTestId('oauth-projects')).not.toContainText('Newsletter');
	expect((await mcpCall(api, watcher.token, 'list_projects', {})).isError).toBe(false);
	await shot('6-rueckgaengig', false, done);
	await shot('6-rueckgaengig', true, done);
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

	// The undo fails (network): the error stands at the change, with "Erneut versuchen"; nothing changed. Chromium only,
	// because WebKit does not route requests of the service worker.
	if (test.info().project.name === 'chromium') {
		await page.route('**/v1/settings/brain-mandate/audit/*/undo', (route) => route.fulfill({ status: 503, body: '' }));
		await change.getByTestId('oauth-undo').click();
		const failed = change.getByTestId('oauth-undo-error');
		await expect(failed).toContainText('Das Zurücknehmen hat nicht geklappt, es hat sich nichts geändert.');
		await expect(failed.getByTestId('oauth-undo-retry')).toBeVisible();
		// Round 3 nit 7: one button for the action, the focus moved to it; the deadline stays.
		await expect(change.getByTestId('oauth-undo')).toHaveCount(0);
		await expect(failed.getByTestId('oauth-undo-retry')).toBeFocused();
		await expect(change.getByTestId('oauth-undo-until')).toContainText('möglich bis');
		await shot('7b-rueckgaengig-fehler', false, failed);
		await shot('7b-rueckgaengig-fehler', true, failed);
		await page.unroute('**/v1/settings/brain-mandate/audit/*/undo');
	}
});

test('a rejected request changes nothing and the service is told so', async () => {
	const asked = await mcp(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', scopes: ['attachments:read'], quote: 'Lino: der Wächter soll Anhänge lesen' });
	device = String(asked.deviceCode);
	client = String(asked.clientID);
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await expect(card.getByTestId('confirm-summary')).toContainText('Das Brain möchte „Wächter (Mac)“ neu anmelden und das Recht „Anhänge lesen“ erteilen. Es entsteht keine neue Verbindung.');
	await card.getByRole('button', { name: 'Ablehnen' }).click();
	await expect(card.getByTestId('confirm-outcome')).toHaveText('Abgelehnt. An „Wächter (Mac)“ hat sich nichts geändert.');
	expect((await poll()).body.error).toBe('access_denied');
	const grants = (await (await page.request.get('/oauth/grants')).json()) as { id: string; scopes: string[] }[];
	expect(grants.find((g) => g.id.toLowerCase() === watcher.grantID.toLowerCase())?.scopes).not.toContain('attachments:read');
	await shot('8-abgelehnt', false, 'oauth-requests');
	await shot('8-abgelehnt', true, 'oauth-requests');
});

test('confirming after the mandate lost the project fails with a readable message', async () => {
	await mcp(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', addProjectIDs: [newsletter], quote: 'Lino: Newsletter für den Wächter' });
	const shrink = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: brain.grantID, projectIDs: [heizung] } });
	expect(shrink.ok(), await shrink.text()).toBeTruthy();
	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card');
	await card.getByRole('button', { name: 'Anmeldung erlauben' }).click();
	await expect(card).toHaveAttribute('data-state', 'failed');
	await expect(card.getByTestId('confirm-outcome')).toHaveText('Nicht ausgeführt: Das Brain hat für Newsletter keine Vollmacht mehr. Es hat sich nichts geändert. Nimm Newsletter unter „Agenten-Zugriff“ in die Vollmacht auf, dann kann das Brain neu beantragen.');
	await shot('9-fehler', false, 'oauth-requests');
	await shot('9-fehler', true, 'oauth-requests');
	const m = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: brain.grantID, projectIDs: [heizung, newsletter] } });
	expect(m.ok(), await m.text()).toBeTruthy();
});

test('the protocol of the brain mandate names every change with quote and offers undo', async () => {
	const audit = (await (await page.request.get('/v1/settings/brain-mandate/audit')).json()) as { items: { kind: string }[] };
	expect(audit.items.map((i) => i.kind)).toEqual(expect.arrayContaining(['connection.renewed', 'connection.revoked', 'connection.project_removed', 'connection.request_rejected']));
	await page.goto('/settings/brain-vollmacht');
	const list = page.getByTestId('bm-audit');
	await expect(list).toBeVisible();
	if ((await list.getByTestId('bm-audit-more').count()) > 0) await list.getByTestId('bm-audit-more').click();
	const renewed = list.getByTestId('bm-audit-item').filter({ hasText: 'Verbindung neu angemeldet' }).first();
	await expect(renewed.getByTestId('bm-audit-confirmed')).toContainText('bestätigt von dir um');
	await expect(renewed.getByTestId('bm-audit-via')).toHaveText('ausgeführt von der Verbindung „Brain“');
	await expect(list).not.toContainText('Nicht mehr zugänglich');
	await expect(list.getByTestId('bm-audit-undone').first()).toBeVisible();
	// Two connections "Wächter (Mac)": the revocations of the second one and the renewal of the first differ by creation date.
	const revoked = list.getByTestId('bm-audit-item').filter({ hasText: 'Verbindung widerrufen' }).first();
	await expect(revoked.getByTestId('bm-audit-twin')).toContainText('angelegt am');
	await expect(renewed.getByTestId('bm-audit-twin')).toContainText('angelegt am');
	expect(await revoked.getByTestId('bm-audit-twin').textContent()).not.toBe(await renewed.getByTestId('bm-audit-twin').textContent());
	const rejected = list.getByTestId('bm-audit-item').filter({ hasText: 'Antrag abgelehnt' });
	await expect(rejected).toHaveCount(1);
	await expect(rejected.getByTestId('bm-audit-target')).toHaveText('Antrag „Wächter (Mac)“ · nichts geändert');
	await expect(rejected.getByTestId('bm-audit-undo')).toHaveCount(0);
	// Round 3, finding 2: as the page looks in the browser (a full-page picture put the fixed sidebar into the middle).
	// Round 4 nits 7 and 9: the protocol starts at its heading, nothing half under the header. R5 finding 3: at 1280 px the
	// page ends before the heading reaches the top, so the desktop picture is the protocol section itself (no form above).
	const heading = page.getByRole('heading', { name: 'Protokoll', exact: true });
	await shot('10-protokoll', false, list, false, 'start', true);
	await shot('10-protokoll', true, heading, false, 'start');
	await shot('10b-protokoll-abgelehnt', true, heading, false, 'start');
});

test('a missed sign-in says the old one still works and the brain can ask again', async () => {
	// Only for the picture (pictures are taken in Chromium); WebKit does not route requests of the service worker.
	test.skip(test.info().project.name !== 'chromium', 'picture only; the server state is covered by a Swift test');
	// The server state "missed" (device secret expired without collection) is covered by
	// ConnectionRequestTests.testMissedCollectionKeepsTheOldSignIn; an hour cannot pass in an E2E run,
	// so this test only shows how the PWA renders that server answer.
	await page.route('**/oauth/grants', async (route) => {
		const res = await route.fetch();
		const list = (await res.json()) as { id: string; last_used_at?: string; sign_in?: { confirmed_at?: string } }[];
		// Round 3 nit 8: the real confirmation time of test 4, the deadline an hour later (collectWindow) and the use before it.
		for (const g of list) if (g.id === watcher.grantID) {
			const confirmed = g.sign_in?.confirmed_at ?? new Date().toISOString();
			g.sign_in = { state: 'missed', confirmed_at: confirmed, until: new Date(Date.parse(confirmed) + 3_600_000).toISOString() } as typeof g.sign_in;
			g.last_used_at = watcherUsedAt;
		}
		await route.fulfill({ response: res, json: list });
	});
	await openConnections();
	await expect(watcherRow().getByTestId('oauth-sign-in')).toContainText('Der Dienst hat sich nicht angemeldet: Die Neuanmeldung, die du um');
	await expect(watcherRow().getByTestId('oauth-sign-in')).toContainText('Die bisherige Anmeldung gilt weiter');
	await shot('4b-abholfrist-abgelaufen', false, 'oauth-sign-in');
	await shot('4b-abholfrist-abgelaufen', true, 'oauth-sign-in');
	await page.unroute('**/oauth/grants');
});

/**
 * Card 5DE65616 V3 (Lino 4.12.: „Ja: Skripte beantragen über das Brain“): the chat watcher's setup script of the orchestrator
 * (`tools/todolino_mcp.py`). With E2E_ORCHESTRATOR (path of the orchestrator checkout) the real script runs against this
 * instance, with HOME in a temporary folder so no real access file is touched; without it (CI) the test sends the same
 * request the script prints (name „Chat-Wächter (Mac)“, scopes „tasks:read comments:write“) and collects like the script.
 */
const ORCH = process.env.E2E_ORCHESTRATOR;
const RIGHTS = '„Aufgaben, Spalten und Planung lesen“ und „Kommentare und Rückfragen schreiben“';
const chatHome = mkdtempSync(join(tmpdir(), 'chat-waechter-'));
const chatFile = join(chatHome, '.config/todolino-chat-waechter/oauth.json');
function script(args: string[], input?: string) {
	const r = spawnSync('python3', ['-I', 'tools/todolino_mcp.py', ...args], { cwd: ORCH, input, encoding: 'utf8', env: { ...process.env, HOME: chatHome, ORCH_IM_WORKTREE: '1' } });
	return { code: r.status, out: `${r.stdout}${r.stderr}` };
}
/** The request the setup script asks the brain for: printed by the script, or the same literal without the orchestrator. */
function scriptRequest(): { name: string; scopes: string[] } {
	if (!ORCH) return { name: 'Chat-Wächter (Mac)', scopes: ['tasks:read', 'comments:write'] };
	const run = script(['--einrichten-chat']);
	expect(run.code, run.out).toBe(2);
	expect(run.out).not.toContain('http');
	return JSON.parse(/request_connection: (\{.*\})/.exec(run.out)![1]);
}
/** Collects the sign-in after the tap like the script does (`--abholen --chat`); returns once it is stored. */
async function collect(answer: Record<string, unknown>): Promise<string> {
	if (!ORCH) {
		const r = await api.post('/oauth/token', { form: { grant_type: DEVICE, client_id: String(answer.clientID), device_code: String(answer.deviceCode) } });
		expect(r.status()).toBe(200);
		return String(((await r.json()) as { access_token: string }).access_token);
	}
	const child = spawn('python3', ['-I', 'tools/todolino_mcp.py', '--abholen', '--chat'], { cwd: ORCH, env: { ...process.env, HOME: chatHome, ORCH_IM_WORKTREE: '1' } });
	let out = '';
	child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (out += d));
	child.stdin.end(JSON.stringify(answer));
	const code = await new Promise<number | null>((done) => child.on('close', done));
	expect(code, out).toBe(0);
	expect(out).toContain('Gespeichert:');
	return String((JSON.parse(readFileSync(chatFile, 'utf8')) as { access_token: string }).access_token);
}

test('a setup script asks through the brain for a new connection; the person strikes a project and taps once (V2, V3)', async () => {
	// Lino 4.12. on V2: „Keine Sperrliste, du streichst im Antrag“. The brain proposes projects from the portfolio; the card
	// lists them with a tick each.
	const wanted = scriptRequest();
	expect(wanted).toEqual({ name: 'Chat-Wächter (Mac)', scopes: ['tasks:read', 'comments:write'] });
	const asked = await mcp(api, brain.token, 'request_connection', {
		...wanted, addProjectIDs: [heizung, newsletter], quote: 'Lino: richte den Chat-Wächter für meine Portfolio-Projekte ein'
	});
	expect(asked.mode).toBe('create');

	await page.goto('/for-you');
	const feedCard = page.getByTestId('confirm-card').filter({ hasText: 'Chat-Wächter (Mac)' });
	await expect(feedCard.getByTestId('confirm-summary')).toContainText('Das Brain möchte die neue Verbindung „Chat-Wächter (Mac)“ anlegen');
	// R5 finding 1: each right has one name, in the request as in the result, the connection row and the protocol (below).
	await expect(feedCard.getByTestId('confirm-summary')).toContainText(`mit den Rechten ${RIGHTS}`);
	await expect(feedCard.getByTestId('confirm-project')).toHaveCount(2);
	await expect(feedCard.getByTestId('confirm-project').getByRole('checkbox', { checked: true })).toHaveCount(2);
	// R5 nits: the legend is true for a renewal too (it lists only the projects that come), and each row is a 44 px target on the phone.
	await expect(feedCard.getByTestId('confirm-projects').locator('legend')).toHaveText('Diese Projekte kommen dazu. Nimm den Haken weg, wenn die Verbindung ein Projekt nicht bekommen soll.');
	await page.setViewportSize({ width: 390, height: 844 });
	expect((await feedCard.getByTestId('confirm-project').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await page.setViewportSize({ width: 1280, height: 900 });
	await shot('3b-neu-antrag', false, feedCard);
	await shot('3b-neu-antrag', true, feedCard.getByTestId('confirm-projects'));

	await openConnections();
	const card = page.getByTestId('oauth-requests').getByTestId('confirm-card').filter({ hasText: 'Chat-Wächter (Mac)' });
	const projects = card.getByTestId('confirm-project');
	await expect(projects).toHaveCount(2);
	await projects.filter({ hasText: 'Newsletter' }).getByRole('checkbox').uncheck();
	await expect(projects.filter({ hasText: 'Newsletter' })).toHaveAttribute('data-struck', 'true');
	await expect(card.getByTestId('confirm-projects-without')).toHaveText('Die Verbindung bekommt „Newsletter“ nicht.');
	await shot('3c-streichen', false, card.getByTestId('confirm-projects'));
	await shot('3c-streichen', true, card.getByTestId('confirm-projects'));
	await card.getByRole('button', { name: 'Anmeldung erlauben' }).click();
	await expect(card.getByTestId('confirm-outcome')).toHaveText('Bestätigt. Die Verbindung „Chat-Wächter (Mac)“ wird angelegt, sobald sich der Dienst anmeldet. Von dir gestrichen: „Newsletter“.');
	type Grant = { id: string; name?: string; project_ids: string[]; revoked: boolean };
	const grants = async () => ((await (await page.request.get('/oauth/grants')).json()) as Grant[]).filter((g) => g.name === 'Chat-Wächter (Mac)' && !g.revoked);
	expect((await grants()).map((g) => g.project_ids.map((id) => id.toLowerCase()))).toEqual([[heizung.toLowerCase()]]);
	// R5 nit: the „Für dich“ mark of the decided request is gone before the picture.
	await expect(page.getByTestId('nav-mark-forYou')).toHaveCount(0);
	await shot('3d-gestrichen-erlaubt', false, card.getByTestId('confirm-outcome'));
	await shot('3d-gestrichen-erlaubt', true, card.getByTestId('confirm-outcome'));

	// The script collects its sign-in; the new connection works (that it has Heizung only is checked on the grant above; asking
	// for Newsletter here would leave an access request in „Für dich“).
	const token = await collect(asked);
	expect((await mcpCall(api, token, 'list_tasks', { projectID: heizung })).isError).toBe(false);
	await openConnections();
	const row = page.getByTestId('oauth-grant').filter({ hasText: 'Chat-Wächter (Mac)' });
	await expect(row).toHaveCount(1);
	await expect(row.getByTestId('oauth-sign-in')).toContainText('Dienst angemeldet um');
	// A connection the brain just created was not "changed".
	await expect(row.getByTestId('oauth-brain-change')).toHaveAttribute('data-kind', 'connection.created');
	await expect(row.getByTestId('oauth-brain-change')).toContainText('Vom Brain angelegt am');
	await expect(row.getByTestId('oauth-change-scopes')).toHaveText(`Neue Rechte: ${RIGHTS}`);
	await expect(row).toContainText(`Rechte: ${RIGHTS}`);
	// R5 finding 2: the undo of a new connection names its consequence (the next test undoes one).
	await expect(row.getByTestId('oauth-undo')).toHaveText('Rückgängig: Verbindung widerrufen');
	await shot('3e-neu-angelegt', false, row);
	await shot('3e-neu-angelegt', true, row);

	// Protocol: „Verbindung angelegt“, confirmed by the person, carried out by the brain.
	await page.goto('/settings/brain-vollmacht');
	const list = page.getByTestId('bm-audit');
	const created = list.getByTestId('bm-audit-item').filter({ hasText: 'Verbindung angelegt' }).first();
	await expect(created).toContainText('Chat-Wächter (Mac)');
	await expect(created.getByTestId('bm-audit-confirmed')).toContainText('bestätigt von dir um');
	await expect(created.getByTestId('bm-audit-via')).toHaveText('ausgeführt von der Verbindung „Brain“');
	await expect(created.getByTestId('bm-audit-scopes')).toHaveText(`Neue Rechte: ${RIGHTS}`);
	await shot('3f-protokoll-angelegt', false, created, false, 'start');
	await shot('3f-protokoll-angelegt', true, created, false, 'start');

	// The script runs again: a working access is reused; a broken one is renewed by the same name, never a second connection.
	if (ORCH) {
		const again = script(['--einrichten-chat']);
		expect(again.code, again.out).toBe(0);
		expect(again.out).toContain('wird weiterverwendet');
		const stored = JSON.parse(readFileSync(chatFile, 'utf8')) as Record<string, unknown>;
		writeFileSync(chatFile, JSON.stringify({ ...stored, access_token: 'kaputt', refresh_token: 'kaputt', expires_at: 0 }));
		const broken = script(['--einrichten-chat']);
		expect(broken.code, broken.out).toBe(1);
		expect(broken.out).toContain('keine zweite Verbindung');
	}
	const renewal = await mcp(api, brain.token, 'request_connection', {
		name: 'Chat-Wächter (Mac)', quote: 'Lino: der Chat-Wächter kommt nicht mehr rein, melde ihn neu an'
	});
	expect(renewal.mode).toBe('renew');
	await page.goto('/for-you');
	const renewCard = page.getByTestId('confirm-card').filter({ hasText: 'Chat-Wächter (Mac)' });
	await expect(renewCard.getByTestId('confirm-summary')).toContainText('Das Brain möchte „Chat-Wächter (Mac)“ neu anmelden. Es entsteht keine neue Verbindung.');
	await shot('3g-skript-erneut', false, renewCard);
	await shot('3g-skript-erneut', true, renewCard);
	await renewCard.getByRole('button', { name: 'Anmeldung erlauben' }).click();
	await expect(renewCard.getByTestId('confirm-outcome')).toContainText('Bestätigt');
	await collect(renewal);
	expect(await grants()).toHaveLength(1);
	if (ORCH) {
		const fixed = script(['--einrichten-chat']);
		expect(fixed.out).toContain('wird weiterverwendet');
	}
	rmSync(chatHome, { recursive: true, force: true });
});

test('undoing a new connection names the consequence and asks first, in the box and in the protocol (R5 finding 2)', async () => {
	// Lino confirms, the service signs in; like the setup script, but without it (the undo is the subject here).
	const create = async (name: string) => {
		const asked = await mcp(api, brain.token, 'request_connection', { name, scopes: ['tasks:read'], addProjectIDs: [heizung], quote: `Lino: richte ${name} ein` });
		expect(asked.mode).toBe('create');
		await openConnections();
		const card = page.getByTestId('oauth-requests').getByTestId('confirm-card').filter({ hasText: name });
		await card.getByRole('button', { name: 'Anmeldung erlauben' }).click();
		await expect(card.getByTestId('confirm-outcome')).toContainText('Bestätigt');
		const r = await api.post('/oauth/token', { form: { grant_type: DEVICE, client_id: String(asked.clientID), device_code: String(asked.deviceCode) } });
		expect(r.status()).toBe(200);
	};
	type Grant = { name?: string; revoked: boolean };
	const active = async (name: string) => ((await (await page.request.get('/oauth/grants')).json()) as Grant[]).filter((g) => g.name === name && !g.revoked).length;
	const ASK = (name: string) => `Neue Verbindung „${name}“ widerrufen? Der Dienst verliert sofort den Zugriff. Wiederherstellen lässt sie sich danach nicht; das Brain müsste neu anfragen.`;
	const DONE = 'Rückgängig gemacht. Die neue Verbindung ist widerrufen.';

	// In the box at the connection.
	await create('Notiz-Wächter (Mac)');
	await openConnections();
	const box = page.getByTestId('oauth-grant').filter({ hasText: 'Notiz-Wächter (Mac)' }).getByTestId('oauth-brain-change');
	await expect(box).toHaveAttribute('data-kind', 'connection.created');
	const undo = box.getByTestId('oauth-undo');
	await expect(undo).toHaveText('Rückgängig: Verbindung widerrufen');
	await shot('11-neu-rueckgaengig-vorher', false, box);
	await shot('11-neu-rueckgaengig-vorher', true, box);
	// Cancel changes nothing and gives the focus back.
	await undo.click();
	await expect(box.getByTestId('oauth-undo-confirm')).toContainText(ASK('Notiz-Wächter (Mac)'));
	await expect(box.getByTestId('oauth-undo-no')).toBeFocused();
	await box.getByTestId('oauth-undo-no').click();
	await expect(box.getByTestId('oauth-undo-confirm')).toHaveCount(0);
	await expect(undo).toBeFocused();
	expect(await active('Notiz-Wächter (Mac)')).toBe(1);
	await undo.click();
	await shot('11b-neu-rueckgaengig-frage', false, box.getByTestId('oauth-undo-confirm'));
	await shot('11b-neu-rueckgaengig-frage', true, box.getByTestId('oauth-undo-confirm'));
	await box.getByTestId('oauth-undo-yes').click();
	const info = page.getByTestId('oauth-info');
	await expect(info).toHaveText(DONE);
	await expect(info).toBeFocused();
	expect(await active('Notiz-Wächter (Mac)')).toBe(0);
	await shot('11c-neu-rueckgaengig-nachher', false, info);
	await shot('11c-neu-rueckgaengig-nachher', true, info);
	// R6 nit 6: the revoked connection itself, in „widerrufene Verbindungen“ (no „Wiederherstellen“: the person ended it).
	const revokedList = page.getByTestId('oauth-revoked-list');
	await revokedList.locator('summary').click();
	const gone = revokedList.getByTestId('oauth-grant').filter({ hasText: 'Notiz-Wächter (Mac)' });
	await expect(gone.getByTestId('oauth-revoked')).toHaveText('Widerrufen');
	await expect(gone.getByTestId('oauth-undo')).toHaveCount(0);
	await shot('11c2-widerrufen-in-liste', false, gone);
	await shot('11c2-widerrufen-in-liste', true, gone);
	await page.goto('/settings/brain-vollmacht');
	const list = page.getByTestId('bm-audit');
	if ((await list.getByTestId('bm-audit-more').count()) > 0) await list.getByTestId('bm-audit-more').click();
	const entry = (name: string) => list.getByTestId('bm-audit-item').filter({ hasText: 'Verbindung angelegt' }).filter({ hasText: name });
	await expect(entry('Notiz-Wächter (Mac)').getByTestId('bm-audit-undone')).toBeVisible();
	await expect(entry('Notiz-Wächter (Mac)').getByTestId('bm-audit-undo')).toHaveCount(0);
	await shot('11d-protokoll-rueckgaengig', false, entry('Notiz-Wächter (Mac)'), false, 'start');
	await shot('11d-protokoll-rueckgaengig', true, entry('Notiz-Wächter (Mac)'), false, 'start');

	// In the protocol.
	await create('Mail-Wächter (Mac)');
	await page.goto('/settings/brain-vollmacht');
	if ((await list.getByTestId('bm-audit-more').count()) > 0) await list.getByTestId('bm-audit-more').click();
	const mail = entry('Mail-Wächter (Mac)');
	await expect(mail.getByTestId('bm-audit-undo')).toHaveText('Rückgängig: Verbindung widerrufen');
	await mail.getByTestId('bm-audit-undo').click();
	await expect(mail.getByTestId('bm-audit-undo-confirm')).toContainText(ASK('Mail-Wächter (Mac)'));
	await expect(mail.getByTestId('bm-audit-undo-no')).toBeFocused();
	await shot('11e-protokoll-frage', false, mail, false, 'start');
	await shot('11e-protokoll-frage', true, mail, false, 'start');
	// Cancel gives the focus back to the protocol button, not to the same change under "Verbundene Apps" on this page.
	await mail.getByTestId('bm-audit-undo-no').click();
	await expect(mail.getByTestId('bm-audit-undo')).toBeFocused();
	await mail.getByTestId('bm-audit-undo').click();
	await mail.getByTestId('bm-audit-undo-yes').click();
	await expect(mail.getByTestId('bm-audit-undo-done')).toHaveText(DONE);
	await expect(mail.getByTestId('bm-audit-undone')).toBeVisible();
	expect(await active('Mail-Wächter (Mac)')).toBe(0);
	await shot('11f-protokoll-nachher', false, mail, false, 'start');
	await shot('11f-protokoll-nachher', true, mail, false, 'start');
});

test('throwaway instance for keyboard and focus checks (scripts/verbindungen-wegwerf.sh, E2E_HOLD=1 only)', async () => {
	test.skip(!process.env.E2E_HOLD, 'manual check only: scripts/verbindungen-wegwerf.sh');
	test.setTimeout(0);
	// A fresh request on top of the state above: duplicates, restore, undo, the protocol and an open card are all there.
	await mcp(api, brain.token, 'request_connection', { name: 'Wächter (Mac)', addProjectIDs: [newsletter], quote: 'Lino: Prüfung von Tastatur und Fokus' });
	await openConnections();
	// The Playwright inspector opens; the browser window stays signed in until "Resume" or Ctrl+C.
	await page.pause();
});
