import { expect, test, type Browser, type Page } from './support/systemprotokolle';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signedInPage } from './support/session';
import { showManagementView } from './support/management';
import { waitForStableVisuals } from './support/visuals';
import { bringUp } from './support/stack';

// Card 992DDF0D: pictures for the acceptance. A REAL long screenshot (a full-page capture of the app on a phone) is attached to a
// review and opened in the viewer; 390 and 1280 px wide, light and dark. With SHOTS_PREFIX=vorher the same flow runs against a
// build of the old viewer (no zoom bar) and only takes the first picture.
// Against the real backend with a fresh database: scripts/web-check.sh image-viewer-shots
// Reviews are handled on the project's overview tab (the account-wide overview page is gone).
let overviewPath = '';
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, '../../docs/screenshots/992ddf0d');
const PREFIX = process.env.SHOTS_PREFIX ?? 'nachher';
test.describe.configure({ mode: 'serial' });
test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only');

let state: Awaited<ReturnType<Page['context']>['storageState']> extends Promise<infer S> ? S : never;
let longShot: Buffer;
const TITLE = 'Startseite prüfen';
const json = { headers: { 'Content-Type': 'application/json' } };

async function post<T>(page: Page, path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
async function context(browser: Browser, width: number, scheme: 'light' | 'dark') {
	const phone = width < 600;
	const ctx = await browser.newContext({
		storageState: state, colorScheme: scheme, viewport: { width, height: phone ? 844 : 900 },
		...(phone ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {})
	});
	return { ctx, page: await ctx.newPage() };
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	const first = await signedInPage(browser, 'Bild Tester');
	// A long picture of the app itself, as a person would capture it on the phone: the decision stack in a tall window.
	const projectID = (await post<{ id: string }>(first, '/v1/projects', { name: 'ShowerNow' })).id;
	overviewPath = `/project/${projectID}/overview`;
	await showManagementView(first, projectID);
	const me = ((await (await first.request.get('/v1/me')).json()) as { id: string }).id;
	const titles = [TITLE, 'Warnstufen prüfen', 'Regenkarte freigeben', 'Farbschema wählen', 'Onboarding-Text', 'Push-Hinweise', 'Kalenderansicht'];
	let taskID = '';
	for (const title of titles) {
		const id = (await post<{ id: string }>(first, '/v1/tasks', { projectID, title })).id;
		if (!taskID) taskID = id;
		await post(first, `/v1/tasks/${id}/review`, {
			summary: `${title} ist fertig.\n- Neu: Ansicht überarbeitet, Texte gekürzt\n- Geprüft: Tests lokal grün, hell und dunkel angesehen\n- Ansehen: die Seite am Handy öffnen und nach unten scrollen\n- Offen: Entscheidung zur Reihenfolge der Abschnitte`,
			agentName: 'Claude Code',
			reviewerID: me
		});
	}
	const phone = await browser.newContext({ storageState: await first.context().storageState(), viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
	const page = await phone.newPage();
	await page.goto(overviewPath);
	await page.getByTestId('cc-section-decide').click();
	await expect(page.getByTestId('decision-card')).toBeVisible();
	await expect(page.getByTestId('stack-count')).toContainText(String(titles.length));
	// One card at a time is a short page: a taller window makes the long screenshot the viewer needs.
	await page.setViewportSize({ width: 390, height: 2400 });
	await waitForStableVisuals(page);
	longShot = await page.screenshot({ fullPage: true });
	await phone.close();
	state = await first.context().storageState();
	// The card that carries the screenshot (its review names it).
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>(first, '/v1/attachments/begin', {
		taskID, filename: 'startseite-handy-lang.png', role: 'result', mediaType: 'image/png', size: longShot.length, checksum: createHash('sha256').update(longShot).digest('hex')
	});
	const put = await first.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: longShot });
	expect(put.status(), 'upload').toBe(204);
	await post(first, `/v1/attachments/${cap.attachmentID}/complete`, {});
	await post(first, `/v1/tasks/${taskID}/review`, { summary: 'Die Startseite als langer Screenshot.\n- Ansehen: Screenshot lesen, zoomen', agentName: 'Claude Code', reviewerID: me, attachmentIDs: [cap.attachmentID] });
	await first.context().close();
});

for (const width of [390, 1280]) {
	for (const [scheme, name] of [['light', 'hell'], ['dark', 'dunkel']] as const) {
		test(`viewer with a long screenshot, ${width} px, ${name}`, async ({ browser }) => {
			test.setTimeout(120_000);
			const { ctx, page } = await context(browser, width, scheme);
			await page.goto(overviewPath);
			await page.getByTestId('cc-section-decide').click();
			await (await bringUp(page, { hasText: 'Die Startseite als langer Screenshot' })).getByTestId('decision-pictures').getByRole('button').click();
			const viewer = page.getByTestId('file-viewer');
			await expect(viewer.getByTestId('file-viewer-image')).toBeVisible();
			await expect.poll(() => viewer.getByTestId('file-viewer-image').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
			await waitForStableVisuals(page);
			await page.screenshot({ path: resolve(SHOTS, `${PREFIX}-${width}-${name}-breite.png`) });
			if (PREFIX === 'nachher') {
				await viewer.getByTestId('zoom-200').click();
				await expect(viewer.getByTestId('zoom-200')).toHaveAttribute('aria-pressed', 'true');
				await waitForStableVisuals(page);
				await page.screenshot({ path: resolve(SHOTS, `${PREFIX}-${width}-${name}-200.png`) });
			}
			await ctx.close();
		});
	}
}
