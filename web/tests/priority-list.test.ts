import { describe, expect, it } from 'vitest';
import type { PriorityGroup, Project } from '../src/lib/api';
import { applyMove, dropPlace, listGroups, placeOf, stepPlace } from '../src/lib/priorityList';
import { buildTree, planDrop } from '../src/lib/projectTree';

const row = (id: string, priorityGroup: PriorityGroup, priorityRank: number, extra: Partial<Project> = {}): Project => ({
	id, parentID: null, name: id, version: 1, priorityGroup, priorityRank, priorityInherited: false, ...extra
});
const projects = [
	row('shop', 'first', 1),
	row('cart', 'first', 1, { parentID: 'shop', priorityInherited: true }),
	row('mail', 'important', 2),
	row('app', 'important', 3),
	row('blog', 'paused', 4)
];
const names = (list: Project[]) => Object.fromEntries(Object.entries(listGroups(list)).map(([g, rows]) => [g, rows.map((p) => p.id)]));

describe('priority list', () => {
	it('lists own places only, grouped and in order', () => {
		expect(names(projects)).toEqual({ first: ['shop'], important: ['mail', 'app'], background: [], paused: ['blog'] });
	});

	it('steps within a group and across its edges, keeping empty groups', () => {
		const groups = listGroups(projects);
		expect(stepPlace(groups, 'app', -1)).toEqual({ group: 'important', after: null });
		expect(stepPlace(groups, 'mail', 1)).toEqual({ group: 'important', after: 'app' });
		// Down at the end of a group: top of the next one, even an empty one.
		expect(stepPlace(groups, 'app', 1)).toEqual({ group: 'background', after: null });
		// Up at the start of a group: end of the previous one.
		expect(stepPlace(groups, 'mail', -1)).toEqual({ group: 'first', after: 'shop' });
		expect(stepPlace(groups, 'blog', -1)).toEqual({ group: 'background', after: null });
		expect(stepPlace(groups, 'shop', -1)).toBeNull();
		expect(stepPlace(groups, 'blog', 1)).toBeNull();
	});

	it('turns a drop position into a place, and nothing when it stays', () => {
		const groups = listGroups(projects);
		// `index` counts the rows of the group without the dragged one.
		expect(dropPlace(groups, 'app', 'first', 0)).toEqual({ group: 'first', after: null });
		expect(dropPlace(groups, 'app', 'first', 1)).toEqual({ group: 'first', after: 'shop' });
		expect(dropPlace(groups, 'mail', 'important', 0)).toBeNull();
		expect(dropPlace(groups, 'mail', 'important', 1)).toEqual({ group: 'important', after: 'app' });
		expect(placeOf(groups, 'app')).toEqual({ group: 'important', after: 'mail' });
	});

	it('shows a move at once: new numbers, sub-projects follow', () => {
		const moved = applyMove(projects, 'shop', 'paused', 'blog');
		expect(names(moved)).toEqual({ first: [], important: ['mail', 'app'], background: [], paused: ['blog', 'shop'] });
		const byID = Object.fromEntries(moved.map((p) => [p.id, [p.priorityGroup, p.priorityRank]]));
		expect(byID).toEqual({ mail: ['important', 1], app: ['important', 2], blog: ['paused', 3], shop: ['paused', 4], cart: ['paused', 4] });
	});

	it('orders the sidebar like the list and leaves sibling sorting to the list', () => {
		const unordered = [
			row('late', 'background', 2, { position: 0 }),
			row('top', 'first', 1, { position: 1 })
		];
		expect(buildTree(unordered).map((n) => n.project.id)).toEqual(['top', 'late']);
		// Dropping beside a sibling changes nothing in the tree any more; dropping into it or elsewhere still does.
		expect(planDrop(unordered, 'late', 'top', 'before')).toBeNull();
		expect(planDrop(unordered, 'late', 'top', 'into')).toEqual({ parentID: 'top', index: 0, reparent: true });
	});
});
