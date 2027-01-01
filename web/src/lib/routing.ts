/** Pure URL <-> view mapping for the PWA (stable, shareable paths). */
import { helpSettingsArea } from './helpNav.js';
import { areaOfAddress, settingsPath } from './settingsNav.js';
import { buildCardParam, parseCardParam, type CardRef } from './cardRef.js';
import { DEFAULT_TAB, parseCardTab, type CardTab } from './cardTabs.js';
import { parseView, viewQuery } from './timeline.js';
import { filterFromQuery, filterToQuery, isActive } from './overviewFilter.js';

export type RouteView =
	| 'project' | 'projects' | 'forYou' | 'inbox' | 'home' | 'now' | 'today' | 'upcoming' | 'upNext' | 'calendar' | 'search' | 'brain' | 'costs' | 'machines' | 'activity' | 'account' | 'timeline' | 'trash';

export type ProjectSub = 'list' | 'board' | 'overview' | 'chat' | 'graph' | 'pipeline' | 'deploy';

export interface Route {
	view: RouteView | 'notfound';
	projectID?: string;
	sub?: ProjectSub;
	/** `?thread=project|task:<id>` on `/chat`: the conversation to open (link from "Für dich"). */
	thread?: string;
	/** `?card=<type>:<id>`: the large detail window opened over the view. */
	card?: CardRef;
	/** `?card=` was present but is not a valid reference. */
	cardInvalid?: boolean;
	/** `?tab=<name>` next to a valid `?card=` (card detail tab); absent = overview. */
	cardTab?: CardTab;
	labelID?: string;
	filterID?: string;
	/** Filter of the project tab "Überblick" (`/project/<id>/overview?who=…&status=…`) as its query string; absent = no filter. */
	overviewFilter?: string;
	/** Zoom, grouping and selection of `/timeline` as its query string; absent = the defaults. */
	timeline?: string;
	/** `?target=<id>&plan=<id>` on `/project/<id>/deploy`: show exactly this deploy plan (card 6F74579B); without `plan` the comparison of that target. */
	deployPlan?: { target: string; plan?: string };
	/** Settings page or section (`/settings/<page>#<section>`), old addresses included; holds the internal id. */
	area?: string;
}

const SIMPLE: Record<string, RouteView> = {
	'for-you': 'forYou', tasks: 'today', projects: 'projects', search: 'search',
	now: 'now', activity: 'activity', brain: 'brain', costs: 'costs', machines: 'machines', timeline: 'timeline', trash: 'trash'
};
/** `/tasks/<segment>`: the segments of "Aufgaben" and its calendar display (UX step 3). */
const TASK_SUBS: Record<string, RouteView> = { upcoming: 'upcoming', 'up-next': 'upNext', inbox: 'inbox', calendar: 'calendar' };
/**
 * Old paths: still understood, the app replaces the URL with the current one (bookmarks, mail links, app deep links).
 * German paths, the task views before step 3 and `/filter` (filters and labels are part of the search since step 3).
 */
const LEGACY_SIMPLE: Record<string, RouteView> = {
	'fuer-dich': 'forYou', heute: 'today', eingang: 'inbox', anstehend: 'upcoming', 'als-naechstes': 'upNext', suche: 'search',
	ueberblick: 'home', overview: 'home', zeitleiste: 'timeline', aktivitaet: 'activity',
	today: 'today', inbox: 'inbox', upcoming: 'upcoming', 'up-next': 'upNext', calendar: 'calendar', filter: 'search',
	// "Plätze" is the top of "Jetzt" since card DF6045E5.
	seats: 'now',
	// The machine view replaced the pipeline overview (card 4DB2D02B).
	pipeline: 'machines'
};
/** Old pages that moved into the settings with step 3 -> settings entry. */
const LEGACY_SETTINGS: Record<string, string> = { teams: 'teams', agents: 'agenten', agenten: 'agenten' };
const PATH_OF: Partial<Record<RouteView, string>> = {
	forYou: '/for-you', today: '/tasks', upcoming: '/tasks/upcoming', upNext: '/tasks/up-next', inbox: '/tasks/inbox', calendar: '/tasks/calendar',
	projects: '/projects', search: '/search', home: '/', now: '/now', activity: '/activity', brain: '/brain', costs: '/costs', machines: '/machines', timeline: '/timeline', account: '/settings', trash: '/trash'
};
const SUBS: ProjectSub[] = ['list', 'board', 'overview', 'chat', 'graph', 'pipeline', 'deploy'];
/** `comments`/`kommentare` were the project comment dialog; the tab "Chat" replaced it (card 1E22D7E9). */
const LEGACY_SUBS: Record<string, ProjectSub> = { liste: 'list', ueberblick: 'overview', kommentare: 'chat', comments: 'chat' };
const ID = /^[A-Za-z0-9-]{8,64}$/;
const THREAD = /^(project|task:[A-Za-z0-9-]{8,64})$/;

