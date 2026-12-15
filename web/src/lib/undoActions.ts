import { api, type Question, type Task } from './api.js';
import type { TaskStatus } from './api.js';
import { t, type MessageKey } from './i18n/index.js';
import { bannerUntil } from './reviewUndo.js';
import { liveRefresh } from './liveRefresh.js';
import { attempt } from './notice.svelte.js';
import { undoStack } from './undoStack.svelte.js';
import { workspace } from './workspace.svelte.js';

/** Review decision: the card window shows its own bar (`inline`), the toast covers everything outside it. */
export function offerReviewUndo(taskID: string, until: string | null | undefined, message: string | null): void {
	if (!until) return;
	undoStack.offer({
		key: `review:${taskID}`,
		message: message ?? t('cc.review.decided'),
		until: bannerUntil(until),
		inline: true,
		run: async () => {
			const ok = await attempt(() => api.undoReviewDecision(taskID));
			liveRefresh.poke();
			return ok;
		}
	});
}

/** Answered question: takes the answer back, the question is open again and the waiting agent sees it. */
export function offerQuestionUndo(answered: Pick<Question, 'id' | 'undoUntil'>, answer: string): void {
	if (!answered.undoUntil) return;
	undoStack.offer({
		key: `question:${answered.id}`,
		message: t('settle.answered', { answer }),
		until: answered.undoUntil,
		run: async () => {
			const ok = await attempt(() => api.undoQuestionAnswer(answered.id));
			liveRefresh.poke();
			return ok;
		}
	});
}

/** Window of the actions that are taken back with an opposite call in the browser (the server's own undo names its end). */
export const CLIENT_UNDO_WINDOW_MS = 30_000;

/** Runs the opposite call; views reload at once (lists via the live refresh, the card window via `undoStack.onUndone`). */
function reverse(call: () => Promise<unknown>): () => Promise<boolean> {
	return async () => {
		const ok = await attempt(call);
		if (ok) void attempt(() => workspace.reloadTasks());
		liveRefresh.poke();
		return ok;
	};
}

function offerClient(key: string, message: string, call: () => Promise<unknown>): void {
	undoStack.offer({ key, message, until: new Date(Date.now() + CLIENT_UNDO_WINDOW_MS).toISOString(), run: reverse(call) });
}

/**
 * Status change (finish, reopen, start): after it worked, "Rückgängig" sets the old status again with the version the
 * change returned; somebody else changing the card meanwhile makes that a version conflict, which says so.
 */
export async function updateStatusUndoable(task: Task, status: TaskStatus): Promise<Task> {
	const saved = await api.updateTask(task, { status });
	if (task.status !== status) {
		const message = status === 'done' ? t('undo.done', { title: task.title }) : t('undo.status', { status: t(`status.${status}` as MessageKey), title: task.title });
		offerClient(`task:${task.id}:status`, message, () => api.updateTask(saved, { status: task.status }));
	}
	return saved;
}

/** Title or description edit: "Rückgängig" writes the old text back. */
export async function updateTaskTextUndoable(task: Task, field: 'title' | 'description', value: string): Promise<Task> {
	const old = field === 'title' ? task.title : (task.description ?? '');
	const saved = await api.updateTask(task, field === 'title' ? { title: value } : { description: value });
	if (old !== value) offerClient(`task:${task.id}:${field}`, t(field === 'title' ? 'undo.title' : 'undo.description'), () => api.updateTask(saved, field === 'title' ? { title: old } : { description: old }));
	return saved;
}

/** Board move: "Rückgängig" puts the card back into its lane at its old position. */
export async function moveTaskUndoable(task: Task, to: { columnID: string | null; index?: number }, back: { columnID: string | null; index?: number }): Promise<Task> {
	const saved = await api.moveTaskToColumn(task, to.columnID, to.index);
	offerClient(`task:${task.id}:move`, t('undo.moved', { title: task.title }), () => api.moveTaskToColumn(saved, back.columnID, back.index));
	return saved;
}
