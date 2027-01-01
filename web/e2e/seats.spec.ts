import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installMocks, setMocks } from './support/fetchMock';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

// Card 2E48429F: the view "Plätze" (read only) shows what the Brain reports with PUT /v1/seats: quota header, seat tiles per kind,
// empty state, stale snapshot, load error. Needs a fresh backend database. Run on its own:
//   npx playwright test e2e/seats.spec.ts --project=chromium (also firefox, webkit)
// SEATS_REAL=1: the snapshot is written with the real PUT /v1/seats and read with the real GET (needs a backend that has the
// route). Without it the page's GET /v1/seats is answered by a double inside the page (fetchMock), built from the same report.
// "Stale" and "load error" are always simulated: the server sets `stale` itself after 15 minutes, which a test cannot wait for.
const REAL = process.env.SEATS_REAL === '1';
const SHOTS = process.env.E2E_SEATS_SHOTS ?? resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/plaetze-uebersicht');
const WALKTHROUGH = process.env.E2E_SEATS_WALKTHROUGH === '1';
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });
let page: Page;
let project = { id: '', name: 'Newsletter' };
let task = { id: '', title: 'Newsletter-Anmeldung prüfen' };
const description = 'Anmeldeformular öffnen und Bestätigungsmail prüfen.';
const problems: string[] = [];
const json = { headers: { 'Content-Type': 'application/json' } };
const MIN = 60_000;
// Stay inside minute 47 even if the two timestamps are created on different milliseconds.
const STALE_REPORT_AGE = 47 * MIN + MIN / 2;
const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

interface Report { header: Record<string, unknown>; seats: Record<string, unknown>[] }
const report = (): Report => ({
	header: { ampel: 'gelb', freeForBrain: 1.52, codexUsedPct: 34, codexAllowedPct: 50, nextReset: at(3 * 60 * MIN), note: 'Wochenziel-Bremse: Vorrang für laufende Aufträge.' },
	seats: [
		{
			id: 'claude-1', kind: 'claude', state: 'running', project: project.name, projectID: project.id, card: task.title, taskID: task.id, job: 'Newsletter prüfen',
			since: at(-40 * MIN), deadline: at(26 * 60 * MIN), lastSign: at(-3 * MIN), tags: ['Vorrang']
		},
		{ id: 'claude-2', kind: 'claude', state: 'free' },
		{ id: 'claude-3', kind: 'claude', state: 'blocked', blockReason: 'Wochenziel', tags: ['pausiert'] },
		{ id: 'codex-1', kind: 'codex', state: 'running', project: 'Interne Werkzeuge', card: 'Lint-Regeln prüfen', job: 'job-4712', since: at(-12 * MIN), lastSign: at(-20_000) },
		{ id: 'sofort', kind: 'instant', state: 'free' }
	]
});

const cardID = () => task.id.slice(0, 8).toUpperCase();
function reportWithoutCardProject(): Report {
	const r = report();
	r.seats[0] = { ...r.seats[0], projectID: undefined, card: cardID() };
	r.seats[1] = { ...r.seats[1], state: 'running', project: project.name, projectID: project.id, taskID: '00000000-0000-4000-8000-000000000001' };
	r.seats[3] = { ...r.seats[3], card: 'ABCD1234' };
	return r;
}

