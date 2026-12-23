/**
 * What this account has already dealt with (card 2ECC9F8C): answered questions and decided reviews. Every answer of the
 * server passes through `withoutHandled`, so an older one (a slow request, a list put together from several requests, the
 * last view of a page) never brings such a card back. Kept until sign-out; "undo" takes a review out again.
 */
const questions = new Set<string>();
const reviews = new Set<string>();
/** Deleted tasks and projects. */
const removed = new Set<string>();
/** The newest state this account saved of a task or project; older copies of it are brought up to date. */
const saved = new Map<string, { id: string; version: number }>();

export function forgetHandled(): void {
	questions.clear();
	reviews.clear();
	removed.clear();
	saved.clear();
}

const path = (url: string) => url.replace(/^\/v1/, '').split('?')[0];

let written = () => {};
/** `listener` runs after every successful write, once what it dealt with is noted. */
export function onWrite(listener: () => void): void {
	written = listener;
}

/** Called after every successful write with what the server returned. */
export function noteWrite(method: string, url: string, sent: unknown, result: unknown): void {
	note(method, url, sent, result);
	written();
}

function note(method: string, url: string, sent: unknown, result: unknown): void {
	const p = path(url);
	const gone = method === 'DELETE' ? /^\/(?:tasks|projects)\/([^/]+)$/.exec(p) : null;
	if (gone) return void removed.add(gone[1]);
	const written = result as { id?: unknown; version?: unknown } | undefined;
	if (/^\/(?:tasks|projects)(?:\/|$)/.test(p) && typeof written?.id === 'string' && typeof written.version === 'number')
		saved.set(written.id, written as { id: string; version: number });
	const id = (result as { id?: unknown } | undefined)?.id;
	let match = /^\/questions\/([^/]+)\/answer$/.exec(p);
	if (match) return void questions.add(match[1]);
	if (/^\/tasks\/[^/]+\/review\/decision$/.test(p) && typeof id === 'string') return void reviews.add(id);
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
	if (e.state === 'pending' && reviews.has(id)) return true;
	// Only entries that offer the question or review: a chat line or an attachment merely refers to it and stays.
	if (e.kind === 'question' && questions.has(e.questionID as string)) return true;
	if (e.kind === 'review' && reviews.has(e.reviewID as string)) return true;
	return (id.startsWith('question:') && questions.has(id.slice(9))) || (id.startsWith('review:') && reviews.has(id.slice(7)));
}

/** A copy without the handled entries; the same object when there is nothing to remove. */
export function withoutHandled<T>(value: T): T {
	if (questions.size + reviews.size + removed.size + saved.size === 0) return value;
	return strip(value) as T;
}

function strip(value: unknown): unknown {
	if (Array.isArray(value)) {
		let changed = false;
		const out: unknown[] = [];
		for (const item of value) {
			if (handled(item)) {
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
	let copy: Record<string, unknown> | null = newer && newer.version > (entry.version as number) ? { ...(value as Record<string, unknown>), ...newer } : null;
	for (const [key, child] of Object.entries(copy ?? value)) {
		const next = strip(child);
		if (next === child) continue;
		copy ??= { ...(value as Record<string, unknown>) };
		copy[key] = next;
		// The counter beside a list follows the list ("Für dich": needsYou and needsYouTotal).
		const total = `${key}Total`;
		if (Array.isArray(child) && typeof copy[total] === 'number') copy[total] = (copy[total] as number) - (child.length - (next as unknown[]).length);
	}
	return copy ?? value;
}
