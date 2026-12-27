import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { bringUp, SENT, stackToast } from './support/stack';

// Card E6895483 (step 1), on the decision stack (card 8D7100AF): a tapped decision leaves the stack at once and comes back
// with a message when the server refuses it. One card at a time means there are no cards below that could jump.
// Needs a backend with a fresh database (bootstrap happens here). Run on its own, from the repository root:
//   scripts/web-check.sh answer-no-jump
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let project: { id: string };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Motion Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Ruheprojekt' } })).json();
});
test.afterAll(async () => {
	await page?.context().close();
});

async function task(title: string): Promise<string> {
	return (await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title } })).json()).id;
}
async function question(title: string, prompt: string) {
	const id = await task(title);
	expect((await page.request.post(`/v1/tasks/${id}/questions`, { ...json, data: { prompt, options: ['Ja', 'Nein'], harmless: true } })).status()).toBe(201);
}
async function openAll() {
	await page.goto('/for-you');
	await expect(page.getByTestId('needs-you')).toBeVisible();
}

test('a failed answer rolls back: the card returns with its controls and a clear message', async () => {
	await question('Fehleraufgabe', 'Fehlerfrage?');
	await openAll();
	const card = await bringUp(page, { hasText: 'Fehlerfrage?' });
	await page.route('**/v1/questions/*/answer', async (route) => {
		await new Promise((r) => setTimeout(r, 800));
		await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: true, reason: 'Testfehler' }) });
	});
	await card.getByTestId('decision-no').click();
	await expect(card).toHaveCount(0);
	await expect(stackToast(page)).toContainText('Nein');
	await expect(page.getByTestId('notice')).toBeVisible(SENT);
	await expect(card.getByTestId('decision-no')).toBeEnabled();
	await page.unroute('**/v1/questions/*/answer');
});
