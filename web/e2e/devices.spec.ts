import { expect, test, type APIRequestContext, type Locator, type Page } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';
import { largeText, largeTextProblems, rememberSizes } from './support/largeText';
import { waitForStableVisuals } from './support/visuals';

// Card 6C6FC1E0 (contracts/devices.yaml): a Linux device is added with one command, gets its projects, is paused and removed.
// The device side is played with plain requests. Real backend, fresh database, invented data:
//   scripts/web-check.sh devices
// E2E_DEVICE_SHOTS=<dir> writes the screenshots (390, 820 and 1280 px, light and dark).
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_DEVICE_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
const limits = { cpu: 50, ram: 50, disk: 100, when: 'always' };
const problems: string[] = [];
let page: Page;
let device: APIRequestContext;
let token = '';
const projects: Record<string, string> = {};

async function call<T>(method: 'post' | 'put', url: string, data: unknown): Promise<T> {
	const r = await page.request[method](url, { ...json, data });
	expect(r.ok(), `${method} ${url} ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json().catch(() => ({}))) as T;
}

async function node(path: string, data: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
	const r = await device.post(path, { headers: { Authorization: `Bearer ${token}` }, data });
	return { status: r.status(), body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}
const beat = (running: string[] = [], paused = false) =>
	node('/v1/node/heartbeat', { version: '0.1.0', limits, chosen: limits, recipes: ['python-unittest', 'npm-build'], runningJobIDs: running, diskUsedBytes: 31 * 1024 ** 3, cores: 16, memoryGB: 64, paused,
		os: 'Debian GNU/Linux 13', cpuPercent: running.length ? 31 : 0, ramPercent: running.length ? 22 : 0 });
const claim = () => node('/v1/node/jobs/claim', { recipes: ['python-unittest', 'npm-build'] });

/** `tall` shows a long panel as a whole, so a notice at its top and the keys at its end are both in the picture. */
async function shots(name: string, focus?: Locator, tall = false) {
	const before = page.viewportSize()!;
	for (const mode of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		for (const width of [390, 820, 1280]) {
			await page.setViewportSize({ width, height: tall ? 1600 : width === 390 ? 844 : 900 });
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
			await focus?.evaluate((element) => element.scrollIntoView({ block: 'center' }));
			await waitForStableVisuals(page);
			if (SHOTS) {
				mkdirSync(SHOTS, { recursive: true });
				await page.screenshot({ path: `${SHOTS}/${name}-${width}-${mode === 'dark' ? 'dunkel' : 'hell'}.png`, animations: 'disabled', mask: [page.getByTestId('device-code')] });
			}
		}
	}
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	await page.setViewportSize(before);
}

/** Phone with 200 % text: nothing cut, broken or wider than the screen. */
async function large(name: string) {
	const before = page.viewportSize()!;
	await page.setViewportSize({ width: 390, height: 844 });
	await rememberSizes(page);
	await largeText(page, true);
	await waitForStableVisuals(page);
	const found = await largeTextProblems(page);
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-390-gross.png`, animations: 'disabled', mask: [page.getByTestId('device-code')] });
	// A sheet can push its own content past the screen without the page getting wider.
	const outside = await page.evaluate(() =>
		[...document.querySelectorAll('dialog[open] *, [role="dialog"] *')]
			.filter((element) => element.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
			.map((element) => `${element.tagName} ${element.getAttribute('class')}`.slice(0, 120))
			.slice(0, 6)
	);
	expect.soft({ name, outside }).toEqual({ name, outside: [] });
	await largeText(page, false);
	await page.setViewportSize(before);
	expect.soft({ name, ...found }).toEqual({ name, cut: [], loose: [], tabs: [], broken: [], overflowX: 0, wide: [], fixed: [], nav: [] });
}

test.beforeAll(async ({ browser, playwright, baseURL }) => {
	page = await signedInPage(browser, 'Mara');
	device = await playwright.request.newContext({ baseURL });
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	recordPageErrors(page, problems);
	for (const name of ['Gartenplanung', 'Sommerfest', 'Kochbuch']) {
		projects[name] = (await call<{ id: string }>('post', '/v1/projects', { name })).id;
		if (name !== 'Kochbuch') await call('put', `/v1/projects/${projects[name]}/sync`, { repository: `github.com/example/${name.toLowerCase()}` });
	}
});

