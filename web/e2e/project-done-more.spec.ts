import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';

// Needs a fresh backend database (bootstrap happens here). Card 0192C7E4: the project page reads only the last 50 finished
// cards; counts include the others, one button fetches them, and moving a card into that column fetches them first.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = join(process.env.E2E_PICTURES ?? tmpdir(), 'project-done-more');
test.describe.configure({ mode: 'serial' });
let page: Page;
let projectID = '';
let doneColumn = '';

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const lane = (name: string) => page.locator(`[data-testid="board-lane"][data-name="${name}"]`);

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	mkdirSync(SHOTS, { recursive: true });
	page = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Erledigt Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Volles Projekt' })).id;
	const open = (await post<{ id: string }>(`/v1/projects/${projectID}/columns`, { name: 'Offen' })).id;
	doneColumn = (await post<{ id: string }>(`/v1/projects/${projectID}/columns`, { name: 'Erledigt', isDone: true })).id;
	for (let i = 1; i <= 55; i++) await post('/v1/tasks', { projectID, columnID: doneColumn, title: `Fertig ${String(i).padStart(2, '0')}` });
	await post('/v1/tasks', { projectID, columnID: open, title: 'Noch offen', description: 'Zwei Zeilen Vorschau der Beschreibung.' });
});
test.afterAll(async () => {
	await page?.context().close();
});

for (const scheme of ['light', 'dark'] as const) {
	for (const [size, viewport] of [['desktop', { width: 1280, height: 860 }], ['phone', { width: 390, height: 844 }]] as const) {
		test(`older finished cards are counted and come on demand (${size}, ${scheme})`, async () => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize(viewport);
			await page.goto(`/project/${projectID}/board`);
			await expect(lane('Erledigt').getByTestId('lane-screen')).toContainText('55');
			await lane('Erledigt').getByTestId('lane-more').click();
			const more = lane('Erledigt').getByTestId('lane-more-done');
			await expect(more).toHaveText('5 weitere erledigte anzeigen');
			await more.scrollIntoViewIfNeeded();
			await page.screenshot({ path: join(SHOTS, `board-${size}-${scheme}.png`) });
			await more.click();
			await expect(more).toHaveCount(0);
			await expect(lane('Erledigt').getByTestId('board-card')).toHaveCount(55);
		});
	}
}

test('moving a card into the column reads all finished ones first', async () => {
	await page.setViewportSize({ width: 1280, height: 860 });
	await page.goto(`/project/${projectID}/board`);
	const card = lane('Offen').getByTestId('board-card').first();
	await card.hover();
	await card.getByTestId('task-menu').click();
	await page.getByRole('menuitem', { name: 'Erledigt', exact: true }).click();
	await expect(lane('Erledigt').getByTestId('lane-screen')).toContainText('56');
	await expect
		.poll(async () => {
			const tasks = (await (await page.request.get(`/v1/tasks?projectID=${projectID}`)).json()) as { title: string; columnID: string; boardPosition: number }[];
			const moved = tasks.find((x) => x.title === 'Noch offen')!;
			return moved.columnID === doneColumn && moved.boardPosition === Math.max(...tasks.filter((x) => x.columnID === doneColumn).map((x) => x.boardPosition));
		})
		.toBe(true);
});
