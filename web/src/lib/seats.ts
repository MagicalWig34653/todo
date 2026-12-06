/** Seat overview "Plätze" (contracts/seats.yaml): grouping, counters, age texts and the stale rule. Pure and testable. */
import type {
	SearchHit, Seat, SeatAmpel, SeatInstant, SeatBlockCategory, SeatKind, SeatState, SeatsHeader, SeatsResponse, SeatsSnapshot, SeatsTeamVisibility, SharedSeat, SharedSeats
} from './api.js';
import type { ApiError } from './api.js';
import type { CardRef } from './cardRef.js';
import type { MessageKey } from './i18n/de.js';
import { t } from './i18n/index.js';
import { durationText } from './now.js';

/** The server marks a snapshot older than 15 minutes as stale; an open page applies the same rule between fetches. */
export const STALE_AFTER_MS = 15 * 60 * 1000;
const KIND_ORDER: SeatKind[] = ['claude', 'codex', 'instant'];

/** An own seat or one a team member shares (filtered by the server). */
export type AnySeat = Seat | SharedSeat;
export interface SeatGroup<T extends AnySeat = Seat> { kind: SeatKind; seats: T[] }
/** `hiddenRunning`: of `running`, the seats without tile (only in a member's counts, see sharedSeatCounts). */
export interface SeatCounts { running: number; free: number; blocked: number; assigned?: number; hiddenRunning?: number }
export type Tone = 'ok' | 'warn' | 'bad' | 'none';

/** Claude seats, then the Codex seat, then the instant seat; seats stay in the reported order, empty groups are left out. */
export function groupSeats<T extends AnySeat>(seats: readonly T[]): SeatGroup<T>[] {
	return KIND_ORDER.map((kind) => ({ kind, seats: seats.filter((s) => s.kind === kind) })).filter((g) => g.seats.length > 0);
}

/** An own seat; `assigned` marks the instant seat with a card handed to it by hand that has not started: neither free nor taken by work. */
export type OwnSeat = Seat & { assigned?: boolean };

/** The person's own instant seat has one name in every state; the other seats are known by their id. */
export const seatName = (s: Pick<Seat, 'id' | 'kind' | 'state'>): string => (s.kind === 'instant' ? t('seats.instant.name') : s.id);

/**
 * The own seats including the instant seat: it is always offered once seats are reported, even if the report has none.
 * With a card handed over it is marked `assigned` and counted as such; a blocked one stays blocked.
 */
export function withInstant(seats: readonly Seat[], assignment: SeatInstant | null): OwnSeat[] {
	if (seats.length === 0 && !assignment) return [];
	const all: OwnSeat[] = seats.some((s) => s.kind === 'instant') ? [...seats] : [...seats, { id: 'sofort', kind: 'instant', state: 'free' }];
	if (!assignment) return all;
	const at = all.findIndex((s) => s.kind === 'instant' && s.state !== 'running');
	if (at >= 0) all[at] = { ...all[at], assigned: true };
	return all;
}

/** Open cards among the search hits; the picker offers the first eight. */
export const pickableHits = (hits: readonly SearchHit[]): SearchHit[] => hits.filter((h) => h.kind === 'task' && !!h.task && h.task.status !== 'done');

/** One message per refusal, naming the card that was chosen (without a title: taking it back failed). */
export function instantErrorText(e: Pick<ApiError, 'status' | 'reason'> | null, title?: string): string {
	if (e?.reason === 'instant_busy') return t('seats.instant.error.busy');
	if (!title) return t('seats.instant.error.withdraw');
	const key = e?.reason === 'task_done' ? 'done' : e?.status === 403 ? 'readOnly' : e?.status === 404 ? 'gone' : 'other';
	return t(`seats.instant.error.${key}`, { title });
}

export const groupTitle = (kind: SeatKind, count: number): string => t(`seats.group.${kind}${count === 1 ? 'One' : ''}` as MessageKey);

const hidden = (n: number | null | undefined): number => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);

/** Counts every seat shown, the instant seat included, so the line matches the tiles (Abnahme R2, H1), plus the seats the Brain
 * reported only as a number (`hidden*`, card 15E7AF83). Members never receive the instant seat. */
export function seatCounts(seats: readonly AnySeat[], header: Pick<SeatsHeader, 'hiddenRunning' | 'hiddenFree' | 'hiddenBlocked'> = {}): SeatCounts {
	const c: SeatCounts = { running: hidden(header.hiddenRunning), free: hidden(header.hiddenFree), blocked: hidden(header.hiddenBlocked) };
	for (const s of seats) {
		if ((s as OwnSeat).assigned && s.state !== 'blocked') c.assigned = (c.assigned ?? 0) + 1;
		else if (s.state in c) c[s.state] += 1;
	}
	return c;
}
/** A member's counts (Abnahme f-4db85d4a R4 A1): the shared tiles plus the seats the owner's Brain reports only as a number, so the line
 * matches the owner's; the server sends those as numbers only. */
