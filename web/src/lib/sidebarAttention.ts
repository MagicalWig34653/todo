import type { CommandSummary } from './api.js';

/** Open questions plus reviews that wait for the person; `blocking` = of those, questions marked blocking (card 24F7DABC). */
export interface Mark {
	count: number;
	blocking: number;
}

type Source = Pick<CommandSummary, 'concerningByProject'> | null | undefined;

/** Mark per project (own project only, like the open-task counts); projects without anything open are left out. */
export function attentionByProject(s: Source): Map<string, Mark> {
	const m = new Map<string, Mark>();
	for (const e of s?.concerningByProject ?? []) {
		const count = e.questions + e.reviews;
		if (count > 0) m.set(e.projectID, { count, blocking: Math.min(e.blocking, count) });
	}
	return m;
}

/** Sum over several projects, e.g. a collapsed parent with its sub-projects. */
export function markOf(m: Map<string, Mark>, ids: Iterable<string>): Mark {
	const out = { count: 0, blocking: 0 };
	for (const id of ids) {
		const x = m.get(id);
		if (x) {
			out.count += x.count;
			out.blocking += x.blocking;
		}
	}
	return out;
}

/** Whole account. */
export const totalMark = (s: Source): Mark => {
	const m = attentionByProject(s);
	return markOf(m, m.keys());
};
