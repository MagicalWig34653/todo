import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 2ECC9F8C: no waiting and no jumping, with a lot of data and a slow server.
//   - every page seen before is on screen within 100 ms of the click, although every request takes 2 s,
//   - no layout shift on any main page,
//   - an answered question never comes back, also when a reload of the list is under way while it is answered.
// SPEED_REPORT=<file> only measures (no limits) and writes the numbers: the same spec gives "before" and "after".
//   SPEED_SCALE=small shrinks the data for a quick local run; CI and the report use the full size.
const report = process.env.SPEED_REPORT;
const small = process.env.SPEED_SCALE === 'small';
const PICTURES = process.env.E2E_PICTURES ?? join(tmpdir(), 'todolino-speed');
const SIZE = small ? { projects: 4, cards: 60, attachments: [3, 8] } : { projects: 25, cards: 1500, attachments: [50, 200] };
const REVISIT_LIMIT_MS = 100;
const json = { headers: { 'Content-Type': 'application/json' } };
// A 1x1 PNG, enough for a preview tile.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test.describe.configure({ mode: 'serial' });
let page: Page;
let big = '';
const heavy: string[] = [];
let delayMs = 0;
let calls = 0;
const numbers: Record<string, unknown> = {};

async function post<T = { id: string }>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
/** Runs `work` for 0..n-1, eight at a time. */
async function many(n: number, work: (i: number) => Promise<unknown>) {
	let i = 0;
	await Promise.all(Array.from({ length: 8 }, async () => {
		while (i < n) await work(i++);
	}));
}
async function attach(taskID: string, i: number) {
	const bytes = Buffer.concat([PNG, Buffer.from(`\n${i}`)]);
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename: `picture-${String(i).padStart(3, '0')}.png`, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { Authorization: `Bearer ${cap.token}`, 'Content-Type': 'application/octet-stream' }, data: bytes });
	expect(put.status(), await put.text()).toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(900_000);
	mkdirSync(PICTURES, { recursive: true });
	page = await signedInPage(browser, 'Speed Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	big = (await post('/v1/projects', { name: 'Großprojekt' })).id;
	const projects = [big];
	for (let i = 1; i < SIZE.projects; i++) projects.push((await post('/v1/projects', { name: `Projekt ${i}`, parentID: i % 3 === 0 ? projects[i - 1] : null })).id);
	await many(SIZE.cards, async (i) => {
		const task = await post<{ id: string; version: number }>('/v1/tasks', { projectID: big, title: `Karte ${i + 1}: Ablauf für die Abrechnung prüfen` });
		if (i % 5 < 3) await page.request.patch(`/v1/tasks/${task.id}`, { ...json, data: { version: task.version, status: 'done' } });
		// Open cards (not "done"), so they are on the board without unfolding anything.
		if (i % 5 === 3 && heavy.length < SIZE.attachments.length) heavy.push(task.id);
	});
	for (let p = 1; p < projects.length; p++) await many(small ? 2 : 12, (i) => post('/v1/tasks', { projectID: projects[p], title: `Aufgabe ${p}.${i}` }));
	for (let k = 0; k < SIZE.attachments.length; k++) await many(SIZE.attachments[k], (i) => attach(heavy[k], i));
	for (let i = 0; i < 12; i++) {
		const t = await post('/v1/tasks', { projectID: projects[1 + (i % (projects.length - 1))], title: `Rückfrage-Aufgabe ${i + 1}` });
		await post(`/v1/tasks/${t.id}/questions`, { prompt: `Soll Variante ${i + 1} gebaut werden?`, options: ['Ja', 'Nein'] });
	}
	for (let i = 0; i < 6; i++) {
		const t = await post('/v1/tasks', { projectID: projects[1 + (i % (projects.length - 1))], title: `Prüf-Aufgabe ${i + 1}` });
		await post(`/v1/tasks/${t.id}/review`, { summary: `Ergebnis ${i + 1} ist fertig und kann angesehen werden.`, agentName: 'Claude Code' });
	}
	// Every answer of the server takes `delayMs` longer; the long poll for changes is left alone.
	await page.context().route((url) => url.pathname.startsWith('/v1/') && url.pathname !== '/v1/sync/wait', async (route) => {
		calls++;
		if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
		await route.continue().catch(() => undefined);
	});
});
test.afterAll(async () => {
	if (report) writeFileSync(report, JSON.stringify(numbers, null, 2));
	await page?.context().close();
});

