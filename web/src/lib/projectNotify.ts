import { t, type MessageKey } from '#lib/i18n/index.js';
import type { NotifyKey, NotifyMode, ProjectNotify, ProjectNotifyBody } from '#lib/api.js';

/** Window event after a successful change, so other pickers/chips of the same project follow. */
export const NOTIFY_CHANGED = 'todo:project-notify';

/**
 * Calls `fn` when the tab comes back (shown or focused): another device may have changed a choice meanwhile. A browser fires
 * both events at once, they count as one. Returns the function that stops listening.
 */
export function onTabReturn(fn: () => void): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const back = () => {
		if (document.visibilityState !== 'visible') return;
		clearTimeout(timer);
		timer = setTimeout(fn, 50);
	};
	window.addEventListener('focus', back);
	document.addEventListener('visibilitychange', back);
	return () => {
		clearTimeout(timer);
		window.removeEventListener('focus', back);
		document.removeEventListener('visibilitychange', back);
	};
}

/** The four choices in display order. */
export const NOTIFY_MODES: readonly NotifyMode[] = ['all', 'mine', 'muted', 'custom'];

/** Switches below "Angepasst" in display order; `agentComments` is a switch of its own next to the categories. */
export const CUSTOM_SWITCHES: readonly (NotifyKey | 'agentComments')[] = [
	'agent_questions',
	'agent_reviews',
	'reminders',
	'assignments',
	'comments',
	'agentComments',
	'mentions',
	'project_chat'
];

/** What the project is set to as seen by the person; null = nothing chosen, the account setting applies. */
export function shownMode(item: ProjectNotify): NotifyMode | null {
	return (item.own ?? item.effective)?.mode ?? null;
}

export type Chip = { label: 'account' | NotifyMode; inherited: boolean };

export function chipKey(item: ProjectNotify): Chip {
	const mode = shownMode(item);
	if (!mode) return { label: 'account', inherited: false };
	return { label: mode, inherited: !item.own && !!item.inheritedFrom };
}

/** Chip text: "Wie Konto", "Alles", ..., with "(geerbt)" for an inherited choice. */
export function chipText(item: ProjectNotify): string {
	const c = chipKey(item);
	const label = t(`pnotify.chip.${c.label}` as MessageKey);
	return c.inherited ? t('pnotify.chip.inherited', { label }) : label;
}

export type Status = { kind: 'account' } | { kind: 'own' } | { kind: 'inherited'; parent: string; mode: NotifyMode };

export function statusLine(item: ProjectNotify): Status {
	if (item.own) return { kind: 'own' };
	if (item.effective && item.inheritedFrom) return { kind: 'inherited', parent: item.inheritedFrom.name, mode: item.effective.mode };
	return { kind: 'account' };
}

/** Request body for choosing a mode or flipping one switch of "Angepasst". */
export function choiceBody(mode: NotifyMode, change?: { key: NotifyKey | 'agentComments'; on: boolean }): ProjectNotifyBody {
	if (!change) return { mode };
	if (change.key === 'agentComments') return { mode, agentComments: change.on };
	return { mode, categories: { [change.key]: change.on } };
}

/** Value of one switch of the effective choice (own, else inherited). */
export function switchOn(item: ProjectNotify, key: NotifyKey | 'agentComments'): boolean {
	const c = item.own ?? item.effective;
	if (!c) return false;
	return key === 'agentComments' ? c.agentComments : c.categories[key];
}

export type TreeRow = { item: ProjectNotify; depth: number };

const byName = (a: ProjectNotify, b: ProjectNotify) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });

/** Projects as a tree: roots (and projects whose parent is not readable) by name, children indented below their parent. */
export function buildTree(items: ProjectNotify[]): TreeRow[] {
	const ids = new Set(items.map((i) => i.projectID));
	const children = new Map<string, ProjectNotify[]>();
	const roots: ProjectNotify[] = [];
	for (const i of items) {
		if (i.parentID && ids.has(i.parentID) && i.parentID !== i.projectID) children.set(i.parentID, [...(children.get(i.parentID) ?? []), i]);
		else roots.push(i);
	}
	const rows: TreeRow[] = [];
	const seen = new Set<string>();
	const walk = (list: ProjectNotify[], depth: number) => {
		for (const i of [...list].sort(byName)) {
			if (seen.has(i.projectID)) continue;
			seen.add(i.projectID);
			rows.push({ item: i, depth });
			walk(children.get(i.projectID) ?? [], depth + 1);
		}
	};
	walk(roots, 0);
	return rows;
}
