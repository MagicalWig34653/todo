import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

test.use({ serviceWorkers: 'block' });

// The right half of the pipeline (card 76496935): one real task travels from "Bereit" through test, the gate with a
// rejection and the way back, the merge and the released package until it runs at the owner.
const minute = 60_000;
const shots = process.env.E2E_PIPELINE_SHOTS;
const card = 'Anhänge als PDF direkt ansehen';
const second = 'Kalender: Wochenansicht';

async function api<T>(page: Page, method: 'get' | 'post' | 'put', path: string, data?: unknown): Promise<T> {
	const result = await page.request[method](path, method === 'get' ? undefined : { data: data ?? {} });
	expect(result.ok(), `${method} ${path}: ${result.status()} ${await result.text()}`).toBeTruthy();
	return (result.status() === 204 ? undefined : await result.json()) as T;
}

const ago = (minutes: number) => new Date(Date.now() - minutes * minute).toISOString();

/** Screenshots in both widths and both color schemes; also proves that nothing scrolls sideways. */
async function views(page: Page, name: string) {
	const before = page.viewportSize()!;
	for (const width of [1280, 390]) {
		for (const mode of ['light', 'dark'] as const) {
			await page.setViewportSize({ width, height: 900 });
			await page.emulateMedia({ colorScheme: mode });
			await expect(page.locator('html')).toHaveClass(mode === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/);
			await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${name}, ${width} px` }).toBeLessThanOrEqual(width);
			if (!shots) continue;
			mkdirSync(shots, { recursive: true });
			const height = await page.getByTestId('pipeline-view').evaluate((element) => Math.ceil(element.getBoundingClientRect().height + 180));
			await page.setViewportSize({ width, height: Math.max(900, height) });
			await page.screenshot({ path: resolve(shots, `${name}-${width}-${mode}.png`), animations: 'disabled' });
		}
	}
	await page.setViewportSize(before);
	await page.emulateMedia({ colorScheme: 'light' });
}

test('a real task travels the whole pipeline: gate, way back, package and what runs at you', async ({ browser }) => {
	test.setTimeout(150_000);
	const owner = await signedInPage(browser, 'Lino');
	owner.setDefaultTimeout(10_000);
	const problems: string[] = [];
	recordPageErrors(owner, problems);
	await owner.setViewportSize({ width: 1280, height: 1100 });
	await owner.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });

	const me = (await api<{ id: string }>(owner, 'get', '/v1/me')).id;
	const project = (await api<{ id: string }>(owner, 'post', '/v1/projects', { name: 'Todolino' })).id;
	const taskID = (await api<{ id: string }>(owner, 'post', '/v1/tasks', { projectID: project, title: card })).id;
	const secondID = (await api<{ id: string }>(owner, 'post', '/v1/tasks', { projectID: project, title: second })).id;
	const task = { project: 'Todolino', projectID: project, taskID, card };
	const other = { project: 'Todolino', projectID: project, taskID: secondID, card: second };

	let lastReport = 0;
	async function report(queue: unknown[], extra: Record<string, unknown> = {}, seats: unknown[] = []) {
		const wait = lastReport + 5_100 - Date.now();
		if (wait > 0) await new Promise((done) => setTimeout(done, wait));
		await api(owner, 'put', '/v1/seats', {
			header: { ampel: 'gruen', freeForBrain: 2 },
			seats: [...seats, { id: 'claude-9', kind: 'claude', state: 'free' }],
			queue, ...extra
		});
		lastReport = Date.now();
	}

	const published = { version: '0.8.2', state: 'published', since: ago(26 * 60), cards: [{ card: 'Suche auf dem Handy' }] };
	const running = { project: 'Todolino', projectID: project, target: 'Web', version: '0.8.2', since: ago(25 * 60) };
	const releases = [{ project: 'Todolino', projectID: project, published }];

	await report([{ ...task, id: 'q', type: 'folge', since: ago(300) }], { releases: [], deployments: [] });
	await owner.goto('/pipeline');
	const pipeline = owner.getByTestId('pipeline-view');
	const stage = (id: string) => pipeline.getByTestId(`pipeline-stage-${id}`);
	await expect(stage('ready')).toContainText(card);
	// Reported but empty is "Leer", not "Noch keine Meldung".
	for (const id of ['merge', 'release', 'use']) {
		await expect(stage(id)).toContainText('Leer');
		await expect(stage(id)).not.toContainText('Noch keine Meldung');
	}

	await report([], { releases, deployments: [running] }, [{ ...task, id: 'claude-1', kind: 'claude', state: 'running', since: ago(200),
		verdict: { kind: 'working', since: ago(200) }, activity: 'Baut die Vorschau.' }]);
	await expect(stage('work')).toContainText(card, { timeout: 15_000 });
	await expect(stage('release')).toContainText('Veröffentlicht 0.8.2');
	await expect(stage('use')).toContainText('Läuft bei dir');
	await expect(stage('use')).toContainText('Version 0.8.2');

	const testTrail = [{ station: 'work', at: ago(200) }, { station: 'test', at: ago(90) }];
	await report([{ ...task, id: 'q', type: 'rechenlauf', since: ago(90), reason: 'Die Tests laufen in GitHub Actions.' }], { releases, deployments: [running] });
	await expect(stage('test')).toContainText('1 Lauf', { timeout: 15_000 });

	// At the gate, round 1: closed, and since hours nothing happens there.
	const jam = { station: 'review', since: ago(130), reason: 'Der Prüfdienst wartet auf Kontingent.' };
	await report([{ ...task, id: 'q', type: 'pruefung', since: ago(70), reviewer: 'Prüfdienst', trail: testTrail,
		station: { id: 'review', state: 'waiting', since: ago(130), round: 1 },
		stuck: { since: ago(130), reason: jam.reason } }], { releases, deployments: [running], jams: [jam] });
	await expect(stage('review').getByTestId('pipeline-gate')).toHaveAttribute('data-gate', 'closed', { timeout: 15_000 });
	await expect(stage('review')).toContainText(/Stau · 1 · seit/);
	await expect(stage('review')).toContainText(jam.reason);
	await expect(stage('review')).not.toContainText('beim Prüfer');
	await expect(pipeline.getByTestId('pipeline-count-stuck')).toHaveAttribute('data-count', '1');
	await views(owner, '1-tor-stau');
	await stage('review').getByRole('button', { name: 'Abnahme', exact: true }).click();
	const dialog = owner.getByRole('dialog');
	await expect(dialog.getByTestId('pipeline-entry-state')).toContainText('Wartet auf die Abnahme · Runde 1');
	await expect(dialog.getByRole('button', { name: `Todolino · ${card}` })).toBeVisible();
	// Waiting for the review is not "somebody is reviewing it".
	await expect(dialog).not.toContainText('prüft: Prüfdienst');
	await expect(dialog.getByTestId('pipeline-entry-path')).toContainText('Test');
	if (shots) await owner.screenshot({ path: resolve(shots, '1-tor-fenster-1280-light.png'), animations: 'disabled' });
	await owner.keyboard.press('Escape');

	// Watch what only lasts a moment: travelling cards and packages, the opening gate, the ring at "Läuft bei dir".
	await owner.evaluate(() => {
		const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
		new MutationObserver(() => {
			for (const element of document.querySelectorAll('[data-testid="pipeline-traveler"]')) seen.push(`traveler:${element.textContent?.trim()}`);
			if (document.querySelector('[data-testid="pipeline-gate"][data-gate="open"]')) seen.push('gate:open');
			if (document.querySelector('[data-testid="pipeline-deployment"][data-landed]')) seen.push('landed');
			const bundled = document.querySelectorAll('[data-testid="pipeline-bundle"]').length;
			if (bundled) seen.push(`bundle:${bundled}`);
		}).observe(document.body, { childList: true, subtree: true, attributes: true });
	});
	const seen = () => owner.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)]);

	// Rejected: back to "Bereit" along the dashed way back, marked with round and reason.
	const rework = { round: 1, from: 'review', reason: 'Die Vorschau ist am Handy abgeschnitten.', at: ago(2) };
	const rejected = [...testTrail, { station: 'review', at: ago(2), result: 'failed' }];
	await report([{ ...task, id: 'q', type: 'folge', since: ago(2), rework, trail: rejected }], { releases, deployments: [running] });
	const back = pipeline.getByTestId('pipeline-rework');
	await expect(back).toContainText('1 Karte in Nacharbeit', { timeout: 15_000 });
	await expect(back).toContainText(rework.reason);
	await expect(stage('ready')).toContainText('Nacharbeit · Runde 1');
	await expect.poll(seen).toContainEqual(expect.stringMatching(new RegExp(`^traveler:.*${card}.*Nacharbeit$`)));
	const wires = pipeline.getByTestId('pipeline-wires');
	await expect(wires.locator('[data-from="review"][data-to="ready"]')).toHaveAttribute('stroke-dasharray', '5 4');
	await views(owner, '2-rueckweg');

	// Round 2 passes: the gate opens, the card is in the merge.
	await report([{ ...task, id: 'q', type: 'pruefung', since: ago(1), trail: rejected, station: { id: 'review', state: 'passed', since: ago(1), round: 2 } }],
		{ releases, deployments: [running] });
	await expect(stage('review').getByTestId('pipeline-gate')).toHaveAttribute('data-gate', 'open', { timeout: 15_000 });
	await expect(back).toHaveCount(0);
	await views(owner, '3-tor-offen');
	await report([{ ...task, id: 'q', type: 'pruefung', since: ago(1), station: { id: 'merge', state: 'running', since: ago(1) },
		trail: [...rejected, { station: 'review', at: ago(1), result: 'passed' }, { station: 'merge', at: ago(1) }] }], { releases, deployments: [running] });
	await expect(stage('merge')).toContainText(card, { timeout: 15_000 });

	// Merged: the version collects two cards.
	const cards = [{ card, taskID, mergedAt: ago(1) }, { card: second, taskID: secondID, mergedAt: ago(1) }];
	await report([], { deployments: [running], releases: [{ project: 'Todolino', projectID: project, published, pending: { version: '0.9.0', state: 'draft', since: ago(1), cards } }] });
	await expect(stage('release')).toContainText(/Entwurf 0\.9\.0 · seit .* · 2 Karten/, { timeout: 15_000 });
	await views(owner, '4-version-sammelt');

	// Published: one package travels on; the owner has to install it.
	const next = { project: 'Todolino', projectID: project, published: { version: '0.9.0', state: 'published', since: ago(0), cards } };
	await report([], { releases: [next], deployments: [{ ...running, pendingVersion: '0.9.0', next: { person: 'Lino', personID: me, text: 'Server aktualisieren' } }] });
	await expect(stage('use')).toContainText('Du bist dran: Server aktualisieren', { timeout: 15_000 });
	await expect(stage('use')).toContainText('0.9.0 ist veröffentlicht, hier noch nicht im Einsatz');
	await expect(stage('use')).toContainText('Wartet auf dich');
	await expect.poll(seen).toContainEqual('traveler:Paket Todolino 0.9.0 · 2 Karten');
	// The two cards bundle into the package before it travels.
	expect(await seen()).toContain('bundle:2');
	await expect(pipeline.locator('.pipeline-aside')).not.toContainText('seit 1 Tg.');
	await stage('release').getByRole('button', { name: 'Version', exact: true }).click();
	await expect(owner.getByRole('dialog').getByRole('button', { name: card })).toBeVisible();
	if (shots) await owner.screenshot({ path: resolve(shots, '5-version-fenster-1280-light.png'), animations: 'disabled' });
	await owner.keyboard.press('Escape');
	await views(owner, '5-paket-du-bist-dran');

	// It runs at you: the version changes, ring and check.
	await report([{ ...other, id: 'o', type: 'folge', since: ago(1) }], { releases: [next], deployments: [{ ...running, version: '0.9.0', since: ago(0) }] });
	await expect(stage('use')).toContainText('Version 0.9.0', { timeout: 15_000 });
	await expect(stage('use')).not.toContainText('Du bist dran');
	await expect.poll(seen).toContain('landed');
	expect(await seen()).toContain('gate:open');
	await views(owner, '6-laeuft-bei-dir');

	// Reduced motion: the same state directly, nothing travels.
	await owner.emulateMedia({ reducedMotion: 'reduce' });
	const before = (await seen()).length;
	await report([], { releases: [{ ...next, published: { ...next.published, version: '0.9.1' } }], deployments: [{ ...running, version: '0.9.1', since: ago(0) }] });
	await expect(stage('use')).toContainText('Version 0.9.1', { timeout: 15_000 });
	expect((await seen()).filter((entry) => entry.startsWith('traveler:')).length).toBeLessThanOrEqual(before);
	await expect(owner.getByTestId('pipeline-traveler')).toHaveCount(0);

	// A project filter and a hanging version and deployment.
	await report([], {
		releases: [{ ...next, stuck: { since: ago(30), reason: 'Der Bau des Images ist rot.' } }],
		deployments: [{ ...running, version: '0.9.0', stuck: { since: ago(45), reason: 'Der Server antwortet nicht.' } }]
	});
	await expect(stage('release')).toContainText(/Stau · 1 · seit/, { timeout: 15_000 });
	await expect(stage('use')).toContainText('Der Server antwortet nicht.');
	await expect(pipeline.getByTestId('pipeline-summary')).toContainText('an 2 Stationen: Version, Im Einsatz');
	await views(owner, '7-stau-version-einsatz');
	expect(problems).toEqual([]);
	await owner.context().close();
});
