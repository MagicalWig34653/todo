/**
 * Cards with instant effect (`instant`): every view shows its cards through `showTask`/`showTasks`/`showProject`, every
 * change goes through `changeTask`/`assignTask`/`placeTask`. A card changed anywhere is then changed everywhere at once.
 */
import { api, ApiError, type BoardColumn, type BoardResponse, type PlanningTask, type Task } from './api.js';
import { newestSaved, noteSaved, withoutHandled } from './handled.js';
import { instant } from './instant.svelte.js';

type Refresh = (() => unknown)[];
export const taskKey = (id: string) => `task:${id}`;

/** The card as the person left it: newest saved state plus what is still on its way. The same object when nothing changed. */
export const showTask = (task: Task): Task => instant.show(taskKey(task.id), withoutHandled(task));

const same = <T>(before: T[], after: T[]) => before.length === after.length && before.every((x, i) => x === after[i]);
export function showTasks(tasks: Task[]): Task[] {
	const known = withoutHandled(tasks);
	const shown = known.map((x) => instant.show(taskKey(x.id), x));
	return same(tasks, shown) ? tasks : shown;
}
export const showPlanned = (items: PlanningTask[]): PlanningTask[] =>
	withoutHandled(items).map((p) => {
		const task = showTask(p.task);
		return task === p.task ? p : { ...p, task };
	});

/** Sends with the newest version this tab knows. After a conflict the card is read again, so the next tap works. */
export async function latest<T extends { id: string; version: number }, Answer>(task: T, send: (now: T) => Promise<Answer>): Promise<Answer> {
	try {
		return await send(newestSaved(task));
	} catch (e) {
		if (e instanceof ApiError && e.isConflict)
			await api.taskContext(task.id).then((c) => noteSaved(c.task), () => undefined);
		throw e;
	}
}

export function changeTask(task: Task, changes: Partial<Pick<Task, 'title' | 'description' | 'status'>>, refresh: Refresh, text?: { key: string; value: string }, onrefused?: () => boolean): Promise<boolean> {
	return instant.run<Task, Task>(taskKey(task.id), {
		what: task.title,
		patch: (shown) => ({ ...shown, ...changes }),
		send: () => latest(task, (now) => api.updateTask(now, changes)),
		refresh,
		text,
		onrefused
	});
}
export const toggleTask = (task: Task, refresh: Refresh) => changeTask(task, { status: task.status === 'done' ? 'open' : 'done' }, refresh);

export function assignTask(task: Task, person: { id: string; name: string } | null, refresh: Refresh): Promise<boolean> {
	return instant.run<Task, Task>(taskKey(task.id), {
		what: task.title,
		patch: (shown) => ({ ...shown, assigneeID: person?.id ?? null, assigneeName: person?.name ?? null }),
		send: () => latest(task, () => api.setTaskAssignee(task.id, person?.id ?? null)),
		refresh
	});
}

/** Moves of one board go out one after the other: a position only makes sense after the moves before it. */
const moving = new Map<string, Promise<unknown>>();
export interface Move {
	column: Pick<BoardColumn, 'id' | 'isDone'> | null;
	/** Position in the column, asked when the request leaves; undefined = at the end. */
	index?: () => Promise<number | undefined>;
	/** The order on the board the person moved it on. */
	also?: { key: string; patch: (shown: never) => never }[];
}
export function placeTask(task: Task, { column, index, also }: Move, refresh: Refresh): Promise<boolean> {
	const id = column?.id ?? null;
	return instant.run<Task, Task>(taskKey(task.id), {
		what: task.title,
		patch: (shown) => ({ ...shown, columnID: id, status: column?.isDone ? 'done' : shown.status === 'done' ? 'open' : shown.status }),
		also,
		send: () => {
			const turn = (moving.get(task.projectID) ?? Promise.resolve()).then(async () => {
				const at = await index?.();
				return latest(task, (now) => api.moveTaskToColumn(now, id, at));
			});
			moving.set(task.projectID, turn.catch(() => undefined));
			return turn;
		},
		refresh
	});
}

/** ADR 0011: finished cards stand in a finished column, open ones never do. */
function columnFor(task: Task, columns: BoardColumn[], current: string | null): string | null {
	const wanted = task.columnID === undefined ? current : task.columnID;
	const column = columns.find((c) => c.id === wanted);
	if (task.status === 'done' && !column?.isDone) return columns.find((c) => c.isDone)?.id ?? wanted;
	if (task.status !== 'done' && column?.isDone) return columns.find((c) => !c.isDone)?.id ?? null;
	return wanted;
}
const doneIn = (tasks: Task[]) => tasks.filter((x) => x.status === 'done').length;

/**
 * List and board of a project with every change laid over them. A changed card moves to the column its new state belongs
 * to, at the end like on the server; the numbers of finished cards that were not sent follow.
 */
export function showProject(tasks: Task[], board: BoardResponse | null): { tasks: Task[]; board: BoardResponse | null } {
	const all = showTasks(tasks);
	if (!board) return { tasks: all, board };
	// Moved into another project: gone from this one.
	const here = (x: Task) => x.projectID === board.projectID;
	const shown = all.every(here) ? all : all.filter(here);
	const byStatus = board.mode === 'status';
	const lanes = [...board.columns.map((c) => ({ id: c.id, key: c.key, tasks: c.tasks })), { id: null, key: null, tasks: board.unassigned }];
	const none = lanes.length - 1;
	const next: Task[][] = lanes.map(() => []);
	const arriving: [number, Task][] = [];
	const placed = new Map<string, string | null>();
	let changed = false;
	lanes.forEach((lane, i) => {
		const now = showTasks(lane.tasks);
		const before = new Set(lane.tasks);
		if (now !== lane.tasks) changed = true;
		for (const task of now) {
			if (before.has(task)) {
				next[i].push(task);
				continue;
			}
			if (!here(task)) continue;
			const id = byStatus ? null : columnFor(task, board.columns, lane.id);
			const to = byStatus ? lanes.findIndex((l) => l.key === task.status) : lanes.findIndex((l, n) => l.id === id && (id !== null || n === none));
			const target = to < 0 ? i : to;
			const entry = byStatus ? task : { ...task, columnID: lanes[target].id };
			placed.set(task.id, lanes[target].id);
			if (target === i) next[i].push(entry);
			else arriving.push([target, entry]);
		}
	});
	if (!changed) return { tasks: shown, board };
	for (const [lane, task] of arriving) next[lane].push(task);
	const total = (before: number | null | undefined, i: number) => (typeof before === 'number' ? before + doneIn(next[i]) - doneIn(lanes[i].tasks) : before);
	return {
		tasks: byStatus ? shown : shown.map((x) => (placed.has(x.id) && (x.columnID ?? null) !== placed.get(x.id) ? { ...x, columnID: placed.get(x.id) } : x)),
		board: {
			...board,
			columns: board.columns.map((c, i) => ({ ...c, tasks: next[i], doneTotal: total(c.doneTotal, i) })),
			unassigned: next[none],
			unassignedDoneTotal: total(board.unassignedDoneTotal, none)
		}
	};
}
