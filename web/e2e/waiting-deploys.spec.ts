import { expect, test, type Page } from './support/systemprotokolle';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { signedInPage } from './support/session.js';
import { waitForStableVisuals } from './support/visuals';

// Card 6F74579B: waiting deploys in "Für dich", "Überblick" and "Jetzt", approved or rejected there, against a real SFTP server.
// Needs scripts/deploy-pwa-e2e.sh (fresh database, SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1); skipped without it.
// Screenshots (light and dark, 390 and 1280 px) go to E2E_SHOTS when set.
const SFTP_PORT = process.env.E2E_DEPLOY_SFTP_PORT;
const SHOTS = process.env.E2E_SHOTS;
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });
let page: Page;
/** Who asks for the deploys: a second person with the right to edit, so Lino decides about somebody else's request. */
let requester: Page;

const sh = (script: string) => execFileSync('docker', ['exec', 'todo-deploy-test-sftp', 'sh', '-c', script]).toString();
const onServer = (path: string) => sh(`cat "/home/deploy/${path}" 2>/dev/null || echo FEHLT`);

async function post<T>(url: string, data: unknown, as: Page = page): Promise<T> {
	const r = await as.request.post(url, { ...json, data: data as object });
	expect(r.ok(), `${url}: ${await r.text()}`).toBeTruthy();
	return (await r.json()) as T;
}

async function makeTarget(projectID: string, name: string, stage: 'test' | 'prod', folder: string) {
	sh(`rm -rf /home/deploy/${folder} && mkdir -p /home/deploy/${folder} && printf 'alt\\n' > /home/deploy/${folder}/about.php && chown -R "$(stat -c %u:%g /home/deploy/site)" /home/deploy/${folder}`);
	const t = await post<{ id: string }>(`/v1/projects/${projectID}/deploy-targets`, {
		name, stage, protocol: 'sftp', host: '127.0.0.1', port: Number(SFTP_PORT), basePath: folder, username: 'deploy', password: 'sftp-Geheim-41d9'
	});
	const offered = await post<{ offeredHostKey: { fingerprint: string } }>(`/v1/deploy-targets/${t.id}/test`, {});
	await post(`/v1/deploy-targets/${t.id}/host-key`, { fingerprint: offered.offeredHostKey.fingerprint });
	return t.id;
}

async function requestPlan(targetID: string, files: Record<string, string>, note: string, taskID?: string) {
	const manifest = Object.entries(files).map(([path, text]) => ({ path, size: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex'), content: Buffer.from(text).toString('base64') }));
	const made = await post<{ ok: boolean; plan: { id: string } }>(`/v1/deploy-targets/${targetID}/plans`, { files: manifest, note, ref: 'v1.4.0', ...(taskID ? { taskIDs: [taskID] } : {}) }, requester);
	expect(made.ok, JSON.stringify(made)).toBe(true);
	await post(`/v1/deploy-plans/${made.plan.id}/request`, {}, requester);
	return made.plan.id;
}

const planState = async (id: string) => ((await (await page.request.get(`/v1/deploy-plans/${id}`)).json()) as { state: string }).state;
const block = () => page.getByTestId('waiting-deploys');
const entry = (id: string) => block().locator(`[data-testid="waiting-deploy"][data-plan-id="${id}"]`);

async function theme(mode: 'light' | 'dark') {
	const current = (await (await page.request.get('/v1/me/preferences')).json()) as { appearance: Record<string, unknown> };
	const put = await page.request.put('/v1/me/preferences', { ...json, data: { version: 1, appearance: { ...current.appearance, colorScheme: mode } } });
	expect(put.status(), await put.text()).toBeLessThan(300);
	await page.emulateMedia({ colorScheme: mode });
	await page.evaluate((m) => localStorage.setItem('todo.theme', m), mode);
}

/** Pictures of the state on screen (nothing is reloaded), in both themes and both widths; the page never scrolls sideways. */
async function shots(name: string, show?: () => ReturnType<typeof entry>) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	const background: Record<string, string> = {};
	for (const [width, height] of [[1280, 900], [390, 844]] as const) {
		await page.setViewportSize({ width, height });
		for (const mode of ['light', 'dark'] as const) {
			// Stored preference first: otherwise the app puts the old theme back over the toggled class.
			await theme(mode);
			await waitForStableVisuals(page);
			await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode);
			await waitForStableVisuals(page);
			if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
			else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
			if (show) await show().evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await waitForStableVisuals(page);
			background[mode] = await page.evaluate(() => [document.documentElement, document.body].map((el) => getComputedStyle(el).backgroundColor).join(' '));
			if (mode === 'dark') expect(background.dark, `${name} ${width}px: dark theme not applied`).not.toBe(background.light);
			await page.screenshot({ path: `${SHOTS}/${name}-${width}-${mode === 'light' ? 'hell' : 'dunkel'}.png` });
			const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, inner: window.innerWidth }));
			expect(w.doc, `${name} ${width}px overflows`).toBeLessThanOrEqual(w.inner);
		}
	}
	await theme('light');
	await page.evaluate(() => document.documentElement.classList.remove('dark'));
	await page.setViewportSize({ width: 1280, height: 900 });
}

