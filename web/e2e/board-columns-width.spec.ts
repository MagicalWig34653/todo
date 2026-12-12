import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session.js';

/** Let resized/themed content paint and finish finite UI transitions before measuring or recording it. */
async function settleVisuals(page: import('@playwright/test').Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	});
	await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) =>
		animation.playState === 'running' && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime))
	).length), { message: 'finite UI animations have finished' }).toBe(0);
}

// Card FB89211B: at about 960 px the third board column ("In Prüfung") was cut off at the right edge. Against the real backend.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   scripts/web-check.sh board-columns-width      (Chromium; Firefox/WebKit: npx playwright test e2e/board-columns-width.spec.ts --project=webkit)
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), 'board-columns-width');
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });

let page: Page;
let projectID = '';
const COLUMNS = ['Offen', 'In Arbeit', 'In Prüfung'];

async function call<T = { id: string }>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test('setup: project with three columns and a card in each', async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Board Breite');
	projectID = (await call('/v1/projects', { name: 'Breite' })).id;
	for (const name of COLUMNS) {
		const column = await call<{ id: string }>(`/v1/projects/${projectID}/columns`, { name });
		await call('/v1/tasks', { projectID, title: `Karte ${name}`, columnID: column.id });
	}
});

const shot = (width: number, colorScheme: string) => join(SHOTS, `board-${width}-${colorScheme === 'light' ? 'hell' : 'dunkel'}.png`);

for (const width of [960, 1024, 1280, 1536]) {
	test(`${width} px: every column is fully visible, no sideways scrolling, light and dark`, async () => {
		await page.setViewportSize({ width, height: 800 });
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await page.goto(`/project/${projectID}/board`);
			await expect(page.getByTestId('board')).toBeVisible({ timeout: 20_000 });
			await expect(page.getByTestId('board-lane')).toHaveCount(COLUMNS.length);
			await settleVisuals(page);
			const m = await page.evaluate(() => {
				const board = document.querySelector('[data-testid="board"]') as HTMLElement;
				return {
					scroll: board.scrollWidth - board.clientWidth,
					window: window.innerWidth,
					lanes: Array.from(document.querySelectorAll('[data-testid="board-lane"]')).map((l) => {
						const r = l.getBoundingClientRect();
						return { name: l.getAttribute('data-name'), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) };
					}),
					add: Math.round((document.querySelector('[data-testid="board-add-column"]') as HTMLElement).getBoundingClientRect().right),
					spare: Math.round((document.querySelector('[data-testid="board-add-column"]') as HTMLElement).getBoundingClientRect().width - 36)
				};
			});
			const label = `${width} ${colorScheme}: ${JSON.stringify(m)}`;
			for (const lane of m.lanes) {
				expect(lane.right, `lane ${lane.name} cut off at ${label}`).toBeLessThanOrEqual(m.window);
				expect(lane.width, `lane ${lane.name} too narrow at ${label}`).toBeGreaterThanOrEqual(158);
			}
			expect(m.add, `add-column slot cut off at ${label}`).toBeLessThanOrEqual(m.window);
			expect(m.scroll, `board scrolls sideways at ${label}`).toBeLessThanOrEqual(1);
			// Room to spare (width of the add-column slot above its 36 px minimum): Linux runners (CI) lose a few pixels to scrollbars and font metrics, the layout must not sit on the edge.
			expect(m.spare, `no room to spare at ${label}`).toBeGreaterThanOrEqual(40);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page overflows at ${label}`).toBeLessThanOrEqual(0);
			// The text of the cards is still readable: the title of each card is visible inside its column.
			for (const name of COLUMNS) {
				const box = (await page.getByTestId('board-card').filter({ hasText: `Karte ${name}` }).boundingBox())!;
				expect(box.x + box.width, `card ${name} cut off at ${label}`).toBeLessThanOrEqual(width);
			}
			await page.screenshot({ path: shot(width, colorScheme), animations: 'disabled' });
		}
	});
}

test('768 px: too narrow for three columns, so the board scrolls sideways and the last column can be brought fully into view', async () => {
	await page.setViewportSize({ width: 768, height: 800 });
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto(`/project/${projectID}/board`);
		await expect(page.getByTestId('board-lane')).toHaveCount(COLUMNS.length, { timeout: 20_000 });
		const last = page.getByTestId('board-lane').last();
		await last.scrollIntoViewIfNeeded();
		await settleVisuals(page);
		const box = (await last.boundingBox())!;
		expect(box.x + box.width, `last column cut off at 768 ${colorScheme}`).toBeLessThanOrEqual(768);
		expect(box.width).toBeGreaterThanOrEqual(158);
		expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'page itself must not overflow').toBeLessThanOrEqual(0);
		await page.screenshot({ path: shot(768, colorScheme), animations: 'disabled' });
	}
});
