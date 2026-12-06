import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, request, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { signedInPage } from './support/session';
import { seedNow, type NowIds } from './support/nowSeed';

// Card 3C50337B: load-time measurement of "Jetzt" (/now) and "Für dich" (/for-you), before and after merging them.
// Cold load (no service worker), desktop and throttled phone. Per page: API requests (path, bytes, ms), payload, time until
// usable (first content marker visible), LCP. Writes perf-jff-<label>.json to PERF_OUT.
//   PERF_OUT=<dir> PERF_LABEL=before|after scripts/web-check.sh perf-jetzt-fuer-dich
const OUT = process.env.PERF_OUT ?? join(tmpdir(), 'todolino-perf');
const LABEL = process.env.PERF_LABEL ?? 'run';
const RUNS = Number(process.env.PERF_RUNS ?? 3);
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

type Api = { path: string; bytes: number; ms: number };
const profiles = {
	desktop: { viewport: { width: 1280, height: 900 }, throttle: false },
	mobile: { viewport: { width: 390, height: 844 }, throttle: true }
} as const;
/** The route(s) under test: before the merge two pages, afterwards the merged page is reachable under both addresses. */
const pages = [
	{ name: 'now', path: '/now', ready: '[data-testid="now-block"]' },
	{ name: 'for-you', path: '/for-you', ready: '[data-testid="needs-you"], [data-testid="for-me"], [data-testid="posts"], [data-testid="for-you-empty"]' }
];

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

test('measure /now and /for-you cold (desktop and phone)', async ({ browser }) => {
	test.skip(!process.env.PERF_LABEL, 'only for a measurement run (PERF_LABEL=before|after)');
	test.setTimeout(900_000);
	mkdirSync(OUT, { recursive: true });
	const setup = await signedInPage(browser, 'Tempo Jetzt');
	const helper: APIRequestContext = await request.newContext({ baseURL: test.info().project.use.baseURL });
	const ids: NowIds = await seedNow(setup, helper);
	// Posts for the feed: progress notes on the seeded cards.
	for (const id of Object.values(ids.tasks)) {
		for (let i = 0; i < 4; i++) await setup.request.post(`/v1/tasks/${id}/progress-notes`, { headers: { 'Content-Type': 'application/json' }, data: { note: `Zwischenstand ${i + 1}: ${'Text '.repeat(10)}`, percent: 10 * (i + 1) } });
	}
	const state = await setup.context().storageState();
	await setup.context().close();

	const result: Record<string, unknown> = {};
	for (const [pname, prof] of Object.entries(profiles)) {
		for (const target of pages) {
			const runs: { usableMs: number; lcp: number; requests: number; apiCount: number; apiKB: number; totalKB: number; api: Api[] }[] = [];
			for (let r = 0; r < RUNS; r++) {
				const ctx = await browser.newContext({ storageState: state, viewport: prof.viewport, serviceWorkers: 'block' });
				await ctx.addInitScript(() => {
					const w = window as unknown as { __lcp: number };
					w.__lcp = 0;
					new PerformanceObserver((l) => l.getEntries().forEach((e) => (w.__lcp = Math.max(w.__lcp, e.startTime)))).observe({ type: 'largest-contentful-paint', buffered: true });
				});
				const page: Page = await ctx.newPage();
				if (prof.throttle) {
					const cdp = await ctx.newCDPSession(page);
					await cdp.send('Network.enable');
					await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
					await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
				}
				await page.goto(target.path);
				await page.locator(target.ready).first().waitFor({ timeout: 90_000 });
				const usableMs = Math.round(await page.evaluate(() => performance.now()));
				await page.waitForTimeout(2500); // late requests (live service, entry counters)
				const m = await page.evaluate(() => {
					const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
					const api = res.filter((e) => new URL(e.name).pathname.startsWith('/v1/')).map((e) => ({ path: new URL(e.name).pathname + new URL(e.name).search, bytes: e.encodedBodySize, ms: Math.round(e.responseEnd - e.startTime) }));
					return { lcp: Math.round((window as unknown as { __lcp: number }).__lcp), requests: res.length, api, totalBytes: res.reduce((s, e) => s + (e.encodedBodySize || 0), 0) };
				});
				runs.push({ usableMs, lcp: m.lcp, requests: m.requests, apiCount: m.api.length, apiKB: Math.round(m.api.reduce((s, a) => s + a.bytes, 0) / 102.4) / 10, totalKB: Math.round(m.totalBytes / 102.4) / 10, api: m.api });
				if (r === 0) await page.screenshot({ path: join(OUT, `${LABEL}-${target.name}-${pname}.png`) });
				await ctx.close();
			}
			result[`${pname}-${target.name}`] = {
				usableMsMedian: median(runs.map((x) => x.usableMs)),
				lcpMedian: median(runs.map((x) => x.lcp)),
				requests: runs[0].requests,
				apiCount: runs[0].apiCount,
				apiKB: runs[0].apiKB,
				totalKB: runs[0].totalKB,
				api: runs[0].api,
				runsUsableMs: runs.map((x) => x.usableMs)
			};
		}
	}
	await helper.dispose();
	await journey(browser, state);
	writeFileSync(join(OUT, `perf-jff-${LABEL}.json`), JSON.stringify(result, null, 2));
	expect(Object.keys(result).length).toBe(4);
});

// The journey of the person: open "Für dich" cold, then look at "Jetzt" (before: click the entry, after: it is on the page).
// Time from navigation start until both contents are visible, ms, median of RUNS.

async function journey(browser: Browser, state: Awaited<ReturnType<BrowserContext['storageState']>>) {
	const out: Record<string, number[]> = {};
	for (const [pname, prof] of Object.entries(profiles)) {
		const runs: number[] = [];
		for (let r = 0; r < RUNS; r++) {
			const ctx = await browser.newContext({ storageState: state, viewport: prof.viewport, serviceWorkers: 'block' });
			const page = await ctx.newPage();
			if (prof.throttle) {
				const cdp = await ctx.newCDPSession(page);
				await cdp.send('Network.enable');
				await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
			}
			const t0 = Date.now();
			await page.goto('/for-you');
			await page.locator('[data-testid="needs-you"]').first().waitFor({ timeout: 90_000 });
			if (await page.getByTestId('now-entry').count()) {
				await page.getByTestId('now-entry').click();
				await page.getByTestId('now-asof').waitFor({ timeout: 90_000 });
			} else {
				await page.getByTestId('now-block').waitFor({ timeout: 90_000 });
			}
			runs.push(Date.now() - t0);
			await ctx.close();
		}
		out[pname] = runs;
	}
	writeFileSync(join(OUT, `journey-${LABEL}.json`), JSON.stringify(out));
	console.log('JOURNEY', LABEL, JSON.stringify(out));
}
