import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card 7A066404: the old underline tabs of the project overview, the Kanban/list switch, the card tabs and the task
// segments are the same slider as the view switch at the top of a project, and every number is on the page once.
// Invented data, real backend with a fresh database. Pictures (light and dark, desktop and 390 px) go to E2E_SHOTS, in CI to E2E_PICTURES.
const SHOTS = process.env.E2E_SHOTS ?? (process.env.E2E_PICTURES && join(process.env.E2E_PICTURES, 'overview-tabs'));
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';
let cardID = '';

async function call<T>(method: 'post' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
const create = (title: string) => call<{ id: string }>('post', '/v1/tasks', { projectID, title }).then((x) => x.id);

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Mara Muster');
	await page.setViewportSize({ width: 1280, height: 860 });
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Hofladen Website' })).id;
	const prefs = await call<{ revision: number }>('get', `/v1/me/project-prefs/${projectID}`);
	await call('patch', `/v1/me/project-prefs/${projectID}`, { revision: prefs.revision, mode: 'management' });
	for (const [title, prompt] of [['Startseite neu gestalten', 'Soll das Foto vom Hof oben stehen?'], ['Öffnungszeiten pflegen', 'Zeigen wir auch die Feiertage?']] as const) {
		cardID = await create(title);
		await call('post', `/v1/tasks/${cardID}/questions`, { prompt });
	}
	for (const title of ['Kontaktformular prüfen', 'Preisliste als Bild ersetzen', 'Anfahrt beschreiben']) {
		await call('post', `/v1/tasks/${await create(title)}/review`, { summary: 'Bitte einmal ansehen' });
	}
	const today = new Date().toISOString().slice(0, 10);
	await call('post', '/v1/tasks', { projectID, title: 'Eierpreise aktualisieren', dueOn: today });
});
test.afterAll(async () => {
	await page?.context().close();
});

const overview = `/overview`;
const openOverview = async () => {
	await page.goto(`/project/${projectID}${overview}`);
	await expect(page.getByTestId('cc-count-reviews')).toHaveText('3');
};

async function shot(name: string) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 860], [390, 844]] as const) {
			await page.setViewportSize({ width: w, height: h });
			await page.emulateMedia({ colorScheme: scheme });
			await waitForStableVisuals(page);
			await page.screenshot({ path: join(SHOTS!, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 860 });
}

test('pictures of the changed places', async () => {
	test.skip(!SHOTS, 'only with E2E_SHOTS');
	await openOverview();
	await shot('overview');
	await page.goto(`/project/${projectID}${overview}?card=task:${cardID}`);
	await expect(page.getByTestId('card-tabs')).toBeVisible();
	await shot('card');
	await page.goto('/tasks');
	await expect(page.getByTestId('tasks-segment-today')).toBeVisible();
	await shot('tasks');
});
