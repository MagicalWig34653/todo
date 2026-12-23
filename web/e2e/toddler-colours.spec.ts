import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Toddler colours (Lino 23.12.2026): sRGB everywhere, stronger Display P3 values on wide gamut screens; a picked accent
// stays. Needs a fresh backend database: scripts/web-check.sh toddler-colours. SHOTS=<dir> also writes pictures.
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let doneTask = '';

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'colour gamut emulation needs Chromium');
	page = await signedInPage(browser, 'Mara Sommer');
	await page.setViewportSize({ width: 1440, height: 900 });
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const project = await post('/v1/projects', { name: 'Hofladen-Webshop' });
	const add = async (title: string) => (await post('/v1/tasks', { projectID: project.id, title })).id as string;
	const late = await add('Produktfotos für das Herbstsortiment');
	const running = await add('Bezahlseite gestalten');
	doneTask = await add('Versandregeln festlegen');
	await add('Newsletter-Anmeldung prüfen');
	const day = new Date(Date.now() - 3 * 86_400_000).toISOString();
	expect((await page.request.put(`/v1/planning/tasks/${late}`, { ...json, data: { priority: 0, reminders: [], plannedAt: null, dueAt: day } })).ok()).toBe(true);
	for (const [id, status] of [[running, 'in_progress'], [doneTask, 'done']]) expect((await page.request.patch(`/v1/tasks/${id}`, { ...json, data: { version: 1, status } })).ok()).toBe(true);
});
test.afterAll(async () => {
	await page?.context().close();
});

const card = () => page.getByTestId('card-dialog');
const overview = async () => {
	await page.goto('/');
	await expect(page.getByTestId('dash-summary')).toContainText('überfällig');
	await expect(page.getByTestId('widget-loading')).toHaveCount(0);
};
const openDoneCard = async () => {
	await page.goto(`/?card=task:${doneTask}`);
	await expect(card().getByTestId('card-done')).toHaveAttribute('aria-checked', 'true');
};
const gamut = async (value: 'srgb' | 'p3', scheme: 'light' | 'dark') => {
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'color-gamut', value }, { name: 'prefers-color-scheme', value: scheme }] });
};

test('pictures of the overview and a finished card', async () => {
	const dir = process.env.SHOTS;
	test.skip(!dir, 'SHOTS not set');
	for (const scheme of ['light', 'dark'] as const) {
		for (const [name, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			await gamut('srgb', scheme);
			await overview();
			await page.evaluate(() => document.fonts.ready);
			await page.screenshot({ path: `${dir}/overview-${name}-${scheme}.png`, animations: 'disabled' });
			await openDoneCard();
			await page.screenshot({ path: `${dir}/card-${name}-${scheme}.png`, animations: 'disabled' });
		}
	}
});

const EXPECTED = {
	srgb: {
		light: { accent: 'rgb(255, 106, 26)', talk: ['rgb(255, 145, 82)', 'rgb(242, 84, 8)'], done: 'rgb(23, 131, 74)', late: 'rgb(140, 15, 32)' },
		dark: { accent: 'rgb(255, 106, 26)', talk: ['rgb(255, 145, 82)', 'rgb(242, 84, 8)'], done: 'rgb(51, 176, 108)', late: 'rgb(255, 122, 128)' }
	},
	p3: {
		light: { accent: 'color(display-p3 0.979 0.401 0.006)', talk: ['color(display-p3 1 0.549 0.251)', 'color(display-p3 0.917 0.326 0.005)'], done: 'color(display-p3 0.195 0.516 0.29)', late: 'rgb(140, 15, 32)' },
		dark: { accent: 'color(display-p3 0.979 0.401 0.006)', talk: ['color(display-p3 1 0.549 0.251)', 'color(display-p3 0.917 0.326 0.005)'], done: 'color(display-p3 0.303 0.693 0.423)', late: 'rgb(255, 122, 128)' }
	}
} as const;

for (const screen of ['srgb', 'p3'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`accent, talk key and status colours (${screen}, ${scheme})`, async () => {
			const expected = EXPECTED[screen][scheme];
			await page.setViewportSize({ width: 1440, height: 900 });
			await gamut(screen, scheme);
			await overview();
			await expect(page.locator('html')).toHaveClass(scheme === 'dark' ? /dark/ : /^(?!.*dark)/);
			// Progress is black or white (orange belongs to the talk key), so the accent is read from the token itself.
			const accent = await page.evaluate(() => {
				const probe = document.body.appendChild(document.createElement('i'));
				probe.style.backgroundColor = 'var(--ui-accent)';
				const colour = getComputedStyle(probe).backgroundColor;
				probe.remove();
				return colour;
			});
			expect(accent).toBe(expected.accent);
			await expect(page.getByTestId('widget-projects').locator('.bg-tick-on').first()).toHaveCSS('background-color', scheme === 'dark' ? 'rgb(236, 236, 234)' : 'rgb(35, 35, 37)');
			const talk = await page.locator('.talk-cap:visible').first().evaluate((el) => getComputedStyle(el).backgroundImage);
			for (const colour of expected.talk) expect(talk).toContain(colour);
			await expect(page.getByTestId('dash-summary').locator('.text-destructive')).toHaveCSS('color', expected.late);
			await openDoneCard();
			await expect(card().getByTestId('card-done')).toHaveCSS('background-color', expected.done);
		});
	}
}

test('a picked accent stays as it is on a wide gamut screen', async () => {
	await gamut('p3', 'light');
	await page.goto('/settings/appearance');
	await expect(page.getByTestId('accent-orange')).toHaveCSS('background-color', 'color(display-p3 0.979 0.401 0.006)');
	await page.getByTestId('accent-teal').click();
	const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--ui-accent'));
	expect(await accent()).toBe('#0d9488');
	await page.getByTestId('accent-orange').click();
	expect(await accent()).toBe('var(--accent-default)');
});
