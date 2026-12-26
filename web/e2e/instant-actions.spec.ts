import { expect, test, type Locator, type Page, type Request } from './support/systemprotokolle';
import { mkdirSync } from 'node:fs';
import { signedInPage } from './support/session';

// Card AC2D6402: a tap shows its result at once, whatever the server needs. Every request after the tap takes 2 s here
// (writes and reads); from the tap to the result at most 100 ms may pass, and the pressed key is not locked. The second run
// of each action is refused by the server after those 2 s: only this entry springs back, a message names it, typed text stays.
//   scripts/web-check.sh instant-actions      or      scripts/e2e-ci.sh <image> instant-actions:chromium
// All data is made up. Pictures go to $INSTANT_SHOTS, in CI to the artifact `playwright-pictures`; without either none are taken.
const DELAY_MS = 2_000;
const LIMIT_MS = 100;
const SHOTS = process.env.INSTANT_SHOTS ?? (process.env.E2E_PICTURES ? `${process.env.E2E_PICTURES}/sofort` : '');
const json = { headers: { 'Content-Type': 'application/json' } };

type Shown = { sel: string; has?: string; count?: number };
type Card = { id: string; title: string };
interface Action {
	name: string;
	/** Where the card is seen; `card` = its window over the list. */
	view: 'list' | 'board' | 'card' | 'inbox' | 'timeline' | 'settings' | 'none';
	/** What the server has to know before (subtasks, comments, labels …). */
	seed?: (c: Card) => Promise<unknown>;
	/** Steps before the tap that counts (open a menu, type). */
	before?: (c: Card) => Promise<unknown>;
	tap: (c: Card) => Promise<unknown>;
	/** The result as the person sees it. */
	shows: (c: Card) => Shown[];
	/** The pressed control, still there and usable; left out when the tap itself removes it. */
	key?: (c: Card) => string;
	/** The state before, back after a refusal (default: `shows` is gone). */
	back?: (c: Card) => Shown[];
	/** Name in the message of a refusal (default: the title of the card). */
	named?: (c: Card) => string;
	/** Typed text that must still be there after a refusal. */
	kept?: (c: Card) => Promise<unknown>;
}

let page: Page;
let slow: 'off' | 'slow' | 'refuse' = 'off';
const ids = { project: '', me: '', todo: '', done: '', label: '' };
const measured: string[] = [];
/** Requests on their way; the live connection stays open for good and does not count. */
const onTheWay = new Set<Request>();
/** Nothing is on its way any more: the next step neither cuts a request off nor meets a list that is still loading. */
const calm = () => expect.poll(() => onTheWay.size, { timeout: 20_000, intervals: [100] }).toBe(0);

async function api<T>(method: 'post' | 'put' | 'patch' | 'get', path: string, data?: unknown): Promise<T> {
	const r = await page.request[method](path, method === 'get' ? undefined : { ...json, data: data ?? {} });
	expect(r.status(), `${method} ${path}: ${await r.text()}`).toBeLessThan(300);
	const text = await r.text();
	return (text ? JSON.parse(text) : undefined) as T;
}
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const card = () => page.getByTestId('card-detail');
const line = (c: Card) => page.getByTestId('task-item').filter({ hasText: c.title });
const boardCard = (c: Card) => page.locator(`[data-testid=board-card][data-id="${c.id}"]`);
const lane = (name: string, c: Card) => `[data-testid=board-lane][data-name="${name}"] [data-testid=board-card][data-id="${c.id}"]`;
const plan = (dueAt: string) => (c: Card) => api('put', `/v1/planning/tasks/${c.id}`, { dueAt, priority: 0, reminders: [] });

