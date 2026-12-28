import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card A7041CE6: the person chooses what the gauge of the device rail shows: today's work, the agents or the load of the seats.
// The choice belongs to the account. Needs a fresh backend database:  scripts/web-check.sh rail-gauge
test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.use({ serviceWorkers: 'block' });

const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Mara Sommer');
});
test.afterAll(async () => {
	await page?.context().close();
});

const gauge = () => page.getByTestId('device-rail').getByTestId('day-meter');
const menu = () => page.getByRole('menu', { name: 'Was soll hier stehen?' });
const items = () => menu().getByRole('menuitemradio');
const open = async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	await expect(gauge()).toBeVisible();
};
const tones = (tone: string) => gauge().locator(`i[data-tone="${tone}"]`);

/** 7 working, 2 waiting, 1 stuck, 2 free. */
async function reportSeats() {
	const seat = (i: number, verdict: string | null) => ({
		id: `claude-${i}`,
		kind: 'claude',
		state: verdict ? 'running' : 'free',
		...(verdict ? { verdict: { kind: verdict } } : {})
	});
	const verdicts = [...Array(7).fill('working'), 'waiting', 'waiting', 'stuck', null, null];
	const response = await page.request.put('/v1/seats', { ...json, data: { header: { ampel: 'gruen' }, seats: verdicts.map((v, i) => seat(i + 1, v)) } });
	expect(response.ok(), `seats ${response.status()}`).toBe(true);
}

test('without reported seats only today can be chosen', async () => {
	await open();
	await expect(gauge()).toHaveAccessibleName(/Heute ist nichts fällig\. Anzeige wählen/);
	await gauge().click();
	await expect(items()).toHaveCount(1);
	await expect(page.getByTestId('gauge-hint')).toContainText('sobald Plätze gemeldet sind');
	await page.keyboard.press('Escape');
	await expect(menu()).toHaveCount(0);
	await expect(gauge()).toBeFocused();
});

test('agents: chosen with the keyboard, one tick per seat, kept for the account', async () => {
	await reportSeats();
	await open();
	await gauge().focus();
	await page.keyboard.press('Enter');
	await expect(items()).toHaveCount(3);
	await expect(items().first()).toBeFocused();
	await expect(items().first()).toHaveAttribute('aria-checked', 'true');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(menu()).toHaveCount(0);
	await expect(gauge()).toHaveAccessibleName('7 arbeiten, 2 warten, 1 hängt, 2 frei. Anzeige wählen');
	await expect(gauge().getByTestId('gauge-figure')).toHaveText('7');
	await expect(gauge()).toContainText('von 12');
	await expect(tones('ok')).toHaveCount(7);
	await expect(tones('wait')).toHaveCount(2);
	await expect(tones('bad')).toHaveCount(1);
	await expect(tones('off')).toHaveCount(2);
	// The approved green of marks and dots, not the darker one for text.
	const okFill = await page.evaluate(() => {
		const probe = document.body.appendChild(document.createElement('i'));
		probe.style.background = 'var(--ok-fill)';
		const color = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return color;
	});
	await expect(tones('ok').first()).toHaveCSS('background-color', okFill);
	await expect.poll(async () => (await (await page.request.get('/v1/me/preferences')).json()).rail?.gauge).toBe('agents');
	// Another computer of the same account: nothing stored on the device.
	await page.evaluate(() => localStorage.removeItem('todo.railGauge'));
	await open();
	await expect(gauge()).toContainText('Agents');
});

test('the seats are read once, not again and again', async () => {
	let reads = 0;
	const count = (request: { method(): string; url(): string }) => {
		if (request.method() === 'GET' && new URL(request.url()).pathname === '/v1/seats') reads++;
	};
	page.on('request', count);
	await open();
	await expect(gauge()).toContainText('Agents');
	await page.waitForTimeout(2_000);
	page.off('request', count);
	expect(reads).toBeGreaterThan(0);
	expect(reads).toBeLessThanOrEqual(2);
});

test('load: occupied seats in percent', async () => {
	await open();
	await gauge().click();
	await items().filter({ hasText: 'Auslastung' }).click();
	await expect(gauge()).toHaveAccessibleName('83 Prozent der Plätze belegt. Anzeige wählen');
	await expect(gauge().getByTestId('gauge-figure')).toHaveText('83');
	await expect(gauge()).toContainText('Prozent');
});

const seatsRead = (url: URL) => url.pathname === '/v1/seats';

