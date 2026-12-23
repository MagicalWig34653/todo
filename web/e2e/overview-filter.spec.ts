import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { recordPageErrors } from './support/pageErrors';
import { forgetPages } from './support/device';
import { waitForStableVisuals } from './support/visuals';

// Card CAD98EE8 (PWA part of 5483B935): the project tab "Überblick" can be filtered by responsibility, status, label, milestone,
// due date and text; the filters combine, live in the link, apply saved filters and never load anything while changing.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/overview-filter.spec.ts --project=chromium      (E2E_SHOTS=<dir> writes the pictures)
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
const ANNA = 'Anna Eigentum';
const BEN = 'Ben Bearbeiter';
const CLEO = 'Cleo Kern';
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
let cleoID = '';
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

async function snapPage(name: string) {
	const shots = process.env.E2E_SHOTS;
	if (!shots) return;
	for (const [device, size, scheme] of [['desktop', { width: 1280, height: 860 }, 'light'], ['handy', { width: 390, height: 844 }, 'dark']] as const) {
		await anna.setViewportSize(size);
		await anna.emulateMedia({ colorScheme: scheme });
		await waitForStableVisuals(anna);
		await anna.screenshot({ animations: 'disabled', path: join(shots, `${name}-${device}-${scheme}.png`) });
	}
	await anna.setViewportSize({ width: 1280, height: 900 });
	await anna.emulateMedia({ colorScheme: 'light' });
}

async function call<T>(method: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string, data?: unknown): Promise<T> {
	const r = await anna.request[method](url, method === 'get' ? undefined : { ...json, ...(method === 'delete' ? {} : { data: data ?? {} }) });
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
	const inviteCleo = (await call<{ token: string }>('post', '/v1/invitations')).token;
	const cleo = await signedInPage(browser, CLEO, inviteCleo);
	cleoID = (await cleo.request.get('/v1/me').then((r) => r.json())).id;
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Filter-Projekt' })).id;
	await call('put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	await call('put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: cleoID, role: 'edit' });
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
		// Not the sidebar counters (account scope, one card): a live hint from another account can reload them at any moment.
		if (/scope=account&view=list&updatesLimit=1&limit=1/.test(r.url())) return;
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
	// Everything that is set is saved: no note about something left out
	await expect(anna.getByTestId('of-save-note')).toHaveCount(0);
	await expect(anna.getByText('für alle Projekte')).toBeVisible();
	await expect(anna.getByText(/ohne Projekt/)).toHaveCount(0);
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
	// Applying replaces the whole filter (the due date of before is gone)
	await select('Frist').selectOption({ label: 'Überfällig' });
	await bar().getByTestId('of-saved').click();
	await anna.getByTestId('of-saved-item').filter({ hasText: 'Backend offen' }).getByRole('button', { name: 'Anwenden' }).click();
	await expect(select('Label')).toHaveValue(/.+/);
	await expect(select('Status')).toHaveValue('open');
	await expect(select('Frist')).toHaveValue('');
	await expect(select('Zuständig')).toHaveValue('me');
	await expectCards(CARDS.login);
	await anna.keyboard.press('Escape');
	await bar().getByTestId('of-saved').click();
	await anna.getByTestId('of-saved-item').filter({ hasText: 'Backend offen' }).getByRole('button', { name: 'Löschen' }).click();
	await expect(anna.getByTestId('of-saved-item')).toHaveCount(0);
	await expect(anna.getByText('Noch keine gespeicherten Filter')).toBeVisible();
	await anna.keyboard.press('Escape');
	await reset();
});

