/**
 * What this account has already dealt with (card 2ECC9F8C): answered questions and decided reviews. Every answer of the
 * server passes through `withoutHandled`, so an older one (a slow request, a list put together from several requests, the
 * last view of a page) never brings such a card back. Kept until sign-out; "undo" takes a review out again. An answer
 * counts from the moment it is sent and is taken back when the server refuses it. A `$derived` that calls
 * `withoutHandled` runs again on every change, so a page already on screen follows too.
 */
import { SvelteMap } from 'svelte/reactivity';

/** Counts the changes below. A plain signal: also a value first read outside an effect follows later changes. */
const changes = new SvelteMap([['n', 0]]);
let announced = 0;
const announce = () => void changes.set('n', ++announced);
const follow = () => void changes.get('n');
const questions = new Set<string>();
/** The answers this tab sent, so an open card can show them before it is read again. */
const answers = new Map<string, string>();
const reviews = new Set<string>();
/** Tasks whose review decision is on its way: the request names the task, not the review. */
const deciding = new Set<string>();
/** Deleted tasks and projects. */
const removed = new Set<string>();
/** The newest state this account saved of a task or project; older copies of it are brought up to date. */
const saved = new Map<string, { id: string; version: number }>();

export function forgetHandled(): void {
	questions.clear();
	answers.clear();
	reviews.clear();
	deciding.clear();
	removed.clear();
	saved.clear();
	announce();
}

/** Fields the server leaves out when they are empty: in a saved card a missing one means "nobody", "no column". */
const EMPTY = { columnID: null, assigneeID: null, assigneeConnectionID: null, assigneeConnectionName: null };
const complete = <T extends object>(entry: T): T => ('projectID' in entry && 'status' in entry ? { ...EMPTY, ...entry } : entry);
/** An older copy brought up to the newest saved state; the name of the responsible person goes with the person. */
function upToDate<T extends object>(value: T, newer: object): T {
	const next = { ...value, ...newer } as T & { assigneeID?: unknown; assigneeName?: unknown };
	if ('assigneeName' in value && !('assigneeName' in newer) && next.assigneeID !== (value as { assigneeID?: unknown }).assigneeID) next.assigneeName = null;
	return next;
}
/** The newest state this tab knows of a card or project: what it was handed or what the server saved since. */
export function newestSaved<T extends { id: string; version: number }>(value: T): T {
	const newer = saved.get(value.id);
	return newer && newer.version > value.version ? upToDate(value, newer) : value;
}
/** A card read on its own after a conflict: older copies follow it as if it had been saved here. */
export function noteSaved(entry: { id: string; version: number }): void {
	if ((saved.get(entry.id)?.version ?? 0) >= entry.version) return;
	saved.set(entry.id, complete(entry));
	announce();
}

const path = (url: string) => url.replace(/^\/v1/, '').split('?')[0];

let written = () => {};
/** `listener` runs after every successful write, once what it dealt with is noted. */
export function onWrite(listener: () => void): void {
	written = listener;
}

/** The answer sent for a question (also while still on its way), undefined if there is none or it was refused. */
export function sentAnswer(questionID: string): string | undefined {
	follow();
	return answers.get(questionID);
}

/** Called before a write leaves; the returned function takes the mark back when the server refuses. */
export function noteSending(method: string, url: string, sent: unknown): () => void {
	const p = path(url);
	const added: [Set<string>, string][] = [];
	const add = (set: Set<string>, id: string) => {
		if (set.has(id)) return;
		set.add(id);
		added.push([set, id]);
	};
	if (method === 'POST') {
		const answered = /^\/questions\/([^/]+)\/answer$/.exec(p);
		const decided = /^\/tasks\/([^/]+)\/review\/decision$/.exec(p);
		if (answered) {
			add(questions, answered[1]);
			const text = (sent as { answer?: string } | undefined)?.answer;
			if (text !== undefined && added.length) answers.set(answered[1], text);
		}
		if (decided) add(deciding, decided[1]);
		if (p === '/reviews/decisions') for (const id of (sent as { reviewIDs?: string[] } | undefined)?.reviewIDs ?? []) add(reviews, id);
	}
	if (added.length) announce();
	return () => {
		for (const [set, id] of added) {
			set.delete(id);
			if (set === questions) answers.delete(id);
		}
		if (added.length) announce();
	};
}

/** Called after every successful write with what the server returned. */
export function noteWrite(method: string, url: string, sent: unknown, result: unknown): void {
	note(method, url, sent, result);
	announce();
	written();
}

