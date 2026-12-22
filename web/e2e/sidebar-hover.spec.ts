import type { Locator } from '@playwright/test';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 2BBC71DF: hovering a row must be visible against what lies under it (sidebar, bell, project list), light and dark.
// Needs a fresh backend database. SHOTS=<dir> also writes one picture per mode with a hovered sidebar row.
test.describe.configure({ mode: 'serial', timeout: 120_000 });
let page: Page;
const json = { headers: { 'Content-Type': 'application/json' } };
/* The smallest luminance step a person still sees as "this row is marked". */
const VISIBLE = 1.08;

test.beforeAll(async ({ browser }) => {
	// Registration needs more than the hook's default 30 s on a busy machine.
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Mara Sommer');
	for (const name of ['Hofladen-Webshop', 'Gartenplanung', 'Vereinsfest']) {
		const response = await page.request.post('/v1/projects', { ...json, data: { name } });
		expect(response.ok(), `project ${name} ${response.status()}`).toBe(true);
	}
	await page.setViewportSize({ width: 1280, height: 800 });
});
test.afterAll(async () => {
	await page?.context().close();
});

/** Contrast between the element's own background and the first opaque background below it, 1 = no difference. */
async function standsOut(target: Locator): Promise<number> {
	return target.evaluate((el) => {
		const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
		const paint = (color: string) => {
			ctx.clearRect(0, 0, 1, 1);
			ctx.fillStyle = color;
			ctx.fillRect(0, 0, 1, 1);
			return [...ctx.getImageData(0, 0, 1, 1).data];
		};
		let under: Element | null = el.parentElement;
		while (under && paint(getComputedStyle(under).backgroundColor)[3] === 0) under = under.parentElement;
		const base = getComputedStyle(under ?? document.body).backgroundColor;
		const luminance = (colors: string[]) => {
			ctx.clearRect(0, 0, 1, 1);
			for (const color of colors) {
				ctx.fillStyle = color;
				ctx.fillRect(0, 0, 1, 1);
			}
			const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => {
				const c = v / 255;
				return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const below = luminance([base]);
		const hovered = luminance([base, getComputedStyle(el).backgroundColor]);
		return (Math.max(below, hovered) + 0.05) / (Math.min(below, hovered) + 0.05);
	});
}

async function hovered(target: Locator, what: string) {
	await expect(target, what).toBeVisible();
	await target.hover();
	// The background fades in (transition-colors).
	await expect.poll(() => standsOut(target), { message: `${what} stands out on hover`, timeout: 3000 }).toBeGreaterThanOrEqual(VISIBLE);
}

for (const mode of ['light', 'dark'] as const) {
	test(`hover is visible in sidebar, bell and project list (${mode})`, async () => {
		await page.emulateMedia({ colorScheme: mode });
		await page.goto('/projects');
		const nav = page.locator('#main-nav');
		const row = nav.getByTestId('project-item').filter({ hasText: 'Gartenplanung' }).locator(':scope > div');
		await expect(row).toBeVisible();
		await hovered(nav.getByTestId('area-tasks'), 'area row');
		await hovered(row, 'project row in the sidebar');
		await hovered(nav.getByTestId('notifications'), 'bell');
		await hovered(nav.getByTestId('account-menu'), 'account row');
		// The list on the "Projekte" page ("Zuletzt") after a project was opened once.
		await row.getByTestId('project-name').click();
		await expect(page).toHaveURL(/\/project\//);
		await nav.getByTestId('area-projects').click();
		await hovered(page.getByTestId('projects-recent').getByRole('button', { name: 'Gartenplanung' }), 'project list row');
		if (process.env.SHOTS) {
			await row.hover();
			await page.waitForTimeout(300);
			await page.screenshot({ path: `${process.env.SHOTS}/hover-sidebar-${mode}.png` });
		}
	});
}
