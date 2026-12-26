import type { RouteView } from './routing.js';

/**
 * Main areas of the PWA (UX concept §2, §3; step 3, card BF97A6C6): the sidebar and the phone tab bar show only these.
 * "Zeitleiste" joined with step 8 (card 3FA84340).
 */
export type Area = 'home' | 'forYou' | 'now' | 'tasks' | 'projects' | 'timeline' | 'search';
export const AREAS: Area[] = ['home', 'forYou', 'tasks', 'projects', 'timeline', 'now', 'search'];
/** Tabs of the phone bar; the search is the round key beside them, "Jetzt" is linked from "Für dich". */
export const PHONE_AREAS: Area[] = ['home', 'forYou', 'tasks', 'projects', 'timeline'];

/** Segments of "Aufgaben"; the calendar is a second display next to the list. */
export const TASK_SEGMENTS = ['today', 'upcoming', 'upNext', 'inbox'] as const;
export type TaskSegment = (typeof TASK_SEGMENTS)[number];

/**
 * Views that step 4 merges into "Für dich"; until then they are linked from there and count as part of it.
 * "Jetzt" (with the seats on top) is an area of its own since card DF6045E5.
 */
export const FOR_YOU_MORE = ['activity', 'brain', 'machines', 'costs'] as const;

const AREA_OF: Partial<Record<RouteView, Area>> = {
	home: 'home',
	forYou: 'forYou', activity: 'forYou', brain: 'forYou', machines: 'forYou', costs: 'forYou',
	now: 'now',
	today: 'tasks', upcoming: 'tasks', upNext: 'tasks', inbox: 'tasks', calendar: 'tasks', trash: 'tasks',
	projects: 'projects', project: 'projects',
	timeline: 'timeline',
	search: 'search'
};

/** Area a view belongs to (highlighted in the navigation); settings and "not found" belong to none. */
export const areaOf = (view: RouteView | 'notfound'): Area | null => (view === 'notfound' ? null : (AREA_OF[view] ?? null));

/** View that opens when the area is chosen. */
export const AREA_START: Record<Area, RouteView> = { home: 'home', forYou: 'forYou', now: 'now', tasks: 'today', projects: 'projects', timeline: 'timeline', search: 'search' };
