import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardResponse, Task } from '../src/lib/api';

/** Card 0192C7E4: the project page asks for short lists and only the last finished cards. */
describe('lean project page', () => {
	let asked: string[];
	beforeEach(() => {
		vi.resetModules();
		asked = [];
		vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
		vi.stubGlobal('fetch', async (url: string) => {
			asked.push(url);
			return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
	});
	const load = () => import('../src/lib/projectLoad');

	it('limits the finished cards and asks for short descriptions, with label names', async () => {
		await (await load()).loadProject('p1', false);
		expect(asked.sort()).toEqual(['/v1/projects/p1/board?compact=true&doneLimit=50', '/v1/tasks?projectID=p1&includeLabels=true&compact=true&excerpt=true&doneLimit=50']);
	});

	it('asks for every finished card once the person wants them', async () => {
		await (await load()).loadProject('p1', true);
		expect(asked.sort()).toEqual(['/v1/projects/p1/board?compact=true', '/v1/tasks?projectID=p1&includeLabels=true&compact=true&excerpt=true']);
	});

	const task = (id: string, status: string) => ({ id, status }) as Task;
	const board = {
		mode: 'columns',
		columns: [{ id: 'a', tasks: [task('1', 'done'), task('2', 'open')], doneTotal: 7 }],
		unassigned: [],
		unassignedDoneTotal: 3
	} as unknown as BoardResponse;

	it('counts the finished cards that did not travel', async () => {
		const { hiddenDone, hiddenInColumn } = await load();
		expect(hiddenInColumn(board.columns[0])).toBe(6);
		expect(hiddenDone(board, [task('1', 'done'), task('2', 'open')])).toBe(9);
		expect(hiddenDone(null, [])).toBe(0);
	});

	it('keeps them in the line above the project name', async () => {
		const { doneSummary } = await import('../src/lib/projectHead');
		expect(doneSummary([task('1', 'done'), task('2', 'open')], 9)).toBe('10 von 11 Aufgaben erledigt');
	});
});