export function parseRoute(pathname: string, search = '', hash = ''): Route {
	const seg = pathname.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return '\0'; } });
	const q = new URLSearchParams(search);
	if (seg.includes('\0')) return { view: 'notfound' };
	// UX step 2: the old task window is gone; `?task=<id>` and `/task/<id>` open the card window (`?card=task:<id>`).
	const taskParam = q.get('task');
	const oldTask = taskParam && ID.test(taskParam) ? taskParam : undefined;
	const { route: base, taskID } = parseSegments(seg, hash);
	const wanted = q.get('thread');
	let route: Route = base.sub === 'chat' && wanted && THREAD.test(wanted) ? { ...base, thread: wanted } : base;
	if (route.view === 'project' && route.sub === 'overview') {
		const filter = filterToQuery(filterFromQuery(q));
		if (isActive(filterFromQuery(q))) route = { ...route, overviewFilter: filter.toString() };
	}
	if (route.view === 'timeline') {
		const query = viewQuery(parseView(search));
		if (query) route = { ...route, timeline: query };
	}
	const target = q.get('target'), plan = q.get('plan');
	if (route.view === 'project' && route.sub === 'deploy' && target && ID.test(target) && (!plan || ID.test(plan))) route = { ...route, deployPlan: plan ? { target, plan } : { target } };
	const legacyTask = taskID ?? oldTask;
	const cardParam = q.get('card') ?? (legacyTask ? `task:${legacyTask}` : null);
	const card = parseCardParam(cardParam);
	const cardTab = parseCardTab(q.get('tab'));
	if (cardParam === null) return route;
	return card ? { ...route, card, ...(cardTab ? { cardTab } : {}) } : { ...route, cardInvalid: true };
}

function parseSegments(seg: string[], hash: string): { route: Route; taskID?: string } {
	const r = (route: Route) => ({ route });
	if (seg.length === 0) return r({ view: 'home' });
	const [a, b, c] = seg;
	if (seg.length === 1 && (SIMPLE[a] || LEGACY_SIMPLE[a])) return r({ view: SIMPLE[a] ?? LEGACY_SIMPLE[a] });
	if (seg.length === 1 && LEGACY_SETTINGS[a]) return r({ view: 'account', area: LEGACY_SETTINGS[a] });
	if (a === 'tasks' && seg.length === 2) return r(TASK_SUBS[b] ? { view: TASK_SUBS[b] } : { view: 'notfound' });
	if ((a === 'project' || a === 'projekt') && b && ID.test(b) && seg.length <= 3) {
		const sub = c ? (LEGACY_SUBS[c] ?? (SUBS.includes(c as ProjectSub) ? (c as ProjectSub) : undefined)) : undefined;
		if (c && !sub) return r({ view: 'notfound' });
		return r({ view: 'project', projectID: b, sub });
	}
	if ((a === 'task' || a === 'aufgabe') && b && ID.test(b) && seg.length === 2) return { route: { view: 'today' }, taskID: b };
	// `/konto/...` is the old path of the settings hub; the normalised area makes the app replace the URL (redirect).
	if ((a === 'settings' || a === 'einstellungen' || a === 'konto') && seg.length <= 2) return r({ view: 'account', area: areaOfAddress(b, hash) });
	// The help pages are settings sections.
	if ((a === 'help' || a === 'hilfe') && seg.length <= 2) return r({ view: 'account', area: helpSettingsArea(b) });
	if (a === 'filter' && b && ID.test(b) && seg.length === 2) return r({ view: 'search', filterID: b });
	if (a === 'labels' && b && ID.test(b) && seg.length === 2) return r({ view: 'search', labelID: b });
	return r({ view: 'notfound' });
}

