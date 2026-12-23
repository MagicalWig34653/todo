import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devices, expect, test, type Page } from './support/systemprotokolle';
import { installMocks, setMocks } from './support/fetchMock.js';
import { signedInPage } from './support/session.js';
import { waitForStableVisuals } from './support/visuals';

// Card 0127E0DD (Lino 5.12.): some cards made the PWA on the phone far too wide, the page scrolled sideways. The card here
// carries what real deploy and agent cards carry: long URLs, commit titles, file paths without spaces, code blocks with
// long lines, a Markdown table and long option texts; the second card is the real card from the
// report, anonymised raw text in fixtures/wide-card-c13c4a58.json. At 375 px on an emulated iPhone no view may scroll sideways and
// nothing may stick out or be cut off. Runs in Chromium and WebKit (`--project=webkit`).
// Needs a fresh backend database (bootstrap happens here). Run on its own:
//   scripts/web-check.sh mobile-wide-card      (SHOTS_DIR=<dir> keeps the screenshots)
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), 'mobile-wide-card');
const json = { headers: { 'Content-Type': 'application/json' } };
test.describe.configure({ mode: 'serial' });

let page: Page;
const ids = { project: '', task: '', real: '', target: '' };
const REAL = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/wide-card-c13c4a58.json'), 'utf8')) as {
	title: string; description: string; comments: string[]; notes: string[]; review: string; attachments: string[];
};

const URL = 'https://github.com/example-org/kunden-website/actions/runs/19876543210/job/56789012345?pr=142&check_suite_focus=true';
const PATH = 'web/src/lib/components/deploy/DeployPartialUploadDialogWithVeryLongComponentName.svelte';
const COMMIT = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0';
const TITLE = `Deploy-Notizen: ${PATH} hochgeladen (${COMMIT})`;
const CODE_LINE = `rsync -avz --delete --exclude=node_modules ./build/ deploy@kunde.example.org:/var/www/kunden-website/releases/2026-12-05T11-35-42Z/public_html/`;
// Lino (Frage 1C9CF90B): „Lange Zeilen ohne Leerzeichen wurden nicht umbrochen“. Hash and file name without any break
// opportunity (no space, hyphen, slash or question mark), as agents paste them.
const NOBREAK = `pruefsumme_sha256_${'9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08'.repeat(2)}_kontaktformular_terminbuchung.min.js`;
const DESCRIPTION = [
	NOBREAK,
	'',
	`- ${NOBREAK}`,
	'',
	`Deploy nach ${URL}`,
	'',
	`- Commit ${COMMIT}: fix(deploy): Teil-Upload überspringt unveränderte Dateien in ${PATH}`,
	`- Geänderte Dateien: ${PATH},${PATH.replace('web/', 'Sources/')},public/assets/images/hero-background-2560x1440.webp`,
	'',
	'```',
	CODE_LINE,
	'docker service update --image ghcr.io/example-org/kunden-website:a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0 kunde_web',
	'```',
	'',
	'| Datei | Größe | Prüfsumme |',
	'|---|---|---|',
	`| ${PATH} | 12345 | sha256:${'f'.repeat(64)} |`
].join('\n');

async function call<T = { id: string }>(method: 'post' | 'put', path: string, data: unknown): Promise<T> {
	const r = await page.request[method](path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json().catch(() => ({}))) as T;
}

