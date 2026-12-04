import { describe, expect, it } from 'vitest';
import type { BrainOrder, QueueEntry, Seat } from '../src/lib/api';
import {
	idleWithWorkText, ordersView, reviewWait, seatVerdictInfo, situationCounts, waitingForMe, waitingForInfo, waitingRef
} from '../src/lib/seatsSituation';

const NOW = new Date('2026-12-04T14:00:00Z');
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const later = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();
const seat = (id: string, over: Partial<Seat> = {}): Seat => ({ id, kind: 'claude', state: 'running', ...over });
const order = (id: string, over: Partial<BrainOrder> = {}): BrainOrder => ({ id, text: `Auftrag ${id}`, status: 'open', ...over });
const LINO = '11111111-1111-4111-8111-111111111111';

describe('seatVerdictInfo', () => {
	it('names the four verdicts as a word with a tone', () => {
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'working' } }), NOW)).toEqual({ kind: 'working', text: 'arbeitet', tone: 'ok' });
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'waiting', text: 'Lino' } }), NOW)).toEqual({ kind: 'waiting', text: 'wartet auf Lino', tone: 'wait' });
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'stuck', since: ago(90) } }), NOW)).toEqual({ kind: 'stuck', text: 'hängt seit 1 Std.', tone: 'bad' });
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'idle' } }), NOW)).toEqual({ kind: 'idle', text: 'wartet grundlos', tone: 'warn' });
	});
	it('takes the waiting person when the verdict names none, and says "hängt" without a time', () => {
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'waiting' }, waitingFor: { person: 'Vaty', kind: 'review' } }), NOW)?.text).toBe('wartet auf Vaty');
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'waiting' } }), NOW)?.text).toBe('wartet berechtigt');
		expect(seatVerdictInfo(seat('a', { verdict: { kind: 'stuck' } }), NOW)?.text).toBe('hängt');
	});
	it('derives "wartet auf …" from waitingFor alone; no verdict otherwise, and none for free or blocked seats', () => {
		expect(seatVerdictInfo(seat('a', { waitingFor: { person: 'Lino', kind: 'question' } }), NOW)?.text).toBe('wartet auf Lino');
		expect(seatVerdictInfo(seat('a'), NOW)).toBeNull();
		expect(seatVerdictInfo(seat('a', { state: 'free', verdict: { kind: 'idle' } }), NOW)).toBeNull();
	});
});

describe('situationCounts', () => {
	it('counts working, waiting with reason, stuck (idle included) and free, the Brain\'s hidden seats too', () => {
		const seats = [
			seat('a', { verdict: { kind: 'working' } }),
			seat('b'),
			seat('c', { verdict: { kind: 'waiting', text: 'Lino' } }),
			seat('d', { waitingFor: { person: 'Lino', kind: 'question' } }),
			seat('e', { verdict: { kind: 'stuck' } }),
			seat('f', { verdict: { kind: 'idle' } }),
			seat('g', { state: 'free' }),
			seat('h', { state: 'blocked' })
		];
		expect(situationCounts(seats, { hiddenFree: 2, hiddenRunning: 1 })).toEqual({ working: 3, waiting: 2, stuck: 2, free: 3 });
	});
});

describe('waiting for a person (card 382D5679)', () => {
	const w = { person: 'Lino', personID: LINO, kind: 'question' as const, refID: '22222222-2222-4222-8222-222222222222', since: ago(20), text: 'Welche Farbe?' };
	it('counts the seats that wait for the signed-in person', () => {
		expect(waitingForMe([seat('a', { waitingFor: w }), seat('b', { waitingFor: { ...w, personID: 'x' } }), seat('c')], LINO)).toBe(1);
		expect(waitingForMe([seat('a', { waitingFor: w })], null)).toBe(0);
		expect(waitingForMe([seat('a', { state: 'free', waitingFor: w })], LINO)).toBe(0);
	});
	it('says whom, what for and since when; "dich" for the signed-in person', () => {
		expect(waitingForInfo(w, NOW, null)).toEqual({ title: 'Wartet auf Lino', what: 'Rückfrage: Welche Farbe?', since: 'seit 20 Min.', mine: false });
		expect(waitingForInfo(w, NOW, LINO).title).toBe('Wartet auf dich');
		expect(waitingForInfo({ person: 'Vaty', kind: 'deleteConfirm' }, NOW, null)).toEqual({ title: 'Wartet auf Vaty', what: 'Löschbestätigung', since: '', mine: false });
	});
	it('jumps to the question, the review, the confirmation or the card', () => {
		expect(waitingRef(seat('a', { waitingFor: w, taskID: 't' }))).toEqual({ type: 'question', id: w.refID });
		expect(waitingRef(seat('a', { waitingFor: { ...w, kind: 'review' }, taskID: 't' }))).toEqual({ type: 'review', id: w.refID });
		expect(waitingRef(seat('a', { waitingFor: { ...w, kind: 'deploy' }, taskID: 't' }))).toEqual({ type: 'confirmation', id: w.refID });
		expect(waitingRef(seat('a', { waitingFor: { ...w, kind: 'chat' }, taskID: 't' }))).toEqual({ type: 'task', id: 't' });
		expect(waitingRef(seat('a', { waitingFor: { person: 'Lino', kind: 'question' }, taskID: 't' }))).toEqual({ type: 'task', id: 't' });
		expect(waitingRef(seat('a', { waitingFor: { person: 'Lino', kind: 'question' } }))).toBeNull();
	});
});

