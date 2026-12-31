import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card modes (card E0F78191): the holder of the quota starts Zerg on a card and sees it on the board; a second person
// sees it but cannot end it. Needs a fresh backend database: scripts/web-check.sh task-mode
// Optional: TASK_MODE_SHOTS=<dir> writes the pictures.
const SHOTS = process.env.TASK_MODE_SHOTS ?? process.env.E2E_PICTURES;
const SIZES = { desktop: { width: 1280, height: 860 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
const LIVE = { timeout: 20_000 };

/** The critters are drawn on a canvas; an empty strip looks like a broken card. */
const stripPainted = async (page: Page) => {
	// All strips in one step: the board renders again while its data arrives, so no handle may be held across that.
	await expect.poll(() => page.getByTestId('zerg-runners').filter({ visible: true }).evaluateAll((strips) =>
		(strips as HTMLCanvasElement[]).every((c) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0))
	), { timeout: 5_000 }).toBe(true);
};

/** Pictures without a reload, for what only exists right after an action. */
async function glance(page: Page, name: string) {
	for (const [size, viewport] of Object.entries(SIZES)) {
		await page.setViewportSize(viewport);
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
			await page.waitForTimeout(800); // the colour change settles
			await page.getByTestId('card-mode').evaluate((e) => e.scrollIntoView({ block: 'center' }));
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${size}-${colorScheme}.png`, animations: 'disabled' });
		}
	}
	await page.setViewportSize(SIZES.desktop);
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

test.describe.configure({ mode: 'serial', timeout: 180_000 });
let owner: Page;
let guest: Page;
let projectID: string;
const tasks: Record<string, string> = {};

async function call<T>(on: Page, method: 'post' | 'put', path: string, data: unknown): Promise<T> {
	const r = await on.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json()) as T;
}

test.beforeAll(async ({ browser }) => {
	test.skip(browser.browserType().name() !== 'chromium', 'one browser is enough for two people');
	owner = await signedInPage(browser, 'Lea Sommer');
	const { token } = await call<{ token: string }>(owner, 'post', '/v1/invitations', {});
	guest = await signedInPage(browser, 'Jonas Weber', token);
	projectID = (await call<{ id: string }>(owner, 'post', '/v1/projects', { name: 'Gartenhaus' })).id;
	for (const [key, title] of [
		['pictures', 'Kursbild austauschen'],
		['search', 'Suche merkt sich Filter'],
		['invoice', 'Rechnung als PDF']
	])
		tasks[key] = (await call<{ id: string }>(owner, 'post', '/v1/tasks', { projectID, title, description: 'Kurze Beschreibung der Aufgabe.' })).id;
	const { id } = (await (await guest.request.get('/v1/me')).json()) as { id: string };
	await call(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: id, role: 'edit' });
});
test.afterAll(async () => {
	await guest?.context().close();
	await owner?.context().close();
});

/** Light and dark at both sizes; no size may scroll sideways. */
async function shots(page: Page, name: string, show: string) {
	for (const [size, viewport] of Object.entries(SIZES)) {
		await page.setViewportSize(viewport);
		for (const colorScheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
			// A fresh load at this size, as on a real device: resizing a desktop page is not what a phone does.
			await page.reload();
			await expect(page.getByTestId(show).first()).toBeVisible(LIVE);
			await stripPainted(page);
			await page.getByTestId(show).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
			await page.evaluate(() => document.fonts.ready.then(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))));
			const wide = await page.evaluate(() => {
				const root = document.documentElement;
				if (root.scrollWidth <= root.clientWidth) return [];
				return [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > root.clientWidth + 1).slice(0, 12).map((e) => `${e.tagName}.${e.getAttribute('class')?.slice(0, 80)} ${e.getAttribute('data-testid')} ${Math.round(e.getBoundingClientRect().right)}`);
			});
			expect(wide, `${name} ${size}`).toEqual([]);
			if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${size}-${colorScheme}.png`, animations: 'disabled' });
		}
	}
	await page.setViewportSize(SIZES.desktop);
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
}

const openCard = async (page: Page, key: string) => {
	await page.goto(`/project/${projectID}/board?card=task:${tasks[key]}`);
	await expect(page.getByTestId('card-mode')).toBeVisible(LIVE);
};
const boardCard = (page: Page, key: string) => page.locator(`[data-testid="board-card"][data-id="${tasks[key]}"]`);

