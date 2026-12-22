import { describe, expect, it } from 'vitest';
import { ApiError, createApi, type FetchLike, type OAuthGrant, type Project } from '../src/lib/api';
import { de } from '../src/lib/i18n/de';
import {
	auditCardParam,
	auditKindKey,
	diffMandate,
	eligibleGrants,
	mandateErrorKey,
	mandateFor,
	mandateStatus,
	prefillProjects,
	projectLabels,
	resolveScope,
	type BrainMandate
} from '../src/lib/brainMandate';
import { findEntry, normalizeArea, settingsPath, SETTINGS_GROUPS } from '../src/lib/settingsNav';
const findSection = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.entries).flatMap((p) => p.sections).find((s) => s.id === id);


const project = (id: string, name: string, parentID: string | null = null): Project => ({ id, name, parentID, version: 1 });
const grant = (id: string, over: Partial<OAuthGrant> = {}): OAuthGrant => ({ id, client_id: `${id}-client-xyz`, scopes: [], project_ids: [], revoked: false, ...over });
const mandate = (over: Partial<BrainMandate> = {}): BrainMandate => ({
	grantID: 'G1', grantName: 'Brain', projectIDs: ['P1'], active: true,
	createdAt: '2026-11-19T08:00:00Z', updatedAt: '2026-11-19T08:00:00Z', revokedAt: null, lastUsedAt: null, ...over
});
const projects = [project('P1', 'Alpha'), project('P2', 'Beta'), project('P3', 'Gamma'), project('P4', 'Beta', 'P1')];

describe('mandate status', () => {
	it('is active, revoked by the person, or void because the connection itself was revoked', () => {
		expect(mandateStatus(mandate())).toBe('active');
		expect(mandateStatus(mandate({ active: false, revokedAt: '2026-11-19T09:00:00Z' }))).toBe('revoked');
		// Backend: active=false without revokedAt means the grant was revoked (the mandate has no effect).
		expect(mandateStatus(mandate({ active: false, revokedAt: null }))).toBe('grant_revoked');
	});
});

describe('project labels and scope', () => {
	it('names nested projects with their parent path so equal names stay distinguishable', () => {
		const labels = projectLabels(projects);
		expect(labels.get('p1')).toBe('Alpha');
		expect(labels.get('p4')).toBe('Alpha › Beta');
	});
	it('is safe against parent cycles and missing parents', () => {
		const labels = projectLabels([project('A', 'A', 'B'), project('B', 'B', 'A'), project('C', 'Waise', 'GONE')]);
		expect(labels.get('c')).toBe('Waise');
		expect(labels.get('a')).toBeTruthy();
	});
	it('resolves names case-insensitively and marks unreadable projects, which come last', () => {
		const scope = resolveScope(['p2', 'GONE-0001', 'P1'], projects);
		expect(scope.map((s) => [s.label, s.accessible])).toEqual([['Alpha', true], ['Beta', true], ['GONE-0001'.slice(0, 8).toLowerCase(), false]]);
		expect(scope[2].id).toBe('GONE-0001');
	});
});

describe('eligible connections', () => {
	it('lists only the not revoked ones, sorted by name', () => {
		const list = eligibleGrants([
			grant('b', { name: 'Zeta' }), grant('r', { name: 'Alt', revoked: true }), grant('a', { client_name: 'Codex' })
		]);
		expect(list.map((g) => g.id)).toEqual(['a', 'b']);
	});
});

describe('diff before replacing a mandate', () => {
	const before = { grantID: 'G1', projectIDs: ['P1', 'P2', 'GONE-0001'] };
	it('lists added, removed and kept projects by name', () => {
		const d = diffMandate(before, { grantID: 'G1', projectIDs: ['P2', 'P3'] }, projects);
		expect(d.grantChanged).toBe(false);
		expect(d.added.map((p) => p.label)).toEqual(['Gamma']);
		expect(d.removed.map((p) => [p.label, p.accessible])).toEqual([['Alpha', true], ['gone-000', false]]);
		expect(d.kept.map((p) => p.label)).toEqual(['Beta']);
		expect(d.changed).toBe(true);
	});
	it('detects a connection change even with the same projects, compared case-insensitively', () => {
		const d = diffMandate({ grantID: 'G1', projectIDs: ['P1'] }, { grantID: 'g2', projectIDs: ['p1'] }, projects);
		expect(d.grantChanged).toBe(true);
		expect(d.added).toEqual([]);
		expect(d.removed).toEqual([]);
		expect(d.changed).toBe(true);
	});
	it('reports no change for identical scope and connection (any case or order)', () => {
		const d = diffMandate({ grantID: 'G1', projectIDs: ['P1', 'P2'] }, { grantID: 'g1', projectIDs: ['p2', 'p1'] }, projects);
		expect(d.changed).toBe(false);
	});
});

describe('finding the mandate of one connection', () => {
	const list = [mandate({ grantID: 'G1' }), mandate({ grantID: 'G2', projectIDs: ['P2'] })];
	it('matches the connection case-insensitively and knows nothing about the others', () => {
		expect(mandateFor(list, 'g2')?.projectIDs).toEqual(['P2']);
		expect(mandateFor(list, 'G3')).toBeUndefined();
		expect(mandateFor([], 'G1')).toBeUndefined();
	});
});

