// Before/after pictures of the undo banner (card 4411DBA1). Not part of the test suite.
// Run: copy to web/e2e/zz-undo-bilder.spec.ts and run it like any spec with a fresh backend, e.g.
//   PHASE=vorher sh scripts/e2e-ci.sh <image> zz-undo-bilder:chromium
//   PHASE=nachher E2E_WEB_ROOT=web/build sh scripts/e2e-ci.sh <image> zz-undo-bilder:chromium
// Output: design/rueckgaengig-banner/<PHASE>/<handy|desktop>-<hell|dunkel>.png
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

const PHASE = process.env.PHASE ?? 'nachher';
const OUT = `../design/rueckgaengig-banner/${PHASE}`;
const json = { headers: { 'Content-Type': 'application/json' } };

test('Rückgängig-Banner Bilder', async ({ browser }) => {
	test.setTimeout(180_000);
	mkdirSync(OUT, { recursive: true });
	const page = await signedInPage(browser, 'Bild Person');
	await page.route('**/v1/me/project-prefs*', async (route) => {
		if (route.request().method() !== 'GET') return route.continue();
		const res = await route.fetch();
		const body = await res.json();
		const fix = (p: Record<string, unknown>) => Object.assign(p, { mode: 'management' });
		if (Array.isArray(body.items)) body.items.forEach(fix);
		else fix(body);
		await route.fulfill({ response: res, json: body });
	});
	const project = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Website' } })).json()).id as string;
	const shots = [
		{ name: 'handy-hell', width: 390, height: 844, scheme: 'light' },
		{ name: 'handy-dunkel', width: 390, height: 844, scheme: 'dark' },
		{ name: 'desktop-hell', width: 1280, height: 800, scheme: 'light' },
		{ name: 'desktop-dunkel', width: 1280, height: 800, scheme: 'dark' }
	] as const;
	for (const [i, s] of shots.entries()) {
		const title = `Startseite überarbeiten ${i + 1}`;
		const id = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project, title } })).json()).id;
		await page.request.post(`/v1/tasks/${id}/review`, { ...json, data: { summary: 'Fertig zum Ansehen.', agentName: 'Claude Code' } });
		await page.setViewportSize({ width: s.width, height: s.height });
		await page.emulateMedia({ colorScheme: s.scheme, reducedMotion: 'reduce' });
		await page.goto(`/project/${project}/overview`);
		await page.getByTestId('cc-section-reviews').click();
		const card = page.getByTestId('cc-reviews').getByTestId('review').filter({ hasText: title });
		await card.getByTestId('review-changes').click();
		await card.getByTestId('review-note').fill('Bitte den Kopfbereich noch einmal anpassen');
		await card.getByTestId('review-changes').click();
		await expect(page.getByTestId('review-undo-toast')).toBeVisible();
		await page.waitForTimeout(700);
		await page.screenshot({ path: `${OUT}/${s.name}.png` });
		await page.getByTestId('review-undo-toast').getByTestId('review-undo').click();
		await expect(page.getByTestId('review-undo-toast')).toHaveCount(0);
	}
});
