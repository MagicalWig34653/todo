import { expect, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { connect, mcp } from './support/oauth';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 9584F344: an account without a machine of its own sees "Läuft gerade" instead of "Rechner". Real backend, fresh
// database, invented data: scripts/web-check.sh running. SHOTS_DIR=<dir> writes the pictures (390, 820, 1280 px, light and dark).
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.SHOTS_DIR ?? '';
const problems: string[] = [];
let owner: Page;
let viewer: Page;
let mcpApi: APIRequestContext;
const projects: Record<string, string> = {};

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { headers: { 'Content-Type': 'application/json' }, data: data ?? {} });
	expect(r.ok(), `${method} ${url} ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json().catch(() => ({}))) as T;
}

async function shots(name: string) {
	const before = viewer.viewportSize()!;
	for (const mode of ['light', 'dark'] as const) {
		await viewer.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		for (const width of [390, 820, 1280]) {
			await viewer.setViewportSize({ width, height: width === 390 ? 844 : width === 820 ? 1180 : 900 });
			await expect.poll(() => viewer.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
			await waitForStableVisuals(viewer);
			if (SHOTS) {
				mkdirSync(SHOTS, { recursive: true });
				const file = `${SHOTS}/${name}-${width}-${mode === 'dark' ? 'dunkel' : 'hell'}`;
				await viewer.screenshot({ path: `${file}.png`, animations: 'disabled' });
				const height = await viewer.evaluate(() => document.documentElement.scrollHeight);
				await viewer.setViewportSize({ width, height });
				await waitForStableVisuals(viewer);
				await viewer.screenshot({ path: `${file}-ganz.png`, animations: 'disabled' });
			}
		}
	}
	await viewer.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	await viewer.setViewportSize(before);
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	owner = await signedInPage(browser, 'Mara');
	mcpApi = await playwright.request.newContext({ baseURL });
	const { token } = await call<{ token: string }>(owner, 'post', '/v1/invitations');
	viewer = await signedInPage(browser, 'Jonas', token);
	await viewer.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	recordPageErrors(viewer, problems);
	const viewerID = (await call<{ id: string }>(viewer, 'get', '/v1/me')).id;
	for (const name of ['Vereinsseite', 'Sommerfest', 'Privates Budget']) projects[name] = (await call<{ id: string }>(owner, 'post', '/v1/projects', { name })).id;
	for (const name of ['Vereinsseite', 'Sommerfest']) await call(owner, 'put', `/v1/projects/${projects[name]}/grants`, { principalType: 'person', principalID: viewerID, role: 'edit' });
});

test.afterAll(async () => {
	expect(problems).toEqual([]);
	await mcpApi.dispose();
	await viewer.context().close();
	await owner.context().close();
});

test('nothing runs: the page says so in plain words', async () => {
	await viewer.setViewportSize({ width: 1280, height: 900 });
	await viewer.goto('/for-you');
	await viewer.getByRole('link', { name: /^Läuft gerade/ }).filter({ visible: true }).first().click();
	await expect(viewer).toHaveURL(/\/machines$/);
	await expect(viewer.getByTestId('view-heading')).toHaveText('Läuft gerade');
	await expect(viewer.getByTestId('running-empty')).toContainText('Gerade läuft nichts.');
	await expect(viewer).toHaveTitle('Läuft gerade · Todolino');
	await shots('1-leer');
});

test('the work of the readable projects with its step, without machine names, foreign projects or account names', async () => {
	const scope = 'projects:read tasks:read tasks:write';
	const agent = (await connect(owner, 'Werkstatt-Mac', Object.values(projects), scope)).token;
	const card = async (project: string, title: string) => (await call<{ id: string }>(owner, 'post', '/v1/tasks', { projectID: projects[project], title })).id;
	const claim = async (project: string, title: string) => {
		const id = await card(project, title);
		await mcp(mcpApi, agent, 'claim_task', { taskID: id });
		return id;
	};
	await claim('Vereinsseite', 'Kursübersicht am Handy');
	await claim('Vereinsseite', 'Bilder laden schneller');
	await claim('Sommerfest', 'Programm als Liste');
	await claim('Privates Budget', 'Kontoauszüge sortieren');
	await call(owner, 'post', `/v1/tasks/${await claim('Vereinsseite', 'Lesezeichen mit eigenem Bild')}/review`, { summary: 'Fertig, bitte prüfen.' });
	await call(owner, 'post', `/v1/tasks/${await claim('Sommerfest', 'Startbild aussuchen')}/questions`, { prompt: 'Welches Bild?', options: ['Wiese', 'Bühne'] });

	await viewer.goto('/machines');
	const view = viewer.getByTestId('running-view');
	await expect(view.getByTestId('running-task')).toHaveCount(5);
	await expect(view.getByTestId('figure-working')).toHaveAttribute('data-count', '3');
	await expect(view.getByTestId('figure-waiting')).toHaveAttribute('data-count', '2');
	for (const step of ['Wird gebaut', 'Braucht dich']) await expect(view.getByTestId('flow-target').filter({ hasText: step })).toBeVisible();
	await expect(view.getByTestId('flow-source')).toHaveCount(2);
	for (const secret of ['Privates Budget', 'Kontoauszüge', 'Werkstatt', 'Mara']) await expect(view).not.toContainText(secret);
	await shots('2-voll');
});

test('a node narrows the list, a task opens its card', async () => {
	await viewer.goto('/machines');
	const view = viewer.getByTestId('running-view');
	await view.getByTestId('flow-source').filter({ hasText: 'Sommerfest' }).click();
	await expect(view.getByTestId('running-task')).toHaveCount(2);
	await view.getByRole('button', { name: 'Alle anzeigen' }).click();
	await expect(view.getByTestId('running-task')).toHaveCount(5);
	await view.getByTestId('running-task').filter({ hasText: 'Startbild aussuchen' }).click();
	await expect(viewer.getByTestId('card-dialog')).toBeVisible();
});

test('loading shows a placeholder, a failure says so with a way out', async () => {
	const running = (url: URL) => url.pathname === '/v1/running-work';
	// The machines answer says "none"; only the second read is held back or fails.
	await viewer.route(running, () => new Promise(() => {}));
	await viewer.goto('/machines');
	await expect(viewer.getByRole('status').filter({ hasText: 'Wird geladen' })).toBeAttached();
	await expect(viewer.getByTestId('running-empty')).toHaveCount(0);
	await viewer.unroute(running);
	await viewer.route(running, (route) => route.fulfill({ status: 500, json: {} }));
	await viewer.goto('/machines');
	await expect(viewer.getByTestId('running-view').getByRole('alert')).toContainText('Nicht geladen, was gerade läuft.');
	await expect(viewer.getByTestId('running-empty')).toHaveCount(0);
	await shots('3-fehler');
	await viewer.unroute(running);
	await viewer.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(viewer.getByTestId('running-task')).toHaveCount(5);
});
