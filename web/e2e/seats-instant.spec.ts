import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { textContrast } from './support/contrast';
import { recordPageErrors } from './support/pageErrors';
import { signedInPage } from './support/session';

/** Let resize/theme/scroll rendering and finite CSS transitions finish before measuring or recording the layout. */
async function settleLayout(page: Page) {
	await page.evaluate(async () => {
		await document.fonts.ready;
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)));
	});
}

// Card 0812C8D9: the owner hands a card to the instant seat ("Sofort-Platz") by button and search, without drag and drop
// (contracts/seats.yaml 1.4.0). Real backend, fresh database:
//   scripts/web-check.sh seats-instant
// E2E_INSTANT_SHOTS=<dir> writes the screenshots (390 and 1280 px, light and dark).
test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'block' });

const SHOTS = process.env.E2E_INSTANT_SHOTS ?? '';
const json = { headers: { 'Content-Type': 'application/json' } };
let page: Page;
let projectID = '';
const ids: Record<string, string> = {};
const titles = {
	wanted: 'Kontaktformular: Absenden bleibt hängen',
	second: 'Kontaktseite auf dem Handy prüfen',
	done: 'Kontaktdaten im Impressum ändern'
};
const problems: string[] = [];

async function call<T>(method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> {
	const r = await page.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.ok(), `${method} ${url} ${r.status()} ${await r.text()}`).toBeTruthy();
	return (await r.json().catch(() => ({}))) as T;
}

/** The seat report has a write limit of one per 5 s. */
async function report(seats: Record<string, unknown>[], queue: Record<string, unknown>[] = []) {
	await expect(async () => {
		const nextReset = new Date(Date.now() + 3 * 3_600_000).toISOString();
		await call('put', '/v1/seats', { header: { ampel: 'gruen', freeForBrain: 1.5, codexUsedPct: 34, codexAllowedPct: 50, nextReset }, seats, queue });
	}).toPass({ timeout: 15_000, intervals: [1000] });
}
const worker = { id: 'claude-1', kind: 'claude', state: 'free' };
const instantFree = { id: 'sofort', kind: 'instant', state: 'free' };

const tile = () => page.locator('[data-testid="seat-tile"][data-kind="instant"]');
const choose = () => tile().getByRole('button', { name: 'Karte wählen' });
const search = () => tile().getByRole('searchbox', { name: 'Karte suchen' });
const hit = (title: string) => tile().getByRole('button', { name: title });
const withdraw = () => tile().getByRole('button', { name: 'Zurücknehmen' });

/** Nothing scrolls sideways. Polled, because the layout follows a window resize a moment later; a failure names the elements. */
async function noSideways(page_: Page = page) {
	await expect
		.poll(() =>
			page_.evaluate(() => {
				const edge = document.documentElement.clientWidth;
				if (document.documentElement.scrollWidth <= edge) return [];
				return [...document.querySelectorAll('body *')]
					.filter((el) => el.getBoundingClientRect().right > edge + 1)
					.slice(0, 6)
					.map((el) => `${el.tagName} ${el.getAttribute('data-testid') ?? el.getAttribute('class')} → ${Math.round(el.getBoundingClientRect().right)}/${edge}`);
			})
		)
		.toEqual([]);
}

/** Switches the device scheme and waits until the app has followed. */
async function scheme(mode: 'light' | 'dark', page_: Page = page) {
	await page_.emulateMedia({ colorScheme: mode, reducedMotion: 'reduce' });
	if (mode === 'dark') await expect(page_.locator('html')).toHaveClass(/\bdark\b/);
	else await expect(page_.locator('html')).not.toHaveClass(/\bdark\b/);
}

/** The state badge is readable in both schemes (polled: colours settle after a switch). */
async function readableBadge() {
	const badge = tile().getByTestId('seat-state');
	for (const mode of ['dark', 'light'] as const) {
		await scheme(mode);
		const colours = await badge.evaluate((el) => `${getComputedStyle(el).color} on ${getComputedStyle(el).backgroundColor} (${el.className})`);
		await expect.poll(() => textContrast(badge), { message: `${mode}: ${colours}` }).toBeGreaterThanOrEqual(4.5);
	}
}

