import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { forgetPages } from './support/device';
import { signedInPage } from './support/session';

// Card 8D7100AF: the states of the decision stack in "Für dich" (empty, loading, failed, without the right to answer).
// Invented data only. Needs a fresh backend database. Pictures: E2E_PICTURES=<dir>.
// Every state is looked at four times (two sizes, light and dark).
test.describe.configure({ mode: 'serial', timeout: 180_000 });

const json = { headers: { 'Content-Type': 'application/json' } };
const STACK = '**/v1/decision-stack**';
let anna: Page;
let rita: Page;
let busy: string;

async function post<T>(page: Page, url: string, data: unknown): Promise<T> {
	const response = await page.request.post(url, { ...json, data });
	expect(response.ok(), `${url}: ${response.status()} ${await response.text()}`).toBeTruthy();
	return (await response.json()) as T;
}

/** Runs `check` on a phone and a computer, light and dark, each in a context that has seen nothing yet. */
async function everywhere(browser: Browser, who: Page, name: string, check: (page: Page) => Promise<void>) {
	const storageState = await who.context().storageState();
	for (const [device, viewport] of [['handy', { width: 390, height: 844 }], ['rechner', { width: 1280, height: 900 }]] as const) {
		for (const colorScheme of ['light', 'dark'] as const) {
			const context = await browser.newContext({ storageState, viewport, colorScheme, serviceWorkers: 'block' });
			const page = await context.newPage();
			await forgetPages(page);
			await check(page);
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} ${device}`).toBe(true);
			const dir = process.env.E2E_PICTURES;
			if (dir) await page.screenshot({ path: `${dir}/zustand-${name}-${device}-${colorScheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
			await context.close();
		}
	}
}

/** Puts the part of the page this is about into the picture. */
const intoView = (page: Page, testid: string) => page.getByTestId(testid).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));

test.beforeAll(async ({ browser }) => {
	anna = await signedInPage(browser, 'Kim Beispiel');
});
test.afterAll(async () => {
	for (const page of [anna, rita]) await page?.context().close();
});

test('empty: one calm word, no leftover keys', async ({ browser }) => {
	await everywhere(browser, anna, 'leer-fuer-dich', async (page) => {
		await page.goto('/for-you');
		await expect(page.getByText('Alles ruhig')).toBeVisible();
		await expect(page.getByTestId('decision-card')).toHaveCount(0);
		await expect(page.getByTestId('stack-undo')).toHaveCount(0);
	});
});

test('loading: a placeholder, not an early "nothing waits"', async ({ browser }) => {
	busy = (await post<{ id: string }>(anna, '/v1/projects', { name: 'Gartencafé Website' })).id;
	const task = await post<{ id: string }>(anna, '/v1/tasks', { projectID: busy, title: 'Startseite' });
	await post(anna, `/v1/tasks/${task.id}/questions`, { prompt: 'Sollen die Öffnungszeiten auf die Startseite?', options: ['Ja', 'Nein'] });
	await everywhere(browser, anna, 'laden-fuer-dich', async (page) => {
		await page.route(STACK, () => undefined);
		await page.goto('/for-you');
		await expect(page.getByTestId('stack-loading')).toBeVisible();
		await expect(page.getByText('Alles ruhig')).toHaveCount(0);
		await intoView(page, 'stack-loading');
		// The placeholder shimmer is only drawn after 150 ms.
		await page.waitForTimeout(500);
	});
});

test('failed: says so and loads again on request', async ({ browser }) => {
	await everywhere(browser, anna, 'fehler-fuer-dich', async (page) => {
		await page.route(STACK, (route) => route.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
		await page.goto('/for-you');
		await expect(page.getByTestId('stack-failed')).toBeVisible();
		await expect(page.getByText('Alles ruhig')).toHaveCount(0);
		await intoView(page, 'stack-failed');
	});
	// Anna has seen the page before; without the kept view a failed load has nothing to show.
	await forgetPages(anna);
	await anna.route(STACK, (route) => route.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
	await anna.goto('/for-you');
	await expect(anna.getByTestId('stack-failed')).toBeVisible();
	await anna.unroute(STACK);
	await anna.getByTestId('stack-failed').getByRole('button').click();
	await expect(anna.getByTestId('decision-card')).toContainText('Öffnungszeiten');
});

test('without the right to answer nothing is offered', async ({ browser }) => {
	const invitation = await post<{ token: string }>(anna, '/v1/invitations', {});
	rita = await signedInPage(browser, 'Rita Leserin', invitation.token);
	const id = ((await (await rita.request.get('/v1/me')).json()) as { id: string }).id;
	const granted = await anna.request.put(`/v1/projects/${busy}/grants`, { ...json, data: { principalType: 'person', principalID: id, role: 'read' } });
	expect(granted.ok(), await granted.text()).toBeTruthy();
	await everywhere(browser, rita, 'nur-lesen-fuer-dich', async (page) => {
		await page.goto('/for-you');
		await expect(page.getByTestId('for-you')).toBeVisible();
		await expect(page.getByTestId('stack-loading')).toHaveCount(0);
		await expect(page.getByTestId('decision-card')).toHaveCount(0);
	});
});
