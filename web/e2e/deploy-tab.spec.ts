import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { installMocks, sentBodies, setMocks, type MockRule } from './support/fetchMock';
import { textContrast } from './support/contrast';
import { signedInPage } from './support/session';
import { connect, mcp, type Connection } from './support/oauth';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu, openDisplay, openView } from './support/project';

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

/** The views in the project menu (without board and list, which stand in the head). */
const menuViews = () => page.locator('[data-testid^="project-tab-"]');
const segments = () => page.getByTestId('view-switch').getByRole('button');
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

const github = { ok: true, repositories: ['acme/example-site'], repository: 'acme/example-site', defaultBranch: 'main', branches: ['main'], more: false };

async function mockServer(extra: MockRule[] = []) {
	const base = `/v1/deploy-targets/${targetID}`;
	await setMocks(page, [
		...extra,
		{ url: `${base}/github`, json: github },
		{ url: `${base}/compare`, json: compared() },
		{ url: `${base}/diff`, json: { ok: true, path: 'about.php', serverPath: 'about.php', ...about, repoEol: 'lf', serverEol: 'lf', binary: false } }
	]);
}

async function noOverflow(label: string) {
	// After a resize a sliding thumb is still on its way and sticks out for a moment: wait until the page has settled.
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), {
		message: `${label}: page overflows horizontally`
	}).toBeLessThanOrEqual(0);
}

async function scheme(mode: 'light' | 'dark') {
	// The saved preference wins over the system setting, so it is changed first.
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	// No fade-in running while the picture is taken (a picture in the middle of it looks washed out).
	await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
	// Firefox sometimes aborts a reload that meets a navigation of the app itself (NS_BINDING_ABORTED); then reload again.
	await expect(async () => { await page.reload(); }).toPass({ timeout: 15_000 });
	await expect(view()).toBeVisible();
	if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
}

async function setMode(mode: 'classic' | 'management') {
	await openDisplay(page);
	await page.getByTestId(`mode-${mode}`).click();
	await page.keyboard.press('Escape');
	// Saved on the server before the next page load reads it.
	await expect
		.poll(async () => ((await (await page.request.get('/v1/me/project-prefs')).json()) as { items: { projectID: string; mode: string }[] }).items.find((p) => p.projectID === project.id)?.mode)
		.toBe(mode);
}

test('a project without a target offers setup from Deploy', async () => {
	await page.goto(`/project/${project.id}`);
	await openView(page, 'deploy');
	await expect(view().getByRole('heading', { name: /Mit welchem Server.*synchronisiert werden/ })).toBeVisible();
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
	await expect(newFile.getByTestId('deploy-action-upload')).toHaveAttribute('aria-pressed', 'true');
	await expect(view().getByTestId('deploy-transfer')).toBeEnabled();
	const grid = view().getByTestId('deploy-action-grid');
	await expect(grid).toHaveCSS('height', '52px');
	await expect.poll(() => grid.locator('span').count()).toBeGreaterThan(10);
	await expect(grid.locator('[data-action-dot]')).toHaveCount(3);
	await expect(view()).toContainText('Ob die Seite funktioniert, wird dann nicht geprüft.');
});

test('with a target Deploy is the last tab and compares without a separate dialog', async () => {
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Beispiel Test', stage: 'test', protocol: 'sftp', host: '203.0.113.10', basePath: 'site',
			username: 'deploy', password: 'tab-Geheim-9931', healthURL: 'https://test.example.org/' }
	});
	expect(made.status(), await made.text()).toBe(201);
	targetID = (await made.json()).id;
	await mockServer();

	await page.goto(`/project/${project.id}`);
	await expect(segments()).toHaveText(['Board', 'Liste', 'Überblick', 'Chat', 'Deploy']);
	await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
	await expect(menuViews()).toHaveText([/Graph/]);
	await page.keyboard.press('Escape');
	await openView(page, 'deploy');
	await expect(page).toHaveURL(new RegExp(`/project/${project.id}/deploy$`));
	await expect(view().getByTestId('deploy-tab-target')).toContainText('Beispiel Test');
	await expect(view().getByTestId('deploy-sync-source')).toHaveText('Lokal: GitHub acme/example-site, main');
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await expect(row('about.php')).toContainText('Konflikt');
	await expect(row('about.php').getByTestId('deploy-action-skip')).toHaveAttribute('aria-pressed', 'true');
	await expect(row('designer.html').getByTestId('deploy-action-skip')).toHaveAttribute('aria-pressed', 'true');
	await expect(view().getByTestId('deploy-transfer')).toHaveText('1 Datei auf Beispiel Test hochladen');
	await expect(page.getByTestId('deploy-targets-dialog')).toHaveCount(0);
	await row('about.php').getByTestId('deploy-sync-open').click();
	await expect(view().getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
	await expect(view().getByTestId('deploy-diff')).toContainText('neu');
	await expect(view().getByTestId('deploy-diff')).toContainText('alt');
	await view().getByTestId('deploy-filter-same').click();
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(1);
	await expect(row('index.php')).toHaveAttribute('data-status', 'same');

	await setMode('classic');
	await expect(segments()).toHaveText(['Board', 'Liste', 'Chat', 'Deploy']);
	await expect(await inProjectMenu(page, 'project-tab-graph')).toBeVisible();
	await expect(menuViews()).toHaveText([/Graph/]);
	await page.keyboard.press('Escape');
	await page.reload();
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await openView(page, 'list');
	await expect(view()).toHaveCount(0);
});

test('the Deploy tab counts the differing files on the dot screen, on a phone without sideways scrolling', async () => {
	await mockServer();
	await page.goto(`/project/${project.id}/deploy`);
	const screen = view().getByTestId('deploy-screen');
	const actionBar = view().getByTestId('deploy-action-bar');
	await expect(actionBar).toHaveCSS('box-shadow', 'none');
	await expect(screen).toContainText('3');
	await expect(screen).toContainText('Dateien unterschiedlich');
	for (const label of ['1 hochladen', '1 noch zu entscheiden', '1 überspringen']) {
		await expect(screen.getByText(label, { exact: true })).toBeVisible();
		await expect(view().getByTestId('deploy-action-bar').getByText(label, { exact: true })).toHaveCount(0);
	}
	const dot = (tone: string) => screen.locator(`[data-action-dot="${tone}"]`).first();
	await row('designer.html').getByTestId('deploy-action-delete').click();
	await expect(dot('delete')).toHaveCSS('background-color', 'rgb(255, 90, 102)');
	await expect(screen.getByText('1 auf dem Server löschen', { exact: true }).locator('span'))
		.toHaveCSS('background-color', 'rgb(255, 90, 102)');
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await expect(dot('get')).toHaveCSS('background-color', 'rgb(255, 200, 31)');
	await expect(dot('put')).toHaveCSS('background-color', 'rgb(51, 176, 108)');
	await row('about.php').getByTestId('deploy-action-skip').click();
	await expect(dot('conflict')).toHaveCSS('background-color', 'rgb(255, 106, 26)');
	await row('designer.html').getByTestId('deploy-action-fetch').click();
	await expect(screen.getByText('1 holen (nur auf dem Server)', { exact: true })).toBeVisible();
	await expect(screen.getByText('1 überspringen', { exact: true })).toHaveCount(0);
	await row('designer.html').getByTestId('deploy-action-skip').click();
	await expect(view().getByRole('group', { name: 'Dateien filtern' }).getByRole('button', { name: /Geändert/ })).toContainText('0');
	const size = page.viewportSize()!;
	await page.setViewportSize({ width: 390, height: 844 });
	await noOverflow('deploy tab 390');
	await expect(screen.getByTestId('deploy-action-grid')).toHaveCSS('height', '30px');
	await expect(actionBar).toHaveCSS('box-shadow', 'none');
	await expect(view().getByTestId('deploy-transfer')).toBeInViewport({ ratio: 1 });
	await expect(view().getByTestId('deploy-sync-file').first()).toBeInViewport();
	// Really visible: the fixed bottom bar must not lie over the first file name. Checked 44 px short of the phone height,
	// as reserve for wider fonts.
	await page.setViewportSize({ width: 390, height: 800 });
	await expect.poll(() => view().getByTestId('deploy-sync-open').first().evaluate((name) => {
		const box = name.getBoundingClientRect();
		const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
		return !!hit && name.contains(hit);
	}), 'first file name uncovered on a phone').toBe(true);
	// The description of a sign stays inside the screen, also at its edges (767067B2).
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 844 });
		for (const sign of await view().getByTestId('deploy-sync-file').getByRole('button', { name: /holen|Überspringen|Konflikt|hochladen|überschreiben|löschen/i }).all()) {
			await sign.hover();
			await noOverflow(`description of ${await sign.getAttribute('aria-label')} at ${width}`);
		}
	}
	await page.setViewportSize(size);
	// As approved: the state is a small word above the file name, only the conflict has a colour (767067B2).
	const looks: Record<string, string> = {};
	for (const [path, word] of [['kontakt.php', 'Neu'], ['about.php', 'Konflikt'], ['designer.html', 'Nur Server']]) {
		const state = row(path).getByText(word, { exact: true });
		looks[word] = await state.evaluate((e) => { const c = getComputedStyle(e); return `${c.display} ${c.backgroundColor} ${c.borderTopWidth} ${c.color}`; });
		expect(looks[word], word).toMatch(/^block rgba\(0, 0, 0, 0\) 0px /);
	}
	expect(looks['Neu']).toBe(looks['Nur Server']);
	expect(looks['Konflikt']).not.toBe(looks['Neu']);
	const word = (await row('kontakt.php').getByText('Neu', { exact: true }).boundingBox())!;
	const name = (await row('kontakt.php').getByTestId('deploy-sync-open').boundingBox())!;
	expect(word.y + word.height).toBeLessThanOrEqual(name.y + 1);
	// On a wide screen the description is one line, centred over its sign.
	const upload = row('kontakt.php').getByTestId('deploy-action-upload');
	await upload.hover();
	const tip = await upload.evaluate((e) => { const c = getComputedStyle(e, '::before'); return { space: c.whiteSpace, height: parseFloat(c.height), translate: c.translate }; });
	expect(tip.space).toBe('nowrap');
	expect(tip.height).toBeLessThan(40); // one line including its padding; two lines are 47 px
	expect(tip.translate).toBe('-50%');
});

function row(path: string) {
	return view().locator(`[data-testid="deploy-sync-file"][data-path="${path}"]`);
}

