/** The hit list under the search field of the sidebar (card 17D0D217). Pure and testable. */
import type { SearchHit } from './api.js';

export const MAX_HITS = 8;

/** Projects first, then tasks, at most `MAX_HITS`; `more` when something was left out or the server has another page. */
export function searchRows(hits: readonly SearchHit[], hasNext: boolean): { rows: SearchHit[]; more: boolean } {
	const sorted = [...hits.filter((h) => h.kind === 'project'), ...hits.filter((h) => h.kind === 'task')];
	return { rows: sorted.slice(0, MAX_HITS), more: hasNext || sorted.length > MAX_HITS };
}

/** Before, match and after of the first place of `word` in `text`, so the match can be set bold. */
export function markParts(text: string, word: string): [string, string, string] {
	const at = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1;
	return at < 0 ? [text, '', ''] : [text.slice(0, at), text.slice(at, at + word.length), text.slice(at + word.length)];
}
