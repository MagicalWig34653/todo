import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// UX step 3 (card BF97A6C6, design/ux-konzept/konzept.md §2, §3, §7): areas instead of 15 menu targets, a tab bar on the
// phone, task segments with the calendar, teams/agents/help inside the settings, old addresses redirect.
// Needs a fresh backend database: scripts/web-check.sh navigation
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let projectID = '';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await signedInPage(browser, 'Navi Person');
	const p = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Gartenhaus' } })).json();
	projectID = p.id;
	await page.request.post('/v1/projects', { ...json, data: { name: 'Steuer' } });
	await page.request.post('/v1/teams', { ...json, data: { name: 'Familie' } });
	// One task due today, one overdue since yesterday: "Heute" lists both, the overdue one first (UX concept §4, B1).
	const due = async (title: string, at: number) => {
		const id = (await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title } })).json()).id;
		await page.request.put(`/v1/planning/tasks/${id}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: new Date(at).toISOString() } });
	};
	// In an hour, but never past today: from 23:00 on "+1 h" would already be tomorrow.
	await due('Heute fällig', Math.min(Date.now() + 3600_000, new Date().setHours(23, 59, 59, 0)));
	await due('Seit gestern überfällig', Date.now() - 86400_000);
});
test.afterAll(async () => {
	await page?.context().close();
});

const sidebarAreas = () => page.getByRole('list', { name: 'Bereiche' }).getByRole('button');
const tabbar = () => page.getByRole('navigation', { name: 'Hauptnavigation' });

test('desktop: new task sits top right and exists once', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/tasks');
	const create = page.getByTestId('create-task-open');
	await expect(create).toHaveCount(1);
	await expect(create).toHaveText('Aufgabe erstellen');
	const box = (await create.boundingBox())!;
	expect(box.y).toBeLessThan(80);
	expect(DESKTOP.width - (box.x + box.width)).toBeLessThanOrEqual(48);
});

test('desktop: the sidebar shows the areas only, account at the bottom', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/for-you');
	await expect(sidebarAreas()).toHaveText(['Übersicht', /^\s*Für dich/, 'Jetzt', 'Aufgaben', 'Projekte', 'Suche']);
	const nav = page.locator('#main-nav');
	for (const gone of ['Überblick', 'Plätze', 'Kosteneffizienz', 'Eingang', 'Heute', 'Anstehend', 'Kalender', 'Filter und Etiketten', 'Teams', 'Mehr'])
		await expect(nav.getByRole('button', { name: gone, exact: true }), gone).toHaveCount(0);
	// No second head area with help and account menu: the account sits at the bottom of the sidebar.
	await expect(page.getByTestId('app-header').getByTestId('help-menu')).toHaveCount(0);
	await expect(nav.getByTestId('account-menu')).toBeVisible();
	await sidebarAreas().filter({ hasText: 'Aufgaben' }).click();
	await expect(page).toHaveURL(/\/tasks$/);
	await expect(sidebarAreas().filter({ hasText: 'Aufgaben' })).toHaveAttribute('aria-current', 'page');
});

test('tasks: segments switch the list, the calendar is a second display', async () => {
	await page.goto('/tasks');
	await expect(page.getByTestId('view-heading')).toHaveText('Aufgaben');
	const segments = page.getByRole('tablist', { name: 'Aufgaben' });
	await expect(segments.getByRole('tab')).toHaveText([/^Heute/, 'Anstehend', 'Als Nächstes', /^Eingang/]);
	await expect(segments.getByRole('tab', { name: /^Heute/ })).toHaveAttribute('aria-selected', 'true');
	await segments.getByRole('tab', { name: 'Anstehend' }).click();
	await expect(page).toHaveURL(/\/tasks\/upcoming$/);
	await segments.getByRole('tab', { name: /^Eingang/ }).click();
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await page.getByRole('group', { name: 'Darstellung' }).getByRole('button', { name: 'Kalender' }).click();
	await expect(page).toHaveURL(/\/tasks\/calendar$/);
	await expect(page.getByTestId('calendar-view')).toBeVisible();
	// "Liste" returns to the segment shown before the calendar.
	await page.getByRole('group', { name: 'Darstellung' }).getByRole('button', { name: 'Liste' }).click();
	await expect(page).toHaveURL(/\/tasks\/inbox$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/tasks\/calendar$/);
	await expect(page.getByTestId('calendar-view')).toBeVisible();
});

test('tasks: "Heute" lists overdue tasks first and its count matches the list', async () => {
	await page.goto('/tasks');
	const items = page.getByTestId('planning-item');
	await expect(items).toHaveCount(2);
	await expect(items.first()).toContainText('Seit gestern überfällig');
	await expect(page.getByRole('tab', { name: /^Heute/ })).toHaveText(/Heute\s*2/);
});

test('tasks: the list shows a placeholder while it loads and a retry when it fails', async () => {
	// Late answer: placeholder instead of an empty page (and never "Heute ist nichts fällig" before the answer).
	let release = () => {};
	const late = new Promise<void>((r) => (release = r));
	await page.route('**/v1/planning/today**', async (r) => {
		await late;
		await r.continue();
	});
	await page.goto('/tasks/upcoming');
	await page.getByRole('tab', { name: /^Heute/ }).click();
	await expect(page.getByTestId('planning-loading')).toBeVisible();
	await expect(page.getByText('Heute ist nichts fällig.')).toHaveCount(0);
	release();
	await expect(page.getByTestId('planning-loading')).toHaveCount(0);
	await page.unroute('**/v1/planning/today**');
	// Failure of a list not seen yet (a list seen before stays on screen, card 0923C344): a message with "Erneut versuchen" in
	// the list, no false empty state; the retry loads the list.
	await page.route('**/v1/planning/up-next**', (r) => r.abort());
	await page.getByRole('tab', { name: 'Als Nächstes' }).click();
	const failed = page.getByTestId('planning-failed');
	await expect(failed).toContainText('Konnte nicht geladen werden.');
	await expect(page.getByText('Etwas ist schiefgelaufen', { exact: false })).toHaveCount(0);
	await expect(page.getByText('Nichts offen, das nicht blockiert ist.')).toHaveCount(0);
	await page.unroute('**/v1/planning/up-next**');
	await failed.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(failed).toHaveCount(0);
});

test('"Für dich" links to Pipeline and the other views', async () => {
	await page.goto('/for-you');
	const more = page.getByRole('navigation', { name: 'Weitere Ansichten' });
	// "Brain" only with a brain connection (UX concept §2); this person has none.
	await expect(more.getByRole('link')).toHaveText(['Aktivität', 'Pipeline', 'Kosteneffizienz']);
	await more.getByRole('link', { name: 'Pipeline' }).click();
	await expect(page).toHaveURL(/\/pipeline$/);
	await expect(sidebarAreas().filter({ hasText: 'Für dich' })).toHaveAttribute('aria-current', 'page');
});

test('search contains saved filters and labels', async () => {
	await page.goto('/search');
	await expect(page.getByTestId('view-heading')).toHaveText('Suche');
	await expect(page.getByRole('heading', { name: 'Gespeicherte Filter' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Labels verwalten' })).toBeVisible();
});

test('old addresses redirect', async () => {
	const pairs: [string, RegExp][] = [
		['/today', /\/tasks$/], ['/upcoming', /\/tasks\/upcoming$/], ['/up-next', /\/tasks\/up-next$/], ['/inbox', /\/tasks\/inbox$/], ['/calendar', /\/tasks\/calendar$/],
		['/heute', /\/tasks$/], ['/filter', /\/search$/], ['/teams', /\/settings\/teams$/], ['/agents', /\/settings\/agent-access#agents$/], ['/help', /\/settings\/help#getting-started$/],
		['/help/shortcuts', /\/settings\/help#shortcuts$/], ['/help/claude-code', /\/settings\/agent-access#mcp$/]
	];
	for (const [old, now] of pairs) {
		await page.goto(old);
		await expect(page, old).toHaveURL(now);
		await expect(page.getByTestId('not-found')).toHaveCount(0);
	}
});

test('desktop: name at the bottom opens the settings, a team row opens that team, the projects page has no second tree', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/tasks');
	await page.getByTestId('account-menu').click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByTestId('menu-settings')).toHaveCount(0);
	// What the old account popover held is in the settings: appearance, permissions, help, sign out.
	for (const e of ['darstellung', 'teams', 'hilfe']) await expect(page.getByTestId(`settings-link-${e}`), e).toBeVisible();
	await page.goto('/settings/account');
	await expect(page.getByTestId('settings-logout')).toHaveText('Abmelden');
	await page.getByTestId('sidebar-teams').getByRole('button', { name: 'Familie' }).click();
	await expect(page).toHaveURL(/\/settings\/teams$/);
	await expect(page.getByText('Mitglieder von Familie')).toBeVisible();
	await page.goto('/projects');
	await expect(page.getByTestId('projects-view').getByRole('region', { name: 'Meine Projekte' })).toHaveCount(0);
	await expect(page.locator('#main-nav').getByRole('region', { name: 'Meine Projekte' })).toBeVisible();
});

test('settings hold teams, agents and help', async () => {
	await page.goto('/settings/teams');
	await expect(page.getByTestId('view-heading')).toHaveText('Teams & Freigaben');
	await expect(page.getByRole('button', { name: 'Team anlegen' })).toBeVisible();
	await page.goto('/settings/agents');
	await expect(page).toHaveURL(/\/settings\/agent-access#agents$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Agenten-Zugriff');
	await expect(page.getByRole('heading', { name: 'Runner koppeln' })).toBeVisible();
	// One entry for agents and runners (B3); the old page address leads there.
	await expect(page.getByTestId('settings-link-runner')).toHaveCount(0);
	await page.goto('/settings/runner');
	await expect(page).toHaveURL(/\/settings\/agent-access#agents$/);
	await page.goto('/settings/shortcuts');
	await expect(page.getByTestId('view-heading')).toHaveText('Hilfe');
	await expect(page.getByTestId('shortcut-list')).toBeVisible();
	await expect(page.getByTestId('settings-link-hilfe')).toBeVisible();
});

test('phone: tab bar with the areas, no drawer, "Projekte" shows recent projects and the tree', async () => {
	await page.setViewportSize(PHONE);
	await page.goto(`/project/${projectID}`);
	await expect(page.getByRole('heading', { name: 'Gartenhaus' }).first()).toBeVisible();
	await page.goto('/for-you');
	await expect(tabbar().getByRole('button')).toHaveText(['Übersicht', /Für dich/, /Sprechen/, 'Aufgaben', 'Projekte']);
	// The search has no place in the bar and sits in the header.
	await expect(page.getByTestId('app-header').getByRole('button', { name: 'Suche' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Menü', exact: true })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Seitenleiste öffnen' })).toHaveCount(0);
	await expect(page.getByTestId('app-header').getByTestId('fab')).toBeVisible();
	await expect(page.getByTestId('app-header').getByTestId('account-menu')).toBeVisible();
	// No bar on top (Lino 23.12.): the actions sit top right on the page and scroll away with it; search moved up to give the tabs air.
	const top = page.getByTestId('app-header');
	expect(await top.evaluate((el) => [getComputedStyle(el).position, getComputedStyle(el).borderBottomWidth, getComputedStyle(el).backgroundColor])).toEqual(['static', '0px', 'rgba(0, 0, 0, 0)']);
	await expect(top.getByTestId('tab-search')).toHaveAccessibleName('Suche');
	for (const tab of await tabbar().locator('[data-testid^="tab-"]').all()) expect((await tab.boundingBox())!.width).toBeGreaterThanOrEqual(56);
	await tabbar().getByRole('button', { name: 'Projekte' }).click();
	await expect(page).toHaveURL(/\/projects$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Projekte');
	const recent = page.getByTestId('projects-recent');
	await expect(recent.getByRole('button', { name: /^Gartenhaus/ })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Meine Projekte' }).getByRole('button', { name: /^Steuer/ })).toBeVisible();
	await page.getByRole('region', { name: 'Meine Projekte' }).getByRole('button', { name: /^Steuer/ }).click();
	await expect(page).toHaveURL(/\/project\//);
	await expect(tabbar().getByRole('button', { name: 'Projekte' })).toHaveAttribute('aria-current', 'page');
	await tabbar().getByRole('button', { name: 'Aufgaben' }).click();
	await expect(page).toHaveURL(/\/tasks$/);
	// Settings through the avatar in the header: one tap, no menu in between (UX concept §3).
	await page.getByTestId('account-menu').click();
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByTestId('settings-link-teams')).toBeVisible();
	await expect(page.getByTestId('settings-link-hilfe')).toBeVisible();
});

test('phone: the project header shows no label cut off (card 2759A4CB)', async () => {
	const sub = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Beete', parentID: projectID } })).json()).id;
	const nav = page.getByTestId('breadcrumb');
	// Every visible part of the breadcrumb is whole: inside the bar and not clipped by its own box.
	const cut = () =>
		nav.evaluate((el) => {
			const right = el.getBoundingClientRect().right;
			return [...el.querySelectorAll<HTMLElement>('span, button')]
				.filter((c) => c.offsetParent && (c.getBoundingClientRect().right > right + 0.5 || (c.tagName === 'BUTTON' && c.scrollWidth > c.clientWidth)))
				.map((c) => c.textContent?.trim());
		});
	for (const width of [320, 360, 390, 430, 640, 1280]) {
		await page.setViewportSize({ width, height: 844 });
		for (const id of [projectID, sub]) {
			await page.goto(`/project/${id}`);
			await expect(page.getByRole('button', { name: id === sub ? 'Beete' : 'Gartenhaus' }).first()).toBeVisible();
			// The way up stays: an arrow on the phone, the name from 640 px on.
			if (id === sub && width >= 390) await expect(nav.getByRole('button', { name: width < 640 ? 'Zu Gartenhaus' : 'Gartenhaus', exact: true })).toBeVisible();
			expect(await cut(), `${width} px`).toEqual([]);
			if (width >= 640) await expect(nav.getByRole('button', { name: 'Zu Gartenhaus' })).toBeHidden();
			if (width < 640) expect((await nav.innerText()).trim(), `${width} px`).toBe('');
		}
	}
	// Wider system fonts (Linux in CI) leave less than the arrow needs at 360 px: it goes instead of being cut.
	await page.setViewportSize({ width: 360, height: 844 });
	await page.goto(`/project/${sub}`);
	await page.addStyleTag({ content: '[data-testid="assistant-open-phone"] { min-width: 100px !important }' });
	expect(await cut(), '360 px, wide fonts').toEqual([]);
	await page.setViewportSize(PHONE);
	await page.goto(`/project/${sub}`);
	await nav.getByRole('button', { name: 'Zu Gartenhaus' }).click();
	await expect(page).toHaveURL(new RegExp(`/project/${projectID}`));
});

// Card 2759A4CB, finding B1: a project owned by someone else ("Geteilt") has its own label in the header. Needs a second
// account that is only a guest; SHOTS_DIR (optional) receives the pictures for the card.
test('phone: a shared project shows no label cut off either (card 2759A4CB, "Geteilt")', async ({ browser }) => {
	const token = ((await (await page.request.post('/v1/invitations', json)).json()) as { token: string }).token;
	const guest = await signedInPage(browser, 'Gast Geteilt', token);
	try {
		const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;
		const shared = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Dachausbau' } })).json()).id;
		const sharedSub = (await (await page.request.post('/v1/projects', { ...json, data: { name: 'Gauben', parentID: shared } })).json()).id;
		for (const id of [shared, sharedSub]) expect((await page.request.put(`/v1/projects/${id}/grants`, { ...json, data: { principalType: 'person', principalID: guestID, role: 'edit' } })).ok()).toBe(true);
		const nav = guest.getByTestId('breadcrumb');
		const cut = () =>
			nav.evaluate((el) => {
				const right = el.getBoundingClientRect().right;
				return [...el.querySelectorAll<HTMLElement>('span, button')]
					.filter((c) => c.offsetParent && (c.getBoundingClientRect().right > right + 0.5 || (c.tagName === 'BUTTON' && c.scrollWidth > c.clientWidth)))
					.map((c) => c.textContent?.trim());
			});
		for (const width of [320, 360, 390, 430, 640, 1280]) {
			await guest.setViewportSize({ width, height: 844 });
			for (const id of [shared, sharedSub]) {
				await guest.goto(`/project/${id}`);
				await expect(guest.getByRole('button', { name: id === sharedSub ? 'Gauben' : 'Dachausbau' }).first()).toBeVisible();
				expect(await cut(), `${width} px, ${id === sharedSub ? 'subproject' : 'project'}`).toEqual([]);
				// Phone: no "Geteilt" label (it would be cut mid-word), from 640 px on "Mit mir geteilt" is there.
				if (width < 640) expect((await nav.innerText()).trim(), `${width} px`).toBe('');
				else await expect(nav.getByText('Mit mir geteilt', { exact: true })).toBeVisible();
			}
		}
		const dir = process.env.SHOTS_DIR;
		if (dir) {
			await guest.setViewportSize(PHONE);
			for (const scheme of ['light', 'dark'] as const) {
				await guest.emulateMedia({ colorScheme: scheme });
				for (const [name, id] of [['projekt', shared], ['unterprojekt', sharedSub]] as const) {
					await guest.goto(`/project/${id}`);
					await expect(guest.getByRole('button', { name: id === sharedSub ? 'Gauben' : 'Dachausbau' }).first()).toBeVisible();
					await guest.screenshot({ path: `${dir}/geteilt-${name}-390-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
				}
			}
		}
	} finally {
		await guest.context().close();
	}
});

test('"Braucht dich" and "Weitere Ansichten" start at the same left edge (card 0C5168EA)', async () => {
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title: 'Zaun streichen' } })).json();
	expect((await page.request.post(`/v1/tasks/${task.id}/questions`, { ...json, data: { prompt: 'Welche Farbe für den Zaun?', options: ['Grün', 'Braun'] } })).status()).toBe(201);
	// Left edge of the letters, not of the box: a padding inside the heading must count.
	const textLeft = (name: RegExp) =>
		page.getByRole('heading', { name }).evaluate((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			return range.getBoundingClientRect().left;
		});
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: 844 });
		await page.goto('/for-you');
		await expect(page.getByRole('heading', { name: /^Braucht dich/ })).toBeVisible();
		expect(await textLeft(/^Weitere Ansichten$/), `${width} px`).toBeCloseTo(await textLeft(/^Braucht dich/), 0);
	}
});
