import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu, openDisplay, openView } from './support/project';
import { bringUp, SENT } from './support/stack';

const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';

// Serial tests share one page, so the passkey created in the first test is available to the later ones.
// Several tests here walk through whole flows with a second browser context (invitation, OAuth consent, command center); the
// default 30 s is too tight on a loaded runner and made "invited person" time out once in a full run.
test.describe.configure({ mode: 'serial', timeout: 90_000 });
let page: Page;

/** Sidebar entry by name; entries under "Mehr" open that group first. Counts are part of the accessible name. */
async function closeDialogs() {
	while (await page.locator('[aria-modal="true"]').first().isVisible()) await page.keyboard.press('Escape');
}
/** Main navigation since UX step 3: areas, task segments, "Weitere Ansichten" and the settings for teams and agents. */
async function nav(name: string) {
	await closeDialogs();
	const area = async (label: string) => {
		const tab = page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: new RegExp(`^${label}`) });
		const side = page.locator('#main-nav').getByRole('list', { name: 'Bereiche' }).getByRole('button', { name: new RegExp(`^${label}`) });
		await side.or(tab).first().click();
	};
	if (['Heute', 'Anstehend', 'Als Nächstes', 'Eingang'].includes(name)) {
		await area('Aufgaben');
		await page.getByRole('tab', { name: new RegExp(`^${name}( \\d+)?$`) }).click();
	} else if (name === 'Suche') await page.getByTestId('area-search').or(page.getByTestId('tab-search')).filter({ visible: true }).first().click();
	else if (name === 'Aktivität') {
		await area('Für dich');
		await page.getByRole('navigation', { name: 'Weitere Ansichten' }).getByRole('link', { name, exact: true }).click();
	} else if (name === 'Teams' || name === 'Agenten') {
		await page.getByTestId('account-menu').click();
		await page.getByTestId(name === 'Teams' ? 'settings-link-teams' : 'settings-link-agenten-zugriff').click();
	} else throw new Error(`nav: unknown target ${name}`);
}
const accountMenu = () => page.getByTestId('account-menu');
async function logout(p: Page = page) {
	await p.getByTestId('account-menu').click();
	await p.getByTestId('settings-link-konto').click();
	await p.getByTestId('settings-logout').click();
}
/** UX step 2: a card opens in the card window from its title (no inline details); planning lives in its sidebar. */
const cardWin = (p: Page = page) => p.getByTestId('card-dialog');
async function openCard(title: string, p: Page = page) {
	await p.getByTestId('task-item').filter({ hasText: title }).first().getByTestId('task-title').click();
	await expect(cardWin(p)).toBeVisible();
	await expect(cardWin(p).getByTestId('card-side')).toBeVisible();
	return cardWin(p);
}
async function closeCard(p: Page = page) {
	await p.keyboard.press('Escape');
	await expect(cardWin(p)).toHaveCount(0);
}
const isPlanningPut = (r: { url(): string; request(): { method(): string } }) => r.url().includes('/v1/planning/tasks/') && r.request().method() === 'PUT';
async function openDescription() {
	await (await inProjectMenu(page, 'project-description-open')).click();
	return page.getByTestId('project-description');
}
async function setView(view: 'Liste' | 'Board') {
	await closeDialogs();
	await page.getByTestId('view-switch').getByRole('button', { name: view }).click();
}
/** HTML5 drag and drop with real mouse events: press on the card, move in steps, release on the target. */
async function dragCard(source: Locator, target: Locator) {
	await source.scrollIntoViewIfNeeded();
	const a = (await source.boundingBox())!;
	const b = (await target.boundingBox())!;
	await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
	await page.mouse.down();
	await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 });
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
	await page.mouse.up();
}
async function openShare() {
	await (await inProjectMenu(page, 'share-open')).click();
	await expect(page.getByTestId('share-dialog')).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
	// The virtual authenticator is driven through the Chromium DevTools protocol; Firefox and WebKit projects need another way (open).
	test.skip(browser.browserType().name() !== 'chromium', 'passkey flow needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext()).newPage();
	// This spec exercises the project-management features (criteria, dependencies, overview, ...), which classic
	// projects hide. Report every project as `management`; the switch itself is covered by menus-and-modes.spec.ts.
	await page.route('**/v1/me/project-prefs*', async (route) => {
		if (route.request().method() !== 'GET') return route.continue();
		const res = await route.fetch();
		const body = await res.json();
		const fix = (p: Record<string, unknown>) => Object.assign(p, { mode: 'management' });
		if (Array.isArray(body.items)) body.items.forEach(fix);
		else fix(body);
		await route.fulfill({ response: res, json: body });
	});
});
test.afterAll(async () => {
	// A preference read still inside the route above would be disposed with the context and fail outside any test.
	await page?.unrouteAll({ behavior: 'ignoreErrors' });
	await page?.context().close();
});

test('bootstrap registration, logout, passkey login, project tree and task', async () => {
	// Virtual authenticator with resident key + user verification so login needs no user gesture.
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});

	// First setup with the bootstrap token.
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Test Admin');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(accountMenu()).toBeVisible();

	// Logout returns to the login view.
	await logout();
	await expect(page.getByRole('button', { name: 'Mit Passkey anmelden' })).toBeVisible();

	// Password login must not be offered when the server does not allow it.
	await expect(page.getByRole('button', { name: 'Andere Anmeldemethode' })).toHaveCount(0);

	// Passkey login, also after a reload (cookie session survives).
	await page.getByRole('button', { name: 'Mit Passkey anmelden' }).click();
	await expect(accountMenu()).toBeVisible();
	await page.reload();
	await expect(accountMenu()).toBeVisible();

	// Project, sub-project, task.
	await page.getByTestId('add-project').click();
	await page.getByLabel('Neues Projekt').fill('Haushalt');
	await page.getByRole('button', { name: 'Projekt anlegen' }).click();
	const root = page.getByTestId('project-item').filter({ hasText: 'Haushalt' }).first();
	await expect(root).toBeVisible();

	await root.hover();
	await root.getByRole('button', { name: 'Projektmenü: Haushalt' }).click();
	await page.getByRole('button', { name: 'Unterprojekt' }).click();
	await root.getByLabel('Name des Unterprojekts').fill('Küche');
	await root.getByRole('button', { name: 'Speichern' }).click();
	const sub = page.getByTestId('project-item').filter({ hasText: 'Küche' }).last();
	await expect(sub).toBeVisible();

	await sub.getByRole('button', { name: 'Küche', exact: true }).click();
	await expect(page.getByTestId('task-heading')).toHaveText('Küche');
	await page.getByLabel('Neue Aufgabe, Enter zum Anlegen').fill('Spülmaschine ausräumen');
	await page.keyboard.press('Enter');
	const task = page.getByTestId('task-item').filter({ hasText: 'Spülmaschine ausräumen' });
	await expect(task).toBeVisible();

	// Tick off and reload: state is persisted by the backend.
	await task.getByRole('checkbox').check();
	await page.reload();
	// The URL keeps the project: reload stays on it.
	await expect(page.getByTestId('task-heading')).toHaveText('Küche');
	await expect(page.getByTestId('task-item').getByRole('checkbox')).toBeChecked();
});

const PNG_1X1 = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
	'base64'
);

function localToday(hour: number) {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(hour)}:00`;
}

async function openProject(name: string) {
	await closeDialogs();
	// A project with unread chat messages is named "<name> n neu" (card 1E22D7E9); open questions and reviews
	// add "Fragen und Reviews für dich: …" as soon as the sidebar has loaded them, before or after this click.
	await page.getByTestId('project-item').getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\d+ neu)?( Fragen und Reviews für dich: .*)?$`) }).first().click();
	await expect(page.getByTestId('task-heading')).toHaveText(name);
}

