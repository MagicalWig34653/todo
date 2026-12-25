import { expect, test, type Page, type Request } from './support/systemprotokolle';
import { connect } from './support/oauth';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';
import { inProjectMenu } from './support/project';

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
	// The row already names the connection.
	await expect(row.getByTestId('bm-form-card')).toContainText('dieselbe Verbindung');
	await expect(row.getByTestId('bm-form-card')).not.toContainText('Wähle die Verbindung');
	await row.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await row.getByTestId('bm-save').click();
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(row.getByTestId('bm-scope')).toContainText('Gartenhaus');
	await expect(row.getByTestId('bm-granted')).toBeHidden();
	// With its triangle, so it reads as something that opens.
	await expect(row.getByTestId('bm-details').locator('summary')).toHaveCSS('display', 'list-item');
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

// Card F8AD5305: the accent is fixed and there is no glow, neither beside the agents nor under Darstellung.
test('neither the agent pages nor Darstellung offer a colour or a glow', async () => {
	const pictures = process.env.E2E_PICTURES;
	for (const [slug, id] of [['agent-access', 'agenten'], ['appearance', 'darstellung']] as const) {
		await page.goto(`/settings/${slug}`);
		await expect(section(id)).toBeVisible();
		await expect(page.getByText(/^Wird geladen/)).toHaveCount(0, { timeout: 15_000 });
		await expect(page.locator('[data-slot="card"][aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
		const content = page.getByTestId('settings-content');
		await expect(content.locator('[data-testid^="accent-"], [data-testid^="glow-"], input[type="color"]')).toHaveCount(0);
		await expect(content.getByText(/Akzentfarbe|Farbwahl|Leuchteffekt|Glow/)).toHaveCount(0);
		if (!pictures) continue;
		for (const [width, height, device] of [[1280, 800, 'computer'], [390, 844, 'handy']] as const) {
			for (const scheme of ['light', 'dark'] as const) {
				await page.setViewportSize({ width, height });
				await page.emulateMedia({ colorScheme: scheme });
				await waitForStableVisuals(page);
				await page.screenshot({ path: `${pictures}/settings-${slug}-${device}-${scheme}.png`, fullPage: true });
			}
		}
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.emulateMedia({ colorScheme: null });
	}
});

test('a section never repeats its own heading', async () => {
	test.setTimeout(90_000);
	for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'agent-access', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) {
		await page.goto(`/settings/${slug}`);
		await expect(page.getByTestId('settings-content').locator('[data-testid^="settings-section-"]').first()).toBeVisible();
		await expect(page.getByText(/^Wird geladen/)).toHaveCount(0, { timeout: 15_000 });
		await expect(page.locator('[data-slot="card"][aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
		await waitForStableVisuals(page);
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
		['Agenten und Geräte verwalten', /\/settings\/agent-access#agents$/, 'agenten']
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
	// One button with this name, not a second one under the session list.
	await expect(section('sitzungen').getByRole('button', { name: 'Abmelden', exact: true })).toHaveCount(1);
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
	await expect(toggle).toHaveClass(/surface-key/);
	await page.setViewportSize({ width: 1280, height: 800 });
	// On the computer the actions move below rather than squeezing the name and the ID.
	for (const code of await page.locator('li[data-testid^="admin-account-"] code').all()) {
		expect((await code.boundingBox())!.height, 'the account ID takes at most two lines').toBeLessThan(40);
	}
});

test('a mandate without any project left says so and offers the next step', async () => {
	const res = await page.request.post('/v1/projects', { data: { name: 'Kurzprojekt' }, headers: { 'Content-Type': 'application/json' } });
	const short = ((await res.json()) as { id: string }).id;
	const other = await connect(page, 'Codex (Büro)', [short]);
	const put = await page.request.put('/v1/settings/brain-mandate', { data: { grantID: other.grantID, projectIDs: [short] }, headers: { 'Content-Type': 'application/json' } });
	expect(put.ok(), await put.text()).toBeTruthy();
	const del = await page.request.delete(`/v1/projects/${short}`, { headers: { 'Content-Type': 'application/json' } });
	expect(del.ok(), await del.text()).toBeTruthy();
	await page.goto('/settings/agent-access');
	const row = rowOf('Codex (Büro)');
	await expect(row.getByTestId('bm-scope-empty')).toContainText('wirkt zurzeit nirgends');
	await expect(row.getByTestId('bm-scope-empty')).toContainText('Schalter');
	await expect(row.getByTestId('bm-edit')).toBeVisible();
	await expect(row.getByTestId('oauth-projects')).toHaveText('Projekte: keine');
	await row.getByTestId('bm-switch').click();
	await row.getByTestId('bm-revoke-go').click();
	await expect(row.getByTestId('bm-scope-empty')).toHaveCount(0);
});

test('a failed mandate save is reported in the row it belongs to', async () => {
	await page.route('**/v1/settings/brain-mandate', (route) => (route.request().method() === 'PUT' ? route.fulfill({ status: 500, body: '' }) : route.continue()));
	await page.goto('/settings/agent-access');
	const row = rowOf('Claude Code (MacBook)').first();
	await row.getByTestId('bm-switch').click();
	await row.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await row.getByTestId('bm-save').click();
	await expect(row.getByTestId('bm-error')).toBeVisible();
	await page.unroute('**/v1/settings/brain-mandate');
});

// Security review: a late preview of one connection must not count for the next one's form.
test('a late project preview does not reach another connection\'s form', async () => {
	await connect(page, 'Codex (Zweit)', [projectID]);
	await page.goto('/settings/agent-access');
	const first = rowOf('Claude Code (MacBook)').first();
	const firstPreview = page.waitForResponse((r) => r.url().endsWith('/project-selection/preview'));
	await first.getByTestId('bm-switch').click();
	await expect(first.getByTestId('bm-project-list')).toBeVisible();
	await (await firstPreview).finished();
	let release = () => {};
	const held = new Promise<void>((r) => (release = r));
	let hold = true;
	let heldRequest: Request | undefined;
	await page.route('**/project-selection/preview', async (route) => {
		if (hold) {
			hold = false;
			heldRequest = route.request();
			await held;
		}
		await route.continue();
	});
	const heldPreview = page.waitForResponse((r) => r.request() === heldRequest);
	await first.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await expect.poll(() => hold).toBe(false);
	const second = rowOf('Codex (Zweit)').first();
	const secondPreview = page.waitForResponse((r) => r.url().endsWith('/project-selection/preview'));
	await second.getByTestId('bm-switch').click();
	await expect(second.getByTestId('bm-form')).toBeVisible();
	await (await secondPreview).finished();
	release();
	await (await heldPreview).finished();
	await waitForStableVisuals(page);
	expect(hold, 'the first preview was held back').toBe(false);
	await expect(second.getByTestId('bm-save')).toBeDisabled();
	await second.getByTestId('bm-project-list').getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await expect(second.getByTestId('bm-save')).toBeEnabled();
	await page.unroute('**/project-selection/preview');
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
	// From here on one connection again: the tests above added their own.
	const grants = (await (await page.request.get('/oauth/grants')).json()) as { id: string; client_name?: string; name?: string; revoked: boolean }[];
	for (const g of grants.filter((x) => !x.revoked && !JSON.stringify(x).includes('Claude Code (MacBook)'))) {
		const r = await page.request.delete(`/oauth/grants/${g.id}`, { headers: { 'Content-Type': 'application/json' } });
		expect(r.ok(), await r.text()).toBeTruthy();
	}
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
	const mandate = rowOf('Claude Code (MacBook)').first();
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
	await rowOf('Claude Code (MacBook)').first().getByTestId('oauth-edit').click();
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

// Loading and failing must not look like "nothing is connected".
test('connections: loading is named, a failed load offers to try again', async () => {
	let fail = true;
	await page.route('**/oauth/grants', async (route) => {
		if (route.request().method() !== 'GET') return route.continue();
		await new Promise((r) => setTimeout(r, 1500));
		return fail ? route.fulfill({ status: 500, body: '' }) : route.continue();
	});
	await page.goto('/settings/agent-access');
	const apps = section('verbindungen');
	await expect(apps.getByTestId('oauth-loading')).toHaveAttribute('aria-busy', 'true');
	await expect(apps).not.toContainText('Keine Anwendung verbunden');
	await expect(apps.getByTestId('oauth-load-error')).toContainText('Die Verbindungen konnten nicht geladen werden.');
	await expect(apps).not.toContainText('Keine Anwendung verbunden');
	// One failure, one message: no second, generic one on top.
	await expect(page.getByText('Etwas ist schiefgelaufen')).toHaveCount(0);
	fail = false;
	await apps.getByTestId('oauth-load-error').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(rowOf('Claude Code (MacBook)').first()).toBeVisible({ timeout: 15_000 });
	await expect(apps.getByTestId('oauth-load-error')).toHaveCount(0);
	await page.unroute('**/oauth/grants');
});

test('pictures', async ({ browser }) => {
	test.skip(!SHOTS, 'set SETTINGS_PAGES_SHOTS');
	test.setTimeout(1_200_000);
	const api = async <T>(method: 'post' | 'put' | 'delete' | 'get', url: string, data?: unknown): Promise<T> => {
		const r = await page.request[method](url, { headers: { 'Content-Type': 'application/json' }, ...(data ? { data } : {}) });
		expect(r.ok(), `${url}: ${await r.text()}`).toBeTruthy();
		return (await r.text() ? await r.json() : undefined) as T;
	};
	// Real content: one connection that decides in two projects, one whose only project is gone, one without a mandate.
	for (const g of (await api<{ id: string; revoked: boolean }[]>('get', '/oauth/grants')).filter((x) => !x.revoked)) await api('delete', `/oauth/grants/${g.id}`);
	const roof = (await api<{ id: string }>('post', '/v1/projects', { name: 'Dachausbau' })).id;
	const gone = (await api<{ id: string }>('post', '/v1/projects', { name: 'Umzug' })).id;
	const mac = await connect(page, 'Claude Code (Mac mini)', [projectID, roof]);
	const brain = await connect(page, 'Brain (Server)', [gone]);
	await connect(page, 'Codex (Laptop)', [projectID]);
	await api('put', '/v1/settings/brain-mandate', { grantID: mac.grantID, projectIDs: [projectID, roof] });
	await api('put', '/v1/settings/brain-mandate', { grantID: brain.grantID, projectIDs: [gone] });
	await api('delete', `/v1/projects/${gone}`);
	const token = (await api<{ token: string }>('post', '/v1/invitations', {})).token;
	const other = await signedInPage(browser, 'Ben Benutzer', token);
	// A team and a shared project, so that Teams, access and the share dialog have rows to show.
	const ben = (await (await other.request.get('/v1/me')).json()) as { id: string };
	const team = (await api<{ id: string }>('post', '/v1/teams', { name: 'Bauteam' })).id;
	await api('put', `/v1/projects/${projectID}/grants`, { principalType: 'team', principalID: team, role: 'edit' });
	await api('put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: ben.id, role: 'read' });

	for (const [width, height, device] of [[1280, 800, 'computer'], [820, 1180, 'tablet'], [390, 844, 'handy']] as const) {
		for (const scheme of ['light', 'dark'] as const) {
			const look = `${device}-${scheme === 'light' ? 'hell' : 'dunkel'}`;
			for (const p of [page, other]) {
				await p.setViewportSize({ width, height });
				await p.emulateMedia({ colorScheme: scheme });
			}
			/** The real screenshot with a caption bar above it (view, device, what to check); the app itself is not changed. */
			const picture = async (what: string, view: string, check: string, from: Page = page, address?: string) => {
				const png = (await from.screenshot()).toString('base64');
				const frame = await (await browser.newContext({ viewport: { width, height: 200 } })).newPage();
				const lines = [`${view} · ${{ computer: 'Computer 1280 px', tablet: 'Tablet 820 px', handy: 'Handy 390 px' }[device]} · ${scheme === 'light' ? 'hell' : 'dunkel'}`, `Hier prüfen: ${check}`, ...(address ? [address] : [])];
				await frame.setContent(`<body style="margin:0"><div style="font:14px/1.4 system-ui;background:#fde68a;color:#111;padding:8px 12px">${lines.map((l, i) => `<div style="font-weight:${i === 1 ? 700 : 400}">${l}</div>`).join('')}</div><img style="display:block;width:${width}px" src="data:image/png;base64,${png}"></body>`);
				await frame.locator('img').evaluate((i: HTMLImageElement) => i.decode());
				await frame.screenshot({ path: `${SHOTS}/${what}-${look}.png`, fullPage: true });
				await frame.context().close();
			};
			/** Pictures show content, so wait until no section is loading any more. */
			const settled = async (p: Page = page) => {
				await expect(p.getByTestId('settings-hub')).toBeVisible();
				await waitForStableVisuals(p);
				await expect(p.getByText(/^Wird geladen/)).toHaveCount(0, { timeout: 15_000 });
				await expect(p.locator('[data-slot="card"][aria-busy="true"]')).toHaveCount(0, { timeout: 15_000 });
				await waitForStableVisuals(p);
			};
			const open = async (url: string, p: Page = page) => {
				await p.goto('/tasks');
				await p.goto(url);
				await settled(p);
			};
			const row = (name: string) => rowOf(name).first();
			const toTop = async (target: ReturnType<typeof row>) => {
				await target.evaluate((e) => e.scrollIntoView({ block: 'start' }));
				await page.evaluate(() => window.scrollBy(0, -70));
				await waitForStableVisuals(page);
			};

			await open('/settings');
			await picture('uebersicht', 'Einstellungen, Übersicht', 'zehn Seiten, Verwaltung getrennt.');
			await open('/settings/agent-access');
			await picture('agenten-zugriff', 'Einstellungen › Agenten-Zugriff', 'je Verbindung eine Zeile mit Projekten und Schalter „Vollmacht“, ohne Scrollen erreichbar.');
			await toTop(row('Claude Code (Mac mini)'));
			await picture('vollmacht-aktiv', 'Agenten-Zugriff, Verbindung mit Vollmacht', 'Schalter an, Projekte im Umfang, „Zugriff ändern“ und „Vollmacht-Umfang ändern“ heißen verschieden.');
			await row('Claude Code (Mac mini)').getByTestId('bm-details').locator('summary').click();
			await toTop(row('Claude Code (Mac mini)').getByTestId('bm-details'));
			await picture('vollmacht-details', 'Agenten-Zugriff, Details aufgeklappt', 'Daten der Vollmacht und Zustimmungstext klappen in der Zeile auf.');
			await open('/settings/agent-access');
			await row('Codex (Laptop)').getByTestId('bm-switch').click();
			// The whole row must fit: connection name, switch, project choice and the button that really switches on.
			await page.setViewportSize({ width, height: device === 'handy' ? 1800 : 1300 });
			await toTop(row('Codex (Laptop)'));
			const inView = async (target: ReturnType<typeof row>) => {
				const box = await target.boundingBox();
				expect(box, 'element has a box').not.toBeNull();
				expect(box!.y).toBeGreaterThanOrEqual(0);
				expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
			};
			await inView(row('Codex (Laptop)').getByText('Codex (Laptop)').first());
			await inView(row('Codex (Laptop)').getByTestId('bm-switch'));
			await inView(row('Codex (Laptop)').getByTestId('bm-form-card').getByText('Projekte', { exact: false }).first());
			await inView(row('Codex (Laptop)').getByTestId('bm-save'));
			await picture('vollmacht-einschalten', 'Agenten-Zugriff, Schalter gerade betätigt', 'Verbindungsname, Schalter, Projektwahl und Knopf „Vollmacht erteilen“ in der Zeile; erst der Knopf schaltet ein.');
			await page.setViewportSize({ width, height });
			await open('/settings/agent-access');
			await toTop(row('Brain (Server)'));
			await picture('vollmacht-ohne-projekt', 'Agenten-Zugriff, Vollmacht ohne Projekt', 'der Hinweis sagt, dass die Vollmacht nirgends wirkt, und nennt beide Wege.');

			await open('/settings/teams#permissions');
			await picture('berechtigungen', 'Teams & Freigaben › Berechtigungen', 'drei Knöpfe, die Teams stehen nur einmal darüber.');
			for (const [button, what, where] of [
				['Anwendungen verwalten', 'nach-anwendungen', 'Agenten-Zugriff, Verbindungen'],
				['Sicherheit verwalten', 'nach-sicherheit', 'Anmeldung'],
				['Agenten und Geräte verwalten', 'nach-agenten', 'Agenten-Zugriff, Agenten & Runner']
			] as const) {
				await open('/settings/teams#permissions');
				await section('berechtigungen').getByRole('button', { name: button }).click();
				await settled();
				await picture(what, `nach Klick auf „${button}“`, `man steht bei ${where}.`, page, `Adresse danach: ${new URL(page.url()).pathname}${new URL(page.url()).hash}`);
			}
			await page.goto('/tasks');
			await page.goto('/settings/webhook');
			await expect(page).toHaveURL(/agent-access#webhook$/);
			await settled();
			await picture('alte-adresse', 'Altes Lesezeichen geöffnet', 'der Abschnitt „Webhook“ steht oben.', page, `Aufgerufen: /settings/webhook → Adresse danach: ${new URL(page.url()).pathname}${new URL(page.url()).hash}`);

			for (const [slug, view, check] of [
				['account', 'Konto', 'Karten, Felder und Knöpfe wie in der Vorlage.'],
				['sign-in', 'Anmeldung', 'Passkeys und Sitzungen als Zeilen in Karten, Knöpfe als Tasten.'],
				['appearance', 'Darstellung & Mitteilungen', 'Karten im neuen Stil; die Auswahlleisten folgen später.'],
				['teams', 'Teams & Freigaben', 'Teams als Tasten, Zugriff in Karten.'],
				['help', 'Hilfe', 'Abschnitte als Karten.'],
				['admin-accounts', 'Verwaltung › Konten', 'Konten als Zeilen, Aktionen als Tasten, Namen gut lesbar.'],
				['admin-server', 'Verwaltung › Server', 'Felder eingelassen, Hauptknopf dunkel bzw. hell.'],
				['admin-delivery', 'Verwaltung › Zustellung', 'Felder eingelassen, Hauptknopf dunkel bzw. hell.'],
				['admin-rules', 'Verwaltung › Regeln', 'Felder und Häkchen im neuen Stil.']
			]) {
				await open(`/settings/${slug}`);
				await picture(slug, view, check);
			}
			await open('/settings/teams');
			await section('teams').getByTestId('team-item').filter({ hasText: 'Bauteam' }).click();
			await settled();
			await picture('team', 'Teams & Freigaben, Team gewählt', 'gewähltes Team als gefüllte Taste, Mitglieder in eingelassenen Zeilen.');
			await page.goto(`/project/${projectID}`);
			await (await inProjectMenu(page, 'share-open')).click();
			await expect(page.getByTestId('share-dialog').getByTestId('grant').first()).toBeVisible();
			await waitForStableVisuals(page);
			await picture('freigeben', 'Projekt › Freigeben', 'Personen, Hinzufügen-Feld und Rollen im neuen Stil.');
			await open('/settings/account#sessions');
			await picture('abmelden', 'Konto › Sitzungen', '„Abmelden“ steht auf der Seite Konto.');

			await open('/settings', other);
			await picture('nicht-admin-uebersicht', 'Konto ohne Administratorrolle', 'sechs Seiten, keine Verwaltung.', other);
			await open('/settings/agent-access', other);
			await expect(other.getByText('Keine Anwendung verbunden.')).toBeVisible();
			await picture('leer', 'Agenten-Zugriff ohne Verbindung', 'leerer Zustand mit Weg zum Verbinden darüber.', other);
			await open('/settings/admin-accounts', other);
			await picture('nicht-admin-verwaltung', 'Konto ohne Administratorrolle, Adresse der Verwaltung aufgerufen', 'klare Absage statt Inhalt.', other);

			await page.route('**/oauth/grants', async (route) => {
				await new Promise((r) => setTimeout(r, 6000));
				await route.fulfill({ status: 500, body: '' });
			});
			await page.goto('/tasks');
			await page.goto('/settings/agent-access');
			await expect(section('verbindungen').getByTestId('oauth-loading')).toBeVisible();
			await picture('laden', 'Agenten-Zugriff, Verbindungen laden', 'Platzhalter-Karte statt „Keine Anwendung verbunden“.');
			await expect(section('verbindungen').getByTestId('oauth-load-error')).toBeVisible({ timeout: 15_000 });
			await waitForStableVisuals(page);
			await picture('fehler', 'Agenten-Zugriff, Laden fehlgeschlagen', 'Meldung mit „Erneut versuchen“.');
			await page.unroute('**/oauth/grants');
		}
	}
	await other.context().close();
});

test('resizing the window ends the hold on a jumped-to section: scrolling on is not pulled back', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/tasks');
	await page.goto('/settings/webhook');
	await landedOn('webhook');
	await page.setViewportSize({ width: 390, height: 844 });
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await waitForStableVisuals(page);
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY)).toBeLessThanOrEqual(2);
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('between phone and desktop (768px) a settings page keeps the whole width and nothing scrolls sideways', async () => {
	test.setTimeout(90_000);
	await page.setViewportSize({ width: 768, height: 1024 });
	for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'agent-access', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) {
		await page.goto(`/settings/${slug}`);
		await expect(page.getByTestId('settings-content').locator('[data-testid^="settings-section-"]').first()).toBeVisible();
		await waitForStableVisuals(page);
		const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
		expect(w.doc, `${slug} overflows horizontally`).toBeLessThanOrEqual(w.inner);
	}
	await page.setViewportSize({ width: 390, height: 844 });
	// WCAG 2.5.8 and the phone: the way back is a full touch target.
	expect((await page.getByTestId('settings-back').boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await page.setViewportSize({ width: 1280, height: 800 });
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
		await waitForStableVisuals(page);
		const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
		// Names the outermost element that sticks out, so a red run says where.
		const out = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.closest('pre') || e.tagName === 'PRE').filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 8).map((e) => `${e.tagName} ${Math.round(e.getBoundingClientRect().width)}px ${e.getAttribute('data-testid') ?? ''} ${(e.getAttribute('class') ?? '').slice(0, 80)} «${(e.textContent ?? '').slice(0, 40)}»`));
		expect(w.doc, `${slug} overflows horizontally: ${out.join(' | ')}`).toBeLessThanOrEqual(w.inner);
	}
	await page.setViewportSize({ width: 1280, height: 800 });
});
