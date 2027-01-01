import { expect, test, type Page } from './support/systemprotokolle';

// The component catalog (docs/GESTALTUNG.md): every building block with its states, movement and pictures. Runs against the
// dev server only (the page does not exist in a built app) and needs no backend. SHOTS=<dir> also writes pictures to show.

async function open(page: Page) {
	await page.goto('/catalog');
	await expect(page.getByRole('heading', { name: 'Komponentenkatalog' })).toBeVisible({ timeout: 30_000 });
	await page.evaluate(() => document.fonts.ready);
}
const shift = (page: Page, testid: string) =>
	page.getByTestId(testid).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).m42);

test('the catalog shows every building block', async ({ page }) => {
	await open(page);
	for (const id of ['lock-note', 'button', 'card', 'segmented', 'menu-item', 'input', 'select', 'dialog', 'dot-display', 'ticks', 'talk-key', 'empty-state', 'badge', 'status', 'legend', 'switch', 'dial', 'stat-list', 'page-header', 'avatar', 'explainer', 'dot-text', 'radio', 'stepper', 'toast', 'message', 'question', 'tick-slider', 'task-card', 'task-mode', 'dot-glyph', 'resize-handle'])
		await expect(page.getByTestId(`block-${id}`)).toBeVisible();
});

// The blocks of the Toddler element catalog. With SHOTS each one is also written as a picture, light and dark.
const PICTURED = ['stepper', 'toast', 'message', 'question', 'tick-slider', 'task-card', 'dot-glyph', 'task-mode'];
for (const mode of ['light', 'dark'] as const) {
	test(`a picture of each block (${mode})`, async ({ page }) => {
		test.skip(!process.env.SHOTS, 'pictures are written for CI and for people, not compared');
		await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
		await page.setViewportSize({ width: 1024, height: 900 });
		await open(page);
		for (const id of PICTURED) await page.getByTestId(`block-${id}`).screenshot({ path: `${process.env.SHOTS}/block-${id}-${mode}.png` });
	});
}

test('the stepper counts and stops at its limits', async ({ page }) => {
	await open(page);
	const stepper = page.getByTestId('stepper-try');
	const value = stepper.locator('output');
	await expect(value).toHaveText('1');
	const less = stepper.getByRole('button', { name: 'Weniger' });
	const more = stepper.getByRole('button', { name: 'Mehr' });
	await expect(less).toBeDisabled();
	await more.click();
	await more.click();
	await expect(value).toHaveText('3');
	await expect(more).toBeDisabled();
	// The key at its limit stays in reach of keyboard and screen reader.
	await more.focus();
	await page.keyboard.press('Enter');
	await expect(more).toBeFocused();
	await expect(value).toHaveText('3');
	await less.click();
	await expect(value).toHaveText('2');
});

test('a short message goes by itself and the one with undo brings the task back', async ({ page }) => {
	await open(page);
	await page.getByTestId('toast-send').click();
	const note = page.getByTestId('toast-short');
	await expect(note).toContainText('Antwort gesendet');
	await expect(note).toBeHidden({ timeout: 6_000 });
	await page.getByTestId('toast-delete').click();
	const undo = page.getByTestId('toast-undo');
	await expect(undo).toContainText('Aufgabe gelöscht');
	await undo.getByRole('button', { name: 'Rückgängig' }).click();
	await expect(undo).toBeHidden();
	await expect(page.getByTestId('toast-delete')).toBeVisible();
});

test('a question is answered with one tap and the answer can be changed', async ({ page }) => {
	await open(page);
	const question = page.getByTestId('question-yes-no');
	await question.getByRole('button', { name: 'Ja' }).click();
	await expect(question).toContainText('Deine Antwort: Ja');
	await question.getByRole('button', { name: 'Ändern' }).click();
	await expect(question.getByRole('button', { name: 'Nein' })).toBeVisible();
});