// The seats here are doubles, so the server knows no machine of this account and would show "Läuft gerade" (card 9584F344).
const MACHINES = { url: '/v1/machines', method: 'GET', json: { serverTime: new Date().toISOString(), doneToday: 0, machines: [{ key: 'mac', name: 'Mac', kind: 'laptop', stale: false, capabilities: [] }] } } as const;
/** What the page should see: with the real route a PUT first, otherwise a double that answers GET /v1/seats from the same report. */
let lastPut = 0;
async function publish(r: Report | null, over: { stale?: boolean; ageMs?: number } = {}) {
	if (REAL) {
		await setMocks(page, []);
		if (r) {
			// Wait from the previous response so the server always has a full 5 s between reports.
			// Real server rate-limit window; the browser clock cannot advance it.
			await page.waitForTimeout(Math.max(0, lastPut + 5_200 - Date.now()));
			const res = await page.request.put('/v1/seats', { ...json, data: r });
			expect(res.status(), await res.text()).toBe(200);
			lastPut = Date.now();
		}
		return;
	}
	const snapshot = r ? { updatedAt: at(-(over.ageMs ?? 20_000)), stale: over.stale ?? false, ...r } : null;
	await setMocks(page, [MACHINES, { url: '/v1/seats', method: 'GET', json: { serverTime: at(0), snapshot } }]);
}
/** Always a double (stale and errors cannot be produced with the real server in a test run). */
async function simulate(rule: { status?: number; abort?: boolean; json?: unknown }) {
	await setMocks(page, [MACHINES, { url: '/v1/seats', method: 'GET', ...rule }]);
}

/** The PWA paints from the device copy of the last view (card 2ECC9F8C). It is dropped on a page without the app, so no pending write brings it back. */
async function forgetDeviceViews() {
	await page.goto('/health/live');
	await page.evaluate(() => new Promise<void>((done, fail) => {
		const request = indexedDB.deleteDatabase('todolino-views');
		request.onsuccess = () => done();
		request.onerror = () => fail(request.error);
	}));
}
/** Whether the device copy already holds the seats; it is written shortly after the page read them. */
const seatsKeptOnDevice = () => page.evaluate(() => new Promise<boolean>((done, fail) => {
	const open = indexedDB.open('todolino-views');
	open.onerror = () => fail(open.error);
	open.onsuccess = () => {
		const all = open.result.transaction('accounts').objectStore('accounts').getAll();
		all.onsuccess = () => {
			open.result.close();
			done((all.result as [string, unknown][][]).flat().some(([key]) => key === 'seats'));
		};
	};
}));

const view = () => page.getByTestId('seats-view');
const tile = (id: string) => page.locator(`[data-testid="seat-tile"][data-seat="${id}"]`);

