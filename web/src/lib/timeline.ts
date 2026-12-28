/**
 * Pure rules of the timeline view (UX concept §6, step 8): calendar days, windows, bar geometry, grouping and the address.
 * The data comes from `GET /v1/planning/timeline` (contracts/planning-ext.yaml); days are Berlin calendar days (`YYYY-MM-DD`).
 */
import type { Progress, TaskStatus } from './api.js';
import { addCivilDays, berlinParts, berlinToDate, civilKey, type CivilDay } from './calendar.js';

export interface TimelineConflict {
	kind: 'after_due' | 'prerequisite_open' | 'prerequisite_later';
	lateDays?: number;
	prerequisiteID?: string;
}
export interface TimelineRow {
	taskID: string;
	projectID: string;
	title: string;
	status: TaskStatus;
	version: number;
	startOn?: string;
	plannedAt?: string;
	plannedAllDay: boolean;
	dueAt?: string;
	/** Effective first and last day of the bar; no `start` = a point, no `end` = an open bar. */
	start?: string;
	end?: string;
	/** Real working time from the card's history; no `workEnd` = still being worked on. `start`/`end` stay the plan. */
	workStart?: string;
	workEnd?: string;
	progress: Progress;
	milestoneIDs: string[];
	blocked: boolean;
	canEdit: boolean;
	conflicts: TimelineConflict[];
}
/** Under this key `instant` keeps the moves on their way. */
export const TIMELINE_ROWS = 'timeline-rows';
export interface TimelineMilestone {
	id: string;
	projectID: string;
	title: string;
	dueAt?: string;
	taskIDs: string[];
	canEdit: boolean;
}
export interface TimelineResponse {
	from: string;
	to: string;
	timeZone: string;
	rows: TimelineRow[];
	edges: { taskID: string; prerequisiteID: string }[];
	milestones: TimelineMilestone[];
	unscheduledCount: number;
	nextCursor?: string;
}
export interface TimelineUnscheduled {
	taskID: string;
	projectID: string;
	title: string;
	status: TaskStatus;
	version: number;
	priority: number;
	canEdit: boolean;
}

