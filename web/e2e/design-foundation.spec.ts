import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// The shared design (docs/GESTALTUNG.md) reaches every area: fonts, surfaces and the dot meter, light and dark,
// desktop and phone. Needs a fresh backend database. SHOTS=<dir> also writes one picture per area, mode and width.
test.describe.configure({ mode: 'serial', timeout: 180_000 });
let page: Page;
let projectPath = '';
let taskID = '';
const json = { headers: { 'Content-Type': 'application/json' } };
/** The table around the page on wide screens, the page's own ground on the phone (tokens --canvas and --device-bottom). */
const GROUND = { light: { wide: 'rgb(207, 209, 213)', phone: 'rgb(228, 229, 232)' }, dark: { wide: 'rgb(7, 7, 8)', phone: 'rgb(24, 25, 28)' } };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Mara Sommer');
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const project = await post('/v1/projects', { name: 'Hofladen-Webshop' });
	projectPath = `/project/${project.id}`;
	const task = await post('/v1/tasks', { projectID: project.id, title: 'Bezahlseite gestalten' });
	taskID = task.id;
	await post('/v1/tasks', { projectID: project.id, title: 'Versandregeln festlegen' });
	await post('/v1/tasks', { projectID: project.id, title: 'Produktfotos für das Herbstsortiment' });
	await post(`/v1/tasks/${task.id}/progress-notes`, { note: 'Formular steht, Zahlungsarten fehlen noch', percent: 60 });
	await post(`/v1/tasks/${task.id}/questions`, { prompt: 'Soll Vorkasse angeboten werden?', options: ['Ja', 'Nein'] });
});
test.afterAll(async () => {
	await page?.context().close();
});

for (const mode of ['light', 'dark'] as const) {
	for (const [width, height] of [[1280, 800], [390, 844]]) {
		test(`every area shows the shared design (${mode}, ${width} px)`, async () => {
			await page.emulateMedia({ colorScheme: mode });
			await page.setViewportSize({ width, height });
			// Per area: address and something that only shows once its data is there.
			const areas: [string, string, () => Locator][] = [
				['for-you', '/for-you', () => page.getByTestId('decision-card')],
				['tasks', '/tasks/inbox', () => page.getByText('Bezahlseite gestalten')],
				['board', projectPath, () => page.getByText('Versandregeln festlegen')],
				['card', `/for-you?card=task:${taskID}`, () => page.getByTestId('card-dialog').getByTestId('card-title')],
				['settings', '/settings/appearance', () => page.getByTestId('view-heading')],
				['machines', '/machines', () => page.getByRole('heading', { name: /Läuft gerade/ })]
			];
			for (const [name, url, ready] of areas) {
				await page.goto(url);
				await expect(ready().first(), name).toBeVisible({ timeout: 30_000 });
				// No `networkidle`: the live long poll keeps a request open for good.
				await expect(page.locator('.skeleton-wait')).toHaveCount(0);
				const look = await page.evaluate(async () => {
					await document.fonts.ready;
					return {
						font: getComputedStyle(document.body).fontFamily,
						loaded: [...document.fonts].some((f) => f.family.replaceAll('"', '') === 'Geist Variable' && f.status === 'loaded'),
						background: getComputedStyle(innerWidth < 768 ? document.documentElement : document.body).backgroundColor,
						overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
					};
				});
				expect(look.font, name).toContain('Geist Variable');
				expect(look.loaded, name).toBe(true);
				expect(look.background, name).toBe(GROUND[mode][width < 768 ? 'phone' : 'wide']);
				expect(look.overflow, name).toBeLessThanOrEqual(0);
				if (name === 'card') {
					// On phones the side fields sit behind "Mehr Angaben"; bring the meter into the picture.
					const more = page.getByTestId('side-more');
					if (await more.isVisible()) await more.click();
					const meter = page.getByTestId('card-dialog').locator('[data-slot="ticks"]').first();
					await expect(meter).toBeVisible();
					await meter.scrollIntoViewIfNeeded();
				}
				// Pictures only after the view has faded in (endless animations have no end to wait for).
				await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
				if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}-${mode}.png` });
			}
		});
	}
}

test('the appearance setting offers grey, cream, dark and automatic, and the choice stays', async () => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/settings/appearance');
	const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
	const choice = page.getByTestId('appearance').getByRole('group', { name: 'Farbschema' });
	await expect(choice.getByRole('button')).toHaveText(['Automatisch', 'Hellgrau', 'Creme', 'Dunkel']);
	expect(await background()).toBe(GROUND.light.wide);
	await page.getByTestId('mode-cream').click();
	await expect.poll(background).toBe('rgb(214, 214, 210)');
	await expect(page.getByTestId('appearance-sync')).toHaveAttribute('data-state', 'saved');
	await page.reload();
	await expect(page.getByTestId('mode-cream')).toHaveAttribute('aria-pressed', 'true');
	expect(await background()).toBe('rgb(214, 214, 210)');
	await page.getByTestId('mode-light').click();
	await expect.poll(background).toBe(GROUND.light.wide);
	// No choice is cut off, also on the narrowest phone.
	for (const width of [320, 390, 820, 1280]) {
		await page.setViewportSize({ width, height: 844 });
		const cut = await choice.getByRole('button').evaluateAll((all) => all.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent?.trim()));
		expect(cut, `${width} px`).toEqual([]);
	}
});
