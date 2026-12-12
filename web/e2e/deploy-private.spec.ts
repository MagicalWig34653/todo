import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session.js';

/** Let the browser render the changed layout, then wait for finite entrance/move animations (never skeleton pulses). */
async function settleMotion(p: Page) {
	await p.evaluate(async () => {
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
			.map((a) => a.finished.catch(() => {})));
	});
}

// Internal deploy targets (ADR 0039, addendum "Sperren nur bei echtem Schaden"): every account saves and uses targets on internal
// addresses (10/8, 172.16/12, 192.168/16 ...) without any release; loopback, link-local, cloud metadata and the Todolino server
// itself stay locked for everybody and say in plain words what, why and who changes it. Needs a fresh backend database with
// SETTINGS_ENCRYPTION_KEY and no DEPLOY_ALLOW_PRIVATE_HOSTS (or `--env production`).
// With E2E_PRIVATE_SFTP_HOST (private address of a real SFTP server the backend can reach: user deploy, one file in `site`)
// the connection is tested for real; scripts/e2e-ci.sh starts that server. Screenshots (light and dark) go to E2E_SHOTS.
const SFTP_HOST = process.env.E2E_PRIVATE_SFTP_HOST;
const HOST = SFTP_HOST ?? '10.213.0.9';
const SHOTS = process.env.E2E_SHOTS;
const SETTING = 'security.deployPrivateTargets';
// What is locked, why, and who can change it; the message names the typed host and the one reason that applies (Runde 2).
const locked = (host: string, what: string) => new RegExp(`^Host „${host.replace(/\./g, '\\.')}“: ${what}.*Grund:.*Niemand kann diese Sperre aufheben`, 's');
const LOCKS: [string, RegExp][] = [
	['127.0.0.1', locked('127.0.0.1', 'Loopback-Adresse')],
	['169.254.169.254', locked('169.254.169.254', 'Adresse eines Cloud-Metadatendienstes')],
	['100.100.100.200', locked('100.100.100.200', 'Adresse eines Cloud-Metadatendienstes')]
];
// A typo is no lock: its own message with a hint (.invalid never resolves, RFC 6761).
const TYPO_HOST = 'sftp.tippfehler.invalid';
const TYPO = /^Host „sftp\.tippfehler\.invalid“: Dieser Name lässt sich nicht auflösen\..*Tippfehler/s;
// Abnahme f-6b118920: an address of the server itself names the operator and the concrete way (DEPLOY_ALLOW_OWN_SERVER=true).
const OWN = /Diese Adresse gehört zum Todolino-Server selbst\..*Grund:.*Wer den Todolino-Server betreibt.*DEPLOY_ALLOW_OWN_SERVER=true/s;
// An address of the backend under test (scripts/e2e-ci.sh: the container's own address); without it that check is skipped.
const OWN_HOST = process.env.E2E_OWN_SERVER_HOST;
const json = { headers: { 'Content-Type': 'application/json' } };

test.describe.configure({ mode: 'serial', ...(SHOTS ? { timeout: 90_000 } : {}) });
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

/** Light and dark picture of what is on screen now, at 1280 and 390 px (abnahme f-6b118920). */
async function shots(p: Page, name: string) {
	if (!SHOTS) return;
	for (const mode of ['light', 'dark'] as const) {
		await p.emulateMedia({ colorScheme: mode });
		await p.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844]] as const) {
			await p.setViewportSize({ width, height });
			await settleMotion(p);
			// Only when an error is shown; a locator would wait for it until the test times out.
			await p.evaluate(() => document.querySelector('[data-testid="deploy-form-error"]')?.scrollIntoView({ block: 'center' }));
			await p.screenshot({ path: `${SHOTS}/${name}${size}-${mode === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
		}
	}
	await p.setViewportSize({ width: 1280, height: 900 });
	await p.emulateMedia({ colorScheme: 'light' });
	await p.evaluate(() => document.documentElement.classList.remove('dark'));
}

test('an administrator saves an internal address without any release; loopback, link-local and metadata stay locked with a plain message', async () => {
	await openTargets(admin);
	await fillTarget(admin, 'Testserver', HOST);
	await expect(dialog(admin).getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	targetID = (await rows(admin).first().getAttribute('data-target-id')) ?? '';
	expect(targetID).toBeTruthy();
	await shots(admin, '1-interne-adresse-gespeichert');
	for (const [host, message] of LOCKS) await refusedOnSave(admin, host, message);
	await fillTarget(admin, 'Gesperrt', '127.0.0.1');
	await shots(admin, '2-gesperrt-mit-klartext');
	await form(admin).getByRole('button', { name: 'Abbrechen' }).click();
	await fillTarget(admin, 'Vertippt', TYPO_HOST);
	await expect(form(admin).getByTestId('deploy-form-error')).toHaveText(TYPO);
	await expect(form(admin).getByTestId('deploy-form-error')).not.toContainText('Sperre');
	await shots(admin, '2b-name-nicht-aufloesbar');
	await form(admin).getByRole('button', { name: 'Abbrechen' }).click();
	if (OWN_HOST) {
		await refusedOnSave(admin, OWN_HOST, OWN);
		await fillTarget(admin, 'Eigener Server', OWN_HOST);
		await expect(form(admin).getByTestId('deploy-form-error')).toHaveText(OWN);
		await shots(admin, '3-eigener-server-mit-weg');
		await form(admin).getByRole('button', { name: 'Abbrechen' }).click();
	}
	// Other internal ranges are open too.
	await fillTarget(admin, 'Zweiter', '192.168.77.77');
	await expect(dialog(admin).getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	await expect(rows(admin)).toHaveCount(2);
});

test('the old release list is still accepted but says it has no effect', async () => {
	await admin.goto('/settings/admin-security');
	await expect(admin.getByTestId('server-settings-security')).toBeVisible();
	await expect(admin.getByTestId(`srv-field-${SETTING}`)).toContainText('ohne Wirkung');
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

test('another account without administrator rights saves and uses internal targets too', async ({ browser }) => {
	const invitation = await admin.goto('/settings/admin-invitations').then(async () => {
		await admin.getByTestId('invite-create').click();
		return ((await admin.getByTestId('invite-code').textContent()) ?? '').trim();
	});
	guest = await signedInPage(browser, 'Gabi Gast', invitation);
	await guest.setViewportSize({ width: 1280, height: 900 });
	const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;
	const grant = await admin.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: guestID, role: 'manage' } });
	expect(grant.ok(), await grant.text()).toBeTruthy();

	// No settings page and no setting for them, and no release needed.
	expect((await guest.request.get('/v1/admin/settings')).status()).toBe(403);
	await openTargets(guest);
	await fillTarget(guest, 'Gabis Server', HOST);
	await expect(dialog(guest).getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	await refusedOnSave(guest, ...LOCKS[0]);
	await refusedOnSave(guest, ...LOCKS[1]);
	await shots(guest, '4-anderes-konto-intern');
	if (SFTP_HOST) {
		// The administrator's target: the connection is made for them as well.
		await rows(guest).filter({ hasText: 'Testserver' }).getByTestId('deploy-test').click();
		await expect(dialog(guest).getByTestId('deploy-test-result')).toHaveText(/Verbindung ok: 1 /, { timeout: 30_000 });
	}
});
