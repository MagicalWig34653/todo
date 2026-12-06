import { describe, expect, it } from 'vitest';
import type { BrainOrder, QueueEntry, Seat } from '../src/lib/api';
import {
	brainNote, historySteps, idleWithWorkText, ordersView, reviewWait, seatNow, orderQuestion, seatVerdictInfo, situationCounts, situationLine, visibleTags, waitingForMe, waitingForInfo, waitingRef
} from '../src/lib/seatsSituation';
import { lastSignText } from '../src/lib/seats';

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

describe('situationCounts (Abnahme R2 N1: seats, not the Brain\'s job counts)', () => {
	it('counts each seat once: working, waiting with reason, stuck (idle included), free; a busy tile without verdict is "ohne Einschätzung", the hidden busy seats are "ohne Kachel" (Abnahme R3 N1)', () => {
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
		expect(situationCounts(seats, { hiddenFree: 2, hiddenRunning: 1 })).toEqual({ working: 1, waiting: 2, stuck: 2, free: 3, unknown: 1, hidden: 1 });
	});
	it('ignores header.verdicts: tools/seats.py counts jobs there (25 + 14 for 23 seats), so the head would not match the tiles', () => {
		const seats = [seat('a', { verdict: { kind: 'working' } }), seat('b', { verdict: { kind: 'idle' } }), seat('c', { state: 'free' })];
		const counts = situationCounts(seats, { verdicts: { working: 25, waiting: 14, stuck: 0, free: 2 }, hiddenRunning: 19 });
		expect(counts).toEqual({ working: 1, waiting: 0, stuck: 1, free: 1, unknown: 0, hidden: 19 });
		// The head adds up to the seat line: busy = the cells' busy seats + those without verdict + those without tile.
		expect(counts.working + counts.waiting + counts.stuck + counts.unknown + counts.hidden).toBe(2 + 19);
	});
	it('a report without any verdict (older reporter) counts busy tiles as working; the hidden ones stay "ohne Kachel"', () => {
		expect(situationCounts([seat('a'), seat('b', { state: 'free' })], { hiddenRunning: 2 })).toEqual({ working: 1, waiting: 0, stuck: 0, free: 1, unknown: 0, hidden: 2 });
	});
});

describe('brainNote (Abnahme R2 N1)', () => {
	it('drops the parts that count again with another rule (jobs, signs of work) and the red line\'s text; the rest stays in order', () => {
		const note = '1 Platz frei trotz bereiter Arbeit · Stand Wächter-Melder 04:21 · arbeitet 25, wartet 14, hängt 1, frei 1 · Belegt 42, 11 arbeiten (3 h Ø 37 % aktiv) · 1 wartet auf Prüfung · Warteschlange: 1';
		expect(brainNote(note)).toBe('Stand Wächter-Melder 04:21 · 1 wartet auf Prüfung · Warteschlange: 1');
		expect(brainNote('2 Plätze frei trotz bereiter Arbeit · arbeitet 3, wartet 0, hängt 0, frei 2')).toBe('');
		expect(brainNote('Claude gesperrt (Wochenziel) · Warteschlange: 4')).toBe('Claude gesperrt (Wochenziel) · Warteschlange: 4');
		expect(brainNote(null)).toBe('');
	});
});

