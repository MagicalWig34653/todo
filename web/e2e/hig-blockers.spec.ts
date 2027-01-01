import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { largeText, largeTextProblems, rememberSizes } from './support/largeText';

// Blockers and high findings of the HIG review (card 17A4E197). Needs a fresh backend database, Chromium only.
// Pictures of the fixed views: E2E_PICTURES=<dir> writes them to <dir>/hig-fix.

const SHOTS = process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/hig-fix` : undefined;
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1180 };
const DESKTOP = { width: 1280, height: 860 };
let page: Page;
let projectID = '';
let taskID = '';

async function post<T>(path: string, data: unknown, method: 'post' | 'put' = 'post'): Promise<T> {
	const r = await page.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json().catch(() => ({}))) as T;
}

async function shot(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.waitForTimeout(400); // the colours fade over; a picture taken at once mixes both looks
		await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

const settle = async () => {
	await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
	await page.waitForTimeout(500);
};

/** Data requests only: the sign-in keeps working while the page's own data is held back or fails. */
const data = (url: URL) => url.pathname.startsWith('/v1/') && !/\/v1\/(me|auth|instance)/.test(url.pathname);

test.beforeAll(async ({ browser }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Hofladen-Webshop' })).id;
	const ids: string[] = [];
	for (const title of ['Sortiment erfassen', 'Warenkorb bauen', 'Bezahlseite mit Rechnung und Vorkasse prüfen'])
		ids.push((await post<{ id: string }>('/v1/tasks', { projectID, title, description: 'Kurz beschrieben.' })).id);
	taskID = ids[1];
	await post(`/v1/planning/tasks/${taskID}`, { priority: 2, reminders: [], dueAt: new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z'), plannedAt: null }, 'put');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('graph shows the task titles on a tablet', async () => {
	await page.setViewportSize(TABLET);
	await page.goto(`/project/${projectID}/graph`);
	const title = page.getByTestId('task-graph').getByText('Warenkorb bauen', { exact: true });
	await expect(title).toBeVisible();
	await settle();
	expect((await title.boundingBox())!.width).toBeGreaterThan(90);
	await shot('graph-tablet');
});

test('card invents no date or priority while loading or after a failure', async () => {
	await page.setViewportSize(DESKTOP);
	const card = `/project/${projectID}/list?card=task:${taskID}`;
	const planning = (url: URL) => url.pathname === `/v1/planning/tasks/${taskID}`;
	await page.route(planning, () => new Promise(() => {}));
	await page.goto(card);
	const side = page.getByTestId('planning-side');
	await expect(side).toBeVisible();
	await expect(side.getByTestId('planning-loading')).toBeVisible();
	// A placeholder in the shape of the content, not a line of text.
	await expect(side.getByTestId('planning-loading').locator('[data-slot=card]')).toBeVisible();
	await expect(page.getByTestId('side-priority-select')).toHaveCount(0);
	await shot('card-loading');
	await page.unrouteAll({ behavior: 'ignoreErrors' });

	await page.route(planning, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto(card);
	await expect(side.getByTestId('planning-failed')).toBeVisible();
	await expect(page.getByTestId('side-priority-select')).toHaveCount(0);
	await expect(page.getByTestId('notice').getByRole('button', { name: 'Abbrechen' })).toHaveCount(0);
	await shot('card-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await side.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByTestId('side-priority-select')).toHaveValue('2');
	await expect(page.getByTestId('side-due')).toBeVisible();
});

test('teams show no empty text while loading or after a failure', async () => {
	await page.setViewportSize(PHONE);
	const teams = (url: URL) => url.pathname.startsWith('/v1/teams') || url.pathname.startsWith('/v1/team-invitations');
	await page.route(teams, () => new Promise(() => {}));
	await page.goto('/settings/teams');
	await expect(page.getByTestId('teams-loading')).toBeVisible();
	await expect(page.getByText('Du bist noch in keinem Team.')).toHaveCount(0);
	await shot('teams-loading');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.route(teams, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto('/settings/teams');
	await expect(page.getByTestId('teams-failed')).toBeVisible();
	await expect(page.getByText('Du bist noch in keinem Team.')).toHaveCount(0);
	// Said once, where it happened.
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await shot('teams-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.getByTestId('teams-failed').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByText('Du bist noch in keinem Team.')).toBeVisible();
});

test('pipeline shows no empty text while loading or after a failure', async () => {
	await page.setViewportSize(DESKTOP);
	// An account without a machine of its own gets "Läuft gerade" instead (card 9584F344). While the machines cannot be read, the
	// pipeline view stays, so its own states can be looked at.
	await page.route((url) => url.pathname === '/v1/machines', (route) => route.fulfill({ status: 500, json: {} }));
	// This device has heard of a machine before; without that the page stays unnamed until the server answers.
	await page.evaluate(async () => {
		const { id } = (await (await fetch('/v1/me')).json()) as { id: string };
		localStorage.setItem(`todolino.ownMachines.${id}`, '1');
	});
	await page.goto('/machines');
	await expect(page.getByTestId('machines-empty')).toBeVisible();
	const seats = (url: URL) => url.pathname === '/v1/seats';
	const view = page.getByTestId('machines-view');
	// The kept answer is empty; while it is read again nothing may claim that nothing is going on.
	await page.route(seats, () => new Promise(() => {}));
	await page.goto('/machines');
	await expect(view.getByTestId('pipeline-loading')).toBeVisible();
	await expect(page.getByTestId('machines-empty')).toHaveCount(0);
	await shot('pipeline-loading');
	await page.unroute(seats);
	await page.route(seats, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto('/machines');
	await expect(view.getByRole('alert')).toBeVisible();
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(page.getByTestId('machines-empty')).toHaveCount(0);
	await expect(view.getByText('Leer', { exact: true })).toHaveCount(0);
	await shot('pipeline-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('costs name the next step in plain words with a link', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/costs');
	const setup = page.getByTestId('costs-setup');
	await expect(setup).toBeVisible();
	await expect(setup).not.toContainText(/report_usage|MCP|Sammler/);
	await settle();
	await shot('costs-empty');
	await setup.getByRole('link', { name: 'Claude Code verbinden' }).click();
	await expect(page).toHaveURL(/\/settings\/agent-access#mcp/);
});

// Already there before this card (decision of 1.11.2026: an account is locked and anonymized, nothing is deleted); proof only.
test('the own account can be closed after a confirmation', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/settings/data');
	await settle();
	await page.getByTestId('data-lock-start').scrollIntoViewIfNeeded();
	await shot('account-close');
	await page.getByTestId('data-lock-start').click();
	await page.getByTestId('data-lock-next').click();
	await expect(page.getByTestId('data-lock-confirm')).toBeDisabled();
	await shot('account-close-confirm');
});

test('phone at 200 % text: segments readable, nothing overflows, no word broken apart', async () => {
	test.setTimeout(300_000);
	await page.setViewportSize(PHONE);
	const problems: Record<string, unknown> = {};
	for (const [name, path] of [
		['home', '/'], ['tasks', '/tasks'], ['board', `/project/${projectID}/board`], ['list', `/project/${projectID}/list`],
		['card', `/project/${projectID}/list?card=task:${taskID}`], ['profile', '/settings/profil'],
		['calendar', '/tasks/calendar'], ['for-you', '/for-you'], ['costs', '/costs'], ['chat', `/project/${projectID}/chat`], ['deploy', `/project/${projectID}/deploy`],
		['appearance', '/settings/appearance'], ['data', '/settings/data'], ['teams', '/settings/teams'], ['machines', '/machines']
	]) {
		await page.goto(path);
		await settle();
		await rememberSizes(page);
		await largeText(page, true);
		await page.waitForTimeout(600);
		const found = await largeTextProblems(page);
		if (found.cut.length || found.loose.length || found.tabs.length || found.broken.length || found.fixed.length || found.nav.length || found.overflowX) problems[name] = found;
		await shot(`large-${name}`);
		// Switches further down get their own picture.
		if (['appearance', 'for-you', 'calendar', 'costs', 'chat'].includes(name)) {
			const control = page.locator('[data-slot=segmented]').last();
			if (await control.count()) {
				await control.evaluate((e) => e.scrollIntoView({ block: 'center' }));
				await shot(`large-${name}-switch`);
			}
		}
		// The long consent text and the account section sit further down.
		if (name === 'data') {
			await page.getByTestId('voice-consent').evaluate((box) => box.scrollIntoView({ block: 'start' }));
			await shot('large-data-consent');
		}
		if (name === 'profile') {
			await page.getByText('Jonas Berger').last().scrollIntoViewIfNeeded();
			await shot('large-profile-name');
		}
		await largeText(page, false);
	}
	expect(problems).toEqual({});
});
