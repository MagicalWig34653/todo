import { expect, request, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Needs a fresh backend database: scripts/web-check.sh runner-binding
// Card 54374037: one runner binding is revoked on its own under Settings › Agenten & Runner (the device and its other
// binding stay), and the job list links each job to its card. The runner is played through the real runner API.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/runner-bindung');
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let runner: APIRequestContext;
let token = '';
let deviceID = '';
const ids = { keepProject: '', dropProject: '', keepBinding: '', dropBinding: '', keepTask: '', dropTask: '', dropJob: '' };

async function call<T>(method: 'post' | 'get', path: string, data?: unknown): Promise<T> {
	const r = method === 'get' ? await page.request.get(path) : await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const runnerGet = async <T>(path: string) => {
	const r = await runner.get(path, { headers: { Authorization: `Bearer ${token}` } });
	expect(r.ok(), await r.text()).toBeTruthy();
	return (await r.json()) as T;
};
async function bound(name: string, title: string, label: string) {
	const project = (await call<{ id: string }>('post', '/v1/projects', { name })).id;
	const binding = (await call<{ id: string }>('post', '/v1/agents/bindings', { projectID: project, deviceID, repositoryKey: crypto.randomUUID(), label })).id;
	const task = await call<{ id: string; version: number }>('post', '/v1/tasks', { projectID: project, title });
	const job = await call<{ id: string }>('post', '/v1/agents/jobs', { id: crypto.randomUUID(), taskID: task.id, bindingID: binding, taskRevision: task.version, mode: 'implement', scope: title });
	return { project, binding, task: task.id, job: job.id };
}
const open = async () => {
	await page.goto('/agents');
	await expect(page.getByTestId('device-list').getByText('Mac Studio')).toBeVisible();
};

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Runner Tester');
	const use = test.info().project.use;
	runner = await request.newContext({ baseURL: use.baseURL, ignoreHTTPSErrors: use.ignoreHTTPSErrors ?? false });
	const pairing = await call<{ deviceID: string; code: string }>('post', '/v1/agents/devices', { label: 'Mac Studio' });
	const paired = await runner.post('/v1/runner/pair', { ...json, data: { code: pairing.code } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	token = ((await paired.json()) as { token: string }).token;
	deviceID = pairing.deviceID;
	const keep = await bound('Formular-Backend', 'Formular prüft Eingaben', 'form-repo');
	const drop = await bound('Altes Experiment', 'Experiment aufräumen', 'experiment-repo');
	Object.assign(ids, { keepProject: keep.project, dropProject: drop.project, keepBinding: keep.binding, dropBinding: drop.binding,
		keepTask: keep.task, dropTask: drop.task, dropJob: drop.job });
});
test.afterAll(async () => {
	await runner?.dispose();
	await page?.context().close();
});

test('the runner job list carries the taskID and the PWA links the job to its card', async () => {
	const queued = await runnerGet<{ id: string; taskID: string }[]>('/v1/runner/jobs');
	expect(queued.map((j) => j.taskID).sort()).toEqual([ids.keepTask, ids.dropTask].sort());
	await page.setViewportSize({ width: 1280, height: 900 });
	await open();
	const link = page.getByTestId('job-list').getByRole('link', { name: /Formular prüft Eingaben/ });
	await expect(link).toHaveAttribute('href', new RegExp(`card=task(:|%3A)${ids.keepTask}`));
	await link.click();
	await expect(page.getByRole('dialog').getByTestId('card-detail')).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveAttribute('aria-label', 'Formular prüft Eingaben');
	await expect(page.getByRole('dialog')).toContainText(`Karte ${ids.keepTask.slice(0, 8).toUpperCase()}`);
	await page.keyboard.press('Escape');
});

test('one binding is revoked on its own; the device and the other binding keep working', async () => {
	await open();
	const bindings = page.getByTestId('device-list').getByTestId('binding');
	await expect(bindings).toHaveCount(2);
	const drop = bindings.filter({ hasText: 'experiment-repo' });
	await drop.getByTestId('binding-revoke').click();
	await expect(drop.getByRole('alert')).toContainText('Altes Experiment · experiment-repo');
	await drop.getByTestId('binding-revoke-confirm').click();
	await expect(page.getByTestId('agents-done')).toHaveText('Bindung widerrufen.');
	await expect(bindings).toHaveCount(1);
	await expect(bindings.first()).toContainText('form-repo');
	await expect(page.getByTestId('device').first()).toHaveAttribute('data-status', 'paired');
	// The revoked binding gets no more work: its open job is cancelled, the runner sees neither it nor its jobs.
	await expect(page.getByTestId('job').filter({ hasText: 'Experiment aufräumen' })).toHaveAttribute('data-state', 'cancelled');
	const runnerBindings = await runnerGet<{ id: string }[]>('/v1/runner/bindings');
	expect(runnerBindings.map((b) => b.id)).toEqual([ids.keepBinding]);
	const queued = await runnerGet<{ taskID: string }[]>('/v1/runner/jobs');
	expect(queued.map((j) => j.taskID)).toEqual([ids.keepTask]);
	const again = await page.request.post('/v1/agents/jobs', { ...json, data: { id: crypto.randomUUID(), taskID: ids.dropTask, bindingID: ids.dropBinding, taskRevision: 1, mode: 'implement', scope: 'Noch einmal' } });
	expect(again.status()).toBe(404);
});

test('screenshots: 390 and 1280, light and dark, without horizontal scrolling', async () => {
	for (const [width, label] of [[390, '390'], [1280, '1280']] as const) {
		await page.setViewportSize({ width, height: 1100 });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await open();
			// The confirmation of the remaining binding is part of the picture.
			await page.getByTestId('binding-revoke').first().click();
			const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
			expect(overflow, `${label} ${scheme}`).toBeLessThanOrEqual(0);
			// Only the devices and jobs of Settings › Agenten & Runner (the whole settings page is several screens long).
			const view = page.getByTestId('agents-view');
			await view.scrollIntoViewIfNeeded();
			await view.screenshot({ path: `${SHOTS}/agenten-runner-${label}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
			await page.getByRole('button', { name: 'Abbrechen' }).first().click();
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
});
