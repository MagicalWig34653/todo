/** Quick-add lines of list and board (card AC2D6402): the line is free at once, the new card stands there as a title until it is made. */
import { api } from './api.js';
import { instant, temporaryID } from './instant.svelte.js';
import { parseQuickAdd } from './quickAdd.js';
import { createQuickTask } from './quickAddCreate.js';
import { workspace } from './workspace.svelte.js';

export type PendingCard = { id: string; place: string; title: string };
export const NO_PENDING: PendingCard[] = [];
export const pendingKey = (projectID: string) => `new-cards:${projectID}`;
/** Where a refused line waits (`UnsentText`). */
export const unsentCard = (projectID: string, place: string) => `new-card:${projectID}:${place}`;

/** `place` is the group or lane the line belongs to. */
export function addCard(projectID: string, place: string, columnID: string | null, title: string, reload: () => unknown, oncreated?: (taskID: string) => void): Promise<boolean> {
	const line = { id: temporaryID(), place, title };
	return instant.run<PendingCard[], void>(pendingKey(projectID), {
		what: title,
		patch: (shown) => [...shown, line],
		send: async () => {
			await workspace.ensureMeta();
			const made = await createQuickTask(api, parseQuickAdd(title), { projects: workspace.projects, labels: workspace.labels, defaultProjectID: projectID, columnID });
			oncreated?.(made.task.id);
		},
		refresh: [reload, workspace.refreshTasks],
		text: { key: unsentCard(projectID, place), value: title }
	});
}
