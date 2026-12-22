// Before/after filmstrips of the opened card (card 82DC34E0, acceptance 5.12. findings 1 and 2). Not part of the test suite.
// Run: copy to web/e2e/zz-flackern-karte.spec.ts and run it with a fresh backend, e.g.
//   PHASE=vorher E2E_WEB_ROOT=<build before> sh scripts/e2e-ci.sh <image> zz-flackern-karte:chromium
//   PHASE=nachher E2E_WEB_ROOT=web/build sh scripts/e2e-ci.sh <image> zz-flackern-karte:chromium
// Phone (390), every request answered 300 ms late, somebody else changes the project right after the tap (live refresh while
// the action runs). Answer a question and accept a review inside the opened card window; a frame before the tap and at fixed
// times after it. The spot of the question/review is outlined in every frame, the caption says what is there.
// Output: design/flackern/<PHASE>-karte-<frage|review>-<hell|dunkel>.png
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

const PHASE = process.env.PHASE ?? 'nachher';
const OUT = '../design/flackern';
const json = { headers: { 'Content-Type': 'application/json' } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRAMES_MS = [200, 500, 800, 1100, 1500, 2000, 3000, 5000];
const W = 300;
const SCALE = W / 390;

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}

async function realNetwork(page: Page) {
	await page.route('**/v1/**', async (route) => {
		if (/\/v1\/(sync\/(wait|head)|events)/.test(route.request().url())) return route.continue();
		const res = await route.fetch().catch(() => null);
		if (!res) return route.abort().catch(() => undefined);
		await sleep(300);
		await route.fulfill({ response: res }).catch(() => undefined);
	});
}

/** What the spot shows: the open entry, the confirmation (with "Rückgängig"?), the result block, or nothing ("weg"). */
type Spot = { kind: 'offen' | 'bestätigt' | 'ergebnis' | 'weg'; undo: boolean; text: string };
const spot = (p: Page, kind: 'frage' | 'review') =>
	p.evaluate((kind) => {
		const vis = (e: Element | null): e is HTMLElement =>
			!!e && !e.closest('[data-gone]') && (e as HTMLElement).getBoundingClientRect().height > 4 && (e as HTMLElement).checkVisibility();
		const status = [...document.querySelectorAll('[data-testid=card-decide] [data-testid=settle-status]')].find(vis);
		if (status) return { kind: 'bestätigt', undo: !!status.querySelector('[data-testid=review-undo]'), text: status.textContent?.trim() ?? '' };
		const open = [...document.querySelectorAll(`[data-testid=card-decide] [data-testid=${kind === 'frage' ? 'question' : 'review'}]`)].find(vis);
		if (open) return { kind: 'offen', undo: false, text: '' };
		const result = document.querySelector(kind === 'frage' ? '[data-testid=card-answer]' : '[data-testid=card-review-result]');
		if (vis(result)) return { kind: 'ergebnis', undo: vis(result.querySelector('[data-testid=review-undo]')), text: '' };
		return { kind: 'weg', undo: false, text: '' };
	}, kind) as Promise<Spot>;

