/** What the gauge of the device rail can show, and the numbers behind the seat views (card A7041CE6). Pure and testable. */
import type { Seat, SeatsHeader } from './api.js';
import { seatVerdictInfo } from './seatsSituation.js';

export const RAIL_GAUGES = ['day', 'agents', 'load'] as const;
export type RailGauge = (typeof RAIL_GAUGES)[number];

export const asRailGauge = (value: unknown): RailGauge => (RAIL_GAUGES as readonly unknown[]).includes(value) ? (value as RailGauge) : 'day';

export interface SeatTally { working: number; waiting: number; stuck: number; free: number; blocked: number; total: number }

const hidden = (n: number | null | undefined): number => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);

/**
 * One state per seat. A busy seat follows its verdict (waiting without a reason counts as waiting); without a verdict it works.
 * Seats the report names only as numbers are added as on the seats page, so both show the same total.
 */
export function seatTally(seats: readonly Seat[], header: Pick<SeatsHeader, 'hiddenRunning' | 'hiddenFree' | 'hiddenBlocked'> = {}): SeatTally {
	const c = { working: hidden(header.hiddenRunning), waiting: 0, stuck: 0, free: hidden(header.hiddenFree), blocked: hidden(header.hiddenBlocked) };
	const now = new Date();
	for (const s of seats) {
		if (s.state !== 'running') c[s.state === 'blocked' ? 'blocked' : 'free'] += 1;
		else {
			const kind = seatVerdictInfo(s, now)?.kind;
			c[kind === 'stuck' ? 'stuck' : kind === 'waiting' || kind === 'idle' ? 'waiting' : 'working'] += 1;
		}
	}
	return { ...c, total: c.working + c.waiting + c.stuck + c.free + c.blocked };
}

/** Occupied seats in percent: working, waiting and stuck ones. */
export const loadPercent = (t: SeatTally): number => (t.total ? Math.round(((t.working + t.waiting + t.stuck) / t.total) * 100) : 0);

/** How many ticks each state gets in `room` places: one per seat while they fit, else in proportion, at least one per state present. */
export function apportion(counts: readonly number[], room: number): number[] {
	const total = counts.reduce((a, b) => a + b, 0);
	if (total <= room) return [...counts];
	const exact = counts.map((n) => (n * room) / total);
	const out = exact.map((x, i) => (counts[i]! > 0 ? Math.max(1, Math.floor(x)) : 0));
	const sum = () => out.reduce((a, b) => a + b, 0);
	// Largest remainder first for the places left over; take from the biggest share when the guaranteed ones overshoot.
	const order = counts.map((_, i) => i).filter((i) => counts[i]! > 0).sort((a, b) => (exact[b]! % 1) - (exact[a]! % 1));
	for (let k = 0; sum() < room; k++) out[order[k % order.length]!]! += 1;
	while (sum() > room) {
		const big = out.indexOf(Math.max(...out));
		if (out[big]! <= 1) break;
		out[big]! -= 1;
	}
	return out;
}
