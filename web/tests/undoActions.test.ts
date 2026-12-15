import { beforeEach, describe, expect, it, vi } from 'vitest';

const { updateTask, moveTaskToColumn } = vi.hoisted(() => ({ updateTask: vi.fn(), moveTaskToColumn: vi.fn() }));
vi.mock('../src/lib/api.js', async (original) => ({
	...(await original<typeof import('../src/lib/api.js')>()),
	api: { updateTask, moveTaskToColumn, undoQuestionAnswer: vi.fn(), undoReviewDecision: vi.fn() }
}));
vi.mock('../src/lib/workspace.svelte.js', () => ({ workspace: { reloadTasks: vi.fn(async () => {}) } }));

import type { Task } from '../src/lib/api.js';
import { moveTaskUndoable, updateStatusUndoable, updateTaskTextUndoable } from '../src/lib/undoActions.js';
import { undoStack } from '../src/lib/undoStack.svelte.js';

// Card 0261A61C, step 2: actions without a server-side undo are taken back with the opposite call (the version check refuses
// when somebody changed the card in between).
const task = (over: Partial<Task> = {}): Task => ({ id: 't1', title: 'Zaun streichen', description: 'alt', status: 'open', version: 3, projectID: 'p1', columnID: 'c1', ...over }) as Task;

describe('undoable task changes', () => {
	beforeEach(() => {
		undoStack.clear();
		updateTask.mockReset();
		moveTaskToColumn.mockReset();
	});

	it('finishing a card offers "Erledigt" and reopens it with the version the change returned', async () => {
		updateTask.mockResolvedValueOnce(task({ status: 'done', version: 4 }));
		const saved = await updateStatusUndoable(task(), 'done');
		expect(saved.version).toBe(4);
		expect(undoStack.current?.message).toBe('Erledigt: „Zaun streichen“');
		updateTask.mockResolvedValueOnce(task({ status: 'open', version: 5 }));
		expect(await undoStack.undo()).toBe(true);
		expect(updateTask).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't1', version: 4 }), { status: 'open' });
		expect(undoStack.current).toBeNull();
	});

	it('other status changes name the new status and go back to the old one', async () => {
		updateTask.mockResolvedValueOnce(task({ status: 'in_progress', version: 4 }));
		await updateStatusUndoable(task(), 'in_progress');
		expect(undoStack.current?.message).toBe('Status „In Arbeit“: „Zaun streichen“');
		updateTask.mockResolvedValueOnce(task());
		await undoStack.undo();
		expect(updateTask).toHaveBeenLastCalledWith(expect.anything(), { status: 'open' });
	});

	it('offers nothing when the change failed or changed nothing', async () => {
		updateTask.mockRejectedValueOnce(new Error('boom'));
		await expect(updateStatusUndoable(task(), 'done')).rejects.toThrow('boom');
		expect(undoStack.current).toBeNull();
		updateTask.mockResolvedValueOnce(task());
		await updateStatusUndoable(task(), 'open');
		expect(undoStack.current).toBeNull();
	});

	it('a refused undo (card changed meanwhile) keeps the entry', async () => {
		updateTask.mockResolvedValueOnce(task({ status: 'done', version: 4 }));
		await updateStatusUndoable(task(), 'done');
		updateTask.mockRejectedValueOnce(new Error('version_conflict'));
		expect(await undoStack.undo()).toBe(false);
		expect(undoStack.current).not.toBeNull();
	});

	it('title and description go back to the old text', async () => {
		updateTask.mockResolvedValueOnce(task({ title: 'Neu', version: 4 }));
		await updateTaskTextUndoable(task(), 'title', 'Neu');
		expect(undoStack.current?.message).toBe('Titel geändert');
		updateTask.mockResolvedValueOnce(task());
		await undoStack.undo();
		expect(updateTask).toHaveBeenLastCalledWith(expect.objectContaining({ version: 4 }), { title: 'Zaun streichen' });
		updateTask.mockResolvedValueOnce(task({ description: 'neu', version: 4 }));
		await updateTaskTextUndoable(task(), 'description', 'neu');
		expect(undoStack.current?.message).toBe('Beschreibung geändert');
	});

	it('moving a card goes back to the lane and position it came from', async () => {
		moveTaskToColumn.mockResolvedValueOnce(task({ columnID: 'c2', version: 4 }));
		await moveTaskUndoable(task(), { columnID: 'c2', index: 0 }, { columnID: 'c1', index: 2 });
		expect(undoStack.current?.message).toBe('Verschoben: „Zaun streichen“');
		moveTaskToColumn.mockResolvedValueOnce(task());
		await undoStack.undo();
		expect(moveTaskToColumn).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't1', version: 4 }), 'c1', 2);
	});
});
