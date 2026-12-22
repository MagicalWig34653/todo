import { expect, test, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';

// Card 79644CE4: calendar as a day view on the phone, a quiet phone header, one list in the desktop settings.
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   scripts/web-check.sh phone-calendar        (screenshots: PHONE_CALENDAR_SHOTS=<dir>)
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.PHONE_CALENDAR_SHOTS;
test.describe.configure({ mode: 'serial' });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

const berlinDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
/** Berlin calendar day (YYYY-MM-DD), `offset` days from today. */
const dayKey = (offset: number) => berlinDate(new Date(Date.now() + offset * 86_400_000));
const weekday = () => new Date(`${dayKey(0)}T12:00:00Z`).getUTCDay(); // 0 = Sunday

async function api<T>(method: 'post' | 'patch' | 'put' | 'get', path: string, data?: unknown): Promise<T> {
	const r = await page.request[method](path, method === 'get' ? undefined : { ...json, data });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function plan(projectID: string, title: string, offset: number) {
	const { id } = await api<{ id: string }>('post', '/v1/tasks', { projectID, title });
	const fresh = await api<{ task: { version: number } }>('get', `/v1/planning/tasks/${id}`);
	await api('patch', `/v1/tasks/${id}/schedule`, { version: fresh.task.version, plannedAt: `${dayKey(offset)}T09:00:00Z`, plannedMinutes: 60 });
}
const shot = async (name: string) => {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const card = (title: string) => page.getByTestId('calendar-card').filter({ hasText: title });
/** Another day of the same week (Monday to Sunday), so the strip shows it. */
const otherOffset = () => (weekday() === 0 ? -1 : 1);

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Handy Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
	const project = await api<{ id: string }>('post', '/v1/projects', { name: 'Handyprojekt' });
	await plan(project.id, 'Heute Zahnarzt mit langem Titel', 0);
	await plan(project.id, 'Anderer Tag Einkaufen', otherOffset());
});
test.afterAll(async () => {
	await page?.unrouteAll({ behavior: 'ignoreErrors' });
	await page?.context().close();
});

test('phone: the calendar shows one whole day and the days of the week are tapped', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/tasks/calendar');
	const week = page.getByTestId('calendar-week');
	await expect(week).toBeVisible();
	await expect(card('Heute Zahnarzt')).toBeVisible();
	// One day only, filling the width: no sideways scrolling inside the calendar, the card lies completely on screen.
	await expect(page.getByTestId('calendar-day')).toHaveCount(1);
	const widths = await week.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth, wide: [...el.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > el.getBoundingClientRect().right + 0.5).slice(0, 5).map((n) => `${n.tagName}.${n.getAttribute('data-testid') ?? ''}`) }));
	expect(widths.scroll, JSON.stringify(widths)).toBeLessThanOrEqual(widths.client);
	const box = (await card('Heute Zahnarzt').boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(390);
	// The days of the week are buttons; today is the selected one.
	const days = page.getByTestId('calendar-day-pick');
	await expect(days).toHaveCount(7);
	await expect(page.locator(`[data-testid="calendar-day-pick"][data-day="${dayKey(0)}"]`)).toHaveAttribute('aria-pressed', 'true');
	for (const d of await days.all()) expect((await d.boundingBox())!.height).toBeGreaterThanOrEqual(40);
	await shot('kalender-390-hell');

	const title = await page.getByTestId('calendar-title').innerText();
	await page.locator(`[data-testid="calendar-day-pick"][data-day="${dayKey(otherOffset())}"]`).click();
	await expect(card('Anderer Tag Einkaufen')).toBeVisible();
	await expect(card('Heute Zahnarzt')).toHaveCount(0);
	await expect(page.getByTestId('calendar-title')).not.toHaveText(title);
	await expect(page.locator(`[data-testid="calendar-day-pick"][data-day="${dayKey(otherOffset())}"]`)).toHaveAttribute('aria-pressed', 'true');

	// Back and forth moves by a day, "Heute" returns.
	await page.getByTestId('calendar-today').click();
	await expect(card('Heute Zahnarzt')).toBeVisible();
	await page.getByTestId('calendar-next').click();
	await expect(page.getByTestId('calendar-title')).not.toHaveText(title);
	await page.getByTestId('calendar-prev').click();
	await expect(page.getByTestId('calendar-title')).toHaveText(title);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('desktop: the calendar still shows the whole week without the day buttons', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/tasks/calendar');
	await expect(page.getByTestId('calendar-day-head')).toHaveCount(7);
	await expect(page.getByTestId('calendar-day-pick')).toHaveCount(0);
});