const civil = (day: string): CivilDay => ({ y: +day.slice(0, 4), m: +day.slice(5, 7), d: +day.slice(8, 10) });
const ordinal = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000;
export const addDays = (day: string, n: number): string => civilKey(addCivilDays(civil(day), n));
export const dayDiff = (from: string, to: string): number => ordinal(to) - ordinal(from);
export const dayOf = (instant: string | Date): string => civilKey(berlinParts(new Date(instant)));
/** 0 = Monday. */
const weekday = (day: string) => (new Date(ordinal(day) * 86_400_000).getUTCDay() + 6) % 7;
export const weekStart = (day: string): string => addDays(day, -weekday(day));
/** An instant moved by whole days; the Berlin wall clock stays. */
export function shiftInstant(instant: string, days: number): string {
	const p = berlinParts(new Date(instant));
	const next = addCivilDays(p, days);
	return berlinToDate(next.y, next.m, next.d, p.h, p.min).toISOString();
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
/** "21.12." */
export const shortDay = (day: string): string => `${+day.slice(8, 10)}.${+day.slice(5, 7)}.`;
/** "Mo 21.12.2026" */
export const longDay = (day: string): string => `${WEEKDAYS[weekday(day)]} ${shortDay(day)}${day.slice(0, 4)}`;

export const ZOOMS = ['day', 'week', 'month'] as const;
export type Zoom = (typeof ZOOMS)[number];
export const GROUPINGS = ['milestone', 'project'] as const;
export type Grouping = (typeof GROUPINGS)[number];
/** Width of one day on the chart. */
export const DAY_PX: Record<Zoom, number> = { day: 44, week: 20, month: 6 };
const CHART_DAYS: Record<Zoom, number> = { day: 35, week: 84, month: 364 };
/** The phone shows one axis without scrolling: a week, four weeks or twelve. */
const LIST_DAYS: Record<Zoom, number> = { day: 7, week: 28, month: 84 };

/** Loaded window: the chart starts one week before the anchor's week, the phone axis with it. */
export function windowOf(zoom: Zoom, anchor: string, phone: boolean): { from: string; to: string; days: number } {
	const from = phone ? weekStart(anchor) : addDays(weekStart(anchor), -7);
	const days = (phone ? LIST_DAYS : CHART_DAYS)[zoom];
	return { from, to: addDays(from, days), days };
}

export function ticks(zoom: Zoom, from: string, days: number): { offset: number; day: string; label: string }[] {
	const all = Array.from({ length: days }, (_, offset) => ({ offset, day: addDays(from, offset) }));
	if (zoom === 'month') return all.filter((t) => t.day.endsWith('-01')).map((t) => ({ ...t, label: `${MONTHS[+t.day.slice(5, 7) - 1]} ${t.day.slice(2, 4)}` }));
	if (zoom === 'week') return all.filter((t) => weekday(t.day) === 0).map((t) => ({ ...t, label: shortDay(t.day) }));
	return all.map((t) => ({ ...t, label: `${WEEKDAYS[weekday(t.day)]} ${+t.day.slice(8, 10)}.` }));
}

/** How far "Früher"/"Später" move the chart: less than it shows, so that nothing is skipped. */
export const STEP_DAYS: Record<Zoom, number> = { day: 7, week: 14, month: 56 };
/** Day offset the chart is scrolled to: the last date mark a little before `focus`, so that no label is cut in half. */
export function chartStart(zoom: Zoom, from: string, days: number, focus: string): number {
	const wanted = dayDiff(from, focus) - (3 * Math.max(DAY_PX[zoom], 20)) / DAY_PX[zoom];
	return ticks(zoom, from, days).findLast((m) => m.offset <= wanted)?.offset ?? 0;
}

/** Milestones of a card that its group heading does not name (grouped by project: all). Server order: earliest first. */
export function extraMilestones(by: Grouping, row: TimelineRow, milestones: TimelineMilestone[]): string[] {
	const own = milestones.filter((m) => row.milestoneIDs.includes(m.id));
	return (by === 'milestone' ? own.slice(1) : own).map((m) => m.title);
}

export interface Bar {
	kind: 'bar' | 'point' | 'open';
	/** Days from the window start, and length in days, both cut to the window. */
	offset: number;
	length: number;
	cutStart: boolean;
	cutEnd: boolean;
}
export type BarState = 'done' | 'running' | 'planned';
export const stateOf = (row: TimelineRow): BarState => (row.status === 'done' ? 'done' : row.workStart ? 'running' : 'planned');

/** The days that are drawn: the real work when the history knows it, else the plan. A running card reaches today. */
export function spanOf(row: TimelineRow, today: string): { start?: string; end?: string } {
	if (!row.workStart) return { start: row.start, end: row.end };
	return { start: row.workStart, end: row.workEnd ?? (today > row.workStart ? today : row.workStart) };
}

/** Days `first` to `last` (from the window start), cut to the window; null outside of it. */
function cut(kind: Bar['kind'], first: number, last: number, days: number): Bar | null {
	if (last < 0 || first >= days) return null;
	const offset = Math.max(0, first);
	return { kind, offset, length: Math.min(days - 1, last) - offset + 1, cutStart: first < 0, cutEnd: last >= days };
}

export function barOf(row: TimelineRow, from: string, days: number, today: string = dayOf(new Date())): Bar | null {
	const { start, end } = spanOf(row, today);
	if (start && end) {
		// Start after the due date (conflict after_due): the bar runs from the end to the start.
		const [first, last] = [dayDiff(from, start), dayDiff(from, end)].sort((a, b) => a - b);
		return cut('bar', first, last, days);
	}
	if (end) return cut('point', dayDiff(from, end), dayDiff(from, end), days);
	if (!start) return null;
	const first = dayDiff(from, start);
	return cut('open', first, row.status === 'done' ? first : Math.max(first, days - 1), days);
}

/** What a running card still has planned after its work so far: up to its due day. */
export function restOf(row: TimelineRow, from: string, days: number, today: string): Bar | null {
	const worked = spanOf(row, today).end;
	if (!row.workStart || row.workEnd || !row.end || !worked || row.end <= worked) return null;
	return cut('bar', dayDiff(from, worked) + 1, dayDiff(from, row.end), days);
}

/** Percent to draw, or null when nothing is known (then no share is drawn). */
export const progressOf = (row: TimelineRow): number | null => (row.progress.source === 'none' ? null : row.progress.percent);
/** Only work under way is filled by its share; progress reported on a planned card is not work done. */
export const shareOf = (row: TimelineRow): number | null => (stateOf(row) === 'running' ? progressOf(row) : null);
/** A finished card is not late any more: its bar shows what happened. */
export const isLate = (row: TimelineRow): boolean => row.status !== 'done' && row.conflicts.some((c) => c.lateDays !== undefined);

export interface Group {
	id: string;
	title: string;
	/** Due day of the milestone the group stands for. */
	due?: string;
	marks: { id: string; title: string; day: string }[];
	rows: TimelineRow[];
}
const markOf = (m: TimelineMilestone) => ({ id: m.id, title: m.title, day: dayOf(m.dueAt!) });

/** Milestone groups in the order of the server (earliest due first), cards without one last; or one group per project. */
export function groupRows(
	by: Grouping, rows: TimelineRow[], milestones: TimelineMilestone[], projectNames: Record<string, string>, from: string, to: string,
	noneTitle = ''
): Group[] {
	const inWindow = (m: { day: string }) => m.day >= from && m.day < to;
	if (by === 'project') {
		return [...new Set(rows.map((r) => r.projectID))]
			.map((id) => ({
				id,
				title: projectNames[id] ?? '',
				marks: milestones.filter((m) => m.projectID === id && m.dueAt).map(markOf).filter(inWindow),
				rows: rows.filter((r) => r.projectID === id)
			}))
			.sort((a, b) => a.title.localeCompare(b.title, 'de'));
	}
	// Under the earliest of its milestones.
	const first = (r: TimelineRow) => milestones.find((m) => r.milestoneIDs.includes(m.id))?.id;
	const groups: Group[] = milestones.map((m) => ({
		id: m.id,
		title: m.title,
		due: m.dueAt ? dayOf(m.dueAt) : undefined,
		marks: m.dueAt ? [markOf(m)].filter(inWindow) : [],
		rows: rows.filter((r) => first(r) === m.id)
	}));
	const rest = rows.filter((r) => !first(r));
	if (rest.length) groups.push({ id: 'none', title: noneTitle, marks: [], rows: rest });
	// A milestone without a card in the window stays as long as its own date is inside.
	return groups.filter((g) => g.rows.length > 0 || (g.due !== undefined && g.due >= from && g.due < to));
}

export interface ViewState {
	zoom: Zoom;
	group: Grouping;
	/** Selection: one project (with its subprojects) or one own project group; neither = everything. */
	project?: string;
	projectGroup?: string;
}
const ID = /^[A-Za-z0-9-]{8,64}$/;
export function parseView(query: string): ViewState {
	const q = new URLSearchParams(query);
	const zoom = ZOOMS.find((z) => z === q.get('zoom')) ?? 'week';
	const group = GROUPINGS.find((g) => g === q.get('group')) ?? 'milestone';
	const project = q.get('project'), projectGroup = q.get('projectGroup');
	return {
		zoom, group,
		...(project && ID.test(project) ? { project } : projectGroup && ID.test(projectGroup) ? { projectGroup } : {})
	};
}
export function viewQuery(v: ViewState): string {
	const q = new URLSearchParams();
	if (v.zoom !== 'week') q.set('zoom', v.zoom);
	if (v.group !== 'milestone') q.set('group', v.group);
	if (v.project) q.set('project', v.project);
	else if (v.projectGroup) q.set('projectGroup', v.projectGroup);
	return q.toString();
}
