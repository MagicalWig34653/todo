import { expect, test, type Page } from './support/systemprotokolle';
import { chooseMode, inProjectMenu, openView } from './support/project';

// Card 5FB995A1: a restricted person reads at the lock what is missing and who can change it. Needs a fresh database.
// The pictures (restricted person, light and dark, desktop, tablet and phone width) go to SHOTS or E2E_PICTURES. The last
// test reads the server's own sentence; an older backend image has none, so run this against a backend of this branch.
const SHOTS = process.env.SHOTS ?? process.env.E2E_PICTURES;
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SENTENCE = 'Dafür brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.';

test.describe.configure({ mode: 'serial' });
let owner: Page;
let guest: Page;
let projectID = '';
let taskID = '';
let reviewTaskID = '';
let questionTaskID = '';
let planTaskID = '';
let childID = '';
let guestID = '';
const DESKTOP = { width: 1280, height: 800 };

async function virtualAuthenticator(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
}
async function api(page: Page, method: 'post' | 'put' | 'patch', url: string, data: unknown = {}) {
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

async function phone(testid: string, name: string) {
	await guest.setViewportSize({ width: 390, height: 844 });
	await guest.getByTestId(testid).scrollIntoViewIfNeeded();
	await shots(name);
	expect(await guest.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
	await guest.setViewportSize(DESKTOP);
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
	guestID = ((await (await guest.request.get('/v1/me')).json()) as { id: string }).id;

	projectID = ((await api(owner, 'post', '/v1/projects', { name: 'Website Sommerfest' })) as { id: string }).id;
	taskID = ((await api(owner, 'post', '/v1/tasks', { projectID, title: 'Programm auf die Startseite setzen' })) as { id: string }).id;
	await api(owner, 'post', '/v1/tasks', { projectID, title: 'Fotos vom letzten Jahr auswählen' });
	await api(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: guestID, role: 'read' });
	const task = async (title: string) => ((await api(owner, 'post', '/v1/tasks', { projectID, title })) as { id: string }).id;
	reviewTaskID = await task('Plakat abnehmen');
	await api(owner, 'post', `/v1/tasks/${reviewTaskID}/review`, { summary: 'Das Plakat ist fertig und wartet auf die Abnahme.' });
	questionTaskID = await task('Farbe der Einladung');
	await api(owner, 'post', `/v1/tasks/${questionTaskID}/questions`, { prompt: 'Welche Farbe soll die Einladung bekommen?', options: ['Sommergelb', 'Himmelblau'] });
	planTaskID = await task('Anmeldung zum Kuchenbuffet');
	await api(owner, 'put', `/v1/tasks/${planTaskID}/plan`, { body: 'Ein kurzes Formular mit Name und Kuchen, danach eine Liste für das Team.' });
	const ordered = await task('Getränke bestellen');
	const planning = (await (await owner.request.get(`/v1/planning/tasks/${ordered}`)).json()) as { task: { version: number } };
	const noon = new Date();
	noon.setHours(12, 0, 0, 0);
	await api(owner, 'patch', `/v1/tasks/${ordered}/schedule`, { version: planning.task.version, plannedAt: noon.toISOString(), plannedAllDay: true });
	await api(owner, 'post', `/v1/projects/${projectID}/deploy-targets`, { name: 'Webserver', stage: 'test', protocol: 'sftp', host: 'example.com', port: 22, basePath: 'site', username: 'deploy', password: 'invented-e2e-password' });
	childID = ((await api(owner, 'post', '/v1/projects', { name: 'Flyer', parentID: projectID })) as { id: string }).id;
	await api(owner, 'put', `/v1/projects/${childID}/grants`, { principalType: 'person', principalID: guestID, role: 'manage' });
	const teamID = ((await api(owner, 'post', '/v1/teams', { name: 'Festausschuss' })) as { id: string }).id;
	await api(owner, 'put', `/v1/teams/${teamID}/members`, { userID: guestID, isAdmin: false });
	await api(guest, 'post', `/v1/teams/${teamID}/accept`);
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

test('review and question: nobody is offered a click the server would refuse', async () => {
	await guest.goto(`/project/${projectID}/list?card=task:${reviewTaskID}`);
	await expect(guest.getByTestId('review-accept')).toHaveCount(0);
	await expect(guest.getByTestId('review-locked')).toHaveText('Zum Entscheiden brauchst du Bearbeiten. Du hast Lesen. Lino verwaltet das Projekt.');
	await expect(guest.getByTestId('review-note')).toHaveCount(0);
	await expect(guest.getByTestId('handover-lock').first()).toHaveText('Weitergeben braucht Bearbeiten im Projekt. Lino verwaltet es.');
	await guest.getByTestId('review-locked').scrollIntoViewIfNeeded();
	await shots('review');
	await phone('review-locked', 'review-phone');
	await guest.setViewportSize({ width: 820, height: 1180 });
	await guest.getByTestId('review-locked').scrollIntoViewIfNeeded();
	await shots('review-tablet');
	await guest.setViewportSize(DESKTOP);
	await guest.goto(`/project/${projectID}/list?card=task:${questionTaskID}`);
	await expect(guest.getByTestId('question-choices')).toBeVisible();
	await expect(guest.getByTestId('question-option')).toHaveCount(0);
	await expect(guest.getByTestId('question-locked')).toHaveText('Dafür brauchst du Kommentieren. Du hast Lesen. Lino verwaltet das Projekt.');
	await expect(guest.getByTestId('question-answer')).toHaveCount(0);
	await guest.getByTestId('question-locked').scrollIntoViewIfNeeded();
	await shots('question');
	await phone('question-locked', 'question-phone');
});

test('list and menus: the reason is readable without a tooltip', async () => {
	await guest.goto(`/project/${projectID}/list`);
	await expect(guest.getByTestId('list-lock')).toHaveText(SENTENCE);
	await shots('list');
	await phone('list-lock', 'list-phone');
	await guest.getByTestId('task-menu').first().click();
	await expect(guest.getByTestId('task-menu-readonly')).toHaveText(SENTENCE);
	await guest.keyboard.press('Escape');
	await api(owner, 'post', `/v1/projects/${projectID}/columns`, { name: 'Offen' });
	await guest.reload();
	await openView(guest, 'board');
	await guest.getByTestId('task-menu').first().click();
	await expect(guest.getByTestId('card-menu-lock')).toHaveText(SENTENCE);
	await guest.keyboard.press('Escape');
	await guest.getByTestId('column-menu').first().click();
	await expect(guest.getByTestId('column-menu-lock')).toHaveText(SENTENCE);
	await guest.keyboard.press('Escape');
	const row = guest.getByTestId('project-item').filter({ hasText: 'Website Sommerfest' }).first();
	await row.getByTestId('project-name').first().hover();
	await guest.getByRole('button', { name: 'Projektmenü: Website Sommerfest' }).click();
	await expect(guest.getByTestId('project-item-lock')).toBeVisible();
	await guest.keyboard.press('Escape');
});

test('plan, brief and repository: each panel says who can', async () => {
	await guest.goto(`/project/${projectID}/list?card=task:${planTaskID}`);
	await guest.getByRole('tab', { name: /Technik/ }).click();
	await expect(guest.getByTestId('pipeline-execution-locked-reason')).toHaveText('Agenten starten darf hier nur Lino. Ändern kann das Lino im Projekt unter „Teilen“.');
	await expect(guest.getByTestId('pipeline-read-only')).toHaveText(SENTENCE);
	await guest.goto(`/project/${projectID}`);
	await chooseMode(guest, 'management');
	await openView(guest, 'overview');
	await guest.getByTestId('cc-brief-toggle').click();
	await expect(guest.getByTestId('brief-lock')).toHaveText('Dafür brauchst du Verwalten. Du hast Lesen. Lino verwaltet das Projekt.');
	await guest.getByTestId('cc-sync-toggle').click();
	await expect(guest.getByTestId('sync-lock')).toHaveText(SENTENCE);
	await chooseMode(guest, 'classic');
});

test('team, calendar and deploy', async () => {
	await guest.goto('/settings/teams');
	await guest.getByRole('button', { name: /Festausschuss/ }).first().click();
	await expect(guest.getByTestId('team-lock')).toHaveText('Mitglieder lädt ein und entfernt nur die Administration des Teams: Lino.');
	await guest.getByTestId('team-lock').scrollIntoViewIfNeeded();
	await shots('team');
	await guest.goto('/tasks/calendar');
	await expect(guest.getByTestId('calendar-lock')).toBeVisible();
	await shots('calendar');
	await guest.goto(`/project/${projectID}`);
	// The switch gets this key only once the targets are read.
	await guest.getByTestId('view-switch').getByRole('button', { name: 'Deploy' }).click();
	await expect(guest.getByTestId('deploy-locked')).toContainText('Deploys starten und freigeben braucht „Bearbeiten“. Lino kann das ändern.');
	await guest.getByTestId('deploy-locked').scrollIntoViewIfNeeded();
	await shots('deploy');
	await phone('deploy-locked', 'deploy-phone');
});

test('agents and inherited access', async () => {
	const pairing = (await api(guest, 'post', '/v1/agents/devices', { label: 'Vatys Mac' })) as { code: string };
	await api(guest, 'post', '/v1/runner/pair', { code: pairing.code });
	await guest.goto('/settings/agents');
	await guest.getByTestId('bind-project').selectOption(projectID);
	await expect(guest.getByTestId('bind-locked')).toHaveText('Agenten starten darf hier nur Lino. Ändern kann das Lino im Projekt unter „Teilen“.');
	await guest.goto(`/project/${childID}`);
	await (await inProjectMenu(guest, 'share-open')).click();
	// Inherited access is readable with "Lesen" on the parent (card 837D3736): no lock and no note about hidden grants.
	await expect(guest.getByTestId('grant-name').first()).toBeVisible();
	await expect(guest.getByTestId('access-failed')).toHaveCount(0);
	await guest.keyboard.press('Escape');
});

test('sharing: who changes it is named', async () => {
	await guest.goto(`/project/${projectID}`);
	await (await inProjectMenu(guest, 'share-open')).click();
	await expect(guest.getByTestId('no-manage')).toHaveText('Du siehst hier, wer Zugriff hat. Ändern kann das Lino oder wer die Rolle „Verwalten“ hat.');
	await shots('sharing');
	await guest.keyboard.press('Escape');
});

test('a refused action shows the sentence of the server', async () => {
	await api(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: guestID, role: 'edit' });
	// The calendar stays open while the right is withdrawn: without live refresh it still offers the move.
	await guest.route('**/v1/sync/wait**', () => {});
	await guest.goto('/tasks/calendar');
	const card = guest.getByTestId('calendar-card').filter({ hasText: 'Getränke bestellen' });
	await expect(card).toBeVisible();
	await api(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: guestID, role: 'read' });
	await card.focus();
	await guest.keyboard.press('ArrowRight');
	await expect(guest.getByTestId('calendar-error')).toHaveText(SENTENCE);
	await shots('refused');
	await phone('calendar-error', 'refused-phone');
});
