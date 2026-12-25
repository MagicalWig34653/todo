import { describe, expect, it } from 'vitest';
import { apportion, loadPercent, seatTally } from '../src/lib/railGauge';
import type { Seat } from '../src/lib/api';

const seat = (state: Seat['state'], verdict?: 'working' | 'waiting' | 'stuck' | 'idle'): Seat => ({
	id: Math.random().toString(),
	kind: 'claude',
	state,
	...(verdict ? { verdict: { kind: verdict } } : {})
});

describe('seatTally', () => {
	it('sorts busy seats by their verdict; idle waits, a seat without verdict works', () => {
		const tally = seatTally([seat('running', 'working'), seat('running'), seat('running', 'waiting'), seat('running', 'idle'), seat('running', 'stuck'), seat('free'), seat('blocked')]);
		expect(tally).toEqual({ working: 2, waiting: 2, stuck: 1, free: 1, blocked: 1, total: 7 });
	});
	it('treats a seat that waits for a person as waiting', () => {
		expect(seatTally([{ ...seat('running'), waitingFor: { person: 'Mara', kind: 'question' } }]).waiting).toBe(1);
	});
	it('counts the seats the report names only as numbers, as the seats page does', () => {
		expect(seatTally([seat('free')], { hiddenRunning: 3, hiddenFree: 2, hiddenBlocked: 1 })).toEqual({ working: 3, waiting: 0, stuck: 0, free: 3, blocked: 1, total: 7 });
	});
});

describe('loadPercent', () => {
	it('is the share of occupied seats', () => {
		expect(loadPercent({ working: 7, waiting: 2, stuck: 1, free: 2, blocked: 0, total: 12 })).toBe(83);
		expect(loadPercent({ working: 0, waiting: 0, stuck: 0, free: 0, blocked: 0, total: 0 })).toBe(0);
	});
});

describe('apportion', () => {
	it('keeps one tick per seat while they fit', () => {
		expect(apportion([38, 5, 1, 16], 60)).toEqual([38, 5, 1, 16]);
	});
	it('shares a lack of room in proportion and keeps at least one tick for every state present', () => {
		const out = apportion([96, 2, 1, 1], 20);
		expect(out.reduce((a, b) => a + b, 0)).toBe(20);
		expect(out.slice(1)).toEqual([1, 1, 1]);
		expect(apportion([10, 0, 10, 0], 10)).toEqual([5, 0, 5, 0]);
	});
	it('never drops a present state, even with less room than states', () => {
		expect(apportion([5, 5, 5], 2)).toEqual([1, 1, 1]);
	});
});
