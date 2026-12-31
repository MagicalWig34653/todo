import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { connect } from './support/oauth';
import { signedInPage } from './support/session.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitForStableVisuals } from './support/visuals';
import { openView } from './support/project';
import { openFolder } from './support/deploy-folder';

// Deploy targets in the PWA, phase 1b (card 354ADE12, contracts/deploy.yaml): persons create, edit and delete targets, confirm the
// SFTP host key and look at the read-only sync view (file tree with status). The compared state comes from GitHub (card A291CAB7),
// no local folder. Nothing is uploaded, nothing on a server changes.
// Needs a fresh backend database with SETTINGS_ENCRYPTION_KEY. Run on its own:
//   npx playwright test e2e/deploy-targets.spec.ts --project=chromium
// The last tests need the real SFTP test server of scripts/test-deploy-servers.sh, a backend with DEPLOY_ALLOW_PRIVATE_HOSTS=1 and
// the GitHub stand-in (scripts/fake-github-hub.py over a bare repository); scripts/deploy-pwa-e2e.sh starts all of it. Without
// E2E_DEPLOY_SFTP_PORT those tests are skipped (GitHub CI has no containers) and the server has no GitHub app.
// Screenshots (light and dark) go to E2E_SHOTS when set.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SFTP_PORT = process.env.E2E_DEPLOY_SFTP_PORT;
const FTPS_PORT = process.env.E2E_DEPLOY_FTPS_PORT;
const FTPS_CERT = process.env.E2E_DEPLOY_FTPS_CERT;
/** An FTP server that takes a single connection (card CD765F30). */
const FTP_ONE_PORT = process.env.E2E_DEPLOY_FTP_ONE_PORT;
const GITHUB = process.env.E2E_GITHUB_URL;
const SHOTS = process.env.E2E_SHOTS;
/** The bare repository behind the GitHub stand-in, to commit to and to look at the pull request branch. */
const BARE = process.env.E2E_GITHUB_BARE;
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Deploy Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible({ timeout: 15_000 });
});
test.afterAll(async () => {
	await page?.context().close();
});

async function createProject(name: string) {
	const r = await page.request.post('/v1/projects', { ...json, data: { name } });
	expect(r.ok()).toBeTruthy();
	return (await r.json()) as { id: string; name: string };
}

async function openTargets(name: string) {
	await page.goto('/');
	// A waiting deploy adds its counter to the button's name (card 6F74579B); without it the click waited for good.
	await page.getByTestId('project-item').getByRole('button', { name: new RegExp(`^${name}( Deploys zur Bestätigung: \\d+)?$`) }).first().click();
	// The project page applies its stored tab once the first reads are done (the long polls keep the network from ever being idle), and
	// the dialog can be switched away under the test (the Deploy tab shows instead). So: open, check that it stays, otherwise open again.
	await expect(async () => {
		await page.getByTestId('project-more').click();
		await page.getByTestId('deploy-targets-open').click();
		await expect(page.getByTestId('deploy-targets-dialog')).toBeVisible({ timeout: 2000 });
		await page.waitForTimeout(500);
		await expect(page.getByTestId('deploy-targets-dialog')).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 20_000 });
}

const dialog = () => page.getByTestId('deploy-targets-dialog');
const form = () => dialog().getByTestId('deploy-form');
const rows = () => dialog().getByTestId('deploy-target');

