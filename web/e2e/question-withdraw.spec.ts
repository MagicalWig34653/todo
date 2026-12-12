import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session';

/** Let resize/theme/scroll rendering and finite CSS transitions finish before measuring or recording the layout. */
async function settleLayout(page: Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)));
	});
}

// Card 58CE233C: the asker and the asked person take a question back; the card leaves "Frage offen", the history stays.
// Real backend, two accounts. Needs a fresh database. Pictures (light and dark) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let anna: Page;
let ben: Page;
let rita: Page;
let projectID = '';
const ids = { own: '', asked: '', foreign: '' };

async function call<T>(page: Page, method: 'post' | 'put' | 'patch' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}
const dialog = (p: Page) => p.getByTestId('card-dialog');
const open = (p: Page, id: string) => p.goto(`/project/${projectID}?card=task:${id}`);
async function shot(p: Page, name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [w, h] of [[1280, 860], [390, 844]] as const) {
			await p.setViewportSize({ width: w, height: h });
			await p.emulateMedia({ colorScheme: scheme });
			await settleLayout(p);
			await p.screenshot({ path: join(SHOTS, `${name}-${scheme}-${w}.png`), animations: 'disabled' });
		}
	}
	await p.emulateMedia({ colorScheme: 'light' });
	await p.setViewportSize({ width: 1280, height: 860 });
}
const columnOf = async (id: string) => {
	const ctx = await call<{ task: { columnID?: string } }>(anna, 'get', `/v1/tasks/${id}/context`);
	const columns = await call<{ id: string; name: string }[]>(anna, 'get', `/v1/projects/${projectID}/columns`);
	return columns.find((c) => c.id === ctx.task.columnID)?.name;
};

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	anna = await signedInPage(browser, 'Anna Fragt');
	await anna.setViewportSize({ width: 1280, height: 860 });
	const invite = async () => (await call<{ token: string }>(anna, 'post', '/v1/invitations')).token;
	ben = await signedInPage(browser, 'Ben Gefragt', await invite());
	rita = await signedInPage(browser, 'Rita Dritte', await invite());
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	const ritaID = (await call<{ id: string }>(rita, 'get', '/v1/me')).id;
	projectID = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Rückfragen' })).id;
	await call(anna, 'post', `/v1/projects/${projectID}/columns/template`, { source: 'agent_workflow' });
	for (const [principalID, role] of [[benID, 'edit'], [ritaID, 'edit']] as const) {
		await call(anna, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID, role });
	}
	const create = async (title: string) => {
		const t = await call<{ id: string; version: number }>(anna, 'post', '/v1/tasks', { projectID, title });
		await call(anna, 'patch', `/v1/tasks/${t.id}`, { version: t.version, status: 'in_progress' });
		return t.id;
	};
	ids.own = await create('Eigene Frage');
	ids.asked = await create('Frage an Ben');
	ids.foreign = await create('Frage von Anna an Ben (Dritte sieht)');
	await call(anna, 'post', `/v1/tasks/${ids.own}/questions`, { prompt: 'Soll das Logo blau sein?', options: ['Ja', 'Nein'] });
	await call(anna, 'post', `/v1/tasks/${ids.asked}/questions`, { prompt: 'Welche Schrift nehmen wir?', assigneeID: benID });
	await call(anna, 'post', `/v1/tasks/${ids.foreign}/questions`, { prompt: 'Passt der Termin?', assigneeID: benID });
});
test.afterAll(async () => {
	for (const p of [anna, ben, rita]) await p?.context().close();
});

test('the asker withdraws: card leaves "Frage offen", the question stays in the history', async () => {
	expect(await columnOf(ids.own)).toBe('Frage offen');
	await open(anna, ids.own);
	await expect(dialog(anna).getByTestId('question-withdraw')).toBeVisible();
	await shot(anna, 'frage-offen-fragesteller');
	await dialog(anna).getByTestId('question-withdraw').click();
	await expect(dialog(anna).getByTestId('question-withdraw')).toHaveCount(0);
	await expect(dialog(anna).getByTestId('question-withdrawn')).toContainText('Die Frage wurde zurückgezogen.');
	await expect(dialog(anna).getByTestId('question-withdrawn')).toContainText('Soll das Logo blau sein?');
	await expect.poll(() => columnOf(ids.own)).toBe('In Arbeit');
	await shot(anna, 'frage-zurueckgezogen');
});

test('the asked person withdraws', async () => {
	await open(ben, ids.asked);
	await expect(dialog(ben).getByTestId('question-withdraw')).toBeVisible();
	await dialog(ben).getByTestId('question-withdraw').click();
	await expect(dialog(ben).getByTestId('question-withdrawn')).toContainText('Die Frage wurde zurückgezogen.');
	await expect.poll(() => columnOf(ids.asked)).toBe('In Arbeit');
});

test('a third person sees no withdraw button, and the server refuses', async () => {
	await open(rita, ids.foreign);
	await expect(dialog(rita).getByTestId('question-prompt').first()).toContainText('Passt der Termin?');
	await expect(dialog(rita).getByTestId('question-withdraw')).toHaveCount(0);
	const q = (await call<{ id: string }[]>(rita, 'get', `/v1/questions?projectID=${projectID}&state=open`)).find(() => true)!;
	const r = await rita.request.post(`/v1/questions/${q.id}/withdraw`, json);
	expect(r.status()).toBe(403);
	expect(await columnOf(ids.foreign)).toBe('Frage offen');
});
