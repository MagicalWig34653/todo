import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { connect, mcpCall } from './support/oauth';
import { signedInPage } from './support/session';

// Card E4213909: deleting a project on which a runner worked. Open work is refused in plain words, afterwards it goes.
// Needs a fresh backend database: scripts/web-check.sh project-delete-runner
// Pictures only with PROJECT_DELETE_SHOTS=<dir>. The runner is played through the real runner API.
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const SHOTS = process.env.PROJECT_DELETE_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1180 };
const NAME = 'Gartenplanung';
const REFUSAL = 'Noch nicht gelöscht: In diesem Projekt oder einem Unterprojekt ist noch ein Auftrag für einen Rechner offen.';

let page: Page;
let runner: APIRequestContext;
let projectID = '';

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `POST ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

/** Light and dark, without sideways scrolling. */
async function shoot(name: string) {
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBeLessThanOrEqual(0);
		// Colours fade on the switch: a picture taken at once shows unreadable half-states.
		if (SHOTS) await page.waitForTimeout(600);
		if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

const item = () => page.getByTestId('project-item').filter({ hasText: NAME }).first();

async function askToDelete() {
	await item().hover();
	await item().getByRole('button', { name: `Projektmenü: ${NAME}` }).click();
	await page.getByRole('button', { name: 'Löschen', exact: true }).click();
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Anna Admin');
	const use = test.info().project.use;
	runner = await request.newContext({ baseURL: use.baseURL, ignoreHTTPSErrors: use.ignoreHTTPSErrors ?? false });
	const pairing = await post<{ deviceID: string; code: string }>('/v1/agents/devices', { label: 'Mac Studio' });
	const paired = await runner.post('/v1/runner/pair', { ...json, data: { code: pairing.code } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	const token = ((await paired.json()) as { token: string }).token;
	const project = (await post<{ id: string }>('/v1/projects', { name: NAME })).id;
	projectID = project;
	const binding = (await post<{ id: string }>('/v1/agents/bindings', { projectID: project, deviceID: pairing.deviceID, repositoryKey: crypto.randomUUID(), label: 'garten' })).id;
	const task = await post<{ id: string; version: number }>('/v1/tasks', { projectID: project, title: 'Beete neu anlegen' });
	const job = await post<{ id: string }>('/v1/agents/jobs', { id: crypto.randomUUID(), taskID: task.id, bindingID: binding, taskRevision: task.version, mode: 'implement', scope: 'Beete planen' });
	const claimed = await runner.post(`/v1/runner/jobs/${job.id}/claim`, { headers: { Authorization: `Bearer ${token}`, ...json.headers }, data: {} });
	expect(claimed.ok(), await claimed.text()).toBeTruthy();
});
test.afterAll(async () => {
	await runner?.dispose();
	await page?.context().close();
});

test('while a computer is still working, the project stays and the page says why', async () => {
	for (const [device, size] of [['desktop', DESKTOP], ['tablet', TABLET], ['phone', PHONE]] as const) {
		await page.setViewportSize(size);
		await page.goto(device === 'phone' ? '/projects' : '/tasks');
		if (device === 'phone') await page.getByTestId('projects-folders').click();
		await askToDelete();
		await item().getByRole('button', { name: 'Löschen', exact: true }).click();
		await expect(page.getByTestId('notice')).toContainText(REFUSAL);
		await expect(page.getByTestId('notice')).toContainText('Agenten & Runner');
		await expect(item()).toBeVisible();
		await shoot(`1-refused-${device}`);
	}
});

test('a deletion an agent asked for and the person confirms says why it did not run', async () => {
	const agent = await connect(page, 'Claude Code', [projectID], 'projects:read projects:write');
	const asked = await mcpCall(runner, agent.token, 'delete_project', { projectID });
	expect(asked.text).toContain('confirmation_required');
	await page.setViewportSize(DESKTOP);
	await page.goto('/for-you');
	const card = page.getByTestId('confirm-card');
	await card.getByRole('button', { name: 'Bestätigen' }).click();
	const name = card.getByTestId('confirm-name');
	if (await name.count()) await name.fill(NAME);
	else await card.getByTestId('confirm-understood').check();
	await card.getByTestId('confirm-run').click();
	const outcome = card.getByTestId('confirm-outcome');
	await expect(outcome).toContainText(`Nicht ausgeführt: ${REFUSAL.replace('Noch nicht gelöscht: ', '')}`);
	await expect(outcome).toContainText('Agenten & Runner');
	for (const [device, size] of [['desktop', DESKTOP], ['tablet', TABLET], ['phone', PHONE]] as const) {
		await page.setViewportSize(size);
		await outcome.scrollIntoViewIfNeeded();
		await shoot(`4-request-refused-${device}`);
	}
	await page.setViewportSize(DESKTOP);
	await expect(item()).toBeVisible();
});

test('after the job is cancelled the project can be deleted', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/agents');
	await page.getByTestId('job-stop').click();
	await page.getByTestId('job-stop-confirm').click();
	await expect(page.getByTestId('job')).toHaveAttribute('data-state', 'cancelled');
	await page.goto('/tasks');
	await askToDelete();
	await shoot('2-question-desktop');
	await item().getByRole('button', { name: 'Löschen', exact: true }).click();
	await expect(page.getByTestId('project-item').filter({ hasText: NAME })).toHaveCount(0);
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await shoot('3-deleted-desktop');
	await page.reload();
	await expect(page.getByTestId('project-item').filter({ hasText: NAME })).toHaveCount(0);
});