test.afterAll(async () => {
	expect(problems).toEqual([]);
	await device.dispose();
	await page.context().close();
});

// The shared page can otherwise appear in Playwright's failure context with a still-valid code.
test.afterEach(async ({}, info) => {
	if (info.status !== info.expectedStatus) {
		await page.getByTestId('device-code').evaluateAll((elements) => elements.forEach((element) => { element.textContent = '[redacted]'; }));
	}
});

const dialog = (name: 'device-add' | 'device-detail') => page.getByTestId(name);

test('loading and a failed load are shown, retry works', async () => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/devices', async (route) => {
		await held;
		await route.fulfill({ status: 500, json: { error: true } });
	});
	await page.goto('/machines');
	await expect(page.getByTestId('devices-loading')).toBeVisible();
	await shots('geraete-laedt', page.getByTestId('devices'));
	release();
	const section = page.getByTestId('devices');
	await expect(section).toContainText('Geräte konnten nicht geladen werden');
	await shots('geraete-fehler', page.getByTestId('devices'));
	await page.unroute('**/v1/devices');
	await section.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(section).toContainText('Noch kein Gerät eingebunden.');
	// The simulated failure is logged by the browser; it is not a page error of its own.
	problems.length = 0;
});

test('unfinished device settings require an explicit discard', async () => {
	test.setTimeout(SHOTS ? 180_000 : 60_000);
	await page.goto('/machines');
	await page.getByTestId('device-add-open').click();
	const form = dialog('device-add');
	await form.getByLabel('Name', { exact: true }).fill('Noch nicht fertig');
	await form.getByLabel('Gartenplanung, Tests').check();
	await form.getByTestId('device-when-night').click();
	await form.getByRole('slider', { name: 'Prozessor' }).focus();
	await page.keyboard.press('ArrowRight');
	for (const close of [
		() => page.keyboard.press('Escape'),
		() => form.getByRole('button', { name: 'Schließen', exact: true }).click(),
		() => page.getByTestId('dialog-backdrop').locator(':scope > button').click({ position: { x: 2, y: 2 }, force: true })
	]) {
		await close();
		await expect(form.getByTestId('device-discard-confirm')).toBeVisible();
		await shots('geraet-angaben-behalten');
		// Escape dismisses the question safely, too.
		await page.keyboard.press('Escape');
		await expect(form.getByLabel('Name', { exact: true })).toHaveValue('Noch nicht fertig');
		await expect(form.getByLabel('Gartenplanung, Tests')).toBeChecked();
		await expect(form.getByTestId('device-when-night')).toHaveAttribute('aria-pressed', 'true');
		await expect(form.getByRole('slider', { name: 'Prozessor' })).toHaveAttribute('aria-valuetext', '60 %');
	}
	await page.keyboard.press('Escape');
	await form.getByTestId('device-discard-confirm').click();
	await expect(form).toHaveCount(0);
	await expect(page.getByTestId('device-add-open')).toBeFocused();
	await page.getByTestId('device-add-open').click();
	await expect(form.getByLabel('Name', { exact: true })).toHaveValue('');
	await expect(form.getByLabel('Gartenplanung, Tests')).not.toBeChecked();
	await expect(form.getByRole('slider', { name: 'Prozessor' })).toHaveAttribute('aria-valuetext', '50 %');
	await page.keyboard.press('Escape');
	await expect(form).toHaveCount(0);
});

