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
let commenter: Page;
let editor: Page;
let runner: APIRequestContext;
let runnerToken = '';
let readerID = '';
const ids = { garden: '', house: '', roof: '', plan: '', hidden: '', colour: '', shop: '', window: '', floor: '', quiet: '' };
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
async function shoot(name: string, subject: Locator, page = reader, devices = Object.keys(SIZES) as (keyof typeof SIZES)[]) {
	for (const device of devices) {
		const size = SIZES[device];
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

	// Runs that wait for people: Clara may comment, Emil may edit.
	const join = async (name: string, role: string) => {
		const page = await signedInPage(browser, name, (await call<{ token: string }>(owner, 'post', '/v1/invitations')).token);
		await page.setViewportSize(SIZES.desktop);
		await call(owner, 'put', `/v1/projects/${ids.house}/grants`, { principalType: 'person', principalID: (await call<{ id: string }>(page, 'get', '/v1/me')).id, role });
		return page;
	};
	commenter = await join('Clara Winter', 'comment');
	editor = await join('Emil Vogt', 'edit');
	const asks = async (title: string, prompt: string, options: string[]) => {
		const q = await queue(ids.house, title, await bind(ids.house, title));
		const run = await work(q.job, 'Vorarbeiten erledigt');
		await runnerPost(`/v1/runner/runs/${run.id}/question`, { generation: run.generation, prompt, options });
		return q.task;
	};
	ids.colour = await asks('Zaun streichen', 'Welche Farbe soll der Zaun bekommen?', ['Schwedenrot', 'Moosgrün']);
	ids.shop = await asks('Holz bestellen', 'Mit welchem Zugang soll ich bestellen?', [`Kundenkonto, password=${SECRET}`, 'Als Gast']);
	const submits = async (title: string, summary: string) => {
		const q = await queue(ids.house, title, await bind(ids.house, title));
		const run = await work(q.job, 'Fertig');
		await runnerPost(`/v1/runner/runs/${run.id}/submit`, { generation: run.generation, result: { summary, references: [], checks: [], limitations: [] } });
		return q.task;
	};
	ids.window = await submits('Fenster ausmessen', 'Beide Fenster sind ausgemessen: 80 mal 120 cm.');
	ids.floor = await submits('Boden verlegen', 'Der Boden ist verlegt, die Leisten fehlen noch.');
	ids.quiet = await id(owner, '/v1/tasks', { projectID: ids.house, title: 'Regal aufbauen' });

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
	for (const page of [reader, commenter, editor]) await page?.context().close();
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

const cardOf = (page: Page) => page.getByTestId('card-dialog');
const openCard = (page: Page, task: string, tab = '') => page.goto(`/project/${ids.house}?card=task:${task}${tab && `&tab=${tab}`}`);
const TWO = ['desktop', 'phone'] as ('desktop' | 'phone')[];

test('the role "Kommentieren" answers a question of a run, but does not hand it over or decide the review', async () => {
	// A reader only sees the question.
	await openCard(reader, ids.colour);
	await expect(cardOf(reader).getByTestId('question-prompt')).toContainText('Welche Farbe');
	await expect(cardOf(reader).getByTestId('question-choices')).toContainText('Moosgrün');
	await expect(cardOf(reader).getByTestId('question-locked')).toHaveText('Dafür brauchst du Kommentieren. Du hast Lesen. Anna Berger verwaltet das Projekt.');
	await expect(cardOf(reader).getByTestId('question-option')).toHaveCount(0);
	await expect(cardOf(reader).getByTestId('question-answer')).toHaveCount(0);
	await shoot('6-question-reader', cardOf(reader).getByTestId('question-prompt'), reader, TWO);
	await openCard(reader, ids.shop);
	await expect(cardOf(reader).getByTestId('question-prompt')).toContainText('Mit welchem Zugang');

	await openCard(commenter, ids.window);
	await expect(cardOf(commenter).getByTestId('review-summary')).toContainText('80 mal 120 cm');
	await expect(cardOf(commenter).getByTestId('review-accept')).toHaveCount(0);
	await expect(cardOf(commenter).getByTestId('review-locked')).toHaveText('Zum Entscheiden brauchst du Bearbeiten. Du hast Kommentieren. Anna Berger verwaltet das Projekt.');

	await openCard(commenter, ids.shop);
	await expect(cardOf(commenter).getByTestId('question-option')).toHaveText([/Kundenkonto, password=\[gefiltert\]/, /Als Gast/]);
	await shoot('24-question-masked-choice', cardOf(commenter).getByTestId('question-prompt'), commenter, TWO);

	await openCard(commenter, ids.colour);
	const option = cardOf(commenter).getByTestId('question-option').filter({ hasText: 'Moosgrün' });
	await expect(option).toBeVisible();
	await expect(cardOf(commenter).getByRole('button', { name: 'Jemand anderem geben' })).toHaveCount(0);
	await shoot('7-question-comment', cardOf(commenter).getByTestId('question-prompt'), commenter, TWO);
	await option.click();
	const question = async () => (await call<{ questions: { state: string; answer?: string }[] }>(owner, 'get', `/v1/tasks/${ids.colour}/context`)).questions[0];
	await expect.poll(question).toMatchObject({ state: 'answered', answer: 'Moosgrün' });
	await openCard(commenter, ids.colour, 'history');
	await expect(cardOf(commenter).getByTestId('card-tabpanel')).toContainText('Moosgrün');
	await shoot('8-question-answered', cardOf(commenter).getByText('Moosgrün').first(), commenter, TWO);
});

test('the role "Bearbeiten" hands over a question and a review of a run and decides a review', async () => {
	const handOver = async (name: string) => {
		await cardOf(editor).getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
		const people = cardOf(editor).getByRole('combobox', { name: 'Wem geben?' });
		await expect(people).toBeVisible();
		return () => people.selectOption({ label: name });
	};
	await openCard(editor, ids.shop);
	const give = await handOver('Clara Winter');
	await shoot('9-question-handover', cardOf(editor).getByTestId('handover'), editor, TWO);
	await give();
	await expect(cardOf(editor).getByTestId('handover-line')).toHaveText('Für Clara Winter');

	await openCard(editor, ids.window);
	await expect(cardOf(editor).getByTestId('review-accept')).toBeVisible();
	await shoot('10-review-edit', cardOf(editor).getByTestId('review-summary'), editor, TWO);
	await cardOf(editor).getByTestId('review-accept').click();
	const review = async () => (await call<{ items: { job: { state: string } }[] }>(owner, 'get', `/v1/agents/jobs?taskID=${ids.window}`)).items[0].job.state;
	await expect.poll(review).toBe('succeeded');
	await openCard(editor, ids.window);
	await expect(cardOf(editor).getByTestId('card-review-result')).toBeVisible();
	await shoot('11-review-decided', cardOf(editor).getByTestId('card-review-result'), editor, TWO);

	await openCard(editor, ids.floor);
	await (await handOver('Anna Berger'))();
	await expect(cardOf(editor).getByTestId('handover-line')).toHaveText('Entscheidet: Anna Berger');
	await expect(cardOf(editor).getByTestId('review-accept')).toHaveCount(0);
	await shoot('12-review-handed-over', cardOf(editor).getByTestId('handover-line'), editor, TWO);
});

/** Holds every matching request until the returned function lets them go. */
async function hold(pattern: string) {
	let release = () => {};
	const gate = new Promise<void>((done) => (release = done));
	await reader.route(pattern, async (route) => {
		await gate;
		await route.continue().catch(() => {});
	});
	return async () => {
		release();
		await reader.unroute(pattern);
	};
}
const fail = (pattern: string) => reader.route(pattern, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"test"}' }));
const JOBS = '**/v1/agents/jobs?*';

test('runs: loading, failed and empty are said, and no sentence contradicts the runs', async () => {
	const letGo = await hold(JOBS);
	await reader.goto('/settings/agents');
	await expect(reader.getByTestId('jobs-loading')).toBeVisible();
	await shoot('13-runs-loading', reader.getByTestId('jobs-loading'), reader, TWO);
	await letGo();
	await expect(reader.getByTestId('job').first()).toBeVisible();
	await expect(reader.getByTestId('agents-view')).toContainText('Du hast noch kein eigenes Gerät mit einem Projekt verbunden.');
	await expect(reader.getByTestId('agents-view')).not.toContainText('Dieses Projekt ist noch mit keinem Gerät verbunden');

	await fail(JOBS);
	await reader.goto('/settings/agents');
	await expect(reader.getByTestId('jobs-failed')).toBeVisible();
	await shoot('14-runs-failed', reader.getByTestId('jobs-failed'), reader, TWO);
	await reader.unroute(JOBS);
	await reader.getByTestId('jobs-failed').getByRole('button').click();
	await expect(reader.getByTestId('job').first()).toBeVisible();

	await reader.getByTestId('job-filter').selectOption({ label: 'Abgebrochen' });
	await expect(reader.getByText('Keine Aufträge.')).toBeVisible();
	await shoot('15-runs-empty', reader.getByText('Keine Aufträge.'), reader, TWO);
});

test('card: loading, failed and empty are said, and the live view does not deny the run', async () => {
	await openCard(reader, ids.roof, 'tech');
	await expect(cardOf(reader).getByTestId('card-run')).toBeVisible();
	await expect(cardOf(reader).getByTestId('live-empty')).toHaveText('Hier sind keine Einzelschritte gemeldet.');
	await expect(cardOf(reader)).not.toContainText('Noch keine Sitzung hat gemeldet');

	const pipeline = '**/v1/tasks/*/pipeline*';
	const letGo = [await hold(JOBS), await hold(pipeline), await hold('**/v1/tasks/*/live*')];
	await openCard(reader, ids.roof, 'tech');
	await expect(cardOf(reader).getByTestId('card-pipeline')).toContainText('geladen');
	await shoot('16-card-loading', cardOf(reader).getByTestId('card-pipeline'), reader, TWO);
	for (const go of letGo) await go();

	await fail(JOBS);
	await fail(pipeline);
	// Without a tab in the address: the failure alone brings the tab, otherwise nobody would learn about it.
	await openCard(reader, ids.roof);
	await cardOf(reader).getByRole('tab', { name: 'Technik' }).click();
	await expect(cardOf(reader).getByTestId('card-runs-failed')).toContainText('Die Agentenläufe konnten nicht geladen werden.');
	await expect(cardOf(reader).getByTestId('pipeline-error')).toBeVisible();
	await expect(cardOf(reader)).not.toContainText('Noch keine Sitzung hat gemeldet');
	await shoot('17-card-failed', cardOf(reader).getByTestId('card-runs-failed'), reader, TWO);
	await reader.unroute(JOBS);
	await reader.unroute(pipeline);
	await cardOf(reader).getByTestId('card-runs-failed').getByRole('button').click();
	await expect(cardOf(reader).getByTestId('card-run')).toContainText('Schritt 2 von 3');
	await expect(cardOf(reader).getByTestId('card-runs-failed')).toHaveCount(0);

	await openCard(reader, ids.quiet, 'tech');
	await expect(cardOf(reader).getByTestId('live-empty')).toHaveText('Noch keine Sitzung hat gemeldet.');
	await expect(cardOf(reader).getByTestId('card-runs')).toHaveCount(0);
	await shoot('18-card-empty', cardOf(reader).getByTestId('live-empty'), reader, TWO);
});

test('access and deploy targets: loading, failed and empty are said', async () => {
	const grants = '**/v1/projects/*/grants?*';
	const targets = '**/v1/projects/*/deploy-targets';
	const share = async () => {
		await reader.goto(`/project/${ids.house}`);
		await (await inProjectMenu(reader, 'share-open')).click();
		return reader.getByTestId('share-dialog');
	};
	const deploy = async (project: string) => {
		await reader.goto(`/project/${project}`);
		await (await inProjectMenu(reader, 'deploy-targets-open')).click();
		return reader.getByTestId('deploy-targets-dialog');
	};
	let letGo = await hold(grants);
	let dialog = await share();
	await expect(dialog.getByTestId('access-loading')).toBeVisible();
	await shoot('19-access-loading', dialog.getByTestId('access-loading'), reader, TWO);
	await letGo();
	await expect(dialog.getByTestId('grant').first()).toBeVisible();
	await expect(dialog.getByTestId('no-manage')).toContainText('Ändern kann das Anna Berger');

	await fail(grants);
	dialog = await share();
	await expect(dialog.getByTestId('access-failed')).toContainText('konnte nicht geladen werden');
	await expect(dialog.getByRole('alert')).toHaveCount(1);
	await shoot('20-access-failed', dialog.getByTestId('access-failed'), reader, TWO);
	await reader.unroute(grants);
	await dialog.getByTestId('access-failed').getByRole('button').click();
	await expect(dialog.getByTestId('grant').first()).toBeVisible();

	letGo = await hold(targets);
	dialog = await deploy(ids.house);
	await expect(dialog.getByTestId('deploy-targets')).toBeVisible();
	await expect(dialog.getByTestId('deploy-target')).toHaveCount(0);
	await shoot('21-deploy-loading', dialog.getByTestId('deploy-targets'), reader, TWO);
	await letGo();
	await expect(dialog.getByTestId('deploy-target')).toBeVisible();

	await fail(targets);
	dialog = await deploy(ids.house);
	await expect(dialog.getByRole('alert')).toBeVisible();
	await shoot('22-deploy-failed', dialog.getByRole('alert'), reader, TWO);
	await reader.unroute(targets);
	dialog = await deploy(ids.garden);
	await expect(dialog.getByTestId('deploy-targets')).toBeVisible();
	await expect(dialog.getByRole('alert')).toHaveCount(0);
	await shoot('23-deploy-empty', dialog.getByTestId('deploy-targets'), reader, TWO);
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