async function shots(name: string, page_: Page = page, focus: Locator | 'top' = tile()) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	const before = page_.viewportSize()!;
	for (const mode of ['light', 'dark'] as const) {
		await scheme(mode, page_);
		for (const width of [390, 1280]) {
			await page_.setViewportSize({ width, height: width === 390 ? 844 : 900 });
			// The window as the person sees it (a full-page picture would put the sticky bar into the middle on the phone).
			await noSideways(page_);
			// The layout follows a window resize a moment later, so scroll until the subject stays on screen.
			await expect(async () => {
				if (focus === 'top') await page_.evaluate(() => window.scrollTo(0, 0));
				else await focus.evaluate((el) => el.scrollIntoView({ block: 'center' }));
				await settleLayout(page_);
				if (focus !== 'top') await expect(focus).toBeInViewport({ ratio: 0.95, timeout: 1 });
			}).toPass({ timeout: 10_000 });
			await page_.screenshot({ path: `${SHOTS}/${name}-${width}-${mode === 'dark' ? 'dunkel' : 'hell'}.png`, animations: 'disabled' });
		}
	}
	await scheme('light', page_);
	await page_.setViewportSize(before);
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Lino');
	await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
	recordPageErrors(page, problems);
	projectID = (await call<{ id: string }>('post', '/v1/projects', { name: 'Kubus Website' })).id;
	for (const [key, title] of Object.entries(titles)) ids[key] = (await call<{ id: string }>('post', '/v1/tasks', { projectID, title })).id;
	const done = await page.request.patch(`/v1/tasks/${ids.done}`, { ...json, data: { status: 'done', version: 1 } });
	expect(done.ok(), await done.text()).toBeTruthy();
	await report([worker, instantFree]);
});

test.afterAll(async () => {
	expect(problems).toEqual([]);
	await page.context().close();
});

test('the way there: "Für dich", then "Mehr", then "Plätze" (navigation since PR #38)', async () => {
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
		await page.goto('/');
		await page.getByTestId(width < 1024 ? 'tab-forYou' : 'area-forYou').click();
		const entry = page.getByRole('navigation', { name: 'Weitere Ansichten' }).getByRole('link', { name: 'Plätze', exact: true });
		await expect(entry).toBeVisible();
		await entry.click();
		await expect(tile()).toContainText('Frei');
	}
	await page.goto('/for-you');
	const more = page.getByRole('navigation', { name: 'Weitere Ansichten' });
	await expect(more).toBeVisible();
	await shots('0a-weg-fuer-dich', page, more);
	await page.goto('/seats');
	await expect(tile()).toContainText('Frei');
	await shots('0b-erster-bildschirm', page, 'top');
});

test('keyboard only: choose a card, the seat is taken, it stays after a reload, and it can be taken back', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/seats');
	await expect(tile()).toContainText('Frei');
	await expect(tile(), 'the tile promises nothing the Brain does not do yet').toContainText('Noch holt das Brain Karten von hier nicht selbst ab');
	await expect(page.getByTestId('seats-summary')).toContainText('2 von 2 Plätzen frei');
	await shots('1-frei');

	await choose().focus();
	await page.keyboard.press('Enter');
	await expect(search()).toBeFocused();
	// Without typing there is already something to choose from (open cards only).
	await expect(tile()).toContainText('Wähle eine offene Karte (zuletzt geänderte zuerst) oder suche');
	await expect(tile().getByRole('list', { name: 'Gefundene Karten' }).getByRole('button').first(), 'the last changed card first, not the internal ID').toContainText(titles.second);
	await expect(hit(titles.wanted)).toBeVisible();
	await expect(hit(titles.second)).toBeVisible();
	await expect(hit(titles.done)).toHaveCount(0);
	await shots('1b-hinweis');
	await page.keyboard.type('Kontakt');
	await expect(hit(titles.wanted)).toBeVisible();
	await expect(hit(titles.second)).toBeVisible();
	await expect(hit(titles.done), 'a finished card cannot be started').toHaveCount(0);
	await shots('2-auswahl');

	await hit(titles.wanted).focus();
	await page.keyboard.press('Enter');
	await expect(tile().getByTestId('seat-state')).toHaveText('Gewählt');
	await expect(tile()).toContainText('Kubus Website');
	await expect(tile()).toContainText(titles.wanted);
	await expect(tile()).toContainText('Noch nicht gestartet. Das Brain holt Karten von hier noch nicht selbst ab');
	await expect(withdraw(), 'focus stays on the seat').toBeFocused();
	await expect(page.getByTestId('seats-summary')).toContainText('1 von 2 Plätzen frei · 0 belegt · 1 Karte gewählt');
	await expect(choose()).toHaveCount(0);
	await readableBadge();

	await page.reload();
	await expect(tile()).toContainText(titles.wanted);
	await shots('3-gewaehlt');
	// The card opens from the seat.
	await tile().getByRole('button', { name: new RegExp(titles.wanted) }).click();
	await expect(page.getByRole('dialog', { name: titles.wanted })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);

	await withdraw().focus();
	await page.keyboard.press('Enter');
	await expect(choose(), 'focus returns to the choose button').toBeFocused();
	await expect(tile()).toContainText('Frei');
	await expect(tile()).not.toContainText(titles.wanted);
});

