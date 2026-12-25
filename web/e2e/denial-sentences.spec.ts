import { expect, test, type Page } from './support/systemprotokolle';
import { inProjectMenu, openView } from './support/project';

// Card 5FB995A1: a restricted person reads at the lock what is missing and who can change it. Needs a fresh database.
// The pictures (restricted person, light and dark, desktop and phone width) go to SHOTS or E2E_PICTURES. The server's own
// sentence is covered by Tests/TodoKitTests/DenialSentenceTests.swift, so this spec also runs against an older backend image.
const SHOTS = process.env.SHOTS ?? process.env.E2E_PICTURES;
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SENTENCE = 'Dafür brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.';

test.describe.configure({ mode: 'serial' });
let owner: Page;
let guest: Page;
let projectID = '';
let taskID = '';

async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
async function api(page: Page, method: 'post' | 'put', url: string, data: unknown = {}) {
	const res = await page.request[method](url, { data, headers: { 'Content-Type': 'application/json' } });
	expect(res.ok(), `${method} ${url}: ${await res.text()}`).toBeTruthy();
	return res.status() === 204 ? null : res.json();
}
/** One picture per colour scheme and width; "Hier prüfen" is in the file name. */
async function shots(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		await guest.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await guest.waitForTimeout(700); // the theme change fades; a picture taken during it mixes both themes
		await guest.screenshot({ path: `${SHOTS}/denial-${name}-${scheme}.png`, animations: 'disabled' });
	}
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	owner = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
	await virtualAuthenticator(owner);
	await owner.goto('/setup');
	await owner.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await owner.getByLabel('Anzeigename').fill('Lino');
	await owner.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(owner.getByTestId('account-menu')).toBeVisible();
	const { token } = (await api(owner, 'post', '/v1/invitations')) as { token: string };
	guest = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
	await virtualAuthenticator(guest);
	await guest.goto(`/setup?token=${token}`);
	await guest.getByLabel('Anzeigename').fill('Vaty');
	await guest.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(guest.getByTestId('account-menu')).toBeVisible();
	const guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;

	projectID = ((await api(owner, 'post', '/v1/projects', { name: 'Website Sommerfest' })) as { id: string }).id;
	taskID = ((await api(owner, 'post', '/v1/tasks', { projectID, title: 'Programm auf die Startseite setzen' })) as { id: string }).id;
	await api(owner, 'post', '/v1/tasks', { projectID, title: 'Fotos vom letzten Jahr auswählen' });
	await api(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: guestID, role: 'read' });
});
test.afterAll(async () => {
	await owner?.context().close();
	await guest?.context().close();
});

test('project page: banner and menu name the missing role and who manages', async () => {
	await guest.goto(`/project/${projectID}`);
	await expect(guest.getByTestId('access-banner')).toContainText('Lino verwaltet das Projekt und kann dir eine höhere Rolle geben.');
	await inProjectMenu(guest, 'project-menu-lock');
	await expect(guest.getByTestId('project-menu-lock')).toHaveText('Dafür brauchst du Verwalten. Du hast Lesen. Lino verwaltet das Projekt.');
	await shots('project-menu');
	await guest.keyboard.press('Escape');
	await openView(guest, 'board');
	await expect(guest.getByTestId('template-status')).toBeDisabled();
	await expect(guest.getByTestId('template-lock')).toHaveText(SENTENCE);
	await shots('board');
});

test('card: the lock says it at the card, also on a phone', async () => {
	await guest.goto(`/project/${projectID}/list?card=task:${taskID}`);
	await expect(guest.getByTestId('side-readonly')).toHaveText(SENTENCE);
	await shots('card');
	await guest.setViewportSize({ width: 390, height: 844 });
	await guest.getByTestId('side-readonly').scrollIntoViewIfNeeded();
	await shots('card-phone');
	expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
	await guest.setViewportSize({ width: 1280, height: 800 });
});

test('sharing: who changes it is named', async () => {
	await guest.goto(`/project/${projectID}`);
	await (await inProjectMenu(guest, 'share-open')).click();
	await expect(guest.getByTestId('no-manage')).toHaveText('Freigaben ändert, wer verwaltet: Lino.');
	await shots('sharing');
	await guest.keyboard.press('Escape');
});