test.beforeAll(async ({ browser }) => {
	mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Breite Karte');
	ids.project = (await call('post', '/v1/projects', { name: `Kunden-Website ${'Deploy'.repeat(1)}` })).id;
	ids.task = (await call('post', '/v1/tasks', { projectID: ids.project, title: TITLE, description: DESCRIPTION })).id;
	await call('post', `/v1/tasks/${ids.task}/progress-notes`, { note: `Hochgeladen: ${PATH}, ${PATH}. Lauf ${URL}`, percent: 60 });
	await call('post', `/v1/tasks/${ids.task}/progress-notes`, { note: `\`\`\`\n${CODE_LINE}\n\`\`\``, percent: 70 });
	await call('post', `/v1/tasks/${ids.task}/comments`, { body: `Siehe ${URL} und ${PATH}` });
	await call('post', `/v1/tasks/${ids.task}/comments`, { body: NOBREAK });
	await call('post', `/v1/tasks/${ids.task}/progress-notes`, { note: `Hochgeladen ${NOBREAK}`, percent: 80 });
	await call('post', `/v1/tasks/${ids.task}/acceptance-criteria`, { text: NOBREAK });
	await call('post', `/v1/tasks/${ids.task}/acceptance-criteria`, { text: `Datei ${PATH} liegt auf dem Server` });
	const sub = await call('post', '/v1/tasks', { projectID: ids.project, title: `Teilaufgabe ${NOBREAK}` });
	await call('put', `/v1/tasks/${sub.id}/structure`, { parentTaskID: ids.task });
	const question = await call('post', `/v1/tasks/${ids.task}/questions`, { prompt: `Welche Variante für ${PATH}?`, options: [PATH, URL, NOBREAK], blocking: false });
	await call('post', `/v1/tasks/${ids.task}/comments`, { body: `Frage-Chat ${NOBREAK}`, questionID: question.id });
	await call('post', `/v1/tasks/${ids.task}/questions`, { prompt: `Passt ${NOBREAK}?`, options: ['Ja', 'Nein'], blocking: false });
	const label = await call('post', '/v1/labels', { name: NOBREAK.slice(0, 60) });
	await page.request.put(`/v1/tasks/${ids.task}/labels/${label.id}`, json);
	await call('post', `/v1/projects/${ids.project}/comments`, { body: `Projekt ${NOBREAK}` });
	await call('post', '/v1/tasks', { projectID: ids.project, title: NOBREAK, description: NOBREAK });
	// A wide screenshot with a long file name, as agents attach them.
	await upload(ids.task, `screenshot-${PATH.replaceAll('/', '-')}-vorher-nachher.png`, 1600);
	const review = await call('post', `/v1/tasks/${ids.task}/review`, { summary: `Deploy fertig: ${URL}\n- Neu: ${PATH}\n- Commit ${COMMIT}\n- ${NOBREAK}`, agentName: 'Claude Code' });
	await call('post', `/v1/tasks/${ids.task}/comments`, { body: `Review-Chat ${NOBREAK}`, reviewID: review.id });
	await call('post', `/v1/tasks/${ids.task}/comments`, { body: `Inline \`${NOBREAK}\` im Code` });

	// The real card from Lino's report, raw text as stored (fixture): description, comments, 11 progress notes, a review
	// with six screenshots (955, 390 and 1280 px wide) attached.
	const customer = (await call('post', '/v1/projects', { name: 'Kunden-Website' })).id;
	ids.real = (await call('post', '/v1/tasks', { projectID: customer, title: REAL.title, description: REAL.description })).id;
	for (const body of REAL.comments) await call('post', `/v1/tasks/${ids.real}/comments`, { body });
	for (const note of REAL.notes) await call('post', `/v1/tasks/${ids.real}/progress-notes`, { note });
	const attachmentIDs: string[] = [];
	for (const name of REAL.attachments) attachmentIDs.push(await upload(ids.real, name.replace(/\.webp$/, '.png'), Number(/-(\d+)\./.exec(name)![1])));
	await call('post', `/v1/tasks/${ids.real}/review`, { summary: REAL.review, agentName: 'Claude Code', attachmentIDs });

	// A deploy target, so the Deploy tab of the same project shows (GitHub and server answers are mocked below).
	ids.target = (await call('post', `/v1/projects/${ids.project}/deploy-targets`, {
		name: 'Kunden-Website Testserver', stage: 'test', protocol: 'sftp', host: '203.0.113.10', basePath: 'site', username: 'deploy', password: 'breite-Karte-4711', healthURL: 'https://test.example.org/'
	})).id;

	// Look at it like on Lino's iPhone: phone emulation (375 px, touch, mobile viewport), signed in with the same session.
	const { defaultBrowserType: _, ...phone } = devices['iPhone 13 Mini'];
	const { baseURL, ignoreHTTPSErrors } = test.info().project.use;
	const storageState = await page.context().storageState();
	await page.context().close();
	page = await (await browser.newContext({ ...phone, baseURL, ignoreHTTPSErrors, storageState })).newPage();
	await installMocks(page);
});

