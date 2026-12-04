import type { CommandSummary } from './api.js';

/**
 * Open questions plus reviews that wait for the person (card 24F7DABC); `blocking` = of those, questions marked blocking,
 * `reviews` = of those, reviews (they never block).
 */
export interface Mark {
	count: number;
	blocking: number;
	reviews: number;
}

type Source = Pick<CommandSummary, 'concerningByProject'> | null | undefined;

/** Mark per project (own project only, like the open-task counts); projects without anything open are left out. */
export function attentionByProject(s: Source): Map<string, Mark> {
	const m = new Map<string, Mark>();
	for (const e of s?.concerningByProject ?? []) {
		const count = e.questions + e.reviews;
		if (count > 0) m.set(e.projectID, { count, blocking: Math.min(e.blocking, count), reviews: e.reviews });
	}
	return m;
}

/** Sum over several projects, e.g. a collapsed parent with its sub-projects. */
export function markOf(m: Map<string, Mark>, ids: Iterable<string>): Mark {
	const out = { count: 0, blocking: 0, reviews: 0 };
	for (const id of ids) {
		const x = m.get(id);
		if (x) {
			out.count += x.count;
			out.blocking += x.blocking;
			out.reviews += x.reviews;
		}
	}
	return out;
}

/** Whole account. */
export const totalMark = (s: Source): Mark => {
	const m = attentionByProject(s);
	return markOf(m, m.keys());
};

/**
 * What the mark shows: a red part with the blocking ones and a quiet part with the rest, so a red number never stands for
 * more than what blocks (acceptance round 1). The quiet icon says what waits: questions, reviews or both.
 */
export function markParts(m: Mark): { blocking: number; open: number; icon: 'question' | 'review' | 'mixed' } {
	const open = Math.max(0, m.count - m.blocking);
	const reviews = Math.min(m.reviews, open);
	return { blocking: m.blocking, open, icon: reviews === 0 ? 'question' : reviews === open ? 'review' : 'mixed' };
}

/**
 * Number as a mark shows it: above `max` it reads "max+" so a mark keeps its width (acceptance round 4, "viele"). The words
 * for screen readers and the tooltip keep the exact number.
 */
export const capCount = (n: number, max: number) => (n > max ? `${max}+` : String(n));
