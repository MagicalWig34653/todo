import { expect, test, type Locator, type Page, type Request, type Route } from './support/systemprotokolle';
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
	view: 'list' | 'board' | 'card' | 'inbox' | 'milestones' | 'timeline' | 'settings' | 'none';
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
const ids = { project: '', me: '', todo: '', done: '', label: '', other: '', milestone: '' };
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
			await expect(card().getByTestId('card-title')).toHaveValue(`${c.title} neu`);
		}
	},
	{
		name: 'Beschreibung ändern', view: 'card',
		before: async () => { await card().getByTestId('card-description-view').click(); await card().getByTestId('card-description-input').fill('Drei Liter, die blaue Packung'); },
		tap: () => card().getByTestId('card-description-input').press('Control+Enter'),
		shows: () => [{ sel: '[data-testid=card-description]', has: 'Drei Liter, die blaue Packung' }],
		kept: async () => {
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
	},
	{
		name: 'Kriterium anlegen', view: 'card',
		before: () => card().getByLabel('Neues Kriterium').fill('Quittung abheften'),
		tap: () => card().getByLabel('Neues Kriterium').press('Enter'),
		shows: () => [{ sel: '[data-testid=criterion]', has: 'Quittung abheften' }],
		named: () => 'Quittung abheften',
		kept: () => expect(card().getByLabel('Neues Kriterium')).toHaveValue('Quittung abheften')
	},
	{
		name: 'Reaktion', view: 'card',
		seed: (c) => api('post', `/v1/tasks/${c.id}/comments`, { body: 'Treffpunkt ist der Hof' }),
		before: () => card().getByTestId('comment').getByTestId('reaction-add').click(),
		tap: () => card().locator('[data-testid=reaction-pick][data-kind=received]').click(),
		shows: () => [{ sel: '[data-testid=reaction][data-kind=received]' }],
		named: () => 'Treffpunkt ist der Hof'
	},
	{
		name: 'Voraussetzung hinzufügen', view: 'card',
		before: async () => {
			await card().getByTestId('side-dependencies').getByRole('button').first().click();
			await card().getByTestId('dependencies').getByRole('combobox').selectOption(ids.other);
		},
		tap: () => card().getByTestId('dependencies').getByRole('button', { name: /hinzufügen/ }).click(),
		shows: () => [{ sel: '[data-testid=dependency]', has: 'Zelt aufbauen' }],
		named: () => 'Zelt aufbauen'
	},
	{
		name: 'Meilenstein der Karte', view: 'card',
		before: () => card().getByTestId('side-milestone').getByRole('button').first().click(),
		tap: () => card().getByTestId('task-milestones').getByRole('combobox').selectOption(ids.milestone),
		shows: () => [{ sel: '[data-testid=task-milestone]', has: 'Sommerfest' }],
		named: () => 'Sommerfest'
	},
	{
		name: 'Fälligkeit setzen', view: 'card',
		before: () => card().getByTestId('side-date').getByRole('button').first().click(),
		tap: () => card().getByTestId('side-date').getByLabel('Fällig').fill(`${day(4)}T12:00`),
		shows: () => [{ sel: '[data-testid=side-due]' }]
	},
	{
		name: 'Erinnerung', view: 'card',
		before: async () => {
			await card().getByTestId('side-reminders').getByRole('button').first().click();
			await card().getByLabel('Neue Erinnerung').fill(`${day(2)}T09:00`);
		},
		tap: () => card().getByRole('button', { name: 'Erinnerung hinzufügen' }).last().click(),
		shows: () => [{ sel: '[data-testid=reminder]' }]
	},
	{
		name: 'Wiederholung', view: 'card', seed: plan(`${day(3)}T11:00:00Z`),
		before: () => card().getByTestId('side-recurrence').getByRole('button').first().click(),
		tap: () => card().getByTestId('recurrence-form').getByRole('combobox').first().selectOption('weekly'),
		shows: () => [{ sel: '[data-testid=side-recurrence-value]' }]
	},
	{
		name: 'Spalte umbenennen', view: 'board',
		seed: (c) => api('post', `/v1/projects/${ids.project}/columns`, { name: `Lager ${c.id.slice(0, 4)}` }),
		before: async (c) => { await columnMenu(c); await page.getByRole('menuitem', { name: 'Umbenennen' }).or(page.getByRole('button', { name: 'Umbenennen' })).first().click(); await page.getByLabel('Spaltenname').fill(`Keller ${c.id.slice(0, 4)}`); },
		tap: () => page.getByLabel('Spaltenname').press('Enter'),
		shows: (c) => [{ sel: '[data-testid=lane-title]', has: `Keller ${c.id.slice(0, 4)}` }],
		named: (c) => `Lager ${c.id.slice(0, 4)}`
	},
	{
		name: 'Spalte färben', view: 'board',
		seed: (c) => api('post', `/v1/projects/${ids.project}/columns`, { name: `Farbe ${c.id.slice(0, 4)}` }),
		before: (c) => columnMenu(c),
		tap: () => page.getByRole('group', { name: 'Farbe' }).getByRole('button').first().click(),
		shows: (c) => [{ sel: `[data-testid=board-lane][data-name="Farbe ${c.id.slice(0, 4)}"] [style*="background"]` }],
		named: (c) => `Farbe ${c.id.slice(0, 4)}`
	},
	{
		name: 'Spalte ordnen', view: 'board',
		seed: (c) => api('post', `/v1/projects/${ids.project}/columns`, { name: `Ende ${c.id.slice(0, 4)}` }),
		before: (c) => columnMenu(c),
		tap: () => page.getByRole('menuitem', { name: 'Nach links' }).or(page.getByRole('button', { name: 'Nach links' })).first().click(),
		// No longer the last column: one with a later place stands behind it.
		shows: (c) => [{ sel: `[data-testid=board-lane][data-name="Ende ${c.id.slice(0, 4)}"] ~ [data-testid=board-lane][data-name]:not([data-name="Offen"])` }],
		named: (c) => `Ende ${c.id.slice(0, 4)}`
	},
	{
		name: 'Meilenstein: Aufgabe zuordnen', view: 'milestones',
		before: (c) => milestone().getByRole('combobox').selectOption(c.id),
		tap: () => milestone().getByRole('button', { name: 'Zuordnen' }).click(),
		shows: (c) => [{ sel: '[data-testid=milestone-task]', has: c.title }]
	},
	{
		name: 'Meilenstein: Aufgabe lösen', view: 'milestones',
		seed: (c) => api('put', `/v1/planning/milestones/${ids.milestone}/tasks/${c.id}`),
		tap: (c) => milestone().getByRole('button', { name: `Aufgabe ${c.title} aus dem Meilenstein lösen` }).click(),
		shows: (c) => [{ sel: '[data-testid=milestone-task]', has: c.title, count: 0 }]
	},
	{
		name: 'Meilenstein anlegen', view: 'milestones',
		before: (c) => page.getByLabel('Neuer Meilenstein').fill(`Abbau ${c.title}`),
		tap: (c) => page.getByLabel('Neuer Meilenstein').press('Enter'),
		shows: (c) => [{ sel: '[data-testid=milestone]', has: `Abbau ${c.title}` }],
		named: (c) => `Abbau ${c.title}`,
		kept: (c) => expect(page.getByLabel('Neuer Meilenstein')).toHaveValue(`Abbau ${c.title}`)
	},
	{
		name: 'Projektfarbe', view: 'list',
		before: async () => { await page.getByTestId('project-more').click(); await page.getByTestId('project-color-open').click(); },
		tap: () => page.getByTestId('color-swatch').nth(3).click(),
		shows: () => [{ sel: '[data-testid=project-color-dialog]', count: 0 }],
		// Nothing to see in the closed dialog; the old colour is checked by the message and the unchanged page.
		back: () => [{ sel: '[data-testid=project-page-head]' }],
		named: () => 'Wochenende'
	},
	{
		name: 'Projektname', view: 'list',
		before: async (c) => { await page.getByTestId('project-page-head').getByRole('button', { name: 'Wochenende' }).click(); await page.getByLabel('Projektname').or(page.getByTestId('project-page-head').getByRole('textbox')).first().fill(`Wochenende ${c.id.slice(0, 4)}`); },
		tap: () => page.getByTestId('project-page-head').getByRole('textbox').press('Enter'),
		shows: (c) => [{ sel: '[data-testid=project-page-head] h2', has: `Wochenende ${c.id.slice(0, 4)}` }],
		named: () => 'Wochenende'
	}
];
const milestone = () => page.getByTestId('milestone').filter({ hasText: 'Sommerfest' });
async function columnMenu(c: Card) {
	const lane = page.locator(`[data-testid=board-lane][data-name$=" ${c.id.slice(0, 4)}"]`);
	await lane.hover();
	await lane.getByTestId('column-menu').click();
}
const german = (n: number) => `${+day(n).slice(8, 10)}.${+day(n).slice(5, 7)}.${day(n).slice(0, 4)}`;