test('saved filters keep responsibility, milestone and due date: reopened they show the same cards', async () => {
	const save = async (name: string) => {
		await bar().getByTestId('of-saved').click();
		await anna.getByLabel('Name des Filters').fill(name);
		await anna.getByRole('button', { name: 'Aktuellen Filter speichern' }).click();
		await expect(anna.getByTestId('of-saved-item').filter({ hasText: name })).toBeVisible();
		await anna.keyboard.press('Escape');
		await reset();
	};
	const apply = async (name: string) => {
		await bar().getByTestId('of-saved').click();
		await anna.getByTestId('of-saved-item').filter({ hasText: name }).getByRole('button', { name: 'anwenden' }).click();
		await anna.keyboard.press('Escape');
	};
	await reset();
	await select('Zuständig').selectOption({ label: 'Mir' });
	await select('Meilenstein').selectOption({ label: 'Beta' });
	await select('Frist').selectOption({ label: 'Überfällig' });
	await expectCards(CARDS.login);
	await save('Meine überfälligen in Beta');
	await select('Zuständig').selectOption({ label: 'claude-code@e2e' });
	await select('Frist').selectOption({ label: 'Nächste 7 Tage' });
	await expectCards(CARDS.overview);
	await save('Agent diese Woche');
	await select('Zuständig').selectOption({ label: BEN });
	await select('Frist').selectOption({ label: 'Ohne Frist' });
	await expectCards(CARDS.bens);
	await save('Ben ohne Frist');

	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	await expectCards(...Object.values(CARDS));
	await apply('Meine überfälligen in Beta');
	await expectCards(CARDS.login);
	await expect(select('Zuständig')).toHaveValue('me');
	await expect(select('Meilenstein')).toHaveValue(milestoneID);
	await expect(select('Frist')).toHaveValue('overdue');
	await snap('gespeichert-angewendet');
	await bar().getByTestId('of-saved').click();
	await snap('gespeichert-liste');
	await anna.keyboard.press('Escape');
	await apply('Agent diese Woche');
	await expectCards(CARDS.overview);
	await apply('Ben ohne Frist');
	await expectCards(CARDS.bens);

	// The search page runs the same saved filter, says what narrows it and keeps that when overwriting
	await anna.goto('/search');
	await anna.getByRole('button', { name: 'Filter Meine überfälligen in Beta anwenden' }).click();
	await expect(anna.getByTestId('search-hit')).toHaveCount(1);
	await expect(anna.getByTestId('search-hit')).toContainText(CARDS.login);
	const extras = anna.getByTestId('search-extra');
	await expect(extras).toHaveText([/Zuständig: Mir/, /Meilenstein: Beta/, /Frist: Überfällig/]);
	await snapPage('suche-filter');
	await anna.getByRole('button', { name: 'Filter Meine überfälligen in Beta mit der aktuellen Suche überschreiben' }).click();
	await expect
		.poll(async () => (await call<{ items: { name: string; criteria: Record<string, string> }[] }>('get', '/v1/filters')).items.find((f) => f.name === 'Meine überfälligen in Beta')?.criteria)
		.toMatchObject({ assignee: 'me', milestoneID, due: 'overdue', projectID });
	// Removing one narrows less
	// with the keyboard: the focus stays on the chips instead of falling to the page
	await anna.getByRole('button', { name: 'Frist: Überfällig entfernen' }).press('Enter');
	await expect(extras).toHaveCount(2);
	await expect(anna.getByRole('button', { name: 'Meilenstein: Beta entfernen' })).toBeFocused();
	await anna.getByRole('button', { name: 'Suchen', exact: true }).click();
	await expect(anna.getByTestId('search-hit')).toContainText([CARDS.login]);
	// A deleted milestone is named as such, and removing its chip brings the hits back
	const gone = await call<{ id: string }>('post', '/v1/planning/milestones', { projectID, title: 'Alt', dueAt: null });
	await call('post', '/v1/filters', { name: 'Altes Ziel', criteria: { projectID, milestoneID: gone.id } });
	await call('delete', `/v1/planning/milestones/${gone.id}`);
	await anna.goto('/search');
	// after another filter: its hits must not stay under the name of the broken one
	await anna.getByRole('button', { name: 'Filter Meine überfälligen in Beta anwenden' }).click();
	await expect(anna.getByTestId('search-hit').first()).toBeVisible();
	await anna.getByRole('button', { name: 'Filter Altes Ziel anwenden' }).click();
	await expect(extras).toHaveText([/Meilenstein: Nicht mehr vorhanden/]);
	await expect(anna.getByTestId('search-missing')).toContainText('Den gespeicherten Meilenstein gibt es nicht mehr');
	await expect(anna.getByTestId('search-hit')).toHaveCount(0);
	await expect(anna.getByText('Nicht gefunden. Möglicherweise')).toHaveCount(0);
	await snapPage('suche-meilenstein-fehlt');
	await anna.getByRole('button', { name: 'Meilenstein: Nicht mehr vorhanden entfernen' }).press('Enter');
	await expect(anna.getByRole('textbox', { name: 'Suchen in Titeln, Beschreibungen und Projekten' })).toBeFocused();
	await expect(anna.getByTestId('search-missing')).toHaveCount(0);
	await anna.getByRole('button', { name: 'Suchen', exact: true }).click();
	await expect(anna.getByTestId('search-hit')).toHaveCount(Object.keys(CARDS).length + 1); // the cards and the project
	problems.length = 0; // the refused run of the outdated filter is the expected 404
	for (const f of (await call<{ items: { id: string }[] }>('get', '/v1/filters')).items) await call('delete', `/v1/filters/${f.id}`);
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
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
	// A device that has not seen the page: otherwise the last state is on screen without a placeholder.
	await forgetPages(anna);
	await anna.goto(`/project/${projectID}/overview?who=me`);
	// still loading: neither cards nor "no hit" nor a count
	await expect(anna.getByTestId('of-details-state')).toContainText('Daten für die Zuständigkeit werden geladen');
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

test('people menu: loading and failing are said in the menu, retry brings the people (Nachforderung 1)', async () => {
	let fail = true;
	let release: () => void = () => undefined;
	let hold: Promise<void> | null = new Promise<void>((resolve) => (release = resolve));
	await anna.route('**/v1/projects/*/assignees', async (route) => {
		await hold;
		if (fail) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
		return route.continue();
	});
	const cleoOption = () => select('Zuständig').locator('option', { hasText: CLEO });
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	await expect(select('Zuständig').locator('option', { hasText: 'Personen werden geladen' })).toBeAttached();
	await expect(cleoOption()).toHaveCount(0);
	await snap('personen-laden');
	hold = null;
	release();
	await expect(anna.getByTestId('of-people-state')).toContainText('Personen konnten nicht geladen werden');
	await expect(select('Zuständig').locator('option', { hasText: 'Personen konnten nicht geladen werden' })).toBeAttached();
	await expect(cleoOption()).toHaveCount(0);
	await snap('personen-fehler');
	fail = false;
	await anna.getByTestId('of-people-state').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(anna.getByTestId('of-people-state')).toHaveCount(0);
	await expect(cleoOption()).toBeAttached();
	await anna.unroute('**/v1/projects/*/assignees');
});

test('list view with a filter shows one number (Nachforderung 2)', async () => {
	await anna.goto(`/project/${projectID}/overview`);
	await anna.getByTestId('cc-view-list').click();
	await expect(anna.getByTestId('cc-total')).toHaveText('5 Einträge');
	await select('Status').selectOption({ label: 'In Prüfung' });
	await expectCards(CARDS.invoice);
	await expect(anna.getByTestId('of-count')).toHaveText('1 Treffer');
	await expect(anna.getByTestId('cc-total')).toHaveCount(0);
	await snap('liste');
	await reset();
	await expect(anna.getByTestId('cc-total')).toHaveText('5 Einträge');
	await anna.getByTestId('cc-view-kanban').click();
});

test('a link to a deleted label or milestone says so and offers to drop it (Nachforderung 3)', async () => {
	const label = await call<{ id: string }>('post', '/v1/labels', { name: 'Alt' });
	const old = await call<{ id: string }>('post', '/v1/planning/milestones', { projectID, title: 'Alt', dueAt: day(20) });
	await call('delete', `/v1/labels/${label.id}`);
	await call('delete', `/v1/planning/milestones/${old.id}`);

	await anna.goto(`/project/${projectID}/overview?label=${label.id}`);
	await expect(anna.getByTestId('of-missing')).toContainText('Das gewählte Label gibt es nicht mehr');
	await expect(select('Label').locator('option:checked')).toHaveText('Nicht mehr vorhanden');
	await expect(anna.getByTestId('of-count')).toHaveText('0 Treffer');
	await snap('label-fehlt');
	await anna.getByTestId('of-missing').getByRole('button', { name: 'Filter entfernen' }).click();
	await expect(anna).not.toHaveURL(/label=/);
	await expect(anna.getByTestId('of-missing')).toHaveCount(0);
	await expectCards(...Object.values(CARDS));

	await anna.goto(`/project/${projectID}/overview?milestone=${old.id}`);
	await expect(anna.getByTestId('of-missing')).toContainText('Den gewählten Meilenstein gibt es nicht mehr');
	await expect(select('Meilenstein').locator('option:checked')).toHaveText('Nicht mehr vorhanden');
	await anna.getByTestId('of-missing').getByRole('button', { name: 'Filter entfernen' }).click();
	await expect(anna).not.toHaveURL(/milestone=/);
	await expectCards(...Object.values(CARDS));
});

test('text search: loading and failing name the search, not responsibility (Nachforderung 4)', async () => {
	let fail = true;
	let release: () => void = () => undefined;
	let hold: Promise<void> | null = new Promise<void>((resolve) => (release = resolve));
	await anna.route('**/v1/tasks?*includeLabels=true*', async (route) => {
		await hold;
		if (fail) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
		return route.continue();
	});
	await anna.goto(`/project/${projectID}/overview?q=login`);
	await expect(anna.getByTestId('of-details-state')).toContainText('Daten für die Suche werden geladen');
	await expect(anna.getByTestId('of-details-state')).not.toContainText('Zuständigkeit');
	hold = null;
	release();
	await expect(anna.getByTestId('of-details-state')).toContainText('Daten für die Suche konnten nicht geladen werden');
	await expect(anna.getByTestId('of-details-state')).not.toContainText('Zuständigkeit');
	await snap('suche-fehler');
	// responsibility and search together name both
	await select('Zuständig').selectOption({ label: 'Mir' });
	await expect(anna.getByTestId('of-details-state')).toContainText('Daten für die Zuständigkeit und die Suche konnten nicht geladen werden');
	fail = false;
	await anna.getByTestId('of-details-state').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expectCards(CARDS.login);
	await anna.unroute('**/v1/tasks?*includeLabels=true*');
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
});

test('phone 390 x 844: after a choice the count is on the first screen (Nachforderung 5)', async () => {
	await anna.setViewportSize({ width: 390, height: 844 });
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	const toggle = anna.getByTestId('of-filters-toggle');
	await expect(select('Status')).toBeHidden();
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	await select('Status').selectOption({ label: 'In Prüfung' });
	await expectCards(CARDS.invoice);
	await expect(toggle).toContainText('1');
	const count = await anna.getByTestId('of-count').boundingBox();
	const nav = await anna.locator('nav').last().boundingBox();
	expect(count).not.toBeNull();
	expect(count!.y).toBeGreaterThanOrEqual(0);
	// above the bottom navigation, so it is on the first screen without scrolling
	expect(count!.y + count!.height).toBeLessThanOrEqual(nav?.y ?? 844);
	if (process.env.E2E_SHOTS) {
		await anna.emulateMedia({ colorScheme: 'dark' });
		await waitForStableVisuals(anna);
		await anna.screenshot({ animations: 'disabled', path: join(process.env.E2E_SHOTS, 'ueberblick-filter-handy-erster-bildschirm-dark.png') });
		await anna.emulateMedia({ colorScheme: 'light' });
		await waitForStableVisuals(anna);
		await anna.screenshot({ animations: 'disabled', path: join(process.env.E2E_SHOTS, 'ueberblick-filter-handy-erster-bildschirm-light.png') });
	}
	await reset();
	await anna.setViewportSize({ width: 1280, height: 900 });
});

test('responsibility stays right when it changes twice within 8 seconds, without reload (card 8D442F39)', async () => {
	await anna.goto(`/project/${projectID}/overview`);
	await expect(bar()).toBeVisible();
	await select('Zuständig').selectOption({ label: 'Mir' });
	await expectCards(CARDS.login);
	const bens = (await call<{ id: string }[]>('get', `/v1/tasks?projectID=${projectID}`)).find((t: any) => t.title === CARDS.bens)!.id;
	const annaID = (await call<{ id: string }>('get', '/v1/me')).id;
	const started = Date.now();
	await call('put', `/v1/tasks/${bens}/assignee`, { assigneeID: annaID });
	await expectCards(CARDS.login, CARDS.bens);
	await call('put', `/v1/tasks/${bens}/assignee`, { assigneeID: benID });
	await expectCards(CARDS.login);
	expect(Date.now() - started, 'both changes happened inside the old 8 second limit').toBeLessThan(8_000);
	await reset();
});

test('pictures: filters set, light and dark, phone and desktop', async () => {
	const shots = process.env.E2E_SHOTS;
	test.skip(!shots, 'E2E_SHOTS names the folder for the pictures');
	await mkdir(shots!, { recursive: true });
	for (const [device, size] of [['desktop', { width: 1280, height: 860 }], ['handy', { width: 390, height: 1500 }]] as const) {
		// The phone window is tall on purpose: project, tab, the set menus and the hit card on one picture
		await anna.setViewportSize(size);
		await anna.goto(`/project/${projectID}/overview`);
		await expect(bar()).toBeVisible();
		const toggle = anna.getByTestId('of-filters-toggle');
		if (await toggle.isVisible()) await toggle.click();
		await select('Label').selectOption({ label: 'Backend' });
		await select('Frist').selectOption({ label: 'Nächste 7 Tage' });
		await expectCards(CARDS.invoice);
		if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await anna.evaluate(() => window.scrollTo(0, 0));
			await waitForStableVisuals(anna);
			await anna.screenshot({ animations: 'disabled', path: join(shots!, `ueberblick-filter-${device}-${scheme}.png`) });
		}
		await reset();
		await select('Zuständig').selectOption({ label: 'Mir' });
		await bar().getByRole('searchbox').fill('zzz');
		await expect(anna.getByTestId('of-empty')).toBeVisible();
		// Tall phone window: project, tab, menus and the empty message on one picture
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await anna.evaluate(() => window.scrollTo(0, 0));
			await waitForStableVisuals(anna);
			await anna.screenshot({ animations: 'disabled', path: join(shots!, `ueberblick-filter-leer-${device}-${scheme}.png`) });
		}
		await reset();
	}
});