test('with several choices one picks first and then sends', async ({ page }) => {
	await open(page);
	const question = page.getByTestId('question-pick');
	const send = question.getByRole('button', { name: 'Antwort senden' });
	await expect(send).toBeDisabled();
	await question.getByRole('radio', { name: 'Auf einer eigenen Seite' }).check();
	await send.click();
	await expect(question).toContainText('Deine Antwort: Auf einer eigenen Seite');
});

test('a notice and an error are said with their lamp, the error offers a way out', async ({ page }) => {
	await open(page);
	const block = page.getByTestId('block-message');
	await expect(block.getByRole('status').filter({ hasText: 'Morgen sind 4 Aufgaben fällig' })).toBeVisible();
	const error = block.getByTestId('message-try');
	await expect(error).toHaveAttribute('role', 'alert');
	await error.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(error).toHaveCount(0);
});

test('the tick slider is moved with the keyboard and by a tap', async ({ page }) => {
	await open(page);
	const slider = page.getByTestId('tick-slider-try').getByRole('slider');
	await expect(slider).toHaveValue('12');
	await slider.focus();
	await page.keyboard.press('ArrowRight');
	await expect(slider).toHaveValue('13');
	await expect(page.getByTestId('tick-slider-try').locator('i[data-handle]')).toHaveCount(1);
	const box = (await slider.boundingBox())!;
	await page.mouse.click(box.x + box.width - 2, box.y + box.height / 2);
	await expect(slider).toHaveValue('30');
	// A tap on a tick sets exactly that tick, also at the ends.
	for (const tick of [1, 29]) {
		const mark = (await page.getByTestId('tick-slider-try').locator('i').nth(tick).boundingBox())!;
		await page.mouse.click(mark.x + mark.width / 2, box.y + box.height / 2);
		await expect(slider).toHaveValue(String(tick));
	}
});

test('a card can be done, in the air, waiting with its question, and has a place to land', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page);
	const title = (id: string) => page.getByTestId(id).locator('[data-title]').evaluate((el) => getComputedStyle(el).color);
	expect(await title('card-done')).not.toBe(await title('card-open'));
	expect(await page.getByTestId('card-moving').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).b)).toBeLessThan(0);
	await expect(page.getByTestId('card-question-block').getByRole('button', { name: 'Frage beantworten' })).toBeVisible();
	await expect(page.getByTestId('drop-slot-box')).toHaveText('Hierher ziehen');
	await expect(page.getByTestId('drop-slot-line')).toBeVisible();
});

test('keys rise on hover, sink when pressed and spring back', async ({ page }) => {
	await open(page);
	const key = page.getByTestId('key-normal');
	expect(await shift(page, 'key-normal')).toBe(0);
	await key.hover();
	await expect.poll(() => shift(page, 'key-normal')).toBe(-2);
	await page.mouse.down();
	await expect.poll(() => shift(page, 'key-normal')).toBe(3);
	await page.mouse.up();
	await page.mouse.move(0, 0);
	await expect.poll(() => shift(page, 'key-normal')).toBe(0);
});

test('the keyboard ring is clearly visible on filled keys', async ({ page }) => {
	await open(page);
	await page.getByTestId('key-normal').focus();
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Tab');
	const ring = await page.getByTestId('key-normal').evaluate((el) => ({ style: getComputedStyle(el).outlineStyle, width: getComputedStyle(el).outlineWidth, offset: getComputedStyle(el).outlineOffset }));
	expect(ring).toEqual({ style: 'solid', width: '3px', offset: '3px' });
});

test('a card lifts on hover', async ({ page }) => {
	await open(page);
	await page.getByTestId('card-normal').hover();
	await expect.poll(() => shift(page, 'card-normal')).toBeCloseTo(-3, 1);
});