/** The main pages: how a person gets there and what has to be on screen. */
const PAGES = [
	{ name: 'Für dich', open: () => page.getByTestId('area-forYou').click(), ready: '[data-testid="needs-you"]' },
	{ name: 'Jetzt', open: () => page.getByTestId('area-now').click(), ready: '[data-testid="now-view"]' },
	{ name: 'Aufgaben', open: () => page.getByTestId('area-tasks').click(), ready: '[data-testid="tasks-view"]' },
	{ name: 'Projekte', open: () => page.getByTestId('area-projects').click(), ready: '[data-testid="projects-view"]' },
	{ name: 'Großprojekt', open: () => page.getByTestId('side-panel').getByText('Großprojekt', { exact: true }).first().click(), ready: '[data-testid="board"] [data-testid="board-card"], [data-testid="task-line"]' },
	{ name: 'Start', open: () => page.getByTestId('area-home').click(), ready: '[data-testid="dashboard"]' }
];

/** Starts the clock in the page, clicks, and takes the time when the content is there and no loading placeholder is. */
async function timeTo(open: () => Promise<void>, ready: string): Promise<number> {
	await page.evaluate((ready) => {
		const w = window as unknown as { __shown: Promise<number> };
		w.__shown = new Promise<number>((resolve) => {
			addEventListener('click', () => {
				const t0 = performance.now();
				const look = () => {
					const el = document.querySelector<HTMLElement>(ready);
					const loading = document.querySelector('main [data-testid$="-loading"], main [data-testid$="-skeleton"], [role="dialog"] [data-testid$="-skeleton"]');
					if (el && el.offsetParent && !loading) resolve(Math.round(performance.now() - t0));
					else requestAnimationFrame(look);
				};
				requestAnimationFrame(look);
			}, { capture: true, once: true });
		});
	}, ready);
	await open();
	return page.evaluate(() => (window as unknown as { __shown: Promise<number> }).__shown);
}
/** Sum of all layout shifts from now until the returned function is called (also those right after a click). */
async function shifts(): Promise<() => Promise<number>> {
	await page.evaluate(() => {
		const w = window as unknown as { __cls: number; __obs: PerformanceObserver };
		w.__obs?.disconnect();
		w.__cls = 0;
		w.__obs = new PerformanceObserver((list) => {
			for (const e of list.getEntries() as unknown as { value: number }[]) w.__cls += e.value;
		});
		w.__obs.observe({ type: 'layout-shift' });
	});
	return () => page.evaluate(() => Number((window as unknown as { __cls: number }).__cls.toFixed(4)));
}
const quiet = () => page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => undefined);
function check(value: number, limit: number, what: string) {
	if (!report) expect(value, what).toBeLessThanOrEqual(limit);
}

