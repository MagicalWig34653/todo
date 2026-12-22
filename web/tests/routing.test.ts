import { describe, expect, it } from 'vitest';
import { ROUTE_TITLES, buildPath, loginRedirectTarget, parseRoute, safeRedirect } from '../src/lib/routing';

const id = '0DCBB03D-997B-4C08-80CB-9FBD69226644';
describe('routing', () => {
	it('maps simple views both ways', () => {
		for (const p of ['/tasks', '/tasks/inbox', '/tasks/upcoming', '/tasks/up-next', '/tasks/calendar', '/projects', '/search', '/now', '/activity', '/brain', '/costs', '/settings']) {
			expect(buildPath(parseRoute(p))).toBe(p);
		}
		expect(parseRoute('/')).toEqual({ view: 'home' });
		// The former account overview is the start page now (card 6D4BB1C9).
		expect(parseRoute('/overview')).toEqual({ view: 'home' });
		expect(buildPath({ view: 'home' })).toBe('/');
		expect(parseRoute('/for-you')).toEqual({ view: 'forYou' });
	});
	it('old ?task= links open the card window: the URL becomes ?card=task:<id> (UX step 2)', () => {
		const r = parseRoute(`/project/${id}/board`, `?task=${id}`);
		expect(r).toEqual({ view: 'project', projectID: id, sub: 'board', card: { type: 'task', id } });
		expect(buildPath(r)).toBe(`/project/${id}/board?card=task:${id}`);
		// An explicit card wins over an old task parameter.
		expect(parseRoute(`/project/${id}`, `?task=${id}&card=question:${id}`).card).toEqual({ type: 'question', id });
		expect(parseRoute(`/project/${id}`, '?task=kaputt').card).toBeUndefined();
		expect(parseRoute(`/project/${id}`).sub).toBeUndefined();
	});
	it('label, filter, account area, task deep link', () => {
		expect(parseRoute(`/labels/${id}`)).toEqual({ view: 'search', labelID: id });
		expect(buildPath({ view: 'search', filterID: id })).toBe(`/filter/${id}`);
		expect(parseRoute('/settings/passkeys').area).toBe('passkeys');
		expect(parseRoute(`/task/${id}`)).toEqual({ view: 'today', card: { type: 'task', id } });
		expect(buildPath(parseRoute(`/task/${id}`))).toBe(`/tasks?card=task:${id}`);
	});
	it('unknown or malformed paths are notfound', () => {
		for (const p of ['/nix', '/project', `/project/${id}/foo`, '/project/%E0%A4', '/today/x', '/project/a b']) expect(parseRoute(p).view).toBe('notfound');
	});
	it('safeRedirect blocks open redirects and API paths', () => {
		expect(safeRedirect('/project/abc?task=1')).toBe('/project/abc?task=1');
		for (const bad of ['https://evil.example', '//evil.example', '/\\evil', 'javascript:alert(1)', '/v1/tasks', '/oauth/authorize', '/mcp', null, '', '/a\nb'])
			expect(safeRedirect(bad as string)).toBe('/');
		expect(safeRedirect('x', '/today')).toBe('/today');
	});
	it('login redirect accepts only same-origin paths from ?redirect=', () => {
		expect(loginRedirectTarget('?redirect=%2Fproject%2Fabc%2Fboard%3Ftask%3D1')).toBe('/project/abc/board?task=1');
		for (const bad of ['', '?x=1', '?redirect=', '?redirect=https%3A%2F%2Fevil.example', '?redirect=%2F%2Fevil.example', '?redirect=%2Fv1%2Ftasks', '?redirect=%2F', '?redirect=javascript%3Aalert(1)'])
			expect(loginRedirectTarget(bad)).toBeNull();
	});
});

describe('costs page', () => {
	it('has an English path, a German title and no legacy alias', () => {
		expect(parseRoute('/costs')).toEqual({ view: 'costs' });
		expect(buildPath({ view: 'costs' })).toBe('/costs');
		// The seats are part of "Jetzt" (card DF6045E5); the old address leads there.
		expect(parseRoute('/seats')).toEqual({ view: 'now' });
		expect(buildPath(parseRoute('/seats'))).toBe('/now');
		expect(ROUTE_TITLES.costs).toBe('Kosteneffizienz');
		for (const p of ['/kosten', '/kosteneffizienz', '/costs/x']) expect(parseRoute(p).view).toBe('notfound');
	});
});

