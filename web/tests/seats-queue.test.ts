import { describe, expect, it } from 'vitest';
import type { QueueEntry, Seat, SeatsSnapshot, SharedQueueEntry } from '../src/lib/api';
import {
	cardShortID, instantSlot, queueAction, queueCountText, queueReasonText, queueView, priorityText, sharedQueueView, wishErrorText
} from '../src/lib/seatsQueue';

// Card 15E7AF83 part 2, Lino's choice A "Rangliste" (0433591A) and 1BB8EFC2 ("Auf Nr. 1 setzen", priority 1 stays in front).
const entry = (id: string, extra: Partial<QueueEntry> = {}): QueueEntry => ({ id, type: 'folge', card: `Karte ${id}`, ...extra });
const instant = (state: Seat['state'], extra: Partial<Seat> = {}): Seat => ({ id: 'sofort', kind: 'instant', state, ...extra });
const snap = (queue: QueueEntry[], seats: Seat[] = [instant('free')]): Pick<SeatsSnapshot, 'seats' | 'queue'> => ({ seats, queue });

describe('queueView splits the queue like the Brain hands out seats', () => {
	const view = queueView(snap([
		entry('f-a', { priority: 1 }), entry('f-b'), entry('f-w', { type: 'wartet' }), entry('f-t', { type: 'rechenlauf' }),
		entry('f-p1', { type: 'pruefung' }), entry('f-p2', { type: 'pruefung' })
	]));
	it('numbers the entries that wait for a seat in the server order', () => {
		expect(view.ranked.map((r) => [r.number, r.entry.id])).toEqual([[1, 'f-a'], [2, 'f-b']]);
	});
	it('puts entries that wait on Lino or a test run apart, without a number', () => expect(view.stuck.map((e) => e.id)).toEqual(['f-w', 'f-t']));
	it('lists finished entries in checking', () => expect(view.checking.map((e) => e.id)).toEqual(['f-p1', 'f-p2']));
	it('counts in words', () => {
		expect(queueCountText(view)).toBe('2 warten · 2 hängen fest');
		expect(queueCountText(queueView(snap([entry('x')])))).toBe('1 wartet');
		expect(queueCountText(queueView(snap([])))).toBe('Nichts wartet');
	});
	it('works with an old server without queue', () => expect(queueView({ seats: [] }).ranked).toEqual([]));
});

describe('the instant slot ("Sofort-Platz")', () => {
	it('is free when the instant seat is free', () => expect(instantSlot(snap([entry('a')])).state).toBe('free'));
	it('is free when the Brain reports no instant seat (the wish goes to the Brain)', () => expect(instantSlot(snap([entry('a')], [])).state).toBe('free'));
	it('is busy while the instant seat works, with its card', () => {
		const slot = instantSlot(snap([], [instant('running', { card: 'Impressum', taskID: '7C21D0E4-0000-4000-8000-000000000000' })]));
		expect(slot.state).toBe('busy');
		expect(slot.seat?.card).toBe('Impressum');
	});
	it('is promised once a start was wished; that entry leaves the numbers', () => {
		const s = snap([entry('a'), entry('b', { wish: 'startNow' })]);
		expect(instantSlot(s)).toMatchObject({ state: 'starting', starting: { id: 'b' } });
		expect(queueView(s).ranked.map((r) => r.entry.id)).toEqual(['a']);
	});
});

