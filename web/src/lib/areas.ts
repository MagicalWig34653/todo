import type { RouteView } from './routing.js';

/**
 * Main areas of the PWA (UX concept §2, §3; step 3, card BF97A6C6): the sidebar and the phone tab bar show only these.
 * "Zeitleiste" joins with step 8, when its view exists (until then it would be an empty page).
 */
export type Area = 'home' | 'forYou' | 'tasks' | 'projects' | 'search';
export const AREAS: Area[] = ['home', 'forYou', 'tasks', 'projects', 'search'];

/** Segments of "Aufgaben"; the calendar is a second display next to the list. */
export const TASK_SEGMENTS = ['today', 'upcoming', 'upNext', 'inbox'] as const;
export type TaskSegment = (typeof TASK_SEGMENTS)[number];

/**
 * Views that step 4 merges into "Für dich"; until then they are linked from there and count as part of it.
 * "Jetzt" has its own entry on "Für dich" already (NowEntry with live numbers), so it is not repeated here.
 */
export const FOR_YOU_MORE = ['activity', 'brain', 'pipeline', 'seats', 'costs'] as const;

const AREA_OF: Partial<Record<RouteView, Area>> = {
	home: 'home',
	forYou: 'forYou', now: 'forYou', activity: 'forYou', brain: 'forYou', pipeline: 'forYou', seats: 'forYou', costs: 'forYou',
	today: 'tasks', upcoming: 'tasks', upNext: 'tasks', inbox: 'tasks', calendar: 'tasks',
	projects: 'projects', project: 'projects',
	search: 'search'
};

/** Area a view belongs to (highlighted in the navigation); settings and "not found" belong to none. */
export const areaOf = (view: RouteView | 'notfound'): Area | null => (view === 'notfound' ? null : (AREA_OF[view] ?? null));

/** View that opens when the area is chosen. */
export const AREA_START: Record<Area, RouteView> = { home: 'home', forYou: 'forYou', tasks: 'today', projects: 'projects', search: 'search' };