const ACTIONS: Action[] = [
	{
		name: 'Abhaken in der Liste', view: 'list',
		tap: (c) => line(c).getByRole('checkbox').click(),
		shows: (c) => [{ sel: '[data-testid=task-item] .line-through', has: c.title }],
		key: () => '[data-testid=task-item] input[type=checkbox]'
	},
	{
		name: 'Status in der Liste', view: 'list',
		before: async (c) => { await line(c).hover(); await line(c).getByTestId('task-menu').click(); },
		tap: () => page.getByTestId('task-menu-status-in_progress').click(),
		shows: (c) => [{ sel: '[data-testid=task-item]:has([data-testid=task-status])', has: c.title }]
	},
	{
		name: 'Abhaken im Eingang', view: 'inbox',
		tap: (c) => page.getByTestId('inbox-item').filter({ hasText: c.title }).getByRole('checkbox').click(),
		shows: (c) => [{ sel: '[data-testid=inbox-item]', has: c.title, count: 0 }]
	},
	{
		name: 'Abhaken auf dem Board', view: 'board',
		before: (c) => boardCard(c).hover(),
		tap: (c) => boardCard(c).getByTestId('board-card-check').click(),
		shows: (c) => [{ sel: lane('Fertig', c) }]
	},
	{
		name: 'Spalte wechseln', view: 'board',
		before: async (c) => { await boardCard(c).hover(); await boardCard(c).getByTestId('task-menu').click(); },
		tap: () => page.getByRole('menuitem', { name: 'Fertig', exact: true }).or(page.getByRole('button', { name: 'Fertig', exact: true })).first().click(),
		shows: (c) => [{ sel: lane('Fertig', c) }]
	},
	{
		name: 'Karte in einer Spalte anlegen', view: 'list',
		before: (c) => page.getByLabel('Aufgabe hinzufügen in Offen').fill(`Neu bei ${c.title}`),
		tap: () => page.getByLabel('Aufgabe hinzufügen in Offen').press('Enter'),
		shows: (c) => [{ sel: '[data-testid=pending-card], [data-testid=task-item]', has: `Neu bei ${c.title}` }],
		named: (c) => `Neu bei ${c.title}`,
		kept: (c) => expect(page.getByLabel('Aufgabe hinzufügen in Offen')).toHaveValue(`Neu bei ${c.title}`)
	},
	{
		name: 'Abhaken in der Karte', view: 'card',
		tap: () => card().getByTestId('card-done').click(),
		shows: () => [{ sel: '[data-testid=card-done][aria-checked=true]' }, { sel: '[data-testid=card-status-head]', has: 'Erledigt' }],
		key: () => '[data-testid=card-done]'
	},
	{
		name: 'Titel ändern', view: 'card',
		before: (c) => card().getByTestId('card-title').fill(`${c.title} neu`),
		tap: () => card().getByTestId('card-title').press('Enter'),
		shows: (c) => [{ sel: '[data-testid=task-title]', has: `${c.title} neu` }],
		kept: async (c) => {
			await expect(card().getByTestId('unsent-text')).toContainText(`${c.title} neu`);
			await card().getByTestId('unsent-restore').click();
			await expect(card().getByTestId('card-title')).toHaveValue(`${c.title} neu`);
		}
	},
	{
		name: 'Beschreibung ändern', view: 'card',
		before: async () => { await card().getByTestId('card-description-view').click(); await card().getByTestId('card-description-input').fill('Drei Liter, die blaue Packung'); },
		tap: () => card().getByTestId('card-description-input').press('Control+Enter'),
		shows: () => [{ sel: '[data-testid=card-description]', has: 'Drei Liter, die blaue Packung' }],
		kept: async () => {
			await card().getByTestId('unsent-restore').click();
			await expect(card().getByTestId('card-description-input')).toHaveValue('Drei Liter, die blaue Packung');
		}
	},
	{
		name: 'Zuständige Person', view: 'card',
		before: () => expect(card().getByTestId('side-assignee').getByRole('option')).toHaveCount(2),
		tap: () => card().getByTestId('side-assignee').getByRole('combobox').selectOption(ids.me),
		// The line behind the window shows the person too.
		shows: (c) => [{ sel: '[data-testid=task-item]:has([data-testid=assignee-chip])', has: c.title }],
		key: () => '[data-testid=side-assignee] select'
	},
	{
		name: 'Unteraufgabe anlegen', view: 'card',
		before: async () => { await card().getByTestId('card-subtask-add').click(); await card().getByPlaceholder('Titel der Unteraufgabe').fill('Pfand mitnehmen'); },
		tap: () => card().getByPlaceholder('Titel der Unteraufgabe').press('Enter'),
		shows: () => [{ sel: '[data-testid=card-subtask]', has: 'Pfand mitnehmen' }],
		key: () => '[data-testid=card-subtasks] input',
		named: () => 'Pfand mitnehmen',
		kept: () => expect(card().getByPlaceholder('Titel der Unteraufgabe')).toHaveValue('Pfand mitnehmen')
	},
	{
		name: 'Unteraufgabe abhaken', view: 'card',
		seed: async (c) => { const s = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Tasche einpacken' }); await api('put', `/v1/tasks/${s.id}/structure`, { parentTaskID: c.id }); },
		tap: () => card().getByTestId('card-subtask').getByRole('checkbox').click(),
		shows: () => [{ sel: '[data-testid=card-subtask] [role=checkbox][aria-checked=true]' }],
		key: () => '[data-testid=card-subtask] [role=checkbox]',
		named: () => 'Tasche einpacken'
	},
	{
		name: 'Label setzen', view: 'card',
		before: () => card().getByTestId('side-labels').getByRole('button').first().click(),
		tap: () => card().getByTestId('side-labels').getByRole('combobox').selectOption(ids.label),
		shows: () => [{ sel: '[data-testid=task-label]', has: 'Einkauf' }],
		named: () => 'Einkauf'
	},
	{
		name: 'Label entfernen', view: 'card',
		seed: (c) => api('put', `/v1/tasks/${c.id}/labels/${ids.label}`),
		tap: () => card().getByTestId('task-label').getByRole('button').click(),
		shows: () => [{ sel: '[data-testid=task-label]', count: 0 }],
		named: () => 'Einkauf'
	},
	{
		name: 'Kriterium abhaken', view: 'card',
		seed: (c) => api('post', `/v1/tasks/${c.id}/acceptance-criteria`, { text: 'Kassenzettel liegt bei' }),
		tap: () => card().getByTestId('criterion').getByRole('checkbox').click(),
		shows: () => [{ sel: '[data-testid=criterion] .line-through', has: 'Kassenzettel' }, { sel: '[data-testid=criteria-progress]', has: '1 von' }],
		key: () => '[data-testid=criterion] input',
		named: () => 'Kassenzettel liegt bei'
	},
	{
		name: 'Priorität (Termin und Planung)', view: 'card',
		tap: () => card().getByTestId('side-priority').getByRole('combobox').selectOption('3'),
		// The line behind the window gets its chip.
		shows: (c) => [{ sel: '[data-testid=task-item]:has([data-testid=task-chips])', has: c.title }],
		key: () => '[data-testid=side-priority] select',
		back: () => [{ sel: '[data-testid=side-priority] select option:checked', has: 'Keine' }]
	},
	{
		name: 'Fälligkeit entfernen', view: 'card', seed: plan(`${day(3)}T11:00:00Z`),
		tap: () => card().getByTestId('side-due').getByRole('button').click(),
		shows: (c) => [{ sel: '[data-testid=side-due]', count: 0 }, { sel: '[data-testid=task-item]:has([data-testid=task-chips])', has: c.title, count: 0 }]
	},
	{
		name: 'Kommentar schreiben', view: 'card',
		before: () => card().getByTestId('chat-field').getByRole('textbox').fill('Ich bringe auch Brot mit'),
		tap: () => card().getByTestId('comment-send').click(),
		shows: () => [{ sel: '[data-testid=comment]', has: 'Ich bringe auch Brot mit' }],
		named: () => 'Ich bringe auch Brot mit',
		kept: () => expect(card().getByTestId('chat-field').getByRole('textbox')).toHaveValue('Ich bringe auch Brot mit')
	},
	{
		name: 'Kommentar ändern', view: 'card',
		seed: (c) => api('post', `/v1/tasks/${c.id}/comments`, { body: 'Um zehn Uhr' }),
		before: async () => { await card().getByTestId('comment').getByRole('button', { name: 'Bearbeiten' }).click(); await card().getByTestId('comment').getByRole('textbox').fill('Um elf Uhr'); },
		tap: () => card().getByTestId('comment').getByRole('button', { name: 'Speichern' }).click(),
		shows: () => [{ sel: '[data-testid=comment] p', has: 'Um elf Uhr' }],
		back: () => [{ sel: '[data-testid=comment] p', has: 'Um zehn Uhr' }],
		named: () => 'Um zehn Uhr',
		kept: () => expect(card().getByTestId('unsent-text')).toContainText('Um elf Uhr')
	},
	{
		name: 'Zeitleiste: einen Tag später', view: 'timeline', seed: plan(`${day(2)}T11:00:00Z`),
		before: async (c) => { await page.getByTestId('timeline-row').filter({ hasText: c.title }).click(); await expect(page.getByTestId('timeline-due-value')).toContainText(german(2)); },
		tap: () => page.getByTestId('timeline-due-plus').click(),
		shows: () => [{ sel: '[data-testid=timeline-due-value]', has: german(3) }],
		key: () => '[data-testid=timeline-due-plus]',
		named: () => ''
	},
	{
		name: 'Schalter in den Mitteilungen', view: 'settings',
		tap: () => page.getByTestId('pref-badge').click(),
		shows: () => [{ sel: '[data-testid=pref-badge]:not(:checked)' }],
		key: () => '[data-testid=pref-badge]',
		named: () => 'Anzahl offener Rückfragen'
	},
	{
		name: 'Projekt als Favorit', view: 'list',
		before: () => page.getByTestId('project-more').click(),
		tap: () => page.getByRole('menuitem', { name: /Favorit/ }).or(page.getByRole('button', { name: /Favorit/ })).first().click(),
		shows: () => [{ sel: '[data-testid=favorites]', has: 'Wochenende' }],
		named: () => 'Wochenende'
	}
];
const german = (n: number) => `${+day(n).slice(8, 10)}.${+day(n).slice(5, 7)}.${day(n).slice(0, 4)}`;

async function open(view: Action['view'], c: Card) {
	const to = { list: `/project/${ids.project}/list`, board: `/project/${ids.project}/board`, card: `/project/${ids.project}/list?card=task:${c.id}`, inbox: '/tasks/inbox', timeline: '/timeline', settings: '/settings/notifications', none: '/' }[view];
	await page.goto(to);
	const there: Locator = { list: line(c), board: boardCard(c), card: card().getByTestId('card-title'), inbox: page.getByTestId('inbox-item').filter({ hasText: c.title }), timeline: page.getByTestId('timeline-row').filter({ hasText: c.title }), settings: page.getByTestId('pref-badge'), none: page.getByTestId('account-menu') }[view];
	await expect(there).toBeVisible({ timeout: 15_000 });
	if (view === 'card') await expect(card().getByTestId('side-priority')).toBeVisible();
	await calm();
}

/** Time from the event of the tap to the first painted frame that shows the result, and whether the key is locked then. */
async function tapToResult(tap: () => Promise<unknown>, shows: Shown[], key?: string): Promise<{ ms: number; locked: boolean }> {
	await page.evaluate(({ shows, key, giveUp }) => {
		let from: number | undefined;
		const start = (e: Event) => {
			if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Enter') return;
			from ??= performance.now();
		};
		for (const name of ['click', 'change', 'keydown']) addEventListener(name, start, { capture: true });
		const there = (s: { sel: string; has?: string; count?: number }) => {
			const found = [...document.querySelectorAll(s.sel)].filter((x) => !s.has || (x.textContent ?? '').includes(s.has));
			return s.count === undefined ? found.length > 0 : found.length === s.count;
		};
		(window as any).__result = new Promise((done) => {
			const look = () => {
				if (from !== undefined && shows.every(there)) return done({ ms: Math.round(performance.now() - from), locked: !!key && !document.querySelector(`${key}:not(:disabled)`) });
				if (from !== undefined && performance.now() - from > giveUp) return done({ ms: giveUp, locked: !!key && !document.querySelector(`${key}:not(:disabled)`) });
				requestAnimationFrame(look);
			};
			look();
		});
	}, { shows, key, giveUp: 6_000 });
	await tap();
	return page.evaluate(() => (window as any).__result);
}
async function visible(s: Shown) {
	const found = page.locator(s.sel).filter(s.has ? { hasText: s.has } : {});
	if (s.count !== undefined) await expect(found).toHaveCount(s.count);
	else await expect(found.first()).toBeAttached();
}
const gone = (s: Shown): Shown => (s.count === 0 ? { sel: s.sel, has: s.has } : { ...s, count: 0 });

async function shot(name: string) {
	if (!SHOTS) return;
	mkdirSync(SHOTS, { recursive: true });
	await page.evaluate(() => document.fonts.ready);
	for (const scheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme: scheme });
		// Colours fade when the scheme changes; a picture taken meanwhile shows neither of the two.
		await page.waitForTimeout(600);
		await page.screenshot({ path: `${SHOTS}/${name}-${scheme === 'light' ? 'hell' : 'dunkel'}.png`, animations: 'disabled' });
	}
	await page.emulateMedia({ colorScheme: 'light' });
}

