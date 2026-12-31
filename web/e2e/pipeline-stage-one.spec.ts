import { expect, test, type Page, type Route } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { recordPageErrors } from './support/pageErrors';
import { forgetPages } from './support/device';
import { signedInPage } from './support/session';

test.use({ serviceWorkers: 'block' });

const minute = 60_000;
const shots = process.env.E2E_PIPELINE_SHOTS;
const titles = {
	queue: 'Barrierefreie Navigation ausbauen',
	upNext: 'Kalender: Wochenansicht',
	lastUpNext: 'Startseite schneller öffnen',
	running: 'Bilder für den Projektüberblick aufbereiten',
	stuck: 'Import für den Monatsbericht reparieren',
	waiting: 'Antwort zur Startseite einarbeiten',
	testing: 'Suche auf dem Handy prüfen',
	review: 'Neue Kalenderansicht ansehen',
	checking: 'Fehler beim Öffnen gespeicherter Filter prüfen',
	move: 'Wochenplan für das Team ergänzen'
};

async function api<T>(page: Page, method: 'get' | 'post' | 'put' | 'patch', path: string, data?: unknown): Promise<T> {
	const result = await page.request[method](path, method === 'get' ? undefined : { data: data ?? {} });
	expect(result.ok(), `${method} ${path}: ${result.status()} ${await result.text()}`).toBeTruthy();
	return (result.status() === 204 ? undefined : await result.json()) as T;
}

async function shot(page: Page, name: string, motion = false) {
	if (!shots) return;
	mkdirSync(shots, { recursive: true });
	await page.screenshot({ path: resolve(shots, name + '.png'), animations: motion ? 'allow' : 'disabled' });
}