/** One picture per size and theme from two sets of shots taken at the same moment, captioned, so the difference is on one page. */
async function beside(name: string, parts: [caption: string, raw: string][]) {
	if (!SHOTS) return;
	const sheet = await page.context().newPage();
	for (const [width, mode] of [[1280, 'hell'], [1280, 'dunkel'], [390, 'hell'], [390, 'dunkel']] as const) {
		const stacked = width === 1280;
		const figures = parts.map(([caption, raw]) => `<figure><figcaption>${caption}</figcaption><img width="${width}" src="data:image/png;base64,${readFileSync(`${SHOTS}/${raw}-${width}-${mode}.png`).toString('base64')}"></figure>`);
		await sheet.setContent(`<style>body{margin:0;padding:16px;display:inline-flex;flex-direction:${stacked ? 'column' : 'row'};gap:24px;background:#6b7280}figure{margin:0;width:${width}px}figcaption{font:600 ${stacked ? 26 : 18}px/1.3 system-ui;color:#fff;min-height:${stacked ? 36 : 50}px}img{display:block}</style>${figures.join('')}`);
		await sheet.locator('body').screenshot({ path: `${SHOTS}/${name}-${width}-${mode}.png` });
		for (const [, raw] of parts) rmSync(`${SHOTS}/${raw}-${width}-${mode}.png`);
	}
	await sheet.close();
}

const ids = { project: '', task: '', about: '', test: '', prod: '', locked: '', testTarget: '', prodTarget: '', lockedTarget: '' };

/** The entry's card (title and way to it); `null` when the plan has none. */
const cardOf = (id: string) => entry(id).getByTestId('waiting-card');

/** At 390 px the page below the block still shows on the first screen, and no entry wraps its link onto a line of its own. */
async function phoneFirstScreen(where: string) {
	await page.setViewportSize({ width: 390, height: 844 });
	await waitForStableVisuals(page);
	const at = await block().evaluate((section) => {
		let el: Element = section;
		while (!el.nextElementSibling && el.parentElement) el = el.parentElement;
		const bar = document.querySelector('[data-testid="tab-attention"]')!.closest('nav')!.getBoundingClientRect().top;
		const rows = [...section.querySelectorAll('[data-testid="waiting-deploy"]')].map((li) => {
			const reject = li.querySelector('[data-testid="waiting-reject"]')!.getBoundingClientRect();
			const link = li.querySelector('[data-testid="waiting-plan-link"]')!.getBoundingClientRect();
			return Math.abs(link.top + link.height / 2 - (reject.top + reject.height / 2));
		});
		return { next: el.nextElementSibling!.getBoundingClientRect().top, bar, rows };
	});
	expect.soft(at.next, `${where}: content below the block on the first screen (tab bar at ${at.bar})`).toBeLessThanOrEqual(at.bar - 24);
	for (const off of at.rows) expect.soft(off, `${where}: link and buttons in one row`).toBeLessThan(8);
	await page.setViewportSize({ width: 1280, height: 900 });
}

test.beforeAll(async ({ browser }) => {
	if (!SFTP_PORT) return;
	page = await signedInPage(browser, 'Lino Beispiel');
	await page.setViewportSize({ width: 1280, height: 900 });
});
test.afterAll(async () => {
	await requester?.context().close();
	await page?.context().close();
});