test('a device is added with one command and its projects', async () => {
	test.setTimeout(SHOTS ? 240_000 : 90_000);
	await page.goto('/machines');
	await expect(page.getByTestId('devices')).toContainText('Noch kein Gerät eingebunden.');
	await shots('geraete-leer', page.getByTestId('devices'));
	await large('geraete-leer');
	await page.getByTestId('device-add-open').click();
	const form = dialog('device-add');
	await expect(form.getByTestId('device-trust')).toContainText('Wer bestimmt, was hier läuft?');
	await form.getByLabel('Name').fill('Server im Keller');
	await form.getByLabel('Gartenplanung, Tests').check();
	// A project without a repository has nothing to test: no key to press.
	await expect(form.getByLabel('Kochbuch, Tests')).toHaveCount(0);
	// However long the list of projects is, the next step stays on the screen.
	await expect(form.getByTestId('device-show-command')).toBeInViewport();
	await shots('geraet-einbinden');
	await large('geraet-einbinden');
	let creations = 0;
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/devices', async (route) => {
		if (route.request().method() !== 'POST') return route.continue();
		creations++;
		await held;
		await route.continue();
	});
	await form.getByTestId('device-show-command').click();
	await page.keyboard.press('Escape');
	await expect(form.getByTestId('device-discard-confirm')).toBeDisabled();
	await expect(form.getByTestId('device-discard')).toContainText('Befehl wird erstellt');
	release();
	await expect(form.getByTestId('device-discard-confirm')).toBeEnabled();
	await expect(form.getByTestId('device-discard')).toContainText('nicht erneut anzeigen');
	await form.getByTestId('device-discard-keep').click();
	const command = await form.getByTestId('device-command').innerText();
	expect(command).toMatch(/^curl -fsS \S+\/node \| sh -s -- --cpu 50 --ram 50 --disk 100 --when always$/);
	// The code is not part of the command; the device asks for it.
	const code = await form.getByTestId('device-code').innerText();
	expect(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(code)).toBe(true);
	await expect(form.getByTestId('device-countdown')).toContainText('gültig noch');
	await expect(form.getByTestId('device-preview')).toContainText('So fragt das Gerät nach');
	await shots('geraet-befehl');
	await large('geraet-befehl');
	for (const close of [
		() => page.keyboard.press('Escape'),
		() => form.getByRole('button', { name: 'Schließen', exact: true }).click(),
		() => page.getByTestId('dialog-backdrop').locator(':scope > button').click({ position: { x: 2, y: 2 }, force: true }),
		() => form.getByRole('button', { name: 'Fertig', exact: true }).click()
	]) {
		await close();
		await expect(form.getByTestId('device-discard')).toContainText('nicht erneut anzeigen');
		await shots('geraet-code-behalten');
		await form.getByTestId('device-discard-keep').click();
		// Boolean assertions cannot print the one-time code to a failing report.
		expect(await form.getByTestId('device-code').innerText() === code).toBe(true);
		expect(await form.getByTestId('device-command').innerText() === command).toBe(true);
	}
	expect(creations).toBe(1);
	await page.unroute('**/v1/devices');

	await page.keyboard.press('Escape');
	const paired = await device.post('/v1/runner/pair', { data: { code } });
	expect(paired.status()).toBe(200);
	token = ((await paired.json()) as { token: string }).token;
	expect((await beat()).status).toBe(200);
	await expect(form.getByTestId('device-discard')).toContainText('arbeitet ab jetzt selbstständig');
	await form.getByTestId('device-discard-keep').click();
	await expect(form.getByTestId('device-connected')).toContainText('arbeitet ab jetzt selbstständig');
	await expect(form).not.toContainText('mit „j“');
	await shots('geraet-gerade-verbunden');
	const check = await claim();
	await node(`/v1/node/jobs/${check.body.id as string}/result`, { outcome: 'passed', output: 'ok', seconds: 14 });
	await form.getByRole('button', { name: 'Fertig' }).click();
});

