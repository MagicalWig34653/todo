import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card E6895483 (step 1): answering a question or deciding a review must not make the cards below jump. The answered card
// confirms at once (optimistic), collapses smoothly while the server confirms, and comes back with a message on failure.
// Needs a backend with a fresh database (bootstrap happens here). Run on its own, from the repository root:
//   scripts/web-check.sh answer-no-jump
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: { id: string };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Motion Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Ruheprojekt' } })).json();
});
test.afterAll(async () => {
	await page?.context().close();
});

async function task(title: string): Promise<string> {
	return (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title } })).json()).id;
}
async function question(title: string, prompt: string) {
	const id = await task(title);
	expect((await page.request.post(`/v1/tasks/${id}/questions`, { ...json, data: { prompt, options: ['Ja', 'Nein'] } })).status()).toBe(201);
}
async function review(title: string, summary: string) {
	const id = await task(title);
	expect((await page.request.post(`/v1/tasks/${id}/review`, { ...json, data: { summary, agentName: 'Claude Code' } })).ok()).toBe(true);
}

async function openAll() {
	await page.goto('/for-you');
	await expect(page.getByTestId('needs-you')).toBeVisible();
	const all = page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' });
	if (await all.isVisible()) await all.click();
}

/** The two cards in screen order: the upper one is answered, the lower one is watched. */
async function upperAndLower(a: Locator, b: Locator): Promise<[Locator, Locator]> {
	const [ya, yb] = [(await a.boundingBox())!.y, (await b.boundingBox())!.y];
	return ya < yb ? [a, b] : [b, a];
}

/** Samples the card's position for `ms` and keeps the layout-shift observer open for a final 200 ms. */
async function record(watched: Locator, ms = 2500) {
	await watched.evaluate((el, ms) => {
		const w = window as unknown as { __recordingDone: boolean; __tops: number[]; __shifts: { value: number; recent: boolean }[] };
		w.__recordingDone = false;
		w.__tops = [];
		w.__shifts = [];
		const shifts = new PerformanceObserver((list) => {
			for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) w.__shifts.push({ value: e.value, recent: e.hadRecentInput });
		});
		shifts.observe({ type: 'layout-shift' });
		const t0 = performance.now();
		const step = () => {
			w.__tops.push(el.getBoundingClientRect().top);
			if (performance.now() - t0 < ms) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
		setTimeout(() => {
			shifts.disconnect();
			w.__recordingDone = true;
		}, ms + 200);
	}, ms);
}
async function movement() {
	await page.waitForFunction(() => (window as unknown as { __recordingDone: boolean }).__recordingDone);
	const { tops, shifts } = await page.evaluate(() => {
		const w = window as unknown as { __recordingDone: boolean; __tops: number[]; __shifts: { value: number; recent: boolean }[] };
		return { tops: w.__tops, shifts: w.__shifts };
	});
	const steps = tops.slice(1).map((y, i) => Math.abs(y - tops[i]));
	const result = {
		total: Math.round(tops[0] - tops[tops.length - 1]),
		maxStep: Math.round(Math.max(0, ...steps)),
		frames: tops.length,
		cls: Number(shifts.filter((s) => !s.recent).reduce((a, s) => a + s.value, 0).toFixed(4)),
		shiftAll: Number(shifts.reduce((a, s) => a + s.value, 0).toFixed(4))
	};
	console.log(`movement ${test.info().title}: ${JSON.stringify(result)}`);
	return result;
}

