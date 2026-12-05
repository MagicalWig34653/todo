/**
 * Seats page as a situation picture (card 42EBA1D0, card 382D5679; contracts/seats.yaml 1.3.0): verdict per seat, the four head numbers,
 * whom a seat waits for, the free seats despite ready cards, Lino's orders to the Brain and how long a check takes. Pure and testable.
 */
import type { BrainOrder, QueueEntry, Seat, SeatsHeader, SeatVerdict, SeatVerdictKind, SeatWaitingFor } from './api.js';
import type { CardRef } from './cardRef.js';
import type { MessageKey } from './i18n/de.js';
import { t } from './i18n/index.js';
import { durationText } from './now.js';
import { deadlineInfo } from './seats.js';

/** ok green (arbeitet), wait blue (wartet berechtigt), warn orange (wartet grundlos), bad red (hängt). */
export type VerdictTone = 'ok' | 'wait' | 'warn' | 'bad';
export interface VerdictInfo { kind: SeatVerdictKind; text: string; tone: VerdictTone }
/** One number per seat; `unknown`: busy seats the Brain gives no verdict for (no tile, or a tile without verdict). Blocked seats are not counted. */
/** `unknown`: busy tiles without a verdict; `hidden`: busy seats the Brain reports only as a number (`hiddenRunning`, no tile). */
export interface SituationCounts { working: number; waiting: number; stuck: number; free: number; unknown: number; hidden: number }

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

/** What a verdict needs; own seats and a member's shared seat of a readable project (1.5.0) both have it. */
type VerdictSeat = Pick<Seat, 'state' | 'since' | 'lastSign'> & { verdict?: SeatVerdict | null; waitingFor?: SeatWaitingFor | null };

/** The verdict word of a busy seat; a seat that only reports `waitingFor` waits with reason. Null without a verdict (the tile then shows "belegt"). */
export function seatVerdictInfo(s: VerdictSeat, ref: Date): VerdictInfo | null {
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

const whole = (n: number | null | undefined) => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);

/**
 * Counts seats, each once, so the head adds up to the seat line (busy + free) and to the tiles (Abnahme R2 N1). "wartet grundlos" counts as
 * stuck (it is not a justified wait). `header.verdicts` is not used: tools/seats.py counts jobs there (25 + 14 for 23 busy seats).
 * A busy tile without verdict is "ohne Einschätzung" once the report carries verdicts at all (a report without any verdict, from an older
 * reporter, counts it as working). The Brain's hidden busy seats (`hiddenRunning`) are in no cell but named "ohne Kachel" (Abnahme R3 N1):
 * they have no tile to look at, and the Brain did judge them, only Todolino gets no seat for them.
 */
export function situationCounts(seats: readonly Seat[], header: Partial<SeatsHeader> = {}): SituationCounts {
	const judged = seats.some((s) => busy(s) && (s.verdict || s.waitingFor));
	const c: SituationCounts = { working: 0, waiting: 0, stuck: 0, free: whole(header.hiddenFree), unknown: 0, hidden: whole(header.hiddenRunning) };
	for (const s of seats) {
		// A card handed over by hand that has not started is none of the four (the summary line counts it as "vergeben").
		if ((s as { assigned?: boolean }).assigned) continue;
		if (s.state === 'free') c.free += 1;
		if (!busy(s)) continue;
		const kind = s.verdict?.kind ?? (s.waitingFor ? 'waiting' : judged ? null : 'working');
		if (kind === 'working') c.working += 1;
		else if (kind === 'waiting') c.waiting += 1;
		else if (kind === null) c.unknown += 1;
		else c.stuck += 1;
	}
	return c;
}

/** The parts after the seat line ("19 davon ohne Kachel", "2 ohne Einschätzung") and the muted sentence that explains them (Abnahme R3 N1). */
export function situationLine(c: Pick<SituationCounts, 'unknown' | 'hidden'>): { parts: string[]; note: string } {
	const parts: string[] = [];
	if (c.hidden > 0) parts.push(t('seats.situation.hiddenPart', { count: c.hidden }));
	if (c.unknown > 0) parts.push(t('seats.situation.unknownPart', { count: c.unknown }));
	const rule = t('seats.situation.rule');
	if (c.hidden <= 0) return { parts, note: rule };
	return { parts, note: `${t(c.hidden === 1 ? 'seats.situation.hiddenNoteOne' : 'seats.situation.hiddenNote', { count: c.hidden })} ${rule}` };
}

/** An order's question: its text, or for a bare reference the server could not resolve ("Frage 7F3A2B1C-0D7": answered or not readable) a
 * sentence instead of the code (Abnahme R3 N6). `gone` drops the "Das Brain fragt:" label. */
