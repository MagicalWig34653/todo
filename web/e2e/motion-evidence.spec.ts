import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { signedInPage } from './support/session';

// Evidence only (not part of the web-check run): films the same sequence light and dark for before/after pictures.
//   EVIDENCE_OUT=<dir> EVIDENCE_LABEL=vorher|nachher scripts/web-check.sh motion-evidence
const OUT = process.env.EVIDENCE_OUT ?? '/tmp/evidence';
const LABEL = process.env.EVIDENCE_LABEL ?? 'nachher';
const json = { headers: { 'Content-Type': 'application/json' } };

test('film the loading and motion sequence', async ({ browser }) => {
	test.setTimeout(180_000);
	mkdirSync(OUT, { recursive: true });
	const setup = await signedInPage(browser, 'Film Tester');
	const project = await (await setup.request.post('/v1/projects', { ...json, data: { name: 'Filmprojekt' } })).json();
	for (const title of ['Konzept abstimmen', 'Prüfbefehl aufsetzen', 'Skelette bauen', 'Animationen testen', 'Messwerte notieren'])
		await setup.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title, description: 'Kurze Beschreibung der Karte.' } });
	const state = await setup.context().storageState();
	await setup.context().close();

	for (const scheme of ['light', 'dark'] as const) {
		const ctx = await browser.newContext({
			storageState: state, colorScheme: scheme, viewport: { width: 960, height: 600 }, serviceWorkers: 'block',
			recordVideo: { dir: join(OUT, `video-${scheme}`), size: { width: 960, height: 600 } }
		});
		const page = await ctx.newPage();
		await page.route('**/v1/tasks?**', async (route) => {
			await new Promise((r) => setTimeout(r, 1400));
			await route.continue();
		});
		await page.goto(`/project/${project.id}/list`);
		await page.waitForTimeout(700); // placeholders are in sight
		await page.screenshot({ path: join(OUT, `${LABEL}-ladezustand-${scheme}.png`) });
		await expect(page.getByText('Skelette bauen')).toBeVisible();
		// Wait for a delayed request still inside the handler, else its `route.continue()` finds the route gone ("Route is already handled").
		await page.unrouteAll({ behavior: 'wait' });
		await page.waitForTimeout(500);
		await page.getByRole('button', { name: 'Details', exact: true }).first().click(); // expand
		await page.waitForTimeout(700);
		await page.getByRole('button', { name: 'Details', exact: true }).first().click(); // collapse
		await page.waitForTimeout(500);
		await page.getByTestId('display-menu').click(); // dialog opens
		await page.waitForTimeout(500);
		await page.getByRole('dialog', { name: 'Anzeige' }).getByRole('button', { name: 'Board', exact: true }).click();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('board')).toBeVisible();
		await page.waitForTimeout(700);
		const card = page.getByTestId('board-card').filter({ hasText: 'Skelette bauen' });
		await card.hover();
		await card.getByRole('button', { name: 'Aufgabenmenü: Skelette bauen' }).click();
		await page.getByRole('button', { name: 'In Arbeit', exact: true }).last().click(); // card changes column
		await page.waitForTimeout(1200);
		await page.screenshot({ path: join(OUT, `${LABEL}-board-${scheme}.png`) });
		await ctx.close();
	}
});
