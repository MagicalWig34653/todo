import { can, roleOf } from './access.js';
import type { Project } from './api.js';

export interface ProjectNode {
	project: Project;
	children: ProjectNode[];
}

/** Sibling order: the priority list first, then the viewer's position (ADR 0012), then createdAt, then id. */
export function compareSiblings(a: Project, b: Project): number {
	const ra = a.priorityRank ?? Number.POSITIVE_INFINITY;
	const rb = b.priorityRank ?? Number.POSITIVE_INFINITY;
	if (ra !== rb) return ra < rb ? -1 : 1;
	const pa = a.position ?? Number.POSITIVE_INFINITY;
	const pb = b.position ?? Number.POSITIVE_INFINITY;
	if (pa !== pb) return pa < pb ? -1 : 1;
	const ca = a.createdAt ?? '';
	const cb = b.createdAt ?? '';
	if (ca !== cb) return ca < cb ? -1 : 1;
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Builds a forest from the flat list; orphans (parent not visible) become roots. Siblings follow `compareSiblings`. */
export function buildTree(projects: Project[]): ProjectNode[] {
	const nodes = new Map<string, ProjectNode>(projects.map((p) => [p.id, { project: p, children: [] }]));
	const roots: ProjectNode[] = [];
	for (const node of nodes.values()) {
		const parent = node.project.parentID ? nodes.get(node.project.parentID) : undefined;
		(parent ? parent.children : roots).push(node);
	}
	const order = (list: ProjectNode[]) => {
		list.sort((a, b) => compareSiblings(a.project, b.project));
		for (const n of list) order(n.children);
	};
	order(roots);
	return roots;
}

/** Parent as the viewer sees it: a parent that is not in the list (redacted) counts as top level. */
export function visibleParent(projects: Project[], p: Project): string | null {
	return p.parentID && projects.some((x) => x.id === p.parentID) ? p.parentID : null;
}

/** Ordered siblings (same visible parent) of `parentID`, optionally without one project. */
export function siblingsOf(projects: Project[], parentID: string | null, without?: string): Project[] {
	return projects
		.filter((x) => x.id !== without && visibleParent(projects, x) === parentID)
		.sort(compareSiblings);
}

export type DropZone = 'before' | 'after' | 'into';
export interface DropPlan {
	/** New parent as the viewer sees it. */
	parentID: string | null;
	/** Index among the siblings of that parent, without the moved project. */
	index: number;
	/** True when the shared tree changes (needs `manage`, sends parentID + version). */
	reparent: boolean;
}

/**
 * Where a project lands when dropped on `target` in `zone`. Only a new parent: the order of siblings is the priority list
 * and is changed there. Returns null for impossible drops (onto itself or into its own subtree, which the backend would
 * reject as a cycle) and for drops that keep the parent.
 */
export function planDrop(projects: Project[], dragID: string, targetID: string, zone: DropZone): DropPlan | null {
	const drag = projects.find((p) => p.id === dragID);
	const target = projects.find((p) => p.id === targetID);
	if (!drag || !target || dragID === targetID) return null;
	if (selfAndDescendants(projects, dragID).has(targetID)) return null;
	const parentID = zone === 'into' ? target.id : visibleParent(projects, target);
	if (visibleParent(projects, drag) === parentID) return null;
	const siblings = siblingsOf(projects, parentID, dragID);
	let index = siblings.length;
	if (zone !== 'into') {
		const at = siblings.findIndex((s) => s.id === targetID);
		index = zone === 'before' ? at : at + 1;
	}
	return { parentID, index, reparent: true };
}

/** Projects a card of `currentID` may be moved to: every other one with edit right, as the tree shows them. */
export function moveTargets(projects: Project[], currentID: string | null): { project: Project; depth: number }[] {
	return flatten(buildTree(projects)).filter((x) => x.project.id !== currentID && can(roleOf(x.project), 'addTask'));
}

/** IDs of a project and all its descendants; these are invalid move targets. */
export function selfAndDescendants(projects: Project[], id: string): Set<string> {
	const result = new Set<string>([id]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const p of projects) {
			if (p.parentID && result.has(p.parentID) && !result.has(p.id)) {
				result.add(p.id);
				grew = true;
			}
		}
	}
	return result;
}

/** Flat, depth-annotated list for select boxes. */
export function flatten(nodes: ProjectNode[], depth = 0): { project: Project; depth: number }[] {
	return nodes.flatMap((n) => [{ project: n.project, depth }, ...flatten(n.children, depth + 1)]);
}
