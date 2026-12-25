import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcp, mcpCall } from './support/oauth';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card DD631E39, needs a fresh backend database: scripts/web-check.sh invite-confirmation
// Real backend, real MCP calls: what an agent connection, a runner job's token and the brain can reach, and the
// confirmation card the person gets when an agent invites somebody new into a team.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/invite-confirmation');
test.describe.configure({ mode: 'serial', timeout: 120_000 });

let page: Page;
let api: APIRequestContext;
let privateProject = '', newsletter = '';

async function call<T = Record<string, unknown>>(method: 'post' | 'put', path: string, data: Record<string, unknown> = {}): Promise<T> {
	const r = await page.request[method](path, { data, headers: { 'Content-Type': 'application/json' } });
	expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
	const text = await r.text();
	return (text ? JSON.parse(text) : {}) as T;
}

const project = async (name: string, parentID?: string) => (await call<{ id: string; version: number }>('post', '/v1/projects', { name, parentID }));

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Lino');
	await page.setViewportSize({ width: 1280, height: 900 });
	api = await request.newContext({ baseURL: test.info().project.use.baseURL });
	privateProject = (await project('Steuerunterlagen')).id;
});

test('an agent invites a new person: the person reads every project the team reaches, the agent none of them', async ({ browser }) => {
	const teamID = (await call<{ id: string }>('post', '/v1/teams', { name: 'Redaktion' })).id;
	const magazine = await project('Magazin');
	await call('put', `/v1/projects/${magazine.id}/owner`, { version: magazine.version, ownerType: 'team', ownerID: teamID });
	newsletter = (await project('Newsletter')).id;
	await call('put', `/v1/projects/${newsletter}/grants`, { principalType: 'team', principalID: teamID, role: 'edit' });
	const issue = await project('Frühjahrsausgabe', newsletter);
	await project('Titelgeschichte', issue.id);

	const token = (await call<{ token: string }>('post', '/v1/invitations')).token;
	const stranger = await signedInPage(browser, 'Mara Berg', token);
	const strangerID = ((await (await stranger.request.get('/v1/me')).json()) as { id: string }).id;
	await stranger.context().close();

	const agent = await connect(page, 'Planer', [privateProject], 'projects:read tasks:read teams:read teams:write');
	const invited = await mcpCall(api, agent.token, 'invite_team_member', { teamID, userID: strangerID });
	expect(invited.isError, invited.text).toBe(true);
	const pending = JSON.parse(invited.text) as { error: string; actionRequestID: string };
	expect(pending.error).toBe('confirmation_required');
	const read = await mcpCall(api, agent.token, 'get_action_request', { id: pending.actionRequestID });
	for (const name of ['Magazin', 'Newsletter', 'Frühjahrsausgabe', 'Titelgeschichte']) expect(read.text).not.toContain(name);

	await page.goto('/for-you');
	const card = page.getByTestId('confirm-card').first();
	await expect(card).toBeVisible();
	for (const name of ['Mara Berg', 'Redaktion', 'Magazin', 'Newsletter', 'Frühjahrsausgabe', 'Titelgeschichte']) {
		await expect(card.getByTestId('confirm-summary')).toContainText(name);
	}
	await expect(card.getByTestId('confirm-summary')).not.toContainText('Steuerunterlagen');

	mkdirSync(SHOTS, { recursive: true });
	for (const [size, width, height] of [['desktop', 1280, 900], ['phone', 390, 844]] as const) {
		await page.setViewportSize({ width, height });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await waitForStableVisuals(page);
			await page.screenshot({ path: join(SHOTS, `invite-${size}-${scheme}.png`), animations: 'disabled' });
		}
	}
});

test('a runner job token works on its card and reaches no account tool', async () => {
	const device = await call<{ code: string; deviceID: string }>('post', '/v1/agents/devices', { label: 'Mac' });
	const paired = await api.post('/v1/runner/pair', { data: { code: device.code } });
	const runner = ((await paired.json()) as { token: string }).token;
	const task = await call<{ id: string }>('post', '/v1/tasks', { projectID: privateProject, title: 'Belege sortieren' });
	const binding = await call<{ id: string }>('post', '/v1/agents/bindings', { projectID: privateProject, deviceID: device.deviceID, repositoryKey: randomUUID(), label: 'Checkout' });
	const job = await call<{ id: string }>('post', '/v1/agents/jobs', { id: randomUUID(), taskID: task.id, bindingID: binding.id, taskRevision: 1, mode: 'implement', scope: 'Belege sortieren' });
	const claimed = await api.post(`/v1/runner/jobs/${job.id}/claim`, { headers: { Authorization: `Bearer ${runner}` } });
	expect(claimed.ok(), await claimed.text()).toBeTruthy();
	const token = ((await claimed.json()) as { mcpToken: string }).mcpToken;

	await mcp(api, token, 'get_task', { id: task.id });
	for (const [tool, args] of [['list_labels', {}], ['create_label', { name: 'x', color: '#000000' }], ['list_filters', {}], ['list_runner_devices', {}], ['list_channel_messages', {}]] as const) {
		const r = await mcpCall(api, token, tool, args);
		expect(r, tool).toEqual({ isError: true, text: 'insufficient_scope' });
	}
});

test('the brain requests a sign-in that reaches further than its own: warning first, access only after the tap', async () => {
	const scopes = 'projects:read projects:write tasks:read';
	const brain = await connect(page, 'Brain', [privateProject], scopes);
	const stronger = await connect(page, 'Wächter', [privateProject, newsletter], `${scopes} sharing:write`);
	await call('put', '/v1/settings/brain-mandate', { grantID: brain.grantID, projectIDs: [privateProject] });
	const asked = await mcp(api, brain.token, 'request_connection', { grantID: stronger.grantID, quote: 'Bitte den Wächter neu anmelden.' });
	expect(String(asked.summary)).not.toContain('Newsletter');
	const collect = async () => {
		const r = await api.post('/oauth/token', { form: { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: String(asked.clientID), device_code: String(asked.deviceCode) } });
		return { status: r.status(), body: (await r.json()) as { error?: string; access_token?: string } };
	};
	expect((await collect()).body.error).toBe('authorization_pending');

	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	const card = page.getByTestId('confirm-card').filter({ has: page.getByTestId('confirm-excess') });
	await expect(card.getByTestId('confirm-excess')).toContainText('Achtung: mehr Zugriff als das Brain selbst');
	await expect(card.getByTestId('confirm-excess')).toContainText('Projekte: Newsletter');
	await expect(card.getByTestId('confirm-excess')).toContainText('Rechte: ');
	await expect(card.getByTestId('confirm-summary')).not.toContainText('Achtung');
	for (const [size, width, height] of [['desktop', 1280, 900], ['phone', 390, 844]] as const) {
		await page.setViewportSize({ width, height });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await waitForStableVisuals(page);
			await page.screenshot({ path: join(SHOTS, `warning-${size}-${scheme}.png`), animations: 'disabled' });
		}
	}

	await card.getByRole('button', { name: 'Trotzdem erlauben' }).click();
	await expect(page.getByTestId('confirm-outcome').first()).toHaveAttribute('data-tone', 'success');
	const collected = await collect();
	expect(collected.status).toBe(200);
	expect(collected.body.access_token).toBeTruthy();
});