test('phone: choose by tap, targets are large enough; no hit, closing and a refused card are named', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/seats');
	await choose().click();
	expect((await search().boundingBox())!.height).toBeGreaterThanOrEqual(40);

	await search().fill('gibtesnicht');
	await expect(tile()).toContainText('Keine offene Karte gefunden');
	await shots('4-kein-treffer');

	// Search running (the answer is held back) and search failed, with one press to repeat it.
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(/\/search\?/, async (route) => {
		await held;
		await route.continue();
	});
	await search().fill('Absenden');
	await expect(tile()).toContainText('Suche läuft');
	await shots('4b-suche-laeuft');
	release();
	await expect(hit(titles.wanted)).toBeVisible();
	await page.unroute(/\/search\?/);

	await page.route(/\/search\?/, (route) => route.abort());
	await search().fill('Kontakt');
	const retry = tile().getByRole('button', { name: 'Erneut versuchen' });
	await expect(tile()).toContainText('Die Suche hat nicht geklappt');
	expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(40);
	await shots('4c-suche-fehlgeschlagen');
	await page.unroute(/\/search\?/);
	await retry.click();
	await expect(hit(titles.wanted)).toBeVisible();
	await expect(search()).toBeFocused();

	await tile().getByRole('button', { name: 'Abbrechen' }).click();
	await expect(choose()).toBeFocused();
	await choose().click();
	await search().fill('Handy');
	const second = hit(titles.second);
	await expect(second).toBeVisible();
	expect((await second.boundingBox())!.height).toBeGreaterThanOrEqual(40);
	await noSideways();

	// The card is finished elsewhere between search and tap: the server refuses, the seat says why.
	const done = await page.request.patch(`/v1/tasks/${ids.second}`, { ...json, data: { status: 'done', version: 1 } });
	expect(done.ok(), await done.text()).toBeTruthy();
	await second.click();
	await expect(tile().getByRole('alert')).toHaveText(`„${titles.second}“ ist schon erledigt. Wähle eine andere Karte.`);
	await expect(tile(), 'one message, not two').not.toContainText('Keine offene Karte gefunden');
	await expect(second, 'a refused card is no longer offered').toHaveCount(0);
	await expect(tile().getByTestId('seat-state')).toHaveText('Frei');
	await shots('5-fehler');

	await search().fill('Absenden');
	await hit(titles.wanted).click();
	await expect(tile().getByTestId('seat-state')).toHaveText('Gewählt');
	expect((await withdraw().boundingBox())!.height).toBeGreaterThanOrEqual(40);
	await noSideways();
});

test('with a queue (card 15E7AF83): the box says the seat is taken and no queued job can be started on top', async () => {
	await page.setViewportSize({ width: 1280, height: 900 });
	// The other seat is taken, so the queued job really has nowhere to start (picture 6 must not contradict itself).
	const taken = { ...worker, state: 'running', projectID, taskID: ids.second, project: 'Kubus Website', card: titles.second, since: new Date().toISOString() };
	await report([taken, instantFree], [{ id: 'f-1', type: 'folge', rank: 1, card: 'Zahlungsseite prüfen', reason: 'Startet beim nächsten freien Platz.' }]);
	await page.goto('/seats');
	await expect(page.getByTestId('seats-summary')).toContainText('0 von 2 Plätzen frei · 1 belegt · 1 Karte gewählt');
	await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
	await page.getByRole('button', { name: 'Bereit', exact: true }).click();
	const box = page.getByTestId('queue-slot');
	await expect(box).toHaveAttribute('data-state', 'busy');
	await expect(box).toContainText('Gewählt');
	await expect(box).not.toContainText(titles.wanted);
	await expect(page.getByRole('button', { name: /Sofort starten/ })).toHaveCount(0);
	await shots('6-mit-warteschlange');

	await page.goto('/seats');
	await withdraw().click();
	await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
	await page.getByRole('button', { name: 'Bereit', exact: true }).click();
	await expect(box).toHaveAttribute('data-state', 'free');
	// Wished from the queue: the seat is promised, so no card is offered by hand.
	await page.getByRole('button', { name: /Sofort starten/ }).click();
	await expect(box).toHaveAttribute('data-state', 'starting');
	await page.goto('/seats');
	await expect(choose()).toHaveCount(0);

	await report([worker, instantFree]);
	await page.reload();
	await choose().click();
	await search().fill('Absenden');
	await hit(titles.wanted).click();
	await expect(tile().getByTestId('seat-state')).toHaveText('Gewählt');
});