test('a waiting deploy shows up in Für dich, Überblick and Jetzt and in the counters', async ({ browser }) => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh (real SFTP container, DEPLOY_ALLOW_PRIVATE_HOSTS=1)');
	test.setTimeout(180_000);
	ids.project = (await post<{ id: string }>('/v1/projects', { name: 'Kubus Website' })).id;
	ids.task = (await post<{ id: string }>('/v1/tasks', { projectID: ids.project, title: 'Kontaktformular online stellen' })).id;
	ids.about = (await post<{ id: string }>('/v1/tasks', { projectID: ids.project, title: 'Über-uns-Seite überarbeiten' })).id;
	await page.goto('/for-you');
	await expect(page.getByTestId('for-you')).toBeVisible();
	await expect(block()).toHaveCount(0);
	requester = await signedInPage(browser, 'Jonas Beispiel', (await post<{ token: string }>('/v1/invitations', {})).token);
	const requesterID = ((await (await requester.request.get('/v1/me')).json()) as { id: string }).id;
	const may = await page.request.put(`/v1/projects/${ids.project}/grants`, { ...json, data: { principalType: 'person', principalID: requesterID, role: 'edit' } });
	expect(may.ok(), await may.text()).toBeTruthy();

	ids.testTarget = await makeTarget(ids.project, 'WH26 Test', 'test', 'wh26-test');
	ids.prodTarget = await makeTarget(ids.project, 'WH26 Live', 'prod', 'wh26-live');
	ids.lockedTarget = await makeTarget(ids.project, 'WH26 Vorschau', 'test', 'wh26-vorschau');
	ids.locked = await requestPlan(ids.lockedTarget, { 'about.php': 'neue Fassung der Seite „Über uns“\n' }, 'Neue Texte für „Über uns“', ids.about);
	ids.prod = await requestPlan(ids.prodTarget, { 'kontakt.php': '<?php echo 1;\n', 'css/kontakt.css': 'form{}\n' }, 'Kontaktformular für die Live-Seite', ids.task);
	ids.test = await requestPlan(ids.testTarget, { 'kontakt.php': '<?php echo 1;\n', 'css/kontakt.css': 'form{}\n', 'danke.php': 'danke\n' }, 'Kontaktformular zum Ansehen', ids.task);

	// The open page learns of the new requests without a reload.
	await expect(block().getByTestId('waiting-deploy')).toHaveCount(3, { timeout: 30_000 });
	await expect(entry(ids.test).getByTestId('waiting-stage')).toHaveText('Test');
	await expect(entry(ids.test).getByTestId('waiting-counts')).toHaveText('3 Dateien hochladen');
	await expect(entry(ids.test).getByTestId('waiting-stand')).toContainText('v1.4.0');
	await expect(entry(ids.prod).getByTestId('waiting-stage')).toHaveText('Prod');
	await expect(entry(ids.locked).getByTestId('waiting-locked')).toBeVisible();
	await expect(entry(ids.locked).getByTestId('waiting-approve')).toHaveCount(0);
	await expect.soft(entry(ids.locked).getByTestId('waiting-locked')).toHaveText('Gesperrt: Server passt nicht zum Plan.', { timeout: 2000 });
	await expect.soft(entry(ids.locked).getByTestId('waiting-plan-link')).toHaveText('Im Plan prüfen', { timeout: 2000 });
	// Each entry names its card before anything is decided (abnahme f-e2a81ec2, Befund 2).
	await expect.soft(cardOf(ids.test)).toHaveText('Karte: „Kontaktformular online stellen“', { timeout: 2000 });
	await expect.soft(cardOf(ids.locked)).toHaveText('Karte: „Über-uns-Seite überarbeiten“', { timeout: 2000 });
	// Yellow and red are warnings: an ordinary test deploy has neither (Befund 7).
	await expect.soft(entry(ids.test)).not.toHaveClass(/border-(warning|destructive)/, { timeout: 2000 });
	await expect.soft(entry(ids.locked)).toHaveClass(/border-warning/, { timeout: 2000 });
	await expect.soft(entry(ids.prod)).toHaveClass(/border-destructive/, { timeout: 2000 });
	const row = page.getByTestId('project-item').filter({ hasText: 'Kubus Website' });
	await expect(row.locator('[data-part="deploy"]')).toContainText('3');
	expect.soft(await page.evaluate(() => document.activeElement?.closest('[data-testid="waiting-deploys"]') ?? null)).toBeNull();

	for (const [path, view, name] of [['/for-you', 'for-you', 'fuer-dich'], ['/now', 'now-view', 'jetzt']] as const) {
		await page.goto(path);
		await expect(page.getByTestId(view)).toBeVisible();
		await expect(block().getByTestId('waiting-deploy')).toHaveCount(3);
		// The block keeps its distance to whatever follows it.
		const gap = await block().evaluate((section) => {
			let at: Element = section;
			while (!at.nextElementSibling && at.parentElement) at = at.parentElement;
			return at.nextElementSibling!.getBoundingClientRect().top - section.getBoundingClientRect().bottom;
		});
		expect(gap, `${path}: nothing may touch the block`).toBeGreaterThanOrEqual(12);
		if (path !== '/for-you') await phoneFirstScreen(path);
		await shots(name);
	}

	// The card opens where one stands.
	await page.goto('/for-you');
	await cardOf(ids.locked).getByRole('button').click({ timeout: 2000 });
	await expect(page).toHaveURL(new RegExp(`card=task:${ids.about}`));
	await expect(page.getByRole('dialog').getByTestId('card-title')).toHaveValue('Über-uns-Seite überarbeiten');

	// "Zum Plan" shows exactly this plan.
	await page.goto('/for-you');
	await entry(ids.prod).getByTestId('waiting-plan-link').click();
	await expect(page.locator(`[data-testid="deploy-plan"][data-plan-id="${ids.prod}"]`)).toHaveAttribute('aria-current', 'true', { timeout: 30_000 });
	await shots('plan-aus-link', () => page.locator(`[data-testid="deploy-plan"][data-plan-id="${ids.prod}"]`));
});