describe('queueAction: button and drop do the same', () => {
	it('"Sofort starten" on every numbered tile while the instant slot is free', () => {
		const v = queueView(snap([entry('a'), entry('b')]));
		expect(v.ranked.map((r) => queueAction(r, v, 'free'))).toEqual([
			{ action: 'startNow', label: 'Sofort starten', target: null },
			{ action: 'startNow', label: 'Sofort starten', target: null }
		]);
	});
	it('"Auf Nr. 1 setzen" when the slot is busy; Nr. 1 itself has no button', () => {
		const v = queueView(snap([entry('a'), entry('b'), entry('c')]));
		expect(v.ranked.map((r) => queueAction(r, v, 'busy'))).toEqual([
			null,
			{ action: 'moveFirst', label: 'Auf Nr. 1 setzen', target: 1 },
			{ action: 'moveFirst', label: 'Auf Nr. 1 setzen', target: 1 }
		]);
	});
	it('priority 1 stays in front: "Auf Nr. 2 setzen", Nr. 2 has no button', () => {
		const v = queueView(snap([entry('k', { priority: 1 }), entry('b'), entry('c')]));
		expect(v.ranked.map((r) => queueAction(r, v, 'starting'))).toEqual([
			null,
			null,
			{ action: 'moveFirst', label: 'Auf Nr. 2 setzen', target: 2 }
		]);
	});
	it('a priority-1 entry behind another one goes to Nr. 1', () => {
		const v = queueView(snap([entry('k1', { priority: 1 }), entry('b'), entry('k2', { priority: 1 })]));
		expect(queueAction(v.ranked[2], v, 'busy')).toEqual({ action: 'moveFirst', label: 'Auf Nr. 1 setzen', target: 1 });
	});
});

describe('texts on a tile', () => {
	it('short card ID from the task ID', () => {
		expect(cardShortID('7c21d0e4-1111-4222-8333-444455556666')).toBe('7C21D0E4');
		expect(cardShortID(null)).toBeNull();
	});
	it('priority in words, priority 1 with its label', () => {
		expect(priorityText(1, 'Kubus')).toBe('Prio 1 · Kubus');
		expect(priorityText(1, null)).toBe('Prio 1 · Vorrang');
		expect(priorityText(3, null)).toBe('Prio 3');
		expect(priorityText(null, null)).toBeNull();
	});
	it('the reason is the Brain’s plain text; without one a plain sentence per type, never a raw word', () => {
		expect(queueReasonText(entry('a', { reason: 'Startet, sobald Platz 1 frei ist.' }), 1)).toBe('Startet, sobald Platz 1 frei ist.');
		expect(queueReasonText(entry('a'), 1)).toBe('Bekommt den nächsten freien Platz.');
		expect(queueReasonText(entry('a'), 2)).toBe('Bekommt den 2. Platz, der frei wird.');
		expect(queueReasonText(entry('a', { type: 'wartet' }), null)).toBe('Wartet auf deine Antwort.');
		expect(queueReasonText(entry('a', { type: 'rechenlauf' }), null)).toBe('Wartet auf einen Testlauf.');
		expect(queueReasonText(entry('a', { wish: 'moveFirst' }), 1)).toBe('Von dir vorgezogen: bekommt den nächsten freien Platz.');
		expect(queueReasonText(entry('a', { wish: 'moveFirst' }), 2)).toBe('Von dir vorgezogen, direkt hinter dem Vorrang-Auftrag.');
	});
	it('a failed wish says what happened and that the entry keeps waiting', () => {
		expect(wishErrorText('startNow', 'instant_busy')).toBe('Sofort starten hat nicht geklappt: Der Sofort-Platz ist inzwischen belegt. Der Auftrag wartet weiter an seiner Stelle.');
		expect(wishErrorText('moveFirst', undefined)).toBe('Vorziehen hat nicht geklappt: Der Server hat nicht geantwortet. Der Auftrag wartet weiter an seiner Stelle.');
		expect(wishErrorText('moveFirst', 'not_found')).toBe('Vorziehen hat nicht geklappt: Der Auftrag steht nicht mehr in der Warteschlange. Der Auftrag wartet weiter an seiner Stelle.');
	});
});

describe('members see the filtered queue (C10D41E1, chapter seats)', () => {
	const q: SharedQueueEntry[] = [
		{ position: 1, type: 'folge', otherProject: false, priority: 1, card: 'Impressum' },
		{ position: 2, type: 'folge', otherProject: true },
		{ position: 3, type: 'wartet', otherProject: false, card: 'Vollmacht' },
		{ position: 4, type: 'rechenlauf', otherProject: true }
	];
	it('keeps numbers for the waiting ones and fixed words for the stuck ones', () => {
		const v = sharedQueueView(q);
		expect(v.ranked.map((r) => r.number)).toEqual([1, 2]);
		expect(v.stuck.map((e) => queueReasonText(e, null, 'Lino'))).toEqual(['Wartet auf Lino.', 'Wartet auf einen Testlauf.']);
	});
});
