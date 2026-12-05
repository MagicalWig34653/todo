// Before/after filmstrip of card 82DC34E0 (entries flicker after actions). Not part of the test suite.
// Run: copy to web/e2e/zz-flackern-bilder.spec.ts and run it with a fresh backend, e.g.
//   PHASE=vorher sh scripts/e2e-ci.sh <image> zz-flackern-bilder:chromium
//   PHASE=nachher E2E_WEB_ROOT=web/build sh scripts/e2e-ci.sh <image> zz-flackern-bilder:chromium
// Phone (390): project overview, slow server, a refresh already loading; accept a review and take a frame at fixed times.
// Output: design/flackern/<PHASE>-<hell|dunkel>.png (six frames side by side with the time after the tap).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

const PHASE = process.env.PHASE ?? 'nachher';
const OUT = '../design/flackern';
const json = { headers: { 'Content-Type': 'application/json' } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRAMES_MS = [500, 1500, 2500, 3500, 4500, 5500, 7000, 9000];

async function call<T>(page: Page, method: 'post' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}

test('Flackern Filmstreifen', async ({ browser }) => {
	test.setTimeout(240_000);
	mkdirSync(OUT, { recursive: true });
	const page = await signedInPage(browser, 'Anna Bild');
	const me = (await call<{ id: string }>(page, 'get', '/v1/me')).id;
	const projectID = (await call<{ id: string }>(page, 'post', '/v1/projects', { name: 'Website' })).id;
	const prefs = await call<{ revision: number }>(page, 'get', `/v1/me/project-prefs/${projectID}`);
	await call(page, 'patch', `/v1/me/project-prefs/${projectID}`, { revision: prefs.revision, mode: 'management' });
	await page.setViewportSize({ width: 390, height: 844 });
	for (const scheme of ['light', 'dark'] as const) {
		const title = scheme === 'light' ? 'Impressum prüfen' : 'Kontaktseite prüfen';
		const task = (await call<{ id: string }>(page, 'post', '/v1/tasks', { projectID, title })).id;
		await call(page, 'post', `/v1/tasks/${task}/review`, { summary: 'Fertig zum Ansehen.', reviewerID: me });
		const stays = (await call<{ id: string }>(page, 'post', '/v1/tasks', { projectID, title: `Datenschutz prüfen ${scheme === 'light' ? 'A' : 'B'}` })).id;
		await call(page, 'post', `/v1/tasks/${stays}/review`, { summary: 'Bleibt offen.', reviewerID: me });
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		await page.goto(`/project/${projectID}/overview`);
		await page.getByTestId('cc-section-reviews').click();
		const row = page.getByTestId('cc-reviews').getByTestId('review').filter({ hasText: title });
		await expect(row).toBeVisible();
		await page.route('**/v1/**', async (route) => {
			const req = route.request();
			if (/\/v1\/sync\/(wait|head)/.test(req.url())) return route.continue();
			const res = await route.fetch().catch(() => null);
			if (!res) return route.abort().catch(() => undefined);
			await sleep(req.method() === 'GET' ? 2500 : 900);
			await route.fulfill({ response: res }).catch(() => undefined);
		});
		const started = page.waitForRequest((r) => r.method() === 'GET' && /\/v1\/reviews/.test(r.url()), { timeout: 15_000 });
		await call(page, 'post', '/v1/tasks', { projectID, title: `Woanders ${scheme}` });
		await started;
		await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const t0 = Date.now();
		await row.getByTestId('review-accept').click();
		const frames: string[] = [];
		const shown: boolean[] = [];
		for (const at of FRAMES_MS) {
			await sleep(Math.max(0, at - (Date.now() - t0)));
			frames.push((await page.screenshot({ type: 'png' })).toString('base64'));
			shown.push(await page.evaluate((title) => [...document.querySelectorAll<HTMLElement>('[data-testid=review]')].some((e) => e.textContent?.includes(title) && !e.closest('[data-gone]') && e.getBoundingClientRect().height > 4 && e.checkVisibility()), title));
		}
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		const sheet = await browser.newPage({ viewport: { width: FRAMES_MS.length * 200 + 40, height: 560 } });
		const label = PHASE === 'vorher' ? 'Vorher (main)' : 'Nachher (Fix)';
		await sheet.setContent(`<body style="margin:0;padding:16px;font:15px system-ui;background:#f4f4f5">
			<div style="font-weight:600;margin-bottom:8px">${label}: Review „${title}“ freigeben (Handy, ${scheme === 'light' ? 'hell' : 'dunkel'}). Server langsam, ein Nachladen läuft schon. Hier prüfen: Der Eintrag geht einmal weg und kommt nicht wieder.</div>
			<div style="display:flex;gap:8px">${frames.map((f, i) => `<figure style="margin:0;width:192px"><img src="data:image/png;base64,${f}" style="width:192px;border:1px solid #ccc"><figcaption style="text-align:center">${(FRAMES_MS[i] / 1000).toFixed(1)} s · <b style="color:${shown[i] ? '#b91c1c' : '#15803d'}">${shown[i] ? (i > 0 && !shown[i - 1] ? 'wieder da' : 'sichtbar') : 'weg'}</b></figcaption></figure>`).join('')}</div></body>`);
		await sheet.screenshot({ path: `${OUT}/${PHASE}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`, fullPage: true });
		await sheet.close();
	}
});
