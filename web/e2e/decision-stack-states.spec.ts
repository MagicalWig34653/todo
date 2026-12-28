import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { forgetPages } from './support/device';
import { chooseMode } from './support/project';
import { signedInPage } from './support/session';

// Card 8D7100AF: the states of the decision stack (empty, loading, failed, without the right to answer), in "Für dich"
// and in the overview of a project. Invented data only. Needs a fresh backend database. Pictures: E2E_PICTURES=<dir>.
// Every state is looked at four times (two sizes, light and dark).
test.describe.configure({ mode: 'serial', timeout: 180_000 });

const json = { headers: { 'Content-Type': 'application/json' } };
const STACK = '**/v1/decision-stack**';
let anna: Page;
let rita: Page;
let empty: string;
let busy: string;

async function post<T>(page: Page, url: string, data: unknown): Promise<T> {
	const response = await page.request.post(url, { ...json, data });
	expect(response.ok(), `${url}: ${response.status()} ${await response.text()}`).toBeTruthy();
	return (await response.json()) as T;
}

/** The overview is a view of "Projektmanagement"; a project without agent work starts in the plain mode. */
async function withOverview(page: Page, project: string) {
	await page.goto(`/project/${project}`);
	await chooseMode(page, 'management');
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

async function overview(page: Page, project: string) {
	await page.goto(`/project/${project}/overview`);
	await page.getByTestId('cc-section-decide').click();
}

test.beforeAll(async ({ browser }) => {
	anna = await signedInPage(browser, 'Kim Beispiel');
	empty = (await post<{ id: string }>(anna, '/v1/projects', { name: 'Gartenschuppen' })).id;
	await withOverview(anna, empty);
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
	await everywhere(browser, anna, 'leer-projekt', async (page) => {
		await overview(page, empty);
		await expect(page.getByTestId('decision-stack')).toContainText('Nichts wartet auf deine Entscheidung');
		await intoView(page, 'decision-stack');
	});
});

test('loading: a placeholder, not an early "nothing waits"', async ({ browser }) => {
	busy = (await post<{ id: string }>(anna, '/v1/projects', { name: 'Gartencafé Website' })).id;
	await withOverview(anna, busy);
	const task = await post<{ id: string }>(anna, '/v1/tasks', { projectID: busy, title: 'Startseite' });
	await post(anna, `/v1/tasks/${task.id}/questions`, { prompt: 'Sollen die Öffnungszeiten auf die Startseite?', options: ['Ja', 'Nein'] });
	for (const [name, open] of [['laden-fuer-dich', (p: Page) => p.goto('/for-you')], ['laden-projekt', (p: Page) => overview(p, busy)]] as const) {
		await everywhere(browser, anna, name, async (page) => {
			await page.route(STACK, () => undefined);
			await open(page);
			await expect(page.getByTestId('stack-loading')).toBeVisible();
			await expect(page.getByText('Alles ruhig')).toHaveCount(0);
			await intoView(page, 'stack-loading');
			// The placeholder shimmer is only drawn after 150 ms.
			await page.waitForTimeout(500);
		});
	}
});

test('failed: says so and loads again on request', async ({ browser }) => {
	for (const [name, open] of [['fehler-fuer-dich', (p: Page) => p.goto('/for-you')], ['fehler-projekt', (p: Page) => overview(p, busy)]] as const) {
		await everywhere(browser, anna, name, async (page) => {
			await page.route(STACK, (route) => route.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
			await open(page);
			await expect(page.getByTestId('stack-failed')).toBeVisible();
			await expect(page.getByText('Alles ruhig')).toHaveCount(0);
			await intoView(page, 'stack-failed');
		});
	}
	await anna.route(STACK, (route) => route.fulfill({ status: 500, json: { error: true, reason: 'boom' } }));
	await overview(anna, busy);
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
	await withOverview(rita, busy);
	await everywhere(browser, rita, 'nur-lesen-projekt', async (page) => {
		await overview(page, busy);
		await expect(page.getByTestId('decision-stack')).toContainText('Nichts wartet auf deine Entscheidung');
		await expect(page.getByTestId('decision-card')).toHaveCount(0);
		await intoView(page, 'decision-stack');
	});
	await everywhere(browser, rita, 'nur-lesen-fuer-dich', async (page) => {
		await page.goto('/for-you');
		await expect(page.getByTestId('for-you')).toBeVisible();
		await expect(page.getByTestId('stack-loading')).toHaveCount(0);
		await expect(page.getByTestId('decision-card')).toHaveCount(0);
	});
});