describe('form prefill', () => {
	it('starts empty (nothing preselected) for a connection without an active mandate', () => {
		expect(prefillProjects(undefined, projects)).toEqual([]);
		expect(prefillProjects(mandate({ active: false, revokedAt: '2026-11-19T09:00:00Z' }), projects)).toEqual([]);
		expect(prefillProjects(mandate({ active: false }), projects)).toEqual([]);
	});
	it('takes over the active mandate of that connection with the real ids of the lists, and drops unreadable projects', () => {
		const m = mandate({ grantID: 'g1', projectIDs: ['p1', 'p3', 'GONE-0001'] });
		expect(prefillProjects(m, projects)).toEqual(['P1', 'P3']);
	});
});

describe('error messages', () => {
	it('maps the documented answers to German texts that exist', () => {
		const key = (status: number, reason?: string) => mandateErrorKey(new ApiError(status, reason));
		expect(key(400, 'invalid_projects')).toBe('brainMandate.error.invalidProjects');
		expect(key(404)).toBe('brainMandate.error.notFound');
		expect(key(409, 'grant_revoked')).toBe('brainMandate.error.grantRevoked');
		expect(key(401)).toBe('brainMandate.error.session');
		expect(key(500)).toBeNull();
		expect(key(409, 'version_conflict')).toBeNull();
		for (const k of ['invalidProjects', 'notFound', 'grantRevoked', 'session']) expect(de[`brainMandate.error.${k}` as keyof typeof de]).toMatch(/\S/);
	});
	it('ignores foreign errors', () => {
		expect(mandateErrorKey(new Error('x'))).toBeNull();
	});
});

describe('mandate page texts', () => {
	it('say that the mandate also covers plans, with a mandatory quote and never for an own plan', () => {
		expect(de['brainMandate.intro.allows']).toContain('Pläne freigeben oder Änderungen daran verlangen');
		expect(de['brainMandate.intro.allows']).toContain('Pflichtzitat');
		expect(de['brainMandate.intro.limits']).toContain('nie für Reviews oder Fragen, die die Verbindung selbst gestellt hat, und nie für Pläne, die sie selbst geschrieben hat');
		expect(de['brainMandate.intro.limits']).toContain('keine fremden Reviews, Fragen oder Pläne entscheiden');
		expect(findSection('verbindungen')?.keywords).toContain('plan');
	});
});

describe('audit helpers', () => {
	it('names the decision kinds and builds the card link', () => {
		expect(auditKindKey('review.accepted')).toBe('brainMandate.audit.kind.accepted');
		expect(auditKindKey('review.changes_requested')).toBe('brainMandate.audit.kind.changes');
		expect(auditKindKey('question.answered')).toBe('brainMandate.audit.kind.answered');
		expect(auditKindKey('connection.project_added')).toBe('brainMandate.audit.kind.projectAdded');
		expect(auditKindKey('connection.project_removed')).toBe('brainMandate.audit.kind.projectRemoved');
		expect(auditKindKey('plan.approved')).toBe('brainMandate.audit.kind.planApproved');
		expect(auditKindKey('plan.changes_requested')).toBe('brainMandate.audit.kind.planChanges');
		expect(auditKindKey('deletion.confirmed')).toBe('brainMandate.audit.kind.deletionConfirmed');
		expect(auditKindKey('deletion.rejected')).toBe('brainMandate.audit.kind.deletionRejected');
		expect(de[auditKindKey('plan.approved')]).toBe('Plan freigegeben');
		expect(de[auditKindKey('plan.changes_requested')]).toBe('Änderungen am Plan verlangt');
		expect(auditKindKey('unbekannt')).toBe('brainMandate.audit.kind.other');
		expect(auditCardParam('ABCD1234-0000-0000-0000-000000000000')).toBe('task:ABCD1234-0000-0000-0000-000000000000');
		for (const k of ['accepted', 'changes', 'answered', 'projectAdded', 'projectRemoved', 'other']) expect(de[`brainMandate.audit.kind.${k}` as keyof typeof de]).toMatch(/\S/);
	});
});

describe('settings entry', () => {
	it('is part of the connections: the old address leads there, found under "Vollmacht"', () => {
		const e = findSection('verbindungen');
		expect(de[e!.label]).toBe('Verbindungen & Vollmacht');
		expect(normalizeArea('brain-mandate')).toBe('verbindungen');
		expect(normalizeArea('brain-vollmacht')).toBe('verbindungen');
		expect(settingsPath('verbindungen')).toBe('/settings/agent-access#connections');
	});
});

