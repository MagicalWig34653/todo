import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import type { SeatsResponse } from '../src/lib/api';
import { textContrast } from './support/contrast';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

// Card EF38C247, ADR 0049: team members see the seats of the owner, filtered by the server (contracts/seats.yaml 1.1.0).
// Needs a fresh backend database (bootstrap happens here) with the server part of EF38C247 (shared, visibleTo, PUT /v1/seats/visibility).
// Run on its own:
//   npx playwright test e2e/seats-team.spec.ts --project=chromium
// Two real accounts: Lino (bootstrap, reports the seats, admin of team LAB) and Vaty (invited, accepted member of LAB).
// Vaty may read "Kubus Website", not "Formular-Backend". E2E_SEATS_TEAM_SHOTS=<dir> writes the screenshots for the review.
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_SEATS_TEAM_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const MIN = 60_000;
const at = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

let lino: Page;
let vaty: Page;
let vatyID = '';
let teamID = '';
const kubus = { id: '', name: 'Kubus Website', taskID: '', card: 'Startseite: Team-Bereich' };
const formular = { id: '', name: 'Formular-Backend', taskID: '', card: 'Vorwarnung im Plan-Schritt' };
const problems: string[] = [];

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

interface Report { header: Record<string, unknown>; seats: Record<string, unknown>[] }
/** The seats of the target picture: claude-1 in Kubus Website, claude-2 in Formular-Backend, claude-3 free, claude-4 blocked, codex-1 free, the instant seat. */
function report(over: { claude3Busy?: boolean; hidden?: number } = {}): Report {
	return {
		header: {
			ampel: 'gelb', freeForBrain: 1.52, codexUsedPct: 34, codexAllowedPct: 50, nextReset: at(3 * 60 * MIN), note: 'Nur noch Kubus-Aufträge.',
			...(over.hidden ? { hiddenRunning: over.hidden } : {})
		},
		seats: [
			{
				id: 'claude-1', kind: 'claude', state: 'running', project: kubus.name, projectID: kubus.id, card: kubus.card, taskID: kubus.taskID,
				job: 'job-4711 Startseite', since: at(-40 * MIN), deadline: at(26 * 60 * MIN), lastSign: at(-3 * MIN), tags: ['Kubus-Vorrang']
			},
			{
				id: 'claude-2', kind: 'claude', state: 'running', project: formular.name, projectID: formular.id, card: formular.card, taskID: formular.taskID,
				job: 'job-4712 Plan-Schritt', since: at(-60 * MIN), deadline: at(30 * 60 * MIN), lastSign: at(-5 * MIN)
			},
			over.claude3Busy
				? { id: 'claude-3', kind: 'claude', state: 'running', project: kubus.name, projectID: kubus.id, card: kubus.card, taskID: kubus.taskID, job: 'job-4713', since: at(-1 * MIN), lastSign: at(-10_000) }
				: { id: 'claude-3', kind: 'claude', state: 'free' },
			{ id: 'claude-4', kind: 'claude', state: 'blocked', blockReason: 'Wochenziel' },
			{ id: 'codex-1', kind: 'codex', state: 'free' },
			{ id: 'sofort', kind: 'instant', state: 'free' }
		]
	};
}

/** The server accepts one report per 5 s and account: wait from the previous answer. */
let lastPut = 0;
async function publish(r: Report) {
	// Real server rate-limit window; the browser clock cannot advance it.
	await lino.waitForTimeout(Math.max(0, lastPut + 5_200 - Date.now()));
	const res = await lino.request.put('/v1/seats', { ...json, data: r });
	expect(res.status(), await res.text()).toBe(200);
	lastPut = Date.now();
}

const tile = (p: Page, id: string) => p.locator(`[data-testid="seat-tile"][data-seat="${id}"]`);
const view = (p: Page) => p.getByTestId('seats-view');

async function noOverflow(p: Page, label: string) {
	const w = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}

/** Same mechanism as seats.spec.ts: saved preference first (it wins over the system), then media emulation and local storage. */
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

