import { describe, expect, it } from 'vitest';
import { ApiError, createApi, type FetchLike, type OAuthGrant, type Project } from '../src/lib/api';
import {
	auditKindKey,
	auditProjectLabel,
	auditTargetName,
	auditUndoLabelKey,
	undoConfirmKey,
	undoDoneKey,
	undoLabelKey,
	undoErrorKey,
	type BrainAuditItem
} from '../src/lib/brainMandate';
import { failureKey, failureText, outcomeKey, outcomeTone, splitSummary, type ActionRequest } from '../src/lib/forYou';
import { de } from '../src/lib/i18n/de';
import { t } from '../src/lib/i18n/index';
import { brainChangeView, grantProjectEntries, duplicateInfo, requestSection, signInNotice, splitRevoked, untilLabel } from '../src/lib/oauth';

// Card 5DE65616, acceptance round 1: what the brain did to a connection is visible, with its quote and a way back.
const grant = (id: string, extra: Partial<OAuthGrant> = {}): OAuthGrant => ({
	id, client_id: 'c-' + id, scopes: [], project_ids: [], revoked: false, name: 'Wächter (Mac)', ...extra
});
const project = (id: string, name: string): Project => ({ id, name, parentID: null, version: 1 });
const audit = (over: Partial<BrainAuditItem> = {}): BrainAuditItem => ({
	id: 'A1', kind: 'connection.renewed', projectID: 'P1', subjectID: 'G1', grantID: 'B1', quote: 'Lino: melde den Wächter neu an', createdAt: '2026-12-03T20:40:00Z', ...over
});

describe('connections revoked by the brain', () => {
	it('stay in the main list, unlike revocations by the person', () => {
		const { active, revoked } = splitRevoked([
			grant('a'),
			grant('b', { revoked: true, revoked_reason: 'person' }),
			grant('c', { revoked: true, revoked_reason: 'brain', brain_revocation: { audit_id: 'A1', at: '2026-12-03T20:40:00Z', quote: 'q', by_name: 'Brain', undoable: true } })
		]);
		expect(active.map((g) => g.id)).toEqual(['a', 'c']);
		expect(revoked.map((g) => g.id)).toEqual(['b']);
	});
});

const surplusConnectionIDs = (grants: OAuthGrant[]) => new Set([...duplicateInfo(grants)].filter(([, d]) => !d.keep).map(([id]) => id));

describe('duplicates', () => {
	it('marks every duplicate except the most recently used one as probably surplus', () => {
		const ids = surplusConnectionIDs([
			grant('a', { last_used_at: '2026-12-01T10:00:00Z' }),
			grant('b', { last_used_at: '2026-12-03T10:00:00Z' }),
			grant('c', { last_used_at: null }),
			grant('d', { name: 'Brain' })
		]);
		expect([...ids].sort()).toEqual(['a', 'c']);
	});
	it('breaks a tie by id, so the same entry is marked on every load', () => {
		const list = [grant('b'), grant('a')];
		expect([...surplusConnectionIDs(list)]).toEqual(['a']);
		expect([...surplusConnectionIDs([...list].reverse())]).toEqual(['a']);
	});
	it('ignores revoked connections and names without a twin', () => {
		expect(surplusConnectionIDs([grant('a'), grant('b', { revoked: true })]).size).toBe(0);
	});
	it('explains a duplicate in visible words, not only in a tooltip', () => {
		expect(de['account.oauth.duplicate.keep.used']).toContain('Behalte diese');
		expect(de['account.oauth.duplicate.surplus']).toBe('Vermutlich überzählig');
	});
});