export function sharedSeatCounts(b: Pick<SharedSeats, 'seats' | 'counts'>): SeatCounts {
	return { ...seatCounts(b.seats, b.counts), hiddenRunning: hidden(b.counts.hiddenRunning) };
}
/** "2 von 5 Plätzen frei · 2 belegt · 1 gesperrt": the total is the number of seats shown, and the parts add up to it (Abnahme f-4db85d4a R3 N1;
 * card 15E7AF83 had left the blocked ones out, their tiles still say why). Same line for the owner and for members. */
export function summaryText(c: SeatCounts): string {
	const total = c.running + c.free + c.blocked + (c.assigned ?? 0);
	const parts = [t(total === 1 ? 'seats.summaryOne' : 'seats.summary', { total, running: c.running, free: c.free, blocked: c.blocked })];
	if (c.blocked > 0) parts.push(t('seats.summaryBlocked', { blocked: c.blocked }));
	if (c.assigned) parts.push(t('seats.summaryAssigned', { assigned: c.assigned }));
	return parts.join(' · ');
}

const isShared = (s: AnySeat): s is SharedSeat => 'otherProject' in s;

/** One of the five fixed words (ADR 0049, P2); null without a category. */
export const blockCategoryText = (c: SeatBlockCategory | null | undefined): string | null => (c ? t(`seats.blockCategory.${c}` as MessageKey) : null);

/** "Grund: Wochenziel": shared seats carry the fixed word, own seats the Brain's text. */
export function seatBlockedText(s: AnySeat): string {
	const reason = isShared(s) ? blockCategoryText(s.blockCategory) : s.blockReason?.trim();
	return reason ? t('seats.blockedText', { reason }) : t('seats.blockedNoReason');
}

/** A busy shared seat in a project the reader may not read: no name, no card, no times. */
export const seatShowsOtherProject = (s: AnySeat): boolean => isShared(s) && s.otherProject && s.state === 'running';

export const otherProjectHint = (owner: string): string => t('seats.otherProjectHint', { owner });
export const sharedTitle = (b: Pick<SharedSeats, 'ownerName'>): string => t('seats.shared.title', { owner: b.ownerName });
export const sharedIntroText = (b: Pick<SharedSeats, 'ownerName' | 'teamName'>): string =>
	t('seats.shared.intro', { owner: b.ownerName, team: t('seats.team', { name: b.teamName }) });
export const ownerOnlyText = (owner: string): string => t('seats.shared.ownerOnly', { owner });
/** Member wording without "Brain" (Abnahme R1, M3). */
export const sharedStaleText = (owner: string): string => t('seats.shared.staleNote', { owner });
export const sharedNoSeatsText = (owner: string): string => t('seats.shared.noSeats', { owner });

/** "Team LAB (3 Mitglieder)" or "(1 Mitglied)". */
export const teamLabel = (name: string, members: number): string =>
	members === 1 ? t('seats.teamMembersOne', { name }) : t('seats.teamMembers', { name, count: members });

/** The owner's line "Sichtbar für: …"; null when the account has no team (the line is left out). */
export function visibleToText(list: readonly SeatsTeamVisibility[] | null | undefined): string | null {
	if (!list?.length) return null;
	const teams = list.filter((v) => v.visible).map((v) => teamLabel(v.teamName, v.memberCount));
	return teams.length ? t('seats.visibleTo', { teams: teams.join(', ') }) : t('seats.visibleToNone');
}

/**
 * What the page shows: own seats on top; without own seats the first shared block takes the page head (`primary`),
 * every further shared block is a section of its own. `empty` when there is nothing at all (also old servers without `shared`).
 */
export function seatsLayout(data: Pick<SeatsResponse, 'snapshot' | 'shared'>): {
	own: SeatsSnapshot | null; primary: SharedSeats | null; sections: SharedSeats[]; empty: boolean;
} {
	const own = data.snapshot ?? null;
	const shared = data.shared ?? [];
	const primary = own ? null : (shared[0] ?? null);
	return { own, primary, sections: own ? [...shared] : shared.slice(1), empty: !own && shared.length === 0 };
}

/** Text first; the tone only adds colour. */
export function seatStateInfo(state: SeatState): { text: string; tone: Tone } {
	return { text: t(`seats.state.${state}` as MessageKey), tone: state === 'running' ? 'ok' : state === 'blocked' ? 'warn' : 'none' };
}

