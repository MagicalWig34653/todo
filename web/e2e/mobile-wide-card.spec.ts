import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devices, expect, test, type Page } from '@playwright/test';
import { signedInPage } from './support/session.js';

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
const ids = { project: '', task: '', real: '' };
const REAL = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures/wide-card-c13c4a58.json'), 'utf8')) as {
	title: string; description: string; comments: string[]; notes: string[]; review: string; attachments: string[];
};

const URL = 'https://github.com/example-org/kunden-website/actions/runs/19876543210/job/56789012345?pr=142&check_suite_focus=true';
const PATH = 'web/src/lib/components/deploy/DeployPartialUploadDialogWithVeryLongComponentName.svelte';
const COMMIT = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0';
const TITLE = `Deploy-Notizen: ${PATH} hochgeladen (${COMMIT})`;
const CODE_LINE = `rsync -avz --delete --exclude=node_modules ./build/ deploy@kunde.example.org:/var/www/kunden-website/releases/2026-12-05T11-35-42Z/public_html/`;
const DESCRIPTION = [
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
	await call('post', `/v1/tasks/${ids.task}/acceptance-criteria`, { text: `Datei ${PATH} liegt auf dem Server` });
	const sub = await call('post', '/v1/tasks', { projectID: ids.project, title: `Teilaufgabe ${PATH}` });
	await call('put', `/v1/tasks/${sub.id}/structure`, { parentTaskID: ids.task });
	await call('post', `/v1/tasks/${ids.task}/questions`, { prompt: `Welche Variante für ${PATH}?`, options: [PATH, URL], blocking: false });
	// A wide screenshot with a long file name, as agents attach them.
	await upload(ids.task, `screenshot-${PATH.replaceAll('/', '-')}-vorher-nachher.png`, 1600);
	await call('post', `/v1/tasks/${ids.task}/review`, { summary: `Deploy fertig: ${URL}\n- Neu: ${PATH}\n- Commit ${COMMIT}`, agentName: 'Claude Code' });

	// The real card from Lino's report, raw text as stored (fixture): description, comments, 11 progress notes, a review
	// with six screenshots (955, 390 and 1280 px wide) attached.
	const customer = (await call('post', '/v1/projects', { name: 'Kunden-Website' })).id;
	ids.real = (await call('post', '/v1/tasks', { projectID: customer, title: REAL.title, description: REAL.description })).id;
	for (const body of REAL.comments) await call('post', `/v1/tasks/${ids.real}/comments`, { body });
	for (const note of REAL.notes) await call('post', `/v1/tasks/${ids.real}/progress-notes`, { note });
	const attachmentIDs: string[] = [];
	for (const name of REAL.attachments) attachmentIDs.push(await upload(ids.real, name.replace(/\.webp$/, '.png'), Number(/-(\d+)\./.exec(name)![1])));
	await call('post', `/v1/tasks/${ids.real}/review`, { summary: REAL.review, agentName: 'Claude Code', attachmentIDs });

	// Look at it like on Lino's iPhone: phone emulation (375 px, touch, mobile viewport), signed in with the same session.
	const { defaultBrowserType: _, ...phone } = devices['iPhone 13 Mini'];
	const { baseURL, ignoreHTTPSErrors } = test.info().project.use;
	const storageState = await page.context().storageState();
	await page.context().close();
	page = await (await browser.newContext({ ...phone, baseURL, ignoreHTTPSErrors, storageState })).newPage();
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
 * The page must not scroll sideways, and no visible element may end beyond the viewport unless a sideways scroll box
 * (code block, tab bar) holds it on purpose or a `truncate` line cuts it with an ellipsis.
 */
async function expectNoSidewaysScroll(where: string) {
	const m = await page.evaluate(() => {
		const doc = document.documentElement;
		const width = doc.clientWidth;
		const held = (el: Element) => {
			for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
				if (p.classList.contains('truncate')) return true;
				const ox = getComputedStyle(p).overflowX;
				if (ox === 'auto' || ox === 'scroll') return p.getBoundingClientRect().right <= width + 0.5;
			}
			return false;
		};
		const wide = [...document.querySelectorAll('body *')]
			.filter((el) => {
				const r = el.getBoundingClientRect();
				return r.width > 0 && r.height > 0 && r.right > width + 0.5 && !held(el);
			})
			.slice(0, 6)
			.map((el) => `${el.tagName} [${el.getAttribute('data-testid') ?? ''}] ${String(el.getAttribute('class')).slice(0, 70)} → ${Math.round(el.getBoundingClientRect().right)}`);
		const scrollers = [...document.querySelectorAll('body *')]
			.filter((el) => {
				// Sideways scroll boxes (code blocks, tab bar, thumbnail strip, board lanes) are fine; a wide box that cuts its
				// content off is not.
				const ox = getComputedStyle(el).overflowX;
				return (ox === 'hidden' || ox === 'clip') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > width * 0.6;
			})
			.map((el) => `${el.tagName} [${el.getAttribute('data-testid') ?? ''}] ${String(el.getAttribute('class')).slice(0, 70)} +${el.scrollWidth - el.clientWidth}`);
		return { page: doc.scrollWidth - width, body: document.body.scrollWidth - width, wide, scrollers };
	});
	expect(m.page, `${where}: page scrolls sideways; wide: ${m.wide.join(' | ')}`).toBeLessThanOrEqual(0);
	expect(m.body, `${where}: body scrolls sideways`).toBeLessThanOrEqual(0);
	expect(m.wide, `${where}: elements beyond the right edge`).toEqual([]);
	expect(m.scrollers, `${where}: content cut off at the side`).toEqual([]);
}

const shot = async (name: string, scheme: string) => {
	await page.waitForTimeout(500); // entrance animation settled
	await page.screenshot({ path: join(SHOTS, `${name}-375-${scheme === 'light' ? 'hell' : 'dunkel'}.png`) });
};

for (const scheme of ['light', 'dark'] as const) {
	for (const card of ['nachbau', 'c13c4a58'] as const) {
		test(`375 px ${scheme}: card window of ${card}, all tabs`, async () => {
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
		});
	}

	test(`375 px ${scheme}: lists that show the wide card`, async () => {
		await page.setViewportSize({ width: 375, height: 812 });
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/for-you');
		await expect(page.getByText(/Deploy fertig/).first()).toBeVisible();
		await shot('fuer-dich', scheme);
		await expectNoSidewaysScroll('for you');
		await page.goto(`/project/${ids.project}`);
		await expect(page.getByText(/Deploy-Notizen/).first()).toBeVisible();
		await shot('projekt-liste', scheme);
		await expectNoSidewaysScroll('project list');
		await page.goto(`/project/${ids.project}/board`);
		await expect(page.getByTestId('board')).toBeVisible({ timeout: 20_000 });
		await shot('projekt-board', scheme);
		await expectNoSidewaysScroll('project board');
	});
}
