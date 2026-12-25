import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session.js';
import { waitForStableVisuals } from './support/visuals';

// Card D091535A: whoever may only read sees a locked deploy key, reads why, and who can change it. The target is saved on a
// private address and never contacted, so no server is needed. Screenshots (light and dark) go to E2E_SHOTS.
const SHOTS = process.env.E2E_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };
const SENTENCE = 'Deploys starten und freigeben braucht „Bearbeiten“. Lino kann das ändern.';

const SIZES = [[1280, 800, 'light'], [1280, 800, 'dark'], [820, 1180, 'light'], [820, 1180, 'dark'], [390, 844, 'light'], [390, 844, 'dark']] as const;
const TEAM_SENTENCE = 'Deploys starten und freigeben braucht „Bearbeiten“. Die Administration des Teams „Familie“ kann das ändern.';

test.describe.configure({ mode: 'serial' });
let owner: Page;
let reader: Page;
test.afterAll(async () => {
	await reader?.context().close();
	await owner?.context().close();
});

test('a reader reads why the deploy key is locked and who can change that', async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	owner = await signedInPage(browser, 'Lino');
	const created = await owner.request.post('/v1/projects', { ...json, data: { name: 'Vereinsseite' } });
	expect(created.ok(), await created.text()).toBeTruthy();
	const projectID = ((await created.json()) as { id: string }).id;
	const target = await owner.request.post(`/v1/projects/${projectID}/deploy-targets`, { ...json, data: {
		name: 'Webseite', stage: 'test', protocol: 'sftp', host: '10.213.0.9', basePath: 'site', username: 'deploy', password: 'erfunden-Passwort-1' } });
	expect(target.status(), await target.text()).toBe(201);

	const join = async (name: string, role: string) => {
		const invited = await owner.request.post('/v1/invitations', { ...json, data: {} });
		const page = await signedInPage(browser, name, ((await invited.json()) as { token: string }).token);
		const id = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
		const granted = await owner.request.put(`/v1/projects/${projectID}/grants`, { ...json, data: { principalType: 'person', principalID: id, role } });
		expect(granted.ok(), await granted.text()).toBeTruthy();
		return page;
	};
	reader = await join('Lea', 'read');

	for (const [width, height, scheme] of SIZES) {
		await reader.setViewportSize({ width, height });
		await reader.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await reader.goto(`/project/${projectID}/deploy`);
		const locked = reader.getByTestId('deploy-tab').getByTestId('deploy-locked');
		await expect(locked.getByRole('button', { name: 'Deploy starten' })).toBeDisabled();
		await expect(locked).toContainText(SENTENCE);
		// Said once, not beside a second sentence about the same lock.
		await expect(reader.getByTestId('deploy-tab').getByText('Bearbeiten')).toHaveCount(1);
		if (SHOTS) {
			await waitForStableVisuals(reader);
			await reader.screenshot({ path: `${SHOTS}/deploy-reader-${width}-${scheme}.png` });
		}
	}
	// A project that belongs to a team names the team administration instead of a person.
	const readerID = ((await (await reader.request.get('/v1/me')).json()) as { id: string }).id;
	const team = await owner.request.post('/v1/teams', { ...json, data: { name: 'Familie' } });
	const teamID = ((await team.json()) as { id: string }).id;
	await owner.request.put(`/v1/teams/${teamID}/members`, { ...json, data: { userID: readerID, isAdmin: false } });
	await reader.request.post(`/v1/teams/${teamID}/accept`, json);
	const second = (await (await owner.request.post('/v1/projects', { ...json, data: { name: 'Familienseite' } })).json()) as { id: string; version: number };
	const moved = await owner.request.put(`/v1/projects/${second.id}/owner`, { ...json, data: { version: second.version, ownerType: 'team', ownerID: teamID } });
	expect(moved.ok(), await moved.text()).toBeTruthy();
	const saved = await owner.request.post(`/v1/projects/${second.id}/deploy-targets`, { ...json, data: {
		name: 'Webseite', stage: 'test', protocol: 'sftp', host: '10.213.0.9', basePath: 'site', username: 'deploy', password: 'erfunden-Passwort-1' } });
	expect(saved.status(), await saved.text()).toBe(201);
	for (const [width, height, scheme] of SIZES) {
		await reader.setViewportSize({ width, height });
		await reader.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await reader.goto(`/project/${second.id}/deploy`);
		await expect(reader.getByTestId('deploy-locked')).toContainText(TEAM_SENTENCE);
		if (SHOTS) {
			await waitForStableVisuals(reader);
			await reader.screenshot({ path: `${SHOTS}/deploy-reader-team-${width}-${scheme}.png` });
		}
	}
	// A link to a plan (history view) leads to the same explanation, not to an endless loading card.
	await reader.goto(`/project/${projectID}/deploy?plan=00000000-0000-0000-0000-000000000000`);
	await expect(reader.getByTestId('deploy-locked')).toContainText(SENTENCE);
});
