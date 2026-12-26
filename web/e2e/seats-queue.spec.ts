import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { installMocks, setMocks } from './support/fetchMock';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

// Card 15E7AF83 part 2: the queue on the seats page, Lino's choice A "Rangliste" (0433591A) and 1BB8EFC2 ("Auf Nr. 1 setzen", priority 1
// stays in front: "Auf Nr. 2 setzen"). Real backend (contracts/seats.yaml 1.2.0): PUT /v1/seats with `queue`, POST /v1/seats/queue/{id}/wish.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/seats-queue.spec.ts --project=chromium      (scripts/web-check.sh seats-queue)
// Two accounts: Lino reports and wishes; Vaty (member of team LAB, may read "Kubus Website" only) sees the filtered queue without buttons.
// E2E_SEATS_QUEUE_SHOTS=<dir> writes the pictures for the review.
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_SEATS_QUEUE_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const MIN = 60_000;
const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

let lino: Page;
let vaty: Page;
const problems: string[] = [];
const kubus = { id: '', name: 'Kubus Website', cards: { impressum: '', team: '' } as Record<string, string> };
const formular = { id: '', name: 'Formular-Backend', cards: { mail: '', schluessel: '', vollmacht: '' } as Record<string, string> };
const short = (taskID: string) => taskID.slice(0, 8).toUpperCase();

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

type Entry = Record<string, unknown>;
/** The queue of the target picture: Kubus first (priority 1), then two Formular-Backend jobs; one waits on Lino, one on a test run, two are checked. */
function queue(): Entry[] {
	return [
		{
			id: 'f-kubus', type: 'folge', kind: 'claude', rank: 1, priority: 1, priorityLabel: 'Kubus', card: 'Impressum: neue Adresse', project: kubus.name, projectID: kubus.id,
			taskID: kubus.cards.impressum, deadline: at(26 * 60 * MIN), model: 'Opus 5.5', reason: 'Kubus hat Vorrang: startet als Erstes, sobald ein Platz frei ist.',
			since: at(-25 * MIN), konto: 1
		},
		{
			id: 'f-mail', type: 'folge', kind: 'claude', rank: 2, priority: 2, card: 'Bestätigungsmail mit Anhang', project: formular.name, projectID: formular.id,
			taskID: formular.cards.mail, deadline: at(3 * 24 * 60 * MIN), model: 'Sonnet 5.5', since: at(-50 * MIN)
		},
		{
			id: 'f-schluessel', type: 'folge', kind: 'codex', rank: 3, priority: 3, card: 'Schlüssel rotieren', project: formular.name, projectID: formular.id,
			taskID: formular.cards.schluessel, model: 'GPT-5.4 Codex', reason: 'Wartet auf den Codex-Platz.', since: at(-90 * MIN)
		},
		{ id: 'f-team', type: 'folge', kind: 'claude', rank: 4, priority: 3, card: 'Startseite: Team-Bereich', project: kubus.name, projectID: kubus.id, taskID: kubus.cards.team, model: 'Sonnet 5.5' },
		{
			id: 'f-vollmacht', type: 'wartet', kind: 'claude', card: 'Vollmacht für das Postfach', project: formular.name, projectID: formular.id, taskID: formular.cards.vollmacht,
			reason: 'Wartet auf deine Antwort: Welches Postfach soll die Bestätigung senden?', since: at(-3 * 60 * MIN)
		},
		{ id: 'f-test', type: 'rechenlauf', kind: 'claude', card: 'Lasttest Anmeldeformular', project: formular.name, projectID: formular.id, reason: 'Lasttest läuft noch etwa 20 Minuten.' },
		...['Logo tauschen', 'Footer-Links', 'Kontaktseite', 'Cookie-Hinweis'].map((card, i) => ({
			id: `f-p${i}`, type: 'pruefung', kind: 'claude', card, project: kubus.name, projectID: kubus.id, since: at(-(i + 1) * 7 * MIN)
		}))
	];
}

