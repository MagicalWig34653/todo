import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card E6895483 (step 2): speed measurement before/after. Opens a project with 40 cards cold (direct link) and from the
// sidebar, on desktop and on a throttled phone, light and dark. Records LCP, CLS, INP (opening a card's details), the
// requests (API and JavaScript) and the JavaScript bytes. Writes perf-<label>.json and screenshots to PERF_OUT.
//   scripts/web-check.sh perf-measure         (PERF_OUT=<dir> PERF_LABEL=before|after)
const OUT = process.env.PERF_OUT ?? join(tmpdir(), 'todolino-perf');
const LABEL = process.env.PERF_LABEL ?? 'run';
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };

type Vitals = { lcp: number; cls: number; inp: number; api: number; js: number; jsKB: number; requests: number };

function observe() {
	const w = window as unknown as { __v: { lcp: number; cls: number; inp: number } };
	w.__v = { lcp: 0, cls: 0, inp: 0 };
	new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__v.lcp = Math.max(w.__v.lcp, e.startTime)))).observe({ type: 'largest-contentful-paint', buffered: true });
	new PerformanceObserver((l) =>
		(l.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]).forEach((e) => {
			if (!e.hadRecentInput) w.__v.cls += e.value;
		})
	).observe({ type: 'layout-shift', buffered: true });
	new PerformanceObserver((l) =>
		(l.getEntries() as unknown as { duration: number; interactionId: number }[]).forEach((e) => {
			if (e.interactionId) w.__v.inp = Math.max(w.__v.inp, e.duration);
		})
	).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
}

async function collect(p: Page, since = 0): Promise<Vitals> {
	return p.evaluate((since) => {
		const v = (window as unknown as { __v: { lcp: number; cls: number; inp: number } }).__v;
		const res = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((r) => r.startTime >= since);
		const js = res.filter((r) => /\.js(\?|$)/.test(r.name));
		return {
			lcp: Math.round(v.lcp),
			cls: Math.round(v.cls * 10000) / 10000,
			inp: Math.round(v.inp),
			api: res.filter((r) => new URL(r.name).pathname.startsWith('/v1/')).length,
			js: js.length,
			jsKB: Math.round(js.reduce((s, r) => s + (r.encodedBodySize || 0), 0) / 1024),
			requests: res.length
		};
	}, since);
}

const profiles = {
	desktop: { viewport: { width: 1280, height: 900 }, throttle: false },
	mobile: { viewport: { width: 390, height: 844 }, throttle: true }
} as const;

test('measure opening a project (desktop and phone, light and dark)', async ({ browser }) => {
	test.setTimeout(240_000);
	mkdirSync(OUT, { recursive: true });
	const setup = await signedInPage(browser, 'Tempo Tester');
	const project = await (await setup.request.post('/v1/projects', { ...json, data: { name: 'Tempoprojekt' } })).json();
	for (let i = 1; i <= 40; i++) {
		const description = `Beschreibung ${i}: ${'Text '.repeat(i % 7 * 6)}`;
		expect((await setup.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: `Karte ${i}`, description } })).ok()).toBe(true);
	}
	const state = await setup.context().storageState();
	await setup.context().close();

	const result: Record<string, Vitals & { openApi: number; openJs: number; openMs: number }> = {};
	for (const [name, prof] of Object.entries(profiles)) {
		for (const scheme of ['light', 'dark'] as const) {
			const ctx = await browser.newContext({ storageState: state, viewport: prof.viewport, colorScheme: scheme, serviceWorkers: 'block' });
			await ctx.addInitScript(observe);
			const page = await ctx.newPage();
			if (prof.throttle) {
				const cdp = await ctx.newCDPSession(page);
				await cdp.send('Network.enable');
				await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			}
			// Cold: direct link to the project list.
			await page.goto(`/project/${project.id}/list`);
			await expect(page.getByText('Karte 30', { exact: true })).toBeVisible({ timeout: 60_000 });
			// Deliberate real performance-observer sampling window (LCP/CLS/INP and late resource entries).
			await page.waitForTimeout(1500);
			await page.getByTestId('task-title').first().click(); // the card window (UX step 2: no inline details)
			await page.getByTestId('card-dialog').waitFor();
			// Deliberate real performance-observer sampling window (LCP/CLS/INP and late resource entries).
			await page.waitForTimeout(800);
			const cold = await collect(page);
			await page.screenshot({ path: join(OUT, `${LABEL}-${name}-${scheme}.png`) });

			// Warm: from another view, open the project in the sidebar (or the phone's area "Projekte").
			await page.goto('/for-you');
			await expect(page.getByTestId('account-menu').first()).toBeAttached({ timeout: 60_000 });
			// Deliberate real performance-observer sampling window (LCP/CLS/INP and late resource entries).
			await page.waitForTimeout(1500);
			const t0 = await page.evaluate(() => performance.now());
			if (name === 'mobile') await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' }).click();
			// A phone opens "Projekte" with the priority list, a wide window has the project in the sidebar.
			const entry =
				name === 'mobile'
					? page.getByTestId('priority-row').filter({ hasText: 'Tempoprojekt' }).getByTestId('priority-name')
					: page.getByTestId('project-item').filter({ hasText: 'Tempoprojekt' }).getByRole('button', { name: /Tempoprojekt/ });
			await entry.first().click();
			await expect(page.getByText('Karte 30', { exact: true })).toBeVisible({ timeout: 60_000 });
			const openMs = Math.round((await page.evaluate(() => performance.now())) - t0);
			// Deliberate real performance-observer sampling window (LCP/CLS/INP and late resource entries).
			await page.waitForTimeout(1000);
			const warm = await collect(page, t0);
			result[`${name}-${scheme}`] = { ...cold, openApi: warm.api, openJs: warm.js, openMs };
			await ctx.close();
		}
	}
	writeFileSync(join(OUT, `perf-${LABEL}.json`), JSON.stringify(result, null, 2));
	console.log(JSON.stringify(result));
});
