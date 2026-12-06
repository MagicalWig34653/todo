import type { ProjectSub } from './routing.js';

/** `chat` follows the address and is always offered (every mode, with or without messages); `deploy` and `chat` are never remembered. */
export type ProjectTab = 'tasks' | 'overview' | 'chat' | 'deploy';

interface ProjectTabScope {
	accountID: string | undefined;
	projectID: string;
}

function storageKey(accountID: string, projectID: string): string {
	return `todo.projectTab:${JSON.stringify([location.origin, accountID, projectID])}`;
}

/** Explicit routes govern this visit. Only a tab click changes the browser preference. */
export function initialProjectTab({ accountID, projectID }: ProjectTabScope, management: boolean, sub?: ProjectSub): ProjectTab {
	if (sub === 'chat') return 'chat';
	if (!management) return 'tasks';
	if (sub) return sub === 'overview' ? 'overview' : 'tasks';
	if (!accountID) return 'tasks';

	try {
		return localStorage.getItem(storageKey(accountID, projectID)) === 'overview' ? 'overview' : 'tasks';
	} catch {
		return 'tasks';
	}
}

export function rememberProjectTab({ accountID, projectID }: ProjectTabScope, tab: ProjectTab) {
	if (!accountID || tab === 'deploy' || tab === 'chat') return;
	try {
		localStorage.setItem(storageKey(accountID, projectID), tab);
	} catch {
		// The click still changes the visible tab when storage is blocked or full.
	}
}
