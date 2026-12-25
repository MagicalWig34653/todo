import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

/** The number inside the attention mark. */
const markTotal = (text: string | null) => Number(text?.match(/\d+/)?.[0] ?? 0);

// Card 82DC34E0, HITL 5.12. 18:20 on the deployed build: "with a card open large it takes forever until the question closes",
// and entries still come back. This spec acts inside the large card window (and then in the lists) on a phone (390 px) with a
// realistic network: every request answered 300 ms late, the live channel (SSE) running for real, and a change made by somebody
// else right after the tap, so the live refresh lands while the action is in flight. It measures tap → entry gone and demands:
// gone within a second, and never back.
// Needs a fresh backend database: scripts/e2e-ci.sh <image> card-detail-latency:chromium
// Serial (one set of accounts: the setup code works once). Each case only records its measurement and never fails on it, so a
// red run still measures every case; the last test judges them all.
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
const LATENCY_MS = 300;
/** Tap → gone. Above that the person waits; the action itself is confirmed at once and the server works in the background. */
const GONE_WITHIN_MS = 1000;
let anna: Page;
let other: Page;
let annaID = '';
let benID = '';
let projectID = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Every API request (not the live channel) answered `LATENCY_MS` late. Records method, path, start and end for the report. */
async function realNetwork(p: Page, log: string[], t0: () => number) {
	await p.route('**/v1/**', async (route) => {
		const req = route.request();
		if (/\/v1\/(sync\/(wait|head)|events)/.test(req.url())) return route.continue();
		const start = Date.now() - t0();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(LATENCY_MS);
		await route.fulfill({ response: res }).catch(() => undefined);
		log.push(`${String(start).padStart(6)}–${String(Date.now() - t0()).padStart(6)} ms ${req.method()} ${new URL(req.url()).pathname}`);
	});
}

/**
 * Records every change of "`selector` matching `text` is on screen" (visible, not collapsed) with its time. Several traces
 * (`name`) can run at once; `text` may list alternatives separated by "|".
 */
