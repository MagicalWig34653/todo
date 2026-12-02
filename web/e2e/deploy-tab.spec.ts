import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { installMocks, sentBodies, setMocks, type MockRule } from './support/fetchMock';
import { signedInPage } from './support/session';

// Browser coverage for the project Deploy tab. The authenticated project and its settings are real. GitHub and SFTP
// responses are doubled here for three-browser coverage; deploy-variant-a.spec.ts uses a disposable SFTP and PHP server.
test.describe.configure({ mode: 'serial' });
let page: Page;
let project = { id: '', name: 'Reiter Projekt' };
let targetID = '';
const json = { headers: { 'Content-Type': 'application/json' } };
const commit = '0123456789abcdef0123456789abcdef01234567';
const about = { repoText: '<?php\necho "neu";\necho "Kontakt";\n', serverText: '<?php\necho "alt";\necho "Kontakt";\n' };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Reiter Tester');
	await installMocks(page);
	const made = await page.request.post('/v1/projects', { ...json, data: { name: project.name } });
	expect(made.ok()).toBeTruthy();
	project = { ...project, ...((await made.json()) as { id: string }) };
});
test.afterAll(async () => {
	await page?.context().close();
});

const tabs = () => page.getByTestId('project-tabs');
const deployTab = () => page.getByTestId('project-tab-deploy');
const view = () => page.getByTestId('deploy-tab');

/** Answers of GitHub, compare and diff, inside the page (`page.route` does not reliably see the PWA's requests in WebKit). */
const displayFiles = [
	{ path: 'index.php', serverPath: 'index.php', status: 'same', repoSize: 3, serverSize: 3 },
	{ path: 'about.php', serverPath: 'about.php', status: 'changed', uploadState: 'conflict', repoSize: 33, serverSize: 33 },
	{ path: 'kontakt.php', serverPath: 'kontakt.php', status: 'new', repoSize: 14 },
	{ path: 'designer.html', serverPath: 'designer.html', status: 'serverOnly', serverSize: 20 }
];

function compared(files: unknown[] = displayFiles) {
	return { ok: true, source: { repository: 'acme/example-site', ref: 'main', commit, defaultBranch: 'main',
		onDefaultBranch: true, committedAt: '2026-11-29T10:30:00Z' }, files };
}

async function mockServer(extra: MockRule[] = []) {
	const base = `/v1/deploy-targets/${targetID}`;
	await setMocks(page, [
		...extra,
		{ url: `${base}/github`, json: { ok: true, repositories: ['acme/example-site'], repository: 'acme/example-site', defaultBranch: 'main', branches: ['main'], more: false } },
		{ url: `${base}/compare`, json: compared() },
		{ url: `${base}/diff`, json: { ok: true, path: 'about.php', serverPath: 'about.php', ...about, repoEol: 'lf', serverEol: 'lf', binary: false } }
	]);
}

