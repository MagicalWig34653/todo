/**
 * Card 05B87E9E: free text typed on a review is meant as a change request. While the field that belongs to the review holds
 * text, nothing may accept it (accepting would drop the text or send it as an acceptance note). Pure, no DOM. This only guards
 * the interface; the server's rules are unchanged (it still takes a note with an acceptance).
 */
import type { ForYouAction } from './forYou.js';

/** Greyed out look of a locked accept button (a faded accent colour would still read as the main action). */
export const LOCKED_BUTTON = 'border-border bg-muted text-muted-foreground shadow-none! disabled:opacity-100 dark:bg-muted';

export const hasReviewText = (note: string | null | undefined): boolean => !!note?.trim();

/** True when this decision must not be sent: accepting while there is text. */
export function decisionLocked(decision: 'accept' | 'request_changes' | 'changes_requested', note: string | null | undefined): boolean {
	return decision === 'accept' && hasReviewText(note);
}

/** The accept action of a "Für dich" entry; questions and plans are never affected. */
export function isReviewAccept(kind: string, action: Pick<ForYouAction, 'key' | 'body'>): boolean {
	return kind === 'review' && (action.key === 'accept' || action.body?.decision === 'accept');
}

/** Why the bulk "Annehmen" is locked: the shared note, or the own field of a selected review (`withText`, by review ID). */
export function bulkAcceptLock(shared: string, selected: ReadonlySet<string>, withText: Readonly<Record<string, boolean>>): 'shared' | 'row' | null {
	if (hasReviewText(shared)) return 'shared';
	return [...selected].some((id) => withText[id]) ? 'row' : null;
}
