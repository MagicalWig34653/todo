import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session.js';

// Internal deploy targets (ADR 0039, addendum): a server administrator releases internal hosts and networks in the PWA; everybody
// else stays locked out, and loopback/link-local stay locked for everybody. Needs a fresh backend database with
// SETTINGS_ENCRYPTION_KEY and WITHOUT DEPLOY_PRIVATE_TARGETS, and no DEPLOY_ALLOW_PRIVATE_HOSTS (or `--env production`).
// With E2E_PRIVATE_SFTP_HOST (private address of a real SFTP server the backend can reach: user deploy, one file in `site`)
// the connection is tested for real; scripts/e2e-ci.sh starts that server. Screenshots (light and dark) go to E2E_SHOTS.
const SFTP_HOST = process.env.E2E_PRIVATE_SFTP_HOST;
const HOST = SFTP_HOST ?? '10.213.0.9';
const SHOTS = process.env.E2E_SHOTS;
const SETTING = 'security.deployPrivateTargets';
const NOT_ALLOWED = /Interne Adresse: Nur ein Server-Administrator .*Sicherheit & interne Ziele .*Interne Deploy-Ziele/;
const BLOCKED = /immer gesperrt/;
const json = { headers: { 'Content-Type': 'application/json' } };

test.describe.configure({ mode: 'serial' });
let admin: Page;
let guest: Page;
let projectID = '';
let targetID = '';

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	admin = await signedInPage(browser, 'Anna Admin');
	await admin.setViewportSize({ width: 1280, height: 900 });
	const r = await admin.request.post('/v1/projects', { ...json, data: { name: 'Intern' } });
	expect(r.ok(), await r.text()).toBeTruthy();
	projectID = ((await r.json()) as { id: string }).id;
});
test.afterAll(async () => {
	await admin?.context().close();
	await guest?.context().close();
});

const dialog = (p: Page) => p.getByTestId('deploy-targets-dialog');
const form = (p: Page) => dialog(p).getByTestId('deploy-form');
const rows = (p: Page) => dialog(p).getByTestId('deploy-target');

async function openTargets(p: Page) {
	await p.goto('/');
	// A shared project carries the owner in the accessible name of its row.
	await p.getByTestId('project-item').getByRole('button', { name: /^Intern/ }).first().click();
	await p.getByTestId('project-more').click();
	await p.getByTestId('deploy-targets-open').click();
	await expect(dialog(p)).toBeVisible();
}

async function fillTarget(p: Page, name: string, host: string) {
	await dialog(p).getByTestId('deploy-add').click();
	await form(p).getByLabel('Name', { exact: true }).fill(name);
	await form(p).getByLabel('Host').fill(host);
	await form(p).getByLabel('Basispfad').fill('site');
	await form(p).getByLabel('Benutzer').fill('deploy');
	await form(p).getByLabel('Passwort', { exact: true }).fill('sftp-Geheim-41d9');
	await form(p).getByTestId('deploy-save').click();
}

async function refusedOnSave(p: Page, host: string, message: RegExp) {
	await fillTarget(p, 'Gesperrt', host);
	await expect(form(p).getByTestId('deploy-form-error')).toHaveText(message);
	await form(p).getByRole('button', { name: 'Abbrechen' }).click();
}

async function saveList(value: string) {
	await admin.goto('/settings/admin-security');
	await expect(admin.getByTestId('server-settings-security')).toBeVisible();
	await admin.getByTestId(`srv-input-${SETTING}`).fill(value);
	await admin.getByTestId('srv-save').click();
}

