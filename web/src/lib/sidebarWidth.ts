import { KEYS, readJSON } from './localPrefs.js';

/**
 * Width of the side panel beside the device rail (card 857461E8), device-local like its collapsed state. `null` means the
 * standard width of the layout. A chosen width is kept as it is; what a window can show of it is decided by `sidebarFit`,
 * so a narrow window never overwrites the choice made on a wide one.
 */
export const SIDEBAR_MIN = 200;
export const SIDEBAR_MAX = 420;
/** The page beside the panel keeps at least this much room. */
const PAGE_MIN = 420;

export const readSidebarWidth = (): number | null => {
	const value = readJSON<unknown>(KEYS.sidebarWidth, null);
	return typeof value === 'number' && Number.isFinite(value) ? value : null;
};

export function sidebarFit(chosen: number | null, viewport: number, assistantOpen: boolean) {
	const xl = viewport >= 1280;
	const standard = xl ? 236 : 216;
	// What stands beside panel and page: rail and gaps on the left; the edge, or from 1024 px the open assistant, on the right.
	const left = xl ? 124 : 72;
	const right = assistantOpen && viewport >= 1024 ? (xl ? 396 : 388) : xl ? 16 : 8;
	const max = Math.max(standard, Math.min(SIDEBAR_MAX, viewport - left - right - PAGE_MIN));
	const value = chosen === null ? standard : Math.round(Math.min(max, Math.max(SIDEBAR_MIN, chosen)));
	return { value, min: SIDEBAR_MIN, max, standard };
}
