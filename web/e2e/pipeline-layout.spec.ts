import { expect, test } from './support/systemprotokolle';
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
	await expect(pipeline.getByTestId('pipeline-count-working')).toContainText('In Arbeit · 2');
	await expect(pipeline.getByTestId('pipeline-count-working')).toContainText('Test · 1');
	await expect(pipeline.getByTestId('pipeline-count-mine')).toContainText('Wartet · 1');
	for (const width of [1280, 1600]) {
		await page.setViewportSize({ width, height: 900 });
		await page.evaluate(() => document.fonts.ready);
		const spacing = await pipeline.evaluate((root) => {
			const find = (selector: string) => root.querySelector(selector)!;
			const styles = (selector: string) => getComputedStyle(find(selector));
			const box = (selector: string) => find(selector).getBoundingClientRect();
			const frame = getComputedStyle(root.closest('main')!);
			const search = root.querySelector<HTMLInputElement>('#pipeline-search')!;
			const searchStyle = getComputedStyle(search);
			const measure = document.createElement('canvas').getContext('2d')!;
			measure.font = `${searchStyle.fontWeight} ${searchStyle.fontSize} ${searchStyle.fontFamily}`;
			const searchTextWidth = search.clientWidth - parseFloat(searchStyle.paddingLeft) - parseFloat(searchStyle.paddingRight);
			return {
				searchWidth: search.getBoundingClientRect().width,
				searchTextWidth,
				searchLabelWidth: measure.measureText(search.placeholder).width,
				framePadding: [frame.paddingTop, frame.paddingLeft, frame.paddingRight],
				summaryGap: styles('.pipeline-summary').columnGap,
				summaryPadding: styles('.pipeline-summary > li').padding,
				summaryTop: Math.round(box('.pipeline-summary').top - box('.pipeline-head').bottom),
				layoutTop: Math.round(box('.pipeline-layout').top - box('.pipeline-summary').bottom),
				overviewGap: styles('.pipeline-layout').columnGap,
				overviewPadding: styles('.pipeline-aside').paddingTop,
				stationGap: styles('.pipeline-track').columnGap,
				stationPadding: styles('.track-test .stage-head').padding,
				seatGap: styles('.work-list').rowGap,
				seatPadding: styles('.work-item').padding,
				seatMinHeight: styles('.work-item').minHeight,
				queueGap: styles('.station-preview').rowGap,
				laterGap: styles('.track-later').rowGap,
				overviewBelow: box('.pipeline-aside').top > box('.pipeline-track').bottom,
				overviewAligned: Math.abs(box('.pipeline-aside').top - box('.pipeline-key').top) < 1,
				diagramTop: Math.round(box('.pipeline-track').top - box('.pipeline-key').top),
				actionsAtRight: Math.round(box('.pipeline-places').left - box('.pipeline-actions').right),
				ordersBelow: box('.orders-panel').top >= box('.pipeline-track').bottom,
				workHeadingPlain: styles('.station-work > .stage-head').backgroundColor === 'rgba(0, 0, 0, 0)',
				laterStartsAtTop: Math.abs(box('.track-later').top - box('.pipeline-track').top - 6) < 1,
				overviewContentFits: [...root.querySelectorAll('.pipeline-aside .pipeline-list')].every((list) =>
					list.getBoundingClientRect().right <= box('.pipeline-aside').right - 14
				)
			};
		});
		const { searchWidth, searchTextWidth, searchLabelWidth, ...layout } = spacing;
		expect.soft(searchTextWidth, `${width} px: search width ${searchWidth}px`).toBeGreaterThanOrEqual(searchLabelWidth);
		expect.soft(layout, `${width} px: desktop spacing follows the prototype`).toEqual({
			framePadding: ['16px', '20px', '20px'], summaryGap: '10px', summaryPadding: '9px 12px',
			summaryTop: 12, layoutTop: 14, overviewGap: '20px', overviewPadding: '14px', stationGap: '26px',
			stationPadding: '9px 11px', seatGap: '9px', seatPadding: '6px 10px', seatMinHeight: '58px',
			queueGap: '6px', laterGap: '30px', overviewBelow: width === 1280, overviewAligned: width === 1600,
			diagramTop: 34, actionsAtRight: 14, ordersBelow: true, workHeadingPlain: true, laterStartsAtTop: true,
			overviewContentFits: true
		});
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
	}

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
