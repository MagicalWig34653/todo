import { expect, request, test, type APIRequestContext, type Page, type Route } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { seedNow, type NowIds } from './support/nowSeed';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';
import { waitForStableVisuals } from './support/visuals';

// Polish round over every page besides the board (card 3B035C44): each page, its empty, loading and error state and the
// dialogs, on desktop, tablet and phone, light and dark. Needs a fresh backend database: scripts/web-check.sh polish-pages
// E2E_PICTURES=<dir> writes the pictures into <dir>/polish.
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/polish` : '';
const SIZES = [['desktop', 1280, 860], ['tablet', 820, 1180], ['phone', 390, 844]] as const;
const MODES = ['light', 'dark'] as const;
let page: Page;
let helper: APIRequestContext;
let ids: NowIds;
const problems: string[] = [];

test.beforeAll(async ({ browser }) => {
	test.setTimeout(120_000);
	page = await signedInPage(browser, 'Anna Beispiel');
	recordPageErrors(page, problems);
	helper = await request.newContext({ baseURL: test.info().project.use.baseURL, ignoreHTTPSErrors: test.info().project.use.ignoreHTTPSErrors });
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
});
test.afterAll(async () => {
	await helper?.dispose();
	await page?.context().close();
});

async function settled() {
	await page.waitForLoadState('networkidle', { timeout: 1_500 }).catch(() => {});
	await expect(page.locator('[aria-busy="true"]:visible')).toHaveCount(0, { timeout: 8_000 }).catch(() => {});
	await waitForStableVisuals(page);
}

/** One picture of the whole page; the window grows so that the phone's bottom bar stays below the content. */
async function shot(name: string, width: number, height: number, grow = true) {
	if (!SHOTS) return;
	if (grow) {
		const full = await page.evaluate(() => document.documentElement.scrollHeight);
		await page.setViewportSize({ width, height: Math.min(Math.max(full, height), 4000) });
		await waitForStableVisuals(page);
	}
	await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

type Step = (phone: boolean) => Promise<void>;
/** Orange belongs to the talk keys: everything else that is drawn in it, as a short description. */
const orangeOutsideTalkKeys = () => page.evaluate(() => {
	const probe = document.body.appendChild(document.createElement('i'));
	probe.style.color = 'var(--accent-default)';
	const orange = getComputedStyle(probe).color;
	probe.remove();
	return [...document.body.querySelectorAll('*')]
		.filter((el) => el.checkVisibility() && !el.closest('[data-slot="talk-key"], [data-testid="brain-play"]'))
		.filter((el) => {
			const s = getComputedStyle(el);
			return s.backgroundColor === orange || (s.color === orange && !!el.textContent?.trim()) || (s.borderTopWidth !== '0px' && s.borderTopColor === orange) || (el instanceof SVGElement && s.fill === orange);
		})
		.map((el) => el.outerHTML.slice(0, 100));
});

/** Visits every entry in all four variants; a page that cannot be prepared is reported at the end, the others still run. */
async function tour(mode: (typeof MODES)[number], prefix: string, entries: readonly [string, string, Step?][]) {
	const failed: string[] = [];
	await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	{
		for (const [size, width, height] of SIZES) {
			for (const [name, path, step] of entries) {
				const file = `${prefix}-${name}-${size}-${mode}`;
				try {
					await page.setViewportSize({ width, height });
					await page.goto(path);
					await settled();
					if (step) await step(size === 'phone');
					await waitForStableVisuals(page);
					const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
					if (extra > 0) failed.push(`${file}: ${extra}px too wide`);
					const orange = await orangeOutsideTalkKeys();
					if (orange.length) failed.push(`${file}: orange ${orange[0]}`);
					await shot(file, width, height, !step);
				} catch (e) {
					failed.push(`${file}: ${String(e).split('\n')[0]}`);
				}
			}
		}
	}
	expect(failed).toEqual([]);
}

const PLAIN: [string, string][] = [
	['home', '/'], ['for-you', '/for-you'], ['today', '/tasks'], ['upcoming', '/tasks/upcoming'], ['up-next', '/tasks/up-next'],
	['inbox', '/tasks/inbox'], ['calendar', '/tasks/calendar'], ['trash', '/trash'], ['projects', '/projects'], ['now', '/now'],
	['pipeline', '/pipeline'], ['costs', '/costs'], ['search', '/search'], ['brain', '/brain'], ['activity', '/activity'],
	['not-found', '/nothing-here']
];
const SETTINGS = ['', '/account', '/sign-in', '/appearance', '/teams', '/agent-access', '/help', '/admin-accounts', '/admin-server', '/admin-delivery', '/admin-rules'];
const settingsEntries = SETTINGS.map((s): [string, string] => [`settings${s.replace('/', '-')}`, `/settings${s}`]);

for (const mode of MODES) test(`every page of a new account, ${mode}`, async () => {
	test.setTimeout(900_000);
	await tour(mode, 'empty', [...PLAIN, ...settingsEntries]);
});

test('seeds an account with content', async () => {
	test.setTimeout(300_000);
	ids = await seedNow(page, helper);
	// Content for the pages the shared seed leaves empty: costs, the brain channel, the pipeline and the trash.
	const post = async (path: string, data: unknown, method: 'post' | 'put' = 'post') => {
		const r = await page.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
		expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
		return (await r.json().catch(() => ({}))) as { id: string };
	};
	const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
	await post('/v1/usage', {
		rows: [1, 2, 3, 4].map((n) => ({ day: day(n), sessionKey: `thread-${n}`, model: 'claude-sonnet-5-5', provider: 'claude', inputTokens: 40_000 * n, outputTokens: 9_000 * n, cacheWriteTokens: 2_000, cacheReadTokens: 300_000 }))
	});
	await post('/v1/seats', {
		header: { ampel: 'gruen', freeForBrain: 0 },
		seats: [
			{ id: 'claude-1', kind: 'claude', state: 'running', project: 'thermoctl', card: 'Heizkurve glätten', verdict: { kind: 'working' }, activity: 'Schreibt Tests für die Kurve.' },
			{ id: 'claude-2', kind: 'claude', state: 'running', project: 'Todolino', card: 'Suche: Tippfehler verzeihen', verdict: { kind: 'working' }, activity: 'Prüft die Suche am Handy.' }
		],
		queue: [
			{ id: 'ready-web', type: 'folge', project: 'Todolino', card: 'Kalender: Wochenansicht' },
			{ id: 'wait-spot', type: 'wartet', project: 'Wetter', card: 'Standort automatisch erkennen' }
		],
		orders: [{ id: 'order-1', text: 'Den Wochenrückblick vorbereiten', status: 'open' }]
	}, 'put');
	await post('/v1/channels/brain/messages', { kind: 'text', text: 'Die Abnahme der Kalenderseite ist durch, zwei Fragen warten auf dich.', clientUUID: crypto.randomUUID() });
	await post(`/v1/tasks/${ids.tasks.calendar}/plan`, { body: '## Ziel\nKalender abgleichen.\n\n1. Bauen\n2. Prüfen', agentName: 'claude-code' }, 'put');
	const gone = await post('/v1/tasks', { projectID: ids.projects.todolino, title: 'Alte Entwürfe aufräumen' });
	expect((await page.request.delete(`/v1/tasks/${gone.id}`, { headers: { 'Content-Type': 'application/json' } })).status()).toBeLessThan(300);
});

for (const mode of MODES) test(`every page with content, dialogs and menus, ${mode}`, async () => {
	test.setTimeout(1_400_000);
	const project = `/project/${ids.projects.todolino}`;
	await tour(mode, 'full', [
		...PLAIN,
		...settingsEntries,
		['project-list', `${project}/list`],
		['project-overview', `${project}/overview`],
		['project-chat', `${project}/chat`],
		['project-deploy', `${project}/deploy`],
		['project-graph', `${project}/graph`],
		['card', `${project}/list?card=task:${ids.tasks.passkey}`, async () => { await expect(page.getByRole('dialog')).toBeVisible(); await settled(); }],
		['card-question', `${project}/list?card=task:${ids.tasks.question}`, async () => { await expect(page.getByRole('dialog')).toBeVisible(); await settled(); }],
		['quick-add', '/tasks', async () => { await page.keyboard.press('q'); await expect(page.getByTestId('quick-add')).toBeVisible(); }],
		['new-task', '/tasks', async () => { await page.getByRole('button', { name: 'Neue Aufgabe', exact: true }).filter({ visible: true }).first().click(); await expect(page.getByRole('dialog')).toBeVisible(); await settled(); }],
		['account-menu', '/tasks', async () => { await page.getByTestId('account-menu').filter({ visible: true }).first().click(); }],
		['search-results', '/search', async () => {
			const box = page.locator('main').getByRole('textbox').first();
			await box.fill('Passkey');
			await box.press('Enter');
			await expect(page.getByTestId('search-hit').first()).toBeVisible();
			await settled();
		}]
	]);
});

test('loading and failed state of the main pages', async ({ browser }) => {
	test.setTimeout(900_000);
	const pages = [...PLAIN.filter(([n]) => n !== 'not-found'), ['settings-agent-access', '/settings/agent-access'], ['settings-teams', '/settings/teams'], ['settings-account', '/settings/account'], ['project-list', `/project/${ids.projects.todolino}/list`]];
	const { cookies } = await page.context().storageState();
	const signedIn = page;
	for (const mode of MODES) {
		for (const [size, width, height] of SIZES) {
			for (const [name, path] of pages) {
				// A browser that has never seen the page: nothing remembered stands in for the placeholder.
				const context = await browser.newContext({ storageState: { cookies, origins: [] }, serviceWorkers: 'block' });
				page = await context.newPage();
				recordPageErrors(page, problems);
				await page.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
				let release = () => {};
				const held = new Promise<void>((resolve) => (release = resolve));
				// The session and the project list stay answered: the frame is there, the page's own data is not.
				const api = async (route: Route) => {
					const url = new URL(route.request().url());
					if (route.request().method() !== 'GET' || /^\/v1\/(auth|session|me|projects$|events|instance)/.test(url.pathname)) return route.fallback();
					await held;
					await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"reason":"internal"}' }).catch(() => {});
				};
				await page.route('**/v1/**', api);
				await page.setViewportSize({ width, height });
				await page.goto(path);
				await page.waitForTimeout(900);
				await shot(`loading-${name}-${size}-${mode}`, width, height, name.startsWith('settings-'));
				release();
				await page.waitForTimeout(900);
				await shot(`failed-${name}-${size}-${mode}`, width, height, name.startsWith('settings-'));
				await context.close();
			}
		}
	}
	page = signedIn;
});