test('loading keeps the width and takes no second press', async ({ page }) => {
	await open(page);
	const key = page.getByTestId('key-try');
	const before = (await key.boundingBox())!.width;
	await key.click();
	await expect(key).toHaveAttribute('aria-busy', 'true');
	await expect(key).toBeDisabled();
	expect((await key.boundingBox())!.width).toBeCloseTo(before, 0);
	await expect(key).toBeEnabled();
});

test('reduced motion switches the movement off', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page);
	for (const id of ['key-normal', 'card-normal'])
		expect(await page.getByTestId(id).evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThan(0.001);
});

test('the dot screen comes to rest and draws nothing while idle', async ({ page }) => {
	await open(page);
	const canvas = page.getByTestId('display-normal').locator('canvas');
	await canvas.scrollIntoViewIfNeeded();
	await expect(canvas).toHaveAttribute('data-moving', 'false', { timeout: 10_000 });
});

test('every status says its word and carries its own symbol', async ({ page }) => {
	await open(page);
	const chips = page.getByTestId('status-states').locator('[data-slot="status"]');
	await expect(chips).toHaveText(['Offen', 'In Arbeit', 'Wartet auf dich', 'Fertig', '4 Tage zu spät']);
	const symbols = await chips.locator('svg').evaluateAll((all) => all.map((svg) => svg.innerHTML));
	expect(new Set(symbols).size).toBe(5);
	// In a row it reads as text, not as something to press.
	const hint = page.getByTestId('status-plain').locator('[data-slot="status"]').first();
	expect(await hint.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
});

test('a switch is flipped with the keyboard and takes no press while loading', async ({ page }) => {
	await open(page);
	const toggle = page.getByTestId('switch-try');
	await expect(toggle).not.toBeChecked();
	await toggle.focus();
	await page.keyboard.press('Space');
	await expect(toggle).toBeChecked();
	await expect(page.getByTestId('switch-loading')).toBeDisabled();
});

test('the dial tells its value and the dot screen names what is planned and late', async ({ page }) => {
	await open(page);
	await expect(page.getByTestId('dial-normal')).toHaveAttribute('aria-valuenow', '80');
	await expect(page.getByTestId('display-planned')).toContainText('Heute');
});

// The canvas has its own colour space: on a wide gamut screen it must be display-p3, or yellow and red are clipped to sRGB.
for (const [screen, space, painted] of [
	['srgb', 'srgb', { signal: [255, 200, 31], alert: [212, 33, 58] }],
	['p3', 'display-p3', { signal: [253, 200, 2], alert: [209, 2, 49] }]
] as const) {
	test(`the dot screen paints its yellow and red in the approved colours (${screen})`, async ({ page }) => {
		const session = await page.context().newCDPSession(page);
		await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'color-gamut', value: screen }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
		await open(page);
		const canvas = page.getByTestId('display-planned').locator('canvas');
		await canvas.scrollIntoViewIfNeeded();
		await expect(canvas).toHaveAttribute('data-moving', 'false', { timeout: 10_000 });
		// Pixels within one rounding step of each colour, read in the colour space of the screen.
		const found = await canvas.evaluate((el: HTMLCanvasElement, [colorSpace, wanted]) => {
			const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height, { colorSpace });
			return Object.fromEntries(Object.entries(wanted).map(([name, rgb]) => {
				let count = 0;
				for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255 && rgb.every((c, k) => Math.abs(data[i + k] - c) <= 3)) count++;
				return [name, count];
			}));
		}, [space, painted] as const);
		expect(found.signal, 'yellow pixels').toBeGreaterThan(5);
		expect(found.alert, 'red pixels').toBeGreaterThan(5);
	});
}

