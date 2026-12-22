import { expect, test, type Page, type Route } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Card A9A5A6F2: Settings -> Daten & Datenschutz -> "Nachtruhe für Anrufe" (contracts/calls.yaml, /v1/me/call-settings).
// Real backend and real PWA, fresh database (bootstrap happens here): scripts/web-check.sh call-quiet-hours
// Pictures (light and dark, 1280 and 390) go to E2E_SHOTS when it is set.
const SHOTS = process.env.E2E_SHOTS;
test.describe.configure({ mode: 'serial' });
// The time fields follow the browser's own language. The default headless shell shows 12 h whatever the locale says; the full
// Chromium (channel) with de-DE shows 24 h like a German device, so the pictures are taken with it.
test.use(SHOTS ? { locale: 'de-DE', channel: 'chromium' } : { locale: 'de-DE' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;

const panel = () => page.getByTestId('call-quiet');
const start = () => page.getByTestId('call-quiet-start');
const end = () => page.getByTestId('call-quiet-end');
const save = () => page.getByTestId('call-quiet-save');
const status = () => page.getByTestId('call-quiet-status');
const equalHint = () => page.getByTestId('call-quiet-equal');

async function serverState(view: Page = page) {
	const r = await view.request.get('/v1/me/call-settings');
	expect(r.status(), await r.text()).toBe(200);
	return (await r.json()) as { quietStart: string; quietEnd: string; updatedAt: string | null };
}
async function open(view: Page = page) {
	await view.goto('/settings/data');
	await expect(view.getByTestId('call-quiet-start')).toBeEnabled();
}
async function saveWindow(from: string, to: string) {
	await start().fill(from);
	await end().fill(to);
	await save().click();
	await expect(status()).toHaveText(`Gespeichert: Von ${from} bis ${to} Uhr klingelt nichts.`);
}
/** Minutes since midnight on the server's clock for calls (Berlin), shifted, as HH:MM. */
function berlin(offsetMinutes: number): string {
	const [h, m] = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
	const t = (h * 60 + m + offsetMinutes + 1440) % 1440;
	return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
const callReason = async () => {
	const r = await page.request.post('/v1/calls', { ...json, data: {} });
	return { status: r.status(), reason: ((await r.json()) as { reason?: string }).reason };
};

/** The window as a person sees it, with the panel scrolled to the middle. */
async function shot(name: string) {
	if (!SHOTS) return;
	// The panel above grows when its data arrives; scroll only after that.
	await expect(page.getByTestId('voice-count')).toBeVisible();
	const before = page.viewportSize()!;
	for (const scheme of ['light', 'dark'] as const) {
		for (const [width, height] of [[1280, 900], [390, 844]] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width, height });
			await waitForStableVisuals(page);
			await page.getByTestId('call-quiet').evaluate((el) => el.scrollIntoView({ block: 'center' }));
			await waitForStableVisuals(page);
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			await expect(page.getByRole('heading', { name: 'Nachtruhe für Anrufe' })).toBeInViewport();
			await page.screenshot({ path: join(SHOTS, `nachtruhe-${name}-${scheme}-${width}.png`), animations: 'disabled' });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize(before);
}

test.beforeAll(async ({ browser }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Nina Nachtruhe');
	await page.setViewportSize({ width: 1280, height: 900 });
});
test.afterAll(async () => {
	await page?.context().close();
});

test('the panel sits below the voice messages and shows the defaults 22:00 and 07:00', async () => {
	await open();
	await expect(page.getByRole('heading', { name: 'Nachtruhe für Anrufe' })).toBeVisible();
	await expect(page.getByText('In dieser Zeit klingelt dein Telefon nicht. Das Brain schreibt dir stattdessen. Die Zeiten gelten in Berliner Zeit.')).toBeVisible();
	await expect(page.getByLabel('Beginn', { exact: true })).toHaveValue('22:00');
	await expect(page.getByLabel('Ende', { exact: true })).toHaveValue('07:00');
	await expect(save()).toHaveText('Speichern');
	await expect(page.getByTestId('voice-count')).toBeVisible();
	const voice = (await page.getByTestId('voice-privacy').boundingBox())!;
	const mine = (await panel().boundingBox())!;
	expect(mine.y).toBeGreaterThan(voice.y + voice.height);
	await shot('standard');
});

test('changed times are saved and survive a reload', async () => {
	await open();
	await saveWindow('23:15', '06:45');
	await expect(start()).toHaveValue('23:15');
	expect(await serverState()).toMatchObject({ quietStart: '23:15', quietEnd: '06:45' });
	await shot('gespeichert');
	await page.reload();
	await expect(start()).toHaveValue('23:15');
	await expect(end()).toHaveValue('06:45');
});

test('equal and empty times are blocked before anything is sent', async () => {
	await open();
	const before = await serverState();
	await end().fill(before.quietStart);
	await expect(equalHint()).toHaveText('Beginn und Ende müssen verschieden sein.');
	await expect(save()).toBeDisabled();
	await shot('gleiche-zeiten');
	await end().press('Enter');
	await end().fill('');
	await expect(equalHint()).toHaveCount(0);
	await expect(save()).toBeDisabled();
	await end().fill('05:00');
	await expect(save()).toBeEnabled();
	expect(await serverState()).toEqual(before);
});

test('a failed save says so inside the panel, keeps the typed values and can be repeated', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open();
	const before = await serverState();
	const failure = page.getByTestId('call-quiet-save-error');
	await page.route('**/v1/me/call-settings', (r) => (r.request().method() === 'PUT' ? r.fulfill({ status: 500, json: { reason: 'internal' } }) : r.fallback()));
	await start().fill('20:10');
	await save().click();
	await expect(failure).toHaveText('Nicht gespeichert: Etwas ist schiefgelaufen. Bitte versuche es erneut.');
	await expect(failure).toHaveAttribute('role', 'alert');
	await expect(failure).toBeInViewport({ ratio: 1 });
	// Checked here without E2E_SHOTS too: nothing scrolls sideways on a phone.
	expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth <= window.innerWidth])).toEqual([390, true]);
	// One message for one failure: not the page banner as well.
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(start()).toHaveValue('20:10');
	await expect(status()).toHaveText('');
	await expect(save()).toBeEnabled();
	await shot('speicherfehler');
	// The next edit takes the message away.
	await start().fill('20:11');
	await expect(failure).toHaveCount(0);

	// No network, and an expired session: said in the same place, the button stays usable.
	for (const [fail, text] of [
		[(r: Route) => r.abort('internetdisconnected'), /^Nicht gespeichert: .*(Netzwerk|Verbindung|erreichbar)/],
		[(r: Route) => r.fulfill({ status: 401, json: { reason: 'unauthorized' } }), /^Nicht gespeichert: /]
	] as const) {
		await page.unroute('**/v1/me/call-settings');
		await page.route('**/v1/me/call-settings', fail);
		await save().click();
		await expect(failure).toHaveText(text);
		await expect(save()).toBeEnabled();
		await start().fill('20:12');
	}
	await page.unroute('**/v1/me/call-settings');
	expect(await serverState()).toEqual(before);
	await save().click();
	await expect(status()).toContainText('Gespeichert');
	await expect(failure).toHaveCount(0);
});

