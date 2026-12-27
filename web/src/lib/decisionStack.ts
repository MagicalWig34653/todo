import type { RoleAsk } from './api.js';
import type { DeletionBundle } from './deletionBundles.js';
import type { ForYouAccessRequest, ForYouActor, ForYouConfirmation, ForYouImage } from './forYou.js';
import type { ReviewVariant } from './reviewVariants.js';

/**
 * The decision stack (card 8D7100AF, contracts/decision-stack.yaml): pure rules both of its places share.
 * "Später" and "Rückgängig" live only in the running view; the server knows nothing about them.
 */
export interface StackRef {
	id: string;
	createdAt?: string | null;
	/** A request of its own that was answered here and only shows its outcome: it does not wait any more. */
	done?: boolean;
	/** For requests with controls of their own: what "Danach" calls them. */
	label?: string;
	project?: string | null;
}

/** How long a decision waits before it is sent to the agents; until then "Rückgängig" simply drops it. */
export const HOLD_MS = 8_000;

/** Newest first (equal times keep the given order: the server sorted with fractions the wire does not carry); postponed cards at the back in the order they were postponed; a card taken back in front of all. */
export function orderStack(entries: readonly StackRef[], later: readonly string[], front: string | null): string[] {
	const newest = [...entries].sort((a, b) => {
		const x = a.createdAt ? Date.parse(a.createdAt) : -Infinity;
		const y = b.createdAt ? Date.parse(b.createdAt) : -Infinity;
		return x === y ? 0 : x > y ? -1 : 1;
	});
	const postponed = new Set(later);
	const ids = newest.map((e) => e.id);
	const ordered = [...ids.filter((id) => !postponed.has(id)), ...later.filter((id) => ids.includes(id))];
	return front && ordered.includes(front) ? [front, ...ordered.filter((id) => id !== front)] : ordered;
}

/** One entry of `GET /v1/decision-stack` (contracts/decision-stack.yaml). */
export interface DecisionItem {
	id: string;
	kind: 'question' | 'review' | 'plan';
	projectID: string;
	projectName: string;
	taskID: string;
	taskTitle: string;
	title: string;
	detail?: string | null;
	recommendation?: string | null;
	options: string[];
	blocking: boolean;
	questionID?: string | null;
	reviewID?: string | null;
	planVersion?: number | null;
	variants?: ReviewVariant[] | null;
	attachmentIDs?: string[] | null;
	images: ForYouImage[];
	actor: ForYouActor;
	createdAt?: string | null;
	waitingAgents: number;
	tapOnly: boolean;
	/** The agent marked the question as a security alarm. */
	alarm?: boolean | null;
	concernsMe: boolean;
	assigneeID?: string | null;
	assigneeName?: string | null;
}
export interface DecisionStackPage {
	generatedAt: string;
	projectID?: string | null;
	total: number;
	items: DecisionItem[];
	/** Sent with a project: the same requests "Für dich" shows, limited to that project. */
	confirmations?: ForYouConfirmation[] | null;
	confirmationBundles?: DeletionBundle[] | null;
	accessRequests?: ForYouAccessRequest[] | null;
	roleAsks?: RoleAsk[] | null;
}

export interface Decidable {
	kind: string;
	tapOnly: boolean;
	options: readonly string[];
	variants?: readonly unknown[] | null;
}

/** The first word is `word` ("Ja", "Ja, gleich", but not "Januar"). */
const starts = (text: string, word: string) => new RegExp(`^\\s*${word}(?![\\p{L}\\p{N}])`, 'iu').test(text);

/**
 * What "Ja" and "Nein" (swipe right and left) stand for, or null when the choices are keys of their own: variants, other
 * answers, plans and everything that may upload, delete or cost.
 */
export function yesNo(item: Decidable): { yes: string; no: string } | null {
	if (item.tapOnly) return null;
	if (item.kind === 'review') return item.variants?.length ? null : { yes: 'accept', no: 'changes' };
	if (item.kind !== 'question' || item.options.length !== 2) return null;
	const [yes, no] = item.options;
	return starts(yes, 'ja') && starts(no, 'nein') ? { yes, no } : null;
}

export const SWIPE_DISTANCE = 90;

export function swipeAction(dx: number, dy: number): 'yes' | 'no' | 'later' | null {
	if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'yes' : 'no';
	return dy >= SWIPE_DISTANCE && dy > Math.abs(dx) ? 'later' : null;
}

export type StackKey = 'yes' | 'no' | 'later' | 'reply' | 'undo' | { choose: number };

/** `inside`: the focus is in the stack. Elsewhere the arrows stay with scrolling. */
export function keyAction(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, inside: boolean): StackKey | null {
	const key = e.key.toLowerCase();
	if (e.altKey) return null;
	if (e.metaKey || e.ctrlKey) return key === 'z' && !e.shiftKey ? 'undo' : null;
	if (key === 'j' || (inside && key === 'arrowright')) return 'yes';
	if (key === 'n' || (inside && key === 'arrowleft')) return 'no';
	if (key === 's' || (inside && key === 'arrowdown')) return 'later';
	if (key === 'a') return 'reply';
	if (key === 'z') return 'undo';
	return /^[1-9]$/.test(key) ? { choose: Number(key) - 1 } : null;
}

/** Decisions that wait before they are sent. `leaving` tells the sender that the page may be gone before it is answered. */
export class DecisionHolds {
	private held = new Map<string, { timer: ReturnType<typeof setTimeout>; send: (leaving: boolean) => unknown }>();

	hold(id: string, send: (leaving: boolean) => unknown, ms: number = HOLD_MS): void {
		this.undo(id);
		const timer = setTimeout(() => {
			this.held.delete(id);
			void send(false);
		}, ms);
		this.held.set(id, { timer, send });
	}

	/** True when the decision was still waiting and is now gone. */
	undo(id: string): boolean {
		const entry = this.held.get(id);
		if (!entry) return false;
		clearTimeout(entry.timer);
		this.held.delete(id);
		return true;
	}

	/** Sends everything that waits, at once. */
	flush(leaving: boolean): void {
		const all = [...this.held.values()];
		this.held.clear();
		for (const entry of all) {
			clearTimeout(entry.timer);
			void entry.send(leaving);
		}
	}
}