test('the file field takes a file without an error', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await open(page);
	const field = page.getByTestId('file-try');
	await field.setInputFiles({ name: 'angebot.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
	expect(await field.evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toBe('angebot.pdf');
	expect(errors).toEqual([]);
});

test('large figures and titles use the dot font from our own server', async ({ page, baseURL }) => {
	const fonts: string[] = [];
	page.on('request', (request) => request.resourceType() === 'font' && fonts.push(request.url()));
	await open(page);
	const title = page.getByTestId('block-page-header').getByRole('heading', { level: 2 }).last();
	await title.scrollIntoViewIfNeeded();
	expect(await title.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^"?Doto Variable/);
	await expect.poll(() => fonts.some((url) => url.includes('doto-latin-ext-full'))).toBe(true);
	expect(fonts.some((url) => url.includes('doto-latin-full'))).toBe(true);
	expect(fonts.filter((url) => new URL(url).origin !== new URL(baseURL!).origin)).toEqual([]);
	// Doto's colon looks like a cross: two round dots are drawn, the text stays an ordinary colon.
	await expect(title).toContainText('14:30');
	await expect(title.locator('[data-slot="dot-colon"]')).toHaveCount(1);
});

test('a long title in the dot font wraps on a narrow phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 780 });
	await open(page);
	for (const title of await page.getByTestId('block-page-header').getByRole('heading', { level: 2 }).all())
		expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the switch thumb follows the corner of its frame instead of turning into a pill', async ({ page }) => {
	await open(page);
	const well = page.getByTestId('block-segmented').locator('[data-slot="segmented"]').first();
	const radius = (el: Element) => parseFloat(getComputedStyle(el).borderTopLeftRadius);
	const padding = await well.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
	const outer = await well.evaluate(radius);
	for (const part of [well.locator('i').first(), well.getByRole('button').first()]) expect(await part.evaluate(radius)).toBeLessThanOrEqual(outer - padding);
});

test('one of several is picked with the keyboard', async ({ page }) => {
	await open(page);
	const options = page.getByTestId('radio-try').getByRole('radio');
	await options.first().focus();
	await page.keyboard.press('ArrowDown');
	await expect(options.nth(1)).toBeChecked();
});

test('the dot screens of all states are as wide as their neighbours', async ({ page }) => {
	await open(page);
	const widths = await page.getByTestId('block-dot-display').locator('[data-slot="dot-display"]').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));
	expect(new Set(widths).size).toBe(1);
});

test.describe('touch', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	test('a tap leaves no hover behind and the page fits the phone', async ({ page }) => {
		await open(page);
		await page.getByTestId('key-normal').tap();
		await expect.poll(() => shift(page, 'key-normal')).toBe(0);
		// A finger needs 44 px.
		const segment = page.getByTestId('block-segmented').getByRole('button').first();
		expect((await segment.boundingBox())!.height).toBeGreaterThanOrEqual(44);
		expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
	});
});

for (const mode of ['light', 'cream', 'dark'] as const) {
	for (const [device, width, height] of [['desktop', 1280, 800], ['phone', 390, 844]] as const) {
		test(`looks as approved (${mode}, ${device})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' });
			// cream is an account choice, not a system setting: the cached value the pre-paint script reads
			if (mode === 'cream') await page.addInitScript(() => localStorage.setItem('todo.theme', 'cream'));
			await page.setViewportSize({ width, height });
			await open(page);
			const canvas = page.getByTestId('display-normal').locator('canvas');
			await expect(canvas).toHaveAttribute('data-moving', 'false', { timeout: 10_000 });
			// The committed pictures predate the card pile (card 8D7100AF) and the resize handle (card 857461E8): both are left out
			// here and seen in decision-stack.spec.ts and sidebar-width.spec.ts.
			await page.addStyleTag({ content: '[data-testid="block-swipe-deck"], [data-testid="block-resize-handle"] { display: none !important; }' });
			if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/catalog-${device}-${mode}.png`, fullPage: true });
			await expect(page).toHaveScreenshot(`catalog-${device}-${mode}.png`, { fullPage: true, maxDiffPixelRatio: 0.02 });
		});
	}
}