test.beforeAll(async ({ browser }) => {
	page = await signedInPage(browser, 'Demo Person');
	page.setDefaultTimeout(10_000);
	await page.setViewportSize({ width: 1440, height: 1000 });
	page.on('request', (r) => void (r.url().includes('/v1/') && !r.url().includes('/v1/sync/') && onTheWay.add(r)));
	for (const over of ['requestfinished', 'requestfailed'] as const) page.on(over, (r) => void onTheWay.delete(r));
	ids.me = (await api<{ id: string }>('get', '/v1/me')).id;
	ids.project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Wochenende' })).id;
	// Acceptance criteria are shown in projects with the management features.
	const { revision } = await api<{ revision: number }>('get', `/v1/me/project-prefs/${ids.project}`);
	await api('patch', `/v1/me/project-prefs/${ids.project}`, { revision, mode: 'management' });
	ids.todo = (await api<{ id: string }>('post', `/v1/projects/${ids.project}/columns`, { name: 'Offen' })).id;
	ids.done = (await api<{ id: string }>('post', `/v1/projects/${ids.project}/columns`, { name: 'Fertig', isDone: true })).id;
	ids.label = (await api<{ id: string }>('post', '/v1/labels', { name: 'Einkauf' })).id;
	await page.route('**/v1/**', async (route) => {
		if (slow === 'off') return route.fallback();
		const mode = slow;
		await new Promise((r) => setTimeout(r, DELAY_MS));
		if (mode === 'refuse' && route.request().method() !== 'GET') return route.fulfill({ status: 403, json: { error: true, reason: 'forbidden' } }).catch(() => undefined);
		return route.fallback().catch(() => undefined);
	});
});
test.beforeEach(() => void (slow = 'off'));
test.afterAll(async () => {
	console.log(`Tippen bis Ergebnis bei ${DELAY_MS} ms Verzögerung:\n${measured.join('\n')}`);
	await page?.context().close();
});

