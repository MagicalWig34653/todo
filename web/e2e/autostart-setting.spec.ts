import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Needs a fresh backend database: scripts/web-check.sh autostart-setting
// Card 4418B02D: the account switch "Automatische Starts erlauben" under Settings › Agenten & Runner, and the way there from a card.
const SHOTS = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/autostart-schalter');
test.describe.configure({ mode: 'serial' });
let page: Page;

const toggle = () => page.getByRole('switch', { name: 'Automatische Starts erlauben' });
const state = () => page.getByTestId('account-autostart-state');
const allowed = async () => ((await (await page.request.get('/v1/settings/auto-start')).json()) as { allowed: boolean }).allowed;

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Auto Start');
});
test.afterAll(async () => { await page?.context().close(); });

test('switch on, reload, switch off: the server setting follows', async () => {
	await page.goto('/settings/agenten');
	await expect(toggle()).toBeEnabled();
	await expect(toggle()).not.toBeChecked();
	await toggle().check();
	await expect(state()).toHaveText('Automatische Starts sind erlaubt.');
	expect(await allowed()).toBe(true);
	await page.reload();
	await expect(toggle()).toBeChecked();
	await toggle().uncheck();
	await expect(state()).toHaveText('Automatische Starts sind ausgeschaltet.');
	expect(await allowed()).toBe(false);
	await page.reload();
	await expect(toggle()).toBeEnabled();
	await expect(toggle()).not.toBeChecked();
});

test('a failed save says so and keeps the server value; a failed load can be retried', async () => {
	const url = '**/v1/settings/auto-start';
	await page.goto('/settings/agenten');
	await expect(toggle()).toBeEnabled();
	await page.route(url, (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 500 }) : r.fallback()));
	await toggle().click();
	await expect(page.getByTestId('account-autostart-error')).toHaveText('Die Einstellung konnte nicht gespeichert werden.');
	await expect(toggle()).not.toBeChecked();
	await page.unroute(url);
	await page.route(url, (r) => r.fulfill({ status: 500 }));
	await page.reload();
	await expect(page.getByTestId('account-autostart-error')).toContainText('Die Einstellung konnte nicht geladen werden.');
	await expect(toggle()).toBeDisabled();
	await page.unroute(url);
	await page.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(toggle()).toBeEnabled();
	await expect(page.getByTestId('account-autostart-error')).toHaveCount(0);
});

test('the note on a card leads to the switch; pictures 390 and 1280, light and dark', async () => {
	const json = { headers: { 'Content-Type': 'application/json' } };
	const project = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Formular-Backend' } })).json()) as { id: string };
	const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Formular prüft Eingaben' } })).json()) as { id: string };
	for (const [width, label] of [[390, '390'], [1280, '1280']] as const) {
		await page.setViewportSize({ width, height: 900 });
		for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/project/${project.id}/list?card=task:${task.id}`);
			const dialog = page.getByTestId('card-dialog');
			if (width === 390) await dialog.getByTestId('side-more').click();
			const note = dialog.getByTestId('autostart-account-off');
			await expect(note).toContainText('Einstellungen › Agenten-Zugriff › Agenten & Runner');
			await note.scrollIntoViewIfNeeded();
			await dialog.screenshot({ path: `${SHOTS}/karte-hinweis-${label}-${name}.png` });
			await note.getByRole('link', { name: 'Zum Schalter' }).click();
			await expect(page).toHaveURL(/\/settings\/agent-access#agents$/);
			await expect(toggle()).toBeInViewport();
			await expect(toggle()).toBeEnabled();
			expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
			await page.screenshot({ path: `${SHOTS}/agenten-runner-${label}-${name}.png` });
			await toggle().check();
			await expect(state()).toHaveText('Automatische Starts sind erlaubt.');
			await page.screenshot({ path: `${SHOTS}/agenten-runner-an-${label}-${name}.png` });
			await toggle().uncheck();
			await expect(state()).toHaveText('Automatische Starts sind ausgeschaltet.');
		}
	}
});
