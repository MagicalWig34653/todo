import { describe, expect, it } from 'vitest';
import type { OAuthGrant } from '../src/lib/api';
import { accessChoices, sharePlan } from '../src/lib/newProjectAccess';
import {
	describeRule,
	emptySelection,
	isProjectOn,
	pruneSelection,
	reachesNewChildren,
	sameSelection,
	selectionBody,
	selectionFrom,
	subtreeNames,
	suggestSubprojects,
	toggleProject,
	toggleSubprojects,
	type Selection
} from '../src/lib/projectGroups';

// Card BBD9F607: "mit Unterprojekten". Kubus > Website > Shop, Kubus > App; Privat stands alone.
const tree = [
	{ id: 'KUBUS', parentID: null },
	{ id: 'WEBSITE', parentID: 'KUBUS' },
	{ id: 'SHOP', parentID: 'WEBSITE' },
	{ id: 'APP', parentID: 'kubus' },
	{ id: 'PRIVAT', parentID: null }
];
const none: ReadonlySet<string> = new Set();
const start = (extra: Partial<Selection> = {}): Selection => ({ ...emptySelection(), subtreeProjectIDs: [], ...extra });
const rule = { mode: 'selected', projectIDs: ['KUBUS'], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] };

describe('choice with sub-projects', () => {
	it('ticking a project includes its sub-projects by default', () => {
		const s = toggleProject(start(), tree, 'KUBUS', none);
		expect(s).toMatchObject({ projectIDs: ['KUBUS'], subtreeProjectIDs: ['KUBUS'], excludedProjectIDs: [] });
		expect(['KUBUS', 'WEBSITE', 'SHOP', 'APP', 'PRIVAT'].filter((id) => isProjectOn(s, tree, id, none))).toEqual(['KUBUS', 'WEBSITE', 'SHOP', 'APP']);
	});

	it('unticking a covered sub-project deselects it and everything below, ticking it takes that back', () => {
		const s = toggleProject(toggleProject(start(), tree, 'KUBUS', none), tree, 'WEBSITE', none);
		expect(s.excludedProjectIDs).toEqual(['WEBSITE']);
		expect(isProjectOn(s, tree, 'WEBSITE', none)).toBe(false);
		expect(isProjectOn(s, tree, 'SHOP', none), 'the branch ends at the deselected project').toBe(false);
		expect(toggleProject(s, tree, 'WEBSITE', none).excludedProjectIDs).toEqual([]);
	});

	it('unticking a covered project that was also chosen itself removes that choice too', () => {
		const s = toggleProject(start({ projectIDs: ['KUBUS', 'APP'], subtreeProjectIDs: ['KUBUS', 'APP'] }), tree, 'APP', none);
		expect(s).toMatchObject({ projectIDs: ['KUBUS'], subtreeProjectIDs: ['KUBUS'], excludedProjectIDs: ['APP'] });
	});

	it('taking the tick away leaves only the project; exclusions below have nothing left to say', () => {
		const s = toggleSubprojects(start({ projectIDs: ['KUBUS'], subtreeProjectIDs: ['KUBUS'], excludedProjectIDs: ['WEBSITE'] }), tree, 'KUBUS');
		expect(s).toMatchObject({ projectIDs: ['KUBUS'], subtreeProjectIDs: [], excludedProjectIDs: [] });
		expect(isProjectOn(s, tree, 'APP', none)).toBe(false);
	});

	it('keeps an exclusion that a group still needs', () => {
		const s = toggleSubprojects(start({ projectIDs: ['KUBUS'], subtreeProjectIDs: ['KUBUS'], excludedProjectIDs: ['WEBSITE'], groupIDs: ['G'] }), tree, 'KUBUS');
		expect(s.excludedProjectIDs).toEqual(['WEBSITE']);
	});

	it('a project of an excluded group ends the branch like the server does', () => {
		const s = start({ projectIDs: ['KUBUS'], subtreeProjectIDs: ['KUBUS'], excludedGroupIDs: ['G'] });
		expect(isProjectOn(s, tree, 'SHOP', new Set(['website']))).toBe(false);
	});

	it('does not hang on a parent cycle', () => {
		const loop = [{ id: 'A', parentID: 'B' }, { id: 'B', parentID: 'A' }];
		expect(isProjectOn(start(), loop, 'A', none)).toBe(false);
	});

	it('mandates have no tick: ticking there is the plain choice', () => {
		const s = toggleProject(emptySelection(), tree, 'KUBUS', none);
		expect(s.projectIDs).toEqual(['KUBUS']);
		expect(s.subtreeProjectIDs).toBeUndefined();
		expect(selectionBody(s)).toEqual({ projectIDs: ['KUBUS'] });
	});
});

