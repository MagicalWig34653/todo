/**
 * Zoom logic of the in-app file viewer (card 992DDF0D), shared by the picture view and, later, the PDF view (card 98722EC1).
 * A scale is the displayed width divided by the natural width. "Fit" is the scale at which the content fills the width of
 * the pane; it never enlarges a small picture past 100 %.
 */
export const MAX_SCALE = 4;
/** The fixed steps besides "fit". Plus/minus walk through fit and these. */
export const STEPS = [1, 2, 3, MAX_SCALE] as const;

/** Scale at which the content fills `paneWidth` (at most 100 %). */
export function fitScale(paneWidth: number, naturalWidth: number): number {
	if (!(paneWidth > 0) || !(naturalWidth > 0)) return 1;
	return Math.min(1, paneWidth / naturalWidth);
}

/** All stops from "fit" up, without stops that coincide with fit. */
export function stops(fit: number): number[] {
	return [fit, ...STEPS.filter((s) => s > fit * 1.02)];
}

/** The next stop above (`dir` 1) or below (-1) the current scale; stays at the end of the range. */
export function stepScale(current: number, fit: number, dir: 1 | -1): number {
	const all = stops(fit);
	if (dir === 1) return all.find((s) => s > current * 1.01) ?? all[all.length - 1];
	return [...all].reverse().find((s) => s < current * 0.99) ?? all[0];
}

export const clampScale = (scale: number, fit: number): number => Math.min(MAX_SCALE, Math.max(fit, scale));

/** Double tap: from fit to 100 % (when the picture is narrower than 100 % at fit, else 200 %), from anywhere else back to fit. */
export function toggleScale(current: number, fit: number): number {
	return current > fit * 1.02 ? fit : fit < 0.98 ? 1 : 2;
}

/** Text of a scale: "Breite" at fit, else the percentage. */
export function scaleLabel(scale: number, fit: number, fitText: string): string {
	return scale <= fit * 1.005 ? fitText : `${Math.round(scale * 100)} %`;
}