/** The count line must count exactly the tiles on the page (Abnahme R2, H1). */
async function countsMatchTiles(p: Page) {
	const states = await p.getByTestId('seat-tile').evaluateAll((els) => els.map((e) => e.getAttribute('data-state')));
	const n = (s: string) => states.filter((x) => x === s).length;
	const total = states.length;
	// The parts add up to the tiles: free + busy + blocked (Abnahme f-4db85d4a R3 N1).
	const expected = `${n('free')} von ${total} ${total === 1 ? 'Platz' : 'Plätzen'} frei · ${n('running')} belegt${n('blocked') ? ` · ${n('blocked')} gesperrt` : ''}`;
	await expect(p.getByTestId('seats-summary')).toHaveText(expected);
}

/** "Sichtbar für … Ändern": the text lines, the word "Ändern" included, sit at the normal line distance (Abnahme R2, N4). */
async function evenLines(p: Page) {
	const gaps = await p.getByTestId('seats-visible-to').evaluate((box) => {
		const lineHeight = parseFloat(getComputedStyle(box).lineHeight);
		const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
		const rects: DOMRect[] = [];
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			if (!n.textContent?.trim() || (n.parentElement && n.parentElement.closest('[data-testid="seats-visibility-panel"]'))) continue;
			const r = document.createRange();
			r.selectNodeContents(n);
			rects.push(...r.getClientRects());
		}
		const tops = [...new Set(rects.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
		return { lineHeight, gaps: tops.slice(1).map((t, i) => t - tops[i]!) };
	});
	for (const g of gaps.gaps) expect(g, `line gap ${JSON.stringify(gaps)}`).toBeLessThanOrEqual(gaps.lineHeight + 2);
}

async function shot(p: Page, name: string) {
	// The sidebar loads on its own; on a desktop picture it must be complete (Abnahme R1 N4, R2 N3).
	if ((p.viewportSize()?.width ?? 0) >= 1024) await expect(p.getByText('LAB', { exact: true }).first()).toBeVisible();
	if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
}

async function account(browser: Browser, name: string, token?: string): Promise<{ page: Page; id: string }> {
	const page = await signedInPage(browser, name, token);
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
	({ page: vaty, id: vatyID } = await account(browser, 'Vaty', invite));

	// Team LAB: Lino creates it (and so manages it, which makes it see the seats by default, P1); Vaty joins.
	teamID = (await call<{ id: string }>(lino, 'post', '/v1/teams', { name: 'LAB' })).id;
	await call(lino, 'put', `/v1/teams/${teamID}/members`, { userID: vatyID, isAdmin: false });
	await call(vaty, 'post', `/v1/teams/${teamID}/accept`);

	for (const p of [kubus, formular]) {
		p.id = (await call<{ id: string }>(lino, 'post', '/v1/projects', { name: p.name })).id;
		p.taskID = (await call<{ id: string }>(lino, 'post', '/v1/tasks', { projectID: p.id, title: p.card })).id;
	}
	await call(lino, 'put', `/v1/projects/${kubus.id}/grants`, { principalType: 'person', principalID: vatyID, role: 'read' });
	await publish(report());
});
test.afterAll(async () => {
	for (const p of [lino, vaty]) await p?.context().close();
});
test.afterEach(() => {
	expect(problems, 'uncaught page errors').toEqual([]);
});

test('the answer for Vaty carries nothing about the project he may not read', async () => {
	const raw = await (await vaty.request.get('/v1/seats')).text();
	for (const secret of [formular.name, formular.card, formular.id, formular.taskID, 'job-4712', 'Kubus-Vorrang', 'Nur noch Kubus', 'gelb']) {
		expect(raw, `raw answer leaks "${secret}"`).not.toContain(secret);
	}
	const body = JSON.parse(raw) as { snapshot: unknown; shared: { ownerName: string; teamName: string; seats: { id: string }[] }[] };
	expect(body.snapshot).toBeNull();
	expect(body.shared).toHaveLength(1);
	expect(body.shared[0]).toMatchObject({ ownerName: 'Lino', teamName: 'LAB' });
	expect(body.shared[0]!.seats.map((s) => s.id)).toEqual(['claude-1', 'claude-2', 'claude-3', 'claude-4', 'codex-1']);
});

