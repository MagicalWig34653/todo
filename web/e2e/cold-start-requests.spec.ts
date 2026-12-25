import { expect, test, type Browser, type BrowserContext } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card 2DAB7BBE: a cold open (direct link, no cache) of a project list used to fire 16 API calls, 20 with 40 cards. Teams,
// team invitations, labels, filters, the account command center and the live-refresh handshake (capabilities, sync/head,
// sync/wait) are not needed to show the first project content, so they must be requested only after that content is
// visible, and still be requested afterwards (sidebar teams, label chips, live refresh keep working).
//   scripts/web-check.sh cold-start-requests
const json = { headers: { 'Content-Type': 'application/json' } };
const DEFERRED = ['/v1/teams', '/v1/team-invitations', '/v1/labels', '/v1/filters', '/v1/command-center', '/v1/me/chat/unread', '/v1/capabilities'];
// me, projects, project-prefs, preferences, tasks, project grants, project tasks, board and the one head read for the live-refresh
// baseline (9); one more when a second reader asks for the project prefs after the primed answer was taken (timing, was 15 before).
const FIRST_PAINT_LIMIT = 10;

// The bootstrap account is single use, so both tests share it.
let project: { id: string };
let state: Awaited<ReturnType<BrowserContext['storageState']>>;
test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	const setup = await signedInPage(browser, 'Kaltstart Tester');
	project = await (await setup.request.post('/v1/projects', { ...json, data: { name: 'Kaltstart' } })).json();
	for (let i = 1; i <= 5; i++) {
		expect((await setup.request.post('/v1/tasks', { ...json, data: { projectID: project.id, title: `Karte ${i}` } })).ok()).toBe(true);
	}
	state = await setup.context().storageState();
	await setup.context().close();
});

