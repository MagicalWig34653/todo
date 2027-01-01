import { expect, test, type Browser, type Locator, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';
import { chooseMode } from './support/project';
import { bringUp } from './support/stack';

// Card 24F7DABC: the sidebar marks projects (and "Für dich") with the number of open questions and reviews that wait
// for the signed-in person; blocking questions get their own red part with an icon and their own words, the rest a quiet part. Answering removes it at
// once; a project of somebody else that is not shared never counts. Needs a fresh backend database. Run on its own:
//   scripts/web-check.sh sidebar-attention
test.describe.configure({ mode: 'serial' });

const json = { headers: { 'Content-Type': 'application/json' } };
let anna: Page;
let ben: Page;
let annaID = '';
let shared = '';
let foreign = '';
let yard = '';

async function call<T>(page: Page, method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url}: ${r.status()} ${await r.text()}`).toBeTruthy();
	return (r.status() === 204 ? null : await r.json()) as T;
}
const task = async (p: Page, projectID: string, title: string) => (await call<{ id: string }>(p, 'post', '/v1/tasks', { projectID, title })).id;
// The sidebar on desktop; on phones the project tree lives in the area "Projekte" (UX step 3, no drawer).
const sidebar = (p: Page) => p.locator('#main-nav, [data-testid=projects-view]');
const phoneProjects = async (p: Page) => {
	await p.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('button', { name: 'Projekte' }).click();
	await p.getByTestId('projects-folders').click();
};
const projectRow = (p: Page, name: string) => sidebar(p).getByRole('button', { name: new RegExp(`^${name}`) });

/** Phone tab "Für dich": the mark sits beside the icon with room to spare, and its warning icon is big enough to read (acceptance round 2). */
async function expectTabIconFree(p: Page) {
	const box = await p.getByTestId('tab-attention').evaluate((m) => {
		const icon = m.parentElement!.querySelector('svg')!.getBoundingClientRect();
		const warn = m.querySelector('[data-icon=blocking]')?.getBoundingClientRect();
		const btn = m.closest('button')!;
		const btns = [...btn.parentElement!.querySelectorAll(':scope > button')];
		const next = btns[btns.indexOf(btn) + 1]?.querySelector('svg')?.getBoundingClientRect();
		return { gap: m.getBoundingClientRect().left - icon.right, warn: warn ? Math.min(warn.width, warn.height) : null, toNext: next ? next.left - m.getBoundingClientRect().right : null };
	});
	expect(box.gap, JSON.stringify(box)).toBeGreaterThanOrEqual(2);
	if (box.warn !== null) expect(box.warn, JSON.stringify(box)).toBeGreaterThanOrEqual(12);
	// It does not run into the icon of the next tab. 4 px, not 2: Linux draws the same numbers about 2.5 px wider than macOS
	// (CI run 47293853071: 1 px left there, 3.5 px on the Mac), so the room must hold on both.
	expect(box.toNext, JSON.stringify(box)).not.toBeNull();
	expect(box.toNext!, JSON.stringify(box)).toBeGreaterThanOrEqual(4);
}

/**
 * Every mark with this test id as the browser paints it: opacity along the way up and the contrast of each number against
 * what is behind it (WCAG, canvas resolves oklch to sRGB). Acceptance round 2: the stale state must not fade the numbers.
 */
async function markContrasts(p: Page, testid: string) {
	return p.getByTestId(testid).evaluateAll((marks) => {
		const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
		const rgba = (c: string) => {
			cx.clearRect(0, 0, 1, 1);
			cx.fillStyle = '#000';
			cx.fillStyle = c;
			cx.fillRect(0, 0, 1, 1);
			const d = cx.getImageData(0, 0, 1, 1).data;
			return [d[0], d[1], d[2], d[3] / 255];
		};
		const behind = (el: Element) => {
			const layers: number[][] = [];
			for (let e: Element | null = el; e; e = e.parentElement) layers.push(rgba(getComputedStyle(e).backgroundColor));
			let c = [255, 255, 255];
			for (const l of layers.reverse()) c = c.map((v, i) => l[i] * l[3] + v * (1 - l[3]));
			return c;
		};
		const lum = (c: number[]) => {
			const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const ratio = (a: number[], b: number[]) => {
			const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
			return (x + 0.05) / (y + 0.05);
		};
		return marks.map((m) => {
			let opacity = 1;
			for (let e: Element | null = m; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
			const parts = [...m.querySelectorAll('[data-part]')].map((part) => {
				const num = part.querySelector('span[aria-hidden]')!;
				return { part: part.getAttribute('data-part'), ratio: Math.round(ratio(rgba(getComputedStyle(num).color), behind(part)) * 100) / 100 };
			});
			const s = m.parentElement!.querySelector('[data-icon=stale]');
			const stale = s ? { visible: s.getBoundingClientRect().width >= 12, ratio: Math.round(ratio(rgba(getComputedStyle(s).color), behind(s)) * 100) / 100 } : null;
			return { opacity, parts, stale };
		});
	});
}

/** `stale`: the not-current icon is expected beside the mark ("Für dich" and the phone tab, not each project row). */
async function expectReadable(p: Page, testid: string, stale: boolean) {
	const marks = await markContrasts(p, testid);
	expect(marks.length).toBeGreaterThan(0);
	// Measured values for the acceptance report (only when taking pictures).
	if (process.env.E2E_SHOT_DIR) console.log(`contrast ${testid} stale=${stale} ${JSON.stringify(marks)}`);
	for (const m of marks) {
		expect(m.opacity, `${testid} ${JSON.stringify(m)}`).toBe(1);
		for (const part of m.parts) expect(part.ratio, `${testid} ${JSON.stringify(m)}`).toBeGreaterThanOrEqual(4.5);
		// Not current: its own icon at full colour (graphic, at least 3:1), not a faded mark.
		if (stale) {
			expect(m.stale?.visible, `${testid} ${JSON.stringify(m)}`).toBe(true);
			expect(m.stale!.ratio, `${testid} ${JSON.stringify(m)}`).toBeGreaterThanOrEqual(3);
		} else expect(m.stale, `${testid} ${JSON.stringify(m)}`).toBeNull();
	}
}

/** Phone: the end of the page can be scrolled above the fixed tab bar (with the line above it and the home bar). */
async function expectBottomFree(p: Page) {
	const m = await p.evaluate(() => {
		const main = document.querySelector('main')!;
		const nav = document.querySelector('nav[aria-label=Hauptnavigation]')!.getBoundingClientRect();
		return { pad: parseFloat(getComputedStyle(main).paddingBottom), nav: nav.height };
	});
	expect(m.pad, JSON.stringify(m)).toBeGreaterThanOrEqual(m.nav);
}

/**
 * Crowded shared row (big numbers): the "where" stays readable. The project name is never cut (acceptance round 5: "Neu…"
 * did not say which project, on the phone there is no tooltip, "Neubau Ost" and "Neubau West" looked the same). What gives
 * way, in this order: the owner name (down to its icon), then the task count (not part of the request; its words stay in
 * the tooltip and for the screen reader). The marks stay whole, everything in one line.
 */
async function expectCrowdedRowFits(p: Page, name: string, owner: string) {
	// A row painted from the last view is completed by the fresh answer: wait for all of its parts.
	for (const part of ['project-name', 'shared-marker', 'project-attention', 'project-count'])
		await expect(projectRow(p, name).locator('xpath=..').getByTestId(part).first()).toBeAttached();
	const box = await projectRow(p, name).evaluate((b) => {
		const r = (s: string) => b.parentElement!.querySelector(s)!.getBoundingClientRect();
		const el = b.querySelector('[data-testid=project-name]')!;
		const count = b.parentElement!.querySelector('[data-testid=project-count]')!;
		return {
			row: b.getBoundingClientRect().height,
			nameCut: el.scrollWidth > el.clientWidth,
			nameText: el.textContent,
			ownerTitle: b.querySelector('[data-testid=shared-marker]')!.getAttribute('title'),
			owner: r('[data-testid=shared-marker]'),
			mark: r('[data-testid=project-attention]'),
			count: r('[data-testid=project-count]'),
			countWords: count.querySelector('.sr-only')?.textContent,
			countTitle: count.getAttribute('title'),
			nav: (document.getElementById('main-nav') ?? document.querySelector('[data-testid=projects-view]'))!.getBoundingClientRect().right
		};
	});
	expect(box.row, JSON.stringify(box)).toBeLessThanOrEqual(42);
	expect(box.nameCut, JSON.stringify(box)).toBe(false);
	expect(box.nameText, JSON.stringify(box)).toBe(name);
	// Shared stays visible as the owner icon; the owner name is in the tooltip.
	expect(box.ownerTitle, JSON.stringify(box)).toContain(owner);
	expect(box.owner.width, JSON.stringify(box)).toBeGreaterThanOrEqual(14);
	expect(box.mark.left, JSON.stringify(box)).toBeGreaterThanOrEqual(box.owner.right);
	expect(box.mark.right, JSON.stringify(box)).toBeLessThanOrEqual(box.nav);
	// The task count either fits after the mark or gives way completely (no half number); its words stay.
	if (box.count.width >= 1) {
		expect(box.count.left, JSON.stringify(box)).toBeGreaterThanOrEqual(box.mark.right);
		expect(box.count.right, JSON.stringify(box)).toBeLessThanOrEqual(box.nav);
	}
	expect(box.countWords, JSON.stringify(box)).toMatch(/^\d+ offene Aufgaben$/);
	expect(box.countTitle, JSON.stringify(box)).toBe(box.countWords);
}

/** At least 44 × 44 px: as easy to hit with a finger as the reload button above the tabs (acceptance round 5). */
async function expectFingerSized(l: Locator) {
	const b = (await l.boundingBox())!;
	expect(b.height, JSON.stringify(b)).toBeGreaterThanOrEqual(44);
	expect(b.width, JSON.stringify(b)).toBeGreaterThanOrEqual(44);
}

/** Shared row: owner, mark and open-task count in one line, in this order, nothing cut off or overlapping. */
async function expectSharedRowFits(p: Page, name: string) {
	const box = await projectRow(p, name).evaluate((b) => {
		const r = (s: string) => b.parentElement!.querySelector(s)!.getBoundingClientRect();
		const owner = b.querySelector('[data-testid=shared-marker]')!;
		const nameEl = owner.querySelector('span');
		return {
			row: b.getBoundingClientRect().height,
			owner: r('[data-testid=shared-marker]'),
			mark: r('[data-testid=project-attention]'),
			count: r('[data-testid=project-count]'),
			nav: (document.getElementById('main-nav') ?? document.querySelector('[data-testid=projects-view]'))!.getBoundingClientRect().right,
			// Without room the name leaves as a whole (the icon with its tooltip stays); half a name never shows.
			ownerCut: !!nameEl && nameEl.getBoundingClientRect().top < owner.getBoundingClientRect().bottom && nameEl.scrollWidth > nameEl.clientWidth
		};
	});
	expect(box.row).toBeLessThanOrEqual(42);
	expect(box.ownerCut, JSON.stringify(box)).toBe(false);
	expect(box.mark.left).toBeGreaterThanOrEqual(box.owner.right);
	expect(box.count.left).toBeGreaterThanOrEqual(box.mark.right);
	expect(box.count.right).toBeLessThanOrEqual(box.nav);
	for (const k of ['owner', 'mark', 'count'] as const) expect(Math.abs(box[k].top + box[k].height / 2 - (box.mark.top + box.mark.height / 2))).toBeLessThanOrEqual(3);
}

async function account(browser: Browser, name: string, token: string): Promise<Page> {
	const page = await signedInPage(browser, name, token);
	await page.setViewportSize({ width: 1280, height: 860 });
	return page;
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'passkey needs the Chromium CDP virtual authenticator');
	anna = await signedInPage(browser, 'Anna Planerin');
	await anna.setViewportSize({ width: 1280, height: 860 });
	annaID = (await call<{ id: string }>(anna, 'get', '/v1/me')).id;
	const invite = (await call<{ token: string }>(anna, 'post', '/v1/invitations')).token;
	ben = await account(browser, 'Ben Bauer', invite);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;

	shared = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Gartenhaus' })).id;
	await call(anna, 'put', `/v1/projects/${shared}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	await call(anna, 'post', '/v1/projects', { name: 'Ruhig' });
	// A project with nothing blocking: only the quiet mark.
	const website = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Website' })).id;
	await call(anna, 'put', `/v1/projects/${website}/grants`, { principalType: 'person', principalID: benID, role: 'edit' });
	// Ben asks Anna: one blocking question for her, one quiet question for anybody, one review for her.
	const roof = await task(ben, shared, 'Dach planen');
	await call(ben, 'post', `/v1/tasks/${roof}/questions`, { prompt: 'Ziegel oder Blech?', options: ['Ziegel', 'Blech'], blocking: true, assigneeID: annaID });
	await call(ben, 'post', `/v1/tasks/${roof}/questions`, { prompt: 'Farbe der Tür?', options: ['Grün', 'Blau'], blocking: false });
	await call(ben, 'post', `/v1/tasks/${await task(ben, shared, 'Fundament')}/review`, { harmless: true, summary: 'Fundament fertig.', reviewerID: annaID });
	// Ben's own project, not shared with Anna: its blocking question never shows up for her.
	await call(ben, 'post', `/v1/tasks/${await task(ben, website, 'Startseite')}/review`, { harmless: true, summary: 'Startseite fertig.', reviewerID: annaID });
	foreign = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Bens Werkstatt' })).id;
	await call(ben, 'post', `/v1/tasks/${await task(ben, foreign, 'Werkbank')}/questions`, { prompt: 'Holz?', options: ['Ja', 'Nein'], harmless: true, blocking: true });
});
test.afterAll(async () => {
	for (const p of [anna, ben]) await p?.context().close();
});

