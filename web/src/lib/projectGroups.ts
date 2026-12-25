/** Project groups and rule selections (ADR 0037, card BEF08998 part 3): pure helpers for the settings pages. No DOM. */

import type { MessageKey } from './i18n/index.js';

export type SelectionMode = 'selected' | 'all_except';

/** A connection's or mandate's choice: explicit projects plus the rule (contracts/connections.yaml 1.7.0, `Selection`). */
export interface Selection {
	mode: SelectionMode;
	projectIDs: string[];
	groupIDs: string[];
	excludedProjectIDs: string[];
	excludedGroupIDs: string[];
	/** Card BBD9F607: chosen projects whose sub-projects belong to the choice, later ones too. Absent: this form knows no tick (mandates). */
	subtreeProjectIDs?: string[];
}

/** `selection` as the server answers it; absent/null means "explicit projects only". */
export interface SelectionDTO {
	mode: string;
	projectIDs: string[];
	groupIDs: string[];
	excludedProjectIDs: string[];
	excludedGroupIDs: string[];
	/** Card BBD9F607; absent on older servers. */
	subtreeProjectIDs?: string[];
	/** The person saved the choice in a form that offers the tick; otherwise it is suggested the next time. */
	subtreesDecided?: boolean;
}

export interface ProjectGroup {
	id: string;
	name: string;
	/** Members the person can read now. */
	projectIDs: string[];
}

/** How a group change moves the reach of one connection or mandate (`dryRun` answers it before saving). */
export interface SelectionChange {
	kind: 'mandate' | 'connection';
	grantID: string;
	name: string;
	added: string[];
	removed: string[];
}

export interface SelectionPreview {
	projectIDs: string[];
	/** Own projects an agent created: "all" leaves them out until the person picks them or puts them in a group. */
	agentCreatedProjectIDs: string[];
}

export const MAX_GROUP_NAME = 80;

const k = (id: string) => id.toLowerCase();

export const emptySelection = (): Selection => ({ mode: 'selected', projectIDs: [], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] });

export const isPlain = (s: Selection) =>
	s.mode === 'selected' && s.groupIDs.length === 0 && s.excludedProjectIDs.length === 0 && s.excludedGroupIDs.length === 0;

/** Whether the selection names anything at all (an empty group counts: it may get members). */
export const namesSomething = (s: Selection) => s.projectIDs.length > 0 || s.groupIDs.length > 0 || s.mode === 'all_except';

/** Request body part: a plain list goes without `selection` (old meaning, old servers). */
export function selectionBody(s: Selection): { projectIDs: string[]; selection?: Omit<Selection, 'projectIDs'> } {
	if (isPlain(s) && !s.subtreeProjectIDs) return { projectIDs: [...s.projectIDs] };
	return {
		projectIDs: [...s.projectIDs],
		selection: { mode: s.mode, groupIDs: [...s.groupIDs], excludedProjectIDs: [...s.excludedProjectIDs], excludedGroupIDs: [...s.excludedGroupIDs], ...(s.subtreeProjectIDs ? { subtreeProjectIDs: [...s.subtreeProjectIDs] } : {}) }
	};
}

/** Form state from a server answer: with a rule its own explicit list counts, otherwise `explicit`. */
export function selectionFrom(explicit: readonly string[], dto: SelectionDTO | null | undefined): Selection {
	if (!dto) return { ...emptySelection(), projectIDs: [...explicit] };
	return {
		mode: dto.mode === 'all_except' ? 'all_except' : 'selected',
		projectIDs: [...dto.projectIDs],
		groupIDs: [...dto.groupIDs],
		excludedProjectIDs: [...dto.excludedProjectIDs],
		excludedGroupIDs: [...dto.excludedGroupIDs]
	};
}

export function toggleID(list: readonly string[], id: string): string[] {
	return list.some((x) => k(x) === k(id)) ? list.filter((x) => k(x) !== k(id)) : [...list, id];
}

export const hasID = (list: readonly string[], id: string) => list.some((x) => k(x) === k(id));

/** Added and removed ids (compared case-insensitively). */
export function diffIDs(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
	const was = new Set(before.map(k)), will = new Set(after.map(k));
	return { added: after.filter((id) => !was.has(k(id))), removed: before.filter((id) => !will.has(k(id))) };
}

