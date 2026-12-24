import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';
import { openDisplay } from './support/project';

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
		await expect.poll(() => page.getByTestId('card-skeleton').first().evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.5);
		await page.screenshot({ path: join(OUT, `${LABEL}-ladezustand-${scheme}.png`) });
		await expect(page.getByText('Skelette bauen')).toBeVisible();
		// Wait for a delayed request still inside the handler, else its `route.continue()` finds the route gone ("Route is already handled").
		await page.unrouteAll({ behavior: 'wait' });
		await waitForStableVisuals(page);
		await page.getByTestId('task-menu').first().click(); // row menu opens (rows no longer expand, UX step 2)
		await expect(page.getByTestId('task-menu').first()).toHaveAttribute('aria-expanded', 'true');
		await waitForStableVisuals(page);
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('task-menu').first()).toHaveAttribute('aria-expanded', 'false');
		await waitForStableVisuals(page);
		await openDisplay(page); // dialog opens
		await expect(page.getByRole('dialog', { name: 'Anzeige' })).toBeVisible();
		await waitForStableVisuals(page);
		await page.keyboard.press('Escape');
		await page.getByTestId('view-switch').getByRole('button', { name: 'Board', exact: true }).click();
		await expect(page.getByTestId('board')).toBeVisible();
		await waitForStableVisuals(page);
		const card = page.getByTestId('board-card').filter({ hasText: 'Skelette bauen' });
		await card.hover();
		await card.getByRole('button', { name: 'Aktionen für „Skelette bauen“' }).click();
		await page.getByRole('button', { name: 'In Arbeit', exact: true }).last().click(); // card changes column
		await expect(page.getByTestId('board-lane').filter({ hasText: 'In Arbeit' }).getByText('Skelette bauen')).toBeVisible();
		await waitForStableVisuals(page);
		await page.screenshot({ path: join(OUT, `${LABEL}-board-${scheme}.png`) });
		await ctx.close();
	}
});
