import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

// Card DCFF6097: the "Heute" counter and the "Heute" list must hold the same cards, overdue ones on top.
// Needs a fresh backend database. Run on its own: scripts/web-check.sh today-count
// SHOTS=<dir> also writes phone screenshots (390 px, light and dark).
const json = { headers: { 'Content-Type': 'application/json' } };
const DAY = 86_400_000;

async function post<T>(page: Page, path: string, data: unknown, method: 'post' | 'put' = 'post'): Promise<T> {
	const r = await page.request[method](path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test('counter and list of "Heute" contain the same cards, overdue first', async ({ browser }) => {
	test.setTimeout(120_000);
	const page = await signedInPage(browser, 'Heute Tester');
	await page.setViewportSize({ width: 390, height: 844 });

	const project = await post<{ id: string }>(page, '/v1/projects', { name: 'Haushalt' });
	const endOfToday = new Date();
	endOfToday.setHours(23, 59, 0, 0);
	const cards: [string, number | null][] = [
		['Heute fällig', endOfToday.getTime()],
		['Seit gestern überfällig', Date.now() - DAY],
		['Seit einer Woche überfällig', Date.now() - 7 * DAY],
		['Erst in drei Tagen', Date.now() + 3 * DAY],
		['Ohne Termin', null]
	];
	for (const [title, due] of cards) {
		const task = await post<{ id: string }>(page, '/v1/tasks', { projectID: project.id, title });
		if (due) await post(page, `/v1/planning/tasks/${task.id}`, { dueAt: new Date(due).toISOString().replace(/\.\d+Z$/, 'Z'), priority: 0, reminders: [] }, 'put');
	}

	await page.goto('/today');
	const items = page.getByTestId('planning-item');
	await expect(items.first()).toBeVisible();

	if (process.env.SHOTS) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.reload();
			await expect(items.first()).toBeVisible();
			await page.screenshot({ path: `${process.env.SHOTS}/liste-${scheme}.png` });
			await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Menü' }).click();
			await expect(page.getByTestId('nav-count-today')).toBeVisible();
			await page.screenshot({ path: `${process.env.SHOTS}/zaehler-${scheme}.png` });
			await page.keyboard.press('Escape');
		}
	}

	await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Menü' }).click();
	await expect(page.getByTestId('nav-count-today')).toHaveText('3');
	await page.keyboard.press('Escape');
	await expect(items.getByTestId('task-title')).toHaveText(['Seit einer Woche überfällig', 'Seit gestern überfällig', 'Heute fällig']);
});
