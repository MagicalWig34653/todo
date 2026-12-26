import { expect, request, test, type APIRequestContext, type Locator, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';
import { connect, mcp } from './support/oauth';
import { inProjectMenu } from './support/project';

// What somebody with the role "Lesen" sees (ADR 0055, card 837D3736): runs, pipeline, who has access and the deploy target,
// but no secrets and no controls. Needs a fresh backend database:
//   scripts/web-check.sh visibility
// Pictures only with VISIBILITY_SHOTS=<dir>. The runner is played through the real runner API; all data is invented.
test.describe.configure({ mode: 'serial', timeout: 180_000 });

const SHOTS = process.env.VISIBILITY_SHOTS;
const SIZES = { desktop: { width: 1280, height: 800 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
const json = { headers: { 'Content-Type': 'application/json' } };
const SECRET = 'hunter2-geheim-4711';
const DEPLOY_PASSWORD = 'sftp-Geheim-41d9';

let owner: Page;
let reader: Page;
let runner: APIRequestContext;
let runnerToken = '';
let readerID = '';
const ids = { garden: '', house: '', roof: '', plan: '', hidden: '' };
/** Every answer of the server the reader's browser received. */
const received: string[] = [];

async function call<T>(on: Page, method: 'post' | 'put' | 'get', path: string, data?: unknown): Promise<T> {
	const r = method === 'get' ? await on.request.get(path) : await on.request[method](path, { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${path}: ${await r.text()}`).toBeTruthy();
	const text = await r.text();
	return (text ? JSON.parse(text) : null) as T;
}
const id = async (on: Page, path: string, data: unknown) => (await call<{ id: string }>(on, 'post', path, data)).id;

async function runnerPost<T>(path: string, data: unknown = {}): Promise<T> {
	const r = await runner.post(path, { headers: { Authorization: `Bearer ${runnerToken}`, 'Content-Type': 'application/json' }, data });
	expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}

/** One picture per size and colour scheme with `subject` in view, without sideways scrolling. */
async function shoot(name: string, subject: Locator) {
	const page = reader;
	for (const [device, size] of Object.entries(SIZES)) {
		await page.setViewportSize(size);
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} ${device}`).toBeLessThanOrEqual(0);
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			// Colours fade on the switch: a picture taken at once shows unreadable half-states.
			if (SHOTS) await page.waitForTimeout(600);
			await subject.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${device}-${scheme}.png`, animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(SIZES.desktop);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	owner = await signedInPage(browser, 'Anna Berger');
	const { token } = await call<{ token: string }>(owner, 'post', '/v1/invitations');
	reader = await signedInPage(browser, 'Ben Sommer', token);
	readerID = (await call<{ id: string }>(reader, 'get', '/v1/me')).id;

	// Ben reads "Gartenhaus" as an inherited share, a team has a direct one, a connection of Anna reaches it too.
	ids.garden = await id(owner, '/v1/projects', { name: 'Garten' });
	ids.house = await id(owner, '/v1/projects', { name: 'Gartenhaus', parentID: ids.garden });
	ids.hidden = await id(owner, '/v1/projects', { name: 'Steuererklärung' });
	await call(owner, 'put', `/v1/projects/${ids.garden}/grants`, { principalType: 'person', principalID: readerID, role: 'read' });
	const team = await id(owner, '/v1/teams', { name: 'Handwerker' });
	await call(owner, 'put', `/v1/projects/${ids.house}/grants`, { principalType: 'team', principalID: team, role: 'edit' });

	const use = test.info().project.use;
	runner = await request.newContext({ baseURL: use.baseURL, ignoreHTTPSErrors: use.ignoreHTTPSErrors ?? false });
	const pairing = await call<{ deviceID: string; code: string }>(owner, 'post', '/v1/agents/devices', { label: 'Mac Studio' });
	const paired = await runner.post('/v1/runner/pair', { ...json, data: { code: pairing.code } });
	runnerToken = ((await paired.json()) as { token: string }).token;
	const bind = (projectID: string, label: string) =>
		id(owner, '/v1/agents/bindings', { projectID, deviceID: pairing.deviceID, repositoryKey: crypto.randomUUID(), label });
	const binding = await bind(ids.house, 'gartenhaus');
	const hiddenBinding = await bind(ids.hidden, 'steuer');

	const queue = async (projectID: string, title: string, bindingID: string) => {
		const task = await call<{ id: string; version: number }>(owner, 'post', '/v1/tasks', { projectID, title });
		const job = await id(owner, '/v1/agents/jobs', {
			id: crypto.randomUUID(), taskID: task.id, bindingID, taskRevision: task.version, mode: 'implement', scope: `Bitte umsetzen, password=${SECRET}`
		});
		return { task: task.id, job };
	};
	type Run = { id: string; generation: number };
	const work = async (job: string, progress: string, query = '') => {
		const run = await runnerPost<Run>(`/v1/runner/jobs/${job}/claim${query}`);
		await runnerPost(`/v1/runner/runs/${run.id}/progress`, { generation: run.generation, progress });
		return run;
	};
	await work((await queue(ids.hidden, 'Belege sortieren', hiddenBinding)).job, 'Belege gelesen');
	// One finished run, one at work, one waiting for the Mac.
	const done = await queue(ids.house, 'Fundament prüfen', binding);
	const doneRun = await work(done.job, 'Alle Risse vermessen');
	await runnerPost(`/v1/runner/runs/${doneRun.id}/submit`, { generation: doneRun.generation, result: { summary: 'Fundament ist trocken', references: [], checks: [], limitations: [] } });
	await call(owner, 'post', `/v1/agents/jobs/${done.job}/review`, { decision: 'accept' });
	const roof = await queue(ids.house, 'Dach abdichten', binding);
	await work(roof.job, `Schritt 2 von 3: Dachpappe berechnet, password=${SECRET}`);
	ids.roof = roof.task;
	await queue(ids.house, 'Farbe für die Tür auswählen', binding);

	// Another card goes through the pipeline: the plan is approved, the developer step is at work.
	ids.plan = await id(owner, '/v1/tasks', { projectID: ids.house, title: 'Regenrinne anbringen' });
	await call(owner, 'put', `/v1/tasks/${ids.plan}/plan`, { body: '## Ziel\nRegenrinne an der Südseite.\n\n1. Maße nehmen\n2. Halter setzen' });
	await call(owner, 'post', `/v1/tasks/${ids.plan}/plan/decision`, { decision: 'approve', version: 1 });

	await call(owner, 'post', `/v1/tasks/${ids.plan}/pipeline/execution`, { id: crypto.randomUUID(), bindingID: await bind(ids.house, 'gartenhaus-pipeline') });
	const waiting = await runner.get('/v1/runner/jobs?pipeline=1', { headers: { Authorization: `Bearer ${runnerToken}` } });
	const step = ((await waiting.json()) as { id: string; taskID: string }[]).find((j) => j.taskID === ids.plan);
	expect(step, 'job of the pipeline').toBeTruthy();
	await work(step!.id, `Halter 3 von 8 gesetzt, password=${SECRET}`, '?pipeline=1');

	await call(owner, 'post', `/v1/projects/${ids.house}/deploy-targets`, {
		name: 'Webseite', stage: 'test', protocol: 'sftp', host: '203.0.113.10', port: 2222, basePath: 'htdocs/gartenhaus', username: 'garten-upload', password: DEPLOY_PASSWORD
	});
	await connect(owner, 'Claude Code', [ids.house]);

	reader.on('response', async (r) => {
		if (!new URL(r.url()).pathname.startsWith('/v1/')) return;
		received.push(await r.text().catch(() => ''));
	});
	await reader.setViewportSize(SIZES.desktop);
});
test.afterAll(async () => {
	await runner?.dispose();
	await owner?.context().close();
	await reader?.context().close();
});

test('a reader sees the running agents with their progress, but cannot stop them', async () => {
	await reader.goto('/settings/agents');
	const job = reader.getByTestId('job').filter({ hasText: 'Dach abdichten' });
	await expect(job).toContainText('Schritt 2 von 3');
	await expect(job.getByTestId('job-state')).toHaveText('Läuft');
	await expect(job.getByTestId('job-stop')).toHaveCount(0);
	// Not shared with Ben: neither the card nor the run.
	await expect(reader.getByTestId('job-list')).not.toContainText('Belege sortieren');
	await expect(reader.getByTestId('job').filter({ hasText: 'Farbe für die Tür' }).getByTestId('job-state')).toHaveText('Wartet');
	await expect(reader.getByTestId('job').filter({ hasText: 'Fundament prüfen' })).toHaveAttribute('data-state', 'succeeded');
	await shoot('1-runs', reader.getByTestId('job-list'));
	// The owner still can.
	await owner.goto('/settings/agents');
	await expect(owner.getByTestId('job').filter({ hasText: 'Dach abdichten' }).getByTestId('job-stop')).toBeVisible();
});

test('the card shows its run and its pipeline to a reader', async () => {
	await reader.goto(`/project/${ids.house}?card=task:${ids.roof}&tab=tech`);
	const card = reader.getByTestId('card-dialog');
	await expect(card.getByTestId('card-run')).toContainText('Schritt 2 von 3');
	await shoot('2-card-run', card.getByTestId('card-runs'));
	await reader.goto(`/project/${ids.house}?card=task:${ids.plan}&tab=tech`);
	await expect(card.getByTestId('pipeline-plan')).toContainText('Regenrinne an der Südseite');
	await expect(card.getByTestId('pipeline-step-live')).toContainText('Halter 3 von 8 gesetzt');
	await expect(card.getByTestId('pipeline-execution-state')).toHaveText('Läuft');
	await expect(card.getByTestId('pipeline-step').first()).toBeVisible();
	for (const control of ['pipeline-execution-stop', 'pipeline-execution-start-button']) await expect(card.getByTestId(control)).toHaveCount(0);
	await shoot('3-card-pipeline', card.getByTestId('pipeline-step-live'));
});

test('a reader sees who has access and where it comes from, but cannot change it', async () => {
	await reader.goto(`/project/${ids.house}`);
	await (await inProjectMenu(reader, 'share-open')).click();
	const dialog = reader.getByTestId('share-dialog');
	await expect(dialog).toContainText('Wer hat Zugriff');
	await expect(dialog.getByTestId('owner-row')).toContainText('Anna Berger');
	const team = dialog.getByTestId('grant').filter({ hasText: 'Handwerker' });
	await expect(team.getByTestId('grant-role-static')).toHaveText('Bearbeiten');
	const own = dialog.getByTestId('grant-inherited').filter({ hasText: 'Ben Sommer' });
	await expect(own).toContainText('geerbt von');
	await expect(own.getByTestId('grant-parent-link')).toHaveText(/Garten/);
	await expect(own.getByTestId('grant-role-static')).toHaveText('Lesen');
	const connection = dialog.getByTestId('mcp-connection');
	await expect(connection).toContainText('Claude Code');
	await expect(connection).toContainText('Anna Berger');
	for (const control of ['grant-role', 'grant-remove', 'mcp-remove']) await expect(dialog.getByTestId(control)).toHaveCount(0);
	await expect(dialog.getByTestId('no-manage')).toBeVisible();
	await shoot('4-access', dialog.getByTestId('owner-row'));
});

test('a reader and their connection see the deploy target, never the password', async () => {
	await reader.goto(`/project/${ids.house}`);
	await (await inProjectMenu(reader, 'deploy-targets-open')).click();
	const dialog = reader.getByTestId('deploy-targets-dialog');
	await expect(dialog).toContainText('203.0.113.10');
	await expect(dialog).toContainText('garten-upload');
	await shoot('5-deploy-target', dialog.getByTestId('deploy-target'));

	const own = await connect(reader, 'Bens Agent', [ids.house], 'projects:read tasks:read runs:read sharing:read');
	const api = await request.newContext({ baseURL: test.info().project.use.baseURL });
	try {
		const answers = [
			await mcp(api, own.token, 'list_deploy_targets', { projectID: ids.house }),
			await mcp(api, own.token, 'list_agent_jobs', { projectID: ids.house }),
			await mcp(api, own.token, 'list_project_grants', { projectID: ids.house, includeInherited: true }),
			await mcp(api, own.token, 'list_project_connections', { projectID: ids.house })
		].map((a) => JSON.stringify(a));
		expect(answers[0]).toContain('203.0.113.10');
		expect(answers[1]).toContain('Schritt 2 von 3');
		expect(answers[2]).toContain('Handwerker');
		expect(answers[3]).toContain('Claude Code');
		for (const secret of [SECRET, DEPLOY_PASSWORD]) expect(answers.join()).not.toContain(secret);
	} finally {
		await api.dispose();
	}
});

test('no secret ever reached the browser, and the other project stays invisible', async () => {
	expect(received.length).toBeGreaterThan(0);
	const all = received.join('\n');
	expect(all).toContain('Schritt 2 von 3');
	for (const secret of [SECRET, DEPLOY_PASSWORD, 'Belege sortieren', 'Steuererklärung']) expect(all).not.toContain(secret);
	for (const path of ['grants?inherited=true', 'connections', 'deploy-targets']) {
		expect((await reader.request.get(`/v1/projects/${ids.hidden}/${path}`)).status(), path).toBe(404);
	}
	expect((await reader.request.get(`/v1/agents/jobs?projectID=${ids.hidden}`)).status()).toBe(404);
});
