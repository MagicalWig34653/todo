import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { barNames, PHONE_BAR } from './support/areas';
import { expectWholeLogo } from './support/logo';

// Card 2BBC71DF: the desktop navigation floats as two bodies, a device rail (talk key, day gauge, settings) and the side panel.
// Phones: the day gauge is a strip with the talk key, below it the bar with the areas and the search (card 3B035C44).
// Needs a fresh backend database.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };

test.beforeAll(async ({ browser }) => {
	// Registration needs more than the hook's default 30 s on a busy machine.
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Mara Sommer');
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const project = await post('/v1/projects', { name: 'Hofladen-Webshop' });
	const due = new Date();
	due.setHours(23, 0, 0, 0);
	for (const [title, status] of [['Testbestellungen', 'done'], ['Versandkosten', 'open'], ['Impressum', 'open']]) {
		const task = await post('/v1/tasks', { projectID: project.id, title });
		const planned = await page.request.put(`/v1/planning/tasks/${task.id}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: due.toISOString() } });
		expect(planned.ok(), `planning ${planned.status()}`).toBe(true);
		if (status === 'done') {
			const current = await (await page.request.get(`/v1/tasks/${task.id}/context`)).json();
			const done = await page.request.patch(`/v1/tasks/${task.id}`, { ...json, data: { status, version: current.task.version } });
			expect(done.ok(), `done ${done.status()}`).toBe(true);
		}
	}
});
test.afterAll(async () => {
	await page?.context().close();
});

for (const [device, width, height] of [['desktop', 1280, 800], ['tablet', 768, 1024]] as const) {
	test(`${device}: rail and side panel float, every control exists once`, async () => {
		await page.setViewportSize({ width, height });
		await page.goto('/for-you');
		const nav = page.locator('#main-nav');
		for (const part of ['device-rail', 'side-panel']) {
			const box = (await nav.getByTestId(part).boundingBox())!;
			expect(box.x, `${part} left gap`).toBeGreaterThanOrEqual(8);
			expect(box.y, `${part} top gap`).toBeGreaterThanOrEqual(8);
			expect(height - box.y - box.height, `${part} bottom gap`).toBeGreaterThanOrEqual(8);
		}
		// The page content starts beside the panel, not under it.
		const panel = (await nav.getByTestId('side-panel').boundingBox())!;
		expect((await page.locator('main').boundingBox())!.x).toBeGreaterThanOrEqual(panel.x + panel.width);
		await expect(page.getByTestId('phone-entry').filter({ visible: true })).toHaveCount(1);
		await expect(nav.getByTestId('device-rail').getByTestId('phone-entry')).toHaveAccessibleName('Mit dem Brain sprechen');
		await expect(page.getByTestId('account-menu').filter({ visible: true })).toHaveCount(1);
		for (const name of ['Assistent', 'Benachrichtigungen']) await expect(nav.getByRole('button', { name, exact: true }), name).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
	});
}

test('the logo at the top of the rail is shown whole, light and dark', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await page.goto('/for-you');
		const logo = page.getByTestId('device-rail').getByRole('img', { name: 'Todolino' });
		await expect(logo).toHaveAttribute('src', '/logo.svg?v=3');
		await expectWholeLogo(logo);
		// CI keeps these as evidence (artifact playwright-pictures).
		if (process.env.E2E_PICTURES) await page.screenshot({ path: `${process.env.E2E_PICTURES}/logo-desktop-${colorScheme}.png` });
	}
	// The phone head carries the same double-row logo (card C4A27C46).
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/for-you');
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await expect(page.getByRole('img', { name: 'Todolino' }).filter({ visible: true })).toHaveAttribute('src', '/logo.svg?v=3');
		if (process.env.E2E_PICTURES) await page.screenshot({ path: `${process.env.E2E_PICTURES}/logo-phone-${colorScheme}.png` });
	}
	await page.emulateMedia({ colorScheme: null });
});

test('wide screens: rail and panel have the measures of the design template, open and collapsed', async () => {
	await page.setViewportSize({ width: 1440, height: 950 });
	await page.goto('/for-you');
	const nav = page.locator('#main-nav');
	const box = async (el: Locator) => (await el.boundingBox())!;
	const rail = await box(nav.getByTestId('device-rail'));
	expect([rail.x, rail.y, rail.width]).toEqual([16, 16, 84]);
	const panel = await box(nav.getByTestId('side-panel'));
	expect([panel.x, panel.width]).toEqual([112, 236]);
	// The page is a raised body of its own, the same gap away and as high as the rail.
	const body = await box(page.locator('.page-body'));
	expect([body.x, body.y]).toEqual([360, 16]);
	expect(await page.locator('.page-body').evaluate((el) => getComputedStyle(el).borderRadius)).toBe('26px');
	expect(await page.locator('.page-body').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
	await nav.getByRole('button', { name: 'Seitenleiste ein- oder ausblenden' }).click();
	expect((await box(page.locator('main'))).x).toBeGreaterThanOrEqual(112);
	await page.getByRole('button', { name: 'Seitenleiste einblenden' }).click();
});

test('the day gauge shows today and cannot be operated', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	const gauge = page.getByTestId('day-meter');
	await expect(gauge).toHaveAccessibleName('Heute 1 von 3 erledigt');
	await expect(gauge.getByTestId('day-done')).toHaveText('1');
	await expect(gauge.locator('i[data-on]')).not.toHaveCount(0);
	const state = await gauge.evaluate((el) => ({ cursor: getComputedStyle(el).cursor, focusable: el.matches('[tabindex], button, a, input') || !!el.querySelector('[tabindex], button, a, input') }));
	expect(state).toEqual({ cursor: 'default', focusable: false });
});

test('keys show keyboard focus, a low window shows fewer ticks', async () => {
	await page.setViewportSize({ width: 1024, height: 800 });
	await page.goto('/for-you');
	const nav = page.locator('#main-nav');
	const assistant = nav.getByRole('button', { name: 'Assistent', exact: true });
	await nav.getByTestId('area-now').focus();
	await page.keyboard.press('Tab');
	await expect(assistant).toBeFocused();
	expect(await assistant.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
	const ticks = await page.getByTestId('day-meter').locator('i').count();
	expect(ticks).toBeGreaterThan(10);
	await page.setViewportSize({ width: 1024, height: 460 });
	const gauge = page.getByTestId('day-meter');
	// As many ticks as fit: fewer than on the high window, none of them cut off.
	await expect.poll(() => gauge.locator('i').count()).toBeLessThan(ticks);
	const cut = await gauge.evaluate((el) => {
		const box = el.getBoundingClientRect();
		return [...el.querySelectorAll('i')].filter((i) => i.getBoundingClientRect().top < box.top || i.getBoundingClientRect().bottom > box.bottom).length;
	});
	expect(cut).toBe(0);
	await expect(gauge.getByTestId('day-done')).toBeVisible();
});

test('a round key for a new task sits below the talk key on every page, also collapsed and on a low window', async () => {
	const rail = page.getByTestId('device-rail');
	const key = page.getByTestId('create-task-open');
	const check = async (where: string) => {
		await expect(key, where).toHaveCount(1);
		const [r, talk, add, gauge, account] = await Promise.all([rail, rail.getByTestId('phone-entry'), key, page.getByTestId('day-meter'), rail.getByTestId('account-menu')].map(async (el) => (await el.boundingBox())!));
		expect(add.y, `${where}: below the talk key`).toBeGreaterThanOrEqual(talk.y + talk.height);
		expect(gauge.y, `${where}: above the gauge`).toBeGreaterThan(add.y + add.height);
		expect(add.width, `${where}: smaller than the talk key`).toBeLessThan(54);
		expect(account.y + account.height, `${where}: everything inside the rail`).toBeLessThanOrEqual(r.y + r.height);
		const outside = await rail.evaluate((el) => [...el.querySelectorAll('span')].filter((s) => s.getClientRects().length && (s.getBoundingClientRect().left < el.getBoundingClientRect().left + 1 || s.getBoundingClientRect().right > el.getBoundingClientRect().right - 1)).map((s) => s.textContent));
		expect(outside, `${where}: words inside the rail`).toEqual([]);
	};
	for (const [width, height] of [[1440, 950], [1024, 480], [834, 1112]]) {
		await page.setViewportSize({ width, height });
		for (const path of ['/', '/for-you', '/settings', '/search']) {
			await page.goto(path);
			await expect(rail).toBeVisible();
			await check(`${width}x${height} ${path}`);
		}
	}
	await page.setViewportSize({ width: 1280, height: 480 });
	await page.getByRole('button', { name: 'Seitenleiste ein- oder ausblenden' }).click();
	await check('collapsed');
	await expect(key).toHaveAccessibleName('Neue Aufgabe');
	await key.click();
	await expect(page.getByTestId('card-draft')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Seitenleiste einblenden' }).click();
});

test('collapsed: the panel goes, the rail with talk key and settings stays', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/for-you');
	const nav = page.locator('#main-nav');
	await nav.getByRole('button', { name: 'Seitenleiste ein- oder ausblenden' }).click();
	await expect(nav.getByTestId('side-panel')).toHaveCount(0);
	await expect(nav.getByTestId('phone-entry')).toBeVisible();
	await nav.getByTestId('account-menu').click();
	await expect(page).toHaveURL(/\/settings/);
	await page.getByRole('button', { name: 'Seitenleiste einblenden' }).click();
	await expect(nav.getByTestId('side-panel')).toBeVisible();
});

test('rail and panel move with the shared motion block: keys lift and sink, rows give way, reduced motion stands still', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await page.goto('/for-you');
	const nav = page.locator('#main-nav');
	const offset = (el: Element) => new DOMMatrix(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).m42;
	const create = page.getByRole('button', { name: 'Neue Aufgabe', exact: true });
	for (const key of [create, nav.getByTestId('account-menu'), nav.getByRole('button', { name: 'Benachrichtigungen', exact: true }), nav.locator('.talk-cap')]) {
		await page.mouse.move(700, 700);
		await expect.poll(() => key.evaluate(offset)).toBe(0);
		await key.hover();
		await expect.poll(() => key.evaluate(offset)).toBe(-2);
		await page.mouse.down();
		await expect.poll(() => key.evaluate(offset)).toBe(3);
		// Released elsewhere, so nothing is opened.
		await page.mouse.move(700, 700);
		await page.mouse.up();
		expect(await key.evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThanOrEqual(0.25);
	}
	// Menu rows, project rows and the small keys of the project list: lift on hover, sink when pressed.
	const top = async (el: Locator) => (await el.boundingBox())!.y;
	for (const row of [nav.getByTestId('area-tasks'), nav.getByTestId('project-item').first().locator('> div').first(), nav.getByTestId('add-project')]) {
		await page.mouse.move(700, 700);
		await page.waitForTimeout(400);
		const rest = await top(row);
		await row.hover();
		await expect.poll(async () => Math.round((await top(row)) - rest)).toBe(-2);
		await page.mouse.down();
		await expect.poll(async () => Math.round((await top(row)) - rest)).toBe(1);
		// Released elsewhere, so nothing is opened.
		await page.mouse.move(700, 700);
		await page.mouse.up();
	}
	const ticks = await page.getByTestId('day-meter').locator('i.tick').count();
	expect(ticks).toBeGreaterThan(20);
	expect(ticks).toBeLessThanOrEqual(44);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(await create.evaluate((el) => getComputedStyle(el).transitionProperty)).toBe('none');
});

test('phone: day strip with the talk key, below it four areas and the search; scrolling folds the bar', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/for-you');
	const bar = page.getByRole('navigation', { name: 'Hauptnavigation' });
	await expect.poll(() => barNames(bar)).toEqual(PHONE_BAR);
	const key = bar.getByTestId('phone-entry');
	await expect(key).toHaveAccessibleName('Mit dem Brain sprechen');
	await expect(page.getByTestId('phone-entry').filter({ visible: true })).toHaveCount(1);
	const gauge = bar.getByTestId('day-meter');
	await expect(gauge).toHaveAccessibleName('Heute 1 von 3 erledigt');
	const strip = (await gauge.boundingBox())!;
	expect(strip.width).toBeGreaterThan(strip.height * 4);
	const talk = (await key.boundingBox())!;
	expect(talk.x).toBeGreaterThan(strip.x + strip.width);
	expect((await bar.getByTestId('tab-tasks').boundingBox())!.y).toBeGreaterThan(talk.y + talk.height);
	for (const [width, height] of [[320, 640], [390, 844]]) {
		await page.setViewportSize({ width, height });
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}`).toBeLessThanOrEqual(0);
		// The end of the page stays reachable above the bar.
		const padding = await page.locator('main').evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
		expect(padding, `${width}`).toBeGreaterThanOrEqual(height - (await bar.boundingBox())!.y);
	}
	// Scrolling down folds the areas into one key beside the strip; that key and scrolling up bring them back.
	await page.locator('main').evaluate((el) => (el.style.minHeight = '3000px'));
	await page.evaluate(() => window.scrollTo(0, 600));
	await expect(bar.getByTestId('tabs-open')).toBeVisible();
	await expect(bar.getByTestId('tab-tasks')).toHaveCount(0);
	await bar.getByTestId('tabs-open').click();
	await expect(bar.getByTestId('tab-tasks')).toBeVisible();
	await page.evaluate(() => window.scrollTo(0, 1200));
	await expect(bar.getByTestId('tabs-open')).toBeVisible();
	await page.evaluate(() => window.scrollTo(0, 900));
	await expect(bar.getByTestId('tab-tasks')).toBeVisible();
});

test('the talk key stays orange whatever accent the account picks', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/settings/appearance');
	await page.getByTestId('accent-teal').click();
	for (const width of [1280, 390]) {
		await page.setViewportSize({ width, height: 844 });
		const paint = await page.getByTestId('phone-entry').filter({ visible: true }).locator('.talk-cap').evaluate((el) => getComputedStyle(el).backgroundImage);
		expect(paint, `${width}`).toContain('rgb(242, 84, 8)');
	}
});
