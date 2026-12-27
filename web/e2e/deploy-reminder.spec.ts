import { expect, test, type Page } from './support/systemprotokolle';
import { waitForStableVisuals } from './support/visuals';

// Card 44C2DC50: the switch for the reminder about a waiting deploy. Needs a fresh backend database. Run on its own:
//   npx playwright test e2e/deploy-reminder.spec.ts --project=chromium
// Optional: E2E_SHOTS=<dir> writes pictures with the new row marked.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.E2E_SHOTS;
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ locale: 'de-DE' })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Deploy Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
});
test.afterAll(async () => {
	await page?.context().close();
});

/** Pictures for the review: the new row is framed and labelled, so it is found among the others. */
async function shots(name: string) {
	if (!SHOTS) return;
	for (const [width, height] of [[1280, 900], [390, 1200]] as const) {
		await page.setViewportSize({ width, height });
		for (const mode of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: mode });
			const group = page.locator('fieldset', { has: page.getByTestId('pref-deploy_reminder') });
			await group.evaluate((el) => {
				const row = el.querySelector<HTMLElement>('[data-testid="pref-deploy_reminder"]')!.closest('label')!;
				row.style.outline = '3px solid #d6007a';
				row.style.outlineOffset = '-3px';
				row.style.padding = '6px 8px';
				row.style.position = 'relative';
				if (!row.querySelector('[data-mark]')) row.insertAdjacentHTML('beforeend', '<b data-mark style="position:absolute;right:4px;top:-10px;background:#d6007a;color:#fff;padding:0 6px;border-radius:4px;font-size:12px">NEU</b>');
				(document.activeElement as HTMLElement | null)?.blur();
			});
			await waitForStableVisuals(page);
			await group.screenshot({ path: `${SHOTS}/${name}-${width}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await page.emulateMedia({ colorScheme: null });
}

/** A reload right after a click would abort the save, so wait for the server's answer first. */
async function saved(action: () => Promise<void>) {
	const response = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/me/push-prefs') && r.ok());
	await action();
	await response;
}

test('the reminder for a waiting deploy can be switched off and says what it depends on', async () => {
	await page.goto('/settings/notifications');
	const late = page.getByTestId('pref-deploy_reminder');
	await expect(late).toBeChecked();
	await expect(late).toHaveAccessibleDescription('Kommt nur, wenn „Zur Prüfung und Freigabe“ an ist – hier oder im Projekt.');
	await shots('einstellung');

	await saved(() => late.uncheck());
	await page.reload();
	await expect(late).not.toBeChecked();
	await saved(() => late.check());

	await saved(() => page.getByTestId('pref-agent_reviews').uncheck());
	await shots('freigaben-aus');
	await page.reload();
	await expect(page.getByTestId('pref-agent_reviews')).not.toBeChecked();
	await expect(late).toBeChecked();
});
