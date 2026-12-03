import { describe, expect, it } from 'vitest';
import { createApi, type Seat, type SeatsSnapshot } from '../src/lib/api';
import {
	STALE_AFTER_MS, ampelInfo, codexLines, codexText, deadlineInfo, freeForBrainText, groupSeats, groupTitle, isStale, lastReportText, lastSignText, nextResetText,
	seatCardRef, seatCounts, seatStateInfo, seatsView, sinceText, summaryText
} from '../src/lib/seats';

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
	it('writes the summary line', () => expect(summaryText(seatCounts(seats))).toBe('2 belegt · 1 frei · 1 gesperrt'));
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
	it('puts used and allowed Codex share together', () => {
		expect(codexText({ codexUsedPct: 34, codexAllowedPct: 50 })).toBe('34 % verbraucht · 50 % erlaubt');
		expect(codexText({ codexUsedPct: 34.4, codexAllowedPct: null })).toBe('34 % verbraucht');
		expect(codexText({ codexAllowedPct: 50 })).toBe('50 % erlaubt');
		expect(codexText({})).toBeNull();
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
		expect(lastSignText(seat('a', { lastSign: ago(12 * 60_000) }), NOW)).toBe('Lebenszeichen vor 12 Min.');
		expect(lastSignText(seat('a', { lastSign: ago(5_000) }), NOW)).toBe('Lebenszeichen gerade eben');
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

describe('api.seats', () => {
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