const branchPr = {
	ok: true,
	branch: 'server/beispiel-test-2026-12-04',
	pullRequest: { number: 12, url: 'https://github.com/acme/example-site/pull/12' },
	files: [{ path: 'about.php', serverPath: 'about.php', status: 'changed' }]
};
const pullRequestRule = (json: unknown): MockRule => ({ url: `/v1/deploy-targets/${targetID}/pull-request`, method: 'POST', record: true, json });

let agent: Connection;

async function reviewCards() {
	const response = await page.request.get(`/v1/tasks?projectID=${project.id}`);
	expect(response.ok()).toBeTruthy();
	const body = (await response.json()) as { items: { id: string; title: string; description?: string; assigneeConnectionID?: string; assigneeConnectionName?: string }[] };
	return (Array.isArray(body) ? body : body.items).filter((task) => task.title === 'Server-Änderungen prüfen: Beispiel Test');
}

test('Holen uses the main action and creates the review card by default', async ({ playwright, baseURL }) => {
	// A real agent connection of the project (OAuth like Claude Code); the review card goes to it (DoD 2).
	agent = await connect(page, 'Claude Code (Agent)', [project.id]);
	await mockServer([pullRequestRule(branchPr)]);
	await page.goto(`/project/${project.id}/deploy`);
	// R2, Befund 5: the list says that "← Holen" exists before anything is chosen.
	await expect(view().getByTestId('deploy-fetch-hint')).toContainText('mit ihrem Schieber nach links (Holen) als Pull Request');
	await expect(view().getByTestId('deploy-fetch-hint')).not.toContainText('Spalte');
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await expect(view().getByTestId('deploy-fetch-hint')).toHaveCount(0);
	const transfer = view().getByTestId('deploy-transfer');
	// Befund 5: a pure fetch names its effect (pull request, nothing on the server).
	await expect(transfer).toHaveText('1 Änderung holen (Pull Request)');
	await transfer.click();
	const result = view().getByTestId('deploy-branch-result');
	// Befund 11: the message names the fetched file.
	await expect(result).toContainText('Branch angelegt, Pull Request #12 mit about.php geöffnet.');
	// Befund 6: the list shows the file is in the pull request and offers no second fetch.
	await expect(row('about.php')).toContainText('Im Pull Request #12');
	await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveCount(0);
	await expect(view().getByTestId('deploy-action-bar')).not.toContainText('Konflikt');
	await expect(result.getByRole('link', { name: 'Prüfkarte ansehen' })).toBeVisible();
	await expect(transfer).toBeDisabled();
	expect(await sentBodies(page, '/pull-request')).toEqual([{ repository: 'acme/example-site', paths: ['about.php'] }]);
	const cards = await reviewCards();
	expect(cards).toHaveLength(1);
	expect(cards[0].description).toContain('https://github.com/acme/example-site/pull/12');
	// DoD 3: neither password, host, user nor path of the target in title or text of the card.
	for (const secret of ['tab-Geheim-9931', '203.0.113.10', 'deploy@']) expect(`${cards[0].title}\n${cards[0].description}`).not.toContain(secret);
	// DoD 2: handed to the agent connection of the project, said in the result, the card and its window.
	await expect(view().getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte geht an die Verbindung „Claude Code (Agent)“.');
	expect(cards[0].assigneeConnectionID?.toLowerCase()).toBe(agent.grantID.toLowerCase());
	expect(cards[0].assigneeConnectionName).toBe('Claude Code (Agent)');
	expect(cards[0].description).toContain('Zum Prüfen an die Verbindung „Claude Code (Agent)“.');
	// The agent finds it in "for me" with its own token (no session cookie).
	const mcpApi = await playwright.request.newContext({ baseURL });
	const forMe = await mcp(mcpApi, agent.token, 'list_for_me', { projectID: project.id });
	expect((forMe.tasks as { id: string }[]).map((t) => t.id.toLowerCase())).toEqual([cards[0].id.toLowerCase()]);
	await mcpApi.dispose();
	await result.getByRole('link', { name: 'Prüfkarte ansehen' }).click();
	await expect(page).toHaveURL(/[?&]card=task(:|%3A)/i);
	// Befund 1: "Zuständig" names the agent connection instead of "Niemand".
	const side = page.getByTestId('side-assignee');
	await expect(side).toContainText('Agent „Claude Code (Agent)“', { timeout: 15000 });
	await expect(side).not.toContainText('Niemand');
});

/** Befund 3: the switch "Prüfkarte" is set in the target settings of the PWA itself, not over the API. */
async function setReviewCardSwitch(on: boolean) {
	await page.goto(`/project/${project.id}/deploy`);
	await view().getByTestId('deploy-tab-manage').click();
	const dialog = page.getByTestId('deploy-targets-dialog');
	await dialog.locator(`[data-testid="deploy-target"][data-target-id="${targetID}"]`).getByTestId('deploy-edit').click();
	const box = dialog.getByTestId('deploy-form').getByRole('checkbox', { name: /Prüfkarte/ });
	await expect(box).toBeChecked({ checked: !on });
	await box.click();
	await expect(box).toBeChecked({ checked: on });
	await dialog.getByTestId('deploy-save').click();
	await expect(dialog.getByTestId('deploy-form')).toHaveCount(0);
	const saved = (await (await page.request.get(`/v1/projects/${project.id}/deploy-targets`)).json()).items.find((x: { id: string }) => x.id === targetID);
	expect(saved.reviewCardOnFetch ?? true).toBe(on);
	await page.keyboard.press('Escape');
}

test('the target can disable review cards, and a refused pull stays recoverable', async () => {
	await setReviewCardSwitch(false);
	// GitHub not reachable for a moment: the selection stays, a second try works.
	await mockServer([pullRequestRule({ ok: false, code: 'deploy_github_unavailable' })]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-fetch-error')).toHaveText('Holen ist fehlgeschlagen: GitHub ist gerade nicht erreichbar.');
	expect(await textContrast(view().getByTestId('deploy-fetch-error').locator('p'))).toBeGreaterThanOrEqual(4.5);
	await mockServer([pullRequestRule(branchPr)]);
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	await expect(view().getByRole('link', { name: 'Prüfkarte ansehen' })).toHaveCount(0);
	// Nit 8: the result says that no card was made on purpose.
	await expect(view().getByTestId('deploy-branch-no-card')).toHaveText('Ohne Prüfkarte: Am Ziel ist „Prüfkarte anlegen“ ausgeschaltet.');
	expect(await reviewCards()).toHaveLength(1);
});

test('GitHub not set up in Todolino: says so and what to do, offers no useless second try (abnahme R2, Befund 3)', async () => {
	await mockServer([pullRequestRule({ ok: false, code: 'deploy_github_not_configured' })]);
	await page.goto(`/project/${project.id}/deploy`);
	await expect(row('about.php')).toBeVisible();
	await scheme('light');
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	const off = view().getByTestId('deploy-github-off');
	await expect(off).toContainText('In Todolino ist die GitHub-App nicht eingerichtet (nicht auf dem Deploy-Server, sondern bei Todolino selbst).');
	await expect(off).toContainText('Was tun:');
	await expect(off).not.toContainText('Auf diesem Server');
	// Abnahme R3, Befund 1: the red line reaches 4.5:1 in light mode.
	expect(await textContrast(off.locator('p').first())).toBeGreaterThanOrEqual(4.5);
	// Abnahme R3, Nit 7: the open conflict keeps a way that works without GitHub.
	// Abnahme R4, Befund 1: keeping the server change comes first; overwriting is named as discarding it.
	await expect(off.getByTestId('deploy-github-off-conflicts')).toHaveText('Die Server-Änderung bleibt bis dahin erhalten, solange der Schieber in der Mitte steht. „Server überschreiben“ würde sie verwerfen (vorher gesichert); wähle das nur, wenn sie nicht ins Repository soll.');
	// Fetching is switched off: no "← Holen", the main button has nothing to do.
	await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveCount(0);
	await expect(view().getByTestId('deploy-transfer')).toBeDisabled();
	expect((await sentBodies(page, '/pull-request')).length).toBeGreaterThan(0);
});

test('after a reload the list still shows the pull request; fetching again is offered and refused while it is open (abnahme R2, Befund 2; R3, Befund 3)', async () => {
	const files = displayFiles.map((f) => (f.path === 'about.php' ? { ...f, pullRequest: { number: 12, url: branchPr.pullRequest.url } } : f));
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared(files) }]);
	await page.goto(`/project/${project.id}/deploy`);
	await expect(row('about.php')).toBeVisible();
	await page.reload();
	await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #12');
	await expect(row('about.php').getByTestId('deploy-in-pr').getByRole('link')).toHaveAttribute('href', branchPr.pullRequest.url);
	// Nothing preselected; if the pull request was closed without merging, "← Erneut holen" is the way back (R3, Befund 3).
	await expect(row('about.php').getByTestId('deploy-action-skip')).toHaveAttribute('aria-pressed', 'true');
	// Abnahme R4, Nit 4: a row in a pull request is no longer shown as a conflict.
	await expect(row('about.php').getByText('Konflikt', { exact: true })).toHaveCount(0);
	await expect(row('about.php').getByText('Geändert', { exact: true })).toBeVisible();
	await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveAccessibleName('Erneut vom Server holen (Pull Request)');
	await expect(view().getByTestId('deploy-action-bar')).not.toContainText('Konflikt');
	// A pull the server refuses because the state is already in an open pull request: the row is marked, nothing else happens.
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared() },
		pullRequestRule({ ok: false, code: 'deploy_pull_already_open', pullRequest: { number: 12, url: branchPr.pullRequest.url } })]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	// Abnahme R4, Nit 3: nothing went wrong, so it is a neutral notice with the pull request, not a red alert.
	const already = view().getByTestId('deploy-pull-already-open');
	await expect(already).toContainText('Dieser Stand liegt schon im offenen Pull Request #12. Es wurde kein zweiter angelegt.');
	await expect(already).toHaveAttribute('role', 'status');
	await expect(already.getByRole('link', { name: 'Pull Request ansehen' })).toHaveAttribute('href', branchPr.pullRequest.url);
	await expect(view().getByTestId('deploy-transfer-error')).toHaveCount(0);
	await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #12');
	await expect(view().getByTestId('deploy-branch-result')).toHaveCount(0);
});