async function open(view: Action['view'], c: Card) {
	const to = { list: `/project/${ids.project}/list`, board: `/project/${ids.project}/board`, card: `/project/${ids.project}/list?card=task:${c.id}`, inbox: '/tasks/inbox', timeline: '/timeline', milestones: `/project/${ids.project}/list`, settings: '/settings/notifications', none: '/' }[view];
	await page.goto(to);
	if (view === 'milestones') {
		await page.getByTestId('project-more').click();
		await page.getByTestId('milestones-open').click();
	}
	const there: Locator = { list: line(c), board: boardCard(c), card: card().getByTestId('card-title'), inbox: page.getByTestId('inbox-item').filter({ hasText: c.title }), timeline: page.getByTestId('timeline-row').filter({ hasText: c.title }), settings: page.getByTestId('pref-badge'), milestones: milestone(), none: page.getByTestId('account-menu') }[view];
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
	// WebKit hands neither `keepalive` requests nor those of a page with a service worker to `page.route`: without this
	// nothing would be delayed or refused there.
	if (browser.browserType().name() === 'webkit') {
		await page.addInitScript(() => {
			const send = window.fetch.bind(window);
			window.fetch = (input, init) => send(input, init && { ...init, keepalive: false });
			if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
		});
		await page.evaluate(async () => void (await Promise.all((await navigator.serviceWorker.getRegistrations()).map((r) => r.unregister()))));
	}
	ids.me = (await api<{ id: string }>('get', '/v1/me')).id;
	ids.project = (await api<{ id: string }>('post', '/v1/projects', { name: 'Wochenende' })).id;
	// Acceptance criteria are shown in projects with the management features.
	const { revision } = await api<{ revision: number }>('get', `/v1/me/project-prefs/${ids.project}`);
	await api('patch', `/v1/me/project-prefs/${ids.project}`, { revision, mode: 'management' });
	ids.todo = (await api<{ id: string }>('post', `/v1/projects/${ids.project}/columns`, { name: 'Offen' })).id;
	ids.done = (await api<{ id: string }>('post', `/v1/projects/${ids.project}/columns`, { name: 'Fertig', isDone: true })).id;
	ids.label = (await api<{ id: string }>('post', '/v1/labels', { name: 'Einkauf' })).id;
	ids.other = (await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Zelt aufbauen', columnID: ids.done })).id;
	ids.milestone = (await api<{ id: string }>('post', '/v1/planning/milestones', { projectID: ids.project, title: 'Sommerfest' })).id;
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
		const atField = a.name === 'Titel ändern' || a.name === 'Beschreibung ändern';
		const message = a.name === 'Projektname' ? page.getByTestId('unsent-text') : atField ? card().getByTestId('field-refused') : a.view === 'timeline' ? page.getByTestId('timeline-detail-error') : page.getByTestId('notice').first();
		await expect(message).toBeVisible({ timeout: 10_000 });
		await expect(message).toContainText(a.name === 'Projektname' ? `Wochenende ${c.id.slice(0, 4)}` : atField ? 'Berechtigung' : (a.named ?? ((x: Card) => x.title))(c));
		// One message, not two.
		if (atField || a.name === 'Projektname') await expect(page.getByTestId('notice')).toHaveCount(0);
		if (a.name === 'Projektname') await message.getByRole('button', { name: 'Verwerfen' }).click();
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
	// A project seen before is painted from the copy on the device. A saved tap must not reset the page then: that took the
	// message of the refused card with it. The copy is written a second after the answer.
	await page.waitForTimeout(1_500);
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
		await line(c).evaluate((e) => e.scrollIntoView({ block: 'center' }));
		const [entry, said] = [(await line(c).boundingBox())!, (await page.getByTestId('notice').boundingBox())!];
		expect(entry.y + entry.height <= said.y || entry.y >= said.y + said.height, 'the notice does not cover the reverted card').toBe(true);
		await shot('handy-zurueckgenommen');
		slow = 'off';
		await open('card', c);
		slow = 'refuse';
		await card().getByTestId('card-title').fill('Wasserkisten und Gläser abholen');
		await card().getByTestId('card-title').press('Enter');
		await expect(card().getByTestId('field-refused')).toBeVisible({ timeout: 10_000 });
		await expect(card().getByTestId('card-title')).toHaveValue('Wasserkisten und Gläser abholen');
		await shot('handy-text-bleibt');
	} finally {
		slow = 'off';
		await page.setViewportSize({ width: 1440, height: 1000 });
	}
});