describe('sign-in of the service after the tap', () => {
	it('says when the service has not collected its new sign-in yet and that the old one still works', () => {
		const n = signInNotice(grant('a', { sign_in: { state: 'waiting', until: '2026-12-03T21:40:00Z' } }));
		expect(n?.key).toBe('account.oauth.signIn.waiting');
		expect(n?.tone).toBe('info');
		expect(t(n!.key, { until: '22:40' })).toBe('Bestätigt. Wartet auf die Anmeldung des Dienstes (bis 22:40). Bis dahin gilt die bisherige Anmeldung weiter.');
	});
	it('warns when the service missed its sign-in', () => {
		const n = signInNotice(grant('a', { sign_in: { state: 'missed', until: '2026-12-03T21:40:00Z' } }));
		expect(n?.key).toBe('account.oauth.signIn.missed');
		expect(n?.tone).toBe('warning');
		expect(de['account.oauth.signIn.missed']).toContain('bisherige Anmeldung gilt weiter');
	});
	it('says nothing without an open sign-in or on a revoked connection', () => {
		expect(signInNotice(grant('a'))).toBeNull();
		expect(signInNotice(grant('a', { sign_in: null }))).toBeNull();
		expect(signInNotice(grant('a', { revoked: true, sign_in: { state: 'waiting', until: '2026-12-03T21:40:00Z' } }))).toBeNull();
	});
	it('shows only the time on the same day, else date and time', () => {
		const now = new Date(2026, 11, 3, 21, 0);
		expect(untilLabel(new Date(2026, 11, 3, 22, 40).toISOString(), now)).toBe('22:40');
		expect(untilLabel(new Date(2026, 11, 4, 9, 5).toISOString(), now)).toBe('04.12.2026, 09:05');
		expect(untilLabel('kaputt', now)).toBe('');
	});
});

describe('change of a connection by the brain', () => {
	const projects = [project('P1', 'Heizung'), project('P2', 'Newsletter')];
	const change = { audit_id: 'A1', kind: 'connection.renewed' as const, at: '2026-12-03T20:40:00Z', quote: 'q', added_project_ids: ['p2', 'P9'], removed_project_ids: ['P1'], added_scopes: ['comments:write', 'projects:read'], undoable: true };
	it('names added and removed projects and the new rights in German', () => {
		expect(brainChangeView(change, projects)).toEqual({ added: ['Newsletter'], removed: ['Heizung'], subtrees: [], scopes: ['Deine Projekte lesen', 'Kommentare und Rückfragen schreiben'], hidden: 1 });
	});
	it('names the projects whose sub-projects came along (card BBD9F607)', () => {
		expect(brainChangeView({ ...change, subtree_project_ids: ['P1'] }, projects).subtrees).toEqual(['Heizung']);
	});
	it('marks projects that came with the change as new in the project line', () => {
		const g = grant('a', { project_ids: ['P1', 'P2', 'P8'], brain_change: change });
		expect(grantProjectEntries(g, projects)).toEqual({ entries: [{ id: 'P1', name: 'Heizung', isNew: false }, { id: 'P2', name: 'Newsletter', isNew: true }], unknown: 1 });
		expect(grantProjectEntries(grant('a', { project_ids: ['P2'] }), projects).entries[0].isNew).toBe(false);
	});
});

describe('request section', () => {
	const req = (id: string, state: ActionRequest['state']): ActionRequest => ({
		id, tool: 'connect_service', state, summary: 's', expiresAt: '2026-12-10T00:00:00Z',
		impact: { targetType: 'connection', targetID: 't', targetName: 'Wächter (Mac)', subprojects: 0, tasks: 0, destructive: false }
	});
	it('reads "decided" once nothing waits any more', () => {
		expect(requestSection([req('1', 'pending')], {})).toBe('waiting');
		expect(requestSection([req('1', 'pending')], { '1': req('1', 'executed') })).toBe('decided');
		expect(requestSection([req('1', 'pending'), req('2', 'pending')], { '1': req('1', 'executed') })).toBe('waiting');
		expect(de['account.oauth.requests.decided']).toBe('Entschieden');
	});
});