test('approving a test deploy asks once and writes the files onto the server', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(120_000);
	await page.goto('/for-you');
	expect(onServer('wh26-test/kontakt.php')).toBe('FEHLT\n');
	await entry(ids.test).getByTestId('waiting-approve').click();
	await expect(entry(ids.test).getByTestId('waiting-summary')).toContainText('WH26 Test (Test)');
	await expect(entry(ids.test).getByTestId('waiting-summary')).toContainText('v1.4.0');
	await expect(entry(ids.test).getByTestId('waiting-summary')).toContainText('3 Dateien hochladen');
	await expect(entry(ids.test).getByTestId('waiting-summary')).toContainText('Jonas Beispiel');
	const summary = entry(ids.test).getByTestId('waiting-summary');
	await expect.soft(summary).toBeFocused({ timeout: 2000 });
	await summary.getByTestId('waiting-cancel').click();
	await expect.soft(entry(ids.test).getByTestId('waiting-approve')).toBeFocused({ timeout: 2000 });
	await entry(ids.test).getByTestId('waiting-approve').click();
	await shots('bestaetigen', () => entry(ids.test));
	expect(await planState(ids.test)).toBe('requested');
	// The answer is held back, so the running state can be looked at.
	let release!: () => void;
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/v1/deploy-plans/*/approve', async (route) => {
		await held;
		await route.continue();
	});
	await entry(ids.test).getByTestId('waiting-go').click();
	await expect(entry(ids.test).getByTestId('waiting-running')).toBeDisabled();
	await expect.soft(entry(ids.test)).toBeFocused({ timeout: 2000 });
	await shots('laeuft', () => entry(ids.test));
	release();
	await expect(entry(ids.test).getByTestId('waiting-result')).toHaveAttribute('data-result', 'done', { timeout: 60_000 });
	await expect(entry(ids.test).getByTestId('waiting-result')).toContainText('3 Dateien geschrieben.');
	await page.unroute('**/v1/deploy-plans/*/approve');
	await expect.soft(entry(ids.test)).toBeFocused({ timeout: 2000 });
	expect(onServer('wh26-test/kontakt.php')).toBe('<?php echo 1;\n');
	expect(onServer('wh26-test/danke.php')).toBe('danke\n');
	await shots('erfolg', () => entry(ids.test));
	await entry(ids.test).getByTestId('waiting-close').click();
	await expect(entry(ids.test)).toHaveCount(0);
});

test('a prod deploy asks a second time; cancelling changes nothing', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(120_000);
	await page.goto('/for-you');

	// Phone: "Ja, auf Prod deployen" can appear where the finger just pressed "Jetzt deployen". Whatever the layout: the second
	// click of a double click right on it, and a hurried single click, both reach nothing.
	await page.setViewportSize({ width: 390, height: 844 });
	let approvals = 0;
	const count = (r: { url(): string }) => void (r.url().endsWith(`/deploy-plans/${ids.prod}/approve`) && approvals++);
	page.on('request', count);
	const go = entry(ids.prod).getByTestId('waiting-go');
	const prodGo = entry(ids.prod).getByTestId('waiting-prod-go');
	for (const clickCount of [2, 1]) {
		await entry(ids.prod).getByTestId('waiting-approve').click();
		await go.click();
		await prodGo.scrollIntoViewIfNeeded();
		const at = (await prodGo.boundingBox())!;
		await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2, { clickCount });
		await page.waitForTimeout(1500);
		await expect(entry(ids.prod).getByTestId('waiting-prod')).toBeVisible();
		await entry(ids.prod).getByTestId('waiting-prod').getByTestId('waiting-cancel').click();
	}
	expect(approvals).toBe(0);
	expect(await planState(ids.prod)).toBe('requested');
	page.off('request', count);
	await page.setViewportSize({ width: 1280, height: 900 });

	await entry(ids.prod).getByTestId('waiting-approve').click();
	await entry(ids.prod).getByTestId('waiting-go').click();
	await expect(entry(ids.prod).getByTestId('waiting-prod')).toBeVisible();
	const prodCancel = entry(ids.prod).getByTestId('waiting-prod').getByTestId('waiting-cancel');
	await expect.soft(prodCancel).toBeFocused({ timeout: 2000 });
	await page.setViewportSize({ width: 320, height: 700 });
	await expect(entry(ids.prod).getByTestId('waiting-prod')).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth), '320 px with the prod question open').toBeLessThanOrEqual(320);
	await page.setViewportSize({ width: 1280, height: 900 });
	await prodCancel.click();
	await expect.soft(entry(ids.prod).getByTestId('waiting-approve')).toBeFocused({ timeout: 2000 });
	await entry(ids.prod).getByTestId('waiting-reject').click();
	await expect(entry(ids.prod).getByTestId('waiting-reason')).toBeVisible();
	await expect.soft(entry(ids.prod).getByTestId('waiting-reason')).toBeFocused({ timeout: 2000 });
	await entry(ids.prod).getByTestId('waiting-reject-form').getByTestId('waiting-cancel').click();
	await expect.soft(entry(ids.prod).getByTestId('waiting-reject')).toBeFocused({ timeout: 2000 });
	await entry(ids.prod).getByTestId('waiting-approve').click();
	await entry(ids.prod).getByTestId('waiting-go').click();
	await expect(prodGo).toBeEnabled();
	await shots('prod-rueckfrage', () => entry(ids.prod));
	await entry(ids.prod).getByTestId('waiting-prod').getByTestId('waiting-cancel').click();
	await expect(entry(ids.prod).getByTestId('waiting-approve')).toBeVisible();
	expect(await planState(ids.prod)).toBe('requested');
	expect(onServer('wh26-live/kontakt.php')).toBe('FEHLT\n');

	// The server changes after the request: the approval fails with the readable deploy text and stays visible.
	sh(`printf 'dazwischen\\n' > /home/deploy/wh26-live/kontakt.php && chown "$(stat -c %u:%g /home/deploy/site)" /home/deploy/wh26-live/kontakt.php`);
	await entry(ids.prod).getByTestId('waiting-approve').click();
	await entry(ids.prod).getByTestId('waiting-go').click();
	await entry(ids.prod).getByTestId('waiting-prod-go').click();
	await expect(entry(ids.prod).getByTestId('waiting-result')).toHaveAttribute('data-result', 'failed', { timeout: 60_000 });
	await expect(entry(ids.prod).getByTestId('waiting-result')).toContainText(/^Nicht deployed\. .*veraltet/);
	await expect.soft(entry(ids.prod).getByTestId('waiting-result')).not.toContainText('Beim Lesen', { timeout: 2000 });
	expect(onServer('wh26-live/kontakt.php')).toBe('dazwischen\n');
	// The way to a new plan (Befund 1): a plan from uploaded files can only be sent again by who asked for it.
	await expect.soft(entry(ids.prod).getByTestId('waiting-replan')).toContainText('Neuer Plan nötig: Bitte Jonas Beispiel darum, am besten an der Karte.', { timeout: 2000 });
	await shots('fehler', () => entry(ids.prod));
	await entry(ids.prod).getByTestId('waiting-replan-card').click({ timeout: 2000 });
	await expect(page).toHaveURL(new RegExp(`card=task:${ids.task}`));
	await expect(page.getByRole('dialog').getByTestId('card-title')).toHaveValue('Kontaktformular online stellen');
});

test('rejecting with a reason leaves a comment on the card and removes the entry', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(120_000);
	await page.goto('/for-you');
	await entry(ids.locked).getByTestId('waiting-reject').click();
	await expect.soft(entry(ids.locked).getByTestId('waiting-reason')).toBeFocused({ timeout: 2000 });
	await entry(ids.locked).getByTestId('waiting-reject-form').getByTestId('waiting-cancel').click();
	await expect.soft(entry(ids.locked).getByTestId('waiting-reject')).toBeFocused({ timeout: 2000 });
	await entry(ids.locked).getByTestId('waiting-reject').click();
	await entry(ids.locked).getByTestId('waiting-reason').fill('Die Texte auf „Über uns“ sind noch nicht freigegeben.');
	await shots('ablehnen', () => entry(ids.locked));
	await entry(ids.locked).getByTestId('waiting-reject-go').click();
	await expect(entry(ids.locked).getByTestId('waiting-result')).toHaveAttribute('data-result', 'done');
	await expect.soft(entry(ids.locked)).toBeFocused({ timeout: 2000 });
	await entry(ids.locked).getByTestId('waiting-close').click();
	await expect(entry(ids.locked)).toHaveCount(0);
	expect(await planState(ids.locked)).not.toBe('requested');
	const comments = (await (await page.request.get(`/v1/tasks/${ids.about}/comments`)).text());
	expect(comments).toContain('Deploy auf „WH26 Vorschau“ abgelehnt: Die Texte auf „Über uns“ sind noch nicht freigegeben.');
	await page.reload();
	await expect(entry(ids.locked)).toHaveCount(0);

	// A plan without a card: the entry shows the note instead, and there is nowhere to keep a reason.
	const bare = await requestPlan(ids.lockedTarget, { 'impressum.php': 'neu\n' }, 'Impressum mit neuer Anschrift');
	await expect(entry(bare)).toBeVisible({ timeout: 30_000 });
	await expect(entry(bare)).toContainText('Impressum mit neuer Anschrift');
	await expect(cardOf(bare)).toHaveCount(0);
	await entry(bare).getByTestId('waiting-reject').click();
	await expect(entry(bare).getByTestId('waiting-no-card')).toBeVisible();
	await expect.soft(entry(bare).getByTestId('waiting-reject-form').getByTestId('waiting-cancel')).toBeFocused({ timeout: 2000 });
	await entry(bare).getByTestId('waiting-reject-go').click();
	await expect(entry(bare).getByTestId('waiting-result')).toHaveAttribute('data-result', 'done');
	await entry(bare).getByTestId('waiting-close').click();
	await expect(entry(bare)).toHaveCount(0);
});

test('a failed GitHub plan leads to the Deploy tab of its target', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(120_000);
	const made = await requestPlan(ids.testTarget, { 'aktion.php': 'aktion\n' }, 'Aktionsseite');
	// Only the two facts this run cannot produce without a GitHub App are set here: the plan came from GitHub, and it is stale.
	await page.route('**/v1/command-center*', async (route) => {
		const response = await route.fetch();
		const body = (await response.json()) as { summary: { waitingDeploys?: { planID: string; refClaimed?: boolean; ref?: string }[] } };
		for (const d of body.summary.waitingDeploys ?? []) if (d.planID === made) Object.assign(d, { ref: 'main', refClaimed: false });
		await route.fulfill({ response, json: body });
	});
	await page.route(`**/v1/deploy-plans/${made}/approve`, (route) => route.fulfill({ status: 409, json: { error: true, reason: 'deploy_plan_stale' } }));
	await page.goto('/for-you');
	await entry(made).getByTestId('waiting-approve').click();
	await entry(made).getByTestId('waiting-go').click();
	await expect(entry(made).getByTestId('waiting-replan')).toContainText('Neuer Plan nötig: Im Deploy-Reiter neu vergleichen.', { timeout: 10_000 });
	await entry(made).getByTestId('waiting-replan-tab').click();
	await expect(page).toHaveURL(new RegExp(`/project/${ids.project}/deploy\\?target=${ids.testTarget}$`));
	await expect(page.getByTestId('deploy-tab').getByRole('button', { name: 'WH26 Test · Test' })).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
	await page.unroute('**/v1/command-center*');
	await page.unroute(`**/v1/deploy-plans/${made}/approve`);
	await page.request.post(`/v1/deploy-plans/${made}/reject`, { ...json, data: {} });
});

