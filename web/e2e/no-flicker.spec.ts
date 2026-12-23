import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 82DC34E0 (Lino 5.12.): after accepting a review, answering a question or handing a question over, the entry went away,
// came back for a moment and went away again. Slow server answers (as on a phone) make that visible. This spec answers every
// read late (fetched at once, delivered after a delay, so an older read can land after a newer one) and the action itself late,
// records frame by frame whether the entry is on screen, and demands: once gone, it never comes back.
// Needs a fresh backend database: scripts/web-check.sh no-flicker
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let anna: Page;
let annaID = '';
let benID = '';
let projectID = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Slow network: reads leave at once and arrive after a delay that alternates long/short, so two reads can overtake each
 * other (a read started before the action may arrive after one started after it); writes are answered late too.
 */
async function slowNetwork(p: Page, readMs?: number) {
	let n = 0;
	await p.route('**/v1/**', async (route) => {
		const req = route.request();
		if (/\/v1\/sync\/(wait|head)/.test(req.url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(req.method() === 'GET' ? (readMs ?? (n++ % 2 === 0 ? 2200 : 700)) : 900);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
}

/** Records every change of "an entry with `text` is on screen" (not collapsed, not hidden; with `also`: its "Für …" line names `also`) until `stopTrace`. */
async function startTrace(p: Page, text: string, also?: string) {
	await p.evaluate(([text, also]) => {
		const w = window as unknown as { __trace: boolean[]; __rec: boolean };
		w.__trace = [];
		w.__rec = true;
		let last: boolean | null = null;
		const tick = () => {
			const shown = [...document.querySelectorAll<HTMLElement>('[data-testid=for-me-card], [data-testid=needs-card], [data-testid=review], [data-testid=question]')].some(
				(e) => !!e.textContent?.includes(text) && (!also || !!e.querySelector('[data-testid=handover-line]')?.textContent?.includes(also)) && !e.closest('[data-gone]') && e.getBoundingClientRect().height > 4 && e.checkVisibility()
			);
			if (shown !== last) w.__trace.push(shown);
			last = shown;
			if (w.__rec) requestAnimationFrame(tick);
		};
		tick();
	}, [text, also ?? ''] as const);
}
async function stopTrace(p: Page): Promise<boolean[]> {
	return p.evaluate(() => {
		const w = window as unknown as { __trace: boolean[]; __rec: boolean };
		w.__rec = false;
		return w.__trace;
	});
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	anna = await signedInPage(browser, 'Anna Flacker');
	annaID = (await call<{ id: string }>(anna, 'get', '/v1/me')).id;
	const token = (await call<{ token: string }>(anna, 'post', '/v1/invitations')).token;
	const ben = await signedInPage(browser, 'Ben Flacker', token);
	benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	await ben.context().close();
	projectID = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Flackerprojekt' })).id;
	await call(anna, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	const task = async (title: string) => (await call<{ id: string }>(anna, 'post', '/v1/tasks', { projectID, title })).id;
	const review = await task('Startseite prüfen');
	await call(anna, 'post', `/v1/tasks/${review}/review`, { summary: 'Startseite fertig.', reviewerID: annaID });
	for (const [title, prompt] of [
		['Farbe klären', 'Blau oder Grün?'],
		['Termin klären', 'Montag oder Dienstag?'],
		['Ton klären', 'Rot oder Gelb?'],
		['Zeit klären', 'Früh oder Spät?'],
		['Modus klären', 'Hell oder Dunkel?']
	]) {
		const id = await task(title);
		const q = await call<{ id: string }>(anna, 'post', `/v1/tasks/${id}/questions`, { prompt, options: prompt.replace('?', '').split(' oder ') });
		await call(anna, 'put', `/v1/questions/${q.id}/assignee`, { assigneeID: annaID });
	}
	const overviewReview = await task('Impressum prüfen');
	await call(anna, 'post', `/v1/tasks/${overviewReview}/review`, { summary: 'Impressum fertig.', reviewerID: annaID });
	const sizeTask = await task('Größe klären');
	await call(anna, 'post', `/v1/tasks/${sizeTask}/questions`, { prompt: 'Klein oder Groß?', options: ['Klein', 'Groß'] });
	// The project overview is a management-mode view.
	const prefs = await call<{ revision: number }>(anna, 'get', `/v1/me/project-prefs/${projectID}`);
	await call(anna, 'patch', `/v1/me/project-prefs/${projectID}`, { revision: prefs.revision, mode: 'management' });
	await anna.setViewportSize({ width: 390, height: 844 });
	await anna.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterAll(async () => {
	await anna?.context().close();
});

async function openMine() {
	await anna.unrouteAll({ behavior: 'ignoreErrors' });
	await anna.goto('/for-you');
	await anna.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' }).click();
	await expect(anna.getByTestId('for-me')).toBeVisible();
	await slowNetwork(anna);
}
const card = (text: string) => anna.getByTestId('for-me').getByTestId('for-me-card').filter({ hasText: text });

/** The entry leaves once and stays away: the trace is "shown, gone" and nothing after. */
async function expectGoneForGood(text: string) {
	await sleep(7000);
	const trace = await stopTrace(anna);
	expect(trace, `on screen over time for "${text}" (true = shown)`).toEqual([true, false]);
	await anna.unrouteAll({ behavior: 'ignoreErrors' });
	await anna.reload();
	await anna.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' }).click();
	await expect(anna.getByTestId('for-me')).toBeVisible();
	await expect(card(text)).toHaveCount(0);
}

test('accepting a review: the entry goes away once', async () => {
	await openMine();
	await expect(card('Startseite prüfen')).toBeVisible();
	await startTrace(anna, 'Startseite prüfen');
	await card('Startseite prüfen').getByTestId('review-accept').click();
	await expectGoneForGood('Startseite prüfen');
});

test('answering a question: the entry goes away once', async () => {
	await openMine();
	await expect(card('Blau oder Grün?')).toBeVisible();
	await startTrace(anna, 'Blau oder Grün?');
	await card('Blau oder Grün?').getByRole('button', { name: 'Blau', exact: true }).click();
	await expectGoneForGood('Blau oder Grün?');
});

test('handing a question over: the entry goes away once', async () => {
	await openMine();
	await expect(card('Montag oder Dienstag?')).toBeVisible();
	await startTrace(anna, 'Montag oder Dienstag?');
	const c = card('Montag oder Dienstag?');
	await c.getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
	await c.getByRole('combobox', { name: 'Wem geben?' }).selectOption({ label: 'Ben Flacker' });
	await expectGoneForGood('Montag oder Dienstag?');
});

// "Für mich" with a background refresh (started by a change elsewhere) still loading the state from before the action.
async function refreshInFlightMine() {
	const started = anna.waitForRequest((r) => r.method() === 'GET' && /\/v1\/(for-you|me\/for-me|questions)/.test(r.url()), { timeout: 15_000 });
	await call(anna, 'post', '/v1/tasks', { projectID, title: `Woanders ${Date.now()}` });
	await started;
}

test('answering a question while a refresh is loading: the entry goes away once', async () => {
	await openMine();
	await expect(card('Rot oder Gelb?')).toBeVisible();
	await refreshInFlightMine();
	await startTrace(anna, 'Rot oder Gelb?');
	await card('Rot oder Gelb?').getByRole('button', { name: 'Rot', exact: true }).click();
	await expectGoneForGood('Rot oder Gelb?');
});

test('handing a question over while a refresh is loading: the entry goes away once', async () => {
	await openMine();
	await expect(card('Früh oder Spät?')).toBeVisible();
	await refreshInFlightMine();
	await startTrace(anna, 'Früh oder Spät?');
	const c = card('Früh oder Spät?');
	await c.getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
	await c.getByRole('combobox', { name: 'Wem geben?' }).selectOption({ label: 'Ben Flacker' });
	await expectGoneForGood('Früh oder Spät?');
});

// Project overview: a background refresh (here started by a change elsewhere) is still loading the old state when the person
// acts. Its answer must not bring the entry back, and the reload after the action must not be dropped.
async function openOverview(section: 'reviews' | 'questions') {
	await anna.unrouteAll({ behavior: 'ignoreErrors' });
	await anna.goto(`/project/${projectID}/overview`);
	await expect(anna.getByTestId('command-center')).toBeVisible();
	await anna.getByTestId(`cc-section-${section}`).click();
	await slowNetwork(anna, 2500);
}
/** A change made elsewhere: the live refresh starts a reload of `list` with the state from before the action. */
async function refreshInFlight(list: RegExp) {
	const started = anna.waitForRequest((r) => r.method() === 'GET' && list.test(r.url()), { timeout: 15_000 });
	await call(anna, 'post', '/v1/tasks', { projectID, title: `Woanders ${Date.now()}` });
	await started;
}

/** The tab badge shows `n` within 1.5 s (no badge at 0); reads take 2.5 s, so only a counter that follows the list passes. */
async function expectBadge(section: 'reviews' | 'questions', n: number) {
	const badge = anna.getByTestId(`cc-count-${section}`);
	if (n === 0) await expect.soft(badge).toHaveCount(0, { timeout: 1500 });
	else await expect.soft(badge).toHaveText(String(n), { timeout: 1500 });
}

test('overview: accepting a review while a refresh is loading, the entry goes away once', async () => {
	await openOverview('reviews');
	const row = anna.getByTestId('cc-reviews').getByTestId('review').filter({ hasText: 'Impressum prüfen' });
	await expect(row).toBeVisible();
	await refreshInFlight(/\/v1\/reviews/);
	const n = Number(await anna.getByTestId('cc-count-reviews').textContent());
	await startTrace(anna, 'Impressum prüfen');
	await row.getByTestId('review-accept').click();
	// The counters follow the list at once, not only after the slow reload (reads take 2.5 s here).
	await expectBadge('reviews', n - 1);
	await expect.soft(anna.getByTestId('cc-summary')).toContainText(`Fällige Reviews: ${n - 1}`, { timeout: 500 });
	await expect.soft(anna.getByTestId('review-toolbar')).toContainText(`Alle (${n - 1})`, { timeout: 500 });
	await sleep(9000);
	expect(await stopTrace(anna), 'on screen over time (true = shown)').toEqual([true, false]);
});

test('overview: answering a question while a refresh is loading, the entry goes away once', async () => {
	await openOverview('questions');
	const item = anna.getByTestId('cc-questions').getByTestId('settle-slot').filter({ hasText: 'Klein oder Groß?' });
	await expect(item).toBeVisible();
	await refreshInFlight(/\/v1\/questions/);
	const n = Number(await anna.getByTestId('cc-count-questions').textContent());
	await startTrace(anna, 'Klein oder Groß?');
	await item.getByRole('button', { name: 'Klein', exact: true }).click();
	await expectBadge('questions', n - 1);
	await expect.soft(anna.getByTestId('cc-summary')).toContainText(`Offene Fragen: ${n - 1}`, { timeout: 500 });
	await sleep(9000);
	expect(await stopTrace(anna), 'on screen over time (true = shown)').toEqual([true, false]);
});

// In the overview a handed-over question stays in the list (it is still open); what must not flicker is the person it is for.
test('overview: handing a question over while a refresh is loading, the new person stays', async () => {
	await openOverview('questions');
	const item = anna.getByTestId('cc-questions').getByTestId('settle-slot').filter({ hasText: 'Hell oder Dunkel?' });
	await expect(item.getByTestId('handover-line')).toContainText('Anna Flacker');
	await refreshInFlight(/\/v1\/questions/);
	await startTrace(anna, 'Hell oder Dunkel?', 'Ben Flacker');
	await item.getByRole('button', { name: 'Jemand anderem geben', exact: true }).click();
	await item.getByRole('combobox', { name: 'Wem geben?' }).selectOption({ label: 'Ben Flacker' });
	// The new person shows at once, not only after the slow reload (reads take 2.5 s here).
	await expect.soft(item.getByTestId('handover-line')).toContainText('Ben Flacker', { timeout: 1500 });
	await sleep(9000);
	expect(await stopTrace(anna), '"für Ben Flacker" on screen over time (true = shown)').toEqual([false, true]);
});