test('Vaty sees whose seats these are, the count line and the tiles, but not the head', async () => {
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('view-heading')).toHaveText('Plätze');
	await expect(view(vaty).getByTestId('explainer')).toHaveText('Plätze von Lino · du siehst sie als Mitglied von Team LAB.');
	await expect(vaty.getByTestId('seats-live')).toBeVisible();
	await expect(vaty.getByTestId('seats-last-report')).toHaveText(/^Letzte Meldung (gerade eben|vor \d+ (Sek|Min)\.)$/);
	await expect(vaty.getByTestId('seats-summary')).toHaveText('2 von 5 Plätzen frei · 2 belegt · 1 gesperrt');
	await countsMatchTiles(vaty);
	await expect(vaty.getByTestId('seats-owner-only')).toHaveText('Ampel, Kontingent und Codex sieht nur Lino.');
	await expect(vaty.getByTestId('seats-header')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-ampel')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-visible-to')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-empty')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-stale')).toHaveCount(0);

	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
	await expect(tile(vaty, 'sofort')).toHaveCount(0);
	await expect(vaty.getByTestId('seats-group').nth(0).getByRole('heading', { level: 3 })).toContainText('Claude-Plätze');
	await expect(vaty.getByTestId('seats-group').nth(1).getByRole('heading', { level: 3 })).toContainText('Codex-Platz');

	// Readable project: project, card with link, times and what runs now (Lino 4.12. 14:25, seats.yaml 1.4.0); no tags.
	const readable = tile(vaty, 'claude-1');
	await expect(readable.getByTestId('seat-state')).toHaveText('Belegt');
	await expect(readable.getByTestId('seat-project')).toContainText(kubus.name);
	await expect(readable.getByRole('button', { name: `Karte „${kubus.card}“ öffnen` })).toBeVisible();
	await expect(readable.getByTestId('seat-since')).toHaveText(/^seit (39|40|41) Min\.$/);
	await expect(readable.getByTestId('seat-last-sign')).toHaveText(/^zuletzt aktiv (?:\d\d\.\d\d\., )?\d\d:\d\d$/);
	await expect(readable.getByTestId('seat-deadline')).toContainText('Frist');
	await expect(readable.getByTestId('seat-job')).toHaveCount(0);
	await expect(readable.getByTestId('seat-activity')).toHaveText('gerade: job-4711 Startseite');
	await expect(readable.getByTestId('seat-tags')).toHaveCount(0);

	// Project Vaty may not read: no name, no card, no times, the reason in one sentence, calm look.
	const hidden = tile(vaty, 'claude-2');
	await expect(hidden).toHaveAttribute('data-other-project', 'true');
	await expect(hidden.getByTestId('seat-state')).toHaveText('Belegt');
	await expect(hidden.getByTestId('seat-other-project')).toContainText('Anderes Projekt');
	await expect(hidden.getByTestId('seat-other-project')).toContainText('Du hast keinen Zugriff auf dieses Projekt. Lino kann es für dich freigeben.');
	for (const id of ['seat-project', 'seat-card', 'seat-meta', 'seat-job', 'seat-deadline']) await expect(hidden.getByTestId(id)).toHaveCount(0);
	await expect(hidden.getByRole('button')).toHaveCount(0);

	await expect(tile(vaty, 'claude-3').getByTestId('seat-free-text')).toHaveText('Bereit für den nächsten Auftrag.');
	await expect(tile(vaty, 'claude-4').getByTestId('seat-state')).toHaveText('Gesperrt');
	await expect(tile(vaty, 'claude-4').getByTestId('seat-reason')).toHaveText('Grund: Wochenziel');
	await expect(tile(vaty, 'codex-1')).toHaveAttribute('data-state', 'free');

	// Nothing of the hidden project, its job or the head is in the page at all.
	const html = await vaty.content();
	for (const secret of [formular.name, formular.card, 'job-4712', 'Kubus-Vorrang', 'Nur noch Kubus', 'Kontingent-Ampel', 'Frei für das Brain', 'Nächster Reset']) {
		expect(html, `page shows "${secret}"`).not.toContain(secret);
	}
	await expect(view(vaty)).not.toContainText('Gelb');
});

