import { describe, expect, it } from 'vitest';
import type { OAuthGrant } from '../src/lib/api';
import { auditConfirmedKey, auditKindKey, auditTwinLabel, type BrainAuditItem } from '../src/lib/brainMandate';
import { failureText, outcomeKey } from '../src/lib/forYou';
import { de } from '../src/lib/i18n/de';
import { t } from '../src/lib/i18n/index';
import { duplicateInfo, signInNotice, surplusReasonKey } from '../src/lib/oauth';

// Card 5DE65616, acceptance round 2 (f-97ce0d65): duplicates with a visible reason, the states and texts of chapter 8.4,
// and a protocol that tells same-name connections apart.
const grant = (id: string, extra: Partial<OAuthGrant> = {}): OAuthGrant => ({
	id, client_id: 'c-' + id, scopes: [], project_ids: [], revoked: false, name: 'Wächter (Mac)', ...extra
});
const audit = (over: Partial<BrainAuditItem> = {}): BrainAuditItem => ({
	id: 'A1', kind: 'connection.renewed', projectID: 'P1', subjectID: 'G1', grantID: 'B1', quote: 'q', createdAt: '2026-12-03T18:30:00Z', ...over
});

const surplusConnectionIDs = (grants: OAuthGrant[]) => new Set([...duplicateInfo(grants)].filter(([, d]) => !d.keep).map(([id]) => id));

describe('duplicates (finding 2)', () => {
	it('keeps the newest one when none was ever used, and says so', () => {
		const list = [grant('a', { created_at: '2026-12-03T09:00:00Z' }), grant('b', { created_at: '2026-12-03T18:31:00Z' })];
		expect([...surplusConnectionIDs(list)]).toEqual(['a']);
		const info = duplicateInfo(list);
		expect(info.get('b')).toMatchObject({ keep: true, reason: 'newer', count: 2 });
		expect(info.get('a')).toMatchObject({ keep: false, reason: 'newer', keepID: 'b' });
	});
	it('keeps the last used one before the newest one', () => {
		const list = [grant('a', { created_at: '2026-12-01T09:00:00Z', last_used_at: '2026-12-03T10:00:00Z' }), grant('b', { created_at: '2026-12-03T18:31:00Z' })];
		expect([...surplusConnectionIDs(list)]).toEqual(['b']);
		expect(duplicateInfo(list).get('a')).toMatchObject({ keep: true, reason: 'used' });
	});
	it('gives the kept entry the explanation once and the surplus one its reason', () => {
		expect(t('account.oauth.duplicate.keep.newer', { count: 2, name: 'Wächter (Mac)' })).toBe(
			'Es gibt 2 Verbindungen „Wächter (Mac)“. Keine wurde bisher genutzt: Behalte diese, sie ist die neueste. Die andere kannst du widerrufen oder das Brain aufräumen lassen.'
		);
		expect(t('account.oauth.duplicate.surplus.newer', { when: '03.12.2026, 19:31' })).toBe('Die andere ist neuer (angelegt am 03.12.2026, 19:31).');
		expect(t('account.oauth.createdAt', { when: '03.12.2026, 10:00' })).toBe('Angelegt am 03.12.2026, 10:00');
	});
});