describe('idleWithWorkText', () => {
	it('writes the red head line with the Brain\'s reason', () => {
		expect(idleWithWorkText({ free: 2, ready: 3, reason: 'Wochenziel-Bremse' })).toBe('2 Plätze frei, obwohl 3 Karten bereit sind. Grund des Brain: Wochenziel-Bremse');
		expect(idleWithWorkText({ free: 1, ready: 1, reason: 'x' })).toBe('1 Platz frei, obwohl 1 Karte bereit ist. Grund des Brain: x');
		expect(idleWithWorkText(null)).toBeNull();
		expect(idleWithWorkText({ free: 0, ready: 2, reason: 'x' })).toBeNull();
	});
});

describe('ordersView', () => {
	it('puts overdue orders on top (oldest deadline first), then questions, open, assigned, and done ones last', () => {
		const v = ordersView([
			order('done', { status: 'done', deadline: ago(300) }),
			order('assigned', { status: 'assigned', number: 3 }),
			order('late2', { deadline: ago(10) }),
			order('open', { number: 9 }),
			order('question', { status: 'question', question: 'Welche Farbe?' }),
			order('late1', { status: 'assigned', deadline: ago(120) })
		], NOW);
		expect(v.active.map((o) => o.order.id)).toEqual(['late1', 'late2', 'question', 'open', 'assigned']);
		expect(v.done.map((o) => o.order.id)).toEqual(['done']);
		expect(v.overdue).toBe(2);
		expect(v.active[0]!.overdue).toBe(true);
		expect(v.done[0]!.overdue).toBe(false);
	});
	it('describes status and deadline in words', () => {
		const [a] = ordersView([order('a', { status: 'assigned', job: 'f-4db85d4a', card: 'Lagebild', deadline: later(60), number: 7 })], NOW).active;
		expect(a!.status).toBe('vergeben an f-4db85d4a');
		expect(a!.deadline).toMatch(/^Frist 04\.12\., 16:00$/);
		expect(a!.label).toBe('Nr. 7');
		const [q] = ordersView([order('q', { status: 'question' })], NOW).active;
		expect(q!.status).toBe('Frage an dich');
		const [late] = ordersView([order('l', { deadline: ago(90) })], NOW).active;
		expect(late!.deadline).toBe('Überfällig seit 1 Std.');
		expect(late!.status).toBe('offen');
		expect(ordersView([order('d', { status: 'done' })], NOW).done[0]!.status).toBe('erledigt');
		expect(ordersView(undefined, NOW)).toEqual({ active: [], done: [], overdue: 0 });
	});
});

describe('reviewWait', () => {
	const entry = (over: Partial<QueueEntry> = {}): QueueEntry => ({ id: 'f', type: 'pruefung', ...over });
	it('names the reviewer and marks a check longer than 60 minutes', () => {
		expect(reviewWait(entry({ reviewer: 'Abnahme-Agent', since: ago(30) }), NOW)).toEqual({ text: 'prüft: Abnahme-Agent · seit 30 Min.', long: false });
		expect(reviewWait(entry({ reviewer: 'Brain', since: ago(61) }), NOW)).toEqual({ text: 'prüft: Brain · seit 1 Std.', long: true });
		expect(reviewWait(entry({ since: ago(5) }), NOW)).toEqual({ text: 'Prüfer offen · seit 5 Min.', long: false });
		expect(reviewWait(entry(), NOW)).toEqual({ text: 'Prüfer offen', long: false });
	});
});
