import { expect, test, type Page } from './support/systemprotokolle';

// Needs a fresh backend database with password login enabled or not (the password step is skipped when it is off).
// One person, three browsers: after revoking a passkey (and after changing the password) only the own session is left.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';

async function authenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	return { cdp, authenticatorId };
}

const status = async (page: Page) => (await page.request.get('/v1/me')).status();

test('revoking a passkey signs out every other browser and keeps this one', async ({ browser, page }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	const shots = process.env.E2E_SHOT_DIR;
	await page.setViewportSize({ width: 1280, height: 800 });
	const own = await authenticator(page);
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Anna Beispiel');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	// A second passkey ("old phone") is created, then moved into a second browser, which signs in with it.
	const first = (await own.cdp.send('WebAuthn.getCredentials', { authenticatorId: own.authenticatorId })).credentials;
	await own.cdp.send('WebAuthn.clearCredentials', { authenticatorId: own.authenticatorId });
	await page.goto('/settings/anmeldung');
	await page.getByLabel('Name des neuen Passkeys').fill('Altes Telefon');
	await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
	await expect(page.getByTestId('passkey-item')).toHaveCount(2);
	// The recovery section on the same page counts along.
	await expect(page.getByTestId('recovery-passkey-count')).toContainText('2');
	const phoneKey = (await own.cdp.send('WebAuthn.getCredentials', { authenticatorId: own.authenticatorId })).credentials[0];
	await own.cdp.send('WebAuthn.removeCredential', { authenticatorId: own.authenticatorId, credentialId: phoneKey.credentialId });
	for (const credential of first) await own.cdp.send('WebAuthn.addCredential', { authenticatorId: own.authenticatorId, credential });

	const other = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
	const phone = await authenticator(other);
	await phone.cdp.send('WebAuthn.addCredential', { authenticatorId: phone.authenticatorId, credential: phoneKey });
	await other.goto('/');
	await other.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	await expect(other.getByTestId('account-menu')).toBeVisible();
	expect(await status(other)).toBe(200);

	await page.goto('/settings/anmeldung');
	const row = page.getByTestId('passkey-item').filter({ hasText: 'Altes Telefon' });
	// The keys of a passkey are big enough to hit on a phone.
	await page.setViewportSize({ width: 390, height: 844 });
	for (const key of await row.getByRole('button').all()) expect((await key.boundingBox())!.height).toBeGreaterThanOrEqual(28);
	await page.setViewportSize({ width: 1280, height: 800 });
	await row.getByRole('button', { name: 'Widerrufen' }).click();
	await expect(row).toContainText('alle deine anderen Sitzungen werden abgemeldet');
	if (shots) await page.screenshot({ path: `${shots}/1-confirm-light.png` });
	await row.getByRole('button', { name: 'Widerrufen' }).last().click();
	await expect(page.getByTestId('account-info')).toContainText('Alle anderen Sitzungen wurden abgemeldet');
	await expect(page.getByTestId('recovery-passkey-count')).toContainText('1');
	if (shots) {
		await page.screenshot({ path: `${shots}/2-done-light.png` });
		await page.emulateMedia({ colorScheme: 'dark' });
		await page.screenshot({ path: `${shots}/2-done-dark.png` });
		await page.setViewportSize({ width: 390, height: 844 });
		await page.screenshot({ path: `${shots}/2-done-phone-dark.png` });
		await page.emulateMedia({ colorScheme: 'light' });
		await page.screenshot({ path: `${shots}/2-done-phone-light.png` });
		await page.setViewportSize({ width: 1280, height: 800 });
	}

	expect(await status(page)).toBe(200);
	expect(await status(other)).toBe(401);
	await other.reload();
	await expect(other.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
	if (shots) await other.screenshot({ path: `${shots}/3-other-signed-out-light.png` });
	await page.goto('/settings/konto');
	await expect(page.getByTestId('session-item')).toHaveCount(1);
	if (shots) await page.screenshot({ path: `${shots}/4-sessions-light.png`, fullPage: true });

	// Password change (secondary sign-in, only where the server allows it). The form has its own spec (password-change);
	// here the endpoint is called from this signed-in browser.
	const capabilities = (await (await page.request.get('/v1/auth/capabilities')).json()) as { password: boolean };
	if (capabilities.password) {
		const set = (password: string, currentPassword?: string) => page.request.post('/v1/me/password', { data: { username: 'anna', password, currentPassword } });
		expect((await set('correct horse battery')).status()).toBe(204);
		const script = await (await browser.newContext()).newPage();
		expect((await script.request.post('/v1/auth/password/login', { data: { username: 'anna', password: 'correct horse battery' } })).status()).toBe(200);
		expect((await set('battery staple horse', 'correct horse battery')).status()).toBe(204);
		expect(await status(script)).toBe(401);
		expect(await status(page)).toBe(200);
		await script.context().close();
	}
	await other.context().close();
});