describe('confirmation outcome', () => {
	it('separates the consequence from the quoted reason', () => {
		expect(splitSummary('Verbindung „Wächter (Mac)“ neu anmelden, Projekte hinzufügen: Newsletter. Begründung (Zitat): „Newsletter fehlt“')).toEqual({
			consequence: 'Verbindung „Wächter (Mac)“ neu anmelden, Projekte hinzufügen: Newsletter.',
			quote: 'Newsletter fehlt'
		});
		expect(splitSummary('Projekt „X“ löschen')).toEqual({ consequence: 'Projekt „X“ löschen', quote: null });
		expect(splitSummary('A. Begründung (Zitat): ohne Anführungszeichen')).toEqual({ consequence: 'A.', quote: 'ohne Anführungszeichen' });
	});
	it('reads as success after a confirmed sign-in and names the connection', () => {
		const r = { tool: 'connect_service', state: 'executed' as const, result: { ok: true, code: 'connection_renewed' } };
		expect(outcomeTone(r)).toBe('success');
		expect(t(outcomeKey(r) as keyof typeof de, { name: 'Wächter (Mac)' })).toBe('Bestätigt. Die Verbindung „Wächter (Mac)“ wird erneuert, sobald sich der Dienst anmeldet; bis dahin gilt die bisherige Anmeldung.');
		expect(de['confirm.done.connectionCreated']).toContain('„{name}“');
	});
	it('reads as neutral after a rejection and as an error after a failure', () => {
		expect(outcomeTone({ state: 'rejected' })).toBe('neutral');
		expect(outcomeTone({ state: 'expired' })).toBe('neutral');
		expect(outcomeTone({ state: 'failed' })).toBe('error');
		expect(de['confirm.done.rejected']).toBe('Abgelehnt. Es hat sich nichts geändert.');
	});
	it('tells the person what to do when a connection of that name exists', () => {
		expect(de[failureKey('connection_exists') as keyof typeof de]).toBe('Eine Verbindung mit diesem Namen gibt es schon. Lehne den Antrag ab; das Brain kann die bestehende neu anmelden.');
		expect(de['confirm.fail.other']).not.toBe('Unbekannter Fehler.');
	});
});

