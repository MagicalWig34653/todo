// UX step 3 (card BF97A6C6): five areas, task segments with the calendar, teams/agents/help moved into the settings.
import { describe, expect, it } from 'vitest';
import { buildPath, parseRoute } from '../src/lib/routing';
import { AREAS, FOR_YOU_MORE, TASK_SEGMENTS, areaOf } from '../src/lib/areas';
import { findEntry, normalizeArea, visibleGroups } from '../src/lib/settingsNav';

const id = '0DCBB03D-997B-4C08-80CB-9FBD69226644';
const redirect = (p: string, q = '') => buildPath(parseRoute(p, q));

describe('areas', () => {
	it('main navigation has the areas of the concept (with the timeline of step 8)', () => {
		expect(AREAS).toEqual(['home', 'forYou', 'tasks', 'projects', 'timeline', 'now', 'search']);
		expect(areaOf('home')).toBe('home');
	});
	it('every view belongs to one area', () => {
		for (const v of ['forYou', 'activity', 'brain', 'pipeline', 'costs'] as const) expect(areaOf(v)).toBe('forYou');
		expect(areaOf('now')).toBe('now');
		for (const v of ['today', 'upcoming', 'upNext', 'inbox', 'calendar'] as const) expect(areaOf(v)).toBe('tasks');
		for (const v of ['projects', 'project'] as const) expect(areaOf(v)).toBe('projects');
		expect(areaOf('search')).toBe('search');
		expect(areaOf('timeline')).toBe('timeline');
		expect(areaOf('account')).toBeNull();
	});
	it('task segments and the views reached from "Für dich" until step 4', () => {
		expect(TASK_SEGMENTS).toEqual(['today', 'upcoming', 'upNext', 'inbox']);
		expect(FOR_YOU_MORE).toEqual(['activity', 'brain', 'pipeline', 'costs']);
	});
});

describe('new addresses', () => {
	it('tasks live under /tasks', () => {
		const pairs: Record<string, string> = { '/tasks': 'today', '/tasks/upcoming': 'upcoming', '/tasks/up-next': 'upNext', '/tasks/inbox': 'inbox', '/tasks/calendar': 'calendar' };
		for (const [p, view] of Object.entries(pairs)) {
			expect(parseRoute(p).view, p).toBe(view);
			expect(buildPath(parseRoute(p)), p).toBe(p);
		}
		expect(parseRoute('/tasks/nix').view).toBe('notfound');
	});
	it('timeline keeps zoom, grouping and selection in the address', () => {
		expect(parseRoute('/timeline')).toEqual({ view: 'timeline' });
		expect(redirect('/timeline', '?zoom=day&group=project&nonsense=1')).toBe('/timeline?zoom=day&group=project');
		expect(redirect('/zeitleiste')).toBe('/timeline');
	});
	it('projects overview', () => {
		expect(parseRoute('/projects')).toEqual({ view: 'projects' });
		expect(buildPath({ view: 'projects' })).toBe('/projects');
	});
});

describe('old addresses redirect', () => {
	it('task views', () => {
		const pairs: Record<string, string> = {
			'/today': '/tasks', '/heute': '/tasks', '/upcoming': '/tasks/upcoming', '/anstehend': '/tasks/upcoming', '/up-next': '/tasks/up-next',
			'/als-naechstes': '/tasks/up-next', '/inbox': '/tasks/inbox', '/eingang': '/tasks/inbox', '/calendar': '/tasks/calendar'
		};
		for (const [old, now] of Object.entries(pairs)) expect(redirect(old), old).toBe(now);
		expect(redirect(`/task/${id}`)).toBe(`/tasks?card=task:${id}`);
		expect(redirect(`/aufgabe/${id}`)).toBe(`/tasks?card=task:${id}`);
		expect(redirect('/today', `?card=task:${id}`)).toBe(`/tasks?card=task:${id}`);
	});
	it('teams, agents and help open the settings', () => {
		expect(redirect('/teams')).toBe('/settings/teams');
		expect(redirect('/agents')).toBe('/settings/agent-access#agents');
		expect(redirect('/agenten')).toBe('/settings/agent-access#agents');
		expect(redirect('/help')).toBe('/settings/help#getting-started');
		expect(redirect('/hilfe')).toBe('/settings/help#getting-started');
		expect(redirect('/help/getting-started')).toBe('/settings/help#getting-started');
		expect(redirect('/hilfe/erste-schritte')).toBe('/settings/help#getting-started');
		expect(redirect('/help/shortcuts')).toBe('/settings/help#shortcuts');
		expect(redirect('/help/agent-manual')).toBe('/settings/help#agent-manual');
		expect(redirect('/help/about')).toBe('/settings/help#about');
		// The help page "Claude Code" was the same page as the setting "Claude Code (MCP)".
		expect(redirect('/help/claude-code')).toBe('/settings/agent-access#mcp');
		expect(parseRoute('/help/a/b').view).toBe('notfound');
	});
	it('filters and labels are part of the search', () => {
		expect(redirect('/filter')).toBe('/search');
		expect(redirect(`/filter/${id}`)).toBe(`/filter/${id}`);
	});
});

describe('settings gain teams, agents and help', () => {
	it('entries exist for everybody', () => {
		const ids = visibleGroups(false).flatMap((g) => g.entries.flatMap((p) => p.sections.map((s) => s.id)));
		for (const e of ['teams', 'agenten', 'erste-schritte', 'tastaturkuerzel', 'agentenhandbuch', 'ueber']) expect(ids, e).toContain(e);
		expect(findEntry('teams')?.adminOnly).toBeFalsy();
		expect(findEntry('ueber')?.id).toBe('hilfe');
	});
	it('agents and runners are one entry, the old runner page leads there', () => {
		expect(findEntry('runner')).toBeUndefined();
		expect(normalizeArea('runner')).toBe('agenten');
		expect(redirect('/settings/runner')).toBe('/settings/agent-access#agents');
	});
});

describe('recent projects', () => {
	it('newest first, no duplicates, at most five', async () => {
		const { pushRecent } = await import('../src/lib/recentProjects');
		let list: string[] = [];
		for (const id of ['a', 'b', 'c', 'a', 'd', 'e', 'f']) list = pushRecent(list, id);
		expect(list).toEqual(['f', 'e', 'd', 'a', 'c']);
	});
});
