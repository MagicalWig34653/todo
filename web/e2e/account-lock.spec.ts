import { expect, test, type Page } from './support/systemprotokolle';

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/account-lock.spec.ts --project=chromium
// A (administrator) locks, unlocks and anonymizes B; C anonymizes themselves; A, the last administrator, cannot.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';

test.describe.configure({ mode: 'serial' });
let a: Page;
let b: Page;
let c: Page;
let bID = '';

async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
async function api(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown) {
	const res = await page.request[method](url, method === 'get' ? undefined : { data: data ?? {}, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return res.status() === 204 ? null : res.json();
}
async function join(browser: import('@playwright/test').Browser, name: string, token: string): Promise<Page> {
	const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
	await virtualAuthenticator(page);
	await page.goto(`/setup?token=${token}`);
	await page.getByLabel('Anzeigename').fill(name);
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	return page;
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	a = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
	await virtualAuthenticator(a);
	await a.goto('/setup');
	await a.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await a.getByLabel('Anzeigename').fill('Anna Admin');
	await a.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(a.getByTestId('account-menu')).toBeVisible();
	b = await join(browser, 'Ben Gesperrt', ((await api(a, 'post', '/v1/invitations')) as { token: string }).token);
	bID = ((await (await b.request.get('/v1/me')).json()) as { id: string }).id;
	c = await join(browser, 'Cleo Selbst', ((await api(a, 'post', '/v1/invitations')) as { token: string }).token);
});
test.afterAll(async () => {
	await a?.context().close();
	await b?.context().close();
	await c?.context().close();
});

test('admin disables B: status chip, B is signed out and sees a clear message on sign-in', async () => {
	await a.goto('/settings/admin-accounts');
	await expect(a.getByTestId(`admin-status-${bID}`)).toHaveText('Aktiv');
	// The own account offers no lock actions.
	await expect(a.locator('[data-testid^="admin-disable-"]')).toHaveCount(2);
	await a.getByTestId(`admin-disable-${bID}`).click();
	const dialog = a.getByTestId('admin-lock-dialog');
	await expect(dialog).toContainText('Ben Gesperrt');
	await expect(dialog).toContainText('Du kannst das Konto jederzeit wieder entsperren');
	await dialog.getByTestId('admin-lock-confirm').click();
	await expect(a.getByTestId('admin-accounts-locked').getByTestId(`admin-status-${bID}`)).toHaveText('Gesperrt');
	await expect(a.getByTestId('admin-accounts').getByTestId(`admin-account-${bID}`)).toHaveCount(0);

	// B's session is invalid immediately.
	expect((await b.request.get('/v1/me')).status()).toBe(401);
	await b.reload();
	await expect(b.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
	// Signing in with the (still stored) passkey is refused with a clear message.
	await b.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	await expect(b.getByText('Dieses Konto ist gesperrt. Wende dich an einen Administrator.')).toBeVisible();
	await expect(b.getByTestId('account-menu')).toHaveCount(0);
	// The assistant panel on the same page drops the locked account at once (one shared account list).
	await expect(a.getByTestId('assistant-admin-pick')).not.toContainText('Ben Gesperrt');
});

test('admin enables B again; B can sign in', async () => {
	await a.getByTestId(`admin-enable-${bID}`).click();
	await a.getByTestId('admin-lock-confirm').click();
	await expect(a.getByTestId('admin-accounts').getByTestId(`admin-status-${bID}`)).toHaveText('Aktiv');
	await b.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	await expect(b.getByTestId('account-menu')).toBeVisible();
});

test('admin locks B again and hands B\'s project to C; C sees it under "Meine Projekte"', async () => {
	await api(b, 'post', '/v1/projects', { name: 'Bens Projekt' });
	const cID = ((await (await c.request.get('/v1/me')).json()) as { id: string }).id;
	await a.getByTestId(`admin-disable-${bID}`).click();
	await a.getByTestId('admin-lock-confirm').click();
	const row = a.getByTestId('admin-accounts-locked').getByTestId(`admin-account-${bID}`);
	await expect(row).toContainText('Gesperrt');

	await row.getByTestId(`admin-transfer-${bID}`).click();
	const dialog = a.getByTestId('admin-transfer-dialog');
	await expect(dialog).toContainText('Bens Projekt');
	// The next step needs a target.
	await expect(dialog.getByTestId('admin-transfer-next')).toBeDisabled();
	await dialog.getByLabel('Konto-ID der Person').fill(cID);
	await dialog.getByTestId('admin-transfer-next').click();
	await expect(dialog.getByTestId('admin-transfer-summary')).toContainText('1 Projekte');
	await dialog.getByTestId('admin-transfer-submit').click();
	await expect(dialog.getByTestId('admin-transfer-done')).toContainText('1 Projekte');
	await dialog.getByTestId('admin-transfer-close').click();
	// Nothing left to transfer: the action disappears.
	await expect(row.getByTestId(`admin-transfer-${bID}`)).toHaveCount(0);
	// B stays locked.
	expect((await b.request.get('/v1/me')).status()).toBe(401);

	await c.goto('/');
	await expect(c.getByRole('region', { name: 'Meine Projekte' })).toContainText('Bens Projekt');
});

test('admin anonymizes B: irreversible, name replaced, no actions left', async () => {
	await a.getByTestId(`admin-anonymize-${bID}`).click();
	const dialog = a.getByTestId('admin-lock-dialog');
	await expect(dialog).toContainText('unwiderruflich');
	await dialog.getByTestId('admin-lock-confirm').click();
	const row = a.getByTestId('admin-accounts-locked').getByTestId(`admin-account-${bID}`);
	await expect(row).toContainText('Anonymisiert');
	await expect(row).toContainText('Ehemaliges Mitglied');
	await expect(a.getByText('Ben Gesperrt')).toHaveCount(0);
	await expect(row.getByRole('button')).toHaveCount(0);
	expect((await b.request.get('/v1/me')).status()).toBe(401);
});

test('accounts stay sorted whichever panel receives the account list last', async () => {
	// Any server order, and the second request (the assistant panel's) answers last.
	let calls = 0;
	let completed = 0;
	await a.route('**/v1/admin/users', async (route) => {
		const nth = ++calls;
		const res = await route.fetch();
		const body = (await res.json()) as unknown[];
		if (nth > 1) await new Promise((done) => setTimeout(done, 700));
		await route.fulfill({ response: res, json: body.reverse() });
		completed++;
	});
	await a.reload();
	await expect.poll(() => calls).toBeGreaterThan(1);
	await expect.poll(() => completed, { message: "both account list responses completed" }).toBeGreaterThan(1);
	const rows = a.getByTestId('admin-accounts').locator('[data-testid^="admin-account-"]');
	await expect(rows).toContainText(['Anna Admin', 'Cleo Selbst']);
	await a.unroute('**/v1/admin/users');
});

test('the last administrator cannot anonymize their own account', async () => {
	await a.goto('/settings/data');
	await a.getByTestId('data-lock-start').click();
	await a.getByTestId('data-lock-next').click();
	const confirm = a.getByTestId('data-lock-confirm');
	await expect(confirm).toBeDisabled();
	await a.getByTestId('data-lock-phrase').fill('ANONYMISIEREN');
	await confirm.click();
	await expect(a.getByTestId('data-lock-dialog')).toContainText('Du bist der letzte Administrator');
	expect((await a.request.get('/v1/me')).status()).toBe(200);
});

test('C downloads the export, then anonymizes themselves in two steps', async () => {
	await api(c, 'post', '/v1/projects', { name: 'Cleos Projekt' });
	await c.goto('/settings/data');
	// Card 29BFB96C: the panel names what the file lacks and who gives full access.
	await expect(c.getByText('Nicht enthalten sind auch Dateien, Profilbild, Geräte, Verbindungen, GitHub-Daten und Beiträge in Projekten, auf die du keinen Zugriff mehr hast.')).toBeVisible();
	await expect(c.getByText('Eine vollständige Auskunft bekommst du beim Betreiber dieses Servers.')).toBeVisible();
	const download = c.waitForEvent('download');
	await c.getByTestId('data-export').click();
	const file = await download;
	expect(file.suggestedFilename()).toMatch(/^todolino-export-\d{4}-\d{2}-\d{2}\.json$/);
	await expect(c.getByTestId('data-export-done')).toBeVisible();

	await c.getByTestId('data-lock-start').click();
	const dialog = c.getByTestId('data-lock-dialog');
	await expect(dialog).toContainText('Du wirst abgemeldet');
	await expect(dialog).toContainText('Das lässt sich nicht rückgängig machen');
	await c.getByTestId('data-lock-next').click();
	await expect(c.getByTestId('data-lock-confirm')).toBeDisabled();
	await c.getByTestId('data-lock-phrase').fill('anonymisieren');
	await c.getByTestId('data-lock-confirm').click();
	await expect(c.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
	expect((await c.request.get('/v1/me')).status()).toBe(401);

	// The administrator sees the account as anonymized, without the name.
	await a.goto('/settings/admin-accounts');
	await expect(a.getByTestId('admin-accounts-locked').locator('li[data-status="anonymized"]')).toHaveCount(2);
	await expect(a.getByText('Cleo Selbst')).toHaveCount(0);
});
