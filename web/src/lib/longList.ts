/**
 * Long lists draw only what a person can reach soon (card 2ECC9F8C: a project with 1500 cards). The first `PAGE` entries
 * are rendered; more follow as the end comes near. Entries in `keep` (just added) are always rendered.
 */
export const PAGE = 60;
/** A board lane shows about a dozen cards, and a card costs more than a line: several lanes of 60 took over 100 ms to draw. */
export const LANE_PAGE = 30;

export function firstOf<T extends { id: string }>(items: readonly T[], limit: number, keep?: ReadonlySet<string>): T[] {
	if (items.length <= limit) return items as T[];
	return items.filter((item, i) => i < limit || keep?.has(item.id));
}

/** `{@attach nearEnd(more)}` on the element after the list: calls `more` when it gets close to the screen. */
export function nearEnd(more: () => void) {
	return (node: Element) => {
		if (typeof IntersectionObserver === 'undefined') return;
		const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more(), { rootMargin: '600px' });
		observer.observe(node);
		return () => observer.disconnect();
	};
}
