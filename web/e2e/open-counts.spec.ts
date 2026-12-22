import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 8250F06C: tab badge, summary line and list show the same number of open questions and reviews on every tab, also
// for a project set to "classic" and for cards finished long ago; finishing a card withdraws its open questions.
// Real backend, needs a fresh database. With E2E_SQLITE (scripts/web-check.sh sets it) the finished cards are also aged
// past the 7 day window, which the API cannot do. Pictures (light and dark) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
const SQLITE = process.env.E2E_SQLITE ?? '';
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';
let finishing = '';

async function call<T>(method: 'post' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
const create = async (project: string, title: string) => call<{ id: string; version: number }>('post', '/v1/tasks', { projectID: project, title });
const done = async (id: string) => {
	const ctx = await call<{ task: { version: number } }>('get', `/v1/tasks/${id}/context`);
	await call('patch', `/v1/tasks/${id}`, { version: ctx.task.version, status: 'done' });
};
const ask = (id: string, prompt: string) => call('post', `/v1/tasks/${id}/questions`, { prompt });

async function shot(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 860], [390, 844]] as const) {
			await page.setViewportSize({ width: w, height: h });
			await page.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(page);
			await page.screenshot({ path: join(SHOTS, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 860 });
}

/** Walks the tabs and back; every tab must show these numbers, and the two lists exactly as many entries. */
async function expectCounts(questions: number, reviews: number) {
	for (const tab of ['board', 'questions', 'reviews', 'updates', 'board', 'questions']) {
		await page.getByTestId(`cc-section-${tab}`).click();
		if (tab === 'questions') await expect(page.getByTestId('cc-questions').locator(':scope > li'), tab).toHaveCount(questions);
		if (tab === 'reviews') await expect(page.getByTestId('cc-reviews').locator('[data-testid="review-row"]'), tab).toHaveCount(reviews);
		await expect(page.getByTestId('cc-count-questions'), tab).toHaveText(String(questions));
		await expect(page.getByTestId('cc-count-reviews'), tab).toHaveText(String(reviews));
		await expect(page.getByTestId('cc-summary'), tab).toContainText(`Offene Fragen: ${questions}`);
		await expect(page.getByTestId('cc-summary'), tab).toContainText(`Fällige Reviews: ${reviews}`);
	}
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Zoe Zählt');
	await page.setViewportSize({ width: 1280, height: 860 });
	const project = async (name: string, mode: 'classic' | 'management') => {
		const id = (await call<{ id: string }>('post', '/v1/projects', { name })).id;
		const prefs = await call<{ revision: number }>('get', `/v1/me/project-prefs/${id}`);
		await call('patch', `/v1/me/project-prefs/${id}`, { revision: prefs.revision, mode });
		return id;
	};
	projectID = await project('Zählprojekt', 'management');
	const classic = await project('Nur Liste', 'classic');
	finishing = (await create(projectID, 'Wird fertig')).id;
	await ask(finishing, 'Welche Farbe nehmen wir?');
	const late = (await create(projectID, 'Schon lange fertig')).id;
	await done(late);
	await ask(late, 'Soll die alte Seite weg?');
	await ask((await create(classic, 'Einkauf')).id, 'Wer bringt die Milch?');
	const review = (await create(projectID, 'Alte Abnahme')).id;
	await call('post', `/v1/tasks/${review}/review`, { summary: 'Bitte ansehen' });
	if (SQLITE) {
		// A review left over on a finished card (legacy data), and every finished card 30 days old.
		execFileSync('sqlite3', [SQLITE, "UPDATE tasks SET status = 'done' WHERE title = 'Alte Abnahme'; UPDATE tasks SET updated_at = updated_at - 2592000 WHERE status = 'done';"]);
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

test('every tab shows the same numbers, on the account overview and on the project tab', async () => {
	await page.goto('/overview');
	await expectCounts(3, 1);
	await shot('counts-account-questions');
	await page.goto(`/project/${projectID}`);
	await page.getByTestId('project-tab-overview').click();
	await expectCounts(2, 1);
});

test('finishing a card withdraws its open question; the history stays readable', async () => {
	await done(finishing);
	await page.goto('/overview');
	await expectCounts(2, 1);
	await expect(page.getByTestId('cc-questions')).not.toContainText('Welche Farbe');
	const ctx = await call<{ questions: { prompt: string; state: string }[] }>('get', `/v1/tasks/${finishing}/context`);
	expect(ctx.questions.map((q) => [q.prompt, q.state])).toEqual([['Welche Farbe nehmen wir?', 'withdrawn']]);
	await page.goto(`/project/${projectID}?card=task:${finishing}`);
	await expect(page.getByTestId('card-dialog')).toContainText('Welche Farbe nehmen wir?');
	await shot('counts-finished-card');
});