/** Uploads a screenshot of the app taken `width` px wide as an image attachment of the task. */
async function upload(taskID: string, filename: string, width: number): Promise<string> {
	await page.setViewportSize({ width, height: 600 });
	await page.goto('/for-you');
	const bytes = await page.screenshot();
	const cap = await call<{ attachmentID: string; uploadURL: string; token: string }>('post', '/v1/attachments/begin', {
		taskID, filename, role: 'result', mediaType: 'image/png', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${cap.token}` }, data: bytes });
	expect(put.status(), 'upload').toBe(204);
	await call('post', `/v1/attachments/${cap.attachmentID}/complete`, {});
	return cap.attachmentID;
}
test.afterAll(async () => {
	await page?.context().close();
});

/**
 * Measures one view the way it scrolls on the phone: the page, and every wide scroll box (the card window scrolls in its
 * own box, so a too wide card moves inside it, not the page). Everything is scrolled once from top to bottom first, so
 * lazy images and content further down count too. Sideways strips meant to scroll (code blocks, tab bar, thumbnail strip,
 * board lanes) are fine; a wide box that scrolls or cuts its content sideways is not. Logs the measurement per view.
 */
async function expectNoSidewaysScroll(where: string) {
	page.removeAllListeners('console');
	page.on('console', (m) => m.text().startsWith('DIAG') && console.log(m.text()));
	await page.evaluate(async (where) => {
		const boxes = [document.scrollingElement!, ...document.querySelectorAll('body *')].filter((el) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY) || el === document.scrollingElement);
		console.log('DIAG', where, 'boxes', boxes.map((b) => `${b.tagName}[${b.getAttribute('data-testid')}] ${b.scrollHeight}/${b.clientHeight}`).join(' '));
		for (const [i, box] of boxes.entries()) {
			const t = performance.now();
			let steps = 0;
			for (let y = 0; y <= box.scrollHeight && steps < 200; y += 400, steps++) {
				box.scrollTop = y;
				await new Promise((r) => requestAnimationFrame(() => r(null)));
			}
			console.log('DIAG box', i, 'steps', steps, 'height', box.scrollHeight, 'ms', Math.round(performance.now() - t));
		}
		const pending = [...document.images].filter((img) => !img.complete);
		console.log('DIAG pending', pending.length, pending.map((img) => `${img.loading} ${img.src.slice(0, 90)} ${JSON.stringify(img.getBoundingClientRect())} in ${img.closest('[data-testid]')?.getAttribute('data-testid')} dialog=${!!img.closest('[role=dialog]')}`).join(' | '));
		await Promise.all(pending.map((img) => new Promise((r) => { img.onload = img.onerror = r; setTimeout(r, 5000); })));
		console.log('DIAG still', pending.filter((img) => !img.complete).length);
		for (const box of boxes) box.scrollTop = 0;
	}, where);
	const m = await page.evaluate(() => {
		const doc = document.documentElement;
		const width = doc.clientWidth;
		const name = (el: Element) => `${el.tagName} [${el.getAttribute('data-testid') ?? ''}] ${String(el.getAttribute('class')).slice(0, 60)}`;
		const meant = (el: Element) => el.matches('pre, [role=tablist], [data-testid=board], [data-testid=cc-board], [data-testid=card-gallery] *');
		const held = (el: Element) => {
			for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
				if (p.classList.contains('truncate')) return true;
				if (/auto|scroll/.test(getComputedStyle(p).overflowX) && meant(p)) return true;
			}
			return false;
		};
		const all = [...document.querySelectorAll('body *')];
		const wide = all
			.filter((el) => {
				const r = el.getBoundingClientRect();
				return r.width > 0 && r.height > 0 && r.right > width + 0.5 && !held(el);
			})
			.map((el) => `${name(el)} → ${Math.round(el.getBoundingClientRect().right)}`);
		const boxes = all
			.filter((el) => {
				const st = getComputedStyle(el);
				if (!/auto|scroll|hidden|clip/.test(st.overflowX) || el.scrollWidth <= el.clientWidth + 1 || meant(el)) return false;
				if (st.textOverflow === 'ellipsis' || st.webkitLineClamp !== 'none' && st.webkitLineClamp !== '') return false;
				return el.clientWidth > width * 0.6 || (el.textContent ?? '').includes('kontaktformular_terminbuchung');
			})
			.map((el) => `${name(el)} +${el.scrollWidth - el.clientWidth}`);
		// A select shows its chosen option in its own box; if that text is wider than the box, it is cut off.
		const ctx = document.createElement('canvas').getContext('2d')!;
		const clipped = [...document.querySelectorAll('select')]
			.filter((el) => {
				const r = el.getBoundingClientRect();
				if (!r.width || !r.height) return false;
				const st = getComputedStyle(el);
				ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
				const text = el.selectedOptions[0]?.text ?? '';
				return ctx.measureText(text).width > el.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + 1;
			})
			.map((el) => `SELECT ${el.getAttribute('aria-label') ?? ''}: „${el.selectedOptions[0]?.text}“ ${getComputedStyle(el).fontSize} in ${el.clientWidth} px`);
		// Lino 5.12.: "Lange Zeilen ohne Leerzeichen wurden nicht umbrochen." A line of text that runs past the right edge of
		// any box around it (up to the nearest sideways scroller) was not wrapped, even when a clipping box or a sideways
		// board lane hides it from the page width. Cut with "…" or line-clamp on purpose is not counted.
		const unwrapped: string[] = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const text = n.textContent ?? '';
			if (!/\S{25,}/.test(text) || !n.parentElement || n.parentElement.closest('pre, script, style, [aria-hidden=true]')) continue;
			const range = document.createRange();
			range.selectNodeContents(n);
			const right = Math.max(0, ...[...range.getClientRects()].map((r) => r.right));
			if (!right) continue;
			for (let a: Element | null = n.parentElement; a && a !== document.documentElement; a = a.parentElement) {
				const st = getComputedStyle(a);
				const box = a.getBoundingClientRect();
				const cut = st.textOverflow === 'ellipsis' || st.webkitLineClamp !== 'none' && st.webkitLineClamp !== '' || a.classList.contains('truncate');
				if (cut) break;
				// Inside a sideways scroller (board lanes) text further right is reached by scrolling; only boxes up to it count.
				if (/auto|scroll/.test(st.overflowX) && meant(a)) break;
				// 2 px: with whitespace-pre-wrap a space at the line end hangs past the edge by about 1 px, invisible.
				if (box.width > 0 && right > box.right + 2) {
					unwrapped.push(`${name(a)} „${text.trim().slice(0, 40)}…“ +${Math.round(right - box.right)}`);
					break;
				}
				if (/auto|scroll/.test(st.overflowX)) break;
			}
		}
		const widest = all.reduce<Element | null>((a, el) => (!a || el.scrollWidth > a.scrollWidth ? el : a), null);
		return { width, scrollWidth: doc.scrollWidth, page: doc.scrollWidth - width, body: document.body.scrollWidth - width, wide: wide.slice(0, 6), boxes, clipped, unwrapped, widest: widest ? `${name(widest)} scrollWidth ${widest.scrollWidth}` : '' };
	});
	console.log(`MESSUNG ${where}: scrollWidth ${m.scrollWidth} / clientWidth ${m.width}; breitester Inhalt: ${m.widest}; Boxen: ${m.boxes.join(' | ') || 'keine'}; abgeschnittene Auswahl: ${m.clipped.slice(0, 3).join(' | ') || 'keine'}; nicht umbrochen: ${m.unwrapped.length} ${m.unwrapped.slice(0, 4).join(' | ')}`);
	expect.soft(m.page, `${where}: page scrolls sideways; wide: ${m.wide.join(' | ')}`).toBeLessThanOrEqual(0);
	expect.soft(m.body, `${where}: body scrolls sideways`).toBeLessThanOrEqual(0);
	expect.soft(m.wide, `${where}: elements beyond the right edge`).toEqual([]);
	expect.soft(m.clipped, `${where}: select text cut off`).toEqual([]);
	expect.soft(m.boxes, `${where}: wide content boxes scroll or cut sideways`).toEqual([]);
	expect.soft(m.unwrapped, `${where}: long strings run past their box instead of wrapping`).toEqual([]);
}

/**
 * iOS Safari zooms into a text field whose font is smaller than 16 px as soon as it is tapped, and stays zoomed: the page
 * is then wider than the screen and moves sideways. Every visible text field must therefore have at least 16 px on phones.
 */
async function expectNoZoomingFields(where: string) {
	const small = await page.evaluate(() =>
		[...document.querySelectorAll('input, textarea, select, [contenteditable=true]')]
			.filter((el) => {
				const type = (el as HTMLInputElement).type;
				if (el.tagName === 'INPUT' && ['checkbox', 'radio', 'file', 'hidden', 'range', 'button', 'submit', 'color'].includes(type)) return false;
				const r = el.getBoundingClientRect();
				return r.width > 0 && r.height > 0 && parseFloat(getComputedStyle(el).fontSize) < 16;
			})
			.map((el) => `${el.tagName} ${el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? ''} ${getComputedStyle(el).fontSize}`)
	);
	console.log(`MESSUNG ${where}: Eingabefelder unter 16 px: ${small.length ? small.join(' | ') : 'keine'}`);
	expect.soft(small, `${where}: text fields below 16 px make iOS zoom in`).toEqual([]);
}

const shot = async (name: string, scheme: string) => {
	await waitForStableVisuals(page);
	await page.screenshot({ path: join(SHOTS, `${name}-375-${scheme === 'light' ? 'hell' : 'dunkel'}.png`) });
};

for (const scheme of ['light', 'dark'] as const) {
	for (const card of ['nachbau', 'c13c4a58'] as const) {
		test(`375 px ${scheme}: card window of ${card}, all tabs`, async () => {
			// Three page loads, each scrolled through together with "Für dich" behind the window: 21 s in WebKit before the redesign of that page.
			test.slow();
			const id = card === 'nachbau' ? ids.task : ids.real;
			await page.setViewportSize({ width: 375, height: 812 });
			await page.emulateMedia({ colorScheme: scheme });
			await page.goto(`/for-you?card=task:${id}`);
			await expect(page.getByTestId('card-dialog')).toBeVisible();
			await expect(page.getByTestId('card-description')).toContainText(card === 'nachbau' ? 'Prüfsumme' : 'Altstand');
			await shot(`${card}-uebersicht`, scheme);
			await expectNoSidewaysScroll(`${card} overview`);
			await page.goto(`/for-you?card=task:${id}&tab=history`);
			await expect(page.getByTestId('card-dialog')).toBeVisible();
			await expect(page.getByTestId('card-dialog')).toContainText(card === 'nachbau' ? 'rsync' : '1E6BBCD0');
			await shot(`${card}-verlauf`, scheme);
			await expectNoSidewaysScroll(`${card} history`);
			await page.goto(`/for-you?card=task:${id}&tab=tech`);
			await expect(page.getByTestId('card-dialog')).toBeVisible();
			await expectNoSidewaysScroll(`${card} tech`);
		});
	}

	test(`375 px ${scheme}: lists that show the wide card`, async () => {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/for-you');
		await expect(page.getByText(/Deploy fertig/).first()).toBeVisible();
		await shot('fuer-dich', scheme);
		await expectNoSidewaysScroll('for you');
		for (const [path, name] of [['/', 'home'], ['/now', 'now'], ['/activity', 'activity'], [`/search?q=${NOBREAK.slice(0, 30)}`, 'search']]) {
			await page.goto(path);
			await expect(page.locator('main')).toBeVisible();
			if (name === 'home') await expect(page.getByTestId('dashboard')).toBeVisible();
			else if (name === 'now') await expect(page.getByTestId('now-asof')).toBeVisible();
			else if (name === 'activity') await expect(page.getByTestId('feed-item').first()).toBeVisible();
			else await expect(page.getByTestId('label-item').filter({ hasText: NOBREAK.slice(0, 60) })).toBeVisible();
			await shot(name, scheme);
			await expectNoSidewaysScroll(name);
		}
		await page.goto(`/project/${ids.project}`);
		await expect(page.getByText(/Deploy-Notizen/).first()).toBeVisible();
		await shot('projekt-liste', scheme);
		await expectNoSidewaysScroll('project list');
		await page.goto(`/project/${ids.project}/board`);
		await expect(page.getByTestId('board')).toBeVisible({ timeout: 20_000 });
		await shot('projekt-board', scheme);
		await expectNoSidewaysScroll('project board');
	});

	test(`375 px ${scheme}: Deploy view with 335 files, a long diff line and a 335-file plan`, async () => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 375, height: 812 });
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto(`/project/${ids.project}/deploy`);
		await setMocks(page, deployMocks());
		await page.reload();
		const view = page.getByTestId('deploy-tab');
		await expect(view.getByTestId('deploy-sync-file').first()).toBeVisible({ timeout: 20_000 });
		await shot('deploy-vergleich', scheme);
		await expectNoSidewaysScroll('deploy comparison, 335 files');

		await view.getByTestId('deploy-sync-open').first().click();
		await expect(view.getByTestId('deploy-diff')).toBeVisible();
		await shot('deploy-diff', scheme);
		await expectNoSidewaysScroll('deploy diff, minified line');

		await page.reload();
		await view.getByTestId('deploy-pending').getByRole('button', { name: 'Vorschlag prüfen' }).click();
		await expect(view.getByTestId('deploy-approval')).toContainText(DEPLOY_FILES[334].serverPath);
		await shot('deploy-freigabe', scheme);
		await expectNoSidewaysScroll('deploy approval, 335 files');

		await page.reload();
		await view.getByRole('button', { name: 'Verlauf', exact: true }).click();
		const plans = view.getByTestId('deploy-plans');
		await plans.getByText('Dateien (335)').click();
		await expect(plans.getByTestId('deploy-plan-file')).toHaveCount(335);
		await shot('deploy-plan', scheme);
		await expectNoSidewaysScroll('deploy plan history, 335 files');
	});
}

test('375 px: every text field has at least 16 px, so iOS does not zoom in and push the page sideways', async () => {
	await page.setViewportSize({ width: 375, height: 812 });
	const dialog = page.getByTestId('card-dialog');
	for (const tab of ['overview', 'history', 'tech']) {
		await page.goto(`/for-you?card=task:${ids.task}&tab=${tab}`);
		await expect(dialog.getByTestId('card-title')).toHaveValue(TITLE);
		switch (tab) {
			case 'overview':
				await expect(dialog.getByRole('textbox', { name: 'Deine Antwort' }).first()).toBeVisible();
				await expect(dialog.getByTestId('attachments-list')).toBeVisible();
				break;
			case 'history':
				await expect(dialog.getByTestId('activity').first()).toBeVisible();
				break;
			case 'tech':
				await expect(dialog.getByTestId('card-live-section')).toBeVisible();
				break;
		}
		await waitForStableVisuals(page);
		await expectNoZoomingFields(`card window ${tab}`);
	}
	await page.goto('/for-you');
	await expect(page.getByText(/Deploy fertig/).first()).toBeVisible();
	await expectNoZoomingFields('for you');
	await page.goto(`/project/${ids.project}`);
	await expect(page.getByText(/Deploy-Notizen/).first()).toBeVisible();
	await expectNoZoomingFields('project list');
	await page.goto(`/project/${ids.project}/deploy`);
	await setMocks(page, deployMocks());
	await page.reload();
	await expect(page.getByTestId('deploy-sync-file').first()).toBeVisible({ timeout: 20_000 });
	await expectNoZoomingFields('deploy comparison');
});

// Evidence pictures only (ZOOM_SHOTS=<dir>): the answer field of the card window, tapped, at 375 px. iOS zooms by 16 px /
// field size (14 px: 1.14×) and then shows only the red frame; the rest of the page is reached by wiping sideways.
test('375 px pictures: what iOS shows after tapping the answer field', async () => {
	const directory = process.env.ZOOM_SHOTS;
	test.skip(!directory, 'evidence run only');
	mkdirSync(directory!, { recursive: true });
	for (const scheme of ['light', 'dark'] as const) {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.goto(`/for-you?card=task:${ids.task}`);
		const field = page.getByTestId('card-dialog').getByRole('textbox', { name: 'Deine Antwort' }).first();
		await field.scrollIntoViewIfNeeded();
		await field.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await field.focus();
		const size = await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
		const zoom = Math.max(1, 16 / size);
		await field.evaluate((el, { z, size }) => {
			const r = el.getBoundingClientRect();
			const w = 375 / z;
			const h = 812 / z;
			const frame = document.createElement('div');
			frame.setAttribute('aria-hidden', 'true');
			const top = Math.max(0, Math.min(812 - h, r.top + r.height / 2 - h / 2));
			const left = Math.max(0, Math.min(375 - w, r.left - 8));
			frame.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${left}px;top:${top}px;width:${w}px;height:${h}px;outline:3px solid #dc2626;outline-offset:-3px;box-shadow:0 0 0 9999px rgba(0,0,0,${z > 1 ? 0.45 : 0})`;
			const label = document.createElement('div');
			label.style.cssText = 'position:fixed;z-index:2147483647;left:8px;right:8px;bottom:8px;padding:6px 8px;border-radius:8px;background:#111;color:#fff;font:600 13px/1.35 system-ui';
			label.textContent = z > 1
				? `Antwortfeld ${size} px: iOS zoomt beim Antippen ${z.toFixed(2).replace('.', ',')}× – sichtbar bleibt nur der rote Rahmen, der Rest verlangt seitliches Wischen.`
				: `Antwortfeld ${size} px: kein Zoom beim Antippen, die ganze Breite bleibt sichtbar.`;
			document.body.append(frame, label);
		}, { z: zoom, size });
		await waitForStableVisuals(page);
		await page.screenshot({ path: join(directory!, `antwortfeld-zoom-375-${scheme === 'light' ? 'hell' : 'dunkel'}.png`) });
	}
});

