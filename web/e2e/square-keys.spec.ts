import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { chooseMode, openDisplay } from './support/project';
import { waitForStableVisuals } from './support/visuals';

// Needs a fresh backend database. Card BAF8C338: the review filters, the pipeline project filters, the jam key and the
// shared select are square-cornered like the other keys. E2E_PICTURES=<dir> also writes pictures of the two pages.
const SHOTS = process.env.E2E_PICTURES && `${process.env.E2E_PICTURES}/square-keys`;
const json = { headers: { 'Content-Type': 'application/json' } };

/** The radius of the largest key (0.75rem). Anything rounder is a pill at these heights. */
async function expectSquare(keys: Locator) {
	await expect(keys.first()).toBeVisible();
	const radii = await keys.evaluateAll((elements) => elements.map((element) => parseFloat(getComputedStyle(element).borderTopLeftRadius)));
	for (const radius of radii) expect(radius).toBeLessThanOrEqual(12);
}

async function pictures(page: Page, name: string, open: () => Promise<void>) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		for (const [device, width, height] of [['desktop', 1280, 860], ['phone', 390, 844]] as const) {
			await page.setViewportSize({ width, height });
			await open();
			await waitForStableVisuals(page);
			await page.screenshot({ path: `${SHOTS}/${name}-${device}-${scheme}.png` });
		}
	}
	await page.emulateMedia({ colorScheme: 'light' });
	await page.setViewportSize({ width: 1280, height: 900 });
}

test('review filters, pipeline filters, jam key and select have square corners', async ({ browser }) => {
	const page = await signedInPage(browser, 'Lino');
	const post = async <T>(path: string, data: unknown): Promise<T> => {
		const reply = await page.request.post(path, { ...json, data });
		expect(reply.ok(), `${path}: ${await reply.text()}`).toBe(true);
		return (await reply.json()) as T;
	};
	await page.setViewportSize({ width: 1280, height: 900 });
	const project = await post<{ id: string }>('/v1/projects', { name: 'Todolino' });
	for (const [title, summary] of [
		['Suche: Tippfehler verzeihen', 'Die Suche findet jetzt auch Wörter mit Tippfehlern.'],
		['Kalender: Wochenansicht', 'Die Woche zeigt alle Termine nebeneinander.'],
		['Sturmwarnung als Mitteilung', 'Bei Sturm kommt eine Mitteilung aufs Handy.']
	]) {
		const task = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title });
		await post(`/v1/tasks/${task.id}/review`, { summary, agentName: 'Claude Code' });
	}
	const seats = await page.request.put('/v1/seats', { ...json, data: {
		header: { ampel: 'gruen', freeForBrain: 0 },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', project: 'thermoctl', card: 'Heizkurve glätten', verdict: { kind: 'working' }, activity: 'Schreibt Tests für die Kurve.' },
			{ id: 'claude-2', kind: 'claude', state: 'running', project: 'Todolino', card: 'Suche: Tippfehler verzeihen', verdict: { kind: 'working' }, activity: 'Prüft die Suche am Handy.' },
			{ id: 'claude-3', kind: 'claude', state: 'running', project: 'Wetter', card: 'Sturmwarnung als Mitteilung', verdict: { kind: 'stuck' }, activity: 'Wartet auf die Freigabe für einen neuen Text.' }
		],
		queue: [{ id: 'ready-web', type: 'folge', project: 'Todolino', card: 'Kalender: Wochenansicht' }],
		orders: []
	} });
	expect(seats.ok(), await seats.text()).toBe(true);

	await page.goto(`/project/${project.id}`);
	await chooseMode(page, 'management');
	const reviews = async () => {
		await page.goto(`/project/${project.id}/overview`);
		await page.getByTestId('cc-section-reviews').click();
		await expect(page.getByTestId('review-row').first()).toBeVisible();
	};
	await reviews();
	await expectSquare(page.locator('[data-testid^="review-filter-"]'));
	// The chosen filter is told apart by its fill, not only by aria-pressed.
	const fill = (id: string) => page.getByTestId(id).evaluate((key) => getComputedStyle(key).backgroundImage);
	expect(await fill('review-filter-all')).not.toBe(await fill('review-filter-brain'));
	await pictures(page, 'reviews', reviews);

	const pipeline = async () => {
		await page.goto('/machines');
		await expect(page.getByTestId('machine-job')).toHaveCount(4);
	};
	await pipeline();
	await expectSquare(page.locator('[data-testid^="pipeline-stage-"] button'));
	await page.setViewportSize({ width: 390, height: 844 });
	await expectSquare(page.locator('[data-testid^="pipeline-stage-"] button'));
	await page.setViewportSize({ width: 1280, height: 900 });
	await pictures(page, 'pipeline', pipeline);

	await page.goto(`/project/${project.id}`);
	await openDisplay(page);
	await expectSquare(page.locator('select[data-slot="select"]'));
	await page.context().close();
});