/** Same rules as the server: 1 to 80 characters after trimming, unique per person regardless of case. */
export function groupNameProblem(raw: string, groups: readonly ProjectGroup[], selfID?: string): MessageKey | null {
	const name = raw.trim().replace(/\s+/g, ' ');
	if (!name || name.length > MAX_GROUP_NAME) return 'projectGroups.error.name';
	if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase() && (!selfID || k(g.id) !== k(selfID)))) return 'projectGroups.error.taken';
	return null;
}

/** Same choice? Order and letter case of the ids do not matter. */
export function sameSelection(a: Selection, b: Selection): boolean {
	const norm = (s: Selection) => JSON.stringify([s.mode, ...[s.projectIDs, s.groupIDs, s.excludedProjectIDs, s.excludedGroupIDs, s.subtreeProjectIDs ?? []].map((l) => l.map(k).sort())]);
	return norm(a) === norm(b);
}

/** Drops ids that no longer exist in the loaded lists (a project or group vanished while the form was open). */
export function pruneSelection(s: Selection, projectIDs: readonly string[], groupIDs: readonly string[]): Selection {
	const p = new Set(projectIDs.map(k)), g = new Set(groupIDs.map(k));
	return {
		mode: s.mode,
		projectIDs: s.projectIDs.filter((id) => p.has(k(id))),
		groupIDs: s.groupIDs.filter((id) => g.has(k(id))),
		// Connections keep the exclusion of a project the person cannot read right now: a later share must not bring it back.
		excludedProjectIDs: s.subtreeProjectIDs ? [...s.excludedProjectIDs] : s.excludedProjectIDs.filter((id) => p.has(k(id))),
		excludedGroupIDs: s.excludedGroupIDs.filter((id) => g.has(k(id))),
		...(s.subtreeProjectIDs ? { subtreeProjectIDs: s.subtreeProjectIDs.filter((id) => p.has(k(id))) } : {})
	};
}

/** One line describing a rule ("Alle eigenen Projekte außer …", "Gruppen: …"); null for a plain list. */
export function describeRule(
	dto: SelectionDTO | null | undefined,
	groupName: (id: string) => string,
	projectName: (id: string) => string
): { key: MessageKey; groups: string; excluded: string } | null {
	if (!dto) return null;
	if (dto.mode !== 'all_except' && !dto.groupIDs.length && !dto.excludedProjectIDs.length && !dto.excludedGroupIDs.length) return null;
	const excluded = [...dto.excludedGroupIDs.map(groupName), ...dto.excludedProjectIDs.map(projectName)].join(', ');
	const key: MessageKey = dto.mode === 'all_except'
		? excluded ? 'projectGroups.rule.allExcept' : 'projectGroups.rule.all'
		: dto.groupIDs.length ? excluded ? 'projectGroups.rule.groupsExcept' : 'projectGroups.rule.groups' : 'projectGroups.rule.selectedExcept';
	return { key, groups: dto.groupIDs.map(groupName).join(', '), excluded };
}

/** The sentence the page shows under the choice: new projects join by themselves with "all except" and with groups. */
export function selectionSummaryKey(s: Selection): MessageKey | null {
	if (s.mode === 'all_except') return 'projectGroups.selection.allExceptHint';
	if (s.groupIDs.length > 0) return 'projectGroups.selection.groupsHint';
	return null;
}

/** What the tree helpers need of a project. */
export interface TreeProject {
	id: string;
	parentID?: string | null;
}

/** Is `id` part of the choice because a project above it includes its sub-projects? `out` (lower case) ends a branch, as on the server. */
function covered(s: Selection, projects: readonly TreeProject[], id: string, out: ReadonlySet<string>): boolean {
	if (!s.subtreeProjectIDs?.length) return false;
	const parent = new Map(projects.map((p) => [k(p.id), p.parentID ? k(p.parentID) : null]));
	const seen = new Set([k(id)]);
	for (let a = parent.get(k(id)); a && parent.has(a) && !seen.has(a); a = parent.get(a)) {
		if (out.has(a)) return false;
		if (hasID(s.projectIDs, a) && hasID(s.subtreeProjectIDs, a)) return true;
		seen.add(a);
	}
	return false;
}

