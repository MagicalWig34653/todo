import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { expect, test, type Cookie, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Real OAuth run against the running backend: dynamic client registration, logged-out authorize redirects to the
// login, passkey login returns to the (server-rendered) consent page, screenshots, approval and token scopes.
// Screenshots go to E2E_SHOT_DIR when set (never into the repo).
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.E2E_SHOT_DIR;
// Not port 9: WebKit refuses navigations to restricted ports (discard) before Playwright can route them.
const CALLBACK = 'http://127.0.0.1:59999/callback';

test.describe.configure({ mode: 'serial' });
let page: Page;
let authorizeUrl = '';
let clientID = '';
// Firefox/WebKit have no virtual authenticator: their session comes from a Chromium helper, so the passkey login step is replaced by restoring that session cookie.
let chromiumPasskey = true;
let savedCookies: Cookie[] = [];
let verifier = '';
let appOrigin = '';

// fullPage: false shows what a device shows; a full-page picture would draw the sticky bar across the middle.
async function shot(name: string, fullPage = true) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Consent Tester');
	chromiumPasskey = browser.browserType().name() === 'chromium';
});
test.afterAll(async () => {
	await page?.context().close();
});

test('set up account and projects, then sign out', async () => {
	appOrigin = new URL(page.url()).origin;
	// Projects through the cookie session (same origin).
	const make = async (name: string, parentID: string | null) => {
		const res = await page.request.post('/v1/projects', { data: { name, parentID }, headers: { Origin: new URL(page.url()).origin } });
		expect(res.ok()).toBeTruthy();
		return (await res.json()).id as string;
	};
	const home = await make('Haushalt', null);
	await make('Küche und Esszimmer mit einem sehr langen Namen, der umbrechen muss', home);
	await make('Steuererklärung', null);
	await make('Reise', null);

	if (chromiumPasskey) {
		await page.getByTestId('account-menu').click();
		await page.getByTestId('settings-link-konto').click();
		await page.getByTestId('settings-logout').click();
	} else {
		savedCookies = await page.context().cookies();
		await page.context().clearCookies();
		await page.goto('/');
	}
	await expect(page.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
});

test('logged-out authorize redirects to login and returns to consent after passkey login', async () => {
	const origin = new URL(page.url()).origin;
	const reg = await page.request.post('/oauth/register', {
		data: { client_name: 'Claude Code', redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' }
	});
	expect(reg.ok()).toBeTruthy();
	clientID = (await reg.json()).client_id;
	verifier = randomBytes(32).toString('base64url');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	const params = new URLSearchParams({
		response_type: 'code',
		client_id: clientID,
		redirect_uri: CALLBACK,
		scope: 'projects:read tasks:read tasks:write comments:write sharing:write',
		state: 'st a+te&x=1',
		code_challenge: challenge,
		code_challenge_method: 'S256'
	});
	authorizeUrl = `${origin}/oauth/authorize?${params}`;

	await page.goto(authorizeUrl);
	await expect(page).toHaveURL(/\/login\?next=%2Foauth%2Fauthorize%3F/);
	await expect(page.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
	await shot('login-redirect');

	if (chromiumPasskey) await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	else {
		await page.context().addCookies(savedCookies);
		await page.goto(authorizeUrl);
	}
	await page.waitForURL(/\/oauth\/authorize\?/);
	// The OAuth query comes back unchanged.
	expect(new URL(page.url()).search).toBe(`?${params}`);
	await expect(page.getByRole('heading', { name: /Claude Code möchte auf dein Todolino zugreifen/ })).toBeVisible();
});

test('hostile next values never leave the origin', async () => {
	for (const next of ['//evil.example', 'https://evil.example/', '/\\evil.example', '/oauth/authorize%0d%0aX:1', '/v1/me']) {
		await page.goto(`/login?next=${encodeURIComponent(next)}`);
		// This account is already signed in: wait for the authenticated shell to finish rendering the address.
		await expect(page.getByTestId('account-menu')).toBeVisible();
		expect(new URL(page.url()).pathname, next).toBe('/login');
	}
	await page.goto(authorizeUrl);
	await expect(page.getByRole('heading', { name: /möchte auf dein Todolino zugreifen/ })).toBeVisible();
});

test('consent page is built like the device and keeps its protecting headers', async () => {
	const response = await page.goto(authorizeUrl);
	const headers = response!.headers();
	expect(headers['content-security-policy']).toContain("default-src 'none'; script-src 'sha256-");
	expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
	expect(headers['x-frame-options']).toBe('DENY');
	expect(headers['referrer-policy']).toBe('no-referrer');
	expect(headers['cache-control']).toBe('no-store');
	await expect(page.locator('.device .screen .dots')).toHaveCSS('background-image', /radial-gradient/);
	await expect(page.locator('.screen img')).toHaveJSProperty('complete', true);
	expect(await page.locator('.screen img').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
	await expect(page.locator('.module h1')).toBeVisible();
	// The app's own font, not a fallback.
	expect(await page.evaluate(async () => (await document.fonts.load("16px 'Geist Variable'")).length)).toBeGreaterThan(0);
	// The colour scheme chosen in the app wins over the system.
	await page.emulateMedia({ colorScheme: 'light' });
	await page.evaluate(() => localStorage.setItem('todo.theme', 'dark'));
	await page.reload();
	await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
	await page.evaluate(() => localStorage.removeItem('todo.theme'));
	await page.reload();
	await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
});

test('consent page renders cleanly in all sizes and themes', async () => {
	const sizes = [
		{ name: 'desktop', width: 1280, height: 900 },
		{ name: '390', width: 390, height: 844 },
		{ name: '320', width: 320, height: 640 }
	];
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const s of sizes) {
			await page.setViewportSize({ width: s.width, height: s.height });
			await expect(page.getByRole('button', { name: 'Erlauben' })).toBeVisible();
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
			expect(overflow, `${scheme} ${s.name}`).toBeLessThanOrEqual(0);
			await shot(`consent-${scheme}-${s.name}`);
		}
	}
	// 200 % text size
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
	expect(overflow).toBeLessThanOrEqual(0);
	// Neither a button text nor the logo and name may stick out of their surface.
	const clipped = await page.evaluate(() => {
		const screen = document.querySelector('.screen')!.getBoundingClientRect();
		const outside = [...document.querySelectorAll('.screen > :not(.dots)')].filter((e) => {
			const box = e.getBoundingClientRect();
			return box.left < screen.left || box.right > screen.right;
		});
		const tight = [...document.querySelectorAll('.bar .btn')].filter((e) => e.scrollWidth > e.clientWidth);
		return [...outside, ...tight].map((e) => e.textContent || e.tagName);
	});
	expect(clipped).toEqual([]);
	await shot('consent-light-200pct-top', false);
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await shot('consent-light-200pct-end', false);
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.evaluate(() => (document.documentElement.style.fontSize = ''));
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 900 });
});