test('fast lane is chosen on the card and shown on the board', async () => {
	await owner.setViewportSize(SIZES.desktop);
	await openCard(owner, 'search');
	await expect(owner.getByTestId('mode-normal')).toHaveAttribute('aria-pressed', 'true');
	await owner.getByTestId('mode-fast').click();
	await expect(owner.getByTestId('card-mode')).toHaveAttribute('data-mode', 'fast', LIVE);
	await expect(owner.getByTestId('zerg-start')).toBeEnabled();
	await shots(owner, 'card-fast', 'card-mode');
	await owner.setViewportSize(SIZES.phone);
	await expect(owner.getByText('Kommt vor allen normalen Karten dran.')).toBeVisible();
	await owner.setViewportSize(SIZES.desktop);
	// Text at 200 %: everything in the block stays inside it.
	await owner.setViewportSize(SIZES.phone);
	await owner.addStyleTag({ content: 'html { font-size: 200% }' });
	// The control measures when its width changes; a device with large text has it from the first paint.
	await owner.setViewportSize({ ...SIZES.phone, width: SIZES.phone.width - 1 });
	await owner.setViewportSize(SIZES.phone);
	await owner.getByTestId('card-mode').evaluate((e) => e.scrollIntoView({ block: 'center' }));
	if (SHOTS) await owner.screenshot({ path: `${SHOTS}/card-fast-phone-text200.png`, animations: 'disabled' });
	const cut = await owner.getByTestId('card-mode').evaluate((box) =>
		[...box.querySelectorAll('[data-label], p')].filter((e) => e.checkVisibility())
			.filter((e) => {
				const own = e.getBoundingClientRect();
				const holder = (e.closest('button') ?? box).getBoundingClientRect();
				return own.left < holder.left - 1 || own.right > holder.right + 1;
			})
			.map((e) => e.textContent?.trim().slice(0, 40))
	);
	expect(cut).toEqual([]);
	await owner.setViewportSize(SIZES.desktop);
	await owner.reload();
	await owner.getByTestId('card-close').click();
	await expect(boardCard(owner, 'search').getByTestId('mode-tag')).toHaveText('Schnellspur');
});

test('Zerg storms the card with the swarm and shows on the board; no invented numbers', async () => {
	await openCard(owner, 'invoice');
	await owner.getByTestId('zerg-start').click();
	await expect(owner.getByTestId('zerg-swarm')).toBeAttached();
	await owner.waitForTimeout(600);
	if (SHOTS) await owner.screenshot({ path: `${SHOTS}/swarm-desktop-light.png` });
	await expect(owner.getByTestId('card-mode')).toHaveAttribute('data-mode', 'zerg', LIVE);
	await expect(owner.getByTestId('zerg-swarm')).toHaveCount(0, LIVE);
	await expect(owner.getByTestId('zerg-facts')).toHaveCount(0);
	await shots(owner, 'card-zerg-quiet', 'card-mode');
	await owner.getByTestId('card-close').click();
	const card = boardCard(owner, 'invoice');
	await expect(card).toHaveAttribute('data-mode', 'zerg', LIVE);
	await expect(card.getByTestId('zerg-facts')).toHaveCount(0);
	await shots(owner, 'board-zerg', 'board-card');
});

test('another editor sees the Zerg card but has no key to end or start Zerg', async () => {
	await guest.setViewportSize(SIZES.desktop);
	await openCard(guest, 'invoice');
	await expect(guest.getByTestId('mode-lock')).toContainText('Zerg beendet nur');
	await expect(guest.getByTestId('zerg-end')).toHaveCount(0);
	await shots(guest, 'card-zerg-other', 'card-mode');
	await openCard(guest, 'pictures');
	await expect(guest.getByTestId('mode-fast')).toBeEnabled();
	await expect(guest.getByTestId('zerg-start')).toHaveCount(0);
});