async function stateShots(page: Page, state: string) {
	if (!shots) return;
	const viewport = page.viewportSize() ?? { width: 1280, height: 900 };
	const wasDark = await page.locator('html').evaluate((html) => html.classList.contains('dark'));
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		for (const mode of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: mode });
			await expect(page.locator('html')).toHaveClass(mode === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${state}, ${width} px, ${mode}` }).toBeLessThanOrEqual(width);
			await shot(page, `pipeline-${state}-${width}-${mode}`);
		}
	}
	await page.setViewportSize(viewport);
	await page.emulateMedia({ colorScheme: wasDark ? 'dark' : 'light' });
}

async function scrollPipelineStart(page: Page) {
	await page.getByTestId('view-heading').evaluate((element) => {
		for (let parent = element.parentElement; parent; parent = parent.parentElement) parent.scrollTop = 0;
		window.scrollTo(0, 0);
	});
}

async function fullPipelineShot(page: Page, width: number, mode: string) {
	if (!shots) return;
	const viewport = page.viewportSize();
	if (!viewport) return;
	await scrollPipelineStart(page);
	const height = await page.getByTestId('machines-view').evaluate((element) => Math.ceil(element.getBoundingClientRect().bottom + 84));
	await page.setViewportSize({ width, height: Math.max(viewport.height, height) });
	await shot(page, `pipeline-vollstaendig-${width}-${mode}`);
	await page.setViewportSize(viewport);
}

test('the account pipeline, its live transitions, capacity handoff, states and account boundaries', async ({ browser, page: guest }) => {
	test.setTimeout(120_000);
	const owner = await signedInPage(browser, 'Lino');
	owner.setDefaultTimeout(10_000);
	const problems: string[] = [];
	recordPageErrors(owner, problems);
	const pipeline = owner.getByTestId('machines-view');
	const stage = (id: string) => pipeline.getByTestId(`pipeline-stage-${id}`);
	async function expectStageCard(id: string, label: string, title: string) {
		await stage(id).getByRole('button', { name: label, exact: true }).click();
		const dialog = owner.getByRole('dialog', { name: label, exact: true });
		await expect(dialog).toContainText(title);
		await owner.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
	}

	await owner.goto('/for-you');
	// Without a machine of its own the entry and the page are "Läuft gerade" (card 9584F344).
	await owner.getByRole('link', { name: 'Läuft gerade', exact: true }).click({ timeout: 7_000 });
	await expect(owner).toHaveURL(/\/machines$/);
	await expect(owner.getByTestId('running-empty')).toContainText('Gerade läuft nichts.');

	const me = (await api<{ id: string }>(owner, 'get', '/v1/me')).id;
	const project = (await api<{ id: string }>(owner, 'post', '/v1/projects', { name: 'Todolino' })).id;
	const weather = (await api<{ id: string }>(owner, 'post', '/v1/projects', { name: 'Wetter' })).id;
	const ids = new Map<string, string>();
	for (const title of Object.values(titles)) {
		ids.set(title, (await api<{ id: string }>(owner, 'post', '/v1/tasks', { projectID: title === titles.testing ? weather : project, title })).id);
	}
	for (const title of [titles.running, titles.stuck, titles.move]) {
		const path = `/v1/tasks/${ids.get(title)}/acceptance-criteria`;
		for (const [index, text] of ['Vorgaben geprüft', 'Entwurf erstellt', 'Beispiel erfasst', 'Tests grün', 'Ergebnis dokumentiert'].entries()) {
			const criterion = await api<{ id: string; version: number }>(owner, 'post', path, { text });
			if (index < (title === titles.running ? 2 : 1)) {
				await api(owner, 'patch', `${path}/${criterion.id}`, { version: criterion.version, completed: true });
			}
		}
	}
	await api(owner, 'post', `/v1/tasks/${ids.get(titles.review)}/review`, { summary: 'Die Kalenderansicht ist bereit zum Ansehen.', assigneeID: me });
	const task = (title: string) => ({ project: title === titles.testing ? 'Wetter' : 'Todolino', projectID: title === titles.testing ? weather : project, taskID: ids.get(title), card: title });
	const since = new Date(Date.now() - 48 * minute).toISOString();
	const working = (id: string, title: string) => ({ ...task(title), id, kind: 'claude', state: 'running', since,
		verdict: { kind: 'working', since }, activity: 'Arbeitet am aktuellen Entwurf.' });
	const snapshot = {
		header: { ampel: 'gruen', freeForBrain: 2, nextReset: new Date(Date.now() + 2 * 60 * minute).toISOString() },
		seats: [
			working('claude-1', titles.running),
			{ ...working('claude-2', titles.stuck), verdict: { kind: 'stuck', since, text: 'Der letzte Test ist abgebrochen.' }, activity: 'Prüft den Import der Zeiten.' },
			{ id: 'claude-3', kind: 'claude', state: 'free' },
			{ id: 'codex-1', kind: 'codex', state: 'blocked', blockReason: 'Wochenziel erreicht.' }
		],
		queue: [
			{ ...task(titles.queue), id: 'queue-nav', type: 'folge', rank: 1, priority: 1, since },
			{ ...task(titles.move), id: 'queue-week', type: 'folge', rank: 2, priority: 2, since },
			{ ...task(titles.upNext), id: 'queue-calendar', type: 'folge', rank: 3, priority: 3, since },
			{ ...task(titles.lastUpNext), id: 'queue-start', type: 'folge', rank: 4, since },
			{ ...task(titles.waiting), id: 'queue-answer', type: 'wartet', since, reason: 'Wartet auf deine Antwort zum Text der Startseite.' },
			{ ...task(titles.testing), id: 'queue-test', type: 'rechenlauf', since, reason: 'Der Handy-Test läuft.' },
			{ ...task(titles.review), id: 'queue-review', type: 'pruefung', since },
			{ ...task(titles.checking), id: 'queue-check', type: 'pruefung', since, reviewer: 'Prüfdienst' }
		],
		orders: [{ id: 'order-1', text: 'Vorbereitung für den Wochenrückblick', status: 'open' }]
	};
	let lastReport = 0;
	async function report(data: unknown) {
		const wait = lastReport + 5_100 - Date.now();
		if (wait > 0) await new Promise((done) => setTimeout(done, wait));
		await api(owner, 'put', '/v1/seats', data);
		lastReport = Date.now();
	}
	await report(snapshot);
	await owner.reload();
	const jobs = pipeline.getByTestId('machine-jobs');
	await expectStageCard('ready', 'Wartet auf Platz', titles.move);
	await expect(jobs).toContainText(titles.running);
	await expect(stage('work')).toContainText(/Stau/);
	const workHeader = stage('work').getByRole('button', { name: 'In Arbeit', exact: true });
	await expect(workHeader).toContainText('2 von 4 Plätzen belegt');
	await expect(pipeline.getByTestId('figure-working')).toHaveAttribute('data-count', '2');
	await expectStageCard('waiting', 'Wartet auf Antwort', titles.waiting);
	await expectStageCard('test', 'Test', titles.testing);
	await expectStageCard('review', 'Abnahme', titles.review);
	await expect(stage('review')).toContainText('Wartet auf dich');
	await expect(jobs.getByRole('progressbar', { name: 'Erledigte Kriterien' }).first()).toHaveAttribute('aria-valuenow', '2');
	for (const station of ['merge', 'release', 'use']) {
		await expect(stage(station)).toContainText('Noch keine Meldung');
		await expect(stage(station)).not.toContainText(/\b0\b/);
	}
	await pipeline.getByTestId('pipeline-order').locator('summary').click();
	await expect(pipeline.getByText('Vorbereitung für den Wochenrückblick')).toBeVisible();
	await pipeline.getByTestId('pipeline-order').locator('summary').click();
	for (const width of [1280, 390]) {
		await owner.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		for (const mode of ['light', 'dark'] as const) {
			await owner.emulateMedia({ colorScheme: mode, reducedMotion: 'no-preference' });
			await expect(owner.locator('html')).toHaveClass(mode === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
			expect(await owner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
			await shot(owner, `pipeline-${width}-${mode}`);
			await fullPipelineShot(owner, width, mode);
		}
	}
	await owner.setViewportSize({ width: 1280, height: 900 });
	// Its work is on no machine, so the picture names it only on demand (card E75AC633).
	await pipeline.getByRole('button', { name: /^Alle Projekte zeigen/ }).click();
	const wetter = pipeline.getByRole('button', { name: /^Wetter/ });
	await wetter.click();
	await expect(wetter).toHaveAttribute('aria-pressed', 'true');
	await expectStageCard('test', 'Test', titles.testing);
	await expect(stage('work')).not.toContainText(titles.running);
	const search = pipeline.getByRole('searchbox', { name: 'Karte suchen' });
	await search.fill('Monatsbericht');
	await expect(pipeline.getByText('0 Karten gefunden.')).toBeVisible();
	await pipeline.getByRole('button', { name: 'Alle anzeigen' }).click();
	const result = pipeline.locator('#pipeline-search-results').getByRole('button', { name: /Monatsbericht/ });
	await expect(result).toContainText('In Arbeit');
	await result.click();
	await expect(owner.getByRole('dialog', { name: titles.stuck })).toBeVisible();
	await owner.keyboard.press('Escape');
	await search.clear();

	await pipeline.getByRole('link', { name: 'Jetzt', exact: true }).click();
	const capacity = owner.getByTestId('seats-view');
	await expect(capacity.getByTestId('seats-ampel')).toBeVisible();
	await expect(capacity.getByText('Wochenziel erreicht.')).toBeVisible();
	// Card DF6045E5: "Jetzt" names who works on which card, with a link. Queue and orders stay in the Pipeline.
	await expect(capacity.getByTestId('seat-card').filter({ hasText: titles.running }).getByRole('button')).toBeVisible();
	await expect(capacity.getByText(titles.queue)).toHaveCount(0);
	await expect(capacity.getByText('Vorbereitung für den Wochenrückblick')).toHaveCount(0);
	await shot(owner, 'plaetze-1280-dark');
	await capacity.getByRole('link', { name: 'Rechner', exact: true }).click();
	await expect(owner).toHaveURL(/\/machines$/);

	const ready = stage('ready');
	await ready.getByRole('button', { name: 'Wartet auf Platz' }).click();
	await expect(owner.getByRole('dialog')).toBeVisible();
	await shot(owner, 'pipeline-bereit-aktion');
	await owner.keyboard.press('Escape');
	await expect(owner.getByRole('dialog')).toHaveCount(0);
	await expect(ready.getByRole('button', { name: 'Wartet auf Platz' })).toBeFocused();
	await ready.getByRole('button', { name: 'Wartet auf Platz' }).click();
	await owner.getByRole('dialog').getByTestId('queue-tile').filter({ hasText: titles.queue }).getByRole('button', { name: /Sofort starten/ }).click();
	await expect(owner.getByRole('dialog').getByTestId('queue-done')).toBeVisible();
	expect((await api<{ snapshot: { queue: { id: string; wish?: string }[] } }>(owner, 'get', '/v1/seats'))
		.snapshot.queue.find((entry) => entry.id === 'queue-nav')?.wish).toBe('startNow');
	await owner.keyboard.press('Escape');

	const move = { ...snapshot, seats: snapshot.seats.map((seat) => seat.id === 'claude-3' ? working(seat.id, titles.move) : seat),
		queue: snapshot.queue.filter((entry) => entry.id !== 'queue-week') };
	await report(move);
	await expect(jobs).toContainText(titles.move, { timeout: 15_000 });
	await expect(workHeader).toContainText('3 von 4 Plätzen belegt');
	await expect(pipeline.getByTestId('figure-working')).toHaveAttribute('data-count', '3');
	const changes = pipeline.getByTestId('pipeline-new');
	await expect(changes).toContainText(titles.move);
	await expect(changes.locator('li time').first()).toBeVisible();
	const newWork = changes.getByRole('button').filter({ hasText: titles.move });
	await expect(newWork).toContainText('Arbeitet am aktuellen Entwurf.');
	await expect(jobs.getByTestId('machine-job').filter({ hasText: titles.running })).toBeVisible();
	const visitTime = changes.locator('h3 time');
	await expect(visitTime).toBeVisible();
	const seenAt = await visitTime.getAttribute('datetime');
	expect(seenAt ?? '').toMatch(/^\d{4}-\d{2}-\d{2}T/);
	const markSeen = changes.getByRole('button', { name: 'Alles als gesehen markieren' });
	const textLines = await markSeen.evaluate((button) => {
		const range = document.createRange();
		range.selectNodeContents(button);
		return range.getClientRects().length;
	});
	expect(textLines).toBe(1);
	expect(await markSeen.evaluate((button) => {
		const overview = button.closest('section')!;
		const insets = getComputedStyle(overview);
		const rightEdge = overview.getBoundingClientRect().right - parseFloat(insets.paddingRight) - parseFloat(insets.borderRightWidth);
		return button.getBoundingClientRect().right <= rightEdge + 0.5;
	})).toBe(true);
	await shot(owner, 'pipeline-neu-nach-wechsel');
	if (shots) {
		await owner.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		for (const width of [1280, 1600, 390]) {
			await owner.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			for (const mode of ['light', 'dark'] as const) {
				await owner.emulateMedia({ colorScheme: mode });
				await expect(owner.locator('html')).toHaveClass(mode === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
				await fullPipelineShot(owner, width, mode);
			}
		}
		await owner.setViewportSize({ width: 1280, height: 900 });
	}
	await owner.reload();
	await expect(changes).toContainText(titles.move);
	expect(await visitTime.getAttribute('datetime')).toBe(seenAt);
	await markSeen.click();
	await expect(changes).not.toContainText(titles.move);
	expect(await visitTime.getAttribute('datetime')).not.toBe(seenAt);
	await owner.evaluate((id) => {
		const key = `todo.pipeline.visit.${id}`;
		const { items } = JSON.parse(localStorage.getItem(key) ?? '{}');
		localStorage.setItem(key, JSON.stringify(items));
	}, me);
	await owner.reload();
	await expect(changes).toContainText('Keine neuen Änderungen.');
	await expect(visitTime).toHaveCount(0);
	const extraSeats = Array.from({ length: 11 }, (_, i) => ({
		...working(`claude-${i + 10}`, `Auftrag ${i + 10} prüfen`), taskID: undefined
	}));
	await report({ ...move, seats: [...move.seats, ...extraSeats] });
	await expect(workHeader).toContainText('14 von', { timeout: 15_000 });
	await owner.setViewportSize({ width: 390, height: 844 });
	expect(await owner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
	await owner.setViewportSize({ width: 1280, height: 900 });
	await owner.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
	await report({ ...move, seats: snapshot.seats, queue: [...move.queue,
		{ ...task(titles.move), id: 'queue-week', type: 'rechenlauf', since, reason: 'Der Wochenplan wird geprüft.' }] });
	await expect(stage('test')).toContainText('2', { timeout: 15_000 });
	await expect(pipeline.getByTestId('pipeline-new')).toContainText(titles.move);

	const endpoint = '**/v1/seats';
	let retrying = false;
	let finishRetry!: () => void;
	const retryGate = new Promise<void>((done) => { finishRetry = done; });
	const refreshFault = async (route: Route) => {
		if (!retrying) {
			await route.fulfill({ status: 503, body: '' });
			return;
		}
		await retryGate;
		await route.continue();
	};
	await owner.route(endpoint, refreshFault);
	await report({ ...move, seats: snapshot.seats, queue: [...move.queue,
		{ ...task(titles.move), id: 'queue-week', type: 'rechenlauf', since, reason: 'Der Wochenplan wird geprüft.' }] });
	await expect(pipeline.getByRole('alert')).toContainText('Die Rechner konnten nicht aktualisiert werden.', { timeout: 15_000 });
	await expect(stage('test')).toContainText('2');
	await shot(owner, 'pipeline-fehler-mit-letztem-stand');
	retrying = true;
	try {
		await pipeline.getByRole('button', { name: 'Erneut versuchen' }).click();
	} finally {
		finishRetry();
	}
	await expect(pipeline.getByRole('alert')).toHaveCount(0);
	await owner.unroute(endpoint, refreshFault);

	let unblock!: () => void;
	const paused = new Promise<void>((done) => { unblock = done; });
	await owner.route(endpoint, async (route) => {
		await paused;
		await route.fulfill({ status: 503, body: '' });
	}, { times: 1 });
	// A device that has not seen the page: otherwise the last state is on screen at once instead of the placeholder.
	const url = await forgetPages(owner);
	await owner.goto(url, { waitUntil: 'domcontentloaded' });
	await expect(pipeline.getByTestId('pipeline-loading')).toBeVisible();
	await stateShots(owner, 'laden');
	unblock();
	await expect(pipeline.getByRole('alert')).toContainText('Die Rechner konnten nicht geladen werden.');
	await stateShots(owner, 'fehler');
	await pipeline.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expectStageCard('test', 'Test', titles.move);

	await owner.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'dark' });
	await owner.clock.install();
	await owner.reload();
	await expect(stage('test')).toContainText('2');
	await owner.clock.fastForward(16 * minute);
	await expect(pipeline.getByTestId('pipeline-stale')).toContainText(/Letzter Stand/);
	await expect(stage('test')).toContainText('2');
	await stateShots(owner, 'veraltet');

	const invite = (await api<{ token: string }>(owner, 'post', '/v1/invitations')).token;
	const member = await signedInPage(browser, 'Vaty', invite);
	const memberID = (await api<{ id: string }>(member, 'get', '/v1/me')).id;
	expect(memberID).not.toBe(me);
	const team = (await api<{ id: string }>(owner, 'post', '/v1/teams', { name: 'Testteam' })).id;
	await api(owner, 'put', `/v1/teams/${team}/members`, { userID: memberID, isAdmin: false });
	await api(member, 'post', `/v1/teams/${team}/accept`);
	const shared = await api<{ snapshot: unknown; shared: unknown[] }>(member, 'get', '/v1/seats');
	expect(shared.snapshot).toBeNull();
	expect(shared.shared.length).toBeGreaterThan(0);
	await member.goto('/machines');
	// A team member without a machine of their own: the work of readable projects, none here, and no machine names.
	await expect(member.getByTestId('view-heading')).toHaveText('Läuft gerade');
	await expect(member.getByTestId('running-empty')).toBeVisible();
	await expect(member.getByText(titles.stuck)).toHaveCount(0);
	await expect(member.getByRole('button', { name: /Sofort starten/ })).toHaveCount(0);
	await member.context().close();

	const guestURL = new URL('/pipeline', owner.url());
	const guestSeats = await guest.request.get(new URL('/v1/seats', guestURL).href);
	expect(guestSeats.status()).toBe(401);
	await guest.goto(guestURL.href);
	await expect(guest.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();
	await expect(guest.getByTestId('machines-view')).toHaveCount(0);
	expect(problems).toEqual([]);
	await owner.context().close();
});
