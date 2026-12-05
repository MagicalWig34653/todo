/**
 * Seats page as a situation picture (card 42EBA1D0, card 382D5679; contracts/seats.yaml 1.3.0): verdict per seat, the four head numbers,
 * whom a seat waits for, the free seats despite ready cards, Lino's orders to the Brain and how long a check takes. Pure and testable.
 */
import type { BrainOrder, QueueEntry, Seat, SeatsHeader, SeatVerdictKind, SeatWaitingFor } from './api.js';
import type { CardRef } from './cardRef.js';
import type { MessageKey } from './i18n/de.js';
import { t } from './i18n/index.js';
import { durationText } from './now.js';
import { deadlineInfo } from './seats.js';

/** ok green (arbeitet), wait blue (wartet berechtigt), warn orange (wartet grundlos), bad red (hängt). */
export type VerdictTone = 'ok' | 'wait' | 'warn' | 'bad';
export interface VerdictInfo { kind: SeatVerdictKind; text: string; tone: VerdictTone }
export interface SituationCounts { working: number; waiting: number; stuck: number; free: number }

/** A check that runs longer than this is marked yellow (card 42EBA1D0). */
export const REVIEW_LONG_MS = 60 * 60 * 1000;

const msOf = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : NaN);
const secondsSince = (iso: string | null | undefined, ref: Date): number | null => {
	const ms = msOf(iso);
	return Number.isNaN(ms) ? null : Math.max(0, (ref.getTime() - ms) / 1000);
};
const sinceWords = (iso: string | null | undefined, ref: Date): string => {
	const age = secondsSince(iso, ref);
	return age === null ? '' : t('now.block.since', { duration: durationText(age) });
};
const busy = (s: Pick<Seat, 'state'>) => s.state === 'running';

/** The verdict word of a busy seat; a seat that only reports `waitingFor` waits with reason. Null without a verdict (the tile then shows "belegt"). */
export function seatVerdictInfo(s: Seat, ref: Date): VerdictInfo | null {
	if (!busy(s)) return null;
	const kind: SeatVerdictKind | null = s.verdict?.kind ?? (s.waitingFor ? 'waiting' : null);
	if (!kind) return null;
	if (kind === 'working') return { kind, text: t('seats.verdict.working'), tone: 'ok' };
	if (kind === 'idle') return { kind, text: t('seats.verdict.idle'), tone: 'warn' };
	if (kind === 'waiting') {
		const on = s.verdict?.text?.trim() || s.waitingFor?.person?.trim();
		return { kind, text: on ? t('seats.verdict.waitingOn', { on }) : t('seats.verdict.waiting'), tone: 'wait' };
	}
	const age = secondsSince(s.verdict?.since ?? s.lastSign ?? s.since, ref);
	return { kind, text: age === null ? t('seats.verdict.stuck') : t('seats.verdict.stuckSince', { duration: durationText(age) }), tone: 'bad' };
}

/** Busy seats without a verdict count as working; "wartet grundlos" counts as stuck (it is not a justified wait). Blocked seats are not counted. */
export function situationCounts(seats: readonly Seat[], header: Pick<SeatsHeader, 'hiddenRunning' | 'hiddenFree'> = {}): SituationCounts {
	const hidden = (n: number | null | undefined) => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);
	const c: SituationCounts = { working: hidden(header.hiddenRunning), waiting: 0, stuck: 0, free: hidden(header.hiddenFree) };
	for (const s of seats) {
		// A card handed over by hand that has not started is none of the four (the summary line counts it as "vergeben").
		if ((s as { assigned?: boolean }).assigned) continue;
		if (s.state === 'free') c.free += 1;
		if (!busy(s)) continue;
		const kind = s.verdict?.kind ?? (s.waitingFor ? 'waiting' : 'working');
		if (kind === 'working') c.working += 1;
		else if (kind === 'waiting') c.waiting += 1;
		else c.stuck += 1;
	}
	return c;
}

export const waitsForMe = (s: Seat, userID: string | null | undefined): boolean => !!userID && busy(s) && s.waitingFor?.personID === userID;
export const waitingForMe = (seats: readonly Seat[], userID: string | null | undefined): number => seats.filter((s) => waitsForMe(s, userID)).length;

