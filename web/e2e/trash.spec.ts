import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

// Trash for cards (ADR 0054, card 837D3736): delete by mistake, get it back. Needs a fresh backend database:
//   scripts/web-check.sh trash
// Pictures only with TRASH_SHOTS=<dir>. Everything runs against the real API, except the one forced load error.
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const SHOTS = process.env.TRASH_SHOTS;
const SIZES = { desktop: { width: 1280, height: 800 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
const json = { headers: { 'Content-Type': 'application/json' } };

let page: Page;
let projectID = '';

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `POST ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

/** One picture per size and colour scheme, without sideways scrolling. */
async function shoot(name: string) {
	for (const [device, size] of Object.entries(SIZES)) {
		await page.setViewportSize(size);
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} ${device}`).toBeLessThanOrEqual(0);
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			// Colours fade on the switch: a picture taken at once shows unreadable half-states.
			if (SHOTS) await page.waitForTimeout(600);
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${device}-${scheme}.png`, animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(SIZES.desktop);
}

const row = (title: string) => page.getByTestId('task-item').filter({ hasText: title });
const entry = (title: string) => page.getByTestId('trash-entry').filter({ hasText: title });

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Anna Admin');
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Gartenhaus' })).id;
	for (const title of ['Dach abdichten', 'Regenrinne reinigen und das Fallrohr hinter dem Holzstapel befestigen', 'Farbe aussuchen']) {
		await post('/v1/tasks', { projectID, title });
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

test('an empty trash says so', async () => {
	await page.setViewportSize(SIZES.desktop);
	await page.goto('/tasks');
	await page.getByTestId('tasks-trash').click();
	await expect(page).toHaveURL(/\/trash$/);
	await expect(page.getByTestId('trash-view')).toContainText('Der Papierkorb ist leer');
	await shoot('1-empty');
});

test('a card deleted by mistake lands in the trash', async () => {
	await page.goto(`/project/${projectID}/list`);
	for (const title of ['Dach abdichten', 'Regenrinne reinigen']) {
		await row(title).getByTestId('task-menu').click();
		await page.getByTestId('task-menu-delete').click();
		await expect(row(title).getByTestId('task-delete-confirm')).toContainText('30 Tage lang im Papierkorb');
		if (title === 'Dach abdichten') await shoot('2-delete-question');
		await row(title).getByTestId('task-delete-yes').click();
		await expect(row(title)).toHaveCount(0);
	}
	await page.goto('/tasks');
	await page.getByTestId('tasks-trash').click();
	await expect(entry('Dach abdichten')).toContainText('Gartenhaus');
	await expect(entry('Dach abdichten')).toContainText('30 Tage');
	await expect(page.getByTestId('trash-entry')).toHaveCount(2);
	await shoot('3-trash');
});

test('restoring brings the card back', async () => {
	await entry('Dach abdichten').getByTestId('trash-restore').click();
	await expect(page.getByTestId('trash-restored')).toContainText('Dach abdichten');
	await expect(entry('Dach abdichten')).toHaveCount(0);
	await shoot('4-restored');
	await page.goto(`/project/${projectID}/list`);
	await expect(row('Dach abdichten')).toBeVisible();
	await shoot('5-back-in-project');
});

test('a load error offers another try', async () => {
	await page.route('**/v1/trash', (route) => route.abort());
	await page.goto('/trash');
	await expect(page.getByTestId('trash-error')).toBeVisible();
	await shoot('6-error');
	await page.unroute('**/v1/trash');
});