test('reported numbers appear; a second Zerg moves the first to the fast lane; ending returns to normal', async () => {
	// The numbers arrive through MCP (server tests); the page shows exactly what the card carries.
	await owner.route(`**/v1/tasks/${tasks.invoice}/mode`, async (route) => {
		const response = await route.fetch();
		const body = await response.json();
		await route.fulfill({ response, json: { ...body, zerg: { agents: 7, quotaPercent: 12, reportedAt: new Date().toISOString() } } });
	});
	await openCard(owner, 'invoice');
	await expect(owner.getByTestId('zerg-agents')).toHaveText('7');
	await expect(owner.getByTestId('zerg-quota')).toHaveText('12 von 50 %');
	await shots(owner, 'card-zerg-numbers', 'card-mode');
	// A resize empties a canvas: the strip is redrawn in the same step, never only a frame later (empty strip on a phone).
	await owner.emulateMedia({ reducedMotion: 'reduce' });
	await openCard(owner, 'invoice');
	const afterResize = await owner.getByTestId('card-mode').getByTestId('zerg-runners').evaluate(async (canvas: HTMLCanvasElement) => {
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		return new Promise<boolean>((done) => {
			let first = true;
			// Registered after the strip's own observer, so it looks right after that one has run.
			new ResizeObserver((_, observer) => {
				if (first) return void ((first = false), (canvas.style.width = '90%'));
				observer.disconnect();
				done(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((v, i) => i % 4 === 3 && v > 0));
			}).observe(canvas);
		});
	});
	expect(afterResize, 'strip right after a resize').toBe(true);
	await owner.unrouteAll({ behavior: 'ignoreErrors' });
	await owner.emulateMedia({ reducedMotion: 'reduce' });
	await openCard(owner, 'pictures');
	await owner.getByTestId('zerg-start').click();
	await expect(owner.getByTestId('card-mode')).toHaveAttribute('data-mode', 'zerg', LIVE);
	// Reduced motion: no swarm at all.
	await expect(owner.getByTestId('zerg-swarm')).toHaveCount(0);
	await expect(owner.getByTestId('zerg-moved')).toHaveText('„Rechnung als PDF“ war bisher Zerg und steht jetzt auf Schnellspur.');
	await glance(owner, 'card-zerg-moved');
	await owner.getByTestId('card-close').click();
	await expect(boardCard(owner, 'invoice').getByTestId('mode-tag')).toHaveText('Schnellspur', LIVE);
	await openCard(owner, 'pictures');
	await owner.getByTestId('zerg-end').click();
	await expect(owner.getByTestId('card-mode')).toHaveAttribute('data-mode', 'normal', LIVE);
});

test('a mode that does not load says so and can be loaded again', async () => {
	await owner.route(`**/v1/tasks/${tasks.search}/mode`, (route) => route.abort());
	await openCard(owner, 'search');
	await expect(owner.getByTestId('mode-failed')).toContainText('Der Modus lässt sich gerade nicht laden.');
	await shots(owner, 'card-mode-failed', 'mode-failed');
	await owner.unrouteAll({ behavior: 'ignoreErrors' });
	await owner.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(owner.getByTestId('mode-failed')).toHaveCount(0, LIVE);
	await expect(owner.getByTestId('mode-normal')).toBeEnabled();
});

test('opening a card moves nothing when the mode arrives', async () => {
	for (const [size, viewport] of Object.entries(SIZES)) {
		for (const key of ['search', 'invoice']) {
			await owner.setViewportSize(viewport);
			await owner.emulateMedia({ reducedMotion: 'reduce' });
			if (key === 'invoice') await call(owner, 'put', `/v1/tasks/${tasks.invoice}/mode`, { mode: 'zerg' });
			let release = () => {};
			const held = new Promise<void>((done) => (release = done));
			await owner.route(`**/v1/tasks/${tasks[key]}/mode`, async (route) => {
				await held;
				await route.continue();
			});
			await openCard(owner, key);
			const block = owner.getByTestId('card-mode');
			await expect(owner.getByTestId('card-tabs')).toBeAttached();
			await owner.waitForTimeout(500);
			const before = (await block.boundingBox())!.height;
			if (SHOTS && key === 'search') await owner.screenshot({ path: `${SHOTS}/card-loading-${size}-light.png`, animations: 'disabled' });
			release();
			await expect(owner.getByTestId(key === 'invoice' ? 'zerg-end' : 'zerg-start')).toBeEnabled(LIVE);
			expect((await block.boundingBox())!.height, `${key} ${size}`).toBeCloseTo(before, 0);
			await owner.unrouteAll({ behavior: 'ignoreErrors' });
		}
	}
	await owner.setViewportSize(SIZES.desktop);
});