test('a pull request closed without merging: the marked row can be fetched again into a new one (abnahme R3, Befund 3)', async () => {
	const files = displayFiles.map((f) => (f.path === 'about.php' ? { ...f, pullRequest: { number: 12, url: branchPr.pullRequest.url } } : f));
	const reopened = { ...branchPr, branch: 'server/beispiel-test-2026-12-04-2', pullRequest: { number: 13, url: 'https://github.com/acme/example-site/pull/13' } };
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared(files) }, pullRequestRule(reopened)]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await expect(row('about.php').getByTestId('deploy-fetch-again-note')).toHaveText('Nur nötig, wenn Pull Request #12 ohne Übernahme geschlossen wurde. Ist er noch offen, legt Todolino keinen zweiten an.');
	await expect(view().getByTestId('deploy-transfer')).toContainText('1 Änderung holen');
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #13');
	await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #13');
	// Just fetched in this view: no further "← Erneut holen" until the next comparison.
	await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveCount(0);
	const sent = await sentBodies(page, '/pull-request');
	expect(JSON.stringify(sent.at(-1))).toContain('about.php');
});

test('a failed handover to the connection can be tried again from the result (abnahme R2, Befund 4)', async () => {
	await setReviewCardSwitch(true);
	const handed = async () => (await reviewCards()).filter((c) => c.assigneeConnectionName === 'Claude Code (Agent)').length;
	const before = await handed();
	await mockServer([pullRequestRule(branchPr), { url: '/assignee-connection', method: 'PUT', status: 500, json: { error: true, reason: 'internal' } }]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	const result = view().getByTestId('deploy-branch-result');
	await expect(result.getByTestId('deploy-branch-connection')).toContainText('nicht an die Verbindung „Claude Code (Agent)“ übergeben');
	// Abnahme R3, Nit 5: a retry that fails again says so and what happens to the card.
	await result.getByTestId('deploy-branch-retry-connection').click();
	await expect(result.getByTestId('deploy-branch-retry-failed')).toHaveText('Auch dieser Versuch hat nicht geklappt. Die Prüfkarte bleibt offen, ein Agent kann sie selbst übernehmen.');
	// The real server takes the next try.
	await mockServer([pullRequestRule(branchPr)]);
	await result.getByTestId('deploy-branch-retry-connection').click();
	await expect(result.getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte geht an die Verbindung „Claude Code (Agent)“.');
	await expect(result.getByTestId('deploy-branch-retry-connection')).toHaveCount(0);
	expect(await handed()).toBe(before + 1);
});

// Card D1F44114: a failed lookup is not "there is no connection", and the retry asks again.
test('a connection that could not be looked up is said as such and can be tried again', async () => {
	// The review card switch is still on from the test before.
	await mockServer([pullRequestRule(branchPr), { url: '/handover-connection', method: 'GET', status: 500, json: { error: true, reason: 'internal' } }]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	const result = view().getByTestId('deploy-branch-result');
	await expect(result.getByTestId('deploy-branch-connection')).toHaveText(/die Übergabe an einen Agenten hat nicht geklappt/);
	await expect(result).not.toContainText('keine Verbindung');
	await mockServer([pullRequestRule(branchPr)]);
	await result.getByTestId('deploy-branch-retry-connection').click();
	await expect(result.getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte geht an die Verbindung „Claude Code (Agent)“.');
});

// Card E2B2427B: without a connection the result names one next step and gives no setup advice about agents.
test('without a connection the result of Holen names the next step only', async () => {
	// The review card switch is still on from the tests before.
	const before = page.viewportSize()!;
	const directory = process.env.E2E_PICTURES ?? process.env.E2E_REVIEW_SHOTS;
	for (const [width, mode] of [[390, 'light'], [390, 'dark'], [1280, 'light'], [1280, 'dark']] as const) {
		await page.setViewportSize({ width, height: 900 });
		await mockServer([pullRequestRule(branchPr), { url: '/handover-connection', method: 'GET', status: 200, json: {} }]);
		await page.goto(`/project/${project.id}/deploy`);
		// Firefox aborts a reload that starts while this navigation is still loading.
		await expect(row('kontakt.php')).toBeVisible();
		await scheme(mode);
		await row('kontakt.php').getByTestId('deploy-action-skip').click();
		await row('about.php').getByTestId('deploy-action-fetch').click();
		await view().getByTestId('deploy-transfer').click();
		const result = view().getByTestId('deploy-branch-result');
		await expect(result.getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte bleibt offen. Nächster Schritt: den Pull Request prüfen und bei GitHub zusammenführen.');
		await expect(result).not.toContainText(/Agent|Claude|Verbundene Apps/);
		await noOverflow(`no connection ${width} ${mode}`);
		if (directory) await page.screenshot({ path: `${directory}/pull-without-connection-${width}-${mode}.png`, animations: 'disabled' });
	}
	await page.setViewportSize(before);
	await scheme('light');
});

test('single sections of a file are fetched: only they go into the pull request (Blöcke holen)', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await mockServer([
		pullRequestRule(branchPr),
		{ url: `/v1/deploy-targets/${targetID}/diff`, json: { ok: true, path: 'about.php', serverPath: 'about.php',
			repoText: 'eins\nzwei\ndrei\nvier\n', serverText: 'EINS\nzwei\ndrei\nVIER\n', repoSHA: 'r'.repeat(64), serverSHA: 's'.repeat(64),
			repoEol: 'lf', serverEol: 'lf', binary: false } }
	]);
	await page.goto(`/project/${project.id}/deploy`);
	// Only calls made in this test count (the record log lives for the whole session).
	const before = (await sentBodies(page, '/pull-request')).length;
	await row('kontakt.php').getByTestId('deploy-action-skip').click();
	await row('about.php').getByTestId('deploy-sync-open').click();
	const diff = view().getByTestId('deploy-diff');
	const take = diff.getByTestId('deploy-diff-fetch-block');
	await expect(take).toHaveText('Diesen Abschnitt holen');
	await take.click();
	await expect(take).toHaveText('Abschnitt nicht holen');
	await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveAttribute('aria-pressed', 'true');
	await expect(row('about.php')).toContainText('1 Abschnitt wird geholt');
	await diff.getByTestId('deploy-diff-next').click();
	await take.click();
	await expect(row('about.php')).toContainText('2 Abschnitte werden geholt');
	// Taken back again: the first section only.
	await take.click();
	await expect(row('about.php')).toContainText('1 Abschnitt wird geholt');
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	expect((await sentBodies(page, '/pull-request')).slice(before)).toEqual([{ repository: 'acme/example-site', paths: ['about.php'], baseCommit: commit,
		blocks: [{ path: 'about.php', repoSHA: 'r'.repeat(64), serverSHA: 's'.repeat(64), repoStart: 0, repoCount: 1, serverStart: 0, serverCount: 1 }] }]);
	// Phone and desktop in both themes: the width is set before the page loads, like the other width tests.
	for (const mode of ['light', 'dark'] as const) {
		for (const width of [1280, 390]) {
			await page.setViewportSize({ width, height: 900 });
			await scheme(mode);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('about.php').getByTestId('deploy-sync-open').click();
			await take.click();
			await expect(take).toHaveText('Abschnitt nicht holen');
			await noOverflow(`blocks ${mode} ${width}`);
			if (process.env.BLOCK_SHOTS) await view().screenshot({ path: `${process.env.BLOCK_SHOTS}/abschnitt-${width}-${mode}.png`, animations: 'disabled' });
		}
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	await scheme('light');
});

const mixedID = '5d0b7f0a-3a52-4a0e-9d55-2b1a9f6c1e77';
const mixedPlan = () => ({ id: mixedID, targetID, targetName: 'Beispiel Test', stage: 'test', kind: 'upload',
	files: [{ action: 'upload', path: 'kontakt.php', serverPath: 'kontakt.php', reason: 'new' }],
	written: [] as string[], summary: { upload: 1, delete: 0 }, blockers: [], blocked: false });

/** about.php is chosen for "Holen", the preselected kontakt.php for the upload. */
async function chooseMixed(extra: MockRule[]) {
	await mockServer([pullRequestRule(branchPr), ...extra]);
	await page.goto(`/project/${project.id}/deploy`);
	const before = (await sentBodies(page, '/pull-request')).length;
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	return async () => (await sentBodies(page, '/pull-request')).slice(before);
}

test('mixed selection: the pull request exists even when the upload question is closed', async () => {
	const fetched = await chooseMixed([
		{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan: mixedPlan() } },
		{ url: `/v1/deploy-plans/${mixedID}/reject`, method: 'POST', record: true, json: { ...mixedPlan(), state: 'rejected' } },
		{ url: `/v1/deploy-plans/${mixedID}/approve`, method: 'POST', record: true, json: { ...mixedPlan(), state: 'succeeded', written: ['kontakt.php'] } }
	]);
	const approval = view().getByTestId('deploy-approval');
	// The pull request is named above the upload question, and the question is about the upload only.
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	await expect(approval.getByRole('heading')).toHaveText('1 Änderung mit Beispiel Test synchronisieren?');
	await expect(approval.getByTestId('deploy-approval-confirm')).toHaveText('Freigeben: 1 Änderung mit Beispiel Test synchronisieren');
	expect(await fetched()).toEqual([{ repository: 'acme/example-site', paths: ['about.php'] }]);
	// Befund 4: nothing is written without the answer; closing the question rejects only the upload.
	await approval.getByTestId('deploy-approval-cancel').click();
	await expect(approval).toHaveCount(0);
	expect(await sentBodies(page, `${mixedID}/approve`)).toEqual([]);
	expect(await sentBodies(page, `${mixedID}/reject`)).toHaveLength(1);
	await expect(view().getByTestId('deploy-branch-result').getByRole('link', { name: /Pull Request/ })).toHaveAttribute('href', branchPr.pullRequest.url);
	await expect(row('about.php')).toContainText('Im Pull Request #12');
	expect(await fetched()).toHaveLength(1);
});

test('mixed selection: the pull request exists when the upload fails', async () => {
	const fetched = await chooseMixed([
		{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: false, code: 'deploy_unreachable' } }
	]);
	await expect(view().getByTestId('deploy-transfer-error')).toHaveText('Hochladen hat nicht geklappt: Der Server ist nicht erreichbar.');
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	expect(await fetched()).toHaveLength(1);
});

test('mixed selection: a failed Holen is said plainly and the upload is still asked', async () => {
	await mockServer([
		pullRequestRule({ ok: false, code: 'deploy_github_failed' }),
		{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan: mixedPlan() } }
	]);
	await page.goto(`/project/${project.id}/deploy`);
	await row('about.php').getByTestId('deploy-action-fetch').click();
	await view().getByTestId('deploy-transfer').click();
	await expect(view().getByTestId('deploy-approval')).toBeVisible();
	await expect(view().getByTestId('deploy-fetch-error')).toContainText('Holen ist fehlgeschlagen');
	await expect(view().getByTestId('deploy-branch-result')).toHaveCount(0);
});

/** Card FCA347CA: one file the compare holds back for its content, one that only the plan finds out. */
const heldFiles = [
	...displayFiles.filter((file) => file.path !== 'about.php'),
	{ path: 'config.php', serverPath: 'config.php', status: 'new', uploadState: 'new', repoSize: 40, held: 'secret_content' },
	{ path: 'mail.php', serverPath: 'mail.php', status: 'new', uploadState: 'new', repoSize: 40 },
	{ path: 'angebot.php', serverPath: 'angebot.php', status: 'changed', uploadState: 'conflict', repoSize: 40, serverSize: 52,
		repoModified: '2026-11-19T10:00:00Z', serverModified: '2026-11-24T10:00:00Z' }
];
const planFiles = (...paths: string[]) => ({ ...mixedPlan(), findings: [] as unknown[],
	files: paths.map((path) => ({ action: 'upload', path, serverPath: path, reason: 'new' })), summary: { upload: paths.length, delete: 0 } });

test('a held file says why and the rest goes up; a file the plan drops is named and can be left out (card FCA347CA)', async () => {
	const base = `/v1/deploy-targets/${targetID}`;
	const short = { ...planFiles('kontakt.php'), findings: [{ path: 'mail.php', serverPath: 'mail.php', reason: 'secret_content' }] };
	await mockServer([
		{ url: `${base}/compare`, json: compared(heldFiles) },
		{ url: `${base}/plans`, method: 'POST', record: true, json: { ok: true, plan: short } }
	]);
	await page.goto(`/project/${project.id}/deploy`);
	await expect(row('config.php')).toContainText('Geschützt');
	await expect(row('config.php')).toContainText('Enthält möglicherweise ein Passwort oder einen Schlüssel.');
	await expect(row('config.php').getByTestId('deploy-action-upload')).toHaveCount(0);
	await expect(row('angebot.php')).toContainText('Auf dem Server nach dem letzten Stand im Repo geändert.');
	await view().getByTestId('deploy-transfer').click();
	const problem = view().getByTestId('deploy-transfer-error');
	await expect(problem).toContainText('mail.php');
	await expect(problem).toContainText('Enthält möglicherweise ein Passwort oder einen Schlüssel.');
	// One state and one way on: the dropped file is shown as held at once, and only the message offers the upload.
	await expect(row('mail.php')).toContainText('Geschützt');
	await expect(row('mail.php').getByTestId('deploy-action-upload')).toHaveCount(0);
	await expect(view().getByTestId('deploy-transfer')).toHaveCount(0);
	const directory = process.env.E2E_REVIEW_SHOTS;
	if (directory) {
		mkdirSync(directory, { recursive: true });
		for (const width of [1280, 390]) {
			await page.setViewportSize({ width, height: 900 });
			for (const mode of ['light', 'dark'] as const) {
				await scheme(mode);
				// Switching the scheme reloads the page, so the plan is asked again.
				await view().getByTestId('deploy-transfer').click();
				await expect(problem).toBeVisible();
				await noOverflow(`held ${mode} ${width}`);
				await page.screenshot({ path: join(directory, `fca347ca-held-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });
			}
		}
		await page.setViewportSize({ width: 1280, height: 900 });
		await scheme('light');
		await view().getByTestId('deploy-transfer').click();
	}
	const before = (await sentBodies(page, `${base}/plans`)).length;
	await mockServer([
		{ url: `${base}/compare`, json: compared(heldFiles), delayMs: 1500 },
		{ url: `${base}/plans`, method: 'POST', record: true, json: { ok: true, plan: planFiles('kontakt.php') } },
		{ url: `/v1/deploy-plans/${mixedID}/request`, method: 'POST', json: planFiles('kontakt.php') },
		{ url: `/v1/deploy-plans/${mixedID}/approve`, method: 'POST', json: { ...planFiles('kontakt.php'), state: 'succeeded', written: ['kontakt.php'] } }
	]);
	await problem.getByTestId('deploy-leave-out').click();
	await expect(view().getByTestId('deploy-result')).toBeVisible();
	await expect(view().getByTestId('deploy-transfer')).toContainText('vergleiche');
	const sent = (await sentBodies(page, `${base}/plans`)).slice(before);
	expect(sent.map((request) => (request as { only: string[] }).only)).toEqual([['kontakt.php']]);
});

test('every message about held, newer and compared files goes away again, also after an error (card FCA347CA)', async () => {
	const base = `/v1/deploy-targets/${targetID}`;
	const directory = process.env.E2E_REVIEW_SHOTS;
	const picture = async (name: string) => {
		if (!directory) return;
		mkdirSync(directory, { recursive: true });
		await page.screenshot({ path: join(directory, `fca347ca-gate-${name}.png`), fullPage: true, animations: 'disabled' });
	};
	const without = heldFiles.filter((file) => file.path !== 'angebot.php');
	const short = { ...planFiles('kontakt.php'), findings: [{ path: 'mail.php', serverPath: 'mail.php', reason: 'secret_content' }] };
	const newer = view().getByTestId('deploy-server-newer');
	const problem = view().getByTestId('deploy-transfer-error');
	const button = view().getByTestId('deploy-transfer');
	const again = () => view().getByRole('button', { name: 'Neu vergleichen' }).click();

	// The reason on a newer server file: not there, there, gone once the comparison has no conflict.
	await mockServer([{ url: `${base}/compare`, json: compared(without) }]);
	await page.goto(`/project/${project.id}/deploy`);
	await expect(row('kontakt.php')).toBeVisible();
	await expect(newer).toHaveCount(0);
	await picture('newer-before');
	await mockServer([{ url: `${base}/compare`, json: compared(heldFiles) }]);
	await again();
	await expect(newer).toBeVisible();
	await picture('newer-during');
	await mockServer([{ url: `${base}/compare`, json: compared(without) }]);
	await again();
	await expect(row('angebot.php')).toHaveCount(0);
	await expect(newer).toHaveCount(0);
	await picture('newer-after');

	// The message about dropped files: gone after comparing again ("nothing new"), and replaced by a failed second try.
	await mockServer([
		{ url: `${base}/compare`, json: compared(heldFiles) },
		{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: short } }
	]);
	await again();
	await expect(row('angebot.php')).toBeVisible();
	await expect(problem).toHaveCount(0);
	await picture('dropped-before');
	await button.click();
	await expect(problem).toContainText('mail.php');
	await picture('dropped-during');
	await again();
	await expect(problem).toHaveCount(0);
	await expect(button).toBeEnabled();
	await picture('dropped-after');
	await button.click();
	await expect(problem).toContainText('mail.php');
	await mockServer([
		{ url: `${base}/compare`, json: compared(heldFiles) },
		{ url: `${base}/plans`, method: 'POST', abort: true }
	]);
	await view().getByTestId('deploy-leave-out').click();
	await expect(problem).not.toContainText('mail.php');
	await expect(view().getByTestId('deploy-leave-out')).toHaveCount(0);
	await expect(button).toBeEnabled();

	// The button label while comparing again after an upload: there only during the comparison, also if it fails.
	for (const failing of [false, true]) {
		await mockServer([
			{ url: `${base}/compare`, json: compared(heldFiles) },
			{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: planFiles('kontakt.php', 'mail.php') } },
			{ url: `/v1/deploy-plans/${mixedID}/request`, method: 'POST', json: planFiles('kontakt.php', 'mail.php') },
			{ url: `/v1/deploy-plans/${mixedID}/approve`, method: 'POST', json: { ...planFiles('kontakt.php', 'mail.php'), state: 'succeeded', written: ['kontakt.php', 'mail.php'] } }
		]);
		await again();
		await expect(button).toContainText('hochladen');
		await expect(button).not.toContainText('vergleiche');
		if (!failing) await picture('comparing-before');
		await mockServer([
			{ url: `${base}/compare`, json: compared(heldFiles), delayMs: 2500, ...(failing ? { abort: true } : {}) },
			{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: planFiles('kontakt.php', 'mail.php') } },
			{ url: `/v1/deploy-plans/${mixedID}/request`, method: 'POST', json: planFiles('kontakt.php', 'mail.php') },
			{ url: `/v1/deploy-plans/${mixedID}/approve`, method: 'POST', json: { ...planFiles('kontakt.php', 'mail.php'), state: 'succeeded', written: ['kontakt.php', 'mail.php'] } }
		]);
		await button.click();
		await expect(button).toContainText('vergleiche');
		if (!failing) await picture('comparing-during');
		await expect(button).not.toContainText('vergleiche', { timeout: 15_000 });
		if (!failing) await picture('comparing-after');
	}
});

test('chosen sections are fetched before the upload is asked (Blöcke holen)', async () => {
	const fetched = await (async () => {
		await mockServer([
			pullRequestRule(branchPr),
			{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan: mixedPlan() } },
			{ url: `/v1/deploy-plans/${mixedID}/request`, method: 'POST', json: { ...mixedPlan(), state: 'requested' } },
			{ url: `/v1/deploy-plans/${mixedID}/approve`, method: 'POST', json: { ...mixedPlan(), state: 'succeeded', written: ['kontakt.php'] } },
			{ url: `/v1/deploy-targets/${targetID}/diff`, json: { ok: true, path: 'about.php', serverPath: 'about.php',
				repoText: 'eins\n', serverText: 'EINS\n', repoSHA: 'r'.repeat(64), serverSHA: 's'.repeat(64), binary: false } }
		]);
		await page.goto(`/project/${project.id}/deploy`);
		const before = (await sentBodies(page, '/pull-request')).length;
		await row('about.php').getByTestId('deploy-sync-open').click();
		await view().getByTestId('deploy-diff-fetch-block').click();
		await view().getByTestId('deploy-transfer').click();
		return async () => (await sentBodies(page, '/pull-request')).slice(before);
	})();
	const approval = view().getByTestId('deploy-approval');
	await expect(approval).toBeVisible();
	expect(await fetched()).toEqual([expect.objectContaining({ baseCommit: commit, blocks: [expect.objectContaining({ path: 'about.php' })] })]);
	await approval.getByTestId('deploy-approval-confirm').click();
	await expect(view().getByTestId('deploy-result')).toContainText('Beispiel Test');
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
	expect(await fetched()).toHaveLength(1);
});

test('on another branch Holen says it works from the default branch only (Befund 7)', async () => {
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: { ...compared(), source: { ...compared().source, ref: 'feature', onDefaultBranch: false } } }]);
	await page.goto(`/project/${project.id}/deploy`);
	await expect(row('designer.html')).toBeVisible();
	await expect(row('designer.html').getByTestId('deploy-action-fetch')).toHaveCount(0);
	await expect(view().getByTestId('deploy-fetch-default-only')).toHaveText('Holen ist vom Standard-Branch „main“ aus möglich. Wechsle dazu unter „Stand ändern“.');
});

test('a project with only production waits for a choice but opens a linked proposal', async () => {
	const fixture = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Nur Produktion' } })).json();
	const made = await page.request.post(`/v1/projects/${fixture.id}/deploy-targets`, {
		...json,
		data: { name: 'Live', stage: 'prod', protocol: 'ftps', host: '203.0.113.11', username: 'deploy', password: 'prod-fixture' }
	});
	expect(made.status()).toBe(201);
	const productionID = (await made.json()).id;
	const proposalID = '896443cb-4d70-4c64-b527-ac2dcb554904';
	const base = `/v1/deploy-targets/${productionID}`;
	const route = `/project/${fixture.id}/deploy`;
	await setMocks(page, [
		{ url: `${base}/github`, json: github },
		{ url: `${base}/compare`, json: compared(), record: true },
		{ url: `${base}/plans`, json: { items: [{
			id: proposalID, targetID: productionID, targetName: 'Live', stage: 'prod', kind: 'upload',
			state: 'requested', createdAt: '2026-12-30T21:40:00Z',
			files: [{ action: 'upload', path: 'kontakt.php', serverPath: 'kontakt.php', reason: 'new' }],
			written: [], findings: [], summary: { upload: 1, delete: 0, unchanged: 0 }, blockers: [], blocked: false
		}] } }
	]);
	await page.goto(route);
	const production = view().getByRole('button', { name: 'Live · Prod', exact: true });
	await expect(production).toHaveAttribute('aria-pressed', 'false');
	await expect(view().getByTestId('deploy-screen')).toHaveCount(0);
	expect(await sentBodies(page, `${base}/compare`)).toEqual([]);
	await production.focus();
	await production.press('Enter');
	await expect(production).toBeFocused();
	await expect(view().getByTestId('deploy-production-band')).toBeVisible();
	await expect(view().getByTestId('deploy-screen')).toBeVisible();

	await page.goto(`${route}?target=${productionID}`);
	await expect(production).toHaveAttribute('aria-pressed', 'false');
	await expect(view().getByTestId('deploy-screen')).toHaveCount(0);

	await page.goto(`${route}?target=${productionID}&plan=${proposalID}`);
	const history = view().getByTestId('deploy-plans');
	await expect(history.getByTestId('deploy-production-stage').locator('svg')).toBeVisible();
	await expect(history.getByTestId('deploy-plan')).toHaveAttribute('aria-current', 'true');
	await history.getByTestId('deploy-plans-back').click();
	await expect(production).toHaveAttribute('aria-pressed', 'true');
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
			{ url: `/v1/deploy-targets/${previous}/github`, json: github },
			{ url: `/v1/deploy-targets/${previous}/compare`, json: compared() },
			{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan } },
			{ url: `/v1/deploy-plans/${id}/request`, method: 'POST', record: true, json: { ...plan, state: 'requested' } },
			{ url: `/v1/deploy-plans/${id}/approve`, method: 'POST', record: true,
				json: { ...plan, state: 'succeeded', written: ['kontakt.php'], healthStatus: 200 } }
		]);
		await page.goto(`/project/${project.id}/deploy`);
		const picker = view().getByRole('group', { name: 'Ziel' });
		const testTarget = picker.getByRole('button').first();
		const production = picker.getByRole('button', { name: 'Prod', exact: true });
		await expect(testTarget).toHaveText(/Test/);
		await expect(testTarget).toHaveAttribute('aria-pressed', 'true');
		await expect(production).toHaveAttribute('aria-pressed', 'false');
		await expect(production.locator('svg')).toBeVisible();
		const pictures = process.env.E2E_REVIEW_SHOTS;
		if (pictures && page.context().browser()?.browserType().name() === 'chromium') {
			mkdirSync(pictures, { recursive: true });
			const originalSize = page.viewportSize()!;
			for (const width of [390, 820, 1280]) {
				await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
				for (const mode of ['light', 'dark'] as const) {
					await page.goto(`/project/${project.id}/deploy`);
					await scheme(mode);
					await expect(testTarget).toHaveAttribute('aria-pressed', 'true');
					await expect(view().getByTestId('deploy-screen').getByText('1 noch zu entscheiden')).toBeVisible();
					await waitForStableVisuals(page);
					await page.screenshot({ path: join(pictures, `test-vorauswahl-${width}-${mode}.png`), animations: 'disabled' });
					await production.click();
					await expect(view().getByTestId('deploy-screen').getByText('1 hochladen')).toBeVisible();
					await expect(production).toHaveAttribute('aria-pressed', 'true');
					await noOverflow(`production ${width} ${mode}`);
					expect(await textContrast(production)).toBeGreaterThanOrEqual(4.5);
					expect(await textContrast(view().getByTestId('deploy-production-band'))).toBeGreaterThanOrEqual(4.5);
					await waitForStableVisuals(page);
					await page.screenshot({ path: join(pictures, `prod-aktionspunkte-${width}-${mode}.png`), animations: 'disabled' });
				}
			}
			await page.setViewportSize(originalSize);
			await page.goto(`/project/${project.id}/deploy`);
		}
		await production.click();
		await expect(view().getByTestId('deploy-production-band')).toContainText('Produktion');
		const transfer = view().getByTestId('deploy-transfer');
		await expect(transfer).toHaveText('1 Datei auf Prod hochladen');
		await expect(transfer.locator('svg')).toBeVisible();
		await transfer.click();
		const approval = view().getByTestId('deploy-approval');
		await expect(approval.getByRole('heading')).toHaveText('1 Datei auf Prod hochladen?');
		await expect(approval.getByRole('heading')).toBeFocused();
		await expect(approval.getByTestId('deploy-production-band')).toContainText('Änderungen sind sofort für alle sichtbar');
		await expect(approval.getByText(/^Ziel „Prod“/)).toBeVisible();
		await expect(approval).not.toContainText('Die Änderung ist sofort live.');
		await expect(approval.getByRole('button', { name: 'Abbrechen' })).toBeVisible();
		expect(await sentBodies(page, '/request')).toEqual([]);
		expect(await sentBodies(page, '/approve')).toEqual([]);
		await approval.getByRole('button', { name: 'Freigeben: 1 Datei auf Prod hochladen' }).click();
		await expect(view().getByTestId('deploy-result')).toContainText('Die geprüften Seiten sind erreichbar.');
		expect(await sentBodies(page, '/approve')).toEqual([{ overrideDrift: false, confirmProd: true }]);
		await page.reload();
		await expect(testTarget).toHaveAttribute('aria-pressed', 'true');
		await expect(production).toHaveAttribute('aria-pressed', 'false');

		await page.goto(`/project/${project.id}/deploy?target=${targetID}`);
		await expect(testTarget).toHaveAttribute('aria-pressed', 'false');
		await expect(production).toHaveAttribute('aria-pressed', 'false');
		await expect(view().getByTestId('deploy-screen')).toHaveCount(0);
	} finally {
		await page.request.delete(`/v1/deploy-targets/${targetID}`, { ...json, data: {} });
		targetID = previous;
	}
});

for (const width of [320, 390, 820, 1024, 1280]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`${width} px, ${mode}: comparison, text actions and diff fit`, async () => {
			await mockServer();
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/project/${project.id}/deploy`);
			await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
			await scheme(mode);
			// Next to the sidebar the head row is narrow: the connection lines must not be squeezed to a letter per line.
			const source = (await view().getByTestId('deploy-sync-source').boundingBox())!;
			expect(source.width, 'width of the connection lines').toBeGreaterThan(150);
			await row('about.php').getByTestId('deploy-sync-open').click();
			await expect(view().getByTestId('deploy-diff')).toContainText('Grün kommt auf den Server');
			await noOverflow(`${width} px ${mode}`);
			await expect(row('about.php').getByTestId('deploy-action-skip')).toHaveAttribute('aria-pressed', 'true');
			await expect(row('kontakt.php').getByTestId('deploy-action-upload')).toHaveAttribute('aria-pressed', 'true');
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
	// Reloading while the app is still booting fails in Firefox (NS_ERROR_FAILURE): wait for the comparison first.
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await scheme('light');
	const ratio = await textContrast(row('about.php').getByText('Konflikt', { exact: true }));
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

const proposalID = '896443cb-4d70-4c64-b527-ac2dcb554904';

function agentProposal() {
	return {
		id: proposalID, targetID, targetName: 'Beispiel Test', stage: 'test', kind: 'upload',
		state: 'requested', ownProposal: false, requestedBy: 'Beispiel-Agent',
		createdAt: '2026-12-02T10:00:00Z', note: 'Kontaktseite aktualisieren',
		files: [{ path: 'kontakt.php', serverPath: 'kontakt.php', action: 'upload', reason: 'new' }],
		summary: { upload: 1, delete: 0, unchanged: 0, serverOnly: 0 },
		blockers: [], findings: [], blocked: false, written: []
	};
}

test('a pending agent proposal opens the same approval from the comparison and history', async () => {
	const proposal = agentProposal();
	await mockServer([{ url: `/v1/deploy-targets/${targetID}/plans`, method: 'GET', json: { items: [proposal] } }]);
	await page.goto(`/project/${project.id}/deploy`);
	const pending = view().getByTestId('deploy-pending');
	await expect(pending).toContainText('1 Vorschlag wartet auf Freigabe');
	await expect(pending).toContainText('Beispiel-Agent');
	await pending.getByRole('button', { name: 'Vorschlag prüfen' }).click();
	const approval = view().getByTestId('deploy-approval');
	await expect(approval.getByRole('button', { name: 'Ablehnen' })).toBeVisible();
	await approval.getByRole('button', { name: 'Später entscheiden' }).click();
	await view().getByRole('button', { name: 'Verlauf', exact: true }).click();
	const history = view().getByTestId('deploy-plans');
	await expect(history).toContainText('wartet auf Freigabe');
	await expect(history.getByRole('button', { name: 'Ablehnen' })).toHaveCount(0);
	await history.getByRole('button', { name: 'Vorschlag prüfen' }).click();
	await expect(approval.getByRole('heading')).toHaveText('1 Datei auf Beispiel Test hochladen?');
	await expect(approval.getByTestId('deploy-approval-confirm')).toHaveText('Freigeben: 1 Datei auf Beispiel Test hochladen');
	await expect(approval.getByRole('button', { name: 'Ablehnen' })).toBeVisible();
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
	const editGrant = await page.request.put(`/v1/projects/${empty.id}/grants`, {
		data: { principalType: 'person', principalID: readerID, role: 'edit' }
	});
	expect(editGrant.ok(), await editGrant.text()).toBe(true);
	const targetList = (await (await page.request.get(`/v1/projects/${project.id}/deploy-targets`)).json()).items;
	const original = targetList.find((target: { id: string }) => target.id === targetID);
	expect(original).toBeDefined();
	const base = `/v1/deploy-targets/${targetID}`;
	const projectTargets = `/v1/projects/${project.id}/deploy-targets`;
	const route = `/project/${project.id}/deploy`;
	const planID = '896443cb-4d70-4c64-b527-ac2dcb554903';
	const requestURL = `/v1/deploy-plans/${planID}/request`;
	const held = { path: 'config.php', serverPath: 'config.php', status: 'changed', held: 'secret_name', repoSize: 1200, serverSize: 1100 };
	for (const width of [390, 820, 1280]) {
		for (const mode of ['light', 'dark'] as const) {
			const viewport = { width, height: width < 600 ? 1280 : 900 };
			await page.setViewportSize(viewport);
			await page.goto(route);
			await scheme(mode);
			async function shot(state: string) {
				await noOverflow(state);
				// A tall page is shot in a tall window, so the fixed bottom bar does not lie across the middle of the picture.
				const full = await page.evaluate(() => document.documentElement.scrollHeight);
				await page.setViewportSize({ width, height: Math.max(viewport.height, full) });
				// The target form scrolls inside its dialog: grow the window until nothing of it is hidden.
				for (let round = 0; round < 3; round++) {
					const hidden = await page.evaluate(() => {
						let most = 0;
						for (let e = document.querySelector('[data-testid="deploy-form"]'); e && e !== document.body; e = e.parentElement) {
							if (/auto|scroll/.test(getComputedStyle(e).overflowY)) most = Math.max(most, e.scrollHeight - e.clientHeight);
						}
						return most;
					});
					if (!hidden) break;
					await page.setViewportSize({ width, height: page.viewportSize()!.height + Math.ceil(hidden * 1.2) });
				}
				await waitForStableVisuals(page);
				await page.screenshot({ path: join(directory!, `${state}-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });
				await page.setViewportSize(viewport);
			}
			await page.goto(`/project/${empty.id}/deploy`);
			await expect(view().getByRole('heading', { name: /Mit welchem Server/ })).toBeVisible();
			await shot('erststart');
			await view().getByRole('button', { name: 'Ziel einrichten' }).click();
			await expect(page.getByTestId('deploy-form')).toBeVisible();
			await shot('ziel-einrichten');

			await mockServer([{ url: projectTargets, json: { items: [{ ...original, healthURL: null, healthURLs: [] }] } }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-transfer')).toBeEnabled();
			await shot('ohne-pruefadresse');

			await mockServer([{ url: projectTargets, delayMs: 30000, json: { items: [original] } }]);
			await page.goto(route);
			await expect(view().locator('[data-slot="card"][aria-busy="true"]')).toBeVisible();
			await shot('initial-loading');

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
			await expect(row('config.php')).toContainText('Geschützt');
			await expect(row('about.php')).toContainText('Konflikt');
			await shot('konflikt-und-gesperrt');

			const conflicting = (path: string) => ({ path, serverPath: path, status: 'changed', uploadState: 'conflict' });
			await mockServer([{ url: `${base}/compare`, json: compared([
				...displayFiles, conflicting('shop.php'), conflicting('newsletter.php')
			]) }]);
			await page.goto(route);
			await row('designer.html').getByTestId('deploy-action-delete').click();
			await row('shop.php').getByTestId('deploy-action-overwrite').click();
			await row('about.php').getByTestId('deploy-action-fetch').click();
			const actionScreen = view().getByTestId('deploy-screen');
			await expect(actionScreen.getByText('1 Server überschreiben')).toBeVisible();
			await expect(actionScreen.getByText('1 auf dem Server löschen')).toBeVisible();
			await expect(actionScreen.getByText('1 holen', { exact: true })).toBeVisible();
			await expect(actionScreen.getByText('1 noch zu entscheiden')).toBeVisible();
			await shot('aktionsfarben-kontrast');

			const deleted = { id: planID, targetID, targetName: original.name, stage: 'test', kind: 'upload',
				files: [{ path: 'designer.html', serverPath: 'designer.html', action: 'delete' }],
				summary: { upload: 0, delete: 1 }, blockers: [], blocked: false, written: [] };
			await mockServer([
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: deleted } },
				{ url: requestURL, method: 'POST', json: { ...deleted, state: 'requested' } }
			]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('designer.html').getByTestId('deploy-action-delete').click();
			await shot('nur-server-loeschen');
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-approval')).toContainText('1 Datei auf dem Server löschen?');
			const deleteConfirm = view().getByTestId('deploy-approval-confirm');
			await expect.poll(async () => {
				const button = await deleteConfirm.boundingBox();
				const panel = await view().getByTestId('deploy-approval').boundingBox();
				return !!(button && panel && button.x >= panel.x && button.x + button.width <= panel.x + panel.width);
			}).toBe(true);
			const ratio = await textContrast(deleteConfirm);
			expect(ratio).toBeGreaterThanOrEqual(4.5);
			console.log(`KONTRAST Löschen ${width}px ${mode} ${ratio.toFixed(2)}:1`);
			await expect(view().getByTestId('deploy-approval-cancel')).toHaveText('Abbrechen');
			await shot('loeschen-bestaetigen');

			const production = { ...deleted, targetName: 'Prod', stage: 'prod',
				files: [{ path: 'kontakt.php', serverPath: 'kontakt.php', action: 'upload' }], summary: { upload: 1, delete: 0, unchanged: 0 } };
			await mockServer([
				{ url: projectTargets, json: { items: [{ ...original, name: 'Prod', stage: 'prod' }] } },
				{ url: `${base}/plans`, method: 'GET', json: { items: [
					{ ...production, state: 'succeeded', createdAt: '2026-12-30T21:40:00Z', written: ['kontakt.php'], findings: [] }
				] } },
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: production } },
				{ url: requestURL, method: 'POST', json: { ...production, state: 'requested' } }
			]);
			await page.goto(route);
			const prodPicker = view().getByRole('button', { name: 'Prod', exact: true });
			await expect(prodPicker).toHaveAttribute('aria-pressed', 'false');
			await expect(view().getByTestId('deploy-screen')).toHaveCount(0);
			await shot('nur-prod-keine-auswahl');
			await prodPicker.click();
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByRole('button', { name: 'Freigeben: 1 Datei auf Prod hochladen' })).toBeVisible();
			await shot('prod-freigabe');

			await page.goto(`${route}?target=${targetID}&plan=${planID}`);
			const prodHistory = view().getByTestId('deploy-plans');
			await expect(prodHistory.getByTestId('deploy-production-stage').locator('svg')).toBeVisible();
			await expect(prodHistory.getByTestId('deploy-plan')).toHaveAttribute('aria-current', 'true');
			await shot('prod-verlauf');

			const numerous = Array.from({ length: 420 }, (_, index) => {
				const path = `bilder/galerie-${index}.webp`;
				return { path, serverPath: path, status: 'new', repoSize: 1200 };
			});
			await mockServer([{ url: `${base}/compare`, json: compared([...displayFiles, ...numerous]) }]);
			await page.goto(route);
			const dots = view().getByTestId('deploy-screen');
			await expect(dots.getByText('421 hochladen', { exact: true })).toBeVisible();
			await expect(dots.getByText('1 noch zu entscheiden', { exact: true })).toBeVisible();
			await expect(dots.getByText('1 überspringen', { exact: true })).toBeVisible();
			await expect(dots.locator('[data-action-dot="put"]').first()).toBeVisible();
			await expect(dots.locator('[data-action-dot="conflict"]')).toHaveCount(1);
			await expect(dots.locator('[data-action-dot="skip"]')).toHaveCount(1);
			await expect.poll(() => dots.locator('[data-action-dot]').count()).toBeGreaterThan(10);
			await expect.poll(() => dots.locator('[data-action-dot]').count()).toBeLessThan(423);
			const grid = dots.getByTestId('deploy-action-grid');
			const gridHeight = width === 390 ? '30px' : '52px';
			await expect(grid).toHaveCSS('height', gridHeight);
			await shot('aktionspunkte-anteilig');

			await mockServer([{ url: `${base}/compare`, json: compared([]) }]);
			await page.goto(route);
			await expect(dots).toContainText('Lokal und Server sind gleich.');
			await expect(grid).toHaveCSS('height', gridHeight);
			await expect(grid.locator('[data-action-dot]')).toHaveCount(0);
			await expect.poll(() => grid.locator('span').count()).toBeGreaterThan(10);
			await shot('aktionspunkte-leeres-raster');

			await mockServer([{ url: `${base}/plans`, method: 'GET', json: { items: [agentProposal()] } }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-pending')).toContainText('1 Vorschlag wartet auf Freigabe');
			await shot('agent-vorschlag-abgleich');
			await view().getByRole('button', { name: 'Verlauf', exact: true }).click();
			await expect(view().getByTestId('deploy-plans')).toContainText('Beispiel-Agent');
			await shot('verlauf-agent-vorschlag');

			await mockServer([pullRequestRule(branchPr)]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('about.php').getByTestId('deploy-action-fetch').click();
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
			await shot('holen-pull-request');

			await mockServer([{ url: `${base}/compare`, json: compared([
				{ ...displayFiles[1], uploadState: 'changed', requiredUploads: ['kontakt.php'] }, displayFiles[2]
			]) }]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await expect(view().getByRole('alert')).toContainText('Die benötigte Datei „kontakt.php“ fehlt');
			await expect(view().getByTestId('deploy-transfer')).toBeDisabled();
			await shot('fehlende-abhaengigkeit');

			// Abnahme f-6b118920: the new texts of the Deploy right, the modification time, a refused delete and the locks.
			const upload = { ...deleted, files: [{ path: 'kontakt.php', serverPath: 'kontakt.php', action: 'upload', reason: 'new' }],
				summary: { upload: 1, delete: 0 } };
			// Runde 2: after the sync the compare is read again and finds kontakt.php on the server, so nothing is open any more.
			await mockServer([
				{ url: `${base}/compare`, json: compared(), until: '/approve' },
				{ url: `${base}/compare`, json: compared([displayFiles[0], displayFiles[1], { ...displayFiles[2], status: 'same', serverSize: 14 }, displayFiles[3]]) },
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: upload } },
				{ url: requestURL, method: 'POST', json: { ...upload, state: 'requested' } },
				{ url: `/v1/deploy-plans/${planID}/approve`, method: 'POST', json: { ...upload, state: 'succeeded', written: ['kontakt.php'], timeKept: false } }
			]);
			await page.goto(route);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-result').getByTestId('deploy-plan-timenote')).toContainText('Änderungszeit');
			await expect(row('kontakt.php')).toHaveCount(0);
			await expect(view().getByRole('button', { name: 'Neu 0' })).toBeVisible();
			await view().getByTestId('deploy-result').evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await shot('abgleich-ohne-aenderungszeit');

			await mockServer([
				{ url: `${base}/plans`, method: 'POST', json: { ok: true, plan: deleted } },
				{ url: requestURL, method: 'POST', json: { ...deleted, state: 'requested' } },
				{ url: `/v1/deploy-plans/${planID}/approve`, method: 'POST',
					json: { ...deleted, state: 'failed', code: 'deploy_delete_denied', failedStep: 'delete', failedPath: 'designer.html', failedFolder: '', written: [] } }
			]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('designer.html').getByTestId('deploy-action-delete').click();
			await view().getByTestId('deploy-transfer').click();
			await view().getByTestId('deploy-approval-confirm').click();
			// Runde 2: the run names its own file, not the probe file of the connection test.
			await expect(view().getByTestId('deploy-result')).toContainText('Beim Löschen: Löschen ist nicht erlaubt.');
			await expect(view().getByTestId('deploy-result')).toContainText('„designer.html“ liegt weiter auf dem Server.');
			await expect(view().getByTestId('deploy-result')).not.toContainText('Verbindungstest');
			await view().getByTestId('deploy-result').evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await shot('abgleich-loeschen-verweigert');

			await mockServer([{ url: `${base}/plans`, method: 'GET', json: { items: [{ ...agentProposal(), id: planID, targetName: original.name, requestedBy: 'Reiter Tester', state: 'succeeded', written: ['kontakt.php'], timeKept: false,
				createdAt: '2026-12-03T09:00:00Z', approvedBy: 'Reiter Tester', approvedAt: '2026-12-03T09:01:00Z' }] } }]);
			await page.goto(route);
			await view().getByRole('button', { name: 'Verlauf', exact: true }).click();
			await expect(view().getByTestId('deploy-plans').getByTestId('deploy-plan-timenote')).toContainText('Änderungszeit');
			await shot('verlauf-ohne-aenderungszeit');

			await mockServer([
				{ url: `${base}/test`, method: 'POST', json: { ok: true, files: 12, read: true, write: true, timeKept: false } }
			]);
			await page.goto(route);
			await view().getByTestId('deploy-tab-manage').click();
			const targetsDialog = page.getByTestId('deploy-targets-dialog');
			await targetsDialog.getByTestId('deploy-target').first().getByTestId('deploy-test').click();
			await expect(targetsDialog.getByTestId('deploy-test-timenote')).toContainText('Änderungszeit');
			await targetsDialog.getByTestId('deploy-test-timenote').evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await shot('verbindungstest-ohne-aenderungszeit');

			await mockServer([
				{ url: `${base}/test`, method: 'POST', json: { ok: false, code: 'deploy_delete_denied', files: 12, read: true, write: true, delete: false, step: 'delete', failedFolder: '' } }
			]);
			await targetsDialog.getByTestId('deploy-target').first().getByTestId('deploy-test').click();
			await expect(targetsDialog.getByTestId('deploy-test-result')).toContainText('Beim Löschen: Löschen ist nicht erlaubt');
			await expect(targetsDialog.getByTestId('deploy-test-result')).toContainText('Probedatei des Verbindungstests');
			await expect(targetsDialog.getByTestId('deploy-test-rights')).toHaveText('Lesen: geht · Schreiben: geht · Löschen: geht nicht');
			await targetsDialog.getByTestId('deploy-test-result').evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await shot('verbindungstest-loeschen-verweigert');

			// Runde 2: every lock names the typed host and the one reason that applies; a typo is no lock.
			const locks = [
				['deploy_target_own_server', '203.0.113.50', 'sperre-eigener-server', 'DEPLOY_ALLOW_OWN_SERVER=true'],
				['deploy_target_loopback', '127.0.0.1', 'sperre-loopback', 'Loopback-Adresse'],
				['deploy_target_metadata', '169.254.169.254', 'sperre-metadaten', 'Cloud-Metadatendienstes'],
				['deploy_target_unresolvable', 'sftp.exmple.org', 'name-nicht-aufloesbar', 'Tippfehler']
			] as const;
			for (const [code, host, name, says] of locks) {
				await mockServer([{ url: projectTargets, method: 'POST', status: 400, json: { error: true, reason: code } }]);
				await page.goto(route);
				await view().getByTestId('deploy-tab-manage').click();
				await targetsDialog.getByTestId('deploy-add').click();
				const targetForm = targetsDialog.getByTestId('deploy-form');
				await targetForm.getByLabel('Name', { exact: true }).fill('Eigene Seite');
				await targetForm.getByLabel('Host').fill(host);
				await targetForm.getByLabel('Basispfad').fill('site');
				await targetForm.getByLabel('Benutzer').fill('deploy');
				await targetForm.getByLabel('Passwort', { exact: true }).fill('form-Geheim-1');
				await targetForm.getByTestId('deploy-save').click();
				await expect(targetForm.getByTestId('deploy-form-error')).toContainText(`Host „${host}“: `);
				await expect(targetForm.getByTestId('deploy-form-error')).toContainText(says);
				if (code === 'deploy_target_unresolvable') await expect(targetForm.getByTestId('deploy-form-error')).not.toContainText('Sperre');
				await targetForm.getByTestId('deploy-form-error').evaluate((e) => e.scrollIntoView({ block: 'center' }));
				await shot(name);
			}

			await reader.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
			await reader.setViewportSize(viewport);
			await reader.goto(route);
			await expect(reader.getByTestId('deploy-locked')).toContainText('Deploys starten und freigeben braucht „Bearbeiten“.');
			await expect(reader.locator('html')).toHaveCSS('color-scheme', mode);
			await waitForStableVisuals(reader);
			await reader.screenshot({ path: join(directory!, `ohne-bearbeitungsrecht-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });

			await reader.goto(`/project/${empty.id}/deploy`);
			await expect(reader.getByTestId('deploy-tab')).toContainText('Bitte jemanden mit der Rolle „Verwalten“');
			await expect(reader.getByRole('button', { name: 'Ziel einrichten' })).toHaveCount(0);
			await waitForStableVisuals(reader);
			await reader.screenshot({ path: join(directory!, `bearbeiterin-ohne-ziel-${width}-${mode}.png`), fullPage: true, animations: 'disabled' });

			const long = Array.from({ length: 84 }, (_, i) => {
				const path = `unterordner/archiv/versionsvergleich/langer-dateiname-mit-mehreren-unterschiedlichen-abschnitten-${i}.php`;
				return { path, serverPath: path, status: 'new', repoSize: 1200 };
			});
			await mockServer([{ url: `${base}/compare`, json: compared(long) }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-filter-new')).toContainText('84');
			// The chain of single folders is open, the folder with the 84 files starts closed (card 95F4A4B2).
			await view().getByRole('button', { name: 'Ordner unterordner/archiv/versionsvergleich aufklappen' }).click();
			await expect(view().getByRole('button', { name: 'Weitere Dateien anzeigen (27)' })).toBeVisible();
			await expect(view().getByTestId('deploy-action-bar')).toContainText('27 ausgewählt außerhalb der sichtbaren Liste');
			await expect(view().getByTestId('deploy-transfer')).toBeInViewport();
			await page.screenshot({ path: join(directory!, `viele-lange-pfade-${width}-${mode}.png`), animations: 'disabled' });
			if (width === 390) {
				await page.evaluate(() => window.scrollTo(0, 2500));
				await expect(view().getByTestId('deploy-transfer')).toBeInViewport({ ratio: 1 });
				await page.screenshot({ path: join(directory!, `viele-lange-pfade-gescrollt-${width}-${mode}.png`), animations: 'disabled' });
			}
		}
	}
	await reader.context().close();
});

test('evidence: the review card goes to the agent connection (card D784060E), phone and desktop, both themes', async () => {
	const directory = process.env.E2E_REVIEW_SHOTS;
	test.skip(!directory, 'evidence run only');
	test.skip(page.context().browser()?.browserType().name() !== 'chromium', 'one browser for the visual evidence');
	test.setTimeout(600000);
	mkdirSync(directory!, { recursive: true });
	const setSwitch = async (on: boolean) => {
		const r = await page.request.patch(`/v1/deploy-targets/${targetID}`, { ...json, data: { reviewCardOnFetch: on } });
		expect(r.ok(), await r.text()).toBe(true);
	};
	await setSwitch(true);
	const route = `/project/${project.id}/deploy`;
	// A visible frame around what to judge (the picture must show where the change is).
	const frame = (el: Element) => {
		(el as HTMLElement).style.outline = '3px solid #f97316';
		(el as HTMLElement).style.outlineOffset = '3px';
	};
	const mark = (testid: string) => page.getByTestId(testid).first().evaluate(frame);
	// Rows sit in a clipping table: their frame goes inside.
	const markRow = (path: string) => row(path).evaluate((el) => {
		(el as HTMLElement).style.outline = '3px solid #f97316';
		(el as HTMLElement).style.outlineOffset = '-3px';
	});
	const unmark = () => page.evaluate(() => document.querySelectorAll<HTMLElement>('[style*="outline"]').forEach((el) => { el.style.outline = ''; }));
	let width = 390;
	let mode: 'light' | 'dark' = 'light';
	const snap = async (name: string, fullPage = false) => {
		await noOverflow(`${name} ${width} ${mode}`);
		await page.screenshot({ path: join(directory!, `${name}-${width}-${mode}.png`), fullPage, animations: 'disabled' });
	};
	const open = async (rules: MockRule[], fetchOnly = true) => {
		await mockServer(rules);
		await page.goto(route);
		if (fetchOnly) await row('kontakt.php').getByTestId('deploy-action-skip').click();
		await row('about.php').getByTestId('deploy-action-fetch').click();
	};
	for (width of [390, 1280]) {
		for (mode of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height: width < 600 ? 1100 : 860 });
			await page.goto(route);
			await scheme(mode);

			// 1. Pure fetch: "← Holen", summary and the main button before the click.
			await open([pullRequestRule(branchPr)]);
			await expect(view().getByTestId('deploy-transfer')).toHaveText('1 Änderung holen (Pull Request)');
			await markRow('about.php');
			await mark('deploy-action-bar');
			await view().getByTestId('deploy-action-bar').scrollIntoViewIfNeeded();
			await snap('holen-auswahl');

			// 2. The list after fetching: the file is in the pull request, the result names it and the connection.
			await view().getByTestId('deploy-transfer').click();
			await unmark();
			const result = view().getByTestId('deploy-branch-result');
			await expect(result).toContainText('Pull Request #12 mit about.php');
			await expect(result.getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte geht an die Verbindung „Claude Code (Agent)“.');
			await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #12');
			await expect(view().getByTestId('deploy-action-bar')).not.toContainText('Konflikt');
			await mark('deploy-branch-result');
			await markRow('about.php');
			await snap('nach-holen');

			// 3. The card window: "Zuständig" names the agent connection.
			await result.getByRole('link', { name: 'Prüfkarte ansehen' }).click();
			const side = page.getByTestId('side-assignee');
			await expect(side).toContainText('Agent „Claude Code (Agent)“', { timeout: 15000 });
			await waitForStableVisuals(page);
			await side.scrollIntoViewIfNeeded();
			await mark('side-assignee');
			await snap('karte-zustaendig');
			await page.keyboard.press('Escape');

			// 4. Mixed case: a preselected upload and a fetch ask first.
			const id = '896443cb-4d70-4c64-b527-ac2dcb554911';
			const plan = { id, targetID, targetName: 'Beispiel Test', stage: 'test', kind: 'upload',
				files: [{ action: 'upload', path: 'kontakt.php', serverPath: 'kontakt.php', reason: 'new' }],
				written: [], summary: { upload: 1, delete: 0 }, blockers: [], blocked: false };
			await open([pullRequestRule(branchPr), { url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: true, plan } }], false);
			await expect(view().getByTestId('deploy-transfer')).toHaveText('1 Änderung mit Beispiel Test synchronisieren, 1 Änderung holen (Pull Request)');
			await markRow('about.php');
			await markRow('kontakt.php');
			await mark('deploy-action-bar');
			await snap('gemischt-auswahl');
			await view().getByTestId('deploy-transfer').click();
			await unmark();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
			await expect(view().getByTestId('deploy-approval')).toBeVisible();
			await mark('deploy-branch-result');
			await mark('deploy-approval');
			await snap('gemischt-rueckfrage');

			// 4b. The upload cannot be prepared: the pull request is there all the same, both said plainly.
			await open([pullRequestRule(branchPr), { url: `/v1/deploy-targets/${targetID}/plans`, method: 'POST', json: { ok: false, code: 'deploy_unreachable' } }], false);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
			await expect(view().getByTestId('deploy-transfer-error')).toBeVisible();
			await mark('deploy-branch-result');
			await mark('deploy-transfer-error');
			await snap('gemischt-upload-fehler');

			// 5. The switch in the target settings, on and off (not saved here).
			await page.goto(route);
			await view().getByTestId('deploy-tab-manage').click();
			const dialog = page.getByTestId('deploy-targets-dialog');
			await dialog.locator(`[data-testid="deploy-target"][data-target-id="${targetID}"]`).getByTestId('deploy-edit').click();
			const box = dialog.getByTestId('deploy-form').getByRole('checkbox', { name: /Prüfkarte/ });
			await expect(box).toBeChecked();
			await box.scrollIntoViewIfNeeded();
			await dialog.getByTestId('deploy-form-fetch').evaluate(frame);
			await snap('schalter-an');
			await box.click();
			await expect(box).not.toBeChecked();
			await snap('schalter-aus');
			await page.keyboard.press('Escape');

			// 6. Switch off: a pull request without a review card.
			await setSwitch(false);
			await open([pullRequestRule(branchPr)]);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12 mit about.php');
			await expect(view().getByRole('link', { name: 'Prüfkarte ansehen' })).toHaveCount(0);
			await expect(view().getByTestId('deploy-branch-no-card')).toBeVisible();
			await mark('deploy-branch-result');
			await snap('ergebnis-schalter-aus');
			await setSwitch(true);

			// 7. GitHub is not set up in Todolino: what it is, what to do, fetching switched off.
			await open([pullRequestRule({ ok: false, code: 'deploy_github_not_configured' })]);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-github-off')).toContainText('Was tun:');
			await expect(view().getByTestId('deploy-transfer')).toBeDisabled();
			await mark('deploy-github-off');
			await view().getByTestId('deploy-github-off').scrollIntoViewIfNeeded();
			await snap('github-fehler');

			// 7b. Fetching takes a moment: the button says what is happening.
			await open([{ ...pullRequestRule(branchPr), delayMs: 4000 }]);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-transfer')).toHaveText('Lege Branch an …');
			await mark('deploy-action-bar');
			await snap('creating-branch');
			await expect(view().getByTestId('deploy-branch-result')).toBeVisible({ timeout: 15000 });

			// 7c. Later or after a reload: the server still knows the pull request.
			const held = displayFiles.map((f) => (f.path === 'about.php' ? { ...f, pullRequest: { number: 12, url: branchPr.pullRequest.url } } : f));
			await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared(held) }]);
			await page.reload();
			await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #12');
			await markRow('about.php');
			await snap('nach-neuladen');

			// 7c''. Abnahme R4, Nit 3: "← Erneut holen" while the pull request is still open: a neutral notice, nothing new.
			await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared(held) },
				pullRequestRule({ ok: false, code: 'deploy_pull_already_open', pullRequest: { number: 12, url: branchPr.pullRequest.url } })]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('about.php').getByTestId('deploy-action-fetch').click();
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-pull-already-open')).toBeVisible();
			await mark('deploy-pull-already-open');
			await markRow('about.php');
			await snap('bereits-offen');
			await unmark();

			// 7c'. Abnahme R3, Befund 3: the pull request was closed without merging, "← Erneut holen" opens a new one.
			const reopened = { ...branchPr, branch: 'server/beispiel-test-2026-12-04-2', pullRequest: { number: 13, url: 'https://github.com/acme/example-site/pull/13' } };
			await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: compared(held) }, pullRequestRule(reopened)]);
			await page.goto(route);
			await row('kontakt.php').getByTestId('deploy-action-skip').click();
			await row('about.php').getByTestId('deploy-action-fetch').click();
			await expect(row('about.php').getByTestId('deploy-action-fetch')).toHaveAttribute('aria-pressed', 'true');
			await expect(row('about.php').getByTestId('deploy-action-chosen')).toHaveText('← Erneut holen');
			await markRow('about.php');
			await mark('deploy-action-bar');
			await snap('erneut-holen');
			await view().getByTestId('deploy-transfer').click();
			await unmark();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #13');
			await expect(row('about.php').getByTestId('deploy-in-pr')).toHaveText('Im Pull Request #13');
			await mark('deploy-branch-result');
			await markRow('about.php');
			await snap('nach-erneut-holen');

			// 7d. On another branch: Holen is explained instead of missing.
			await mockServer([{ url: `/v1/deploy-targets/${targetID}/compare`, json: { ...compared(), source: { ...compared().source, ref: 'feature', onDefaultBranch: false } } }]);
			await page.goto(route);
			await expect(view().getByTestId('deploy-fetch-default-only')).toBeVisible();
			await mark('deploy-fetch-default-only');
			await snap('anderer-branch');

			// 8. The handover to the connection fails: the card exists, the result says so.
			await open([pullRequestRule(branchPr), { url: '/assignee-connection', method: 'PUT', status: 500, json: { error: true, reason: 'internal' } }]);
			await view().getByTestId('deploy-transfer').click();
			await expect(view().getByTestId('deploy-branch-connection')).toHaveText(/nicht an die Verbindung „Claude Code \(Agent\)“ übergeben/);
			await expect(view().getByTestId('deploy-branch-retry-connection')).toHaveText('Erneut an „Claude Code (Agent)“ übergeben');
			await mark('deploy-branch-result');
			await snap('uebergabe-fehlgeschlagen');
			// Abnahme R3, Nit 5: the retry fails as well, the result says so and names the way.
			await view().getByTestId('deploy-branch-retry-connection').click();
			await expect(view().getByTestId('deploy-branch-retry-failed')).toBeVisible();
			await snap('uebergabe-erneut-fehlgeschlagen');
		}
	}
	// Without a connection that may work on cards the card stays open, and the result names the next step (card E2B2427B).
	const removed = await page.request.delete(`/oauth/grants/${agent.grantID}`, { ...json, data: {} });
	expect(removed.ok(), await removed.text()).toBe(true);
	for ([width, mode] of [[1280, 'light'], [1280, 'dark'], [390, 'light'], [390, 'dark']] as const) {
		await page.setViewportSize({ width, height: width < 600 ? 1100 : 860 });
		await page.goto(route);
		await scheme(mode);
		await open([pullRequestRule(branchPr)]);
		await view().getByTestId('deploy-transfer').click();
		await expect(view().getByTestId('deploy-branch-connection')).toHaveText('Die Prüfkarte bleibt offen. Nächster Schritt: den Pull Request prüfen und bei GitHub zusammenführen.');
		await mark('deploy-branch-result');
		await view().getByTestId('deploy-branch-result').scrollIntoViewIfNeeded();
		await snap('holen-pruefkarte-ohne-verbindung');
	}
});