test('a refusal moves nothing: the same spot still hits the same card', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	try {
		const a = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Tische ausleihen', columnID: ids.todo });
		await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Grill sauber machen', columnID: ids.todo });
		await open('list', a);
		slow = 'refuse';
		// Clear of the dock and of the notice: a covered line would be scrolled by the tap itself.
		await line(a).evaluate((e) => e.scrollIntoView({ block: 'center' }));
		const before = await line(a).boundingBox();
		await line(a).getByRole('checkbox').click();
		await expect(page.getByTestId('notice')).toContainText(a.title);
		await expect(line(a).getByRole('checkbox')).not.toBeChecked();
		expect((await line(a).boundingBox())!.y).toBe(before!.y);
		await shot('handy-hinweis-verschiebt-nichts');
	} finally {
		slow = 'off';
		await page.setViewportSize({ width: 1440, height: 1000 });
	}
});

test('timeline: a refusal after the detail was closed is still said', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Bänke holen', columnID: ids.todo });
	await plan(`${day(2)}T11:00:00Z`)(c);
	await open('timeline', c);
	await page.getByTestId('timeline-row').filter({ hasText: c.title }).click();
	slow = 'refuse';
	await page.getByTestId('timeline-due-plus').click();
	await page.getByRole('button', { name: 'Schließen' }).first().click();
	await expect(page.getByTestId('notice')).toContainText(c.title, { timeout: 10_000 });
	await shot('zurueckgenommen-zeitleiste');
});