test('the readable card opens from Vaty\'s tile', async () => {
	await vaty.goto('/seats');
	await tile(vaty, 'claude-1').getByRole('button', { name: `Karte „${kubus.card}“ öffnen` }).click();
	await expect(vaty.getByTestId('card-dialog')).toHaveAttribute('aria-label', kubus.card);
	await vaty.keyboard.press('Escape');
	await expect(vaty.getByTestId('card-dialog')).toHaveCount(0);
});

for (const width of [1280, 390]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`Vaty, ${width} px, ${mode}: the view fits the screen`, async () => {
			await vaty.setViewportSize({ width, height: width === 1280 ? 1000 : 1900 });
			await vaty.goto('/seats');
			await scheme(vaty, mode);
			await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
			await expect(tile(vaty, 'claude-2').getByTestId('seat-other-project')).toBeVisible();
			await noOverflow(vaty, `Vaty ${width} px ${mode}`);
			// One word for the live badge, whatever the transport (Abnahme R2, N2).
			await expect(vaty.getByTestId('seats-live')).toHaveText('Live');
			// The badge "Gesperrt" is readable in both schemes (WCAG 1.4.3).
			const blocked = tile(vaty, 'claude-4').getByTestId('seat-state');
			await expect(blocked).toHaveText('Gesperrt');
			expect(await textContrast(blocked), `badge "Gesperrt" ${mode}`).toBeGreaterThanOrEqual(4.5);
			await expect(view(vaty)).not.toContainText('Brain');
			const a = (await tile(vaty, 'claude-1').boundingBox())!;
			const b = (await tile(vaty, 'claude-2').boundingBox())!;
			if (width < 600) expect(Math.abs(a.x - b.x), 'one column').toBeLessThan(2);
			else expect(b.x, 'two columns').toBeGreaterThan(a.x + a.width / 2);
			await shot(vaty, `vaty-${width}-${mode === 'light' ? 'hell' : 'dunkel'}`);
		});
	}
}

test('a new report from Lino shows up on Vaty\'s open page without reload', async () => {
	test.setTimeout(90_000);
	await vaty.setViewportSize({ width: 1280, height: 1000 });
	await scheme(vaty, 'light');
	await expect(vaty.getByTestId('seats-summary')).toHaveText('2 von 5 Plätzen frei · 2 belegt · 1 gesperrt');
	await vaty.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

	await publish(report({ claude3Busy: true }));
	await expect(tile(vaty, 'claude-3')).toHaveAttribute('data-state', 'running', { timeout: 20_000 });
	await expect(tile(vaty, 'claude-3').getByTestId('seat-project')).toContainText(kubus.name);
	await expect(vaty.getByTestId('seats-summary')).toHaveText('1 von 5 Plätzen frei · 3 belegt · 1 gesperrt');

	await publish(report());
	await expect(tile(vaty, 'claude-3')).toHaveAttribute('data-state', 'free', { timeout: 20_000 });
	await expect(vaty.getByTestId('seats-summary')).toHaveText('2 von 5 Plätzen frei · 2 belegt · 1 gesperrt');
	expect(await vaty.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload), 'page was not reloaded').toBe(true);
});

// Abnahme f-4db85d4a R4 A1: seats Lino's Brain reports only as a number count in Vaty's line too, as numbers, named "ohne Kachel".
test('Vaty\'s line counts the seats without tile like Lino\'s, without anything about their projects', async () => {
	test.setTimeout(60_000);
	await publish(report({ hidden: 19 }));
	await vaty.setViewportSize({ width: 1280, height: 1000 });
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seats-summary')).toHaveText('2 von 24 Plätzen frei · 21 belegt · 1 gesperrt');
	await expect(vaty.getByTestId('situation-hidden')).toHaveAttribute('data-count', '19');
	await expect(vaty.getByTestId('seats-shared-counts')).toContainText(
		'2 von 24 Plätzen frei · 21 belegt · 1 gesperrt · 19 davon ohne Kachel. 19 Plätze kommen nur als Zahl an, ohne Namen und Karte. Jeder Platz zählt einmal.'
	);
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
	await expect(vaty.getByText(/Nur noch Kubus|Formular-Backend/)).toHaveCount(0);
	await lino.goto('/seats');
	await expect(lino.getByTestId('seats-summary')).toHaveText('3 von 25 Plätzen frei · 21 belegt · 1 gesperrt');
	await publish(report());
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('situation-hidden')).toHaveCount(0);
	await expect(vaty.getByTestId('situation-note')).toHaveCount(0);
});