describe('what runs now (Lino 4.12. 14:25)', () => {
	it('"gerade:" is the activity, else the Brain\'s job sentence; the job only stands apart next to an activity', () => {
		expect(seatNow(seat('a', { job: 'Testlauf läuft seit 25 min' }))).toEqual({ now: 'Testlauf läuft seit 25 min', job: '' });
		expect(seatNow(seat('a', { activity: 'Schreibt Tests.', job: 'f-4db85d4a' }))).toEqual({ now: 'Schreibt Tests.', job: 'f-4db85d4a' });
		expect(seatNow(seat('a', { state: 'free', job: 'x' }))).toEqual({ now: '', job: '' });
	});
	it('the last life sign is a clock time, not "vor 30 Min."', () => {
		const local = new Date(NOW.getTime() - 25 * 60_000);
		const hm = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;
		expect(lastSignText(seat('a', { lastSign: ago(25) }), NOW)).toBe(`zuletzt aktiv ${hm}`);
		expect(lastSignText(seat('a', { lastSign: ago(26 * 60) }), NOW)).toMatch(/^zuletzt aktiv 03\.12\., \d\d:\d\d$/);
		expect(lastSignText(seat('a'), NOW)).toBe('');
	});
	it('reads the history as time and step, oldest first, at most five', () => {
		expect(historySteps(['22:41 CI grün', '22:43 Commit', 'ohne Zeit'])).toEqual([
			{ time: '22:41', text: 'CI grün' }, { time: '22:43', text: 'Commit' }, { time: '', text: 'ohne Zeit' }
		]);
		expect(historySteps(['1:00 a', '2:00 b', '3:00 c', '4:00 d', '5:00 e', '6:00 f']).map((s) => s.text)).toEqual(['b', 'c', 'd', 'e', 'f']);
		expect(historySteps(null)).toEqual([]);
	});
	it('drops the tag that only repeats the verdict', () => {
		expect(visibleTags(['f-7b3c1ef3', 'wartet: Rechenlauf', 'Wartet auf langen Lauf'], true)).toEqual(['f-7b3c1ef3', 'Wartet auf langen Lauf']);
		expect(visibleTags(['f-1', 'arbeitet', 'hängt seit 21:40', 'wartet grundlos', 'Konto #5'], true)).toEqual(['f-1', 'Konto #5']);
		expect(visibleTags(['arbeitet', ' '], false)).toEqual(['arbeitet']);
	});
	it('works for a member\'s shared seat of a readable project too', () => {
		const shared = { id: 'claude-1', kind: 'claude' as const, state: 'running' as const, otherProject: false, verdict: { kind: 'stuck' as const }, lastSign: ago(90) };
		expect(seatVerdictInfo(shared, NOW)?.text).toBe('hängt seit 1 Std.');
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
		expect(idleWithWorkText({ idleWithWork: { free: 2, ready: 3, reason: 'Wochenziel-Bremse' } })).toBe('2 Plätze frei, obwohl 3 Karten bereit sind. Grund des Brain: Wochenziel-Bremse');
		expect(idleWithWorkText({ idleWithWork: { free: 1, ready: 1, reason: 'x' } })).toBe('1 Platz frei, obwohl 1 Karte bereit ist. Grund des Brain: x');
		expect(idleWithWorkText(null)).toBeNull();
		expect(idleWithWorkText({ idleWithWork: { free: 0, ready: 2, reason: 'x' } })).toBeNull();
	});
	it('falls back to the Brain\'s head numbers when it sends no idleWithWork (tools/seats.py, Abnahme B4)', () => {
		// Without a reason the line says so (Abnahme R2 N2): the missing excuse is visible, not silently left out.
		expect(idleWithWorkText({ verdicts: { free: 2, freeDespiteReadyWork: 2 } })).toBe('2 Plätze frei, obwohl Arbeit bereitliegt. Das Brain nennt keinen Grund.');
		expect(idleWithWorkText({ verdicts: { free: 1, freeDespiteReadyWork: 1 } })).toBe('1 Platz frei, obwohl Arbeit bereitliegt. Das Brain nennt keinen Grund.');
		// idleWithWork without a reason (the orchestrator sends it so when the round named none): the cards stay, the missing reason is said.
		expect(idleWithWorkText({ idleWithWork: { free: 1, ready: 2 } })).toBe('1 Platz frei, obwohl 2 Karten bereit sind. Das Brain nennt keinen Grund.');
		expect(idleWithWorkText({ idleWithWork: { free: 2, ready: 1, reason: '  ' } })).toBe('2 Plätze frei, obwohl 1 Karte bereit ist. Das Brain nennt keinen Grund.');
		// idleWithWork with the reason wins over the bare count.
		expect(idleWithWorkText({ verdicts: { freeDespiteReadyWork: 1 }, idleWithWork: { free: 1, ready: 2, reason: 'Kontingent gelb, nur Prio 1' } })).toBe('1 Platz frei, obwohl 2 Karten bereit sind. Grund des Brain: Kontingent gelb, nur Prio 1');
		expect(idleWithWorkText({ verdicts: { free: 3, freeDespiteReadyWork: 0 } })).toBeNull();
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
		expect(ordersView([order('L-3b04')], NOW).active[0]!.label).toBe('L-3b04');
		expect(ordersView([order('7f3a2b1c-0d4e-4f5a-8b6c-7d8e9f0a1b2c')], NOW).active[0]!.label).toBeNull();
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

describe('situationLine (Abnahme R3 N1: every busy seat is findable or named "ohne Kachel")', () => {
	it('names the seats without tile and those without a verdict, and explains them', () => {
		const counts = { working: 2, waiting: 1, stuck: 2, free: 1, unknown: 0, hidden: 19 };
		expect(situationLine(counts)).toEqual({ parts: ['19 davon ohne Kachel'], note: '19 Plätze kommen nur als Zahl an, ohne Namen und Karte. Jeder Platz zählt einmal.' });
		expect(situationLine({ ...counts, hidden: 1, unknown: 2 })).toEqual({ parts: ['1 davon ohne Kachel', '2 ohne Einschätzung'], note: '1 Platz kommt nur als Zahl an, ohne Namen und Karte. Jeder Platz zählt einmal.' });
		expect(situationLine({ ...counts, hidden: 0 })).toEqual({ parts: [], note: 'Jeder Platz zählt einmal.' });
	});
});

describe('orderQuestion (Abnahme R3 N6)', () => {
	it('shows the text, and a sentence instead of a bare reference the server could not resolve', () => {
		expect(orderQuestion({ question: 'Newsletter deployen?', questionID: 'q1' })).toEqual({ text: 'Newsletter deployen?', gone: false });
		expect(orderQuestion({ question: 'Frage 7F3A2B1C-0D7', questionID: null })).toEqual({ text: 'Die Frage dazu ist schon beantwortet oder für dich nicht sichtbar.', gone: true });
		expect(orderQuestion({ question: 'Frage zum Deploy: wann?', questionID: null })).toEqual({ text: 'Frage zum Deploy: wann?', gone: false });
		expect(orderQuestion({ question: ' ', questionID: null })).toBeNull();
	});
});
