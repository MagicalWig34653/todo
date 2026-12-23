import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type APIRequestContext, type Page } from './support/systemprotokolle';
import { connect, mcpCall } from './support/oauth';

// "Für dich" in design v2 (card 5ED46CE1): loading, failed load, empty and every kind of entry. Needs a fresh backend:
//   scripts/e2e-ci.sh <image> for-you-pages:chromium
// Pictures (hellgrau and dunkel; phone, tablet, desktop) only with FOR_YOU_SHOTS=<folder>.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const SHOTS = process.env.FOR_YOU_SHOTS;
const IMAGES = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/screenshots/review-variants/entwurf/bilder');
const SIZES = [['Rechner', 1440, 900], ['Tablet', 820, 1180], ['Handy', 390, 844]] as const;
const SCHEMES = [['Hellgrau', 'light'], ['Dunkel', 'dark']] as const;
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });
let page: Page;
let agentApi: APIRequestContext;

test.beforeAll(async ({ browser, playwright }, info) => {
	// No service worker: with it page.route does not see the calls.
	page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
	agentApi = await playwright.request.newContext({ baseURL: info.project.use.baseURL });
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Jonas Berger');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();
});
test.afterAll(async () => {
	await agentApi?.dispose();
	await page?.context().close();
});

/** One picture per device and scheme, with a line that says what to check. */
async function pictures(name: string, check: string, sizes: readonly (readonly [string, number, number])[] = SIZES) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	for (const [device, width, height] of sizes) {
		await page.setViewportSize({ width, height });
		for (const [schemeName, colorScheme] of SCHEMES) {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
			await page.waitForTimeout(500);
			console.log('PROBE', name, device, schemeName, await page.evaluate(() => {
				const out: string[] = [];
				for (const el of document.querySelectorAll('body *')) {
					const st = getComputedStyle(el);
					const r = el.getBoundingClientRect();
					if (r.width > 250 && r.height > 100 && (st.opacity !== '1' || st.maskImage !== 'none' || (st.position === 'fixed') || el.getAnimations().length)) out.push(`${el.tagName} ${el.getAttribute('data-testid')} ${String(el.getAttribute('class')).slice(0, 70)} op=${st.opacity} pos=${st.position} anim=${el.getAnimations().length} ${Math.round(r.top)}/${Math.round(r.height)}`);
				}
				return JSON.stringify(out.slice(0, 12));
			}));
			await page.screenshot({ path: `${SHOTS}/viewport-${name}-${device.toLowerCase()}-${schemeName.toLowerCase()}.png` });
			const png = await page.screenshot({ fullPage: true, animations: 'disabled', style: 'nav[aria-label="Hauptnavigation"] { position: static !important; }' });
			const sheet = await page.context().newPage();
			await sheet.setViewportSize({ width, height: 200 });
			await sheet.setContent(`<body style="margin:0;font:14px sans-serif;background:#fff3c4;color:#111"><div style="padding:8px 10px"><b>Für dich · ${device} · ${schemeName}</b><br>Hier prüfen: ${check}</div><img style="display:block;width:${width}px" src="data:image/png;base64,${png.toString('base64')}">`);
			await sheet.screenshot({ path: `${SHOTS}/${name}-${device.toLowerCase()}-${schemeName.toLowerCase()}.png`, fullPage: true });
			await sheet.close();
		}
	}
	await page.setViewportSize({ width: SIZES[0][1], height: SIZES[0][2] });
	await page.emulateMedia({ colorScheme: 'light' });
}
async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json().catch(() => ({}))) as T;
}
async function put(path: string, data: unknown) {
	const r = await page.request.put(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
}
const project = async (name: string) => (await post<{ id: string }>('/v1/projects', { name })).id;
const task = async (projectID: string, title: string) => (await post<{ id: string }>('/v1/tasks', { projectID, title })).id;
async function upload(taskID: string, filename: string, picture: string): Promise<string> {
	const bytes = readFileSync(resolve(IMAGES, `${picture}.png`));
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const sent = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(sent.status(), 'upload').toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	return cap.attachmentID;
}

test('a slow first load shows placeholders, a failed one says so and can be repeated, then the empty page', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	let release = () => {};
	const gate = new Promise<void>((done) => (release = done));
	await page.route('**/v1/feed?*', async (route) => {
		await gate;
		await route.continue();
	});
	await page.goto('/for-you');
	await expect(page.getByTestId('for-you-loading')).toBeVisible();
	await pictures('laden', 'Während des Ladens stehen Platzhalter unter der Überschrift.', [SIZES[2]]);
	release();
	await expect(page.getByTestId('for-you-loading')).toHaveCount(0);
	await page.unroute('**/v1/feed?*');

	await page.route('**/v1/feed?*', (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto('/for-you');
	const failed = page.getByTestId('for-you-failed');
	await expect(failed).toBeVisible();
	// Said once: not in the page notice as well.
	await expect(page.getByText(/schiefgelaufen|Konnte nicht geladen/)).toHaveCount(1);
	await pictures('ladefehler', 'Der Ladefehler wird gesagt, „Erneut versuchen“ lädt neu.', [SIZES[2]]);
	await page.unroute('**/v1/feed?*');
	await failed.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByText('Alles ruhig')).toBeVisible();
	await expect(failed).toHaveCount(0);
	await pictures('ganz-leer', 'Nichts zu tun: verständlicher Hinweis statt leerer Seite.', [SIZES[2]]);
});

test('every kind of entry is on the page', async () => {
	test.setTimeout(180_000);
	// Reviews assigned to me show up under "Nur an mich" as well.
	const me = ((await (await page.request.get('/v1/me')).json()) as { id: string }).id;
	const fest = await project('Vereinsfest');
	const shop = await project('Hofladen-Webshop');
	const hidden = await project('Buchhaltung');
	const doomed = await project('Altes Sommerfest');

	const progress = await task(shop, 'Warenkorb bauen');
	await post(`/v1/tasks/${progress}/progress-notes`, { note: 'Warenkorb rechnet Mengen und Versand richtig.', percent: 65 });
	const overdue = await task(shop, 'Versandkosten eintragen');
	await put(`/v1/planning/tasks/${overdue}`, { priority: 1, reminders: [], plannedAt: null, dueAt: new Date(Date.now() - 2 * 86_400_000).toISOString() });
	const blocked = await task(fest, 'Getränke bestellen');
	await put(`/v1/tasks/${blocked}/structure`, { blockedReason: 'Wartet auf das Angebot des Lieferanten.' });
	const stage = await task(fest, 'Bühne planen');
	await post(`/v1/tasks/${stage}/questions`, { prompt: 'Soll die Bühne auf den Hof?', options: ['Ja', 'Nein'], blocking: true });
	const flyer = await task(fest, 'Flyer ansehen');
	await post(`/v1/tasks/${flyer}/review`, { summary: 'Der Flyer für das Vereinsfest ist fertig.', agentName: 'Claude Code', reviewerID: me, attachmentIDs: [await upload(flyer, 'flyer-entwurf.png', 'radarkarte')] });
	const poster = await task(fest, 'Plakat auswählen');
	const first = await upload(poster, 'plakat-a.png', 'radarkarte');
	const second = await upload(poster, 'plakat-b.png', 'radarkarte');
	await post(`/v1/tasks/${poster}/review`, { summary: 'Zwei Entwürfe für das Plakat.', agentName: 'Claude Code', reviewerID: me, variants: [{ id: 'a', label: 'Variante A', attachmentID: first }, { id: 'b', label: 'Variante B', attachmentID: second }] });

	// The agent side is a real connection: it asks to delete files and a project, and knocks at a project it may not see.
	const agent = await connect(page, 'Claude Code', [fest, shop, doomed], 'projects:read projects:write tasks:read tasks:write attachments:read attachments:write');
	const old = [await upload(progress, 'warenkorb-alt-1.png', 'radarkarte'), await upload(progress, 'warenkorb-alt-2.png', 'radarkarte')];
	await mcpCall(agentApi, agent.token, 'delete_attachments', { attachmentIDs: old, reason: 'Durch neue Bilder ersetzt.' });
	await mcpCall(agentApi, agent.token, 'delete_project', { projectID: doomed });
	await mcpCall(agentApi, agent.token, 'get_project_structure', { projectID: hidden });

	await page.goto('/for-you');
	// With reviews of my own the page opens on "Nur an mich"; the whole list is one tap away.
	await page.getByTestId('for-you').getByRole('button', { name: 'Ganzes Team' }).click();
	const needs = page.getByTestId('needs-you');
	for (const word of ['Überfällig', 'Blockiert', 'Rückfrage', 'Review']) await expect(needs).toContainText(word);
	// One decision, one word; a review with something to look at is striped and says so.
	const reviews = needs.locator('[data-testid="needs-card"][data-kind="review"]');
	const withFile = reviews.filter({ hasText: 'Der Flyer' });
	await expect(withFile).toHaveClass(/surface-hatched/);
	await expect(withFile.getByTestId('need-look-at')).toContainText('Zum Ansehen (1)');
	await expect(reviews.getByRole('button', { name: 'Annehmen' })).toHaveCount(0);
	await expect(withFile.getByRole('button', { name: 'Freigeben' })).toBeVisible();
	await expect(page.getByTestId('confirm-card')).toHaveCount(1);
	await expect(page.getByTestId('bundle-card')).toHaveCount(1);
	await expect(page.getByTestId('access-card')).toHaveCount(1);
	await expect(page.getByTestId('post-card').first()).toBeVisible();
	for (const [device, width, height] of SIZES) {
		await page.setViewportSize({ width, height });
		// Polled: after a resize the layout switches between sidebar and bottom bar a frame later.
		await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: `${device}: sideways scrolling` }).toBeLessThanOrEqual(0);
	}
	await pictures('alle-eintraege', 'Löschantrag, Löschbündel, Zugriffsanfrage, Rückfrage, Reviews, „Überfällig“ und „Blockiert“ (rot, mit Wort), darunter Neuigkeiten.');

	await page.getByTestId('for-you').getByRole('button', { name: 'Nur an mich' }).click();
	const mine = page.getByTestId('for-me');
	await expect(mine).toBeVisible();
	await expect(mine.getByTestId('review-variant-image').first()).toBeVisible();
	await pictures('nur-an-mich', 'Reviews mit Bild und mit Varianten lassen sich direkt hier entscheiden.');
});