describe('sign-in states of chapter 8.4 (finding 3)', () => {
	it('says when the service signed in', () => {
		const n = signInNotice(grant('a', { sign_in: { state: 'collected', at: '2026-12-03T18:31:00Z', confirmed_at: '2026-12-03T18:30:00Z' } }));
		expect(n?.key).toBe('account.oauth.signIn.collected');
		expect(n?.tone).toBe('success');
		expect(t(n!.key, { at: '19:31' })).toBe('Dienst angemeldet um 19:31.');
	});
	it('names the confirmation time when the service missed its sign-in', () => {
		const n = signInNotice(grant('a', { sign_in: { state: 'missed', until: '2026-12-03T19:30:00Z', confirmed_at: '2026-12-03T18:30:00Z' } }));
		expect(t(n!.key, { until: '20:30', confirmed: '19:30' })).toBe(
			'Der Dienst hat sich nicht angemeldet: Die Neuanmeldung, die du um 19:30 bestätigt hast, lief um 20:30 ab. Die bisherige Anmeldung gilt weiter; das Brain kann es neu beantragen.'
		);
	});
	it('reads "Bestätigt" while waiting', () => {
		expect(t('account.oauth.signIn.waiting', { until: '20:27' })).toBe('Bestätigt. Wartet auf die Anmeldung des Dienstes (bis 20:27). Bis dahin gilt die bisherige Anmeldung weiter.');
	});
	it('names the button the person really sees', () => {
		expect(de['account.oauth.requests.hint']).toContain('„Anmeldung erlauben“');
		expect(de['account.oauth.requests.hint']).not.toContain('„Bestätigen“');
	});
	it('names the connection after a rejection', () => {
		const key = outcomeKey({ tool: 'connect_service', state: 'rejected' });
		expect(t(key as keyof typeof de, { name: 'Wächter (Mac)' })).toBe('Abgelehnt. An „Wächter (Mac)“ hat sich nichts geändert.');
		expect(outcomeKey({ tool: 'delete_task', state: 'rejected' })).toBe('confirm.done.rejected');
	});
	it('names the project the brain lacks a mandate for and says nothing changed', () => {
		const r = { tool: 'connect_service', state: 'failed' as const, result: { ok: false, code: 'outside_brain_mandate', projectNames: ['Newsletter'] } };
		expect(failureText(r, 'Wächter (Mac)')).toBe(
			'Nicht ausgeführt: Das Brain hat für Newsletter keine Vollmacht mehr. Es hat sich nichts geändert. Nimm Newsletter unter „Agenten-Zugriff“ in die Vollmacht auf, dann kann das Brain neu beantragen.'
		);
		const exists = { tool: 'connect_service', state: 'failed' as const, result: { ok: false, code: 'connection_exists' } };
		expect(failureText(exists, 'Wächter (Mac)')).toBe('Nicht ausgeführt: Eine Verbindung „Wächter (Mac)“ gibt es schon. Es hat sich nichts geändert. Das Brain kann stattdessen die bestehende neu anmelden.');
		// Other tools keep their texts.
		expect(failureText({ tool: 'delete_task', result: { ok: false, code: 'forbidden' } }, 'X')).toContain('Rechte');
	});
});