/** Vaty's other states, from his account: the server data is real, only delay, failure and age are simulated in the browser. */
test('Vaty: loading, load error with retry, stale note in plain words', async () => {
	test.setTimeout(90_000);
	await vaty.setViewportSize({ width: 1280, height: 1000 });
	await scheme(vaty, 'light');

	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	await vaty.route('**/v1/seats', async (route) => {
		await held;
		await route.continue();
	});
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seats-loading')).toHaveText('Plätze werden geladen …');
	await shot(vaty, 'vaty-laden-1280-hell');
	release();
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
	await vaty.unroute('**/v1/seats');

	await vaty.route('**/v1/seats', (route) => route.abort());
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seats-error')).toContainText('Die Plätze konnten nicht geladen werden.');
	await shot(vaty, 'vaty-fehler-1280-hell');
	await vaty.unroute('**/v1/seats');
	await vaty.getByTestId('seats-error').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);

	// Age a real server response relative to 00:06 in Vaty's local time to exercise the previous-day timestamp.
	const serverNow = await vaty.evaluate(() => new Date(2026, 11, 9, 0, 6).getTime());
	const agedAt = (minutes: number) => new Date(serverNow - minutes * MIN).toISOString();
	await vaty.route('**/v1/seats', async (route) => {
		const res = await route.fetch();
		const body = (await res.json()) as SeatsResponse;
		body.serverTime = agedAt(0);
		// Times inside a 47 minutes old report are older still (Abnahme R2, M2).
		for (const b of body.shared ?? []) {
			b.updatedAt = agedAt(47);
			b.stale = true;
			for (const seat of b.seats) {
				if (seat.since) seat.since = agedAt(90);
				if (seat.lastSign) seat.lastSign = agedAt(49);
			}
		}
		await route.fulfill({ response: res, json: body });
	});
	for (const [width, mode] of [[1280, 'light'], [390, 'dark']] as const) {
		await vaty.setViewportSize({ width, height: width === 1280 ? 1000 : 1900 });
		await scheme(vaty, mode);
		const note = vaty.getByTestId('seats-stale');
		await expect(note).toContainText(/Letzte Meldung vor 4[678] Min./);
		await expect(note).toContainText('Die Angaben können veraltet sein: Die Plätze von Lino wurden länger nicht aktualisiert.');
		await expect(view(vaty)).not.toContainText('Brain');
		// No green "Live" next to an old report (Abnahme R2, M1).
		await expect(vaty.getByTestId('seats-live')).toHaveCount(0);
		// The age stands once, in the note, not again right above it (Abnahme R3, N2).
		await expect(vaty.getByTestId('seats-last-report')).toHaveCount(0);
		await expect(tile(vaty, 'claude-1').getByTestId('seat-last-sign')).toHaveText('zuletzt aktiv 08.12., 23:17');
		await expect(tile(vaty, 'claude-1').getByTestId('seat-since')).toHaveText(/1 Std\./);
		expect(await textContrast(note.locator('p')), `stale note ${mode}`).toBeGreaterThanOrEqual(4.5);
		await noOverflow(vaty, `Vaty stale ${width} px ${mode}`);
		await shot(vaty, `vaty-veraltet-${width}-${mode === 'light' ? 'hell' : 'dunkel'}`);
	}
	await vaty.unroute('**/v1/seats');
	await vaty.setViewportSize({ width: 1280, height: 1000 });
	await scheme(vaty, 'light');
});

