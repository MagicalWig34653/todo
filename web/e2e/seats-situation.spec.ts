import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { installMocks } from './support/fetchMock';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

// Card 42EBA1D0 (Lino 4.12. 14:15) and card 382D5679: the seats page as a situation picture. Real backend (contracts/seats.yaml 1.3.0):
// PUT /v1/seats with verdict, activity, waitingFor, header.idleWithWork, queue[].reviewer and orders. Needs a fresh backend database.
//   scripts/web-check.sh seats-situation        E2E_SEATS_SITUATION_SHOTS=<dir> writes the pictures for the card (light/dark, 390 px/1280 px).
// Two accounts: Lino reports and sees everything; Vaty (member of team LAB) sees none of the situation texts.
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_SEATS_SITUATION_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const MIN = 60_000;
const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

let lino: Page;
let vaty: Page;
let linoID = '';
const problems: string[] = [];
const project = { id: '', name: 'Todolino' };
const cards = { lagebild: '', tageslinks: '', export: '', mail: '' } as Record<string, string>;
let questionID = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

type Obj = Record<string, unknown>;
function report(): Obj {
	const base = { kind: 'claude', state: 'running', project: project.name, projectID: project.id };
	return {
		header: {
			ampel: 'gelb', freeForBrain: 1.2, nextReset: at(2 * 60 * MIN),
			idleWithWork: { free: 1, ready: 3, reason: 'Wochenziel-Bremse: nur 1,2 Konten frei, das Brain hält einen Platz zurück.' }
		},
		seats: [
			{
				...base, id: 'claude-1', card: 'Plätze-Seite als Lagebild', taskID: cards.lagebild, job: 'f-4db85d4a', since: at(-48 * MIN), lastSign: at(-MIN),
				activity: 'Schreibt den E2E-Test für die Aufträge ans Brain.', verdict: { kind: 'working', since: at(-48 * MIN) }, deadline: at(5 * 60 * MIN)
			},
			{
				...base, id: 'claude-2', card: 'Tageslinks im Bericht', taskID: cards.tageslinks, job: 'f-0354720d', since: at(-95 * MIN), lastSign: at(-25 * MIN),
				activity: 'Hat Lino gefragt, ob die Links im Bericht neu sortiert werden sollen.', verdict: { kind: 'waiting', text: 'Lino', since: at(-25 * MIN) },
				waitingFor: { person: 'Lino', personID: linoID, kind: 'question', refID: questionID, since: at(-25 * MIN), text: 'Links nach Datum oder nach Projekt?' }
			},
			{
				...base, id: 'claude-3', card: 'CSV-Export der Zeiten', taskID: cards.export, job: 'f-7c21d0e4', since: at(-3 * 60 * MIN), lastSign: at(-80 * MIN),
				activity: 'Swift-Build abgebrochen, seitdem kein Lebenszeichen.', verdict: { kind: 'stuck', text: 'kein Lebenszeichen', since: at(-80 * MIN) }
			},
			{
				...base, id: 'claude-4', card: 'Bestätigungsmail', taskID: cards.mail, job: 'f-9a8b7c6d', since: at(-70 * MIN), lastSign: at(-40 * MIN),
				activity: 'Zug beendet, wartet auf ein Ereignis.', verdict: { kind: 'idle', since: at(-40 * MIN) }
			},
			{ id: 'claude-5', kind: 'claude', state: 'free' },
			{ id: 'codex-1', kind: 'codex', state: 'blocked', blockReason: 'Wochenziel' }
		],
		queue: [
			{ id: 'f-pa', type: 'pruefung', kind: 'claude', card: 'Deploy-Sperre mit Angaben', project: project.name, since: at(-75 * MIN), reviewer: 'Abnahme-Agent' },
			{ id: 'f-pb', type: 'pruefung', kind: 'claude', card: 'Löschbündel', project: project.name, since: at(-12 * MIN), reviewer: 'Brain' }
		],
		orders: [
			{ id: 'H-31', number: 31, text: 'Plätze-Seite als Lagebild: was läuft, was hängt wo.', status: 'assigned', job: 'f-4db85d4a', card: 'Plätze-Seite als Lagebild', taskID: cards.lagebild, deadline: at(5 * 60 * MIN) },
			{ id: 'H-28', number: 28, text: 'Brain soll liegengebliebene Worktrees aufräumen.', status: 'open', deadline: at(-2 * 60 * MIN) },
			{ id: 'H-30', number: 30, text: 'Tageslinks im Bericht nach Projekt gruppieren.', status: 'question', question: 'Auch erledigte Karten zeigen?', deadline: at(26 * 60 * MIN) },
			{ id: 'H-25', number: 25, text: 'Bilder der Abnahme vor dem Anhängen sichten.', status: 'assigned', job: 'f-1b2c3d4e', deadline: at(-30 * MIN) },
			{ id: 'H-29', number: 29, text: 'Kontingent-Ampel im Bericht erklären.', status: 'open' },
			{ id: 'H-20', number: 20, text: 'Deploy-Sperre zeigt, wer sie hält.', status: 'done', doneAt: at(-5 * 60 * MIN) }
		]
	};
}

