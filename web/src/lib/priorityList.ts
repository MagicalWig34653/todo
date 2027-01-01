/** The priority list of one account (docs/konzepte/projekt-prioliste.md), built from the places the server sends. */
import type { PriorityGroup, Project } from './api.js';

export const PRIORITY_GROUPS: PriorityGroup[] = ['first', 'important', 'background', 'paused'];

export type Groups = Record<PriorityGroup, Project[]>;
/** "Into `group` behind `after`"; `after: null` is the top of the group. */
export interface Place {
	group: PriorityGroup;
	after: string | null;
}

/** Projects with their own row; a sub-project that counts like its parent has none. */
export function listGroups(projects: Project[]): Groups {
	const groups: Groups = { first: [], important: [], background: [], paused: [] };
	const rows = projects.filter((p) => p.priorityGroup && !p.priorityInherited);
	rows.sort((a, b) => (a.priorityRank ?? 0) - (b.priorityRank ?? 0));
	for (const p of rows) groups[p.priorityGroup!].push(p);
	return groups;
}

function find(groups: Groups, id: string): { group: PriorityGroup; index: number } | null {
	for (const group of PRIORITY_GROUPS) {
		const index = groups[group].findIndex((p) => p.id === id);
		if (index >= 0) return { group, index };
	}
	return null;
}

/** Where a project stands now (what "Rückgängig" goes back to). */
export function placeOf(groups: Groups, id: string): Place | null {
	const at = find(groups, id);
	return at && { group: at.group, after: groups[at.group][at.index - 1]?.id ?? null };
}

/** One press of an arrow: one row up or down, at the edge of a group into the neighbouring one; `null` at the very ends. */
export function stepPlace(groups: Groups, id: string, direction: -1 | 1): Place | null {
	const at = find(groups, id);
	if (!at) return null;
	const rows = groups[at.group];
	const to = at.index + direction;
	if (to >= 0 && to < rows.length) {
		return { group: at.group, after: (direction === 1 ? rows[to] : rows[to - 1])?.id ?? null };
	}
	const group = PRIORITY_GROUPS[PRIORITY_GROUPS.indexOf(at.group) + direction];
	if (!group) return null;
	return { group, after: direction === 1 ? null : (groups[group].at(-1)?.id ?? null) };
}

/** A drop at `index` of `group`, counted without the dragged project; `null` when it would stay where it is. */
export function dropPlace(groups: Groups, id: string, group: PriorityGroup, index: number): Place | null {
	const rows = groups[group].filter((p) => p.id !== id);
	const after = rows[index - 1]?.id ?? null;
	const now = placeOf(groups, id);
	return now && now.group === group && now.after === after ? null : { group, after };
}

/** The project whose row a sub-project counts with: the nearest ancestor that has one. */
export function rowOf(projects: Project[], id: string): string | null {
	const byID = new Map(projects.map((p) => [p.id, p]));
	const seen = new Set<string>();
	let at = byID.get(id);
	while (at && at.priorityInherited && !seen.has(at.id)) {
		seen.add(at.id);
		at = at.parentID ? byID.get(at.parentID) : undefined;
	}
	return at?.id ?? null;
}

/** The list after a move, shown at once; the server's answer replaces it. */
export function applyMove(projects: Project[], id: string, group: PriorityGroup, after: string | null): Project[] {
	const groups = listGroups(projects);
	const moved = projects.find((p) => p.id === id);
	if (!moved) return projects;
	for (const key of PRIORITY_GROUPS) groups[key] = groups[key].filter((p) => p.id !== id);
	const rows = groups[group];
	rows.splice(after ? rows.findIndex((p) => p.id === after) + 1 : 0, 0, moved);
	const places = new Map<string, { group: PriorityGroup; rank: number }>();
	for (const key of PRIORITY_GROUPS) for (const p of groups[key]) places.set(p.id, { group: key, rank: places.size + 1 });
	const byID = new Map(projects.map((p) => [p.id, p]));
	return projects.map((p) => {
		// A sub-project without a row counts like the nearest ancestor that has one.
		let at: Project | undefined = p;
		const seen = new Set<string>();
		while (at && !places.has(at.id) && !seen.has(at.id)) {
			seen.add(at.id);
			at = at.parentID ? byID.get(at.parentID) : undefined;
		}
		const place = at && places.get(at.id);
		return place ? { ...p, priorityGroup: place.group, priorityRank: place.rank, priorityInherited: at!.id !== p.id } : p;
	});
}