/** A refresh that fails while the shown report is still fresh (phone without network): no green "Live" next to the warning (Abnahme R3, M1). */
test('Vaty: a failed refresh keeps the data and drops "Live"', async () => {
	test.setTimeout(90_000);
	for (const [width, mode, busy] of [[1280, 'light', true], [390, 'dark', false]] as const) {
		await vaty.unroute('**/v1/seats');
		await vaty.setViewportSize({ width, height: width === 1280 ? 1000 : 1900 });
		await vaty.goto('/seats');
		await scheme(vaty, mode);
		await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
		await expect(vaty.getByTestId('seats-live')).toHaveText('Live');
		await vaty.route('**/v1/seats', (route) => route.abort());
		// A new report from Lino makes the open page fetch again; that fetch fails.
		await publish(report({ claude3Busy: busy }));
		const warn = vaty.getByTestId('seats-refresh-failed');
		await expect(warn).toHaveText('Aktualisierung fehlgeschlagen, es wird der letzte bekannte Stand gezeigt.', { timeout: 20_000 });
		await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
		await expect(vaty.getByTestId('seats-live')).toHaveCount(0);
		await expect(vaty.getByTestId('seats-last-report')).toHaveText(/^Letzte Meldung /);
		expect(await textContrast(warn), `refresh warning ${mode}`).toBeGreaterThanOrEqual(4.5);
		await noOverflow(vaty, `Vaty refresh failed ${width} px ${mode}`);
		await shot(vaty, `vaty-aktualisierung-fehlgeschlagen-${width}-${mode === 'light' ? 'hell' : 'dunkel'}`);
	}
	await vaty.unroute('**/v1/seats');
	await vaty.setViewportSize({ width: 1280, height: 1000 });
	await scheme(vaty, 'light');
	await expect(vaty.getByTestId('seats-live')).toHaveText('Live');
});

test('Lino sees his capacity and which teams see the seats', async () => {
	await lino.setViewportSize({ width: 1280, height: 1000 });
	await lino.goto('/seats');
	await expect(view(lino).getByTestId('explainer')).toContainText('Welche Plätze belegt, frei oder gesperrt sind');
	await expect(lino.getByTestId('seats-visible-to-text')).toHaveText('Sichtbar für: Team LAB (1 Mitglied) · Details nur bei Projekten, die sie lesen dürfen.');
	await expect(lino.getByTestId('seats-ampel')).toContainText('Gelb');
	// As before EF38C247: the owner's line counts all his tiles, the instant seat included (Abnahme R2, H1).
	await expect(lino.getByTestId('seats-summary')).toHaveText('3 von 6 Plätzen frei · 2 belegt · 1 gesperrt');
	await countsMatchTiles(lino);
	await expect(lino.getByTestId('seats-owner-only')).toHaveCount(0);
	await expect(lino.getByTestId('seats-shared')).toHaveCount(0);
	await expect(tile(lino, 'claude-2').getByTestId('seat-project')).toContainText(formular.name);
	await expect(tile(lino, 'claude-2').getByTestId('seat-job')).toHaveCount(0);
	await expect(tile(lino, 'claude-2')).not.toHaveAttribute('data-other-project', 'true');
	await expect(tile(lino, 'sofort')).toBeVisible();
	await noOverflow(lino, 'Lino 1280 px');
	await shot(lino, 'lino-1280-hell');
});