async function noOverflow(label: string) {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

async function scheme(mode: 'light' | 'dark') {
	// The saved preference wins over the system setting, so it is changed first.
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	// No fade-in running while the picture is taken.
	await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
	await page.reload();
	await expect(view()).toBeVisible();
	if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Plätze Tester');
	await installMocks(page);
	recordPageErrors(page, problems);
	await page.setViewportSize({ width: 1280, height: 1000 });
	const made = await page.request.post('/v1/projects', { ...json, data: { name: project.name } });
	expect(made.ok()).toBeTruthy();
	project = { ...project, ...((await made.json()) as { id: string }) };
	const card = await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: task.title, description } });
	expect(card.ok()).toBeTruthy();
	task = { ...task, ...((await card.json()) as { id: string }) };
});
test.afterAll(async () => {
	await page?.context().close();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

test('without a snapshot the page says what is missing', async () => {
	await publish(null);
	await page.goto('/seats');
	await expect(page.getByTestId('seats-heading')).toHaveText('Plätze');
	await expect(page.getByTestId('seats-empty')).toContainText('Noch keine Plätze');
	await expect(page.getByTestId('seats-empty')).toContainText('Hier erscheinen Plätze, sobald in deinem Konto welche belegt sind oder jemand aus deinen Teams seine Plätze mit dir teilt.');
	await expect(page.getByTestId('seat-tile')).toHaveCount(0);
	await expect(page.getByTestId('seats-stale')).toHaveCount(0);
});

test('the entry "Jetzt" opens the view with the keyboard', async () => {
	await publish(report());
	await page.goto('/for-you');
	const entry = page.getByTestId('area-now');
	await entry.focus();
	await expect(entry).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/now$/);
	await expect(entry).toHaveAttribute('aria-current', 'page');
	await expect(view()).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
});

test('seats the Brain left out still count in the summary', async () => {
	// Card 15E7AF83, acceptance R4: at most 24 tiles; the rest comes as numbers in the header.
	const r = report();
	r.header = { ...r.header, hiddenRunning: 8, hiddenBlocked: 1, nextReset: undefined };
	await publish(r);
	await page.goto('/seats');
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
	await expect(page.getByTestId('seats-summary')).toHaveText('1 von 13 Plätzen frei · 10 belegt · 2 gesperrt');
	// Without a reported reset there is no cell with a dash (card 15E7AF83).
	await expect(page.getByTestId('seats-reset')).toHaveCount(0);
	await expect(page.getByTestId('seats-codex')).toBeVisible();
});

test('header, groups and tiles show what the Brain reported', async () => {
	await publish(report());
	await page.goto('/seats');
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);

	await expect(page.getByTestId('seats-ampel')).toContainText('Gelb');
	await expect(page.getByTestId('seats-free-for-brain')).toContainText('1,52 Konten');
	await expect(page.getByTestId('seats-codex')).toContainText('34 % verbraucht');
	await expect(page.getByTestId('seats-codex')).toContainText('50 % erlaubt');
	await expect(page.getByTestId('seats-reset')).toContainText(/\d\d\.\d\d\., \d\d:\d\d \(in [23] Std\.\)/);
	await expect(page.getByTestId('seats-note')).toContainText('Wochenziel-Bremse');
	await expect(page.getByTestId('seats-summary')).toHaveText('1 von 4 Plätzen frei · 2 belegt · 1 gesperrt');
	await expect(page.getByTestId('seats-last-report')).toContainText('Letzte Meldung');
	await expect(page.getByTestId('seats-stale')).toHaveCount(0);

	// Claude and Codex seats share one grid; only the instant seat has a heading of its own (card 811C8548).
	await expect(page.getByTestId('seats-group')).toHaveCount(2);
	await expect(page.getByTestId('seats-group').nth(0).getByRole('heading', { level: 3 })).toContainText('Claude-Plätze');
	await expect(page.getByTestId('seats-group').nth(0).getByRole('heading', { level: 3 })).toContainText('Codex-Platz');
	await expect(page.getByTestId('seats-group').nth(1).getByRole('heading', { level: 3 })).toContainText('Sofort-Platz');
	await expect(page.getByRole('list', { name: /Claude-Plätze/ }).getByRole('listitem')).not.toHaveCount(0);

	const busy = tile('claude-1');
	await expect(busy).toHaveAttribute('data-state', 'running');
	await expect(busy.getByTestId('seat-state')).toHaveText('Belegt');
	await expect(busy.getByTestId('seat-project')).toContainText(project.name);
	// Who works on what, with the way to the card (card DF6045E5); the rest of the picture stays in the Pipeline.
	await expect(busy.getByRole('button', { name: `Karte „${task.title}“ öffnen` })).toBeVisible();
	await expect(busy.getByTestId('seat-tag')).toHaveText(['Vorrang']);
	for (const id of ['seat-job', 'seat-since', 'seat-last-sign', 'seat-deadline']) {
		await expect(busy.getByTestId(id)).toHaveCount(0);
	}

	await expect(tile('claude-2')).toHaveAttribute('data-state', 'free');
	await expect(tile('claude-2').getByTestId('seat-state')).toHaveText('Frei');
	await expect(tile('claude-2')).toContainText('Bereit für den nächsten Auftrag.');
	await expect(tile('claude-3')).toHaveAttribute('data-state', 'blocked');
	await expect(tile('claude-3').getByTestId('seat-state')).toHaveText('Gesperrt');
	await expect(tile('claude-3').getByTestId('seat-reason')).toHaveText('Grund: Wochenziel');
	await expect(tile('codex-1').getByTestId('seat-project')).toContainText('Interne Werkzeuge');
	await expect(tile('codex-1').getByRole('button')).toHaveCount(0);
	await expect(tile('codex-1').getByTestId('seat-card')).toContainText('Die Meldung enthält keinen Link zur Karte.');
	await expect(tile('sofort')).toHaveAttribute('data-kind', 'instant');
});

