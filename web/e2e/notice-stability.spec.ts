import { expect, test, type Page } from './support/systemprotokolle';
import { waitForLiveChange, waitForLivePolling } from './support/liveRefresh';
import { signedInPage } from './support/session';

// Card 188D611F: a notice about a failed action (for example the dependency cycle) must survive a background reload of the task list.
// Cause of the flake: the loaders of an open task detail (labels, criteria, attachments, activity, comments, milestone) reran when the
// list was reloaded, because their effect read `task.id` through the `task` object, and every `attempt()` clears the global notice.
// Needs a fresh backend database. Run on its own:  npx playwright test e2e/notice-stability.spec.ts --project=chromium   (also firefox, webkit)
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let ids = { project: '', a: '', b: '' };

test('setup: project with two tasks, list view, detail of the first task open', async ({ browser }) => {
	test.setTimeout(90_000);
	page = await signedInPage(browser, 'Meldung Stabil');
	await page.clock.install();
	const project = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Meldungen' } })).json()) as { id: string };
	const mk = async (title: string) => ((await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title } })).json()) as { id: string }).id;
	ids = { project: project.id, a: await mk('Aufgabe Eins'), b: await mk('Aufgabe Zwei') };
	await page.setViewportSize({ width: 1280, height: 900 });
	const livePolling = waitForLivePolling(page);
	// The workspace reads the label catalogue at start and the card window takes that answer for 4 s (PRIME_TTL_MS): registered
	// any later, the only response may already be over.
	const labels = page.waitForResponse((r) => r.request().method() === 'GET' && new URL(r.url()).pathname === '/v1/labels');
	await page.goto(`/project/${project.id}`);
	await page.getByTestId('view-switch').getByRole('button', { name: 'Liste', exact: true }).click();
	// UX step 2: the card opens in the card window (no inline details any more).
	await page.getByTestId('task-item').filter({ hasText: 'Aufgabe Eins' }).getByTestId('task-title').click();
	await (await labels).finished();
	await expect(page.getByTestId('card-dialog').getByTestId('side-labels')).toBeVisible();
	await livePolling;
});

test('a reload of the task list does not rerun the loaders of the open detail', async () => {
	await expect(page.getByTestId('card-dialog').getByTestId('side-labels')).toBeVisible();
	// Only the effect loaders (`attempt(load)`) ask for the label catalogue; the quiet live refresh asks for the task's own labels.
	let catalogue = 0;
	page.on('request', (r) => {
		if (r.method() === 'GET' && new URL(r.url()).pathname === '/v1/labels') catalogue++;
	});
	// Another client renames the second task: the list changes, the live refresh replaces the task objects.
	const fresh = (await (await page.request.get(`/v1/tasks?projectID=${ids.project}`)).json()) as { id: string; version: number }[];
	const b = fresh.find((t) => t.id === ids.b)!;
	const liveChange = waitForLiveChange(page);
	expect((await page.request.patch(`/v1/tasks/${ids.b}`, { ...json, data: { version: b.version, title: 'Aufgabe Zwei neu' } })).ok()).toBeTruthy();
	await liveChange;
	// The list behind the open card window catches up after the window closes (lists defer while a dialog is open).
	// Exercise the real deferred-refresh timer while the detail stays open.
	await page.clock.runFor(6000);
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('task-item').filter({ hasText: 'Aufgabe Zwei neu' })).toBeVisible({ timeout: 20_000 });
	// Preserve the negative observation window for delayed effect work after the list changes.
	await page.clock.runFor(1500);
	expect(catalogue, 'label catalogue requested again by a loader of the open detail').toBe(0);
});
