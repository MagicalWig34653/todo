/**
 * Queue of the seats page (card 15E7AF83 part 2, contracts/seats.yaml 1.2.0). Lino's choice A "Rangliste" (0433591A): numbered tiles in the
 * order the Brain hands out seats, the box "Sofort-Platz" above the list, a button on every tile as the way besides dragging.
 * Lino's choice 1BB8EFC2: when the instant slot is taken the button moves the card to the front, but priority 1 stays in front
 * ("Auf Nr. 2 setzen"). The server sorts (rank, wishes); this module only splits, labels and decides the button. Pure and testable.
 */
import type { QueueEntry, QueueWish, Seat, SeatsSnapshot, SharedQueueEntry } from './api.js';
import type { MessageKey } from './i18n/de.js';
import { t } from './i18n/index.js';

export interface Ranked<T = QueueEntry> { number: number; entry: T }
export interface QueueView<T = QueueEntry> { ranked: Ranked<T>[]; stuck: T[]; checking: T[] }
/** free: a start goes to the instant seat; busy: it works (or is blocked); starting: a start was wished and the Brain has not picked it up yet. */
export type SlotState = 'free' | 'busy' | 'starting';
export interface InstantSlot { state: SlotState; seat: Seat | null; starting: QueueEntry | null }
export interface QueueActionInfo { action: QueueWish; label: string; target: number | null }

const numbered = <T>(list: T[]): Ranked<T>[] => list.map((entry, i) => ({ number: i + 1, entry }));

/** Waiting for a seat (numbered, server order, without the one promised to the instant seat), stuck (Lino, test run), finished. */
export function queueView(s: Pick<SeatsSnapshot, 'seats' | 'queue'>): QueueView {
	const queue = s.queue ?? [];
	return {
		ranked: numbered(queue.filter((e) => e.type === 'folge' && e.wish !== 'startNow')),
		stuck: queue.filter((e) => e.type === 'wartet' || e.type === 'rechenlauf'),
		checking: queue.filter((e) => e.type === 'pruefung')
	};
}

export function sharedQueueView(queue: readonly SharedQueueEntry[] | null | undefined): QueueView<SharedQueueEntry> {
	const q = queue ?? [];
	return { ranked: numbered(q.filter((e) => e.type === 'folge')), stuck: q.filter((e) => e.type !== 'folge'), checking: [] };
}

/** "2 warten · 1 hängt fest", "Nichts wartet". */
export function queueCountText(v: Pick<QueueView<unknown>, 'ranked' | 'stuck'>): string {
	const parts: string[] = [];
	if (v.ranked.length) parts.push(v.ranked.length === 1 ? t('seats.queue.countOne') : t('seats.queue.count', { count: v.ranked.length }));
	if (v.stuck.length) parts.push(v.stuck.length === 1 ? t('seats.queue.stuckOne') : t('seats.queue.stuckCount', { count: v.stuck.length }));
	return parts.length ? parts.join(' · ') : t('seats.queue.nothing');
}

/** The instant seat as the Brain reports it; without one the Sofort-Platz is still a target (the Brain decides where it starts). */
/** `byHandTitle`: a card the owner handed to the seat by hand (card 0812C8D9) takes it like running work. */
export function instantSlot(s: Pick<SeatsSnapshot, 'seats' | 'queue'>, byHandTitle?: string): InstantSlot {
	const seat = s.seats.find((x) => x.kind === 'instant') ?? null;
	const starting = (s.queue ?? []).find((e) => e.type === 'folge' && e.wish === 'startNow') ?? null;
	if (starting) return { state: 'starting', seat, starting };
	return { state: byHandTitle || (seat && seat.state !== 'free') ? 'busy' : 'free', seat, starting: null };
}

/** Length of the run of priority-1 entries at the front, without `self`. */
function leadingPriorityOne<T extends { priority?: number | null }>(ranked: Ranked<T>[], self: T): number {
	let n = 0;
	for (const r of ranked) {
		if (r.entry === self) continue;
		if (r.entry.priority !== 1) break;
		n += 1;
	}
	return n;
}

/**
 * Button (and drop) for one numbered tile: "Sofort starten" while the slot is free; otherwise "Auf Nr. 1 setzen", or "Auf Nr. 2 setzen" behind a
 * waiting priority-1 entry (a priority-1 entry itself goes to Nr. 1). An entry already at that place has no button.
 */
export function queueAction<T extends { priority?: number | null }>(r: Ranked<T>, v: Pick<QueueView<T>, 'ranked'>, slot: SlotState): QueueActionInfo | null {
	if (slot === 'free') return { action: 'startNow', label: t('seats.queue.startNow'), target: null };
	const target = r.entry.priority === 1 ? 1 : leadingPriorityOne(v.ranked, r.entry) + 1;
	if (r.number <= target) return null;
	return { action: 'moveFirst', label: t('seats.queue.moveTo', { number: target }), target };
}

/** "7C21D0E4" from the task ID, as on the board. */
export const cardShortID = (taskID: string | null | undefined): string | null => (taskID ? taskID.slice(0, 8).toUpperCase() : null);

/** "Prio 1 · Kubus", "Prio 1 · Vorrang", "Prio 2"; null without a priority. */
export function priorityText(priority: number | null | undefined, label: string | null | undefined): string | null {
	if (priority !== 1 && priority !== 2 && priority !== 3) return null;
	if (priority !== 1) return t('seats.queue.priority', { priority });
	return t('seats.queue.priorityOne', { label: label?.trim() || t('seats.queue.priorityOneDefault') });
}

/** Plain text why the entry waits: the owner's wish, else the Brain's sentence, else a sentence per type (never a raw word). `owner`: member view. */
export function queueReasonText(e: QueueEntry | SharedQueueEntry, number: number | null, owner?: string): string {
	const own = 'id' in e ? e : null;
	if (own?.wish === 'moveFirst' && e.type === 'folge') return number === null || number <= 1 ? t('seats.queue.reason.movedFirst') : t('seats.queue.reason.movedBehind');
	const reason = own?.reason?.trim();
	if (reason) return reason;
	if (e.type === 'folge') return number === null || number <= 1 ? t('seats.queue.reason.next') : t('seats.queue.reason.nth', { number });
	if (e.type === 'wartet') return owner ? t('seats.queue.reason.waitsOn', { owner }) : t('seats.queue.reason.waitsOnYou');
	return t(`seats.queue.reason.${e.type}` as MessageKey);
}

/** Fixed badge word per type (also for members). */
export const queueTypeText = (type: QueueEntry['type']): string => t(`seats.queue.type.${type}` as MessageKey);

const CAUSES: Record<string, MessageKey> = {
	instant_busy: 'seats.queue.error.instantBusy',
	not_found: 'seats.queue.error.notFound',
	not_startable: 'seats.queue.error.notStartable'
};

/** What failed, why, and that the entry keeps its place. `reason` is the server's code; undefined means no answer. */
export function wishErrorText(action: QueueWish, reason: string | undefined): string {
	const cause = reason === undefined ? t('seats.queue.error.noAnswer') : t(CAUSES[reason] ?? 'seats.queue.error.refused');
	return t(action === 'startNow' ? 'seats.queue.error.startNow' : 'seats.queue.error.moveFirst', { cause });
}