export function buildPath(r: Route): string {
	let path: string;
	// The anchor of a settings section goes behind the query.
	let hash = '';
	if (r.view === 'project' && r.projectID) path = `/project/${encodeURIComponent(r.projectID)}${r.sub ? `/${r.sub}` : ''}`;
	else if (r.view === 'search' && r.filterID) path = `/filter/${encodeURIComponent(r.filterID)}`;
	else if (r.view === 'search' && r.labelID) path = `/labels/${encodeURIComponent(r.labelID)}`;
	else if (r.view === 'account') {
		[path, hash = ''] = settingsPath(r.area).split('#') as [string, string?];
		if (hash) hash = `#${hash}`;
	}
	else path = PATH_OF[r.view as RouteView] ?? '/tasks';
	const filter = r.view === 'project' && r.sub === 'overview' ? r.overviewFilter : undefined;
	const deploy = r.view === 'project' && r.sub === 'deploy' && r.deployPlan ? `target=${r.deployPlan.target}${r.deployPlan.plan ? `&plan=${r.deployPlan.plan}` : ''}` : '';
	const params = [r.view === 'timeline' ? (r.timeline ?? '') : '', deploy, filter ? filter.replace(/%3A/gi, ':') : '', r.view === 'project' && r.sub === 'chat' && r.thread ? `thread=${r.thread}` : '', r.card ? `card=${buildCardParam(r.card)}` : '', r.card && r.cardTab && r.cardTab !== DEFAULT_TAB ? `tab=${r.cardTab}` : ''].filter(Boolean);
	return `${path}${params.length ? `?${params.join('&')}` : ''}${hash}`;
}

export const ROUTE_TITLES: Record<RouteView | 'notfound', string> = {
	project: 'Projekt', projects: 'Projekte', forYou: 'Für dich', inbox: 'Eingang', home: 'Übersicht', now: 'Jetzt', today: 'Heute', upcoming: 'Anstehend', upNext: 'Als Nächstes', calendar: 'Kalender',
	search: 'Suche', brain: 'Brain', costs: 'Kosteneffizienz', machines: 'Rechner', activity: 'Aktivität', account: 'Einstellungen', timeline: 'Zeitleiste', trash: 'Papierkorb', notfound: 'Nicht gefunden'
};

/** Same-origin, path-only redirect targets; everything else (absolute URLs, `//host`, backslashes, API paths) falls back. */
export function safeRedirect(target: string | null | undefined, fallback = '/'): string {
	if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('\\') || /[\u0000-\u001f]/.test(target)) return fallback;
	try {
		const u = new URL(target, 'http://x.invalid');
		if (u.origin !== 'http://x.invalid') return fallback;
		if (/^\/(v1|mcp|oauth|\.well-known|health|docs|openapi)(\/|$)/.test(u.pathname)) return fallback;
		return u.pathname + u.search + u.hash;
	} catch {
		return fallback;
	}
}

/** Target from `?redirect=<path>` on the login page; only same-origin paths survive `safeRedirect`, otherwise null (stay on the URL). */
export function loginRedirectTarget(search: string): string | null {
	const raw = new URLSearchParams(search).get('redirect');
	if (!raw) return null;
	const target = safeRedirect(raw, '');
	return target === '' || target === '/' ? null : target;
}

/**
 * Return target from `?next=` after login: only the OAuth authorization endpoint of this origin
 * (`/oauth/authorize` with its query, exactly as given); anything else yields null.
 */
export function oauthNextTarget(search: string): string | null {
	const raw = new URLSearchParams(search).get('next');
	if (!raw || raw.length > 4000 || raw.includes('\\') || /[^\x21-\x7e]/.test(raw)) return null;
	if (raw !== '/oauth/authorize' && !raw.startsWith('/oauth/authorize?')) return null;
	return raw;
}
