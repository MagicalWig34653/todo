import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

/** Let the browser render the changed layout, then wait for finite entrance/move animations (never skeleton pulses). */
async function settleMotion(p: Page) {
	await p.evaluate(async () => {
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
			.map((a) => a.finished.catch(() => {})));
	});
}

// Card E6895483 (step 2): loading placeholders in card size that only show after ~150 ms (no flicker on fast answers),
// and short calm animations (150–250 ms) for dialogs, tab and view changes, expanding and a card changing its column.
// With prefers-reduced-motion nothing moves. Needs a backend with a fresh database. From the repository root:
//   scripts/web-check.sh motion-loading
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: { id: string };

type Motion = { kind: 'css' | 'js'; name: string; who: string; ms: number };
type Sample = { t: number; present: boolean; opacity: number; h: number; w: number };

/** Records every animation that starts (CSS animations and Web Animations, which Svelte transitions use) and samples the
 * loading placeholders on every frame. Runs before the app on every navigation of the context. */
function recorder() {
	const w = window as unknown as { __motion: Motion[]; __samples: Sample[] };
	w.__motion = [];
	w.__samples = [];
	const who = (el: Element) => (el.closest('[data-testid]') as HTMLElement | null)?.dataset.testid ?? el.tagName.toLowerCase();
	const ms = (v: string) => (v.endsWith('ms') ? parseFloat(v) : parseFloat(v) * 1000);
	const animate = Element.prototype.animate;
	Element.prototype.animate = function (this: Element, keyframes, options) {
		const d = typeof options === 'number' ? options : Number(options?.duration ?? 0);
		w.__motion.push({ kind: 'js', name: 'transition', who: who(this), ms: d });
		return animate.call(this, keyframes, options);
	};
	document.addEventListener(
		'animationstart',
		(e) => {
			const el = e.target as Element;
			const style = getComputedStyle(el);
			const names = style.animationName.split(',').map((x) => x.trim());
			const i = Math.max(0, names.indexOf(e.animationName));
			w.__motion.push({ kind: 'css', name: e.animationName, who: who(el), ms: ms(style.animationDuration.split(',')[i].trim()) });
		},
		true
	);
	const t0 = performance.now();
	const step = () => {
		const els = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="card-skeleton"]'));
		const op = els.reduce((m, el) => Math.max(m, Number(getComputedStyle(el).opacity)), 0);
		const r = els[0]?.getBoundingClientRect();
		w.__samples.push({ t: performance.now() - t0, present: els.length > 0, opacity: op, h: r?.height ?? 0, w: r?.width ?? 0 });
		if (performance.now() - t0 < 6000) requestAnimationFrame(step);
	};
	requestAnimationFrame(step);
}

const motions = (p: Page) => p.evaluate(() => (window as unknown as { __motion: Motion[] }).__motion.filter((m) => m.name !== 'pulse'));
const clearMotions = (p: Page) => p.evaluate(() => ((window as unknown as { __motion: Motion[] }).__motion = []));
const samples = (p: Page) => p.evaluate(() => (window as unknown as { __samples: Sample[] }).__samples);
/** The longest animation started for `who` since the last clear (0 when none). */
async function longest(p: Page, who: string): Promise<number> {
	return Math.max(0, ...(await motions(p)).filter((m) => m.who === who).map((m) => m.ms));
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Motion Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.context().addInitScript(recorder);
	project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Ladeprojekt' } })).json();
	for (const title of ['Erste Karte', 'Zweite Karte', 'Dritte Karte']) {
		expect((await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title } })).ok()).toBe(true);
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

async function openProject(p: Page) {
	await p.goto(`/project/${project.id}/list`);
	await expect(p.getByText('Erste Karte')).toBeVisible();
}