describe('api', () => {
	function recorder(body: unknown, status = 200) {
		const calls: { url: string; init?: RequestInit }[] = [];
		const fetchFn: FetchLike = async (url, init) => {
			calls.push({ url, init });
			return new Response(status === 204 ? null : JSON.stringify(body), { status });
		};
		return { calls, api: createApi(fetchFn) };
	}
	it('reads the list of mandates (one per connection, empty without any)', async () => {
		const none = recorder({ mandates: [] });
		expect(await none.api.listBrainMandates()).toEqual([]);
		expect(none.calls[0].url).toBe('/v1/settings/brain-mandate');
		const some = recorder({ mandates: [mandate(), mandate({ grantID: 'G2' })] });
		expect((await some.api.listBrainMandates()).map((m) => m.grantID)).toEqual(['G1', 'G2']);
	});
	it('revokes exactly one connection with DELETE and reads the audit items', async () => {
		const del = recorder(null, 204);
		await del.api.revokeBrainMandate('G 1/x');
		expect(del.calls[0]).toMatchObject({ url: '/v1/settings/brain-mandate/G%201%2Fx', init: { method: 'DELETE' } });
		const audit = recorder({ items: [{ id: 'a', kind: 'review.accepted' }] });
		expect(await audit.api.listBrainAudit()).toHaveLength(1);
		expect(audit.calls[0].url).toBe('/v1/settings/brain-mandate/audit');
	});
});

describe('card 23CF1A21: new projects join the mandate', () => {
	it('names the protocol entries of the intake and recognises them', async () => {
		const { auditKindKey, isAutoInclude } = await import('../src/lib/brainMandate.js');
		expect(isAutoInclude('mandate.project_auto_added')).toBe(true);
		expect(isAutoInclude('mandate.project_auto_skipped')).toBe(true);
		expect(isAutoInclude('mandate.group_added')).toBe(false);
		expect(auditKindKey('mandate.project_auto_added')).toBe('brainMandate.audit.kind.autoAdded');
		expect(auditKindKey('mandate.project_auto_skipped')).toBe('brainMandate.audit.kind.autoSkipped');
	});
});

describe('card 0843D13A: switch "Löschanträge"', () => {
	function recorder(body: unknown) {
		const calls: { url: string; init?: RequestInit }[] = [];
		const fetchFn: FetchLike = async (url, init) => {
			calls.push({ url, init });
			return new Response(JSON.stringify(body), { status: 200 });
		};
		return { calls, api: createApi(fetchFn) };
	}
	const sent = (r: { calls: { init?: RequestInit }[] }) => JSON.parse(String(r.calls[0].init?.body)) as Record<string, unknown>;
	const sel = { mode: 'explicit', projectIDs: ['P1'], groupIDs: [], excludedProjectIDs: [], excludedGroupIDs: [] } as unknown as Parameters<ReturnType<typeof createApi>['putBrainMandateSelection']>[1];

	it('sends the switch only when it is given, next to the other switch', async () => {
		const plain = recorder(mandate());
		await plain.api.putBrainMandateSelection('G1', sel);
		expect(sent(plain)).not.toHaveProperty('allowDeletionRequests');
		const on = recorder(mandate());
		await on.api.putBrainMandateSelection('G1', sel, { allowDeletionRequests: true });
		expect(sent(on)).toMatchObject({ grantID: 'G1', allowDeletionRequests: true });
		expect(sent(on)).not.toHaveProperty('autoIncludeNewProjects');
		const both = recorder(mandate());
		await both.api.putBrainMandateSelection('G1', sel, { autoIncludeNewProjects: false, allowDeletionRequests: false });
		expect(sent(both)).toMatchObject({ autoIncludeNewProjects: false, allowDeletionRequests: false });
	});
	it('names the protocol entries of the switch and keeps them out of the "who decided" lines', async () => {
		const { auditKindKey, isDeletionSwitch } = await import('../src/lib/brainMandate.js');
		expect(isDeletionSwitch('mandate.deletions_allowed')).toBe(true);
		expect(isDeletionSwitch('mandate.deletions_blocked')).toBe(true);
		expect(isDeletionSwitch('deletion.confirmed')).toBe(false);
		expect(auditKindKey('mandate.deletions_allowed')).toBe('brainMandate.audit.kind.deletionsAllowed');
		expect(auditKindKey('mandate.deletions_blocked')).toBe('brainMandate.audit.kind.deletionsBlocked');
		for (const k of ['deletionsAllowed', 'deletionsBlocked'] as const) expect(de[`brainMandate.audit.kind.${k}` as keyof typeof de]).toBeTruthy();
	});
	it('explains in plain German what the mandate may and may not do, per state', () => {
		const text = (k: string) => String(de[k as keyof typeof de] ?? '');
		expect(text('brainMandate.deletions.label')).toBe('Löschanträge');
		expect(text('brainMandate.deletions.off')).toMatch(/nicht/);
		expect(text('brainMandate.deletions.off')).toMatch(/Anhänge, Kommentare und Kriterien/);
		expect(text('brainMandate.deletions.on')).toMatch(/bestätigen oder ablehnen/);
		expect(text('brainMandate.deletions.on')).toMatch(/keine eigenen Anträge/);
		expect(text('brainMandate.deletions.saved')).toContain('{name}');
		expect(text('brainMandate.deletions.savedOff')).toContain('{name}');
	});
});
