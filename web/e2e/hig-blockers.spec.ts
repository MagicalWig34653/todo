import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from './support/systemprotokolle';
import { signedInPage } from './support/session';

// Blockers and high findings of the HIG review (card 17A4E197). Needs a fresh backend database, Chromium only.
// Pictures of the fixed views: E2E_PICTURES=<dir> writes them to <dir>/hig-fix.

const SHOTS = process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/hig-fix` : undefined;
const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1180 };
const DESKTOP = { width: 1280, height: 860 };
let page: Page;
let projectID = '';
let taskID = '';

async function post<T>(path: string, data: unknown, method: 'post' | 'put' = 'post'): Promise<T> {
	const r = await page.request[method](path, { headers: { 'Content-Type': 'application/json' }, data });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	return (await r.json().catch(() => ({}))) as T;
}

async function shot(name: string) {
	if (!SHOTS) return;
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
		await page.waitForTimeout(400); // the colours fade over; a picture taken at once mixes both looks
		await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

const settle = async () => {
	await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
	await page.waitForTimeout(500);
};

/** Root font size of the browser at 200 %, as in the review. */
const largeText = (on: boolean) => page.evaluate((v) => (document.documentElement.style.fontSize = v), on ? '200%' : '');

/** Data requests only: the sign-in keeps working while the page's own data is held back or fails. */
const data = (url: URL) => url.pathname.startsWith('/v1/') && !/\/v1\/(me|auth|instance)/.test(url.pathname);

test.beforeAll(async ({ browser }) => {
	if (SHOTS) mkdirSync(SHOTS, { recursive: true });
	page = await signedInPage(browser, 'Jonas Berger');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	projectID = (await post<{ id: string }>('/v1/projects', { name: 'Hofladen-Webshop' })).id;
	const ids: string[] = [];
	for (const title of ['Sortiment erfassen', 'Warenkorb bauen', 'Bezahlseite mit Rechnung und Vorkasse prüfen'])
		ids.push((await post<{ id: string }>('/v1/tasks', { projectID, title, description: 'Kurz beschrieben.' })).id);
	taskID = ids[1];
	await post(`/v1/planning/tasks/${taskID}`, { priority: 2, reminders: [], dueAt: new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z'), plannedAt: null }, 'put');
});
test.afterAll(async () => {
	await page?.context().close();
});

test('graph shows the task titles on a tablet', async () => {
	await page.setViewportSize(TABLET);
	await page.goto(`/project/${projectID}/graph`);
	const title = page.getByTestId('task-graph').getByText('Warenkorb bauen', { exact: true });
	await expect(title).toBeVisible();
	await settle();
	expect((await title.boundingBox())!.width).toBeGreaterThan(90);
	await shot('graph-tablet');
});

test('card invents no date or priority while loading or after a failure', async () => {
	await page.setViewportSize(DESKTOP);
	const card = `/project/${projectID}/list?card=task:${taskID}`;
	const planning = (url: URL) => url.pathname === `/v1/planning/tasks/${taskID}`;
	await page.route(planning, () => new Promise(() => {}));
	await page.goto(card);
	const side = page.getByTestId('planning-side');
	await expect(side).toBeVisible();
	await expect(side.getByTestId('planning-loading')).toBeVisible();
	// A placeholder in the shape of the content, not a line of text.
	await expect(side.getByTestId('planning-loading').locator('[data-slot=card]')).toBeVisible();
	await expect(page.getByTestId('side-priority-select')).toHaveCount(0);
	await shot('card-loading');
	await page.unrouteAll({ behavior: 'ignoreErrors' });

	await page.route(planning, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto(card);
	await expect(side.getByTestId('planning-failed')).toBeVisible();
	await expect(page.getByTestId('side-priority-select')).toHaveCount(0);
	await expect(page.getByTestId('notice').getByRole('button', { name: 'Abbrechen' })).toHaveCount(0);
	await shot('card-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await side.getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByTestId('side-priority-select')).toHaveValue('2');
	await expect(page.getByTestId('side-due')).toBeVisible();
});

test('teams show no empty text while loading or after a failure', async () => {
	await page.setViewportSize(PHONE);
	const teams = (url: URL) => url.pathname.startsWith('/v1/teams') || url.pathname.startsWith('/v1/team-invitations');
	await page.route(teams, () => new Promise(() => {}));
	await page.goto('/settings/teams');
	await expect(page.getByTestId('teams-loading')).toBeVisible();
	await expect(page.getByText('Du bist noch in keinem Team.')).toHaveCount(0);
	await shot('teams-loading');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.route(teams, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto('/settings/teams');
	await expect(page.getByTestId('teams-failed')).toBeVisible();
	await expect(page.getByText('Du bist noch in keinem Team.')).toHaveCount(0);
	// Said once, where it happened.
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await shot('teams-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.getByTestId('teams-failed').getByRole('button', { name: 'Erneut versuchen' }).click();
	await expect(page.getByText('Du bist noch in keinem Team.')).toBeVisible();
});

test('pipeline shows no empty text while loading or after a failure', async () => {
	await page.setViewportSize(DESKTOP);
	await page.goto('/pipeline');
	await expect(page.getByText('Gerade ist nichts unterwegs.')).toBeVisible();
	const seats = (url: URL) => url.pathname === '/v1/seats';
	const view = page.getByTestId('pipeline-view');
	// The kept answer is empty; while it is read again nothing may claim that nothing is going on.
	await page.route(seats, () => new Promise(() => {}));
	await page.goto('/pipeline');
	await expect(view.getByTestId('pipeline-loading')).toBeVisible();
	await expect(page.getByText('Gerade ist nichts unterwegs.')).toHaveCount(0);
	await shot('pipeline-loading');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
	await page.route(seats, (route) => route.fulfill({ status: 500, json: {} }));
	await page.goto('/pipeline');
	await expect(view.getByRole('alert')).toBeVisible();
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(page.getByText('Gerade ist nichts unterwegs.')).toHaveCount(0);
	await expect(view.getByText('Leer', { exact: true })).toHaveCount(0);
	await shot('pipeline-failed');
	await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('costs name the next step in plain words with a link', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/costs');
	const setup = page.getByTestId('costs-setup');
	await expect(setup).toBeVisible();
	await expect(setup).not.toContainText(/report_usage|MCP|Sammler/);
	await settle();
	await shot('costs-empty');
	await setup.getByRole('link', { name: 'Claude Code verbinden' }).click();
	await expect(page).toHaveURL(/\/settings\/agent-access#mcp/);
});

// Already there before this card (decision of 1.11.2026: an account is locked and anonymized, nothing is deleted); proof only.
test('the own account can be closed after a confirmation', async () => {
	await page.setViewportSize(PHONE);
	await page.goto('/settings/data');
	await settle();
	await page.getByTestId('data-lock-start').scrollIntoViewIfNeeded();
	await shot('account-close');
	await page.getByTestId('data-lock-start').click();
	await page.getByTestId('data-lock-next').click();
	await expect(page.getByTestId('data-lock-confirm')).toBeDisabled();
	await shot('account-close-confirm');
});

/** Segment labels that are cut off, words broken across two lines and the sideways overflow of the page. */
/** The size of every element with text of its own, before the root font doubles. */
const rememberSizes = () =>
	page.evaluate(() => {
		for (const e of document.querySelectorAll<HTMLElement>('body *'))
			if ([...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) e.dataset.size = String(parseFloat(getComputedStyle(e).fontSize));
	});

const largeTextProblems = () =>
	page.evaluate(() => {
		const seen = (e: Element) => e.getBoundingClientRect().width > 1 && getComputedStyle(e).visibility !== 'hidden';
		const cut = [...document.querySelectorAll('[data-slot=segmented] button, [role=tab]')]
			.filter((b) => seen(b) && b.scrollWidth > b.clientWidth + 1)
			.map((b) => `${b.textContent!.trim()} (${b.scrollWidth} in ${b.clientWidth}, label ${b.querySelector('[data-label]')?.getBoundingClientRect().width.toFixed(1)}, stacked ${!!b.closest('[data-stacked]')})`);
		// The raised key behind the chosen segment holds the whole word.
		const loose = [...document.querySelectorAll('[data-slot=segmented]')].filter(seen).flatMap((well) => {
			const thumb = well.querySelector('.slide-thumb')?.getBoundingClientRect();
			const label = well.querySelector('button[aria-pressed=true] [data-label], button[aria-selected=true] [data-label]');
			if (!thumb || !label) return [];
			const range = document.createRange();
			range.selectNodeContents(label);
			const text = range.getBoundingClientRect();
			return text.top < thumb.top - 1 || text.bottom > thumb.bottom + 1 ? [`${label.textContent!.trim()} (${Math.round(text.height)} in ${Math.round(thumb.height)})`] : [];
		});
		// Every tab of a tab bar is on screen with text that grew with the rest.
		const tabs = [...document.querySelectorAll('[data-testid=tasks-segments] [role=tab]')]
			.filter((tab) => tab.getBoundingClientRect().right > innerWidth + 1 || parseFloat(getComputedStyle(tab).fontSize) < 26)
			.map((tab) => tab.textContent!.trim());
		const broken: string[] = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const e = n.parentElement!;
			// An id in a code box may break anywhere. Hyphenated text breaks at syllables, not letter by letter.
			if (!seen(e) || e.closest('.sr-only,[aria-hidden=true],option,select,code') || getComputedStyle(e).hyphens === 'auto') continue;
			// Whole words of up to 12 letters; a longer compound may not fit on one line at this size and has to wrap.
			for (const m of n.textContent!.matchAll(/(?<!\p{L})\p{L}{2,12}(?!\p{L})/gu)) {
				const range = document.createRange();
				range.setStart(n, m.index);
				range.setEnd(n, m.index + m[0].length);
				if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) broken.push(`${m[0]} in "${n.textContent!.trim().slice(0, 60)}"`);
			}
		}
		// Text that kept its size although the root font doubled (`rememberSizes`). The phone dock is a fixed bar, like a system tab bar.
		const fixed = [...document.querySelectorAll<HTMLElement>('[data-size]')]
			.filter((e) => seen(e) && e.checkVisibility() && !e.closest('[data-testid=phone-dock],.sr-only,[aria-hidden=true],code') && parseFloat(getComputedStyle(e).fontSize) <= Number(e.dataset.size))
			.map((e) => `${e.textContent!.trim().slice(0, 40)} (${e.dataset.size}px)`);
		// The names in the bar at the bottom stay inside their own tab.
		const nav = [...document.querySelectorAll('[data-testid=phone-dock] button[data-testid^=tab-] > span:last-child')]
			.filter((label) => {
				const tab = label.parentElement!.getBoundingClientRect();
				const name = label.getBoundingClientRect();
				return name.width > 0 && (name.left < tab.left - 0.5 || name.right > tab.right + 0.5);
			})
			.map((label) => label.textContent!.trim());
		const overflowX = Math.max(0, document.documentElement.scrollWidth - innerWidth);
		// The outermost elements that stick out on the right, so a failure names its cause.
		const sticks = (e: Element) => e.getBoundingClientRect().right > innerWidth + 1;
		// Inside a row that scrolls or clips sideways, sticking out is intended.
		const clipped = (e: Element) => {
			for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true;
			return false;
		};
		const wide = overflowX
			? [...document.body.querySelectorAll('*')]
					.filter((e) => seen(e) && sticks(e) && !sticks(e.parentElement!) && !clipped(e))
					.map((e) => `${e.tagName.toLowerCase()} ${e.getAttribute('data-testid') ?? ''} ${e.getAttribute('class')?.slice(0, 90) ?? ''} ${Math.round(e.getBoundingClientRect().right)}`)
					.slice(0, 6)
			: [];
		return { cut: [...new Set(cut)], loose, tabs, broken: [...new Set(broken)], overflowX, wide, fixed: [...new Set(fixed)], nav };
	});

test('phone at 200 % text: segments readable, nothing overflows, no word broken apart', async () => {
	test.setTimeout(300_000);
	await page.setViewportSize(PHONE);
	const problems: Record<string, unknown> = {};
	for (const [name, path] of [
		['home', '/'], ['tasks', '/tasks'], ['board', `/project/${projectID}/board`], ['list', `/project/${projectID}/list`],
		['card', `/project/${projectID}/list?card=task:${taskID}`], ['profile', '/settings/profil'],
		['calendar', '/tasks/calendar'], ['for-you', '/for-you'], ['costs', '/costs'], ['chat', `/project/${projectID}/chat`], ['deploy', `/project/${projectID}/deploy`],
		['appearance', '/settings/appearance'], ['data', '/settings/data'], ['teams', '/settings/teams'], ['pipeline', '/pipeline']
	]) {
		await page.goto(path);
		await settle();
		await rememberSizes();
		await largeText(true);
		await page.waitForTimeout(600);
		const found = await largeTextProblems();
		if (found.cut.length || found.loose.length || found.tabs.length || found.broken.length || found.fixed.length || found.nav.length || found.overflowX) problems[name] = found;
		await shot(`large-${name}`);
		// Switches further down get their own picture.
		if (['appearance', 'for-you', 'calendar', 'costs', 'chat'].includes(name)) {
			const control = page.locator('[data-slot=segmented]').last();
			if (await control.count()) {
				await control.evaluate((e) => e.scrollIntoView({ block: 'center' }));
				await shot(`large-${name}-switch`);
			}
		}
		// The long consent text and the account section sit further down.
		if (name === 'data') {
			await page.getByTestId('voice-consent').evaluate((box) => box.scrollIntoView({ block: 'start' }));
			await shot('large-data-consent');
		}
		if (name === 'profile') {
			await page.getByText('Jonas Berger').last().scrollIntoViewIfNeeded();
			await shot('large-profile-name');
		}
		await largeText(false);
	}
	expect(problems).toEqual({});
});