test('a failed request says what to do next and keeps the page usable', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole('checkbox', { name: 'Haushalt', exact: true }).check();
	const message = page.getByRole('alert');
	const allow = page.getByRole('button', { name: 'Erlauben' });
	const deny = page.getByRole('button', { name: 'Ablehnen' });
	const pictures = async (name: string) => {
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await shot(`${name}-${scheme}`, false);
		}
		await page.emulateMedia({ colorScheme: 'light' });
	};

	// The connection drops: both buttons come back.
	await page.route('**/oauth/consent', (route) => route.abort('internetdisconnected'));
	for (const button of [allow, deny]) {
		await button.click();
		await expect(message).toHaveText('Keine Verbindung. Prüfe dein Netz und versuche es noch einmal.');
		await expect(message).toBeInViewport();
		await expect(allow).toBeEnabled();
		await expect(deny).toBeEnabled();
	}
	await pictures('consent-offline');
	await page.unroute('**/oauth/consent');

	for (const [status, text, name] of [
		[500, 'Das hat nicht geklappt. Versuche es in einem Moment noch einmal.', 'consent-server-error'],
		[400, 'Das hat nicht geklappt. Lade die Seite neu. Hilft das nicht, starte das Verbinden im Programm noch einmal.', 'consent-rejected']
	] as const) {
		await page.route('**/oauth/consent', (route) => route.fulfill({ status, contentType: 'application/json', body: '{}' }));
		await deny.click();
		await expect(message).toHaveText(text);
		await expect(message).toBeInViewport();
		await expect(deny).toBeEnabled();
		await pictures(name);
		await page.unroute('**/oauth/consent');
	}

	// A request the server does not know.
	await page.goto(`${appOrigin}/oauth/authorize?client_id=unknown`);
	await expect(page.getByRole('heading', { name: 'Anfrage ungültig' })).toBeVisible();
	await expect(page.getByText('Schließe diese Seite und starte das Verbinden im Programm noch einmal.')).toBeVisible();
	await pictures('consent-invalid');

	// The server cannot answer while the page loads.
	await page.route('**/oauth/authorize?*', (route) =>
		route.request().resourceType() === 'document' ? route.continue() : route.fulfill({ status: 503, body: '' })
	);
	await page.goto(authorizeUrl);
	await expect(page.getByText('Die Seite konnte nicht geladen werden. Prüfe dein Netz und lade sie neu.')).toBeVisible();
	await page.unroute('**/oauth/authorize?*');

	// The long list is part of the page, not a scroll box inside it.
	await page.goto(authorizeUrl);
	await expect(allow).toBeVisible();
	expect(await page.locator('.plist').first().evaluate((e) => getComputedStyle(e).overflowY)).toBe('visible');
	await page.setViewportSize({ width: 1280, height: 900 });
});

