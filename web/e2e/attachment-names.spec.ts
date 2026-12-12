import { createHash } from 'node:crypto';
import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { connect, mcp as mcpTool, type Connection } from './support/oauth';
import { signedInPage } from './support/session';

/** Let resized/themed content paint and finish finite UI transitions before measuring or recording it. */
async function settleVisuals(page: import('@playwright/test').Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	});
	await expect.poll(() => page.evaluate(() => document.getAnimations().filter((animation) =>
		animation.playState === 'running' && Number.isFinite(Number(animation.effect?.getComputedTiming().endTime))
	).length), { message: 'finite UI animations have finished' }).toBe(0);
}

// Card 6E62CE6E: eleven similarly named PDFs on one card. Names are shortened in the middle (start, -r2/-r3 and .pdf stay),
// the full name opens on tap, the upload time shows, and a superseded file is greyed out and folded away. A real agent
// connection marks one file superseded through MCP (mark_attachment_superseded), the person marks another in the PWA.
// Needs a fresh backend database:  scripts/web-check.sh attachment-names
// Pictures (390 and 1280, light and dark) go to E2E_SHOT_DIR only when set.
test.describe.configure({ mode: 'serial' });
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let mcpApi: APIRequestContext;
let agent: Connection;
let taskID = '';
const ids: string[] = [];
const names = Array.from({ length: 11 }, (_, i) => `Statik-Nachweis-Halle-Nord-Abschnitt-${String(Math.floor(i / 3) + 1).padStart(2, '0')}-r${(i % 3) + 1}.pdf`);

async function post<T>(path: string, data: unknown): Promise<T> {
	const r = await page.request.post(path, { ...json, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}
/** Uploads one small PDF through the same REST flow the PWA uses (begin, PUT with the capability, complete). */
async function uploadPDF(filename: string): Promise<string> {
	const bytes = Buffer.from(`%PDF-1.4\n% ${filename}\n%%EOF\n`);
	const cap = await post<{ attachmentID: string; uploadURL: string; token: string }>('/v1/attachments/begin', {
		taskID, filename, role: 'result', mediaType: 'application/pdf', size: bytes.length, checksum: createHash('sha256').update(bytes).digest('hex')
	});
	const put = await page.request.put(cap.uploadURL, { headers: { Authorization: `Bearer ${cap.token}`, 'Content-Type': 'application/octet-stream' }, data: bytes });
	expect(put.status(), await put.text()).toBe(204);
	await post(`/v1/attachments/${cap.attachmentID}/complete`, {});
	return cap.attachmentID;
}
const dialog = () => page.getByTestId('card-dialog');
const tiles = () => dialog().getByTestId('attachment');
const supersededGroup = () => dialog().getByTestId('attachments-superseded');

async function pictures(name: string, target = () => tiles().first()) {
	const dir = process.env.E2E_SHOT_DIR;
	if (!dir) return;
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await target().evaluate((el) => el.scrollIntoView({ block: 'end' }));
			await settleVisuals(page);
			await page.screenshot({ path: `${dir}/${name}-${width}-${scheme === 'light' ? 'hell' : 'dunkel'}.png` });
		}
	}
	await page.emulateMedia({ colorScheme: null });
	await page.setViewportSize({ width: 1280, height: 900 });
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Anhang Tester');
	await page.setViewportSize({ width: 1280, height: 900 });
	mcpApi = await request.newContext({ baseURL: test.info().project.use.baseURL });
	const projectID = (await post<{ id: string }>('/v1/projects', { name: 'Statikprojekt' })).id;
	taskID = (await post<{ id: string }>('/v1/tasks', { projectID, title: 'Statik Halle Nord prüfen' })).id;
	agent = await connect(page, 'Agentenverbindung', [projectID], 'projects:read tasks:read tasks:write comments:write attachments:read attachments:write');
	for (const n of names) ids.push(await uploadPDF(n));
});
test.afterAll(async () => {
	await mcpApi?.dispose();
	await page?.context().close();
});

test('similar names stay distinguishable, the full name opens on tap, the upload time shows', async () => {
	await page.goto(`/for-you?card=task:${taskID}`);
	await expect(dialog()).toBeVisible();
	await expect(tiles()).toHaveCount(11);
	const shown = await dialog().getByTestId('attachment-name').allInnerTexts();
	expect(new Set(shown).size).toBe(11);
	// Shortened in the middle: start, section number, revision and extension stay (the list is ordered by id, not by name).
	for (const text of shown) expect(text, text).toMatch(/^Statik.*….*-0\d-r[123]\.pdf$/);
	await expect(dialog().getByTestId('attachment-time')).toHaveCount(11);
	await expect(dialog().getByTestId('attachment-time').first()).toHaveText(/^Hochgeladen \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}$/);
	// Tooltip and tap show the whole name.
	const first = tiles().first().getByTestId('attachment-name');
	const full = (await first.getAttribute('title')) ?? '';
	expect(names).toContain(full);
	await first.click();
	await expect(tiles().first().getByTestId('attachment-name')).toHaveText(full);
	await pictures('namen');
});

test('the agent marks a file superseded through MCP, the person marks another in the PWA; both fold away greyed out', async () => {
	const marked = await mcpTool(mcpApi, agent.token, 'mark_attachment_superseded', { attachmentID: ids[0] });
	expect(marked.supersededAt).toBeTruthy();
	await page.goto(`/for-you?card=task:${taskID}`);
	await expect(dialog()).toBeVisible();
	await expect(tiles()).toHaveCount(11);
	await expect(supersededGroup()).toBeVisible();
	await expect(supersededGroup().locator('summary')).toHaveText('Überholt (1)');
	// Folded: the superseded tile is in the DOM but not visible until the group opens.
	await expect(supersededGroup()).not.toHaveAttribute('open', /.*/);
	await expect(supersededGroup().getByTestId('attachment')).toBeHidden();
	await pictures('ueberholt-eingeklappt', supersededGroup);

	const second = tiles().filter({ has: page.locator(`[title="${names[1]}"]`) });
	await second.getByTestId('attachment-supersede').click();
	await expect(supersededGroup().locator('summary')).toHaveText('Überholt (2)');
	await supersededGroup().locator('summary').click();
	const folded = supersededGroup().getByTestId('attachment');
	await expect(folded).toHaveCount(2);
	await expect(folded.first()).toHaveAttribute('data-superseded', 'true');
	expect(await folded.first().evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(1);
	await pictures('ueberholt-offen', supersededGroup);

	const listed = (await (await page.request.get(`/v1/tasks/${taskID}/attachments`)).json()) as { id: string; supersededAt?: string | null }[];
	expect(listed.filter((a) => a.supersededAt).map((a) => a.id.toLowerCase()).sort()).toEqual([ids[0], ids[1]].map((x) => x.toLowerCase()).sort());

	// Reversible: "Wieder gültig" brings it back.
	await folded.first().getByTestId('attachment-supersede').click();
	await expect(supersededGroup().locator('summary')).toHaveText('Überholt (1)');
});