test('the device shows its work; projects are chosen and it can be paused', async () => {
	test.setTimeout(SHOTS ? 400_000 : 90_000);
	await call('post', '/v1/devices/jobs', { projectID: projects.Gartenplanung, recipe: 'python-unittest', commit: 'a'.repeat(40) });
	const job = await claim();
	expect(job.body.cloneURL).toBe('https://github.com/example/gartenplanung.git');
	await beat([job.body.id as string]);
	await page.reload();
	await shots('rechner-mit-geraet');
	// Keyboard only: open the device with Enter.
	const card = page.getByTestId('device-card').filter({ hasText: 'Server im Keller' });
	await card.focus();
	await page.keyboard.press('Enter');
	const detail = dialog('device-detail');
	await expect(detail.getByTestId('device-state')).toHaveText('Verbunden · Debian GNU/Linux 13');
	await expect(detail.getByTestId('device-usage')).toContainText('31 % von höchstens 50 %');
	await expect(detail.getByTestId('device-job').first()).toContainText('läuft seit');
	await expect(detail.getByTestId('device-check')).toContainText('Verbindung steht');
	await expect(detail.getByTestId('device-check')).toContainText('Testaufgabe bestanden in 14 s');
	await expect(detail.getByTestId('device-allowed')).toHaveText('Erlaubt für 1 von 3 Projekten');
	await shots('geraet-verbunden');
	await large('geraet-verbunden');

	await detail.getByTestId('device-projects').click();
	await detail.getByLabel('Alle Projekte, Builds').check();
	await expect(detail.getByLabel('Sommerfest, Builds')).toBeChecked();
	await shots('geraet-projekte');
	await large('geraet-projekte');
	await detail.getByRole('button', { name: 'Fertig' }).click();
	await expect(detail.getByTestId('device-allowed')).toHaveText('Erlaubt für 2 von 3 Projekten');

	// A person starts a test, with the keyboard.
	await detail.getByTestId('device-start-job').focus();
	await page.keyboard.press('Enter');
	await expect(detail.getByTestId('device-job-form')).toContainText('neueste Stand des Hauptzweigs');
	await shots('aufgabe-starten');
	await large('aufgabe-starten');
	await detail.getByTestId('device-job-start').focus();
	await page.keyboard.press('Enter');
	await expect(detail.getByTestId('device-job').filter({ hasText: 'wartet' })).toContainText('Gartenplanung');
	await shots('geraet-aufgabe-wartet', detail.getByTestId('device-job').first());
	await page.keyboard.press('Escape');
	await expect(detail).toHaveCount(0);
	await expect(card).toBeFocused();
	await card.click();

	await detail.getByTestId('device-limits').click();
	await shots('geraet-grenzen');
	await detail.getByRole('button', { name: 'Abbrechen' }).click();
	if (SHOTS) {
		// A device is "off" after a minute of silence; only the pictures wait for that, the rule has its server test.
		await expect(detail.getByTestId('device-state')).toContainText('Gerade aus', { timeout: 90_000 });
		await shots('geraet-aus');
		await beat([job.body.id as string]);
	}

	await detail.getByTestId('device-pause').click();
	await expect(detail.getByTestId('device-state')).toContainText('Angehalten');
	await expect(detail.getByTestId('device-control')).toContainText('Anhalten angefordert');
	await shots('geraet-angehalten-angefordert', undefined, true);
	expect((await beat([job.body.id as string])).body.paused).toBe(true);
	await beat([job.body.id as string], true);
	await expect(detail.getByTestId('device-control')).toContainText('Vom Gerät bestätigt', { timeout: 10_000 });
	await shots('geraet-angehalten-bestaetigt', undefined, true);
	await large('geraet-angehalten-bestaetigt');
	if (SHOTS) {
		await expect(detail.getByTestId('device-control')).toContainText('nicht erreichbar', { timeout: 90_000 });
		await shots('geraet-angehalten-unerreichbar', undefined, true);
		await large('geraet-angehalten-unerreichbar');
		await beat([job.body.id as string], true);
	}
	await detail.getByTestId('device-pause').click();
	await expect(detail.getByTestId('device-state')).toContainText('Verbunden');
});

test('removal shows what goes and what stays, waits for the job and counts', async () => {
	const detail = dialog('device-detail');
	await detail.getByTestId('device-remove').click();
	const preview = detail.getByTestId('device-remove-preview');
	await expect(preview).toContainText('Wird gelöscht');
	await expect(preview).toContainText('Bleibt');
	await expect(preview).toContainText('Dort läuft noch eine Aufgabe');
	await shots('geraet-entfernen');
	await large('geraet-entfernen');
	await detail.getByTestId('device-remove-confirm').click();
	await expect(detail.getByTestId('device-removing')).toBeVisible();
	await shots('geraet-wird-entfernt');

	// The device: the job ends, then the server asks it to go.
	const job = await node('/v1/node/heartbeat', { version: '0.1.0', limits, recipes: [], runningJobIDs: [], diskUsedBytes: 0 });
	expect(job.body.command).toBeUndefined();
	const running = (await (await page.request.get('/v1/devices')).json()) as { devices: { running: { id: string }[] }[] };
	await node(`/v1/node/jobs/${running.devices[0].running[0].id}/result`, { outcome: 'passed', output: 'ok' });
	expect((await beat()).body.command).toBe('remove');
	expect((await node('/v1/node/removed', { counted: 7, left: [] })).status).toBe(204);
	expect((await beat()).status).toBe(401);
	await expect(detail.getByTestId('device-counted')).toHaveText('Nachgezählt: 7 von 7 angelegten Teilen sind weg.', { timeout: 10_000 });
	await expect(detail.getByTestId('device-after')).toContainText('Keine Aufgabe verloren');
	await expect(detail.getByTestId('device-add-new')).toBeVisible();
	await shots('geraet-entfernt');
	await large('geraet-entfernt');
	await detail.getByTestId('device-forget').click();
	await expect(page.getByTestId('device-card')).toHaveCount(0);
});