type Instant = 'free' | 'running' | null;
function report(q: Entry[], instant: Instant = 'free') {
	const seats: Entry[] = [
		{ id: 'claude-1', kind: 'claude', state: 'running', project: kubus.name, projectID: kubus.id, card: 'Kontaktformular', since: at(-40 * MIN), lastSign: at(-2 * MIN) },
		{ id: 'claude-2', kind: 'claude', state: 'running', project: formular.name, projectID: formular.id, card: 'Spam-Schutz', since: at(-15 * MIN), lastSign: at(-1 * MIN) },
		{ id: 'codex-1', kind: 'codex', state: 'running', project: formular.name, projectID: formular.id, card: 'Lint-Regeln', since: at(-12 * MIN), lastSign: at(-20_000) }
	];
	if (instant === 'free') seats.push({ id: 'sofort', kind: 'instant', state: 'free' });
	if (instant === 'running') seats.push({ id: 'sofort', kind: 'instant', state: 'running', project: formular.name, projectID: formular.id, card: 'Schlüssel rotieren', taskID: formular.cards.schluessel, since: at(-MIN), lastSign: at(-10_000) });
	return {
		header: { ampel: 'gruen', freeForBrain: 0.4, codexUsedPct: 34, codexAllowedPct: 50, nextReset: at(3 * 60 * MIN) },
		seats,
		queue: q
	};
}

/** The server accepts one report per 5 s and account: wait from the previous answer. */
let lastPut = 0;
async function publish(r: unknown) {
	// Real server rate-limit window; the browser clock cannot advance it.
	await lino.waitForTimeout(Math.max(0, lastPut + 5_200 - Date.now()));
	const res = await lino.request.put('/v1/seats', { ...json, data: r });
	expect(res.status(), await res.text()).toBe(200);
	lastPut = Date.now();
}

const view = (p: Page) => p.getByTestId('seats-view').or(p.getByTestId('machines-view'));
const stage = (id: string) => lino.getByTestId(`pipeline-stage-${id}`);
const openReady = () => stage('ready').getByRole('button', { name: 'Wartet auf Platz', exact: true }).click();
const closeStage = () => lino.keyboard.press('Escape');
const ranked = (p: Page) => p.getByTestId('queue-order').getByTestId('queue-tile');
const numbered = (p: Page, id: string) => p.locator(`[data-testid="queue-order"] [data-testid="queue-tile"][data-entry="${id}"]`);
async function order(p: Page): Promise<string[]> {
	return ranked(p).evaluateAll((els) => els.map((e) => `${e.getAttribute('data-number')} ${e.getAttribute('data-entry')}`));
}

