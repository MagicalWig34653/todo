import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   scripts/web-check.sh security-alarm
// Card 6B3F41C9: a question marked as security alarm is recognisable everywhere it is shown; ordinary ones stay as they are.
const SHOTS = process.env.SHOTS_DIR ?? process.env.E2E_PICTURES ?? join(tmpdir(), 'security-alarm');
const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1280, height: 800 } };
const ALARM = 'An deinem Mac hat sich ein neues Gerät angemeldet. Warst du das?';
const ORDINARY = 'Soll der Wochenbericht montags oder freitags kommen?';
test.describe.configure({ mode: 'serial' });

let page: Page;
let projectID = '';
let alarmTaskID = '';
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

/** The pictures of one view: phone and desktop, light and dark. */
async function pictures(name: string, path: string, ready: () => Promise<void>) {
	for (const [device, size] of Object.entries(SIZES)) {
		for (const scheme of ['light', 'dark'] as const) {
			await page.setViewportSize(size);
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.goto(path);
			await ready();
			await page.evaluate(() => document.fonts.ready);
			await page.screenshot({ path: join(SHOTS, `${name}-${device}-${scheme}.png`) });
		}
	}
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Alarm Tester');
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Zuhause' })).id;
	const task = async (title: string) => (await post<{ id: string }>('/v1/tasks', { projectID, title })).id;
	const me = (await (await page.request.get('/v1/me')).json()) as { id: string };
	alarmTaskID = await task('Sicherheitsalarme: Mac und Server');
	await post(`/v1/tasks/${await task('Wochenbericht')}/questions`, { prompt: ORDINARY, options: ['Montags', 'Freitags'], assigneeID: me.id, agentName: 'Claude Code' });
	await post(`/v1/tasks/${alarmTaskID}/questions`, {
		prompt: ALARM, options: ['Nein oder weiß nicht, bitte prüfen', 'Ja, das war ich'], assigneeID: me.id, alarm: true, agentName: 'Einbruchs-Überwachung'
	});
});
test.afterAll(async () => {
	await page?.context().close();
});

/** The pictures must show the alarm itself, not what happens to be above the fold. */
const centre = (target: Locator) => target.evaluate((el) => el.scrollIntoView({ block: 'center' }));

const alarmQuestion = () => page.getByTestId('question').filter({ hasText: ALARM });

test('for you: the alarm carries its word, the ordinary question does not', async () => {
	await pictures('for-you', '/for-you', async () => {
		const cards = page.locator('[data-testid="for-me-card"], [data-testid="needs-card"]');
		await expect(cards.filter({ hasText: ALARM })).toContainText('Sicherheitsalarm');
		await expect(cards.filter({ hasText: ORDINARY })).toBeVisible();
		await expect(cards.filter({ hasText: ORDINARY })).not.toContainText('Sicherheitsalarm');
		await centre(cards.filter({ hasText: ALARM }).first());
	});
});

test('card window: the alarm stands above the answers', async () => {
	await pictures('card', `/project/${projectID}?card=task:${alarmTaskID}`, async () => {
		await expect(alarmQuestion()).toContainText('Sicherheitsalarm');
	});
});

test('board: the card with the alarm says so', async () => {
	await pictures('board', `/project/${projectID}/board`, async () => {
		await expect(page.getByText('Sicherheitsalarm', { exact: true }).first()).toBeVisible();
		await centre(page.getByText('Sicherheitsalarm', { exact: true }).first());
	});
});

test('card chat: the question in the chat of the card says so', async () => {
	await pictures('card-chat', `/project/${projectID}/chat`, async () => {
		await page.getByTestId('chat-thread').filter({ hasText: 'Sicherheitsalarme: Mac und Server' }).click();
		await expect(page.getByTestId('chat-question').filter({ hasText: ALARM })).toContainText('Sicherheitsalarm');
	});
});

test('now: the waiting alarm says so, the ordinary question does not', async () => {
	await pictures('now', '/now', async () => {
		const items = page.getByTestId('now-waiting-item');
		await expect(items.filter({ hasText: ALARM }).first()).toContainText('Sicherheitsalarm');
		await expect(items.filter({ hasText: ORDINARY }).first()).not.toContainText('Sicherheitsalarm');
		await centre(items.filter({ hasText: ALARM }).first());
	});
});

test('answering the alarm works like any question', async () => {
	await page.setViewportSize(SIZES.desktop);
	await page.goto(`/project/${projectID}?card=task:${alarmTaskID}`);
	await alarmQuestion().getByRole('button', { name: 'Ja, das war ich' }).click();
	await expect(page.getByTestId('question-answered').filter({ hasText: 'Ja, das war ich' })).toBeVisible();
});