test('a refused title stays in its field with the reason, also after a reload', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Salat vorbereiten', columnID: ids.todo });
	await open('card', c);
	slow = 'refuse';
	const title = card().getByTestId('card-title');
	await title.fill('Salat und Kuchen vorbereiten');
	await title.press('Enter');
	await expect(card().getByTestId('field-refused')).toContainText('Berechtigung', { timeout: 10_000 });
	await expect(title).toHaveValue('Salat und Kuchen vorbereiten');
	await shot('feld-bleibt-offen');
	slow = 'off';
	page.once('dialog', (d) => void d.accept());
	await page.reload();
	await expect(title).toHaveValue('Salat und Kuchen vorbereiten', { timeout: 15_000 });
	await card().getByTestId('field-refused').getByRole('button', { name: 'Verwerfen' }).click();
	await expect(title).toHaveValue(c.title);
});

test('two refused titles stay two texts', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Kuchen backen', columnID: ids.todo });
	await open('card', c);
	slow = 'refuse';
	const title = card().getByTestId('card-title');
	for (const text of ['Zwei Kuchen backen', 'Drei Kuchen backen']) {
		await title.fill(text);
		await title.press('Enter');
	}
	await expect(card().getByTestId('unsent-text')).toContainText('Zwei Kuchen backen', { timeout: 15_000 });
	await expect(title).toHaveValue('Drei Kuchen backen');
	await card().getByTestId('unsent-restore').click();
	await expect(title).toHaveValue('Zwei Kuchen backen');
});

test('200 % text on the phone: both buttons of a refused title are on screen', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	try {
		const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Stühle zählen', columnID: ids.todo });
		await open('card', c);
		await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
		slow = 'refuse';
		await card().getByTestId('card-title').fill('Stühle und Bänke zählen');
		await card().getByTestId('card-title').press('Enter');
		const box = card().getByTestId('field-refused');
		await expect(box).toBeVisible({ timeout: 10_000 });
		await box.evaluate((e) => e.scrollIntoView({ block: 'center' }));
		for (const name of ['Nochmal speichern', 'Verwerfen']) await expect(box.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
		await shot('handy-schrift-200-beide-knoepfe');
		slow = 'off';
		await box.getByRole('button', { name: 'Verwerfen' }).click();
	} finally {
		slow = 'off';
		await page.reload();
		await page.setViewportSize({ width: 1440, height: 1000 });
	}
});