test('Pipeline opens the card of an occupied seat', async () => {
	await publish(report());
	await page.goto('/machines');
	await page.getByRole('button', { name: 'In Arbeit', exact: true }).click();
	const open = tile('claude-1').getByRole('button', { name: `Karte „${task.title}“ öffnen` });
	await expect(open).toHaveText(`Karte „${task.title}“ öffnen`);
	await open.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await expect(page.getByTestId('card-dialog')).toHaveAttribute('aria-label', task.title);
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('card-dialog')).toHaveCount(0);
});

test('a seat opens its card by task ID without a project ID and omits the action without a card', async () => {
	await publish(reportWithoutCardProject());
	await page.goto('/machines');
	await page.getByRole('button', { name: 'In Arbeit', exact: true }).click();
	await expect(tile('claude-2').getByTestId('seat-project')).toContainText(project.name);
	await expect(tile('claude-2').getByTestId('seat-card')).toHaveCount(0);
	await expect(tile('claude-2').getByRole('link').or(tile('claude-2').getByRole('button'))).toHaveCount(0);
	await expect(tile('codex-1').getByTestId('seat-card')).toContainText('Gemeldete Karte: ABCD1234');
	await expect(tile('codex-1').getByTestId('seat-card')).toContainText('Die Meldung enthält keinen Link zur Karte.');

	const open = tile('claude-1').getByRole('button', { name: `Karte „${cardID()}“ öffnen` });
	await expect(open).toBeVisible();
	await expect(open).toHaveText(`Karte „${cardID()}“ öffnen`);
	const action = (await open.boundingBox())!;
	const row = (await tile('claude-1').getByTestId('seat-card').boundingBox())!;
	expect(action.width, 'blank space beside the action stays outside its hit target').toBeLessThan(row.width);
	await open.click();
	const dialog = page.getByTestId('card-dialog');
	await expect(dialog).toHaveAttribute('aria-label', task.title);
	// UX step 2: the card window is the task window; its project link leads into the project.
	await dialog.getByTestId('side-project-link').click();
	await expect(page).toHaveURL(new RegExp(`/project/${project.id}(/list|/overview)?$`));
});

test('a stale snapshot says when the Brain last reported', async () => {
	await simulate({ json: { serverTime: at(0), snapshot: { updatedAt: at(-STALE_REPORT_AGE), stale: true, ...report() } } });
	await page.goto('/seats');
	const note = page.getByTestId('seats-stale');
	await expect(note).toContainText('Letzte Meldung vor 47 Min.');
	await expect(note).toContainText('veraltet');
	await expect(page.getByTestId('seats-last-report')).toHaveCount(0);
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
});

test('a failed first load shows an error with retry, then the data', async () => {
	// Publish before opening the page so live refresh cannot clear the error before the retry click.
	if (REAL) await publish(report());
	await forgetDeviceViews();
	await simulate({ abort: true });
	await page.goto('/seats');
	await expect(page.getByTestId('seats-error')).toContainText('Die Plätze konnten nicht geladen werden.');
	if (REAL) await setMocks(page, []);
	else await publish(report());
	await page.getByTestId('seats-error').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
	await expect(page.getByTestId('seats-error')).toHaveCount(0);
});

test('a failed load after an earlier visit keeps the last state and says so', async () => {
	await publish(report());
	await page.goto('/seats');
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
	await expect.poll(seatsKeptOnDevice).toBe(true);
	await simulate({ abort: true });
	await page.reload();
	await expect(page.getByTestId('seats-refresh-failed')).toContainText('Aktualisierung fehlgeschlagen');
	await expect(page.getByTestId('seat-tile')).toHaveCount(5);
	await expect(page.getByTestId('seats-error')).toHaveCount(0);
});

