// Video of card 82DC34E0 from the person's view (phone, 390 px). Not part of the test suite.
// Run: copy to web/e2e/zz-flackern-video.spec.ts and run it with a fresh backend, e.g.
//   PHASE=vorher sh scripts/e2e-ci.sh ghcr.io/magicalwig34653/todo-backend:sha-24678a8 zz-flackern-video:chromium
//   PHASE=nachher E2E_WEB_ROOT=web/build sh scripts/e2e-ci.sh <same image> zz-flackern-video:chromium
// Realistic network (every request 300 ms late, live channel for real), and right after each tap somebody else changes
// something in the project, so the live refresh lands while the action runs. A banner names the step, a clock counts from
// the tap. Output: design/flackern/video-<PHASE>.webm
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, renameSync } from 'node:fs';
import { signedInPage } from './support/session';

const PHASE = process.env.PHASE ?? 'nachher';
const BUILD = process.env.BUILD_LABEL ?? '';
const OUT = '../design/flackern';
const json = { headers: { 'Content-Type': 'application/json' } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call<T>(page: Page, method: 'post' | 'put' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

test('Flackern Video', async ({ browser }) => {
	test.setTimeout(300_000);
	mkdirSync(OUT, { recursive: true });
	const setup = await signedInPage(browser, 'Anna Video');
	const me = (await call<{ id: string }>(setup, 'get', '/v1/me')).id;
	const token = (await call<{ token: string }>(setup, 'post', '/v1/invitations')).token;
	const ben = await signedInPage(browser, 'Ben Video', token);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	const projectID = (await call<{ id: string }>(setup, 'post', '/v1/projects', { name: 'Website' })).id;
	await call(setup, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	const task = async (title: string) => (await call<{ id: string }>(setup, 'post', '/v1/tasks', { projectID, title })).id;
	for (const prompt of ['Blau oder Grün?', 'Früh oder Spät?', 'Rot oder Gelb?', 'Klein oder Groß?']) {
		const q = await call<{ id: string }>(setup, 'post', `/v1/tasks/${await task(prompt.replace('?', ' klären'))}/questions`, { prompt, options: prompt.replace('?', '').split(' oder ') });
		await call(setup, 'put', `/v1/questions/${q.id}/assignee`, { assigneeID: me });
	}
	for (const title of ['Startseite prüfen', 'Impressum prüfen']) await call(setup, 'post', `/v1/tasks/${await task(title)}/review`, { summary: `${title.replace(' prüfen', '')} ist fertig.`, reviewerID: me });

	const ctx = await browser.newContext({
		storageState: await setup.context().storageState(),
		viewport: { width: 390, height: 844 },
		recordVideo: { dir: `${OUT}/tmp-video`, size: { width: 390, height: 844 } }
	});
	await setup.context().close();
	const page = await ctx.newPage();
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.addInitScript(() => {
		const style = 'position:fixed;left:0;right:0;z-index:2147483647;pointer-events:none;font:600 13px system-ui;padding:6px 10px;';
		const put = () => {
			if (document.getElementById('__banner')) return;
			const b = document.createElement('div');
			b.id = '__banner';
			b.style.cssText = style + 'top:0;background:#111827e6;color:#fff;';
			const c = document.createElement('div');
			c.id = '__clock';
			c.style.cssText = style + 'bottom:64px;left:auto;right:8px;background:#b91c1ce6;color:#fff;border-radius:6px;display:none;';
			document.body.append(b, c);
		};
		document.addEventListener('DOMContentLoaded', put);
		const w = window as unknown as { __step: (t: string) => void; __tap: () => void };
		let tap = 0;
		w.__step = (t: string) => {
			put();
			document.getElementById('__banner')!.textContent = t;
			tap = 0;
			document.getElementById('__clock')!.style.display = 'none';
		};
		w.__tap = () => {
			tap = performance.now();
			document.getElementById('__clock')!.style.display = 'block';
		};
		const tick = () => {
			const c = document.getElementById('__clock');
			if (c && tap) c.textContent = `seit Tippen ${((performance.now() - tap) / 1000).toFixed(1)} s`;
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	await page.route('**/v1/**', async (route) => {
		if (/\/v1\/sync\/(wait|head)/.test(route.request().url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(300);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
	const label = `${PHASE === 'vorher' ? 'Vorher' : 'Nachher'}${BUILD ? ` (${BUILD})` : ''}`;
	const step = (t: string) => page.evaluate((t) => (window as unknown as { __step: (t: string) => void }).__step(t), `${label}: ${t}`);
	const tap = () => page.evaluate(() => (window as unknown as { __tap: () => void }).__tap());
	const elsewhere = () => call(ben, 'post', '/v1/tasks', { projectID, title: `Woanders ${Date.now()}` });
	const card = (text: string) => page.getByTestId('for-me').getByTestId('for-me-card').filter({ hasText: text });
	const dialog = page.getByTestId('card-dialog');

	await page.goto('/for-you');
	await page.getByTestId('for-you-mine').click();
	await expect(card('Blau oder Grün?')).toBeVisible();
	await step('Karte groß öffnen, Frage beantworten');
	await sleep(1200);
	await card('Blau oder Grün?').getByTestId('card-open').click();
	await expect(dialog.getByTestId('card-decide')).toBeVisible();
	await sleep(1200);
	await tap();
	await dialog.getByTestId('card-decide').getByRole('button', { name: 'Blau', exact: true }).click();
	await elsewhere();
	await sleep(5000);
	await page.keyboard.press('Escape');
	await sleep(1500);

	await step('Karte groß öffnen, Frage weitergeben');
	await card('Früh oder Spät?').getByTestId('card-open').click();
	const decide = dialog.getByTestId('card-decide');
	await expect(decide.getByTestId('handover-line')).toBeVisible();
	await decide.getByRole('button', { name: 'Weitergeben', exact: true }).click();
	await sleep(1000);
	await tap();
	await decide.getByRole('combobox', { name: 'Weitergeben an' }).selectOption({ label: 'Ben Video' });
	await elsewhere();
	await sleep(5000);
	await page.keyboard.press('Escape');
	await sleep(1500);

	await step('Karte groß öffnen, Review freigeben');
	await card('Startseite prüfen').getByTestId('card-open').click();
	await expect(dialog.getByTestId('review-accept')).toBeVisible();
	await sleep(1200);
	await tap();
	await dialog.getByTestId('review-accept').click();
	await elsewhere();
	await sleep(5000);
	await page.keyboard.press('Escape');
	await sleep(1500);

	await step('Liste: Frage beantworten');
	await sleep(1200);
	await tap();
	await card('Rot oder Gelb?').getByRole('button', { name: 'Rot', exact: true }).click();
	await elsewhere();
	await sleep(5000);

	await step('Liste: Review freigeben');
	await card('Impressum prüfen').scrollIntoViewIfNeeded();
	await sleep(1200);
	await tap();
	await card('Impressum prüfen').getByTestId('review-accept').click();
	await elsewhere();
	await sleep(5000);

	await step('Liste: Frage weitergeben');
	const last = card('Klein oder Groß?');
	await last.scrollIntoViewIfNeeded();
	await last.getByRole('button', { name: 'Weitergeben', exact: true }).click();
	await sleep(1000);
	await tap();
	await last.getByRole('combobox', { name: 'Weitergeben an' }).selectOption({ label: 'Ben Video' });
	await elsewhere();
	await sleep(5000);

	const video = page.video()!;
	await ctx.close();
	await ben.context().close();
	renameSync(await video.path(), `${OUT}/video-${PHASE}.webm`);
});
