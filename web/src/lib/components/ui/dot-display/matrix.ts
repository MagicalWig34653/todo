import { filledDots } from '../../../dotMeter.js';

/** Geometry and movement of the dot screen (values of the approved motion draft, docs/GESTALTUNG.md). */

export const ROWS = 11;
export const SPACING = 12.5;
/** Dots near the pointer grow within this distance. */
export const REACH = 46;

/** One value per column: the series is stretched over the width and, if too tall, scaled into the rows. */
export function columnValues(series: number[], columns: number, rows = ROWS): number[] {
	const top = Math.max(0, ...series);
	const scale = top > rows ? rows / top : 1;
	return Array.from({ length: columns }, (_, i) => {
		// Fewer columns than entries: a column stands for several of them and shows the highest, so none disappears.
		const from = Math.floor((i * series.length) / columns);
		const value = Math.max(0, ...series.slice(from, Math.max(from + 1, Math.floor(((i + 1) * series.length) / columns))));
		return value > 0 ? Math.max(1, Math.round(value * scale)) : 0;
	});
}

/** Radius of the dot in a row of a column: filled, the cap on top of the column, or an empty hole. */
export function dotRadius(row: number, value: number): number {
	return row < value ? 4.6 : row === value ? 2 : 1;
}

export interface Dot {
	r: number;
	v: number;
}

/** One frame of the spring; `settled` once nothing visibly moves any more. */
export function springStep(dot: Dot, goal: number): Dot & { settled: boolean } {
	const v = (dot.v + (goal - dot.r) * 0.2) * 0.68;
	const r = dot.r + v;
	return { r, v, settled: Math.abs(v) <= 0.01 && Math.abs(goal - r) <= 0.02 };
}

/** First column of what is still planned: done and planned entries share the width. */
export function plannedFrom(done: number, planned: number, columns: number): number {
	return planned > 0 ? Math.ceil((done * columns) / (done + planned)) : columns;
}

/** Dots of a dial lit for a percentage, and the one that comes next (-1: none, nothing begun or all done). */
export function dialDots(percent: number, count: number): { filled: number; next: number } {
	const filled = filledDots(percent, count);
	return { filled, next: filled > 0 && filled < count ? filled : -1 };
}