test('a refused project name moves nothing below the head', async () => {
	await page.setViewportSize({ width: 390, height: 844 });
	try {
		const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Zelte lüften', columnID: ids.todo });
		await open('list', c);
		const before = await line(c).boundingBox();
		slow = 'refuse';
		await page.getByTestId('project-page-head').getByRole('button', { name: 'Wochenende' }).click();
		await page.getByTestId('project-page-head').getByRole('textbox').fill('Wochenende am See');
		await page.getByTestId('project-page-head').getByRole('textbox').press('Enter');
		const box = page.getByTestId('unsent-text');
		await expect(box).toContainText('Wochenende am See', { timeout: 10_000 });
		await expect(box).toContainText('Berechtigung');
		expect((await line(c).boundingBox())!.y).toBe(before!.y);
		await shot('handy-projektname-abgelehnt');
		slow = 'off';
		await box.getByRole('button', { name: 'Verwerfen' }).click();
	} finally {
		slow = 'off';
		await page.setViewportSize({ width: 1440, height: 1000 });
	}
});

/** The server does what is asked, the answer never arrives; with `offline` it cannot be asked afterwards either. */
async function loseAnswers(path: RegExp, offline: boolean) {
	let lost = false;
	const handler = async (route: Route) => {
		const post = route.request().method() === 'POST';
		if (post && !lost) {
			lost = true;
			await route.fetch();
			return route.abort();
		}
		return offline && lost ? route.abort() : route.fallback();
	};
	await page.route(path, handler);
	return () => page.unroute(path, handler);
}
const comments = async (c: Card) => (await api<{ body: string }[]>('get', `/v1/tasks/${c.id}/comments`)).map((x) => x.body);
const cardsCalled = async (title: string) => (await api<Card[]>('get', `/v1/tasks?projectID=${ids.project}`)).filter((x) => x.title === title).length;

test('a comment whose answer is lost counts as saved, or is "unclear" and is not made twice', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Gäste einladen', columnID: ids.todo });
	await open('card', c);
	const field = card().getByTestId('chat-field').getByRole('textbox');
	const send = async (text: string) => {
		await field.fill(text);
		await card().getByTestId('comment-send').click();
	};
	const url = new RegExp(`/v1/tasks/${c.id}/comments(\\?|$)`);
	let restore = await loseAnswers(url, false);
	await send('Alle sind eingeladen');
	await calm();
	await expect(card().getByTestId('comment').filter({ hasText: 'Alle sind eingeladen' })).toHaveCount(1);
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(field).toHaveValue('');
	expect(await comments(c)).toEqual(['Alle sind eingeladen']);
	await restore();

	restore = await loseAnswers(url, true);
	await send('Bitte Kuchen mitbringen');
	await expect(page.getByTestId('notice')).toContainText('Unklar, ob „Bitte Kuchen mitbringen“ gespeichert wurde.', { timeout: 15_000 });
	await expect(field).toHaveValue('Bitte Kuchen mitbringen');
	await field.scrollIntoViewIfNeeded();
	await shot('antwort-verloren-unklar');
	await restore();
	await card().getByTestId('comment-send').click();
	await calm();
	await expect(card().getByTestId('comment').filter({ hasText: 'Bitte Kuchen mitbringen' })).toHaveCount(1);
	await expect(field).toHaveValue('');
	expect(await comments(c)).toEqual(['Alle sind eingeladen', 'Bitte Kuchen mitbringen']);
});

test('a new card whose answer is lost is there once, also when sent again', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Lampen prüfen', columnID: ids.todo });
	await open('list', c);
	const field = page.getByLabel('Aufgabe hinzufügen in Offen');
	const add = async (title: string) => {
		await field.fill(title);
		await field.press('Enter');
	};
	let restore = await loseAnswers(/\/v1\/tasks(\?|$)/, false);
	await add('Kerzen kaufen');
	await calm();
	await expect(page.getByTestId('task-item').filter({ hasText: 'Kerzen kaufen' })).toHaveCount(1);
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(field).toHaveValue('');
	expect(await cardsCalled('Kerzen kaufen')).toBe(1);
	await restore();

	restore = await loseAnswers(/\/v1\/tasks(\?|$)/, true);
	await add('Fackeln kaufen');
	await expect(page.getByTestId('notice')).toContainText('Unklar, ob „Fackeln kaufen“ gespeichert wurde.', { timeout: 15_000 });
	await expect(field).toHaveValue('Fackeln kaufen');
	await restore();
	await field.press('Enter');
	await calm();
	await expect(page.getByTestId('task-item').filter({ hasText: 'Fackeln kaufen' })).toHaveCount(1);
	expect(await cardsCalled('Fackeln kaufen')).toBe(1);
});

