import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const GITHUB = process.env.E2E_GITHUB_URL;
const SHOTS = process.env.E2E_SHOTS;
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
	await page.getByTestId('project-item').getByRole('button', { name, exact: true }).first().click();
	await page.getByTestId('project-more').click();
	await page.getByTestId('deploy-targets-open').click();
	await expect(page.getByTestId('deploy-targets-dialog')).toBeVisible();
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
	// The emulated media change reaches the app's theme a moment later and re-applies its stored mode; set the class after that.
	await page.waitForTimeout(400);
	await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
	await page.waitForTimeout(400);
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

test('host key confirmation and the sync view with its actions (server answers simulated)', async () => {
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
	const commit = '0123456789abcdef0123456789abcdef01234567';
	await page.route(`**/v1/deploy-targets/${id}/github*`, (r) =>
		r.fulfill({ json: { ok: true, repositories: ['acme/kubus'], repository: 'acme/kubus', defaultBranch: 'main', branches: ['main', 'feature/neu'], more: false } })
	);
	await page.route(`**/v1/deploy-targets/${id}/compare`, (r) =>
		r.fulfill({
			json: {
				ok: true,
				source: { repository: 'acme/kubus', ref: 'feature/neu', commit, defaultBranch: 'main', onDefaultBranch: false, committedAt: '2026-11-29T10:30:00Z' },
				summary: { same: 2, new: 1, changed: 1, serverOnly: 1, unverified: 0 },
				files: [
					{ path: 'index.php', serverPath: 'index.php', status: 'same', repoSize: 3, serverSize: 3 },
					{ path: 'css/app.css', serverPath: 'css/app.css', status: 'same', repoSize: 8, serverSize: 10 },
					{ path: 'about.php', serverPath: 'about.php', status: 'changed', repoSize: 4, serverSize: 4 },
					{ path: 'kontakt.php', serverPath: 'kontakt.php', status: 'new', repoSize: 14 },
					{ path: '', serverPath: 'designer.html', status: 'serverOnly', serverSize: 20 }
				]
			}
		})
	);

	await target.getByTestId('deploy-test').click();
	const offer = dialog().getByTestId('deploy-hostkey-offer');
	await expect(offer).toContainText('ssh-ed25519');
	await expect(offer.getByTestId('deploy-fingerprint')).toHaveText(fingerprint);
	await offer.getByTestId('deploy-hostkey-confirm').click();
	await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt');
	expect(confirmed).toBe(fingerprint);
	await rows().first().getByTestId('deploy-test').click();
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText('Verbindung ok: 4 Dateien im Basispfad.');

	await rows().first().getByTestId('deploy-sync').click();
	const sync = dialog().getByTestId('deploy-sync-view');
	await expect(sync.getByTestId('deploy-sync-intro')).toContainText('Gelöscht wird nur, was du selbst anklickst');
	// No folder on this device: repository and branch come from GitHub, the default branch is chosen.
	await expect(sync.locator('input[type="file"]')).toHaveCount(0);
	const branch = sync.getByLabel('Branch', { exact: true });
	await expect(sync.getByLabel('Repository', { exact: true })).toHaveValue('acme/kubus');
	await expect(sync.getByLabel('Repository', { exact: true })).toBeDisabled();
	await expect(branch).toHaveValue('main');
	await expect(branch.locator('option')).toHaveText(['main (Standard)', 'feature/neu']);
	await branch.selectOption('feature/neu');
	const compare = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/compare'));
	await sync.getByTestId('deploy-sync-start').click();
	// Only the choice is sent, nothing about local files.
	expect((await compare).postDataJSON()).toEqual({ repository: 'acme/kubus', ref: 'feature/neu' });
	await expect(sync.getByTestId('deploy-sync-source')).toHaveText('Verglichen mit acme/kubus, Branch feature/neu, Commit 0123456');
	// A typed commit wins over the branch.
	await sync.getByLabel('Commit oder Branch (optional)').fill(' 0123456789 ');
	await expect(branch).toBeDisabled();
	const byCommit = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/compare'));
	await sync.getByTestId('deploy-sync-start').click();
	expect((await byCommit).postDataJSON()).toEqual({ repository: 'acme/kubus', ref: '0123456789' });
	await expect(sync.getByTestId('deploy-sync-count-same')).toHaveText('2 gleich');
	await expect(sync.getByTestId('deploy-sync-head-left')).toContainText('Stand vom 29.11.2026');
	await expect(sync.getByTestId('deploy-sync-count-changed')).toHaveText('1 geändert');
	await expect(sync.getByTestId('deploy-sync-count-new')).toHaveText('1 neu');
	await expect(sync.getByTestId('deploy-sync-count-serverOnly')).toHaveText('1 nur Server');
	const designer = sync.getByTestId('deploy-sync-file').filter({ hasText: 'designer.html' });
	await expect(designer).toHaveAttribute('data-status', 'serverOnly');
	// Equal files are hidden until asked for.
	await expect(sync.getByTestId('deploy-sync-file')).toHaveCount(3);
	await sync.getByTestId('deploy-sync-kind-same').click();
	await expect(sync.getByTestId('deploy-sync-file')).toHaveCount(5);
	await expect(sync.getByTestId('deploy-sync-file').filter({ hasText: 'app.css' })).toHaveAttribute('data-status', 'same');
	await sync.getByTestId('deploy-sync-filter').fill('APP');
	await expect(sync.getByTestId('deploy-sync-file')).toHaveCount(1);
	await sync.getByTestId('deploy-sync-filter').fill('');
	// Proposal: differences go up, nothing on the server is deleted without a click (button or keyboard).
	await expect(sync.getByTestId('deploy-sync-selection')).toHaveText('2 hochladen · 0 löschen · 0 holen');
	await expect(designer).toHaveAttribute('data-action', 'skip');
	await designer.getByTestId('deploy-sync-action').press('Space');
	await expect(designer).toHaveAttribute('data-action', 'delete');
	await expect(sync.getByTestId('deploy-sync-delete-warn')).toContainText('designer.html');
	await designer.getByTestId('deploy-sync-action').press('Space');
	await expect(designer).toHaveAttribute('data-action', 'fetch');
	await expect(sync.getByTestId('deploy-sync-selection')).toHaveText('2 hochladen · 0 löschen · 1 holen');
	await expect(sync.getByTestId('deploy-sync-delete-warn')).toHaveCount(0);
	// Enter runs the chosen actions (here the pull request first, answered with a refusal) and keeps the action.
	await page.route(`**/v1/deploy-targets/${id}/pull-request`, (r) => r.fulfill({ json: { ok: false, code: 'deploy_failed' } }));
	const run = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/pull-request'));
	await designer.getByTestId('deploy-sync-action').press('Enter');
	expect((await run).postDataJSON()).toEqual({ repository: 'acme/kubus', paths: ['designer.html'] });
	await expect(designer).toHaveAttribute('data-action', 'fetch');
	await expect(sync.getByTestId('deploy-sync-run-error')).not.toHaveText('');
	// Compare by size: about.php (same size, other content) is no longer proposed; app.css (CRLF, bigger) now differs.
	const row = (name: string) => sync.getByTestId('deploy-sync-file').filter({ hasText: name });
	await sync.getByLabel('Vergleichen nach').selectOption('size');
	await expect(row('about.php')).toHaveAttribute('data-status', 'same');
	await expect(row('about.php')).toHaveAttribute('data-action', 'skip');
	await expect(row('app.css')).toHaveAttribute('data-status', 'changed');
	await expect(row('app.css')).toHaveAttribute('data-action', 'upload');
	await sync.getByLabel('Vergleichen nach').selectOption('content');
	await expect(sync.getByTestId('deploy-sync-selection')).toHaveText('2 hochladen · 0 löschen · 1 holen');

	await page.setViewportSize({ width: 320, height: 700 });
	await noOverflow('sync view at 320 px');
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.unrouteAll();

	// The real server from here on: without a GitHub app (CI) or without a mapped repository it says what is missing.
	await openTargets('Kubus');
	await rows().first().getByTestId('deploy-sync').click();
	await expect(sync.getByTestId('deploy-sync-error')).toContainText(GITHUB ? 'zuordnen' : 'GitHub-App noch nicht eingerichtet');
	await expect(sync.getByRole('button', { name: 'Erneut versuchen' })).toBeVisible();
	await expect(sync.getByTestId('deploy-sync-start')).toHaveCount(0);
	await noOverflow('sync error');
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

	await rows().first().getByTestId('deploy-sync').click();
	const sync = dialog().getByTestId('deploy-sync-view');
	await expect(sync.getByTestId('deploy-sync-error')).toContainText('zuordnen');
	/** Light and dark pictures of an error the real server reports. */
	const errors = async (name: 'fehler-nicht-zugeordnet' | 'fehler-branch') => {
		if (!SHOTS) return;
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			await theme(mode);
			await openTargets('Kubus Echt');
			await rows().first().getByTestId('deploy-sync').click();
			if (name === 'fehler-branch') {
				await sync.getByLabel('Commit oder Branch (optional)').fill('gibt/es-nicht');
				await sync.getByTestId('deploy-sync-start').click();
			}
			await expect(sync.getByTestId('deploy-sync-error')).toBeVisible({ timeout: 30_000 });
			await page.screenshot({ path: `${SHOTS}/${name}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
		}
		await theme('light');
	};
	await errors('fehler-nicht-zugeordnet');

	await mapRepository(project.id, 'alice', 'alice/site');
	await openTargets('Kubus Echt');
	await rows().first().getByTestId('deploy-sync').click();
	const branch = sync.getByLabel('Branch', { exact: true });
	await expect(sync.getByLabel('Repository', { exact: true })).toHaveValue('alice/site', { timeout: 30_000 });
	await expect(branch).toHaveValue('main');
	// A branch that does not exist is named as such.
	await sync.getByLabel('Commit oder Branch (optional)').fill('gibt/es-nicht');
	await sync.getByTestId('deploy-sync-start').click();
	await expect(sync.getByTestId('deploy-sync-error')).toHaveText('Diesen Branch gibt es im Repository nicht (gelöscht oder falsch geschrieben).', { timeout: 30_000 });
	await sync.getByLabel('Commit oder Branch (optional)').fill('');
	// Another branch holds one file more.
	await branch.selectOption('feature/neu');
	await sync.getByTestId('deploy-sync-start').click();
	await expect(sync.getByTestId('deploy-sync-count-new')).toHaveText('3002 neu', { timeout: 60_000 });
	await expect(sync.getByTestId('deploy-sync-source')).toHaveText(/^Verglichen mit alice\/site, Branch feature\/neu, Commit [0-9a-f]{7}$/);
	await branch.selectOption('main');
	await sync.getByTestId('deploy-sync-start').click();
	await expect(sync.getByTestId('deploy-sync-source')).toHaveText(/^Verglichen mit alice\/site, Branch main, Commit [0-9a-f]{7}$/, { timeout: 60_000 });
	await expect(sync.getByTestId('deploy-sync-summary')).toBeVisible({ timeout: 60_000 });
	await expect(sync.getByTestId('deploy-sync-count-new')).toHaveText('3001 neu');
	await sync.getByTestId('deploy-sync-kind-same').click();
	// A big folder starts collapsed with its counts; small ones are open.
	const vendor = sync.locator('[data-testid="deploy-sync-dir"][data-path="vendor"]');
	await expect(vendor.locator('details').first()).not.toHaveAttribute('open');
	await expect(sync.locator('[data-testid="deploy-sync-dir"][data-path="css"] details').first()).toHaveAttribute('open');
	const status = async (name: string) => sync.getByTestId('deploy-sync-file').filter({ has: page.getByText(name, { exact: true }) }).getAttribute('data-status');
	expect(await status('index.php')).toBe('same');
	expect(await status('app.css')).toBe('same'); // CRLF on the server, LF in the repository
	expect(await status('about.php')).toBe('changed');
	expect(await status('kontakt.php')).toBe('new');
	expect(await status('designer.html')).toBe('serverOnly');
	// Default excludes: neither .env nor node_modules show up although the repository holds them; symlinks on the server are not listed.
	const fileAt = (path: string) => sync.locator(`[data-testid="deploy-sync-file"][data-path*="${path}"]`);
	await expect(fileAt('.env')).toHaveCount(0);
	await expect(fileAt('node_modules')).toHaveCount(0);
	await expect(fileAt('link.txt')).toHaveCount(0);
	await expect(fileAt('etclink')).toHaveCount(0);

	if (SHOTS) {
		mkdirSync(SHOTS, { recursive: true });
		for (const mode of ['light', 'dark'] as const) {
			const suffix = mode === 'light' ? 'hell' : 'dunkel';
			await theme(mode);
			await page.setViewportSize({ width: 1280, height: 900 });
			await openTargets('Kubus Echt');
			await expect(rows()).toHaveCount(1);
			await expect(rows().first().getByTestId('deploy-hostkey')).toHaveText('Host-Schlüssel bestätigt');
			await page.screenshot({ path: `${SHOTS}/ziele-${suffix}.png` });
			await dialog().getByTestId('deploy-add').click();
			await form().getByLabel('Name', { exact: true }).fill('Kubus Altserver');
			await form().getByLabel('Protokoll').selectOption('ftp');
			await page.screenshot({ path: `${SHOTS}/formular-ftp-${suffix}.png` });
			await form().getByRole('button', { name: 'Abbrechen' }).click();
			await rows().first().getByTestId('deploy-sync').click();
			await expect(sync.getByTestId('deploy-sync-start')).toBeEnabled({ timeout: 30_000 });
			await page.screenshot({ path: `${SHOTS}/auswahl-${suffix}.png` });
			await sync.getByTestId('deploy-sync-start').click();
			await expect(dialog().getByTestId('deploy-sync-summary')).toBeVisible({ timeout: 60_000 });
			await page.screenshot({ path: `${SHOTS}/sync-${suffix}.png` });
			await page.setViewportSize({ width: 390, height: 844 });
			await page.screenshot({ path: `${SHOTS}/sync-mobil-${suffix}.png` });
		}
		await theme('light');
		await page.setViewportSize({ width: 1280, height: 860 });
		await errors('fehler-branch');
	}
	await page.setViewportSize({ width: 320, height: 700 });
	await noOverflow('real sync view at 320 px');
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
const plans = () => dialog().getByTestId('deploy-plans');
const planCard = (id: string) => plans().locator(`[data-testid="deploy-plan"][data-plan-id="${id}"]`);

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
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'about.php' })).toContainText('überschreibt Server-Änderung');
	// The server file is not Todolino's: locked until the person says so.
	await expect(card.getByTestId('deploy-plan-blocker')).toContainText('about.php');
	await expect(card.getByTestId('deploy-plan-approve')).toBeDisabled();
	expect(onServer('kontakt.php')).toBe('FEHLT\n');

	if (SHOTS) await shotPlans('gesperrt', 'Kubus Echt', id);
	await openPlans('Kubus Echt');
	await planCard(id).getByTestId('deploy-plan-override').check();
	await planCard(id).getByTestId('deploy-plan-approve').click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	await expect(planCard(id).getByTestId('deploy-plan-result')).toHaveText('2 Dateien geschrieben.');
	expect(onServer('about.php')).toBe('neu aus dem Repo\n');
	expect(onServer('kontakt.php')).toBe('<?php echo 1;\n');

	// A plan nobody asked for cannot be approved here.
	const unasked = await planUpload(target, { ...files, 'about.php': 'noch nicht beantragt\n' }, 'Nur geplant', false);
	await plans().getByTestId('deploy-plans-reload').click();
	await expect(planCard(unasked).getByTestId('deploy-plan-state')).toHaveText('geplant');
	await expect(planCard(unasked).getByTestId('deploy-plan-approve')).toHaveCount(0);
	await expect(planCard(unasked).getByTestId('deploy-plan-unasked')).toBeVisible();
	await planCard(unasked).getByTestId('deploy-plan-reject').click();
	await expect(planCard(unasked).getByTestId('deploy-plan-state')).toHaveText('abgelehnt');

	// A second request is rejected: nothing changes.
	const second = await planUpload(target, { ...files, 'about.php': 'unerwünscht\n' }, 'Bitte nicht');
	await plans().getByTestId('deploy-plans-reload').click();
	await planCard(second).getByTestId('deploy-plan-reject').click();
	await expect(planCard(second).getByTestId('deploy-plan-state')).toHaveText('abgelehnt');
	await expect(planCard(second).getByTestId('deploy-plan-approve')).toHaveCount(0);
	expect(onServer('about.php')).toBe('neu aus dem Repo\n');

	// A change on the server after the request stops the run with a readable reason.
	const third = await planUpload(target, { ...files, 'index.php': 'HI\n' }, 'Startseite');
	execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', 'echo dazwischen >> /home/deploy/site/index.php']);
	await plans().getByTestId('deploy-plans-reload').click();
	await planCard(third).getByTestId('deploy-plan-approve').click();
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
	await planCard(backID).getByTestId('deploy-plan-approve').click();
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
	await expect(dialog().getByTestId('deploy-test-result')).toHaveText(/^Beim Schreiben: Kein Schreibrecht\..*Betroffener Ordner: Basispfad$/, { timeout: 60_000 });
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
	await planCard(id).getByTestId('deploy-plan-approve').click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('fehlgeschlagen', { timeout: 60_000 });
	await expect(planCard(id).getByTestId('deploy-plan-result')).toHaveText(/^Beim Schreiben: Kein Schreibrecht\..*Betroffener Ordner: css$/);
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
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'index.php' })).toContainText('ersetzt alten Stand');
	await expect(card.getByTestId('deploy-plan-file').filter({ hasText: 'about.php' })).toContainText('überschreibt Server-Änderung');
	await expect(card.getByTestId('deploy-plan-blocker')).toHaveCount(1);
	await expect(card.getByTestId('deploy-plan-blocker')).toHaveText(/^about\.php: auf dem Server neuer als der Stand im Repo \(01\.01\.2099, \d{2}:00\)$/);
	await expect(card.getByTestId('deploy-plan-locked')).toContainText('nach dem Stand im Repo geändert');
	await expect(card.getByText('Ist mein alter Stand, überschreiben')).toBeVisible();
	await expect(card.getByTestId('deploy-plan-approve')).toBeDisabled();
	if (SHOTS) await shotPlans('erstupload', 'Erstupload', id);

	await openPlans('Erstupload');
	await planCard(id).getByTestId('deploy-plan-override').check();
	await planCard(id).getByTestId('deploy-plan-approve').click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('cat /home/deploy/erst/index.php /home/deploy/erst/about.php')).toBe('hi\nneu\n');
});

test('real SFTP server and GitHub: upload with one button, then sync like PhpStorm: diff, fetch, delete and take back (card EABB035C)', async () => {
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

	// The one-button way: compare, plan the differences, the person approves.
	await openTargets('Hochladen');
	await rows().first().getByRole('button', { name: 'Auf Test hochladen' }).click();
	await expect(plans()).toBeVisible({ timeout: 90_000 });
	const first = plans().getByTestId('deploy-plan').first();
	await expect(first.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
	await expect(first.getByTestId('deploy-plan-source')).toContainText('Aus GitHub: alice/site');
	await expect(first.getByTestId('deploy-plan-locked')).toHaveCount(0);
	await expect(first.getByTestId('deploy-plan-file').filter({ hasText: 'index.php' })).toContainText('ersetzt alten Stand');
	await expect(first.getByTestId('deploy-plan-file').filter({ hasText: 'terminanfrage.css' })).toHaveCount(0);
	await expect(first.getByTestId('deploy-plan-counts')).toContainText('0 löschen');
	await expect(first.getByTestId('deploy-plan-approve')).toHaveText('Jetzt hochladen');
	await first.getByTestId('deploy-plan-approve').click();
	await expect(first.getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('cat /home/deploy/sync/index.php /home/deploy/sync/about.php')).toBe('hi\nneu\n');
	expect(sh('ls /home/deploy/sync/css')).toBe('alt.css\napp.css\nbewerbung-dialog.css\nterminanfrage.css\n');

	// Now somebody changes about.php on the server (Windows line endings).
	sh("printf 'neu\\r\\nvom Server\\r\\n' > /home/deploy/sync/about.php");
	const sync = dialog().getByTestId('deploy-sync-view');
	const file = (path: string) => sync.locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
	const compare = async () => {
		await openTargets('Hochladen');
		await rows().first().getByTestId('deploy-sync').click();
		await expect(sync.getByTestId('deploy-sync-start')).toBeEnabled({ timeout: 30_000 });
		await sync.getByTestId('deploy-sync-start').click();
		await expect(sync.getByTestId('deploy-sync-summary')).toBeVisible({ timeout: 60_000 });
	};
	await compare();
	await expect(file('about.php')).toHaveAttribute('data-status', 'changed');
	await expect(file('about.php')).toHaveAttribute('data-action', 'upload');
	await expect(file('index.php')).toHaveCount(0);
	for (const path of ['css/terminanfrage.css', 'css/bewerbung-dialog.css', 'css/alt.css', 'designer.php']) {
		await expect(file(path)).toHaveAttribute('data-status', 'serverOnly');
		await expect(file(path)).toHaveAttribute('data-action', 'skip');
	}
	await expect(file('secrets.yml').getByTestId('deploy-sync-held')).toHaveText('gesperrt');
	await expect(file('secrets.yml').getByTestId('deploy-sync-action')).toHaveCount(0);

	// The diff of one file: repo left, server right, line endings named, jump to the difference.
	await file('about.php').getByTestId('deploy-sync-open').click();
	const diff = sync.getByTestId('deploy-diff');
	await expect(diff.getByTestId('deploy-diff-count')).toHaveText('Unterschiede: 1', { timeout: 60_000 });
	await expect(diff.getByTestId('deploy-diff-eol')).toHaveText('Zeilenenden: Repo LF, Server CRLF');
	await expect(diff.locator('[data-testid="deploy-diff-row"][data-kind="added"]')).toContainText('vom Server');
	await diff.getByTestId('deploy-diff-next').click();

	// about.php comes from the server (pull request), alt.css is deleted by a click; the other server files stay.
	await file('about.php').getByTestId('deploy-sync-action').click();
	await expect(file('about.php')).toHaveAttribute('data-action', 'fetch');
	await file('css/alt.css').getByTestId('deploy-sync-action').click();
	await expect(file('css/alt.css')).toHaveAttribute('data-action', 'delete');
	await expect(sync.getByTestId('deploy-sync-selection')).toHaveText('0 hochladen · 1 löschen · 1 holen');
	await expect(sync.getByTestId('deploy-sync-delete-warn')).toContainText('css/alt.css');
	if (SHOTS) await shotSync('Hochladen');
	await compare();
	await file('about.php').getByTestId('deploy-sync-action').click();
	await file('css/alt.css').getByTestId('deploy-sync-action').click();
	await sync.getByTestId('deploy-sync-run').click();
	await expect(sync.getByTestId('deploy-sync-pr')).toContainText('Pull Request #', { timeout: 90_000 });
	await expect(sync.getByTestId('deploy-sync-run')).toBeEnabled();
	await expect(sync.getByTestId('deploy-sync-run-error')).toHaveText('');
	// Nothing changed on the server yet.
	expect(sh('test -e /home/deploy/sync/css/alt.css && echo DA')).toBe('DA\n');

	await openPlans('Hochladen');
	const removal = plans().getByTestId('deploy-plan').filter({ hasText: 'wartet auf Freigabe' });
	await expect(removal.getByTestId('deploy-plan-counts')).toHaveText('0 hochladen, 1 löschen, 0 unverändert');
	await expect(removal.getByTestId('deploy-plan-file')).toHaveCount(1);
	await expect(removal.getByTestId('deploy-plan-approve')).toHaveText('Jetzt löschen');
	const removalID = (await removal.getAttribute('data-plan-id'))!;
	if (SHOTS) await shotPlans('loeschen', 'Hochladen', removalID);
	await openPlans('Hochladen');
	await planCard(removalID).getByTestId('deploy-plan-approve').click();
	await expect(planCard(removalID).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('ls /home/deploy/sync/css')).toBe('app.css\nbewerbung-dialog.css\nterminanfrage.css\n');
	expect(sh('cat /home/deploy/sync/about.php')).toBe('neu\r\nvom Server\r\n');

	// The way back restores the deleted file.
	await planCard(removalID).getByTestId('deploy-plan-rollback').click();
	await expect(plans().getByTestId('deploy-plans-status')).toHaveText('Rückweg geplant. Prüfe ihn und gib ihn frei.', { timeout: 60_000 });
	await plans().locator('[data-testid="deploy-plan"][data-kind="rollback"]').getByTestId('deploy-plan-approve').click();
	await expect.poll(() => sh('cat /home/deploy/sync/css/alt.css 2>/dev/null || echo FEHLT'), { timeout: 60_000 }).toBe('.weg{}\n');
});

/** Light and dark, desktop and phone, of the sync view with chosen actions and an open diff; no horizontal overflow. */
async function shotSync(project: string) {
	mkdirSync(SHOTS!, { recursive: true });
	const sync = dialog().getByTestId('deploy-sync-view');
	const file = (path: string) => sync.locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
	for (const mode of ['light', 'dark'] as const) {
		const suffix = mode === 'light' ? 'hell' : 'dunkel';
		await theme(mode);
		await page.setViewportSize({ width: 1280, height: 900 });
		await openTargets(project);
		await rows().first().getByTestId('deploy-sync').click();
		await expect(sync.getByTestId('deploy-sync-start')).toBeEnabled({ timeout: 30_000 });
		await sync.getByTestId('deploy-sync-start').click();
		await expect(sync.getByTestId('deploy-sync-summary')).toBeVisible({ timeout: 60_000 });
		await file('about.php').getByTestId('deploy-sync-action').click();
		await file('css/alt.css').getByTestId('deploy-sync-action').click();
		await file('about.php').getByTestId('deploy-sync-open').click();
		await expect(sync.getByTestId('deploy-diff-count')).toBeVisible({ timeout: 60_000 });
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844], ['-schmal', 320, 700]] as const) {
			await page.setViewportSize({ width, height });
			await noOverflow(`sync actions ${width}`);
			await sync.getByTestId('deploy-sync-summary').evaluate((e) => e.scrollIntoView({ block: 'start' }));
			if (width > 320) await page.screenshot({ path: `${SHOTS}/sync-aktionen${size}-${suffix}.png` });
			await sync.getByTestId('deploy-diff').evaluate((e) => e.scrollIntoView({ block: 'end' }));
			if (width > 320) await page.screenshot({ path: `${SHOTS}/sync-diff${size}-${suffix}.png` });
		}
	}
	await theme('light');
	await page.setViewportSize({ width: 1280, height: 860 });
}

/** Light and dark, desktop and phone, scrolled to one plan; no horizontal overflow. */
async function shotPlans(name: string, project: string, planID: string) {
	mkdirSync(SHOTS!, { recursive: true });
	for (const mode of ['light', 'dark'] as const) {
		const suffix = mode === 'light' ? 'hell' : 'dunkel';
		await theme(mode);
		// The dialog is opened on the desktop layout (the phone layout has no project list), then resized.
		await page.setViewportSize({ width: 1280, height: 900 });
		await openPlans(project);
		for (const [size, width, height] of [['', 1280, 900], ['-mobil', 390, 844], ['-schmal', 320, 700]] as const) {
			await page.setViewportSize({ width, height });
			await expect(planCard(planID)).toBeVisible();
			await planCard(planID).evaluate((e) => e.scrollIntoView({ block: 'start' }));
			if (width > 320) await page.screenshot({ path: `${SHOTS}/uploads-${name}${size}-${suffix}.png` });
			await noOverflow(`${name} ${width}px`);
			const card = await planCard(planID).evaluate((e) => e.scrollWidth - e.clientWidth);
			expect(card, `${name} ${width}px: plan card overflows`).toBeLessThanOrEqual(0);
		}
		await page.setViewportSize({ width: 1280, height: 860 });
	}
	await theme('light');
}

test.afterAll(() => {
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
	await target('Live', 'ftps');
	await target('Live unverschluesselt', 'ftp');

	await openTargets('Produktion');
	const live = rows().filter({ has: page.getByTestId('deploy-name').getByText('Live', { exact: true }) });
	const plain = rows().filter({ hasText: 'Live unverschluesselt' });
	await expect(plain.getByTestId('deploy-upload')).toHaveCount(0);
	await expect(plain.getByTestId('deploy-prod-plain')).toContainText('unverschlüsselt');
	await expect(live.getByTestId('deploy-upload')).toHaveText('Auf Prod hochladen');
	if (SHOTS) await shotBoth('prod-ziele', live);
	await live.getByTestId('deploy-upload').click();
	await expect(plans()).toBeVisible({ timeout: 90_000 });
	const first = plans().getByTestId('deploy-plan').first();
	const id = (await first.getAttribute('data-plan-id'))!;
	await expect(first.getByTestId('deploy-plan-state')).toHaveText('wartet auf Freigabe');
	await expect(first.getByTestId('deploy-plan-confirm')).toHaveCount(0);
	// First click only asks; nothing is written.
	await planCard(id).getByTestId('deploy-plan-approve').click();
	const confirm = planCard(id).getByTestId('deploy-plan-confirm');
	await expect(confirm).toContainText('Produktion');
	await expect(confirm).toContainText('Live');
	expect(sh('ls -A /home/deploy/prod-pwa')).toBe('');
	if (SHOTS) await shotBoth('prod-bestaetigen', confirm);
	await confirm.getByTestId('deploy-plan-confirm-no').click();
	await expect(confirm).toHaveCount(0);
	expect(sh('ls -A /home/deploy/prod-pwa')).toBe('');
	await planCard(id).getByTestId('deploy-plan-approve').click();
	await confirm.getByTestId('deploy-plan-confirm-yes').click();
	await expect(planCard(id).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('cat /home/deploy/prod-pwa/index.php /home/deploy/prod-pwa/about.php')).toBe('hi\nneu\n');

	// The way back asks the same way.
	await planCard(id).getByTestId('deploy-plan-rollback').click();
	await expect(plans().getByTestId('deploy-plans-status')).toHaveText('Rückweg geplant. Prüfe ihn und gib ihn frei.', { timeout: 60_000 });
	const back = plans().locator('[data-testid="deploy-plan"][data-kind="rollback"]');
	const backID = (await back.getAttribute('data-plan-id'))!;
	await planCard(backID).getByTestId('deploy-plan-approve').click();
	expect(sh('cat /home/deploy/prod-pwa/index.php')).toBe('hi\n');
	await expect(planCard(backID).getByTestId('deploy-plan-confirm-yes')).toHaveText('Ja, auf Prod zurücknehmen');
	await planCard(backID).getByTestId('deploy-plan-confirm-yes').click();
	await expect(planCard(backID).getByTestId('deploy-plan-state')).toHaveText('ausgeführt', { timeout: 60_000 });
	expect(sh('find /home/deploy/prod-pwa -type f')).toBe('');
});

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