async function prepare(a: Action, c: Card): Promise<void> {
	await a.seed?.(c);
	await open(a.view, c);
	await a.before?.(c);
}

/** All actions in one test: a slow one must not keep the others from being measured. */
async function each(mode: 'slow' | 'refuse', run: (a: Action, c: Card) => Promise<unknown>) {
	const problems: string[] = [];
	for (const [i, a] of ACTIONS.entries()) {
		await test.step(a.name, async () => {
			let c: Card | undefined;
			try {
				c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: `${mode === 'slow' ? 'Milch kaufen' : 'Brot holen'} ${i + 1}`, columnID: ids.todo });
				await prepare(a, c);
				slow = mode;
				await run(a, c);
			} catch (e) {
				problems.push(`${a.name}: ${String((e as Error).message ?? e).split('\n').slice(0, 6).join(' ')}`);
			} finally {
				slow = 'off';
				await calm().catch(() => undefined);
				// A list shows its first page of cards only: the ones of the actions before must not push the next one off it.
				if (c) expect((await page.request.delete(`/v1/tasks/${c.id}`, json)).ok(), 'card deleted').toBe(true);
			}
		});
	}
	expect(problems).toEqual([]);
}

test(`every action shows its result within ${LIMIT_MS} ms and locks no key`, async () => {
	test.setTimeout(400_000);
	await each('slow', async (a, c) => {
		const pictured = a.name === 'Abhaken auf dem Board';
		if (pictured) await shot('board-vor-dem-tippen');
		const saved = page.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/v1/'), { timeout: 15_000 });
		saved.catch(() => undefined);
		const { ms, locked } = await tapToResult(() => a.tap(c), a.shows(c), a.key?.(c));
		measured.push(`${String(ms).padStart(5)} ms${locked ? ', Taste gesperrt' : ''}  ${a.name}`);
		if (pictured) await shot('board-sofort-danach');
		const answer = await saved;
		expect(ms, 'tap to result').toBeLessThanOrEqual(LIMIT_MS);
		expect(locked, 'the pressed key is locked').toBe(false);
		// The answer and the reads after it change nothing on screen.
		expect(answer.ok()).toBe(true);
		slow = 'off';
		await calm();
		for (const s of a.shows(c)) await visible(s);
		await expect(page.getByTestId('notice')).toHaveCount(0);
	});
});

