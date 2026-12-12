import { expect, test, type Page } from '@playwright/test';

/** Let resize/theme/scroll rendering and finite CSS transitions finish before measuring or recording the layout. */
async function settleLayout(page: Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)));
	});
}

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   E2E_BASE_URL=... npx playwright test e2e/settings-hub.spec.ts --project=chromium
// The backend's OAUTH_ISSUER must equal the origin so the Claude Code check reports "ok".
// Optional: SETTINGS_SHOTS=<dir> writes the documentation screenshots.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.SETTINGS_SHOTS;

test.describe.configure({ mode: 'serial' });
let admin: Page;
let member: Page;
let origin = '';

async function authenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
const shot = async (page: Page, name: string) => {
	if (!SHOTS) return;
	await page.evaluate(() => {
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		window.scrollTo(0, 0);
	});
	await settleLayout(page);
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
async function noOverflow(page: Page, label: string) {
	const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
	expect(w.doc, `${label}: page overflows horizontally`).toBeLessThanOrEqual(w.inner);
}
/** The popover panel lies completely inside the viewport. */
async function panelInViewport(page: Page, name: string) {
	const box = await page.getByRole('dialog', { name }).boundingBox();
	const vp = page.viewportSize()!;
	expect(box, name).not.toBeNull();
	expect(box!.x).toBeGreaterThanOrEqual(0);
	expect(box!.y).toBeGreaterThanOrEqual(0);
	expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
	expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	admin = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' })).newPage();
	await authenticator(admin);
	await admin.goto('/setup');
	await admin.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await admin.getByLabel('Anzeigename').fill('Anna Admin');
	await admin.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(admin.getByTestId('account-menu')).toBeVisible();
	origin = new URL(admin.url()).origin;
});
test.afterAll(async () => {
	await admin?.context().close();
	await member?.context().close();
});

test('hub: the account opens it in one click, groups and one description per entry', async () => {
	await admin.getByTestId('account-menu').click();
	await expect(admin).toHaveURL(/\/settings$/);
	await shot(admin, 'benutzermenue');
	await expect(admin.getByTestId('view-heading')).toHaveText('Einstellungen');
	const nav = admin.getByRole('navigation', { name: 'Einstellungsbereiche' });
	for (const group of ['Dein Konto', 'Verwaltung']) {
		await expect(nav.getByRole('heading', { name: group, exact: true })).toBeVisible();
	}
	// Landing: every visible entry has a card with its description line.
	const cards = admin.getByTestId('settings-landing').getByRole('link');
	// One card per navigation entry (the count follows settingsNav instead of a hard-coded number).
	await expect(cards).toHaveCount(await nav.locator('[data-testid^="settings-link-"]').count());
	await expect(cards).toHaveCount(10);
	await expect(admin.getByTestId('settings-card-anmeldung')).toContainText('Passkeys und Wiederherstellung.');
	await shot(admin, 'einstellungen');
	await nav.getByRole('link', { name: 'Anmeldung' }).click();
	await expect(admin).toHaveURL(/\/settings\/sign-in$/);
	await expect(admin.getByTestId('passkey-item')).toHaveCount(1);
	await expect(nav.getByRole('link', { name: 'Anmeldung' })).toHaveAttribute('aria-current', 'page');
	// The former pages still work as sections: appearance, notifications, email, connected apps, permissions, runners.
	await admin.getByTestId('settings-link-darstellung').click();
	for (const testid of ['appearance', 'notify-settings', 'email-settings']) await expect(admin.getByTestId(testid)).toBeVisible();
	await admin.getByTestId('settings-link-teams').click();
	await expect(admin.getByTestId('access-overview')).toBeVisible();
	await admin.getByTestId('settings-link-agenten-zugriff').click();
	await expect(admin.getByTestId('oauth-grants')).toBeVisible();
	await expect(admin.getByRole('heading', { name: 'Runner koppeln' })).toBeVisible();
});

test('settings search finds entries by keyword', async () => {
	await admin.goto('/settings');
	await admin.getByTestId('settings-search').fill('smtp');
	await expect(admin.getByTestId('settings-search-results').getByRole('link', { name: /^E-Mail-Server/ })).toBeVisible();
	await admin.getByTestId('settings-search').fill('zzzz');
	await expect(admin.getByTestId('settings-search-results')).toContainText('Keine passende Einstellung');
});