for (const width of [320, 390, 1280]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`${width} px, ${mode}: the view fits the screen`, async () => {
			// Tall enough for the whole view in one picture.
			await page.setViewportSize({ width, height: width === 1280 ? 1250 : 2300 });
			await publish(reportWithoutCardProject());
			await page.goto('/seats');
			await expect(page.getByTestId('seat-tile')).toHaveCount(5);
			await scheme(mode);
			await expect(page.getByTestId('seat-tile')).toHaveCount(5);
			await expect(tile('codex-1').getByTestId('seat-card')).toBeVisible();
			await noOverflow(`${width} px ${mode}`);
			// One column on a phone, two on a wide screen.
			const a = (await tile('claude-1').boundingBox())!;
			const b = (await tile('claude-2').boundingBox())!;
			if (width < 600) expect(Math.abs(a.x - b.x), 'one column').toBeLessThan(2);
			else expect(b.x, 'two columns').toBeGreaterThan(a.x + a.width / 2);
			const name = `${width}-${mode === 'light' ? 'hell' : 'dunkel'}`;
			if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/uebersicht-${name}.png`, fullPage: false });
			if (process.env.E2E_SEATS_SHOTS && width !== 320 && test.info().project.name === 'chromium') {
				await tile('codex-1').screenshot({ path: `${SHOTS}/codex-${name}.png` });
			}
			// Stale and empty variant once per size in the light scheme.
			if (mode === 'light') {
				await simulate({ json: { serverTime: at(0), snapshot: { updatedAt: at(-STALE_REPORT_AGE), stale: true, ...report() } } });
				await page.reload();
				await expect(page.getByTestId('seats-stale')).toBeVisible();
				await noOverflow(`${width} px stale`);
				if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/veraltet-${name}.png`, fullPage: false });
				await simulate({ json: { serverTime: at(0), snapshot: null } });
				await page.reload();
				await expect(page.getByTestId('seats-empty')).toBeVisible();
				await noOverflow(`${width} empty`);
				if (test.info().project.name === 'chromium') await page.screenshot({ path: `${SHOTS}/leer-${name}.png`, fullPage: false });
			}
			if (WALKTHROUGH && width !== 320 && test.info().project.name === 'chromium') {
				await publish(reportWithoutCardProject());
				await page.goto('/machines');
				await page.setViewportSize({ width, height: 1100 });
				await page.getByRole('button', { name: 'In Arbeit', exact: true }).click();
				const open = tile('claude-1').getByRole('button', { name: `Karte „${cardID()}“ öffnen` });
				await expect(open).toBeVisible();
				await page.screenshot({ path: `${SHOTS}/aktion-${name}.png` });
				await open.click();
				const dialog = page.getByTestId('card-dialog');
				await expect(dialog).toHaveAttribute('aria-label', task.title);
				await expect(dialog.getByTestId('card-description')).toHaveText(description);
				await expect(dialog.getByText('Keine Anhänge.', { exact: true })).toBeVisible();
				await expect(dialog.getByText('Noch keine Nachrichten. Schreib die erste.', { exact: true })).toBeVisible();
				if (width === 390) await page.screenshot({ path: `${SHOTS}/dialog-${name}.png` });
				// UX step 2: the card window is the task window; its project link leads into the project.
				const toProject = dialog.getByTestId('side-project-link');
				await toProject.click({ trial: true });
				const stage = width === 390 ? 'zur-aufgabe' : 'dialog';
				await page.screenshot({ path: `${SHOTS}/${stage}-${name}.png` });
				await toProject.click();
				await expect(page).toHaveURL(new RegExp(`/project/${project.id}(/list|/overview)?$`));
				await expect(page.getByTestId('task-heading')).toHaveText(project.name);
				await expect(dialog).toHaveCount(0);
				await expect(page.getByTestId('task-item').filter({ hasText: task.title })).toBeVisible();
				await page.screenshot({ path: `${SHOTS}/projekt-${name}.png` });
			}
		});
	}
}

test.beforeAll(() => {
	mkdirSync(SHOTS, { recursive: true });
});