test('phone: the header has the Brain entry as a symbol only, in one row', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	const header = page.getByTestId('app-header');
	const entry = header.getByTestId('phone-entry');
	await expect(entry).toBeVisible();
	await expect(entry).toHaveAccessibleName('Mit dem Brain sprechen');
	await expect(entry).toHaveAttribute('title', 'Mit dem Brain sprechen');
	expect((await entry.innerText()).trim()).toBe('');
	const box = (await entry.boundingBox())!;
	expect(box.width).toBeLessThanOrEqual(48);
	expect(box.height).toBeGreaterThanOrEqual(40);
	// Everything beside it stays in one row (nothing wraps below).
	const row = await header.boundingBox();
	expect(row!.height).toBeLessThanOrEqual(64);
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
	await shot('kopfzeile-390-hell');
});

test('phone: with the Mac offline the symbol says so (dot, tooltip, screen reader) and the conversation shows the sentence', async () => {
	await page.route('**/v1/me/voice-conversation', (route) => route.fulfill({ json: { allowed: true, routeConfigured: true, brainReachable: false } }));
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	const entry = page.getByTestId('app-header').getByTestId('phone-entry');
	await expect(entry).toHaveAccessibleName('Mit dem Brain sprechen');
	await expect(entry).toHaveAccessibleDescription('Mac offline');
	await expect(entry).toHaveAttribute('title', /Mac offline: Das Brain liest deine Antworten/);
	await shot('kopfzeile-mac-offline-390-hell');
	if (SHOTS) {
		await page.goto('/settings/appearance');
		await page.getByTestId('mode-dark').click();
		await page.goto('/');
		await expect(entry).toHaveAccessibleDescription('Mac offline');
		await shot('kopfzeile-mac-offline-390-dunkel');
		await page.goto('/settings/appearance');
		await page.getByTestId('mode-light').click();
	}
	await page.unroute('**/v1/me/voice-conversation');
});

test('desktop settings: one list to choose from, the sections of a page sit under its entry', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/settings/agent-access');
	await expect(page.getByTestId('settings-nav')).toBeVisible();
	await expect(page.getByTestId('settings-jump')).toBeHidden();
	const sub = page.getByTestId('settings-sub-webhook');
	await expect(sub).toBeVisible();
	await sub.click();
	await expect(page).toHaveURL(/\/settings\/agent-access#webhook$/);
	await expect(sub).toHaveAttribute('aria-current', 'location');
	await shot('einstellungen-1280-hell');
	// The phone keeps its jump row (the list is a separate screen there).
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/settings/agent-access');
	await expect(page.getByTestId('settings-jump')).toBeVisible();
	await expect(page.getByTestId('settings-sub-webhook')).toBeHidden();
});

test('dark mode screenshots', async () => {
	test.skip(!SHOTS, 'only for the documentation pictures');
	await page.goto('/settings/appearance');
	await page.getByTestId('mode-dark').click();
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/tasks/calendar');
	await expect(card('Heute Zahnarzt')).toBeVisible();
	await shot('kalender-390-dunkel');
	await page.goto('/');
	await expect(page.getByTestId('app-header').getByTestId('phone-entry')).toBeVisible();
	await shot('kopfzeile-390-dunkel');
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/settings/agent-access');
	await expect(page.getByTestId('settings-sub-webhook')).toBeVisible();
	await shot('einstellungen-1280-dunkel');
	await page.goto('/settings/appearance');
	await page.getByTestId('mode-light').click();
});