// Evidence pictures only (ZOOM_SHOTS=<dir>): each place that shows the string without break points, scrolled into view and
// framed, with the measured page width written on the picture.
test('375 px pictures: long strings without break points wrap', async () => {
	const directory = process.env.ZOOM_SHOTS;
	test.skip(!directory, 'evidence run only');
	mkdirSync(directory!, { recursive: true });
	const places: [string, string, (p: Page) => ReturnType<Page['locator']>][] = [
		['beschreibung', `/for-you?card=task:${ids.task}`, (p) => p.getByTestId('card-description').locator('p', { hasText: 'kontaktformular_terminbuchung' }).first()],
		['notiz', `/for-you?card=task:${ids.task}&tab=history`, (p) => p.getByTestId('card-dialog').getByText(`Hochgeladen ${NOBREAK}`).first()],
		['review', `/for-you?card=task:${ids.task}&tab=history`, (p) => p.getByTestId('card-dialog').getByText(NOBREAK, { exact: true }).first()],
		['update', '/for-you', (p) => p.getByText(`Hochgeladen ${NOBREAK}`).first()],
		['label-suche', '/search', (p) => p.getByTestId('label-item').filter({ hasText: 'pruefsumme' }).first()],
		['label-board', `/project/${ids.project}/board`, (p) => p.getByTestId('card-label').filter({ hasText: 'pruefsumme' }).first()]
	];
	const phase = process.env.ZOOM_PHASE ?? 'nachher';
	for (const scheme of ['light', 'dark'] as const) {
		for (const [name, path, find] of places) {
			await page.setViewportSize({ width: 375, height: 812 });
			await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
			await page.goto(path);
			const target = find(page);
			await expect(target).toBeVisible();
			// Vertically to the spot, but the page itself stays at its left edge (a too wide page must show its overhang).
			await target.evaluate((el) => { el.scrollIntoView({ block: 'center' }); window.scrollTo(0, window.scrollY); });
			await waitForStableVisuals(page);
			await target.evaluate((el, phase) => {
				const r = el.getBoundingClientRect();
				const doc = document.documentElement;
				const frame = document.createElement('div');
				frame.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;outline:3px solid #dc2626;border-radius:6px`;
				const label = document.createElement('div');
				label.style.cssText = 'position:fixed;z-index:2147483647;left:8px;right:8px;bottom:8px;padding:6px 8px;border-radius:8px;background:#111;color:#fff;outline:1px solid #888;font:600 13px/1.35 system-ui';
				// A preview cuts the string after a few lines (line-clamp, "…"); the label then says so instead of claiming the full string.
				let clamped = false;
				for (let n: Element | null = el, i = 0; n && i < 3; n = n.parentElement, i++) {
					const cs = getComputedStyle(n);
					if (cs.webkitLineClamp !== 'none' && cs.webkitLineClamp !== '' || n.scrollHeight > n.clientHeight + 1 && cs.overflow !== 'visible') clamped = true;
				}
				const over = Math.round(r.right - doc.clientWidth);
				const page = `Seite ${doc.scrollWidth} von ${doc.clientWidth} px breit`;
				label.textContent = over > 0
					? `${phase === 'vorher' ? 'Vorher: ' : ''}Kette ohne Leerzeichen bricht nicht um und läuft ${over} px über den Bildschirmrand; ${page}. Hier prüfen: Text im roten Rahmen endet außerhalb des Bildes.`
					: clamped
						? `Vorschau: Kette ohne Leerzeichen bricht um und wird nach wenigen Zeilen mit „…“ gekürzt; ${page}.`
						: `${phase === 'vorher' ? 'Vorher' : 'Nachher'}: Kette ohne Leerzeichen (${Math.round(r.width)} px breit) bricht um; ${page}. Hier prüfen: Text im roten Rahmen endet vor dem Rand.`;
				document.body.append(frame, label);
			}, phase);
			await page.screenshot({ path: join(directory!, `kette-${name}${phase === 'vorher' ? '-vorher' : ''}-375-${scheme === 'light' ? 'hell' : 'dunkel'}.png`) });
		}
	}
});

