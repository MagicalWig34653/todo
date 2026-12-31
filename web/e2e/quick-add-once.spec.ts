import { expect, test, type Page, type Route } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

// Card A6F71955: the quick-add line of list and board makes nothing twice. POST /v1/tasks is held back here; Enter is
// pressed twice, then the next title is typed. One call, one card, the next title stays. A refused title comes back.
//   scripts/web-check.sh quick-add-once      or      scripts/e2e-ci.sh <image> quick-add-once:chromium
// All data is made up. Pictures go to $QUICK_ADD_SHOTS, in CI to the artifact `playwright-pictures`.
const SHOTS = process.env.QUICK_ADD_SHOTS ?? (process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/schnellzeile` : '');
const json = { headers: { 'Content-Type': 'application/json' } };
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };

let page: Page;
let project = '';

async function api<T>(method: 'post' | 'get', path: string, data?: unknown): Promise<T> {
	const r = await page.request[method](path, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
const stored = async (title: string) => (await api<{ title: string }[]>('get', `/v1/tasks?projectID=${project}`)).filter((x) => x.title === title).length;

/** Holds every new card back until `answer` is called; `calls` are the titles that were sent. */
async function holdCreate() {
	const calls: string[] = [];
	const waiting: ((refuse: boolean) => Promise<void>)[] = [];
	const url = /\/v1\/tasks(\?|$)/;
	await page.route(url, async (route: Route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		calls.push(route.request().postDataJSON().title);
		const refuse = await new Promise<boolean>((go) => waiting.push(async (r) => go(r)));
		if (refuse) return route.fulfill({ status: 403, json: { error: true, reason: 'forbidden' } });
		return route.fallback();
	});
	return {
		calls,
		/** Answers everything held back, then stops holding. */
		async answer(refuse = false) {
			await expect.poll(() => waiting.length).toBeGreaterThan(0);
			for (const go of waiting.splice(0)) await go(refuse);
		},
		stop: () => page.unroute(url)
	};
}

async function shot(name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.evaluate(() => document.fonts.ready);
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(600);
		await page.screenshot({ path: `${SHOTS}/${name}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Demo Person');
	page.setDefaultTimeout(10_000);
	// WebKit hands neither `keepalive` requests nor those of a page with a service worker to `page.route`.
	if (browser.browserType().name() === 'webkit') {
		await page.addInitScript(() => {
			const send = window.fetch.bind(window);
			window.fetch = (input, init) => send(input, init && { ...init, keepalive: false });
			if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
		});
		await page.evaluate(async () => void (await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()))));
	}
	project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Gartenfest' })).id;
	await api('post', `/v1/projects/${project}/columns`, { name: 'Offen' });
});
test.afterAll(async () => void (await page?.context().close()));

const VIEWS = [
	{ view: 'list', size: DESKTOP, titles: ['Getränke bestellen', 'Bänke abholen', 'Grill putzen', 'Kohle kaufen'] },
	{ view: 'board', size: DESKTOP, titles: ['Zelt aufbauen', 'Lichterkette testen', 'Salat machen', 'Brot backen'] },
	{ view: 'list', size: PHONE, titles: ['Musik aussuchen', 'Nachbarn einladen', 'Stühle leihen', 'Becher besorgen'] }
] as const;

for (const { view, size, titles } of VIEWS) {
	const name = `${view}-${size.width}`;
	const [first, next, refused, typed] = titles;
	const open = async () => {
		await page.setViewportSize(size);
		await page.goto(`/project/${project}/${view}`);
		const field = page.getByLabel('Aufgabe hinzufügen in Offen');
		if (view === 'board') await page.getByTestId('board-lane').filter({ hasText: 'Offen' }).first().hover();
		await field.click();
		return field;
	};
	const cards = (title: string) => page.getByTestId(view === 'board' ? 'board-card' : 'task-item').filter({ hasText: title });

	test(`${name}: two Enter on a slow save make one card and keep the next title`, async () => {
		const field = await open();
		const held = await holdCreate();
		await field.fill(first);
		await shot(`${name}-1-getippt`);
		await field.press('Enter');
		await field.press('Enter');
		await expect(page.getByTestId('pending-card')).toHaveText([first]);
		await field.pressSequentially(next);
		await shot(`${name}-2-zweimal-enter`);
		await held.answer();
		await expect(cards(first)).toHaveCount(1);
		await expect(page.getByTestId('pending-card')).toHaveCount(0);
		await expect(field).toHaveValue(next);
		expect(held.calls).toEqual([first]);
		expect(await stored(first)).toBe(1);
		await shot(`${name}-3-eine-karte`);
		await held.stop();
		await field.fill('');
	});

	test(`${name}: a refused title comes back, a newly typed one stays`, async () => {
		const field = await open();
		const held = await holdCreate();
		// Empty field: the refused text goes straight back into it.
		await field.fill(refused);
		await field.press('Enter');
		await held.answer(true);
		await expect(field).toHaveValue(refused);
		// Next title typed meanwhile: it stays, the refused one waits beside it.
		await field.press('Enter');
		await field.pressSequentially(typed);
		await held.answer(true);
		await expect(page.getByTestId('unsent-text')).toContainText(refused);
		await expect(field).toHaveValue(typed);
		await shot(`${name}-4-fehler`);
		expect(held.calls).toEqual([refused, refused]);
		expect(await stored(refused)).toBe(0);
		await held.stop();
		await page.getByTestId('unsent-text').getByRole('button', { name: 'Verwerfen' }).click();
		await field.fill('');
	});
}
