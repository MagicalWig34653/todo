/**
 * Long lists draw only what a person can reach soon (card 2ECC9F8C: a project with 1500 cards). The first `PAGE` entries
 * are rendered; more follow as the end comes near. Entries in `keep` (just added) are always rendered.
 */
/**
 * Small steps keep the longest frame of a throttled phone under the 250 ms limit of e2e/speed.spec.ts: measured 233 to
 * 267 ms with 60 lines per step, 200 to 233 ms with 30. A small gain; 30 still fill more than the screen and the margin.
 */
export const PAGE = 30;
export const LANE_PAGE = PAGE;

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
