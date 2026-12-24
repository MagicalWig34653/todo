import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// H21: the control that completes a task must be hittable on 28 x 28 px on phone and tablet, not only on the drawn mark.
test.describe.configure({ mode: 'serial', timeout: 180_000 });
let page: Page;
let projectPath = '';
const json = { headers: { 'Content-Type': 'application/json' } };

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Mara Sommer');
	const post = async (url: string, data: object) => {
		const response = await page.request.post(url, { ...json, data });
		expect(response.ok(), `${url} ${response.status()}`).toBe(true);
		return response.json();
	};
	const project = await post('/v1/projects', { name: 'Hofladen-Webshop' });
	projectPath = `/project/${project.id}`;
	await post('/v1/tasks', { projectID: project.id, title: 'Versandregeln festlegen' });
	await post('/v1/tasks', { projectID: project.id, title: 'Bezahlseite gestalten' });
	await post('/v1/tasks', { title: 'Obstkisten bestellen' });
});
test.afterAll(async () => {
	await page?.context().close();
});

/** A picture for the owner; CI keeps E2E_PICTURES as an artifact. */
async function shot(name: string) {
	const directory = process.env.SHOTS ?? process.env.E2E_PICTURES;
	if (directory) await page.screenshot({ path: `${directory}/${name}.png` });
}

/** Every visible completion control, probed 13.5 px left, right, above and below its centre (a 28 px target). */
async function missedSides() {
	const controls = page.getByRole('checkbox', { name: 'Als erledigt markieren' }).filter({ visible: true });
	await expect(controls.first()).toBeVisible({ timeout: 30_000 });
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
	const missed: string[] = [];
	for (const control of await controls.all()) {
		await control.scrollIntoViewIfNeeded();
		missed.push(
			...(await control.evaluate((element) => {
				element.scrollIntoView({ block: 'center' });
				const box = element.getBoundingClientRect();
				const sides = { left: [-13.5, 0], right: [13.5, 0], top: [0, -13.5], bottom: [0, 13.5] };
				return Object.entries(sides)
					.filter(([, [dx, dy]]) => {
						const hit = document.elementFromPoint(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
						return !(hit && (element.contains(hit) || hit.closest('label')?.contains(element)));
					})
					.map(([side]) => side);
			}))
		);
	}
	return missed;
}

for (const [width, height] of [[390, 844], [820, 1180]]) {
	test(`completion controls in lists are 28 px targets (${width} px)`, async () => {
		await page.setViewportSize({ width, height });
		await page.goto('/tasks/inbox');
		await expect(page.getByText('Obstkisten bestellen')).toBeVisible({ timeout: 30_000 });
		await shot(`inbox-${width}`);
		expect(await missedSides(), 'inbox').toEqual([]);
		await page.goto(projectPath);
		await page.getByTestId('view-switch').getByRole('button', { name: 'Liste', exact: true }).click();
		await expect(page.getByTestId('task-title').first()).toBeVisible();
		await shot(`project-list-${width}`);
		expect(await missedSides(), 'project list').toEqual([]);
		await page.emulateMedia({ colorScheme: 'dark' });
		await shot(`project-list-${width}-dark`);
		await page.emulateMedia({ colorScheme: 'light' });
	});
}

// WCAG 1.4.4: the user's own font size (150 %) must not push the page sideways or let the talk key cover the dock's text.
test('appearance fits 390 px with a 150 % font', async () => {
	const session = await page.context().newCDPSession(page);
	await session.send('Page.enable');
	await session.send('Page.setFontSizes', { fontSizes: { standard: 24, fixed: 20 } });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/settings/appearance');
	await expect(page.getByTestId('view-heading')).toBeVisible({ timeout: 30_000 });
	expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(24);
	await shot('appearance-large');
	// Name what sticks out, so a failure says where to look.
	expect(
		await page.evaluate(() => {
			const width = document.documentElement.clientWidth;
			if (document.documentElement.scrollWidth <= width) return [];
			return [...document.querySelectorAll('body *')]
				.filter((element) => element.getBoundingClientRect().right > width + 0.5)
				.map((element) => `${element.tagName} ${element.className} ${Math.round(element.getBoundingClientRect().right)}`);
		})
	).toEqual([]);
	const strip = await page.getByTestId('phone-dock-day').boundingBox();
	const talk = await page.getByTestId('phone-entry').boundingBox();
	const figure = await page.getByTestId('day-meter').locator('span.text-foreground').boundingBox();
	expect(figure!.x + figure!.width).toBeLessThanOrEqual(talk!.x);
	expect(figure!.y).toBeGreaterThanOrEqual(strip!.y);
	await session.send('Page.setFontSizes', { fontSizes: { standard: 16, fixed: 13 } });
});