test('Flackern geöffnete Karte', async ({ browser }) => {
	test.setTimeout(600_000);
	mkdirSync(OUT, { recursive: true });
	const page = await signedInPage(browser, 'Anna Karte');
	const me = (await call<{ id: string }>(page, 'get', '/v1/me')).id;
	const token = (await call<{ token: string }>(page, 'post', '/v1/invitations')).token;
	const ben = await signedInPage(browser, 'Ben Karte', token);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	const projectID = (await call<{ id: string }>(page, 'post', '/v1/projects', { name: 'Website' })).id;
	await call(page, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	await page.setViewportSize({ width: 390, height: 844 });
	const task = async (title: string) => (await call<{ id: string }>(page, 'post', '/v1/tasks', { projectID, title })).id;

	for (const kind of ['frage', 'review'] as const) {
		for (const scheme of ['light', 'dark'] as const) {
			const light = scheme === 'light';
			const title = kind === 'frage' ? (light ? 'Farbe klären' : 'Ton klären') : light ? 'Startseite prüfen' : 'Impressum prüfen';
			const answer = light ? 'Blau' : 'Rot';
			if (kind === 'frage') {
				const prompt = light ? 'Blau oder Grün?' : 'Rot oder Gelb?';
				const q = await call<{ id: string }>(page, 'post', `/v1/tasks/${await task(title)}/questions`, { prompt, options: prompt.replace('?', '').split(' oder ') });
				await call(page, 'put', `/v1/questions/${q.id}/assignee`, { assigneeID: me });
			} else {
				await call(page, 'post', `/v1/tasks/${await task(title)}/review`, { summary: `${title}: fertig zum Ansehen.`, reviewerID: me });
			}
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.unrouteAll({ behavior: 'ignoreErrors' });
			await page.goto('/for-you');
			await page.getByTestId('for-you-mine').click();
			const card = page.getByTestId('for-me').getByTestId('for-me-card').filter({ hasText: title });
			await expect(card).toBeVisible();
			await card.getByTestId('card-open').click();
			const decide = page.getByTestId('card-dialog').getByTestId('card-decide');
			await expect(decide).toBeVisible();
			// As the card opens (no extra scrolling): on a phone the question is on the first screen.
			await expect(decide).toBeInViewport();
			await sleep(400);
			const box = (await decide.boundingBox())!;
			await realNetwork(page);
			const frames: { png: string; s: Spot }[] = [{ png: (await page.screenshot({ type: 'png' })).toString('base64'), s: await spot(page, kind) }];
			const t0 = Date.now();
			if (kind === 'frage') await decide.getByRole('button', { name: answer, exact: true }).click();
			else await decide.getByTestId('review-accept').click();
			void call(ben, 'post', '/v1/tasks', { projectID, title: `Woanders ${kind} ${scheme}` });
			for (const at of FRAMES_MS) {
				await sleep(Math.max(0, at - (Date.now() - t0)));
				frames.push({ png: (await page.screenshot({ type: 'png' })).toString('base64'), s: await spot(page, kind) });
			}
			await page.keyboard.press('Escape');
			await page.unrouteAll({ behavior: 'ignoreErrors' });

			const label = PHASE === 'vorher' ? 'Vorher (Stand cc5078c6)' : 'Nachher (mit Fix)';
			const what = kind === 'frage' ? `Frage „${title}“ in der geöffneten Karte mit „${answer}“ beantworten` : `Review „${title}“ in der geöffneten Karte freigeben`;
			const check =
				PHASE === 'vorher'
					? 'An der rot gestrichelten Stelle ist der Block nach dem Tippen kurz weg (rot „weg“, nur leere Chatfelder) und kommt dann als neuer Block wieder.'
					: kind === 'frage'
						? 'Die rot gestrichelte Stelle ist in jedem Bild gefüllt: erst die Bestätigung „Beantwortet“, dann an derselben Stelle die Frage mit der Antwort. Nie „weg“.'
						: 'Die rot gestrichelte Stelle ist in jedem Bild gefüllt: erst „Freigegeben“ mit „Rückgängig“, dann „Review angenommen“ mit „Rückgängig“. Nie „weg“.';
			const words: Record<Spot['kind'], string> = {
				offen: 'da: offen',
				bestätigt: 'da: bestätigt',
				ergebnis: kind === 'frage' ? 'da: beantwortet' : 'da: angenommen',
				weg: 'weg'
			};
			const caption = (i: number) => {
				const { s } = frames[i];
				const at = i === 0 ? 'vor dem Tippen' : `${(FRAMES_MS[i - 1] / 1000).toFixed(1)} s`;
				const undo = kind === 'review' && i > 0 ? `<br><span style="color:#52525b">${s.undo ? 'mit „Rückgängig“' : 'ohne „Rückgängig“'}</span>` : '';
				return `${at} · <b style="color:${s.kind === 'weg' ? '#b91c1c' : '#15803d'}">${words[s.kind]}</b>${undo}`;
			};
			const mark = `left:${box.x * SCALE}px;top:${box.y * SCALE}px;width:${box.width * SCALE}px;height:${Math.min(box.height, 844 - box.y) * SCALE}px`;
			const sheet = await browser.newPage({ viewport: { width: (FRAMES_MS.length + 1) * (W + 10) + 40, height: 900 } });
			await sheet.setContent(`<body style="margin:0;padding:16px;font:16px system-ui;background:#f4f4f5;color:#18181b">
				<div style="font-weight:600;margin-bottom:4px">${label}: ${what} (Handy, ${light ? 'hell' : 'dunkel'}). Jede Anfrage 300 ms, jemand anderes ändert gleichzeitig etwas.</div>
				<div style="margin-bottom:10px">Hier prüfen: ${check}</div>
				<div style="display:flex;gap:10px">${frames
					.map(
						(f, i) =>
							`<figure style="margin:0;width:${W}px"><div style="position:relative"><img src="data:image/png;base64,${f.png}" style="display:block;width:${W}px;border:1px solid #ccc"><div style="position:absolute;${mark};border:3px dashed #dc2626;box-sizing:border-box"></div></div><figcaption style="text-align:center;margin-top:4px">${caption(i)}</figcaption></figure>`
					)
					.join('')}</div></body>`);
			await sheet.screenshot({ path: `${OUT}/${PHASE}-karte-${kind}-${light ? 'hell' : 'dunkel'}.png`, fullPage: true });
			await sheet.close();
		}
	}
	await ben.context().close();
});
