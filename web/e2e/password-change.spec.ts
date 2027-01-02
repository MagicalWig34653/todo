import { expect, test, type Page } from './support/systemprotokolle';

// Needs a fresh backend database with password login enabled (scripts/e2e-ci.sh sets it for this spec).
// One person, two browsers: the password form asks for the old password, and only the own session survives a change.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const OLD = 'correct horse battery';
const NEW = 'battery staple horse';

const status = async (page: Page) => (await page.request.get('/v1/me')).status();

test('changing the password asks for the old one and signs out the other browser', async ({ browser, page }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	const shots = process.env.E2E_PICTURES;
	// Each state is taken at three widths in both schemes, which alone takes most of the usual half minute.
	test.setTimeout(180_000);
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Anna Beispiel');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	const shoot = async (name: string) => {
		if (!shots) return;
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			for (const [device, size] of [['desktop', { width: 1280, height: 800 }], ['tablet', { width: 820, height: 1180 }], ['phone', { width: 390, height: 844 }]] as const) {
				await page.setViewportSize(size);
				await page.locator('[data-section="passwort"]').evaluate((el) => el.scrollIntoView({ block: 'start' }));
				// Colours move over after the scheme changed; the picture is taken once they have arrived.
				await page.waitForTimeout(600);
				await page.screenshot({ path: `${shots}/password-${name}-${device}-${scheme}.png`, animations: 'disabled' });
			}
		}
		await page.emulateMedia({ colorScheme: 'light' });
		await page.setViewportSize({ width: 1280, height: 800 });
	};
	// An account without a password is told so instead of getting a form.
	await page.goto('/settings/sign-in#password');
	await expect(page.getByTestId('password-none')).toBeVisible();
	await expect(page.getByTestId('password-form')).toHaveCount(0);
	await shoot('0-none');
	expect((await page.request.post('/v1/me/password', { data: { username: 'anna', password: OLD } })).status()).toBe(204);

	const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
	expect((await phone.request.post('/v1/auth/password/login', { data: { username: 'anna', password: OLD } })).status()).toBe(200);
	expect(await status(phone)).toBe(200);

	const form = page.getByTestId('password-form');
	// The three states around loading: still waiting, failed (with a way out), switched off on the server.
	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/capabilities', async (route) => {
		await held;
		await route.continue();
	});
	await page.reload();
	await expect(page.getByTestId('password-loading')).toBeVisible();
	await shoot('4-loading');
	release();
	await expect(form).toBeVisible();

	await page.unroute('**/v1/capabilities');
	await page.route('**/v1/capabilities', (route) => route.abort());
	await page.reload();
	await expect(page.getByTestId('password-retry')).toBeVisible();
	await shoot('5-load-failed');
	await page.unroute('**/v1/capabilities');
	await page.getByTestId('password-retry').click();
	await expect(form).toBeVisible();

	await page.route('**/v1/capabilities', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, json: { ...(await response.json()), password: false } });
	});
	await page.reload();
	await expect(page.getByTestId('password-off')).toContainText('wer Todolino betreibt');
	await shoot('6-off');
	await page.unroute('**/v1/capabilities');
	await page.reload();
	const fill = async (current: string, next: string, repeat = next) => {
		await form.getByLabel('Altes Passwort').fill(current);
		await form.getByLabel('Neues Passwort', { exact: true }).fill(next);
		await form.getByLabel('Neues Passwort wiederholen').fill(repeat);
		await form.getByRole('button', { name: 'Passwort ändern' }).click();
	};
	await shoot('1-form');

	await fill(OLD, NEW, 'something else entirely');
	await expect(form.getByRole('alert')).toContainText('stimmen nicht überein');
	await expect(form.getByLabel('Neues Passwort wiederholen')).toBeFocused();
	await fill('wrong wrong wrong', NEW);
	await expect(form.getByRole('alert')).toContainText('Das alte Passwort stimmt nicht.');
	await shoot('2-wrong');
	expect(await status(phone)).toBe(200);

	// While the change runs the key says so and takes no second send.
	let sends = 0;
	let answer!: () => void;
	const pending = new Promise<void>((r) => (answer = r));
	await page.route('**/v1/me/password', async (route) => {
		sends++;
		await pending;
		await route.continue();
	});
	await fill(OLD, NEW);
	const key = form.getByRole('button', { name: 'Passwort ändern' });
	await expect(key).toBeDisabled();
	await form.getByLabel('Neues Passwort wiederholen').press('Enter');
	await shoot('7-waiting');
	answer();
	await expect(page.getByTestId('password-done')).toContainText('Alle anderen Sitzungen wurden abgemeldet');
	await expect(form.getByLabel('Altes Passwort')).toHaveValue('');
	await expect(form.getByRole('alert')).toHaveCount(0);
	expect(sends).toBe(1);
	await shoot('3-done');
	expect(await status(page)).toBe(200);
	expect(await status(phone)).toBe(401);
	expect((await phone.request.post('/v1/auth/password/login', { data: { username: 'anna', password: OLD } })).status()).toBe(401);
	expect((await phone.request.post('/v1/auth/password/login', { data: { username: 'anna', password: NEW } })).status()).toBe(200);
	await phone.context().close();
});