describe('protocol (finding 3)', () => {
	it('lists a rejected request as its own kind', () => {
		expect(de[auditKindKey('connection.request_rejected')]).toBe('Antrag abgelehnt');
	});
	it('says who confirmed a renewal or creation and when', () => {
		expect(auditConfirmedKey(audit())).toBe('brainMandate.audit.confirmedByYou');
		expect(auditConfirmedKey(audit({ kind: 'connection.created' }))).toBe('brainMandate.audit.confirmedByYou');
		expect(auditConfirmedKey(audit({ kind: 'connection.revoked' }))).toBeNull();
		expect(t('brainMandate.audit.confirmedByYou', { when: '19:30' })).toBe('bestätigt von dir um 19:30');
	});
	it('tells two same-name connections apart by their creation date', () => {
		const items = [
			audit({ id: '1', kind: 'connection.revoked', subjectID: 'G1', subjectName: 'Wächter (Mac)', subjectCreatedAt: '2026-12-01T09:00:00Z' }),
			audit({ id: '2', kind: 'connection.revoked', subjectID: 'G2', subjectName: 'Wächter (Mac)', subjectCreatedAt: '2026-12-03T09:00:00Z' }),
			audit({ id: '3', subjectID: 'G3', subjectName: 'Brain', subjectCreatedAt: '2026-12-03T09:00:00Z' })
		];
		expect(auditTwinLabel(items[0], items)).toMatch(/^angelegt am 01\.12\.2026/);
		expect(auditTwinLabel(items[1], items)).toMatch(/^angelegt am 03\.12\.2026/);
		expect(auditTwinLabel(items[2], items)).toBeNull();
	});
	it('still tells them apart when both were created in the same second (setup scripts)', () => {
		const items = [
			audit({ id: '1', kind: 'connection.revoked', subjectID: 'G1', subjectName: 'Wächter (Mac)', subjectCreatedAt: '2026-12-04T02:13:35.100Z' }),
			audit({ id: '2', subjectID: 'G2', subjectName: 'Wächter (Mac)', subjectCreatedAt: '2026-12-04T02:13:35.400Z' }),
			audit({ id: '3', kind: 'connection.project_removed', subjectID: 'G2', subjectName: 'Wächter (Mac)', subjectCreatedAt: '2026-12-04T02:13:35.400Z' })
		];
		expect(auditTwinLabel(items[0], items)).toMatch(/^angelegt am 04\.12\.2026, \d\d:13:35, die ältere$/);
		expect(auditTwinLabel(items[1], items)).toMatch(/, die neuere$/);
		expect(auditTwinLabel(items[2], items)).toBe(auditTwinLabel(items[1], items));
		// Identical timestamps: numbered, never a wrong "older".
		const same = items.map((i) => ({ ...i, subjectCreatedAt: '2026-12-04T02:13:35Z' }));
		expect(auditTwinLabel(same[0], same)).toMatch(/, Nr\. 1 von 2$/);
		expect(auditTwinLabel(same[1], same)).toMatch(/, Nr\. 2 von 2$/);
	});
	it('says plainly which connection acted', () => {
		expect(t('brainMandate.audit.via', { name: 'Brain' })).toBe('ausgeführt von der Verbindung „Brain“');
	});
	it('Abnahme f-dfa0a4ec: the auto-include hint says one thing per state and never contradicts itself', () => {
		const on = t('brainMandate.auto.on'), off = t('brainMandate.auto.off');
		expect(on).toMatch(/^Neue Projekte kommen von selbst dazu/);
		expect(on).not.toContain('nicht von selbst');
		expect(on).toContain('auch wenn die Vollmacht nur gewählte Projekte enthält');
		expect(off).toMatch(/^Neue Projekte kommen nicht von selbst dazu/);
		expect(off).not.toMatch(/kommen von selbst dazu/);
		expect(t('brainMandate.audit.mandateOf', { name: 'Brain' })).toBe('Vollmacht der Verbindung „Brain“');
	});
	it('shows until when a change can be undone', () => {
		expect(t('brainMandate.undo.until', { when: '02.01.2027' })).toBe('möglich bis 02.01.2027');
	});
});

describe('acceptance round 3 nits', () => {
	it('says a never used duplicate was never used instead of "die andere wurde später genutzt"', () => {
		const never = grant('a', { created_at: '2026-12-03T09:00:00Z' });
		const used = grant('b', { created_at: '2026-12-03T08:00:00Z', last_used_at: '2026-12-03T18:00:00Z' });
		const dup = duplicateInfo([never, used]).get('a')!;
		expect(dup.reason).toBe('used');
		expect(surplusReasonKey(dup.reason, never)).toBe('usedNever');
		expect(t(`account.oauth.duplicate.surplus.${surplusReasonKey(dup.reason, never)}`, { when: '3. Dez. 2026, 19:00' })).toBe('Diese wurde noch nie genutzt, die andere zuletzt am 3. Dez. 2026, 19:00.');
		const earlier = grant('c', { last_used_at: '2026-12-03T10:00:00Z' });
		expect(surplusReasonKey('used', earlier)).toBe('used');
		expect(surplusReasonKey('newer', never)).toBe('newer');
		expect(de['account.oauth.duplicate.surplus.usedNever']).toBeDefined();
	});
});
