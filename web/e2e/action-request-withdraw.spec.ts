import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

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

// Card 5E80AD8D (builds on the bundles of card E0BAE513): the agent withdraws its own open deletion requests. Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/action-request-withdraw.spec.ts --project=chromium
// The agent side is a real MCP connection (OAuth with PKCE) that uploads files and asks to delete them in one call.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const ORIGIN = process.env.E2E_BASE_URL ?? 'http://localhost:25173';
const SHOTS = process.env.WITHDRAW_SHOTS;
test.describe.configure({ mode: 'serial' });
let page: Page;
let access = '';
let taskID = '';
let attachments: string[] = [];
const json = { headers: { 'Content-Type': 'application/json' } };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpMIQAAAABJRU5ErkJggg==', 'base64');
const names = ['startseite-entwurf-1.png', 'startseite-entwurf-2.png', 'startseite-entwurf-3.png', 'startseite-mobil-alt.png', 'startseite-dunkel-alt.png'];

async function mcp(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
	const r = await page.request.post('/mcp', {
		headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }
	});
	const body = await r.json();
	return { isError: body.result.isError, text: body.result.content[0].text };
}
/** A small page mock with its file name, so thumbnails can be told apart. */
async function picture(label: string, hue: number): Promise<Buffer> {
	const sheet = await page.context().newPage();
	await sheet.setViewportSize({ width: 320, height: 220 });
	await sheet.setContent(`<body style="margin:0;font:bold 26px sans-serif;background:hsl(${hue} 70% 88%)"><div style="height:60px;background:hsl(${hue} 60% 40%)"></div><div style="padding:16px">${label}</div><div style="margin:0 16px;height:50px;background:#fff"></div>`);
	const png = await sheet.screenshot();
	await sheet.close();
	return png;
}
async function upload(filename: string, task = taskID, image = png): Promise<string> {
	const checksum = createHash('sha256').update(image).digest('hex');
	const begun = await mcp('begin_task_upload', { taskID: task, filename, role: 'progress', mediaType: 'image/png', size: image.length, checksum });
	expect(begun.isError, begun.text).toBe(false);
	const { attachmentID, uploadURL, token } = JSON.parse(begun.text);
	const url = new URL(uploadURL);
	const put = await page.request.put(url.pathname + url.search, { headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${token}` }, data: image });
	expect(put.ok(), await put.text()).toBeTruthy();
	const done = await mcp('complete_task_upload', { attachmentID });
	expect(done.isError, done.text).toBe(false);
	return attachmentID;
}
const files = async () => ((await (await page.request.get(`/v1/tasks/${taskID}/attachments`)).json()) as { filename: string }[]).map((a) => a.filename).sort();
async function shot(name: string) {
	if (!SHOTS) return;
	for (const [size, w, h] of [['desktop', 1280, 800], ['handy', 390, 844]] as const) {
		await page.setViewportSize({ width: w, height: h });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await settleVisuals(page);
			await page.screenshot({ path: `${SHOTS}/${name}-${size}-${scheme}.png`, animations: 'disabled' });
		}
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ colorScheme: 'light' });
}
let requestIDs: string[] = [];

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext()).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Bundle Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Website' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Startseite neu' } })).json();
	taskID = task.id;
	const reg = await page.request.post('/oauth/register', { ...json, data: { client_name: 'Claude Code', redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' } });
	const clientID = ((await reg.json()) as { client_id: string }).client_id;
	const verifier = randomBytes(40).toString('hex');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	const authorize = await page.request.get('/oauth/authorize', {
		params: {
			response_type: 'code', client_id: clientID, redirect_uri: 'https://client.example/cb', scope: 'projects:read tasks:read tasks:write attachments:read attachments:write',
			state: 's', resource: `${ORIGIN}/mcp`, code_challenge: challenge, code_challenge_method: 'S256'
		}
	});
	expect(authorize.ok(), await authorize.text()).toBeTruthy();
	const consentToken = ((await authorize.json()) as { consent_token: string }).consent_token;
	const consent = await page.request.post('/oauth/consent', { ...json, data: { consent_token: consentToken, approve: true, project_ids: [project.id] } });
	const code = new URL(((await consent.json()) as { redirect_uri: string }).redirect_uri).searchParams.get('code');
	const token = await page.request.post('/oauth/token', {
		...json, data: { grant_type: 'authorization_code', client_id: clientID, resource: `${ORIGIN}/mcp`, code, redirect_uri: 'https://client.example/cb', code_verifier: verifier }
	});
	access = ((await token.json()) as { access_token: string }).access_token;
	for (const [i, name] of names.entries()) attachments.push(await upload(name, taskID, await picture(name.replace(/^startseite-|\.png$/g, ''), i * 67)));
});
test.afterAll(async () => {
	await page?.context().close();
});


test('the agent withdraws open requests; the bundle shrinks and then disappears, nothing is deleted', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	const asked = await mcp('delete_attachments', { attachmentIDs: attachments, reason: 'Durch die Bilder vom 4.12. ersetzt.' });
	requestIDs = JSON.parse(asked.text).actionRequestIDs;
	expect(requestIDs).toHaveLength(5);
	await page.goto('/for-you');
	const card = page.getByTestId('bundle-card');
	await expect(card.getByTestId('bundle-title')).toHaveText('5 Anhänge an „Startseite neu“ löschen');
	await shot('vorher-5-offen');

	for (const id of requestIDs.slice(0, 2)) expect(JSON.parse((await mcp('withdraw_action_request', { id })).text).state).toBe('withdrawn');
	await page.goto('/for-you');
	await expect(card.getByTestId('bundle-title')).toHaveText('3 Anhänge an „Startseite neu“ löschen');
	await shot('nach-zurueckziehen-3-offen');

	for (const id of requestIDs.slice(2)) expect(JSON.parse((await mcp('withdraw_action_request', { id })).text).state).toBe('withdrawn');
	await page.goto('/for-you');
	await expect(page.getByTestId('bundle-card')).toHaveCount(0);
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	await shot('alles-zurueckgezogen');
	expect(await files()).toHaveLength(5);
	// Decided or foreign requests cannot be withdrawn any more.
	const again = await mcp('withdraw_action_request', { id: requestIDs[0] });
	expect(again.isError).toBe(false);
	const unknown = await mcp('withdraw_action_request', { id: '00000000-0000-4000-8000-000000000000' });
	expect(unknown.isError).toBe(true);
});
