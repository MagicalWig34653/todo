import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 2ECC9F8C: an answer counts from the tap on. While the server still works, no view offers the question again, and a
// reload afterwards does not start from the old counter.
// Needs a backend with a fresh database. Run from the repository root: scripts/web-check.sh answer-in-flight
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: string;

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Flight Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	project = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Flugprojekt' } })).json()).id;
	for (const name of ['A', 'B', 'C']) {
		const task = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project, title: `Flugaufgabe ${name}` } })).json()).id;
		expect((await page.request.post(`/v1/tasks/${task}/questions`, { ...json, data: { prompt: `Flugfrage ${name}?`, options: ['Ja', 'Nein'] } })).status()).toBe(201);
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

const mark = () => page.getByTestId('project-item').filter({ hasText: 'Flugprojekt' }).getByTestId('project-attention');

test('while the answer is on its way no other view offers the question, and a reload keeps the counter', async () => {
	// Every view once, so each has a last state that still holds the question.
	await page.goto(`/project/${project}/board`);
	await expect(page.getByRole('button', { name: 'Frage beantworten' })).toHaveCount(3);
	await page.getByTestId('area-now').click();
	await expect(page.getByTestId('now-view').getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage A?' }).first()).toBeVisible();
	await page.getByTestId('area-home').click();
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await page.getByTestId('area-forYou').click();
	const card = page.getByTestId('needs-card').filter({ hasText: 'Flugfrage A?' });
	await expect(card).toBeVisible();

	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	await page.route('**/v1/questions/*/answer', async (route) => {
		await held;
		await route.continue();
	});
	await card.getByRole('button', { name: 'Ja', exact: true }).click();
	await expect(mark()).toHaveAttribute('data-count', '2');

	await page.getByTestId('area-now').click();
	const now = page.getByTestId('now-view');
	await expect(now.getByTestId('now-waiting-item').filter({ hasText: 'Flugfrage B?' }).first()).toBeVisible();
	await expect(now.getByText('Flugfrage A?')).toHaveCount(0);
	await expect(now.locator('#nb-waiting')).toContainText('(2)');
	await page.getByTestId('area-home').click();
	await expect(page.getByTestId('dashboard')).toBeVisible();
	await expect(page.getByTestId('dash-for-you-item').filter({ hasText: 'Flugfrage A?' })).toHaveCount(0);
	await page.getByTestId('project-item').filter({ hasText: 'Flugprojekt' }).first().click();
	await expect(page.getByRole('button', { name: 'Frage beantworten' })).toHaveCount(2);

	const answered = page.waitForResponse((r) => r.url().includes('/answer'));
	release();
	await answered;
	await page.unroute('**/v1/questions/*/answer');

	// The counters of the server never arrive again: what a reload shows comes from the copy on the device.
	await page.getByTestId('area-forYou').click();
	await expect(mark()).toHaveAttribute('data-count', '2');
	await page.waitForTimeout(1500);
	await page.route('**/v1/command-center**', () => undefined);
	await page.reload();
	await expect(mark()).toHaveAttribute('data-count', '2');
	await page.unroute('**/v1/command-center**');
});
