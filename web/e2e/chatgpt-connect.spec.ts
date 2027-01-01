import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card D59716DA: ChatGPT as MCP client, end to end against the running backend. Requests as ChatGPT sends them
// (OpenAI Apps SDK "Authentication"): dynamic registration with the stable redirect, `resource` on authorize and token,
// PKCE S256, form-encoded token request, MCP calls with `Origin: https://chatgpt.com`.
const REDIRECT = 'https://chatgpt.com/connector_platform_oauth_redirect';

test.describe.configure({ mode: 'serial' });
let page: Page;
let origin = '';

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'ChatGPT Tester');
	origin = new URL(page.url()).origin;
	for (const name of ['Für ChatGPT', 'Kunde Muster GmbH']) {
		const res = await page.request.post('/v1/projects', { data: { name, parentID: null }, headers: { Origin: origin } });
		expect(res.ok()).toBeTruthy();
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

test('ChatGPT connects: registration, consent, token, initialize and tools/list', async () => {
	const backend = process.env.BACKEND_URL ?? '';
	const resource = `${origin}/mcp`;
	const mcp = (body: object, token?: string) =>
		page.request.post(`${backend}/mcp`, {
			headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Origin: 'https://chatgpt.com',
				...(token ? { Authorization: `Bearer ${token}`, 'MCP-Protocol-Version': '2025-06-18' } : {}) },
			data: body
		});
	// Discovery: unauthenticated call → 401 with resource metadata (was 403 because of the Origin).
	const probe = await mcp({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'openai-mcp', version: '1.0.0' } } });
	expect(probe.status()).toBe(401);
	expect(probe.headers()['www-authenticate']).toContain('/.well-known/oauth-protected-resource/mcp');

	const reg = await page.request.post('/oauth/register', {
		data: { client_name: 'ChatGPT', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }
	});
	expect(reg.status()).toBe(201);
	const clientID = (await reg.json()).client_id as string;
	const verifier = randomBytes(32).toString('base64url');
	const params = new URLSearchParams({
		response_type: 'code', client_id: clientID, redirect_uri: REDIRECT, state: 'chatgpt', resource,
		code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
	});
	await page.goto(`/oauth/authorize?${params}`);
	await expect(page.getByRole('heading', { name: /ChatGPT möchte auf dein Todolino zugreifen/ })).toBeVisible();

	await page.getByRole('checkbox', { name: 'Für ChatGPT', exact: true }).check();
	let callback = '';
	await page.route(`${REDIRECT}**`, async (route) => {
		callback = route.request().url();
		await route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' });
	});
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await expect.poll(() => callback).not.toBe('');
	const back = new URL(callback);
	expect(back.searchParams.get('state')).toBe('chatgpt');
	const code = back.searchParams.get('code')!;

	const token = await page.request.post('/oauth/token', {
		form: { grant_type: 'authorization_code', client_id: clientID, code, redirect_uri: REDIRECT, code_verifier: verifier, resource }
	});
	expect(token.ok()).toBeTruthy();
	const access = (await token.json()).access_token as string;

	const init = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'openai-mcp', version: '1.0.0' } } }, access);
	expect(init.status()).toBe(200);
	expect((await init.json()).result.protocolVersion).toBe('2025-06-18');
	expect((await mcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, access)).status()).toBe(202);
	const list = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, access);
	expect(list.status()).toBe(200);
	expect(((await list.json()).result.tools as { name: string }[]).some((t) => t.name === 'list_projects')).toBeTruthy();
	const projects = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_projects', arguments: {} } }, access);
	const text = (await projects.json()).result.content[0].text as string;
	expect(text).toContain('Für ChatGPT');
	expect(text).not.toContain('Kunde Muster GmbH');
});