async function noOverflow(p: Page, label: string) {
	const w = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

async function scheme(p: Page, mode: 'light' | 'dark') {
	const current = (await (await p.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await p.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	await p.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	await p.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
	await p.reload();
	await expect(view(p)).toBeVisible();
	if (mode === 'dark') await expect(p.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(p.locator('html')).not.toHaveClass(/\bdark\b/);
}

async function shot(p: Page, name: string, opts: { fullPage?: boolean; top?: boolean } = {}) {
	if (!SHOTS) return;
	if (opts.top) await p.evaluate(() => window.scrollTo(0, 0));
	if ((p.viewportSize()?.width ?? 0) >= 1024) await expect(p.getByTestId('sidebar-teams')).toHaveText('Team LAB');
	await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: opts.fullPage ?? false });
}

async function account(browser: Browser, name: string, token?: string): Promise<{ page: Page; id: string }> {
	const page = await signedInPage(browser, name, token);
	page.setDefaultTimeout(12_000);
	await installMocks(page);
	await page.setViewportSize({ width: 1280, height: 1000 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	recordPageErrors(page, problems);
	return { page, id: (await call<{ id: string }>(page, 'get', '/v1/me')).id };
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	test.setTimeout(180_000);
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	({ page: lino } = await account(browser, 'Lino'));
	const invite = (await call<{ token: string }>(lino, 'post', '/v1/invitations')).token;
	const v = await account(browser, 'Vaty', invite);
	vaty = v.page;
	const teamID = (await call<{ id: string }>(lino, 'post', '/v1/teams', { name: 'LAB' })).id;
	await call(lino, 'put', `/v1/teams/${teamID}/members`, { userID: v.id, isAdmin: false });
	await call(vaty, 'post', `/v1/teams/${teamID}/accept`);
	for (const p of [kubus, formular]) {
		p.id = (await call<{ id: string }>(lino, 'post', '/v1/projects', { name: p.name })).id;
	}
	const titles: Record<string, string> = {
		impressum: 'Impressum: neue Adresse', team: 'Startseite: Team-Bereich', mail: 'Bestätigungsmail mit Anhang', schluessel: 'Schlüssel rotieren', vollmacht: 'Vollmacht für das Postfach'
	};
	for (const p of [kubus, formular]) {
		for (const key of Object.keys(p.cards)) p.cards[key] = (await call<{ id: string }>(lino, 'post', '/v1/tasks', { projectID: p.id, title: titles[key] })).id;
	}
	await call(lino, 'put', `/v1/projects/${kubus.id}/grants`, { principalType: 'person', principalID: v.id, role: 'read' });
	await publish(report(queue()));
});
test.afterAll(async () => {
	for (const p of [lino, vaty]) await p?.context().close();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

test('the queue lists the tiles in the order the Brain hands out seats, priority 1 in front', async () => {
	await lino.goto('/machines');
	await openReady();
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-mail', '3 f-schluessel', '4 f-team']);

	// Every detail of a tile is visible: card ID as link, title, project, deadline, priority, model, reason in plain text.
	const first = numbered(lino, 'f-kubus');
	await expect(first.getByTestId('queue-number')).toHaveText('1');
	await expect(first.getByTestId('queue-card-link')).toHaveText(short(kubus.cards.impressum));
	await expect(first.getByTestId('queue-title')).toHaveText('Impressum: neue Adresse');
	await expect(first.getByTestId('queue-project')).toContainText('Kubus Website');
	await expect(first.getByTestId('queue-deadline')).toContainText(/^Frist \d\d\.\d\d\., \d\d:\d\d$/);
	await expect(first.getByTestId('queue-priority')).toHaveText('Prio 1 · Kubus');
	await expect(first.getByTestId('queue-model')).toContainText('Opus 5.5');
	await expect(first.getByTestId('queue-reason')).toHaveText('Kubus hat Vorrang: startet als Erstes, sobald ein Platz frei ist.');
	await expect(numbered(lino, 'f-mail').getByTestId('queue-reason')).toHaveText('Bekommt den 2. Platz, der frei wird.');
	await expect(numbered(lino, 'f-team').getByTestId('queue-deadline')).toHaveText('ohne Frist');

	// Waiting is separate from tests and neither is presented as a jam without a verdict.
	await closeStage();
	await stage('waiting').getByRole('button', { name: 'Wartet auf Antwort', exact: true }).click();
	const waiting = lino.getByTestId('queue-stuck').getByTestId('queue-tile');
	await expect(waiting).toHaveCount(1);
	await expect(waiting.getByTestId('queue-type')).toHaveText('Wartet auf dich');
	await expect(waiting.getByTestId('queue-reason')).toHaveText('Wartet auf deine Antwort: Welches Postfach soll die Bestätigung senden?');
	await expect(stage('waiting')).not.toContainText('Stau');
	await closeStage();
	await stage('test').getByRole('button', { name: 'Test', exact: true }).click();
	const testing = lino.getByTestId('queue-test').getByTestId('queue-tile');
	await expect(testing.getByTestId('queue-type')).toHaveText('Test läuft');
	await expect(testing.getByTestId('queue-reason')).toHaveText('Lasttest läuft noch etwa 20 Minuten.');
	await closeStage();
	await stage('review').getByRole('button', { name: 'Abnahme', exact: true }).click();
	await expect(lino.getByTestId('queue-checking').getByRole('listitem')).toHaveCount(4);
	await closeStage();
	await openReady();


	// The instant slot is free: every numbered tile offers "Sofort starten".
	await expect(lino.getByTestId('queue-slot')).toHaveAttribute('data-state', 'free');
	await expect(lino.getByTestId('queue-slot')).toContainText('Frei');
	await expect(ranked(lino).getByTestId('queue-action')).toHaveText(['Sofort starten', 'Sofort starten', 'Sofort starten', 'Sofort starten']);
	await noOverflow(lino, 'desktop');
	await shot(lino, 'a-1280-hell-frei', { top: true });
});

test('"Sofort starten" promises the instant slot to that tile and the others move up', async () => {
	await numbered(lino, 'f-schluessel').getByRole('button', { name: /^Sofort starten/ }).click();
	await expect(lino.getByTestId('queue-done')).toHaveText(`${short(formular.cards.schluessel)} ist für den Sofort-Platz vorgemerkt.`);
	await expect(lino.getByTestId('queue-slot')).toHaveAttribute('data-state', 'starting');
	await expect(lino.getByTestId('queue-slot')).toContainText(`${short(formular.cards.schluessel)} Schlüssel rotieren ist für den Sofort-Platz vorgemerkt.`);
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-mail', '3 f-team']);

	// The server keeps the wish; the Brain reads it with get_seats.
	const own = (await call<{ snapshot: { queue: { id: string; wish?: string }[] } }>(lino, 'get', '/v1/seats')).snapshot.queue;
	expect(own.find((e) => e.id === 'f-schluessel')?.wish).toBe('startNow');
	await lino.reload();
	await openReady();
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-mail', '3 f-team']);
});

test('with the slot taken the button reads "Auf Nr. 2 setzen": priority 1 stays in front', async () => {
	// Nr. 1 is the Kubus job, Nr. 2 is already right behind it: only Nr. 3 has a button.
	await expect(numbered(lino, 'f-kubus').getByTestId('queue-action')).toHaveCount(0);
	await expect(numbered(lino, 'f-mail').getByTestId('queue-action')).toHaveCount(0);
	await expect(numbered(lino, 'f-team').getByTestId('queue-action')).toHaveText('Auf Nr. 2 setzen');
	await shot(lino, 'a-1280-hell-startet');
	await numbered(lino, 'f-team').getByRole('button', { name: /^Auf Nr\. 2 setzen/ }).click();
	await expect(lino.getByTestId('queue-done')).toHaveText(`${short(kubus.cards.team)} ist jetzt Nr. 2.`);
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-team', '3 f-mail']);
	await expect(numbered(lino, 'f-team').getByTestId('queue-reason')).toHaveText('Von dir vorgezogen, direkt hinter dem Vorrang-Auftrag.');
	await expect(numbered(lino, 'f-mail').getByTestId('queue-action')).toHaveText('Auf Nr. 2 setzen');
});

test('the Brain starts the instant job; dragging a tile onto the busy slot moves it behind priority 1', async () => {
	await publish(report(queue().filter((e) => e.id !== 'f-schluessel'), 'running'));
	await lino.reload();
	await openReady();
	const slot = lino.getByTestId('queue-slot');
	await expect(slot).toHaveAttribute('data-state', 'busy');
	await expect(slot).toContainText('Belegt');
	await closeStage();
	await stage('work').getByRole('button', { name: 'In Arbeit', exact: true }).click();
	await expect(lino.getByTestId('pipeline-detail')).toContainText('Schlüssel rotieren');
	await closeStage();
	await openReady();
	// The earlier wish survives the new report.
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-team', '3 f-mail']);
	await shot(lino, 'a-1280-hell-belegt');

	// Slot and tile both on screen (a scroll during the drag ends it), grabbed at the grip (top right), not on a button inside it.
	await lino.setViewportSize({ width: 1280, height: 1600 });
	const source = numbered(lino, 'f-mail');
	const box = (await source.boundingBox())!;
	await source.dragTo(slot, { sourcePosition: { x: box.width - 16, y: 16 } });
	await lino.setViewportSize({ width: 1280, height: 1000 });
	await expect(lino.getByTestId('queue-done')).toHaveText(`${short(formular.cards.mail)} ist jetzt Nr. 2.`);
	await expect.poll(() => order(lino)).toEqual(['1 f-kubus', '2 f-mail', '3 f-team']);
});

test('without a priority-1 job the button reads "Auf Nr. 1 setzen"', async () => {
	await publish(report(queue().filter((e) => e.id !== 'f-schluessel' && e.id !== 'f-kubus'), 'running'));
	await lino.reload();
	await openReady();
	await expect.poll(() => order(lino)).toEqual(['1 f-mail', '2 f-team']);
	await expect(numbered(lino, 'f-team').getByTestId('queue-action')).toHaveText('Auf Nr. 1 setzen');
	await numbered(lino, 'f-team').getByRole('button', { name: /^Auf Nr\. 1 setzen/ }).click();
	await expect(lino.getByTestId('queue-done')).toHaveText(`${short(kubus.cards.team)} ist jetzt Nr. 1.`);
	await expect.poll(() => order(lino)).toEqual(['1 f-team', '2 f-mail']);
	await expect(numbered(lino, 'f-team').getByTestId('queue-reason')).toHaveText('Von dir vorgezogen: bekommt den nächsten freien Platz.');
});

test('a refused wish says why, keeps the tile in place and can be tried again', async () => {
	await setMocks(lino, [{ url: '/v1/seats/queue/', method: 'POST', status: 409, json: { error: true, reason: 'not_startable' } }]);
	await numbered(lino, 'f-mail').getByRole('button', { name: /^Auf Nr\. 1 setzen/ }).click();
	const alert = lino.getByTestId('queue-error');
	await expect(alert).toHaveAttribute('role', 'alert');
	await expect(alert).toContainText('Vorziehen hat nicht geklappt: Der Auftrag wartet nicht mehr auf einen Platz. Der Auftrag wartet weiter an seiner Stelle.');
	await expect.poll(() => order(lino)).toEqual(['1 f-team', '2 f-mail']);
	await shot(lino, 'a-1280-hell-fehler');
	await setMocks(lino, []);
	await alert.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(lino.getByTestId('queue-error')).toHaveCount(0);
	await expect.poll(() => order(lino)).toEqual(['1 f-mail', '2 f-team']);
});

test('Vaty sees the filtered queue: numbers, priority and deadline, nothing of the secret project, no buttons', async () => {
	await publish(report(queue(), 'free'));
	const raw = await (await vaty.request.get('/v1/seats')).text();
	for (const secret of ['Bestätigungsmail', 'Schlüssel rotieren', 'Vollmacht', 'Opus 5.5', 'Sonnet 5.5', 'Kubus hat Vorrang', 'f-kubus', '"wish"', formular.id]) {
		expect(raw, `raw answer leaks "${secret}"`).not.toContain(secret);
	}
	await vaty.goto('/seats');
	const q = vaty.getByTestId('seats-queue');
	await expect(q.getByRole('heading', { level: 3, name: /^Warteschlange/ })).toHaveText('Warteschlange (4 warten · 2 hängen fest)');
	await expect(q.getByTestId('queue-member-hint')).toHaveText('Starten und Vorziehen kann nur Lino.');
	await expect(ranked(vaty)).toHaveCount(4);
	await expect(ranked(vaty).nth(0).getByTestId('queue-priority')).toHaveText('Prio 1 · Vorrang');
	await expect(ranked(vaty).nth(0).getByTestId('queue-title')).toHaveText('Impressum: neue Adresse');
	await expect(ranked(vaty).nth(1).getByTestId('queue-title-only')).toHaveText('Anderes Projekt');
	await expect(q.getByTestId('queue-other-hint')).toHaveText('Bei „Anderes Projekt“ fehlt dir der Zugriff. Lino kann es für dich freigeben.');
	await expect(q.getByTestId('queue-action')).toHaveCount(0);
	await expect(q.getByTestId('queue-model')).toHaveCount(0);
	await expect(q.getByTestId('queue-slot')).toHaveCount(0);
	await expect(vaty.getByTestId('queue-stuck').getByTestId('queue-type').first()).toHaveText('Wartet auf Lino');
	// Members get no reason text; the badge says it once.
	await expect(vaty.getByTestId('queue-stuck').getByTestId('queue-reason')).toHaveCount(0);
	await expect(q.getByTestId('queue-checking-count')).toHaveText('4 Aufträge fertig, in Prüfung');
	await noOverflow(vaty, 'member desktop');
	await shot(vaty, 'mitglied-1280-hell');
	// A member cannot wish.
	const res = await vaty.request.post('/v1/seats/queue/f-mail/wish', { ...json, data: { action: 'startNow' } });
	expect(res.status()).toBe(404);
});

test('on the phone Bereit opens the ranked queue with touch-sized controls', async () => {
	await lino.setViewportSize({ width: 390, height: 844 });
	await lino.goto('/machines');
	await noOverflow(lino, 'phone');
	await shot(lino, 'a-390-hell-oben');
	const ready = stage('ready').getByRole('button', { name: 'Wartet auf Platz', exact: true });
	expect((await ready.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await openReady();
	await expect(lino.getByTestId('queue-slot')).toBeInViewport();
	await shot(lino, 'a-390-hell-warteschlange');
	await closeStage();
	await expect(ready).toBeFocused();
	await lino.setViewportSize({ width: 1280, height: 1000 });
});

test('pictures in light and dark, phone and desktop (owner and member)', async () => {
	test.skip(!SHOTS, 'E2E_SEATS_QUEUE_SHOTS not set');
	test.setTimeout(120_000);
	for (const mode of ['light', 'dark'] as const) {
		const name = mode === 'light' ? 'hell' : 'dunkel';
		for (const [p, who] of [[lino, 'a'], [vaty, 'mitglied']] as const) {
			await p.setViewportSize({ width: 1280, height: 1000 });
			await p.goto(p === lino ? '/machines' : '/seats');
			await scheme(p, mode);
			if (p === lino) await openReady();
			await expect(p.getByTestId('seats-queue')).toBeVisible();
			await shot(p, `${who}-1280-${name}`);
			await p.setViewportSize({ width: 390, height: 844 });
			await p.reload();
			if (p === lino) await openReady();
			await p.getByTestId('seats-queue').scrollIntoViewIfNeeded();
			await p.getByTestId('seats-queue').evaluate((e) => e.scrollIntoView({ block: 'start' }));
			await shot(p, `${who}-390-${name}-warteschlange`);
		}
	}
	await scheme(lino, 'light');
	await scheme(vaty, 'light');
});

test('an empty queue says so in plain words', async () => {
	await lino.setViewportSize({ width: 1280, height: 1000 });
	await publish(report([], 'free'));
	await lino.goto('/machines');
	await expect(stage('ready')).toContainText('Leer');
	await openReady();
	await expect(lino.getByTestId('queue-empty')).toHaveText('Die Warteschlange ist leer. Aufträge, die auf einen Platz warten, erscheinen hier.');
	await expect(lino.getByTestId('queue-slot')).toHaveCount(0);
	await shot(lino, 'a-1280-hell-leer');
});