export function orderQuestion(o: Pick<BrainOrder, 'question' | 'questionID'>): { text: string; gone: boolean } | null {
	const q = o.question?.trim();
	if (!q) return null;
	if (!o.questionID && /^Frage [0-9A-F]{8}(-[0-9A-F]{1,4})?$/i.test(q)) return { text: t('seats.orders.questionGone'), gone: true };
	return { text: q, gone: false };
}

/** Parts of the Brain's note that count again with another rule (jobs, signs of work) or repeat the red line; the head says it per seat. */
const NOTE_DUPLICATES = [/^arbeitet \d+, wartet \d+, hängt \d+, frei \d+$/, /^\d+ (Platz|Plätze) frei trotz bereiter Arbeit$/, /^Belegt \d+, \d+ arbeite[nt]\b/];
/** The Brain's note without those parts (Abnahme R2 N1); the rest in its order. Agreed with the orchestrator side to drop them there too. */
export function brainNote(note: string | null | undefined): string {
	return (note ?? '')
		.split(' · ')
		.map((part) => part.trim())
		.filter((part) => part && !NOTE_DUPLICATES.some((re) => re.test(part)))
		.join(' · ');
}

/** "gerade:" line (Lino 4.12. 14:25): the activity, else the Brain's job sentence (tools/seats.py writes it there); `job` only beside an activity. */
export function seatNow(s: Pick<Seat, 'state' | 'activity' | 'job'>): { now: string; job: string } {
	if (!busy(s)) return { now: '', job: '' };
	const activity = s.activity?.trim() ?? '';
	const job = s.job?.trim() ?? '';
	return activity ? { now: activity, job } : { now: job, job: '' };
}

export interface HistoryStep { time: string; text: string }
/** "22:41 CI grün" → time and step; oldest first, the last five. */
export function historySteps(history: readonly string[] | null | undefined): HistoryStep[] {
	return (history ?? [])
		.map((line) => line.trim())
		.filter(Boolean)
		.slice(-5)
		.map((line) => {
			const m = /^(\d{1,2}:\d{2})\s+(.+)$/.exec(line);
			return m ? { time: m[1]!, text: m[2]! } : { time: '', text: line };
		});
}

/** The Brain repeats its verdict as a tag ("wartet: Rechenlauf", "hängt seit 21:40"); beside the verdict badge that would stand twice. */
const VERDICT_TAG = /^(arbeitet|wartet grundlos|wartet:.*|hängt( seit .*)?)$/i;
export function visibleTags(tags: readonly string[] | null | undefined, hasVerdict: boolean): string[] {
	return (tags ?? []).map((x) => x.trim()).filter((x) => x && !(hasVerdict && VERDICT_TAG.test(x)));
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

/** The red head line; null when no seat lies idle. Without `idleWithWork` the Brain's `verdicts.freeDespiteReadyWork` says it (tools/seats.py). */
export function idleWithWorkText(h: Pick<SeatsHeader, 'idleWithWork' | 'verdicts'> | null | undefined): string | null {
	const i = h?.idleWithWork;
	if (!i) {
		const n = whole(h?.verdicts?.freeDespiteReadyWork);
		return n > 0 ? t('seats.idle.noReason', { seats: n === 1 ? t('seats.idle.seatOne') : t('seats.idle.seats', { count: n }) }) : null;
	}
	if (i.free <= 0) return null;
	const seats = i.free === 1 ? t('seats.idle.seatOne') : t('seats.idle.seats', { count: i.free });
	const cards = i.ready === 1 ? t('seats.idle.cardOne') : t('seats.idle.cards', { count: i.ready });
	const reason = i.reason?.trim();
	return reason ? t('seats.idle.text', { seats, cards, reason }) : t('seats.idle.textNoReason', { seats, cards });
}

export interface OrderRow { order: BrainOrder; overdue: boolean; status: string; deadline: string | null; label: string | null }
export interface OrdersView { active: OrderRow[]; done: OrderRow[]; overdue: number }

const STATUS_RANK = { question: 0, open: 1, assigned: 2, done: 3 } as const;
/** "Nr. 7", else a short id like "L-3b04" (Lino's order book); a long id (UUID) is no label. */
const orderLabel = (o: BrainOrder): string | null => (o.number ? t('seats.orders.number', { number: o.number }) : o.id.length <= 12 ? o.id : null);

/** Overdue first (oldest deadline on top), then questions to the person, open, assigned; done ones apart. Ties keep the reported order. */
export function ordersView(orders: readonly BrainOrder[] | null | undefined, ref: Date): OrdersView {
	const rows = (orders ?? []).map((order, index) => {
		const due = order.status === 'done' ? null : deadlineInfo(order, ref);
		const status =
			order.status === 'assigned' && order.job?.trim() ? t('seats.orders.status.assignedTo', { job: order.job.trim() }) : t(`seats.orders.status.${order.status}` as MessageKey);
		const row: OrderRow = { order, overdue: !!due?.overdue, status, deadline: due?.text ?? null, label: orderLabel(order) };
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