test('the board shows reported numbers and the list the mode; normal and read-only cards', async () => {
	// Four sets of pictures, six fresh loads each.
	test.setTimeout(360_000);
	// Numbers arrive through MCP (server tests); here the board shows what its task list carries.
	// Every read that carries cards: the board is fed by more than one.
	await owner.route('**/v1/**', async (route) => {
		if (route.request().method() !== 'GET' || /\/v1\/sync\//.test(route.request().url())) return route.fallback();
		const response = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
		if (!response.headers()['content-type']?.includes('json')) return route.fulfill({ response });
		const text = await response.text();
		const body = text ? JSON.parse(text) : null;
		const add = (value: unknown) => {
			if (Array.isArray(value)) value.forEach(add);
			else if (value && typeof value === 'object') {
				const card = value as { id?: string; mode?: string; zerg?: unknown };
				if (card.id === tasks.invoice && card.mode === 'zerg') card.zerg = { agents: 7, quotaPercent: 12, reportedAt: new Date().toISOString() };
				Object.values(value).forEach(add);
			}
		};
		add(body);
		await route.fulfill({ response, body: text ? JSON.stringify(body) : text });
	});
	await owner.goto(`/project/${projectID}/board`);
	await expect(boardCard(owner, 'invoice').getByTestId('zerg-agents')).toHaveText('7', LIVE);
	// The numbers stay inside the card, also in a narrow column.
	for (const viewport of Object.values(SIZES)) {
		await owner.setViewportSize(viewport);
		const card = boardCard(owner, 'invoice');
		const edge = (await card.boundingBox())!;
		for (const id of ['zerg-agents', 'zerg-quota']) {
			const box = (await card.getByTestId(id).boundingBox())!;
			expect(box.x + box.width, `${id} ${viewport.width}`).toBeLessThanOrEqual(edge.x + edge.width - 4);
		}
	}
	await shots(owner, 'board-zerg-numbers', 'zerg-facts');
	await owner.unrouteAll({ behavior: 'ignoreErrors' });
	await owner.goto(`/project/${projectID}/list`);
	await expect(owner.getByTestId('mode-tag').first()).toBeVisible(LIVE);
	await shots(owner, 'list-modes', 'mode-tag');
	await openCard(owner, 'pictures');
	await expect(owner.getByTestId('mode-normal')).toHaveAttribute('aria-pressed', 'true');
	await shots(owner, 'card-normal', 'card-mode');
	const { id } = (await (await guest.request.get('/v1/me')).json()) as { id: string };
	await call(owner, 'put', `/v1/projects/${projectID}/grants`, { principalType: 'person', principalID: id, role: 'read' });
	await openCard(guest, 'pictures');
	await expect(guest.getByTestId('mode-lock')).toBeVisible();
	await expect(guest.getByTestId('zerg-start')).toHaveCount(0);
	await shots(guest, 'card-read-only', 'card-mode');
});

// The start itself, moving: phone and desktop, light and dark, as pictures and as a film (turned into a GIF afterwards).
test('the swarm at both sizes in light and dark', async ({ browser }) => {
	test.skip(!SHOTS, 'evidence only');
	const storageState = await owner.context().storageState();
	for (const [size, viewport] of [['phone', SIZES.phone], ['desktop', SIZES.desktop]] as const) {
		for (const colorScheme of ['light', 'dark'] as const) {
			await call(owner, 'put', `/v1/tasks/${tasks.pictures}/mode`, { mode: 'normal' });
			const context = await browser.newContext({ storageState, viewport, colorScheme, recordVideo: { dir: `${SHOTS}/film-${size}-${colorScheme}`, size: viewport } });
			const page = await context.newPage();
			await openCard(page, 'pictures');
			await page.getByTestId('zerg-start').click();
			await expect(page.getByTestId('zerg-swarm')).toBeAttached();
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${SHOTS}/swarm-${size}-${colorScheme}.png` });
			await expect(page.getByTestId('zerg-swarm')).toHaveCount(0, LIVE);
			await page.waitForTimeout(1_500);
			await context.close();
		}
	}
});
