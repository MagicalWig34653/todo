import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from './support/systemprotokolle';
import { waitForStableVisuals } from './support/visuals';

// Sign-in, setup, recovery, consent, e-mail confirmation, GitHub return and the help pages in the v2 design (card C6A0549B).
// Needs a fresh backend database: scripts/web-check.sh sign-in-help-design. SIGN_IN_SHOTS=<dir> writes pictures (phone,
// tablet and desktop, light grey and dark).
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.SIGN_IN_SHOTS;
const SIZES = { desktop: { width: 1280, height: 860 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } } as const;

// Each check takes six pictures.
test.describe.configure({ mode: 'serial', timeout: 180_000 });
let page: Page;
// Chrome allows one internal authenticator at a time.
let removeAuthenticator: () => Promise<unknown>;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ viewport: SIZES.desktop, locale: 'de-DE', reducedMotion: 'reduce' })).newPage();
});
test.afterAll(async () => {
	await page?.context().close();
});

async function authenticator() {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	return () => cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
}

/**
 * All sizes: nothing scrolls sideways. With SIGN_IN_SHOTS also pictures in light grey and dark: the whole page, or the screen
 * from `section` on (the help page holds every section below one another and is far too long for one picture).
 */
async function check(name: string, section?: string) {
	for (const [size, viewport] of Object.entries(SIZES)) {
		await page.setViewportSize(viewport);
		await waitForStableVisuals(page);
		const { doc, inner } = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
		expect(doc, `${name} ${size}: page scrolls sideways`).toBeLessThanOrEqual(inner);
		if (size === 'phone') {
			const low = await page.evaluate(() =>
				[...document.querySelectorAll('[data-testid=auth-casing] :is([data-slot=button], input:not([type=checkbox]), label:has([type=checkbox])), :is([data-testid=help-start], [data-testid=about], [data-testid=claude-connect]) [data-slot=button]')]
					.filter((el) => el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height < 43.5)
					.map((el) => el.outerHTML.slice(0, 120))
			);
			expect(low, `${name}: controls lower than 44 px`).toEqual([]);
		}
		if (!SHOTS) continue;
		mkdirSync(SHOTS, { recursive: true });
		for (const look of ['light', 'dark'] as const) {
			await page.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), look === 'dark');
			if (section) await page.getByTestId(section).evaluate((el) => el.scrollIntoView({ block: 'start' }));
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${SHOTS}/${name}-${size}-${look}.png`, fullPage: !section, animations: 'disabled' });
		}
		await page.evaluate(() => document.documentElement.classList.remove('dark'));
	}
	await page.setViewportSize(SIZES.desktop);
}

/** The device casing with its dot screen and logo: the frame of every page outside the workspace. */
async function framed() {
	await expect(page.getByTestId('auth-casing')).toBeVisible();
	await expect(page.getByTestId('auth-screen').getByTestId('app-logo')).toBeVisible();
	await expect(page.getByTestId('auth-dots')).toHaveCSS('background-image', /radial-gradient/);
	await expect(page.getByTestId('auth-dots')).toHaveCSS('mask-image', /radial-gradient/);
	const ground = await page.locator('main').evaluate((el) => getComputedStyle(el).backgroundColor);
	await expect(page.locator('html')).toHaveCSS('background-color', ground);
}

test('sign-in, setup, confirm e-mail and the way back from GitHub stand in the device casing', async () => {
	await page.goto('/');
	await framed();
	for (const name of ['Mit Wiederherstellungscode anmelden', 'Ersteinrichtung starten'])
		await expect(page.getByRole('link', { name })).toHaveAttribute('data-slot', 'button');
	// No account yet: the first setup is the one main key and stands above the sign-in that cannot work yet.
	const setup = page.getByRole('link', { name: 'Ersteinrichtung starten' });
	const passkey = page.getByRole('button', { name: 'Mit Passkey anmelden' });
	await expect(setup).toHaveClass(/--primary-bottom/);
	await expect(passkey).not.toHaveClass(/--primary-bottom/);
	expect((await setup.boundingBox())!.y).toBeLessThan((await passkey.boundingBox())!.y);
	await check('login');

	await page.goto('/setup');
	await framed();
	await expect(page.getByRole('link', { name: 'Zur Anmeldung' })).toHaveAttribute('data-slot', 'button');
	await check('setup');

	await page.goto('/confirm-email');
	await framed();
	await expect(page.getByTestId('auth-status')).toContainText('Bestätigungslink');
	await check('confirm-email-missing');

	await page.goto('/github/callback');
	await framed();
	await expect(page.getByTestId('github-return-status')).not.toHaveAttribute('data-phase', 'working');
	await check('github-return');
});

test('recovery shows its two steps and a readable error', async () => {
	await page.goto('/recover');
	await framed();
	await expect(page.getByTestId('recovery-step')).toContainText('Schritt 1 von 2');
	await page.getByLabel('Wiederherstellungscode').fill('not-a-code');
	await page.getByRole('button', { name: 'Code einlösen' }).click();
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByRole('alert').getByTestId('note-lamp')).toBeVisible();
	// The message stands at the field, above the key, and the field names it.
	const field = page.getByLabel('Wiederherstellungscode');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(field).toHaveAccessibleDescription(/ungültig/);
	expect((await page.getByRole('alert').boundingBox())!.y).toBeLessThan((await page.getByRole('button', { name: 'Code einlösen' }).boundingBox())!.y);
	await check('recover-error');
});

test('setup with a passkey, then the help pages', async () => {
	removeAuthenticator = await authenticator();
	await page.goto('/setup#code=' + encodeURIComponent(BOOTSTRAP_TOKEN));
	await expect(page.getByTestId('setup-code-prefilled').getByTestId('note-lamp')).toHaveAttribute('data-tone', 'ok');
	await expect(page.getByTestId('setup-code-prefilled')).toHaveText('Der Code aus dem Link ist eingetragen.');
	await page.getByLabel('Anzeigename').fill('Jonas Berger');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	await page.goto('/settings/help');
	await expect(page.getByTestId('help-step')).toHaveText(['01', '02', '03', '04']);
	await check('help-start', 'help-start');
	await page.goto('/settings/help#shortcuts');
	await expect(page.getByTestId('shortcut-list').locator('kbd')).toHaveCount(4);
	await check('help-shortcuts', 'shortcut-list');
	await page.goto('/settings/help#agent-manual');
	await expect(page.getByTestId('manual-content')).toHaveAttribute('data-slot', 'card');
	await expect(page.getByTestId('manual-content')).not.toContainText('<!--');
	await check('help-manual', 'manual-content');
	await page.goto('/settings/help#about');
	await expect(page.getByTestId('about-status')).toHaveText('bereit');
	await expect(page.getByTestId('about')).not.toContainText(/PWA|Commit|Repository/);
	await check('help-about', 'about');
	await page.goto('/settings/agent-access#mcp');
	await page.getByTestId('claude-check').click();
	await expect(page.getByTestId('claude-check-results')).toBeVisible();
	await check('help-claude', 'claude-connect');
});

test('recovery code from the account leads to step 2 and a new passkey', async () => {
	await page.goto('/settings');
	await page.getByTestId('settings-link-konto').click();
	const account = (await page.getByTestId('account-id').innerText()).trim();
	await page.getByTestId('settings-link-verwaltung-konten').click();
	await page.getByLabel('Konto-ID', { exact: true }).fill(account);
	await page.getByRole('button', { name: 'Code ausstellen' }).click();
	const token = (await page.getByTestId('recovery-code').innerText()).trim();

	await page.goto('/recover#code=' + encodeURIComponent(token));
	await page.getByRole('button', { name: 'Code einlösen' }).click();
	await expect(page.getByTestId('recovery-step')).toContainText('Schritt 2 von 2');
	await check('recover-step2');
	// The first authenticator already holds a passkey of this account: register on a second one.
	await page.context().clearCookies();
	await removeAuthenticator();
	await authenticator();
	await page.getByRole('button', { name: 'Neuen Passkey erstellen' }).click();
	await expect(page.getByTestId('recovery-done')).toBeVisible();
	await check('recover-done');
});

test('consent: sign in, choose a project, both keys', async () => {
	await page.goto('/');
	await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	const origin = new URL(page.url()).origin;
	for (const name of ['Hofladen-Webshop', 'Vereinsfest mit einem sehr langen Namen, der umbrechen muss']) {
		const made = await page.request.post('/v1/projects', { data: { name }, headers: { Origin: origin } });
		expect(made.ok()).toBeTruthy();
	}
	const registered = await page.request.post('/oauth/register', {
		data: { client_name: 'Claude Code', redirect_uris: ['http://127.0.0.1:59999/callback'], token_endpoint_auth_method: 'none' }
	});
	const params = new URLSearchParams({
		response_type: 'code',
		client_id: (await registered.json()).client_id,
		redirect_uri: 'http://127.0.0.1:59999/callback',
		scope: 'projects:read tasks:read tasks:write comments:write',
		state: 'design',
		code_challenge: createHash('sha256').update(randomBytes(32)).digest('base64url'),
		code_challenge_method: 'S256'
	});
	// The PWA route; /oauth/authorize itself is answered by the server's own consent page.
	await page.goto(`/consent?${params}`);
	await expect(page.getByTestId('consent-heading')).toBeVisible();
	await framed();
	await expect(page.getByTestId('consent-scopes').getByRole('listitem')).toHaveCount(4);
	await expect(page.getByTestId('consent-projects').getByRole('checkbox')).toHaveCount(2);
	const box = (await page.getByTestId('consent-projects').getByRole('checkbox').first().boundingBox())!;
	expect(box.height, 'the checkbox is not stretched').toBeLessThanOrEqual(box.width + 1);
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await expect(page.getByTestId('consent-error')).toBeVisible();
	await check('consent');
});
