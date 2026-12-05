import { expect, test, type Page } from '@playwright/test';
import { connect } from './support/oauth';

// UX step 6 (card CA6A7FE4): ten settings pages, "Agenten-Zugriff", old addresses jump to their section.
// Needs a fresh backend database: scripts/web-check.sh settings-pages
// Optional: SETTINGS_PAGES_SHOTS=<dir> writes the pictures (light/dark, 390 and 1280).
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.SETTINGS_PAGES_SHOTS;

test.describe.configure({ mode: 'serial' });
let page: Page;
let projectID: string;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Anna Admin');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	// A project and an agent connection, so that "Agenten-Zugriff" shows real content.
	const project = await page.request.post('/v1/projects', { data: { name: 'Gartenhaus' }, headers: { 'Content-Type': 'application/json' } });
	expect(project.ok(), await project.text()).toBeTruthy();
	projectID = ((await project.json()) as { id: string }).id;
	await connect(page, 'Claude Code (MacBook)', [projectID]);
});
test.afterAll(async () => {
	await page?.context().close();
});

const section = (id: string) => page.getByTestId(`settings-section-${id}`);
/** The section heading is on screen, below the sticky header: the page jumped there. */
async function landedOn(id: string) {
	const heading = section(id).getByTestId('settings-section-title');
	await expect(heading).toBeInViewport();
	await expect.poll(async () => (await heading.boundingBox())!.y, { message: `${id} is at the top` }).toBeLessThan(260);
}

const PAGES = ['konto', 'anmeldung', 'darstellung', 'teams', 'agenten-zugriff', 'hilfe', 'verwaltung-konten', 'verwaltung-server', 'verwaltung-zustellung', 'verwaltung-regeln'];

test('ten pages in the settings list and on the landing page', async () => {
	await page.goto('/settings');
	const links = page.getByTestId('settings-nav').locator('[data-testid^="settings-link-"]');
	await expect(links).toHaveCount(10);
	expect(await links.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('settings-link-', '')))).toEqual(PAGES);
	await expect(page.getByTestId('settings-landing').getByRole('link')).toHaveCount(10);
});

const rowOf = (name: string) => section('verbindungen').getByTestId('oauth-grant').filter({ hasText: name });

