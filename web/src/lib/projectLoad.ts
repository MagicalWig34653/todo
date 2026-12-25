import { api, type BoardColumn, type BoardResponse, type Task } from './api.js';

/** Finished cards the project page asks for before the person wants all of them (card 0192C7E4). */
export const DONE_SHOWN = 50;

/**
 * Cards and board of one project as the page needs them. Always with the label names (labels of the account load after the
 * first content), so switching between list and board needs no second read. Short descriptions, `all` = every finished card. */
export function loadProject(id: string, all: boolean): Promise<[Task[], BoardResponse]> {
	const doneLimit = all ? undefined : DONE_SHOWN;
	return Promise.all([api.listTasks(id, true, { compact: true, excerpt: true, doneLimit }), api.projectBoard(id, doneLimit)]);
}

const loadedDone = (tasks: readonly Task[]) => tasks.filter((x) => x.status === 'done').length;

/** Finished cards of a column that the server left out. */
export const hiddenInColumn = (column: Pick<BoardColumn, 'tasks' | 'doneTotal'>) => Math.max(0, (column.doneTotal ?? 0) - loadedDone(column.tasks));

/** Finished cards of the project that are not in `tasks` (the board counts all of them). */
export function hiddenDone(board: BoardResponse | null, tasks: readonly Task[]): number {
	if (!board) return 0;
	const total = board.columns.reduce((sum, c) => sum + (c.doneTotal ?? 0), board.unassignedDoneTotal ?? 0);
	return Math.max(0, total - loadedDone(tasks));
}
