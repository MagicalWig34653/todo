import { describe, expect, it } from 'vitest';
import { createApi, type FetchLike, type OAuthGrant } from '../src/lib/api';
import { failureKey, outcomeKey, type ActionRequest } from '../src/lib/forYou';
import { de } from '../src/lib/i18n/de';
import { asConfirmation, duplicateConnectionIDs, pendingConnectionRequests, scopeLabels, splitRevoked } from '../src/lib/oauth';

// Card 5DE65616: connection requests of the brain wait in "Verbundene Apps" for one tap; duplicates by name are marked.
const grant = (id: string, name: string, extra: Partial<OAuthGrant> = {}): OAuthGrant => ({
	id, client_id: 'c-' + id, scopes: [], project_ids: [], revoked: false, name, ...extra
});
const req = (id: string, tool: string, state: ActionRequest['state'] = 'pending'): ActionRequest => ({
	id, tool, state, summary: 's ' + id, expiresAt: '2026-12-10T00:00:00Z',
	impact: { targetType: 'connection', targetID: 't', targetName: 'Wächter (Mac)', subprojects: 0, tasks: 0, destructive: false }
});

describe('connection requests', () => {
	it('marks live connections that share a name, ignoring case and revoked ones', () => {
		const ids = duplicateConnectionIDs([
			grant('a', 'Wächter (Mac)'), grant('b', 'wächter (mac) '), grant('c', 'Brain'),
			grant('d', 'Wächter (Mac)', { revoked: true }), grant('e', 'Codex'), grant('f', 'codex')
		]);
		expect([...ids].sort()).toEqual(['a', 'b', 'e', 'f']);
	});

	it('keeps only pending connection requests, oldest last', () => {
		const list = pendingConnectionRequests([req('1', 'connect_service'), req('2', 'delete_project'), req('3', 'connect_service', 'rejected'), req('4', 'connect_service')]);
		expect(list.map((r) => r.id)).toEqual(['1', '4']);
	});

	it('turns a request into the card item with its decision paths', () => {
		const item = asConfirmation(req('9', 'connect_service'));
		expect(item.confirmPath).toBe('/v1/action-requests/9/confirm');
		expect(item.rejectPath).toBe('/v1/action-requests/9/reject');
		expect(item.impact.targetName).toBe('Wächter (Mac)');
	});

	it('names the outcome of a renewed or created connection and why it failed', () => {
		expect(de[outcomeKey({ tool: 'connect_service', state: 'executed', result: { ok: true, code: 'connection_renewed' } }) as keyof typeof de]).toContain('erneuert');
		expect(de[outcomeKey({ tool: 'connect_service', state: 'executed', result: { ok: true, code: 'connection_created' } }) as keyof typeof de]).toContain('angelegt');
		expect(de[failureKey('brain_mandate_required') as keyof typeof de]).toContain('Vollmacht');
		expect(de[failureKey('connection_exists') as keyof typeof de]).toContain('gibt es schon');
		expect(de['confirm.kind.connect_service' as keyof typeof de]).toBe('Verbindung anmelden');
	});

	it('names rights in one fixed order, whatever order the server stored', () => {
		expect(scopeLabels(['comments:write', 'tasks:read', 'projects:read', 'x:y'])).toEqual(['Deine Projekte lesen', 'Aufgaben, Spalten und Planung lesen', 'Kommentare und Rückfragen schreiben', 'x:y']);
	});

	it('keeps revoked connections out of the main list, except a replay one that still asks for a step', () => {
		const { active, revoked } = splitRevoked([grant('a', 'A'), grant('b', 'B', { revoked: true }), grant('c', 'C', { revoked: true, revoked_reason: 'replay' })]);
		expect(active.map((g) => g.id)).toEqual(['a', 'c']);
		expect(revoked.map((g) => g.id)).toEqual(['b']);
	});

	it('lists pending requests through the REST contract', async () => {
		const calls: string[] = [];
		const fetchFn: FetchLike = async (url) => {
			calls.push(url);
			return new Response('[]', { status: 200 });
		};
		await createApi(fetchFn).listActionRequests('pending');
		expect(calls[0]).toContain('/v1/action-requests?state=pending');
	});
});