test('criterion, subtask and milestone whose answer is lost are there once, without a message', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Musik planen', columnID: ids.todo });
	await open('card', c);
	const once = async (path: RegExp, act: () => Promise<unknown>) => {
		const restore = await loseAnswers(path, false);
		await act();
		await calm();
		await restore();
		await expect(page.getByTestId('notice')).toHaveCount(0);
	};
	await once(/\/acceptance-criteria$/, async () => {
		await card().getByLabel('Neues Kriterium').fill('Box ist geladen');
		await card().getByLabel('Neues Kriterium').press('Enter');
	});
	await expect(card().getByTestId('criterion').filter({ hasText: 'Box ist geladen' })).toHaveCount(1);
	expect((await api<{ text: string }[]>('get', `/v1/tasks/${c.id}/acceptance-criteria`)).map((x) => x.text)).toEqual(['Box ist geladen']);

	// The first of the two requests of a subtask: without the lookup it would stay a loose card in the project.
	await once(/\/v1\/tasks(\?|$)/, async () => {
		await card().getByTestId('card-subtask-add').click();
		await card().getByPlaceholder('Titel der Unteraufgabe').fill('Kabel suchen');
		await card().getByPlaceholder('Titel der Unteraufgabe').press('Enter');
	});
	await expect(card().getByTestId('card-subtask').filter({ hasText: 'Kabel suchen' })).toHaveCount(1);
	expect((await api<{ subtasks: Card[] }>('get', `/v1/tasks/${c.id}/context`)).subtasks.map((x) => x.title)).toEqual(['Kabel suchen']);
	expect(await cardsCalled('Kabel suchen')).toBe(1);

	await open('milestones', c);
	await once(/\/planning\/milestones(\?|$)/, async () => {
		await page.getByLabel('Neuer Meilenstein').fill('Probe am Freitag');
		await page.getByLabel('Neuer Meilenstein').press('Enter');
	});
	await expect(page.getByTestId('milestone').filter({ hasText: 'Probe am Freitag' })).toHaveCount(1);
	await expect(page.getByLabel('Neuer Meilenstein')).toHaveValue('');
});

type Listed = Card & { labels?: string[]; planning?: { dueAt?: string | null; priority?: number } };
const listed = async (title: string) => (await api<Listed[]>('get', `/v1/tasks?projectID=${ids.project}&includeLabels=true`)).filter((x) => x.title === title);

test('a quick-add line with date, priority and label keeps them when the answer is lost', async () => {
	const c = await api<Card>('post', '/v1/tasks', { projectID: ids.project, title: 'Deko planen', columnID: ids.todo });
	await open('list', c);
	const field = page.getByLabel('Aufgabe hinzufügen in Offen');
	const complete = async (title: string) => {
		// calm() can find nothing on the way before the line's requests have started: wait for the finished card itself.
		await expect
			.poll(async () => {
				const [card] = await listed(title);
				return !!card?.planning?.dueAt && (card.planning.priority ?? 0) > 0 && !!card.labels?.length;
			}, { timeout: 15_000 })
			.toBe(true);
		const [made, ...more] = await listed(title);
		expect(more).toEqual([]);
		expect(made.planning?.dueAt).toBeTruthy();
		expect(made.planning?.priority).toBeGreaterThan(0);
		expect(made.labels).toEqual(['Einkauf']);
	};
	const restore = await loseAnswers(/\/v1\/tasks(\?|$)/, false);
	await field.fill('Girlanden kaufen morgen p1 @Einkauf');
	await field.press('Enter');
	await calm();
	await restore();
	await complete('Girlanden kaufen');
	await expect(page.getByTestId('notice')).toHaveCount(0);
	await expect(field).toHaveValue('');

	// The date does not get through either: said, the text stays, and sending it again completes the one card.
	const planning = /\/v1\/planning\/tasks\//;
	await page.route(planning, (route) => route.abort());
	await field.fill('Ballons kaufen morgen p1 @Einkauf');
	await field.press('Enter');
	await expect(page.getByTestId('notice')).toContainText('„Ballons kaufen morgen p1 @Einkauf“ ist angelegt, aber', { timeout: 15_000 });
	await expect(field).toHaveValue('Ballons kaufen morgen p1 @Einkauf');
	await shot('angaben-fehlen');
	await page.unroute(planning);
	await field.press('Enter');
	await calm();
	await expect(field).toHaveValue('');
	await complete('Ballons kaufen');
});