test('answering a question: the card confirms at once and the card below glides up instead of jumping', async () => {
	await question('Gleitaufgabe A', 'Gleitfrage A?');
	await question('Gleitaufgabe B', 'Gleitfrage B?');
	await openAll();
	const [answered, watched] = await upperAndLower(
		page.getByTestId('needs-card').filter({ hasText: 'Gleitfrage A?' }),
		page.getByTestId('needs-card').filter({ hasText: 'Gleitfrage B?' })
	);
	// The server confirms late: the answer must show before that (optimistic).
	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/questions/*/answer', async (route) => {
		await held;
		await route.continue();
	});
	// The mark of the project in the sidebar follows the answer at once, before any counter reload (card 2ECC9F8C).
	const mark = page.getByTestId('project-item').filter({ hasText: 'Ruheprojekt' }).getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-count', '2');
	// One handover per card, not a second one from the shared question controls.
	await expect(answered.getByText('Jemand anderem geben')).toHaveCount(1);
	await record(watched);
	await answered.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(page.getByTestId('settle-status')).toContainText('Ja', { timeout: 300 });
	await expect(page.locator('[data-testid="settle-slot"][data-gone]')).toHaveCount(1, { timeout: 1000 });
	await expect(mark).toHaveAttribute('data-count', '1', { timeout: 1000 });
	release();
	const m = await movement();
	await page.unroute('**/v1/questions/*/answer');
	await expect(answered).toHaveCount(0);
	expect(m.total).toBeGreaterThan(40);
	// A jump moves the card the whole way in one frame; gliding spreads it over many frames.
	expect(m.maxStep).toBeLessThan(m.total * 0.5);
});

test('deciding a review: the card below glides up instead of jumping', async () => {
	await review('Reviewaufgabe A', 'Ergebnis A zum Ansehen.');
	await review('Reviewaufgabe B', 'Ergebnis B zum Ansehen.');
	await openAll();
	const [decided, watched] = await upperAndLower(
		page.getByTestId('needs-card').filter({ hasText: 'Reviewaufgabe A' }),
		page.getByTestId('needs-card').filter({ hasText: 'Reviewaufgabe B' })
	);
	await record(watched);
	await decided.getByRole('button', { name: 'Freigeben' }).click();
	await expect(page.getByTestId('settle-status')).toBeVisible({ timeout: 300 });
	const m = await movement();
	await expect(decided).toHaveCount(0);
	expect(m.total).toBeGreaterThan(40);
	expect(m.maxStep).toBeLessThan(m.total * 0.5);
});

test('a list reload that arrives while a decided card still collapses does not make the card below jump', async () => {
	await review('Reviewaufgabe C', 'Ergebnis C zum Ansehen.');
	await review('Reviewaufgabe D', 'Ergebnis D zum Ansehen.');
	await openAll();
	const [decided, watched] = await upperAndLower(
		page.getByTestId('needs-card').filter({ hasText: 'Reviewaufgabe C' }),
		page.getByTestId('needs-card').filter({ hasText: 'Reviewaufgabe D' })
	);
	// Something changes on the server, so the live refresh asks for the list. Its answer is held until the decision is stored.
	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	let asked = false;
	await page.route(/\/v1\/feed\?/, async (route) => {
		asked = true;
		await held;
		await route.continue();
	});
	await task('Nebenbei');
	await expect.poll(() => asked, { timeout: 15_000 }).toBe(true);
	// The button sits below the note field: scroll to it first, else the click's own scrolling counts as a jump.
	await decided.getByRole('button', { name: 'Freigeben' }).scrollIntoViewIfNeeded();
	await record(watched);
	const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/v1/') && r.url().includes('review'));
	await decided.getByRole('button', { name: 'Freigeben' }).click();
	await saved;
	release();
	const m = await movement();
	await page.unroute(/\/v1\/feed\?/);
	await expect(decided).toHaveCount(0);
	expect(m.total).toBeGreaterThan(40);
	expect(m.maxStep).toBeLessThan(m.total * 0.5);
});

test('a failed answer rolls back: the card returns with its controls and a clear message', async () => {
	await question('Fehleraufgabe', 'Fehlerfrage?');
	await openAll();
	const card = page.getByTestId('needs-card').filter({ hasText: 'Fehlerfrage?' });
	await page.route('**/v1/questions/*/answer', async (route) => {
		await new Promise((r) => setTimeout(r, 800));
		await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'Testfehler' }) });
	});
	await card.getByRole('button', { name: 'Nein', exact: true }).click();
	await expect(page.getByTestId('settle-status')).toContainText('Nein', { timeout: 300 });
	await expect(page.getByTestId('notice')).toBeVisible({ timeout: 5000 });
	await expect(page.getByTestId('settle-status')).toHaveCount(0);
	await expect(page.locator('[data-testid="settle-slot"][data-gone]')).toHaveCount(0);
	await expect(card.getByRole('button', { name: 'Nein', exact: true })).toBeEnabled();
	await page.unroute('**/v1/questions/*/answer');
});

test('reduced motion: no slide, the card goes at once after the confirmation', async () => {
	await question('Ruhigaufgabe A', 'Ruhigfrage A?');
	await question('Ruhigaufgabe B', 'Ruhigfrage B?');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await openAll();
	const card = page.getByTestId('needs-card').filter({ hasText: 'Ruhigfrage A?' });
	const slot = page.getByTestId('settle-slot').filter({ has: card });
	expect(await slot.evaluate((el) => getComputedStyle(el).transitionDuration.split(',').every((d) => parseFloat(d) < 0.001))).toBe(true);
	await card.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(card).toHaveCount(0);
	await page.emulateMedia({ reducedMotion: 'no-preference' });
});