/** Opens "Für dich" and waits for the counters: only then does an absent block say something. Returns the plans the server offers. */
async function forYou(p: Page) {
	const loaded = p.waitForResponse((r) => r.url().includes('/v1/command-center') && r.ok());
	await p.goto('/for-you');
	const body = (await (await loaded).json()) as { summary: { waitingDeploys?: { planID: string }[] } };
	await expect(p.getByTestId('for-you')).toBeVisible();
	await expect(p.getByTestId('project-item').filter({ hasText: 'Kubus Website' })).toBeAttached();
	await waitForStableVisuals(p);
	return (body.summary.waitingDeploys ?? []).map((d) => d.planID);
}

async function nothingWaits(p: Page) {
	await expect(p.getByTestId('waiting-deploys')).toHaveCount(0);
	// Sidebar, project rows and phone tab bar: no counter at all (these accounts have nothing else waiting).
	await expect(p.getByTestId('nav-mark-forYou')).toHaveCount(0);
	await expect(p.getByTestId('tab-attention')).toHaveCount(0);
	await expect(p.locator('[data-part="deploy"]')).toHaveCount(0);
}

test('leer: after every waiting deploy is decided and closed, block and counters are gone', async () => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(120_000);
	// The prod approval failed above; if the plan still waits, it is rejected here.
	if ((await planState(ids.prod)) === 'requested') {
		await forYou(page);
		await entry(ids.prod).getByTestId('waiting-reject').click();
		await entry(ids.prod).getByTestId('waiting-reject-go').click();
		await expect(entry(ids.prod).getByTestId('waiting-result')).toHaveAttribute('data-result', 'done');
		await entry(ids.prod).getByTestId('waiting-close').click();
		await expect(block()).toHaveCount(0);
	}
	expect(await forYou(page)).toEqual([]);
	await nothingWaits(page);
	await shots('leer');
});