// Evidence pictures only (ZOOM_SHOTS=<dir>): the action per file in the Deploy comparison, framed, with its measured font
// size and whether its text fits written on the picture. Run once on the old CSS (vorher) and once on the new (nachher).
test('375 px pictures: action per file in the Deploy comparison', async () => {
	const directory = process.env.ZOOM_SHOTS;
	test.skip(!directory, 'evidence run only');
	test.setTimeout(120_000);
	mkdirSync(directory!, { recursive: true });
	const phase = process.env.ZOOM_PHASE ?? 'nachher';
	for (const scheme of ['light', 'dark'] as const) {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.goto(`/project/${ids.project}/deploy`);
		await setMocks(page, deployMocks());
		await page.reload();
		const select = page.getByTestId('deploy-tab').getByTestId('deploy-sync-file').first().locator('select').first();
		await expect(select).toBeVisible({ timeout: 20_000 });
		await select.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await waitForStableVisuals(page);
		await select.evaluate((el, phase) => {
			const s = el as HTMLSelectElement;
			const st = getComputedStyle(s);
			const size = parseFloat(st.fontSize);
			const ctx = document.createElement('canvas').getContext('2d')!;
			ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
			const text = s.selectedOptions[0]?.text ?? '';
			const fits = ctx.measureText(text).width <= s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + 1;
			const r = s.getBoundingClientRect();
			const frame = document.createElement('div');
			frame.setAttribute('aria-hidden', 'true');
			frame.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px;outline:3px solid #dc2626;border-radius:8px`;
			const label = document.createElement('div');
			label.setAttribute('aria-hidden', 'true');
			label.style.cssText = 'position:fixed;z-index:2147483647;left:8px;right:8px;bottom:8px;padding:6px 8px;border-radius:8px;background:#111;color:#fff;outline:1px solid #888;font:600 13px/1.35 system-ui';
			const zoom = size < 16 ? ` – iOS zoomt beim Antippen ${(16 / size).toFixed(2).replace('.', ',')}×, die Seite wischt dann seitlich` : ' – kein Zoom beim Antippen';
			label.textContent = `${phase === 'vorher' ? 'Vorher' : 'Nachher'}: Aktion je Datei „${text}“ in ${size} px${zoom}; Text ${fits ? 'passt ganz in die Auswahl' : 'abgeschnitten'}. Hier prüfen: Schriftgröße und Text im roten Rahmen.`;
			document.body.append(frame, label);
		}, phase);
		await page.screenshot({ path: join(directory!, `deploy-aktion-${phase}-375-${scheme === 'light' ? 'hell' : 'dunkel'}.png`) });
	}
});