async function startTrace(p: Page, selector: string, text: string, name = 'main') {
	await p.evaluate(
		([selector, text, name]) => {
			const w = window as unknown as { __traces: Record<string, [number, boolean][]>; __rec: Record<string, boolean> };
			w.__traces = { ...w.__traces, [name]: [] };
			w.__rec = { ...w.__rec, [name]: true };
			const t0 = performance.now();
			const texts = text.split('|');
			let last: boolean | null = null;
			const tick = () => {
				const shown = [...document.querySelectorAll<HTMLElement>(selector)].some(
					(e) => texts.some((t) => !!e.textContent?.includes(t)) && !e.closest('[data-gone]') && e.getBoundingClientRect().height > 4 && e.checkVisibility()
				);
				if (shown !== last) w.__traces[name].push([Math.round(performance.now() - t0), shown]);
				last = shown;
				if (w.__rec[name]) requestAnimationFrame(tick);
			};
			tick();
		},
		[selector, text, name] as const
	);
}
async function stopTrace(p: Page, name = 'main'): Promise<[number, boolean][]> {
	return p.evaluate((name) => {
		const w = window as unknown as { __traces: Record<string, [number, boolean][]>; __rec: Record<string, boolean> };
		w.__rec[name] = false;
		return w.__traces[name];
	}, name);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	anna = await signedInPage(browser, 'Anna Latenz');
	annaID = (await call<{ id: string }>(anna, 'get', '/v1/me')).id;
	const token = (await call<{ token: string }>(anna, 'post', '/v1/invitations')).token;
	other = await signedInPage(browser, 'Ben Latenz', token);
	benID = (await call<{ id: string }>(other, 'get', '/v1/me')).id;
	projectID = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Latenzprojekt' })).id;
	await call(anna, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	const task = async (title: string) => (await call<{ id: string }>(anna, 'post', '/v1/tasks', { projectID, title })).id;
	for (const [title, prompt] of [
		['Farbe klären', 'Blau oder Grün?'],
		['Zeit klären', 'Früh oder Spät?'],
		['Ton klären', 'Rot oder Gelb?'],
		['Modus klären', 'Hell oder Dunkel?']
	]) {
		const q = await call<{ id: string }>(anna, 'post', `/v1/tasks/${await task(title)}/questions`, { prompt, options: prompt.replace('?', '').split(' oder ') });
		await call(anna, 'put', `/v1/questions/${q.id}/assignee`, { assigneeID: annaID });
	}
	for (const title of ['Startseite prüfen', 'Impressum prüfen']) await call(anna, 'post', `/v1/tasks/${await task(title)}/review`, { summary: `${title} fertig.`, reviewerID: annaID });
	await anna.setViewportSize({ width: 390, height: 844 });
	await anna.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterAll(async () => {
	await anna?.context().close();
	await other?.context().close();
});

const forMe = (text: string) => anna.getByTestId('for-me').getByTestId('for-me-card').filter({ hasText: text });
const dialog = () => anna.getByTestId('card-dialog');

type Result = { name: string; goneAt: number; states: boolean[]; counter: string; behind: string; spot?: Spot };
/**
 * The opened card (finding 1 of the acceptance, 5.12.): the open block and the block that replaces it after the server's
 * answer (answered question, decided review) are one spot for the eye. It must stay filled the whole time (no gap with only
 * empty chat fields), and the confirmation must show there within a second.
 */
/** Where the opened card asks for a decision: open questions under the title, a pending review in the overview. */
const DECIDE = ':is([data-testid=card-open-questions], [data-testid=card-decide])';
/** An entry in the opened card that can still be decided: no confirmation over it and not collapsed. */
const OPEN = `${DECIDE} [data-testid=settle-slot]:not(:has([data-testid=settle-status]))`;
type SpotCheck = { area: string; areaText: string; done: string; doneText: string; undo?: string };
type Spot = { area: [number, boolean][]; doneAt: number; undoAt?: number };
/**
 * "Rückgängig" needs the saved decision (its undo window comes from the server): network plus the server's write, so it gets
 * its own limit. Before the fix it came only with the reload, after about 1 to 3 s.
 */
const UNDO_WITHIN_MS = 2000;
const results: Result[] = [];

/**
 * Opens "Für dich → Für mich", optionally the card window of `text`, slows the network, taps via `act`, has Ben change
 * something in the project right after (live refresh while the action runs) and records: when `selector` with `traceText`
 * left the screen, whether it came back, whether "N warten auf dich" followed within a second, and (card window) whether the
 * list behind still shows the entry after closing the window.
 */
async function measure(name: string, text: string, inWindow: boolean, selector: string, traceText: string, act: (scope: Locator) => Promise<void>, spotCheck?: SpotCheck) {
	await anna.unrouteAll({ behavior: 'ignoreErrors' });
	// "N warten auf dich" is read from the account counters: wait for them, the first number on the page is a rough one.
	const counters = anna.waitForResponse((r) => r.url().includes('/v1/command-center') && r.ok());
	await anna.goto('/for-you');
	await anna.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' }).click();
	await expect(forMe(text)).toBeVisible();
	await counters;
	await sleep(500);
	let scope: Locator = forMe(text);
	if (inWindow) {
		await forMe(text).getByTestId('card-open').click();
		await expect(dialog().locator(DECIDE)).toBeVisible();
		scope = dialog().locator(DECIDE);
	}
	const log: string[] = [];
	let tap = 0;
	await realNetwork(anna, log, () => tap);
	const waiting = anna.getByTestId(/^(nav-mark-forYou|tab-attention)$/).first();
	const before = markTotal(await waiting.textContent());
	await startTrace(anna, selector, traceText);
	if (spotCheck) {
		await startTrace(anna, spotCheck.area, spotCheck.areaText, 'area');
		await startTrace(anna, spotCheck.done, spotCheck.doneText, 'done');
		if (spotCheck.undo) await startTrace(anna, spotCheck.undo, 'Rückgängig', 'undo');
	}
	tap = Date.now();
	await act(scope);
	await call(other, 'post', '/v1/tasks', { projectID, title: `Woanders ${Date.now()}` });
	// The number at "Für dich" follows at once too, not only after the next reload.
	// At 0 there is no mark at all.
	const counter = await (before - 1 === 0 ? expect(waiting).toHaveCount(0, { timeout: GONE_WITHIN_MS }) : expect.poll(async () => markTotal(await waiting.textContent({ timeout: 500 }).catch(() => null)), { timeout: GONE_WITHIN_MS }).toBe(before - 1))
		.then(() => `${before} → ${before - 1} in ≤ ${GONE_WITHIN_MS} ms`)
		.catch(async () => `${before}, nach ${GONE_WITHIN_MS} ms noch „${(await waiting.textContent({ timeout: 500 }).catch(() => ''))?.trim()}“`);
	await sleep(7000);
	const trace = await stopTrace(anna);
	const spot: Spot | undefined = spotCheck
		? {
				area: await stopTrace(anna, 'area'),
				doneAt: (await stopTrace(anna, 'done')).find(([, shown]) => shown)?.[0] ?? Infinity,
				undoAt: spotCheck.undo ? ((await stopTrace(anna, 'undo')).find(([, shown]) => shown)?.[0] ?? Infinity) : undefined
			}
		: undefined;
	let behind = '';
	if (inWindow) {
		// Closing the window: the list behind (not reloaded while the window was open) must not show the entry, not even briefly.
		await startTrace(anna, '[data-testid=for-me-card]', text);
		await anna.keyboard.press('Escape');
		await expect(dialog()).toHaveCount(0);
		await sleep(6000);
		const after = await stopTrace(anna);
		if (after.some(([, shown]) => shown)) behind = `Liste dahinter zeigt den Eintrag nach dem Schließen: ${JSON.stringify(after)}`;
	}
	const result = { name, goneAt: trace.find(([, shown]) => !shown)?.[0] ?? Infinity, states: trace.map(([, shown]) => shown), counter, behind, spot };
	results.push(result);
	console.log(`[${name}] ${JSON.stringify(result)} trace ${JSON.stringify(trace)}\n${log.join('\n')}`);
}

test('card window: answering a question closes it at once', async () => {
	await measure(
		'Karte offen: Frage beantworten',
		'Blau oder Grün?',
		true,
		// The open, still answerable question: it ends at once (confirmation over it, or collapsed) and never comes back.
		`${OPEN} [data-testid=question]`,
		'Blau oder Grün?',
		(s) => s.getByRole('button', { name: 'Blau', exact: true }).click(),
		{
			area: `${DECIDE} [data-testid=question], [data-testid=card-answer] [data-testid=question-prompt]`,
			areaText: 'Blau oder Grün?',
			done: `${DECIDE} [data-testid=settle-status], [data-testid=card-answer] [data-testid=question-answered]`,
			doneText: 'Blau'
		}
	);
});

test('card window: handing a question over shows the new person at once', async () => {
	await anna.unrouteAll({ behavior: 'ignoreErrors' });
	await anna.goto('/for-you');
	await anna.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' }).click();
	await forMe('Früh oder Spät?').getByTestId('card-open').click();
	const decide = dialog().locator(DECIDE);
	await expect(decide.getByTestId('handover-line')).toContainText('Anna Latenz');
	const log: string[] = [];
	let tap = 0;
	await realNetwork(anna, log, () => tap);
	await startTrace(anna, `${DECIDE} [data-testid=handover-line]`, 'Anna Latenz');
	tap = Date.now();
	await decide.getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
	await decide.getByRole('combobox', { name: 'Wem geben?' }).selectOption({ label: 'Ben Latenz' });
	await call(other, 'post', '/v1/tasks', { projectID, title: `Woanders ${Date.now()}` });
	await sleep(7000);
	const trace = await stopTrace(anna);
	// The trace follows "Für Anna": it must leave once (Ben shown) and not come back.
	const result = { name: 'Karte offen: Frage weitergeben („Für Anna“ weg)', goneAt: trace.find(([, shown]) => !shown)?.[0] ?? Infinity, states: trace.map(([, shown]) => shown), counter: '–', behind: '' };
	results.push(result);
	console.log(`[${result.name}] ${JSON.stringify(result)}\n${log.join('\n')}`);
});

test('card window: accepting a review closes it at once', async () => {
	await measure(
		'Karte offen: Review freigeben',
		'Startseite prüfen',
		true,
		`${OPEN} [data-testid=review-accept]`,
		'Freigeben',
		(s) => s.getByTestId('review-accept').click(),
		{
			area: '[data-testid=card-decide] [data-testid=review], [data-testid=card-review-result]',
			areaText: 'Startseite prüfen fertig.',
			done: '[data-testid=card-decide] [data-testid=settle-status], [data-testid=card-review-result]',
			doneText: 'Freigegeben|Review angenommen',
			// "Rückgängig" belongs to the confirmation: the way back must be there as soon as the decision is saved.
			undo: '[data-testid=card-decide] [data-testid=settle-status], [data-testid=card-review-result]'
		}
	);
});

test('list: answering a question removes it at once', async () => {
	await measure('Liste: Frage beantworten', 'Rot oder Gelb?', false, '[data-testid=for-me-card]', 'Rot oder Gelb?', (s) => s.getByRole('button', { name: 'Rot', exact: true }).click());
});

test('list: accepting a review removes it at once', async () => {
	await measure('Liste: Review freigeben', 'Impressum prüfen', false, '[data-testid=for-me-card]', 'Impressum prüfen', (s) => s.getByTestId('review-accept').click());
});

test('list: handing a question over removes it at once', async () => {
	await measure('Liste: Frage weitergeben', 'Hell oder Dunkel?', false, '[data-testid=for-me-card]', 'Hell oder Dunkel?', async (s) => {
		await s.getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
		await s.getByRole('combobox', { name: 'Wem geben?' }).selectOption({ label: 'Ben Latenz' });
	});
});

test('every action: gone within a second, never back, counter follows, list behind agrees', () => {
	console.log(
		results
			.map(
				(r) =>
					`${r.name.padEnd(48)} weg nach ${String(r.goneAt).padStart(5)} ms · Spur ${JSON.stringify(r.states)} · Zähler ${r.counter}${r.behind ? ` · ${r.behind}` : ''}${r.spot ? ` · Stelle ${JSON.stringify(r.spot.area)}, Bestätigung nach ${r.spot.doneAt} ms${r.spot.undoAt !== undefined ? `, „Rückgängig“ nach ${r.spot.undoAt} ms` : ''}` : ''}`
			)
			.join('\n')
	);
	expect(results).toHaveLength(6);
	for (const r of results) {
		expect.soft(r.goneAt, `${r.name}: tap → gone in ms`).toBeLessThanOrEqual(GONE_WITHIN_MS);
		expect.soft(r.states, `${r.name}: on screen over time`).toEqual([true, false]);
		if (r.counter !== '–') expect.soft(r.counter, `${r.name}: "warten auf dich"`).toContain('in ≤');
		expect.soft(r.behind, `${r.name}: list behind the window`).toBe('');
		if (r.spot) {
			// The spot of the question/review in the opened card never empties: no gap between the open and the result block.
			expect.soft(r.spot.area.map(([, shown]) => shown), `${r.name}: spot filled the whole time ${JSON.stringify(r.spot.area)}`).toEqual([true]);
			expect.soft(r.spot.doneAt, `${r.name}: tap → confirmation in the spot in ms`).toBeLessThanOrEqual(GONE_WITHIN_MS);
			if (r.spot.undoAt !== undefined) expect.soft(r.spot.undoAt, `${r.name}: tap → "Rückgängig" in ms`).toBeLessThanOrEqual(UNDO_WITHIN_MS);
		}
	}
});