/** "Wartet auf Lino" (or "auf dich"), what for ("Rückfrage: …") and since when. */
export function waitingForInfo(w: SeatWaitingFor, ref: Date, userID: string | null | undefined): { title: string; what: string; since: string; mine: boolean } {
	const mine = !!userID && w.personID === userID;
	const kind = t(`seats.waitingKind.${w.kind}` as MessageKey);
	const text = w.text?.trim();
	return {
		title: mine ? t('seats.waitingForMeTitle') : t('seats.waitingForTitle', { person: w.person }),
		what: text ? `${kind}: ${text}` : kind,
		since: sinceWords(w.since, ref),
		mine
	};
}

/** The direct jump: question, review or confirmation when the Brain names it, otherwise the card. */
export function waitingRef(s: Pick<Seat, 'waitingFor' | 'taskID'>): CardRef | null {
	const w = s.waitingFor;
	if (w?.refID) {
		if (w.kind === 'question') return { type: 'question', id: w.refID };
		if (w.kind === 'review') return { type: 'review', id: w.refID };
		if (w.kind === 'deploy' || w.kind === 'deleteConfirm') return { type: 'confirmation', id: w.refID };
	}
	return s.taskID ? { type: 'task', id: s.taskID } : null;
}

/** "Zur Rückfrage", "Zum Review", "Zur Freigabe", "Zur Karte". */
export const waitingOpenText = (r: CardRef): string => t(`seats.waitingOpen.${r.type === 'confirmation' ? 'confirmation' : r.type}` as MessageKey);

/** The red head line; null when no seat lies idle. */
export function idleWithWorkText(i: SeatsHeader['idleWithWork']): string | null {
	if (!i || i.free <= 0) return null;
	const seats = i.free === 1 ? t('seats.idle.seatOne') : t('seats.idle.seats', { count: i.free });
	const cards = i.ready === 1 ? t('seats.idle.cardOne') : t('seats.idle.cards', { count: i.ready });
	return t('seats.idle.text', { seats, cards, reason: i.reason });
}

export interface OrderRow { order: BrainOrder; overdue: boolean; status: string; deadline: string | null; label: string | null }
export interface OrdersView { active: OrderRow[]; done: OrderRow[]; overdue: number }

const STATUS_RANK = { question: 0, open: 1, assigned: 2, done: 3 } as const;

/** Overdue first (oldest deadline on top), then questions to the person, open, assigned; done ones apart. Ties keep the reported order. */
export function ordersView(orders: readonly BrainOrder[] | null | undefined, ref: Date): OrdersView {
	const rows = (orders ?? []).map((order, index) => {
		const due = order.status === 'done' ? null : deadlineInfo(order, ref);
		const status =
			order.status === 'assigned' && order.job?.trim() ? t('seats.orders.status.assignedTo', { job: order.job.trim() }) : t(`seats.orders.status.${order.status}` as MessageKey);
		const row: OrderRow = { order, overdue: !!due?.overdue, status, deadline: due?.text ?? null, label: order.number ? t('seats.orders.number', { number: order.number }) : null };
		return { row, index };
	});
	const active = rows
		.filter((r) => r.row.order.status !== 'done')
		.sort((a, b) => {
			if (a.row.overdue !== b.row.overdue) return a.row.overdue ? -1 : 1;
			if (a.row.overdue) return msOf(a.row.order.deadline) - msOf(b.row.order.deadline) || a.index - b.index;
			return STATUS_RANK[a.row.order.status] - STATUS_RANK[b.row.order.status] || a.index - b.index;
		})
		.map((r) => r.row);
	const done = rows.filter((r) => r.row.order.status === 'done').map((r) => r.row);
	return { active, done, overdue: active.filter((r) => r.overdue).length };
}

/** "prüft: Abnahme-Agent · seit 30 Min."; `long` after 60 minutes (yellow). */
export function reviewWait(e: Pick<QueueEntry, 'reviewer' | 'since'>, ref: Date): { text: string; long: boolean } {
	const who = e.reviewer?.trim() ? t('seats.review.by', { reviewer: e.reviewer.trim() }) : t('seats.review.nobody');
	const since = sinceWords(e.since, ref);
	const age = secondsSince(e.since, ref);
	return { text: since ? `${who} · ${since}` : who, long: age !== null && age * 1000 > REVIEW_LONG_MS };
}