test('when the seat reports the card as running, the request is fulfilled and the seat shows the work', async () => {
	await report([worker, { ...instantFree, state: 'running', projectID, taskID: ids.wanted, project: 'Kubus Website', card: titles.wanted, since: new Date().toISOString() }]);
	await page.goto('/seats');
	await expect(tile().getByTestId('seat-state')).toHaveText('Belegt');
	await expect(tile().getByTestId('seat-name'), 'the same name as while free').toHaveText('Dein Platz');
	await expect(tile()).not.toContainText('Noch nicht gestartet');
	await expect(choose()).toHaveCount(0);
	await expect(withdraw()).toHaveCount(0);
	await shots('7-laeuft');
});

test('a report without an instant seat still offers it without counting it; a blocked one names the reason and offers nothing', async () => {
	await report([worker]);
	await page.goto('/seats');
	await expect(choose()).toBeVisible();
	await expect(page.getByTestId('seats-summary')).toContainText('1 von 1 Platz frei');

	await report([worker, { ...instantFree, state: 'blocked', blockReason: 'Maschine belastet' }]);
	await page.reload();
	await expect(tile()).toContainText('Maschine belastet');
	await expect(choose()).toHaveCount(0);
	await expect(tile(), 'a blocked seat says how it goes on').toContainText('erst wieder wählen, wenn das Brain den Platz freigibt');
	await shots('8-gesperrt');
});

test('a card waiting on a blocked seat says why it does not start and can be taken back', async () => {
	await report([worker, instantFree]);
	await page.reload();
	await choose().click();
	await search().fill('Absenden');
	await hit(titles.wanted).click();
	await expect(tile().getByTestId('seat-state')).toHaveText('Gewählt');
	await report([worker, { ...instantFree, state: 'blocked', blockReason: 'Maschine belastet' }]);
	await page.reload();
	await expect(tile().getByTestId('seat-state')).toHaveText('Gesperrt');
	await expect(tile()).toContainText('Maschine belastet');
	await expect(tile()).toContainText('Startet nicht: Der Platz ist gesperrt');
	await shots('9-gesperrt-mit-karte');
	await withdraw().click();
	await expect(tile()).not.toContainText(titles.wanted);
});

test('a card the owner may only read is refused by name', async ({ browser }) => {
	await report([worker, instantFree]);
	const invite = (await call<{ token: string }>('post', '/v1/invitations')).token;
	const vaty = await signedInPage(browser, 'Vaty', invite);
	const asVaty = async <T>(method: 'post' | 'put' | 'get', url: string, data?: unknown): Promise<T> => {
		const r = await vaty.request[method](url, method === 'get' ? undefined : { ...json, data: data ?? {} });
		expect(r.ok(), `${method} ${url} ${r.status()} ${await r.text()}`).toBeTruthy();
		return (await r.json().catch(() => ({}))) as T;
	};
	const me = (await call<{ id: string }>('get', '/v1/me')).id;
	const vatyID = (await asVaty<{ id: string }>('get', '/v1/me')).id;
	const teamID = (await call<{ id: string }>('post', '/v1/teams', { name: 'LAB' })).id;
	await call('put', `/v1/teams/${teamID}/members`, { userID: vatyID, isAdmin: false });
	await asVaty('post', `/v1/teams/${teamID}/accept`);
	const foreign = (await asVaty<{ id: string }>('post', '/v1/projects', { name: 'Formular-Backend' })).id;
	const title = 'Versandprotokoll nachziehen';
	await asVaty('post', '/v1/tasks', { projectID: foreign, title });
	await asVaty('put', `/v1/projects/${foreign}/grants`, { principalType: 'person', principalID: me, role: 'read' });
	await vaty.context().close();

	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/seats');
	await choose().click();
	await search().fill('Versandprotokoll');
	await hit(title).click();
	await expect(tile().getByRole('alert')).toHaveText(`„${title}“ darfst du nur lesen. Wähle eine Karte, die du bearbeiten darfst.`);
	await expect(tile().getByTestId('seat-state')).toHaveText('Frei');
	await shots('10-nur-lesbar');
});

test('many open cards: the eight changed last are offered, and the list says there are more', async () => {
	const names = ['Startseite', 'Preise', 'Über uns', 'Referenzen', 'Karriere', 'Datenschutz', 'Fußzeile', 'Suche', 'Anfahrt', 'Newsletter'];
	for (const name of names) await call('post', '/v1/tasks', { projectID, title: `${name} überarbeiten` });
	await report([worker, instantFree]);
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/seats');
	await choose().click();
	const offered = tile().getByRole('list', { name: 'Gefundene Karten' }).getByRole('button');
	await expect(offered).toHaveCount(8);
	await expect(offered.first()).toContainText('Newsletter überarbeiten');
	await expect(offered.last()).toContainText('Über uns überarbeiten');
	await expect(tile()).toContainText('Es gibt weitere offene Karten');
	await shots('11-viele-karten', page, tile().getByRole('list', { name: 'Gefundene Karten' }));
});
