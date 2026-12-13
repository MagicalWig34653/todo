import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { signedInPage } from './support/session';
import { recordPageErrors } from './support/pageErrors';
import { waitForStableVisuals } from './support/visuals';

// Card CAD98EE8 (PWA part of 5483B935): the project tab "Überblick" can be filtered by responsibility, status, label, milestone,
// due date and text; the filters combine, live in the link, apply saved filters and never load anything while changing.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/overview-filter.spec.ts --project=chromium      (E2E_SHOTS=<dir> writes the pictures)
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
const ANNA = 'Anna Eigentum';
const BEN = 'Ben Bearbeiter';
const day = (offset: number, hour = 12) => {
	const d = new Date();
	d.setDate(d.getDate() + offset);
	d.setHours(hour, 0, 0, 0);
	return d.toISOString();
};
const endOfToday = () => {
	const d = new Date();
	d.setHours(23, 58, 0, 0);
	return d.toISOString();
};

let anna: Page;
let projectID = '';
let milestoneID = '';
let benID = '';
const problems: string[] = [];
const CARDS = {
	login: 'Login mit Passkey',
	overview: 'Überblick filtern',
	invoice: 'Rechnung prüfen',
	loose: 'Ohne Zuständigen',
	bens: 'Offen bei Ben'
} as const;

// Pictures of a state (only with E2E_SHOTS): desktop light and phone dark, the bar scrolled to the top
async function snap(name: string) {
	const shots = process.env.E2E_SHOTS;
	if (!shots) return;
	await mkdir(shots, { recursive: true });
	for (const [device, size, scheme] of [['desktop', { width: 1280, height: 860 }, 'light'], ['handy', { width: 390, height: 844 }, 'dark']] as const) {
		await anna.setViewportSize(size);
		await anna.emulateMedia({ colorScheme: scheme });
		await bar().evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -76); });
		await waitForStableVisuals(anna);
		await anna.screenshot({ animations: 'disabled', path: join(shots, `ueberblick-filter-${name}-${device}-${scheme}.png`) });
	}
	await anna.setViewportSize({ width: 1280, height: 900 });
	await anna.emulateMedia({ colorScheme: 'light' });
}