test('Agenten-Zugriff: one row per connection with its projects and the mandate switch', async () => {
	await page.goto('/settings');
	await page.getByTestId('settings-link-agenten-zugriff').click();
	await expect(page).toHaveURL(/\/settings\/agent-access$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Agenten-Zugriff');
	for (const id of ['verbindungen', 'mcp', 'projektgruppen', 'webhook', 'github', 'agenten']) await expect(section(id), id).toBeVisible();
	await expect(section('brain-vollmacht')).toHaveCount(0);
	// Two clicks from anywhere, no scrolling: the switch stands in the connection's row (concept §4/§5).
	const row = rowOf('Claude Code (MacBook)');
	await expect(row).toHaveCount(1);
	await expect(row.getByTestId('oauth-projects')).toContainText('Gartenhaus');
	const toggle = row.getByRole('switch', { name: 'Vollmacht für „Claude Code (MacBook)“' });
	await expect(toggle).toBeInViewport();
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	await toggle.click();
	await expect(row.getByTestId('bm-intro')).toBeVisible();
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	await row.getByTestId('bm-cancel').click();
	await expect(row.getByTestId('bm-form')).toHaveCount(0);
	await expect(toggle).toBeFocused();
	await toggle.click();
	await row.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await row.getByTestId('bm-save').click();
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(row.getByTestId('bm-scope')).toContainText('Gartenhaus');
	await expect(row.getByTestId('bm-granted')).toBeHidden();
	await row.getByTestId('bm-details').locator('summary').click();
	await expect(row.getByTestId('bm-granted')).toBeVisible();
	await expect(row.getByTestId('bm-details')).toContainText('Pflichtzitat');
	// Two different actions never share a label.
	await expect(row.getByTestId('oauth-edit')).toHaveText('Zugriff ändern');
	await expect(row.getByTestId('bm-edit')).toHaveText('Vollmacht-Umfang ändern');
	const labels = (await row.getByRole('button').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
	expect(new Set(labels).size, labels.join(' | ')).toBe(labels.length);
	// Switching off keeps the confirmation.
	await toggle.click();
	await row.getByTestId('bm-revoke-go').click();
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
});

test('a section never repeats its own heading', async () => {
	test.setTimeout(90_000);
	for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'agent-access', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) {
		await page.goto(`/settings/${slug}`);
		await expect(page.getByTestId('settings-content').locator('[data-testid^="settings-section-"]').first()).toBeVisible();
		await page.waitForTimeout(800);
		const twice = await page.evaluate(() =>
			[...document.querySelectorAll('[data-section]')].flatMap((s) => {
				const [own, ...rest] = [...s.querySelectorAll<HTMLElement>('h2, h3, h4')].filter((h) => h.checkVisibility());
				const name = own.textContent!.trim().toLowerCase();
				// One explanation per card at most: the section heading itself carries none.
				if (own.nextElementSibling?.tagName === 'P') return [`${name}: second explanation`];
				return rest.some((h) => h.textContent!.trim().toLowerCase() === name) ? [name] : [];
			})
		);
		expect(twice, slug).toEqual([]);
	}
});

test('Berechtigungen: each button lands on its section', async () => {
	for (const [button, url, id] of [
		['Anwendungen verwalten', /\/settings\/agent-access#connections$/, 'verbindungen'],
		['Sicherheit verwalten', /\/settings\/sign-in$/, 'passkeys'],
		['Runner verwalten', /\/settings\/agent-access#agents$/, 'agenten']
	] as const) {
		await page.goto('/settings/teams#permissions');
		await section('berechtigungen').getByRole('button', { name: button }).click();
		await expect(page, button).toHaveURL(url);
		await landedOn(id);
	}
	// The teams stand right above: no second list and no button that goes nowhere.
	await page.goto('/settings/teams');
	await expect(page.getByTestId('access-apps')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Teams verwalten' })).toHaveCount(0);
	await expect(page.getByTestId('access-teams')).toHaveCount(0);
});

test('sign out is on the account page', async () => {
	await page.goto('/settings/account');
	await expect(section('sitzungen').getByTestId('settings-logout')).toHaveText('Abmelden');
	await expect(page.getByTestId('settings-logout')).toHaveCount(1);
});

test('phone: an account row keeps the name whole and shows its action as a button', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/settings/admin-accounts');
	const row = page.locator('li[data-testid^="admin-account-"]').first();
	await expect(row).toBeVisible();
	const name = row.getByTestId('admin-name');
	expect(await name.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
	const id = (await row.locator('code').boundingBox())!;
	expect(id.height, 'the account ID takes at most two lines').toBeLessThan(40);
	const toggle = row.locator('[data-testid^="admin-toggle-"]');
	await expect(toggle).toHaveClass(/border-border/);
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('a mandate without any project left says so and offers the next step', async () => {
	const res = await page.request.post('/v1/projects', { data: { name: 'Kurzprojekt' }, headers: { 'Content-Type': 'application/json' } });
	const short = ((await res.json()) as { id: string }).id;
	const other = await connect(page, 'Codex (Büro)', [short]);
	const put = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: other.grantID, projectIDs: [short] }, headers: { 'Content-Type': 'application/json' } });
	expect(put.ok(), await put.text()).toBeTruthy();
	const del = await page.request.delete(`/v1/projects/${short}`);
	expect(del.ok(), await del.text()).toBeTruthy();
	await page.goto('/settings/agent-access');
	const row = rowOf('Codex (Büro)');
	await expect(row.getByTestId('bm-scope-empty')).toContainText('wirkt zurzeit nirgends');
	await expect(row.getByTestId('bm-scope-empty')).toContainText('Schalter');
	await expect(row.getByTestId('bm-edit')).toBeVisible();
	await row.getByRole('switch').click();
	await row.getByTestId('bm-revoke-go').click();
	await expect(row.getByTestId('bm-scope-empty')).toHaveCount(0);
});

const MOVED: [string, string, string][] = [
	['/settings/profile', '/settings/account#profile', 'profil'],
	['/settings/sessions', '/settings/account#sessions', 'sitzungen'],
	['/settings/data', '/settings/account#data', 'daten'],
	['/settings/passkeys', '/settings/sign-in#passkeys', 'passkeys'],
	['/settings/recovery', '/settings/sign-in#recovery', 'wiederherstellung'],
	['/settings/appearance', '/settings/appearance', 'darstellung'],
	['/settings/notifications', '/settings/appearance#notifications', 'benachrichtigungen'],
	['/settings/email', '/settings/appearance#email', 'email'],
	['/teams', '/settings/teams', 'teams'],
	['/konto/berechtigungen', '/settings/teams#permissions', 'berechtigungen'],
	['/settings/connections', '/settings/agent-access#connections', 'verbindungen'],
	['/help/claude-code', '/settings/agent-access#mcp', 'mcp'],
	['/settings/brain-mandate', '/settings/agent-access#connections', 'verbindungen'],
	['/settings/project-groups', '/settings/agent-access#project-groups', 'projektgruppen'],
	['/settings/webhook', '/settings/agent-access#webhook', 'webhook'],
	['/settings/github', '/settings/agent-access#github', 'github'],
	['/agents', '/settings/agent-access#agents', 'agenten'],
	['/help', '/settings/help#getting-started', 'erste-schritte'],
	['/help/shortcuts', '/settings/help#shortcuts', 'tastaturkuerzel'],
	['/settings/about', '/settings/help#about', 'ueber'],
	['/settings/agent-manual', '/settings/help#agent-manual', 'agentenhandbuch'],
	['/settings/admin-invitations', '/settings/admin-accounts#admin-invitations', 'verwaltung-einladungen'],
	['/settings/admin-system', '/settings/admin-server#admin-system', 'verwaltung-system'],
	['/settings/admin-claude-api', '/settings/admin-server#admin-claude-api', 'verwaltung-claude-api'],
	['/settings/admin-push', '/settings/admin-delivery#admin-push', 'verwaltung-push'],
	['/settings/admin-storage', '/settings/admin-rules#admin-storage', 'verwaltung-speicher'],
	['/settings/admin-limits', '/settings/admin-rules#admin-limits', 'verwaltung-limits']
];

test('old addresses are rewritten and jump to their section', async () => {
	test.setTimeout(120_000);
	for (const [from, to, id] of MOVED) {
		await page.goto(from);
		await expect(page, from).toHaveURL(new RegExp(`${to.replace(/[#/]/g, '\\$&')}$`), { timeout: 20_000 });
		await landedOn(id);
	}
	await page.goto('/settings/gibt-es-nicht');
	await expect(page.getByTestId('settings-notfound')).toBeVisible();
});

test('the rewrite replaces the history entry, back leaves the settings', async () => {
	await page.goto('/tasks');
	await page.goto('/settings/webhook');
	await expect(page).toHaveURL(/agent-access#webhook$/);
	await page.goBack();
	await expect(page).toHaveURL(/\/tasks$/);
});

test('search finds a section and jumps to it', async () => {
	await page.goto('/settings');
	await page.getByTestId('settings-search').fill('webhook');
	await page.getByTestId('settings-search-results').getByRole('link', { name: /Webhook/ }).click();
	await expect(page).toHaveURL(/\/settings\/agent-access#webhook$/);
	await landedOn('webhook');
});

// The sections stand side by side: what changes in one must not stay stale in the consent of another.
test('a change in one section of Agenten-Zugriff reaches the others without reload', async () => {
	await page.goto('/settings/agent-access');
	const groups = section('projektgruppen');
	const mandate = rowOf('Claude Code (MacBook)');
	await groups.getByTestId('pg-new-name').fill('Haus');
	await groups.getByTestId('pg-new-name').press('Enter');
	const group = groups.locator('[data-testid="pg-group"][data-name="Haus"]');
	await expect(group).toBeVisible();
	await mandate.getByTestId('bm-switch').click();
	await mandate.getByTestId('bm-group').check();
	await expect(mandate.getByTestId('bm-effective-count')).toContainText('kein Projekt');
	await group.getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await group.getByTestId('pg-save').click();
	await expect(groups.getByTestId('pg-message')).toContainText('gespeichert');
	await expect(mandate.getByTestId('bm-effective-list')).toHaveText('Gartenhaus');

	const apps = section('verbindungen');
	await apps.getByRole('button', { name: 'Zugriff widerrufen' }).click();
	await apps.getByRole('button', { name: 'Zugriff widerrufen' }).last().click();
	// The revoked connection offers no switch and no open form any more.
	await expect(section('verbindungen').getByTestId('bm-switch')).toHaveCount(0);
	await expect(section('verbindungen').getByTestId('bm-form')).toHaveCount(0);
	// Connected again, so the following pictures show a real connection.
	await connect(page, 'Claude Code (MacBook)', [projectID]);
});

// Residual points of the re-check: an unreadable reload must not leave a confirmation open, a deleted group leaves the editor.
test('a failed reload closes the open mandate confirmation and says so', async () => {
	await page.goto('/settings/agent-access');
	const mandate = rowOf('Claude Code (MacBook)').last();
	await mandate.getByTestId('bm-switch').click();
	await mandate.getByTestId('bm-group').check();
	await mandate.getByTestId('bm-save').click();
	await expect(mandate.getByTestId('bm-status')).toHaveText('Aktiv');
	await mandate.getByTestId('bm-edit').click();
	await mandate.getByTestId('bm-mode-all').check();
	await mandate.getByTestId('bm-save').click();
	await expect(mandate.getByTestId('bm-confirm')).toBeVisible();
	await page.route('**/v1/settings/brain-mandate', (route) => route.fulfill({ status: 500, body: '' }));
	const groups = section('projektgruppen');
	await groups.getByTestId('pg-new-name').fill('Werkstatt');
	await groups.getByTestId('pg-new-name').press('Enter');
	await expect(mandate.getByTestId('bm-confirm')).toHaveCount(0);
	await expect(section('verbindungen').getByTestId('bm-error')).toBeVisible();
	await page.unroute('**/v1/settings/brain-mandate');
});

test('deleting a group that is chosen in an open connection editor drops it from the choice', async () => {
	await page.goto('/settings/agent-access');
	const apps = section('verbindungen');
	await rowOf('Claude Code (MacBook)').last().getByTestId('oauth-edit').click();
	const editor = apps.getByTestId('oauth-edit-panel');
	await editor.getByRole('checkbox', { name: /Haus/ }).check();
	await expect(editor.getByTestId('oauth-edit-effective-count')).toBeVisible();
	const groups = section('projektgruppen');
	await groups.locator('[data-testid="pg-group"][data-name="Haus"]').getByTestId('pg-delete').click();
	await groups.getByTestId('pg-confirm').click();
	await expect(groups.getByTestId('pg-message')).toContainText('gelöscht');
	await expect(editor.getByRole('checkbox', { name: /Haus/ })).toHaveCount(0);
	await expect(editor.getByTestId('oauth-edit-effective-count')).toBeVisible();
	await editor.getByTestId('oauth-edit-save').click();
	await expect(apps.getByTestId('oauth-info')).toHaveText('Die Projekte wurden aktualisiert.');
});

test('pictures', async () => {
	test.skip(!SHOTS, 'set SETTINGS_PAGES_SHOTS');
	test.setTimeout(240_000);
	for (const [width, height, device] of [[1280, 800, 'computer'], [390, 844, 'handy']] as const) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height });
			await page.emulateMedia({ colorScheme: scheme });
			const name = (what: string) => `${SHOTS}/${what}-${device}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`;
			const shot = async (url: string, what: string, full = false) => {
				await page.goto(url);
				await page.waitForTimeout(1200);
				await page.screenshot({ path: name(what), fullPage: full });
			};
			await shot('/settings', 'uebersicht');
			await shot('/settings/agent-access', 'agenten-zugriff');
			await shot('/settings/agent-access', 'agenten-zugriff-ganz', true);
			for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) await shot(`/settings/${slug}`, slug);
		}
	}
});

test('phone 390px: list, page, jump; no horizontal scroll on any page', async () => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/settings');
	await expect(page.getByTestId('settings-nav').locator('[data-testid^="settings-link-"]')).toHaveCount(10);
	await page.getByTestId('settings-link-agenten-zugriff').click();
	await page.getByTestId('settings-jump-agenten').click();
	await landedOn('agenten');
	for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'agent-access', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) {
		await page.goto(`/settings/${slug}`);
		await expect(page.getByTestId('settings-content').locator('[data-testid^="settings-section-"]').first()).toBeVisible();
		await page.waitForTimeout(300);
		const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
		// Names the outermost element that sticks out, so a red run says where.
		const out = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.closest('pre') || e.tagName === 'PRE').filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 8).map((e) => `${e.tagName} ${Math.round(e.getBoundingClientRect().width)}px ${e.getAttribute('data-testid') ?? ''} ${(e.getAttribute('class') ?? '').slice(0, 80)} «${(e.textContent ?? '').slice(0, 40)}»`));
		expect(w.doc, `${slug} overflows horizontally: ${out.join(' | ')}`).toBeLessThanOrEqual(w.inner);
	}
	await page.setViewportSize({ width: 1280, height: 800 });
});