test('labels, planning, detail sections and views', async () => {
	await openProject('Küche');
	for (const title of ['Einkaufen', 'Putzen']) {
		await page.getByLabel('Neue Aufgabe, Enter zum Anlegen').fill(title);
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('task-item').filter({ hasText: title })).toBeVisible();
	}

	// Create a label in the search view.
	await nav('Suche');
	await page.getByLabel('Neues Label').fill('dringend');
	await page.getByRole('button', { name: 'Label anlegen' }).click();
	await expect(page.getByTestId('label-item').filter({ hasText: 'dringend' })).toBeVisible();

	// Card window: planning (saves at once), label, criterion, comment, activity.
	await openProject('Küche');
	const loaded1 = page.waitForResponse((r) => /\/v1\/planning\/tasks\/[0-9A-Fa-f-]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
	const detail = await openCard('Einkaufen');
	await loaded1;
	await detail.getByTestId('side-date-add').click();
	const [due1] = await Promise.all([page.waitForResponse(isPlanningPut), detail.getByLabel('Fällig', { exact: true }).fill(localToday(23))]);
	expect(due1.status(), await due1.text()).toBe(200);
	const [saved] = await Promise.all([page.waitForResponse(isPlanningPut), detail.getByTestId('side-priority-select').selectOption('3')]);
	expect(saved.status(), await saved.text()).toBe(200);
	expect((await saved.json()).priority).toBe(3);
	await detail.getByTestId('side-labels-add').click();
	await detail.getByRole('combobox', { name: 'Label hinzufügen', exact: true }).selectOption({ label: 'dringend' });
	await expect(detail.getByTestId('task-label')).toContainText('dringend');

	await detail.getByLabel('Neues Kriterium').fill('Milch im Kühlschrank');
	await detail.getByRole('button', { name: 'Kriterium hinzufügen' }).click();
	await detail.getByRole('checkbox', { name: 'Milch im Kühlschrank' }).check();
	await expect(detail.getByTestId('criteria-progress')).toHaveText('1 von 1 erfüllt');

	await detail.getByLabel('Kommentar schreiben').fill('Bitte Bio-Milch');
	await detail.getByRole('button', { name: 'Kommentieren' }).click();
	await expect(detail.getByTestId('comment')).toContainText('Bio-Milch');
	await detail.getByRole('tab', { name: 'Verlauf' }).click();
	await expect(detail.getByTestId('activity').filter({ hasText: 'Kommentar hinzugefügt' })).toHaveCount(1);
	await closeCard();

	// Persisted: reload and see criterion + planning again.
	await page.reload();
	await openProject('Küche');
	const again = await openCard('Einkaufen');
	await expect(again.getByTestId('side-priority-select')).toHaveValue('3');
	await expect(again.getByTestId('criteria-progress')).toHaveText('1 von 1 erfüllt');
	await closeCard();

	// Today view lists the task due today with priority chip.
	await nav('Heute');
	const todayItem = page.getByTestId('planning-item').filter({ hasText: 'Einkaufen' });
	await expect(todayItem).toBeVisible();
	await expect(todayItem.getByTestId('chip-priority')).toHaveText('Hoch');
	await nav('Als Nächstes');
	await expect(page.getByTestId('planning-item').filter({ hasText: 'Einkaufen' })).toBeVisible();
	await nav('Anstehend');
	await expect(page.getByRole('tab', { name: 'Anstehend' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByTestId('planning-item').filter({ hasText: 'Einkaufen' })).toHaveCount(0);
});

test('board: status mode, columns, tasks, drag and menu moves, delete column', async () => {
	await page.setViewportSize({ width: 1700, height: 900 });
	await openProject('Küche');
	await setView('Board');
	// Without own columns the board shows read-only status columns and a hint.
	await expect(page.getByTestId('board')).toHaveAttribute('data-mode', 'status');
	await expect(page.getByTestId('board-status-hint')).toBeVisible();
	await expect(page.getByTestId('board-lane').filter({ hasText: 'Offen' }).getByTestId('board-card')).toHaveCount(2);
	await expect(page.getByTestId('board-card').first().locator('xpath=ancestor::*[@draggable="true"]')).toHaveCount(0);

	// Create real columns.
	await page.getByTestId('template-status').click();
	await expect(page.getByTestId('board')).toHaveAttribute('data-mode', 'columns');
	const lane = (name: string) => page.getByTestId('board-lane').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(lane('Offen').getByTestId('board-card')).toHaveCount(2);
	await (await inProjectMenu(page, 'add-column')).click();
	await page.getByLabel('Name der Spalte').fill('Ideen');
	await page.getByRole('button', { name: 'Spalte anlegen' }).click();
	await expect(lane('Ideen')).toBeVisible();

	// Add a task directly into a column.
	await lane('Ideen').getByLabel('Aufgabe hinzufügen in Ideen').fill('Hochbeet planen');
	await page.keyboard.press('Enter');
	await expect(lane('Ideen').getByTestId('board-card')).toContainText('Hochbeet planen');

	// Move by menu ("Verschieben nach") and persist across reload.
	const putCol = () => page.waitForResponse((r) => r.url().includes('/column') && r.request().method() === 'PUT');
	await lane('Offen').getByTestId('board-card').filter({ hasText: 'Putzen' }).getByRole('button', { name: /^Aktionen für/ }).click();
	let moved = putCol();
	await page.getByRole('button', { name: 'In Arbeit', exact: true }).click();
	expect((await moved).status()).toBe(200);
	await expect(lane('In Arbeit').getByTestId('board-card')).toContainText('Putzen');

	await page.getByTestId('board').evaluate((e) => (e.scrollLeft = 0));
	// Drag and drop a card to another column (HTML5 DnD).
	moved = putCol();
	await dragCard(lane('Offen').getByTestId('board-card').filter({ hasText: 'Einkaufen' }), lane('Ideen').getByTestId('board-card').first());
	expect((await moved).status()).toBe(200);
	await expect(lane('Ideen').getByTestId('board-card').filter({ hasText: 'Einkaufen' })).toBeVisible();

	// Move into the done column marks the task done.
	await lane('In Arbeit').getByTestId('board-card').filter({ hasText: 'Putzen' }).getByRole('button', { name: /^Aktionen für/ }).click();
	moved = putCol();
	await page.getByRole('button', { name: 'Erledigt', exact: true }).click();
	await moved;
	await expect(lane('Erledigt').getByTestId('board-card-check').first()).toHaveAttribute('aria-pressed', 'true');

	// Reopen it again by moving it out of the done column.
	await lane('Erledigt').getByTestId('board-card').filter({ hasText: 'Putzen' }).getByRole('button', { name: /^Aktionen für/ }).click();
	moved = putCol();
	await page.getByRole('button', { name: 'Offen', exact: true }).click();
	await moved;
	await expect(lane('Offen').getByTestId('board-card').filter({ hasText: 'Putzen' }).getByTestId('board-card-check')).toHaveAttribute('aria-pressed', 'false');

	// Reorder a column via its menu.
	await lane('Ideen').getByRole('button', { name: 'Spaltenmenü: Ideen' }).click();
	await page.getByRole('button', { name: 'Nach links' }).click();
	await expect(page.getByTestId('lane-title')).toHaveText(['Offen', 'In Arbeit', 'Ideen', 'Erledigt']);

	// Persisted.
	await page.reload();
	await openProject('Küche');
	await expect(page.getByTestId('board')).toHaveAttribute('data-mode', 'columns');
	await expect(page.getByTestId('lane-title')).toHaveText(['Offen', 'In Arbeit', 'Ideen', 'Erledigt']);
	await expect(lane('Ideen').getByTestId('board-card')).toHaveCount(2);

	// Rename and colour.
	await lane('Ideen').getByRole('button', { name: 'Spaltenmenü: Ideen' }).click();
	await page.getByRole('button', { name: 'Umbenennen' }).click();
	await page.getByLabel('Spaltenname').fill('Ideenspeicher');
	await page.keyboard.press('Enter');
	await expect(lane('Ideenspeicher')).toBeVisible();
	await lane('Ideenspeicher').getByRole('button', { name: 'Spaltenmenü: Ideenspeicher' }).click();
	await page.getByRole('button', { name: 'Farbe #2470E0' }).click();
	await expect(lane('Ideenspeicher').locator('span[style*="background"]').first()).toBeVisible();

	// Delete a column: its tasks move to the chosen column.
	await lane('Ideenspeicher').getByRole('button', { name: 'Spaltenmenü: Ideenspeicher' }).click();
	await page.getByRole('button', { name: 'Spalte löschen' }).click();
	await page.getByLabel('Aufgaben verschieben nach').selectOption({ label: 'Offen' });
	await page.getByTestId('delete-column-dialog').getByRole('button', { name: 'Löschen' }).click();
	await expect(page.getByTestId('lane-title').filter({ hasText: 'Ideenspeicher' })).toHaveCount(0);
	await expect(lane('Offen').getByTestId('board-card').filter({ hasText: 'Hochbeet planen' })).toBeVisible();
	await setView('Liste');
	await page.setViewportSize({ width: 1280, height: 720 });
});

test('sidebar: favorites, counts, quick add shortcut, notifications', async () => {
	await nav('Heute');
	await page.keyboard.press('q');
	await expect(page.getByTestId('quick-add')).toBeVisible();
	await page.getByLabel('Titel', { exact: true }).fill('Per Kürzel angelegt');
	await page.keyboard.press('Enter');
	// Quick add stays open for the next task; Escape closes it.
	await expect(page.getByTestId('quick-add-added')).toContainText('Per Kürzel angelegt');
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('quick-add')).toHaveCount(0);
	// Added from the Today view without a date: it gets today as due date (Todoist behaviour), so it shows up there.
	await expect(page.getByText('Per Kürzel angelegt')).toBeVisible();
	await nav('Eingang');

	// Favorite (stored on the server per account) shows up in the Favoriten section.
	const item = page.getByTestId('project-item').filter({ hasText: 'Küche' }).first();
	await item.hover();
	await item.getByRole('button', { name: 'Projektmenü: Küche' }).click();
	await page.getByRole('button', { name: 'Zu Favoriten hinzufügen' }).click();
	await expect(page.getByTestId('favorites')).toContainText('Küche');
	await expect(page.getByTestId('project-count').first()).toBeVisible();

	await page.getByTestId('notifications').click();
	await expect(page.getByRole('dialog', { name: 'Benachrichtigungen' })).toContainText('Keine offenen Einladungen');
	await page.keyboard.press('Escape');
});

test('search and saved filter', async () => {
	// Search + saved filter.
	await nav('Suche');
	await page.getByLabel('Suchen in Titeln, Beschreibungen und Projekten').fill('putz');
	await page.locator('main').getByRole('button', { name: 'Suchen', exact: true }).click();
	await expect(page.getByTestId('search-hit').filter({ hasText: 'Putzen' })).toBeVisible();
	await page.getByLabel('Name des Filters').fill('Putzliste');
	await page.getByRole('button', { name: 'Als Filter speichern' }).click();
	await expect(page.getByTestId('saved-filter')).toContainText('Putzliste');
	await page.getByLabel('Suchen in Titeln, Beschreibungen und Projekten').fill('');
	await page.getByRole('button', { name: 'Filter Putzliste anwenden' }).click();
	await expect(page.getByTestId('search-hit').filter({ hasText: 'Putzen' })).toBeVisible();
	await expect(page.getByTestId('search-hit').filter({ hasText: 'Einkaufen' })).toHaveCount(0);
});

test('teams, sharing and visibility', async () => {
	await nav('Teams');
	await page.getByLabel('Neues Team').fill('Familie');
	await page.getByRole('button', { name: 'Team anlegen' }).click();
	await expect(page.getByTestId('team-item')).toContainText('Familie');
	await expect(page.getByTestId('team-member')).toHaveCount(1);
	await expect(page.getByTestId('team-member')).toContainText('Teamadministration');

	await openProject('Haushalt');
	await openShare();
	await expect(page.getByTestId('my-role')).toHaveText('Verwalten');
	await page.getByLabel('Empfänger').selectOption('team');
	await page.getByLabel('Team', { exact: true }).selectOption({ label: 'Familie' });
	await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
	await expect(page.getByTestId('grant')).toContainText('Familie');
	await page.getByTestId('grant-remove').click();
	await page.getByTestId('grant-remove-confirm').getByRole('button', { name: 'Zugriff entziehen' }).click();
	await expect(page.getByTestId('grant')).toHaveCount(0);
});

test('recurrence, reminders, dependencies, milestones and filter changes', async () => {
	await openProject('Küche');
	await setView('Liste');
	const task = page.getByTestId('task-item').filter({ hasText: 'Putzen' });
	// The sidebar adopts the stored planning when it arrives; selecting before that would be overwritten.
	const planningLoaded = page.waitForResponse((r) => /\/v1\/planning\/tasks\/[0-9A-Fa-f-]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
	const detail = await openCard('Putzen');
	await planningLoaded;

	// A recurrence needs a date: refused before any request.
	await detail.getByTestId('side-recurrence-add').click();
	await detail.getByLabel('Häufigkeit der Wiederholung').selectOption('weekly');
	await expect(detail.getByTestId('recurrence-error')).toBeVisible();

	await detail.getByTestId('side-date-add').click();
	await Promise.all([page.waitForResponse(isPlanningPut), detail.getByLabel('Fällig', { exact: true }).fill(localToday(22))]);
	// A number field reports its change when it is left (as a person tabs on); fill() alone does not.
	await detail.getByLabel('Alle … Wochen').fill('2');
	await Promise.all([page.waitForResponse(isPlanningPut), detail.getByLabel('Alle … Wochen').press('Tab')]);
	await detail.getByTestId('side-reminders-add').click();
	await detail.getByLabel('Neue Erinnerung').fill(localToday(21));
	const [saved] = await Promise.all([
		page.waitForResponse(isPlanningPut),
		detail.getByTestId('side-reminders').getByRole('button', { name: 'Erinnerung hinzufügen', exact: true }).last().click()
	]);
	expect(saved.status(), await saved.text()).toBe(200);
	await expect(detail.getByTestId('reminder')).toHaveCount(1);
	await closeCard();
	// The list shows the compact planning summary delivered with the task list.
	await expect(task.getByTestId('task-chips')).toContainText('Wiederholt sich');
	await expect(task.getByTestId('task-chips')).toContainText('Erinnerungen: 1');

	await page.reload();
	await openProject('Küche');
	const again = await openCard('Putzen');
	await again.getByTestId('side-recurrence-add').click();
	await expect(again.getByLabel('Häufigkeit der Wiederholung')).toHaveValue('weekly');
	await expect(again.getByLabel('Alle … Wochen')).toHaveValue('2');
	await expect(again.getByTestId('reminder')).toHaveCount(1);

	// Dependencies: Putzen needs Einkaufen; the reverse direction would be a cycle.
	await again.getByTestId('side-dependencies-add').click();
	await again.getByLabel('Voraussetzung wählen').selectOption({ label: 'Einkaufen' });
	await again.getByRole('button', { name: 'Voraussetzung hinzufügen' }).click();
	await expect(again.getByTestId('dependency')).toContainText('Einkaufen');
	await closeCard();
	const shop = await openCard('Einkaufen');
	await shop.getByTestId('side-dependencies-add').click();
	await shop.getByLabel('Voraussetzung wählen').selectOption({ label: 'Putzen' });
	await shop.getByRole('button', { name: 'Voraussetzung hinzufügen' }).click();
	await expect(page.getByTestId('notice')).toContainText('Kreis');
	await expect(shop.getByTestId('dependency')).toHaveCount(0);
	await closeCard();

	// Milestone with a task and progress.
	await page.getByTestId('project-more').click();
	await page.getByTestId('milestones-open').click();
	await page.getByLabel('Neuer Meilenstein').fill('Frühjahrsputz');
	await page.getByRole('button', { name: 'Meilenstein anlegen' }).click();
	const ms = page.getByTestId('milestone').filter({ hasText: 'Frühjahrsputz' });
	await expect(ms).toBeVisible();
	await ms.getByLabel('Aufgabe zuordnen').selectOption({ label: 'Putzen' });
	await ms.getByRole('button', { name: 'Zuordnen' }).click();
	await expect(ms.getByTestId('milestone-task')).toContainText('Putzen');
	await expect(ms.getByTestId('milestone-progress')).toHaveText('0 von 1 erledigt');

	// Saved filter: rename, then overwrite with the current search.
	await nav('Suche');
	await page.getByRole('button', { name: 'Filter Putzliste umbenennen' }).click();
	await page.getByLabel('Filter Putzliste umbenennen').fill('Putzplan');
	await page.getByTestId('saved-filter').getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByTestId('saved-filter')).toContainText('Putzplan');
	await page.getByLabel('Suchen in Titeln, Beschreibungen und Projekten').fill('Einkauf');
	// Applying before the overwrite is stored would run the old criteria.
	await Promise.all([
		page.waitForResponse((r) => /\/v1\/filters\//.test(r.url()) && r.request().method() === 'PATCH' && r.ok()),
		page.getByRole('button', { name: 'Filter Putzplan mit der aktuellen Suche überschreiben' }).click()
	]);
	await page.getByLabel('Suchen in Titeln, Beschreibungen und Projekten').fill('');
	await page.getByRole('button', { name: 'Filter Putzplan anwenden' }).click();
	await expect(page.getByTestId('search-hit').filter({ hasText: 'Einkaufen' })).toBeVisible();
	await expect(page.getByTestId('search-hit').filter({ hasText: 'Putzen' })).toHaveCount(0);
});

test('invited person: directory search, team invitation name, author and actor names', async () => {
	const invitation = await page.request.post('/v1/invitations', {
		data: {},
		headers: { 'Content-Type': 'application/json' }
	});
	expect(invitation.ok(), await invitation.text()).toBeTruthy();
	const { token } = (await invitation.json()) as { token: string };

	const guestCtx = await page.context().browser()!.newContext();
	try {
		const guest = await guestCtx.newPage();
		const cdp = await guestCtx.newCDPSession(guest);
		await cdp.send('WebAuthn.enable');
		await cdp.send('WebAuthn.addVirtualAuthenticator', {
			options: {
				protocol: 'ctap2',
				transport: 'internal',
				hasResidentKey: true,
				hasUserVerification: true,
				isUserVerified: true,
				automaticPresenceSimulation: true
			}
		});
		await guest.goto(`/setup?token=${token}`);
		await guest.getByLabel('Anzeigename').fill('Berta Beispiel');
		await guest.getByRole('button', { name: 'Passkey erstellen' }).click();
		await expect(guest.getByTestId('account-menu')).toBeVisible();

		const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;

		// First contact: there is no global directory, so the search finds nobody and the account ID is used.
		await nav('Teams');
		await page.getByTestId('team-item').filter({ hasText: 'Familie' }).click();
		await page.getByLabel('Person suchen (Name)').fill('Bert');
		await expect(page.getByText('Niemand gefunden.')).toBeVisible();
		await page.getByLabel('Konto-ID der Person').fill(guestID);
		await page.getByRole('button', { name: 'Einladen' }).click();
		const row = page.getByTestId('team-member').filter({ hasText: 'Berta Beispiel' });
		await expect(row).toContainText('Einladung offen');

		// The invitee sees the team name, not just an ID. Since UX step 3 the invitations are in Einstellungen › Teams (marked
		// there and on the avatar); wait for the live refresh to bring the invitation (dot on the bell or on the avatar) first.
		await expect(guest.getByTestId('notifications-dot').or(guest.getByTestId('account-invitations-dot'))).toBeVisible();
		await guest.getByTestId('account-menu').click();
		await expect(guest.getByTestId('settings-teams-invitations')).toBeVisible();
		await guest.getByTestId('settings-link-teams').click();
		await expect(guest.getByTestId('team-invitation')).toContainText('Einladung zum Team Familie');

		// Now a relation exists: she is found by name and can be shared a project with.
		await openProject('Haushalt');
		await setView('Liste');
		await page.getByLabel('Neue Aufgabe, Enter zum Anlegen').fill('Wochenplan');
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('task-item').filter({ hasText: 'Wochenplan' })).toBeVisible();
		await openShare();
		await page.getByLabel('Person suchen (Name)').fill('Berta');
		await page.getByTestId('person-results').getByRole('button', { name: 'Berta Beispiel' }).click();
		await page.getByLabel('Rolle', { exact: true }).selectOption('comment');
		await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
		await expect(page.getByTestId('grant')).toHaveCount(1);

		await guest.reload();
		// Shared projects carry the owner's name in the sidebar row ("Mit mir geteilt").
		await guest.getByTestId('project-item').getByRole('button', { name: /^Haushalt/ }).first().click();
		const guestTask = await openCard('Wochenplan', guest);
		await guestTask.getByLabel('Kommentar schreiben').fill('Hallo vom Gast');
		await guestTask.getByRole('button', { name: 'Kommentieren' }).click();
		await expect(guestTask.getByTestId('comment')).toContainText('Hallo vom Gast');

		// The admin sees the author's name on the comment and the actor's name in the activity (Verlauf).
		await setView('Liste');
		const mine = await openCard('Wochenplan');
		await expect(mine.getByTestId('comment-author')).toHaveText('Berta Beispiel');
		await mine.getByRole('tab', { name: 'Verlauf' }).click();
		await expect(mine.getByTestId('activity-actor').filter({ hasText: 'Berta Beispiel' }).first()).toBeVisible();
		await expect(mine.getByTestId('activity-actor').filter({ hasText: 'Test Admin' }).first()).toBeVisible();
		await closeCard();
	} finally {
		await guestCtx.close();
	}
});

/** Drag a sidebar project row; `at` is the vertical position inside the target row (0 top, 1 bottom). */
async function dragProject(source: Locator, target: Locator, at: number) {
	const from = source.locator('> div').first();
	const to = target.locator('> div').first();
	await from.scrollIntoViewIfNeeded();
	const a = (await from.boundingBox())!;
	const b = (await to.boundingBox())!;
	await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
	await page.mouse.down();
	await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 3 });
	await page.mouse.move(b.x + b.width / 2, b.y + b.height * at, { steps: 12 });
	await page.mouse.up();
}
const sidebarItem = (name: string) => page.getByTestId('project-item').filter({ has: page.getByRole('button', { name, exact: true }) }).last();
const rootOrder = async () =>
	page.evaluate(async () => {
		const all = (await (await fetch('/v1/projects')).json()) as { name: string; parentID?: string; position?: number; createdAt: string; id: string }[];
		return all
			.filter((p) => !p.parentID)
			.sort((x, y) => (x.position ?? 1e9) - (y.position ?? 1e9) || x.createdAt.localeCompare(y.createdAt))
			.map((p) => p.name);
	});
