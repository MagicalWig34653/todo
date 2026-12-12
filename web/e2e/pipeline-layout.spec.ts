import { expect, test } from '@playwright/test';
import { signedInPage } from './support/session';

test.use({ serviceWorkers: 'block' });

test('the pipeline follows the desktop and phone layouts of the approved diagram', async ({ browser }) => {
	const page = await signedInPage(browser, 'Lino');
	const reply = await page.request.put('/v1/seats', { data: {
		header: { ampel: 'gruen', freeForBrain: 0 },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', project: 'thermoctl', card: 'Heizkurve glätten', verdict: { kind: 'working' }, activity: 'Schreibt Tests für die Kurve.' },
			{ id: 'claude-2', kind: 'claude', state: 'running', project: 'Todolino', card: 'Suche: Tippfehler verzeihen', verdict: { kind: 'working' }, activity: 'Prüft die Suche am Handy.' },
			{ id: 'claude-3', kind: 'claude', state: 'running', project: 'Wetter', card: 'Sturmwarnung als Mitteilung', verdict: { kind: 'stuck' }, activity: 'Wartet auf die Freigabe für einen neuen Text.' }
		],
		queue: [
			{ id: 'ready-web', type: 'folge', project: 'Todolino', card: 'Kalender: Wochenansicht' },
			{ id: 'wait-spot', type: 'wartet', project: 'Wetter', card: 'Standort automatisch erkennen' },
			{ id: 'test-map', type: 'rechenlauf', project: 'Wetter', card: 'Regenradar-Kachel' },
			{ id: 'review-search', type: 'pruefung', project: 'Todolino', card: 'Suche: Filter merken' }
		],
		orders: [{ id: 'order-1', text: 'Den Wochenrückblick vorbereiten', status: 'open' }]
	} });
	expect(reply.ok(), await reply.text()).toBe(true);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/pipeline');
	const pipeline = page.getByTestId('pipeline-view');
	const cards = pipeline.getByTestId('pipeline-work-item');
	const ready = pipeline.getByTestId('pipeline-stage-ready');
	const work = pipeline.getByRole('button', { name: 'In Arbeit', exact: true });
	const waiting = pipeline.getByRole('button', { name: 'Wartet', exact: true });
	const orders = pipeline.getByTestId('pipeline-order');
	await expect(cards).toHaveCount(3);
	const desktop = await cards.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().x));
	expect(new Set(desktop).size).toBe(1);

	for (const width of [390, 320]) {
		await page.setViewportSize({ width, height: 844 });
		const places = await cards.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
		expect(new Set(places.map((place) => place.y)).size, `${width} px: three occupied places sit on one row`).toBe(1);
		expect(places[0].x).toBeLessThan(places[1].x);
		expect(places[1].x).toBeLessThan(places[2].x);
		expect(places[2].right).toBeLessThanOrEqual(width);
		const diagram = pipeline.getByTestId('pipeline-wires');
		await expect(diagram.locator('[data-from="ready"][data-to^="work:"]')).toHaveCount(3);
		await expect(diagram.locator('[data-from^="work:"][data-to="test"]')).toHaveCount(3);
		expect((await waiting.boundingBox())!.x).toBeGreaterThan((await work.boundingBox())!.x);
		expect((await orders.boundingBox())!.y).toBeLessThan((await ready.boundingBox())!.y);
		await expect(pipeline.getByText('Hängt an', { exact: true })).toBeVisible();
		await expect(pipeline.getByRole('heading', { name: 'Übersicht', exact: true })).toBeVisible();
		await expect(pipeline.getByRole('button', { name: 'Wartet auf mich', exact: true })).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
	}
	await page.context().close();
});
