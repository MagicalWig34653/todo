import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 0192C7E4: a card with 200 attachments, opened cold by its link, is on screen in under a second and every read of the
// API happens once. Before the fix the card context and the attachment list were read three times each, the board and the
// task lists several times. Times and requests are printed (and written to PERF_OUT) so the CI log carries the numbers.
//   scripts/web-check.sh card-open-requests
const ATTACHMENTS = 200;
const VISIBLE_LIMIT_MS = 1_000;
const json = { headers: { 'Content-Type': 'application/json' } };
// The live refresh asks "did anything change?" by design: the baseline read, the conditional check and the long poll.
const REPEATABLE = ['/v1/sync/'];

function png(width: number, height: number, seed: number): Buffer {
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type), data]);
		const out = Buffer.alloc(body.length + 8);
		out.writeUInt32BE(data.length, 0);
		body.copy(out, 4);
		out.writeUInt32BE(crc32(body), body.length + 4);
		return out;
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 2, 0, 0, 0], 8);
	const rows = Buffer.alloc((width * 3 + 1) * height);
	for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set([(seed * 37 + y) % 256, (y / 3) % 256, (x / 5) % 256], y * (width * 3 + 1) + 1 + x * 3);
	return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test('a card with 200 attachments opens by link in under a second and reads everything once', async ({ browser }) => {
	test.setTimeout(240_000);
	const setup = await signedInPage(browser, 'Anhang Tester');
	const project = await post<{ id: string }>(setup, '/v1/projects', { name: 'Website Relaunch' });
	let card = '';
	for (let i = 1; i <= 40; i++) {
		const task = await post<{ id: string }>(setup, '/v1/tasks', { projectID: project.id, title: i === 1 ? 'Abnahmebilder sammeln' : `Karte ${i}` });
		if (i === 1) card = task.id;
	}
	const images = Array.from({ length: 8 }, (_, i) => png(640, 400, i));
	for (let from = 0; from < ATTACHMENTS; from += 8) {
		await Promise.all(
			Array.from({ length: Math.min(8, ATTACHMENTS - from) }, async (_, k) => {
				const i = from + k;
				// A trailing marker keeps the checksums distinct.
				const bytes = Buffer.concat([images[i % images.length]!, Buffer.from(String(i))]);
				const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>(setup, '/v1/attachments/begin', {
					taskID: card, filename: `screenshot-${String(i).padStart(3, '0')}.png`, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
				});
				const put = await setup.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
				expect(put.status()).toBe(204);
				await post(setup, `/v1/attachments/${cap.attachmentID}/complete`, {});
			})
		);
	}
	const state = await setup.context().storageState();
	await setup.context().close();

	// Cold: a fresh browser with only the session cookie, straight to the card's link.
	const context = await browser.newContext({ storageState: state, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
	await context.addInitScript(() => {
		const watch = new MutationObserver(() => {
			const w = window as unknown as { __shownAt?: number };
			if (!w.__shownAt && document.querySelector('[data-testid="card-title-row"]') && document.querySelector('[data-testid="attachment-name"]')) w.__shownAt = performance.now();
		});
		watch.observe(document, { childList: true, subtree: true });
	});
	// TEMP-DIAG
	if (process.env.PERF_OUT) mkdirSync(process.env.PERF_OUT, { recursive: true });
	await context.addInitScript(() => {
		const real = window.fetch;
		window.fetch = (input, init) => {
			const url = String(input instanceof Request ? input.url : input);
			if (url.includes('/v1/tasks') || url.includes('/board') || url.includes('/project-prefs') || url.includes('/assignees') || url.includes('/labels')) console.log(`DIAG ${Math.round(performance.now())} ${url.replace(/[0-9A-F-]{36}/gi, 'ID')}\n${new Error().stack!.split('\n').slice(2, 14).map((l) => l.replace(/https?:\/\/[^/]+\/_app\/immutable\//, '').trim()).join(' | ')}`);
			return real(input, init);
		};
	});
	const page = await context.newPage();
	page.on('console', (m) => m.text().startsWith('DIAG') && (process.env.PERF_OUT ? appendFileSync(join(process.env.PERF_OUT, 'diag.txt'), m.text() + '\n') : console.log(m.text())));
	const reads: string[] = [];
	let lastRead = Date.now();
	page.on('request', (r) => {
		const url = new URL(r.url());
		if (!url.pathname.startsWith('/v1/')) return;
		reads.push(`${r.method()} ${url.pathname}${url.search}`);
		if (!url.pathname.startsWith('/v1/sync/')) lastRead = Date.now();
	});
	await page.goto(`/project/${project.id}/list?card=task:${card}`);
	await page.waitForFunction(() => (window as unknown as { __shownAt?: number }).__shownAt, undefined, { timeout: 60_000 });
	const visibleMs = Math.round(await page.evaluate(() => (window as unknown as { __shownAt: number }).__shownAt));
	// Quiet: deferred reads (after the first paint) and the live-refresh handshake are through.
	await expect.poll(() => Date.now() - lastRead, { timeout: 30_000, intervals: [250] }).toBeGreaterThan(2_500);

	const counts = new Map<string, number>();
	for (const r of reads) if (!REPEATABLE.some((p) => r.includes(p))) counts.set(r, (counts.get(r) ?? 0) + 1);
	const repeated = [...counts].filter(([, n]) => n > 1).map(([path, n]) => `${n}x ${path}`);
	const report = { visibleMs, reads: reads.length, repeated, requests: reads };
	console.log(`card-open: ${JSON.stringify(report)}`);
	if (process.env.PERF_OUT) {
		mkdirSync(process.env.PERF_OUT, { recursive: true });
		writeFileSync(join(process.env.PERF_OUT, 'card-open.json'), JSON.stringify(report, null, 2));
		await page.screenshot({ path: join(process.env.PERF_OUT, 'card-open.png') });
	}
	expect(repeated, 'every read once').toEqual([]);
	expect(visibleMs, 'card and its attachments on screen').toBeLessThan(VISIBLE_LIMIT_MS);
	await context.close();
});
