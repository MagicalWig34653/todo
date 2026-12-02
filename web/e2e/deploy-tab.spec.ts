import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installMocks, sentBodies, setMocks, type MockRule } from './support/fetchMock';
import { signedInPage } from './support/session';

// Card E3A96243: "Deploy" is the third tab of a project next to "Aufgaben" and "Überblick", visible only when the project has a
// deploy target. It lists the files of the compare (repo ↔ server) and opens one file side by side. No upload happens here; the
// server answers (GitHub, compare, diff) are simulated, so the spec also runs without an SFTP server and in Firefox and WebKit.
// Needs a fresh backend database. Run on its own: npx playwright test e2e/deploy-tab.spec.ts --project=chromium (webkit, firefox).
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/deploy-reiter');
test.describe.configure({ mode: 'serial' });
let page: Page;
let project = { id: '', name: 'Reiter Projekt' };
let targetID = '';
const json = { headers: { 'Content-Type': 'application/json' } };
const commit = '0123456789abcdef0123456789abcdef01234567';
const about = { repoText: '<?php\necho "neu";\necho "Kontakt";\n', serverText: '<?php\necho "alt";\necho "Kontakt";\n' };

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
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
async function mockServer(extra: MockRule[] = []) {
	const base = `/v1/deploy-targets/${targetID}`;
	await setMocks(page, [
		...extra,
		{ url: `${base}/github`, json: { ok: true, repositories: ['acme/kubus'], repository: 'acme/kubus', defaultBranch: 'main', branches: ['main'], more: false } },
		{
			url: `${base}/compare`,
			json: {
				ok: true,
				source: { repository: 'acme/kubus', ref: 'main', commit, defaultBranch: 'main', onDefaultBranch: true, committedAt: '2026-11-29T10:30:00Z' },
				summary: { same: 1, new: 1, changed: 1, serverOnly: 1, unverified: 0 },
				files: [
					{ path: 'index.php', serverPath: 'index.php', status: 'same', repoSize: 3, serverSize: 3 },
					{ path: 'about.php', serverPath: 'about.php', status: 'changed', repoSize: 33, serverSize: 33 },
					{ path: 'kontakt.php', serverPath: 'kontakt.php', status: 'new', repoSize: 14 },
					{ path: '', serverPath: 'designer.html', status: 'serverOnly', serverSize: 20 }
				]
			}
		},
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

test('without a deploy target there is no Deploy tab', async () => {
	await page.goto(`/project/${project.id}`);
	await expect(page.getByTestId('task-heading')).toHaveText(project.name);
	// Classic project without target: a plain task list, no tabs at all.
	await expect(tabs()).toHaveCount(0);
	await setMode('management');
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Überblick']);
	await expect(deployTab()).toHaveCount(0);
});

test('with a target the Deploy tab is the third tab, lists the compare and opens a file side by side', async () => {
	const made = await page.request.post(`/v1/projects/${project.id}/deploy-targets`, {
		...json,
		data: { name: 'Kubus Test', stage: 'test', protocol: 'sftp', host: '203.0.113.10', basePath: 'site', username: 'deploy', password: 'tab-Geheim-9931' }
	});
	expect(made.status(), await made.text()).toBe(201);
	targetID = ((await made.json()) as { id: string }).id;
	await mockServer();

	await page.goto(`/project/${project.id}`);
	await expect(deployTab()).toBeVisible();
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Deploy']);
	await deployTab().click();
	await expect(deployTab()).toHaveAttribute('aria-selected', 'true');
	await expect(page).toHaveURL(new RegExp(`/project/${project.id}/deploy$`));

	// One target: it is chosen. The compare starts by itself; equal files stay hidden until asked for.
	await expect(view().getByTestId('deploy-tab-target')).toHaveText('Kubus Test');
	await expect(view().getByTestId('deploy-sync-source')).toHaveText('Verglichen mit acme/kubus, Branch main, Commit 0123456');
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await expect(view().getByTestId('deploy-sync-file').filter({ hasText: 'about.php' })).toHaveAttribute('data-status', 'changed');
	await expect(view().getByTestId('deploy-sync-file').filter({ hasText: 'kontakt.php' })).toHaveAttribute('data-status', 'new');
	await expect(view().getByTestId('deploy-sync-file').filter({ hasText: 'designer.html' })).toHaveAttribute('data-status', 'serverOnly');
	// This is the tab, not the dialog: no way back to a list of targets.
	await expect(page.getByTestId('deploy-targets-dialog')).toHaveCount(0);

	// A click on a file shows the difference side by side.
	await view().getByTestId('deploy-sync-file').filter({ hasText: 'about.php' }).getByTestId('deploy-sync-open').click();
	const diff = view().getByTestId('deploy-diff');
	await expect(diff.getByTestId('deploy-diff-count')).toHaveText('Unterschiede: 1');
	await expect(diff.getByTestId('deploy-diff-row').filter({ hasText: 'neu' })).toHaveAttribute('data-kind', 'changed');
	await expect(diff.getByTestId('deploy-diff-row').filter({ hasText: 'alt' })).toHaveAttribute('data-kind', 'changed');
});

test('a classic project with a target gets the tabs Aufgaben and Deploy, without Überblick', async () => {
	await page.goto(`/project/${project.id}`);
	await setMode('classic');
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Deploy']);
	await setMode('management');
	await expect(tabs().getByRole('tab')).toHaveText(['Aufgaben', 'Überblick', 'Deploy']);
});

test('the tab is a route, survives a reload and the other tabs still work', async () => {
	await page.goto(`/project/${project.id}/deploy`);
	await expect(deployTab()).toHaveAttribute('aria-selected', 'true');
	await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
	await page.getByTestId('project-tab-overview').click();
	await expect(view()).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/project/${project.id}/overview$`));
	await page.getByTestId('project-tab-tasks').click();
	await expect(page.getByTestId('project-content')).toBeVisible();
	await expect(view()).toHaveCount(0);
});

// Card D784060E: pick files "nur auf dem Server" / "verschieden", "In Branch holen" opens a branch and a pull request (GitHub is
// simulated: it needs the operator's GitHub App), and a review card follows when the switch is on (the real backend creates it).
const branchPr = {
	ok: true,
	branch: 'server/kubus-test-2026-12-02',
	pullRequest: { number: 12, url: 'https://github.com/acme/kubus/pull/12' },
	files: [
		{ path: 'about.php', serverPath: 'about.php', status: 'changed' },
		{ path: 'designer.html', serverPath: 'designer.html', status: 'serverOnly' }
	]
};
const pullRequestRule = (json: unknown): MockRule => ({ url: `/v1/deploy-targets/${targetID}/pull-request`, method: 'POST', record: true, json });
const reviewCards = async () => {
	const r = await page.request.get(`/v1/tasks?projectID=${project.id}`);
	expect(r.ok()).toBeTruthy();
	const body = (await r.json()) as { id: string; title: string; description?: string }[] | { items: { id: string; title: string; description?: string }[] };
	return (Array.isArray(body) ? body : body.items).filter((x) => x.title === 'Server-Änderungen prüfen: Kubus Test');
};

test('pick server changes, fetch them into a branch and get a review card', async () => {
	await mockServer([pullRequestRule(branchPr)]);
	await page.setViewportSize({ width: 1280, height: 1100 });
	await page.goto(`/project/${project.id}/deploy`);
	const rows = view().getByTestId('deploy-sync-file');
	await expect(rows).toHaveCount(3);
	// Only "verschieden" and "nur auf dem Server" can be picked; a new file (only in the repo) cannot.
	await expect(rows.filter({ hasText: 'about.php' }).getByTestId('deploy-branch-pick')).toBeVisible();
	await expect(rows.filter({ hasText: 'designer.html' }).getByTestId('deploy-branch-pick')).toBeVisible();
	await expect(rows.filter({ hasText: 'kontakt.php' }).getByTestId('deploy-branch-pick')).toHaveCount(0);
	const bar = view().getByTestId('deploy-branch-bar');
	await expect(bar.getByTestId('deploy-branch-selection')).toHaveText('Nichts ausgewählt');
	await expect(bar.getByTestId('deploy-branch-run')).toBeDisabled();
	// The card is wanted unless the person says no.
	await expect(bar.getByTestId('deploy-branch-card')).toBeChecked();

	await rows.filter({ hasText: 'about.php' }).getByTestId('deploy-branch-pick').check();
	await rows.filter({ hasText: 'designer.html' }).getByTestId('deploy-branch-pick').check();
	await expect(bar.getByTestId('deploy-branch-selection')).toHaveText('2 Dateien ausgewählt');
	await bar.getByTestId('deploy-branch-run').click();

	const result = view().getByTestId('deploy-branch-result');
	await expect(result).toContainText('Pull Request #12');
	await expect(result).toContainText('server/kubus-test-2026-12-02');
	await expect(result.getByRole('link', { name: 'Pull Request ansehen' })).toHaveAttribute('href', 'https://github.com/acme/kubus/pull/12');
	await expect(result.getByTestId('deploy-branch-card-link')).toBeVisible();
	// The picked files are done: not fetched a second time.
	await expect(bar.getByTestId('deploy-branch-selection')).toHaveText('Nichts ausgewählt');

	// Exactly the picked repo paths went to the server (the file only on the server by its server path).
	expect(await sentBodies(page, '/pull-request')).toEqual([{ repository: 'acme/kubus', paths: ['about.php', 'designer.html'] }]);
	// The real backend holds the card, with branch, pull request and files, and without anything of the server login.
	const cards = await reviewCards();
	expect(cards).toHaveLength(1);
	expect(cards[0].description).toContain('https://github.com/acme/kubus/pull/12');
	expect(cards[0].description).toContain('server/kubus-test-2026-12-02');
	expect(cards[0].description).toContain('designer.html');
	expect(cards[0].description).not.toContain('tab-Geheim-9931');
	expect(cards[0].description).not.toContain('203.0.113.10');
});

test('with the switch off no card is created', async () => {
	await mockServer([pullRequestRule({ ...branchPr, pullRequest: { number: 13, url: 'https://github.com/acme/kubus/pull/13' } })]);
	await page.goto(`/project/${project.id}/deploy`);
	const bar = view().getByTestId('deploy-branch-bar');
	await view().getByTestId('deploy-sync-file').filter({ hasText: 'designer.html' }).getByTestId('deploy-branch-pick').check();
	await bar.getByTestId('deploy-branch-card').uncheck();
	await bar.getByTestId('deploy-branch-run').click();
	await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #13');
	await expect(view().getByTestId('deploy-branch-card-link')).toHaveCount(0);
	expect(await reviewCards()).toHaveLength(1);
});

test('a refusal by GitHub is shown and creates no card', async () => {
	await mockServer([pullRequestRule({ ok: false, code: 'deploy_github_not_configured' })]);
	await page.goto(`/project/${project.id}/deploy`);
	await view().getByTestId('deploy-sync-file').filter({ hasText: 'about.php' }).getByTestId('deploy-branch-pick').check();
	await view().getByTestId('deploy-branch-run').click();
	await expect(view().getByTestId('deploy-branch-error')).toBeVisible();
	await expect(view().getByTestId('deploy-branch-result')).toHaveCount(0);
	expect(await reviewCards()).toHaveLength(1);
});

for (const width of [320, 390, 1280]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`${width} px, ${mode}: picking and the result fit the screen`, async () => {
			await mockServer([pullRequestRule(branchPr)]);
			await page.setViewportSize({ width, height: width === 1280 ? 1100 : 1800 });
			await page.goto(`/project/${project.id}/deploy`);
			// Loaded before the reload of `scheme` (Firefox aborts a reload that meets a page still loading: NS_BINDING_ABORTED).
			const rows = view().getByTestId('deploy-sync-file');
			await expect(rows).toHaveCount(3);
			await scheme(mode);
			await expect(rows).toHaveCount(3);
			const name = `${width}-${mode === 'light' ? 'hell' : 'dunkel'}`;
			await rows.filter({ hasText: 'about.php' }).getByTestId('deploy-branch-pick').check();
			await rows.filter({ hasText: 'designer.html' }).getByTestId('deploy-branch-pick').check();
			await expect(view().getByTestId('deploy-branch-selection')).toHaveText('2 Dateien ausgewählt');
			await expect(rows.filter({ hasText: 'about.php' }).getByTestId('deploy-branch-pick')).toBeChecked();
			await expect(rows.filter({ hasText: 'designer.html' }).getByTestId('deploy-branch-pick')).toBeChecked();
			await noOverflow(`${width} px ${mode} picked`);
			// The check mark fades in (transition): wait for it, or the picture shows the box half empty.
			await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
			if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/branch-auswahl-${name}.png`, fullPage: false });
			await view().getByTestId('deploy-branch-run').click();
			await expect(view().getByTestId('deploy-branch-result')).toContainText('Pull Request #12');
			await noOverflow(`${width} px ${mode} result`);
			if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/branch-ergebnis-${name}.png`, fullPage: false });
		});
	}
}

for (const width of [320, 390, 1280]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`${width} px, ${mode}: list and file view fit the screen`, async () => {
			// Tall enough that the whole tab is in one picture (no scrolling, so fixed bars appear once).
			await page.setViewportSize({ width, height: width === 1280 ? 1100 : 1700 });
			await page.goto(`/project/${project.id}/deploy`);
			await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
			await scheme(mode);
			await expect(view().getByTestId('deploy-sync-file')).toHaveCount(3);
			await noOverflow(`${width} px ${mode} list`);
			const name = `${width}-${mode === 'light' ? 'hell' : 'dunkel'}`;
			if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/liste-${name}.png`, fullPage: false });
			await view().getByTestId('deploy-sync-file').filter({ hasText: 'about.php' }).getByTestId('deploy-sync-open').click();
			await expect(view().getByTestId('deploy-diff-count')).toHaveText('Unterschiede: 1');
			await noOverflow(`${width} px ${mode} diff`);
			if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/vergleich-${name}.png`, fullPage: false });
		});
	}
}
