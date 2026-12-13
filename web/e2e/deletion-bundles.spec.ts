import { createHash, randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

// Card E0BAE513. Needs a fresh backend database (bootstrap happens here). Run on its own:
//   npx playwright test e2e/deletion-bundles.spec.ts --project=chromium
// The agent side is a real MCP connection (OAuth with PKCE) that uploads files and asks to delete them in one call.
const BOOTSTRAP_TOKEN = process.env.BOOTSTRAP_TOKEN ?? 'dev-bootstrap-only';
const ORIGIN = process.env.E2E_BASE_URL ?? 'http://localhost:25173';
const SHOTS = process.env.BUNDLE_SHOTS;
test.describe.configure({ mode: 'serial' });
let page: Page;
let access = '';
let taskID = '';
let attachments: string[] = [];
const json = { headers: { 'Content-Type': 'application/json' } };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpMIQAAAABJRU5ErkJggg==', 'base64');
const names = ['startseite-entwurf-1.png', 'startseite-entwurf-2.png', 'startseite-entwurf-3.png', 'startseite-mobil-alt.png', 'startseite-dunkel-alt.png'];

async function mcp(name: string, args: Record<string, unknown>): Promise<{ isError: boolean; text: string }> {
	const r = await page.request.post('/mcp', {
		headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
		data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }
	});
	const body = await r.json();
	return { isError: body.result.isError, text: body.result.content[0].text };
}
/** A small page mock with its file name, so thumbnails can be told apart. */
async function picture(label: string, hue: number): Promise<Buffer> {
	const sheet = await page.context().newPage();
	await sheet.setViewportSize({ width: 320, height: 220 });
	await sheet.setContent(`<body style="margin:0;font:bold 26px sans-serif;background:hsl(${hue} 70% 88%)"><div style="height:60px;background:hsl(${hue} 60% 40%)"></div><div style="padding:16px">${label}</div><div style="margin:0 16px;height:50px;background:#fff"></div>`);
	const png = await sheet.screenshot();
	await sheet.close();
	return png;
}
async function upload(filename: string, task = taskID, image = png): Promise<string> {
	const checksum = createHash('sha256').update(image).digest('hex');
	const begun = await mcp('begin_task_upload', { taskID: task, filename, role: 'progress', mediaType: 'image/png', size: image.length, checksum });
	expect(begun.isError, begun.text).toBe(false);
	const { attachmentID, uploadURL, token } = JSON.parse(begun.text);
	const url = new URL(uploadURL);
	const put = await page.request.put(url.pathname + url.search, { headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${token}` }, data: image });
	expect(put.ok(), await put.text()).toBeTruthy();
	const done = await mcp('complete_task_upload', { attachmentID });
	expect(done.isError, done.text).toBe(false);
	return attachmentID;
}
const files = async () => ((await (await page.request.get(`/v1/tasks/${taskID}/attachments`)).json()) as { filename: string }[]).map((a) => a.filename).sort();
const CAPTIONS: Record<string, string> = {
	'00-fuer-dich-handy': 'Hier prüfen: 49 Löschanträge von 3 Karten stehen als EIN Eintrag in „Für dich“.',
	'00b-liste-49': 'Hier prüfen: Liste mit 49 Dateien; je Zeile Name, Karte und Vorschau, Haken weg = bleibt offen.',
	'00c-fuer-dich-desktop': 'Hier prüfen: am Computer ebenfalls ein Eintrag für alle 49 Anträge auf 3 Karten.',
	'01-buendel': 'Hier prüfen: ein Eintrag statt fünf, ein Tipp löscht oder lehnt ab.',
	'02-liste-auswahl': 'Hier prüfen: zwei Haken weg; Knöpfe zählen 3, „2 bleiben offen“.',
	'03-bestaetigt': 'Hier prüfen: erledigte Karte nennt 3 und verweist auf die 2 offenen darüber.',
	'04-abgelehnt': 'Hier prüfen: Ergebnis nach dem Ablehnen der übrigen 2.',
	'05-fehler-desktop': 'Hier prüfen: Senden fehlgeschlagen, Meldung an der Karte, Knöpfe bleiben nutzbar.',
	'06-mehrere-entschieden': 'Hier prüfen: Drei Bündel direkt nacheinander entschieden, jedes meldet sein Ergebnis.',
	'07-serverfehler': 'Hier prüfen: Serverfehler, nichts lief: Meldung nennt Zahlen und den Knopf (Fehler im Test eingespielt).',
	'08-teilerfolg': 'Hier prüfen: Server meldet 500, nachdem 2 wirklich gelöscht sind (500 im Test eingespielt): Zahlen, Rest bleibt dieselbe Karte.'
};
/** Puts device, view, colour scheme and the question to check above the picture. */
async function captioned(png: Buffer, name: string, scheme: string) {
	const width = png.readUInt32BE(16);
	const sheet = await page.context().newPage();
	await sheet.setViewportSize({ width, height: 200 });
	const device = name.includes('desktop') ? 'Web, Desktop 1280 px' : 'Web-App auf dem Handy, 390 px';
	await sheet.setContent(`<body style="margin:0;font:14px -apple-system,sans-serif;background:#fff3c4;color:#111"><div style="padding:8px 10px"><b>${device} · Für dich · ${scheme === 'dark' ? 'dunkel' : 'hell'}</b><br>${CAPTIONS[name.replace(/^(0[678].*)-desktop$/, '$1')]}</div><img style="display:block;width:${width}px" src="data:image/png;base64,${png.toString('base64')}">`);
	await sheet.screenshot({ path: `${SHOTS}/${name}-${scheme}.png`, fullPage: true });
	await sheet.close();
}
async function shot(name: string, whole = false, desktop = false) {
	if (!SHOTS) return;
	const before = page.viewportSize()!;
	if (desktop) await page.setViewportSize({ width: 1280, height: 800 });
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		await page.waitForTimeout(400);
		const png = whole ? await page.screenshot({ animations: 'disabled' }) : await page.getByTestId('needs-you').screenshot({ animations: 'disabled' });
		await captioned(png, name, scheme);
	}
	await page.emulateMedia({ colorScheme: 'light' });
	if (desktop) await page.setViewportSize(before);
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	// No service worker: with it the injected failures (page.route) can be bypassed and the call really runs (CI red on daea83b3).
	page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
	});
	await page.goto('/setup');
	await page.getByLabel('Einrichtungs- oder Einladungscode').fill(BOOTSTRAP_TOKEN);
	await page.getByLabel('Anzeigename').fill('Bundle Tester');
	await page.getByRole('button', { name: 'Passkey erstellen' }).click();
	await expect(page.getByTestId('account-menu')).toBeVisible();

	const project = await (await page.request.post('/v1/projects', { ...json, data: { name: 'Website' } })).json();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: 'Startseite neu' } })).json();
	taskID = task.id;
	const reg = await page.request.post('/oauth/register', { ...json, data: { client_name: 'Claude Code', redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' } });
	const clientID = ((await reg.json()) as { client_id: string }).client_id;
	const verifier = randomBytes(40).toString('hex');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	const authorize = await page.request.get('/oauth/authorize', {
		params: {
			response_type: 'code', client_id: clientID, redirect_uri: 'https://client.example/cb', scope: 'projects:read tasks:read tasks:write attachments:read attachments:write',
			state: 's', resource: `${ORIGIN}/mcp`, code_challenge: challenge, code_challenge_method: 'S256'
		}
	});
	expect(authorize.ok(), await authorize.text()).toBeTruthy();
	const consentToken = ((await authorize.json()) as { consent_token: string }).consent_token;
	const consent = await page.request.post('/oauth/consent', { ...json, data: { consent_token: consentToken, approve: true, project_ids: [project.id] } });
	const code = new URL(((await consent.json()) as { redirect_uri: string }).redirect_uri).searchParams.get('code');
	const token = await page.request.post('/oauth/token', {
		...json, data: { grant_type: 'authorization_code', client_id: clientID, resource: `${ORIGIN}/mcp`, code, redirect_uri: 'https://client.example/cb', code_verifier: verifier }
	});
	access = ((await token.json()) as { access_token: string }).access_token;
	for (const [i, name] of names.entries()) attachments.push(await upload(name, taskID, await picture(name.replace(/^startseite-|\.png$/g, ''), i * 67)));
});
test.afterAll(async () => {
	await page?.context().close();
});

test('one bundle: a selection is deleted with one tap, the rest is rejected with one tap', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	const asked = await mcp('delete_attachments', { attachmentIDs: attachments, reason: 'Durch die Bilder vom 4.12. ersetzt.' });
	expect(JSON.parse(asked.text).actionRequestIDs).toHaveLength(5);

	await page.goto('/for-you');
	const card = page.getByTestId('bundle-card');
	await expect(card).toHaveCount(1);
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	await expect(card.getByTestId('bundle-title')).toHaveText('5 Anhänge an „Startseite neu“ löschen');
	await expect(card).toContainText('Claude Code');
	await expect(card.getByTestId('bundle-reason')).toContainText('Durch die Bilder vom 4.12. ersetzt.');
	await expect(card.getByTestId('bundle-list')).toHaveCount(0);
	await shot('01-buendel');
	await card.getByTestId('bundle-toggle').click();
	await expect(card.getByTestId('bundle-list').getByRole('checkbox')).toHaveCount(5);

	// Optional single selection: two stay open.
	await card.getByRole('checkbox', { name: 'startseite-mobil-alt.png' }).uncheck();
	await card.getByRole('checkbox', { name: 'startseite-dunkel-alt.png' }).uncheck();
	await expect(card.getByTestId('bundle-confirm')).toHaveText('3 löschen');
	await expect(card.getByTestId('bundle-reject')).toHaveText('3 ablehnen');
	await expect(card.getByTestId('bundle-rest')).toHaveText('2 bleiben offen.');
	await expect(card.getByTestId('bundle-hint')).toBeVisible();
	await expect(card.getByTestId('bundle-preview')).toHaveCount(5);
	// A taller window, so the picture shows what its caption names: the buttons and the rest line, not the tab bar over them.
	await page.setViewportSize({ width: 390, height: 1300 });
	await expect(card.getByTestId('bundle-rest')).toBeInViewport();
	await shot('02-liste-auswahl');
	await page.setViewportSize({ width: 390, height: 844 });
	const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
	expect(overflow).toBeLessThanOrEqual(0);

	await card.getByTestId('bundle-confirm').click();
	await expect(page.getByTestId('bundle-outcome')).toHaveText('3 gelöscht. Das ist nicht rückgängig zu machen.');
	expect(await files()).toEqual(['startseite-dunkel-alt.png', 'startseite-mobil-alt.png']);
	const rest = page.locator('[data-testid="bundle-card"][data-state="pending"]');
	await expect(rest.getByTestId('bundle-title')).toHaveText('2 Anhänge an „Startseite neu“ löschen');
	await expect(page.getByTestId('bundle-left')).toHaveText('2 weitere sind noch offen und stehen oben.');
	await expect(page.locator('[data-testid="bundle-card"][data-state="decided"]').getByTestId('bundle-title')).toHaveText('3 Anhänge an „Startseite neu“ löschen');
	await shot('03-bestaetigt');

	await rest.getByTestId('bundle-reject').click();
	await expect(page.getByTestId('bundle-outcome').filter({ hasText: 'abgelehnt' })).toHaveText('2 abgelehnt. Es hat sich nichts geändert.');
	expect(await files()).toHaveLength(2);
	await shot('04-abgelehnt');
});

test('a decision that does not get through says so at the card and stays open; desktop', async () => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await mcp('delete_attachments', { attachmentIDs: attachments.slice(3), reason: 'Veraltet.' });
	await page.goto('/for-you');
	const card = page.getByTestId('bundle-card');
	await expect(card).toBeVisible();
	await page.route('**/v1/action-requests/decide', (route) => route.abort());
	await card.getByTestId('bundle-confirm').click();
	await expect(card.getByTestId('bundle-error')).toContainText('Deine Entscheidung ist nicht durchgegangen');
	await shot('05-fehler-desktop');
	await page.unroute('**/v1/action-requests/decide');
	await card.getByTestId('bundle-confirm').click();
	await expect(card.getByTestId('bundle-outcome')).toContainText('2 gelöscht');
	expect(await files()).toEqual([]);
});

test('many requests are few entries on a phone', async () => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 390, height: 844 });
	const project = (await (await page.request.get('/v1/projects')).json())[0];
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id ?? project.project?.id, title: 'Preisseite' } })).json();
	const many: string[] = [];
	for (let i = 1; i <= 42; i++) many.push(await upload(`preise-stand-${String(i).padStart(2, '0')}.png`, task.id, await picture(`Stand ${i}`, i * 31)));
	await mcp('delete_attachments', { attachmentIDs: many, reason: 'Alte Zwischenstände, der gültige hängt an der Karte.' });
	const more: string[] = [];
	for (const [i, name] of names.entries()) more.push(await upload(name, taskID, await picture(name.replace(/^startseite-|\.png$/g, ''), i * 67)));
	await mcp('delete_attachments', { attachmentIDs: more, reason: 'Durch neue Bilder ersetzt.' });
	// Card 5E80AD8D: a third card with 2 more; all 49 requests of one connection are ONE entry across the 3 cards.
	const third = await (await page.request.post('/v1/tasks', { ...json, data: { projectID: project.id ?? project.project?.id, title: 'Kontaktseite' } })).json();
	const last: string[] = [];
	for (const n of [1, 2]) last.push(await upload(`kontakt-alt-${n}.png`, third.id, await picture(`Kontakt ${n}`, n * 120)));
	await mcp('delete_attachments', { attachmentIDs: last, reason: 'Veraltet.' });
	await page.goto('/for-you');
	await expect(page.getByTestId('bundle-card')).toHaveCount(1);
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	const card = page.getByTestId('bundle-card');
	await expect(card.getByTestId('bundle-title')).toHaveText('49 Anhänge auf 3 Karten löschen');
	await expect(card.getByTestId('bundle-confirm')).toHaveText('49 löschen');
	await shot('00-fuer-dich-handy', true);
	await card.getByTestId('bundle-toggle').click();
	await card.getByTestId('bundle-list').scrollIntoViewIfNeeded();
	await expect(card.getByTestId('bundle-preview')).toHaveCount(49);
	await expect(card.getByTestId('bundle-entry-card').filter({ hasText: 'Kontaktseite' })).toHaveCount(2);
	await page.waitForTimeout(1500);
	await shot('00b-liste-49', true);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/for-you');
	await expect(page.getByTestId('bundle-card')).toHaveCount(1);
	await shot('00c-fuer-dich-desktop', true);
});

async function websiteProject(): Promise<string> {
	const first = (await (await page.request.get('/v1/projects')).json())[0];
	return first.id ?? first.project?.id;
}

// Card DCF70AB8: several bundles decided one tap after the other, without waiting, and what a server error looks like.
test('several bundles are decided right after one another, nothing fails', async () => {
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 390, height: 844 });
	const projectID = await websiteProject();
	// The earlier test left its bundles open.
	const open = (await (await page.request.get('/v1/action-requests?state=pending')).json()) as { id: string }[];
	if (open.length) await page.request.post('/v1/action-requests/decide', { ...json, data: { decision: 'reject', ids: open.map((r) => r.id) } });
	const cards: string[] = [];
	for (const title of ['Kontaktseite', 'Impressum', 'Blog']) {
		const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title } })).json();
		const ids: string[] = [];
		for (let i = 1; i <= 6; i++) ids.push(await upload(`${title.toLowerCase()}-${i}.png`, task.id, await picture(`${title} ${i}`, i * 41)));
		await mcp('delete_attachments', { attachmentIDs: ids, reason: 'Veraltet.' });
		cards.push(task.id);
	}
	await page.goto('/for-you');
	await expect(page.getByTestId('bundle-card')).toHaveCount(3);
	const statuses: number[] = [];
	page.on('response', (r) => {
		if (r.url().endsWith('/v1/action-requests/decide')) statuses.push(r.status());
	});
	const pending = page.locator('[data-testid="bundle-card"][data-state="pending"]');
	for (const title of ['Kontaktseite', 'Impressum']) await pending.filter({ hasText: title }).getByTestId('bundle-confirm').click();
	await pending.filter({ hasText: 'Blog' }).getByTestId('bundle-reject').click();
	await expect(page.getByTestId('bundle-outcome')).toHaveCount(3, { timeout: 60_000 });
	await expect(page.getByTestId('bundle-outcome').filter({ hasText: '6 gelöscht' })).toHaveCount(2);
	await expect(page.getByTestId('bundle-outcome').filter({ hasText: '6 abgelehnt' })).toHaveCount(1);
	await expect(page.getByTestId('bundle-error')).toHaveCount(0);
	expect(statuses).toEqual([200, 200, 200]);
	for (const [i, left] of [0, 0, 6].entries()) {
		const list = (await (await page.request.get(`/v1/tasks/${cards[i]}/attachments`)).json()) as unknown[];
		expect(list).toHaveLength(left);
	}
	await shot('06-mehrere-entschieden');
	await shot('06-mehrere-entschieden-desktop', false, true);
});

test('a server error is told in plain words and names what did run', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	const projectID = await websiteProject();
	const task = await (await page.request.post('/v1/tasks', { ...json, data: { projectID, title: 'Anfahrt' } })).json();
	const ids: string[] = [];
	for (let i = 1; i <= 3; i++) ids.push(await upload(`anfahrt-${i}.png`, task.id, await picture(`Anfahrt ${i}`, i * 53)));
	await mcp('delete_attachments', { attachmentIDs: ids, reason: 'Veraltet.' });
	await page.goto('/for-you');
	const card = page.locator('[data-testid="bundle-card"][data-state="pending"]').filter({ hasText: 'Anfahrt' });

	// The whole call fails before anything ran (the failure is injected; the state behind it is the real one).
	await page.route('**/v1/action-requests/decide', (route) => route.fulfill({ status: 500, json: { error: true, reason: 'Something went wrong.' } }));
	await card.getByTestId('bundle-confirm').click();
	await expect(card.getByTestId('bundle-error')).toHaveText(
		'Deine Entscheidung ist nicht durchgegangen: Auf dem Server ist etwas schiefgegangen. Nichts gelöscht, alle 3 sind noch offen. Tippe noch einmal auf „3 löschen“.'
	);
	await shot('07-serverfehler');
	await shot('07-serverfehler-desktop', false, true);

	// The whole call answers 500 after two of three really ran on the server: the card asks and names the numbers.
	await page.unroute('**/v1/action-requests/decide');
	await page.route('**/v1/action-requests/decide', async (route) => {
		const body = route.request().postDataJSON() as { decision: string; ids: string[] };
		await route.fetch({ postData: { decision: body.decision, ids: body.ids.slice(0, 2) } });
		await route.fulfill({ status: 500, json: { error: true, reason: 'Something went wrong.' } });
	});
	await card.getByTestId('bundle-confirm').click();
	const rest = page.locator('[data-testid="bundle-card"][data-state="pending"]').filter({ hasText: 'Anfahrt' });
	await expect(rest.getByTestId('bundle-note')).toHaveText(
		'2 gelöscht, 1 nicht ausgeführt: Der Server hatte dabei einen Fehler. Was noch offen ist, steht hier. Tippe noch einmal auf „1 löschen“.'
	);
	// The rest is the same bundle with its reason, not a single card of another kind.
	await expect(rest.getByTestId('bundle-title')).toHaveText('1 Anhang an „Anfahrt“ löschen');
	await expect(rest.getByTestId('bundle-reason')).toContainText('Veraltet.');
	await expect(rest.getByTestId('bundle-confirm')).toHaveText('1 löschen');
	await expect(page.getByTestId('confirm-card')).toHaveCount(0);
	expect((await (await page.request.get(`/v1/tasks/${task.id}/attachments`)).json()) as unknown[]).toHaveLength(1);
	await shot('08-teilerfolg');
	await shot('08-teilerfolg-desktop', false, true);

	await page.unroute('**/v1/action-requests/decide');
	await rest.getByTestId('bundle-confirm').click();
	await expect(page.getByTestId('bundle-outcome').filter({ hasText: '1 gelöscht' })).toBeVisible();
	await expect(page.getByTestId('bundle-note')).toHaveCount(0);
	expect((await (await page.request.get(`/v1/tasks/${task.id}/attachments`)).json()) as unknown[]).toHaveLength(0);
});