async function call<T>(method: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string, data?: unknown): Promise<T> {
	const r = await anna.request[method](url, method === 'get' || method === 'delete' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const create = async (title: string, description = '') => (await call<{ id: string }>('post', '/v1/tasks', { projectID, title, description })).id;

test.beforeAll(async ({ browser }: { browser: Browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	anna = await signedInPage(browser, ANNA);
	recordPageErrors(anna, problems);
	await anna.setViewportSize({ width: 1280, height: 900 });
	const invite = (await call<{ token: string }>('post', '/v1/invitations')).token;
	const ben = await signedInPage(browser, BEN, invite);
	benID = (await ben.request.get('/v1/me').then((r) => r.json())).id;
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Filter-Projekt' })).id;
	await call('put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	const annaID = (await call<{ id: string }>('get', '/v1/me')).id;

	const login = await create(CARDS.login);
	const overview = await create(CARDS.overview);
	const invoice = await create(CARDS.invoice, 'Café Zürich, Büro');
	await create(CARDS.loose);
	const bens = await create(CARDS.bens);

	await call('put', `/v1/tasks/${login}/assignee`, { assigneeID: annaID });
	await call('put', `/v1/tasks/${invoice}/assignee`, { assigneeID: benID });
	await call('put', `/v1/tasks/${bens}/assignee`, { assigneeID: benID });
	await call('post', `/v1/tasks/${overview}/claim`, { agentName: 'claude-code@e2e' });
	await call('post', `/v1/tasks/${invoice}/review`, { summary: 'Rechnung ist fertig.' });

	await call('put', `/v1/planning/tasks/${login}`, { dueAt: day(-1), priority: 0, reminders: [] });
	await call('put', `/v1/planning/tasks/${overview}`, { dueAt: day(3), priority: 0, reminders: [] });
	await call('put', `/v1/planning/tasks/${invoice}`, { dueAt: endOfToday(), priority: 0, reminders: [] });

	const backend = await call<{ id: string }>('post', '/v1/labels', { name: 'Backend' });
	const frontend = await call<{ id: string }>('post', '/v1/labels', { name: 'Frontend' });
	await call('put', `/v1/tasks/${login}/labels/${backend.id}`);
	await call('put', `/v1/tasks/${invoice}/labels/${backend.id}`);
	await call('put', `/v1/tasks/${overview}/labels/${frontend.id}`);

	milestoneID = (await call<{ id: string }>('post', '/v1/planning/milestones', { projectID, title: 'Beta', dueAt: day(10) })).id;
	await call('put', `/v1/planning/milestones/${milestoneID}/tasks/${login}`);
	await call('put', `/v1/planning/milestones/${milestoneID}/tasks/${overview}`);

	// The overview lists only projects of the management view.
	await anna.goto(`/project/${projectID}`);
	if (!(await anna.getByTestId('project-tabs').isVisible())) {
		await anna.getByTestId('display-menu').click();
		await anna.getByTestId('mode-management').click();
		await anna.keyboard.press('Escape');
	}
	await anna.getByTestId('project-tab-overview').click();
	await expect(anna.getByTestId('command-center')).toBeVisible();
});

test.afterAll(() => {
	expect(problems).toEqual([]);
});

const bar = () => anna.getByTestId('of-bar');
const select = (name: string) => bar().getByLabel(name, { exact: true });
const titles = async () => (await anna.getByTestId('oc-title').allTextContents()).map((s) => s.trim()).sort();
const expectCards = async (...names: string[]) => expect.poll(titles, { timeout: 10_000 }).toEqual([...names].sort());
const reset = async () => {
	if (await anna.getByTestId('of-reset').first().isVisible()) await anna.getByTestId('of-reset').first().click();
	await expect(anna).not.toHaveURL(/[?&](who|status|label|milestone|due|q)=/);
};

test('the bar offers search, five menus and saved filters; without a filter every card is there', async () => {
	await expect(bar()).toBeVisible();
	await expect(bar().getByRole('searchbox', { name: 'Karten durchsuchen' })).toBeVisible();
	for (const name of ['Zuständig', 'Status', 'Label', 'Meilenstein', 'Frist']) await expect(select(name)).toBeVisible();
	await expect(bar().getByTestId('of-saved')).toBeVisible();
	await expectCards(...Object.values(CARDS));
	await expect(anna.getByTestId('of-reset')).toHaveCount(0);
});

test('responsibility: me, nobody, a person and an agent', async () => {
	await select('Zuständig').selectOption({ label: 'Mir' });
	await expectCards(CARDS.login);
	await select('Zuständig').selectOption({ label: 'Niemandem' });
	await expectCards(CARDS.loose);
	await select('Zuständig').selectOption({ label: BEN });
	await expectCards(CARDS.invoice, CARDS.bens);
	await select('Zuständig').selectOption({ label: 'claude-code@e2e' });
	await expectCards(CARDS.overview);
	await expect(anna.getByTestId('of-count')).toHaveText('1 Treffer');
	await select('Zuständig').selectOption({ label: 'Alle' });
	await expectCards(...Object.values(CARDS));
});

test('status, label, milestone and due date', async () => {
	await select('Status').selectOption({ label: 'In Prüfung' });
	await expectCards(CARDS.invoice);
	await select('Status').selectOption({ label: 'Alle' });
	await select('Label').selectOption({ label: 'Backend' });
	await expectCards(CARDS.login, CARDS.invoice);
	await select('Label').selectOption({ label: 'Alle' });
	await select('Meilenstein').selectOption({ label: 'Beta' });
	await expectCards(CARDS.login, CARDS.overview);
	await select('Meilenstein').selectOption({ label: 'Alle' });
	for (const [due, cards] of [
		['Überfällig', [CARDS.login]],
		['Heute fällig', [CARDS.invoice]],
		['Nächste 7 Tage', [CARDS.overview, CARDS.invoice]],
		['Ohne Frist', [CARDS.loose, CARDS.bens]]
	] as const) {
		await select('Frist').selectOption({ label: due });
		await expectCards(...cards);
	}
	await select('Frist').selectOption({ label: 'Alle' });
	await expectCards(...Object.values(CARDS));
});

test('text: without case and accents, also in the description; the board keeps only lanes with hits', async () => {
	await bar().getByRole('searchbox').fill('CAFE zurich');
	await expectCards(CARDS.invoice);
	await expect(anna.getByTestId('cc-lane')).toHaveCount(1);
	await expect(anna.getByTestId('cc-lane-count')).toHaveText('1');
	await bar().getByRole('searchbox').fill('uberblick');
	await expectCards(CARDS.overview);
	await reset();
	await expect(bar().getByRole('searchbox')).toHaveValue('');
});

test('filters combine and are cleared with one click; no hit says so', async () => {
	await select('Label').selectOption({ label: 'Backend' });
	await select('Zuständig').selectOption({ label: BEN });
	await expectCards(CARDS.invoice);
	await expect(anna.getByTestId('of-count')).toHaveText('1 Treffer');
	await select('Status').selectOption({ label: 'Offen' });
	await expect(anna.getByTestId('of-empty')).toContainText('Keine Karte passt');
	await expect(anna.getByTestId('of-count')).toHaveText('0 Treffer');
	await anna.getByTestId('of-empty').getByRole('button', { name: 'Alle zurücksetzen' }).click();
	await expectCards(...Object.values(CARDS));
	await expect(select('Label')).toHaveValue('');
});

test('the filter stays in the link: reload and a copied link show the same cards', async ({ browser }) => {
	await select('Zuständig').selectOption({ label: BEN });
	await select('Frist').selectOption({ label: 'Ohne Frist' });
	await bar().getByRole('searchbox').fill('offen');
	await expectCards(CARDS.bens);
	await expect(anna).toHaveURL(/\/project\/[^/]+\/overview\?/);
	const url = new URL(anna.url());
	expect(url.searchParams.get('who')).toBe(`p:${benID}`);
	expect(url.searchParams.get('due')).toBe('none');
	expect(url.searchParams.get('q')).toBe('offen');
	await anna.reload();
	await expect(bar()).toBeVisible();
	await expectCards(CARDS.bens);
	await expect(select('Zuständig')).toHaveValue(`p:${benID}`);
	await expect(select('Frist')).toHaveValue('none');
	await expect(bar().getByRole('searchbox')).toHaveValue('offen');
	// A link pasted into a fresh tab of the same session
	const second = await anna.context().newPage();
	await second.goto(url.pathname + url.search);
	await expect(second.getByTestId('of-bar')).toBeVisible();
	await expect.poll(async () => (await second.getByTestId('oc-title').allTextContents()).map((s) => s.trim())).toEqual([CARDS.bens]);
	await second.close();
	// Opening a card keeps the filter; closing it shows the same hits
	await anna.getByTestId('oc-title').first().click();
	await expect(anna.getByTestId('card-dialog')).toBeVisible();
	expect(new URL(anna.url()).searchParams.get('q')).toBe('offen');
	await anna.keyboard.press('Escape');
	await expect(anna.getByTestId('card-dialog')).toHaveCount(0);
	await expectCards(CARDS.bens);
	// The back button closes the card and keeps the filter of the link
	await anna.getByTestId('oc-title').first().click();
	await expect(anna.getByTestId('card-dialog')).toBeVisible();
	await anna.goBack();
	await expect(anna.getByTestId('card-dialog')).toHaveCount(0);
	expect(new URL(anna.url()).searchParams.get('who')).toBe(`p:${benID}`);
	await expectCards(CARDS.bens);
	await reset();
	await expectCards(...Object.values(CARDS));
});

test('changing a filter loads nothing (no command-center request), in board and list view', async () => {
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	const requests: string[] = [];
	const spy = (r: { url(): string }) => {
		if (/\/v1\/(command-center|tasks\?|planning\/milestones)/.test(r.url())) requests.push(r.url());
	};
	anna.on('request', spy);
	try {
		for (const view of ['kanban', 'list'] as const) {
			await anna.getByTestId(`cc-view-${view}`).click();
			await expect(anna.getByTestId(view === 'kanban' ? 'cc-board' : 'cc-list')).toBeVisible();
			await expect(anna.getByTestId('oc-title')).toHaveCount(5);
			requests.length = 0;
			await select('Zuständig').selectOption({ label: 'Mir' });
			await expectCards(CARDS.login);
			await select('Label').selectOption({ label: 'Backend' });
			await select('Frist').selectOption({ label: 'Überfällig' });
			await select('Meilenstein').selectOption({ label: 'Beta' });
			await select('Status').selectOption({ label: 'Offen' });
			await bar().getByRole('searchbox').fill('login');
			await expectCards(CARDS.login);
			await select('Frist').selectOption({ label: 'Heute fällig' });
			await expect(anna.getByTestId('of-empty')).toBeVisible();
			await reset();
			await expectCards(...Object.values(CARDS));
			expect(requests, `${view}: requests while filtering`).toEqual([]);
		}
	} finally {
		anna.off('request', spy);
		await anna.getByTestId('cc-view-kanban').click();
	}
});

test('saved filters: save, apply, delete', async () => {
	await select('Label').selectOption({ label: 'Backend' });
	await select('Status').selectOption({ label: 'Offen' });
	await select('Zuständig').selectOption({ label: 'Mir' });
	await bar().getByTestId('of-saved').click();
	// Responsibility cannot be stored on the server yet: the dialog says so
	await expect(anna.getByTestId('of-save-note')).toContainText('Zuständigkeit');
	await anna.getByLabel('Name des Filters').fill('Backend offen');
	await anna.getByRole('button', { name: 'Aktuellen Filter speichern' }).click();
	await expect(anna.getByTestId('of-saved-item').filter({ hasText: 'Backend offen' })).toBeVisible();
	await snap('gespeichert');
	const saved = await call<{ items: { name: string; criteria: { labelID?: string; status?: string; projectID?: string; q?: string } }[] }>('get', '/v1/filters');
	const entry = saved.items.find((f) => f.name === 'Backend offen');
	expect(entry?.criteria.status).toBe('open');
	expect(entry?.criteria.projectID).toBe(projectID);
	await anna.keyboard.press('Escape');
	await reset();
	await expectCards(...Object.values(CARDS));
	// Applying replaces the whole filter (the responsibility of before is gone)
	await select('Frist').selectOption({ label: 'Überfällig' });
	await bar().getByTestId('of-saved').click();
	await anna.getByTestId('of-saved-item').filter({ hasText: 'Backend offen' }).getByRole('button', { name: 'Anwenden' }).click();
	await expect(select('Label')).toHaveValue(/.+/);
	await expect(select('Status')).toHaveValue('open');
	await expect(select('Frist')).toHaveValue('');
	await expect(select('Zuständig')).toHaveValue('');
	await expectCards(CARDS.login);
	await anna.keyboard.press('Escape');
	await bar().getByTestId('of-saved').click();
	await anna.getByTestId('of-saved-item').filter({ hasText: 'Backend offen' }).getByRole('button', { name: 'Löschen' }).click();
	await expect(anna.getByTestId('of-saved-item')).toHaveCount(0);
	await expect(anna.getByText('Noch keine gespeicherten Filter')).toBeVisible();
	await anna.keyboard.press('Escape');
	await reset();
});

test('milestones that are loading or fail say so instead of showing wrong cards', async () => {
	await reset();
	let mode: 'slow' | 'fail' | 'ok' = 'ok';
	let release: () => void = () => undefined;
	const gate = new Promise<void>((resolve) => (release = resolve));
	await anna.route('**/v1/planning/milestones*', async (route) => {
		if (mode === 'slow') await gate;
		if (mode === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
		return route.continue();
	});
	mode = 'slow';
	await anna.goto(`/project/${projectID}/overview?milestone=${milestoneID}`);
	await expect(anna.getByTestId('of-milestone-state')).toContainText('Meilensteine werden geladen');
	await expect(anna.getByTestId('oc-title')).toHaveCount(0);
	await expect(anna.getByTestId('of-count')).toHaveCount(0);
	mode = 'ok';
	release();
	await expectCards(CARDS.login, CARDS.overview);

	mode = 'fail';
	await anna.goto(`/project/${projectID}/overview?milestone=${milestoneID}`);
	await expect(anna.getByTestId('of-milestone-state')).toContainText('Meilensteine konnten nicht geladen werden');
	await expect(anna.getByTestId('oc-title')).toHaveCount(0);
	mode = 'ok';
	await anna.getByTestId('of-milestone-state').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expectCards(CARDS.login, CARDS.overview);
	await anna.unroute('**/v1/planning/milestones*');
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
});

test('card details and saved filters: loading and failing are said, retry works', async () => {
	let failTasks = true;
	let failFilters = false;
	let releaseTasks: () => void = () => undefined;
	let hold: Promise<void> | null = new Promise<void>((resolve) => (releaseTasks = resolve));
	await anna.route('**/v1/tasks?*includeLabels=true*', async (route) => {
		await hold;
		if (failTasks) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
		return route.continue();
	});
	await anna.route('**/v1/filters*', async (route) => {
		if (route.request().method() === 'GET' && failFilters) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
		return route.continue();
	});
	await anna.goto(`/project/${projectID}/overview?who=me`);
	// still loading: neither cards nor "no hit" nor a count
	await expect(anna.getByTestId('of-details-state')).toContainText('Zuständigkeit und Labels werden geladen');
	await expect(anna.getByTestId('oc-title')).toHaveCount(0);
	await expect(anna.getByTestId('of-empty')).toHaveCount(0);
	await expect(anna.getByTestId('of-count')).toHaveCount(0);
	await snap('laden');
	hold = null;
	releaseTasks();
	await expect(anna.getByTestId('of-details-state')).toContainText('konnten nicht geladen werden');
	await expect(anna.getByTestId('oc-title')).toHaveCount(0);
	await snap('fehler');
	// a filter that does not need the details still works on the cards
	await select('Zuständig').selectOption({ label: 'Alle' });
	await select('Status').selectOption({ label: 'In Prüfung' });
	await expectCards(CARDS.invoice);
	await select('Status').selectOption({ label: 'Alle' });
	await select('Zuständig').selectOption({ label: 'Mir' });
	failTasks = false;
	await anna.getByTestId('of-details-state').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expectCards(CARDS.login);

	// Saved filters that fail to load: the menu says so and retries by itself; the cards stay
	failFilters = true;
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	await bar().getByTestId('of-saved').click();
	await expect(anna.getByTestId('of-saved-state')).toContainText('Gespeicherte Filter konnten nicht geladen werden');
	await snap('gespeichert-fehler');
	failFilters = false;
	await anna.getByTestId('of-saved-state').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(anna.getByTestId('of-saved-empty')).toContainText('Noch keine gespeicherten Filter');
	await anna.keyboard.press('Escape');
	await anna.unroute('**/v1/tasks?*includeLabels=true*');
	await anna.unroute('**/v1/filters*');
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
});

test('pictures: filters set, light and dark, phone and desktop', async () => {
	const shots = process.env.E2E_SHOTS;
	test.skip(!shots, 'E2E_SHOTS names the folder for the pictures');
	await mkdir(shots!, { recursive: true });
	for (const [device, size] of [['desktop', { width: 1280, height: 860 }], ['handy', { width: 390, height: 844 }]] as const) {
		await anna.setViewportSize(size);
		await anna.goto(`/project/${projectID}/overview`);
		await expect(bar()).toBeVisible();
		await select('Label').selectOption({ label: 'Backend' });
		await select('Frist').selectOption({ label: 'Nächste 7 Tage' });
		await expectCards(CARDS.invoice);
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await bar().evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -76); });
			await waitForStableVisuals(anna);
			await anna.screenshot({ animations: 'disabled', path: join(shots!, `ueberblick-filter-${device}-${scheme}.png`) });
		}
		await reset();
		await select('Zuständig').selectOption({ label: 'Mir' });
		await bar().getByRole('searchbox').fill('zzz');
		await expect(anna.getByTestId('of-empty')).toBeVisible();
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await bar().evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -76); });
			await waitForStableVisuals(anna);
			await anna.screenshot({ animations: 'disabled', path: join(shots!, `ueberblick-filter-leer-${device}-${scheme}.png`) });
		}
		await reset();
	}
});