// Filter bars set both side by side, and on a phone every extra pixel pushes the result below the bottom navigation.
test('a text field is as tall as a choice field', async ({ page }) => {
	await open(page);
	const height = (slot: string) => page.locator(`[data-testid="block-${slot}"] [data-slot="${slot}"]`).first().evaluate((el) => el.getBoundingClientRect().height);
	expect(await height('input')).toBe(await height('select'));
});
test('with reduced motion a loading switch and loading ticks still look loading', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page);
	await expect(page.getByTestId('block-segmented').locator('[aria-busy="true"] .busy-dot')).toHaveCount(3);
	const ticks = page.getByTestId('block-ticks');
	const height = (bar: string) => ticks.locator(bar).first().locator('i').last().evaluate((el) => el.getBoundingClientRect().height);
	expect(await height('[role="progressbar"][aria-busy="true"]')).toBeLessThan(await height('[role="progressbar"]:not([aria-busy])'));
});

// The action slider of the Deploy comparison (card 767067B2): signs on three fixed places, described for eyes, keyboard and reader.
test('the sign slider describes each sign on hover, keyboard focus and to the screen reader', async ({ page }) => {
	await open(page);
	const group = page.getByRole('group', { name: 'Aktion für styles.css' });
	await expect(group.getByRole('button')).toHaveCount(3);
	await expect(group.getByRole('button', { name: 'Vom Server holen (Pull Request)' })).toBeVisible();
	await expect(group.getByRole('button', { name: 'Konflikt: bitte wählen' })).toHaveAttribute('aria-pressed', 'true');
	const overwrite = group.getByRole('button', { name: 'Server überschreiben' });
	const tip = () => overwrite.evaluate((el) => getComputedStyle(el, '::before').content);
	expect(await tip()).toBe('none');
	await overwrite.hover();
	expect(await tip()).toBe('"Server überschreiben"');
	await page.mouse.move(0, 0);
	await group.getByRole('button', { name: 'Konflikt: bitte wählen' }).focus();
	await page.keyboard.press('Tab');
	await expect(overwrite).toBeFocused();
	expect(await tip()).toBe('"Server überschreiben"');
	await page.keyboard.press('Enter');
	await expect(overwrite).toHaveAttribute('aria-pressed', 'true');
});

test('a sign is coloured only while chosen or hovered, and a missing action is a dot', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	await open(page);
	const colour = (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).color);
	const grey = await colour('sign-new-skip');
	expect(await colour('sign-new-upload')).toBe('rgb(23, 131, 74)');
	expect(await colour('sign-changed-fetch')).toBe('rgb(168, 111, 0)');
	expect(await colour('sign-conflict-skip')).toBe('rgb(217, 79, 0)');
	expect(await colour('sign-server-delete')).toBe(grey);
	await page.getByTestId('sign-server-delete').hover();
	expect(await colour('sign-server-delete')).toBe('rgb(176, 18, 38)');
	await page.getByTestId('sign-server-fetch').click();
	expect(await colour('sign-server-fetch')).toBe('rgb(23, 131, 74)');
	const fresh = page.getByRole('group', { name: 'Aktion für kontakt.html' });
	await expect(fresh.getByRole('button')).toHaveCount(2);
	await expect(fresh.locator('[data-slot="segmented-absent"]')).toHaveCount(1);
});

test('a stacked switch goes back side by side when its labels fit again', async ({ page }) => {
	await page.goto('/catalog');
	const range = page.getByRole('group', { name: 'Zeitraum' }).first();
	await expect(range).not.toHaveAttribute('data-stacked');
	await page.setViewportSize({ width: 390, height: 800 });
	await page.addStyleTag({ content: 'html { font-size: 200% }' });
	await expect(range).toHaveAttribute('data-stacked', 'true');
	await page.addStyleTag({ content: 'html { font-size: 100% !important }' });
	await expect(range).not.toHaveAttribute('data-stacked');
});