test('open questions and reviews mark the project and "Für dich", blocking ones strongly', async () => {
	await anna.goto('/for-you');
	const row = projectRow(anna, 'Gartenhaus');
	const mark = row.getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-blocking', 'true');
	await expect(mark).toHaveAttribute('data-count', '3');
	// Acceptance round 1: visibly split, without hover (phone): red 1 blocking, quiet 2 (a question and a review).
	await expect(mark.locator('[data-part=blocking]')).toHaveText('1');
	await expect(mark.locator('[data-part=open]')).toHaveText('2');
	// A question and a review wait: both icons side by side (acceptance round 2: two speech bubbles read as "Chat").
	await expect(mark.locator('[data-part=open] [data-icon=question]')).toHaveCount(1);
	await expect(mark.locator('[data-part=open] [data-icon=review]')).toHaveCount(1);
	// Not only colour: an icon and the words for screen readers belong to the project's accessible name.
	await expect(mark.locator('[data-part=blocking] [data-icon=blocking]')).toHaveCount(1);
	// The count includes the quiet ones; the words say so (Brain review: a red 3 must not read as "3 blocking").
	await expect(row).toHaveAccessibleName(/Fragen und Reviews für dich: 3 offen, davon 1 blockierend/);
	await expect(mark).toHaveAttribute('title', 'Fragen und Reviews für dich: 3 offen, davon 1 blockierend');
	// The name stays whole. The grey open-task count has room beside the mark, or it gives way completely (narrow sidebar).
	const fit = await row.evaluate((b) => {
		const name = b.querySelector('[data-testid=project-name]')!;
		const m = b.querySelector('[data-testid=project-attention]')!.getBoundingClientRect();
		const c = b.parentElement!.querySelector('[data-testid=project-count]')!;
		return { nameCut: name.scrollWidth > name.clientWidth, gaveWay: c.getBoundingClientRect().width === 0, gap: c.getBoundingClientRect().left - m.right };
	});
	expect(fit.nameCut).toBe(false);
	if (!fit.gaveWay) expect(fit.gap).toBeGreaterThanOrEqual(6);
	// The grey number is the open-task count and says so (acceptance round 2: not confusable with the mark).
	const count = row.locator('xpath=..').getByTestId('project-count');
	await expect(count).toHaveAttribute('title', '2 offene Aufgaben');
	await expect(count.locator('.sr-only')).toHaveText('2 offene Aufgaben');
	// Visibly different from the mark: the mark is a yellow label with its symbol, the count a plain grey number.
	await expect(count).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await expectReadable(anna, 'project-attention', false);
	await expectReadable(anna, 'nav-mark-forYou', false);
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'true');
	const quiet = projectRow(anna, 'Website').getByTestId('project-attention');
	await expect(quiet).toHaveAttribute('data-blocking', 'false');
	await expect(quiet.locator('[data-part=blocking]')).toHaveCount(0);
	await expect(quiet.locator('[data-part=open]')).toHaveText('1');
	// Only a review waits there: the review icon (clipboard, as on the review cards), not a question mark.
	await expect(quiet.locator('[data-icon=review]')).toHaveCount(1);
	// Gartenhaus 3 + Website 1; the foreign project's blocking question is not counted (4, not 5).
	const forYou = sidebar(anna).getByTestId('nav-mark-forYou');
	await expect(forYou).toHaveAttribute('data-count', '4');
	// One sum, not two counters (Nachforderung B7): the octagon only says that something blocks, the number is the total.
	await expect(forYou.locator('[data-part]')).toHaveCount(1);
	await expect(forYou.locator('[data-part=blocking]')).toHaveText('4');
	await expect(forYou.locator('[data-part=open]')).toHaveCount(0);
	await expect(mark.locator('[data-part=open]')).toHaveAttribute('data-kind', 'project');
	// "Für dich" also counts plans, confirmations and access requests, so its words are not "Fragen und Reviews".
	await expect(sidebar(anna).getByRole('button', { name: 'Für dich 4 warten auf dich, davon 1 blockierend' })).toBeVisible();
	// One mark for questions and reviews: "Für dich". "Überblick" shows no second copy of the same number.
	await expect(sidebar(anna).getByTestId('nav-count-overview')).toHaveCount(0);
	await expect(sidebar(anna).getByTestId('nav-mark-overview')).toHaveCount(0);
	await expect(projectRow(anna, 'Ruhig').getByTestId('project-attention')).toHaveCount(0);
	await expect(sidebar(anna).getByText('Bens Werkstatt')).toHaveCount(0);
	// Phone tab: beside the icon, readable warning icon.
	await anna.setViewportSize({ width: 390, height: 844 });
	await expectTabIconFree(anna);
	await expectReadable(anna, 'tab-attention', false);
	await anna.setViewportSize({ width: 1280, height: 860 });
	// Ben's own project shows his blocking question to him.
	await ben.goto('/for-you');
	await expect(projectRow(ben, 'Bens Werkstatt').getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true');
});

