import type { Task } from './api.js';

const isOpen = (t: Task) => t.status !== 'done';

/** "Eingang": open tasks without a due date, across all projects (same rule as the native app). */
export const inboxTasks = (tasks: Task[]) => tasks.filter((t) => isOpen(t) && !t.planning?.dueAt);

/** "Heute": open tasks due today or earlier (overdue), in the browser's local day. */
export function todayTasks(tasks: Task[], now = new Date()): Task[] {
	const end = new Date(now);
	end.setHours(23, 59, 59, 999);
	return tasks.filter((t) => isOpen(t) && !!t.planning?.dueAt && new Date(t.planning.dueAt).getTime() <= end.getTime());
}

/** Open task count per project id (own tasks only, sub-projects are counted on their own row). */
export function openCounts(tasks: Task[]): Map<string, number> {
	const m = new Map<string, number>();
	for (const t of tasks) if (isOpen(t)) m.set(t.projectID, (m.get(t.projectID) ?? 0) + 1);
	return m;
}

/** Day gauge of the device rail: what is due today (done or not) plus what is overdue and still open or finished today. */
export function dayProgress(tasks: Task[], now = new Date()): { done: number; total: number } {
	const start = new Date(now);
	start.setHours(0, 0, 0, 0);
	const open = todayTasks(tasks, now).length;
	const end = start.getTime() + 86_400_000;
	// Tasks carry no completion time: overdue work counts as finished today when its last change was today.
	const done = tasks.filter((t) => {
		if (isOpen(t) || !t.planning?.dueAt) return false;
		const due = new Date(t.planning.dueAt).getTime();
		return due < end && (due >= start.getTime() || (!!t.updatedAt && new Date(t.updatedAt).getTime() >= start.getTime()));
	}).length;
	return { done, total: open + done };
}