describe('project chat address (card 1E22D7E9)', () => {
	it('/chat is a project sub path and keeps ?thread=', () => {
		expect(parseRoute(`/project/${id}/chat`)).toEqual({ view: 'project', projectID: id, sub: 'chat' });
		expect(buildPath(parseRoute(`/project/${id}/chat`))).toBe(`/project/${id}/chat`);
		expect(parseRoute(`/project/${id}/chat`, '?thread=project').thread).toBe('project');
		expect(parseRoute(`/project/${id}/chat`, `?thread=task:${id}`).thread).toBe(`task:${id}`);
		expect(buildPath({ view: 'project', projectID: id, sub: 'chat', thread: `task:${id}` })).toBe(`/project/${id}/chat?thread=task:${id}`);
	});
	it('drops a malformed thread key and ignores the key outside the chat', () => {
		for (const bad of ['task:', 'task:a b', 'foo', 'task:../x', '<x>']) expect(parseRoute(`/project/${id}/chat`, `?thread=${encodeURIComponent(bad)}`).thread, bad).toBeUndefined();
		expect(buildPath({ view: 'project', projectID: id, sub: 'list', thread: 'project' })).toBe(`/project/${id}/list`);
	});
	it('the old comment addresses lead to the tab', () => {
		for (const old of ['comments', 'kommentare']) {
			expect(parseRoute(`/project/${id}/${old}`).sub, old).toBe('chat');
			expect(buildPath(parseRoute(`/projekt/${id}/${old}`)), old).toBe(`/project/${id}/chat`);
		}
		expect(buildPath(parseRoute(`/project/${id}/comments`, `?card=task:${id}`))).toBe(`/project/${id}/chat?card=task:${id}`);
	});
});

describe('legacy German paths redirect to English ones', () => {
	const redirect = (p: string) => buildPath(parseRoute(p));
	it('top level views', () => {
		const pairs: Record<string, string> = {
			'/fuer-dich': '/for-you', '/heute': '/tasks', '/eingang': '/tasks/inbox', '/anstehend': '/tasks/upcoming', '/als-naechstes': '/tasks/up-next', '/suche': '/search',
			'/ueberblick': '/', '/overview': '/', '/aktivitaet': '/activity', '/agenten': '/settings/agent-access#agents', '/einstellungen': '/settings', '/hilfe': '/settings/help#getting-started', '/konto': '/settings'
		};
		for (const [old, now] of Object.entries(pairs)) expect(redirect(old), old).toBe(now);
	});
	it('project subpages and tasks keep the id and ?task=', () => {
		expect(redirect(`/projekt/${id}`)).toBe(`/project/${id}`);
		expect(redirect(`/projekt/${id}/liste`)).toBe(`/project/${id}/list`);
		expect(redirect(`/projekt/${id}/ueberblick`)).toBe(`/project/${id}/overview`);
		expect(parseRoute(`/projekt/${id}/kommentare`, `?task=${id}`)).toMatchObject({ view: 'project', sub: 'chat', card: { type: 'task', id } });
		expect(redirect(`/aufgabe/${id}`)).toBe(`/tasks?card=task:${id}`);
	});
	it('settings and help areas', () => {
		expect(redirect('/einstellungen/verwaltung-mail')).toBe('/settings/admin-delivery#admin-mail');
		expect(redirect('/einstellungen/benachrichtigungen')).toBe('/settings/appearance#notifications');
		expect(redirect('/konto/berechtigungen')).toBe('/settings/teams#permissions');
		expect(parseRoute('/settings/admin-mail').area).toBe('verwaltung-mail');
		expect(redirect('/hilfe/erste-schritte')).toBe('/settings/help#getting-started');
		expect(parseRoute('/help/agent-manual').area).toBe('agentenhandbuch');
	});
});