test('a refused action takes back only itself, says so and keeps the text', async () => {
	test.setTimeout(400_000);
	await api('post', '/v1/me/push-prefs', { badge: true });
	await page.request.delete(`/v1/me/favorites/${ids.project}`, json);
	await each('refuse', async (a, c) => {
		const { ms } = await tapToResult(() => a.tap(c), a.shows(c));
		// Shown before the server refused; the limit itself is the matter of the test above.
		expect(ms, 'tap to result').toBeLessThan(DELAY_MS);
		const message = a.view === 'timeline' ? page.getByTestId('timeline-detail-error') : page.getByTestId('notice');
		await expect(message).toBeVisible({ timeout: 10_000 });
		await expect(message).toContainText((a.named ?? ((x: Card) => x.title))(c));
		for (const s of a.back?.(c) ?? a.shows(c).map(gone)) await visible(s);
		if (a.name === 'Kommentar schreiben') await card().getByTestId('chat-field').scrollIntoViewIfNeeded();
		if (a.name === 'Abhaken auf dem Board' || a.name === 'Kommentar schreiben') await shot(`zurueckgenommen-${a.view === 'board' ? 'board' : 'kommentar'}`);
		await a.kept?.(c);
	});
});

test('quick taps on several cards: each counts, a refused one springs back alone', async () => {
	const cards: Card[] = [];
	for (const title of ['Äpfel', 'Birnen', 'Kirschen']) cards.push(await api<Card>('post', '/v1/tasks', { projectID: ids.project, title, columnID: ids.todo }));
	await open('list', cards[0]);
	await page.route(`**/v1/tasks/${cards[1].id}`, async (route) => {
		await new Promise((r) => setTimeout(r, DELAY_MS));
		await route.fulfill({ status: 403, json: { error: true, reason: 'forbidden' } });
	});
	slow = 'slow';
	const from = Date.now();
	for (const c of cards) await line(c).getByRole('checkbox').click();
	for (const c of cards) await expect(line(c).getByRole('checkbox')).toBeChecked();
	expect(Date.now() - from, 'three taps').toBeLessThan(DELAY_MS);
	await expect(page.getByTestId('notice')).toContainText('Birnen');
	await expect(page.getByTestId('notice')).not.toContainText('Äpfel');
	await expect(line(cards[1]).getByRole('checkbox')).not.toBeChecked();
	await expect(line(cards[0]).getByRole('checkbox')).toBeChecked();
	await expect(line(cards[2]).getByRole('checkbox')).toBeChecked();
});

