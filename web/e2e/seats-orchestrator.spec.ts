import { expect, test, type Browser, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { installMocks } from './support/fetchMock';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

// Card 42EBA1D0, acceptance f-4db85d4a (Block): the seats page fed with what the orchestrator really sends. The report below has the exact
// form of `tools/seats.py --trocken` (4.12. 23:40): verdict.code in German, history, header.verdicts/flow/note, the sentence in `job`, the card
// as short id, Lino's orders as queue entries "Lino-Auftrag L-…". Texts are copied from that report (customer names replaced); times are moved
// to now. Real backend (contracts/seats.yaml 1.5.0), fresh database:
//   scripts/web-check.sh seats-orchestrator      E2E_SEATS_SITUATION_SHOTS=<dir> writes the pictures for the card.
// Lino reports; Vaty (member of team LAB) may read "Todolino" but not "Geheimprojekt".
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_SEATS_SITUATION_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const MIN = 60_000;
// Every time in a report and every expected clock time derives from ONE instant, taken when the report is built. Reading
// Date.now() again at assertion time made "Zug beendet 11:21" vs. expected 11:22 whenever a minute turned in between (CI 47645142687).
let base = Date.now();
const at = (offsetMs: number) => new Date(base + offsetMs).toISOString();
/** "HH:MM" in the browser's zone, like the orchestrator's history lines. */
// Like the page: the clock time alone for today, with the date for an earlier day (red in CI shortly after midnight).
const hm = (offsetMs: number) => {
	const d = new Date(base + offsetMs);
	const earlier = d.toDateString() !== new Date(base).toDateString();
	return d.toLocaleString('de-DE', { ...(earlier ? { day: '2-digit', month: '2-digit' } : {}), hour: '2-digit', minute: '2-digit' });
};

let lino: Page;
let vaty: Page;
const problems: string[] = [];
const open = { id: '', name: 'Todolino' };
const closed = { id: '', name: 'Geheimprojekt' };
const cards = { telefon: '', plaetze: '', ci: '', geheim: '' } as Record<string, string>;
/** The question the Brain waits on (order L-6aec, "Frage 7F3A2B1C-0D" in the reporter's words). */
const question = { id: '', prompt: 'Newsletter wie Todolino deployen (Swarm-Stack und GHCR)?' };
/** The Brain's reason for leaving a seat free (agreed with the orchestrator side: `header.idleWithWork`, Abnahme R2 N2). */
const REASON = 'Runde 04:20: keine Vergabe, Kontingent gelb (nur Prio 1)';
const titles: Record<string, string> = {
	telefon: 'Fragen per Telefon klären: erster Ausbau', plaetze: 'Plätze-Seite als Lagebild', ci: 'CI stabil: Backend-Lauf unter 20 Minuten', geheim: 'Angebot Kunde A'
};

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

type Obj = Record<string, unknown>;
const short = (id: string) => id.slice(0, 8).toUpperCase();

/**
 * The orchestrator's report (tools/seats.py), `idle`: seats lie free although work is ready; `lino`: Lino's open orders in the queue;
 * `reason`: the Brain names why the seat stays free (`idleWithWork`, agreed with the orchestrator side; today's reporter sends only the count).
 * Seats: 5 busy tiles + 19 hidden busy + 1 free + 1 blocked = 26; header.verdicts counts jobs (25 + 14 + 1), as tools/seats.py does.
 */
function orchestratorReport({ idle = true, lino: withOrders = true, reason = true } = {}): Obj {
	base = Date.now();
	const todolino = { project: open.name, projectID: open.id };
	const seat = (key: string, extra: Obj): Obj => ({ kind: 'claude', state: 'running', ...todolino, card: short(cards[key]!), taskID: cards[key], ...extra });
	return {
		header: {
			ampel: 'gruen', freeForBrain: 3.5, codexUsedPct: 100, codexAllowedPct: 22, nextReset: at(3 * 60 * MIN), hiddenRunning: 19, hiddenFree: 0, hiddenBlocked: 0,
			verdicts: { working: 25, waiting: 14, stuck: 1, free: idle ? 1 : 0, freeDespiteReadyWork: idle ? 1 : 0 },
			flow: { occupied: 42, working: 11, waitingForEvent: 6, computing: 11, noSign: 7, dead: 7, windowHours: 3, finishedPerHour: 3.33, queue: 1 },
			...(idle && reason ? { idleWithWork: { free: 1, ready: 2, reason: REASON } } : {}),
			note: `${idle ? '1 Platz frei trotz bereiter Arbeit · ' : ''}Stand Wächter-Melder ${hm(0)} · arbeitet 25, wartet 14, hängt 1, frei ${idle ? 1 : 0} · Belegt 24, 11 arbeiten (3 h Ø 37 % aktiv) · 2 warten auf Prüfung · 10 fertig in 3 h`
		},
		seats: [
			seat('telefon', {
				id: 'claude-1', job: `Zug beendet ${hm(-56 * MIN)}, wartet auf die nächste Nachricht`, since: at(-10 * 60 * MIN), lastSign: at(-56 * MIN),
				verdict: { code: 'wartet_berechtigt', text: 'wartet: Rechenlauf', since: at(-35 * MIN) },
				history: [`${hm(-59 * MIN)} CI grün`, `${hm(-57 * MIN)} Commit`, `${hm(-57 * MIN)} Push`],
				tags: ['f-7b3c1ef3', 'wartet: Rechenlauf', 'Wartet auf langen Lauf']
			}),
			seat('plaetze', {
				id: 'Newsletter', job: `Testlauf im Hintergrund läuft seit 77 min, Zug beendet ${hm(-43 * MIN)}`, since: at(-3 * 60 * MIN), lastSign: at(-43 * MIN),
				verdict: { code: 'arbeitet', text: 'arbeitet', since: at(-35 * MIN) },
				history: [`${hm(-114 * MIN)} Hintergrund-Task fertig`, `${hm(-29 * MIN)} Tests grün`, `${hm(-28 * MIN)} Push`, `${hm(-28 * MIN)} Tests grün`, `${hm(-28 * MIN)} Testlauf gestartet`],
				tags: ['f-f9acd280', 'arbeitet', 'Langer Lauf (Build/Test)']
			}),
			seat('ci', {
				id: 'Konto #1 (extra 2)', job: `wartet im Hintergrund auf CI-Lauf, gestartet ${hm(-36 * MIN)}`, since: at(-6 * 60 * MIN), lastSign: at(-36 * MIN),
				verdict: { code: 'haengt', text: `hängt seit ${hm(-36 * MIN)}`, since: at(-35 * MIN) },
				history: [`${hm(-47 * MIN)} Testlauf abgebrochen`, `${hm(-37 * MIN)} Tests grün`, `${hm(-36 * MIN)} PR geöffnet`],
				tags: ['f-1f2535c6', `hängt seit ${hm(-36 * MIN)}`, 'Konto #1']
			}),
			{
				id: 'Konto #8 (extra 4)', kind: 'claude', state: 'running', project: 'Todolino Apple', job: 'Zug beendet, wartet auf ein Ereignis', since: at(-80 * MIN), lastSign: at(-22 * MIN),
				verdict: { code: 'wartet_grundlos', text: 'wartet grundlos', since: at(-35 * MIN) }, tags: ['f-db9f5c2c', 'wartet grundlos', 'Konto #8']
			},
			{
				id: 'Konto #5 (extra 3)', kind: 'claude', state: 'running', project: closed.name, projectID: closed.id, card: short(cards.geheim!), taskID: cards.geheim,
				job: `Hintergrund-Task läuft seit 69 min, Zug beendet ${hm(-30 * MIN)}`, since: at(-5 * 60 * MIN), lastSign: at(-30 * MIN),
				verdict: { code: 'arbeitet', text: 'arbeitet', since: at(-35 * MIN) }, history: [`${hm(-31 * MIN)} Geheimschritt`], tags: ['f-54cb256e', 'arbeitet', 'Konto #5']
			},
			...(idle ? [{ id: 'claude-4', kind: 'claude', state: 'free' }] : []),
			{ id: 'codex-1', kind: 'codex', state: 'blocked', blockReason: 'Codex-Wochenkontingent bis jetzt verbraucht' }
		],
		queue: [
			...(withOrders
				? [
						{
							id: 'L-3b04', type: 'wartet', kind: 'claude', card: 'Lino-Auftrag L-3b04', priority: 1, priorityLabel: 'Lino-Auftrag', tags: ['vergeben'],
							reason: 'HITL 15:20 (Lino: Fragen per Telefon klären): erster Ausbau „Fragen klären“ · vergeben: f-7b3c1ef3 neu ausgerichtet (t3_thread_send)',
							since: at(-8 * 60 * MIN), deadline: at(-6 * 60 * MIN)
						},
						{
							id: 'L-77ee', type: 'wartet', kind: 'claude', card: 'Lino-Auftrag L-77ee', priority: 1, priorityLabel: 'Lino-Auftrag', tags: ['überfällig seit 40 min'],
							reason: 'HITL 19:00: Liegengebliebene Worktrees aufräumen und melden · überfällig seit 40 min, ohne Beleg', since: at(-160 * MIN), deadline: at(-40 * MIN)
						},
						{
							id: 'L-6aec', type: 'wartet', kind: 'claude', card: 'Lino-Auftrag L-6aec', priority: 1, priorityLabel: 'Lino-Auftrag', tags: ['wartet auf Linos Antwort'],
							reason: `HITL 18:10: Newsletter-Deploy wie Todolino · wartet auf Linos Antwort, Frage ${question.id.slice(0, 11).toUpperCase()}`, since: at(-5 * 60 * MIN)
						},
						{
							id: 'L-edbc', type: 'wartet', kind: 'claude', card: 'Lino-Auftrag L-edbc', priority: 1, priorityLabel: 'Lino-Auftrag', tags: ['offen'],
							reason: `HITL 17:50: Je 4 Plätze für Todolino-Telefonie reservieren · offen, Frist ${hm(80 * MIN)}`, since: at(-40 * MIN), deadline: at(80 * MIN)
						}
					]
				: []),
			{
				id: 'f-7413a2e9', type: 'pruefung', kind: 'claude', project: open.name, card: 'Einwilligungsnachweis: echte IP der Leser', since: at(-38 * MIN),
				reason: 'Fertig gemeldet, wartet auf die Prüfung durch das Brain', tags: ['f-7413a2e9']
			},
			{
				id: 'f-1521e936', type: 'pruefung', kind: 'claude', project: open.name, card: 'Swarm-Stack und Image für den Newsletter', since: at(-75 * MIN),
				reviewer: 'Abnahme-Agent', reason: 'Fertig gemeldet, Abnahme läuft', tags: ['f-1521e936']
			}
		]
	};
}

let lastPut = 0;
async function publish(r: unknown) {
	await lino.waitForTimeout(Math.max(0, lastPut + 5_200 - Date.now()));
	const res = await lino.request.put('/v1/seats', { ...json, data: r });
	expect(res.status(), await res.text()).toBe(200);
	lastPut = Date.now();
}

const view = (p: Page) => p.getByTestId('seats-view');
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

/**
 * `whole`: the whole page in one picture. The window grows to the page height first, so the phone's bottom bar sits at the end instead
 * of over the tiles, and the desktop sidebar reaches down (Abnahme R2 N4/N6; a plain fullPage shot keeps fixed parts where the window was).
 */
async function shoot(p: Page, name: string, whole = false) {
	if (!SHOTS) return;
	if (!whole) return void (await p.screenshot({ path: `${SHOTS}/${name}.png` }));
	const size = p.viewportSize()!;
	// The document scrolls (Workspace: min-h-dvh); the tiles render after the snapshot loads (Abnahme R3 N2).
	const needed = () => p.evaluate(() => document.documentElement.scrollHeight);
	// Wait until the height stays the same for 300 ms (the seat line stands in the owner's and the member's view).
	await p.getByTestId('seats-summary').first().waitFor();
	for (let last = -1, i = 0; i < 20; i++) {
		const now = await needed();
		if (now === last) break;
		last = now;
		await p.waitForTimeout(300);
	}
	let height = size.height;
	for (let i = 0; i < 3; i++) {
		const want = Math.max(height, await needed());
		if (want === p.viewportSize()!.height) break;
		height = want;
		await p.setViewportSize({ width: size.width, height });
		await p.waitForTimeout(200);
	}
	await p.evaluate(() => window.scrollTo(0, 0));
	await p.waitForTimeout(150);
	await p.screenshot({ path: `${SHOTS}/${name}.png` });
	await p.setViewportSize(size);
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
	open.id = (await call<{ id: string }>(lino, 'post', '/v1/projects', { name: open.name })).id;
	closed.id = (await call<{ id: string }>(lino, 'post', '/v1/projects', { name: closed.name })).id;
	await call(lino, 'put', `/v1/projects/${open.id}/grants`, { principalType: 'person', principalID: v.id, role: 'read' });
	for (const key of Object.keys(cards)) {
		cards[key] = (await call<{ id: string }>(lino, 'post', '/v1/tasks', { projectID: key === 'geheim' ? closed.id : open.id, title: titles[key] })).id;
	}
	const asked = await lino.request.post(`/v1/tasks/${cards.telefon}/questions`, { ...json, data: { prompt: question.prompt, options: ['Ja', 'Nein'] } });
	expect(asked.status(), await asked.text()).toBe(201);
	question.id = ((await asked.json()) as { id: string }).id;
	await publish(orchestratorReport());
});
test.afterAll(async () => {
	for (const p of [lino, vaty]) await p?.context().close();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

test('the server takes the report as tools/seats.py sends it (no invalid_seats) and normalises the verdict', async () => {
	const snap = (await call<{ snapshot: { seats: Obj[]; queue: Obj[]; orders: Obj[]; header: Obj } }>(lino, 'get', '/v1/seats')).snapshot;
	expect(snap.seats[0]!.verdict).toEqual({ kind: 'waiting', text: 'Rechenlauf' });
	expect(snap.seats[0]!.card, 'title from Todolino instead of the short id').toBe(titles.telefon);
	expect((snap.seats[1]!.history as string[]).length).toBe(5);
	expect(snap.header.verdicts).toMatchObject({ working: 25, waiting: 14, stuck: 1, freeDespiteReadyWork: 1 });
	expect(snap.orders.map((o) => o.id)).toEqual(['L-3b04', 'L-77ee', 'L-6aec', 'L-edbc']);
	expect(snap.orders[0]).toMatchObject({ status: 'assigned', job: 'f-7b3c1ef3', taskID: cards.telefon, card: titles.telefon });
	expect(snap.orders[2]).toMatchObject({ status: 'question', questionID: question.id, question: question.prompt, taskID: cards.telefon });
	expect(snap.queue.map((q) => q.id)).toEqual(['f-7413a2e9', 'f-1521e936']);
});

test('head: one count per seat that adds up to the seat line and the tiles; the note without the Brain\'s other counts (Abnahme R2 N1)', async () => {
	await lino.goto('/seats');
	const head = lino.getByTestId('seats-situation');
	// 5 busy tiles (2 arbeitet, 1 wartet, 1 hängt, 1 wartet grundlos) + 19 busy without tile; header.verdicts (25/14/1 jobs) is not used.
	await expect(head.getByTestId('seats-summary')).toHaveText('1 von 26 Plätzen frei · 24 belegt · 1 gesperrt');
	// Abnahme R3 N1: the 19 without tile are named as such, not as the Brain's omission, and the line adds up with the blocked seat (1 + 24 + 1).
	await expect(head).toContainText('1 von 26 Plätzen frei · 24 belegt · 1 gesperrt · 19 davon ohne Kachel. 19 Plätze kommen nur als Zahl an, ohne Namen und Karte. Jeder Platz zählt einmal.');
	await expect(head).not.toContainText('ohne Urteil');
	await expect(head.getByTestId('situation-working')).toHaveAttribute('data-count', '2');
	await expect(head.getByTestId('situation-waiting')).toHaveAttribute('data-count', '1');
	await expect(head.getByTestId('situation-stuck')).toHaveAttribute('data-count', '2');
	await expect(head.getByTestId('situation-free')).toHaveAttribute('data-count', '1');
	await expect(head.getByTestId('situation-hidden')).toHaveAttribute('data-count', '19');
	await expect(head.getByTestId('situation-unknown')).toHaveCount(0);
	await expect(head.getByTestId('situation-stuck-hint')).toHaveText('mit „wartet grundlos“');
	const visible = await lino.locator('[data-testid="seat-tile"][data-state="running"]').count();
	expect(visible + 19, 'busy tiles + hidden = belegt').toBe(24);
	await expect(lino.getByTestId('seats-summary')).toHaveCount(1);
	// The note keeps the rest, not the job counts, "Belegt 24, 11 arbeiten" or the red line again.
	await expect(lino.getByTestId('seats-note')).toHaveText(`Stand Wächter-Melder ${hm(0)} · 2 warten auf Prüfung · 10 fertig in 3 h`);
	await expect(lino.getByTestId('queue-check')).toHaveCount(2);
});

test('red line with the Brain\'s reason; without one it says so (Abnahme R2 N2); overdue orders linked', async () => {
	await lino.goto('/seats');
	const head = lino.getByTestId('seats-situation');
	await expect(head.getByTestId('seats-idle-with-work')).toHaveText(`1 Platz frei, obwohl 2 Karten bereit sind. Grund des Brain: ${REASON}`);
	await expect(head.getByTestId('seats-idle-with-work')).toHaveClass(/text-red-700/);
	if (SHOTS) for (const mode of ['light', 'dark'] as const) {
		await scheme(lino, mode);
		await head.screenshot({ path: `${SHOTS}/grund-desktop-${mode}.png` });
	}
	await scheme(lino, 'light');
	const jump = head.getByTestId('seats-orders-jump');
	await expect(jump).toHaveText('Deine Aufträge ans Brain: 2 überfällig');
	await jump.click();
	await expect(lino).toHaveURL(/#auftraege$/);

	await publish(orchestratorReport({ reason: false }));
	await lino.goto('/seats');
	await expect(head.getByTestId('seats-idle-with-work')).toHaveText('1 Platz frei, obwohl Arbeit bereitliegt. Das Brain nennt keinen Grund.');
	// The orchestrator's agreed form when its round named no reason: idleWithWork without reason.
	const noReason = orchestratorReport({ reason: false }) as { header: Obj };
	noReason.header.idleWithWork = { free: 1, ready: 2 };
	await publish(noReason);
	await lino.goto('/seats');
	await expect(head.getByTestId('seats-idle-with-work')).toHaveText('1 Platz frei, obwohl 2 Karten bereit sind. Das Brain nennt keinen Grund.');
	for (const mode of ['light', 'dark'] as const) {
		if (!SHOTS) break;
		await scheme(lino, mode);
		await head.screenshot({ path: `${SHOTS}/grund-ohne-desktop-${mode}.png` });
	}
	await scheme(lino, 'light');
	await publish(orchestratorReport());
});

test('a tile says what runs now, since when, last active as clock time, the verdict once, and folds out the last steps', async () => {
	await lino.goto('/seats');
	const one = tile(lino, 'claude-1');
	await expect(one.getByTestId('seat-verdict')).toHaveText(/wartet auf Rechenlauf$/);
	await expect(one.getByTestId('seat-job')).toHaveText(`gerade: Zug beendet ${hm(-56 * MIN)}, wartet auf die nächste Nachricht`);
	await expect(one.getByTestId('seat-last-sign')).toHaveText(`zuletzt aktiv ${hm(-56 * MIN)}`);
	await expect(one.getByTestId('seat-since')).toHaveText('seit 10 Std.');
	await expect(one.getByRole('button', { name: `Karte „${titles.telefon}“ öffnen` })).toBeVisible();
	await expect(one.getByTestId('seat-tag')).toHaveText(['f-7b3c1ef3', 'Wartet auf langen Lauf']);
	const name = await one.getByTestId('seat-name').evaluate((el) => el.getBoundingClientRect().height);
	expect(name, 'the seat name stays on one line').toBeLessThan(30);
	const history = one.getByTestId('seat-history');
	await expect(history.locator('summary')).toHaveText('Verlauf (3 Schritte)');
	await expect(history.getByTestId('seat-history-step').first()).toBeHidden();
	await history.locator('summary').focus();
	await lino.keyboard.press('Enter');
	// With a date the time column is wider and the text gets a space before the step.
	await expect(history.getByTestId('seat-history-step')).toHaveText(
		([[-59, 'CI grün'], [-57, 'Commit'], [-57, 'Push']] as const).map(([min, step]) => new RegExp(`^${hm(min * MIN).replaceAll('.', '\\.')} ?${step}$`))
	);

	await expect(tile(lino, 'Konto #1 (extra 2)').getByTestId('seat-verdict')).toHaveText(/hängt seit 3\d Min\.$/);
	await expect(tile(lino, 'Konto #1 (extra 2)').getByTestId('seat-verdict')).toHaveClass(/text-red-700/);
	await expect(tile(lino, 'Konto #8 (extra 4)').getByTestId('seat-verdict')).toHaveText(/wartet grundlos$/);
	await expect(tile(lino, 'Newsletter').getByTestId('seat-history').locator('summary')).toHaveText('Verlauf (5 Schritte)');
});

test('Lino\'s orders from the queue stand once, in "Deine Aufträge ans Brain": overdue on top and red, status in words', async () => {
	await lino.goto('/seats');
	const rows = lino.getByTestId('brain-orders-active').getByTestId('brain-order');
	await expect.poll(() => rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-order')))).toEqual(['L-3b04', 'L-77ee', 'L-6aec', 'L-edbc']);
	await expect(rows.nth(0)).toHaveAttribute('data-overdue', 'true');
	await expect(rows.nth(0).getByTestId('brain-order-number')).toHaveText('L-3b04');
	await expect(rows.nth(0).getByTestId('brain-order-status')).toHaveText('vergeben an f-7b3c1ef3');
	await expect(rows.nth(0).getByTestId('brain-order-text')).toHaveText('HITL 15:20 (Lino: Fragen per Telefon klären): erster Ausbau „Fragen klären“');
	// Assigned: the job and the card it works on (Abnahme R2 N3).
	await expect(rows.nth(0).getByTestId('brain-order-card')).toHaveText(`Karte „${titles.telefon}“ öffnen`);
	await expect(rows.nth(1).getByTestId('brain-order-status')).toHaveText('offen');
	await expect(rows.nth(2).getByTestId('brain-order-status')).toHaveText('Frage an dich');
	// A question: its text and the way to answer it.
	await expect(rows.nth(2).getByTestId('brain-order-question')).toHaveText(`Das Brain fragt: ${question.prompt}`);
	if (SHOTS) for (const mode of ['light', 'dark'] as const) {
		for (const size of [{ width: 1280, height: 1000 }, { width: 390, height: 844 }]) {
			await lino.setViewportSize(size);
			await scheme(lino, mode);
			await lino.getByTestId('brain-orders').screenshot({ path: `${SHOTS}/auftraege-${size.width === 390 ? 'handy' : 'desktop'}-${mode}.png` });
		}
	}
	await lino.setViewportSize({ width: 1280, height: 1000 });
	await scheme(lino, 'light');
	await rows.nth(2).getByTestId('brain-order-answer').click();
	await expect(lino.getByRole('dialog')).toContainText(question.prompt);
	await lino.keyboard.press('Escape');
	await expect(rows.nth(3).getByTestId('brain-order-deadline')).toHaveText(/^Frist /);
	await expect(lino.getByTestId('seats-queue')).not.toContainText('Lino-Auftrag');
});

test('what runs is in the first view: the first tile starts inside the window on desktop and phone', async () => {
	for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
		await lino.setViewportSize(size);
		await lino.goto('/seats');
		const top = await tile(lino, 'claude-1').evaluate((el) => el.getBoundingClientRect().top);
		expect(top, `${size.width} px: first tile top`).toBeLessThan(size.height - 120);
	}
	await lino.setViewportSize({ width: 1280, height: 1000 });
});

test('Vaty sees the full picture where he may read the project, and only "Belegt" where he may not', async () => {
	await vaty.goto('/seats');
	// Abnahme R4 A1: the same report gives Vaty Lino's line (7 tiles + 19 without tile = 26; the offered instant seat is Lino's only).
	await expect(vaty.getByTestId('seats-summary')).toHaveText('1 von 26 Plätzen frei · 24 belegt · 1 gesperrt');
	await expect(vaty.getByTestId('seats-shared-counts')).toContainText('· 19 davon ohne Kachel. 19 Plätze kommen nur als Zahl an, ohne Namen und Karte.');
	const readable = tile(vaty, 'claude-1');
	await expect(readable.getByTestId('seat-verdict')).toHaveText(/wartet auf Rechenlauf$/);
	await expect(readable.getByTestId('seat-activity')).toHaveText(`gerade: Zug beendet ${hm(-56 * MIN)}, wartet auf die nächste Nachricht`);
	await expect(readable.getByTestId('seat-last-sign')).toHaveText(`zuletzt aktiv ${hm(-56 * MIN)}`);
	await expect(readable.getByTestId('seat-history').locator('summary')).toHaveText('Verlauf (3 Schritte)');
	const locked = vaty.locator('[data-testid="seat-tile"][data-other-project]');
	await expect(locked).toHaveCount(2);
	for (const id of ['seat-verdict', 'seat-activity', 'seat-job', 'seat-history', 'seat-last-sign']) await expect(locked.getByTestId(id)).toHaveCount(0);
	await expect(locked.first().getByTestId('seat-state')).toHaveText('Belegt');
	await expect(vaty.getByText(/Geheim|Kunde A/)).toHaveCount(0);
	await expect(vaty.getByTestId('brain-orders')).toHaveCount(0);
	await expect(vaty.getByText('Lino-Auftrag')).toHaveCount(0);
});

test('pictures: light and dark, phone (first screen and below) and desktop, history open, Vaty', async () => {
	test.setTimeout(300_000);
	for (const mode of ['light', 'dark'] as const) {
		await lino.setViewportSize({ width: 1280, height: 1000 });
		await lino.goto('/seats');
		await scheme(lino, mode);
		await noOverflow(lino, `desktop ${mode}`);
		await shoot(lino, `orchestrator-desktop-${mode}`, true);
		const long = lino.locator('[data-testid="queue-check"][data-long]');
		await expect(long).toHaveCount(1);
		await expect(long).toContainText('prüft: Abnahme-Agent · seit 1 Std.');
		if (SHOTS) {
			// The queue column stretches to the row height: cut the picture at the end of the review list (Abnahme R2 N4).
			const top = (await lino.getByTestId('seats-queue').boundingBox())!;
			const end = (await lino.getByTestId('queue-checking').boundingBox())!;
			const clip = { x: top.x - 8, y: top.y - 8, width: top.width + 16, height: end.y + end.height - top.y + 16 };
			await lino.screenshot({ path: `${SHOTS}/pruefung-gelb-desktop-${mode}.png`, clip });
		}
		await lino.setViewportSize({ width: 390, height: 844 });
		await lino.reload();
		await expect(tile(lino, 'claude-1')).toBeVisible();
		await noOverflow(lino, `phone ${mode}`);
		await lino.evaluate(() => window.scrollTo(0, 0));
		await shoot(lino, `orchestrator-handy-${mode}-oben`);
		await shoot(lino, `orchestrator-handy-${mode}-ganz`, true);
		await tile(lino, 'claude-1').getByTestId('seat-history').locator('summary').click();
		await tile(lino, 'claude-1').getByTestId('seat-history').evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await shoot(lino, `orchestrator-handy-${mode}-verlauf`);

		await vaty.setViewportSize({ width: 1280, height: 1000 });
		await vaty.goto('/seats');
		await scheme(vaty, mode);
		await tile(vaty, 'claude-1').getByTestId('seat-history').locator('summary').click();
		await noOverflow(vaty, `vaty desktop ${mode}`);
		await shoot(vaty, `vaty-desktop-${mode}`, true);
		await vaty.setViewportSize({ width: 390, height: 844 });
		await vaty.reload();
		await expect(tile(vaty, 'claude-1')).toBeVisible();
		await noOverflow(vaty, `vaty phone ${mode}`);
		await shoot(vaty, `vaty-handy-${mode}`, true);
	}
	await scheme(lino, 'light');
	await scheme(vaty, 'light');
	await lino.setViewportSize({ width: 1280, height: 1000 });
});

test('no orders and no idle seats: the section says so, no red line', async () => {
	await publish(orchestratorReport({ idle: false, lino: false }));
	await lino.goto('/seats');
	await expect(lino.getByTestId('seats-idle-with-work')).toHaveCount(0);
	await expect(lino.getByTestId('seats-orders-jump')).toHaveCount(0);
	await expect(lino.getByTestId('brain-orders-none')).toHaveText('Keine offenen Aufträge. Neue Aufträge von dir ans Brain erscheinen hier.');
	await expect(lino.getByTestId('situation-free')).toHaveAttribute('data-count', '0');
	for (const mode of ['light', 'dark'] as const) {
		await lino.setViewportSize({ width: 1280, height: 1000 });
		await scheme(lino, mode);
		await shoot(lino, `leer-desktop-${mode}`, true);
		await lino.setViewportSize({ width: 390, height: 844 });
		await lino.reload();
		await lino.getByTestId('brain-orders').scrollIntoViewIfNeeded();
		await shoot(lino, `leer-handy-${mode}`);
	}
	await scheme(lino, 'light');
});