/** Opens the project list cold and returns the API paths (fetch start order) before the first card and after it. */
async function coldOpen(browser: Browser, slow: Record<string, number> = {}) {
	const ctx = await browser.newContext({ storageState: state, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
	// Log every API call by start order; remember how many had started when the first card appeared in the page.
	await ctx.addInitScript(() => {
		const w = window as unknown as { __log: string[]; __atContent: number };
		w.__log = [];
		w.__atContent = -1;
		const native = window.fetch.bind(window);
		window.fetch = (input, init) => {
			const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, location.href);
			if (url.pathname.startsWith('/v1/')) w.__log.push(url.pathname);
			return native(input, init);
		};
		new MutationObserver(() => {
			if (w.__atContent < 0 && document.body?.innerText.includes('Karte 5')) w.__atContent = w.__log.length;
		}).observe(document, { childList: true, subtree: true, characterData: true });
	});
	const page = await ctx.newPage();
	for (const [path, ms] of Object.entries(slow)) {
		await page.route((url) => url.pathname.replace(project.id, ':id') === path, async (route) => {
			await new Promise((resolve) => setTimeout(resolve, ms));
			await route.continue();
		});
	}
	await page.goto(`/project/${project.id}/list`);
	await expect(page.getByText('Karte 5', { exact: true })).toBeVisible({ timeout: 30_000 });
	// Later: the deferred reads still happen (sidebar teams, label chips, live refresh).
	await expect
		.poll(async () => page.evaluate(() => (window as unknown as { __log: string[] }).__log.filter((p) => p === '/v1/capabilities').length), { timeout: 15_000, message: 'live refresh starts after the first content' })
		.toBeGreaterThan(0);
	await expect.poll(() => page.evaluate((paths) => {
		const log = (window as unknown as { __log: string[] }).__log;
		return paths.every((path) => log.includes(path)) && log.some((path) => path.endsWith('/deploy-targets'));
	}, DEFERRED), { timeout: 15_000, message: 'all deferred reads have started' }).toBe(true);
	const { log, atContent } = await page.evaluate(() => {
		const w = window as unknown as { __log: string[]; __atContent: number };
		return { log: w.__log, atContent: w.__atContent };
	});
	expect(atContent, 'first content seen').toBeGreaterThan(0);
	const early = log.slice(0, atContent);
	await ctx.close();
	console.log(`COLD-START before first content (${early.length}): ${early.join(' ')} | after (${log.length - early.length}): ${log.slice(atContent).join(' ')}`);
	return { log, atContent, early };
}

test('a cold project open defers everything the first content does not need', async ({ browser }) => {
	test.setTimeout(120_000);
	const { log, early } = await coldOpen(browser);
	// The project's deploy targets (card E3A96243: tab "Deploy" only with a target) are one of the deferred reads too.
	const eager = early.filter((p) => DEFERRED.includes(p) || p.endsWith('/deploy-targets'));
	expect(eager, `deferred reads started before the first content: ${early.join(' ')}`).toEqual([]);
	expect(early.length, `API calls before the first content: ${early.join(' ')}`).toBeLessThanOrEqual(FIRST_PAINT_LIMIT);
	for (const path of DEFERRED) expect(log, `${path} is still loaded afterwards: ${log.join(' ')}`).toContain(path);
	expect(log.some((p) => p.endsWith('/deploy-targets')), `deploy targets are still loaded afterwards: ${log.join(' ')}`).toBe(true);
	// The chip "Mitteilungen" (card A2D9D40E) needs its read only after the first content, too.
	expect(early.some((p) => p.endsWith('/notifications')), `notification choice read before the first content: ${early.join(' ')}`).toBe(false);
	expect(log.some((p) => p.endsWith('/notifications')), `notification choice is still loaded afterwards: ${log.join(' ')}`).toBe(true);
});

// Card 73582398 (flake, 11 calls): with slow projects the prefs answer arrives before the project page mounts, so the page asked
// for the prefs again; that answer re-ran the page's load while the board was still on its way (tasks read twice). The delays force
// exactly this order.
test('slow projects and board do not make the project page read anything twice', async ({ browser }) => {
	test.setTimeout(120_000);
	const { early } = await coldOpen(browser, { '/v1/projects': 600, '/v1/projects/:id/board': 1200 });
	const count = (path: string) => early.filter((p) => p === path).length;
	expect(count('/v1/me/project-prefs'), `prefs read once: ${early.join(' ')}`).toBe(1);
	expect(count('/v1/tasks'), `the account's and the project's tasks once each: ${early.join(' ')}`).toBe(2);
	expect(count(`/v1/projects/${project.id}/board`), `board read once: ${early.join(' ')}`).toBe(1);
	// No total limit here: with these delays a loaded machine passes the 3 s after which the deferred reads start anyway.
});

// Same card, the other half: after more than 5 s the page does read the prefs again, and that answer must not load the cards a
// second time. No call limit here: after 3 s of waiting the live refresh starts on its own.
test('a late second prefs read does not load the cards again', async ({ browser }) => {
	test.setTimeout(120_000);
	const { early } = await coldOpen(browser, { '/v1/projects': 5_500, '/v1/projects/:id/board': 1200 });
	const count = (path: string) => early.filter((p) => p === path).length;
	expect(count('/v1/me/project-prefs'), `the second prefs read this test is about: ${early.join(' ')}`).toBe(2);
	expect(count('/v1/tasks'), `the account's and the project's tasks once each: ${early.join(' ')}`).toBe(2);
	expect(count(`/v1/projects/${project.id}/board`), `board read once: ${early.join(' ')}`).toBe(1);
});

// Card 39D94974: the start page and "Aufgaben" read their lists once, although page, sidebar and live refresh all need them.
for (const [name, address, ready, once] of [
	['Aufgaben', '/tasks', 'view-heading', ['/v1/tasks', '/v1/planning/today']],
	['the start page', '/', 'view-heading', ['/v1/tasks', '/v1/command-center']]
] as const) {
	test(`${name} reads its lists once`, async ({ browser }) => {
		const ctx = await browser.newContext({ storageState: state, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
		const page = await ctx.newPage();
		const asked: string[] = [];
		page.on('request', (r) => asked.push(new URL(r.url()).pathname));
		await page.goto(address);
		await expect(page.getByTestId(ready).first()).toBeVisible();
		// The deferred reads are through: everything the opening itself asks for has started.
		await expect.poll(() => once.every((p) => asked.includes(p)) && asked.includes('/v1/teams') && asked.includes('/v1/capabilities'), { timeout: 15_000 }).toBe(true);
		await page.waitForLoadState('load');
		for (const path of once) expect(asked.filter((p) => p === path), `${path}: ${asked.filter((p) => p.startsWith('/v1/')).join(' ')}`).toHaveLength(1);
		await ctx.close();
	});
}