test('a tap back and forth ends where the last tap left it', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Blumen gießen', columnID: ids.todo });
	await open('list', c);
	slow = 'slow';
	const box = line(c).getByRole('checkbox');
	for (const on of [true, false, true]) {
		await box.click();
		await expect(box).toBeChecked({ checked: on, timeout: 500 });
	}
	await expect.poll(async () => (await api<{ task: { status: string } }>('get', `/v1/tasks/${c.id}/context`)).task.status, { timeout: 15_000 }).toBe('done');
	await expect(box).toBeChecked();
	await expect(page.getByTestId('notice')).toHaveCount(0);
});

test('phone, 390 px: ticked at once, the refusal and the kept text are readable', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	try {
		const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Wasserkisten für das Gartenfest abholen', columnID: ids.todo });
		await open('list', c);
		slow = 'refuse';
		const { ms } = await tapToResult(() => line(c).getByRole('checkbox').click(), [{ sel: '[data-testid=task-item] .line-through', has: c.title }]);
		expect(ms).toBeLessThanOrEqual(LIMIT_MS);
		await expect(page.getByTestId('notice')).toContainText(c.title);
		await expect(line(c).getByRole('checkbox')).not.toBeChecked();
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
		await shot('handy-zurueckgenommen');
		slow = 'off';
		await open('card', c);
		slow = 'refuse';
		await card().getByTestId('card-title').fill('Wasserkisten und Gläser abholen');
		await card().getByTestId('card-title').press('Enter');
		await expect(card().getByTestId('unsent-text')).toContainText('Gläser', { timeout: 10_000 });
		await expect(card().getByTestId('card-title')).toHaveValue(c.title);
		await shot('handy-text-bleibt');
	} finally {
		slow = 'off';
		await page.setViewportSize({ width: 1440, height: 1000 });
	}
});