function note(method: string, url: string, sent: unknown, result: unknown): void {
	const p = path(url);
	const gone = method === 'DELETE' ? /^\/(?:tasks|projects)\/([^/]+)$/.exec(p) : null;
	if (gone) return void removed.add(gone[1]);
	const written = result as { id?: unknown; version?: unknown } | undefined;
	if (/^\/(?:tasks|projects)(?:\/|$)/.test(p) && typeof written?.id === 'string' && typeof written.version === 'number')
		saved.set(written.id, complete(written as { id: string; version: number }));
	const id = (result as { id?: unknown } | undefined)?.id;
	let match = /^\/questions\/([^/]+)\/answer$/.exec(p);
	if (match) return void questions.add(match[1]);
	match = /^\/tasks\/([^/]+)\/review\/decision$/.exec(p);
	if (match) {
		// From here on the review's own id covers it; a later review of the same task is a new one.
		deciding.delete(match[1]);
		if (typeof id === 'string') reviews.add(id);
		return;
	}
	if (/^\/tasks\/[^/]+\/review\/undo$/.test(p) && typeof id === 'string') return void reviews.delete(id);
	if (p === '/reviews/decisions') for (const r of (sent as { reviewIDs?: string[] } | undefined)?.reviewIDs ?? []) reviews.add(r);
}

type Entry = { id?: unknown; kind?: unknown; version?: unknown; state?: unknown; questionID?: unknown; reviewID?: unknown; taskID?: unknown; task?: { id?: unknown } };

/** Whether a list entry still offers something that was dealt with. */
function handled(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;
	const e = value as Entry;
	const id = typeof e.id === 'string' ? e.id : '';
	if (removed.has(id) || removed.has(e.taskID as string) || removed.has(e.task?.id as string)) return true;
	if (e.state === 'open' && questions.has(id)) return true;
	if (e.state === 'pending' && (reviews.has(id) || deciding.has(e.taskID as string))) return true;
	// Only entries that offer the question or review: a chat line or an attachment merely refers to it and stays.
	if (e.kind === 'question' && questions.has(e.questionID as string)) return true;
	if (e.kind === 'review' && (reviews.has(e.reviewID as string) || (e.reviewID !== undefined && deciding.has(e.taskID as string)))) return true;
	return (id.startsWith('question:') && questions.has(id.slice(9))) || (id.startsWith('review:') && reviews.has(id.slice(7)));
}

/** Lists of "Jetzt" whose entries carry neither a state nor a question or review id of their own: the name says what they are. */
function handledIn(list: string, value: unknown): boolean {
	const e = (value ?? {}) as Entry;
	const answered = questions.has(e.id as string);
	const decided = reviews.has(e.id as string) || deciding.has(e.taskID as string);
	// `questions` also holds the history of a card (with a state, kept); without a state it is the short form on a board card.
	if (list === 'openQuestions' || (list === 'questions' && !('state' in e))) return answered;
	if (list === 'pendingReviews') return decided;
	if (list === 'waiting') return (e.kind === 'question' && answered) || (e.kind === 'review' && decided);
	return false;
}

/** A copy without the handled entries; the same object when there is nothing to remove. */
export function withoutHandled<T>(value: T): T {
	follow();
	if (questions.size + reviews.size + deciding.size + removed.size + saved.size === 0) return value;
	return strip(value) as T;
}

function strip(value: unknown, list = ''): unknown {
	if (Array.isArray(value)) {
		let changed = false;
		const out: unknown[] = [];
		for (const item of value) {
			if (handled(item) || handledIn(list, item)) {
				changed = true;
				continue;
			}
			const next = strip(item);
			changed ||= next !== item;
			out.push(next);
		}
		return changed ? out : value;
	}
	if (!value || typeof value !== 'object') return value;
	const entry = value as Entry;
	const newer = typeof entry.id === 'string' && typeof entry.version === 'number' ? saved.get(entry.id) : undefined;
	let copy: Record<string, unknown> | null = newer && newer.version > (entry.version as number) ? upToDate(value as Record<string, unknown>, newer) : null;
	for (const [key, child] of Object.entries(copy ?? value)) {
		const next = strip(child, key);
		if (next === child) continue;
		copy ??= { ...(value as Record<string, unknown>) };
		copy[key] = next;
		// The counter beside a list follows the list ("Für dich": needsYou and needsYouTotal).
		const total = `${key}Total`;
		if (!Array.isArray(child)) continue;
		const gone = child.length - (next as unknown[]).length;
		if (typeof copy[total] === 'number') copy[total] = (copy[total] as number) - gone;
		if (key === 'questions' && typeof copy.openQuestionCount === 'number') copy.openQuestionCount -= gone;
		const counts = copy.counts as { waiting?: unknown } | undefined;
		if (key === 'waiting' && typeof counts?.waiting === 'number') copy.counts = { ...counts, waiting: counts.waiting - gone };
	}
	const card = (copy ?? value) as { pendingReview?: { id?: string } | null; task?: { id?: string } };
	if (card.pendingReview && (reviews.has(card.pendingReview.id ?? '') || deciding.has(card.task?.id ?? ''))) return { ...card, pendingReview: null };
	return copy ?? value;
}