async function noOverflow(label: string) {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

/** For a picture of a state that a reload would lose: the theme as `theme`, applied to the open page at once. */
async function liveTheme(mode: 'dark' | 'light') {
	await theme(mode);
	// Render the media change before overriding the stored mode for this picture.
	await waitForStableVisuals(page);
	await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
	await waitForStableVisuals(page);
	if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
}

async function theme(mode: 'dark' | 'light') {
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	await page.emulateMedia({ colorScheme: mode });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
}

test('creates, edits and deletes targets; FTP is marked unencrypted; credentials never come back', async () => {
	const p = await createProject('Kubus');
	await openTargets('Kubus');
	await expect(dialog().getByTestId('deploy-empty')).toHaveText('Noch keine Deploy-Ziele.');

	// Empty form: readable error, nothing saved.
	await dialog().getByTestId('deploy-add').click();
	await form().getByTestId('deploy-save').click();
	await expect(form().getByTestId('deploy-form-error')).toHaveText('Bitte einen Namen eingeben.');

	await form().getByLabel('Name', { exact: true }).fill('Kubus Test');
	await expect(form().getByLabel('Stufe')).toHaveValue('test');
	await expect(form().getByLabel('Protokoll')).toHaveValue('sftp');
	await expect(form().getByLabel('Port')).toHaveAttribute('placeholder', '22');
	await form().getByLabel('Host').fill('203.0.113.10');
	await form().getByLabel('Basispfad').fill('site');
	await form().getByLabel('Benutzer').fill('deploy');
	await form().getByLabel('Passwort', { exact: true }).fill('geheim-Pass-771');

	// Plain FTP: red warning, default port 21; back to SFTP removes it.
	await form().getByLabel('Protokoll').selectOption('ftp');
	await expect(form().getByTestId('deploy-ftp-warning')).toContainText('unverschlüsselt');
	await expect(form().getByLabel('Port')).toHaveAttribute('placeholder', '21');
	await form().getByLabel('Protokoll').selectOption('sftp');
	await expect(form().getByTestId('deploy-ftp-warning')).toHaveCount(0);

	await form().getByTestId('deploy-save').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	await expect(rows()).toHaveCount(1);
	const row = rows().first();
	await expect(row.getByTestId('deploy-name')).toHaveText('Kubus Test');
	await expect(row.getByTestId('deploy-stage')).toHaveText('Test');
	await expect(row.getByTestId('deploy-protocol')).toHaveText('SFTP');
	await expect(row.getByTestId('deploy-endpoint')).toHaveText('deploy@203.0.113.10:22/site');
	await expect(row.getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel nicht bestätigt');

	// The password is stored, but neither the API nor the page shows it.
	const listed = await (await page.request.get(`/v1/projects/${p.id}/deploy-targets`)).text();
	expect(listed).not.toContain('geheim-Pass-771');
	expect(await page.content()).not.toContain('geheim-Pass-771');

	// Edit: the password field stays empty (stored), rules are lines.
	await row.getByTestId('deploy-edit').click();
	await expect(form().getByLabel('Passwort', { exact: true })).toHaveValue('');
	await expect(form().getByTestId('deploy-secret-stored')).toBeVisible();
	await form().getByLabel('Name', { exact: true }).fill('Kubus Testserver');
	await form().getByLabel('Ausschlüsse', { exact: true }).fill('cache/**\n*.log');
	await expect(form().getByLabel('Vorgabe-Ausschlüsse anwenden')).toBeChecked();
	const patch = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/v1/deploy-targets/'));
	await form().getByTestId('deploy-save').click();
	// Only what changed goes out; an unchanged endpoint never sends (or asks for) the secret again.
	expect(Object.keys((await patch).postDataJSON()).sort()).toEqual(['name', 'rules']);
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	await expect(rows().first().getByTestId('deploy-name')).toHaveText('Kubus Testserver');
	const target = ((await (await page.request.get(`/v1/projects/${p.id}/deploy-targets`)).json()) as { items: { rules: { excludes: string[] } }[] }).items[0];
	expect(target.rules.excludes).toEqual(['cache/**', '*.log']);

	// Changing the host without a new password: the server refuses, the form says why.
	await rows().first().getByTestId('deploy-edit').click();
	await form().getByLabel('Host').fill('203.0.113.11');
	await form().getByTestId('deploy-save').click();
	await expect(form().getByTestId('deploy-form-error')).toHaveText('Host, Port, Protokoll oder Benutzer geändert: Bitte das Passwort oder den Schlüssel neu eingeben.');
	await form().getByRole('button', { name: 'Abbrechen' }).click();

	// A second target over FTP keeps the warning in the list; delete asks first.
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill('Altserver');
	await form().getByLabel('Stufe').selectOption('prod');
	await form().getByLabel('Protokoll').selectOption('ftp');
	await form().getByLabel('Host').fill('203.0.113.12');
	await form().getByLabel('Benutzer').fill('alt');
	await form().getByLabel('Passwort', { exact: true }).fill('alt-Pass-552');
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(2);
	const ftp = rows().filter({ hasText: 'Altserver' });
	await expect(ftp.getByTestId('deploy-stage')).toHaveText('Prod');
	await expect(ftp.getByTestId('deploy-ftp-badge')).toHaveText('unverschlüsselt');
	await ftp.getByTestId('deploy-delete').click();
	await expect(dialog().getByTestId('deploy-delete-confirm')).toContainText('Altserver');
	await dialog().getByTestId('deploy-delete-yes').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gelöscht.');
	await expect(rows()).toHaveCount(1);

	await page.setViewportSize({ width: 320, height: 700 });
	await noOverflow('targets at 320 px');
	await page.setViewportSize({ width: 1280, height: 860 });
});

test('takes excludes, mappings and the base path over from a PhpStorm deployment.xml (file or pasted, invented example, card 2A06456E)', async () => {
	const fixture = resolve(dirname(fileURLToPath(import.meta.url)), 'fixtures/phpstorm-deployment.xml');
	const p = await createProject('PhpStorm Beispiel');
	const made = await page.request.post(`/v1/projects/${p.id}/deploy-targets`, {
		...json,
		data: { name: 'Beispiel Test', stage: 'test', protocol: 'sftp', host: '203.0.113.20', basePath: 'alt', username: 'deploy', password: 'beispiel-Pass-901', rules: { excludes: ['*.log'] } }
	});
	expect(made.status(), await made.text()).toBe(201);
	const targetID = ((await made.json()) as { id: string }).id;
	await openTargets('PhpStorm Beispiel');
	await rows().first().getByTestId('deploy-edit').click();
	await form().getByTestId('deploy-phpstorm-open').click();
	const panel = form().getByTestId('deploy-phpstorm');
	await expect(panel).toContainText('Passwörter stehen nicht darin');

	// Something else than a deployment.xml: a readable error, the form keeps its values.
	await panel.getByLabel('Inhalt von deployment.xml').fill('kein xml');
	await panel.getByTestId('deploy-phpstorm-preview').click();
	await expect(panel.getByTestId('deploy-phpstorm-error')).toHaveText('Das ist keine deployment.xml von PhpStorm (oder sie enthält keine Server).');

	// The file from disk: PhpStorm's default server is chosen, the preview names what changes before anything is taken over.
	await panel.getByLabel('deployment.xml wählen').setInputFiles(fixture);
	const server = panel.getByLabel('Server in PhpStorm');
	await expect(server).toHaveValue('Beispiel Test');
	await expect(panel.getByTestId('deploy-phpstorm-added')).toHaveText(['/public/_archiv', '/public/robots.txt', '/server', '/public/uploads']);
	await expect(panel.getByTestId('deploy-phpstorm-mapping')).toHaveText(['public → Basispfad', 'build/assets → assets']);
	await expect(panel.getByTestId('deploy-phpstorm-skipped')).toContainText('/anderswo/log');
	await expect(panel.getByLabel('Basispfad übernehmen: test/htdocs')).not.toBeChecked();
	await server.selectOption('Beispiel Prod');
	await expect(panel.getByLabel('Basispfad übernehmen: www')).toBeVisible();
	await expect(panel.getByTestId('deploy-phpstorm-none')).toHaveText('Keine neuen Ausschlüsse.');
	await server.selectOption('Beispiel Test');
	await expect(panel.getByTestId('deploy-phpstorm-added')).toHaveCount(4);
	if (SHOTS) {
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			await liveTheme(mode);
			await panel.scrollIntoViewIfNeeded();
			await page.screenshot({ path: `${SHOTS}/phpstorm-vorschau-${mode === 'light' ? 'hell' : 'dunkel'}.png`, fullPage: true });
		}
		await liveTheme('light');
	}
	await panel.getByLabel('Basispfad übernehmen: test/htdocs').check();
	await panel.getByTestId('deploy-phpstorm-apply').click();
	await expect(form().getByTestId('deploy-phpstorm')).toHaveCount(0);
	await expect(form().getByTestId('deploy-phpstorm-done')).toHaveText('Aus PhpStorm übernommen. Speichern, damit es gilt.');
	await expect(form().getByLabel('Basispfad')).toHaveValue('test/htdocs');
	await expect(form().getByLabel('Ausschlüsse', { exact: true })).toHaveValue('*.log\n/public/_archiv\n/public/robots.txt\n/server\n/public/uploads');
	await expect(form().getByLabel('Zuordnung Repo → Server')).toHaveValue('public -> \nbuild/assets -> assets');
	// Only the preview so far: the target is unchanged until the person saves.
	const before = (await (await page.request.get(`/v1/deploy-targets/${targetID}`)).json()) as { basePath: string; rules: { excludes: string[] } };
	expect(before.basePath).toBe('alt');
	expect(before.rules.excludes).toEqual(['*.log']);
	await form().getByTestId('deploy-save').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	const saved = (await (await page.request.get(`/v1/deploy-targets/${targetID}`)).json()) as { basePath: string; rules: { excludes: string[]; mappings: unknown[] } };
	expect(saved.basePath).toBe('test/htdocs');
	expect(saved.rules.excludes).toEqual(['*.log', '/public/_archiv', '/public/robots.txt', '/server', '/public/uploads']);
	expect(saved.rules.mappings).toEqual([{ local: 'public', remote: '' }, { local: 'build/assets', remote: 'assets' }]);
	expect(await page.content()).not.toContain('beispiel-Pass-901');

	// Pasted text works the same; on a phone the panel stays within the screen.
	await rows().first().getByTestId('deploy-edit').click();
	await form().getByTestId('deploy-phpstorm-open').click();
	await form().getByTestId('deploy-phpstorm').getByLabel('Inhalt von deployment.xml').fill(readFileSync(fixture, 'utf8'));
	await form().getByTestId('deploy-phpstorm').getByTestId('deploy-phpstorm-preview').click();
	await expect(form().getByTestId('deploy-phpstorm-none')).toHaveText('Keine neuen Ausschlüsse.');
	await page.setViewportSize({ width: 320, height: 700 });
	await noOverflow('PhpStorm preview at 320 px');
	if (SHOTS) {
		for (const mode of ['light', 'dark'] as const) {
			await liveTheme(mode);
			await form().getByTestId('deploy-phpstorm').scrollIntoViewIfNeeded();
			await page.screenshot({ path: `${SHOTS}/phpstorm-mobil-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
		}
		await liveTheme('light');
	}
	await page.setViewportSize({ width: 1280, height: 860 });
	await form().getByRole('button', { name: 'Abbrechen' }).first().click();
});

test('host key confirmation leaves target settings and uploads as separate concerns', async () => {
	await openTargets('Kubus');
	const target = rows().first();
	const id = await target.getAttribute('data-target-id');
	expect(id).toBeTruthy();
	const fingerprint = 'SHA256:2wT8Lq0mQ1rP3hN9vXkZ7cY4bA6sD5fG8jK1lM0nO2p';
	let confirmed = '';
	await page.route(`**/v1/deploy-targets/${id}/test`, (r) =>
		r.fulfill({ json: confirmed ? { ok: true, files: 4 } : { ok: false, code: 'deploy_host_key_unconfirmed', offeredHostKey: { type: 'ssh-ed25519', fingerprint } } })
	);
	await page.route(`**/v1/deploy-targets/${id}/host-key`, async (r) => {
		confirmed = (JSON.parse(r.request().postData() ?? '{}') as { fingerprint?: string }).fingerprint ?? '';
		const current = (await (await page.request.get(`/v1/deploy-targets/${id}`)).json()) as Record<string, unknown>;
		await r.fulfill({ json: { ...current, hostKey: { confirmed: true, type: 'ssh-ed25519', fingerprint } } });
	});

	await target.getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer).toContainText('ssh-ed25519');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(fingerprint);
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt');
	expect(confirmed).toBe(fingerprint);
	await rows().first().getByTestId('deploy-test').click();
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText('Verbindung ok: 4 Dateien im Basispfad.');

	await expect(dialog().getByTestId('deploy-sync')).toHaveCount(0);
	await expect(dialog().getByTestId('deploy-upload')).toHaveCount(0);
	await page.unrouteAll();

});

/** Connects the own GitHub account at the stand-in (real redirects) and maps the repository to the project. */
async function mapRepository(projectID: string, login: string, repository: string) {
	await page.goto('/settings/github');
	await page.getByTestId('github-connect').click();
	await page.getByRole('link', { name: new RegExp(`^Als ${login} `) }).click();
	await expect(page.getByTestId('github-return-status')).toHaveAttribute('data-phase', 'done');
	const { connections } = (await (await page.request.get('/v1/github')).json()) as { connections: { id: string }[] };
	const mapped = await page.request.post(`/v1/projects/${projectID}/github-repositories`, { ...json, data: { connectionID: connections[0].id, repository } });
	expect(mapped.ok(), await mapped.text()).toBeTruthy();
}

test('real SFTP server and GitHub: confirm the host key, test, and compare with a branch of the repository (read only)', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(180_000);
	const project = await createProject('Kubus Echt');
	await openTargets('Kubus Echt');
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill('Kubus Test');
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(String(SFTP_PORT));
	await form().getByLabel('Basispfad').fill('site');
	await form().getByLabel('Benutzer').fill('deploy');
	await form().getByLabel('Passwort', { exact: true }).fill('sftp-Geheim-41d9');
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(1);

	// Unconfirmed: the server offers the key, nobody logged in yet.
	await rows().first().getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(/^SHA256:[A-Za-z0-9+/]{43}$/, { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt', { timeout: 30_000 });
	await rows().first().getByTestId('deploy-test').click();
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText(/^Verbindung ok: \d+ Dateien im Basispfad\.$/, { timeout: 30_000 });

	await page.keyboard.press('Escape');
	await openView(page, 'deploy');
	await expect(page.getByTestId('deploy-tab').getByRole('alert')).toContainText('zuordnen');
	await mapRepository(project.id, 'alice', 'alice/site');
	await page.goto(`/project/${project.id}/deploy`);
	const sync = page.getByTestId('deploy-tab');
	await expect(sync.getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub alice/site, main', { timeout: 60_000 });
	await expect(sync.getByTestId('deploy-filter-new')).toContainText('3001');
	const compareBranch = async (choice: string) => {
		await sync.getByText('Stand ändern', { exact: true }).click();
		await sync.getByTestId('deploy-source-branch').selectOption(choice);
		await sync.getByRole('button', { name: 'Neu vergleichen' }).click();
		await expect(sync.getByTestId('deploy-sync-source')).toHaveText(`Lokal: GitHub alice/site, ${choice}`, { timeout: 60_000 });
	};
	await compareBranch('feature/neu');
	await expect(sync.getByTestId('deploy-filter-new')).toContainText('3002');
	await compareBranch('main');
	await sync.getByTestId('deploy-filter-same').click();
	await expect(sync.locator('[data-testid="deploy-sync-file"][data-path="index.php"]')).toHaveAttribute('data-status', 'same');
	await openFolder(sync, 'css');
	await expect(sync.locator('[data-testid="deploy-sync-file"][data-path="css/app.css"]')).toHaveAttribute('data-status', 'same');
	await expect(sync.locator('[data-testid="deploy-sync-file"][data-path*=".env"]')).toHaveCount(0);
	await page.setViewportSize({ width: 320, height: 700 });
	await noOverflow('real compare at 320 px');
	await page.setViewportSize({ width: 1280, height: 860 });

	// A plan the server reads from GitHub names its source for the person who approves, with a warning outside the default branch.
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Zweig Upload', stage: 'test', protocol: 'sftp', host: '127.0.0.1', port: Number(SFTP_PORT), basePath: 'site', username: 'deploy', password: 'sftp-Geheim-41d9', rules: { excludes: ['vendor/**'] } }
	});
	expect(made.ok(), await made.text()).toBeTruthy();
	const { id: second } = (await made.json()) as { id: string };
	const tested = (await (await page.request.post(`/v1/deploy-targets/${second}/test`, { ...json, data: {} })).json()) as { offeredHostKey: { fingerprint: string } };
	expect((await page.request.post(`/v1/deploy-targets/${second}/host-key`, { ...json, data: { fingerprint: tested.offeredHostKey.fingerprint } })).ok()).toBe(true);
	const planned = (await (await page.request.post(`/v1/deploy-targets/${second}/plans`, { ...json, data: { ref: 'feature/neu', note: 'Aktionsseite' } })).json()) as { ok: boolean; plan: { id: string } };
	expect(planned.ok, JSON.stringify(planned)).toBe(true);
	expect((await page.request.post(`/v1/deploy-plans/${planned.plan.id}/request`, { ...json, data: {} })).ok()).toBe(true);
	const openSecond = async () => {
		await openTargets('Kubus Echt');
		await rows().filter({ hasText: 'Zweig Upload' }).getByTestId('deploy-plans-open').click();
		await expect(planCard(planned.plan.id).getByTestId('deploy-plan-source')).toHaveText(/^Aus GitHub: alice\/site, Branch feature\/neu, Commit [0-9a-f]{7}$/);
		await expect(planCard(planned.plan.id).getByTestId('deploy-plan-branch-warning')).toHaveText('Nicht auf dem Standard-Branch main. Vor der Freigabe prüfen.');
	};
	await openSecond();
	if (SHOTS) {
		for (const mode of ['light', 'dark'] as const) {
			await theme(mode);
			await openSecond();
			await page.screenshot({ path: `${SHOTS}/plan-herkunft-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
		}
		await theme('light');
	}
	expect((await page.request.delete(`/v1/deploy-targets/${second}`, json)).ok()).toBe(true);
});

/** The repo state as an agent sends it: manifest with content. */
const manifestOf = (files: Record<string, string>) =>
	Object.entries(files).map(([path, text]) => ({ path, size: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex'), content: Buffer.from(text).toString('base64') }));

async function planUpload(targetID: string, files: Record<string, string>, note: string, request = true) {
	const made = await page.request.post(`/v1/deploy-targets/${targetID}/plans`, { ...json, data: { files: manifestOf(files), note, ref: 'main@abc1234' } });
	const body = (await made.json()) as { ok: boolean; plan: { id: string } };
	expect(body.ok, JSON.stringify(body)).toBe(true);
	if (request) expect((await page.request.post(`/v1/deploy-plans/${body.plan.id}/request`, { ...json, data: {} })).ok()).toBe(true);
	return body.plan.id;
}

const onServer = (path: string) => execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', `cat "/home/deploy/site/${path}" 2>/dev/null || echo FEHLT`]).toString();
const plans = () => page.getByTestId('deploy-plans');
const planCard = (id: string) => plans().locator(`[data-testid="deploy-plan"][data-plan-id="${id}"]`);
const approval = () => page.getByTestId('deploy-approval');
const confirmPlan = () => approval().getByTestId('deploy-approval-confirm');
async function reviewPlan(id: string) {
	await planCard(id).getByTestId('deploy-plan-review').click();
	await expect(approval()).toBeVisible();
}


async function openPlans(project: string) {
	await openTargets(project);
	await rows().first().getByTestId('deploy-plans-open').click();
	await expect(plans()).toBeVisible();
}

test('real GitHub stand-in: PhpStorm settings from the repository name the files that would no longer be uploaded (card 2A06456E)', async () => {
	test.skip(!SFTP_PORT || !GITHUB, 'needs scripts/deploy-pwa-e2e.sh (GitHub stand-in with .idea/deployment.xml in the seed repository)');
	await openTargets('Kubus Echt');
	await rows().first().getByTestId('deploy-edit').click();
	await form().getByTestId('deploy-phpstorm-open').click();
	const panel = form().getByTestId('deploy-phpstorm');
	await panel.getByTestId('deploy-phpstorm-repository').click();
	await expect(panel.getByLabel('Server in PhpStorm')).toHaveValue('E2E Test', { timeout: 30_000 });
	await expect(panel.getByTestId('deploy-phpstorm-source')).toHaveText(/^Gelesen aus alice\/site, Branch main, Commit [0-9a-f]{7}$/);
	await expect(panel.getByTestId('deploy-phpstorm-added')).toHaveText(['/vendor', '/kontakt.php']);
	// Before/after: what the current rules upload and the new ones would not.
	await expect(panel.getByTestId('deploy-phpstorm-newly')).toContainText('3001 Dateien würden nicht mehr hochgeladen');
	await expect(panel.getByTestId('deploy-phpstorm-newly-path').first()).toHaveText('kontakt.php');
	if (SHOTS) {
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			await liveTheme(mode);
			await panel.scrollIntoViewIfNeeded();
			await page.screenshot({ path: `${SHOTS}/phpstorm-repository-${mode === 'light' ? 'hell' : 'dunkel'}.png`, fullPage: true });
		}
		await liveTheme('light');
	}
	// Nothing taken over, nothing saved: the later tests keep the target as it was.
	await panel.getByTestId('deploy-phpstorm-close').click();
	await form().getByRole('button', { name: 'Abbrechen' }).click();
});

test('real SFTP server: a person sees the request, overrides the lock, uploads, rejects and takes it back', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	await openTargets('Kubus Echt');
	const target = (await rows().first().getAttribute('data-target-id'))!;
	await rows().first().getByTestId('deploy-plans-open').click();
	await expect(plans().getByTestId('deploy-plans-empty')).toBeVisible();

	const before = { about: onServer('about.php'), kontakt: onServer('kontakt.php') };
	expect(before).toEqual({ about: 'alt\n', kontakt: 'FEHLT\n' });
	const files = { 'index.php': 'hi\n', 'about.php': 'neu aus dem Repo\n', 'kontakt.php': '<?php echo 1;\n', '.env': 'SECRET=1\n' };
	const id = await planUpload(target, files, 'Kontaktseite ist fertig');
	await plans().getByTestId('deploy-plans-reload').click();
	const card = planCard(id);
	await expect(card.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
	// Files sent by an agent: the state it names is shown as its claim.
	await expect(card.getByTestId('deploy-plan-source')).toHaveText('Dateien vom Aufrufer. Angegebener Stand (ungeprüft): main@abc1234');
	await expect(card.getByTestId('deploy-plan-branch-warning')).toHaveCount(0);
	await expect(card.getByTestId('deploy-plan-note')).toHaveText('Kontaktseite ist fertig');
	await expect(card.getByTestId('deploy-plan-counts')).toHaveText('2 hochladen, 0 löschen, 1 unverändert');
	await expect(card.getByTestId('deploy-plan-file')).toHaveCount(2);
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'about.php' })).toContainText('überschreibt die Server-Änderung');
	// The server file is not Todolino's: locked until the person says so.
	await expect(card.getByTestId('deploy-plan-blocker')).toContainText('about.php');
	await reviewPlan(id);
	await expect(confirmPlan()).toBeDisabled();
	await approval().getByRole('button', { name: 'Später entscheiden' }).click();
	expect(onServer('kontakt.php')).toBe('FEHLT\n');

	if (SHOTS) await shotPlans('gesperrt', 'Kubus Echt', id);
	await openPlans('Kubus Echt');
	await reviewPlan(id);
	await approval().getByTestId('deploy-plan-override').check();
	await confirmPlan().click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	await expect(planCard(id).getByTestId('deploy-plan-result')).toHaveText('2 Dateien geschrieben.');
	expect(onServer('about.php')).toBe('neu aus dem Repo\n');
	expect(onServer('kontakt.php')).toBe('<?php echo 1;\n');

	// A plan nobody asked for cannot be approved here.
	const unasked = await planUpload(target, { ...files, 'about.php': 'noch nicht beantragt\n' }, 'Nur geplant', false);
	await plans().getByTestId('deploy-plans-reload').click();
	await expect(planCard(unasked).getByTestId('deploy-plan-state')).toHaveText('geplant');
	await expect(planCard(unasked).getByTestId('deploy-plan-unasked')).toBeVisible();
	await reviewPlan(unasked);
	await expect(confirmPlan()).toHaveCount(0);
	await approval().getByTestId('deploy-approval-cancel').click();
	await expect(planCard(unasked).getByTestId('deploy-plan-state')).toHaveText('abgebrochen');

	// A second request is rejected: nothing changes.
	const second = await planUpload(target, { ...files, 'about.php': 'unerwünscht\n' }, 'Bitte nicht');
	await plans().getByTestId('deploy-plans-reload').click();
	await reviewPlan(second);
	await approval().getByTestId('deploy-approval-cancel').click();
	await expect(planCard(second).getByTestId('deploy-plan-state')).toHaveText('abgebrochen');
	await expect(planCard(second).getByTestId('deploy-plan-review')).toHaveCount(0);
	expect(onServer('about.php')).toBe('neu aus dem Repo\n');

	// A change on the server after the request stops the run with a readable reason.
	const third = await planUpload(target, { ...files, 'index.php': 'HI\n' }, 'Startseite');
	execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', 'echo dazwischen >> /home/deploy/site/index.php']);
	await plans().getByTestId('deploy-plans-reload').click();
	await reviewPlan(third);
	await confirmPlan().click();
	await expect(planCard(third).getByTestId('deploy-plan-result')).toContainText('veraltet', { timeout: 60_000 });
	execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', "printf 'hi\\n' > /home/deploy/site/index.php"]);

	// The way back: planned first, written only after the approval.
	await planCard(id).getByTestId('deploy-plan-rollback').click();
	await expect(plans().getByTestId('deploy-plans-status')).toHaveText('Rückweg geplant. Prüfe ihn und gib ihn frei.', { timeout: 60_000 });
	const back = plans().locator('[data-testid="deploy-plan"][data-kind="rollback"]');
	await expect(back.getByTestId('deploy-plan-file')).toHaveCount(2);
	await expect(planCard(id).getByTestId('deploy-plan-rollback')).toHaveCount(0);
	expect(onServer('about.php')).toBe('neu aus dem Repo\n');
	const backID = (await back.getAttribute('data-plan-id'))!;
	if (SHOTS) await shotPlans('rueckweg', 'Kubus Echt', backID);
	await openPlans('Kubus Echt');
	await reviewPlan(backID);
	await confirmPlan().click();
	await expect(planCard(backID).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(onServer('about.php')).toBe('alt\n');
	expect(onServer('kontakt.php')).toBe('FEHLT\n');
});

test('real SFTP server without write permission: test and run name the step and the folder, no way back (card A6B8A6E0)', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	await createProject('Nur Lesen');
	await openTargets('Nur Lesen');
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill('Lesen Test');
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(String(SFTP_PORT));
	await form().getByLabel('Basispfad').fill('site');
	await form().getByLabel('Benutzer').fill('lesen');
	await form().getByLabel('Passwort', { exact: true }).fill('lesen-Geheim-5c27');
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(1);
	await rows().first().getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(/^SHA256:/, { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt', { timeout: 30_000 });

	// Reading works, writing does not: the test says so instead of "Anmeldung abgelehnt".
	await rows().first().getByTestId('deploy-test').click();
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText(/^Beim Schreiben: Dateien anlegen ist nicht erlaubt\..*Betroffener Ordner: Basispfad$/, { timeout: 60_000 });
	await expect(dialog().getByTestId('deploy-test-rights')).toHaveText('Lesen: geht · Schreiben: geht nicht');
	if (SHOTS) {
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			await theme(mode);
			await openTargets('Nur Lesen');
			await rows().first().getByTestId('deploy-test').click();
			await expect(dialog().getByTestId('deploy-test-rights')).toBeVisible({ timeout: 60_000 });
			await noOverflow('Schreibrecht-Test');
			await page.screenshot({ path: `${SHOTS}/schreibrecht-test-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
		}
		await theme('light');
	}

	// A run onto that server fails at the step "write", names the folder, wrote nothing and offers no way back.
	await openTargets('Nur Lesen');
	const target = (await rows().first().getAttribute('data-target-id'))!;
	const id = await planUpload(target, { 'css/neu.css': 'a{}\n' }, 'Neue Datei');
	await rows().first().getByTestId('deploy-plans-open').click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe', { timeout: 30_000 });
	await reviewPlan(id);
	await confirmPlan().click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('fehlgeschlagen', { timeout: 60_000 });
	await expect(planCard(id).getByTestId('deploy-plan-result')).toHaveText(/^Beim Schreiben: Dateien anlegen ist nicht erlaubt\..*Betroffener Ordner: css$/);
	await expect(planCard(id).getByTestId('deploy-plan-rollback')).toHaveCount(0);
	expect(execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', 'test -e /home/lesen/site/css/neu.css && echo DA || echo FEHLT']).toString()).toBe('FEHLT\n');
	if (SHOTS) await shotPlans('schreibrecht-lauf', 'Nur Lesen', id);
});

test('real SFTP server and GitHub: a first upload over files PhpStorm put there locks only what changed after the commit (card 2A06456E)', async () => {
	test.skip(!SFTP_PORT || !GITHUB, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container and GitHub stand-in)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	// The server as PhpStorm left it in its own folder: an old index.php (before the commit), an about.php changed later.
	const sh = (script: string) => execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', script]).toString();
	sh(
		[
			'rm -rf /home/deploy/erst',
			'mkdir -p /home/deploy/erst',
			"printf 'alt aus PhpStorm\\n' > /home/deploy/erst/index.php",
			"touch -d '2020-01-02 03:04:05' /home/deploy/erst/index.php",
			"printf 'auf dem Server geaendert\\n' > /home/deploy/erst/about.php",
			"touch -d '2099-01-01 00:00:00' /home/deploy/erst/about.php",
			'chown -R "$(stat -c %u:%g /home/deploy/site)" /home/deploy/erst'
		].join(' && ')
	);
	const project = await createProject('Erstupload');
	await mapRepository(project.id, 'alice', 'alice/site');
	await openTargets('Erstupload');
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill('Erst Test');
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(String(SFTP_PORT));
	await form().getByLabel('Basispfad').fill('erst');
	await form().getByLabel('Benutzer').fill('deploy');
	await form().getByLabel('Passwort', { exact: true }).fill('sftp-Geheim-41d9');
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(1);
	await rows().first().getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(/^SHA256:/, { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt', { timeout: 30_000 });
	const target = (await rows().first().getAttribute('data-target-id'))!;
	const ruled = await page.request.patch(`/v1/deploy-targets/${target}`, { ...json, data: { rules: { excludes: ['/vendor', '/kontakt.php'] } } });
	expect(ruled.ok(), await ruled.text()).toBeTruthy();

	// The plan from the default branch: index.php is the old state and simply goes up; about.php is newer and locks.
	const made = await page.request.post(`/v1/deploy-targets/${target}/plans`, { ...json, data: { note: 'Erster Upload aus Todolino' } });
	const body = (await made.json()) as { ok: boolean; plan: { id: string } };
	expect(body.ok, JSON.stringify(body)).toBe(true);
	const id = body.plan.id;
	expect((await page.request.post(`/v1/deploy-plans/${id}/request`, { ...json, data: {} })).ok()).toBe(true);
	await openPlans('Erstupload');
	const card = planCard(id);
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'index.php' })).toContainText('Ersetzt alten Stand');
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'about.php' })).toContainText('überschreibt die Server-Änderung');
	await expect(card.getByTestId('deploy-plan-blocker')).toHaveCount(1);
	await expect(card.getByTestId('deploy-plan-blocker')).toHaveText(/^about\.php: auf dem Server neuer als der Stand im Repo \(01\.01\.2099, \d{2}:00\)\s*$/);
	await expect(card.getByTestId('deploy-plan-locked')).toContainText('nach dem Stand im Repo geändert');
	await reviewPlan(id);
	await expect(approval().getByText('Ist mein alter Stand, überschreiben')).toBeVisible();
	await expect(confirmPlan()).toBeDisabled();
	await approval().getByRole('button', { name: 'Später entscheiden' }).click();
	if (SHOTS) await shotPlans('erstupload', 'Erstupload', id);

	await openPlans('Erstupload');
	await reviewPlan(id);
	await approval().getByTestId('deploy-plan-override').check();
	await confirmPlan().click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('cat /home/deploy/erst/index.php /home/deploy/erst/about.php')).toBe('hi\nneu\n');
});

test('real SFTP and GitHub: PhpStorm exclusions apply to compare and to a selected transfer', async () => {
	test.skip(!SFTP_PORT || !GITHUB, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container and GitHub stand-in)');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const sh = (script: string) => execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', script]).toString();
	const old = (path: string, text: string) => [`printf '${text}' > /home/deploy/sync/${path}`, `touch -d '2020-01-02 03:04:05' /home/deploy/sync/${path}`];
	sh(
		[
			'rm -rf /home/deploy/sync',
			'mkdir -p /home/deploy/sync/css',
			...old('index.php', 'alt aus PhpStorm\\n'),
			...old('css/terminanfrage.css', '.t{}\\n'),
			...old('css/bewerbung-dialog.css', '.b{}\\n'),
			...old('css/alt.css', '.weg{}\\n'),
			...old('designer.php', '<?php // am Server gebaut\\n'),
			...old('secrets.yml', 'kein: echter Schluessel\\n'),
			'chown -R "$(stat -c %u:%g /home/deploy/site)" /home/deploy/sync'
		].join(' && ')
	);
	const project = await createProject('Hochladen');
	await mapRepository(project.id, 'alice', 'alice/site');
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Sync Test', stage: 'test', protocol: 'sftp', host: '127.0.0.1', port: Number(SFTP_PORT), basePath: 'sync', username: 'deploy', password: 'sftp-Geheim-41d9' }
	});
	expect(made.ok(), await made.text()).toBeTruthy();
	const { id: target } = (await made.json()) as { id: string };
	const tested = (await (await page.request.post(`/v1/deploy-targets/${target}/test`, { ...json, data: {} })).json()) as { offeredHostKey: { fingerprint: string } };
	expect((await page.request.post(`/v1/deploy-targets/${target}/host-key`, { ...json, data: { fingerprint: tested.offeredHostKey.fingerprint } })).ok()).toBe(true);

	// The excludes come from the PhpStorm settings in the repository (acceptance, card 682BB5C2): nothing is typed.
	await openTargets('Hochladen');
	await rows().first().getByTestId('deploy-edit').click();
	await form().getByTestId('deploy-phpstorm-open').click();
	const phpstorm = form().getByTestId('deploy-phpstorm');
	await phpstorm.getByTestId('deploy-phpstorm-repository').click();
	await expect(phpstorm.getByTestId('deploy-phpstorm-added')).toHaveText(['/vendor', '/kontakt.php'], { timeout: 30_000 });
	await phpstorm.getByTestId('deploy-phpstorm-apply').click();
	await form().getByTestId('deploy-save').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	const taken = (await (await page.request.get(`/v1/deploy-targets/${target}`)).json()) as { basePath: string; rules: { excludes: string[] } };
	expect(taken.rules.excludes).toEqual(['/vendor', '/kontakt.php']);
	expect(taken.basePath).toBe('sync');


	const compared = await page.request.post(`/v1/deploy-targets/${target}/compare`, { ...json, data: { repository: 'alice/site', ref: 'main' } });
	expect(compared.ok()).toBe(true);
	const body = await compared.json();
	expect(body.ok).toBe(true);
	expect(body.files.some((file: { path: string }) => file.path.startsWith('vendor/') || file.path === 'kontakt.php')).toBe(false);
	const planned = await page.request.post(`/v1/deploy-targets/${target}/plans`, {
		...json, data: { repository: 'alice/site', ref: body.source.commit, only: ['about.php'] }
	});
	const { plan } = await planned.json();
	expect(plan.files.map((file: { serverPath: string }) => file.serverPath)).toEqual(['about.php']);
	expect((await page.request.post(`/v1/deploy-plans/${plan.id}/request`, { ...json, data: {} })).ok()).toBe(true);
	const approved = await page.request.post(`/v1/deploy-plans/${plan.id}/approve`, { ...json, data: {} });
	expect((await approved.json()).state).toBe('succeeded');
	expect(sh('cat /home/deploy/sync/about.php')).toBe('neu\n');
	expect(sh('ls /home/deploy/sync/css')).toBe('alt.css\nbewerbung-dialog.css\nterminanfrage.css\n');
});

test('real FTPS server: production uploads only after a person confirms it, and so does the way back (card 682BB5C2)', async () => {
	test.skip(!FTPS_PORT || !GITHUB, 'needs scripts/deploy-pwa-e2e.sh (real FTPS container and GitHub stand-in)');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const sh = (script: string) => execFileSync('docker', ['exec', 'todo-deploy-test-ftp', 'sh', '-c', script]).toString();
	sh('rm -rf /home/deploy/prod-pwa && mkdir -p /home/deploy/prod-pwa && chown -R ftpuser:ftpgroup /home/deploy/prod-pwa');
	const project = await createProject('Produktion');
	await mapRepository(project.id, 'alice', 'alice/site');
	const target = async (name: string, protocol: string) => {
		const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
			...json,
			data: { name, stage: 'prod', protocol, host: '127.0.0.1', port: Number(FTPS_PORT), basePath: 'prod-pwa', username: 'deploy', password: 'ftp-Geheim-83c2', tlsCertificate: protocol === 'ftp' ? undefined : readFileSync(FTPS_CERT!, 'utf8'), rules: { excludes: ['/vendor'] } }
		});
		expect(made.ok(), await made.text()).toBeTruthy();
		return ((await made.json()) as { id: string }).id;
	};
	const liveID = await target('Live', 'ftps');
	await target('Live unverschluesselt', 'ftp');

	await openTargets('Produktion');
	const live = rows().filter({ has: page.getByTestId('deploy-name').getByText('Live', { exact: true }) });
	const plain = rows().filter({ hasText: 'Live unverschluesselt' });
	await expect(plain.getByTestId('deploy-upload')).toHaveCount(0);
	await expect(plain.getByTestId('deploy-prod-plain')).toContainText('unverschlüsselt');
	await expect(live.getByTestId('deploy-upload')).toHaveCount(0);
	const made = await page.request.post(`/v1/deploy-targets/${liveID}/plans`, { ...json, data: { ref: 'main' } });
	const { plan } = await made.json();
	expect(plan).toBeTruthy();
	const id = plan.id;
	expect((await page.request.post(`/v1/deploy-plans/${id}/request`, { ...json, data: {} })).ok()).toBe(true);
	await live.getByTestId('deploy-plans-open').click();
	await expect(plans()).toBeVisible({ timeout: 90_000 });
	const first = planCard(id);
	await expect(first.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
	await expect(approval()).toHaveCount(0);
	await reviewPlan(id);
	await expect(approval().getByTestId('deploy-production-band')).toContainText('Änderungen sind sofort für alle sichtbar');
	await expect(approval()).toContainText('Live');
	expect(sh('ls -A /home/deploy/prod-pwa')).toBe('');
	if (SHOTS) await shotBoth('prod-bestaetigen', approval());
	await approval().getByRole('button', { name: 'Später entscheiden' }).click();
	await expect(approval()).toHaveCount(0);
	expect(sh('ls -A /home/deploy/prod-pwa')).toBe('');
	await reviewPlan(id);
	await confirmPlan().click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('cat /home/deploy/prod-pwa/index.php /home/deploy/prod-pwa/about.php')).toBe('hi\nneu\n');

	// The way back asks the same way.
	await planCard(id).getByTestId('deploy-plan-rollback').click();
	await expect(plans().getByTestId('deploy-plans-status')).toHaveText('Rückweg geplant. Prüfe ihn und gib ihn frei.', { timeout: 60_000 });
	const back = plans().locator('[data-testid="deploy-plan"][data-kind="rollback"]');
	const backID = (await back.getAttribute('data-plan-id'))!;
	await reviewPlan(backID);
	expect(sh('cat /home/deploy/prod-pwa/index.php')).toBe('hi\n');
	await expect(confirmPlan()).toHaveText('Freigeben: auf Live · Prod zurücknehmen');
	await confirmPlan().click();
	await expect(planCard(backID).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('find /home/deploy/prod-pwa -type f')).toBe('');
});

/** Light and dark, desktop and phone, of one plan in the history of the first target of `project`. */
async function shotPlans(name: string, project: string, planID: string) {
	mkdirSync(SHOTS!, { recursive: true });
	for (const mode of ['light', 'dark'] as const) {
		await theme(mode);
		// The project is opened on the desktop layout (the phone layout has no project list), then resized.
		await page.setViewportSize({ width: 1280, height: 900 });
		await openPlans(project);
		await waitForStableVisuals(page);
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			await planCard(planID).evaluate((e) => e.scrollIntoView({ block: 'start' }));
			await page.screenshot({ path: `${SHOTS}/uploads-${name}${size}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
			await noOverflow(`${name} ${width}px`);
		}
	}
	await page.setViewportSize({ width: 1280, height: 860 });
	await theme('light');
	await openPlans(project);
}

/** Light and dark, desktop and phone, of the open dialog with `focus` in view (a reload would lose the state). */
async function shotBoth(name: string, focus: Locator) {
	mkdirSync(SHOTS!, { recursive: true });
	for (const mode of ['light', 'dark'] as const) {
		await liveTheme(mode);
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			await focus.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await page.screenshot({ path: `${SHOTS}/${name}${size}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
			await noOverflow(`${name} ${width}px`);
		}
		await page.setViewportSize({ width: 1280, height: 860 });
	}
	await liveTheme('light');
}


/** Light and dark, 1280 and 390 px, of another signed-in page as it is now (`focus` scrolled into view), abnahme f-6b118920. */
async function shotPage(p: Page, name: string, focus?: Locator) {
	mkdirSync(SHOTS!, { recursive: true });
	for (const [mode, scheme] of [['hell', 'light'], ['dunkel', 'dark']] as const) {
		await p.emulateMedia({ colorScheme: scheme });
		await p.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), scheme === 'dark');
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844]] as const) {
			await p.setViewportSize({ width, height });
			await waitForStableVisuals(p);
			await focus?.evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await p.screenshot({ path: `${SHOTS}/${name}${size}-${mode}.png` });
			const w = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
			expect(w.doc, `${name} ${width}px overflows`).toBeLessThanOrEqual(w.inner);
		}
	}
	await p.emulateMedia({ colorScheme: 'light' });
	await p.evaluate(() => document.documentElement.classList.remove('dark'));
	await p.setViewportSize({ width: 1280, height: 860 });
}

/** Saves a target for the real SFTP test server under `login` and confirms its host key (as the signed-in `page`). */
async function realTarget(project: string, name: string, login: string, password: string) {
	await createProject(project);
	await openTargets(project);
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill(name);
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(String(SFTP_PORT));
	await form().getByLabel('Basispfad').fill('site');
	await form().getByLabel('Benutzer').fill(login);
	await form().getByLabel('Passwort', { exact: true }).fill(password);
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(1);
	await rows().first().getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(/^SHA256:/, { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt', { timeout: 30_000 });
	return (await rows().first().getAttribute('data-target-id'))!;
}
const serverFile = (login: string, path: string) =>
	execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', `cat "/home/${login}/site/${path}" 2>/dev/null || echo FEHLT`]).toString();

test('real SFTP server: a person with the role Bearbeiten (like Vaty) approves, uploads and takes back, but cannot change the target (Deploy-Recht)', async ({ browser }) => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const target = await realTarget('Vaty Seite', 'Vaty Echt', 'deploy', 'sftp-Geheim-41d9');
	const projectID = (await (await page.request.get('/v1/projects')).json() as { id: string; name: string }[]).find((p) => p.name === 'Vaty Seite')!.id;
	await page.goto('/settings/admin-invitations');
	await page.getByTestId('invite-create').click();
	const code = ((await page.getByTestId('invite-code').textContent()) ?? '').trim();
	const vaty = await signedInPage(browser, 'Vaty Bearbeiter', code);
	try {
		await vaty.setViewportSize({ width: 1280, height: 860 });
		const vatyID = ((await (await vaty.request.get('/v1/me')).json()) as { id: string }).id;
		const grant = await page.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: vatyID, role: 'edit' } });
		expect(grant.ok(), await grant.text()).toBeTruthy();

		const id = await planUpload(target, { 'index.php': 'hi\n', 'vaty/neu.php': '<?php echo "Vaty";\n' }, 'Von Vaty freigegeben');
		await vaty.goto('/');
		await vaty.getByTestId('project-item').getByRole('button', { name: /^Vaty Seite/ }).first().click();
		await vaty.getByTestId('project-more').click();
		await vaty.getByTestId('deploy-targets-open').click();
		const vdialog = vaty.getByTestId('deploy-targets-dialog');
		const vrow = vdialog.getByTestId('deploy-target').first();
		// Deploy right: test and history are there; changing the target is not.
		await expect(vrow.getByTestId('deploy-test')).toBeVisible();
		await expect(vrow.getByTestId('deploy-plans-open')).toBeVisible();
		await expect(vrow.getByTestId('deploy-edit')).toHaveCount(0);
		await expect(vrow.getByTestId('deploy-delete')).toHaveCount(0);
		await expect(vdialog.getByTestId('deploy-add')).toHaveCount(0);
		await expect(vdialog.getByText(/Ziele anlegen und ändern dürfen nur Personen mit der Rolle „Verwalten“/)).toBeVisible();
		await expect(vdialog.getByText(/Hochladen, Freigeben, Holen und Löschen dürfen Personen mit der Rolle „Bearbeiten“/)).toBeVisible();
		if (SHOTS) await shotPage(vaty, 'deploy-recht-nur-ansicht', vdialog.getByTestId('deploy-readonly'));

		// The history opens in the project's Deploy tab: review page, confirm, done.
		await vrow.getByTestId('deploy-plans-open').click();
		const vplans = vaty.getByTestId('deploy-plans');
		const vplan = vplans.locator(`[data-testid="deploy-plan"][data-plan-id="${id}"]`);
		await expect(vplan.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe', { timeout: 30_000 });
		await expect(vplans.getByText(/Freigeben dürfen/)).toHaveCount(0);
		const approve = async (card: Locator) => {
			await card.getByTestId('deploy-plan-review').click();
			await vaty.getByTestId('deploy-approval').getByTestId('deploy-approval-confirm').click();
		};
		await approve(vplan);
		await expect(vplan.getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
		expect(serverFile('deploy', 'vaty/neu.php')).toBe('<?php echo "Vaty";\n');
		// And the way back is theirs, too.
		await vplan.getByTestId('deploy-plan-rollback').click();
		await expect(vplans.getByTestId('deploy-plans-status')).toHaveText('Rückweg geplant. Prüfe ihn und gib ihn frei.', { timeout: 60_000 });
		const back = vplans.locator('[data-testid="deploy-plan"][data-kind="rollback"]');
		await approve(back);
		await expect(back.getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
		expect(serverFile('deploy', 'vaty/neu.php')).toBe('FEHLT\n');
		if (SHOTS) await shotPage(vaty, 'deploy-recht-bearbeiter-verlauf', vplan);
		// The target itself stays with the people who manage the project: the server says no to the PATCH.
		const patch = await vaty.request.patch(`/v1/deploy-targets/${target}`, { ...json, data: { name: 'Umbenannt' } });
		expect(patch.ok()).toBe(false);
		// The comparison of a project with a repository: the transfer button is theirs, the target settings are not.
		const kubus = (await (await page.request.get('/v1/projects')).json() as { id: string; name: string }[]).find((p) => p.name === 'Kubus Echt')!.id;
		const shared = await page.request.put(`/v1/projects/${kubus}/grants`, { ...json, data: { principalType: 'person', principalID: vatyID, role: 'edit' } });
		expect(shared.ok(), await shared.text()).toBeTruthy();
		await vaty.goto(`/project/${kubus}/deploy`);
		const tab = vaty.getByTestId('deploy-tab');
		await expect(tab.getByTestId('deploy-transfer')).toBeVisible({ timeout: 60_000 });
		await expect(tab.getByText('Mit deinen Projekt-Rechten kannst du den Stand ansehen')).toHaveCount(0);
		await expect(tab.getByTestId('deploy-tab-manage')).toHaveCount(0);
		// Abnahme f-6b118920: „Synchronisieren“ and „Prüfen“ are theirs, in the comparison and on the phone.
		await expect(tab.getByTestId('deploy-transfer')).toContainText('synchronisieren');
		if (SHOTS) await shotPage(vaty, 'deploy-recht-abgleich', tab.getByTestId('deploy-transfer'));
	} finally {
		await vaty.context().close();
	}
});

test('real SFTP server that refuses to set the modification time (chtimes): test and upload work and say so, the next upload is not locked (abnahme f-a5b894fb)', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const target = await realTarget('Ohne Zeit', 'Ohne Zeit Test', 'keinezeit', 'keinezeit-Geheim-8d31');
	await rows().first().getByTestId('deploy-test').click();
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText(/^Verbindung ok: \d+ Dateien im Basispfad\.$/, { timeout: 60_000 });
	await expect(dialog().getByTestId('deploy-test-timenote')).toContainText('Änderungszeit');
	await expect(dialog().getByTestId('deploy-test-rights')).toHaveText('Lesen: geht · Schreiben: geht · Löschen: geht');
	if (SHOTS) await shotBoth('chtimes-verbindungstest', dialog().getByTestId('deploy-test-timenote'));

	const first = await planUpload(target, { 'index.php': 'hi\n', 'zeit/neu.php': '<?php echo 1;\n' }, 'Erster Lauf');
	await rows().first().getByTestId('deploy-plans-open').click();
	await expect(planCard(first).getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe', { timeout: 30_000 });
	await reviewPlan(first);
	await confirmPlan().click();
	await expect(planCard(first).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	await expect(planCard(first).getByTestId('deploy-plan-result')).toHaveText('1 Datei geschrieben.');
	await expect(planCard(first).getByTestId('deploy-plan-timenote')).toContainText('Änderungszeit');
	expect(serverFile('keinezeit', 'zeit/neu.php')).toBe('<?php echo 1;\n');
	if (SHOTS) await shotPlans('chtimes-lauf', 'Ohne Zeit', first);

	// Drift is judged against what Todolino stored, so the file's time on the server does not matter: the next run is not locked.
	const second = await planUpload(target, { 'index.php': 'hi\n', 'zeit/neu.php': '<?php echo 2;\n' }, 'Zweiter Lauf');
	await plans().getByTestId('deploy-plans-reload').click();
	await expect(planCard(second).getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
	await expect(planCard(second).getByTestId('deploy-plan-blocker')).toHaveCount(0);
	await reviewPlan(second);
	await confirmPlan().click();
	await expect(planCard(second).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(serverFile('keinezeit', 'zeit/neu.php')).toBe('<?php echo 2;\n');

	// A change on the server is still found: that file locks the next plan.
	execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', 'echo vom-hoster >> /home/keinezeit/site/zeit/neu.php']);
	const third = await planUpload(target, { 'index.php': 'hi\n', 'zeit/neu.php': '<?php echo 3;\n' }, 'Dritter Lauf');
	await plans().getByTestId('deploy-plans-reload').click();
	await expect(planCard(third).getByTestId('deploy-plan-blocker')).toContainText('zeit/neu.php');
});

test('real SFTP server that refuses to delete: test and run say „Löschen“, not „Dateien anlegen“ (abnahme f-6b118920)', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(240_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const target = await realTarget('Ohne Löschen', 'Ohne Löschen Test', 'keinloeschen', 'keinloeschen-Geheim-6e14');
	await rows().first().getByTestId('deploy-test').click();
	const result = dialog().getByTestId('deploy-test-result');
	// Runde 2: the probe file was written, only removing it failed.
	await expect(result).toContainText('Beim Löschen: Löschen ist nicht erlaubt.', { timeout: 60_000 });
	await expect(result).not.toContainText('anlegen ist nicht erlaubt');
	await expect(result).toContainText('.todolino-schreibtest-');
	await expect(dialog().getByTestId('deploy-test-rights')).toHaveText('Lesen: geht · Schreiben: geht · Löschen: geht nicht');
	if (SHOTS) await shotBoth('loeschen-verweigert-verbindungstest', result);

	// A run that deletes a file the server keeps: the history names the refused delete.
	const made = await page.request.post(`/v1/deploy-targets/${target}/plans`, { ...json, data: {
		files: manifestOf({ [`neu-${Date.now()}.php`]: 'neu\n' }), deletes: ['designer.html'], note: 'Löschen', ref: 'main@abc1234' } });
	expect(made.ok(), await made.text()).toBeTruthy();
	const plan = ((await made.json()) as { plan: { id: string } }).plan;
	expect((await page.request.post(`/v1/deploy-plans/${plan.id}/request`, { ...json, data: {} })).ok()).toBeTruthy();
	await rows().first().getByTestId('deploy-plans-open').click();
	await expect(planCard(plan.id).getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe', { timeout: 30_000 });
	await reviewPlan(plan.id);
	await confirmPlan().click();
	await expect(planCard(plan.id).getByTestId('deploy-plan-state')).toHaveText('fehlgeschlagen', { timeout: 60_000 });
	await expect(planCard(plan.id)).toContainText('Beim Löschen: Löschen ist nicht erlaubt.');
	await expect(planCard(plan.id)).toContainText('„designer.html“ liegt weiter auf dem Server.');
	await expect(planCard(plan.id)).toContainText('1 Datei wurde trotzdem geändert.');
	await expect(planCard(plan.id)).not.toContainText('Verbindungstest');
	expect(serverFile('keinloeschen', 'designer.html')).toBe('<p>vom Designer</p>\n');
	if (SHOTS) await shotPlans('loeschen-verweigert-lauf', 'Ohne Löschen', plan.id);
});

// Last on purpose: it moves the default branch of the shared repository.
test('real SFTP and GitHub: a person with the role Bearbeiten fetches server changes, also conflicting ones, and newer commits are not undone (card E5A5DEC2)', async ({ browser }) => {
	test.skip(!SFTP_PORT || !BARE, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container and GitHub stand-in)');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 860 });
	const sh = (script: string) => execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', script]).toString();
	const bare = (...args: string[]) => execFileSync('git', ['-C', BARE!, ...args]).toString().trim();
	sh('rm -rf /home/deploy/holen && mkdir -p /home/deploy/holen && chown "$(stat -c %u:%g /home/deploy/site)" /home/deploy/holen');
	const project = await createProject('Holen');
	await mapRepository(project.id, 'alice', 'alice/site');
	// The owner's agent connection: the person with "Bearbeiten" may not read the connection list (card D1F44114).
	const agent = await connect(page, 'Claude Code (Agent)', [project.id]);
	// A new project: its Deploy tab can still replace the dialog after `openTargets` found it, so both steps repeat together.
	await expect(async () => {
		await openTargets('Holen');
		await dialog().getByTestId('deploy-add').click({ timeout: 3000 });
	}).toPass({ timeout: 90_000 });
	await form().getByLabel('Name', { exact: true }).fill('Website Test');
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(String(SFTP_PORT));
	await form().getByLabel('Basispfad').fill('holen');
	await form().getByLabel('Benutzer').fill('deploy');
	await form().getByLabel('Passwort', { exact: true }).fill('sftp-Geheim-41d9');
	await form().getByTestId('deploy-save').click();
	await expect(rows()).toHaveCount(1);
	await rows().first().getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(/^SHA256:/, { timeout: 30_000 });
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt', { timeout: 30_000 });
	const target = (await rows().first().getAttribute('data-target-id'))!;
	const ruled = await page.request.patch(`/v1/deploy-targets/${target}`, { ...json, data: { rules: { excludes: ['/vendor'] } } });
	expect(ruled.ok(), await ruled.text()).toBeTruthy();

	// Todolino uploads the default branch: this is the last uploaded state.
	const made = await page.request.post(`/v1/deploy-targets/${target}/plans`, { ...json, data: { note: 'Stand hochladen' } });
	const plan = (await made.json()) as { ok: boolean; plan: { id: string } };
	expect(plan.ok, JSON.stringify(plan)).toBe(true);
	expect((await page.request.post(`/v1/deploy-plans/${plan.plan.id}/request`, { ...json, data: {} })).ok()).toBe(true);
	await openPlans('Holen');
	await reviewPlan(plan.plan.id);
	await confirmPlan().click();
	await expect(planCard(plan.plan.id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 90_000 });
	const uploaded = bare('rev-parse', 'main');

	// Afterwards the repository moves on (not uploaded yet), and somebody edits two files directly on the server,
	// one of them also changed in the repository: a conflict.
	const work = mkdtempSync(join(tmpdir(), 'holen-'));
	const git = (...args: string[]) => execFileSync('git', ['-C', work, '-c', 'user.name=E2E', '-c', 'user.email=e2e@example.invalid', '-c', 'core.autocrlf=false', ...args]);
	execFileSync('git', ['clone', '-q', BARE!, work]);
	writeFileSync(join(work, 'css/app.css'), 'a{}\nb{}\nneuer{}\n');
	writeFileSync(join(work, 'kontakt.php'), '<?php echo "neu im Repository";\n');
	git('commit', '-q', '-am', 'newer changes, not uploaded');
	git('push', '-q', 'origin', 'main');
	rmSync(work, { recursive: true, force: true });
	const newer = bare('rev-parse', 'main');
	sh("printf 'auf dem Server geaendert\\n' > /home/deploy/holen/about.php && printf '<?php echo \"vom Server\";\\n' > /home/deploy/holen/kontakt.php");

	await page.goto('/settings/admin-invitations');
	await page.getByTestId('invite-create').click();
	const code = ((await page.getByTestId('invite-code').textContent()) ?? '').trim();
	const person = await signedInPage(browser, 'Vaty Holen', code);
	try {
		await person.setViewportSize({ width: 1280, height: 900 });
		const personID = ((await (await person.request.get('/v1/me')).json()) as { id: string }).id;
		const grant = await page.request.put(`/v1/projects/${project.id}/grants`, { ...json, data: { principalType: 'person', principalID: personID, role: 'edit' } });
		expect(grant.ok(), await grant.text()).toBeTruthy();

		await person.goto(`/project/${project.id}/deploy`);
		const tab = person.getByTestId('deploy-tab');
		const file = (path: string) => tab.locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
		await expect(file('kontakt.php')).toBeVisible({ timeout: 90_000 });
		for (const path of ['about.php', 'kontakt.php']) {
			const fetch = file(path).getByRole('button', { name: 'Vom Server holen (Pull Request)' });
			await fetch.click();
			await expect(fetch).toHaveAttribute('aria-pressed', 'true');
		}
		await tab.getByTestId('deploy-transfer').click();
		// The pull request is there first; the upload of the newer files is its own question.
		const result = tab.getByTestId('deploy-branch-result');
		const link = result.getByRole('link', { name: 'Pull Request ansehen' });
		await expect(link).toBeVisible({ timeout: 90_000 });
		// The review card goes to the connection, and nothing claims there is none.
		const handover = result.getByTestId('deploy-branch-connection');
		await expect(handover).toHaveText('Die Prüfkarte geht an die Verbindung „Claude Code (Agent)“.');
		expect((await person.request.get(`/v1/projects/${project.id}/connections`)).status()).toBe(403);
		type Card = { title: string; assigneeConnectionID?: string };
		const listed = (await (await page.request.get(`/v1/tasks?projectID=${project.id}`)).json()) as Card[] | { items: Card[] };
		const cards = (Array.isArray(listed) ? listed : listed.items).filter((c) => c.title === 'Server-Änderungen prüfen: Website Test');
		expect(cards.map((c) => c.assigneeConnectionID?.toLowerCase())).toEqual([agent.grantID.toLowerCase()]);
		const question = tab.getByTestId('deploy-approval');
		await expect(question).toBeVisible({ timeout: 60_000 });
		if (SHOTS) await shotPage(person, 'holen-bearbeiter-rueckfrage', result);
		await question.getByTestId('deploy-approval-cancel').click();
		await expect(question).toHaveCount(0);
		await expect(link).toBeVisible();
		if (SHOTS) await shotPage(person, 'holen-bearbeiter-pr', result);
	} finally {
		await person.context().close();
	}
	// Nothing was written to the server.
	expect(sh('cat /home/deploy/holen/about.php /home/deploy/holen/css/app.css')).toBe('auf dem Server geaendert\na{}\nb{}\n');
	// The branch starts at the uploaded state and changes only the fetched files.
	const branch = bare('for-each-ref', '--format=%(refname)', 'refs/heads/server/');
	expect(branch.split('\n')).toHaveLength(1);
	expect(bare('rev-parse', `${branch}~1`)).toBe(uploaded);
	expect(bare('diff', '--name-only', uploaded, branch).split('\n')).toEqual(['about.php', 'kontakt.php']);
	// Merging keeps the newer commit; the file changed on both sides is a conflict, not silently overwritten.
	const merge = spawnSync('git', ['-C', BARE!, 'merge-tree', '--write-tree', '--name-only', newer, branch], { encoding: 'utf8' });
	const [tree, ...conflicted] = merge.stdout.split('\n\n')[0].split('\n');
	expect(merge.status).toBe(1);
	expect(conflicted).toEqual(['kontakt.php']);
	expect(bare('show', `${tree}:css/app.css`)).toBe('a{}\nb{}\nneuer{}');
	expect(bare('show', `${tree}:about.php`)).toBe('auf dem Server geaendert');
});

test('real FTP server with one connection: the message names the cause, the limit 1 lets the test through (card CD765F30)', async () => {
	test.skip(!FTP_ONE_PORT, 'needs scripts/deploy-pwa-e2e.sh (FTP container that takes one connection)');
	test.setTimeout(180_000);
	const p = await createProject('Webshop');
	await openTargets('Webshop');
	await dialog().getByTestId('deploy-add').click();
	await form().getByLabel('Name', { exact: true }).fill('Testserver');
	await expect(form().getByLabel('Verbindungen gleichzeitig (optional)')).toHaveCount(0);
	await form().getByLabel('Protokoll').selectOption('ftp');
	await form().getByLabel('Host').fill('127.0.0.1');
	await form().getByLabel('Port').fill(FTP_ONE_PORT!);
	await form().getByLabel('Basispfad').fill('site');
	await form().getByLabel('Benutzer').fill('deploy');
	await form().getByLabel('Passwort', { exact: true }).fill('ftp-Geheim-83c2');
	await form().getByTestId('deploy-save').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');

	const row = rows().first();
	const result = dialog().getByTestId('deploy-test-result');
	await row.getByTestId('deploy-test').click();
	await expect(result).toContainText('zu viele gleichzeitig', { timeout: 60_000 });
	await expect(result).not.toContainText('Passwort oder Schlüssel stimmen nicht');
	if (SHOTS) await shotBoth('ftp-limit-message', result);

	await row.getByTestId('deploy-edit').click();
	const limit = form().getByLabel('Verbindungen gleichzeitig (optional)');
	await limit.fill('0');
	await form().getByTestId('deploy-save').click();
	await expect(form().getByTestId('deploy-form-error')).toContainText('1 bis 32');
	await limit.fill('1');
	if (SHOTS) await shotBoth('ftp-limit-field', limit);
	await form().getByTestId('deploy-save').click();
	await expect(dialog().getByTestId('deploy-status')).toHaveText('Ziel gespeichert.');
	const listed = (await (await page.request.get(`/v1/projects/${p.id}/deploy-targets`)).json()) as { items: { maxConnections?: number }[] };
	expect(listed.items[0].maxConnections).toBe(1);

	await row.getByTestId('deploy-test').click();
	await expect(result).toContainText('Verbindung ok', { timeout: 90_000 });
	if (SHOTS) await shotBoth('ftp-limit-passes', result);
});
