import { describe, expect, it } from 'vitest';
import { createApi, type Seat, type SeatsSnapshot, type SeatsTeamVisibility, type SharedSeat, type SharedSeats } from '../src/lib/api';
import {
	STALE_AFTER_MS, ampelInfo, blockCategoryText, codexLines, deadlineInfo, freeForBrainText, groupSeats, groupTitle, isStale, lastReportText, lastSignText,
	nextResetText, otherProjectHint, ownerOnlyText, seatBlockedText, seatCardRef, seatCounts, sharedSeatCounts, seatShowsOtherProject, seatStateInfo, seatsLayout, seatsView,
	sharedIntroText, sharedNoSeatsText, sharedStaleText, sharedTitle, sinceText, summaryText, teamLabel, visibleToText, withInstant, pickableHits, instantErrorText, seatName } from '../src/lib/seats';
import { instantSlot } from '../src/lib/seatsQueue';
import { deSeats as deSeats } from '../src/lib/i18n/de-seats';
import { situationCounts } from '../src/lib/seatsSituation';
import { t } from '../src/lib/i18n/index';
import { de } from '../src/lib/i18n/de';

const NOW = new Date('2026-12-02T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const seat = (id: string, over: Partial<Seat> = {}): Seat => ({ id, kind: 'claude', state: 'free', ...over });
const snap = (over: Partial<SeatsSnapshot> = {}): SeatsSnapshot => ({ updatedAt: ago(60_000), stale: false, header: {}, seats: [], ...over });

describe('groupSeats', () => {
	it('separates Claude, Codex and instant seats in a fixed order and keeps the reported order inside a group', () => {
		const groups = groupSeats([seat('sofort', { kind: 'instant' }), seat('claude-2'), seat('codex-1', { kind: 'codex' }), seat('claude-1')]);
		expect(groups.map((g) => g.kind)).toEqual(['claude', 'codex', 'instant']);
		expect(groups[0]!.seats.map((s) => s.id)).toEqual(['claude-2', 'claude-1']);
	});
	it('leaves out groups without seats', () => {
		expect(groupSeats([seat('codex-1', { kind: 'codex' })]).map((g) => g.kind)).toEqual(['codex']);
		expect(groupSeats([])).toEqual([]);
	});
	it('names a group in singular or plural', () => {
		expect(groupTitle('claude', 2)).toBe('Claude-Plätze');
		expect(groupTitle('claude', 1)).toBe('Claude-Platz');
		expect(groupTitle('codex', 1)).toBe('Codex-Platz');
		expect(groupTitle('instant', 1)).toBe('Sofort-Platz');
	});
});

describe('counts and summary', () => {
	const seats = [seat('a', { state: 'running' }), seat('b', { state: 'running' }), seat('c'), seat('d', { state: 'blocked' })];
	it('counts seats by state', () => expect(seatCounts(seats)).toEqual({ running: 2, free: 1, blocked: 1 }));
	it('writes the summary line with the total of the shown seats', () => {
		expect(summaryText(seatCounts(seats))).toBe('1 von 4 Plätzen frei · 2 belegt · 1 gesperrt');
		expect(summaryText({ running: 2, free: 2, blocked: 1 })).toBe('2 von 5 Plätzen frei · 2 belegt · 1 gesperrt');
	});
	it('says "Platz" for a single seat', () => expect(summaryText({ running: 0, free: 1, blocked: 0 })).toBe('1 von 1 Platz frei · 0 belegt'));
	it('counts nothing for no seats', () => expect(seatCounts([])).toEqual({ running: 0, free: 0, blocked: 0 }));
	// Card 15E7AF83, acceptance R4: the Brain reports at most 24 tiles; seats it had to leave out still count in the summary.
	it('adds the seats the Brain left out', () =>
		expect(seatCounts(seats, { hiddenRunning: 8, hiddenFree: 2, hiddenBlocked: 1 })).toEqual({ running: 10, free: 3, blocked: 2 }));
	it('ignores broken hidden counts', () => expect(seatCounts(seats, { hiddenRunning: -3, hiddenFree: Number.NaN })).toEqual({ running: 2, free: 1, blocked: 1 }));
});

describe('state and ampel are told in words, not by colour alone', () => {
	it('names the seat states', () => {
		expect(seatStateInfo('running').text).toBe('Belegt');
		expect(seatStateInfo('free').text).toBe('Frei');
		expect(seatStateInfo('blocked').text).toBe('Gesperrt');
	});
	it('names the ampel, unknown stays visible', () => {
		expect(ampelInfo('gruen')).toMatchObject({ text: 'Grün', tone: 'ok' });
		expect(ampelInfo('gelb')).toMatchObject({ text: 'Gelb', tone: 'warn' });
		expect(ampelInfo('rot')).toMatchObject({ text: 'Rot', tone: 'bad' });
		expect(ampelInfo(null)).toMatchObject({ text: 'Unbekannt', tone: 'none' });
		expect(ampelInfo(undefined).tone).toBe('none');
	});
});

describe('header texts', () => {
	it('formats the free accounts the German way', () => {
		expect(freeForBrainText(1.52)).toBe('1,52 Konten');
		expect(freeForBrainText(1)).toBe('1 Konto');
		expect(freeForBrainText(0)).toBe('0 Konten');
		expect(freeForBrainText(2.5)).toBe('2,5 Konten');
		expect(freeForBrainText(null)).toBeNull();
		expect(freeForBrainText(undefined)).toBeNull();
	});
	it('puts used and allowed Codex share on two short lines', () => {
		// Two short lines instead of one that wraps at random in the 4-column header (acceptance R4, 1280 px).
		expect(codexLines({ codexUsedPct: 55, codexAllowedPct: 6 })).toEqual({ main: '55 % verbraucht', sub: '6 % erlaubt' });
		expect(codexLines({ codexAllowedPct: 6 })).toEqual({ main: '6 % erlaubt', sub: null });
		expect(codexLines({})).toBeNull();
	});
	it('shows the next reset with date and distance', () => {
		expect(nextResetText('2026-12-02T15:30:00Z', NOW)).toBe('02.12., 16:30 (in 3 Std.)');
		expect(nextResetText('2026-12-02T11:00:00Z', NOW)).toBe('02.12., 12:00 (fällig)');
		expect(nextResetText(null, NOW)).toBeNull();
		expect(nextResetText('not a date', NOW)).toBeNull();
	});
});

describe('age texts follow the reference clock', () => {
	it('says since, last sign and deadline', () => {
		expect(sinceText(seat('a', { since: ago(20 * 60_000) }), NOW)).toBe('seit 20 Min.');
		expect(sinceText(seat('a'), NOW)).toBe('');
		expect(lastSignText(seat('a', { lastSign: ago(12 * 60_000) }), NOW)).toMatch(/^zuletzt aktiv \d\d:\d\d$/);
		expect(lastSignText(seat('a', { lastSign: ago(5_000) }), NOW)).toMatch(/^zuletzt aktiv \d\d:\d\d$/);
		expect(lastSignText(seat('a', { lastSign: null }), NOW)).toBe('');
		expect(deadlineInfo(seat('a', { deadline: '2026-12-03T09:30:00Z' }), NOW)).toEqual({ text: 'Frist 03.12., 10:30', overdue: false });
		expect(deadlineInfo(seat('a', { deadline: ago(2 * 3600_000) }), NOW)).toEqual({ text: 'Überfällig seit 2 Std.', overdue: true });
		expect(deadlineInfo(seat('a'), NOW)).toBeNull();
	});
	it('says when the Brain last reported', () => {
		expect(lastReportText(ago(7 * 60_000), NOW)).toBe('Letzte Meldung vor 7 Min.');
		expect(lastReportText(ago(10_000), NOW)).toBe('Letzte Meldung gerade eben');
		expect(lastReportText(ago(26 * 3600_000), NOW)).toBe('Letzte Meldung vor 1 Tg.');
	});
});

describe('stale', () => {
	it('trusts the server flag', () => expect(isStale(snap({ stale: true, updatedAt: ago(1000) }), NOW)).toBe(true));
	it('also notices a snapshot that aged on an open page', () => {
		expect(isStale(snap({ updatedAt: ago(STALE_AFTER_MS + 1000) }), NOW)).toBe(true);
		expect(isStale(snap({ updatedAt: ago(STALE_AFTER_MS - 1000) }), NOW)).toBe(false);
	});
});

describe('card link', () => {
	it('links a reported card by task ID even without a project ID', () => {
		expect(seatCardRef(seat('a', { card: 'Newsletter', taskID: 't1', projectID: 'p1' }))).toEqual({ type: 'task', id: 't1' });
		expect(seatCardRef(seat('a', { card: 'Newsletter', taskID: 't1' }))).toEqual({ type: 'task', id: 't1' });
	});
	it('does not link without a card label or task ID', () => {
		expect(seatCardRef(seat('a', { taskID: 't1', projectID: 'p1' }))).toBeNull();
		expect(seatCardRef(seat('a', { card: 'Newsletter', projectID: 'p1' }))).toBeNull();
		expect(seatCardRef(seat('a', { card: 'Newsletter', taskID: '', projectID: 'p1' }))).toBeNull();
	});
});

describe('seatsView', () => {
	it('is empty without a snapshot, stale or fresh otherwise', () => {
		expect(seatsView(null, NOW)).toBe('empty');
		expect(seatsView(snap(), NOW)).toBe('fresh');
		expect(seatsView(snap({ stale: true }), NOW)).toBe('stale');
	});
});

const shared = (over: Partial<SharedSeats> = {}): SharedSeats => ({
	ownerID: 'o1', ownerName: 'Lino', teamID: 't1', teamName: 'LAB', updatedAt: ago(60_000), stale: false,
	counts: { total: 0, free: 0, running: 0, blocked: 0 }, seats: [], ...over
});
const sharedSeat = (id: string, over: Partial<SharedSeat> = {}): SharedSeat => ({ id, kind: 'claude', state: 'free', otherProject: false, ...over });
const team = (teamName: string, memberCount: number, visible: boolean): SeatsTeamVisibility => ({ teamID: teamName, teamName, memberCount, visible, isDefault: true });

describe('block reason', () => {
	it('names the five fixed words', () => {
		expect(blockCategoryText('weeklyGoal')).toBe('Wochenziel');
		expect(blockCategoryText('timeWindow')).toBe('Zeitfenster');
		expect(blockCategoryText('machineLoad')).toBe('Maschine belastet');
		expect(blockCategoryText('disk')).toBe('Platte');
		expect(blockCategoryText('other')).toBe('Sonstiges');
		expect(blockCategoryText(null)).toBeNull();
		expect(blockCategoryText(undefined)).toBeNull();
	});
	it('shows the fixed word on a shared seat and the reported text on an own seat', () => {
		expect(seatBlockedText(sharedSeat('claude-4', { state: 'blocked', blockCategory: 'weeklyGoal' }))).toBe('Grund: Wochenziel');
		expect(seatBlockedText(sharedSeat('claude-4', { state: 'blocked', blockCategory: null }))).toBe('Kein Grund gemeldet.');
		expect(seatBlockedText(seat('claude-3', { state: 'blocked', blockReason: ' 5-h-Fenster ' }))).toBe('Grund: 5-h-Fenster');
		expect(seatBlockedText(seat('claude-3', { state: 'blocked' }))).toBe('Kein Grund gemeldet.');
	});
});

describe('visible to', () => {
	it('names the teams that see the seats, with members in singular or plural', () => {
		expect(teamLabel('LAB', 3)).toBe('Team LAB (3 Mitglieder)');
		expect(teamLabel('LAB', 1)).toBe('Team LAB (1 Mitglied)');
		expect(visibleToText([team('LAB', 3, true)])).toBe('Sichtbar für: Team LAB (3 Mitglieder) · Details nur bei Projekten, die sie lesen dürfen.');
		expect(visibleToText([team('LAB', 3, true), team('Gast', 1, false), team('Kubus', 1, true)])).toBe(
			'Sichtbar für: Team LAB (3 Mitglieder), Team Kubus (1 Mitglied) · Details nur bei Projekten, die sie lesen dürfen.'
		);
	});
	it('says "niemand" when no team sees them and nothing without teams', () => {
		expect(visibleToText([team('LAB', 3, false)])).toBe('Sichtbar für: niemand');
		expect(visibleToText([])).toBeNull();
		expect(visibleToText(undefined)).toBeNull();
	});
});

describe('shared seats', () => {
	it('says whose seats they are and why the account sees them', () => {
		expect(sharedTitle(shared())).toBe('Plätze von Lino');
		expect(sharedIntroText(shared())).toBe('Plätze von Lino · du siehst sie als Mitglied von Team LAB.');
		expect(ownerOnlyText('Lino')).toBe('Ampel, Kontingent und Codex sieht nur Lino.');
		expect(otherProjectHint('Lino')).toBe('Du hast keinen Zugriff auf dieses Projekt. Lino kann es für dich freigeben.');
	});
	it('marks only a busy seat without a readable project as "Anderes Projekt"', () => {
		expect(seatShowsOtherProject(sharedSeat('claude-2', { state: 'running', otherProject: true }))).toBe(true);
		expect(seatShowsOtherProject(sharedSeat('claude-1', { state: 'running', project: 'Kubus Website' }))).toBe(false);
		expect(seatShowsOtherProject(sharedSeat('claude-4', { state: 'blocked', otherProject: true, blockCategory: 'disk' }))).toBe(false);
		expect(seatShowsOtherProject(seat('claude-1', { state: 'running' }))).toBe(false);
	});
	it('groups shared seats like own ones', () => {
		expect(groupSeats([sharedSeat('codex-1', { kind: 'codex' }), sharedSeat('claude-1')]).map((g) => g.kind)).toEqual(['claude', 'codex']);
	});
});

describe('seatsLayout', () => {
	it('is empty without own and shared seats, also on an old server without the field', () => {
		expect(seatsLayout({ snapshot: null })).toEqual({ own: null, primary: null, sections: [], empty: true });
		expect(seatsLayout({ snapshot: null, shared: [] }).empty).toBe(true);
	});
	it('puts the first shared block into the page head when the account has no own snapshot', () => {
		const a = shared({ ownerName: 'Anna' });
		const b = shared({ ownerName: 'Lino' });
		expect(seatsLayout({ snapshot: null, shared: [a, b] })).toEqual({ own: null, primary: a, sections: [b], empty: false });
	});
	it('keeps own seats on top and every shared block as its own section', () => {
		const own = snap();
		const a = shared();
		expect(seatsLayout({ snapshot: own, shared: [a] })).toEqual({ own, primary: null, sections: [a], empty: false });
	});
});

describe('api.seats', () => {
	it('switches the visibility for one team with PUT /v1/seats/visibility', async () => {
		const calls: string[] = [];
		const api = createApi(async (url, init) => {
			calls.push(`${init?.method ?? 'GET'} ${url} ${init?.body ?? ''}`);
			return new Response(JSON.stringify({ visibleTo: [team('LAB', 1, false)] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		expect((await api.setSeatsVisibility('t1', false)).visibleTo[0]!.visible).toBe(false);
		expect(calls).toEqual(['PUT /v1/seats/visibility {"teamID":"t1","visible":false}']);
	});
	it('reads GET /v1/seats', async () => {
		const calls: string[] = [];
		const api = createApi(async (url, init) => {
			calls.push(`${init?.method ?? 'GET'} ${url}`);
			return new Response(JSON.stringify({ serverTime: NOW.toISOString(), snapshot: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
		});
		expect((await api.seats()).snapshot).toBeNull();
		expect(calls).toEqual(['GET /v1/seats']);
	});
});

// Nachforderung 1 (f-2cf9e148, Abnahme R1): same count line for owner and member, member texts without jargon.
// Nachforderung 2 (Abnahme R2, H1): the count line counts exactly the tiles shown. The owner sees the instant seat and counts it
// (as before EF38C247); members do not get it from the server, so their line has one seat less.
describe('the count line counts the shown tiles', () => {
	it('counts the instant seat the owner sees', () => {
		const seats = [seat('claude-1', { state: 'running' }), seat('claude-2'), seat('codex-1', { kind: 'codex' }), seat('sofort', { kind: 'instant' })];
		expect(seatCounts(seats)).toEqual({ running: 1, free: 3, blocked: 0 });
		expect(summaryText(seatCounts(seats))).toBe('3 von 4 Plätzen frei · 1 belegt');
	});
});

describe('one word for the live badge (Abnahme R3, N1)', () => {
	it('no view says "Automatisch aktualisiert" instead of "Live"', () => {
		expect(Object.values(de)).not.toContain('Automatisch aktualisiert');
		expect(t('now.live')).toBe('Live');
		expect(t('seats.live')).toBe('Live');
	});
});

describe('texts a member reads have no jargon', () => {
	const jargon = /Brain|meld(e|est|et)\b/;
	it('describes the page without "Brain"', () => expect(t('seats.hint')).not.toMatch(jargon));
	it('explains the empty page without "Brain" or "melden"', () => {
		expect(t('seats.emptyHint')).not.toMatch(jargon);
		// Abnahme R2 N5 and R3 N3: names the own seats too, without assuming the reader has agents.
		expect(t('seats.emptyHint')).toBe('Hier erscheinen Plätze, sobald in deinem Konto welche belegt sind oder jemand aus deinen Teams seine Plätze mit dir teilt.');
		expect(t('seats.emptyHint')).not.toMatch(/Agent/);
	});
	it('says plainly that shared seats may be out of date', () => {
		expect(sharedStaleText('Lino')).toBe('Die Angaben können veraltet sein: Die Plätze von Lino wurden länger nicht aktualisiert.');
		expect(sharedStaleText('Lino')).not.toMatch(jargon);
	});
	it('says plainly that a shared block has no seats to show', () => {
		expect(sharedNoSeatsText('Lino')).toBe('Zurzeit sind keine Plätze von Lino zu sehen.');
	});
});

describe('wording on the tile (Abnahme R2)', () => {
	it('quotes the card title instead of a second colon (N1)', () =>
		expect(t('seats.openCard', { title: 'Startseite: Team-Bereich' })).toBe('Karte „Startseite: Team-Bereich“ öffnen'));
});

describe('instant seat by hand (card 0812C8D9)', () => {
	const assignment = { taskID: 't1', projectID: 'p1', projectName: 'Kubus Website', title: 'Kontakt', assignedAt: '2026-12-04T08:00:00Z' };

	it('offers the instant seat once seats are reported, never on an empty report', () => {
		expect(withInstant([], null)).toEqual([]);
		expect(withInstant([{ id: 'claude-1', kind: 'claude', state: 'free' }], null).map((s) => s.kind)).toEqual(['claude', 'instant']);
	});
	it('calls a handed-over card "gewählt", never "belegt", "vergeben" or "wartet" (Abnahme f-1a854839 R2, 2 and R3, 7), and keeps a blocked seat blocked', () => {
		const free = withInstant([{ id: 'sofort', kind: 'instant', state: 'free' }], assignment);
		expect(free).toEqual([{ id: 'sofort', kind: 'instant', state: 'free', assigned: true }]);
		expect(summaryText(seatCounts(free))).toBe('0 von 1 Platz frei · 0 belegt · 1 Karte gewählt');
		expect(summaryText(seatCounts([...free, { id: 'claude-1', kind: 'claude', state: 'free' }]))).toBe('1 von 2 Plätzen frei · 0 belegt · 1 Karte gewählt');
		const blocked = withInstant([{ id: 'sofort', kind: 'instant', state: 'blocked' }], assignment);
		expect(blocked[0]).toMatchObject({ state: 'blocked', assigned: true });
		const busy = withInstant([{ id: 'sofort', kind: 'instant', state: 'running' }], assignment);
		expect(busy[0].assigned).toBeUndefined();
	});
	it('takes the queue box like running work', () => {
		const free = { seats: [{ id: 'sofort', kind: 'instant' as const, state: 'free' as const }], queue: [] };
		expect(instantSlot(free).state).toBe('free');
		expect(instantSlot(free, 'Kontakt').state).toBe('busy');
		expect(instantErrorText({ status: 409, reason: 'instant_busy' })).toContain('inzwischen belegt');
	});
	it('offers only open cards and names why one was refused', () => {
		const hit = (id: string, status: string, kind: 'task' | 'project' = 'task') => ({ kind, id, project: {}, task: { status } }) as never;
		expect(pickableHits([hit('a', 'open'), hit('b', 'done'), hit('c', 'open', 'project')]).map((h) => h.id)).toEqual(['a']);
		expect(instantErrorText({ status: 409, reason: 'task_done' }, 'Kontakt')).toContain('schon erledigt');
		expect(instantErrorText({ status: 403 }, 'Kontakt')).toContain('nur lesen');
		expect(instantErrorText(null)).toContain('Zurücknehmen hat nicht geklappt');
	});
	it('names the refused card in the one message (Abnahme f-1a854839, 4)', () => {
		for (const e of [{ status: 409, reason: 'task_done' }, { status: 403 }, { status: 404 }, { status: 500 }])
			expect(instantErrorText(e, 'Kontakt')).toMatch(/^„Kontakt“ /);
	});
});

describe('seat name (card 0812C8D9)', () => {
	it('calls the instant seat the same in every state, not by its technical id', () => {
		for (const state of ['free', 'running', 'blocked'] as const) expect(seatName({ id: 'sofort', kind: 'instant', state })).toBe('Dein Platz');
		expect(seatName({ id: 'claude-1', kind: 'claude', state: 'free' })).toBe('claude-1');
	});
});

describe('situation picture with a card handed over by hand (cards 0812C8D9 and 42EBA1D0)', () => {
	it('does not count it as working, waiting, stuck or free until the Brain reports the start', () => {
		const assignment = { taskID: 't', projectID: 'p', projectName: 'P', title: 'T', assignedAt: '2026-12-04T10:00:00Z' };
		const seats = withInstant([{ id: 'sofort', kind: 'instant', state: 'free', verdict: { kind: 'idle' } }], assignment);
		expect(situationCounts(seats)).toEqual({ working: 0, waiting: 0, stuck: 0, free: 0, unknown: 0, hidden: 0 });
	});
});

describe('one word, one meaning (Abnahme f-1a854839 R2, 2)', () => {
	it('keeps "vergeben" for what the Brain gives to a run, not for the card on the own instant seat', () => {
		const own = Object.entries(deSeats).filter(([k]) => k.startsWith('seats.instant.') || k === 'seats.summaryAssigned');
		expect(own.filter(([, v]) => /vergeb|vergab/i.test(v)).map(([k]) => k)).toEqual([]);
	});
	it('keeps "wartet" for the queue and the check, not for the own instant seat (R3, 7)', () => {
		const own = Object.entries(deSeats).filter(([k]) => k.startsWith('seats.instant.') || k === 'seats.summaryAssigned');
		expect(own.filter(([, v]) => /wartet|warten/i.test(v)).map(([k]) => k)).toEqual([]);
	});
});

// Abnahme f-4db85d4a R4 A1: a member's line counts the seats the Brain reports only as a number, like the owner's.
describe('sharedSeatCounts', () => {
	it('adds the seats without tile from the shared counts, and names them "ohne Kachel"', () => {
		const tiles = [seat('a', { state: 'running' }), seat('b'), seat('c', { state: 'blocked' })] as unknown as SharedSeat[];
		const block = { seats: tiles, counts: { total: 3, free: 1, running: 1, blocked: 1, hiddenRunning: 19, hiddenBlocked: 2 } };
		expect(sharedSeatCounts(block)).toEqual({ running: 20, free: 1, blocked: 3, hiddenRunning: 19 });
		expect(summaryText(sharedSeatCounts(block))).toBe('1 von 24 Plätzen frei · 20 belegt · 3 gesperrt');
		expect(sharedSeatCounts({ seats: tiles, counts: { total: 3, free: 1, running: 1, blocked: 1 } })).toEqual({ running: 1, free: 1, blocked: 1, hiddenRunning: 0 });
	});
});
