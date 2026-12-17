import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';

// Card B48A82D3: move a card to another project from the card window, against the real backend.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/task-move.spec.ts --project=chromium
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), 'task-move');
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });

let a: Page;
let b: Page;
let runner: APIRequestContext;
const projects = { source: '', target: '', readOnly: '', hidden: '' };

async function call<T = { id: string }>(method: 'post' | 'put' | 'patch', path: string, data: unknown, on: Page = a): Promise<T> {
	const r = await on.request[method](path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (r.status() === 204 ? null : await r.json()) as T;
}
const card = async (title: string, projectID = projects.source) => (await call('post', '/v1/tasks', { projectID, title })).id;
const stored = async (id: string) => (await (await a.request.get(`/v1/tasks?projectID=${projects.source}`)).json() as { id: string }[]).some((t) => t.id === id);
const openCard = async (page: Page, projectID: string, taskID: string) => {
	await page.goto(`/project/${projectID}?card=task:${taskID}`);
	await expect(page.getByTestId('card-dialog').getByTestId('card-title-row')).toBeVisible({ timeout: 20_000 });
};
const dialog = (page: Page) => page.getByTestId('card-dialog');
async function openMove(page: Page) {
	await dialog(page).getByTestId('card-more').click();
	await page.getByTestId('task-menu-move').click();
	await expect(dialog(page).getByTestId('card-move')).toBeVisible();
}
const options = async (page: Page) =>
	(await dialog(page).getByTestId('card-move-target').locator('option').allTextContents()).map((x) => x.trim()).filter((x) => x && x !== 'Projekt wählen');
const noOverflow = async (page: Page, label: string) => {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows`).toBeLessThanOrEqual(w.inner);
};
/** Light and dark, desktop and 320 px: nothing sticks out of the window, pictures for looking at. */
async function pictures(page: Page, name: string, testid: string) {
	for (const [width, height] of [[1280, 800], [320, 700]]) {
		await page.setViewportSize({ width, height });
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			const target = dialog(page).getByTestId(testid);
			await target.scrollIntoViewIfNeeded();
			const box = (await target.boundingBox())!;
			expect(box.x, `${name} ${width} ${colorScheme}`).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width, `${name} ${width} ${colorScheme}`).toBeLessThanOrEqual(width);
			await noOverflow(page, `${name} ${width} ${colorScheme}`);
			await page.screenshot({ path: join(SHOTS, `${name}-${width}-${colorScheme}.png`), animations: 'disabled' });
		}
	}
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(async ({ browser, playwright }) => {
	mkdirSync(SHOTS, { recursive: true });
	a = await signedInPage(browser, 'Anna Eigentum');
	await a.setViewportSize({ width: 1280, height: 800 });
	runner = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: test.info().project.use.ignoreHTTPSErrors });
	const { token } = await call<{ token: string }>('post', '/v1/invitations', {});
	b = await signedInPage(browser, 'Ben Gast', token);
	await b.setViewportSize({ width: 1280, height: 800 });
	const bID = ((await (await b.request.get('/v1/me')).json()) as { id: string }).id;
	projects.source = (await call('post', '/v1/projects', { name: 'Umzug Quelle' })).id;
	projects.target = (await call('post', '/v1/projects', { name: 'Umzug Ziel mit einem ziemlich langen Projektnamen' })).id;
	projects.readOnly = (await call('post', '/v1/projects', { name: 'Nur ansehen' })).id;
	projects.hidden = (await call('post', '/v1/projects', { name: 'Geheim' })).id;
	for (const [projectID, role] of [[projects.source, 'edit'], [projects.target, 'edit'], [projects.readOnly, 'read']]) {
		await call('put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: bID, role });
	}
});
test.afterAll(async () => {
	await runner?.dispose();
	await a?.context().close();
	await b?.context().close();
});

test('move a card with its subtask: confirmed in the window, after a reload only in the target project', async () => {
	const parent = await card('Karte zum Verschieben');
	const child = await card('Unteraufgabe dazu');
	await call('put', `/v1/tasks/${child}/structure`, { parentTaskID: parent });
	await call('post', `/v1/tasks/${parent}/comments`, { body: 'Kommentar zieht mit' });

	await openCard(a, projects.source, parent);
	await openMove(a);
	const panel = dialog(a).getByTestId('card-move');
	await expect(panel).toContainText('Unteraufgaben ziehen mit (1)');
	expect((await options(a)).sort()).toEqual(['Geheim', 'Nur ansehen', 'Umzug Ziel mit einem ziemlich langen Projektnamen']);
	await expect(panel.getByTestId('card-move-submit')).toBeDisabled();
	await panel.getByTestId('card-move-target').selectOption(projects.target);
	await pictures(a, 'move-panel', 'card-move');
	await panel.getByTestId('card-move-submit').click();

	await expect(dialog(a).getByTestId('card-move-done')).toContainText('Umzug Ziel');
	await expect(dialog(a).getByTestId('card-move')).toHaveCount(0);
	await expect(dialog(a).getByTestId('card-project')).toContainText('Umzug Ziel');
	await pictures(a, 'move-done', 'card-move-done');

	await a.reload();
	await expect(dialog(a).getByTestId('card-project')).toContainText('Umzug Ziel');
	await expect(dialog(a).getByText('Kommentar zieht mit')).toBeVisible();
	await expect(dialog(a).getByText('Unteraufgabe dazu')).toBeVisible();
	expect(await stored(parent)).toBe(false);
	expect(await stored(child)).toBe(false);

	await a.goto(`/project/${projects.source}`);
	await expect(a.getByTestId('task-heading')).toHaveText('Umzug Quelle');
	await expect(a.getByText('Karte zum Verschieben')).toHaveCount(0);
	await a.goto(`/project/${projects.target}`);
	await expect(a.getByTestId('task-heading')).toContainText('Umzug Ziel');
	await expect(a.getByText('Karte zum Verschieben').first()).toBeVisible();
});

test('only projects with edit right are offered; without edit right on the card there is no entry', async () => {
	const own = await card('Karte für Ben');
	await openCard(b, projects.source, own);
	await openMove(b);
	expect(await options(b)).toEqual(['Umzug Ziel mit einem ziemlich langen Projektnamen']);
	await dialog(b).getByTestId('card-move-cancel').click();
	await expect(dialog(b).getByTestId('card-move')).toHaveCount(0);

	const readOnly = await card('Nur lesbar', projects.readOnly);
	await openCard(b, projects.readOnly, readOnly);
	await dialog(b).getByTestId('card-more').click();
	// The shared card menu keeps "Verschieben" visible without edit rights, disabled, and says why (acceptance B9).
	await expect(b.getByTestId('task-menu-link')).toBeVisible();
	await expect(b.getByTestId('task-menu-move')).toBeDisabled();
	await expect(b.getByTestId('task-menu-readonly')).toContainText('Bearbeiten');
	await b.keyboard.press('Escape');
});

test('a card that changed meanwhile is not moved: conflict message, current state, second try works', async () => {
	const id = await card('Konfliktkarte');
	await openCard(a, projects.source, id);
	await openMove(a);
	await dialog(a).getByTestId('card-move-target').selectOption(projects.target);
	// Another session changes the card between loading and submitting: wrapped `fetch` (page.route does not see the PWA's
	// requests reliably in WebKit) sends that change right before the move; both answers come from the real backend.
	await a.evaluate((taskID) => {
		const real = window.fetch.bind(window);
		window.fetch = async (input, init) => {
			if (init?.method === 'PATCH' && String(input).endsWith(`/v1/tasks/${taskID}`)) {
				window.fetch = real;
				const { version } = JSON.parse(String(init.body)) as { version: number };
				const other = await real(input, { ...init, body: JSON.stringify({ version, title: 'Konfliktkarte (geändert)' }) });
				if (!other.ok) throw new Error(`concurrent change failed: ${other.status}`);
			}
			return real(input, init);
		};
	}, id);
	await dialog(a).getByTestId('card-move-submit').click();
	await expect(dialog(a).getByTestId('notice')).toContainText('an anderer Stelle geändert');
	await expect(dialog(a).getByRole('textbox', { name: 'Titel der Aufgabe' })).toHaveValue('Konfliktkarte (geändert)');
	await expect(dialog(a).getByTestId('card-move-done')).toHaveCount(0);
	expect(await stored(id)).toBe(true);
	await dialog(a).getByTestId('card-move-submit').click();
	await expect(dialog(a).getByTestId('card-move-done')).toBeVisible();
	expect(await stored(id)).toBe(false);
});

test('open runner work refuses the move and says what to do', async () => {
	const id = await card('Karte mit Runner-Auftrag');
	const pairing = await call<{ deviceID: string; code: string }>('post', '/v1/agents/devices', { label: 'E2E-Mac' });
	const paired = await runner.post('/v1/runner/pair', { ...json, data: { code: pairing.code } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	const binding = await call('post', '/v1/agents/bindings', { projectID: projects.source, deviceID: pairing.deviceID, repositoryKey: crypto.randomUUID(), label: 'Checkout' });
	const jobID = crypto.randomUUID();
	await call('post', '/v1/agents/jobs', { id: jobID, taskID: id, bindingID: binding.id, taskRevision: 1, mode: 'implement', scope: 'E2E' });

	await openCard(a, projects.source, id);
	await openMove(a);
	await dialog(a).getByTestId('card-move-target').selectOption(projects.target);
	await dialog(a).getByTestId('card-move-submit').click();
	await expect(dialog(a).getByRole('alert')).toContainText('offene Runner-Arbeit');
	await expect(dialog(a).getByTestId('card-move')).toBeVisible();
	await expect(dialog(a).getByTestId('card-project')).toContainText('Umzug Quelle');
	await pictures(a, 'move-refused', 'card-move');
	expect(await stored(id)).toBe(true);

	await call('post', `/v1/agents/jobs/${jobID}/stop`, {});
	await dialog(a).getByTestId('card-move-submit').click();
	await expect(dialog(a).getByTestId('card-move-done')).toBeVisible();
	await expect(dialog(a).getByRole('alert')).toHaveCount(0);
	expect(await stored(id)).toBe(false);
});