test('Lino switches team LAB off and Vaty sees the empty page', async () => {
	test.setTimeout(60_000);
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);

	await lino.goto('/seats');
	const change = lino.getByRole('button', { name: /^Ändern/ });
	await expect(change).toHaveText('Ändern');
	await change.click();
	const panel = lino.getByRole('dialog', { name: 'Ändern, wer deine Plätze sieht' });
	await expect(panel).toContainText('Wer sieht deine Plätze?');
	const lab = panel.getByRole('switch', { name: 'Team LAB (1 Mitglied)' });
	await expect(lab).toBeChecked();
	await shot(lino, 'lino-aendern-1280-hell');

	// Keyboard: the switch is operable with Space.
	await lab.focus();

	await lab.press('Space');
	await expect(lab).not.toBeChecked();
	await expect(panel.getByTestId('seats-visibility-info')).toHaveText('Team LAB sieht deine Plätze nicht mehr.');
	await expect(lino.getByTestId('seats-visible-to-text')).toHaveText('Sichtbar für: niemand');
	const saved = await call<{ visibleTo: { teamID: string; visible: boolean; isDefault: boolean }[] }>(lino, 'get', '/v1/seats');
	expect(saved.visibleTo).toEqual([expect.objectContaining({ teamID, visible: false, isDefault: false })]);
	await lino.keyboard.press('Escape');
	await expect(panel).toHaveCount(0);
	await expect(change).toBeFocused();

	// Vaty's open page follows live; after a reload it stays empty.
	await expect(vaty.getByTestId('seats-empty')).toBeVisible({ timeout: 20_000 });
	await expect(vaty.getByTestId('seats-empty')).toContainText('Noch keine Plätze');
	await expect(vaty.getByTestId('seats-empty')).toContainText(
		'Hier erscheinen Plätze, sobald in deinem Konto welche belegt sind oder jemand aus deinen Teams seine Plätze mit dir teilt.'
	);
	await expect(view(vaty)).not.toContainText('Brain');
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(0);
	await vaty.reload();
	await expect(vaty.getByTestId('seats-empty')).toBeVisible();
	await expect(vaty.getByTestId('seats-live')).toHaveCount(0);
	await noOverflow(vaty, 'Vaty empty');
	await shot(vaty, 'vaty-leer-1280-hell');
});

test('switched on again, Vaty sees the seats again', async () => {
	await lino.goto('/seats');
	await lino.getByRole('button', { name: /^Ändern/ }).click();
	const lab = lino.getByRole('dialog', { name: 'Ändern, wer deine Plätze sieht' }).getByRole('switch', { name: 'Team LAB (1 Mitglied)' });
	await lab.check();
	await expect(lab).toBeChecked();
	await expect(lino.getByTestId('seats-visible-to-text')).toHaveText('Sichtbar für: Team LAB (1 Mitglied) · Details nur bei Projekten, die sie lesen dürfen.');
	await vaty.goto('/seats');
	await expect(vaty.getByTestId('seat-tile')).toHaveCount(5);
});

for (const width of [1280, 390]) {
	for (const mode of ['light', 'dark'] as const) {
		test(`Lino, ${width} px, ${mode}: "Sichtbar für" and the window "Ändern" fit the screen`, async () => {
			const name = `${width}-${mode === 'light' ? 'hell' : 'dunkel'}`;
			await lino.setViewportSize({ width, height: width === 1280 ? 1000 : 1900 });
			await lino.goto('/seats');
			await scheme(lino, mode);
			await expect(lino.getByTestId('seats-visible-to-text')).toHaveText('Sichtbar für: Team LAB (1 Mitglied) · Details nur bei Projekten, die sie lesen dürfen.');
			await expect(lino.getByTestId('seats-summary')).toHaveText('3 von 6 Plätzen frei · 2 belegt · 1 gesperrt');
			await countsMatchTiles(lino);
			if (width === 390) await evenLines(lino);
			const blocked = tile(lino, 'claude-4').getByTestId('seat-state');
			expect(await textContrast(blocked), `badge "Gesperrt" ${mode}`).toBeGreaterThanOrEqual(4.5);
			await noOverflow(lino, `Lino ${name}`);
			await shot(lino, `lino-${name}`);

			const change = lino.getByRole('button', { name: /^Ändern/ });
			await change.click();
			const panel = lino.getByRole('dialog', { name: 'Ändern, wer deine Plätze sieht' });
			await expect(panel.getByRole('switch', { name: 'Team LAB (1 Mitglied)' })).toBeChecked();
			const box = (await panel.boundingBox())!;
			expect(box.x, 'window starts inside the screen').toBeGreaterThanOrEqual(0);
			expect(box.x + box.width, 'window ends inside the screen').toBeLessThanOrEqual(width);
			await noOverflow(lino, `Lino ${name}, window open`);
			await shot(lino, `lino-aendern-${name}`);
			await lino.keyboard.press('Escape');
			await expect(panel).toHaveCount(0);
		});
	}
}