test('the emergency stop asks once and pauses every device', async () => {
	const added = await call<{ code: string }>('post', '/v1/devices', { limits, name: 'Zweiter Rechner' });
	token = ((await (await device.post('/v1/runner/pair', { data: { code: added.code } })).json()) as { token: string }).token;
	await beat();
	await page.reload();
	await page.getByTestId('devices-stop').click();
	await shots('geraete-alle-anhalten');
	await page.getByTestId('devices-stop-confirm').click();
	await expect(page.getByTestId('device-card')).toContainText('Anhalten angefordert');
	expect((await beat()).body.paused).toBe(true);
});

test('what could not be deleted is named, and nothing claims it is all gone', async () => {
	await page.getByTestId('device-card').click();
	const detail = dialog('device-detail');
	await detail.getByTestId('device-remove').click();
	await detail.getByTestId('device-remove-confirm').click();
	await expect(detail.getByTestId('device-removing')).toBeVisible();
	expect((await beat()).body.command).toBe('remove');
	expect((await node('/v1/node/removed', { counted: 13, left: ['user', 'dir'] })).status).toBe(204);
	await expect(detail.getByTestId('device-leftovers')).toContainText('1 × Benutzer', { timeout: 10_000 });
	await expect(detail).toContainText('Nicht alles entfernt');
	await expect(detail).not.toContainText('Restlos entfernt');
	await expect(detail.getByTestId('device-remove-command')).toContainText('sudo todolino-node remove');
	await shots('geraet-reste');
	await large('geraet-reste');
	await detail.getByTestId('device-forget').click();
	await expect(page.getByTestId('device-card')).toHaveCount(0);
});

test('a valid code can be abandoned deliberately without changing its server lifetime', async () => {
	await page.goto('/machines');
	await page.getByTestId('device-add-open').click();
	const form = dialog('device-add');
	await form.getByTestId('device-show-command').click();
	const code = await form.getByTestId('device-code').innerText();
	await form.getByRole('button', { name: 'Fertig', exact: true }).click();
	await expect(form.getByTestId('device-discard')).toContainText('bleibt bis zum angezeigten Ablauf gültig');
	await form.getByTestId('device-discard-confirm').click();
	await expect(form).toHaveCount(0);
	await page.getByTestId('device-add-open').click();
	await expect(form.getByTestId('device-show-command')).toBeVisible();
	await expect(form.getByTestId('device-code')).toHaveCount(0);
	await page.keyboard.press('Escape');
	// Only status is reported, never the response token or code.
	expect((await device.post('/v1/runner/pair', { data: { code } })).status()).toBe(200);
});

test('a code that ran out says so', async () => {
	await page.clock.install();
	await page.goto('/machines');
	await page.getByTestId('device-add-open').click();
	const form = dialog('device-add');
	await form.getByTestId('device-show-command').click();
	await expect(form.getByTestId('device-countdown')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(form.getByTestId('device-discard-confirm')).toBeVisible();
	await page.clock.fastForward('10:05');
	await expect(form.getByTestId('device-discard')).toContainText('abgelaufen');
	await form.getByTestId('device-discard-keep').click();
	await expect(form.getByTestId('device-code-expired')).toContainText('abgelaufen');
	await shots('geraet-code-abgelaufen');
	await form.getByRole('button', { name: 'Fertig', exact: true }).click();
	await expect(form.getByTestId('device-discard')).toContainText('Projektwahl gehen beim Verlassen verloren');
	await form.getByTestId('device-discard-confirm').click();
	await expect(form).toHaveCount(0);
});
