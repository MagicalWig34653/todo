/** Number of filled dots of a meter: anything started shows one dot, anything unfinished leaves one open. */
export function filledDots(percent: number, total: number): number {
	if (!(percent > 0)) return 0;
	if (percent >= 100) return total;
	return Math.min(total - 1, Math.max(1, Math.round((percent / 100) * total)));
}