async function noOverflow(label: string) {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

async function scheme(mode: 'light' | 'dark') {
	// The saved preference wins over the system setting, so it is changed first.
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	// No fade-in running while the picture is taken (a picture in the middle of it looks washed out).
	await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
	await page.reload();
	await expect(view()).toBeVisible();
	if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
}

async function setMode(mode: 'classic' | 'management') {
	await page.getByTestId('display-menu').click();
	await page.getByTestId(`mode-${mode}`).click();
	await page.keyboard.press('Escape');
	// Saved on the server before the next page load reads it.
	await expect
		.poll(async () => ((await (await page.request.get('/v1/me/project-prefs')).json()) as { items: { projectID: string; mode: string }[] }).items.find((p) => p.projectID === project.id)?.mode)
		.toBe(mode);
}

test('a project without a target offers setup from Deploy', async () => {
	await page.goto(`/project/${project.id}`);
	await expect(deployTab()).toBeVisible();
	await deployTab().click();
	await expect(view().getByRole('heading', { name: /Wohin soll.*hochgeladen werden/ })).toBeVisible();
	await view().getByRole('button', { name: 'Ziel einrichten' }).click();
	await expect(page.getByTestId('deploy-targets-dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await setMode('management');
});

test('a new file is included in the transfer selection on the Deploy tab', async () => {
	const fixture = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Neue Datei' } })).json();
	const made = await page.request.post(`/v1/projects/${fixture.id}/deploy-targets`, {
		...json,
		data: { name: 'Test', stage: 'test', protocol: 'ftps', host: '203.0.113.10', username: 'deploy',
			password: 'test-fixture' }
	});
	expect(made.status()).toBe(201);
	targetID = (await made.json()).id;
	await mockServer();
	await page.goto(`/project/${fixture.id}/deploy`);
	const newFile = view().getByTestId('deploy-sync-file').filter({ hasText: 'kontakt.php' });
	await expect(newFile).toHaveAttribute('data-status', 'new');
	await expect(newFile.getByRole('combobox')).toHaveValue('upload');
	await expect(view().getByTestId('deploy-transfer')).toBeEnabled();
	await expect(view()).toContainText('Ob die Seite funktioniert, wird dann nicht geprüft.');
});

test('with a target Deploy is the third tab and compares without a separate dialog', async () => {
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Beispiel Test', stage: 'test', protocol: 'sftp', host: '203.0.113.10', basePath: 'site',
			username: 'deploy', password: 'tab-Geheim-9931', healthURL: 'https://test.example.org/' }
	});
	expect(made.status(), await made.text()).toBe(201);
	targetID = (await made.json()).id;
	await mockServer();

	await page.goto(`/project/${project.id}`);
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Deploy']);
	await deployTab().click();
	await expect(deployTab()).toHaveAttribute('aria-selected', 'true');
	await expect(page).toHaveURL(new RegExp(`/project/${project.id}/deploy$`));
	await expect(view().getByTestId('deploy-tab-target')).toContainText('Beispiel Test');
	await expect(view().getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub acme/example-site, main');
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await expect(row('about.php')).toContainText('Konflikt');
	await expect(row('about.php').getByRole('combobox')).toHaveValue('skip');
	await expect(row('designer.html').getByRole('combobox')).toHaveValue('skip');
	await expect(view().getByTestId('deploy-transfer')).toHaveText('1 Änderung auf Beispiel Test übertragen');
	await expect(page.getByTestId('deploy-targets-dialog')).toHaveCount(0);
	await row('about.php').getByTestId('deploy-sync-open').click();
	await expect(view().getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
	await expect(view().getByTestId('deploy-diff')).toContainText('neu');
	await expect(view().getByTestId('deploy-diff')).toContainText('alt');
	await view().getByTestId('deploy-filter-same').click();
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(1);
	await expect(row('index.php')).toHaveAttribute('data-status', 'same');

	await setMode('classic');
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Deploy']);
	await page.reload();
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await page.getByTestId('project-tab-tasks').click();
	await expect(view()).toHaveCount(0);
});

function row(path: string) {
	return view().locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
}

const branchPr = {
	ok: true,
	branch: 'server/kubus-test-2026-12-02',
	pullRequest: { number: 12, url: 'https://github.com/acme/example-site/pull/12' },
	files: [{ path: 'about.php', serverPath: 'about.php', status: 'changed' }]
};
const pullRequestRule = (json: unknown): MockRule => ({ url: `/v1/deploy-targets/${targetID}/pull-request`, method: 'POST', record: true, json });

async function reviewCards() {
	const response = await page.request.get(`/v1/tasks?projectID=${project.id}`);
	expect(response.ok()).toBeTruthy();
	const body = (await response.json()) as { items: { id: string; title: string; description?: string }[] };
	return (Array.isArray(body) ? body : body.items).filter((task) => task.title === 'Server-Änderungen prüfen: Beispiel Test');
}

test('Holen uses the main action and creates the review card by default', async () => {
	await mockServer([pullRequestRule(branchPr)]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByRole('combobox').selectOption('skip');
	await row('about.php').getByRole('combobox').selectOption('fetch');
	const transfer = view().getByTestId('deploy-transfer');
	await expect(transfer).toHaveText('1 Änderung holen');
	await transfer.click();
	const result = view().getByTestId('deploy-branch-result');
	await expect(result).toContainText('Pull Request #12');
	await expect(result.getByRole('link', { name: 'Prüfkarte ansehen' })).toBeVisible();
	await expect(transfer).toBeDisabled();
	expect(await sentBodies(page, '/pull-request')).toEqual([{ repository: 'acme/example-site', paths: ['about.php'] }]);
	const cards = await reviewCards();
	expect(cards).toHaveLength(1);
	expect(cards[0].description).toContain('https://github.com/acme/example-site/pull/12');
	expect(cards[0].description).not.toContain('tab-Geheim-9931');
	expect(cards[0].description).not.toContain('203.0.113.10');
});

test('the target can disable review cards, and a refused pull stays recoverable', async () => {
	const updated = await page.request.patch(`/v1/deploy-targets/${targetID}`, { ...json, data: { reviewCardOnFetch: false } });
	expect(updated.ok(), await updated.text()).toBe(true);
	await mockServer([pullRequestRule({ ok: false, code: 'deploy_github_not_configured' })]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByRole('combobox').selectOption('skip');
	await row('about.php').getByRole('combobox').selectOption('fetch');
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-transfer-error')).toBeVisible();
	await mockServer([pullRequestRule(branchPr)]);
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	await expect(view().getByRole('link', { name: 'Prüfkarte ansehen' })).toHaveCount(0);
	expect(await reviewCards()).toHaveLength(1);
});

test('production uses the dedicated approval view and never submits from the main button', async () => {
	const previous = targetID;
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Prod', stage: 'prod', protocol: 'ftps', host: '203.0.113.11',
			username: 'deploy', password: 'prod-fixture', healthURL: 'https://prod.example.org/' }
	});
	expect(made.status()).toBe(201);
	targetID = (await made.json()).id;
	const id = '896443cb-4d70-4c64-b527-ac2dcb554902';
	const plan = {
		id, targetID, targetName: 'Prod', stage: 'prod', kind: 'upload',
		files: [{ action: 'upload', path: 'kontakt.php', serverPath: 'kontakt.php', reason: 'new' }],
		written: [], summary: { upload: 1, delete: 0 }, blockers: [], blocked: false
	};
	try {
		await mockServer([
			{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan } },
			{ url: `/v1/deploy-plans/${id}/request`, method: 'POST', json: { ...plan, state: 'requested' } },
			{ url: `/v1/deploy-plans/${id}/approve`, method: 'POST', record: true,
				json: { ...plan, state: 'succeeded', written: ['kontakt.php'], healthStatus: 200 } }
		]);
		await page.goto(`/project/${project.id}/deploy`);
		await view().getByRole('button', { name: 'Prod', exact: true }).click();
		const transfer = view().getByTestId('deploy-transfer');
		await expect(transfer).toHaveText('1 Änderung zur Freigabe');
		await transfer.click();
		const approval = view().getByTestId('deploy-approval');
		await expect(approval.getByRole('heading')).toHaveText('1 Änderung auf Prod übertragen?');
		await expect(approval.getByRole('heading')).toBeFocused();
		expect(await sentBodies(page, '/approve')).toEqual([]);
		await approval.getByRole('button', { name: 'Freigeben: 1 Änderung auf Prod' }).click();
		await expect(view().getByTestId('deploy-result')).toContainText('Die geprüften Seiten sind erreichbar.');
		expect(await sentBodies(page, '/approve')).toEqual([{ overrideDrift: false, confirmProd: true }]);
	} finally {
		await page.request.delete(`/v1/deploy-targets/${targetID}`, { ...json, data: {} });
		targetID = previous;
	}
});