let lastPut = 0;
async function publish(r: unknown) {
	// Real server rate-limit window; the browser clock cannot advance it.
	await lino.waitForTimeout(Math.max(0, lastPut + 5_200 - Date.now()));
	const res = await lino.request.put('/v1/seats', { ...json, data: r });
	expect(res.status(), await res.text()).toBe(200);
	lastPut = Date.now();
}

const view = (p: Page) => p.getByTestId('seats-view').or(p.getByTestId('pipeline-view'));
const stage = (id: string) => lino.getByTestId(`pipeline-stage-${id}`);
const openWork = () => stage('work').getByRole('button', { name: 'In Arbeit', exact: true }).click();
const tile = (p: Page, id: string) => p.locator(`[data-testid="seat-tile"][data-seat="${id}"]`);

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

async function account(browser: Browser, name: string, token?: string): Promise<{ page: Page; id: string }> {
	const page = await signedInPage(browser, name, token);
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
	({ page: lino, id: linoID } = await account(browser, 'Lino'));
	const invite = (await call<{ token: string }>(lino, 'post', '/v1/invitations')).token;
	const v = await account(browser, 'Vaty', invite);
	vaty = v.page;
	const teamID = (await call<{ id: string }>(lino, 'post', '/v1/teams', { name: 'LAB' })).id;
	await call(lino, 'put', `/v1/teams/${teamID}/members`, { userID: v.id, isAdmin: false });
	await call(vaty, 'post', `/v1/teams/${teamID}/accept`);
	project.id = (await call<{ id: string }>(lino, 'post', '/v1/projects', { name: project.name })).id;
	const titles: Record<string, string> = {
		lagebild: 'Plätze-Seite als Lagebild', tageslinks: 'Tageslinks im Bericht', export: 'CSV-Export der Zeiten', mail: 'Bestätigungsmail'
	};
	for (const key of Object.keys(cards)) cards[key] = (await call<{ id: string }>(lino, 'post', '/v1/tasks', { projectID: project.id, title: titles[key] })).id;
	questionID = (await call<{ id: string }>(lino, 'post', `/v1/tasks/${cards.tageslinks}/questions`, { prompt: 'Links nach Datum oder nach Projekt?', options: ['Datum', 'Projekt'] })).id;
	await publish(report());
});
test.afterAll(async () => {
	for (const p of [lino, vaty]) await p?.context().close();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

test('Pipeline counts reported work once; Places explains why capacity is standing idle', async () => {
	await lino.goto('/pipeline');
	await expect(lino.getByTestId('pipeline-count-total')).toHaveAttribute('data-count', '6');
	await expect(lino.getByTestId('pipeline-count-working')).toHaveAttribute('data-count', '3');
	await expect(lino.getByTestId('pipeline-count-stuck')).toHaveAttribute('data-count', '2');
	await expect(lino.getByTestId('pipeline-count-mine')).toHaveAttribute('data-count', '1');
	await expect(stage('work')).toContainText('Stau · 2');
	await lino.getByTestId('pipeline-view').getByRole('link', { name: 'Jetzt', exact: true }).click();
	await expect(lino.getByTestId('seats-summary')).toContainText('1 von 6 Plätzen frei');
	await expect(lino.getByTestId('seats-idle-with-work')).toHaveText(
		'1 Platz frei, obwohl 3 Karten bereit sind. Grund des Brain: Wochenziel-Bremse: nur 1,2 Konten frei, das Brain hält einen Platz zurück.'
	);
});

test('each busy seat says what it does, since when and its verdict as word and colour; the card title opens the card', async () => {
	await lino.goto('/pipeline');
	await openWork();
	await expect(tile(lino, 'claude-1').getByTestId('seat-verdict')).toHaveText(/arbeitet$/);
	await expect(tile(lino, 'claude-1').getByTestId('seat-verdict')).toHaveAttribute('data-tone', 'ok');
	await expect(tile(lino, 'claude-1').getByTestId('seat-activity')).toHaveText(/Schreibt den E2E-Test für die Aufträge ans Brain\.$/);
	await expect(tile(lino, 'claude-1').getByTestId('seat-since')).toHaveText('seit 48 Min.');
	await expect(tile(lino, 'claude-2').getByTestId('seat-verdict')).toHaveText(/wartet auf Lino$/);
	await expect(tile(lino, 'claude-3').getByTestId('seat-verdict')).toHaveText(/hängt seit 1 Std\.$/);
	await expect(tile(lino, 'claude-3').getByTestId('seat-verdict')).toHaveAttribute('data-tone', 'bad');
	await expect(tile(lino, 'claude-4').getByTestId('seat-verdict')).toHaveText(/wartet grundlos$/);
	await expect(tile(lino, 'claude-4').getByTestId('seat-verdict')).toHaveAttribute('data-tone', 'warn');
	await expect(tile(lino, 'claude-5').getByTestId('seat-verdict')).toHaveCount(0);

	await tile(lino, 'claude-3').getByRole('button', { name: 'Karte „CSV-Export der Zeiten“ öffnen' }).click();
	await expect(lino.getByTestId('card-dialog')).toHaveAttribute('aria-label', 'CSV-Export der Zeiten');
	await lino.keyboard.press('Escape');
	await expect(lino.getByTestId('card-dialog')).toHaveCount(0);
});

test('Wartet auf mich filters Pipeline and the details lead to the question', async () => {
	await lino.goto('/pipeline');
	const mine = lino.getByRole('button', { name: 'Wartet auf mich', exact: true });
	await mine.click();
	await expect(mine).toHaveAttribute('aria-pressed', 'true');
	await expect(stage('work').getByTestId('pipeline-work-item')).toHaveCount(1);
	await expect(stage('work')).toContainText('Tageslinks im Bericht');
	await openWork();
	const box = tile(lino, 'claude-2').getByTestId('seat-waiting-for');
	await expect(box).toContainText('Wartet auf dich');
	await expect(box.getByTestId('seat-waiting-what')).toHaveText('Rückfrage: Links nach Datum oder nach Projekt? · seit 25 Min.');
	await box.getByTestId('seat-waiting-jump').click();
	await expect(lino.getByTestId('card-dialog')).toContainText('Links nach Datum oder nach Projekt?');
	await lino.keyboard.press('Escape');
	await mine.click();
	await expect(stage('work').getByTestId('pipeline-work-item')).toHaveCount(4);
});

test('"Deine Aufträge ans Brain": overdue on top and red, then questions, open, assigned; done ones folded away', async () => {
	await lino.goto('/pipeline');
	await lino.getByTestId('pipeline-order').locator('summary').click();
	const section = lino.getByTestId('brain-orders');
	await expect(section.getByRole('heading', { level: 3 })).toContainText('Deine Aufträge ans Brain');
	await expect(section.getByTestId('brain-orders-overdue')).toHaveText('2 überfällig');
	const rows = section.getByTestId('brain-orders-active').getByTestId('brain-order');
	await expect.poll(() => rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-order')))).toEqual(['H-28', 'H-25', 'H-30', 'H-29', 'H-31']);
	await expect(rows.nth(0)).toHaveAttribute('data-overdue', 'true');
	await expect(rows.nth(0).getByTestId('brain-order-deadline')).toHaveText('Überfällig seit 2 Std.');
	await expect(rows.nth(0).getByTestId('brain-order-number')).toHaveText('Nr. 28');
	await expect(rows.nth(0).getByTestId('brain-order-status')).toHaveText('offen');
	await expect(rows.nth(1).getByTestId('brain-order-status')).toHaveText('vergeben an f-1b2c3d4e');
	await expect(rows.nth(2).getByTestId('brain-order-status')).toHaveText('Frage an dich');
	await expect(rows.nth(2).getByTestId('brain-order-question')).toHaveText('Das Brain fragt: Auch erledigte Karten zeigen?');
	await expect(rows.nth(3).getByTestId('brain-order-deadline')).toHaveCount(0);
	await expect(rows.nth(3)).toContainText('ohne Frist');
	await expect(rows.nth(0).getByTestId('brain-order-deadline')).toHaveClass(/text-destructive/);

	await expect(section.getByTestId('brain-orders-done')).toHaveCount(0);
	await section.getByTestId('brain-orders-toggle-done').click();
	await expect(section.getByTestId('brain-orders-done').getByTestId('brain-order')).toHaveText(/Deploy-Sperre zeigt, wer sie hält\.\s*erledigt/);

	await rows.nth(4).getByTestId('brain-order-card').click();
	await expect(lino.getByTestId('card-dialog')).toHaveAttribute('aria-label', 'Plätze-Seite als Lagebild');
	await lino.keyboard.press('Escape');
});

test('the review queue names who checks since when; over 60 minutes it is yellow', async () => {
	await lino.goto('/pipeline');
	await stage('review').getByRole('button', { name: 'Abnahme', exact: true }).click();
	const checks = lino.getByTestId('queue-checking').getByTestId('queue-check');
	await expect(checks).toHaveCount(2);
	await expect(checks.nth(0).getByTestId('queue-check-wait')).toHaveText(/prüft: Abnahme-Agent · seit 1 Std\.$/);
	await expect(checks.nth(0)).toHaveAttribute('data-long', 'true');
	await expect(checks.nth(1).getByTestId('queue-check-wait')).toHaveText('prüft: Brain · seit 12 Min.');
	await expect(checks.nth(1)).not.toHaveAttribute('data-long', 'true');
});

test('a member sees the shared seats without any of the situation texts', async () => {
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seat-tile').first()).toBeVisible();
	await expect(vaty.getByTestId('seat-verdict')).toHaveCount(0);
	await expect(vaty.getByTestId('seat-activity')).toHaveCount(0);
	await expect(vaty.getByTestId('seat-waiting-for')).toHaveCount(0);
	await expect(vaty.getByTestId('brain-orders')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-situation')).toHaveCount(0);
	await expect(vaty.getByText('Wochenziel-Bremse')).toHaveCount(0);
});

test('pictures: light and dark, phone and desktop, without horizontal overflow', async () => {
	test.setTimeout(120_000);
	for (const mode of ['light', 'dark'] as const) {
		await lino.setViewportSize({ width: 1280, height: 1000 });
		await lino.goto('/pipeline');
		await scheme(lino, mode);
		await expect(lino.getByTestId('pipeline-order')).toBeVisible();
		await noOverflow(lino, `desktop ${mode}`);
		if (SHOTS) await lino.screenshot({ path: `${SHOTS}/lagebild-desktop-${mode}.png`, fullPage: true });
		await lino.setViewportSize({ width: 390, height: 844 });
		await lino.reload();
		await expect(lino.getByTestId('pipeline-order')).toBeVisible();
		await noOverflow(lino, `phone ${mode}`);
		if (SHOTS) {
			await lino.evaluate(() => window.scrollTo(0, 0));
			await lino.screenshot({ path: `${SHOTS}/lagebild-handy-${mode}-oben.png` });
			await lino.screenshot({ path: `${SHOTS}/lagebild-handy-${mode}.png`, fullPage: true });
		}
	}
	await scheme(lino, 'light');
	await lino.setViewportSize({ width: 1280, height: 1000 });
});