describe('protocol of connection changes', () => {
	it('gives renewal, creation and revocation their own kind', () => {
		expect(de[auditKindKey('connection.renewed')]).toBe('Verbindung neu angemeldet');
		expect(de[auditKindKey('connection.created')]).toBe('Verbindung angelegt');
		expect(de[auditKindKey('connection.revoked')]).toBe('Verbindung widerrufen');
	});
	it('shows no project when the server says none was affected', () => {
		const label = (id: string) => (id === 'P1' ? 'Heizung' : undefined);
		expect(auditProjectLabel(audit({ kind: 'connection.revoked', projectID: 'G1', projectName: null }), label)).toBeNull();
		expect(auditProjectLabel(audit({ projectName: 'Heizung' }), label)).toBe('Heizung');
		// A project the person cannot read any more: the server's name beats a short id.
		expect(auditProjectLabel(audit({ projectID: 'P7', projectName: 'Kubus-Org' }), label)).toBe('Kubus-Org');
		// Older servers send no projectName: the local label or null (the page then shows its own fallback).
		expect(auditProjectLabel(audit({ kind: 'review.accepted', projectID: 'P7' }), label)).toBeUndefined();
	});
	it('names the connection by the server name first', () => {
		expect(auditTargetName(audit({ subjectName: 'Wächter (Mac)' }), () => 'Fallback')).toBe('Wächter (Mac)');
		expect(auditTargetName(audit({ subjectName: null }), () => 'Fallback')).toBe('Fallback');
	});
	it('offers undo only while it is possible, as "Wiederherstellen" for a revocation', () => {
		expect(auditUndoLabelKey(audit({ undoable: true }))).toBe('brainMandate.undo');
		expect(de[auditUndoLabelKey(audit({ kind: 'connection.revoked', undoable: true }))!]).toBe('Wiederherstellen');
		expect(auditUndoLabelKey(audit({ undoable: false }))).toBeNull();
		expect(auditUndoLabelKey(audit({ undoable: true, undoneAt: '2026-12-03T21:00:00Z' }))).toBeNull();
		expect(auditUndoLabelKey(audit())).toBeNull();
	});
	// R5 finding 2: undoing a new connection revokes it for good; the button says so and asks first, like „Zugriff widerrufen“.
	it('names the consequence of undoing a new connection and asks first', () => {
		expect(de[undoLabelKey('connection.created')]).toBe('Rückgängig: Verbindung widerrufen');
		expect(de[auditUndoLabelKey(audit({ kind: 'connection.created', undoable: true }))!]).toBe('Rückgängig: Verbindung widerrufen');
		expect(undoLabelKey('connection.renewed')).toBe('brainMandate.undo');
		expect(undoLabelKey('connection.revoked')).toBe('brainMandate.undo.restore');
		expect(t(undoConfirmKey('connection.created')!, { name: 'Chat-Wächter (Mac)' })).toBe(
			'Neue Verbindung „Chat-Wächter (Mac)“ widerrufen? Der Dienst verliert sofort den Zugriff. Wiederherstellen lässt sie sich danach nicht; das Brain müsste neu anfragen.'
		);
		for (const kind of ['connection.renewed', 'connection.revoked', 'connection.project_added', 'connection.project_removed']) expect(undoConfirmKey(kind)).toBeNull();
	});
	it('says what an undo did', () => {
		expect(de[undoDoneKey('connection.revoked')]).toBe('Verbindung wiederhergestellt. Der Dienst kann sich wieder wie bisher anmelden.');
		for (const k of ['connection.renewed', 'connection.created', 'connection.project_added', 'connection.project_removed', 'x']) expect(de[undoDoneKey(k)]).toMatch(/\S/);
	});
	it('maps undo errors to everyday words and offers a retry only where it can help', () => {
		expect(undoErrorKey(new ApiError(409, 'already_undone'))).toEqual({ key: 'brainMandate.undo.error.alreadyUndone', retry: false });
		expect(undoErrorKey(new ApiError(409, 'grant_revoked'))).toEqual({ key: 'brainMandate.undo.error.grantRevoked', retry: false });
		expect(undoErrorKey(new ApiError(403, 'forbidden'))).toEqual({ key: 'brainMandate.undo.error.forbidden', retry: false });
		expect(undoErrorKey(new ApiError(404))).toEqual({ key: 'brainMandate.undo.error.notFound', retry: false });
		expect(undoErrorKey(new ApiError(500))).toEqual({ key: 'brainMandate.undo.error.other', retry: true });
		expect(undoErrorKey(new TypeError('Failed to fetch'))).toEqual({ key: 'brainMandate.undo.error.other', retry: true });
	});
	it('posts the undo to the audit entry', async () => {
		const calls: { url: string; init?: RequestInit }[] = [];
		const fetchFn: FetchLike = async (url, init) => {
			calls.push({ url, init });
			return new Response(JSON.stringify({ undone: 1 }), { status: 200 });
		};
		expect(await createApi(fetchFn).undoBrainAudit('A1')).toEqual({ undone: 1 });
		expect(calls[0].url).toBe('/v1/settings/brain-mandate/audit/A1/undo');
		expect(calls[0].init?.method).toBe('POST');
	});
});

// Card DD631E39: a request that reaches further than the brain carries a warning of its own.
describe('confirmation warning', () => {
	it('keeps the warning line out of the sentence, the card lists it separately', () => {
		const summary = 'Achtung, mehr Zugriff als das Brain selbst: Projekte: Kubus\nDas Brain möchte „W“ neu anmelden. Begründung (Zitat): „x“';
		expect(splitSummary(summary, ['Projekte: Kubus'])).toEqual({ consequence: 'Das Brain möchte „W“ neu anmelden.', quote: 'x' });
	});
	it('says why a request that grew after it was asked did not run', () => {
		expect(failureText({ tool: 'connect_service', result: { ok: false, code: 'access_changed' } }, 'W')).toContain('seit der Anfrage geändert');
	});
});
