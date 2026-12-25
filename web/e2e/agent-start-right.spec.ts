import { expect, test, type Page } from './support/systemprotokolle';
import { inProjectMenu } from './support/project';
import { signedInPage } from './support/session';

// Who may start agents is a right of the project (card 4F2C1AE5): two invented people in two browsers against the real backend.
// Needs a fresh backend database: scripts/web-check.sh agent-start-right (E2E_DB=mariadb for MariaDB).
// Optional: AGENT_START_SHOTS=<dir> writes the pictures.
const SHOTS = process.env.AGENT_START_SHOTS;
const DESKTOP = { width: 1280, height: 800 };
const SIZES = { desktop: DESKTOP, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
const CHANGE = 'Ändern kann das Lea Sommer im Projekt unter „Teilen“.';
const ONLY_OWNER = `Agenten starten darf hier nur Lea Sommer. ${CHANGE}`;
const LIVE = { timeout: 20_000 };

test.describe.configure({ mode: 'serial', timeout: 120_000 });
let owner: Page;
let guest: Page;
let projectID: string;
let taskID: string;

async function call<T>(on: Page, method: 'post' | 'put', path: string, data: unknown): Promise<T> {
	const r = await on.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'one browser is enough for two people');
	owner = await signedInPage(browser, 'Lea Sommer');
	const { token } = await call<{ token: string }>(owner, 'post', '/v1/invitations', {});
	guest = await signedInPage(browser, 'Jonas Weber', token);
	projectID = (await call<{ id: string }>(owner, 'post', '/v1/projects', { name: 'Gartenhaus' })).id;
	taskID = (await call<{ id: string }>(owner, 'post', '/v1/tasks', { projectID, title: 'Materialliste als Seite bauen', description: 'Die Liste zeigt, was noch fehlt.' })).id;
	await call(owner, 'put', `/v1/tasks/${taskID}/plan`, { body: '## Ziel\nMaterialliste als Seite.\n\n1. Liste anlegen\n2. Fehlendes markieren' });
	await call(owner, 'post', `/v1/tasks/${taskID}/plan/decision`, { decision: 'approve', version: 1 });
	const { id } = (await (await guest.request.get('/v1/me')).json()) as { id: string };
	await call(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: id, role: 'edit' });
	// The Mac of Jonas, paired like `todo-runner pair` does it.
	const pairing = await call<{ code: string }>(guest, 'post', '/v1/agents/devices', { label: 'MacBook von Jonas' });
	await call(guest, 'post', '/v1/runner/pair', { code: pairing.code });
});
test.afterAll(async () => {
	await guest?.context().close();
	await owner?.context().close();
});

/** Light and dark at every size; `show` stands in the middle. No size may scroll sideways. */
async function shots(page: Page, name: string, show: string) {
	for (const [size, viewport] of Object.entries(SIZES)) {
		await page.setViewportSize(viewport);
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme });
			await page.getByTestId(show).evaluate((e) => e.scrollIntoView({ block: 'center' }));
			// Ends running movements instead of waiting for them: one that never settles must not hold up the pictures.
			await page.evaluate(() => {
				for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
				return document.fonts.ready.then(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
			});
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name} ${size}`).toBe(true);
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${size}-${colorScheme}.png`, animations: 'disabled' });
		}
	}
	await page.setViewportSize(DESKTOP);
	await page.emulateMedia({ colorScheme: 'light' });
}
async function openShare(page: Page) {
	await page.goto(`/project/${projectID}/list`);
	await (await inProjectMenu(page, 'share-open')).click();
	await expect(page.getByTestId('share-dialog').getByTestId('agent-start')).toBeVisible();
}
async function openCard(page: Page) {
	await page.goto(`/for-you?card=task:${taskID}&tab=pipeline`);
	await expect(page.getByTestId('pipeline-step').first()).toBeVisible(LIVE);
}
async function openAgents(page: Page) {
	await page.goto('/agents');
	await expect(page.getByTestId('agents-view')).toBeVisible();
}
const startButton = (page: Page) => page.getByTestId('pipeline-execution-start-button');
const choose = async (page: Page, rule: 'owner' | 'manage' | 'edit') => {
	await page.getByTestId(`agent-start-${rule}`).check();
	await expect(page.getByTestId('agent-start-saved')).toHaveText('Gespeichert.');
	await expect(page.getByTestId(`agent-start-${rule}`)).toBeChecked();
};

test('at first only the owner may start: the button is locked and says who can change it', async () => {
	await openShare(owner);
	await expect(owner.getByTestId('agent-start-owner')).toBeChecked();
	await openCard(guest);
	await expect(startButton(guest)).toBeDisabled();
	await expect(guest.getByTestId('pipeline-execution-locked-reason')).toHaveText(ONLY_OWNER);
	await shots(guest, '1-start-locked', 'pipeline-execution-locked');
	await openAgents(guest);
	await guest.getByTestId('bind-project').selectOption(projectID);
	await expect(guest.getByTestId('bind-submit')).toBeDisabled();
	await expect(guest.getByTestId('bind-locked')).toHaveText(ONLY_OWNER);
	// The server refuses the same with the same sentence.
	const refused = await guest.request.post(`/v1/tasks/${taskID}/pipeline/execution`, { headers: { 'Content-Type': 'application/json' }, data: { id: crypto.randomUUID(), bindingID: crypto.randomUUID() } });
	expect(refused.status()).toBe(403);
	expect(await refused.json()).toMatchObject({ reason: 'agent_start_not_allowed', sentence: ONLY_OWNER });
});

test('the owner opens the right for everyone who may edit', async () => {
	await openShare(owner);
	await choose(owner, 'edit');
	await shots(owner, '2-owner-chooses', 'agent-start');
	await openShare(owner);
	await expect(owner.getByTestId('agent-start-edit')).toBeChecked();
	await openShare(guest);
	await expect(guest.getByTestId('agent-start-sentence')).toHaveText(`Agenten starten darf man hier ab der Rolle „Bearbeiten“. ${CHANGE}`);
	await expect(guest.getByTestId('agent-start-edit')).toHaveCount(0);
});

test('with the right the other person connects their Mac and starts', async () => {
	await openAgents(guest);
	await guest.getByTestId('bind-device').selectOption({ label: 'MacBook von Jonas' });
	await guest.getByTestId('bind-project').selectOption(projectID);
	await expect(guest.getByTestId('bind-locked')).toHaveCount(0);
	await guest.getByTestId('bind-key').fill(crypto.randomUUID());
	await guest.getByTestId('bind-label').fill('gartenhaus');
	await guest.getByTestId('bind-submit').click();
	await expect(guest.getByTestId('agents-done')).toHaveText('Projekt verbunden.');
	await openCard(guest);
	await expect(startButton(guest)).toBeEnabled();
	await startButton(guest).click();
	await expect(guest.getByTestId('pipeline-execution-state')).toHaveText('Läuft');
	await expect(guest.getByTestId('pipeline-execution-stop')).toBeVisible();
	await shots(guest, '3-started-with-right', 'pipeline-execution');
});

test('taking the right back ends the run and locks the button again', async () => {
	await openShare(owner);
	await choose(owner, 'manage');
	await openCard(guest);
	await expect(guest.getByTestId('pipeline-execution-state')).toHaveText('Gestoppt', LIVE);
	await expect(startButton(guest)).toBeDisabled();
	await expect(guest.getByTestId('pipeline-execution-locked-reason')).toHaveText(`Agenten starten darf man hier ab der Rolle „Verwalten“. ${CHANGE}`);
	await shots(guest, '4-right-taken-back', 'pipeline-execution-locked');
});
