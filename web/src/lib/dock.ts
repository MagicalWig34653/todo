/**
 * Phone bar while the page scrolls: down folds it into one row, up (or the top of the page) opens it again. Small movements
 * and the rubber band at the end of the page change nothing.
 */
const STEP = 8;
const TOP = 24;

export function dockFolded(folded: boolean, from: number, to: number, end: number): boolean {
	if (to <= TOP) return false;
	if (to > end || from > end) return folded;
	if (to - from > STEP) return true;
	if (from - to > STEP) return false;
	return folded;
}