/** Light and dark picture of what is on screen now. */
async function shots(p: Page, name: string) {
	if (!SHOTS) return;
	for (const mode of ['light', 'dark'] as const) {
		await p.emulateMedia({ colorScheme: mode });
		await p.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
		await p.waitForTimeout(300);
		await p.screenshot({ path: `${SHOTS}/${name}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
	}
	await p.emulateMedia({ colorScheme: 'light' });
	await p.evaluate(() => document.documentElement.classList.remove('dark'));
}

test('without a release an internal address is refused, and the message says who can release it', async () => {
	await openTargets(admin);
	await fillTarget(admin, 'Testserver', HOST);
	await expect(form(admin).getByTestId('deploy-form-error')).toHaveText(NOT_ALLOWED);
	await shots(admin, '1-ziel-ohne-freigabe');
	await form(admin).getByRole('button', { name: 'Abbrechen' }).click();
	await expect(rows(admin)).toHaveCount(0);
});

test('the administrator releases hosts and networks in the settings; always locked ranges cannot be entered', async () => {
	await admin.goto('/settings');
	await admin.getByTestId('settings-card-verwaltung-sicherheit').click();
	await expect(admin.getByRole('heading', { name: /Sicherheit & interne Ziele/ }).first()).toBeVisible();
	await expect(admin).toHaveURL(/\/settings\/admin-security$/);
	await expect(admin.getByTestId(`srv-field-${SETTING}`)).toContainText('Interne Deploy-Ziele');
	for (const entry of ['127.0.0.0/8', '169.254.0.0/16', 'localhost', '0.0.0.0/0']) {
		await saveList(entry);
		await expect(admin.getByTestId('srv-message')).toHaveAttribute('data-kind', 'error');
		await expect(admin.getByTestId('srv-message')).toContainText(entry);
		await expect(admin.getByTestId(`srv-field-${SETTING}`)).toHaveAttribute('data-origin', 'default');
	}
	await saveList(`intern.example.org, ${HOST}/32`);
	await expect(admin.getByTestId('srv-message')).toHaveAttribute('data-kind', 'ok');
	await admin.reload();
	await expect(admin.getByTestId(`srv-input-${SETTING}`)).toHaveValue(`intern.example.org,${HOST}/32`);
	await shots(admin, '2-einstellung-freigabeliste');
});

test('released: the administrator saves the internal target; loopback, metadata and unlisted addresses stay locked', async () => {
	await openTargets(admin);
	await fillTarget(admin, 'Testserver', HOST);
	await expect(dialog(admin).getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	targetID = (await rows(admin).first().getAttribute('data-target-id')) ?? '';
	expect(targetID).toBeTruthy();
	await refusedOnSave(admin, '127.0.0.1', BLOCKED);
	await refusedOnSave(admin, '169.254.169.254', BLOCKED);
	await refusedOnSave(admin, '192.168.77.77', NOT_ALLOWED);
	await expect(rows(admin)).toHaveCount(1);
});

test('real internal SFTP server: confirm the host key and test the connection', async () => {
	test.skip(!SFTP_HOST, 'needs a real SFTP server on a private address (scripts/e2e-ci.sh)');
	await openTargets(admin);
	await rows(admin).first().getByTestId('deploy-test').click();
	const offer = dialog(admin).getByTestId('deploy-hostkey-offer');
	await expect(offer).toContainText('ssh-', { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows(admin).first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt');
	await rows(admin).first().getByTestId('deploy-test').click();
	await expect(dialog(admin).getByTestId('deploy-test-result')).toHaveText(/Verbindung ok: 1 /, { timeout: 30_000 });
	await shots(admin, '3-verbindung-ok');
});

test('another account stays locked out, even with the right to manage the project', async ({ browser }) => {
	const invitation = await admin.goto('/settings/admin-invitations').then(async () => {
		await admin.getByTestId('invite-create').click();
		return ((await admin.getByTestId('invite-code').textContent()) ?? '').trim();
	});
	guest = await signedInPage(browser, 'Gabi Gast', invitation);
	await guest.setViewportSize({ width: 1280, height: 900 });
	const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;
	const grant = await admin.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: guestID, role: 'manage' } });
	expect(grant.ok(), await grant.text()).toBeTruthy();

	// No settings page and no setting for them.
	expect((await guest.request.get('/v1/admin/settings')).status()).toBe(403);
	await openTargets(guest);
	await refusedOnSave(guest, HOST, NOT_ALLOWED);
	// The administrator's target: they see it, but no connection is made for them.
	await rows(guest).first().getByTestId('deploy-test').click();
	await expect(dialog(guest).getByTestId('deploy-test-result')).toHaveText(NOT_ALLOWED);
	await shots(guest, '4-anderes-konto-gesperrt');
});

test('a withdrawn release stops the next connection of the saved target', async () => {
	await admin.goto('/settings/admin-security');
	await admin.getByTestId(`srv-reset-${SETTING}`).click();
	await expect(admin.getByTestId(`srv-field-${SETTING}`)).toHaveAttribute('data-origin', 'default');
	await openTargets(admin);
	await rows(admin).first().getByTestId('deploy-test').click();
	await expect(dialog(admin).getByTestId('deploy-test-result')).toHaveText(NOT_ALLOWED);
});