test('an old report stays visible, pale, and the name says from when it is', async () => {
	await page.route(seatsRead, async (route) => {
		const body = await (await route.fetch()).json();
		body.snapshot.updatedAt = new Date(Date.now() - 3_600_000).toISOString();
		await route.fulfill({ json: body });
	});
	await open();
	await expect(gauge()).toHaveAccessibleName(/Stand von/);
	const dir = process.env.E2E_PICTURES;
	if (dir) {
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
			await open();
			await expect(gauge()).toHaveAccessibleName(/Stand von/);
			await page.screenshot({ path: `${dir}/rail-stale-${colorScheme}.png`, animations: 'disabled' });
		}
		await page.emulateMedia({ colorScheme: null });
	}
	await page.unroute(seatsRead);
});

test('while the seats are still loading, the menu has the keyboard', async () => {
	// The seat view is chosen, nothing is kept on the device and no answer comes.
	await page.route(seatsRead, () => {});
	await page.goto('/logo.svg');
	await page.evaluate(async () => {
		for (const db of await indexedDB.databases()) await new Promise((done) => (indexedDB.deleteDatabase(db.name!).onsuccess = done));
	});
	await open();
	await expect(gauge().locator('i.busy-pending').first()).toBeAttached();
	await gauge().focus();
	await page.keyboard.press('Enter');
	await expect(items().first()).toBeFocused();
	await page.keyboard.press('Escape');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('pictures of loading, failed, no seats and tablet, light and dark', async () => {
	const dir = process.env.E2E_PICTURES;
	test.skip(!dir, 'E2E_PICTURES not set');
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		await page.route(seatsRead, () => {});
		// The last answer is kept on the device; without it the gauge is really loading.
		await page.goto('/logo.svg');
		await page.evaluate(async () => {
			for (const db of await indexedDB.databases()) await new Promise((done) => (indexedDB.deleteDatabase(db.name!).onsuccess = done));
		});
		await open();
		await expect(gauge().locator('i.busy-pending').first()).toBeAttached();
		await page.screenshot({ path: `${dir}/rail-loading-${colorScheme}.png`, animations: 'disabled' });
		await page.unrouteAll({ behavior: 'ignoreErrors' });
		for (const [name, answer] of [['failed', null], ['none', { snapshot: null }]] as const) {
			await page.route(seatsRead, (route) => (answer ? route.fulfill({ json: answer }) : route.abort()));
			await open();
			await gauge().click();
			await expect(page.getByTestId('gauge-hint')).toBeVisible();
			await expect(items().first()).toBeFocused();
			await page.screenshot({ path: `${dir}/rail-${name}-${colorScheme}.png`, animations: 'disabled' });
			await page.keyboard.press('Escape');
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		}
		await page.setViewportSize({ width: 820, height: 1180 });
		await page.goto('/for-you');
		await expect(gauge()).toBeVisible();
		await gauge().click();
		await expect(items()).toHaveCount(3);
		await expect(items().locator('visible=true')).toHaveCount(3);
		await page.screenshot({ path: `${dir}/rail-tablet-${colorScheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: null });
});

test('pictures, light and dark', async () => {
	const dir = process.env.E2E_PICTURES;
	test.skip(!dir, 'E2E_PICTURES not set');
	// "Heute erledigt" with something to show: one of three tasks due today is done.
	const send = async (method: 'post' | 'patch', url: string, data: object) => {
		const response = await page.request[method](url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const projectID = (await send('post', '/v1/projects', { name: 'Garten' })).id;
	const ids: string[] = [];
	for (const title of ['Beete gießen', 'Rasen mähen', 'Hecke schneiden']) {
		const id = (await send('post', '/v1/tasks', { projectID, title })).id;
		const planned = await page.request.put(`/v1/planning/tasks/${id}`, { ...json, data: { priority: 0, reminders: [], dueAt: new Date().toISOString(), plannedAt: null } });
		expect(planned.ok(), await planned.text()).toBe(true);
		ids.push(id);
	}
	await send('patch', `/v1/tasks/${ids[0]}`, { version: 1, status: 'done' });
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
		for (const [name, file] of [['Heute erledigt', 'day'], ['Agents', 'agents'], ['Auslastung', 'load']] as const) {
			await open();
			await gauge().click();
			await items().filter({ hasText: name }).click();
			await expect(menu()).toHaveCount(0);
			await page.screenshot({ path: `${dir}/rail-${file}-${colorScheme}.png`, animations: 'disabled' });
		}
		await gauge().click();
		await expect(items()).toHaveCount(3);
		await page.screenshot({ path: `${dir}/rail-menu-${colorScheme}.png`, animations: 'disabled' });
		await page.keyboard.press('Escape');
	}
	await page.emulateMedia({ colorScheme: null });
});
