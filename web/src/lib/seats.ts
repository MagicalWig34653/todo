/** Seat overview "Plätze" (contracts/seats.yaml): grouping, counters, age texts and the stale rule. Pure and testable. */
import type { Seat, SeatAmpel, SeatKind, SeatState, SeatsHeader, SeatsSnapshot } from './api.js';
import type { CardRef } from './cardRef.js';
import type { MessageKey } from './i18n/de.js';
import { t } from './i18n/index.js';
import { durationText } from './now.js';

/** The server marks a snapshot older than 15 minutes as stale; an open page applies the same rule between fetches. */
export const STALE_AFTER_MS = 15 * 60 * 1000;
const KIND_ORDER: SeatKind[] = ['claude', 'codex', 'instant'];

export interface SeatGroup { kind: SeatKind; seats: Seat[] }
export interface SeatCounts { running: number; free: number; blocked: number }
export type Tone = 'ok' | 'warn' | 'bad' | 'none';

/** Claude seats, then the Codex seat, then the instant seat; seats stay in the reported order, empty groups are left out. */
export function groupSeats(seats: readonly Seat[]): SeatGroup[] {
	return KIND_ORDER.map((kind) => ({ kind, seats: seats.filter((s) => s.kind === kind) })).filter((g) => g.seats.length > 0);
}

export const groupTitle = (kind: SeatKind, count: number): string => t(`seats.group.${kind}${count === 1 ? 'One' : ''}` as MessageKey);

const hidden = (n: number | null | undefined): number => (typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0);

/** Tiles by state, plus the seats the Brain reported only as a number (`hidden*`), so the summary is right on its own. */
export function seatCounts(seats: readonly Seat[], header: Pick<SeatsHeader, 'hiddenRunning' | 'hiddenFree' | 'hiddenBlocked'> = {}): SeatCounts {
	const c: SeatCounts = { running: hidden(header.hiddenRunning), free: hidden(header.hiddenFree), blocked: hidden(header.hiddenBlocked) };
	for (const s of seats) if (s.state in c) c[s.state] += 1;
	return c;
}
export const summaryText = (c: SeatCounts): string => t('seats.summary', { running: c.running, free: c.free, blocked: c.blocked });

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

export function codexText(h: Pick<SeatsHeader, 'codexUsedPct' | 'codexAllowedPct'>): string | null {
	const parts: string[] = [];
	if (finite(h.codexUsedPct)) parts.push(t('seats.codexUsed', { pct: Math.round(h.codexUsedPct) }));
	if (finite(h.codexAllowedPct)) parts.push(t('seats.codexAllowed', { pct: Math.round(h.codexAllowedPct) }));
	return parts.length ? parts.join(' · ') : null;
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

/** "Lebenszeichen vor 12 Min." (below 30 s: "gerade eben") or ''. */
export function lastSignText(s: Pick<Seat, 'lastSign'>, ref: Date): string {
	const age = secondsSince(s.lastSign, ref);
	if (age === null) return '';
	return age < 30 ? t('now.block.lifeSignNow') : t('now.block.lifeSign', { duration: durationText(age) });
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
export function seatCardRef(s: Pick<Seat, 'card' | 'taskID'>): CardRef | null {
	return s.card && s.taskID ? { type: 'task', id: s.taskID } : null;
}
