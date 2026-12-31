import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike, type OAuthGrant, type Project } from '../src/lib/api';
import { de } from '../src/lib/i18n/de';
import { connectionName, connectionsForProject, scopeLabel, sortGrants } from '../src/lib/oauth';

function recorder(body: unknown, status = 200) {
	const calls: { url: string; init?: RequestInit }[] = [];
	const fetchFn: FetchLike = async (url, init) => {
		calls.push({ url, init });
		return new Response(status === 204 ? null : JSON.stringify(body), { status });
	};
	return { calls, api: createApi(fetchFn) };
}

describe('oauth api', () => {
	it('lists and revokes grants', async () => {
		const list = recorder([]);
		await list.api.listOAuthGrants();
		expect(list.calls[0].url).toBe('/oauth/grants');
		const del = recorder(null, 204);
		await del.api.revokeOAuthGrant('g1');
		expect(del.calls[0]).toMatchObject({ url: '/oauth/grants/g1', init: { method: 'DELETE' } });
	});
	it('issues recovery codes under /v1/identity', async () => {
		const { calls, api } = recorder({ token: 't', expiresAt: '2026-10-26T10:00:00Z' });
		const r = await api.issueRecovery('a/b');
		expect(r.token).toBe('t');
		expect(calls[0].url).toBe('/v1/identity/accounts/a%2Fb/recovery');
		expect(calls[0].init?.method).toBe('POST');
	});
});

describe('oauth helpers', () => {
	it('puts active grants first without reordering otherwise', () => {
		const gs = [{ id: '1', revoked: true }, { id: '2', revoked: false }, { id: '3', revoked: true }, { id: '4', revoked: false }] as OAuthGrant[];
		expect(sortGrants(gs).map((g) => g.id)).toEqual(['2', '4', '1', '3']);
	});
	it('localizes known scopes and passes unknown through', () => {
		expect(scopeLabel('tasks:read')).toBe(de['scope.tasks:read']);
		expect(scopeLabel('other')).toBe('other');
	});
});

describe('connections in the share dialog', () => {
	const g = (id: string, name: string, projects: string[], over: Partial<OAuthGrant> = {}): OAuthGrant => ({ id, client_id: 'c'.repeat(8) + id, client_name: name, scopes: ['tasks:read'], project_ids: projects, revoked: false, ...over });
	it('lists active connections, those with access first', () => {
		const list = connectionsForProject([g('1', 'Zed', []), g('2', 'Alpha', ['p']), g('3', 'Gone', ['p'], { revoked: true }), g('4', 'Beta', ['p'])], 'p');
		expect(list.map((c) => [connectionName(c.grant), c.allowed])).toEqual([['Alpha', true], ['Beta', true], ['Zed', false]]);
	});
	it('falls back to a short id without a client name', () => {
		expect(connectionName(g('1', ' ', []))).toBe('cccccccc');
	});
});

describe('named connections and project participants', () => {
	const grant = (over: Partial<OAuthGrant> = {}): OAuthGrant => ({ id: 'g1', client_id: 'cccccccc-1', client_name: 'Claude Code', scopes: ['tasks:read'], project_ids: ['p1'], revoked: false, ...over });
	it('prefers the chosen name over the client name', async () => {
		const { connectionName: name } = await import('../src/lib/oauth');
		expect(name(grant({ name: 'Mac mini Claude Code' }))).toBe('Mac mini Claude Code');
		expect(name(grant({ name: '  ' }))).toBe('Claude Code');
	});
	it('calls the connection endpoints', async () => {
		const { calls, api } = recorder({ id: 'g1' });
		await api.renameOAuthGrant('g1', 'Build-Mac');
		await api.addProjectConnection('p1', 'g1');
		await api.removeProjectConnection('p1', 'g1');
		await api.allowAccessRequest('r1');
		await api.ignoreAccessRequest('r1');
		expect(calls.map((c) => `${c.init?.method} ${c.url.replace(/^.*?(\/oauth|\/projects|\/connection)/, '$1')}`)).toEqual([
			'PATCH /oauth/grants/g1', 'PUT /projects/p1/connections', 'DELETE /projects/p1/connections/g1',
			'POST /connection-access-requests/r1/allow', 'POST /connection-access-requests/r1/ignore'
		]);
	});
	it('counts access notices in the attention badge', async () => {
		const { attentionCount } = await import('../src/lib/commandCenter');
		expect(attentionCount({ openQuestions: 1, pendingReviews: 1, pendingAccessRequests: 2 })).toBe(4);
		expect(attentionCount({ openQuestions: 1, pendingReviews: 1, pendingAccessRequests: 2, pendingRoleRequests: 3 })).toBe(7);
	});
});