for (const delay of [300, 2000]) {
	test(`pages at ${delay} ms: visited pages are there at once and nothing shifts`, async () => {
		test.setTimeout(600_000);
		delayMs = 0;
		await page.goto('/for-you');
		await expect(page.getByTestId('needs-you')).toBeVisible({ timeout: 60_000 });
		await quiet();
		delayMs = delay;
		const first: Record<string, number> = {};
		const requests: Record<string, number> = {};
		for (const p of PAGES) {
			const before = calls;
			first[p.name] = await timeTo(p.open, p.ready);
			await quiet();
			requests[p.name] = calls - before;
		}
		const revisit: Record<string, number> = {};
		const shifted: Record<string, number> = {};
		for (const p of PAGES) {
			const measured = await shifts();
			revisit[p.name] = await timeTo(p.open, p.ready);
			await quiet();
			await page.waitForTimeout(300);
			shifted[p.name] = await measured();
		}
		numbers[`${delay}ms`] = { first, requests, revisit, shifted };
		console.log(`speed ${delay}ms ${JSON.stringify(numbers[`${delay}ms`])}`);
		for (const p of PAGES) {
			check(revisit[p.name], REVISIT_LIMIT_MS, `${p.name}: visited page at ${delay} ms`);
			check(shifted[p.name], 0, `${p.name}: layout shift at ${delay} ms`);
		}
	});

	test(`cards with many attachments at ${delay} ms`, async () => {
		test.setTimeout(300_000);
		delayMs = 0;
		await page.goto(`/project/${big}/board`);
		await expect(page.getByTestId('board-card').first()).toBeVisible({ timeout: 60_000 });
		await quiet();
		delayMs = delay;
		const result: Record<string, number> = {};
		for (let k = 0; k < heavy.length; k++) {
			const row = page.locator(`[data-testid="board-card"][data-id="${heavy[k]}"]`);
			const open = async () => {
				await row.scrollIntoViewIfNeeded();
				await row.getByRole('button', { name: /^Karte/ }).click();
			};
			const n = SIZE.attachments[k];
			result[`first ${n}`] = await timeTo(open, '[role="dialog"] [data-testid="attachment"]');
			await quiet();
			await page.keyboard.press('Escape');
			await expect(page.getByTestId('card-dialog')).toHaveCount(0);
			result[`again ${n}`] = await timeTo(open, '[role="dialog"] [data-testid="attachment"]');
			await quiet();
			await page.keyboard.press('Escape');
			await expect(page.getByTestId('card-dialog')).toHaveCount(0);
			check(result[`again ${n}`], REVISIT_LIMIT_MS, `card with ${n} attachments opened again at ${delay} ms`);
		}
		numbers[`cards ${delay}ms`] = result;
		console.log(`speed cards ${delay}ms ${JSON.stringify(result)}`);
	});
}

test('an answered question never comes back, also with a reload under way', async () => {
	test.setTimeout(180_000);
	delayMs = 0;
	await page.goto('/for-you');
	await expect(page.getByTestId('needs-you')).toBeVisible({ timeout: 60_000 });
	const all = page.getByTestId('for-you-all');
	if (await all.isVisible()) await all.click();
	await quiet();
	delayMs = 2000;
	const card = page.getByTestId('needs-you-item').filter({ hasText: 'Soll Variante 1 gebaut werden?' }).first();
	// A change from elsewhere starts a reload of the list; the answer goes out while it is under way.
	await post('/v1/tasks', { projectID: big, title: 'Änderung von anderswo' });
	await page.waitForRequest((r) => r.url().includes('/v1/feed'), { timeout: 30_000 });
	await card.getByRole('button', { name: 'Ja', exact: true }).click();
	const seen = await page.evaluate(async () => {
		const open = () => [...document.querySelectorAll<HTMLElement>('[data-testid="needs-you-item"]')].some((e) => e.textContent?.includes('Soll Variante 1 gebaut werden?') && e.getBoundingClientRect().height > 1 && !e.textContent.includes('Beantwortet'));
		let gone = false;
		let returns = 0;
		const end = performance.now() + 12_000;
		while (performance.now() < end) {
			const now = open();
			if (!now) gone = true;
			else if (gone) returns++;
			await new Promise((r) => requestAnimationFrame(r));
		}
		return { gone, returns };
	});
	numbers['answered card returns (frames)'] = seen.returns;
	await page.screenshot({ path: join(PICTURES, 'for-you-after-answer.png') });
	if (!report) expect(seen).toEqual({ gone: true, returns: 0 });
});