const apiProjects = () =>
	page.evaluate(async () => (await (await fetch('/v1/projects')).json()) as { id: string; name: string; parentID?: string; description?: string; color?: string; version: number; isFavorite?: boolean }[]);
const projectID = async (name: string) => (await apiProjects()).find((p) => p.name === name)!.id;

test('project state on the server: legacy import, favorites, description, colour, display options', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	// Favourite set in an earlier test lives on the server and survives a reload without any local state.
	await page.evaluate(() => localStorage.removeItem('todo.favorites'));
	await page.reload();
	await expect(page.getByTestId('favorites')).toContainText('Küche');
	const favs = await page.evaluate(async () => (await (await fetch('/v1/me/favorites')).json()) as { items: { projectID: string }[] });
	expect(favs.items).toHaveLength(1);

	// One-time import of the former device-local values (the account has no favourites and no description yet).
	await page.evaluate(async () => {
		for (const f of (await (await fetch('/v1/me/favorites')).json()).items) await fetch(`/v1/me/favorites/${f.projectID}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
	});
	const haushalt = await projectID('Haushalt');
	const garten = await page.evaluate(async (parentID) => {
		const r = await fetch('/v1/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Garten', parentID }) });
		return ((await r.json()) as { id: string }).id;
	}, haushalt);
	await page.evaluate(
		([h, g]) => {
			localStorage.setItem('todo.favorites', JSON.stringify([h, 'not-a-project']));
			localStorage.setItem('todo.projectDescriptions', JSON.stringify({ [g]: 'Beete, Hecke und Rasen' }));
			localStorage.setItem('todo.projectDisplay', JSON.stringify({ [g]: { view: 'board', sort: 'title', grouping: 'none', showDone: false } }));
		},
		[haushalt, garten]
	);
	await page.reload();
	await expect(page.getByTestId('favorites')).toContainText('Haushalt');
	await expect.poll(() => page.evaluate(() => ['todo.favorites', 'todo.projectDescriptions', 'todo.projectDisplay'].map((k) => localStorage.getItem(k)))).toEqual([null, null, null]);
	expect((await apiProjects()).find((p) => p.name === 'Garten')!.description).toBe('Beete, Hecke und Rasen');
	const gp = await page.evaluate(async (id) => (await fetch(`/v1/me/project-prefs/${id}`)).json(), garten);
	expect(gp).toMatchObject({ view: 'board', sort: 'title', grouping: 'none', showCompleted: false });
	await openProject('Garten');
	await expect(await openDescription()).toHaveValue('Beete, Hecke und Rasen');
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('board')).toBeVisible();

	// Description: from the project menu, saved through PATCH, survives a reload.
	await openProject('Küche');
	const description = async () => (await apiProjects()).find((p) => p.name === 'Küche')!.description ?? '';
	const describe = async (text: string) => {
		await (await openDescription()).fill(text);
		await page.getByTestId('project-description-save').click();
		await expect(page.getByTestId('project-description-dialog')).toHaveCount(0);
		await expect.poll(description).toBe(text);
	};
	await describe('Alles rund um die Küche');
	await page.reload();
	await openProject('Küche');
	await expect(await openDescription()).toHaveValue('Alles rund um die Küche');
	await page.keyboard.press('Escape');
	await describe('');
	await describe('Alles rund um die Küche');

	// Colour picker replaces the ID-derived colour.
	await page.getByTestId('project-more').click();
	await page.getByTestId('project-color-open').click();
	await page.getByRole('button', { name: 'Farbe Blau' }).click();
	await expect.poll(async () => (await apiProjects()).find((p) => p.name === 'Küche')!.color).toBe('#2470E0');
	await expect(page.getByTestId('project-item').filter({ hasText: 'Küche' }).last().locator('[style*="color"]').first()).toHaveAttribute('style', /rgb\(36, 112, 224\)|#2470e0/i);
	await page.getByTestId('project-more').click();
	await page.getByTestId('project-color-open').click();
	await page.getByTestId('color-auto').click();
	await expect.poll(async () => (await apiProjects()).find((p) => p.name === 'Küche')!.color ?? '').toBe('');

	// Display options per project and account; a concurrent write from another device does not lose the change.
	const kitchen = await projectID('Küche');
	await setView('Board');
	await expect(page.getByTestId('board')).toBeVisible();
	await expect.poll(async () => (await page.evaluate(async (id) => (await fetch(`/v1/me/project-prefs/${id}`)).json(), kitchen)).view).toBe('board');
	await page.reload();
	await openProject('Küche');
	await expect(page.getByTestId('board')).toBeVisible();
	const before = await page.evaluate(async (id) => (await fetch(`/v1/me/project-prefs/${id}`)).json(), kitchen);
	await page.evaluate(async ([id, rev]) => {
		await fetch(`/v1/me/project-prefs/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: rev, sort: 'priority' }) });
	}, [kitchen, before.revision] as const);
	await setView('Liste'); // the page still holds the old revision -> conflict -> retry with the fresh one
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect.poll(async () => page.evaluate(async (id) => (await fetch(`/v1/me/project-prefs/${id}`)).json(), kitchen)).toMatchObject({ view: 'list', sort: 'priority', revision: before.revision + 2 });
	await openDisplay(page);
	await page.getByTestId('show-done').uncheck();
	await page.keyboard.press('Escape');
	await expect.poll(async () => (await page.evaluate(async (id) => (await fetch(`/v1/me/project-prefs/${id}`)).json(), kitchen)).showCompleted).toBe(false);
	expect(await page.evaluate(() => localStorage.getItem('todo.projectDisplay'))).toBeNull();
	await openDisplay(page);
	await page.getByTestId('show-done').check();
	await page.keyboard.press('Escape');
});