test('slow load: card-sized placeholders appear only after about 150 ms and give way to the cards', async () => {
	await page.route('**/v1/tasks?**', async (route) => {
		await new Promise((r) => setTimeout(r, 1200));
		await route.continue();
	});
	try {
		await openProject(page);
	} finally {
		await page.unroute('**/v1/tasks?**');
	}
	const s = await samples(page);
	const first = s.find((x) => x.present);
	expect(first, 'a placeholder is shown while the tasks load').toBeTruthy();
	expect(first!.opacity, 'the placeholder starts invisible').toBeLessThan(0.05);
	const shown = s.find((x) => x.present && x.opacity > 0.5);
	expect(shown, 'the placeholder becomes visible on a slow load').toBeTruthy();
	expect(shown!.t - first!.t, 'visible only after ~150 ms').toBeGreaterThanOrEqual(130);
	expect(shown!.h, 'card height').toBeGreaterThanOrEqual(40);
	expect(shown!.w, 'card width').toBeGreaterThanOrEqual(240);
	await expect(page.getByTestId('card-skeleton')).toHaveCount(0);
});

test('fast load: no placeholder flashes up', async () => {
	await openProject(page);
	// Explicit negative observation window: sample frames for 300 ms after the fast answer to catch a late flash.
	await page.waitForTimeout(300);
	const s = await samples(page);
	expect(Math.max(0, ...s.map((x) => x.opacity))).toBeLessThan(0.05);
});

test('failed load: the placeholder goes away and the message stays (list and board)', async () => {
	for (const view of ['list', 'board']) {
		await page.route('**/v1/tasks?**', async (route) => {
			await new Promise((r) => setTimeout(r, 400));
			await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ reason: 'kaputt' }) }).catch(() => {});
		});
		await page.route(`**/v1/projects/${project.id}/board`, (route) => route.abort());
		try {
			await page.goto(`/project/${project.id}/${view}`);
			await expect(page.getByTestId('notice').first()).toBeVisible({ timeout: 10_000 });
			await expect(page.getByTestId('card-skeleton'), `${view}: no endless placeholder after the failure`).toHaveCount(0, { timeout: 3000 });
			await expect(page.getByText('Erste Karte')).toHaveCount(0);
		} finally {
			await page.unrouteAll({ behavior: 'wait' });
		}
	}
});

async function viewAs(p: Page, name: 'Liste' | 'Board') {
	await p.getByTestId('display-menu').click();
	await p.getByRole('dialog', { name: 'Anzeige' }).getByRole('button', { name, exact: true }).click();
	await p.keyboard.press('Escape');
}

/** Opens the shortcuts dialog, switches list → board and moves a card to another column (rows no longer expand, UX step 2). */
async function exercise(p: Page, mover: string) {
	const seen: Record<string, number> = {};
	await openProject(p);

	await clearMotions(p);
	await p.locator('main').click({ position: { x: 5, y: 5 } });
	await p.keyboard.press('?');
	await expect(p.getByTestId('shortcuts-overlay')).toBeVisible();
	await settleMotion(p);
	seen.dialog = await longest(p, 'shortcuts-overlay');
	seen.backdrop = await longest(p, 'dialog-backdrop');
	await p.keyboard.press('Escape');

	await clearMotions(p);
	await viewAs(p, 'Board');
	await expect(p.getByTestId('board')).toBeVisible();
	await settleMotion(p);
	seen.view = await longest(p, 'project-content');

	await clearMotions(p);
	const card = p.getByTestId('board-card').filter({ hasText: mover });
	await card.hover();
	await card.getByRole('button', { name: `Aktionen für „${mover}“` }).click();
	await p.getByRole('menuitem', { name: 'In Arbeit' }).or(p.getByRole('button', { name: 'In Arbeit', exact: true })).last().click();
	await expect(p.getByTestId('board-lane').filter({ hasText: 'In Arbeit' }).getByText(mover)).toBeVisible();
	await settleMotion(p);
	seen.column = await longest(p, 'board-card-motion');

	await viewAs(p, 'Liste');
	return seen;
}

test('dialogs, view changes, expanding and column changes animate calmly in 150–250 ms', async () => {
	const seen = await exercise(page, 'Zweite Karte');
	for (const [what, ms] of Object.entries(seen)) {
		expect(ms, `${what} animates`).toBeGreaterThanOrEqual(150);
		expect(ms, `${what} stays short`).toBeLessThanOrEqual(250);
	}
});

test('prefers-reduced-motion: nothing moves', async () => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	try {
		const seen = await exercise(page, 'Dritte Karte');
		for (const [what, ms] of Object.entries(seen)) expect(ms, `${what} does not move`).toBeLessThanOrEqual(1);
		expect((await motions(page)).filter((m) => m.ms > 1)).toEqual([]);
	} finally {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
	}
});