test('ohne-recht: a member who may only read sees no waiting deploy', async ({ browser }) => {
	test.skip(!SFTP_PORT, 'needs scripts/deploy-pwa-e2e.sh');
	test.setTimeout(180_000);
	const invite = (await post<{ token: string }>('/v1/invitations', {})).token;
	const viewer = await signedInPage(browser, 'Vera Leserin', invite);
	const owner = page;
	try {
		await viewer.setViewportSize({ width: 1280, height: 900 });
		const viewerID = ((await (await viewer.request.get('/v1/me')).json()) as { id: string }).id;
		const granted = await page.request.put(`/v1/projects/${ids.project}/grants`, { ...json, data: { principalType: 'person', principalID: viewerID, role: 'read' } });
		expect(granted.ok(), await granted.text()).toBeTruthy();
		const waiting = await requestPlan(ids.testTarget, { 'neu.php': 'neu\n' }, 'Wartet auf Bestätigung', ids.task);

		// Control: the deploy does wait, and whoever may deploy sees it.
		expect(await forYou(owner)).toEqual([waiting]);
		await expect(entry(waiting)).toBeVisible();

		expect(await forYou(viewer)).toEqual([]);
		await nothingWaits(viewer);
		// Both at the same moment: the deploy waits for Lino, the reader sees nothing of it (abnahme f-e2a81ec2, Befund 3).
		await shots('roh-darf');
		page = viewer;
		await shots('roh-liest');
		page = owner;
		await beside('ohne-recht', [['Lino Beispiel (darf deployen): ein Deploy wartet', 'roh-darf'], ['Vera Leserin (nur Lesen), im selben Moment: kein Deploy und kein Deploy-Zähler', 'roh-liest']]);
	} finally {
		page = owner;
		await viewer.context().close();
	}
});
