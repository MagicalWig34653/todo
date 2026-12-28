import { expect, test, type Page } from './support/systemprotokolle';
import { bringUp, SENT, stackToast } from './support/stack';

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/review-undo.spec.ts --project=chromium
// A review decision can be taken back for a few minutes: inside the card window and in the decision stack, where it waits
// 8 s before it is sent at all.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
let ids = { project: '', windowTask: '', toastTask: '', phoneTask: '', timeTask: '' };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function status(taskID: string): Promise<string> {
	const r = await page.request.get(`/v1/tasks/${taskID}/context`);
	return (await r.json()).task.status as string;
}
const dialog = () => page.getByTestId('card-dialog');

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext()).newPage();
	// The project overview (with the decision stack) is a management-mode feature; report every project as such.
	await page.route('**/v1/me/project-prefs*', async (route) => {
		if (route.request().method() !== 'GET') return route.continue();
		const res = await route.fetch();
		const body = await res.json();
		const fix = (p: Record<string, unknown>) => Object.assign(p, { mode: 'management' });
		if (Array.isArray(body.items)) body.items.forEach(fix);
		else fix(body);
		await route.fulfill({ response: res, json: body });
	});
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Undo Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	const project = await post<{ id: string }>('/v1/projects', { name: 'Undoprojekt' });
	const mk = (title: string) => post<{ id: string }>('/v1/tasks', { projectID: project.id, title });
	const windowTask = await mk('Fensteraufgabe');
	const toastTask = await mk('Toastaufgabe');
	const phoneTask = await mk('Handyaufgabe');
	const timeTask = await mk('Zeitaufgabe');
	ids = { project: project.id, windowTask: windowTask.id, toastTask: toastTask.id, phoneTask: phoneTask.id, timeTask: timeTask.id };
	for (const id of [windowTask.id, toastTask.id, phoneTask.id, timeTask.id]) await post(`/v1/tasks/${id}/review`, { harmless: true, summary: 'Fertig zum Ansehen.', agentName: 'Claude Code' });
});
test.afterAll(async () => {
	// The stack reads its lists again in the background; an intercepted read may still be under way.
	await page?.unrouteAll({ behavior: 'ignoreErrors' });
	await page?.context().close();
});

test('undo inside the card window restores the pending review and the task status', async () => {
	await page.goto(`/for-you?card=task:${ids.windowTask}`);
	await expect(dialog()).toBeVisible();
	await dialog().getByTestId('review-accept').click();
	await expect(dialog().getByTestId('card-review-result')).toContainText('Review angenommen');
	await expect(dialog().getByTestId('review-undo-time')).toContainText('noch');
	expect(await status(ids.windowTask)).toBe('done');
	await dialog().getByTestId('review-undo').click();
	await expect(dialog().getByTestId('review-accept')).toBeVisible();
	await expect(dialog().getByTestId('review-undo')).toHaveCount(0);
	expect(await status(ids.windowTask)).toBe('in_review');
});

/** "Änderungen anfordern" with a note on this review in the stack of the project overview. */
async function requestChanges(title: string) {
	await page.goto(`/project/${ids.project}/overview`);
	await expect(page.getByTestId('command-center')).toHaveAttribute('data-scope', 'project');
	await page.getByTestId('cc-section-decide').click();
	const card = await bringUp(page, { hasText: title });
	await card.getByTestId('decision-no').click();
	await card.getByTestId('decision-field').fill('Bitte nachbessern');
	await card.getByTestId('decision-send').click();
	return card;
}

test('the stack takes a decision back before it is sent, the stack afterwards', async () => {
	const card = await requestChanges('Toastaufgabe');
	await expect(card).toHaveCount(0);
	await page.getByTestId('stack-undo').click();
	await expect(card).toBeVisible();
	expect(await status(ids.toastTask)).toBe('in_review');
	await card.getByTestId('decision-send').click();
	await expect.poll(() => status(ids.toastTask), SENT).toBe('in_progress');
	await page.getByTestId('stack-undo').click();
	await expect.poll(() => status(ids.toastTask)).toBe('in_review');
	await expect(card).toBeVisible();
});

// Card 4411DBA1 (Lino 5.12.): on the phone the banner is one line and covers nothing important. In the stack "Rückgängig"
// is the key of the card (once, not a second time in the banner), so the banner sits above and leaves the keys free.
test('phone: the toast is one line and leaves "Rückgängig" and the tab bar free', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await requestChanges('Handyaufgabe');
	const toast = stackToast(page);
	await expect(toast).toBeVisible();
	await expect(toast.getByRole('button')).toHaveCount(0);
	await page.waitForTimeout(400); // the toast flies in
	const box = (await toast.boundingBox())!;
	expect(box.height, 'one line').toBeLessThanOrEqual(56);
	for (const free of [page.getByTestId('stack-undo'), page.getByRole('navigation', { name: 'Hauptnavigation' })]) {
		const other = (await free.boundingBox())!;
		expect(box.y + box.height <= other.y || box.y >= other.y + other.height, 'covers nothing').toBe(true);
	}
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(390);
	await page.setViewportSize({ width: 1280, height: 800 });
});

test('the toast disappears once the decision is sent', async () => {
	await page.clock.install();
	await requestChanges('Zeitaufgabe');
	const toast = stackToast(page);
	await expect(toast).toBeVisible();
	await page.clock.fastForward(5_000);
	await expect(toast).toBeVisible();
	await page.clock.fastForward(4_000);
	await expect(toast).toHaveCount(0);
	await expect.poll(() => status(ids.timeTask)).toBe('in_progress');
});