test('approve issues a token with exactly the requested scopes', async () => {
	await page.getByRole('checkbox', { name: 'Haushalt', exact: true }).check();
	let callback = '';
	await page.route(`${CALLBACK}**`, async (route) => {
		callback = route.request().url();
		await route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' });
	});
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await expect.poll(() => callback).not.toBe('');
	const url = new URL(callback);
	expect(url.searchParams.get('state')).toBe('st a+te&x=1');
	const code = url.searchParams.get('code')!;
	expect(code).toBeTruthy();

	const token = await page.request.post('/oauth/token', {
		form: { grant_type: 'authorization_code', client_id: clientID, code, redirect_uri: CALLBACK, code_verifier: verifier }
	});
	expect(token.ok()).toBeTruthy();
	const body = await token.json();
	expect(body.scope.split(' ').sort()).toEqual(['comments:write', 'projects:read', 'sharing:write', 'tasks:read', 'tasks:write']);
	expect(body.access_token).toBeTruthy();
});

// ---- Connection name (`connection_name`, default `default_name`, at most 80 characters) on the server-rendered page ----

async function registerClient(clientName: string) {
	const reg = await page.request.post('/oauth/register', {
		data: { client_name: clientName, redirect_uris: [CALLBACK], token_endpoint_auth_method: 'none' }
	});
	expect(reg.ok()).toBeTruthy();
	const id = (await reg.json()).client_id as string;
	const nameVerifier = randomBytes(32).toString('base64url');
	const query = new URLSearchParams({
		response_type: 'code',
		client_id: id,
		redirect_uri: CALLBACK,
		scope: 'projects:read tasks:read',
		state: 'n',
		code_challenge: createHash('sha256').update(nameVerifier).digest('base64url'),
		code_challenge_method: 'S256'
	});
	return { id, verifier: nameVerifier, url: `${appOrigin}/oauth/authorize?${query}` };
}

async function exchange(client: { id: string; verifier: string }, code: string): Promise<string> {
	const token = await page.request.post('/oauth/token', {
		form: { grant_type: 'authorization_code', client_id: client.id, code, redirect_uri: CALLBACK, code_verifier: client.verifier }
	});
	expect(token.ok()).toBeTruthy();
	return (await token.json()).access_token as string;
}

async function connectionName(access: string): Promise<string> {
	// The Vite dev proxy does not forward /mcp; talk to the backend directly when BACKEND_URL is set.
	const r = await page.request.post(`${process.env.BACKEND_URL ?? ''}/mcp`, {
		headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_connection', arguments: {} } }
	});
	return JSON.parse((await r.json()).result.content[0].text).name as string;
}

async function approveOnPage(): Promise<string> {
	await page.getByRole('checkbox', { name: 'Haushalt', exact: true }).check();
	let callback = '';
	await page.route(`${CALLBACK}**`, async (route) => {
		callback = route.request().url();
		await route.fulfill({ status: 200, contentType: 'text/html', body: 'ok' });
	});
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await expect.poll(() => callback).toContain('code=');
	return new URL(callback).searchParams.get('code')!;
}

test('consent page: name field is prefilled with the default, capped at 80, a custom name is stored and shown in settings', async () => {
	const client = await registerClient('Namens-Client');
	await page.goto(client.url);
	const field = page.getByLabel('Name der Verbindung');
	await expect(field).toHaveValue('Namens-Client');
	await expect(field).toHaveAttribute('maxlength', '80');
	await field.fill('Mac mini Claude Code');
	const access = await exchange(client, await approveOnPage());
	expect(await connectionName(access)).toBe('Mac mini Claude Code');

	await page.goto('/settings/connections');
	await expect(page.getByTestId('oauth-grant').filter({ hasText: 'Mac mini Claude Code' })).toBeVisible();
});

test('consent page: an untouched field keeps the default name', async () => {
	const client = await registerClient('Standard-Client');
	await page.goto(client.url);
	await expect(page.getByLabel('Name der Verbindung')).toHaveValue('Standard-Client');
	expect(await connectionName(await exchange(client, await approveOnPage()))).toBe('Standard-Client');
});

test('consent endpoint: 81 characters are rejected with invalid_name and the request stays usable, 80 are accepted', async () => {
	const client = await registerClient('Grenz-Client');
	const origin = appOrigin;
	// Without Accept: text/html the authorize endpoint speaks the JSON contract the consent page uses.
	const pending = await page.request.get(client.url);
	expect(pending.ok()).toBeTruthy();
	const offer = await pending.json();
	expect(offer.default_name).toBe('Grenz-Client');
	const projects = (await (await page.request.get('/v1/projects')).json()) as { id: string; name: string }[];
	const home = projects.find((p) => p.name === 'Haushalt')!.id;
	const consent = (name: string) =>
		page.request.post('/oauth/consent', {
			headers: { Origin: origin },
			data: { consent_token: offer.consent_token, approve: true, project_ids: [home], connection_name: name }
		});

	const tooLong = await consent('x'.repeat(81));
	expect(tooLong.status()).toBe(400);
	expect(await tooLong.text()).toContain('invalid_name');

	const exact = 'y'.repeat(80);
	const ok = await consent(exact);
	expect(ok.ok()).toBeTruthy();
	const code = new URL((await ok.json()).redirect_uri).searchParams.get('code')!;
	expect(await connectionName(await exchange(client, code))).toBe(exact);
});
