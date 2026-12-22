/**
 * Widget layout of the start page (card 6D4BB1C9). It is stored per account in the preferences document
 * (`dashboard.widgets`); the greeting is fixed on top and therefore not part of the movable list.
 */
export const WIDGET_IDS = ['openTasks', 'projects', 'utilization', 'flow', 'dueThisWeek', 'activity', 'nextDone'] as const;
export type WidgetID = (typeof WIDGET_IDS)[number];

export const WIDGET_SIZES = ['small', 'medium', 'large'] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];

export interface WidgetPlacement {
	id: WidgetID;
	visible: boolean;
	size: WidgetSize;
}

/** Order and sizes of the approved design: the chart on top, projects and the next milestone below it. */
const DEFAULTS: [WidgetID, WidgetSize][] = [['openTasks', 'large'], ['projects', 'medium'], ['nextDone', 'medium'], ['dueThisWeek', 'small'], ['activity', 'small'], ['utilization', 'small'], ['flow', 'large']];
export const DEFAULT_LAYOUT: WidgetPlacement[] = DEFAULTS.map(([id, size]) => ({ id, visible: true, size }));

export const RANGES = ['week', 'month', 'year'] as const;
export type Range = (typeof RANGES)[number];

/** Series of the chart for a range (days, or weeks for the year), its total and the change against the range before. */
export function doneHistory(perDay: number[], range: Range): { series: number[]; total: number; change: number | null } {
	const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
	const days = range === 'week' ? 7 : range === 'month' ? 30 : 364;
	const window = perDay.slice(-days);
	const series = range === 'year' ? Array.from({ length: 52 }, (_, i) => sum(window.slice(i * 7, i * 7 + 7))) : window;
	const total = sum(window);
	const before = range === 'year' ? 0 : sum(perDay.slice(-2 * days, -days));
	return { series, total, change: before > 0 ? Math.round(((total - before) / before) * 100) : null };
}

const known = (id: string): id is WidgetID => (WIDGET_IDS as readonly string[]).includes(id);

/** Stored layout first (unknown entries dropped), widgets it does not name yet at the end with their defaults. */
export function mergeLayout(stored: { id: string; visible: boolean; size: string }[] | null | undefined): WidgetPlacement[] {
	const result: WidgetPlacement[] = [];
	for (const w of stored ?? []) {
		if (!known(w.id) || result.some((r) => r.id === w.id)) continue;
		const size = (WIDGET_SIZES as readonly string[]).includes(w.size) ? (w.size as WidgetSize) : 'small';
		result.push({ id: w.id, visible: w.visible, size });
	}
	return [...result, ...DEFAULT_LAYOUT.filter((d) => !result.some((r) => r.id === d.id))];
}

export function moveWidget(layout: WidgetPlacement[], id: WidgetID, step: -1 | 1): WidgetPlacement[] {
	const from = layout.findIndex((w) => w.id === id), to = from + step;
	if (from < 0 || to < 0 || to >= layout.length) return layout;
	const next = [...layout];
	[next[from], next[to]] = [next[to], next[from]];
	return next;
}

export const resizeWidget = (layout: WidgetPlacement[], id: WidgetID, size: WidgetSize): WidgetPlacement[] =>
	layout.map((w) => (w.id === id ? { ...w, size } : w));

export const toggleWidget = (layout: WidgetPlacement[], id: WidgetID): WidgetPlacement[] =>
	layout.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));

export const doneTasksKey = (total: number) => (total === 1 ? 'dash.next.tasksOne' : 'dash.next.tasks');