test('while a save runs, the fields are locked so the answer overwrites nothing typed', async () => {
	await open();
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/me/call-settings', async (r) => {
		if (r.request().method() === 'PUT') await held;
		await r.continue();
	});
	await start().fill('19:30');
	await save().click();
	await expect(save()).toBeDisabled();
	await expect(start()).toBeDisabled();
	await expect(end()).toBeDisabled();
	release();
	await expect(status()).toContainText('Gespeichert');
	await expect(start()).toBeEnabled();
	await expect(end()).toBeEnabled();
	await page.unrouteAll({ behavior: 'wait' });
});

test('the saved window takes effect for calls', async () => {
	await open();
	await saveWindow(berlin(-60), berlin(60));
	expect(await callReason()).toEqual({ status: 409, reason: 'quiet_hours' });
	await saveWindow(berlin(120), berlin(180));
	expect((await callReason()).reason).not.toBe('quiet_hours');
});

test('a second account keeps its own defaults', async ({ browser }) => {
	await saveWindow('21:00', '08:00');
	const r = await page.request.post('/v1/invitations', { ...json, data: {} });
	expect(r.ok(), await r.text()).toBeTruthy();
	const other = await signedInPage(browser, 'Zweite Person', ((await r.json()) as { token: string }).token);
	await open(other);
	await expect(other.getByTestId('call-quiet-start')).toHaveValue('22:00');
	await expect(other.getByTestId('call-quiet-end')).toHaveValue('07:00');
	expect(await serverState(other)).toMatchObject({ quietStart: '22:00', quietEnd: '07:00', updatedAt: null });
	await other.context().close();
	expect(await serverState()).toMatchObject({ quietStart: '21:00', quietEnd: '08:00' });
});

test('while loading, the fields are already there but locked', async () => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/me/call-settings', async (r) => {
		await held;
		await r.continue();
	});
	await page.goto('/settings/data');
	await expect(start()).toBeDisabled();
	await expect(save()).toBeDisabled();
	await shot('laden');
	release();
	await expect(start()).toHaveValue('21:00');
	await expect(save()).toBeEnabled();
	await page.unrouteAll({ behavior: 'wait' });
});

test('a failed load says so and can be retried', async () => {
	await page.route('**/v1/me/call-settings', (r) => r.fulfill({ status: 500, json: { reason: 'internal' } }));
	await page.goto('/settings/data');
	const error = page.getByTestId('call-quiet-load-error');
	await expect(error).toContainText('Die Nachtruhe konnte nicht geladen werden.');
	await expect(start()).toHaveCount(0);
	await shot('ladefehler');
	await page.unroute('**/v1/me/call-settings');
	await page.getByTestId('call-quiet-retry').click();
	await expect(start()).toHaveValue('21:00');
	await expect(error).toHaveCount(0);
});