/** 335 files with deep paths and long names, as a real site upload of Lino's customer projects has them. */
const DEPLOY_FILES = Array.from({ length: 335 }, (_, i) => {
	const path = `wp-content/themes/kunden-website-child/assets/js/vendor/${i % 7 === 0 ? 'seiten-logik-kontaktformular-terminbuchung-mit-sehr-langem-namen' : `modul-${i}`}.min.${i}.js`;
	return { path, serverPath: path, status: i % 3 === 0 ? 'changed' : i % 3 === 1 ? 'new' : 'same', repoSize: 1000 + i, serverSize: i % 3 === 1 ? undefined : 900 + i };
});
const MINIFIED = `!function(e){"use strict";var t=document.querySelector("#kontaktformular-terminbuchung");${'e.addEventListener("submit",function(n){n.preventDefault();fetch("/wp-json/kunde/v1/termin",{method:"POST",body:new FormData(e)})});'.repeat(25)}}(window);`;

function deployMocks() {
	const base = `/v1/deploy-targets/${ids.target}`;
	const files = DEPLOY_FILES.map((f) => ({ path: f.path, serverPath: f.serverPath, action: 'upload', reason: f.status === 'new' ? 'new' : 'changed' }));
	const plan = {
		id: '7d1f3a52-0c4e-4d1b-9a77-335335335335', targetID: ids.target, targetName: 'Kunden-Website Testserver', stage: 'test', kind: 'upload',
		state: 'requested', ownProposal: false, requestedBy: 'Claude Code', createdAt: '2026-12-05T10:00:00Z',
		note: `Komplett-Upload nach ${URL}: ${PATH} und 334 weitere Dateien, Commit ${COMMIT}`,
		files, summary: { upload: 335, delete: 0, unchanged: 0, serverOnly: 0 }, blockers: [], findings: [], blocked: false, written: []
	};
	return [
		{ url: `${base}/plans`, method: 'GET', json: { items: [plan] } },
		{ url: `${base}/github`, json: { ok: true, repositories: ['example-org/kunden-website'], repository: 'example-org/kunden-website', defaultBranch: 'main', branches: ['main'], more: false } },
		{ url: `${base}/compare`, json: { ok: true, source: { repository: 'example-org/kunden-website', ref: 'main', commit: COMMIT, defaultBranch: 'main', onDefaultBranch: true, committedAt: '2026-12-05T09:30:00Z' }, files: DEPLOY_FILES } },
		{ url: `${base}/diff`, json: { ok: true, path: DEPLOY_FILES[0].path, serverPath: DEPLOY_FILES[0].serverPath, repoText: `${MINIFIED}\n`, serverText: `${MINIFIED.replace('submit', 'click')}\n`, repoEol: 'lf', serverEol: 'lf', binary: false } }
	];
}
