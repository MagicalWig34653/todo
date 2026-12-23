/**
 * Long lists draw only what a person can reach soon (card 2ECC9F8C: a project with 1500 cards). The first `PAGE` entries
 * are rendered; more follow as the end comes near. Entries in `keep` (just added) are always rendered.
 */
/**
 * Small enough that drawing the next step is no visible stall: 60 lines at once took a throttled phone 233 to 267 ms in one
 * frame, and several board lanes of 60 took over 100 ms. 30 still fill more than the screen and the margin ahead of it.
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