// Pictures for the review (E2E_SHOT_DIR set): 1280 and 390 px, light and dark, in the state of the first test.
test('pictures of the marks (only with E2E_SHOT_DIR)', async () => {
	const dir = process.env.E2E_SHOT_DIR;
	test.skip(!dir, 'no picture folder');
	test.setTimeout(120_000);
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		await anna.setViewportSize({ width: 1280, height: 800 });
		await anna.goto('/for-you');
		await expect(projectRow(anna, 'Gartenhaus').getByTestId('project-attention')).toBeVisible();
		await anna.getByText('Ziegel oder Blech?').first().waitFor();
		await anna.screenshot({ path: `${dir}/1280-${scheme}.png` });
		await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-seitenleiste.png` });
		await anna.setViewportSize({ width: 390, height: 844 });
		await anna.goto('/for-you');
		await expect(anna.getByTestId('tab-attention')).toBeVisible();
		await anna.getByText('Ziegel oder Blech?').first().waitFor();
		await expectTabIconFree(anna);
		// Also on the tab: blocking has its own shape, not only red.
		await expect(anna.getByTestId('tab-attention').locator('[data-part=blocking] [data-icon=blocking]')).toHaveCount(1);
		expect(await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		await anna.screenshot({ path: `${dir}/390-${scheme}-reiter.png` });
		await phoneProjects(anna);
		await expect(projectRow(anna, 'Gartenhaus').getByTestId('project-attention')).toBeVisible();
		await projectRow(anna, 'Gartenhaus').scrollIntoViewIfNeeded();
		await anna.screenshot({ path: `${dir}/390-${scheme}-seitenleiste.png` });
		await anna.goBack();
	}
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
	await anna.goto('/for-you');
});

test('answering the blocking question turns the mark quiet at once, deciding the rest removes it', async () => {
	await anna.goto('/for-you');
	const answered = await bringUp(anna, { hasText: 'Ziegel oder Blech?' });
	await answered.getByRole('button', { name: 'Ziegel', exact: true }).click();
	const mark = projectRow(anna, 'Gartenhaus').getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-blocking', 'false', { timeout: 14_000 });
	await expect(mark.locator('[data-part=open]')).toHaveText('2');
	await expect(mark.locator('[data-part=blocking]')).toHaveCount(0);
	await expect(mark.locator('[data-icon=question]')).toHaveCount(1);
	await expect(mark.locator('[data-icon=review]')).toHaveCount(1);
	await expect(projectRow(anna, 'Gartenhaus')).toHaveAccessibleName(/Fragen und Reviews für dich: 2 offen$/);
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'false');
	const dir = process.env.E2E_SHOT_DIR;
	if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-light-seitenleiste-nach-antwort.png` });

	await (await bringUp(anna, { hasText: 'Farbe der Tür?' })).getByRole('button', { name: 'Grün', exact: true }).click();
	await (await bringUp(anna, { hasText: 'Fundament' })).getByTestId('decision-yes').click();
	await expect(mark).toHaveCount(0, { timeout: 14_000 });
	// Picture of "everything answered" (acceptance round 3): Gartenhaus without a mark, light and dark.
	if (dir)
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await expect.poll(() => anna.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark');
			await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-seitenleiste-alles-beantwortet.png` });
		}
	await anna.emulateMedia({ colorScheme: null });
	// Only the Website review is left.
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-count', '1');
	await expect(sidebar(anna).getByTestId('nav-mark-forYou')).toHaveAttribute('data-blocking', 'false');
});

test('a collapsed parent shows what waits in its sub-projects', async () => {
	const sub = (await call<{ id: string }>(anna, 'post', '/v1/projects', { name: 'Beet', parentID: shared })).id;
	await call(ben, 'post', `/v1/tasks/${await task(ben, sub, 'Saat')}/questions`, { prompt: 'Wann säen?', options: ['März', 'April'], blocking: true });
	const parent = projectRow(anna, 'Gartenhaus');
	await expect(projectRow(anna, 'Beet').getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true', { timeout: 8000 });
	await expect(parent.getByTestId('project-attention')).toHaveCount(0);
	await sidebar(anna).getByRole('button', { name: 'Zuklappen', exact: true }).click();
	await expect(parent.getByTestId('project-attention')).toHaveAttribute('data-blocking', 'true');
	await expect(parent.getByTestId('project-attention').locator('[data-part=blocking]')).toHaveText('1');
});

// Acceptance round 1, finding 2: the usual case for a family member, a project somebody else shares with me.
test('a project somebody else shares with me: owner, mark and task count fit in one line', async () => {
	test.setTimeout(120_000);
	const benID = (await call<{ id: string }>(ben, 'get', '/v1/me')).id;
	expect(benID).not.toBe(annaID);
	yard = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Hof' })).id;
	await call(ben, 'put', `/v1/projects/${yard}/grants`, { principalType: 'person', principalID: annaID, role: 'edit' });
	await call(ben, 'post', `/v1/tasks/${await task(ben, yard, 'Pflaster')}/questions`, { prompt: 'Pflaster grau oder rot?', options: ['Grau', 'Rot'], blocking: true, assigneeID: annaID });
	await call(ben, 'post', `/v1/tasks/${await task(ben, yard, 'Zaun')}/review`, { harmless: true, summary: 'Zaun steht.', reviewerID: annaID });
	await anna.goto('/for-you');
	const row = projectRow(anna, 'Hof');
	const mark = row.getByTestId('project-attention');
	await expect(mark.locator('[data-part=blocking]')).toHaveText('1', { timeout: 8000 });
	await expect(mark.locator('[data-part=open]')).toHaveText('1');
	await expect(mark.locator('[data-icon=review]')).toHaveCount(1);
	await expect(row.getByTestId('shared-marker')).toContainText('Ben Bauer');
	await expect(row).toHaveAccessibleName(/^Hof .*Fragen und Reviews für dich: 2 offen, davon 1 blockierend/);
	await expectSharedRowFits(anna, 'Hof');
	const dir = process.env.E2E_SHOT_DIR;
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		await anna.setViewportSize({ width: 1280, height: 1000 });
		await anna.goto('/for-you');
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
		await expectSharedRowFits(anna, 'Hof');
		if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-geteilt.png` });
		await anna.setViewportSize({ width: 390, height: 844 });
		await anna.goto('/for-you');
		await phoneProjects(anna);
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
		await projectRow(anna, 'Hof').scrollIntoViewIfNeeded();
		await expectSharedRowFits(anna, 'Hof');
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-geteilt.png` });
		await anna.goBack();
	}
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
});

// Acceptance round 1, nit 6, and round 2, finding 1: when reloading fails the marks are not silently left as they were, and
// the state is shown by an icon and words at full colour, not by fading the numbers below 4.5:1.
test('a failed reload marks the numbers as not current, readable, with "Neu laden" (desktop and phone)', async () => {
	test.setTimeout(120_000);
	await anna.goto('/for-you');
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toBeVisible();
	await expect(sidebar(anna).getByTestId('attention-stale')).toHaveCount(0);
	// Only the sidebar's own small call fails (updatesLimit=1); the project overview below still loads its reviews.
	const sidebarCall = (u: URL) => u.pathname.endsWith('/v1/command-center') && u.searchParams.get('updatesLimit') === '1';
	await anna.route(sidebarCall, (r) => r.fulfill({ status: 503, body: '{}' }));
	// A change elsewhere makes the page reload its numbers, which now fails.
	await task(ben, yard, 'Tor');
	const hint = sidebar(anna).getByTestId('attention-stale');
	await expect(hint).toContainText('Zahlen nicht aktuell', { timeout: 15000 });
	await expect(hint.getByRole('button', { name: 'Neu laden' })).toBeVisible();
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'true');
	await expect(projectRow(anna, 'Hof')).toHaveAccessibleName(/\(nicht aktuell\)/);
	const dir = process.env.E2E_SHOT_DIR;
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		// The theme follows the system through a class set by script: measure only once it is applied.
		await expect.poll(() => anna.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark');
		await anna.setViewportSize({ width: 1280, height: 1000 });
		await expect(hint).toBeVisible();
		await expectReadable(anna, 'project-attention', false);
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'true');
		await expectSharedRowFits(anna, 'Hof');
		await expectReadable(anna, 'nav-mark-forYou', true);
		if (dir) {
			await anna.screenshot({ path: `${dir}/1280-${scheme}-nicht-aktuell.png` });
			await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-seitenleiste-nicht-aktuell.png` });
		}
		// Phone: the tab mark carries the same icon, the menu the same words with "Neu laden" (acceptance round 2, nit 5).
		await anna.setViewportSize({ width: 390, height: 844 });
		await expect(anna.getByTestId('tab-attention')).toHaveAttribute('data-stale', 'true');
		await expectReadable(anna, 'tab-attention', true);
		await expectTabIconFree(anna);
		expect(await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		// Without opening the menu: the words and "Neu laden" above the tabs (acceptance round 3).
		const bar = anna.getByTestId('attention-stale-tab');
		await expect(bar).toBeVisible();
		await expect(bar).toContainText('Zahlen nicht aktuell');
		await expect(bar.getByRole('button', { name: 'Neu laden' })).toBeVisible();
		// A finger-sized target (acceptance round 4, nit 3: 28 px was too small).
		const reloadBox = (await bar.getByRole('button', { name: 'Neu laden' }).boundingBox())!;
		expect(reloadBox.height).toBeGreaterThanOrEqual(44);
		expect(reloadBox.width).toBeGreaterThanOrEqual(44);
		await expectBottomFree(anna);
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-reiter-nicht-aktuell.png` });
		// The area "Projekte" keeps the line above the tabs and marks the rows as not current.
		await phoneProjects(anna);
		await expect(bar).toBeVisible();
		await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'true');
		await expectReadable(anna, 'project-attention', false);
		await projectRow(anna, 'Hof').scrollIntoViewIfNeeded();
		await expectSharedRowFits(anna, 'Hof');
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-nicht-aktuell.png` });
		await anna.goBack();
	}
	// Acceptance round 4, nit 4: an iPhone with a home bar (safe area 34 px, emulated through the variable the layout reads)
	// and the undo notice after deciding a review: neither the page end nor the notice hides behind the line above the tabs.
	await anna.emulateMedia({ colorScheme: 'light' });
	// The overview lists reviews of projects in the view "Projektmanagement" (Anna's own display choice for Hof).
	await anna.goto(`/project/${yard}`);
	await chooseMode(anna, 'management');
	await expect.poll(async () => (await call<{ mode?: string }>(anna, 'get', `/v1/me/project-prefs/${yard}`)).mode).toBe('management');
	await anna.setViewportSize({ width: 390, height: 844 });
	await anna.goto('/for-you');
	await anna.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
	await expect(anna.getByTestId('attention-stale-tab')).toBeVisible({ timeout: 15000 });
	const nav = anna.getByRole('navigation', { name: 'Hauptnavigation' });
	expect(await nav.evaluate((n) => window.innerHeight - n.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(34);
	await expectBottomFree(anna);
	// The undo notice follows a decision in the review list of the overview.
	await anna.goto(`/project/${yard}/overview`);
	await anna.evaluate(() => document.documentElement.style.setProperty('--safe-bottom', '34px'));
	await expect(anna.getByTestId('attention-stale-tab')).toBeVisible({ timeout: 15000 });
	expect(await nav.evaluate((n) => window.innerHeight - n.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(34);
	await expectBottomFree(anna);
	await anna.getByTestId('cc-section-reviews').click();
	const review = anna.getByTestId('cc-reviews').getByTestId('review').filter({ hasText: 'Zaun' });
	await review.getByTestId('review-accept').click();
	const toast = anna.getByTestId('review-undo-toast');
	await expect(toast).toBeVisible();
	const over = await toast.evaluate((el) => {
		const bar = document.querySelector('[data-testid=attention-stale-tab]')!.getBoundingClientRect();
		return { toast: el.getBoundingClientRect().bottom, bar: bar.top };
	});
	expect.soft(over.toast, JSON.stringify(over)).toBeLessThanOrEqual(over.bar - 4);
	if (dir)
		for (const scheme of ['light', 'dark'] as const) {
			await anna.emulateMedia({ colorScheme: scheme });
			await expect.poll(() => anna.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark');
			await anna.screenshot({ path: `${dir}/390-${scheme}-nicht-aktuell-homebar-rueckgaengig.png` });
		}
	await anna.evaluate(() => document.documentElement.style.removeProperty('--safe-bottom'));
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
	await anna.unroute(sidebarCall);
	await hint.getByRole('button', { name: 'Neu laden' }).click();
	await expect(hint).toHaveCount(0);
	await expect(projectRow(anna, 'Hof').getByTestId('project-attention')).toHaveAttribute('data-stale', 'false');
	await expect(anna.getByTestId('attention-stale-tab')).toHaveCount(0);
	await expectReadable(anna, 'project-attention', false);
});

// Acceptance round 4, finding 2: two- and three-digit numbers. Tab and project rows cap at "9+", "Für dich" at "99+" (the words for
// screen readers and the tooltip keep the exact numbers), so a mark never runs into the next tab or pushes the row apart.
test('many waiting: big numbers are capped and still fit on the tab and in a shared row', async () => {
	test.setTimeout(240_000);
	const site = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Neubau Ost' })).id;
	await call(ben, 'put', `/v1/projects/${site}/grants`, { principalType: 'person', principalID: annaID, role: 'edit' });
	const ask = await task(ben, site, 'Rohbau');
	// One after the other: the test database (SQLite) refuses parallel writes.
	const batch = async (n: number, f: (i: number) => Promise<unknown>) => {
		for (let i = 0; i < n; i++) await f(i);
	};
	await batch(12, (i) => call(ben, 'post', `/v1/tasks/${ask}/questions`, { prompt: `Blockiert ${i + 1}?`, options: ['Ja', 'Nein'], harmless: true, blocking: true, assigneeID: annaID }));
	await batch(12, (i) => call(ben, 'post', `/v1/tasks/${ask}/questions`, { prompt: `Frage ${i + 1}?`, options: ['Ja', 'Nein'], harmless: true, blocking: false, assigneeID: annaID }));
	await batch(100, async (i) => call(ben, 'post', `/v1/tasks/${await task(ben, site, `Abschnitt ${i + 1}`)}/review`, { harmless: true, summary: `Abschnitt ${i + 1} fertig.`, reviewerID: annaID }));
	// A second crowded project with the same first word: both rows must still say which one is which (acceptance round 5).
	const west = (await call<{ id: string }>(ben, 'post', '/v1/projects', { name: 'Neubau West' })).id;
	await call(ben, 'put', `/v1/projects/${west}/grants`, { principalType: 'person', principalID: annaID, role: 'edit' });
	const askWest = await task(ben, west, 'Keller');
	await batch(10, (i) => call(ben, 'post', `/v1/tasks/${askWest}/questions`, { prompt: `Keller ${i + 1}?`, options: ['Ja', 'Nein'], harmless: true, blocking: true, assigneeID: annaID }));
	await batch(10, (i) => call(ben, 'post', `/v1/tasks/${askWest}/questions`, { prompt: `Wand ${i + 1}?`, options: ['Ja', 'Nein'], harmless: true, blocking: false, assigneeID: annaID }));
	await batch(100, (i) => task(ben, west, `Raum ${i + 1}`));
	await anna.goto('/for-you');
	const row = projectRow(anna, 'Neubau Ost');
	const mark = row.getByTestId('project-attention');
	await expect(mark).toHaveAttribute('data-count', '124', { timeout: 15000 });
	// No room for both numbers beside the name: one sum, the words keep both.
	await expect(mark.locator('[data-part]')).toHaveCount(1);
	await expect(mark.locator('[data-part=blocking]')).toHaveText('9+');
	await expect(mark).toHaveAttribute('title', 'Fragen und Reviews für dich: 124 offen, davon 12 blockierend');
	await expect(row).toHaveAccessibleName(/Fragen und Reviews für dich: 124 offen, davon 12 blockierend/);
	const count = row.locator('xpath=..').getByTestId('project-count');
	await expect(count).toHaveText(/99\+/);
	await expect(count).toHaveAttribute('title', '101 offene Aufgaben');
	await expect(count.locator('.sr-only')).toHaveText('101 offene Aufgaben');
	const forYou = sidebar(anna).getByTestId('nav-mark-forYou');
	// One sum (Nachforderung B7): the capped total sits in the one mark.
	await expect(forYou.locator('[data-part]')).toHaveCount(1);
	await expect(forYou.locator('[data-part=blocking]')).toHaveText('99+');
	const dir = process.env.E2E_SHOT_DIR;
	for (const scheme of ['light', 'dark'] as const) {
		await anna.emulateMedia({ colorScheme: scheme });
		await anna.setViewportSize({ width: 1280, height: 1000 });
		await anna.goto('/for-you');
		await expect(projectRow(anna, 'Neubau Ost').getByTestId('project-attention')).toBeVisible();
		await expect.poll(() => anna.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(scheme === 'dark');
		await expectCrowdedRowFits(anna, 'Neubau Ost', 'Ben Bauer');
		// The numbers may still be the ones read while the entries were being made.
		await expect(projectRow(anna, 'Neubau West').locator('xpath=..').getByTestId('project-count')).toHaveAttribute('title', '101 offene Aufgaben', { timeout: 15_000 });
		await expectCrowdedRowFits(anna, 'Neubau West', 'Ben Bauer');
		await expectReadable(anna, 'project-attention', false);
		if (dir) await sidebar(anna).screenshot({ path: `${dir}/1280-${scheme}-seitenleiste-viele.png` });
		await anna.setViewportSize({ width: 390, height: 844 });
		await anna.goto('/for-you');
		const tab = anna.getByTestId('tab-attention');
		await expect(tab.locator('[data-part=blocking]')).toHaveText('9+');
		await expect(tab.locator('[data-part]')).toHaveCount(1);
		await expect(tab).toHaveAttribute('title', /^\d{3} warten auf dich, davon \d{2} blockierend$/);
		await expectTabIconFree(anna);
		await expectReadable(anna, 'tab-attention', false);
		expect(await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-reiter-viele.png` });
		await phoneProjects(anna);
		await expect(projectRow(anna, 'Neubau Ost').getByTestId('project-attention')).toBeVisible();
		await projectRow(anna, 'Neubau Ost').scrollIntoViewIfNeeded();
		await expectCrowdedRowFits(anna, 'Neubau Ost', 'Ben Bauer');
		// The numbers may still be the ones read while the entries were being made.
		await expect(projectRow(anna, 'Neubau West').locator('xpath=..').getByTestId('project-count')).toHaveAttribute('title', '101 offene Aufgaben', { timeout: 15_000 });
		await expectCrowdedRowFits(anna, 'Neubau West', 'Ben Bauer');
		// Both crowded rows in the picture.
		await projectRow(anna, 'Neubau West').scrollIntoViewIfNeeded();
		if (dir) await anna.screenshot({ path: `${dir}/390-${scheme}-seitenleiste-viele.png` });
		await anna.goBack();
	}
	await anna.emulateMedia({ colorScheme: null });
	await anna.setViewportSize({ width: 1280, height: 860 });
});
