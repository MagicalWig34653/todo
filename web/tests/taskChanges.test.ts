// @vitest-environment happy-dom
import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, type BoardResponse, type Task } from '../src/lib/api.js';
import { forgetHandled, noteWrite } from '../src/lib/handled.js';
import { instant } from '../src/lib/instant.svelte.js';
import { notice } from '../src/lib/notice.svelte.js';
import { assignTask, changeTask, placeTask, showProject, showTask, showTasks, toggleTask } from '../src/lib/taskChanges.js';
import { watched } from './support/reactive.svelte.js';

// Card AC2D6402: one card, changed anywhere, is changed everywhere at once; list and board follow the rules of ADR 0011.
const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, projectID: 'p', title: id, description: '', status: 'open', version: 1, columnID: 'todo', ...extra });
const column = (id: string, tasks: Task[], isDone = false) => ({ id, name: id, isDone, position: 0, version: 1, tasks, doneTotal: isDone ? 10 : 0 });
const board = (): BoardResponse => ({ projectID: 'p', mode: 'columns', columns: [column('todo', [task('a'), task('b')]), column('fertig', [task('z', { status: 'done', columnID: 'fertig' })], true)], unassigned: [] });
const places = (b: BoardResponse | null) => Object.fromEntries((b?.columns ?? []).map((c) => [c.id, c.tasks.map((x) => x.id)]));
const never = () => new Promise<never>(() => {});

describe('cards with instant effect', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		instant.reset();
		forgetHandled();
		notice.clear();
	});

	it('a ticked card stands in the finished column at once, in list and board, and the counts follow', () => {
		vi.spyOn(api, 'updateTask').mockImplementation(never);
		const b = board();
		const list = b.columns.flatMap((c) => c.tasks);
		void toggleTask(list[0], []);
		const shown = showProject(list, b);
		expect(places(shown.board)).toEqual({ todo: ['b'], fertig: ['z', 'a'] });
		expect(shown.board!.columns[1].doneTotal).toBe(11);
		expect(shown.tasks.find((x) => x.id === 'a')).toMatchObject({ status: 'done', columnID: 'fertig' });
		expect(places(b)).toEqual({ todo: ['a', 'b'], fertig: ['z'] });
	});

	it('reopening leaves the finished column; "in progress" moves nothing', () => {
		vi.spyOn(api, 'updateTask').mockImplementation(never);
		const b = board();
		void toggleTask(b.columns[1].tasks[0], []);
		void changeTask(b.columns[0].tasks[0], { status: 'in_progress' }, []);
		expect(places(showProject([], b).board)).toEqual({ todo: ['a', 'b', 'z'], fertig: [] });
	});

	it('a board by status places by status', () => {
		vi.spyOn(api, 'updateTask').mockImplementation(never);
		const lane = (key: Task['status'], tasks: Task[]) => ({ id: null, key, name: key, isDone: key === 'done', position: 0, tasks });
		const b: BoardResponse = { projectID: 'p', mode: 'status', columns: [lane('open', [task('a', { columnID: null })]), lane('done', [])], unassigned: [] };
		void toggleTask(b.columns[0].tasks[0], []);
		expect(showProject([], b).board!.columns.map((c) => c.tasks.length)).toEqual([0, 1]);
	});

	it('a card moved into another project is gone from this one', () => {
		noteWrite('PATCH', '/v1/tasks/a', {}, task('a', { version: 2, projectID: 'q' }));
		const b = board();
		const shown = showProject(b.columns.flatMap((c) => c.tasks), b);
		expect(places(shown.board)).toEqual({ todo: ['b'], fertig: ['z'] });
		expect(shown.tasks.map((x) => x.id)).toEqual(['b', 'z']);
	});

	it('nothing changed: the same objects, so nothing is drawn anew', () => {
		const b = board();
		const list = [task('a')];
		expect(showProject(list, b)).toEqual({ tasks: list, board: b });
		expect(showProject(list, b).board).toBe(b);
		expect(showTasks(list)).toBe(list);
	});

	it('a second tap goes out with the version the first one was given', async () => {
		const versions: number[] = [];
		vi.spyOn(api, 'updateTask').mockImplementation(async (now, changes) => {
			versions.push(now.version);
			const saved = { ...now, ...changes, version: now.version + 1 } as Task;
			noteWrite('PATCH', `/v1/tasks/${now.id}`, changes, saved);
			return saved;
		});
		const a = task('a');
		void toggleTask(a, []);
		await toggleTask(showTask(a), []);
		expect(versions).toEqual([1, 2]);
		expect(showTask(a)).toMatchObject({ status: 'open', version: 3 });
	});

	it('refused: only this card springs back; after a conflict the newest state is known', async () => {
		vi.spyOn(api, 'updateTask').mockImplementation(async (now) => {
			if (now.id === 'a') throw new ApiError(409, 'version_conflict');
			return never();
		});
		vi.spyOn(api, 'taskContext').mockResolvedValue({ task: task('a', { version: 7, title: 'neu' }) } as never);
		void toggleTask(task('b'), []);
		await toggleTask(task('a'), []);
		expect(showTasks([task('a'), task('b')]).map((x) => [x.title, x.status, x.version])).toEqual([['neu', 'open', 7], ['b', 'done', 1]]);
	});

	it('nobody responsible any more stays so in older copies: the server leaves empty fields out', async () => {
		vi.spyOn(api, 'setTaskAssignee').mockImplementation(async () => {
			const { columnID: _, ...saved } = task('a', { version: 2 });
			noteWrite('PUT', '/v1/tasks/a/assignee', {}, saved);
			return saved;
		});
		const old = task('a', { assigneeID: 'u1', assigneeName: 'Kim' });
		await assignTask(old, null, []);
		expect(showTask(old)).toMatchObject({ assigneeID: null, assigneeName: null });
	});

	it('moves of one board go out one after the other', async () => {
		const sent: string[] = [];
		let first!: () => void;
		vi.spyOn(api, 'moveTaskToColumn').mockImplementation(async (now) => {
			sent.push(now.id);
			if (now.id === 'a') await new Promise<void>((r) => (first = r));
			return { ...now, version: 2 };
		});
		void placeTask(task('a'), { column: { id: 'x', isDone: false } }, []);
		const second = placeTask(task('b'), { column: { id: 'x', isDone: false } }, []);
		await new Promise((r) => setTimeout(r));
		expect(sent).toEqual(['a']);
		first();
		await second;
		expect(sent).toEqual(['a', 'b']);
	});

	it('a value first read outside a view still follows what is saved later', () => {
		const old = task('a');
		showTask(old);
		const { seen, stop } = watched(() => showTask(old).title);
		flushSync();
		noteWrite('PATCH', '/v1/tasks/a', {}, task('a', { version: 2, title: 'neu' }));
		flushSync();
		stop();
		expect(seen).toEqual(['a', 'neu']);
	});
});