test('sidebar order: drag and drop, move under a parent, menu alternatives, cycle error', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	for (const name of ['Alpha', 'Beta', 'Gamma']) {
		await page.getByTestId('add-project').click();
		await page.getByLabel('Neues Projekt').fill(name);
		await page.getByRole('button', { name: 'Projekt anlegen' }).click();
		await expect(sidebarItem(name)).toBeVisible();
	}
	// Projects created within one second have no defined mutual order yet: pin it through the position API.
	await page.evaluate(async () => {
		const all = (await (await fetch('/v1/projects')).json()) as { id: string; name: string }[];
		const root = (n: string) => all.find((p) => p.name === n)!.id;
		for (const [i, n] of ['Alpha', 'Beta', 'Gamma'].entries()) {
			await fetch(`/v1/projects/${root(n)}/position`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index: 100 + i }) });
		}
	});
	await page.reload();
	const roots = async () => (await rootOrder()).filter((n) => ['Alpha', 'Beta', 'Gamma'].includes(n));
	expect(await roots()).toEqual(['Alpha', 'Beta', 'Gamma']);

	// Drop on the upper edge of Alpha: Gamma becomes the first of the three.
	await dragProject(sidebarItem('Gamma'), sidebarItem('Alpha'), 0.12);
	await expect.poll(roots).toEqual(['Gamma', 'Alpha', 'Beta']);
	const names = () => page.getByTestId('project-item').evaluateAll((els) => els.map((e) => e.querySelector('span.truncate')?.textContent ?? ''));
	await expect.poll(async () => (await names()).filter((n) => ['Alpha', 'Beta', 'Gamma'].includes(n))).toEqual(['Gamma', 'Alpha', 'Beta']);

	// The order persists across a reload (server side, per account).
	await page.reload();
	await expect.poll(async () => (await names()).filter((n) => ['Alpha', 'Beta', 'Gamma'].includes(n))).toEqual(['Gamma', 'Alpha', 'Beta']);

	// Menu alternative: move down one place.
	const open = async (n: string) => {
		await sidebarItem(n).hover();
		await sidebarItem(n).getByRole('button', { name: `Projektmenü: ${n}` }).click();
	};
	await open('Gamma');
	await page.getByTestId('project-move-down').click();
	await expect.poll(roots).toEqual(['Alpha', 'Gamma', 'Beta']);

	// Drop in the middle of a row: Beta becomes a sub-project of Alpha (manage right of the owner).
	await dragProject(sidebarItem('Beta'), sidebarItem('Alpha'), 0.5);
	await expect.poll(async () => (await apiProjects()).find((p) => p.name === 'Beta')!.parentID).toBe(await projectID('Alpha'));
	await expect(sidebarItem('Alpha').getByRole('button', { name: 'Beta', exact: true })).toBeVisible();

	// Menu alternative "Verschieben nach …": back to the top level, then under Gamma.
	await open('Beta');
	await page.getByTestId('project-move-to').click();
	await page.getByLabel('Verschieben nach').selectOption({ label: 'Gamma' });
	await expect.poll(async () => (await apiProjects()).find((p) => p.name === 'Beta')!.parentID).toBe(await projectID('Gamma'));

	// A drop the client cannot see as a cycle but the server rejects (tree changed on another device): 422 message.
	const alpha = await apiProjects().then((l) => l.find((p) => p.name === 'Alpha')!);
	const betaID = await projectID('Beta');
	// Keep the sidebar stale on purpose: a live refresh between the PATCH and the drop would show the real tree and the client would refuse the drop itself.
	const frozen = (url: URL) => url.pathname === '/v1/projects' || url.pathname === '/v1/sync/wait' || url.pathname === '/v1/sync/head';
	await page.route(frozen, (route) => route.abort());
	await page.evaluate(async ([id, ver, parent]) => {
		await fetch(`/v1/projects/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: ver, parentID: parent }) });
	}, [alpha.id, alpha.version, betaID] as const);
	// Stale UI: Gamma and Alpha are still roots here. Dropping Gamma into Alpha would make Gamma its own descendant.
	await dragProject(sidebarItem('Gamma'), sidebarItem('Alpha'), 0.5);
	await expect(page.getByTestId('notice')).toContainText('nicht in sich selbst');
	// Stop the aborting first: while /v1/projects and the live poll fail, every refresh rebuilds the banner and the click never finds a stable button.
	await page.unroute(frozen);
	await page.getByTestId('notice').getByRole('button', { name: 'Schließen' }).click({ timeout: 5000 }).catch(() => undefined);
});

test('project chat tab (replaces the comment dialog)', async () => {
	await openProject('Haushalt');
	await openView(page, 'chat');
	await expect(page).toHaveURL(/\/chat$/);
	await expect(page.getByTestId('chat-empty')).toContainText('Noch keine Nachrichten in diesem Projekt');
	await page.getByTestId('chat-input').fill('Wochenplan bitte bis Freitag');
	await page.getByTestId('chat-input').press('Enter');
	const c = page.getByTestId('chat-message').filter({ hasText: 'Wochenplan bitte bis Freitag' });
	await expect(c).toBeVisible();
	await expect(c.getByTestId('chat-author')).toContainText('Du');

	// A second account with the comment role reads the project chat but may not write there (writing starts at "Bearbeiten").
	const invitation = await page.request.post('/v1/invitations', { data: {}, headers: { 'Content-Type': 'application/json' } });
	const { token } = (await invitation.json()) as { token: string };
	const guestCtx = await page.context().browser()!.newContext();
	try {
		const guest = await guestCtx.newPage();
		const cdp = await guestCtx.newCDPSession(guest);
		await cdp.send('WebAuthn.enable');
		await cdp.send('WebAuthn.addVirtualAuthenticator', {
			options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
		});
		await guest.goto(`/setup?token=${token}`);
		await guest.getByLabel('Anzeigename').fill('Carla Gast');
		await guest.getByRole('button', { name: 'Passkey erstellen' }).click();
		await expect(guest.getByTestId('account-menu')).toBeVisible();
		const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;
		const grant = await page.request.put(`/v1/projects/${await projectID('Haushalt')}/grants`, {
			data: { principalType: 'person', principalID: guestID, role: 'comment' },
			headers: { 'Content-Type': 'application/json' }
		});
		expect(grant.ok(), await grant.text()).toBeTruthy();
		await guest.reload();
		await guest.getByTestId('project-item').getByRole('button', { name: /^Haushalt/ }).first().click();
		await openView(guest, 'chat');
		await expect(guest.getByTestId('chat-message').first().getByTestId('chat-author')).toContainText('Test Admin');
		await expect(guest.getByTestId('chat-hint')).toContainText('Im Projekt-Chat liest du mit');
		await expect(guest.getByTestId('chat-input')).toHaveCount(0);
	} finally {
		await guestCtx.close();
	}
});

/** Drives the infinite list until more than one page (30) is shown: scroll to the end, click "more" when it is offered. */
async function loadFeedPastFirstPage() {
	const feed = page.getByTestId('feed-item');
	await expect(async () => {
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		const more = page.getByTestId('feed-more');
		// The observer may load the page first and remove the button; a short click timeout keeps the loop from waiting on it.
		if (await more.isVisible()) await more.click({ timeout: 1_000 }).catch(() => undefined);
		expect(await feed.count()).toBeGreaterThan(30);
	}).toPass({ timeout: 20_000 });
}

test('activity page: infinite list, project filter, labels', async () => {
	await openProject('Küche');
	// 35 more events in the kitchen project so that a second page is needed (page size 30).
	await page.evaluate(async (id) => {
		for (let i = 0; i < 35; i++) {
			await fetch('/v1/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectID: id, title: `Feed ${i}` }) });
		}
	}, await projectID('Küche'));
	await nav('Aktivität');
	const feed = page.getByTestId('feed-item');
	await expect(feed.first()).toBeVisible();
	await expect(feed.first().getByTestId('feed-label')).toHaveText('Aufgabe angelegt');
	await expect(feed.first().getByTestId('feed-actor')).toHaveText('Du');
	// Scrolling to the end loads the following pages through the cursor. Wait on observable state (item count / end marker),
	// not on timing: the IntersectionObserver may not fire in every engine, so the visible "more" button is the fallback.
	await loadFeedPastFirstPage();
	await expect(page.getByTestId('feed-end')).toBeVisible({ timeout: 15_000 });
	// Project comment events carry their own German label; unknown kinds fall back, never crash.
	await expect(page.getByTestId('feed-item').filter({ hasText: 'Projektkommentar hinzugefügt' }).first()).toBeVisible();
	// Filter by project.
	// Wait for the filtered request itself; a bare count > 0 could still see the unfiltered list before the reset.
	await Promise.all([
		page.waitForResponse((r) => new URL(r.url()).pathname === '/v1/activity' && r.url().includes('projectID=') && r.ok()),
		page.getByTestId('activity-filter').selectOption({ label: 'Haushalt' })
	]);
	await expect(async () => {
		expect(await feed.count()).toBeGreaterThan(0);
		const projects = await feed.evaluateAll((els) => [...new Set(els.map((e) => e.querySelector('[data-testid="feed-project"]')?.textContent?.trim()))]);
		expect(projects).toEqual(['in Haushalt']);
	}).toPass({ timeout: 15_000 });
	await Promise.all([
		page.waitForResponse((r) => new URL(r.url()).pathname === '/v1/activity' && !r.url().includes('projectID=') && r.ok()),
		page.getByTestId('activity-filter').selectOption({ label: 'Alle Projekte' })
	]);
	await loadFeedPastFirstPage();
});

test('agents page: pairing, device list with binding and active run, job list with state filter', async () => {
	await nav('Agenten');
	await expect(page.getByText('Noch kein Gerät gekoppelt.')).toBeVisible();
	await page.getByLabel('Bezeichnung des Geräts').fill('Mac Studio');
	await page.getByRole('button', { name: 'Code erzeugen' }).click();
	const code = (await page.getByTestId('pairing-code').locator('code').innerText()).trim();
	const device = page.getByTestId('device').filter({ hasText: 'Mac Studio' });
	await expect(device.getByTestId('device-status')).toHaveText('Wartet auf Kopplung');
	await expect(page.getByText('Keine Aufträge.')).toBeVisible();

	// The runner redeems the code (no session), the owner binds a project and releases a job.
	const origin = new URL(page.url()).origin;
	const paired = await page.request.post('/v1/runner/pair', { data: { code }, headers: { 'Content-Type': 'application/json', Origin: origin } });
	expect(paired.ok(), await paired.text()).toBeTruthy();
	const { deviceID } = (await paired.json()) as { deviceID: string };
	const kitchen = (await apiProjects()).find((p) => p.name === 'Küche')!;
	const bound = await page.request.post('/v1/agents/bindings', {
		data: { projectID: kitchen.id, deviceID, repositoryKey: crypto.randomUUID(), label: 'todo-repo' },
		headers: { 'Content-Type': 'application/json', Origin: origin }
	});
	expect(bound.ok(), await bound.text()).toBeTruthy();
	const bindingID = ((await bound.json()) as { id: string }).id;
	const tasks = (await (await page.request.get(`/v1/tasks?projectID=${kitchen.id}`)).json()) as { id: string; title: string; version: number }[];
	const job = await page.request.post('/v1/agents/jobs', {
		data: { id: crypto.randomUUID(), taskID: tasks[0].id, bindingID, taskRevision: tasks[0].version, mode: 'clarify', scope: 'Offene Fragen klären' },
		headers: { 'Content-Type': 'application/json', Origin: origin }
	});
	expect(job.ok(), await job.text()).toBeTruthy();

	await page.getByTestId('settings-section-agenten').getByRole('button', { name: 'Aktualisieren' }).click();
	await expect(device.getByTestId('device-status')).toHaveText('Gekoppelt');
	await expect(device.getByTestId('binding')).toContainText('Küche');
	await expect(device.getByTestId('binding')).toContainText('todo-repo');
	await expect(device.getByTestId('device-active')).toHaveText('Aktive Läufe: 0');
	const row = page.getByTestId('job').first();
	await expect(row.getByTestId('job-state')).toHaveText('Wartet');
	await expect(row).toContainText('Küche');
	await page.getByTestId('job-filter').selectOption({ label: 'Erfolgreich' });
	await expect(page.getByText('Keine Aufträge.')).toBeVisible();
	await page.getByTestId('job-filter').selectOption({ label: 'Wartet' });
	await expect(page.getByTestId('job')).toHaveCount(1);
	// the feed shows the release event with its German label
	await nav('Aktivität');
	await expect(page.getByTestId('feed-item').filter({ hasText: 'Auftrag für den Runner freigegeben' }).first()).toBeVisible();
});

test('command center: kanban, list, questions, reviews, updates, project scope, brief and columns', async () => {
	const SHOTS = process.env.CC_SHOTS;
	const origin = new URL(page.url()).origin;
	const headers = { 'Content-Type': 'application/json', Origin: origin };
	const post = async <T = unknown>(path: string, data: unknown): Promise<T> => {
		const r = await page.request.post(path, { data, headers });
		expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
		return (await r.json()) as T;
	};
	const put = async (path: string, data: unknown) => {
		const r = await page.request.put(path, { data, headers });
		expect(r.ok(), `${path}: ${await r.text()}`).toBeTruthy();
	};
	const noOverflow = async (label: string) => {
		const w = await page.evaluate(() => ({
			doc: document.documentElement.scrollWidth,
			inner: window.innerWidth,
			// The widest elements that stick out without a scrolling ancestor, so a failure names its cause.
			wide: [...document.body.querySelectorAll('*')]
				.filter((e) => {
					if (e.getBoundingClientRect().right <= window.innerWidth + 1) return false;
					for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
					return true;
				})
				.map((e) => `${e.tagName.toLowerCase()} ${e.getAttribute('data-testid') ?? e.getAttribute('class')?.slice(0, 80)} ${Math.round(e.getBoundingClientRect().right)}`)
				.slice(0, 8)
		}));
		if (w.doc > w.inner) console.log(await page.evaluate(() => [...document.querySelectorAll('[data-testid=command-center], [data-testid=command-center] > *, #cc-panel, [data-testid=cc-board], [role=tablist]')].map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute('data-testid') ?? e.id ?? e.tagName} ${Math.round(r.left)}-${Math.round(r.right)} sw=${e.scrollWidth}`; }).join(' | ')));
		expect(w.doc, `${label}: page overflows ${w.wide.join(' | ')}`).toBeLessThanOrEqual(w.inner);
	};

	// ---- data the way an agent (or the user) would create it through the API ------------------------------------
	const project = await post<{ id: string }>('/v1/projects', { name: 'Agentenlauf', parentID: null });
	const mk = (title: string) => post<{ id: string; version: number }>('/v1/tasks', { projectID: project.id, title });
	const [login, db, guide, notes, docs, legacy] = [
		await mk('Login-Seite bauen'),
		await mk('Datenbank wählen'),
		await mk('Anleitung schreiben'),
		await mk('Release-Notes'),
		await mk('Doku prüfen'),
		await mk('Altlasten entfernen')
	];
	await post(`/v1/tasks/${login.id}/claim`, { agentName: 'Claude Code' });
	await post(`/v1/tasks/${login.id}/progress-notes`, { note: 'Grundgerüst steht, Passkey-Button fehlt noch', percent: 40 });
	await post(`/v1/tasks/${db.id}/questions`, { prompt: 'Welche Datenbank soll das Projekt nutzen?', options: ['MariaDB', 'SQLite'], blocking: true, agentName: 'Claude Code' });
	await post(`/v1/tasks/${guide.id}/questions`, { prompt: 'Für wen ist die Anleitung gedacht?', agentName: 'Claude Code' });
	await post(`/v1/tasks/${notes.id}/review`, { harmless: true, summary: 'Entwurf der Release-Notes ist fertig', agentName: 'Claude Code' });
	await post(`/v1/tasks/${docs.id}/review`, { harmless: true, summary: 'Doku ist durchgesehen', agentName: 'Claude Code' });
	await put(`/v1/tasks/${legacy.id}/structure`, { blockedReason: 'Wartet auf Freigabe des Teams' });
	// A build screenshot on the running card (result attachment + build registration).
	const png = Array.from(PNG_1X1);
	const sha = (await import('node:crypto')).createHash('sha256').update(PNG_1X1).digest('hex');
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID: login.id, filename: 'login.png', role: 'result', mediaType: 'image/png', size: PNG_1X1.length, checksum: sha
	});
	const up = await page.evaluate(async ({ cap, png }) => {
		const r = await fetch(cap.uploadURL, { method: 'PUT', credentials: 'omit', headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, body: new Uint8Array(png) });
		return r.status;
	}, { cap, png });
	expect(up).toBeLessThan(300);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	await post('/v1/builds', { attachmentID: cap.attachmentID, buildID: 'build-17', label: 'Build 17', platform: 'web' });

	// ---- project overview: kanban is the default ---------------------------------------------------------------------
	await page.setViewportSize({ width: 1360, height: 860 });
	await page.reload();
	// The command center lives on the project's overview tab; the account-wide page became the start page (6D4BB1C9).
	const overview = async () => {
		await openProject('Agentenlauf');
		await openView(page, 'overview');
	};
	await overview();
	await expect(page.getByTestId('cc-board')).toBeVisible();
	await expect(page.getByTestId('cc-lane')).toHaveCount(6);
	const lane = (k: string) => page.getByTestId('cc-lane').and(page.locator(`[data-lane="${k}"]`));
	const cardIn = (k: string, title: string) => lane(k).getByTestId('oc-card').filter({ hasText: title });
	await expect(lane('running').getByTestId('cc-lane-count')).toHaveText('1');
	await expect(lane('question').getByTestId('cc-lane-count')).toHaveText('2');
	await expect(lane('review').getByTestId('cc-lane-count')).toHaveText('2');
	// other projects of this serial run can contain blocked cards (dependencies), so only ours is checked

	const running = cardIn('running', 'Login-Seite bauen');
	await expect(running.getByTestId('oc-progress')).toContainText('40 %');
	await expect(running.getByTestId('oc-progress')).toContainText('Meldung des Agenten');
	await expect(running.getByTestId('oc-agent')).toContainText('Claude Code');
	await expect(running.getByTestId('oc-latest')).toContainText('Passkey-Button fehlt noch');
	const shot = running.getByTestId('oc-builds').getByRole('img');
	await expect(shot).toBeVisible();
	await expect.poll(() => shot.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
	// A tap on the thumbnail opens the in-app viewer, not a new browser tab (card 992DDF0D).
	await running.getByTestId('oc-build').first().click();
	await expect(page.getByTestId('file-viewer')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('file-viewer')).toHaveCount(0);
	await expect(cardIn('blocked', 'Altlasten entfernen').getByTestId('oc-blocked')).toContainText('Wartet auf Freigabe des Teams');
	// sidebar mark at "Für dich" (card 24F7DABC; "Überblick" no longer repeats it): 2 questions + 2 reviews
	await expect(page.getByRole('button', { name: /^Für dich 4 warten auf dich/ })).toBeVisible();

	if (SHOTS) {
		await page.screenshot({ path: `${SHOTS}/ueberblick-kanban.png` });
		// Real dark mode through the stored choice (pre-paint script), then back to the default.
		await page.evaluate(() => localStorage.setItem('todo.theme', 'dark'));
		await page.reload();
		await overview();
		await expect(page.getByTestId('cc-board')).toBeVisible();
		await expect(page.locator('html')).toHaveClass(/dark/);
		await waitForStableVisuals(page);
		await page.screenshot({ path: `${SHOTS}/ueberblick-kanban-dunkel.png` });
		await page.evaluate(() => localStorage.removeItem('todo.theme'));
		await page.reload();
		await overview();
	}

	// ---- all open questions: answer one with an option button ------------------------------------------------------
	await page.getByTestId('cc-section-decide').click();
	await expect(page.getByTestId('cc-count-decide')).toHaveText(/\d+/);
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/ueberblick-fragen.png` });
	const dbQuestion = await bringUp(page, { hasText: 'Welche Datenbank' });
	await expect(dbQuestion).toContainText('Agentenlauf · Datenbank wählen');
	const dbAnswered = page.waitForResponse((r) => r.url().includes('/answer'), SENT);
	await dbQuestion.getByRole('button', { name: 'SQLite' }).click();
	await expect(dbQuestion).toHaveCount(0);
	await dbAnswered;
	const answered = (await (await page.request.get(`/v1/questions?projectID=${project.id}&state=answered`)).json()) as { prompt: string; answer: string }[];
	expect(answered.map((q) => q.answer)).toEqual(['SQLite']);

	// ---- free-text answer directly on the card -------------------------------------------------------------------------
	await page.getByTestId('cc-section-board').click();
	// A board card only says that something waits; answering happens in the card (or the stack), card 8D7100AF.
	await expect(cardIn('question', 'Anleitung schreiben').getByTestId('question-answer')).toHaveCount(0);
	await cardIn('question', 'Anleitung schreiben').getByTestId('oc-question-waits').click();
	const guideCard = page.getByTestId('card-dialog');
	await expect(guideCard.getByTestId('question-option')).toHaveCount(0);
	await expect(guideCard.getByTestId('question-send')).toBeDisabled();
	await guideCard.getByTestId('question-answer').fill('Für neue Teammitglieder');
	await guideCard.getByTestId('question-send').click();
	await expect(guideCard.getByTestId('question-answered')).toHaveText('Für neue Teammitglieder');
	await page.keyboard.press('Escape');
	await expect(guideCard).toHaveCount(0);
	await expect(lane('question').getByTestId('oc-card')).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Für dich 2 warten auf dich/ })).toBeVisible();
	const answers = (await (await page.request.get(`/v1/questions?projectID=${project.id}&state=answered`)).json()) as { answer: string }[];
	expect(answers.map((q) => q.answer).sort()).toEqual(['Für neue Teammitglieder', 'SQLite']);

	// ---- review: changes need a note, the decision moves the card -----------------------------------------------------
	await cardIn('review', 'Release-Notes').getByTestId('oc-review-waits').click();
	const notesCard = page.getByTestId('card-dialog');
	await notesCard.getByTestId('review-changes').click();
	await expect(notesCard.getByRole('alert')).toContainText('Bitte beschreibe');
	await notesCard.getByTestId('review-note').fill('Bitte die Breaking Changes nach oben');
	await notesCard.getByTestId('review-changes').click();
	await page.keyboard.press('Escape');
	await expect(notesCard).toHaveCount(0);
	await expect(lane('review').getByTestId('oc-card').filter({ hasText: 'Release-Notes' })).toHaveCount(0);
	await expect(cardIn('running', 'Release-Notes')).toBeVisible();
	const reviews = (await (await page.request.get(`/v1/reviews?projectID=${project.id}&state=all`)).json()) as { state: string; decisionNote?: string }[];
	expect(reviews.find((r) => r.state === 'changes_requested')?.decisionNote).toBe('Bitte die Breaking Changes nach oben');

	// accept from the decision stack
	await page.getByTestId('cc-section-decide').click();
	const docsReview = await bringUp(page, { hasText: 'Doku prüfen' });
	await expect(docsReview).toHaveAttribute('data-kind', 'review');
	const docsAccepted = page.waitForResponse((r) => r.url().includes('/review/decision'), SENT);
	await docsReview.getByTestId('decision-yes').click();
	await expect(docsReview).toHaveCount(0);
	await docsAccepted;
	await page.getByTestId('cc-section-board').click();
	await expect(cardIn('done', 'Doku prüfen')).toBeVisible();
	await expect(cardIn('done', 'Doku prüfen').getByTestId('oc-progress')).toContainText('100 %');

	// ---- list view, remembered across reloads --------------------------------------------------------------------------
	await page.getByTestId('cc-view-list').click();
	await expect(page.getByTestId('cc-list')).toBeVisible();
	await expect(page.getByTestId('cc-total')).toContainText('Einträge');
	await page.reload();
	await overview();
	await expect(page.getByTestId('cc-view-list')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('cc-list')).toBeVisible();
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/ueberblick-liste.png` });
	await page.getByTestId('cc-filter-lane').selectOption({ label: 'Blockiert' });
	const blockedCard = page.getByTestId('oc-card').filter({ hasText: 'Altlasten entfernen' });
	await expect(blockedCard).toHaveCount(1);
	await expect(blockedCard.getByTestId('oc-lane')).toHaveText('Blockiert');
	await expect(page.getByTestId('oc-card').filter({ hasText: 'Login-Seite bauen' })).toHaveCount(0);
	await expect(page.getByTestId('oc-lane').filter({ hasNotText: 'Blockiert' })).toHaveCount(0);
	await page.getByTestId('cc-filter-lane').selectOption({ label: 'Alle Spalten' });
	await page.getByTestId('cc-view-kanban').click();
	await expect(page.getByTestId('cc-board')).toBeVisible();

	// ---- updates ---------------------------------------------------------------------------------------------------------
	await page.getByTestId('cc-section-updates').click();
	const updates = page.getByTestId('cc-updates');
	await expect(updates).toContainText('Grundgerüst steht, Passkey-Button fehlt noch');
	await expect(updates).toContainText('Welche Datenbank soll das Projekt nutzen?');
	await expect(updates).toContainText('Bitte die Breaking Changes nach oben');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/ueberblick-updates.png` });

	// ---- detail dialog ---------------------------------------------------------------------------------------------------
	await page.getByTestId('cc-section-board').click();
	await cardIn('running', 'Login-Seite bauen').getByTestId('oc-title').click();
	const detail = page.getByTestId('card-dialog');
	await expect(detail.getByTestId('gallery-image')).toBeVisible();
	// All notes are in Verlauf; the overview links there from the newest one.
	await detail.getByTestId('card-latest-note').getByRole('button').click();
	await expect(detail.getByTestId('report-notes')).toContainText('Grundgerüst steht');
	await page.keyboard.press('Escape');

	// ---- project scope: tab on the project page ------------------------------------------------------------------------
	await openProject('Agentenlauf');
	await openView(page, 'overview');
	await expect(page.getByTestId('command-center')).toHaveAttribute('data-scope', 'project');
	await expect(page.getByTestId('oc-card').filter({ hasText: 'Login-Seite bauen' })).toBeVisible();
	await expect(page.getByTestId('cc-count-decide')).toHaveCount(0);

	if (SHOTS) await page.screenshot({ path: `${SHOTS}/ueberblick-projekt.png` });
	// brief: written, saved, still there after a reload
	await page.getByTestId('cc-brief-toggle').click();
	await expect(page.getByTestId('columns-missing')).toBeVisible();
	await page.getByTestId('brief-text').fill('## Goals\nPasskey-Login zuerst\n\n## Agent rules\nImmer Screenshots anhängen');
	await page.getByTestId('brief-save').click();
	await expect(page.getByTestId('brief-status')).toContainText('Version 1');
	const brief = (await (await page.request.get(`/v1/projects/${project.id}/agent-brief`)).json()) as { text: string; version: number };
	expect(brief).toMatchObject({ version: 1, text: expect.stringContaining('Passkey-Login zuerst') });

	// standard columns for agents
	await page.getByTestId('columns-create').click();
	await expect(page.getByTestId('columns-complete')).toBeVisible();
	await expect(page.getByTestId('columns-create')).toBeDisabled();
	const columns = (await (await page.request.get(`/v1/projects/${project.id}/columns`)).json()) as { name: string }[];
	expect(columns.map((c) => c.name)).toEqual(['Backlog', 'Bereit', 'In Arbeit', 'Frage offen', 'Review', 'Erledigt']);
	if (SHOTS) await page.getByTestId('brief-panel').screenshot({ path: `${SHOTS}/ueberblick-briefing.png` });

	await page.reload();
	await openProject('Agentenlauf');
	await openView(page, 'overview');
	await page.getByTestId('cc-brief-toggle').click();
	await expect(page.getByTestId('brief-text')).toHaveValue(/Immer Screenshots anhängen/);
	await expect(page.getByTestId('columns-complete')).toBeVisible();

	// ---- phone: no horizontal page overflow, lanes scroll inside the board ---------------------------------------------
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/project/${project.id}/overview`);
	await expect(page.getByTestId('cc-board')).toBeVisible();
	await noOverflow('overview kanban');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/ueberblick-mobil.png` });
	await page.getByTestId('cc-view-list').click();
	await expect(page.getByTestId('cc-list')).toBeVisible();
	await noOverflow('overview list');
	await page.getByTestId('cc-view-kanban').click();
	await page.getByTestId('cc-section-decide').click();
	await noOverflow('overview decisions');
	await page.setViewportSize({ width: 1280, height: 720 });
});

test('attachment upload with preview', async () => {
	await openProject('Küche');
	await setView('Liste');
	const task = await openCard('Einkaufen');
	// Choosing the file uploads it (the button "Datei hochladen …" only opens the picker).
	await task.getByLabel('Datei auswählen').setInputFiles({ name: 'beleg.png', mimeType: 'image/png', buffer: PNG_1X1 });
	const att = task.getByTestId('attachment');
	await expect(att).toHaveCount(1);
	await expect(att.getByRole('img')).toBeVisible();
	await expect.poll(() => att.getByRole('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
	await closeCard();
});

test('oauth consent page and grant management', async () => {
	// Public client registration (RFC 7591) via API; the consent UI is what is under test.
	const reg = await page.request.post('/oauth/register', {
		data: { client_name: 'Test-Assistent', redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' },
		headers: { 'Content-Type': 'application/json' }
	});
	expect(reg.ok(), await reg.text()).toBeTruthy();
	const clientID = ((await reg.json()) as { client_id: string }).client_id;
	await page.route('https://client.example/**', (route) => route.fulfill({ status: 200, body: 'client' }));

	const authorize = (state: string) =>
		`/consent?response_type=code&client_id=${clientID}&redirect_uri=${encodeURIComponent('https://client.example/cb')}` +
		`&scope=${encodeURIComponent('projects:read tasks:read')}&state=${state}&code_challenge=${'A'.repeat(43)}&code_challenge_method=S256`;

	// Deny: no project needed, redirect carries access_denied.
	await page.goto(authorize('deny1'));
	await expect(page.getByTestId('consent-redirect')).toContainText('https://client.example');
	await expect(page.getByText('Aufgaben, Spalten und Planung lesen', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Ablehnen' }).click();
	await page.waitForURL(/client\.example\/cb\?.*error=access_denied/);
	expect(page.url()).toContain('state=deny1');

	// Approve needs an explicit project selection.
	await page.goto(authorize('ok1'));
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await expect(page.getByTestId('consent-error')).toHaveText('Bitte wähle mindestens ein Projekt.');
	await page.getByLabel('Haushalt').check();
	await page.getByRole('button', { name: 'Erlauben' }).click();
	await page.waitForURL(/client\.example\/cb\?.*code=/);
	expect(page.url()).toContain('state=ok1');

	// Invalid request shows a message instead of a form.
	await page.goto('/consent?client_id=nope');
	await expect(page.getByTestId('consent-invalid')).toBeVisible();

	// Grant list and revoke.
	await page.goto('/settings/connections');
	const grant = page.getByTestId('oauth-grant').filter({ hasText: 'Test-Assistent' });
	await expect(grant).toContainText('Rechte: „Deine Projekte lesen“ und „Aufgaben, Spalten und Planung lesen“');
	await expect(grant).toContainText('Haushalt');
	// Change the projects afterwards: deauthorise Haushalt (needs at least one other project), then authorise it again.
	await grant.getByTestId('oauth-edit').click();
	const panel = grant.getByTestId('oauth-edit-panel');
	await panel.getByLabel('Haushalt', { exact: true }).uncheck();
	await expect(panel.getByTestId('oauth-edit-save')).toBeDisabled();
	await panel.getByTestId('oauth-edit-project-list').locator('label').filter({ hasNotText: 'Haushalt' }).locator('input').first().check();
	await panel.getByTestId('oauth-edit-save').click();
	await expect(page.getByTestId('oauth-info')).toHaveText('Die Projekte wurden aktualisiert.');
	await expect(grant.getByText(/^Projekte:/)).not.toContainText('Haushalt');
	await grant.getByTestId('oauth-edit').click();
	await grant.getByTestId('oauth-edit-panel').getByLabel('Haushalt', { exact: true }).check();
	await grant.getByTestId('oauth-edit-save').click();
	await expect(grant.getByText(/^Projekte:/)).toContainText('Haushalt');

	// The share dialog lists the connection next to people and teams: see it, remove its access, add it again.
	await openProject('Haushalt');
	await (await inProjectMenu(page, 'share-open')).click();
	const connection = page.getByTestId('mcp-connection').filter({ hasText: 'Test-Assistent' });
	await expect(connection).toContainText('MCP');
	await connection.getByTestId('mcp-remove').click();
	await connection.getByTestId('mcp-remove-confirm').getByRole('button', { name: 'Zugriff entziehen' }).click();
	await expect(connection).toHaveCount(0);
	await page.getByLabel('Empfänger').selectOption('connection');
	await page.getByTestId('connection-pick').selectOption({ label: 'Test-Assistent' });
	await page.getByTestId('sharing-panel').getByRole('button', { name: 'Hinzufügen' }).click();
	await expect(page.getByTestId('mcp-connection').filter({ hasText: 'Test-Assistent' })).toBeVisible();
	await page.keyboard.press('Escape');
	await page.goto('/settings/connections');
	await grant.getByRole('button', { name: 'Zugriff widerrufen' }).click();
	await grant.getByRole('button', { name: 'Zugriff widerrufen' }).last().click();
	await expect(page.getByTestId('oauth-info')).toHaveText('Der Zugriff wurde widerrufen.');
	await expect(grant).toContainText('Widerrufen');
	await expect(grant.getByRole('button', { name: 'Zugriff widerrufen' })).toHaveCount(0);
});

test('account: passkeys, sessions and recovery', async () => {
	await page.goto('/settings/passkeys');
	await expect(page.getByTestId('passkey-item')).toHaveCount(1);
	await page.getByLabel('Name des neuen Passkeys').fill('Zweiter');
	await page.getByRole('button', { name: 'Passkey hinzufügen' }).click();
	await expect(page.getByTestId('passkey-item')).toHaveCount(2);
	await expect(page.getByTestId('account-info')).toHaveText('Der Passkey wurde hinzugefügt.');

	// Revoke the second passkey (first click asks for confirmation).
	const second = page.getByTestId('passkey-item').filter({ hasText: 'Zweiter' });
	await second.getByRole('button', { name: 'Widerrufen' }).click();
	await second.getByRole('button', { name: 'Widerrufen' }).last().click();
	await expect(second).toContainText('Widerrufen');

	await page.getByTestId('settings-link-konto').click();
	await expect(page.getByTestId('session-item').filter({ hasText: 'Diese Sitzung' })).toHaveCount(1);

	// Admin issues a recovery code in the UI (shown once); the user redeems it on /recover.
	await page.getByTestId('settings-link-konto').click();
	const ownAccountID = (await page.getByTestId('account-id').innerText()).trim();
	await page.getByTestId('settings-link-verwaltung-konten').click();
	await page.getByLabel('Konto-ID', { exact: true }).fill(ownAccountID);
	await page.getByRole('button', { name: 'Code ausstellen' }).click();
	const token = (await page.getByTestId('recovery-code').innerText()).trim();
	expect(token.length).toBeGreaterThan(20);
	await page.goto('/recover');
	await page.getByLabel('Wiederherstellungscode').fill(token);
	await page.getByRole('button', { name: 'Code einlösen' }).click();
	await page.getByLabel('Name des neuen Passkeys (optional)').fill('Wiederhergestellt');
	await page.getByRole('button', { name: 'Neuen Passkey erstellen' }).click();
	await expect(page.getByTestId('recovery-done')).toBeVisible();
});

test('mobile 390px: tab bar, area "Projekte", board and no horizontal page scroll', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	// The pages of last time are painted before the session check (card 2ECC9F8C): ask the server, not the screen.
	const session = page.waitForResponse((r) => new URL(r.url()).pathname === '/v1/me');
	await page.goto('/');
	const login = page.getByRole('button', { name: 'Mit Passkey anmelden' });
	const bottom = page.getByRole('navigation', { name: 'Hauptnavigation' });
	const menu = bottom.getByRole('button', { name: 'Projekte' });
	if ((await session).status() === 401) await login.click();
	await expect(menu).toBeVisible();

	const noOverflow = async (label: string) => {
		const w = await page.evaluate(() => ({
			doc: document.documentElement.scrollWidth,
			body: document.body.scrollWidth,
			inner: window.innerWidth
		}));
		expect(w.doc, `${label}: documentElement overflows`).toBeLessThanOrEqual(w.inner);
		expect(w.body, `${label}: body overflows`).toBeLessThanOrEqual(w.inner);
	};
	const nav = page.getByTestId('projects-view');

	// No drawer (UX step 3): the tab "Projekte" shows the tree.
	await expect(page.locator('#main-nav')).toHaveCount(0);
	await menu.click();
	await expect(menu).toHaveAttribute('aria-current', 'page');
	await expect(nav).toBeVisible();
	await noOverflow('projects');
	await nav.getByTestId('project-item').getByRole('button', { name: 'Küche', exact: true }).first().click();
	await expect(page.getByTestId('task-heading')).toHaveText('Küche');
	await expect(menu).toHaveAttribute('aria-current', 'page');
	await expect(page.getByTestId('fab')).toBeVisible();

	// Task rows stay inside the viewport, including the row menu.
	await setView('Liste');
	const row = page.getByTestId('task-item').first();
	await expect(row).toBeVisible();
	const rowMenu = row.getByTestId('task-menu');
	const box = await rowMenu.boundingBox();
	expect(box!.x + box!.width).toBeLessThanOrEqual(390);
	await noOverflow('task list');
	await row.getByTestId('task-title').click();
	await expect(cardWin()).toBeVisible();
	await noOverflow('card window');
	await closeCard();

	// Board scrolls horizontally inside its own container, not the page.
	await setView('Board');
	await expect(page.getByTestId('board')).toBeVisible();
	await expect(page.getByTestId('board-lane').first()).toBeVisible();
	await noOverflow('board');
	await openView(page, 'chat');
	await expect(page.getByTestId('project-chat')).toBeVisible();
	await noOverflow('project chat');
	await openView(page, 'board');
	await expect(page.getByTestId('board')).toBeVisible();
	const scroller = await page.getByTestId('board').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, snap: getComputedStyle(e).scrollSnapType }));
	expect(scroller.sw).toBeGreaterThan(scroller.cw);
	expect(scroller.snap).toContain('x');
	if (process.env.BOARD_SHOTS) await page.screenshot({ path: `${process.env.BOARD_SHOTS}/board-mobil.png` });
	await setView('Liste');

	// The tab bar reaches the areas directly; the task segments sit on "Aufgaben".
	await expect(bottom).toBeVisible();
	for (const view of ['Aufgaben', 'Suche', 'Projekte']) {
		// "Projekte" may carry "n neu" (unread chat messages), the name then starts with the number.
		// The search is the round key beside the tabs and has no visible word.
		if (view === 'Suche') await page.getByTestId('tab-search').click();
		else await bottom.getByRole('button', { name: new RegExp(`^(\\d+ neu )?${view}$`) }).click();
		await expect(page.getByTestId('view-heading')).toHaveText(view);
		await waitForStableVisuals(page);
		await noOverflow(view);
	}
	await bottom.getByRole('button', { name: 'Aufgaben', exact: true }).click();
	for (const segment of ['Anstehend', 'Als Nächstes', 'Eingang']) {
		await page.getByRole('tab', { name: new RegExp(`^${segment}`) }).click();
		await expect(page.getByRole('tab', { name: new RegExp(`^${segment}`) })).toHaveAttribute('aria-selected', 'true');
		await noOverflow(segment);
	}
	// Teams, Agenten (settings) and Aktivität ("Weitere Ansichten") are reachable without a drawer.
	for (const [view, open] of [
		['Teams & Freigaben', async () => { await page.getByTestId('account-menu').click(); await page.getByTestId('settings-link-teams').click(); }],
		['Agenten-Zugriff', async () => { await page.getByTestId('account-menu').click(); await page.getByTestId('settings-link-agenten-zugriff').click(); }],
		['Aktivität', async () => { await bottom.getByRole('button', { name: /^Für dich/ }).click(); await page.getByRole('navigation', { name: 'Weitere Ansichten' }).getByRole('link', { name: 'Aktivität' }).click(); }],
		['Einstellungen', async () => { await page.getByTestId('account-menu').click(); }]
	] as const) {
		await open();
		await expect(page.getByTestId('view-heading')).toHaveText(view);
		await waitForStableVisuals(page);
		await noOverflow(view);
	}
	await page.setViewportSize({ width: 1280, height: 720 });
});

test('appearance settings persist locally and in the account', async () => {
	const SHOTS = process.env.APPEARANCE_SHOTS;
	await page.setViewportSize({ width: 900, height: 1500 });
	await page.emulateMedia({ colorScheme: 'light' });
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await page.goto('/settings/appearance');
	const html = page.locator('html');
	await expect(page.getByTestId('appearance')).toBeVisible();
	await expect(page.getByTestId('appearance-sync')).toHaveAttribute('data-state', 'saved');

	if (SHOTS) {
		await page.getByTestId('appearance').scrollIntoViewIfNeeded();
		await page.locator('section:has(> [data-testid="appearance"])').screenshot({ path: `${SHOTS}/darstellung-hell.png` });
	}

	// On a phone every colour scheme stays inside its frame.
	const desktop = page.viewportSize()!;
	await page.setViewportSize({ width: 360, height: 780 });
	expect(await page.getByRole('group', { name: 'Farbschema' }).filter({ has: page.getByTestId('mode-dark') }).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	await page.setViewportSize(desktop);

	await page.getByTestId('mode-dark').click();
	await page.getByTestId('transparency-toggle').check();
	await expect(html).toHaveClass(/dark/);
	await expect(html).toHaveAttribute('data-transparency', 'reduced');
	// The accent is fixed orange and there is no glow: nothing to pick.
	await expect(page.locator('[data-testid^="accent-"], [data-testid^="glow-"]')).toHaveCount(0);
	await expect(page.getByTestId('appearance-sync')).toHaveAttribute('data-state', 'saved');

	// the account holds the values
	const stored = await page.evaluate(async () => (await fetch('/v1/me/preferences')).json());
	expect(stored.appearance).toMatchObject({ colorScheme: 'dark', accent: 'orange', glow: 'off' });

	// pre-paint: the cached choice is applied before the app starts
	await page.reload();
	await expect(html).toHaveClass(/dark/);

	if (SHOTS) {
		await page.goto('/settings/appearance');
		await page.locator('section:has(> [data-testid="appearance"])').screenshot({ path: `${SHOTS}/darstellung-dunkel.png` });
	}

	// a fresh device (empty storage) gets the account's values
	await page.evaluate(() => localStorage.clear());
	await page.reload();
	await expect(html).toHaveClass(/dark/, { timeout: 10_000 });
	await page.setViewportSize({ width: 1280, height: 720 });
});

// NOT YET EXECUTED (Docker VM full, no stack available): written against contracts/project-sync.yaml and agents.yaml.
test('sync freshness chips, threshold edit, agent revoke/stop UI', async () => {
	const origin = new URL(page.url()).origin;
	const headers = { 'Content-Type': 'application/json', Origin: origin };
	const projects = (await (await page.request.get('/v1/projects')).json()) as { id: string; name: string }[];
	const kitchen = projects.find((p) => p.name === 'Küche')!;
	// Never synced -> chip in the project overview tab and in the account overview.
	await openProject('Küche');
	await openView(page, 'overview');
	await expect(page.getByTestId('cc-sync-head').getByTestId('sync-chip')).toHaveAttribute('data-state', 'never');
	// The threshold can only be saved for a bound project (400 repository_required otherwise).
	const bound = await page.request.put(`/v1/projects/${kitchen.id}/sync`, {
		headers,
		data: { repository: 'github.com/example/kueche' }
	});
	expect(bound.ok()).toBeTruthy();
	await page.getByTestId('cc-sync-toggle').click();
	await expect(page.getByTestId('sync-detail')).toBeVisible();
	await page.getByTestId('sync-threshold').fill('0');
	await page.getByTestId('sync-threshold-save').click();
	await expect(page.getByRole('alert').filter({ hasText: 'zwischen 1 und 365' })).toBeVisible();
	await page.getByTestId('sync-threshold').fill('7');
	await Promise.all([
		page.waitForResponse((r) => r.url().includes(`/projects/${kitchen.id}/sync`) && r.request().method() === 'PUT' && r.ok()),
		page.getByTestId('sync-threshold-save').click()
	]);
	await expect(page.getByTestId('sync-saved')).toBeVisible();
	// Agents: revoke needs a second click (inline confirmation).
	await nav('Agenten');
	const device = page.getByTestId('device').filter({ hasText: 'Mac Studio' });
	await device.getByTestId('device-revoke').click();
	await device.getByTestId('device-revoke-confirm').click();
	await expect(device.getByTestId('device-status')).toHaveText('Widerrufen');
});

test('the card sidebar merges planning changes of another client and saves at once without losing them', async () => {
	await openProject('Küche');
	await setView('Liste');
	// Exactly the planning document: `includes` also matched `.../dependencies`, fired in the same millisecond (1 in 20 Linux runs).
	const loaded = page.waitForResponse((r) => /\/v1\/planning\/tasks\/[0-9A-Fa-f-]+$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
	const detail = await openCard('Putzen');
	const stored = await (await loaded).json();
	await detail.getByTestId('side-date-add').click();
	await expect(detail.getByLabel('Fällig', { exact: true })).toBeEnabled();

	// Another client (same account, plain API call) changes the due date: the field follows without a reload.
	const put = (patch: Record<string, unknown>) =>
		page.evaluate(
			async ([id, body]) => {
				const r = await fetch(`/v1/planning/tasks/${id}`, {
					method: 'PUT',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(body)
				});
				return r.status;
			},
			[
				stored.task.id,
				{ dueAt: stored.dueAt, plannedAt: stored.plannedAt, priority: stored.priority, recurrence: stored.recurrence, reminders: stored.reminders, ...patch }
			] as const
		);
	const tomorrow = new Date(Date.now() + 36 * 3600 * 1000);
	tomorrow.setMinutes(0, 0, 0);
	expect(await put({ dueAt: tomorrow.toISOString(), priority: 2 })).toBe(200);
	const p = (n: number) => String(n).padStart(2, '0');
	const local = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`;
	await expect(detail.getByLabel('Fällig', { exact: true })).toHaveValue(local(tomorrow), { timeout: 15000 });
	await expect(detail.getByTestId('side-priority-select')).toHaveValue('2', { timeout: 15000 });

	// A change here saves at once (UX step 2: no "Planung speichern") and keeps the other client's priority.
	const [saved] = await Promise.all([page.waitForResponse(isPlanningPut), detail.getByLabel('Fällig', { exact: true }).fill(localToday(20))]);
	expect(saved.status()).toBe(200);
	const result = await saved.json();
	expect(result.priority).toBe(2);
	expect(new Date(result.dueAt).getHours()).toBe(20);
	await closeCard();
});
