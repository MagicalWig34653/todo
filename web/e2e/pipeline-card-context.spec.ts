import { expect, test } from './support/systemprotokolle';
import { signedInPage } from './support/session';

test.use({ serviceWorkers: 'block' });

test('the pipeline uses recorded criteria, the assigned review and its waiting time', async ({ browser }) => {
	const page = await signedInPage(browser, 'Lino');
	async function post<T>(path: string, data: object): Promise<T> {
		const result = await page.request.post(path, { data });
		expect(result.ok(), await result.text()).toBe(true);
		return result.json();
	}
	const account = await (await page.request.get('/v1/me')).json();
	const project = await post<{ id: string }>('/v1/projects', { name: 'Wetter' });
	const working = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title: 'Regenradar für die Startseite' });
	const reviewing = await post<{ id: string }>('/v1/tasks', { projectID: project.id, title: 'Warntext für den Sturm ansehen' });
	const progressPath = `/v1/tasks/${working.id}/acceptance-criteria`;
	for (const [index, text] of ['Legende', 'Farben', 'Kontrast', 'Handy', 'Desktop'].entries()) {
		const criterion = await post<{ id: string; version: number }>(progressPath, { text });
		if (index < 2) {
			const update = await page.request.patch(`${progressPath}/${criterion.id}`, { data: { version: criterion.version, completed: true } });
			expect(update.ok(), await update.text()).toBe(true);
		}
	}
	await post(`/v1/tasks/${reviewing.id}/review`, { summary: 'Warntext ist bereit.', assigneeID: account.id });
	const since = new Date(Date.now() - 13 * 60_000).toISOString();
	const report = await page.request.put('/v1/seats', { data: {
		header: { ampel: 'gruen', freeForBrain: 0 },
		seats: [{ id: 'claude-1', kind: 'claude', state: 'running', project: 'Wetter', taskID: working.id, card: 'Regenradar für die Startseite', verdict: { kind: 'working', since }, activity: 'Prüft die Darstellung am Handy.' }],
		queue: [{ id: 'proof-review', type: 'pruefung', project: 'Wetter', taskID: reviewing.id, card: 'Warntext für den Sturm ansehen', since }]
	} });
	expect(report.ok(), await report.text()).toBe(true);
	await page.goto('/machines');
	const pipeline = page.getByTestId('machines-view');
	const criteria = pipeline.getByRole('progressbar', { name: 'Erledigte Kriterien' });
	await expect(criteria).toHaveAttribute('aria-valuenow', '2');
	await expect(criteria).toHaveAttribute('aria-valuemax', '5');
	await expect(pipeline.getByTestId('pipeline-stage-review')).toContainText('Wartet auf dich');
	const ownReview = pipeline.getByRole('button', { name: /Warntext für den Sturm ansehen/ });
	await expect(ownReview).toContainText(/seit/);
	await expect(ownReview.locator('time')).toBeVisible();
	await ownReview.click();
	await expect(page.getByTestId('card-dialog')).toBeVisible();
	await page.context().close();
});