for (const width of [320, 390, 1280]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`${width} px, ${mode}: comparison, text actions and diff fit`, async () => {
			await mockServer();
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/project/${project.id}/deploy`);
			await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
			await scheme(mode);
			await row('about.php').getByTestId('deploy-sync-open').click();
			await expect(view().getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
			await noOverflow(`${width} px ${mode}`);
			await expect(row('about.php').getByRole('combobox')).toHaveValue('skip');
			await expect(row('kontakt.php').getByRole('combobox')).toHaveValue('upload');
			await expect(view().getByTestId('deploy-transfer')).toBeEnabled();
		});
	}
}


test('comparison cancels with a pending server request and can restart', async () => {
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, delayMs: 30000, json: compared() }]);
	await page.goto(`/project/${project.id}/deploy`);
	const loading = view().getByTestId('deploy-compare-loading');
	await expect(loading).toContainText('Schritt 2 von 2');
	await loading.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(loading).toHaveCount(0);
	await expect(view()).toContainText('Vergleich abgebrochen.');
	await mockServer();
	await view().getByRole('button', { name: 'Neu vergleichen' }).click();
	await expect(row('kontakt.php')).toBeVisible();
	await expect(view()).toContainText('gerade verglichen');
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, delayMs: 30000, json: compared() }]);
	await view().getByRole('button', { name: 'Neu vergleichen' }).click();
	await loading.getByRole('button', { name: 'Abbrechen' }).click();
	await expect(row('kontakt.php')).toBeVisible();
	await expect(view().getByTestId('deploy-transfer')).toBeDisabled();
});

test('the conflict chip reaches 4.5:1 in light mode', async () => {
	await mockServer();
	await page.goto(`/project/${project.id}/deploy`);
	await scheme('light');
	const ratio = await row('about.php').getByText('Konflikt', { exact: true }).evaluate((chip) => {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const ctx = canvas.getContext('2d')!;
		function fill(color: string) { ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); }
		function luminance() {
			const srgb = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map((v) => {
				const x = v / 255;
				return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
		}
		fill(getComputedStyle(chip.closest('[role=table]')!).backgroundColor);
		fill(getComputedStyle(chip).backgroundColor);
		const background = luminance();
		fill(getComputedStyle(chip).color);
		const foreground = luminance();
		return (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
	});
	expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test('the CSS view groups changed declarations by nested rule', async () => {
	const base = `/v1/deploy-targets/${targetID}`;
	await mockServer([
		{ url: `${base}/compare`, json: compared([{ path: 'layout.css', serverPath: 'layout.css',
			status: 'changed', repoSize: 64, serverSize: 62 }]) },
		{ url: `${base}/diff`, json: { ok: true, path: 'layout.css', serverPath: 'layout.css',
			repoText: '@media (min-width: 20px) { main { color: green; } }',
			serverText: '@media (min-width: 20px) { main { color: red; } }' } }
	]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('layout.css').getByTestId('deploy-sync-open').click();
	const diff = view().getByTestId('deploy-diff');
	await diff.getByRole('button', { name: 'CSS-Regeln' }).click();
	await expect(diff).toContainText('@media (min-width: 20px) › main { color: green; }');
	await expect(diff).toContainText('@media (min-width: 20px) › main { color: red; }');
});

test('capture the Deploy states at phone and desktop sizes in both themes', async ({ browser }) => {
	const directory = process.env.E2E_REVIEW_SHOTS;
	test.skip(!directory, 'evidence run only');
	test.skip(page.context().browser()?.browserType().name() !== 'chromium', 'one browser for the visual evidence');
	test.setTimeout(360000);
	mkdirSync(directory!, { recursive: true });
	const empty = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Neues Beispielprojekt' } })).json();
	const invitation = await page.request.post('/v1/invitations', { data: {} });
	expect(invitation.ok(), await invitation.text()).toBe(true);
	const reader = await signedInPage(browser, 'Mitglied mit Leserecht', (await invitation.json()).token);
	const readerID = (await (await reader.request.get('/v1/me')).json()).id;
	const grant = await page.request.put(`/v1/projects/${project.id}/grants`, {
		data: { principalType: 'person', principalID: readerID, role: 'read' }
	});
	expect(grant.ok(), await grant.text()).toBe(true);
	const targetList = (await (await page.request.get(`/v1/projects/${project.id}/deploy-targets`)).json()).items;
	const original = targetList.find((target: { id: string }) => target.id === targetID);
	expect(original).toBeDefined();
	const base = `/v1/deploy-targets/${targetID}`;
	const projectTargets = `/v1/projects/${project.id}/deploy-targets`;
	const route = `/project/${project.id}/deploy`;
	const planID = '896443cb-4d70-4c64-b527-ac2dcb554903';
	const requestURL = `/v1/deploy-plans/${planID}/request`;
	const held = { path: 'config.php', serverPath: 'config.php', status: 'changed', held: 'secret_name', repoSize: 1200, serverSize: 1100 };
	for (const width of [390, 1280]) {
		for (const mode of ['light', 'dark'] as const) {
			const viewport = { width, height: width < 600 ? 1280 : 900 };
			await page.setViewportSize(viewport);
			await page.goto(route);
			await scheme(mode);
			async function shot(state: string) {
				await noOverflow(state);
				await page.screenshot({ path: join(directory!, `${state}-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });
			}
			await page.goto(`/project/${empty.id}/deploy`);
			await expect(view().getByRole('heading', { name: /Wohin soll/ })).toBeVisible();
			await shot('erststart');

			await mockServer([{ url: projectTargets, json: { items: [{ ...original, healthURL: null, healthURLs: [] }] } }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-transfer')).toBeEnabled();
			await shot('ohne-pruefadresse');

			await mockServer([{ url: `${base}/compare`, delayMs: 30000, json: compared() }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-compare-loading')).toContainText('Schritt 2 von 2');
			await shot('laden');

			await mockServer([{ url: `${base}/compare`, json: { ok: false, code: 'deploy_unreachable' } }]);
			await page.goto(route);
			await expect(view().getByRole('button', { name: 'Ziel prüfen' })).toBeVisible();
			await shot('server-nicht-erreichbar');

			await mockServer([{ url: `${base}/compare`, json: compared([...displayFiles, held]) }]);
			await page.goto(route);
			await expect(row('config.php')).toContainText('Gesperrt');
			await expect(row('about.php')).toContainText('Konflikt');
			await shot('konflikt-und-gesperrt');

			const deleted = { id: planID, targetID, targetName: original.name, stage: 'test', kind: 'upload',
				files: [{ path: 'designer.html', serverPath: 'designer.html', action: 'delete' }],
				summary: { upload: 0, delete: 1 }, blockers: [], blocked: false, written: [] };
			await mockServer([
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: deleted } },
				{ url: requestURL, method: 'POST', json: { ...deleted, state: 'requested' } }
			]);
			await page.goto(route);
			await row('kontakt.php').getByRole('combobox').selectOption('skip');
			await row('designer.html').getByRole('combobox').selectOption('delete');
			await shot('nur-server-loeschen');
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-approval')).toContainText('werden auf dem Server gelöscht');
			await shot('loeschen-bestaetigen');

			const production = { ...deleted, targetName: 'Prod', stage: 'prod',
				files: [{ path: 'kontakt.php', serverPath: 'kontakt.php', action: 'upload' }], summary: { upload: 1, delete: 0 } };
			await mockServer([
				{ url: projectTargets, json: { items: [{ ...original, name: 'Prod', stage: 'prod' }] } },
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: production } },
				{ url: requestURL, method: 'POST', json: { ...production, state: 'requested' } }
			]);
			await page.goto(route);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByRole('button', { name: 'Freigeben: 1 Änderung auf Prod' })).toBeVisible();
			await shot('prod-freigabe');

			await mockServer([pullRequestRule(branchPr)]);
			await page.goto(route);
			await row('kontakt.php').getByRole('combobox').selectOption('skip');
			await row('about.php').getByRole('combobox').selectOption('fetch');
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
			await shot('holen-pull-request');

			await mockServer([{ url: `${base}/compare`, json: compared([
				{ ...displayFiles[1], uploadState: 'changed', requiredUploads: ['kontakt.php'] }, displayFiles[2]
			]) }]);
			await page.goto(route);
			await row('kontakt.php').getByRole('combobox').selectOption('skip');
			await expect(view().getByRole('alert')).toContainText('Die benötigte Datei „kontakt.php“ fehlt');
			await expect(view().getByTestId('deploy-transfer')).toBeDisabled();
			await shot('fehlende-abhaengigkeit');

			await reader.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
			await reader.setViewportSize(viewport);
			await reader.goto(route);
			await expect(reader.getByTestId('deploy-tab')).toContainText('Zum Vergleichen brauchst du das Recht „Bearbeiten“.');
			await expect(reader.locator('html')).toHaveCSS('color-scheme', mode);
			await reader.screenshot({ path: join(directory!, `ohne-bearbeitungsrecht-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });

			const long = Array.from({ length: 84 }, (_, i) => {
				const path = `unterordner/archiv/versionsvergleich/langer-dateiname-mit-mehreren-unterschiedlichen-abschnitten-${i}.php`;
				return { path, serverPath: path, status: 'new', repoSize: 1200 };
			});
			await mockServer([{ url: `${base}/compare`, json: compared(long) }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-filter-new')).toContainText('84');
			await expect(view().getByRole('button', { name: 'Weitere Dateien anzeigen' })).toBeVisible();
			await shot('viele-lange-pfade');
		}
	}
	await reader.context().close();
});
