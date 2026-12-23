import type { Page, PlanningTask, Recurrence, Task, TaskStatus } from './api.js';
import { extrasPayload, NO_EXTRAS, type RecurrenceExtras } from './recurrence.js';

/** When a read started and how many own changes had been sent by then. */
export type ReadStamp = { at: number; writes: number };
/** Reads started this close together belong to one round (page opened, live hint). */
const SAME_ROUND_MS = 500;
/** The planning list read at `list` already covers the cards asked for at `cards`: no second read is needed. */
export const sameRound = (list: ReadStamp, cards: ReadStamp): boolean => cards.writes <= list.writes && cards.at - list.at < SAME_ROUND_MS;

export const STATUSES: TaskStatus[] = ['open', 'in_progress', 'in_review', 'done'];
export const PRIORITIES = [0, 1, 2, 3] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO instant -> value for `<input type="datetime-local">` in the browser's local time. */
export function toLocalInput(iso: string | null | undefined): string {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `datetime-local` value (local time) -> ISO instant; empty or invalid input becomes null. */
export function fromLocalInput(value: string): string | null {
	if (!value) return null;
	const d = new Date(value);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Short German date/time for chips; date only when the time is midnight. */
export function formatWhen(iso: string | null | undefined, locale = 'de-DE'): string {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const midnight = d.getHours() === 0 && d.getMinutes() === 0;
	return new Intl.DateTimeFormat(locale, midnight ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

/**
 * Audit timestamps always use Berlin, including seconds and the zone: MEZ (UTC+1) or MESZ (UTC+2) tells the two 02:30 of
 * the autumn clock change apart. The zone name is derived from the offset, not from the browser's zone-name data.
 */
export function formatTimestamp(iso: string | null | undefined, dateOnly = false): string {
	if (!iso) return '';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';
	if (dateOnly) return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium' }).format(date);
	const parts = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'shortOffset' }).formatToParts(date);
	return parts.map((p) => (p.type === 'timeZoneName' ? (p.value === 'GMT+2' ? 'MESZ' : 'MEZ') : p.value)).join('');
}

export function isOverdue(iso: string | null | undefined, done: boolean, now = new Date()): boolean {
	return !!iso && !done && new Date(iso).getTime() < now.getTime();
}

/** Board columns from the four column responses; keeps the server order inside each column. */
export function columns(byStatus: Record<TaskStatus, PlanningTask[]>) {
	return STATUSES.map((status) => ({ status, items: byStatus[status] ?? [] }));
}

/** Follows `nextCursor` until the list is complete (with a hard page cap against server loops). */
export async function collectAll<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>, maxPages = 20): Promise<T[]> {
	const items: T[] = [];
	let cursor: string | null = null;
	for (let i = 0; i < maxPages; i++) {
		const page: Page<T> = await fetchPage(cursor);
		items.push(...page.items);
		if (!page.nextCursor) break;
		cursor = page.nextCursor;
	}
	return items;
}

export function browserTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export type Frequency = 'none' | 'daily' | 'weekly' | 'monthly';

/**
 * Form state (local inputs) -> API recurrence; `none` yields null. `weekdays`, `basis` and `monthDay` are only sent
 * when they are set and fit the frequency, so a rule without them is sent exactly as before.
 */
export function buildRecurrence(
	frequency: Frequency,
	interval: number,
	until: string,
	timeZone = browserTimeZone(),
	extras: RecurrenceExtras = NO_EXTRAS
): Recurrence | null {
	if (frequency === 'none') return null;
	const n = Math.min(1000, Math.max(1, Math.trunc(Number.isFinite(interval) ? interval : 1)));
	return { frequency, interval: n, timeZone, until: fromLocalInput(until), ...extrasPayload(frequency, extras) };
}

/** A recurrence needs a due or planned date (backend: `recurrence_requires_date`). */
export function recurrenceNeedsDate(recurrence: Recurrence | null, due: string, planned: string): boolean {
	return recurrence !== null && !due && !planned;
}

/** Adds a reminder (local input) keeping the list unique and sorted; invalid input is ignored. */
export function addReminder(reminders: string[], local: string): string[] {
	const iso = fromLocalInput(local);
	if (!iso || reminders.includes(iso)) return reminders;
	return [...reminders, iso].sort();
}

export function removeReminder(reminders: string[], iso: string): string[] {
	return reminders.filter((r) => r !== iso);
}

/** Tasks that are not yet in `excluded` and not the task itself, for dependency/milestone pickers. */
export function candidateTasks(all: Task[], selfID: string | null, excluded: Task[]): Task[] {
	const skip = new Set([...excluded.map((x) => x.id), ...(selfID ? [selfID] : [])]);
	return all.filter((x) => !skip.has(x.id));
}

/** Milestone progress: finished vs. all assigned tasks. */
export function milestoneProgress(tasks: Task[]): { done: number; total: number } {
	return { done: tasks.filter((x) => x.status === 'done').length, total: tasks.length };
}

/** Display of the stored priority 0..3 as P1 (high) to P4 (none), the way task apps show it. */
export function priorityTag(priority: number): 'P1' | 'P2' | 'P3' | 'P4' {
	const p = Math.min(3, Math.max(0, Math.round(priority) || 0));
	return `P${4 - p}` as 'P1' | 'P2' | 'P3' | 'P4';
}
/** Tailwind text colour class for a flag of the given stored priority. */
export function priorityTone(priority: number): string {
	return priority >= 3 ? 'text-destructive' : priority === 2 ? 'text-warning' : priority === 1 ? 'text-ui-accent' : 'text-muted-foreground';
}
