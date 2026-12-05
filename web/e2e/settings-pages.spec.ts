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

test('Agenten-Zugriff bundles seven sections and jumps within the page', async () => {
	await page.goto('/settings');
	await page.getByTestId('settings-link-agenten-zugriff').click();
	await expect(page).toHaveURL(/\/settings\/agent-access$/);
	await expect(page.getByTestId('view-heading')).toHaveText('Agenten-Zugriff');
	for (const id of ['verbindungen', 'mcp', 'brain-vollmacht', 'projektgruppen', 'webhook', 'github', 'agenten']) await expect(section(id), id).toBeVisible();
	await expect(section('verbindungen').getByText('Claude Code (MacBook)').first()).toBeVisible();
	await expect(section('brain-vollmacht').getByTestId('brain-mandate')).toBeVisible();
	await page.getByTestId('settings-jump-webhook').click();
	await expect(page).toHaveURL(/\/settings\/agent-access#webhook$/);
	await landedOn('webhook');
	await page.getByTestId('settings-jump-brain-vollmacht').click();
	await landedOn('brain-vollmacht');
	await page.goBack();
	await expect(page).toHaveURL(/#webhook$/);
	await landedOn('webhook');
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
	['/settings/brain-mandate', '/settings/agent-access#brain-mandate', 'brain-vollmacht'],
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
	for (const [from, to, id] of MOVED) {
		await page.goto(from);
		await expect(page, from).toHaveURL(new RegExp(`${to.replace(/[#/]/g, '\\$&')}$`));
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
	const mandate = section('brain-vollmacht');
	await groups.getByTestId('pg-new-name').fill('Haus');
	await groups.getByTestId('pg-new-name').press('Enter');
	const group = groups.locator('[data-testid="pg-group"][data-name="Haus"]');
	await expect(group).toBeVisible();
	await mandate.getByTestId('bm-grant-option').click();
	await mandate.getByTestId('bm-group').check();
	await expect(mandate.getByTestId('bm-effective-count')).toContainText('kein Projekt');
	await group.getByRole('checkbox', { name: 'Gartenhaus' }).check();
	await group.getByTestId('pg-save').click();
	await expect(groups.getByTestId('pg-message')).toContainText('gespeichert');
	await expect(mandate.getByTestId('bm-effective-list')).toHaveText('Gartenhaus');

	const apps = section('verbindungen');
	await apps.getByRole('button', { name: 'Zugriff widerrufen' }).click();
	await apps.getByRole('button', { name: 'Zugriff widerrufen' }).last().click();
	await expect(mandate.getByTestId('bm-grant-option')).toHaveCount(0);
	// Connected again, so the following pictures show a real connection.
	await connect(page, 'Claude Code (MacBook)', [projectID]);
});

test('phone 390px: list, page, jump; no horizontal scroll on any page', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/settings');
	await expect(page.getByTestId('settings-nav').locator('[data-testid^="settings-link-"]')).toHaveCount(10);
	await page.getByTestId('settings-link-agenten-zugriff').click();
	await page.getByTestId('settings-jump-agenten').click();
	await landedOn('agenten');
	for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'agent-access', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) {
		await page.goto(`/settings/${slug}`);
		await expect(page.getByTestId('settings-content').locator('[data-testid^="settings-section-"]').first()).toBeVisible();
		await page.waitForLoadState('networkidle').catch(() => undefined);
		const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
		expect(w.doc, `${slug} overflows horizontally`).toBeLessThanOrEqual(w.inner);
	}
	await page.setViewportSize({ width: 1280, height: 800 });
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
				await page.waitForLoadState('networkidle').catch(() => undefined);
				await page.waitForTimeout(600);
				await page.screenshot({ path: name(what), fullPage: full });
			};
			await shot('/settings', 'uebersicht');
			await shot('/settings/agent-access', 'agenten-zugriff');
			await shot('/settings/agent-access#brain-mandate', 'agenten-zugriff-vollmacht');
			await shot('/settings/agent-access', 'agenten-zugriff-ganz', true);
			for (const slug of ['account', 'sign-in', 'appearance', 'teams', 'help', 'admin-accounts', 'admin-server', 'admin-delivery', 'admin-rules']) await shot(`/settings/${slug}`, slug);
		}
	}
});