const excludedOf = (s: Pick<Selection, 'excludedProjectIDs'>, groupOut: ReadonlySet<string>) => new Set([...s.excludedProjectIDs.map(k), ...groupOut]);

/** Projects of the excluded groups (lower case): they end a branch like an excluded project. */
export const excludedByGroups = (s: Selection, groups: readonly ProjectGroup[]): ReadonlySet<string> =>
	new Set(groups.filter((g) => hasID(s.excludedGroupIDs, g.id)).flatMap((g) => g.projectIDs.map(k)));

/** Does the project come along with one above it (whether or not the person deselected it)? */
export const isCovered = (s: Selection, projects: readonly TreeProject[], id: string, groupOut: ReadonlySet<string>) =>
	covered(s, projects, id, excludedOf(s, groupOut));

/** The state of a project's own checkbox. */
export function isProjectOn(s: Selection, projects: readonly TreeProject[], id: string, groupOut: ReadonlySet<string>): boolean {
	const out = excludedOf(s, groupOut);
	return covered(s, projects, id, out) ? !out.has(k(id)) : hasID(s.projectIDs, id);
}

const without = (list: readonly string[], id: string) => list.filter((x) => k(x) !== k(id));

/** Without groups an exclusion only means "not this sub-project": it goes once nothing above it is ticked any more. */
function dropLoose(before: Selection, after: Selection, projects: readonly TreeProject[]): Selection {
	if (after.mode === 'all_except' || after.groupIDs.length) return after;
	const none = new Set<string>();
	return { ...after, excludedProjectIDs: after.excludedProjectIDs.filter((id) => !covered(before, projects, id, none) || covered(after, projects, id, none)) };
}

/** A click on a project: chosen with its sub-projects by default; a covered one is deselected (or taken back). */
export function toggleProject(s: Selection, projects: readonly TreeProject[], id: string, groupOut: ReadonlySet<string>): Selection {
	if (!s.subtreeProjectIDs) return { ...s, projectIDs: toggleID(s.projectIDs, id) };
	const on = isProjectOn(s, projects, id, groupOut);
	const removed = { ...s, projectIDs: without(s.projectIDs, id), subtreeProjectIDs: without(s.subtreeProjectIDs, id) };
	if (isCovered(s, projects, id, groupOut)) {
		const excludedProjectIDs = without(s.excludedProjectIDs, id);
		return on ? { ...removed, excludedProjectIDs: [...excludedProjectIDs, id] } : { ...s, excludedProjectIDs };
	}
	if (on) return dropLoose(s, removed, projects);
	return { ...s, projectIDs: [...s.projectIDs, id], subtreeProjectIDs: [...without(s.subtreeProjectIDs, id), id] };
}

/** A click on "mit Unterprojekten" of a chosen project. */
export function toggleSubprojects(s: Selection, projects: readonly TreeProject[], id: string): Selection {
	return dropLoose(s, { ...s, subtreeProjectIDs: toggleID(s.subtreeProjectIDs ?? [], id) }, projects);
}

/** O1: a connection never asked gets the tick suggested for every chosen project; it applies once the person saves. */
export function suggestSubprojects(s: Selection, dto: SelectionDTO | null | undefined): { selection: Selection; suggested: boolean } {
	if (dto?.subtreesDecided) return { selection: { ...s, subtreeProjectIDs: [...(dto.subtreeProjectIDs ?? [])] }, suggested: false };
	return { selection: { ...s, subtreeProjectIDs: [...s.projectIDs] }, suggested: s.projectIDs.length > 0 };
}

/** Names of the projects whose sub-projects belong to the choice; '' without any. */
export const subtreeNames = (dto: SelectionDTO | null | undefined, projectName: (id: string) => string) =>
	(dto?.subtreeProjectIDs ?? []).map(projectName).sort((a, b) => a.localeCompare(b, 'de')).join(', ');

/** Would a new project under `parentID` belong to this stored choice by itself? */
export function reachesNewChildren(dto: SelectionDTO | null | undefined, projects: readonly TreeProject[], parentID: string | null | undefined): boolean {
	if (!dto || !parentID) return false;
	const child = ' new';
	return isCovered(dto as Selection, [...projects, { id: child, parentID }], child, new Set());
}