test('old /konto paths redirect to the hub', async () => {
	await admin.goto('/konto');
	await expect(admin).toHaveURL(/\/settings$/);
	await admin.goto('/konto/berechtigungen');
	await expect(admin).toHaveURL(/\/settings\/teams#permissions$/);
	await admin.goto('/konto/verwaltung');
	await expect(admin).toHaveURL(/\/settings\/admin-accounts$/);
	await expect(admin.getByTestId('recovery-issue')).toBeVisible();
	await admin.goto('/settings/gibt-es-nicht');
	await expect(admin.getByTestId('settings-notfound')).toBeVisible();
});

test('theme switch in Einstellungen › Darstellung (the account popover is gone, UX concept §4)', async () => {
	await admin.getByTestId('account-menu').click();
	await admin.getByTestId('settings-link-darstellung').click();
	await admin.getByTestId('mode-dark').click();
	await expect(admin.locator('html')).toHaveClass(/dark/);
	await expect(admin.getByTestId('mode-dark')).toHaveAttribute('aria-checked', 'true');
	await shot(admin, 'benutzermenue-dunkel');
	await admin.goto('/help/claude-code');
	await expect(admin.getByTestId('claude-origin')).toBeVisible();
	await shot(admin, 'claude-code-verbinden-dunkel');
	await admin.goto('/settings/appearance');
	await admin.getByTestId('mode-light').click();
	await expect(admin.locator('html')).not.toHaveClass(/dark/);
});

test('help is a group of the settings (UX step 3), reached from the account', async () => {
	await admin.goto('/tasks');
	await admin.getByTestId('account-menu').locator('visible=true').first().click();
	await admin.getByTestId('settings-link-hilfe').click();
	await expect(admin).toHaveURL(/\/settings\/help$/);
	await expect(admin.getByTestId('help-start')).toBeVisible();
	const group = admin.getByTestId('settings-jump');
	for (const name of ['Erste Schritte', 'Tastaturkürzel', 'Agentenhandbuch', 'Über Todolino']) await expect(group.getByRole('link', { name })).toBeVisible();
	await shot(admin, 'hilfe-in-einstellungen');
});

test('keyboard shortcuts page and the ? overlay', async () => {
	await admin.goto('/help/shortcuts');
	await expect(admin).toHaveURL(/\/settings\/help#shortcuts$/);
	await expect(admin.getByTestId('shortcut-list')).toContainText('Aufgabe schnell hinzufügen');
	await admin.goto('/tasks');
	await expect(admin.getByTestId('view-heading')).toBeVisible();
	await admin.keyboard.press('?');
	await expect(admin.getByTestId('shortcuts-overlay')).toBeVisible();
	await expect(admin.getByTestId('shortcuts-overlay')).toContainText('Esc');
	await admin.keyboard.press('Escape');
	await expect(admin.getByTestId('shortcuts-overlay')).toBeHidden();
});

test('Claude Code page shows the real origin, /mcp and checks the connection', async () => {
	await admin.goto('/help/claude-code');
	await expect(admin).toHaveURL(/\/settings\/agent-access#mcp$/);
	await expect(admin.getByTestId('claude-origin')).toHaveText(origin);
	await expect(admin.getByTestId('claude-cmd-marketplace')).toHaveText('/plugin marketplace add MagicalWig34653/todo');
	await expect(admin.getByTestId('claude-cmd-install')).toHaveText('/plugin install todolino@todolino');
	await expect(admin.getByTestId('claude-cmd-mcp')).toHaveText(`claude mcp add --transport http --scope user todolino ${origin}/mcp`);
	await expect(admin.getByTestId('claude-cmd-mcp')).toContainText('/mcp');
	await admin.getByTestId('claude-check').click();
	await expect(admin.getByTestId('claude-check-resource')).toHaveAttribute('data-state', 'ok');
	await expect(admin.getByTestId('claude-check-capabilities')).toHaveAttribute('data-state', 'ok');
	await expect(admin.getByTestId('claude-check-results')).toContainText(`${origin}/mcp`);
	await shot(admin, 'claude-code-verbinden');
	// The same page is part of the settings hub.
	await admin.goto('/settings/mcp');
	await expect(admin.getByTestId('claude-origin')).toHaveText(origin);
});

test('agent manual and about page', async () => {
	await admin.goto('/help/agent-manual');
	await expect(admin.getByTestId('manual-content')).toBeVisible();
	await expect(admin.getByTestId('manual-version')).toContainText('Version');
	await admin.goto('/help/about');
	await expect(admin.getByTestId('about-status')).toHaveText('bereit');
	await expect(admin.getByTestId('about-origin')).toHaveText(origin);
	await expect(admin.getByRole('link', { name: 'Problem melden (GitHub)' })).toHaveAttribute('href', /github\.com\/MagicalWig34653\/todo\/issues/);
	await admin.goto('/help');
	await expect(admin).toHaveURL(/\/settings\/help#getting-started$/);
	await shot(admin, 'hilfe');
	await admin.goto('/help/gibt-es-nicht');
	await expect(admin.getByTestId('settings-notfound')).toBeVisible();
});

test('administration: invitation, system status, honest gaps', async () => {
	await admin.goto('/settings/admin-invitations');
	await admin.getByTestId('invite-create').click();
	const code = (await admin.getByTestId('invite-code').innerText()).trim();
	expect(code.length).toBeGreaterThan(20);
	await expect(admin.getByTestId('invite-link')).toHaveText(`${origin}/setup#code=${encodeURIComponent(code)}`);
	await expect(admin.getByTestId('invite-row')).toHaveCount(1);
	// A second invitation is withdrawn again; the first (used below) stays valid.
	await admin.getByTestId('invite-create').click();
	await expect(admin.getByTestId('invite-row')).toHaveCount(2);
	const secondID = await admin.getByTestId('invite-result').getAttribute('data-id');
	await admin.locator(`[data-testid=invite-row][data-id="${secondID}"]`).getByTestId('invite-withdraw').click();
	await expect(admin.getByTestId('invite-info')).toHaveText('Die Einladung wurde zurückgezogen.');
	await expect(admin.getByTestId('invite-row')).toHaveCount(1);
	await admin.getByTestId('settings-link-verwaltung-server').click();
	await expect(admin.getByTestId('admin-system-status')).toHaveText('bereit');
	await admin.getByTestId('settings-link-verwaltung-zustellung').click();
	await expect(admin.getByTestId('server-settings-mail')).toBeVisible();
	await expect(admin.getByTestId('server-settings-push')).toBeVisible();
	await admin.getByTestId('settings-link-verwaltung-regeln').click();
	await expect(admin.getByTestId('server-settings-attachments')).toBeVisible();
	await shot(admin, 'verwaltung');
	await admin.getByTestId('settings-link-verwaltung-konten').click();
	await expect(admin.getByTestId('admin-accounts')).toBeVisible();
	// The only account is the administrator; revoking the last administrator is refused.
	await expect(admin.getByTestId('admin-accounts').locator('li')).toHaveCount(1);
	await admin.locator('[data-testid^="admin-toggle-"]').click();
	await expect(admin.getByText('Mindestens ein Administrator muss bleiben.')).toBeVisible();

	// A second account registers with the invitation and gets no administration.
	member = await (await admin.context().browser()!.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' })).newPage();
	await authenticator(member);
	await member.goto(`/setup?token=${code}`);
	await member.getByLabel('Anzeigename').fill('Max Mitglied');
	await member.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(member.getByTestId('account-menu')).toBeVisible();
});

test('non-admins see no administration, neither in menu, hub nor by URL', async () => {
	await member.getByTestId('account-menu').click();
	await expect(member).toHaveURL(/\/settings$/);
	await member.goto('/settings');
	await expect(member.getByRole('navigation', { name: 'Einstellungsbereiche' }).getByRole('heading', { name: 'Verwaltung' })).toHaveCount(0);
	// Members get the same cards as the navigation lists for them, and none of the administration entries.
	await expect(member.getByTestId('settings-landing').getByRole('link')).toHaveCount(await member.getByRole('navigation', { name: 'Einstellungsbereiche' }).locator('[data-testid^="settings-link-"]').count());
	await expect(member.locator('[data-testid^="settings-link-verwaltung"]')).toHaveCount(0);
	await member.goto('/settings/admin-invitations');
	await expect(member.getByTestId('admin-denied')).toBeVisible();
	await expect(member.getByTestId('invite-create')).toHaveCount(0);
	await member.goto('/konto/verwaltung');
	await expect(member.getByTestId('admin-denied')).toBeVisible();
	await expect(member.getByTestId('recovery-issue')).toHaveCount(0);
});

test('mobile 390px: list then detail, menus inside the viewport, no horizontal scroll', async () => {
	await member.setViewportSize({ width: 390, height: 844 });
	await member.goto('/settings');
	// List screen: entries with descriptions, no content column yet.
	await expect(member.getByTestId('settings-nav')).toBeVisible();
	await expect(member.getByTestId('settings-content')).toBeHidden();
	await expect(member.getByTestId('settings-link-anmeldung')).toContainText('Passkeys und Wiederherstellung');
	await noOverflow(member, 'settings list');
	await shot(member, 'einstellungen-mobil');
	await member.getByTestId('settings-link-anmeldung').click();
	await expect(member).toHaveURL(/\/settings\/sign-in$/);
	await expect(member.getByTestId('settings-nav')).toBeHidden();
	await expect(member.getByTestId('passkey-item')).toHaveCount(1);
	await noOverflow(member, 'sign-in');
	await member.getByTestId('settings-back').click();
	await expect(member).toHaveURL(/\/settings$/);
	await member.getByTestId('settings-link-agenten-zugriff').click();
	await expect(member.getByTestId('claude-cmd-mcp')).toBeVisible();
	await noOverflow(member, 'claude code');
	await shot(member, 'claude-code-mobil');
	// Phone: the header keeps "+" and the avatar (UX step 1); the avatar opens the settings, help is a group there (step 3).
	await member.getByTestId('account-menu').click();
	await expect(member).toHaveURL(/\/settings$/);
	await member.getByTestId('settings-link-hilfe').click();
	await expect(member).toHaveURL(/\/settings\/help$/);
	await expect(member.getByTestId('help-start')).toBeVisible();
	await member.goto('/settings');
	await expect(member.getByTestId('settings-link-hilfe')).toBeVisible();
	await noOverflow(member, 'settings list with help');
	await member.getByTestId('settings-link-hilfe').click();
	await expect(member.getByTestId('about')).toBeVisible();
	await noOverflow(member, 'about');
});