export function ampelInfo(ampel: SeatAmpel | null | undefined): { text: string; tone: Tone } {
	if (ampel === 'gruen') return { text: t('seats.ampel.gruen'), tone: 'ok' };
	if (ampel === 'gelb') return { text: t('seats.ampel.gelb'), tone: 'warn' };
	if (ampel === 'rot') return { text: t('seats.ampel.rot'), tone: 'bad' };
	return { text: t('seats.ampel.none'), tone: 'none' };
}

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const accountFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

/** "1,52 Konten"; null when the Brain did not report it. */
export function freeForBrainText(n: number | null | undefined): string | null {
	if (!finite(n)) return null;
	return n === 1 ? t('seats.accountsOne') : t('seats.accounts', { count: accountFormat.format(n) });
}

/** The same share as two lines for the header tile: one line wrapped at random in the 4-column grid at 1280 px. */
export function codexLines(h: Pick<SeatsHeader, 'codexUsedPct' | 'codexAllowedPct'>): { main: string; sub: string | null } | null {
	const used = finite(h.codexUsedPct) ? t('seats.codexUsed', { pct: Math.round(h.codexUsedPct) }) : null;
	const allowed = finite(h.codexAllowedPct) ? t('seats.codexAllowed', { pct: Math.round(h.codexAllowedPct) }) : null;
	if (used) return { main: used, sub: allowed };
	return allowed ? { main: allowed, sub: null } : null;
}

const dateTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const msOf = (iso: string | null | undefined): number => (iso ? new Date(iso).getTime() : NaN);

export function nextResetText(iso: string | null | undefined, ref: Date): string | null {
	const ms = msOf(iso);
	if (Number.isNaN(ms)) return null;
	const date = dateTime.format(new Date(ms));
	return ms <= ref.getTime() ? t('seats.resetDue', { date }) : t('seats.resetIn', { date, duration: durationText((ms - ref.getTime()) / 1000) });
}

const secondsSince = (iso: string | null | undefined, ref: Date): number | null => {
	const ms = msOf(iso);
	return Number.isNaN(ms) ? null : Math.max(0, (ref.getTime() - ms) / 1000);
};

/** "seit 20 Min." or ''. */
export function sinceText(s: Pick<Seat, 'since'>, ref: Date): string {
	const age = secondsSince(s.since, ref);
	return age === null ? '' : t('now.block.since', { duration: durationText(age) });
}

const clock = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayClock = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** "zuletzt aktiv 14:16" (another day: "zuletzt aktiv 03.12., 14:16") or ''. A clock time, not "vor 30 Min." (Lino 4.12. 14:25). */
export function lastSignText(s: Pick<Seat, 'lastSign'>, ref: Date): string {
	const ms = msOf(s.lastSign);
	if (Number.isNaN(ms)) return '';
	const at = new Date(ms);
	return t('seats.lastActive', { time: at.toDateString() === ref.toDateString() ? clock.format(at) : dayClock.format(at) });
}

/** "Frist 03.12., 10:30" or "Überfällig seit 2 Std."; null without a valid deadline. */
export function deadlineInfo(s: Pick<Seat, 'deadline'>, ref: Date): { text: string; overdue: boolean } | null {
	const ms = msOf(s.deadline);
	if (Number.isNaN(ms)) return null;
	if (ms < ref.getTime()) return { overdue: true, text: t('now.block.overdue', { duration: durationText((ref.getTime() - ms) / 1000) }) };
	return { overdue: false, text: t('now.block.due', { date: dateTime.format(new Date(ms)) }) };
}

/** "Letzte Meldung vor 7 Min." (below 30 s: "gerade eben"). */
export function lastReportText(updatedAt: string, ref: Date): string {
	const age = secondsSince(updatedAt, ref);
	if (age === null) return '';
	return age < 30 ? t('seats.lastReportNow') : t('seats.lastReport', { duration: durationText(age) });
}

export function isStale(snapshot: Pick<SeatsSnapshot, 'stale' | 'updatedAt'>, ref: Date): boolean {
	if (snapshot.stale) return true;
	const ms = msOf(snapshot.updatedAt);
	return !Number.isNaN(ms) && ref.getTime() - ms > STALE_AFTER_MS;
}

export const seatsView = (snapshot: SeatsSnapshot | null, ref: Date): 'empty' | 'fresh' | 'stale' =>
	!snapshot ? 'empty' : isStale(snapshot, ref) ? 'stale' : 'fresh';

/** The card dialog loads the task and its project from the task ID. */
export function seatCardRef(s: Pick<AnySeat, 'card' | 'taskID'>): CardRef | null {
	return s.card && s.taskID ? { type: 'task', id: s.taskID } : null;
}
