import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Card modes (card E0F78191): the holder of the quota starts Zerg on a card and sees it on the board; a second person
// sees it but cannot end it. Needs a fresh backend database: scripts/web-check.sh task-mode
// Optional: TASK_MODE_SHOTS=<dir> writes the pictures.
const SHOTS = process.env.TASK_MODE_SHOTS;
const SIZES = { desktop: { width: 1280, height: 860 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } };
const LIVE = { timeout: 20_000 };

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
	await owner.unrouteAll({ behavior: 'ignoreErrors' });
	await owner.emulateMedia({ reducedMotion: 'reduce' });
	await openCard(owner, 'pictures');
	await owner.getByTestId('zerg-start').click();
	await expect(owner.getByTestId('card-mode')).toHaveAttribute('data-mode', 'zerg', LIVE);
	// Reduced motion: no swarm at all.
	await expect(owner.getByTestId('zerg-swarm')).toHaveCount(0);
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