describe('stored and sent', () => {
	it('sends the decision even when no project carries the tick', () => {
		expect(selectionBody(start({ projectIDs: ['APP'] })).selection).toEqual({ mode: 'selected', groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [], subtreeProjectIDs: [] });
	});

	it('suggests the tick for connections never asked, and keeps a decision', () => {
		expect(suggestSubprojects(selectionFrom(['KUBUS'], null), null)).toMatchObject({ selection: { subtreeProjectIDs: ['KUBUS'] }, suggested: true });
		const decided = { ...rule, subtreeProjectIDs: [], subtreesDecided: true };
		expect(suggestSubprojects(selectionFrom([], decided), decided)).toMatchObject({ selection: { subtreeProjectIDs: [] }, suggested: false });
		expect(suggestSubprojects(selectionFrom([], null), null).suggested, 'nothing chosen, nothing to suggest').toBe(false);
	});

	it('compares and prunes the ticks', () => {
		const s = start({ projectIDs: ['KUBUS', 'APP'], subtreeProjectIDs: ['KUBUS', 'APP'] });
		expect(sameSelection(s, { ...s, subtreeProjectIDs: ['app', 'kubus'] })).toBe(true);
		expect(sameSelection(s, { ...s, subtreeProjectIDs: [] })).toBe(false);
		expect(pruneSelection(s, ['APP'], []).subtreeProjectIDs).toEqual(['APP']);
		expect(pruneSelection(start({ excludedProjectIDs: ['WEG'] }), ['APP'], []).excludedProjectIDs, 'not readable now, still deselected').toEqual(['WEG']);
		expect('subtreeProjectIDs' in pruneSelection(emptySelection(), [], [])).toBe(false);
	});

	it('a tick alone is no rule line, but is named in words', () => {
		const dto = { ...rule, subtreeProjectIDs: ['KUBUS'], subtreesDecided: true };
		expect(describeRule(dto, (x) => x, (x) => x)).toBeNull();
		expect(subtreeNames(dto, (x) => x.toLowerCase())).toBe('kubus');
		expect(subtreeNames(null, (x) => x)).toBe('');
	});
});

describe('new project in the dialog', () => {
	const grant: OAuthGrant = {
		id: 'C', client_id: 'c', name: 'Claude', scopes: [], project_ids: ['KUBUS'], revoked: false,
		selection: { ...rule, excludedProjectIDs: ['WEBSITE'], subtreeProjectIDs: ['KUBUS'], subtreesDecided: true }
	};
	it('knows which connections get a new sub-project by themselves', () => {
		expect(reachesNewChildren(grant.selection, tree, 'APP')).toBe(true);
		expect(reachesNewChildren(grant.selection, tree, 'WEBSITE')).toBe(false);
		expect(reachesNewChildren(grant.selection, tree, null)).toBe(false);
		expect(accessChoices([grant], [], tree, 'KUBUS')[0].automatic).toBe(true);
		expect(accessChoices([grant], [], tree, 'PRIVAT')[0].automatic).toBe(false);
	});
	it('does not add it a second time as a single project', () => {
		const all = [...tree, { id: 'NEW', parentID: 'KUBUS' }];
		expect(sharePlan('NEW', ['C'], [grant], [], all.map((p) => p.id), all).connect).toEqual([]);
		expect(sharePlan('NEW', ['C'], [grant], [], all.map((p) => p.id), tree).connect).toEqual(['C']);
	});
});
