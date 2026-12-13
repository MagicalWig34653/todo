// Before/after pictures of UX step 2 "Ein Kartenfenster" (card 5D791330). Not part of the test suite.
// Run: copy to web/e2e/zz-schritt2-bilder.spec.ts, start a throwaway backend (fresh SQLite, BOOTSTRAP_TOKEN=dev-bootstrap-only,
// RP_ORIGIN=http://localhost:$PORT, WEB_ROOT=<built PWA>), then (from web/)
//   PHASE=vorher|nachher E2E_BASE_URL=http://localhost:$PORT npx playwright test zz-schritt2-bilder --project=chromium
import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { observeViewRequests, waitForView } from '../../design/ux-konzept/readiness';
import { signedInPage } from './support/session';
import { seedNow } from './support/nowSeed';

const PHASE = process.env.PHASE ?? 'nachher';
const OUT = `../design/ux-konzept/schritt-2/${PHASE}`;
const SIZES = { desktop: { width: 1280, height: 800 }, handy: { width: 390, height: 844 } } as const;

test('Schritt 2 Bilder', async ({ browser, playwright }) => {
	test.setTimeout(600_000);
	mkdirSync(OUT, { recursive: true });
	const page = await signedInPage(browser, 'Demo Person');
	observeViewRequests(page);
	const ids = await seedNow(page, await playwright.request.newContext());
	const p = ids.projects.todolino;
	const passkey = ids.tasks.passkey;
	// A description and labels so the rows and the card show real content.
	const task = (await (await page.request.get(`/v1/tasks/${passkey}/context`)).json()).task;
	await page.request.patch(`/v1/tasks/${passkey}`, { headers: { 'Content-Type': 'application/json' }, data: { version: task.version, description: 'Herkunft prüfen, Wiederholungsschutz und klare Meldungen bei abgelaufenen Anfragen.' } });
	const shot = (name: string, device: string, scheme: string) => page.screenshot({ path: `${OUT}/${name}-${device}-${scheme}.jpg`, animations: 'disabled', type: 'jpeg', quality: 70 });
	const row = (pg: Page) => pg.getByTestId('task-item').filter({ hasText: 'Passkey-Anmeldung absichern' }).first();
	for (const [device, viewport] of Object.entries(SIZES)) {
		await page.setViewportSize(viewport);
		for (const scheme of ['light', 'dark'] as const) {
			const s = scheme === 'light' ? 'hell' : 'dunkel';
			await page.emulateMedia({ colorScheme: scheme });
			// 1 project list: the rows.
			await page.goto(`/project/${p}/list`);
			await row(page).waitFor();
			await waitForView(page);
			await row(page).scrollIntoViewIfNeeded();
			await shot('projekt-liste', device, s);
			// 2 row menu (new) / old row with "Details" opened (old task window).
			if (PHASE === 'nachher') {
				await row(page).hover();
				await row(page).getByTestId('task-menu').click();
			} else {
				await row(page).getByRole('button', { name: /^Details/ }).click();
			}
			await waitForView(page);
			await shot(PHASE === 'nachher' ? 'zeilenmenue' : 'aufgabe-details', device, s);
			await page.keyboard.press('Escape');
			// 3 card window, Übersicht.
			await page.goto(`/project/${p}/list?card=task:${passkey}`);
			await page.getByTestId('card-dialog').waitFor();
			await waitForView(page);
			await shot('karte-uebersicht', device, s);
			// 4 card window, Verlauf (old: Bericht).
			await page.goto(`/project/${p}/list?card=task:${passkey}&tab=${PHASE === 'nachher' ? 'history' : 'report'}`);
			await page.getByTestId('card-dialog').waitFor();
			await waitForView(page);
			await shot('karte-verlauf', device, s);
			// 5 planning list "Heute".
			await page.goto('/upcoming');
			await waitForView(page);
			await shot('anstehend', device, s);
		}
	}
});
